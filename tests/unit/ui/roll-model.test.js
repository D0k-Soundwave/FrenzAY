// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: BGN-002, BGN-003, VCH-007, VCH-009. The piano roll's workings (Simple
// slice 3, board desktop-19) and the room map (docs/design/four-parts.md,
// board desktop-27): rows by key and scale lock, snap, note names, and where
// a note of the part being edited has room, room by a trick, or none, from
// the same planner that makes the exports.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/roll-model.js');
const core = App.core;
const roll = App.ui.rollModel;

const A_MINOR = { fifths: 0, mode: 'minor' };

function songWith(parts, o) {
  const opts = o || {};
  const s = core.createSong({ rows: opts.rows || 16 });
  s.speed = opts.speed || 6;
  s.patterns[0].parts = parts;
  if (opts.key) s.key = opts.key;
  return s;
}

describe('rows of the roll', () => {
  it('without scale lock, every note from high to low, the home note marked', () => {
    const s = songWith({});
    const rows = roll.rowsFor(s, 0);
    expect(rows[0].note).toBe(roll.HIGHEST);
    expect(rows[rows.length - 1].note).toBe(roll.LOWEST);
    expect(rows.length).toBe(roll.HIGHEST - roll.LOWEST + 1);
    expect(rows.find((r) => r.note === 60).home).toBe(true);
    expect(rows.find((r) => r.note === 62).home).toBe(false);
  });

  it('with scale lock, only the notes of the key, and any note already outside it, marked', () => {
    const s = songWith({ tune: [{ row: 0, length: 2, note: 61 }] }, { key: A_MINOR });
    s.scaleLock = true;
    const rows = roll.rowsFor(s, 0);
    expect(rows.every((r) => core.inKey(r.note, A_MINOR) || r.outside)).toBe(true);
    expect(rows.filter((r) => r.outside).map((r) => r.note)).toEqual([61]);
    expect(rows.find((r) => r.note === 57).home).toBe(true);
  });

  it('names notes with sharps in sharp keys and flats in flat keys', () => {
    expect(roll.noteName(69, { fifths: 0, mode: 'major' })).toBe('A4');
    expect(roll.noteName(61, { fifths: 2, mode: 'major' })).toBe('C♯4');
    expect(roll.noteName(61, { fifths: -1, mode: 'major' })).toBe('D♭4');
  });
});

describe('snap (help text N.3, simple.snap)', () => {
  it('Step lines up with every step, Beat with each beat', () => {
    const s = songWith({});
    expect(roll.snapRow(s, 5, 'step')).toBe(5);
    expect(roll.snapRow(s, 5, 'beat')).toBe(4);
    expect(roll.snapRow(s, 7, 'beat')).toBe(4);
    expect(roll.snapSize(s, 'beat')).toBe(4);
    expect(roll.snapSize(s, 'step')).toBe(1);
  });
  it('Bar lines up with each bar; Off moves step by step, as Alt held (interaction.md 1.12)', () => {
    const s = songWith({});
    expect(roll.snapSize(s, 'bar')).toBe(16);
    expect(roll.snapRow(s, 21, 'bar')).toBe(16);
    expect(roll.snapSize(s, 'off')).toBe(1);
    expect(roll.snapRow(s, 21, 'off')).toBe(21);
  });
  it('bars in a block', () => {
    expect(roll.bars(songWith({}, { rows: 32 }), 0)).toBe(2);
  });
});

describe('the keys to choose from (Key chooser)', () => {
  it('twelve home notes for each of Happy and Sad, each a key the song can hold', () => {
    for (const mode of ['major', 'minor']) {
      const list = roll.keyChoices(mode);
      expect(list.length).toBe(12);
      expect(new Set(list.map((k) => core.homeOf(k))).size).toBe(12);
      expect(list.every((k) => k.mode === mode && k.fifths >= -7 && k.fifths <= 7)).toBe(true);
    }
  });
});

// What the planner does with one more Chords note, worked out here
// directly, to hold the room map to it (four-parts.md 6: the room map
// equals the allocator's answer at every step of the test songs).
function heardByPlanner(s, row, note, length) {
  const copy = JSON.parse(JSON.stringify(s));
  const parts = copy.patterns[0].parts;
  parts.chords = (parts.chords || []).concat([{ row, length, note }]);
  const r = App.allocator.plan(core.blockPlan(copy, 0, copy.speed));
  const from = row * copy.speed;
  const to = Math.min(copy.patterns[0].rows, row + length) * copy.speed;
  let heard = 0;
  for (let f = from; f < to; f++) if (r.lanes[f][1] === 'chords') heard++;
  const shared = r.report.decisions.some((d) => d.what === 'shared' && d.note % 12 === note % 12 && d.frames[1] >= from && d.frames[0] < to);
  const turns = r.report.decisions.some((d) => d.part === 'chords' && d.what === 'turn' && d.frames[0] < to && d.frames[1] >= from);
  return { heard, shared, turns };
}

describe('the room map (four-parts.md 3)', () => {
  const band = () => songWith({
    tune: [{ row: 0, length: 4, note: 76 }, { row: 8, length: 4, note: 74 }],
    bass: [{ row: 0, length: 16, note: 45 }],
    drums: [{ row: 4, drum: 'kick' }, { row: 12, drum: 'snare' }],
  }, { key: A_MINOR });

  it('the Tune and the Bass always have room: they keep a channel of their own', () => {
    const s = songWith({
      tune: [{ row: 0, length: 16, note: 76 }], chords: [{ row: 0, length: 16, note: 60 }], bass: [{ row: 0, length: 16, note: 45 }],
      drums: Array.from({ length: 16 }, (_, row) => ({ row, drum: 'kick' })),
    }, { speed: 2 });
    for (const part of ['tune', 'bass']) {
      const map = roll.roomMap(s, 0, part, 4);
      for (let row = 0; row < 16; row++) for (const note of [40, 60, 80]) expect(map.at(row, note).state).toBe('room');
    }
  });

  it('a Chords note where a drum hits is room by a trick: taking turns', () => {
    const map = roll.roomMap(band(), 0, 'chords', 2);
    expect(map.at(4, 60).state).toBe('trick');
    expect(map.at(4, 60).ways).toContain('turns');
    expect(map.at(6, 60).state).toBe('room');
  });

  it('a Chords note the Tune or the Bass already plays is room by a trick: shared chord notes', () => {
    const map = roll.roomMap(band(), 0, 'chords', 2);
    // A (the Bass's note) in another octave, where no drum hits.
    expect(map.at(6, 57).state).toBe('trick');
    expect(map.at(6, 57).ways).toContain('shared');
    expect(map.at(6, 59).state).toBe('room');
  });

  it('no room where the chord would not be heard at all: fast steps with a drum on every one', () => {
    const drums = [];
    for (let row = 0; row < 16; row++) if (row < 10 || row > 11) drums.push({ row, drum: 'kick' });
    const s = songWith({ tune: [{ row: 0, length: 16, note: 76 }], bass: [{ row: 0, length: 16, note: 45 }], drums }, { speed: 2 });
    const map = roll.roomMap(s, 0, 'chords', 1);
    expect(map.at(3, 60).state).toBe('none');
    expect(map.at(10, 60).state).not.toBe('none');
    // The smallest change that makes room, as the planner can name it.
    const ideas = roll.suggestions(s, 0, 'chords', 8, 60, 1);
    expect(ideas[0]).toEqual({ kind: 'later', steps: 2, row: 10, length: 1 });
  });

  it('equals the planner\'s own answer at every step of a test song', () => {
    const s = band();
    s.patterns[0].parts.drums.push({ row: 9, drum: 'hat' });
    for (const length of [1, 3]) {
      const map = roll.roomMap(s, 0, 'chords', length);
      for (let row = 0; row < 16; row++) {
        for (const note of [57, 59, 60, 64, 69, 74, 76]) {
          const p = heardByPlanner(s, row, note, length);
          const want = p.heard === 0 && !p.shared ? 'none' : (p.shared || p.turns ? 'trick' : 'room');
          expect(map.at(row, note).state, `row ${row} note ${note} length ${length}`).toBe(want);
        }
      }
    }
  });

  it('a note being moved is not counted against itself', () => {
    const s = songWith({ chords: [{ row: 0, length: 4, note: 60 }], drums: [{ row: 0, drum: 'kick' }] });
    const map = roll.roomMap(s, 0, 'chords', 4, { leave: { part: 'chords', index: 0 } });
    expect(map.at(8, 60).state).toBe('room');
  });
});

// Thicken when there is room (SND-019): the planner's own answer for one
// more note of `part` at (row, note, length): did it get its second layer?
function thickByPlanner(s, part, row, note, length) {
  const copy = JSON.parse(JSON.stringify(s));
  const parts = copy.patterns[0].parts;
  const len = Math.min(length, copy.patterns[0].rows - row);
  parts[part] = (parts[part] || []).concat([{ row, length: len, note }]);
  const input = core.blockPlan(copy, 0, copy.speed);
  const r = App.allocator.plan(input);
  const on = row * copy.speed;
  const list = part === 'chords' ? input.parts.chords.chords : input.parts[part].notes;
  const index = part === 'chords' ? list.findIndex((c) => c.on === on) : list.length - 1;
  return r.report.decisions.some((d) => d.part === part && d.what === 'thickened' && d.note === index);
}
function marked(s, part) {
  const own = core.partSoundOf(s, part);
  s.partSounds = Object.assign({}, s.partSounds, { [part]: { id: own.id, name: own.name, sound: own.sound, thicken: true } });
  return s;
}

describe('Thicken in the room map (SND-019): where a note gets its second layer', () => {
  // The Chords hold the first half of the block; the Bass the first three quarters.
  const busy = () => songWith({
    tune: [{ row: 2, length: 2, note: 76 }],
    chords: [{ row: 0, length: 8, note: 60 }, { row: 0, length: 8, note: 64 }],
    bass: [{ row: 0, length: 12, note: 45 }],
  }, { key: A_MINOR });

  it('a part not marked shows no layer anywhere', () => {
    const map = roll.roomMap(busy(), 0, 'tune', 2);
    for (let row = 0; row < 16; row++) expect(!!map.at(row, 72).thick).toBe(false);
  });

  it('the Tune marked: a layer only where the Chords or the Bass leave a channel free, as the planner places it', () => {
    const s = marked(busy(), 'tune');
    for (const length of [1, 4]) {
      const map = roll.roomMap(s, 0, 'tune', length);
      for (let row = 0; row < 16; row++) {
        for (const note of [60, 72, 79]) {
          expect(map.at(row, note).thick, `row ${row} note ${note} length ${length}`).toBe(thickByPlanner(s, 'tune', row, note, length));
          expect(map.at(row, note).state).toBe('room');
        }
      }
    }
    const map = roll.roomMap(s, 0, 'tune', 2);
    expect(map.at(0, 72).thick).toBe(false);
    // Row 8 is still in the chord's fading tail: taken. By row 14 both have finished.
    expect(map.at(8, 72).thick).toBe(false);
    expect(map.at(14, 72).thick).toBe(true);
  });

  it('the Chords and the Bass marked: the same, with the room or trick of the Chords kept', () => {
    for (const part of ['chords', 'bass']) {
      const s = marked(busy(), part);
      const map = roll.roomMap(s, 0, part, 2);
      for (let row = 0; row < 16; row++) {
        for (const note of [57, 62, 67]) expect(map.at(row, note).thick, `${part} row ${row} note ${note}`).toBe(thickByPlanner(s, part, row, note, 2));
      }
      expect(map.at(14, 62).thick).toBe(true);
    }
    const chords = roll.roomMap(marked(busy(), 'chords'), 0, 'chords', 2);
    expect(chords.at(14, 62).state).toBe('room');
  });
});

describe('how a selected note fits (board desktop-27, How it fits)', () => {
  it('names the drum hits it takes turns with and the notes left to the Tune or the Bass', () => {
    const s = songWith({
      chords: [{ row: 0, length: 8, note: 57 }, { row: 0, length: 8, note: 60 }, { row: 0, length: 8, note: 64 }],
      bass: [{ row: 0, length: 16, note: 45 }],
      drums: [{ row: 2, drum: 'kick' }, { row: 6, drum: 'snare' }],
    }, { key: A_MINOR });
    const fit = roll.howItFits(s, 0, 'chords', 1);
    expect(fit.turns).toBe(2);
    expect(fit.shared).toEqual([57]);
  });
  it('a Tune note has its own voice and nothing to say', () => {
    const s = songWith({ tune: [{ row: 0, length: 4, note: 72 }] });
    expect(roll.howItFits(s, 0, 'tune', 0)).toEqual({ turns: 0, shared: [] });
  });
});

describe('the roll\'s room map kept between draws, probed from the one block (speed review, finding 1)', () => {
  const band = () => songWith({
    tune: [{ row: 0, length: 4, note: 76 }, { row: 8, length: 4, note: 74 }],
    bass: [{ row: 0, length: 16, note: 45 }],
    chords: [{ row: 0, length: 4, note: 60 }],
    drums: [{ row: 4, drum: 'kick' }, { row: 12, drum: 'snare' }],
  }, { key: A_MINOR });
  function counted(fn) {
    const real = App.allocator.plan;
    let runs = 0;
    App.allocator.plan = (input) => { runs++; return real(input); };
    try { fn(); } finally { App.allocator.plan = real; }
    return runs;
  }
  const NOTES = [57, 59, 60, 64, 69, 74, 76];
  const every = (s, length, options) => {
    const map = roll.roomMap(s, 0, 'chords', length, options);
    const out = {};
    for (let row = 0; row < 16; row++) for (const note of NOTES) out[row + ':' + note] = map.at(row, note);
    return JSON.parse(JSON.stringify(out));
  };
  // The planner's own answers, worked out here from a whole copy of the
  // song (the note left out first, where one is): the state only.
  const fresh = (s, length, options) => {
    const copy = JSON.parse(JSON.stringify(s));
    const leave = options && options.leave;
    if (leave) copy.patterns[0].parts[leave.part].splice(leave.index, 1);
    const out = {};
    for (let row = 0; row < 16; row++) {
      for (const note of NOTES) {
        const p = heardByPlanner(copy, row, note, length);
        out[row + ':' + note] = p.heard === 0 && !p.shared ? 'none' : (p.shared || p.turns ? 'trick' : 'room');
      }
    }
    return out;
  };
  const states = (answers) => { const out = {}; Object.keys(answers).forEach((k) => { out[k] = answers[k].state; }); return out; };

  it('a second draw of an unchanged block asks the planner nothing, and gives the same answers', () => {
    const s = band();
    const first = every(s, 2);
    let second;
    expect(counted(() => { second = every(s, 2); })).toBe(0);
    expect(second).toEqual(first);
  });

  it('another note length, a note left out, or a change to the block is worked out again, and equals the planner\'s answer', () => {
    const s = band();
    every(s, 2);
    expect(counted(() => every(s, 3))).toBeGreaterThan(0);
    expect(states(every(s, 3))).toEqual(fresh(s, 3));
    const leave = { leave: { part: 'chords', index: 0 } };
    expect(counted(() => every(s, 2, leave))).toBeGreaterThan(0);
    expect(states(every(s, 2, leave))).toEqual(fresh(s, 2, leave));
    s.patterns[0].parts.drums.push({ row: 6, drum: 'snare' });
    expect(counted(() => every(s, 2))).toBeGreaterThan(0);
    expect(states(every(s, 2))).toEqual(fresh(s, 2));
  });

  it('another block\'s parts are never read, and the song asked about is left exactly as it was', () => {
    const s = band();
    for (let i = 0; i < 2; i++) s.patterns.push(JSON.parse(JSON.stringify(s.patterns[0])));
    s.positions = [0, 1, 2];
    const leave = { leave: { part: 'chords', index: 0 } };
    const want = fresh(s, 2, leave);
    const before = JSON.stringify(s);
    for (let i = 1; i < 3; i++) {
      Object.defineProperty(s.patterns[i], 'parts', { get() { throw new Error('block ' + i + ' read'); }, enumerable: true, configurable: true });
    }
    expect(states(every(s, 2, leave))).toEqual(want);
    roll.suggestions(s, 0, 'chords', 3, 60, 4, leave);
    for (let i = 1; i < 3; i++) delete s.patterns[i].parts;
    const after = JSON.parse(JSON.stringify(s));
    const was = JSON.parse(before);
    for (let i = 1; i < 3; i++) delete was.patterns[i].parts;
    expect(after).toEqual(was);
  });
});
