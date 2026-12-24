// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-039, UIX-040. Spec: docs/design/layout.md sections 1, 2, 4, 5, 6 and 8.
// Fits every screen: at 1280 x 800, 1366 x 768, 1920 x 1080, 2560 x 1440 and a 1024 x 768 tablet with the touch
// keyboard open, in Pro and in Simple, the work area has its minimum, every panel edge can be reached, and the page
// shows no console error or Issues entry (the page watcher, QAL-001). Dragged sizes are kept in the app's settings
// only: never in a saved project. The rows this job touches are measured for exact alignment (layout.md section 8).
// Review pictures are saved where reviewDir() says (REVIEW_PICTURES=docs: docs/design/review/jl1).
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('../helpers/clean-page.js');
const { reviewDir } = require('../helpers/review-dir.js');
const { startInPro } = require('../helpers/start-in-pro.js');

const DESKTOPS = [[1280, 800], [1366, 768], [1920, 1080], [2560, 1440]];
// A touch tablet held sideways (a coarse pointer makes it a tablet, UIX-001).
const TABLET = { viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };

function pictures(name) {
  const dir = process.env.REVIEW_PICTURES === 'docs' ? path.join(reviewDir(), 'jl1') : path.join(reviewDir(), 'jl1');
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, name);
}

// How many tracker rows are fully in sight, from the page's own boxes.
const visibleRows = (page) => page.evaluate(() => {
  const t = document.querySelector('.tracker');
  if (!t || !t.getClientRects().length) return -1;
  const box = t.getBoundingClientRect();
  const head = t.querySelector('.tracker-head').getBoundingClientRect();
  return [...t.querySelectorAll('.tracker-row')].filter((r) => {
    const q = r.getBoundingClientRect();
    return q.top >= head.bottom - 0.5 && q.bottom <= box.bottom + 0.5;
  }).length;
});

// The centre lines of the controls in each row of one kind, measured from their boxes (the method of the design
// side's align-check.js): returns a list of the rows whose controls do not share one centre line.
const misaligned = (page, rowSelector, itemSelector) => page.evaluate(([rows, items]) => {
  const out = [];
  document.querySelectorAll(rows).forEach((row) => {
    if (!row.getClientRects().length) return;
    let els = [...row.querySelectorAll(items)].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2; });
    els = els.filter((e) => !els.some((o) => o !== e && o.contains(e)));
    const centres = new Set(els.map((e) => { const r = e.getBoundingClientRect(); return Math.round((r.top + r.height / 2) * 2) / 2; }));
    if (centres.size > 1) out.push(row.className.toString().split(' ')[0] + ': ' + [...centres].join(', '));
  });
  return out;
}, [rowSelector, itemSelector]);

async function open(page, view) {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
  await page.evaluate((v) => window.App.ui.app.store.set({ start: false, view: v, stage: 'write' }), view);
  await page.waitForTimeout(400);
}

// Every edge that is on the screen can be reached: it lies inside the window and the topmost thing at its middle is
// the edge itself (nothing covers it).
const edgesReachable = (page) => page.evaluate(() => {
  const bad = [];
  document.querySelectorAll('.panel-edge').forEach((e) => {
    if (!e.getClientRects().length) return;
    const r = e.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const inside = r.right > 0 && r.bottom > 0 && x < window.innerWidth && y < window.innerHeight;
    const top = inside ? document.elementFromPoint(x, y) : null;
    if (!inside || top !== e) bad.push(e.className + ' at ' + Math.round(x) + ',' + Math.round(y) + ' covered by ' + (top ? top.className : 'nothing'));
  });
  return bad;
});

for (const [width, height] of DESKTOPS) {
  test.describe(`desktop ${width} x ${height}`, () => {
    test.use({ viewport: { width, height } });
    test.skip(({ browserName }) => browserName !== 'chromium', 'the sizes are set by the test itself; one engine is enough');

    test.describe('Pro', () => {
      startInPro(test);
      test('the tracker keeps its 12 rows, the edges are reachable, the page is clean', async ({ page }) => {
        await open(page, 'pro');
        expect(await visibleRows(page)).toBeGreaterThanOrEqual(12);
        expect(await edgesReachable(page)).toEqual([]);
        await page.screenshot({ path: pictures(`pro-${width}x${height}.png`) });
        const state = await page.evaluate(() => window.App.ui.app.store.state.panels);
        expect(state.left).toMatch(/docked|rail/);
      });
    });

    test('Simple: the roll keeps its 10 note rows and the page is clean', async ({ page }) => {
      await open(page, 'simple');
      const roll = await page.evaluate(() => {
        const r = [...document.querySelectorAll('.roll')].find((e) => e.getClientRects().length);
        return r ? Math.round(r.getBoundingClientRect().height) : -1;
      });
      expect(roll).toBeGreaterThanOrEqual(240);   // 10 rows at 24 px (layout.md section 2)
      expect(await edgesReachable(page)).toEqual([]);
      await page.screenshot({ path: pictures(`simple-${width}x${height}.png`) });
    });
  });
}

test.describe('tablet 1024 x 768, keyboard open', () => {
  test.use(TABLET);
  test.skip(({ browserName }) => browserName !== 'chromium', 'a touch screen is emulated in Chromium');
  startInPro(test);

  test('the tracker keeps 8 rows, the keyboard is 136 px with its four buttons two by two, headers on one line', async ({ page }) => {
    await open(page, 'pro');
    expect(await visibleRows(page)).toBeGreaterThanOrEqual(8);
    const keys = await page.evaluate(() => {
      const d = document.querySelector('.touch-dock');
      const side = [...d.querySelectorAll('.touch-side-col > *')].map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.height)]; });
      return { height: Math.round(d.getBoundingClientRect().height), side, bottom: Math.round(d.getBoundingClientRect().bottom), win: window.innerHeight };
    });
    expect(keys.height).toBe(136);
    expect(keys.side.length).toBe(4);
    expect(new Set(keys.side.map((s) => s[0])).size).toBe(2);   // two columns
    expect(new Set(keys.side.map((s) => s[1])).size).toBe(2);   // two rows
    keys.side.forEach((s) => expect(s[2]).toBeGreaterThanOrEqual(44));
    expect(await misaligned(page, '.tracker-ch', '.tracker-ch-name, .tracker-ch-side, .listen-mute, .listen-solo')).toEqual([]);
    await page.screenshot({ path: pictures('pro-tablet-1024x768.png') });
  });

  test('Simple on the tablet: the roll keeps its 10 note rows and the page is clean', async ({ page }) => {
    await open(page, 'simple');
    const roll = await page.evaluate(() => {
      const r = [...document.querySelectorAll('.roll')].find((e) => e.getClientRects().length);
      return r ? Math.round(r.getBoundingClientRect().height) : -1;
    });
    expect(roll).toBeGreaterThanOrEqual(240);
    await page.screenshot({ path: pictures('simple-tablet-1024x768.png') });
  });

  test('the mixer and the keyboard are never both open when that leaves under 8 rows', async ({ page }) => {
    await open(page, 'pro');
    await page.evaluate(() => window.App.ui.app.store.set({ panels: { bottom: 'dock' } }));
    await page.waitForTimeout(300);
    const state = await page.evaluate(() => ({ keys: !document.querySelector('.touch-dock').hidden, dock: window.App.ui.app.store.state.panels.bottom }));
    expect(state.keys && state.dock === 'dock').toBe(false);
    // Opening the keyboard again puts the mixer away.
    await page.getByRole('button', { name: /keyboard/i }).first().click().catch(() => {});
    await page.evaluate(() => { const s = document.querySelector('.keys-box .keys-keyboard'); if (s && s.getAttribute('aria-pressed') !== 'true') s.click(); });
    await page.waitForTimeout(300);
    const after = await page.evaluate(() => ({ keys: !document.querySelector('.touch-dock').hidden, dock: window.App.ui.app.store.state.panels.bottom }));
    expect(after.keys && after.dock === 'dock').toBe(false);
    expect(await visibleRows(page)).toBeGreaterThanOrEqual(8);
  });
});

test.describe('resizing the panels (desktop 1920 x 1080, Pro)', () => {
  test.use({ viewport: { width: 1920, height: 1080 } });
  test.skip(({ browserName }) => browserName !== 'chromium', 'one engine is enough');
  startInPro(test);

  const widthOf = (page, sel) => page.evaluate((s) => Math.round(document.querySelector(s).getBoundingClientRect().width), sel);
  const edgeMid = (page, sel) => page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, sel);

  test('a drag sets the size, a double-click gives the automatic one back, Home and End go to the ends', async ({ page }) => {
    await open(page, 'pro');
    expect(await widthOf(page, '.project')).toBe(237);          // 236 + its border
    const [x, y] = await edgeMid(page, '.panel-edge-left');
    await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 60, y, { steps: 4 }); await page.mouse.up();
    expect(await widthOf(page, '.project')).toBe(297);
    await page.locator('.panel-edge-left').dblclick();
    expect(await widthOf(page, '.project')).toBe(237);
    await page.locator('.panel-edge-left').focus();
    await page.keyboard.press('ArrowRight');
    expect(await widthOf(page, '.project')).toBe(253);
    await page.keyboard.press('End');
    expect(await widthOf(page, '.project')).toBe(401);
    await page.keyboard.press('Home');
    expect(await widthOf(page, '.project')).toBe(181);
    const aria = await page.locator('.panel-edge-left').evaluate((e) => [e.getAttribute('role'), e.getAttribute('aria-valuenow'), e.getAttribute('aria-valuemin'), e.getAttribute('aria-valuemax')]);
    expect(aria).toEqual(['separator', '180', '180', '400']);
  });

  test('dragged below the smallest size a panel snaps to folded; Enter unfolds it', async ({ page }) => {
    await open(page, 'pro');
    const [x, y] = await edgeMid(page, '.panel-edge-right');
    await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 200, y, { steps: 5 }); await page.mouse.up();
    expect(await page.evaluate(() => window.App.ui.app.store.state.panels.right)).toBe('collapsed');
    await page.locator('.inspector .panel-edge-right').focus();
    await page.keyboard.press('Enter');
    expect(await page.evaluate(() => window.App.ui.app.store.state.panels.right)).toBe('docked');
  });

  test('sizes are kept in the app settings per screen type, survive a reload, and never reach a saved project', async ({ page }) => {
    await open(page, 'pro');
    await page.locator('.panel-edge-bottom').focus();
    await page.keyboard.press('ArrowUp');
    await page.locator('.panel-edge-left').focus();
    await page.keyboard.press('ArrowRight');
    await page.evaluate(() => window.App.ui.app.panels.sizes.saved());
    const kept = await page.evaluate(() => window.App.platform.ready().then((a) => a.getSetting('panelSizes')));
    expect(kept).toEqual({ version: 1, layouts: { desktop: { bottom: 192, left: 252 } } });
    // A saved project holds the song and nothing of the screen.
    const text = await page.evaluate(() => window.App.core.writeProject(window.App.ui.app.store.state.song).text);
    expect(text).not.toMatch(/panelSizes|--w-project|--w-inspector|--h-dock|"layouts"/);
    await page.reload();
    await page.evaluate(() => window.App.ui.app.ready);
    await page.evaluate(() => window.App.ui.app.store.set({ start: false, view: 'pro', stage: 'write' }));
    await page.waitForTimeout(400);
    expect(await widthOf(page, '.project')).toBe(253);
    // Reset panel sizes, in Settings.
    await page.evaluate(() => window.App.ui.app.frame.resetSizes());
    await page.evaluate(() => window.App.ui.app.panels.sizes.saved());
    expect(await widthOf(page, '.project')).toBe(237);
    expect(await page.evaluate(() => window.App.platform.ready().then((a) => a.getSetting('panelSizes')))).toEqual({ version: 1, layouts: {} });
  });

  test('a window too small for a kept size shows the panel smaller and keeps the size', async ({ page }) => {
    await open(page, 'pro');
    await page.locator('.panel-edge-right').focus();
    await page.keyboard.press('End');
    await page.evaluate(() => window.App.ui.app.panels.sizes.saved());
    await page.setViewportSize({ width: 1100, height: 1080 });
    await page.waitForTimeout(300);
    const work = await page.evaluate(() => Math.round(document.querySelector('.editor').getBoundingClientRect().width));
    expect(work).toBeGreaterThanOrEqual(640);
    expect((await page.evaluate(() => window.App.platform.ready().then((a) => a.getSetting('panelSizes')))).layouts.desktop.right).toBe(480);
  });
});

// A drag on an edge with the mouse, from its middle, by dx and dy CSS px.
async function dragEdge(page, locator, dx, dy) {
  const r = await locator.boundingBox();
  const x = r.x + r.width / 2, y = r.y + r.height / 2;
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y + dy, { steps: 5 }); await page.mouse.up();
}
const keptSizes = (page) => page.evaluate(() => window.App.ui.app.panels.sizes.saved().then(() => window.App.platform.ready()).then((a) => a.getSetting('panelSizes')));
const heightOf = (page, sel) => page.evaluate((s) => Math.round([...document.querySelectorAll(s)].find((e) => e.getClientRects().length).getBoundingClientRect().height), sel);

test.describe('tablet 1024 x 768: the drawers and the keyboard dock have their own edges', () => {
  test.use(TABLET);
  test.skip(({ browserName }) => browserName !== 'chromium', 'a touch screen is emulated in Chromium');
  startInPro(test);

  test('the inspector drawer: its open edge sets its width (280 px up to 60%), a double-tap gives 320 back, kept for the tablet', async ({ page }) => {
    await open(page, 'pro');
    await page.evaluate(() => window.App.ui.app.store.set({ panels: { right: 'docked' } }));
    const edge = page.locator('.inspector .panel-edge-right');
    await expect(edge).toBeVisible();
    expect(Math.round((await edge.boundingBox()).width)).toBe(44);
    expect(await page.evaluate(() => Math.round(document.querySelector('.inspector').getBoundingClientRect().width))).toBe(321);   // 320 + its border
    await dragEdge(page, edge, -60, 0);
    expect(await page.evaluate(() => Math.round(document.querySelector('.inspector').getBoundingClientRect().width))).toBe(381);
    expect((await keptSizes(page)).layouts).toEqual({ tablet: { right: 380 } });
    await edge.focus();
    await page.keyboard.press('End');
    expect(await page.evaluate(() => Math.round(document.querySelector('.inspector').getBoundingClientRect().width))).toBe(615);
    await edge.dblclick();
    expect(await page.evaluate(() => Math.round(document.querySelector('.inspector').getBoundingClientRect().width))).toBe(321);
    expect(await edgesReachable(page)).toEqual([]);
  });

  test('the project drawer: its open edge sets its width', async ({ page }) => {
    await open(page, 'pro');
    await page.evaluate(() => window.App.ui.app.store.set({ panels: { left: 'docked' } }));
    const edge = page.locator('.project .panel-edge-left');
    await expect(edge).toBeVisible();
    await dragEdge(page, edge, 50, 0);
    expect(await page.evaluate(() => Math.round(document.querySelector('.project').getBoundingClientRect().width))).toBe(315);   // 314 + its border
    expect((await keptSizes(page)).layouts).toEqual({ tablet: { left: 314 } });
  });

  test('the keyboard dock: its top edge sets its height, the mixer folds for it, and dragged below its smallest the keyboard is put away', async ({ page }) => {
    await open(page, 'pro');
    const edge = page.locator('.touch-dock .panel-edge-keys');
    await expect(edge).toBeVisible();
    expect(await edge.getAttribute('aria-label')).toBe('Keyboard height');
    expect(Math.round((await edge.boundingBox()).height)).toBe(44);
    await dragEdge(page, edge, 0, -40);
    expect(await heightOf(page, '.touch-dock')).toBe(176);
    expect((await keptSizes(page)).layouts).toEqual({ tablet: { keys: 176 } });
    // The keys still answer a tap: the edge lies over the hint line only.
    const key = await page.locator('.touch-dock .key-white').first().boundingBox();
    const top = await page.evaluate(([x, y]) => document.elementFromPoint(x, y).className, [key.x + key.width / 2, key.y + 4]);
    expect(top).toMatch(/\bkey-white\b/);
    await page.locator('.touch-dock .panel-edge-keys').dblclick();
    expect(await heightOf(page, '.touch-dock')).toBe(136);
    await dragEdge(page, page.locator('.touch-dock .panel-edge-keys'), 0, 100);
    await expect(page.locator('.touch-dock')).toBeHidden();
    await expect(page.locator('.keys-box .keys-keyboard')).toHaveAttribute('aria-pressed', 'false');
  });
});

for (const [width, height] of [[1180, 820], [1366, 1024]]) {
  test.describe(`tablet ${width} x ${height}, keyboard open`, () => {
    test.use({ ...TABLET, viewport: { width, height } });
    test.skip(({ browserName }) => browserName !== 'chromium', 'a touch screen is emulated in Chromium');
    startInPro(test);

    test('Pro: the tracker keeps 8 rows, nothing runs off the side, the edges are reachable', async ({ page }) => {
      await open(page, 'pro');
      expect(await visibleRows(page)).toBeGreaterThanOrEqual(8);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      expect(await edgesReachable(page)).toEqual([]);
      expect(await misaligned(page, '.tracker-ch', '.tracker-ch-name, .tracker-ch-side, .listen-mute, .listen-solo')).toEqual([]);
      await page.screenshot({ path: pictures(`pro-tablet-${width}x${height}.png`) });
    });

    test('Simple: the roll keeps its 10 note rows', async ({ page }) => {
      await open(page, 'simple');
      expect(await heightOf(page, '.roll')).toBeGreaterThanOrEqual(240);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await page.screenshot({ path: pictures(`simple-tablet-${width}x${height}.png`) });
    });
  });
}

test.describe('the edges inside the work area (desktop 1920 x 1080)', () => {
  test.use({ viewport: { width: 1920, height: 1080 } });
  test.skip(({ browserName }) => browserName !== 'chromium', 'one engine is enough');

  test('Simple: the edge over the drum boxes sets their height, the roll keeps its 10 rows, a double-click gives the first size back', async ({ page }) => {
    await open(page, 'simple');
    const edge = page.locator('.drum-grid .panel-edge-drums');
    await expect(edge).toBeVisible();
    const first = await heightOf(page, '.drum-grid');
    await dragEdge(page, edge, 0, -60);
    expect(await heightOf(page, '.drum-grid')).toBe(first + 60);
    expect((await keptSizes(page)).layouts).toEqual({ desktop: { drums: first + 60 } });
    await page.locator('.drum-grid .panel-edge-drums').focus();
    await page.keyboard.press('End');
    expect(await heightOf(page, '.roll')).toBeGreaterThanOrEqual(240);
    await page.keyboard.press('Home');
    const least = await heightOf(page, '.drum-grid');
    expect(await page.evaluate(() => document.querySelectorAll('.drum-grid .drum-row').length)).toBeGreaterThanOrEqual(3);
    expect(least).toBeLessThan(first + 60);
    await page.locator('.drum-grid .panel-edge-drums').dblclick();
    expect(await heightOf(page, '.drum-grid')).toBe(first);
    expect(await edgesReachable(page)).toEqual([]);
  });

  test.describe('Pro', () => {
    startInPro(test);
    test('Split: the edge between the panes sets the lower one, each keeps its smallest, kept with the sizes', async ({ page }) => {
      await open(page, 'pro');
      await page.evaluate(() => window.App.ui.app.store.set({ displayMode: 'split' }));
      const edge = page.locator('.split-handle .panel-edge-split');
      await expect(edge).toBeVisible();
      expect(await edge.getAttribute('role')).toBe('separator');
      const first = await heightOf(page, '.split-pane:last-child');
      await dragEdge(page, edge, 0, -50);
      expect(await heightOf(page, '.split-pane:last-child')).toBe(first + 50);
      expect((await keptSizes(page)).layouts).toEqual({ desktop: { split: first + 50 } });
      await page.locator('.split-handle .panel-edge-split').focus();
      await page.keyboard.press('Home');
      expect(await heightOf(page, '.split-pane:last-child')).toBe(120);
      await page.keyboard.press('End');
      expect(await heightOf(page, '.split-pane:first-child')).toBe(120);
      await page.locator('.split-handle .panel-edge-split').dblclick();
      expect(await heightOf(page, '.split-pane:last-child')).toBe(first);
      expect(await edgesReachable(page)).toEqual([]);
    });
  });
});

test.describe('pop-ups on a large window grown to 115% (2560 x 1440, layout.md 1.6)', () => {
  test.use({ viewport: { width: 2560, height: 1440 } });
  test.skip(({ browserName }) => browserName !== 'chromium', 'one engine is enough');
  startInPro(test);

  const shownMenu = (page) => page.evaluate(() => {
    const e = [...document.querySelectorAll('[role=menu]')].find((q) => q.getClientRects().length);
    if (!e) return null;
    const r = e.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
  });

  test('a menu opened at the pointer opens where it was pressed, and a menu near the edge stays on the screen', async ({ page }) => {
    await open(page, 'pro');
    expect(await page.evaluate(() => document.getElementById('app').getAttribute('data-scale'))).toBe('1.15');
    const cell = await page.locator('.tracker .tracker-cell').first().boundingBox();
    const x = Math.round(cell.x + cell.width / 2), y = Math.round(cell.y + cell.height / 2);
    await page.mouse.click(x, y, { button: 'right' });
    const m = await shownMenu(page);
    expect(Math.abs(m.left - (x + 2 * 1.15))).toBeLessThanOrEqual(1.5);
    expect(Math.abs(m.top - (y + 2 * 1.15))).toBeLessThanOrEqual(1.5);
    await page.keyboard.press('Escape');
    // The last channel's head: its menu ends inside the window, 8 px of air at the most kept.
    const head = await page.locator('.tracker .tracker-ch').last().boundingBox();
    await page.mouse.click(head.x + head.width - 4, head.y + head.height / 2, { button: 'right' });
    const c = await shownMenu(page);
    expect(c.right).toBeLessThanOrEqual(2560);
    expect(c.bottom).toBeLessThanOrEqual(1440);
    expect(c.left).toBeGreaterThanOrEqual(0);
  });

  test('a drag box (the shared placeBox) lies between the two pointer places', async ({ page }) => {
    await open(page, 'pro');
    const r = await page.evaluate(() => {
      const host = document.querySelector('.tracker');
      const box = document.createElement('div');
      box.style.position = 'absolute';
      host.style.position = 'relative';
      host.appendChild(box);
      const hb = host.getBoundingClientRect();
      const x0 = Math.round(hb.left + 100), y0 = Math.round(hb.top + 80);
      window.App.ui.placeBox(box, hb, x0, y0, x0 + 230, y0 + 115);
      const q = box.getBoundingClientRect();
      const out = { dl: q.left - x0, dt: q.top - y0, w: q.width, h: q.height };
      box.remove();
      return out;
    });
    expect(Math.abs(r.dl)).toBeLessThanOrEqual(1);
    expect(Math.abs(r.dt)).toBeLessThanOrEqual(1);
    expect(Math.abs(r.w - 230)).toBeLessThanOrEqual(1);
    expect(Math.abs(r.h - 115)).toBeLessThanOrEqual(1);
  });

  test('a menu of the menu bar opens under its button', async ({ page }) => {
    await open(page, 'pro');
    const button = page.locator('.menubar button.menu').nth(1);
    const b = await button.boundingBox();
    await button.click();
    await expect(page.locator('.popover[role=menu]')).toBeVisible();   // the menus load on first use
    const m = await shownMenu(page);
    expect(Math.abs(m.left - b.x)).toBeLessThanOrEqual(1.5);
    expect(Math.abs(m.top - (b.y + b.height + 4 * 1.15))).toBeLessThanOrEqual(1.5);
  });
});
