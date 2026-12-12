// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-030, ENG-010, ENG-011, EXP-014. Save this sound as a WAV (boards desktop-75, desktop-76;
// help text BW.3): one note or a range, the length, a minimum for sounds that loop, the machine,
// the sound in the centre, a stereo file of the song export's own kind.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/sound-wav-model.js');
const core = App.core;
const model = App.ui.soundWavModel;

const fall = { kind: 'sound', name: 'Plink', sound: { volume: 'FEDCBA9876543210', fade: 0 } };
const hold = { kind: 'sound', name: 'Organ', sound: { volume: 'F|F', fade: 2 } };
const sample = { kind: 'sample', name: 'Lead square', sample: { name: 'x', loop: 0, frames: [{ tone: true, noise: false, env: false, volume: 12, pitch: 0, noiseOffset: 0, volumeSlide: 0 }] } };

const view = (bytes) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
const tag = (b, at) => String.fromCharCode(b[at], b[at + 1], b[at + 2], b[at + 3]);

describe('The choice', () => {
  it('keeps every field in its range and the range in order', () => {
    const c = model.clean({ mode: 'range', note: 500, from: 80, to: 60, length: 99, loopMin: 0, machine: 'x' });
    expect(c.note).toBe(model.NOTE_HIGH);
    expect(c.from).toBe(80);
    expect(c.to).toBe(80);
    expect(c.length).toBe(model.LENGTH.max);
    expect(c.loopMin).toBe(model.LOOP.min);
    expect(c.machine).toBe('ZX128');
  });
  it('starts as the boards draw it: one note, 2 seconds, looping sounds at least 4, the 128K', () => {
    const c = model.clean();
    expect([c.mode, c.length, c.loopMin, c.machine]).toEqual(['one', 2, 4, 'ZX128']);
  });
  it('lists the notes of a range, one a file', () => {
    expect(model.notesOf({ mode: 'one', note: 62 })).toEqual([62]);
    expect(model.notesOf({ mode: 'range', from: 48, to: 72 }).length).toBe(25);
  });
});

describe('How long the file is', () => {
  it('is Length for a sound that ends, and no less than the minimum for one that loops', () => {
    expect(model.neverEnds(fall)).toBe(false);
    expect(model.neverEnds(hold)).toBe(true);
    expect(model.neverEnds(sample)).toBe(true);
    expect(model.fileSeconds(fall, { length: 2, loopMin: 4 })).toBe(2);
    expect(model.fileSeconds(hold, { length: 2, loopMin: 4 })).toBe(4);
    expect(model.fileSeconds(hold, { length: 6, loopMin: 4 })).toBe(6);
  });
  it('counts frames at the machine\'s own rate: the Pentagon runs 50 a second, the 128K a little over', () => {
    const z = model.fileFrames(fall, { length: 2, machine: 'ZX128' });
    const p = model.fileFrames(fall, { length: 2, machine: 'PENTAGON' });
    expect(z).toBe(Math.round(2 * core.frameRate('ZX128')));
    expect(p).toBe(Math.round(2 * core.frameRate('PENTAGON')));
    expect(z).not.toBe(p);
  });
  it('gives the size of one file and of the range [C: 58 + samples x 2 sides x 2 bytes + 1]', () => {
    const one = model.plan(fall, { mode: 'one', length: 2, machine: 'PENTAGON' });
    const samples = Math.round(one.frames * 44100 / core.frameRate('PENTAGON'));
    expect(one.eachBytes).toBe(58 + samples * 4 + 1);
    const range = model.plan(fall, { mode: 'range', from: 48, to: 72, length: 2, machine: 'PENTAGON' });
    expect(range.files).toBe(25);
    expect(range.totalBytes).toBe(25 * one.eachBytes);
  });
});

describe('File names', () => {
  it('are the sound and the note: Flute C5 in Simple, Lead square C-3 in Pro', () => {
    expect(model.fileName('Flute', 72, false)).toBe('Flute C5.wav');
    expect(model.fileName('Lead square', 48, true)).toBe('Lead square C-3.wav');
    expect(model.fileName('Pad', 61, false)).toBe('Pad C#4.wav');
  });
  it('leave out what a file name cannot hold, and keep other letters', () => {
    expect(model.fileName('A/B: c*?', 60, false)).toBe('A B c C4.wav');
    expect(model.fileName('Flûte', 60, false)).toBe('Flûte C4.wav');
    expect(model.fileName('', 60, false)).toBe('Sound C4.wav');
  });
});

describe('The sound on a note', () => {
  it('plays on channel B, the centre, whichever channel the song would give it', () => {
    const f = model.framesOf(fall, 60, { length: 0.5 });
    expect(f.length).toBe(model.fileFrames(fall, { length: 0.5 }));
    expect(f[0][8] & 15).toBe(0);
    expect(f[0][10] & 15).toBe(0);
    expect(f[0][9] & 15).toBeGreaterThan(0);
  });
  it('plays the note asked for on the machine asked for: a Pentagon note is a little lower', () => {
    const z = model.framesOf(fall, 60, { length: 0.5, machine: 'ZX128' });
    const p = model.framesOf(fall, 60, { length: 0.5, machine: 'PENTAGON' });
    const period = (f) => f[2] | ((f[3] & 15) << 8);
    expect(period(z[0])).toBe(core.periodForFrequency(core.noteToFrequency(60), core.CLOCKS.ZX128));
    expect(period(p[0])).toBe(core.periodForFrequency(core.noteToFrequency(60), core.CLOCKS.PENTAGON));
  });
  it('plays an instrument the same way', () => {
    const f = model.framesOf(sample, 60, { length: 0.5 });
    expect(f[0][9] & 15).toBe(12);
    expect(f[f.length - 1][9] & 15).toBe(12);
  });
  it('is the level the sound has, frame by frame', () => {
    const f = model.framesOf(fall, 60, { length: 0.5 });
    expect(f.slice(0, 6).map((r) => r[9] & 15)).toEqual([15, 14, 13, 12, 11, 10]);
  });
});

describe('The file', () => {
  it('is a stereo 16-bit WAV at 44,100 Hz the length asked for, one file a note', () => {
    load('src/formats/wav.js');
    const files = model.writeAll(fall, { mode: 'range', from: 60, to: 62, length: 0.5, machine: 'PENTAGON' }, true);
    expect(files.length).toBe(3);
    expect(files.map((x) => x.name)).toEqual(['Plink C-4.wav', 'Plink C#4.wav', 'Plink D-4.wav']);
    const b = files[0].bytes;
    expect(files[0].ok).toBe(true);
    expect(tag(b, 0)).toBe('RIFF');
    expect(tag(b, 8)).toBe('WAVE');
    const v = view(b);
    expect(v.getUint16(22, true)).toBe(2);
    expect(v.getUint32(24, true)).toBe(44100);
    expect(v.getUint16(34, true)).toBe(16);
    const samples = Math.round(model.fileFrames(fall, { length: 0.5, machine: 'PENTAGON' }) * 44100 / core.frameRate('PENTAGON'));
    let dataAt = 12;
    while (tag(b, dataAt) !== 'data') dataAt += 8 + v.getUint32(dataAt + 4, true);
    expect(v.getUint32(dataAt + 4, true)).toBe(samples * 4);
  });
  it('holds the sound as much on the left as on the right', () => {
    load('src/formats/wav.js');
    const r = model.write(hold, 60, { length: 0.5 }, false);
    const v = view(r.bytes);
    let dataAt = 12;
    while (tag(r.bytes, dataAt) !== 'data') dataAt += 8 + v.getUint32(dataAt + 4, true);
    let diff = 0, loud = 0;
    for (let i = 0; i < 2000; i++) {
      const l = v.getInt16(dataAt + 8 + i * 4, true), rr = v.getInt16(dataAt + 8 + i * 4 + 2, true);
      diff = Math.max(diff, Math.abs(l - rr));
      loud = Math.max(loud, Math.abs(l));
    }
    expect(loud).toBeGreaterThan(100);
    expect(diff).toBeLessThanOrEqual(Math.ceil(loud * 0.02));
  });
});
