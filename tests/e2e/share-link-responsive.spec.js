// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-032. Share as a link on the desktop and the tablet (boards desktop-166 to 168, tablet-138 to 140): the
// Share stage's Send it as a link card, and the Open a shared link box that reads a pasted link offline. The phone's
// pages are tested with the phone's own (versions-share-pages-phone.spec.js).
/* global MutationObserver */
'use strict';
const { test, expect, checkPage } = require('../helpers/clean-page.js');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.addInitScript(() => { window.showOpenFilePicker = undefined; window.showSaveFilePicker = undefined; });
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
  await page.evaluate(() => {
    const App = window.App;
    const song = App.core.createSong({ title: 'Neon Harbour' });
    song.patterns[0].channels['1A'][0] = { note: 60, sample: 0 };
    App.ui.app.store.setSong(song);
    App.ui.app.store.set({ view: 'simple', stage: 'write', start: false });
  });
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

test('the Share stage holds Send it as a link: the link is made on the press, copied, and never sent anywhere', async ({ page, context }) => {
  const layout = await page.evaluate(() => document.getElementById('app').getAttribute('data-layout'));
  test.skip(layout === 'phone', 'the phone has its own pages');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  const requests = [];
  page.on('request', (r) => { if (!r.url().startsWith('file:') && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) requests.push(r.url()); });
  await page.getByRole('navigation', { name: 'Workspace' }).getByRole('button').filter({ hasText: 'Share' }).click();
  const card = page.getByRole('group', { name: 'Send it as a link' });
  await expect(card).toBeVisible({ timeout: 20000 });
  await expect(card).toContainText('never sent to a server');
  const before = requests.length;
  await card.getByRole('button', { name: 'Copy a link to this song' }).click();
  await expect(card.locator('.share-link-shown')).toContainText('#s=');
  await expect(card.locator('.share-link-said')).toContainText(/Link copied|select the link/);
  expect(requests.length).toBe(before);
});

test('when the browser refuses the clipboard, the old way of copying uses a field with a name (no field of the page lacks an id and a name)', async ({ page }) => {
  const layout = await page.evaluate(() => document.getElementById('app').getAttribute('data-layout'));
  test.skip(layout === 'phone', 'the phone has its own pages');
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.reject(new Error('refused')) } });
    window.__unnamed = [];
    new MutationObserver((records) => records.forEach((r) => r.addedNodes.forEach((n) => {
      const fields = n.nodeType === 1 ? [n, ...n.querySelectorAll('input, select, textarea')] : [];
      fields.forEach((f) => { if (/^(INPUT|SELECT|TEXTAREA)$/.test(f.tagName) && !f.id && !f.getAttribute('name')) window.__unnamed.push(f.tagName); });
    }))).observe(document.documentElement, { childList: true, subtree: true });
  });
  await page.getByRole('navigation', { name: 'Workspace' }).getByRole('button').filter({ hasText: 'Share' }).click();
  const card = page.getByRole('group', { name: 'Send it as a link' });
  await expect(card).toBeVisible({ timeout: 20000 });
  await card.getByRole('button', { name: 'Copy a link to this song' }).click();
  await expect(card.locator('.share-link-shown')).toContainText('#s=');
  await expect(card.locator('.share-link-said')).toContainText(/Link copied|select the link/);
  expect(await page.evaluate(() => window.__unnamed)).toEqual([]);
});

test('Open a shared link reads a pasted link, says what it is, and opens it as a new song', async ({ page, cleanPage }) => {
  const layout = await page.evaluate(() => document.getElementById('app').getAttribute('data-layout'));
  test.skip(layout === 'phone', 'the phone has its own pages');
  const link = await page.evaluate(() => window.App.platform.shareLink.make(window.App.ui.app.store.state.song, 'https://example.test/app/').then((r) => r.link));
  await page.evaluate(() => window.App.ui.app.store.setSong(window.App.core.createSong({ title: 'Other' })));
  await page.getByRole('navigation', { name: 'Workspace' }).getByRole('button').filter({ hasText: 'Share' }).click();
  await page.getByRole('button', { name: 'Open a shared link...' }).click();
  const dialog = page.getByRole('dialog', { name: 'Open a shared link' });
  await expect(dialog).toBeVisible();
  // Its label is tied to its field (a label tied to no field is a browser issue).
  await checkPage(cleanPage, page);
  await expect(dialog.getByRole('button', { name: 'Open as a new song' })).toBeDisabled();
  await dialog.getByRole('textbox').fill('https://example.test/app/#s=@@@');
  await expect(dialog).toContainText('damaged');
  await dialog.getByRole('textbox').fill(link);
  await expect(dialog).toContainText('Link read: Neon Harbour');
  await dialog.getByRole('button', { name: 'Open as a new song' }).click();
  await expect.poll(() => page.evaluate(() => window.App.ui.app.store.state.song.title)).toBe('Neon Harbour');
});
