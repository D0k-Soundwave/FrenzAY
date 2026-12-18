// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-034, EDT-027, UIX-021. The sound palette at the three sizes (boards desktop-147, tablet-123, 125,
// phone-126, 127, 128): at the right of the roll on a desktop, a drawer from a tab at the right edge on a
// tablet, a sheet from a button at the foot on a phone; a sound given by tapping a note and then a sound,
// and by dragging a sound onto a chosen group. Review pictures go to capture-out/review/design.
'use strict';
const path = require('node:path');
const { test, expect } = require('../helpers/clean-page.js');
const { openEdge } = require('../helpers/phone-nav.js');
const { reviewDir } = require('../helpers/review-dir.js');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(async () => {
    const App = window.App;
    await App.load('sounds');
    const core = App.core;
    const lib = App.presets.library.sounds;
    const s = core.createSong({ rows: 64 });
    s.speed = 6;
    s.key = { fifths: 0, mode: 'minor' };
    s.partSounds = { tune: { id: 'flute', name: lib.flute.name, sound: JSON.parse(JSON.stringify(lib.flute.sound)) } };
    s.palette = { name: 'Neon Harbour palette', sounds: [] };
    s.patterns[0].parts = {
      tune: [[0, 4, 76], [4, 4, 74], [8, 4, 72], [12, 4, 71], [16, 4, 76], [20, 4, 74]].map(([row, length, note]) => ({ row, length, note })),
      bass: [{ row: 0, length: 8, note: 45 }],
      drums: [{ row: 0, drum: 'kick' }, { row: 4, drum: 'snare' }]
    };
    ['flute', 'violin', 'tubularBell', 'pizzicatoStrings'].forEach((id) => core.paletteAdd(s, { id, name: lib[id].name, kind: 'tone', sound: JSON.parse(JSON.stringify(lib[id].sound)) }));
    App.ui.app.store.setSong(s);
    App.ui.app.store.set({ view: 'simple', stage: 'write', start: false });
  });
  // the first-run tips are not what is being looked at
  const skip = page.getByRole('button', { name: 'Skip tips' });
  await skip.click({ timeout: 2500 }).catch(() => {});
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const layoutOf = (page) => page.evaluate(() => document.getElementById('app').getAttribute('data-layout'));
const tuneNotes = (page) => page.evaluate(() => (window.App.ui.app.store.state.song.patterns[0].parts.tune || []).map((n) => n.sound || null));
async function shot(page, name, layout) {
  await page.screenshot({ path: path.join(reviewDir(), `${name.replace('@', layout)}.png`) });
}
async function choose(page, indexes) {
  await page.evaluate((ix) => {
    const picks = ix.map((index) => ({ part: 'tune', index }));
    window.App.ui.app.store.set({ part: 'tune', selection: picks.length > 1 ? picks : [], note: picks.length === 1 ? picks[0] : null });
  }, indexes);
}
async function openPalette(page) {
  if ((await layoutOf(page)) === 'phone') {
    // The Sounds edge button's page lists the palette (board phone-204); the tab is not on the music page.
    await openEdge(page, 'sounds');
    await page.locator('.pp-list .pp-item', { hasText: 'The sound palette' }).click();
    await expect(page.locator('.pp-body .pp-pal-item').first()).toBeVisible();
    return;
  } else {
    const tab = page.locator('.write-host .spal-tab');
    await expect(tab).toBeVisible();
    await tab.click();
  }
  await expect(page.locator('.write-host .spal-drawer')).toBeVisible();
}

test('the palette shows where this size keeps it, with its sounds and buttons', async ({ page }) => {
  const layout = await layoutOf(page);
  if (layout === 'desktop') {
    await expect(page.locator('.write-host .note-panel .sound-palette')).toBeVisible();
    await expect(page.locator('.write-host .spal-tab')).toBeHidden();
    await shot(page, '@-147-simple-write-palette', layout);
    return;
  }
  if (layout === 'phone') {
    // board phone-227: the palette is a page of its own under the header with the mini-player
    await expect(page.locator('.write-host .spal-tab')).toBeHidden();
    await openPalette(page);
    const body = page.locator('.pp-body');
    await expect(body.locator('.pp-pal-item')).toHaveCount(4);
    for (const name of ['Add a sound', 'Remove', 'Save set-up', 'Load set-up', 'Options']) await expect(body.getByRole('button', { name })).toBeVisible();
    await expect(page.locator('.pp-header .pp-sub')).toContainText('4 sounds, saved inside your song');
    for (const b of await body.locator('.pp-pal-pick, .pp-big').all()) expect((await b.boundingBox()).height).toBeGreaterThanOrEqual(43.5);
    await shot(page, '@-227-palette-page', layout);
    return;
  }
  // a tab (tablet) or a button (phone) with a dot for each sound, the card hidden until it is opened
  const tab = page.locator('.write-host .spal-tab');
  if (layout === 'phone') await expect(tab).toBeHidden();
  else {
    await expect(tab).toBeVisible();
    await expect(tab.locator('.spal-dot')).toHaveCount(4);
    await expect(tab).toContainText('Palette');
  }
  await expect(page.locator('.write-host .spal-drawer')).toBeHidden();
  await shot(page, '@-123-simple-write-palette', layout);
  await openPalette(page);
  const card = page.locator('.write-host .spal-drawer .sound-palette');
  await expect(card.locator('.spal-item')).toHaveCount(4);
  for (const name of ['Add a sound', 'Remove', 'Save set-up', 'Load set-up']) await expect(card.getByRole('button', { name })).toBeVisible();
  await expect(page.locator('.write-host .spal-drawer-count')).toContainText('4 sounds · Neon Harbour palette, saved inside your song');
  await shot(page, layout === 'phone' ? '@-128-sheet-full' : '@-125-palette-drawer', layout);
  await page.locator('.write-host .spal-drawer-close').click();
  await expect(page.locator('.write-host .spal-drawer')).toBeHidden();
  // every button is finger-sized
  await openPalette(page);
  for (const b of await card.locator('.spal-pick, .spal-buttons .button').all()) expect((await b.boundingBox()).height).toBeGreaterThanOrEqual(layout === 'desktop' ? 28 : 36);
});

test('tap a note, then a sound: the note has it, and the strip or the panel says so', async ({ page }) => {
  const layout = await layoutOf(page);
  if (layout === 'desktop') await choose(page, [1]);
  else {
    await page.locator('.roll-note[data-part="tune"][data-index="1"]').tap();
    await openPalette(page);
  }
  if (layout === 'phone') await page.locator('.pp-body .pp-pal-item', { hasText: 'Tubular bell' }).locator('.pp-pal-pick').click();
  else await page.locator('.sound-palette .spal-item', { hasText: 'Tubular bell' }).locator('.spal-pick').click();
  expect(await tuneNotes(page)).toEqual([null, 'tubularBell', null, null, null, null]);
  if (layout === 'phone') {
    await page.locator('.pp-header').getByRole('button', { name: 'Back to the song' }).click();
    // The chosen note's quick bar is back over the chips (board phone-205).
    await expect(page.locator('.quick-bar')).toBeVisible();
    await shot(page, '@-126-simple-write-palette', layout);
  } else if (layout === 'tablet') {
    await page.locator('.write-host .spal-drawer-close').click();
  }
  await expect(page.locator('.roll-note[data-part="tune"][data-index="1"] .roll-note-tag')).toHaveText('Tubular bell');
});

test('a sound dragged from the palette onto a chosen group previews and gives it', async ({ page }) => {
  const layout = await layoutOf(page);
  test.skip(layout === 'phone', 'on a phone the palette is a page of its own (board phone-227): a sound is given by tapping a chosen note first, then the sound');
  await choose(page, [0, 1, 2]);
  if (layout !== 'desktop') await openPalette(page);
  const from = await page.locator('.sound-palette .spal-item', { hasText: 'Violin' }).locator('.spal-pick').boundingBox();
  const on = await page.locator('.roll-note[data-part="tune"][data-index="1"]').boundingBox();
  await page.mouse.move(from.x + 20, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x - 30, from.y + from.height / 2, { steps: 4 });
  await page.mouse.move(on.x + on.width / 2, on.y + on.height / 2, { steps: 8 });
  await expect(page.locator('.spal-tip-title')).toHaveText('Drop to give these 3 notes the Violin sound');
  await expect(page.locator('.roll-note.sound-drop')).toHaveCount(3);
  await shot(page, layout === 'desktop' ? '@-157-preview-sound-onto-group' : layout === 'tablet' ? '@-125-drag-sound-onto-group' : '@-127-sheet-drag-sound', layout);
  await page.mouse.up();
  expect(await tuneNotes(page)).toEqual(['violin', 'violin', 'violin', null, null, null]);
});
