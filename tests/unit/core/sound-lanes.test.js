// SPDX-License-Identifier: GPL-3.0-or-later
// Sound lanes (SND-027, docs/design/sound-lanes.md sections 2, 3 and 5,
// compact-player-spec.md 18.3): the lane sound in the song model and the
// project file, how the sequencer plays it frame by frame, and turning a
// table sound into lanes and back. REQ: SND-027, EXP-012.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { songWith, sound } = require('../../helpers/compact-songs.js');

const App = load('src/core/sequencer.js');
load('src/core/project.js');
const core = App.core;

const laneSound = (lanes) => ({ name: 'lanes', lanes });
// The frames of one note of `smp` (sample 1), from row 0, `rows` rows at speed 1.
function framesOf(smp, o) {
  const opts = o || {};
  const cells = { A: { 0: Object.assign({ note: 60, sample: 1 }, opts.cell || {}) } };
  if (opts.more) Object.assign(cells.A, opts.more);
  const song = songWith(core, cells, { rows: opts.rows || 24, speed: 1, samples: [smp] });
  return core.sequenceSong(song).frames;
}
const reg = (frames, r) => frames.map((f) => f[r]);

describe('a lane sound in the song model (sound-lanes.md 2, 5)', () => {
  it('is a valid sound with lanes in place of frames and a loop', () => {
    const smp = laneSound({ volume: { steps: [{ volume: 15 }, { volume: 12, slide: -1 }], loop: 1 }, pitch: { steps: [0, 5], hold: true, keep: true } });
    expect(core.laneErrors(smp.lanes)).toEqual([]);
    const song = songWith(core, { A: { 0: { note: 60, sample: 1 } } }, { samples: [smp] });
    expect(core.validateSong(song, { firstNotes: false }).ok).toBe(true);
  });

  it('refuses a lane of no steps or more than 64, a loop off its steps, keep on a lane without one, a step out of range', () => {
    const bad = (lanes) => core.laneErrors(lanes).map((e) => e.at);
    expect(bad({ volume: { steps: [], loop: 0 } })).toEqual(['.volume.steps']);
    expect(bad({ pitch: { steps: new Array(65).fill(0), loop: 0 } })).toEqual(['.pitch.steps']);
    expect(bad({ noise: { steps: [1, 2], loop: 2 } })).toEqual(['.noise.loop']);
    expect(bad({ volume: { steps: [{ volume: 1 }], loop: 0, keep: true } })).toEqual(['.volume.keep']);
    expect(bad({ noise: { steps: [16], loop: 0 } })).toEqual(['.noise.steps[0]']);
    expect(bad({ buzz: { steps: [-129], loop: 0 } })).toEqual(['.buzz.steps[0]']);
    expect(bad({ shape: { steps: [16, null], hold: true } })).toEqual(['.shape.steps[0]']);
    expect(bad({ switches: { steps: [{ tone: 1 }], loop: 0 } })).toEqual(['.switches.steps[0]']);
    expect(bad({ wobble: { steps: [0], loop: 0 } })).toEqual(['.wobble']);
    expect(bad({ volume: { steps: [{ volume: 1 }], hold: true, loop: 0 } })).toEqual(['.volume.loop']);
  });

  it('holds lanes or frames, never both, and keeps its lanes through the project file', () => {
    const both = Object.assign(sound([{ volume: 15 }]), { lanes: {} });
    const song = songWith(core, { A: { 0: { note: 60 } } }, {});
    song.samples.push(both);
    expect(core.validateSong(song).ok).toBe(false);
    const smp = laneSound({ volume: { steps: [{ volume: 9 }, { volume: 3 }], loop: 0 }, shape: { steps: [8, null], hold: true } });
    const good = songWith(core, { A: { 0: { note: 60, sample: 1 } } }, { samples: [smp] });
    const back = core.readProject(core.writeProject(good).text);
    expect(back.ok).toBe(true);
    expect(core.instrumentForm.editable(back.song.samples[1])).toEqual(smp);
  });
});

describe('how a lane sound plays, frame by frame (sound-lanes.md 3, compact-player-spec.md 18.3)', () => {
  it('lanes of different lengths drift: a 3-step volume over a 5-step pitch repeats every 15 frames', () => {
    const smp = laneSound({ volume: { steps: [{ volume: 15 }, { volume: 11 }, { volume: 7 }], loop: 0 }, pitch: { steps: [0, 1, 2, 3, 4], loop: 0 } });
    const f = framesOf(smp, { rows: 40 });
    const pairs = f.map((x) => x[8] + ',' + (x[0] | (x[1] << 8)));
    for (let i = 0; i + 15 < 40; i++) expect(pairs[i + 15]).toBe(pairs[i]);
    expect(new Set(pairs.slice(0, 15)).size).toBe(15);
  });

  it('a loop goes back to its loop step; a hold stays on its last step', () => {
    const loop = framesOf(laneSound({ volume: { steps: [15, 12, 8, 6].map((v) => ({ volume: v })), loop: 2 } }), { rows: 8 });
    expect(reg(loop, 8)).toEqual([15, 12, 8, 6, 8, 6, 8, 6]);
    const hold = framesOf(laneSound({ volume: { steps: [15, 12, 8].map((v) => ({ volume: v })), hold: true } }), { rows: 6 });
    expect(reg(hold, 8)).toEqual([15, 12, 8, 8, 8, 8]);
  });

  it('with keep, each step adds to a total that stays; a held step adds nothing again', () => {
    const base = framesOf(laneSound({}), { rows: 6 }).map((x) => x[0] | (x[1] << 8));
    const looped = framesOf(laneSound({ pitch: { steps: [2], loop: 0, keep: true } }), { rows: 6 }).map((x) => x[0] | (x[1] << 8));
    expect(looped.map((p, i) => p - base[i])).toEqual([2, 4, 6, 8, 10, 12]);
    const held = framesOf(laneSound({ pitch: { steps: [2, 3], hold: true, keep: true } }), { rows: 6 }).map((x) => x[0] | (x[1] << 8));
    expect(held.map((p, i) => p - base[i])).toEqual([2, 5, 5, 5, 5, 5]);
    const plain = framesOf(laneSound({ pitch: { steps: [2, 3], hold: true } }), { rows: 6 }).map((x) => x[0] | (x[1] << 8));
    expect(plain.map((p, i) => p - base[i])).toEqual([2, 3, 3, 3, 3, 3]);
  });

  it('a held volume step with a slide slides on every frame it is played', () => {
    const f = framesOf(laneSound({ volume: { steps: [{ volume: 15 }, { volume: 15, slide: -1 }], hold: true } }), { rows: 5 });
    expect(reg(f, 8)).toEqual([15, 14, 13, 12, 11]);
  });

  it('absent lanes give their defaults: volume 15, tone only, no offsets, no shape', () => {
    const f = framesOf(laneSound({}), { rows: 3 });
    const t = framesOf(sound([{ volume: 15 }]), { rows: 3 });
    expect(f.map((x) => Array.from(x).join(','))).toEqual(t.map((x) => Array.from(x).join(',')));
  });

  it('the switches turn tone, noise and the buzz on; noise and buzz offsets move their periods with their own keep', () => {
    const smp = laneSound({
      switches: { steps: [{ tone: true, noise: true }, { buzz: true }], loop: 0 },
      noise: { steps: [3], loop: 0, keep: true },
      buzz: { steps: [-100], loop: 0 }
    });
    const f = framesOf(smp, { rows: 4, cell: { noise: 4, envelope: { shape: 8, period: 300 } } });
    // Frames 0 and 2: noise on, its total 3 then 6 on the base of 4.
    expect(f[0][6]).toBe(7);
    expect(f[2][6]).toBe(10);
    // Frames 1 and 3: noise off, buzz on: the buzz period moved by -100, no keep.
    expect(f[1][11] | (f[1][12] << 8)).toBe(200);
    expect(f[3][11] | (f[3][12] << 8)).toBe(200);
    expect(f[1][8] & 0x10).toBe(0x10);
    expect(f[1][7] & 0x01).toBe(0x01);            // tone off on channel A
    expect(f[0][7] & 0x08).toBe(0);               // noise on on channel A
  });

  it('a shape step writes the buzz shape, a restart writes the current shape again, only on a channel whose buzz is on', () => {
    const smp = laneSound({
      switches: { steps: [{ tone: true, buzz: true }, { buzz: true, restart: true }, { buzz: true }], loop: 0 },
      shape: { steps: [null, null, 12], hold: true }
    });
    const on = framesOf(smp, { rows: 7, cell: { envelope: { shape: 8, period: 300 } } });
    // Frame 0: the cell's own shape; frame 1: restart (8 again); frame 2: shape 12;
    // frames 3 to 6: the hold on 12 writes it again; frame 4 restarts it too.
    expect(reg(on, 13)).toEqual([8, 8, 12, 12, 12, 12, 12]);
    const off = framesOf(smp, { rows: 4 });
    expect(reg(off, 13)).toEqual([255, 255, 255, 255]);
  });

  it('a restart with no shape written that frame writes the one last written', () => {
    const smp = laneSound({ switches: { steps: [{ buzz: true }, { buzz: true }, { buzz: true, restart: true }], hold: true } });
    const f = framesOf(smp, { rows: 5, cell: { envelope: { shape: 10, period: 200 } } });
    expect(reg(f, 13)).toEqual([10, 255, 10, 10, 10]);
  });

  it('a new note starts every lane again; a note off silences it', () => {
    const smp = laneSound({ volume: { steps: [15, 9, 5].map((v) => ({ volume: v })), hold: true } });
    const f = framesOf(smp, { rows: 8, more: { 4: { note: 62 }, 7: { note: 'off' } } });
    expect(reg(f, 8)).toEqual([15, 9, 5, 5, 15, 9, 5, 0]);
  });

  it('start at a step (the sound line effect) starts each lane there, held at its last step', () => {
    const smp = laneSound({ volume: { steps: [15, 13, 11, 9].map((v) => ({ volume: v })), loop: 0 }, pitch: { steps: [0, 7], loop: 0 } });
    const f = framesOf(smp, { rows: 3, cell: { effects: [{ type: 'samplePosition', line: 2 }] } });
    expect(reg(f, 8)).toEqual([11, 9, 15]);
  });
});

describe('table sounds and lane sounds (sound-lanes.md 1, 5; 18.5)', () => {
  const lines = [
    { volume: 15, pitch: 4, pitchAccumulates: true },
    { volume: 13, volumeSlide: -1, noise: true, noiseOffset: 2, offsetAccumulates: true },
    { volume: 12, env: true, envOffset: -3 },
    { volume: 10, tone: false, noise: true, noiseOffset: -1, offsetAccumulates: true, pitch: 7, pitchAccumulates: true }
  ];
  const table = sound(lines, 1);

  it('a table sound turned into lanes, and back, plays every frame the same', () => {
    const lanes = core.tableToLanes(table);
    expect(lanes).not.toBe(null);
    const cell = { envelope: { shape: 8, period: 400 }, noise: 3 };
    const want = framesOf(table, { rows: 30, cell }).map((x) => Array.from(x).join(','));
    expect(framesOf(laneSound(lanes), { rows: 30, cell }).map((x) => Array.from(x).join(','))).toEqual(want);
    const back = core.lanesToTable(lanes);
    expect(back).not.toBe(null);
    expect(framesOf(Object.assign({ name: '' }, back), { rows: 30, cell }).map((x) => Array.from(x).join(','))).toEqual(want);
  });

  it('lanes at their defaults are left out; a lane whose lines mix keep marks cannot be a lane', () => {
    const plain = core.tableToLanes(sound([{ volume: 15 }, { volume: 15 }], 0));
    expect(plain).toEqual({});
    const mixed = sound([{ volume: 15, pitch: 1, pitchAccumulates: true }, { volume: 15, pitch: 1 }], 0);
    expect(core.tableToLanes(mixed)).toBe(null);
  });

  it('lanes become a table only where their frames repeat within 64 lines with no shape or restart step and offsets a line holds', () => {
    const short = core.lanesToTable({ volume: { steps: [{ volume: 1 }, { volume: 2 }, { volume: 3 }], loop: 0 }, pitch: { steps: [1, 2, 3, 4, 5], loop: 0 } });
    expect(short.frames.length).toBe(15);
    expect(short.loop).toBe(0);
    const held = core.lanesToTable({ volume: { steps: [{ volume: 15 }, { volume: 9 }], hold: true }, pitch: { steps: [1, 2, 3], loop: 1 } });
    // 15 1, 9 2, 9 3 (held), 9 2, then 9 3 again: four lines looping on the third.
    expect(held.frames.length).toBe(4);
    expect(held.loop).toBe(2);
    const long = core.lanesToTable({ volume: { steps: new Array(9).fill(0).map((x, i) => ({ volume: i })), loop: 0 }, pitch: { steps: new Array(8).fill(0).map((x, i) => i), loop: 0 } });
    expect(long).toBe(null);                                  // 72 frames
    expect(core.lanesToTable({ shape: { steps: [8], hold: true } })).toBe(null);
    expect(core.lanesToTable({ switches: { steps: [{ buzz: true, restart: true }], hold: true } })).toBe(null);
    expect(core.lanesToTable({ buzz: { steps: [-40], loop: 0 } })).toBe(null);
    expect(core.lanesToTable({ buzz: { steps: [-40], loop: 0 }, switches: { steps: [{ noise: true }], loop: 0 } })).not.toBe(null);
  });

  it('PT3 takes a lane sound only where a table plays it exactly (EXP-012)', () => {
    const fits = laneSound({ volume: { steps: [{ volume: 15 }, { volume: 7 }], loop: 0 } });
    const song = songWith(core, { A: { 0: { note: 60, sample: 1 } } }, { samples: [fits] });
    expect(core.pt3Compatibility(song).compatible).toBe(true);
    expect(core.instrumentForm.editable(core.lanesAsTables(song).samples[1]).frames.length).toBe(2);
    const not = songWith(core, { A: { 0: { note: 60, sample: 1 } } }, { samples: [laneSound({ shape: { steps: [8], hold: true } })] });
    expect(core.pt3Compatibility(not).compatible).toBe(false);
    expect(core.lanesAsTables(not)).toBe(null);
  });
});

describe('PT3 export of a lane sound (sound-lanes.md 5)', () => {
  it('writes a lane sound that fits as its table: the same file as the song with that table sound', () => {
    load('src/formats/pt3.js');
    const F = App.formats;
    const smp = laneSound({ volume: { steps: [{ volume: 15 }, { volume: 11 }, { volume: 7 }], loop: 1 }, pitch: { steps: [0, 3], loop: 0 } });
    const song = songWith(core, { A: { 0: { note: 60, sample: 1 } }, B: { 4: { note: 64, sample: 1 } } }, { rows: 32, samples: [smp] });
    const out = F.exportPT3Any(song);
    expect(out.ok).toBe(true);
    const table = F.exportPT3Any(core.lanesAsTables(song));
    expect(Buffer.from(out.bytes).equals(Buffer.from(table.bytes))).toBe(true);
    const back = F.importPT3(out.bytes);
    expect(back.ok).toBe(true);
    expect(core.instrumentForm.tableLines(back.song.samples[1]).frames.length).toBe(3);     // 15 0, 11 3, 7 0, then from 11 3 again
  });
});
