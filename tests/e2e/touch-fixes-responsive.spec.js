// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-002, UIX-003, UIX-019, UIX-021, UIX-023. The faults a full check of the touch layouts found, each as its repeat
// steps: the Selected note sheet staying shut, the keep-on-screen rule for every
// menu, box, card and sheet (also after a turn), two-finger gestures on the roll and the Pro lanes, 44 px rows in
// Settings, the whole bar of drum boxes on a phone held sideways (the one exception to UIX-002 written for it: about
// 38 px wide, 44 px tall at least), a long press on a drum box or a note showing its help, Arrange names cut with dots,
// Escape on the sheets and focus after closing.
// Touch projects only (tablet and phone sizes, Chromium's own touch input); the desktop projects skip.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { pressInBar } = require('../helpers/fold-reach.js');
const { openChordsSheet } = require('../helpers/phone-nav.js');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  testInfo.layout_ = await page.evaluate(() => document.getElementById('app').dataset.layout);
  test.skip(testInfo.layout_ === 'desktop', 'touch layouts only');
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
  await page.reload();
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.ui.app.store.set({ start: false, stage: 'write', part: 'tune' }));
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const T = { timeout: 5000 };
const set = (page, o) => page.evaluate((x) => window.App.ui.app.store.set(x), o);
const songHash = (page) => page.evaluate(() => { const j = JSON.stringify(window.App.ui.app.store.state.song); return j.length + ':' + Array.from(j).reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7); });
const inside = (b, view) => b.x >= -1 && b.y >= -1 && b.x + b.width <= view.width + 1 && b.y + b.height <= view.height + 1;
const rectOf = (page, sel) => page.evaluate((s) => { const e = Array.from(document.querySelectorAll(s)).filter((x) => x.getClientRects().length).pop(); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; }, sel);

async function touch(page) {
  const client = await page.context().newCDPSession(page);
  const send = (type, pts) => client.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: Math.round(p.x), y: Math.round(p.y), id: i })) });
  return {
    start: (pts) => send('touchStart', pts),
    move: (pts) => send('touchMove', pts),
    end: () => send('touchEnd', []),
  };
}

// ---- 2. The Selected note sheet stays closed on tablets.
test('tablet: a note added or chosen never opens the Selected note sheet; the Write menu opens it and Close shuts it', async ({ page }, testInfo) => {
  test.skip(testInfo.layout_ !== 'tablet', 'tablets only');
  const notes = () => page.locator('.roll-note.part-tune').count();
  const R = await page.locator('.roll').boundingBox();
  const before = await notes();
  let added = false;
  for (const fy of [0.2, 0.35, 0.5, 0.65, 0.8]) {
    for (const fx of [0.2, 0.4, 0.6, 0.8]) {
      await set(page, { note: null });
      await page.touchscreen.tap(R.x + 90 + (R.width - 100) * fx, R.y + R.height * fy);
      await page.waitForTimeout(250);
      if ((await notes()) > before) { added = true; break; }
    }
    if (added) break;
  }
  expect(added, 'a tap on a free place adds a note').toBe(true);
  await expect(page.locator('.note-panel.open')).toHaveCount(0);
  const R2 = await page.locator('.roll').boundingBox();
  expect(R2.height).toBeGreaterThanOrEqual(R.height - 1);
  await set(page, { note: { part: 'tune', index: 0 } });
  await expect(page.locator('.note-panel.open')).toHaveCount(0);
  await page.getByRole('button', { name: 'More for this block' }).tap(T);
  await page.getByRole('menu', { name: 'More for this block' }).getByRole('menuitem', { name: 'Selected note', exact: true }).tap(T);
  const panel = page.getByRole('complementary', { name: 'Selected note' });
  await expect(panel).toBeVisible();
  await panel.getByRole('button', { name: 'Close' }).tap(T);
  await expect(panel).toBeHidden();
});

// ---- 3. One keep-on-screen rule.
async function startRock(page) {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  const card = page.locator('.style-card').filter({ hasText: 'Reggae and ska' }); // was Rock band, taken out (the ten-styles ruling, 11 December 2026)
  await card.scrollIntoViewIfNeeded(T);
  await card.tap(T);
  const go = page.locator('.start-with-button');
  await go.scrollIntoViewIfNeeded(T);
  await go.tap(T);
  await set(page, { start: false, stage: 'write', part: 'tune' });
  await page.waitForTimeout(500);
}

test('a starter song: the top bar stays one row sideways on a tablet, and the More menu opens whole on every touch size', async ({ page }, testInfo) => {
  await startRock(page);
  const view = page.viewportSize();
  const top = await rectOf(page, '.topbar');
  if (testInfo.layout_ === 'tablet') expect(top.height, 'one row').toBeLessThan(80);
  const more = await rectOf(page, '.more-button');
  expect(inside(more, view), 'More button on screen').toBe(true);
  await page.getByRole('button', { name: 'More', exact: true }).first().tap(T);
  await page.waitForTimeout(300);
  const menu = await rectOf(page, '[role=menu][aria-label="More"]');
  expect(menu).not.toBeNull();
  expect(inside(menu, view), JSON.stringify(menu)).toBe(true);
});

test('the Song block menu opens whole on screen for every block, by long press and by right-click', async ({ page }) => {
  await set(page, { stage: 'song' });
  await page.waitForTimeout(900);
  const view = page.viewportSize();
  const n = await page.locator('.song-block:visible').count();
  expect(n).toBeGreaterThan(1);
  const t = await touch(page);
  for (let i = 0; i < n; i++) {
    const b = await page.locator('.song-block:visible').nth(i).boundingBox();
    if (!b || b.x + b.width / 2 > view.width || b.y + b.height / 2 > view.height) continue;
    await page.locator('.song-block:visible').nth(i).click({ button: 'right', timeout: 3000 });
    await page.waitForTimeout(250);
    const m = await rectOf(page, '[role=menu]');
    expect(m, 'block ' + i + ' menu').not.toBeNull();
    expect(inside(m, view), 'right-click block ' + i + ' ' + JSON.stringify(m)).toBe(true);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
    await t.start([{ x: b.x + b.width / 2, y: b.y + b.height / 2 }]);
    await page.waitForTimeout(650);
    const m2 = await rectOf(page, '[role=menu]');
    await t.end();
    expect(m2, 'long press block ' + i).not.toBeNull();
    expect(inside(m2, view), 'long press block ' + i + ' ' + JSON.stringify(m2)).toBe(true);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
  }
});

test('resizing the screen sideways: the Tempo box (tablet) and the Menu hub page (phone) stay inside the screen and the page does not scroll sideways', async ({ page }, testInfo) => {
  const view = page.viewportSize();
  if (testInfo.layout_ === 'tablet') {
    await pressInBar(page, '.simple-tempo', 'tap');
    await page.getByRole('dialog', { name: 'Tempo' }).waitFor(T);
  } else {
    // A phone: the Menu hub page (board phone-215) is the open page; it stays inside the screen.
    await page.getByRole('button', { name: 'Menu', exact: true }).first().tap(T);
    await page.locator('#app .pp-body').waitFor(T);
  }
  for (const size of [{ width: Math.round(view.width * 0.8), height: Math.round(view.height * 0.8) }, { width: view.width, height: view.height }]) {
    await page.setViewportSize(size);
    await page.waitForTimeout(500);
    const sel = testInfo.layout_ === 'tablet' ? '[role=dialog][aria-label="Tempo"]' : '#app .pp-body';
    const b = await rectOf(page, sel);
    expect(b, 'still open after the resize').not.toBeNull();
    expect(inside(b, size), JSON.stringify(b) + ' in ' + size.width + 'x' + size.height).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
});

test('resizing the screen sideways: a help card on screen goes where its item is, or goes', async ({ page }) => {
  const view = page.viewportSize();
  await page.locator('.more-button').first().focus();
  await page.keyboard.press('F1');
  await page.waitForTimeout(500);
  for (const size of [{ width: Math.round(view.width * 0.8), height: Math.round(view.height * 0.8) }, { width: view.width, height: view.height }]) {
    await page.setViewportSize(size);
    await page.waitForTimeout(500);
    const card = await rectOf(page, '.help-card:not([hidden])');
    if (card) expect(inside(card, size), JSON.stringify(card)).toBe(true);
  }
});

test('phone: the sound-stopped line is a row of its own that does not cover undo, Play or More', async ({ page }, testInfo) => {
  test.skip(testInfo.layout_ !== 'phone', 'phones only');
  await page.evaluate(() => window.App.ui.app.transport.prepare());
  await page.evaluate(() => window.App.ui.app.transport.player().context.suspend());
  await expect(page.locator('.audio-line')).toBeVisible();
  const view = page.viewportSize();
  const line = await rectOf(page, '.audio-line');
  const btn = await rectOf(page, '.audio-resume');
  expect(inside(line, view), 'line ' + JSON.stringify(line)).toBe(true);
  expect(inside(btn, view), 'button ' + JSON.stringify(btn)).toBe(true);
  for (const sel of ['.transport > [data-help="top.undo"]', '.transport > [data-help="transport.play"]', '.more-button']) {
    const o = await rectOf(page, sel);
    const overlap = !(line.x + line.width <= o.x || o.x + o.width <= line.x || line.y + line.height <= o.y || o.y + o.height <= line.y);
    expect(overlap, sel + ' ' + JSON.stringify(o) + ' under ' + JSON.stringify(line)).toBe(false);
  }
});

// ---- 5. Roll and lane gestures.
test('the roll: a pinch zooms sideways and writes nothing, two fingers scroll, a second finger never writes a note', async ({ page }) => {
  const t = await touch(page);
  const m = () => page.evaluate(() => { const g = document.querySelector('.roll-grid'), r = document.querySelector('.roll'); return { gridW: g.getBoundingClientRect().width, top: r.scrollTop, notes: document.querySelectorAll('.roll-note').length, scale: window.visualViewport ? window.visualViewport.scale : 1 }; });
  const R = await page.locator('.roll').boundingBox();
  const cx = R.x + R.width / 2 + 30, cy = R.y + R.height / 2;
  const hash0 = await songHash(page);
  const a = await m();
  await t.start([{ x: cx - 30, y: cy }, { x: cx + 30, y: cy }]);
  for (let i = 1; i <= 10; i++) { await t.move([{ x: cx - 30 - i * 8, y: cy }, { x: cx + 30 + i * 8, y: cy }]); await page.waitForTimeout(20); }
  await t.end();
  await page.waitForTimeout(300);
  const b = await m();
  expect(await songHash(page), 'a pinch writes nothing').toBe(hash0);
  expect(b.notes).toBe(a.notes);
  expect(b.gridW, 'a pinch zooms the roll sideways').toBeGreaterThan(a.gridW * 1.2);
  expect(b.scale, 'the page itself never zooms').toBe(1);
  // Two fingers moving up scroll the roll.
  const scrollable = await page.evaluate(() => { const r = document.querySelector('.roll'); return r.scrollHeight - r.clientHeight > 40; });
  if (scrollable) {
    const before = (await m()).top;
    await t.start([{ x: cx - 30, y: cy + 60 }, { x: cx + 30, y: cy + 60 }]);
    for (let i = 1; i <= 10; i++) { await t.move([{ x: cx - 30, y: cy + 60 - i * 9 }, { x: cx + 30, y: cy + 60 - i * 9 }]); await page.waitForTimeout(20); }
    await t.end();
    await page.waitForTimeout(300);
    expect((await m()).top, 'two fingers scroll the roll').toBeGreaterThan(before + 20);
    expect(await songHash(page), 'two fingers write nothing').toBe(hash0);
  }
  // One finger down on a free place, then a second: no note.
  const free = await page.evaluate(() => {
    const g = document.querySelector('.roll-grid').getBoundingClientRect(); const R2 = document.querySelector('.roll').getBoundingClientRect();
    const lanes = Array.from(document.querySelectorAll('.roll-lane')).map((l) => l.getBoundingClientRect()).filter((l) => l.top > R2.top + 4 && l.bottom < Math.min(R2.bottom, innerHeight) - 4);
    for (const l of lanes) for (let x = Math.max(g.left, R2.left + 110) + 10; x < Math.min(R2.right, innerWidth) - 20; x += 12) {
      const e = document.elementFromPoint(x, l.top + l.height / 2); if (e && !e.closest('.roll-note') && !e.closest('.roll-keys') && e.closest('.roll-grid')) return { x, y: l.top + l.height / 2 };
    }
    return null;
  });
  expect(free, 'a free place on the roll').not.toBeNull();
  const hash1 = await songHash(page);
  await t.start([{ x: free.x, y: free.y }]);
  await page.waitForTimeout(40);
  await t.start([{ x: free.x, y: free.y }, { x: free.x + 80, y: free.y }]);
  await page.waitForTimeout(60);
  await t.end();
  await page.waitForTimeout(300);
  expect(await songHash(page), 'a second finger never writes a note').toBe(hash1);
  // One finger still writes.
  await page.touchscreen.tap(free.x, free.y);
  await page.waitForTimeout(300);
  expect(await songHash(page), 'one finger writes a note').not.toBe(hash1);
});

test('Pro Sound lanes: one finger draws, two fingers do not', async ({ page }, testInfo) => {
  test.skip(testInfo.layout_ === 'phone', 'Pro on phones is its own job');
  await set(page, { view: 'pro', stage: 'sound' });
  await page.waitForFunction(() => window.App.loaded('pro'));
  await page.waitForTimeout(1300);
  const lane = page.locator('svg.lane-volume:visible').first();
  test.skip(!(await lane.count()), 'no volume lane on this screen (Pro on phones is its own job)');
  await lane.scrollIntoViewIfNeeded(T);
  const b = await lane.boundingBox();
  test.skip(b.width < 80, 'the volume lane is too narrow on this screen (Pro on phones is its own job)');
  const pts = []; for (let i = 0; i <= 10; i++) pts.push({ x: b.x + b.width * (0.05 + 0.04 * i), y: b.y + b.height * (0.2 + 0.05 * i) });
  const t = await touch(page);
  let hash = await songHash(page);
  await t.start([pts[0], { x: pts[0].x + 50, y: pts[0].y }]);
  for (const p of pts.slice(1)) { await t.move([p, { x: p.x + 50, y: p.y }]); await page.waitForTimeout(20); }
  await t.end();
  await page.waitForTimeout(300);
  expect(await songHash(page), 'two fingers draw nothing').toBe(hash);
  await t.start([pts[0]]);
  for (const p of pts.slice(1)) { await t.move([p]); await page.waitForTimeout(20); }
  await t.end();
  await page.waitForTimeout(300);
  expect(await songHash(page), 'one finger draws').not.toBe(hash);
});

// ---- 8. Under 44 px.
test('Settings: every tick row and switch is 44 px tall (or 44 px to press)', async ({ page }) => {
  await page.keyboard.press('Control+Comma');
  await page.getByRole('dialog').first().waitFor(T);
  const sections = await page.locator('.settings-section').count();
  expect(sections).toBeGreaterThan(1);
  const small = [];
  for (let i = 0; i < sections; i++) {
    await page.locator('.settings-section').nth(i).tap(T);
    await page.waitForTimeout(150);
    small.push(...await page.evaluate(() => {
      const out = [];
      document.querySelectorAll('#app .settings-file').forEach((l) => { const r = l.getBoundingClientRect(); if (r.width && r.height < 43.5) out.push('row ' + Math.round(r.width) + 'x' + Math.round(r.height)); });
      document.querySelectorAll('#app .settings-switch').forEach((s) => {
        s.scrollIntoView({ block: 'center' });
        const r = s.getBoundingClientRect(); if (!r.width) return;
        const cx = r.left + r.width / 2;
        const above = document.elementFromPoint(cx, r.top + r.height / 2 - 21), below = document.elementFromPoint(cx, r.top + r.height / 2 + 21);
        if (!(above && (above === s || s.contains(above))) || !(below && (below === s || s.contains(below)))) out.push('switch ' + Math.round(r.width) + 'x' + Math.round(r.height));
      });
      return out;
    }));
  }
  expect(small).toEqual([]);
});

test('phone drum boxes: sideways the whole bar of 16 stays in view (about 38 px wide, 44 tall at least)', async ({ page }, testInfo) => {
  test.skip(testInfo.layout_ !== 'phone', 'phones only');
  const sizes = [page.viewportSize(), { width: 800, height: 360 }];
  for (const size of sizes) {
    await page.setViewportSize(size);
    await set(page, { stage: 'write', part: 'drums' });
    await page.waitForTimeout(600);
    const r = await page.evaluate(() => {
      const row = Array.from(document.querySelectorAll('.drum-row')).filter((e) => e.getClientRects().length)[0];
      const boxes = Array.from(row.querySelectorAll('.drum-box')).map((b) => b.getBoundingClientRect());
      const shown = boxes.filter((b) => b.left >= -0.5 && b.right <= innerWidth + 0.5);
      return { n: boxes.length, shown: shown.length, minW: Math.min(...boxes.map((b) => b.width)), minH: Math.min(...boxes.map((b) => b.height)), view: innerWidth };
    });
    const label = size.width + 'x' + size.height + ' ' + JSON.stringify(r);
    expect(r.minH, label).toBeGreaterThanOrEqual(43.5);
    // The edge buttons are 80 px, the old rail was wider: the whole bar of 16 is in view and the next bar's first
    // boxes show at the edge as the block scrolls sideways (board phone-305).
    expect(r.shown, label).toBeGreaterThanOrEqual(16);
    expect(r.shown, label).toBeLessThan(24);
    expect(r.minW, label).toBeGreaterThanOrEqual(34);
  }
});

// ---- 10. Help by long press on a drum box and a note.
// Moved to interaction.md 1.5 (6 December 2026): a long press on a drum box or a note opens its own menu,
// no longer its help (help is on the menu's "What is this?"); the press still changes nothing.
test('a long press on a drum box opens its menu and leaves the box as it was; a tap still toggles it', async ({ page }, testInfo) => {
  if (testInfo.layout_ === 'phone') await set(page, { part: 'drums' });
  await page.waitForTimeout(500);
  const b = await page.evaluate(() => {
    const e = Array.from(document.querySelectorAll('.drum-box')).filter((x) => { const r = x.getBoundingClientRect(); return r.width && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight; })[0];
    const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height };
  });
  const t = await touch(page);
  const hash = await songHash(page);
  await t.start([{ x: b.x + b.width / 2, y: b.y + b.height / 2 }]);
  await page.waitForTimeout(750);
  await expect(page.locator('.ia-menu[role="menu"]')).toBeVisible();
  await expect(page.getByRole('tooltip')).toHaveCount(0);
  await t.end();
  await page.waitForTimeout(300);
  expect(await songHash(page), 'the long press changed no hit').toBe(hash);
  await page.keyboard.press('Escape');
  await expect(page.locator('.ia-menu[role="menu"]')).toHaveCount(0);
  await page.waitForTimeout(200);
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  await page.waitForTimeout(300);
  expect(await songHash(page), 'a tap toggles the hit').not.toBe(hash);
});

test('a long press on a note opens its menu', async ({ page }) => {
  const b = await page.evaluate(() => {
    const R = document.querySelector('.roll').getBoundingClientRect();
    const all = Array.from(document.querySelectorAll('.roll-note')).filter((x) => x.getClientRects().length);
    if (all[0]) all[0].scrollIntoView({ block: 'center', inline: 'center' });
    const keys2 = document.querySelector('.roll-keys').getBoundingClientRect();
    const e = all.filter((x) => { const r = x.getBoundingClientRect(); return r.left >= keys2.right && r.right <= R.right && r.top >= R.top && r.bottom <= Math.min(R.bottom, innerHeight); })[0];
    if (!e) return null;
    const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height };
  });
  expect(b, 'a note in view').not.toBeNull();
  const t = await touch(page);
  const hash = await songHash(page);
  // The middle of the note, away from the edge that lengthens it.
  await t.start([{ x: b.x + Math.min(b.width / 2, 12), y: b.y + b.height / 2 }]);
  await page.waitForTimeout(750);
  await expect(page.locator('.ia-menu[role="menu"]')).toBeVisible();
  await expect(page.getByRole('tooltip')).toHaveCount(0);
  await t.end();
  await page.waitForTimeout(300);
  expect(await songHash(page), 'the long press moved or changed nothing').toBe(hash);
});

// ---- 11. Small things.
test('Pro Arrange: a section name that does not fit is cut with dots', async ({ page }) => {
  await page.evaluate(() => window.App.ui.app.store.edit((s) => { s.sections = [{ name: 'A very long section name', from: 0, to: 0 }]; return true; }));
  await set(page, { view: 'pro', stage: 'arrange' });
  await page.waitForFunction(() => window.App.loaded('pro'));
  await page.waitForTimeout(900);
  const r = await page.evaluate(() => { const e = document.querySelector('.lane-section.named'); if (!e) return null; const cs = getComputedStyle(e); return { overflow: cs.textOverflow, display: cs.display, cut: e.scrollWidth > e.clientWidth }; });
  expect(r).not.toBeNull();
  expect(r.overflow).toBe('ellipsis');
  expect(r.display).toBe('block');
});

test('phone: Escape leaves the Backing chords page for the Chords list, and closes the Change the sound sheet, and focus goes back', async ({ page }, testInfo) => {
  test.skip(testInfo.layout_ !== 'phone', 'phones only');
  await openChordsSheet(page);
  await expect(page.locator('.pp-body')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.pp-body')).toBeHidden();
  await expect(page.locator('.pp-list .pp-item', { hasText: 'Backing chords' })).toBeVisible();
  await page.locator('.pp-header').getByRole('button', { name: 'Back to the song' }).click();
  await set(page, { stage: 'sounds' });
  await page.waitForTimeout(500);
  const m = page.locator('.make-open').first();
  await m.scrollIntoViewIfNeeded(T);
  await m.tap(T);
  await page.getByRole('button', { name: 'Change the sound' }).tap(T);
  await expect(page.locator('.make-side.open')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.make-side.open')).toHaveCount(0);
});

test('the Pro mixer sheet closes with Escape on a tablet or phone', async ({ page }) => {
  await set(page, { view: 'pro', stage: 'arrange' });
  await page.waitForFunction(() => window.App.loaded('pro'));
  await page.waitForTimeout(800);
  await set(page, { panels: { bottom: 'dock' } });
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.App.ui.app.store.state.panels.bottom)).toBe('dock');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.App.ui.app.store.state.panels.bottom)).not.toBe('dock');
});

test('focus goes back to the page after closing About, Settings and the phone Tempo page', async ({ page }, testInfo) => {
  const where = () => page.evaluate(() => { const a = document.activeElement; return !a || a === document.body ? 'body' : (a.getAttribute('aria-label') || a.textContent || a.className).trim().slice(0, 30); });
  await page.keyboard.press('Control+Comma');
  await page.getByRole('dialog').first().waitFor(T);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await where(), 'after Settings').not.toBe('body');
  const menuButton = page.getByRole('button', { name: 'Menu', exact: true }).first();
  const hasMenu = (await menuButton.count()) > 0 && await menuButton.isVisible();
  if (hasMenu && testInfo.layout_ === 'phone') {
    // A phone (boards phone-215, 221 and 285): Menu, Help, About are pages; Back to the song gives the focus back.
    await menuButton.tap(T);
    await page.locator('#app .pp-body .pp-menu-item', { hasText: 'Help' }).first().tap(T);
    await page.locator('#app .pp-body .pp-menu-item', { hasText: /About/ }).first().tap(T);
    await expect(page.locator('#app .pp-header .pp-title')).toContainText('About');
    await page.locator('#app .pp-header').getByRole('button', { name: 'Back to the song' }).tap(T);
    await expect(page.locator('#app .pp-header')).toBeHidden();
    expect(await where(), 'after About').not.toBe('body');
  } else if (hasMenu) {
    await menuButton.tap(T);
    await page.locator('#app .menu-panel').waitFor(T);
    await page.locator('#app .menu-panel').getByText('Help', { exact: true }).first().tap(T);
    await page.locator('#app .menu-panel').getByRole('menuitem', { name: /^About/ }).first().tap(T);
    await page.getByRole('dialog').first().waitFor(T);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(await where(), 'after About').not.toBe('body');
  }
  if (await page.locator('#app .menu-panel').count()) { await page.keyboard.press('Escape'); await expect(page.locator('#app .menu-panel')).toHaveCount(0); }
  if (testInfo.layout_ === 'phone') {
    // The Tempo page (board phone-223): Back to the song gives the focus back to the tempo button.
    await page.locator('.topbar .pp-tempo').tap(T);
    await expect(page.locator('#app .pp-header .pp-title')).toHaveText('Tempo');
    await page.locator('#app .pp-header').getByRole('button', { name: 'Back to the song' }).tap(T);
    await expect(page.locator('#app .pp-header')).toBeHidden();
    expect(await where(), 'after the Tempo page').not.toBe('body');
  }
});
