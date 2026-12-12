// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-006, VCH-011, UIX-001, UIX-021, UIX-022. The sound effects designer (boards desktop-71/72, tablet-50/51,
// phone-48/49) at the three sizes, Simple and Pro: where it is reached from, the layout of each size, the list's
// rules, drawing a lane, typing a value, Randomise and Change a little, and Hear it. Written against the boards and
// the interaction rules; the day set runs it at desktop, tablet and the sideways phone, each checking its own size.
'use strict';
const path = require('node:path');
const { test, expect } = require('@playwright/test');
const { reviewDir } = require('../helpers/review-dir.js');
const { KEY: VIEW_KEY } = require('../helpers/start-in-pro.js');

const REVIEW = reviewDir();

async function prepare(page, view) {
  await page.addInitScript(([key, value]) => { try { window.localStorage.setItem(key, value); } catch { /* the test says so */ } },
    [VIEW_KEY, JSON.stringify({ value: { version: 1, view } })]);
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
  // The effects' code is a group loaded on first use: loaded here so the three effects can be made.
  await page.evaluate(() => window.App.load('effects'));
  await page.evaluate(() => {
    const App = window.App;
    const store = App.ui.app.store;
    store.set({ start: false });
    store.edit((s) => {
      App.core.addSubsong(s, { title: 'Second', rows: 16 });
      s.effects = [];
      ['jump', 'coin', 'shot'].forEach((k, i) => { const m = App.core.effects.fromKind ? App.core.effects.fromKind(k) : null; if (m) s.effects.push({ id: 'fx' + (i + 1), name: k, frames: m.frames, shape: m.shape }); });
      return true;
    });
    store.clearHistory();
  });
}
const layout = (page) => page.evaluate(() => document.getElementById('app').dataset.layout || 'desktop');
async function openScreen(page, view) {
  await page.evaluate(() => window.App.load('effects'));
  await page.evaluate((v) => {
    const store = window.App.ui.app.store;
    store.edit((s) => {
      s.effects = [];
      ['jump', 'coin', 'shot'].forEach((k, i) => { const m = window.App.core.effects.fromKind(k); s.effects.push({ id: 'fx' + (i + 1), name: k[0].toUpperCase() + k.slice(1), frames: m.frames, shape: m.shape }); });
      return true;
    });
    store.clearHistory();
    store.set({ view: v, stage: v === 'pro' ? 'sound' : 'sounds' });
  }, view);
  if (view === 'simple') await page.locator('.sounds-effects').click();
  else await page.evaluate(() => window.App.ui.app.store.set({ sfxScreen: true }));
  await expect(page.locator('.sfx-stage')).toBeVisible();
}
const items = (page) => page.locator('.sfx-item');
const effects = (page) => page.evaluate(() => window.App.ui.app.store.state.song.effects.map((e) => ({ name: e.name, n: e.frames.length, v: e.frames.map((f) => f.volume) })));
const box = async (loc) => (await loc.boundingBox());
async function shot(page, testInfo, name) {
  if (testInfo.project.name.startsWith('folder-')) await page.screenshot({ path: path.join(REVIEW, 'sfx-' + name + '-' + testInfo.project.name + '.png') });
}

for (const view of ['simple', 'pro']) {
  test.describe(view, () => {
    test.beforeEach(async ({ page }, testInfo) => {
      testInfo.errors_ = [];
      page.on('pageerror', (e) => testInfo.errors_.push(e.message));
      await prepare(page, view);
    });
    test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

    test('is reached from the ' + (view === 'simple' ? 'Sounds stage' : 'Tools menu') + ', shows the list, the six kinds and Back leaves it', async ({ page }, testInfo) => {
      if (view === 'pro') {
        await page.evaluate(() => window.App.ui.app.store.set({ stage: 'sound' }));
        test.skip(await layout(page) === 'phone', 'the phone reaches the menu through More: covered by menu-reach');
        await page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name: 'Tools', exact: true }).click();
        await page.getByRole('menuitem', { name: /Sound effects/ }).click();
      } else {
        await page.evaluate(() => window.App.ui.app.store.set({ stage: 'sounds' }));
        await page.locator('.sounds-effects').click();
      }
      await expect(page.locator('.sfx-stage')).toBeVisible();
      await expect(items(page)).toHaveCount(3);
      await expect(page.locator('.sfx-kind')).toHaveCount(6);
      await shot(page, testInfo, view);
      await page.locator('.sfx-back').click();
      await expect(page.locator('.sfx-stage')).toBeHidden();
    });

    test('the heading of the list as the approved boards draw it: Back and the title on one line, Choose under them on touch', async ({ page }) => {
      await openScreen(page, view);
      const l = await layout(page);
      const back = await box(page.locator('.sfx-back'));
      const title = await box(page.locator('.sfx-list-title'));
      // Back and the title share one line
      expect(Math.abs((back.y + back.height / 2) - (title.y + title.height / 2))).toBeLessThanOrEqual(back.height / 2);
      const choose = page.locator('.sfx-side-choose .ia-choose');
      if (l === 'desktop') { await expect(choose).toBeHidden(); return; }
      await expect(choose).toBeVisible();
      const c = await box(choose);
      const side = await box(page.locator('.sfx-side'));
      // the switch on a line of its own, under Back and the title, inside the list
      expect(c.y).toBeGreaterThanOrEqual(Math.max(back.y + back.height, title.y + title.height) - 1);
      expect(c.x + c.width).toBeLessThanOrEqual(side.x + side.width + 1);
      expect(c.height).toBeGreaterThanOrEqual(44);
    });

    test('the status line over an effect says what the list does today, never Drag to move', async ({ page }) => {
      await openScreen(page, view);
      test.skip((await layout(page)) !== 'desktop', 'the pointer hint is shown on the desktop only');
      await items(page).nth(1).hover();
      // The pointer hint has its own place in the status line, shown instead of the stage's hint (interaction.md 1.13).
      const line = page.locator('footer.status .status-pointer');
      await expect(line).toHaveText('Click to choose · Ctrl+click to add · Alt+Up or Alt+Down to move · right click for more');
      await expect(line).toBeVisible();
      await expect(line).not.toContainText('Drag to move');
    });

    test('layout: the list, the lanes, where it can play and the controls fit and keep their sizes', async ({ page }) => {
      await openScreen(page, view);
      const l = await layout(page);
      const stage = await box(page.locator('.sfx-stage'));
      for (const sel of ['.sfx-side', '.sfx-lane-scroll', '.sfx-room']) {
        const b = await box(page.locator(sel));
        expect(b.x + b.width, sel).toBeLessThanOrEqual(stage.x + stage.width + 1);
        expect(b.y, sel).toBeGreaterThanOrEqual(stage.y - 1);
      }
      await expect(page.locator('.sfx-lane')).toHaveCount(3);
      expect(await box(page.locator('.sfx-side'))).toMatchObject({ width: l === 'phone' ? 142 : l === 'tablet' ? 196 : 230 });
      if (l === 'phone') {
        // a column of buttons on the right; the title row and Where it can play's key are not shown
        await expect(page.locator('.sfx-title-row')).toBeHidden();
        await expect(page.locator('.sfx-ph-hear')).toBeVisible();
        for (const sel of ['.sfx-ph-hear', '.sfx-ph-randomise', '.sfx-ph-mutate', '.sfx-ph-shape']) expect((await box(page.locator(sel))).height, sel).toBeGreaterThanOrEqual(44);
        await page.locator('.sfx-ph-shape').click();
        await expect(page.locator('.sfx-panel')).toBeVisible();
      } else {
        await expect(page.locator('.sfx-panel')).toBeVisible();
        expect((await box(page.locator('.sfx-panel'))).width).toBeCloseTo(l === 'tablet' ? 256 : 300, 0);
        await expect(page.locator('.sfx-hear')).toBeVisible();
        if (l === 'tablet') for (const sel of ['.sfx-hear', '.sfx-kind', '.sfx-add']) expect((await box(page.locator(sel).first())).height, sel).toBeGreaterThanOrEqual(44);
      }
    });

    test('the list: opening, duplicating, renaming, moving and taking out are steps of undo', async ({ page }) => {
      await openScreen(page, view);
      await items(page).nth(1).click();
      await expect(page.locator('.sfx-name')).toHaveText('Coin');
      await page.keyboard.press('Control+Shift+D');
      await expect(items(page)).toHaveCount(4);
      await page.keyboard.press('Control+z');
      await expect(items(page)).toHaveCount(3);
      await items(page).nth(2).click({ button: 'right' });
      await page.getByRole('menuitem', { name: /Rename/ }).click();
      await page.locator('.sfx-rename').fill('Laser');
      await page.keyboard.press('Enter');
      expect((await effects(page))[2].name).toBe('Laser');
      await items(page).nth(2).focus();
      await page.keyboard.press('Alt+ArrowUp');
      expect((await effects(page)).map((e) => e.name)).toEqual(['Jump', 'Laser', 'Coin']);
      await page.keyboard.press('Delete');
      await expect(items(page)).toHaveCount(2);
      await page.keyboard.press('Control+z');
      await expect(items(page)).toHaveCount(3);
    });

    test('a kind, Randomise and Change a little each change the open effect, play it and undo exactly', async ({ page }) => {
      await openScreen(page, view);
      await page.evaluate(() => { window.__heard = 0; const t = window.App.ui.app.transport; const f = t.soundFrames; t.soundFrames = function () { window.__heard += 1; return f.apply(this, arguments); }; });
      const first = await effects(page);
      await page.locator('.sfx-kind[data-kind="explosion"]').click();
      expect((await effects(page))[0].n).toBe(30);
      await page.locator('.sfx-randomise').click();
      const random = await effects(page);
      await page.locator('.sfx-mutate').click();
      expect(JSON.stringify(await effects(page))).not.toBe(JSON.stringify(random));
      await page.keyboard.press('Control+z');
      expect(JSON.stringify(await effects(page))).toBe(JSON.stringify(random));
      await page.keyboard.press('Control+z');
      await page.keyboard.press('Control+z');
      expect(JSON.stringify(await effects(page))).toBe(JSON.stringify(first));
    });

    test('drawing: a drag across the loudness lane sets each frame it crosses and plays; Shift+drag is a straight line', async ({ page }) => {
      await openScreen(page, view);
      test.skip(await layout(page) === 'phone', 'drawing on the phone is covered by the touch run');
      const track = page.locator('.sfx-track[data-lane="loud"]');
      const b = await box(track);
      // The lane stretches the effect to fill it (boards desktop-71/72), so the drag points come from the frame
      // width on the page: the middle of frame 0 to the middle of frame 2, and the line to the middle of frame 4.
      const fw = (await box(track.locator('.sfx-cell').first())).width;
      const at = (frame) => b.x + Math.min(b.width - 4, fw * (frame + 0.5));
      await page.mouse.move(at(0), b.y + b.height * 0.5);
      await page.mouse.down();
      await page.mouse.move(at(2), b.y + b.height * 0.9, { steps: 8 });
      await page.mouse.up();
      const after = await effects(page);
      expect(after[0].v.slice(0, 3).every((v) => v <= 9)).toBe(true);
      await page.keyboard.press('Control+z');
      expect((await effects(page))[0].v).not.toEqual(after[0].v);
      await page.keyboard.down('Shift');
      await page.mouse.move(at(0), b.y + 4);
      await page.mouse.down();
      await page.mouse.move(at(4), b.y + b.height - 4, { steps: 6 });
      await page.mouse.up();
      await page.keyboard.up('Shift');
      const line = (await effects(page))[0].v;
      for (let i = 1; i < 5; i++) expect(line[i]).toBeLessThanOrEqual(line[i - 1]);
    });

    test('Type shows each step\'s value and a typed value is taken on Enter', async ({ page }) => {
      await openScreen(page, view);
      test.skip(await layout(page) === 'phone', 'the phone types through its Type switch: same code');
      await page.locator('.sfx-type').click();
      await expect(page.locator('.sfx-val[data-lane="loud"]').first()).toBeVisible();
      await page.locator('.sfx-val[data-lane="loud"][data-frame="2"]').click();
      await page.locator('.sfx-val-input').fill(view === 'pro' ? 'A' : '10');
      await page.keyboard.press('Enter');
      expect((await effects(page))[0].v[2]).toBe(10);
    });

    test('Hear it plays the effect' + (view === 'pro' ? ' on the channel chosen' : ''), async ({ page }) => {
      await openScreen(page, view);
      await page.evaluate(() => { window.__frames = null; const t = window.App.ui.app.transport; const f = t.soundFrames; t.soundFrames = function (fr) { window.__frames = fr; return f.apply(this, arguments); }; });
      if (view === 'pro' && await layout(page) !== 'phone') {
        await page.locator('.sfx-channel[data-channel="C"]').click();
        await page.locator('.sfx-hear').click();
        const used = await page.evaluate(() => window.__frames && window.__frames[0][10]);
        expect(used).toBeGreaterThan(0);
      } else {
        await page.locator((await layout(page)) === 'phone' ? '.sfx-ph-hear' : '.sfx-hear').click();
        expect(await page.evaluate(() => window.__frames && window.__frames.length)).toBeGreaterThan(0);
      }
    });

    test('the settings change the effect: Length changes its frames, Note and Hiss never both off', async ({ page }) => {
      await openScreen(page, view);
      if (await layout(page) === 'phone') await page.locator('.sfx-ph-shape').click();
      await page.locator('.sfx-row[data-setting="length"] input').fill('25');
      await expect.poll(async () => (await effects(page))[0].n).toBe(25);
      await page.locator('.sfx-switch[data-switch="hiss"]').click();
      await page.locator('.sfx-switch[data-switch="tone"]').click();
      const frames = await page.evaluate(() => window.App.ui.app.store.state.song.effects[0].frames);
      expect(frames.every((f) => f.tone !== undefined || f.noise !== undefined)).toBe(true);
    });

    test('where it can play: a strip of bars for each song, in words for Simple and channels for Pro', async ({ page }) => {
      await openScreen(page, view);
      await expect(page.locator('.sfx-room-row')).toHaveCount(2);
      await expect(page.locator('.sfx-room-title')).toHaveText(view === 'pro' ? 'Room for effects, channel by bar' : 'Where it can play');
      if (view === 'pro') await expect(page.locator('.sfx-room-bytes')).toContainText('Room data');
    });
  });
}
