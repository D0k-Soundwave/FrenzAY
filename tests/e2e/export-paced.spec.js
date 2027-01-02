// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EXP-044, UIX-023, NFR-005. The Export dialog and its ready check run
// the builds in steps, the page free between them (UIX-023): a busy line
// shows while the ready check is made, the button waits for it, and no step
// of the dialog, of the ready check or of the export itself takes 100 ms or
// more (ui.SLICE_LIMIT_MS). Steady chip timing (help text CA) is a switch of
// the .asm's details row, off unless ticked.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { test, expect, stepLimitMs } = require('../helpers/clean-page.js');
const { PLATFORM } = require('../helpers/e2e-sets.js');
const { startInPro } = require('../helpers/start-in-pro.js');

startInPro(test);

const LONG = path.join(__dirname, '..', 'golden', 'pt3', 'enchanted_woods.pt3');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') testInfo.errors_.push(m.type() + ': ' + m.text()); });
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

async function openLong(page) {
  await page.addInitScript(() => { window.showSaveFilePicker = undefined; window.showDirectoryPicker = undefined; window.showOpenFilePicker = undefined; });
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  const waiting = page.waitForEvent('filechooser');
  await page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('menu', { name: 'File' }).getByRole('menuitem', { name: 'Open…' }).click();
  const chooser = await waiting;
  await chooser.setFiles({ name: 'enchanted_woods.pt3', mimeType: 'application/octet-stream', buffer: fs.readFileSync(LONG) });
  await expect.poll(() => page.evaluate(() => window.App.ui.app.store.state.song.positions.length), { timeout: 60000 }).toBe(40);
}
const dialog = (page) => page.getByRole('dialog', { name: /^Save as / });
async function openExport(page) {
  await page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('menu', { name: 'File' }).getByRole('menuitem', { name: 'Save as…' }).click();
  await page.waitForFunction(() => window.App.loaded('export'));
  await expect(dialog(page)).toBeVisible();
}
// Times every step of every paced run from here on.
function timeSteps(page) {
  return page.evaluate(() => {
    window.__steps = [];
    const A = window.App.core;
    const original = A.runPaced;
    A.runPaced = function (steps, options) {
      const timed = {
        next(back) { const t0 = performance.now(); const r = steps.next(back); const ms = performance.now() - t0; window.__steps.push(ms); if (ms > (window.__worst || 0)) { window.__worst = ms; window.__worstAt = String(r.value) + ' #' + window.__steps.length; } return r; },
        [Symbol.iterator]() { return this; }
      };
      return original.call(this, timed, options);
    };
  });
}

test('the ready check of a long song is made in steps: a busy line, the button waits, no step takes 100 ms', PLATFORM, async ({ page, browserName }) => {
  await openLong(page);
  await openExport(page);
  const d = dialog(page);
  await timeSteps(page);
  // Watches the ready list for the busy line and the button's state while it shows.
  await page.evaluate(() => {
    window.__busy = { seen: 0, buttonOff: true };
    const go = document.querySelector('.export-go');
    const look = () => {
      if (document.querySelector('.ready-busy')) { window.__busy.seen++; if (go.getAttribute('aria-busy') !== 'true') window.__busy.buttonOff = false; }
    };
    new window.MutationObserver(look).observe(document.querySelector('.ready-lines'), { childList: true, subtree: true });
  });
  await d.locator('.tile.file', { hasText: '.tap' }).click();
  await d.locator('.tile.file', { hasText: '.asm' }).click();
  await expect(d.locator('.ready-line').filter({ hasText: /^\.tap: Fits/ })).toBeVisible({ timeout: 60000 });
  await expect(d.locator('.ready-line').filter({ hasText: /^\.asm: Fits/ })).toBeVisible();
  await expect(d.locator('.ready-busy')).toHaveCount(0);
  await expect(d.locator('.export-go')).toBeEnabled();
  const got = await page.evaluate(() => ({ busy: window.__busy, steps: window.__steps.slice(), worst: window.__worstAt }));
  console.log('slowest step', got.worst, Math.max(...got.steps));
  expect(got.busy.seen).toBeGreaterThan(0);
  expect(got.busy.buttonOff).toBe(true);
  expect(got.steps.length).toBeGreaterThan(5);
  expect(Math.max(...got.steps)).toBeLessThan(stepLimitMs(browserName));
});

test('the export itself is made in steps too: the same files as the plain build, no step of 100 ms', PLATFORM, async ({ page, browserName }) => {
  await openLong(page);
  await openExport(page);
  await timeSteps(page);
  const got = await page.evaluate(async () => {
    const m = window.App.ui.exportModel;
    const song = window.App.ui.app.store.state.song;
    const choice = m.cleanChoice({ target: song.target.machine, files: ['tap', 'asm'] });
    const paced = await m.makeFilesAsync(song, choice, { untitled: 'x' });
    const steps = window.__steps.slice();
    const plain = m.makeFiles(song, choice, { untitled: 'x' });
    const same = paced.files.length === plain.files.length && paced.files.every((f, i) => f.name === plain.files[i].name && f.bytes.length === plain.files[i].bytes.length && f.bytes.every((b, k) => b === plain.files[i].bytes[k]));
    return { steps, same, names: paced.files.map((f) => f.name), errors: paced.errors };
  });
  expect(got.errors).toEqual([]);
  expect(got.same).toBe(true);
  expect(got.steps.length).toBeGreaterThan(5);
  expect(Math.max(...got.steps)).toBeLessThan(stepLimitMs(browserName));
});

test('Steady chip timing: off unless ticked, its help line under it, and the .asm says so', PLATFORM, async ({ page }) => {
  await page.addInitScript(() => { window.showSaveFilePicker = undefined; window.showDirectoryPicker = undefined; window.showOpenFilePicker = undefined; });
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.ui.app.store.edit((s) => {
    s.title = 'Neon Harbour';
    s.patterns[0].channels['1A'][0] = { note: 60, sample: 0 };
    return true;
  }));
  await openExport(page);
  const d = dialog(page);
  await d.locator('.tile.file', { hasText: '.asm' }).click();
  const tick = d.locator('#export-asm-steady');
  await expect(tick).not.toBeChecked();
  // The tick is the binary tick's size, and so is every tick of the row.
  const sizes = await page.evaluate(() => [...document.querySelectorAll('.export-asm input[type=checkbox]')].map((n) => [n.getBoundingClientRect().width, n.getBoundingClientRect().height]));
  expect(sizes.length).toBe(3);
  sizes.forEach((s) => expect(s).toEqual([18, 18]));
  await expect(d.locator('.export-steady-help')).toContainText('Writes the sound chip at the same moment in every frame');
  await tick.check();
  await expect(d.locator('.ready-line').filter({ hasText: /^\.asm: Steady chip timing: on\./ })).toBeVisible();
  const text = await page.evaluate(() => {
    const m = window.App.ui.exportModel;
    const song = window.App.ui.app.store.state.song;
    const made = m.makeFiles(song, m.setAsm(m.cleanChoice({ target: song.target.machine, files: ['asm'] }), { steady: true }), { untitled: 'x' });
    return new TextDecoder('latin1').decode(made.files.find((f) => f.id === 'asm').bytes);
  });
  expect(text).toMatch(/; Steady chip timing: on\. Play writes the chip at its start/);
  await tick.uncheck();
  await expect(d.locator('.ready-line').filter({ hasText: /Steady chip timing/ })).toHaveCount(0);
});

test('each file\'s group of address boxes starts with its file ending (.tap, .asm)', PLATFORM, async ({ page }) => {
  await page.addInitScript(() => { window.showSaveFilePicker = undefined; window.showDirectoryPicker = undefined; window.showOpenFilePicker = undefined; });
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await openExport(page);
  const d = dialog(page);
  await d.locator('.tile.file', { hasText: '.tap' }).click();
  await d.locator('.tile.file', { hasText: '.asm' }).click();
  const tap = d.locator('.export-tap');
  const asm = d.locator('.export-asm');
  await expect(tap.locator('.export-details-ext')).toHaveText('.tap');
  await expect(asm.locator('.export-details-ext')).toHaveText('.asm');
  // The ending comes first in its group, before the Address and Song address boxes.
  const order = await page.evaluate(() => ['.export-tap', '.export-asm'].map((q) => document.querySelector('.dialog.export ' + q).firstElementChild.className));
  order.forEach((c) => expect(c).toContain('export-details-ext'));
});

// DSK review of the Save as screenshot (1 January 2027): at 1440 x 900 the
// ready check's last line ran under File name. The list scrolls inside its
// own area; File name and the Save button stay clear of it, at each size.
const { useFor } = require('../helpers/window-sizes.js');
for (const size of [{ width: 1440, height: 900 }, { width: 1280, height: 800 }, { width: 1024, height: 768, touch: true }]) {
  test.describe(`Save as at ${size.width} x ${size.height}${size.touch ? ' touch' : ''}`, () => {
    test.use(useFor(size));
    test('the ready check scrolls in its own area and never runs under File name or the Save button', PLATFORM, async ({ page }) => {
      await openLong(page);
      await openExport(page);
      const d = dialog(page);
      await d.locator('.tile.file', { hasText: '.tap' }).click();
      await d.locator('.tile.file', { hasText: '.asm' }).click();
      await expect(d.locator('.ready-line').filter({ hasText: /^\.asm: Fits/ })).toBeVisible({ timeout: 60000 });
      await expect(d.locator('.ready-busy')).toHaveCount(0);
      const got = await page.evaluate(() => {
        const list = document.querySelector('.dialog.export .ready-lines');
        list.scrollTop = list.scrollHeight;
        const r = (el) => el.getBoundingClientRect();
        const lines = [...list.querySelectorAll('.ready-line')];
        const last = r(lines[lines.length - 1]);
        const label = document.querySelector('.dialog.export .export-label');
        const name = document.querySelector('.dialog.export #export-name');
        const go = document.querySelector('.dialog.export .export-go');
        const mid = (el) => { const b = r(el); return document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); };
        return {
          listBottom: r(list).bottom, lastBottom: last.bottom, labelTop: r(label).top,
          labelOwn: label.contains(mid(label)), nameOwn: mid(name) === name, goOwn: go.contains(mid(go)),
          clientHeight: list.clientHeight, window: window.innerHeight, goBottom: r(go).bottom,
          scrolls: list.scrollHeight > list.clientHeight, edge: parseFloat(getComputedStyle(list).borderBottomWidth)
        };
      });
      const say = JSON.stringify(got);
      expect(got.lastBottom, say).toBeLessThanOrEqual(got.listBottom + 0.5);
      expect(got.listBottom, say).toBeLessThanOrEqual(got.labelTop);
      expect(got.labelOwn, say).toBe(true);
      expect(got.nameOwn, say).toBe(true);
      expect(got.goOwn, say).toBe(true);
      expect(got.goBottom, say).toBeLessThanOrEqual(got.window);
      expect(got.clientHeight, say).toBeGreaterThan(40);
      // Its own area has an edge of its own, so a line cut at its foot is seen to scroll.
      expect(got.edge, say).toBeGreaterThanOrEqual(1);
    });
  });
}
