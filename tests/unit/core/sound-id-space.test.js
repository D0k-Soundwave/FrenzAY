// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-033. One sounds list, permanent ids: a cell and a drum's turn name
// their sound by one id in the song's one id space (core.songSoundOf): a
// sound of the song's palette (a tone, a drum, an instrument) or a drum of
// its kit. No part names and no second palette reference: `{ part }`,
// `{ palette }` and `{ drum }` are refused. A palette sound never takes a
// kit drum's id, so an id names one sound. That a cell naming a sound by
// id plays the frames a part note with that sound plays, on the 128K and
// the Pentagon, is held by cell-sounds.test.js and cell-hits.test.js.
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const G = require('../../helpers/plan-guard.js');

const App = G.app();
const core = App.core;
const clone = (x) => JSON.parse(JSON.stringify(x));
const TONE = { volume: 'FEDCBA98|7', fade: 2 };

function song(machine) {
  const s = core.createSong({ rows: 16, target: { machine: machine || 'ZX128' } });
  s.speed = 3;
  core.setPlaysOnce(s, true);
  s.palette = { name: '', sounds: [
    { id: 'plain', name: 'plain', kind: 'tone', sound: clone(TONE) },
    { id: 'piano', name: 'piano', kind: 'instrument', sample: 0 }
  ] };
  core.paletteAdd(s, { id: 'thud', name: 'thud', kind: 'drum', drum: { role: 'kick', frames: [{ level: 15, hz: 90, noise: null }, { level: 9, hz: 70, noise: null }] } });
  return core.soundForm.songAtClock(s);
}
const errsOf = (s) => core.validateSong(s).errors;

describe('one id space: what an id names (core.songSoundOf)', () => {
  it('names a palette tone, a palette instrument, a palette drum, or a kit drum', () => {
    const s = song();
    expect(core.songSoundOf(s, 'plain').entry.kind).toBe('tone');
    expect(core.songSoundOf(s, 'piano').entry.kind).toBe('instrument');
    expect(core.songSoundOf(s, 'thud').entry.kind).toBe('drum');
    expect(core.songSoundOf(s, 'snare')).toEqual({ drum: 'snare' });
  });
  it('names nothing for an id the song lacks, a number or a part name', () => {
    const s = song();
    for (const id of ['nothing', 0, '', 'tune', 'bass', null]) expect(core.songSoundOf(s, id), String(id)).toBe(null);
  });
});

describe('one id space: the song check', () => {
  it('refuses a palette sound holding a kit drum\'s id, in a song and in a set-up file', () => {
    const s = song();
    s.palette.sounds.push({ id: 'kick', name: 'kick', kind: 'tone', sound: clone(s.palette.sounds[0].sound) });
    expect(errsOf(s).some((m) => m.indexOf('is a kit drum\'s id: kick') !== -1)).toBe(true);
    const file = JSON.stringify({ mark: core.paletteFile.MARK, version: 1, name: '', sounds: [{ id: 'snare', name: 'snare', kind: 'tone', sound: clone(TONE) }] });
    expect(core.paletteFile.read(file).ok).toBe(false);
  });
  it('refuses a cell or a hit naming its sound by part, by palette or by kit drum key', () => {
    for (const ref of [{ part: 'tune' }, { part: 'counter' }, { palette: 'plain' }, { drum: 'kick' }]) {
      const s = song();
      core.positionCells(s.patterns[0])[0][2] = { note: 60, sound: ref };
      expect(errsOf(s).length, JSON.stringify(ref)).toBe(1);
    }
    for (const ref of [{ palette: 'thud' }, { drum: 'kick' }]) {
      const s = song();
      core.positionCells(s.patterns[0])[0][2] = { note: 'off', hit: ref };
      expect(errsOf(s).length, JSON.stringify(ref)).toBe(1);
    }
  });
  it('takes each kind named by its id', () => {
    const s = song();
    const cells = core.positionCells(s.patterns[0])[0];
    cells[0] = { note: 60, sound: { id: 'plain' }, hit: { id: 'thud' } };
    cells[4] = { note: 62, sound: { id: 'piano' }, volume: 12 };
    cells[8] = { note: 48, sound: { id: 'snare' }, volume: 13 };
    cells[12] = { note: 'off', hit: { id: 'hat', level: 3 } };
    expect(errsOf(s)).toEqual([]);
  });
});
