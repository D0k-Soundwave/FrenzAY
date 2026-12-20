// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: VCH-010, SND-011. The counter line's own sound (10 December 2026):
// song.partSounds.counter, a sound as the Tune's is kept ({ id, name,
// sound }), played by the counter line in place of the Tune's; absent, the
// counter line plays in the Tune's sound, as before. A song holding one is
// written in project layout 10, the counter line's own. The counter line
// still asks for tone only, so its own sound changes no other part's frame.
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const { loadApp } = require('../../../scripts/app-loader.js');
const App = loadApp(['start', 'formats', 'export']);
const { onTarget } = require('../../helpers/golden-songs.js');
const core = App.core;
const lib = App.presets.library.sounds;

// The counter line's test song (counter-line-song.test.js): a lead calling
// in bars 1 and 3, a counter-arpeggio answering in bars 2 and 4.
function testSong(o) {
  const opts = o || {};
  const s = core.createSong({ rows: 64 });
  s.speed = 6;
  const lead = [[0, 2, 76], [2, 2, 74], [4, 4, 72], [8, 3, 71], [32, 2, 72], [34, 2, 74], [36, 4, 76], [40, 3, 79]];
  const arp = (bar, notes) => notes.map((note, i) => ({ row: bar * 16 + 2 + i, length: 1, note, loudness: 11 }));
  const parts = {
    tune: lead.map(([row, length, note]) => ({ row, length, note })),
    bass: [0, 16, 32, 48].flatMap((r, b) => [0, 8].map((d) => ({ row: r + d, length: 8, note: [45, 41, 43, 45][b] }))),
    chords: [0, 16, 32, 48].flatMap((r, b) => [[57, 60, 64], [53, 57, 60], [55, 59, 62], [57, 60, 64]][b].map((note) => ({ row: r, length: 16, note, loudness: 9 }))),
    drums: [0, 16, 32, 48].flatMap((r) => [{ row: r, drum: 'kick' }, { row: r + 4, drum: 'snare' }, { row: r + 8, drum: 'kick' }, { row: r + 12, drum: 'snare' }]),
  };
  if (opts.counter !== false) parts.counter = arp(1, [69, 72, 76, 81, 76, 72, 69, 72, 76, 81, 84, 81]).concat(arp(3, [69, 72, 76, 72, 69, 64, 69, 72, 76, 81, 76, 72]));
  s.patterns[0].parts = parts;
  s.planner = { partWays: { tune: { counterInGaps: true } } };
  if (opts.sound) s.partSounds = Object.assign({}, s.partSounds, { counter: opts.sound });
  // Its sounds as the song stores them: the written lane form (FMT-032).
  core.soundForm.songAtClock(s);
  const check = core.validateSong(s, { firstNotes: false });
  if (!check.ok) throw new Error('test song is not valid: ' + check.errors[0]);
  return s;
}
// A library sound as a song keeps it.
const kept = (id) => ({ id, name: lib[id].name, sound: JSON.parse(JSON.stringify(lib[id].sound)) });
// A tone-only pluck, unlike the default Tune's sound.
const PLUCK = 'arpPluck';

describe('the counter line\'s own sound (partSounds.counter)', () => {
  it('absent, the counter line plays in the Tune\'s sound; core.partSoundOf gives the Tune\'s', () => {
    const s = testSong();
    expect(core.partSoundOf(s, 'counter')).toEqual(core.partSoundOf(s, 'tune'));
    expect(core.blockPlan(s, 0, 6).parts.counter.sound).toEqual(core.partSoundOf(s, 'tune').sound);
  });

  it('given, the counter line plays in it and the Tune keeps its own', () => {
    const own = kept(PLUCK);
    const s = testSong({ sound: kept(PLUCK) });
    const tune = core.partSoundOf(testSong(), 'tune');
    // Read as its settings (its labels), its stored lanes beside them (FMT-032).
    expect(core.partSoundOf(s, 'counter')).toEqual({ id: own.id, name: own.name, sound: own.sound });
    const input = core.blockPlan(s, 0, 6);
    expect(input.parts.counter.sound).toEqual(own.sound);
    expect(input.parts.tune.sound).toEqual(tune.sound);
    expect(input.parts.counter.notes.length).toBe(24);
  });

  it('is checked as a part\'s sound is; a song without counter notes may hold one', () => {
    expect(core.validateSong(testSong({ sound: kept(PLUCK) })).ok).toBe(true);
    expect(core.validateSong(testSong({ counter: false, sound: kept(PLUCK) })).ok).toBe(true);
    const bad = (v) => { const t = testSong(); t.partSounds = Object.assign({}, t.partSounds, { counter: v }); core.soundForm.songAtClock(t); return core.validateSong(t).ok; };
    expect(bad({ id: PLUCK, name: 'Pluck', sound: { volume: 'Z' } })).toBe(false);
    expect(bad({ name: 'Pluck', sound: kept(PLUCK).sound })).toBe(false);
    expect(bad(42)).toBe(false);
    // Still no fifth part: a song's other part names are refused as before.
    const t = testSong(); t.partSounds = Object.assign({}, t.partSounds, { fifth: kept(PLUCK) });
    core.soundForm.songAtClock(t);
    expect(core.validateSong(t).ok).toBe(false);
  });

  it('saves and opens unchanged in layout 10, with counter notes or without', () => {
    [true, false].forEach((withNotes) => {
      const s = testSong({ counter: withNotes ? undefined : false, sound: kept(PLUCK) });
      const w = core.writeProject(s);
      expect(JSON.parse(w.text).version).toBe(core.PROJECT_VERSION);
      const back = core.readProject(w.text);
      expect(back.ok).toBe(true);
      expect(core.partSoundsOf(back.song).counter).toEqual(s.partSounds.counter);
    });
    // A song holds what it uses: a counter line without a sound of its own
    // plays the Tune's, so the Tune's is kept even with no Tune notes.
    const lone = testSong();
    delete lone.patterns[0].parts.tune;
    delete lone.partSounds;
    expect(core.soundForm.settingsOf(core.withCopies(lone).tune.sound)).toEqual(core.partSoundOf(lone, 'tune').sound);
    lone.partSounds = { counter: kept(PLUCK) };
    expect(core.withCopies(lone).tune).toBe(undefined);
    // Neither: written as before, layout 5 for its copy of the kit.
    expect(JSON.parse(core.writeProject(testSong({ counter: false })).text).version).toBe(core.PROJECT_VERSION);
  });

  ['ZX128', 'PENTAGON'].forEach((machine) => {
    it(`on the ${machine}: its own sound changes only the counter line's frames, every channel another part is heard on as before`, () => {
      const a = core.sequenceSong(onTarget(testSong(), machine));
      const b = core.sequenceSong(onTarget(testSong({ sound: kept(PLUCK) }), machine));
      expect(b.frames.length).toBe(a.frames.length);
      let counterFrames = 0, differs = 0;
      for (let f = 0; f < a.frames.length; f++) {
        for (let c = 0; c < 3; c++) {
          // Where the counter line is heard in either (its own sound may
          // ring on for fewer or more frames past its note), only it; every
          // other channel frame is as before, the part heard on it too.
          const regs = [c * 2, c * 2 + 1, 8 + c];
          if (a.lanes[f][c] === 'counter' || b.lanes[f][c] === 'counter') {
            counterFrames++;
            if (regs.some((r) => a.frames[f][r] !== b.frames[f][r])) differs++;
            continue;
          }
          expect(b.lanes[f][c]).toBe(a.lanes[f][c]);
          regs.forEach((r) => expect(b.frames[f][r]).toBe(a.frames[f][r]));
        }
        [6, 11, 12, 13].forEach((r) => expect(b.frames[f][r]).toBe(a.frames[f][r]));
      }
      // The counter line is heard, and heard in its own sound.
      expect(counterFrames > 0).toBe(true);
      expect(differs > 0).toBe(true);
    });
  });

  it('a buzz or hiss sound given to it is still played tone only', () => {
    const s = testSong({ sound: kept('syncLead') });
    const song = onTarget(s, 'ZX128');
    const p = core.sequenceSong(song);
    for (let f = 0; f < p.frames.length; f++) {
      for (let c = 0; c < 3; c++) {
        if (p.lanes[f][c] !== 'counter') continue;
        expect(p.frames[f][8 + c] & 16).toBe(0);
        expect(p.frames[f][7] & (8 << c)).toBe(8 << c);
      }
    }
  });
});
