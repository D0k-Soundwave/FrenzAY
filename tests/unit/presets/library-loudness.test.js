// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-009, SND-012. The chip library's sounds of one family are heard
// at a like level. The rule: each family's level is the loudest that nine
// in ten of its sounds can reach (the scene shortlist page's rule, by
// family), rounded down to a whole dB; each sound is moved by whole level
// steps as near it as it can go. Only its level moves: its volume line, and
// its tone-only version's, keep their shape, every level moved alike and
// never above 15. A sound may stay off its family's level only where it can
// move no nearer: at the top of its room, or where its buzz (whose level
// the volume line does not set) is what is heard. The family levels are
// those the rule gave over the 210 sounds picked; taking out the near twins
// afterwards (D0k, 6 December 2026) did not level the family again.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/allocator/planner.js');
load('src/engine/render.js');
const App = load('src/presets/sound-library.js');
const L = require('../../helpers/library-loudness.js').make(App);
const lib = App.presets.library;
const FAMILIES = ['lead', 'bass', 'pad', 'kick', 'snare', 'hat', 'effect'];
// Near enough: within half of one level step at the top of the chip's
// range, as the engine plays it [M: measured here, a held tone at 15 and 14].
const STEP_DB = L.loudness({ volume: '|F' }, 72) - L.loudness({ volume: '|E' }, 72);
const NEAR_DB = STEP_DB / 2;
// Each family's level, the loudest that nine in ten of the 210 picks could
// reach, rounded down to a whole dB [M: 5 December 2026, before the near
// twins were taken out; the shortlist page's target, the level 90% of its
// sounds reach].
const TARGET = { lead: -29, bass: -30, pad: -27, kick: -31, snare: -35, hat: -35, effect: -29 };

const chip = Object.keys(lib.sounds).filter((id) => FAMILIES.indexOf(lib.sounds[id].family) !== -1);

describe('a level step moves only the level', () => {
  it('one level step at the top is between 1 and 4 dB, so half of it is a fair "near"', () => {
    expect(STEP_DB > 1 && STEP_DB < 4, STEP_DB.toFixed(2) + ' dB').toBe(true);
  });
  it('every level of the volume line moves alike, kept from 1 to 15; silence stays silent and a level heard stays heard; the rest of the sound is unchanged', () => {
    const s = { volume: 'F84|20', fade: 2, lite: { volume: '9|9' }, pitch: [12, 0] };
    expect(App.presets.shiftLevel(s, -3)).toEqual({ volume: 'C51|10', fade: 2, lite: { volume: '6|6' }, pitch: [12, 0] });
    expect(App.presets.shiftLevel({ volume: 'AA|0' }, 4)).toEqual({ volume: 'EE|0' });
    expect(App.presets.shiftLevel(s, 0)).toBe(s);
    expect(s.volume).toBe('F84|20');
  });
  it('every library sound: its level step keeps it at or under 15 with no level clipped, and it is still heard', () => {
    chip.forEach((id) => {
      const e = lib.sounds[id];
      const room = L.room(e.unlevelled);
      expect(e.level >= room.down && e.level <= room.up, id + ' step ' + e.level).toBe(true);
      expect(e.sound).toEqual(App.presets.shiftLevel(e.unlevelled, e.level));
    });
  });
});

describe('the sounds of a family are heard at a like level', () => {
  FAMILIES.forEach((family) => {
    it(family, () => {
      const list = chip.filter((id) => lib.sounds[id].family === family).map((id) => {
        const e = lib.sounds[id];
        const room = L.room(e.unlevelled);
        const note = L.noteOf(e);
        return { id: id, e: e, room: room, note: note, reach: L.loudness(L.shifted(e.unlevelled, room.up), note), now: L.loudness(e.sound, note) };
      });
      const target = TARGET[family];
      // Still a level that nine in ten of the family can reach, or within a
      // dB of it now that fewer sounds are left.
      const reach = list.map((x) => x.reach).sort((a, b) => a - b);
      expect(Math.abs(Math.floor(reach[Math.floor(reach.length * 0.1)]) - target) <= 1, family).toBe(true);
      list.forEach((x) => {
        if (Math.abs(x.now - target) <= NEAR_DB) return;
        // Off the level: it can move no nearer, one step either way.
        const up = x.e.level < x.room.up ? L.loudness(L.shifted(x.e.unlevelled, x.e.level + 1), x.note) : null;
        const down = x.e.level > x.room.down ? L.loudness(L.shifted(x.e.unlevelled, x.e.level - 1), x.note) : null;
        const off = Math.abs(x.now - target);
        expect(up === null || Math.abs(up - target) >= off - 1e-9, x.id + ' could go up: ' + x.now.toFixed(1) + ' dB against ' + target).toBe(true);
        expect(down === null || Math.abs(down - target) >= off - 1e-9, x.id + ' could go down: ' + x.now.toFixed(1) + ' dB against ' + target).toBe(true);
      });
    });
  });
});
