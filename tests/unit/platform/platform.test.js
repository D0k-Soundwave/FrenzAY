// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: PLT-005, PLT-008, PLT-016, PLT-018, NFR-009. The platform layer:
// storage levels, recovery copies, open and save, and the adapter.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { readFileSync } = require('node:fs');
const { fakeLocalStorage, fakeBrowser, fakeFile, fakeHandle, fakeFolder, abort, fakeLocks } = require('../../helpers/fakes.js');
const identity = require('../../helpers/identity.js');

load('src/identity.js');
load('src/app.js');
load('src/platform/index.js');
load('src/platform/storage.js');
load('src/platform/recovery.js');
load('src/platform/files.js');
const { platform } = load('src/platform/web.js');

const text = (bytes) => new TextDecoder().decode(bytes);

describe('storage levels', () => {
  it('uses the older store when the database is missing', async () => {
    const s = await platform.createStorage({ localStorage: fakeLocalStorage() });
    expect(s.level).toBe('localstorage');
    expect(s.persistent).toBe(true);
  });

  it('uses the older store when opening the database throws', async () => {
    const indexedDB = { open() { throw new Error('refused'); } };
    const s = await platform.createStorage({ indexedDB, localStorage: fakeLocalStorage() });
    expect(s.level).toBe('localstorage');
  });

  it('uses the older store when the database reports an error', async () => {
    const indexedDB = { open() { const r = {}; setTimeout(() => { r.error = new Error('no'); r.onerror(); }, 0); return r; } };
    const s = await platform.createStorage({ indexedDB, localStorage: fakeLocalStorage() });
    expect(s.level).toBe('localstorage');
  });

  it('says so when the browser will keep nothing, and still works for this tab', async () => {
    const s = await platform.createStorage({ localStorage: fakeLocalStorage({ blocked: true }) });
    expect(s.level).toBe('none');
    expect(s.persistent).toBe(false);
    await s.set(s.STORES.SETTINGS, 'a', { n: 1 });
    expect(await s.get(s.STORES.SETTINGS, 'a')).toEqual({ n: 1 });
  });

  it('works with no browser storage objects at all', async () => {
    expect((await platform.createStorage({})).level).toBe('none');
    expect((await platform.createStorage(undefined)).level).toBe('none');
  });

  for (const [name, env] of [
    ['localstorage', () => ({ localStorage: fakeLocalStorage() })],
    ['none', () => ({})],
  ]) {
    it(`${name}: get, set, remove and keys agree, and stores are separate`, async () => {
      const s = await platform.createStorage(env());
      const { SETTINGS, RECOVERY } = s.STORES;
      expect(await s.get(SETTINGS, 'missing')).toBe(null);
      await s.set(SETTINGS, 'theme', 'dark');
      await s.set(SETTINGS, 'zoom', { level: 2, list: [1, 2] });
      await s.set(RECOVERY, 'theme', 'not a setting');
      expect(await s.get(SETTINGS, 'theme')).toBe('dark');
      expect(await s.get(SETTINGS, 'zoom')).toEqual({ level: 2, list: [1, 2] });
      expect((await s.keys(SETTINGS)).sort()).toEqual(['theme', 'zoom']);
      expect(await s.keys(RECOVERY)).toEqual(['theme']);
      await s.remove(SETTINGS, 'theme');
      expect(await s.get(SETTINGS, 'theme')).toBe(null);
      expect(await s.keys(SETTINGS)).toEqual(['zoom']);
      expect(await s.get(RECOVERY, 'theme')).toBe('not a setting');
    });
  }

  it('a value written through one storage object is there for the next (same browser store)', async () => {
    const localStorage = fakeLocalStorage();
    const a = await platform.createStorage({ localStorage });
    await a.set(a.STORES.SETTINGS, 'k', 42);
    const b = await platform.createStorage({ localStorage });
    expect(await b.get(b.STORES.SETTINGS, 'k')).toBe(42);
  });

  it('a full store rejects the write instead of losing it quietly', async () => {
    const s = await platform.createStorage({ localStorage: fakeLocalStorage({ quotaChars: 50 }) });
    let failed = false;
    await s.set(s.STORES.SETTINGS, 'big', 'x'.repeat(200)).catch(() => { failed = true; });
    expect(failed).toBe(true);
  });

  it('quick settings answer at once and share a setting with the localstorage level', async () => {
    const localStorage = fakeLocalStorage();
    const quick = platform.createQuickSettings(localStorage);
    expect(quick.get('panels')).toBe(null);
    expect(quick.set('panels', { version: 1, layouts: {} })).toBe(true);
    expect(quick.get('panels')).toEqual({ version: 1, layouts: {} });
    // The same value, by the same name, as a setting at the 'localstorage' level.
    const s = await platform.createStorage({ localStorage });
    expect(await s.get(s.STORES.SETTINGS, 'panels')).toEqual({ version: 1, layouts: {} });
    await s.set(s.STORES.SETTINGS, 'theme', 'retro');
    expect(quick.get('theme')).toBe('retro');
  });

  it('quick settings never throw: a refused, full, missing or damaged store reads as nothing and writes as not kept', () => {
    const blocked = platform.createQuickSettings(fakeLocalStorage({ blocked: true }));
    expect(blocked.get('panels')).toBe(null);
    expect(blocked.set('panels', 1)).toBe(false);
    const full = platform.createQuickSettings(fakeLocalStorage({ quotaChars: 10 }));
    expect(full.set('panels', 'x'.repeat(100))).toBe(false);
    for (const none of [null, undefined]) {
      const q = platform.createQuickSettings(none);
      expect(q.get('panels')).toBe(null);
      expect(q.set('panels', 1)).toBe(false);
    }
    const damaged = fakeLocalStorage();
    damaged.setItem(platform.STORAGE_NAMES.keyPrefix + 'settings/panels', '{not json');
    expect(platform.createQuickSettings(damaged).get('panels')).toBe(null);
  });

  it('storage names never hold the product name (NFR-009)', () => {
    const names = JSON.stringify(platform.STORAGE_NAMES).toLowerCase();
    expect(names).not.toContain(identity.name.toLowerCase());
    expect(names).not.toContain(identity.packageName.toLowerCase());
  });
});

describe('recovery copies', () => {
  // The tests in this group are about how many copies are kept and what
  // happens when storage is full, so every autosave here keeps a copy of
  // its own (spacing 0). How far apart older copies are is tested in the
  // group after this one.
  const make = async (options) => {
    let clock = 1000;
    const storage = await platform.createStorage({ localStorage: fakeLocalStorage(options && options.store) });
    const recovery = platform.createRecovery(storage, { keep: (options && options.keep) || 3, spacing: 0, now: () => (clock += 1000) });
    return { storage, recovery };
  };

  it('offers nothing when nothing was autosaved', async () => {
    const { recovery } = await make();
    expect(await recovery.pending()).toEqual([]);
    expect(await recovery.load('song-1')).toBe(null);
  });

  it('offers a song that closed with unsaved work, with its name and time', async () => {
    const { recovery } = await make();
    const r = await recovery.autosave('song-1', 'My Tune', '{"v":1}');
    expect(r).toEqual({ ok: true, kept: 1, time: 2000 });
    expect(await recovery.pending()).toEqual([{ songId: 'song-1', title: 'My Tune', time: 2000, copies: 1 }]);
  });

  // Optimisation review S3: a copy's number and times live in the song's one small record, so an autosave reads it
  // and scans no keys, however many songs and copies are kept.
  it('an autosave and the start list scan no keys once a song is indexed', async () => {
    const { storage, recovery } = await make({ keep: 3 });
    await recovery.autosave('song-1', 'A', '{"v":1}');
    await recovery.autosave('song-2', 'B', '{"v":2}');
    let scans = 0;
    const keys = storage.keys;
    storage.keys = (...a) => { scans += 1; return keys.apply(storage, a); };
    for (let i = 0; i < 5; i += 1) await recovery.autosave('song-1', 'A', '{"v":' + (10 + i) + '}');
    expect(scans).toBe(0);
    expect((await recovery.list('song-1')).length).toBe(3);
    scans = 0;
    expect((await recovery.recent()).map((r) => [r.songId, r.copies]).sort()).toEqual([['song-1', 3], ['song-2', 1]]);
    expect(scans).toBe(1);
  });

  it('survives a restart: a new recovery object over the same storage still offers it', async () => {
    const { storage, recovery } = await make();
    await recovery.autosave('song-1', 'My Tune', '{"v":1}');
    const afterRestart = platform.createRecovery(storage, { keep: 3 });
    const offer = await afterRestart.pending();
    expect(offer.length).toBe(1);
    expect((await afterRestart.load('song-1')).text).toBe('{"v":1}');
  });

  it('keeps the last few autosaves, not only the newest', async () => {
    const { recovery } = await make({ keep: 3 });
    for (let i = 1; i <= 5; i++) await recovery.autosave('song-1', 'Tune', `{"v":${i}}`);
    const kept = await recovery.list('song-1');
    expect(kept.map((k) => k.seq)).toEqual([5, 4, 3]);
    expect((await recovery.load('song-1')).text).toBe('{"v":5}');
    expect((await recovery.load('song-1', 3)).text).toBe('{"v":3}');
    expect(await recovery.load('song-1', 1)).toBe(null);
  });

  it('keeps each song apart and offers the newest first', async () => {
    const { recovery } = await make();
    await recovery.autosave('a', 'First', '1');
    await recovery.autosave('b', 'Second', '2');
    await recovery.autosave('a', 'First', '3');
    const offer = await recovery.pending();
    expect(offer.map((o) => [o.songId, o.copies])).toEqual([['a', 2], ['b', 1]]);
    expect((await recovery.load('b')).text).toBe('2');
  });

  it('uses the newest title', async () => {
    const { recovery } = await make();
    await recovery.autosave('a', 'Untitled', '1');
    await recovery.autosave('a', 'Sunrise', '2');
    expect((await recovery.pending())[0].title).toBe('Sunrise');
  });

  it('stops offering a song once it is saved to a file, or the offer is refused', async () => {
    const { recovery } = await make();
    await recovery.autosave('a', 'A', '1');
    await recovery.autosave('b', 'B', '2');
    await recovery.markSaved('a');
    expect((await recovery.pending()).map((o) => o.songId)).toEqual(['b']);
    expect(await recovery.load('a')).toBe(null);
    await recovery.discard('b');
    expect(await recovery.pending()).toEqual([]);
  });

  it('offers a song again when it is changed after being saved', async () => {
    const { recovery } = await make();
    await recovery.autosave('a', 'A', '1');
    await recovery.markSaved('a');
    await recovery.autosave('a', 'A', '2');
    expect((await recovery.pending()).length).toBe(1);
    expect((await recovery.load('a')).text).toBe('2');
  });

  it('when storage is full, drops the oldest copy of the song to make room', async () => {
    // Room for about two copies of 300 characters, not three.
    const { recovery } = await make({ keep: 5, store: { quotaChars: 1000 } });
    const big = (n) => String(n).repeat(300);
    expect((await recovery.autosave('a', 'A', big(1))).ok).toBe(true);
    expect((await recovery.autosave('a', 'A', big(2))).ok).toBe(true);
    const third = await recovery.autosave('a', 'A', big(3));
    expect(third.ok).toBe(true);
    expect((await recovery.load('a')).text).toBe(big(3));
    expect((await recovery.list('a')).map((k) => k.seq)).not.toContain(1);
  });

  it('when storage is full and the song has one copy only, that copy is kept and the autosave says it failed', async () => {
    // Room for one copy of 300 characters, not for one of 900.
    const { recovery } = await make({ keep: 5, store: { quotaChars: 700 } });
    const small = 'a'.repeat(300);
    expect((await recovery.autosave('a', 'A', small)).ok).toBe(true);
    const r = await recovery.autosave('a', 'A', 'b'.repeat(900));
    expect(r.ok).toBe(false);
    expect(typeof r.error).toBe('string');
    // The copy that was there is still there, and still offered.
    expect((await recovery.load('a')).text).toBe(small);
    expect(await recovery.pending()).toMatchObject([{ songId: 'a', copies: 1 }]);
  });

  it('when storage is full and dropping the oldest is still not enough, the newer copies are kept', async () => {
    const { recovery } = await make({ keep: 5, store: { quotaChars: 1000 } });
    expect((await recovery.autosave('a', 'A', '1'.repeat(300))).ok).toBe(true);
    expect((await recovery.autosave('a', 'A', '2'.repeat(300))).ok).toBe(true);
    const r = await recovery.autosave('a', 'A', '3'.repeat(2000));
    expect(r.ok).toBe(false);
    expect((await recovery.load('a')).text).toBe('2'.repeat(300));
  });

  it('reports failure without throwing when even one copy will not fit', async () => {
    const { recovery } = await make({ store: { quotaChars: 100 } });
    const r = await recovery.autosave('a', 'A', 'x'.repeat(500));
    expect(r.ok).toBe(false);
    expect(typeof r.error).toBe('string');
  });

  it('refuses bad input without throwing', async () => {
    const { recovery } = await make();
    expect((await recovery.autosave('', 'A', '1')).ok).toBe(false);
    expect((await recovery.autosave('a:b', 'A', '1')).ok).toBe(false);
    expect((await recovery.autosave('a', 'A', { not: 'text' })).ok).toBe(false);
    expect(() => platform.createRecovery({ STORES: { RECOVERY: 'r' } }, { keep: 0.5 })).toThrow(RangeError);
  });

  it('works when the browser keeps nothing (this tab only)', async () => {
    const storage = await platform.createStorage({});
    const recovery = platform.createRecovery(storage, {});
    await recovery.autosave('a', 'A', '1');
    expect((await recovery.pending()).length).toBe(1);
    expect(recovery.keep).toBe(platform.RECOVERY_DEFAULT_KEEP);
  });
});

// docs/design/saving.md sections 3, 6 and 7.
describe('recovery copies: how far apart, and when they are offered', () => {
  const MINUTE = 60 * 1000;
  const make = async (options) => {
    const clock = { t: 1000000 };
    const storage = await platform.createStorage({ localStorage: fakeLocalStorage() });
    const recovery = platform.createRecovery(storage, Object.assign({ now: () => clock.t }, options || {}));
    return { storage, recovery, clock };
  };

  it('keeps five copies, older ones at least 10 minutes apart', () => {
    expect(platform.RECOVERY_DEFAULT_KEEP).toBe(5);
    expect(platform.RECOVERY_DEFAULT_SPACING).toBe(10 * MINUTE);
  });

  it('rewrites the newest copy at every autosave until one comes more than 10 minutes after it began', async () => {
    const { recovery, clock } = await make();
    const save = async (s) => { clock.t = 1000000 + s * 1000; expect((await recovery.autosave('a', 'A', 'v' + s)).ok).toBe(true); };
    // An autosave every 2 seconds for 10 minutes: still one copy, the latest.
    for (let s = 0; s <= 600; s += 2) await save(s);
    expect((await recovery.list('a')).length).toBe(1);
    expect((await recovery.load('a')).text).toBe('v600');
    // More than 10 minutes after it began: that copy is kept as an older
    // one, and this autosave starts a new newest one.
    await save(602);
    let kept = await recovery.list('a');
    expect(kept.length).toBe(2);
    expect((await recovery.load('a')).text).toBe('v602');
    expect((await recovery.load('a', kept[1].seq)).text).toBe('v600');
    // The next is rewritten again: not 10 minutes after the older copy.
    await save(604);
    kept = await recovery.list('a');
    expect(kept.length).toBe(2);
    expect((await recovery.load('a')).text).toBe('v604');
  });

  it('work that stops and starts again later keeps the copy from before the pause', async () => {
    const { recovery, clock } = await make();
    await recovery.autosave('a', 'A', 'before');
    clock.t += 11 * MINUTE;
    await recovery.autosave('a', 'A', 'after');
    const kept = await recovery.list('a');
    expect(kept.length).toBe(2);
    expect((await recovery.load('a', kept[1].seq)).text).toBe('before');
  });

  it('over an hour of steady work keeps five copies, each older one at least 10 minutes after the one before', async () => {
    const { recovery, clock } = await make();
    for (let s = 0; s <= 70 * 60; s += 5) {
      clock.t = 1000000 + s * 1000;
      await recovery.autosave('a', 'A', 'v' + s);
    }
    const kept = await recovery.list('a');
    expect(kept.length).toBe(5);
    expect(kept[0].time).toBe(1000000 + 70 * 60 * 1000);
    for (let i = 1; i < kept.length - 1; i++) {
      expect(kept[i].time - kept[i + 1].time).toBeGreaterThanOrEqual(10 * MINUTE);
    }
    // The list reaches back 30 to 40 minutes: three full gaps between the
    // older copies, and the newest up to 10 minutes past the last of them.
    expect(kept[1].time - kept[4].time).toBeGreaterThanOrEqual(30 * MINUTE);
    expect(kept[0].time - kept[4].time).toBeLessThanOrEqual(41 * MINUTE);
  });

  it('a song saved as a download is not offered at start, but its copies are kept and listed', async () => {
    const { recovery, clock } = await make();
    await recovery.autosave('a', 'A', '1');
    clock.t += 1000;
    await recovery.markDownloaded('a');
    expect(await recovery.pending()).toEqual([]);
    expect((await recovery.list('a')).length).toBe(1);
    expect(await recovery.recent()).toMatchObject([{ songId: 'a', title: 'A', copies: 1 }]);
    // A change after the download is offered again.
    clock.t += 1000;
    await recovery.autosave('a', 'A', '2');
    expect(await recovery.pending()).toMatchObject([{ songId: 'a' }]);
  });

  it('a song the user chose not to restore is not offered again until it has new changes, and keeps its copies', async () => {
    const { recovery, clock } = await make();
    await recovery.autosave('a', 'A', '1');
    await recovery.decline('a');
    expect(await recovery.pending()).toEqual([]);
    expect((await recovery.load('a')).text).toBe('1');
    expect((await recovery.recent()).map((r) => r.songId)).toEqual(['a']);
    clock.t += 1000;
    await recovery.autosave('a', 'A', '2');
    expect((await recovery.pending()).map((r) => r.songId)).toEqual(['a']);
  });

  it('every song with copies is listed for "Carry on", newest first, whether or not it is offered at start', async () => {
    const { recovery, clock } = await make();
    await recovery.autosave('old', 'Old', '1');
    clock.t += 1000;
    await recovery.autosave('new', 'New', '2');
    await recovery.decline('new');
    expect((await recovery.recent()).map((r) => [r.songId, r.title])).toEqual([['new', 'New'], ['old', 'Old']]);
    expect((await recovery.pending()).map((r) => r.songId)).toEqual(['old']);
  });
});

describe('opening a file: where the dialog starts', () => {
  it('opens the next picker of a kind beside the file last chosen with it', async () => {
    const handle = fakeHandle('tune.pt3', [9]);
    const asked = [];
    const b = fakeBrowser({ openPicker: async (o) => { asked.push(o); return [handle]; } });
    const files = platform.createFiles(b);
    await files.openFile({ accept: ['.pt3'], kind: 'import' });
    await files.openFile({ accept: ['.pt3'], kind: 'import' });
    expect(asked[0].id).toBe('import');
    expect(asked[0].startIn).toBe(undefined);
    expect(asked[1].startIn).toBe(handle);
  });
});

describe('opening a file', () => {
  it('uses an ordinary file input where there is no file picker', async () => {
    const b = fakeBrowser({ inputFile: fakeFile('tune.pt3', [1, 2, 3]) });
    const files = platform.createFiles(b);
    const r = await files.openFile({ accept: ['.pt3', 'psg'] });
    expect(r.name).toBe('tune.pt3');
    expect(r.bytes).toEqual(Uint8Array.from([1, 2, 3]));
    expect(r.handle).toBe(null);
    expect(b.log[0]).toMatchObject({ click: 'input', accept: '.pt3,.psg' });
    expect(b.document.body.children.length).toBe(0);
    expect(files.canSaveInPlace).toBe(false);
  });

  it('resolves null when the dialog is cancelled', async () => {
    expect(await platform.createFiles(fakeBrowser({})).openFile({ accept: ['.pt3'] })).toBe(null);
    const b = fakeBrowser({ openPicker: async () => { throw abort(); } });
    expect(await platform.createFiles(b).openFile({})).toBe(null);
    expect(b.log.length).toBe(0);
  });

  it('still delivers the file when the browser says "cancel" just before handing it over', async () => {
    const b = fakeBrowser({ inputFile: fakeFile('late.bin', [4, 5]), cancelFirst: true });
    const r = await platform.createFiles(b).openFile({ accept: ['.bin'] });
    expect(r).toMatchObject({ name: 'late.bin', handle: null });
    expect(r.bytes).toEqual(Uint8Array.from([4, 5]));
    expect(b.document.body.children.length).toBe(0);
  });

  it('still delivers the file when the browser hands it over up to about a second after "cancel"', async () => {
    // Firefox under the browser test tool, first picker of a page: "change" came 117 to 1063 ms
    // after "cancel" (5 December 2026, folder and web copies, four workers).
    const b = fakeBrowser({ inputFile: fakeFile('later.bin', [6]), cancelFirst: true, cancelGap: 1100 });
    const r = await platform.createFiles(b).openFile({ accept: ['.bin'] });
    expect(r).toMatchObject({ name: 'later.bin', handle: null });
  });

  it('uses the file picker where it exists and keeps the handle for saving back', async () => {
    const handle = fakeHandle('tune.pt3', [9, 8]);
    let asked = null;
    const b = fakeBrowser({ openPicker: async (o) => { asked = o; return [handle]; } });
    const r = await platform.createFiles(b).openFile({ accept: ['.pt3'], description: 'Songs' });
    expect(r.bytes).toEqual(Uint8Array.from([9, 8]));
    expect(r.handle).toBe(handle);
    expect(asked.types[0].accept).toEqual({ 'application/octet-stream': ['.pt3'] });
  });

  it('falls back to the file input when the picker is refused', async () => {
    const b = fakeBrowser({
      openPicker: async () => { const e = new Error('no'); e.name = 'SecurityError'; throw e; },
      inputFile: fakeFile('a.psg', [5]),
    });
    const r = await platform.createFiles(b).openFile({ accept: ['.psg'] });
    expect(r.name).toBe('a.psg');
    expect(r.handle).toBe(null);
  });
});

describe('saving a file', () => {
  const bytes = Uint8Array.from([1, 2, 3, 4]);

  it('downloads where there is no save dialog', async () => {
    const b = fakeBrowser({});
    const r = await platform.createFiles(b).saveFile('tune.tap', bytes);
    expect(r).toEqual({ ok: true, how: 'download', name: 'tune.tap', handle: null });
    expect(b.script.downloaded).toEqual({ name: 'tune.tap', href: 'blob:fake' });
    expect(b.script.blob.parts[0]).toBe(bytes);
    expect(b.document.body.children.length).toBe(0);
  });

  it('uses the save dialog where it exists and returns the handle', async () => {
    const handle = fakeHandle('chosen.tap');
    let asked = null;
    const b = fakeBrowser({ savePicker: async (o) => { asked = o; return handle; } });
    const r = await platform.createFiles(b).saveFile('tune.tap', bytes, { accept: ['.tap'] });
    expect(r).toMatchObject({ ok: true, how: 'picker', name: 'chosen.tap' });
    expect(r.handle).toBe(handle);
    expect(handle.written).toEqual([bytes]);
    expect(asked.suggestedName).toBe('tune.tap');
  });

  it('writes straight back to the opened file when given its handle', async () => {
    const handle = fakeHandle('tune.pt3');
    const b = fakeBrowser({ savePicker: async () => { throw new Error('must not be asked'); } });
    const r = await platform.createFiles(b).saveFile('tune.pt3', bytes, { handle });
    expect(r).toMatchObject({ ok: true, how: 'handle' });
    expect(handle.written).toEqual([bytes]);
  });

  it('asks where to save if writing back to the old file is refused', async () => {
    const stale = fakeHandle('old.pt3', [], { refuseWrite: true });
    const fresh = fakeHandle('new.pt3');
    const b = fakeBrowser({ savePicker: async () => fresh });
    const r = await platform.createFiles(b).saveFile('old.pt3', bytes, { handle: stale });
    expect(r).toMatchObject({ ok: true, how: 'picker', name: 'new.pt3' });
    expect(fresh.written).toEqual([bytes]);
  });

  it('a cancelled save dialog is not an error and saves nothing', async () => {
    const b = fakeBrowser({ savePicker: async () => { throw abort(); } });
    const r = await platform.createFiles(b).saveFile('tune.tap', bytes);
    expect(r).toEqual({ ok: false, cancelled: true });
    expect(b.script.downloaded).toBe(undefined);
  });

  it('downloads if the save dialog is refused, so the work is still saved', async () => {
    const b = fakeBrowser({ savePicker: async () => { const e = new Error('no'); e.name = 'SecurityError'; throw e; } });
    const r = await platform.createFiles(b).saveFile('tune.tap', bytes);
    expect(r).toMatchObject({ ok: true, how: 'download' });
  });

  it('a write that fails after the file was chosen is a failed save, not a silent download', async () => {
    const refusing = fakeHandle('chosen.tap', [], { refuseWrite: true });
    const b = fakeBrowser({ savePicker: async () => refusing });
    const r = await platform.createFiles(b).saveFile('tune.tap', bytes, { accept: ['.tap'] });
    expect(r.ok).toBe(false);
    expect(typeof r.error).toBe('string');
    expect(b.script.downloaded).toBe(undefined);
  });

  it('every kind of picker has its own id, and the next one opens in the folder of the last', async () => {
    const first = fakeHandle('one.tap');
    const asked = [];
    const b = fakeBrowser({ savePicker: async (o) => { asked.push(o); return first; } });
    const files = platform.createFiles(b);
    await files.saveFile('a.tap', bytes, { kind: 'project' });
    await files.saveFile('b.tap', bytes, { kind: 'project' });
    await files.saveFile('c.tap', bytes, { kind: 'export' });
    expect(asked[0].id).toBe('project');
    expect(asked[0].startIn).toBe(undefined);
    expect(asked[1].startIn).toBe(first);
    expect(asked[2].id).toBe('export');
    expect(asked[2].startIn).toBe(undefined);
  });

  // The folder rule of 5 December 2026: the last handle of each kind is kept in the browser's database
  // through a keeper the adapter gives, read at start, and used as startIn;
  // a handle that no longer works is dropped silently; nothing but the
  // handle is kept; where there is no picker nothing is kept.
  const handleKeeper = () => {
    const kept = {};
    return {
      kept,
      get: async (kind) => kept[kind] || null,
      set: async (kind, handle) => { kept[kind] = handle; },
      remove: async (kind) => { delete kept[kind]; },
    };
  };
  it('the last handle of each kind is kept, and a new page opens its picker there (the folder rule of 5 December 2026)', async () => {
    const keep = handleKeeper();
    const first = fakeHandle('one.tap');
    const b1 = fakeBrowser({ savePicker: async () => first, openPicker: async () => [fakeHandle('in.pt3', [1])] });
    const files1 = platform.createFiles(b1);
    await files1.keepHandles(keep);
    await files1.saveFile('a.tap', bytes, { kind: 'export' });
    await files1.openFile({ accept: ['.pt3'], kind: 'open' });
    expect(Object.keys(keep.kept).sort()).toEqual(['export', 'open']);
    expect(keep.kept.export).toBe(first);
    // The next page: read at start, passed as startIn.
    const asked = [];
    const b2 = fakeBrowser({ savePicker: async (o) => { asked.push(o); return fakeHandle('two.tap'); } });
    const files2 = platform.createFiles(b2);
    await files2.keepHandles(keep);
    await files2.saveFile('b.tap', bytes, { kind: 'export' });
    expect(asked[0].startIn).toBe(first);
  });
  it('a kept handle that no longer works is dropped silently and the picker opens where the browser chooses (the folder rule of 5 December 2026)', async () => {
    const keep = handleKeeper();
    const dead = fakeHandle('gone.tap');
    keep.kept.export = dead;
    const asked = [];
    const b = fakeBrowser({ savePicker: async (o) => {
      asked.push(o);
      if (o.startIn) { const e = new Error('gone'); e.name = 'NotFoundError'; throw e; }
      return fakeHandle('new.tap');
    } });
    const files = platform.createFiles(b);
    await files.keepHandles(keep);
    const r = await files.saveFile('c.tap', bytes, { kind: 'export' });
    expect(r.ok).toBe(true);
    expect(asked.length).toBe(2);
    expect(asked[1].startIn).toBe(undefined);
    expect(keep.kept.export.name).toBe('new.tap');
  });
  it('something kept that is not a handle is never used; a browser with no picker keeps nothing (the folder rule of 5 December 2026)', async () => {
    const keep = handleKeeper();
    keep.kept.open = { kind: 'file' };
    const asked = [];
    const b = fakeBrowser({ openPicker: async (o) => { asked.push(o); return [fakeHandle('x.pt3', [1])]; } });
    const files = platform.createFiles(b);
    await files.keepHandles(keep);
    await files.openFile({ accept: ['.pt3'], kind: 'open' });
    expect(asked[0].startIn).toBe(undefined);
    const keep2 = handleKeeper();
    const plain = fakeBrowser({ inputFile: fakeFile('x.pt3', [1]) });
    plain.window.showOpenFilePicker = undefined;
    plain.window.showSaveFilePicker = undefined;
    const files2 = platform.createFiles(plain);
    await files2.keepHandles(keep2);
    await files2.openFile({ accept: ['.pt3'], kind: 'open' });
    expect(keep2.kept).toEqual({});
  });

  it('the own file handle of the song is where its Save as dialog opens', async () => {
    const own = fakeHandle('mine.tap');
    const asked = [];
    const b = fakeBrowser({ savePicker: async (o) => { asked.push(o); return fakeHandle('x.tap'); } });
    await platform.createFiles(b).saveFile('mine.tap', bytes, { kind: 'project', startIn: own });
    expect(asked[0].startIn).toBe(own);
  });

  it('can be told to download even where a dialog exists', async () => {
    const b = fakeBrowser({ savePicker: async () => { throw new Error('must not be asked'); } });
    const r = await platform.createFiles(b).saveFile('tune.tap', bytes, { forceDownload: true });
    expect(r.how).toBe('download');
  });
});

describe('writing several files into one folder (import-export.md 3)', () => {
  const adapterFor = (script) => { const b = fakeBrowser(script); return platform.createAdapter({ window: b.window, document: b.document, localStorage: null, now: () => 0 }); };

  it('the folder dialog is offered only where the browser has one', async () => {
    expect((await adapterFor({ folderPicker: async () => fakeFolder('Music') })).appInfo().folders).toBe(true);
    expect((await adapterFor({})).appInfo().folders).toBe(false);
  });

  it('a folder is chosen once, and each file is written into it by name', async () => {
    const folder = fakeFolder('Music');
    let asked = null;
    const a = await adapterFor({ folderPicker: async (opts) => { asked = opts; return folder; } });
    const chosen = await a.chooseFolder();
    expect(chosen).toEqual({ ok: true, handle: folder, name: 'Music' });
    expect(asked).toEqual({ mode: 'readwrite', id: 'folder' }) // its own id, so its folder is remembered (the folder rule of 5 December 2026);
    const pt3 = await a.saveInFolder(chosen.handle, 'Tune.pt3', Uint8Array.from([1, 2]));
    const wav = await a.saveInFolder(chosen.handle, 'Tune.wav', Uint8Array.from([3]));
    // Each says it is written, with the file's handle (for Open recent).
    expect([pt3.ok, pt3.handle.name, wav.ok, wav.handle.name]).toEqual([true, 'Tune.pt3', true, 'Tune.wav']);
    expect(Object.keys(folder.files)).toEqual(['Tune.pt3', 'Tune.wav']);
  });

  it('a closed dialog is a cancel; a refused one or a failed write says why, and never throws', async () => {
    expect(await (await adapterFor({ folderPicker: async () => { throw abort(); } })).chooseFolder()).toEqual({ ok: false, cancelled: true });
    const refused = await (await adapterFor({ folderPicker: async () => { const e = new Error('no gesture'); e.name = 'SecurityError'; throw e; } })).chooseFolder();
    expect(refused).toEqual({ ok: false, error: 'no gesture' });
    expect((await (await adapterFor({})).chooseFolder()).ok).toBe(false);
    const a = await adapterFor({});
    expect(await a.saveInFolder(fakeFolder('X', { refuseWrite: true }), 'a.pt3', Uint8Array.from([1]))).toEqual({ ok: false, error: 'permission lost' });
  });
});

describe('platform adapter', () => {
  const make = async (script, storageEnv) => {
    const b = fakeBrowser(script || {});
    let clock = 0;
    const adapter = await platform.createAdapter({
      window: b.window, document: b.document, now: () => (clock += 500),
      localStorage: fakeLocalStorage(), ...(storageEnv || {}),
    });
    return { adapter, b };
  };

  it('has every call the architecture document lists', async () => {
    const { adapter } = await make();
    for (const name of ['openFile', 'saveFile', 'autosave', 'loadAutosave', 'listAutosaves', 'pendingRestore',
      'listRecent', 'declineRestore', 'discardAutosaves', 'saveRecoveryCopy', 'readRecoveryCopy', 'getSetting', 'setSetting', 'appInfo',
      'writeFile', 'holdSong', 'dropSong', 'songOpenElsewhere']) {
      expect(typeof adapter[name], name).toBe('function');
    }
  });

  // REQ: PLT-008. saving.md 2: the waiting change is written as the page
  // goes. The page's quick storage is written at once, in that moment; the
  // database may not finish before the page is gone (measured 4 December
  // 2026: a note typed then reload at once came back 4 of 8 times in
  // Chromium, 3 of 4 in Firefox). The next start moves it into the copies.
  it('a song handed over as the page went is a kept copy at the next start, with its own time, and the hand-over is gone', async () => {
    const localStorage = fakeLocalStorage();
    expect(platform.keepLeaving(localStorage, { songId: 's9', title: 'Gone', time: 100, text: '{"a":1}' })).toBe(true);
    const { adapter } = await make({}, { localStorage });
    const copies = await adapter.listAutosaves('s9');
    expect(copies.map((c) => [c.title, c.time])).toEqual([['Gone', 100]]);
    expect((await adapter.loadAutosave('s9')).text).toBe('{"a":1}');
    expect((await adapter.pendingRestore()).map((p) => p.songId)).toContain('s9');
    expect([...localStorage._map.keys()].some((k) => /leaving/.test(k))).toBe(false);
  });

  it('a hand-over older than the newest kept copy changes nothing; one that cannot be read is dropped', async () => {
    const localStorage = fakeLocalStorage();
    const first = await make({}, { localStorage });
    await first.adapter.autosave('s8', 'Later', '{"b":2}');
    const newest = (await first.adapter.listAutosaves('s8'))[0];
    platform.keepLeaving(localStorage, { songId: 's8', title: 'Earlier', time: newest.time - 1, text: '{"b":1}' });
    const { adapter } = await make({}, { localStorage });
    expect((await adapter.loadAutosave('s8')).text).toBe('{"b":2}');
    // Not text the app wrote: dropped, and the adapter still starts.
    const key = platform.STORAGE_NAMES.keyPrefix + 'leaving';
    localStorage.setItem(key, 'not json');
    const again = await make({}, { localStorage });
    expect(typeof again.adapter.autosave).toBe('function');
    expect(localStorage.getItem(key)).toBe(null);
  });

  it('a hand-over whose copy cannot be written at the next start is put back, and kept at the start after', async () => {
    // Room for the hand-over, not for the copy, which carries a little more.
    const room = { quotaChars: 0 };
    const localStorage = fakeLocalStorage(room);
    const record = { songId: 's7', title: 'Typed', time: 100, text: '{"c":' + '1'.repeat(200) + '}' };
    room.quotaChars = JSON.stringify(record).length + 5;
    expect(platform.keepLeaving(localStorage, record)).toBe(true);
    const key = platform.STORAGE_NAMES.keyPrefix + 'leaving';
    const first = await make({}, { localStorage });
    expect(await first.adapter.loadAutosave('s7')).toBe(null);
    expect(JSON.parse(localStorage.getItem(key))).toEqual(record);
    // More room: the next start keeps it, and the hand-over is gone.
    room.quotaChars = undefined;
    const { adapter } = await make({}, { localStorage });
    expect((await adapter.loadAutosave('s7')).text).toBe(record.text);
    expect(localStorage.getItem(key)).toBe(null);
  });

  // REQ: PLT-008. saving.md 2. Chromium, from the folder, sometimes starts
  // the reloaded page without a value written to the quick storage by the
  // page before [M, 13 December 2026, CI runner: 2 of 80 on a bare page; the
  // database 0 of 80]. The database's copy of the hand-over brings the song
  // back then, and is taken out once the song is kept.
  it('a hand-over the quick storage lost comes back from the database\'s copy at the next start', async () => {
    const localStorage = fakeLocalStorage();
    const first = await make({}, { localStorage });
    const record = { songId: 's6', title: 'Typed', time: 100, text: '{"d":1}' };
    expect(platform.keepLeaving(localStorage, record)).toBe(true);
    expect(await first.adapter.keepLeavingCopy(record)).toBe(true);
    // The quick storage loses its value, as Chromium did.
    localStorage.removeItem(platform.STORAGE_NAMES.keyPrefix + 'leaving');
    const { adapter } = await make({}, { localStorage });
    expect((await adapter.listAutosaves('s6')).map((c) => [c.title, c.time])).toEqual([['Typed', 100]]);
    expect((await adapter.loadAutosave('s6')).text).toBe('{"d":1}');
    expect((await adapter.pendingRestore()).map((p) => p.songId)).toContain('s6');
    expect(await adapter.getSetting('leaving')).toBe(null);
  });

  it('a hand-over in both places is one kept copy; two songs\' hand-overs are both kept', async () => {
    const localStorage = fakeLocalStorage();
    const first = await make({}, { localStorage });
    const record = { songId: 's5', title: 'Both', time: 100, text: '{"e":1}' };
    platform.keepLeaving(localStorage, record);
    await first.adapter.keepLeavingCopy(record);
    const second = await make({}, { localStorage });
    expect((await second.adapter.listAutosaves('s5')).length).toBe(1);
    // Two songs (two tabs): each hand-over is kept.
    platform.keepLeaving(localStorage, { songId: 'a1', title: 'A', time: 300, text: '{"a":1}' });
    await second.adapter.keepLeavingCopy({ songId: 'b1', title: 'B', time: 200, text: '{"b":1}' });
    const { adapter } = await make({}, { localStorage });
    expect((await adapter.loadAutosave('a1')).text).toBe('{"a":1}');
    expect((await adapter.loadAutosave('b1')).text).toBe('{"b":1}');
  });

  it('the database\'s copy is taken out only for its own song, and never rejects', async () => {
    const { adapter } = await make();
    expect(await adapter.keepLeavingCopy({ songId: 'x' })).toBe(false);
    await adapter.keepLeavingCopy({ songId: 'mine', title: '', time: 1, text: '{}' });
    expect(await adapter.forgetLeavingCopy('other')).toBe(false);
    expect((await adapter.getSetting('leaving')).songId).toBe('mine');
    expect(await adapter.forgetLeavingCopy('mine')).toBe(true);
    expect(await adapter.getSetting('leaving')).toBe(null);
  });

  it('forgetting a hand-over takes out only that song\'s, and never throws', () => {
    const localStorage = fakeLocalStorage();
    const key = platform.STORAGE_NAMES.keyPrefix + 'leaving';
    platform.keepLeaving(localStorage, { songId: 'other', title: '', time: 1, text: '{}' });
    expect(platform.forgetLeaving(localStorage, 'mine')).toBe(false);
    expect(localStorage.getItem(key)).not.toBe(null);
    expect(platform.forgetLeaving(localStorage, 'other')).toBe(true);
    expect(localStorage.getItem(key)).toBe(null);
    expect(platform.forgetLeaving(fakeLocalStorage({ blocked: true }), 'other')).toBe(false);
    expect(platform.forgetLeaving(null, 'other')).toBe(false);
  });

  it('a hand-over the browser refuses says so and never throws', () => {
    expect(platform.keepLeaving(fakeLocalStorage({ blocked: true }), { songId: 's1', title: '', time: 1, text: '{}' })).toBe(false);
    expect(platform.keepLeaving(null, { songId: 's1', title: '', time: 1, text: '{}' })).toBe(false);
  });

  // REQ: PLT-008. One tab per song (docs/design/saving.md 11), through the
  // browser's locks: measured 21 November 2026 to reach the other tab from a
  // folder and a web address in Chrome, Chromium, Brave and Firefox.
  it('a song held in one tab is seen as open there from another tab, until it is let go', async () => {
    const locks = fakeLocks();
    const one = await make({}, { navigator: { locks } });
    const two = await make({}, { navigator: { locks } });
    expect(await one.adapter.holdSong('s1')).toBe(true);
    expect(await one.adapter.songOpenElsewhere('s1')).toBe(false);
    expect(await two.adapter.songOpenElsewhere('s1')).toBe(true);
    expect(await two.adapter.holdSong('s1')).toBe(false);
    expect(await two.adapter.songOpenElsewhere('s2')).toBe(false);
    // Holding again in the same tab is fine.
    expect(await one.adapter.holdSong('s1')).toBe(true);
    one.adapter.dropSong('s1');
    await new Promise((r) => setTimeout(r, 0));
    expect(await two.adapter.songOpenElsewhere('s1')).toBe(false);
    expect(await two.adapter.holdSong('s1')).toBe(true);
    // The lock names are neutral (NFR-009).
    expect([...locks.held]).toEqual(['song:s1']);
  });

  it('without the browser\'s locks, every song counts as free', async () => {
    const { adapter } = await make({}, { navigator: {} });
    expect(await adapter.holdSong('s1')).toBe(true);
    expect(await adapter.songOpenElsewhere('s1')).toBe(false);
    adapter.dropSong('s1');
  });

  it('writeFile writes into a chosen file, and when it cannot, says so: no dialog and no download', async () => {
    let asked = 0;
    const { adapter, b } = await make({ savePicker: async () => { asked++; return fakeHandle('y'); } });
    const handle = fakeHandle('backup');
    expect(await adapter.writeFile(handle, new Uint8Array([1, 2]))).toEqual({ ok: true });
    expect(Array.from(handle.written[0])).toEqual([1, 2]);
    const lost = fakeHandle('backup', [], { refuseWrite: true });
    const r = await adapter.writeFile(lost, new Uint8Array([3]));
    expect(r.ok).toBe(false);
    expect(r.error).toBe('permission lost');
    expect(asked).toBe(0);
    expect(b.script.downloaded).toBe(undefined);
  });

  it('describes where it runs and what the browser gives it', async () => {
    const { adapter } = await make({ protocol: 'file:' });
    expect(adapter.appInfo()).toEqual({
      shell: 'web', from: 'folder', version: load('src/app.js').version,
      storage: 'localstorage', storagePersistent: true, saveInPlace: false, writeAsYouGo: false, folders: false,
      autosavesKept: platform.RECOVERY_DEFAULT_KEEP,
    });
    // A save dialog alone is enough to write a chosen file again later.
    const dialog = await make({ savePicker: async () => fakeHandle('x') });
    expect(dialog.adapter.appInfo()).toMatchObject({ saveInPlace: false, writeAsYouGo: true });
    expect((await make({ protocol: 'https:' })).adapter.appInfo().from).toBe('site');
    const none = await make({}, { localStorage: undefined });
    expect(none.adapter.appInfo()).toMatchObject({ storage: 'none', storagePersistent: false });
  });

  it('autosave, then restore after a restart', async () => {
    const localStorage = fakeLocalStorage();
    const first = await make({}, { localStorage });
    await first.adapter.autosave('s1', 'Sunrise', '{"notes":[1,2,3]}');
    const second = await make({}, { localStorage });
    const offer = await second.adapter.pendingRestore();
    expect(offer).toMatchObject([{ songId: 's1', title: 'Sunrise', copies: 1 }]);
    expect((await second.adapter.loadAutosave('s1')).text).toBe('{"notes":[1,2,3]}');
  });

  // This test used a download as its "saved" case. A download is no longer
  // taken as proof that a file was kept (see the next test), so the saved
  // case is now a save through the browser's save dialog.
  it('saving the song to a file ends the offer; a cancelled save does not', async () => {
    let cancel = true;
    const { adapter } = await make({ savePicker: async () => { if (cancel) throw abort(); return fakeHandle('sunrise.song'); } });
    await adapter.autosave('s1', 'Sunrise', '{}');
    const cancelled = await adapter.saveFile('sunrise.song', Uint8Array.from([1]), { songId: 's1' });
    expect(cancelled.ok).toBe(false);
    expect((await adapter.pendingRestore()).length).toBe(1);
    cancel = false;
    const saved = await adapter.saveFile('sunrise.song', Uint8Array.from([1]), { songId: 's1' });
    expect(saved).toMatchObject({ ok: true, how: 'picker' });
    expect(await adapter.pendingRestore()).toEqual([]);
  });

  it('a save by download keeps the recovery copies: the browser cannot say whether the download was kept', async () => {
    // No save dialog here, so saving is a download (Firefox, and any browser without the dialog).
    const { adapter } = await make({});
    await adapter.autosave('s1', 'Sunrise', '{"notes":[1]}');
    const saved = await adapter.saveFile('sunrise.song', Uint8Array.from([1]), { songId: 's1' });
    expect(saved).toMatchObject({ ok: true, how: 'download' });
    // Not offered at the next start: as far as anyone can tell it was
    // saved (docs/design/saving.md 6). The copies stay, and are listed.
    expect(await adapter.pendingRestore()).toEqual([]);
    expect(await adapter.listAutosaves('s1')).toMatchObject([{ songId: 's1' }]);
    expect((await adapter.loadAutosave('s1')).text).toBe('{"notes":[1]}');
    // The same when a download is asked for although a dialog exists.
    const other = await make({ savePicker: async () => fakeHandle('x') });
    await other.adapter.autosave('s2', 'Dusk', '{}');
    await other.adapter.saveFile('dusk.song', Uint8Array.from([1]), { songId: 's2', forceDownload: true });
    expect(await other.adapter.pendingRestore()).toEqual([]);
    expect((await other.adapter.listAutosaves('s2')).length).toBe(1);
    // Writing back into the opened file is a real save and ends the copies.
    await other.adapter.saveFile('dusk.song', Uint8Array.from([1]), { songId: 's2', handle: fakeHandle('dusk.song') });
    expect(await other.adapter.listAutosaves('s2')).toEqual([]);
  });

  it('lists the songs kept on this computer and can stop offering one at start', async () => {
    const { adapter } = await make();
    await adapter.autosave('s1', 'Sunrise', '{}');
    expect(await adapter.listRecent()).toMatchObject([{ songId: 's1', title: 'Sunrise' }]);
    await adapter.declineRestore('s1');
    expect(await adapter.pendingRestore()).toEqual([]);
    expect((await adapter.listRecent()).length).toBe(1);
  });

  it('settings round trip', async () => {
    const { adapter } = await make();
    expect(await adapter.getSetting('view')).toBe(null);
    expect(await adapter.setSetting('view', 'simple')).toBe(true);
    expect(await adapter.getSetting('view')).toBe('simple');
  });

  it('keeps a recovery copy in a file when the browser keeps nothing (PLT-016)', async () => {
    const { adapter, b } = await make({}, { localStorage: undefined });
    expect(adapter.appInfo().storagePersistent).toBe(false);
    await adapter.autosave('s1', 'Sunrise', '{"notes":[7]}');
    const r = await adapter.saveRecoveryCopy('s1');
    expect(r).toMatchObject({ ok: true, how: 'download', name: 'recovery-copy.json' });
    const copy = adapter.readRecoveryCopy(b.script.blob.parts[0]);
    expect(copy).toMatchObject({ songId: 's1', title: 'Sunrise', text: '{"notes":[7]}' });
  });

  it('later recovery copies go to the same chosen file without asking again', async () => {
    const handle = fakeHandle('my-recovery.json');
    let asked = 0;
    const { adapter } = await make({ savePicker: async () => { asked++; return handle; } }, { localStorage: undefined });
    await adapter.autosave('s1', 'Sunrise', 'one');
    const first = await adapter.saveRecoveryCopy('s1');
    await adapter.autosave('s1', 'Sunrise', 'two');
    await adapter.saveRecoveryCopy('s1', { handle: first.handle });
    expect(asked).toBe(1);
    expect(handle.written.length).toBe(2);
    expect(adapter.readRecoveryCopy(handle.written[1]).text).toBe('two');
  });

  it('a file that is not a recovery copy is refused, not misread', async () => {
    const { adapter } = await make();
    expect(adapter.readRecoveryCopy(new TextEncoder().encode('{"text":"x"}'))).toBe(null);
    expect(adapter.readRecoveryCopy(Uint8Array.from([0xff, 0x00, 0x12]))).toBe(null);
    expect((await adapter.saveRecoveryCopy('nothing-here')).ok).toBe(false);
  });

  it('the recovery file and the platform code never hold the product name (NFR-009)', async () => {
    const { adapter, b } = await make({}, { localStorage: undefined });
    await adapter.autosave('s1', 'T', '{}');
    await adapter.saveRecoveryCopy('s1');
    expect(text(b.script.blob.parts[0]).toLowerCase()).not.toContain(identity.name.toLowerCase());
    for (const f of ['storage', 'recovery', 'files', 'web']) {
      expect(readFileSync(`src/platform/${f}.js`, 'utf8').toLowerCase()).not.toContain(identity.name.toLowerCase());
    }
  });
});
