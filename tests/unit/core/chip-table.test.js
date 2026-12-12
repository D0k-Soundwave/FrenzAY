// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: ENG-016, ENG-001. The chip table (the foundation's chip profile): a
// chip described by data, one row per chip.
//   Two live rows, the AY-3-8912 and the YM2149, under the song's own two
//     words AY and YM, so every saved file reads as before; their numbers
//     are the ones the engine, volume.js and the checks used before the
//     table: the engine's two level tables and the 3 dB a step curve, moved
//     and not changed (the values below are copied from the code as it was).
//   Further rows are data only, not live and not playable, and every figure
//     in them is tagged M, P, C or A with its source.
//   A row has a kind, and the fields of its kind are grouped under the
//     kind's name, so a chip outside the AY and YM family can be added as
//     another kind without taking the AY fields.
//   A machine row's chips point at chip rows by id; an unknown id is refused.
//   The engine, volume.js and the checks read the table: no source file
//   tests a chip by the two words AY and YM.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/core/chips.js');
load('src/core/machines.js');
load('src/core/volume.js');
load('src/core/song.js');
load('src/engine/ayumi.js');
load('src/engine/render.js');
const core = App.core;
const chips = core.chips;
const machines = core.machines;
const ROOT = path.resolve(__dirname, '..', '..', '..');

// The engine's level tables as they were in src/engine/ayumi.js before the
// chip table (ayumi, MIT, Peter Sovietov): 32 steps each.
const AY_WAS = [
  0.0, 0.0,
  0.00999465934234, 0.00999465934234,
  0.0144502937362, 0.0144502937362,
  0.0210574502174, 0.0210574502174,
  0.0307011520562, 0.0307011520562,
  0.0455481803616, 0.0455481803616,
  0.0644998855573, 0.0644998855573,
  0.107362478065, 0.107362478065,
  0.126588845655, 0.126588845655,
  0.20498970016, 0.20498970016,
  0.292210269322, 0.292210269322,
  0.372838941024, 0.372838941024,
  0.492530708782, 0.492530708782,
  0.635324635691, 0.635324635691,
  0.805584802014, 0.805584802014,
  1.0, 1.0
];
const YM_WAS = [
  0.0, 0.0,
  0.00465400167849, 0.00772106507973,
  0.0109559777218, 0.0139620050355,
  0.0169985503929, 0.0200198367285,
  0.024368657969, 0.029694056611,
  0.0350652323186, 0.0403906309606,
  0.0485389486534, 0.0583352407111,
  0.0680552376593, 0.0777752346075,
  0.0925154497597, 0.111085679408,
  0.129747463188, 0.148485542077,
  0.17666895552, 0.211551079576,
  0.246387426566, 0.281101701381,
  0.333730067903, 0.400427252613,
  0.467383840696, 0.53443198291,
  0.635172045472, 0.75800717174,
  0.879926756695, 1.0
];
// volume.js's curve as it was: 16 levels, 3 dB a step, level 15 full.
const CURVE_WAS = { top: 15, dbPerStep: 3 };
const NOT_LIVE = ['AY-3-8910', 'AY-3-8913', 'AY8930', 'YM3439', 'YM2203-SSG'];

describe('the two live rows are today\'s chips, value for value', () => {
  it('the live rows are AY and YM, the song\'s own words, in that order', () => {
    expect(chips.live().map((r) => r.id)).toEqual(['AY', 'YM']);
    expect(chips.chip('AY').name).toBe('AY-3-8912');
    expect(chips.chip('YM').name).toBe('YM2149');
    expect(chips.reference().id).toBe('AY');
  });

  it('their level tables are the engine\'s two tables, unchanged', () => {
    expect(Array.from(chips.chip('AY').ay.levels.table)).toEqual(AY_WAS);
    expect(Array.from(chips.chip('YM').ay.levels.table)).toEqual(YM_WAS);
    for (let i = 0; i < 32; i++) {
      expect(Object.is(chips.chip('AY').ay.levels.table[i], AY_WAS[i]), 'AY ' + i).toBe(true);
      expect(Object.is(chips.chip('YM').ay.levels.table[i], YM_WAS[i]), 'YM ' + i).toBe(true);
    }
  });

  it('their import curve is volume.js\'s 3 dB a step, unchanged', () => {
    for (const id of ['AY', 'YM']) {
      const l = chips.chip(id).ay.levels;
      expect(l.fixed).toBe(16);
      expect({ top: l.curve.top, dbPerStep: l.curve.dbPerStep }, id).toEqual(CURVE_WAS);
    }
    expect(core.MAX_LEVEL).toBe(15);
  });

  it('the engine plays each live row from its own table', () => {
    for (const [id, was] of [['AY', AY_WAS], ['YM', YM_WAS]]) {
      const chip = new App.engine.Ayumi({ clock: 1773400, sampleRate: 44100, type: id });
      expect(Array.from(chip.dacTable), id).toEqual(was);
    }
    expect(Array.from(new App.engine.Ayumi({ clock: 1773400, sampleRate: 44100 }).dacTable)).toEqual(AY_WAS);
  });

  it('the live rows hold today\'s fixed behaviour as data', () => {
    for (const id of ['AY', 'YM']) {
      const a = chips.chip(id).ay;
      expect(a.periods, id).toEqual({ tone: 12, noise: 5, envelope: 16 });
      expect(a.noise, id).toEqual({ bits: 17, taps: [16, 13] });
      expect(a.periodZero, id).toBe(1);
      expect(a.shapeWrite, id).toBe('restarts');
      expect(a.registers, id).toBe('standard');
      expect(chips.chip(id).channels, id).toBe(3);
    }
    expect(chips.chip('AY').ay.envelope.steps).toBe(16);
    expect(chips.chip('YM').ay.envelope.steps).toBe(32);
  });
});

describe('further rows are data only, each figure tagged', () => {
  // Every number in a row, by its path ('ay.levels.fixed', 'clock.min').
  const numbers = (v, at, out) => {
    if (typeof v === 'number') out.push(at);
    else if (Array.isArray(v) || ArrayBuffer.isView(v)) Array.from(v).forEach((x, i) => numbers(x, at ? at + '.' + i : String(i), out));
    else if (v && typeof v === 'object') Object.keys(v).forEach((k) => { if (k !== 'figures') numbers(v[k], at ? at + '.' + k : k, out); });
    return out;
  };
  const tagOf = (row, at) => {
    const parts = at.split('.');
    for (let n = parts.length; n > 0; n--) {
      const t = row.figures && row.figures[parts.slice(0, n).join('.')];
      if (t) return t;
    }
    return null;
  };

  it('the 8910, 8913, AY8930, YM3439 and the YM2203\'s SSG are rows, not live and not playable', () => {
    for (const id of NOT_LIVE) {
      const r = chips.chip(id);
      expect(r !== null, id).toBe(true);
      expect(r.live, id).toBe(false);
      expect(chips.playable(id), id).toBe(false);
    }
    expect(chips.playable('AY')).toBe(true);
    expect(chips.playable('YM')).toBe(true);
    expect(chips.playable('NOPE')).toBe(false);
  });

  it('every number of every row carries M, P, C or A and a source', () => {
    for (const r of chips.all()) {
      for (const at of numbers(r, '', [])) {
        const tag = tagOf(r, at);
        expect(tag !== null && /^[MPCA]: \S/.test(tag), r.id + ' ' + at + ' ' + tag).toBe(true);
      }
    }
  });

  it('an empty field of a row not live is tagged A, not filled with a guess', () => {
    for (const id of NOT_LIVE) {
      const r = chips.chip(id);
      const empty = [];
      const walk = (v, at) => {
        if (v === null) empty.push(at);
        else if (v && typeof v === 'object' && !Array.isArray(v)) Object.keys(v).forEach((k) => { if (k !== 'figures') walk(v[k], at ? at + '.' + k : k); });
      };
      walk(r, '');
      for (const at of empty) {
        const tag = tagOf(r, at);
        expect(tag !== null && /^A: \S/.test(tag), id + ' ' + at + ' ' + tag).toBe(true);
      }
    }
  });

  it('no tag names a field the row does not have', () => {
    const has = (row, at) => at.split('.').reduce((v, k) => (v !== undefined && v !== null && Object.prototype.hasOwnProperty.call(v, k) ? v[k] : undefined), row);
    for (const r of chips.all()) {
      for (const at of Object.keys(r.figures)) expect(has(r, at) !== undefined, r.id + ' ' + at).toBe(true);
    }
  });
});

describe('a chip has a kind, and its kind\'s fields are its own', () => {
  it('every row names its kind and holds its kind\'s fields under the kind\'s name', () => {
    for (const r of chips.all()) {
      expect(typeof r.kind === 'string' && r.kind.length > 0, r.id).toBe(true);
      expect(r[r.kind] !== null && typeof r[r.kind] === 'object', r.id).toBe(true);
    }
  });

  it('a chip of another kind can be added without the AY fields, and is not playable', () => {
    chips.add({ id: 'TESTSAA', kind: 'saa', name: 'Test chip of another kind', channels: 6, saa: { voices: 6 },
      figures: { channels: 'A: a test row', 'saa.voices': 'A: a test row' } });
    try {
      const r = chips.chip('TESTSAA');
      expect(r.kind).toBe('saa');
      expect(r.ay).toBe(undefined);
      expect(r.saa.voices).toBe(6);
      expect(chips.playable('TESTSAA')).toBe(false);
    } finally {
      chips.remove('TESTSAA');
    }
    expect(chips.chip('TESTSAA')).toBe(null);
  });

  it('a row needs an id and a kind, and is listed once', () => {
    expect(() => chips.add({ kind: 'ay' })).toThrow(TypeError);
    expect(() => chips.add({ id: 'NOKIND' })).toThrow(TypeError);
    expect(() => chips.add({ id: 'AY', kind: 'ay', ay: {} })).toThrow(Error);
  });

  it('no row of another kind is in the table as shipped', () => {
    for (const r of chips.all()) expect(r.kind, r.id).toBe('ay');
  });
});

describe('a machine\'s chips point at chip rows by id', () => {
  it('every chip of every machine row resolves to a chip row', () => {
    for (const m of machines.all()) {
      for (const c of m.chipList) {
        expect(chips.chip(c.chip) !== null, m.id + ' ' + c.chip).toBe(true);
        for (const alt of c.modes || []) expect(chips.chip(alt) !== null, m.id + ' ' + alt).toBe(true);
      }
    }
  });

  it('the live machines point at the live AY row; the Atari ST at the YM row', () => {
    expect(machines.machine('ZX128').chipList[0].chip).toBe('AY');
    expect(machines.machine('ZX2A').chipList[0].chip).toBe('AY');
    expect(machines.machine('PENTAGON').chipList[0].chip).toBe('AY');
    expect(machines.machine('ATARI_ST').chipList[0].chip).toBe('YM');
    expect(machines.machine('NEXT').chipList[0].modes).toEqual(['AY', 'YM']);
  });

  it('a machine row naming an unknown chip is refused', () => {
    expect(() => machines.add({ id: 'BADCHIP', name: 'Bad', release: 'later', chip: 'NOPE', chipClock: 1000000, processor: 'Z80', cpuClock: 3500000 })).toThrow(RangeError);
    expect(() => machines.add({ id: 'BADCHIP', name: 'Bad', release: 'later', chip: 'AY-3-8912', chipList: [{ chip: 'NOPE', clock: null }],
      processor: 'Z80', cpuClock: 3500000 })).toThrow(RangeError);
    expect(machines.machine('BADCHIP')).toBe(null);
    expect(() => chips.need('NOPE')).toThrow(RangeError);
  });

  it('a machine row may name its chip by the chip\'s name; it is held by id', () => {
    machines.add({ id: 'NAMEDCHIP', name: 'Named', release: 'later', chip: 'AY-3-8912', chipClock: 1000000, processor: 'Z80', cpuClock: 3500000, frameRate: 50 });
    try {
      expect(machines.machine('NAMEDCHIP').chipList).toEqual([{ chip: 'AY', clock: 1000000 }]);
    } finally {
      machines.remove('NAMEDCHIP');
    }
  });
});

describe('only live chips play; saved words read as before', () => {
  it('a song holds AY and YM as before, and no chip that is not live', () => {
    const song = core.createSong({ rows: 1 });
    expect(song.target.chipType).toEqual(['AY']);
    expect(core.validateSong(song).ok).toBe(true);
    song.target.chipType = ['YM'];
    expect(core.validateSong(song).ok).toBe(true);
    for (const id of NOT_LIVE.concat(['NOPE'])) {
      song.target.chipType = [id];
      expect(core.validateSong(song).ok, id).toBe(false);
    }
  });

  it('the engine refuses a chip that is not live', () => {
    for (const id of NOT_LIVE.concat(['NOPE'])) {
      expect(() => new App.engine.Ayumi({ clock: 1773400, sampleRate: 44100, type: id }), id).toThrow(RangeError);
      expect(() => App.engine.mixerOptions({ clock: 1773400, sampleRate: 44100, chipType: id }, 1), id).toThrow(RangeError);
    }
  });
});

describe('the engine, volume.js and the checks read the table', () => {
  // The foundation study's pattern for a chip kind tested as the two words.
  const WORD_TEST = /===\s*'YM'|!==\s*'YM'|===\s*'AY'|!==\s*'AY'|'AY'\s*\|\s*'YM'/;
  const SKIP = [/players[\\/]sources\.js$/, /players[\\/].*-bin\.js$/, /players[\\/]game-asm\.js$/, /ui[\\/]strings.*\.js$/, /ui[\\/]help[\\/]/,
    /ui[\\/]notices-data\.js$/, /ui[\\/]gpl-data\.js$/];
  const walk = (dir, out) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p, out);
      else if (/\.js$/.test(e.name) && !SKIP.some((re) => re.test(p))) out.push(p);
    }
    return out;
  };

  it('no source file tests a chip by the words AY and YM', () => {
    const found = [];
    for (const f of walk(path.join(ROOT, 'src'), [])) {
      fs.readFileSync(f, 'utf8').split(/\r?\n/).forEach((line, i) => { if (WORD_TEST.test(line)) found.push(path.relative(ROOT, f) + ':' + (i + 1)); });
    }
    expect(found).toEqual([]);
  });

  it('each level table is written once, in the chip table', () => {
    const where = (value) => walk(path.join(ROOT, 'src'), []).filter((f) => fs.readFileSync(f, 'utf8').includes(value)).map((f) => path.relative(ROOT, f).replace(/\\/g, '/'));
    expect(where('0.00999465934234')).toEqual(['src/core/chips.js']);
    expect(where('0.00465400167849')).toEqual(['src/core/chips.js']);
  });

  it('volume.js keeps no curve of its own', () => {
    const text = fs.readFileSync(path.join(ROOT, 'src/core/volume.js'), 'utf8');
    expect(/MAX_LEVEL\s*=\s*15|DB_PER_STEP\s*=\s*3/.test(text)).toBe(false);
  });
});
