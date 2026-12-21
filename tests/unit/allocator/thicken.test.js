// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-019, VCH-009, VCH-010. Thicken when there is room: a part whose
// sound is marked Thicken gets a second, slightly detuned layer wherever the
// song leaves a voice free, never at the cost of a note. The layer is the
// part's own sound, tone only (it never takes the one noise generator or the
// one buzz), on a channel nothing else plays at all, after every part and
// the Echo have their places; it starts with the part's note and stops when
// the channel is needed again, and it is kept only when it is heard for at
// least half the note (the Echo's rule 3.2).
'use strict';
const heldSong = (s) => require('../../helpers/song-held.js').held(global.App.core, s);
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/allocator/planner.js');
const { rng } = require('../../helpers/frames.js');

const { plan } = App.allocator;
const core = App.core;

const ENV = 0x10;
const toneOn = (r, c) => (r[7] & (1 << c)) === 0;
const noiseOn = (r, c) => (r[7] & (8 << c)) === 0;
const period = (r, c) => r[2 * c] | (r[2 * c + 1] << 8);
const level = (r, c) => r[8 + c];
const sounding = (r, c) => (r[8 + c] & ENV) !== 0 || (r[8 + c] > 0 && (toneOn(r, c) || noiseOn(r, c)));
const thickened = (r) => r.report.decisions.filter((d) => d.what === 'thickened');
const copy = (x) => JSON.parse(JSON.stringify(x));

// 60 frames: the Tune holds A4 at level 12 from 0 to 20, then C5 from 30 to
// 40; nothing else plays, so the Chords' and the Bass's channels are free.
function lone() {
  return {
    machine: 'ZX128',
    length: 60,
    parts: { tune: { sound: { volume: '|C', fade: 0 }, loudness: 15, notes: [{ note: 69, on: 0, off: 20 }, { note: 72, on: 30, off: 40 }] } },
    ways: {},
  };
}

describe('Thicken: the second layer (SND-019)', () => {
  it('a song with no part marked plays exactly as before; a part marked false is not marked', () => {
    const s = lone();
    const plain = plan(s);
    expect(thickened(plain)).toEqual([]);
    s.parts.tune.thicken = false;
    expect(JSON.stringify(plan(s).frames)).toBe(JSON.stringify(plain.frames));
  });

  it('the Tune marked: its note on its own channel, and a layer a little higher on the first free channel, one volume step quieter, tone only', () => {
    const s = lone();
    const plain = plan(s);
    s.parts.tune.thicken = true;
    const r = plan(s);
    for (let f = 0; f < 60; f++) {
      const x = r.frames[f];
      // The Tune's own channel is as it was.
      expect([period(x, 0), level(x, 0), toneOn(x, 0)]).toEqual([period(plain.frames[f], 0), level(plain.frames[f], 0), toneOn(plain.frames[f], 0)]);
      const held = f < 20 || (f >= 30 && f < 40);
      expect(sounding(x, 1), 'layer at ' + f).toBe(held);
      expect(sounding(x, 2)).toBe(false);
      if (!held) continue;
      expect(toneOn(x, 1)).toBe(true);
      expect(noiseOn(x, 1)).toBe(false);
      // One volume step quieter than the part (set by ear later).
      expect(level(x, 1)).toBe(level(x, 0) - 1);
      // Detuned up: a shorter period, by the default 6 cents, at least one period.
      const ratio = period(x, 0) / period(x, 1);
      expect(period(x, 1) < period(x, 0)).toBe(true);
      expect(Math.abs(1200 * Math.log2(ratio) - 6) < 1200 * Math.log2(period(x, 0) / (period(x, 0) - 0.5))).toBe(true);
      expect(r.lanes[f][1]).toBe('tune');
    }
    expect(thickened(r)).toEqual([
      { part: 'tune', what: 'thickened', note: 0, channel: 1, frames: [0, 19], cents: 6 },
      { part: 'tune', what: 'thickened', note: 1, channel: 1, frames: [30, 39], cents: 6 },
    ]);
    expect(r.report.thicken).toEqual({ tune: { notes: 2, thickened: 2, frames: 30 } });
  });

  it('the layer may be detuned by the sound\'s own cents (1 to 50); where the cents round to the same period it is one period higher', () => {
    const s = lone();
    s.parts.tune.thicken = { cents: 10 };
    const r = plan(s);
    const x = r.frames[5];
    const cents = 1200 * Math.log2(period(x, 0) / period(x, 1));
    expect(Math.abs(cents - 10) < 4).toBe(true);
    expect(thickened(r)[0].cents).toBe(10);
    // C8 on the 128K: 1,773,400 / (16 x 4186 Hz) = 26.5 -> period 26 [C];
    // 6 cents is 0.35% of it, 0.09 of a period, so the layer is 25.
    const high = lone();
    high.parts.tune.notes = [{ note: 108, on: 0, off: 20 }];
    high.parts.tune.thicken = true;
    const h = plan(high).frames[3];
    expect(period(h, 1)).toBe(period(h, 0) - 1);
    for (const bad of [{ cents: 0 }, { cents: 51 }, { cents: 2.5 }, 'yes', 1]) {
      const b = lone();
      b.parts.tune.thicken = bad;
      expect(() => plan(b)).toThrow(/thicken/);
    }
  });

  it('never at the cost of a note: with the Chords and the Bass holding, the Tune gets its layer only where one of them rests', () => {
    const loud = { volume: '|F', fade: 0 };
    const s = {
      machine: 'ZX128',
      length: 60,
      parts: {
        tune: { sound: loud, loudness: 12, thicken: true, notes: [{ note: 69, on: 0, off: 20 }, { note: 71, on: 20, off: 50 }] },
        chords: { sound: loud, loudness: 10, speed: 1, chords: [{ notes: [48, 52, 55], on: 0, off: 20 }] },
        bass: { sound: loud, loudness: 12, notes: [{ note: 45, on: 0, off: 30 }] },
      },
      ways: {},
    };
    const plain = plan(Object.assign(copy(s), { parts: Object.assign(copy(s.parts), { tune: Object.assign(copy(s.parts.tune), { thicken: false }) }) }));
    const r = plan(s);
    // The first note has no free channel: no layer, and it is listed.
    expect(thickened(r).map((d) => [d.note, d.channel, d.frames])).toEqual([[1, 1, [20, 49]]]);
    expect(r.report.decisions.filter((d) => d.what === 'not-thickened')).toEqual([{ part: 'tune', what: 'not-thickened', note: 0, why: 'no-room', heard: 0 }]);
    for (let f = 0; f < 60; f++) {
      for (let c = 0; c < 3; c++) {
        if (!sounding(plain.frames[f], c)) continue;
        for (const reg of [2 * c, 2 * c + 1, 8 + c]) expect(r.frames[f][reg], 'register ' + reg + ' at ' + f).toBe(plain.frames[f][reg]);
      }
    }
  });

  it('a layer heard for less than half its note is left out, and the Bass\'s next note takes its channel back at once', () => {
    const loud = { volume: '|F', fade: 0 };
    const s = {
      machine: 'ZX128',
      length: 60,
      parts: {
        tune: { sound: loud, loudness: 12, thicken: true, notes: [{ note: 69, on: 0, off: 30 }, { note: 71, on: 30, off: 60 }] },
        chords: { sound: loud, loudness: 10, speed: 1, chords: [{ notes: [48, 52, 55], on: 0, off: 60 }] },
        // The Bass rests from 0 to 10 (a third of the first note), then from 30 to 50 (two thirds of the second).
        bass: { sound: loud, loudness: 12, notes: [{ note: 45, on: 10, off: 30 }, { note: 47, on: 50, off: 60 }] },
      },
      ways: {},
    };
    const r = plan(s);
    expect(r.report.decisions.filter((d) => d.part === 'tune' && /thickened/.test(d.what))).toEqual([
      { part: 'tune', what: 'not-thickened', note: 0, why: 'too-short', heard: 10 },
      { part: 'tune', what: 'thickened', note: 1, channel: 2, frames: [30, 49], cents: 6 },
    ]);
    expect(r.lanes[50][2]).toBe('bass');
    expect(r.lanes[49][2]).toBe('tune');
  });

  it('the Bass and the Chords may be marked too; the Tune\'s layer goes first, then the Chords\', then the Bass\'s', () => {
    const loud = { volume: '|F', fade: 0 };
    const s = {
      machine: 'ZX128',
      length: 40,
      parts: {
        chords: { sound: loud, loudness: 10, speed: 2, thicken: true, chords: [{ notes: [60, 64, 67], on: 0, off: 20 }] },
        bass: { sound: loud, loudness: 12, thicken: true, notes: [{ note: 45, on: 0, off: 20 }, { note: 45, on: 20, off: 40 }] },
      },
      ways: {},
    };
    const r = plan(s);
    // The Chords take the Tune's free channel; the Bass then has none until the chord ends.
    expect(thickened(r).map((d) => [d.part, d.note, d.channel, d.frames])).toEqual([['chords', 0, 0, [0, 19]], ['bass', 1, 0, [20, 39]]]);
    // The chord's layer follows its pattern, note by note.
    for (let f = 0; f < 20; f++) expect(Math.abs(1200 * Math.log2(period(r.frames[f], 1) / period(r.frames[f], 0)) - 6) < 20).toBe(true);
    expect(r.report.thicken).toEqual({ chords: { notes: 1, thickened: 1, frames: 20 }, bass: { notes: 2, thickened: 1, frames: 20 } });
  });

  it('a part at the quietest level, 1, gets no layer: one step quieter is silence', () => {
    const s = lone();
    s.parts.tune.loudness = 1;
    s.parts.tune.thicken = true;
    const r = plan(s);
    for (let f = 0; f < 60; f++) expect(sounding(r.frames[f], 1) || sounding(r.frames[f], 2), 'at ' + f).toBe(false);
    expect(thickened(r)).toEqual([]);
  });

  it('a buzz sound\'s layer is its Lite version\'s tone: the buzz stays the part\'s own', () => {
    const s = lone();
    s.parts.tune.sound = { volume: 'F', buzz: { shape: 8, tone: true }, lite: { volume: '|D' } };
    s.parts.tune.thicken = true;
    const r = plan(s);
    const x = r.frames[4];
    expect(level(x, 0) & ENV).toBe(ENV);
    expect(level(x, 1)).toBe(12);
    expect(toneOn(x, 1)).toBe(true);
    expect(period(x, 1) < period(x, 0)).toBe(true);
  });
});

describe('Thicken on random songs: the layer only ever adds', () => {
  for (let seed = 1; seed <= 30; seed++) {
    it('seed ' + seed, () => {
      const s = randomSong(rng(seed));
      const plain = plan(s);
      const marked = copy(s);
      for (const p of ['tune', 'chords', 'bass']) if ((seed >> ['tune', 'chords', 'bass'].indexOf(p)) & 1 || seed % 7 === 0) marked.parts[p].thicken = true;
      const r = plan(marked);
      let layered = 0;
      for (let f = 0; f < s.length; f++) {
        const a = plain.frames[f];
        const b = r.frames[f];
        // The noise and the buzz are as they were.
        for (const reg of [6, 11, 12, 13]) expect(b[reg], 'register ' + reg + ' at ' + f).toBe(a[reg]);
        for (let c = 0; c < 3; c++) {
          expect(noiseOn(b, c)).toBe(noiseOn(a, c));
          if (sounding(a, c)) {
            // A channel that sounds without Thicken sounds the same with it
            // (its period only matters while its tone is on).
            expect(toneOn(b, c)).toBe(toneOn(a, c));
            expect(b[8 + c], 'level ' + c + ' at ' + f).toBe(a[8 + c]);
            if (toneOn(a, c)) expect(period(b, c), 'period ' + c + ' at ' + f).toBe(period(a, c));
            expect(b[8 + c] & ENV).toBe(a[8 + c] & ENV);
          } else if (sounding(b, c)) {
            layered++;
            expect(toneOn(b, c)).toBe(true);
            expect(b[8 + c] & ENV).toBe(0);
          }
        }
      }
      // Every layer is listed and was heard for at least half its note.
      const listed = thickened(r).reduce((n, d) => n + d.frames[1] - d.frames[0] + 1, 0);
      expect(listed >= layered).toBe(true);
      expect(JSON.stringify(r.report.echo)).toBe(JSON.stringify(plain.report.echo));
    });
  }
});

describe('the song carries the mark to the planner', () => {
  it('a part sound marked Thicken plays its part thickened', () => {
    load('src/presets/part-sounds.js');
    const song = core.createSong({ rows: 16 });
    song.patterns[0].parts = { tune: [{ row: 0, length: 8, note: 69 }], bass: [{ row: 0, length: 4, note: 45 }] };
    const own = core.partSoundOf(song, 'tune');
    song.partSounds = { tune: { id: own.id, name: own.name, sound: own.sound, thicken: true } };
    const input = core.blockPlan(song, 0, song.speed);
    expect(input.parts.tune.thicken).toBe(true);
    expect(input.parts.bass.thicken).toBe(undefined);
    expect(thickened(plan(input)).length).toBe(1);
    delete song.partSounds.tune.thicken;
    expect(core.blockPlan(song, 0, song.speed).parts.tune.thicken).toBe(undefined);
  });

  it('a sound may give its own cents (the design gives Neon pad +6, Chorus pad +10); the planner plays them', () => {
    load('src/presets/sound-library.js');
    const lib = App.presets.library;
    const find = (id) => lib.sounds[id];
    expect(find('neonPad').sound.thicken).toEqual({ cents: 6 });
    expect(find('chorusPad').sound.thicken).toEqual({ cents: 10 });
    expect(core.soundErrors({ volume: 'F', thicken: { cents: 10 } })).toEqual([]);
    for (const bad of [{ cents: 0 }, { cents: 51 }, true, { cents: '6' }]) expect(core.soundErrors({ volume: 'F', thicken: bad }).length).toBe(1);
    const song = core.createSong({ rows: 16 });
    song.patterns[0].parts = { chords: [{ row: 0, length: 8, note: 60 }, { row: 0, length: 8, note: 64 }] };
    const pad = find('chorusPad');
    song.partSounds = { chords: { id: pad.id, name: pad.name, sound: pad.sound } };
    // The sound's cents are only a figure: the part plays thickened only when marked.
    expect(core.blockPlan(song, 0, song.speed).parts.chords.thicken).toBe(undefined);
    song.partSounds.chords.thicken = true;
    expect(core.blockPlan(song, 0, song.speed).parts.chords.thicken).toEqual({ cents: 10 });
    expect(core.validateSong(heldSong(song)).ok).toBe(true);
  });
});

// A random song of the four parts and an Echo, like the planner's own test's.
function randomSong(r0) {
  const int = (a, b) => a + Math.floor(r0() * (b - a + 1));
  const length = int(200, 400);
  const sound = () => {
    const n = int(1, 8);
    let v = '';
    for (let i = 0; i < n; i++) v += 'FEDCBA9876543210'[int(0, 15)];
    if (r0() < 0.6) v = v.slice(0, -1) + '|' + v.slice(-1);
    const s = { volume: v, fade: int(0, 3) };
    if (r0() < 0.5) s.noise = { period: int(1, 31), frames: [0] };
    if (r0() < 0.3) s.vibrato = { cents: int(4, 12), hz: int(3, 6), from: int(4, 14) };
    return s;
  };
  const line = (low, high) => {
    const out = [];
    let f = int(0, 6);
    while (f < length) {
      const len = int(2, 30);
      if (r0() < 0.7) out.push({ note: int(low, high), on: f, off: Math.min(length, f + len) });
      f += len + (r0() < 0.4 ? int(1, 16) : 0);
    }
    return out;
  };
  const hexLevels = (t) => t.split('').map((c) => parseInt(c, 16));
  const kit = {
    kick: { role: 'kick', frames: hexLevels('FFDB852').map((lv, age) => ({ level: lv, hz: 180 - age * 20, noise: age === 0 ? 12 : null })) },
    hat: { role: 'hat', frames: hexLevels('C61').map((lv) => ({ level: lv, hz: null, noise: 1 })) },
  };
  const tune = line(60, 84);
  const delay = int(6, 24);
  const chords = [];
  for (let f = 0; f < length; f += int(12, 48)) if (r0() < 0.6) { const root = int(48, 60); chords.push({ notes: [root, root + int(3, 4), root + 7], on: f, off: Math.min(length, f + int(6, 40)) }); }
  const hits = [];
  for (let f = 0; f < length; f += int(4, 24)) if (r0() < 0.7) hits.push({ drum: ['kick', 'hat'][int(0, 1)], on: f });
  return {
    machine: r0() < 0.5 ? 'ZX128' : 'PENTAGON',
    length,
    parts: {
      tune: { sound: sound(), loudness: int(8, 15), notes: tune },
      chords: { sound: sound(), loudness: int(6, 13), speed: int(1, 3), chords },
      bass: { sound: sound(), loudness: int(8, 15), notes: line(33, 52) },
      drums: { kit, hits },
      echo: { sound: sound(), loudness: int(8, 11), notes: tune.map((n) => ({ note: n.note, on: n.on + delay, off: Math.min(length, n.off + delay) })).filter((n) => n.on < length) },
    },
    ways: {},
  };
}
