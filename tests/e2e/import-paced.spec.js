// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-010, FMT-011, NOT-010, NFR-008, UIX-021. A MOD, MIDI or MusicXML import is paced, as
// Copy a whole song is: it works in chunks that hand the page back, shows a
// progress line and Stop, a click is handled while it works, Stop leaves the
// song as it was, and on a phone the progress and Stop stay in the foot.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('../helpers/clean-page.js');
const { PLATFORM, PACED_PLATFORM } = require('../helpers/e2e-sets.js');
const { holdToolCancel } = require('../helpers/file-chooser.js');

// A click handled within 100 ms [P: Nielsen, response-time limits: about
// 0.1 s is the limit for a response to feel instant].
const CLICK_MS = 100;

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.addInitScript(() => { window.showOpenFilePicker = undefined; window.showSaveFilePicker = undefined; });
  await holdToolCancel(page);
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

// A module of 12 samples of 3,000 bytes, played across four channels: long
// enough to work for a couple of seconds.
function heavyMod() {
  const SAMPLES = 12;
  const LEN = 3000;
  const head = 20 + 31 * 30 + 2 + 128 + 4;
  const b = Buffer.alloc(head + 1024 + SAMPLES * LEN);
  b.write('paced tune', 0, 'latin1');
  for (let i = 0; i < SAMPLES; i++) {
    const at = 20 + i * 30;
    b.write('smp' + i, at, 'latin1');
    b.writeUInt16BE(LEN / 2, at + 22);
    b[at + 25] = 64;
    b.writeUInt16BE(0, at + 26);
    b.writeUInt16BE(1, at + 28);
  }
  const ord = 20 + 31 * 30;
  b[ord] = 1;
  b[ord + 1] = 127;
  b.write('M.K.', ord + 130, 'latin1');
  for (let i = 0; i < 16; i++) {
    for (let ch = 0; ch < 4; ch++) {
      const at = head + (i * 4 + ch) * 16;
      const smp = ((i * 4 + ch) % SAMPLES) + 1;
      const period = [428, 339, 285][i % 3];
      b[at] = (smp & 0xf0) | (period >> 8);
      b[at + 1] = period & 255;
      b[at + 2] = (smp & 15) << 4;
    }
  }
  let at = head + 1024;
  for (let s = 0; s < SAMPLES; s++) for (let i = 0; i < LEN; i++) b[at++] = Math.round(100 * Math.sin(i * (0.05 + s * 0.01))) & 255;
  return b;
}

// A click is handled within CLICK_MS of the machine's own delay: the same
// clicks are made first with no import running, and what they cost (the test
// machine busy with other browsers) is allowed on top. The middle click is judged, so the odd
// delay of a busy test machine does not fail a run. A page that does not
// hand back would make every click wait for the work it is in (seconds).
function heard(delays, idle) {
  const base = idle.slice().sort((a, b) => a - b)[Math.floor(idle.length / 2)];
  const sorted = delays.slice().sort((a, b) => a - b);
  expect(sorted[Math.floor(sorted.length / 2)]).toBeLessThan(CLICK_MS + base);
}

// A long, slow MIDI file of our own (tests/fixtures/midi/README.md): its
// import works for seconds, so its progress is seen and clicks land during it.

// Starts File, Import with a file and returns the promise of its result.
async function startImport(page, name, buffer) {
  const waiting = page.waitForEvent('filechooser');
  await page.evaluate(() => { window.__imported = window.App.ui.app.files.fileImport(); });
  const chooser = await waiting;
  await chooser.setFiles({ name, mimeType: 'application/octet-stream', buffer });
}
const finished = (page) => page.evaluate(() => window.__imported);
const progress = (page) => page.locator('.dialog.import-progress');
const titleOf = (page) => page.evaluate(() => window.App.ui.app.store.state.song.title);

// Clicks a probe above the dialog n times with a real mouse and gives each
// click's delay between the press and its handler running.
async function probeClicks(page, n) {
  await page.evaluate(() => {
    if (document.getElementById('probe')) { window.__delays = []; return; }
    const probe = document.createElement('button');
    probe.id = 'probe';
    probe.textContent = 'probe';
    probe.style.cssText = 'position:fixed;left:0;top:0;width:60px;height:30px;z-index:2147483647';
    window.__delays = [];
    probe.addEventListener('click', (e) => { window.__delays.push(performance.now() - e.timeStamp); });
    document.body.appendChild(probe);
  });
  for (let i = 0; i < n; i++) await page.mouse.click(20, 15);
  return page.evaluate(() => window.__delays);
}

test('a MOD import shows its progress and Stop, answers a click at once while it works, and then finishes', PACED_PLATFORM, async ({ page }) => {
  test.setTimeout(120000);
  const before = await titleOf(page);
  const idle = await probeClicks(page, 6);
  await startImport(page, 'paced.mod', heavyMod());
  await expect(progress(page)).toBeVisible();
  await expect(progress(page).locator('.import-progress-text')).toHaveText(/^Reading the file\.\.\. \d+%$/);
  await expect(progress(page).getByRole('button', { name: 'Stop' })).toBeVisible();
  const delays = await probeClicks(page, 6);
  // The import was still working for these clicks.
  expect(delays.length).toBe(6);
  heard(delays, idle);
  await expect(progress(page)).toHaveCount(0, { timeout: 100000 });
  const result = await finished(page);
  expect(result.ok).toBe(true);
  expect(result.kind).toBe('mod');
  expect(await titleOf(page)).toBe('paced tune');
  expect(before).not.toBe('paced tune');
});

test('Stop leaves the song as it was and says so', PLATFORM, async ({ page }) => {
  test.setTimeout(120000);
  const before = await page.evaluate(() => JSON.stringify(window.App.ui.app.store.state.song));
  await startImport(page, 'paced.mod', heavyMod());
  await expect(progress(page)).toBeVisible();
  await progress(page).getByRole('button', { name: 'Stop' }).click();
  await expect(progress(page)).toHaveCount(0, { timeout: 30000 });
  const result = await finished(page);
  expect(result.ok).toBe(false);
  expect(result.stopped).toBe(true);
  await expect(page.locator('.status-hint')).toHaveText('Stopped. Nothing was changed.');
  expect(await page.evaluate(() => JSON.stringify(window.App.ui.app.store.state.song))).toBe(before);
});

test('a MIDI import is paced the same way: progress, a click heard, and the song made', PACED_PLATFORM, async ({ page }) => {
  test.setTimeout(120000);
  const idle = await probeClicks(page, 6);
  await startImport(page, 'long.mid', fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'midi', 'paced-long.mid')));
  await expect(progress(page)).toBeVisible();
  const delays = await probeClicks(page, 6);
  heard(delays, idle);
  await expect(progress(page)).toHaveCount(0, { timeout: 60000 });
  const result = await finished(page);
  expect(result.ok).toBe(true);
  expect(result.kind).toBe('midi');
});

// A score of `count` quarter notes on one staff, in measures of four.
function longScore(count) {
  const steps = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
  let measures = '';
  for (let m = 0; m < count / 4; m++) {
    let notes = '';
    for (let i = 0; i < 4; i++) notes += '<note><pitch><step>' + steps[(m * 4 + i) % 7] + '</step><octave>4</octave></pitch><duration>1</duration></note>';
    measures += '<measure number="' + (m + 1) + '">' + (m ? '' : '<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>') + notes + '</measure>';
  }
  return Buffer.from('<?xml version="1.0"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Flute</part-name></score-part></part-list><part id="P1">' + measures + '</part></score-partwise>');
}

test('a MusicXML score is paced as MIDI is: progress and Stop, and the song made', PLATFORM, async ({ page }) => {
  test.setTimeout(120000);
  // A score is read quickly (about 80 ms here [M, 4 Dec 2026]), so the dialog is watched from before the
  // import starts: what it showed is recorded as it appears, not looked for once it may have gone.
  await page.evaluate(() => {
    window.__progressSeen = null;
    new window.MutationObserver(() => {
      const d = document.querySelector('.dialog.import-progress');
      if (!d || window.__progressSeen) return;
      const stop = Array.from(d.querySelectorAll('button')).find((b) => b.textContent.trim() === 'Stop');
      const r = d.getBoundingClientRect();
      window.__progressSeen = { shown: r.width > 0 && r.height > 0, text: (d.querySelector('.import-progress-text') || {}).textContent || '', stop: !!stop && !stop.disabled };
    }).observe(document.body, { childList: true, subtree: true });
  });
  await startImport(page, 'long.musicxml', longScore(240));
  // The import's own answer comes once its work is done and the dialog shut (its reader loads first).
  const result = await finished(page);
  await expect(progress(page)).toHaveCount(0);
  const seen = await page.evaluate(() => window.__progressSeen);
  expect(seen).toEqual({ shown: true, text: expect.stringMatching(/^Reading the file\.\.\. \d+%$/), stop: true });
  expect(result.ok).toBe(true);
  expect(result.kind).toBe('musicxml');
});

test('a score that claims a song longer than the app holds is refused with words, and the song stays', PLATFORM, async ({ page }) => {
  test.setTimeout(60000);
  const before = await page.evaluate(() => JSON.stringify(window.App.ui.app.store.state.song));
  const huge = Buffer.from('<?xml version="1.0"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Flute</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>1000000000</duration></note></measure></part></score-partwise>');
  await startImport(page, 'huge.musicxml', huge);
  await expect(progress(page)).toHaveCount(0, { timeout: 30000 });
  const result = await finished(page);
  expect(result.ok).toBe(false);
  // The reason is the reader's own, worded, and nothing is left unworded.
  await expect(page.locator('.status-hint')).toContainText(result.error);
  await expect(page.locator('.status-hint')).not.toContainText('{');
  expect(await page.evaluate(() => JSON.stringify(window.App.ui.app.store.state.song))).toBe(before);
});

test('on a phone the progress line and Stop stay in the pinned foot', PLATFORM, async ({ page }) => {
  test.setTimeout(120000);
  test.skip(await page.evaluate(() => document.getElementById('app').dataset.layout) !== 'phone', 'phone layout only');
  await startImport(page, 'paced.mod', heavyMod());
  const d = progress(page);
  await expect(d).toBeVisible();
  const box = await d.boundingBox();
  const stop = await d.getByRole('button', { name: 'Stop' }).boundingBox();
  const view = page.viewportSize();
  expect(stop.y + stop.height).toBeLessThanOrEqual(view.height);
  expect(stop.y + stop.height).toBeLessThanOrEqual(box.y + box.height);
  expect(await d.evaluate((el) => el.lastElementChild.classList.contains('dialog-buttons'))).toBe(true);
  await d.getByRole('button', { name: 'Stop' }).click();
  await expect(d).toHaveCount(0, { timeout: 30000 });
});
