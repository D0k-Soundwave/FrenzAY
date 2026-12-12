// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: ENG-016, ENG-010, ENG-011, ENG-012, ENG-013. The machine table,
// finished (the foundation's machine profile): one list of machines, and
// one row holds everything the app needs to know about a machine.
//   One list: the chip clocks (core.CLOCKS) and the frame timing
//     (core.FRAME_TIMING) are read-outs of the table, with the same numbers
//     as before; no other file keeps a list of machines.
//   No default files: each row lists its own files and containers; a row
//     added with none has none (it was given the Spectrum's).
//   Each row names its export pipeline; the Spectrum exporter serves the
//     live rows that name it, and refuses any other.
//   Every figure of every row as shipped is tagged M, P, C or A with its
//     source (the figure provenance rule), the rows not offered most of all.
//   The Atari ST is a row of data (68000, 2 MHz chip clock), not live; the
//     DivMMC and DivIDE are storage add-ons a Spectrum or Pentagon row may
//     have, as data only.
//   Every look-up of a machine or a clock by name goes through the table.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/core/machines.js');
load('src/core/tuning.js');
load('src/core/song.js');
load('src/formats/compact.js');
load('src/formats/spectrum.js');
load('src/formats/game.js');
const core = App.core;
const machines = core.machines;
const ROOT = path.resolve(__dirname, '..', '..', '..');

// The rows as shipped, read before any test adds one.
const SHIPPED = machines.all().map((r) => r.id);

describe('one list: the clocks and the frame timing are read-outs of the table', () => {
  it('the chip clocks are the same numbers as before, from the rows', () => {
    expect(core.CLOCKS.ZX128).toBe(1773400);
    expect(core.CLOCKS.PENTAGON).toBe(1750000);
    expect(core.CLOCKS.ATARI_ST).toBe(2000000);
    for (const id of Object.keys(core.CLOCKS)) expect(core.CLOCKS[id], id).toBe(machines.machine(id).chipClock);
  });

  it('every row with a chip clock of its own is in the clocks; a row that plays as another is listed under it', () => {
    const own = machines.all().filter((r) => !r.as && r.chipClock > 0).map((r) => r.id);
    expect(Object.keys(core.CLOCKS)).toEqual(own);
    expect(core.CLOCKS.ZX2A).toBe(undefined);
  });

  it('the frame timing is the same numbers as before, from the rows that have their own', () => {
    expect(core.FRAME_TIMING.ZX128).toEqual({ cpuClock: 3546900, tstates: 70908 });
    expect(core.FRAME_TIMING.PENTAGON).toEqual({ cpuClock: 3500000, tstates: 71680 });
    expect(core.FRAME_TIMING.NEXT).toEqual({ cpuClock: 3546900, tstates: 70908 });
    expect(Object.keys(core.FRAME_TIMING)).toEqual(['ZX128', 'PENTAGON', 'NEXT']);
    for (const id of Object.keys(core.FRAME_TIMING)) {
      const f = machines.machine(id).frame;
      expect(core.FRAME_TIMING[id], id).toEqual({ cpuClock: f.cpuClock, tstates: f.tstates });
    }
    expect(core.frameRate('ZX128')).toBe(3546900 / 70908);
    expect(core.frameRate('PENTAGON')).toBe(3500000 / 71680);
    expect(core.frameRate('ZX2A')).toBe(3546900 / 70908);
    expect(core.frameRate('NEXT')).toBe(3546900 / 70908);
    expect(core.frameRate('CPC')).toBe(50.08);
    expect(() => core.frameRate('NOSUCH')).toThrow();
  });

  it('a row added to the table is in the read-outs, and goes with it', () => {
    machines.add({ id: 'TESTBOX', name: 'Test box', release: '1', live: true, chip: 'AY-3-8912', chipClock: 1700000, processor: 'Z80',
      cpuClock: 3400000, frameRate: 50, frame: { by: 'screen', cpuClock: 3400000, tstates: 68000 } });
    try {
      expect(core.CLOCKS.TESTBOX).toBe(1700000);
      expect(core.FRAME_TIMING.TESTBOX).toEqual({ cpuClock: 3400000, tstates: 68000 });
      expect(core.frameRate('TESTBOX')).toBe(50);
    } finally {
      machines.remove('TESTBOX');
    }
    expect(core.CLOCKS.TESTBOX).toBe(undefined);
    expect(core.FRAME_TIMING.TESTBOX).toBe(undefined);
  });

  it('no other source file keeps a clock or a frame length of a machine as a list', () => {
    const tuning = fs.readFileSync(path.join(ROOT, 'src/core/tuning.js'), 'utf8');
    for (const n of ['1773400', '1750000', '2000000', '3546900', '70908', '71680']) expect(tuning.indexOf(n), n).toBe(-1);
  });
});

describe('no default files: each row lists its own', () => {
  it('every row as shipped names its own files and containers', () => {
    for (const r of machines.all()) {
      expect(Array.isArray(r.files), r.id).toBe(true);
      expect(Array.isArray(r.containers), r.id).toBe(true);
    }
    for (const id of ['ZX128', 'ZX2A', 'PENTAGON']) {
      expect(machines.machine(id).files, id).toEqual(['tap', 'tzx', 'pt3', 'asm', 'wav', 'xay']);
      expect(machines.machine(id).containers, id).toEqual(['tap', 'tzx']);
    }
    // A row not offered has nothing to tick: no Spectrum tape on a CPC.
    for (const id of ['NEXT', 'CPC', 'MSX', 'ATARI_ST']) expect(machines.machine(id).files, id).toEqual([]);
    expect(machines.machine('CPC').containers).not.toContain('tap');
  });

  it('a row added with no files has none, not the Spectrum\'s', () => {
    machines.add({ id: 'TESTBOX', name: 'Test box', release: 'later', chip: 'AY-3-8912', chipClock: 1773400, processor: 'Z80', cpuClock: 3546900, frameRate: 50 });
    try {
      expect(machines.machine('TESTBOX').files).toEqual([]);
      expect(machines.machine('TESTBOX').containers).toEqual([]);
    } finally {
      machines.remove('TESTBOX');
    }
  });
});

describe('each row names its export pipeline', () => {
  it('every row names one; the live rows name the Spectrum\'s, and every other row its own', () => {
    for (const r of machines.all()) expect(typeof r.pipeline === 'string' && r.pipeline.length > 0, r.id).toBe(true);
    for (const id of ['ZX128', 'ZX2A', 'PENTAGON']) expect(machines.machine(id).pipeline, id).toBe('spectrum');
    for (const id of ['NEXT', 'CPC', 'MSX', 'ATARI_ST']) expect(machines.machine(id).pipeline, id).not.toBe('spectrum');
  });

  it('the pipeline look-up gives the rows a pipeline serves, live and listed', () => {
    expect(machines.servedBy('spectrum').map((r) => r.id)).toEqual(['ZX128', 'PENTAGON']);
    expect(machines.servedBy('cpc')).toEqual([]);
    expect(machines.pipelineOf('ZX2A')).toBe('spectrum');
    expect(machines.pipelineOf('ATARI_ST')).toBe('atari-st');
    expect(machines.pipelineOf('NOSUCH')).toBe(null);
  });

  it('the Spectrum exporter serves the rows that name it, and refuses a live row that names another', () => {
    expect(App.formats.servesMachine('ZX128')).toBe(true);
    expect(App.formats.servesMachine('PENTAGON')).toBe(true);
    for (const id of ['NEXT', 'CPC', 'MSX', 'ATARI_ST', 'NOSUCH']) expect(App.formats.servesMachine(id), id).toBe(false);
    machines.add({ id: 'OTHERBOX', name: 'Other box', release: '1', live: true, pipeline: 'other', chip: 'AY-3-8912', chipClock: 1773400,
      processor: 'Z80', cpuClock: 3546900, frameRate: 50, exportName: 'export.target.128k', files: ['wav'] });
    try {
      expect(App.formats.servesMachine('OTHERBOX')).toBe(false);
      const s = core.createSong({ rows: 4, speed: 3, target: { machine: 'OTHERBOX' } });
      const r = App.formats.buildSpectrum(s, {});
      expect(r.ok).toBe(false);
      expect(r.id).toBe('export.spectrum.machine');
      expect(r.values.machines).toEqual(['ZX128', 'PENTAGON']);
    } finally {
      machines.remove('OTHERBOX');
    }
  });
});

describe('every figure is tagged with where it came from', () => {
  // Every number in a row, by its path ('frame.tstates', 'chipList.0.clock').
  const numbers = (v, at, out) => {
    if (typeof v === 'number') out.push(at);
    else if (Array.isArray(v)) v.forEach((x, i) => numbers(x, at ? at + '.' + i : String(i), out));
    else if (v && typeof v === 'object') Object.keys(v).forEach((k) => { if (k !== 'figures') numbers(v[k], at ? at + '.' + k : k, out); });
    return out;
  };
  // A figure is tagged where its own path, or a path holding it, has a tag.
  const tagOf = (row, at) => {
    const parts = at.split('.');
    for (let n = parts.length; n > 0; n--) {
      const t = row.figures && row.figures[parts.slice(0, n).join('.')];
      if (t) return t;
    }
    return null;
  };

  it('every number of every row as shipped carries M, P, C or A and a source; the rows not offered all the more', () => {
    for (const id of SHIPPED) {
      const row = machines.machine(id);
      const found = numbers(row, '', []);
      expect(found.length > 0, id).toBe(true);
      for (const at of found) {
        const tag = tagOf(row, at);
        expect(tag !== null && /^[MPCA]: \S/.test(tag), id + ' ' + at + ' ' + tag).toBe(true);
      }
    }
  });

  it('no tag names a figure the row does not hold', () => {
    for (const id of SHIPPED) {
      const row = machines.machine(id);
      const found = numbers(row, '', []);
      for (const at of Object.keys(row.figures)) {
        expect(found.some((f) => f === at || f.indexOf(at + '.') === 0), id + ' ' + at).toBe(true);
      }
    }
  });
});

describe('the section 2 fields, on every row', () => {
  it('each row holds its processor, chips, chip access, frame, timers, stereo, output, settings registers, memory, formats and storage', () => {
    for (const r of machines.all()) {
      for (const k of ['pipeline', 'processor', 'cpuClock', 'chipList', 'chipAddOns', 'chipAccess', 'timers', 'dacPorts', 'stereo',
        'output', 'settingsRegisters', 'memory', 'containers', 'files', 'formats', 'players', 'storage', 'figures']) {
        expect(Object.prototype.hasOwnProperty.call(r, k), r.id + ' ' + k).toBe(true);
      }
      expect(Array.isArray(r.chipList), r.id).toBe(true);
    }
  });

  it('the live rows hold today\'s values', () => {
    const z = machines.machine('ZX128');
    // The chips point at the chip table by id (core/chips.js); the machine's own word for its chip stays.
    expect(z.chipList).toEqual([{ chip: 'AY', clock: 1773400 }]);
    expect(z.chip).toBe('AY-3-8912');
    expect(z.chipAccess).toEqual({ by: 'ports', select: 0xFFFD, write: 0xBFFD, read: 0xFFFD });
    expect(z.frame).toEqual({ by: 'screen', cpuClock: 3546900, tstates: 70908 });
    expect(z.timers).toEqual([]);
    expect(z.stereo).toBe('song');
    expect(z.output).toEqual({ lowPassHz: 10000 });
    expect(z.settingsRegisters).toEqual([]);
    expect(z.memory.ram).toBe(131072);
    expect(z.contendedFrom).toBe(14361);
    expect(z.formats).toEqual(['xay']);
    expect(z.players).toEqual(['compact', 'stream']);
    expect(machines.machine('PENTAGON').chipList).toEqual([{ chip: 'AY', clock: 1750000 }]);
    expect(machines.machine('PENTAGON').chip).toBe('AY-3-8910/8912');
    expect(machines.machine('PENTAGON').frame).toEqual({ by: 'screen', cpuClock: 3500000, tstates: 71680 });
    expect(machines.machine('ZX2A').frame).toBe(null);
  });

  it('the DivMMC and the DivIDE are storage add-ons of the Spectrum and Pentagon rows, as data only', () => {
    for (const id of ['ZX128', 'ZX2A', 'PENTAGON']) expect(machines.machine(id).storage, id).toEqual(['DivMMC', 'DivIDE']);
    for (const id of ['NEXT', 'CPC', 'MSX', 'ATARI_ST']) expect(machines.machine(id).storage, id).toEqual([]);
    // Nothing is played or exported from them: no file of theirs to tick.
    for (const r of machines.all()) for (const f of r.files) expect(/divmmc|divide/i.test(f), r.id + ' ' + f).toBe(false);
  });

  it('the Atari ST is a row of data, with its 68000 and its 2 MHz chip clock, not offered', () => {
    const st = machines.machine('ATARI_ST');
    expect(st.processor).toBe('68000');
    expect(st.chipClock).toBe(2000000);
    expect(st.live).toBe(false);
    expect(st.release).toBe('later');
    expect(machines.listed().map((r) => r.id)).not.toContain('ATARI_ST');
    expect(() => core.createSong({ target: { machine: 'ATARI_ST' } })).toThrow();
  });
});

describe('every look-up of a machine or a clock by name goes through the table', () => {
  // The study's scan patterns: a machine id written as a literal, and a
  // clock looked up by name in core.CLOCKS.
  const files = [];
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.js$/.test(e.name)) files.push(p);
  });
  walk(path.join(ROOT, 'src'));

  it('no source file looks a clock up by name in core.CLOCKS or core.FRAME_TIMING', () => {
    for (const f of files) {
      const rel = path.relative(ROOT, f).replace(/\\/g, '/');
      if (rel === 'src/core/machines.js') continue;
      const hits = fs.readFileSync(f, 'utf8').split(/\r?\n/).filter((l) => /CLOCKS\[|CLOCKS\.[A-Z]|FRAME_TIMING\[|FRAME_TIMING\.[A-Z]/.test(l));
      expect(hits, rel).toEqual([]);
    }
  });
});
