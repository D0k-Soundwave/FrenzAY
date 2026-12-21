// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-021, UIX-032, UIX-034, UIX-035. The phone held sideways: the Versions, Fits in my game, Share and Export
// pages (boards phone-264 to phone-279). Each page has Back to the song (or one level up), the mini-player with
// Flip, a scrolling body under a fixed header, and every action wired to the one the app already has. Versions are
// kept inside the project; the game size is a Settings guide; a link carries the song after the #.
// Review pictures go to capture-out/review/c551, named after the boards.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('../helpers/clean-page.js');
const { openEdge, backToSong } = require('../helpers/phone-nav.js');

const SHOTS = path.join(__dirname, '..', '..', 'capture-out', 'review', 'c551');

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
const header = (page) => page.locator('.pp-header');
const body = (page) => page.locator('.pp-body');
async function furniture(page) {
  await expect(header(page).getByRole('button', { name: 'Back to the song' })).toBeVisible();
  await expect(header(page).locator('.pp-mini-play')).toBeVisible();
  await expect(header(page).locator('.pp-time')).toBeVisible();
}
const title = (page) => header(page).locator('.pp-title');
async function share(page, item) {
  await openEdge(page, 'share');
  await page.locator('.pp-list .pp-item', { hasText: item }).click();
  await expect(body(page)).toBeVisible();
}
const store = (page, fn, arg) => page.evaluate(fn, arg);

test('Versions (board 264, 265): the list, Keep opens its own page, and a kept version is saved inside the project file', async ({ page }) => {
  await phoneOnly(page);
  await openEdge(page, 'versions');
  await expect(title(page)).toHaveText('Versions');
  await furniture(page);
  await expect(page.locator('.pp-version.now')).toBeVisible();
  await page.locator('.pp-keep').click();
  await expect(title(page)).toHaveText('Keep a version');
  await expect(header(page).locator('.pp-up')).toContainText('Versions');
  await shot(page, 'phone-265-versions-keep');
  const field = page.locator('.pp-keep-field');
  await field.fill('First draft');
  await page.getByRole('button', { name: 'Keep version' }).click();
  await expect(title(page)).toHaveText('Versions');
  await expect(page.locator('.pp-version[data-version="0"]')).toContainText('First draft');
  await shot(page, 'phone-264-versions');
  // inside the project file, and back from it
  const back = await page.evaluate(() => {
    const song = window.App.ui.app.store.state.song;
    const file = window.App.core.writeProject(song);
    const read = window.App.core.readProject(file.text);
    return { ok: file.ok && read.ok, names: read.song.versions.map((v) => v.name), titles: read.song.versions.map((v) => v.song.title) };
  });
  expect(back).toEqual({ ok: true, names: ['First draft'], titles: ['Neon Harbour'] });
});

test('Versions (board 266): Hear and Go back switch at the same place with an Undo, and Flip swaps the last two, also after a reload of the project', async ({ page }) => {
  await phoneOnly(page);
  const tunes = () => page.evaluate(() => window.App.ui.app.store.state.song.patterns[0].parts.tune.length);
  await openEdge(page, 'versions');
  await page.locator('.pp-keep').click();
  await page.locator('.pp-keep-field').fill('A');
  await page.getByRole('button', { name: 'Keep version' }).click();
  await store(page, () => { const s = window.App.ui.app.store; s.edit((song) => { song.patterns[0].parts.tune.pop(); return true; }, null, null); });
  expect(await tunes()).toBe(2);
  await page.locator('.pp-keep').click();
  await page.locator('.pp-keep-field').fill('B');
  await page.getByRole('button', { name: 'Keep version' }).click();
  await expect(page.locator('.pp-mini-flip')).toBeVisible();
  await page.locator('.pp-version[data-version="0"] .pp-version-back').click();
  expect(await tunes()).toBe(3);
  await expect(page.locator('.pp-banner')).toContainText('Switched to A');
  await shot(page, 'phone-266-versions-flip');
  await page.locator('.pp-banner-undo').click();
  expect(await tunes()).toBe(2);
  // going back was one Undo step
  await page.locator('.pp-version[data-version="0"] .pp-version-back').click();
  expect(await tunes()).toBe(3);
  await store(page, () => window.App.ui.app.store.undo());
  expect(await tunes()).toBe(2);
  expect(await page.evaluate(() => window.App.ui.app.store.snapshots().length)).toBe(2);
  // the project reopened: the versions are there, so Flip is too
  await page.evaluate(() => {
    const App = window.App;
    const file = App.core.writeProject(App.ui.app.store.state.song);
    App.ui.app.store.setSong(App.core.readProject(file.text).song);
  });
  await backToSong(page);
  await expect(page.locator('.pp-flip')).toBeVisible();
  await page.locator('.pp-flip').click();
  expect(await tunes()).toBe(3);
});

test('Fits in my game (board 267): the answer, the room and the time against the game size, the three answers, and the size in Settings', async ({ page }) => {
  await phoneOnly(page);
  await page.locator('.pp-fits').click();
  await expect(title(page)).toHaveText('Fits in my game');
  await expect(page.locator('.pp-fits-page .pp-answer')).toContainText(/Fits a game|Fits a stand-alone tune|Too big/, { timeout: 30000 });
  await expect(page.locator('.pp-fits-page')).toContainText('Your game size is 6 KB (Settings). It is only a guide.');
  await expect(page.locator('.pp-answer-card')).toHaveCount(3);
  await expect(page.getByRole('button', { name: 'Change the game size' })).toBeVisible();
  await furniture(page);
  await shot(page, 'phone-267-fits-simple');
  expect(await page.evaluate(() => window.App.ui.app.store.state.gameKb)).toBe(6);
  await page.evaluate(() => window.App.ui.app.store.set({ gameKb: 2 }));
  await expect(page.locator('.pp-fits-page')).toContainText('Your game size is 2 KB');
});

test('Fits in my game (board 268): Pro shows every figure', async ({ page }) => {
  await phoneOnly(page);
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'pro' }));
  await openEdge(page, 'song');
  await page.locator('.pp-list .pp-item', { hasText: 'Fits in my game' }).click();
  await expect(page.locator('.pp-fits-page.pro')).toContainText('Memory (bytes)', { timeout: 30000 });
  await expect(page.locator('.pp-fits-page.pro')).toContainText('Slowest frame');
  await expect(page.locator('.pp-fits-page.pro .pp-check')).toHaveCount(3);
  await shot(page, 'phone-268-fits-pro');
});

test('Settings holds the game size: a guide, 6 KB at first', async ({ page }) => {
  await phoneOnly(page);
  await openEdge(page, 'settings');
  await page.locator('.pp-list .pp-item', { hasText: 'Game size' }).click();
  const field = page.locator('.settings-game-kb');
  await expect(field).toBeVisible();
  await expect(field).toHaveValue('6');
  await expect(page.locator('.settings-row', { has: field })).toContainText('only a guide');
  await field.fill('8');
  await field.dispatchEvent('change');
  expect(await page.evaluate(() => window.App.ui.app.store.state.gameKb)).toBe(8);
});

test('Share (board 269): nine pages in Pro, eight in Simple, each reached from the hub', async ({ page }) => {
  await phoneOnly(page);
  await openEdge(page, 'share');
  await expect(title(page)).toHaveText('Share');
  await furniture(page);
  await expect(page.locator('.pp-list .pp-item')).toHaveCount(8);
  await expect(page.locator('.pp-list .pp-badge')).toHaveText('New');
  await shot(page, 'phone-269-share-hub');
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'pro' }));
  await expect(page.locator('.pp-list .pp-item')).toHaveCount(9);
});

test('Play on a Spectrum (board 270): the size, Hear, Save the .tap, How to get it onto your Spectrum and More formats', async ({ page }) => {
  await phoneOnly(page);
  await share(page, 'Play on a Spectrum');
  await expect(title(page)).toHaveText('Play on a Spectrum');
  await expect(header(page).locator('.pp-up')).toContainText('Share');
  await expect(page.locator('.pp-size-bytes')).toContainText('bytes');
  await expect(page.getByRole('button', { name: 'Save Neon Harbour.tap' })).toBeVisible();
  await shot(page, 'phone-270-share-spectrum');
  await page.getByRole('button', { name: 'Hear the file' }).click();
  await expect.poll(() => page.evaluate(() => window.App.ui.app.store.state.playing)).toBe(true);
  await page.getByRole('button', { name: 'Hear the file' }).click();
  await page.getByRole('button', { name: 'How to get it onto your Spectrum' }).click();
  await expect(title(page)).toHaveText('Get it onto your Spectrum');
  await expect(page.locator('.pp-way')).toHaveCount(2);
  await expect(page.locator('.pp-way[data-way="sd"] .pp-steps li')).toHaveCount(4);
  await expect(page.locator('.pp-way[data-way="emulator"] .pp-steps li')).toHaveCount(3);
  await shot(page, 'phone-275-share-steps');
  await header(page).locator('.pp-up').click();
  await expect(title(page)).toHaveText('Share');
});

test('A sound file (board 271): WAV, with MP3 shown off', async ({ page }) => {
  await phoneOnly(page);
  await share(page, 'A sound file');
  await expect(page.locator('.pp-tab[data-kind="wav"]')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('.pp-tab[data-kind="mp3"]')).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Save Neon Harbour.wav' })).toBeVisible();
  await expect(body(page)).toContainText('MP3 is shown off until it is built');
  await shot(page, 'phone-271-share-file');
});

test('Send it as a link (boards 272, 273): the song packed after #, copied, then read from the pasted link offline', async ({ page, context }) => {
  await phoneOnly(page);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  await share(page, 'Send it as a link');
  await expect(page.locator('.pp-link-field')).toHaveValue(/#s=/, { timeout: 15000 });
  await expect(body(page)).toContainText('never sent to a server');
  await page.getByRole('button', { name: 'Copy a link to this song' }).click();
  await expect(page.locator('.pp-link-said')).toContainText(/Link copied|select the link/);
  await shot(page, 'phone-272-share-link');
  const link = await page.locator('.pp-link-field').inputValue();
  expect(link.length).toBeGreaterThan(40);
  // a different song is open, then the link is opened
  await page.evaluate(() => { const App = window.App; App.ui.app.store.setSong(App.core.createSong({ title: 'Other' })); });
  await header(page).locator('.pp-up').click();
  await page.locator('.pp-list .pp-item', { hasText: 'Open a shared link' }).click();
  await expect(title(page)).toHaveText('Open a shared link');
  await expect(page.getByRole('button', { name: 'Open this song' })).toBeDisabled();
  await page.locator('.pp-link-field').fill('nothing to see');
  await expect(page.locator('.pp-link-said')).toContainText('no song');
  await page.locator('.pp-link-field').fill(link);
  await expect(page.locator('.pp-link-said')).toContainText('Link read: Neon Harbour');
  await shot(page, 'phone-273-share-open');
  await page.getByRole('button', { name: 'Open this song' }).click();
  await expect.poll(() => page.evaluate(() => window.App.ui.app.store.state.song.title)).toBe('Neon Harbour');
  await expect(header(page)).toBeHidden();
});

test('More formats and Save as (boards 276, 277): tick files, then Save takes them to the Export panel', async ({ page }) => {
  await phoneOnly(page);
  await share(page, 'More formats');
  await expect(title(page)).toHaveText('More formats');
  await expect(page.locator('.pp-format[aria-checked="true"]')).toHaveCount(2);
  await expect(page.locator('.pp-format[data-format="wav"]')).toBeVisible();
  await shot(page, 'phone-276-share-formats');
  await page.locator('.pp-format[data-format="wav"]').click();
  await page.getByRole('button', { name: 'Save 3 files' }).click();
  await expect(title(page)).toHaveText('Save as');
  await expect(page.locator('.pp-export-host .export-go')).toBeVisible({ timeout: 30000 });
  await expect(page.locator('.pp-export-host .export-go')).toContainText('3');
  await shot(page, 'phone-277-share-save');
});

test('Earlier copies (board 278)', async ({ page }) => {
  await phoneOnly(page);
  await share(page, 'Earlier copies');
  await expect(title(page)).toHaveText('Earlier copies');
  await expect(page.getByRole('button', { name: 'Don\'t restore' })).toBeVisible();
  await shot(page, 'phone-278-share-earlier');
  await page.getByRole('button', { name: 'Don\'t restore' }).click();
  await expect(title(page)).toHaveText('Share');
});

test('Export in Pro (board 279): the Export panel in its page, the button at the foot', async ({ page }) => {
  await phoneOnly(page);
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'pro' }));
  await openEdge(page, 'share');
  await expect(title(page)).toHaveText('Export');
  await page.locator('.pp-list .pp-item', { hasText: 'Export...' }).click();
  await expect(page.locator('.pp-export-host .export-go')).toBeVisible({ timeout: 30000 });
  await shot(page, 'phone-279-export-pro');
});

test('the pages hold within the screen and their buttons are 44 px', async ({ page }) => {
  await phoneOnly(page);
  for (const item of ['Play on a Spectrum', 'A sound file', 'Send it as a link', 'Open a shared link', 'Get it onto your Spectrum', 'More formats']) {
    await share(page, item);
    const r = await page.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, small: Array.from(document.querySelectorAll('.pp-body button:not([disabled]), .pp-body .pp-big')).filter((b) => b.offsetParent && b.getBoundingClientRect().height < 43.5).map((b) => b.textContent.trim()) }));
    expect(r.over).toBeLessThanOrEqual(0);
    expect(r.small).toEqual([]);
    await header(page).locator('.pp-up').click();
    await backToSong(page);
  }
});

test('a page opened from a link (board 274, desktop-167, tablet-139): plays, Open in the app, Save, Copy the link, no Back button', async ({ page }) => {
  const link = await page.evaluate(() => window.App.platform.shareLink.make(window.App.ui.app.store.state.song, ''));
  expect(link.ok).toBe(true);
  await page.goto('about:blank');
  await page.goto('index.html' + link.link);
  await page.evaluate(() => window.App.ui.app.ready);
  const shared = page.locator('.shared-page');
  await expect(shared).toBeVisible({ timeout: 30000 });
  await expect(shared).toContainText('Neon Harbour');
  await expect(shared).toContainText('Shared song');
  await expect(shared).toContainText('Nothing was sent to a server');
  await expect(shared.getByRole('button', { name: 'Save to open in my own copy' })).toBeVisible();
  await expect(shared.getByRole('button', { name: 'Copy the link' })).toBeVisible();
  await expect(shared.getByRole('button', { name: /back/i })).toHaveCount(0);
  await shot(page, 'phone-274-share-opened');
  await shared.locator('.shared-play').click();
  await expect.poll(() => page.evaluate(() => window.App.ui.app.store.state.playing)).toBe(true);
  await shared.locator('.shared-play').click();
  await shared.getByRole('button', { name: 'Open in ' + (await page.evaluate(() => window.App.identity.name)) }).click();
  await expect(shared).toBeHidden();
  expect(await page.evaluate(() => window.location.hash)).toBe('');
  expect(await page.evaluate(() => window.App.ui.app.store.state.song.title)).toBe('Neon Harbour');
});
