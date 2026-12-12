// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: BGN-008, VCH-010. The functions the drum menu's Roll row calls
// (help text drum.roll): a box's roll read and set, and a roll kept when
// its hit is copied, moved, pasted or played on its own.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/drum-model.js');
const core = App.core;
const drums = App.ui.drumModel;

function songWith(parts) {
  const s = core.createSong({ rows: 16 });
  s.speed = 6;
  s.patterns[0].parts = parts;
  return s;
}

describe('the Roll row: a box\'s roll', () => {
  it('reads 0 for one hit or an empty box, else the roll', () => {
    const s = songWith({ drums: [{ row: 0, drum: 'snare' }, { row: 4, drum: 'snare', roll: 3 }] });
    const kit = core.kitOf(s);
    const parts = s.patterns[0].parts;
    expect(drums.rollAt(parts, kit, 'snare', 0)).toBe(0);
    expect(drums.rollAt(parts, kit, 'snare', 4)).toBe(3);
    expect(drums.rollAt(parts, kit, 'snare', 8)).toBe(0);
  });

  it('sets a roll, adds a normal hit in an empty box, takes a roll away, and refuses a count the song cannot hold', () => {
    const s = songWith({ drums: [{ row: 0, drum: 'snare', level: 3 }] });
    const kit = core.kitOf(s);
    const parts = s.patterns[0].parts;
    expect(drums.setRoll(parts, kit, 'snare', 0, 4)).toBe(true);
    expect(parts.drums).toEqual([{ row: 0, drum: 'snare', level: 3, roll: 4 }]);
    expect(drums.setRoll(parts, kit, 'kick', 2, 2)).toBe(true);
    expect(parts.drums[1]).toEqual({ row: 2, drum: 'kick', roll: 2 });
    expect(drums.setRoll(parts, kit, 'snare', 0, 0)).toBe(true);
    expect(parts.drums[0]).toEqual({ row: 0, drum: 'snare', level: 3 });
    expect(drums.setRoll(parts, kit, 'hat', 5, null)).toBe(true);
    expect(parts.drums.length).toBe(2);
    expect(drums.setRoll(parts, kit, 'snare', 0, 5)).toBe(false);
    expect(drums.setRoll(parts, kit, 'snare', 0, 6)).toBe(false);
    expect(core.validateSong(s).ok).toBe(true);
  });
});

describe('a roll goes where its hit goes', () => {
  it('copied, moved and pasted with its hit; a bar\'s beat keeps it', () => {
    const s = songWith({ drums: [{ row: 0, drum: 'kick' }, { row: 2, drum: 'snare', roll: 4 }] });
    const kit = core.kitOf(s);
    const parts = s.patterns[0].parts;
    const copied = drums.copyHits(parts, kit, [{ drum: 'snare', step: 2 }]);
    expect(copied).toEqual([{ drum: 'snare', step: 0, level: 2, roll: 4 }]);
    drums.putHits(parts, kit, copied, 8, 16);
    expect(parts.drums.filter((h) => h.row === 8)).toEqual([{ row: 8, drum: 'snare', roll: 4 }]);
    drums.moveHits(parts, kit, [{ drum: 'snare', step: 2 }], 1, false, 16);
    expect(parts.drums.filter((h) => h.row === 3)).toEqual([{ row: 3, drum: 'snare', roll: 4 }]);
    const beat = drums.barBeat(parts, kit, drums.barAt(s, 0, 0));
    expect(beat.filter((x) => x.roll)).toEqual([{ drum: 'snare', step: 3, level: 2, roll: 4 }, { drum: 'snare', step: 8, level: 2, roll: 4 }]);
  });

  it('the room map asks the planner about a box with its roll', () => {
    const s = songWith({ drums: [{ row: 4, drum: 'snare', roll: 4 }] });
    expect(drums.roomMap(s, 0).at('snare', 4).state).toBe('room');
  });
});
