// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-028, EXP-012, FMT-001. The portamento in period steps, a
// sound's volume slide and its accumulating pitch in and out of PT3
// (scene-features spec 2 to 4; pt3-spec 3, 5, 6 and 7):
//   - Import: a PT3 file's portamento (effect 2) comes in as the note's
//     effect, and its sample's volume slide and accumulating tone offsets
//     as the sample's own lines, never baked into frames.
//   - Export: a Simple song whose notes glide by portamento and whose
//     sounds slide their volume and walk their pitch is written so that the
//     file, read back and played, gives every frame as the app, the glides
//     as effect 2 and the sounds' marks as the sample bits.
'use strict';
const heldSong = (s) => require('../../helpers/song-held.js').held(global.App.core, s);
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/allocator/planner.js');
const App = load('src/formats/pt3-fit.js');
const { core, formats } = App;

const text = (s, n) => Array.from({ length: n }, (_, i) => (i < s.length ? s.charCodeAt(i) : 32));
const word = (v) => [v & 255, (v >> 8) & 255];
// One sample line (pt3-spec 3): `v` the volume, `slide` -1, 0 or 1 (byte 0
// bits 7 and 6), `tone` the tone offset, `acc` it accumulates (byte 1 bit 6).
function line(x) {
  const l = typeof x === 'number' ? { v: x } : x;
  return [0x01 | (l.slide ? 0x80 : 0) | (l.slide > 0 ? 0x40 : 0), 0x80 | (l.acc ? 0x40 : 0) | l.v].concat(word((l.tone || 0) & 0xffff));
}
// A PT3 file of version 3.6 made byte by byte (as in
// tests/unit/allocator/planner-scene-features.test.js): one pattern, one
// tone-only sample with the given lines, channel A's stream as given.
function pt3File(streamA, lines, loop, speed) {
  const head = [].concat(text('ProTracker 3.6 compilation of ', 30), text('scene features', 32), text(' by ', 4), text('test', 32), [32, 2, speed, 1, 0]);
  const positions = [0, 0xff];
  const patternTable = 0xc9 + positions.length;
  const sample = patternTable + 6;
  const sampleBytes = [loop, lines.length].concat(...lines.map(line));
  const ornament = sample + sampleBytes.length;
  const ornamentBytes = [0, 1, 0];
  const a = ornament + ornamentBytes.length;
  const quiet = [0xb1, 64, 0xd0, 0x00];
  const b = a + streamA.length;
  const c = b + quiet.length;
  const samplePointers = [];
  for (let i = 0; i < 32; i++) samplePointers.push(...word(i <= 1 ? sample : 0));
  const ornamentPointers = [];
  for (let i = 0; i < 16; i++) ornamentPointers.push(...word(i === 0 ? ornament : 0));
  return Uint8Array.from([].concat(head, word(patternTable), samplePointers, ornamentPointers, positions, word(a), word(b), word(c), sampleBytes, ornamentBytes, streamA, quiet, quiet));
}
const NOTE = (midi) => 0x50 + midi - 24;
const portaFx = (delay, size) => [delay, 0, 0].concat(word(size & 0xffff));
const cellsOf = (song) => song.patterns[0].channels['1A'].filter((c) => c && c.note !== undefined);

describe("a PT3 file's portamento, volume slide and accumulating pitch come in as fields, not frames", () => {
  const lines = [{ v: 15, tone: 2 }, { v: 14, slide: -1, tone: -1, acc: true }, { v: 13, slide: 1 }, { v: 12, slide: -1, tone: 1, acc: true }];
  const A = [].concat(
    [0xb1, 1, 0xd1, 0xcf, NOTE(60)],
    [0x02, NOTE(64)], portaFx(1, 20),
    [0x02, NOTE(57)], portaFx(3, 7),
    [NOTE(62)],
    [0x00]);
  const r = formats.importPT3(pt3File(A, lines, 1, 16));

  it('each note keeps its portamento as the file writes it', () => {
    expect(r.ok).toBe(true);
    expect(cellsOf(r.song).map((c) => c.effects || [])).toEqual([[], [{ type: 'portamento', delay: 1, step: 20 }], [{ type: 'portamento', delay: 3, step: 7 }], []]);
  });

  it("the sample is the file's one sample, its volume slide and accumulating marks as written", () => {
    const used = r.song.samples.map((s) => core.instrumentForm.tableLines(s)).filter((s) => s && s.frames.some((f) => f.volume > 0));
    expect(used.length).toBe(1);
    const f = used[0].frames;
    expect(f.map((x) => x.volume)).toEqual([15, 14, 13, 12]);
    expect(f.map((x) => x.volumeSlide)).toEqual([0, -1, 1, -1]);
    expect(f.map((x) => x.pitch)).toEqual([2, -1, 0, 1]);
    expect(f.map((x) => !!x.pitchAccumulates)).toEqual([false, true, false, true]);
    expect(core.channelParts.isCellSong(r.song)).toBe(true);
  });

  it('written back to PT3, the same portamento and sample, every frame the same', () => {
    const out = formats.exportPT3(r.song);
    expect(out.ok).toBe(true);
    const again = formats.importPT3(out.bytes).song;
    expect(cellsOf(again).map((c) => c.effects || [])).toEqual(cellsOf(r.song).map((c) => c.effects || []));
    expect(core.sequenceSong(heldSong(again)).frames.slice(0, 64)).toEqual(core.sequenceSong(r.song).frames.slice(0, 64));
  });
});

describe("a Simple song's portamento, volume slide and accumulating pitch go out to PT3", () => {
  // On the Pentagon PT3's table 2 is the machine's own tuning: every period exact.
  function song(machine, sound, last) {
    const s = core.createSong({ rows: 16, target: { machine } });
    s.speed = 4;
    s.partSounds = { tune: { id: 'mine', name: 'Mine', sound: sound || { volume: 'FDB|9' } } };
    s.patterns[0].parts = {
      tune: [
        { row: 0, length: 4, note: 60 },
        { row: 4, length: 4, note: 64, portamento: { delay: 1, step: 20 } },
        { row: 8, length: 4, note: 67 },
        { row: 12, length: 4, note: 62, portamento: last || { delay: 1, step: 9 } }
      ]
    };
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
    const cells = back.patterns.flatMap((p) => p.channels['1A']).filter((c) => c && c.note !== undefined && c.note !== 'off');
    return { r, back, cells };
  };

  it('the glides are written as effect 2 and play every frame as the app', () => {
    const { r, cells } = written(song('PENTAGON'));
    const glides = cells.flatMap((c) => (c.effects || []).filter((fx) => fx.type === 'portamento'));
    expect(glides).toEqual([{ type: 'portamento', delay: 1, step: 20 }, { type: 'portamento', delay: 1, step: 9 }]);
    expect(r.report.features).toContain('portamento');
  });

  // The song's own note carries the portamento, so the fit writes it as
  // effect 2 with the note's own delay and step (ruled 9 December 2026);
  // before that ruling the same frames came out as a tone slide (effect 1).
  it("a glide that has not reached its note when the note ends is written as the song's own portamento (effect 2, its delay and step), every frame as the app", () => {
    const { r, cells } = written(song('PENTAGON', null, { delay: 2, step: 9 }));
    const effects = cells.map((c) => c.effects || []).filter((e) => e.length);
    expect(effects).toEqual([[{ type: 'portamento', delay: 1, step: 20 }], [{ type: 'portamento', delay: 2, step: 9 }]]);
    expect(cells[cells.length - 1].note).toBe(62);
    expect(r.report.features).toContain('portamento');
  });

  it('a walking pitch on notes that also glide comes out as both features: effect 2 on each glide note and accumulating tone offsets in the sample, every frame as the app', () => {
    const { r, back, cells } = written(song('PENTAGON', { volume: 'FE|DC', toneOffsets: [{ by: 0 }, { by: 1 }, { by: -1, accumulates: true }, { by: 0 }], volumeSlide: [0, -1, -1, 0] }));
    const glides = cells.filter((c) => (c.effects || []).some((fx) => fx.type === 'portamento'));
    expect(glides.map((c) => c.note)).toEqual([64, 62]);
    expect(back.samples.flatMap((x) => (core.instrumentForm.tableLines(x) || { frames: [] }).frames).some((l) => l.pitchAccumulates)).toBe(true);
    expect(r.report.features).toContain('portamento');
    expect(r.report.features).toContain('toneAcc');
  });

  it("a sound's volume slide plays every frame as the app, written as the sample's volume slide bits, with a walking pitch and glides on its notes", () => {
    const { r, back } = written(song('PENTAGON', { volume: 'FE|DC', volumeSlide: [0, -1, -1, 0], toneOffsets: [{ by: 0 }, { by: 1 }, { by: -1, accumulates: true }, { by: 0 }] }));
    const lines = back.samples.flatMap((x) => (core.instrumentForm.tableLines(x) || { frames: [] }).frames);
    expect(lines.some((l) => l.volumeSlide)).toBe(true);
    expect(r.report.features).toContain('volumeSlide');
  });

  it("a sound's accumulating pitch plays every frame as the app, written as the sample's accumulating tone offsets", () => {
    const s = song('PENTAGON', { volume: 'F|EDC', toneOffsets: [{ by: 0 }, { by: 1, accumulates: true }, { by: 0 }, { by: 0 }] });
    s.patterns[0].parts.tune.forEach((n) => delete n.portamento);
    const { r, back } = written(s);
    const lines = back.samples.flatMap((x) => (core.instrumentForm.tableLines(x) || { frames: [] }).frames);
    expect(lines.some((l) => l.pitchAccumulates)).toBe(true);
    expect(r.report.features).toContain('toneAcc');
  });
});
