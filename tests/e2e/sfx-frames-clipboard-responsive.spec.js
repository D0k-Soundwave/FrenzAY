// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-026, SND-006, UIX-021, UIX-022. The sound effects designer's lanes: choosing a run of frames, then Cut,
// Copy, Paste, Duplicate and Delete on it (interaction.md 1.1 and 1.3), by keys and the right-click menu on the
// desktop and by the long press's menu on a tablet and a phone held sideways. Every change is one undo step, and a
// run copied from one effect pastes into another. The day set runs it at desktop, tablet and the sideways phone.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { KEY: VIEW_KEY } = require('../helpers/start-in-pro.js');

async function prepare(page, view) {
  await page.addInitScript(([key, value]) => { try { window.localStorage.setItem(key, value); } catch { /* the test says so */ } },
    [VIEW_KEY, JSON.stringify({ value: { version: 1, view } })]);
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
  await page.evaluate(() => window.App.load('effects'));
  await page.evaluate((v) => {
    const App = window.App;
    const store = App.ui.app.store;
    store.set({ start: false });
    store.edit((s) => {
      s.effects = [];
      ['jump', 'coin'].forEach((k, i) => {
        const m = App.core.effects.fromKind(k);
        // Each frame's loudness is its number (0 to 15 over and over), so a moved frame can be told by its loudness.
        const frames = m.frames.map((f, n) => Object.assign({}, f, { volume: n % 16 }));
        s.effects.push({ id: 'fx' + (i + 1), name: k[0].toUpperCase() + k.slice(1), frames: frames });
      });
      return true;
    });
    store.clearHistory();
    store.set({ view: v, stage: v === 'pro' ? 'sound' : 'sounds', sfxScreen: true });
  }, view);
  await expect(page.locator('.sfx-stage')).toBeVisible();
}
const vols = (page, i) => page.evaluate((k) => window.App.ui.app.store.state.song.effects[k].frames.map((f) => f.volume), i || 0);
const cell = (page, f) => page.locator('.sfx-track[data-lane="loud"] .sfx-cell[data-frame="' + f + '"]');
const chosen = (page) => page.evaluate(() => window.App.ui.interact.probe('sfx-lanes').chosen);
const menu = (page) => page.getByRole('menu');
const isTouch = (info) => !!info.project.use.hasTouch;

// A touch long press: a finger held 700 ms (the long press is 500 ms), through the browser's own touch input.
async function longPress(page, locator) {
  const b = await locator.boundingBox();
  const x = b.x + b.width / 2, y = b.y + b.height / 2;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await page.waitForTimeout(700);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}

for (const view of ['simple', 'pro']) {
  test.describe(view, () => {
    test.beforeEach(async ({ page }, info) => {
      info.errors_ = [];
      page.on('pageerror', (e) => info.errors_.push(e.message));
      await prepare(page, view);
    });
    test.afterEach(async ({}, info) => { expect(info.errors_).toEqual([]); });

    test('Ctrl+drag chooses a run without drawing; Ctrl+C then Ctrl+V after another frame; one undo step', async ({ page }, info) => {
      test.skip(isTouch(info), 'mouse and keys: desktop projects');
      const before = await vols(page);
      const a = await cell(page, 1).boundingBox(), b = await cell(page, 3).boundingBox();
      await page.keyboard.down('Control');
      await page.mouse.move(a.x + a.width / 2, a.y + 4);
      await page.mouse.down();
      await page.mouse.move(b.x + b.width / 2, b.y + 4, { steps: 6 });
      await page.mouse.up();
      await page.keyboard.up('Control');
      expect(await chosen(page)).toEqual(['r1', 'r2', 'r3']);
      expect(await vols(page)).toEqual(before);
      await page.keyboard.press('Control+c');
      await cell(page, 5).click({ modifiers: ['Control'] });
      expect(await chosen(page)).toEqual(['r5']);
      await page.keyboard.press('Control+v');
      expect((await vols(page)).slice(0, 9)).toEqual([0, 1, 2, 3, 4, 5, 1, 2, 3]);
      expect(await chosen(page)).toEqual(['r6', 'r7', 'r8']);
      await page.keyboard.press('Control+z');
      expect(await vols(page)).toEqual(before);
    });

    test('Shift+click widens the run; Ctrl+X cuts it and Delete takes out the next; each one undo step', async ({ page }, info) => {
      test.skip(isTouch(info), 'mouse and keys: desktop projects');
      const before = await vols(page);
      await cell(page, 2).click({ modifiers: ['Control'] });
      await cell(page, 4).click({ modifiers: ['Shift'] });
      expect(await chosen(page)).toEqual(['r2', 'r3', 'r4']);
      expect(await vols(page)).toEqual(before);
      await page.keyboard.press('Control+x');
      expect((await vols(page)).slice(0, 4)).toEqual([0, 1, 5, 6]);
      await cell(page, 0).click({ modifiers: ['Control'] });
      await page.keyboard.press('Delete');
      expect((await vols(page)).slice(0, 3)).toEqual([1, 5, 6]);
      await page.keyboard.press('Control+z');
      await page.keyboard.press('Control+z');
      expect(await vols(page)).toEqual(before);
    });

    test('Ctrl+A chooses every frame; Delete then takes nothing out, as an effect keeps one frame', async ({ page }, info) => {
      test.skip(isTouch(info), 'mouse and keys: desktop projects');
      const before = await vols(page);
      await cell(page, 0).click({ modifiers: ['Control'] });
      await page.keyboard.press('Control+a');
      expect((await chosen(page)).length).toBe(before.length);
      await page.keyboard.press('Delete');
      expect(await vols(page)).toEqual(before);
      await page.keyboard.press('Escape');
      expect(await chosen(page)).toEqual([]);
    });

    test('the right-click menu on a frame has the Edit rows; its Duplicate and Paste run, one undo step each', async ({ page }, info) => {
      test.skip(isTouch(info), 'mouse: desktop projects');
      const before = await vols(page);
      await cell(page, 1).click({ button: 'right' });
      await expect(menu(page)).toBeVisible();
      for (const name of ['Cut', 'Copy', 'Paste', 'Duplicate', 'Delete']) await expect(menu(page).getByRole('menuitem', { name, exact: true })).toBeVisible();
      await menu(page).getByRole('menuitem', { name: 'Copy', exact: true }).click();
      await cell(page, 0).click({ button: 'right' });
      await menu(page).getByRole('menuitem', { name: /^Duplicate/ }).click();
      expect((await vols(page)).slice(0, 3)).toEqual([0, 0, 1]);
      await cell(page, 3).click({ button: 'right' });
      await menu(page).getByRole('menuitem', { name: 'Paste', exact: true }).click();
      expect((await vols(page)).slice(0, 5)).toEqual([0, 0, 1, 2, 1]);
      await page.keyboard.press('Control+z');
      await page.keyboard.press('Control+z');
      expect(await vols(page)).toEqual(before);
    });

    test('a run copied in one effect pastes into another', async ({ page }, info) => {
      test.skip(isTouch(info), 'mouse and keys: desktop projects');
      const other = await vols(page, 1);
      await cell(page, 0).click({ modifiers: ['Control'] });
      await cell(page, 2).click({ modifiers: ['Shift'] });
      await page.keyboard.press('Control+c');
      await page.locator('.sfx-item').nth(1).click();
      await cell(page, 0).click({ modifiers: ['Control'] });
      await page.keyboard.press('Control+v');
      expect((await vols(page, 1)).length).toBe(other.length + 3);
      expect((await vols(page, 1)).slice(1, 4)).toEqual([0, 1, 2]);
    });

    test('touch: a long press on a frame opens its menu; Copy, then Paste from another frame\'s menu, one undo step', async ({ page }, info) => {
      test.skip(!isTouch(info), 'touch: tablet and phone projects');
      const before = await vols(page);
      await longPress(page, cell(page, 2));
      await expect(menu(page)).toBeVisible();
      expect(await vols(page)).toEqual(before);
      await menu(page).getByRole('menuitem', { name: 'Copy', exact: true }).click();
      await longPress(page, cell(page, 4));
      await expect(menu(page)).toBeVisible();
      await menu(page).getByRole('menuitem', { name: 'Paste', exact: true }).click();
      expect((await vols(page)).slice(0, 6)).toEqual([0, 1, 2, 3, 4, 2]);
      await page.evaluate(() => window.App.ui.app.store.undo());
      expect(await vols(page)).toEqual(before);
    });

    // The lane actions head a frame's menu (the sound editors' row of section 2; owner's ruling, 12 December 2026).
    test('Copy lane in one effect\'s frame menu, Paste lane in another\'s: the loudness goes across, one undo step', async ({ page }, info) => {
      await page.evaluate(() => window.App.ui.app.store.edit((s) => { s.effects[1].frames.forEach((f) => { f.volume = 3; }); return true; }));
      const first = await vols(page, 0);
      const open = async (el) => {
        if (isTouch(info)) await longPress(page, el); else await el.click({ button: 'right' });
        await expect(menu(page)).toBeVisible();
      };
      await open(cell(page, 2));
      const rows = await menu(page).locator('.menu-item').evaluateAll((els) => els.map((e) => e.getAttribute('data-ia-cmd')));
      expect(rows.slice(0, 2)).toEqual(['lane.copy', 'lane.paste']);
      await menu(page).locator('[data-ia-cmd="lane.copy"]').click();
      await page.locator('[data-ia-view="sfx-list"] [data-ia-item="f1"]').click();
      const second = await vols(page, 1);
      const steps = await page.evaluate(() => window.App.ui.app.store.history().undo);
      await open(cell(page, 2));
      await menu(page).locator('[data-ia-cmd="lane.paste"]').click();
      const n = Math.min(first.length, second.length);
      expect((await vols(page, 1)).slice(0, n)).toEqual(first.slice(0, n));
      expect(await page.evaluate(() => window.App.ui.app.store.history().undo)).toBe(steps + 1);
      await page.evaluate(() => window.App.ui.app.store.undo());
      expect(await vols(page, 1)).toEqual(second);
    });
  });
}

test('a run of frames is one box in each lane: the accent tint inside an accent outline with its two ends (approved boards)', async ({ page }) => {
  await prepare(page, 'simple');
  await page.evaluate(() => window.App.ui.interact.view('sfx-lanes').choose(['r5', 'r9']));
  const look = (f) => cell(page, f).evaluate((el) => {
    const a = getComputedStyle(el, '::after');
    return { top: a.borderTopStyle, left: a.borderLeftStyle, right: a.borderRightStyle, colour: a.borderTopColor };
  });
  const accent = await page.evaluate(() => {
    const p = document.createElement('span'); p.style.color = 'var(--accent)'; document.getElementById('app').appendChild(p);
    const c = getComputedStyle(p).color; p.remove(); return c;
  });
  expect(await look(5)).toEqual({ top: 'solid', left: 'solid', right: 'none', colour: accent });
  expect(await look(7)).toEqual({ top: 'solid', left: 'none', right: 'none', colour: accent });
  expect(await look(9)).toEqual({ top: 'solid', left: 'none', right: 'solid', colour: accent });
  expect((await look(4)).top).toBe('none');
});
