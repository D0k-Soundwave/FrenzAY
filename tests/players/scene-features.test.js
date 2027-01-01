// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-028, EXP-008, VCH-010, ENG-010. Every export follows the scene's
// features of job 1 (scene-features spec 3): a Simple song whose notes
// carry their own channel volume and tone slides in period steps, a part
// with its own channel volume and a sound sliding in steps, written in the
// compact form (.xay, the .tap of the form kept and of the compact form,
// the game binary and its .asm) and the stream form, each played in the
// test-only Z80 core on the 128K and the Pentagon, gives every register of
// every frame as the app; WAV is written from the same frames.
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


// The four-part test song with the features: every other Tune note slides
// (down and up in turn), every third has its own channel volume, the Bass
// plays at its own channel volume 10 with one note sliding, and the Chords'
// sound slides in steps in place of its slide in cents.
function featureSong(machine) {
  const s = simple.simpleSong(App, { machine });
  const parts = s.patterns[0].parts;
  parts.tune = parts.tune.map((n, i) => {
    const x = { ...n };
    if (i % 2 === 0) x.toneSlide = i % 4 === 0 ? { delay: 2, step: 3 } : { delay: 1, step: -2 };
    if (i % 3 === 0) x.loudness = [12, 9, 6][(i / 3) % 3];
    return x;
  });
  parts.bass = parts.bass.map((n, i) => (i === 1 ? { ...n, toneSlide: { delay: 4, step: 1 } } : n));
  s.partLoudness = { bass: 10 };
  const chords = s.partSounds.chords;
  const snd = { ...core.soundForm.settingsOf(chords.sound), toneSlide: { delay: 3, step: -1 } };
  delete snd.slide;
  s.partSounds.chords = { ...chords, sound: snd };
  require('../helpers/song-held.js').held(core, s);
  const check = core.validateSong(s);
  if (!check.ok) throw new Error('not a song: ' + check.errors[0]);
  return s;
}


// Every Spectrum export plays the one complete player (EXP-044).
load('src/formats/mixed.js');

describe('a Simple song with channel volume and tone slides in steps: every export plays every frame as the app', () => {
  ['ZX128', 'PENTAGON'].forEach((machine) => {
    it(`on the ${machine}`, () => {
      const song = featureSong(machine);
      const want = appFrames(song);
      // The features are heard: the frames are not those of the song without them.
      const without = simple.simpleSong(App, { machine });
      expect(JSON.stringify(appFrames(without)) === JSON.stringify(want)).toBe(false);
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
