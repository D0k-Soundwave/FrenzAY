// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-004, UIX-015. The mixer dock as drawn on the approved Pro write
// board (desktop-02, desktop-12), wording from help text C.8, in a real
// browser with real sound, from a folder and from a web address: a strip
// for A, B and C with its scope, volume, level bar, T N E lights, mute and
// solo; the Noise and Envelope strips. Mute and solo change only what is
// heard, never the song. The cost of drawing is measured, and must not make
// playback stutter.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { PACED } = require('../helpers/e2e-sets.js');
const { startInPro } = require('../helpers/start-in-pro.js');

// These are Pro view's screens; Simple is the default for a new user.
startInPro(test);
const fs = require('node:fs');
const path = require('node:path');
const { loudest } = require('../helpers/loudest.js');

const dock = (page) => page.getByRole('region', { name: 'Bottom panel' });
const strips = (page) => dock(page).locator('.strip');
const strip = (page, i) => strips(page).nth(i);
const grid = (page) => page.getByRole('grid', { name: /pattern/i });

// Three instruments: a plain tone (Lead), noise only (Drums), tone on the
// hardware envelope (Bass). One long note each on A, B and C; noise 5;
// envelope shape E at 0040.
async function openSong(page) {
  await page.goto('index.html');
  await page.evaluate(() => {
    const App = window.App;
    const song = App.core.createSong({ rows: 16, speed: 6 });
    const line = (tone, noise, env) => ({ tone, noise, env, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 });
    song.samples = [
      { name: 'Lead', loop: 0, frames: [line(true, false, false)] },
      { name: 'Drums', loop: 0, frames: [line(false, true, false)] },
      { name: 'Bass', loop: 0, frames: [line(true, false, true)] }
    ]; window.App.core.storeInstruments(song);
    const lists = [0, 1, 2].map(() => new Array(16).fill(null));
    lists[0][0] = { note: 69, sample: 0, volume: 13 };
    lists[1][0] = { note: 57, sample: 1, noise: 5 };
    lists[2][0] = { note: 45, sample: 2, envelope: { shape: 14, period: 0x40 } };
    song.patterns = [{ rows: 16, channels: window.App.core.songChips.cellsFrom(lists) }];
    song.positions = [0];
    const check = App.core.validateSong(song);
    if (!check.ok) throw new Error(check.errors[0]);
    App.ui.app.store.setSong(song);
    // Open: at 1366 x 768 the dock starts folded (the laptop board).
    App.ui.app.store.set({ loop: true, panels: { bottom: 'dock' } });
  });
}

const playing = (page) => page.evaluate(() => window.App.ui.app.store.state.playing);
async function play(page) {
  await grid(page).focus();
  await page.keyboard.press('Space');
  await expect.poll(() => playing(page)).toBe(true);
}

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await openSong(page);
});
test.afterEach(async ({ page }, testInfo) => {
  await page.evaluate(() => window.App.ui.app.transport.stop());
  if (testInfo.errors_) expect(testInfo.errors_).toEqual([]);
});

test('the dock has a strip for A, B and C, then Noise and Envelope, each with mute and solo (help text C.8)', async ({ page }) => {
  await expect(strips(page)).toHaveCount(5);
  expect(await strips(page).locator('.strip-name').allTextContents()).toEqual(['A · Lead', 'B · Drums', 'C · Bass', 'Noise', 'Envelope']);
  for (const [i, name] of [[0, 'A'], [1, 'B'], [2, 'C'], [3, 'Noise'], [4, 'Envelope']]) {
    for (const kind of ['Mute', 'Solo']) {
      const b = strip(page, i).getByRole('button', { name: `${kind} ${name}`, exact: true });
      await expect(b).toBeEnabled();
      await expect(b).toHaveAttribute('aria-pressed', 'false');
    }
  }
  // Channel strips: a scope, a level bar, the T N E lights (indicators, not switches).
  for (const i of [0, 1, 2]) {
    await expect(strip(page, i).locator('canvas.strip-scope')).toHaveCount(1);
    await expect(strip(page, i).locator('.strip-level')).toHaveCount(1);
    await expect(strip(page, i).locator('.tne')).toHaveAttribute('data-help', 'mixer.tne');
    expect(await strip(page, i).locator('.tne span').allTextContents()).toEqual(['T', 'N', 'E']);
    await expect(strip(page, i).locator('.tne button')).toHaveCount(0);
    await expect(strip(page, i).locator('.strip-value')).toHaveAttribute('data-help', 'mixer.level');
  }
  // The shared strips say so, and carry their own hover help.
  for (const i of [3, 4]) await expect(strip(page, i).locator('.strip-note')).toHaveText('Shared by all channels');
  await expect(strip(page, 3)).toHaveAttribute('data-help', 'mixer.noise');
  await expect(strip(page, 4)).toHaveAttribute('data-help', 'mixer.envelope');
  await expect(strip(page, 3).getByRole('button', { name: 'Mute Noise' })).toHaveAttribute('data-help', 'mixer.mute-noise');
  await expect(strip(page, 4).getByRole('button', { name: 'Solo Envelope' })).toHaveAttribute('data-help', 'mixer.solo-envelope');
  // No virtual channel strip: that waits for the allocator.
  await expect(dock(page).locator('[data-help="mixer.strip.virtual"]')).toHaveCount(0);
});

test('mute and solo change only what is heard: not the song, not undo, not whether it needs saving', async ({ page }) => {
  const before = await page.evaluate(() => ({ song: JSON.stringify(window.App.ui.app.store.state.song), keeping: window.App.ui.app.store.state.keeping, revision: window.App.ui.app.store.revision() }));
  const muteB = strip(page, 1).getByRole('button', { name: 'Mute B', exact: true });
  await muteB.click();
  await expect(muteB).toHaveAttribute('aria-pressed', 'true');
  // The grid's own Mute B is the same switch.
  const gridMuteB = page.locator('.tracker-head').getByRole('button', { name: 'Mute B', exact: true });
  await expect(gridMuteB).toBeEnabled();
  await expect(gridMuteB).toHaveAttribute('aria-pressed', 'true');
  await strip(page, 3).getByRole('button', { name: 'Solo Noise' }).click();
  await page.locator('.tracker-head').getByRole('button', { name: 'Solo C', exact: true }).click();
  await expect(strip(page, 2).getByRole('button', { name: 'Solo C', exact: true })).toHaveAttribute('aria-pressed', 'true');
  const after = await page.evaluate(() => ({ song: JSON.stringify(window.App.ui.app.store.state.song), keeping: window.App.ui.app.store.state.keeping, revision: window.App.ui.app.store.revision(), undo: window.App.ui.app.store.canUndo() }));
  expect(after).toEqual({ ...before, undo: false });
  // Turned off again.
  await gridMuteB.click();
  await expect(muteB).toHaveAttribute('aria-pressed', 'false');
});

test('mute is heard: with every channel muted the music is silent; unmuted it sounds again', async ({ page }) => {
  await play(page);
  expect(await loudest(page, 400)).toBeGreaterThan(0.01);
  for (const name of ['A', 'B', 'C']) await strip(page, ['A', 'B', 'C'].indexOf(name)).getByRole('button', { name: `Mute ${name}`, exact: true }).click();
  await page.waitForTimeout(300);                    // after what the fallback route has queued (0.13 s)
  expect(await loudest(page, 400)).toBeLessThan(0.002);
  await strip(page, 0).getByRole('button', { name: 'Mute A', exact: true }).click();
  await page.waitForTimeout(300);
  expect(await loudest(page, 400)).toBeGreaterThan(0.01);
  // The song is still playing all along.
  expect(await playing(page)).toBe(true);
});

test('while playing each strip shows its volume, level and lights; Noise its period, Envelope its shape; at rest when stopped', async ({ page }) => {
  await play(page);
  // A: tone at volume 13 (D).
  await expect(strip(page, 0).locator('.strip-value')).toHaveText('vol 13');
  await expect(strip(page, 0).locator('.tne-t')).toHaveClass(/lit/);
  await expect(strip(page, 0).locator('.tne-n')).not.toHaveClass(/lit/);
  await expect(strip(page, 0).locator('.tne-e')).not.toHaveClass(/lit/);
  // B: noise only.
  await expect(strip(page, 1).locator('.tne-n')).toHaveClass(/lit/);
  await expect(strip(page, 1).locator('.tne-t')).not.toHaveClass(/lit/);
  // C: tone on the hardware envelope.
  await expect(strip(page, 2).locator('.tne-e')).toHaveClass(/lit/);
  await expect(strip(page, 2).locator('.tne-t')).toHaveClass(/lit/);
  // The shared strips.
  await expect(strip(page, 3).locator('.strip-value')).toHaveText('period 05');
  await expect(strip(page, 4).locator('.strip-value')).toHaveText('shape E');
  // Level bars: A at 13 of 15.
  const level = (i) => strip(page, i).locator('.strip-level-fill').evaluate((el) => Number(el.getAttribute('data-level')));
  await expect.poll(() => level(0)).toBeCloseTo(13 / 15, 3);
  await expect.poll(() => level(2)).toBe(1);
  // A muted channel shows what is heard: nothing.
  await strip(page, 0).getByRole('button', { name: 'Mute A', exact: true }).click();
  await expect.poll(() => level(0)).toBe(0);
  await expect(strip(page, 0).locator('.tne-t')).not.toHaveClass(/lit/);
  // Stopped: at rest.
  await page.evaluate(() => window.App.ui.app.transport.stop());
  await expect.poll(() => level(1)).toBe(0);
  await expect(strip(page, 1).locator('.tne .lit')).toHaveCount(0);
  await expect(strip(page, 1).locator('.strip-value')).toHaveText('vol 0');
});

test('folded, the bar of the dock shows the level of each channel as a small meter, as on the laptop board', async ({ page }) => {
  await page.evaluate(() => window.App.ui.app.store.set({ panels: { bottom: 'collapsed' } }));
  const minis = dock(page).locator('.mini');
  await expect(minis).toHaveCount(3);
  const level = (i) => minis.nth(i).locator('.mini-fill').evaluate((el) => Number(el.getAttribute('data-level')));
  expect(await level(0)).toBe(0);
  await play(page);
  await expect.poll(() => level(0)).toBeCloseTo(13 / 15, 3);
  await expect.poll(() => level(2)).toBe(1);
  await page.evaluate(() => window.App.ui.app.transport.stop());
  await expect.poll(() => level(0)).toBe(0);
});

test('the envelope shape is kept from the frame that set it, though that frame was never drawn', async ({ page }) => {
  // Out of sight nothing is drawn; the shape is written only on the note's
  // first frame. At speed 20 the pattern lasts 6.4 s before it comes round
  // again [C: 16 rows x 20 frames / 50.02], longer than the wait below.
  await page.evaluate(() => {
    const store = window.App.ui.app.store;
    store.edit((song) => { song.speed = 20; return true; });
    store.set({ panels: { bottom: 'sheet' } });
  });
  await play(page);
  await page.waitForTimeout(400);
  await page.evaluate(() => window.App.ui.app.store.set({ panels: { bottom: 'dock' } }));
  await expect(strip(page, 4).locator('.strip-value')).toHaveText('shape E', { timeout: 2000 });
});

// What a scope shows, as a picture, to tell one moment from the next.
const scopePicture = (page, i) => strip(page, i).locator('canvas.strip-scope').evaluate((c) => c.toDataURL());

test('the scopes draw the sound while playing; a still note is a still picture, and noise moves', async ({ page }) => {
  const blank = await scopePicture(page, 0);
  await play(page);
  await expect.poll(() => scopePicture(page, 0)).not.toBe(blank);
  // A steady tone: the same picture from one moment to the next.
  await page.waitForTimeout(200);
  const a1 = await scopePicture(page, 0);
  await page.waitForTimeout(200);
  expect(await scopePicture(page, 0)).toBe(a1);
  // Noise changes as it plays.
  const n1 = await scopePicture(page, 1);
  await page.waitForTimeout(200);
  expect(await scopePicture(page, 1)).not.toBe(n1);
});

test('with reduced motion (UIX-015) the meters still show the music, and the noise trace stands still', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await play(page);
  await expect(strip(page, 0).locator('.strip-value')).toHaveText('vol 13');
  await expect(strip(page, 1).locator('.tne-n')).toHaveClass(/lit/);
  await page.waitForTimeout(200);
  const n1 = await scopePicture(page, 1);
  await page.waitForTimeout(300);
  expect(await scopePicture(page, 1)).toBe(n1);
  // No moving level bars: no transition on them.
  const transition = await strip(page, 0).locator('.strip-level-fill').evaluate((el) => getComputedStyle(el).transitionDuration);
  expect(transition.split(',').every((d) => parseFloat(d) === 0)).toBe(true);
});

test('measured: drawing the dock does not make playback stutter, on either sound route', PACED, async ({ page, browserName }, testInfo) => {
  test.setTimeout(60000);
  const results = {};
  for (const route of ['audio thread', 'fallback']) {
    await openSong(page);
    if (route === 'fallback') {
      // The route where the chip runs in the page: drawing competes with it.
      await page.evaluate(() => {
        const make = window.App.engine.createPlayer;
        window.App.engine.createPlayer = (o) => make({ ...o, forceFallback: true });
      });
    }
    await play(page);
    // The animation frames the page was given and the frames heard, in the
    // same 4 s: the dock draws at most once for each animation frame a new
    // heard frame reached, so a low count says which of the three fell short
    // (on a quiet machine 240 animation frames, 200 heard and 179 to 199
    // draws [M, 4 Dec 2026, 30 runs]).
    await page.evaluate(() => {
      const seen = window.__seen = { raf: 0, heard: 0, stop: false };
      const loop = () => { seen.raf++; if (!seen.stop) window.requestAnimationFrame(loop); };
      window.requestAnimationFrame(loop);
      window.App.ui.app.transport.onHeard((now) => { if (now && !seen.stop) seen.heard++; });
      window.App.ui.app.frame.mixerStats(true);
    });
    await page.waitForTimeout(4000);
    const got = await page.evaluate(() => {
      const stats = window.App.ui.app.frame.mixerStats();
      const info = window.App.ui.app.transport.player().info();
      window.__seen.stop = true;
      return { stats, method: info.method, underruns: info.underruns, animationFrames: window.__seen.raf, heard: window.__seen.heard };
    });
    await page.evaluate(() => window.App.ui.app.transport.stop());
    results[route] = got;
    if (route === 'fallback') expect(got.method).toBe('queued buffers');
    // Drawing kept up: at least one picture for every frame of 50.02 a
    // second, less a quarter for timers and the first frame [C: 4 s x 50 x 0.75].
    expect(got.stats.draws, `${route}: ${got.animationFrames} animation frames and ${got.heard} frames heard in the 4 s`).toBeGreaterThan(150);
    // The queue never ran dry.
    expect(got.underruns).toBe(0);
    // The dock's drawing, on average, takes under a quarter of one picture
    // at 60 a second [C: 16.7 ms / 4 = 4.2 ms], leaving the rest of the
    // page's time for the grid and, on the fallback route, the chip.
    expect(got.stats.meanMs).toBeLessThan(4.2);
  }
  // Kept for the report, by browser.
  const dir = path.join('test-results', 'measure');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `mixer-${testInfo.project.name}.json`);
  fs.writeFileSync(file, JSON.stringify({ browser: browserName, project: testInfo.project.name, results }, null, 2));
  console.log(`mixer drawing cost (${testInfo.project.name}): ${JSON.stringify(results)}`);
});
