// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-001, UIX-021. The top bar stays whole after every stage switch and
// back: in Simple and in Pro, by the stage tabs and by Pro's stage keys, in
// every Pro layout, with Simple's loop setting on, and at a web address under
// the service worker. Every top-bar control keeps its size, its place and
// nothing drawn over it, the same as on the first Write screen.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { PLATFORM } = require('../helpers/e2e-sets.js');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

// Each shown top-bar control: its name, its box, and whether it is on top at its middle.
async function topBar(page) {
  return page.evaluate(() => {
    const tb = document.querySelector('.topbar');
    if (!tb) return { view: window.App.ui.app.store.state.view, controls: ['no top bar'] };
    const vw = window.innerWidth; const vh = window.innerHeight;
    const controls = [];
    for (const b of tb.querySelectorAll('button, .readout')) {
      const r = b.getBoundingClientRect();
      if (r.width === 0 || r.height === 0 || getComputedStyle(b).visibility === 'hidden') continue;
      const hit = document.elementFromPoint(Math.min(vw - 1, Math.max(0, r.left + r.width / 2)), Math.min(vh - 1, Math.max(0, r.top + r.height / 2)));
      const onTop = !!hit && (b.contains(hit) || hit.contains(b));
      const name = b.getAttribute('data-help') || b.className;
      controls.push(name + ' ' + [r.left, r.top, r.width, r.height].map(Math.round).join(',') + (onTop ? '' : ' covered'));
    }
    return { view: window.App.ui.app.store.state.view, controls };
  });
}

const tabs = 'button.stage-tab:visible';
const edges = 'button.edge-button:visible';

// Back to the music page: the first stage tab, or on a phone held sideways (board phone-204) Back to the song.
// A stage opened by its key on a phone has no header of its own; the user goes back by an edge button's
// page and its Back to the song. Home is checked, so a comparison is never made from another stage.
async function home(page) {
  const head = page.locator('.pp-header');
  const back = async () => head.getByRole('button', { name: 'Back to the song' }).click();
  if (await head.isVisible()) await back();
  else if (await page.locator(tabs).count()) await page.locator(tabs).nth(0).click();
  else if (await page.locator(edges).count()) {
    await page.locator(edges).nth(0).click();
    await expect(head).toBeVisible();
    await back();
  }
  await expect.poll(() => page.evaluate(() => window.App.ui.app.store.state.stage)).toBe('write');
}

// The view switch where the top bar shows it; on a phone it is not in the
// bar, so the view is set as the phone's own menu does.
async function toView(page, view, label) {
  const button = page.locator('.topbar button.segment:visible, .stages button.segment:visible').filter({ hasText: label }).first();
  if (await button.count()) await button.click();
  else await page.evaluate((v) => window.App.ui.app.store.set({ view: v, stage: 'write' }), view);
}

test('the top bar is whole after every stage switch and back', PLATFORM, async ({ page }) => {
  test.setTimeout(240000);
  const first = {};
  const check = async (what) => {
    const now = await topBar(page);
    expect(now.controls, what).not.toContain('no top bar');
    if (!first[now.view]) { first[now.view] = now.controls; return; }
    expect(now.controls, what).toEqual(first[now.view]);
  };
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.ui.app.store.set({ start: false }));
  await page.waitForTimeout(500);
  await check('Simple Write');
  const round = async (label) => {
    if (await page.locator(edges).count()) {
      const m = await page.locator(edges).count();
      for (let i = 0; i < m; i++) {
        const name = ((await page.locator(edges).nth(i).getAttribute('data-edge')) || '').trim();
        await page.locator(edges).nth(i).click();
        await page.waitForTimeout(300);
        await home(page);
        await page.waitForTimeout(300);
        await check(label + ': back from ' + name);
      }
      return;
    }
    const n = await page.locator(tabs).count();
    for (let i = 1; i < n; i++) {
      const name = ((await page.locator(tabs).nth(i).textContent()) || '').trim();
      if (/More/.test(name)) continue;
      await page.locator(tabs).nth(i).click();
      await page.waitForTimeout(300);
      await page.locator(tabs).nth(0).click();
      await page.waitForTimeout(300);
      await check(label + ': back from ' + name);
    }
  };
  await round('Simple');
  const loop = page.locator('button.loop-button:visible').first();
  if (await loop.isVisible().catch(() => false)) {
    await loop.click();
    await page.waitForTimeout(300);
    await round('Simple, loop setting on');
    await page.evaluate(() => window.App.ui.app.store.set({ loopSetting: false }));
    await check('Simple, loop setting done');
  }
  await toView(page, 'pro', 'Pro');
  await page.waitForFunction(() => window.App.ui.app.store.state.view === 'pro');
  await page.waitForTimeout(800);
  await check('Pro Write');
  await round('Pro');
  for (const key of ['F2', 'F3', 'F4', 'F5', 'F6', 'F7']) {
    await page.locator('body').click({ position: { x: 5, y: page.viewportSize().height - 5 } }).catch(() => {});
    await page.keyboard.press(key);
    await page.waitForTimeout(300);
    await home(page);
    await page.waitForTimeout(300);
    await check('Pro: back from key ' + key);
  }
  for (const layout of ['classic', 'timeline', 'standard']) {
    await page.evaluate((l) => window.App.ui.app.store.set({ proLayout: l }), layout);
    await page.waitForTimeout(500);
    await round('Pro ' + layout);
  }
  await toView(page, 'simple', 'Simple');
  await page.waitForFunction(() => window.App.ui.app.store.state.view === 'simple');
  await page.waitForTimeout(500);
  await check('Simple again');
  await round('Simple again');
});
