// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-017, SND-018, SND-019, BGN-002, BGN-005, NFR-007, NFR-008. Simple
// view slice 5b, part 1 (board desktop-28; help text W.2): Make a sound,
// without the recording. New from scratch, Describe it, Shape it, Blend
// two, Thicken when there is room, Keep in My sounds and Use it for the
// part; Copy a sound shows its two buttons (its screens are tested in copy-screens).
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { PLATFORM } = require('../helpers/e2e-sets.js');
const proWords = require('../helpers/pro-words.js');
const { loudest } = require('../helpers/loudest.js');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  test.skip(await page.evaluate(() => document.getElementById('app').dataset.layout) !== 'desktop', 'desktop layout only');
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('my-sounds', [])));
  // Keeping in this browser was said yes to (the question is tested in my-sounds.spec.js).
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('my-sounds-store', 'yes')));
  await page.evaluate(() => window.App.ui.app.store.set({ start: false }));
  await page.evaluate(() => {
    const song = window.App.core.createSong({ rows: 32 });
    song.key = { fifths: 0, mode: 'minor' };
    window.App.ui.app.store.setSong(song);
  });
  await page.getByRole('navigation', { name: 'Workspace' }).getByRole('button').filter({ hasText: 'Sounds' }).click();
  await expect(page.locator('section.sounds .sound-card').first()).toBeVisible();
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const stage = (page) => page.locator('section.sounds');
const way = (page, name) => stage(page).locator('.make-way', { hasText: name });
const side = (page) => stage(page).locator('.make-side');
const center = (page) => stage(page).locator('.make-main');
// The parts' chosen sounds (in the song's sounds list), undefined where it holds none.
const chosen = (page) => page.evaluate(() => { const s = window.App.ui.app.store.state.song; return window.App.core.holdsPartSounds(s) ? window.App.core.partSoundsOf(s) : undefined; });
const undoCount = (page) => page.evaluate(() => window.App.ui.app.store.history().undo);
const picture = (page) => center(page).locator('.make-picture path').getAttribute('d');


test('Make a sound is under the families with its three ways; New from scratch opens with a plain tone, heard', async ({ page }) => {
  await expect(stage(page).locator('.make-title')).toHaveText('Make a sound');
  await expect(stage(page).locator('.make-way')).toHaveText(['New from scratch', 'Copy a sound', 'Blend two', 'Draw a wave']);
  expect(await page.evaluate(() => window.App.loaded('sounds'))).toBe(true);
  await way(page, 'New from scratch').click();
  await expect(way(page, 'New from scratch')).toHaveAttribute('aria-pressed', 'true');
  await expect(stage(page).locator('.sounds-title')).toHaveText('New from scratch');
  await expect(stage(page).locator('.sound-card')).toHaveCount(0);
  await expect(center(page).locator('.make-picture svg path')).toHaveCount(1);
  await expect(side(page).locator('.describe-word')).toHaveText(['Brighter', 'Softer', 'Shorter', 'Longer', 'More breath', 'More buzz', 'Wobblier']);
  await expect(side(page).locator('.describe-hint')).toHaveText('Each press changes the sound one step and plays it.');
  await expect(side(page).locator('.shape-row')).toHaveCount(6);
  await expect(side(page).getByText('Thicken when there is room')).toBeVisible();
  await expect(center(page).getByRole('button', { name: 'Use it for the Tune' })).toBeVisible();
  await expect(center(page).getByRole('button', { name: 'Keep in My sounds' })).toBeVisible();
  await expect(center(page).locator('.make-same')).toHaveText('Every sound you make plays the same in the app, in every file you save and on the Spectrum.');
  await expect(page.locator('footer.status .status-hint')).toHaveText('Describe it and Shape it change the sound · Use it when you like it');
  // Making a sound changes nothing in the song until it is used.
  expect(await chosen(page)).toBeUndefined();
  expect(await undoCount(page)).toBe(0);
});

test('New from scratch offers a plain tone, a Buzz bass and five drums to start from; each is heard', async ({ page }) => {
  await way(page, 'New from scratch').click();
  const starts = center(page).locator('.make-start');
  await expect(starts).toHaveText(['Plain tone', 'Buzz bass', 'Kick', 'Snare', 'Hat', 'Tom', 'Clap']);
  await expect(starts.first()).toHaveAttribute('aria-pressed', 'true');
  const was = await picture(page);
  const heard = loudest(page, 900);
  await center(page).getByRole('button', { name: 'Kick', exact: true }).click();
  expect(await heard).toBeGreaterThan(0.001);
  await expect(center(page).getByRole('button', { name: 'Kick', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(starts.first()).toHaveAttribute('aria-pressed', 'false');
  expect(await picture(page)).not.toBe(was);
  await center(page).getByRole('button', { name: 'Buzz bass', exact: true }).click();
  // Nothing is written to the song until the sound is used.
  expect(await chosen(page)).toBeUndefined();
});

test('Describe it: each press changes the sound one step and plays it; Shape it follows', async ({ page }) => {
  await way(page, 'New from scratch').click();
  const was = await picture(page);
  const bright = side(page).locator('.shape-row').filter({ hasText: 'Brightness' }).locator('input');
  await side(page).getByRole('button', { name: 'Show more' }).click();
  await expect(bright).toHaveValue('0');
  const heard = loudest(page, 900);
  await side(page).getByRole('button', { name: 'Brighter' }).click();
  expect(await heard).toBeGreaterThan(0.001);
  await expect(bright).toHaveValue('1');
  await side(page).getByRole('button', { name: 'Brighter' }).click();
  await expect(bright).toHaveValue('2');
  await side(page).getByRole('button', { name: 'More buzz' }).click();
  expect(await picture(page)).not.toBe(was);
  // The song is still untouched.
  expect(await chosen(page)).toBeUndefined();
  // A slider moved by hand changes the same sound.
  const hold = side(page).locator('.shape-row').filter({ hasText: 'Hold' });
  await hold.locator('input').fill('2');
  await expect(hold.locator('.shape-word')).toHaveText('soft');
});

test('Use it for the Tune: one undo step, the sound kept whole in the song; Thicken is kept with it', async ({ page }) => {
  await way(page, 'New from scratch').click();
  await side(page).getByRole('button', { name: 'Wobblier' }).click();
  await side(page).locator('.thicken-toggle').click();
  await expect(side(page).locator('.thicken-toggle')).toHaveAttribute('aria-pressed', 'true');
  await center(page).getByRole('button', { name: 'Use it for the Tune' }).click();
  const tune = (await chosen(page)).tune;
  expect(tune.name).toBe('My new sound');
  expect(!!tune.sound.vibrato).toBe(true);
  expect(tune.thicken).toBe(true);
  expect(await undoCount(page)).toBe(1);
  expect(await page.evaluate(() => window.App.core.validateSong(window.App.ui.app.store.state.song).errors)).toEqual([]);
  await expect(page.locator('footer.status')).toContainText('My new sound is now the Tune');
  await page.evaluate(() => window.App.ui.app.store.undo());
  expect(await chosen(page)).toBeUndefined();
});

test('Keep in My sounds: the family appears with the sound, which keeps after a reload', async ({ page }) => {
  await expect(stage(page).locator('.sound-family', { hasText: 'My sounds' }).locator('.family-count')).toHaveText('0');
  await way(page, 'New from scratch').click();
  await side(page).getByRole('button', { name: 'Softer' }).click();
  await center(page).getByRole('button', { name: 'Keep in My sounds' }).click();
  await expect(stage(page).locator('.sound-family', { hasText: 'My sounds' }).locator('.family-count')).toHaveText('1');
  await expect(page.locator('footer.status')).toContainText('My sound 1 is kept in My sounds.');
  await stage(page).locator('.sound-family', { hasText: 'My sounds' }).click();
  await expect(stage(page).locator('.sound-card .sound-name')).toHaveText(['My sound 1']);
  expect(await page.evaluate(() => window.App.platform.ready().then((a) => a.getSetting('my-sounds')).then((l) => l.length))).toBe(1);
  // A click uses it for the part, like any sound.
  await stage(page).locator('.sound-card').click();
  expect((await chosen(page)).tune.name).toBe('My sound 1');
});

test('what is kept in My sounds is there after a reload', PLATFORM, async ({ page }) => {
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('my-sounds', [{ id: 'mine-1', name: 'My sound 1', sound: { volume: 'F|F', fade: 2 } }])));
  await page.reload();
  await page.evaluate(() => window.App.ui.app.ready);
  // A song left unsaved is offered back first; it is set aside.
  if (await page.locator('.dialog.restore').count()) await page.keyboard.press('Escape');
  await page.evaluate(() => window.App.ui.app.store.set({ start: false }));
  await page.getByRole('navigation', { name: 'Workspace' }).getByRole('button').filter({ hasText: 'Sounds' }).click({ timeout: 8000 });
  await expect(stage(page).locator('.sound-family', { hasText: 'My sounds' }).locator('.family-count')).toHaveText('1');
});

test('Blend two: two sounds and a slider; the mix is heard and used whole', async ({ page }) => {
  await way(page, 'Blend two').click();
  await expect(stage(page).locator('.sounds-title')).toHaveText('Blend two');
  const a = center(page).getByRole('combobox', { name: 'First sound' });
  const b = center(page).getByRole('combobox', { name: 'Second sound' });
  await expect(a).toBeVisible();
  await expect(b).toBeVisible();
  await a.selectOption({ label: 'Flute' });
  await b.selectOption({ label: 'Saw lead' });
  const slider = center(page).getByRole('slider', { name: 'Blend two' });
  await slider.fill('70');
  await expect(center(page).locator('.make-mix-words')).toHaveText('30 · 70');
  const heard = loudest(page, 900);
  await slider.dispatchEvent('change');
  expect(await heard).toBeGreaterThan(0.001);
  await center(page).getByRole('button', { name: 'Use it for the Tune' }).click();
  const tune = (await chosen(page)).tune;
  expect(!!tune.sound.buzz).toBe(true);
  expect(!!tune.sound.lite).toBe(true);
  expect(await page.evaluate(() => window.App.core.validateSong(window.App.ui.app.store.state.song).errors)).toEqual([]);
  // Describe it works on the mix too; Blend two is not offered again beside it.
  await side(page).getByRole('button', { name: 'Softer' }).click();
  await expect(side(page).locator('.make-blend-link')).toBeHidden();
});

test('Copy a sound shows its two buttons and nothing to use yet; a family click comes back to the library', async ({ page }) => {
  await way(page, 'Copy a sound').click();
  await expect(stage(page).locator('.sounds-title')).toHaveText('Copy a sound');
  await expect(stage(page).getByRole('button', { name: 'Open a recording' })).toBeVisible();
  await expect(stage(page).getByRole('button', { name: 'Record', exact: true })).toBeVisible();
  await expect(center(page).locator('.copy-step').first()).toBeHidden();
  await expect(center(page).getByRole('button', { name: 'Use it for the Tune' })).toBeHidden();
  await stage(page).locator('.sound-family', { hasText: 'Band' }).click();
  await expect(center(page)).toBeHidden();
  await expect(stage(page).locator('.sound-card').first()).toBeVisible();
  await expect(stage(page).locator('.sound-panel .sound-panel-name')).toBeVisible();
});

test('plain words and hover help on every control of Make a sound', async ({ page }) => {
  for (const name of ['New from scratch', 'Copy a sound', 'Blend two']) {
    await way(page, name).click();
    expect(proWords.found(await stage(page).innerText()), name).toEqual([]);
    const missing = await page.evaluate(() => {
      const kinds = ['button', 'input', 'select', '[role=slider]'];
      const out = [];
      for (const el of document.querySelectorAll(kinds.map((k) => '#app section.sounds ' + k).join(', '))) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        if (!el.closest('[data-help]')) out.push((el.getAttribute('aria-label') || el.textContent || el.tagName).trim().slice(0, 40));
      }
      return out;
    });
    expect(missing, name).toEqual([]);
  }
});

test('at 1366 x 768 the sound and the buttons fit above the status bar, and Thicken can be reached', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await way(page, 'New from scratch').click();
  const status = await page.locator('footer.status').boundingBox();
  for (const sel of ['.make-use', '.make-keep']) {
    const b = await stage(page).locator(sel).boundingBox();
    expect(b.y + b.height).toBeLessThanOrEqual(status.y + 1);
  }
  const thick = side(page).locator('.thicken-toggle');
  await thick.scrollIntoViewIfNeeded();
  await expect(thick).toBeInViewport();
});
