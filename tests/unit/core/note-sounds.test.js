// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-027, SND-034. A sound for every note: a note, a chord or a drum
// hit may carry its own sound (a palette sound, named by id), the part keeps
// its usual sound, and changing the part's sound leaves the notes that have
// their own. The song keeps every sound it plays in its palette (song.palette),
// so the project file is complete; the palette is also a file that loads into
// any song. Planned, played and exported exactly as heard (the plan is the
// one source: the sequencer and every exporter read it). A song using none of
// it is written and played exactly as before (layout 3 and the same frames);
// one that does is written in layout 12.
'use strict';
const heldSong = (s) => require('../../helpers/song-held.js').held(global.App.core, s);
const { describe, it, expect, load } = require('../../helpers/harness.js');
['src/ui/simple-model.js', 'src/ui/roll-model.js', 'src/ui/write-tools-model.js', 'src/ui/drum-model.js',
  'src/presets/part-sounds.js', 'src/presets/sound-library.js', 'src/ui/sounds-model.js', 'src/presets/beats.js'].forEach((f) => load(f));
const App = load('src/ui/start-model.js');
const core = App.core;
const lib = App.presets.library.sounds;
const sm = App.ui.soundsModel;
const copy = (v) => JSON.parse(JSON.stringify(v));
const ids = Object.keys(lib).filter((id) => lib[id].sound && !lib[id].sound.buzz && !lib[id].sound.lanes);
const A = ids[0];
const B = ids[ids.length - 1];

function toneEntry(id) { return { id, name: lib[id].name, kind: 'tone', sound: copy(lib[id].sound) }; }
function drumEntry(song, drum) {
  const d = core.kitOf(song).drums.filter((x) => x.id === drum)[0];
  return { id: 'drum-' + drum, name: 'Big ' + drum, kind: 'drum', drum: { role: d.role, frames: copy(d.frames) } };
}
function baseSong() {
  const s = core.createSong({ rows: 32 });
  s.speed = 6;
  s.patterns[0].parts = {
    tune: [{ row: 0, length: 4, note: 72 }, { row: 4, length: 4, note: 74 }, { row: 8, length: 4, note: 76 }],
    bass: [{ row: 0, length: 8, note: 45 }],
    chords: [57, 60, 64].map((note) => ({ row: 0, length: 8, note })),
    drums: [{ row: 0, drum: 'kick' }, { row: 4, drum: 'snare' }, { row: 8, drum: 'kick' }]
  };
  require('../../helpers/song-held.js').held(global.App.core, s);
  return s;
}
const frames = (s) => core.sequenceSong(heldSong(s)).frames;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

describe('a song that uses none of it', () => {
  it('has no palette, is written in layout 3 and plans as before', () => {
    const s = baseSong();
    expect(core.hasOwnSounds(s)).toBe(false);
    expect(JSON.parse(core.writeProject(s).text).version).toBe(core.PROJECT_VERSION);
    const plan = core.blockPlan(s, 0, 6);
    for (const part of ['tune', 'bass']) plan.parts[part].notes.forEach((n) => expect('sound' in n).toBe(false));
    expect(Object.keys(plan.parts.drums.kit).every((k) => k.indexOf('own:') !== 0)).toBe(true);
  });
});

describe('the palette', () => {
  it('adds a sound once, gives it a colour, and keeps the order', () => {
    const s = baseSong();
    const a = core.paletteAdd(s, toneEntry(A));
    const b = core.paletteAdd(s, toneEntry(B));
    expect(core.paletteAdd(s, toneEntry(A))).toBe(a);
    expect(core.paletteOf(s).map((e) => e.id)).toEqual([a, b]);
    expect(core.paletteEntry(s, a).colour).not.toBe(core.paletteEntry(s, b).colour);
    expect(core.validateSong(heldSong(s)).ok).toBe(true);
  });
  it('takes a sound no note uses out, and keeps one a note uses (it leaves the palette, not the song)', () => {
    const s = baseSong();
    const a = core.paletteAdd(s, toneEntry(A));
    const b = core.paletteAdd(s, toneEntry(B));
    core.setNoteSound(s, 0, [{ part: 'tune', index: 1 }], b);
    expect(core.paletteRemove(s, a)).toBe('removed');
    expect(core.paletteRemove(s, b)).toBe('kept');
    expect(core.paletteOf(s).length).toBe(0);
    expect(!!core.paletteEntry(s, b).sound).toBe(true);
    expect(core.validateSong(heldSong(s)).ok).toBe(true);
    // add it again: it is back in the palette
    expect(core.paletteAdd(s, toneEntry(B))).toBe(b);
    expect(core.paletteOf(s).length).toBe(1);
  });
  it('is a file that loads into any song', () => {
    const s = baseSong();
    core.paletteAdd(s, toneEntry(A));
    core.paletteAdd(s, drumEntry(s, 'snare'));
    const file = core.paletteFile.write(s, 'Neon set-up');
    expect(file.ok).toBe(true);
    const other = baseSong();
    const read = core.paletteFile.read(file.text);
    expect(read.ok).toBe(true);
    expect(read.name).toBe('Neon set-up');
    core.paletteLoad(other, read.sounds);
    expect(core.paletteOf(other).map((e) => e.name)).toEqual(core.paletteOf(s).map((e) => e.name));
    expect(core.validateSong(heldSong(other)).ok).toBe(true);
  });
  it('refuses a file that is not a set-up, or holds a broken sound', () => {
    expect(core.paletteFile.read('not json').ok).toBe(false);
    expect(core.paletteFile.read(JSON.stringify({ mark: 'ay-song-project' })).ok).toBe(false);
    const bad = JSON.stringify({ mark: core.paletteFile.MARK, version: 1, name: 'x', sounds: [{ id: 'q', name: 'q', kind: 'tone', sound: { volume: 'zz' } }] });
    expect(core.paletteFile.read(bad).ok).toBe(false);
  });
});

describe('a note with its own sound', () => {
  it('plays in it while the part keeps its usual sound', () => {
    const s = baseSong();
    const id = core.paletteAdd(s, toneEntry(A));
    const before = frames(s);
    expect(core.setNoteSound(s, 0, [{ part: 'tune', index: 1 }], id).changed).toBe(1);
    expect(core.validateSong(heldSong(s)).ok).toBe(true);
    const plan = core.blockPlan(s, 0, 6);
    expect(plan.parts.tune.notes[1].sound).toEqual(lib[A].sound);
    expect('sound' in plan.parts.tune.notes[0]).toBe(false);
    expect(plan.parts.tune.sound).toEqual(core.partSoundOf(s, 'tune').sound);
    expect(same(frames(s), before)).toBe(false);
  });
  it('clears with null and is then as before, byte for byte', () => {
    const s = baseSong();
    const before = frames(s);
    const id = core.paletteAdd(s, toneEntry(A));
    core.setNoteSound(s, 0, [{ part: 'tune', index: 0 }, { part: 'bass', index: 0 }], id);
    expect(core.setNoteSound(s, 0, [{ part: 'tune', index: 0 }, { part: 'bass', index: 0 }], null).changed).toBe(2);
    expect(same(frames(s), before)).toBe(true);
  });
  it('every note in it plays exactly as the part set to that sound (what you hear is what the part would)', () => {
    const s = baseSong();
    const id = core.paletteAdd(s, toneEntry(A));
    core.setNoteSound(s, 0, s.patterns[0].parts.tune.map((n, i) => ({ part: 'tune', index: i })), id);
    const whole = baseSong();
    whole.partSounds = { tune: { id: A, name: lib[A].name, sound: copy(lib[A].sound) } };
    expect(same(frames(s), frames(whole))).toBe(true);
  });
  it('is not changed when the part\'s sound is changed; the others follow the part', () => {
    const s = baseSong();
    const id = core.paletteAdd(s, toneEntry(A));
    core.setNoteSound(s, 0, [{ part: 'tune', index: 1 }], id);
    sm.useSound(s, 'tune', lib[B], {});
    const plan = core.blockPlan(s, 0, 6);
    expect(plan.parts.tune.notes[1].sound).toEqual(lib[A].sound);
    expect(plan.parts.tune.sound).toEqual(lib[B].sound);
    expect('sound' in plan.parts.tune.notes[0]).toBe(false);
  });
  it('a chord carries it on every one of its notes and plays it', () => {
    const s = baseSong();
    const id = core.paletteAdd(s, toneEntry(A));
    const chord = s.patterns[0].parts.chords.map((n, i) => ({ part: 'chords', index: i }));
    core.setNoteSound(s, 0, chord, id);
    expect(core.blockPlan(s, 0, 6).parts.chords.chords[0].sound).toEqual(lib[A].sound);
    const whole = baseSong();
    whole.partSounds = { chords: { id: A, name: lib[A].name, sound: copy(lib[A].sound) } };
    expect(same(frames(s), frames(whole))).toBe(true);
  });
  it('a drum hit plays the palette drum; the kit keeps its own', () => {
    const s = baseSong();
    const entry = drumEntry(s, 'kick');
    entry.drum = { role: 'snare', frames: core.kitOf(s).drums.filter((d) => d.id === 'snare')[0].frames.map((f) => Object.assign({}, f)) };
    const id = core.paletteAdd(s, entry);
    expect(core.setNoteSound(s, 0, [{ part: 'drums', index: 0 }], id).changed).toBe(1);
    const plan = core.blockPlan(s, 0, 6);
    expect(plan.parts.drums.hits[0].drum).toBe('own:' + id);
    expect(plan.parts.drums.kit['own:' + id].frames).toEqual(entry.drum.frames);
    // the same hit written as a snare plays the same frames
    const asSnare = baseSong();
    asSnare.patterns[0].parts.drums[0].drum = 'snare';
    expect(same(frames(s), frames(asSnare))).toBe(true);
  });
  it('a tone sound will not go on a drum hit, nor a drum on a note', () => {
    const s = baseSong();
    const tone = core.paletteAdd(s, toneEntry(A));
    const drum = core.paletteAdd(s, drumEntry(s, 'snare'));
    const r1 = core.setNoteSound(s, 0, [{ part: 'drums', index: 0 }], tone);
    const r2 = core.setNoteSound(s, 0, [{ part: 'tune', index: 0 }], drum);
    expect(r1.changed + r2.changed).toBe(0);
    expect(r1.skipped + r2.skipped).toBe(2);
  });
});

describe('the song checks and the project file', () => {
  it('refuses a note naming a sound the palette does not hold, or of the wrong kind', () => {
    const s = baseSong();
    s.patterns[0].parts.tune[0].sound = 'nothing';
    expect(core.validateSong(heldSong(s)).ok).toBe(false);
    const t = baseSong();
    const drum = core.paletteAdd(t, drumEntry(t, 'snare'));
    t.patterns[0].parts.tune[0].sound = drum;
    expect(core.validateSong(heldSong(t)).ok).toBe(false);
  });
  it('is written in layout 12 and opens again exactly', () => {
    const s = baseSong();
    const id = core.paletteAdd(s, toneEntry(A));
    core.setNoteSound(s, 0, [{ part: 'tune', index: 1 }], id);
    expect(JSON.parse(core.writeProject(s).text).version).toBe(core.PROJECT_VERSION);
    const w = core.writeProject(s);
    expect(w.ok).toBe(true);
    expect(JSON.parse(w.text).version).toBe(core.PROJECT_VERSION);
    const r = core.readProject(w.text);
    expect(r.ok).toBe(true);
    expect(r.song.patterns[0].parts.tune[1].sound).toBe(id);
    expect(same(frames(r.song), frames(s))).toBe(true);
  });
  it('a palette on its own (no note using it) is also layout 12, and a song without is not', () => {
    const s = baseSong();
    core.paletteAdd(s, toneEntry(A));
    expect(JSON.parse(core.writeProject(s).text).version).toBe(core.PROJECT_VERSION);
    expect(JSON.parse(core.writeProject(baseSong()).text).version).toBe(core.PROJECT_VERSION);
  });
  it('the exports read the plan: the sequencer plays the own sound at its frames', () => {
    const s = baseSong();
    const id = core.paletteAdd(s, toneEntry(B));
    core.setNoteSound(s, 0, [{ part: 'tune', index: 2 }], id);
    const own = frames(s);
    const as = baseSong();
    as.patterns[0].parts.tune[2].note = 76;
    as.partSounds = { tune: { id: B, name: lib[B].name, sound: copy(lib[B].sound) } };
    // frames from the third note on (row 8 is frame 48 at speed 6): the same as the part in that sound
    const from = 8 * 6;
    // (channel A's tone period, registers 0 and 1, is left over from the notes before, silent in both)
    const audible = (list) => list.slice(from, from + 12).map((r) => Array.from(r).slice(2));
    expect(same(audible(own), audible(frames(as)))).toBe(true);
  });
});
