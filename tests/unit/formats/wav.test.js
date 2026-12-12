// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-007, ENG-007. Spec: docs/04-file-formats.md, "WAV". The WAV
// writer: exact header bytes, the samples against the offline renderer,
// every sample size, mono and stereo, loops, the fade, bad input, and
// agreement with an independent reader where one is installed.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { readFileSync, writeFileSync, mkdtempSync, rmSync } = require('node:fs');
const { spawnSync } = require('node:child_process');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { randomFrames, toneFrame } = require('../../helpers/frames.js');
load('src/formats/psg.js');
load('src/formats/pt3.js');
const App = load('src/formats/wav.js');
const { exportWAV, exportWAVChips, encodeWAV, writeWAV, readPSG, importPT3 } = App.formats;
const { renderOffline, renderOfflineChips } = App.engine;
const { sequenceSong } = App.core;

const ascii = (text) => Array.from(text, (c) => c.charCodeAt(0));
const le32 = (v) => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
const le16 = (v) => [v & 255, (v >> 8) & 255];
const base = { clock: 1773400, rate: 50, chipType: 'AY' };
// A sample as a whole number: to the nearest step, halves away from zero.
const q = (v, scale = 32767) => (v < 0 ? -Math.round(-v * scale) : Math.round(v * scale));

// Reads a WAV file's parts by hand: -> { format: {...}, fact, data: DataView, order }
function parts(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (at) => String.fromCharCode(...bytes.slice(at, at + 4));
  const out = { riff: tag(0), size: view.getUint32(4, true), wave: tag(8), order: [] };
  for (let at = 12; at + 8 <= bytes.length;) {
    const id = tag(at);
    const size = view.getUint32(at + 4, true);
    out.order.push(id);
    if (id === 'fmt ') {
      out.format = {
        size, tag: view.getUint16(at + 8, true), channels: view.getUint16(at + 10, true), sampleRate: view.getUint32(at + 12, true),
        byteRate: view.getUint32(at + 16, true), blockAlign: view.getUint16(at + 20, true), bits: view.getUint16(at + 22, true),
      };
    } else if (id === 'fact') out.fact = view.getUint32(at + 8, true);
    else if (id === 'data') { out.data = new DataView(bytes.buffer, bytes.byteOffset + at + 8, size); out.dataAt = at + 8; }
    at += 8 + size + (size & 1);
    out.end = at;
  }
  return out;
}
const int24 = (view, at) => { const v = view.getUint8(at) | (view.getUint8(at + 1) << 8) | (view.getUint8(at + 2) << 16); return v & 0x800000 ? v - 0x1000000 : v; };

describe('the file', () => {
  it('has exactly this header: 16 bits, two channels, 44,100 a second unless asked otherwise', () => {
    const r = exportWAV([toneFrame(252), toneFrame(200)], base);
    expect(r).toMatchObject({ ok: true, sampleRate: 44100, channels: 2, bits: 16, samples: 1764, seconds: 0.04, clipped: 0, warnings: [] });
    const dataBytes = 1764 * 4;
    expect(r.bytes.length).toBe(44 + dataBytes);
    expect(Array.from(r.bytes.slice(0, 44))).toEqual([
      ...ascii('RIFF'), ...le32(36 + dataBytes), ...ascii('WAVE'),
      ...ascii('fmt '), ...le32(16),
      ...le16(1),                       // whole numbers
      ...le16(2),                       // channels
      ...le32(44100),
      ...le32(44100 * 4),               // bytes a second
      ...le16(4),                       // bytes for one sample of both channels
      ...le16(16),
      ...ascii('data'), ...le32(dataBytes),
    ]);
  });

  it('gives the same bytes every time: no noise is added, nothing about the PC', () => {
    const frames = randomFrames(30, 4);
    expect(Buffer.compare(Buffer.from(writeWAV(frames, base)), Buffer.from(writeWAV(frames, base)))).toBe(0);
  });

  it('holds exactly what the offline renderer gives, left then right, to the nearest step of 1/32,767', () => {
    const frames = randomFrames(40, 8);
    const sound = renderOffline(frames, { ...base, sampleRate: 44100 });
    const p = parts(writeWAV(frames, base));
    expect(p.data.byteLength).toBe(sound.left.length * 4);
    let wrong = 0;
    for (let i = 0; i < sound.left.length; i++) {
      if (p.data.getInt16(i * 4, true) !== q(sound.left[i])) wrong += 1;
      if (p.data.getInt16(i * 4 + 2, true) !== q(sound.right[i])) wrong += 1;
    }
    expect(wrong).toBe(0);
  });

  it('as fractions it is the renderer\'s output bit for bit, with the longer header that form needs', () => {
    const frames = randomFrames(40, 9);
    const sound = renderOffline(frames, { ...base, sampleRate: 48000 });
    const r = exportWAV(frames, { ...base, sampleRate: 48000, bits: 'float' });
    expect(r.bits).toBe('float');
    const n = sound.left.length;
    expect(Array.from(r.bytes.slice(0, 58))).toEqual([
      ...ascii('RIFF'), ...le32(50 + n * 8), ...ascii('WAVE'),
      ...ascii('fmt '), ...le32(18), ...le16(3), ...le16(2), ...le32(48000), ...le32(48000 * 8), ...le16(8), ...le16(32), ...le16(0),
      ...ascii('fact'), ...le32(4), ...le32(n),
      ...ascii('data'), ...le32(n * 8),
    ]);
    const p = parts(r.bytes);
    let wrong = 0;
    for (let i = 0; i < n; i++) {
      if (p.data.getFloat32(i * 8, true) !== sound.left[i]) wrong += 1;
      if (p.data.getFloat32(i * 8 + 4, true) !== sound.right[i]) wrong += 1;
    }
    expect(wrong).toBe(0);
    expect(r.peak).toBe(Math.max(...Array.from(sound.left, Math.abs), ...Array.from(sound.right, Math.abs)));
  });

  it('24 bits: three bytes a sample, low byte first, to the nearest step of 1/8,388,607', () => {
    const frames = randomFrames(20, 10);
    const sound = renderOffline(frames, { ...base, sampleRate: 44100 });
    const r = exportWAV(frames, { ...base, bits: 24 });
    const p = parts(r.bytes);
    expect(p.format).toEqual({ size: 16, tag: 1, channels: 2, sampleRate: 44100, byteRate: 44100 * 6, blockAlign: 6, bits: 24 });
    let wrong = 0;
    let negative = 0;
    for (let i = 0; i < sound.left.length; i++) {
      const v = int24(p.data, i * 6);
      if (v < 0) negative += 1;
      if (v !== q(sound.left[i], 8388607)) wrong += 1;
      if (int24(p.data, i * 6 + 3) !== q(sound.right[i], 8388607)) wrong += 1;
    }
    expect(wrong).toBe(0);
    expect(negative).toBeGreaterThan(100);
  });

  it('mono is one channel, and it is the renderer\'s mono', () => {
    const frames = randomFrames(20, 11);
    const sound = renderOffline(frames, { ...base, sampleRate: 44100, stereo: 'MONO' });
    const r = exportWAV(frames, { ...base, stereo: 'MONO' });
    expect(r.channels).toBe(1);
    const p = parts(r.bytes);
    expect(p.format).toMatchObject({ channels: 1, byteRate: 88200, blockAlign: 2 });
    expect(p.data.byteLength).toBe(sound.left.length * 2);
    let wrong = 0;
    for (let i = 0; i < sound.left.length; i++) if (p.data.getInt16(i * 2, true) !== q(sound.left[i])) wrong += 1;
    expect(wrong).toBe(0);
  });

  it('stereo layout and width are the renderer\'s: ABC and a narrower width change the file the same way', () => {
    const frames = randomFrames(10, 12);
    for (const o of [{ stereo: 'ABC' }, { stereoWidth: 0.4 }, { chipType: 'YM' }, { clock: 1750000 }, { rate: 48.83 }]) {
      const sound = renderOffline(frames, { ...base, sampleRate: 44100, ...o });
      const p = parts(writeWAV(frames, { ...base, ...o }));
      expect(p.data.byteLength, JSON.stringify(o)).toBe(sound.left.length * 4);
      let wrong = 0;
      for (let i = 0; i < sound.left.length; i++) {
        if (p.data.getInt16(i * 4, true) !== q(sound.left[i])) wrong += 1;
        if (p.data.getInt16(i * 4 + 2, true) !== q(sound.right[i])) wrong += 1;
      }
      expect(wrong, JSON.stringify(o)).toBe(0);
    }
    expect(Buffer.compare(Buffer.from(writeWAV(frames, base)), Buffer.from(writeWAV(frames, { ...base, stereo: 'ABC' })))).not.toBe(0);
  });

  it('a new song, a song read from a PT3 file and the engine all have the same default spread: ACB', () => {
    expect(App.core.createSong().target.stereo).toBe('ACB');
    expect(App.engine.DEFAULT_STEREO).toBe('ACB');
    expect(App.core.DEFAULT_STEREO).toBe('ACB');
    expect(importPT3(readFileSync('tests/golden/pt3/moonlight.pt3')).song.target.stereo).toBe('ACB');
  });

  it('a song longer than one second of work is the same as the renderer\'s, across the joins', () => {
    // The file is made a second of sound at a time; 130 frames is 2.6 s.
    const frames = randomFrames(130, 13);
    const sound = renderOffline(frames, { ...base, sampleRate: 44100 });
    const p = parts(writeWAV(frames, base));
    expect(sound.left.length).toBe(114660);
    let wrong = 0;
    for (let i = 0; i < sound.left.length; i++) if (p.data.getInt16(i * 4, true) !== q(sound.left[i])) wrong += 1;
    expect(wrong).toBe(0);
  });

  it('more than one chip is mixed as the renderer mixes them', () => {
    const a = randomFrames(15, 14);
    const b = randomFrames(15, 15);
    const sound = renderOfflineChips([a, b], { ...base, sampleRate: 44100, chipType: ['AY', 'YM'] });
    const p = parts(exportWAVChips([a, b], { ...base, chipType: ['AY', 'YM'] }).bytes);
    let wrong = 0;
    for (let i = 0; i < sound.left.length; i++) if (p.data.getInt16(i * 4, true) !== q(sound.left[i])) wrong += 1;
    expect(wrong).toBe(0);
  });

  it('a part with an odd number of bytes gets one zero byte after it, counted in the file size but not the part\'s', () => {
    const r = exportWAV([toneFrame(252)], { ...base, sampleRate: 44150, bits: 24, stereo: 'MONO' });   // 883 samples of 3 bytes
    expect(r.samples).toBe(883);
    const p = parts(r.bytes);
    expect(p.data.byteLength).toBe(2649);
    expect(r.bytes.length).toBe(44 + 2650);
    expect(p.size).toBe(r.bytes.length - 8);
    expect(r.bytes[r.bytes.length - 1]).toBe(0);
    expect(p.end).toBe(r.bytes.length);
  });

  it('no frames at all is a header and no sound', () => {
    const r = exportWAV([], base);
    expect(r).toMatchObject({ ok: true, samples: 0, seconds: 0, peak: 0 });
    expect(r.bytes.length).toBe(44);
  });

  it('reports the loudest sample, and it is below full level for any song (the engine leaves room)', () => {
    const loud = Array.from({ length: 20 }, () => Uint8Array.from([252, 0, 200, 0, 126, 0, 0, 0x38, 15, 15, 15, 0, 0, 0xff]));
    const r = exportWAV(loud, base);
    expect(r.peak).toBeGreaterThan(0.1);
    expect(r.peak).toBeLessThan(1);
    expect(r.clipped).toBe(0);
  });
});

describe('loops and the fade', () => {
  const frames = randomFrames(60, 20);

  it('with no loop asked for the song plays once', () => {
    expect(exportWAV(frames, { ...base, loopFrame: 20 }).samples).toBe(60 * 882);
  });

  it('playing the loop again adds the part from the loop frame to the end, as live playback would play it', () => {
    const r = exportWAV(frames, { ...base, loopFrame: 20, loops: 2 });
    expect(r.samples).toBe((60 + 2 * 40) * 882);
    // The same frames laid end to end and rendered in one go.
    const laid = [...frames, ...frames.slice(20), ...frames.slice(20)];
    const sound = renderOffline(laid, { ...base, sampleRate: 44100 });
    const p = parts(r.bytes);
    let wrong = 0;
    for (let i = 0; i < sound.left.length; i++) {
      if (p.data.getInt16(i * 4, true) !== q(sound.left[i])) wrong += 1;
      if (p.data.getInt16(i * 4 + 2, true) !== q(sound.right[i])) wrong += 1;
    }
    expect(wrong).toBe(0);
  });

  it('a loop at a rate that does not divide the sample rate is placed from the start, so it does not drift', () => {
    const r = exportWAV(frames, { ...base, rate: 48.83, loopFrame: 0, loops: 9 });
    expect(r.samples).toBe(Math.round(600 * 44100 / 48.83));
  });

  it('the fade is a straight line to silence over the last seconds asked for, and touches nothing before', () => {
    const steady = Array.from({ length: 100 }, () => toneFrame(252));
    const plain = parts(exportWAV(steady, { ...base, bits: 'float', stereo: 'MONO' }).bytes).data;
    const faded = parts(exportWAV(steady, { ...base, bits: 'float', stereo: 'MONO', fadeSeconds: 0.5 }).bytes).data;
    const total = 100 * 882;
    const fade = 22050;
    let wrong = 0;
    for (let i = 0; i < total; i++) {
      const s = i - (total - fade);
      const want = s < 0 ? plain.getFloat32(i * 4, true) : Math.fround(plain.getFloat32(i * 4, true) * ((fade - s - 1) / fade));
      if (faded.getFloat32(i * 4, true) !== want) wrong += 1;
    }
    expect(wrong).toBe(0);
    expect(faded.getFloat32((total - 1) * 4, true)).toBe(0);                 // the last sample is silent
    expect(faded.getFloat32((total - fade - 1) * 4, true)).toBe(plain.getFloat32((total - fade - 1) * 4, true));
  });

  it('a fade longer than the music fades the whole of it', () => {
    const r = exportWAV([toneFrame(252), toneFrame(252)], { ...base, fadeSeconds: 10 });
    expect(r.samples).toBe(1764);
    expect(r.peak).toBeLessThan(exportWAV([toneFrame(252), toneFrame(252)], base).peak);
  });
});

describe('sound already made', () => {
  it('encodeWAV writes samples as they are: one channel or two', () => {
    const left = Float32Array.from([0, 0.5, -0.5, 1, -1]);
    const right = Float32Array.from([1, 0, 0, 0, 0.25]);
    const mono = encodeWAV({ left, sampleRate: 8000 });
    expect(mono).toMatchObject({ ok: true, channels: 1, samples: 5, peak: 1, clipped: 0 });
    const m = parts(mono.bytes);
    expect([0, 1, 2, 3, 4].map((i) => m.data.getInt16(i * 2, true))).toEqual([0, 16384, -16384, 32767, -32767]);
    const stereo = parts(encodeWAV({ left, right, sampleRate: 8000 }).bytes);
    expect(stereo.format).toMatchObject({ channels: 2, sampleRate: 8000 });
    expect([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => stereo.data.getInt16(i * 2, true))).toEqual([0, 32767, 16384, 0, -16384, 0, 32767, 0, -32767, 8192]);
  });

  it('a sample beyond full level is held there, counted, and reported', () => {
    const r = encodeWAV({ left: Float32Array.from([1.5, -2, 0.1]), sampleRate: 8000 });
    const p = parts(r.bytes);
    expect([0, 1, 2].map((i) => p.data.getInt16(i * 2, true))).toEqual([32767, -32767, 3277]);
    expect(r.clipped).toBe(2);
    expect(r.peak).toBe(2);
    expect(r.warnings).toEqual(['2 samples were louder than the file can hold and are held at full level.']);
    expect(encodeWAV({ left: Float32Array.from([1.5]), sampleRate: 8000 }).warnings).toEqual(['1 sample was louder than the file can hold and is held at full level.']);
    // As fractions nothing is held back.
    const f = encodeWAV({ left: Float32Array.from([1.5]), sampleRate: 8000 }, { bits: 'float' });
    expect(parts(f.bytes).data.getFloat32(0, true)).toBe(1.5);
    expect(f.clipped).toBe(0);
  });

  it('refuses what cannot be written', () => {
    expect(encodeWAV(null).ok).toBe(false);
    expect(encodeWAV({ left: new Float32Array(2), right: new Float32Array(3), sampleRate: 8000 }).error).toBe('The left and right sides are not the same length.');
    expect(encodeWAV({ left: new Float32Array(2), sampleRate: 44100.5 }).ok).toBe(false);
    expect(encodeWAV({ left: new Float32Array(2), sampleRate: 8000 }, { bits: 8 }).ok).toBe(false);
  });
});

describe('bad input', () => {
  const one = [toneFrame(252)];
  it('is refused with the reason, and never throws', () => {
    expect(exportWAV(null, base)).toEqual({ ok: false, error: 'There are no register frames to write.' });
    expect(exportWAV([[1, 2, 3]], base).error).toBe('Frame 0 does not hold 14 register values.');
    expect(exportWAVChips([one, []], base).error).toBe('Every chip needs the same number of frames.');
    expect(exportWAVChips([], base).ok).toBe(false);
    expect(exportWAV(one, { ...base, bits: 8 }).error).toBe('A WAV file is written with 16 or 24 bits a sample, or as fractions ("float").');
    expect(exportWAV(one, { ...base, sampleRate: 0 }).ok).toBe(false);
    expect(exportWAV(one, { ...base, sampleRate: 44100.5 }).ok).toBe(false);
    expect(exportWAV(one, { ...base, rate: 0 }).error).toBe('The player rate must be above zero.');
    expect(exportWAV(one, { ...base, loops: 1 }).error).toBe('The music has no loop to play again.');
    expect(exportWAV(one, { ...base, loopFrame: 1, loops: 1 }).error).toBe('The loop frame must be one of the frames of the music.');
    expect(exportWAV(one, { ...base, loopFrame: 0, loops: 1.5 }).ok).toBe(false);
    expect(exportWAV(one, { ...base, loopFrame: 0, loops: -1 }).ok).toBe(false);
    expect(exportWAV(one, { ...base, fadeSeconds: -1 }).ok).toBe(false);
    expect(exportWAV(one, { ...base, stereo: 'WIDE' }).error).toContain('stereo must be ABC, ACB or MONO');
    expect(exportWAV(one, { ...base, chipType: 'SID' }).ok).toBe(false);
    expect(exportWAV(one, { ...base, clock: 0 }).ok).toBe(false);
    // A sample rate the chip cannot be made at.
    expect(exportWAV(one, { ...base, sampleRate: 4000 }).error).toBe('The sound cannot be made: sampleRate is too low for this clock.');
    expect(() => writeWAV([[1, 2, 3]], base)).toThrow('14 register values');
  });

  it('a file that would pass 4 GB is refused before any memory is taken', () => {
    // 7 hours at 16-bit stereo: 4.44 GB [C: 7 x 3600 x 176,400]. Asked for as loops of one frame.
    const r = exportWAV(one, { ...base, loopFrame: 0, loops: 7 * 3600 * 50 });
    expect(r).toEqual({ ok: false, error: 'The sound is too long for one WAV file (more than 4 GB).' });
  });

  it('with nothing asked for: the 128K clock and its real frame rate (ENG-011), AY, 44,100 samples a second', () => {
    const frames = randomFrames(5, 30);
    expect(Buffer.compare(Buffer.from(writeWAV(frames)), Buffer.from(writeWAV(frames, { clock: 1773400, rate: 3546900 / 70908, chipType: 'AY', sampleRate: 44100, bits: 16, stereo: 'ACB' })))).toBe(0);
  });
});

describe('whole songs', () => {
  it('a fixture song as a reference player recorded it becomes sound of the right length, not silent', () => {
    const recorded = readPSG(readFileSync('tests/golden/fixtures/tones.psg'));
    const r = exportWAV(recorded, base);
    expect(r.samples).toBe(recorded.length * 882);
    expect(r.peak).toBeGreaterThan(0.05);
    expect(r.clipped).toBe(0);
  });

  it('a real PT3 song: imported, sequenced and written, it is what the offline renderer gives', () => {
    // A PT3 file is set on the Pentagon; on the 128K it keeps its tempo
    // (core.onMachine, EDT-020).
    const song = App.core.onMachine(importPT3(readFileSync('tests/golden/pt3/under_the_sun.pt3')).song, 'ZX128');
    const frames = sequenceSong(song).frames.slice(0, 1500);
    // At the 128K's real frame rate (ENG-011), 1500 frames are 29.987 s:
    // [C: 1500 x 70,908 / 3,546,900 = 29.98731 s; x 44,100 = 1,322,440 samples]
    const o = App.core.soundOf(song);
    const sound = renderOffline(frames, { ...o, sampleRate: 44100 });
    const r = exportWAV(frames, o);
    expect(r).toMatchObject({ samples: 1322440, clipped: 0 });
    expect(r.seconds).toBeCloseTo(29.98731, 4);
    const p = parts(r.bytes);
    let wrong = 0;
    for (let i = 0; i < sound.left.length; i++) {
      if (p.data.getInt16(i * 4, true) !== q(sound.left[i])) wrong += 1;
      if (p.data.getInt16(i * 4 + 2, true) !== q(sound.right[i])) wrong += 1;
    }
    expect(wrong).toBe(0);
  });
});

// An independent program, where one is installed: Python's standard WAV
// reader. It is not needed to run the app or the other tests.
const PYTHON = ['python', 'python3'].find((p) => {
  try { return spawnSync(p, ['-c', 'import wave'], { timeout: 20000 }).status === 0; } catch { return false; }
});
const SCRIPT = [
  'import wave, sys, hashlib, json',
  'w = wave.open(sys.argv[1], "rb")',
  'd = w.readframes(w.getnframes())',
  'print(json.dumps([w.getnchannels(), w.getsampwidth(), w.getframerate(), w.getnframes(), w.getcomptype(), len(d), hashlib.sha256(d).hexdigest()]))',
].join('\n');

describe.skipIf(!PYTHON)('agreement with an independent reader (Python\'s wave)', () => {
  const read = (bytes) => {
    const dir = mkdtempSync(join(tmpdir(), 'wav-check-'));
    try {
      const path = join(dir, 'a.wav');
      writeFileSync(path, bytes);
      const r = spawnSync(PYTHON, ['-I', '-c', SCRIPT, path], { encoding: 'utf8' });
      return r.status === 0 ? JSON.parse(r.stdout) : { failed: r.stderr };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };
  const { createHash } = require('node:crypto');
  const frames = randomFrames(60, 40);

  for (const [what, options, channels, width] of [
    ['16 bits, stereo', {}, 2, 2],
    ['16 bits, mono', { stereo: 'MONO' }, 1, 2],
    ['24 bits, stereo', { bits: 24 }, 2, 3],
    ['24 bits, mono, an odd number of bytes', { bits: 24, stereo: 'MONO', sampleRate: 44150 }, 1, 3],
    ['48,000 a second', { sampleRate: 48000 }, 2, 2],
    ['a loop played twice more, with a fade', { loopFrame: 10, loops: 2, fadeSeconds: 1 }, 2, 2],
  ]) {
    it(`it reads ${what}: the same channels, sample size, rate, length and sample bytes`, () => {
      // One frame less for the odd case, so the sample bytes come to an odd number.
      const r = exportWAV(what.includes('odd') ? frames.slice(1) : frames, { ...base, ...options });
      if (what.includes('odd')) expect((r.samples * 3) % 2).toBe(1);
      const p = parts(r.bytes);
      const data = r.bytes.slice(p.dataAt, p.dataAt + p.data.byteLength);
      expect(read(r.bytes)).toEqual([channels, width, r.sampleRate, r.samples, 'NONE', data.length, createHash('sha256').update(data).digest('hex')]);
    });
  }
});

// ---- written in a render thread (src/engine/threads.js) ----
// The writing is the same text in the page and in a thread: the file made
// in a thread is the page's, byte for byte, in every form.
describe('the file made in a render thread', () => {
  const { fakeWindow, threadAlone } = require('../../helpers/fake-threads.js');
  const F = App.formats;
  const frames = randomFrames(180, 7);
  const two = [randomFrames(120, 11), randomFrames(120, 12)];
  const cases = [
    ['16 bits, stereo', [frames], base],
    ['24 bits', [frames], Object.assign({ bits: 24 }, base)],
    ['as fractions', [frames], Object.assign({ bits: 'float' }, base)],
    ['mono', [frames], Object.assign({ stereo: 'MONO' }, base)],
    ['ABC at half width, 48,000 a second', [frames], Object.assign({ stereo: 'ABC', stereoWidth: 0.5, sampleRate: 48000 }, base)],
    ['the loop once more and a fade', [frames], Object.assign({ loopFrame: 60, loops: 1, fadeSeconds: 1.5 }, base)],
    ['two chips', two, Object.assign({ chipType: ['AY', 'YM'] }, base)]
  ];

  it('the writing text runs alone and gives the page\'s bytes', async () => {
    const job = threadAlone(App.engine.threadText(F.WAV_WORK));
    for (const [what, chips, o] of cases) {
      const page = exportWAVChips(chips, o);
      const plan = F.wavPlan(chips, o);
      expect(plan.ok, what).toBe(true);
      const got = await job(plan.plan);
      expect(got.bytes, what).toEqual(page.bytes);
      expect([got.peak, got.clipped], what).toEqual([page.peak, page.clipped]);
    }
  });

  it('exportWAVChipsInThreads gives what exportWAVChips gives, in a thread', async () => {
    for (const [what, chips, o] of cases) {
      const f = fakeWindow({ cpus: 4 });
      const got = await F.exportWAVChipsInThreads(chips, o, { window: f.window });
      expect(got, what).toEqual(exportWAVChips(chips, o));
      expect(f.started.length, what).toBe(1);
    }
  });

  it('where no thread will start the page writes it; a file that cannot be made is refused as before, with no thread', async () => {
    const f = fakeWindow({ refuse: ['blob', 'data'] });
    expect(await F.exportWAVChipsInThreads([frames], base, { window: f.window })).toEqual(exportWAVChips([frames], base));
    const g = fakeWindow({ cpus: 4 });
    for (const o of [Object.assign({ bits: 12 }, base), Object.assign({ loops: 1 }, base), Object.assign({ sampleRate: 8000 }, base)]) {
      const want = exportWAVChips([frames], o);
      expect(want.ok).toBe(false);
      expect(await F.exportWAVChipsInThreads([frames], o, { window: g.window })).toEqual(want);
    }
    expect(await F.exportWAVChipsInThreads([], base, { window: g.window })).toEqual(exportWAVChips([], base));
    expect(g.started.length).toBe(0);
  });
});
