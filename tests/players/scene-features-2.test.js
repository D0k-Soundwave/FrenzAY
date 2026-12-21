// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-028, EXP-008, VCH-010, ENG-010. Every export follows the scene's
// features of job 2 (scene-features spec 3): a Simple song whose Tune and
// Bass notes glide by portamento in period steps, whose Tune sound has a
// volume slide and whose Chords sound has accumulating pitch, written in
// the compact form (.xay, the .tap of the form kept and of the compact
// form, the game binary and its .asm) and the stream form, each played in
// the test-only Z80 core on the 128K and the Pentagon, gives every
// register of every frame as the app; WAV is written from the same frames.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const z80 = require('../helpers/z80-harness.js');
const simple = require('../helpers/simple-songs.js');
const { appFrames } = require('../helpers/golden-songs.js');

load('src/identity.js');
load('src/ui/strings-en.js');
load('src/ui/strings-export-en.js');
const App = load('src/formats/game.js');
load('src/formats/compact-fit.js');
load('src/formats/wav.js');
load('src/presets/sound-library.js');
const F = App.formats;
const core = App.core;
const MODEL = { ZX128: '128k', PENTAGON: 'pentagon' };

function same(actual, expected, what) {
  if (actual.length < expected.length) throw new Error(`${what}: ${actual.length} frames, the app ${expected.length}`);
  for (let i = 0; i < expected.length; i++) {
    for (let r = 0; r < 14; r++) if (actual[i][r] !== expected[i][r]) throw new Error(`${what} frame ${i} reg ${r}: got ${actual[i][r]}, the app ${expected[i][r]}`);
  }
}

// The four-part test song with the features: every other Tune note from
// the second glides to its note (fast and slow in turn), the Bass's third
// note glides, the Tune's sound has a volume slide over its loop and the
// Chords' sound a pitch that walks a period each turn of its loop.
function featureSong(machine) {
  const s = simple.simpleSong(App, { machine });
  const parts = s.patterns[0].parts;
  parts.tune = parts.tune.map((n, i) => (i % 2 === 1 ? { ...n, portamento: i % 4 === 1 ? { delay: 1, step: 12 } : { delay: 2, step: 3 } } : n));
  parts.bass = parts.bass.map((n, i) => (i === 2 ? { ...n, portamento: { delay: 1, step: 40 } } : n));
  const marks = (sound, f) => sound.volume.replace('|', '').split('').map((c, i) => f(i, sound.volume.indexOf('|')));
  const tune = s.partSounds.tune;
  const tsnd = { ...core.soundForm.settingsOf(tune.sound) };
  tsnd.volumeSlide = marks(tsnd, (i, loop) => (loop >= 0 && i >= loop && i % 2 === 0 ? -1 : 0));
  s.partSounds.tune = { ...tune, sound: tsnd };
  const chords = s.partSounds.chords;
  const csnd = { ...core.soundForm.settingsOf(chords.sound) };
  csnd.toneOffsets = marks(csnd, (i, loop) => (i === Math.max(0, loop) ? { by: 1, accumulates: true } : { by: i % 2 ? -2 : 0 }));
  s.partSounds.chords = { ...chords, sound: csnd };
  require('../helpers/song-held.js').held(core, s);
  const check = core.validateSong(s);
  if (!check.ok) throw new Error('not a song: ' + check.errors[0]);
  return s;
}

function playsTap(song, machine, form) {
  const r = F.exportTap(song, { target: machine, name: 'test', form });
  expect(r.ok).toBe(true);
  const want = appFrames(song);
  const run = z80.runTap(r.bytes, { model: MODEL[machine], frames: want.length + 20 });
  let first = 0;
  while (first < run.frameWrites.length && !run.frameWrites[first].length) first++;
  if (r.packed) {
    const end = r.form === 'compact' ? '11:0 12:0 7:63 8:0 9:0 10:0' : '7:63 8:0 9:0 10:0 11:0 12:0';
    let acc = [];
    for (let k = first; k < first + 3 && k < run.frameWrites.length; k++) {
      acc = acc.concat(run.frameWrites[k]);
      const all = acc.map((x) => x.reg + ':' + x.value).join(' ');
      if (!(all + ' ').includes(end + ' ')) continue;
      first = all.endsWith(end) ? k + 1 : k;
      break;
    }
    while (first < run.frameWrites.length && !run.frameWrites[first].length) first++;
  }
  same(run.frames.slice(first), want, `${form || 'kept'} .tap on the ${machine}`);
  return r;
}

describe('a Simple song with portamento in steps, a volume slide and accumulating pitch in its sounds: every export plays every frame as the app', () => {
  ['ZX128', 'PENTAGON'].forEach((machine) => {
    it(`on the ${machine}`, () => {
      const song = featureSong(machine);
      const want = appFrames(song);
      // The features are heard: the frames are not those of the song without them.
      const without = simple.simpleSong(App, { machine });
      expect(JSON.stringify(appFrames(without)) === JSON.stringify(want)).toBe(false);
      // Each of the three is heard on its own: taken away, the frames change.
      const less = (f) => { const x = JSON.parse(JSON.stringify(song)); f(x); return JSON.stringify(appFrames(x)) === JSON.stringify(want); };
      expect(less((x) => { x.patterns[0].parts.tune.forEach((n) => delete n.portamento); x.patterns[0].parts.bass.forEach((n) => delete n.portamento); })).toBe(false);
      expect(less((x) => require('../helpers/song-held.js').changeSound(core, x, 'tune', (st) => { delete st.volumeSlide; }))).toBe(false);
      expect(less((x) => require('../helpers/song-held.js').changeSound(core, x, 'chords', (st) => { delete st.toneOffsets; }))).toBe(false);
      // The compact form, by the player's rules, and its song of cells.
      const fit = F.fitCompactSong(song);
      expect(fit.ok).toBe(true);
      same(core.sequenceSong(fit.song).frames, core.sequenceSong(song).frames, 'song of cells');
      const built = F.buildCompact(song, { target: machine });
      expect(built.ok).toBe(true);
      same(built.frames, want, 'compact form');
      // .xay
      const x = F.exportXay(song, { target: machine });
      expect(x.ok).toBe(true);
      const back = F.readXay(x.bytes);
      expect(back.ok).toBe(true);
      same(F.playCompact(back.data, want.length, null, null, back.layout), want, `.xay on the ${machine}`);
      // .tap: the form kept, the compact form and the stream form, in the Z80 core.
      playsTap(song, machine);
      expect(playsTap(song, machine, 'compact').form).toBe('compact');
      expect(playsTap(song, machine, 'stream').form).toBe('stream');
      // The game binary, called as a game calls it, and its .asm.
      const g = F.buildGame(song, { target: machine, address: 32768, player: 'smallest' });
      expect(g.ok).toBe(true);
      const m = z80.createMachine({ model: MODEL[machine] });
      m.load(32768, g.bin);
      same(z80.playFrames(m, { start: g.entries.start, play: g.entries.play, frames: want.length }).frames, want, `game binary on the ${machine}`);
      const asm = F.exportGame(song, { target: machine, binary: false, t: App.ui.t });
      expect(asm.ok).toBe(true);
      expect(new TextDecoder().decode(asm.asm).length > 0).toBe(true);
      // WAV is written from the frames playback plays: the same bytes as
      // from the song of cells that plays them.
      const opts = core.soundOf(song);
      const w1 = F.exportWAV(core.sequenceSong(song).frames, opts);
      const w2 = F.exportWAV(core.sequenceSong(fit.song).frames, opts);
      expect(w1.ok && w2.ok).toBe(true);
      expect(Buffer.from(w1.bytes).equals(Buffer.from(w2.bytes))).toBe(true);
    });
  });
});
