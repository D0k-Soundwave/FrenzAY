// SPDX-License-Identifier: GPL-3.0-or-later
// The tool that compares the app's register stream with a capture from a
// reference player. It decides whether playback is right, so it is tested:
// it must call identical streams identical and find every kind of difference.
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const { spawnSync } = require('node:child_process');
const { writeFileSync, mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { compareFrames, describe: describeResult, parseArgs } = require('../../../scripts/compare-psg.js');
const { loadApp } = require('../../../scripts/app-loader.js');
const { randomFrames } = require('../../helpers/frames.js');

const copy = (frames) => frames.map((f) => Uint8Array.from(f));

describe('comparing register streams', () => {
  const frames = randomFrames(50, 3);

  it('identical streams are identical', () => {
    const r = compareFrames(frames, copy(frames));
    expect(r).toMatchObject({ same: true, framesCompared: 50, differingFrames: 0, first: null });
    expect(describeResult(r)).toContain('IDENTICAL');
  });

  it('finds a single different value and says where', () => {
    const other = copy(frames);
    other[17][8] ^= 1;
    const r = compareFrames(frames, other);
    expect(r.same).toBe(false);
    expect(r.differingFrames).toBe(1);
    expect(r.first).toEqual({ frame: 17, register: 8, name: 'volume A', ours: frames[17][8], reference: other[17][8] });
    expect(r.byRegister[8]).toBe(1);
    expect(describeResult(r)).toContain('frame 17, register 8 (volume A)');
  });

  it('by default ignores the mixer\'s top two bits, which make no sound; --strict-mixer does not', () => {
    const other = copy(frames);
    for (const f of other) f[7] |= 0xc0;
    expect(compareFrames(frames, other).same).toBe(true);
    expect(compareFrames(frames, other, { strictMixer: true }).same).toBe(false);
    other[3][7] ^= 0x01;                                  // a real mixer difference is still found
    expect(compareFrames(frames, other).first).toMatchObject({ frame: 3, register: 7 });
  });

  it('treats an envelope shape written on one side only as a difference', () => {
    const a = copy(frames);
    const b = copy(frames);
    a[5][13] = 0xff;
    b[5][13] = 8;
    const r = compareFrames(a, b);
    expect(r.first).toMatchObject({ frame: 5, register: 13 });
    expect(describeResult(r)).toContain('ours not written, reference 8');
  });

  it('streams of different lengths are not the same, even if they agree as far as they go', () => {
    const r = compareFrames(frames, copy(frames).slice(0, 40));
    expect(r).toMatchObject({ same: false, framesCompared: 40, differingFrames: 0, lengthOurs: 50, lengthReference: 40 });
    expect(describeResult(r)).toContain('not the same length');
  });

  it('an offset skips frames at the start of the reference', () => {
    const lead = randomFrames(3, 99);
    const reference = [...lead, ...copy(frames)];
    expect(compareFrames(frames, reference).same).toBe(false);
    expect(compareFrames(frames, reference, { offset: 3 }).same).toBe(true);
  });

  it('lists every difference, joining frames in a row that differ the same way', () => {
    const other = copy(frames);
    for (let i = 10; i <= 14; i++) { other[i][8] = 3; }
    const a = copy(frames);
    for (let i = 10; i <= 14; i++) { a[i][8] = 9; }
    a[30][0] = 1;
    other[30][0] = 2;
    const r = compareFrames(a, other);
    expect(r.runs).toEqual([
      { register: 8, name: 'volume A', from: 10, to: 14, ours: 9, reference: 3 },
      { register: 0, name: 'tone A low', from: 30, to: 30, ours: 1, reference: 2 },
    ]);
    const text = describeResult(r, { list: true });
    expect(text).toContain('frames 10 to 14: register 8 (volume A): ours 9, reference 3');
    expect(text).toContain('frame 30: register 0 (tone A low): ours 1, reference 2');
    expect(describeResult(r)).not.toContain('frames 10 to 14');
  });
});

describe('reading the command line', () => {
  it('takes the number after --offset as the offset, not as a file', () => {
    expect(parseArgs(['a.psg', 'b.psg', '--offset', '3'])).toEqual(
      { paths: ['a.psg', 'b.psg'], offset: 3, strictMixer: false, list: false });
    expect(parseArgs(['--offset', '1', 'a.psg', '--list', 'b.psg', '--strict-mixer'])).toEqual(
      { paths: ['a.psg', 'b.psg'], offset: 1, strictMixer: true, list: true });
    expect(parseArgs(['a.psg', 'b.psg', '--offset=2']).offset).toBe(2);
    expect(parseArgs(['a.psg', 'b.psg']).offset).toBe(0);
  });

  it('refuses an offset that is not a whole number of frames, a missing file and an unknown option', () => {
    expect(parseArgs(['a.psg', 'b.psg', '--offset']).error).toMatch(/./);
    expect(parseArgs(['a.psg', 'b.psg', '--offset', 'x']).error).toMatch(/./);
    expect(parseArgs(['a.psg', 'b.psg', '--offset', '-1']).error).toMatch(/./);
    expect(parseArgs(['a.psg', 'b.psg', '--offset', '1.5']).error).toMatch(/./);
    expect(parseArgs(['a.psg']).error).toMatch(/./);
    expect(parseArgs(['a.psg', 'b.psg', 'c.psg']).error).toMatch(/./);
    expect(parseArgs(['a.psg', 'b.psg', '--ofset', '1']).error).toMatch(/./);
  });
});

describe('the command itself', () => {
  it('exits 0 for identical files and 1 for different ones, and prints the first difference', () => {
    const { formats } = loadApp(['formats']);
    const dir = mkdtempSync(join(tmpdir(), 'compare-psg-'));
    try {
      const frames = randomFrames(20, 4);
      const other = copy(frames);
      other[9][0] ^= 0x10;
      writeFileSync(join(dir, 'a.psg'), formats.writePSG(frames));
      writeFileSync(join(dir, 'same.psg'), formats.writePSG(frames));
      writeFileSync(join(dir, 'other.psg'), formats.writePSG(other));
      const run = (x, y) => spawnSync(process.execPath, ['scripts/compare-psg.js', join(dir, x), join(dir, y)], { encoding: 'utf8' });
      const same = run('a.psg', 'same.psg');
      expect(same.status).toBe(0);
      expect(same.stdout).toContain('IDENTICAL');
      const differ = run('a.psg', 'other.psg');
      expect(differ.status).toBe(1);
      expect(differ.stdout).toContain('First difference: frame 9, register 0 (tone A low)');
      expect(spawnSync(process.execPath, ['scripts/compare-psg.js'], { encoding: 'utf8' }).status).toBe(2);
      // --offset on the command line: a reference with two extra frames in front
      writeFileSync(join(dir, 'late.psg'), formats.writePSG([...randomFrames(2, 8), ...copy(frames)]));
      const late = spawnSync(process.execPath,
        ['scripts/compare-psg.js', join(dir, 'a.psg'), join(dir, 'late.psg'), '--offset', '2'], { encoding: 'utf8' });
      expect(late.status).toBe(0);
      expect(late.stdout).toContain('IDENTICAL');
      const listed = spawnSync(process.execPath,
        ['scripts/compare-psg.js', join(dir, 'a.psg'), join(dir, 'other.psg'), '--list'], { encoding: 'utf8' });
      expect(listed.stdout).toContain('frame 9: register 0 (tone A low)');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
