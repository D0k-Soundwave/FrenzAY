// SPDX-License-Identifier: GPL-3.0-or-later
// Spec: docs/04-file-formats.md (MOD). REQ: FMT-011
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { detectModType, periodToNote } = load('src/formats/mod.js').formats;

function modWithTag(tag) {
  const b = new Uint8Array(1084 + 1024);
  if (tag) for (let i = 0; i < 4; i++) b[1080 + i] = tag.charCodeAt(i);
  return b;
}

describe('periodToNote (finetune 0)', () => {
  it('maps the documented reference periods', () => {
    expect(periodToNote(856)).toBe('C-1');
    expect(periodToNote(428)).toBe('C-2');
    expect(periodToNote(214)).toBe('C-3');
    expect(periodToNote(113)).toBe('B-3');
    expect(periodToNote(404)).toBe('C#2');
  });
  it('maps off-table periods to the nearest note', () => {
    expect(periodToNote(430)).toBe('C-2');
  });
});

describe('detectModType', () => {
  it('detects 31-sample 4-channel M.K.', () => {
    expect(detectModType(modWithTag('M.K.'))).toMatchObject({ type: 'M.K.', channels: 4, sampleCount: 31 });
  });
  it('detects FLT4 and 6CHN', () => {
    expect(detectModType(modWithTag('FLT4')).channels).toBe(4);
    expect(detectModType(modWithTag('6CHN')).channels).toBe(6);
  });
  it('treats an untagged file as original 15-sample Soundtracker', () => {
    expect(detectModType(modWithTag(null))).toMatchObject({ type: 'ST15', channels: 4, sampleCount: 15 });
  });
});

// A small module built here by the layout of docs/04-file-formats.md (MOD):
// 31 sample headers, the order, the tag, patterns of 64 rows x 4 channels x
// 4 bytes, then the samples' bytes.
function buildMod(o) {
  const opts = o || {};
  const st15 = !!opts.st15;
  const samples = st15 ? 15 : 31;
  const patterns = opts.patterns || 2;
  const head = 20 + samples * 30 + 2 + 128 + (st15 ? 0 : 4);
  const sampleBytes = (opts.sampleWords || 4) * 2;
  const b = new Uint8Array(head + patterns * 64 * 4 * 4 + sampleBytes);
  const text = (at, s) => { for (let i = 0; i < s.length; i++) b[at + i] = s.charCodeAt(i); };
  const u16 = (at, v) => { b[at] = v >> 8; b[at + 1] = v & 255; };
  text(0, 'test song');
  // Sample 1: a name, length in words, finetune -1 (15), volume 48, loop.
  text(20, 'square');
  u16(20 + 22, opts.sampleWords || 4);
  b[20 + 24] = 15;
  b[20 + 25] = 48;
  u16(20 + 26, 1);
  u16(20 + 28, 2);
  const order = 20 + samples * 30;
  b[order] = 3;
  b[order + 1] = 127;
  [0, 1, 0].forEach((p, i) => { b[order + 2 + i] = p; });
  if (!st15) text(order + 130, 'M.K.');
  const cell = (pat, row, ch, sample, period, effect, param) => {
    const at = head + ((pat * 64 + row) * 4 + ch) * 4;
    b[at] = (sample & 0xf0) | (period >> 8);
    b[at + 1] = period & 255;
    b[at + 2] = ((sample & 15) << 4) | effect;
    b[at + 3] = param;
  };
  cell(0, 0, 0, 1, 428, 0, 0);          // C-2, sample 1
  cell(0, 4, 1, 17, 404, 0xc, 32);      // C#2, sample 17 (high nibble set), volume 32
  cell(1, 63, 3, 0, 0, 0xf, 3);         // no note, speed 3
  const data = head + patterns * 64 * 4 * 4;
  for (let i = 0; i < sampleBytes; i++) b[data + i] = i % 2 ? 0x80 : 0x7f;
  return b;
}

describe('readMOD', () => {
  const { readMOD } = load('src/formats/mod.js').formats;
  it('reads the title, the samples, the order and the patterns', () => {
    const m = readMOD(buildMod());
    expect(m.ok).toBe(true);
    expect(m.title).toBe('test song');
    expect(m.type).toBe('M.K.');
    expect(m.channels).toBe(4);
    expect(m.samples.length).toBe(31);
    expect(m.samples[0]).toMatchObject({ name: 'square', length: 8, finetune: -1, volume: 48, loopStart: 2, loopLength: 4 });
    expect(Array.from(m.samples[0].data)).toEqual([127, -128, 127, -128, 127, -128, 127, -128]);
    expect(m.order).toEqual([0, 1, 0]);
    expect(m.patterns.length).toBe(2);
  });
  it('reads each cell: sample number split across nibbles, period, note, effect', () => {
    const m = readMOD(buildMod());
    expect(m.patterns[0][0][0]).toMatchObject({ sample: 1, period: 428, note: 'C-2', effect: 0, param: 0 });
    expect(m.patterns[0][4][1]).toMatchObject({ sample: 17, period: 404, note: 'C#2', effect: 0xc, param: 32 });
    expect(m.patterns[1][63][3]).toMatchObject({ sample: 0, period: 0, note: null, effect: 0xf, param: 3 });
  });
  it('reads an untagged 15-sample Soundtracker module', () => {
    const m = readMOD(buildMod({ st15: true }));
    expect(m.ok).toBe(true);
    expect(m.type).toBe('ST15');
    expect(m.samples.length).toBe(15);
    expect(m.patterns[0][0][0].note).toBe('C-2');
  });
  it('a file cut short keeps what it has and says so; a file too short for its header is refused', () => {
    const whole = buildMod();
    const m = readMOD(whole.slice(0, whole.length - 4));
    expect(m.ok).toBe(true);
    expect(m.warnings.map((w) => w.id)).toContain('cut-short');
    expect(m.samples[0].data.length).toBe(4);
    expect(readMOD(new Uint8Array(100)).ok).toBe(false);
  });
});
