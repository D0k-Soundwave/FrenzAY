// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-016, NFR-009, PLT-005, PLT-008, PLT-018. The app's own project
// file: it must hold a song without losing anything, be recognised by what
// is inside it, and never open something it cannot read safely.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { readFileSync, readdirSync } = require('node:fs');
const { fakeLocalStorage, fakeBrowser, fakeFile, fakeHandle, abort } = require('../../helpers/fakes.js');
const identity = require('../../helpers/identity.js');
const App = load('src/platform/project-io.js');
const { createSong, validateSong, writeProject, readProject, isProject, projectFileName, projectFileExtensions,
  renderRegisterFrames, PROJECT_MARK, PROJECT_VERSION, PT3_LIMITS } = App.core;
const { platform } = App;

const FIXTURES = 'tests/golden/fixtures';
const fixtureNames = readdirSync(FIXTURES).filter((f) => f.endsWith('.song.json')).map((f) => f.replace('.song.json', ''));
const fixture = (name) => require('../../helpers/song-held.js').held(global.App.core, JSON.parse(readFileSync(`${FIXTURES}/${name}.song.json`, 'utf8')));
const plainFrame = () => ({ tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 });

// A song that uses every part of the model, to prove nothing is lost.
function fullSong() {
  const s = createSong({ title: 'Everything éñ ☃', author: 'Me', target: { machine: 'NEXT', chipType: ['AY', 'YM', 'AY'], stereo: 'ACB' } });
  s.tuning = { kind: 'table', name: 'Imported', firstNote: 24, periods: Array.from({ length: 96 }, (_, i) => 4000 - i * 40) };
  s.rowsPerBeat = 8; s.timeSignature = { beats: 3, unit: 8 }; s.key = { fifths: -3, mode: 'minor' }; s.scaleLock = true;
  s.samples = [{ name: 'Bass', loop: 1, family: 'bass', range: { low: 28, high: 60 }, liteId: 'bass-lite', usesBuzz: true, usesNoise: false,
    fixedPitch: false, meta: { presetId: 'bass-01', simple: { punch: 5 } },
    frames: [{ ...plainFrame(), env: true, envOffset: -3, pitchAccumulates: true }, { ...plainFrame(), noise: true, noiseOffset: 4, offsetAccumulates: true, volumeSlide: -1 }] }];
  s.ornaments.push({ name: 'Major', loop: 1, steps: [0, 4, 7], meta: { builder: 'arp' } });
  s.patterns[0].name = 'Intro';
  s.patterns[0].channels['1A'][0] = { note: 60, sample: 0, ornament: 1, volume: 12, noise: 5, envelope: { shape: 10, period: 300 },
    effects: [{ type: 'slide', delay: 1, step: -4 }, { type: 'speed', frames: 5 }], placedAt: 2 };
  s.patterns[0].channels['3C'][63] = { note: 'off' };
  App.core.setKit(s, { id: 'kit1', name: 'Kit', drums: [{ name: 'Kick', sample: 0 }] });
  s.parts = [{ id: 'lead', name: 'Lead', priority: 3, colour: 'part-1' }, { id: 'drums', name: '', priority: 1, kitId: 'kit1' }];
  s.chordTrack = [{ bar: 0, chord: 'Cm' }];
  s.sections = [{ name: 'A', from: 0, to: 0 }];
  s.sources = [{ file: 'tune.mid', method: 'midi' }];
  s.futureField = { kept: true };                      // something a later version might add
  require('../../helpers/song-held.js').held(global.App.core, s);
  return s;
}

describe('writing a project', () => {
  it('is JSON text with the mark, the layout version, what saved it, and the song', () => {
    const song = createSong({ title: 'Sunrise' });
    const w = writeProject(song);
    expect(w.ok).toBe(true);
    const file = JSON.parse(w.text);
    expect(Object.keys(file)).toEqual(['mark', 'version', 'savedWith', 'song']);
    expect(file.mark).toBe(PROJECT_MARK);
    // every song is written in the one layout of release 1, the address form (FMT-029, FMT-030)
    expect(file.version).toBe(23);
    expect(PROJECT_VERSION).toBe(23);
    expect(file.savedWith).toBe(`${identity.name} ${App.version}`);
    // the song, with each block's channels named by chip and letter (FMT-030)
    const addressed = JSON.parse(JSON.stringify(song));
    addressed.patterns.forEach((p) => { p.channels = { '1A': p.channels['1A'], '1B': p.channels['1B'], '1C': p.channels['1C'] }; });
    expect(file.song).toEqual(addressed);
    expect(new TextDecoder().decode(w.bytes)).toBe(w.text);
  });

  it('the mark does not hold the product name, in any spelling', () => {
    expect(PROJECT_MARK.toLowerCase()).not.toContain(identity.name.toLowerCase());
    expect(PROJECT_MARK.toLowerCase()).not.toContain(identity.packageName.toLowerCase());
    expect(readFileSync('src/core/project.js', 'utf8').toLowerCase()).not.toContain(identity.name.toLowerCase());
  });

  it('refuses to save a song that is not valid, and says why', () => {
    const song = createSong();
    song.speed = 0;
    const w = writeProject(song);
    expect(w.ok).toBe(false);
    expect(w.error).toContain('speed');
    expect(w.errors.length).toBe(1);
    expect(w.bytes).toBe(undefined);
    expect(writeProject(null).ok).toBe(false);
  });

  it('keeps empty names empty: placeholders belong to the interface, not the file', () => {
    const file = JSON.parse(writeProject(createSong()).text);
    expect(file.song.title).toBe('');
    expect(file.song.samples[0].name).toBe('');
    expect(file.song.ornaments[0].name).toBe('');
  });

  it('gives the same bytes for the same song', () => {
    expect(writeProject(fullSong()).text).toBe(writeProject(fullSong()).text);
  });
});

describe('reading a project', () => {
  it('gives back exactly the song that was saved, with every field', () => {
    const song = fullSong();
    const r = readProject(writeProject(song).bytes);
    expect(r.ok).toBe(true);
    expect(r.song).toEqual(song);
    expect(r.version).toBe(PROJECT_VERSION);
    expect(r.savedWith).toBe(`${identity.name} ${App.version}`);
    expect(r.warnings).toEqual([]);
    expect(validateSong(r.song).ok).toBe(true);
  });

  it('keeps a field this version does not know about', () => {
    expect(readProject(writeProject(fullSong()).bytes).song.futureField).toEqual({ kept: true });
  });

  it.each(fixtureNames)('the fixture song %s survives saving and opening, and plays the same', (name) => {
    const song = fixture(name);
    const back = readProject(writeProject(song).bytes).song;
    expect(back).toEqual(song);
    const a = renderRegisterFrames(song).map((f) => Array.from(f));
    const b = renderRegisterFrames(back).map((f) => Array.from(f));
    expect(b).toEqual(a);
  });

  it('saving what was opened gives the same file again', () => {
    const first = writeProject(fullSong()).text;
    expect(writeProject(readProject(first).song).text).toBe(first);
  });

  it('reads bytes, text, a plain list of bytes, and text with a byte order mark', () => {
    const w = writeProject(createSong({ title: 'T' }));
    expect(readProject(w.bytes).ok).toBe(true);
    expect(readProject(w.text).ok).toBe(true);
    expect(readProject(Array.from(w.bytes)).ok).toBe(true);
    expect(readProject('﻿' + w.text).ok).toBe(true);
    expect(readProject(Uint8Array.from([0xef, 0xbb, 0xbf, ...w.bytes])).ok).toBe(true);
  });

  it('is recognised by what is inside, not by a name', () => {
    const w = writeProject(createSong());
    expect(isProject(w.bytes)).toBe(true);
    expect(isProject(w.text)).toBe(true);
    expect(isProject(JSON.stringify(createSong()))).toBe(false);          // a bare song is not a project file
    expect(isProject('{"mark":"something else","version":1,"song":{}}')).toBe(false);
    expect(isProject(readFileSync('docs/specs/test-songs/pt3/SOURCES.md'))).toBe(false);
    expect(isProject(Uint8Array.from([0x50, 0x4b, 3, 4, 0, 0]))).toBe(false);
    expect(isProject(null)).toBe(false);
  });

  it('never throws, whatever it is given, and says what is wrong', () => {
    const cases = [
      [null, 'not a project'], [undefined, 'not a project'], [42, 'not a project'], ['', 'not a project'],
      ['not json', 'not a project'], ['[1,2,3]', 'not a project'], ['{}', 'not a project'],
      [Uint8Array.from([0xff, 0xfe, 0x00, 0x12]), 'not a project'],
      [JSON.stringify({ mark: PROJECT_MARK }), 'version'],
      [JSON.stringify({ mark: PROJECT_MARK, version: 1.5, song: {} }), 'version'],
      [JSON.stringify({ mark: PROJECT_MARK, version: 0, song: {} }), 'version'],
      [JSON.stringify({ mark: PROJECT_MARK, version: PROJECT_VERSION }), 'no song'],
      [JSON.stringify({ mark: PROJECT_MARK, version: PROJECT_VERSION, song: [1] }), 'no song'],
      [JSON.stringify({ mark: PROJECT_MARK, version: 1, song: {} }), 'before release 1'],
      [JSON.stringify({ mark: PROJECT_MARK, version: PROJECT_VERSION, song: { patterns: [{ channels: [[]] }] } }), 'damaged'],
    ];
    for (const [input, word] of cases) {
      const r = readProject(input);
      expect(r.ok, String(input).slice(0, 30)).toBe(false);
      expect(r.error, String(input).slice(0, 30)).toContain(word);
      expect(r.song).toBe(undefined);
    }
  });

  it('refuses a project saved by a newer layout, so nothing the newer app added is lost', () => {
    const file = JSON.parse(writeProject(createSong()).text);
    file.version = App.core.PROJECT_LATEST + 1;
    const r = readProject(JSON.stringify(file));
    expect(r.ok).toBe(false);
    expect(r.error).toContain('newer version');
    expect(r.version).toBe(App.core.PROJECT_LATEST + 1);
    expect(isProject(JSON.stringify(file))).toBe(true);                  // it is one of ours, just too new
  });

  it('refuses a project whose song is damaged, and says where', () => {
    const file = JSON.parse(writeProject(createSong()).text);
    file.song.patterns[0].channels['1A'][3] = { note: 60, sample: 9 };
    const r = readProject(JSON.stringify(file));
    expect(r.ok).toBe(false);
    expect(r.error).toContain('damaged');
    expect(r.errors).toEqual(['patterns[0].channels.1A[3].sample: there is no sample 9']);
  });

  it('a song at every PT3 limit is a few megabytes, far inside the size guard', () => {
    const s = createSong();
    const pattern = () => ({ rows: PT3_LIMITS.rows, channels: App.core.songChips.cellsFrom([0, 1, 2].map(() => Array.from({ length: PT3_LIMITS.rows },
      () => ({ note: 60, sample: 0, ornament: 0, volume: 15, noise: 1, envelope: { shape: 8, period: 100 }, effects: [{ type: 'slide', delay: 1, step: -4 }] })))) });
    s.patterns = Array.from({ length: PT3_LIMITS.patterns }, pattern);
    s.positions = Array(PT3_LIMITS.positions).fill(0);
    s.samples = Array.from({ length: PT3_LIMITS.samples }, () => App.core.instrumentForm.toStored({ name: '', loop: 0, frames: Array.from({ length: PT3_LIMITS.sampleLength }, plainFrame) }));
    const w = writeProject(s);
    expect(w.ok).toBe(true);
    const megabytes = w.bytes.length / (1024 * 1024);
    expect(megabytes).toBeGreaterThan(1);
    expect(megabytes).toBeLessThan(6.4);                                 // a tenth of the 64 MB guard
    expect(readProject(w.bytes).song).toEqual(s);
  });
});

describe('a file too large to be a project', () => {
  it('is refused as bytes and as text alike, without being read', () => {
    const tooMany = 64 * 1024 * 1024 + 1;                    // one more than the limit [A: the limit itself, see project.js]
    expect(readProject(new Uint8Array(tooMany))).toMatchObject({ ok: false });
    expect(readProject(new Uint8Array(tooMany)).error).toMatch(/too large/);
    const text = readProject('x'.repeat(tooMany));
    expect(text.ok).toBe(false);
    expect(text.error).toMatch(/too large/);
    expect(isProject('x'.repeat(tooMany))).toBe(false);
  });
});

describe('file names and extensions', () => {
  const ext = identity.fileExtension;

  it('uses the song title and the extension from the identity file', () => {
    expect(projectFileName(createSong({ title: 'Sunrise' }))).toBe('Sunrise' + ext);
    expect(projectFileName(createSong({ title: '  My  Song  ' }))).toBe('My Song' + ext);
  });

  it('a song with no title takes the wording it is given, and a neutral word failing that', () => {
    expect(projectFileName(createSong(), 'Untitled song')).toBe('Untitled song' + ext);
    expect(projectFileName(createSong())).toBe('song' + ext);
    expect(projectFileName(null, '')).toBe('song' + ext);
  });

  it('takes out characters a file system refuses, and awkward ends', () => {
    expect(projectFileName(createSong({ title: 'a/b\\c:d*e?f"g<h>i|j' }))).toBe('a b c d e f g h i j' + ext);
    expect(projectFileName(createSong({ title: '...hidden. ' }))).toBe('hidden' + ext);
    expect(projectFileName(createSong({ title: 'tab\there' }))).toBe('tab here' + ext);
    expect(projectFileName(createSong({ title: '???' }), 'Untitled')).toBe('song' + ext);
    expect(projectFileName(createSong({ title: 'x'.repeat(200) })).length).toBe(80 + ext.length);
  });

  it('keeps letters from any language', () => {
    expect(projectFileName(createSong({ title: 'Été 夏' }))).toBe('Été 夏' + ext);
  });

  it('offers the current extension, earlier ones and .json when opening', () => {
    expect(projectFileExtensions()).toEqual([ext, ...identity.oldFileExtensions, '.json']);
  });
});

describe('open, save, autosave and restore as songs', () => {
  const make = async (script) => {
    const b = fakeBrowser(script || {});
    // Each call to the clock is 11 minutes after the last, so each autosave
    // keeps a copy of its own: older copies are kept at least 10 minutes
    // apart (docs/design/saving.md 3).
    let clock = 0;
    const adapter = await platform.createAdapter({ window: b.window, document: b.document, now: () => (clock += 11 * 60 * 1000), localStorage: fakeLocalStorage() });
    return { b, adapter, io: platform.createProjectIO(adapter) };
  };

  it('saves a song as a project file named after it', async () => {
    const { io, b } = await make();
    const song = createSong({ title: 'Sunrise' });
    const r = await io.saveSong(song);
    expect(r).toMatchObject({ ok: true, how: 'download', name: 'Sunrise' + identity.fileExtension });
    expect(readProject(b.script.blob.parts[0]).song).toEqual(song);
  });

  it('uses the wording it is given for an untitled song and for the dialog', async () => {
    let asked = null;
    const handle = fakeHandle('x');
    const { io } = await make({ savePicker: async (o) => { asked = o; return handle; } });
    await io.saveSong(createSong(), { untitled: 'Untitled song', description: 'Songs' });
    expect(asked.suggestedName).toBe('Untitled song' + identity.fileExtension);
    expect(asked.types[0].description).toBe('Songs');
    expect(asked.types[0].accept['application/octet-stream']).toEqual(projectFileExtensions());
  });

  it('does not save a song that is not valid', async () => {
    const { io, b } = await make();
    const song = createSong();
    song.positions = [];
    const r = await io.saveSong(song);
    expect(r.ok).toBe(false);
    expect(r.error).toContain('positions');
    expect(b.script.downloaded).toBe(undefined);
  });

  it('opens a project file and gives back the song', async () => {
    const song = fullSong();
    const { io } = await make({ inputFile: fakeFile('any name at all.txt', writeProject(song).bytes) });
    const r = await io.openSong();
    expect(r.ok).toBe(true);
    expect(r.song).toEqual(song);
    expect(r.name).toBe('any name at all.txt');           // opened by its contents, whatever it is called
    expect(r.warnings).toEqual([]);
  });

  it('a cancelled open is null; a file that is not a project is refused, not misread', async () => {
    expect(await (await make({})).io.openSong()).toBe(null);
    const { io } = await make({ inputFile: fakeFile('tune.pt3', [1, 2, 3, 4]) });
    const r = await io.openSong();
    expect(r).toMatchObject({ ok: false, name: 'tune.pt3' });
    expect(r.error).toContain('not a project');
  });

  it('saving back to an opened file writes to that file', async () => {
    const song = createSong({ title: 'Edit me' });
    const handle = fakeHandle('mine' + identity.fileExtension, writeProject(song).bytes);
    const { io } = await make({ openPicker: async () => [handle], savePicker: async () => { throw new Error('must not ask'); } });
    const opened = await io.openSong();
    opened.song.title = 'Edited';
    const r = await io.saveSong(opened.song, { handle: opened.handle });
    expect(r.how).toBe('handle');
    expect(readProject(handle.written[0]).song.title).toBe('Edited');
  });

  it('autosave, then restore after a restart, gives the song back', async () => {
    const { io, adapter } = await make();
    const song = fullSong();
    expect((await io.autosaveSong('doc-1', song)).ok).toBe(true);
    const offer = await adapter.pendingRestore();
    expect(offer).toMatchObject([{ songId: 'doc-1', title: song.title, copies: 1 }]);
    const r = await io.restoreSong('doc-1');
    expect(r.ok).toBe(true);
    expect(r.song).toEqual(song);
    expect(r.title).toBe(song.title);
  });

  it('an earlier recovery copy can be restored', async () => {
    const { io, adapter } = await make();
    const song = createSong({ title: 'v1' });
    await io.autosaveSong('doc-1', song);
    song.title = 'v2';
    await io.autosaveSong('doc-1', song);
    const copies = await adapter.listAutosaves('doc-1');
    expect((await io.restoreSong('doc-1')).song.title).toBe('v2');
    expect((await io.restoreSong('doc-1', copies[1].seq)).song.title).toBe('v1');
  });

  it('saving the song to a file ends its restore offer; a cancelled save does not', async () => {
    // A download ends the offer but keeps the copies, since the page cannot
    // know the file was kept; a save through the dialog ends both
    // (docs/design/saving.md 6).
    let cancel = true;
    const { io, adapter } = await make({ savePicker: async () => { if (cancel) throw abort(); return fakeHandle('keep.song'); } });
    const song = createSong({ title: 'Keep' });
    await io.autosaveSong('doc-1', song);
    expect((await io.saveSong(song, { songId: 'doc-1' })).ok).toBe(false);
    expect((await adapter.pendingRestore()).length).toBe(1);
    expect((await io.saveSong(song, { songId: 'doc-1', forceDownload: true })).ok).toBe(true);
    expect(await adapter.pendingRestore()).toEqual([]);
    expect((await adapter.listAutosaves('doc-1')).length).toBe(1);
    cancel = false;
    expect(await io.saveSong(song, { songId: 'doc-1' })).toMatchObject({ ok: true, how: 'picker' });
    expect(await adapter.pendingRestore()).toEqual([]);
    expect(await adapter.listAutosaves('doc-1')).toEqual([]);
  });

  it('restoring a song that has no copy, or autosaving one that is not valid, fails without throwing', async () => {
    const { io } = await make();
    expect((await io.restoreSong('nothing')).ok).toBe(false);
    const song = createSong();
    song.speed = 999;
    expect((await io.autosaveSong('doc-1', song)).ok).toBe(false);
  });
});

describe('layout 3 (lane sounds)', () => {
  it('a file of an earlier layout is from a test version before release 1: refused, never brought up (FMT-029)', () => {
    const file = JSON.parse(writeProject(createSong()).text);
    expect(file.version).toBe(PROJECT_VERSION);
    file.version = 2;
    const r = readProject(JSON.stringify(file));
    expect(r.ok).toBe(false);
    expect(r.beforeRelease).toBe(true);
  });
  it('keeps a lane sound and the Moves list through saving and opening', () => {
    const song = createSong();
    song.samples.push(App.core.instrumentForm.toStored({ name: 'lanes', lanes: { pitch: { steps: [0, 2, 0, -2], loop: 0 }, shape: { steps: [8, null], loop: 0 } } }));
    song.moves = [{ name: 'Wobble', steps: [0, 1, 0, -1], loop: 0 }];
    const back = readProject(writeProject(song).bytes);
    expect(back.ok).toBe(true);
    expect(back.song).toEqual(song);
  });
});

describe('layout 16 (instruments by permanent id, FMT-033)', () => {
  it('a song whose instruments hold ids saves and opens with them; a layout 15 file is from a test version and is refused', () => {
    const song = createSong();
    song.samples.push(JSON.parse(JSON.stringify(song.samples[0])));
    song.samples[1].name = 'second';
    song.samples[0].id = 1;
    song.samples[1].id = 0;
    song.patterns[0].channels['1A'][0] = { note: 60, sample: 0 };
    const text = writeProject(song).text;
    expect(JSON.parse(text).version).toBe(23);
    const back = readProject(text);
    expect(back.ok).toBe(true);
    expect(back.song).toEqual(song);
    const old = JSON.parse(text);
    old.version = 15;
    const r = readProject(JSON.stringify(old));
    expect(r.ok).toBe(false);
    expect(r.beforeRelease).toBe(true);
    expect(r.version).toBe(15);
  });
});

describe('versions kept inside the project (UIX-034)', () => {
  it('are saved in the project file and come back when it is opened', () => {
    const song = createSong({ title: 'With versions' });
    const old = createSong({ title: 'First draft' });
    song.versions = [{ name: 'A', time: 1700000000000, song: old }];
    const file = writeProject(song);
    expect(file.ok).toBe(true);
    const back = readProject(file.text);
    expect(back.ok).toBe(true);
    expect(back.song.versions.length).toBe(1);
    expect(back.song.versions[0].name).toBe('A');
    expect(back.song.versions[0].song.title).toBe('First draft');
  });
});
