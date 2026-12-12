// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-010, SND-021, ENG-011, LIC-006. Copy a sound: a note or a hit
// in a recording measured frame by frame at the machine's own frame rate
// and written as an ordinary sound of the library (volume levels, hiss,
// pitch movement, the buzz with its tone-only Lite version), and how close
// the chip's copy, played by the app's own planner and engine, is to the
// recording: 0 to 100.
//
// The recordings are our own (tests/helpers/recordings.js). Where the
// recording was made by our own engine from a known sound, the copy is held
// to that sound; the figures and where they come from:
//   volume within one chip level, 3 dB [P: the app's volume curve,
//     src/core/volume.js], on every frame;
//   a copy of our own engine's sound at least 90% close [A: a copy of a
//     sound the chip can play exactly should lose little; measured values
//     are printed];
//   a different note, or a hit against a note, scores lower than the same
//     sound again.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const R = require('../../helpers/recordings.js');

const App = load('src/analysis/copy-sound.js');
load('src/presets/sound-library.js');
load('src/engine/render.js');
const A = App.analysis;
const core = App.core;
const rec = (samples) => A.recording([samples], R.RATE);
const levelsOf = (volume) => volume.replace('|', '').split('').map((c) => parseInt(c, 16));
const lib = (id) => App.presets.library.sounds[id].sound;

describe('how close two recordings sound', () => {
  const a = rec(R.chip(App, { volume: 'FEDCBA9876543210' }, 60, 16, 20));
  it('a recording against itself is 100, against silence 0, and the order does not matter', () => {
    expect(A.closeness(a, a)).toBe(100);
    expect(A.closeness(a, rec(R.silence(0.4)))).toBe(0);
    const b = rec(R.chip(App, { volume: 'FDB97531' }, 60, 8, 20));
    expect(A.closeness(a, b)).toBe(A.closeness(b, a));
    const c = A.closeness(a, b);
    expect(c > 0 && c < 100 && Number.isInteger(c)).toBe(true);
  });

  it('how loud the recording was made does not change it', () => {
    const quiet = rec(a.samples.map((v) => v * 0.25));
    expect(A.closeness(a, quiet)).toBeGreaterThan(98);
  });

  it('the same sound a note higher is less close than the same sound, and a hit is further still', () => {
    const same = rec(R.chip(App, { volume: 'FEDCBA9876543210' }, 60, 16, 20));
    const higher = rec(R.chip(App, { volume: 'FEDCBA9876543210' }, 61, 16, 20));
    const octave = rec(R.chip(App, { volume: 'FEDCBA9876543210' }, 72, 16, 20));
    const hit = rec(R.hit(0.4));
    const c = [A.closeness(a, same), A.closeness(a, higher), A.closeness(a, octave), A.closeness(a, hit)];
    console.log('NOTE: closeness of a chip note to itself, a semitone up, an octave up, a noise hit: ' + c.join(', ') + '%');
    expect(c[0]).toBe(100);
    expect(c[1]).toBeLessThan(c[0]);
    expect(c[2]).toBeLessThan(c[1]);
    expect(c[3]).toBeLessThan(c[1]);
  });

  it('a sound that fades sooner is less close the sooner it fades', () => {
    const shorter = rec(R.chip(App, { volume: 'FEDCBA987654' + '0000' }, 60, 16, 20));
    const muchShorter = rec(R.chip(App, { volume: 'FEDC' + '000000000000' }, 60, 16, 20));
    expect(A.closeness(a, shorter)).toBeGreaterThan(A.closeness(a, muchShorter));
    expect(A.closeness(a, shorter)).toBeLessThan(100);
  });

  it('loudness and pitch over time weigh more than tone colour', () => {
    // The same held note as a pure tone and with eight harmonics: the same
    // loudness and pitch over time, another tone colour. Against it, the
    // pure tone a semitone up, and the pure tone stopping halfway.
    const pure = rec(R.held(R.hzOf(60), 0.4, { harmonics: 1 }));
    const bright = A.closeness(pure, rec(R.held(R.hzOf(60), 0.4, { harmonics: 8 })));
    const higher = A.closeness(pure, rec(R.held(R.hzOf(61), 0.4, { harmonics: 1 })));
    const half = A.closeness(pure, rec(R.place(0.4, [[0, R.held(R.hzOf(60), 0.2, { harmonics: 1 })]])));
    console.log('NOTE: a pure held note against itself with eight harmonics, a semitone up, stopping halfway: ' + [bright, higher, half].join(', ') + '%');
    expect(bright).toBeGreaterThan(higher);
    expect(bright).toBeGreaterThan(half);
  });
});

describe('a recording measured frame by frame', () => {
  it('at the machine\'s own frame rate: 50.02 a second on a 128K, 48.83 on a Pentagon', () => {
    const x = rec(R.chip(App, { volume: 'F' }, 60, 50, 50));
    const m128 = A.measure(x, { machine: 'ZX128' });
    const mPent = A.measure(x, { machine: 'PENTAGON' });
    expect(m128.rate).toBe(core.frameRate('ZX128'));
    expect(mPent.rate).toBe(core.frameRate('PENTAGON'));
    expect(m128.frames.length).toBe(50);
    expect(mPent.frames.length).toBe(Math.round(x.seconds * core.frameRate('PENTAGON')));
  });

  it('the loudness of each frame is the chip level it was played at, within one level', () => {
    const volume = 'FEDCBA98765432';
    const m = A.measure(rec(R.chip(App, { volume }, 60, 14, 16)), { machine: 'ZX128' });
    const peak = Math.max(...m.frames.map((f) => f.level));
    let worst = 0;
    levelsOf(volume).forEach((want, i) => { worst = Math.max(worst, Math.abs(A.levelFor(m.frames[i].level / peak, 'ZX128') - want)); });
    console.log('NOTE: chip levels read back from our own engine\'s recording within ' + worst + ' level (limit 1)');
    expect(worst <= 1).toBe(true);
  });

  it('a frame of a note has its pitch; a frame of hiss is marked as hiss and has none', () => {
    const note = A.measure(rec(R.chip(App, { volume: 'F' }, 57, 10, 10)), { machine: 'ZX128' });
    note.frames.slice(1, 9).forEach((f) => {
      expect(Math.abs(1200 * Math.log2(f.hz / 220))).toBeLessThan(10);
      expect(f.hiss).toBeLessThan(0.5);
    });
    const hiss = A.measure(rec(R.hit(0.2, { fade: 1 })), { machine: 'ZX128' });
    hiss.frames.slice(1, 9).forEach((f) => { expect(f.hz).toBe(null); expect(f.hiss).toBeGreaterThan(0.5); });
  });

  it('only the part chosen is measured', () => {
    const x = rec(R.place(1, [[0.5, R.chip(App, { volume: 'F' }, 60, 10, 10)]]));
    const m = A.measure(x, { machine: 'ZX128', from: 0.5, to: 0.7 });
    expect(m.frames.length).toBe(10);
    expect(m.frames[2].level).toBeGreaterThan(0);
  });
});

describe('a sound copied from our own engine\'s recording comes back as it was', () => {
  const copyOf = (sound, midi, held, total, o) => A.copySound(rec(R.chip(App, sound, midi, held, total)), Object.assign({ machine: 'ZX128' }, o));

  it('a fading square note: the note, the levels within one, no hiss, no buzz, at least 90% close', () => {
    const volume = 'FEDCBA9876543';
    const c = copyOf({ volume }, 60, 13, 16);
    expect(c.ok).toBe(true);
    expect(c.note).toBe(60);
    expect(c.sound.buzz).toBe(undefined);
    expect(c.sound.noise).toBe(undefined);
    const got = levelsOf(c.sound.volume);
    levelsOf(volume).forEach((want, i) => expect(Math.abs((got[i] || 0) - want) <= 1, 'frame ' + i + ': ' + c.sound.volume).toBe(true));
    console.log('NOTE: a fading square note of our own engine copied: ' + c.sound.volume + ' for ' + volume + ', ' + c.closeness + '% close (limit 90)');
    expect(c.closeness >= 90).toBe(true);
    expect(c.kind).toBe('tone');
  });

  it('every copy is a sound the song model accepts, with the copy played by the engine beside it', () => {
    for (const id of ['squareLead', 'staccatoPluck', 'sawBuzzBass', 'bell', 'softLead']) {
      const c = copyOf(lib(id), id === 'sawBuzzBass' ? 36 : 60, 20, 30);
      expect(c.ok, id).toBe(true);
      expect(core.soundErrors(c.sound), id + ' ' + JSON.stringify(c.sound)).toEqual([]);
      expect(c.ours.rate).toBe(R.RATE);
      expect(c.ours.samples.length).toBeGreaterThan(0);
      expect(Number.isInteger(c.closeness) && c.closeness >= 0 && c.closeness <= 100, id).toBe(true);
      // The copy plays through the planner as any sound does.
      const plan = App.allocator.plan({ machine: 'ZX128', length: 30, parts: { tune: { sound: c.sound, notes: [{ note: c.note, on: 0, off: 20 }] } } });
      expect(plan.frames.length).toBe(30);
    }
  });

  it('the four kinds are tried, simplest first, and a less simple one kept only where it is clearly closer', () => {
    const c = copyOf({ volume: 'FEDCBA9876543' }, 60, 13, 16);
    expect(c.tried.map((t) => t.kind)).toEqual(['tone', 'tone+hiss', 'buzz', 'buzz+tone']);
    expect(c.tried.find((t) => t.kind === c.kind).closeness).toBe(c.closeness);
    // Nothing tried is closer by 3 points or more than what was kept.
    const best = Math.max(...c.tried.map((t) => t.closeness));
    expect(best - c.closeness).toBeLessThan(3);
    // A note that starts with hiss keeps its hiss: it is clearly closer.
    const h = copyOf({ volume: 'FDB97531', noise: { period: 3, frames: [0, 1] } }, 60, 8, 12);
    expect(h.kind).toBe('tone+hiss');
    expect(h.closeness - h.tried.find((t) => t.kind === 'tone').closeness >= 3).toBe(true);
  });

  it('hiss on the first frame only is copied as hiss on the first frame', () => {
    const c = copyOf({ volume: 'FDB97531', noise: { period: 3, frames: [0, 1] } }, 60, 8, 12);
    expect(c.kind).toBe('tone+hiss');
    expect(c.sound.noise.all).toBe(undefined);
    expect(c.sound.noise.frames.includes(0)).toBe(true);
    expect(c.sound.noise.frames.every((f) => f <= 2)).toBe(true);
    expect(c.note).toBe(60);
  });

  it('a hit of hiss: hiss on every frame, at the hiss pitch nearest the recording\'s', () => {
    // Hiss alone, as a part's sound plays it: the tone above hearing.
    const above = core.CLOCKS.ZX128 / 16;
    const low = copyOf({ volume: 'FDB97531', noise: { period: 28, all: true }, hz: above }, 60, 8, 12);
    const high = copyOf({ volume: 'FDB97531', noise: { period: 2, all: true }, hz: above }, 60, 8, 12);
    expect(low.pitched).toBe(false);
    expect(low.sound.hz).toBe(above);
    expect(low.sound.noise.all).toBe(true);
    expect(high.sound.noise.all).toBe(true);
    console.log('NOTE: hiss pitch 28 copied as ' + low.sound.noise.period + ', 2 as ' + high.sound.noise.period);
    expect(low.sound.noise.period).toBeGreaterThan(high.sound.noise.period);
    expect(Math.abs(low.sound.noise.period - 28) <= 8).toBe(true);
    expect(Math.abs(high.sound.noise.period - 2) <= 3).toBe(true);
  });

  it('a buzz bass is copied as a buzz of the same family, with a tone-only Lite version', () => {
    const saw = copyOf({ volume: 'F', buzz: { shape: 8 }, lite: { volume: 'FEDDCC|C', fade: 2 } }, 36, 24, 26);
    expect(saw.kind).toBe('buzz');
    expect([8, 12].includes(saw.sound.buzz.shape), 'shape ' + saw.sound.buzz.shape).toBe(true);
    expect(saw.sound.lite.buzz).toBe(undefined);
    expect(core.soundErrors(saw.sound)).toEqual([]);
    expect(saw.note).toBe(36);
    // A triangle plays at its note, and is copied at ratio 1. (This test
    // once played it at C3, read it as C2 and expected ratio 1/2: the
    // triangle then sounded an octave under its note.) E2: in tune.
    const round = copyOf({ volume: 'F', buzz: { shape: 10 }, lite: { volume: 'DDCCBB|B', fade: 2 } }, 40, 24, 26);
    expect(round.note).toBe(40);
    expect(round.kind).toBe('buzz');
    expect(round.sound.buzz.ratio).toBe(undefined);
    expect([10, 14].includes(round.sound.buzz.shape), 'shape ' + round.sound.buzz.shape).toBe(true);
    const tone = saw.tried.find((t) => t.kind === 'tone').closeness;
    console.log('NOTE: a saw buzz bass of our own engine copied as a buzz: ' + saw.closeness + '% close, as a plain tone ' + tone + '%; a round buzz bass ' + round.closeness + '%');
    expect(saw.closeness).toBeGreaterThan(tone);
    expect(saw.closeness >= 90).toBe(true);
  });

  it('a note held at a steady level is copied with a loop, so it lasts as long as any note played', () => {
    const c = copyOf({ volume: 'FEDD|D', fade: 2 }, 60, 40, 60);
    expect(c.sound.volume.includes('|'), c.sound.volume).toBe(true);
    expect(c.sound.fade > 0).toBe(true);
    const loop = levelsOf(c.sound.volume.split('|')[1]);
    loop.forEach((l) => expect(Math.abs(l - 13) <= 1).toBe(true));
    expect(c.held).toBe(40);
    expect(c.closeness >= 90, c.closeness + '%').toBe(true);
  });
});

describe('pitch movement is copied', () => {
  const copy = (samples, o) => A.copySound(rec(samples), Object.assign({ machine: 'ZX128' }, o));

  it('a slide up into the note', () => {
    const c = copy(R.held(R.hzOf(64), 0.6, { slide: { cents: -200, seconds: 0.2 } }));
    expect(c.note).toBe(64);
    console.log('NOTE: a slide of -200 cents over 10 frames copied as ' + JSON.stringify(c.sound.slide));
    expect(Math.abs(c.sound.slide.cents + 200)).toBeLessThan(50);
    expect(Math.abs(c.sound.slide.frames - 10) <= 3).toBe(true);
  });

  it('vibrato: its depth and its speed', () => {
    const c = copy(R.held(R.hzOf(67), 1.0, { vibrato: { cents: 30, hz: 6 } }));
    expect(c.note).toBe(67);
    console.log('NOTE: vibrato of 30 cents at 6 Hz copied as ' + JSON.stringify(c.sound.vibrato));
    expect(Math.abs(c.sound.vibrato.cents - 30)).toBeLessThan(10);
    expect(Math.abs(c.sound.vibrato.hz - 6)).toBeLessThan(0.5);
  });

  it('a steady note has neither', () => {
    const c = copy(R.held(R.hzOf(62), 0.5));
    expect(c.sound.slide).toBe(undefined);
    expect(c.sound.vibrato).toBe(undefined);
    expect(c.sound.pitch).toBe(undefined);
  });

  it('a kick, falling two octaves: pitch steps from high down to the note', () => {
    const c = copy(R.kick(0.4));
    expect(c.ok).toBe(true);
    console.log('NOTE: a kick falling from 220 to 55 Hz copied as note ' + c.note + ', pitch steps ' + JSON.stringify(c.sound.pitch) + ', ' + c.closeness + '% close');
    expect(c.note).toBe(33);
    expect(c.sound.pitch[0]).toBeGreaterThan(11);
    expect(c.sound.pitch[c.sound.pitch.length - 1]).toBe(0);
    for (let i = 1; i < c.sound.pitch.length; i++) expect(c.sound.pitch[i] <= c.sound.pitch[i - 1]).toBe(true);
  });
});

describe('sounds that are not the chip\'s', () => {
  it('a plucked string: the right note, a fading volume, and a score', () => {
    const c = A.copySound(rec(R.pluck(196, 0.6, { fade: 0.15 })), { machine: 'ZX128' });
    expect(c.note).toBe(55);
    const l = levelsOf(c.sound.volume);
    expect(l[0] >= 14 || l[1] >= 14).toBe(true);
    expect(l[l.length - 1]).toBe(0);
    // The score is far from 100, as it should be (a square wave is much
    // brighter than this string), and still knows the copy from the same
    // sound an octave off and from a hit.
    const x = rec(R.pluck(196, 0.6, { fade: 0.15 }));
    const octaveOff = A.closeness(x, A.playSound(c.sound, c.note + 12, c.held, c.held + 2, { machine: 'ZX128' }));
    const asHit = A.closeness(x, rec(R.hit(0.6, { fade: 0.15 })));
    console.log('NOTE: a generated plucked string copied as ' + c.kind + ', ' + c.closeness + '% close; the same copy an octave off ' + octaveOff + '%, a noise hit ' + asHit + '%');
    expect(c.closeness).toBeGreaterThan(octaveOff);
    expect(c.closeness).toBeGreaterThan(asHit);
    expect(c.closeness).toBeLessThan(90);
  });

  it('a noise hit: hiss on every frame, with what a drum would need beside it', () => {
    const c = A.copySound(rec(R.hit(0.3)), { machine: 'ZX128' });
    expect(c.ok).toBe(true);
    expect(c.pitched).toBe(false);
    expect(c.sound.noise.all).toBe(true);
    expect(core.soundErrors(c.sound)).toEqual([]);
    // The same hit as a kit's drum is written: a level, a hiss pitch and a
    // tone or none, frame by frame.
    expect(c.drum.frames.length).toBeGreaterThan(3);
    c.drum.frames.forEach((f) => { expect(f.level >= 0 && f.level <= 15).toBe(true); expect(f.hz).toBe(null); expect(f.noise >= 0 && f.noise <= 31).toBe(true); });
    console.log('NOTE: a generated noise hit copied ' + c.closeness + '% close');
  });

  it('a hit with no pitch copied for a tuned part stays hiss with its tone out of hearing', () => {
    for (const part of [undefined, 'tune', 'bass', 'chords']) {
      const c = A.copySound(rec(R.hit(0.3)), { machine: 'ZX128', part });
      expect(c.kind, String(part)).toBe('hiss');
      expect(c.sound.hz).toBe(core.CLOCKS.ZX128 / 16);
    }
  });
});

describe('a hit with no pitch copied for the Drums part is a kit drum', () => {
  load('src/presets/part-sounds.js');
  const kits = App.presets.kits;
  const CLEARLY = 3;
  const playKitDrum = (kitId, drumId) => A.playDrum(kits[kitId].drums.find((d) => d.id === drumId), 30, { machine: 'ZX128', sampleRate: R.RATE });

  it('a noise hit becomes a drum: the kit form, hiss on every sounding frame, no tone, played as a drum to say how close', () => {
    const x = rec(R.hit(0.3));
    const c = A.copySound(x, { machine: 'ZX128', part: 'drums' });
    expect(c.ok).toBe(true);
    expect(c.pitched).toBe(false);
    expect(c.kind).toBe('drum');
    expect(['snare', 'hat', 'cymbal']).toContain(c.drum.role);
    expect(core.PART_DRUMS).toContain(c.drum.id);
    c.drum.frames.forEach((f, i) => {
      expect(f.level >= 0 && f.level <= 15).toBe(true);
      expect(f.hz, 'frame ' + i).toBe(null);
      if (f.level > 0) expect(Number.isInteger(f.noise) && f.noise >= 0 && f.noise <= 31, 'frame ' + i).toBe(true);
    });
    // How close is the drum as the planner plays it.
    expect(c.closeness).toBe(A.closeness(x, A.playDrum(c.drum, c.drum.frames.length + 2, { machine: 'ZX128', sampleRate: R.RATE })));
    const asHiss = A.copySound(x, { machine: 'ZX128' }).closeness;
    console.log('NOTE: a generated noise hit copied for the Drums part as a ' + c.drum.role + ' (' + c.drum.id + '), ' + c.closeness + '% close; as hiss for a tuned part ' + asHiss + '%');
    expect(c.closeness).toBeGreaterThan(asHiss - CLEARLY);
  });

  // The kit's own drums with no pitch, played by our engine, are copied
  // back as the kind of drum they are.
  for (const [kitId, drumId, role] of [['rock', 'hat', 'hat'], ['rock', 'openHat', 'hat'], ['rock', 'crash', 'cymbal'], ['rock', 'clap', 'snare'], ['rock', 'snare', 'snare']]) {
    it('the ' + kitId + ' kit\'s ' + drumId + ' copied back is a ' + role + ', at least 90% close', () => {
      const x = playKitDrum(kitId, drumId);
      const c = A.copySound(x, { machine: 'ZX128', part: 'drums' });
      console.log('NOTE: the ' + kitId + ' kit\'s ' + drumId + ' of our own engine copied for the Drums part as ' + c.kind + ' ' + c.drum.role + ' (' + c.drum.id + '), ' + c.closeness + '% close (limit 90)');
      expect(c.kind).toBe('drum');
      expect(c.drum.role).toBe(role);
      expect(c.closeness >= 90, c.closeness + '%').toBe(true);
    });
  }

  it('kept as a one-drum kit: the kits\' own form, its one drum playing every hit, and usable in any kit', () => {
    const c = A.copySound(rec(R.hit(0.3)), { machine: 'ZX128', part: 'drums' });
    const kit = A.drumKit(c.drum, { id: 'mine-1', name: 'My drum' });
    expect(kit.id).toBe('mine-1');
    expect(kit.name).toBe('My drum');
    expect(kit.drums.length).toBe(1);
    const d = kit.drums[0];
    expect(d.id).toBe(c.drum.id);
    expect(d.name).toBe('My drum');
    expect(d.role).toBe(c.drum.role);
    expect(d.frames).toEqual(c.drum.frames);
    expect(kit.main).toEqual([d.id]);
    // Every hit of a beat, whatever drum it names, plays the kit's one drum.
    for (const id of core.PART_DRUMS) expect(core.resolveDrum(kit, id), id).toBe(d.id);
    // Its drum has the same fields as every kit's drums, so a mixed kit can hold it.
    const shape = (x) => Object.keys(x).sort().join() + ' ' + Object.keys(x.frames[0]).sort().join();
    expect(shape(d)).toBe(shape(kits.rock.drums[0]));
    // The planner plays it as any drum.
    const plan = App.allocator.plan({ machine: 'ZX128', length: 40, parts: { drums: { kit: { [d.id]: { role: d.role, frames: d.frames } }, hits: [{ drum: d.id, on: 0 }, { drum: d.id, on: 20 }] } } });
    expect(plan.frames.length).toBe(40);
  });
});

describe('a hit with pitch copied for the Drums part is a kit drum too', () => {
  load('src/presets/part-sounds.js');
  const kits = App.presets.kits;
  const playKitDrum = (kitId, drumId) => A.playDrum(kits[kitId].drums.find((d) => d.id === drumId), 30, { machine: 'ZX128', sampleRate: R.RATE });

  it('a kick falling two octaves: the kit form, its tone gliding from where it starts down to the note, played as a drum to say how close', () => {
    const x = rec(R.kick(0.4));
    const c = A.copySound(x, { machine: 'ZX128', part: 'drums' });
    expect(c.ok).toBe(true);
    expect(c.pitched).toBe(true);
    expect(c.kind).toBe('drum');
    expect(c.drum).toMatchObject({ role: 'kick', id: 'kick' });
    const sounding = c.drum.frames.filter((f) => f.level > 0);
    sounding.forEach((f, i) => { expect(f.hz > 0, 'frame ' + i).toBe(true); if (i) expect(f.hz <= sounding[i - 1].hz, 'frame ' + i).toBe(true); });
    expect(sounding[0].hz >= sounding[sounding.length - 1].hz).toBe(true);
    expect(Math.abs(1200 * Math.log2(sounding[sounding.length - 1].hz / 55))).toBeLessThan(50);
    expect(c.closeness).toBe(A.closeness(x, A.playDrum(c.drum, c.drum.frames.length + 2, { machine: 'ZX128', sampleRate: R.RATE })));
    // Kept as a one-drum kit in the kits' own form, as a hit with no pitch is.
    const shape = (d) => Object.keys(d).sort().join() + ' ' + Object.keys(d.frames[0]).sort().join();
    expect(shape(A.drumKit(c.drum, { id: 'mine-2', name: 'My kick' }).drums[0])).toBe(shape(kits.rock.drums[0]));
    console.log('NOTE: a generated kick (220 to 55 Hz) copied for the Drums part as a ' + c.drum.role + ', ' + sounding[0].hz + ' to ' + sounding[sounding.length - 1].hz + ' Hz, ' + c.closeness + '% close');
  });

  it('the same kick copied for a tuned part stays a sound', () => {
    for (const part of [undefined, 'bass']) {
      const c = A.copySound(rec(R.kick(0.4)), { machine: 'ZX128', part });
      expect(c.kind === 'drum', String(part)).toBe(false);
      expect(core.soundErrors(c.sound)).toEqual([]);
    }
  });

  // The kits' own drums with pitch, played by our engine, are copied back
  // as the kind of drum they are, at least 80% close [A: a drum with a
  // tone is fitted by trying moves, which can stop short of the drum
  // itself; measured values are printed].
  for (const [kitId, drumId, role, id] of [['rock', 'kick', 'kick', 'kick'], ['rock', 'lowTom', 'tom', 'lowTom'], ['rock', 'highTom', 'tom', 'highTom'], ['chip', 'kick', 'kick', 'kick']]) {
    it('the ' + kitId + ' kit\'s ' + drumId + ' copied back is a ' + role + ', at least 80% close', () => {
      const c = A.copySound(playKitDrum(kitId, drumId), { machine: 'ZX128', part: 'drums' });
      console.log('NOTE: the ' + kitId + ' kit\'s ' + drumId + ' of our own engine copied for the Drums part as ' + c.kind + ' ' + c.drum.role + ' (' + c.drum.id + '), ' + c.closeness + '% close (limit 80)');
      expect(c.kind).toBe('drum');
      expect(c.drum.role).toBe(role);
      expect(c.drum.id).toBe(id);
      expect(c.closeness >= 80, c.closeness + '%').toBe(true);
    });
  }
});

describe('the part chosen', () => {
  it('the part chosen on the strip is the part copied; on the Pentagon the copy is measured at its frame rate', () => {
    const x = rec(R.place(1.5, [[0.1, R.pluck(330, 0.3, { fade: 0.06 })], [0.8, R.pluck(220, 0.5, { fade: 0.1 })]]));
    const marks = A.findNotes(x).marks;
    const c = A.copySound(x, { machine: 'PENTAGON', from: marks[1].start, to: marks[1].end });
    expect(c.note).toBe(57);
    expect(c.rate).toBe(core.frameRate('PENTAGON'));
  });

  it('silence, or nothing chosen, is refused with its reason, and every reason has its sentence', () => {
    expect(A.copySound(rec(R.silence(0.5)), { machine: 'ZX128' })).toEqual({ ok: false, reason: 'silent' });
    expect(A.copySound(rec(R.pluck(220, 0.5)), { machine: 'ZX128', from: 0.4, to: 0.4 })).toEqual({ ok: false, reason: 'short' });
    load('src/ui/strings-sounds-en.js');
    expect(Object.keys(A.COPY_WORDS).sort()).toEqual(['cannot-read', 'error', 'nodevice', 'refused', 'short', 'silent']);
    for (const id of Object.values(A.COPY_WORDS)) expect(App.ui.hasString(id), id).toBe(true);
  });
});

describe('how close, with the parts weighed another way', () => {
  // The default weighting (loudness 0.4, pitch 0.4, colour 0.2) stays the
  // Copy a sound comparison. A tool fitting a sound may weigh the three
  // parts another way: the weights are shares, counted against their sum.
  const pure = rec(R.held(R.hzOf(60), 0.4, { harmonics: 1 }));
  const brightRec = rec(R.held(R.hzOf(60), 0.4, { harmonics: 8 }));
  const ha = A.heard(pure);
  const hb = A.heard(brightRec);

  it('with no weighting given it is the Copy a sound comparison', () => {
    expect(A.closenessHeard(ha, hb)).toBe(A.closeness(pure, brightRec));
    expect(A.closenessHeard(ha, hb, { loudness: 0.4, pitch: 0.4, colour: 0.2 })).toBe(A.closenessHeard(ha, hb));
    expect(A.closenessHeard(ha, hb, { loudness: 4, pitch: 4, colour: 2 })).toBe(A.closenessHeard(ha, hb));
  });

  it('gives each part on its own, at the shift the weighting scores best', () => {
    const p = A.closenessParts(ha, hb);
    expect(p.closeness).toBe(A.closenessHeard(ha, hb));
    for (const k of ['loudness', 'pitch', 'colour']) expect(Number.isInteger(p[k]) && p[k] >= 0 && p[k] <= 100, k).toBe(true);
    const only = { loudness: 1, pitch: 0, colour: 0 };
    expect(A.closenessHeard(ha, hb, only)).toBe(A.closenessParts(ha, hb, only).loudness);
    expect(A.closenessParts(ha, ha)).toEqual({ closeness: 100, loudness: 100, pitch: 100, colour: 100 });
  });

  it('weighing tone colour more scores a different tone colour lower', () => {
    const colourMore = A.closenessHeard(ha, hb, { loudness: 0.4, pitch: 0.2, colour: 0.4 });
    console.log('NOTE: a pure held note against itself with eight harmonics, by the default weighting and with colour weighed as loudness: ' + A.closenessHeard(ha, hb) + ', ' + colourMore + '%');
    expect(colourMore).toBeLessThan(A.closenessHeard(ha, hb));
  });

  it('refuses a weighting that is not three shares adding to more than nothing', () => {
    expect(() => A.closenessHeard(ha, hb, { loudness: -1, pitch: 1, colour: 1 })).toThrow();
    expect(() => A.closenessHeard(ha, hb, { loudness: 0, pitch: 0, colour: 0 })).toThrow();
    expect(() => A.closenessHeard(ha, hb, { loudness: 1, pitch: 1 })).toThrow();
  });
});

// A copy works in steps that hand the page back (MOD import runs one for
// each sample, paced): no step renders more than the engine's RENDER_BLOCK
// samples or reads more than PITCH_READS pitches, so none holds the page
// for long [M: the hiss table's 31 renders in one step took 66 ms in Node,
// and such steps 135 to 207 ms in Firefox, 4 December 2026].
describe('a copy in steps', () => {
  const fresh = () => (0, eval)(require('node:fs').readFileSync(require('node:path').join(__dirname, '../../../src/analysis/copy-sound.js'), 'utf8'));
  // Drives the steps, counting the samples rendered and the pitches read
  // between one hand-back and the next: -> { value, samples, reads } (the most in a step)
  // The analysis is run afresh first, its tables kept for each machine and
  // pitch (its levels, its hiss) empty, so they are made in the steps too.
  function drive(start) {
    fresh();
    const steps = start();
    const mixer = App.engine.FrameMixer.prototype;
    const render = mixer.render;
    const pitchAt = A.pitchAt;
    let samples = 0;
    let reads = 0;
    const most = { samples: 0, reads: 0 };
    mixer.render = function (l, r, count, offset) { samples += count; return render.call(this, l, r, count, offset); };
    A.pitchAt = function () { reads++; return pitchAt.apply(this, arguments); };
    try {
      let r = steps.next();
      for (;;) {
        most.samples = Math.max(most.samples, samples);
        most.reads = Math.max(most.reads, reads);
        samples = 0;
        reads = 0;
        if (r.done) return { value: r.value, samples: most.samples, reads: most.reads };
        r = steps.next();
      }
    } finally { mixer.render = render; A.pitchAt = pitchAt; }
  }
  const held = rec(R.chip(App, { volume: 'FFFFFFFFEEEEDDDDCCCCBBBBAAAA9999' }, 60, 50, 50, { machine: 'ZX128' }));

  it('a note: the same copy as straight through, and no step past a block of samples or the pitch reads', () => {
    const got = drive(() => A.copySoundSteps(held, { machine: 'ZX128' }));
    expect(got.value.closeness).toBe(A.copySound(held, { machine: 'ZX128' }).closeness);
    expect(got.value.kind).toBe(A.copySound(held, { machine: 'ZX128' }).kind);
    expect(got.samples > 0 && got.samples <= App.engine.RENDER_BLOCK).toBe(true);
    expect(got.reads > 0 && got.reads <= A.COPY.PITCH_READS).toBe(true);
  });
  it('a hit copied as a drum: the same', () => {
    const hit = rec(R.hit(0.4));
    const got = drive(() => A.copySoundSteps(hit, { machine: 'ZX128', part: 'drums' }));
    expect(got.value.drum).toEqual(A.copySound(hit, { machine: 'ZX128', part: 'drums' }).drum);
    expect(got.samples > 0 && got.samples <= App.engine.RENDER_BLOCK).toBe(true);
    expect(got.reads <= A.COPY.PITCH_READS).toBe(true);
  });
  it('a pitched hit copied as a drum, its glide fitted try by try: the same', () => {
    const kick = rec(R.chip(App, { volume: 'FEDCBA98765' }, 40, 11, 14, { machine: 'ZX128' }));
    const got = drive(() => A.copySoundSteps(kick, { machine: 'ZX128', part: 'drums' }));
    expect(got.value.drum).toEqual(A.copySound(kick, { machine: 'ZX128', part: 'drums' }).drum);
    expect(got.samples > 0 && got.samples <= App.engine.RENDER_BLOCK).toBe(true);
    expect(got.reads <= A.COPY.PITCH_READS).toBe(true);
  });
});
