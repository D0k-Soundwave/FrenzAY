// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-001, FMT-002, FMT-007, EXP-004, ENG-011, NFR-008, PLT-016. File,
// Save as… in a real browser, from a folder and from a web address
// (docs/design/import-export.md 3 and 12.2, boards desktop-09 and
// desktop-59): what the dialog offers, the ready check, WAV's choices, and
// the files it writes. On first use only the Project file is ticked (D0k,
// 5 December 2026), so each test ticks the files it is about.
'use strict';
const fs = require('node:fs');
const { test, expect } = require('../helpers/clean-page.js');
const { PLATFORM } = require('../helpers/e2e-sets.js');
const { startInPro } = require('../helpers/start-in-pro.js');

// These are Pro view's screens; Simple is the default for a new user.
startInPro(test);

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

// mode 'none': no save or folder dialog (as in Firefox), so files are downloads.
// mode 'dialog': stand-in save and folder dialogs that record what they were
// given; the folder is called "Music".
async function open(page, mode) {
  await page.addInitScript((m) => {
    window.saved = [];
    window.showOpenFilePicker = undefined;
    if (m === 'none') { window.showSaveFilePicker = undefined; window.showDirectoryPicker = undefined; return; }
    window.showDirectoryPicker = async () => ({
      name: 'Music',
      async getFileHandle(name) {
        return { name, async createWritable() { let data = null; return { async write(b) { data = b; }, async close() { window.saved.push({ name, folder: 'Music', size: data.size || data.byteLength || data.length }); } }; } };
      },
    });
    window.showSaveFilePicker = async (opts) => ({
      name: opts.suggestedName,
      async createWritable() { let data = null; return { async write(b) { data = b; }, async close() { window.saved.push({ name: opts.suggestedName, bytes: Array.from(new Uint8Array(data.buffer ? data.buffer : data)) }); } }; },
    });
  }, mode || 'none');
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  // A song with two notes, so there is something to hear.
  await page.evaluate(() => window.App.ui.app.store.edit((s) => {
    s.title = 'Neon Harbour';
    s.patterns[0].channels['1A'][0] = { note: 60, sample: 0 };
    s.patterns[0].channels['1B'][8] = { note: 67, sample: 0 };
    return true;
  }));
}
const fileButton = (page) => page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name: 'File', exact: true });
const dialog = (page) => page.getByRole('dialog', { name: 'Save as “Neon Harbour”' });
const status = (page) => page.locator('.status-hint');
// Clicks each file tile named, in turn: a tick, or an untick if it was ticked.
async function click(page, ...names) {
  for (const n of names) await dialog(page).locator('.tile.file', { hasText: n }).click();
}
async function openExport(page) {
  await fileButton(page).click();
  await page.getByRole('menu', { name: 'File' }).getByRole('menuitem', { name: 'Save as…' }).click();
  // The first Export of a visit loads the export files: wait for them, then the dialog.
  await page.waitForFunction(() => window.App.loaded('export'));
  await expect(dialog(page)).toBeVisible();
}

// The PT3 fit runs after the dialog is drawn, in slices (D0k, 9 December 2026):
// the .pt3 tile is not marked off until it is known. A test that reads the
// tiles at one moment waits for the fit on the chosen target first.
async function pt3Fitted(page) {
  await page.waitForFunction(() => {
    const m = window.App.ui.exportModel;
    const radios = [...document.querySelectorAll('.dialog.export .export-targets [role="radio"]')];
    const at = radios.findIndex((r) => r.getAttribute('aria-checked') === 'true');
    return at >= 0 && !m.pt3Pending(window.App.ui.app.store.state.song, m.TARGETS[at].id);
  });
}

test('the dialog: three targets, the Project file first and alone ticked on first use, the files in groups, the rest that is not built switched off', PLATFORM, async ({ page }) => {
  await open(page);
  expect(await page.evaluate(() => window.App.loaded('export'))).toBe(false);
  await openExport(page);
  expect(await page.evaluate(() => window.App.loaded('export'))).toBe(true);
  const d = dialog(page);
  const targets = d.getByRole('radiogroup', { name: '1 · Where will it play?' }).getByRole('radio');
  await expect(targets).toHaveCount(3);
  await expect(targets.nth(0)).toHaveAttribute('aria-checked', 'true');
  await expect(d.locator('.tile.target .tile-title')).toHaveText(['ZX Spectrum 128K', 'Pentagon', 'PC']);
  // .xay after .pt3, in Pro view (help text AF, 26 November 2026).
  // .tzx beside .tap (FMT-028, import-export.md 13).
  await expect(d.locator('.tile.file .tile-ext')).toHaveText(['Project file', '.tap', '.tzx', '.asm', '.pt3', '.xay', '.psg', '.ym', '.vgm', 'WAV', 'Stems', '.musicxml']);
  await expect(d.locator('.tile.file', { hasText: 'Project file' }).locator('.tile-sub')).toHaveText('Keeps everything. Open it again to carry on.');
  // Read in the page: in the test tool's Firefox, evaluateAll here after the two text checks above crashed the page every time (5 of 5).
  const ticked = await page.evaluate(() => [...document.querySelectorAll('.dialog.export .tile.file input')].map((e) => [e.checked, e.disabled]));
  expect(ticked).toEqual([[true, false], [false, false], [false, false], [false, false], [false, false], [false, false], [false, false], [false, false], [false, false], [false, false], [false, false], [false, false]]);
  // MP3 and MIDI are not built: their tiles are left out until v2.
  await expect(d.locator('.tile.file.coming')).toHaveCount(0);
  await expect(d.getByText('Coming later')).toHaveCount(0);
  await expect(d.locator('.tile.file', { hasText: '.asm' }).locator('.tile-sub')).toHaveText('For your game');
  await expect(d.locator('.tile.file', { hasText: '.tap' }).locator('.tile-sub')).toHaveText('Load and play');
  await expect(d.getByText('.ay')).toHaveCount(0);
  await expect(d.getByText('.nex')).toHaveCount(0);
  await expect(d.getByText('Spectrum Next')).toHaveCount(0);
  await expect(d.getByText('How will it be used?')).toHaveCount(0);
  // The sections are numbered as shown (help text S.2).
  await expect(d.locator('.export-step')).toHaveText(['1 · Where will it play?', '2 · Files', 'Ready check']);
  await expect(d.getByRole('button', { name: 'Save', exact: true })).toBeFocused();
  await expect(d.getByLabel('File name')).toHaveValue('Neon Harbour');
  // Escape closes it, and nothing is written.
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);
});

test('until a file is ticked or unticked, the files ticked follow the target: the Project file on every machine; after that the user’s own stay', PLATFORM, async ({ page }) => {
  await open(page);
  await openExport(page);
  const d = dialog(page);
  const checked = () => page.evaluate(() => [...document.querySelectorAll('.dialog.export .tile.file')].filter((t) => t.querySelector('input').checked).map((t) => t.querySelector('.tile-ext').textContent));
  await d.getByRole('radio', { name: /^PC/ }).click();
  expect(await checked()).toEqual(['Project file']);
  await d.getByRole('radio', { name: /Pentagon/ }).click();
  expect(await checked()).toEqual(['Project file']);
  await click(page, '.tap', '.ym');
  await d.getByRole('radio', { name: /^PC/ }).click();
  // PC has no .tap: it goes; the user's own others stay.
  expect(await checked()).toEqual(['Project file', '.ym']);
});

// This test first had PT3's tuning line in amber. Help text AC (25 November
// 2026) makes PT3's own tuning part of fitting it, said in the plain style;
// the words are unchanged.
test('the ready check: the timing at the real frame rate, then what PT3 will do, in the plain style', PLATFORM, async ({ page }) => {
  await open(page);
  await openExport(page);
  await pt3Fitted(page);
  await click(page, '.pt3');
  const lines = dialog(page).locator('.ready-line');
  await expect(lines.first()).toHaveText('Plays at 50.02 Hz on 128K timing');
  await expect(lines.nth(1)).toHaveText(/^Notes are written 2 semitones higher and the file names note table 1/);
  await expect(lines.nth(1)).not.toHaveClass(/amber/);
  await dialog(page).getByRole('radio', { name: /Pentagon/ }).click();
  await expect(lines.first()).toHaveText('Plays at 48.83 Hz on Pentagon timing');
  // Without PT3, only the timing.
  await dialog(page).locator('.tile.file', { hasText: '.pt3' }).click();
  await expect(lines).toHaveCount(1);
  await expect(dialog(page).getByRole('button', { name: 'Save', exact: true })).toBeVisible();
});

test('with .tap ticked, the ready check says what the music needs on the Spectrum and which player it uses; PC has no .tap', PLATFORM, async ({ page }) => {
  await open(page);
  await openExport(page);
  const d = dialog(page);
  await click(page, '.tap');
  const lines = d.locator('.ready-line');
  await expect(lines.nth(1)).toHaveText(/^Fits · \d+\.\d KB song \+ \d+\.\d KB player$/);
  await expect(lines.nth(1)).toHaveAttribute('data-help', 'export.fits');
  // The one complete player's line (EXP-044, help text CB).
  await expect(lines.nth(2)).toHaveText(/^Uses .+'s one player: [\d,]+ bytes, the same in every export for this machine\.$/);
  await d.getByRole('radio', { name: /^PC/ }).click();
  const tap = await page.evaluate(() => {
    const e = [...document.querySelectorAll('.dialog.export .tile.file')].find((t) => t.textContent.includes('.tap')).querySelector('input');
    return [e.checked, e.disabled];
  });
  expect(tap).toEqual([false, true]);
});

test('WAV\'s bits and loop are shown only while WAV is ticked', PLATFORM, async ({ page }) => {
  await open(page);
  await openExport(page);
  const d = dialog(page);
  await expect(d.getByRole('radiogroup', { name: 'Bits' })).toBeHidden();
  await click(page, 'WAV');
  await expect(d.getByRole('radiogroup', { name: 'Bits' })).toBeVisible();
  await expect(d.getByRole('radio', { name: '16', exact: true })).toHaveAttribute('aria-checked', 'true');
  // The loop: times through it, starting at 1, and a Fade out tick that is off (EXP-014).
  await expect(d.getByLabel('Times through the loop')).toHaveValue('1');
  await expect(d.getByLabel('Fade out at the end')).not.toBeChecked();
  await d.getByRole('radio', { name: '24', exact: true }).click();
  await expect(d.getByRole('radio', { name: '24', exact: true })).toHaveAttribute('aria-checked', 'true');
  await d.locator('.tile.file', { hasText: 'WAV' }).click();
  await expect(d.getByRole('radiogroup', { name: 'Bits' })).toBeHidden();
});

test('several files are written as one download each, and read back as the song', PLATFORM, async ({ page }) => {
  await open(page, 'none');
  await openExport(page);
  await click(page, 'Project file', '.pt3', '.vgm', 'WAV');
  const downloads = [];
  page.on('download', (d) => downloads.push(d));
  await dialog(page).getByRole('button', { name: 'Save 3 files' }).click();
  await expect(status(page)).toHaveText('3 files sent to your downloads.');
  await expect.poll(() => downloads.length).toBe(3);
  expect(downloads.map((d) => d.suggestedFilename()).sort()).toEqual(['Neon Harbour.pt3', 'Neon Harbour.vgm', 'Neon Harbour.wav']);
  const read = {};
  for (const d of downloads) read[d.suggestedFilename()] = Array.from(fs.readFileSync(await d.path()));
  const back = await page.evaluate((files) => window.App.load('formats').then(() => {
    const f = window.App.formats;
    const song = window.App.ui.app.store.state.song;
    const heard = window.App.core.sequenceSong(song);
    const pt3 = f.importPT3(Uint8Array.from(files['Neon Harbour.pt3']));
    const vgm = f.importVGM(Uint8Array.from(files['Neon Harbour.vgm']), { rate: window.App.core.frameRate('ZX128') });
    const wav = new DataView(Uint8Array.from(files['Neon Harbour.wav']).buffer);
    return {
      pt3: pt3.ok && pt3.song.title,
      vgmSame: JSON.stringify(vgm.frames.map((x) => Array.from(x))) === JSON.stringify(heard.frames.map((x) => Array.from(x))),
      wav: [wav.getUint16(22, true), wav.getUint32(24, true), wav.getUint16(34, true)],
    };
  }), read);
  expect(back).toEqual({ pt3: 'Neon Harbour', vgmSame: true, wav: [2, 44100, 16] });
});

// A page that is not painting (a hidden tab, a stalled compositor) gives no screen refreshes: the
// export still goes on after its short wait for the sentence to show, never stuck at Making.
test('an export with a WAV finishes on a page that gives no screen refreshes', PLATFORM, async ({ page }) => {
  await open(page, 'none');
  await openExport(page);
  await click(page, 'Project file', '.pt3', 'WAV');
  const downloads = [];
  page.on('download', (d) => downloads.push(d));
  await page.evaluate(() => { window.requestAnimationFrame = () => 0; });
  await dialog(page).getByRole('button', { name: 'Save 2 files' }).click();
  await expect(status(page)).toHaveText('2 files sent to your downloads.');
  await expect.poll(() => downloads.length).toBe(2);
});

// Ticks every file tile that can be ticked; Stems per channel, so a song of
// cells can be split.
async function tickEvery(page) {
  const d = dialog(page);
  await pt3Fitted(page);
  const tiles = d.locator('.tile.file');
  const n = await tiles.count();
  for (let i = 0; i < n; i++) {
    const input = tiles.nth(i).locator('input');
    if (!(await input.isDisabled()) && !(await input.isChecked())) await tiles.nth(i).click();
  }
  await d.getByRole('radiogroup', { name: 'Stems' }).getByRole('radio', { name: 'Per channel (A, B, C)' }).click();
}

// import-export.md 3 ("otherwise one download each"). Lane check of
// 3 December 2026: 13 files asked for, 10 arrived in Chromium, and the
// status bar said 13. Measured 4 December 2026: Chromium keeps about ten
// downloads a second from a page and drops the rest without a word.
test('every file asked for arrives as a download, fifteen at once on the Pentagon with the Project file (.tzx since FMT-028), and the status bar counts them', PLATFORM, async ({ page }) => {
  test.setTimeout(60000);
  await open(page, 'none');
  await openExport(page);
  await dialog(page).getByRole('radio', { name: /Pentagon/ }).click();
  await tickEvery(page);
  const downloads = [];
  page.on('download', (d) => downloads.push(d.suggestedFilename()));
  const go = dialog(page).locator('.export-go');
  await expect(go).toHaveText('Save 15 files');
  await go.click();
  await expect(status(page)).toContainText('15 files sent to your downloads.', { timeout: 30000 });
  // Time for any late download to show, as a dropped one never will.
  await page.waitForTimeout(1500);
  expect(downloads.length).toBe(15);
  expect(new Set(downloads).size).toBe(15);
});

// NFR-007, import-export.md 9. Lane checks of 3 December 2026: on the first
// tick of .musicxml in a visit the ready check said "... can't be made:
// f.exportMusicXML is not a function", though the file was written.
test('ticking .musicxml first in a visit: no code words in the ready check, and the score is written', PLATFORM, async ({ page }) => {
  await open(page, 'dialog');
  await openExport(page);
  const d = dialog(page);
  expect(await page.evaluate(() => window.App.loaded('musicxml'))).toBe(false);
  await click(page, 'Project file', '.musicxml');
  await page.waitForFunction(() => window.App.loaded('musicxml'));
  await expect(d.locator('.ready-lines')).not.toContainText('can’t be made');
  await expect(d.locator('.ready-lines')).not.toContainText('not a function');
  await expect(d.locator('.ready-line.amber')).toHaveCount(0);
  await d.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(status(page)).toHaveText('Saved Neon Harbour.musicxml.');
  const saved = await page.evaluate(() => window.saved.map((x) => [x.name, new TextDecoder().decode(Uint8Array.from(x.bytes)).includes('<score-partwise')]));
  expect(saved).toEqual([['Neon Harbour.musicxml', true]]);
});

// Board desktop-09, UIX-023. Lane check of 3 December 2026: with every file
// ticked the dialog was 1,263 to 1,291 px high in a 900 px window, its top
// 182 to 196 px above the window and out of reach; at 1366 x 768 its top was
// at -262 px.
for (const size of [{ width: 1366, height: 768 }, { width: 1440, height: 900 }]) {
  test(`with every file ticked the dialog fits a ${size.width} x ${size.height} window: its title, the machines and the Export button in view`, async ({ page }) => {
    await page.setViewportSize(size);
    await open(page, 'none');
    await openExport(page);
    const d = dialog(page);
    await tickEvery(page);
    // .asm's choices open the most rows.
    await expect(d.locator('.export-asm')).toBeVisible();
    const box = await page.evaluate(() => {
      const r = document.querySelector('.dialog.export').getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, height: window.innerHeight };
    });
    expect(box.top, JSON.stringify(box)).toBeGreaterThanOrEqual(0);
    expect(box.bottom, JSON.stringify(box)).toBeLessThanOrEqual(box.height);
    await expect(d.locator('.dialog-title')).toBeInViewport();
    await expect(d.locator('.export-go')).toBeInViewport();
    // The machines, at the top of the choices, are reached by scrolling inside the dialog.
    await d.getByRole('radio', { name: /Pentagon/ }).scrollIntoViewIfNeeded();
    await expect(d.getByRole('radio', { name: /Pentagon/ })).toBeInViewport();
    await expect(d.locator('.dialog-title')).toBeInViewport();
    // The machine can still be changed, and the files ticked stay.
    await d.getByRole('radio', { name: /Pentagon/ }).click();
    await expect(d.getByRole('radio', { name: /Pentagon/ })).toHaveAttribute('aria-checked', 'true');
    // The last of the choices can be reached by scrolling inside the dialog.
    await d.locator('.export-stems').scrollIntoViewIfNeeded();
    await expect(d.locator('.export-stems')).toBeInViewport();
    await expect(d.locator('.dialog-title')).toBeInViewport();
  });
}

test('one file goes through the save dialog where there is one', PLATFORM, async ({ page }) => {
  await open(page, 'dialog');
  await openExport(page);
  await click(page, 'Project file', '.tap');
  await dialog(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(status(page)).toHaveText('Saved Neon Harbour.tap.');
  const saved = await page.evaluate(() => window.saved.map((s) => s.name));
  expect(saved).toEqual(['Neon Harbour.tap']);
});

// The choice is remembered when files are exported (import-export.md 3), and
// kept from one visit to the next. A dialog closed without exporting keeps
// nothing.
test('the choice of the last export is remembered, from one visit to the next', PLATFORM, async ({ page }) => {
  await open(page);
  await openExport(page);
  await dialog(page).getByRole('radio', { name: /Pentagon/ }).click();
  // Without the Project file: a song saved only as other types is still
  // offered back after the reload (import-export.md 12.2 point 3).
  await click(page, 'Project file', '.ym', 'WAV');
  await dialog(page).getByRole('radio', { name: '24', exact: true }).click();
  // Both downloads are waited for: a download that starts during the reload below stops it.
  const downloads = [];
  page.on('download', (d) => downloads.push(d));
  await dialog(page).getByRole('button', { name: 'Save 2 files' }).click();
  await expect.poll(() => downloads.length, { message: 'both files downloaded' }).toBe(2);
  await expect(status(page)).toHaveText('2 files sent to your downloads.');
  // The restore offer after the reload needs the song kept on this computer:
  // wait until the autosave holds it, with its name, before reloading. The copy is written about every 5 minutes, or
  // at once when the tab is hidden (PLT-008): the tab is hidden, as when the user switches away.
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new window.Event('visibilitychange'));
  });
  await expect.poll(() => page.evaluate(() => window.App.platform.ready().then((a) => a.listRecent().then((list) => (list.length
    ? a.loadAutosave(list[0].songId).then((r) => window.App.core.readProject(r.text).song.title)
    : null)))), { timeout: 10000 }).toBe('Neon Harbour');
  await page.reload();
  await page.evaluate(() => window.App.ui.app.ready);
  // The song had changes, so the next visit offers it back first.
  await page.getByRole('button', { name: 'Restore Neon Harbour' }).click();
  // And the restore done: its offer closed and the song back in place.
  await expect(page.getByRole('dialog', { name: 'Restore your work' })).toHaveCount(0);
  await expect(page.locator('.menubar .song-title')).toHaveText('Neon Harbour');
  await openExport(page);
  await expect(dialog(page).getByRole('radio', { name: /Pentagon/ })).toHaveAttribute('aria-checked', 'true');
  await expect(dialog(page).locator('.tile.file', { hasText: '.ym' }).locator('input')).toBeChecked();
  await expect(dialog(page).locator('.tile.file', { hasText: 'Project file' }).locator('input')).not.toBeChecked();
  await expect(dialog(page).getByRole('radio', { name: '24', exact: true })).toHaveAttribute('aria-checked', 'true');
});

test('a dialog closed without exporting keeps nothing', PLATFORM, async ({ page }) => {
  await open(page);
  await openExport(page);
  await dialog(page).getByRole('radio', { name: /Pentagon/ }).click();
  await page.keyboard.press('Escape');
  await openExport(page);
  await expect(dialog(page).getByRole('radio', { name: /128K/ })).toHaveAttribute('aria-checked', 'true');
});

// Save (import-export.md 12.2 point 2): Ctrl+S saves again what Save as
// last wrote for this song; a song never saved opens Save as. (Ctrl+E,
// which did this for Export, is no longer the app's.)
test('Ctrl+S saves again the files Save as last wrote, with no dialog; before any save it opens Save as', PLATFORM, async ({ page }) => {
  await open(page);
  // The page stops the browser's own Ctrl+S, wherever the focus is.
  await page.evaluate(() => { window.stopped = []; window.addEventListener('keydown', (e) => { if (e.code === 'KeyS') window.stopped.push(e.defaultPrevented); }); });
  await page.getByRole('grid').focus();
  await page.keyboard.press('Control+s');
  await expect(dialog(page)).toBeVisible();
  await page.waitForFunction(() => window.App.loaded('export'));
  await click(page, 'Project file', '.tap', '.psg');
  await dialog(page).getByRole('button', { name: 'Save 2 files' }).click();
  await expect(status(page)).toHaveText('2 files sent to your downloads.');
  await page.evaluate(() => window.App.ui.app.store.set({ notice: '' }));
  const downloads = [];
  page.on('download', (d) => downloads.push(d.suggestedFilename()));
  await page.getByRole('grid').focus();
  await page.keyboard.press('Control+s');
  await expect(status(page)).toHaveText('2 files sent to your downloads.');
  await expect(dialog(page)).toHaveCount(0);
  await expect.poll(() => downloads.length).toBe(2);
  expect(downloads.sort()).toEqual(['Neon Harbour.psg', 'Neon Harbour.tap']);
  expect(await page.evaluate(() => window.stopped)).toEqual([true, true]);
});

test('while a WAV is made the status bar says so, before the result', PLATFORM, async ({ page }) => {
  await open(page, 'none');
  await openExport(page);
  // Every text the status bar shows, in order.
  await page.evaluate(() => {
    window.seen = [];
    const el = document.querySelector('.status-hint');
    new window.MutationObserver(() => window.seen.push(el.textContent)).observe(el, { childList: true, characterData: true, subtree: true });
  });
  await click(page, 'Project file', '.tap', 'WAV');
  await dialog(page).getByRole('button', { name: 'Save 2 files' }).click();
  await expect(status(page)).toHaveText('2 files sent to your downloads.');
  const seen = await page.evaluate(() => window.seen.filter((x, i, all) => x && x !== all[i - 1]));
  expect(seen).toEqual(['Making Neon Harbour.wav…', '2 files sent to your downloads.']);
});

test('several files go into one folder, asked for once, where the browser has a folder dialog', PLATFORM, async ({ page }) => {
  await open(page, 'dialog');
  await openExport(page);
  await click(page, 'Project file', '.tap', '.vgm', 'WAV');
  const downloads = [];
  page.on('download', (d) => downloads.push(d));
  await dialog(page).getByRole('button', { name: 'Save 3 files' }).click();
  await expect(status(page)).toHaveText('Saved 3 files to Music.');
  const saved = await page.evaluate(() => window.saved.map((s) => [s.name, s.folder, s.size > 0]));
  expect(saved).toEqual([['Neon Harbour.tap', 'Music', true], ['Neon Harbour.vgm', 'Music', true], ['Neon Harbour.wav', 'Music', true]]);
  expect(downloads).toEqual([]);
});

// The .asm and its binary (docs/design/game-export.md, help text S.5).
// Its Address is found in the .asm row: since help text AF the .tap tile's
// row has an Address of its own (game-export.md section 2).
test('with .asm ticked: its details row, the block and working memory in the ready check, and an address that does not fit holds the export back', PLATFORM, async ({ page }) => {
  await open(page);
  await openExport(page);
  const d = dialog(page);
  await expect(d.locator('.export-asm').getByLabel('Address', { exact: true })).toBeHidden();
  await click(page, 'Project file', '.asm');
  await expect(d.getByLabel('Also make a binary')).toBeChecked();
  await expect(d.locator('.export-asm').getByLabel('Address', { exact: true })).toHaveValue('32768');
  await expect(d.getByLabel('Working memory')).toHaveValue('');
  // Empty, it shows the address it will use, in muted text (game-export.md 9).
  const work = await page.evaluate(() => window.App.formats.buildGame(window.App.ui.app.store.state.song, { target: 'ZX128', address: 32768 }).work);
  await expect(d.getByLabel('Working memory')).toHaveAttribute('placeholder', String(work));
  const colours = await d.getByLabel('Working memory').evaluate((e) => [getComputedStyle(e, '::placeholder').color, getComputedStyle(e).color]);
  expect(colours[0]).not.toBe(colours[1]);
  await expect(d.getByLabel('Label prefix')).toHaveValue('music_');
  await expect(d.getByRole('radiogroup', { name: 'Player' }).getByRole('radio')).toHaveText(['Smallest', 'Quickest']);
  await expect(d.getByRole('radiogroup', { name: 'Player' }).getByRole('radio', { name: 'Smallest' })).toHaveAttribute('aria-checked', 'true');
  const lines = d.locator('.ready-line');
  await expect(lines.filter({ hasText: /^Player and song at 32,768 to [\d,]+; working memory at [\d,]+ to [\d,]+\.$/ })).toHaveCount(1);
  await expect(lines.filter({ hasText: 'Call music_start once, then music_play once every frame. music_stop silences it.' })).toHaveCount(1);
  await expect(d.getByRole('button', { name: 'Save 2 files' })).toBeEnabled();
  // Hex is read as well.
  await d.locator('.export-asm').getByLabel('Address', { exact: true }).fill('#9000');
  await expect(lines.filter({ hasText: /^Player and song at 36,864 to / })).toHaveCount(1);
  // In the ROM: said in amber, and nothing is exported until it fits. (This
  // was 16,384, below the old floor of 24,576; since 15.10.1 only the ROM is
  // refused, and 16,384 gets the screen warning instead.)
  await d.locator('.export-asm').getByLabel('Address', { exact: true }).fill('16383');
  await expect(lines.filter({ hasText: 'That address is in the ROM, below 16,384. Choose 16,384 or higher.' })).toHaveClass(/amber/);
  await expect(d.getByRole('button', { name: 'Save 2 files' })).toBeDisabled();
  await d.locator('.export-asm').getByLabel('Address', { exact: true }).fill('32768');
  await d.getByLabel('Working memory').fill('#8000');
  await expect(lines.filter({ hasText: 'The working memory overlaps the player or the song. Choose another address.' })).toHaveCount(1);
  await expect(d.getByRole('button', { name: 'Save 2 files' })).toBeDisabled();
  await d.getByLabel('Working memory').fill('');
  await d.getByLabel('Label prefix').fill('tune');
  await expect(lines.filter({ hasText: 'Call tunestart once, then tuneplay once every frame. tunestop silences it.' })).toHaveCount(1);
  // Every export plays the one complete player (EXP-044): Quickest names no
  // other player, and the line stays the one player's (help text CB).
  await d.getByRole('radio', { name: 'Quickest' }).click();
  await expect(lines.filter({ hasText: /^Uses .+'s one player: [\d,]+ bytes, the same in every export for this machine\.$/ })).toHaveCount(1);
  await expect(lines.filter({ hasText: 'as asked' })).toHaveCount(0);
  await d.getByLabel('Also make a binary').uncheck();
  await expect(d.getByRole('button', { name: 'Save', exact: true })).toBeEnabled();
  await d.locator('.tile.file', { hasText: '.asm' }).click();
  await expect(d.locator('.export-asm').getByLabel('Address', { exact: true })).toBeHidden();
});

// The bank build (help text AO): Memory bank after Address, the part in
// main memory shown only with a bank, two parts written, the frees line.
test('with .asm ticked: Memory bank None / 4 / 6; with a bank, Part in main memory at, four files, and the main memory freed', PLATFORM, async ({ page }) => {
  await open(page, 'dialog');
  await openExport(page);
  const d = dialog(page);
  await click(page, 'Project file', '.asm');
  const row = d.locator('.export-asm');
  const bank = d.getByRole('radiogroup', { name: 'Memory bank' });
  await expect(bank.getByRole('radio')).toHaveText(['None', '4', '6']);
  await expect(bank.getByRole('radio', { name: 'None' })).toHaveAttribute('aria-checked', 'true');
  await expect(row.getByLabel('Part in main memory at')).toBeHidden();
  // Memory bank comes straight after Address.
  const order = await row.evaluate((r) => Array.from(r.children).map((c) => c.getAttribute('data-help')));
  expect(order.indexOf('export.bank')).toBe(order.indexOf('export.asm.address') + 1);
  await bank.getByRole('radio', { name: '4' }).click();
  await expect(row.getByLabel('Part in main memory at')).toBeVisible();
  await expect(row.getByLabel('Part in main memory at')).toHaveValue('32768');
  await expect(row.getByLabel('Address', { exact: true })).toHaveValue('49152');
  const lines = d.locator('.ready-line');
  await expect(lines.filter({ hasText: /^Frees [\d,]+ bytes of main memory\.$/ })).toHaveCount(1);
  await expect(d.getByRole('button', { name: 'Save 4 files' })).toBeEnabled();
  // The part in main memory must end below 49,152: said, and held back.
  await row.getByLabel('Part in main memory at').fill('49150');
  await expect(lines.filter({ hasText: 'The part left in main memory must end below 49,152. Choose a lower address for it.' })).toHaveClass(/amber/);
  await expect(d.getByRole('button', { name: 'Save 4 files' })).toBeDisabled();
  await row.getByLabel('Part in main memory at').fill('32768');
  await d.getByRole('button', { name: 'Save 4 files' }).click();
  await expect(status(page)).toHaveText('Saved 4 files to Music.');
  const saved = await page.evaluate(() => window.saved.map((x) => x.name));
  expect(saved).toEqual(['Neon Harbour-main.asm', 'Neon Harbour-main-128k.bin', 'Neon Harbour-bank4.asm', 'Neon Harbour-bank4-128k.bin']);
  // None again: the field goes, the Address comes back.
  await openExport(page);
  await bank.getByRole('radio', { name: 'None' }).click();
  await expect(row.getByLabel('Part in main memory at')).toBeHidden();
  await expect(row.getByLabel('Address', { exact: true })).toHaveValue('32768');
});

// The music volume and fade (docs/design/game-extras.md section 4, help text U).
// The one complete player always holds the music volume and fade (EXP-044),
// so the ready check says it is in whether or not the tick is on.
test('with .asm ticked: "Music volume and fade" is off at first, and the ready check says the part is in either way', PLATFORM, async ({ page }) => {
  await open(page);
  await openExport(page);
  const d = dialog(page);
  await click(page, 'Project file', '.asm');
  const tick = d.getByLabel('Music volume and fade');
  await expect(tick).not.toBeChecked();
  await expect(tick.locator('xpath=..')).toHaveAttribute('data-help', 'export.game.fade');
  const said = d.locator('.ready-line', { hasText: 'Music volume and fade: in. The game writes start + 12 and + 13 and reads + 14.' });
  await expect(said).toHaveCount(1);
  await tick.check();
  await expect(said).toHaveCount(1);
  await tick.uncheck();
  await expect(said).toHaveCount(1);
});

// A player kept in read-only memory (help text export.rom-safe): a Pro tick
// on the .asm row, off at first; ticked, the export is made without the
// player state in its own code, and no line names that state.
test('with .asm ticked: "Player in read-only memory" is off at first and ticked leaves the state out of the code', PLATFORM, async ({ page }) => {
  await open(page);
  await openExport(page);
  const d = dialog(page);
  await click(page, 'Project file', '.asm');
  const tick = d.getByLabel('Player in read-only memory');
  await expect(tick).not.toBeChecked();
  await expect(tick.locator('xpath=..')).toHaveAttribute('data-help', 'export.rom-safe');
  await tick.check();
  await expect(tick).toBeChecked();
  const said = d.locator('.ready-line', { hasText: "the player's state kept in its own code" });
  await expect(said).toHaveCount(0);
});

test('in Simple view the .asm tile has no details row, and the defaults are used (game-export.md 9)', PLATFORM, async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'simple' }));
  // Simple has no File menu (desktop-19): Ctrl+Shift+S opens Save as.
  await page.keyboard.press('Control+Shift+s');
  await page.waitForFunction(() => window.App.loaded('export'));
  // Simple view's title for the dialog (help text V).
  const d = page.getByRole('dialog', { name: 'Save as “Neon Harbour”' });
  await expect(d).toBeVisible();
  await click(page, 'Project file', '.asm');
  await expect(d.locator('.tile.file', { hasText: '.asm' }).locator('input')).toBeChecked();
  await expect(d.locator('.export-asm').getByLabel('Address', { exact: true })).toBeHidden();
  await expect(d.getByLabel('Also make a binary')).toBeHidden();
  await expect(d.locator('.ready-line').filter({ hasText: /^Player and song at 32,768 to / })).toHaveCount(1);
  // Simple view's word for the button (help text V).
  await expect(d.getByRole('button', { name: 'Save 2 files' })).toBeEnabled();
});

test('.asm and .bin are written into the folder, the binary built for the address chosen', PLATFORM, async ({ page }) => {
  await open(page, 'dialog');
  await openExport(page);
  const d = dialog(page);
  await click(page, 'Project file', '.asm');
  await d.locator('.export-asm').getByLabel('Address', { exact: true }).fill('$A000');
  await d.getByRole('button', { name: 'Save 2 files' }).click();
  await expect(status(page)).toHaveText('Saved 2 files to Music.');
  const saved = await page.evaluate(() => window.saved.map((s) => [s.name, s.folder, s.size > 0]));
  expect(saved).toEqual([['Neon Harbour.asm', 'Music', true], ['Neon Harbour-128k.bin', 'Music', true]]);
  // The same, made in the page: the three jumps at 40,960 and the header's entry points.
  const made = await page.evaluate(() => {
    const m = window.App.ui.exportModel;
    const c = m.setAsm({ ...m.defaultChoice('ZX128'), files: ['asm'], own: true }, { address: '$A000' });
    const out = m.makeFiles(window.App.ui.app.store.state.song, c);
    const bin = out.files[1].bytes;
    return { jump: bin[0], text: new TextDecoder().decode(out.files[0].bytes).split('\n').slice(0, 3) };
  });
  expect(made.jump).toBe(0xc3);
  expect(made.text[0]).toBe('; Song: Neon Harbour');
});

test('a song PT3 cannot play exactly, in Pro view: the .pt3 tile says the reasons are listed below, and they are in the ready check (help text AC)', PLATFORM, async ({ page }) => {
  await open(page, 'none');
  await page.evaluate(() => window.App.ui.app.store.edit((s) => { s.target.rate = 100; return true; }));
  await openExport(page);
  const tile = dialog(page).locator('.tile.file', { hasText: '.pt3' });
  await expect(tile).toHaveClass(/off/);
  await expect(tile.locator('input')).toBeDisabled();
  await expect(tile.locator('.tile-sub')).toHaveText("PT3 can't play this song exactly. The reasons are listed below.");
  await expect(tile.getByRole('link')).toHaveCount(0);
  const ready = dialog(page).locator('.ready-lines');
  await expect(ready).toContainText("PT3 can't play this song exactly, so .pt3 is off:");
  await expect(ready.locator('.ready-reason')).toHaveText(['The faster player rate needs more than one player call a frame.']);
  // .xay can be saved (help text AF, 26 November 2026): the next step names it
  // with .tap and .asm; until then it named .tap and .asm only.
  await expect(ready).toContainText('Save it as .xay, or as a .tap or .asm, which carry');
});

// The .xay in the Export dialog (help text AF, 26 November 2026; version 2.0, FMT-042).
test('the .xay tile: in Pro view after .pt3, worded "XAY song file", and it writes {name}.xay', PLATFORM, async ({ page }) => {
  await open(page, 'none');
  await openExport(page);
  const d = dialog(page);
  const tile = d.locator('.tile.file', { hasText: '.xay' });
  await expect(tile.locator('.tile-sub')).toHaveText('XAY song file');
  await expect(tile).toHaveAttribute('data-help', 'export.fmt.xay');
  await click(page, 'Project file');
  await tile.click();
  await expect(tile.locator('input')).toBeChecked();
  const download = page.waitForEvent('download');
  await d.getByRole('button', { name: 'Save', exact: true }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('Neon Harbour.xay');
  const bytes = fs.readFileSync(await file.path());
  // The .xay 2.0 head (FMT-042): version #20, file layout #08 (the machine byte follows).
  expect(Array.from(bytes.subarray(0, 5))).toEqual([0x58, 0x41, 0x59, 0x20, 0x08]);
});

test('in Simple view the dialog draws no .xay tile', PLATFORM, async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'simple' }));
  await page.keyboard.press('Control+Shift+s');
  await page.waitForFunction(() => window.App.loaded('export'));
  const d = page.getByRole('dialog', { name: 'Save as “Neon Harbour”' });
  await expect(d).toBeVisible();
  // Simple's stems file is "One file per part"; Pro keeps "Stems" (help text BG).
  await expect(d.locator('.tile.file .tile-ext')).toHaveText(['Project file', '.tap', '.tzx', '.asm', '.pt3', '.psg', '.ym', '.vgm', 'WAV', 'One file per part', '.musicxml']);
});

test('with .tap ticked in Pro view: Address and Song address, empty for the usual place, and an address that does not fit holds the export back', PLATFORM, async ({ page }) => {
  await open(page);
  await openExport(page);
  const d = dialog(page);
  const row = d.locator('.export-tap');
  // .tap is not ticked at first, so its row is hidden until it is.
  await expect(row).toBeHidden();
  await click(page, '.tap');
  await expect(row.getByLabel('Address', { exact: true })).toBeVisible();
  await expect(row.getByLabel('Address', { exact: true })).toHaveValue('');
  await expect(row.getByLabel('Song address')).toHaveValue('');
  // Empty, it shows the address the .tap loads the player at, in muted text.
  const origin = await page.evaluate(() => window.App.formats.exportTap(window.App.ui.app.store.state.song, { target: 'ZX128', name: 'x' }).spectrum.origin);
  await expect(row.getByLabel('Address', { exact: true })).toHaveAttribute('placeholder', String(origin));
  const lines = d.locator('.ready-line');
  await row.getByLabel('Address', { exact: true }).fill('16000');
  await expect(lines.filter({ hasText: 'That address is in the ROM, below 16,384. Choose 16,384 or higher.' })).toHaveClass(/amber/);
  await expect(d.getByRole('button', { name: 'Save 2 files' })).toBeDisabled();
  await row.getByLabel('Address', { exact: true }).fill('#7000');
  await expect(d.getByRole('button', { name: 'Save 2 files' })).toBeEnabled();
  await row.getByLabel('Song address').fill('nowhere');
  await expect(lines.filter({ hasText: 'Leave it empty to keep the song straight after the player, or type an address to keep it apart.' })).toHaveCount(1);
  await expect(d.getByRole('button', { name: 'Save 2 files' })).toBeDisabled();
  await row.getByLabel('Song address').fill('40000');
  await expect(d.getByRole('button', { name: 'Save 2 files' })).toBeEnabled();
  // Unticked, the row goes.
  await d.locator('.tile.file', { hasText: '.tap' }).click();
  await expect(row).toBeHidden();
});

// The .tzx (FMT-028, import-export.md 13): the same tape as the .tap, with
// its details row, its ready check and its own size. There is no .csw tile
// (D0k, 7 December 2026).
test('the .tzx tile: off at first, the .tap details row while it is ticked, the ready check with its size; it saves the same tape as the .tap', PLATFORM, async ({ page }) => {
  await open(page, 'dialog');
  await openExport(page);
  const d = dialog(page);
  const row = d.locator('.export-tap');
  await expect(d.locator('.tile.file', { hasText: '.tzx' }).locator('input')).not.toBeChecked();
  await expect(d.locator('.tile.file', { hasText: '.tzx' })).toHaveAttribute('data-help', 'export.fmt.tzx');
  await expect(d.locator('.tile.file', { hasText: '.csw' })).toHaveCount(0);
  await expect(row).toBeHidden();
  await click(page, 'Project file', '.tzx');
  await expect(row.getByLabel('Address', { exact: true })).toBeVisible();
  const lines = d.locator('.ready-line');
  await expect(lines.filter({ hasText: /^Neon Harbour\.tzx · \d+\.\d KB$/ })).toHaveCount(1);
  // The .tap's own lines, as with .tap ticked.
  await expect(lines.filter({ hasText: /^Fits · / })).toHaveCount(1);
  // With the .tap ticked too: the .tap's lines once, then the size.
  await click(page, '.tap');
  await expect(lines.filter({ hasText: /^Neon Harbour\.tzx · \d+\.\d KB$/ })).toHaveCount(1);
  await expect(lines.filter({ hasText: /^Fits · / })).toHaveCount(1);
  // Both unticked, the row goes; ticked again, it is back.
  await click(page, '.tap', '.tzx');
  await expect(row).toBeHidden();
  await click(page, '.tzx');
  await expect(row.getByLabel('Address', { exact: true })).toBeVisible();
  await click(page, '.tap');
  await d.getByRole('button', { name: 'Save 2 files' }).click();
  await expect.poll(() => page.evaluate(() => window.saved.length)).toBe(2);
  const saved = await page.evaluate(() => {
    const F = window.App.formats;
    const tap = F.exportTap(window.App.ui.app.store.state.song, { target: 'ZX128', name: 'Neon Harbour' }).bytes;
    // Two files go into the folder chosen; the stand-in folder keeps their sizes.
    return window.saved.map((s) => [s.name, s.size === (s.name.endsWith('.tzx') ? F.tzxFromTap(tap) : tap).length]);
  });
  expect(saved.sort()).toEqual([['Neon Harbour.tap', true], ['Neon Harbour.tzx', true]]);
});

test('in Simple view the .tap tile has no Address or Song address', PLATFORM, async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'simple' }));
  await page.keyboard.press('Control+Shift+s');
  await page.waitForFunction(() => window.App.loaded('export'));
  const d = page.getByRole('dialog', { name: 'Save as “Neon Harbour”' });
  await click(page, '.tap');
  await expect(d.locator('.tile.file', { hasText: '.tap' }).locator('input')).toBeChecked();
  await expect(d.locator('.export-tap')).toBeHidden();
  await expect(d.locator('.export-tap').getByLabel('Song address')).toBeHidden();
});

// Stems (FMT-027): a WAV for each part, or for each chip channel, in Pro view.
test('the Stems tile: Per part or Per channel (A, B, C) while it is ticked, with the bits and loop of WAV; per channel writes three WAVs', PLATFORM, async ({ page }) => {
  await open(page, 'dialog');
  await openExport(page);
  const d = dialog(page);
  const tile = d.locator('.tile.file', { hasText: 'Stems' });
  await expect(tile.locator('.tile-sub')).toHaveText('A file per part');
  const by = d.getByRole('radiogroup', { name: 'Stems' });
  await expect(by).toBeHidden();
  // WAV off and Stems on: the bits and the loop are there, for the stems.
  await click(page, 'Project file');
  await tile.click();
  await expect(by).toBeVisible();
  await expect(d.getByRole('radiogroup', { name: 'Bits' })).toBeVisible();
  await expect(by.getByRole('radio', { name: 'Per part' })).toHaveAttribute('aria-checked', 'true');
  await by.getByRole('radio', { name: 'Per channel (A, B, C)' }).click();
  await expect(by.getByRole('radio', { name: 'Per channel (A, B, C)' })).toHaveAttribute('aria-checked', 'true');
  await d.getByRole('button', { name: 'Save 3 files' }).click();
  await expect(status(page)).toHaveText('Saved 3 files to Music.');
  const saved = await page.evaluate(() => window.saved.map((s) => [s.name, s.size > 44]));
  expect(saved).toEqual([['Neon Harbour-a.wav', true], ['Neon Harbour-b.wav', true], ['Neon Harbour-c.wav', true]]);
});

test('Stems per part, for a song of cells: the Export button is off and the reason is beside it; another file ticked turns it on', PLATFORM, async ({ page }) => {
  await open(page, 'dialog');
  await openExport(page);
  const d = dialog(page);
  await click(page, 'Project file', 'Stems');
  const go = d.locator('.export-go');
  await expect(go).toBeDisabled();
  await expect(go).toContainText('Save 0 files');
  await expect(d.locator('.ready-lines')).toContainText('Stems per part need a song written in parts. Choose Per channel instead.');
  await click(page, 'WAV');
  await expect(go).toBeEnabled();
});

// Pro's Export stage (EXP-004, EXP-008): the dialog's contents as a stage.
test('the Export stage tab shows the dialog\'s contents as a stage; Export writes the files and the stage stays; the dialog still opens from File', PLATFORM, async ({ page }) => {
  await open(page, 'dialog');
  const tab = page.locator('.stage-tab[data-stage="export"]');
  await expect(tab).toBeEnabled();
  await tab.click();
  const panel = page.locator('.export-host .export-stage-panel');
  await expect(panel).toBeVisible();
  await expect(panel.getByRole('heading', { name: 'Save as “Neon Harbour”' })).toBeVisible();
  await expect(panel.locator('.export-targets .tile.target')).toHaveCount(3);
  await expect(panel.locator('.ready-lines li').first()).toBeVisible();
  await expect(page.locator('.dialog.export')).toHaveCount(0);
  await expect(tab).toHaveAttribute('aria-current', 'page');
  // The same choice as the dialog's: the Project file is ticked on first use.
  const go = panel.locator('.export-go');
  await expect(go).toBeEnabled();
  await go.click();
  await page.waitForFunction(() => window.saved.length > 0);
  await expect(panel).toBeVisible();
  // Back to Write: the stage is hidden; the File menu still opens the dialog.
  await page.locator('.stage-tab[data-stage="write"]').click();
  await expect(page.locator('.export-host')).toBeHidden();
  await openExport(page);
});
