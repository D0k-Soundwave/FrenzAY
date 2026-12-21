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
    await page.evaluate(() => { const s = document.querySelector('.touch-keys-show'); if (s && !s.hidden) s.click(); });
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
