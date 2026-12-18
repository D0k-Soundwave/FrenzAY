// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-003. Right click in the editing views (desktop; the long press on touch is in
// long-press-tablet-phone.spec.js). An item the design gives a menu opens that menu on a right click:
//
//   view              item                 the design's menu                                   where the design gives it
//   Simple Song       a block              earlier, later, more, fewer, copy, rename, loop      simple-mode.md 2.3
//                                          start and end, Change tempo here, take out
//   Pro Timeline      a clip               the block's menu (a clip is a block)                 pro-grid.md 9, "One thing, three names"
//   Pro grid          a cell               Copy, Paste, Change instrument, Add effect           docs/14 section 2
//   Pro grid          a channel head       Add a column, Remove column                          pro-grid.md 7 (extra columns)
//   Pro grid          a row number         Loop starts here, Loop ends here                     import-export.md 11
//   Pro order list    a position           Loop starts here, Loop ends here                     import-export.md 11
//   Pro Arrange       a box                Open in Write, Duplicate, Make unique copy, Delete    help text (arrange.menu.*), canvas 6
//   My sounds         a sound              Use for, Rename, Save this sound..., Remove           my-sounds.md 5 ("its menu")
//
// Every other item has no menu in the design and none is made; but the browser's own menu never shows
// over an editing view (a text box keeps it, for its own copy and paste).
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { startInPro } = require('../helpers/start-in-pro.js');

startInPro(test);

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  test.skip(await page.evaluate(() => document.getElementById('app').dataset.layout) !== 'desktop', 'desktop layout only');
  await page.evaluate(() => {
    const core = window.App.core;
    const song = core.createSong({ title: 'Menus', rows: 16 });
    for (let i = 1; i < 3; i++) song.patterns.push(JSON.parse(JSON.stringify(song.patterns[0])));
    song.patterns.forEach((p, i) => {
      p.name = ['Intro', 'Verse', 'Outro'][i];
      p.channels['1A'][0] = { note: 60 + i };
      p.channels['1A'][4] = { note: 64 + i };
      p.parts = { tune: [{ row: 0, length: 4, note: 72 + i }] };
    });
    song.positions = [0, 1, 1, 2];
    window.App.ui.app.store.setSong(song);
    window.App.ui.app.store.set({ start: false, position: 0, row: 0, panels: { left: 'docked' } });
  });
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const set = (page, v) => page.evaluate((x) => window.App.ui.app.store.set(x), v);
const order = (page) => page.evaluate(() => window.App.ui.app.store.state.song.positions.join(','));
const undoCount = (page) => page.evaluate(() => window.App.ui.app.store.history().undo);
const menu = (page) => page.getByRole('menu');

// A right click on `locator`: true when the app kept the browser's own menu away (the event's default
// was prevented by the time it reached the window).
async function ownMenuKept(page, locator) {
  await locator.first().scrollIntoViewIfNeeded();
  await page.evaluate(() => {
    window.__browserMenu = null;
    window.addEventListener('contextmenu', (e) => { window.__browserMenu = !e.defaultPrevented; }, { once: true });
  });
  await locator.first().click({ button: 'right' });
  const shown = await page.evaluate(() => window.__browserMenu);
  await page.keyboard.press('Escape');
  return shown === false;
}

test('a Timeline clip: a right click opens the block\'s menu, the same as the Song stage\'s; Move later is one undo step', async ({ page }) => {
  await set(page, { view: 'pro', proLayout: 'timeline' });
  const clip = page.locator('.timeline-clip').filter({ hasText: 'Intro' }).first();
  await expect(clip).toBeVisible();
  await clip.click({ button: 'right' });
  await expect(menu(page)).toBeVisible();
  // In section 2's order (interaction.md 1.5): the block's own rows, the Play rows (1.6: Play this, Play the
  // choice, Play from here), the Edit menu's five, What is this?
  // The rows' words; each Edit row shows its key beside them (1.13).
  await expect(menu(page).getByRole('menuitem').locator('.menu-label')).toHaveText([
    'Rename', 'Move earlier', 'Move later', 'Play once more', 'Play one time fewer', 'Copy as a new block', 'Loop starts here', 'Loop ends after this', 'Change tempo here', 'Make a sound from these…',
    'Play this', 'Play the choice', 'Play from here', 'Cut', 'Copy', 'Paste', 'Duplicate', 'Take out of the song', 'What is this?'
  ]);
  // Every Edit row's key, whether or not the menu bar has been opened yet.
  await expect(menu(page).locator('.menu-key')).toHaveText(['Ctrl+X', 'Ctrl+C', 'Ctrl+V', 'Ctrl+Shift+D', 'Delete']);
  const before = await undoCount(page);
  await menu(page).getByRole('menuitem', { name: 'Move later' }).click();
  expect(await order(page)).toBe('1,1,0,2');
  expect(await undoCount(page)).toBe(before + 1);
  await expect(menu(page)).toHaveCount(0);
  // Copy block puts a copy straight after it.
  await page.locator('.timeline-clip').filter({ hasText: 'Intro' }).first().click({ button: 'right' });
  await menu(page).getByRole('menuitem', { name: 'Copy as a new block' }).click();
  expect(await order(page)).toBe('1,1,0,3,2');
  // The browser's own menu stayed away.
  expect(await ownMenuKept(page, page.locator('.timeline-clip'))).toBe(true);
});

test('a sound in My sounds: a right click opens its menu (the one its More button opens), in Pro and in Simple', async ({ page }) => {
  await page.evaluate(() => window.App.platform.ready().then((a) => Promise.all([
    a.setSetting('my-sounds', [{ id: 'mine-1', name: 'Glass lead', category: 'lead', added: 1, from: { how: 'made' }, range: [60, 84], sound: { volume: 'F|C' } }]),
    a.setSetting('my-sounds-store', 'yes'), a.setSetting('my-sounds-warned', true), a.setSetting('tips', { seen: {}, enabled: false })
  ])));
  await page.reload();
  await page.evaluate(() => window.App.ui.app.ready);
  if (await page.locator('.dialog.restore').count()) await page.keyboard.press('Escape');
  await set(page, { start: false, view: 'pro', panels: { left: 'docked' } });
  await page.locator('aside.project').getByRole('tab', { name: 'Library' }).click();
  await page.locator('aside.project .sound-family', { hasText: 'My sounds' }).click();
  const row = page.locator('section.sounds .mine-row', { hasText: 'Glass lead' });
  await expect(row).toBeVisible();
  await row.locator('.mine-row-name').click({ button: 'right' });
  await expect(menu(page)).toBeVisible();
  // Its own rows, then the Edit rows (Delete is its Remove, which asks first), then "What is this?" (section 2).
  await expect(menu(page).getByRole('menuitem').locator('.menu-label')).toHaveText([/^Use for /, 'Rename', 'Save this sound…', 'Save as a WAV…', 'Cut', 'Copy', 'Paste', 'Duplicate', 'Remove', 'What is this?']);
  await page.keyboard.press('Escape');
  expect(await ownMenuKept(page, row.locator('.mine-row-name'))).toBe(true);

  await set(page, { view: 'simple', stage: 'sounds' });
  await page.locator('section.sounds .sound-family', { hasText: 'My sounds' }).click();
  const card = page.locator('section.sounds .mine-card', { hasText: 'Glass lead' });
  await expect(card).toBeVisible();
  await card.locator('.mine-pick').click({ button: 'right' });
  await expect(menu(page)).toBeVisible();
  // Its own rows, then the Edit rows (Delete is its Remove, which asks first), then "What is this?" (section 2).
  await expect(menu(page).getByRole('menuitem').locator('.menu-label')).toHaveText([/^Use for /, 'Rename', 'Save this sound…', 'Save as a WAV…', 'Cut', 'Copy', 'Paste', 'Duplicate', 'Remove', 'What is this?']);
});

test('the items the design already gives a menu still open it on a right click', async ({ page }) => {
  await set(page, { view: 'pro' });
  const opens = async (locator) => {
    await locator.first().click({ button: 'right' });
    await expect(menu(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu(page)).toHaveCount(0);
  };
  await expect(page.locator('.tracker-cell').first()).toBeVisible();
  await opens(page.locator('.tracker-cell'));
  await opens(page.locator('.tracker-ch'));
  await opens(page.locator('.tracker-num'));
  await opens(page.locator('.order-item'));
  await set(page, { view: 'simple', stage: 'song' });
  await opens(page.locator('section.song-stage .song-block'));
  await set(page, { view: 'pro', stage: 'arrange' });
  await opens(page.locator('.lane-cell'));
});

test('the browser\'s own menu never shows over an editing view; a text box keeps it', async ({ page }) => {
  const kept = [];
  const check = async (name, locator) => {
    await expect(locator.first(), name).toBeVisible();
    if (!(await ownMenuKept(page, locator))) kept.push(name);
  };
  // Simple Write: the roll, a note, a drum box, the chord row.
  await set(page, { view: 'simple', stage: 'write', part: 'tune' });
  await check('Simple roll', page.locator('.roll-grid, .roll').first());
  await check('Simple drum box', page.locator('.drum-box'));
  await set(page, { backingOpen: true });
  await check('Simple chord row', page.locator('.chord-cell'));
  // Simple Song and Sounds.
  await set(page, { view: 'simple', stage: 'song' });
  await check('Simple Song part bar', page.locator('section.song-stage .song-bar'));
  await set(page, { view: 'simple', stage: 'sounds' });
  await check('Simple sound card', page.locator('section.sounds .sound-card'));
  // Pro: grid, piano roll, notation, tab, Classic, Timeline, project panel, mixer, the sound editor.
  await set(page, { view: 'pro', stage: 'write', proLayout: 'standard', displayMode: 'grid' });
  await check('Pro grid cell', page.locator('.tracker-cell'));
  await check('Pro instrument in the project panel', page.locator('aside.project .list-item[data-help="project.instrument.item"]'));
  await check('Pro mixer strip', page.locator('.strip-name'));
  await set(page, { displayMode: 'roll' });
  await check('Pro piano roll', page.locator('.proroll-grid, .proroll').first());
  await set(page, { displayMode: 'notation' });
  await check('Pro notation', page.locator('.notation-view').first());
  await set(page, { displayMode: 'tab' });
  await check('Pro tab', page.locator('.tab-view').first());
  await set(page, { displayMode: 'grid', proLayout: 'classic' });
  await check('Pro Classic cell', page.locator('.tracker-cell'));
  await set(page, { proLayout: 'timeline' });
  await check('Pro Timeline track', page.locator('.timeline-track'));
  await check('Pro Timeline roll', page.locator('.timeline-roll-grid'));
  await set(page, { proLayout: 'standard', stage: 'sound' });
  await check('Pro sound editor', page.locator('.studio-work, .studio-panel').first());
  expect(kept, 'views where the browser\'s own menu showed').toEqual([]);

  // A text box keeps the browser's menu (its own cut, copy and paste).
  await set(page, { view: 'simple', stage: 'song' });
  await page.locator('section.song-stage .song-block').first().click({ button: 'right' });
  await menu(page).getByRole('menuitem', { name: 'Rename' }).click();
  const field = page.locator('input.song-block-rename');
  await expect(field).toBeFocused();
  expect(await ownMenuKept(page, field)).toBe(false);
});
