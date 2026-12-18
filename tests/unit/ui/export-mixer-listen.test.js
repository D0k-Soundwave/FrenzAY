// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-004, UIX-026, FMT-007, FMT-027. Mute and solo change what is heard, so the WAV and the
// stems follow every mute and solo: the Pro mixer's channels, noise and buzz (the listening mask)
// and the virtual channel's track, as well as the parts; every other file holds the song as written.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');

const App = load('src/ui/export-model.js');
load('src/core/virtual.js');
load('src/formats/stems.js');
const model = App.ui.exportModel;
const core = App.core;

const held = (note) => ({ note: note, sample: 0, volume: 15 });
// A, B and C each hold a note; a virtual note on row 2 lands on B once B is free.
function trio() {
  const s = core.createSong({ title: 'Trio', rows: 16, speed: 2 });
  const p = s.patterns[0];
  p.channels['1A'][0] = held(48);
  p.channels['1B'][0] = held(52);
  p.channels['1B'][1] = { note: 'off' };
  p.channels['1C'][0] = held(55);
  return s;
}
function withVirtual() {
  const s = trio();
  core.ensureVirtualList(s.patterns[0])[2] = held(60);
  return s;
}
const choice = (files, by) => model.cleanChoice({ target: 'ZX128', files, own: true, stems: by, wav: { bits: 16, loop: 'once' } });
const bytesOf = (made, id) => made.files.find((f) => f.id === id).bytes;
const stemOf = (made, end) => made.files.find((f) => f.name.endsWith('-' + end + '.wav')).bytes;
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const mask = (o) => Object.assign({ mute: [false, false, false], solo: [false, false, false], muteNoise: false, soloNoise: false, muteEnvelope: false, soloEnvelope: false }, o);
// The sound of a WAV: its data chunk, all zero when nothing is heard.
function silent(bytes) {
  const b = Buffer.from(bytes);
  const at = b.indexOf('data', 12, 'latin1');
  const size = b.readUInt32LE(at + 4);
  return b.subarray(at + 8, at + 8 + size).every((x) => x === 0);
}

describe('the Pro mixer\'s mute and solo in the WAV and the stems', () => {
  it('a channel muted in the mixer is not in the WAV; the PSG and the YM are the song as written', () => {
    const s = trio();
    const plain = model.makeFiles(s, choice(['wav', 'psg', 'ym']), { untitled: 'x' });
    const muted = model.makeFiles(s, choice(['wav', 'psg', 'ym']), { untitled: 'x', mask: mask({ mute: [false, true, false] }) });
    expect(muted.errors).toEqual([]);
    expect(same(bytesOf(muted, 'wav'), bytesOf(plain, 'wav'))).toBe(false);
    expect(same(bytesOf(muted, 'psg'), bytesOf(plain, 'psg'))).toBe(true);
    expect(same(bytesOf(muted, 'ym'), bytesOf(plain, 'ym'))).toBe(true);
  });

  it('A on solo makes the same WAV as B and C muted', () => {
    const s = trio();
    const solo = model.makeFiles(s, choice(['wav']), { untitled: 'x', mask: mask({ solo: [true, false, false] }) });
    const mutes = model.makeFiles(s, choice(['wav']), { untitled: 'x', mask: mask({ mute: [false, true, true] }) });
    expect(same(bytesOf(solo, 'wav'), bytesOf(mutes, 'wav'))).toBe(true);
  });

  it('stems by channel: the muted channel\'s stem is silent, the others are as before', () => {
    const s = trio();
    const c = choice(['stems'], 'channel');
    const plain = model.makeFiles(s, c, { untitled: 'x' });
    const muted = model.makeFiles(s, c, { untitled: 'x', mask: mask({ mute: [false, true, false] }) });
    expect(silent(stemOf(plain, 'b'))).toBe(false);
    expect(silent(stemOf(muted, 'b'))).toBe(true);
    expect(same(stemOf(muted, 'a'), stemOf(plain, 'a'))).toBe(true);
    expect(same(stemOf(muted, 'c'), stemOf(plain, 'c'))).toBe(true);
  });

  it('no mask, or one with nothing on, makes the same WAV', () => {
    const s = trio();
    const plain = model.makeFiles(s, choice(['wav']), { untitled: 'x' });
    const none = model.makeFiles(s, choice(['wav']), { untitled: 'x', mask: mask({}) });
    expect(same(bytesOf(none, 'wav'), bytesOf(plain, 'wav'))).toBe(true);
  });
});

describe('the virtual channel\'s mute and solo in the WAV', () => {
  it('muted: the WAV is the song without its virtual notes; soloed: only them; other files whole', () => {
    const s = withVirtual();
    const bare = trio();
    const c = choice(['wav', 'psg']);
    const whole = model.makeFiles(s, c, { untitled: 'x' });
    const muted = model.makeFiles(s, c, { untitled: 'x', virtual: false });
    const soloed = model.makeFiles(s, c, { untitled: 'x', virtual: 'only' });
    const without = model.makeFiles(bare, c, { untitled: 'x' });
    expect(same(bytesOf(whole, 'wav'), bytesOf(without, 'wav'))).toBe(false);
    expect(same(bytesOf(muted, 'wav'), bytesOf(without, 'wav'))).toBe(true);
    expect(same(bytesOf(soloed, 'wav'), bytesOf(whole, 'wav'))).toBe(false);
    expect(same(bytesOf(soloed, 'wav'), bytesOf(muted, 'wav'))).toBe(false);
    expect(same(bytesOf(muted, 'psg'), bytesOf(whole, 'psg'))).toBe(true);
    expect(same(bytesOf(soloed, 'psg'), bytesOf(whole, 'psg'))).toBe(true);
  });
});

describe('every mute and solo in render threads and through run()', () => {
  const { fakeWindow } = require('../../helpers/fake-threads.js');
  it('makeFilesAsync makes what makeFiles makes with the mask and the virtual track', async () => {
    const s = withVirtual();
    for (const o of [{ mask: mask({ mute: [true, false, false] }) }, { virtual: 'only' }, { virtual: false, mask: mask({ solo: [false, false, true] }) }]) {
      const c = choice(['wav', 'stems'], 'channel');
      const f = fakeWindow({ cpus: 8 });
      const got = await model.makeFilesAsync(s, c, Object.assign({ untitled: 'x', window: f.window }, o));
      expect(got).toEqual(model.makeFiles(s, c, Object.assign({ untitled: 'x' }, o)));
    }
  });

  it('run() hands the mask and the virtual track to the files it makes', async () => {
    const s = trio();
    const saved = [];
    const adapter = {
      appInfo: () => ({ folders: false }),
      saveFile: (name, bytes) => { saved.push({ name, bytes }); return Promise.resolve({ ok: true, name }); },
      downloadFile: (name, bytes) => { saved.push({ name, bytes }); return Promise.resolve({ ok: true, name }); },
    };
    const o = { untitled: 'x', view: 'pro', adapter, tell: () => {}, pause: () => Promise.resolve(), mask: mask({ mute: [false, true, false] }) };
    await model.run(s, choice(['wav']), o);
    const want = model.makeFiles(s, choice(['wav']), { untitled: 'x', mask: o.mask });
    expect(saved.length > 0).toBe(true);
    const plain = model.makeFiles(s, choice(['wav']), { untitled: 'x' });
    expect(same(saved[saved.length - 1].bytes, bytesOf(want, 'wav'))).toBe(true);
    expect(same(saved[saved.length - 1].bytes, bytesOf(plain, 'wav'))).toBe(false);
  });
});
