// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-020, VCH-007, VCH-009, UIX-023. The screen's questions to the
// planner (the room maps, How it fits, the Arrange lanes) are asked at the
// pace the song plays: a song at its true tempo has steps of differing
// frames, and a plan made at one fixed speed is shorter or longer than the
// steps it is read by. A room map that read past the plan's end threw, and
// one throw stopped the rest of the screen redrawing after a change.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/ui/lane-model.js');
const App = load('src/ui/roll-model.js');
const core = App.core;
const roll = App.ui.rollModel;

// A one-block song at 120 beats a minute: on the 128K its steps run
// 6, 6, 6, 7 frames, while the song's single speed says 6.
function tempoSong(parts, rows) {
  const s = core.createSong({ rows: rows || 16 });
  s.speed = 6;
  s.bpm = 120;
  s.patterns[0].parts = parts;
  return s;
}

describe('a song at its true tempo: the steps are not all one speed', () => {
  it('the song used here plays steps of differing frames (else these tests prove nothing)', () => {
    const s = tempoSong({});
    const speeds = core.songPace(s).speeds;
    expect(speeds.some((n) => n !== s.speed)).toBe(true);
  });
});

describe('the roll asks the planner at the pace the song plays', () => {
  const parts = () => ({
    tune: [{ row: 0, length: 16, note: 76 }],
    bass: [{ row: 0, length: 16, note: 45 }],
    chords: [{ row: 0, length: 4, note: 60 }, { row: 0, length: 4, note: 64 }],
    drums: [{ row: 0, drum: 'kick' }, { row: 8, drum: 'kick' }],
  });

  it('every place of the Chords room map is answered, to the last step of the block', () => {
    const s = tempoSong(parts());
    for (const length of [1, 4, 16]) {
      const map = roll.roomMap(s, 0, 'chords', length);
      for (let row = 0; row < 16; row++) {
        for (const note of [48, 60, 72]) expect(['room', 'trick', 'none']).toContain(map.at(row, note).state);
      }
    }
  });

  it('a Chords answer counts the frames the playing song gives the chord', () => {
    const s = tempoSong(parts());
    const row = 12;
    const length = 4;
    const answer = roll.roomMap(s, 0, 'chords', length).at(row, 67);
    // The same question put to the planner as playback puts it.
    const copy = JSON.parse(JSON.stringify(s));
    copy.patterns[0].parts.chords = copy.patterns[0].parts.chords.concat([{ row, length, note: 67 }]);
    const plan = core.planBlockFull(copy, 0, core.songPace(copy));
    const starts = core.rowStarts(copy, 0, core.songPace(copy));
    let heard = 0;
    for (let f = starts[row]; f < starts[row + length]; f++) if (plan.lanes[f][1] === 'chords') heard++;
    expect(answer.heard).toBe(heard);
  });

  it('How it fits finds the chord on the last step of the block', () => {
    const p = parts();
    p.chords.push({ row: 15, length: 1, note: 69 });
    const s = tempoSong(p);
    const index = s.patterns[0].parts.chords.findIndex((n) => n.row === 15);
    const fits = roll.howItFits(s, 0, 'chords', index);
    expect(Array.isArray(fits.shared)).toBe(true);
    expect(typeof fits.turns).toBe('number');
  });
});

describe('the Arrange lanes measure a block at the pace the song plays', () => {
  it('a block\'s frames are the frames its steps take at the true tempo', () => {
    const s = tempoSong({ tune: [{ row: 0, length: 16, note: 72 }] });
    const starts = core.rowStarts(s, 0, core.songPace(s));
    expect(App.ui.laneModel.entry(s, 0).frames).toBe(starts[starts.length - 1]);
  });
});
