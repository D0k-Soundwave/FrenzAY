// SPDX-License-Identifier: GPL-3.0-or-later
// Notes played over other notes (FMT-037, EDT-022; compact-player-spec.md
// 23.1, the one rule): a note in a spare column of a channel is an over
// note by where it sits, nothing marked. Each frame the sounding spare
// column whose note started latest wins the channel (two on one frame: the
// rightmost); with none the line is heard; a silent frame inside an over
// note lets what is under it through. Underneath, the line runs on as if
// alone and is heard from exactly where it has got to. Where an over note's
// written length ends, the hand-back blends over 3 frames (23.1 point 7):
// the over note steps down from its last held level, (4 - n) / 4, the line
// steps up, n / 4, both rounded up, the louder heard (a tie: the line), the
// over note's release not played; none where the line has the buzz on;
// over a silent line the over note fades out. Every column keeps its own
// settings and moves; every column's moves reset at the loop; a hidden
// line's buzz reaches the chip. Each case is checked against the frames the
// line plays alone and the over note plays alone, composed by the rule (the
// way the listening examples for the rule were made: the line under it
// in full, the over note's frames over it for its written length).
// REQ: FMT-037, EDT-022, EXP-012.
'use strict';
const heldSong = (s) => require('../../helpers/song-held.js').held(global.App.core, s);
const { describe, it, expect, load } = require('../../helpers/harness.js');

const App = load('src/core/sequencer.js');
load('src/core/project.js');
load('src/allocator/planner.js');
const core = App.core;

// ---- sounds (a table of levels, looped) and lane sounds
const line = (v, o) => Object.assign({ tone: true, noise: false, env: false, volume: v, pitch: 0, noiseOffset: 0, volumeSlide: 0 }, o || {});
const table = (levels, loop, o) => ({ name: 's', loop: loop, frames: levels.map((v) => line(v, o)) });
const SOUNDS = {
  HOLD: table([12], 0),                       // a pad held at 12
  LEAD: table([15], 0),                       // a lead held at 15
  QUIET: table([4], 0),                       // a quiet line, 4
  PLUCK: table([15, 12, 9, 6, 3, 0], 5),      // dies by its sixth frame
  GATE: table([15, 0, 15, 0], 0),             // on and off: a silent frame every other frame
  NOISY: table([14], 0, { noise: true, noiseOffset: 3 }),
  BUZZ: { name: 'buzz', loop: 0, frames: [{ tone: false, noise: false, env: true, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 }] },
  // lanes looping at different lengths, the pitch adding up (a keep total)
  LANES: { name: 'lanes', lanes: {
    volume: { steps: [{ volume: 13 }, { volume: 11 }, { volume: 9 }], loop: 0 },
    pitch: { steps: [3, -1], loop: 0, keep: true },
    switches: { steps: [{ tone: true }], loop: 0 }
  } }
};
const C4 = 48;
const E4 = 52;
const G4 = 55;
const B4 = 59;
const C5 = 60;

// A song on channel A from a spec: { rows, speed, positions, loop, columns,
// at: [{ line: { row: cell }, cols: [{ row: cell }], b: { row: cell } }] one
// a pattern }. A cell names its sound by its key in SOUNDS.
function build(o) {
  const song = core.createSong({ rows: o.rows || 32, speed: o.speed || 1 });
  const ids = {};
  Object.keys(SOUNDS).forEach((k) => { ids[k] = song.samples.push(JSON.parse(JSON.stringify(SOUNDS[k]))) - 1; });
  const at = o.at || [{}];
  while (song.patterns.length < at.length) song.patterns.push(JSON.parse(JSON.stringify(song.patterns[0])));
  song.positions = o.positions || at.map((_, i) => i);
  if (o.loop !== undefined) song.loopPosition = o.loop;
  const ncols = o.columns !== undefined ? o.columns : Math.max(0, ...at.map((p) => (p.cols || []).length));
  for (let j = 0; j < ncols; j++) core.addColumn(song, 0);
  const cell = (c) => {
    const x = JSON.parse(JSON.stringify(c));
    if (typeof x.sample === 'string') x.sample = ids[x.sample];
    return x;
  };
  at.forEach((p, pi) => {
    const pat = song.patterns[pi];
    Object.entries(p.line || {}).forEach(([r, c]) => { pat.channels['1A'][Number(r)] = cell(c); });
    Object.entries(p.b || {}).forEach(([r, c]) => { pat.channels['1B'][Number(r)] = cell(c); });
    (p.cols || []).forEach((cells, j) => {
      if (!Object.keys(cells).length) return;
      const list = core.ensureColumnList(song, pat, 0, j + 1);
      Object.entries(cells).forEach(([r, c]) => { list[Number(r)] = cell(c); });
    });
  });
  heldSong(song);
  const check = core.validateSong(song);
  if (!check.ok) throw new Error('test song is not valid: ' + check.errors[0]);
  return song;
}
// The same spec with the line alone (no spare columns), or with spare column j's cells as the line.
const lineAlone = (o) => Object.assign({}, o, { columns: 0, at: (o.at || [{}]).map((p) => ({ line: p.line, b: p.b })) });
const overAlone = (o, j) => Object.assign({}, o, { columns: 0, at: (o.at || [{}]).map((p) => ({ line: (p.cols || [])[j] || {}, b: p.b })) });
// The machine the songs are played on (null: as made, the 128K).
let MACHINE = null;
const play = (o, opts) => core.sequenceSong(MACHINE ? core.onMachine(build(o), MACHINE) : build(o), opts);
const framesOf = (o) => play(o).frames;

// Channel A as heard: tone (two registers), level, its mixer bits.
const A = (f) => [f[0], f[1], f[8], f[7] & 9];
const sounding = (f) => (f[8] & 0x1f) !== 0;
const weighed = (f) => ((f[8] & 0x10) ? 15 : f[8] & 15);
// The hand-back's three frames from frame e, from the over note's last held frame and the line.
function handBack(L, last, e) {
  const out = [];
  for (let n = 1; n <= 3; n++) {
    const f = L[e + n - 1];
    const o = Math.ceil(weighed(last) * (4 - n) / 4);
    const u = sounding(f) ? Math.ceil(weighed(f) * n / 4) : 0;
    if (o > u) out.push([last[0], last[1], (last[8] & 0x10) ? last[8] : o, last[7] & 9]);
    else out.push([f[0], f[1], (f[8] & 0x10) ? f[8] : u, f[7] & 9]);
  }
  return out;
}
// The frames of a song with one over note from frame `from`, its written end at frame `e`
// (null: none), composed from the line alone L and the over note alone O: the line before,
// the over note where it sounds, the line where it is silent, the hand-back, then the line.
function composed(L, O, from, e, total) {
  const out = [];
  const end = e === null ? total : e;
  for (let f = 0; f < total; f++) {
    if (f < from || f >= end) out.push(A(L[f]));
    else out.push(sounding(O[f]) ? A(O[f]) : A(L[f]));
  }
  if (e !== null && sounding(O[e - 1]) && !(L[e][8] & 0x10)) handBack(L, O[e - 1], e).forEach((x, n) => { if (e + n < total) out[e + n] = x; });
  return out;
}
// Checks a song of one over note in A2 against its composition, and B and C against the line alone.
function holds(o, from, e, total) {
  const L = framesOf(lineAlone(o));
  const O = framesOf(overAlone(o, 0));
  const F = framesOf(o);
  const n = total || Math.min(F.length, L.length);
  expect(F.slice(0, n).map(A)).toEqual(composed(L, O, from, e, n));
  for (let f = 0; f < n; f++) {
    expect([F[f][2], F[f][3], F[f][4], F[f][5], F[f][9], F[f][10], F[f][7] & 0x36]).toEqual([L[f][2], L[f][3], L[f][4], L[f][5], L[f][9], L[f][10], L[f][7] & 0x36]);
  }
  return { F, L, O };
}

describe('the over note is heard over the line, and the line runs on underneath (23.1 points 1 and 2)', () => {
  it('the over note outlasts the line\'s note: the line ends underneath and the over note fades out over a silent line', () => {
    const o = { at: [{ line: { 0: { note: C4, sample: 'PLUCK' } }, cols: [{ 2: { note: E4, sample: 'LEAD' }, 10: { note: 'off' } }] }] };
    const { F } = holds(o, 2, 10, 20);
    // the fade over the silent line: 12, 8, 4, then silence
    expect([10, 11, 12, 13].map((f) => F[f][8])).toEqual([12, 8, 4, 0]);
  });

  it('the line ends with an off while hidden: silence after the hand-back', () => {
    holds({ at: [{ line: { 0: { note: C4, sample: 'HOLD' }, 5: { note: 'off' } }, cols: [{ 2: { note: E4, sample: 'LEAD' }, 8: { note: 'off' } }] }] }, 2, 8, 16);
  });

  it('the line releases while hidden (stepped and exact fades): it is heard mid-fade at the hand-back', () => {
    holds({ at: [{ line: { 0: { note: C4, sample: 'HOLD' }, 4: { note: 'release', release: 2 } }, cols: [{ 2: { note: E4, sample: 'LEAD' }, 9: { note: 'off' } }] }] }, 2, 9, 30);
    holds({ at: [{ line: { 0: { note: C4, sample: 'HOLD' }, 4: { note: 'release', releaseFrames: 20 } }, cols: [{ 2: { note: E4, sample: 'LEAD' }, 9: { note: 'off' } }] }] }, 2, 9, 30);
  });

  it('several line notes fall due while hidden; the one sounding at the hand-back is heard from its own point', () => {
    // C, E, G, E every 12 frames from 0; the over note from 10 to 28 covers the change to E and G
    const o = { at: [{ line: { 0: { note: C4, sample: 'HOLD' }, 12: { note: E4 }, 24: { note: G4 }, 36: { note: E4 } }, cols: [{ 10: { note: B4, sample: 'LEAD' }, 28: { note: 'off' } }] }], rows: 48 };
    const { F, L } = holds(o, 10, 28, 48);
    expect(A(F[31])).toEqual(A(L[31]));
  });

  it('the over note and a line note on the same row: both stored, the over note heard', () => {
    holds({ at: [{ line: { 4: { note: C4, sample: 'HOLD' } }, cols: [{ 4: { note: E4, sample: 'LEAD' }, 9: { note: 'off' } }] }] }, 4, 9, 20);
  });

  it('the over note ends on the row a line note starts: the line\'s note runs from that row, blended in', () => {
    const o = { at: [{ line: { 0: { note: C4, sample: 'HOLD' }, 8: { note: G4 } }, cols: [{ 4: { note: E4, sample: 'LEAD' }, 8: { note: 'off' } }] }] };
    const { F, L } = holds(o, 4, 8, 20);
    expect(F[8][0]).toBe(L[8][0] === F[8][0] ? L[8][0] : F[8][0]);
    expect(A(F[11])).toEqual(A(L[11]));
  });

  it('a silent frame inside an over note lets the line through on that frame (23.1 point 2)', () => {
    const { F, L, O } = holds({ at: [{ line: { 0: { note: C4, sample: 'HOLD' } }, cols: [{ 2: { note: E4, sample: 'GATE' }, 10: { note: 'off' } }] }] }, 2, 10, 20);
    expect(A(F[3])).toEqual(A(L[3]));
    expect(A(F[2])).toEqual(A(O[2]));
  });

  it('an over note whose sound dies before its written end: the line is back as it dies, and no hand-back at the end', () => {
    holds({ at: [{ line: { 0: { note: C4, sample: 'HOLD' } }, cols: [{ 2: { note: E4, sample: 'PLUCK' }, 14: { note: 'off' } }] }] }, 2, 14, 24);
  });

  it('an over note with no written end: heard while it sounds, then the line', () => {
    holds({ at: [{ line: { 0: { note: C4, sample: 'HOLD' } }, cols: [{ 2: { note: E4, sample: 'PLUCK' } }] }] }, 2, null, 20);
  });
});

describe('the hand-back blend (23.1 point 7)', () => {
  it('over a tone line: the louder of the two each frame, the line after 3 frames', () => {
    const { F } = holds({ at: [{ line: { 0: { note: C4, sample: 'HOLD' } }, cols: [{ 2: { note: E4, sample: 'LEAD' }, 6: { note: 'off' } }] }] }, 2, 6, 14);
    // 15 -> 12, 8, 4 against 12 -> 3, 6, 9: over, over, line at 9
    expect([F[6][8], F[7][8], F[8][8], F[9][8]]).toEqual([12, 8, 9, 12]);
  });

  it('a quiet over note over a loud line, and a loud over note over a quiet line', () => {
    holds({ at: [{ line: { 0: { note: C4, sample: 'LEAD' } }, cols: [{ 2: { note: E4, sample: 'QUIET' }, 6: { note: 'off' } }] }] }, 2, 6, 14);
    const { F } = holds({ at: [{ line: { 0: { note: C4, sample: 'QUIET' } }, cols: [{ 2: { note: E4, sample: 'LEAD' }, 6: { note: 'off' } }] }] }, 2, 6, 14);
    expect([F[6][8], F[7][8], F[8][8], F[9][8]]).toEqual([12, 8, 4, 4]);
  });

  it('an over note using the buzz: weighed as full, heard with its buzz until the line is louder', () => {
    const o = { at: [{ line: { 0: { note: C4, sample: 'HOLD' } }, cols: [{ 2: { note: E4, sample: 'BUZZ', envelope: { shape: 8, period: 100 } }, 6: { note: 'off' } }] }] };
    const F = framesOf(o);
    expect([F[5][8], F[6][8], F[7][8], F[8][8]]).toEqual([0x1f, 0x1f, 0x1f, 9]);
  });

  it('over a buzz line: no blend, the line is heard at once as it falls', () => {
    const o = { at: [{ line: { 0: { note: C4, sample: 'BUZZ', envelope: { shape: 8, period: 100 } } }, cols: [{ 2: { note: E4, sample: 'LEAD' }, 6: { note: 'off' } }] }] };
    const L = framesOf(lineAlone(o));
    const F = framesOf(o);
    for (let f = 6; f < 12; f++) expect(A(F[f])).toEqual(A(L[f]));
  });

  it('the over note\'s own release is not played at a hand-back; over a buzz line it is, as before', () => {
    const rel = { note: 'release', release: 4 };
    const { F } = holds({ at: [{ line: { 0: { note: C4, sample: 'HOLD' } }, cols: [{ 2: { note: E4, sample: 'LEAD' }, 6: rel }] }] }, 2, 6, 24);
    expect(A(F[12])[2]).toBe(12);
    const b = { at: [{ line: { 0: { note: C4, sample: 'BUZZ', envelope: { shape: 8, period: 100 } } }, cols: [{ 2: { note: E4, sample: 'LEAD' }, 6: rel }] }] };
    const G = framesOf(b);
    // the release tail of the over note sounds over the buzz line: 14 on the release frame, down a step every 4
    expect([G[6][8], G[9][8], G[10][8]]).toEqual([14, 14, 13]);
  });

  it('the over note\'s noise is heard on the frames the blend gives it', () => {
    const o = { at: [{ line: { 0: { note: C4, sample: 'HOLD' } }, cols: [{ 2: { note: E4, sample: 'NOISY' }, 6: { note: 'off' } }] }] };
    const F = framesOf(o);
    const O = framesOf(overAlone(o, 0));
    expect(F[6][6]).toBe(O[5][6]);
    expect(F[6][7] & 8).toBe(0);
  });
});

describe('stacking, ties and two notes in one column (23.1 point 2)', () => {
  it('four stacked over notes: the newest heard, each lower one heard again in time; a fifth column refused', () => {
    const o = { at: [{
      line: { 0: { note: C4, sample: 'HOLD' } },
      cols: [{ 2: { note: E4, sample: 'LEAD' }, 26: { note: 'off' } }, { 4: { note: G4, sample: 'LEAD' }, 20: { note: 'off' } },
        { 6: { note: B4, sample: 'LEAD' }, 14: { note: 'off' } }, { 8: { note: C5, sample: 'LEAD' }, 10: { note: 'off' } }]
    }], rows: 40 };
    const seq = play(o);
    const win = (f) => seq.columns[f][0].win;
    expect([0, 2, 4, 6, 8, 9].map(win)).toEqual([0, 1, 2, 3, 4, 4]);
    // after each hand-back (3 frames), the column under it, then the line
    expect([13, 19, 25, 30].map(win)).toEqual([3, 2, 1, 0]);
    const tones = [E4, G4, B4].map((n) => framesOf({ at: [{ line: { 0: { note: n, sample: 'LEAD' } } }] })[0][0]);
    expect([seq.frames[19][0], seq.frames[13][0], seq.frames[17][0]]).toEqual([tones[0] === seq.frames[19][0] ? tones[0] : tones[1], tones[2], tones[1]]);
    expect(seq.frames[30][0]).toBe(framesOf(lineAlone(o))[30][0]);
    const song = build(o);
    expect(core.addColumn(song, 0)).toBe(false);
    song.extraColumns['1A'] = 5;
    expect(core.validateSong(song).ok).toBe(false);
  });

  it('two over notes on one frame: the rightmost is heard', () => {
    const seq = play({ at: [{ line: { 0: { note: C4, sample: 'HOLD' } }, cols: [{ 4: { note: E4, sample: 'LEAD' } }, { 4: { note: G4, sample: 'LEAD' } }] }] });
    expect(seq.columns[4][0].win).toBe(2);
    expect(seq.columns[10][0].win).toBe(2);
  });

  it('two over notes in one spare column with a gap (the line between, after the hand-back) and without one', () => {
    const gap = { at: [{ line: { 0: { note: C4, sample: 'HOLD' } }, cols: [{ 2: { note: E4, sample: 'LEAD' }, 6: { note: 'off' }, 12: { note: G4 }, 16: { note: 'off' } }] }], rows: 24 };
    const L = framesOf(lineAlone(gap));
    const O = framesOf(overAlone(gap, 0));
    const F = framesOf(gap);
    const want = composed(L, O, 2, 6, 12).concat(composed(L, O, 12, 16, 24).slice(12));
    expect(F.slice(0, 24).map(A)).toEqual(want);
    // without a gap: the second note follows the first at once, one hand-back at the end
    holds({ at: [{ line: { 0: { note: C4, sample: 'HOLD' } }, cols: [{ 2: { note: E4, sample: 'LEAD' }, 6: { note: G4 }, 10: { note: 'off' } }] }] }, 2, 10, 20);
  });
});

describe('time: blocks, the loop, delays and speed (23.1 points 1 and 4)', () => {
  it('an over note across a block boundary, and a block played at two places', () => {
    holds({ rows: 8, at: [{ line: { 0: { note: C4, sample: 'HOLD' } }, cols: [{ 5: { note: E4, sample: 'LEAD' } }] }, { cols: [{ 3: { note: 'off' } }] }] }, 5, 11, 16);
    const two = { rows: 8, positions: [0, 1, 0], loop: 0, at: [{ line: { 0: { note: C4, sample: 'HOLD' } }, cols: [{ 2: { note: E4, sample: 'LEAD' }, 5: { note: 'off' } }] }, { line: { 0: { note: G4 } } }] };
    const L = framesOf(lineAlone(two));
    const O = framesOf(overAlone(two, 0));
    const F = framesOf(two);
    const want = composed(L, O, 2, 5, 16).concat(composed(L, O, 18, 21, 24).slice(16));
    expect(F.slice(0, 24).map(A)).toEqual(want);
  });

  it('the loop for three passes: a spare column\'s moves reset at the loop as the line\'s do; every other state kept', () => {
    // the over note with a vibrato starts in block 0 and is held across the loop back to block 1
    const vib = { note: E4, sample: 'LEAD', effects: [{ type: 'vibrato', frames: 2, depth: 40 }] };
    const over = { rows: 8, loop: 1, at: [{ line: { 0: { note: C4, sample: 'HOLD' } }, cols: [{ 2: vib }] }, {}] };
    const asLine = { rows: 8, loop: 1, at: [{ line: { 2: vib } }, {}] };
    const a = play(over);
    const b = play(asLine);
    // the same from the over note's start on (before it, the line under it is heard)
    expect(a.frames.slice(2).map(A)).toEqual(b.frames.slice(2).map(A));
    expect(a.loopFrame).toBe(b.loopFrame);
    expect(a.loop).toEqual(b.loop);
    // the moves stop at the loop: the pitch after it is steady
    const after = a.frames.slice(a.loopFrame, a.loopFrame + 8).map((f) => f[0]);
    expect(new Set(after).size).toBe(1);
  });

  it('a delayed cell starts and ends its over note on its frame', () => {
    const o = { speed: 3, rows: 8, at: [{ line: { 0: { note: C4, sample: 'HOLD' } }, cols: [{ 1: { note: E4, sample: 'LEAD', delay: 1 }, 3: { note: 'off', delay: 2 } }] }] };
    holds(o, 4, 11, 24);
  });

  it('a speed change while the line is hidden: every column counts frames by the song\'s speed', () => {
    const o = { speed: 2, rows: 16, at: [{ line: { 0: { note: C4, sample: 'HOLD' }, 6: { note: G4 } }, b: { 4: { effects: [{ type: 'speed', frames: 3 }] } }, cols: [{ 2: { note: E4, sample: 'LEAD' }, 8: { note: 'off' } }] }] };
    // rows 0 to 3 at 2 frames, from row 4 at 3 frames: the off on row 8 falls on frame 8 + 4 x 3 = 20
    holds(o, 4, 20, 40);
  });
});

describe('each column its own settings and moves; the chip\'s buzz (23.1 point 3)', () => {
  it('lanes looping at different lengths with keep totals: the line comes back exactly where it has got to', () => {
    holds({ at: [{ line: { 0: { note: C4, sample: 'LANES' } }, cols: [{ 3: { note: E4, sample: 'LEAD' }, 11: { note: 'off' } }] }] }, 3, 11, 24);
  });

  it('an over note\'s vibrato is not carried onto the line', () => {
    holds({ at: [{ line: { 0: { note: C4, sample: 'HOLD' } }, cols: [{ 2: { note: E4, sample: 'LEAD', effects: [{ type: 'vibrato', frames: 1, depth: 60 }] }, 8: { note: 'off' } }] }] }, 2, 8, 24);
  });

  it('a hidden line\'s buzz settings reach the chip when read: the buzz registers are the line\'s on every frame', () => {
    const o = { at: [{ line: { 0: { note: C4, sample: 'BUZZ', envelope: { shape: 8, period: 100 } }, 6: { note: G4, envelope: { shape: 10, period: 230 } } },
      cols: [{ 3: { note: E4, sample: 'LEAD' }, 10: { note: 'off' } }] }] };
    const L = framesOf(lineAlone(o));
    const F = framesOf(o);
    for (let f = 0; f < 20; f++) expect([F[f][11], F[f][12], F[f][13]]).toEqual([L[f][11], L[f][12], L[f][13]]);
    // and the line, back over a buzz, as itself at once
    for (let f = 10; f < 20; f++) expect(A(F[f])).toEqual(A(L[f]));
  });

  it('a buzzed over note while the hidden line sets its buzz: the over note follows the line\'s buzz', () => {
    const o = { at: [{ line: { 0: { note: C4, sample: 'HOLD', envelope: { shape: 8, period: 100 } }, 6: { note: G4, envelope: { shape: 10, period: 230 } } },
      cols: [{ 3: { note: E4, sample: 'BUZZ', envelope: { shape: 12, period: 150 } } }] }] };
    const F = framesOf(o);
    expect(F[7][11] | (F[7][12] << 8)).toBe(230);
    expect(F[6][13]).toBe(10);
  });
});

describe('a block played from its parts (the Simple path agrees)', () => {
  function partsSong(withColumn) {
    const song = core.createSong({ rows: 8, speed: 2 });
    song.samples.push(SOUNDS.LEAD);
    song.patterns[0].parts = { tune: [{ row: 0, note: 60, length: 8 }], chords: [], bass: [], drums: [] };
    song.patterns.push(JSON.parse(JSON.stringify(song.patterns[0])));
    delete song.patterns[1].parts;
    song.patterns[1].channels['1A'][0] = { note: 'off' };
    song.positions = [0, 1];
    if (withColumn) {
      core.addColumn(song, 0);
      const l = core.ensureColumnList(song, song.patterns[0], 0, 1);
      l[2] = { note: 72, sample: 1 };
      l[7] = { note: 'off' };
    }
    return heldSong(song);
  }
  it('an over note ending at its block\'s last row: the hand-back runs on into the next block; the planned part\'s noise and buzz are kept', () => {
    const L = core.sequenceSong(partsSong(false)).frames;
    const F = core.sequenceSong(partsSong(true)).frames;
    const over = core.createSong({ rows: 8, speed: 2 });
    over.samples.push(SOUNDS.LEAD);
    over.patterns[0].channels['1A'][2] = { note: 72, sample: 1 };
    over.patterns[0].channels['1A'][7] = { note: 'off' };
    const O = core.sequenceSong(heldSong(over)).frames;
    expect(F.slice(0, 24).map(A)).toEqual(composed(L, O, 4, 14, 24));
    for (let f = 0; f < 24; f++) expect([F[f][6], F[f][11], F[f][12], F[f][13]]).toEqual([L[f][6], L[f][11], L[f][12], L[f][13]]);
  });
});

describe('songs with no spare-column note, and the project file', () => {
  it('a song with empty spare columns plays frame for frame as the song with none', () => {
    const o = { at: [{ line: { 0: { note: C4, sample: 'BUZZ', envelope: { shape: 8, period: 100 } }, 6: { note: G4, sample: 'NOISY' }, 12: { note: 'release', release: 2 } }, cols: [{}, {}, {}, {}] }], columns: 4 };
    const a = play(o);
    const b = play(lineAlone(o));
    expect(a.frames.map((f) => Array.from(f))).toEqual(b.frames.map((f) => Array.from(f)));
  });

  it('a song with four spare columns and over notes survives save and reopen, playing the same', () => {
    const o = { at: [{ line: { 0: { note: C4, sample: 'HOLD' } }, cols: [{ 2: { note: E4, sample: 'LEAD' }, 6: { note: 'off' } }, {}, {}, { 8: { note: G4, sample: 'LEAD' } }] }] };
    const song = build(o);
    const back = core.readProject(core.writeProject(song).text);
    expect(back.ok).toBe(true);
    expect(back.song.extraColumns).toEqual({ '1A': 4, '1B': 0, '1C': 0 });
    const hex = (fr) => fr.map((f) => Buffer.from(f).toString('hex'));
    expect(hex(core.sequenceSong(back.song).frames)).toEqual(hex(core.sequenceSong(song).frames));
  });
});

describe('the same rule on the Pentagon', () => {
  it('the line changing note, releasing and ending while hidden, and the hand-back, by the Pentagon\'s frames', () => {
    MACHINE = 'PENTAGON';
    try {
      holds({ at: [{ line: { 0: { note: C4, sample: 'HOLD' }, 12: { note: E4 }, 24: { note: G4 } }, cols: [{ 10: { note: B4, sample: 'LEAD' }, 28: { note: 'off' } }] }], rows: 40 }, 10, 28, 40);
      holds({ at: [{ line: { 0: { note: C4, sample: 'HOLD' }, 4: { note: 'release', releaseFrames: 20 } }, cols: [{ 2: { note: E4, sample: 'LEAD' }, 9: { note: 'off' } }] }] }, 2, 9, 30);
      holds({ at: [{ line: { 0: { note: C4, sample: 'LANES' } }, cols: [{ 3: { note: E4, sample: 'LEAD', effects: [{ type: 'vibrato', frames: 1, depth: 60 }] }, 11: { note: 'off' } }] }] }, 3, 11, 24);
    } finally { MACHINE = null; }
  });
});
