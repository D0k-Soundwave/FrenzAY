// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-019. A touch long press (500 ms), on tablet and phone: where a control has its own long-press
// action it does that action only and never also opens the help sheet; help by long press is for controls
// without one. The list below is every long-press control found in src/ui:
//
//   control (selector)                         long press does                    where
//   (any surface marked data-ia-menus: its item's own menu, interaction.md 1.5; item-menus-responsive.spec.js)
//   Pro channel head       .tracker-ch          opens the column menu              tablet (Pro)
//   Pro extra column head  .tracker-ch-extra    opens the column menu              tablet (Pro)
//   Pro cell               .tracker-cell        opens the cell menu                tablet (Pro)
//   Song order item        .order-item          opens the loop menu                desktop-width Pro only (never shown on tablet, so not run here)
//   Arrange cell           .lane-cell           opens the cell menu                tablet (Pro)
//   Timeline clip          .timeline-clip       opens the block menu               tablet (Pro, Timeline layout)
//   My sounds sound        .mine-pick           opens the sound's menu             tablet and phone (Simple)
//   Song block             .song-block          opens the block menu               tablet and phone (Simple)
//
// Controls without a long-press action keep help by long press: the transport Play button (tablet and
// phone), a head's own Mute button and a row number (tablet, Pro: on touch the loop is set from the Pro
// bar's More, not the row numbers; docs/14-responsive-ui.md section 2). A drum box and a note keep their help (the lift
// does nothing) until interaction.md 1.5: now they open their own menus (touch-fixes-responsive.spec.js).
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { startInPro } = require('../helpers/start-in-pro.js');
const { goStage } = require('../helpers/phone-nav.js');

async function setup(page) {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => {
    const core = window.App.core;
    const song = core.createSong({ title: 'Press', rows: 16 });
    for (let i = 1; i < 3; i++) song.patterns.push(JSON.parse(JSON.stringify(song.patterns[0])));
    song.patterns.forEach((p, i) => { p.name = 'ABC'[i]; p.parts = { tune: [{ row: 0, length: 4, note: 60 + i }] }; });
    song.positions = [0, 1, 2];
    window.App.ui.app.store.setSong(song);
    window.App.ui.app.store.set({ start: false, position: 0, row: 0 });
  });
  test.skip(!['tablet', 'phone'].includes(await page.evaluate(() => document.getElementById('app').dataset.layout)), 'tablet and phone layouts only');
}

// A finger down for 700 ms on the middle of the element (or `at` px from its left edge), by the browser's own touch route.
async function hold(page, locator, then) {
  await locator.scrollIntoViewIfNeeded();
  const b = await locator.boundingBox();
  const client = await page.context().newCDPSession(page);
  const point = [{ x: Math.round(b.x + Math.min(b.width / 2, 40)), y: Math.round(b.y + Math.min(b.height / 2, 14)) }];
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point });
  await page.waitForTimeout(800);
  try { await then(); } finally { await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
}

// The same, but the finger drifts `dy` px down 100 ms in and rests there (one movement allowance for every
// long press: 8 px, App.ui.TOUCH_SLOP). Then waits 800 ms in all and checks with `then`.
async function holdDrifting(page, locator, dy, then) {
  await locator.scrollIntoViewIfNeeded();
  const b = await locator.boundingBox();
  const client = await page.context().newCDPSession(page);
  const x = Math.round(b.x + Math.min(b.width / 2, 40));
  const y = Math.round(b.y + Math.min(b.height / 2, 14));
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await page.waitForTimeout(100);
  await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + dy }] });
  await page.waitForTimeout(700);
  try { await then(); } finally { await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
}

// On a phone the song page shows the mini-player's Play (board 204); the top bar is on the music page only.
const playButton = (page) => page.locator('[data-help="transport.play"]:visible').first();
const noSheet = (page) => expect(page.getByRole('tooltip')).toHaveCount(0);
const menuShown = (page) => expect(page.getByRole('menu')).toBeVisible();

test.describe('Simple view, tablet and phone', () => {
  test.beforeEach(async ({ page }) => {
    await setup(page);
    await page.evaluate(() => window.App.ui.app.store.set({ view: 'simple' }));
    if ((await page.evaluate(() => document.getElementById('app').dataset.layout)) === 'phone') await goStage(page, 'Song');
    else await page.getByRole('navigation', { name: 'Workspace' }).getByRole('button').filter({ hasText: 'Song' }).click();
    await expect(page.locator('section.song-stage .song-block').first()).toBeVisible();
  });

  test('a long press on a song block opens its menu and no help sheet', async ({ page }) => {
    await hold(page, page.locator('section.song-stage .song-block').nth(1), async () => {
      await menuShown(page);
      await noSheet(page);
    });
  });

  test('a long press on a sound in My sounds opens its menu and no help sheet', async ({ page }) => {
    // A phone held sideways scrolls the stage as one column, so the card can be pressed there too.
    await page.evaluate(() => window.App.platform.ready().then((a) => Promise.all([
      a.setSetting('my-sounds', [{ id: 'mine-1', name: 'Glass lead', category: 'lead', added: 1, from: { how: 'made' }, range: [60, 84], sound: { volume: 'F|C' } }]),
      a.setSetting('my-sounds-store', 'yes'), a.setSetting('my-sounds-warned', true)
    ])));
    await page.reload();
    await page.evaluate(() => window.App.ui.app.ready);
    if (await page.locator('.dialog.restore').count()) await page.keyboard.press('Escape');
    await page.evaluate(() => window.App.ui.app.store.set({ start: false, view: 'simple', stage: 'sounds' }));
    // A finger, not the mouse: a mouse left on the page would hover whatever a scroll brings under it
    // (the search box on a phone held sideways) and show that control's hover card.
    await page.locator('section.sounds .sound-family', { hasText: 'My sounds' }).tap();
    const card = page.locator('section.sounds .mine-card', { hasText: 'Glass lead' }).locator('.mine-pick');
    await expect(card).toBeVisible();
    // In the middle of the screen: on a phone held sideways the search box stays over the top of the list.
    await card.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await hold(page, card, async () => {
      await menuShown(page);
      await expect(page.getByRole('menuitem', { name: 'Save this sound…' })).toBeVisible();
      await noSheet(page);
    });
  });

  test('a long press on the Play button, which has no long-press action, shows its help sheet and does not press it', async ({ page }) => {
    const before = await page.evaluate(() => window.App.ui.app.store.state.playing);
    await hold(page, playButton(page), async () => {
      await expect(page.getByRole('tooltip')).toBeVisible();
    });
    expect(await page.evaluate(() => window.App.ui.app.store.state.playing)).toBe(before);
  });

  test('a song block\'s long press allows 8 px of drift: 7 px still opens the menu', async ({ page }) => {
    await holdDrifting(page, page.locator('section.song-stage .song-block').nth(1), 7, async () => { await menuShown(page); });
  });

  test('a song block\'s long press with 10 px of drift is a scroll: no menu', async ({ page }) => {
    await holdDrifting(page, page.locator('section.song-stage .song-block').nth(1), 10, async () => { await expect(page.getByRole('menu')).toHaveCount(0); });
  });

  test('a help long press allows the same 8 px: 7 px still shows the sheet', async ({ page }) => {
    await holdDrifting(page, playButton(page), 7, async () => { await expect(page.getByRole('tooltip')).toBeVisible(); });
  });

  test('a help long press with 10 px of drift is a scroll: no sheet', async ({ page }) => {
    await holdDrifting(page, playButton(page), 10, async () => { await noSheet(page); });
  });
});

// The Timeline layout with a clip on track A in every block (a clip shows where a channel has notes).
async function timelineWithClips(page) {
  await page.evaluate(() => {
    const App = window.App;
    // B plays three times, so its clip is wide enough that a finger's press lands well away from its edge.
    App.ui.app.store.edit((sg) => { sg.patterns.forEach((p, i) => { p.channels['1A'][0] = { note: 60 + i }; }); sg.positions = [0, 1, 1, 1, 2]; return true; }, null);
    App.ui.chooseLayout(App.ui.app.store, 'timeline');
  });
}

test.describe('Pro view, tablet', () => {
  startInPro(test);
  test.beforeEach(async ({ page }) => {
    await setup(page);
    test.skip(await page.evaluate(() => document.getElementById('app').dataset.layout) !== 'tablet', 'Pro opens on tablet layouts only');
    await page.evaluate(() => {
      const App = window.App;
      App.ui.app.store.edit((sg) => { if (!App.core.extraCount(sg, 0)) App.core.addColumn(sg, 0); return true; }, null);
      App.ui.app.store.set({ view: 'pro', stage: 'write', panels: { left: 'docked' } });
    });
    await page.evaluate(() => window.App.load('pro'));
    await page.waitForFunction(() => window.App.loaded('pro'));
  });

  test('a long press on a channel head opens the column menu and no help sheet', async ({ page }) => {
    await hold(page, page.locator('.tracker .tracker-ch:not(.tracker-ch-extra)').first(), async () => {
      await menuShown(page);
      await noSheet(page);
    });
  });

  test('a long press on an extra column head opens the column menu and no help sheet', async ({ page }) => {
    await hold(page, page.locator('.tracker .tracker-ch-extra').first(), async () => {
      await menuShown(page);
      await noSheet(page);
    });
  });

  test('a long press on a head\'s own Mute button, which has no long-press action, shows help', async ({ page }) => {
    await hold(page, page.locator('.tracker .tracker-ch-extra .listen-mute').first(), async () => {
      await expect(page.getByRole('tooltip')).toBeVisible();
      await expect(page.getByRole('menu')).toHaveCount(0);
    });
  });

  for (const [what, sel] of [['channel head', '.tracker .tracker-ch:not(.tracker-ch-extra)'], ['grid cell', '.tracker .tracker-cell']]) {
    test(`a ${what}'s long press allows 8 px of drift: 7 px still opens the menu`, async ({ page }) => {
      await holdDrifting(page, page.locator(sel).first(), 7, async () => { await menuShown(page); });
    });

    test(`a ${what}'s long press with 10 px of drift is a scroll: no menu`, async ({ page }) => {
      await holdDrifting(page, page.locator(sel).first(), 10, async () => { await expect(page.getByRole('menu')).toHaveCount(0); });
    });
  }

  test('a long press on a grid cell opens the cell menu and no help sheet', async ({ page }) => {
    await hold(page, page.locator('.tracker .tracker-cell').first(), async () => {
      await menuShown(page);
      await noSheet(page);
    });
  });

  test('a long press on a row number, no loop target on touch, shows its help sheet and no loop menu', async ({ page }) => {
    await hold(page, page.locator('.tracker .tracker-num').nth(4), async () => {
      await expect(page.getByRole('tooltip')).toBeVisible();
      await expect(page.getByRole('menuitem', { name: /Loop/ })).toHaveCount(0);
    });
  });

  test('a long press on a Timeline clip opens the block\'s menu and no help sheet; a lift after it does not choose the clip', async ({ page }) => {
    await timelineWithClips(page);
    const clip = page.locator('.timeline-clip').nth(1);
    await expect(clip).toBeVisible();
    await hold(page, clip, async () => {
      await menuShown(page);
      await expect(page.getByRole('menuitem', { name: 'Copy as a new block' })).toBeVisible();
      await noSheet(page);
    });
    await expect(page.locator('.timeline-hover.touch:not([hidden])')).toHaveCount(0);
  });

  test('a Timeline clip\'s long press with 10 px of drift is a drag: no menu', async ({ page }) => {
    await timelineWithClips(page);
    await expect(page.locator('.timeline-clip').nth(1)).toBeVisible();
    await holdDrifting(page, page.locator('.timeline-clip').nth(1), 12, async () => { await expect(page.getByRole('menu')).toHaveCount(0); });
  });

  test('a long press on an Arrange cell opens its menu and no help sheet', async ({ page }) => {
    await page.evaluate(() => window.App.ui.app.store.set({ stage: 'arrange' }));
    await expect(page.locator('.lanes')).toBeVisible();
    await hold(page, page.locator('.lane[data-part="tune"] .lane-cell.full').first(), async () => {
      await menuShown(page);
      await noSheet(page);
    });
  });
});
