// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-028. The scene's features in our own sounds and songs, job 1:
// channel volume and the tone slide in period steps, as fields of the song
// model and of a sound (scene-features spec sections 2 and 3, the rows
// "Channel volume" and "Tone slide (period steps)", and the steps-or-cents
// choice for a sound's slide).
//   - Channel volume is a note's `loudness` (1 to 15 written to PT3; 0 is
//     silent), with a part's own default in `song.partLoudness`.
//   - The tone slide is `toneSlide: { delay, step }` on a part's note or on
//     a sound (its Lite version and each range may hold their own): every
//     `delay` frames `step` whole periods are added to the tone period.
//     Its ranges are the Pro grid's slide effect's (core.EFFECT_RANGES).
//   - A sound holds the slide in cents (`slide`) or in steps (`toneSlide`),
//     not both.
// The song keeps them, a project file round-trips them (layout 8), and
// the block's plan hands them to the planner.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/allocator/fixes.js');
const core = App.core;

function songWith(parts, o) {
  const opts = o || {};
  const s = core.createSong({ rows: opts.rows || 16 });
  s.speed = opts.speed || 6;
  s.patterns[0].parts = parts;
  return s;
}
const valid = (s) => core.validateSong(s).ok;
const tune = (extra) => songWith({ tune: [Object.assign({ row: 0, length: 4, note: 60 }, extra)] });

describe('the fields', () => {
  it('a note\'s tone slide has the ranges of the slide effect: delay 1 to 255 frames, step -32768 to 32767 periods', () => {
    expect(core.EFFECT_RANGES.slide.step).toEqual([-32768, 32767]);
    [{ delay: 1, step: 3 }, { delay: 255, step: -32768 }, { delay: 2, step: 32767 }, { delay: 4, step: 0 }]
      .forEach((t) => expect(valid(tune({ toneSlide: t })), JSON.stringify(t)).toBe(true));
    [{ delay: 0, step: 3 }, { delay: 256, step: 3 }, { delay: 2, step: 32768 }, { delay: 2, step: -32769 }, { delay: 2 }, { step: 1 },
      { delay: 1.5, step: 1 }, { delay: 2, step: 1, cents: 5 }, null, 3, 'up']
      .forEach((t) => expect(valid(tune({ toneSlide: t })), JSON.stringify(t)).toBe(false));
  });

  it('a note\'s channel volume is its loudness, 0 to 15 as before', () => {
    expect(valid(tune({ loudness: 8 }))).toBe(true);
    expect(valid(tune({ loudness: 16 }))).toBe(false);
  });

  it('a part\'s own channel volume (the default for its notes) is 1 to 15, for the Tune, the Chords and the Bass', () => {
    const s = tune({});
    s.partLoudness = { tune: 8, chords: 15, bass: 1 };
    expect(valid(s)).toBe(true);
    [{ tune: 0 }, { tune: 16 }, { tune: 7.5 }, { drums: 8 }, { echo: 8 }, { ch0: 8 }, 8, null].forEach((v) => {
      s.partLoudness = v;
      expect(valid(s), JSON.stringify(v)).toBe(false);
    });
  });

  it('a sound may slide in steps (toneSlide) or in cents (slide), not both; its Lite version and its ranges may slide in steps too', () => {
    expect(core.soundErrors({ volume: 'F', toneSlide: { delay: 2, step: -3 } })).toEqual([]);
    expect(core.soundErrors({ volume: 'F', slide: { cents: -30, frames: 2 } })).toEqual([]);
    expect(core.soundErrors({ volume: 'F', slide: { cents: -30, frames: 2 }, toneSlide: { delay: 2, step: -3 } }).length).toBe(1);
    expect(core.soundErrors({ volume: 'F', toneSlide: { delay: 0, step: -3 } }).length).toBe(1);
    expect(core.soundErrors({ volume: 'F', buzz: { shape: 8 }, lite: { volume: 'F', toneSlide: { delay: 1, step: 2 } } })).toEqual([]);
    expect(core.soundErrors({ volume: 'F', ranges: [{ from: 60, sound: { volume: 'F', toneSlide: { delay: 1, step: 2 } } }] })).toEqual([]);
    const s = tune({});
    s.partSounds = { tune: { id: 'mine', name: 'Mine', sound: { volume: 'FDB|9', toneSlide: { delay: 3, step: 2 } } } };
    expect(valid(s)).toBe(true);
    s.partSounds.tune.sound.slide = { cents: 10, frames: 2 };
    expect(valid(s)).toBe(false);
  });
});

describe('a project file keeps them', () => {
  it('round trip exactly, in layout 8; a song without them keeps its earlier layout', () => {
    // 8 until the Echo settings and a block's own planner switches made 9 (10 December 2026).
    // 10 since the counter line (10 December 2026); it was 9.
    // 11 since the ways a song sound holds (one-shot-buzz spec 8.2, 13 December 2026); it was 10.
    // 13 since a part note holds cells (UIX-026, 16 December 2026); it was 12.
    // 14 since a tracker cell may name a song sound (18 December 2026); it was 13.
    expect(core.PROJECT_VERSION).toBe(22);
    const plain = tune({ loudness: 8 });
    expect(JSON.parse(core.writeProject(plain).text).version).toBe(core.PROJECT_VERSION);
    const s = tune({ toneSlide: { delay: 2, step: -5 }, loudness: 9 });
    s.partLoudness = { bass: 6 };
    s.partSounds = { tune: { id: 'mine', name: 'Mine', sound: { volume: 'FDB|9', toneSlide: { delay: 3, step: 2 } } } };
    expect(JSON.parse(core.writeProject(s).text).version).toBe(core.PROJECT_VERSION);
    const written = core.writeProject(s);
    expect(JSON.parse(written.text).version).toBe(core.PROJECT_VERSION);
    const again = core.readProject(written.text);
    expect(again.ok).toBe(true);
    expect(again.song.patterns[0].parts.tune).toEqual(s.patterns[0].parts.tune);
    expect(again.song.partLoudness).toEqual({ bass: 6 });
    expect(core.partSoundsOf(again.song).tune.sound.toneSlide).toEqual({ delay: 3, step: 2 });
    expect(core.writeProject(again.song).text).toBe(written.text);
    // Each one alone makes it layout 8.
    const a = tune({ toneSlide: { delay: 1, step: 1 } });
    const b = tune({});
    b.partLoudness = { tune: 4 };
    const c = tune({});
    c.partSounds = { tune: { id: 'mine', name: 'Mine', sound: { volume: 'F', buzz: { shape: 8 }, lite: { volume: 'F', toneSlide: { delay: 1, step: 2 } } } } };
    [a, b, c].forEach((x) => expect(JSON.parse(core.writeProject(x).text).version).toBe(core.PROJECT_VERSION));
  });
});

describe('the block\'s plan hands them to the planner', () => {
  it('a note\'s tone slide and loudness go with it; the part\'s own channel volume is the part\'s loudness', () => {
    const s = songWith({
      tune: [{ row: 0, length: 4, note: 60, toneSlide: { delay: 2, step: 3 } }, { row: 4, length: 4, note: 62, loudness: 9 }],
      bass: [{ row: 0, length: 8, note: 36 }]
    });
    s.partLoudness = { tune: 11, bass: 7 };
    const input = core.blockPlan(s, 0, 6);
    expect(input.parts.tune.loudness).toBe(11);
    expect(input.parts.bass.loudness).toBe(7);
    expect(input.parts.tune.notes[0].toneSlide).toEqual({ delay: 2, step: 3 });
    expect(input.parts.tune.notes[0].loudness).toBe(undefined);
    expect(input.parts.tune.notes[1].loudness).toBe(9);
    expect(input.parts.tune.notes[1].toneSlide).toBe(undefined);
    // Without partLoudness, no part loudness: 15, as before.
    delete s.partLoudness;
    expect(core.blockPlan(s, 0, 6).parts.tune.loudness).toBe(undefined);
  });

  it('a chord plays the tone slide of its first note that has one; the chord\'s loudness counts the part\'s own', () => {
    const s = songWith({ chords: [{ row: 0, length: 4, note: 60 }, { row: 0, length: 4, note: 64, toneSlide: { delay: 1, step: -2 } }, { row: 4, length: 4, note: 62, loudness: 12 }] });
    s.partLoudness = { chords: 5 };
    const input = core.blockPlan(s, 0, 6);
    expect(input.parts.chords.loudness).toBe(5);
    expect(input.parts.chords.chords[0].toneSlide).toEqual({ delay: 1, step: -2 });
    expect(input.parts.chords.chords[0].loudness).toBe(undefined);
    expect(input.parts.chords.chords[1].loudness).toBe(12);
  });

  it('an Echo note is half its note\'s channel volume, the part\'s own counted, and carries its tone slide', () => {
    const s = songWith({ tune: [{ row: 0, length: 4, note: 60, moves: { echo: true }, toneSlide: { delay: 2, step: 1 } }] }, { rows: 16 });
    s.partLoudness = { tune: 10 };
    const echo = core.blockPlan(s, 0, 6).parts.echo.notes[0];
    expect(echo.loudness).toBe(5);
    expect(echo.toneSlide).toEqual({ delay: 2, step: 1 });
    delete s.partLoudness;
    expect(core.blockPlan(s, 0, 6).parts.echo.notes[0].loudness).toBe(8);
  });
});
