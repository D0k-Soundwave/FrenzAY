// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-001, UIX-002, UIX-021, BGN-001. Simple view on a tablet, held
// sideways (docs/14-responsive-ui.md; boards tablet-06 to tablet-19, tablet-22
// and tablet-23): one top bar, large stage tabs, nothing under 44 px, the
// piano roll one bar at a time, the Selected note sheet, the More menu.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { PLATFORM } = require('../helpers/e2e-sets.js');
const { makeWav } = require('../helpers/wav-file.js');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  test.skip(await page.evaluate(() => document.getElementById('app').dataset.layout) !== 'tablet', 'tablet layouts only');
  await page.evaluate(() => window.App.ui.app.store.set({ start: false }));
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const stage = (page, name) => page.locator('.stage-tab', { hasText: name }).first().click();
const box = (page, sel) => page.locator(sel).first().boundingBox();

// The whole Keys box shows on a tablet (ruling of 22 December 2026), so Where, Tempo and Key may leave into the
// tablet's More by the play bar's order; what stays is on the one row.
test('the top bar is one bar: a row', async ({ page }) => {
  const play = await box(page, '[data-help="transport.play"]');
  const keys = await box(page, '.keys-box');
  const sw = await box(page, '.menubar .view-switch');
  const more = await box(page, '.more-button');
  expect(more.x + more.width).toBeLessThanOrEqual(page.viewportSize().width);
  expect(Math.abs((keys.y + keys.height / 2) - (play.y + play.height / 2))).toBeLessThan(12);
  const folded = await page.evaluate(() => window.App.ui.foldEngines['play-bar'].state().folded);
  for (const [id, sel] of [['position', '.simple-where'], ['key', '.simple-key']]) {
    if (folded.indexOf(id) !== -1) continue;
    const b = await box(page, sel);
    expect(Math.abs((b.y + b.height / 2) - (play.y + play.height / 2))).toBeLessThan(12);
    expect(b.x + b.width).toBeLessThan(sw.x);
  }
  const top = await box(page, '.topbar');
  expect(top.height).toBeLessThan(80);
});

test('the four stage tabs are 52 px tall and share the width', async ({ page }) => {
  const tabs = await page.locator('.simple-tabs .stage-tab').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [r.width, r.height]; }));
  expect(tabs).toHaveLength(4);
  tabs.forEach(([w, h]) => { expect(h).toBeGreaterThanOrEqual(52); expect(Math.abs(w - tabs[0][0])).toBeLessThan(2); });
});

for (const name of ['Write', 'Sounds', 'Song', 'Share']) {
  test(name + ' stage: nothing under 44 px and no sideways page scroll', async ({ page }) => {
    await stage(page, name);
    await page.waitForTimeout(300);
    const r = await page.evaluate(() => ({
      over: document.documentElement.scrollWidth - innerWidth,
      small: [...document.querySelectorAll('#app button, #app select, #app [role=slider], #app input')]
        .map((el) => [el, el.getBoundingClientRect()])
        .filter(([el, b]) => b.width > 0 && b.height > 0 && getComputedStyle(el).visibility !== 'hidden' && b.bottom > 0 && b.top < innerHeight && b.right > 0 && b.left < innerWidth
          && !el.closest('.roll-grid') && Math.min(b.width, b.height) < 43.5)
        .map(([el, b]) => (el.getAttribute('aria-label') || el.textContent.trim() || el.className) + ' ' + Math.round(b.width) + 'x' + Math.round(b.height))
    }));
    expect(r.over).toBeLessThanOrEqual(0);
    expect(r.small).toEqual([]);
  });
}

test('Write shows one bar at a time; Next bar and Previous bar move along the block', async ({ page }) => {
  const view = await page.evaluate(() => { const r = document.querySelector('.roll'); const k = document.querySelector('.roll-keys'); return r.clientWidth - k.getBoundingClientRect().width; });
  const grid = await box(page, '.roll-grid');
  const bars = Math.round(grid.width / view);
  expect(bars).toBeGreaterThanOrEqual(1);
  await expect(page.locator('.block-bar-of')).toHaveText('bar 1 of ' + bars);
  await expect(page.getByRole('button', { name: 'Previous bar' })).toBeDisabled();
  if (bars > 1) {
    await page.getByRole('button', { name: 'Next bar' }).click();
    await expect(page.locator('.block-bar-of')).toHaveText('bar 2 of ' + bars);
    expect(await page.evaluate(() => document.querySelector('.roll').scrollLeft)).toBeGreaterThan(view * 0.9);
    await page.getByRole('button', { name: 'Previous bar' }).click();
    await expect(page.locator('.block-bar-of')).toHaveText('bar 1 of ' + bars);
  } else {
    await expect(page.getByRole('button', { name: 'Next bar' })).toBeDisabled();
  }
});

test('the note rows are 44 px under a finger', async ({ page }) => {
  // Measured once the Write stage is on screen (its files load on first use).
  await expect(page.locator('.roll-key').first()).toBeVisible();
  const h = await page.locator('.roll-key').first().evaluate((e) => e.getBoundingClientRect().height);
  expect(h).toBe(44);
});

const writeMore = (page, item) => page.getByRole('button', { name: 'More for this block' }).click().then(() => page.getByRole('menu', { name: 'More for this block' }).getByRole(item.role || 'menuitem', { name: item.name, exact: true }));

test('the Write bar is one line, as on the board: block, bar of, previous, next, part chips and the menu', async ({ page }) => {
  const head = await box(page, '.block-head');
  const chips = await box(page, '.part-chips');
  const more = await box(page, '[aria-label="More for this block"]');
  const bar = await box(page, '.write-bar');
  expect(bar.height).toBeLessThan(80);
  [await box(page, '.bar-nav'), chips, more].forEach((b) => expect(Math.abs((b.y + b.height / 2) - (head.y + head.height / 2))).toBeLessThan(24));
  expect(more.x).toBeGreaterThan(chips.x + chips.width - 2);
  expect(more.x + more.width).toBeLessThanOrEqual(page.viewportSize().width);
  for (const sel of ['.write-bar .tools', '.write-bar .snap-label', '.write-bar .sheet-toggle', '.write-bar .new-block']) await expect(page.locator(sel).first()).toBeHidden();
});

test('the Write menu holds Draw, Select, Snap, Selected note, New block and Room map key', async ({ page }) => {
  await page.getByRole('button', { name: 'More for this block' }).click();
  const menu = page.getByRole('menu', { name: 'More for this block' });
  await expect(menu).toBeVisible();
  const b = await menu.boundingBox();
  expect(b.x + b.width).toBeLessThanOrEqual(page.viewportSize().width + 1);
  for (const name of ['Draw notes', 'Select', 'Snap: Step', 'Snap: Beat']) await expect(menu.getByRole('menuitemradio', { name })).toBeVisible();
  for (const name of ['Selected note', 'New block', 'Room map key']) await expect(menu.getByRole('menuitem', { name, exact: true })).toBeVisible();
  await menu.getByRole('menuitemradio', { name: 'Select' }).click();
  expect(await page.evaluate(() => window.App.ui.app.store.state.tool)).toBe('select');
  await page.getByRole('button', { name: 'More for this block' }).click();
  await page.getByRole('menu', { name: 'More for this block' }).getByRole('menuitemradio', { name: 'Draw notes' }).click();
  expect(await page.evaluate(() => window.App.ui.app.store.state.tool)).toBe('draw');
});

test('New block from the Write menu adds a block', async ({ page }) => {
  const before = await page.evaluate(() => window.App.ui.app.store.state.song.patterns.length);
  await (await writeMore(page, { name: 'New block' })).click();
  expect(await page.evaluate(() => window.App.ui.app.store.state.song.patterns.length)).toBe(before + 1);
});

test('Room map key opens from the menu and closes again', async ({ page }) => {
  await (await writeMore(page, { name: 'Room map key' })).click();
  const key = page.getByRole('dialog', { name: 'Room map key' });
  await expect(key).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(key).toBeHidden();
});

// D0k, 14 December 2026 (board tablet-height): the time strip always shows and the note area shows about 6 rows
// of 44 px, scrolling for the rest; measured 14 December 2026: 6 whole rows at 1024 x 768 (290 px) and at
// 1180 x 820 (282 px). Before: 7 rows asked (6 under 800 px tall).
test('the roll shows the 6 whole rows of the board and scrolls to every other row', async ({ page }) => {
  const rows = await page.evaluate(() => Math.floor(document.querySelector('.roll').clientHeight / 44));
  expect(rows).toBeGreaterThanOrEqual(6);
  const reach = await page.evaluate(() => {
    const roll = document.querySelector('.roll');
    const keys = [...document.querySelectorAll('.roll-keys .roll-key')];
    const whole = (k) => { const a = k.getBoundingClientRect(), b = roll.getBoundingClientRect(); return a.top >= b.top - 0.5 && a.bottom <= b.bottom + 0.5; };
    roll.scrollTop = 0; const first = whole(keys[0]);
    roll.scrollTop = roll.scrollHeight; const last = whole(keys[keys.length - 1]);
    return { first, last, more: roll.scrollHeight - roll.clientHeight };
  });
  expect([reach.first, reach.last]).toEqual([true, true]);
  expect(reach.more).toBeGreaterThan(44);
});

test('the Simple / Pro switch is 44 px under a finger in both of its halves', async ({ page }) => {
  // The boards' canvases drew Simple 43 px; the app builds it at 44 (measured 63.5 x 44 and 44 x 44).
  const halves = await page.locator('.menubar .view-switch .segment').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [r.width, r.height]; }));
  expect(halves).toHaveLength(2);
  halves.forEach(([w, h]) => { expect(w).toBeGreaterThanOrEqual(44); expect(h).toBeGreaterThanOrEqual(44); });
});

test('Write fits whole: every drum row inside the screen, and the C4 row is a whole row when scrolled to', async ({ page }) => {
  await stage(page, 'Write');
  await expect(page.locator('.roll-key').first()).toBeVisible();
  const r = await page.evaluate(() => {
    const vh = innerHeight;
    const rows = [...document.querySelectorAll('.drum-rows > .drum-row')].map((e) => e.getBoundingClientRect());
    const grid = document.querySelector('.drum-grid').getBoundingClientRect();
    const roll = document.querySelector('.roll');
    const key = [...document.querySelectorAll('.roll-key')].find((e) => e.textContent.trim() === 'C4');
    // Put C4 on the roll's last whole row, as a player scrolling down to it would see it.
    const top = key.offsetTop;
    roll.scrollTop = top + 44 - Math.floor(roll.clientHeight / 44) * 44;
    const k = key.getBoundingClientRect(), rb = roll.getBoundingClientRect();
    return { vh, gridBottom: grid.bottom, rowBottoms: rows.map((b) => b.bottom), rowCount: rows.length, c4: [k.top - rb.top, rb.bottom - k.bottom, k.height], page: document.documentElement.scrollHeight - vh };
  });
  expect(r.rowCount).toBeGreaterThanOrEqual(3);
  expect(r.gridBottom).toBeLessThanOrEqual(r.vh);
  r.rowBottoms.forEach((b) => expect(b).toBeLessThanOrEqual(r.vh));
  expect(r.c4[0]).toBeGreaterThanOrEqual(0);
  expect(r.c4[1]).toBeGreaterThanOrEqual(0);
  expect(r.c4[2]).toBe(44);
  expect(r.page).toBeLessThanOrEqual(0);
});

test('the Selected note panel is a sheet: closed until asked for, shut again with Close', async ({ page }) => {
  const panel = page.getByRole('complementary', { name: 'Selected note' });
  await expect(panel).toBeHidden();
  await (await writeMore(page, { name: 'Selected note' })).click();
  await expect(panel).toBeVisible();
  const b = await panel.boundingBox();
  expect(b.y + b.height).toBeLessThanOrEqual(page.viewportSize().height + 1);
  await panel.getByRole('button', { name: 'Close' }).click();
  await expect(panel).toBeHidden();
});

test('the drum bar shows Beats; the grid has three main drums; Change kit and Hide drums are in its menu', async ({ page }) => {
  await expect(page.locator('.drum-beats')).toBeVisible();
  await expect(page.locator('.drum-kit')).toBeHidden();
  await expect(page.locator('.drum-fold')).toBeHidden();
  const names = await page.locator('.drum-rows > .drum-row .drum-name').allTextContents();
  expect(names).toHaveLength(3);
  expect(names.map((n) => /kick|snare|hat/i.test(n))).toEqual([true, true, true]);
  await page.getByRole('button', { name: 'More for drums' }).click();
  const menu = page.getByRole('menu', { name: 'More for drums' });
  await expect(menu.getByRole('menuitem', { name: 'Change kit' })).toBeVisible();
  await expect(menu.getByRole('menuitem', { name: 'Hide drums' })).toBeVisible();
  const b = await menu.boundingBox();
  expect(b.y).toBeGreaterThanOrEqual(0);
  expect(b.y + b.height).toBeLessThanOrEqual(page.viewportSize().height + 1);
});

test('Clap and Crash are under the drum bar Show more', async ({ page }) => {
  const more = page.locator('.drum-grid .show-more');
  await expect(more).toBeVisible();
  await more.click();
  const names = await page.locator('.drum-more .drum-name').allTextContents();
  expect(names).toEqual(expect.arrayContaining(['Clap', 'Crash']));
});

test('the drum grid folds away and comes back, with boxes a finger can hit', async ({ page }) => {
  const rows = page.locator('.drum-rows');
  await expect(rows).toBeVisible();
  const h = await page.locator('.drum-box').first().evaluate((e) => e.getBoundingClientRect().height);
  expect(h).toBeGreaterThanOrEqual(40);
  await page.getByRole('button', { name: 'More for drums' }).click();
  await page.getByRole('menu', { name: 'More for drums' }).getByRole('menuitem', { name: 'Hide drums' }).click();
  await expect(rows).toBeHidden();
  await page.getByRole('button', { name: 'More for drums' }).click();
  await page.getByRole('menu', { name: 'More for drums' }).getByRole('menuitem', { name: 'Show drums' }).click();
  await expect(rows).toBeVisible();
});

test('Change kit from the drum menu opens the kit list', async ({ page }) => {
  await page.getByRole('button', { name: 'More for drums' }).click();
  await page.getByRole('menu', { name: 'More for drums' }).getByRole('menuitem', { name: 'Change kit' }).click();
  await expect(page.getByRole('dialog', { name: 'Change kit' })).toBeVisible();
});

test('More holds what the bar has no room for: Repeat toggles', async ({ page }) => {
  await page.getByRole('button', { name: 'More', exact: true }).click();
  const menu = page.getByRole('menu', { name: 'More' });
  await expect(menu).toBeVisible();
  const b = await menu.boundingBox();
  expect(b.x + b.width).toBeLessThanOrEqual(page.viewportSize().width + 1);
  await expect(menu.getByRole('menuitem', { name: 'Find anything' })).toBeVisible();
  await expect(menu.getByRole('menuitemcheckbox', { name: 'Metronome' })).toBeVisible();
  await menu.getByRole('menuitemcheckbox', { name: 'Repeat this block' }).click();
  expect(await page.evaluate(() => window.App.ui.app.store.state.loop)).toBe(true);
});

test('the status bar shows only while it has a notice', async ({ page }) => {
  await expect(page.locator('.status')).toBeHidden();
  await page.evaluate(() => window.App.ui.app.store.set({ notice: 'Something to tell' }));
  await expect(page.locator('.status')).toBeVisible();
});

test('Sounds: families are a row of chips; the sound panel sits beside or below the library', async ({ page }) => {
  await stage(page, 'Sounds');
  const fam = await box(page, '.sound-families');
  const main = await box(page, '.sound-main');
  const panel = await box(page, '.sound-panel');
  expect(main.y).toBeGreaterThanOrEqual(fam.y + fam.height - 1);
  expect(panel.x).toBeGreaterThanOrEqual(main.x + main.width - 1);
});

test('Make a sound: the four ways are chips beside the families; a way takes the families place, with a way back; the words and the buttons are in reach', async ({ page }) => {
  await stage(page, 'Sounds');
  // One chip in front of the families opens the four ways.
  const open = page.locator('.make-open');
  await expect(open).toBeVisible();
  await expect(open).toBeInViewport();
  await expect(page.locator('.make-way').first()).toBeHidden();
  await open.click();
  await expect(page.locator('.make-way')).toHaveText(['New from scratch', 'Copy a sound', 'Blend two', 'Draw a wave']);
  await expect(page.locator('.make-way[aria-pressed="true"]')).toHaveText('New from scratch');
  const fam = await box(page, '.sound-families');
  for (const b of await page.locator('.make-way').all()) {
    const r = await b.boundingBox();
    expect(r.x + r.width).toBeLessThanOrEqual(page.viewportSize().width + 1);
    expect(r.y).toBeGreaterThanOrEqual(fam.y - 1);
  }
  await expect(page.locator('.family-list')).toBeHidden();
  await expect(page.locator('.make-back')).toHaveCount(0);
  await expect(page.locator('.make-way[aria-pressed="true"]')).toBeVisible();
  const small = await page.evaluate(() => [...document.querySelectorAll('#app section.sounds :is(button, select, input)')]
    .map((el) => [el, el.getBoundingClientRect()])
    .filter(([, b]) => b.width > 0 && b.height > 0 && Math.min(b.width, b.height) < 43.5)
    .map(([el, b]) => (el.getAttribute('aria-label') || el.textContent.trim() || el.className) + ' ' + Math.round(b.width) + 'x' + Math.round(b.height)));
  expect(small).toEqual([]);
  const brighter = page.getByRole('button', { name: 'Brighter' });
  await brighter.scrollIntoViewIfNeeded();
  await expect(brighter).toBeInViewport();
  const use = page.getByRole('button', { name: 'Use it for the Tune' });
  await use.scrollIntoViewIfNeeded();
  await expect(use).toBeInViewport();
  const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(over).toBeLessThanOrEqual(0);
  await use.click();
  expect(await page.evaluate(() => window.App.core.partSoundsOf(window.App.ui.app.store.state.song).tune.name)).toBe('My new sound');
  await page.locator('.make-way[aria-pressed="true"]').click();
  await expect(page.locator('.family-list')).toBeVisible();
  await expect(page.locator('.sound-card').first()).toBeVisible();
});

test('Draw a wave on a tablet: the chip and every button in it are 44 px, the box takes the width and the answer is below it', async ({ page }) => {
  await stage(page, 'Sounds');
  await page.locator('.make-open').click();
  await page.locator('.make-way', { hasText: 'Draw a wave' }).click();
  await expect(page.locator('.draw-card[data-way="square"]')).toHaveAttribute('aria-checked', 'true');
  const small = await page.evaluate(() => [...document.querySelectorAll('#app .make-way, #app .draw-wave :is(button, select, input)')]
    .map((el) => [el, el.getBoundingClientRect()])
    .filter(([, b]) => b.width > 0 && b.height > 0 && b.height < 43.5)
    .map(([el, b]) => (el.getAttribute('aria-label') || el.textContent.trim() || el.className) + ' ' + Math.round(b.width) + 'x' + Math.round(b.height)));
  expect(small).toEqual([]);
  await page.locator('.draw-mode[data-mode="blocks"]').click();
  const b = await box(page, 'canvas.draw-box');
  const a = await box(page, '.draw-answer');
  expect(a.y).toBeGreaterThanOrEqual(b.y + b.height - 1);
  expect(b.x + b.width).toBeLessThanOrEqual(page.viewportSize().width);
});

test('Song: Check my song sits under the blocks', async ({ page }) => {
  await stage(page, 'Song');
  const main = await box(page, '.song-main');
  const panel = await box(page, '.song-panel');
  expect(panel.y).toBeGreaterThanOrEqual(main.y + main.height - 1);
});

test('Pro view: stage tabs are 52 px without key hints, tracker rows are 28 px', async ({ page }) => {
  await page.getByRole('radio', { name: 'Pro' }).click();
  await expect(page.getByRole('grid', { name: /pattern/i })).toBeVisible();
  const tab = await page.locator('.stages .stage-tab:visible').first().boundingBox();
  expect(tab.height).toBe(52);
  await expect(page.locator('.stage-key:visible')).toHaveCount(0);
  const row = await page.locator('.tracker-row').first().boundingBox();
  expect(row.height).toBe(28);
});

// The Pro view toolbar on a tablet (boards tablet-02, tablet-35, tablet-37):
// the row fits or scrolls sideways; no control is squeezed below its own
// width or drawn over by its neighbour, in every layout, with the More menu
// open, and the first control is whole at the start of the row.
test('Pro view: the view toolbar clips no control, in every layout and with More open', async ({ page }) => {
  await page.getByRole('radio', { name: 'Pro' }).click();
  await expect(page.getByRole('grid', { name: /pattern/i })).toBeVisible();
  const check = () => page.evaluate(() => {
    const bar = document.querySelector('.editor-pro > .toolbar');
    const r = bar.getBoundingClientRect();
    const kids = [...bar.children].filter((k) => k.getClientRects().length && getComputedStyle(k).visibility !== 'hidden' && !k.classList.contains('grow'));
    const out = [];
    kids.forEach((k, i) => {
      // Squeezed: the control's own content is wider than the box drawn for it.
      if (!k.classList.contains('spread-note') && k.scrollWidth > k.clientWidth + 1) out.push('squeezed ' + (k.textContent || k.className).trim().slice(0, 30));
      const next = kids[i + 1];
      if (next && next.getBoundingClientRect().left < k.getBoundingClientRect().right - 1) out.push('overlap ' + (k.textContent || k.className).trim().slice(0, 30));
    });
    if (bar.scrollWidth > bar.clientWidth + 1 && !/auto|scroll/.test(getComputedStyle(bar).overflowX)) out.push('overflows without scrolling');
    const first = kids[0].getBoundingClientRect();
    if (first.left < r.left - 1 + -bar.scrollLeft && bar.scrollLeft === 0) out.push('first control cut');
    return { out, scrollLeft: bar.scrollLeft, firstLeft: first.left - r.left };
  });
  for (const layout of ['standard', 'classic', 'timeline']) {
    await page.evaluate((l) => window.App.ui.app.store.set({ proLayout: l }), layout);
    await page.evaluate(() => { document.querySelector('.editor-pro > .toolbar').scrollLeft = 0; });
    const got = await check();
    expect(got.out, layout).toEqual([]);
    expect(got.firstLeft, layout).toBeGreaterThanOrEqual(0);
  }
  await page.evaluate(() => window.App.ui.app.store.set({ proLayout: 'standard' }));
  const more = page.locator('.editor-pro .toolbar [data-help="fold.more"]');
  await more.scrollIntoViewIfNeeded();
  await more.click();
  await expect(page.locator('.pattern-tools')).toBeVisible();
  expect((await check()).out).toEqual([]);
  // The menu does not lie over the button that opened it.
  const mb = await more.boundingBox();
  const menu = await page.locator('.pattern-tools').boundingBox();
  expect(menu.y).toBeGreaterThanOrEqual(mb.y + mb.height - 1);
});

// Pro Write on a tablet (boards tablet-01 and tablet-02).
test.describe('Pro Write touch pieces', () => {
  test.beforeEach(async ({ page }) => {
    await page.getByRole('radio', { name: 'Pro' }).click();
    await expect(page.getByRole('grid', { name: /pattern/i })).toBeVisible();
  });

  test('the keyboard dock sits under the grid with the octave, Rest, Delete and Hide', async ({ page }) => {
    const dock = page.locator('.touch-dock');
    await expect(dock).toBeVisible();
    // Two octaves and the top C, as board desktop-215b's tablet inset (ruled for the tablet, 24 December 2026).
    await expect(dock.locator('.key-white')).toHaveCount(15);
    await expect(dock.locator('.key-black')).toHaveCount(10);
    for (const name of ['Octave down', 'Octave up', 'Rest', 'Delete', 'Hide']) await expect(dock.getByRole('button', { name })).toBeVisible();
    const g = await box(page, '.tracker');
    const d = await box(page, '.touch-dock');
    expect(d.y).toBeGreaterThanOrEqual(g.y + g.height - 1);
    expect(d.y + d.height).toBeLessThanOrEqual(page.viewportSize().height + 1);
    // The piano keys are as drawn on the board (about 37 px wide); the controls are finger-sized.
    const small = await dock.locator('button:not(.key)').evaluateAll((els) => els.map((e) => [e.getAttribute('aria-label') || e.textContent, e.getBoundingClientRect()])
      .filter(([, r]) => Math.min(r.width, r.height) < 43.5).map(([n, r]) => n + ' ' + Math.round(r.width) + 'x' + Math.round(r.height)));
    expect(small).toEqual([]);
  });

  test('a tapped key enters its note at the cursor, Rest and Delete work, octave moves', async ({ page }) => {
    await page.evaluate(() => { window.App.ui.app.store.set({ editMode: true, row: 3, channel: 0, field: 'note', step: 0, octave: 4 }); });
    const cell = () => page.evaluate(() => { const s = window.App.ui.app.store; return s.pattern().channels['1A'][3]; });
    await page.locator('.touch-dock .key[data-key="z"]').dispatchEvent('pointerdown', { button: 0 });
    expect((await cell()).note).toBe(60);
    await page.getByRole('button', { name: 'Octave up' }).click();
    await page.locator('.touch-dock .key[data-key="z"]').dispatchEvent('pointerdown', { button: 0 });
    expect((await cell()).note).toBe(72);
    await page.getByRole('button', { name: 'Rest' }).click();
    expect((await cell()).note).toBe('off');
    await page.getByRole('button', { name: 'Delete' }).click();
    expect((await cell()).note).toBeUndefined();
  });

  test('a key held and dragged down makes the note last; a plain tap does not', async ({ page }) => {
    await page.evaluate(() => { window.App.ui.app.store.set({ editMode: true, row: 2, channel: 0, field: 'note', step: 1, octave: 4 }); });
    const col = () => page.evaluate(() => window.App.ui.app.store.pattern().channels['1A'].slice(0, 12).map((c) => (c ? (c.note === undefined ? '' : String(c.note)) : '')));
    const rowH = (await page.locator('.tracker-row').first().boundingBox()).height;
    const key = page.locator('.touch-dock .key[data-key="z"]');
    const kb = await key.boundingBox();
    const fire = (type, dy) => key.evaluate((el, a) => {
      el.dispatchEvent(new window.PointerEvent(a[0], { bubbles: true, pointerType: 'touch', pointerId: 9, isPrimary: true, clientX: a[1], clientY: a[2], button: 0 }));
    }, [type, kb.x + 5, kb.y + 5 + dy]);
    // A quick tap and release: one note, nothing after it.
    await fire('pointerdown', 0);
    await fire('pointerup', 0);
    expect((await col()).slice(2, 7)).toEqual(['60', '', '', '', '']);
    // Held, then dragged three rows down: a note-off three rows below the note.
    await page.evaluate(() => { window.App.ui.app.store.set({ row: 5 }); });
    await fire('pointerdown', 0);
    await page.waitForTimeout(650);
    await fire('pointermove', rowH * 3 + 2);
    await expect(page.locator('.tracker-row.hold-span')).toHaveCount(4);
    await fire('pointerup', rowH * 3 + 2);
    await expect(page.locator('.tracker-row.hold-span')).toHaveCount(0);
    expect((await col()).slice(5, 10)).toEqual(['60', '', '', 'off', '']);
    // One undo takes the note-off away and leaves the note.
    await page.evaluate(() => window.App.ui.app.store.undo());
    expect((await col()).slice(5, 10)).toEqual(['60', '', '', '', '']);
  });

  test('Hide folds the keyboard away and Keyboard brings it back', async ({ page }) => {
    await page.getByRole('button', { name: 'Hide' }).click();
    await expect(page.locator('.touch-dock')).toBeHidden();
    await page.getByRole('button', { name: 'Keyboard' }).click();
    await expect(page.locator('.touch-dock')).toBeVisible();
  });

  test('a long press on a cell opens the cell menu fully on screen; Copy then Paste works', async ({ page }) => {
    const cell = page.locator('.tracker-cell').nth(10);
    const b = await cell.boundingBox();
    await page.evaluate(([x, y]) => {
      const el = document.elementFromPoint(x, y);
      const o = { bubbles: true, pointerType: 'touch', pointerId: 7, isPrimary: true, clientX: x, clientY: y, button: 0 };
      el.dispatchEvent(new window.PointerEvent('pointerdown', o));
    }, [b.x + 5, b.y + 5]);
    await page.waitForTimeout(650);
    const menu = page.getByRole('menu');
    await expect(menu).toBeVisible();
    // Paste by its exact name: the cell menu also has Magic paste (EDT-026).
    for (const name of ['Copy', 'Paste', 'Change instrument...', 'Add effect...']) await expect(menu.getByRole('menuitem', { name, exact: name === 'Paste' })).toBeVisible();
    const m = await menu.boundingBox();
    const v = page.viewportSize();
    expect(m.y).toBeGreaterThanOrEqual(0);
    expect(m.y + m.height).toBeLessThanOrEqual(v.height + 1);
    expect(m.x + m.width).toBeLessThanOrEqual(v.width + 1);
    await menu.getByRole('menuitem', { name: 'Add effect...' }).click();
    await expect(page.getByRole('complementary', { name: /inspector/i })).toBeVisible();
  });

  test('a short press does not open the menu', async ({ page }) => {
    const b = await page.locator('.tracker-cell').nth(10).boundingBox();
    await page.touchscreen.tap(b.x + 5, b.y + 5);
    await page.waitForTimeout(700);
    await expect(page.getByRole('menu')).toHaveCount(0);
  });

  test('the Inspector button opens the right drawer inside the screen, and Close shuts it', async ({ page }) => {
    const drawer = page.getByRole('complementary', { name: /inspector/i });
    await expect(drawer).toBeHidden();
    await page.getByRole('button', { name: 'Inspector' }).click();
    await expect(drawer).toBeVisible();
    const b = await drawer.boundingBox();
    expect(b.x + b.width).toBeLessThanOrEqual(page.viewportSize().width + 1);
    expect(b.width).toBeLessThanOrEqual(321);
    await drawer.getByRole('button', { name: /collapse/i }).click();
    await expect(drawer).toBeHidden();
  });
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

test('Copy a sound on a tablet: the buttons are at the right of the title, the words say Tap, no extra chip, cards kept', PLATFORM, async ({ page }) => {
  await stage(page, 'Sounds');
  await page.locator('.make-open').click();
  await page.locator('.make-way', { hasText: 'Copy a sound' }).click();
  await page.locator('.copy-file').setInputFiles({ name: 'guitar-riff.wav', mimeType: 'audio/wav', buffer: makeWav() });
  await expect(page.locator('.copy-mark')).toHaveCount(3);
  // The row holds the four ways and nothing else.
  await expect(page.locator('.sound-families button:visible')).toHaveText(['New from scratch', 'Copy a sound', 'Blend two', 'Draw a wave']);
  await expect(page.locator('.copy-step').first()).toContainText('Tap a note or hit to copy · drag its edges to trim');
  const title = await box(page, '.sounds-title');
  const open = await page.getByRole('button', { name: 'Open a recording' }).boundingBox();
  const rec = await page.locator('section.sounds').getByRole('button', { name: 'Record', exact: true }).boundingBox();
  expect(open.x).toBeGreaterThan(title.x + title.width);
  expect(Math.abs(open.y - rec.y)).toBeLessThan(4);
  expect(await page.locator('.copy-step').first().evaluate((el) => getComputedStyle(el).borderTopWidth)).toBe('1px');
  await expect(page.locator('.make-blend-link')).toBeVisible();
  await expect(page.locator('.make-blend-panel')).toBeHidden();
});

test('Copy a sound by touch: a tap picks a mark and opens no help card; the status line says Tap', PLATFORM, async ({ page }) => {
  // The stage is chosen by a tap too: a mouse click would leave the pointer
  // hovering over the tab, and its hover card (500 ms, then the help files
  // load) would open late, over the very check made below.
  await page.locator('.stage-tab', { hasText: 'Sounds' }).first().tap();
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

// REQ: UIX-014, PLT-010. Pro view's mixer on a tablet (board tablet-04): a
// pull-up sheet under the Arrange lanes, a card for each channel with its
// trace, a volume reading drawn as a slider, and mute and solo a finger can hit.
test.describe('Pro mixer sheet', () => {
  test.beforeEach(async ({ page }) => {
    await page.getByRole('radio', { name: 'Pro' }).click();
    await stage(page, 'Arrange');
  });
  const sheet = (page) => page.getByRole('region', { name: 'Bottom panel' });
  const open = async (page) => {
    if (await page.evaluate(() => window.App.ui.app.store.state.panels.bottom) !== 'dock') await sheet(page).locator('.dock-grabber').click();
    await expect(sheet(page).locator('.strip').first()).toBeVisible();
  };

  test('closed, the sheet is a bar with a grabber; the grabber or the chevron pulls it up and puts it away', async ({ page }) => {
    await expect(sheet(page)).toBeVisible();
    await expect(sheet(page).locator('.strip').first()).toBeHidden();
    const grab = await box(page, '.dock-grabber');
    expect(grab.height).toBeGreaterThanOrEqual(24);
    await sheet(page).locator('.dock-grabber').click();
    await expect(sheet(page).locator('.strip').first()).toBeVisible();
    const chevron = sheet(page).getByRole('button', { name: 'Collapse dock', exact: true });
    expect((await chevron.boundingBox()).height).toBeGreaterThanOrEqual(44);
    await chevron.click();
    await expect(sheet(page).locator('.strip').first()).toBeHidden();
  });

  test('each channel card has its trace, a volume slider named for it, and mute and solo of 44 px; all inside the screen', async ({ page }) => {
    await open(page);
    const vp = page.viewportSize();
    for (const [i, ch] of ['A', 'B', 'C'].entries()) {
      const card = sheet(page).locator('.strip').nth(i);
      await expect(card.locator('canvas.strip-scope')).toHaveCount(1);
      const meter = card.getByRole('meter', { name: `${ch} volume`, exact: true });
      await expect(meter).toHaveAttribute('aria-valuemax', '15');
      await expect(meter).toHaveAttribute('data-help', 'touch.mixer.volume');
      expect((await meter.boundingBox()).height).toBeGreaterThanOrEqual(24);
      for (const kind of ['Mute', 'Solo']) {
        const b = await card.getByRole('button', { name: `${kind} ${ch}`, exact: true }).boundingBox();
        expect(b.width).toBeGreaterThanOrEqual(44);
        expect(b.height).toBeGreaterThanOrEqual(44);
        expect(b.y + b.height).toBeLessThanOrEqual(vp.height + 1);
      }
    }
    const s = await box(page, '.dock');
    expect(s.y + s.height).toBeLessThanOrEqual(vp.height + 1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });

  test('a tap on Mute and Solo is heard only: the setting changes, the song does not', async ({ page }) => {
    await open(page);
    const song = () => page.evaluate(() => JSON.stringify(window.App.ui.app.store.state.song));
    const before = await song();
    await sheet(page).getByRole('button', { name: 'Mute B', exact: true }).tap();
    await sheet(page).getByRole('button', { name: 'Solo C', exact: true }).tap();
    const l = await page.evaluate(() => window.App.ui.app.store.state.listening);
    expect(l.mute[1]).toBe(true);
    expect(l.solo[2]).toBe(true);
    expect(await song()).toBe(before);
  });

  test('the volume slider follows the level heard', async ({ page }) => {
    await page.evaluate(() => {
      const App = window.App;
      const song = App.core.createSong({ rows: 16, speed: 6 });
      song.samples = [{ name: 'Lead', loop: 0, frames: [{ tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 }] }]; window.App.core.storeInstruments(song);
      const lists = [0, 1, 2].map(() => new Array(16).fill(null));
      lists[0][0] = { note: 69, sample: 0, volume: 13 };
      song.patterns[0].channels = window.App.core.songChips.cellsFrom(lists.map((l) => l));
      App.ui.app.store.setSong(song);
    });
    await open(page);
    await page.evaluate(() => window.App.ui.app.store.set({ position: 0 }));
    await page.getByRole('button', { name: /^Play/ }).first().click();
    const meter = sheet(page).getByRole('meter', { name: 'A volume', exact: true });
    await expect.poll(() => meter.getAttribute('aria-valuenow'), { timeout: 4000 }).not.toBe('0');
    await page.getByRole('button', { name: /^Stop/ }).first().click();
  });
});

// Pen and finger on the Draw a wave box: touch points and pen strokes sent
// straight to the page, as a screen does.
async function strokeOn(page, kind, points) {
  const cdp = await page.context().newCDPSession(page);
  if (kind === 'finger') {
    const send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p) => ({ x: p.x, y: p.y, id: 1 })) });
    await send('touchStart', [points[0]]);
    for (const p of points.slice(1)) await send('touchMove', [p]);
    await send('touchEnd', []);
  } else {
    const send = (type, p, buttons) => cdp.send('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: type === 'mouseMoved' && !buttons ? 'none' : 'left', buttons, clickCount: 1, pointerType: 'pen' });
    await send('mouseMoved', points[0], 0);
    await send('mousePressed', points[0], 1);
    for (const p of points.slice(1)) await send('mouseMoved', p, 1);
    await send('mouseReleased', points[points.length - 1], 0);
  }
  await cdp.detach();
}

for (const kind of ['finger', 'pen']) {
  test(`Draw a wave: a ${kind} stroke across the box draws the wave, and the page does not scroll under it`, async ({ page }) => {
    await stage(page, 'Sounds');
    await page.locator('.make-open').click();
    await page.locator('.make-way', { hasText: 'Draw a wave' }).click();
    await expect(page.locator('.draw-card[data-way="square"]')).toHaveAttribute('aria-checked', 'true');
    await page.locator('.draw-mode[data-mode="line"]').click();
    const picture = () => page.evaluate(() => document.querySelector('canvas.draw-box').toDataURL());
    // The box settles into place before the stroke starts.
    await expect.poll(async () => { const a = await box(page, 'canvas.draw-box'); await page.waitForTimeout(150); const c = await box(page, 'canvas.draw-box'); return a.y === c.y; }).toBe(true);
    const scrolls = () => page.evaluate(() => [...document.querySelectorAll('#app *')].filter((e) => e.scrollTop > 0).map((e) => e.className + ':' + e.scrollTop).join(' ') + '|' + window.scrollY);
    const before = await picture();
    const still = await scrolls();
    const b = await box(page, 'canvas.draw-box');
    const pts = []; for (let i = 0; i <= 10; i++) pts.push({ x: b.x + b.width * (0.15 + 0.07 * i), y: b.y + b.height * (0.25 + 0.05 * i) });
    const hit = await page.evaluate((p) => { const e = document.elementFromPoint(p.x, p.y); return e.className; }, pts[0]);
    expect(hit, JSON.stringify([b, pts[0]])).toBe('draw-box');
    await strokeOn(page, kind, pts);
    await expect.poll(picture, { timeout: 3000 }).not.toBe(before);
    expect(await scrolls()).toBe(still);
  });
}
