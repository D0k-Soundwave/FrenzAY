// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-001, EDT-005, NFR-008, PLT-016. File, Import… in a real browser,
// from a folder and from a web address (docs/design/import-export.md 2): a
// PT3 comes in as a new song, what changed is shown once, a recording and a
// damaged file say why, and the readers load only when Import is first used.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('../helpers/clean-page.js');
const { PLATFORM } = require('../helpers/e2e-sets.js');
const { startInPro } = require('../helpers/start-in-pro.js');

// These are Pro view's screens; Simple is the default for a new user.
startInPro(test);
const { holdToolCancel } = require('../helpers/file-chooser.js');

const SONGS = path.join(__dirname, '..', 'golden', 'pt3');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  // The browser's own file picker cannot be driven by a test: the ordinary
  // file chooser, which every browser has, is used.
  await page.addInitScript(() => { window.showOpenFilePicker = undefined; window.showSaveFilePicker = undefined; });
  await holdToolCancel(page);
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

async function open(page) {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
}
const fileButton = (page) => page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name: 'File', exact: true });
const status = (page) => page.locator('.status-hint');
const titleOf = (page) => page.evaluate(() => window.App.ui.app.store.state.song.title);

async function importFile(page, name, buffer) {
  const waiting = page.waitForEvent('filechooser');
  await fileButton(page).click();
  await page.getByRole('menu', { name: 'File' }).getByRole('menuitem', { name: 'Open…' }).click();
  const chooser = await waiting;
  await chooser.setFiles({ name, mimeType: 'application/octet-stream', buffer });
}

test('a PT3 comes in as a new song, and the readers load only then', PLATFORM, async ({ page }) => {
  await open(page);
  expect(await page.evaluate(() => window.App.loaded('formats'))).toBe(false);
  await importFile(page, 'moonlight.pt3', fs.readFileSync(path.join(SONGS, 'moonlight.pt3')));
  await expect.poll(() => titleOf(page)).not.toBe('');
  expect(await page.evaluate(() => window.App.loaded('formats'))).toBe(true);
  await expect(status(page)).toHaveText('Opened moonlight.pt3.');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // It plays as the importer read it: the same positions.
  const positions = await page.evaluate(() => window.App.ui.app.store.state.song.positions.length);
  expect(positions).toBeGreaterThan(1);
});

// EXP-012 (D0k, 17 December 2026): an imported PT3 saved as PT3 is not altered.
test('a PT3 opened in the app and saved as PT3 comes back byte for byte', PLATFORM, async ({ page }) => {
  await open(page);
  const bytes = fs.readFileSync(path.join(SONGS, 'moonlight.pt3'));
  await importFile(page, 'moonlight.pt3', bytes);
  await expect(status(page)).toHaveText('Opened moonlight.pt3.');
  const saved = await page.evaluate(async () => {
    await window.App.load('export');
    const m = window.App.ui.exportModel;
    const song = window.App.ui.app.store.state.song;
    const made = m.makeFiles(song, m.cleanChoice({ target: song.target.machine, files: ['pt3'], own: true }), { untitled: 'Song' });
    return Array.from(made.files.find((f) => f.id === 'pt3').bytes);
  });
  expect(Buffer.from(saved).equals(bytes)).toBe(true);
});

test('what the import changed is shown once, in a dialog with OK', PLATFORM, async ({ page }) => {
  await open(page);
  const bytes = fs.readFileSync(path.join(SONGS, 'moonlight.pt3'));
  bytes[0x64] = 0;   // speed 0: repaired and reported
  await importFile(page, 'moonlight.pt3', bytes);
  const dialog = page.getByRole('dialog', { name: 'What changed when moonlight.pt3 came in' });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('.report-line')).toHaveText(['The file gives a speed of 0; 1 is used.']);
  await expect(dialog.getByRole('button', { name: 'OK' })).toBeFocused();
  await dialog.getByRole('button', { name: 'OK' }).click();
  await expect(dialog).toHaveCount(0);
});

test('a recording says it cannot be edited, and the song stays', PLATFORM, async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.App.ui.app.store.edit((s) => { s.title = 'Stays'; return true; }));
  const psg = Buffer.from([0x50, 0x53, 0x47, 0x1a, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0xff, 0xfd]);
  await importFile(page, 'tune.psg', psg);
  await expect(status(page)).toHaveText('tune.psg is a recording of the chip, with no notes to edit. Turning recordings into songs comes in a later version.');
  expect(await titleOf(page)).toBe('Stays');
});

test('a damaged PT3 is refused with the reason, and the song stays', PLATFORM, async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.App.ui.app.store.edit((s) => { s.title = 'Stays'; return true; }));
  const bytes = fs.readFileSync(path.join(SONGS, 'moonlight.pt3')).subarray(0, 0xd0);
  await importFile(page, 'broken.pt3', bytes);
  await expect(status(page)).toHaveText(/^Couldn’t open broken\.pt3: the PT3 file is damaged/);
  expect(await titleOf(page)).toBe('Stays');
});

// MIDI import (FMT-010, roadmap M4.27): a standard MIDI file comes in as a
// song of four parts, with its report; the MIDI reader loads only then.
function midiBytes() {
  const word = (n) => [(n >> 8) & 0xff, n & 0xff];
  const long = (n) => [(n >>> 24) & 0xff, (n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
  const chunk = (id, body) => Array.from(id, (c) => c.charCodeAt(0)).concat(long(body.length), body);
  // One track: tempo 120, a tune note on channel 1 for a beat, a bass note on 2, a kick on 10.
  const body = [0, 0xff, 0x51, 3, 0x07, 0xa1, 0x20,
    0, 0x90, 72, 100, 0, 0x91, 36, 100, 0, 0x99, 36, 120,
    24, 0x89, 36, 0, 72, 0x80, 72, 0, 0, 0x81, 36, 0, 0, 0xff, 0x2f, 0];
  return Buffer.from(chunk('MThd', word(0).concat(word(1), word(96))).concat(chunk('MTrk', body)));
}

test('a MIDI file comes in as a song of four parts, with what was done said once, and the reader loads only then', PLATFORM, async ({ page }) => {
  await open(page);
  expect(await page.evaluate(() => window.App.loaded('midi'))).toBe(false);
  await importFile(page, 'band.mid', midiBytes());
  const dialog = page.getByRole('dialog', { name: 'What changed when band.mid came in' });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('.report-line')).toHaveText(['Tune: channel 1. Chords: none. Bass: 2. Drums: 10.', 'Plays at 120 bpm, 6 frames a step, as in the file.']);
  expect(await page.evaluate(() => window.App.loaded('midi'))).toBe(true);
  const parts = await page.evaluate(() => window.App.ui.app.store.state.song.patterns[0].parts);
  expect(parts.tune).toEqual([{ row: 0, length: 4, note: 72 }]);
  expect(parts.bass).toEqual([{ row: 0, length: 4, note: 36 }]);
  expect(parts.drums).toEqual([{ row: 0, drum: 'kick', level: 3 }]);
  expect(await titleOf(page)).toBe('band');
  await dialog.getByRole('button', { name: 'OK' }).click();
  await expect(dialog).toHaveCount(0);
});

// import-export.md 2: "named from the file's title, or the file name when
// the title is empty". Lane check of 3 December 2026: MIDI and MusicXML took
// the file name over their own title.
test('a MIDI file whose first track has a name, and a MusicXML score with a work title, take that title, not the file name', PLATFORM, async ({ page }) => {
  await open(page);
  const plain = midiBytes();
  const name = Array.from('Lane tune', (c) => c.charCodeAt(0));
  const meta = [0, 0xff, 0x03, name.length].concat(name);
  // The track chunk starts at byte 14; its length is at 18 to 21.
  const track = Array.from(plain.subarray(22));
  const head = Array.from(plain.subarray(0, 18));
  const len = track.length + meta.length;
  const named = Buffer.from(head.concat([(len >>> 24) & 0xff, (len >> 16) & 0xff, (len >> 8) & 0xff, len & 0xff], meta, track));
  await importFile(page, 'lane-tune.mid', named);
  await expect.poll(() => titleOf(page)).toBe('Lane tune');
  await page.getByRole('dialog').getByRole('button', { name: 'OK' }).click();
  await importFile(page, 'simple-song.musicxml', fs.readFileSync(path.join(__dirname, '..', 'golden', 'musicxml', 'simple-song.musicxml')));
  await expect.poll(() => titleOf(page)).toBe('Round <trip> & back');
});

// import-export.md 8 (the reason is the reader's own sentence). Lane check
// of 3 December 2026: an empty .mid said "the file is not a PT3 song".
test('an empty or damaged .mid is refused in the words of the MIDI reader, not of PT3, and the song stays', PLATFORM, async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.App.ui.app.store.edit((s) => { s.title = 'Stays'; return true; }));
  for (const [file, bytes] of [['x.mid', Buffer.alloc(0)], ['cut.mid', midiBytes().subarray(0, 10)], ['noise.midi', Buffer.from([7, 1, 200, 3, 9, 9, 9, 9, 9, 9, 9, 9])]]) {
    await importFile(page, file, bytes);
    await expect(status(page)).toContainText(file);
    await expect(status(page)).not.toContainText('PT3');
    expect(await titleOf(page)).toBe('Stays');
  }
});

test('a MIDI file that cannot be read is refused with the reason, and the song stays', PLATFORM, async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.App.ui.app.store.edit((s) => { s.title = 'Stays'; return true; }));
  const bad = midiBytes();
  bad[9] = 2;   // type 2: separate songs in its tracks
  await importFile(page, 'songs.mid', bad);
  await expect(status(page)).toContainText('songs.mid');
  await expect(status(page)).toContainText('type 2');
  expect(await titleOf(page)).toBe('Stays');
});

// MOD import (FMT-011): an Amiga module comes in as a song of four parts,
// its samples fitted to chip sounds and drums, with its report; the MOD
// reader loads only then.
function modBytes() {
  const head = 20 + 31 * 30 + 2 + 128 + 4;
  const lead = 64;
  const b = Buffer.alloc(head + 1024 + lead);
  b.write('tiny tune', 0, 'latin1');
  b.write('lead', 20, 'latin1');
  b.writeUInt16BE(lead / 2, 20 + 22);
  b[20 + 25] = 64;
  b.writeUInt16BE(0, 20 + 26);
  b.writeUInt16BE(lead / 2, 20 + 28);
  const ord = 20 + 31 * 30;
  b[ord] = 1;
  b[ord + 1] = 127;
  b.write('M.K.', ord + 130, 'latin1');
  // Channel 1: C-2, E-2, G-2 a beat apart (periods 428, 339, 285), sample 1.
  [428, 339, 285].forEach((period, i) => {
    const at = head + (i * 4 * 4) * 4;
    b[at] = period >> 8;
    b[at + 1] = period & 255;
    b[at + 2] = 1 << 4;
  });
  for (let i = 0; i < lead; i++) b[head + 1024 + i] = (i % 32 < 16 ? 100 : -100) & 255;
  return b;
}

test('a MOD module comes in as a song of four parts with its samples as chip sounds, and the reader loads only then', PLATFORM, async ({ page }) => {
  await open(page);
  expect(await page.evaluate(() => window.App.loaded('mod'))).toBe(false);
  await importFile(page, 'tiny.mod', modBytes());
  const dialog = page.getByRole('dialog', { name: 'What changed when tiny.mod came in' });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('.report-line').first()).toHaveText('Tune: channel 1. Chords: none. Bass: none. Drums: none.');
  expect(await page.evaluate(() => window.App.loaded('mod'))).toBe(true);
  const song = await page.evaluate(() => window.App.ui.app.store.state.song);
  expect(song.patterns[0].parts.tune.map((n) => [n.row, n.note % 12])).toEqual([[0, 0], [4, 4], [8, 7]]);
  expect(await page.evaluate(() => window.App.core.partSoundsOf(window.App.ui.app.store.state.song).tune.id)).toBe('made');
  expect(await titleOf(page)).toBe('tiny tune');
  await dialog.getByRole('button', { name: 'OK' }).click();
  await expect(dialog).toHaveCount(0);
});

const TEXT_TAB = [
  'e|-------0-------|-------0-------|',
  'B|-----1---1-----|-----3---3-----|',
  'G|---2-------2---|---2-------2---|',
  'D|-2-----------2-|-0-----------0-|',
  'A|0--------------|---------------|',
  'E|---------------|3--------------|'
].join('\n');

test('a text file of tab gets the columns question, goes into the open song from the cursor with blocks added, and its report', PLATFORM, async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.App.ui.app.store.edit((s) => { s.title = 'Stays'; return true; }));
  const before = await page.evaluate(() => window.App.ui.app.store.state.song.positions.length);
  // The cursor in the last block's last rows, so the tab needs more.
  await page.evaluate(() => { const st = window.App.ui.app.store; const s = st.state.song; st.set({ position: s.positions.length - 1, row: s.patterns[s.positions[s.positions.length - 1]].rows - 4, channel: 0 }); });
  await importFile(page, 'riff.txt', Buffer.from('Intro\n' + TEXT_TAB + '\n'));
  const ask = page.getByRole('dialog', { name: 'Bring in text tab' });
  await expect(ask).toBeVisible();
  await expect(ask.getByLabel('How many columns make one beat?')).toHaveValue('4');
  await ask.getByRole('button', { name: 'Bring it in' }).click();
  const report = page.getByRole('dialog', { name: 'Text tab brought in' });
  await expect(report).toBeVisible();
  const lines = page.locator('.report-line');
  await expect(lines.first()).toHaveText(/^Brought in \d+ notes for 6 strings/);
  await expect(lines.filter({ hasText: /^(\d+ blocks were|1 block was) added to fit the tab\.$/ })).toHaveCount(1);
  await report.getByRole('button', { name: 'OK' }).click();
  expect(await titleOf(page)).toBe('Stays');
  const after = await page.evaluate(() => window.App.ui.app.store.state.song.positions.length);
  expect(after).toBeGreaterThan(before);
  // One undo step takes it all out again.
  await page.evaluate(() => window.App.ui.app.store.undo());
  expect(await page.evaluate(() => window.App.ui.app.store.state.song.positions.length)).toBe(before);
});

test('a text file with no tab in it is refused with the reason, and the song stays', PLATFORM, async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.App.ui.app.store.edit((s) => { s.title = 'Stays'; return true; }));
  await importFile(page, 'notes.txt', Buffer.from('Shopping list\nmilk\nbread\n'));
  await expect(status(page)).toHaveText('Couldn’t open notes.txt: no guitar or bass tab was found in this file.');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await titleOf(page)).toBe('Stays');
});
