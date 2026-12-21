// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-026. Every display edits every song: D0k's rulings of 17
// December 2026 on build job 3 (docs/design/every-view.md section 9). An
// edit changes only what it names; nothing is ever refused, taken off or
// lost. 1: adding any cell field to a part note never changes anything else
// about it: the note keeps its part's sound (a palette tone, its own move
// and every movement too) and gains only the field added; the planner plays
// both. For every cell field, on a note of each part, every frame on its
// channel is as the same field added to the equivalent cell over the same
// sound (core.soundUnder: the note's sound as an instrument), and without
// the field the note plays as it always did. 3: a paste from a block of
// cells into a block of parts brings everything, and pasted back gives the
// cells identical.
'use strict';
const heldSong = (s) => require('../../helpers/song-held.js').held(global.App.core, s);
const { describe, it, expect } = require('../../helpers/harness.js');
const G = require('../../helpers/plan-guard.js');

const App = G.app();
const core = App.core;
const P = core.partCells;

const ROWS = 16;
const line = (o) => Object.assign({ tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 }, o);
function base() {
  const s = core.createSong({ rows: ROWS });
  s.speed = 3;
  s.samples.push({ name: 'hiss', loop: 1, frames: [line({ noise: true, noiseOffset: 2 }), line({ volume: 13, pitch: 3, volumeSlide: -1 }), line({ tone: false, noise: true, volume: 12, pitch: -2, noiseOffset: 1 })] });
  s.samples.push({ name: 'buzz', loop: 0, frames: [line({ tone: false, env: true })], envelope: { shape: 10, followsNote: true } });
  s.ornaments.push({ name: '', loop: 0, steps: [0, 4, 7] });
  s.ornaments.push({ name: '', loop: 1, steps: [0, 12, -12, 0] });
  s.moves = [{ name: 'wobble', steps: [0, 3, 6, 3, 0, -3], loop: 0 }];
  require('../../helpers/song-held.js').held(global.App.core, s);
  return s;
}
// The channel's registers as heard, frame by frame.
function heard(frames, c) {
  return frames.slice(0, ROWS * 3).map((r) => {
    const v = r[8 + c] & 0x1f;
    if (!v) return 'silent';
    const toneOff = (r[7] >> c) & 1;
    const noiseOff = (r[7] >> (c + 3)) & 1;
    return [v, r[2 * c] | (r[2 * c + 1] << 8), toneOff, noiseOff, noiseOff ? '-' : r[6], v & 0x10 ? [r[11] | (r[12] << 8), r[13]] : '-'].join(' ');
  });
}
const clone = (x) => JSON.parse(JSON.stringify(x));

// One note on each part, on step 2 (the counter line where the way puts it in the gaps).
const PARTS = {
  tune: { parts: { tune: [{ row: 2, length: 6, note: 60 }] } },
  bass: { parts: { bass: [{ row: 2, length: 6, note: 36 }] } },
  chords: { parts: { chords: [{ row: 2, length: 6, note: 60 }, { row: 2, length: 6, note: 64 }, { row: 2, length: 6, note: 67 }] } },
  counter: { parts: { counter: [{ row: 2, length: 6, note: 67 }] }, planner: { partWays: { tune: { counterInGaps: true } } } },
  // The Tune with its own sound, its own move and a movement, kept beside its cells.
  'tune with its own sound, move and movement': {
    parts: { tune: [{ row: 2, length: 6, note: 62, sound: 'own', move: { note: { frames: 2, depth: 8 } }, moves: { vibrato: true } }] },
    palette: (s) => ({ name: '', sounds: [{ id: 'own', name: 'own', kind: 'tone', sound: core.partSoundOf(s, 'bass').sound }] })
  }
};
function songOf(name) {
  const s = base();
  const d = PARTS[name];
  s.patterns[0].parts = clone(d.parts);
  if (d.planner) s.planner = clone(d.planner);
  if (d.palette) s.palette = d.palette(s);
  return s;
}
const partOf = (name) => Object.keys(PARTS[name].parts)[0];

// Every field a cell holds, as a part note's cells (the volume on its own step is the note's loudness).
const FIELDS = {
  'an instrument': [{ at: 0, sample: 1 }],
  'an instrument from a later step': [{ at: 3, sample: 2 }],
  'an ornament': [{ at: 0, ornament: 1 }],
  'an ornament from a later step': [{ at: 2, ornament: 2 }],
  'a volume from a later step': [{ at: 2, volume: 9 }],
  'a buzz shape and period': [{ at: 0, envelope: { shape: 12, period: 300 } }],
  'the buzz off from a later step': [{ at: 2, envelope: 'off' }],
  'noise': [{ at: 0, noise: 7 }],
  'noise from a later step': [{ at: 3, noise: 20 }],
  'a tone slide': [{ at: 0, effects: [{ type: 'slide', delay: 1, step: 7 }] }],
  'a portamento': [{ at: 0, effects: [{ type: 'portamento', delay: 1, step: 40 }] }],
  'a sample position': [{ at: 0, effects: [{ type: 'samplePosition', line: 2 }] }],
  'an ornament position': [{ at: 0, ornament: 1, effects: [{ type: 'ornamentPosition', step: 1 }] }],
  'on and off': [{ at: 0, effects: [{ type: 'onOff', on: 2, off: 1 }] }],
  'a buzz slide': [{ at: 0, effects: [{ type: 'envelopeSlide', delay: 1, step: 3 }] }],
  'a vibrato': [{ at: 0, effects: [{ type: 'vibrato', frames: 1, depth: 40 }] }],
  'a buzz vibrato': [{ at: 0, effects: [{ type: 'buzzVibrato', frames: 1, depth: 30 }] }],
  'a move from the Moves list': [{ at: 0, effects: [{ type: 'move', frames: 2, move: 1 }] }],
  'a buzz move': [{ at: 0, effects: [{ type: 'buzzMove', frames: 1, move: 1 }] }],
  'two effects at once': [{ at: 0, effects: [{ type: 'slide', delay: 2, step: -5 }, { type: 'vibrato', frames: 1, depth: 20 }] }],
  'an effect from a later step': [{ at: 3, effects: [{ type: 'slide', delay: 1, step: -9 }] }],
  'the keep-slide mark': [{ at: 0, keepSlide: true }],
  'the placement mark': [{ at: 0, placedAt: 3 }]
};

const COUNTER_LEFT_OUT = ['an instrument', 'an instrument from a later step', 'on and off'];
// The channel the planner plays the part's first note on, at its first frame.
function channelOf(s, part) {
  const plan = App.allocator.plan(core.blockPlan(s, 0, core.songPace(s)));
  const f = core.rowStarts(s, 0, core.songPace(s))[2];
  return plan.sources[f].indexOf(part + ':0');
}
// The same note as one cell on channel c over its own sound as an instrument (core.soundUnder), with `cells` added.
function cellsTwin(s, part, c, cells) {
  const under = core.soundUnder(s, 0, part, 0);
  const t = base();
  t.samples.push(under.sample);
  const notes = s.patterns[0].parts[part].filter((n) => n.row === 2);
  const ch = App.core.positionCells(t.patterns[0])[c];
  ch[2] = { note: Math.min(...notes.map((n) => n.note)), sample: t.samples.length - 1, volume: 15, ornament: 0 };
  (cells || []).forEach((x) => {
    const f = Object.assign({}, x);
    delete f.at;
    ch[2 + x.at] = Object.assign(ch[2 + x.at] || {}, f);
  });
  // A note naming an instrument on its own step plays it as a cell does: to
  // its end; a chord's notes in turn, as an ornament of them (its sound's
  // chord pattern's speed).
  if (cells && cells[0] && cells[0].at === 0 && cells[0].sample !== undefined) {
    ch[2 + notes[0].length] = { note: 'off' };
    if (part === 'chords') {
      const turn = (core.partSoundOf(s, 'chords').sound.arp || {}).speed || 1;
      const low = ch[2].note;
      const steps = [];
      notes.map((n) => n.note - low).sort((a, b) => a - b).forEach((x) => { for (let k = 0; k < turn; k++) steps.push(x); });
      t.ornaments.push({ name: '', loop: 0, steps });
      ch[2].ornament = t.ornaments.length - 1;
    }
  }
  require('../../helpers/song-held.js').held(global.App.core, t);
  return t;
}

describe('ruling 1: a part note taking a cell field keeps everything else and gains only that field', () => {
  for (const name of Object.keys(PARTS)) {
    const part = partOf(name);
    it(name + ': without a field it plays as it always did, the same as its own sound as an instrument in a cell', () => {
      const s = songOf(name);
      expect(core.validateSong(heldSong(s)).errors).toEqual([]);
      const c = channelOf(s, part);
      expect(c >= 0).toBe(true);
      const a = heard(core.sequenceSong(heldSong(s)).frames, c);
      expect(a.some((x) => x !== 'silent')).toBe(true);
      expect(a).toEqual(heard(core.sequenceSong(cellsTwin(s, part, c, [])).frames, c));
    });
    it(name + ': each cell field added plays exactly as the same field added to that cell', () => {
      const s0 = songOf(name);
      const c = channelOf(s0, part);
      const wrong = [];
      for (const [field, cells] of Object.entries(FIELDS)) {
        const s = clone(s0);
        s.patterns[0].parts[part][0].cells = clone(cells);
        expect(core.validateSong(heldSong(s)).errors, field).toEqual([]);
        const twin = cellsTwin(s0, part, c, cells);
        const a = heard(core.sequenceSong(heldSong(s)).frames, c);
        const b = heard(core.sequenceSong(heldSong(twin)).frames, c);
        if (JSON.stringify(a) !== JSON.stringify(b)) wrong.push(field + ' @' + a.findIndex((x, i) => x !== b[i]) + ' ' + a[a.findIndex((x, i) => x !== b[i])] + ' / ' + b[a.findIndex((x, i) => x !== b[i])]);
      }
      expect(wrong).toEqual([]);
    });
  }
  it('a counter note holding cells is never left out: it plays as written, not tone only (ruling of 16 December 2026)', () => {
    for (const field of COUNTER_LEFT_OUT) {
      const s = songOf('counter');
      s.patterns[0].parts.counter[0].cells = clone(FIELDS[field]);
      const plan = App.allocator.plan(core.blockPlan(s, 0, core.songPace(s)));
      expect(plan.report.decisions.some((d) => d.part === 'counter' && d.what === 'left-out'), field).toBe(false);
      expect(plan.report.decisions.some((d) => d.part === 'counter' && d.what === 'placed'), field).toBe(true);
    }
  });
  it('every edit of the table that adds a cell field keeps the note\'s sound, fields, move and movements, and takes nothing off', () => {
    const edits = [
      { kind: 'sound', sample: 1 }, { kind: 'volume', volume: 8 }, { kind: 'effect', effects: [{ type: 'vibrato', frames: 1, depth: 9 }, { type: 'slide', delay: 1, step: 2 }] },
      { kind: 'noise', noise: 3 }, { kind: 'envelope', envelope: { shape: 8, period: 99 } }, { kind: 'ornament', ornament: 1 }
    ];
    const own = { sound: 'own', move: { note: { frames: 2, depth: 8 } }, moves: { vibrato: true, echo: true }, toneSlide: { delay: 1, step: 2 }, baseNoise: 4 };
    for (const part of ['tune', 'bass']) {
      for (const row of [2, 4]) {
        for (const e of edits) {
          const s = songOf('tune with its own sound, move and movement');
          s.patterns[0].parts = { [part]: [Object.assign({ row: 2, length: 6, note: part === 'bass' ? 36 : 62 }, clone(own))] };
          const c = channelOf(s, part);
          const before = clone(s.patterns[0].parts[part][0]);
          const r = P.edit(s, 0, { channel: c, row }, e);
          expect(core.validateSong(heldSong(s)).errors).toEqual([]);
          expect(r.dropped, part + ' ' + e.kind).toBe(undefined);
          const after = s.patterns[0].parts[part][0];
          // Everything it held is still there; only the field named changed.
          for (const k of Object.keys(before)) {
            if (k === 'cells' || (k === 'loudness' && e.kind === 'volume') || (k === 'baseNoise' && e.kind === 'noise' && row === 2)) continue;
            if (k === 'toneSlide' && e.kind === 'effect') continue;
            expect(after[k], part + ' ' + row + ' ' + e.kind + ' ' + k).toEqual(before[k]);
          }
        }
      }
    }
  });
});

describe('ruling 3: paste between a block of cells and a block of parts brings everything', () => {
  const sel = (r0, r1, c0, c1) => ({ rows: [r0, r1], channels: [c0, c1] });
  function cellsSong() {
    const s = base();
    const ch = App.core.positionCells(s.patterns[0]);
    ch[0][0] = { note: 72, sample: 1, volume: 12, ornament: 1, effects: [{ type: 'vibrato', frames: 1, depth: 20 }] };
    ch[0][2] = { volume: 9, effects: [{ type: 'slide', delay: 1, step: 3 }] };
    ch[0][4] = { note: 74 };
    ch[0][6] = { note: 'off' };
    ch[0][8] = { note: 76, sample: 2, envelope: { shape: 10, period: 200 }, noise: 5 };
    ch[0][10] = { ornament: 2 };
    ch[0][12] = { note: 'off' };
    return s;
  }
  function partsSong() {
    const s = base();
    s.patterns.push(clone(s.patterns[0]));
    s.patterns[1].parts = { bass: [{ row: 0, length: 16, note: 36 }] };
    s.positions = [0, 1];
    return s;
  }
  it('cells into parts: pitch, step, length, the instrument and every effect and field, playing as the cells did', () => {
    const from = cellsSong();
    const clip = P.copy(from, 0, sel(0, 15, 0, 0));
    const s = partsSong();
    P.paste(s, 1, { channel: 0, row: 0 }, clip);
    expect(core.validateSong(heldSong(s)).errors).toEqual([]);
    const tuneNotes = s.patterns[1].parts.tune;
    expect(tuneNotes.map((n) => [n.row, n.length, n.note])).toEqual([[0, 4, 72], [4, 2, 74], [8, 4, 76]]);
    expect(tuneNotes[0].loudness).toBe(12);
    expect(tuneNotes[0].cells).toEqual([{ at: 0, sample: 1, ornament: 1, effects: [{ type: 'vibrato', frames: 1, depth: 20 }] }, { at: 2, volume: 9, effects: [{ type: 'slide', delay: 1, step: 3 }] }]);
    // The second note plays what the column carried to it: the instrument, the volume, the ornament.
    expect(tuneNotes[1].cells).toEqual([{ at: 0, sample: 1, ornament: 1 }]);
    expect(tuneNotes[1].loudness).toBe(9);
    expect(tuneNotes[2].cells).toEqual([{ at: 0, sample: 2, ornament: 1, envelope: { shape: 10, period: 200 }, noise: 5 }, { at: 2, ornament: 2 }]);
    // Heard the same on the Tune's channel as the cells played on theirs.
    const c = s.patterns[1].parts.tune ? App.allocator.plan(core.blockPlan(s, 1, core.songPace(s))).sources[0].indexOf('tune:0') : -1;
    expect(c >= 0).toBe(true);
    const only = clone(s);
    only.patterns[1].parts = { tune: s.patterns[1].parts.tune };
    only.positions = [1];
    const twin = cellsSong();
    twin.patterns[0].channels = App.core.songChips.cellsFrom([twin.patterns[0].channels['1A'], [], []].map((l) => Array.from({ length: ROWS }, (_, i) => l[i] || null)));
    if (c !== 0) { twin.patterns[0].channels[App.core.songChips.addressOf(c)] = twin.patterns[0].channels['1A']; twin.patterns[0].channels['1A'] = Array.from({ length: ROWS }, () => null); }
    expect(heard(core.sequenceSong(heldSong(only)).frames, c)).toEqual(heard(core.sequenceSong(heldSong(twin)).frames, c));
  });
  it('and pasted back the other way gives the original cells identical', () => {
    const from = cellsSong();
    const s = partsSong();
    P.paste(s, 1, { channel: 0, row: 0 }, P.copy(from, 0, sel(0, 15, 0, 0)));
    const back = P.copy(s, 1, sel(0, 15, 0, 0));
    const t = cellsSong();
    t.patterns[0].channels['1A'] = Array.from({ length: ROWS }, () => null);
    // (A song with no notes left is a song of cells by its kind.)
    t.kind = 'cells';
    P.paste(t, 0, { channel: 0, row: 0 }, back);
    expect(t.patterns[0].channels['1A']).toEqual(from.patterns[0].channels['1A'].map((x) => x || null));
  });
});
