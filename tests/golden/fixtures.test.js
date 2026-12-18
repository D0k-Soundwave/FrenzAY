// SPDX-License-Identifier: GPL-3.0-or-later
// Roadmap M0.4. The five fixture songs exist, have the shape the architecture
// document sets out, and each one really contains what it is there to cover.
// These checks do not use the app's code: the fixtures are test inputs and
// must be sound before anything is tested against them.
'use strict';
const { describe, it, expect } = require('../helpers/harness.js');
const { readdirSync, readFileSync } = require('node:fs');
const { checkSongShape, cells, EFFECT_TYPES } = require('../helpers/song-shape.js');

const DIR = 'tests/golden/fixtures';
const PLANNED = ['effects', 'envelope-bass', 'noise-drums', 'ornaments', 'tones'];
const read = (name) => JSON.parse(readFileSync(`${DIR}/${name}.song.json`, 'utf8'));
const all = (song) => Array.from(cells(song), (c) => c.cell);
const frames = (song) => song.samples.flatMap((s) => s.frames);

// PT3 note table 1, worked out here from the first octave the PT3
// specification gives: each higher octave is the one below halved, rounding down.
const TABLE_1 = [0xef8, 0xe10, 0xd60, 0xc80, 0xbd8, 0xb28, 0xa88, 0x9f0, 0x960, 0x8e0, 0x858, 0x7e0];
for (let i = 12; i < 96; i++) TABLE_1.push(Math.max(1, TABLE_1[i - 12] >> 1));
// Table 1 as a PT3 player has it is the first octave halved, octave by
// octave, except for two entries (measured; PT3 specification section 18).
TABLE_1[23] = 1021;   // B-2: halving gives 1008
TABLE_1[46] = 266;    // A#-4: halving gives 267

describe('fixture songs', () => {
  it('are exactly the five planned ones', () => {
    const found = readdirSync(DIR).filter((f) => f.endsWith('.song.json')).map((f) => f.replace('.song.json', '')).sort();
    expect(found).toEqual(PLANNED);
  });

  it.each(PLANNED)('%s has the documented shape', (name) => {
    expect(checkSongShape(read(name))).toEqual([]);
  });

  it.each(PLANNED)('%s is small, for the 128K, and marked CC0', (name) => {
    const s = read(name);
    expect(s.target).toMatchObject({ machine: 'ZX128', chips: 1, clock: 1773400 });
    expect(s.meta.licence).toBe('CC0-1.0');
    expect(typeof s.meta.covers).toBe('string');
    expect(s.patterns.length).toBeLessThanOrEqual(2);
    expect(s.patterns[0].rows).toBeLessThanOrEqual(32);
  });

  it.each(PLANNED)('%s is in PT3 tuning: note table 1, marked as a PT3 table so an export keeps its notes as written', (name) => {
    // The fixtures are compared with a PT3 reference player, so they must
    // mean the same thing as the PT3 file made from them.
    const t = read(name).tuning;
    expect(t.kind).toBe('table');
    expect(t.firstNote).toBe(24);
    expect(t.periods).toEqual(TABLE_1);
    expect(t.source).toEqual({ format: 'pt3', table: 1, version: 6 });
  });

  it.each(PLANNED)('%s uses every sample and ornament it defines, and only notes the chip can play', (name) => {
    const s = read(name);
    const used = { sample: new Set(), ornament: new Set([0]) };
    for (const c of all(s)) {
      if (c.sample !== undefined) used.sample.add(c.sample);
      if (c.ornament !== undefined) used.ornament.add(c.ornament);
      if (typeof c.note === 'number') {
        const p = s.tuning.periods[c.note - s.tuning.firstNote];
        expect(p >= 1 && p <= 4095, `note ${c.note} gives period ${p}`).toBe(true);
      }
    }
    expect([...used.sample].sort()).toEqual(s.samples.map((_, i) => i));
    expect([...used.ornament].sort()).toEqual(s.ornaments.map((_, i) => i));
  });

  it('tones: notes on all three channels, changing channel volumes, and rests', () => {
    const s = read('tones');
    const ch = Object.values(s.patterns[0].channels);
    for (const c of ch) expect(c.some((cell) => cell && typeof cell.note === 'number')).toBe(true);
    expect(new Set(all(s).map((c) => c.volume).filter(Boolean)).size).toBeGreaterThanOrEqual(3);
    expect(all(s).filter((c) => c.note === 'off').length).toBeGreaterThanOrEqual(2);
    expect(frames(s).every((f) => !f.noise && !f.env)).toBe(true);
  });

  it('noise-drums: several noise periods, tone and noise together, noise offsets inside a sample', () => {
    const s = read('noise-drums');
    expect(new Set(all(s).map((c) => c.noise).filter((n) => n !== undefined)).size).toBeGreaterThanOrEqual(5);
    expect(frames(s).some((f) => f.tone && f.noise)).toBe(true);
    expect(frames(s).some((f) => !f.tone && f.noise)).toBe(true);
    expect(new Set(frames(s).map((f) => f.noiseOffset)).size).toBeGreaterThanOrEqual(4);
  });

  it('envelope-bass: shapes 8, 10, 12 and 14, a restart, a note without a restart, and envelope off', () => {
    const s = read('envelope-bass');
    const env = all(s).map((c) => c.envelope).filter(Boolean);
    expect([...new Set(env.filter((e) => e !== 'off').map((e) => e.shape))].sort((a, b) => a - b)).toEqual([8, 10, 12, 14]);
    expect(env).toContain('off');
    const a = s.patterns[0].channels['1A'];
    // The same shape and period given twice in a row: the second restarts it.
    expect(a[2].envelope).toEqual(a[0].envelope);
    // A new note with no envelope command while the envelope is on.
    expect(a[6]).toEqual({ note: 39 });
    expect(frames(s).some((f) => f.env && !f.tone)).toBe(true);
    expect(frames(s).some((f) => f.env && f.tone)).toBe(true);
  });

  it('ornaments: loops that do not start at the first step, and an ornament changed during a note', () => {
    const s = read('ornaments');
    expect(s.ornaments.filter((o) => o.loop > 0).length).toBeGreaterThanOrEqual(2);
    expect(s.ornaments.some((o) => o.steps.some((x) => x < 0))).toBe(true);
    expect(s.samples.some((x) => x.loop > 0 && x.loop < x.frames.length - 1)).toBe(true);
    expect(all(s).some((c) => c.ornament !== undefined && c.note === undefined)).toBe(true);
  });

  it('effects: every effect type, slides in both directions, and two speed changes', () => {
    const s = read('effects');
    const fx = all(s).flatMap((c) => c.effects || []);
    expect([...new Set(fx.map((f) => f.type))].sort()).toEqual([...EFFECT_TYPES].sort());
    for (const type of ['slide', 'envelopeSlide']) {
      const steps = fx.filter((f) => f.type === type).map((f) => Math.sign(f.step));
      expect(steps.includes(1) && steps.includes(-1), type).toBe(true);
    }
    expect(fx.filter((f) => f.type === 'speed').length).toBe(2);
    // An effect on a line with no new note, and one on a line with a note.
    expect(all(s).some((c) => c.effects && c.note === undefined)).toBe(true);
    expect(all(s).some((c) => c.effects && typeof c.note === 'number')).toBe(true);
  });
});

describe('the shape checker itself', () => {
  const good = () => read('tones');
  const breaks = (change) => { const s = good(); change(s); return checkSongShape(s).length > 0; };

  it('accepts a good song and rejects each kind of fault', () => {
    expect(checkSongShape(good())).toEqual([]);
    expect(breaks((s) => { s.speed = 0; })).toBe(true);
    expect(breaks((s) => { s.positions = []; })).toBe(true);
    expect(breaks((s) => { s.positions = [5]; })).toBe(true);
    expect(breaks((s) => { delete s.patterns[0].channels['1C']; })).toBe(true);
    expect(breaks((s) => { s.patterns[0].channels = Object.values(s.patterns[0].channels); })).toBe(true);
    expect(breaks((s) => { s.patterns[0].channels['1A'].pop(); })).toBe(true);
    expect(breaks((s) => { s.patterns[0].channels['1A'][0].note = 200; })).toBe(true);
    expect(breaks((s) => { s.patterns[0].channels['1A'][0].sample = 9; })).toBe(true);
    expect(breaks((s) => { s.patterns[0].channels['1A'][0].volume = 0; })).toBe(true);
    expect(breaks((s) => { s.patterns[0].channels['1A'][0].colour = 'red'; })).toBe(true);
    expect(breaks((s) => { s.patterns[0].channels['1A'][1] = {}; })).toBe(true);
    expect(breaks((s) => { s.patterns[0].channels['1A'][0].envelope = { shape: 0, period: 10 }; })).toBe(true);
    expect(breaks((s) => { s.patterns[0].channels['1A'][0].effects = [{ type: 'wobble' }]; })).toBe(true);
    expect(breaks((s) => { s.patterns[0].channels['1A'][0].effects = [{ type: 'speed' }]; })).toBe(true);
    expect(breaks((s) => { s.samples[0].loop = 4; })).toBe(true);
    expect(breaks((s) => { s.samples[0].frames[0].volume = 16; })).toBe(true);
    expect(breaks((s) => { s.samples[0].frames[0].tone = 1; })).toBe(true);
    expect(breaks((s) => { s.ornaments[0] = { name: 'x', loop: 0, steps: [3] }; })).toBe(true);
    expect(breaks((s) => { s.target.machine = 'C64'; })).toBe(true);
    expect(breaks((s) => { s.target.chipType = ['AY', 'AY']; })).toBe(true);
  });
});
