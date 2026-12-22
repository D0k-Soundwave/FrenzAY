// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-023, UIX-026, PLT-008. Start completely fresh (D0k, 15 December
// 2026, release 1): Settings' Saving section (on a phone, a row on the
// Sound, keys and saving page) offers to save the project, then asks to
// confirm in plain words what will be wiped, then clears everything the app
// keeps in this browser (its database, quick storage, caches and remembered
// folders) and starts again as a first visit. Cancel at either question
// wipes nothing. Every screen size, from a folder and from a web address.
/* global localStorage, indexedDB */
// Review pictures go to the review folder (tests/helpers/review-dir.js).
'use strict';
const path = require('node:path');
const { test, expect } = require('../helpers/clean-page.js');
const { reviewDir } = require('../helpers/review-dir.js');

const REVIEW = reviewDir();
const { PLATFORM } = require('../helpers/e2e-sets.js');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const OLD = 'Old state marker';

async function ready(page) {
  await page.evaluate(() => window.App.ui.app.ready);
  await expect.poll(() => page.evaluate(() => window.App.ui.app.store.state.song.title)).toBeTruthy();
}

// Everything the app keeps in this browser, as text: its quick storage and every record of its database.
const kept = (page) => page.evaluate(() => {
  const names = window.App.platform.STORAGE_NAMES;
  const quick = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k.indexOf(names.keyPrefix) === 0) quick[k] = localStorage.getItem(k);
  }
  return new Promise((resolve) => {
    const req = indexedDB.open(names.database);
    req.onerror = () => resolve({ quick, db: null });
    req.onsuccess = () => {
      const db = req.result;
      const stores = Object.values(names.stores).filter((s) => db.objectStoreNames.contains(s));
      if (!stores.length) { db.close(); resolve({ quick, db: {} }); return; }
      const tx = db.transaction(stores, 'readonly');
      const out = {};
      stores.forEach((s) => { const r = tx.objectStore(s).getAll(); r.onsuccess = () => { out[s] = r.result; }; });
      tx.oncomplete = () => { db.close(); resolve({ quick, db: out }); };
    };
  });
});

// Leaves old state everywhere the app keeps things: a setting in the database, a quick setting, the first-start
// answer, the colours, and a song with a marked title kept with its copies.
async function leaveOldState(page) {
  await page.evaluate((mark) => window.App.platform.ready().then((a) => a.setSetting('oldStateMarker', mark)), OLD);
  await page.evaluate((mark) => {
    const names = window.App.platform.STORAGE_NAMES;
    localStorage.setItem(names.keyPrefix + names.stores.SETTINGS + '/oldStateMarker', JSON.stringify({ value: mark, at: Date.now() }));
    localStorage.setItem(names.keyPrefix + names.stores.SETTINGS + '/startChoice', JSON.stringify({ value: 'classic', at: Date.now() }));
  }, OLD);
  await page.evaluate(() => window.App.ui.app.store.set({ theme: 'light' }));
  await page.evaluate((mark) => window.App.ui.app.store.edit((song) => { song.title = mark; return true; }), OLD);
  // The automatic copy is written about every 5 minutes (PLT-008): written now.
  await page.evaluate(() => window.App.ui.app.keeper.flush());
  await expect.poll(async () => JSON.stringify(await kept(page)).indexOf(OLD) !== -1 && JSON.stringify((await kept(page)).db).indexOf(OLD) !== -1, { timeout: 15000 }).toBe(true);
  // The app's own copy written: the hand-over made as the page goes is taken
  // out once the copy is written, so a record of the kept state read before
  // then would race the app's own autosave, not Start fresh.
  await expect.poll(() => page.evaluate(() => localStorage.getItem(window.App.platform.STORAGE_NAMES.keyPrefix + 'leaving')), { timeout: 15000 }).toBe(null);
}

// Settings' Start fresh button: in the Settings dialog's Saving section, or on the phone's Settings page.
async function pressStartFresh(page) {
  const layout = await page.evaluate(() => document.getElementById('app').getAttribute('data-layout'));
  if (layout === 'phone') {
    const row = page.locator('.pp-body .settings-row', { hasText: 'Start completely fresh' });
    if (!(await row.count())) {
      await page.evaluate(() => window.App.ui.app.store.set({ start: false }));
      await page.locator('.edge-button[data-edge="settings"]').click();
      await page.locator('.pp-list .pp-item', { hasText: 'Saving' }).first().click();
    }
    await row.scrollIntoViewIfNeeded();
    await row.getByRole('button', { name: 'Start fresh' }).click();
  } else {
    const dialog = page.getByRole('dialog', { name: 'Settings' });
    if (!(await dialog.count())) await page.evaluate(() => window.App.ui.app.showSettings());
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Saving', exact: true }).click();
    await expect(dialog.locator('.settings-row', { hasText: 'Start completely fresh' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Start fresh', exact: true }).click();
  }
}
const saveQuestion = (page) => page.getByRole('dialog', { name: 'Save your project first?' });
const wipeQuestion = (page) => page.getByRole('dialog', { name: 'Wipe everything and start fresh?' });
const closeSettings = (page) => page.evaluate(() => {
  const close = Array.from(document.querySelectorAll('.dialog.settings button')).find((b) => /Close/.test(b.textContent));
  if (close) close.click();
});

test('Start completely fresh: Cancel at either question wipes nothing; Save the project opens Save as with the project file', PLATFORM, async ({ page }, testInfo) => {
  const shot = (name) => (testInfo.project.name.startsWith('folder-') && testInfo.project.name !== 'folder-firefox' ? page.screenshot({ path: path.join(REVIEW, 'start-fresh-' + name + '-' + testInfo.project.name.slice(7) + '.png') }) : null);
  test.setTimeout(90000);
  await page.goto('index.html');
  await ready(page);
  await leaveOldState(page);
  const before = JSON.stringify(await kept(page));

  await pressStartFresh(page);
  await expect(saveQuestion(page)).toBeVisible();
  await shot('save');
  await saveQuestion(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(saveQuestion(page)).toHaveCount(0);

  await pressStartFresh(page);
  await saveQuestion(page).getByRole('button', { name: 'Go on without saving' }).click();
  await expect(wipeQuestion(page)).toBeVisible();
  // What will be wiped, in plain words, and what is not touched.
  for (const words of ['every song kept here', 'My sounds', 'all your settings', 'the files and folders it remembers', 'its offline copy', 'Files you have saved on this device are not touched']) {
    await expect(wipeQuestion(page)).toContainText(words);
  }
  await shot('confirm');
  await wipeQuestion(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(wipeQuestion(page)).toHaveCount(0);
  expect(await page.evaluate(() => window.App.platform.wiping === true)).toBe(false);

  await pressStartFresh(page);
  await saveQuestion(page).getByRole('button', { name: 'Save the project' }).click();
  const saveAs = page.locator('.dialog.export');
  await expect(saveAs).toBeVisible();
  await expect(saveAs.locator('.tile.file', { hasText: 'Project file' }).locator('input')).toBeChecked();
  await page.keyboard.press('Escape');
  await expect(wipeQuestion(page)).toHaveCount(0);
  await closeSettings(page);

  // Nothing was wiped: the song is still the marked one, and every kept record is still there.
  expect(await page.evaluate(() => window.App.ui.app.store.state.song.title)).toBe(OLD);
  const after = await kept(page);
  expect(JSON.stringify(after).indexOf(OLD)).not.toBe(-1);
  expect(Object.keys(after.quick).sort()).toEqual(Object.keys(JSON.parse(before).quick).sort());
});

test('Start completely fresh wipes everything the app keeps and starts again as a first visit, reading nothing of the old state', PLATFORM, async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('index.html');
  await ready(page);
  // What a first visit is: the demo song in Simple, on the Start screen, the default colours.
  const first = await page.evaluate(() => { const s = window.App.ui.app.store.state; return { title: s.song.title, view: s.view, start: s.start, theme: s.theme }; });
  await leaveOldState(page);

  await pressStartFresh(page);
  await saveQuestion(page).getByRole('button', { name: 'Go on without saving' }).click();
  const loaded = page.waitForEvent('load', { timeout: 30000 });
  await wipeQuestion(page).getByRole('button', { name: 'Wipe and start fresh' }).click();
  await loaded;
  await ready(page);

  // A first visit: the same song, view, screen and colours, no song offered for restoring.
  const now = await page.evaluate(() => { const s = window.App.ui.app.store.state; return { title: s.song.title, view: s.view, start: s.start, theme: s.theme }; });
  expect(now).toEqual(first);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // Nothing of the old state is kept anywhere: not the marker, not the marked song or its copies, not the
  // first-start answer (the test set-up answers "Skip" again only where no answer is kept).
  const after = await kept(page);
  expect(JSON.stringify(after).indexOf(OLD)).toBe(-1);
  const names = await page.evaluate(() => window.App.platform.STORAGE_NAMES);
  const answer = after.quick[names.keyPrefix + names.stores.SETTINGS + '/startChoice'];
  expect(answer ? JSON.parse(answer).value : null).not.toBe('classic');
  // The app keeps working afterwards: a setting changed now is kept.
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('afterFresh', 1)));
  expect(await page.evaluate(() => window.App.platform.ready().then((a) => a.getSetting('afterFresh')))).toBe(1);
});
