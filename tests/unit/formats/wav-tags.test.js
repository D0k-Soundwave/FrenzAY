// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-023, FMT-007. WAV tags: the song's title and author written as
// the file's INFO list (INAM and IART) after the samples, in every sample
// size, without changing the samples or the header's own parts.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { randomFrames } = require('../../helpers/frames.js');
const App = load('src/formats/wav.js');
const { exportWAV, encodeWAV } = App.formats;

const base = { clock: 1773400, rate: 50, chipType: 'AY' };
const frames = () => randomFrames(7, 20);

// The parts of a WAV file after "WAVE": [{ id, at, size }].
function chunks(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out = [];
  for (let at = 12; at + 8 <= bytes.length;) {
    const id = String.fromCharCode(...bytes.slice(at, at + 4));
    const size = view.getUint32(at + 4, true);
    out.push({ id, at: at + 8, size });
    at += 8 + size + (size & 1);
  }
  return out;
}
const text = (bytes, c) => Buffer.from(bytes.slice(c.at, c.at + c.size)).toString('utf8').replace(/\0+$/, '');
function info(bytes) {
  const list = chunks(bytes).find((c) => c.id === 'LIST');
  if (!list) return null;
  expect(String.fromCharCode(...bytes.slice(list.at, list.at + 4))).toBe('INFO');
  const sub = {};
  for (let at = list.at + 4; at + 8 <= list.at + list.size;) {
    const id = String.fromCharCode(...bytes.slice(at, at + 4));
    const size = new DataView(bytes.buffer, bytes.byteOffset).getUint32(at + 4, true);
    sub[id] = text(bytes, { at: at + 8, size });
    at += 8 + size + (size & 1);
  }
  return sub;
}

describe('WAV tags', () => {
  it('a title and an author become INAM and IART in a LIST part after the samples', () => {
    const r = exportWAV(frames(), { ...base, tags: { title: 'Neon Harbour', author: 'D0k' } });
    expect(r.ok).toBe(true);
    expect(info(r.bytes)).toEqual({ INAM: 'Neon Harbour', IART: 'D0k' });
    expect(chunks(r.bytes).map((c) => c.id)).toEqual(['fmt ', 'data', 'LIST']);
  });

  it('the file is the same as one with no tags, apart from the list at the end and the size in the first part', () => {
    const plain = exportWAV(frames(), base).bytes;
    const tagged = exportWAV(frames(), { ...base, tags: { title: 'A tune' } }).bytes;
    const list = chunks(tagged).find((c) => c.id === 'LIST');
    expect(Array.from(tagged.slice(44, 44 + (plain.length - 44)))).toEqual(Array.from(plain.slice(44)));
    expect(tagged.length).toBe(plain.length + 8 + list.size + (list.size & 1));
    expect(new DataView(tagged.buffer, tagged.byteOffset).getUint32(4, true)).toBe(tagged.length - 8);
  });

  it('text is written as UTF-8, whole and even in length', () => {
    const r = exportWAV(frames(), { ...base, tags: { title: 'Café ♫', author: 'x' } });
    expect(info(r.bytes).INAM).toBe('Café ♫');
    expect(r.bytes.length % 2).toBe(0);
  });

  it('an empty tag is left out, and no tags at all gives no list', () => {
    expect(info(exportWAV(frames(), { ...base, tags: { title: '', author: 'D0k' } }).bytes)).toEqual({ IART: 'D0k' });
    expect(info(exportWAV(frames(), { ...base, tags: { title: '  ', author: '' } }).bytes)).toBe(null);
    expect(info(exportWAV(frames(), base).bytes)).toBe(null);
  });

  it('every sample size takes them, the fractions too', () => {
    for (const bits of [16, 24, 'float']) {
      const r = exportWAV(frames(), { ...base, bits, tags: { title: 'T' } });
      expect(r.ok).toBe(true);
      expect(info(r.bytes)).toEqual({ INAM: 'T' });
    }
  });

  it('encoding samples already made takes them too', () => {
    const r = encodeWAV({ left: new Float32Array(10), right: new Float32Array(10), sampleRate: 44100 }, { tags: { author: 'D0k' } });
    expect(info(r.bytes)).toEqual({ IART: 'D0k' });
  });

  it('control characters in a tag become spaces', () => {
    const r = exportWAV(frames(), { ...base, tags: { title: 'a\nb\u0000c' } });
    expect(info(r.bytes).INAM).toBe('a b c');
  });
});
