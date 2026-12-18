// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EXP-008 (bar sharing, 2 December 2026), EXP-012, EDT-020. A bar
// played again in blocks that differ is stored once inside the PT3 and
// .xay files: the exporter writes the song as patterns cut at bar lines
// where that makes the file smaller, the file plays every frame as the
// song, and the song as edited is never changed.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/formats/game.js');
load('src/formats/pt3.js');
load('src/formats/pt3-fit.js');
const core = App.core;
const F = App.formats;
const hex = (b) => Buffer.from(b).toString('hex');
const copy = (x) => JSON.parse(JSON.stringify(x));

// Bar X: a busy tune in A and a bass in B, the same in both blocks; the
// blocks' second bars differ. Block 2 shares no bar with anything.
function barX(p, at) {
  [60, 64, 67, 72, 71, 67, 64, 62].forEach((n, i) => { p.channels['1A'][at + i * 2] = { note: n, sample: 0 }; });
  [36, 43, 36, 43].forEach((n, i) => { p.channels['1B'][at + i * 4] = { note: n, sample: 0 }; });
}
function theSong(o = {}) {
  const s = core.createSong({ rows: 32, speed: 3 });
  s.patterns.push(copy(s.patterns[0]), copy(s.patterns[0]));
  barX(s.patterns[0], 0);
  barX(s.patterns[1], 0);
  s.patterns[0].channels['1A'][16] = { note: 65, sample: 0 };
  s.patterns[0].channels['1C'][20] = { note: 84, sample: 0 };
  s.patterns[1].channels['1A'][16] = { note: 69, sample: 0 };
  s.patterns[1].channels['1B'][24] = { note: 41, sample: 0 };
  s.patterns[2].channels['1A'][0] = { note: 57, sample: 0 };
  s.patterns[2].channels['1A'][18] = { note: 59, sample: 0 };
  s.patterns[2].channels['1B'][8] = { note: 33, sample: 0 };
  s.patterns[1].events = [{ row: 20, value: 7 }];
  s.positions = o.positions || [0, 1, 2];
  s.loopPosition = o.loop !== undefined ? o.loop : 1;
  if (o.bpm) { s.bpm = o.bpm; s.speed = core.tempoSpeeds(s, o.bpm)[0]; }
  const v = core.validateSong(s);
  if (!v.ok) throw new Error(v.errors[0]);
  return s;
}
function samePlay(a, b) {
  const x = core.sequenceSong(a);
  const y = core.sequenceSong(b);
  expect(x.frames.length).toBe(y.frames.length);
  expect(x.loopFrame).toBe(y.loopFrame);
  for (let i = 0; i < y.frames.length; i++) {
    if (hex(x.frames[i]) !== hex(y.frames[i])) throw new Error('frame ' + i + ' differs');
  }
  expect(x.events).toEqual(y.events);
}

describe('splitting a song at bar lines (bars.js)', () => {
  it('every bar line: bar X stored once, the loop on its block\'s first bar, events moved with their rows', () => {
    const s = theSong();
    const before = JSON.stringify(s);
    const split = F.splitBars(s, 'all');
    expect(JSON.stringify(s)).toBe(before);
    expect(split.positions.length).toBe(6);
    expect(split.patterns.length).toBe(5);
    expect(split.positions[0]).toBe(split.positions[2]);
    expect(split.loopPosition).toBe(2);
    expect(split.patterns.every((p) => p.rows === 16)).toBe(true);
    expect(split.patterns[split.positions[3]].events).toEqual([{ row: 4, value: 7 }]);
    expect(split.tempoBlocks).toBe(32);
    samePlay(split, s);
  });

  it('beside repeated bars only: a block that shares no bar stays whole', () => {
    const s = theSong();
    const split = F.splitBars(s, 'repeats');
    expect(split.positions.length).toBe(5);
    expect(split.patterns[split.positions[4]].rows).toBe(32);
    samePlay(split, s);
  });

  it('a block played twice is already stored once: nothing to split beside it', () => {
    const s = theSong({ positions: [2, 2], loop: 0 });
    expect(F.splitBars(s, 'repeats')).toBe(null);
  });

  it('the bar is the song\'s: three beats a bar of four rows cuts at every 12th row', () => {
    const s = theSong();
    s.timeSignature = { beats: 3, unit: 4 };
    expect(F.barRows(s)).toBe(12);
    const split = F.splitBars(s, 'all');
    expect(split.patterns[split.positions[0]].rows).toBe(12);
    samePlay(split, s);
  });

  it('a true tempo keeps its run fitted to the song\'s own blocks', () => {
    const s = theSong({ bpm: 120 });
    const split = F.splitBars(s, 'all');
    expect(core.tempoSpeeds(split, 120)).toEqual(core.tempoSpeeds(s, 120));
    samePlay(split, s);
  });
});

describe('bar sharing in PT3', () => {
  it('a channel written the same twice is stored once and both patterns point at it', () => {
    const s = theSong();
    const pointers = (b) => {
      const word = (at) => b[at] | (b[at + 1] << 8);
      const table = word(0x67);
      return [word(table + 6 * 1 + 4), word(table + 6 * 2 + 4)];
    };
    // Channel C is empty in blocks 1 and 2.
    const [one, two] = pointers(F.pt3WriteSong(s, 1, 6).bytes);
    expect(one).toBe(two);
    // Written as before (each stream in full), they differ.
    const [x, y] = pointers(F.exportPT3(s, { bars: false }).bytes);
    expect(x).not.toBe(y);
  });

  it('repeated bars make the file smaller, it plays every frame as the whole-block file, and the song is untouched', () => {
    const s = theSong();
    const before = JSON.stringify(s);
    const whole = F.exportPT3(s, { bars: false });
    const barred = F.exportPT3(s);
    expect(JSON.stringify(s)).toBe(before);
    expect(barred.ok).toBe(true);
    expect(barred.report.bars).not.toBe(null);
    expect(barred.bytes.length).toBeLessThan(whole.bytes.length);
    samePlay(F.parsePT3(barred.bytes), F.parsePT3(whole.bytes));
  });

  it('a song of one bar has nothing to share and writes the same bytes either way', () => {
    const s = core.createSong({ rows: 16, speed: 3 });
    s.patterns[0].channels['1A'][0] = { note: 60, sample: 0 };
    s.patterns[0].channels['1B'][8] = { note: 48, sample: 0 };
    expect(hex(F.exportPT3(s).bytes)).toBe(hex(F.exportPT3(s, { bars: false }).bytes));
    expect(F.exportPT3(s).report.bars).toBe(null);
  });
});

describe('bar sharing in the compact form and .xay', () => {
  it('cut beside the repeated bars, the data is smaller; cut either way, the reference player plays every frame as before', () => {
    const s = theSong();
    const plain = F.buildCompact(s, { target: 'ZX128' });
    expect(plain.report.bars).toBe(null);
    for (const way of ['repeats', 'all']) {
      const barred = F.buildCompact(s, { target: 'ZX128', bars: way });
      expect(barred.ok).toBe(true);
      expect(barred.report.bars).toBe(way);
      expect(barred.frames.map(hex)).toEqual(plain.frames.map(hex));
      if (way === 'repeats') expect(barred.data.length).toBeLessThan(plain.data.length);
    }
  });

  it('the .xay file takes bar sharing where it is smaller and names it among its savings', () => {
    const s = theSong();
    const before = JSON.stringify(s);
    const x = F.exportXay(s, { target: 'ZX128' });
    const off = F.exportXay(s, { target: 'ZX128', bars: false });
    expect(JSON.stringify(s)).toBe(before);
    expect(x.items).toContain('bars');
    expect(off.items).not.toContain('bars');
    expect(x.memory).toBeLessThan(off.memory);
  });

  it('a true tempo with its speed pattern still plays the same once cut at bar lines', () => {
    const s = theSong({ bpm: 120 });
    const items = F.buildCompact(s, { target: 'ZX128', tempoForm: 'items' });
    const barred = F.buildCompact(s, { target: 'ZX128', tempoForm: 'items', bars: 'all' });
    expect(barred.ok).toBe(true);
    expect(barred.report.bars).toBe('all');
    expect(barred.frames.map(hex)).toEqual(items.frames.map(hex));
  });
});
