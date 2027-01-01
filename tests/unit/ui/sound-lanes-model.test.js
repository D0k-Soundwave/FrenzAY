// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-027, EDT-021. The Pro Sound stage's Lanes view and Moves editor: a lane as text and back, why a
// text does not read, what a lane sound repeats after, which sounds show as lanes or as a table, and the form
// a sound is stored in. Counting is from 0, as everywhere in Pro (sound-lanes.md 8.4).
//
// Figures: lcm(3, 8, 2, 6, 12) = 24 and the first frames 2 are worked in the design board's own example
// [C: docs/design/sound-lanes.md, the Lanes board's sums]; the largest a lane or a move holds is 64 steps
// [P: compact-player-spec.md 18.1, 19.1].
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/sound-lanes-model.js');
const core = App.core;
const M = App.ui.soundLanesModel;

const lane = (steps, loop) => (loop === undefined ? { steps, hold: true } : { steps, loop });

describe('a lane as text', () => {
  it('writes and reads each lane kind, with / before the loop step and none for a hold', () => {
    const cases = [
      ['volume', '15 13- / 12 10+ 11', lane([{ volume: 15 }, { volume: 13, slide: -1 }, { volume: 12 }, { volume: 10, slide: 1 }, { volume: 11 }], 2)],
      ['switches', 'tnb tb tb', lane([{ tone: true, noise: true, buzz: true }, { tone: true, buzz: true }, { tone: true, buzz: true }])],
      ['pitch', '0 0 / 2 4 2 0 -2 -4 -2 0', lane([0, 0, 2, 4, 2, 0, -2, -4, -2, 0], 2)],
      ['noise', '5 2 / 0 1', lane([5, 2, 0, 1], 2)],
      ['shape', '/ 10 - - 14', lane([10, null, null, 14], 0)],
      ['switches', 'r -', lane([{ restart: true }, {}])]
    ];
    for (const [name, text, l] of cases) {
      expect(M.laneText(name, l)).toBe(text);
      const r = M.parseLane(name, text);
      expect(r.ok).toBe(true);
      expect(r.lane).toEqual(l);
      expect(core.laneErrors({ [name]: r.lane })).toEqual([]);
    }
  });

  it('reads / glued to a step, and any spacing', () => {
    expect(M.parseLane('pitch', '  1   /2  3 ').lane).toEqual(lane([1, 2, 3], 1));
  });

  it('says why a text does not read, with the value and the range', () => {
    expect(M.parseLane('volume', '15 16')).toEqual({ ok: false, id: 'lanes.text.error.range', vars: { value: '16', range: '0 to 15' } });
    expect(M.parseLane('noise', '5 2 / 0 1 40')).toEqual({ ok: false, id: 'lanes.text.error.range', vars: { value: '40', range: '-16 to 15' } });
    expect(M.parseLane('buzz', '200').vars.range).toBe('-128 to 127');
    expect(M.parseLane('pitch', '1 x').ok).toBe(false);
    expect(M.parseLane('pitch', '').id).toBe('lanes.text.error.empty');
    expect(M.parseLane('pitch', '1 / 2 / 3').id).toBe('lanes.text.error.slash');
    expect(M.parseLane('pitch', '1 2 /').id).toBe('lanes.text.error.after');
    expect(M.parseLane('pitch', new Array(65).fill('1').join(' ')).id).toBe('lanes.text.error.many');
    expect(M.parseLane('pitch', new Array(64).fill('1').join(' ')).ok).toBe(true);
    expect(M.parseLane('switches', 'tx').ok).toBe(false);
    expect(M.parseLane('pitch', '-').ok).toBe(false);
    expect(M.parseLane('shape', '16').ok).toBe(false);
  });
});

describe('changing a lane', () => {
  it('Hold on drops the loop; off puts it back at the last step', () => {
    expect(M.setHold(lane([1, 2, 3], 1), true)).toEqual(lane([1, 2, 3]));
    expect(M.setHold(lane([1, 2, 3]), false)).toEqual(lane([1, 2, 3], 2));
  });
  it('sets the loop within the steps, and the length by repeating the last step', () => {
    expect(M.setLoop(lane([1, 2, 3], 0), 9).loop).toBe(2);
    expect(M.setLength('pitch', lane([1, 2, 3], 2), 5)).toEqual(lane([1, 2, 3, 3, 3], 2));
    expect(M.setLength('pitch', lane([1, 2, 3], 2), 2)).toEqual(lane([1, 2], 1));
    expect(M.setLength('shape', lane([4, null], 0), 3).steps).toEqual([4, null, null]);
  });
  it('writes a lane into the lanes, leaving out one that is only its default', () => {
    expect(M.setLane({}, 'pitch', lane([0]))).toEqual({});
    expect(M.setLane({}, 'pitch', lane([0, 1], 0))).toEqual({ pitch: lane([0, 1], 0) });
    expect(M.setLane({ pitch: lane([1]) }, 'pitch', lane([0]))).toEqual({});
  });
  it('scales the volume lane to a base volume as a table does', () => {
    const lanes = { volume: lane([{ volume: 15 }, { volume: 10, slide: 1 }, { volume: 0 }], 0) };
    expect(M.baseVolume(lanes)).toBe(15);
    const out = M.setBaseVolume(lanes, 12);
    expect(out.volume.steps).toEqual([{ volume: 12 }, { volume: 8, slide: 1 }, { volume: 0 }]);
  });
});

describe('what a lane sound repeats after', () => {
  const board = {
    volume: lane(new Array(5).fill({ volume: 9 }), 2), // 5 steps, loop 2: part of 3
    switches: lane([{ tone: true }, { tone: true }, { tone: true }]),
    pitch: lane(new Array(10).fill(0), 2),
    noise: lane([5, 2, 0, 1], 2),
    buzz: lane([0, 2, 2, 2, -2, -2, -2], 1),
    shape: lane(new Array(12).fill(null), 0)
  };
  it('is the least common multiple of the loops after the first frames', () => {
    // the looping parts: 3, 8, 2, 6, 12 steps; the latest loop start is step 2, held Switches settle at 2
    expect(M.period(board)).toEqual({ first: 2, every: 24 });
  });
  it('is one frame for lanes that all hold', () => {
    expect(M.period({})).toEqual({ first: 0, every: 1 });
    expect(M.period({ pitch: lane([0, 5]) })).toEqual({ first: 1, every: 1 });
  });
  it('is never where Keep adds something each loop, and names the lane and the amount', () => {
    const keeps = { buzz: Object.assign(lane([0, 2, 2, 2, -2, -2], 1), { keep: true }) };
    expect(M.keepsChanging(keeps)).toEqual({ lane: 'buzz', n: 2 });
    expect(M.period(keeps).every).toBe(null);
    const level = { buzz: Object.assign(lane([0, 2, 2, 2, -2, -2, -2], 1), { keep: true }) };
    expect(M.keepsChanging(level)).toBe(null);
    expect(M.period(level).every).toBe(6);
  });
});

describe('lanes and tables', () => {
  const table = () => ({
    name: 'x', loop: 1,
    frames: [
      { tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 },
      { tone: true, noise: false, env: false, volume: 12, pitch: 3, noiseOffset: 0, volumeSlide: 0 },
      { tone: true, noise: false, env: false, volume: 9, pitch: 0, noiseOffset: 0, volumeSlide: 0 }
    ]
  });
  it('shows a table sound as the lanes that play the same frames, and back', () => {
    const lanes = M.asLanes(table());
    expect(core.laneErrors(lanes)).toEqual([]);
    const back = core.lanesToTable(lanes);
    expect(back.loop).toBe(1);
    expect(back.frames.length).toBe(3);
    expect(back.frames.map((f) => f.volume)).toEqual([15, 12, 9]);
  });
  it('repeats each line n times for a table sound with a speed of n', () => {
    const t = table();
    t.meta = { step: 2 };
    const lanes = M.asLanes(t);
    expect(lanes.volume.steps.length).toBe(6);
    expect(lanes.volume.loop).toBe(2);
  });
  it('cannot show a table whose lines use Keep differently as lanes', () => {
    const t = table();
    t.frames[0].pitch = 2;
    t.frames[0].pitchAccumulates = true;
    t.frames[1].pitchAccumulates = false;
    expect(M.asLanes(t)).toBe(null);
    expect(M.lanesOff(t)).toBe('sound.view.lanes.off');
  });
  it('cannot show buzz shapes or a long repeat as a table', () => {
    const s = { name: 'b', lanes: { shape: lane([8, null], 0) } };
    expect(M.asTable(s)).toBe(null);
    expect(M.tableOff(s)).toBe('sound.view.table.off');
    expect(M.tableOff(table())).toBe(null);
    const long = { name: 'l', lanes: { pitch: lane(new Array(40).fill(1).map((v, i) => i), 0), noise: lane(new Array(39).fill(1).map((v, i) => i % 5), 0) } };
    expect(M.asTable(long)).toBe(null);
  });
  it('stores lanes as a table where it fits and is no larger, else as lanes (smallest first)', () => {
    const small = { name: 's', lanes: { volume: lane([{ volume: 15 }, { volume: 8 }], 0) } };
    expect(M.storedForm(small)).toBe('table');
    expect(Array.isArray(M.settle(small).frames)).toBe(true);
    expect(M.settle(small).lanes).toBe(undefined);
    const wide = { name: 'w', lanes: { pitch: lane([0, 1, 2, 3, 2, 1, 0, -1, -2, -1], 0), volume: lane([{ volume: 15 }, { volume: 14 }, { volume: 13 }], 0) } };
    expect(M.storedForm(wide)).toBe('lanes');
    expect(M.settle(wide)).toBe(wide);
  });
  // The counts the compact form's own count gave for these sounds when it
  // was removed (EXP-044; the last run of this test against it, 1 January
  // 2027); the figure keeps choosing how a sound is stored (storedForm).
  it('counts bytes as the removed compact form did', () => {
    const sounds = [
      { name: 'a', lanes: { volume: lane([{ volume: 15 }, { volume: 8 }], 0) } },
      { name: 'b', lanes: { pitch: lane([0, 1, 2, 3], 1), noise: lane([1, 2, 3]), switches: lane([{ tone: true }, { noise: true }, { buzz: true }], 0) } },
      { name: 'c', lanes: { shape: lane([8, null, null], 0), buzz: lane([0, 3], 0), volume: lane([{ volume: 3, slide: 1 }]) } }
    ];
    expect(sounds.map((s) => M.laneBytes(s.lanes))).toEqual([5, 19, 12]);
    const t = { name: 't', loop: 1, frames: [
      { tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 },
      { tone: true, noise: true, env: false, volume: 12, pitch: 3, noiseOffset: 2, volumeSlide: 1, pitchAccumulates: true }] };
    expect(M.tableBytes(t)).toBe(10);
    t.frames[1].pitch = 0;
    t.frames[1].pitchAccumulates = false;
    expect(M.tableBytes(t)).toBe(6);
    const plain = { name: 'p', loop: 0, frames: [t.frames[0]] };
    expect(M.tableBytes(plain)).toBe(3);
  });
  it('an edit in Table view that breaks the lane pattern gives the shortest lanes for the same frames', () => {
    const lanesSound = { name: 'x', lanes: { volume: lane([{ volume: 15 }, { volume: 9 }, { volume: 9 }, { volume: 5 }], 1), pitch: lane([0, 4, 0, -4, 0, 4], 0), shape: lane([8, null], 0) } };
    const table = { frames: core.lanesToTable({ volume: lanesSound.lanes.volume }).frames, loop: 1 };
    table.frames[2].volume = 7;
    const out = M.toTableSound({ name: 'x' }, table);
    const lanes = out.lanes || M.asLanes(out);
    expect(core.lanesToTable(lanes).frames.map((f) => f.volume)).toEqual([15, 9, 7, 5].slice(0, table.frames.length));
  });
});

describe('moves', () => {
  it('reads and writes a move like one lane, in the range of a pitch offset', () => {
    const r = M.parseMove('0 0 / 1 2 3 4 3 2 1 0 -1 -2 -1 0');
    expect(r.lane.loop).toBe(2);
    expect(r.lane.steps.length).toBe(14);
    expect(M.moveText(Object.assign({ name: 'Buzz wah' }, r.lane))).toBe('0 0 / 1 2 3 4 3 2 1 0 -1 -2 -1 0');
    expect(M.parseMove('-32768 32767').ok).toBe(true);
    expect(M.parseMove('32768').id).toBe('lanes.text.error.range');
    expect(M.moveRange({ steps: [0, 2, -2, 4], loop: 0 })).toEqual({ low: -2, high: 4 });
  });
  it('lists where a song uses a move, in the song order of rows and channels', () => {
    const song = core.createSong({ rows: 16 });
    song.moves = [{ name: 'a', steps: [0, 1], loop: 0 }, { name: 'b', steps: [2], hold: true }];
    song.patterns[0].channels['1B'][8] = { note: 40, sample: 0, effects: [{ type: 'buzzMove', frames: 2, move: 2 }] };
    song.patterns[0].channels['1A'][3] = { effects: [{ type: 'move', frames: 1, move: 2 }, { type: 'vibrato', frames: 1, depth: 4 }] };
    const used = M.moveUsedIn(song, 2);
    expect(used.map((u) => [u.pattern, u.row, u.channel])).toEqual([[0, 3, 0], [0, 8, 1]]);
    expect(M.moveUsedIn(song, 1)).toEqual([]);
  });
  it('shows the move as heard: each step for every n frames, then its loop or its hold', () => {
    expect(M.moveHeard({ steps: [1, 2, 3], loop: 1 }, 2, 10)).toEqual([1, 1, 2, 2, 3, 3, 2, 2, 3, 3]);
    expect(M.moveHeard({ steps: [1, 2], hold: true }, 1, 4)).toEqual([1, 2, 2, 2]);
  });
});
