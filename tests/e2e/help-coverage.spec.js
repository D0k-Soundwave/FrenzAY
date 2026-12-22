// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-016, UIX-020. Spec: docs/17-hover-help.md sections 1 and 6.
// Every item on screen that says it has help has words for it: the id is a
// row of the help text (an id with no row gets a stand-in, which this lists
// so it cannot go unseen), and no control a person can press is without a
// help id. Looks at each Simple stage, the Start screen, Pro view and the
// dialogs opened from the top bar.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
  await page.evaluate(() => window.App.load('help'));
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

// The ids on screen now that have no row and no listed stand-in.
const survey = (page) => page.evaluate(() => {
  const help = window.App.ui.help;
  const standIns = [];
  for (const el of document.querySelectorAll('[data-help]')) {
    const id = el.getAttribute('data-help');
    const e = help.entry(id);
    if (e.placeholder && !e.listed && standIns.indexOf(id) === -1) standIns.push(id);
  }
  return standIns;
});

const unhelped = (page) => page.evaluate(() => {
  const sel = 'button, a[href], input, select, textarea, [role=button], [role=tab], [role=radio], [role=slider], [role=menuitem], [role=switch], [role=checkbox], [role=option]';
  const out = [];
  for (const el of document.querySelectorAll(sel)) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    if (!el.closest('[data-help]')) out.push((el.getAttribute('aria-label') || el.textContent || el.tagName).trim().slice(0, 40));
  }
  return out;
});

async function setView(page, view, start) {
  await page.evaluate((v) => window.App.ui.app.store.set({ view: v, start: false }), view);
  if (start) await page.evaluate(() => window.App.ui.app.store.set({ start: true }));
}

async function visitStages(page, selector) {
  const count = await page.locator(selector).count();
  const found = { standIns: [], bare: [] };
  for (let i = 0; i < count; i++) {
    const tab = page.locator(selector).nth(i);
    if (!(await tab.isVisible()) || !(await tab.isEnabled())) continue;
    await tab.click();
    await page.waitForTimeout(250);
    for (const id of await survey(page)) if (found.standIns.indexOf(id) === -1) found.standIns.push(id);
    for (const name of await unhelped(page)) if (found.bare.indexOf(name) === -1) found.bare.push(name);
  }
  return found;
}

test('Simple view: every stage has help for everything on it', async ({ page }) => {
  await setView(page, 'simple');
  const found = await visitStages(page, '.simple-tabs .stage-tab');
  expect(found.standIns).toEqual([]);
  expect(found.bare).toEqual([]);
});

test('the Start screen has help for everything on it', async ({ page }) => {
  await setView(page, 'simple', true);
  await page.waitForTimeout(500);
  expect(await survey(page)).toEqual([]);
  expect(await unhelped(page)).toEqual([]);
});

// One test per stage (the seven stages of src/ui/frame.js): each stage loads its own code and draws its own screen,
// so the whole walk in one test ran past its time under load (the Firefox run, four times) while no single stage did.
for (const stage of ['write', 'sound', 'chords', 'arrange', 'convert', 'polish', 'export']) {
  test(`Pro view: the ${stage} stage has help for everything on it`, async ({ page }) => {
    await setView(page, 'pro');
    const found = await visitStages(page, `.stage-tabs.pro-only [data-stage="${stage}"]`);
    expect(found.standIns).toEqual([]);
    expect(found.bare).toEqual([]);
  });
}

async function openFromFile(page, item, group) {
  await page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('menu', { name: 'File' }).getByRole('menuitem', { name: item }).click();
  await page.waitForFunction((g) => window.App.loaded(g), group);
  await page.waitForTimeout(400);
}

test('Export and Settings have help for everything on them', async ({ page }) => {
  await setView(page, 'pro');
  await openFromFile(page, 'Save as…', 'export');
  const exportIds = await survey(page);
  const exportBare = await unhelped(page);
  await page.keyboard.press('Escape');
  await openFromFile(page, 'Settings…', 'settings');
  expect(exportIds.concat(await survey(page))).toEqual([]);
  expect(exportBare.concat(await unhelped(page))).toEqual([]);
});
