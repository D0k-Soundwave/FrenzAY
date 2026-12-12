// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EXP-008, EXP-012, EXP-014. The hiss at the loop in every export: a
// song whose last hiss before the loop (a fill ending on a snare) differs
// from its first. The app plays the loop as it first played it, so its
// first frames hold the song's first noise period, not the one the end
// left; the players reset nothing at the loop (compact-player-spec.md 5,
// rule 5), so each export must start the loop from what the song started
// with. The .xay, the compact form, the stream form, the .tap and the
// game .asm build in each form play every register of every frame as the
// app over the song and two times through the loop, on the 128K and the
// Pentagon; PT3 fits exactly.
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

// Lo-fi kit, 12 steps a bar, A then B, looping to A. A starts with no hiss;
// the fill in B's last bar ends on a snare, whose hiss period is left on
// the chip at the song's end.
const def = {
  id: 'loopHiss', time: '4/4', key: 'C', tempo: 77, steps: 3, kit: 'lofiKit',
  sounds: { tune: 'leadToneHiss4', chords: 'padPlain2', bass: 'bassPlain1' },
  beats: { 'snare-end': { steps: 12, lines: { kick: 'X.....x.X...', snare: '...X..o.oxX.', hat: 'x.ox.o......' } } },
  order: ['A', 'B'], loop: 'A',
  blocks: [
    { name: 'A', beat: 'lofi-swing', chords: 'c:12', bars: [
      'Dm | -:2 E5:1 C5:6 -:3 ; bass=D2:6 A1:6', 'G | -:3 F5:2 A5:1 F5:6 ; bass=G1:6 D2:6',
      'C | -:2 D5:1 B4:9 ; bass=C2:6 G1:6', 'Am | -:3 G4:2 B4:1 G4:3 -:3 ; bass=A1:6 E2:6',
      '@A.1', '@A.2', '@A.3', 'Am | -:3 G4:2 B4:1 D5:3 -:3 ; bass=A1:6 E2:6'] },
    { name: 'B', beat: 'lofi-swing', chords: 'c:12', bars: [
      'C | -:2 G5:1 B5:6 -:3 ; bass=C2:6 G1:6', 'Am | -:2 E5:1 G5:6 -:3 ; bass=A1:6 E2:6',
      'Dm | -:2 A5:1 C6:6 -:3 ; bass=D2:6 A1:6', 'G | -:2 F5:1 A5:3 G5:3 -:3 ; bass=G1:6 D2:6',
      '@B.1', '@B.2', 'Dm | -:2 A5:1 E6:6 -:3 ; bass=D2:6 A1:6',
      'G | -:2 F5:1 D5:3 B4:6 ; bass=G1:6 D2:6 ; drums=snare-end'] }
  ]
};
let built = null;
const songOf = () => (built = built || App.ui.startModel.buildStarterTune(def));
const noisy = (r) => (r[7] & 0x38) !== 0x38;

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
function atLeast(actual, expected, what) {
  if (actual.length < expected.length) throw new Error(`${what}: ${actual.length} frames, the app ${expected.length}`);
  same(actual.slice(0, expected.length), expected, what);
}

describe('the test song: the hiss the loop starts with differs from the one the song ends with', () => {
  MACHINES.forEach((machine) => {
    it(`on the ${machine}: the loop starts without hiss, at the song's first noise period, and the song ends on another`, () => {
      const p = core.sequenceSong(onTarget(songOf(), machine));
      const first = p.frames[p.loopFrame];
      const last = p.frames[p.frames.length - 1];
      expect(p.loop.carried).toBe(false);
      expect(noisy(first)).toBe(false);
      expect(first[6]).toBe(p.frames[0][6]);
      expect(last[6] !== first[6], 'last ' + last[6] + ', loop ' + first[6]).toBe(true);
      // Two times through the loop: once through, then the loop twice.
      expect(appFrames(songOf(), machine).length).toBe(p.frames.length * 3 - 2 * p.loopFrame);
    });
  });
});

describe('every export plays the loop from the song\'s first hiss', () => {
  MACHINES.forEach((machine) => {
    it(`.xay and the compact form on the ${machine}`, () => {
      const song = songOf();
      const want = appFrames(song, machine);
      const made = model.makeFiles(song, model.cleanChoice({ target: machine, files: ['xay'], own: true }), { untitled: 'Song' });
      expect(made.errors, JSON.stringify(made.errors)).toEqual([]);
      const back = F.readXay(made.files[0].bytes);
      expect(back.ok).toBe(true);
      atLeast(F.playCompact(back.data, want.length, null, null, back.layout), want, `.xay on the ${machine}`);
      const c = F.buildCompact(onTarget(song, machine), { target: machine });
      expect(c.ok, c.reason).toBe(true);
      atLeast(c.frames, want, `compact form on the ${machine}`);
    });

    it(`stream form on the ${machine}`, () => {
      const song = onTarget(songOf(), machine);
      const played = core.sequenceSong(song);
      const want = appFrames(songOf(), machine);
      const packed = F.packStream(played.frames, { loopFrame: played.loopFrame });
      const back = F.unpackStream(packed, want.length);
      atLeast(back.frames || back, want, `stream on the ${machine}`);
    });

    it(`.tap in each form on the ${machine}, run on the Z80`, () => {
      const song = songOf();
      const want = appFrames(song, machine);
      ['compact', 'stream'].forEach((form) => {
        const t = F.exportTap(song, { target: machine, name: 'hiss', form });
        expect(t.ok, form + ': ' + (t.ok ? '' : t.id + ' ' + JSON.stringify(t.values))).toBe(true);
        expect(t.form).toBe(form);
        const run = z80.runTap(t.bytes, { model: MODEL[machine], frames: want.length + 20 });
        atLeast(run.frames.slice(firstPlayed(run, t)), want, `.tap (${form}) on the ${machine}`);
      });
    });

    it(`the game .asm build in each form on the ${machine}, run on the Z80`, () => {
      const song = songOf();
      const want = appFrames(song, machine);
      ['compact', 'stream'].forEach((form) => {
        const r = F.buildGame(song, { target: machine, address: 32768, form });
        expect(r.ok, form + ': ' + r.id + ' ' + (r.values ? JSON.stringify(r.values) : '')).toBe(true);
        expect(r.form).toBe(form);
        const m = z80.createMachine({ model: MODEL[machine] });
        m.load(r.address, r.bin);
        const run = z80.playFrames(m, { start: r.address, play: r.address + 3, frames: want.length });
        same(run.frames, want, `.asm build (${form}) on the ${machine}`);
      });
    });

    it(`PT3 fits it exactly on the ${machine}`, () => {
      const r = F.fitPT3(onTarget(songOf(), machine));
      expect(r.ok, (r.reasons || []).map((x) => x.id || x).join(', ')).toBe(true);
    });
  });
});
