// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-008, EXP-012. A buzz that ends low (D0k's mark of 9 December
// 2026: Ringing round bass at C1 "still ends with a click"). Measured
// cause: a triangle buzz with its tone off is cut at the note's end
// wherever its wave is; cut near the top it falls from full to silence in
// one sample, a step about 5 times the largest the held wave makes (every
// triangle buzz of the library, at notes across its range [M, 9 December
// 2026]). A sound marked buzz.endLow plays its last buzz frame, and where
// that is not enough the one or two before it, at a buzz period moved by
// -16 to 15 so the wave ends on the chip's level 0: no frame added, no
// level lowered, every export the same frames.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
['src/ui/simple-model.js', 'src/ui/roll-model.js', 'src/ui/write-tools-model.js', 'src/ui/drum-model.js', 'src/ui/chord-model.js',
  'src/presets/part-sounds.js', 'src/presets/sound-library.js', 'src/ui/sounds-model.js', 'src/presets/beats.js', 'src/presets/chord-sets.js',
  'src/presets/styles.js', 'src/presets/songs.js', 'src/ui/start-model.js', 'src/presets/starter-tunes.js'].forEach((f) => load(f));
const { loadApp } = require('../../../scripts/app-loader.js');
const App = loadApp(['formats', 'export']);
const z80 = require('../../helpers/z80-harness.js');
load('src/allocator/planner.js');
load('src/engine/render.js');
const core = App.core;
const F = App.formats;
const lib = App.presets.library;
const MACHINES = ['ZX128', 'PENTAGON'];
const RATE = 44100;

// The buzz sounds marked (D0k, 9 December 2026): every triangle buzz with its tone off
// whose end clicked [M, 9 December 2026], and Round bass and Ringing buzz
// bass, which shipped songs use (D0k's marks on the buzz-ends page, 9
// December 2026, 14:53; left out until then), but Reverse swell (a hold-top
// shape, which never comes down without starting again; its end step was
// 0.013, a tenth of the others').
const MARKED = ['bassBuzz2', 'bassBuzz4', 'roundBuzzBass', 'softBuzzBass', 'bassFingered', 'doubleBass', 'frenchHorn', 'tuba', 'drone', 'spaceDrone',
  'leadBuzz2', 'leadBuzz3', 'leadBuzz4', 'leadBuzz6', 'bassBuzz6', 'bassBuzz7', 'padBuzz1', 'padBuzz3', 'kickBuzz1', 'effectBuzz1', 'effectBuzz6'];

function framesOf(sound, note, held, machine) {
  return App.allocator.plan({ machine: machine || 'ZX128', length: held + 6,
    parts: { tune: { sound: sound, loudness: 15, notes: [{ note: note, on: 0, off: held }] } } }).frames.map((f) => Array.prototype.slice.call(f));
}
// The largest one-sample step of the wave at the note's end (its last
// frame to 3 frames after) and while held (frame 10 to the one before the
// last), rendered as the machine plays it.
function steps(frames, held, machine) {
  const m = machine || 'ZX128';
  const fr = core.frameRate(m);
  const out = App.engine.renderOffline(frames, { rate: fr, sampleRate: RATE, clock: core.CLOCKS[m], chipType: 'AY', stereo: 'MONO', machine: m }).left;
  const spf = RATE / fr;
  const big = (a, b) => { let x = 0; for (let i = Math.max(1, a); i < Math.min(b, out.length); i++) x = Math.max(x, Math.abs(out[i] - out[i - 1])); return x; };
  return { held: big(Math.round(10 * spf), Math.round((held - 1) * spf)), end: big(Math.round((held - 1) * spf), Math.round((held + 3) * spf)) };
}
const unmarked = (sound) => { const s = JSON.parse(JSON.stringify(sound)); delete s.buzz.endLow; return s; };

describe('a buzz that ends low', () => {
  it('the library marks the sounds measured, and no other', () => {
    const marked = Object.keys(lib.sounds).filter((id) => lib.sounds[id].sound && lib.sounds[id].sound.buzz && lib.sounds[id].sound.buzz.endLow);
    expect(marked.sort()).toEqual(MARKED.slice().sort());
    // Round bass and Ringing buzz bass were left out until D0k's marks of 9 December 2026.
    ['reverseSwell'].forEach((id) => expect(!!lib.sounds[id].sound.buzz.endLow, id).toBe(false));
  });

  it('the cause: Ringing round bass at C1 without the mark ends with a step about 5 times its held wave\'s, on some length', () => {
    const s = unmarked(lib.sounds.bassBuzz6.sound);
    let worst = 0;
    for (let held = 40; held < 48; held++) { const x = steps(framesOf(s, 24, held), held); worst = Math.max(worst, x.end / x.held); }
    expect(worst).toBeGreaterThan(4);
  });

  for (const machine of MACHINES) {
    it(`Ringing round bass at C1 (D0k's mark) ends with no step larger than its held wave makes, at every length from 40 to 47 frames, on the ${machine === 'ZX128' ? '128K' : 'Pentagon'}`, () => {
      for (let held = 40; held < 48; held++) {
        const x = steps(framesOf(lib.sounds.bassBuzz6.sound, 24, held, machine), held, machine);
        expect(x.end / x.held, `held ${held}`).toBeLessThanOrEqual(1.05);
      }
    });
  }

  it('only the buzz period of the note\'s last 3 buzz frames moves, by -16 to 15; no other register, no frame added, no level lowered', () => {
    const s = lib.sounds.bassBuzz6.sound;
    for (let note = 24; note <= 60; note += 6) {
      for (let held = 40; held < 48; held++) {
        for (const machine of MACHINES) {
          const a = framesOf(unmarked(s), note, held, machine);
          const b = framesOf(s, note, held, machine);
          expect(b.length).toBe(a.length);
          a.forEach((r, f) => {
            for (let i = 0; i < 14; i++) {
              if (i === 11 || i === 12) continue;
              expect(b[f][i], `note ${note} held ${held} frame ${f} register ${i}`).toBe(r[i]);
            }
            const pa = r[11] | (r[12] << 8), pb = b[f][11] | (b[f][12] << 8);
            // After the note, where no channel hears the buzz, the chip keeps
            // the period of the last frame (silent).
            const last = b[held - 1][11] | (b[held - 1][12] << 8);
            if (pb !== pa && f >= held) expect([0, 1, 2].some((c) => b[f][8 + c] & 0x10) || pb !== last, `note ${note} held ${held} frame ${f}`).toBe(false);
            else if (pb !== pa) {
              expect(f >= held - 3, `note ${note} held ${held} frame ${f}`).toBe(true);
              expect(pb - pa >= -16 && pb - pa <= 15, `note ${note} held ${held} frame ${f}`).toBe(true);
            }
          });
        }
      }
    }
  });

  // Measured 9 December 2026 [M]: each marked sound at every third note of
  // its range, held 40 to 43 frames on the 128K: the ends still making a
  // step more than 1.2 times the held wave's (where 3 frames moved by
  // -16 to 15 cannot bring the wave to level 0: the lowest notes, whose
  // period a move of 16 changes least, and the Fifth round zap, whose
  // chord pattern moves the buzz every frame so only its last frame may
  // move). Before the mark, on a wider set (every third note, 40 to 47
  // frames), 18 to 50 ends of each sound were over 1.2, the worst 5.1 [M].
  // The Round lead kept its fade until its release was cut (D0k's ruling,
  // 9 December 2026): after the buzz, ending at level 0, its tone sounded
  // at level C, and that start was the step measured, 25 of its ends over
  // 1.2 (at most 1.7 times the held wave's) [M]; cut, 1.
  const LEFT = { leadBuzz2: 2, leadBuzz3: 1, leadBuzz4: 1, leadBuzz6: 1, effectBuzz6: 2 };
  it('every marked sound across its range: the ends still over 1.2 times the held step are those measured', () => {
    const over = {};
    for (const id of MARKED) {
      const e = lib.sounds[id];
      const [lo, hi] = e.range || [36, 72];
      for (let note = lo; note <= hi; note += 3) {
        for (let held = 40; held < 44; held++) {
          const x = steps(framesOf(e.sound, note, held), held);
          if (x.end > 1.2 * x.held) over[id] = (over[id] || 0) + 1;
          expect(x.end / x.held, `${id} at ${note} held ${held}`).toBeLessThan(4);
        }
      }
    }
    expect(over).toEqual(LEFT);
  });

  it('a song using a marked sound exports to PT3 with every frame the same, and the one complete player takes it, on the 128K and the Pentagon', () => {
    // Drum and bass as it was before the genre rewrites (tests/fixtures), the
    // song these tests were written for.
    const def = require('../../fixtures/drum-and-bass-before-genre.js');
    const song = App.ui.startModel.buildStarterTune(Object.assign({}, def, { sounds: Object.assign({}, def.sounds, { bass: 'bassBuzz6' }) }));
    for (const machine of MACHINES) {
      const cut = core.loopCut(App.ui.exportModel.songFor(song, machine));
      const r = F.exportPT3Any(cut);
      expect(r.ok, machine).toBe(true);
      const back = F.importPT3(r.bytes);
      const want = core.sequenceSong(core.withInstrumentEnvelopes(cut)).chips[0];
      const got = core.sequenceSong(back.song).frames;
      expect(F.comparePT3Frames(want, got, r.tuning ? r.tuning.largestCents : 0).exact, machine).toBe(want.length);
      const g = F.buildGame(cut, { target: machine });
      expect(g.ok, machine + ' ' + g.id).toBe(true);
    }
  });

  // D0k's marks of 9 December 2026: the shipped songs using Round bass or
  // Ringing buzz bass, re-pinned in hiss-check and pulse-chords-unchanged,
  // still export exactly (the starters' .xay and .tap: starter-tunes.test.js).
  it('every shipped song using Round bass or Ringing buzz bass plays the one complete player\'s game build exactly as the app, on the 128K and the Pentagon', () => {
    const S = App.ui.startModel;
    const T = App.presets.starterTunes;
    const { appFrames } = require('../../helpers/golden-songs.js');
    const songs = App.presets.songs.examples.map((d) => [d.id, S.buildSong(d)])
      .concat(['list', 'awaiting', 'awaiting3', 'awaiting4'].flatMap((k) => (T[k] || []).map((d) => ['starter ' + d.id, S.buildStarterTune(d)])))
      .filter(([, song]) => ['tune', 'chords', 'bass'].some((p) => ['bassBuzz2', 'bassBuzz4'].includes(core.partSoundOf(song, p).id)));
    expect(songs.length > 0).toBe(true);
    for (const [id, song] of songs) {
      for (const machine of MACHINES) {
        const want = appFrames(App.ui.exportModel.songFor(song, machine));
        const g = F.buildGame(song, { target: machine, address: 32768 });
        expect(g.ok, `${id} on the ${machine}`).toBe(true);
        const m = z80.createMachine({ model: machine === 'ZX128' ? '128k' : 'pentagon' });
        m.load(g.address, g.bin);
        const got = z80.playFrames(m, { start: g.address, play: g.address + 3, frames: want.length }).frames;
        for (let i = 0; i < want.length; i++) for (let r = 0; r < 14; r++) if (got[i][r] !== want[i][r]) throw new Error(`${id} on the ${machine} frame ${i} reg ${r}`);
      }
    }
  });

  // Saved and opened again, a song's copy of a marked sound keeps the mark
  // and plays every frame as before (D0k, 9 December 2026).
  it('a song using a marked sound is saved and opened with the mark kept, every frame the same', () => {
    // Drum and bass as it was before the genre rewrites (tests/fixtures), the
    // song these tests were written for.
    const def = require('../../fixtures/drum-and-bass-before-genre.js');
    const song = App.ui.startModel.buildStarterTune(Object.assign({}, def, { sounds: Object.assign({}, def.sounds, { bass: 'bassBuzz6' }) }));
    expect(core.partSoundOf(song, 'bass').sound.buzz.endLow).toBe(true);
    const back = core.readProject(core.writeProject(song).bytes);
    expect(back.ok).toBe(true);
    expect(core.partSoundOf(back.song, 'bass').sound.buzz.endLow).toBe(true);
    expect(core.sequenceSong(back.song).frames).toEqual(core.sequenceSong(song).frames);
  });

  it('a sound\'s endLow is true or false', () => {
    expect(core.soundErrors({ volume: 'F', buzz: { shape: 10, endLow: 'yes' }, lite: { volume: 'F' } })).toContain('buzz.endLow must be true or false');
    expect(core.soundErrors({ volume: 'F', buzz: { shape: 10, endLow: true }, lite: { volume: 'F' } })).toEqual([]);
  });
});

// Every change to a playing song plans the whole song again (UIX-024); in Firefox that took 24 to 39 ms for the
// first starter, more than a 20 ms frame, and nearly all of it was this search [M, 11 December 2026, Firefox and
// Chromium, the Copy block change while playing]. A note's end is kept by what decides it, so the same note
// planned again is not searched again, and the frames are the same.
describe('a buzz end found once is not searched again', () => {
  it('planning the same notes twice searches once and gives the same frames', () => {
    const P = App.allocator;
    expect(typeof P.lowEndStats).toBe('function');
    const plan = () => framesOf(lib.sounds.roundBuzzBass.sound, 36, 44);
    P.lowEndStats(true);
    const first = plan();
    const searched = P.lowEndStats().searched;
    expect(searched).toBeGreaterThan(0);
    const again = plan();
    expect(P.lowEndStats().searched).toBe(searched);
    expect(again).toEqual(first);
  });
});
