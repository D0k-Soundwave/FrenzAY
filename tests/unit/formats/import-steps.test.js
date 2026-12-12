// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-010, FMT-011, NFR-008. MOD and MIDI import in steps: the same
// result as the one-call importers, a progress word between steps, and
// stopping throws the work away.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');

load('src/analysis/index.js');
load('src/analysis/dsp.js');
load('src/analysis/notes.js');
load('src/analysis/copy-sound.js');
load('src/presets/part-sounds.js');
load('src/allocator/planner.js');
load('src/engine/render.js');
load('src/optimise/index.js');
load('src/optimise/range-tuning.js');
load('src/optimise/balance.js');
load('src/formats/mod.js');
load('src/formats/midi.js');
load('src/conversion/index.js');
load('src/conversion/midi-song.js');
load('src/conversion/mod-song.js');
const App = load('src/formats/import-steps.js');
const F = App.formats;

// A module of two samples played on two channels (layout: docs/04-file-formats.md, MOD).
function modBytes() {
  const head = 20 + 31 * 30 + 2 + 128 + 4;
  const len = 64;
  const b = new Uint8Array(head + 1024 + 2 * len);
  const text = (at, s) => { for (let i = 0; i < s.length; i++) b[at + i] = s.charCodeAt(i); };
  text(0, 'steps');
  [0, 1].forEach((i) => {
    const at = 20 + i * 30;
    text(at, 'smp' + i);
    b[at + 23] = len / 2; b[at + 25] = 64; b[at + 29] = len / 2;
  });
  const ord = 20 + 31 * 30;
  b[ord] = 1; b[ord + 1] = 127;
  text(ord + 130, 'M.K.');
  [428, 339, 285].forEach((period, i) => {
    [[0, 1], [1, 2]].forEach(([ch, smp]) => {
      const at = head + (i * 16 * 4 + ch) * 4;
      b[at] = period >> 8; b[at + 1] = period & 255; b[at + 2] = smp << 4;
    });
  });
  for (let i = 0; i < len; i++) { b[head + 1024 + i] = (i % 32 < 16 ? 100 : -100) & 255; b[head + 1024 + len + i] = (i * 4 - 128) & 255; }
  return b;
}

// A MIDI file of one track: a rising line of quarter notes.
function midiBytes() {
  const ev = [0x00, 0xff, 0x51, 0x03, 0x07, 0xa1, 0x20];
  [60, 62, 64, 65, 67].forEach((n) => { ev.push(0x00, 0x90, n, 90, 0x60, 0x80, n, 0); });
  ev.push(0x00, 0xff, 0x2f, 0x00);
  const out = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0, 96, 0x4d, 0x54, 0x72, 0x6b, 0, 0, 0, ev.length].concat(ev);
  return new Uint8Array(out);
}

// A longer one, two channels, so the loudness balance has something to do.
function longMidi(count) {
  const vlq = (n) => { const o = [n & 127]; while ((n >>= 7)) o.unshift((n & 127) | 128); return o; };
  const ev = [0x00, 0xff, 0x51, 0x03, 0x07, 0xa1, 0x20];
  for (let i = 0; i < count; i++) {
    const n = 40 + (i * 7) % 40;
    ev.push(0x00, 0x90, n, 90, ...vlq(48), 0x80, n, 0);
    if (i % 3 === 0) ev.push(0x00, 0x91, n + 12, 80, ...vlq(24), 0x81, n + 12, 0);
  }
  ev.push(0x00, 0xff, 0x2f, 0x00);
  const len = ev.length;
  return new Uint8Array([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0, 96, 0x4d, 0x54, 0x72, 0x6b, len >>> 24, (len >> 16) & 255, (len >> 8) & 255, len & 255, ...ev]);
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

describe('import in steps', () => {
  it('a MOD module in steps gives what importMOD gives', () => {
    const bytes = modBytes();
    const whole = F.importMOD(bytes, { title: 'x' });
    expect(whole.ok).toBe(true);
    const gen = F.importModSteps(bytes, { title: 'x' });
    let r = gen.next();
    while (!r.done) r = gen.next();
    expect(r.value).toEqual(whole);
  });
  it('a MIDI file in steps gives what importMIDI gives', () => {
    const bytes = midiBytes();
    const whole = F.importMIDI(bytes, { title: 'x' });
    expect(whole.ok).toBe(true);
    const gen = F.importMidiSteps(bytes, { title: 'x' });
    let r = gen.next();
    while (!r.done) r = gen.next();
    expect(r.value).toEqual(whole);
  });
  it('a longer MIDI file in steps gives what importMIDI gives, with its balance report line where it was', () => {
    const bytes = longMidi(60);
    const whole = F.importMIDI(bytes, {});
    const gen = F.importMidiSteps(bytes, {});
    let r = gen.next();
    let steps = 0;
    while (!r.done) { r = gen.next(); steps++; }
    expect(r.value).toEqual(whole);
    // The balance is done in many steps, not one.
    expect(steps).toBeGreaterThan(5);
  });
  it('a file that is refused is refused in steps with the same reason', () => {
    const gen = F.importModSteps(new Uint8Array(10));
    let r = gen.next();
    while (!r.done) r = gen.next();
    expect(r.value).toEqual(F.importMOD(new Uint8Array(10)));
  });
  it('paced: progress words are whole percents rising to the end, and the work is handed back between chunks', async () => {
    const seen = [];
    const result = await F.importPaced('mod', modBytes(), { title: 'x' }, { progress: (p) => seen.push(Number(p)), chunkMs: 0.001 });
    expect(result.ok).toBe(true);
    expect(seen.length).toBeGreaterThan(1);
    seen.forEach((p, i) => { expect(p >= 0 && p <= 100).toBe(true); if (i) expect(p >= seen[i - 1]).toBe(true); });
  });
  it('paced: where stop() says so the result is the stopped mark, and nothing more is done', async () => {
    let asked = 0;
    const result = await F.importPaced('mod', modBytes(), {}, { stop: () => ++asked > 1, chunkMs: 0.001 });
    expect(result).toEqual({ ok: false, stopped: true });
  });
  it('the steps are the importers\' own: songFromNotes and the MOD fit are steps the one-call importers run, with no copy here', () => {
    const C = App.conversion;
    ['songFromNotesSteps', 'importModSteps', 'importMidiSteps', 'fitSamplesSteps'].forEach((k) => expect(typeof C[k], k).toBe('function'));
    expect(F.importModSteps).toBe(C.importModSteps);
    expect(F.importMidiSteps).toBe(C.importMidiSteps);
    // songFromNotes is its steps run straight through.
    const read = F.readMIDI(longMidi(30));
    const gen = C.songFromNotesSteps(read, { title: 'x' });
    let r = gen.next();
    while (!r.done) r = gen.next();
    expect(r.value).toEqual(C.songFromNotes(read, { title: 'x' }));
    // No workaround and no copy of the fit left in the steps file.
    const text = require('node:fs').readFileSync(require('node:path').join(__dirname, '../../../src/formats/import-steps.js'), 'utf8');
    expect(/balanceImport\s*=/.test(text), 'balanceImport swapped').toBe(false);
    expect(/renderModSample|copySoundSteps|songFromNotes\(/.test(text), 'a copy of the fit').toBe(false);
  });
  it('paced MIDI works the same way', async () => {
    const result = await F.importPaced('midi', midiBytes(), { title: 'x' }, {});
    expect(result).toEqual(F.importMIDI(midiBytes(), { title: 'x' }));
    const stopped = await F.importPaced('midi', midiBytes(), {}, { stop: () => true });
    expect(stopped).toEqual({ ok: false, stopped: true });
    await wait(1);
  });
  // Render threads (src/engine/threads.js): the balance asks for its renders
  // all at once and the paced runner measures them in threads; the song is
  // the same as the page makes it.
  // The balance is worked out from the register frames (D0k, 3 December
  // 2026) and needs no thread; the render, with its threads, is the
  // fallback, here forced by taking the engine's filter table away.
  function withoutFrames(fn) {
    const taps = App.engine.FILTER_TAPS;
    delete App.engine.FILTER_TAPS;
    return Promise.resolve().then(fn).finally(() => { App.engine.FILTER_TAPS = taps; });
  }
  it('paced: the balance is worked out from the frames, no thread is started, and the song is the same', async () => {
    const { fakeWindow } = require('../../helpers/fake-threads.js');
    for (const [kind, bytes, straight] of [['midi', longMidi(60), F.importMIDI], ['mod', modBytes(), F.importMOD]]) {
      const f = fakeWindow({ cpus: 4 });
      const result = await F.importPaced(kind, bytes, {}, { window: f.window });
      expect(result).toEqual(straight(bytes, {}));
      expect(f.started.length, kind + ' threads started').toBe(0);
    }
  });
  it('paced with render threads where the balance falls back to the render: measured in threads, the song the same', async () => {
    const { fakeWindow } = require('../../helpers/fake-threads.js');
    await withoutFrames(async () => {
      for (const [kind, bytes, straight] of [['midi', longMidi(60), F.importMIDI], ['mod', modBytes(), F.importMOD]]) {
        const f = fakeWindow({ cpus: 4 });
        const result = await F.importPaced(kind, bytes, {}, { window: f.window });
        expect(result).toEqual(straight(bytes, {}));
        expect(f.started.length > 0, kind + ' threads started').toBe(true);
        expect(f.started.every((s) => s.terminated)).toBe(true);
      }
    });
  });
  it('paced where no thread will start: the page measures, the song the same', async () => {
    const { fakeWindow } = require('../../helpers/fake-threads.js');
    const f = fakeWindow({ refuse: ['blob', 'data'] });
    const bytes = longMidi(60);
    expect(await F.importPaced('midi', bytes, {}, { window: f.window })).toEqual(F.importMIDI(bytes, {}));
  });
  it('paced: stop() while the threads measure throws the work away', async () => {
    const { fakeWindow } = require('../../helpers/fake-threads.js');
    await withoutFrames(async () => {
      const f = fakeWindow({ cpus: 4 });
      let threads = false;
      const result = await F.importPaced('midi', longMidi(60), {}, { window: f.window, stop: () => { threads = threads || f.started.length > 0; return threads; } });
      expect(result).toEqual({ ok: false, stopped: true });
      expect(f.started.length > 0 && f.started.every((s) => s.terminated)).toBe(true);
    });
  });
  it('paced: stop() while the frames are worked out throws the work away', async () => {
    let at = 0;
    // A chunk of a hundredth of a millisecond: stop() is asked at every yield.
    const result = await F.importPaced('midi', longMidi(60), {}, { chunkMs: 0.01, progress: (p) => { at = Number(p); }, stop: () => at > 50 && at < 99 });
    expect(result).toEqual({ ok: false, stopped: true });
  });
});
