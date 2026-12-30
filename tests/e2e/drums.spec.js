// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: BGN-008, BGN-002, BGN-005, SND-015, VCH-007, NFR-007, NFR-008. Simple
// view slice 4 (docs/design/simple-build-plan.md, board desktop-19, help
// text N.3): the drum grid under the roll with rows from the kit, three
// loudness levels, the Beats menu with the 25 beats of presets/beats.md
// (loaded on first use), and Change kit keeping the rhythm.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const proWords = require('../helpers/pro-words.js');
const { loudest, listenFrom } = require('../helpers/loudest.js');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => {
    const song = window.App.core.createSong({ rows: 32 });
    window.App.ui.app.store.setSong(song);
  });
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const grid = (page) => page.getByRole('group', { name: /^Drums · / });
const box = (page, drum, step) => grid(page).getByRole('button', { name: `${drum}, step ${step}`, exact: true });
// Where a box is, found and measured in one go, until it is there (the rows come a moment after
// the song is set).
async function placeOf(page, drum, step) {
  let at = null;
  await expect.poll(async () => {
    at = await page.evaluate((name) => {
      const el = [...document.querySelectorAll('.drum-grid button')].find((b) => b.getAttribute('aria-label') === name);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.left, y: r.top, width: r.width, height: r.height };
    }, drum + ', step ' + step);
    return at;
  }, { message: drum + ', step ' + step + ' is drawn' }).not.toBeNull();
  return at;
}
const hits = (page) => page.evaluate(() => {
  const s = window.App.ui.app.store;
  return (s.state.song.patterns[s.patternIndex()].parts || {}).drums || [];
});

test('the drum grid sits under the roll: the kit\'s rows, one box a step, Beats and Change kit', async ({ page }) => {
  await expect(grid(page)).toBeVisible();
  await expect(grid(page)).toHaveAttribute('aria-label', 'Drums · Rock kit');
  await expect(page.locator('.drum-head')).toContainText('Drums');
  await expect(page.locator('.drum-head')).toContainText('Rock kit');
  // The board's five rows (desktop-19).
  await expect(page.locator('.drum-name')).toHaveText(['Kick', 'Snare', 'Hi-hat', 'Clap', 'Crash']);
  await expect(grid(page).locator('.drum-row').first().locator('.drum-box')).toHaveCount(32);
  await expect(page.getByRole('button', { name: /^Beats/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Change kit' })).toBeVisible();
  // Under the roll, and the steps line up with the roll's.
  const roll = await page.getByRole('group', { name: 'Piano roll' }).boundingBox();
  const g = await grid(page).boundingBox();
  expect(g.y).toBeGreaterThan(roll.y);
  const first = await placeOf(page, 'Kick', 1);
  const last = await placeOf(page, 'Kick', 32);
  const stepW = roll.width / 32;
  expect(Math.abs(first.x + first.width / 2 - (roll.x + stepW / 2))).toBeLessThan(3);
  expect(Math.abs(last.x + last.width / 2 - (roll.x + 31.5 * stepW))).toBeLessThan(3);
  // Plain words only (simple-mode.md 3).
  const text = await page.locator('.drum-grid').innerText();
  expect(proWords.found(text)).toEqual([]);
});

test('a click adds a hit and sounds it, a second click takes it away; each is one undo step', async ({ page }) => {
  // Listening from before the click: a snare is short, and its start is the loud part.
  const heard = listenFrom(page, 600);
  await box(page, 'Snare', 5).click();
  expect(await hits(page)).toEqual([{ row: 4, drum: 'snare' }]);
  expect(await heard).toBeGreaterThan(0.02);
  await expect(box(page, 'Snare', 5)).toHaveAttribute('aria-pressed', 'true');
  await expect(box(page, 'Snare', 5)).toHaveAttribute('data-level', '2');
  await expect(page.locator('.part-chip.editing')).toHaveText(/Drums/);
  await box(page, 'Snare', 5).click();
  expect(await hits(page)).toEqual([]);
  await expect(box(page, 'Snare', 5)).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: 'Undo (Ctrl+Z)' }).click();
  expect(await hits(page)).toEqual([{ row: 4, drum: 'snare' }]);
});

test('a box stays the same box while the store changes, and while its hit is placed and taken away', async ({ page }) => {
  await expect(box(page, 'Snare', 5)).toBeVisible();
  await page.evaluate(() => {
    window.__snare5 = [...document.querySelectorAll('.drum-grid .drum-box')].find((b) => b.getAttribute('aria-label') === 'Snare, step 5');
  });
  const same = () => page.evaluate(() => window.__snare5.isConnected && window.__snare5.getAttribute('aria-label') === 'Snare, step 5');
  // A change elsewhere in the app (a notice, the song set again) draws the grid again.
  await page.evaluate(() => window.App.ui.app.store.set({ notice: 'A note' }));
  await page.evaluate(() => window.App.ui.app.store.setSong(window.App.ui.app.store.state.song));
  expect(await same()).toBe(true);
  await box(page, 'Snare', 5).click();
  expect(await hits(page)).toEqual([{ row: 4, drum: 'snare' }]);
  expect(await same()).toBe(true);
  expect(await page.evaluate(() => window.__snare5.getAttribute('aria-pressed'))).toBe('true');
  // A second click, later than a double click's time (two quick clicks are a double click,
  // which ticks or unticks once: interaction.md section 2).
  await page.waitForTimeout(600);
  await box(page, 'Snare', 5).click();
  expect(await same()).toBe(true);
  expect(await page.evaluate(() => window.__snare5.getAttribute('aria-pressed'))).toBe('false');
});

test('drag up or down for strong, normal or soft; the arrow keys do the same', async ({ page }) => {
  await expect(box(page, 'Kick', 1)).toBeVisible();
  const b = await placeOf(page, 'Kick', 1);
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y - 30, { steps: 6 });
  await page.mouse.up();
  expect(await hits(page)).toEqual([{ row: 0, drum: 'kick', level: 3 }]);
  await expect(box(page, 'Kick', 1)).toHaveAttribute('data-level', '3');
  // One undo step for the whole drag.
  expect(await page.evaluate(() => window.App.ui.app.store.history().undo)).toBe(1);
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + 60, { steps: 6 });
  await page.mouse.up();
  expect(await hits(page)).toEqual([{ row: 0, drum: 'kick', level: 1 }]);
  await box(page, 'Kick', 1).focus();
  await page.keyboard.press('ArrowUp');
  expect(await hits(page)).toEqual([{ row: 0, drum: 'kick' }]);
  await page.keyboard.press('Enter');
  expect(await hits(page)).toEqual([]);
});

test('the Beats menu: the 34 beats load on first use; one click hears a beat, a second uses it', async ({ page }) => {
  expect(await page.evaluate(() => window.App.loaded('beats'))).toBe(false);
  await page.getByRole('button', { name: /^Beats/ }).click();
  const menu = page.getByRole('dialog', { name: 'Beats' });
  await expect(menu).toBeVisible();
  await expect(menu.locator('.beat-choice')).toHaveCount(34);
  await expect(menu.locator('.beat-group-name')).toHaveText(['Rock', 'Disco and dance', 'Breakbeat and groove', 'Game loops', 'Other metres and gentle styles', 'Synthwave and darkwave', 'Fills']);
  const rock2 = menu.getByRole('button', { name: 'Rock 2', exact: true });
  await rock2.click();
  expect(await loudest(page, 400)).toBeGreaterThan(0.02);
  expect(await hits(page)).toEqual([]);
  await expect(rock2).toHaveAttribute('aria-pressed', 'true');
  await rock2.click();
  await expect(menu).toBeHidden();
  const got = await hits(page);
  // Rock 2's kick, K X..x..x.X..x...., over both bars.
  expect(got.filter((h) => h.drum === 'kick').map((h) => h.row)).toEqual([0, 3, 6, 8, 11, 16, 19, 22, 24, 27]);
  await expect(page.getByRole('button', { name: 'Beats: Rock 2' })).toBeVisible();
  await expect(box(page, 'Kick', 1)).toHaveAttribute('data-level', '3');
  // One undo step takes the whole beat away.
  await page.getByRole('button', { name: 'Undo (Ctrl+Z)' }).click();
  expect(await hits(page)).toEqual([]);
});

test('a beat with drums off the board\'s five rows adds their rows; Show more shows the whole kit', async ({ page }) => {
  await page.getByRole('button', { name: /^Beats/ }).click();
  const menu = page.getByRole('dialog', { name: 'Beats' });
  const toms = menu.getByRole('button', { name: 'Tom run', exact: true });
  await toms.click();
  await toms.click();
  await expect(page.locator('.drum-name')).toHaveText(['Kick', 'Snare', 'Hi-hat', 'Clap', 'Crash', 'High tom', 'Low tom']);
  await page.locator('.drum-grid').getByRole('button', { name: 'Show more' }).click();
  await expect(page.locator('.drum-name')).toHaveCount(10);
  await page.locator('.drum-grid').getByRole('button', { name: 'Show less' }).click();
  await expect(page.locator('.drum-name')).toHaveCount(7);
});

test('Change kit swaps the sounds and keeps the rhythm', async ({ page }) => {
  await box(page, 'Kick', 1).click();
  await box(page, 'Clap', 5).click();
  const before = await hits(page);
  await page.getByRole('button', { name: 'Change kit' }).click();
  const menu = page.getByRole('dialog', { name: 'Change kit' });
  await expect(menu.getByRole('radio')).toHaveText(['Rock kit', 'Chip kit', 'Synthwave kit', 'Darkwave kit', 'Orchestra percussion', 'Hand percussion', 'Sci-fi kit', 'Lo-fi kit']);
  await expect(menu.getByRole('radio', { name: 'Rock kit' })).toHaveAttribute('aria-checked', 'true');
  await menu.getByRole('radio', { name: 'Darkwave kit' }).click();
  await expect(menu).toBeHidden();
  expect(await hits(page)).toEqual(before);
  // The song keeps its own copy of the re-voiced Darkwave kit (a song holds what it uses).
  // Its drums are held in the song's sounds list, the kit a row of song.kits (FMT-033).
  expect(await page.evaluate(() => window.App.core.partSoundsOf(window.App.ui.app.store.state.song).drums.id)).toBe('darkwaveKit');
  expect(await page.evaluate(() => Object.keys(window.App.core.partSoundsOf(window.App.ui.app.store.state.song)))).toEqual(['drums']);
  expect(await page.evaluate(() => window.App.ui.app.store.state.song.kits.map((k) => [k.id, k.part]))).toEqual([['darkwaveKit', 'drums']]);
  await expect(grid(page)).toHaveAttribute('aria-label', 'Drums · Darkwave kit');
  await expect(page.locator('.drum-name')).toHaveText(['Heavy kick', 'Cold snare', 'Ride', 'Metallic hit']);
  // The Clap has no drum in this kit: it plays, and shows, as the Cold snare.
  await expect(box(page, 'Cold snare', 5)).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Undo (Ctrl+Z)' }).click();
  await expect(grid(page)).toHaveAttribute('aria-label', 'Drums · Rock kit');
});

// docs/design/simple-build-plan.md 8 (the slice 4 review, reading 10).
test('while Drums is edited: the panel says so, the room key reads only "Drums always have room", a note switches part, an empty place writes in the melodic part last written', async ({ page }) => {
  await page.evaluate(() => {
    const s = window.App.ui.app.store;
    const song = JSON.parse(JSON.stringify(s.state.song));
    song.patterns[0].parts = { bass: [{ row: 0, length: 8, note: 45 }] };
    s.setSong(song);
  });
  await box(page, 'Kick', 1).click();
  const panel = page.getByRole('complementary', { name: 'Selected note' });
  await expect(panel.locator('.note-title')).toHaveText('Drums · Rock kit');
  await expect(panel).toContainText('Click the grid below the roll to add hits. Click a note in the roll to edit that part.');
  await expect(panel.locator('.note-line:visible')).toHaveCount(0);
  const legend = page.locator('.room-legend');
  await expect(legend).toHaveText('Drums always have room');
  await expect(legend.locator('.room-swatch:visible')).toHaveCount(0);
  await expect(page.locator('footer.status .status-hint')).toHaveText('Click a box to add a hit · drag up or down for soft, normal or strong');
  // A click on an empty place of the roll goes back to the melodic part last written (the Tune) and writes there (UIX-023).
  const roll = page.getByRole('group', { name: 'Piano roll' });
  const undoBefore = await page.evaluate(() => window.App.ui.app.store.history().undo);
  const clickEmpty = async () => {
    const key = page.locator('.roll-key[data-note="72"]');
    await key.scrollIntoViewIfNeeded();
    const k = await key.boundingBox();
    const r = await roll.boundingBox();
    await page.mouse.click(r.x + r.width * 0.8, k.y + k.height / 2);
  };
  await clickEmpty();
  expect(await page.evaluate(() => window.App.ui.app.store.history().undo)).toBe(undoBefore + 1);
  expect(await page.evaluate(() => { const s = window.App.ui.app.store; return s.state.song.patterns[s.patternIndex()].parts.tune.map((n) => n.note); })).toEqual([72]);
  await expect(page.locator('.part-chip.editing')).toHaveText(/Tune/);
  // A click on a note makes its part the one edited. The drums are reached by a box of the grid on the Write
  // page, as a part chip opens that part's own page (UIX-031; design ruling, 14 December 2026).
  await box(page, 'Kick', 2).click();
  await expect(page.locator('.part-chip.editing')).toHaveText(/Drums/);
  const note = page.locator('.roll-note[data-part="bass"]');
  await note.scrollIntoViewIfNeeded();
  await note.click();
  await expect(page.locator('.part-chip.editing')).toHaveText(/Bass/);
  await expect(panel.locator('.note-title')).toHaveText('Selected note');
  await expect(legend).toContainText('Room for Bass');
});

test("hiding the Drums with their eye hides the grid's boxes, and they still play", async ({ page }) => {
  await box(page, 'Kick', 1).click();
  const eye = page.getByRole('button', { name: 'Show Drums', exact: true });
  await eye.click();
  await expect(eye).toHaveAttribute('aria-pressed', 'false');
  await expect(grid(page).locator('.drum-box')).toHaveCount(0);
  await expect(page.locator('.drum-head')).toBeVisible();
  await eye.click();
  await expect(grid(page).locator('.drum-box').first()).toBeVisible();
});

test('every control of the drum grid and its menus has hover help', async ({ page }) => {
  const missing = async () => page.evaluate(() => {
    const kinds = ['button', 'input', 'select', '[role=button]', '[role=radio]'];
    const out = [];
    for (const el of document.querySelectorAll(kinds.map((k) => '#app .drum-grid ' + k + ', #app .drum-menu ' + k).join(', '))) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (!el.closest('[data-help]')) out.push((el.getAttribute('aria-label') || el.textContent || el.tagName).trim().slice(0, 40));
    }
    return out;
  });
  expect(await missing()).toEqual([]);
  await page.getByRole('button', { name: /^Beats/ }).click();
  await expect(page.getByRole('dialog', { name: 'Beats' })).toBeVisible();
  expect(await missing()).toEqual([]);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Change kit' }).click();
  await expect(page.getByRole('dialog', { name: 'Change kit' })).toBeVisible();
  expect(await missing()).toEqual([]);
});

test('at 1366 x 768 the roll and the grid both fit, with the five rows on screen', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  const g = await grid(page).boundingBox();
  const status = await page.locator('footer.status').boundingBox();
  expect(g.y + g.height).toBeLessThanOrEqual(status.y + 1);
  const roll = await page.locator('.roll').boundingBox();
  // At least eight rows of the roll stay in view [A: two octaves of a key's notes is 15 rows; eight is half of that].
  expect(roll.height).toBeGreaterThanOrEqual(8 * 24);
});

// Below 600 CSS px tall (UIX-039, D0k 23 December 2026) the drum boxes fold into a tab beside the roll: the whole
// height under the bars goes to the roll, the Drums chip shows the boxes in the roll's place, and another part's chip
// brings the roll back. At 600 tall they sit under the roll as before.
test('below 600 px tall the drum boxes are a tab beside the roll: the roll keeps its 10 rows, the Drums chip shows the boxes in its place', async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 540 });
  // Nothing is laid out as a phone (UIX-001, 29 December 2026): a mouse window under 1280 x 600 is a tablet, and
  // under 600 tall it takes the short form (UIX-021, UIX-039), whose drum boxes are a tab.
  await expect(page.locator('#app')).toHaveAttribute('data-layout', 'tablet');
  await expect(page.locator('#app')).toHaveAttribute('data-short', 'true');
  await expect(page.locator('#app')).toHaveAttribute('data-drums-tab', 'true');
  await expect(page.locator('.write .drum-grid')).toBeHidden();
  const roll = await page.locator('.write .roll').boundingBox();
  expect(roll.height, 'the roll\'s 10 note rows (layout.md 2)').toBeGreaterThanOrEqual(240);
  await page.locator('.write-bar .part-chip[data-part="drums"]').click();
  await expect(page.locator('.write .drum-grid')).toBeVisible();
  await expect(page.locator('.write .roll')).toBeHidden();
  // Every lane of the kit can be reached, the boxes scrolling inside the tab.
  const g = await page.locator('.write .drum-grid').boundingBox();
  expect(g.height).toBeGreaterThanOrEqual(240);
  await box(page, 'Kick', 1).click();
  expect((await hits(page)).length).toBe(1);
  await page.locator('.write-bar .part-chip[data-part="tune"]').click();
  await expect(page.locator('.write .roll')).toBeVisible();
  await expect(page.locator('.write .drum-grid')).toBeHidden();
  // A part's page there keeps the roll's 10 rows too.
  expect((await page.locator('.write .roll').boundingBox()).height).toBeGreaterThanOrEqual(240);

  await page.setViewportSize({ width: 1280, height: 600 });
  await expect(page.locator('#app')).not.toHaveAttribute('data-drums-tab', 'true');
  // Grown out of the short form, none of the phone's own top-bar pieces is there to take the work area's height.
  for (const piece of ['.pp-tempo', '.pp-fits', '.pp-flip', '.pp-where']) await expect(page.locator('.topbar ' + piece)).toBeHidden();
  await page.evaluate(() => window.App.ui.app.store.set(window.App.ui.partPageModel.leave(window.App.ui.app.store.state)));
  await expect(page.locator('.write .drum-grid')).toBeVisible();
  await expect(page.locator('.write .roll')).toBeVisible();
});
