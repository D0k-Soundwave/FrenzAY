// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EXP-001, EXP-008, EXP-012, FMT-027, VCH-010. Drum rolls inside a step
// (the drum menu's Roll row) in every export: the WAV and the stems, PT3,
// the .xay (compact form), the stream form, the .tap and the game .asm
// build all come from the frames the app plays, so each holds a roll
// exactly, on the 128K and the Pentagon (rule 6). Each file is played back
// (our readers, our sequencer, the Z80 player) and compared with the app
// frame by frame.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
['src/ui/simple-model.js', 'src/ui/roll-model.js', 'src/ui/write-tools-model.js', 'src/ui/drum-model.js', 'src/ui/chord-model.js',
  'src/presets/part-sounds.js', 'src/presets/sound-library.js', 'src/ui/sounds-model.js', 'src/presets/beats.js', 'src/presets/chord-sets.js',
  'src/presets/styles.js', 'src/presets/songs.js', 'src/ui/start-model.js'].forEach((f) => load(f));
const { loadApp } = require('../../scripts/app-loader.js');
const App = loadApp(['formats', 'export', 'optimise', 'fixes']);
const z80 = require('../helpers/z80-harness.js');
const { appFrames, onTarget, same } = require('../helpers/golden-songs.js');
const core = App.core;
const F = App.formats;
const model = App.ui.exportModel;
const MACHINES = ['ZX128', 'PENTAGON'];
const MODEL = { ZX128: '128k', PENTAGON: 'pentagon' };

// One block with a roll of each count, on a tune and a bass.
function rolled(rolls) {
  const s = core.createSong({ title: 'Rolls', rows: 16 });
  s.speed = 6;
  const r = rolls || [2, 3, 4, 4];
  s.patterns[0].parts = {
    tune: [{ row: 0, length: 4, note: 72 }, { row: 8, length: 4, note: 74 }],
    bass: [{ row: 0, length: 16, note: 45 }],
    drums: [{ row: 0, drum: 'kick' }, { row: 2, drum: 'snare', roll: r[0] }, { row: 6, drum: 'hat', roll: r[1] },
      { row: 10, drum: 'snare', roll: r[2], level: 3 }, { row: 14, drum: 'hat', roll: r[3], level: 1 }].filter((h) => h.roll !== 0),
  };
  s.patterns[0].parts.drums.forEach((h) => { if (!h.roll) delete h.roll; });
  return s;
}
const plain = () => rolled([0, 0, 0, 0].map(() => undefined));

// The first frame Play writes in a .tap run (as tests/presets/starter-tunes.test.js finds it).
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
function atLeast(actual, expected, what) { same(actual.slice(0, expected.length), expected, what); }

describe('a roll is in the frames every export starts from', () => {
  it('the rolled song plays more drum starts than the same song without rolls', () => {
    const r = core.sequenceSong(rolled());
    const p = core.sequenceSong(plain());
    expect(r.frames.length).toBe(p.frames.length);
    const hits = (song) => core.blockPlan(song, 0, core.songPace(song)).parts.drums.hits.length;
    // 2 + 3 + 4 + 4 hits in place of 4: 9 quick hits more.
    expect(hits(rolled()) - hits(plain())).toBe(9);
    expect(r.frames.some((f, i) => Array.from(f).some((v, k) => v !== p.frames[i][k]))).toBe(true);
  });
});

describe('WAV and stems', () => {
  it('the WAV is the rolled frames, and differs from the song without rolls', () => {
    const song = rolled();
    const s = core.soundOf(song);
    const o = { clock: s.clock, rate: s.rate, chipType: s.chipType[0], stereo: s.stereo, stereoWidth: s.stereoWidth, bits: 16 };
    const a = F.exportWAVChips(core.sequenceSong(song).chips, o).bytes;
    const b = F.exportWAVChips(core.sequenceSong(plain()).chips, o).bytes;
    expect(a.length).toBe(b.length);
    expect(Array.from(a).some((v, i) => v !== b[i])).toBe(true);
  });

  it('the Drums stem holds every quick hit: its channel starts the drum again on each', () => {
    const song = rolled([2, 2, 2, 2]);
    const heard = core.sequenceSong(song);
    const r = F.stemFrames(heard, 'part');
    expect(r.ok).toBe(true);
    const drums = r.stems.find((x) => x.id === 'drums').chips[0];
    // The snare's roll of 2 at step 2: frames 12 and 15; the second is the first again.
    const c = heard.lanes[12].findIndex((l) => l && l.split('+').indexOf('drums') !== -1);
    expect(c).toBeGreaterThan(-1);
    expect([drums[15][8 + c], drums[15][6]]).toEqual([drums[12][8 + c], drums[12][6]]);
  });
});

describe('PT3 (exact or not at all, EXP-012)', () => {
  MACHINES.forEach((machine) => {
    it(`a song with rolls of 2, 3 and 4 fits PT3 exactly on the ${machine}`, () => {
      const r = F.fitPT3(onTarget(rolled(), machine));
      expect(r.ok, (r.reasons || []).map((x) => x.id || x).join(', ')).toBe(true);
    });
  });
});

describe('the Spectrum files play every frame as the app', () => {
  MACHINES.forEach((machine) => {
    it(`compact form and .xay on the ${machine}`, () => {
      const song = rolled();
      const want = appFrames(song, machine);
      const c = F.buildCompact(onTarget(song, machine), { target: machine });
      expect(c.ok, c.reason).toBe(true);
      atLeast(c.frames, want, `compact form on the ${machine}`);
      const made = model.makeFiles(song, model.cleanChoice({ target: machine, files: ['xay'], own: true }), { untitled: 'Song' });
      expect(made.errors).toEqual([]);
      const back = F.readXay(made.files[0].bytes);
      expect(back.ok).toBe(true);
      atLeast(F.playCompact(back.data, want.length, null, null, back.layout), want, `.xay on the ${machine}`);
    });

    it(`stream form on the ${machine}`, () => {
      const song = onTarget(rolled(), machine);
      const played = core.sequenceSong(song);
      const packed = F.packStream(played.frames, { loopFrame: played.loopFrame });
      const back = F.unpackStream(packed, played.frames.length);
      atLeast(back.frames || back, played.frames, `stream on the ${machine}`);
    });

    it(`.tap in each form on the ${machine}, run on the Z80`, () => {
      const song = rolled();
      const want = appFrames(song, machine);
      ['compact', 'stream'].forEach((form) => {
        const t = F.exportTap(song, { target: machine, name: 'rolls', form });
        expect(t.ok).toBe(true);
        const run = z80.runTap(t.bytes, { model: MODEL[machine], frames: want.length + 20 });
        atLeast(run.frames.slice(firstPlayed(run, t)), want, `.tap (${t.form}) on the ${machine}`);
      });
    });

    it(`the game .asm build on the ${machine}, run on the Z80`, () => {
      const song = rolled();
      const want = appFrames(song, machine);
      const r = F.buildGame(song, { target: machine, address: 32768 });
      expect(r.ok, r.id).toBe(true);
      const m = z80.createMachine({ model: MODEL[machine] });
      m.load(r.address, r.bin);
      const run = z80.playFrames(m, { start: r.address, play: r.address + 3, frames: want.length });
      same(run.frames, want, `.asm build on the ${machine}`);
    });
  });
});
