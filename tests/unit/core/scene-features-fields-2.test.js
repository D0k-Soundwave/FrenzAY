// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-028. The scene's features in our own sounds and songs, job 2,
// as fields of the song model and of a sound (scene-features spec
// sections 2 and 3, the rows "Portamento (period steps)", "Volume slide in
// a sound" and "Accumulating pitch"):
//   - The portamento is `portamento: { delay, step }` on a Tune or Bass
//     note: `step` a size of 1 to 32767 whole periods (the direction is
//     worked out), every `delay` frames (1 to 255). One effect a note: not
//     with a tone slide. A chord has no one note to glide to.
//   - The volume slide is `volumeSlide` on a sound: -1, 0 or 1 for each
//     frame of its volume line; the accumulating pitch is `toneOffsets`:
//     { by, accumulates } for each frame (by -32768 to 32767 periods).
// The song keeps them, a project file round-trips them (layout 8), and
// the block's plan hands them to the planner.
'use strict';
const heldSong = (s) => require('../../helpers/song-held.js').held(global.App.core, s);
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/allocator/fixes.js');
const core = App.core;

function songWith(parts, o) {
  const opts = o || {};
  const s = core.createSong({ rows: opts.rows || 16 });
  s.speed = opts.speed || 6;
  s.patterns[0].parts = parts;
  require('../../helpers/song-held.js').held(global.App.core, s);
  return s;
}
const valid = (s) => core.validateSong(heldSong(s)).ok;
const tune = (extra) => songWith({ tune: [{ row: 0, length: 4, note: 60 }, Object.assign({ row: 4, length: 4, note: 64 }, extra)] });

describe('the portamento', () => {
  it('a Tune or Bass note\'s portamento: delay 1 to 255 frames, a step size of 1 to 32767 periods', () => {
    [{ delay: 1, step: 1 }, { delay: 255, step: 32767 }, { delay: 3, step: 20 }]
      .forEach((t) => expect(valid(tune({ portamento: t })), JSON.stringify(t)).toBe(true));
    [{ delay: 0, step: 3 }, { delay: 256, step: 3 }, { delay: 2, step: 0 }, { delay: 2, step: -3 }, { delay: 2, step: 32768 }, { delay: 2 }, { step: 1 },
      { delay: 1.5, step: 1 }, { delay: 2, step: 1, cents: 5 }, null, 3, 'up']
      .forEach((t) => expect(valid(tune({ portamento: t })), JSON.stringify(t)).toBe(false));
    expect(valid(songWith({ bass: [{ row: 0, length: 4, note: 36 }, { row: 4, length: 4, note: 40, portamento: { delay: 1, step: 9 } }] }))).toBe(true);
  });

  it('one effect a note: not with a tone slide; and not on a chord\'s note', () => {
    expect(valid(tune({ portamento: { delay: 1, step: 4 }, toneSlide: { delay: 1, step: 4 } }))).toBe(false);
    expect(valid(songWith({ chords: [{ row: 0, length: 4, note: 60, portamento: { delay: 1, step: 4 } }] }))).toBe(false);
  });

  it('a project file keeps it exactly, in layout 8', () => {
    const s = tune({ portamento: { delay: 2, step: 30 } });
    expect(JSON.parse(core.writeProject(s).text).version).toBe(core.PROJECT_VERSION);
    const written = core.writeProject(s);
    const again = core.readProject(written.text);
    expect(again.ok).toBe(true);
    expect(again.song.patterns[0].parts.tune).toEqual(s.patterns[0].parts.tune);
    expect(core.writeProject(again.song).text).toBe(written.text);
  });

  it('the block\'s plan hands it to the planner on a Tune or Bass note; an Echo copy plays without it', () => {
    const s = songWith({
      tune: [{ row: 0, length: 4, note: 60 }, { row: 4, length: 4, note: 64, portamento: { delay: 2, step: 30 }, moves: { echo: true } }],
      bass: [{ row: 0, length: 4, note: 36 }, { row: 4, length: 4, note: 31, portamento: { delay: 1, step: 50 } }]
    });
    const input = core.blockPlan(s, 0, 6);
    expect(input.parts.tune.notes[1].portamento).toEqual({ delay: 2, step: 30 });
    expect(input.parts.tune.notes[0].portamento).toBe(undefined);
    expect(input.parts.bass.notes[1].portamento).toEqual({ delay: 1, step: 50 });
    expect(input.parts.echo.notes[0].portamento).toBe(undefined);
    // And the planner plays it.
    expect(() => App.allocator.plan(input)).not.toThrow();
  });
});

describe('the volume slide and the accumulating pitch in a sound', () => {
  it('one mark a frame of the volume line: volumeSlide -1, 0 or 1; toneOffsets { by, accumulates }', () => {
    expect(core.soundErrors({ volume: 'FE|D', volumeSlide: [0, -1, 1] })).toEqual([]);
    expect(core.soundErrors({ volume: 'FE|D', toneOffsets: [{ by: 0 }, { by: -3, accumulates: true }, { by: 32767, accumulates: false }] })).toEqual([]);
    expect(core.soundErrors({ volume: 'FE|D', volumeSlide: [0, -1] }).length).toBe(1);
    expect(core.soundErrors({ volume: 'FE|D', volumeSlide: [0, 2, 0] }).length).toBe(1);
    expect(core.soundErrors({ volume: 'FE|D', volumeSlide: '0-+' }).length).toBe(1);
    expect(core.soundErrors({ volume: 'FE|D', toneOffsets: [{ by: 0 }] }).length).toBe(1);
    expect(core.soundErrors({ volume: 'FE|D', toneOffsets: [{ by: 0 }, { by: -32769 }, { by: 0 }] }).length).toBe(1);
    expect(core.soundErrors({ volume: 'FE|D', toneOffsets: [{ by: 0 }, { by: 1, keep: true }, { by: 0 }] }).length).toBe(1);
    expect(core.soundErrors({ volume: 'FE|D', toneOffsets: [{ by: 0 }, { by: 1, accumulates: 'yes' }, { by: 0 }] }).length).toBe(1);
    // A Lite version and a range may hold their own.
    expect(core.soundErrors({ volume: 'F', buzz: { shape: 8 }, lite: { volume: 'FE', volumeSlide: [0, -1], toneOffsets: [{ by: 1 }, { by: 1, accumulates: true }] } })).toEqual([]);
    expect(core.soundErrors({ volume: 'F', ranges: [{ from: 60, sound: { volume: 'F', volumeSlide: [1] } }] })).toEqual([]);
  });

  it('a project file keeps them exactly, in layout 8; each alone makes it layout 8', () => {
    const s = tune({});
    s.partSounds = { tune: { id: 'mine', name: 'Mine', sound: { volume: 'FE|D', volumeSlide: [0, -1, -1], toneOffsets: [{ by: 2 }, { by: -1, accumulates: true }, { by: 0 }] } } };
    expect(valid(s)).toBe(true);
    expect(JSON.parse(core.writeProject(s).text).version).toBe(core.PROJECT_VERSION);
    const written = core.writeProject(s);
    const again = core.readProject(written.text);
    expect(again.ok).toBe(true);
    expect(core.partSoundsOf(again.song).tune.sound).toEqual(s.partSounds.tune.sound);
    expect(core.writeProject(again.song).text).toBe(written.text);
    const a = tune({});
    a.partSounds = { tune: { id: 'mine', name: 'Mine', sound: { volume: 'F', volumeSlide: [-1] } } };
    const b = tune({});
    b.partSounds = { bass: { id: 'mine', name: 'Mine', sound: { volume: 'F', buzz: { shape: 8 }, lite: { volume: 'F', toneOffsets: [{ by: 1, accumulates: true }] } } } };
    [a, b].forEach((x) => expect(JSON.parse(core.writeProject(heldSong(x)).text).version).toBe(core.PROJECT_VERSION));
    // A song with a sound holding neither keeps its earlier layout.
    const c = tune({});
    c.partSounds = { tune: { id: 'mine', name: 'Mine', sound: { volume: 'F' } } };
    expect(JSON.parse(core.writeProject(heldSong(c)).text).version).toBe(core.PROJECT_VERSION);
  });

  it('the block\'s plan hands the part\'s sound, with them, to the planner', () => {
    const s = tune({});
    s.partSounds = { tune: { id: 'mine', name: 'Mine', sound: { volume: 'FE|D', volumeSlide: [0, -1, -1] } } };
    const input = core.blockPlan(s, 0, 6);
    expect(input.parts.tune.sound.volumeSlide).toEqual([0, -1, -1]);
    expect(() => App.allocator.plan(input)).not.toThrow();
  });
});
