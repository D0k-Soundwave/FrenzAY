// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-034. The palette built on the Sounds page (boards desktop-152, 161, tablet-127, phone-140): each
// card has + Add or In palette, hovering still hears, a double-click puts a sound in and a second one
// takes it out, one click still uses it for the part, a sound notes use stays in the song when taken out,
// and the palette is saved in the project. Review pictures go to capture-out/review/design.
'use strict';
const path = require('node:path');
const { test, expect } = require('../helpers/clean-page.js');
const { reviewDir } = require('../helpers/review-dir.js');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(async () => {
    const App = window.App;
    await App.load('sounds');
    const s = App.core.createSong({ rows: 32 });
    s.patterns[0].parts = { tune: [{ row: 0, length: 4, note: 72 }] };
    App.ui.app.store.setSong(s);
    App.ui.app.store.set({ view: 'simple', stage: 'sounds', start: false });
  });
  await page.getByRole('button', { name: 'Skip tips' }).click({ timeout: 2500 }).catch(() => {});
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const palette = (page) => page.evaluate(() => window.App.core.paletteOf(window.App.ui.app.store.state.song).map((e) => e.id));
const layoutOf = (page) => page.evaluate(() => document.getElementById('app').getAttribute('data-layout'));
async function shot(page, name) {
  const layout = await layoutOf(page);
  await page.screenshot({ path: path.join(reviewDir(), `${name.replace('@', layout)}.png`) });
}
async function toOrchestra(page) {
  const family = page.getByRole('button', { name: /^Orchestra/ });
  if (await family.count()) await family.first().click();
  await expect(page.locator('.sound-card[data-sound="violin"]')).toBeVisible();
}
const wrap = (page, id) => page.locator('.sound-card-wrap', { has: page.locator(`.sound-card[data-sound="${id}"]`) });

test('each card says + Add or In palette; the button puts the sound in the palette and takes it out', async ({ page }) => {
  await toOrchestra(page);
  const add = wrap(page, 'violin').locator('.spal-card-button');
  await expect(add).toHaveText('+ Add');
  if ((await layoutOf(page)) !== 'phone') await expect(page.locator('.sounds .sound-palette .spal-empty')).toBeVisible();
  await add.click();
  expect(await palette(page)).toEqual(['violin']);
  await expect(add).toHaveText('In palette');
  await expect(page.locator('.sounds .sound-palette .spal-item')).toHaveCount(1);
  await expect(page.locator('.sounds .sound-palette .spal-title')).toHaveText('Your palette');
  await expect(page.locator('.sounds .sound-palette .spal-badge')).toHaveText('buzz');
  await shot(page, '@-152-sounds-page-palette');
  await add.click();
  expect(await palette(page)).toEqual([]);
  await expect(add).toHaveText('+ Add');
});

test('a double-click adds a sound, a second one takes it out, and one click still uses it for the part', async ({ page }) => {
  await toOrchestra(page);
  const card = page.locator('.sound-card[data-sound="cello"]');
  await card.dblclick();
  expect(await palette(page)).toEqual(['cello']);
  expect(await page.evaluate(() => window.App.core.partSoundOf(window.App.ui.app.store.state.song, 'tune').id)).toBe('cello');
  await expect(page.locator('.sounds-double-line')).toContainText('Double-click');
  await shot(page, '@-161-sounds-double-click');
  await card.dblclick();
  expect(await palette(page)).toEqual([]);
  await card.click();
  expect(await palette(page)).toEqual([]);
});

test('a sound notes already use stays in the song when it is taken out of the palette, and the project keeps the palette', async ({ page }) => {
  await toOrchestra(page);
  await wrap(page, 'violin').locator('.spal-card-button').click();
  const kept = await page.evaluate(() => {
    const store = window.App.ui.app.store;
    const core = window.App.core;
    core.setNoteSound(store.state.song, 0, [{ part: 'tune', index: 0 }], 'violin');
    store.set({ notice: '' });
    const text = core.writeProject(store.state.song);
    const back = core.readProject(text.text);
    return { ok: back.ok, layout: JSON.parse(text.text).version, sound: back.song.patterns[0].parts.tune[0].sound, held: core.paletteEntry(back.song, 'violin').kind };
  });
  expect(kept).toEqual({ ok: true, layout: 16, sound: 'violin', held: 'tone' });
  await wrap(page, 'violin').locator('.spal-card-button').click();
  expect(await palette(page)).toEqual([]);
  expect(await page.evaluate(() => window.App.core.paletteEntry(window.App.ui.app.store.state.song, 'violin').out)).toBe(true);
  await expect(page.locator('.sound-card[data-sound="violin"]')).toBeVisible();
});

test('Save set-up writes a file that Load set-up reads into another song', async ({ page }) => {
  await toOrchestra(page);
  await wrap(page, 'violin').locator('.spal-card-button').click();
  await wrap(page, 'cello').locator('.spal-card-button').click();
  const text = await page.evaluate(() => window.App.core.paletteFile.write(window.App.ui.app.store.state.song, 'Neon set-up').text);
  const loaded = await page.evaluate((txt) => {
    const core = window.App.core;
    const other = core.createSong({ rows: 32 });
    const r = core.paletteFile.read(txt);
    core.paletteLoad(other, r.sounds, r.name);
    return { names: core.paletteOf(other).map((e) => e.name), set: other.palette.name, valid: core.validateSong(other).ok };
  }, text);
  expect(loaded).toEqual({ names: ['Violin', 'Cello'], set: 'Neon set-up', valid: true });
});
