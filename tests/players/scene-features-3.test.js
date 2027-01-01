// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-028, EXP-008, VCH-010, ENG-010. Every export follows the scene's
// features of job 3 (scene-features spec 3): a Simple song of two blocks
// whose notes set the base noise, slide the buzz, sound on and off, start
// their sound or chord pattern at a later frame, whose Bass sound moves its
// buzz by offsets a frame, and whose second block's first Tune note glides
// from the first block's last, written in the compact form (.xay, the .tap
// of the form kept and of the compact form, the game binary and its .asm)
// and the stream form, each played in the test-only Z80 core on the 128K
// and the Pentagon, gives every register of every frame as the app; WAV is
// written from the same frames.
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


// The four-part test song with the features (each heard: taken away, the
// frames change).
function featureSong(machine) {
  const s = simple.simpleSong(App, { machine, blocks: [{}, { transpose: 2 }], positions: [0, 1], sounds: { bass: 'sawBuzzBass' } });
  const [p0, p1] = s.patterns.map((p) => p.parts);
  p0.tune[0] = { ...p0.tune[0], baseNoise: 6 };
  p0.tune[1] = { ...p0.tune[1], onOff: { on: 2, off: 2 } };
  p0.tune[2] = { ...p0.tune[2], soundFrom: 2 };
  p0.chords = p0.chords.map((n) => (n.row === p0.chords[0].row ? { ...n, patternFrom: 1 } : n));
  p0.bass[0] = { ...p0.bass[0], buzzSlide: { delay: 2, step: -1 } };
  const first = p1.tune.reduce((a, n) => (n.row < a.row ? n : a), p1.tune[0]);
  p1.tune = p1.tune.map((n) => (n === first ? { ...n, portamento: { delay: 1, step: 10 } } : n));
  const bass = s.partSounds.bass;
  // Its buzz walks up two periods each turn of a three-frame loop, with a
  // wobble of one either side (its levels are the buzz's, as before).
  s.partSounds.bass = { ...bass, sound: { ...core.soundForm.settingsOf(bass.sound), volume: 'F|FF', noiseBuzzOffsets: [{ by: 1 }, { by: 2, accumulates: true }, { by: -1 }] } };
  require('../helpers/song-held.js').held(core, s);
  const check = core.validateSong(s);
  if (!check.ok) throw new Error('not a song: ' + check.errors[0]);
  return s;
}


// Every Spectrum export plays the one complete player (EXP-044).
load('src/formats/mixed.js');

describe('a Simple song with base noise, a buzz slide, on/off, a sound and a chord pattern started later, buzz offsets in a sound and a glide from the block before: every export plays every frame as the app', () => {
  ['ZX128', 'PENTAGON'].forEach((machine) => {
    it(`on the ${machine}`, () => {
      const song = featureSong(machine);
      const want = appFrames(song);
      // The features are heard: the frames are not those of the song without them.
      const without = simple.simpleSong(App, { machine });
      expect(JSON.stringify(appFrames(without)) === JSON.stringify(want)).toBe(false);
      // Each is heard on its own: taken away, the frames change.
      const less = (f) => { const x = JSON.parse(JSON.stringify(song)); f(x); return JSON.stringify(appFrames(x)) === JSON.stringify(want); };
      const p0 = (x) => x.patterns[0].parts;
      expect(less((x) => p0(x).tune.forEach((n) => delete n.baseNoise)), 'base noise').toBe(false);
      expect(less((x) => p0(x).tune.forEach((n) => delete n.onOff)), 'on/off').toBe(false);
      expect(less((x) => p0(x).tune.forEach((n) => delete n.soundFrom)), 'sound from').toBe(false);
      expect(less((x) => p0(x).chords.forEach((n) => delete n.patternFrom)), 'pattern from').toBe(false);
      expect(less((x) => p0(x).bass.forEach((n) => delete n.buzzSlide)), 'buzz slide').toBe(false);
      expect(less((x) => require('../helpers/song-held.js').changeSound(core, x, 'bass', (st) => { delete st.noiseBuzzOffsets; })), 'buzz offsets').toBe(false);
      expect(less((x) => x.patterns[1].parts.tune.forEach((n) => delete n.portamento)), 'glide from the block before').toBe(false);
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

describe('a glide on the loop\'s first note: the first time through it has no note before, the loop pass glides from the last block\'s last note', () => {
  it('the .xay plays both passes every frame as the app', () => {
    const s = core.createSong({ rows: 16, target: { machine: 'ZX128' } });
    s.speed = 2;
    s.partSounds = { tune: { id: 'mine', name: 'Mine', sound: { volume: 'FDB|9' } } };
    const b2 = JSON.parse(JSON.stringify(s.patterns[0]));
    s.patterns[0].parts = { tune: [{ row: 0, length: 8, note: 62, portamento: { delay: 1, step: 4 } }, { row: 8, length: 8, note: 60 }] };
    b2.parts = { tune: [{ row: 0, length: 8, note: 64 }, { row: 8, length: 8, note: 69 }] };
    s.patterns.push(b2);
    s.positions = [0, 1];
    s.loopPosition = 0;
    require('../helpers/song-held.js').held(core, s);
    expect(core.validateSong(s).ok).toBe(true);
    const played = core.sequenceSong(s);
    expect(played.loopFrame).toBe(64);
    const tone = (r) => r[0] | (r[1] << 8);
    // The loop pass glides; the first pass does not.
    expect(tone(played.frames[64])).not.toBe(tone(played.frames[0]));
    expect(tone(played.frames[1])).toBe(tone(played.frames[0]));
    const want = appFrames(s);
    const x = F.writeXay(s, { target: 'ZX128' });
    expect(x.ok).toBe(true);
    same(xayFrames(x.bytes, 'ZX128', want.length).frames, want, '.xay');
  });
});
