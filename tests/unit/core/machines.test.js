// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: ENG-010, ENG-011, ENG-012, ENG-013. The one table of machines
// (docs/design/machines.md): every list of machines comes from it, the
// release-1 rows are live and the others are in it marked for later and
// not offered; each row has its chip, chip clock, processor, frame rate,
// chip count and sample ports (ENG-013); adding a machine is adding a row,
// and it then appears in every list.
'use strict';
const heldSong = (s) => require('../../helpers/song-held.js').held(global.App.core, s);
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/export-model.js');
load('src/ui/settings-model.js');
const core = App.core;
const machines = core.machines;
const model = App.ui.exportModel;
const settings = App.ui.settingsModel;

describe('the table (machines.md section 2)', () => {
  // The Atari ST is a row of data, not live (D0k, 12 December 2026; ENG-016).
  it('the 128K, the +2A/+3, the Pentagon, the Next, the CPC, the MSX and the Atari ST, in that order', () => {
    expect(machines.all().map((m) => m.id)).toEqual(['ZX128', 'ZX2A', 'PENTAGON', 'NEXT', 'CPC', 'MSX', 'ATARI_ST']);
  });

  it('release 1 is live; the Next (1.1), the CPC and the MSX are marked for later and not offered', () => {
    const live = machines.all().filter((m) => m.live).map((m) => m.id);
    expect(live).toEqual(['ZX128', 'ZX2A', 'PENTAGON']);
    expect(machines.machine('NEXT').release).toBe('1.1');
    expect(machines.machine('CPC').release).toBe('later');
    expect(machines.machine('MSX').release).toBe('later');
    expect(machines.machine('ATARI_ST').release).toBe('later');
    // The +2A/+3 plays as the 128K and is listed under it.
    expect(machines.machine('ZX2A').as).toBe('ZX128');
    expect(machines.listed().map((m) => m.id)).toEqual(['ZX128', 'PENTAGON']);
  });

  it('the live rows take the chip clock and frame rate the sound engine uses', () => {
    for (const id of ['ZX128', 'PENTAGON']) {
      const m = machines.machine(id);
      expect(m.chipClock).toBe(core.CLOCKS[id]);
      expect(m.frameRate).toBe(core.frameRate(id));
      expect(m.cpuClock).toBe(core.FRAME_TIMING[id].cpuClock);
    }
    expect(machines.machine('ZX2A').chipClock).toBe(core.CLOCKS.ZX128);
    expect(machines.machine('CPC').chipClock).toBe(1000000);
    expect(machines.machine('CPC').frameRate).toBe(50.08);
    expect(machines.machine('MSX').chipClock).toBe(1789772.5);
    expect(machines.machine('MSX').frameRate).toBe(59.94);
  });

  it('every row has its chip, processor, chip count and sample ports (ENG-013)', () => {
    for (const m of machines.all()) {
      expect(typeof m.chip, m.id).toBe('string');
      // Every row a Z80 but the Atari ST's 68000.
      expect(m.processor, m.id).toBe(m.id === 'ATARI_ST' ? '68000' : 'Z80');
      expect(m.chips, m.id).toBeGreaterThan(0);
      expect(m.chipsMost, m.id).toBeGreaterThan(m.chips - 1);
      expect(Array.isArray(m.dacPorts), m.id).toBe(true);
    }
    expect(machines.machine('NEXT').chips).toBe(3);
    expect(machines.machine('ZX128').chipsMost).toBe(2);
    expect(machines.machine('NEXT').dacPorts).toContain('Next DAC');
  });
});

describe('every list comes from the table (machines.md sections 1 and 4)', () => {
  it('the Export dialog\'s targets are the listed machines, then PC', () => {
    expect(model.TARGETS.map((x) => x.id)).toEqual(['ZX128', 'PENTAGON', 'PC']);
  });

  it('a machine added to the table appears in the Export targets, Made for and Files to export, with nothing else changed', () => {
    machines.add({ id: 'TESTBOX', name: 'Test box', release: '1', live: true, chip: 'AY-3-8912', chipClock: 1773400, processor: 'Z80',
      cpuClock: 3546900, frameRate: 50, exportName: 'export.target.128k', files: ['tap', 'wav'] });
    try {
      expect(model.TARGETS.map((x) => x.id)).toEqual(['ZX128', 'PENTAGON', 'TESTBOX', 'PC']);
      expect(settings.madeForChoices().map((x) => x.id)).toEqual(['ZX128', 'PENTAGON', 'TESTBOX']);
      expect(settings.fileRows().map((x) => x.id)).toEqual(['ZX128', 'PENTAGON', 'TESTBOX', 'PC']);
      expect(settings.fileRows().find((x) => x.id === 'TESTBOX').files).toEqual(['project', 'tap', 'wav']) // the Project file first in every row (import-export.md 12.2 point 5);
      expect(Object.keys(model.cleanFilesSetting(null).files)).toEqual(['ZX128', 'PENTAGON', 'TESTBOX', 'PC']);
    } finally {
      machines.remove('TESTBOX');
    }
    expect(model.TARGETS.map((x) => x.id)).toEqual(['ZX128', 'PENTAGON', 'PC']);
  });
});

describe('the song, the planner, Share and the .asm header read the table too', () => {
  for (const f of ['src/formats/stream.js', 'src/formats/compact.js', 'src/players/index.js', 'src/players/game-bin.js',
    'src/players/game-asm.js', 'src/formats/game.js', 'src/ui/strings-export-en.js', 'src/ui/strings-share-en.js', 'src/ui/share-model.js']) load(f);
  const share = App.ui.shareModel;
  const t = (id, v) => App.ui.t(id, v);
  const song = (machine) => {
    const s = core.createSong({ rows: 8, speed: 3, target: { machine } });
    s.samples = [{ name: '', loop: 0, frames: [{ tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 }] }];
    s.patterns[0].channels['1A'][0] = { note: 60, sample: 0 };
    require('../../helpers/song-held.js').held(global.App.core, s);
    return s;
  };
  const header = (s) => App.formats.writeGameAsm(App.formats.buildGame(s, {}), { t }).split('\n').find((l) => /Made for the/.test(l));

  it('a machine added to the table is a song target with its own clock and chips, planned at the reference timing when it has none of its own', () => {
    machines.add({ id: 'TESTBOX', name: 'Test box', release: '1', live: true, chip: 'AY-3-8912', chipClock: 1773400, processor: 'Z80',
      cpuClock: 3546900, frameRate: 50, chips: 1, exportName: 'export.target.pentagon', files: ['tap', 'wav'] });
    try {
      const s = song('TESTBOX');
      expect([s.target.machine, s.target.clock, s.target.chips]).toEqual(['TESTBOX', 1773400, 1]);
      expect(core.validateSong(heldSong(s)).ok).toBe(true);
      expect(core.blockPlan(s, 0, 3).machine).toBe(machines.listed()[0].id);
      expect(share.machineOf(s)).toBe('TESTBOX');
      expect(share.steps('TESTBOX')).toEqual(share.steps(machines.listed()[0].id));
    } finally {
      machines.remove('TESTBOX');
    }
    expect(() => song('TESTBOX')).toThrow();
    expect(core.validateSong(Object.assign(song('ZX128'), { target: Object.assign(song('ZX128').target, { machine: 'TESTBOX' }) })).ok).toBe(false);
  });

  it('the release-1 rows keep what they had: the Pentagon plans, shares and is named as itself, the Next has three chips at the 128K clock', () => {
    expect(core.blockPlan(song('PENTAGON'), 0, 3).machine).toBe('PENTAGON');
    expect(core.blockPlan(song('ZX128'), 0, 3).machine).toBe('ZX128');
    expect(share.machineOf(song('PENTAGON'))).toBe('PENTAGON');
    expect(share.steps('PENTAGON').emulator[1]).toBe(t('share.onto.emulator.2.PENTAGON'));
    expect(header(song('PENTAGON'))).toContain(t('export.target.pentagon'));
    expect(header(song('ZX128'))).toContain(t('export.target.128k'));
    const next = song('NEXT');
    expect([next.target.clock, next.target.chips]).toEqual([core.CLOCKS.ZX128, 3]);
    expect(() => song('CPC')).toThrow();
    expect(() => song('ZX2A')).toThrow();
  });

  it('each row has its frame length in T-states: the live rows the engine\'s own, an added row its clock over its frame rate', () => {
    expect(machines.machine('ZX128').frameT).toBe(core.FRAME_TIMING.ZX128.tstates);
    expect(machines.machine('PENTAGON').frameT).toBe(core.FRAME_TIMING.PENTAGON.tstates);
    expect(machines.machine('ZX2A').frameT).toBe(core.FRAME_TIMING.ZX128.tstates);
    machines.add({ id: 'TESTBOX', name: 'Test box', release: '1', live: true, chip: 'AY-3-8912', chipClock: 1773400, processor: 'Z80',
      cpuClock: 3546900, frameRate: 50 });
    try {
      expect(machines.machine('TESTBOX').frameT).toBe(70938);
      expect(core.frameRate('TESTBOX')).toBe(50);
    } finally {
      machines.remove('TESTBOX');
    }
  });

  it('a machine added to the table that names the Spectrum pipeline builds: the Spectrum file, the game build and the .tap, timed by its row', () => {
    load('src/formats/tap.js');
    machines.add({ id: 'TESTBOX', name: 'Test box', release: '1', live: true, pipeline: 'spectrum', chip: 'AY-3-8912', chipClock: 1773400, processor: 'Z80',
      cpuClock: 3546900, frameRate: 50 });
    try {
      const s = song('TESTBOX');
      const sp = App.formats.buildSpectrum(s, {});
      expect(sp.ok, sp.error).toBe(true);
      const g = App.formats.buildGame(s, {});
      expect(g.ok, g.error).toBe(true);
      const tap = App.formats.exportTap(s, { name: 'x' });
      expect(tap.ok, tap.error).toBe(true);
      // Built for the 128K from the same song, the code is the same: the
      // timing only decides what is checked, not what is written.
      expect(Array.from(App.formats.buildSpectrum(s, { target: 'ZX128' }).code)).toEqual(Array.from(sp.code));
    } finally {
      machines.remove('TESTBOX');
    }
  });

  it('a machine the players do not serve is refused in a sentence naming the table\'s machines', () => {
    const before = 'This export is for the ZX Spectrum 128K and the Pentagon.';
    expect(App.formats.buildSpectrum(song('NEXT'), {}).error).toBe(before);
    expect(App.formats.buildGame(song('NEXT'), {}).error).toBe(before);
    expect(App.formats.buildSpectrum(song('NEXT'), {}).id).toBe('export.spectrum.machine');
    machines.add({ id: 'TESTBOX', name: 'Test box', release: '1', live: true, pipeline: 'spectrum', chip: 'AY-3-8912', chipClock: 1773400, processor: 'Z80',
      cpuClock: 3546900, frameRate: 50 });
    try {
      const r = App.formats.buildSpectrum(song('NEXT'), {});
      expect(r.error).toBe('This export is for the ZX Spectrum 128K, the Pentagon and the Test box.');
      expect(r.values.machines).toEqual(['ZX128', 'PENTAGON', 'TESTBOX']);
    } finally {
      machines.remove('TESTBOX');
    }
  });

  it('the files named in the ruling hold no machine id of their own beyond the table', () => {
    const { readFileSync } = require('node:fs');
    for (const f of ['src/core/song.js', 'src/core/parts.js', 'src/ui/share-model.js']) {
      const code = readFileSync(f, 'utf8').split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
      expect(code.match(/'(ZX128|PENTAGON|NEXT)'/g), f).toBe(null);
    }
    const game = readFileSync('src/formats/game.js', 'utf8');
    expect(/export\.target\.(pentagon|128k)/.test(game)).toBe(false);
  });
});
