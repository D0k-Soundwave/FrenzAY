// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-028. The scene's features in our own sounds and songs, job 3,
// as fields of the song model and of a sound (scene-features spec section
// 2, the rows "Base noise", "Buzz slide", "On/off", "Accumulating noise or
// buzz offset", "Buzz (envelope) offset in a sound" and "Ornament and
// sample position"):
//   - On a part's note: `baseNoise` 0 to 31; `buzzSlide` { delay 1 to 255,
//     step -32768 to 32767, not 0 }; `onOff` { on, off } 1 to 255 frames
//     each; `soundFrom` and `patternFrom` 1 to 255. One effect a note (the
//     tone slide, the portamento, the buzz slide, on/off and the two
//     starts); base noise is a command and goes with any of them.
//   - On a sound: `noiseBuzzOffsets`, { by -16 to 15, accumulates } for
//     each frame of its volume line.
// The song keeps them, a project file round-trips them (layout 8), the
// block's plan hands them to the planner (a chord the first of its notes'
// that has one; an Echo copy none), and the clash report names the noise
// or buzz offset where a Lite version plays without it.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/allocator/fixes.js');
const core = App.core;

function songWith(parts) {
  const s = core.createSong({ rows: 16 });
  s.speed = 6;
  s.patterns[0].parts = parts;
  return s;
}
const valid = (s) => core.validateSong(s).ok;
const tune = (extra) => songWith({ tune: [{ row: 0, length: 4, note: 60 }, Object.assign({ row: 4, length: 4, note: 64 }, extra)] });

describe('job 3\'s fields on a note', () => {
  it('in range they are kept; out of range refused', () => {
    [{ baseNoise: 0 }, { baseNoise: 31 }, { buzzSlide: { delay: 1, step: -32768 } }, { buzzSlide: { delay: 255, step: 32767 } }, { onOff: { on: 1, off: 255 } },
      { soundFrom: 1 }, { soundFrom: 255 }, { patternFrom: 7 }]
      .forEach((x) => expect(valid(tune(x)), JSON.stringify(x)).toBe(true));
    [{ baseNoise: 32 }, { baseNoise: -1 }, { buzzSlide: { delay: 0, step: 1 } }, { buzzSlide: { delay: 1, step: 0 } }, { buzzSlide: { delay: 1, step: 1, x: 1 } },
      { onOff: { on: 0, off: 1 } }, { onOff: { on: 1, off: 256 } }, { onOff: 3 }, { soundFrom: 0 }, { soundFrom: 1.5 }, { patternFrom: 256 }]
      .forEach((x) => expect(valid(tune(x)), JSON.stringify(x)).toBe(false));
  });

  it('one effect a note; base noise goes with any', () => {
    expect(valid(tune({ onOff: { on: 2, off: 2 }, toneSlide: { delay: 1, step: 1 } }))).toBe(false);
    expect(valid(tune({ buzzSlide: { delay: 1, step: 1 }, soundFrom: 2 }))).toBe(false);
    expect(valid(tune({ patternFrom: 2, portamento: { delay: 1, step: 1 } }))).toBe(false);
    expect(valid(tune({ baseNoise: 3, onOff: { on: 2, off: 2 } }))).toBe(true);
    // The tone slide and the portamento together: refused once, as before.
    const errors = core.validateSong(tune({ portamento: { delay: 1, step: 4 }, toneSlide: { delay: 1, step: 4 } })).errors;
    expect(errors.filter((e) => /one effect a note/.test(e)).length).toBe(1);
  });

  it('a project file keeps them exactly, in layout 8', () => {
    const s = songWith({
      tune: [{ row: 0, length: 4, note: 60, baseNoise: 4 }, { row: 4, length: 4, note: 64, onOff: { on: 2, off: 3 } }],
      chords: [{ row: 0, length: 8, note: 60, soundFrom: 2 }, { row: 0, length: 8, note: 64, patternFrom: 1 }],
      bass: [{ row: 0, length: 8, note: 36, buzzSlide: { delay: 2, step: -5 } }]
    });
    expect(valid(s)).toBe(true);
    expect(JSON.parse(core.writeProject(s).text).version).toBe(core.PROJECT_VERSION);
    const written = core.writeProject(s);
    const again = core.readProject(written.text);
    expect(again.ok).toBe(true);
    expect(again.song.patterns[0].parts).toEqual(s.patterns[0].parts);
    expect(core.writeProject(again.song).text).toBe(written.text);
  });

  it('the block\'s plan hands them on: a chord the first of its notes\' that has one; an Echo copy none', () => {
    const s = songWith({
      tune: [{ row: 0, length: 4, note: 60, baseNoise: 4, moves: { echo: true } }, { row: 4, length: 4, note: 64, onOff: { on: 2, off: 3 } }],
      chords: [{ row: 0, length: 8, note: 60, soundFrom: 2 }, { row: 0, length: 8, note: 64, soundFrom: 3, baseNoise: 9 }],
      bass: [{ row: 0, length: 8, note: 36, buzzSlide: { delay: 2, step: -5 } }]
    });
    const input = core.blockPlan(s, 0, 6);
    expect(input.parts.tune.notes[0].baseNoise).toBe(4);
    expect(input.parts.tune.notes[1].onOff).toEqual({ on: 2, off: 3 });
    expect(input.parts.chords.chords[0].soundFrom).toBe(2);
    expect(input.parts.chords.chords[0].baseNoise).toBe(9);
    expect(input.parts.bass.notes[0].buzzSlide).toEqual({ delay: 2, step: -5 });
    expect(Object.keys(input.parts.echo.notes[0]).sort()).toEqual(['loudness', 'note', 'off', 'on']);
    expect(() => App.allocator.plan(input)).not.toThrow();
  });
});

describe('the noise or buzz offset in a sound', () => {
  const withSound = (sound) => {
    const s = tune({});
    s.partSounds = { tune: { id: 'mine', name: 'Mine', sound } };
    return s;
  };
  it('one { by -16 to 15, accumulates } for each frame of the volume, kept in layout 8', () => {
    const good = withSound({ volume: 'F|E', noise: { period: 3, all: true }, noiseBuzzOffsets: [{ by: -16 }, { by: 15, accumulates: true }] });
    expect(valid(good)).toBe(true);
    expect(JSON.parse(core.writeProject(good).text).version).toBe(core.PROJECT_VERSION);
    const again = core.readProject(core.writeProject(good).text);
    expect(core.partSoundsOf(again.song).tune.sound.noiseBuzzOffsets).toEqual([{ by: -16 }, { by: 15, accumulates: true }]);
    [[{ by: 16 }, { by: 0 }], [{ by: 0 }], [{ by: 0 }, { by: 0, accumulates: 1 }], [{ by: 0 }, { by: 0, x: 1 }], [{ by: 0 }, null]]
      .forEach((o) => expect(valid(withSound({ volume: 'F|E', noiseBuzzOffsets: o })), JSON.stringify(o)).toBe(false));
  });

  it('a Tune losing the buzz to the Bass plays its Lite version: the report names the offsets lost', () => {
    const buzz = (extra) => Object.assign({ volume: 'FE|D', buzz: { shape: 10, tone: true }, lite: { volume: 'FE|D' } }, extra);
    const r = App.allocator.plan({ machine: 'ZX128', length: 16, anyTuning: true, parts: {
      tune: { sound: buzz({ noiseBuzzOffsets: [{ by: 1 }, { by: -1, accumulates: true }, { by: 0 }] }), notes: [{ note: 60, on: 0, off: 16 }] },
      bass: { sound: buzz({}), notes: [{ note: 36, on: 0, off: 16 }] } } });
    const lite = r.report.decisions.filter((d) => d.what === 'lite' && d.part === 'tune');
    expect(lite.length).toBe(1);
    expect(lite[0].lost).toEqual(['noiseBuzzOffsets']);
  });
});
