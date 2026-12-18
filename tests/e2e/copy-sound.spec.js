// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-010, SND-020, SND-021, NFR-006, NFR-008, PLT-013, PLT-016. The
// Copy a sound analysis in the browser, from a folder and from a web page:
// it is not loaded at start-up; a sound file is read by the browser's own
// decoder; its notes and hits are found and one is copied as a sound the
// song model accepts; the microphone records by the proven route (the
// browser is given a fake microphone here; a real one is tried by hand);
// and a refusal is reported by its reason. No screen is built yet: the test
// calls the engine the screens will call.
'use strict';
const { test, expect, chromium, firefox } = require('../helpers/clean-page.js');

// A WAV file made in the page: two plucked notes (A3, E4) and a burst of
// noise, 16 bits, one channel, 44,100 Hz. Our own sounds, made each time.
function makeWav() {
  const rate = 44100;
  const n = Math.round(1.8 * rate);
  const x = new Float32Array(n);
  const pluck = (at, hz) => {
    for (let i = 0; i < 0.35 * rate; i++) {
      const t = i / rate;
      let v = 0;
      for (let h = 1; h <= 6; h++) v += Math.sin(2 * Math.PI * h * hz * t) / h;
      x[Math.round(at * rate) + i] += 0.3 * v * Math.min(1, t / 0.005) * Math.exp(-t / 0.08);
    }
  };
  pluck(0.2, 220);
  pluck(0.7, 329.63);
  let s = 12345;
  for (let i = 0; i < 0.25 * rate; i++) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    x[Math.round(1.2 * rate) + i] += 0.5 * (s / 0x40000000 - 1) * Math.exp(-(i / rate) / 0.04);
  }
  const bytes = new Uint8Array(44 + n * 2);
  const v = new DataView(bytes.buffer);
  const text = (at, t) => { for (let i = 0; i < t.length; i++) bytes[at + i] = t.charCodeAt(i); };
  text(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); text(8, 'WAVE'); text(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); text(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x[i])) * 32767, true);
  return bytes;
}

test('the analysis is not loaded at start-up, and loads on first use', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('index.html');
  await page.waitForFunction(() => window.App && window.App.load);
  const before = await page.evaluate(() => ({
    scripts: Array.from(document.scripts).filter((s) => /src\/analysis\/|platform\/recording/.test(s.src)).length,
    has: !!(window.App.analysis && window.App.analysis.findNotes)
  }));
  expect(before).toEqual({ scripts: 0, has: false });
  await page.evaluate(() => window.App.load('analysis'));
  const after = await page.evaluate(() => ['findNotes', 'takeFromMix', 'followNote', 'copySound', 'closeness'].every((k) => typeof window.App.analysis[k] === 'function') &&
    typeof window.App.platform.decodeRecording === 'function' && typeof window.App.platform.recordMicrophone === 'function');
  expect(after).toBe(true);
  expect(errors).toEqual([]);
});

test('a sound file is read by the browser, its notes and hit found, and a note copied', async ({ page }) => {
  const requests = [];
  await page.goto('index.html');
  await page.waitForFunction(() => window.App && window.App.load);
  await page.evaluate(() => window.App.load('analysis'));
  // Start-up's own files come first: once the Start screen is drawn the app loads the Write and
  // Fixes files (frame.js, settleWrite). Under the load of the whole matrix they arrived after
  // this test had begun counting [M, web Chrome, 5 Dec 2026]; they are part of loading, not of
  // reading a sound.
  await page.waitForFunction(() => window.App.loaded('write') && window.App.loaded('fixes'));
  page.on('request', (r) => requests.push(r.url()));
  const got = await page.evaluate(async (source) => {
    const App = window.App;
    const A = App.analysis;
    const wav = (new Function('return (' + source + ')()'))();
    const read = await App.platform.decodeRecording(wav);
    const rec = A.recording(read.channels, read.rate);
    const found = A.findNotes(rec);
    const mark = found.marks[0];
    const copy = A.copySound(rec, { from: mark.start, to: mark.end });
    let bad = null;
    try { await App.platform.decodeRecording(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8])); } catch (e) { bad = e.reason; }
    return {
      rate: read.rate, seconds: rec.seconds,
      marks: found.marks.map((m) => ({ kind: m.kind, note: m.note, start: m.start })),
      ok: copy.ok, note: copy.note, closeness: copy.closeness, errors: App.core.soundErrors(copy.sound), ours: copy.ours.samples.length, bad
    };
  }, makeWav.toString());
  expect(got.rate).toBe(44100);
  expect(Math.abs(got.seconds - 1.8)).toBeLessThan(0.01);
  expect(got.marks.map((m) => m.kind)).toEqual(['note', 'note', 'hit']);
  expect(got.marks.map((m) => m.note)).toEqual([57, 64, null]);
  [0.2, 0.7, 1.2].forEach((at, i) => expect(Math.abs(got.marks[i].start - at)).toBeLessThan(0.02));
  expect(got.ok).toBe(true);
  expect(got.note).toBe(57);
  expect(got.errors).toEqual([]);
  expect(got.ours).toBeGreaterThan(0);
  expect(Number.isInteger(got.closeness) && got.closeness > 0 && got.closeness <= 100).toBe(true);
  // A file the browser cannot read is refused by its reason.
  expect(got.bad).toBe('cannot-read');
  // Nothing is fetched to do any of it (NFR-006).
  expect(requests.filter((u) => !u.startsWith('data:') && !u.startsWith('blob:'))).toEqual([]);
});

test('the microphone records by the proven route (fake device), and a refusal has its reason', async ({ browserName }, testInfo) => {
  const use = testInfo.project.use;
  const exe = use.launchOptions && use.launchOptions.executablePath;
  const options = browserName === 'firefox'
    ? { firefoxUserPrefs: { 'media.navigator.streams.fake': true, 'media.navigator.permission.disabled': true } }
    : { channel: use.channel, executablePath: exe, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] };
  const browser = await (browserName === 'firefox' ? firefox : chromium).launch(options);
  try {
    const context = await browser.newContext({ baseURL: use.baseURL, viewport: use.viewport });
    if (browserName !== 'firefox') await context.grantPermissions(['microphone']).catch(() => {});
    const page = await context.newPage();
    await page.goto('index.html');
    await page.waitForFunction(() => window.App && window.App.load);
    await page.evaluate(() => window.App.load('analysis'));
    const got = await page.evaluate(async () => {
      const App = window.App;
      const recorder = await App.platform.recordMicrophone();
      let widest = 0;
      const until = Date.now() + 2500;
      while (Date.now() < until) { await new Promise((r) => setTimeout(r, 50)); widest = Math.max(widest, recorder.level()); }
      const read = await recorder.stop();
      const rec = App.analysis.recording(read.channels, read.rate);
      let peak = 0;
      for (const v of rec.samples) peak = Math.max(peak, Math.abs(v));
      const reasons = [];
      for (const name of ['NotAllowedError', 'NotFoundError', 'TypeError']) {
        try {
          await App.platform.recordMicrophone({ getStream: () => { const e = new Error('forced for the test'); e.name = name; return Promise.reject(e); } });
        } catch (e) { reasons.push(e.reason); }
      }
      return { route: recorder.route, rate: read.rate, seconds: rec.seconds, peak, widest, reasons };
    });
    expect(['audio worklet', 'script node']).toContain(got.route);
    expect(got.rate).toBeGreaterThanOrEqual(8000);
    expect(got.seconds).toBeGreaterThan(2);
    expect(got.seconds).toBeLessThan(3.5);
    expect(got.peak).toBeGreaterThan(0.0005);
    expect(got.widest).toBeGreaterThan(0);
    expect(got.reasons).toEqual(['refused', 'nodevice', 'error']);
  } finally {
    await browser.close();
  }
});
