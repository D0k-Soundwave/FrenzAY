// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-028, EXP-012, FMT-001. Channel volume and the tone slide in
// period steps in and out of PT3 (scene-features spec 2 to 4; pt3-spec 5,
// 6, 7 and 9):
//   - Import: a PT3 file's channel volumes (C1-CF) and tone slides (effect
//     1) come in as the notes' channel volume and slide effect, never baked
//     into the samples' frames.
//   - Export: a Simple song whose notes carry their own channel volume and
//     tone slides is written as channel volume and effect 1, and the file,
//     read back and played, gives every frame as the app.
'use strict';
const heldSong = (s) => require('../../helpers/song-held.js').held(global.App.core, s);
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/allocator/planner.js');
const App = load('src/formats/pt3-fit.js');
const { core, formats } = App;

const text = (s, n) => Array.from({ length: n }, (_, i) => (i < s.length ? s.charCodeAt(i) : 32));
const word = (v) => [v & 255, (v >> 8) & 255];
// A PT3 file of version 3.6 made byte by byte (as in
// tests/unit/allocator/planner-scene-features.test.js): one pattern, one
// tone-only sample with the given line volumes, channel A's stream as given.
function pt3File(streamA, volumes, loop, speed) {
  const head = [].concat(text('ProTracker 3.6 compilation of ', 30), text('scene features', 32), text(' by ', 4), text('test', 32), [32, 2, speed, 1, 0]);
  const positions = [0, 0xff];
  const patternTable = 0xc9 + positions.length;
  const sample = patternTable + 6;
  const sampleBytes = [loop, volumes.length].concat(...volumes.map((v) => [0x01, 0x80 | v, 0, 0]));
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
const slideFx = (delay, step) => [delay].concat(word(step & 0xffff));
const cellsOf = (song) => song.patterns[0].channels['1A'].filter((c) => c && c.note !== undefined);

describe('a PT3 file\'s channel volume and tone slides come in as fields, not frames', () => {
  const A = [].concat(
    [0xb1, 1, 0xd1, 0xcf, 0x01, NOTE(60)], slideFx(2, 3),
    [0xc8, NOTE(64)],
    [0xcb, 0x01, NOTE(67)], slideFx(1, -5),
    [NOTE(62)],
    [0x00]);
  const r = formats.importPT3(pt3File(A, [15, 13, 11, 9], 3, 16));

  it('each note keeps its channel volume and its slide effect as the file writes them', () => {
    expect(r.ok).toBe(true);
    const cells = cellsOf(r.song);
    expect(cells.map((c) => c.volume)).toEqual([15, 8, 11, undefined]);
    expect(cells.map((c) => c.effects || [])).toEqual([[{ type: 'slide', delay: 2, step: 3 }], [], [{ type: 'slide', delay: 1, step: -5 }], []]);
  });

  it('the sample is the file\'s one sample, its lines as written: no slide or volume baked in', () => {
    const used = r.song.samples.map((s) => core.instrumentForm.tableLines(s)).filter((s) => s && s.frames.some((f) => f.volume > 0));
    expect(used.length).toBe(1);
    expect(used[0].frames.map((f) => f.volume)).toEqual([15, 13, 11, 9]);
    expect(used[0].frames.every((f) => f.pitch === 0 && !f.pitchAccumulates)).toBe(true);
    // Shown in Simple as a song of cells, edited in place (imported-songs.md).
    expect(core.channelParts.isCellSong(r.song)).toBe(true);
  });

  it('written back to PT3, the same channel volumes and slides, every frame the same', () => {
    const out = formats.exportPT3(r.song);
    expect(out.ok).toBe(true);
    const again = formats.importPT3(out.bytes).song;
    expect(cellsOf(again).map((c) => [c.volume, c.effects || []])).toEqual(cellsOf(r.song).map((c) => [c.volume, c.effects || []]));
    expect(core.sequenceSong(heldSong(again)).frames.slice(0, 64)).toEqual(core.sequenceSong(r.song).frames.slice(0, 64));
  });
});

describe('a Simple song\'s channel volume and tone slides go out to PT3 as channel volume and effect 1', () => {
  // On the Pentagon PT3's table 2 is the machine's own tuning: every period exact.
  function song(machine) {
    const s = core.createSong({ rows: 16, target: { machine } });
    s.speed = 4;
    s.partSounds = { tune: { id: 'mine', name: 'Mine', sound: { volume: 'FDB|9' } } };
    s.patterns[0].parts = {
      tune: [
        { row: 0, length: 4, note: 60, toneSlide: { delay: 2, step: 3 } },
        { row: 4, length: 4, note: 64, loudness: 8 },
        { row: 8, length: 4, note: 67, toneSlide: { delay: 1, step: -5 } },
        { row: 12, length: 4, note: 62, loudness: 8 }
      ]
    };
    expect(core.validateSong(heldSong(s)).ok).toBe(true);
    return s;
  }

  it('the file holds the slides as effect 1 and the quieter notes at channel volume 8 on one sample, and plays every frame as the app', () => {
    const s = song('PENTAGON');
    const r = formats.fitPT3(s);
    expect(r.ok).toBe(true);
    const back = formats.importPT3(r.bytes).song;
    const want = core.sequenceSong(heldSong(s)).frames;
    const got = core.sequenceSong(heldSong(back)).frames;
    expect(formats.comparePT3Frames(want, got, r.tuning ? r.tuning.largestCents : 0).exact).toBe(want.length);
    const cells = back.patterns.flatMap((p) => p.channels['1A']).filter((c) => c && c.note !== undefined && c.note !== 'off');
    const slides = cells.flatMap((c) => (c.effects || []).filter((fx) => fx.type === 'slide'));
    expect(slides).toEqual([{ type: 'slide', delay: 2, step: 3 }, { type: 'slide', delay: 1, step: -5 }]);
    expect(cells.some((c) => c.volume === 8)).toBe(true);
    expect(r.report.features).toContain('slide');
    expect(r.report.features).toContain('volume');
  });
});
