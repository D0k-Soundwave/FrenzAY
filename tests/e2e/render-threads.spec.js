// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: ENG-007, OPT-003, FMT-007, FMT-027, PLT-014, NFR-008. Render threads
// in a real browser, from the folder and from the web: they start from the
// app's own text with nothing loaded from a file, and the WAV and the stems
// are written in them, giving what the page alone gives, byte for byte. The
// import's loudness balance is worked out from the register frames in the
// page and starts none (it falls back to them only where the frames cannot
// be worked out, held by the unit tests).
'use strict';
const { test, expect } = require('../helpers/clean-page.js');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

// A four-part MIDI file: a tune (channel 1), three-note chords (2), a bass
// (3) and drums (10), at 120 beats a minute, the same bar `bars` times with
// the notes moving. 96 ticks a beat.
function fourParts(bars) {
  const vlq = (n) => { const o = [n & 127]; while ((n >>= 7)) o.unshift((n & 127) | 128); return o; };
  const notes = [];
  for (let b = 0; b < bars; b++) {
    const t0 = b * 384;
    for (let i = 0; i < 4; i++) notes.push([t0 + i * 96, 0, 60 + ((b * 5 + i * 3) % 14), 96]);
    for (const n of [48, 52, 55]) notes.push([t0, 1, n + (b % 4) * 2, 384]);
    notes.push([t0, 2, 36 + (b % 4) * 2, 192], [t0 + 192, 2, 43 + (b % 4) * 2, 192]);
    for (let i = 0; i < 4; i++) notes.push([t0 + i * 96, 9, i % 2 ? 38 : 36, 48], [t0 + i * 96 + 48, 9, 42, 48]);
  }
  const list = [];
  for (const [t, ch, n, len] of notes) { list.push([t, 0x90 | ch, n, 90]); list.push([t + len - 1, 0x80 | ch, n, 0]); }
  list.sort((x, y) => x[0] - y[0] || (x[1] & 0xf0) - (y[1] & 0xf0));
  const ev = [0x00, 0xff, 0x51, 0x03, 0x07, 0xa1, 0x20];
  let at = 0;
  for (const [t, s, n, v] of list) { ev.push(...vlq(t - at), s, n, v); at = t; }
  ev.push(0x00, 0xff, 0x2f, 0x00);
  const len = ev.length;
  return [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0, 96, 0x4d, 0x54, 0x72, 0x6b, len >>> 24, (len >> 16) & 255, (len >> 8) & 255, len & 255, ...ev];
}

test('threads start from the app\'s own text, and give what the page gives', async ({ page }) => {
  const r = await page.evaluate(async () => {
    await window.App.load('export');
    const engine = window.App.engine;
    const work = '(function () { return function (made, job) { var m = new made.FrameMixer(job.mixer); m.play(job.chips, job.rate, -1);' +
      ' var l = new Float32Array(job.samples), r = new Float32Array(job.samples); m.render(l, r, job.samples, 0); return { left: l, right: r }; }; })()';
    const o = { clock: 1773400, sampleRate: 44100, rate: 50.0212, stereo: 'ACB' };
    const jobs = [0, 1, 2].map((n) => {
      const chips = [Array.from({ length: 50 }, (x, i) => [40 + n * 9 + i, 1, 0, 0, 0, 0, 0, 0x3e, 15, 0, 0, 0, 0, 0xff])];
      return { mixer: engine.mixerOptions(o, 1), chips, rate: o.rate, samples: Math.round(50 * 44100 / o.rate) };
    });
    const t = performance.now();
    const got = await engine.runInThreads(work, jobs);
    const ms = performance.now() - t;
    const same = got.every((g, i) => {
      const want = engine.renderOfflineChips(jobs[i].chips, o);
      return g.left.length === want.left.length && g.left.every((v, k) => Object.is(v, want.left[k])) && g.right.every((v, k) => Object.is(v, want.right[k]));
    });
    return { same, info: engine.threadInfo(), ms };
  });
  console.log('NOTE: three render threads started and gave their answers in ' + r.ms.toFixed(0) + ' ms, by a ' + r.info.method + ' address');
  expect(['blob', 'data']).toContain(r.info.method);
  expect(r.info.jobs).toBe(3);
  expect(r.same).toBe(true);
});

test('a paced MIDI import works out its balance from the frames, starts no thread, and makes the song the page makes', async ({ page }) => {
  const r = await page.evaluate(async (data) => {
    await window.App.load('midi');
    const F = window.App.formats;
    const bytes = new Uint8Array(data);
    const before = window.App.engine.threadInfo();
    const paced = await F.importPaced('midi', bytes, {}, {});
    const info = window.App.engine.threadInfo();
    const straight = F.importMIDI(bytes, {});
    return { same: JSON.stringify(paced) === JSON.stringify(straight), ok: paced.ok, before, info };
  }, fourParts(8));
  expect(r.ok).toBe(true);
  expect(r.before).toBe(null);
  expect(r.info).toBe(null);
  expect(r.same).toBe(true);
});

test('the WAV and the stems are written in threads, byte for byte the page\'s', async ({ page }) => {
  const r = await page.evaluate(async () => {
    await window.App.load('export');
    const m = window.App.ui.exportModel;
    const song = JSON.parse(JSON.stringify(window.App.ui.app.store.state.song));
    song.positions = song.positions.slice(0, 2);
    const out = [];
    for (const c of [{ files: ['wav'], wav: { bits: 16, loop: 'once' } }, { files: ['stems'], stems: 'channel', wav: { bits: 24, loop: 'fade' } }, { files: ['stems'], wav: { bits: 16, loop: 'once' } }]) {
      const choice = Object.assign({ target: song.target.machine }, c);
      const threaded = await m.makeFilesAsync(song, choice, { untitled: 'x' });
      const info = window.App.engine.threadInfo();
      const page = m.makeFiles(song, choice, { untitled: 'x' });
      const same = threaded.files.length > 0 && threaded.files.length === page.files.length && threaded.files.every((f, i) =>
        f.name === page.files[i].name && f.bytes.length === page.files[i].bytes.length && f.bytes.every((b, k) => b === page.files[i].bytes[k]));
      out.push({ files: threaded.files.length, jobs: info && info.jobs, same, errors: threaded.errors.length });
    }
    return out;
  });
  expect(r).toEqual([
    { files: 1, jobs: 1, same: true, errors: 0 },
    { files: 3, jobs: 3, same: true, errors: 0 },
    { files: r[2].files, jobs: r[2].files, same: true, errors: 0 }
  ]);
  expect(r[2].files >= 3).toBe(true);
});
