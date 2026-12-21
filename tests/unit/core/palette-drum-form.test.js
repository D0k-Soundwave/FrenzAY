// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-032, EDT-027, SND-034, ENG-016. A drum of the song's palette in the
// one sound form (docs/04-file-formats.md, "The sound palette"): held as
// { role, sound }, its sound the lanes it plays at the song's chip clock, in
// the same written form as a kit drum. The palette takes a drum given as its
// frames (a kit's drum, a copied sound) or written at any clock (a set-up
// file) and stores it at the song's clock; the song check refuses frames and
// another clock's lanes; the machine switched writes it again from its labels;
// a hit naming it plays the same frames as the drum played from its frames.
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const G = require('../../helpers/plan-guard.js');

const App = G.app();
const core = App.core;
const SF = core.soundForm;
const clone = (x) => JSON.parse(JSON.stringify(x));
const C128 = core.machines.chipClock('ZX128');
const CPEN = core.machines.chipClock('PENTAGON');

const MADE = [
  { level: 15, hz: 200, noise: 4 },
  { level: 13, hz: 150, noise: 4 },
  { level: 11, hz: 150, noise: null },
  { level: 9, hz: null, noise: null },
  { level: 7, hz: 120, noise: null },
  { level: 5, hz: null, noise: 9 }
];
const A = '1A';
// Where the drum `thud` stands in the song's one sounds list (after the instruments' own sounds).
const at = (s) => s.palette.sounds.findIndex((e) => e.id === 'thud');

// A song with a palette drum `thud` added as made, and a Simple hit and a cell hit naming it.
function paletteSong(machine) {
  const s = core.createSong({ rows: 32, target: { machine: machine } });
  s.speed = 3;
  core.setPlaysOnce(s, true);
  core.paletteAdd(s, { id: 'thud', name: 'Thud', kind: 'drum', drum: { role: 'kick', frames: clone(MADE) } });
  s.patterns[0].parts = { drums: [{ row: 0, drum: 'kick', sound: 'thud' }, { row: 4, drum: 'snare' }, { row: 8, drum: 'kick', sound: 'thud', level: 1 }] };
  return s;
}
function cellSong(machine) {
  const s = core.createSong({ rows: 16, target: { machine: machine } });
  s.speed = 3;
  core.setPlaysOnce(s, true);
  core.paletteAdd(s, { id: 'thud', name: 'Thud', kind: 'drum', drum: { role: 'kick', frames: clone(MADE) } });
  s.patterns[0].cells = { [A]: { 2: { note: 'off', hit: { id: 'thud' } }, 9: { note: 'off', hit: { id: 'thud', level: 3 } } } };
  return s;
}
const played = (s) => JSON.stringify(core.sequenceSong(s).chips);

describe('a palette drum in the one sound form', () => {
  it('is stored as { role, sound }, its lanes written at the song\'s clock, no frames kept', () => {
    [['ZX128', C128], ['PENTAGON', CPEN]].forEach(([m, clock]) => {
      const e = core.paletteEntry(paletteSong(m), 'thud');
      expect(Object.keys(e.drum).sort()).toEqual(['role', 'sound']);
      expect(e.drum.role).toBe('kick');
      expect(SF.storedDrumErrors(e.drum.sound, clock)).toEqual([]);
      expect(SF.drumFramesOf(SF.formOf(e.drum.sound))).toEqual(MADE);
      expect(SF.formOf(e.drum.sound)).toEqual(SF.drumForm(MADE, clock));
    });
  });
  it('a drum given written at another clock (a set-up\'s) is written again at the song\'s', () => {
    const s = core.createSong({ target: { machine: 'PENTAGON' } });
    core.paletteAdd(s, { id: 'thud', name: 'Thud', kind: 'drum', drum: { role: 'kick', sound: SF.storeDrum(MADE, C128) } });
    expect(core.paletteEntry(s, 'thud').drum.sound).toEqual(SF.storeDrum(MADE, CPEN));
  });
  it('the song check takes the written form at the song\'s clock and refuses frames and another clock\'s lanes', () => {
    const s = paletteSong('ZX128');
    expect(core.validateSong(s).errors).toEqual([]);
    const old = clone(s);
    old.palette.sounds[at(s)].drum = { role: 'kick', frames: clone(MADE) };
    expect(core.validateSong(old).errors.join()).toContain('palette.sounds[' + at(s) + '].drum');
    const other = clone(s);
    other.target = core.createSong({ target: { machine: 'PENTAGON' } }).target;
    expect(core.validateSong(other).errors.join()).toContain('palette.sounds[' + at(s) + '].drum.sound');
  });
  it('a hit naming it, in a part or a cell, plays the same frames as before, on both machines', () => {
    ['ZX128', 'PENTAGON'].forEach((m) => {
      // Before, a cell's hit was handed drumFormOf({ role, frames }) at the
      // song's clock and a part's hit the frames as made: both are what the
      // stored drum gives now.
      const s = paletteSong(m);
      const form = SF.formOf(core.paletteEntry(s, 'thud').drum.sound);
      expect(form).toEqual(SF.drumFormOf({ role: 'kick', frames: MADE }, s.target.clock));
      expect(core.cellHitOf(s, { id: 'thud' }).drum).toEqual({ role: 'kick', form: form });
      expect(SF.drumView(core.paletteEntry(s, 'thud').drum).frames).toEqual(MADE);
      expect(core.validateSong(s).errors).toEqual([]);
      expect(core.validateSong(cellSong(m)).errors).toEqual([]);
      expect(core.sequenceSong(cellSong(m)).chips.length > 0).toBe(true);
    });
  });
  it('the machine switched: written again from its labels, it plays as a song made on that machine', () => {
    ['ZX128', 'PENTAGON'].forEach((from) => {
      const to = from === 'ZX128' ? 'PENTAGON' : 'ZX128';
      [paletteSong, cellSong].forEach((make) => {
        const s = make(from);
        s.target = core.createSong({ target: { machine: to } }).target;
        SF.songAtClock(s);
        expect(core.validateSong(s).errors).toEqual([]);
        expect(played(s)).toBe(played(make(to)));
      });
    });
  });
  it('is saved and opened as it is held', () => {
    const s = paletteSong('PENTAGON');
    const w = core.writeProject(s);
    expect(w.ok).toBe(true);
    const file = JSON.parse(w.text);
    expect(file.song.palette.sounds[at(file.song)].drum).toEqual(core.paletteEntry(s, 'thud').drum);
    const back = core.readProject(w.text);
    expect(back.ok).toBe(true);
    expect(played(back.song)).toBe(played(s));
  });
  it('a set-up file writes it as stored and loads it into a song of either machine', () => {
    const s = paletteSong('ZX128');
    const f = core.paletteFile.write(s, 'kit');
    const r = core.paletteFile.read(f.text);
    expect(r.ok).toBe(true);
    expect(r.sounds[0].drum).toEqual(core.paletteEntry(s, 'thud').drum);
    const pen = core.createSong({ target: { machine: 'PENTAGON' } });
    core.paletteLoad(pen, r.sounds, 'kit');
    expect(core.paletteEntry(pen, 'thud').drum.sound).toEqual(SF.storeDrum(MADE, CPEN));
    expect(core.validateSong(pen).errors).toEqual([]);
    const bad = JSON.parse(f.text);
    bad.sounds[0].drum.extra = 1;
    expect(core.paletteFile.read(JSON.stringify(bad)).ok).toBe(false);
  });
});
