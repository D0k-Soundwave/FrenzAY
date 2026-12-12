// SPDX-License-Identifier: GPL-3.0-or-later
// Spec: docs/04-file-formats.md (PSG). REQ: FMT-002
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { writePSG, readPSG } = load('src/formats/psg.js').formats;
const { randomFrames, toneFrame, ascii } = require('../../helpers/frames.js');

describe('PSG', () => {
  it('writes the PSG header', () => {
    const bytes = writePSG([toneFrame(252)]);
    expect(ascii(bytes, 0, 3)).toBe('PSG');
    expect(bytes[3]).toBe(0x1a);
    expect(bytes.length).toBeGreaterThan(16);
  });

  it('round-trips random register streams', () => {
    const frames = randomFrames(200, 42);
    const back = readPSG(writePSG(frames));
    expect(back.length).toBe(frames.length);
    for (let i = 0; i < frames.length; i++) {
      for (let r = 0; r < 13; r++) expect(back[i][r]).toBe(frames[i][r]);
    }
  });

  it('writes only changed registers (identical frame = just 0xFF)', () => {
    const one = writePSG([toneFrame(252)]);
    const two = writePSG([toneFrame(252), toneFrame(252)]);
    const extra = two.length - one.length;
    expect(extra).toBe(1);
  });

  it('reads 0xFE skip and 0xFD end markers', () => {
    // writes before the first 0xFF belong to frame 0; 0xFE n adds n*4 frames with unchanged state
    const header = new Uint8Array(16);
    header.set([0x50, 0x53, 0x47, 0x1a]);
    const body = Uint8Array.from([0x00, 0x0a, 0xff, 0xfe, 0x01, 0xfd]);
    const bytes = new Uint8Array(header.length + body.length);
    bytes.set(header);
    bytes.set(body, 16);
    const frames = readPSG(bytes);
    expect(frames.length).toBe(5);
    expect(frames[4][0]).toBe(10);
  });
});
