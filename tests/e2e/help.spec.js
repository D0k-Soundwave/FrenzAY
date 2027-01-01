// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-016, UIX-018, UIX-019. Spec: docs/17-hover-help.md.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { startInPro } = require('../helpers/start-in-pro.js');

// These are Pro view's screens; Simple is the default for a new user.
startInPro(test);

async function startApp(page) {
  await page.goto('index.html');
  const start = page.getByRole('button', { name: /tap to start sound|start/i });
  if (await start.isVisible().catch(() => false)) await start.click();
}

// The hover wait, set as Settings sets it (D0k, 20 December 2026): the tests of what a card says wait 1 s,
// the tests of the wait itself use the 3 s default.
async function waitSeconds(page, n) {
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate((v) => window.App.ui.app.store.set({ hoverWait: v }), n);
}

const INTERACTIVE = 'button, a[href], input, select, textarea, [role=button], [role=tab], [role=radio], [role=slider], [role=menuitem], [role=switch], [role=checkbox], [role=option]';

test('every visible control has hover help', async ({ page }) => {
  await startApp(page);
  const missing = await page.evaluate((sel) => {
    const out = [];
    for (const el of document.querySelectorAll(sel)) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (!el.closest('[data-help]')) out.push((el.getAttribute('aria-label') || el.textContent || el.tagName).trim().slice(0, 40));
    }
    return out;
  }, INTERACTIVE);
  expect(missing).toEqual([]);
});

// One hover system for the whole app (D0k, 20 December 2026): no control shows the browser's own tip;
// its words are on the shared card, after the same wait as every card.
const TITLED = () => Array.from(document.querySelectorAll('[title]')).filter((el) => {
  if (el.closest('head')) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
}).map((el) => el.tagName.toLowerCase() + '.' + String(el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className).split(' ')[0] + ': ' + el.getAttribute('title').slice(0, 50));

test('no visible control carries a title attribute, in Simple, in every Pro display mode, and on the start page', async ({ page }) => {
  await startApp(page);
  await page.evaluate(() => window.App.ui.app.ready);
  const seen = {};
  seen.first = await page.evaluate(TITLED);
  for (const mode of ['tracker', 'roll', 'notation', 'tab', 'split']) {
    await page.evaluate((m) => window.App.ui.app.store.set({ start: false, view: 'pro', displayMode: m }), mode);
    await page.waitForTimeout(150);
    seen[mode] = await page.evaluate(TITLED);
  }
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'simple' }));
  await page.waitForTimeout(150);
  seen.simple = await page.evaluate(TITLED);
  await page.evaluate(() => window.App.ui.app.store.set({ start: true }));
  await page.waitForTimeout(150);
  seen.start = await page.evaluate(TITLED);
  for (const k of Object.keys(seen)) expect(seen[k], k).toEqual([]);
});

test('a control\'s own hover words show on the shared card after the wait, and keep its name for screen readers', async ({ page, isMobile }) => {
  test.skip(isMobile, 'mouse path');
  await startApp(page);
  await waitSeconds(page, 1);
  await page.evaluate(() => window.App.ui.app.store.set({ start: false, view: 'pro', displayMode: 'tracker' }));
  // The first visible control whose words are its own (data-help-tip, set where it was a title before).
  const words = await page.evaluate(() => {
    const el = Array.from(document.querySelectorAll('[data-help-tip]')).find((x) => {
      const r = x.getBoundingClientRect();
      return r.width > 4 && r.height > 4 && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === x;
    });
    if (!el) return null;
    el.setAttribute('data-tip-probe', '');
    return el.getAttribute('data-help-tip');
  });
  expect(words).not.toBeNull();
  const probe = page.locator('[data-tip-probe]');
  // Its name for a screen reader is its own text or label, else its words (as the title gave it).
  const name = await probe.evaluate((el) => el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || el.textContent.trim());
  expect(name.length).toBeGreaterThan(0);
  await expect(probe).not.toHaveAttribute('title', /./);
  await probe.hover();
  const card = page.getByRole('tooltip');
  await page.waitForTimeout(500);
  await expect(card).toBeHidden();
  await expect(card).toBeVisible({ timeout: 2500 });
  await expect(card).toContainText(words.split(/\s+/).slice(0, 4).join(' '));
  await expect(probe).toHaveAttribute('aria-describedby', 'help-card');
});

test('arpeggio speed explains frames in real time', async ({ page, isMobile }) => {
  test.skip(isMobile, 'touch path is covered below');
  await startApp(page);
  await waitSeconds(page, 1);
  // An arpeggio to show: the speeds are drawn for the one chosen.
  await page.evaluate(() => {
    const song = window.App.ui.app.store.state.song;
    const copy = JSON.parse(JSON.stringify(song));
    copy.ornaments.push({ name: 'Minor 7th', loop: 0, steps: [0, 3, 7, 10] });
    window.App.ui.app.store.setSong(copy);
    window.App.ui.app.store.set({ arpeggio: copy.ornaments.length - 1 });
  });
  await page.keyboard.press('F3'); // Chords stage
  await expect(page.getByRole('radiogroup', { name: 'How fast the notes change' })).toBeVisible();
  const four = page.getByRole('radio', { name: /^4 frames$/ });
  await four.hover();
  const card = page.getByRole('tooltip');
  await expect(card).toBeVisible({ timeout: 1500 });
  await expect(card).toContainText('80 milliseconds (0.08 seconds)');
  await expect(card).toContainText('so 12.5 a second');
  await expect(card).toContainText(/Frame/);
  await expect(card).toContainText(/Arpeggio/);
});

// Hover help waits 3 s by default (D0k, 20 December 2026), and as long as the Settings slider says,
// 1 to 10 whole seconds; a second card at once while one is open or just closed stays.
test('hover help opens after 3 seconds by default, and after the wait Settings sets', async ({ page, isMobile }) => {
  test.skip(isMobile, 'mouse path');
  await startApp(page);
  await page.evaluate(() => window.App.ui.app.ready);
  expect(await page.evaluate(() => window.App.ui.app.store.state.hoverWait)).toBe(3);
  const card = page.getByRole('tooltip');
  await page.locator('.readout.speed').hover();
  await page.waitForTimeout(2400);
  await expect(card).toBeHidden();
  await expect(card).toBeVisible({ timeout: 2500 });
  // The quick follow-on: the next item at once while the card is open.
  await page.locator('.readout:not(.speed):visible').first().hover();
  await expect(card).toBeVisible({ timeout: 400 });
  await page.mouse.move(1, 1);
  await expect(card).toBeHidden();
  await page.waitForTimeout(1200);
  // A longer wait: 5 s.
  await page.evaluate(() => window.App.ui.app.store.set({ hoverWait: 5 }));
  await page.locator('.readout.speed').hover();
  await page.waitForTimeout(4300);
  await expect(card).toBeHidden();
  await expect(card).toBeVisible({ timeout: 2500 });
  // Only whole seconds from 1 to 10.
  const refused = await page.evaluate(() => [0, 11, 2.5, '3', null].map((v) => {
    try { window.App.ui.app.store.set({ hoverWait: v }); return false; } catch (e) { return e instanceof RangeError; }
  }));
  expect(refused).toEqual([true, true, true, true, true]);
});

test('keyboard users get help with F1 and close it with Escape', async ({ page, isMobile }) => {
  test.skip(isMobile, 'desktop keyboard path');
  await startApp(page);
  await page.getByRole('button', { name: /play/i }).first().focus();
  await page.keyboard.press('F1');
  await expect(page.getByRole('tooltip')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('tooltip')).toBeHidden();
});

// The card opens at the hover wait, then as soon as the help files have loaded the first time help is asked
// for (NFR-008). The wait is read on the test's clock; the load is the machine's own time, so the card is
// waited for and not held to a bound: 1.5 s of real time left a busy CI runner half a second for the load
// and the wait's own lateness, and the card opened just after it [M, GitHub run 53184284105].
async function hoverCard(page, item) {
  await item.hover();
  await page.clock.runFor(1000);
  const card = page.getByRole('tooltip');
  await expect(card).toBeVisible();
  return card;
}

test('hovering the speed readout explains frames in real time, with the terms', async ({ page, isMobile }) => {
  test.skip(isMobile, 'mouse path');
  await page.clock.install();
  await startApp(page);
  await waitSeconds(page, 1);
  const card = await hoverCard(page, page.locator('.readout.speed'));
  await expect(card).toContainText('Each row lasts 6 frames = 120 milliseconds (0.12 seconds)');
  await expect(card).toContainText('What the words mean');
  await expect(card).toContainText(/Frame/);
  await expect(card).toContainText('On a Pentagon');
});

test('the card stays on screen, beside the item and not over it', async ({ page, isMobile }) => {
  test.skip(isMobile, 'mouse path');
  await page.clock.install();
  await startApp(page);
  await waitSeconds(page, 1);
  const item = page.locator('.readout.speed');
  const card = await hoverCard(page, item);
  const a = await item.boundingBox();
  const b = await card.boundingBox();
  const vp = page.viewportSize();
  expect(b.x >= 0 && b.y >= 0 && b.x + b.width <= vp.width && b.y + b.height <= vp.height).toBe(true);
  const overlap = a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
  expect(overlap).toBe(false);
});

// The card's files load the first time help is asked for. A card asked for by the pointer while
// they load is for the item the pointer was on: once the pointer has left it, the card does not
// open when the files arrive (it would stay up with nothing under the pointer to close it).
test('a hover card still loading does not open once the pointer has left its item', async ({ page, isMobile }) => {
  test.skip(isMobile, 'mouse path');
  // The page's clock is the test's: the last card is read at its hover wait, however busy the machine
  // running the test is (a CI runner held the page back half a second past a real-time bound).
  await page.clock.install();
  await startApp(page);
  await waitSeconds(page, 1);
  expect(await page.evaluate(() => window.App.loaded('help'))).toBe(false);
  // The help files are held back until the test lets them go.
  await page.evaluate(() => {
    const App = window.App;
    const load = App.load;
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    window.__releaseHelp = release;
    App.load = function (group) {
      if (group !== 'help') return load.apply(this, arguments);
      window.__helpAsked = true;
      return gate.then(() => load.call(App, group));
    };
  });
  await page.locator('.readout.speed').hover();
  await expect.poll(() => page.evaluate(() => !!window.__helpAsked)).toBe(true);
  // The pointer leaves for the menu bar's empty corner, which has no help of its own.
  await page.mouse.move(1, 1);
  await page.evaluate(() => window.__releaseHelp());
  await expect.poll(() => page.evaluate(() => window.App.loaded('help'))).toBe(true);
  await page.evaluate(() => new Promise((resolve) => window.requestAnimationFrame(() => setTimeout(resolve, 0))));
  await expect(page.getByRole('tooltip')).toBeHidden();
  // The pointer rests in the corner a minute (the page's clock then stops): the card still has not opened.
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 60 * 1000));
  await expect(page.getByRole('tooltip')).toBeHidden();
  // The card still opens for the next item hovered, at the hover wait (1 s) and not before.
  await page.locator('.readout.speed').hover();
  await page.clock.runFor(999);
  await expect(page.getByRole('tooltip')).toBeHidden();
  await page.clock.runFor(1);
  await expect(page.getByRole('tooltip')).toBeVisible();
});

test('focusing with the keyboard shows one line, and F1 the whole card', async ({ page, isMobile }) => {
  test.skip(isMobile, 'desktop keyboard path');
  await startApp(page);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('tooltip')).toBeVisible();
  const short = (await page.getByRole('tooltip').innerText()).length;
  await page.keyboard.press('F1');
  await expect.poll(async () => (await page.getByRole('tooltip').innerText()).length).toBeGreaterThan(short);
});

test('the card text is linked to the item and the link goes when it closes', async ({ page, isMobile }) => {
  test.skip(isMobile, 'desktop keyboard path');
  await startApp(page);
  const play = page.getByRole('button', { name: /play/i }).first();
  await play.focus();
  await page.keyboard.press('F1');
  await expect(page.getByRole('tooltip')).toBeVisible();
  await expect(play).toHaveAttribute('aria-describedby', 'help-card');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('tooltip')).toBeHidden();
  expect(await play.getAttribute('aria-describedby')).toBeNull();
});

test('touch users get help with a long press', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'touch only');
  await startApp(page);
  const play = page.getByRole('button', { name: /play/i }).first();
  const box = await play.boundingBox();
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2); // ensure focus
  await play.dispatchEvent('pointerdown', { pointerType: 'touch' });
  await page.waitForTimeout(600);
  await play.dispatchEvent('pointerup', { pointerType: 'touch' });
  await expect(page.getByRole('tooltip')).toBeVisible();
});

// One Open, one Save (D0k, 5 December 2026), item 9: F1 opens help, so Pro's Write tab
// no longer shows "F1"; the other stage tabs keep their keys, and Write has none.
test('Pro\'s Write tab shows no F1; the other stage tabs keep F2 to F7; F1 opens help', async ({ page, isMobile }) => {
  test.skip(isMobile, 'desktop keyboard path');
  await startApp(page);
  await page.evaluate(() => window.App.ui.app.ready);
  // A new user starts in Simple view, on the Start screen: Pro's stage tabs are shown in Pro.
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'pro', start: false }));
  const tabs = page.locator('.stage-tabs.pro-only:not(.pro-phone-tabs) .stage-tab');
  await expect(tabs.first()).toBeVisible();
  await expect(tabs.first().locator('.stage-key')).toHaveCount(0);
  await expect(page.locator('.stage-tabs.pro-only:not(.pro-phone-tabs) .stage-key')).toHaveText(['F2', 'F3', 'F4', 'F5', 'F6', 'F7']);
  await tabs.first().focus();
  await page.keyboard.press('F1');
  await expect(page.getByRole('tooltip')).toBeVisible();
});
