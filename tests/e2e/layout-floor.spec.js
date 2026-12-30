// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-001, UIX-036, UIX-039. The floor: the smallest computer window the tablet layout fits, with its short form
// (layout.js fitPanels: the keyboard folds with the dock, the work column scrolls, the drum boxes go to their tab).
// At the floor's width and height, the corner of the two, and the short windows 960 x 540, 640 x 360, 900 x 700,
// 768 x 600 and 844 x 390, in Simple and Pro, by mouse, on the main screens: no control outside the window and not
// in a scroll area or a closed More, no two text labels on top of each other, no words cut off, Pro's tracker with
// its 8 rows and, in the short form, Simple's roll with 240 px (layout.md 2). Every folded item is reachable: the keyboard by its button,
// the drum boxes by the Drums chip. One pixel under the floor either way the window shows only the turn screen's
// "make the window bigger" words (layout.js FLOOR).
// The floor [M, 30 December 2026, this spec's scan]: at 304 x 300 the top bar's save state lies past the right edge;
// at 308 x 210 Simple Share's segments lie under the bottom edge; 308 x 220 and every size tried above it fit. Words
// are held to the bars' rule (bar-measure.js BAR_AREAS), as the window-size check holds them.
// FLOOR_SCAN=1 measures a grid of small windows instead and prints one FLOOR line per size and screen.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { startInPro } = require('../helpers/start-in-pro.js');
const { cutOff, clippedText, BAR_AREAS } = require('../helpers/bar-measure.js');
const { overlaps, workArea } = require('../helpers/screen-check.js');

const FLOOR = { width: 308, height: 220 };
const scan = process.env.FLOOR_SCAN === '1';
const SIZES = scan
  ? (process.env.FLOOR_SIZES ? JSON.parse(process.env.FLOOR_SIZES) : [[640, 360], [720, 400], [720, 450], [720, 500], [768, 400], [768, 450], [800, 450], [854, 480], [960, 400], [960, 540], [1024, 400], [1280, 400], [1440, 400]])
  : [[FLOOR.width, FLOOR.height], [FLOOR.width, FLOOR.width - 1], [1280, FLOOR.height], [960, 540], [640, 360], [900, 700], [768, 600], [844, 390]];
// The work area's minimum (layout.md 2) where the short form holds it: 8 tracker rows (tablet), a 240 px Simple roll.
const ROWS = 8;
const ROLL = 240;
const SCREENS = [
  ...['write', 'sounds', 'song', 'share'].map((stage) => ({ id: 'simple-' + stage, view: 'simple', state: { stage } })),
  { id: 'pro-write-timeline', view: 'pro', state: { stage: 'write', proLayout: 'timeline' } },
  { id: 'pro-write-standard-tracker', view: 'pro', state: { stage: 'write', proLayout: 'standard', displayMode: 'tracker' } },
  { id: 'pro-write-classic-roll', view: 'pro', state: { stage: 'write', proLayout: 'classic', displayMode: 'roll' } },
  ...['sound', 'chords', 'arrange', 'export'].map((stage) => ({ id: 'pro-' + stage, view: 'pro', state: { stage } })),
];

async function open(page, view) {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
  await page.evaluate((v) => window.App.ui.app.store.set({ start: false, view: v, stage: 'write', library: false }), view);
  await page.waitForTimeout(400);
}
async function show(page, screen) {
  await page.evaluate((s) => window.App.ui.app.store.set(Object.assign({ start: false, library: false }, s)), screen.state);
  await page.waitForTimeout(350);
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => new Promise((r) => window.requestAnimationFrame(() => window.requestAnimationFrame(r))));
}

test.describe('the floor', () => {
  test('the app keeps the floor the layout states', async ({ page }) => {
    test.skip(test.info().project.name !== 'folder-chromium', 'one engine is enough');
    await page.goto('index.html');
    expect(await page.evaluate(() => window.App.ui.FLOOR)).toEqual(FLOOR);
  });
  for (const [width, height] of SIZES) {
    for (const view of ['simple', 'pro']) {
      test.describe(`${width}x${height} ${view}`, () => {
        test.use({ viewport: { width, height }, screen: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
        if (view === 'pro') startInPro(test);
        test('the tablet layout fits: nothing past the window, no labels on top of each other, no words cut off', async ({ page }) => {
          test.skip(test.info().project.name !== 'folder-chromium', 'the sizes are set by the test itself; one engine is enough');
          test.setTimeout(120000);
          await open(page, view);
          const bad = [];
          for (const screen of SCREENS.filter((s) => s.view === view)) {
            await show(page, screen);
            const layout = await page.evaluate(() => document.getElementById('app').dataset.layout + '/' + document.getElementById('app').dataset.shut);
            const cut = await cutOff(page);
            const lap = await overlaps(page);
            const clipped = await clippedText(page, BAR_AREAS);
            const w = await workArea(page);
            const short = await page.evaluate(() => document.getElementById('app').dataset.short === 'true');
            if (scan) console.log('FLOOR ' + width + 'x' + height + ' ' + screen.id + ' ' + layout + ' tracker=' + w.trackerRows + ' roll=' + w.rollHeight + ' outside=' + cut.length + ' overlaps=' + lap.length + ' clipped=' + clipped.length +
              (cut.length + lap.length + clipped.length ? ' :: ' + JSON.stringify([cut.slice(0, 3), lap.slice(0, 2), clipped.slice(0, 3)]) : ''));
            if (layout !== 'tablet/false' && !(width >= 1280 && height >= 600)) bad.push(screen.id + ': shown as ' + layout);
            for (const c of cut) bad.push(screen.id + ' outside: ' + JSON.stringify(c));
            for (const c of lap) bad.push(screen.id + ' overlap: ' + JSON.stringify(c));
            for (const c of clipped) bad.push(screen.id + ' cut: ' + c);
            if (screen.id === 'pro-write-standard-tracker' && !(w.trackerRows >= ROWS)) bad.push(screen.id + ': ' + w.trackerRows + ' tracker rows, under ' + ROWS);
            if (screen.id === 'simple-write' && short && !(w.rollHeight >= ROLL)) bad.push(screen.id + ': the roll is ' + w.rollHeight + ' px, under ' + ROLL);
          }
          if (!scan) expect(bad).toEqual([]);
        });
      });
    }
  }
  for (const [width, height] of [[960, 540], [640, 360]]) {
    test.describe(`${width}x${height}, what the short form folds`, () => {
      test.use({ viewport: { width, height }, screen: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
      test('Pro: the keyboard folded, its button brings it back and it stays; the work column scrolls to every row', async ({ page }) => {
        test.skip(test.info().project.name !== 'folder-chromium', 'one engine is enough');
        await open(page, 'pro');
        await show(page, SCREENS.find((s) => s.id === 'pro-write-standard-tracker'));
        const app = page.locator('#app');
        await expect(app).toHaveAttribute('data-short', 'true');
        const keys = page.locator('#app .editor-pro > .touch-dock');
        await expect(keys).toBeHidden();
        const button = page.locator('#app [data-help="keyboard.button"]').first();
        await expect(button).toHaveAttribute('aria-pressed', 'false');
        await button.click();
        await expect(keys).toBeVisible();
        await page.setViewportSize({ width, height: height - 10 });
        await expect(keys).toBeVisible();
        // The work column scrolls: the tracker's last minimum row and the folded dock come into view.
        const work = page.locator('#app .work');
        expect(await work.evaluate((el) => el.scrollHeight > el.clientHeight && getComputedStyle(el).overflowY === 'auto')).toBe(true);
        await page.locator('#app .dock .dock-bar').scrollIntoViewIfNeeded();
        await expect(page.locator('#app .dock .dock-bar')).toBeInViewport();
      });
      test('Simple: the drum boxes are a tab, and the Drums chip shows them', async ({ page }) => {
        test.skip(test.info().project.name !== 'folder-chromium', 'one engine is enough');
        await open(page, 'simple');
        await show(page, SCREENS.find((s) => s.id === 'simple-write'));
        await expect(page.locator('#app')).toHaveAttribute('data-drums-tab', 'true');
        await expect(page.locator('#app .drum-grid')).toBeHidden();
        await page.locator('#app .part-chip', { hasText: 'Drums' }).first().click();
        await expect(page.locator('#app .drum-grid')).toBeVisible();
      });
    });
  }
  test.describe('1024x768, room enough', () => {
    test.use({ viewport: { width: 1024, height: 768 }, screen: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
    startInPro(test);
    test('a mouse window at the tablet board size keeps the keyboard open and no short form', async ({ page }) => {
      test.skip(test.info().project.name !== 'folder-chromium', 'one engine is enough');
      await open(page, 'pro');
      await show(page, SCREENS.find((s) => s.id === 'pro-write-standard-tracker'));
      await expect(page.locator('#app')).toHaveAttribute('data-short', 'false');
      await expect(page.locator('#app .editor-pro > .touch-dock')).toBeVisible();
      expect((await workArea(page)).trackerRows).toBeGreaterThanOrEqual(ROWS);
    });
  });
  for (const [width, height] of [[FLOOR.width - 1, FLOOR.height], [1280, FLOOR.height - 1]]) {
    test.describe(`${width}x${height}, under the floor`, () => {
      test.use({ viewport: { width, height }, screen: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
      test('only the window words are shown, and the app comes back at the floor', async ({ page }) => {
        test.skip(test.info().project.name !== 'folder-chromium', 'one engine is enough');
        await open(page, 'simple');
        const turn = page.locator('#app .turn-screen');
        await expect(turn).toBeVisible();
        await expect(turn).toHaveAttribute('data-turn', 'small');
        await expect(turn.locator('.turn-line')).toHaveText('Make the window bigger to carry on.');
        await expect(turn.locator('.turn-picture svg')).toBeVisible();
        await expect(page.locator('#app .topbar')).toBeHidden();
        await page.setViewportSize({ width: Math.max(width, FLOOR.width), height: Math.max(height, FLOOR.height) });
        await expect(turn).toBeHidden();
        await expect(page.locator('#app .topbar')).toBeVisible();
      });
    });
  }
});
