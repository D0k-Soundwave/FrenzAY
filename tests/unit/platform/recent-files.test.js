// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: PLT-005. Open recent (docs/design/import-export.md 12.1 point 4):
// every file opened or saved, of any type, newest first, opened again as it
// is now.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { fakeHandle, fakeFolder, fakeBrowser } = require('../../helpers/fakes.js');

load('src/identity.js');
load('src/app.js');
load('src/platform/index.js');
load('src/platform/storage.js');
load('src/platform/recovery.js');
load('src/platform/recent-files.js');
load('src/platform/files.js');
const { platform } = load('src/platform/web.js');

// The browser's database, in memory: it holds handles and bytes as they are.
function fakeDatabase() {
  const stores = { settings: new Map(), recovery: new Map() };
  return {
    level: 'indexeddb', persistent: true, STORES: { SETTINGS: 'settings', RECOVERY: 'recovery' },
    async get(s, k) { return stores[s].has(k) ? stores[s].get(k) : null; },
    async set(s, k, v) { stores[s].set(k, v); },
    async remove(s, k) { stores[s].delete(k); },
    async keys(s) { return Array.from(stores[s].keys()); },
  };
}

// A handle that knows whether it is the same file as another.
function sameAware(name, bytes, extra) {
  const h = Object.assign(fakeHandle(name, bytes), extra || {});
  h.isSameEntry = async (other) => other === h;
  return h;
}

describe('Open recent: the list of files', () => {
  it('keeps every file opened or saved, newest first, with its name and time', async () => {
    let t = 100;
    const r = platform.createRecentFiles(fakeDatabase(), { now: () => t });
    await r.remember({ name: 'Tune.pt3', handle: sameAware('Tune.pt3', [1]) });
    t = 200;
    await r.remember({ name: 'Song.mid', handle: sameAware('Song.mid', [2]) });
    const list = await r.list();
    expect(list.map((e) => [e.name, e.time])).toEqual([['Song.mid', 200], ['Tune.pt3', 100]]);
  });

  it('a file opened again moves to the top and is listed once', async () => {
    let t = 1;
    const r = platform.createRecentFiles(fakeDatabase(), { now: () => t++ });
    const a = sameAware('A.pt3', [1]);
    await r.remember({ name: 'A.pt3', handle: a });
    await r.remember({ name: 'B.pt3', handle: sameAware('B.pt3', [2]) });
    await r.remember({ name: 'A.pt3', handle: a });
    expect((await r.list()).map((e) => e.name)).toEqual(['A.pt3', 'B.pt3']);
  });

  it('keeps ten at most', async () => {
    const r = platform.createRecentFiles(fakeDatabase(), { now: () => 1 });
    for (let i = 0; i < 12; i++) await r.remember({ name: 'S' + i + '.pt3', handle: sameAware('S' + i + '.pt3', [i]) });
    const list = await r.list();
    expect(list.length).toBe(platform.RECENT_FILES_MAX);
    expect(list[0].name).toBe('S11.pt3');
  });

  it('a file with no handle is kept by its bytes, and a large one is not listed', async () => {
    const r = platform.createRecentFiles(fakeDatabase(), { now: () => 1 });
    expect(await r.remember({ name: 'Small.pt3', bytes: Uint8Array.from([7, 8]) })).toBe(true);
    expect(await r.remember({ name: 'Big.wav', bytes: new Uint8Array(platform.RECENT_FILE_BYTES_MAX + 1) })).toBe(false);
    expect(await r.remember({ name: 'Nothing.pt3' })).toBe(false);
    const list = await r.list();
    expect(list.map((e) => e.name)).toEqual(['Small.pt3']);
    const got = await r.read(list[0].id);
    expect([got.ok, got.file.name, Array.from(got.file.bytes), got.file.handle]).toEqual([true, 'Small.pt3', [7, 8], null]);
  });

  it('reads a file by its handle as it is now', async () => {
    const r = platform.createRecentFiles(fakeDatabase(), { now: () => 1 });
    const h = sameAware('Tune.pt3', [9, 9, 9]);
    await r.remember({ name: 'Tune.pt3', handle: h, bytes: Uint8Array.from([1]) });
    const got = await r.read((await r.list())[0].id);
    expect([got.ok, Array.from(got.file.bytes), got.file.handle === h]).toEqual([true, [9, 9, 9], true]);
  });

  it('asks the browser for leave to read; a refusal keeps the file listed', async () => {
    const r = platform.createRecentFiles(fakeDatabase(), { now: () => 1 });
    let asked = 0;
    const h = sameAware('Tune.pt3', [1], { queryPermission: async () => 'prompt', requestPermission: async () => { asked++; return 'denied'; } });
    await r.remember({ name: 'Tune.pt3', handle: h });
    const id = (await r.list())[0].id;
    expect(await r.read(id)).toEqual({ ok: false, cancelled: true });
    expect(asked).toBe(1);
    expect((await r.list()).length).toBe(1);
  });

  it('a file no longer there leaves the list, with the browser\'s words', async () => {
    const r = platform.createRecentFiles(fakeDatabase(), { now: () => 1 });
    const h = sameAware('Gone.pt3', [1]);
    h.getFile = async () => { throw Object.assign(new Error('A requested file could not be found.'), { name: 'NotFoundError' }); };
    await r.remember({ name: 'Gone.pt3', handle: h });
    const got = await r.read((await r.list())[0].id);
    expect(got).toEqual({ ok: false, gone: true, name: 'Gone.pt3', error: 'A requested file could not be found.' });
    expect(await r.list()).toEqual([]);
  });

  it('when the database refuses the list, it still lasts the visit', async () => {
    const db = fakeDatabase();
    db.set = async () => { throw Object.assign(new Error('could not be cloned'), { name: 'DataCloneError' }); };
    const r = platform.createRecentFiles(db, { now: () => 1 });
    await r.remember({ name: 'A.pt3', handle: sameAware('A.pt3', [1]) });
    await r.remember({ name: 'B.pt3', handle: sameAware('B.pt3', [2]) });
    expect((await r.list()).map((e) => e.name)).toEqual(['B.pt3', 'A.pt3']);
  });

  it('without the browser\'s database the list lasts the visit only', async () => {
    const r = platform.createRecentFiles({ level: 'localstorage', STORES: { SETTINGS: 'settings' }, get: async () => { throw new Error('not used'); }, set: async () => { throw new Error('not used'); } });
    expect(r.lasting).toBe(false);
    await r.remember({ name: 'A.pt3', bytes: Uint8Array.from([1]) });
    expect((await r.list()).map((e) => e.name)).toEqual(['A.pt3']);
  });
});

describe('Open recent: files saved', () => {
  const adapterFor = (script) => { const b = fakeBrowser(script); return platform.createAdapter({ window: b.window, document: b.document, localStorage: null, now: () => 5 }); };

  it('a file saved through the save dialog or into a folder is listed', async () => {
    const saved = fakeHandle('Tune.pt3');
    const a = await adapterFor({ savePicker: async () => saved });
    expect((await a.saveFile('Tune.pt3', Uint8Array.from([1]), {})).ok).toBe(true);
    const folder = fakeFolder('Music');
    await a.saveInFolder(folder, 'Tune.wav', Uint8Array.from([2]));
    expect((await a.listRecentFiles()).map((e) => e.name)).toEqual(['Tune.wav', 'Tune.pt3']);
  });

  it('a failed save is not listed', async () => {
    const a = await adapterFor({});
    await a.saveInFolder(fakeFolder('X', { refuseWrite: true }), 'a.pt3', Uint8Array.from([1]));
    expect(await a.listRecentFiles()).toEqual([]);
  });
});
