// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-025. What is playing here (Pro only), as boards desktop-77,
// tablet-56 and phone-54 have it: on a desktop a tab beside the Inspector
// (287 px wide); on a tablet a sheet with a column for each channel; on a
// phone held sideways a sheet beside the navigation rail with the cursor's
// channel and the tabs A to D. The whole chip's speed, buzz period and noise,
// then per channel the note, sound and its line, ornament and its step,
// glide, buzz shape and volume, each with the row it was set on as a button
// that moves the cursor there; defaults hidden; This channel / Every channel;
// the readout follows the cursor and the row playing. Each test runs in the
// projects whose layout it is for and skips in the others.
// Review pictures go to capture-out/review/playing-here/ (REVIEW_PICTURES).
'use strict';
const path = require('node:path');
const { test, expect } = require('../helpers/clean-page.js');
const { startInPro } = require('../helpers/start-in-pro.js');

startInPro(test);

const REVIEW = path.join(__dirname, '..', '..', 'capture-out', 'review', 'playing-here');

// Channel A: sound 2 (Lead) with ornament 1 and volume 6 on row 0, a
// portamento on row 4, a new note on row 10. Channel B: volume 9 on row 2, 4
// on row 3. Channel C: noise 8 and speed 4 on row 6, a buzz on row 8.
async function loadSong(page) {
  await page.evaluate(async () => {
    await window.App.load('pro');
    const song = window.App.core.createSong({ rows: 16, speed: 6 });
    const line = (o) => Object.assign({ tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 }, o || {});
    song.samples[0].name = 'Plain';
    song.samples.push({ name: 'Lead', loop: 0, frames: [line()] }); window.App.core.storeInstruments(song);
    song.samples.push({ name: 'Snare', loop: 0, frames: [line({ tone: false, noise: true })] }); window.App.core.storeInstruments(song);
    song.ornaments.push({ name: 'Arp', loop: 0, steps: [0, 4, 7] });
    const p = song.patterns[0];
    p.channels['1A'][0] = { note: 60, sample: 1, ornament: 1, volume: 6 };
    p.channels['1A'][4] = { note: 67, effects: [{ type: 'portamento', delay: 1, step: 4 }] };
    p.channels['1A'][10] = { note: 64 };
    p.channels['1B'][2] = { note: 48, sample: 0, volume: 9 };
    p.channels['1B'][3] = { volume: 4 };
    p.channels['1C'][6] = { note: 40, sample: 2, noise: 8, effects: [{ type: 'speed', frames: 4 }] };
    p.channels['1C'][8] = { note: 40, envelope: { shape: 12, period: 212 } };
    window.App.ui.app.store.setSong(song);
    window.App.ui.app.store.set({ start: false, view: 'pro', stage: 'write', displayMode: 'tracker', channel: 2, row: 9, field: 'note', instrument: 0, position: 0 });
  });
}

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
  await loadSong(page);
  await expect(page.locator('.editor-pro .tracker')).toBeVisible();
  await page.waitForTimeout(300);
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const layout = (page) => page.evaluate(() => document.getElementById('app').dataset.layout);
const state = (page, key) => page.evaluate((k) => window.App.ui.app.store.state[k], key);
const setState = (page, patch) => page.evaluate((p) => window.App.ui.app.store.set(p), patch);
const rect = (page, sel) => page.locator(sel).first().evaluate((e) => { const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, bottom: b.bottom, right: b.right }; });

// Opens the readout the way the layout has it: the tab on a desktop, the
// toolbar button's sheet on a tablet, and on a phone held sideways (no
// toolbar row, boards phone-02 and phone-54) the same sheet from Pro's More
// menu on the Write stage.
async function openHere(page) {
  const where = await layout(page);
  if (where === 'desktop') {
    await page.locator('.here-tab[data-tab="here"]').click();
    await expect(page.locator('.here-panel')).toBeVisible();
  } else if (where === 'phone') {
    await page.locator('.topbar .pro-more').click();
    await page.locator('.pro-more-list .more-here').click();
    await expect(page.locator('.here-sheet')).toBeVisible();
  } else {
    await page.locator('.here-toggle').click();
    await expect(page.locator('.here-sheet')).toBeVisible();
  }
}

test.describe('what is playing here, on a desktop', () => {
  test.beforeEach(async ({ page }) => { test.skip(await layout(page) !== 'desktop', 'desktop only'); });

  test('a tab beside the Inspector, 287 px wide like the board, with the Inspector still there', async ({ page }) => {
    await expect(page.locator('.here-tab')).toHaveCount(2);
    await expect(page.locator('.here-tab[data-tab="inspector"]')).toHaveAttribute('aria-selected', 'true');
    await page.locator('.here-tab[data-tab="here"]').click();
    await expect(page.locator('.here-tab[data-tab="here"]')).toHaveAttribute('aria-selected', 'true');
    const box = await rect(page, '.inspector');
    expect(Math.abs(box.w - 287)).toBeLessThanOrEqual(2);       // desktop-77's dock
    await page.locator('.here-tab[data-tab="inspector"]').click();
    await expect(page.locator('.inspector .panel-scroll')).toBeVisible();
    await expect(page.locator('.here-panel')).toBeHidden();
    if (process.env.REVIEW_PICTURES) { await page.locator('.here-tab[data-tab="here"]').click(); await page.screenshot({ path: path.join(REVIEW, 'desktop.png') }); }
  });

  test('the row, the whole chip and a card for each channel, with the cursor channel marked', async ({ page }) => {
    await openHere(page);
    await expect(page.locator('.here-where')).toHaveText('Row 09 · pattern 00 · position 00');
    await expect(page.locator('.here-chip')).toContainText('Whole chip');
    await expect(page.locator('.here-chip [data-line="speed"]')).toContainText('04');
    await expect(page.locator('.here-chip [data-line="buzz"]')).toContainText('00D4');
    await expect(page.locator('.here-chip [data-line="noise"]')).toContainText('08');
    await expect(page.locator('.here-channel')).toHaveCount(3);
    await expect(page.locator('.here-channel.cursor')).toHaveCount(1);
    await expect(page.locator('.here-channel.cursor .here-cursor')).toHaveText('cursor');
    // The Note line is the cursor channel's alone.
    await expect(page.locator('.here-line[data-line="note"]')).toHaveCount(1);
    await expect(page.locator('.here-channel.cursor .here-line[data-line="note"]')).toHaveCount(1);
  });

  test('defaults are not shown: channel B has no ornament, glide or buzz line', async ({ page }) => {
    await openHere(page);
    const b = page.locator('.here-channel[data-channel="1"]');
    await expect(b.locator('[data-line="ornament"]')).toHaveCount(0);
    await expect(b.locator('[data-line="glide"]')).toHaveCount(0);
    await expect(b.locator('[data-line="buzz"]')).toHaveCount(0);
    await expect(page.locator('.here-channel[data-channel="0"] [data-line="ornament"]')).toHaveCount(1);
  });

  test('each value’s row is a button that moves the cursor there', async ({ page }) => {
    await openHere(page);
    const go = page.locator('.here-channel[data-channel="0"] [data-line="volume"] .here-badge');
    await expect(go).toHaveText('00');
    await expect(go).toHaveAttribute('data-help-tip', 'Set on row 00. Click to go there.');
    // The chip's noise was set on row 06 (clicked first: at row 00 no noise is set yet, so its line goes).
    await page.locator('.here-chip [data-line="noise"] .here-badge').click();
    expect(await state(page, 'row')).toBe(6);
    await go.click();
    expect(await state(page, 'row')).toBe(0);
    expect(await state(page, 'position')).toBe(0);
  });

  test('it follows the cursor, and a row that changes a value changes the readout', async ({ page }) => {
    await openHere(page);
    await setState(page, { row: 3, channel: 1 });
    await expect(page.locator('.here-where')).toContainText('Row 03');
    await expect(page.locator('.here-channel[data-channel="1"] [data-line="volume"] .here-main')).toHaveText('4');
    await expect(page.locator('.here-channel[data-channel="1"] [data-line="volume"] .here-sub')).toHaveText('was 9 from 02');
    await expect(page.locator('.here-channel.cursor')).toHaveAttribute('data-channel', '1');
    await setState(page, { row: 1 });
    await expect(page.locator('.here-chip [data-line="speed"]')).toContainText('06');
    await expect(page.locator('.here-chip [data-line="noise"]')).toHaveCount(0);
  });

  test('This channel shows the cursor’s alone; Every channel shows all', async ({ page }) => {
    await openHere(page);
    await page.locator('.here-seg[data-show="this"]').click();
    await expect(page.locator('.here-channel:visible')).toHaveCount(1);
    await expect(page.locator('.here-channel:visible')).toHaveAttribute('data-channel', '2');
    await page.locator('.here-seg[data-show="all"]').click();
    await expect(page.locator('.here-channel:visible')).toHaveCount(3);
  });

  test('while the song plays it shows the row that is playing', async ({ page }) => {
    await openHere(page);
    await setState(page, { playing: true, playPosition: 0, playRow: 5 });
    await expect(page.locator('.here-where')).toContainText('Row 05');
    await setState(page, { playing: false, playPosition: null, playRow: null });
    await expect(page.locator('.here-where')).toContainText('Row 09');
  });

  test('it says nothing is in force when no lanes, moves or on/off run, and Play from here carries the state', async ({ page }) => {
    await openHere(page);
    await expect(page.locator('.here-none')).toHaveText('No lanes, moves or on/off switches in force here');
    await expect(page.locator('.here-carry')).toHaveText('Play from here starts with all of this.');
  });
});

test.describe('what is playing here, on a tablet', () => {
  test.beforeEach(async ({ page }) => { test.skip(await layout(page) !== 'tablet', 'tablet only'); });

  test('a sheet from the foot with a column for each channel, the chip in a row above them', async ({ page }) => {
    await expect(page.locator('.here-sheet')).toBeHidden();
    await openHere(page);
    const sheet = await rect(page, '.here-sheet');
    const vp = page.viewportSize();
    expect(Math.abs(sheet.bottom - vp.height)).toBeLessThanOrEqual(1);
    expect(sheet.w).toBeGreaterThanOrEqual(vp.width - 1);
    await expect(page.locator('.here-title')).toHaveText('What is playing here');
    const columns = await page.locator('.here-channel:visible').evaluateAll((els) => els.map((e) => e.getBoundingClientRect()));
    expect(columns.length).toBe(3);
    // side by side: the same top, each to the right of the one before
    for (let i = 1; i < columns.length; i++) {
      expect(Math.abs(columns[i].y - columns[0].y)).toBeLessThanOrEqual(2);
      expect(columns[i].x).toBeGreaterThan(columns[i - 1].x + 20);
    }
    const chip = await rect(page, '.here-chip');
    expect(chip.bottom).toBeLessThanOrEqual(columns[0].y + 1);
    if (process.env.REVIEW_PICTURES) await page.screenshot({ path: path.join(REVIEW, 'tablet.png') });
  });

  test('every row button and control is at least 44 px', async ({ page }) => {
    await openHere(page);
    const small = await page.locator('.here-sheet button:visible').evaluateAll((els) => els
      .map((e) => [e, e.getBoundingClientRect()]).filter(([, b]) => Math.min(b.width, b.height) < 43.5)
      .map(([e, b]) => (e.getAttribute('aria-label') || e.textContent.trim()) + ' ' + Math.round(b.width) + 'x' + Math.round(b.height)));
    expect(small).toEqual([]);
  });

  test('a row button moves the cursor; the close button and Escape close the sheet', async ({ page }) => {
    await openHere(page);
    await page.locator('.here-channel[data-channel="0"] [data-line="volume"] .here-badge').click();
    expect(await state(page, 'row')).toBe(0);
    await page.locator('.here-close').click();
    await expect(page.locator('.here-sheet')).toBeHidden();
    await openHere(page);
    await page.keyboard.press('Escape');
    await expect(page.locator('.here-sheet')).toBeHidden();
  });

  test('it follows the cursor while the sheet is open', async ({ page }) => {
    await openHere(page);
    await setState(page, { row: 3, channel: 1 });
    await expect(page.locator('.here-where')).toContainText('Row 03');
    await expect(page.locator('.here-channel.cursor')).toHaveAttribute('data-channel', '1');
  });
});

test.describe('what is playing here, on a phone held sideways', () => {
  test.beforeEach(async ({ page }) => { test.skip(await layout(page) !== 'phone', 'phone only'); });

  test('a sheet beside the navigation rail with the cursor’s channel and the tabs A to C', async ({ page }) => {
    await openHere(page);
    const sheet = await rect(page, '.here-sheet');
    const vp = page.viewportSize();
    expect(Math.abs(sheet.x - 76)).toBeLessThanOrEqual(2);      // phone-54: the rail is 76 px
    expect(Math.abs(sheet.bottom - vp.height)).toBeLessThanOrEqual(1);
    await expect(page.locator('.here-channel-tab:visible')).toHaveCount(3);
    await expect(page.locator('.here-channel:visible')).toHaveCount(1);
    await expect(page.locator('.here-channel:visible')).toHaveAttribute('data-channel', '2');
    await expect(page.locator('.here-channel-tab[data-channel="2"]')).toHaveAttribute('aria-selected', 'true');
    if (process.env.REVIEW_PICTURES) await page.screenshot({ path: path.join(REVIEW, 'phone.png') });
  });

  test('a tab shows that channel; This channel brings the cursor’s back', async ({ page }) => {
    await openHere(page);
    await page.locator('.here-channel-tab[data-channel="0"]').click();
    await expect(page.locator('.here-channel:visible')).toHaveAttribute('data-channel', '0');
    await expect(page.locator('.here-channel:visible [data-line="sound"]')).toContainText('Lead');
    await page.locator('.here-seg[data-show="this"]').click();
    await expect(page.locator('.here-channel:visible')).toHaveAttribute('data-channel', '2');
  });

  test('the controls are at least 44 px, and a row button moves the cursor', async ({ page }) => {
    await openHere(page);
    const small = await page.locator('.here-sheet button:visible').evaluateAll((els) => els
      .map((e) => [e, e.getBoundingClientRect()]).filter(([, b]) => Math.min(b.width, b.height) < 43.5)
      .map(([e, b]) => (e.getAttribute('aria-label') || e.textContent.trim()) + ' ' + Math.round(b.width) + 'x' + Math.round(b.height)));
    expect(small).toEqual([]);
    await page.locator('.here-chip [data-line="noise"] .here-badge').click();
    expect(await state(page, 'row')).toBe(6);
  });
});

test.describe('a note typed mid-song sounds with the state in force there', () => {
  test('the frames handed to the player are the song’s own at that row, not a lone note at full volume', async ({ page }) => {
    // Channel A has volume 6 from row 0; a note typed on row 4 sounds at that volume.
    const volumes = await page.evaluate(async () => {
      const store = window.App.ui.app.store;
      await window.App.load('stateHere');
      const song = store.state.song;
      const cell = song.patterns[0].channels['1A'][4];
      const typed = window.App.ui.transportModel.noteFrames(song, cell, 0, window.App.core.sequenceSong, { position: 0, row: 4 })[0];
      const lone = window.App.ui.transportModel.noteFrames(song, { note: cell.note, sample: 1 }, 0, window.App.core.sequenceSong)[0];
      return { typed: typed[0][8], lone: lone[0][8] };
    });
    expect(volumes.lone).toBe(15);
    expect(volumes.typed).toBeLessThan(15);
  });
});
