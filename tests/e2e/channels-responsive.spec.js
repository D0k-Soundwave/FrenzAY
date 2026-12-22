// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-027, UIX-024. The chip channel every roll shows (boards desktop-66, phone-45, desktop-67 and
// desktop-68; docs/design/mockups README "Channels shown in every roll"): each part chip and track head
// shows the channel its part plays on, letter and side, from the planner for the block on screen; a note
// the planner plays on another channel than its part's carries that channel; the marks follow the planner
// live. Review pictures go to capture-out/review/design/channels/.
'use strict';
const path = require('node:path');
const { test, expect } = require('../helpers/clean-page.js');
const { reviewDir } = require('../helpers/review-dir.js');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

// The "neon-drive" example with the Drums first and the Tune last in the planner's order: the planner then
// plays some of the Tune's notes on another channel than most of them (an example found by probing the planner).
async function openMixed(page, order) {
  await page.evaluate(async (o) => {
    const App = window.App;
    const def = App.presets.songs.examples.filter((x) => x.id === 'neon-drive')[0];
    const song = App.ui.startModel.buildSong(def);
    if (o) song.planner = { order: o };
    const store = App.ui.app.store;
    store.setSong(song);
    store.set({ start: false, position: 0, part: 'tune' });
    store.set({ position: Math.max(0, store.state.song.positions.indexOf(2)) });
  }, order || null);
}
const chip = (page, part) => page.locator(`.write-bar .part-chip[data-part="${part}"]`);
const channelOf = (page, part) => chip(page, part).locator('.chip-channel').textContent();

test('Simple Write: each part chip shows its channel from the planner, letter and side', async ({ page }) => {
  await openMixed(page, null);
  // The chips drop the side, then the letter, only where the Write bar has no room for them (layout.md 3.1; at
  // 1440 x 900 they need 1505 px in 1127 [M: 22 December 2026]). The full chip is read where the bar holds it: the window at 1920 x 1080,
  // where nothing compacts (write-bar-fold.spec.js checks the compacted chips at every size).
  if (await page.locator('.write-bar.fold-letter, .write-bar.fold-dot').count()) {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await expect(page.locator('.write-bar.fold-editing')).toHaveCount(0);
  }
  const want = await page.evaluate(() => {
    const App = window.App, s = App.ui.app.store;
    const m = App.ui.channelModel.forBlock(s.state.song, s.patternIndex());
    const out = {};
    ['tune', 'chords', 'bass', 'drums'].forEach((p) => { out[p] = App.ui.channelModel.text(s.state.song, m.part(p)); });
    return out;
  });
  for (const part of ['tune', 'chords', 'bass', 'drums']) {
    await expect(chip(page, part).locator('.chip-channel')).toBeVisible();
    expect((await channelOf(page, part)).trim()).toBe(want[part]);
    expect(want[part]).toMatch(/^[ABC] \u00b7 (Left|Centre|Right)$/);
  }
  // The sides are the song's spread (ACB: A left, B right, C centre).
  expect(want.tune).toBe('A \u00b7 Left');
  // The track heads carry it too: the chord track's letter and the drum grid's pill.
  await expect(page.locator('.chord-label-channel').first()).toHaveText(/^[ABC]$/);
  await page.locator('.part-chip[data-part="drums"]').click();
  await expect(page.locator('.drum-channel').first()).toHaveText(want.drums);
});

test('Simple Write: a chip says the same thing in its hover text as the help text gives', async ({ page }) => {
  await openMixed(page, null);
  const title = await chip(page, 'tune').locator('.chip-channel').getAttribute('data-help-tip');
  expect(title).toBe('This part plays on the chip\u2019s channel A, heard on the left.');
});

test('Simple Write: the channel marks follow the planner live (UIX-024): a new part order moves the chips and puts a mark on re-placed notes', async ({ page }) => {
  await openMixed(page, null);
  await expect(page.locator('.roll-note-channel')).toHaveCount(0);
  const before = await channelOf(page, 'chords');
  await page.evaluate(() => {
    const store = window.App.ui.app.store;
    const song = JSON.parse(JSON.stringify(store.state.song));
    song.planner = { order: ['drums', 'bass', 'chords', 'tune'] };
    store.setSong(song);
    store.set({ position: Math.max(0, song.positions.indexOf(2)) });
  });
  // The same block, planned in another order: the chips answer without a reload.
  await expect.poll(async () => (await channelOf(page, 'chords')).trim()).not.toBe(before.trim());
  // Every mark on the roll names a channel that is not its part's chip channel, with its words in the hover text.
  const marks = await page.locator('.roll-note-channel').evaluateAll((els) => els.map((e) => ({
    text: e.textContent, title: e.getAttribute('data-help-tip'), part: e.closest('.roll-note').dataset.part,
    chip: document.querySelector(`.write-bar .part-chip[data-part="${e.closest('.roll-note').dataset.part}"] .chip-channel`).textContent
  })));
  expect(marks.length).toBeGreaterThan(0);
  for (const m of marks) {
    expect(m.text.charAt(0)).not.toBe(m.chip.charAt(0));
    expect(m.title).toMatch(/^Played on channel [ABC] \((Left|Centre|Right)\): .* moved it here so every note is heard\.$/);
  }
});

test('Simple Write: review pictures of the channels (boards desktop-66 and phone-45)', async ({ page }, testInfo) => {
  await openMixed(page, ['drums', 'bass', 'chords', 'tune']);
  const layout = await page.evaluate(() => document.getElementById('app').dataset.layout);
  await page.screenshot({ path: path.join(reviewDir(), 'channels', `simple-write-${layout}-${testInfo.project.name}.png`) });
});

test('Simple Write: nothing in a chip is clipped or off screen, and a phone chip stays 44 px tall', async ({ page }) => {
  await openMixed(page, null);
  const layout = await page.evaluate(() => document.getElementById('app').dataset.layout);
  const vw = await page.evaluate(() => window.innerWidth);
  for (const part of ['tune', 'chords', 'bass', 'drums']) {
    const box = await chip(page, part).boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    // The tablet's chip row scrolls sideways by design (tablet.css); the phone's fits the screen.
    if (layout === 'phone') expect(box.x + box.width).toBeLessThanOrEqual(vw + 0.5);
    if (layout === 'phone') expect(box.height).toBeGreaterThanOrEqual(43.5);
    const clipped = await chip(page, part).evaluate((el) => el.scrollWidth > el.clientWidth + 1);
    expect(clipped, part).toBe(false);
  }
  if (layout === 'phone') {
    // Board phone-45: the channel is a second line under the part's name.
    const name = await chip(page, 'tune').locator('.chip-name').boundingBox();
    const ch = await chip(page, 'tune').locator('.chip-channel').boundingBox();
    expect(ch.y).toBeGreaterThanOrEqual(name.y + name.height - 1);
  }
});
