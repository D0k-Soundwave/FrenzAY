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
const { same, playsTap, playsXay, xayFrames } = require('../helpers/player-runs.js');
const simple = require('../helpers/simple-songs.js');
const { appFrames } = require('../helpers/golden-songs.js');

load('src/identity.js');
load('src/ui/strings-en.js');
load('src/ui/strings-export-en.js');
const App = load('src/formats/game.js');
load('src/formats/wav.js');
load('src/presets/sound-library.js');
const F = App.formats;
const core = App.core;
const MODEL = { ZX128: '128k', PENTAGON: 'pentagon' };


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


// Every Spectrum export plays the one complete player (EXP-044).
load('src/formats/mixed.js');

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
      // .xay and .tap, both by the one complete player (EXP-044), the .tap in the Z80 core.
      playsXay(song, machine);
      playsTap(song, machine);
      // The game binary, called as a game calls it, and its .asm.
      const g = F.buildGame(song, { target: machine, address: 32768, player: 'smallest' });
      expect(g.ok).toBe(true);
      const m = z80.createMachine({ model: MODEL[machine] });
      m.load(32768, g.bin);
      same(z80.playFrames(m, { start: g.entries.start, play: g.entries.play, frames: want.length }).frames, want, `game binary on the ${machine}`);
      const asm = F.exportGame(song, { target: machine, binary: false, t: App.ui.t });
      expect(asm.ok).toBe(true);
      expect(new TextDecoder().decode(asm.asm).length > 0).toBe(true);
      // Two routes to one WAV (rule 7): the frames playback plays, and the
      // one player's .xay played on the Z80 core (xayFrames), the same bytes.
      const heard = core.sequenceSong(song).frames;
      const w1 = F.exportWAV(heard, core.soundOf(song));
      expect(w1.ok).toBe(true);
      const xw = F.writeXay(song, { target: machine });
      expect(xw.ok).toBe(true);
      const w2 = F.exportWAV(xayFrames(xw.bytes, machine, heard.length).frames, core.soundOf(song));
      expect(w2.ok).toBe(true);
      expect(w2.bytes.length).toBe(w1.bytes.length);
      expect(Buffer.from(w2.bytes).equals(Buffer.from(w1.bytes)), 'the WAV of the Z80 run').toBe(true);
    });
  });
});
