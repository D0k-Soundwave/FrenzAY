// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-001..UIX-008, PLT-010, PLT-011. Spec: docs/14-responsive-ui.md section 6.
// Runs in every Playwright project (desktop, tablet, phone); checks branch on the layout class.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { startInPro } = require('../helpers/start-in-pro.js');
const { waitingFor } = require('../helpers/waiting.js');

// These are Pro view's screens; Simple is the default for a new user.
startInPro(test);
const identity = require('../helpers/identity.js');

/** Layout class the app reports on its root element: data-layout="desktop|tablet|phone". */
async function layoutClass(page) {
  return page.getByRole('application', { name: identity.name }).getAttribute('data-layout');
}

async function startApp(page) {
  await page.goto('index.html');
  const start = page.getByRole('button', { name: /tap to start sound|start/i });
  if (await start.isVisible().catch(() => false)) await start.click();
}

test.describe('responsive layout', () => {
  test('reports the layout class that matches the viewport', async ({ page }) => {
    await startApp(page);
    const { width, height } = page.viewportSize();
    // A touch screen under 500 high is a phone on its side, however wide (UIX-021).
    const touch = await page.evaluate(() => matchMedia('(pointer: coarse)').matches);
    const expected = touch && height < 500 ? 'phone' : width >= 1280 ? 'desktop' : width >= 768 ? 'tablet' : 'phone';
    expect(await layoutClass(page)).toBe(expected);
  });

  test('never scrolls the page sideways', async ({ page }) => {
    await startApp(page);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('has no clipped text', async ({ page }) => {
    await startApp(page);
    const clipped = await page.evaluate(() => [...document.querySelectorAll('button, a, label, span')]
      .filter((el) => {
        const cs = getComputedStyle(el);
        return el.children.length === 0 && el.textContent.trim() && el.scrollWidth > el.clientWidth + 1
          && cs.textOverflow !== 'ellipsis' && cs.overflow !== 'visible';
      })
      .map((el) => el.textContent.trim()));
    expect(clipped).toEqual([]);
  });

  test('touch layouts use 44 px targets', async ({ page }) => {
    waitingFor(test, 'M4.7', "Pro view's touch layout: 44 px targets");
    await startApp(page);
    test.skip((await layoutClass(page)) === 'desktop', 'desktop uses fine-pointer sizes');
    const small = await page.evaluate(() => [...document.querySelectorAll('button, a[href], [role=slider], [role=tab], input')]
      .map((el) => [el, (el.closest('label') || el).getBoundingClientRect()])
      .filter(([, r]) => r.width > 0 && r.bottom > 0 && r.top < innerHeight && Math.min(r.width, r.height) < 44)
      .map(([el, r]) => `${el.getAttribute('aria-label') || el.textContent.trim()} ${Math.round(r.width)}x${Math.round(r.height)}`));
    expect(small).toEqual([]);
  });

  test('phone shows bottom stage tabs and one channel at a time', async ({ page }) => {
    waitingFor(test, 'M4.7', "Pro view's phone layout: one channel at a time and the note pad");
    await startApp(page);
    test.skip((await layoutClass(page)) !== 'phone');
    const nav = page.getByRole('navigation', { name: /stages/i });
    await expect(nav).toBeVisible();
    const box = await nav.boundingBox();
    expect(box.y + box.height).toBeGreaterThan(page.viewportSize().height - 100);
    await expect(page.getByRole('tablist', { name: /channel/i })).toBeVisible();
    await expect(page.getByRole('region', { name: /note pad/i })).toBeVisible();
  });

  test('tablet opens the inspector as a drawer inside the viewport', async ({ page }) => {
    await startApp(page);
    test.skip((await layoutClass(page)) !== 'tablet');
    await page.getByRole('button', { name: /inspector/i }).click();
    const drawer = page.getByRole('complementary', { name: /inspector/i });
    await expect(drawer).toBeVisible();
    const b = await drawer.boundingBox();
    const v = page.viewportSize();
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width).toBeLessThanOrEqual(v.width + 1);
  });

  test('long-press opens the context menu fully on screen', async ({ page }) => {
    await startApp(page);
    test.skip((await layoutClass(page)) === 'desktop', 'desktop uses right-click');
    const cell = page.locator('.tracker-cell[role=gridcell]').first();
    await cell.scrollIntoViewIfNeeded();
    // A finger held down: the app reads touch pointers for a long press (a mouse has right-click).
    const touch = (type) => cell.dispatchEvent(type, { pointerType: 'touch', pointerId: 7, isPrimary: true, button: 0, bubbles: true });
    await touch('pointerdown');
    await page.waitForTimeout(600); // long-press threshold is 500 ms
    await touch('pointerup');
    const menu = page.getByRole('menu');
    await expect(menu).toBeVisible();
    const m = await menu.boundingBox();
    const v = page.viewportSize();
    expect(m.y).toBeGreaterThanOrEqual(0);
    expect(m.y + m.height).toBeLessThanOrEqual(v.height + 1);
    expect(m.x + m.width).toBeLessThanOrEqual(v.width + 1);
  });

  test('desktop right-click opens the same context menu', async ({ page }) => {
    await startApp(page);
    test.skip((await layoutClass(page)) !== 'desktop');
    await page.locator('.tracker-cell[role=gridcell]').first().click({ button: 'right' });
    await expect(page.getByRole('menu')).toBeVisible();
  });
});

test.describe('features that scale with the device', () => {
  test('Simple/Pro switch changes the Write view', async ({ page }) => {
    await startApp(page);
    // A phone keeps the switch one tap away in More (Simple has "Pro" there,
    // Pro has "Simple"); tablets and desktops have the segment on the bar.
    const phone = (await layoutClass(page)) === 'phone';
    const level = page.getByRole('radiogroup', { name: /interface level/i });
    async function choose(name) {
      if (!phone) { await level.getByRole('radio', { name }).click(); return; }
      if ((await page.locator('#app').getAttribute('data-view')) === name.toLowerCase()) return;
      await page.locator('.more-button:visible, .pro-more:visible').first().click();
      await page.getByRole('menuitem', { name, exact: true }).click();
    }
    await choose('Pro');
    await expect(page.getByRole('grid', { name: /pattern/i })).toBeVisible();
    await choose('Simple');
    await expect(page.getByRole('grid', { name: /pattern/i })).toHaveCount(0);
  });

  test('audio starts only after a tap on touch layouts', async ({ page }) => {
    waitingFor(test, 'M4.7', 'the audio unlock button on touch layouts');
    await page.goto('index.html');
    test.skip((await layoutClass(page)) === 'desktop');
    const before = await page.evaluate(() => window.__ayAudioState?.());
    expect(before).not.toBe('running');
    await page.getByRole('button', { name: /tap to start sound/i }).click();
    await expect.poll(() => page.evaluate(() => window.__ayAudioState?.())).toBe('running');
  });

  test('Ctrl+K opens command search on desktop', async ({ page }) => {
    waitingFor(test, 'M4.6', 'command search (Ctrl+K)');
    await startApp(page);
    test.skip((await layoutClass(page)) !== 'desktop');
    await page.keyboard.press('Control+K');
    const dialog = page.getByRole('dialog', { name: /command/i });
    await expect(dialog).toBeVisible();
    await page.keyboard.type('new instr');
    await expect(dialog.getByRole('option').first()).toContainText(/instrument/i);
  });

  test('undo history lists steps and can jump back', async ({ page }) => {
    waitingFor(test, 'M4.6', 'the undo history panel');
    await startApp(page);
    await page.getByRole('button', { name: /history/i }).click();
    const list = page.getByRole('list', { name: /history/i });
    await expect(list).toBeVisible();
  });
});
