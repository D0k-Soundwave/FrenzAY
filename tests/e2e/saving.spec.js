// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: PLT-008, PLT-016, PLT-018, FMT-016. Keeping songs, from a folder and
// from a web address (docs/design/saving.md): the autosave and the top-bar
// indicator.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { PLATFORM, PACED_PLATFORM } = require('../helpers/e2e-sets.js');
const { startInPro } = require('../helpers/start-in-pro.js');

// These are Pro view's screens; Simple is the default for a new user.
startInPro(test);
const identity = require('../helpers/identity.js');
const { holdToolCancel } = require('../helpers/file-chooser.js');
const { loseQuickWrites } = require('../helpers/quick-storage-loss.js');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

async function open(page, { keepsNothing = false } = {}) {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  // Where the browser keeps nothing, the first-start question cannot be kept
  // as answered (tests/helpers/start-choice-answered.js): the front page shows, and
  // is answered here as a user would.
  if (keepsNothing) {
    const ask = page.locator('.dialog.front-page');
    await expect(ask).toBeVisible();
    await ask.locator('.front-card-choices').click();
    await expect(ask).toHaveCount(0);
  }
  // Where the browser keeps nothing, the Pro choice (startInPro) cannot be
  // kept either, so Pro is chosen once open.
  await page.evaluate(() => { const s = window.App.ui.app.store; if (s.state.view !== 'pro') s.set({ view: 'pro' }); });
}
const indicator = (page) => page.locator('.keeping');
const grid = (page) => page.getByRole('grid', { name: /pattern/i });
// The songs kept on this computer, as the platform layer lists them.
const kept = (page) => page.evaluate(() => window.App.platform.ready().then((a) => a.listRecent()));

// Types a C on the first row of the first channel.
async function typeNote(page) {
  await page.evaluate(() => window.App.ui.app.store.set({ row: 0, channel: 0, field: 'note' }));
  await page.evaluate(() => window.App.ui.app.store.set({ keys: 'write' }));
  await grid(page).focus();
  await page.keyboard.press('z');
}

test('a new song is shown as kept, beside its name', PLATFORM, async ({ page }) => {
  await open(page);
  await expect(page.locator('.menubar .song-title')).toBeVisible();
  // A song with no name is "Untitled song" everywhere (saving.md 15, reading 10).
  await expect(page.locator('.menubar .song-title')).toHaveText('Untitled song');
  await expect(indicator(page)).toHaveText('Autosaved');
  await expect(indicator(page)).toHaveAttribute('data-state', 'kept');
  expect(await kept(page)).toEqual([]);
});

// PLT-008 (D0k, 22 December 2026): the automatic copy is written about every 5 minutes while there are
// unsaved changes, one write per save; fake timers move the page's clock.
test('a typed note is kept on this computer 5 minutes later, in one write, and the indicator says so', PLATFORM, async ({ page }) => {
  await page.clock.install();
  await open(page);
  await typeNote(page);
  await expect(indicator(page)).toHaveAttribute('data-state', 'saving');
  await expect(indicator(page)).toHaveText('Saving…');
  await page.clock.fastForward(4 * 60 * 1000);
  expect(await kept(page)).toEqual([]);
  await page.clock.fastForward(61 * 1000);
  await expect(indicator(page)).toHaveAttribute('data-state', 'kept', { timeout: 5000 });
  const list = await kept(page);
  expect(list.length).toBe(1);
  const song = await page.evaluate((id) => window.App.platform.ready()
    .then((a) => a.loadAutosave(id)).then((r) => window.App.core.readProject(r.text).song), list[0].songId);
  const typed = await page.evaluate(() => window.App.ui.app.store.state.song.patterns[0].channels['1A'][0]);
  expect(typed.note).toBeGreaterThan(0);
  expect(song.patterns[0].channels['1A'][0]).toEqual(typed);
  // Nothing changed since: another 5 minutes writes nothing (the copy keeps its time).
  const time = list[0].time;
  await page.clock.fastForward(6 * 60 * 1000);
  expect((await kept(page))[0].time).toBe(time);
});

// A typed note then a closed or reloaded page, with no hidden event of the test's own: the page's own
// pagehide hands the last change over, and the next start offers it back exactly.
test('a page reloaded right after a typed note keeps that note', PLATFORM, async ({ page }) => {
  await open(page);
  await typeNote(page);
  const typed = await page.evaluate(() => window.App.ui.app.store.state.song.patterns[0].channels['1A'][0]);
  await page.reload();
  await page.evaluate(() => window.App.ui.app.ready);
  await expect(dialog(page, 'Restore your work')).toBeVisible();
  await dialog(page, 'Restore your work').getByRole('button', { name: /^Restore/ }).first().click();
  await expect.poll(() => firstNote(page)).toEqual(typed);
});

// It measures time (kept within a second), so it is paced: one browser at a time.
test('when the tab is hidden a waiting change is kept at once', PACED_PLATFORM, async ({ page }) => {
  await open(page);
  await typeNote(page);
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new window.Event('visibilitychange'));
  });
  // Well inside the 5 minutes the autosave would otherwise wait.
  await expect.poll(() => kept(page).then((l) => l.length), { timeout: 1000 }).toBe(1);
});

test('when the browser keeps nothing, the first change shows "Not saved"', PLATFORM, async ({ page }) => {
  await page.addInitScript(() => {
    const refuse = () => { const e = new Error('refused'); e.name = 'SecurityError'; throw e; };
    Object.defineProperty(window, 'indexedDB', { configurable: true, get: refuse });
    Object.defineProperty(window, 'localStorage', { configurable: true, get: refuse });
  });
  await open(page);
  await expect(indicator(page)).toHaveText('Autosaved');
  await typeNote(page);
  await expect(indicator(page)).toHaveAttribute('data-state', 'not-kept');
  await expect(indicator(page)).toHaveText('Not saved');
});

// ---- Step 2: "Restore your work" at start, and Earlier copies

const dialog = (page, name) => page.getByRole('dialog', { name });
// The question before a new project clears the undo history (UIX-029), in the string table's words.
const NEW_PROJECT = { ask: 'Start a new project? The changes made to this one can no longer be undone.', go: 'Start new', cancel: 'Cancel' };
const newProject = (page) => dialog(page, NEW_PROJECT.ask);
// Hides the tab, which writes a waiting change at once.
async function hideTab(page) {
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new window.Event('visibilitychange'));
  });
  await expect.poll(() => kept(page).then((l) => l.length)).toBeGreaterThan(0);
}
const firstNote = (page) => page.evaluate(() => window.App.ui.app.store.state.song.patterns[0].channels['1A'][0]);

test('reload brings the restore offer, naming the song and the time; Restore brings back exactly the notes', PLATFORM, async ({ page }) => {
  await open(page);
  await typeNote(page);
  const typed = await firstNote(page);
  await hideTab(page);
  await page.reload();
  await page.evaluate(() => window.App.ui.app.ready);
  const offer = dialog(page, 'Restore your work');
  await expect(offer).toBeVisible();
  await expect(offer).toContainText('Untitled song');
  await expect(offer).toContainText(identity.name + ' closed before this song was saved. Nothing is lost: restore it to carry on where you left off.');
  // The song's length, from the sequencer at the real frame rate: a new
  // song is one pattern of 64 rows at speed 6, 384 frames, 7.68 seconds on
  // a 128K, so "8 seconds".
  const seconds = await page.evaluate(() => window.App.core.playingSeconds(window.App.ui.app.store.state.song));
  expect(Math.round(seconds)).toBe(8);
  await expect(offer).toContainText('Last changed just now · 8 seconds long');
  await expect(offer).toContainText('Copies are kept on this computer only.');
  await expect(page.locator('.status-hint')).toContainText('Don’t restore');
  await offer.getByRole('button', { name: 'Restore Untitled song' }).click();
  await expect(offer).toBeHidden();
  await expect.poll(() => firstNote(page)).toEqual(typed);
  await expect(page.locator('#cell-0-0')).not.toHaveText(/^\s*[-·.]+/);
  await expect(indicator(page)).toHaveText('Autosaved');
});

// saving.md 2 ("at once when ... the page is about to close"). Lane check
// of 3 December 2026: a note typed and the page reloaded at once was lost in
// Chromium 1 of 3 times; measured again 4 December 2026, 4 of 8.
test('a note typed and the page reloaded at once, with no wait, is offered back', PLATFORM, async ({ page }) => {
  await open(page);
  for (let round = 0; round < 3; round++) {
    await page.evaluate(() => window.App.ui.app.store.set({ row: 0, channel: 0, field: 'note' }));
    await page.evaluate(() => window.App.ui.app.store.set({ keys: 'write' }));
    await grid(page).focus();
    // A different note each round (C, D, E), so an older copy cannot pass.
    await page.keyboard.press(['z', 'x', 'c'][round]);
    const typed = await firstNote(page);
    await page.reload();
    await page.evaluate(() => window.App.ui.app.ready);
    const offer = dialog(page, 'Restore your work');
    await expect(offer).toBeVisible();
    await offer.getByRole('button', { name: /^Restore / }).first().click();
    await expect(offer).toBeHidden();
    await expect.poll(() => firstNote(page)).toEqual(typed);
  }
});

// The same, where the browser loses the quick storage's hand-over: the
// database's copy, written as the note was typed, brings it back. Before its
// write was committed at once, this lost the note 13 of 20 times [M,
// 14 December 2026, local Chromium from the folder, under load].
test('a note typed and the page reloaded at once is offered back when the browser loses the quick storage’s copy', PLATFORM, async ({ page }) => {
  await loseQuickWrites(page, { keys: /leaving$/ });
  await open(page);
  for (let round = 0; round < 3; round++) {
    await page.evaluate(() => window.App.ui.app.store.set({ row: 0, channel: 0, field: 'note' }));
    await page.evaluate(() => window.App.ui.app.store.set({ keys: 'write' }));
    await grid(page).focus();
    await page.keyboard.press(['z', 'x', 'c'][round]);
    const typed = await firstNote(page);
    await page.reload();
    await page.evaluate(() => window.App.ui.app.ready);
    const offer = dialog(page, 'Restore your work');
    await expect(offer).toBeVisible();
    await offer.getByRole('button', { name: /^Restore / }).first().click();
    await expect(offer).toBeHidden();
    await expect.poll(() => firstNote(page)).toEqual(typed);
  }
});

test('Don’t restore starts with a new song, keeps the copy, and the offer does not come back', PLATFORM, async ({ page }) => {
  await open(page);
  await typeNote(page);
  await hideTab(page);
  await page.reload();
  await page.evaluate(() => window.App.ui.app.ready);
  await dialog(page, 'Restore your work').getByRole('button', { name: 'Don’t restore' }).click();
  await expect(dialog(page, 'Restore your work')).toBeHidden();
  expect(await firstNote(page)).toBe(null);
  expect((await kept(page)).length).toBe(1);
  await page.reload();
  await page.evaluate(() => window.App.ui.app.ready);
  await page.waitForTimeout(300);
  await expect(dialog(page, 'Restore your work')).toHaveCount(0);
});

test('the restore offer comes over the Pro frame, and the keys of the grid do not reach it while it is open', PLATFORM, async ({ page }) => {
  await open(page);
  await typeNote(page);
  await hideTab(page);
  await page.reload();
  await page.evaluate(() => window.App.ui.app.ready);
  await expect(dialog(page, 'Restore your work')).toBeVisible();
  await expect(page.getByRole('grid', { name: /pattern/i })).toBeVisible();
  // Keys start on Try out at each visit: Write is set in the app's state, so the key tried here would write if it reached the grid.
  await page.evaluate(() => window.App.ui.app.store.set({ keys: 'write' }));
  await page.keyboard.press('x');
  expect(await firstNote(page)).toBe(null);
});

test('Earlier copies writes any waiting change first, lists the open song’s copies, and Open this copy brings one back', async ({ page }) => {
  await open(page);
  await typeNote(page);
  // Not yet written: the list must include it all the same.
  await page.evaluate(() => window.App.ui.app.showEarlier());
  const list = dialog(page, 'Earlier copies of Untitled song');
  await expect(list).toBeVisible();
  await expect(list.getByRole('button', { name: 'Open this copy' })).toHaveCount(1);
  await expect(list).toContainText('just now');
  // Close leaves the song as it is.
  await list.getByRole('button', { name: 'Close' }).click();
  await expect(list).toBeHidden();
  // Escape closes it too, and Open this copy brings that copy back.
  await page.evaluate(() => window.App.ui.app.showEarlier());
  await page.keyboard.press('Escape');
  await expect(list).toBeHidden();
  await page.evaluate(() => window.App.ui.app.store.setSong(window.App.core.createSong()));
  await page.evaluate(() => window.App.ui.app.showEarlier());
  await expect(list).toBeVisible();
  await expect(list.getByRole('button', { name: 'Open this copy' })).toHaveCount(0);
  await page.keyboard.press('Escape');
});

test('Open this copy brings back the song as the copy holds it', PLATFORM, async ({ page }) => {
  await open(page);
  await typeNote(page);
  const typed = await firstNote(page);
  await page.evaluate(() => window.App.ui.app.showEarlier());
  const list = dialog(page, 'Earlier copies of Untitled song');
  await list.getByRole('button', { name: 'Open this copy' }).click();
  await expect(list).toBeHidden();
  await expect.poll(() => firstNote(page)).toEqual(typed);
});

// ---- Step 3: Save, Save as, Open, Open recent, the File menu and the save panel

const EXT = identity.fileExtension;
// The project ending as it reads inside a pattern (its dot taken as a dot).
const EXT_RE = EXT.split('.').join('[.]');

// Stands in for the browser's save and open dialogs, so the test can run
// without a person: `window.files` records what was asked and written.
// mode 'dialog': both dialogs exist (as in Chrome and Edge);
// mode 'none': neither exists (as in Firefox), so saving is a download.
async function fakeDialogs(page, mode) {
  await page.addInitScript((m) => {
    const files = window.files = { asked: [], written: [], opened: null };
    if (m === 'none') {
      window.showSaveFilePicker = undefined;
      window.showOpenFilePicker = undefined;
      return;
    }
    const handle = (name) => ({
      name,
      async createWritable() {
        let data = null;
        return { async write(b) { data = b; }, async close() { files.written.push({ name, bytes: Array.from(data) }); } };
      },
      async getFile() { return new window.File([new Uint8Array(files.opened.bytes)], name); },
    });
    window.showSaveFilePicker = async (opts) => { files.asked.push(opts.suggestedName); return handle(opts.suggestedName); };
    window.showOpenFilePicker = async () => [handle(files.opened.name)];
  }, mode);
}
// Waits for the ordinary file chooser that a key opens. The test tool
// starts catching file choosers when asked to wait for one, and that takes
// a moment, so the key is pressed only after a round trip to the page.
// Firefox's early "cancel" under the test tool is held back (see the helper).
async function chooseWith(page, key) {
  await holdToolCancel(page);
  const waiting = page.waitForEvent('filechooser');
  await page.evaluate(() => 0);
  await page.keyboard.press(key);
  return waiting;
}
const fileButton = (page) => page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name: 'File', exact: true });
const fileMenu = (page) => page.getByRole('menu', { name: 'File' });
const status = (page) => page.locator('.status-hint');
const titleOf = (page) => page.evaluate(() => window.App.ui.app.store.state.song.title);
async function nameSong(page, title) {
  await page.evaluate((t) => window.App.ui.app.store.edit((s) => { s.title = t; return true; }), title);
}

// One Open, one Save (import-export.md 12, board FileMenu): no Import,
// Import sounds or Export, and no Ctrl+E.
test('the File menu lists its commands in order, with no Import or Export', async ({ page }) => {
  await open(page);
  await fileButton(page).click();
  await expect(fileMenu(page)).toBeVisible(); // Settings… joined the menu with the Settings screen, below its own line.
  // Board desktop-211's order, most likely first. A row that cannot apply is left out, never greyed
  // (UIX-037): Keep a backup file while the browser keeps copies, Print score while the song has no notes.
  const names = ['Save', 'Save as…', 'New song', 'Open…', 'Open recent', 'Settings…', 'Earlier copies…', 'Start page'];
  const items = fileMenu(page).getByRole('menuitem');
  await expect(items).toHaveCount(names.length);
  for (let i = 0; i < names.length; i++) await expect(items.nth(i)).toHaveAccessibleName(names[i]);
  // The key is not in the label: it sits at the right of the row, in muted
  // text (help text R.2).
  await expect(fileMenu(page).locator('.menu-label')).toHaveText(names);
  await expect(fileMenu(page).locator('.menu-key')).toHaveText(['Ctrl+S', 'Ctrl+Shift+S', 'Ctrl+O', 'Ctrl+,']);
  await expect(fileMenu(page).getByRole('menuitem', { name: 'Save as…' })).toHaveAttribute('aria-keyshortcuts', 'Control+Shift+S');
  const row = await page.evaluate(() => {
    const item = document.querySelector('[role=menu] [aria-keyshortcuts="Control+O"]');
    const key = item.querySelector('.menu-key');
    const label = item.querySelector('.menu-label');
    return {
      gap: item.getBoundingClientRect().right - key.getBoundingClientRect().right,
      apart: key.getBoundingClientRect().left - label.getBoundingClientRect().right,
      keyColour: getComputedStyle(key).color, labelColour: getComputedStyle(label).color,
    };
  });
  expect(row.gap).toBeLessThan(16);
  expect(row.apart).toBeGreaterThan(16);
  expect(row.keyColour).not.toBe(row.labelColour);
  // Open recent leads to a list: its row alone carries the arrow at the
  // right, in muted colour, kept from screen readers (aria-haspopup says it).
  await expect(fileMenu(page).locator('.menu-arrow')).toHaveCount(1);
  const arrow = await page.evaluate(() => {
    const item = [...document.querySelectorAll('[role=menu] [role=menuitem]')].find((b) => b.textContent.trim() === 'Open recent');
    const mark = item.querySelector('.menu-arrow');
    if (!mark) return null;
    return {
      gap: item.getBoundingClientRect().right - mark.getBoundingClientRect().right,
      drawn: !!mark.querySelector('svg'),
      hidden: mark.getAttribute('aria-hidden'),
      colour: getComputedStyle(mark).color, labelColour: getComputedStyle(item.querySelector('.menu-label')).color,
    };
  });
  expect(arrow).not.toBe(null);
  expect(arrow.gap).toBeLessThan(16);
  expect(arrow.drawn).toBe(true);
  expect(arrow.hidden).toBe('true');
  expect(arrow.colour).not.toBe(arrow.labelColour);
  await expect(fileMenu(page).getByRole('menuitem', { name: 'Keep a backup file…' })).toHaveCount(0);
  for (const name of ['Open…', 'Save as…']) await expect(fileMenu(page).getByRole('menuitem', { name })).toBeEnabled();
  // The other menus are on too (menu-bar.spec.js).
  await expect(page.getByRole('button', { name: 'Edit', exact: true })).toBeEnabled();
  // Arrow keys move through it; Escape closes it and gives the focus back.
  await page.keyboard.press('ArrowDown');
  await expect(fileMenu(page).getByRole('menuitem', { name: 'Save', exact: true })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(fileMenu(page).getByRole('menuitem', { name: 'Save as…' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(fileMenu(page)).toBeHidden();
  await expect(fileButton(page)).toBeFocused();
});

// A song never saved: Ctrl+S opens Save as, with only the Project file
// ticked on first use (import-export.md 12.2); its Save writes the project.
async function saveInDialog(page) {
  const box = page.getByRole('dialog', { name: /^Save as/ });
  await expect(box).toBeVisible();
  await box.locator('.export-go').click();
  await expect(box).toHaveCount(0);
}
test('Ctrl+S on a song never saved opens Save as; its Save writes the project file through the save dialog, named after the song; the top bar says Saved and the copies go', PLATFORM, async ({ page }) => {
  await fakeDialogs(page, 'dialog');
  await open(page);
  await nameSong(page, 'Neon Harbour');
  await typeNote(page);
  await page.keyboard.press('Control+s');
  await expect(page.getByRole('dialog', { name: 'Save as “Neon Harbour”' })).toBeVisible();
  await saveInDialog(page);
  await expect(indicator(page)).toHaveText('Saved');
  await expect(status(page)).toHaveText('Saved to Neon Harbour' + EXT + '.');
  expect(await page.evaluate(() => window.files.asked)).toEqual(['Neon Harbour' + EXT]);
  const written = await page.evaluate(() => window.files.written[0]);
  const song = await page.evaluate((bytes) => window.App.core.readProject(new Uint8Array(bytes)).song, written.bytes);
  expect(song.title).toBe('Neon Harbour');
  expect(await kept(page)).toEqual([]);
  // The next Ctrl+S writes into the same file without asking.
  await typeNote(page);
  await page.keyboard.press('Control+s');
  // The indicator may still read Saved from the first save while the second
  // is written: wait for the write itself.
  await expect.poll(() => page.evaluate(() => [window.files.asked.length, window.files.written.length])).toEqual([1, 2]);
  await expect(indicator(page)).toHaveText('Saved');
  // Reloading offers nothing: the file is the save.
  await page.reload();
  await page.evaluate(() => window.App.ui.app.ready);
  await expect(dialog(page, 'Restore your work')).toHaveCount(0);
});

test('Ctrl+Shift+S always asks where, even when the song has a file', PLATFORM, async ({ page }) => {
  await fakeDialogs(page, 'dialog');
  await open(page);
  await page.keyboard.press('Control+s');
  await saveInDialog(page);
  await expect(indicator(page)).toHaveText('Saved');
  await page.keyboard.press('Control+Shift+S');
  await saveInDialog(page);
  await expect.poll(() => page.evaluate(() => window.files.asked.length)).toBe(2);
});

test('where there is no save dialog, Save downloads; there is no offer on reload, but the copy is still under Earlier copies', PLATFORM, async ({ page }) => {
  await fakeDialogs(page, 'none');
  await open(page);
  await typeNote(page);
  await hideTab(page);
  await page.keyboard.press('Control+s');
  const [download] = await Promise.all([page.waitForEvent('download'), saveInDialog(page)]);
  expect(download.suggestedFilename()).toBe('Untitled song' + EXT);
  await expect(indicator(page)).toHaveText('Saved');
  await expect(status(page)).toHaveText('Saved as a download: Untitled song' + EXT + '. Check your Downloads folder.');
  await page.reload();
  await page.evaluate(() => window.App.ui.app.ready);
  await expect(dialog(page, 'Restore your work')).toHaveCount(0);
  expect((await kept(page)).length).toBe(1);
  // It is listed under Open recent, and opens: the song kept on this
  // computer, and the file downloaded with its type (import-export.md 12.1).
  await fileButton(page).click();
  await fileMenu(page).getByRole('menuitem', { name: 'Open recent' }).click();
  await expect(fileMenu(page).getByRole('menuitem', { name: new RegExp('^Untitled song' + EXT_RE + ' · Project file · ') })).toBeVisible();
  await fileMenu(page).getByRole('menuitem', { name: /^Untitled song · / }).click();
  await expect(fileMenu(page)).toBeHidden();
  await expect.poll(() => firstNote(page)).not.toBe(null);
});

test('Ctrl+O opens a song file; the song left stays under Open recent', PLATFORM, async ({ page }) => {
  await fakeDialogs(page, 'dialog');
  await open(page);
  await nameSong(page, 'Left here');
  await page.evaluate(() => {
    const song = window.App.core.createSong({ title: 'From a file' });
    window.files.opened = { name: 'From a file' + window.App.identity.fileExtension, bytes: Array.from(window.App.core.writeProject(song).bytes) };
  });
  await page.keyboard.press('Control+o');
  // The song has a step to lose, so a new project asks first (UIX-029).
  await newProject(page).getByRole('button', { name: NEW_PROJECT.go }).click();
  await expect.poll(() => titleOf(page)).toBe('From a file');
  await expect(page.locator('.menubar .song-title')).toHaveText('From a file');
  await expect(indicator(page)).toHaveText('Saved');
  await fileButton(page).click();
  await fileMenu(page).getByRole('menuitem', { name: 'Open recent' }).click();
  await expect(fileMenu(page).getByRole('menuitem', { name: /Left here/ })).toBeVisible();
  // The file opened is listed first, with its type (import-export.md 12.1 point 4).
  const recentRows = fileMenu(page).locator('.menu-sub [role=menuitem]');
  await expect(recentRows.first()).toHaveText(new RegExp('^From a file' + EXT_RE + ' · Project file · '));
});

test('Open recent opens a file again as it is now, by the same route as Open', PLATFORM, async ({ page }) => {
  await fakeDialogs(page, 'dialog');
  await open(page);
  await page.evaluate(() => {
    const song = window.App.core.createSong({ title: 'First read' });
    window.files.opened = { name: 'Again' + window.App.identity.fileExtension, bytes: Array.from(window.App.core.writeProject(song).bytes) };
  });
  await page.keyboard.press('Control+o');
  await expect.poll(() => titleOf(page)).toBe('First read');
  await nameSong(page, 'Elsewhere');
  // The file changes on disk; Open recent reads it as it is now.
  await page.evaluate(() => {
    const song = window.App.core.createSong({ title: 'Read again' });
    window.files.opened.bytes = Array.from(window.App.core.writeProject(song).bytes);
  });
  await fileButton(page).click();
  await fileMenu(page).getByRole('menuitem', { name: 'Open recent' }).click();
  await fileMenu(page).getByRole('menuitem', { name: new RegExp('^Again' + EXT_RE + ' · Project file · ') }).click();
  // The renamed song has a step to lose, so a new project asks first (UIX-029).
  await newProject(page).getByRole('button', { name: NEW_PROJECT.go }).click();
  await expect.poll(() => titleOf(page)).toBe('Read again');
});

test('Open… with no file picker uses the ordinary file chooser', PLATFORM, async ({ page }) => {
  await fakeDialogs(page, 'none');
  await open(page);
  const bytes = await page.evaluate(() => Array.from(window.App.core.writeProject(window.App.core.createSong({ title: 'Chosen' })).bytes));
  const chooser = await chooseWith(page, 'Control+o');
  await chooser.setFiles({ name: 'Chosen' + EXT, mimeType: 'application/octet-stream', buffer: Buffer.from(bytes) });
  await expect.poll(() => titleOf(page)).toBe('Chosen');
});

// The test tool can be slow to hand the file over; a person's browser never
// is, because the file comes with the dialog closing. A choice made well after
// the chooser appeared must still open.
test('Open… with no file picker still opens a file handed over slowly', PLATFORM, async ({ page }) => {
  await fakeDialogs(page, 'none');
  await open(page);
  const bytes = await page.evaluate(() => Array.from(window.App.core.writeProject(window.App.core.createSong({ title: 'Slow' })).bytes));
  const chooser = await chooseWith(page, 'Control+o');
  await page.waitForTimeout(400);
  await chooser.setFiles({ name: 'Slow' + EXT, mimeType: 'application/octet-stream', buffer: Buffer.from(bytes) });
  await expect.poll(() => titleOf(page)).toBe('Slow');
});

test('a file that is not a song file is refused, and the song stays', PLATFORM, async ({ page }) => {
  await fakeDialogs(page, 'none');
  await open(page);
  await nameSong(page, 'Stays');
  const chooser = await chooseWith(page, 'Control+o');
  await chooser.setFiles({ name: 'tune.pt3', mimeType: 'application/octet-stream', buffer: Buffer.from([1, 2, 3, 4]) });
  // Open reads every type (import-export.md 12.1): the PT3 reader's reason.
  await expect(status(page)).toHaveText('Couldn’t open tune.pt3: the file is not a PT3 song.');
  expect(await titleOf(page)).toBe('Stays');
});

test('Ctrl+O, Ctrl+S and Ctrl+Shift+S never reach the browser’s own commands, wherever the focus is', PLATFORM, async ({ page }) => {
  await fakeDialogs(page, 'dialog');
  await open(page);
  await page.evaluate(() => {
    window.files.opened = { name: 'x.song', bytes: Array.from(window.App.core.writeProject(window.App.core.createSong()).bytes) };
    // Each key is noted on its way in, before anything on the page can stop it going further, and
    // read once it has been handled: whether the browser was kept from its own command.
    window.seen = [];
    window.addEventListener('keydown', (e) => { if (e.code === 'KeyO' || e.code === 'KeyS') window.seen.push(e); }, true);
  });
  const seen = () => page.evaluate(() => window.seen.map((e) => [e.code, e.defaultPrevented]));
  await grid(page).focus();
  for (const key of ['Control+o', 'Control+s', 'Control+Shift+S']) await page.keyboard.press(key);
  // Ctrl+S on a song never saved opens Save as (import-export.md 12.2); the keys pressed while it is
  // open are kept from the browser too. Then it is closed, so the status bar can take the focus.
  const saveAs = page.getByRole('dialog', { name: /^Save as/ });
  await expect(saveAs).toBeVisible();
  await expect(saveAs.locator(':focus')).toHaveCount(1);
  for (const key of ['Control+o', 'Control+s', 'Control+Shift+S']) await page.keyboard.press(key);
  await page.keyboard.press('Escape');
  await expect(saveAs).toHaveCount(0);
  await page.locator('.status').click();
  for (const key of ['Control+o', 'Control+s', 'Control+Shift+S']) await page.keyboard.press(key);
  await expect.poll(() => seen().then((s) => s.length), { message: 'nine keys seen' }).toBe(9);
  expect(await seen()).toEqual(Array(3).fill([['KeyO', true], ['KeyS', true], ['KeyS', true]]).flat());
});

test('the indicator opens the save panel: what the state means, and what can be done', PLATFORM, async ({ page }) => {
  await fakeDialogs(page, 'dialog');
  await open(page);
  await indicator(page).click();
  const panel = page.getByRole('dialog', { name: 'Autosaved' });
  await expect(panel).toBeVisible();
  await expect(panel).toContainText('Changes are kept on this computer automatically. Save a file to keep your own copy.');
  // Buttons show no key (help text R.2).
  await expect(panel.getByRole('button')).toHaveText(['Save a file', 'Open…', 'Earlier copies…']);
  await panel.getByRole('button', { name: 'Save a file' }).click();
  await expect(panel).toBeHidden();
  // A song never saved: Save a file is Save, which opens Save as (import-export.md 12.2 point 2).
  await saveInDialog(page);
  await expect(indicator(page)).toHaveText('Saved');
  // A song with a file it can write back into: Save, and what Saved means.
  await indicator(page).click();
  const saved = page.getByRole('dialog', { name: 'Saved' });
  await expect(saved).toContainText('Saved to Untitled song' + EXT + '. Nothing has changed since.');
  // Nothing has changed, so Save is shown switched off (saving.md 15,
  // reading 11); the focus goes to the first button that can be used.
  await expect(saved.getByRole('button', { name: 'Save', exact: true })).toBeVisible();
  await expect(saved.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
  // It looks switched off: not in the accent colour of a main button.
  const looks = await saved.getByRole('button', { name: 'Save', exact: true }).evaluate((b) => [getComputedStyle(b).backgroundColor, getComputedStyle(b.nextElementSibling).backgroundColor]);
  expect(looks[0]).toBe(looks[1]);
  await expect(saved.getByRole('button', { name: 'Open…' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(saved).toBeHidden();
  // After a change the panel says Autosaved, and Save can be used again.
  await typeNote(page);
  await hideTab(page);
  await expect(indicator(page)).toHaveText('Autosaved', { timeout: 5000 });
  await indicator(page).click();
  await expect(page.getByRole('dialog', { name: 'Autosaved' }).getByRole('button', { name: 'Save', exact: true })).toBeEnabled();
});

test('in Simple view the save panel says it in plain words', PLATFORM, async ({ page }) => {
  await open(page);
  await page.getByRole('radio', { name: 'Simple' }).click();
  await indicator(page).click();
  const panel = page.getByRole('dialog', { name: 'Autosaved' });
  await expect(panel).toContainText('Your changes are kept automatically. Save a file too, so you have your own copy.');
});

test('when nothing is kept the save panel offers a backup file', PLATFORM, async ({ page }) => {
  await page.addInitScript(() => {
    const refuse = () => { const e = new Error('refused'); e.name = 'SecurityError'; throw e; };
    Object.defineProperty(window, 'indexedDB', { configurable: true, get: refuse });
    Object.defineProperty(window, 'localStorage', { configurable: true, get: refuse });
  });
  await open(page, { keepsNothing: true });
  await typeNote(page);
  await expect(indicator(page)).toHaveText('Not saved');
  await indicator(page).click();
  const panel = page.getByRole('dialog', { name: 'Not saved' });
  await expect(panel).toContainText('This browser isn’t keeping automatic copies, so your changes are only on screen. Save a file to keep them.');
  await expect(panel.getByRole('button', { name: 'Keep a backup file…' })).toBeEnabled();
});

// ---- Step 4: the leave warning, the reminder, and the "Not kept" path

async function keepNothing(page) {
  await page.addInitScript(() => {
    const refuse = () => { const e = new Error('refused'); e.name = 'SecurityError'; throw e; };
    Object.defineProperty(window, 'indexedDB', { configurable: true, get: refuse });
    Object.defineProperty(window, 'localStorage', { configurable: true, get: refuse });
  });
}
// Whether the page asks the browser's "Leave site?" question now.
const asksOnLeave = (page) => page.evaluate(() => {
  const e = new window.Event('beforeunload', { cancelable: true });
  window.dispatchEvent(e);
  return e.defaultPrevented;
});

test('the leave warning is armed only while a copy is waiting', PLATFORM, async ({ page }) => {
  await open(page);
  expect(await asksOnLeave(page)).toBe(false);
  await typeNote(page);
  expect(await asksOnLeave(page)).toBe(true);
  await hideTab(page);
  await expect(indicator(page)).toHaveText('Autosaved', { timeout: 5000 });
  // Not just because the song has no file.
  expect(await asksOnLeave(page)).toBe(false);
});

test('closing the tab with a copy waiting brings the browser’s own question', async ({ page }) => {
  await open(page);
  await typeNote(page);
  const asked = new Promise((resolve) => page.once('dialog', (d) => { resolve(d.type()); d.accept(); }));
  await page.close({ runBeforeUnload: true });
  expect(await asked).toBe('beforeunload');
});

test('when nothing is kept: the leave warning stays armed, the status bar says so once with Save a file, and it works', PLATFORM, async ({ page }) => {
  await keepNothing(page);
  await fakeDialogs(page, 'dialog');
  await open(page, { keepsNothing: true });
  await typeNote(page);
  await expect(status(page)).toHaveText('This browser isn’t keeping automatic copies. Save a file to keep your song.');
  await page.waitForTimeout(2500);
  expect(await asksOnLeave(page)).toBe(true);
  await page.locator('.status').getByRole('button', { name: 'Save a file' }).click();
  await expect(indicator(page)).toHaveText('Saved');
  await expect(page.locator('.status').getByRole('button', { name: 'Save a file' })).toHaveCount(0);
  expect(await asksOnLeave(page)).toBe(false);
});

test('when nothing is kept, another song asks first: Cancel stays, Don’t save goes on', PLATFORM, async ({ page }) => {
  await keepNothing(page);
  await open(page, { keepsNothing: true });
  await nameSong(page, 'Only on screen');
  await fileButton(page).click();
  await fileMenu(page).getByRole('menuitem', { name: 'New song' }).click();
  const question = dialog(page, 'This song isn’t kept anywhere yet. Save a file before you go on?');
  await expect(question).toBeVisible();
  await expect(question.getByRole('button')).toHaveText(['Save a file', 'Don’t save', 'Cancel']);
  await question.getByRole('button', { name: 'Cancel' }).click();
  await expect(question).toBeHidden();
  expect(await titleOf(page)).toBe('Only on screen');
  // Escape is Cancel too.
  await fileButton(page).click();
  await fileMenu(page).getByRole('menuitem', { name: 'New song' }).click();
  await page.keyboard.press('Escape');
  await expect(question).toBeHidden();
  expect(await titleOf(page)).toBe('Only on screen');
  await fileButton(page).click();
  await fileMenu(page).getByRole('menuitem', { name: 'New song' }).click();
  await question.getByRole('button', { name: 'Don’t save' }).click();
  // The name typed is a step of undo: starting a new project asks before the history is cleared (UIX-029).
  await newProject(page).getByRole('button', { name: NEW_PROJECT.go }).click();
  await expect.poll(() => titleOf(page)).toBe('');
});

test('where the browser keeps copies, another song never asks to save; with steps of undo it asks before clearing them', async ({ page }) => {
  await open(page);
  await nameSong(page, 'Kept');
  await fileButton(page).click();
  await fileMenu(page).getByRole('menuitem', { name: 'New song' }).click();
  await expect(newProject(page)).toBeVisible();
  await expect(newProject(page).getByRole('button')).toHaveText([NEW_PROJECT.go, NEW_PROJECT.cancel]);
  await newProject(page).getByRole('button', { name: NEW_PROJECT.go }).click();
  await expect.poll(() => titleOf(page)).toBe('');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await page.evaluate(() => window.App.ui.app.store.history())).toEqual({ undo: 0, redo: 0 });
});

// UIX-029 (owner's ruling, 12 December 2026): the undo history is cleared only when a new project is started,
// and only after the user confirms.
test('a new project asks before the undo history is cleared: Cancel and Escape keep the song and every step', async ({ page }) => {
  await open(page);
  await nameSong(page, 'Kept');
  await nameSong(page, 'Kept again');
  await fileButton(page).click();
  await fileMenu(page).getByRole('menuitem', { name: 'New song' }).click();
  await newProject(page).getByRole('button', { name: NEW_PROJECT.cancel }).click();
  await expect(newProject(page)).toBeHidden();
  expect(await titleOf(page)).toBe('Kept again');
  expect(await page.evaluate(() => window.App.ui.app.store.history().undo)).toBe(2);
  await fileButton(page).click();
  await fileMenu(page).getByRole('menuitem', { name: 'New song' }).click();
  await expect(newProject(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(newProject(page)).toBeHidden();
  expect(await titleOf(page)).toBe('Kept again');
  await page.evaluate(() => window.App.ui.app.store.undo());
  expect(await titleOf(page)).toBe('Kept');
});

test('with nothing to undo, a new project starts without a question', async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.App.ui.app.store.clearHistory());
  await fileButton(page).click();
  await fileMenu(page).getByRole('menuitem', { name: 'New song' }).click();
  await expect.poll(() => page.evaluate(() => window.App.ui.app.store.state.song.title)).toBe('');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('Keep a backup file… asks once, then rewrites the file as you work; the song shows Autosaved', PLATFORM, async ({ page }) => {
  await keepNothing(page);
  await fakeDialogs(page, 'dialog');
  await open(page, { keepsNothing: true });
  // Left out while the browser keeps copies of the song: a row that cannot apply is never greyed (UIX-037).
  await fileButton(page).click();
  await expect(fileMenu(page)).toBeVisible();
  await expect(fileMenu(page).getByRole('menuitem', { name: 'Keep a backup file…' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await nameSong(page, 'Lava Caves');
  await typeNote(page);
  await expect(indicator(page)).toHaveText('Not saved');
  await fileButton(page).click();
  await expect(fileMenu(page).getByRole('menuitem', { name: 'Keep a backup file…' })).toBeEnabled();
  await page.keyboard.press('Escape');
  await indicator(page).click();
  await page.getByRole('dialog', { name: 'Not saved' }).getByRole('button', { name: 'Keep a backup file…' }).click();
  await expect(indicator(page)).toHaveText('Autosaved');
  expect(await page.evaluate(() => [window.files.asked, window.files.written.length])).toEqual([['Lava Caves' + EXT], 1]);
  // Another change (the same note again would change nothing).
  await nameSong(page, 'Lava Caves II');
  // The copy is written about every 5 minutes (PLT-008), or at once as the tab is hidden.
  await page.evaluate(() => window.App.ui.app.keeper.flush());
  await expect.poll(() => page.evaluate(() => window.files.written.length), { timeout: 5000 }).toBe(2);
  expect(await page.evaluate(() => window.files.asked.length)).toBe(1);
  const song = await page.evaluate(() => window.App.core.readProject(new Uint8Array(window.files.written[1].bytes)).song.title);
  expect(song).toBe('Lava Caves II');
  await expect(indicator(page)).toHaveText('Autosaved');
  expect(await asksOnLeave(page)).toBe(false);
});

test('where the browser cannot write to a file as you go, Keep a backup file… says each save is a download', PLATFORM, async ({ page }) => {
  await keepNothing(page);
  await fakeDialogs(page, 'none');
  await open(page, { keepsNothing: true });
  await typeNote(page);
  await indicator(page).click();
  await page.getByRole('dialog', { name: 'Not saved' }).getByRole('button', { name: 'Keep a backup file…' }).click();
  await expect(status(page)).toContainText('each save is a download');
  await expect(page.locator('.status').getByRole('button', { name: 'Save a file' })).toBeVisible();
});

test('after 15 minutes of work on a song with no file, a reminder once, with Save a file', async ({ page }) => {
  await page.clock.install();
  await open(page);
  await typeNote(page);
  await page.clock.fastForward('15:00');
  await typeNote(page);
  await expect(status(page)).toHaveText('Changes are kept on this computer only. Save a file to have your own copy.');
  await expect(page.locator('.status').getByRole('button', { name: 'Save a file' })).toBeVisible();
});

// ---- Step 5: more than one tab (saving.md 11)

test('a song open in one tab: another tab does not offer it at start, and Open recent offers Open a copy', PLATFORM, async ({ page, context }) => {
  await open(page);
  await nameSong(page, 'Neon Harbour');
  await typeNote(page);
  await hideTab(page);
  const other = await context.newPage();
  await open(other);
  // It is not lost, so it is not offered back.
  await expect(dialog(other, 'Restore your work')).toHaveCount(0);
  await fileButton(other).click();
  await fileMenu(other).getByRole('menuitem', { name: 'Open recent' }).click();
  await fileMenu(other).getByRole('menuitem', { name: /Neon Harbour/ }).click();
  await expect(status(other)).toHaveText('Neon Harbour is open in another tab. Open a copy here instead?');
  expect(await titleOf(other)).toBe('');
  await other.locator('.status').getByRole('button', { name: 'Open a copy' }).click();
  await expect.poll(() => titleOf(other)).toBe('Neon Harbour (copy)');
  await expect(other.locator('.menubar .song-title')).toHaveText('Neon Harbour (copy)');
  expect(await other.evaluate(() => window.App.ui.app.store.state.song.patterns[0].channels['1A'][0]))
    .toEqual(await firstNote(page));
  // The copy has copies of its own; the first tab's song is untouched.
  await expect.poll(() => kept(other).then((l) => l.map((s) => s.title).sort())).toEqual(['Neon Harbour', 'Neon Harbour (copy)']);
  // Once the first tab is closed, the song itself opens. The browser lets a closed tab's hold on
  // its song go a moment after the tab is gone, not at once; on a busy machine that moment can
  // come after the next click, so the test waits until the browser has let it go.
  const held = () => other.evaluate(() => navigator.locks.query().then((q) => q.held.filter((l) => /^song:/.test(l.name)).length));
  const before = await held();
  await page.close();
  await expect.poll(held, { message: 'the closed tab\'s hold on its song is let go', timeout: 15000 }).toBe(before - 1);
  await fileButton(other).click();
  await fileMenu(other).getByRole('menuitem', { name: 'Open recent' }).click();
  await fileMenu(other).getByRole('menuitem', { name: /^Neon Harbour ·/ }).click();
  await expect.poll(() => titleOf(other)).toBe('Neon Harbour');
});

test('when another tab upgrades the browser database, this tab lets it, reopens it and carries on keeping', PLATFORM, async ({ page, context }) => {
  await open(page);
  await typeNote(page);
  await hideTab(page);
  const other = await context.newPage();
  // A page of the same folder that does not open the database itself.
  await other.goto('tests/folder-run/keys-proof.html');
  // A newer version of the app in another tab opens the database at a
  // higher version: this tab must not block it.
  const upgraded = await other.evaluate(() => new Promise((resolve) => {
    const r = window.indexedDB.open('ay-song-tool', 2);
    r.onblocked = () => resolve('blocked');
    r.onerror = () => resolve('error');
    r.onsuccess = () => { r.result.close(); resolve('opened'); };
  }));
  expect(upgraded).toBe('opened');
  await other.close();
  // Keeping carries on, and what was kept is still there.
  await nameSong(page, 'After the upgrade');
  await hideTab(page);
  await expect.poll(() => kept(page).then((l) => l.map((s) => s.title))).toEqual(['After the upgrade']);
  await expect(indicator(page)).not.toHaveText('Not saved');
});
