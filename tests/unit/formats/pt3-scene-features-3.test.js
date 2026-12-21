// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-028, EXP-012, FMT-001. Base noise, the buzz slide, on/off, the
// noise or buzz offset in a sound and the sound or ornament position in
// and out of PT3 (scene-features spec 2 to 4; pt3-spec 3, 5, 6 and 7):
//   - Import: a PT3 file's base noise command, its effects 8, 5, 3 and 4
//     and its sample's five-bit offsets with their accumulate bits come in
//     as the file writes them, never baked into frames, and go out again
//     the same, every frame the same.
//   - Export: a Simple song using them is written so that the file, read
//     back and played, gives every frame as the app, each feature as its
//     own command, effect or sample bit where the fit finds it so.
'use strict';
const heldSong = (s) => require('../../helpers/song-held.js').held(global.App.core, s);
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/allocator/planner.js');
const App = load('src/formats/pt3-fit.js');
const { core, formats } = App;

const text = (s, n) => Array.from({ length: n }, (_, i) => (i < s.length ? s.charCodeAt(i) : 32));
const word = (v) => [v & 255, (v >> 8) & 255];
// One sample line (pt3-spec 3), as in tests/unit/allocator/planner-scene-features-3.test.js.
function line(x) {
  const l = typeof x === 'number' ? { v: x } : x;
  const b0 = (l.env ? 0 : 0x01) | (((l.off || 0) & 0x1f) << 1);
  const b1 = (l.noise ? 0 : 0x80) | (l.offAcc ? 0x20 : 0) | l.v;
  return [b0, b1].concat(word(0));
}
// A PT3 file of version 3.6: one pattern, one sample, ornament 1 as given.
function pt3File(streamA, lines, loop, speed, orn) {
  const head = [].concat(text('ProTracker 3.6 compilation of ', 30), text('scene features', 32), text(' by ', 4), text('test', 32), [32, 2, speed, 1, 0]);
  const positions = [0, 0xff];
  const patternTable = 0xc9 + positions.length;
  const sample = patternTable + 6;
  const sampleBytes = [loop, lines.length].concat(...lines.map(line));
  const ornament = sample + sampleBytes.length;
  const ornamentBytes = [0, 1, 0];
  const ornament1 = ornament + ornamentBytes.length;
  const ornament1Bytes = [orn.loop, orn.steps.length].concat(orn.steps);
  const a = ornament1 + ornament1Bytes.length;
  const quiet = [0xb1, 64, 0xd0, 0x00];
  const b = a + streamA.length;
  const c = b + quiet.length;
  const samplePointers = [];
  for (let i = 0; i < 32; i++) samplePointers.push(...word(i <= 1 ? sample : 0));
  const ornamentPointers = [];
  for (let i = 0; i < 16; i++) ornamentPointers.push(...word(i === 1 ? ornament1 : ornament));
  return Uint8Array.from([].concat(head, word(patternTable), samplePointers, ornamentPointers, positions, word(a), word(b), word(c), sampleBytes, ornamentBytes, ornament1Bytes, streamA, quiet, quiet));
}
const NOTE = (midi) => 0x50 + midi - 24;
const cellsOf = (song) => song.patterns[0].channels['1A'].filter((c) => c && c.note !== undefined);

describe("a PT3 file's base noise, buzz slide, on/off, positions and offsets come in as the file writes them", () => {
  const lines = [{ v: 15, noise: true, off: 3 }, { v: 13, noise: true, off: -2, offAcc: true }, { v: 0, env: true, off: 5, offAcc: true }, { v: 11, noise: true, off: 1 }];
  const A = [].concat(
    [0xb1, 1, 0xd1, 0xcf, 0x41, 0x27, NOTE(60)],
    [0x05, NOTE(62)], [3, 2],
    [0x1a, 0, 200, 2, 0x08, NOTE(48)], [2, ...word(-3 & 0xffff)],
    [0x03, NOTE(64)], [2],
    [0x04, NOTE(65)], [1],
    [0x00]);
  const r = formats.importPT3(pt3File(A, lines, 1, 12, { loop: 0, steps: [0, 3, 7] }));

  it('each note keeps its command and effect', () => {
    expect(r.ok).toBe(true);
    const cells = cellsOf(r.song);
    expect(cells[0].noise).toBe(7);
    expect(cells.map((c) => c.effects || [])).toEqual([[], [{ type: 'onOff', on: 3, off: 2 }], [{ type: 'envelopeSlide', delay: 2, step: -3 }], [{ type: 'samplePosition', line: 2 }], [{ type: 'ornamentPosition', step: 1 }]]);
  });

  it("the sample keeps its five-bit offsets and their accumulate bits, on the noise or the envelope as its noise switch says", () => {
    const used = r.song.samples.map((s) => core.instrumentForm.tableLines(s)).filter((s) => s && s.frames.length === 4);
    expect(used.length).toBe(1);
    const f = used[0].frames;
    expect(f.map((x) => (x.noise ? x.noiseOffset : x.envOffset))).toEqual([3, -2, 5, 1]);
    expect(f.map((x) => !!x.offsetAccumulates)).toEqual([false, true, true, false]);
  });

  it('written back to PT3, the same commands, effects and sample, every frame the same', () => {
    const out = formats.exportPT3(r.song);
    expect(out.ok).toBe(true);
    const again = formats.importPT3(out.bytes).song;
    expect(cellsOf(again).map((c) => [c.noise, c.effects || []])).toEqual(cellsOf(r.song).map((c) => [c.noise, c.effects || []]));
    expect(core.sequenceSong(heldSong(again)).frames.slice(0, 60)).toEqual(core.sequenceSong(r.song).frames.slice(0, 60));
  });
});

describe("a Simple song's base noise, buzz slide, on/off and offsets go out to PT3", () => {
  // On the Pentagon PT3's table 2 is the machine's own tuning: every period exact.
  function song(tuneSound, notes, bass) {
    const s = core.createSong({ rows: 16, target: { machine: 'PENTAGON' } });
    s.speed = 4;
    s.partSounds = { tune: { id: 'mine', name: 'Mine', sound: tuneSound } };
    s.patterns[0].parts = { tune: notes };
    if (bass) { s.partSounds.bass = { id: 'buzz', name: 'Buzz', sound: bass.sound }; s.patterns[0].parts.bass = bass.notes; }
    expect(core.validateSong(heldSong(s)).ok).toBe(true);
    return s;
  }
  const written = (s) => {
    const r = formats.fitPT3(s);
    expect(r.ok).toBe(true);
    const back = formats.importPT3(r.bytes).song;
    const want = core.sequenceSong(heldSong(s)).frames;
    const got = core.sequenceSong(heldSong(back)).frames;
    expect(formats.comparePT3Frames(want, got, r.tuning ? r.tuning.largestCents : 0).exact).toBe(want.length);
    const cells = back.patterns.flatMap((p) => App.core.positionCells(p).flat()).filter((c) => c && c.note !== undefined && c.note !== 'off');
    return { r, back, cells };
  };
  const noisy = { volume: 'F|DCB', noise: { period: 0, all: true }, noiseBuzzOffsets: [{ by: 2 }, { by: -3, accumulates: true }, { by: 1 }, { by: 4, accumulates: true }] };

  it('the base noise as the noise command and the noise offsets as the sample\'s offsets and accumulate bits', () => {
    const { r, back } = written(song(noisy, [{ row: 0, length: 4, note: 60, baseNoise: 5 }, { row: 4, length: 4, note: 62 }, { row: 8, length: 8, note: 64, baseNoise: 20 }]));
    const lines = back.samples.flatMap((x) => (core.instrumentForm.tableLines(x) || { frames: [] }).frames);
    expect(lines.some((l) => l.noise && l.offsetAccumulates)).toBe(true);
    expect(r.report.features).toContain('offsetAcc');
    expect(r.report.features).toContain('noiseBase');
  });

  it('on/off as effect 5 with the note\'s own times', () => {
    const { r, cells } = written(song({ volume: 'FDB97531' }, [{ row: 0, length: 8, note: 60, onOff: { on: 3, off: 2 } }, { row: 8, length: 8, note: 62 }]));
    // (The fit may write the note again on a later line, with its on/off again.)
    const onOff = cells.flatMap((c) => (c.effects || []).filter((fx) => fx.type === 'onOff'));
    expect(onOff.length >= 1).toBe(true);
    onOff.forEach((fx) => expect(fx).toEqual({ type: 'onOff', on: 3, off: 2 }));
    expect(r.report.features).toContain('onOff');
  });

  const buzzSong = (offsets, slide) => {
    const buzz = { volume: 'F|FF', buzz: { shape: 10, tone: true }, lite: { volume: 'F' } };
    if (offsets) buzz.noiseBuzzOffsets = [{ by: 1 }, { by: 2, accumulates: true }, { by: -1 }];
    return song({ volume: 'F' }, [{ row: 0, length: 16, note: 72 }], { sound: buzz, notes: [Object.assign({ row: 0, length: 8, note: 36 }, slide ? { buzzSlide: { delay: 2, step: -3 } } : {}), { row: 8, length: 8, note: 38 }] });
  };

  it("the buzz slide as effect 8 with the note's own delay and step", () => {
    const { r, cells } = written(buzzSong(false, true));
    expect(r.report.features).toContain('envelopeSlide');
    expect(cells.flatMap((c) => (c.effects || []).filter((fx) => fx.type === 'envelopeSlide'))).toEqual([{ type: 'envelopeSlide', delay: 2, step: -3 }]);
  });

  it("a buzz sound's walking offsets as the sample's envelope offsets with their accumulate bits; with a buzz slide on top, every frame as the app", () => {
    const { r, back } = written(buzzSong(true, false));
    expect(r.report.features).toContain('offsetAcc');
    const lines = back.samples.flatMap((x) => (core.instrumentForm.tableLines(x) || { frames: [] }).frames);
    expect(lines.some((l) => !l.noise && l.envOffset && l.offsetAccumulates)).toBe(true);
    written(buzzSong(true, true));
  });

  it('a sound or chord pattern started later plays every frame as the app', () => {
    written(song({ volume: 'FED|CBA', arp: { steps: [0, 4, 7], speed: 1 } }, [{ row: 0, length: 4, note: 60, soundFrom: 2 }, { row: 4, length: 4, note: 62, patternFrom: 1 }, { row: 8, length: 8, note: 64 }]));
  });
});
