// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-025, UIX-026, UIX-024, UIX-023. Channel heads, grid order, room bars and the Classic
// layout with the virtual channel in the Pro grid (docs/design/pro-grid.md sections 8 and 9;
// boards desktop-56, desktop-57, tablet-35, tablet-36): every head shows its letter, its side from
// the song's spread (changed at once with it) and its instrument; extra columns carry their
// channel's bracket; Chip order or As heard on the toolbar, the View menu and command search; a
// room bar under each head; the Layout switch shows Timeline, Classic and
// Standard; Classic adds the virtual channel D with open and blocked places and each note's
// landing channel, worked out again on every change; switching keeps cursor and selection and
// never stops playback. Review pictures at the boards' sizes go to capture-out/review/classic/.
'use strict';
const path = require('path');
const { test, expect } = require('../helpers/clean-page.js');
const { PLATFORM } = require('../helpers/e2e-sets.js');
const { startInPro } = require('../helpers/start-in-pro.js');
const { choice, clickChoice } = require('../helpers/toolbar-choice.js');

startInPro(test);

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

async function open(page) {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
}
const heads = (page) => page.locator('.tracker .tracker-ch');
const state = (page, key) => page.evaluate((k) => window.App.ui.app.store.state[k], key);

// The board's song: A holds a bass on every bar, C a beat every other row, B a lead now and then;
// D notes every four rows; row 04 has A, B and C all sounding.
async function boardSong(page) {
  await page.evaluate(() => {
    const App = window.App;
    App.ui.app.store.edit((sg) => {
      const held = (n, s) => ({ note: n, sample: s, volume: 15 });
      sg.samples[0].name = 'Buzz bass';
      sg.samples.push({ name: 'Lead square', loop: 0, frames: [{ tone: true, noise: false, env: false, volume: 13, pitch: 0, noiseOffset: 0, volumeSlide: 0 }] }); window.App.core.storeInstruments(sg);
      sg.samples.push({ name: 'Kit', loop: 3, frames: [15, 12, 8, 0].map((v) => ({ tone: true, noise: true, env: false, volume: v, pitch: 0, noiseOffset: 0, volumeSlide: 0 })) }); window.App.core.storeInstruments(sg);
      sg.samples.push({ name: 'Echo lead', loop: 0, frames: [{ tone: true, noise: false, env: false, volume: 11, pitch: 0, noiseOffset: 0, volumeSlide: 0 }] }); window.App.core.storeInstruments(sg);
      const p = sg.patterns[sg.positions[0]];
      for (let r = 0; r < p.rows; r += 8) p.channels['1A'][r] = held(33, 0);
      for (let r = 0; r < p.rows; r += 8) { p.channels['1B'][r] = held(57, 1); p.channels['1B'][r + 2] = { note: 'off' }; }
      for (let r = 1; r < p.rows; r += 2) p.channels['1C'][r] = held(69, 2);
      for (let r = 4; r < p.rows; r += 8) { p.channels['1B'][r] = held(64, 1); p.channels['1B'][r + 1] = { note: 'off' }; p.channels['1C'][r] = held(62, 2); }
      const d = App.core.ensureVirtualList(p);
      for (let r = 3; r < p.rows; r += 4) d[r] = held(57 + (r % 7), 3);
      return true;
    }, null);
  });
}

test('every channel head shows letter, side from the spread and instrument; the side follows the spread at once', async ({ page }) => {
  await open(page);
  await boardSong(page);
  await expect(heads(page).nth(0)).toContainText('A');
  await expect(heads(page).nth(0)).toContainText('Left');
  await expect(heads(page).nth(1)).toContainText('Right');
  await expect(heads(page).nth(2)).toContainText('Centre');
  await expect(heads(page).nth(1)).toContainText('Lead square');
  await page.evaluate(() => window.App.ui.app.store.edit((s) => { s.target.stereo = 'ABC'; return true; }, null));
  await expect(heads(page).nth(1)).toContainText('Centre');
  await expect(heads(page).nth(2)).toContainText('Right');
  await expect(page.locator('.toolbar .spread-note')).toContainText('ABC');
});

test('extra columns sit under their channel\'s bracket', async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.App.ui.app.store.edit((s) => window.App.core.addColumn(s, 0), null));
  await expect(heads(page)).toHaveCount(4);
  await expect(heads(page).nth(0)).toHaveAttribute('data-bracket', 'A');
  await expect(heads(page).nth(1)).toHaveAttribute('data-bracket', 'A');
});

test('As heard puts the columns left to right as the spread plays them, on the toolbar, the View menu and command search', async ({ page }) => {
  await open(page);
  const x = (n) => heads(page).nth(n).evaluate((el) => el.getBoundingClientRect().left);
  expect(await x(1)).toBeLessThan(await x(2));
  await clickChoice(page, '[data-order="heard"]');
  expect(await state(page, 'gridOrder')).toBe('heard');
  // ACB: A, C, B: C (head 2) now left of B (head 1)
  expect(await x(2)).toBeLessThan(await x(1));
  // the cursor walks the columns as drawn: right from A goes to C
  await page.evaluate(() => window.App.ui.app.store.set({ channel: 0, field: 'effect' }));
  await page.locator('.tracker').focus();
  await page.keyboard.press('ArrowRight');
  expect(await state(page, 'channel')).toBe(2);
  // command search (built from the View menu's own table) finds the order
  await page.keyboard.press('Control+k');
  await page.keyboard.type('chip order');
  const row = page.locator('.palette-row', { hasText: 'Order: Chip order' });
  await expect(row).toBeVisible();
  await row.click();
  expect(await state(page, 'gridOrder')).toBe('chip');
});

test('a room bar under every head, one mark a row, worked out again on every change', async ({ page }) => {
  await open(page);
  await boardSong(page);
  const bar = page.locator('.tracker-room[data-channel="0"] .room-mark');
  await expect(bar).toHaveCount(await page.evaluate(() => window.App.ui.app.store.pattern().rows));
  await expect(bar.nth(0)).toHaveAttribute('data-kind', 'own');
  // row 03: the virtual channel's note lands on B
  await expect(page.locator('.tracker-room[data-channel="1"] .room-mark').nth(3)).toHaveAttribute('data-kind', 'virtual');
  await expect(page.locator('.tracker-room[data-channel="1"] .room-mark').nth(2)).toHaveAttribute('data-kind', 'free');
  await page.evaluate(() => window.App.ui.app.store.edit((s) => { s.patterns[s.positions[0]].channels['1B'][2] = { note: 60, sample: 0, volume: 15 }; return true; }, null));
  await expect(page.locator('.tracker-room[data-channel="1"] .room-mark').nth(2)).toHaveAttribute('data-kind', 'own');
});

test('the Layout switch: Timeline offered; Classic shows hex, chip order and the virtual channel with open, blocked and landing places', async ({ page }) => {
  await open(page);
  await boardSong(page);
  const layouts = page.locator('.toolbar [data-layout]');
  await expect(layouts).toHaveText(['Timeline', 'Classic', 'Standard']);
  // Timeline is built now (timeline-layout.spec.js): offered, not disabled.
  await expect(await choice(page, '[data-layout="timeline"]')).not.toHaveAttribute('aria-disabled', 'true');
  // The song has virtual notes, so D shows in Standard too; Classic is the layout for it.
  await clickChoice(page, '[data-layout="classic"]');
  expect(await state(page, 'proLayout')).toBe('classic');
  expect(await state(page, 'radix')).toBe('hex');
  await expect(await choice(page, '[data-order="heard"]')).toHaveAttribute('aria-disabled', 'true');
  const d = page.locator('.tracker-ch-virtual');
  await expect(d).toContainText('Virtual');
  await expect(d).toContainText(/Open \d+ . blocked \d+/);
  // row 04: A, B and C all sound -> blocked, with the reason on hover
  const blocked = page.locator('#cell-4-3');
  await expect(blocked).toHaveAttribute('data-place', 'blocked');
  await expect(blocked).toHaveAttribute('data-help-tip', /A, B, C all sound/);
  // a note on row 03 lands on B (A and C sound there)
  const lands = page.locator('#cell-3-3');
  await expect(lands).toHaveAttribute('data-place', 'lands');
  await expect(lands).toHaveAttribute('data-lands', 'B');
  await expect(lands).toContainText('-> B');
  // an empty open row names a free channel
  await expect(page.locator('#cell-2-3')).toHaveAttribute('data-place', 'open');
  await expect(page.locator('#cell-2-3')).toContainText('free');
  // a note typed on a blocked row is refused, with the reason
  await page.evaluate(() => window.App.ui.app.store.set({ editMode: true, row: 4, channel: 3, field: 'note', step: 0 }));
  await page.locator('.tracker').focus();
  await page.keyboard.press('q');
  expect(await page.evaluate(() => (window.App.ui.app.store.pattern().channels.v1 || [])[4])).toBe(null);
  // after a change, the landing is worked out again: B takes a note on row 03, so D's note moves or blocks
  await page.evaluate(() => window.App.ui.app.store.edit((s) => { s.patterns[s.positions[0]].channels['1B'][3] = { note: 60, sample: 0, volume: 15 }; return true; }, null));
  await expect(page.locator('#cell-3-3')).not.toHaveAttribute('data-lands', 'B');
});

test('switching layout keeps the cursor and the chosen rows, never stops playback, and is remembered', PLATFORM, async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.App.ui.app.store.set({ row: 5, channel: 1, anchor: { row: 2, channel: 0 } }));
  // With a selection, Play plays its rows once (here 4 rows, under half a second); Repeat keeps
  // it going, so only a switch that stopped playback could stop it.
  await page.evaluate(() => window.App.ui.app.store.set({ loop: true }));
  await page.evaluate(() => window.App.ui.app.transport.toggle());
  await expect.poll(() => state(page, 'playing')).toBe(true);
  await clickChoice(page, '[data-layout="classic"]');
  expect(await state(page, 'playing')).toBe(true);
  expect(await state(page, 'row')).toBe(5);
  expect(await state(page, 'channel')).toBe(1);
  expect(await state(page, 'anchor')).toEqual({ row: 2, channel: 0 });
  await page.evaluate(() => window.App.ui.app.transport.toggle());
  await page.reload();
  await page.evaluate(() => window.App.ui.app.ready);
  expect(await state(page, 'proLayout')).toBe('classic');
});

// ---- fixes against the boards: room bar drawn, nothing clipped, the room card, the status line, tablet heads
async function classic(page, width, height) {
  await page.setViewportSize({ width, height });
  await open(page);
  await boardSong(page);
  await page.evaluate(() => window.App.ui.chooseLayout(window.App.ui.app.store, 'classic'));
  await expect(page.locator('.tracker-ch-virtual')).toBeVisible();
}
const box = (loc) => loc.evaluate((el) => { const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; });

test('the room bar is drawn under each head, 6 px tall, a visible mark for every row, below the head text', async ({ page }) => {
  await classic(page, 1440, 900);
  const rows = await page.evaluate(() => window.App.ui.app.store.pattern().rows);
  for (const ch of ['0', '1', '2', 'virtual']) {
    const bar = page.locator('.tracker-room[data-channel="' + ch + '"]');
    const b = await box(bar);
    expect(b.h).toBeGreaterThanOrEqual(5.5);
    expect(b.h).toBeLessThanOrEqual(6.5);
    const marks = await bar.locator('.room-mark').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().width));
    expect(marks).toHaveLength(rows);
    expect(Math.min(...marks)).toBeGreaterThan(0);
    const head = await box(bar.locator('xpath=..'));
    expect(b.t).toBeGreaterThanOrEqual(head.t);
    expect(b.b).toBeLessThanOrEqual(head.b + 0.5);
    const name = await box(bar.locator('xpath=..').locator('.tracker-ch-name'));
    expect(b.t).toBeGreaterThanOrEqual(name.b - 0.5);
  }
});

test('the D head and its cells are not clipped: the open and blocked line, "no room" and "C free" fit', async ({ page }) => {
  for (const [w, h] of [[1440, 900], [1024, 768]]) {
    await classic(page, w, h);
    const head = await box(page.locator('.tracker-ch-virtual'));
    const count = page.locator('.tracker-ch-virtual .tracker-ch-count');
    const c = await box(count);
    expect(c.r).toBeLessThanOrEqual(head.r);
    expect(c.l).toBeGreaterThanOrEqual(head.l);
    expect(await count.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    for (const id of ['#cell-0-3', '#cell-2-3', '#cell-3-3', '#cell-4-3']) {
      const cell = page.locator(id);
      const label = cell.locator('.f-lands');
      const cb = await box(cell), lb = await box(label);
      expect(lb.l, id + ' at ' + w).toBeGreaterThanOrEqual(cb.l);
      expect(lb.r, id + ' at ' + w).toBeLessThanOrEqual(cb.r - 2);
      expect(await label.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), id + ' at ' + w).toBe(true);
    }
  }
});

test('the D head has Mute and Solo as the boards: each sets what is heard of the virtual channel, pressed shown, a second click lets go', async ({ page }) => {
  // One page, two sizes: a second page load would meet the restore offer.
  await classic(page, 1440, 900);
  for (const [w, h] of [[1440, 900], [1024, 768]]) {
    await page.setViewportSize({ width: w, height: h });
    const head = page.locator('.tracker-ch-virtual');
    const mute = head.locator('button.listen-mute');
    const solo = head.locator('button.listen-solo');
    await expect(mute).toBeVisible();
    await expect(solo).toBeVisible();
    await expect(mute).toHaveAttribute('aria-label', 'Mute D');
    const hb = await box(head), mb = await box(mute), sb = await box(solo);
    expect(mb.l).toBeGreaterThanOrEqual(hb.l);
    expect(sb.r).toBeLessThanOrEqual(hb.r);
    await mute.click({ timeout: 3000 });
    expect(await state(page, 'virtualListening')).toBe('mute');
    await expect(mute).toHaveAttribute('aria-pressed', 'true');
    await solo.click();
    expect(await state(page, 'virtualListening')).toBe('solo');
    await expect(solo).toHaveAttribute('aria-pressed', 'true');
    await expect(mute).toHaveAttribute('aria-pressed', 'false');
    await solo.click();
    expect(await state(page, 'virtualListening')).toBe('none');
    await expect(solo).toHaveAttribute('aria-pressed', 'false');
  }
});

test('both ways in every layout: bar.beat beside position, pattern and row; bpm beside speed', async ({ page }) => {
  await classic(page, 1440, 900);
  const pos = page.locator('.readout.position .readout-value');
  for (const layout of ['classic', 'standard', 'timeline']) {
    await page.evaluate((l) => window.App.ui.chooseLayout(window.App.ui.app.store, l), layout);
    await page.evaluate(() => window.App.ui.app.store.set({ position: 0, row: 0 }));
    await expect(pos, layout).toHaveText(/^Bar 1\.1\s+00 · P00 · 00$/);
    await page.evaluate(() => window.App.ui.app.store.set({ row: 12 }));
    await expect(pos, layout).toHaveText(/^Bar 1\.4\s+00 · P00 · 0C$/);
    // Speed then Tempo, side by side.
    const speed = await box(page.locator('.readout.speed')), tempo = await box(page.locator('.readout.tempo'));
    expect(tempo.l - speed.r, layout).toBeLessThan(16);
    expect(Math.abs(tempo.t - speed.t), layout).toBeLessThan(1);
    await expect(page.locator('.readout.tempo .readout-value'), layout).toHaveText(/\d+ bpm/);
  }
});

test('the inspector shows the room card for a virtual row: where it lands, why, open rows, notes on A B C, blocked rows, Hear it and Hear B alone', async ({ page }) => {
  await classic(page, 1440, 900);
  const card = page.locator('.room-card');
  await expect(card).toBeHidden();
  await page.evaluate(() => window.App.ui.app.store.set({ row: 4, channel: 3, field: 'note' }));
  await expect(card).toBeVisible();
  await expect(card).toContainText('Room for the virtual channel');
  await expect(card).toContainText('A, B and C all sound');
  const room = await page.evaluate(() => window.App.core.virtualRoom(window.App.ui.app.store.state.song, window.App.ui.app.store.patternIndex()));
  await expect(card.locator('.room-open')).toHaveText(room.open + ' of ' + room.rows.length);
  await expect(card.locator('.room-notes')).toHaveText(room.notes.slice(0, 3).join(', '));
  await expect(card.locator('.room-blocked')).toContainText('04');
  // a blocked row has nothing to hear alone
  await expect(card.locator('button')).toHaveText(['Hear it']);
  // a row with a note shows where it lands, in the cell card
  await page.evaluate(() => window.App.ui.app.store.set({ row: 3, channel: 3, field: 'note' }));
  await expect(page.locator('.inspector .lands-line')).toContainText('B');
  await expect(card.locator('button')).toHaveText(['Hear it', 'Hear B alone']);
  // Hear B alone solos the channel it lands on
  await card.locator('button').nth(1).click();
  expect(await page.evaluate(() => window.App.ui.app.store.state.listening.solo[1])).toBe(true);
  await page.evaluate(() => window.App.ui.app.transport.stop && window.App.ui.app.transport.stop());
  // a real channel: no room card
  await page.evaluate(() => window.App.ui.app.store.set({ row: 3, channel: 0, field: 'note' }));
  await expect(card).toBeHidden();
});

test('the status bar says what Classic is, with the order', async ({ page }) => {
  await classic(page, 1440, 900);
  const hint = page.locator('.status-hint');
  await expect(hint).toHaveText('Classic layout · Chip order · the virtual channel shows where an extra sound can go and which channel it lands on');
  await clickChoice(page, '[data-layout="standard"]');
  await expect(hint).not.toContainText('Classic layout');
});

test('tablet heads take one line as board desktop-193: letter, side, instrument and listen buttons together, the room bar under; a cut instrument keeps its full name in the hover card', async ({ page }) => {
  for (const [w, h] of [[1024, 768]]) {
    await classic(page, w, h);
    expect(await page.evaluate(() => document.getElementById('app').dataset.layout)).toBe('tablet');
    const head = page.locator('.tracker-ch[data-channel="1"]');
    const name = await box(head.locator('.tracker-ch-name'));
    const sub = head.locator('.tracker-ch-sub');
    const sb = await box(sub);
    const btn = await box(head.locator('.listen-mute'));
    const bar = await box(head.locator('.tracker-room'));
    expect(btn.t, w + ' buttons on the name line').toBeLessThan(name.b);
    expect(sb.t, w + ' instrument on the name line').toBeLessThan(name.b);
    expect(bar.t, w + ' bar under the line').toBeGreaterThanOrEqual(Math.max(name.b, sb.b, btn.b) - 1);
    // The name shortens with an ellipsis where it must; the head's hover card has it whole.
    await expect(sub).toHaveCSS('text-overflow', 'ellipsis');
    await expect(sub).toHaveText('Lead square');
    expect(await head.getAttribute('data-help-tip'), w + ' full name in the hover card').toBe('Lead square');
  }
});

// D0k, 23 December 2026 (UIX-039): on a tablet the virtual channel's open and blocked count sits beside its letter,
// left of the listen buttons, not on a line of its own, so the D head is as tall as A, B and C and Classic shows 8
// rows at 1024 x 768 (boards tablet-35 and tablet-36 as changed).
test('on a tablet the D head\'s count sits beside its letter, left of the buttons; the head is as tall as the others; 8 rows show at 1024 x 768', async ({ page }) => {
  await classic(page, 1024, 768);
  const d = page.locator('.tracker-ch-virtual');
  const name = await box(d.locator('.tracker-ch-name'));
  const count = await box(d.locator('.tracker-ch-count'));
  const btn = await box(d.locator('.tracker-ch-buttons'));
  const bar = await box(d.locator('.tracker-room'));
  await expect(d.locator('.tracker-ch-count')).toHaveText(/^Open \d+ \u00b7 blocked \d+$/);
  expect(count.r, 'left of the buttons').toBeLessThanOrEqual(btn.l + 0.5);
  expect(count.l, 'beside the letter').toBeLessThan(name.r + 1);
  expect(count.t, 'within the buttons\' line').toBeGreaterThanOrEqual(btn.t - 0.5);
  expect(count.b, 'within the buttons\' line').toBeLessThanOrEqual(btn.b + 0.5);
  expect(bar.t, 'the room bar under the line').toBeGreaterThanOrEqual(Math.max(name.b, count.b, btn.b) - 1);
  // The count is whole, never cut (scroll and client sizes are whole pixels, so 1 px is rounding).
  expect(await d.locator('.tracker-ch-count').evaluate((el) => el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1)).toBe(true);
  const a = await box(page.locator('.tracker-ch[data-channel="0"]'));
  const dh = await box(d);
  expect(Math.abs(dh.h - a.h)).toBeLessThanOrEqual(0.5);
  // Rows wholly in sight under the head.
  const rows = await page.evaluate(() => {
    const t = document.querySelector('.tracker');
    const box = t.getBoundingClientRect();
    const top = t.querySelector('.tracker-head').getBoundingClientRect().bottom;
    return [...t.querySelectorAll('.tracker-row')].filter((r) => { const q = r.getBoundingClientRect(); return q.top >= top - 0.5 && q.bottom <= box.bottom + 0.5; }).length;
  });
  expect(rows).toBeGreaterThanOrEqual(8);
});

test('review pictures: Classic in chip order, As heard, tablet sideways', async ({ page }, testInfo) => {
  const out = path.join(__dirname, '..', '..', 'capture-out', 'review', 'classic');
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await boardSong(page);
  await page.evaluate(() => window.App.ui.chooseLayout(window.App.ui.app.store, 'classic'));
  // the boards' state: the dock folded, the cursor on the virtual channel's row 05
  await page.evaluate(() => window.App.ui.app.store.set({ panels: { bottom: 'collapsed' }, row: 5, channel: 3, field: 'note' }));
  // The pointer off the grid, so no hover card covers what the board shows.
  await page.mouse.move(1438, 898);
  await page.screenshot({ path: path.join(out, testInfo.project.name + '-desktop-56-classic-chip-order.png') });
  await page.evaluate(() => { const s = window.App.ui.app.store; window.App.ui.chooseLayout(s, 'standard'); window.App.ui.chooseOrder(s, 'heard'); });
  await page.screenshot({ path: path.join(out, testInfo.project.name + '-desktop-57-as-heard.png') });
  await page.evaluate(() => { const s = window.App.ui.app.store; window.App.ui.chooseOrder(s, 'chip'); window.App.ui.chooseLayout(s, 'classic'); });
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.screenshot({ path: path.join(out, testInfo.project.name + '-tablet-35-classic.png') });
});
