// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: ENG-016, EXP-008, EXP-011. One export pipeline and the player list
// (the foundation's pipeline and player structure):
//   The pipelines are a list with one entry today, 'spectrum'. A machine is
//     exported through the entry its row of the machine table names; a
//     machine naming a pipeline the list does not have is refused, and so
//     is a file its pipeline does not make.
//   The players are a list: each says its processor, the machine family it
//     plays on and how it reaches the chip. Today: the compact and the
//     stream players, Z80, the Spectrum family, ports #FFFD and #BFFD, the
//     same ports as the Spectrum rows of the machine table.
//   For every shipped song on the 128K and the Pentagon, the pipeline picks
//     the same form and the same player as the foundation guard's baseline
//     recorded, for the .tap and for the .asm, and the player it names is
//     one of the list's.
//   The Export dialog and Share ask the list: the Spectrum files are offered
//     for a machine whose pipeline makes them, and Share, which makes its
//     .tap through the dialog's workings, makes none for a machine whose
//     pipeline is not listed.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const G = require('../../helpers/foundation-guard.js');

const songs = G.shippedSongs();
load('src/ui/share-model.js');
const App = globalThis.window.App;
const F = App.formats;
const P = App.players;
const machines = App.core.machines;
const baseline = G.readBaseline();

// Every Spectrum export plays the one complete player (EXP-044).
load('src/formats/mixed.js');

describe('the player list', () => {
  it('holds today\'s players, the compact and the stream, each with its processor, family and chip access', () => {
    expect(P.LIST.map((p) => p.id)).toEqual(['compact', 'stream']);
    const ports = machines.machine('ZX128').chipAccess;
    for (const p of P.LIST) {
      expect(p.processor, p.id).toBe('Z80');
      expect(p.family, p.id).toBe('spectrum');
      expect(p.access.by, p.id).toBe('ports');
      expect(p.access.select, p.id).toBe(0xFFFD);
      expect(p.access.write, p.id).toBe(0xBFFD);
      expect(p.access.select).toBe(ports.select);
      expect(p.access.write).toBe(ports.write);
      expect(Object.isFrozen(p), p.id).toBe(true);
    }
    expect(Object.isFrozen(P.LIST)).toBe(true);
  });

  it('names each player\'s form and its prebuilt players, and every prebuilt one is listed', () => {
    const compact = P.player('compact');
    const stream = P.player('stream');
    expect(compact.form).toBe('compact');
    expect(stream.form).toBe('stream');
    expect(compact.whole).toBe('compact');
    expect(compact.lite).toBe('compactLite');
    expect(stream.whole).toBe('stream');
    expect(stream.lite).toBe(null);
    for (const p of P.LIST) {
      expect(!!P[p.whole], p.whole).toBe(true);
      if (p.lite) expect(!!P[p.lite], p.lite).toBe(true);
    }
    expect(P.player('nosuch')).toBe(null);
  });

  it('finds a player by family and form, and by a prebuilt player\'s name', () => {
    expect(P.forForm('spectrum', 'compact').id).toBe('compact');
    expect(P.forForm('spectrum', 'stream').id).toBe('stream');
    expect(P.forForm('cpc', 'compact')).toBe(null);
    expect(P.listed('spectrum').map((p) => p.id)).toEqual(['compact', 'stream']);
    expect(P.listed('msx')).toEqual([]);
    expect(P.ofBuild('compact').id).toBe('compact');
    expect(P.ofBuild('compactLite').id).toBe('compact');
    expect(P.ofBuild('stream').id).toBe('stream');
    expect(P.ofBuild('nosuch')).toBe(null);
    // No key (the one complete player's build) names no player, though the
    // stream player has no lite build.
    expect(P.ofBuild(null)).toBe(null);
    expect(P.ofBuild(undefined)).toBe(null);
  });

  it('the Spectrum rows of the machine table name the players of the list', () => {
    for (const row of machines.servedBy('spectrum')) {
      for (const id of row.players) expect(P.player(id) !== null, row.id + ' ' + id).toBe(true);
      expect(F.playersFor(row.id).map((p) => p.id)).toEqual(row.players);
    }
  });
});

describe('the pipeline list', () => {
  it('has one entry, spectrum, with the files it makes', () => {
    expect(Object.keys(F.PIPELINES)).toEqual(['spectrum']);
    const p = F.PIPELINES.spectrum;
    expect(p.id).toBe('spectrum');
    expect(p.family).toBe('spectrum');
    expect(p.files).toEqual(['tap', 'tzx', 'asm', 'xay']);
    expect(Object.isFrozen(F.PIPELINES)).toBe(true);
    expect(Object.isFrozen(p)).toBe(true);
  });

  it('finds the pipeline a machine\'s row names', () => {
    for (const id of ['ZX128', 'PENTAGON', 'ZX2A']) {
      const r = F.pipelineFor(id);
      expect(r.ok, id).toBe(true);
      expect(r.pipeline, id).toBe(F.PIPELINES.spectrum);
    }
    for (const f of ['tap', 'tzx', 'asm', 'xay']) {
      expect(F.makes('ZX128', f), f).toBe(true);
      expect(F.makes('PENTAGON', f), f).toBe(true);
    }
    for (const f of ['wav', 'pt3', 'psg', 'project']) expect(F.makes('ZX128', f), f).toBe(false);
  });

  it('refuses a machine naming a pipeline the list does not have', () => {
    for (const id of ['NEXT', 'CPC', 'MSX', 'ATARI_ST']) {
      const r = F.pipelineFor(id);
      expect(r.ok, id).toBe(false);
      expect(r.id, id).toBe('export.pipeline.unknown');
      expect(r.values.machine).toBe(id);
      expect(r.values.pipeline).toBe(machines.pipelineOf(id));
      expect(F.makes(id, 'tap'), id).toBe(false);
    }
    const none = F.pipelineFor('NOSUCH');
    expect(none.ok).toBe(false);
    expect(none.id).toBe('export.pipeline.unknown');
    expect(none.values.pipeline).toBe(null);
    machines.add({ id: 'OTHERBOX', name: 'Other box', release: '1', live: true, pipeline: 'other', chip: 'AY-3-8912', chipClock: 1773400,
      processor: 'Z80', cpuClock: 3546900, frameRate: 50, exportName: 'export.target.128k', files: ['tap', 'wav'] });
    try {
      const s = App.core.createSong({ rows: 4, speed: 3, target: { machine: 'OTHERBOX' } });
      for (const f of ['tap', 'asm', 'xay']) {
        const r = F.exportFor(f, s, { target: 'OTHERBOX' });
        expect(r.ok, f).toBe(false);
        expect(r.id, f).toBe('export.pipeline.unknown');
        expect(r.values.pipeline, f).toBe('other');
      }
      const b = F.buildFor(s, { target: 'OTHERBOX' });
      expect(b.ok).toBe(false);
      expect(b.id).toBe('export.pipeline.unknown');
      expect(F.playersFor('OTHERBOX')).toEqual([]);
    } finally {
      machines.remove('OTHERBOX');
    }
  });

  it('refuses a file its pipeline does not make', () => {
    const s = App.core.createSong({ rows: 4, speed: 3 });
    const r = F.exportFor('pt3', s, {});
    expect(r.ok).toBe(false);
    expect(r.id).toBe('export.pipeline.file');
    expect(r.values).toEqual({ file: 'pt3', pipeline: 'spectrum' });
  });

  it('the machine comes from the options, else the song', () => {
    const s = App.core.createSong({ rows: 4, speed: 3, target: { machine: 'NEXT' } });
    expect(F.exportFor('xay', s, {}).id).toBe('export.pipeline.unknown');
    const on = App.ui.exportModel.songFor(App.core.createSong({ rows: 4, speed: 3 }), 'PENTAGON');
    // The .xay is the 2.0 file (FMT-042): xay.js's writer.
    const direct = F.writeXay(on, { target: 'PENTAGON' });
    const piped = F.exportFor('xay', on, { target: 'PENTAGON' });
    expect(piped.ok).toBe(true);
    expect(Buffer.from(piped.bytes).equals(Buffer.from(direct.bytes))).toBe(true);
  });
});

describe('the pipeline picks the same form and player as the baseline, every shipped song on both machines', () => {
  for (const [id, song] of songs) {
    for (const machine of G.MACHINES) {
      it(`${id} on ${machine}`, () => {
        const was = baseline.songs[id][machine].exports.builds;
        const cut = App.core.loopCut(App.ui.exportModel.songFor(song, machine));
        const sp = F.buildFor(cut, { target: machine });
        const tap = was['smallest .tap'];
        expect(sp.ok).toBe(true);
        expect(sp.form).toBe(tap.form);
        expect(sp.playerBuild.size).toBe(tap.player);
        expect(sp.bytes).toBe(tap.block);
        // Every export plays the one complete player (EXP-044), which is not
        // a row of the player list of the earlier forms (src/players/index.js).
        expect(sp.form).toBe('mixed');
        expect(P.ofBuild(sp.playerKey), sp.playerKey).toBe(null);
        const g = F.gameFor(cut, { target: machine, address: F.GAME.DEFAULT_ADDRESS });
        const asm = was['smallest .asm'];
        expect(g.ok).toBe(true);
        expect(g.form).toBe(asm.form);
        expect(g.form).toBe('mixed');
        expect(g.playerBuild.size).toBe(asm.player);
        expect(g.bin.length).toBe(asm.block);
      });
    }
  }
});

describe('the Export dialog and Share ask the list', () => {
  const model = App.ui.exportModel;
  it('the Spectrum files are usable for a machine whose pipeline makes them, and not for one whose pipeline is not listed', () => {
    for (const m of ['ZX128', 'PENTAGON']) {
      for (const f of ['tap', 'tzx', 'asm', 'xay', 'wav', 'pt3', 'project']) expect(model.usable(f, m), m + ' ' + f).toBe(true);
    }
    for (const f of ['tap', 'tzx', 'asm', 'xay']) expect(model.usable(f, 'PC'), f).toBe(false);
    machines.add({ id: 'OTHERBOX', name: 'Other box', release: '1', live: true, pipeline: 'other', chip: 'AY-3-8912', chipClock: 1773400,
      processor: 'Z80', cpuClock: 3546900, frameRate: 50, exportName: 'export.target.128k', files: ['tap', 'wav'] });
    try {
      for (const f of ['tap', 'tzx', 'asm', 'xay']) expect(model.usable(f, 'OTHERBOX'), f).toBe(false);
      expect(model.usable('wav', 'OTHERBOX')).toBe(true);
    } finally {
      machines.remove('OTHERBOX');
    }
  });

  it('Share makes its .tap through the Export dialog workings: for a machine whose pipeline is not listed none is made', () => {
    const share = App.ui.shareModel;
    const song = (m) => App.core.createSong({ rows: 4, speed: 3, target: { machine: m } });
    expect(share.machineOf(song('ZX128'))).toBe('ZX128');
    expect(share.machineOf(song('PENTAGON'))).toBe('PENTAGON');
    expect(share.tapFacts(song('PENTAGON'), 'Song').ok).toBe(true);
    machines.add({ id: 'OTHERBOX', name: 'Other box', release: '1', live: true, pipeline: 'other', chip: 'AY-3-8912', chipClock: 1773400,
      processor: 'Z80', cpuClock: 3546900, frameRate: 50, exportName: 'export.target.128k', files: ['tap', 'wav'] });
    try {
      expect(share.machineOf(song('OTHERBOX'))).toBe('OTHERBOX');
      expect(share.tapFacts(song('OTHERBOX'), 'Song').ok).toBe(false);
    } finally {
      machines.remove('OTHERBOX');
    }
  });

  it('the export dialog\'s sources make the Spectrum files through the pipeline, never by an exporter\'s name', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const root = path.resolve(__dirname, '..', '..', '..');
    for (const file of ['src/ui/export-model.js', 'src/ui/share-model.js', 'src/ui/share.js', 'src/ui/export-dialog.js']) {
      const text = fs.readFileSync(path.join(root, file), 'utf8');
      expect(/\b(exportTap|exportXay|exportGame|buildSpectrum|buildGame)\s*\(/.test(text), file).toBe(false);
      expect(/'PENTAGON'|"PENTAGON"/.test(text), file).toBe(false);
    }
  });
});
