// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-031, NFR-007. A page for each part: clicking Tune, Chords, Bass or
// Drums on the Write page's part chips opens that part's own page (Back to the
// whole song, the part's name and channel, the time strip with the other parts
// faint, the Mute toggle, the part's editor, its sound and movements), at the
// desktop, tablet and phone (held sideways) sizes. Everything that edits the
// part is one Undo step; muting is for the visit and never changes the song;
// Back keeps the place, the choice and the playing; Escape goes back; and the
// Settings level for background items sets how faint the other parts are.
// Review pictures named after the boards are saved to capture-out/review/c542
// (never committed).
'use strict';
const path = require('node:path');
const { test, expect } = require('../helpers/clean-page.js');
const { buildSong } = require('../helpers/time-song.js');

const REVIEW = path.join(__dirname, '..', '..', 'capture-out', 'review', 'c542');
require('node:fs').mkdirSync(REVIEW, { recursive: true });

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
  await page.evaluate(`window.__build = ${buildSong.toString()}`);
  await page.evaluate(() => {
    const store = window.App.ui.app.store;
    store.set({ start: false, follow: false, view: 'simple', stage: 'write', part: 'tune', partPage: null });
    store.setSong(window.__build(3, 32, 125));
  });
  await expect(page.locator('.write-bar .part-chip').first()).toBeVisible();
});
test.afterEach(async ({ page }, testInfo) => {
  await page.evaluate(() => { const a = window.App.ui.app; if (a.store.state.playing) a.transport.stop(); });
  expect(testInfo.errors_).toEqual([]);
});

const layoutOf = (page) => page.evaluate(() => document.getElementById('app').dataset.layout);
const state = (page, key) => page.evaluate((k) => window.App.ui.app.store.state[k], key);
const setState = (page, patch) => page.evaluate((p) => window.App.ui.app.store.set(p), patch);
const undoCount = (page) => page.evaluate(() => window.App.ui.app.store.history().undo);
const songJson = (page) => page.evaluate(() => JSON.stringify(window.App.ui.app.store.state.song));
const chip = (page, part) => page.locator(`.write-bar .part-chip[data-part="${part}"]`);
const notes = (page, part) => page.evaluate((p) => { const s = window.App.ui.app.store; return (s.state.song.patterns[s.patternIndex()].parts[p] || []).map((n) => ({ row: n.row, note: n.note, moves: n.moves || null })); }, part);
const shot = async (page, name) => {
  const board = { desktop: { tune: 'desktop-164-tune-page', drums: 'desktop-165-drums-page' }, tablet: { tune: 'tablet-136-tune-page', drums: 'tablet-137-drums-page' }, phone: { tune: 'phone-138-tune-page', drums: 'phone-139-drums-page' } };
  await page.screenshot({ path: path.join(REVIEW, board[await layoutOf(page)][name] + '.png') });
};
const open = async (page, part) => {
  await chip(page, part).click();
  if ((await layoutOf(page)) === 'phone' && !(await state(page, 'partPage'))) await page.locator('.pp-page-button').click();
  await expect(page.locator('.write.part-page')).toHaveAttribute('data-page', part);
};

test('a part chip opens that part\'s own page, as the boards: Back, name and channel, mute, strip, editor and cards', async ({ page }) => {
  const layout = await layoutOf(page);
  await expect(page.locator('.write.part-page')).toHaveCount(0);
  await open(page, 'tune');
  expect(await state(page, 'partPage')).toBe('tune');
  expect(await state(page, 'part')).toBe('tune');
  const back = page.getByRole('button', { name: 'Back to the whole song' });
  await expect(back).toBeVisible();
  const b = await back.boundingBox();
  expect(b.x).toBeLessThan(layout === 'phone' ? 120 : 40);        // top left (a phone's rail is on its left)
  const title = page.locator('.part-page-title');
  await expect(title).toContainText('Tune');
  await expect(title.locator('.part-page-channel')).toHaveText(/^A\b/);
  const mute = page.locator('.part-page-mute');
  await expect(mute).toBeVisible();
  await expect(mute).toHaveText(layout === 'phone' ? 'Mute others' : 'Mute the other parts');
  await expect(mute).toHaveAttribute('aria-pressed', 'false');
  if (layout !== 'phone') {
    await expect(page.locator('.part-page-note')).toContainText('Tune on its own');
    await expect(page.locator('.part-page-note')).toContainText('The other parts keep playing and show faintly, for company.');
  }
  await expect(page.locator('.timebar:visible').first()).toBeVisible();
  await expect(page.locator('.roll-grid:visible')).toHaveCount(1);
  await expect(page.locator('.part-page-sound-card')).toBeVisible();
  await expect(page.locator('.part-page-moves-card')).toBeVisible();
  await expect(page.locator('.part-page-beat-card')).toBeHidden();
  if (layout !== 'phone') {
    await expect(page.locator('.part-page-sound-card .part-page-card-title')).toHaveText('Sound for Tune');
    await expect(page.locator('.part-page-moves-card .part-page-card-title')).toHaveText('Movements for Tune');
    await expect(page.getByRole('button', { name: 'Change sound' })).toBeVisible();
  }
  // the part on the page is the chip lit as "This part"; the other parts' notes are drawn faintly
  await expect(chip(page, 'tune')).toHaveClass(/editing/);
  const other = await page.evaluate(() => Number(getComputedStyle(document.querySelector('.roll-note[data-part="bass"], .roll-note[data-part="chords"]')).opacity));
  expect(other).toBeLessThan(0.5);
  // nothing inside the viewport is cut off to the right
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  await shot(page, 'tune');
});

test('Chords and Bass have their own pages, and the chips row moves from one page to another', async ({ page }) => {
  await open(page, 'chords');
  await expect(page.locator('.part-page-title')).toContainText('Chords');
  await expect(page.locator('.roll-grid:visible')).toHaveCount(1);
  await chip(page, 'bass').click();
  await expect(page.locator('.write.part-page')).toHaveAttribute('data-page', 'bass');
  expect(await state(page, 'part')).toBe('bass');
  await expect(page.locator('.part-page-title')).toContainText('Bass');
  await expect(page.locator('.part-page-sound-card')).toBeVisible();
});

test('Drums has its own page: the larger drum grid, the beat card and no roll', async ({ page }) => {
  const layout = await layoutOf(page);
  await open(page, 'drums');
  await expect(page.locator('.part-page-title')).toContainText('Drums');
  await expect(page.locator('.drum-grid')).toBeVisible();
  await expect(page.locator('.roll')).toBeHidden();
  await expect(page.locator('.part-page-sound-card')).toBeHidden();
  await expect(page.locator('.part-page-beat-card')).toBeVisible();
  await expect(page.getByRole('button', { name: layout === 'phone' ? 'Pick a beat' : 'Pick another beat' })).toBeVisible();
  if (layout !== 'phone') await expect(page.getByRole('button', { name: 'Clear the grid' })).toBeVisible();   // the phone board has no Clear
  if (layout !== 'phone') await expect(page.locator('.part-page-note')).toContainText('Drums on their own');
  await shot(page, 'drums');
});

test('Clear the grid empties the block\'s drum hits as one Undo step, and Undo brings them back', async ({ page }) => {
  if ((await layoutOf(page)) === 'phone') test.skip(true, 'the phone board has no Clear the grid');
  await open(page, 'drums');
  const before = await undoCount(page);
  const hits = await page.evaluate(() => { const s = window.App.ui.app.store; return s.state.song.patterns[s.patternIndex()].parts.drums.length; });
  expect(hits).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Clear the grid' }).click();
  expect(await undoCount(page)).toBe(before + 1);
  expect(await page.evaluate(() => { const s = window.App.ui.app.store; return s.state.song.patterns[s.patternIndex()].parts.drums.length; })).toBe(0);
  await page.evaluate(() => window.App.ui.app.store.undo());
  expect(await page.evaluate(() => { const s = window.App.ui.app.store; return s.state.song.patterns[s.patternIndex()].parts.drums.length; })).toBe(hits);
});

test('editing on the page works as on the Write page: a note placed and a movement are each one Undo step', async ({ page }) => {
  await open(page, 'tune');
  const before = await undoCount(page);
  const count = (await notes(page, 'tune')).length;
  // a movement with nothing chosen goes to the whole part
  await page.locator('.part-page-move[data-move="vibrato"]').click();
  expect(await undoCount(page)).toBe(before + 1);
  const all = await notes(page, 'tune');
  expect(all.every((n) => n.moves && n.moves.vibrato)).toBe(true);
  await expect(page.locator('.part-page-move[data-move="vibrato"]')).toHaveAttribute('aria-pressed', 'true');
  if ((await layoutOf(page)) !== 'phone') await expect(page.locator('.part-page-move[data-move="vibrato"]')).toContainText('on ' + count + ' notes');
  // again takes it from all of them, in one more step
  await page.locator('.part-page-move[data-move="vibrato"]').click();
  expect(await undoCount(page)).toBe(before + 2);
  expect((await notes(page, 'tune')).every((n) => !n.moves)).toBe(true);
  // a note placed with the pencil, as on the Write page
  const roll = page.getByRole('group', { name: 'Piano roll' });
  const key = page.locator('.roll-key[data-note="64"]');
  await key.scrollIntoViewIfNeeded();
  const k = await key.boundingBox();
  const r = await roll.boundingBox();
  const at = { x: r.x + Math.min(r.width, (await page.evaluate(() => window.innerWidth)) - r.x) * 0.6, y: k.y + k.height / 2 };
  if ((await layoutOf(page)) === 'desktop') await page.mouse.click(at.x, at.y);
  else await page.touchscreen.tap(at.x, at.y);
  expect(await undoCount(page)).toBe(before + 3);
  expect((await notes(page, 'tune')).length).toBe(count + 1);
  // with that note chosen the movement goes to it alone
  await page.locator('.part-page-move[data-move="echo"]').click();
  expect(await undoCount(page)).toBe(before + 4);
  const now = await notes(page, 'tune');
  expect(now.filter((n) => n.moves && n.moves.echo).length).toBe(1);
  // Undo takes each step back, one at a time
  await page.evaluate(() => window.App.ui.app.store.undo());
  expect((await notes(page, 'tune')).filter((n) => n.moves && n.moves.echo).length).toBe(0);
});

test('the other parts are heard by default; muting is for the visit, leaves the song alone and ends on Back', async ({ page }) => {
  const layout = await layoutOf(page);
  await open(page, 'tune');
  expect((await state(page, 'partListening')).mute).toEqual([]);
  expect(await state(page, 'otherMuted')).toBe(false);
  const json = await songJson(page);
  const undo = await undoCount(page);
  const mute = page.locator('.part-page-mute');
  await mute.click();
  await expect(mute).toHaveAttribute('aria-pressed', 'true');
  await expect(mute).toHaveText(layout === 'phone' ? 'Others muted' : 'Other parts muted');
  expect((await state(page, 'partListening')).mute.slice().sort()).toEqual(['bass', 'chords', 'drums']);
  expect(await songJson(page)).toBe(json);
  expect(await undoCount(page)).toBe(undo);
  // on another part's page the muting follows the page
  await chip(page, 'drums').click();
  expect((await state(page, 'partListening')).mute.slice().sort()).toEqual(['bass', 'chords', 'tune']);
  await expect(page.locator('.part-page-mute')).toHaveAttribute('aria-pressed', 'true');
  // turned off, all are heard again
  await page.locator('.part-page-mute').click();
  await expect(page.locator('.part-page-mute')).toHaveAttribute('aria-pressed', 'false');
  expect((await state(page, 'partListening')).mute).toEqual([]);
  // muted again, then Back: the visit's muting ends
  await page.locator('.part-page-mute').click();
  await page.getByRole('button', { name: 'Back to the whole song' }).click();
  expect((await state(page, 'partListening')).mute).toEqual([]);
  expect(await state(page, 'otherMuted')).toBe(false);
  expect(await songJson(page)).toBe(json);
});

test('what was muted before the visit is muted again after it', async ({ page }) => {
  await setState(page, { partListening: { mute: ['bass'], solo: [], giveRoom: false } });
  await open(page, 'tune');
  await page.locator('.part-page-mute').click();
  await page.getByRole('button', { name: 'Back to the whole song' }).click();
  expect((await state(page, 'partListening')).mute).toEqual(['bass']);
});

test('Back to the whole song keeps the place, the chosen note and the playing', async ({ page }) => {
  await setState(page, { position: 1 });
  await open(page, 'tune');
  await setState(page, { note: { part: 'tune', index: 2 }, selection: [{ part: 'tune', index: 2 }] });
  await page.evaluate(() => window.App.ui.app.transport.play());
  await expect.poll(() => state(page, 'playing')).toBe(true);
  const position = await state(page, 'position');
  await page.getByRole('button', { name: 'Back to the whole song' }).click();
  await expect(page.locator('.write.part-page')).toHaveCount(0);
  expect(await state(page, 'partPage')).toBe(null);
  expect(await state(page, 'playing')).toBe(true);
  expect(await state(page, 'note')).toEqual({ part: 'tune', index: 2 });
  expect((await state(page, 'selection')).length).toBe(1);
  expect(await state(page, 'position')).toBeGreaterThanOrEqual(0);
  expect(position).toBeGreaterThanOrEqual(0);
  // The chosen note's quick bar takes the chips' place on a phone (board phone-205).
  if ((await layoutOf(page)) === 'phone') await expect(page.locator('.quick-bar')).toBeVisible();
  else await expect(chip(page, 'tune')).toBeVisible();
});

test('Escape goes back when no dialog is open, and does not while one is', async ({ page }) => {
  await open(page, 'bass');
  await page.evaluate(() => window.App.ui.keyChooser.openAt(document.querySelector('.write-bar')));
  await expect(page.getByRole('dialog', { name: 'Key' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Key' })).toHaveCount(0);
  expect(await state(page, 'partPage')).toBe('bass');
  await page.locator('.roll-grid:visible').focus();
  await page.keyboard.press('Escape');
  await expect(page.locator('.write.part-page')).toHaveCount(0);
  expect(await state(page, 'partPage')).toBe(null);
});

test('leaving Write ends the page', async ({ page }) => {
  await open(page, 'tune');
  await page.locator('.part-page-mute').click();
  await setState(page, { stage: 'song' });
  await expect.poll(() => state(page, 'partPage')).toBe(null);
  expect((await state(page, 'partListening')).mute).toEqual([]);
});

test('the background level sets how faint the other parts are, at once, on the page and on the Write page', async ({ page }) => {
  const fade = () => page.evaluate(() => Number(getComputedStyle(document.querySelector('.roll-note[data-part="bass"], .roll-note[data-part="chords"]')).opacity));
  expect(await state(page, 'backgroundLevel')).toBeLessThan(50);       // fainter than the first board's half strength
  await open(page, 'tune');
  await setState(page, { backgroundLevel: 100 });
  expect(await fade()).toBe(1);
  await setState(page, { backgroundLevel: 20 });
  expect(await fade()).toBeCloseTo(0.2, 2);
  expect(await page.evaluate(() => document.getElementById('app').style.getPropertyValue('--bg-items'))).toBe('0.2');
  await page.getByRole('button', { name: 'Back to the whole song' }).click();
  expect(await fade()).toBeCloseTo(0.2, 2);
});

test('Settings\' "Background items" slider changes the faintness with a live preview, and is kept', async ({ page }) => {
  if ((await layoutOf(page)) !== 'desktop') test.skip(true, 'Settings is opened from the Pro menu bar, which the desktop has');
  await open(page, 'tune');
  await setState(page, { view: 'pro' });
  await page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('menu', { name: 'File' }).getByRole('menuitem', { name: 'Settings…' }).click();
  const d = page.getByRole('dialog', { name: 'Settings' });
  await d.locator('.settings-section', { hasText: 'Look' }).click();
  const slider = d.getByRole('slider', { name: 'Background items' });
  const sample = d.locator('.settings-level-note.other');
  await expect(sample).toBeVisible();
  await slider.fill('90');
  expect(await sample.evaluate((el) => Number(el.style.opacity))).toBeCloseTo(0.9, 2);
  await slider.fill('25');
  expect(await sample.evaluate((el) => Number(el.style.opacity))).toBeCloseTo(0.25, 2);
  expect(await state(page, 'backgroundLevel')).toBe(25);
  await page.keyboard.press('Escape');
  await page.reload();
  await page.evaluate(() => window.App.ui.app.ready);
  expect(await state(page, 'backgroundLevel')).toBe(25);
  expect(await state(page, 'partPage')).toBe(null);
});
