// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: BGN-015, BGN-016, BGN-020, EXP-004, EXP-008, NFR-007, NFR-008,
// PLT-016. The Share stage, Simple view slice 2 of
// docs/design/simple-build-plan.md (board desktop-26, help text N.6 and
// O.2): Play on a Spectrum with the .tap's size, Hear the file, Share as a
// sound file, the steps for getting the file onto the machine chosen, More
// formats and "Your music is yours", from a folder and from a web address.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { PLATFORM } = require('../helpers/e2e-sets.js');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

// mode 'none': no save dialog (as in Firefox), so a file is a download.
// mode 'dialog': a stand-in save dialog that records what it was given.
async function open(page, mode, machine) {
  await page.addInitScript((m) => {
    window.saved = [];
    window.showOpenFilePicker = undefined;
    window.showDirectoryPicker = undefined;
    if (m === 'none') { window.showSaveFilePicker = undefined; return; }
    window.showSaveFilePicker = async (opts) => ({
      name: opts.suggestedName,
      async createWritable() { let data = null; return { async write(b) { data = b; }, async close() { window.saved.push({ name: opts.suggestedName, bytes: Array.from(new Uint8Array(data.buffer ? data.buffer : data)) }); } }; },
    });
  }, mode || 'none');
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  // The first-run tips are off, so they never stand over what a test clicks.
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
  // Simple view begins at the Start screen (slice 8): these tests begin on a stage.
  await page.evaluate(() => window.App.ui.app.store.set({ start: false }));
  // The demo song is open at first; these tests begin with a new empty song.
  await page.evaluate(() => { const st = window.App.ui.app.store; st.setSong(window.App.ui.newSong(st.state.view)); });
  // A song with two notes and a name, made for the machine given.
  await page.evaluate((target) => {
    const song = window.App.core.createSong({ title: 'Neon Harbour', target: { machine: target } });
    song.patterns[0].channels['1A'][0] = { note: 60, sample: 0 };
    song.patterns[0].channels['1B'][8] = { note: 67, sample: 0 };
    window.App.ui.app.store.setSong(song);
  }, machine || 'ZX128');
  await page.getByRole('radiogroup', { name: 'Interface level' }).getByRole('radio', { name: 'Simple' }).click();
}
const tabs = (page) => page.getByRole('navigation', { name: 'Workspace' }).getByRole('button');
const stage = (page) => page.getByRole('region', { name: 'Share “Neon Harbour”' });
async function openShare(page) {
  await tabs(page).filter({ hasText: 'Share' }).click();
  // The first visit loads the stage's files: wait for them, then the stage.
  await page.waitForFunction(() => window.App.loaded('share'));
  await expect(stage(page)).toBeVisible();
}
// The .tap and its size as the Export dialog's workings make them, in the page.
const tapInPage = (page) => page.evaluate(() => {
  const song = window.App.ui.app.store.state.song;
  const made = window.App.ui.exportModel.makeFiles(song, { target: song.target.machine, files: ['tap'] }, { untitled: 'Untitled song' });
  return Array.from(made.files[0].bytes);
});

test('the stage loads on first use and shows the board: Play on a Spectrum with the size, Share, the steps, More formats, Your music is yours', PLATFORM, async ({ page }) => {
  await open(page);
  expect(await page.evaluate(() => window.App.loaded('share'))).toBe(false);
  await openShare(page);
  const s = stage(page);
  await expect(page.locator('.simple-soon')).toBeHidden();
  await expect(s.getByRole('heading', { level: 1 })).toHaveText('Share “Neon Harbour”');
  // How long the song plays, in the words the restore offer uses.
  const length = await page.evaluate(() => window.App.ui.songLength(window.App.core.playingSeconds(window.App.ui.app.store.state.song)));
  await expect(s.locator('.share-length')).toHaveText(length);

  // Keep working on it later, first and the primary card (import-export.md
  // 12.2 point 5, board SimpleShare, help text BJ): it saves the project file.
  const keep = s.getByRole('group', { name: 'Keep working on it later' });
  await expect(s.locator('.share-card').first()).toHaveAttribute('data-help', 'share.keep');
  await expect(keep.getByText('Saves a project file with everything in it.')).toBeVisible();
  await expect(keep.getByRole('button', { name: /^Save Neon Harbour\./ })).toHaveClass(/primary/);

  // Play on a Spectrum (help text N.6), with the .tap's real size.
  const spectrum = s.getByRole('group', { name: 'Play on a Spectrum' });
  await expect(spectrum).toHaveAttribute('data-help', 'simple.share.spectrum');
  await expect(spectrum.getByText('One file that loads and plays by itself on a Spectrum 128K, +2, +3 or an emulator.')).toBeVisible();
  await expect(spectrum.getByText('File size, made as small as possible')).toBeVisible();
  const bytes = (await tapInPage(page)).length;
  await expect(spectrum.locator('.share-bytes')).toHaveText(bytes.toLocaleString('en-GB') + ' bytes');
  await expect(spectrum.locator('.share-memory')).toHaveText(`About ${Math.round(bytes * 100 / 131072)}% of a 128K Spectrum’s memory`.replace(/^About 0%/, 'Less than 1%'));
  await expect(spectrum.getByRole('meter')).toHaveAttribute('aria-valuenow', String(bytes));
  await expect(spectrum.getByRole('button', { name: 'Hear the file' })).toHaveAttribute('data-help', 'simple.share.hear');
  await expect(spectrum.getByRole('button', { name: 'Save Neon Harbour.tap' })).toBeEnabled();

  // Share: MP3 shown, switched off until it is built; WAV chosen.
  const audio = s.getByRole('group', { name: 'Share', exact: true });
  await expect(audio).toHaveAttribute('data-help', 'simple.share.audio');
  await expect(audio.getByText('A sound file anyone can play on a phone or computer, or post online.')).toBeVisible();
  const mp3 = audio.getByRole('radio', { name: 'MP3 · small' });
  const wav = audio.getByRole('radio', { name: 'WAV · best quality' });
  await expect(mp3).toBeDisabled();
  await expect(mp3).toHaveAttribute('data-help', 'simple.share.mp3');
  await expect(wav).toHaveAttribute('aria-checked', 'true');
  await expect(wav).toHaveAttribute('data-help', 'simple.share.wav');
  await expect(audio.getByRole('button', { name: 'Save Neon Harbour.wav' })).toBeEnabled();
  // One file per part (FMT-027), not chosen at first.
  await expect(audio.getByRole('radio', { name: 'One file per part' })).toHaveAttribute('aria-checked', 'false');

  // Get it onto your Spectrum (help text O.2): two lists of numbered steps.
  const onto = s.getByRole('group', { name: 'Get it onto your Spectrum' });
  await expect(onto).toHaveAttribute('data-help', 'share.onto.title');
  await expect(onto.getByRole('list', { name: 'With an SD card' }).getByRole('listitem')).toHaveText([
    'Save the file.', 'Copy it to the SD card.', 'Put the card in the Spectrum’s SD add-on and switch on.',
    'Choose the file from the list on screen. It loads and plays by itself.',
  ]);
  await expect(onto.getByRole('list', { name: 'In an emulator' }).getByRole('listitem')).toHaveText([
    'Save the file.', 'Open your Spectrum emulator and set it to a 128K machine.',
    'Open the file from the emulator’s File menu. It loads and plays by itself.',
  ]);

  // More formats, and the button that opens the full choice.
  const more = s.getByRole('group', { name: 'More formats' });
  await expect(more).toHaveAttribute('data-help', 'simple.share.more');
  await expect(more.locator('.share-format')).toHaveText(['.pt3', '.asm', '.psg', '.ym', '.vgm', 'WAV', 'MIDI']);
  // Save as, the same choices as File, Save as (board SimpleShare, help text BJ).
  await expect(more.getByRole('button', { name: 'Save as…' })).toBeVisible();

  await expect(s.getByText('Your music is yours')).toBeVisible();
  await expect(s.locator('.share-yours')).toHaveAttribute('data-help', 'export.yours');
  // In Simple view's words (help text V), never "Exported".
  await expect(s.locator('.share-yours')).toContainText('The files contain only your song and');
  // The status bar says what the stage is for.
  await expect(page.locator('.status-hint')).toHaveText('Pick how you want to save it');
  // Check my song stays in the stage bar on every Simple stage (M6.3).
  await expect(page.getByRole('button', { name: 'Check my song' })).toBeVisible();
  expect(await page.locator('#app').innerText()).not.toMatch(/\[[a-z]+\.[a-z.-]+\]/);
});

test('for a Pentagon: the words, the memory and the emulator step name it', PLATFORM, async ({ page }) => {
  await open(page, 'none', 'PENTAGON');
  await openShare(page);
  const s = stage(page);
  await expect(s.getByText('One file that loads and plays by itself on a Pentagon or an emulator.')).toBeVisible();
  await expect(s.locator('.share-memory')).toHaveText(/ of a Pentagon’s memory$/);
  await expect(s.getByRole('list', { name: 'In an emulator' }).getByRole('listitem').nth(1)).toHaveText('Open your Spectrum emulator and set it to a Pentagon machine.');
  await expect(s.getByRole('list', { name: 'With an SD card' }).getByRole('listitem').nth(2)).toHaveText('Put the card in your Pentagon’s SD card interface and switch on.');
  await expect(page.locator('.simple-made-for .readout-value')).toHaveText('Pentagon');
});

test('Save the .tap: the file Export makes for the machine, through the save dialog, said in Simple words', PLATFORM, async ({ page }) => {
  await open(page, 'dialog', 'PENTAGON');
  await openShare(page);
  await stage(page).getByRole('button', { name: 'Save Neon Harbour.tap' }).click();
  await page.waitForFunction(() => window.saved.length === 1);
  const saved = await page.evaluate(() => window.saved[0]);
  expect(saved.name).toBe('Neon Harbour.tap');
  expect(saved.bytes).toEqual(await tapInPage(page));
  await expect(page.locator('.status-hint')).toHaveText('Your file is saved.');
});

test('Save the WAV: a download where there is no save dialog', PLATFORM, async ({ page }) => {
  await open(page, 'none');
  await openShare(page);
  const downloading = page.waitForEvent('download');
  await stage(page).getByRole('button', { name: 'Save Neon Harbour.wav' }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe('Neon Harbour.wav');
  await expect(page.locator('.status-hint')).toHaveText('Your file was downloaded. Look in your Downloads folder.');
});

// The game build's files: Share's two Save buttons never use them. The
// effect bank is the .tap's too: the one complete player packs a song's
// effects with it (EXP-044).
const GAME_FILES = ['src/players/game-bin.js', 'src/players/game-asm.js', 'src/allocator/effect-room.js', 'src/formats/game.js'];
const gameFilesIn = (page) => page.evaluate((files) => files.filter((f) => document.querySelector('script[src$="' + f + '"]')), GAME_FILES);

test('Share and its two Save buttons leave the game files to More formats, and write the same bytes once they are loaded', PLATFORM, async ({ page }) => {
  await open(page, 'dialog');
  await openShare(page);
  const save = async (name) => {
    const n = await page.evaluate(() => window.saved.length);
    await stage(page).getByRole('button', { name }).click();
    await page.waitForFunction((k) => window.saved.length === k + 1, n);
    return page.evaluate((k) => window.saved[k], n);
  };
  const tap = await save('Save Neon Harbour.tap');
  const wav = await save('Save Neon Harbour.wav');
  expect(await gameFilesIn(page)).toEqual([]);
  expect(await page.evaluate(() => window.App.loaded('export'))).toBe(false);
  // More formats: the Export dialog brings the game files.
  await stage(page).getByRole('button', { name: 'Save as…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Save as “Neon Harbour”' });
  await expect(dialog).toBeVisible();
  expect(await gameFilesIn(page)).toEqual(GAME_FILES);
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toBeHidden();
  expect((await save('Save Neon Harbour.tap')).bytes).toEqual(tap.bytes);
  expect((await save('Save Neon Harbour.wav')).bytes).toEqual(wav.bytes);
  expect(tap.bytes).toEqual(await tapInPage(page));
});

test('Save as… opens the full choice, with the song’s machine', PLATFORM, async ({ page }) => {
  await open(page, 'none', 'PENTAGON');
  await openShare(page);
  await stage(page).getByRole('button', { name: 'Save as…' }).click();
  // Simple view's title for the dialog (help text V).
  const dialog = page.getByRole('dialog', { name: 'Save as “Neon Harbour”' });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('.tile.target[aria-checked="true"] .tile-title')).toHaveText('Pentagon');
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toBeHidden();
  await expect(stage(page)).toBeVisible();
});

// Since EXP-012 (D0k, 10 December 2026) PT3 is offered only for a song written
// for PT3: these two songs are written in cells (they had a Simple part before).

test('a song in cells that PT3 plays exactly: .pt3 is offered in More formats and in the Export dialog (help text AC)', PLATFORM, async ({ page }) => {
  await open(page, 'none');
  await page.evaluate(() => {
    const s = window.App.ui.app.store;
    s.edit((song) => { song.patterns.forEach((pat) => { delete pat.parts; }); song.patterns[0].channels['1A'][0] = { note: 69, sample: 0 }; return true; });
  });
  await openShare(page);
  const more = stage(page).getByRole('group', { name: 'More formats' });
  await expect(more.locator('.share-format', { hasText: '.pt3' })).not.toHaveClass(/off/);
  await expect(more.locator('.share-formats-off')).toBeHidden();
  await stage(page).getByRole('button', { name: 'Save as…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Save as “Neon Harbour”' });
  const tile = dialog.locator('.tile.file', { hasText: '.pt3' });
  await expect(tile.locator('input')).toBeEnabled();
  await dialog.getByRole('radio', { name: /^PC/ }).click();
  // On first use only the Project file is ticked (import-export.md 12.2); .pt3 can be ticked.
  await tile.click();
  await expect(tile.locator('input')).toBeChecked();
});

test('a song PT3 cannot play exactly: .pt3 is off, with why, in More formats and in the Export dialog (help text AC)', PLATFORM, async ({ page }) => {
  await open(page, 'none');
  await page.evaluate(() => {
    const s = window.App.ui.app.store;
    // A faster player rate: a Showcase way PT3 players cannot play.
    s.edit((song) => { song.patterns.forEach((pat) => { delete pat.parts; }); song.patterns[0].channels['1A'][0] = { note: 69, sample: 0 }; song.target.rate = 100; return true; });
  });
  await openShare(page);
  const more = stage(page).getByRole('group', { name: 'More formats' });
  const pt3 = more.locator('.share-format', { hasText: '.pt3' });
  await expect(pt3).toHaveClass(/off/);
  await expect(pt3).toHaveAttribute('aria-disabled', 'true');
  await expect(more).toContainText("This song uses things a PT3 file can't play, so it can't be saved as PT3.");
  await expect(more).toContainText("The faster player rate can't be played by PT3 players.");
  await expect(more).toContainText('Save it for the Spectrum instead. It plays exactly the same there.');
  await expect(more.locator('.share-format', { hasText: '.psg' })).not.toHaveClass(/off/);
  await stage(page).getByRole('button', { name: 'Save as…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Save as “Neon Harbour”' });
  const tile = dialog.locator('.tile.file', { hasText: '.pt3' });
  await expect(tile.locator('input')).toBeDisabled();
  await expect(tile.locator('input')).not.toBeChecked();
  await expect(tile).toContainText("Can't be saved as PT3. Why?");
  // "Why?" is a link to the reasons in the ready check: the focus moves to the first.
  await tile.getByRole('link', { name: 'Why?' }).click();
  const first = dialog.locator('.ready-line.ready-reason').first();
  await expect(first).toBeFocused();
  await expect(first).toHaveText("The faster player rate can't be played by PT3 players.");
  await expect(tile.locator('input')).not.toBeChecked();
  // On PC too it stays off for this song, and the Project file stays ticked.
  await dialog.getByRole('radio', { name: /^PC/ }).click();
  await expect(tile.locator('input')).not.toBeChecked();
  await expect(tile.locator('input')).toBeDisabled();
  await expect(dialog.locator('.tile.file', { hasText: 'Project file' }).locator('input')).toBeChecked();
});

test('Hear the file plays the song from the start; Stop stops it', PLATFORM, async ({ page }) => {
  await open(page);
  // The cursor in the second block of three, part way down.
  await page.evaluate(() => {
    window.App.ui.app.store.edit((s) => { s.positions = [0, 0, 0]; return true; });
    window.App.ui.app.store.set({ position: 1, row: 12 });
  });
  await openShare(page);
  await stage(page).getByRole('button', { name: 'Hear the file' }).click();
  await page.waitForFunction(() => window.App.ui.app.store.state.playing === true && window.App.ui.app.store.state.playPosition !== null);
  const at = await page.evaluate(() => ({ position: window.App.ui.app.store.state.playPosition, row: window.App.ui.app.store.state.playRow }));
  expect(at.position).toBe(0);
  expect(at.row).toBeLessThan(12);
  await page.getByRole('toolbar', { name: 'Transport' }).getByRole('button', { name: 'Stop' }).click();
  await page.waitForFunction(() => window.App.ui.app.store.state.playing === false);
});

test('the stage follows the song: a new name and more notes change the title and the size', PLATFORM, async ({ page }) => {
  await open(page);
  await openShare(page);
  const before = (await tapInPage(page)).length;
  await page.evaluate(() => window.App.ui.app.store.edit((s) => {
    s.title = 'Night Drive';
    for (let r = 0; r < 64; r += 2) s.patterns[0].channels['1C'][r] = { note: 40 + (r % 12), sample: 0 };
    return true;
  }));
  const s = page.getByRole('region', { name: 'Share “Night Drive”' });
  await expect(s).toBeVisible();
  const after = (await tapInPage(page)).length;
  expect(after).not.toBe(before);
  await expect(s.locator('.share-bytes')).toHaveText(after.toLocaleString('en-GB') + ' bytes');
  await expect(s.getByRole('button', { name: 'Save Night Drive.tap' })).toBeVisible();
});

test('Pro view never shows the Share stage', async ({ page }) => {
  await open(page);
  await openShare(page);
  await page.getByRole('radiogroup', { name: 'Interface level' }).getByRole('radio', { name: 'Pro' }).click();
  await expect(page.locator('.share')).toBeHidden();
  await expect(page.getByRole('grid', { name: /pattern/i })).toBeVisible();
});

// At 1366 x 768 and lower the stage scrolls, but "Your music is yours" is
// pinned to the bottom of the stage, above the status bar, so it is always
// on screen (simple-build-plan.md section 6). At 1440 x 900 nothing scrolls
// and the line sits under More formats, as on the board.
for (const size of [{ width: 1366, height: 768 }, { width: 1280, height: 720 }, { width: 1024, height: 640 }]) {
  test(`at ${size.width} x ${size.height}, "Your music is yours" stays on screen above the status bar while the stage scrolls`, async ({ page }) => {
    await page.setViewportSize(size);
    await open(page);
    await openShare(page);
    const editor = page.locator('#app .editor');
    const where = () => page.evaluate(() => {
      const e = document.querySelector('#app .editor');
      const y = document.querySelector('#app .share-yours').getBoundingClientRect();
      const box = e.getBoundingClientRect();
      // Simple view's tablet layout (1024 wide) hides the status bar: the line then stops at the foot of the window.
      const barEl = document.querySelector('#app footer.status');
      const bar = getComputedStyle(barEl).display === 'none' ? { top: innerHeight } : barEl.getBoundingClientRect();
      return { scrolls: e.scrollHeight > e.clientHeight + 1, top: y.top, bottom: y.bottom, editorTop: box.top, editorBottom: box.bottom, barTop: bar.top };
    });
    // The stage really does scroll at this size, or the test proves nothing.
    expect((await where()).scrolls).toBe(true);
    for (const to of ['top', 'middle', 'bottom']) {
      await editor.evaluate((e, pos) => { e.scrollTop = pos === 'top' ? 0 : pos === 'middle' ? (e.scrollHeight - e.clientHeight) / 2 : e.scrollHeight; }, to);
      const w = await where();
      expect(w.top, to).toBeGreaterThanOrEqual(w.editorTop);
      expect(w.bottom, to).toBeLessThanOrEqual(w.editorBottom + 0.5);
      expect(w.bottom, to).toBeLessThanOrEqual(w.barTop + 0.5);
      await expect(stage(page).getByText('Your music is yours'), to).toBeInViewport();
    }
    // Scrolled to the top, the title is on screen and More formats scrolls with the rest.
    await editor.evaluate((e) => { e.scrollTop = 0; });
    await expect(stage(page).getByRole('heading', { level: 1 })).toBeInViewport();
  });
}

test('at 1440 x 900, nothing scrolls and "Your music is yours" sits under More formats', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await openShare(page);
  const r = await page.evaluate(() => {
    const e = document.querySelector('#app .editor');
    const more = document.querySelector('#app .share-more').getBoundingClientRect();
    const yours = document.querySelector('#app .share-yours').getBoundingClientRect();
    return { scrolls: e.scrollHeight > e.clientHeight + 1, gap: yours.top - more.bottom, sh: e.scrollHeight, ch: e.clientHeight };
  });
  expect(r.scrolls, JSON.stringify(r)).toBe(false);
  expect(r.gap).toBeGreaterThanOrEqual(0);
  expect(r.gap).toBeLessThanOrEqual(20);
});

test('One file per part: a WAV for each part the song has, as downloads where there is no folder dialog', PLATFORM, async ({ page }) => {
  await open(page, 'none');
  await page.evaluate(() => window.App.ui.app.store.edit((song) => {
    window.App.core.positionCells(song.patterns[0]).forEach((ch) => ch.fill(null));
    song.patterns[0].parts = { tune: [{ row: 0, length: 4, note: 72 }], bass: [{ row: 0, length: 8, note: 40 }] };
    return true;
  }));
  await openShare(page);
  const audio = stage(page).getByRole('group', { name: 'Share', exact: true });
  await audio.getByRole('radio', { name: 'One file per part' }).click();
  await expect(audio.getByRole('radio', { name: 'One file per part' })).toHaveAttribute('aria-checked', 'true');
  await expect(audio.getByRole('radio', { name: 'WAV · best quality' })).toHaveAttribute('aria-checked', 'false');
  const downloads = [];
  page.on('download', (d) => downloads.push(d.suggestedFilename()));
  await audio.getByRole('button', { name: 'Save a file for each part' }).click();
  await expect.poll(() => downloads.length).toBe(2);
  expect(downloads).toEqual(['Neon Harbour-tune.wav', 'Neon Harbour-bass.wav']);
  // Back to one WAV.
  await audio.getByRole('radio', { name: 'WAV · best quality' }).click();
  await expect(audio.getByRole('button', { name: 'Save Neon Harbour.wav' })).toBeEnabled();
});

// EXP-014: the WAV's times through the loop and the fade tick, kept in the browser.
test('the sound file card has Times through the loop (starting at 1) and Fade out at the end (off); both are remembered and the WAV follows them', PLATFORM, async ({ page }) => {
  await open(page);
  await openShare(page);
  const s = stage(page);
  const times = s.getByLabel('Times through the loop');
  const fade = s.getByLabel('Fade out at the end');
  await expect(times).toHaveValue('1');
  await expect(fade).not.toBeChecked();
  await times.fill('3');
  await times.press('Tab');
  await fade.check();
  expect(await page.evaluate(() => window.App.ui.shareModel.choiceFor('wav', window.App.ui.app.store.state.song).wav)).toEqual({ bits: 16, times: 3, fade: true });
  // A number outside 1 to 99 is put right.
  await times.fill('40');
  await times.press('Tab');
  await expect(times).toHaveValue('40');
  await times.fill('150');
  await times.press('Tab');
  await expect(times).toHaveValue('99');
  await times.fill('3');
  await times.press('Tab');
  await expect.poll(() => page.evaluate(() => window.App.platform.ready().then((a) => a.getSetting('wavLoop')))).toEqual({ times: 3, fade: true });
  // The next visit starts where this one left off.
  await page.reload();
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.ui.app.store.set({ start: false }));
  await tabs(page).filter({ hasText: 'Share' }).click();
  await page.waitForFunction(() => window.App.loaded('share'));
  const again = page.locator('section.share');
  await expect(again.getByLabel('Times through the loop')).toHaveValue('3');
  await expect(again.getByLabel('Fade out at the end')).toBeChecked();
});
