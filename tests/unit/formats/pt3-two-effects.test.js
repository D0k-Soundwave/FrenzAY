// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-001, EXP-012. A PT3 line with two effects that take parameters:
// the parameters are read last marker first, and each effect takes effect
// as its parameters are read (pt3-spec.md sections 5 and 10). Found by a
// reference player's recording of a probe file (tests/fixtures/pt3).
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { readFileSync, existsSync } = require('node:fs');
const App = load('src/formats/pt3.js');
const { importPT3, exportPT3, parsePT3, writePT3 } = App.formats;
const { createSong, validateSong, sequenceSong } = App.core;
const { readPSG } = load('src/formats/psg.js').formats;

const dir = 'tests/fixtures/pt3/';
const word = (bytes, at) => bytes[at] | (bytes[at + 1] << 8);
const tones = () => require('../../helpers/song-held.js').held(global.App.core, JSON.parse(readFileSync('tests/golden/fixtures/tones.song.json', 'utf8')));

// The song played once, compared with a recording of the same file.
function framesDiffering(song, recording) {
  const played = sequenceSong(song);
  const frames = played.loop.carried ? played.frames.slice(0, played.loopFrame) : played.frames;
  expect(frames.length).toBe(recording.length);
  let differ = 0;
  for (let i = 0; i < recording.length; i++) {
    for (let r = 0; r < 14; r++) if (frames[i][r] !== recording[i][r]) { differ += 1; break; }
  }
  return differ;
}

function probeSong(rowZero, rowSixteen) {
  const song = createSong({ rows: 32, speed: 3 });
  const base = tones();
  song.samples = base.samples;
  song.ornaments = base.ornaments;
  song.tuning = base.tuning;                                   // a PT3 note table: the round trip is exact
  const A = song.patterns[0].channels['1A'];
  A[0] = { note: 48, sample: 0, volume: 15, effects: rowZero };
  A[16] = { note: 52, sample: 0, volume: 15, effects: rowSixteen };
  require('../../helpers/song-held.js').held(global.App.core, song);
  expect(validateSong(song).ok).toBe(true);
  return song;
}

describe('two effects on one PT3 line', () => {
  it('the first probe is read last marker first', () => {
    // Row 0: markers slide, on/off; then bytes 1, 7, 0, 3, 2. Row 16:
    // markers on/off, slide; then bytes 4, 1, 2, 251, 255.
    const song = importPT3(readFileSync(dir + 'two-effects-probe.pt3')).song;
    const A = song.patterns[0].channels['1A'];
    expect(A[0].effects).toEqual([{ type: 'onOff', on: 1, off: 7 }, { type: 'slide', delay: 0, step: 0x0203 }]);
    expect(A[16].effects).toEqual([{ type: 'slide', delay: 4, step: 0x0201 }, { type: 'onOff', on: 251, off: 255 }]);
  });

  it('the first probe plays as the reference player recorded it, every frame', () => {
    const song = importPT3(readFileSync(dir + 'two-effects-probe.pt3')).song;
    const recording = readPSG(readFileSync(dir + 'two-effects-probe.ref.psg'));
    expect(recording.length).toBe(96);
    expect(framesDiffering(song, recording)).toBe(0);
  });

  const second = dir + 'two-effects-probe-2.ref.psg';
  if (existsSync(second)) {
    it('the second probe plays as the reference player recorded it, every frame', () => {
      const song = importPT3(readFileSync(dir + 'two-effects-probe-2.pt3')).song;
      expect(framesDiffering(song, readPSG(readFileSync(second)))).toBe(0);
    });
  } else {
    it.todo('the second probe plays as the reference player recorded it (waiting for its recording, two-effects-probe-2.ref.psg)');
  }

  it('the writer puts the markers in the reverse of the order the effects take effect, and the parameters in that order', () => {
    const song = probeSong(
      [{ type: 'slide', delay: 1, step: 7 }, { type: 'onOff', on: 3, off: 2 }],
      [{ type: 'speed', frames: 4 }, { type: 'samplePosition', line: 2 }, { type: 'slide', delay: 2, step: -5 }]);
    const out = exportPT3(song);
    expect(out.ok).toBe(true);
    const bytes = out.bytes;
    const a = word(bytes, word(bytes, 0x67));                    // pattern 0, channel A
    expect(Array.from(bytes.slice(a, a + 4))).toEqual([0xb1, 16, 0x05, 0x01]);
    const lineEnd = Array.from(bytes.slice(a)).findIndex((v) => v >= 0x50 && v <= 0xaf) + a;
    expect(Array.from(bytes.slice(lineEnd + 1, lineEnd + 6))).toEqual([1, 7, 0, 3, 2]);
    // Row 16: markers slide, sample position, speed; then speed, sample position, slide.
    const next = lineEnd + 6;
    expect(Array.from(bytes.slice(next, next + 3))).toEqual([0x01, 0x03, 0x09]);
    const end2 = Array.from(bytes.slice(next)).findIndex((v) => v >= 0x50 && v <= 0xaf) + next;
    expect(Array.from(bytes.slice(end2 + 1, end2 + 6))).toEqual([4, 2, 2, 0xfb, 0xff]);
  });

  it('out to PT3 and back keeps the effects in the order they take effect, and plays identically', () => {
    const song = probeSong(
      [{ type: 'slide', delay: 1, step: 7 + 2 * 256 }, { type: 'onOff', on: 3, off: 2 }],
      [{ type: 'onOff', on: 4, off: 1 }, { type: 'slide', delay: 2, step: -5 }]);
    const back = parsePT3(writePT3(song));
    expect(back.patterns[0].channels['1A'][0].effects).toEqual(song.patterns[0].channels['1A'][0].effects);
    expect(back.patterns[0].channels['1A'][16].effects).toEqual(song.patterns[0].channels['1A'][16].effects);
    const mine = sequenceSong(song).frames.map((f) => Array.from(f));
    expect(sequenceSong(back).frames.map((f) => Array.from(f))).toEqual(mine);
  });

  it('the first probe, written again, is byte for byte the same file', () => {
    const file = readFileSync(dir + 'two-effects-probe.pt3');
    // Each block whole and every stream written (bars: false, the writer as before).
    expect(Array.from(exportPT3(importPT3(file).song, { bars: false }).bytes)).toEqual(Array.from(file));
    // With bar sharing (EXP-008): never larger, and plays as the file.
    const barred = writePT3(importPT3(file).song);
    expect(barred.length).toBeLessThanOrEqual(file.length);
    const a = sequenceSong(importPT3(file).song).frames;
    const b = sequenceSong(parsePT3(barred)).frames;
    expect(b.length).toBe(a.length);
    for (let i = 0; i < a.length; i++) expect(Array.from(b[i]), 'frame ' + i).toEqual(Array.from(a[i]));
  });
});
