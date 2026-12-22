// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-001, UIX-002, UIX-021, BGN-001. Simple view on a phone held
// sideways (docs/14-responsive-ui.md; boards phone-08 to phone-25, phone-29 and
// phone-30): a compact top bar, the stages down the left,
// one part at a time, nothing under 44 px, sheets from the foot.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { PLATFORM } = require('../helpers/e2e-sets.js');
const { makeWav } = require('../helpers/wav-file.js');
const { goStage, openMore, openChordsSheet } = require('../helpers/phone-nav.js');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  test.skip(await page.evaluate(() => document.getElementById('app').dataset.layout) !== 'phone', 'phone layouts only');
  await page.evaluate(() => window.App.ui.app.store.set({ start: false }));
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const stage = (page, name) => goStage(page, name);
const box = (page, sel) => page.locator(sel).first().boundingBox();

test('the top bar holds Menu, the song and where, tempo, Fits in my game, Undo, Stop, Play and Record; More ends the bar', async ({ page }) => {
  const top = await box(page, '.topbar');
  expect(top.height).toBeLessThan(80);
  const rec = await box(page, '.topbar .keys-box');
  expect(rec.x + rec.width).toBeLessThanOrEqual(page.viewportSize().width);
  for (const sel of ['.simple-tempo', '.simple-key', '.simple-made-for', '.menubar .view-switch']) await expect(page.locator(sel).first()).toBeHidden();
  await expect(page.locator('.pp-where')).toBeVisible();
  await expect(page.locator('.more-button')).toBeVisible();
  await expect(page.locator('.pp-tempo')).toBeVisible();
  await expect(page.locator('.pp-fits')).toBeVisible();
  await openMore(page);
  const menu = page.getByRole('menu', { name: 'More' });
  for (const name of ['Tempo', 'Key']) await expect(menu.getByRole('menuitem', { name, exact: true })).toBeVisible();
  for (const name of ['Keys: Try out', 'Keys: Write', 'Keys: Record']) await expect(menu.getByRole('menuitemradio', { name, exact: true })).toBeVisible();
});

test('the eight edge buttons are a column down the right, in place of the four stages down the left', async ({ page }) => {
  const tabs = await page.locator('.edge-button').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }));
  expect(tabs).toHaveLength(8);
  tabs.forEach(([x, , , h]) => { expect(x).toBeGreaterThan(page.viewportSize().width - 100); expect(h).toBeGreaterThanOrEqual(44); });
  expect(tabs[0][1]).toBeLessThan(tabs[7][1]);
  const top = await box(page, '.topbar');
  expect(top.x).toBeLessThan(10);
  await expect(page.locator('.simple-tabs .stage-tab').first()).toBeHidden();
});

for (const name of ['Write', 'Sounds', 'Song', 'Share']) {
  test(name + ' stage: nothing under 44 px and no sideways page scroll', async ({ page }) => {
    await stage(page, name);
    await page.locator('.tip-card').evaluate((e) => e.remove()).catch(() => {});
    await page.waitForTimeout(300);
    const r = await page.evaluate(() => ({
      over: document.documentElement.scrollWidth - innerWidth,
      small: [...document.querySelectorAll('#app button, #app select, #app [role=slider], #app input')]
        .map((el) => [el, el.getBoundingClientRect()])
        .filter(([el, b]) => b.width > 0 && b.height > 0 && getComputedStyle(el).visibility !== 'hidden' && b.bottom > 0 && b.top < innerHeight && b.right > 0 && b.left < innerWidth
          && !el.closest('.roll-grid') && !el.closest('.drum-strip') && !el.closest('.chord-strip')
          // The ruler over the roll is 16 px on a phone (board phone-22: the roll keeps 6 note rows); its steps are 44 px wide.
          && !(el.closest('.roll-ruler') && b.width >= 43.5 && b.height >= 15.5)
          && Math.min(b.width, b.height) < 43.5)
        .map(([el, b]) => (el.getAttribute('aria-label') || el.textContent.trim() || el.className) + ' ' + Math.round(b.width) + 'x' + Math.round(b.height))
    }));
    expect(r.over).toBeLessThanOrEqual(0);
    expect(r.small).toEqual([]);
  });
}

test('Write shows one part at a time: a part chip chooses it', async ({ page }) => {
  const chips = page.locator('.part-chips .part-chip');
  await expect(chips).toHaveCount(4);
  await chips.nth(2).click();
  expect(await page.evaluate(() => window.App.ui.app.store.state.part)).toBe('bass');
  await expect(chips.nth(2)).toHaveClass(/editing/);
  await expect(chips.nth(0)).not.toHaveClass(/editing/);
});

test('Write: the rows are 44 px and the two bar buttons are there', async ({ page }) => {
  // Measured once the Write stage is on screen (its files load on first use).
  await expect(page.locator('.roll-key').first()).toBeVisible();
  expect(await page.locator('.roll-key').first().evaluate((e) => e.getBoundingClientRect().height)).toBe(44);
  expect(await page.locator('.bar-nav').count()).toBe(2);
  const roll = await box(page, '.roll');
  expect(roll.height).toBeGreaterThan(120);
});

test('Drums is a part (board phone-202): its grid takes the roll place, Beat and Kit cards sit by the chips and open the Beats pages', async ({ page }) => {
  await expect(page.locator('.drum-grid')).toBeHidden();
  await page.locator('.part-chips .part-chip').nth(3).click();
  await expect(page.locator('.drum-grid')).toBeVisible();
  await expect(page.locator('.roll')).toBeHidden();
  await expect(page.locator('.beat-inline')).toBeHidden();
  await expect(page.locator('.drum-head')).toBeHidden();
  const names = await page.locator('.drum-rows > .drum-row .drum-name').allTextContents();
  expect(names.length).toBeGreaterThanOrEqual(3);
  const beat = page.locator('.pp-beat-card');
  const kit = page.locator('.pp-kit-card');
  await expect(beat).toBeVisible();
  await expect(kit).toBeVisible();
  await expect(kit).toContainText('kit');
  for (const c of [beat, kit]) expect((await c.boundingBox()).height).toBeGreaterThanOrEqual(43.5);
  // Board phone-262: Pick a beat and Change kit open the Beats pages (boards phone-242 and phone-243).
  await kit.click();
  await expect(page.locator('.pp-header .pp-title')).toHaveText('The drum kit');
  await page.locator('.pp-header').getByRole('button', { name: 'Back to the song' }).click();
  await page.locator('.pp-beat-card').click();
  await expect(page.locator('.pp-header .pp-title')).toHaveText('Pick a beat');
});

test('the four part chips fit the width whole, with no menu button on their row', async ({ page }) => {
  const chips = page.locator('.part-chips:not(.cell-chips) .part-chip');
  await expect(chips).toHaveCount(4);
  const v = page.viewportSize();
  for (let i = 0; i < 4; i++) {
    const r = await chips.nth(i).evaluate((e) => { const b = e.getBoundingClientRect(); return { r: b.right, l: b.left, cut: e.scrollWidth - e.clientWidth }; });
    expect(r.l).toBeGreaterThanOrEqual(0);
    expect(r.r).toBeLessThanOrEqual(v.width);
    expect(r.cut).toBeLessThanOrEqual(0);
  }
  expect(await page.locator('.part-chips:not(.cell-chips)').evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
  await expect(page.locator('.write-more')).toBeHidden();
});

test('the Write menu items are in the song name\'s menu: Draw, Select, Snap, New block, Room map key, Made for', async ({ page }) => {
  await openMore(page);
  const menu = page.getByRole('menu', { name: 'More' });
  const b = await menu.boundingBox();
  expect(b.x + b.width).toBeLessThanOrEqual(page.viewportSize().width + 1);
  expect(b.y + b.height).toBeLessThanOrEqual(page.viewportSize().height + 1);
  for (const name of ['Draw', 'Select', 'New block', 'Room map key', 'Made for']) await expect(menu.getByRole('menuitem', { name, exact: false }).or(menu.getByRole('menuitemradio', { name, exact: false })).first()).toBeAttached();
  // Snap's four choices, as every view's tool row has them (interaction.md 1.12).
  for (const name of ['Snap: Step', 'Snap: Beat', 'Snap: Bar', 'Snap: Off']) await expect(menu.getByRole('menuitemradio', { name, exact: true })).toHaveCount(1);
  expect(await menu.getByRole('menuitemradio', { name: /^Snap/ }).count()).toBe(4);
  await menu.getByRole('menuitem', { name: 'New block' }).click();
  expect(await page.evaluate(() => window.App.ui.app.store.state.song.positions.length)).toBeGreaterThan(1);
});

test('the Select item in the song name\'s menu switches the tool', async ({ page }) => {
  await openMore(page);
  await page.getByRole('menu', { name: 'More' }).getByRole('menuitemradio', { name: 'Select', exact: true }).click();
  expect(await page.evaluate(() => window.App.ui.app.store.state.tool)).toBe('select');
});

test('the bar chip says which bar shows, with the bar buttons at its right (board phone-201)', async ({ page }) => {
  await page.evaluate(() => window.App.ui.app.store.set({ chordBar: 1 }));
  const control = page.locator('.pp-bar-chip');
  await expect(control).toBeVisible();
  await expect(control).toContainText('Bar 2 of');
  const c = await control.boundingBox();
  const prev = await box(page, '.bar-nav >> nth=0');
  const next = await box(page, '.bar-nav >> nth=1');
  expect(c.x + c.width).toBeLessThanOrEqual(prev.x + 1);
  expect(prev.x + prev.width).toBeLessThanOrEqual(next.x + 1);
  expect(next.x + next.width).toBeLessThanOrEqual(page.viewportSize().width);
  const look = await page.locator('.bar-nav').evaluateAll((els) => els.map((e) => { const s = getComputedStyle(e); return [s.backgroundColor, s.borderTopColor].join('|'); }));
  expect(look).toHaveLength(2);
  expect(look[0]).toBe(look[1]);
  const chips = await box(page, '.part-chips');
  expect(c.y).toBeGreaterThanOrEqual(chips.y - 8);
  expect(c.y + c.height).toBeLessThanOrEqual(chips.y + chips.height + 8);
  expect(c.x).toBeGreaterThanOrEqual(chips.x + chips.width - 1);
});

test('phone-245: Backing chords on the Chords page opens its own page under the header, and Back to the song puts it away', async ({ page }) => {
  await openChordsSheet(page);
  const body = page.locator('.pp-body');
  await expect(body).toBeVisible();
  const b = await body.boundingBox();
  expect(b.y + b.height).toBeLessThanOrEqual(page.viewportSize().height + 1);
  await page.locator('.pp-header').getByRole('button', { name: 'Back to the song' }).click();
  await expect(body).toBeHidden();
});

test('a chosen note puts the quick bar in place of the chips, with Length steps and Close (boards phone-205 and phone-206)', async ({ page }) => {
  await page.evaluate(() => window.App.ui.app.store.edit((x) => { x.scaleLock = true; return true; }));
  await page.evaluate(() => window.App.ui.app.store.set({ note: { part: 'tune', index: 0 } }));
  const bar = page.locator('.quick-bar');
  await expect(bar).toBeVisible();
  await expect(page.locator('.phone-strip')).toBeHidden();
  await expect(page.locator('.note-panel.open')).toHaveCount(0);
  const before = await page.evaluate(() => window.App.ui.app.store.state.song.patterns[0].parts.tune[0].length);
  await bar.locator('[data-quick="length"]').click();
  await bar.locator('.qb-longer').click();
  expect(await page.evaluate(() => window.App.ui.app.store.state.song.patterns[0].parts.tune[0].length)).toBe(before + 1);
  await bar.locator('.qb-shorter').click();
  expect(await page.evaluate(() => window.App.ui.app.store.state.song.patterns[0].parts.tune[0].length)).toBe(before);
  const b = await bar.boundingBox();
  for (const btn of await bar.getByRole('button').all()) {
    const r = await btn.boundingBox();
    expect(Math.min(r.width, r.height)).toBeGreaterThanOrEqual(43.5);
    expect(r.x + r.width).toBeLessThanOrEqual(b.x + b.width + 1);
  }
  await bar.locator('.qb-close').click();
  expect(await page.evaluate(() => window.App.ui.app.store.state.note)).toBeNull();
});

test('with scale lock on only the key\'s rows show; with it off every row shows', async ({ page }) => {
  const rows = () => page.evaluate(() => {
    const c = window.App.core;
    const key = window.App.ui.app.store.state.song.key;
    return [...document.querySelectorAll('.roll-key')].map((e) => c.inKey(Number(e.dataset.note), key));
  });
  await page.evaluate(() => window.App.ui.app.store.edit((s) => { s.scaleLock = false; return true; }));
  const all = await rows();
  expect(all.some((x) => !x)).toBe(true);
  // A song with no notes outside the key: every row left is in the key.
  await page.evaluate(() => window.App.ui.app.store.edit((s) => { s.scaleLock = true; for (const p of s.patterns) { p.parts = {}; } return true; }));
  const locked = await rows();
  expect(locked.length).toBeGreaterThan(0);
  expect(locked.every(Boolean)).toBe(true);
  expect(locked.length).toBeLessThan(all.length);
  // A note the song already has outside the key stays in sight, marked.
  await page.evaluate(() => window.App.ui.app.store.edit((s) => { const k = s.key; let n = 60; while (window.App.core.inKey(n, k)) n++; s.patterns[0].parts = { tune: [{ row: 0, length: 2, note: n }] }; return true; }));
  expect(await page.locator('.roll-key.outside').count()).toBe(1);
});

test('a tip is one small line over the bottom-right corner of the roll, not a row of its own, and Skip is under the dots', async ({ page }) => {
  // Board phone-22 (the roll keeps 6 note rows): the tip sits over the roll's bottom-right corner.
  const tip = page.locator('.tip-card');
  await expect(tip).toBeVisible();
  const t = await tip.boundingBox();
  const edges = await box(page, '.edge-buttons');
  const roll = await box(page, '.roll');
  expect(t.height).toBeLessThan(64);
  expect(t.y).toBeGreaterThanOrEqual(roll.y - 1);
  expect(t.y + t.height).toBeLessThanOrEqual(roll.y + roll.height + 1);
  expect(t.x + t.width).toBeLessThanOrEqual(roll.x + roll.width + 1);
  expect(t.x).toBeGreaterThanOrEqual(roll.x + roll.width / 3);
  expect(t.x + t.width).toBeLessThanOrEqual(edges.x + 1);
  // Not a row of its own: the roll runs to the foot of the screen.
  expect(roll.y + roll.height).toBeGreaterThanOrEqual(page.viewportSize().height - 1);
  await expect(tip.locator('.lesson-body')).toBeHidden();
  await expect(tip.getByRole('button', { name: 'Skip tips' })).toBeHidden();
  await tip.getByRole('button', { name: 'More for this tip' }).click();
  await page.getByRole('menu').getByRole('menuitem', { name: 'Skip tips' }).click();
  await expect(tip).toHaveCount(0);
});

test('the edge buttons and their labels are whole and inside the screen', async ({ page }) => {
  const v = page.viewportSize();
  const r = await page.locator('.edge-button').evaluateAll((els) => els.map((e) => {
    const b = e.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(e);
    const t = range.getBoundingClientRect();
    return { name: e.textContent.trim(), top: b.top, bottom: b.bottom, cut: e.scrollHeight - e.clientHeight, tt: t.top, tb: t.bottom, tl: t.left, tr: t.right, l: b.left, rr: b.right };
  }));
  expect(r.map((x) => x.name)).toEqual(['Sounds', 'Chords', 'Beats', 'Movements', 'Song', 'Versions', 'Share', 'Settings']);
  for (const x of r) {
    expect(x.bottom).toBeLessThanOrEqual(v.height + 0.5);
    expect(x.top).toBeGreaterThanOrEqual(0);
    expect(x.cut).toBeLessThanOrEqual(0);
    expect(x.tt).toBeGreaterThanOrEqual(x.top - 0.5);
    expect(x.tb).toBeLessThanOrEqual(x.bottom + 0.5);
    expect(x.tl).toBeGreaterThanOrEqual(x.l - 0.5);
    expect(x.tr).toBeLessThanOrEqual(x.rr + 0.5);
  }
});

// Board phone-223 (D0k, 14 December 2026): Tempo is a page under the header with Back to the song and the mini-player.
test('Tempo opens as a page with Back to the song and the mini-player (board phone-223)', async ({ page }) => {
  await page.locator('.pp-tempo').click();
  const head = page.locator('.pp-header');
  await expect(head.locator('.pp-title')).toHaveText('Tempo');
  await expect(head.getByRole('button', { name: 'Back to the song' })).toBeVisible();
  await expect(head.locator('.pp-mini-play')).toBeVisible();
  const tap = page.locator('.pp-body .tap-button');
  await expect(tap).toBeVisible();
  const b = await tap.boundingBox();
  expect(b.height).toBeGreaterThanOrEqual(44);
  expect(b.x + b.width).toBeLessThanOrEqual(page.viewportSize().width + 1);
  await expect(page.getByRole('dialog', { name: 'Tempo' })).toHaveCount(0);
  await head.getByRole('button', { name: 'Back to the song' }).click();
  await expect(head).toBeHidden();
});

test('the status bar shows only while it has a notice', async ({ page }) => {
  await expect(page.locator('.status')).toBeHidden();
  await page.evaluate(() => window.App.ui.app.store.set({ notice: 'Something to tell' }));
  await expect(page.locator('.status')).toBeVisible();
});

test('Sounds and Song stack in one column', async ({ page }) => {
  await stage(page, 'Sounds');
  const main = await box(page, '.sound-main');
  const panel = await box(page, '.sound-panel');
  expect(panel.y).toBeGreaterThanOrEqual(main.y + main.height - 1);
  await stage(page, 'Song');
  const sm = await box(page, '.song-main');
  const sp = await box(page, '.song-panel');
  expect(sp.y).toBeGreaterThanOrEqual(sm.y + sm.height - 1);
});

test('Make a sound: Change the sound opens the words and sliders as a sheet from the foot, and Done shuts it', async ({ page }) => {
  await stage(page, 'Sounds');
  await page.locator('.make-open').click();
  await expect(page.locator('.family-list')).toBeHidden();
  const change = page.getByRole('button', { name: 'Change the sound' });
  await expect(change).toBeVisible();
  expect((await change.boundingBox()).height).toBeGreaterThanOrEqual(44);
  await expect(page.getByRole('button', { name: 'Brighter' })).toBeHidden();
  const use = page.getByRole('button', { name: 'Use it for the Tune' });
  await use.scrollIntoViewIfNeeded();
  await expect(use).toBeInViewport();
  await change.click();
  const sheet = page.locator('.make-side.open');
  await expect(sheet).toBeVisible();
  const b = await sheet.boundingBox();
  const v = page.viewportSize();
  expect(b.x).toBeGreaterThanOrEqual(0);
  expect(b.x + b.width).toBeLessThanOrEqual(v.width + 1);
  expect(b.y + b.height).toBeLessThanOrEqual(v.height + 1);
  await sheet.getByRole('button', { name: 'Brighter' }).click();
  await expect(sheet.locator('.shape-row').first()).toBeVisible();
  const small = await sheet.evaluate((el) => [...el.querySelectorAll('button, select, input')]
    .map((x) => [x, x.getBoundingClientRect()]).filter(([, r]) => r.width > 0 && r.height > 0 && Math.min(r.width, r.height) < 43.5)
    .map(([x, r]) => (x.getAttribute('aria-label') || x.textContent.trim() || x.className) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height)));
  expect(small).toEqual([]);
  await sheet.getByRole('button', { name: 'Done' }).click();
  await expect(page.locator('.make-side.open')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Brighter' })).toBeHidden();
  await page.locator('.make-way[aria-pressed="true"]').click();
  await expect(page.locator('.family-list')).toBeVisible();
});

test('Draw a wave on a phone: the fourth way, one column, the box takes the width, the answer is below it, every control 44 px, Use it in reach', async ({ page }) => {
  await stage(page, 'Sounds');
  await page.locator('.make-open').click();
  await expect(page.locator('.make-way')).toHaveText(['New from scratch', 'Copy a sound', 'Blend two', 'Draw a wave']);
  await page.locator('.make-way', { hasText: 'Draw a wave' }).click();
  await expect(page.locator('.draw-card[data-way="square"]')).toHaveAttribute('aria-checked', 'true');
  const v = page.viewportSize();
  const small = await page.evaluate(() => [...document.querySelectorAll('#app .make-way, #app .draw-wave :is(button, select, input)')]
    .map((el) => [el, el.getBoundingClientRect()])
    .filter(([, b]) => b.width > 0 && b.height > 0 && b.height < 43.5)
    .map(([el, b]) => (el.getAttribute('aria-label') || el.textContent.trim() || el.className) + ' ' + Math.round(b.width) + 'x' + Math.round(b.height)));
  expect(small).toEqual([]);
  await page.locator('.draw-mode[data-mode="blocks"]').click();
  const b = await box(page, 'canvas.draw-box');
  const a = await box(page, '.draw-answer');
  expect(a.y).toBeGreaterThanOrEqual(b.y + b.height - 1);
  expect(b.x).toBeGreaterThanOrEqual(0);
  expect(b.x + b.width).toBeLessThanOrEqual(v.width);
  expect(b.width).toBeGreaterThan(v.width * 0.5);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  const use = page.getByRole('button', { name: 'Use it for this sound' });
  await use.scrollIntoViewIfNeeded();
  await expect(use).toBeInViewport();
  expect((await use.boundingBox()).height).toBeGreaterThanOrEqual(44);
  await use.click();
  expect(await page.evaluate(() => window.App.core.partSoundsOf(window.App.ui.app.store.state.song).tune.name)).toBeTruthy();
});

// Rewritten to board phone-275 (14 December 2026 decision): the steps are a page under Share, both ways side by side;
// the old sheet from the foot is gone from the phone.
test('Share: Get it onto your Spectrum is a page of steps, both ways side by side, one level up to Share', async ({ page }) => {
  await page.locator('.edge-button[data-edge="share"]').click();
  await page.locator('.pp-list .pp-item', { hasText: 'Get it onto your Spectrum' }).click();
  await expect(page.locator('.pp-header .pp-title')).toHaveText('Get it onto your Spectrum');
  await expect(page.locator('.pp-body .pp-way')).toHaveCount(2);
  const [a, b] = await page.locator('.pp-body .pp-way').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
  expect(Math.abs(a.y - b.y)).toBeLessThan(2);
  expect(b.x).toBeGreaterThan(a.x + a.width - 2);
  await expect(page.locator('.share-onto')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.locator('.pp-header .pp-up').click();
  await expect(page.locator('.pp-header .pp-title')).toHaveText('Share');
});

test('a long press on a control shows its help as a sheet from the foot, and does not press it', async ({ page }) => {
  const play = page.locator('.transport [data-help="transport.play"]').first();
  const before = await page.evaluate(() => window.App.ui.app.store.state.playRow);
  const at = await play.boundingBox();
  const client = await page.context().newCDPSession(page);
  const point = [{ x: at.x + at.width / 2, y: at.y + at.height / 2 }];
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point });
  await page.waitForTimeout(700);
  const card = page.getByRole('tooltip');
  await expect(card).toBeVisible();
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const sheet = await card.boundingBox();
  const view = page.viewportSize();
  expect(Math.round(sheet.y + sheet.height)).toBe(view.height);
  expect(sheet.width).toBe(view.width);
  expect(await page.evaluate(() => window.App.ui.app.store.state.playRow)).toBe(before);
  // A finger closes it: a mouse left resting where the sheet was would open a hover card there.
  await card.getByRole('button', { name: 'Close' }).tap();
  await expect(card).toBeHidden();
});

test('Copy a sound: the strip, the takes, both sounds and the buttons fit the screen and are in reach', PLATFORM, async ({ page }) => {
  await stage(page, 'Sounds');
  await page.locator('.make-open').click();
  await page.locator('.make-way', { hasText: 'Copy a sound' }).click();
  await page.locator('.copy-file').setInputFiles({ name: 'guitar-riff.wav', mimeType: 'audio/wav', buffer: makeWav() });
  const marks = page.locator('.copy-mark');
  await expect(marks).toHaveCount(3);
  const strip = await box(page, '.copy-strip');
  expect(strip.x).toBeGreaterThanOrEqual(0);
  expect(strip.x + strip.width).toBeLessThanOrEqual(page.viewportSize().width + 1);
  // A touch can pick a mark and take hold of an edge.
  await marks.nth(1).tap();
  await expect(marks.nth(1)).toHaveAttribute('aria-pressed', 'true');
  const edge = page.locator('.copy-handle[data-edge="end"]');
  const e = await edge.boundingBox();
  // The edge's touch area reaches 14 px past each side of its 16 px (CSS: inset).
  expect(e.width + 28).toBeGreaterThanOrEqual(44);
  expect(e.height).toBeGreaterThanOrEqual(44);
  const small = await page.evaluate(() => [...document.querySelectorAll('#app section.sounds :is(button, select, input):not(.copy-file):not(.copy-mark)')]
    .map((el) => [el, el.getBoundingClientRect()])
    .filter(([, b]) => b.width > 0 && b.height > 0 && Math.min(b.width, b.height) < 43.5)
    .map(([el, b]) => (el.getAttribute('aria-label') || el.textContent.trim() || el.className) + ' ' + Math.round(b.width) + 'x' + Math.round(b.height)));
  expect(small).toEqual([]);
  for (const name of ['Use it for the Tune', 'Keep in My sounds']) {
    const b = page.getByRole('button', { name });
    await b.scrollIntoViewIfNeeded();
    await expect(b).toBeInViewport();
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.getByRole('button', { name: 'Use it for the Tune' }).click();
  expect(await page.evaluate(() => window.App.core.validateSong(window.App.ui.app.store.state.song).errors)).toEqual([]);
});

test('Copy a sound on a phone: the part is under the song name, no Check my song in the foot', PLATFORM, async ({ page }) => {
  await stage(page, 'Sounds');
  await page.locator('.make-open').click();
  await page.locator('.make-way', { hasText: 'Copy a sound' }).click();
  await page.locator('.copy-file').setInputFiles({ name: 'guitar-riff.wav', mimeType: 'audio/wav', buffer: makeWav() });
  await expect(page.locator('.copy-mark')).toHaveCount(3);
  await expect(page.locator('.sound-for')).toHaveText('Sound for: Tune');
  await expect(page.locator('.pp-header .pp-part')).toContainText('Tune');
  await expect(page.locator('.sounds-head .use-for-box')).toBeHidden();
  await expect(page.locator('.copy-step').first()).toContainText('Tap a note or hit · drag the edges');
  await expect(page.locator('.sounds-title')).not.toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Open a recording' })).not.toHaveCount(0);
  await expect(page.locator('section.sounds').getByRole('button', { name: 'Record', exact: true })).not.toHaveCount(0);
  await expect(page.locator('.stages .check-song')).toBeHidden();
  // The stage tabs are the eight edge buttons now (board phone-204); Check my song is in the More menu.
  await expect(page.locator('.edge-button')).toHaveCount(8);
  await page.locator('.pp-header').getByRole('button', { name: 'Back to the song' }).click();
  await page.locator('.topbar .more-button:visible').first().click();
  await expect(page.getByRole('menuitem', { name: 'Check my song' })).toBeVisible();
});

test('Copy a sound by touch: a tap picks a mark and opens no help card; the status line says Tap', PLATFORM, async ({ page }) => {
  // The stage is chosen by a tap too: a mouse click would leave the pointer
  // hovering over the tab, and its hover card (500 ms, then the help files
  // load) would open late, over the very check made below.
  await page.locator('.edge-button[data-edge="sounds"]').tap();
  await page.locator('.pp-list .pp-item', { hasText: 'Choose a sound' }).first().tap();
  await page.locator('.make-open').tap();
  await page.locator('.make-way', { hasText: 'Copy a sound' }).tap();
  await expect(page.locator('footer.status .status-hint')).toHaveText('Tap a note in the recording to copy it · Describe it and Shape it change the copy');
  await page.locator('.copy-file').setInputFiles({ name: 'guitar-riff.wav', mimeType: 'audio/wav', buffer: makeWav() });
  const marks = page.locator('.copy-mark');
  await expect(marks).toHaveCount(3);
  await marks.nth(1).tap();
  await expect(marks.nth(1)).toHaveAttribute('aria-pressed', 'true');
  await page.waitForTimeout(900);
  await expect(page.locator('.help-card:visible')).toHaveCount(0);
  // A long press (500 ms) is the only way a card opens, and it is a sheet.
});

// REQ: UIX-014, PLT-010 (board phone-04). The mixer as a sheet from the foot
// in Pro view: a row for each channel, the level as a slider, mute and solo
// of 44 px, T N E under it, and Close.
test('Pro mixer sheet: a row for each channel with a slider, mute, solo and T N E; Close puts it away', async ({ page }) => {
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'pro' }));
  const sheet = page.getByRole('region', { name: 'Bottom panel' });
  await sheet.locator('.dock-grabber').click();
  const rows = sheet.locator('.strip');
  await expect(rows.first()).toBeVisible();
  const vp = page.viewportSize();
  const dock = await box(page, '.dock');
  expect(dock.y + dock.height).toBeLessThanOrEqual(vp.height + 1);
  for (const ch of ['A', 'B', 'C']) {
    const row = rows.filter({ has: page.getByRole('button', { name: `Mute ${ch}`, exact: true }) });
    await row.scrollIntoViewIfNeeded();
    await expect(row.getByRole('meter', { name: `${ch} volume`, exact: true })).toBeVisible();
    for (const kind of ['Mute', 'Solo']) {
      const b = await row.getByRole('button', { name: `${kind} ${ch}`, exact: true }).boundingBox();
      expect(b.width).toBeGreaterThanOrEqual(44);
      expect(b.height).toBeGreaterThanOrEqual(44);
      expect(b.x + b.width).toBeLessThanOrEqual(vp.width + 1);
    }
    expect(await row.locator('.tne span').allTextContents()).toEqual(['T', 'N', 'E']);
  }
  await sheet.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(rows.first()).toBeHidden();
});
