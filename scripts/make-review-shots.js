// SPDX-License-Identifier: GPL-3.0-or-later
// Takes pictures of the app's screens for comparing with the approved
// boards. Run with
//   node scripts/make-review-shots.js
// Needs the browser test tool (npm install). Opens index.html straight from
// the folder, as the app is meant to be run.
//
// Written to docs/design/review/, named after the board each one answers:
//   desktop-02-write-pro.png            1440 x 900
//   desktop-12-laptop-1366.png          1366 x 768
//   desktop-02-write-pro-playing.png    1440 x 900, while the song plays: the
//                                       mixer dock's meters and scopes live
//   desktop-02-write-pro-muted.png      1440 x 900, playing, with B muted and
//                                       Noise on solo
//   desktop-12-laptop-1366-playing.png  1366 x 768, playing, the dock folded as
//                                       on the board: a small meter per channel
//   desktop-12-laptop-1366-playing-mixer.png  the same with the dock opened
//   desktop-02-write-pro-edited.png     1440 x 900, after rows were chosen and
//                                       moved up a note: Undo is lit
//   desktop-02-write-pro-effect.png     1440 x 900 and 1366 x 768: the cursor on
//   desktop-12-laptop-1366-effect.png   a cell with two effects, one too large
//                                       for the grid; the inspector shows both
//
// Keeping songs (docs/design/saving.md), all 1440 x 900:
//   desktop-02-file-menu.png            the File menu open
//   desktop-02-save-panel-saved.png     the save panel in each of its four
//   desktop-02-save-panel-kept.png      states. "Saving" lasts a moment, so
//   desktop-02-save-panel-saving.png    for its picture the state is set by
//   desktop-02-save-panel-not-kept.png  hand; the others are reached for real
//   desktop-02-save-panel-simple.png    the save panel in Simple view
//   desktop-24-restore-pro.png          "Restore your work" over the Pro frame,
//                                       with older copies and a second song
//
// Import and export (docs/design/import-export.md):
//   desktop-32-settings-files.png       1440 x 900 and 1366 x 768 (the word
//   desktop-32-settings-files-1366.png  settings): Settings with Files open
//   desktop-09-export.png               1440 x 900 and 1366 x 768: the Export
//   desktop-09-export-1366.png          dialog with PT3 and WAV ticked
//   desktop-02-import-done.png          1440 x 900: a test song imported; the
//                                       status bar says so
//   desktop-02-import-report.png        1440 x 900: what an import changed, for
//                                       a test song with its loop position and
//                                       speed bytes made wrong (none of the six
//                                       has anything to report as it is)
//
// The .tap export (M5), with node scripts/make-review-shots.js tap, written
// to capture-out/ instead, for review before they join the others:
//   desktop-09-export-tap.png           1440 x 900 and 1366 x 768: the Export
//   desktop-09-export-tap-1366.png      dialog with .tap ticked, for a test
//                                       song imported from PT3 (the compact
//                                       player is kept)
//   desktop-09-export-tap-stream.png    1440 x 900: the same for the song made
//                                       here, short enough that the stream
//                                       player is kept
//
// The .asm export (M5.6), with node scripts/make-review-shots.js asm, also
// to capture-out/:
//   desktop-09-export-asm.png           1440 x 900 and 1366 x 768: the Export
//   desktop-09-export-asm-1366.png      dialog with only .asm ticked and its
//                                       details row, for a test song imported
//                                       from PT3
//   desktop-26-simple-share.png         1440 x 900 and 1366 x 768: the Share
//   desktop-26-simple-share-1366.png    stage of Simple view (argument "share")
//
// The Song stage of Simple view (slice 6), with the argument "song":
//   desktop-21-simple-song.png          1440 x 900 and 1366 x 768: six blocks
//   desktop-21-simple-song-1366.png     (Intro, Verse 1, Chorus, Verse 2,
//                                       Chorus, Outro), Verse 1 chosen, the
//                                       four parts under them
//   desktop-21-simple-song-menu.png     1440 x 900: Verse 2's menu open
//
// The Write stage of Simple view (slices 3 and 4), with the argument "write":
//   desktop-19-simple-write.png         1440 x 900 and 1366 x 768: the piano
//   desktop-19-simple-write-1366.png    roll with the four parts, a Tune note
//                                       selected, the drum grid under it
//                                       holding the beat Rock 2
//   desktop-19-simple-drums.png         1440 x 900 and 1366 x 768: the Drums
//   desktop-19-simple-drums-1366.png    being edited, a crash added and the
//                                       Tom run's toms shown with Show more
//   desktop-19-simple-beats.png         1440 x 900 and 1366 x 768: the Beats
//   desktop-19-simple-beats-1366.png    menu open, Rock 2 heard once
//   desktop-19-simple-kit.png           1440 x 900: Change kit open
//   desktop-27-simple-room-map.png      1440 x 900 and 1366 x 768: the room
//   desktop-27-simple-room-map-1366.png map for the Chords, a chord selected
//                                       and How it fits
//   desktop-27-simple-room-map-none.png 1440 x 900: hatched places (fast steps,
//                                       a drum on every one) and the "No room"
//                                       card with its suggestion
//   desktop-19-simple-key.png           1440 x 900: the Key chooser open
//   desktop-19-simple-fill.png          1440 x 900 and 1366 x 768: the chord
//   desktop-19-simple-fill-1366.png     row Am and F, after Fill for me wrote
//                                       the Bass and the Chords
//   desktop-19-simple-chord-sets.png    1440 x 900 and 1366 x 768: the chord
//   desktop-19-simple-chord-sets-1366.png card's Show more open, the chord
//                                       sets and Fill for me's choices,
//                                       Synthwave heard once
//   desktop-19-simple-chord-update.png  1440 x 900: the second bar's chord
//                                       changed after Fill for me, and the
//                                       offer to update its notes
// Every Write picture has the chord row (slice 4b) with its second bar chosen.
//
// The Pro grid's event marker column (M5.8), with the argument "events":
//   desktop-29-pro-grid-events.png      1440 x 900 and 1366 x 768: Pro Write
//   desktop-30-pro-grid-events-1366.png with markers on rows 00 (01), 10 (02)
//                                       and 18 (0A), as the boards have them,
//                                       and the cursor on row 10's marker
//
// Simple view on a tablet (slice 10), with the argument "tablet":
//   tablet-06-simple-write.png ... one picture per board of the tablet
//   sets, sideways at 1180 x 820 and (portrait names) upright at 820 x 1180,
//   on a touch screen; tablet-start and tablet-lesson have no board.
//
// Simple view on a phone (slice 10 part 2), with the argument "phone":
//   phone-08-simple-write.png ... one picture per board of the phone sets,
//   upright at 390 x 844 and sideways (the landscape names) at 844 x 390, on
//   a touch screen; phone-start and phone-start-landscape have no board.
//
// Simple is the default view for a new user (slice 3); every Pro picture
// starts as a user who has chosen Pro.
//
// The song in the pictures is made here, a few bars written for the
// purpose, so that the grid has something in it. It is not part of the app.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('@playwright/test');
const { ROOT } = require('./app-loader.js');
const { KEY: VIEW_KEY } = require('../tests/helpers/start-in-pro.js');

// The View chosen kept as Pro before the page runs, where the app keeps it.
// With storage refused that cannot be kept, so Pro is chosen once open.
async function choosePro(page) {
  await page.addInitScript((key) => {
    try { window.localStorage.setItem(key, JSON.stringify({ value: { version: 1, view: 'pro' } })); } catch { /* storage refused */ }
  }, VIEW_KEY);
}
async function inPro(page) {
  if (await page.evaluate(() => window.App.ui.app.store.state.view) !== 'pro') {
    await page.evaluate(() => window.App.ui.app.store.set({ view: 'pro' }));
  }
}

const OUT = path.join(ROOT, 'docs', 'design', 'review');
const SHOTS = [
  { file: 'desktop-02-write-pro.png', width: 1440, height: 900, playing: 'desktop-02-write-pro-playing.png', muted: 'desktop-02-write-pro-muted.png', edited: 'desktop-02-write-pro-edited.png', effect: 'desktop-02-write-pro-effect.png' },
  { file: 'desktop-12-laptop-1366.png', width: 1366, height: 768, playing: 'desktop-12-laptop-1366-playing.png', opened: 'desktop-12-laptop-1366-playing-mixer.png', effect: 'desktop-12-laptop-1366-effect.png' },
];

// Runs in the page: builds the song and puts the cursor on a filled row.
function showSong() {
  const App = window.App;
  const frame = (tone, noise, env, volume) => ({ tone, noise, env, volume, pitch: 0, noiseOffset: 0, volumeSlide: 0 });
  const song = App.core.createSong({ title: 'Review song', rows: 32 });
  song.samples = [
    { name: 'Lead square', loop: 0, frames: [frame(true, false, false, 15)] },
    { name: 'Buzz bass', loop: 0, frames: [frame(true, false, true, 15)] },
    { name: 'Kick', loop: 1, frames: [frame(true, true, false, 15), frame(false, false, false, 0)] },
    { name: 'Hi-hat', loop: 1, frames: [frame(false, true, false, 12), frame(false, false, false, 0)] },
  ];
  song.ornaments.push({ name: 'Major', loop: 0, steps: [0, 4, 7] });
  const rows = (cells) => { const list = new Array(32).fill(null); Object.keys(cells).forEach((r) => { list[r] = cells[r]; }); return list; };
  const lead = {}, bass = {}, drums = {};
  [[0, 69], [4, 72], [8, 76], [12, 74], [16, 72], [20, 71], [24, 69], [28, 64]].forEach(([r, note], i) => {
    lead[r] = { note, sample: 0, volume: 13 };
    if (i === 0) lead[r].effects = [{ type: 'slide', delay: 1, step: -2 }];
    // Something for every column of the Pro grid: an ornament on the
    // long notes, and one each of the other kinds of effect.
    if (i % 2 === 0) lead[r].ornament = 1;
    if (i === 2) lead[r].effects = [{ type: 'ornamentPosition', step: 2 }];
    if (i === 4) lead[r].effects = [{ type: 'speed', frames: 6 }];
    if (i === 6) lead[r].effects = [{ type: 'onOff', on: 3, off: 2 }];
  });
  [[0, 45], [2, 45], [6, 41], [8, 48], [10, 48], [14, 43], [16, 45], [18, 45], [22, 41], [24, 48], [26, 48], [30, 43]].forEach(([r, note], i) => {
    bass[r] = { note, sample: 1, volume: 15 };
    if (i % 4 === 0) bass[r].envelope = { shape: 12, period: 200 };
    if (i % 4 === 2) bass[r].effects = [{ type: 'portamento', delay: 1, step: 4 }];
    if (i === 5) bass[r].envelope = 'off';
    if (i === 8) bass[r].effects = [{ type: 'envelopeSlide', delay: 2, step: 16 }];
  });
  for (let r = 0; r < 32; r += 2) drums[r] = r % 8 === 0 ? { note: 36, sample: 2, volume: 15, noise: 8 } : { note: 81, sample: 3, volume: 8, noise: 2 };
  drums[31] = { note: 'off' };
  const pattern = () => ({ rows: 32, channels: [rows(lead), rows(bass), rows(drums)] });
  song.patterns = [pattern(), pattern(), pattern()];
  song.positions = [0, 1, 0, 2];
  const check = App.core.validateSong(song);
  if (!check.ok) throw new Error(check.errors[0]);
  App.ui.app.store.setSong(song);
  App.ui.app.store.set({ position: 1, row: 12, channel: 2, instrument: 0 });
}

// The save dialog, standing in for the browser's own, so the pictures can
// be taken without a person.
function fakeSaveDialog() {
  window.showSaveFilePicker = async (opts) => ({
    name: opts.suggestedName,
    async createWritable() { return { async write() {}, async close() {} }; },
  });
}

// browser: a browser, or a browser context (whose pages are tabs of one
// browser window, sharing its storage and locks).
async function openApp(browser, options) {
  const page = await browser.newPage(browser.newContext ? { viewport: { width: 1440, height: 900 } } : undefined);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  if (options && options.refuseStorage) {
    await page.addInitScript(() => {
      const refuse = () => { const e = new Error('refused'); e.name = 'SecurityError'; throw e; };
      Object.defineProperty(window, 'indexedDB', { configurable: true, get: refuse });
      Object.defineProperty(window, 'localStorage', { configurable: true, get: refuse });
    });
  }
  if (options && options.clock) await page.clock.install({ time: options.clock });
  await choosePro(page);
  await page.goto(pathToFileURL(path.join(ROOT, 'index.html')).href);
  await page.evaluate(() => window.App.ui.app.ready);
  await inPro(page);
  page.errors = errors;
  return page;
}

async function picture(page, file) {
  await page.evaluate(() => document.fonts.ready);
  // The indicator reads "Saving..." for the moment after a change; the pictures show it settled.
  await page.waitForFunction(() => { const k = document.querySelector('.keeping'); return !k || !/Saving/.test(k.textContent); }, null, { timeout: 8000 }).catch(() => {});
  await page.screenshot({ path: path.join(OUT, file) });
  if (page.errors.length) throw new Error(file + ': ' + page.errors[0]);
  console.log(file + ': 1440 x 900');
}

async function savePanel(page, file) {
  await page.locator('.keeping').click();
  await page.waitForSelector('.save-panel');
  await picture(page, file);
  await page.keyboard.press('Escape');
}

async function keepingShots(browser) {
  // The File menu, and the save panel when the song is kept, saving and saved.
  let page = await openApp(browser);
  await page.evaluate(showSong);
  await page.evaluate(() => window.App.ui.app.store.edit((s) => { s.title = 'Review song'; return true; }));
  await page.evaluate(() => window.App.ui.app.keeper.flush());
  await page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name: 'File', exact: true }).click();
  await page.waitForSelector('.menu-list');
  await picture(page, 'desktop-02-file-menu.png');
  await page.keyboard.press('Escape');
  await savePanel(page, 'desktop-02-save-panel-kept.png');
  await page.evaluate(() => window.App.ui.app.store.set({ keeping: 'saving' }));
  await savePanel(page, 'desktop-02-save-panel-saving.png');
  await page.evaluate(fakeSaveDialog);
  await page.evaluate(() => window.App.ui.app.files.save());
  await savePanel(page, 'desktop-02-save-panel-saved.png');
  await page.getByRole('radio', { name: 'Simple' }).click();
  await savePanel(page, 'desktop-02-save-panel-simple.png');
  await page.close();

  // Not kept: the browser refuses its storage. The status bar says so
  // with Save a file; the panel has Keep a backup file..., switched on.
  page = await openApp(browser, { refuseStorage: true });
  await page.evaluate(showSong);
  await page.evaluate(() => window.App.ui.app.store.edit((s) => { s.title = 'Review song'; return true; }));
  await savePanel(page, 'desktop-02-save-panel-not-kept.png');
  // The question before another song takes its place.
  await page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('menuitem', { name: 'New song' }).click();
  await page.waitForSelector('.dialog.question');
  await picture(page, 'desktop-02-leave-unkept.png');
  await page.getByRole('button', { name: 'Cancel' }).click();
  // Keep a backup file... chosen: the song is kept in it, and shows Autosaved.
  await page.evaluate(fakeSaveDialog);
  await page.locator('.keeping').click();
  await page.getByRole('button', { name: 'Keep a backup file…' }).click();
  await page.waitForFunction(() => window.App.ui.app.store.state.keeping === 'kept');
  await savePanel(page, 'desktop-02-backup-kept.png');
  await page.close();

  // One tab per song: a second tab asks to open the song open in the first.
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const first = await openApp(context);
  await first.evaluate(showSong);
  await first.evaluate(() => window.App.ui.app.store.edit((s) => { s.title = 'Neon Harbour'; return true; }));
  await first.evaluate(() => window.App.ui.app.keeper.flush());
  page = await openApp(context);
  await page.evaluate(showSong);
  await page.evaluate(() => window.App.ui.app.store.edit((s) => { s.title = 'Lava Caves theme'; return true; }));
  await page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Open recent' }).click();
  await page.getByRole('menuitem', { name: /Neon Harbour/ }).click();
  await page.waitForSelector('.status-save:not([hidden])');
  await page.waitForFunction(() => window.App.ui.app.store.state.keeping === 'kept');
  await picture(page, 'desktop-02-open-elsewhere.png');
  await context.close();

  // "Restore your work": a song with an older copy 12 minutes before its
  // newest, and a second song left yesterday evening. The page's clock is
  // moved on by hand so the copies are spaced as in a real session.
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  yesterday.setHours(21, 40, 0, 0);
  page = await openApp(browser, { clock: yesterday });
  // The second song, as an earlier visit that closed with it open left it.
  await page.evaluate(() => {
    const App = window.App;
    const text = App.core.writeProject(App.core.createSong({ title: 'Lava Caves theme' })).text;
    return App.platform.ready().then((adapter) => adapter.autosave('earliervisit', 'Lava Caves theme', text));
  });
  await page.clock.fastForward(new Date().getTime() - yesterday.getTime() - 16 * 60 * 1000);
  await page.evaluate(showSong);
  await page.evaluate(() => window.App.ui.app.store.edit((s) => { s.title = 'Neon Harbour'; return true; }));
  await page.evaluate(() => window.App.ui.app.keeper.flush());
  await page.clock.fastForward(12 * 60 * 1000);
  await page.evaluate(() => window.App.ui.app.store.edit((s) => { s.speed = 5; return true; }));
  await page.evaluate(() => window.App.ui.app.keeper.flush());
  await page.clock.fastForward(4 * 60 * 1000);
  await page.reload();
  await page.evaluate(() => window.App.ui.app.ready);
  await page.waitForSelector('.dialog.restore');
  await picture(page, 'desktop-24-restore-pro.png');
  await page.close();
}

async function importExportShots(browser) {
  for (const [file, width, height] of [['desktop-09-export.png', 1440, 900], ['desktop-09-export-1366.png', 1366, 768]]) {
    const page = await browser.newPage({ viewport: { width, height } });
    await choosePro(page);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(pathToFileURL(path.join(ROOT, 'index.html')).href);
    await page.evaluate(() => window.App.ui.app.ready);
    await page.evaluate(showSong);
    await page.evaluate(() => window.App.ui.app.store.edit((s) => { s.title = 'Neon Harbour'; return true; }));
    await page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name: 'File', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Export…' }).click();
    await page.waitForSelector('.dialog.export .ready-line');
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(OUT, file) });
    if (errors.length) throw new Error(file + ': ' + errors[0]);
    console.log(file + ': ' + width + ' x ' + height);
    await page.close();
  }
  const song = fs.readFileSync(path.join(ROOT, 'tests', 'golden', 'pt3', 'under_the_sun.pt3'));
  const broken = Buffer.from(song);
  broken[0x66] = 0xfe;   // the loop position, past the end
  broken[0x64] = 0;      // the speed
  for (const [file, bytes] of [['desktop-02-import-done.png', song], ['desktop-02-import-report.png', broken]]) {
    const page = await openApp(browser);
    await page.evaluate(() => { window.showOpenFilePicker = undefined; });
    const waiting = page.waitForEvent('filechooser');
    await page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name: 'File', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Import…' }).click();
    await (await waiting).setFiles({ name: 'under_the_sun.pt3', mimeType: 'application/octet-stream', buffer: bytes });
    await page.waitForFunction(() => window.App.ui.app.store.state.song.title === 'Under the Sun');
    if (file === 'desktop-02-import-report.png') await page.waitForSelector('.dialog.report');
    else await page.waitForSelector('.status-hint:has-text("Imported")');
    await picture(page, file);
    await page.close();
  }
}

// The Export dialog with .tap ticked (and nothing else), for an imported
// PT3 song or the song made here.
async function tapShots(browser, asm) {
  const out = path.join(ROOT, 'capture-out');
  fs.mkdirSync(out, { recursive: true });
  const song = fs.readFileSync(path.join(ROOT, 'tests', 'golden', 'pt3', 'moonlight.pt3'));
  const shots = asm ? [['desktop-09-export-asm.png', 1440, 900, true], ['desktop-09-export-asm-1366.png', 1366, 768, true]]
    : [['desktop-09-export-tap.png', 1440, 900, true], ['desktop-09-export-tap-1366.png', 1366, 768, true], ['desktop-09-export-tap-stream.png', 1440, 900, false]];
  for (const [file, width, height, imported] of shots) {
    const page = await browser.newPage({ viewport: { width, height } });
    await choosePro(page);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(pathToFileURL(path.join(ROOT, 'index.html')).href);
    await page.evaluate(() => window.App.ui.app.ready);
    if (imported) {
      await page.evaluate(() => { window.showOpenFilePicker = undefined; });
      const waiting = page.waitForEvent('filechooser');
      await page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name: 'File', exact: true }).click();
      await page.getByRole('menuitem', { name: 'Import…' }).click();
      await (await waiting).setFiles({ name: 'moonlight.pt3', mimeType: 'application/octet-stream', buffer: song });
      await page.waitForFunction(() => window.App.ui.app.store.state.song.title === 'MOONLIGHT');
    } else {
      await page.evaluate(showSong);
      await page.evaluate(() => window.App.ui.app.store.edit((s) => { s.title = 'Neon Harbour'; return true; }));
    }
    await page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name: 'File', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Export…' }).click();
    await page.waitForSelector('.dialog.export .ready-line');
    const d = page.locator('.dialog.export');
    // Only .tap ticked: WAV off (.tap and WAV are ticked at first); or
    // only .asm, with its details row.
    for (const name of asm ? ['.tap', 'WAV', '.asm'] : ['WAV']) await d.locator('.tile.file', { hasText: name }).click();
    await page.waitForSelector('.dialog.export .ready-line[data-help="export.fits"]');
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(out, file) });
    if (errors.length) throw new Error(file + ': ' + errors[0]);
    console.log(path.join('capture-out', file) + ': ' + width + ' x ' + height);
    await page.close();
  }
}

// The Share stage of Simple view (board desktop-26), at 1440 x 900 and
// 1366 x 768, the song named and in A minor as the board has it.
async function shareShots(browser) {
  for (const [file, width, height] of [['desktop-26-simple-share.png', 1440, 900], ['desktop-26-simple-share-1366.png', 1366, 768]]) {
    const page = await browser.newPage({ viewport: { width, height } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(pathToFileURL(path.join(ROOT, 'index.html')).href);
    await page.evaluate(() => window.App.ui.app.ready);
    await page.evaluate(showSong);
    await page.evaluate(() => window.App.ui.app.store.edit((s) => {
      s.title = 'Neon Harbour';
      s.key = { fifths: 0, mode: 'minor' };
      s.patterns[1].name = 'Verse 1';
      return true;
    }));
    await page.getByRole('radiogroup', { name: 'Interface level' }).getByRole('radio', { name: 'Simple' }).click();
    await page.getByRole('navigation', { name: 'Workspace' }).getByRole('button', { name: 'Share' }).click();
    await page.waitForSelector('.share .share-bytes:not(:empty)');
    // The song kept, as the board shows it, not caught while saving.
    await page.waitForFunction(() => !/…|\.\.\./.test(document.querySelector('.keeping').textContent));
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(OUT, file) });
    if (errors.length) throw new Error(file + ': ' + errors[0]);
    console.log(file + ': ' + width + ' x ' + height);
    await page.close();
  }
}

// The Write stage of Simple view (slice 3, boards desktop-19 and desktop-27):
// a two-bar Verse 1 in A minor at 125 bpm with the four parts, written here
// for the purpose.
function writeSong(kind) {
  const App = window.App;
  const fast = kind === 'none';
  // Before Fill for me: the Tune and the Drums only, with the chord track.
  const toFill = ['fill', 'sets', 'update'].includes(kind);
  const song = App.core.createSong({ title: 'Neon Harbour', rows: fast ? 16 : 32 });
  song.key = { fifths: 0, mode: 'minor' };
  song.patterns[0].name = 'Verse 1';
  if (fast) {
    song.speed = 2;
    const drums = [];
    for (let row = 0; row < 16; row++) if (row < 10 || row > 11) drums.push({ row, drum: 'kick' });
    song.patterns[0].parts = { tune: [{ row: 0, length: 16, note: 76 }], bass: [{ row: 0, length: 16, note: 45 }], drums };
  } else {
    const n = (row, length, note) => ({ row, length, note });
    song.patterns[0].parts = {
      tune: [n(0, 4, 69), n(4, 4, 72), n(8, 4, 76), n(12, 4, 74), n(16, 4, 72), n(20, 4, 71), n(24, 4, 69), n(28, 4, 67)],
      chords: [n(0, 8, 57), n(0, 8, 60), n(0, 8, 64), n(8, 8, 53), n(8, 8, 57), n(8, 8, 60), n(16, 8, 55), n(16, 8, 59), n(16, 8, 62), n(24, 8, 52), n(24, 8, 56), n(24, 8, 59)],
      bass: [n(0, 6, 45), n(8, 6, 41), n(16, 6, 43), n(24, 6, 40)],
    };
    // The board's beat: Rock 2 from the Beats menu's data, loaded first.
    const beats = App.presets.beats;
    const rock2 = beats.groups[0].beats.find((b) => b.id === 'rock-2');
    song.patterns[0].parts.drums = App.ui.drumModel.beatHits(rock2, 32);
    // The chord track (slice 4b): Am, then G, the bar the board has chosen.
    song.patterns[0].chords = [{ bar: 0, root: 9, quality: 'minor' }, { bar: 1, root: 7, quality: 'major' }];
    if (toFill) {
      delete song.patterns[0].parts.chords;
      delete song.patterns[0].parts.bass;
      song.patterns[0].chords[1] = { bar: 1, root: 5, quality: 'major' };
    }
  }
  App.ui.app.store.setSong(song);
  App.ui.app.store.set({ chordBar: 1 });
}

async function writeShots(browser) {
  const shots = [
    ['desktop-19-simple-write.png', 1440, 900, 'tune'], ['desktop-19-simple-write-1366.png', 1366, 768, 'tune'],
    ['desktop-27-simple-room-map.png', 1440, 900, 'chords'], ['desktop-27-simple-room-map-1366.png', 1366, 768, 'chords'],
    ['desktop-27-simple-room-map-none.png', 1440, 900, 'none'], ['desktop-19-simple-key.png', 1440, 900, 'key'],
    ['desktop-19-simple-drums.png', 1440, 900, 'drums'], ['desktop-19-simple-drums-1366.png', 1366, 768, 'drums'],
    ['desktop-19-simple-beats.png', 1440, 900, 'beats'], ['desktop-19-simple-beats-1366.png', 1366, 768, 'beats'],
    ['desktop-19-simple-kit.png', 1440, 900, 'kit'],
    ['desktop-19-simple-fill.png', 1440, 900, 'fill'], ['desktop-19-simple-fill-1366.png', 1366, 768, 'fill'],
    ['desktop-19-simple-chord-sets.png', 1440, 900, 'sets'], ['desktop-19-simple-chord-sets-1366.png', 1366, 768, 'sets'],
    ['desktop-19-simple-chord-update.png', 1440, 900, 'update'],
  ];
  for (const [file, width, height, kind] of shots) {
    const page = await browser.newPage({ viewport: { width, height } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(pathToFileURL(path.join(ROOT, 'index.html')).href);
    await page.evaluate(() => window.App.ui.app.ready);
    await page.evaluate(() => window.App.load('beats'));
    await page.evaluate(writeSong, kind);
    if (['fill', 'sets', 'update'].includes(kind)) {
      await page.locator('.fill-button').click();
      await page.waitForSelector('.roll-note[data-part="bass"]');
    }
    if (kind === 'sets') {
      await page.locator('.chord-card .show-more').click();
      await page.locator('.chord-set', { hasText: 'Synthwave' }).click();
    }
    if (kind === 'update') {
      const g = page.locator('.chord-pad', { has: page.locator('.chord-name', { hasText: /^G$/ }) });
      await g.click();
      await g.click();
      await page.waitForSelector('.chord-offer:not([hidden])');
    }
    if (kind === 'tune' || kind === 'key') await page.evaluate(() => window.App.ui.app.store.set({ part: 'tune', note: { part: 'tune', index: 3 } }));
    if (kind === 'chords') await page.evaluate(() => window.App.ui.app.store.set({ part: 'chords', note: { part: 'chords', index: 1 } }));
    if (kind === 'none') {
      await page.evaluate(() => window.App.ui.app.store.set({ part: 'chords', noteLength: 1 }));
      const grid = page.getByRole('group', { name: 'Piano roll' });
      const key = page.locator('.roll-key[data-note="60"]');
      await key.scrollIntoViewIfNeeded();
      const b = await grid.boundingBox();
      const k = await key.boundingBox();
      await page.mouse.click(b.x + 8.5 * (b.width / 16), k.y + k.height / 2);
      await page.getByRole('dialog', { name: /No room for Chords/ }).waitFor();
    }
    if (kind === 'drums') {
      await page.locator('.drum-box[data-drum="crash"][data-step="0"]').click();
      await page.evaluate(() => window.App.ui.app.store.edit((s) => {
        s.patterns[0].parts.drums.push({ row: 26, drum: 'highTom' }, { row: 28, drum: 'highTom' }, { row: 30, drum: 'lowTom', level: 3 }, { row: 31, drum: 'lowTom', level: 3 });
        return true;
      }));
      await page.locator('.drum-grid .show-more').click();
    }
    if (kind === 'beats') {
      await page.locator('.drum-beats').click();
      await page.locator('.beat-choice[data-beat="rock-2"]').click();
    }
    if (kind === 'kit') await page.locator('.drum-kit').click();
    if (kind === 'key') {
      await page.evaluate(() => window.App.ui.app.store.edit((s) => { s.scaleLock = true; return true; }));
      await page.locator('.simple-key').click();
      await page.waitForSelector('.key-chooser');
    }
    await page.waitForFunction(() => !/…|\.\.\./.test(document.querySelector('.keeping').textContent));
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(OUT, file) });
    if (errors.length) throw new Error(file + ': ' + errors[0]);
    console.log(file + ': ' + width + ' x ' + height);
    await page.close();
  }
}

// The Sounds stage of Simple view (slice 5, board desktop-20): the Write
// stage's song, with the Violin chosen for the Tune as the board shows it,
// the Orchestra open and a mouse over the Violin; then the Chip classics for
// the Bass, the drum kits, Shape it with Show more open, and Find a sound.
async function soundsShots(browser) {
  const shots = [
    ['desktop-20-simple-sounds.png', 1440, 900, 'violin'], ['desktop-20-simple-sounds-1366.png', 1366, 768, 'violin'],
    ['desktop-20-simple-sounds-chip.png', 1440, 900, 'chip'], ['desktop-20-simple-sounds-chip-1366.png', 1366, 768, 'chip'],
    ['desktop-20-simple-sounds-kits.png', 1440, 900, 'kits'],
    ['desktop-20-simple-sounds-shape.png', 1440, 900, 'shape'], ['desktop-20-simple-sounds-shape-1366.png', 1366, 768, 'shape'],
    ['desktop-20-simple-sounds-find.png', 1440, 900, 'find'],
  ];
  for (const [file, width, height, kind] of shots) {
    const page = await browser.newPage({ viewport: { width, height } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(pathToFileURL(path.join(ROOT, 'index.html')).href);
    await page.evaluate(() => window.App.ui.app.ready);
    await page.evaluate(() => window.App.load('beats'));
    await page.evaluate(writeSong, 'tune');
    await page.evaluate(() => window.App.ui.app.store.set({ part: 'tune', note: null }));
    await page.getByRole('navigation', { name: 'Workspace' }).getByRole('button', { name: 'Sounds' }).click();
    await page.waitForSelector('section.sounds .sound-card');
    const card = (name) => page.locator('section.sounds .sound-card', { has: page.locator('.sound-name', { hasText: new RegExp('^' + name + '$') }) });
    await card('Violin').click();
    if (kind === 'violin') {
      await page.mouse.move(0, 0);
      await card('Violin').hover();
    }
    if (kind === 'chip') {
      await page.getByRole('radiogroup', { name: 'Use for' }).getByRole('radio', { name: 'Bass' }).click();
      await page.locator('.sound-family', { hasText: 'Chip classics' }).click();
      await card('Saw buzz bass').click();
    }
    if (kind === 'kits') await page.locator('.sound-family', { hasText: 'Drum kits' }).click();
    if (kind === 'shape') {
      const punch = page.getByRole('slider', { name: 'Punch' });
      await punch.focus();
      await page.keyboard.press('ArrowRight');
      await page.getByRole('radiogroup', { name: 'Make it a chord' }).getByRole('radio', { name: 'Major' }).click();
      await page.locator('.sound-panel .shape .show-more').click();
    }
    if (kind === 'find') {
      await page.getByRole('button', { name: 'Find a sound' }).click();
      await page.getByRole('searchbox', { name: 'Find a sound' }).fill('bass');
    }
    await page.waitForFunction(() => !/…|\.\.\./.test(document.querySelector('.keeping').textContent));
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(OUT, file) });
    if (errors.length) throw new Error(file + ': ' + errors[0]);
    console.log(file + ': ' + width + ' x ' + height);
    await page.close();
  }
}

// The Song stage of Simple view (slice 6, board desktop-21): the Write
// stage's block as Verse 1, with an Intro, a Chorus, a Verse 2 and an Outro
// around it as the board has them, Verse 1 chosen; the Chords on the Soft
// organ. Then the same with a block's menu open (right-click on Verse 2).
function songOfBlocks() {
  const App = window.App;
  const store = App.ui.app.store;
  store.edit((song) => {
    const verse = song.patterns[0];
    const make = (name, keep) => {
      const p = JSON.parse(JSON.stringify(verse));
      p.name = name;
      Object.keys(p.parts).forEach((part) => { if (!keep.includes(part)) delete p.parts[part]; });
      return p;
    };
    song.patterns = [make('Intro', ['chords']), verse, make('Chorus', ['tune', 'chords', 'bass', 'drums']), make('Verse 2', ['tune', 'chords', 'bass', 'drums']), make('Outro', ['chords', 'bass'])];
    // The Chorus a step higher, so it is not the verse again.
    song.patterns[2].parts.tune = song.patterns[2].parts.tune.map((n) => ({ ...n, note: n.note + 2 }));
    song.positions = [0, 1, 1, 2, 2, 3, 3, 2, 2, 4];
    song.loopPosition = 1;
    App.ui.soundsModel.useSound(song, 'chords', App.presets.library.sounds.softOrgan);
    return true;
  });
  store.set({ position: 1, row: 0, note: null });
}

// Clash fixes (Simple slice 9), with node scripts/make-review-shots.js fixes:
// the Write stage after an edit gave the Bass a buzz sound while the Tune
// has one too, at 1440 x 900 and 1366 x 768: the status bar's line, then
// the list open (one fix undone, so a shorter note and a Lite row show).
//   desktop-19-simple-fixes-line.png, desktop-19-simple-fixes-line-1366.png
//   desktop-19-simple-fixes-list.png, desktop-19-simple-fixes-list-1366.png
async function fixesShots(browser) {
  const sizes = [['', 1440, 900], ['-1366', 1366, 768]];
  for (const [end, width, height] of sizes) {
    const page = await browser.newPage({ viewport: { width, height } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(pathToFileURL(path.join(ROOT, 'index.html')).href);
    await page.evaluate(() => window.App.ui.app.ready);
    await page.evaluate(() => Promise.all([window.App.load('beats'), window.App.ui.fixesReady]));
    await page.evaluate(writeSong, 'tune');
    await page.evaluate(() => {
      const store = window.App.ui.app.store;
      store.edit((s) => {
        s.partSounds = s.partSounds || {};
        s.partSounds.tune = { id: 'saw-lead', name: 'Saw lead', sound: { volume: 'F', buzz: { shape: 8, tone: true }, lite: { volume: 'FEDD|D', fade: 2 } } };
        s.partSounds.bass = { id: 'saw-buzz-bass', name: 'Saw buzz bass', sound: { volume: 'F', buzz: { shape: 8 }, lite: { volume: 'FEDDCC|C', fade: 2 } } };
        return true;
      });
    });
    await page.mouse.move(width - 2, height - 2);
    await page.waitForSelector('footer.status .fixes-line:not([hidden])');
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(OUT, 'desktop-19-simple-fixes-line' + end + '.png') });
    await page.locator('footer.status .fixes-line').click();
    await page.waitForSelector('.fixes-panel .fix-row');
    await page.locator('.fixes-panel .fix-row').first().getByRole('button', { name: 'Undo', exact: true }).click();
    await page.mouse.move(width - 2, 2);
    await page.screenshot({ path: path.join(OUT, 'desktop-19-simple-fixes-list' + end + '.png') });
    if (errors.length) throw new Error('fixes' + end + ': ' + errors[0]);
    console.log('desktop-19-simple-fixes' + end + ': ' + width + ' x ' + height);
    await page.close();
  }
}

async function songShots(browser) {
  const shots = [
    ['desktop-21-simple-song.png', 1440, 900, 'row'], ['desktop-21-simple-song-1366.png', 1366, 768, 'row'],
    ['desktop-21-simple-song-menu.png', 1440, 900, 'menu'],
  ];
  for (const [file, width, height, kind] of shots) {
    const page = await browser.newPage({ viewport: { width, height } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(pathToFileURL(path.join(ROOT, 'index.html')).href);
    await page.evaluate(() => window.App.ui.app.ready);
    await page.evaluate(() => Promise.all([window.App.load('beats'), window.App.load('sounds')]));
    await page.evaluate(writeSong, 'tune');
    await page.evaluate(songOfBlocks);
    await page.getByRole('navigation', { name: 'Workspace' }).getByRole('button', { name: 'Song' }).click();
    await page.waitForSelector('section.song-stage .song-block');
    if (kind === 'menu') {
      await page.locator('section.song-stage .song-block').nth(3).click({ button: 'right' });
      await page.waitForSelector('[role="menu"]');
    }
    await page.mouse.move(width - 2, height - 2);
    await page.waitForFunction(() => !/…|\.\.\./.test(document.querySelector('.keeping').textContent));
    await page.evaluate(() => document.fonts.ready);
    const fits = await page.locator('section.song-stage .song-grid').evaluate((el) => [el.scrollWidth, el.clientWidth]);
    await page.screenshot({ path: path.join(OUT, file) });
    if (errors.length) throw new Error(file + ': ' + errors[0]);
    console.log(file + ': ' + width + ' x ' + height + '; row scroll width ' + fits[0] + ', view width ' + fits[1]);
    await page.close();
  }
}

// Settings (board desktop-32): the Files section open, over Simple view's
// Write stage, at both sizes.
async function settingsShots(browser) {
  const shots = [['desktop-32-settings-files.png', 1440, 900], ['desktop-32-settings-files-1366.png', 1366, 768]];
  for (const [file, width, height] of shots) {
    const page = await browser.newPage({ viewport: { width, height } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(pathToFileURL(path.join(ROOT, 'index.html')).href);
    await page.evaluate(() => window.App.ui.app.ready);
    await page.evaluate(() => window.App.ui.app.showSettings());
    await page.waitForSelector('.dialog.settings');
    await page.mouse.move(width - 2, height - 2);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(OUT, file) });
    if (errors.length) throw new Error(file + ': ' + errors[0]);
    console.log(file + ': ' + width + ' x ' + height);
    await page.close();
  }
}

// The About screen (docs/design/about.md): desktop and tablet, the pointer
// moved off the controls.
async function aboutShots(browser) {
  const shots = [['desktop-36-about.png', 1440, 900], ['tablet-28-about.png', 1024, 768]];
  for (const [file, width, height] of shots) {
    const page = await browser.newPage({ viewport: { width, height } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(pathToFileURL(path.join(ROOT, 'index.html')).href);
    await page.evaluate(() => window.App.ui.app.ready);
    await page.evaluate(() => window.App.load('about').then(() => window.App.ui.showAbout(document.getElementById('app'))));
    await page.waitForSelector('.dialog.about');
    await page.mouse.move(width - 2, height - 2);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(OUT, file) });
    if (errors.length) throw new Error(file + ': ' + errors[0]);
    console.log(file + ': ' + width + ' x ' + height);
    await page.close();
  }
}

// The Write tools (board desktop-25): four notes chosen with the Select tool
// and the Tempo box open after four taps at about 127 bpm, at both sizes,
// and one picture while recording.
async function toolsShots(browser) {
  const shots = [
    ['desktop-25-simple-write-tools.png', 1440, 900, 'tools'], ['desktop-25-simple-write-tools-1366.png', 1366, 768, 'tools'],
    ['desktop-25-simple-write-recording.png', 1440, 900, 'recording'],
  ];
  for (const [file, width, height, kind] of shots) {
    const page = await browser.newPage({ viewport: { width, height } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(pathToFileURL(path.join(ROOT, 'index.html')).href);
    await page.evaluate(() => window.App.ui.app.ready);
    await page.evaluate(() => window.App.load('beats'));
    await page.evaluate(writeSong, 'tune');
    if (kind === 'tools') {
      await page.getByRole('radio', { name: 'Select' }).click();
      const grid = page.getByRole('group', { name: 'Piano roll' });
      const box = await grid.boundingBox();
      const note = async (n) => { const k = page.locator('.roll-key[data-note="' + n + '"]'); await k.scrollIntoViewIfNeeded(); return k.boundingBox(); };
      const hi = await note(77);
      const lo = await note(66);
      const steps = Number(await grid.getAttribute('data-steps'));
      const x = (row) => box.x + row * (box.width / steps);
      await page.mouse.move(x(7.5), hi.y);
      await page.mouse.down();
      await page.mouse.move(x(30), lo.y + lo.height, { steps: 8 });
      await page.mouse.up();
      await page.evaluate(() => { window.__now = 0; window.performance.now = () => window.__now; });
      await page.locator('.simple-tempo').click();
      const tap = page.getByRole('dialog', { name: 'Tempo' }).getByRole('button', { name: /^Tap here in time/ });
      for (let i = 0; i < 4; i++) {
        await page.evaluate((t) => { window.__now = t; }, 472.4 * i);
        await tap.click();
      }
    } else {
      await page.getByRole('button', { name: 'Record' }).click();
      await page.getByRole('button', { name: 'Add', exact: true }).click();
      await page.waitForFunction(() => { const s = window.App.ui.app.store.state; return s.recording === 'on' && s.playRow !== null && s.playRow >= 3; }, null, { polling: 10, timeout: 20000 });
      await page.keyboard.down('z');
    }
    await page.mouse.move(width - 2, height - 2);
    await page.evaluate(() => document.fonts.ready);
    const fits = await page.locator('.note-panel').evaluate((el) => [el.scrollHeight, el.clientHeight]);
    await page.screenshot({ path: path.join(OUT, file) });
    if (errors.length) throw new Error(file + ': ' + errors[0]);
    console.log(file + ': ' + width + ' x ' + height + '; panel height ' + fits[0] + ', view height ' + fits[1]);
    await page.close();
  }
}

// The Start screen (board desktop-18) and the first lesson open at step 1
// (board desktop-23), at both sizes.
async function startShots(browser) {
  fs.mkdirSync(OUT, { recursive: true });
  const shots = [
    ['desktop-18-simple-start.png', 1440, 900, 'start'], ['desktop-18-simple-start-1366.png', 1366, 768, 'start'],
    ['desktop-18-simple-start-more.png', 1440, 900, 'more'],
    ['desktop-23-simple-first-lesson.png', 1440, 900, 'lesson'], ['desktop-23-simple-first-lesson-1366.png', 1366, 768, 'lesson'],
  ];
  for (const [file, width, height, kind] of shots) {
    const page = await browser.newPage({ viewport: { width, height } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(pathToFileURL(path.join(ROOT, 'index.html')).href);
    await page.evaluate(() => window.App.ui.app.ready);
    await page.waitForSelector('.style-card');
    if (kind === 'more') await page.locator('.style-more').click();
    if (kind === 'lesson') {
      await page.locator('.start-lesson').click();
      await page.waitForSelector('.lesson-card:not(.tip-card)');
    }
    await page.mouse.move(width - 2, height - 2);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(OUT, file) });
    if (errors.length) throw new Error(file + ': ' + errors[0]);
    console.log(file + ': ' + width + ' x ' + height);
    await page.close();
  }
}

// The event marker column (boards desktop-29 and desktop-30): the review
// song with three markers on the pattern on screen, the cursor on one.
async function eventShots(browser) {
  fs.mkdirSync(OUT, { recursive: true });
  const shots = [['desktop-29-pro-grid-events.png', 1440, 900], ['desktop-30-pro-grid-events-1366.png', 1366, 768]];
  for (const [file, width, height] of shots) {
    const page = await browser.newPage({ viewport: { width, height } });
    await choosePro(page);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(pathToFileURL(path.join(ROOT, 'index.html')).href);
    await page.evaluate(() => window.App.ui.app.ready);
    await inPro(page);
    await page.evaluate(showSong);
    await page.evaluate(() => {
      const store = window.App.ui.app.store;
      store.edit((song) => { song.patterns[1].events = [{ row: 0, value: 1 }, { row: 16, value: 2 }, { row: 24, value: 10 }]; return true; }, { patterns: [1] });
      store.set({ position: 1, row: 16, channel: 0, field: 'event', anchor: null });
    });
    await page.getByRole('grid').focus();
    await page.evaluate(() => document.fonts.ready);
    const fits = await page.getByRole('grid').evaluate((el) => [el.scrollWidth, el.clientWidth]);
    await page.screenshot({ path: path.join(OUT, file) });
    if (errors.length) throw new Error(file + ': ' + errors[0]);
    console.log(file + ': ' + width + ' x ' + height + '; grid scroll width ' + fits[0] + ', view width ' + fits[1]);
    await page.close();
  }
}


// Simple view on a tablet (slice 10, boards tablet-06 to tablet-23): each
// stage sideways at 1180 x 820 and upright at 820 x 1180, on a touch screen.
// The Start screen and the lesson have no board; their pictures are named
// tablet-start and tablet-lesson.
async function tabletShots(browser) {
  const sizes = [[1180, 820, false], [820, 1180, true]];
  // [landscape name, portrait name, kind]
  const names = [
    ['tablet-06-simple-write.png', 'tablet-13-portrait-write.png', 'write'],
    ['tablet-07-simple-sounds.png', 'tablet-18-portrait-sounds.png', 'sounds'],
    ['tablet-08-simple-song.png', 'tablet-19-portrait-song.png', 'song'],
    ['tablet-12-simple-share.png', 'tablet-17-portrait-share.png', 'share'],
    ['tablet-10-simple-tools.png', 'tablet-15-portrait-tools.png', 'tools'],
    ['tablet-22-room-map.png', 'tablet-23-portrait-room-map.png', 'room'],
    ['tablet-11-simple-tempo.png', 'tablet-16-portrait-tempo.png', 'tempo'],
    ['tablet-start.png', 'tablet-start-portrait.png', 'start'],
    ['tablet-lesson.png', 'tablet-lesson-portrait.png', 'lesson'],
    // Pro Write (boards tablet-01 and tablet-02): the keyboard, then the cell menu with the drawer.
    ['tablet-pro-write.png', 'tablet-pro-write-portrait.png', 'pro-write'],
    ['tablet-pro-drawer.png', 'tablet-pro-drawer-portrait.png', 'pro-drawer'],
  ];
  await deviceShots(browser, sizes, names);
}

// quietTips: the pictures are taken with the tips skipped, except the rows whose kind ends in -tip.
async function deviceShots(browser, sizes, names, quietTips) {
  fs.mkdirSync(OUT, { recursive: true });
  const stageTab = (page, name) => page.locator('.simple-tabs .stage-tab', { hasText: name }).click();
  for (const [width, height, portrait] of sizes) {
    for (const row of names) {
      const file = row[portrait ? 1 : 0];
      const withTip = /-tip$/.test(row[2]);
      const kind = row[2].replace(/-tip$/, '');
      const context = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto(pathToFileURL(path.join(ROOT, 'index.html')).href);
      await page.evaluate(() => window.App.ui.app.ready);
      if (kind === 'restore') {
        // A song with an older copy left in the browser, then a reload: the app offers it back.
        await page.evaluate(() => Promise.all([window.App.load('beats'), window.App.load('sounds'), window.App.load('chordSets')]));
        await page.evaluate(writeSong, 'tune');
        await page.evaluate(() => window.App.ui.app.store.set({ start: false }));
        await page.evaluate(() => window.App.ui.app.store.edit((s) => { s.title = 'Neon Harbour'; return true; }));
        await page.evaluate(() => window.App.ui.app.keeper.flush());
        await page.reload();
        await page.evaluate(() => window.App.ui.app.ready);
        await page.waitForSelector('.dialog.restore');
      } else if (kind === 'start') await page.waitForSelector('.style-card');
      else if (kind === 'lesson') { await page.waitForSelector('.start-lesson'); await page.locator('.start-lesson').click(); await page.waitForSelector('.lesson-card:not(.tip-card)'); }
      else {
        await page.evaluate(() => Promise.all([window.App.load('beats'), window.App.load('sounds'), window.App.load('chordSets')]));
        await page.evaluate(writeSong, kind === 'room' ? 'chords' : 'tune');
        await page.evaluate(() => window.App.ui.app.store.set({ start: false }));
        // The boards are A minor with the scale lock on, and no tip.
        if (quietTips) {
          await page.evaluate(() => window.App.ui.app.store.edit((s) => { s.scaleLock = true; return true; }));
          await page.waitForSelector('.tip-card', { timeout: 4000 }).catch(() => {});
          if (!withTip) await page.evaluate(() => { const b = document.querySelector('.tip-skip'); if (b) b.click(); });
        }
        if (kind === 'pro-write' || kind === 'pro-drawer') {
          await page.getByRole('radio', { name: 'Pro' }).click();
          await page.waitForSelector('.tracker-cell');
          await page.evaluate(() => window.App.ui.app.store.set({ row: 6, channel: 1, field: 'note' }));
        }
        if (kind === 'pro-drawer') {
          await page.getByRole('button', { name: 'Inspector' }).click();
          await page.locator('.tracker-cell[data-row="6"][data-channel="1"]').dispatchEvent('contextmenu');
        }
        if (kind === 'note') await page.evaluate(() => window.App.ui.app.store.set({ note: { part: 'tune', index: 2 } }));
        if (kind === 'song') await page.evaluate(songOfBlocks);
        if (kind === 'room') await page.evaluate(() => window.App.ui.app.store.set({ part: 'chords' }));
        if (kind === 'room-tap') {
          // The room map's board state: editing Chords on a bar where some places have no room, one
          // hatched place tapped, its reasons and fixes showing.
          await page.evaluate(() => {
            const song = window.App.core.createSong({ rows: 16 });
            song.speed = 2;
            const drums = [];
            for (let row = 0; row < 16; row++) if (row < 10 || row > 11) drums.push({ row, drum: 'kick' });
            song.patterns[0].parts = { tune: [{ row: 0, length: 16, note: 76 }], bass: [{ row: 0, length: 16, note: 45 }], drums, chords: [{ row: 10, length: 1, note: 60 }] };
            window.App.ui.app.store.setSong(song);
            window.App.ui.app.store.set({ stage: 'write', part: 'chords', noteLength: 1, note: null });
          });
          await page.waitForSelector('.room-mark.none[data-row="8"]', { state: 'attached' });
          const at = await page.evaluate(() => {
            const roll = document.querySelector('.roll').getBoundingClientRect();
            for (const m of document.querySelectorAll('.room-mark.none[data-row="8"]')) {
              const b = m.getBoundingClientRect();
              const top = Math.max(b.top, roll.top + 4), bottom = Math.min(b.bottom, roll.bottom - 4);
              if (bottom - top > 20 && b.width > 10) return { x: b.left + b.width / 2, y: (top + bottom) / 2 };
            }
            return null;
          });
          if (!at) throw new Error(file + ': no hatched place to tap');
          await page.touchscreen.tap(at.x, at.y);
          await page.getByRole('dialog', { name: /No room for Chords/ }).waitFor();
        }
        if (kind === 'drums') await page.evaluate(() => window.App.ui.app.store.set({ part: 'drums' }));
        if (kind === 'sounds') await stageTab(page, 'Sounds');
        if (/^make/.test(kind)) {
          // Make a sound (slice 5b): New from scratch with the words pressed, or Blend two, or the phone's sheet.
          await stageTab(page, 'Sounds');
          await page.locator('.make-open').click();
          await page.waitForSelector('.make-main:not([hidden])');
          if (kind === 'make-blend') await page.locator('.make-way', { hasText: 'Blend two' }).click();
          if (kind === 'make-copy') {
            await page.locator('.make-way', { hasText: 'Copy a sound' }).click();
            await openCopyFile(page);
          }
          if (kind === 'make-draw') await page.locator('.make-way', { hasText: 'Draw a wave' }).click();
          if (kind === 'make-sheet') await page.getByRole('button', { name: 'Change the sound' }).click();
        }
        if (kind === 'song') await stageTab(page, 'Song');
        if (kind === 'share' || kind === 'share-steps') { await stageTab(page, 'Share'); await page.waitForSelector('.share .share-bytes:not(:empty)'); }
        if (kind === 'share-steps') await page.locator('.share-onto-open').click();
        if (kind === 'tools') {
          await page.evaluate(() => window.App.ui.app.store.set({ selection: [{ part: 'tune', index: 0 }, { part: 'tune', index: 1 }, { part: 'tune', index: 2 }, { part: 'tune', index: 3 }] }));
        }
        if (kind === 'tempo') await page.evaluate(() => document.querySelector('.simple-tempo').click());
        if (!/^pro-/.test(kind)) await page.waitForFunction(() => !/…|\.\.\./.test(document.querySelector('.keeping').textContent));
      }
      await page.evaluate(() => document.fonts.ready);
      // The pointer off the page, so no hover box is in the picture.
      await page.mouse.move(-5, -5);
      await page.waitForTimeout(250);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      await page.screenshot({ path: path.join(OUT, file) });
      if (errors.length) throw new Error(file + ': ' + errors[0]);
      console.log(file + ': ' + width + ' x ' + height + '; sideways overflow ' + over);
      await context.close();
    }
  }
}


// Simple view on a phone (slice 10 part 2, boards phone-08 to phone-30): each
// stage upright at 390 x 844 and sideways at 844 x 390, on a touch screen.
async function phoneShots(browser) {
  const sizes = [[844, 390, false], [390, 844, true]];
  const names = [
    ['phone-22-landscape-write.png', 'phone-08-simple-write.png', 'write'],
    ['phone-22-landscape-write-tip.png', 'phone-08-simple-write-tip.png', 'write-tip'],
    ['phone-22-landscape-write-note.png', 'phone-08-simple-write-note.png', 'note'],
    ['phone-23-landscape-drums.png', 'phone-09-simple-drums.png', 'drums'],
    ['phone-24-landscape-sounds.png', 'phone-10-simple-sounds.png', 'sounds'],
    ['phone-25-landscape-song.png', 'phone-11-simple-song.png', 'song'],
    ['phone-20-landscape-share.png', 'phone-12-simple-share.png', 'share'],
    ['phone-21-landscape-share-steps.png', 'phone-16-simple-share-steps.png', 'share-steps'],
    ['phone-18-landscape-tools.png', 'phone-14-simple-tools.png', 'tools'],
    ['phone-19-landscape-tempo.png', 'phone-15-simple-tempo.png', 'tempo'],
    ['phone-30-landscape-room-map.png', 'phone-29-room-map.png', 'room'],
    ['phone-17-landscape-restore.png', 'phone-13-simple-restore.png', 'restore'],
    ['phone-start-landscape.png', 'phone-start.png', 'start'],
  ];
  await deviceShots(browser, sizes, names, true);
}

// The Pro Arrange stage (board desktop-06-arrange) with the demo song loaded, the pointer away from the
// tabs. Written to docs/design/review/: desktop-06-arrange.png (1440 x 900).
async function arrangeShots(browser) {
  fs.mkdirSync(OUT, { recursive: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(pathToFileURL(path.join(ROOT, 'index.html')).href);
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => Promise.all([window.App.load('start'), window.App.load('beats'), window.App.load('sounds'), window.App.load('chordSets')]));
  await page.evaluate(() => {
    const store = window.App.ui.app.store;
    const song = window.App.ui.startModel.buildSong(window.App.presets.songs.demo);
    store.setSong(song);
    store.set({ start: false, view: 'pro', stage: 'arrange', position: 3 });
  });
  await page.waitForSelector('.lanes .lane-cell.full');
  await page.mouse.move(1000, 880);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(OUT, 'desktop-06-arrange.png') });
  if (errors.length) throw new Error('desktop-06-arrange.png: ' + errors[0]);
  console.log('desktop-06-arrange.png: 1440 x 900; ' + await page.evaluate(() => window.App.ui.app.store.state.song.positions.length) + ' positions');
  await page.close();
}

// The hover card (docs/17-hover-help.md): the card over the Tempo box in
// Simple view and over Speed in Pro view at 1440 x 900, and the long-press
// sheet on a phone. Written to docs/design/review/:
//   desktop-help-simple.png, desktop-help-pro.png, phone-help-long-press.png
async function helpShots(browser) {
  fs.mkdirSync(OUT, { recursive: true });
  const open = async (page) => {
    await page.goto(pathToFileURL(path.join(ROOT, 'index.html')).href);
    await page.evaluate(() => window.App.ui.app.ready);
    await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
    await page.evaluate(() => window.App.ui.app.store.set({ start: false }));
  };
  const desktop = [['desktop-help-simple.png', '.simple-tempo', 'simple'], ['desktop-help-pro.png', '.readout.speed', 'pro']];
  for (const [file, sel, view] of desktop) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await open(page);
    await page.evaluate((v) => window.App.ui.app.store.set({ view: v }), view);
    await page.locator(sel).first().hover();
    await page.getByRole('tooltip').waitFor({ timeout: 3000 });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(OUT, file) });
    if (errors.length) throw new Error(file + ': ' + errors[0]);
    console.log(file + ': 1440 x 900');
    await page.close();
  }
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const phone = await context.newPage();
  await open(phone);
  const at = await phone.locator('.transport [data-help="transport.play"]').first().boundingBox();
  const client = await context.newCDPSession(phone);
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: at.x + at.width / 2, y: at.y + at.height / 2 }] });
  await phone.getByRole('tooltip').waitFor({ timeout: 3000 });
  await phone.evaluate(() => document.fonts.ready);
  await phone.screenshot({ path: path.join(OUT, 'phone-help-long-press.png') });
  console.log('phone-help-long-press.png: 390 x 844');
  await context.close();
  // The margin notes of an example song, one link just pressed.
  const notesPage = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await open(notesPage);
  await notesPage.evaluate(() => window.App.ui.app.store.set({ start: true }));
  await notesPage.locator('.start-examples').click();
  await notesPage.locator('.example-card').filter({ hasText: 'Ode to Joy' }).locator('.example-open').click();
  await notesPage.locator('.margin-link', { hasText: 'chord track' }).click();
  await notesPage.waitForSelector('.margin-lit');
  await notesPage.evaluate(() => document.fonts.ready);
  await notesPage.screenshot({ path: path.join(OUT, 'desktop-margin-notes.png') });
  console.log('desktop-margin-notes.png: 1440 x 900');
  await notesPage.close();
}

// Make a sound (slice 5b part 1, board desktop-28): New from scratch with
// Brighter and Wobblier pressed, Blend two and the note that Copy a sound is
// coming (now Copy a sound with a recording opened), on a desktop at both sizes; New from scratch and Blend two on a
// tablet, the sheet and the sheet closed on a phone.
// A recording for Copy a sound's pictures: plucked notes and hits, our own
// sounds made by the test helper, opened as a person would, and the fourth
// mark (E4 on the board) chosen.
async function openCopyFile(page, touch) {
  const { makeWav } = require('../tests/helpers/wav-file.js');
  const events = [{ at: 0.2, hz: 220 }, { at: 1.0, hz: 261.63 }, { at: 1.8 }, { at: 2.3, hz: 329.63 }, { at: 3.1, hz: 220 }, { at: 3.8 }];
  await page.locator('.copy-file').setInputFiles({ name: 'guitar-riff.wav', mimeType: 'audio/wav', buffer: makeWav(events, 4.2) });
  await page.waitForSelector('.copy-mark');
  const count = await page.locator('.copy-mark').count();
  const pick = page.locator('.copy-mark').nth(Math.min(3, count - 1));
  // A touch screen is tapped, not hovered: a pointer click would open a hover card.
  if (touch) await pick.tap(); else await pick.click();
  await page.waitForSelector('.copy-close-value:not(:empty)');
}

async function makeShots(browser) {
  const shots = [
    ['desktop-28-make-new.png', 1440, 900, 'new'], ['desktop-28-make-new-1366.png', 1366, 768, 'new'],
    ['desktop-28-make-blend.png', 1440, 900, 'blend'], ['desktop-28-make-blend-1366.png', 1366, 768, 'blend'],
    ['desktop-28-make-copy.png', 1440, 900, 'copy'], ['desktop-28-make-copy-1366.png', 1366, 768, 'copy'],
  ];
  for (const [file, width, height, kind] of shots) {
    const page = await browser.newPage({ viewport: { width, height } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(pathToFileURL(path.join(ROOT, 'index.html')).href);
    await page.evaluate(() => window.App.ui.app.ready);
    await page.evaluate(() => Promise.all([window.App.load('beats'), window.App.load('sounds')]));
    await page.evaluate(writeSong, 'tune');
    await page.evaluate(() => window.App.ui.app.store.set({ part: 'tune', note: null, start: false }));
    await page.waitForSelector('.tip-card', { timeout: 4000 }).catch(() => {});
    await page.evaluate(() => { const b = document.querySelector('.tip-skip'); if (b) b.click(); });
    await page.getByRole('navigation', { name: 'Workspace' }).getByRole('button', { name: 'Sounds' }).click();
    await page.waitForSelector('section.sounds .sound-card');
    const way = (name) => page.locator('section.sounds .make-way', { hasText: name });
    if (kind === 'new') {
      await way('New from scratch').click();
      await page.getByRole('button', { name: 'Brighter' }).click();
      await page.getByRole('button', { name: 'Wobblier' }).click();
    }
    if (kind === 'blend') await way('Blend two').click();
    if (kind === 'copy') {
      await way('Copy a sound').click();
      await openCopyFile(page);
    }
    await page.waitForFunction(() => !/\u2026|\.\.\./.test(document.querySelector('.keeping').textContent));
    await page.evaluate(() => document.fonts.ready);
    await page.mouse.move(-5, -5);
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(OUT, file) });
    if (errors.length) throw new Error(file + ': ' + errors[0]);
    console.log(file + ': ' + width + ' x ' + height);
    await page.close();
  }
  // The tablet boards are 1024 x 768 sideways and 768 x 1024 upright.
  await deviceShots(browser, [[1024, 768, false], [768, 1024, true]], [
    ['tablet-20-make-a-sound.png', 'tablet-21-portrait-make-a-sound.png', 'make'],
    ['tablet-20-make-a-sound-blend.png', 'tablet-21-portrait-make-a-sound-blend.png', 'make-blend'],
    ['tablet-20-make-a-sound-copy.png', 'tablet-21-portrait-make-a-sound-copy.png', 'make-copy'],
    ['tablet-20-make-a-sound-draw.png', 'tablet-21-portrait-make-a-sound-draw.png', 'make-draw'],
    ['tablet-22-room-map.png', 'tablet-23-portrait-room-map.png', 'room-tap'],
  ], true);
  await deviceShots(browser, [[844, 390, false], [390, 844, true]], [
    ['phone-28-landscape-make-a-sound.png', 'phone-26-make-a-sound.png', 'make'],
    ['phone-28-landscape-make-a-sound-sheet.png', 'phone-27-make-a-sound-sheet.png', 'make-sheet'],
    ['phone-28-landscape-make-a-sound-copy.png', 'phone-26-make-a-sound-copy.png', 'make-copy'],
    ['phone-31-landscape-draw-a-wave.png', 'phone-31-draw-a-wave.png', 'make-draw'],
    ['phone-30-landscape-room-map.png', 'phone-29-room-map.png', 'room-tap'],
  ], true);
}

// Command search, History and the themes (M4.6), with node scripts/make-review-shots.js themes,
// at 1440 x 900 in Pro view, each answering its board:
//   desktop-10-command-search-history.png  command search open on "new", the History panel beside it
//   desktop-13-theme-high-contrast.png     the High contrast theme
//   desktop-14-theme-retro.png             the Retro theme
//   desktop-13-theme-light.png             the Light theme
//   desktop-13-settings-look.png           Settings, Look
async function themeShots(browser) {
  const edits = () => {
    const store = window.App.ui.app.store;
    for (let i = 0; i < 4; i += 1) {
      store.edit(() => { window.App.ui.tracker.editCell(store.pattern(), 0, i, { note: 60 + i, sample: 0 }); return true; }, { pattern: 0, channel: 0, row: i });
    }
  };
  async function shot(file, prepare) {
    const page = await openApp(browser);
    await page.evaluate(edits);
    await prepare(page);
    await picture(page, file);
    await page.close();
  }
  await shot('desktop-10-command-search-history.png', async (page) => {
    await page.keyboard.press('Control+Shift+H');
    await page.locator('.inspector.show-history .history-step').first().waitFor();
    await page.keyboard.press('Control+k');
    await page.getByRole('combobox', { name: 'Search commands' }).fill('new');
  });
  await shot('desktop-13-theme-high-contrast.png', (page) => page.evaluate(() => window.App.ui.app.store.set({ theme: 'contrast' })));
  await shot('desktop-14-theme-retro.png', (page) => page.evaluate(() => window.App.ui.app.store.set({ theme: 'retro' })));
  await shot('desktop-13-theme-light.png', (page) => page.evaluate(() => window.App.ui.app.store.set({ theme: 'light' })));
  await shot('desktop-13-settings-look.png', async (page) => {
    await page.keyboard.press('Control+,');
    await page.getByRole('dialog', { name: 'Settings' }).getByRole('button', { name: 'Look' }).click();
  });
}

// The Pro menu bar (M4.6), with node scripts/make-review-shots.js menus, at 1440 x 900 in Pro view:
//   desktop-menu-<name>.png   each of the eight menus open, with some notes in the song
async function menuShots(browser) {
  const names = ['File', 'Edit', 'View', 'Song', 'Pattern', 'Instrument', 'Tools', 'Help'];
  for (const name of names) {
    const page = await openApp(browser);
    await page.evaluate(() => {
      const store = window.App.ui.app.store;
      for (let i = 0; i < 4; i += 1) {
        store.edit(() => { window.App.ui.tracker.editCell(store.pattern(), 0, i, { note: 60 + i, sample: 0 }); return true; }, { pattern: 0, channel: 0, row: i });
      }
    });
    await page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name, exact: true }).click();
    await page.getByRole('menu', { name, exact: true }).waitFor();
    await picture(page, 'desktop-menu-' + name.toLowerCase() + '.png');
    await page.close();
  }
  // The dialogs and boxes the menu items open: desktop-menu-open-<name>.png.
  const nav = (page) => page.getByRole('navigation', { name: 'Main menu' });
  const open = async (page, menuName, item) => {
    await nav(page).getByRole('button', { name: menuName, exact: true }).click();
    await page.getByRole('menu', { name: menuName, exact: true }).getByRole('menuitem', { name: item, exact: true }).click();
  };
  const shots = [
    ['tempo', 'Song', 'Tempo…', '.tempo-box'],
    ['key', 'Song', 'Key and time…', '.key-chooser'],
    ['made-for', 'Song', 'Made for…', '.dialog'],
    ['pattern-length', 'Pattern', 'Pattern length…', '.dialog'],
    ['halve', 'Pattern', 'Halve the pattern', '.dialog'],
    ['keys', 'Help', 'Keys', '.dialog'],
    ['glossary', 'Help', 'Glossary', '.dialog']
  ];
  for (const [file, menuName, item, wait] of shots) {
    const page = await openApp(browser);
    await page.evaluate(() => {
      const store = window.App.ui.app.store;
      for (let i = 0; i < 4; i += 1) {
        store.edit(() => { window.App.ui.tracker.editCell(store.pattern(), 0, i, { note: 60 + i, sample: 0 }); return true; }, { pattern: 0, channel: 0, row: i });
      }
    });
    await open(page, menuName, item);
    await page.waitForSelector(wait);
    await picture(page, 'desktop-menu-open-' + file + '.png');
    await page.close();
  }
  // Numbers in decimal and note names the music way, in the grid.
  const page = await openApp(browser);
  await page.evaluate(() => {
    const store = window.App.ui.app.store;
    for (let i = 0; i < 4; i += 1) {
      store.edit(() => { window.App.ui.tracker.editCell(store.pattern(), 0, i, { note: 60 + i, sample: 0 }); return true; }, { pattern: 0, channel: 0, row: i });
    }
    store.set({ radix: 'dec', noteNames: 'music' });
  });
  await picture(page, 'desktop-menu-open-decimal.png');
  await page.close();
}

// The phone display-mode chips (boards phone-31 to phone-34): Pro and Simple
// upright at 390 x 844 and sideways at 844 x 390, the demo song loaded.
// Written to docs/design/review/: phone-31-mode-chips.png,
// phone-32-simple-mode-chips.png, phone-33-landscape-mode-chips.png,
// phone-34-landscape-simple-mode-chips.png.
async function modeChipShots(browser) {
  fs.mkdirSync(OUT, { recursive: true });
  const shots = [
    ['phone-31-mode-chips.png', 390, 844, 'pro'], ['phone-32-simple-mode-chips.png', 390, 844, 'simple'],
    ['phone-33-landscape-mode-chips.png', 844, 390, 'pro'], ['phone-34-landscape-simple-mode-chips.png', 844, 390, 'simple'],
  ];
  for (const [file, width, height, view] of shots) {
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(pathToFileURL(path.join(ROOT, 'index.html')).href);
    await page.evaluate(() => window.App.ui.app.ready);
    await page.evaluate(() => Promise.all([window.App.load('start'), window.App.load('beats'), window.App.load('sounds'), window.App.load('chordSets')]));
    await page.evaluate((v) => {
      const store = window.App.ui.app.store;
      store.setSong(window.App.ui.startModel.buildSong(window.App.presets.songs.demo));
      store.set({ start: false, view: v, stage: 'write', displayMode: v === 'pro' ? 'tracker' : 'roll' });
    }, view);
    await page.waitForSelector('.mode-chips:not([hidden])');
    await page.waitForTimeout(500);
    await page.mouse.move(-5, -5);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(OUT, file) });
    if (errors.length) throw new Error(file + ': ' + errors[0]);
    console.log(file + ': ' + width + ' x ' + height);
    await context.close();
  }
}

// The words this script takes. Anything else is refused before a browser
// opens, so a mistyped word (or --help) never redraws every picture.
const ARGUMENTS = ['help', 'share', 'tap', 'asm', 'write', 'sounds', 'song', 'events', 'tools', 'settings', 'start', 'fixes', 'tablet', 'phone', 'make', 'themes', 'menus', 'about', 'arrange', 'modechips'];
const unknown = process.argv.slice(2).filter((a) => !ARGUMENTS.includes(a));
if (unknown.length) {
  console.error('Unknown argument: ' + unknown.join(' ') + '. Nothing was drawn.');
  console.error('Use no argument for the pictures in docs/design/review/, or one of: ' + ARGUMENTS.join(', ') + '.');
  console.error('The list of pictures each one makes is at the top of scripts/make-review-shots.js.');
  process.exit(2);
}

(async () => {
  if (process.argv.includes('modechips')) {
    const b = await chromium.launch();
    await modeChipShots(b);
    await b.close();
    return;
  }
  if (process.argv.includes('arrange')) {
    const b = await chromium.launch();
    await arrangeShots(b);
    await b.close();
    return;
  }
  if (process.argv.includes('help')) {
    const b = await chromium.launch();
    await helpShots(b);
    await b.close();
    return;
  }
  if (process.argv.includes('write')) {
    const b = await chromium.launch();
    await writeShots(b);
    await b.close();
    return;
  }
  if (process.argv.includes('make')) {
    const b = await chromium.launch();
    await makeShots(b);
    await b.close();
    return;
  }
  if (process.argv.includes('phone')) {
    const b = await chromium.launch();
    await phoneShots(b);
    await b.close();
    return;
  }
  if (process.argv.includes('tablet')) {
    const b = await chromium.launch();
    await tabletShots(b);
    await b.close();
    return;
  }
  if (process.argv.includes('events')) {
    const b = await chromium.launch();
    await eventShots(b);
    await b.close();
    return;
  }
  if (process.argv.includes('sounds')) {
    const b = await chromium.launch();
    await soundsShots(b);
    await b.close();
    return;
  }
  if (process.argv.includes('start')) {
    const b = await chromium.launch();
    await startShots(b);
    await b.close();
    return;
  }
  if (process.argv.includes('tools')) {
    const b = await chromium.launch();
    await toolsShots(b);
    await b.close();
    return;
  }
  if (process.argv.includes('settings')) {
    const b = await chromium.launch();
    await settingsShots(b);
    await b.close();
    return;
  }
  if (process.argv.includes('about')) {
    const b = await chromium.launch();
    await aboutShots(b);
    await b.close();
    return;
  }
  if (process.argv.includes('themes')) {
    const b = await chromium.launch();
    await themeShots(b);
    await b.close();
    return;
  }
  if (process.argv.includes('menus')) {
    const b = await chromium.launch();
    await menuShots(b);
    await b.close();
    return;
  }
  if (process.argv.includes('fixes')) {
    const b = await chromium.launch();
    await fixesShots(b);
    await b.close();
    return;
  }
  if (process.argv.includes('song')) {
    const b = await chromium.launch();
    await songShots(b);
    await b.close();
    return;
  }
  if (process.argv.includes('share')) {
    const b = await chromium.launch();
    await shareShots(b);
    await b.close();
    return;
  }
  if (process.argv.includes('tap') || process.argv.includes('asm')) {
    const b = await chromium.launch();
    await tapShots(b, process.argv.includes('asm'));
    await b.close();
    return;
  }
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  await importExportShots(browser);
  await keepingShots(browser);
  for (const shot of SHOTS) {
    const page = await browser.newPage({ viewport: { width: shot.width, height: shot.height } });
    await choosePro(page);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(pathToFileURL(path.join(ROOT, 'index.html')).href);
    await page.evaluate(showSong);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(OUT, shot.file) });
    if (shot.playing) {
      await page.getByRole('button', { name: /^Play/ }).click();
      await page.waitForFunction(() => window.App.ui.app.store.state.playRow >= 4);
      // A few screen refreshes, so the meters show the frame now heard.
      await page.waitForTimeout(100);
      await page.screenshot({ path: path.join(OUT, shot.playing) });
      console.log(shot.playing + ': ' + shot.width + ' x ' + shot.height);
      if (shot.muted) {
        await page.getByRole('region', { name: 'Bottom panel' }).getByRole('button', { name: 'Mute B', exact: true }).click();
        await page.getByRole('region', { name: 'Bottom panel' }).getByRole('button', { name: 'Solo Noise', exact: true }).click();
        await page.waitForTimeout(150);
        await page.screenshot({ path: path.join(OUT, shot.muted) });
        await page.getByRole('region', { name: 'Bottom panel' }).getByRole('button', { name: 'Mute B', exact: true }).click();
        await page.getByRole('region', { name: 'Bottom panel' }).getByRole('button', { name: 'Solo Noise', exact: true }).click();
        console.log(shot.muted + ': ' + shot.width + ' x ' + shot.height);
      }
      if (shot.opened) {
        await page.getByRole('button', { name: 'Expand dock' }).click();
        await page.waitForTimeout(150);
        await page.screenshot({ path: path.join(OUT, shot.opened) });
        await page.getByRole('button', { name: 'Collapse dock' }).click();
        console.log(shot.opened + ': ' + shot.width + ' x ' + shot.height);
      }
      await page.getByRole('button', { name: 'Stop' }).click();
    }
    if (shot.edited) {
      // Rows 0C to 14 of channel A chosen and moved up a note.
      await page.evaluate(() => {
        const store = window.App.ui.app.store;
        store.set({ row: 12, channel: 0, field: 'note', anchor: null });
        store.set({ anchor: { row: 12, channel: 0 }, row: 20 });
      });
      await page.getByRole('grid').focus();
      // Let the Play button finish fading back after Stop.
      await page.waitForTimeout(500);
      await page.keyboard.press('Alt+ArrowUp');
      await page.screenshot({ path: path.join(OUT, shot.edited) });
      console.log(shot.edited + ': ' + shot.width + ' x ' + shot.height);
    }
    if (shot.effect) {
      // Row 10 of channel A: a slide up by 120 (too large for the grid's
      // two places) and a speed, as an imported file can have.
      await page.evaluate(() => {
        const store = window.App.ui.app.store;
        store.edit((song) => {
          song.patterns[1].channels['1A'][16] = { note: 72, sample: 0, volume: 13, effects: [{ type: 'slide', delay: 1, step: -0x120 }, { type: 'speed', frames: 6 }] };
          return true;
        }, { patterns: [1] });
        store.set({ position: 1, row: 16, channel: 0, field: 'effect', anchor: null });
      });
      await page.getByRole('grid').focus();
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: path.join(OUT, shot.effect) });
      console.log(shot.effect + ': ' + shot.width + ' x ' + shot.height);
    }
    if (errors.length) throw new Error(shot.file + ': ' + errors[0]);
    console.log(shot.file + ': ' + shot.width + ' x ' + shot.height);
    await page.close();
  }
  await browser.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
