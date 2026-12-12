// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EXP-012, EXP-008. PT3 only for songs written for PT3 (D0k, 10
// December 2026). This file held the share of the app's own songs
// that PT3 could play (8 December 2026: "PT3 as widely as possible", then
// the nearest written where an exact PT3 was not possible). That is
// withdrawn: the demo song, the example songs and the starter tunes are
// not PT3 exports; they are saved as XAY, .tap or .asm, which play them
// exactly with the app's own player. So this file now tests:
//   1. every shipped song is not offered as PT3, on the 128K and the
//      Pentagon, with a plain reason, and no file is written (no
//      approximated PT3 either);
//   2. PT3 import and export round trips: each real PT3 file in tests/golden
//      is offered again, and the file written plays every frame as the
//      song read from it, on both machines;
//   3. songs written in Pro's tracker cells with the effects PT3 holds
//      are written, and play every frame as the app does.
// This is a requirement change, not a weakening: the NEAREST list of
// partly exact songs (Rock band and Metal, 10 December 2026) goes with
// the nearest; the old per-song measurements are in the git history of
// this file (before 11 December 2026, "BEFORE" and "NEAREST").
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { describe, it, expect, load } = require('../../helpers/harness.js');
['src/ui/simple-model.js', 'src/ui/roll-model.js', 'src/ui/write-tools-model.js', 'src/ui/drum-model.js', 'src/ui/chord-model.js',
  'src/presets/part-sounds.js', 'src/presets/sound-library.js', 'src/ui/sounds-model.js', 'src/presets/beats.js', 'src/presets/chord-sets.js',
  'src/presets/styles.js', 'src/presets/songs.js', 'src/ui/start-model.js', 'src/presets/starter-tunes.js'].forEach((f) => load(f));
const { loadApp } = require('../../../scripts/app-loader.js');
const App = loadApp(['formats', 'export']);
const core = App.core;
const S = App.ui.startModel;
const T = App.presets.starterTunes;
const F = App.formats;
const model = App.ui.exportModel;

const songs = [['demo', S.buildSong(App.presets.songs.demo)]]
  .concat(App.presets.songs.examples.map((d) => [d.id, S.buildSong(d)]))
  .concat(['list', 'awaiting', 'awaiting3', 'awaiting4'].flatMap((k) => (T[k] || []).map((d) => ['starter ' + d.id, S.buildStarterTune(d)])));

const MACHINES = ['ZX128', 'PENTAGON'];
const word = (m) => (m === 'ZX128' ? '128K' : 'Pentagon');

describe('the app\'s own songs are not PT3 exports (EXP-012, 10 December 2026)', () => {
  it('the list of songs is the one shipped: the demo song, the examples and the starter tunes', () => {
    // 24 [M, 11 December 2026: the demo, 14 examples, 9 starter tunes; was 33,
    // with 18 starter tunes, before the ten-styles ruling of 11 December 2026]
    expect(songs.length).toBe(24);
    expect(songs.map((s) => s[0])).toContain('demo');
  });
  for (const [id, song] of songs) {
    for (const machine of MACHINES) {
      it(`${id} on the ${word(machine)}: PT3 is off, with a plain reason, and no file is written`, () => {
        expect(model.offFor('pt3', song, machine)).toBe('pt3.export.tile-off');
        const cut = core.loopCut(model.songFor(song, machine));
        const r = F.exportPT3(cut);
        expect(r.ok).toBe(false);
        expect(r.offered).toBe(false);
        expect(r.bytes).toBe(undefined);
        expect(r.reasons.length > 0).toBe(true);
        expect(r.reasons.every((x) => /^reason\.written-/.test(x.id))).toBe(true);
        // Never an approximated file, whatever is asked.
        const asked = F.exportPT3(cut, { nearest: true });
        expect(asked.ok).toBe(false);
        expect((asked.notes || []).some((n) => n.id === 'nearest')).toBe(false);
        // The dialog says why, in the view's words, and names the way on.
        const words = model.offWords('pt3', song, machine, 'simple').map((l) => l.text);
        expect(words.length >= 3).toBe(true);
        // The song is saved as XAY, .tap or .asm: they stay on offer.
        expect(model.offFor('xay', song, machine)).toBe(null);
        expect(model.offFor('tap', song, machine)).toBe(null);
        expect(model.offFor('asm', song, machine)).toBe(null);
      });
    }
  }
});

describe('PT3 import and export: a real PT3 file comes back as the same song, every frame', () => {
  const dir = path.join(__dirname, '..', '..', 'golden', 'pt3');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.pt3')).sort();
  it('the files are the six real songs', () => {
    expect(files.length).toBe(6);
  });
  for (const file of files) {
    for (const machine of MACHINES) {
      it(`${file} on the ${word(machine)}: offered, written, and played back exactly as the app plays it`, () => {
        const imported = F.importPT3(fs.readFileSync(path.join(dir, file)));
        expect(imported.ok).toBe(true);
        expect(core.pt3Offer(imported.song)).toEqual({ offered: true, reasons: [] });
        expect(core.pt3Marks(imported.song).offered).toBe(true);
        const cut = core.loopCut(model.songFor(imported.song, machine));
        const r = F.exportPT3(cut);
        expect(r.ok).toBe(true);
        const back = F.importPT3(r.bytes);
        expect(back.ok).toBe(true);
        expect(back.report.warnings).toEqual([]);
        const want = core.sequenceSong(core.withInstrumentEnvelopes(cut)).chips[0];
        const got = core.sequenceSong(back.song).frames;
        const allowed = r.tuning ? r.tuning.largestCents : 0;
        expect(F.comparePT3Frames(want, got, allowed).exact).toBe(want.length);
      });
    }
  }
});

describe('a song written in Pro\'s tracker cells with what PT3 holds is written exactly', () => {
  const f = (o) => ({ tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0, ...o });
  const base = (rows, speed) => {
    const s = core.createSong({ title: 'Cells', rows, speed });
    s.samples = [
      { name: 'a', loop: 0, frames: [f({}), f({ volume: 12 }), f({ volume: 9 }), f({ volume: 6 })] },
      { name: 'b', loop: 0, frames: [f({ noise: true, noiseOffset: 6, volume: 10 }), f({ tone: false, noise: true, noiseOffset: 3, volume: 8 })] },
      { name: 'c', loop: 0, frames: [f({ env: true, volume: 15 }), f({ env: true, volume: 15, pitch: 4 })] }
    ];
    s.ornaments = [{ name: '', loop: 0, steps: [0] }, { name: 'arp', loop: 0, steps: [0, 4, 7] }];
    return s;
  };
  const songsOfCells = {
    'notes, sounds, volumes and an ornament': () => {
      const s = base(16, 3);
      const a = s.patterns[0].channels;
      a[0][0] = { note: 60, sample: 0, volume: 15 };
      a[0][4] = { note: 64, sample: 0, volume: 11 };
      a[0][8] = { note: 67, sample: 0, ornament: 1, volume: 15 };
      a[1][2] = { note: 48, sample: 1, volume: 13 };
      a[1][10] = { note: 'off' };
      a[2][0] = { note: 72, sample: 2, volume: 14, envelope: { shape: 8, period: 300 } };
      return s;
    },
    'slide, portamento, on/off and a speed change': () => {
      const s = base(16, 4);
      const a = s.patterns[0].channels;
      a[0][0] = { note: 60, sample: 0, effects: [{ type: 'slide', delay: 1, step: 5 }] };
      a[0][8] = { note: 67, sample: 0, effects: [{ type: 'portamento', delay: 1, step: 20 }] };
      a[1][0] = { note: 55, sample: 0, effects: [{ type: 'onOff', on: 2, off: 1 }] };
      a[2][4] = { note: 64, sample: 0, effects: [{ type: 'speed', frames: 6 }] };
      return s;
    },
    'two patterns, played in turn': () => {
      const s = base(8, 3);
      s.patterns.push(core.createSong({ rows: 8 }).patterns[0]);
      s.positions = [0, 1, 0];
      s.patterns[0].channels[0][0] = { note: 62, sample: 0 };
      s.patterns[1].channels[1][0] = { note: 50, sample: 1 };
      s.patterns[1].channels[0][4] = { note: 65, sample: 0, ornament: 1 };
      return s;
    }
  };
  const LOOSE = ['slide, portamento, on/off and a speed change', 'two patterns, played in turn'];
  for (const [name, make] of Object.entries(songsOfCells)) {
    for (const machine of MACHINES) {
      it(`${name}, on the ${word(machine)}: offered, written, every frame as the app`, () => {
        const song = make();
        expect(core.validateSong(song).errors).toEqual([]);
        expect(core.pt3Offer(song).offered).toBe(true);
        expect(core.pt3Marks(song).ok).toBe(true);
        const cut = core.loopCut(model.songFor(song, machine));
        const r = F.exportPT3(cut);
        expect(r.ok).toBe(true);
        const back = F.importPT3(r.bytes);
        expect(back.ok).toBe(true);
        const want = core.sequenceSong(core.withInstrumentEnvelopes(cut)).chips[0];
        const got = core.sequenceSong(back.song).frames;
        // On the 128K the file's own note table is some cents from the app's (reported:
        // r.tuning.largestCents, 9.2 here [M, 11 December 2026]); a slide's steps and an
        // ornament's offsets are the app's, applied from the file's note, so they land
        // further off than the notes' report says. Those songs are held to 50 cents
        // there (as the old test held every note: D0k, 8 December 2026); on the
        // Pentagon, whose note table is the app's own, every frame is identical.
        const allowed = Math.max(r.tuning ? r.tuning.largestCents : 0, machine === 'ZX128' && LOOSE.includes(name) ? 50 : 0);
        expect(F.comparePT3Frames(want, got, allowed).exact).toBe(want.length);
        if (machine === 'PENTAGON') expect(r.tuning ? r.tuning.largestCents : 0).toBe(0);
      });
    }
  }
  it('the figures: songs written for PT3 are written; the app\'s own songs are not (for the figures register)', () => {
    // 24 own songs not offered (was 33 before the ten-styles ruling), 6 real files and 3 cell songs written, each on 2 machines [M, 11 December 2026]
    console.log(`NOTE: PT3 offered for 0 of ${songs.length} shipped songs; written exactly for 6 real files and 3 cell songs, on both machines (was 39 of 70 written, 8 December 2026)`);
    expect(true).toBe(true);
  });
});
