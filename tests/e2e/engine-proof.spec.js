// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: ENG-001, ENG-004, PLT-013, PLT-015, PLT-016. Roadmap M1.4. The app's
// real player in a real browser, from a folder and from a web address: it
// starts, plays the right pitch, stops, and gives exactly the samples that
// offline rendering gives. The fallback route is exercised in every browser.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { PLATFORM } = require('../helpers/e2e-sets.js');
const fs = require('node:fs');
const path = require('node:path');

const OUT = path.join(__dirname, '..', '..', 'test-results', 'engine-proof');
const PAGE = 'tests/folder-run/engine-proof.html';
// A4 on a 128K: 1773400 / (16 x 252).
const TONE_HZ = 439.83;
// Pass band for the measured pitch: the same 5 Hz as the sound-start proof.
// A wrong sample rate assumption (44,100 against 48,000) would be 39 Hz out.
const HZ_TOLERANCE = 5;

async function open(page, query) {
  await page.goto(PAGE + (query || ''));
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true');
}
const proof = (page) => page.evaluate(() => window.proof);
const waitFor = (page, name) => page.waitForFunction((n) => window.proof.events.includes(n), name, { timeout: 20000 });
const press = (page, name) => page.getByRole('button', { name }).click();

async function startAndPlayTone(page) {
  await press(page, 'Start sound');
  await waitFor(page, 'started');
  await press(page, 'Play a test tone');
  await waitFor(page, 'tone');
  return proof(page);
}

function save(testInfo, browser, name, data) {
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, `${testInfo.project.name}-${name}.json`),
    JSON.stringify({ project: testInfo.project.name, browserVersion: browser.version(), ...data }, null, 2));
}

test('the player starts, plays at the right pitch, and stops', async ({ page, browser }, testInfo) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page);
  const p = await startAndPlayTone(page);

  // The audio thread, started from text: the route chosen in ADR-0013.
  expect(p.started.method).toMatch(/^audio thread \((blob|data) address\)$/);
  expect(p.started.state).toBe('running');
  expect(Math.abs(p.tone.hz - TONE_HZ), `measured ${p.tone.hz} Hz`).toBeLessThanOrEqual(HZ_TOLERANCE);
  // A full-volume mono tone is +/- 0.5 of one channel times the mono output
  // gain (0.188): 0.094. Half of that is the floor for "it is sounding".
  expect(p.tone.peak).toBeGreaterThan(0.047);
  expect(p.tone.peak).toBeLessThanOrEqual(1);
  // About 30 frames pass in 0.6 s; the page was told about them.
  expect(p.tone.positionsSeen).toBeGreaterThan(10);
  expect(p.tone.underruns).toBe(0);

  await press(page, 'Stop');
  await waitFor(page, 'stopped');
  expect((await proof(page)).stopped.peak).toBeLessThan(0.005);

  // A song from the song model, through the sequencer, played live and looping.
  await press(page, 'Play a song');
  await waitFor(page, 'song');
  const song = (await proof(page)).song;
  expect(song.valid).toBe(true);
  expect(song.frames).toBe(16 * 6);            // 16 rows at 6 frames a row
  expect(song.positionsSeen).toBeGreaterThan(10);
  // Measured 0.7 s in, when the bass is holding at chip level 9 and the
  // other parts have faded: level 9 is 0.205 of full on the chip, the page
  // plays in mono, and the mono output gain is 0.188, so the tone swings
  // about +/- 0.019. Half of that is the floor for "the song is sounding".
  expect(song.peak).toBeGreaterThan(0.0096);
  expect(song.peak).toBeLessThanOrEqual(1);
  await press(page, 'Stop');
  await page.waitForFunction(() => window.proof.events.filter((e) => e === 'stopped').length === 2);
  expect((await proof(page)).stopped.peak).toBeLessThan(0.005);

  await press(page, 'Measure speed');
  await waitFor(page, 'speed');
  const done = await proof(page);
  save(testInfo, browser, 'live', { started: done.started, tone: done.tone, speed: done.speed });
  expect(errors).toEqual([]);
});

test('a real PT3 song opens and plays', PLATFORM, async ({ page }) => {
  await open(page);
  await press(page, 'Start sound');
  await waitFor(page, 'started');
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    press(page, 'Open a PT3 song and play it'),
  ]);
  await chooser.setFiles(path.join(__dirname, '..', 'golden', 'pt3', 'moonlight.pt3'));
  await waitFor(page, 'pt3');
  const { pt3 } = await proof(page);
  expect(pt3.ok, pt3.error).toBe(true);
  expect(pt3.title).toBe('MOONLIGHT');
  expect(pt3.savedBy).toBe('Pro Tracker 3.5');
  expect(pt3.warnings).toEqual([]);
  // 14 positions of 64 rows at speed 5, then the loop (10 positions) again,
  // because sound carries over its loop point.
  expect(pt3.frames).toBe(14 * 64 * 5 + 10 * 64 * 5);
  expect(pt3.peak).toBeGreaterThan(0.0096);
  expect(pt3.peak).toBeLessThanOrEqual(1);
  await press(page, 'Stop');
  await waitFor(page, 'stopped');
  expect((await proof(page)).stopped.peak).toBeLessThan(0.005);
});

test('what is heard is what is exported: the audio thread gives exactly the offline render', async ({ page, browser }, testInfo) => {
  await open(page);
  await press(page, 'Check live against export');
  await waitFor(page, 'compare');
  const { compare } = await proof(page);
  save(testInfo, browser, 'compare', { compare });
  expect(compare.error, compare.error).toBe(undefined);
  expect(compare.samples).toBeGreaterThan(80000);
  expect(compare.peak).toBeGreaterThan(0.1);      // the comparison is not of silence
  if (testInfo.project.name.endsWith('brave')) {
    // Brave deliberately alters, very slightly, any sound a web page reads
    // back from the browser's audio system, so that pages cannot use it to
    // identify the browser. Measured 13 November 2026 from a web address:
    // every sample changed, by at most 0.00046 against a peak of 0.466
    // (0.1%). From a folder Brave leaves the samples alone. So here the
    // comparison allows 0.2% of the peak (twice what was measured). This
    // touches only what a page reads back through the browser: the app's
    // own exports are worked out by plain arithmetic and are not affected.
    expect(compare.worst).toBeLessThanOrEqual(0.002 * compare.peak);
  } else {
    expect(compare.different).toBe(0);
  }
});

test('the fallback route plays the same tone and survives a short hold-up', async ({ page, browser }, testInfo) => {
  // 60 ms: longer than the 50 ms a single task should take, and safely
  // inside the 100 ms the fallback's queue is built to survive.
  await open(page, '?force=fallback&hold=60');
  const p = await startAndPlayTone(page);
  expect(p.started.method).toBe('queued buffers');
  expect(Math.abs(p.tone.hz - TONE_HZ), `measured ${p.tone.hz} Hz`).toBeLessThanOrEqual(HZ_TOLERANCE);
  expect(p.tone.peak).toBeGreaterThan(0.047);
  expect(p.tone.positionsSeen).toBeGreaterThan(10);

  await press(page, 'Hold the page up');
  await waitFor(page, 'held');
  const done = await proof(page);
  save(testInfo, browser, 'fallback', { started: done.started, tone: done.tone, held: done.held });
  expect(done.held.underrunsAfter, 'the queue ran dry').toBe(done.held.underrunsBefore);

  await press(page, 'Stop');
  await waitFor(page, 'stopped');
  expect((await proof(page)).stopped.peak).toBeLessThan(0.005);
});

test('the fallback notices when the page is held up for far too long', async ({ page }) => {
  // 600 ms is several times the queue: it must run dry, and say so.
  await open(page, '?force=fallback&hold=600');
  await startAndPlayTone(page);
  await press(page, 'Hold the page up');
  await waitFor(page, 'held');
  const { held } = await proof(page);
  expect(held.underrunsAfter).toBeGreaterThan(held.underrunsBefore);
});
