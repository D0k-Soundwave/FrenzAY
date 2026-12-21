// SPDX-License-Identifier: GPL-3.0-or-later
// A song's sounds in the one sound form (FMT-032, layout 17;
// docs/04-file-formats.md, "A song's sounds in the lane form"): the parts'
// sounds and the palette's tones are held as their written lane form at the
// song's chip clock, in memory as in the file; the song check takes the form;
// the sequencer plays a cell naming such a sound from its stored lanes; the
// lanes are written again when the clock changes.
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const G = require('../../helpers/plan-guard.js');

const App = G.app();
const core = App.core;
const SF = core.soundForm;
const clone = (x) => JSON.parse(JSON.stringify(x));

const PLAIN = { volume: 'FEDCBA98|7', fade: 2, noise: { period: 3, frames: [0, 1] } };
// A fixed pitch in Hz: its lanes are in periods of the chip clock.
const FIXED = { volume: 'FDB9|7', fade: 1, hz: 440 };
// A glide from the note before: the lane form cannot hold it yet.
const GLIDE = { volume: 'EDC|B', fade: 2, glide: 4 };

function song(machine) {
  const s = core.createSong({ rows: 16, target: { machine: machine || 'ZX128' } });
  s.speed = 3;
  core.setPlaysOnce(s, true);
  return s;
}
function withTones(s, tones) {
  Object.keys(tones).forEach((id) => core.paletteAdd(s, { id, name: id, kind: 'tone', sound: tones[id] }));
  return s;
}
const frames = (s) => JSON.stringify(core.sequenceSong(s).chips);
// The frames of a song the check would refuse (to show what is played):
// played with the check stood aside.
function framesUnchecked(s) {
  const real = core.validateSong;
  core.validateSong = () => ({ ok: true, errors: [] });
  try { return frames(s); } finally { core.validateSong = real; }
}

describe('a song holds its sounds as the written lane form (FMT-032)', () => {
  it('a palette tone and a part sound copied into a song are written at its chip clock, their settings kept as labels', () => {
    const s = withTones(song(), { plain: PLAIN });
    const e = core.paletteEntry(s, 'plain');
    expect(SF.isStored(e.sound)).toBe(true);
    expect(SF.settingsOf(e.sound)).toEqual(PLAIN);
    expect(e.sound).toEqual(SF.write(SF.fromSettings(PLAIN, s.target.clock).form));
    s.patterns[0].parts = { tune: [{ row: 0, length: 4, note: 60 }] };
    const copies = core.withCopies(s);
    expect(SF.isStored(copies.tune.sound)).toBe(true);
    expect(SF.settingsOf(copies.tune.sound)).toEqual(core.partSoundOf(s, 'tune').sound);
    expect(core.validateSong(s).errors).toEqual([]);
  });

  it('the song check takes the written form: lanes not their labels\', or a form that does not read, are refused', () => {
    const s = withTones(song(), { plain: PLAIN, glide: GLIDE });
    expect(core.validateSong(s).errors).toEqual([]);
    // The glide is held as its settings: the form cannot hold it yet.
    expect(SF.isStored(core.paletteEntry(s, 'glide').sound)).toBe(false);
    const otherLanes = clone(s);
    const f = SF.read(core.paletteEntry(otherLanes, 'plain').sound);
    f.lanes.volume.steps[0] = 3;
    core.paletteEntry(otherLanes, 'plain').sound = SF.write(f);
    expect(core.validateSong(otherLanes).errors.join()).toContain('not the ones its labels write');
    const unread = clone(s);
    core.paletteEntry(unread, 'plain').sound.lanes.volume = 'FG';
    expect(core.validateSong(unread).ok).toBe(false);
    const part = clone(s);
    part.partSounds = { tune: { id: 'x', name: 'x', sound: SF.write(f) } };
    expect(core.validateSong(part).errors.join()).toContain('partSounds.tune.sound');
  });

  it('is written in layout 23 (17 brought the sounds\' form) as it is held, and opens unchanged', () => {
    const s = withTones(song(), { plain: PLAIN, fixed: FIXED });
    s.partSounds = { bass: { id: 'b', name: 'b', sound: SF.store(PLAIN, s.target.clock) } };
    const w = core.writeProject(s);
    expect(w.ok).toBe(true);
    const file = JSON.parse(w.text);
    expect(file.version).toBe(23);
    expect(core.partSoundsOf(file.song).bass.sound).toEqual(s.partSounds.bass.sound);
    expect(core.paletteEntry(file.song, 'plain').sound.lanes.volume).toBe('FEDCBA98|7');
    const back = core.readProject(w.text);
    expect(back.ok).toBe(true);
    // The parts' sounds in the song's sounds list (layout 20), as the file holds them.
    expect(back.song).toEqual(core.savedSong(s));
    // A file of layout 16 is from a test version: turned away, never converted.
    file.version = 16;
    expect(core.readProject(JSON.stringify(file)).beforeRelease).toBe(true);
  });

  it('the machine switch writes the lanes again from their labels at the new clock', () => {
    const s = withTones(song('ZX128'), { fixed: FIXED, plain: PLAIN });
    const p = core.onMachine(s, 'PENTAGON');
    expect(p.target.clock).not.toBe(s.target.clock);
    expect(core.paletteEntry(p, 'fixed').sound).toEqual(SF.store(FIXED, p.target.clock));
    expect(core.paletteEntry(p, 'fixed').sound).not.toEqual(core.paletteEntry(s, 'fixed').sound);
    expect(core.paletteEntry(p, 'plain').sound).toEqual(core.paletteEntry(s, 'plain').sound);
    expect(core.validateSong(p).errors).toEqual([]);
    // As a song made on the Pentagon holds them.
    expect(core.paletteEntry(withTones(song('PENTAGON'), { fixed: FIXED }), 'fixed').sound).toEqual(core.paletteEntry(p, 'fixed').sound);
  });

  ['ZX128', 'PENTAGON'].forEach((machine) => {
    it(`the sequencer plays a cell naming a stored sound from its stored lanes (${machine})`, () => {
      const s = withTones(song(machine), { plain: PLAIN, fixed: FIXED });
      const cells = core.positionCells(s.patterns[0]);
      cells[0][0] = { note: 60, sound: { id: 'plain' } };
      cells[0][6] = { note: 'off' };
      cells[1][2] = { note: 57, sound: { id: 'fixed' } };
      expect(core.validateSong(s).errors).toEqual([]);
      const heard = frames(s);
      // The same frames as the lanes its settings write at the clock.
      const fromSettings = clone(s);
      SF.eachStored(fromSettings, (h, k) => { h[k] = SF.write(SF.fromSettings(SF.settingsOf(h[k]), s.target.clock).form); });
      expect(frames(fromSettings)).toBe(heard);
      // Other lanes under the same labels play differently: the lanes are what is played.
      const other = clone(s);
      const f = SF.read(core.paletteEntry(other, 'plain').sound);
      f.lanes.volume.steps = f.lanes.volume.steps.map((v) => Math.max(0, v - 4));
      core.paletteEntry(other, 'plain').sound = SF.write(f);
      expect(framesUnchecked(other)).not.toBe(heard);
    });
  });

  it('a stored sound is never changed in place: what is read from it is frozen', () => {
    const s = withTones(song(), { plain: PLAIN });
    const settings = SF.settingsOf(core.paletteEntry(s, 'plain').sound);
    expect(Object.isFrozen(settings)).toBe(true);
    expect(() => { settings.volume = 'F'; }).toThrow();
  });
});
