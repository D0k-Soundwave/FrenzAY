// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-021. The turn screen (boards phone-41, tablet-47, desktop-65, picture A; help text BN): a phone or a
// tablet held upright, or a desktop window taller than it is wide, shows one screen with the name, the picture and
// one line, no controls; turning back (or widening the window) brings the app back as it was: the same song, the
// same place and choice, the sheet that was open still open, and nothing built again. Runs at every project's
// sideways size, and takes its upright size from it. Review pictures go to the review folder (docs/11).
// REQ: UIX-001. Phones are not supported (D0k, 29 December 2026): a touch-only screen whose short side is under 480
// CSS px sees only the name and "{app} needs a tablet or a computer", held either way; computers never do.
'use strict';
const path = require('node:path');
const { test, expect } = require('../helpers/clean-page.js');
const { reviewDir } = require('../helpers/review-dir.js');

// The phone project's screen is a phone's: it runs the phone's own test only.
const onPhone = (testInfo) => /phone/.test(testInfo.project.name);

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
  await page.reload();
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.ui.app.store.set({ start: false, view: 'simple', stage: 'write', part: 'tune', position: 0, row: 3 }));
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const app = (page) => page.getByRole('application');
const turn = (page) => page.locator('#app .turn-screen');
const state = (page) => page.evaluate(() => {
  const s = window.App.ui.app.store.state;
  const j = JSON.stringify(s.song);
  return { song: j.length + ':' + Array.from(j).reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7), part: s.part, stage: s.stage, view: s.view, position: s.position, row: s.row, layout: document.getElementById('app').dataset.layout };
});

test('upright it shows the turn screen with the words for the device; turning back keeps the song, the place, the choice and the open sheet', async ({ page }, testInfo) => {
  test.skip(onPhone(testInfo), 'a phone sees only the needs-a-tablet screen (the test below)');
  const side = page.viewportSize();
  const kind = await page.evaluate(() => {
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    return coarse ? (document.getElementById('app').dataset.layout === 'phone' ? 'phone' : 'tablet') : 'window';
  });
  const words = { phone: 'Turn your phone sideways to carry on.', tablet: 'Turn your tablet sideways to carry on.', window: 'Make the window wider to carry on.' }[kind];
  const upright = kind === 'window' ? { width: 700, height: 1000 } : { width: side.height, height: side.width };

  // Something to keep: a note in the song, a place, and a sheet open (the Menu sheet, which every layout has).
  await page.evaluate(() => {
    const st = window.App.ui.app.store;
    st.set({ part: 'bass', position: 0, row: 5 });
    document.querySelector('.topbar').__kept = 'same element';
  });
  // On a phone the open sheet is the Menu hub page (board phone-215), under its header.
  const sheet = kind === 'phone' ? '#app .pp-header' : '#app .menu-panel';
  await page.getByRole('button', { name: 'Menu', exact: true }).first().click();
  await expect(page.locator(sheet)).toBeVisible();
  const before = await state(page);

  // Sideways there is no turn screen.
  await expect(turn(page)).toBeHidden();
  await expect(app(page)).toHaveAttribute('data-upright', 'false');

  await page.setViewportSize(upright);
  await expect(app(page)).toHaveAttribute('data-upright', 'true');
  await expect(turn(page)).toBeVisible();
  await expect(turn(page)).toHaveAttribute('data-turn', kind);
  await expect(turn(page).locator('.turn-line')).toHaveText(words);
  await expect(turn(page).locator('.turn-name')).not.toBeEmpty();
  const box = await turn(page).boundingBox();
  expect(Math.round(box.width)).toBe(upright.width);
  expect(Math.round(box.height)).toBe(upright.height);
  // No controls on it, and nothing of the app shows or can be reached.
  expect(await turn(page).locator('button, a, input, [tabindex]').count()).toBe(0);
  await expect(page.locator('#app .topbar')).toBeHidden();
  await expect(page.locator(sheet)).toBeHidden();
  const dir = path.join(reviewDir(), 'turn');
  require('node:fs').mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: path.join(dir, { phone: 'phone-41-turn', tablet: 'tablet-47-turn', window: 'desktop-65-window-turn' }[kind] + '-' + testInfo.project.name + '.png') });

  // Turned back: the app as it was.
  await page.setViewportSize(side);
  await expect(app(page)).toHaveAttribute('data-upright', 'false');
  await expect(turn(page)).toBeHidden();
  // A phone's open page has its header where the top bar is (board phone-215).
  if (kind !== 'phone') await expect(page.locator('#app .topbar')).toBeVisible();
  await expect(page.locator(sheet)).toBeVisible();
  expect(await state(page)).toEqual(before);
  expect(await page.evaluate(() => document.querySelector('.topbar').__kept)).toBe('same element');
});

// The boards' sizes (docs/design/canvas PhoneTurnA, TabletTurnA, WindowTurnA): logo, name, the gap in the brand,
// the gap between the three, the picture, the line's size and widest.
const BOARD = {
  phone: { logo: 36, name: 26, brandGap: 10, gap: 36, picture: [300, 200], line: 17, lineMax: 342, dots: 2 },
  tablet: { logo: 48, name: 34, brandGap: 12, gap: 48, picture: [420, 280], line: 22, lineMax: 560, dots: 2 },
  window: { logo: 44, name: 30, brandGap: 12, gap: 44, picture: [390, 260], line: 20, lineMax: 560, dots: 6 },
};

test('the turn screen is laid out as its board: sizes, spacing, one line, the devices drawn whole and a clean arrowhead', async ({ page }, testInfo) => {
  test.skip(onPhone(testInfo), 'a phone sees only the needs-a-tablet screen (the test below)');
  const side = page.viewportSize();
  const coarse = await page.evaluate(() => window.matchMedia('(pointer: coarse)').matches);
  const upright = coarse ? { width: side.height, height: side.width } : { width: 700, height: 1000 };
  await page.setViewportSize(upright);
  await expect(turn(page)).toBeVisible();
  const kind = await turn(page).getAttribute('data-turn');
  const b = BOARD[kind];
  const m = await turn(page).evaluate((el) => {
    const r = (e) => { const x = e.getBoundingClientRect(); return { left: x.left, top: x.top, right: x.right, bottom: x.bottom, width: x.width, height: x.height }; };
    const logo = el.querySelector('.turn-brand .logo');
    const name = el.querySelector('.turn-name');
    const pic = el.querySelector('.turn-picture svg');
    const line = el.querySelector('.turn-line');
    const css = (e, p) => parseFloat(getComputedStyle(e)[p]);
    // A point of a path on the screen.
    const at = (path, len) => {
      const p = path.getPointAtLength(len);
      const c = path.getScreenCTM();
      return { x: c.a * p.x + c.c * p.y + c.e, y: c.b * p.x + c.d * p.y + c.f };
    };
    const arrow = pic.querySelector('.turn-arrow');
    const head = pic.querySelector('.turn-arrow-head');
    const total = arrow.getTotalLength();
    // The head is two strokes from its tip: M tip l .. M tip l .. ; the wing ends are the points after each stroke.
    const segs = head.getAttribute('d').trim().split(/(?=M)/);
    const headLen = head.getTotalLength();
    return {
      screen: r(el), brand: r(el.querySelector('.turn-brand')), logo: r(logo), name: r(name), pic: r(pic), line: r(line),
      brandGap: r(name).left - r(logo).right,
      nameFont: css(name, 'fontSize'), lineFont: css(line, 'fontSize'), lineHeight: css(line, 'lineHeight'), lineMax: css(line, 'maxWidth'),
      dots: pic.querySelectorAll('circle').length,
      fromDots: pic.querySelectorAll('.turn-from-dot').length, toDots: pic.querySelectorAll('.turn-to-dot').length,
      from: r(pic.querySelector('.turn-from')), fromScreen: r(pic.querySelector('.turn-from-screen')),
      to: r(pic.querySelector('.turn-to')), toScreen: r(pic.querySelector('.turn-to-screen')),
      arrowEnd: at(arrow, total), arrowBefore: at(arrow, total - 2), arrowStart: at(arrow, 0),
      headSegs: segs.length, headTip: at(head, 0), headWings: [at(head, headLen / 2 - 0.01), at(head, headLen)],
      headMid: at(head, headLen / 2 + 0.01),
    };
  });
  const near = (a, e, tol, what) => expect(Math.abs(a - e), what + ': ' + a + ' against ' + e).toBeLessThanOrEqual(tol);
  near(m.logo.width, b.logo, 0.5, 'logo width');
  near(m.logo.height, b.logo, 0.5, 'logo height');
  near(m.nameFont, b.name, 0.1, 'name size');
  near(m.brandGap, b.brandGap, 1, 'gap between logo and name');
  near(m.pic.width, b.picture[0], 0.5, 'picture width');
  near(m.pic.height, b.picture[1], 0.5, 'picture height');
  near(m.lineFont, b.line, 0.1, 'line size');
  near(m.lineMax, b.lineMax, 0.5, 'line widest');
  near(m.pic.top - m.brand.bottom, b.gap, 1, 'gap from the name to the picture');
  near(m.line.top - m.pic.bottom, b.gap, 1, 'gap from the picture to the line');
  // The three sit in the middle of the screen, top to bottom.
  near(m.brand.top - m.screen.top, m.screen.bottom - m.line.bottom, 2, 'centred');
  // The line is one line where the board is drawn (390 wide phone and wider).
  expect(m.line.height, 'one line').toBeLessThanOrEqual(m.lineHeight + 1);
  if (kind === 'window' && upright.width === 700 && upright.height === 1000) {
    // The board's places on a 700 x 1000 window: logo centre 312, picture centre about 507, sentence about 695.
    near((m.logo.top + m.logo.bottom) / 2, 312, 3, 'logo centre');
    near((m.pic.top + m.pic.bottom) / 2, 507, 3, 'picture centre');
    near((m.line.top + m.line.bottom) / 2, 695, 3, 'sentence centre');
  }
  // The devices drawn whole: the phone and the tablet each with its dot (home dot upright, camera dot sideways),
  // each window with its three title-bar dots; every screen or panel inset inside its body.
  expect(m.dots).toBe(b.dots);
  expect(m.fromDots).toBe(b.dots / 2);
  expect(m.toDots).toBe(b.dots / 2);
  for (const [body, inner, what] of [[m.from, m.fromScreen, 'upright'], [m.to, m.toScreen, 'turned']]) {
    for (const [i, o] of [[inner.left - body.left, 'left'], [body.right - inner.right, 'right'], [inner.top - body.top, 'top'], [body.bottom - inner.bottom, 'bottom']]) {
      expect(i, what + ' panel inset ' + o).toBeGreaterThanOrEqual(3);
    }
  }
  // The arrow runs from the upright device to the turned one and ends in a clean head: two strokes from one tip,
  // the tip at the arrow's end, both wings back along the arrow, one each side of it.
  expect(m.arrowStart.x).toBeGreaterThan(m.from.right);
  expect(m.arrowEnd.x).toBeLessThan(m.to.left);
  expect(m.headSegs).toBe(2);
  near(Math.hypot(m.headTip.x - m.arrowEnd.x, m.headTip.y - m.arrowEnd.y), 0, 1, 'head tip on the arrow end');
  near(Math.hypot(m.headMid.x - m.headTip.x, m.headMid.y - m.headTip.y), 0, 1, 'both strokes start at the tip');
  const dir = { x: m.arrowEnd.x - m.arrowBefore.x, y: m.arrowEnd.y - m.arrowBefore.y };
  const sides = m.headWings.map((w) => {
    const v = { x: w.x - m.headTip.x, y: w.y - m.headTip.y };
    expect(v.x * dir.x + v.y * dir.y, 'wing points back').toBeLessThan(0);
    return Math.sign(dir.x * v.y - dir.y * v.x);
  });
  expect(sides[0] * sides[1], 'one wing each side').toBe(-1);
  await page.setViewportSize(side);
  await expect(turn(page)).toBeHidden();
});

test('the turn screen holds only the name, the picture and the line', async ({ page }, testInfo) => {
  test.skip(onPhone(testInfo), 'a phone sees only the needs-a-tablet screen (the test below)');
  const side = page.viewportSize();
  await page.evaluate(() => window.App.ui.app.store.set({ position: 0, row: 0 }));
  const upright = (await page.evaluate(() => window.matchMedia('(pointer: coarse)').matches)) ? { width: side.height, height: side.width } : { width: 700, height: 1000 };
  await page.setViewportSize(upright);
  await expect(turn(page)).toBeVisible();
  // Only the name, the picture and the line.
  expect(await turn(page).evaluate((el) => Array.from(el.children).map((c) => c.className))).toEqual(['turn-brand', 'turn-picture', 'turn-line']);
  await page.setViewportSize(side);
  await expect(turn(page)).toBeHidden();
});

// A phone on its side and upright, by the size of its whole screen (a Pixel 7: 412 x 915 [P: Playwright's device
// list]), not of the page. Engines that emulate a phone's screen only (Chromium).
test.describe('a phone', () => {
  test.use({ viewport: { width: 844, height: 390 }, screen: { width: 915, height: 412 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  test('sees only the name and the needs-a-tablet words, held either way; nothing of the app shows', async ({ page }, testInfo) => {
    test.skip(!/chrom|phone|tablet|edge|brave/.test(testInfo.project.name) || /firefox/.test(testInfo.project.name), 'only Chromium emulates a phone screen');
    const name = await page.evaluate(() => window.App.identity.name);
    for (const size of [{ width: 844, height: 390 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(size);
      await expect(turn(page)).toBeVisible();
      await expect(turn(page)).toHaveAttribute('data-turn', 'device');
      await expect(turn(page).locator('.turn-line')).toHaveText(name + ' needs a tablet or a computer.');
      await expect(turn(page).locator('.turn-name')).toHaveText(name);
      await expect(turn(page).locator('.turn-picture')).toBeHidden();
      expect(await turn(page).locator('button, a, input, [tabindex]').count()).toBe(0);
      await expect(app(page)).toHaveAttribute('data-shut', 'true');
      await expect(page.locator('#app .topbar')).toBeHidden();
      // Nothing is laid out as a phone, and the phone's pages are never fetched.
      expect(await page.evaluate(() => document.getElementById('app').dataset.layout)).not.toBe('phone');
      expect(await page.evaluate(() => !!document.querySelector('link[href*="phone.css"], script[src*="phone-pages"]'))).toBe(false);
    }
  });
});
