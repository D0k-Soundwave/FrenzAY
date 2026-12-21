// SPDX-License-Identifier: GPL-3.0-or-later
// A clean browser console (D0k, 13 December 2026; no requirement id yet). Opens the
// app's screens in Simple and Pro view: the Start screen, every stage, every
// Pro display mode and layout, the selected note's panel, and every item of
// every menu (the dialogs, sheets and panels they open), and fails on any
// console error or warning, any page error, any failed request and, in
// Chromium, any issue the browser's DevTools would list (the Audits domain:
// form fields without an id or name, labels not tied to a field, autocomplete,
// deprecated features and the like). The same rules are also checked in the
// page itself, so Firefox is held to them too: every form field has an id or
// a name, ids are unique, and every label is tied to a field. Runs at every
// size the browser projects use: desktop, tablet and phone, held sideways.
//
// The listening is the shared page watcher's (tests/helpers/clean-page.js): this
// spec only walks the screens, naming each step, and checks the form rules in
// the page after each. The wider walk (songs, lessons, Help, links, drops) is
// clean-console-wide-responsive.spec.js.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { test, expect, markStep, checkPage, idle } = require('../helpers/clean-page.js');
const { PAGE_CHECK } = require('../helpers/e2e-sets.js');

const MENU_NAMES = ['File', 'Edit', 'View', 'Song', 'Pattern', 'Blocks', 'Sounds', 'Instrument', 'Tools', 'Help'];
// Items left out of the crawl, with why: Open, Print and Record hand over to
// the system (a file picker, the print dialog, the microphone), not to a
// screen of the app; Play makes sound, whose timing on a loaded machine or
// the stand-in sound device of the GitHub runners is the sound tests' work
// (Firefox once stopped the sound worklet under load with "Script terminated
// by timeout", 13 December 2026), and opens no screen.
const SKIP_ITEMS = /^(Open|Print|Record|Play)/;

// A short rest, then until the app's loader is idle: a lazy load is never cut
// short by the next step.
async function settle(page) {
  await page.waitForTimeout(300);
  await idle(page);
}

// Closes whatever is open (menus, dialogs, sheets) as a person would, with
// Escape, then starts a fresh page: a closing menu sheet on a phone can still
// take the next press.
async function closeAll(page, view) {
  for (let i = 0; i < 4; i += 1) {
    const open = await page.evaluate(() => !!document.querySelector('#app [aria-expanded=true][aria-haspopup]') ||
      Array.from(document.querySelectorAll('[role=dialog], [role=menu], [role=alertdialog]')).some((e) => e.getClientRects().length > 0));
    if (!open) break;
    await page.keyboard.press('Escape');
    await page.waitForTimeout(120);
  }
  await start(page, view);
}

async function start(page, view) {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  // Once a step has changed the song, a new page opens with the offer to
  // bring it back: its console is watched like every screen's, then it is
  // declined (it has no Escape by design).
  const discard = page.locator('.dialog.restore [data-help="restore.discard"]');
  if (await discard.isVisible()) { await discard.click(); await page.waitForTimeout(150); }
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
  await page.evaluate((v) => window.App.ui.app.store.set({ view: v, start: false }), view);
  await settle(page);
}

// The visible menu names and, for each, its item labels (not the ones that open a list under them).
async function openMenu(page, name) {
  const bar = page.getByRole('navigation', { name: 'Main menu' });
  if (await bar.isVisible() && !(await page.locator('#app .menubar .menu-button').isVisible())) {
    const b = bar.getByRole('button', { name, exact: true });
    if (!(await b.isVisible())) return null;
    await b.click().catch((e) => { throw new Error(name + ' on the menu bar: ' + e.message.split('\n').slice(0, 20).join(' ').replace(/\s+/g, ' ')); });
  } else {
    const button = page.locator('#app .menubar .menu-button');
    if (!(await button.isVisible())) return null;
    // A phone's Menu button opens pages, not a list of menus (boards phone-215 to phone-222): those pages are crawled, with
    // their console, in menu-settings-pages-phone.spec.js.
    if (await page.locator('#app[data-layout="phone"]').count()) return null;
    const panel = page.getByRole('menu', { name: 'Menu', exact: true });
    // The press can open the sheet before the click has finished, and the
    // sheet then covers the button; the menu is open, which is what counts.
    await button.click({ timeout: 3000 }).catch(async (e) => { if (await panel.isVisible()) return; throw new Error('Menu button: ' + e.message.split('\n').slice(0, 20).join(' ').replace(/\s+/g, ' ')); });
    const head = panel.getByRole('menuitem', { name, exact: true });
    if (!(await head.count())) { await page.keyboard.press('Escape'); return null; }
    await head.click().catch((e) => { throw new Error(name + ' in the Menu panel: ' + e.message.split('\n').slice(0, 20).join(' ').replace(/\s+/g, ' ')); });
  }
  const menu = page.getByRole('menu', { name, exact: true });
  await expect(menu).toBeVisible();
  // Simple view keeps Pro-only items under Show more.
  const more = menu.locator('.menu-show-more');
  if (await more.count() && await more.isVisible()) await more.click().catch((e) => { throw new Error('Show more: ' + e.message.split('\n').slice(0, 20).join(' ').replace(/\s+/g, ' ')); });
  return menu;
}

async function itemsOf(page, name, view) {
  const menu = await openMenu(page, name);
  if (!menu) return [];
  const labels = await menu.evaluate((m) => Array.from(m.querySelectorAll('[role^=menuitem]'))
    .filter((b) => !b.disabled && b.getAttribute('aria-disabled') !== 'true' && !b.getAttribute('aria-haspopup') && !b.classList.contains('menu-show-more') && !b.classList.contains('menu-name') && b.offsetParent !== null)
    .map((b) => (b.getAttribute('aria-label') || b.textContent || '').trim()));
  await closeAll(page, view);
  return labels;
}

async function crawl(page, watch, view, notReached) {
  // A step that cannot be taken fails in seconds, not at the test's end.
  page.setDefaultTimeout(8000);
  const at = async (where) => { markStep(page, view + ': ' + where); await settle(page); await checkPage(watch, page); };

  await start(page, view);
  await at('loaded');
  // The page names its icon, so the browser never asks for a favicon.ico
  // that is not there (a headless browser does not ask, so it is checked here).
  const icons = await page.evaluate(() => Array.from(document.querySelectorAll('link[rel~=icon]')).map((l) => l.getAttribute('href')));
  if (!icons.length) watch.add('page rule', 'the page names no icon (link rel=icon)', { step: view + ': loaded' });
  for (const href of icons) if (/^[a-z]+:|^\//i.test(href) || !fs.existsSync(path.join(__dirname, '..', '..', href))) watch.add('page rule', 'icon not in the folder, or not a relative link: ' + href, { step: view + ': loaded' });

  // The Start screen.
  await page.evaluate(() => window.App.ui.app.store.set({ start: true }));
  await at('Start screen');
  await page.evaluate(() => window.App.ui.app.store.set({ start: false }));

  // Every stage.
  const tabs = page.locator('nav.stage-tabs .stage-tab:not(.stage-more)');
  const count = await tabs.count();
  for (let i = 0; i < count; i += 1) {
    const tab = tabs.nth(i);
    if (!(await tab.isVisible()) || !(await tab.isEnabled())) continue;
    const name = ((await tab.getAttribute('aria-label')) || (await tab.textContent()) || '').trim();
    await tab.click();
    await at('stage ' + name);
  }
  await start(page, view);

  // Pro: every layout and display mode.
  if (view === 'pro') {
    for (const layout of ['standard', 'classic', 'timeline']) {
      for (const mode of ['tracker', 'roll', 'notation', 'tab', 'split']) {
        await page.evaluate(([l, m]) => window.App.ui.app.store.set({ proLayout: l, displayMode: m }), [layout, mode]);
        await at('layout ' + layout + ', display ' + mode);
      }
    }
    await page.evaluate(() => window.App.ui.app.store.set({ proLayout: 'standard', displayMode: 'roll' }));
  }

  // A note chosen on the roll: the selected note's panel.
  const roll = page.getByRole('group', { name: 'Piano roll' });
  if (await roll.count() && await roll.first().isVisible()) {
    const box = await roll.first().boundingBox();
    await page.mouse.click(box.x + box.width * 0.2, box.y + Math.min(box.height / 2, 120));
    await at('a note chosen on the roll');
    await start(page, view);
  }

  // Every item of every menu.
  for (const name of MENU_NAMES) {
    let labels = [];
    try { labels = await itemsOf(page, name, view); } catch (e) { notReached.push('menu ' + name + ': ' + String(e.message).split('\n').slice(0, 4).join(' ').replace(/\s+/g, ' ')); await start(page, view); }
    for (let i = 0; i < labels.length; i += 1) {
      if (SKIP_ITEMS.test(labels[i])) continue;
      const where = 'menu ' + name + ' > ' + labels[i].replace(/\s+/g, ' ').slice(0, 40);
      try {
        const menu = await openMenu(page, name);
        if (!menu) break;
        const item = menu.locator('[role^=menuitem]').filter({ hasText: labels[i] }).first();
        if (!(await item.count()) || !(await item.isVisible()) || !(await item.isEnabled())) { await start(page, view); continue; }
        const download = page.waitForEvent('download', { timeout: 600 }).catch(() => null);
        await item.click();
        await download;
        await at(where);
        await closeAll(page, view);
      } catch (e) {
        // Not a console finding: the crawl could not press it. Listed, and the page starts again.
        notReached.push(where + ': ' + String(e.message).split('\n').slice(0, 4).join(' ').replace(/\s+/g, ' '));
        await start(page, view);
      }
    }
  }
}

for (const view of ['simple', 'pro']) {
  test(`${view} view: no console errors, warnings, failed requests or DevTools issues on any screen`, async ({ page, cleanPage }, testInfo) => {
    test.setTimeout(600000);
    const notReached = [];
    await crawl(page, cleanPage, view, notReached);
    for (const x of notReached) testInfo.annotations.push({ type: 'not reached', description: x });
    // Every step was taken: a screen the crawl could not open is not proved clean.
    expect(notReached).toEqual([]);
  });
}

// The same walk again at the two desktop sizes people most often have, in the installed Chrome and Edge
// (QAL-001; D0k, 21 December 2026): their Issues panel is the one he reads.
for (const size of PAGE_CHECK.sizes) {
  test.describe(`at ${size.width} x ${size.height}`, () => {
    test.use({ viewport: size });
    for (const view of ['simple', 'pro']) {
      test(`${view} view at ${size.width} x ${size.height}: no console errors, warnings, failed requests or DevTools issues on any screen`, async ({ page, cleanPage }, testInfo) => {
        test.skip(!PAGE_CHECK.projects.test(testInfo.project.name), 'looked at in the installed Chrome and Edge only');
        test.setTimeout(600000);
        const notReached = [];
        await crawl(page, cleanPage, view, notReached);
        for (const x of notReached) testInfo.annotations.push({ type: 'not reached', description: x });
        expect(notReached).toEqual([]);
      });
    }
  });
}
