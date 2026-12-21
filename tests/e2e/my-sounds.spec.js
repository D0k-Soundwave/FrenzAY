// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-011, SND-026, BGN-005, NFR-006, NFR-007. My sounds on the Sounds
// stage, Simple view (docs/design/my-sounds.md; boards desktop-43 and
// desktop-45; help text AX): the question before anything is kept in the
// browser and the once-only warning with its backup button; hearts on
// built-in sounds listed under Favourites; groups by category; Move to,
// Rename, Remove with undo; Hear it in a tune and Play it yourself, which
// never touch the song; Bring in sounds from a project file and a sound
// file, the Sounds found sheet, duplicates left out; Save this sound. Review
// pictures of the boards go to the review folder (tests/helpers/review-dir.js).
'use strict';
const { test, expect, expectMessage, KNOWN } = require('../helpers/clean-page.js');
const { reviewDir } = require('../helpers/review-dir.js');
const { PLATFORM } = require('../helpers/e2e-sets.js');
const path = require('node:path');

const REVIEW = reviewDir();

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  test.skip(await page.evaluate(() => document.getElementById('app').dataset.layout) !== 'desktop', 'desktop layout only');
  await page.evaluate(() => window.App.platform.ready().then((a) => Promise.all([
    a.setSetting('tips', { seen: {}, enabled: false }), a.setSetting('my-sounds', []), a.setSetting('my-sounds-hearts', []),
    a.setSetting('my-sounds-store', null), a.setSetting('my-sounds-warned', null)
  ])));
  await page.evaluate(() => window.App.ui.app.store.set({ start: false }));
  await page.evaluate(() => {
    const song = window.App.core.createSong({ rows: 32 });
    song.title = 'Neon Harbour';
    song.key = { fifths: 0, mode: 'minor' };
    window.App.ui.app.store.setSong(song);
  });
  await page.getByRole('navigation', { name: 'Workspace' }).getByRole('button').filter({ hasText: 'Sounds' }).click();
  await expect(page.locator('section.sounds .sound-card').first()).toBeVisible();
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const stage = (page) => page.locator('section.sounds');
const family = (page, name) => stage(page).locator('.sound-family', { hasText: name });
const mineMain = (page) => stage(page).locator('.mine-main');
const side = (page) => stage(page).locator('.mine-side');
const setting = (page, key) => page.evaluate((k) => window.App.platform.ready().then((a) => a.getSetting(k)), key);
const songJson = (page) => page.evaluate(() => JSON.stringify(window.App.ui.app.store.state.song));

// Puts sounds in My sounds as if kept earlier, said yes to, and opens it.
async function withSounds(page, list) {
  await page.evaluate((l) => window.App.platform.ready().then((a) => Promise.all([a.setSetting('my-sounds', l), a.setSetting('my-sounds-store', 'yes'), a.setSetting('my-sounds-warned', true)])), list);
  await page.reload();
  await page.evaluate(() => window.App.ui.app.ready);
  if (await page.locator('.dialog.restore').count()) await page.keyboard.press('Escape');
  await page.evaluate(() => {
    window.App.ui.app.store.set({ start: false });
    const song = window.App.core.createSong({ rows: 32 });
    song.title = 'Neon Harbour';
    window.App.ui.app.store.setSong(song);
  });
  await page.getByRole('navigation', { name: 'Workspace' }).getByRole('button').filter({ hasText: 'Sounds' }).click({ timeout: 8000 });
  await family(page, 'My sounds').click();
  await expect(mineMain(page)).toBeVisible();
}
const SOUNDS = [
  { id: 'mine-1', name: 'Glass lead', category: 'lead', added: 3, heart: true, from: { how: 'made' }, range: [60, 84], sound: { volume: 'F|C' } },
  { id: 'mine-2', name: 'Bell tune', category: 'lead', added: 2, from: { how: 'imported', file: 'harbour-lights.pt3' }, range: [60, 79], sound: { volume: 'FDB97|5' } },
  { id: 'mine-3', name: 'Deep buzz bass', category: 'bass', added: 1, from: { how: 'imported', file: 'harbour-lights.pt3' }, range: [33, 45], sound: { volume: 'F|D', buzz: { shape: 8 }, lite: { volume: 'F|D' } } },
  { id: 'mine-4', name: 'Odd zap', category: 'other', added: 4, from: { how: 'made' }, sound: { volume: 'F|8', pitch: [12, 0] } }
];

test('My sounds is the first family; the first sound kept asks once whether to keep sounds in this browser', async ({ page }) => {
  await expect(stage(page).locator('.sound-family .family-name').first()).toHaveText('My sounds');
  // A heart on a built-in sound is the first keeping: the question comes.
  await stage(page).locator('.sound-card-wrap .mine-heart').first().click();
  const ask = page.getByRole('dialog', { name: 'Keep your sounds in this browser, so they are here next time?' });
  await expect(ask).toBeVisible();
  await ask.getByRole('button', { name: 'Keep them here' }).click();
  await expect(ask).toHaveCount(0);
  expect(await setting(page, 'my-sounds-store')).toBe('yes');
  expect((await setting(page, 'my-sounds-hearts')).length).toBe(1);
  await expect(family(page, 'My sounds').locator('.family-count')).toHaveText('1');
  // The once-only line, with its backup button, in My sounds.
  await family(page, 'My sounds').click();
  await expect(mineMain(page).locator('.mine-warn')).toContainText('A browser can sometimes forget things. Save a copy of your sounds now and then.');
  await expect(mineMain(page).locator('.mine-warn').getByRole('button', { name: 'Save a copy of all my sounds…' })).toBeVisible();
  expect(await setting(page, 'my-sounds-warned')).toBe(true);
  // The hearted built-in sound is under Favourites, without a copy.
  await expect(mineMain(page).locator('.mine-group').first()).toContainText('Favourites');
  expect(await setting(page, 'my-sounds')).toEqual([]);
});

test('Only for now keeps nothing in the browser', async ({ page }) => {
  await stage(page).locator('.sound-card-wrap .mine-heart').first().click();
  await page.getByRole('button', { name: 'Only for now' }).click();
  expect(await setting(page, 'my-sounds-store')).toBe('no');
  expect(await setting(page, 'my-sounds-hearts')).toEqual([]);
  await expect(family(page, 'My sounds').locator('.family-count')).toHaveText('1');
});

test('groups: Favourites first, then by kind of sound, newest first; the side has the chosen sound', PLATFORM, async ({ page }) => {
  await withSounds(page, SOUNDS);
  await expect(mineMain(page).locator('.mine-group > span:first-child')).toHaveText(['Favourites', 'Tunes', 'Basses', 'Not sorted yet']);
  await expect(mineMain(page).locator('.mine-card .sound-name')).toHaveText(['Glass lead', 'Bell tune', 'Deep buzz bass', 'Odd zap']);
  await expect(mineMain(page).locator('.mine-card', { hasText: 'Deep buzz bass' }).locator('.badge')).toHaveText('uses buzz');
  await mineMain(page).locator('.mine-card', { hasText: 'Glass lead' }).locator('.mine-pick').click();
  await expect(side(page).locator('.sound-panel-name')).toHaveText('Glass lead');
  await expect(side(page).locator('.mine-kind')).toContainText('Kind of sound');
  await expect(side(page).locator('.mine-kind')).toContainText('Tunes');
  await expect(side(page).getByRole('button', { name: 'Use for the Tune' })).toBeVisible();
  await expect(side(page).getByRole('button', { name: 'Hear it in a tune' })).toBeVisible();
  await expect(side(page).getByRole('button', { name: 'Play it yourself' })).toBeVisible();
  await expect(side(page).locator('.mine-play-hint')).toHaveText('Play with the keys or the keys on screen. Nothing goes into your song.');
  await expect(side(page).locator('.mine-actions button')).toHaveText(['Rename', 'Save this sound…', 'Remove']);
  // A click on a card uses it for the part, as in the library.
  expect(await page.evaluate(() => window.App.core.partSoundsOf(window.App.ui.app.store.state.song).tune.name)).toBe('Glass lead');
  await page.screenshot({ path: path.join(REVIEW, 'desktop-43-my-sounds-simple.png') });
});

test('Move to sets the kind by hand; Rename; Remove asks, and can be undone', PLATFORM, async ({ page }) => {
  await withSounds(page, SOUNDS);
  await mineMain(page).locator('.mine-card', { hasText: 'Odd zap' }).locator('.mine-pick').click();
  await side(page).getByRole('button', { name: 'Move to…' }).click();
  await side(page).getByRole('menuitemradio', { name: 'Effects' }).click();
  await expect(mineMain(page).locator('.mine-group > span:first-child')).toHaveText(['Favourites', 'Tunes', 'Basses', 'Effects']);
  const kept = await setting(page, 'my-sounds');
  expect(kept.find((e) => e.id === 'mine-4')).toMatchObject({ category: 'effect', byHand: true });

  await side(page).getByRole('button', { name: 'Rename' }).click();
  const field = page.getByRole('dialog', { name: 'Rename' }).getByRole('textbox');
  await field.fill('Laser');
  await field.press('Enter');
  await expect(side(page).locator('.sound-panel-name')).toHaveText('Laser');

  await side(page).getByRole('button', { name: 'Remove' }).click();
  const ask = page.getByRole('dialog', { name: 'Remove "Laser" from your sounds?' });
  await ask.getByRole('button', { name: 'Remove' }).click();
  await expect(page.locator('footer.status')).toContainText('Removed "Laser".');
  await expect(mineMain(page).locator('.mine-card', { hasText: 'Laser' })).toHaveCount(0);
  await mineMain(page).locator('.mine-undo').getByRole('button', { name: 'Undo' }).click();
  await expect(mineMain(page).locator('.mine-card', { hasText: 'Laser' })).toHaveCount(1);
});

test('Hear it in a tune loops until Stop; Play it yourself plays from the keys; the song is never changed', PLATFORM, async ({ page }) => {
  expectMessage(KNOWN.midiAsk);
  await withSounds(page, SOUNDS);
  await mineMain(page).locator('.mine-card', { hasText: 'Glass lead' }).locator('.mine-pick').click();
  const before = await songJson(page);
  await page.evaluate(() => {
    window.__played = 0;
    const t = window.App.ui.app.transport;
    const was = t.soundParts;
    t.soundParts = function () { window.__played += 1; return was.apply(this, arguments); };
  });
  const hearIt = side(page).getByRole('button', { name: 'Hear it in a tune' });
  await hearIt.click();
  await expect(side(page).locator('.mine-example')).toHaveAttribute('aria-pressed', 'true');
  await expect(side(page).locator('.mine-example')).toHaveText('Stop');
  await expect.poll(() => page.evaluate(() => window.__played)).toBeGreaterThanOrEqual(1);
  await side(page).locator('.mine-example').click();
  await expect(side(page).locator('.mine-example')).toHaveText('Hear it in a tune');

  await side(page).getByRole('button', { name: 'Play it yourself' }).click();
  const keys = mineMain(page).locator('.mine-keys');
  await expect(keys).toBeVisible();
  await expect(keys).toContainText('Glass lead');
  const n = await page.evaluate(() => window.__played);
  await page.keyboard.press('z');
  await keys.locator('.mine-key').nth(4).dispatchEvent('pointerdown');
  await expect.poll(() => page.evaluate(() => window.__played)).toBeGreaterThanOrEqual(n + 2);
  expect(await songJson(page)).toBe(before);
  await keys.getByRole('button', { name: 'Close' }).click();
  await expect(keys).toBeHidden();
});

test('Bring in sounds: a song made in the app and a sound file; the sheet groups by kind; ticked sounds are kept', PLATFORM, async ({ page }) => {
  await withSounds(page, SOUNDS.slice(0, 1));
  const files = await page.evaluate(() => {
    const core = window.App.core;
    const song = core.createSong({ rows: 32 });
    song.partSounds = { tune: { id: 'x', name: 'Bright', sound: { volume: 'F|C' } }, bass: { id: 'y', name: 'Low', sound: { volume: 'F|E' } } };
    core.soundForm.songAtClock(song);
    const project = core.writeProject(song).text;
    const sounds = window.App.ui.mySoundsModel.writeSoundFile([
      { name: 'Glass lead copy', category: 'lead', sound: { volume: 'F|C' } },
      { name: 'Tick hat', category: 'hat', sound: { volume: 'C61|0', noise: { period: 1, all: true }, toneOff: { all: true } } }
    ]).text;
    return { project, sounds, ext: window.App.identity.soundFileExtension, pext: window.App.identity.fileExtension };
  });
  await mineMain(page).getByRole('button', { name: 'Bring in sounds…' }).click({ trial: true });
  await mineMain(page).locator('input.mine-picker').setInputFiles([
    { name: 'harbour' + files.pext, mimeType: 'application/json', buffer: Buffer.from(files.project) },
    { name: 'kit' + files.ext, mimeType: 'application/json', buffer: Buffer.from(files.sounds) }
  ]);
  const sheet = page.getByRole('dialog', { name: 'Sounds found' });
  await expect(sheet).toBeVisible();
  await expect(sheet.locator('.found-file')).toHaveText(['From harbour' + files.pext, 'From kit' + files.ext]);
  // "Glass lead copy" and "Bright" are the same as Glass lead: left out once each.
  await expect(sheet.locator('.found-same')).toHaveText('2 sounds you already have were left out.');
  await expect(sheet.locator('.found-group')).toHaveText(['Basses', 'Hi-hats and cymbals']);
  await expect(sheet.locator('.found-name')).toHaveText(['Low', 'Tick hat']);
  await expect(sheet.locator('.found-tick')).toHaveCount(2);
  await page.screenshot({ path: path.join(REVIEW, 'desktop-45-sounds-found-simple.png') });
  await sheet.locator('.found-tick').nth(1).uncheck();
  await sheet.getByRole('button', { name: 'Keep the ticked sounds' }).click();
  await expect(page.locator('footer.status')).toContainText('Kept 1 sound.');
  const kept = await setting(page, 'my-sounds');
  expect(kept.map((e) => [e.name, e.category, e.from.how])).toEqual([['Glass lead', 'lead', 'made'], ['Low', 'bass', 'imported']]);
});

test('Save this sound writes a sound file with the extension from the identity file', PLATFORM, async ({ page }) => {
  await withSounds(page, SOUNDS.slice(0, 2));
  await page.evaluate(() => window.App.platform.ready().then((a) => {
    window.__saved = null;
    a.saveFile = (name, bytes) => { window.__saved = { name, text: new TextDecoder().decode(bytes) }; return Promise.resolve({ ok: true, name }); };
  }));
  await mineMain(page).locator('.mine-card', { hasText: 'Bell tune' }).locator('.mine-pick').click();
  await side(page).getByRole('button', { name: 'Save this sound…' }).click();
  await expect.poll(() => page.evaluate(() => window.__saved && window.__saved.name)).toBe(await page.evaluate(() => 'Bell tune' + window.App.identity.soundFileExtension));
  const saved = await page.evaluate(() => JSON.parse(window.__saved.text));
  expect(saved.mark).toBe(await page.evaluate(() => window.App.identity.soundFileMark));
  expect(saved.sounds.map((s) => s.name)).toEqual(['Bell tune']);
});

test('the part\'s own sound can be kept in My sounds', PLATFORM, async ({ page }) => {
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('my-sounds-store', 'yes')));
  await page.reload();
  await page.evaluate(() => window.App.ui.app.ready);
  if (await page.locator('.dialog.restore').count()) await page.keyboard.press('Escape');
  await page.evaluate(() => window.App.ui.app.store.set({ start: false }));
  await page.getByRole('navigation', { name: 'Workspace' }).getByRole('button').filter({ hasText: 'Sounds' }).click({ timeout: 8000 });
  await stage(page).locator('.sound-panel .keep-part').click();
  await expect(family(page, 'My sounds').locator('.family-count')).toHaveText('1');
  const kept = await setting(page, 'my-sounds');
  expect(kept.length).toBe(1);
  expect(kept[0].from.how).toBe('made');
});

test('the Move to menu works by keys: Enter opens it with focus inside, arrows and End move, Escape returns to the button, a click elsewhere closes it', PLATFORM, async ({ page }) => {
  await withSounds(page, SOUNDS);
  await mineMain(page).locator('.mine-card', { hasText: 'Odd zap' }).locator('.mine-pick').click();
  const button = side(page).getByRole('button', { name: 'Move to…' });
  const items = side(page).getByRole('menuitemradio');
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  await button.focus();
  await page.keyboard.press('Enter');
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  // Focus is on the sound's own kind (Not sorted yet).
  await expect(items.filter({ hasText: 'Not sorted yet' })).toBeFocused();
  await page.keyboard.press('Home');
  await expect(items.first()).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(items.nth(1)).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect(items.last()).toBeFocused();
  await page.keyboard.press('End');
  await expect(items.last()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  await expect(button).toBeFocused();
  await expect(items.first()).toBeHidden();
  // Choosing by keys moves the sound.
  await page.keyboard.press('Enter');
  await page.keyboard.press('Home');
  await page.keyboard.press('Enter');
  expect((await setting(page, 'my-sounds')).find((e) => e.id === 'mine-4')).toMatchObject({ byHand: true });
  await expect(button).toBeFocused();
  // A click elsewhere closes it.
  await button.click();
  await expect(items.first()).toBeVisible();
  await side(page).locator('.sound-panel-name').click();
  await expect(items.first()).toBeHidden();
  await expect(button).toHaveAttribute('aria-expanded', 'false');
});
