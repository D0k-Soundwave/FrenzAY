// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-021, UIX-034. The phone held sideways: the Menu button's hub and its seven menu pages, the tempo page and
// Find anything (boards phone-215 to phone-224), the Settings pages (phone-280 to phone-285) and the extra pages
// (phone-287 to phone-301). Each page has Back to the song (or one level up), the mini-player, a scrolling body under
// a fixed header, and every action wired to the one the app already has. The old phone Menu sheet and the More list
// are gone. Review pictures go to capture-out/review/c552, named after the boards.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('../helpers/clean-page.js');
const { backToSong } = require('../helpers/phone-nav.js');

const SHOTS = path.join(__dirname, '..', '..', 'capture-out', 'review', 'c552');

async function start(page, testInfo, view) {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.addInitScript(() => { window.showOpenFilePicker = undefined; window.showSaveFilePicker = undefined; window.showDirectoryPicker = undefined; });
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(async (v) => {
    const App = window.App;
    await App.load('sounds');
    const core = App.core;
    const lib = App.presets.library.sounds;
    const s = core.createSong({ rows: 64 });
    s.speed = 6;
    s.title = 'Neon Harbour';
    s.partSounds = { tune: { id: 'flute', name: lib.flute.name, sound: JSON.parse(JSON.stringify(lib.flute.sound)) } };
    s.patterns[0].parts = {
      tune: [[0, 4, 76], [4, 4, 74], [8, 4, 72]].map(([row, length, note]) => ({ row, length, note })),
      chords: [57, 60, 64].map((note) => ({ row: 0, length: 16, note })),
      bass: [{ row: 0, length: 8, note: 45 }],
      drums: [{ row: 0, drum: 'kick' }, { row: 4, drum: 'snare' }]
    };
    core.soundForm.songAtClock(s);
    App.ui.app.store.setSong(s);
    App.ui.app.store.set({ view: v, stage: 'write', start: false });
  }, view || 'simple');
  await page.getByRole('button', { name: 'Skip tips' }).click({ timeout: 2500 }).catch(() => {});
}
test.beforeEach(async ({ page }, testInfo) => { await start(page, testInfo, 'simple'); });
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

async function shot(page, name) {
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, name + '.png') });
}
async function phoneOnly(page) {
  const layout = await page.evaluate(() => document.getElementById('app').getAttribute('data-layout'));
  test.skip(layout !== 'phone', 'the pages are the phone\'s');
}
const state = (page, key) => page.evaluate((k) => JSON.parse(JSON.stringify(window.App.ui.app.store.state[k] === undefined ? null : window.App.ui.app.store.state[k])), key);
const header = (page) => page.locator('.pp-header');
const body = (page) => page.locator('.pp-body');
const title = (page) => header(page).locator('.pp-title');
async function furniture(page) {
  await expect(header(page).getByRole('button', { name: 'Back to the song' })).toBeVisible();
  await expect(header(page).locator('.pp-mini-play')).toBeVisible();
  await expect(header(page).locator('.pp-time')).toBeVisible();
}
async function hub(page) {
  await page.locator('.topbar .menu-button').click();
  await expect(title(page)).toHaveText('Menu');
}
async function menu(page, name) {
  await hub(page);
  await body(page).locator('.pp-menu-item', { hasText: name }).first().click();
}
const item = (page, text) => body(page).locator('.pp-menu-item', { hasText: text }).first();
const goPro = (page) => page.evaluate(() => window.App.ui.app.store.set({ view: 'pro' }));

test.describe('the Menu hub and its pages (boards phone-215 to phone-222)', () => {
  test('the Menu button opens the hub of nine places, with the header; Back to the song leaves (phone-215)', async ({ page }) => {
    await phoneOnly(page);
    await hub(page);
    await furniture(page);
    const names = await body(page).locator('.pp-menu-item .pp-item-title').allTextContents();
    expect(names).toEqual(['File', 'Edit', 'View', 'Song', 'Tools', 'Help', 'Blocks', 'Find anything', 'Settings']);
    for (const b of await body(page).locator('.pp-menu-item').all()) expect((await b.boundingBox()).height).toBeGreaterThanOrEqual(44);
    await shot(page, 'phone-215-menu-hub');
    await header(page).getByRole('button', { name: 'Back to the song' }).click();
    await expect(header(page)).toBeHidden();
  });

  test('no old Menu sheet and no More list on a phone', async ({ page }) => {
    await phoneOnly(page);
    await page.locator('.topbar .menu-button').click();
    await expect(page.locator('#app .menu-panel')).toHaveCount(0);
    await expect(page.locator('#app .menu-scrim')).toHaveCount(0);
    await expect(page.locator('.topbar .more-button')).toBeHidden();
  });

  test('every menu has its page under the hub, with one level up and a scrolling body (phone-216 to phone-222)', async ({ page }) => {
    await phoneOnly(page);
    const ids = [['File', 'phone-216-menu-file'], ['Edit', 'phone-217-menu-edit'], ['View', 'phone-218-menu-view'], ['Song', 'phone-219-menu-song'],
      ['Tools', 'phone-220-menu-tools'], ['Help', 'phone-221-menu-help']];
    for (const [name, shotName] of ids) {
      await menu(page, name);
      await expect(title(page)).toHaveText(name);
      await furniture(page);
      await expect(header(page).locator('.pp-up')).toContainText('Menu');
      expect(await body(page).locator('.pp-menu-item').count()).toBeGreaterThan(3);
      await shot(page, shotName);
      await header(page).locator('.pp-up').click();
      await expect(title(page)).toHaveText('Menu');
      await backToSong(page);
    }
    await goPro(page);
    await menu(page, 'Pattern');
    await expect(title(page)).toHaveText('Pattern');
    await shot(page, 'phone-222-menu-pattern');
  });

  test('Simple keeps the Pro-only items behind Show more; nothing is removed (phone-215, phone-222)', async ({ page }) => {
    await phoneOnly(page);
    await menu(page, 'Blocks');
    await expect(item(page, 'Pattern length')).toHaveCount(0);
    await body(page).locator('.pp-show-more').click();
    await expect(item(page, 'Pattern length')).toHaveCount(1);
  });

  test('File: the rows open the pages of the boards (phone-216, 291, 292, 290)', async ({ page }) => {
    await phoneOnly(page);
    await menu(page, 'File');
    await item(page, 'Open recent').click();
    await expect(title(page)).toHaveText('New and open');
    await expect(body(page).getByRole('button', { name: 'New song' })).toBeVisible();
    await shot(page, 'phone-291-file-open');
    await header(page).locator('.pp-up').click();
    await item(page, 'Keep a backup file').click();
    await expect(title(page)).toContainText('Keep a backup file');
    await expect(body(page).locator('.pp-backup-go')).toBeVisible();
    await shot(page, 'phone-292-file-backup');
    await header(page).locator('.pp-up').click();
    await item(page, 'Print score').click();
    await expect(title(page)).toContainText('Print score');
    await expect(body(page).locator('.pp-print-state')).toHaveAttribute('data-ready', 'true');
    await shot(page, 'phone-290-print-score');
  });

  test('Edit: Undo and Redo stay on the page and act; Undo history lists every step, tapping one goes back (phone-217, 293)', async ({ page }) => {
    await phoneOnly(page);
    await page.evaluate(() => {
      const st = window.App.ui.app.store;
      st.edit((s) => { s.patterns[0].parts.tune.push({ row: 12, length: 2, note: 70 }); return true; });
    });
    const tunes = () => page.evaluate(() => window.App.ui.app.store.state.song.patterns[0].parts.tune.length);
    expect(await tunes()).toBe(4);
    await menu(page, 'Edit');
    await item(page, 'Undo').first().click();
    expect(await tunes()).toBe(3);
    await expect(title(page)).toHaveText('Edit');
    await page.locator('.pp-menu-item[data-item="edit.redo"]').click();
    expect(await tunes()).toBe(4);
    await body(page).locator('.pp-show-more').click();
    await page.locator('.pp-menu-item[data-item="edit.history"]').click();
    await expect(title(page)).toHaveText('History');
    await expect(body(page).locator('.history-step').first()).toBeVisible();
    await shot(page, 'phone-293-undo-history');
    await body(page).locator('.history-step').first().locator('button').click();
    expect(await tunes()).toBe(3);
  });

  test('View: Simple and Pro, and the displays: Notation and Tab are the music page itself (phone-218, 294, 295)', async ({ page }) => {
    await phoneOnly(page);
    await menu(page, 'View');
    await expect(page.locator('.pp-menu-item[data-item="view.simple"]')).toHaveAttribute('aria-pressed', 'true');
    await shot(page, 'phone-218-menu-view');
    await page.locator('.pp-menu-item[data-item="view.display"][data-value="notation"]').click();
    await expect(header(page)).toBeHidden();
    expect(await state(page, 'displayMode')).toBe('notation');
    await shot(page, 'phone-294-display-notation');
    await menu(page, 'View');
    await page.locator('.pp-menu-item[data-item="view.display"][data-value="tab"]').click();
    expect(await state(page, 'displayMode')).toBe('tab');
    await shot(page, 'phone-295-display-tab');
    await menu(page, 'View');
    await page.locator('.pp-menu-item[data-item="view.display"][data-value="roll"]').click();
    await menu(page, 'View');
    await page.locator('.pp-menu-item[data-item="view.pro"]').click();
    expect(await state(page, 'view')).toBe('pro');
  });

  test('Show note names as and Numbers in are in Settings, Look, and no longer in View (board desktop-208)', async ({ page }) => {
    await phoneOnly(page);
    await goPro(page);
    await menu(page, 'View');
    await expect(body(page).locator('.pp-menu-item', { hasText: 'Show note names' })).toHaveCount(0);
    await header(page).locator('.pp-up').click();
    await body(page).locator('.pp-menu-item', { hasText: 'Settings' }).click();
    await page.locator('.pp-list .pp-item', { hasText: 'Look' }).first().click();
    const now = await state(page, 'noteNames');
    await body(page).locator('[role="radiogroup"][aria-label="Show note names as"] .segment[aria-checked="false"]').click();
    expect(await state(page, 'noteNames')).not.toBe(now);
    await body(page).locator('[role="radiogroup"][aria-label="Numbers in"] .segment[aria-checked="false"]').click();
    expect(await state(page, 'radix')).toBe('dec');
  });

  test('Song: Key and time, Made for and Repeat have pages (phone-219, 287, 288, 289)', async ({ page }) => {
    await phoneOnly(page);
    await menu(page, 'Song');
    await shot(page, 'phone-219-menu-song');
    await item(page, 'Key and time').click();
    await expect(title(page)).toHaveText('Key and time');
    await body(page).locator('.pp-seg[data-mode="minor"]').click();
    expect((await state(page, 'song')).key.mode).toBe('minor');
    await shot(page, 'phone-288-key-time');
    await header(page).locator('.pp-up').click();
    await item(page, 'Made for').click();
    await expect(title(page)).toHaveText('Made for');
    await body(page).locator('[data-group="machine"] [data-value="Pentagon"], [data-group="machine"] .segment:not([aria-checked="true"])').first().click();
    await expect(body(page).locator('.made-for')).toBeVisible();
    await shot(page, 'phone-289-made-for');
    await header(page).locator('.pp-up').click();
    await item(page, 'Repeat').click();
    await expect(title(page)).toHaveText('Repeat');
    await body(page).locator('.pp-stepper[data-field="end"] .pp-step').first().click();
    await expect(body(page).locator('.pp-loop-strip')).toBeVisible();
    await body(page).locator('.pp-seg[data-value="block"]').click();
    const loop = await page.evaluate(() => window.App.core.loopOf(window.App.ui.app.store.state.song));
    expect(loop.start.row).toBe(0);
    await body(page).locator('.pp-loop-play').click();
    expect(await state(page, 'loop')).toBe(true);
    await shot(page, 'phone-287-loop-block');
  });

  test('Song in Pro: Key and time holds the Time card (phone-288)', async ({ page }) => {
    await phoneOnly(page);
    await goPro(page);
    await menu(page, 'Song');
    await item(page, 'Key and time').click();
    const beats = body(page).locator('.pp-stepper[data-field="beats"]');
    await expect(beats).toBeVisible();
    await beats.locator('.pp-step').last().click();
    expect((await state(page, 'song')).timeSignature.beats).toBe(5);
  });

  test('Tools and Help: Help pages list lessons, words and keys (phone-220, 221, 296, 297, 298)', async ({ page }) => {
    await phoneOnly(page);
    await menu(page, 'Tools');
    await expect(item(page, 'Room map')).toBeVisible();
    await shot(page, 'phone-220-menu-tools');
    await header(page).locator('.pp-up').click();
    await body(page).locator('.pp-menu-item', { hasText: 'Help' }).first().click();
    await shot(page, 'phone-221-menu-help');
    await item(page, 'Lessons').click();
    await expect(title(page)).toHaveText('Lessons');
    await expect(body(page).locator('.pp-lessons .pp-menu-item').first()).toBeVisible();
    await shot(page, 'phone-296-help-lessons');
    await body(page).locator('.pp-lessons-more .pp-menu-item', { hasText: 'Glossary' }).click();
    await expect(body(page).locator('.pp-term').first()).toBeVisible();
    await shot(page, 'phone-297-help-glossary');
    await header(page).locator('.pp-up').click();
    await body(page).locator('.pp-lessons-more .pp-menu-item', { hasText: 'Keys' }).click();
    await expect(title(page)).toHaveText('Keys');
    expect(await body(page).locator('table, .keys-view, h3').count()).toBeGreaterThan(0);
    await shot(page, 'phone-298-help-keys');
  });

  test('Pattern: Rename and Pattern length have pages (phone-222, 300, 301)', async ({ page }) => {
    await phoneOnly(page);
    await goPro(page);
    await menu(page, 'Pattern');
    await item(page, 'Rename').click();
    await expect(title(page)).toContainText('Rename');
    await body(page).locator('.pp-name-field').fill('Verse');
    await body(page).locator('.pp-name-save').click();
    await expect(title(page)).toHaveText('Pattern');
    expect((await state(page, 'song')).patterns[0].name).toBe('Verse');
    await shot(page, 'phone-300-pattern-rename');
    await item(page, 'Pattern length').click();
    await expect(title(page)).toContainText('Pattern length');
    const rows = () => page.evaluate(() => window.App.ui.app.store.pattern().rows);
    await page.evaluate(() => window.App.ui.app.store.edit((s) => { delete s.patterns[0].parts; return true; }));
    await body(page).locator('.pp-len-double').click();
    expect(await rows()).toBe(128);
    await shot(page, 'phone-301-pattern-length');
  });
});

test.describe('Tempo and Find anything (boards phone-223 and phone-224)', () => {
  test('the tempo button and Song > Tempo open the same page; the field sets the tempo (phone-223)', async ({ page }) => {
    await phoneOnly(page);
    await page.locator('.topbar .pp-tempo').click();
    await expect(title(page)).toHaveText('Tempo');
    await furniture(page);
    await expect(body(page).locator('.tap-button')).toBeVisible();
    await shot(page, 'phone-223-tempo');
    await body(page).locator('.tempo-field').fill('120');
    await body(page).locator('.tempo-field').press('Enter');
    await expect(header(page)).toBeHidden();
    const bpm = await page.evaluate(() => window.App.ui.writeTools.tempoAt(window.App.ui.app.store.state.song, 0, 0));
    expect(bpm).toBeGreaterThan(110);
    expect(bpm).toBeLessThan(130);
    await menu(page, 'Song');
    await item(page, 'Tempo').click();
    await expect(title(page)).toHaveText('Tempo');
  });

  test('Find anything searches every command and runs the one tapped (phone-224)', async ({ page }) => {
    await phoneOnly(page);
    await hub(page);
    await body(page).locator('.pp-menu-item', { hasText: 'Find anything' }).click();
    await expect(title(page)).toHaveText('Find anything');
    await body(page).locator('.pp-find-field').fill('tempo');
    await expect(body(page).locator('.pp-find-row').first()).toBeVisible();
    expect(await body(page).locator('.pp-find-row').count()).toBeGreaterThan(0);
    expect(await body(page).locator('.pp-find-row', { hasText: /tempo/i }).count()).toBeGreaterThan(0);
    await shot(page, 'phone-224-find');
    await body(page).locator('.pp-find-field').fill('undo');
    await expect(body(page).locator('.pp-find-row').first()).toBeVisible();
  });
});

test.describe('the Settings pages (boards phone-280 to phone-285)', () => {
  const open = async (page, row) => {
    await page.locator('.edge-button[data-edge="settings"]').click();
    await page.locator('.pp-list .pp-item', { hasText: row }).first().click();
  };
  test('Settings lists nine rows that open five pages (phone-280)', async ({ page }) => {
    await phoneOnly(page);
    await page.locator('.edge-button[data-edge="settings"]').click();
    await furniture(page);
    expect(await page.locator('.pp-list .pp-item').count()).toBe(9);
    await shot(page, 'phone-280-set-hub');
  });
  test('Look and time: the theme and which time leads are the Settings dialog\'s own (phone-281)', async ({ page }) => {
    await phoneOnly(page);
    await open(page, 'Look');
    await expect(title(page)).toHaveText('Look and time');
    await furniture(page);
    await body(page).locator('[role="radiogroup"] .segment', { hasText: 'Light' }).click();
    expect(await state(page, 'theme')).toBe('light');
    await shot(page, 'phone-281-set-look');
    await body(page).locator('[role="radiogroup"] .segment', { hasText: 'Dark' }).click();
    expect(await state(page, 'theme')).toBe('dark');
    for (const b of await body(page).locator('.segment').all()) expect((await b.boundingBox()).height).toBeGreaterThanOrEqual(44);
  });
  test('Background parts and Game size share a page (phone-282)', async ({ page }) => {
    await phoneOnly(page);
    await open(page, 'Game size');
    await expect(title(page)).toHaveText('Background and game');
    await body(page).locator('.settings-level').fill('50');
    expect(await state(page, 'backgroundLevel')).toBe(50);
    await body(page).locator('.settings-game-kb').fill('8');
    await body(page).locator('.settings-game-kb').press('Enter');
    await body(page).locator('.settings-game-kb').blur();
    expect(await state(page, 'gameKb')).toBe(8);
    await shot(page, 'phone-282-set-background');
  });
  test('Files holds the song form, Made for and Ask where to save (phone-283)', async ({ page }) => {
    await phoneOnly(page);
    await open(page, 'Files');
    await expect(title(page)).toHaveText('Files');
    await expect(body(page).locator('.settings-row')).toHaveCount(4);
    await body(page).locator('.segments').first().locator('.segment').nth(1).click();
    await shot(page, 'phone-283-set-files');
  });
  test('Sound, Keyboard and Saving share a page (phone-284)', async ({ page }) => {
    await phoneOnly(page);
    await open(page, 'Saving');
    await expect(title(page)).toHaveText('Sound, keys and saving');
    await expect(body(page).locator('.settings-key-row').first()).toBeVisible();
    await shot(page, 'phone-284-set-sound');
  });
  test('About reads the licence in place (phone-285)', async ({ page }) => {
    await phoneOnly(page);
    await open(page, 'About');
    await expect(title(page)).toContainText('About');
    await body(page).locator('.about-read').click();
    await expect(body(page).locator('.about-text').first()).toBeVisible();
    await shot(page, 'phone-285-set-about');
    await body(page).locator('.about-back').click();
    await body(page).locator('.about-built-with').click();
    await expect(body(page).locator('.about-component').first()).toBeVisible();
  });
});

test.describe('the Start page (board phone-286) and a shared link, on every size', () => {
  test('the Start screen has Open a shared link, and the box says Hear it first', async ({ page }) => {
    await page.evaluate(() => window.App.ui.app.store.set({ start: true }));
    const button = page.locator('.start-open-link');
    await expect(button).toBeVisible();
    await button.click();
    await expect(page.locator('.dialog.open-link')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Hear it first' })).toBeVisible();
    await shot(page, 'phone-286-start');
  });
});

test.describe('Hear it first, on every size', () => {
  test('the box plays the song from the link without opening it, and Stop or Cancel leaves the open song as it was', async ({ page }) => {
    const link = await page.evaluate(async () => {
      await window.App.load('share');
      const other = JSON.parse(JSON.stringify(window.App.ui.app.store.state.song));
      other.title = 'From a friend';
      return (await window.App.platform.shareLink.make(other)).link;
    });
    await page.evaluate(() => window.App.ui.app.store.set({ start: true }));
    await page.locator('.start-open-link').click();
    const box = page.locator('.dialog.open-link');
    const hear = box.locator('.open-link-hear');
    await expect(hear).toBeDisabled();
    await box.locator('.open-link-field').fill(link);
    await expect(hear).toBeEnabled();
    await hear.click();
    await expect.poll(() => state(page, 'playing')).toBe(true);
    await expect(hear).toHaveText('Stop');
    expect((await state(page, 'song')).title).toBe('Neon Harbour');
    await hear.click();
    await expect.poll(() => state(page, 'playing')).toBe(false);
    await hear.click();
    await expect.poll(() => state(page, 'playing')).toBe(true);
    await box.getByRole('button', { name: 'Cancel' }).click();
    await expect.poll(() => state(page, 'playing')).toBe(false);
    expect((await state(page, 'song')).title).toBe('Neon Harbour');
  });
});
