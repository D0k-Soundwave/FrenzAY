// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: BGN-007, VCH-010, EXP-008, EXP-012, FMT-006. Seventh chords in every
// export (D0k, 7 December 2026): a song whose chord track holds 7, maj7 and
// m7 chords, its Chords written by Fill for me, plays every note of each on
// one channel, the seventh included (a note the Tune or the Bass holds is
// theirs), and on the 128K and the Pentagon the .xay, the compact form, the
// .tap, the .asm's binary, the WAV and the PT3 (it fits exactly) play every
// frame as the app does.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
['src/ui/roll-model.js', 'src/ui/chord-model.js', 'src/presets/chord-sets.js'].forEach((f) => load(f));
const { loadApp } = require('../../../scripts/app-loader.js');
const App = loadApp(['formats', 'export', 'optimise', 'fixes']);
for (const f of ['src/formats/stream.js', 'src/formats/compact.js', 'src/players/index.js', 'src/players/game-bin.js',
  'src/players/game-asm.js', 'src/formats/game.js', 'src/formats/pt3-fit.js']) load(f);
const z80 = require('../../helpers/z80-harness.js');
const { appFrames } = require('../../helpers/golden-songs.js');
const core = App.core;
const F = App.formats;
const chords = App.ui.chordModel;
const model = App.ui.exportModel;
const MACHINES = ['ZX128', 'PENTAGON'];
const MODEL = { ZX128: '128k', PENTAGON: 'pentagon' };

// Four bars in C: Cmaj7, Am7, a bar split Dm7 then G7, and F♯maj7 (its
// seventh is F5, the highest any chord reaches); a short Tune; drums in the
// last two bars only, so the first two hear the chords alone.
function seventhSong() {
  const s = core.createSong({ title: 'Sevenths', rows: 64 });
  s.speed = 6;
  s.key = { fifths: 0, mode: 'major' };
  s.fill = { bass: 'rootFifth', chords: 'held' };
  const p = s.patterns[0];
  p.chords = [
    { bar: 0, root: 0, quality: 'majorSeventh' },
    { bar: 1, root: 9, quality: 'minorSeventh' },
    { bar: 2, root: 2, quality: 'minorSeventh' },
    { bar: 2, half: 1, root: 7, quality: 'seventh' },
    { bar: 3, root: 6, quality: 'majorSeventh' },
  ];
  p.parts = {
    tune: [{ row: 0, length: 8, note: 76 }, { row: 16, length: 8, note: 72 }, { row: 32, length: 8, note: 74 }, { row: 48, length: 16, note: 78 }],
    drums: [32, 40, 48, 56].map((row) => ({ row, drum: 'kick' })).concat([36, 44, 52, 60].map((row) => ({ row, drum: 'snare' }))),
  };
  chords.fill(s, 0, App.presets.chordSets);
  expect(core.validateSong(s).errors).toEqual([]);
  return s;
}

function same(actual, expected, what) {
  if (actual.length < expected.length) throw new Error(`${what}: ${actual.length} frames, the app ${expected.length}`);
  for (let i = 0; i < expected.length; i++) {
    for (let r = 0; r < 14; r++) if (actual[i][r] !== expected[i][r]) throw new Error(`${what} frame ${i} reg ${r}: got ${actual[i][r]}, the app ${expected[i][r]}`);
  }
}
// The first frame Play writes in a .tap run (as starter-tunes.test.js finds it).
function firstPlayed(run, tap) {
  let first = 0;
  while (first < run.frameWrites.length && !run.frameWrites[first].length) first++;
  if (!tap.packed) return first;
  const end = tap.form === 'compact' ? '11:0 12:0 7:63 8:0 9:0 10:0' : '7:63 8:0 9:0 10:0 11:0 12:0';
  let acc = [];
  for (let k = first; k < first + 3 && k < run.frameWrites.length; k++) {
    acc = acc.concat(run.frameWrites[k]);
    const all = acc.map((x) => x.reg + ':' + x.value).join(' ');
    if (!(all + ' ').includes(end + ' ')) continue;
    first = all.endsWith(end) ? k + 1 : k;
    break;
  }
  while (first < run.frameWrites.length && !run.frameWrites[first].length) first++;
  return first;
}

const song = seventhSong();

describe('the song as the app plays it', () => {
  it('Fill for me wrote four notes for every chord, the seventh on top', () => {
    const byRow = {};
    song.patterns[0].parts.chords.forEach((n) => { (byRow[n.row] = byRow[n.row] || []).push(n.note); });
    expect(Object.keys(byRow).map(Number)).toEqual([0, 16, 32, 40, 48]);
    expect(Object.values(byRow).map((l) => l.sort((a, b) => a - b))).toEqual([
      [60, 64, 67, 71], [57, 60, 64, 67], [62, 65, 69, 72], [55, 59, 62, 65], [66, 70, 73, 77],
    ]);
  });

  it('fits the chip in the planner\'s room: no clash to fix, nothing the sound check would fix', () => {
    expect(App.allocator.clashFixes(song).fixes.map((f) => f.kind + ' ' + f.part + ' row ' + f.row)).toEqual([]);
    expect(App.optimise.checkSong(song).counts.fix).toBe(0);
  });

  it('every chord is heard, and on the Chords\' channel each plays its seventh', () => {
    const r = App.allocator.plan(core.blockPlan(song, 0, core.songPace(song)));
    const starts = core.rowStarts(song, 0, core.songPace(song));
    expect(r.report.decisions.filter((d) => d.part === 'chords' && d.what === 'left-out')).toEqual([]);
    const notesBetween = (from, to) => {
      const out = new Set();
      for (let f = starts[from]; f < starts[to]; f++) {
        (r.lanes[f] || []).forEach((l, c) => { if (l && l.split('+').indexOf('chords') !== -1 && r.voices[f][c]) out.add(r.voices[f][c].note); });
      }
      return [...out].sort((a, b) => a - b);
    };
    // A chord note the Tune or the Bass is holding is theirs (shared chord
    // notes); the chord plays the others, its seventh among them. Bar 1:
    // the Bass's C and the Tune's E, then the Bass's G.
    expect(notesBetween(0, 8)).toEqual([67, 71]);
    expect(notesBetween(8, 16)).toEqual([60, 64, 71]);
    // Bar 2, Am7: the Bass's A, then its E.
    expect(notesBetween(16, 24)).toEqual([64, 67]);
    expect(notesBetween(24, 32)).toEqual([57, 60, 67]);
    const shared = r.report.decisions.filter((d) => d.what === 'shared' && d.chord === 0).map((d) => d.note + ' ' + d.with);
    expect([...new Set(shared)].sort()).toEqual(['60 bass', '64 tune', '67 bass']);
  });
});

MACHINES.forEach((machine) => {
  describe(`exports on the ${machine}`, () => {
    const want = appFrames(model.songFor(song, machine));

    it('the .xay, the compact form and the .tap play every frame as the app', () => {
      const made = model.makeFiles(song, model.cleanChoice({ target: machine, files: ['xay'], own: true }), { untitled: 'Song' });
      expect(made.errors).toEqual([]);
      const back = F.readXay(made.files[0].bytes);
      expect(back.ok).toBe(true);
      same(F.playCompact(back.data, want.length, null, null, back.layout), want, `.xay on the ${machine}`);
      const c = F.buildCompact(song, { target: machine });
      expect(c.ok).toBe(true);
      same(c.frames, want, `compact form on the ${machine}`);
      const t = F.exportTap(song, { target: machine, name: 'sevenths' });
      expect(t.ok).toBe(true);
      const run = z80.runTap(t.bytes, { model: MODEL[machine], frames: want.length + 20 });
      same(run.frames.slice(firstPlayed(run, t)), want, `.tap on the ${machine}`);
    });

    it('the .asm\'s binary, loaded and run, plays every frame as the app, with the smallest player and the quickest', () => {
      const once = core.sequenceSong(model.songFor(song, machine)).frames;
      for (const player of ['smallest', 'quickest']) {
        const r = F.buildGame(model.songFor(song, machine), { target: machine, address: 32768, player });
        expect(r.ok, player).toBe(true);
        const m = z80.createMachine({ model: MODEL[machine] });
        m.load(32768, r.bin);
        m.call(r.entries.start);
        for (let i = 0; i < once.length; i++) {
          const c = m.call(r.entries.play);
          const got = z80.snapshot(m.ay.regs, c.writes);
          for (let k = 0; k < 14; k++) if (got[k] !== once[i][k]) throw new Error(`${player}, frame ${i} reg ${k}: player ${got[k]}, app ${once[i][k]}`);
        }
      }
    });

    it('the WAV is the app\'s frames played: made with no error, the same bytes as those frames rendered', () => {
      const made = model.makeFiles(song, model.cleanChoice({ target: machine, files: ['wav'], own: true }), { untitled: 'Song' });
      expect(made.errors).toEqual([]);
      expect(made.files.length).toBe(1);
      const wav = made.files[0].bytes;
      expect(String.fromCharCode(...wav.slice(0, 4))).toBe('RIFF');
      // The same frames the app plays, written with the export's sound settings.
      const s = model.songFor(song, machine);
      const sound = core.soundOf(s);
      const own = F.exportWAV(core.sequenceSong(s).frames, {
        clock: sound.clock, rate: sound.rate, chipType: sound.chipType[0], stereo: sound.stereo, stereoWidth: sound.stereoWidth,
        bits: model.cleanWav({}).bits, loopFrame: null, loops: 0, fadeSeconds: 0, tags: { title: 'Sevenths', author: '' },
      });
      expect(own.error).toBe(undefined);
      expect(Buffer.from(wav).equals(Buffer.from(own.bytes))).toBe(true);
    });

    // PT3 only where it plays exactly (EXP-012): this song fits on both
    // machines [M, 7 December 2026, this test], so the file is written and,
    // read back, plays every frame as the app (a tone period within PT3's
    // own tuning, as the export reports it).
    it('PT3: written, and read back plays the same frame for frame', () => {
      const r = F.fitPT3(model.songFor(song, machine), { target: machine });
      expect(r.ok, (r.issues || []).join(', ')).toBe(true);
      const back = F.importPT3(r.bytes);
      expect(back.ok).toBe(true);
      const got = core.sequenceSong(back.song).frames;
      const once = core.sequenceSong(model.songFor(song, machine)).frames;
      const cmp = F.comparePT3Frames(once, got, r.tuning ? r.tuning.largestCents : 0);
      expect(cmp.exact).toBe(cmp.total);
    });
  });
});

// A pulse of Am7 (Fill for me's short chords), two bars at 6 frames a step:
// each strike carries the note cycle on from the strike before, so the
// seventh is heard (D0k, 7 December 2026), and every export plays those
// frames as the app does (rule 7).
function pulseSong() {
  const s = core.createSong({ title: 'Pulse', rows: 32 });
  s.speed = 6;
  s.key = { fifths: 0, mode: 'minor' };
  s.fill = { bass: 'rootFifth', chords: 'pulse' };
  s.patterns[0].chords = [{ bar: 0, root: 9, quality: 'minorSeventh' }, { bar: 1, root: 2, quality: 'minorSeventh' }];
  s.patterns[0].parts = { tune: [{ row: 0, length: 8, note: 76 }, { row: 16, length: 8, note: 77 }] };
  chords.fill(s, 0, App.presets.chordSets);
  expect(core.validateSong(s).errors).toEqual([]);
  return s;
}
const pulse = pulseSong();

describe('a pulse of seventh chords in the exports', () => {
  it('the strikes carry the cycle on: a later strike of the same chord does not start on its first note', () => {
    const input = core.blockPlan(pulse, 0, core.songPace(pulse));
    const list = input.parts.chords.chords;
    expect(list.filter((c) => c.notes.length === 4).length).toBeGreaterThan(2);
    const r = App.allocator.plan(input);
    const firstHeard = list.map((c) => {
      for (let f = c.on; f < c.off; f++) {
        const k = (r.lanes[f] || []).findIndex((l) => l && l.split('+').indexOf('chords') !== -1);
        if (k >= 0 && r.voices[f][k]) return r.voices[f][k].note;
      }
      return null;
    });
    expect(firstHeard.slice(1).some((n, i) => n !== null && n !== firstHeard[i] && list[i + 1].notes.join() === list[i].notes.join())).toBe(true);
  });

  MACHINES.forEach((machine) => {
    it(`the .xay, the compact form, the .tap and the PT3 (it fits exactly) play every frame as the app on the ${machine}`, () => {
      const want = appFrames(model.songFor(pulse, machine));
      const made = model.makeFiles(pulse, model.cleanChoice({ target: machine, files: ['xay'], own: true }), { untitled: 'Song' });
      expect(made.errors).toEqual([]);
      const back = F.readXay(made.files[0].bytes);
      expect(back.ok).toBe(true);
      same(F.playCompact(back.data, want.length, null, null, back.layout), want, `.xay on the ${machine}`);
      const c = F.buildCompact(pulse, { target: machine });
      expect(c.ok).toBe(true);
      same(c.frames, want, `compact form on the ${machine}`);
      const t = F.exportTap(pulse, { target: machine, name: 'pulse' });
      expect(t.ok).toBe(true);
      const run = z80.runTap(t.bytes, { model: MODEL[machine], frames: want.length + 20 });
      same(run.frames.slice(firstPlayed(run, t)), want, `.tap on the ${machine}`);
      // This song fits PT3 exactly on both machines [M, 7 December 2026, this test].
      const p = F.fitPT3(model.songFor(pulse, machine), { target: machine });
      expect(p.ok, (p.issues || []).join(', ')).toBe(true);
      const got = core.sequenceSong(F.importPT3(p.bytes).song).frames;
      const once = core.sequenceSong(model.songFor(pulse, machine)).frames;
      const cmp = F.comparePT3Frames(once, got, p.tuning ? p.tuning.largestCents : 0);
      expect(cmp.exact).toBe(cmp.total);
    });
  });
});
