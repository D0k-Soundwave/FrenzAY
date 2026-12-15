// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: PLT-008, PLT-016. Start completely fresh (D0k, 15 December 2026):
// App.platform.wipe deletes the app's database, removes the quick storage
// under the app's own names only (a page opened from a folder shares its
// storage with every other page opened from a folder), deletes the offline
// copy's caches and the service worker kept for the app's own folder, and
// from the moment it is asked nothing more is written: not a setting, not a
// quick setting, not the hand-over as the page goes. A store that is missing
// or throws, or a database held open by another tab, never stops it.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { fakeLocalStorage } = require('../../helpers/fakes.js');

load('src/identity.js');
load('src/app.js');
load('src/platform/index.js');
const { platform } = load('src/platform/storage.js');
load('src/platform/web.js');

const names = platform.STORAGE_NAMES;
const ours = (key) => names.keyPrefix + key;

function fakeIndexedDB(o) {
  const deleted = [];
  return {
    deleted,
    deleteDatabase(name) {
      const request = {};
      deleted.push(name);
      if (!o || !o.held) setTimeout(() => { if (request.onsuccess) request.onsuccess(); }, 0);
      return request;
    },
  };
}
function fakeCaches(list) {
  const left = list.slice();
  return {
    left,
    keys: () => Promise.resolve(left.slice()),
    delete: (n) => { left.splice(left.indexOf(n), 1); return Promise.resolve(true); },
  };
}
function fakeWorkers(scopes) {
  const gone = [];
  return {
    gone,
    getRegistrations: () => Promise.resolve(scopes.map((scope) => ({ scope, unregister: () => { gone.push(scope); return Promise.resolve(true); } }))),
  };
}

describe('Start completely fresh: platform.wipe', () => {
  it('wipes the database, the app\'s own quick storage, its caches and its service worker, and nothing else', () => {
    platform.wiping = false;
    const local = fakeLocalStorage();
    local.setItem(ours('settings/theme'), '{"value":"light"}');
    local.setItem(ours('leaving'), '{}');
    local.setItem('another-page/kept', 'theirs');
    const session = fakeLocalStorage();
    session.setItem(ours('x'), '1');
    const idb = fakeIndexedDB();
    const caches = fakeCaches(['app-1.0.0', 'app-0.9.0', 'another-cache']);
    const sw = fakeWorkers(['file:///C:/music/app/', 'file:///C:/other/']);
    return platform.wipe({
      indexedDB: idb, localStorage: local, sessionStorage: session, caches, serviceWorker: sw,
      location: { href: 'file:///C:/music/app/index.html#song=abc' }, setTimeout,
    }).then((r) => {
      expect(idb.deleted).toEqual([names.database]);
      expect(r).toEqual({ database: true, quick: 3, caches: 2, workers: 1 });
      expect(Array.from(local._map.keys())).toEqual(['another-page/kept']);
      expect(session._map.size).toBe(0);
      expect(caches.left).toEqual(['another-cache']);
      expect(sw.gone).toEqual(['file:///C:/music/app/']);
      expect(platform.wiping).toBe(true);
    });
  });

  it('writes nothing once it has begun: quick settings, the hand-over as the page goes, the database\'s settings', () => {
    platform.wiping = false;
    const local = fakeLocalStorage();
    const quick = platform.createQuickSettings(local);
    expect(quick.set('theme', 'dark')).toBe(true);
    return platform.wipe({ localStorage: local, setTimeout }).then(() => {
      expect(quick.set('theme', 'light')).toBe(false);
      expect(platform.keepLeaving(local, { songId: 's', title: 't', time: 1, text: 'x' })).toBe(false);
      expect(local._map.size).toBe(0);
      return platform.createStorage({ localStorage: local }).then((storage) => storage.set('settings', 'k', 1).then(() => storage.get('settings', 'k')));
    }).then((value) => {
      expect(value).toBe(null);
      expect(local._map.size).toBe(0);
      platform.wiping = false;
    });
  });

  it('is not stopped by a store that throws, a missing one, or a database another tab holds open', () => {
    platform.wiping = false;
    const blocked = fakeLocalStorage({ blocked: true });
    const idb = fakeIndexedDB({ held: true });
    return platform.wipe({ indexedDB: idb, localStorage: blocked, setTimeout }, 30).then((r) => {
      expect(r.database).toBe(false);
      expect(r.quick).toBe(0);
      expect(idb.deleted).toEqual([names.database]);
      platform.wiping = false;
    });
  });
});
