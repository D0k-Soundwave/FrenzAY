// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-001, UIX-017, EDT-009, EDT-010, EDT-011. The Pro menu items built
// from the Simple tools and the new settings (docs/design/menus.md): Tempo,
// Key and time, Made for, Check my song, Tap tempo, Record, Choose and Make a
// sound, Tidy timing, the pattern items, Keys, Glossary, and the two View
// settings Show note names as and Numbers in.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { PLATFORM } = require('../helpers/e2e-sets.js');
const { startInPro } = require('../helpers/start-in-pro.js');

startInPro(test);

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const nav = (page) => page.getByRole('navigation', { name: 'Main menu' });
const button = (page, name) => nav(page).getByRole('button', { name, exact: true });
const menu = (page, name) => page.getByRole('menu', { name, exact: true });
const pick = (page, menuName, item, role) => menu(page, menuName).getByRole(role || 'menuitem', { name: item, exact: true });
async function choose(page, menuName, item) { await button(page, menuName).click(); await pick(page, menuName, item).click(); }
// A row of Edit's "On the chosen notes" list.
async function chooseChosen(page, item) { await button(page, 'Edit').click(); await pick(page, 'Edit', 'On the chosen notes').click(); await pick(page, 'Edit', item).click(); }
// Settings, Look: the page the notes' names and the numbers are set on.
async function openLook(page) {
  await button(page, 'File').click();
  await pick(page, 'File', 'Settings…').click();
  await page.getByRole('dialog', { name: 'Settings' }).locator('.settings-section', { hasText: 'Look' }).click();
}
const run = (page, fn, arg) => page.evaluate(fn, arg);
const typeTwoNotes = (page) => run(page, () => {
  const s = window.App.ui.app.store;
  s.edit(() => window.App.ui.tracker.editCell(window.App.ui.gridPattern(s), 0, 0, { note: 60, sample: 0 }), { pattern: 0, channel: 0, row: 0 });
  s.edit(() => window.App.ui.tracker.editCell(window.App.ui.gridPattern(s), 0, 1, { note: 62, sample: 0 }), { pattern: 0, channel: 0, row: 1 });
});

test('Song: Tempo and Key and time open the Simple boxes over Pro; Tap tempo puts the tap button in hand', async ({ page }) => {
  await choose(page, 'Song', 'Tempo…');
  await expect(page.locator('.tempo-box')).toBeVisible();
  await expect(page.locator('.tempo-box .tempo-slider')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.tempo-box')).toHaveCount(0);
  await choose(page, 'Song', 'Key and time…');
  await expect(page.locator('.key-chooser')).toBeVisible();
  await page.locator('.key-chooser .key-choice').nth(3).click();
  expect(await run(page, () => window.App.ui.app.store.state.song.key)).toBeTruthy();
  await page.keyboard.press('Escape');
  await choose(page, 'Song', 'Tap tempo…');
  await expect(page.locator('.tempo-box .tap-button')).toBeFocused();
});

test('Song: Made for chooses the machine and the chip, each one undoable edit', async ({ page }) => {
  await choose(page, 'Song', 'Made for…');
  const dialog = page.getByRole('dialog', { name: 'Made for' });
  await expect(dialog).toBeVisible();
  // The choices are the app's segmented control, in a column after their labels; Close is a plain button.
  await expect(dialog.locator('.segments[role=radiogroup]')).toHaveCount(2);
  await expect(dialog.getByRole('radiogroup', { name: 'Machine' })).toBeVisible();
  await expect(dialog.getByRole('radiogroup', { name: 'Chip' })).toBeVisible();
  const [labelBox, groupBox] = await Promise.all([dialog.locator('.made-for-label').first().boundingBox(), dialog.locator('.made-for-group').first().boundingBox()]);
  expect(groupBox.x).toBeGreaterThan(labelBox.x + labelBox.width);
  await expect(dialog.getByRole('button', { name: 'Close' })).not.toHaveClass(/primary/);
  await dialog.getByRole('radio', { name: 'Pentagon' }).click();
  await expect.poll(() => run(page, () => window.App.ui.app.store.state.song.target.machine)).toBe('PENTAGON');
  await dialog.getByRole('radio', { name: 'YM2149' }).click();
  await expect.poll(() => run(page, () => window.App.ui.app.store.state.song.target.chipType[0])).toBe('YM');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await run(page, () => window.App.ui.app.store.undo());
  expect(await run(page, () => window.App.ui.app.store.state.song.target.chipType[0])).toBe('AY');
});

// CNV-001: the machine choice changes the chip clock; the song's own periods
// are retuned by default so each note keeps its pitch, and the report is told.
test('Made for: a machine with another chip clock retunes the song, tells what moved, and is one undo', async ({ page }) => {
  await run(page, () => {
    const s = window.App.ui.app.store;
    s.edit((song) => { song.tuning = { kind: 'table', periods: Array.from({ length: 96 }, () => 1000) }; return true; });
  });
  await choose(page, 'Song', 'Made for…');
  const dialog = page.getByRole('dialog', { name: 'Made for' });
  const keep = dialog.getByRole('checkbox');
  await expect(keep).toBeChecked();
  await expect(dialog.locator('.made-for-report')).toHaveCount(0);
  await dialog.getByRole('radio', { name: 'Pentagon' }).click();
  await expect.poll(() => run(page, () => window.App.ui.app.store.state.song.target.machine)).toBe('PENTAGON');
  expect(await run(page, () => window.App.ui.app.store.state.song.target.clock)).toBe(1750000);
  // 1000 * 1,750,000 / 1,773,400 = 986.8, so 987 [C]
  expect(await run(page, () => window.App.ui.app.store.state.song.tuning.periods[0])).toBe(987);
  await expect(dialog.locator('.made-for-report')).toContainText('1.7734 MHz to 1.7500 MHz');
  await expect(dialog.locator('.made-for-report')).toContainText('96 values retuned');
  await page.keyboard.press('Escape');
  await run(page, () => window.App.ui.app.store.undo());
  expect(await run(page, () => window.App.ui.app.store.state.song.target.clock)).toBe(1773400);
  expect(await run(page, () => window.App.ui.app.store.state.song.tuning.periods[0])).toBe(1000);
});

test('Made for: with the retune box off the periods are kept as they are; the chip alone moves nothing', async ({ page }) => {
  await run(page, () => {
    const s = window.App.ui.app.store;
    s.edit((song) => { song.tuning = { kind: 'table', periods: Array.from({ length: 96 }, () => 1000) }; return true; });
  });
  await choose(page, 'Song', 'Made for…');
  const dialog = page.getByRole('dialog', { name: 'Made for' });
  await dialog.getByRole('radio', { name: 'YM2149' }).click();
  await expect.poll(() => run(page, () => window.App.ui.app.store.state.song.target.chipType[0])).toBe('YM');
  expect(await run(page, () => window.App.ui.app.store.state.song.tuning.periods[0])).toBe(1000);
  await dialog.getByRole('checkbox').uncheck();
  await dialog.getByRole('radio', { name: 'Pentagon' }).click();
  await expect.poll(() => run(page, () => window.App.ui.app.store.state.song.target.clock)).toBe(1750000);
  expect(await run(page, () => window.App.ui.app.store.state.song.tuning.periods[0])).toBe(1000);
});

test('The top bar Chip box opens the Convert Chip view, where the machine can be switched (UIX-022)', async ({ page }) => {
  const chip = page.locator('.chip-button');
  await expect(chip).toBeEnabled();
  await chip.click();
  await expect(page.locator('.convert-tab[data-tab="chip"]')).toHaveAttribute('aria-selected', 'true');
  await page.locator('.convert-clock-option[data-machine="PENTAGON"]').click();
  await page.locator('.convert-switch').click();
  await expect.poll(() => run(page, () => window.App.ui.app.store.state.song.target.machine)).toBe('PENTAGON');
  await expect(chip).toContainText('Pentagon');
});

test('Song: Tempo and Key and time hang under the top bar Tempo box, not under the menu bar', async ({ page }) => {
  const tempo = await page.locator('.readout.tempo').boundingBox();
  await choose(page, 'Song', 'Tempo…');
  const box = await page.locator('.tempo-box').boundingBox();
  expect(box.y).toBeGreaterThanOrEqual(tempo.y + tempo.height - 2);
  expect(Math.abs(box.x - tempo.x)).toBeLessThan(80);
  await page.keyboard.press('Escape');
  await choose(page, 'Song', 'Key and time…');
  const key = await page.locator('.key-chooser').boundingBox();
  expect(key.y).toBeGreaterThanOrEqual(tempo.y + tempo.height - 2);
  await page.keyboard.press('Escape');
});

test('Song: Check my song runs the check from Pro', async ({ page }) => {
  await choose(page, 'Song', 'Check my song');
  await expect.poll(() => run(page, () => !!window.App.ui.fixes && window.App.ui.fixes.isOpen())).toBe(true);
});

test('Settings, Look: Numbers in and Show note names as change the grid, never the song, and are kept', PLATFORM, async ({ page }) => {
  await typeTwoNotes(page);
  const before = await run(page, () => JSON.stringify(window.App.ui.app.store.state.song));
  await expect(page.locator('.tracker').first()).toContainText('C-4');
  // Settings, Look holds both (board desktop-208).
  await openLook(page);
  await page.getByRole('radiogroup', { name: 'Show note names as' }).getByRole('radio', { name: 'C4', exact: true }).click();
  await expect(page.locator('.tracker').first()).toContainText('C4');
  await expect(page.locator('.tracker').first()).not.toContainText('C-4');
  await page.getByRole('radiogroup', { name: 'Numbers in' }).getByRole('radio', { name: 'Decimal', exact: true }).click();
  await page.keyboard.press('Escape');
  expect(await run(page, () => window.App.ui.app.store.state.radix)).toBe('dec');
  await expect(page.locator('.tracker [aria-label="Row 015"]')).toHaveCount(1);
  await expect(page.locator('.tracker [aria-label="Row 0F"]')).toHaveCount(0);
  expect(await run(page, () => JSON.stringify(window.App.ui.app.store.state.song))).toBe(before);
  expect(await run(page, () => [window.App.platform.quick().get('radix'), window.App.platform.quick().get('noteNames')])).toEqual(['dec', 'music']);
  await page.reload();
  await page.evaluate(() => window.App.ui.app.ready);
  expect(await run(page, () => [window.App.ui.app.store.state.radix, window.App.ui.app.store.state.noteNames])).toEqual(['dec', 'music']);
});

test('Pattern: Copy, New, Rename, Length, Double and Halve are each one undoable edit', async ({ page }) => {
  await typeTwoNotes(page);
  const rows = () => run(page, () => window.App.ui.app.store.pattern().rows);
  await choose(page, 'Pattern', 'Copy pattern');
  expect(await run(page, () => [window.App.ui.app.store.state.song.positions.length, window.App.ui.app.store.state.position])).toEqual([2, 1]);
  expect(await run(page, () => window.App.ui.app.store.pattern().channels['1A'][0].note)).toBe(60);
  await choose(page, 'Pattern', 'New pattern');
  expect(await run(page, () => [window.App.ui.app.store.state.song.positions.length, window.App.ui.app.store.state.position, window.App.ui.app.store.pattern().channels['1A'][0]])).toEqual([3, 2, null]);
  await run(page, () => window.App.ui.app.store.undo());
  expect(await run(page, () => window.App.ui.app.store.state.song.positions.length)).toBe(2);
  await choose(page, 'Pattern', 'Rename…');
  await page.getByRole('dialog', { name: 'Rename…' }).getByRole('textbox').fill('Verse');
  await page.keyboard.press('Enter');
  expect(await run(page, () => window.App.ui.app.store.pattern().name)).toBe('Verse');
  await choose(page, 'Pattern', 'Pattern length…');
  await page.getByRole('dialog', { name: 'Pattern length…' }).getByRole('textbox').fill('8');
  await page.keyboard.press('Enter');
  expect(await rows()).toBe(8);
  await choose(page, 'Pattern', 'Double the pattern');
  expect(await rows()).toBe(16);
  expect(await run(page, () => window.App.ui.app.store.pattern().channels['1A'][2].note)).toBe(62);
  await choose(page, 'Pattern', 'Halve the pattern');
  expect(await rows()).toBe(8);
  await run(page, () => window.App.ui.app.store.undo());
  expect(await rows()).toBe(16);
});

test('Pattern: Halve lists the notes on the rows it would drop and keeps them unless asked', async ({ page }) => {
  await typeTwoNotes(page);
  await choose(page, 'Pattern', 'Halve the pattern');
  const dialog = page.getByRole('dialog', { name: 'Halve the pattern' });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('li')).toHaveCount(1);
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  const before = await run(page, () => window.App.ui.app.store.pattern().rows);
  await choose(page, 'Pattern', 'Halve the pattern');
  await page.getByRole('dialog', { name: 'Halve the pattern' }).getByRole('button', { name: 'Halve the pattern' }).click();
  expect(await run(page, () => window.App.ui.app.store.pattern().rows)).toBe(before / 2);
});

test('Pattern: a length that is too large is refused and the box stays open', async ({ page }) => {
  await choose(page, 'Pattern', 'Pattern length…');
  const dialog = page.getByRole('dialog', { name: 'Pattern length…' });
  await dialog.getByRole('textbox').fill('999');
  await page.keyboard.press('Enter');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('textbox')).toHaveAttribute('aria-invalid', 'true');
});

test('Edit: Tidy timing is off with nothing chosen and moves a chosen note to the nearest half beat', async ({ page }) => {
  await button(page, 'Edit').click();
  await pick(page, 'Edit', 'On the chosen notes').click();
  await expect(pick(page, 'Edit', 'Tidy timing…')).toBeDisabled();
  await page.keyboard.press('Escape');
  await run(page, () => {
    const s = window.App.ui.app.store;
    s.edit((song) => { song.patterns[0].parts = { tune: [{ row: 1, note: 60, length: 1 }] }; return true; }, { patterns: [0] });
    s.set({ note: { part: 'tune', index: 0 } });
  });
  await chooseChosen(page, 'Tidy timing…');
  // Tidy timing asks first (EDT-011); the box starts on half a beat, fully.
  await page.getByRole('dialog', { name: 'Tidy timing…' }).getByRole('button', { name: 'Tidy timing', exact: true }).click();
  await expect.poll(() => run(page, () => window.App.ui.app.store.pattern().parts.tune[0].row)).toBe(2);
});

test('Edit: Tidy timing also moves the notes in the chosen grid rows, as one undo step', async ({ page }) => {
  await run(page, () => {
    const s = window.App.ui.app.store;
    s.edit((song) => { const c = song.patterns[0].channels['1A']; c[1] = { note: 60, sample: 0 }; c[3] = { note: 62, sample: 0 }; return true; }, { patterns: [0] });
    s.set({ editMode: true, anchor: { row: 0, channel: 0 }, row: 5, channel: 0 });
  });
  const rowsOf = () => run(page, () => window.App.ui.app.store.pattern().channels['1A'].map((c, i) => (c ? i : null)).filter((i) => i !== null));
  expect(await rowsOf()).toEqual([1, 3]);
  await chooseChosen(page, 'Tidy timing…');
  await page.getByRole('dialog', { name: 'Tidy timing…' }).getByRole('button', { name: 'Tidy timing', exact: true }).click();
  await expect.poll(rowsOf).toEqual([2, 4]);
  await run(page, () => window.App.ui.app.store.undo());
  expect(await rowsOf()).toEqual([1, 3]);
});

test('Pattern: Length, Double and Halve are off for a pattern written in parts, and their hover says so', async ({ page }) => {
  await run(page, () => {
    window.App.ui.app.store.edit((song) => { song.patterns[0].parts = { tune: [{ row: 1, note: 60, length: 1 }] }; return true; }, { patterns: [0] });
  });
  const rowsBefore = await run(page, () => window.App.ui.app.store.pattern().rows);
  await button(page, 'Pattern').click();
  for (const name of ['Pattern length…', 'Double the pattern', 'Halve the pattern']) {
    const item = pick(page, 'Pattern', name);
    await expect(item).toHaveAttribute('aria-disabled', 'true');
    await item.click({ force: true });
    await expect(menu(page, 'Pattern')).toBeVisible();
  }
  await pick(page, 'Pattern', 'Double the pattern').hover();
  await expect(page.locator('.help-card')).toContainText('Not for a pattern written in parts');
  expect(await run(page, () => window.App.ui.app.store.pattern().rows)).toBe(rowsBefore);
});

test('Tools: Room map asks first, then goes to the Simple Write stage with the Chords part chosen', async ({ page }) => {
  await choose(page, 'Tools', 'Room map');
  // A Pro menu item never changes the kept view without asking (BGN-001).
  expect(await run(page, () => window.App.ui.app.store.state.view)).toBe('pro');
  await page.getByRole('button', { name: 'Switch to Simple view' }).click();
  await expect.poll(() => run(page, () => { const s = window.App.ui.app.store.state; return [s.view, s.stage, s.part]; })).toEqual(['simple', 'write', 'chords']);
});

test('View: the display choices list Tab and the line says Alt+1 to 5', async ({ page }) => {
  await button(page, 'View').click();
  await expect(pick(page, 'View', 'Tracker, Piano roll, Notation, Split or Tab').locator('.menu-key')).toHaveText('Alt+1 to 5');
  await pick(page, 'View', 'Tracker, Piano roll, Notation, Split or Tab').click();
  await expect(menu(page, 'View').getByRole('menuitemradio')).toHaveText(['Tracker', 'Piano roll', 'Notation', 'Split', 'Tab']);
  await menu(page, 'View').getByRole('menuitemradio', { name: 'Tab', exact: true }).click();
  await expect.poll(() => run(page, () => window.App.ui.app.store.state.displayMode)).toBe('tab');
});

test('The indicator settles to Autosaved once the copy is written (every 5 minutes, or when the tab is hidden)', PLATFORM, async ({ page }) => {
  await typeTwoNotes(page);
  await run(page, () => window.App.ui.app.keeper.flush());
  await expect(page.locator('.keeping')).toHaveText('Autosaved', { timeout: 8000 });
});

test('Instrument: Choose a sound and Make a sound open the Pro Sound stage and keep the view', async ({ page }) => {
  await choose(page, 'Instrument', 'Choose a sound…');
  await expect.poll(() => run(page, () => [window.App.ui.app.store.state.view, window.App.ui.app.store.state.stage])).toEqual(['pro', 'sound']);
  await run(page, () => window.App.ui.app.store.set({ stage: 'write' }));
  await choose(page, 'Instrument', 'Make a sound…');
  await expect.poll(() => run(page, () => [window.App.ui.app.store.state.view, window.App.ui.app.store.state.stage])).toEqual(['pro', 'sound']);
});

test('Instrument: Instrument Studio opens the Pro Sound stage', async ({ page }) => {
  await choose(page, 'Instrument', 'Instrument Studio');
  await expect.poll(() => run(page, () => [window.App.ui.app.store.state.view, window.App.ui.app.store.state.stage])).toEqual(['pro', 'sound']);
  await expect(page.locator('section.studio')).toBeVisible();
});

test('Instrument: Ornaments opens the Pro Chords stage', async ({ page }) => {
  await choose(page, 'Instrument', 'Ornaments');
  await expect.poll(() => run(page, () => [window.App.ui.app.store.state.view, window.App.ui.app.store.state.stage])).toEqual(['pro', 'chords']);
  await expect(page.locator('section.arp')).toBeVisible();
});

test('Tools: Record starts the recorder from Pro', async ({ page }) => {
  await choose(page, 'Tools', 'Record');
  await expect.poll(() => run(page, () => window.App.ui.app.store.state.recording)).not.toBe(null);
});

test('Help: Keys lists the keys of the design and Glossary the words', async ({ page }) => {
  await choose(page, 'Help', 'Keys');
  const keys = page.getByRole('dialog', { name: 'Keys' });
  // The tracker's sheet (interaction.md 1.13) holds the design's 30 rows, in order, before the standard's.
  await expect(keys.locator('[data-keys-view="tracker"] .keys-heading')).toBeVisible();
  const [design, shown] = await run(page, () => {
    const t = window.App.ui.t;
    return [Array.from({ length: 30 }, (_, i) => t('menu.keys.' + String(i + 1).padStart(2, '0') + '.keys')),
      Array.from(document.querySelectorAll('.menu-keys [data-keys-view="tracker"] .keys-keys')).map((e) => e.textContent)];
  });
  expect(shown.slice(0, 30)).toEqual(design);
  await expect(keys).toContainText('Note-off');
  await keys.getByRole('button', { name: 'Close' }).click();
  await expect(keys).toHaveCount(0);
  await choose(page, 'Help', 'Glossary');
  const glossary = page.getByRole('dialog', { name: 'Glossary' });
  await expect(glossary.locator('dt').first()).toBeVisible();
  expect(await glossary.locator('dt').count()).toBeGreaterThan(50);
  await page.keyboard.press('Escape');
  await expect(glossary).toHaveCount(0);
});
