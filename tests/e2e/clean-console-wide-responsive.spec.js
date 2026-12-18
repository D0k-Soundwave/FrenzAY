// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: QAL-001. The wide page crawl. Opens what the menu-and-stage crawl
// (clean-console-responsive.spec.js) does not: a first open with nothing
// kept, tips switched on, edit mode with notes typed in every Pro layout,
// playing for two seconds, a sweep of every visible button on every Simple
// stage and every Pro layout, every shipped song and starter, every lesson
// step by step, the Help pages, the phone's Menu pages, a share-link page
// and a file opened by drop. The shared page watcher (tests/helpers/
// clean-page.js) fails each test at its end for any console error or
// warning, page error, failed request, HTTP error or DevTools issue, naming
// the step set here with markStep.
//
// Left out, as they hand over to the system and open no screen of the app:
// Open (the file picker), Print (the print dialog) and Record (the
// microphone). The sweep also leaves the transport and the menu bar to the
// other crawl.
//
// Before leaving a screen the crawl waits until the app's loader is idle
// (no request in flight for 300 ms), so a lazy load is never cut short.
//
// Runs in the folder Chromium project, and in every project the release set
// keeps when the release set is run; elsewhere it skips.
/* global DataTransfer, DragEvent, File, requestAnimationFrame */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { test, expect, markStep, checkPage } = require('../helpers/clean-page.js');
const { MARK } = require('../helpers/start-choice-answered.js');

const PT3 = fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'pt3', 'two-effects-probe-2.pt3'));
const MOONLIGHT = fs.readFileSync(path.join(__dirname, '..', 'golden', 'pt3', 'moonlight.pt3'));

const SIMPLE_STAGES = ['write', 'sounds', 'song', 'share'];
const PRO_LAYOUTS = ['standard', 'classic', 'timeline'];
// Pressing these hands over to the system, or leaves the screen being crawled.
const HAND_OVER = /^(open|print|record|import|choose a file|bring music in|export|download|save)\b|microphone|file picker/i;
const TRANSPORT = /^(play|stop|pause|record|rewind|loop|metronome)\b/i;

// Waiting only: counts requests in flight so a screen is not left while the app is still loading files.
async function addCounters(page) {
  const live = { n: 0, last: Date.now() };
  const tick = () => { live.last = Date.now(); };
  page.on('request', () => { live.n += 1; tick(); });
  page.on('requestfinished', () => { live.n -= 1; tick(); });
  page.on('requestfailed', () => { live.n -= 1; tick(); });
  page.__live = live;
}

test.beforeEach(async ({ page, cleanPage }, testInfo) => {
  testInfo.cleanPageWatch = cleanPage;
  const ok = testInfo.project.name === 'folder-chromium' || process.env.E2E_SET === 'release';
  test.skip(!ok, 'the wide crawl runs in folder Chromium and in the release set (page-issues sweep cost)');
  await page.addInitScript(() => { window.showOpenFilePicker = undefined; window.showSaveFilePicker = undefined; window.showDirectoryPicker = undefined; });
  // A step that cannot be taken fails in seconds, not at the test's end.
  page.setDefaultTimeout(10000);
  await addCounters(page);
});

// Waits until nothing has been loading for 300 ms.
async function idle(page) {
  const live = page.__live;
  await expect.poll(() => live.n <= 0 && Date.now() - live.last >= 300, { timeout: 30000, intervals: [100] }).toBe(true);
  // Fonts are files too: a face still downloading is not left by a new page.
  // (a face is asked for once the screen has been drawn, so draw twice first.)
  await page.evaluate(() => Promise.all([window.App.ui.app.frame.settle().catch(() => {}), new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))]).then(() => document.fonts.ready));
  await page.waitForTimeout(100);
}

const layoutOf = (page) => page.evaluate(() => document.getElementById('app').getAttribute('data-layout'));

// A fresh page as a user who has answered the first-start question, tips off.
async function start(page, view, tips) {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  const discard = page.locator('.dialog.restore [data-help="restore.discard"]');
  if (await discard.isVisible()) { await discard.click(); await page.waitForTimeout(150); }
  await page.evaluate((on) => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: !!on })), tips);
  await page.evaluate((v) => window.App.ui.app.store.set({ view: v, start: false }), view);
  await idle(page);
}

async function at(page, cleanPage, name) {
  markStep(page, name);
  await idle(page);
  await checkPage(cleanPage, page);
}

// Closes whatever is open, as a person would, with Escape.
async function closeOpen(page) {
  for (let i = 0; i < 4; i += 1) {
    const open = await page.evaluate(() => !!document.querySelector('#app [aria-expanded=true][aria-haspopup]') ||
      Array.from(document.querySelectorAll('[role=dialog], [role=menu], [role=alertdialog]')).some((e) => e.getClientRects().length > 0));
    if (!open) return;
    await page.keyboard.press('Escape');
    await page.waitForTimeout(120);
  }
}

// Opens a Help item by whichever way this size has: the Simple Help button, the menu bar, or the Menu sheet.
// Returns false when the item is not there.
async function helpItem(page, item) {
  const exact = new RegExp('^' + item);
  if (await page.locator('.simple-help').isVisible()) {
    await page.locator('.simple-help').click();
    const entry = page.locator('.menu-item').filter({ hasText: exact });
    if (!(await entry.count())) { await page.keyboard.press('Escape'); return false; }
    await entry.first().click();
    return true;
  }
  const nav = page.getByRole('navigation', { name: 'Main menu' });
  if (await nav.getByRole('button', { name: 'Help', exact: true }).isVisible()) {
    await nav.getByRole('button', { name: 'Help', exact: true }).click();
  } else {
    await page.locator('#app .menubar .menu-button').click();
    await page.getByRole('menu', { name: 'Menu', exact: true }).getByRole('menuitem', { name: 'Help', exact: true }).click();
  }
  const entry = page.getByRole('menu', { name: 'Help', exact: true }).getByRole('menuitem', { name: exact });
  if (!(await entry.count())) { await page.keyboard.press('Escape'); return false; }
  await entry.first().click();
  return true;
}

const store = (page, patch) => page.evaluate((p) => window.App.ui.app.store.set(p), patch);

// Opens a song as the Start screen does, from the app's own builders.
function openSong(page, how, id) {
  return page.evaluate(async ([h, x]) => {
    const App = window.App;
    await App.load('start');
    const M = App.ui.startModel;
    let song;
    if (h === 'style') song = M.buildStarterSong(x);
    else if (h === 'empty') song = M.buildStarterSong(x, { empty: true });
    else if (h === 'purpose') song = M.buildPurposeSong(x);
    else if (h === 'example') song = M.buildSong(App.presets.songs.examples.filter((s) => s.id === x)[0]);
    else song = M.buildSong(App.presets.songs.demo);
    await App.core.loadFeatureCode(song);
    await App.ui.app.files.startSong(song);
    App.ui.app.store.set({ start: false, stage: 'write' });
  }, [how, id]);
}

async function ids(page) {
  return page.evaluate(async () => {
    const App = window.App;
    await App.load('start');
    await App.load('lessons');
    return {
      styles: App.presets.styles.list.map((s) => s.id),
      purposes: App.presets.purposeStarters.list.map((s) => s.id),
      examples: App.presets.songs.examples.map((s) => s.id),
      lessons: App.ui.lessonsModel ? App.ui.lessonsModel.list('simple') : [],
    };
  });
}

// Every visible button of the screen that is not the menu bar, the stage
// tabs or the transport, each name once, at most 120.
function buttonNames(page) {
  return page.evaluate(() => {
    const seen = new Set();
    const out = [];
    const skipIn = '.menubar, nav.stage-tabs, .transport, .topbar, .edge-buttons, .pp-header, [role=dialog]';
    for (const b of document.querySelectorAll('#app button, #app [role=button]')) {
      if (b.closest(skipIn) || b.disabled || b.getAttribute('aria-disabled') === 'true' || b.getClientRects().length === 0) continue;
      const name = (b.getAttribute('aria-label') || b.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60);
      if (!name || seen.has(name)) continue;
      seen.add(name);
      out.push(name);
      if (out.length >= 120) break;
    }
    return out;
  });
}

// Presses each button of the screen in turn (by its name, found again each time), then puts the screen back.
async function sweep(page, cleanPage, label, restore) {
  const names = await buttonNames(page);
  expect(names.length, label + ': buttons to press').toBeGreaterThan(0);
  for (const name of names) {
    if (HAND_OVER.test(name) || TRANSPORT.test(name)) continue;
    markStep(page, label + ' > button "' + name + '"');
    const handle = await page.evaluateHandle((want) => {
      const skipIn = '.menubar, nav.stage-tabs, .transport, .topbar, .edge-buttons, .pp-header, [role=dialog]';
      return Array.from(document.querySelectorAll('#app button, #app [role=button]')).find((b) => !b.closest(skipIn) && !b.disabled &&
        b.getAttribute('aria-disabled') !== 'true' && b.getClientRects().length > 0 &&
        (b.getAttribute('aria-label') || b.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60) === want) || null;
    }, name);
    const target = handle.asElement();
    if (!target) continue;      // the screen changed under an earlier press: the button went with it
    await target.click({ timeout: 3000, noWaitAfter: true }).catch(() => {});
    await idle(page);
    await checkPage(cleanPage, page);
    await closeOpen(page);
    await restore();
  }
}

// ---------------------------------------------------------------------------

test('a first open with nothing kept: the first-start choice, each card, then Skip', async ({ browser }, testInfo) => {
  test.setTimeout(240000);
  const use = testInfo.project.use;
  // A new, empty browser for each way in: the answer is kept once given.
  const ways = [{ card: 0 }, { card: 1 }, { card: 2 }, { skip: true }];
  for (const way of ways) {
    const context = await browser.newContext({ baseURL: use.baseURL, viewport: use.viewport, hasTouch: use.hasTouch, isMobile: use.isMobile, deviceScaleFactor: use.deviceScaleFactor, userAgent: use.userAgent });
    const page = await context.newPage();
    const cleanPage = testInfo.cleanPageWatch;
    await addCounters(page);
    const dialog = page.locator('.dialog.start-choice');
    const label = way.skip ? 'Skip' : 'card ' + (way.card + 1);
    markStep(page, 'first open, ' + label);
    await page.goto('index.html' + MARK);
    await page.evaluate(() => window.App.ui.app.ready);
    await expect(dialog).toBeVisible();
    await idle(page);
    await checkPage(cleanPage, page);
    if (way.skip) await dialog.getByRole('button', { name: 'Skip' }).click();
    else { await dialog.locator('.start-choice-card').nth(way.card).click(); await dialog.getByRole('button', { name: 'Start' }).click(); }
    await expect(dialog).toHaveCount(0);
    await at(page, cleanPage, 'after first open, ' + label);
    await context.close();
  }
});

test('tips on: every Simple stage and every Pro layout with the tips showing', async ({ page, cleanPage }) => {
  test.setTimeout(240000);
  await start(page, 'simple', true);
  for (const stage of SIMPLE_STAGES) {
    await store(page, { stage, start: false });
    await at(page, cleanPage, 'tips on, Simple ' + stage);
  }
  await start(page, 'pro', true);
  for (const layout of PRO_LAYOUTS) {
    await store(page, { proLayout: layout });
    await at(page, cleanPage, 'tips on, Pro ' + layout);
  }
});

test('Pro edit mode in each layout: notes typed into the grid', async ({ page, cleanPage }) => {
  test.setTimeout(300000);
  const layout0 = await (async () => { await page.goto('index.html'); return layoutOf(page); })();
  for (const layout of PRO_LAYOUTS) {
    await start(page, 'pro', false);
    await store(page, { proLayout: layout, displayMode: 'tracker', editMode: true });
    await at(page, cleanPage, 'Pro ' + layout + ' (' + layout0 + '), edit mode on');
    const grid = page.getByRole('grid', { name: /pattern/i });
    if (await grid.count()) await grid.locator('.f-note').first().click({ timeout: 5000 });
    else await page.locator('.piano-roll, [aria-label="Piano roll"], #app').first().click({ position: { x: 20, y: 20 } });
    for (const key of ['z', 'x', 'c', 'q', 'ArrowDown', 'Delete', 'w', 'e']) {
      markStep(page, 'Pro ' + layout + ', key ' + key);
      await page.keyboard.press(key);
      await page.waitForTimeout(60);
    }
    await at(page, cleanPage, 'Pro ' + layout + ', notes typed');
  }
});

test('playing for two seconds, then stopping, in every view', async ({ page, cleanPage }) => {
  test.setTimeout(300000);
  for (const view of ['simple', 'pro']) {
    await start(page, view, false);
    const states = view === 'pro' ? PRO_LAYOUTS.map((l) => ({ proLayout: l })) : SIMPLE_STAGES.map((s) => ({ stage: s }));
    for (const patch of states) {
      await store(page, patch);
      markStep(page, view + ' ' + JSON.stringify(patch) + ', playing');
      await page.evaluate(() => window.App.ui.app.transport.toggle());
      await page.waitForTimeout(2000);
      await page.evaluate(() => { const t = window.App.ui.app.transport; if (window.App.ui.app.store.state.playing) t.toggle(); });
      await at(page, cleanPage, view + ' ' + JSON.stringify(patch) + ', stopped');
    }
  }
});

test('every visible button on every Simple stage', async ({ page, cleanPage }) => {
  test.setTimeout(600000);
  for (const stage of SIMPLE_STAGES) {
    await start(page, 'simple', false);
    const restore = () => store(page, { view: 'simple', stage, start: false });
    await restore();
    await at(page, cleanPage, 'Simple ' + stage);
    await sweep(page, cleanPage, 'Simple ' + stage, restore);
  }
});

test('every visible button on every Pro layout', async ({ page, cleanPage }) => {
  test.setTimeout(600000);
  for (const layout of PRO_LAYOUTS) {
    await start(page, 'pro', false);
    const restore = () => store(page, { view: 'pro', proLayout: layout, stage: 'write', start: false });
    await restore();
    await at(page, cleanPage, 'Pro ' + layout);
    await sweep(page, cleanPage, 'Pro ' + layout, restore);
  }
});

test('every shipped song and starter, opened in turn and seen on every stage', async ({ page, cleanPage }) => {
  test.setTimeout(600000);
  await start(page, 'simple', false);
  const all = await ids(page);
  expect(all.styles.length + all.purposes.length + all.examples.length).toBeGreaterThan(10);
  const jobs = [['demo', 'demo'],
    ...all.styles.map((id) => [id === 'empty' ? 'empty' : 'style', id]),
    ...all.styles.filter((id) => id !== 'empty').map((id) => ['empty', id]),
    ...all.purposes.map((id) => ['purpose', id]),
    ...all.examples.map((id) => ['example', id])];
  for (const [how, id] of jobs) {
    const name = how + ' ' + id;
    markStep(page, 'opening ' + name);
    await openSong(page, how, id);
    await at(page, cleanPage, name + ', Simple Write');
    for (const stage of SIMPLE_STAGES.slice(1)) {
      await store(page, { stage });
      await at(page, cleanPage, name + ', Simple ' + stage);
    }
    await store(page, { view: 'pro', stage: 'write', displayMode: 'roll' });
    await at(page, cleanPage, name + ', Pro roll');
    await store(page, { displayMode: 'tracker' });
    await at(page, cleanPage, name + ', Pro tracker');
    await store(page, { view: 'simple', stage: 'write' });
  }
});

test('every lesson, step by step, from the Start page', async ({ page, cleanPage }) => {
  test.setTimeout(600000);
  await start(page, 'simple', false);
  const all = await ids(page);
  expect(all.lessons.length).toBeGreaterThan(5);
  for (const id of all.lessons) {
    await start(page, 'simple', false);
    markStep(page, 'lesson ' + id + ', list');
    if ((await layoutOf(page)) === 'phone') {
      // The phone's Lessons page, under Menu > Help.
      await page.locator('.topbar .menu-button').click();
      await page.locator('.pp-body .pp-menu-item', { hasText: 'Help' }).first().click();
      await page.locator('.pp-body .pp-menu-item', { hasText: 'Lessons' }).first().click();
      await expect(page.locator('.pp-header .pp-title')).toHaveText('Lessons');
      await page.locator('.pp-lessons .pp-menu-item').nth(all.lessons.indexOf(id)).click();
      await idle(page);
    } else {
      await store(page, { start: true, stage: 'write' });
      if (await page.locator('.start-lessons').isVisible()) await page.locator('.start-lessons').click();
      else expect(await helpItem(page, 'Lessons'), 'Help > Lessons').toBe(true);
      const list = page.getByRole('dialog', { name: 'Lessons', exact: true });
      await expect(list).toBeVisible();
      await list.locator('.lessons-row[data-lesson="' + id + '"]').click();
      await expect(list).toBeHidden();
    }
    const card = page.locator('.lesson-card:not(.tip-card)');
    await expect(card).toBeVisible();
    const total = await page.evaluate((x) => window.App.ui.lessonsModel.total(x), id);
    for (let n = 1; n <= total; n += 1) {
      await at(page, cleanPage, 'lesson ' + id + ', step ' + n + ' of ' + total);
      await card.locator('.lesson-skip').click();
    }
    await at(page, cleanPage, 'lesson ' + id + ', done');
    await page.evaluate(() => window.localStorage.clear());
  }
});

test('the Help pages: Lessons, Tips, Keys, Glossary and About, and a help card', async ({ page, cleanPage }) => {
  test.setTimeout(300000);
  const layout = (await (async () => { await page.goto('index.html'); return layoutOf(page); })());
  test.skip(layout === 'phone', 'the phone reaches Help through its Menu pages (next test)');
  for (const view of ['simple', 'pro']) {
    await start(page, view, false);
    for (const item of ['Lessons', 'Tips', 'Keys', 'Glossary', 'About']) {
      markStep(page, view + ' Help > ' + item);
      if (!(await helpItem(page, item))) continue;
      await at(page, cleanPage, view + ' Help > ' + item);
      await closeOpen(page);
    }
  }
  // A hover help card, as F1 opens it on the focused control.
  await start(page, 'simple', false);
  markStep(page, 'help card by F1');
  await page.locator('#app button[data-help]').filter({ visible: true }).first().focus();
  await page.keyboard.press('F1');
  await at(page, cleanPage, 'help card by F1');
  await closeOpen(page);
});

for (const view of ['simple', 'pro']) {
test(`the phone Menu pages in ${view}: the hub, each page, and each row that opens a page below it`, async ({ page, cleanPage }) => {
  test.setTimeout(600000);
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  test.skip((await layoutOf(page)) !== 'phone', 'the Menu pages are the phone\'s');
  const NAMES = ['File', 'Edit', 'View', 'Song', 'Tools', 'Help', view === 'pro' ? 'Pattern' : 'Blocks', 'Find anything', 'Settings'];
  const enter = async (name) => {
    await start(page, view, false);
    await page.locator('.topbar .menu-button').click();
    await expect(page.locator('.pp-header .pp-title')).toHaveText('Menu');
    await page.locator('.pp-body .pp-menu-item', { hasText: name }).first().click();
  };
  for (const name of NAMES) {
    markStep(page, 'phone Menu hub, ' + view);
    await enter(name);
    await at(page, cleanPage, 'phone Menu > ' + name + ' (' + view + ')');
    const count = await page.locator('.pp-body .pp-menu-item').count();
    for (let i = 0; i < count; i += 1) {
      await enter(name);
      if ((await page.locator('.pp-body .pp-menu-item').count()) <= i) continue;
      const row = page.locator('.pp-body .pp-menu-item').nth(i);
      const label = ((await row.textContent()) || '').trim().replace(/\s+/g, ' ').slice(0, 40);
      if (HAND_OVER.test(label) || TRANSPORT.test(label)) continue;
      markStep(page, 'phone Menu > ' + name + ' > ' + label + ' (' + view + ')');
      await row.click({ timeout: 3000, noWaitAfter: true }).catch(() => {});
      await at(page, cleanPage, 'phone Menu > ' + name + ' > ' + label + ' (' + view + ')');
      await closeOpen(page);
    }
  }
});
}

test('a share-link page: a link made by the app, opened as the page address', async ({ page, cleanPage }) => {
  test.setTimeout(240000);
  await start(page, 'simple', false);
  const link = await page.evaluate(async () => {
    await window.App.load('start');
    await window.App.ui.app.files.startSong(window.App.ui.startModel.buildSong(window.App.presets.songs.demo));
    const r = await window.App.platform.shareLink.make(window.App.ui.app.store.state.song, 'http://planted.invalid/');
    return r.link.slice(r.link.indexOf('#'));
  });
  expect(link).toContain('#s=');
  for (const view of ['simple', 'pro']) {
    markStep(page, 'share link opened as the page address (' + view + ')');
    await page.goto('index.html' + link);
    await page.evaluate(() => window.App.ui.app.ready);
    await at(page, cleanPage, 'share-link page (' + view + ')');
    await store(page, { view, start: false });
    await at(page, cleanPage, 'share-link page, after ' + view + ' view');
  }
});

test('a file opened by drop: a PT3 on the Start screen, a repaired PT3 in Pro', async ({ page, cleanPage }) => {
  test.setTimeout(240000);
  const drop = (selector, name, bytes) => page.evaluate(([sel, n, b]) => {
    const el = document.querySelector(sel) || document.body;
    const dt = new DataTransfer();
    dt.items.add(new File([new Uint8Array(b)], n));
    for (const type of ['dragenter', 'dragover', 'drop']) el.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, [selector, name, Array.from(bytes)]);
  await start(page, 'simple', false);
  await store(page, { start: true });
  markStep(page, 'PT3 dropped on the Start screen');
  await drop('.start-bring', 'probe.pt3', PT3);
  await expect.poll(() => page.evaluate(() => window.App.ui.app.store.state.song.title)).toBe('probe');
  await at(page, cleanPage, 'after the drop on the Start screen');
  await start(page, 'pro', false);
  const bytes = Buffer.from(MOONLIGHT);
  bytes[0x64] = 0;   // a speed of 0 is repaired, and the report says so
  markStep(page, 'repaired PT3 dropped on the Pro grid');
  await drop('.grid, .pattern-grid, main', 'moonlight.pt3', bytes);
  const dialog = page.getByRole('dialog', { name: 'What changed when moonlight.pt3 came in' });
  await expect(dialog).toBeVisible();
  await at(page, cleanPage, 'import report after the drop');
  await dialog.getByRole('button', { name: 'OK' }).click();
  await at(page, cleanPage, 'after the report was closed');
});
