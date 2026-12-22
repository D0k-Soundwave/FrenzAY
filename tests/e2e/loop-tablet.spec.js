// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EXP-014, UIX-002, UIX-021. Spec: docs/design/import-export.md section 11
// point 1; boards tablet-41 to tablet-44 (docs/design/mockups/README.md, "Loop
// inside a block on a tablet"); words: help text BH. On a tablet, Simple Write
// has a Loop button after the bar arrows; while it is on, the chord row gives
// way to a ruler of the bar's 16 steps (lined up with the roll's columns) with
// Start and End handles, and a line names the loop's places; Done, beside
// Loop, brings the chord row back. Handles snap
// to whole steps, wait at the edge with an arrow when their place is outside
// the bar on screen, work as sliders (arrow keys one step); a tap on a step
// moves the nearer handle there. With two blocks of one name the line says
// which. The roll's note names are 72 px wide, so every step is at least
// 44 px; the room key row gives way too, and
// the board's seven note rows stay in view. Then the loop in every Pro layout
// on a tablet: in Standard and Classic, "Loop starts here" and "Loop ends here"
// in the Pro bar's More set it at the cursor row (rows stay 28 px; the row
// numbers are not loop targets on touch); the Timeline loop bar's ends are
// 44 px wide and 44 px tall to touch, and drag to bar lines.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');

const REFUSED = 'The loop has to end after it starts. Choose a later place for the end, or an earlier one for the start.';

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  test.skip(await page.evaluate(() => document.getElementById('app').dataset.layout) !== 'tablet', 'tablet layouts only');
  // Blocks Verse 1, Chorus, Bridge, Chorus of two bars (32 steps) each, a note in each.
  await page.evaluate(() => {
    const core = window.App.core;
    const song = core.createSong({ title: 'Loop Tablet', rows: 32 });
    for (let i = 1; i < 3; i++) song.patterns.push(JSON.parse(JSON.stringify(song.patterns[0])));
    ['Verse 1', 'Chorus', 'Bridge'].forEach((name, i) => { song.patterns[i].name = name; song.patterns[i].parts = { tune: [{ row: 4, length: 4, note: 60 + i }] }; });
    song.positions = [0, 1, 2, 1];
    song.loopPosition = 0;
    window.App.ui.app.store.setSong(song);
    window.App.ui.app.store.set({ start: false, view: 'simple', stage: 'write', position: 0, row: 0 });
  });
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const loopOf = (page) => page.evaluate(() => window.App.core.loopOf(window.App.ui.app.store.state.song));
const setLoop = (page, start, end) => page.evaluate(([a, b]) => {
  const st = window.App.ui.app.store;
  st.edit((s) => { s.loopPosition = a[0]; if (a[1]) s.loopRow = a[1]; else delete s.loopRow; s.loopEnd = { position: b[0], row: b[1] }; return true; });
}, [start, end]);
const loopButton = (page) => page.locator('.write-bar .loop-button');
// layout.md 6 item 4: short of room the bar moves Loop into the tablet's menu (last of zoom, Choose, Loop), where its
// copy acts on the real button. loopControl() is the button on the bar if it is there, else its copy in that menu.
async function loopControl(page) {
  const b = loopButton(page);
  if (await b.isVisible()) return b;
  if (!(await page.locator('.write-folded').count())) {
    await page.locator('.write-bar [data-fold~="more"]:visible').click();
    await page.waitForSelector('.write-folded');
  }
  return page.locator('.write-folded .loop-button');
}
async function pressLoop(page) {
  await (await loopControl(page)).click();
  if (await page.locator('.write-folded').count()) await page.keyboard.press('Escape');
}
const done = (page) => page.locator('.loop-done:visible');
const ruler = (page) => page.locator('.loop-ruler');
const handle = (page, which) => page.locator('.loop-ruler .loop-handle.' + which);
const steps = (page) => page.locator('.loop-ruler .loop-ruler-step');

async function drag(page, from, toX) {
  const b = await from.boundingBox();
  const y = b.y + b.height / 2;
  await page.mouse.move(b.x + b.width / 2, y);
  await page.mouse.down();
  await page.mouse.move((b.x + b.width / 2 + toX) / 2, y, { steps: 3 });
  await page.mouse.move(toX, y, { steps: 3 });
  await page.mouse.up();
}

test('the Loop button sits after the bar arrows; on, the chord row gives way to the ruler and Done; Done brings it back', async ({ page }) => {
  const inBar = await loopButton(page).isVisible();
  const button = await loopControl(page);
  await expect(button).toBeVisible();
  await expect(button).toHaveText('Loop');
  // The copy in the menu carries the same hover-help id as the button (the tip text is set on the one on the bar).
  if (inBar) await expect(button).toHaveAttribute('data-help-tip', 'Set where the loop starts and ends');
  else await expect(button).toHaveAttribute('data-help', 'loop.menu');
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  if (inBar) {
    const lb = await button.boundingBox();
    const next = await page.locator('.write-bar .bar-nav').nth(1).boundingBox();
    expect(lb.x).toBeGreaterThan(next.x + next.width - 1);
    expect(lb.height).toBeGreaterThanOrEqual(44);
    expect(lb.width).toBeGreaterThanOrEqual(44);
  }
  // the chord row is shown once the backing is changed (EDT-027)
  await page.evaluate(() => window.App.ui.app.store.set({ backingOpen: true }));
  await expect(page.locator('.chord-row')).toBeVisible();
  await expect(ruler(page)).toBeHidden();

  await (await loopControl(page)).click();
  if (!inBar) await page.keyboard.press('Escape');
  await expect(loopButton(page)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.chord-row')).toBeHidden();
  await expect(ruler(page)).toBeVisible();
  await expect(page.locator('.loop-line')).toBeVisible();
  await expect(page.locator('.loop-line-text')).toHaveText('Loop: bar 1 step 1 to the end of the second Chorus');
  await expect(page.locator('.loop-hint')).toHaveText('Drag Start and End along the steps');
  await expect(done(page)).toHaveCount(1);
  await expect(done(page)).toHaveText('Done');
  const db = await done(page).boundingBox();
  expect(db.height).toBeGreaterThanOrEqual(44);
  // Done beside Loop on the Write bar.
  if (inBar) {
    const nb = await button.boundingBox();
    expect(Math.abs(db.y - nb.y)).toBeLessThan(4);
    expect(db.x).toBeGreaterThan(nb.x + nb.width - 1);
    expect(db.x - (nb.x + nb.width)).toBeLessThan(24);
  }
  // The ruler: "Bar 1" over the note names, 16 steps lined up with the roll's columns, 44 px tall.
  await expect(page.locator('.loop-ruler-bar')).toHaveText('Bar 1');
  await expect(steps(page)).toHaveCount(16);
  const keys = await page.locator('.roll-keys').boundingBox();
  const roll = await page.locator('.roll').boundingBox();
  const first = await steps(page).nth(0).boundingBox();
  const last = await steps(page).nth(15).boundingBox();
  expect(Math.abs(first.x - (keys.x + keys.width))).toBeLessThan(1.5);
  expect(first.height).toBeGreaterThanOrEqual(44);
  expect(last.x + last.width).toBeLessThanOrEqual(roll.x + roll.width + 1.5);
  const lane = (await page.evaluate(() => { const g = document.querySelector('.roll .roll-grid').getBoundingClientRect(); const s = window.App.ui.app.store.state.song; return g.width / s.patterns[s.positions[0]].rows; }));
  expect(Math.abs(first.width - lane)).toBeLessThan(1);
  // The note names 72 px wide, as the boards; every step and handle at least 44 px.
  expect(Math.round(keys.width)).toBe(72);
  for (let i = 0; i < 16; i++) {
    const b = await steps(page).nth(i).boundingBox();
    expect(b.width).toBeGreaterThanOrEqual(43.99);
    expect(b.height).toBeGreaterThanOrEqual(44);
  }
  for (const which of ['start', 'end']) {
    const b = await handle(page, which).boundingBox();
    expect(b.width).toBeGreaterThanOrEqual(44);
    expect(b.height).toBeGreaterThanOrEqual(44);
  }
  // The room key row gives way while the loop is set, as the chord row does.
  await expect(page.locator('.write-main .room-legend')).toBeHidden();

  await done(page).click();
  await expect(loopButton(page)).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.chord-row')).toBeVisible();
  await expect(page.locator('.write-main .room-legend')).toBeVisible();
  await expect(ruler(page)).toBeHidden();
  await expect(page.locator('.loop-line')).toBeHidden();
});

// With the time strip always shown the rows scroll (D0k, 14 December 2026): each of the board's seven rows,
// scrolled to, is wholly in view, and the roll shows at least 5 whole rows [M: 6 at 1024 x 768 and 1180 x 820].
test('sideways with the loop set: the board\'s seven note rows, G5 to A4, each wholly in view when scrolled to (tablet-42)', async ({ page }) => {
  // The board's song: A minor, notes kept in the key, Verse 1 bar 2 with A4, C5, E5 and D5; the loop from bar 2 step 5 into Chorus.
  await page.evaluate(() => {
    const core = window.App.core;
    const song = core.createSong({ title: 'Neon Harbour', rows: 32 });
    song.patterns.push(JSON.parse(JSON.stringify(song.patterns[0])));
    song.patterns[0].name = 'Verse 1';
    song.patterns[1].name = 'Chorus';
    song.patterns[0].parts = { tune: [{ row: 16, length: 3, note: 69 }, { row: 20, length: 3, note: 72 }, { row: 24, length: 3, note: 76 }, { row: 28, length: 3, note: 74 }] };
    song.patterns[1].parts = { tune: [{ row: 0, length: 4, note: 72 }] };
    song.positions = [0, 1];
    song.loopPosition = 0;
    song.loopRow = 20;
    song.key = { fifths: 0, mode: 'minor' };
    song.scaleLock = true;
    window.App.ui.app.store.setSong(song);
    window.App.ui.app.store.set({ position: 0, row: 0 });
  });
  await page.locator('.write-bar .bar-nav').nth(1).click();
  await pressLoop(page);
  await expect(ruler(page)).toBeVisible();
  const roll = await page.locator('.roll').boundingBox();
  const drums = await page.locator('.write-main .drum-grid').first().boundingBox();
  const bottom = Math.min(roll.y + roll.height, drums.y);
  expect(Math.floor(Math.min(roll.height, bottom - roll.y) / 44)).toBeGreaterThanOrEqual(5);
  const rows = [79, 77, 76, 74, 72, 71, 69];
  for (const note of rows) {
    await page.locator('.roll-keys .roll-key[data-note="' + note + '"]').evaluate((el) => el.scrollIntoView({ block: 'nearest' }));
    const key = await page.locator('.roll-keys .roll-key[data-note="' + note + '"]').boundingBox();
    expect(key, 'note ' + note).not.toBeNull();
    expect(key.y).toBeGreaterThanOrEqual(roll.y - 0.5);
    expect(key.y + key.height).toBeLessThanOrEqual(bottom + 0.5);
  }
});

test('the handles: Start on its step\'s left edge, End parked at the right edge with an arrow when it ends in another block; both slide by drag and snap to steps', async ({ page }) => {
  await pressLoop(page);
  const start = handle(page, 'start');
  const end = handle(page, 'end');
  await expect(start).toHaveText('Start');
  await expect(start).toHaveAttribute('role', 'slider');
  await expect(start).toHaveAttribute('aria-label', 'Loop starts');
  await expect(start).toHaveAttribute('data-help-tip', 'Loop starts: drag along the steps');
  await expect(end).toHaveClass(/elsewhere/);
  await expect(end).toHaveAttribute('data-help-tip', 'Loop ends in Chorus: drag it left to end the loop in this bar');
  await expect(end.locator('svg')).toHaveCount(1);
  for (const hd of [start, end]) {
    const b = await hd.boundingBox();
    expect(b.width).toBeGreaterThanOrEqual(44);
    expect(b.height).toBeGreaterThanOrEqual(44);
  }
  const sb = await start.boundingBox();
  const s0 = await steps(page).nth(0).boundingBox();
  expect(Math.abs(sb.x - s0.x)).toBeLessThan(1.5);
  const eb = await end.boundingBox();
  const s15 = await steps(page).nth(15).boundingBox();
  expect(Math.abs(eb.x + eb.width - (s15.x + s15.width))).toBeLessThan(1.5);

  // Start dragged onto step 5: the loop starts on row 4 of the first block.
  const s4 = await steps(page).nth(4).boundingBox();
  await drag(page, start, s4.x + s4.width / 2);
  expect((await loopOf(page)).start).toEqual({ position: 0, row: 4 });
  await expect(page.locator('.loop-line-text')).toHaveText('Loop: bar 1 step 5 to the end of the second Chorus');
  const sb2 = await start.boundingBox();
  expect(Math.abs(sb2.x - s4.x)).toBeLessThan(1.5);
  await expect(steps(page).nth(4)).toHaveClass(/in-loop/);
  await expect(steps(page).nth(3)).not.toHaveClass(/in-loop/);

  // End dragged into the bar, onto step 12: it ends after row 11, solid now, its right edge on step 12's.
  const s11 = await steps(page).nth(11).boundingBox();
  await drag(page, end, s11.x + s11.width / 2);
  expect((await loopOf(page)).end).toEqual({ position: 0, row: 12 });
  await expect(end).not.toHaveClass(/elsewhere/);
  await expect(end).toHaveAttribute('data-help-tip', 'Loop ends: drag along the steps');
  await expect(page.locator('.loop-line-text')).toHaveText('Loop: bar 1 step 5 to bar 1 step 12');
  const eb2 = await end.boundingBox();
  expect(Math.abs(eb2.x + eb2.width - (s11.x + s11.width))).toBeLessThan(1.5);
  // The span shaded on the roll with its edges on the loop's steps.
  const span = await page.locator('.roll .roll-loop-span').boundingBox();
  expect(Math.abs(span.x - s4.x)).toBeLessThan(1.5);
  expect(Math.abs(span.x + span.width - (s11.x + s11.width))).toBeLessThan(1.5);

  // End dragged to before Start: refused with the reason; the loop unchanged.
  const s1 = await steps(page).nth(1).boundingBox();
  await drag(page, end, s1.x + s1.width / 2);
  await expect.poll(() => page.evaluate(() => window.App.ui.app.store.state.notice)).toBe(REFUSED);
  expect((await loopOf(page)).end).toEqual({ position: 0, row: 12 });
});

test('a tap on a step moves the nearer handle; arrow keys move a handle one step', async ({ page }) => {
  await setLoop(page, [0, 4], [0, 12]);
  await pressLoop(page);
  await steps(page).nth(2).click();
  expect((await loopOf(page)).start).toEqual({ position: 0, row: 2 });
  await steps(page).nth(13).click();
  expect((await loopOf(page)).end).toEqual({ position: 0, row: 14 });
  await handle(page, 'start').focus();
  await page.keyboard.press('ArrowRight');
  expect((await loopOf(page)).start).toEqual({ position: 0, row: 3 });
  await expect(handle(page, 'start')).toHaveAttribute('aria-valuetext', 'bar 1 step 4');
  await handle(page, 'end').focus();
  await page.keyboard.press('ArrowLeft');
  expect((await loopOf(page)).end).toEqual({ position: 0, row: 13 });
  await expect(page.locator('.loop-line-text')).toHaveText('Loop: bar 1 step 4 to bar 1 step 13');
});

test('the bar arrows move the ruler with the roll; a start in an earlier block waits at the left edge; two blocks of one name are told apart', async ({ page }) => {
  await setLoop(page, [0, 0], [1, null]);
  await page.evaluate(() => window.App.ui.app.store.set({ position: 1, row: 0 }));
  await pressLoop(page);
  await expect(page.locator('.loop-ruler-bar')).toHaveText('Bar 1');
  await expect(page.locator('.loop-line-text')).toHaveText('Loop: the start of Verse 1 to bar 2 step 16');
  const start = handle(page, 'start');
  await expect(start).toHaveClass(/elsewhere/);
  await expect(start).toHaveAttribute('data-help-tip', 'Loop starts in Verse 1: drag it right to start the loop in this bar');
  // The ruler is drawn again just after Loop is pressed: both places are read in one go, until they agree.
  await expect.poll(() => page.evaluate(() => {
    const h = document.querySelector('.loop-ruler .loop-handle.start');
    const s = document.querySelector('.loop-ruler .loop-ruler-step');
    return h && s ? Math.abs(h.getBoundingClientRect().left - s.getBoundingClientRect().left) : null;
  }), { message: 'the Start handle waits at the left edge' }).toBeLessThan(1.5);
  await page.locator('.write-bar .bar-nav').nth(1).click();
  await expect(page.locator('.loop-ruler-bar')).toHaveText('Bar 2');
  await expect(steps(page).nth(0)).toHaveText('1');
  await expect(handle(page, 'end')).not.toHaveClass(/elsewhere/);
  // The end on the second Chorus: named by its order.
  await setLoop(page, [0, 0], [3, null]);
  await expect(page.locator('.loop-line-text')).toHaveText('Loop: the start of Verse 1 to the end of the second Chorus');
  await setLoop(page, [3, 0], [3, null]);
  await page.evaluate(() => window.App.ui.app.store.set({ position: 0, row: 0 }));
  await expect(page.locator('.loop-line-text')).toHaveText('Loop: the start of the second Chorus to the end of the second Chorus');
  // A start waiting at the right edge says drag it left; places inside other blocks name the block.
  await expect(handle(page, 'start')).toHaveAttribute('data-help-tip', 'Loop starts in Chorus: drag it left to start the loop in this bar');
  await setLoop(page, [1, 4], [2, 12]);
  await expect(page.locator('.loop-line-text')).toHaveText('Loop: bar 1 step 5 of the first Chorus to bar 1 step 12 of Bridge');
  // An end waiting at the left edge says drag it right.
  await page.evaluate(() => window.App.ui.app.store.set({ position: 3, row: 0 }));
  await expect(handle(page, 'end')).toHaveAttribute('data-help-tip', 'Loop ends in Bridge: drag it right to end the loop in this bar');
});

// ---- the loop in Pro's layouts on a tablet
async function hold(page, locator, then) {
  await locator.scrollIntoViewIfNeeded();
  const b = await locator.boundingBox();
  const client = await page.context().newCDPSession(page);
  const point = [{ x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2) }];
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point });
  await page.waitForTimeout(800);
  try { await then(); } finally { await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
}
async function toPro(page, layout) {
  await page.evaluate((l) => window.App.ui.app.store.set({ view: 'pro', proLayout: l, position: 0, row: 0 }), layout);
  await page.evaluate(() => window.App.load('pro'));
  await page.waitForFunction(() => window.App.loaded('pro'));
}

for (const layout of ['standard', 'classic']) {
  test(`Pro ${layout}: rows stay 28 px; the Pro bar's More sets the loop at the cursor row; a refused end is said; the row numbers are no loop target`, async ({ page }) => {
    await toPro(page, layout);
    const num = page.locator('.tracker .tracker-num').nth(4);
    await expect(num).toBeVisible();
    expect(Math.round((await page.locator('.tracker-row').first().boundingBox()).height)).toBe(28);
    // A long press on a row number opens no loop menu on touch.
    await hold(page, num, async () => {
      await expect(page.getByRole('menuitem', { name: /Loop/ })).toHaveCount(0);
    });
    await page.keyboard.press('Escape');
    const more = page.locator('.editor-pro .toolbar [data-help="fold.more"]');
    const pick = async (row, name) => {
      await page.evaluate((r) => window.App.ui.app.store.set({ row: r }), row);
      await more.click();
      const item = page.getByRole('menuitem', { name });
      await expect(item).toBeVisible();
      const b = await item.boundingBox();
      expect(b.height).toBeGreaterThanOrEqual(44);
      await expect(item).toHaveAttribute('data-help-tip', name === 'Loop starts here' ? 'Set the loop to start at the cursor row' : 'Set the loop to end after the cursor row');
      await item.click();
    };
    await pick(4, 'Loop starts here');
    expect((await loopOf(page)).start).toEqual({ position: 0, row: 4 });
    await expect(page.locator('.tracker .tracker-num').nth(4)).toHaveClass(/loop-start/);
    await pick(9, 'Loop ends here');
    expect((await loopOf(page)).end).toEqual({ position: 0, row: 10 });
    await expect(page.locator('.tracker .tracker-num').nth(9)).toHaveClass(/loop-end/);
    // An end before the start: refused, and why.
    await pick(1, 'Loop ends here');
    await expect.poll(() => page.evaluate(() => window.App.ui.app.store.state.notice)).toBe(REFUSED);
    expect((await loopOf(page)).end).toEqual({ position: 0, row: 10 });
  });
}

test('Pro Timeline: the loop bar\'s ends are 44 px wide and 44 px tall to touch, and drag to bar lines', async ({ page }) => {
  await toPro(page, 'timeline');
  const loop = page.locator('.timeline-loop');
  await expect(loop).toBeVisible();
  const end = page.locator('.timeline-loop-end');
  const eb = await end.boundingBox();
  expect(eb.width).toBeGreaterThanOrEqual(44);
  expect(eb.height).toBeGreaterThanOrEqual(44);
  const sb = await page.locator('.timeline-loop-start').boundingBox();
  expect(sb.width).toBeGreaterThanOrEqual(44);
  expect(sb.height).toBeGreaterThanOrEqual(44);
  const nums = page.locator('.timeline-ruler .timeline-bar-number');
  const barW = (await nums.nth(1).boundingBox()).x - (await nums.nth(0).boundingBox()).x;
  // Bring the end into view: the song is eight bars.
  const before = await loopOf(page);
  expect(before.end).toEqual({ position: 3, row: 32 });
  await end.scrollIntoViewIfNeeded();
  const b = await end.boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2 - barW, b.y + b.height / 2, { steps: 4 });
  await page.mouse.move(b.x + b.width / 2 - barW * 2, b.y + b.height / 2, { steps: 4 });
  await page.mouse.up();
  expect((await loopOf(page)).end).toEqual({ position: 2, row: 32 });
});
