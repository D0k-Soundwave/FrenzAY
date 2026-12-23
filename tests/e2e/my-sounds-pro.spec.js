// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-011, SND-026, NFR-006, NFR-007. My sounds in Pro view
// (docs/design/my-sounds.md 3 to 5; board desktop-44; help text AX): the
// left panel's Library tab with the families, My sounds as a table grouped
// by category with where each sound came from, its range and its resource
// badges; a click hears an example and shows the sound at the side, a
// double-click uses it; Choose, Shift-click and Save the chosen sounds; Put
// this example in the part as one step of undo; File > Open with a sounds file; the
// Settings switch for keeping sounds in this browser; a MIDI keyboard on
// Play it. Review pictures of the board go to the review folder (tests/helpers/review-dir.js).
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { reviewDir } = require('../helpers/review-dir.js');
const { PLATFORM } = require('../helpers/e2e-sets.js');
const path = require('node:path');

const REVIEW = reviewDir();

const SOUNDS = [
  { id: 'mine-1', name: 'Glass lead', category: 'lead', added: 3, heart: true, from: { how: 'made' }, range: [60, 84], sound: { volume: 'F|C' } },
  { id: 'mine-2', name: 'Bell tune', category: 'lead', added: 2, from: { how: 'imported', file: 'harbour-lights.pt3' }, range: [60, 79], sound: { volume: 'FDB97|5' } },
  { id: 'mine-3', name: 'Deep buzz bass', category: 'bass', added: 1, from: { how: 'imported', file: 'harbour-lights.pt3' }, range: [33, 45], sound: { volume: 'F|D', buzz: { shape: 8 }, lite: { volume: 'F|D' } } },
  { id: 'mine-4', name: 'Thump kick', category: 'kick', added: 5, from: { how: 'imported', file: 'night-drive.stc' }, sound: { volume: 'FA6|0', pitch: [0, -5, -10] } },
  { id: 'mine-5', name: 'Odd zap', category: 'other', added: 4, from: { how: 'made' }, sound: { volume: 'F|8', pitch: [12, 0] } }
];

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  test.skip(await page.evaluate(() => document.getElementById('app').dataset.layout) !== 'desktop', 'desktop layout only');
  await page.evaluate((l) => window.App.platform.ready().then((a) => Promise.all([
    a.setSetting('tips', { seen: {}, enabled: false }), a.setSetting('my-sounds', l), a.setSetting('my-sounds-hearts', []),
    a.setSetting('my-sounds-store', 'yes'), a.setSetting('my-sounds-warned', true)
  ])), SOUNDS);
  await page.reload();
  await page.evaluate(() => window.App.ui.app.ready);
  if (await page.locator('.dialog.restore').count()) await page.keyboard.press('Escape');
  await page.evaluate(() => {
    const app = window.App.ui.app;
    // On a laptop the project panel starts as a rail; the Library tab is in the open panel.
    app.store.set({ start: false, view: 'pro', panels: { left: 'docked' } });
    const song = window.App.core.createSong({ rows: 32 });
    song.title = 'Neon Harbour';
    song.key = { fifths: 0, mode: 'minor' };
    app.store.setSong(song);
  });
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const panel = (page) => page.locator('aside.project');
const libraryTab = (page) => panel(page).getByRole('tab', { name: 'Library' });
const projectTab = (page) => panel(page).getByRole('tab', { name: 'Project' });
const mineMain = (page) => page.locator('section.sounds .mine-main');
const side = (page) => page.locator('section.sounds .mine-side');
const row = (page, name) => mineMain(page).locator('.mine-row', { hasText: name });
const fileButton = (page) => page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name: 'File', exact: true });
const fileItem = (page, name) => page.getByRole('menu', { name: 'File' }).getByRole('menuitem', { name });
const setting = (page, key) => page.evaluate((k) => window.App.platform.ready().then((a) => a.getSetting(k)), key);
const songJson = (page) => page.evaluate(() => JSON.stringify(window.App.ui.app.store.state.song));

async function openMine(page) {
  await libraryTab(page).click();
  await expect(panel(page).locator('.sound-family').first()).toBeVisible({ timeout: 8000 });
  await panel(page).locator('.sound-family', { hasText: 'My sounds' }).click();
  await expect(mineMain(page)).toBeVisible();
}

test('the Library tab shows the families in the left panel; My sounds is a table by category; Project goes back', async ({ page }) => {
  await openMine(page);
  await expect(libraryTab(page)).toHaveAttribute('aria-selected', 'true');
  await expect(panel(page).locator('.sound-family .family-name').first()).toHaveText('My sounds');
  await expect(page.locator('.studio-host')).toBeHidden();
  await expect(mineMain(page).locator('.mine-table-head')).toContainText(['Name']);
  await expect(mineMain(page).locator('.mine-group .mine-group-name')).toHaveText(['Lead', 'Bass', 'Kick', 'Other']);
  // Pro: favourites first inside each category.
  await expect(mineMain(page).locator('.mine-row .mine-row-name')).toHaveText(['Glass lead', 'Bell tune', 'Deep buzz bass', 'Thump kick', 'Odd zap']);
  await expect(row(page, 'Bell tune').locator('.mine-row-from')).toHaveText('Imported from harbour-lights.pt3');
  await expect(row(page, 'Glass lead').locator('.mine-row-from')).toHaveText('Made');
  await expect(row(page, 'Thump kick').locator('.mine-row-range')).toHaveText('One key');
  await expect(row(page, 'Deep buzz bass').locator('.badge')).toHaveText(['uses buzz']);
  await expect(page.locator('footer.status .status-hint')).toHaveText('Click a sound to hear an example · double-click to use it for the selected part');
  await page.screenshot({ path: path.join(REVIEW, 'desktop-44-my-sounds-pro.png') });
  await projectTab(page).click();
  await expect(projectTab(page)).toHaveAttribute('aria-selected', 'true');
  await expect(panel(page).locator('.sound-family')).toHaveCount(0);
  await expect(mineMain(page)).toBeHidden();
});

test('a click hears an example and shows the sound at the side; a double-click uses it; Put this example writes the part as one undo step', async ({ page }) => {
  await openMine(page);
  await page.evaluate(() => {
    window.__played = 0;
    const t = window.App.ui.app.transport;
    const was = t.soundParts;
    t.soundParts = function () { window.__played += 1; return was.apply(this, arguments); };
  });
  const before = await songJson(page);
  await row(page, 'Bell tune').locator('.mine-row-name').click();
  await expect(side(page).locator('.sound-panel-name')).toHaveText('Bell tune');
  await expect(side(page).locator('.mine-example')).toHaveText('Stop');
  await expect(side(page).locator('.mine-example-playing')).toHaveText('Playing an example of Bell tune');
  await expect.poll(() => page.evaluate(() => window.__played)).toBeGreaterThanOrEqual(1);
  expect(await songJson(page)).toBe(before);
  await side(page).locator('.mine-example').click();
  await expect(side(page).locator('.mine-example-playing')).toBeHidden();

  await row(page, 'Glass lead').locator('.mine-row-name').dblclick();
  await expect.poll(() => page.evaluate(() => window.App.core.partSoundsOf(window.App.ui.app.store.state.song).tune.name)).toBe('Glass lead');

  const put = side(page).getByRole('button', { name: 'Put this example in the Tune' });
  await expect(put).toBeVisible();
  await put.click();
  const tune = await page.evaluate(() => window.App.ui.app.store.state.song.patterns[0].parts.tune);
  expect(tune.length).toBeGreaterThan(1);
  await page.evaluate(() => window.App.ui.app.store.undo());
  expect(await page.evaluate(() => ((window.App.ui.app.store.state.song.patterns[0].parts || {}).tune || []).length)).toBe(0);
  // Not offered for a drum: the example is a beat, not notes for the part.
  await row(page, 'Thump kick').locator('.mine-row-name').click();
  await expect(side(page).locator('.mine-example-use')).toBeHidden();
});

test('Choose: ticks, Shift-click picks a run, the count, and Save the chosen sounds writes one file', async ({ page }) => {
  await openMine(page);
  await page.evaluate(() => window.App.platform.ready().then((a) => {
    window.__saved = null;
    a.saveFile = (name, bytes) => { window.__saved = { name, text: new TextDecoder().decode(bytes) }; return Promise.resolve({ ok: true, name }); };
  }));
  const save = mineMain(page).getByRole('button', { name: 'Save the chosen sounds…' });
  await expect(save).toBeHidden();
  await expect(mineMain(page).locator('.mine-row .mine-tick')).toHaveCount(0);
  await mineMain(page).getByRole('button', { name: 'Choose' }).click();
  await expect(mineMain(page).locator('.mine-row .mine-tick')).toHaveCount(5);
  await row(page, 'Glass lead').locator('.mine-tick').click();
  await row(page, 'Deep buzz bass').locator('.mine-tick').click({ modifiers: ['Shift'] });
  await expect(mineMain(page).locator('.mine-chosen')).toHaveText('3 chosen');
  await row(page, 'Bell tune').locator('.mine-tick').click();
  await expect(mineMain(page).locator('.mine-chosen')).toHaveText('2 chosen');
  await save.click();
  await expect.poll(() => page.evaluate(() => window.__saved && window.__saved.name)).not.toBeNull();
  const saved = await page.evaluate(() => JSON.parse(window.__saved.text));
  expect(saved.sounds.map((s) => s.name)).toEqual(['Glass lead', 'Deep buzz bass']);
  await expect(page.locator('footer.status')).toContainText('Saved ');
});

test('File > Open… with a sounds file shows My sounds and the Pro sheet with Tick all, Tick none and Leave out', PLATFORM, async ({ page }) => {
  await expect(panel(page)).toBeVisible();
  // The browser's own file picker cannot be driven by a test: the ordinary file chooser is used.
  await page.evaluate(() => { window.showOpenFilePicker = undefined; });
  const chooser = page.waitForEvent('filechooser');
  await fileButton(page).click();
  await fileItem(page, 'Open…').click();
  const fc = await chooser;
  // The sounds screens load on first use: Import sounds used to load them, Open loads them only for a sounds file.
  const text = await page.evaluate(() => window.App.load('sounds').then(() => window.App.ui.mySoundsModel.writeSoundFile([
    { name: 'Tick hat', category: 'hat', sound: { volume: 'C61|0', noise: { period: 1, all: true }, toneOff: { all: true } } }
  ]).text));
  const ext = await page.evaluate(() => window.App.identity.soundFileExtension);
  await fc.setFiles([{ name: 'kit' + ext, mimeType: 'application/json', buffer: Buffer.from(text) }]);
  const sheet = page.getByRole('dialog', { name: 'Sounds found' });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'Tick all' })).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'Tick none' })).toBeVisible();
  await expect(sheet.getByText('Leave out sounds I already have')).toBeVisible();
  await expect(sheet.locator('.found-cat')).toHaveText(['Hat']);
  // The example's notes are not offered in the sheet (only in My sounds and the library).
  await expect(sheet.getByText(/Put this example/)).toHaveCount(0);
  await sheet.getByRole('button', { name: 'Keep the ticked sounds' }).click();
  await expect(libraryTab(page)).toHaveAttribute('aria-selected', 'true');
  await expect(row(page, 'Tick hat')).toBeVisible();
});

test('Settings, Saving: the switch for keeping sounds in this browser', async ({ page }) => {
  await openMine(page);
  await fileButton(page).click();
  await fileItem(page, 'Settings…').click();
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  await dialog.locator('.settings-section', { hasText: 'Saving' }).click();
  const keep = dialog.getByRole('switch', { name: 'Keep My sounds in this browser' });
  await expect(keep).toHaveAttribute('aria-checked', 'true');
  await keep.click();
  await expect(keep).toHaveAttribute('aria-checked', 'false');
  await expect.poll(() => setting(page, 'my-sounds-store')).toBe('no');
  await expect.poll(() => setting(page, 'my-sounds')).toEqual([]);
  await page.keyboard.press('Escape');
  // Still here for this visit.
  await expect(row(page, 'Glass lead')).toBeVisible();
  await fileButton(page).click();
  await fileItem(page, 'Settings…').click();
  await dialog.locator('.settings-section', { hasText: 'Saving' }).click();
  await expect(keep).toHaveAttribute('aria-checked', 'false');
  await keep.click();
  await expect.poll(() => setting(page, 'my-sounds-store')).toBe('yes');
  await expect.poll(async () => (await setting(page, 'my-sounds') || []).length).toBe(5);
});

test('Play it: a MIDI keyboard plays the sound, and nothing is written into the song', async ({ page }) => {
  await page.evaluate(() => {
    const input = { onmidimessage: null };
    window.__midiInput = input;
    const inputs = new Map([['in-1', input]]);
    navigator.requestMIDIAccess = () => Promise.resolve({ inputs, onstatechange: null });
    window.App.ui.app.store.set({ useMidi: true });
  });
  await openMine(page);
  await row(page, 'Glass lead').locator('.mine-row-name').click();
  await side(page).locator('.mine-example').click();
  await page.evaluate(() => {
    window.__heard = [];
    const t = window.App.ui.app.transport;
    const was = t.soundParts;
    t.soundParts = function (parts) { window.__heard.push(parts.tune && parts.tune[0] ? parts.tune[0].note : null); return was.apply(this, arguments); };
  });
  const before = await songJson(page);
  await side(page).getByRole('button', { name: 'Play it' }).click();
  await expect(mineMain(page).locator('.mine-keys')).toBeVisible();
  await expect.poll(() => page.evaluate(() => typeof window.__midiInput.onmidimessage)).toBe('function');
  await page.evaluate(() => window.__midiInput.onmidimessage({ data: new Uint8Array([0x90, 67, 100]) }));
  await expect.poll(() => page.evaluate(() => window.__heard)).toContain(67);
  // A note-on with no loudness is a note-off: nothing sounds.
  const n = await page.evaluate(() => window.__heard.length);
  await page.evaluate(() => window.__midiInput.onmidimessage({ data: new Uint8Array([0x90, 69, 0]) }));
  expect(await page.evaluate(() => window.__heard.length)).toBe(n);
  expect(await songJson(page)).toBe(before);
  await mineMain(page).locator('.mine-keys').getByRole('button', { name: 'Close' }).click();
  // Closed, the small keyboard takes no more notes: a MIDI keyboard follows the Keys choice on the screen with
  // the focus instead (UIX-042; one input path), so the listener stays while the setting is on.
  await expect(mineMain(page).locator('.mine-keys')).toBeHidden();
  const m = await page.evaluate(() => window.__heard.length);
  await page.evaluate(() => window.__midiInput.onmidimessage({ data: new Uint8Array([0x90, 71, 100]) }));
  await page.waitForTimeout(200);
  expect(await page.evaluate((from) => window.__heard.slice(from), m)).not.toContain(71);
  expect(await songJson(page)).toBe(before);
});

test('a library sound in Pro: Hear an example, Play it, and Put this example in the Tune as one undo step', async ({ page }) => {
  await libraryTab(page).click();
  await expect(panel(page).locator('.sound-family').first()).toBeVisible({ timeout: 8000 });
  await panel(page).locator('.sound-family', { hasText: 'Band' }).click();
  const card = page.locator('section.sounds .sound-card').first();
  await expect(card).toBeVisible();
  await card.click();
  const lib = page.locator('section.sounds .sound-panel');
  await expect(lib.locator('.lib-example')).toHaveText('Hear an example');
  await expect(lib.getByRole('button', { name: 'Play it' })).toBeVisible();
  const put = lib.getByRole('button', { name: 'Put this example in the Tune' });
  await expect(put).toBeVisible();
  const undoBefore = await page.evaluate(() => window.App.ui.app.store.history().undo);
  await put.click();
  const tune = await page.evaluate(() => window.App.ui.app.store.state.song.patterns[0].parts.tune);
  expect(tune.length).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.App.ui.app.store.history().undo)).toBe(undoBefore + 1);
});
