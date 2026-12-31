// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: PLT-008, PLT-018, FMT-016. What the app does with whole songs:
// "Restore your work" at start and Earlier copies (docs/design/saving.md
// section 7). Pure logic over the real platform layer, with a fake browser.
'use strict';
const { describe, it, expect, load, gridOf } = require('../../helpers/harness.js');
const { fakeLocalStorage, fakeBrowser } = require('../../helpers/fakes.js');
const App = load('src/ui/song-files.js');
load('src/notation/text-tab.js');
load('src/ui/strings-notation-en.js');
load('src/ui/tracker-model.js');
// Open reads every type (import-export.md 12.1): the readers, loaded up front here.
load('src/formats/wav.js');
const { createStore, createKeeper, createSongFiles, tracker } = App.ui;
const { platform } = App;
const { createSong } = App.core;

const MINUTE = 60 * 1000;

// One computer: its storage outlives each "visit" (a start of the app).
function computer() {
  const localStorage = fakeLocalStorage();
  const clock = { t: 1000 * MINUTE };
  return { localStorage, clock };
}

// A visit: the app started on that computer. Timers are not used: the
// tests write copies with flush().
// opts: { keepsNothing: the browser keeps nothing (a private window),
//         ask: answers the "not kept anywhere" question }
async function visit(pc, script, opts) {
  const o = opts || {};
  const b = fakeBrowser(script || {});
  const adapter = await platform.createAdapter({
    window: b.window, document: b.document, localStorage: o.keepsNothing ? null : pc.localStorage, now: () => pc.clock.t,
    // The tabs of one browser share its locks.
    navigator: pc.locks ? { locks: pc.locks } : undefined,
  });
  const io = platform.createProjectIO(adapter);
  const store = createStore({ song: createSong({ rows: 8 }) });
  const keeper = createKeeper(store, {
    io: () => Promise.resolve(io), persistent: adapter.appInfo().storagePersistent,
    clock: { now: () => pc.clock.t, setTimeout: () => 0, clearTimeout: () => {} },
    tabs: { hold: (id) => adapter.holdSong(id), drop: (id) => adapter.dropSong(id) },
  });
  const files = createSongFiles(store, keeper, {
    adapter: () => Promise.resolve(adapter), io: () => Promise.resolve(io),
    clock: { now: () => pc.clock.t }, ask: o.ask, confirmNew: o.confirmNew, load: () => Promise.resolve(),
  });
  return { b, adapter, io, store, keeper, files };
}

let nextNote = 40;
function typeNote(store, row) {
  nextNote = nextNote >= 90 ? 40 : nextNote + 1;
  const r = row || 0;
  store.edit(() => tracker.editCell(gridOf(store.pattern()), 0, r, { note: nextNote, sample: 0 }), { pattern: store.patternIndex(), channel: 0, row: r });
  return nextNote;
}
const named = (store, title) => store.edit((song) => { song.title = title; return true; });
const songText = (store) => JSON.stringify(store.state.song);

describe('"Restore your work" at start', () => {
  it('offers nothing on a computer with no copies', async () => {
    const v = await visit(computer());
    expect(await v.files.startOffer()).toBe(null);
  });

  // Seen in the release run of 7 December 2026 (Firefox, under load): the
  // offer came after the first change, which was already kept, and offered
  // the song open in the same tab.
  it('never offers the song open in this tab, even when the offer comes after its first changes are kept', async () => {
    const v = await visit(computer());
    typeNote(v.store);
    await v.keeper.flush();
    expect((await v.adapter.pendingRestore()).map((p) => p.songId)).toEqual([v.keeper.info().songId]);
    expect(await v.files.startOffer()).toBe(null);
  });

  // The same, after another song has taken the first one's place in this
  // tab before the offer came: the first song's changes were made here,
  // in this visit, so they are not lost and not offered. Found from the
  // release run of 7 December 2026 (Firefox, under load): an offer that
  // came late put a dialog over a test, which then took the test's Ctrl+Z.
  it('never offers a song this tab has had open in this visit, after another song took its place', async () => {
    const v = await visit(computer());
    typeNote(v.store);
    await v.keeper.flush();
    const first = v.keeper.info().songId;
    v.store.setSong(createSong({ rows: 8 }));
    typeNote(v.store);
    await v.keeper.flush();
    expect(v.keeper.info().songId).not.toBe(first);
    expect((await v.adapter.pendingRestore()).map((p) => p.songId).sort()).toEqual([first, v.keeper.info().songId].sort());
    expect(await v.files.startOffer()).toBe(null);
  });

  it('never offers a lesson\'s own song kept for Carry on (lessons.md section 6)', async () => {
    const pc = computer();
    const before = await visit(pc);
    named(before.store, 'Blues lesson');
    typeNote(before.store);
    await before.keeper.flush();
    const lessonSong = before.keeper.info().songId;
    await before.adapter.setSetting('lessons', { lessons: { blues: { done: false, step: 4, songId: lessonSong } } });

    pc.clock.t += 4 * MINUTE;
    const after = await visit(pc);
    expect((await after.adapter.pendingRestore()).map((p) => p.songId)).toEqual([lessonSong]);
    expect(await after.files.startOffer()).toBe(null);
    // Once the lesson no longer holds it, it is offered as any song is.
    await after.adapter.setSetting('lessons', { lessons: { blues: { done: true, step: null, songId: null } } });
    expect((await after.files.startOffer()).first.songId).toBe(lessonSong);
  });

  it('offers a song left with changes, newest first, with its name and time', async () => {
    const pc = computer();
    const before = await visit(pc);
    named(before.store, 'Neon Harbour');
    typeNote(before.store);
    await before.keeper.flush();
    const left = songText(before.store);

    pc.clock.t += 4 * MINUTE;
    const after = await visit(pc);
    const offer = await after.files.startOffer();
    expect(offer.first).toMatchObject({ songId: before.keeper.info().songId, title: 'Neon Harbour', time: 1000 * MINUTE });
    expect(offer.older).toEqual([]);
    // With how long it plays, from the sequencer at the real frame rate:
    // 8 rows at speed 6 is 48 frames (saving.md 15, reading 9).
    expect(offer.first.seconds).toBe(App.core.playingSeconds(before.store.state.song));
    expect(offer.first.seconds).toBeCloseTo(48 / App.core.frameRate('ZX128'), 9);
    // Restore brings back exactly the song as it was left.
    expect((await after.files.restore(offer.first.songId)).ok).toBe(true);
    expect(songText(after.store)).toBe(left);
    // It carries on under the same id, as changes not yet saved.
    expect(after.keeper.info()).toMatchObject({ songId: offer.first.songId, unsaved: true, file: null });
  });

  it('lists the older copies of the first song, then the other songs offered, newest first', async () => {
    const pc = computer();
    const one = await visit(pc);
    named(one.store, 'Lava Caves');
    await one.keeper.flush();
    pc.clock.t += 60 * MINUTE;
    const two = await visit(pc);
    named(two.store, 'Neon Harbour');
    await two.keeper.flush();
    pc.clock.t += 11 * MINUTE;
    typeNote(two.store);
    await two.keeper.flush();
    pc.clock.t += 11 * MINUTE;
    typeNote(two.store);
    await two.keeper.flush();

    const three = await visit(pc);
    const offer = await three.files.startOffer();
    expect(offer.first.title).toBe('Neon Harbour');
    expect(offer.older.map((o) => [o.title, o.songId === offer.first.songId])).toEqual([
      ['Neon Harbour', true], ['Neon Harbour', true], ['Lava Caves', false],
    ]);
    expect(offer.older[0].time).toBeGreaterThan(offer.older[1].time);
  });

  it('an older copy opens that copy; the newer copies stay, and the song is not offered again', async () => {
    const pc = computer();
    const one = await visit(pc);
    typeNote(one.store, 0);
    await one.keeper.flush();
    const older = songText(one.store);
    pc.clock.t += 11 * MINUTE;
    typeNote(one.store, 1);
    await one.keeper.flush();
    const id = one.keeper.info().songId;

    const two = await visit(pc);
    const offer = await two.files.startOffer();
    expect((await two.files.restore(id, offer.older[0].seq)).ok).toBe(true);
    expect(songText(two.store)).toBe(older);
    // It goes on under an id of its own, so its autosaves cannot write over the newer copy.
    expect(two.keeper.info().songId).not.toBe(id);
    expect((await two.adapter.listAutosaves(id)).length).toBe(2);
    expect(await two.adapter.pendingRestore()).toEqual([]);
  });

  it('choosing one song does not offer the others again at the next start; they stay kept', async () => {
    const pc = computer();
    const one = await visit(pc);
    named(one.store, 'First');
    await one.keeper.flush();
    pc.clock.t += MINUTE;
    const two = await visit(pc);
    named(two.store, 'Second');
    await two.keeper.flush();

    const three = await visit(pc);
    const offer = await three.files.startOffer();
    await three.files.restoreFromOffer(offer, offer.first.songId);
    expect((await three.adapter.pendingRestore()).map((s) => s.title)).toEqual(['Second']);
    // The one restored is the song now open; the other is kept, not offered.
    const four = await visit(pc);
    await three.keeper.flush();
    expect((await four.adapter.listRecent()).map((s) => s.title).sort()).toEqual(['First', 'Second']);
  });

  it('Don\'t restore keeps the copies and does not offer the songs again until they change', async () => {
    const pc = computer();
    const one = await visit(pc);
    named(one.store, 'Kept');
    await one.keeper.flush();
    const two = await visit(pc);
    const offer = await two.files.startOffer();
    await two.files.declineStart(offer);
    expect(await two.files.startOffer()).toBe(null);
    expect((await two.adapter.listRecent()).map((s) => s.title)).toEqual(['Kept']);
    expect(two.keeper.info().unsaved).toBe(false);
  });
});

describe('Earlier copies of the open song', () => {
  it('lists the copies of the song now open, newest first, with any waiting change written first', async () => {
    const pc = computer();
    const v = await visit(pc);
    typeNote(v.store, 0);
    await v.keeper.flush();
    pc.clock.t += 11 * MINUTE;
    typeNote(v.store, 1);          // waiting, not yet written
    const list = await v.files.earlier();
    expect(list.length).toBe(2);
    expect(list[0].time).toBeGreaterThan(list[1].time);
    expect(list.every((c) => c.songId === v.keeper.info().songId)).toBe(true);
    expect(v.keeper.info().waiting).toBe(false);
  });

  it('opening an earlier copy brings it back; the song left behind keeps every copy', async () => {
    const pc = computer();
    const v = await visit(pc);
    typeNote(v.store, 0);
    await v.keeper.flush();
    const first = songText(v.store);
    pc.clock.t += 11 * MINUTE;
    typeNote(v.store, 1);
    const id = v.keeper.info().songId;
    const list = await v.files.earlier();
    expect((await v.files.restore(id, list[1].seq)).ok).toBe(true);
    expect(songText(v.store)).toBe(first);
    expect(v.keeper.info().songId).not.toBe(id);
    expect((await v.adapter.listAutosaves(id)).length).toBe(2);
    // The song left is kept under "Carry on", and not offered at the next start.
    expect(await v.adapter.pendingRestore()).toEqual([]);
  });

  it('a song with no copies yet has an empty list', async () => {
    const v = await visit(computer());
    expect(await v.files.earlier()).toEqual([]);
  });
});

describe('when a copy was made, in words', () => {
  const { timeAgo } = App.ui;
  // 21 November 2026, 15:30, in this computer's own time.
  const now = new Date(2026, 10, 21, 15, 30, 0).getTime();
  it('says how long ago within the hour, and the time of day after that', () => {
    expect(timeAgo(now - 20 * 1000, now)).toBe('just now');
    expect(timeAgo(now - 60 * 1000, now)).toBe('1 minute ago');
    expect(timeAgo(now - 4 * MINUTE - 5000, now)).toBe('4 minutes ago');
    expect(timeAgo(now - 59 * MINUTE, now)).toBe('59 minutes ago');
    expect(timeAgo(new Date(2026, 10, 21, 9, 5).getTime(), now)).toBe('Today, 09:05');
    expect(timeAgo(new Date(2026, 10, 20, 21, 40).getTime(), now)).toBe('Yesterday, 21:40');
    expect(timeAgo(new Date(2026, 10, 3, 8, 0).getTime(), now)).toBe('3 Nov, 08:00');
    // A clock that went back: not "in the future", just now.
    expect(timeAgo(now + 5000, now)).toBe('just now');
  });
});

describe('how long a song plays, in words (help text restore.length)', () => {
  const { songLength } = App.ui;
  it('gives minutes and seconds, seconds alone under a minute, and the singular for one', () => {
    expect(songLength(161)).toBe('2 minutes 41 seconds');
    expect(songLength(41)).toBe('41 seconds');
    expect(songLength(1)).toBe('1 second');
    expect(songLength(61)).toBe('1 minute 1 second');
    // Whole minutes drop "0 seconds".
    expect(songLength(120)).toBe('2 minutes');
    expect(songLength(60)).toBe('1 minute');
    expect(songLength(179.6)).toBe('3 minutes');
    expect(songLength(60.6)).toBe('1 minute 1 second');
    // To the nearest second.
    expect(songLength(40.4)).toBe('40 seconds');
    expect(songLength(0.2)).toBe('0 seconds');
  });
});

// ---- Step 3: Save, Save as, Open, Open recent (docs/design/saving.md 5 and 6)

const { fakeHandle, fakeFile, abort } = require('../../helpers/fakes.js');
const ext = App.identity.fileExtension;
const notice = (v) => v.store.state.notice;
const projectBytes = (song) => Array.from(App.core.writeProject(song).bytes);

describe('Save', () => {
  it('the first Save asks where, through the save dialog, named after the song; the copies go and the top bar says Saved', async () => {
    const pc = computer();
    const handle = fakeHandle('Neon Harbour' + ext);
    const asked = [];
    const v = await visit(pc, { savePicker: async (opts) => { asked.push(opts); return handle; } });
    named(v.store, 'Neon Harbour');
    await v.keeper.flush();
    const r = await v.files.save();
    expect(r).toMatchObject({ ok: true, how: 'picker' });
    expect(asked[0].suggestedName).toBe('Neon Harbour' + ext);
    expect(App.core.readProject(handle.written[0]).song.title).toBe('Neon Harbour');
    expect(v.keeper.info()).toMatchObject({ unsaved: false, waiting: false, file: { name: 'Neon Harbour' + ext, how: 'picker' } });
    expect(v.store.state.keeping).toBe('saved');
    expect(v.store.state.fileName).toBe('Neon Harbour' + ext);
    expect(notice(v)).toBe('Saved to Neon Harbour' + ext + '.');
    expect(await v.adapter.listAutosaves(v.keeper.info().songId)).toEqual([]);
  });

  it('an untitled song is offered as "Untitled song"', async () => {
    const asked = [];
    const v = await visit(computer(), { savePicker: async (opts) => { asked.push(opts); return fakeHandle('x' + ext); } });
    await v.files.save();
    expect(asked[0].suggestedName).toBe('Untitled song' + ext);
  });

  it('the next Save writes back into the same file without asking', async () => {
    const handle = fakeHandle('Song' + ext);
    let asked = 0;
    const v = await visit(computer(), { savePicker: async () => { asked++; return handle; } });
    await v.files.save();
    typeNote(v.store);
    expect(v.store.state.keeping).toBe('saving');
    const r = await v.files.save();
    expect(r.how).toBe('handle');
    expect(asked).toBe(1);
    expect(handle.written.length).toBe(2);
    expect(v.store.state.keeping).toBe('saved');
  });

  it('a change after saving is kept again, and the top bar says Autosaved', async () => {
    const v = await visit(computer(), { savePicker: async () => fakeHandle('Song' + ext) });
    await v.files.save();
    typeNote(v.store);
    await v.keeper.flush();
    expect(v.keeper.info().unsaved).toBe(true);
    expect(v.store.state.keeping).toBe('kept');
    expect((await v.adapter.listAutosaves(v.keeper.info().songId)).length).toBe(1);
  });

  it('where there is no save dialog it downloads: Saved, the copies kept, no offer at the next start', async () => {
    const pc = computer();
    const v = await visit(pc);
    named(v.store, 'Dusk');
    await v.keeper.flush();
    const r = await v.files.save();
    expect(r).toMatchObject({ ok: true, how: 'download' });
    expect(v.b.script.downloaded.name).toBe('Dusk' + ext);
    expect(v.store.state.keeping).toBe('saved');
    expect(notice(v)).toBe('Saved as a download: Dusk' + ext + '. Check your Downloads folder.');
    expect((await v.adapter.listAutosaves(v.keeper.info().songId)).length).toBe(1);
    const next = await visit(pc);
    expect(await next.files.startOffer()).toBe(null);
  });

  it('Simple view words the messages its own way', async () => {
    const v = await visit(computer());
    v.store.set({ view: 'simple' });
    await v.files.save();
    expect(notice(v)).toBe('Your song was downloaded as Untitled song' + ext + '. Look in your Downloads folder.');
  });

  it('a cancelled save changes nothing', async () => {
    const v = await visit(computer(), { savePicker: async () => { throw abort(); } });
    typeNote(v.store);
    const r = await v.files.save();
    expect(r).toMatchObject({ ok: false, cancelled: true });
    expect(v.keeper.info()).toMatchObject({ unsaved: true, file: null });
    expect(notice(v)).toBe('');
  });

  it('Save as always asks where, even when the song has a file', async () => {
    let asked = 0;
    const v = await visit(computer(), { savePicker: async () => { asked++; return fakeHandle('Song' + asked + ext); } });
    await v.files.save();
    await v.files.saveAs();
    expect(asked).toBe(2);
    expect(v.store.state.fileName).toBe('Song2' + ext);
  });
});

describe('Open', () => {
  it('opens a song file; the song left behind stays kept, and is not offered at the next start', async () => {
    const pc = computer();
    const song = createSong({ title: 'From disk' });
    const v = await visit(pc, { inputFile: fakeFile('From disk' + ext, projectBytes(song)) });
    named(v.store, 'Left');
    const leftId = v.keeper.info().songId;
    const r = await v.files.open();
    expect(r).toMatchObject({ ok: true });
    expect(v.store.state.song.title).toBe('From disk');
    expect(v.keeper.info()).toMatchObject({ unsaved: false, file: { name: 'From disk' + ext } });
    expect(v.keeper.info().songId).not.toBe(leftId);
    expect(v.store.state.keeping).toBe('saved');
    expect((await v.adapter.listRecent()).map((s) => s.title)).toEqual(['Left']);
    expect(await v.adapter.pendingRestore()).toEqual([]);
  });

  it('opens a song file whatever the case of its extension, since the file is read by what it holds', async () => {
    const lower = ext.toLowerCase();
    const upper = ext.toUpperCase();
    for (const e of [lower, upper]) {
      const song = createSong({ title: 'Case ' + e.slice(1) });
      const v = await visit(computer(), { inputFile: fakeFile('A song' + e, projectBytes(song)) });
      const r = await v.files.open();
      expect(r).toMatchObject({ ok: true });
      expect(v.store.state.song.title).toBe('Case ' + e.slice(1));
    }
  });

  it('a song opened with the file picker is saved back into that file', async () => {
    const handle = fakeHandle('Mine' + ext, projectBytes(createSong({ title: 'Mine' })));
    const v = await visit(computer(), { openPicker: async () => [handle] });
    await v.files.open();
    typeNote(v.store);
    const r = await v.files.save();
    expect(r.how).toBe('handle');
    expect(handle.written.length).toBe(1);
  });

  it('a cancelled open changes nothing', async () => {
    const v = await visit(computer());
    const before = v.keeper.info().songId;
    expect(await v.files.open()).toBe(null);
    expect(v.keeper.info().songId).toBe(before);
  });

  // Open reads a file by what it holds (import-export.md 12.1): a file
  // named as a PT3 that is no PT3 gets the PT3 reader's reason.
  it('a file that is not a song file is refused with the reason its reader gives, and the song stays', async () => {
    const v = await visit(computer(), { inputFile: fakeFile('tune.pt3', [1, 2, 3, 4]) });
    named(v.store, 'Stays');
    const r = await v.files.open();
    expect(r.ok).toBe(false);
    expect(v.store.state.song.title).toBe('Stays');
    expect(notice(v)).toMatch(/^Couldn’t open tune\.pt3: /);
  });

  // Help text S.5's sentence ends with one full stop. Lane check of
  // 3 December 2026: "Couldn't open x: The project file holds no song.."
  it('a project file with its song taken out is refused in one sentence, with one full stop', async () => {
    const text = JSON.parse(new TextDecoder().decode(App.core.writeProject(App.core.createSong({ rows: 8 })).bytes));
    delete text.song;
    const v = await visit(computer(), { inputFile: fakeFile('gone' + App.identity.fileExtension, Array.from(new TextEncoder().encode(JSON.stringify(text)))) });
    named(v.store, 'Stays');
    const r = await v.files.open();
    expect(r.ok).toBe(false);
    expect(v.store.state.song.title).toBe('Stays');
    expect(notice(v)).toBe('Couldn’t open gone' + App.identity.fileExtension + ': the project file holds no song.');
  });

  it('Open recent lists the songs kept on this computer, not the one open, and opens the newest copy', async () => {
    const pc = computer();
    const one = await visit(pc);
    named(one.store, 'Older song');
    await one.keeper.flush();
    const id = one.keeper.info().songId;
    const two = await visit(pc);
    named(two.store, 'Open now');
    await two.keeper.flush();
    expect((await two.files.recent()).map((s) => s.title)).toEqual(['Older song']);
    expect((await two.files.openRecent(id)).ok).toBe(true);
    expect(two.store.state.song.title).toBe('Older song');
    expect(two.keeper.info().songId).toBe(id);
    expect((await two.files.recent()).map((s) => s.title)).toEqual(['Open now']);
  });

  // import-export.md 12.1 point 4: Open recent lists every file opened or
  // saved, with its type shown, and opens it by the same route as Open.
  it('Open recent lists a file opened and a file saved, with its type, and opens one again as it is now', async () => {
    const first = projectBytes(createSong({ title: 'On disk' }));
    const handle = fakeHandle('On disk' + ext, first);
    const v = await visit(computer(), { openPicker: async () => [handle], savePicker: async () => fakeHandle('Copy.pt3') });
    await v.files.open();
    await v.adapter.saveFile('Copy.pt3', Uint8Array.from([1, 2]), {});
    const list = await v.files.recentFiles();
    expect(list.map((f) => [f.name, App.ui.fileTypeName(f.name)])).toEqual([['Copy.pt3', 'PT3'], ['On disk' + ext, App.ui.t('save.tile.project')]]);
    named(v.store, 'Changed here');
    // The file is read as it is now, not as it was when listed.
    handle.getFile = async () => fakeFile('On disk' + ext, projectBytes(createSong({ title: 'Changed on disk' })));
    expect((await v.files.openRecentFile(list[1].id)).ok).toBe(true);
    expect(v.store.state.song.title).toBe('Changed on disk');
    expect(v.keeper.info().file).toMatchObject({ name: 'On disk' + ext, handle });
  });

  it('Open recent: a file no longer there says so in the browser\'s words and leaves the list', async () => {
    const handle = fakeHandle('Gone' + ext, projectBytes(createSong({ title: 'Gone' })));
    const v = await visit(computer(), { openPicker: async () => [handle] });
    await v.files.open();
    named(v.store, 'Stays');
    handle.getFile = async () => { throw Object.assign(new Error('A requested file could not be found'), { name: 'NotFoundError' }); };
    const id = (await v.files.recentFiles())[0].id;
    expect((await v.files.openRecentFile(id)).ok).toBe(false);
    expect(v.store.state.song.title).toBe('Stays');
    expect(notice(v)).toBe('Couldn’t open Gone' + ext + ': a requested file could not be found.');
    expect(await v.files.recentFiles()).toEqual([]);
  });

  it('Open recent: a file that does not open is not listed', async () => {
    const v = await visit(computer(), { inputFile: fakeFile('tune.pt3', [1, 2, 3, 4]) });
    await v.files.open();
    expect(await v.files.recentFiles()).toEqual([]);
  });

  it('a file\'s type as Open recent names it', () => {
    expect(['a.pt3', 'b.MID', 'c.midi', 'd.wav', 'e' + ext.toUpperCase(), 'f.musicxml'].map(App.ui.fileTypeName))
      .toEqual(['PT3', 'MIDI', 'MIDI', 'WAV', App.ui.t('save.tile.project'), 'MUSICXML']);
  });

  it('New song starts an empty song; the one left stays kept', async () => {
    const v = await visit(computer());
    named(v.store, 'Before');
    await v.files.newSong();
    expect(v.store.state.song.title).toBe('');
    expect(v.keeper.info().unsaved).toBe(false);
    expect((await v.adapter.listRecent()).map((s) => s.title)).toEqual(['Before']);
  });
});

// ---- Import (docs/design/import-export.md section 2, help text S)

describe('Import', () => {
  // The readers load on first use; here they are loaded up front.
  load('src/formats/wav.js');
  const { formats } = App;
  const pt3Of = (song) => Array.from(formats.writePT3(song));
  const withSong = async (file, opts) => {
    const asked = [];
    const v = await visit(computer(), { inputFile: file }, opts);
    v.files = createSongFiles(v.store, v.keeper, {
      adapter: () => Promise.resolve(v.adapter), io: () => Promise.resolve(v.io), ask: opts && opts.ask, confirmNew: opts && opts.confirmNew,
      load: (group) => { asked.push(group); return Promise.resolve(); },
    });
    v.asked = asked;
    return v;
  };
  const tune = () => createSong({ title: 'Tune', rows: 8 });

  it('a song file comes in whatever the case of its extension', async () => {
    for (const e of [ext.toLowerCase(), ext.toUpperCase()]) {
      const v = await withSong(fakeFile('A song' + e, projectBytes(createSong({ title: 'Case ' + e.slice(1) }))));
      expect(await v.files.fileImport()).toMatchObject({ ok: true, kind: 'project' });
    }
  });

  it('a PT3 comes in as a new song; the song left stays kept; the status bar says so', async () => {
    const v = await withSong(fakeFile('tune.pt3', pt3Of(tune())));
    named(v.store, 'Left');
    const leftId = v.keeper.info().songId;
    const r = await v.files.fileImport();
    expect(r).toMatchObject({ ok: true, kind: 'pt3', name: 'tune.pt3', report: [] });
    expect(v.asked).toEqual(['formats']);
    expect(v.store.state.song.title).toBe('Tune');
    expect(v.keeper.info().songId).not.toBe(leftId);
    // Not saved: the PT3 is not the song's own file.
    expect(v.keeper.info().file).toBe(null);
    expect(v.keeper.info().unsaved).toBe(true);
    expect((await v.adapter.listRecent()).map((s) => s.title)).toContain('Left');
    expect(notice(v)).toBe('Opened tune.pt3.');
  });

  it('a file the desktop opened in the installed app comes in as Import does, with no chooser (PLT-006)', async () => {
    const v = await withSong(fakeFile('unused.pt3', []));
    named(v.store, 'Left');
    const leftId = v.keeper.info().songId;
    const r = await v.files.openLaunched({ name: 'tune.pt3', bytes: new Uint8Array(pt3Of(tune())), handle: null });
    expect(r).toMatchObject({ ok: true, kind: 'pt3', name: 'tune.pt3' });
    expect(v.asked).toEqual(['formats']);
    expect(v.store.state.song.title).toBe('Tune');
    expect(v.keeper.info().songId).not.toBe(leftId);
    expect(v.b.log.some((e) => e.click === 'input')).toBe(false);
    expect((await v.adapter.listRecent()).map((s) => s.title)).toContain('Left');
  });

  it('a file the desktop opened that is not a song says why', async () => {
    const v = await withSong(fakeFile('unused.pt3', []));
    const r = await v.files.openLaunched({ name: 'junk.pt3', bytes: new Uint8Array([1, 2, 3, 4]), handle: null });
    expect(r.ok).toBe(false);
    expect(notice(v)).toContain('junk.pt3');
  });

  it('the chooser offers PT3, STC, the project file, the three chip recordings, MIDI, MOD and MusicXML, and no sound recordings (FMT-010, FMT-011, FMT-014, NOT-010, NOT-020)', async () => {
    const v = await withSong(fakeFile('tune.pt3', pt3Of(tune())));
    await v.files.fileImport();
    const accept = v.b.log.find((e) => e.click === 'input').accept.split(',');
    // One Open for every type (import-export.md 12.1): the project file
    // first (and the .xay the app writes, FMT-042), then the songs, the sounds file and the chip recordings.
    expect(accept).toEqual([...App.core.openableSongExtensions().map((e) => (e[0] === '.' ? e : '.' + e)), '.pt3', '.stc', '.sqt', '.stp', '.mid', '.midi', '.mod', '.musicxml', '.mxl', '.xml', '.txt', App.identity.soundFileExtension, '.psg', '.ym', '.vgm']);
  });

  // One Open, one Save, 5 December 2026, item 1: Open takes the sounds file too; its sounds go to My
  // sounds, as Import sounds did, and the song open stays.
  it('a sounds file opened goes to My sounds, and the song stays', async () => {
    const given = [];
    const file = fakeFile('Kit' + App.identity.soundFileExtension, [123, 125]);
    const v = await visit(computer(), { inputFile: file });
    v.files = createSongFiles(v.store, v.keeper, {
      adapter: () => Promise.resolve(v.adapter), io: () => Promise.resolve(v.io), load: () => Promise.resolve(),
      sounds: (f) => { given.push(f.name); return Promise.resolve(); },
    });
    named(v.store, 'Mine');
    const id = v.keeper.info().songId;
    const r = await v.files.open();
    expect(r).toMatchObject({ ok: true, kind: 'sounds' });
    expect(given).toEqual(['Kit' + App.identity.soundFileExtension]);
    expect(v.store.state.song.title).toBe('Mine');
    expect(v.keeper.info().songId).toBe(id);
  });

  // Copy a whole song is withdrawn (NOT-020): a sound recording is not a song.
  it('a sound recording is not made into a song: the status bar says why, and the song stays (NOT-020)', async () => {
    const wav = [...'RIFF'].map((c) => c.charCodeAt(0)).concat([0, 0, 0, 0], [...'WAVE'].map((c) => c.charCodeAt(0)));
    const v = await withSong(fakeFile('guitar-riff.wav', wav));
    named(v.store, 'Mine');
    const id = v.keeper.info().songId;
    const r = await v.files.fileImport();
    expect(r).toMatchObject({ ok: false, recording: true });
    expect(v.store.state.song.title).toBe('Mine');
    expect(v.keeper.info().songId).toBe(id);
    expect(notice(v)).toBe(App.ui.t('recording.not-song', { file: 'guitar-riff.wav' }, v.store.state.view));
    expect(notice(v)).toContain('guitar-riff.wav');
  });

  it('a sound recording is known by how it starts when its name does not say, and is refused the same way', async () => {
    const v = await withSong(fakeFile('song', []));
    named(v.store, 'Mine');
    const r = await v.files.openLaunched({ name: 'untitled', bytes: new Uint8Array([...'OggS'].map((c) => c.charCodeAt(0)).concat([0, 2, 0, 0])), handle: null });
    expect(r).toMatchObject({ ok: false, recording: true });
    expect(v.store.state.song.title).toBe('Mine');
    expect(notice(v)).toContain('untitled');
  });

  it('the sound recording words have both views', () => {
    for (const view of ['simple', 'pro']) {
      const text = App.ui.t('recording.not-song', { file: 'x.wav' }, view);
      expect(text.length > 0 && text !== 'recording.not-song').toBe(true);
    }
  });

  it('replaceSong puts a song in place of the open one with no question, and keeps the one left', async () => {
    const asked = [];
    const v = await withSong(fakeFile('x.wav', [0]), { ask: () => { asked.push(1); return Promise.resolve('cancel'); } });
    named(v.store, 'Left');
    typeNote(v.store);
    await v.files.replaceSong(createSong({ title: 'Back', rows: 8 }));
    expect(v.store.state.song.title).toBe('Back');
    expect(asked).toEqual([]);
    expect((await v.adapter.listRecent()).map((s) => s.title)).toContain('Left');
  });

  it('the hint of the picker lists STC and guitar tab, in the settled wording (help text W.18)', async () => {
    expect(App.ui.t('import.formats')).toBe('PT3, STC, MIDI, MOD, MusicXML, guitar tab (.txt) or a ' + App.identity.name + ' project');
    const v = await withSong(fakeFile('tune.pt3', pt3Of(tune())));
    let asked = null;
    const openFile = v.adapter.openFile;
    v.adapter.openFile = (options) => { asked = options; return openFile.call(v.adapter, options); };
    await v.files.fileImport();
    expect(asked.description).toBe(App.ui.t('import.formats'));
  });

  // An STC song (FMT-014): the reader is in the formats group.
  describe('an STC song', () => {
    load('src/formats/stc.js');
    const { build, line } = require('../../helpers/stc-file.js');
    const stc = () => Array.from(build({
      delay: 4,
      samples: [{ number: 1, lines: Array.from({ length: 32 }, () => line(12, 0, true, 0, false, true)), repeat: 1, length: 32 }],
      positions: [[1, 0], [1, 2]],
      patterns: [{ number: 1, channels: [[0xa1 + 3, 0x61, 12, 0xff], [0xa1 + 3, 0x81, 0xff], [0xa1 + 3, 0x81, 0xff]] }]
    }));

    it('comes in as a new song named after its file, and says it may sound slightly different', async () => {
      const v = await withSong(fakeFile('Old tune.stc', stc()));
      named(v.store, 'Left');
      const r = await v.files.fileImport();
      expect(r).toMatchObject({ ok: true, kind: 'stc', name: 'Old tune.stc' });
      expect(v.asked).toEqual(['formats']);
      expect(v.store.state.song.title).toBe('Old tune');
      expect(v.store.state.song.positions).toEqual([0, 1]);
      expect(r.report).toContain(App.ui.t('import.stc.approx'));
      expect(App.ui.t('import.stc.approx')).toBe('This song may sound slightly different from the original.');
      expect(v.keeper.info().unsaved).toBe(true);
      expect((await v.adapter.listRecent()).map((s) => s.title)).toContain('Left');
    });

    it('a damaged STC file is refused with the reason, and the song stays', async () => {
      const bytes = stc();
      const v = await withSong(fakeFile('broken.stc', bytes.slice(0, bytes.length - 1)));
      named(v.store, 'Left');
      const r = await v.files.fileImport();
      expect(r.ok).toBe(false);
      expect(notice(v)).toMatch(/^Couldn’t open broken\.stc: the STC file is damaged/);
      expect(v.store.state.song.title).toBe('Left');
    });
  });

  it('the chooser names what it takes in the hint of the picker (import.formats)', () => {
    expect(App.ui.t('import.formats')).toBe('PT3, STC, MIDI, MOD, MusicXML, guitar tab (.txt) or a ' + App.identity.name + ' project');
  });

  // A MusicXML score (NOT-010): the reader is the engine's, loaded on first
  // use; here a stand-in with the engine's documented shape stands for it.
  describe('a MusicXML score', () => {
    const keep = {};
    const stub = (result) => {
      ['importMusicXML', 'isMusicXML'].forEach((k) => { if (!(k in keep)) keep[k] = formats[k]; });
      formats.importMusicXML = (bytes, o) => (typeof result === 'function' ? result(bytes, o) : result);
    };
    const restore = () => { Object.keys(keep).forEach((k) => { formats[k] = keep[k]; }); };
    const words = {};
    ['musicxml.import.parts', 'musicxml.import.staff', 'musicxml.import.part.tune', 'import.none', 'musicxml.import.octave', 'musicxml.import.octave.one', 'musicxml.refuse.not-musicxml']
      .forEach((id) => { if (!App.ui.hasString(id)) words[id] = id + ' {n} {tune} {name} {staff}'; });
    if (Object.keys(words).length) App.ui.addStrings('en', words);
    const score = (extra) => Object.assign({ ok: true, song: createSong({ title: 'Score', rows: 8 }),
      report: { notes: [{ id: 'octave', values: { n: 1 } }], parts: { tune: [{ name: 'Flute', staff: null }, { name: 'Piano', staff: 1 }], chords: [], bass: [], drums: [] } } }, extra);
    const bytes = new TextEncoder().encode('<?xml version="1.0"?><score-partwise></score-partwise>');

    it('each ending is offered and a .xml or .musicxml file comes in as a new song with a report, the group loaded on first use', async () => {
      for (const name of ['score.musicxml', 'score.xml', 'score.mxl']) {
        stub(score());
        const v = await withSong(fakeFile(name, Array.from(bytes)));
        const r = await v.files.fileImport();
        restore();
        expect(r.ok, name).toBe(true);
        expect(r.kind).toBe('musicxml');
        expect(v.asked).toContain('musicxml');
        expect(v.store.state.song.title).toBe('Score');
        expect(r.report.length).toBe(2);
        expect(r.report[0]).toContain('Flute');
        expect(r.report[0]).toContain('Piano');
      }
    });
    it('a file that starts like XML is read as a score whatever its ending', async () => {
      stub(score());
      const v = await withSong(fakeFile('score.txt', Array.from(bytes)));
      const r = await v.files.openLaunched({ name: 'score.txt', bytes, handle: null });
      restore();
      expect(r.kind).toBe('musicxml');
    });
    it('a .xml that is not a score is refused with the reason, and the song stays', async () => {
      stub({ ok: false, id: 'musicxml.refuse.not-musicxml' });
      const v = await withSong(fakeFile('notes.xml', Array.from(bytes)));
      const before = JSON.stringify(v.store.state.song);
      const r = await v.files.fileImport();
      restore();
      expect(r.ok).toBe(false);
      expect(JSON.stringify(v.store.state.song)).toBe(before);
      expect(notice(v)).toContain('notes.xml');
    });
  });

  it('a PT3 with no title is named after its file', async () => {
    const v = await withSong(fakeFile('Night drive.pt3', pt3Of(createSong({ rows: 8 }))));
    await v.files.fileImport();
    expect(v.store.state.song.title).toBe('Night drive');
  });

  it('what the import changed comes back worded, one sentence each, and the status bar is left for the dialog', async () => {
    const bytes = pt3Of(tune());
    bytes[0x64] = 0;   // speed 0: repaired to 1 and reported
    const v = await withSong(fakeFile('tune.pt3', bytes));
    const r = await v.files.fileImport();
    expect(r.ok).toBe(true);
    expect(r.report).toEqual(['The file gives a speed of 0; 1 is used.']);
    expect(r.title).toBe('What changed when tune.pt3 came in');
    expect(notice(v)).toBe('');
  });

  it('the report uses the design wording where there is one, singular and plural, in either view', () => {
    const say = App.ui.importSentences;
    expect(say([{ id: 'unset-spacing', values: { n: 2 } }], 'pro')).toEqual([
      '2 channels end a line before the file has set a line spacing. Other players stay silent on such a channel until a later pattern sets one, and ' + App.identity.name + ' does the same.']);
    expect(say([{ id: 'unset-spacing', values: { n: 1 } }], 'pro')[0]).toMatch(/^1 channel ends a line/);
    expect(say([{ id: 'split-pattern', values: { n: 3 } }], 'simple')).toEqual(['3 blocks were copied so that the song plays as it was written.']);
    expect(say([{ id: 'loop-differs', values: {} }], 'simple')).toEqual(['This song would play differently the second time round in other players. ' + App.identity.name + ' keeps the first way.']);
    // Every id the importer can give has words.
    for (const id of ['position-count', 'loop-past-end', 'speed-zero', 'misaligned', 'sample-zero', 'ornament-zero', 'old-glide',
      'sample-empty', 'sample-loop', 'ornament-empty', 'ornament-loop', 'pattern-long', 'pattern-empty', 'unset-spacing', 'split-pattern', 'loop-differs']) {
      for (const n of [1, 2]) for (const view of ['pro', 'simple']) {
        expect(say([{ id, values: { n, v: 4, max: 256, list: 3 } }], view)[0], id).not.toMatch(/^\[|\{[a-z]+\}/);
      }
    }
  });

  it('a project file chosen in Import is simply opened, as Open would', async () => {
    const v = await withSong(fakeFile('Mine' + ext, projectBytes(createSong({ title: 'Mine' }))));
    const r = await v.files.fileImport();
    expect(r).toMatchObject({ ok: true, kind: 'project' });
    expect(v.store.state.song.title).toBe('Mine');
    expect(v.keeper.info()).toMatchObject({ unsaved: false, file: { name: 'Mine' + ext } });
  });

  it('a recording (PSG, YM or VGM) is not made into a song: the status bar says why, and the song stays', async () => {
    const frames = [[0, 1, 0, 0, 0, 0, 0, 0x38, 15, 0, 0, 0, 0, 0]];
    const kinds = {
      'a.psg': formats.writePSG(frames),
      'b.ym': formats.writeYM(frames, {}),
      'c.vgm': formats.writeVGM(frames, {}),
    };
    for (const [name, bytes] of Object.entries(kinds)) {
      const v = await withSong(fakeFile(name, Array.from(bytes)));
      named(v.store, 'Stays');
      const r = await v.files.fileImport();
      expect(r, name).toMatchObject({ ok: false, recording: true });
      expect(v.store.state.song.title).toBe('Stays');
      expect(notice(v)).toBe(name + ' is a recording of the chip, with no notes to edit. Turning recordings into songs comes in a later version.');
    }
  });

  it('a damaged file or one of another kind is refused with the reason, and nothing else changes', async () => {
    const bytes = pt3Of(tune()).slice(0, 0xd0);
    const v = await withSong(fakeFile('broken.pt3', bytes));
    named(v.store, 'Stays');
    const r = await v.files.fileImport();
    expect(r.ok).toBe(false);
    expect(v.store.state.song.title).toBe('Stays');
    expect(notice(v)).toMatch(/^Couldn’t open broken\.pt3: the PT3 file is damaged[^.]*\.$/);
    // A file that is no kind of song {app} reads has a sentence of its own,
    // in both views, and the song stays.
    const w = await withSong(fakeFile('notes.dat', [1, 2, 3, 4]));
    named(w.store, 'Stays');
    const unknown = await w.files.fileImport();
    expect(unknown).toMatchObject({ ok: false });
    expect(w.store.state.song.title).toBe('Stays');
    expect(notice(w)).toBe(App.ui.t('import.unknown-kind'));
    expect(App.ui.t('import.unknown-kind')).toMatch(/^This file isn't a kind of song .+ can open\.$/);
    w.store.set({ view: 'simple' });
    await w.files.fileImport();
    expect(notice(w)).toBe(App.ui.t('import.unknown-kind'));
    // Named as a PT3 but not one inside: still the PT3 reader's own words.
    const p = await withSong(fakeFile('odd.pt3', [1, 2, 3, 4]));
    await p.files.fileImport();
    expect(notice(p)).toBe('Couldn’t open odd.pt3: the file is not a PT3 song.');
  });

  it('a reader that fails in a way it does not name still ends in words, and the song stays', async () => {
    const keepPT3 = formats.importPT3;
    formats.importPT3 = () => { throw new TypeError("Cannot read properties of undefined (reading 'parts')"); };
    const v = await withSong(fakeFile('odd.pt3', pt3Of(tune())));
    named(v.store, 'Stays');
    let r;
    try { r = await v.files.fileImport(); } finally { formats.importPT3 = keepPT3; }
    expect(r.ok).toBe(false);
    expect(v.store.state.song.title).toBe('Stays');
    expect(notice(v)).toBe('Couldn’t open odd.pt3: ' + App.ui.t('importer.unforeseen').charAt(0).toLowerCase() + App.ui.t('importer.unforeseen').slice(1).replace(/\.$/, '') + '.');
  });

  it('a damaged file named as a project gives the project reader\'s reason, not that it is no PT3', async () => {
    const v = await withSong(fakeFile('Broken' + ext, Array.from(Buffer.from('{"mark": "not ours"'))));
    named(v.store, 'Stays');
    const r = await v.files.fileImport();
    expect(r.ok).toBe(false);
    expect(v.store.state.song.title).toBe('Stays');
    expect(notice(v)).toMatch(/^Couldn’t open Broken.*: the file is not a project/);
    expect(notice(v)).not.toContain('PT3');
  });

  it('a text file is read as tab; one with no tab in it is refused with the reason, and nothing else changes', async () => {
    const w = await withSong(fakeFile('notes.txt', Array.from(Buffer.from('Shopping list, milk, bread'))));
    named(w.store, 'Stays');
    const r = await w.files.fileImport();
    expect(r.ok).toBe(false);
    expect(w.asked.includes('notation')).toBe(true);
    expect(notice(w)).toBe('Couldn’t open notes.txt: no guitar or bass tab was found in this file.');
    expect(w.store.state.song.title).toBe('Stays');
  });

  it('a cancelled import changes nothing', async () => {
    const v = await withSong(null);
    const before = v.keeper.info().songId;
    expect(await v.files.fileImport()).toBe(null);
    expect(v.keeper.info().songId).toBe(before);
  });

  it('the words of section S', () => {
    const t = App.ui.t;
    expect(t('import.done', { file: 'x.pt3' })).toBe('Opened x.pt3.');
    expect(t('import.done', { file: 'x.pt3' }, 'simple')).toBe('Your song is in.');
    expect(t('import.report.title', { file: 'x.pt3' }, 'simple')).toBe('A few things changed when your song came in');
    expect(t('import.recording', { file: 'x.ym' }, 'simple')).toBe('That file is a recording, not a song, so it can’t be edited yet.');
    expect(t('common.ok')).toBe('OK');
  });

  const REPAIRS = ['position-count', 'loop-past-end', 'speed-zero', 'misaligned', 'sample-zero', 'ornament-zero', 'old-glide',
    'sample-empty', 'sample-loop', 'ornament-empty', 'ornament-loop', 'pattern-long', 'pattern-empty'];

  it('help text S.2 words every sentence; no stand-in is left', () => {
    const say = App.ui.importSentences;
    expect(App.ui.hasString('pt3.import.unset-spacing.one')).toBe(true);
    expect(App.ui.hasString('pt3.import.split-pattern.one')).toBe(true);
    for (const id of REPAIRS) expect(App.ui.hasString('pt3.import.' + id), id).toBe(true);
    for (const id of [...REPAIRS, 'misaligned.one', 'unset-spacing.one', 'split-pattern.one']) {
      expect(App.ui.hasString('placeholder.pt3.import.' + id), id).toBe(false);
    }
    expect(say([{ id: 'speed-zero', values: {} }], 'pro')).toEqual(['The file gives a speed of 0; 1 is used.']);
  });

  it('in Simple view the reader\'s repairs together give one line; the design\'s own sentences stay', () => {
    const say = App.ui.importSentences;
    const notes = [{ id: 'speed-zero', values: {} }, { id: 'loop-differs', values: {} }, { id: 'sample-loop', values: { n: 1 } }];
    expect(say(notes, 'simple')).toEqual([
      'The file had a few small faults. ' + App.identity.name + ' fixed them so the song plays.',
      'This song would play differently the second time round in other players. ' + App.identity.name + ' keeps the first way.',
    ]);
    expect(say(notes, 'pro').length).toBe(3);
  });
});

// ---- Wording (help text R.5 and R.6, 21 November 2026)

describe('the words for keeping songs', () => {
  const { readFileSync } = require('node:fs');
  const { t } = App.ui;
  it('come from help text R.5 and R.6', () => {
    expect(t('restore.button', { song: 'Neon Harbour' })).toBe('Restore Neon Harbour');
    expect(t('status.hint.restore')).toBe('Restore your song, or choose “Don’t restore” to start fresh');
    expect(t('restore.earlier.none')).toBe('There are no earlier copies of this song yet.');
    expect(t('recent.none')).toBe('No other songs are kept on this computer yet.');
    expect(t('common.close')).toBe('Close');
    expect(t('file.description')).toBe(App.identity.name + ' song');
    expect(t('time.now')).toBe('just now');
    expect(t('time.minutes', { n: 4 })).toBe('4 minutes ago');
    expect(t('time.months').split(' · ')).toEqual(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']);
  });
  it('word a copy whose length cannot be measured by restore.changed.short (help text R.5)', () => {
    expect(t('restore.changed.short', { ago: 'just now' })).toBe('Last changed just now');
  });
  it('use no stand-in ids', () => {
    const left = [];
    for (const file of ['src/start.js', 'src/ui/song-files.js', 'src/ui/dialogs.js', 'src/ui/file-menu.js', 'src/ui/frame.js', 'src/ui/strings-en.js']) {
      const source = readFileSync(file, 'utf8');
      for (const m of source.matchAll(/'(placeholder\.(?:restore|status\.restore|earlier|close|time|file|recent|untitled|backup)[a-z.-]*)'/g)) {
        left.push(file + ': ' + m[1]);
      }
    }
    expect(left).toEqual([]);
  });
});

// ---- Step 4: the leave warning, the reminder, and the "Not kept" path
// (docs/design/saving.md 8 to 10)

describe('the leave warning is armed only when work could be lost', () => {
  it('not for a new song, nor once its copy is written, nor after a save', async () => {
    const handle = fakeHandle('x' + ext);
    const v = await visit(computer(), { savePicker: async () => handle });
    expect(v.keeper.atRisk()).toBe(false);
    typeNote(v.store);
    // A copy is waiting to be written.
    expect(v.keeper.atRisk()).toBe(true);
    await v.keeper.flush();
    // Not just because the song has no file: the copy has it.
    expect(v.keeper.atRisk()).toBe(false);
    typeNote(v.store);
    await v.files.save();
    expect(v.keeper.atRisk()).toBe(false);
  });

  it('always while nothing is kept and the song has changed', async () => {
    const v = await visit(computer(), null, { keepsNothing: true });
    expect(v.keeper.atRisk()).toBe(false);
    typeNote(v.store);
    await v.keeper.flush();
    expect(v.keeper.atRisk()).toBe(true);
  });
});

describe('when the browser keeps nothing', () => {
  const NOT_KEPT = 'This browser isn’t keeping automatic copies. Save a file to keep your song.';
  it('says so once per song, in the status bar, with Save a file', async () => {
    const v = await visit(computer(), null, { keepsNothing: true });
    typeNote(v.store);
    expect(v.store.state.keeping).toBe('not-kept');
    expect(notice(v)).toBe(NOT_KEPT);
    // The status bar offers Save a file with that sentence.
    expect(v.store.state.noticeAction).toMatchObject({ notice: NOT_KEPT, label: 'save.panel.save-file' });
    v.store.set({ notice: '' });
    typeNote(v.store);
    expect(notice(v)).toBe('');
    // A new song is told again.
    await v.files.newSong();
    typeNote(v.store);
    expect(notice(v)).toBe(NOT_KEPT);
  });

  it('in Simple view says it in plain words', async () => {
    const v = await visit(computer(), null, { keepsNothing: true });
    v.store.set({ view: 'simple' });
    typeNote(v.store);
    expect(notice(v)).toBe('This song isn’t being kept anywhere yet. Save a file to keep it.');
  });

  it('opening or starting another song asks first: Cancel stays, Save a file saves and goes on, Don’t save goes on', async () => {
    const answers = [];
    let asked = 0;
    const handle = fakeHandle('x' + ext);
    const v = await visit(computer(), { savePicker: async () => handle }, {
      keepsNothing: true, ask: () => { asked++; return Promise.resolve(answers.shift()); },
    });
    named(v.store, 'Only on screen');
    typeNote(v.store);
    answers.push('cancel');
    await v.files.newSong();
    expect(asked).toBe(1);
    expect(v.store.state.song.title).toBe('Only on screen');
    answers.push('save');
    await v.files.newSong();
    expect(App.core.readProject(handle.written[0]).song.title).toBe('Only on screen');
    expect(v.store.state.song.title).not.toBe('Only on screen');
    // A new song with no changes has nothing to lose: no question.
    await v.files.newSong();
    expect(asked).toBe(2);
    named(v.store, 'Second');
    answers.push('dont');
    await v.files.open();
    expect(asked).toBe(3);
    answers.push('dont');
    await v.files.newSong();
    expect(asked).toBe(4);
    expect(v.store.state.song.title).not.toBe('Second');
  });

  it('a save cancelled from the question leaves the song open', async () => {
    const v = await visit(computer(), { savePicker: async () => { throw abort(); } }, { keepsNothing: true, ask: () => Promise.resolve('save') });
    named(v.store, 'Stays');
    await v.files.newSong();
    expect(v.store.state.song.title).toBe('Stays');
  });

  it('where the browser keeps copies, another song never asks', async () => {
    let asked = 0;
    const v = await visit(computer(), null, { ask: () => { asked++; return Promise.resolve('cancel'); } });
    typeNote(v.store);
    await v.files.newSong();
    expect(asked).toBe(0);
  });
});

describe('Keep a backup file…', () => {
  it('asks for a file once, writes the song to it, and rewrites it at every autosave; the song then counts as kept', async () => {
    const handle = fakeHandle('Lava Caves' + ext);
    let asked = 0;
    const v = await visit(computer(), { savePicker: async () => { asked++; return handle; } }, { keepsNothing: true });
    named(v.store, 'Lava Caves');
    typeNote(v.store);
    expect(v.store.state.keeping).toBe('not-kept');
    const r = await v.files.backup();
    expect(r).toMatchObject({ ok: true });
    expect(App.core.readProject(handle.written[0]).song.title).toBe('Lava Caves');
    expect(v.keeper.info().backup).toMatchObject({ name: 'Lava Caves' + ext });
    expect(v.store.state.keeping).toBe('kept');
    // The status bar no longer says the song is kept nowhere.
    expect(notice(v)).toBe('');
    expect(v.keeper.atRisk()).toBe(false);
    // The backup is not the song's file: Save still asks where.
    expect(v.keeper.info().file).toBe(null);
    const note = typeNote(v.store);
    await v.keeper.flush();
    expect(asked).toBe(1);
    expect(handle.written.length).toBe(2);
    expect(App.core.readProject(handle.written[1]).song.patterns[0].channels['1A'][0].note).toBe(note);
  });

  it('if the file can no longer be written, the song is "Not saved" again, and no dialog or download appears', async () => {
    let refuse = false;
    const handle = fakeHandle('x' + ext);
    const write = handle.createWritable;
    handle.createWritable = async () => { if (refuse) { const e = new Error('gone'); e.name = 'NotFoundError'; throw e; } return write(); };
    let asked = 0;
    const v = await visit(computer(), { savePicker: async () => { asked++; return handle; } }, { keepsNothing: true });
    typeNote(v.store);
    await v.files.backup();
    refuse = true;
    typeNote(v.store);
    await v.keeper.flush();
    expect(v.store.state.keeping).toBe('not-kept');
    expect(asked).toBe(1);
    expect(v.b.script.downloaded).toBe(undefined);
  });

  it('a new song does not take over the backup file of the one before', async () => {
    const handle = fakeHandle('x' + ext);
    const v = await visit(computer(), { savePicker: async () => handle }, { keepsNothing: true, ask: () => Promise.resolve('dont') });
    typeNote(v.store);
    await v.files.backup();
    await v.files.newSong();
    expect(v.keeper.info().backup).toBe(null);
    typeNote(v.store);
    await v.keeper.flush();
    expect(handle.written.length).toBe(1);
  });

  it('cancelled, nothing changes', async () => {
    const v = await visit(computer(), { savePicker: async () => { throw abort(); } }, { keepsNothing: true });
    typeNote(v.store);
    expect((await v.files.backup()).ok).toBe(false);
    expect(v.store.state.keeping).toBe('not-kept');
  });

  it('where the browser cannot write to a file as it goes, explains that each save is a download, and offers Save a file', async () => {
    const v = await visit(computer(), null, { keepsNothing: true });
    typeNote(v.store);
    const r = await v.files.backup();
    expect(r.ok).toBe(false);
    expect(v.b.script.downloaded).toBe(undefined);
    // Help text R.3, save.backup.download.
    expect(notice(v)).toBe('This browser can’t keep writing to a backup file, so each save is a download. Save a file to keep your song.');
    expect(App.ui.t('save.backup.download', null, 'simple')).toBe('This browser can’t keep a backup file for you. Save a file to keep your song.');
    expect(App.ui.hasString('placeholder.backup.download')).toBe(false);
    expect(v.store.state.noticeAction).toMatchObject({ notice: notice(v), label: 'save.panel.save-file' });
  });
});

describe('a reminder to save a file', () => {
  const REMIND = 15 * MINUTE;
  const REMINDER = 'Changes are kept on this computer only. Save a file to have your own copy.';
  it('after 15 minutes of work on a song never saved to a file, once, with Save a file', async () => {
    const pc = computer();
    const v = await visit(pc);
    typeNote(v.store);
    pc.clock.t += REMIND - 1000;
    typeNote(v.store);
    expect(notice(v)).toBe('');
    pc.clock.t += 1000;
    typeNote(v.store);
    expect(notice(v)).toBe(REMINDER);
    expect(v.store.state.noticeAction).toMatchObject({ notice: REMINDER, label: 'save.panel.save-file' });
    // Nothing repeats in the same session, for this song or another.
    v.store.set({ notice: '' });
    pc.clock.t += REMIND;
    typeNote(v.store);
    await v.files.newSong();
    typeNote(v.store);
    pc.clock.t += REMIND;
    typeNote(v.store);
    expect(notice(v)).toBe('');
  });

  it('not for a song with a file', async () => {
    const pc = computer();
    const v = await visit(pc, { savePicker: async () => fakeHandle('x' + ext) });
    typeNote(v.store);
    await v.files.save();
    v.store.set({ notice: '' });
    pc.clock.t += REMIND;
    typeNote(v.store);
    expect(notice(v)).toBe('');
  });

  it('in Simple view, in plain words', async () => {
    const pc = computer();
    const v = await visit(pc);
    v.store.set({ view: 'simple' });
    typeNote(v.store);
    pc.clock.t += REMIND;
    typeNote(v.store);
    expect(notice(v)).toBe('Tip: save a file too, so you always have your own copy.');
  });
});

// ---- Step 5: more than one tab (docs/design/saving.md 11)

describe('one tab per song', () => {
  const { fakeLocks } = require('../../helpers/fakes.js');
  const tick = () => new Promise((r) => setTimeout(r, 0));
  // Two tabs of one browser on one computer.
  async function twoTabs() {
    const pc = computer();
    pc.locks = fakeLocks();
    const a = await visit(pc);
    named(a.store, 'Neon Harbour');
    typeNote(a.store);
    await a.keeper.flush();
    await tick();
    const b = await visit(pc);
    await tick();
    return { pc, a, b, id: a.keeper.info().songId };
  }

  it('a song open in another tab is not opened again: Open recent says so, and offers Open a copy', async () => {
    const { a, b, id } = await twoTabs();
    const before = b.keeper.info().songId;
    const r = await b.files.openRecent(id);
    expect(r).toMatchObject({ ok: false, elsewhere: true });
    expect(notice(b)).toBe('Neon Harbour is open in another tab. Open a copy here instead?');
    expect(b.store.state.noticeAction).toMatchObject({ label: 'save.open-copy' });
    // Nothing else changed.
    expect(b.keeper.info().songId).toBe(before);
    expect(b.store.state.song.title).toBe('');
    // Open a copy: named "{song} (copy)", with copies of its own.
    expect((await b.store.state.noticeAction.run()).ok).toBe(true);
    expect(b.store.state.song.title).toBe('Neon Harbour (copy)');
    expect(b.store.state.song.patterns).toEqual(a.store.state.song.patterns);
    expect(b.keeper.info()).toMatchObject({ unsaved: true, file: null });
    const copyId = b.keeper.info().songId;
    expect(copyId).not.toBe(id);
    await b.keeper.flush();
    expect((await b.adapter.listAutosaves(copyId)).length).toBe(1);
    expect((await a.adapter.listAutosaves(id)).length).toBe(1);
    expect(notice(b)).toBe('');
  });

  it('in Simple view says it in plain words', async () => {
    const { b, id } = await twoTabs();
    b.store.set({ view: 'simple' });
    await b.files.openRecent(id);
    expect(notice(b)).toBe('Neon Harbour is already open in another tab. Open a copy here?');
  });

  it('once the other tab has let the song go, it opens as usual, and then the first tab cannot open it', async () => {
    const { a, b, id } = await twoTabs();
    await a.files.newSong();
    await tick();
    expect((await b.files.openRecent(id)).ok).toBe(true);
    expect(b.keeper.info().songId).toBe(id);
    await tick();
    expect((await a.files.openRecent(id)).elsewhere).toBe(true);
  });

  it('a song open in another tab is not offered at start: it is not lost', async () => {
    const { b } = await twoTabs();
    expect(await b.files.startOffer()).toBe(null);
  });

  it('the same file opened in two tabs gives two separate songs, with no question', async () => {
    const pc = computer();
    pc.locks = fakeLocks();
    const bytes = projectBytes(createSong({ title: 'Shared', rows: 8 }));
    const picker = { openPicker: async () => [fakeHandle('Shared' + ext, bytes)] };
    const a = await visit(pc, picker);
    const b = await visit(pc, picker);
    expect((await a.files.open()).ok).toBe(true);
    await tick();
    expect((await b.files.open()).ok).toBe(true);
    expect(a.keeper.info().songId).not.toBe(b.keeper.info().songId);
    expect(notice(b)).toBe('');
  });
});

// ---- Starting a new project (UIX-029; owner's ruling of 12 December 2026): the undo history is cleared only
// when a new project takes the place of the open one, and only after the user confirms.

describe('the undo history is cleared only by a new project the user confirms', () => {
  const answering = (answer) => {
    const asked = [];
    return { asked, confirmNew: () => { asked.push(1); return Promise.resolve(answer); } };
  };
  it('New asks first when there is a step to lose; No keeps the song and every step', async () => {
    const a = answering(false);
    const v = await visit(computer(), {}, { confirmNew: a.confirmNew });
    named(v.store, 'Kept');
    typeNote(v.store);
    const was = songText(v.store);
    expect(await v.files.newSong()).toBe(null);
    expect(a.asked.length).toBe(1);
    expect(songText(v.store)).toBe(was);
    expect(v.store.history().undo).toBe(2);
  });
  it('Yes starts the new project and clears the history', async () => {
    const a = answering(true);
    const v = await visit(computer(), {}, { confirmNew: a.confirmNew });
    named(v.store, 'Left');
    await v.files.newSong();
    expect(a.asked.length).toBe(1);
    expect(v.store.state.song.title).not.toBe('Left');
    expect(v.store.history()).toEqual({ undo: 0, redo: 0 });
  });
  it('a step taken back and not put back yet counts as a step to lose', async () => {
    const a = answering(false);
    const v = await visit(computer(), {}, { confirmNew: a.confirmNew });
    named(v.store, 'Left');
    v.store.undo();
    expect(await v.files.newSong()).toBe(null);
    expect(a.asked.length).toBe(1);
    expect(v.store.history().redo).toBe(1);
  });
  it('with no step to lose nothing is asked', async () => {
    const a = answering(false);
    const v = await visit(computer(), {}, { confirmNew: a.confirmNew });
    await v.files.newSong();
    expect(a.asked).toEqual([]);
  });
  it('opening another project file in place of this one asks the same way (the design side\'s reading)', async () => {
    const a = answering(false);
    const song = createSong({ title: 'From disk' });
    const v = await visit(computer(), { inputFile: fakeFile('From disk' + ext, projectBytes(song)) }, { confirmNew: a.confirmNew });
    named(v.store, 'Left');
    expect(await v.files.open()).toBe(null);
    expect(a.asked.length).toBe(1);
    expect(v.store.state.song.title).toBe('Left');
    expect(v.store.history().undo).toBe(1);
  });
  it('a style, an example, a lesson or the demo started in place of the project asks too', async () => {
    const a = answering(false);
    const v = await visit(computer(), {}, { confirmNew: a.confirmNew });
    named(v.store, 'Left');
    expect(await v.files.startSong(createSong({ title: 'Style' }))).toBe(null);
    expect(a.asked.length).toBe(1);
    expect(v.store.state.song.title).toBe('Left');
  });
  it('a copy restored in place of the project asks too', async () => {
    const pc = computer();
    const first = await visit(pc);
    named(first.store, 'Older');
    await first.keeper.flush();
    const olderId = first.keeper.info().songId;
    const a = answering(false);
    const v = await visit(pc, {}, { confirmNew: a.confirmNew });
    named(v.store, 'Now');
    expect(await v.files.restore(olderId)).toBe(null);
    expect(a.asked.length).toBe(1);
    expect(v.store.state.song.title).toBe('Now');
  });
});
