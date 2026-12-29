// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-006, UIX-023, BGN-001, EDT-011, NOT-003, NFR-003. Pro's small fixes from the full check:
// command search lists every menu command and every stage with its key (Pro and Simple, no raw ids);
// F4, F5 and F7 switch stages; a Pro menu item never changes the kept view; the project panel's Search
// and Adds, the toolbar's New and More, and the dock's Keyboard and Registers tabs work; a refused key,
// number or length says why; Tidy timing asks; the Key and time box holds the time; a renamed pattern
// shows its name; the status bar shows Player time and Song size; focus returns after Check my song.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { startInPro } = require('../helpers/start-in-pro.js');

startInPro(test);

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

async function open(page) {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
}
const state = (page, fn, arg) => page.evaluate(fn, arg);
const typeNotes = (page, rows = [0, 1]) => page.evaluate((list) => {
  const s = window.App.ui.app.store;
  list.forEach((row, i) => s.edit(() => window.App.ui.tracker.editCell(window.App.ui.gridPattern(s), 0, row, { note: 60 + 2 * i, sample: 0 }), { pattern: 0, channel: 0, row }));
}, rows);
const grid = (page) => page.locator('.tracker').first();

// Every menu item's label and key in the view's own words, from the menus' own table.
async function menuRows(page) {
  await page.evaluate(() => window.App.load('menus'));
  return page.evaluate(() => {
    const ui = window.App.ui;
    const view = ui.app.store.state.view;
    const out = [];
    // Every row, the rows of a sub-list too, by the command table's one name for it (board desktop-211);
    // a row that only opens a list ("On the chosen notes") is not a command.
    ui.menuModel.MENUS.forEach((menu) => ui.menuModel.flat(menu).forEach((it) => {
      if (it.items) return;
      const keyId = it.keyId || 'menu.key.' + it.id;
      out.push({ id: it.id, label: ui.t(ui.menuModel.labelFor(it, ui.app.store.state), null, view), keys: ui.hasString(keyId) ? ui.t(keyId) : '' });
    }));
    return out;
  });
}

test('command search finds every menu command with its key, and every stage with its key, in Pro', async ({ page }) => {
  await open(page);
  const rows = await menuRows(page);
  expect(rows.length).toBeGreaterThanOrEqual(66);
  await page.keyboard.press('Control+k');
  const box = page.getByRole('dialog', { name: 'Search commands' });
  const field = box.getByRole('combobox');
  const missing = [];
  for (const r of rows) {
    await field.fill(r.label);
    const options = box.getByRole('option');
    const texts = await options.allTextContents();
    const hit = texts.find((x) => x.replace(/\s+/g, ' ').includes(r.label));
    if (!hit) { missing.push(r.label); continue; }
    if (r.keys && !/^Alt\+1 to 5$/.test(r.keys)) expect(hit, r.label).toContain(r.keys.replace(/\+/g, ' '));
    expect(hit, r.label).not.toMatch(/\[[a-z.-]+\]/);
  }
  expect(missing).toEqual([]);
  // The stages, with their F keys. F1 opens help (One Open, one Save, D0k, 5 December 2026, item 9),
  // so Write shows no key and the others keep F2 to F7.
  const names = ['Write', 'Sound', 'Chords', 'Arrange', 'Convert', 'Polish', 'Export'];
  for (let i = 0; i < names.length; i++) {
    await field.fill('Go to ' + names[i]);
    const first = box.getByRole('option').first();
    await expect(first).toContainText('Go to ' + names[i]);
    if (i === 0) await expect(first).not.toContainText(/\bF\d\b/);
    else await expect(first).toContainText('F' + (i + 1));
  }
  // Running one by Enter.
  await field.fill('Go to Arrange');
  await page.keyboard.press('Enter');
  expect(await state(page, () => window.App.ui.app.store.state.stage)).toBe('arrange');
});

test('Find anything in Simple view lists every menu command and every stage in Simple words', async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'simple', start: false }));
  const rows = await menuRows(page);
  await page.locator('.simple-find').click();
  const find = page.getByRole('dialog', { name: 'Find anything' });
  const field = find.getByRole('searchbox');
  const missing = [];
  for (const r of rows) {
    await field.fill(r.label);
    // Read in the page: Firefox's page crashed in Playwright's locator evaluation over this list (the app is fine).
    const texts = await page.evaluate(() => Array.from(document.querySelectorAll('.find-item')).map((e) => e.textContent));
    if (!texts.some((x) => x.replace(/\s+/g, ' ').includes(r.label))) missing.push(r.label);
    expect(texts.join('|')).not.toMatch(/\[[a-z.-]+\]/);
  }
  expect(missing).toEqual([]);
  for (const name of ['Write', 'Sounds', 'Song', 'Share']) {
    await field.fill('Go to ' + name);
    await expect(find.locator('.find-item').first()).toContainText('Go to ' + name);
  }
  await field.fill('Fill for me');
  await field.fill('Tempo');
  await expect(find.locator('.find-item').first()).toContainText('Tempo');
});

test('F4, F5 and F7 switch to Arrange, Convert and Export; so do F2, F3 and F6', async ({ page }) => {
  await open(page);
  await grid(page).click();
  const want = { F2: 'sound', F3: 'chords', F4: 'arrange', F5: 'convert', F6: 'polish', F7: 'export' };
  for (const key of Object.keys(want)) {
    await page.evaluate(() => window.App.ui.app.store.set({ stage: 'write' }));
    await grid(page).click();
    await page.keyboard.press(key);
    expect(await state(page, () => window.App.ui.app.store.state.stage), key).toBe(want[key]);
  }
});

test('a Pro menu item never changes the kept view: sounds open the Sound stage, the room map asks first', async ({ page }) => {
  await open(page);
  await page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name: 'Instrument', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Choose a sound…' }).click();
  expect(await state(page, () => [window.App.ui.app.store.state.view, window.App.ui.app.store.state.stage])).toEqual(['pro', 'sound']);
  await page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name: 'Instrument', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Make a sound…' }).click();
  expect(await state(page, () => [window.App.ui.app.store.state.view, window.App.ui.app.store.state.stage])).toEqual(['pro', 'sound']);
  await page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name: 'Tools', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Room map' }).click();
  expect(await state(page, () => window.App.ui.app.store.state.view)).toBe('pro');
  await page.getByRole('button', { name: 'Switch to Simple view' }).click();
  expect(await state(page, () => window.App.ui.app.store.state.view)).toBe('simple');
});

test('the project panel: Search filters, the two Adds add, and the toolbar New and More pattern tools work', async ({ page }) => {
  await open(page);
  // The project panel opened, as it starts folded to its rail on a screen under 1440 wide (src/ui/layout.js).
  await state(page, () => window.App.ui.app.store.set({ panels: { left: 'docked' } }));
  const search = page.getByRole('searchbox', { name: 'Search project' });
  await expect(search).toBeEnabled();
  const before = await state(page, () => [window.App.ui.app.store.state.song.positions.length, window.App.ui.app.store.state.song.samples.length]);
  const adds = page.locator('.project-full .section-head .icon-button[aria-label="Add"]:not([disabled])');
  expect(await adds.count()).toBeGreaterThanOrEqual(2);
  await page.locator('.project-full .section-head', { hasText: 'Song order' }).getByRole('button', { name: 'Add' }).click();
  await expect.poll(() => state(page, () => window.App.ui.app.store.state.song.positions.length)).toBe(before[0] + 1);
  await page.locator('.project-full .section-head', { hasText: 'Instruments' }).getByRole('button', { name: 'Add' }).click();
  await expect.poll(() => state(page, () => window.App.ui.app.store.state.song.samples.length)).toBe(before[1] + 1);
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await expect.poll(() => state(page, () => window.App.ui.app.store.state.song.positions.length)).toBe(before[0] + 2);
  // Search hides what does not match.
  await state(page, () => window.App.ui.app.store.edit((s) => { s.samples[0].name = 'Zebra lead'; return true; }));
  await search.fill('zebra');
  await expect(page.locator('.project-full .list-item:visible')).toHaveCount(1);
  await search.fill('');
  expect(await page.locator('.project-full .list-item:visible').count()).toBeGreaterThan(1);
  // More pattern tools.
  const rows = await state(page, () => window.App.ui.app.store.pattern().rows);
  await page.getByRole('button', { name: 'More', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Double the pattern' }).click();
  await expect.poll(() => state(page, () => window.App.ui.app.store.pattern().rows)).toBe(rows * 2);
});

test('the dock has a working Keyboard tab and a Registers tab that shows the chip values', async ({ page }) => {
  await open(page);
  // The dock opened, as it starts folded on a screen under 800 high (src/ui/layout.js).
  await state(page, () => window.App.ui.app.store.set({ panels: { bottom: 'dock' } }));
  const keyboard = page.getByRole('tab', { name: 'Keyboard' });
  const registers = page.getByRole('tab', { name: 'Registers' });
  await expect(keyboard).toBeEnabled();
  await expect(registers).toBeEnabled();
  await keyboard.click();
  await expect(keyboard).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('.dock-keys')).toBeVisible();
  await expect(page.locator('.dock-keys .touch-dock .key').first()).toBeVisible({ timeout: 10000 });
  await registers.click();
  await expect(registers).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('.dock-registers .register')).toHaveCount(16);
});

test('a key a column refuses says why: buzz periods in Notes display, a missing instrument, a length of 300', async ({ page }) => {
  await open(page);
  await grid(page).click();
  const status = page.locator('.status-hint');
  // Notes display: a digit in the Env period column.
  await page.evaluate(() => window.App.ui.app.store.set({ field: 'period', row: 0, channel: 0, editMode: true, envPeriod: 'note' }));
  await grid(page).focus();
  await page.keyboard.press('1');
  await expect(status).toContainText('note keys');
  // Numbers display: a letter that is not a digit.
  await page.evaluate(() => window.App.ui.app.store.set({ envPeriod: 'number', notice: '' }));
  await page.keyboard.press('z');
  await expect(status).toContainText('hex digits');
  // An instrument the song does not have.
  await page.evaluate(() => window.App.ui.app.store.set({ field: 'instrument', notice: '', row: 0, channel: 0 }));
  await page.keyboard.press('0');
  await page.keyboard.press('9');
  await expect(status).toContainText('instruments');
  // A length of 300.
  await page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name: 'Pattern', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Pattern length…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Pattern length…' });
  await dialog.getByRole('textbox').fill('300');
  await dialog.getByRole('button', { name: 'OK' }).click();
  await expect(dialog.getByRole('status')).toContainText('at most');
  await expect(dialog).toBeVisible();
});

test('Tidy timing asks, moves by the answer, and leaves the song alone when nothing moves', async ({ page }) => {
  await open(page);
  await typeNotes(page, [1, 5]);
  await page.evaluate(() => window.App.ui.app.store.set({ anchor: { row: 0, channel: 0 }, row: 7, channel: 0, editMode: true }));
  const rowsOf = () => state(page, () => window.App.ui.app.store.pattern().channels['1A'].map((c, i) => (c && c.note !== undefined ? i : -1)).filter((i) => i >= 0));
  const menu = async () => {
    await page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name: 'Edit', exact: true }).click();
    // A row of Edit's "On the chosen notes" list (board desktop-208).
    await page.getByRole('menuitem', { name: 'On the chosen notes' }).click();
    await page.getByRole('menuitem', { name: 'Tidy timing…' }).click();
  };
  await menu();
  const dialog = page.getByRole('dialog', { name: 'Tidy timing…' });
  await expect(dialog.getByRole('radio', { name: 'Beat', exact: true })).toBeVisible();
  await expect(dialog.getByRole('radio', { name: 'Half beat' })).toBeVisible();
  await expect(dialog.getByRole('radio', { name: 'Quarter beat' })).toBeVisible();
  await expect(dialog.getByRole('radio', { name: 'Fully' })).toBeVisible();
  await expect(dialog.getByRole('radio', { name: 'Half-way' })).toBeVisible();
  await dialog.getByRole('radio', { name: 'Beat', exact: true }).click();
  await dialog.getByRole('button', { name: 'Tidy timing', exact: true }).click();
  expect(await rowsOf()).toEqual([0, 4]);
  // Nothing moves now: the song and the undo steps stay as they were.
  const before = await state(page, () => [JSON.stringify(window.App.ui.app.store.state.song), window.App.ui.app.store.history().undo]);
  await menu();
  await page.getByRole('dialog', { name: 'Tidy timing…' }).getByRole('button', { name: 'Tidy timing', exact: true }).click();
  const after = await state(page, () => [JSON.stringify(window.App.ui.app.store.state.song), window.App.ui.app.store.history().undo]);
  expect(after).toEqual(before);
});

test('Key and time holds the time signature and rows per beat; a renamed pattern shows its name', async ({ page }) => {
  await open(page);
  await page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name: 'Song', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Key and time…' }).click();
  const box = page.getByRole('dialog', { name: 'Key' });
  await expect(box.getByText('Beats in a bar')).toBeVisible();
  await box.getByRole('button', { name: 'More: Beats in a bar' }).click();
  await box.getByRole('button', { name: 'More: Steps in a beat' }).click();
  await box.getByRole('radio', { name: '8', exact: true }).click();
  expect(await state(page, () => {
    const s = window.App.ui.app.store.state.song;
    return [s.timeSignature.beats, s.timeSignature.unit, s.rowsPerBeat];
  })).toEqual([5, 8, 5]);
  await page.keyboard.press('Escape');
  await page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name: 'Pattern', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Rename…' }).click();
  const rename = page.getByRole('dialog', { name: 'Rename…' });
  await rename.getByRole('textbox').fill('Intro');
  await rename.getByRole('button', { name: 'OK' }).click();
  await expect(page.locator('.pattern-title')).toContainText('Intro');
  await expect(page.locator('.song-order .order-item').first()).toHaveAttribute('data-help-tip', /Intro/);
});

test('the status bar shows Player time and Song size once the song has notes', async ({ page }) => {
  await open(page);
  await typeNotes(page);
  await expect(page.getByText(/^Player time \d+%$/)).toBeVisible({ timeout: 20000 });
  await expect(page.getByText(/^Song \d+(\.\d)? KB$/)).toBeVisible();
});

test('the status bar figures come from the paced build, never from one block of the page\'s time', async ({ page }) => {
  await open(page);
  // The export's own build, counted: the whole build in one go, and the paced one.
  await page.evaluate(() => window.App.load('figures').then(() => {
    const F = window.App.formats;
    const calls = window.figureCalls_ = { whole: 0, paced: 0 };
    const whole = F.buildGame, paced = F.buildGamePaced;
    F.buildGame = function () { calls.whole++; return whole.apply(this, arguments); };
    F.buildGamePaced = function () { calls.paced++; return paced.apply(this, arguments); };
  }));
  await typeNotes(page);
  await expect(page.getByText(/^Player time \d+%$/)).toBeVisible({ timeout: 20000 });
  await expect(page.getByText(/^Song \d+(\.\d)? KB$/)).toBeVisible();
  const calls = await page.evaluate(() => window.figureCalls_);
  expect(calls.paced).toBeGreaterThan(0);
  expect(calls.whole).toBe(0);
});

test('closing Check my song with Escape gives the keyboard back to the menu it came from', async ({ page }) => {
  await open(page);
  await typeNotes(page);
  await page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name: 'Song', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Check my song' }).click();
  await expect(page.getByRole('dialog', { name: /changed/i })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: /changed/i })).toHaveCount(0);
  const focused = await page.evaluate(() => { const a = document.activeElement; return a && a !== document.body ? (a.tagName + ':' + (a.textContent || a.getAttribute('aria-label') || '').trim().slice(0, 20)) : 'body'; });
  expect(focused).not.toBe('body');
});
