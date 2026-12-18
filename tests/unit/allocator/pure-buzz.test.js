// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-026, VCH-007, ENG-010. A sound that is buzz alone (the envelope
// with no tone of its own), played at every key: where its buzz cannot be
// tuned within core.BUZZ_TUNING_CENTS the planner plays the sound's
// tone-only Lite version instead. A melodic sound must still be heard there,
// so its Lite version sounds wherever the buzz plays, made so by the sound
// import (a song's sample as a sound) and kept so by the planner. A drum has
// no tone-only fallback: it keeps its buzz at any tuning, and the import
// makes it exactly as before.
//
// The sounds: the library's own (src/presets/sound-library.js), and the
// scene shortlist's buzz sounds and drums as the import read them
// (tests/fixtures/scene-buzz/sounds.json: each sample, its ornament, its
// buzz, the note it is played at most, and the sound the import made of it
// before this rule).
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const fs = require('node:fs');
const path = require('node:path');

const App = load('src/ui/my-sounds-model.js');
const core = App.core;
const model = App.ui.mySoundsModel;
const lib = App.presets.library;

const SCENE = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'fixtures', 'scene-buzz', 'sounds.json'), 'utf8'));
const DRUM = { kick: true, snare: true, hat: true, tom: true };
const MACHINE = 'ZX128';
const CLOCK = core.CLOCKS[MACHINE];
// Every key a song can hold: the song model's note range [P: src/core/song.js NOTE_MIN, NOTE_MAX].
const KEYS = [];
for (let n = core.NOTE_MIN; n <= core.NOTE_MAX; n++) KEYS.push(n);
// A note held 20 frames, heard 25 [A: long enough to pass a sound's attack
// and reach its held part; the buzz is on from frame 5 or sooner in every
// sound here].
const HELD = 20;
const LENGTH = 25;
// "Silence": a peak at or below -100 dBFS [M: the scene shortlist's key check:
// silence read -264 dBFS or lower and the quietest real note
// -70 dBFS, Node, 3 December 2026].
const SILENT = Math.pow(10, -100 / 20);

const holdFrames = (sound, note) => App.allocator.plan({ machine: MACHINE, length: LENGTH,
  parts: { tune: { sound: sound, loudness: 15, notes: [{ note: note, on: 0, off: HELD }] } } }).frames;
function peakOf(frames) {
  const out = App.engine.renderOffline(frames.map((f) => Array.prototype.slice.call(f)),
    { rate: 50.02, sampleRate: 44100, clock: CLOCK, chipType: 'AY', stereo: 'MONO', machine: MACHINE });
  let peak = 0;
  for (let i = 0; i < out.left.length; i++) peak = Math.max(peak, Math.abs(out.left[i]));
  return peak;
}
// The keys at which a sound is silent.
const silentKeys = (sound) => KEYS.filter((n) => !(peakOf(holdFrames(sound, n)) > SILENT));
// Whether the planner would judge this note's buzz out of tune.
const outOfTune = (sound, note) => Math.abs(core.buzzCentsOut(core.noteToFrequency(note), CLOCK, sound.buzz.shape, sound.buzz.ratio || 1)) > core.BUZZ_TUNING_CENTS;
// The frames of channel A whose level follows the envelope.
const buzzFrames = (frames) => frames.filter((f) => (f[8] & 0x10) !== 0).length;

const imported = (x) => model.fromSample(x.sample, x.ornament, x.envelope, x.note, x.kind);
const sceneBuzz = SCENE.filter((x) => x.sound.buzz);
const sceneMelodic = sceneBuzz.filter((x) => !DRUM[x.kind]);
const sceneDrums = SCENE.filter((x) => DRUM[x.kind]);
// The library's pure-buzz sounds (a buzz with no tone of its own), each way
// of a sound with ranges on its own, at every key.
const libraryPure = [];
Object.keys(lib.sounds).forEach((id) => {
  const e = lib.sounds[id];
  if (!e.sound) return;
  [e.sound].concat((e.sound.ranges || []).map((r) => r.sound)).forEach((s, i) => {
    if (s.buzz && !s.buzz.tone) libraryPure.push({ id: id + (i ? ' way ' + i : ''), sound: s });
  });
});

describe('the fixture', () => {
  it('holds the shortlist\'s buzz sounds and drums as the import made them', () => {
    expect(sceneMelodic.length > 20).toBe(true);
    expect(sceneDrums.filter((x) => x.sound.buzz).length > 0).toBe(true);
    // The three the shortlist page found silent at some keys.
    ['i0085', 'i1730', 'i0262'].forEach((id) => expect(SCENE.some((x) => x.id === id), id).toBe(true));
  });
  it('is read by the import as before when no category is given', () => {
    SCENE.forEach((x) => expect(JSON.stringify(model.fromSample(x.sample, x.ornament, x.envelope, x.note)), x.id).toBe(JSON.stringify(x.sound)));
  });
});

describe('a drum keeps its buzz at any tuning', () => {
  it('the import makes every drum of the shortlist byte for byte as before', () => {
    sceneDrums.forEach((x) => expect(JSON.stringify(imported(x)), x.id).toBe(JSON.stringify(x.sound)));
  });
  it('every buzz drum sounds at every key, and plays its buzz where the buzz is out of tune', () => {
    sceneDrums.filter((x) => x.sound.buzz).forEach((x) => {
      const s = imported(x);
      expect(core.liteCoversBuzz(s), x.id).toBe(false);
      expect(silentKeys(s), x.id).toEqual([]);
      const off = KEYS.filter((n) => outOfTune(s, n));
      expect(off.length > 0, x.id).toBe(true);
      off.forEach((n) => expect(buzzFrames(holdFrames(s, n)) > 0, x.id + ' at ' + n).toBe(true));
    });
  });
});

describe('a melodic pure-buzz sound has a tone-only version that sounds', () => {
  it('the import gives every non-drum buzz sound of the shortlist a Lite version heard wherever its buzz plays', () => {
    sceneMelodic.forEach((x) => {
      const s = imported(x);
      expect(core.soundErrors(s), x.id).toEqual([]);
      expect(core.liteCoversBuzz(s), x.id).toBe(true);
      // Only the Lite version changes.
      const was = Object.assign({}, x.sound, { lite: null });
      expect(JSON.stringify(Object.assign({}, s, { lite: null })), x.id).toBe(JSON.stringify(was));
    });
  });
  it('every key of every non-drum buzz sound of the shortlist sounds', () => {
    sceneMelodic.forEach((x) => expect(silentKeys(imported(x)), x.id).toEqual([]));
  });
  it('plays the tone-only version where the buzz is out of tune', () => {
    sceneMelodic.forEach((x) => {
      const s = imported(x);
      const n = KEYS.find((k) => outOfTune(s, k));
      const frames = holdFrames(s, n);
      expect(buzzFrames(frames), x.id + ' at ' + n).toBe(0);
      expect(peakOf(frames) > SILENT, x.id + ' at ' + n).toBe(true);
    });
  });
  it('every library buzz sound\'s Lite version is heard wherever its buzz plays (a drum keeps its buzz instead)', () => {
    Object.keys(lib.sounds).forEach((id) => {
      const s = lib.sounds[id].sound;
      if (!s || DRUM[lib.sounds[id].family]) return;
      [s].concat((s.ranges || []).map((r) => r.sound)).forEach((w) => { if (w.buzz) expect(core.liteCoversBuzz(w), id).toBe(true); });
    });
  });
  it('every library buzz drum sounds at every key', () => {
    const drums = Object.keys(lib.sounds).filter((id) => DRUM[lib.sounds[id].family] && lib.sounds[id].sound.buzz);
    expect(drums.length > 0).toBe(true);
    drums.forEach((id) => expect(silentKeys(lib.sounds[id].sound), id).toEqual([]));
  });
  it('every key of every pure-buzz sound of the library sounds', () => {
    expect(libraryPure.length > 10).toBe(true);
    libraryPure.forEach((x) => expect(silentKeys(x.sound), x.id).toEqual([]));
  });
});

describe('the sounds of a song', () => {
  const line = (o) => Object.assign({ tone: false, noise: false, env: true, volume: 0, pitch: 0, noiseOffset: 0, volumeSlide: 0 }, o);
  function songOf(sample, notes) {
    const song = core.createSong({ rows: 64 });
    song.samples = [sample];
    song.ornaments = [{ name: '', loop: 0, steps: [0] }];
    notes.forEach((n, i) => {
      const cell = { note: n, sample: 0 };
      if (i === 0) cell.envelope = { shape: 14, period: 0 };
      song.patterns[0].channels['1A'][i * 4] = cell;
    });
    return song;
  }
  it('give a held buzz bass with no level of its own a Lite version that sounds', () => {
    const found = model.soundsOfSong(songOf({ name: '', loop: 0, frames: [line()] }, [36, 38, 36, 41]));
    expect(found.length).toBe(1);
    expect(model.DRUMS[found[0].category]).toBe(undefined);
    expect(core.liteCoversBuzz(found[0].sound)).toBe(true);
    expect(silentKeys(found[0].sound)).toEqual([]);
  });
  it('leave a sound told as a drum as the import made it before', () => {
    const sample = { name: '', loop: 0, frames: [line()] };
    expect(JSON.stringify(model.fromSample(sample, null, { shape: 14, period: 0 }, 36, 'kick')))
      .toBe(JSON.stringify(model.fromSample(sample, null, { shape: 14, period: 0 }, 36)));
  });
});

describe('the planner and a Lite version that is silent where the buzz plays', () => {
  const s = { volume: '0|0', buzz: { shape: 8 }, lite: { volume: '0|0' } };
  const off = KEYS.filter((n) => outOfTune(s, n));
  it('keeps the buzz, out of tune, rather than fall silent', () => {
    expect(core.liteCoversBuzz(s)).toBe(false);
    off.forEach((n) => expect(buzzFrames(holdFrames(s, n)) > 0, 'at ' + n).toBe(true));
  });
  it('does not list such a note as playing its Lite version', () => {
    const r = App.allocator.plan({ machine: MACHINE, length: LENGTH,
      parts: { tune: { sound: s, loudness: 15, notes: [{ note: off[0], on: 0, off: HELD }] } } }).report;
    expect(r.decisions.filter((d) => d.what === 'out-of-tune')).toEqual([]);
  });
  it('a Lite version heard on every buzz frame is still played where the buzz is out of tune', () => {
    const t = { volume: '0|0', buzz: { shape: 8 }, lite: { volume: 'C|C' } };
    expect(core.liteCoversBuzz(t)).toBe(true);
    expect(buzzFrames(holdFrames(t, off[0]))).toBe(0);
    const r = App.allocator.plan({ machine: MACHINE, length: LENGTH,
      parts: { tune: { sound: t, loudness: 15, notes: [{ note: off[0], on: 0, off: HELD }] } } }).report;
    expect(r.decisions.filter((d) => d.what === 'out-of-tune').length).toBe(1);
  });
});
