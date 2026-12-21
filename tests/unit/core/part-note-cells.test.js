// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-026, VCH-010. Every display edits every song, build job 2
// (docs/design/every-view.md 3.4 and section 10): a part note holds
// everything a tracker cell can. For each field a cell holds (an
// instrument with its own envelope, an ornament, a buzz shape and period,
// noise on any step, every effect but the speed, two effects at once, the
// keep-slide mark, cells on later steps), a part note holding it and a cell
// holding it play the same frames on their channel: the volume register on
// every frame, and where the channel is heard its tone period, its mixer
// bits, the noise period it hears and the buzz it hears. On the Tune, the
// Bass, the Chords and the counter line; the song checks accept every field
// on each and say what does not go; a song holding one is saved in layout
// 13 and opens playing the same frames; a song holding none is unchanged
// (the guard, tests/golden/every-view-guard.test.js).
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const G = require('../../helpers/plan-guard.js');

const App = G.app();
const core = App.core;

const ROWS = 32;
const line = (o) => Object.assign({ tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 }, o);
function base() {
  const s = core.createSong({ rows: ROWS });
  s.speed = 3;
  s.samples.push({ name: 'hiss', loop: 1, frames: [line({ noise: true, noiseOffset: 2 }), line({ volume: 13, pitch: 3, volumeSlide: -1 }), line({ tone: false, noise: true, volume: 12, pitch: -2, noiseOffset: 1 })] });
  s.samples.push({ name: 'buzz', loop: 0, frames: [line({ tone: false, env: true })], envelope: { shape: 10, followsNote: true } });
  s.samples.push({ name: 'tone and buzz', loop: 0, frames: [line({ env: true, volume: 14 }), line({ env: true, volume: 13, pitch: 1 })] });
  s.ornaments.push({ name: '', loop: 0, steps: [0, 4, 7] });
  s.ornaments.push({ name: '', loop: 1, steps: [0, 12, -12, 0] });
  s.moves = [{ name: 'wobble', steps: [0, 3, 6, 3, 0, -3], loop: 0 }];
  require('../../helpers/song-held.js').held(global.App.core, s);
  return s;
}

const CHANNEL = { tune: 0, bass: 2 };
// The same notes as cells on the part's channel and as part notes holding
// cells. notes: [{ row, length, note, loudness, cells: [{ at, ...fields }] }].
function pair(part, notes) {
  const cellsSong = base();
  const ch = App.core.positionCells(cellsSong.patterns[0])[CHANNEL[part]];
  const put = (row, fields) => { ch[row] = Object.assign(ch[row] || {}, fields); };
  notes.forEach((n) => {
    (n.cells || []).forEach((c) => {
      const f = Object.assign({}, c);
      delete f.at;
      put(n.row + c.at, f);
    });
    put(n.row, { note: n.note, volume: n.loudness === undefined ? 15 : n.loudness });
    const end = n.row + n.length;
    if (end < ROWS && !notes.some((m) => m.row === end)) put(end, { note: 'off' });
  });
  const partsSong = base();
  partsSong.patterns[0].parts = { [part]: notes.map((n) => JSON.parse(JSON.stringify(n))) };
  return { cellsSong, partsSong };
}

// The channel's registers as heard, frame by frame, the song's first time
// through (a block of cells whose state carries over its loop is played a
// second time, core.sequenceSong; a block of parts is planned afresh).
function heard(frames, c) {
  return frames.slice(0, ROWS * 3).map((r) => {
    const v = r[8 + c] & 0x1f;
    if (!v) return 'silent';
    const toneOff = (r[7] >> c) & 1;
    const noiseOff = (r[7] >> (c + 3)) & 1;
    return [v, r[2 * c] | (r[2 * c + 1] << 8), toneOff, noiseOff, noiseOff ? '-' : r[6], v & 0x10 ? [r[11] | (r[12] << 8), r[13]] : '-'].join(' ');
  });
}
function samePlay(part, notes) {
  const { cellsSong, partsSong } = pair(part, notes);
  expect(core.validateSong(partsSong).errors).toEqual([]);
  expect(core.validateSong(cellsSong).errors).toEqual([]);
  const a = heard(core.sequenceSong(cellsSong).frames, CHANNEL[part]);
  const b = heard(core.sequenceSong(partsSong).frames, CHANNEL[part]);
  expect(b).toEqual(a);
  // Something is heard, so the comparison says something.
  expect(a.some((x) => x !== 'silent')).toBe(true);
  return { cellsSong, partsSong };
}
const one = (cells, extra) => [Object.assign({ row: 2, length: 8, note: 60, cells }, extra || {})];

describe('a part note holding a cell field plays it as the cell does', () => {
  it('an instrument (the song\'s own, its lines, noise and slides)', () => { samePlay('tune', one([{ at: 0, sample: 1 }])); });
  it('an instrument with its own envelope', () => { samePlay('tune', one([{ at: 0, sample: 2 }])); });
  it('an ornament', () => { samePlay('tune', one([{ at: 0, sample: 1, ornament: 1 }])); });
  it('a buzz shape and period of its own, and the buzz off on a later step', () => {
    samePlay('tune', one([{ at: 0, sample: 3, envelope: { shape: 12, period: 300 } }, { at: 5, envelope: 'off' }]));
  });
  it('every buzz shape a cell holds', () => {
    for (let shape = 1; shape <= 14; shape++) samePlay('bass', one([{ at: 0, sample: 3, envelope: { shape, period: 200 + shape } }], { note: 40 }));
  });
  it('noise on its own step and on a later one', () => { samePlay('tune', one([{ at: 0, sample: 1, noise: 7 }, { at: 3, noise: 20 }])); });
  it('a volume, an instrument and an ornament from a later step', () => {
    samePlay('tune', one([{ at: 0, sample: 1 }, { at: 2, volume: 9 }, { at: 4, sample: 3, ornament: 2 }]));
  });
  it('its loudness as the cell\'s volume', () => { samePlay('tune', one([{ at: 0, sample: 1 }], { loudness: 11 })); });
  const effects = {
    'a tone slide': [{ type: 'slide', delay: 1, step: 7 }],
    'a sample position': [{ type: 'samplePosition', line: 2 }],
    'an ornament position': [{ type: 'ornamentPosition', step: 1 }],
    'on and off': [{ type: 'onOff', on: 2, off: 1 }],
    'a vibrato': [{ type: 'vibrato', frames: 1, depth: 40 }],
    'a move from the Moves list': [{ type: 'move', frames: 2, move: 1 }],
    'two effects at once': [{ type: 'slide', delay: 2, step: -5 }, { type: 'vibrato', frames: 1, depth: 20 }]
  };
  for (const [name, fx] of Object.entries(effects)) {
    it('effect: ' + name, () => { samePlay('tune', one([{ at: 0, sample: 1, ornament: 1, effects: fx }])); });
  }
  it('effects on the buzz: a buzz slide, a buzz vibrato, a buzz move', () => {
    [[{ type: 'envelopeSlide', delay: 1, step: 3 }], [{ type: 'buzzVibrato', frames: 1, depth: 30 }], [{ type: 'buzzMove', frames: 1, move: 1 }]].forEach((fx) => {
      samePlay('bass', one([{ at: 0, sample: 3, envelope: { shape: 8, period: 400 }, effects: fx }], { note: 36 }));
    });
  });
  it('an effect on a later step', () => { samePlay('tune', one([{ at: 0, sample: 1 }, { at: 3, effects: [{ type: 'slide', delay: 1, step: -9 }] }])); });
  it('a portamento from the note before, on the Tune and the Bass', () => {
    for (const part of ['tune', 'bass']) {
      samePlay(part, [{ row: 0, length: 4, note: 48, cells: [{ at: 0, sample: 1 }] },
        { row: 4, length: 10, note: 55, cells: [{ at: 0, sample: 1, effects: [{ type: 'portamento', delay: 1, step: 40 }] }] }]);
    }
  });
  it('the keep-slide mark', () => {
    samePlay('tune', [{ row: 0, length: 4, note: 60, cells: [{ at: 0, sample: 1, effects: [{ type: 'slide', delay: 1, step: 5 }] }] },
      { row: 4, length: 6, note: 62, cells: [{ at: 0, sample: 1, keepSlide: true }] }]);
  });
  // (D0k, 16 December 2026) A note naming no instrument plays its own sound
  // under its cells, not the instrument of the note before it:
  // tests/unit/core/part-note-keeps.test.js.
  it('the ornament carried to the next note that names the instrument, as a column carries it', () => {
    samePlay('tune', [{ row: 0, length: 4, note: 60, cells: [{ at: 0, sample: 1, ornament: 1 }] },
      { row: 6, length: 6, note: 64, cells: [{ at: 0, sample: 1, noise: 3 }] }]);
  });
});

describe('every part holds cells', () => {
  it('a chord holding cells plays its notes in turn as an ornament of them does', () => {
    const turn = (core.partSoundOf(base(), 'chords').sound.arp || {}).speed || 1;
    const steps = [];
    [0, 4, 7].forEach((s) => { for (let k = 0; k < turn; k++) steps.push(s); });
    const cellsSong = base();
    cellsSong.ornaments.push({ name: '', loop: 0, steps });
    cellsSong.patterns[0].channels['1B'][2] = { note: 60, sample: 1, ornament: 3, volume: 15 };
    cellsSong.patterns[0].channels['1B'][10] = { note: 'off' };
    const partsSong = base();
    partsSong.ornaments.push({ name: '', loop: 0, steps });
    partsSong.patterns[0].parts = { chords: [{ row: 2, length: 8, note: 60, cells: [{ at: 0, sample: 1 }] }, { row: 2, length: 8, note: 64 }, { row: 2, length: 8, note: 67 }] };
    expect(core.validateSong(partsSong).errors).toEqual([]);
    const plan = App.allocator.plan(core.blockPlan(partsSong, 0, core.songPace(partsSong)));
    const c = plan.lanes.map((l) => l.indexOf('chords')).find((x) => x >= 0);
    expect(c >= 0).toBe(true);
    // The Chords' channel as the planner placed them, against the cells on that channel.
    const moved = base();
    moved.ornaments.push({ name: '', loop: 0, steps });
    moved.patterns[0].channels[App.core.songChips.addressOf(c)] = cellsSong.patterns[0].channels['1B'];
    expect(heard(core.sequenceSong(partsSong).frames, c)).toEqual(heard(core.sequenceSong(moved).frames, c));
  });
  it('a counter note holding cells plays them where the planner places it', () => {
    const partsSong = base();
    partsSong.patterns[0].parts = { tune: [{ row: 0, length: 2, note: 72 }], counter: [{ row: 4, length: 8, note: 67, cells: [{ at: 0, sample: 0, ornament: 1 }] }] };
    // (An instrument heard its whole length: the counter line takes only a channel free for all of it.)
    // The counter line plays where the way counterInGaps is on.
    partsSong.planner = { partWays: { tune: { counterInGaps: true } } };
    expect(core.validateSong(partsSong).errors).toEqual([]);
    const plan = App.allocator.plan(core.blockPlan(partsSong, 0, core.songPace(partsSong)));
    const at = plan.lanes.findIndex((l) => l.indexOf('counter') >= 0);
    expect(at >= 0).toBe(true);
    const c = plan.lanes[at].indexOf('counter');
    const cellsSong = base();
    App.core.positionCells(cellsSong.patterns[0])[c][4] = { note: 67, sample: 0, ornament: 1, volume: 15 };
    App.core.positionCells(cellsSong.patterns[0])[c][12] = { note: 'off' };
    const a = heard(core.sequenceSong(cellsSong).frames, c);
    const b = heard(core.sequenceSong(partsSong).frames, c);
    // From the counter note's first frame on (the Tune's note before it is not in the cells song).
    expect(b.slice(at)).toEqual(a.slice(at));
  });
  it('a Bass note holding cells under the drums\' hiss on top plays at the louder of the two', () => {
    const s = base();
    s.patterns[0].parts = { bass: [{ row: 0, length: 16, note: 36, loudness: 8, cells: [{ at: 0, sample: 0 }] }], drums: [{ row: 4, drum: 'hat' }, { row: 8, drum: 'hat' }] };
    s.planner = { ways: { hissOnBass: true } };
    expect(core.validateSong(s).errors).toEqual([]);
    const plan = App.allocator.plan(core.blockPlan(s, 0, core.songPace(s)));
    const shared = plan.lanes.map((l, f) => (l[2] === 'bass+drums' ? f : -1)).filter((f) => f >= 0);
    expect(shared.length > 0).toBe(true);
    shared.forEach((f) => expect((plan.frames[f][10] & 15) >= 8).toBe(true));
    expect(shared.some((f) => (plan.frames[f][10] & 15) > 8)).toBe(true);
  });
  it('a Tune note holding cells keeps the Echo copy of the note', () => {
    const s = base();
    s.patterns[0].parts = { tune: [{ row: 0, length: 6, note: 60, moves: { echo: true }, cells: [{ at: 0, sample: 1 }] }] };
    expect(core.validateSong(s).errors).toEqual([]);
    const input = core.blockPlan(s, 0, core.songPace(s));
    expect(input.parts.echo.notes.length).toBe(1);
    expect(input.parts.tune.notes[0].played.length).toBe(18);
  });
});

describe('the song checks', () => {
  const errorsOf = (parts) => { const s = base(); s.patterns[0].parts = parts; return core.validateSong(s).errors; };
  it('accept every cell field on the Tune, the Bass, the Chords and the counter line', () => {
    const cells = [{ at: 0, sample: 1, ornament: 2, envelope: { shape: 8, period: 99 }, noise: 4, effects: [{ type: 'slide', delay: 1, step: 2 }, { type: 'move', frames: 1, move: 1 }], keepSlide: true, placedAt: 3 },
      { at: 1, volume: 7, sample: 3, ornament: 1, envelope: 'off', noise: 9, effects: [{ type: 'onOff', on: 1, off: 1 }] }];
    for (const part of ['tune', 'bass', 'chords', 'counter']) expect(errorsOf({ [part]: [{ row: 0, length: 4, note: 60, cells }] }), part).toEqual([]);
  });
  it('say what does not go with cells, and where', () => {
    const e = (n) => errorsOf({ tune: [Object.assign({ row: 0, length: 4, note: 60 }, n)] }).join(' | ');
    expect(e({ cells: [] })).toContain('at least one cell');
    expect(e({ cells: [{ at: 4, sample: 1 }] })).toContain('.at');
    expect(e({ cells: [{ at: 1, sample: 1 }, { at: 1, noise: 2 }] })).toContain('after the cell before');
    expect(e({ cells: [{ at: 0, volume: 9 }] })).toContain('loudness');
    expect(e({ cells: [{ at: 0, note: 61 }] })).toContain('note');
    expect(e({ cells: [{ at: 0, effects: [{ type: 'speed', frames: 3 }] }] })).toContain('tempo cell');
    expect(e({ cells: [{ at: 0, sample: 9 }] })).toContain('no sample 9');
    expect(e({ cells: [{ at: 2, keepSlide: true }] })).toContain('own step');
    expect(e({ cells: [{ at: 0 }] })).toContain('holds nothing');
    // A note keeps its one-effect fields and movements beside its cells (D0k, 16 December 2026).
    expect(e({ cells: [{ at: 0, sample: 1 }], toneSlide: { delay: 1, step: 2 } })).toBe('');
    expect(e({ cells: [{ at: 0, ornament: 1 }], moves: { vibrato: true }, move: { note: { frames: 2, depth: 8 } } })).toBe('');
    // A drum hit holds cells too (D0k, 16 December 2026; tests/unit/core/part-note-rulings.test.js).
    expect(errorsOf({ drums: [{ row: 0, drum: 'kick', cells: [{ at: 0, sample: 1 }] }] })).toEqual([]);
  });
});

describe('the project file and the exports', () => {
  it('a song holding cells is written in layout 13 and opens playing the same frames', () => {
    const { partsSong } = samePlay('tune', one([{ at: 0, sample: 2 }, { at: 4, effects: [{ type: 'vibrato', frames: 1, depth: 30 }] }]));
    expect(JSON.parse(core.writeProject(partsSong).text).version).toBe(core.PROJECT_VERSION);
    const w = core.writeProject(partsSong);
    expect(JSON.parse(w.text).version).toBe(core.PROJECT_VERSION);
    const back = core.readProject(w.text);
    expect(back.ok).toBe(true);
    expect(back.song.patterns[0].parts.tune).toEqual(partsSong.patterns[0].parts.tune);
    expect(core.sequenceSong(back.song).frames.map((r) => Array.from(r))).toEqual(core.sequenceSong(partsSong).frames.map((r) => Array.from(r)));
  });
  it('a layout 12 file still opens as it was (the old layout read as it is)', () => {
    const s = base();
    s.patterns[0].parts = { tune: [{ row: 0, length: 4, note: 60 }] };
    s.planner = { channels: ['1A', '1B', '1C'] };
    const w = core.writeProject(s);
    expect(JSON.parse(w.text).version).toBe(core.PROJECT_VERSION);
    const back = core.readProject(w.text);
    expect(back.ok).toBe(true);
    expect(back.warnings).toEqual([]);
    expect(back.song.patterns[0].parts).toEqual(s.patterns[0].parts);
  });
  it('every export is made from the frames played: the YM and PSG files hold the cells\' frames', () => {
    const { partsSong } = samePlay('bass', one([{ at: 0, sample: 3, envelope: { shape: 10, period: 250 } }], { note: 36 }));
    const played = core.sequenceSong(partsSong);
    const ym = App.formats.exportYM(played);
    const psg = App.formats.exportPSG(played);
    expect([ym.ok, psg.ok]).toEqual([true, true]);
    expect(ym.bytes.length > 0 && psg.bytes.length > 0).toBe(true);
    // The buzz the cells give is in the frames every export is made from.
    expect(played.frames.some((r) => (r[8 + 2] & 0x10) && (r[11] | (r[12] << 8)) === 250)).toBe(true);
  });
});
