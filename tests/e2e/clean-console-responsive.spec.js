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
// With CONSOLE_AUDIT_DIR set, it writes what it found there as JSON instead
// of failing (the audit's own record).
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('@playwright/test');

// Messages that come from the browser itself, which the app cannot change.
// One line each: [browser, what, why].
const ALLOWED = [
  ['firefox', /scroll-linked positioning effect/, 'Firefox advice, not an error: the roll\'s ruler and loop strip follow its scrolling by design (roll.js); written once per page'],
  ['firefox', /Script terminated by timeout at:[\s\S]*process@blob:/, 'Firefox stops the sound worklet\'s process() for one block when the machine is too busy to keep time (seen only with 8 browsers running at once); the sound tests own sound timing'],
];

const MENU_NAMES = ['File', 'Edit', 'View', 'Song', 'Pattern', 'Blocks', 'Sounds', 'Instrument', 'Tools', 'Help'];
// Items left out of the crawl, with why: Open, Print and Record hand over to
// the system (a file picker, the print dialog, the microphone), not to a
// screen of the app; Play makes sound, whose timing on a loaded machine or
// the stand-in sound device of the GitHub runners is the sound tests' work
// (Firefox once stopped the sound worklet under load with "Script terminated
// by timeout", 13 December 2026), and opens no screen.
const SKIP_ITEMS = /^(Open|Print|Record|Play)/;

function allowed(browserName, text) {
  return ALLOWED.some(([b, what]) => (b === '*' || b === browserName) && what.test(text));
}

// In the page: form fields without an id or name, ids used twice, and labels
// tied to no field.
function domIssues() {
  const out = [];
  const show = (el) => el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : '') +
    (el.getAttribute('data-help') ? '[data-help=' + el.getAttribute('data-help') + ']' : '');
  const fields = document.querySelectorAll('input, select, textarea');
  for (const el of fields) {
    if (!el.id && !el.name) out.push('form field without id or name: ' + show(el));
  }
  const ids = {};
  for (const el of document.querySelectorAll('[id]')) ids[el.id] = (ids[el.id] || 0) + 1;
  for (const id of Object.keys(ids)) if (ids[id] > 1) out.push('id used ' + ids[id] + ' times: ' + id);
  for (const label of document.querySelectorAll('label')) {
    const f = label.getAttribute('for');
    if (f) { if (!document.getElementById(f)) out.push('label for a missing id: ' + f); continue; }
    if (!label.querySelector('input, select, textarea, button, meter, output, progress')) out.push('label tied to no field: ' + show(label) + ' "' + (label.textContent || '').trim().slice(0, 30) + '"');
  }
  return out;
}

async function watch(page, browserName, found) {
  const where = { now: 'loading' };
  const add = (kind, text) => {
    if (allowed(browserName, text)) return;
    const key = kind + ' | ' + text;
    if (!found[key]) found[key] = { kind, text, where: [], count: 0 };
    found[key].count += 1;
    if (found[key].where.indexOf(where.now) === -1 && found[key].where.length < 12) found[key].where.push(where.now);
  };
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') add('console ' + m.type(), m.text().slice(0, 300) + (m.location() && m.location().url ? ' @ ' + m.location().url.replace(/^.*?\/(src|vendor|shells)\//, '$1/') : ''));
  });
  page.on('pageerror', (e) => add('page error', e.message + ' @ ' + (String(e.stack).match(/src\/[^\s)]+/g) || ['?']).slice(0, process.env.CONSOLE_AUDIT_DIR ? 12 : 1).join(' < ')));
  page.on('requestfailed', (r) => {
    const why = (r.failure() && r.failure().errorText) || '';
    // A download the test does not take, or a request the app itself stopped.
    if (/ERR_ABORTED|NS_BINDING_ABORTED/.test(why) && !/\.(js|css|png|svg|ico|woff2|webmanifest)$/.test(r.url())) return;
    add('failed request', r.url().replace(/^.*?\/\/[^/]+\//, '/') + ' ' + why);
  });
  page.on('response', (r) => { if (r.status() >= 400) add('HTTP ' + r.status(), r.url().replace(/^.*?\/\/[^/]+\//, '/')); });
  if (browserName === 'chromium') {
    const cdp = await page.context().newCDPSession(page);
    cdp.on('Audits.issueAdded', ({ issue }) => {
      const d = issue.details || {};
      const sub = d.genericIssueDetails ? d.genericIssueDetails.errorType : d.deprecationIssueDetails ? d.deprecationIssueDetails.type : '';
      const node = d.genericIssueDetails && d.genericIssueDetails.violatingNodeAttribute ? ' ' + d.genericIssueDetails.violatingNodeAttribute : '';
      add('DevTools issue', issue.code + (sub ? ' ' + sub : '') + node);
    });
    await cdp.send('Audits.enable');
  }
  return { where, add, check: async () => { for (const x of await page.evaluate(domIssues)) add('page rule', x); } };
}

async function settle(page) {
  await page.waitForTimeout(300);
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

async function crawl(page, browserName, view, notReached) {
  const found = {};
  // A step that cannot be taken fails in seconds, not at the test's end.
  page.setDefaultTimeout(8000);
  const w = await watch(page, browserName, found);
  const at = async (where) => { w.where.now = view + ': ' + where; await settle(page); await w.check(); };

  await start(page, view);
  await at('loaded');
  // The page names its icon, so the browser never asks for a favicon.ico
  // that is not there (a headless browser does not ask, so it is checked here).
  const icons = await page.evaluate(() => Array.from(document.querySelectorAll('link[rel~=icon]')).map((l) => l.getAttribute('href')));
  if (!icons.length) w.add('page rule', 'the page names no icon (link rel=icon)');
  for (const href of icons) if (/^[a-z]+:|^\//i.test(href) || !fs.existsSync(path.join(__dirname, '..', '..', href))) w.add('page rule', 'icon not in the folder, or not a relative link: ' + href);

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
  return found;
}

for (const view of ['simple', 'pro']) {
  test(`${view} view: no console errors, warnings, failed requests or DevTools issues on any screen`, async ({ page, browserName }, testInfo) => {
    test.setTimeout(600000);
    const notReached = [];
    const found = await crawl(page, browserName, view, notReached);
    const list = Object.values(found);
    for (const x of notReached) testInfo.annotations.push({ type: 'not reached', description: x });
    if (process.env.CONSOLE_AUDIT_DIR) {
      fs.mkdirSync(process.env.CONSOLE_AUDIT_DIR, { recursive: true });
      fs.writeFileSync(path.join(process.env.CONSOLE_AUDIT_DIR, testInfo.project.name + '-' + view + '.json'), JSON.stringify({ list, notReached }, null, 1));
      return;
    }
    expect(list.map((x) => x.kind + ': ' + x.text + ' (' + x.where.join('; ') + ')')).toEqual([]);
    // Every step was taken: a screen the crawl could not open is not proved clean.
    expect(notReached).toEqual([]);
  });
}
