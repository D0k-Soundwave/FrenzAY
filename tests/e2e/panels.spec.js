// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-010, PLT-016. Panels the user opened or folded are remembered
// between visits, from a folder and from a web address; and when the
// browser will keep nothing, the app works the same and simply starts
// from the layout's own panels next time.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { chooseKeys } = require('../helpers/keys-choice.js');
const { PLATFORM } = require('../helpers/e2e-sets.js');
const { startInPro } = require('../helpers/start-in-pro.js');

// These are Pro view's screens; Simple is the default for a new user.
startInPro(test);

const project = (page) => page.getByRole('complementary', { name: 'Project browser' });
const inspector = (page) => page.getByRole('complementary', { name: 'Inspector' });
const dock = (page) => page.getByRole('region', { name: 'Bottom panel' });
const panels = (page) => page.evaluate(() => window.App.ui.app.ready.then(() => ({ ...window.App.ui.app.store.state.panels })));
const saved = (page) => page.evaluate(() => window.App.ui.app.panels.saved());
// What each project's window starts with (docs/14): 1440 x 900 opens all
// three; 1366 x 768 folds the project panel and the mixer.
const startFor = (page) => {
  const { width, height } = page.viewportSize();
  return { left: width < 1440 ? 'rail' : 'docked', right: 'docked', bottom: height < 800 ? 'collapsed' : 'dock' };
};

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
});
test.afterEach(async ({}, testInfo) => {
  expect(testInfo.errors_, 'errors on the page').toEqual([]);
});

test('a first visit has the layout\'s own panels', async ({ page }) => {
  await page.goto('index.html');
  expect(await panels(page)).toEqual(startFor(page));
});

test('panels folded and opened are as they were left on the next visit', PLATFORM, async ({ page }) => {
  await page.goto('index.html');
  const start = startFor(page);
  expect(await panels(page)).toEqual(start);

  // Change all three: the inspector by its button, the others by their keys.
  await inspector(page).getByRole('button', { name: 'Collapse panel' }).click();
  await page.getByRole('grid').focus();
  await page.keyboard.press('Control+b');
  await page.keyboard.press('Control+j');
  const changed = {
    left: start.left === 'docked' ? 'rail' : 'docked',
    right: 'collapsed',
    bottom: start.bottom === 'dock' ? 'collapsed' : 'dock',
  };
  expect(await panels(page)).toEqual(changed);
  expect(await saved(page)).toBe(true);

  await page.reload();
  expect(await panels(page)).toEqual(changed);
  // And the screen shows it, not only the store.
  if (changed.left === 'rail') await expect(project(page)).toHaveClass(/collapsed/); else await expect(project(page)).not.toHaveClass(/collapsed/);
  await expect(inspector(page)).toHaveClass(/collapsed/);
  if (changed.bottom === 'collapsed') await expect(dock(page)).toHaveClass(/collapsed/); else await expect(dock(page)).not.toHaveClass(/collapsed/);

  // Putting one back is remembered too; the others stay as chosen.
  await inspector(page).getByRole('button', { name: 'Expand inspector' }).click();
  expect(await saved(page)).toBe(true);
  await page.reload();
  expect(await panels(page)).toEqual({ ...changed, right: 'docked' });
});

test('a choice is kept for the layout it was made in: another window size of the same kind keeps it, per panel', PLATFORM, async ({ page }) => {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  const before = await panels(page);
  await page.getByRole('grid').focus();
  await page.keyboard.press('Control+b');
  expect(await saved(page)).toBe(true);
  const chosen = before.left === 'docked' ? 'rail' : 'docked';

  // A short desktop window: the project panel is as chosen, and the mixer,
  // which was never touched, follows the layout's rule and starts folded.
  await page.setViewportSize({ width: 1300, height: 700 });
  await page.reload();
  expect(await panels(page)).toEqual({ left: chosen, right: 'docked', bottom: 'collapsed' });
  // A tall one: the mixer open again, the project panel still as chosen.
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.reload();
  expect(await panels(page)).toEqual({ left: chosen, right: 'docked', bottom: 'dock' });
});

// Where the quick copy is refused, the first start asks how you like to work; Skip answers it.
async function skipFirstStart(page) {
  const ask = page.locator('.dialog.start-choice');
  // Asked once the database has answered and the dialog's files are in: with eight browsers at once
  // that took more than the 5 s default in Firefox from a web address (release check of 6 December 2026).
  await expect(ask).toBeVisible({ timeout: 15000 });
  await ask.getByRole('button', { name: 'Skip' }).click();
  await expect(ask).toHaveCount(0);
}

test('when the browser will keep nothing, panels still fold and open, and the next visit starts afresh', PLATFORM, async ({ page }) => {
  // A browser with its storage refused: touching either store throws.
  await page.addInitScript(() => {
    const refuse = () => { const e = new Error('storage refused'); e.name = 'SecurityError'; throw e; };
    Object.defineProperty(window, 'indexedDB', { configurable: true, get: refuse });
    Object.defineProperty(window, 'localStorage', { configurable: true, get: refuse });
  });
  await page.goto('index.html');
  // Storage refused: the first-start question cannot be kept as answered either,
  // so it is asked (tests/helpers/start-choice-answered.js) and answered here.
  await skipFirstStart(page);
  // Storage refused: no View choice can be kept, so Pro is chosen once open.
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'pro' }));
  const start = startFor(page);
  expect(await panels(page)).toEqual(start);
  expect(await page.evaluate(() => window.App.platform.ready().then((a) => a.appInfo().storage))).toBe('none');

  await inspector(page).getByRole('button', { name: 'Collapse panel' }).click();
  await expect(inspector(page)).toHaveClass(/collapsed/);
  expect(await panels(page)).toEqual({ ...start, right: 'collapsed' });
  // Typing still works: nothing else was held up.
  await chooseKeys(page, 'write');
  await page.getByRole('grid').focus();
  await page.keyboard.press('z');
  await expect(page.locator('#cell-0-0 .f-note')).toHaveText('C-4');

  await page.reload();
  expect(await panels(page)).toEqual(start);
});

// Notes what the three panels look like at the moment the frame has just
// been drawn, before anything could have been read from the database.
const watchFirstDraw = (page) => page.addInitScript(() => {
  const mark = performance.mark.bind(performance);
  performance.mark = (name, ...rest) => {
    if (name === 'frame-drawn') {
      const folded = (selector) => document.querySelector(selector).classList.contains('collapsed');
      window.firstDraw = { left: folded('.project'), right: folded('.inspector'), bottom: folded('.dock') };
    }
    return mark(name, ...rest);
  };
});
const times = (page) => page.evaluate(() => window.App.ui.app.ready.then(() => new Promise((resolve) => {
  // Give the browser a moment to record its first picture.
  setTimeout(() => {
    const at = (name) => { const e = performance.getEntriesByName(name)[0]; return e ? e.startTime : null; };
    resolve({ drawn: at('frame-drawn'), placed: at('panels-placed'), picture: at('first-contentful-paint') });
  }, 300);
})));
const say = (testInfo, what, t) => console.log(`[panel timing] ${testInfo.project.name} ${what}: drawn ${t.drawn.toFixed(1)} ms, saved choices read ${t.placed.toFixed(1)} ms (${(t.placed - t.drawn).toFixed(1)} after), first picture ${t.picture === null ? 'not reported' : t.picture.toFixed(1) + ' ms'}`);

// Ruling of 13 December 2026: the first picture is drawn before the database
// answers, as the next test ("only the database to go by") requires. In the
// rare case where Chromium has lost the quick-storage copy over a reload, the
// panels correct themselves when the database answers (about 40 ms [M]); that
// brief correction is accepted. So this test checks the panels once the kept
// settings have settled (the app's own ready state, after the panel choices
// are put in place), not the very first picture.
const foldedOnceSettled = (page) => page.evaluate(() => window.App.ui.app.ready.then(() => {
  const folded = (selector) => document.querySelector(selector).classList.contains('collapsed');
  return { left: folded('.project'), right: folded('.inspector'), bottom: folded('.dock') };
}));

test('the panels are as they were left once the kept settings have settled after a reload', PLATFORM, async ({ page }, testInfo) => {
  await watchFirstDraw(page);
  await page.goto('index.html');
  const start = startFor(page);
  expect(await panels(page)).toEqual(start);
  await inspector(page).getByRole('button', { name: 'Collapse panel' }).click();
  await page.getByRole('grid').focus();
  await page.keyboard.press('Control+b');
  await page.keyboard.press('Control+j');
  expect(await saved(page)).toBe(true);

  await page.reload();
  expect(await page.evaluate(() => window.firstDraw), 'the frame was drawn').toBeTruthy();
  expect(await foldedOnceSettled(page)).toEqual({ left: start.left === 'docked', right: true, bottom: start.bottom === 'dock' });
  const t = await times(page);
  say(testInfo, 'at-once copy', t);
  expect(t.placed).toBeGreaterThanOrEqual(t.drawn);
});

test('with only the database to go by, the panels are put in place as soon as it answers', PLATFORM, async ({ page }, testInfo) => {
  // The older store refused, the database working: no at-once copy.
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { configurable: true, get() { const e = new Error('storage refused'); e.name = 'SecurityError'; throw e; } });
  });
  await watchFirstDraw(page);
  await page.goto('index.html');
  // The quick copy refused: the first start asks (the set-up cannot answer
  // for it); the answer is kept in the database and not asked again.
  await skipFirstStart(page);
  // The quick copy refused: the View choice is kept only in the database,
  // so Pro is chosen once open.
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'pro' }));
  const start = startFor(page);
  expect(await panels(page)).toEqual(start);
  expect(await page.evaluate(() => window.App.platform.ready().then((a) => a.appInfo().storage))).toBe('indexeddb');
  await inspector(page).getByRole('button', { name: 'Collapse panel' }).click();
  expect(await saved(page)).toBe(true);

  await page.reload();
  // Drawn with the layout's own panels, then put right.
  expect((await page.evaluate(() => window.firstDraw)).right).toBe(false);
  expect(await panels(page)).toEqual({ ...start, right: 'collapsed' });
  await expect(inspector(page)).toHaveClass(/collapsed/);
  say(testInfo, 'database only', await times(page));
});
