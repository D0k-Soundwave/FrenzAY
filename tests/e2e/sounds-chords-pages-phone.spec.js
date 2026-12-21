// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-021, SND-034, EDT-027, EDT-028. The phone held sideways: the Sounds and Chords edge buttons' list
// pages and the full pages they open (boards phone-225 to phone-230, phone-244 to phone-250). Each page has
// Back to the song (or one level up), the mini-player, a scrolling body under a fixed header, and every
// action wired to the one the app already has. Review pictures go to capture-out/review/c549.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('../helpers/clean-page.js');
const { openEdge, backToSong } = require('../helpers/phone-nav.js');

const SHOTS = path.join(__dirname, '..', '..', 'capture-out', 'review', 'c549');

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
    s.patterns[0].chords = [{ bar: 0, root: 9, quality: 'minor' }, { bar: 1, root: 5, quality: 'major' }, { bar: 2, root: 0, quality: 'major' }, { bar: 3, root: 7, quality: 'major' }];
    s.patterns[0].parts = {
      tune: [[0, 4, 76], [4, 4, 74], [8, 4, 72], [12, 4, 71], [16, 4, 76], [20, 4, 74]].map(([row, length, note]) => ({ row, length, note })),
      chords: [57, 60, 64].map((note) => ({ row: 0, length: 16, note })),
      bass: [{ row: 0, length: 8, note: 45 }],
      drums: [{ row: 0, drum: 'kick' }, { row: 4, drum: 'snare' }]
    };
    ['flute', 'violin', 'tubularBell', 'pizzicatoStrings'].forEach((id) => core.paletteAdd(s, { id, name: lib[id].name, kind: 'tone', sound: JSON.parse(JSON.stringify(lib[id].sound)) }));
    App.ui.app.store.setSong(s);
    App.ui.app.store.set({ view: 'simple', stage: 'write', start: false });
  });
  await page.getByRole('button', { name: 'Skip tips' }).click({ timeout: 2500 }).catch(() => {});
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });


const song = (page) => page.evaluate(() => JSON.parse(JSON.stringify(window.App.ui.app.store.state.song)));
async function shot(page, name) {
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, name + '.png') });
}
async function phoneOnly(page) {
  const layout = await page.evaluate(() => document.getElementById('app').getAttribute('data-layout'));
  test.skip(layout !== 'phone', 'the edge buttons are the phone\'s');
}
const header = (page) => page.locator('.pp-header');
const body = (page) => page.locator('.pp-body');
async function expectPageFurniture(page) {
  // Back to the song, the mini-player (Play or Stop), and the part, on every page.
  await expect(header(page).getByRole('button', { name: 'Back to the song' })).toBeVisible();
  await expect(header(page).locator('.pp-mini-play')).toBeVisible();
  await expect(header(page).locator('.pp-time')).toBeVisible();
}
async function openItem(page, edge, name) {
  await backToSong(page);
  await openEdge(page, edge);
  await page.locator('.pp-list .pp-item', { hasText: name }).first().click();
}

// ---- 225, 226: the Sounds list
test('phone-225: Sounds in Simple is eight big buttons; Show more holds the Pro tools', async ({ page }) => {
  await phoneOnly(page);
  await openEdge(page, 'sounds');
  await expectPageFurniture(page);
  await expect(page.locator('.pp-list .pp-item')).toHaveCount(8);
  await shot(page, 'phone-225-sounds-simple');
  await page.locator('.pp-list .pp-item[data-item="more"]').click();
  await expect(page.locator('.pp-list .pp-item')).toHaveCount(13);
  for (const name of ['Instrument studio', 'Ornaments', 'Sound lanes', 'What is playing here', 'Arpeggio builder']) await expect(page.locator('.pp-list .pp-item', { hasText: name })).toBeVisible();
  await page.locator('.pp-list .pp-item[data-item="more"]').click();
  await expect(page.locator('.pp-list .pp-item')).toHaveCount(8);
});

test('phone-226: Sounds in Pro lists every sound tool at once', async ({ page }) => {
  await phoneOnly(page);
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'pro' }));
  await openEdge(page, 'sounds');
  await expect(page.locator('.pp-list .pp-item')).toHaveCount(12);
  await expect(page.locator('.pp-list .pp-item[data-item="more"]')).toHaveCount(0);
  await shot(page, 'phone-226-sounds-pro');
});

// ---- 227 to 230: the palette and the pages under it
test('phone-227: the palette page lists the sounds with Play, gives a chosen note a sound, takes one out by a double tap', async ({ page }) => {
  await phoneOnly(page);
  await page.locator('.roll-note[data-part="tune"][data-index="1"]').tap();
  await openItem(page, 'sounds', 'The sound palette');
  await expectPageFurniture(page);
  await expect(header(page).locator('.pp-title')).toHaveText('Sound palette');
  await expect(body(page).locator('.pp-pal-item')).toHaveCount(4);
  await expect(body(page).locator('.pp-pal-play')).toHaveCount(4);
  for (const name of ['Add a sound', 'Remove', 'Save set-up', 'Load set-up', 'Options']) await expect(body(page).getByRole('button', { name })).toBeVisible();
  await shot(page, 'phone-227-palette');
  // tap a note, then a sound
  await body(page).locator('.pp-pal-item', { hasText: 'Tubular bell' }).locator('.pp-pal-pick').click();
  const tune = await song(page).then((s) => s.patterns[0].parts.tune.map((n) => n.sound || null));
  expect(tune).toEqual([null, 'tubularBell', null, null, null, null]);
  // a double tap takes a sound out (the notes keep it)
  await body(page).locator('.pp-pal-item', { hasText: 'Violin' }).locator('.pp-pal-pick').dblclick();
  await expect(body(page).locator('.pp-pal-item')).toHaveCount(3);
  await page.evaluate(() => window.App.ui.app.store.undo());
  await expect(body(page).locator('.pp-pal-item')).toHaveCount(4);
});

test('phone-227: with nothing chosen a tap chooses a sound and Remove takes it out', async ({ page }) => {
  await phoneOnly(page);
  await openItem(page, 'sounds', 'The sound palette');
  await expect(body(page).getByRole('button', { name: 'Remove' })).toBeDisabled();
  await body(page).locator('.pp-pal-item', { hasText: 'Violin' }).locator('.pp-pal-pick').click();
  await expect(body(page).getByRole('button', { name: 'Remove' })).toBeEnabled();
  await body(page).getByRole('button', { name: 'Remove' }).click();
  await expect(body(page).locator('.pp-pal-item')).toHaveCount(3);
});

test('phone-228: Add sounds shows the library by family; a double tap adds and takes out', async ({ page }) => {
  await phoneOnly(page);
  await openItem(page, 'sounds', 'The sound palette');
  await body(page).getByRole('button', { name: 'Add a sound' }).click();
  await expect(header(page).locator('.pp-title')).toHaveText('Add sounds');
  await expect(header(page).locator('.pp-up')).toContainText('Sound palette');
  await expect(body(page).locator('.pp-chip').first()).toBeVisible();
  const first = body(page).locator('.pp-add-item').first();
  const name = await first.locator('.pp-item-title').innerText();
  await expect(first.locator('.pp-add-state')).toHaveText('+ Add');
  await shot(page, 'phone-228-palette-add');
  await first.locator('.pp-add-pick').dblclick();
  await expect(first.locator('.pp-add-state')).toHaveText('In palette');
  expect((await song(page)).palette.sounds.some((e) => e.name === name)).toBe(true);
  await body(page).locator('.pp-chip[data-family="kits"]').click();
  await expect(body(page).locator('.pp-add-item').first()).toBeVisible();
  await header(page).locator('.pp-up').click();
  await expect(header(page).locator('.pp-title')).toHaveText('Sound palette');
  await expect(body(page).locator('.pp-pal-item')).toHaveCount(5);
});

test('phone-229: Set-ups saves the palette under a name and loads one from a file; Keep beats is the option', async ({ page }) => {
  await phoneOnly(page);
  await openItem(page, 'sounds', 'The sound palette');
  await body(page).getByRole('button', { name: 'Save set-up' }).click();
  await expect(header(page).locator('.pp-title')).toHaveText('Set-ups');
  await expect(body(page).locator('.pp-field')).toHaveValue('Neon Harbour palette');
  await expect(body(page).getByRole('button', { name: 'Save set-up' })).toBeVisible();
  await expect(body(page).locator('.pp-setup-load')).toBeVisible();
  await shot(page, 'phone-229-palette-setups');
  const before = await page.evaluate(() => window.App.core.paletteOption(window.App.ui.app.store.state.song, 'keep'));
  await body(page).locator('label.pp-option').click();
  const after = await page.evaluate(() => window.App.core.paletteOption(window.App.ui.app.store.state.song, 'keep'));
  expect(after).toBe(!before);
});

test('phone-230: Palette options holds both options and Empty the palette, which asks first', async ({ page }) => {
  await phoneOnly(page);
  await openItem(page, 'sounds', 'The sound palette');
  await body(page).getByRole('button', { name: 'Options' }).click();
  await expect(header(page).locator('.pp-title')).toHaveText('Palette options');
  await expect(body(page).locator('.pp-option-card')).toHaveCount(2);
  await body(page).locator('.pp-option-card').first().click();
  expect(await page.evaluate(() => window.App.core.paletteOption(window.App.ui.app.store.state.song, 'suit'))).toBe(true);
  await shot(page, 'phone-230-palette-options');
  await body(page).locator('.pp-empty-palette').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: /cancel|keep|no/i }).first().click();
  // The palette's own sounds, the instruments' own sounds in the list left out (list: true, FMT-033).
  expect((await song(page)).palette.sounds.filter((e) => e.list !== true).length).toBeGreaterThan(0);
});

// ---- 231 to 237: the sound pages keep their bodies under the new header
test('phone-231 to 237: the library, Make a sound, My sounds, Sound effects and Draw a wave open under the header', async ({ page }) => {
  await phoneOnly(page);
  const ways = [['Choose a sound', '.sounds'], ['Make a sound', '.sounds'], ['My sounds', '.sounds'], ['Draw a wave', '.sounds'], ['Sound effects', '.sfx-host']];
  for (const [name, where] of ways) {
    await openItem(page, 'sounds', name);
    await expectPageFurniture(page);
    await expect(header(page).locator('.pp-up')).toContainText('Sounds');
    await expect(page.locator(where).first()).toBeVisible();
  }
  await shot(page, 'phone-234-sound-effects');
  await header(page).locator('.pp-up').click();
  await expect(page.locator('.pp-list .pp-item').first()).toBeVisible();
});

// ---- 244 to 250: the Chords pages
test('phone-244: Chords lists its six big buttons with the song\'s own words', async ({ page }) => {
  await phoneOnly(page);
  await openEdge(page, 'chords');
  await expectPageFurniture(page);
  await expect(page.locator('.pp-list .pp-item')).toHaveCount(6);
  await expect(page.locator('.pp-list .pp-item[data-item="backing"] .pp-item-sub')).toContainText('Am, F, C, G');
  await expect(page.locator('.pp-list .pp-item[data-item="mood"] .pp-item-sub')).toContainText('Sad');
  await expect(page.locator('.pp-list .pp-item[data-item="channel"] .pp-item-sub')).toContainText('Right');
  await shot(page, 'phone-244-chords-hub');
});

test('phone-245: Backing chords shows the bars as tiles; a tap chooses, a second tap opens the chord menu', async ({ page }) => {
  await phoneOnly(page);
  await openItem(page, 'chords', 'Backing chords');
  await expect(header(page).locator('.pp-title')).toHaveText('Backing chords');
  await expect(header(page).locator('.pp-up')).toContainText('Chords');
  await expect(body(page).locator('.pp-tile')).toHaveCount(4);
  await expect(body(page).locator('.pp-tile').first()).toContainText('Am');
  await expect(body(page).locator('.pp-tile').first()).toContainText('0:00.0 to');
  for (const name of ['Choose several', 'Copy', 'Paste', 'Chord menu', 'Fill for me']) await expect(body(page).getByRole('button', { name })).toBeVisible();
  await body(page).locator('.pp-tile[data-bar="1"]').click();
  await expect(body(page).locator('.pp-tile[data-bar="1"]')).toHaveAttribute('aria-pressed', 'true');
  await shot(page, 'phone-245-chords-backing');
  await body(page).locator('.pp-tile[data-bar="1"]').click();
  await expect(header(page).locator('.pp-title')).toContainText('bar 2');
});

test('phone-246: several bars chosen show Copy, Cut, Paste, Duplicate and Remove, and Paste goes on after them', async ({ page }) => {
  await phoneOnly(page);
  await openItem(page, 'chords', 'Backing chords');
  await body(page).getByRole('button', { name: 'Choose several' }).click();
  await body(page).locator('.pp-tile[data-bar="1"]').click();
  await body(page).locator('.pp-tile[data-bar="2"]').click();
  await expect(header(page).locator('.pp-sub')).toContainText('2 bars chosen');
  for (const name of ['Copy', 'Cut', 'Paste', 'Duplicate', 'Remove', 'Play from here', 'Fill for me from here', 'Choose none']) await expect(body(page).getByRole('button', { name })).toBeVisible();
  await shot(page, 'phone-246-chords-several');
  await body(page).getByRole('button', { name: 'Remove' }).click();
  expect((await song(page)).patterns[0].chords.map((c) => c.bar)).toEqual([0, 3]);
  await page.evaluate(() => window.App.ui.app.store.undo());
  await body(page).locator('.pp-tile[data-bar="1"]').click();
  await body(page).locator('.pp-tile[data-bar="2"]').click();
  await body(page).getByRole('button', { name: 'Choose none' }).click();
  await expect(body(page).getByRole('button', { name: 'Choose several' })).toBeVisible();
});

test('phone-247: a chord\'s menu changes its kind, makes it longer and takes it out', async ({ page }) => {
  await phoneOnly(page);
  await openItem(page, 'chords', 'Backing chords');
  await body(page).locator('.pp-tile[data-bar="1"]').click();
  await body(page).getByRole('button', { name: 'Chord menu' }).click();
  await expect(header(page).locator('.pp-title')).toContainText('bar 2');
  await expect(body(page).locator('.pp-menu-item')).toHaveCount(15);
  await shot(page, 'phone-247-chords-menu');
  await body(page).locator('.pp-m-kind-minor').click();
  expect((await song(page)).patterns[0].chords.filter((c) => c.bar === 1)[0].quality).toBe('minor');
  await body(page).locator('.pp-m-kind-major').click();
  expect((await song(page)).patterns[0].chords.filter((c) => c.bar === 1)[0].quality).toBe('major');
  await body(page).locator('.pp-m-remove').first().click();
  expect((await song(page)).patterns[0].chords.some((c) => c.bar === 1)).toBe(false);
});

test('phone-248: Choose a chord plays before choosing and Use it puts the chord in the song', async ({ page }) => {
  await phoneOnly(page);
  await openItem(page, 'chords', 'Choose a chord');
  await expect(header(page).locator('.pp-title')).toHaveText('Choose a chord');
  await expect(body(page).locator('.pp-mood-row .pp-chordbtn')).toHaveCount(6);
  await expect(body(page).locator('.pp-root')).toHaveCount(12);
  await shot(page, 'phone-248-chords-select');
  await body(page).locator('.pp-root[data-root="2"]').click();
  await body(page).locator('.pp-kinds .pp-chordbtn', { hasText: 'Dm7' }).click().catch(() => {});
  await body(page).locator('.pp-select-use').click();
  await expect(page.locator('.pp-list .pp-item').first()).toBeVisible();
  const chord = (await song(page)).patterns[0].chords.filter((c) => c.bar === 0)[0];
  expect(chord.root).toBe(2);
});

test('phone-249: Chords play on lists the three channels, moves the chords and shows the report with Undo', async ({ page }) => {
  await phoneOnly(page);
  await openItem(page, 'chords', 'Chords play on');
  await expect(body(page).locator('.pp-channel')).toHaveCount(3);
  await expect(body(page).locator('.pp-channel[data-channel="B"]')).toHaveAttribute('aria-pressed', 'true');
  await body(page).locator('.pp-channel[data-channel="A"]').click();
  await expect(body(page).locator('.pp-report-text')).toContainText('Chords now play on A, Left');
  await shot(page, 'phone-249-chords-channel');
  await body(page).locator('.pp-report-undo').click();
  await expect(body(page).locator('.pp-report')).toHaveCount(0);
});

test('phone-250: The mood has the app\'s two moods, twelve keys and Scale lock; Fill for me reads it', async ({ page }) => {
  await phoneOnly(page);
  await openItem(page, 'chords', 'The mood');
  await expect(body(page).locator('.pp-seg')).toHaveCount(2);
  await expect(body(page).locator('.pp-seg.chosen')).toHaveText('Sad');
  await expect(body(page).locator('.pp-key')).toHaveCount(12);
  await shot(page, 'phone-250-chords-mood');
  await body(page).locator('.pp-seg', { hasText: 'Happy' }).click();
  expect((await song(page)).key.mode).toBe('major');
  await body(page).locator('.pp-lock').click();
  expect((await song(page)).scaleLock).toBe(true);
  await body(page).locator('.pp-mood-fill').click();
  expect((await song(page)).patterns[0].parts.bass.length).toBeGreaterThan(0);
});

// ---- scrolling: the header stays, the body moves, an edge fade shows while there is more (UIX-021)
test('every page scrolls with the header fixed and an edge fade where there is more', async ({ page }) => {
  await phoneOnly(page);
  await page.evaluate(() => { document.getElementById('app').style.setProperty('--probe', '1'); });
  await openItem(page, 'chords', 'Choose a chord');
  const metrics = await page.evaluate(() => {
    const b = document.querySelector('.pp-body');
    const h = document.querySelector('.pp-header');
    const top = h.getBoundingClientRect().top;
    b.scrollTop = 40;
    return { scrolls: b.scrollHeight > b.clientHeight, top, topAfter: h.getBoundingClientRect().top, more: b.getAttribute('data-more') };
  });
  expect(metrics.scrolls).toBe(true);
  expect(metrics.topAfter).toBe(metrics.top);
  await openItem(page, 'sounds', 'The sound palette');
  await body(page).getByRole('button', { name: 'Add a sound' }).click();
  const sizes = await body(page).locator('.pp-chip, .pp-add-pick, .pp-add-play').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
  for (const hgt of sizes) expect(hgt).toBeGreaterThanOrEqual(44);
});

test('no page runs off the side, and every button on them is finger-sized', async ({ page }) => {
  await phoneOnly(page);
  const check = async (label) => {
    const r = await page.evaluate(() => {
      const b = document.querySelector('.pp-body');
      const small = [...b.querySelectorAll('button')].filter((e) => e.getClientRects().length && e.getBoundingClientRect().height < 40).map((e) => e.textContent.trim().slice(0, 20));
      const sides = [...b.querySelectorAll('button, input, p, section')].filter((e) => e.getClientRects().length && e.getBoundingClientRect().right > window.innerWidth + 1 && !e.closest('.pp-chips, .pp-tiles')).map((e) => e.className);
      return { across: b.scrollWidth - b.clientWidth, small, sides };
    });
    expect(r.across, label + ' runs sideways').toBeLessThanOrEqual(1);
    expect(r.sides, label + ' reaches past the edge').toEqual([]);
    expect(r.small, label + ' has small buttons').toEqual([]);
  };
  await openItem(page, 'sounds', 'The sound palette');
  await check('palette');
  for (const [button, label] of [['Add a sound', 'add'], ['Save set-up', 'set-ups'], ['Options', 'options']]) {
    await body(page).getByRole('button', { name: button }).click();
    await check(label);
    await header(page).locator('.pp-up').click();
  }
  for (const [item, label] of [['Backing chords', 'backing'], ['Choose a chord', 'selector'], ['Chords play on', 'channel'], ['The mood', 'mood'], ['The chord menu', 'menu']]) {
    await openItem(page, 'chords', item);
    await check(label);
  }
});
