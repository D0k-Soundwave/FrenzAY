// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-026. Every display edits every song: the rulings of 16 December
// 2026 on job 2 (docs/design/every-view.md section 9). 1: a drum hit holds
// cells too, and they play on the channel the hit lands on like any other
// cell there. 2: one instrument numbering everywhere (from 0, as cells and
// Pro's palette list count); a palette instrument on a note plays that
// instrument exactly as the same instrument in a cell. 3: base noise set in
// a note's cells follows the chip: one register shared by every channel,
// back to 0 at each position, so a parts song and the same notes typed as
// cells give identical frames.
'use strict';
const heldSong = (s) => require('../../helpers/song-held.js').held(global.App.core, s);
const { describe, it, expect } = require('../../helpers/harness.js');
const G = require('../../helpers/plan-guard.js');

const App = G.app();
const core = App.core;

const ROWS = 16;
const line = (o) => Object.assign({ tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 }, o);
function base(rows) {
  const s = core.createSong({ rows: rows || ROWS });
  s.speed = 3;
  s.samples.push({ name: 'hiss', loop: 1, frames: [line({ noise: true, noiseOffset: 2 }), line({ volume: 13, pitch: 3, noise: true, noiseOffset: 1 })] });
  s.ornaments.push({ name: '', loop: 0, steps: [0, 4, 7] });
  require('../../helpers/song-held.js').held(global.App.core, s);
  return s;
}
function heard(frames, c, upTo) {
  return frames.slice(0, upTo).map((r) => {
    const v = r[8 + c] & 0x1f;
    if (!v) return 'silent';
    const toneOff = (r[7] >> c) & 1;
    const noiseOff = (r[7] >> (c + 3)) & 1;
    return [v, toneOff ? '-' : r[2 * c] | (r[2 * c + 1] << 8), noiseOff ? '-' : r[6]].join(' ');
  });
}
const planOf = (s, pi) => App.allocator.plan(core.blockPlan(s, pi || 0, core.songPace(s)));

describe('ruling 1: a drum hit holds cells', () => {
  it('the song checks take cells on a hit, and say what does not go', () => {
    const s = base();
    s.patterns[0].parts = { drums: [{ row: 2, drum: 'snare', cells: [{ at: 0, ornament: 1 }, { at: 5, volume: 9 }] }] };
    expect(core.validateSong(heldSong(s)).errors).toEqual([]);
    s.patterns[0].parts.drums[0].cells = [{ at: 0, volume: 9 }];
    expect(core.validateSong(heldSong(s)).errors.join(' ')).toContain('level');
    s.patterns[0].parts.drums[0].cells = [{ at: 14, noise: 3 }];
    expect(core.validateSong(heldSong(s)).errors.join(' ')).toContain('.at');
  });
  it('its cells play on the channel it lands on, as the same cells with its drum as the instrument there', () => {
    const fx = [{ type: 'vibrato', frames: 1, depth: 30 }];
    const partsSong = base();
    partsSong.patterns[0].parts = { drums: [{ row: 2, drum: 'snare', cells: [{ at: 0, effects: fx }, { at: 4, volume: 9 }] }] };
    expect(core.validateSong(heldSong(partsSong)).errors).toEqual([]);
    const plan = planOf(partsSong);
    const f = 2 * 3;
    const c = plan.lanes[f].findIndex((x) => x && x.indexOf('drums') >= 0);
    expect(c >= 0).toBe(true);
    const cellsSong = base();
    const snare = core.kitOf(cellsSong).drums.find((d) => d.id === 'snare');
    cellsSong.samples.push(core.drumAsSample(cellsSong, snare.frames));
    const ch = App.core.positionCells(cellsSong.patterns[0])[c];
    ch[2] = { note: core.DRUM_NOTE, sample: cellsSong.samples.length - 1, volume: core.HIT_LOUDNESS[2], effects: fx };
    ch[6] = { volume: 9 };
    expect(core.validateSong(heldSong(cellsSong)).errors).toEqual([]);
    const a = heard(core.sequenceSong(heldSong(cellsSong)).frames, c, ROWS * 3);
    const b = heard(core.sequenceSong(heldSong(partsSong)).frames, c, ROWS * 3);
    expect(b).toEqual(a);
    expect(a.some((x) => x !== 'silent')).toBe(true);
    // The heard piece still names the hit.
    expect(plan.sources[f][c]).toBe('drums:0');
  });
  it('a hit with cells plays until the next hit, which plays as it always did', () => {
    const s = base();
    s.patterns[0].parts = { drums: [{ row: 0, drum: 'kick', cells: [{ at: 0, ornament: 1 }] }, { row: 4, drum: 'hat' }] };
    const plain = base();
    plain.patterns[0].parts = { drums: [{ row: 4, drum: 'hat' }] };
    const a = core.sequenceSong(heldSong(s)).frames;
    const b = core.sequenceSong(heldSong(plain)).frames;
    [0, 1, 2].forEach((c) => expect(heard(a, c, ROWS * 3).slice(12)).toEqual(heard(b, c, ROWS * 3).slice(12)));
    expect(heard(a, 0, 12).some((x) => x !== 'silent') || heard(a, 1, 12).some((x) => x !== 'silent')).toBe(true);
  });
});

describe('ruling 2: one instrument numbering; a palette instrument on a note plays it', () => {
  it('the checks count instruments from 0, as Pro\'s palette list does', () => {
    const s = base();
    s.palette = { name: '', sounds: [{ id: 'sample:0', name: '01', kind: 'instrument', sample: 0 }] };
    expect(core.validateSong(heldSong(s)).errors).toEqual([]);
    s.palette.sounds[0].sample = 255;
    expect(core.validateSong(heldSong(s)).errors.join(' ')).toContain('instrument number');
  });
  for (const part of ['tune', 'bass', 'chords']) {
    it('on the ' + part + ', alone and with cells, it plays as the instrument in a cell', () => {
      [[undefined, {}], [[{ at: 0, ornament: 1 }, { at: 3, volume: 10 }], { ornament: 1 }]].forEach(([cells, own]) => {
        const partsSong = base();
        partsSong.palette = { name: '', sounds: [{ id: 'sample:1', name: '02 hiss', kind: 'instrument', sample: 1 }] };
        const n = { row: 2, length: 8, note: part === 'bass' ? 36 : 60, sound: 'sample:1' };
        if (cells) n.cells = cells;
        partsSong.patterns[0].parts = { [part]: [n] };
        expect(core.validateSong(heldSong(partsSong)).errors).toEqual([]);
        const plan = planOf(partsSong);
        const c = plan.lanes[7].findIndex((x) => x && x.indexOf(part) >= 0);
        expect(c >= 0).toBe(true);
        const cellsSong = base();
        const ch = App.core.positionCells(cellsSong.patterns[0])[c];
        ch[2] = Object.assign({ note: n.note, sample: 1, volume: 15 }, own);
        if (cells) ch[5] = { volume: 10 };
        ch[10] = { note: 'off' };
        expect(heard(core.sequenceSong(heldSong(partsSong)).frames, c, ROWS * 3)).toEqual(heard(core.sequenceSong(heldSong(cellsSong)).frames, c, ROWS * 3));
      });
    });
  }
  it('a palette tone goes with cells: the note keeps its own sound beside them (D0k, 16 December 2026)', () => {
    const s = base();
    s.palette = { name: '', sounds: [{ id: 'tone', name: 'tone', kind: 'tone', sound: core.partSoundOf(s, 'tune').sound }] };
    s.patterns[0].parts = { tune: [{ row: 0, length: 4, note: 60, sound: 'tone', cells: [{ at: 0, ornament: 1 }] }] };
    expect(core.validateSong(heldSong(s)).errors).toEqual([]);
  });
});

describe('ruling 3: base noise follows the chip', () => {
  // The Tune sets the base noise on A; the Bass's hiss on C hears it, as a channel of cells does.
  function pair(twoBlocks) {
    const partsSong = base();
    partsSong.patterns[0].parts = { tune: [{ row: 0, length: 2, note: 72, cells: [{ at: 0, sample: 0, noise: 7 }] }], bass: [{ row: 4, length: 8, note: 36, cells: [{ at: 0, sample: 1 }, { at: 4, noise: 11 }] }] };
    const cellsSong = base();
    const p = cellsSong.patterns[0];
    p.channels['1A'][0] = { note: 72, sample: 0, noise: 7, volume: 15 };
    p.channels['1A'][2] = { note: 'off' };
    p.channels['1C'][4] = { note: 36, sample: 1, volume: 15 };
    p.channels['1C'][8] = { noise: 11 };
    p.channels['1C'][12] = { note: 'off' };
    if (twoBlocks) {
      [partsSong, cellsSong].forEach((s) => { s.patterns.push(core.createSong({ rows: ROWS }).patterns[0]); s.positions = [0, 1]; });
      partsSong.patterns[1].parts = { bass: [{ row: 0, length: 8, note: 38, cells: [{ at: 0, sample: 1 }] }] };
      cellsSong.patterns[1].channels['1C'][0] = { note: 38, sample: 1, volume: 15 };
      cellsSong.patterns[1].channels['1C'][8] = { note: 'off' };
    }
    expect(core.validateSong(heldSong(partsSong)).errors).toEqual([]);
    expect(core.validateSong(heldSong(cellsSong)).errors).toEqual([]);
    return { partsSong, cellsSong };
  }
  it('a note\'s noise sets the one register every part hears, as cells do', () => {
    const { partsSong, cellsSong } = pair(false);
    const a = core.sequenceSong(heldSong(cellsSong)).frames;
    const b = core.sequenceSong(heldSong(partsSong)).frames;
    [0, 1, 2].forEach((c) => expect(heard(b, c, ROWS * 3)).toEqual(heard(a, c, ROWS * 3)));
    // The Bass's hiss hears the Tune's 7, then its own 11 (its offsets on top).
    const noiseOn = (r) => !((r[7] >> 5) & 1);
    expect(b.slice(12, 24).filter(noiseOn).map((r) => r[6]).every((n) => n >= 7 && n < 11)).toBe(true);
    expect(b.slice(24, 36).filter(noiseOn).map((r) => r[6]).every((n) => n >= 11)).toBe(true);
  });
  it('the base noise is back to 0 at each position, as cells', () => {
    const { partsSong, cellsSong } = pair(true);
    const a = core.sequenceSong(heldSong(cellsSong)).frames;
    const b = core.sequenceSong(heldSong(partsSong)).frames;
    [0, 1, 2].forEach((c) => expect(heard(b, c, ROWS * 6)).toEqual(heard(a, c, ROWS * 6)));
  });
});
