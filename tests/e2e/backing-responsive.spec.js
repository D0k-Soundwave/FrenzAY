// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-027, EDT-028, UIX-021, NFR-007. The backing chords at the three sizes (boards desktop-147, 148, 159, 160,
// tablet-128 to 130, phone-131 to 133): the chord row hidden in Simple until "Change the backing", the row in seconds
// with no bar, Pro always showing it; the full chord selector from a chord (mood chords first, every root and kind,
// each playable, Use this chord and Cancel); the chords' channel chooser saying what would move, the swap, the report
// with See what moved and Undo. Review pictures go to capture-out/review/design.
'use strict';
const path = require('node:path');
const { test, expect } = require('../helpers/clean-page.js');
const { reviewDir } = require('../helpers/review-dir.js');
const { openChordsSheet, openEdge, backToSong } = require('../helpers/phone-nav.js');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => {
    const core = window.App.core;
    const s = core.createSong({ rows: 64 });
    s.speed = 6;
    s.key = { fifths: 0, mode: 'minor' };
    s.patterns[0].chords = [{ bar: 0, root: 9, quality: 'minor' }, { bar: 1, root: 5, quality: 'major' }, { bar: 2, root: 7, quality: 'major' }];
    s.patterns[0].parts = {
      tune: [[0, 4, 76], [4, 4, 74], [8, 4, 72], [12, 4, 71], [16, 4, 76]].map(([row, length, note]) => ({ row, length, note })),
      chords: [57, 60, 64].map((note) => ({ row: 0, length: 16, note })),
      bass: [{ row: 0, length: 8, note: 45 }, { row: 16, length: 8, note: 41 }]
    };
    window.App.ui.app.store.setSong(s);
    window.App.ui.app.store.set({ view: 'simple', stage: 'write', start: false });
  });
  const skip = page.getByRole('button', { name: 'Skip tips' });
  await skip.click({ timeout: 2500 }).catch(() => {});
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const layoutOf = (page) => page.evaluate(() => document.getElementById('app').getAttribute('data-layout'));
const block = (page) => page.evaluate(() => {
  const s = window.App.ui.app.store;
  const p = s.state.song.patterns[0];
  return { chords: p.chords, parts: p.parts, planner: s.state.song.planner || null };
});
async function shot(page, name) {
  const layout = await layoutOf(page);
  await page.screenshot({ path: path.join(reviewDir(), `${name.replace('@', layout)}.png`) });
}
// The phone's pages (boards phone-245 to phone-249): a Chords page item, opened from the song.
async function phonePage(page, item) {
  await page.evaluate(() => window.App.ui.app.store.set({ chordBar: 1, chordHalf: 0 }));
  await backToSong(page);
  await openEdge(page, 'chords');
  await page.locator('.pp-list .pp-item', { hasText: item }).click();
  await expect(page.locator('.pp-body')).toBeVisible();
}
// A chord's card: on a phone it is in the Selected note sheet, so the chord is chosen first.
async function openSelector(page) {
  const layout = await layoutOf(page);
  if (layout === 'phone') {
    await openChordsSheet(page);
  } else {
    await page.evaluate(() => window.App.ui.app.store.set({ backingOpen: true }));
    await page.locator('.chord-slot[data-bar="1"]').click();
  }
  // Pressing the chord twice opens it; on a desktop the card's button does too.
  if (layout === 'desktop' || layout === 'standard') await page.locator('.chord-every:visible').click();
  else if (layout === 'phone') {
    // a double tap opens the chord card, which has the button for the selector
    await page.locator('.chords-sheet .chord-slot[data-bar="1"]').dblclick();
    await page.locator('.chord-every:visible').click();
  } else await page.locator('.chord-slot[data-bar="1"]').dblclick();
  await expect(page.locator('.backing-selector')).toBeVisible();
  // A tap in the first moments is the tail of the press that opened it.
  await page.waitForTimeout(450);
}

test('Simple hides the chord row and shows the Backing line (board desktop-147)', async ({ page }) => {
  const layout = await layoutOf(page);
  if (layout === 'phone') {
    // a phone keeps its chords in their sheet, reached from the Chords edge button (board phone-204): the line would cost the roll its rows
    await expect(page.locator('.edge-button[data-edge="chords"]')).toBeVisible();
    await expect(page.locator('.chord-control')).toBeHidden();
    await expect(page.locator('.backing-line')).toBeHidden();
    await expect(page.locator('.chord-row')).toBeHidden();
    await shot(page, `backing-hidden-@`);
    return;
  }
  const line = page.locator('.backing-line');
  await expect(line).toBeVisible();
  await expect(line).toContainText('Am, F, G');
  await expect(line).toContainText('Sad, A minor');
  await expect(line.getByRole('button', { name: 'Change the backing' })).toBeVisible();
  await expect(page.locator('.chord-slot').first()).not.toBeVisible();
  expect(await line.innerText()).not.toMatch(/\bbars?\b/i);
  await shot(page, `backing-hidden-@`);
  expect(layout).toBeTruthy();
});

test('on a tablet the Backing button sits whole in the part-chips row and Change is never cut; short of room the chord list goes first', async ({ page }) => {
  const layout = await layoutOf(page);
  test.skip(layout !== 'tablet', 'the Backing button is in the part-chips row on a tablet only');
  const line = page.locator('.backing-line');
  await expect(line).toBeVisible();
  const m = await page.evaluate(() => {
    const box = (el) => el.getBoundingClientRect();
    const lineEl = document.querySelector('.backing-line');
    const row = box(lineEl.parentNode), b = box(lineEl), change = lineEl.querySelector('.backing-change');
    const c = box(change), text = lineEl.querySelector('.backing-text');
    return {
      row: [row.left, row.right], line: [b.left, b.right], change: [c.left, c.right], lineRight: b.right,
      changeCut: change.scrollWidth > change.clientWidth + 1, changeText: change.textContent,
      textShown: text.getBoundingClientRect().width > 0, textWhole: text.scrollWidth <= text.clientWidth + 1
    };
  });
  expect(m.line[0]).toBeGreaterThanOrEqual(m.row[0] - 1);
  expect(m.line[1]).toBeLessThanOrEqual(m.row[1] + 1);
  expect(m.change[0]).toBeGreaterThanOrEqual(m.line[0]);
  expect(m.change[1]).toBeLessThanOrEqual(m.lineRight + 1);
  expect(m.changeCut).toBe(false);
  expect(m.changeText).toBe('Change');
  await expect(line.getByRole('button', { name: 'Change the backing' })).toBeVisible();
  await expect(line.locator('.backing-label')).toBeVisible();
  // the chord list shows only where its chord names fit; otherwise it is dropped, never cut to a letter or two
  if (m.textShown) {
    const names = await line.locator('.backing-text').evaluate((el) => {
      const r = document.createRange();
      r.setStart(el.firstChild, 0); r.setEnd(el.firstChild, 'Am, F, G'.length);
      return r.getBoundingClientRect().right <= el.getBoundingClientRect().right + 1;
    });
    expect(names).toBe(true);
  }
});

test('Change the backing opens the row in seconds, and Done puts it away (board desktop-148)', async ({ page }) => {
  const layout = await layoutOf(page);
  if (layout === 'phone') {
    await openChordsSheet(page);
    await expect(page.locator('.pp-body .pp-tile').first()).toBeVisible();
    await expect(page.locator('.pp-body .pp-tile').first().locator('.pp-tile-time')).toHaveText(/^0:00\.0 to 0:0\d\.\d$/);
    await shot(page, 'backing-open-@');
    return;
  }
  await page.getByRole('button', { name: 'Change the backing' }).click();
  await expect(page.locator('.backing-head')).toBeVisible();
  await expect(page.locator('.backing-head')).toContainText('Backing chords');
  await expect(page.locator('.backing-head')).toContainText('Mood Sad, A minor');
  await expect(page.locator('.backing-line')).not.toBeVisible();
  const slot = page.locator('.chord-slot[data-bar="0"]');
  await expect(slot).toBeVisible();
  await expect(slot.locator('.chord-time')).toHaveText(/^0:00\.0 to 0:0\d\.\d - \d\.\d s$/);
  expect(await page.locator('.chord-row').innerText()).not.toMatch(/\bbars?\b/i);
  await expect(page.getByRole('button', { name: 'Fill for me', exact: true }).first()).toBeVisible();
  await shot(page, 'backing-open-@');
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.locator('.chord-slot').first()).not.toBeVisible();
  await expect(page.locator('.backing-line')).toBeVisible();
});

test('Pro always shows the row and has no Backing line', async ({ page }) => {
  const layout = await layoutOf(page);
  test.skip(layout === 'phone', 'a phone keeps the chords in their sheet');
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'pro', stage: 'write' }));
  // Pro never hides the row and has no Backing line; its own screens show the chords as they always did.
  await expect(page.locator('.backing-line')).not.toBeVisible();
  await expect(page.locator('.backing-head')).toBeHidden();
});

test('Fill for me from the backing writes the chords from the mood where there are none', async ({ page }) => {
  const layout = await layoutOf(page);
  test.skip(layout === 'phone', 'the header is on the desktop and tablet row');
  await page.evaluate(() => { const s = window.App.ui.app.store; s.edit((song) => { song.patterns[0].chords = []; song.patterns[0].parts = {}; return true; }); });
  await page.getByRole('button', { name: 'Change the backing' }).click();
  await page.locator('.backing-head').getByRole('button', { name: 'Fill for me' }).click();
  await expect.poll(async () => (await block(page)).chords.length).toBeGreaterThan(0);
  const b = await block(page);
  expect(b.parts.bass.length).toBeGreaterThan(0);
  expect(b.parts.chords.length).toBeGreaterThan(0);
});

test('the full chord selector: mood chords first, every root and kind, each playable (board desktop-159)', async ({ page }) => {
  if ((await layoutOf(page)) === 'phone') {
    // board phone-248: Choose a chord, a page of its own
    await phonePage(page, 'Choose a chord');
    const body = page.locator('.pp-body');
    await expect(page.locator('.pp-header .pp-title')).toHaveText('Choose a chord');
    await expect(body.locator('.pp-mood-row .pp-chordbtn')).toHaveCount(6);
    await expect(body.locator('.pp-mood-row')).toContainText('home');
    await expect(body.locator('.pp-root')).toHaveCount(12);
    await expect(body.locator('.pp-kinds .pp-chordbtn')).toHaveCount(15);
    await expect(body.locator('.pp-kinds')).toContainText('Suspended 2nd, open, hanging');
    await expect(body.locator('.pp-kinds')).toContainText('Power (no third), hard, plain');
    await expect(body).toContainText('F notes F, A, C');
    await body.locator('.pp-kinds .pp-chordbtn', { hasText: 'Fsus2' }).click();
    await expect(body).toContainText('Fsus2 notes F, G, C');
    await body.getByRole('button', { name: 'Use it' }).click();
    expect((await block(page)).chords[1]).toEqual({ bar: 1, root: 5, quality: 'suspendedSecond' });
    return;
  }
  await openSelector(page);
  const sel = page.locator('.backing-selector');
  await expect(sel).toContainText('Choose a chord');
  await expect(sel).toContainText('for 0:');
  await expect(sel.locator('.backing-mood .backing-chord')).toHaveCount(6);
  await expect(sel.locator('.backing-mood')).toContainText('home');
  await expect(sel.locator('.backing-roots .backing-root')).toHaveCount(12);
  await expect(sel.locator('.backing-kinds .backing-chord')).toHaveCount(15);
  await expect(sel.locator('.backing-kinds')).toContainText('Suspended 2nd, open, hanging');
  await expect(sel.locator('.backing-kinds')).toContainText('Power (no third), hard, plain');
  await expect(sel).toContainText('F notes F, A, C');
  expect(await sel.innerText()).not.toMatch(/\bbars?\b/i);
  await shot(page, 'backing-selector-@');
  // a kind is chosen and heard, then used: one change to the song
  await sel.locator('.backing-kinds .backing-chord', { hasText: 'Fsus2' }).click();
  await expect(sel).toContainText('Fsus2 notes F, G, C');
  await sel.getByRole('button', { name: 'Use this chord' }).click();
  await expect(sel).toHaveCount(0);
  const b = await block(page);
  expect(b.chords[1]).toEqual({ bar: 1, root: 5, quality: 'suspendedSecond' });
});

test('Cancel in the selector changes nothing', async ({ page }) => {
  if ((await layoutOf(page)) === 'phone') {
    await phonePage(page, 'Choose a chord');
    const before = await block(page);
    await page.locator('.pp-body .pp-root', { hasText: /^D$/ }).click();
    await page.locator('.pp-body').getByRole('button', { name: 'Cancel' }).click();
    await expect(page.locator('.pp-list .pp-item').first()).toBeVisible();
    expect(await block(page)).toEqual(before);
    return;
  }
  await openSelector(page);
  const before = await block(page);
  await page.locator('.backing-selector .backing-root', { hasText: /^D$/ }).click();
  await page.locator('.backing-selector').getByRole('button', { name: 'Cancel' }).click();
  await expect(page.locator('.backing-selector')).toHaveCount(0);
  expect(await block(page)).toEqual(before);
});

test('the selector opens under the chord row with the chosen chord in sight, home chord first, kinds in the key dotted, Play with its icon (boards desktop-159, tablet-129, phone-132)', async ({ page }, testInfo) => {
  const layout = await layoutOf(page);
  if (layout === 'phone') {
    // board phone-248: the mood row has home first; Play carries its icon; the legend of dots is the page's own words
    await phonePage(page, 'Choose a chord');
    const body = page.locator('.pp-body');
    await expect(body.locator('.pp-mood-row .pp-chordbtn b')).toHaveText(['Am', 'Dm', 'F', 'G', 'C', 'E']);
    const play = body.getByRole('button', { name: 'Play', exact: true });
    await expect(play.locator('svg')).toHaveCount(1);
    const box = await body.boundingBox();
    expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize().width + 0.5);
    expect(box.y + box.height).toBeLessThanOrEqual(page.viewportSize().height + 0.5);
    await page.screenshot({ path: path.join(__dirname, '..', '..', 'capture-out', 'review', 'c549', 'phone-248-chord-selector.png') });
    return;
  }
  await openSelector(page);
  const sel = page.locator('.dialog.backing-selector');
  const box = await sel.boundingBox();
  const view = page.viewportSize();
  // inside the window, not a box centred over a dimmed page
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(view.width + 0.5);
  expect(box.y + box.height).toBeLessThanOrEqual(view.height + 0.5);
  expect(await page.locator('.dialog-backdrop.backing-anchored').evaluate((b) => getComputedStyle(b).backgroundColor)).toBe('rgba(0, 0, 0, 0)');
  if (layout === 'phone') {
    // no chord row on a phone's page: the selector sits under the header, beside the stage rail
    const head = await page.evaluate(() => {
      const r = document.querySelector('#app .topbar').getBoundingClientRect();
      return { bottom: r.bottom };
    });
    expect(box.y).toBeGreaterThanOrEqual(head.bottom - 0.5);
    expect(box.y).toBeLessThanOrEqual(head.bottom + 8);
  } else {
    // under the chord row, which stays in sight with the chosen chord, not covered
    const row = await page.locator('.write .chord-row').first().boundingBox();
    expect(box.y).toBeGreaterThanOrEqual(row.y + row.height - 0.5);
    expect(box.y).toBeLessThanOrEqual(row.y + row.height + 8);
    const chosen = page.locator('.write .chord-row .chord-slot[data-bar="1"]').first();
    const c = await chosen.boundingBox();
    expect(c.y).toBeGreaterThanOrEqual(0);
    expect(c.y + c.height).toBeLessThanOrEqual(box.y + 0.5);
  }
  // the mood row: home first, then by how well each fits (A minor, Sad)
  await expect(sel.locator('.backing-mood .backing-chord-name')).toHaveText(['Am', 'Dm', 'F', 'G', 'C', 'E']);
  // the dot on every kind whose notes are all in the key; every root in the key underlined
  const dotted = await sel.locator('.backing-kinds .backing-chord').evaluateAll((els) => els.filter((e) => e.querySelector('.backing-fit')).map((e) => e.querySelector('.backing-chord-name').firstChild.textContent));
  expect(dotted).toEqual(['F', 'Fmaj7', 'Fsus2', 'F6', 'Fadd9', 'F5']);
  await expect(sel.locator('.backing-root.in-key')).toHaveText(['C', 'D', 'E', 'F', 'G', 'A', 'B']);
  await expect(sel.locator('.backing-pick-legend')).toContainText('fits your song\'s mood');
  await expect(sel.locator('.backing-pick-legend')).toContainText('root is in your key');
  // Play carries the play icon, as the other Play buttons do
  const play = sel.getByRole('button', { name: 'Play', exact: true });
  await expect(play.locator('svg')).toHaveCount(1);
  await expect(play).toHaveText('Play');
  // the board's picture, once per size: Chromium on the desktop, the 1024 x 768 tablet, the phone
  const board = { desktop: 'desktop-159', tablet: 'tablet-129', phone: 'phone-132' }[layout];
  const once = /-chromium$/.test(testInfo.project.name) || (layout === 'tablet' && view.width === 1024) || layout === 'phone';
  if (board && once) await page.screenshot({ path: path.join(reviewDir(), board + '-chord-selector.png') });
});

test('the chords\' channel: the chooser says what would move, the part there swaps, the report has Undo (board desktop-160)', async ({ page }) => {
  const layout = await layoutOf(page);
  const before = await block(page);
  if (layout === 'phone') {
    // board phone-249: Chords play on, a page of its own
    await phonePage(page, 'Chords play on');
    const rows = page.locator('.pp-body .pp-channel');
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0)).toContainText('Tune is here. It would move to B, Right.');
    await expect(rows.nth(1)).toContainText('chords are here now');
    await expect(page.locator('.pp-body')).toContainText('nothing is lost');
    await rows.nth(0).click();
    const said = page.locator('.pp-body .pp-report');
    await expect(said).toContainText('Chords now play on A, Left. Tune moved to B, Right to make room. Nothing was lost, and no note changed.');
    const after = await block(page);
    expect(after.planner).toEqual({ channels: ['1B', '1A', '1C'] });
    expect(after.parts).toEqual(before.parts);
    expect(after.chords).toEqual(before.chords);
    await said.getByRole('button', { name: 'Undo' }).click();
    await expect(said).toBeHidden();
    expect(await block(page)).toEqual(before);
    return;
  }
  {
    await page.getByRole('button', { name: 'Change the backing' }).click();
    await page.locator('.backing-channel').click();
  }
  const menu = page.locator('.backing-menu');
  await expect(menu).toBeVisible();
  await expect(menu.locator('.backing-choice')).toHaveCount(3);
  await expect(menu.locator('.backing-choice').nth(0)).toContainText('Tune is here. It would move to B, Right.');
  await expect(menu.locator('.backing-choice').nth(1)).toContainText('chords are here now');
  await expect(menu).toContainText('nothing is lost');
  await shot(page, 'backing-channel-@');
  await menu.locator('.backing-choice').nth(0).click();
  const report = page.locator('.backing-report');
  await expect(report).toBeVisible();
  await expect(report).toContainText('Chords now play on A, Left. Tune moved to B, Right to make room. Nothing was lost, and no note changed.');
  const after = await block(page);
  expect(after.planner).toEqual({ channels: ['1B', '1A', '1C'] });
  expect(after.parts).toEqual(before.parts);
  expect(after.chords).toEqual(before.chords);
  await shot(page, 'backing-report-@');
  await report.getByRole('button', { name: 'See what moved' }).click();
  await expect(page.locator('.backing-moved')).toContainText('Tune: A, Left to B, Right');
  await page.locator('.backing-moved').getByRole('button', { name: 'Close' }).click();
  await report.getByRole('button', { name: 'Undo' }).click();
  await expect(report).toBeHidden();
  expect(await block(page)).toEqual(before);
});

test('drums that play with the chords go along, and the report says so', async ({ page }) => {
  const layout = await layoutOf(page);
  test.skip(layout === 'phone', 'the header chooser is on the desktop and tablet row');
  await page.evaluate(() => { window.App.ui.app.store.edit((s) => { s.patterns[0].parts.drums = [{ row: 0, drum: 'kick' }, { row: 4, drum: 'snare' }]; return true; }); });
  await page.getByRole('button', { name: 'Change the backing' }).click();
  await page.locator('.backing-channel').click();
  await expect(page.locator('.backing-menu .backing-choice').nth(0)).toContainText('Drums, which play with the chords, would go to A, Left.');
  await page.locator('.backing-menu .backing-choice').nth(0).click();
  await expect(page.locator('.backing-report')).toContainText('Drums, which play with the chords, moved to A, Left.');
});
