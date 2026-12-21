// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EXP-012, EXP-008. PT3 whenever the song fits PT3 (D0k, 17 December
// 2026; pt3-spec.md 16.4, version 1.13): Save as PT3 is offered for every
// song PT3 can hold, whichever view wrote it, and whether it fits is read
// from the fit of its frames. This file tests:
//   1. every shipped song (the demo, the examples, the starter tunes) on
//      the 128K and the Pentagon gets the fit's answer: offered where the
//      file plays every frame (24 of 24 on both machines [M, 18 December
//      2026, as the review of 17 December measured]), the file written and
//      played back exactly; tuning only from PT3's note tables reported in
//      cents, with the warning over 50 cents on the one song that has it
//      (the gameLoop starter); never an approximated file;
//   2. PT3 import and export: each real PT3 file in tests/golden comes back
//      as the same song, every frame; kept as imported, it comes back byte
//      for byte unedited, and with one pattern edited only that pattern is
//      written again;
//   3. songs written in Pro's tracker cells with the effects PT3 holds
//      are written, and play every frame as the app does.
// This replaces the rule of 10 December 2026 ("PT3 only for songs written
// for PT3": every shipped song not offered, reason.written-*), withdrawn
// by EXP-012 of 17 December 2026; its expectations are in the git history
// of this file.
'use strict';
const heldSong = (s) => require('../../helpers/song-held.js').held(global.App.core, s);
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

// The fit's answer for the shipped songs [M, 18 December 2026, both
// machines]: none is refused; one carries the tuning warning (a note held
// 2 frames or more over 50 cents: 107.3 on the 128K, 88.8 on the Pentagon).
const NOT_OFFERED = [];
const WARNED = ['starter gameLoop'];

describe('the app\'s own songs get Save as PT3 where the fit plays every frame (EXP-012, 17 December 2026)', () => {
  it('the list of songs is the one shipped: the demo song, the examples and the starter tunes', () => {
    // 24 [M, 11 December 2026: the demo, 14 examples, 9 starter tunes; was 33,
    // with 18 starter tunes, before the ten-styles ruling of 11 December 2026]
    expect(songs.length).toBe(24);
    expect(songs.map((s) => s[0])).toContain('demo');
  });
  for (const [id, song] of songs) {
    for (const machine of MACHINES) {
      it(`${id} on the ${word(machine)}: the fit's answer, the file plays every frame, the tuning said`, () => {
        const offer = model.pt3OfferFor(song, machine);
        if (NOT_OFFERED.includes(id)) {
          expect(offer.offered).toBe(false);
          expect(offer.reasons.length > 0).toBe(true);
          expect(model.offFor('pt3', song, machine)).toBe('pt3.export.tile-off');
          return;
        }
        expect(offer.offered).toBe(true);
        expect(offer.reasons).toEqual([]);
        expect(model.offFor('pt3', song, machine)).toBe(null);
        expect(model.offWords('pt3', song, machine, 'simple')).toEqual([]);
        // The file the dialog saves (the same fit), read back and played.
        const made = model.makeFiles(song, model.cleanChoice({ target: machine, files: ['pt3'], own: true }), { untitled: 'Song' });
        expect(made.errors).toEqual([]);
        const file = made.files.find((f) => f.id === 'pt3');
        const back = F.importPT3(file.bytes);
        expect(back.ok).toBe(true);
        const cut = core.loopCut(model.songFor(song, machine));
        const want = core.sequenceSong(core.withInstrumentEnvelopes(cut)).chips[0];
        const got = core.sequenceSong(back.song).frames;
        const allowed = offer.tuning ? offer.tuning.cents : 0;
        expect(F.comparePT3Frames(want, got, allowed).exact).toBe(want.length);
        // Tuning only from PT3's note tables: said in cents; the warning
        // over 50 cents on the song that has it, named in amber.
        expect(offer.tuning.warn).toBe(WARNED.includes(id));
        const pro = model.readyCheck(song, model.cleanChoice({ target: machine, files: ['pt3'], own: true }), 'pro');
        const far = pro.filter((l) => /out of tune in other PT3 players/.test(l.text));
        expect(far.length).toBe(WARNED.includes(id) ? 1 : 0);
        if (far.length) expect(far[0].amber).toBe(true);
        // The other Spectrum files stay on offer.
        expect(model.offFor('xay', song, machine)).toBe(null);
        expect(model.offFor('tap', song, machine)).toBe(null);
      });
    }
  }
});

describe('PT3 import and export: a real PT3 file comes back as the same song, every frame', () => {
  const dir = path.join(__dirname, '..', '..', 'golden', 'pt3');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.pt3')).sort();
  const playsAs = (cut, bytes, allowed) => {
    const back = F.importPT3(bytes);
    expect(back.ok).toBe(true);
    expect(back.report.warnings).toEqual([]);
    const want = core.sequenceSong(core.withInstrumentEnvelopes(cut)).chips[0];
    const got = core.sequenceSong(back.song).frames;
    expect(F.comparePT3Frames(want, got, allowed).exact).toBe(want.length);
  };
  it('the files are the six real songs', () => {
    expect(files.length).toBe(6);
  });
  // Not kept (a song saved in a project and opened again): written from
  // its cells, in the file's own note table, every frame the same.
  for (const file of files) {
    for (const machine of MACHINES) {
      it(`${file} on the ${word(machine)}, not kept: offered, written from its cells, played back exactly`, () => {
        const imported = F.importPT3(fs.readFileSync(path.join(dir, file)));
        expect(imported.ok).toBe(true);
        const cut = core.loopCut(model.songFor(imported.song, machine));
        const r = F.exportPT3(cut);
        expect(r.ok).toBe(true);
        expect(r.offered).toBe(true);
        expect(r.report.path).toBe('cells');
        playsAs(cut, r.bytes, r.tuning ? r.tuning.largestCents : 0);
      });
    }
  }
  // An imported PT3 is not altered (EXP-012; pt3-spec.md 16.4 step 10).
  for (const file of files) {
    it(`${file}, kept as imported: saved as PT3 on its own machine it comes back byte for byte`, () => {
      const bytes = fs.readFileSync(path.join(dir, file));
      const imported = F.importPT3(bytes);
      expect(F.keepPT3(bytes, imported.song)).toBe(true);
      // A PT3 file counts as written on the Pentagon (EDT-020).
      expect(imported.song.target.machine).toBe('PENTAGON');
      const cut = core.loopCut(model.songFor(imported.song, 'PENTAGON'));
      const r = F.exportPT3(cut);
      expect(r.ok).toBe(true);
      expect(r.offered).toBe(true);
      expect(r.report.kept).toBe('whole');
      expect(Buffer.from(r.bytes).equals(bytes)).toBe(true);
      // And through the dialog's own fit.
      const made = model.makeFiles(imported.song, model.cleanChoice({ target: 'PENTAGON', files: ['pt3'], own: true }), { untitled: 'Song' });
      expect(Buffer.from(made.files.find((f) => f.id === 'pt3').bytes).equals(bytes)).toBe(true);
      // On the 128K its speeds are fitted to that machine's rate (EDT-020):
      // still that file, the patterns those speeds change written again.
      const cut128 = core.loopCut(model.songFor(imported.song, 'ZX128'));
      const r128 = F.exportPT3(cut128);
      expect(r128.ok).toBe(true);
      expect(r128.report.path).toBe('kept');
      playsAs(cut128, r128.bytes, 0);
    });
    it(`${file}, kept, one pattern edited: only that pattern is written again; every other byte of the file is kept`, () => {
      const bytes = fs.readFileSync(path.join(dir, file));
      const imported = F.importPT3(bytes);
      F.keepPT3(bytes, imported.song);
      const song = JSON.parse(JSON.stringify(imported.song));
      // The first note of the first pattern a semitone up.
      const cell = App.core.positionCells(song.patterns[0]).flatMap((ch) => ch).find((x) => x && typeof x.note === 'number' && x.note < 100);
      cell.note += 1;
      const cut = core.loopCut(model.songFor(song, 'PENTAGON'));
      const r = F.exportPT3(cut);
      expect(r.ok).toBe(true);
      expect(r.report.kept).toBe('edited');
      expect(r.report.written).toEqual({ patterns: [0], samples: [], ornaments: [] });
      playsAs(cut, r.bytes, 0);
      // The file as it was, but for pattern 0's three stream pointers in
      // the pattern table; its new streams follow the file's own bytes.
      const table = bytes[0x67] | (bytes[0x68] << 8);
      const changed = [];
      for (let i = 0; i < bytes.length; i++) if (r.bytes[i] !== bytes[i]) changed.push(i);
      expect(changed.every((i) => i >= table && i < table + 6)).toBe(true);
      expect(changed.length > 0).toBe(true);
      expect(r.bytes.length > bytes.length).toBe(true);
    });
  }
  it('kept, one sample edited: only that sample is written again', () => {
    const bytes = fs.readFileSync(path.join(dir, files[0]));
    const imported = F.importPT3(bytes);
    F.keepPT3(bytes, imported.song);
    const song = JSON.parse(JSON.stringify(imported.song));
    // The edit through the instrument's own lines (an imported instrument is held as lanes, FMT-032).
    const lines = core.instrumentForm.tableLines(song.samples[0]);
    const frames = lines.frames.map((f, i) => (i === 0 ? Object.assign({}, f, { volume: f.volume === 15 ? 14 : 15 }) : f));
    song.samples[0] = core.instrumentForm.withLines(song.samples[0], frames, lines.loop);
    const cut = core.loopCut(model.songFor(song, 'PENTAGON'));
    const r = F.exportPT3(cut);
    expect(r.ok).toBe(true);
    expect(r.report.written).toEqual({ patterns: [], samples: [0], ornaments: [] });
    playsAs(cut, r.bytes, 0);
    // Only PT3 sample 1's pointer in the header changes.
    const changed = [];
    for (let i = 0; i < bytes.length; i++) if (r.bytes[i] !== bytes[i]) changed.push(i);
    expect(changed.every((i) => i === 0x6b || i === 0x6c)).toBe(true);
  });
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
    require('../../helpers/song-held.js').held(global.App.core, s);
    return s;
  };
  const songsOfCells = {
    'notes, sounds, volumes and an ornament': () => {
      const s = base(16, 3);
      const a = App.core.positionCells(s.patterns[0]);
      a[0][0] = { note: 60, sample: 0, volume: 15 };
      a[0][4] = { note: 64, sample: 0, volume: 11 };
      a[0][8] = { note: 67, sample: 0, ornament: 1, volume: 15 };
      a[1][2] = { note: 48, sample: 1, volume: 13 };
      a[1][10] = { note: 'off' };
      a[2][0] = { note: 72, sample: 2, volume: 14, envelope: { shape: 8, period: 300 } };
      require('../../helpers/song-held.js').held(global.App.core, s);
      return s;
    },
    'slide, portamento, on/off and a speed change': () => {
      const s = base(16, 4);
      const a = App.core.positionCells(s.patterns[0]);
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
      s.patterns[0].channels['1A'][0] = { note: 62, sample: 0 };
      s.patterns[1].channels['1B'][0] = { note: 50, sample: 1 };
      s.patterns[1].channels['1A'][4] = { note: 65, sample: 0, ornament: 1 };
      return s;
    }
  };
  const LOOSE = ['slide, portamento, on/off and a speed change', 'two patterns, played in turn'];
  for (const [name, make] of Object.entries(songsOfCells)) {
    for (const machine of MACHINES) {
      it(`${name}, on the ${word(machine)}: offered, written, every frame as the app`, () => {
        const song = make();
        expect(core.validateSong(heldSong(song)).errors).toEqual([]);
        expect(core.pt3Marks(song).ok).toBe(true);
        const cut = core.loopCut(model.songFor(song, machine));
        const r = F.exportPT3(cut);
        expect(r.ok).toBe(true);
        expect(core.pt3Offer(r).offered).toBe(true);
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
  it('the figures: the fit\'s answer for every song (for the figures register)', () => {
    // 24 of 24 own songs offered, one with the tuning warning; 6 real files (byte for byte when kept) and 3 cell songs written, each on 2 machines [M, 18 December 2026]
    console.log(`NOTE: PT3 offered for ${songs.length - NOT_OFFERED.length} of ${songs.length} shipped songs (${WARNED.length} with the tuning warning); 6 real files byte for byte when kept; 3 cell songs; on both machines (was 0 of 24 offered, 11 December 2026)`);
    expect(true).toBe(true);
  });
});
