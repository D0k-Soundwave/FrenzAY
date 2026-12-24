// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-026, UIX-002. The Timeline layout on a tablet (board tablet-37;
// docs/design/mockups/README.md "Three ways in"): the piano roll shows one bar, the other a swipe
// away; the on-screen keyboard waits behind a Keyboard button; the bar and position line and bpm
// sit above the ruler; Review pictures at
// the boards' sizes go to capture-out/review/timeline/.
'use strict';
const path = require('node:path');
const { test, expect } = require('../helpers/clean-page.js');
const { startInPro } = require('../helpers/start-in-pro.js');

startInPro(test);

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  test.skip(await page.evaluate(() => document.getElementById('app').dataset.layout) !== 'tablet', 'tablet layouts only');
  await page.evaluate(() => window.App.ui.app.store.set({ start: false, view: 'pro', stage: 'write' }));
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

// Two blocks of 32 rows (2 bars each); B holds a note every 4 rows, the virtual channel one every 8.
async function song(page) {
  await page.evaluate(() => {
    const App = window.App;
    App.ui.app.store.edit((sg) => {
      const p = sg.patterns[sg.positions[0]];
      p.rows = 32;
      p.channels = window.App.core.songChips.cellsFrom(window.App.core.positionCells(p).map(() => Array.from({ length: 32 }, () => null)));
      p.name = 'Chorus';
      for (let r = 0; r < 32; r += 4) p.channels['1B'][r] = { note: 60 + (r % 12), sample: 0, volume: 15 };
      const d = App.core.ensureVirtualList(p);
      for (let r = 2; r < 32; r += 8) d[r] = { note: 64, sample: 0, volume: 12 };
      sg.positions = [0, 0];
      return true;
    }, null);
    App.ui.chooseLayout(App.ui.app.store, 'timeline');
    App.ui.app.store.set({ position: 0, row: 0, channel: 1 });
  });
  await expect(page.locator('.timeline')).toBeVisible();
}

test('the piano roll shows one bar; a swipe shows the next', async ({ page }) => {
  await song(page);
  const roll = page.locator('.timeline-roll');
  await expect(roll.locator('.timeline-roll-beat:visible')).toHaveText(['1.1', '1.2', '1.3', '1.4']);
  await expect(roll.locator('.timeline-roll-note:not(.virtual):visible')).toHaveCount(4);
  const box = await roll.locator('.timeline-roll-grid').boundingBox();
  // From an empty place of the roll (a drag on a note moves the note, interaction.md 1.2).
  const y = await page.evaluate((b) => {
    for (let f = 0.5; f < 1; f += 0.05) {
      for (const g of [f, 1 - f]) {
        const yy = b.y + b.height * g;
        const el = document.elementFromPoint(b.x + b.width * 0.8, yy);
        if (el && el.classList.contains('timeline-roll-lane') || (el && el.classList.contains('timeline-roll-grid'))) return yy;
      }
    }
    return b.y + b.height / 2;
  }, box);
  await page.mouse.move(box.x + box.width * 0.8, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.5, y, { steps: 4 });
  await page.mouse.move(box.x + box.width * 0.2, y, { steps: 4 });
  await page.mouse.up();
  await expect(roll.locator('.timeline-roll-beat:visible')).toHaveText(['2.1', '2.2', '2.3', '2.4']);
  // the room strip follows the bar shown
  await expect(page.locator('.timeline-room .timeline-room-mark:visible')).toHaveCount(16);
});

test('the keyboard dock waits behind the Keys box\'s keyboard button; the position line shows bar.beat and bpm', async ({ page }) => {
  await song(page);
  const keys = page.locator('.keys-box .keys-keyboard');
  await expect(keys).toBeVisible();
  await expect(page.locator('.editor-pro > .touch-dock')).toBeHidden();
  await keys.click();
  await expect(page.locator('.editor-pro > .touch-dock')).toBeVisible();
  await expect(keys).toHaveAttribute('aria-pressed', 'true');
  const line = page.locator('.timeline-where');
  await expect(line).toBeVisible();
  await expect(line).toContainText('1.1');
  await expect(line).toContainText('bpm');
  await expect(line).toContainText('speed');
});

test('review picture: tablet sideways (tablet-37)', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'tablet-landscape', 'one picture a board size');
  const out = path.join(__dirname, '..', '..', 'capture-out', 'review', 'timeline');
  await song(page);
  const name = 'tablet-37-timeline';
  await page.screenshot({ path: path.join(out, testInfo.project.name + '-' + name + '.png') });
});

// UIX-015: with Follow on, the one-bar roll turns to the bar playing, its playhead in view, at the
// same bar as the tracks' playhead; with Follow off it stays on the bar shown.
test('with Follow on the roll turns to the bar playing; with Follow off it stays', async ({ page }) => {
  test.setTimeout(60000);
  await song(page);
  const roll = page.locator('.timeline-roll');
  const barOf = (sel) => page.evaluate((s) => {
    const st = window.App.ui.app.store.state;
    return Math.floor(Number(document.querySelector(s).getAttribute('data-song-row')) / window.App.ui.timelineModel.perBar(st.song));
  }, sel);
  await page.evaluate(() => window.App.ui.app.store.set({ follow: true }));
  await page.evaluate(() => window.App.ui.app.transport.play());
  // The second bar of the block: past row 16.
  await expect.poll(() => page.evaluate(() => window.App.ui.app.store.state.playRow), { timeout: 15000 }).toBeGreaterThanOrEqual(17);
  await expect(roll.locator('.timeline-roll-beat:visible').first()).toHaveText(/^2\.|^4\./);
  await expect(roll.locator('.timeline-roll-playhead')).toBeVisible();
  expect(await barOf('.timeline-roll-playhead')).toBe(await barOf('.timeline-playhead'));
  await page.evaluate(() => window.App.ui.app.transport.stop());
  await page.evaluate(() => window.App.ui.app.store.set({ follow: false, position: 0, row: 0 }));
  const shown = await roll.locator('.timeline-roll-beat:visible').first().textContent();
  await page.evaluate(() => window.App.ui.app.transport.play());
  await expect.poll(() => page.evaluate(() => window.App.ui.app.store.state.playRow), { timeout: 15000 }).toBeGreaterThanOrEqual(1);
  await expect.poll(() => page.evaluate(() => window.App.ui.app.store.state.playRow), { timeout: 15000 }).toBeLessThan(16);
  await expect.poll(() => page.evaluate(() => window.App.ui.app.store.state.playRow), { timeout: 15000 }).toBeGreaterThanOrEqual(17);
  await expect(roll.locator('.timeline-roll-beat:visible').first()).toHaveText(shown);
  await page.evaluate(() => window.App.ui.app.transport.stop());
});
