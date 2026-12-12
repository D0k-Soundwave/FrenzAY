// SPDX-License-Identifier: GPL-3.0-or-later
// The Tempo box offers every tempo the player can play (D0k's ruling, 6
// December 2026), in imported songs and songs made here: from the slowest
// step (255 frames) to the fastest (1 frame) on the song's machine, each
// whole tempo played true by a run of speeds (EDT-020). REQ: EDT-010, EDT-020.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const fs = require('node:fs');
const path = require('node:path');

const App = load('src/ui/write-tools-model.js');
load('src/formats/pt3.js');
const core = App.core;
const tools = App.ui.writeTools;

describe('the tempos the player can play', () => {
  it('runs from 3 to 750 beats a minute on the 128K and from 3 to 732 on the Pentagon, at 4 steps a beat', () => {
    expect(tools.tempoRange(core.createSong({ target: { machine: 'ZX128' } }))).toEqual({ lowest: 3, highest: 750 });
    expect(tools.tempoRange(core.createSong({ target: { machine: 'PENTAGON' } }))).toEqual({ lowest: 3, highest: 732 });
  });
  it('follows the steps in a beat', () => {
    const song = core.createSong({ target: { machine: 'ZX128' } });
    song.rowsPerBeat = 8;
    expect(tools.tempoRange(song)).toEqual({ lowest: 2, highest: 375 });
  });
  it('every whole tempo in the range is kept as asked and played by speeds the player has', () => {
    for (const machine of ['ZX128', 'PENTAGON']) {
      const song = core.createSong({ target: { machine } });
      const r = tools.tempoRange(song);
      for (let bpm = r.lowest; bpm <= r.highest; bpm++) {
        const t = tools.trueTempo(song, bpm);
        expect(t.bpm).toBe(bpm);
        expect(t.speeds.every((s) => s >= 1 && s <= 255)).toBe(true);
      }
    }
  });
  it('an imported tracker song reads its tempo by the app rule, with no halving and no cap', () => {
    const song = App.formats.importPT3(fs.readFileSync(path.join(__dirname, '..', '..', 'golden', 'pt3', 'summer.pt3'))).song;
    const r = tools.tempoRange(song);
    const bpm = tools.tempoAt(song, 0, 0);
    // Speed 3 at 4 steps a beat on the machine the file counts as written for.
    expect(bpm).toBe(Math.round(core.rateOf(song) * 60 / (3 * 4)));
    expect(bpm > 200).toBe(true);
    expect(bpm >= r.lowest && bpm <= r.highest).toBe(true);
  });
});
