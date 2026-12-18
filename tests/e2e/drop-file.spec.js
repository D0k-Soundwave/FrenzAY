// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-001, FMT-010, PLT-016. A file dropped anywhere on the window is
// brought in exactly as File, Import would bring it in, and never leaves the
// app (docs/design/import-export.md 2): the browser is never left to take
// it, which on Windows from a folder ends at the system's own "Open with"
// dialog. The Start screen's "Bring music in" card asks for a drop.
// In Simple and in Pro, on the Start screen and every stage, over the top
// bar and over an empty area; a PT3, a MIDI file, a MOD and a project file;
// over a dialog the file is kept from the browser and nothing comes in.
/* global DataTransfer, DragEvent, File */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('../helpers/clean-page.js');
const { reviewDir } = require('../helpers/review-dir.js');
const { PLATFORM } = require('../helpers/e2e-sets.js');
const { KEY: VIEW_KEY } = require('../helpers/start-in-pro.js');
const { holdToolCancel } = require('../helpers/file-chooser.js');
const { demoMod } = require('../helpers/mod-bytes.js');

const PT3 = fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'pt3', 'two-effects-probe-2.pt3'));
const MOONLIGHT = fs.readFileSync(path.join(__dirname, '..', 'golden', 'pt3', 'moonlight.pt3'));

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.addInitScript(() => { window.showOpenFilePicker = undefined; window.showSaveFilePicker = undefined; });
  await holdToolCancel(page);
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

async function open(page, view) {
  if (view === 'pro') {
    await page.addInitScript(([key]) => {
      try { window.localStorage.setItem(key, JSON.stringify({ value: { version: 1, view: 'pro' } })); } catch { /* the test says so itself */ }
    }, [VIEW_KEY]);
  }
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
}

const state = (page) => page.evaluate(() => {
  const s = window.App.ui.app.store.state;
  return { view: s.view, start: !!s.start, stage: s.stage, convertTab: s.convertTab || null, title: s.song.title, positions: s.song.positions.length };
});
const status = (page) => page.locator('.status-hint');
const midiBytes = () => {
  const word = (n) => [(n >> 8) & 255, n & 255];
  const long = (n) => [(n >>> 24) & 255, (n >> 16) & 255, (n >> 8) & 255, n & 255];
  const chunk = (id, body) => Array.from(Buffer.from(id, 'latin1')).concat(long(body.length), body);
  const body = [0, 0xff, 0x51, 3, 0x07, 0xa1, 0x20,
    0, 0x90, 72, 100, 0, 0x91, 36, 100, 0, 0x99, 36, 120,
    24, 0x89, 36, 0, 72, 0x80, 72, 0, 0, 0x81, 36, 0, 0, 0xff, 0x2f, 0];
  return Buffer.from(chunk('MThd', word(0).concat(word(1), word(96))).concat(chunk('MTrk', body)));
};

// Drags the files onto the element the point (x, y) of the window shows, or
// onto the element `selector` names, as the system does: dragenter,
// dragover, drop, each bubbling up to the window. Says, for each, whether
// the page kept it from the browser (a drop the page does not take is the
// browser's to open).
function dropAt(page, where, files, also) {
  return page.evaluate(([w, list, extra]) => {
    const el = w.selector ? document.querySelector(w.selector) : document.elementFromPoint(w.x, w.y);
    if (!el) return { missing: true };
    const dt = new DataTransfer();
    list.forEach((f) => dt.items.add(new File([new Uint8Array(f.bytes)], f.name)));
    if (extra) dt.setData('text/uri-list', extra);
    const fire = (type) => {
      const e = new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt });
      el.dispatchEvent(e);
      return e.defaultPrevented;
    };
    return { enter: fire('dragenter'), over: fire('dragover'), drop: fire('drop'), on: el.className || el.tagName };
  }, [where, files.map((f) => ({ name: f.name, bytes: Array.from(f.bytes) })), also || null]);
}
const file = (name, bytes) => ({ name, bytes });
const KEPT = { enter: true, over: true, drop: true };
const kept = (r) => ({ enter: r.enter, over: r.over, drop: r.drop });

// A sound recording is never a song: the cheapest file File, Import reads
// and answers in the status bar with the file's name, the song unchanged.
const RECORDING = file('loop.wav', Buffer.from('RIFF\x24\x00\x00\x00WAVEfmt ', 'latin1'));

async function everyPlace(page, label) {
  const size = page.viewportSize();
  const places = [
    { name: 'top bar', x: Math.round(size.width / 2), y: 4 },
    { name: 'middle', x: Math.round(size.width / 2), y: Math.round(size.height / 2) },
    { name: 'bottom', x: Math.round(size.width / 2), y: size.height - 4 },
    { name: 'empty page', selector: 'body' }
  ];
  for (const p of places) {
    const r = await dropAt(page, p, [RECORDING]);
    expect(kept(r), label + ', ' + p.name + ' (' + r.on + ')').toEqual(KEPT);
    await expect(status(page), label + ', ' + p.name).toContainText('loop.wav');
    await page.evaluate(() => window.App.ui.app.store.set({ notice: '' }));
  }
}

test('a file dropped anywhere in Simple, on the Start screen and every stage, is brought in and never left to the browser', PLATFORM, async ({ page }) => {
  await open(page, 'simple');
  expect((await state(page)).start).toBe(true);
  await everyPlace(page, 'Start screen');
  for (const stage of ['write', 'sounds', 'song', 'share']) {
    await page.evaluate((s) => window.App.ui.app.store.set({ start: false, stage: s }), stage);
    await everyPlace(page, 'Simple ' + stage);
  }
});

test('a file dropped anywhere in Pro, on every stage, is brought in and never left to the browser', PLATFORM, async ({ page }) => {
  await open(page, 'pro');
  for (const stage of ['write', 'sound', 'chords', 'arrange', 'convert', 'polish', 'export']) {
    await page.evaluate((s) => window.App.ui.app.store.set({ stage: s }), stage);
    await everyPlace(page, 'Pro ' + stage);
  }
});

test('a PT3 dropped on the Start screen\'s Bring music in card comes in as Choose a file brings it in', PLATFORM, async ({ page }) => {
  await open(page, 'simple');
  const card = page.locator('.start-card').filter({ has: page.locator('.start-bring') });
  await expect(card).toContainText('Drop a MIDI, MOD or tracker file here.');
  // Dropped on the card, on a fresh Start screen.
  expect(kept(await dropAt(page, { selector: '.start-bring' }, [file('probe.pt3', PT3)]))).toEqual(KEPT);
  await expect.poll(async () => (await state(page)).title).toBe('probe');
  const dropped = await state(page);
  const droppedStatus = await status(page).textContent();
  // Choose a file..., the route the card's button takes, from the Start screen again.
  await page.evaluate(() => window.App.ui.app.store.set({ start: true, stage: 'write', notice: '' }));
  await page.evaluate(() => { window.App.ui.app.store.state.song.title = 'before'; });
  const waiting = page.waitForEvent('filechooser');
  await page.locator('.start-bring').click();
  await (await waiting).setFiles({ name: 'probe.pt3', mimeType: 'application/octet-stream', buffer: PT3 });
  await expect.poll(async () => (await state(page)).title).toBe('probe');
  expect(await state(page)).toEqual(dropped);
  await expect(status(page)).toHaveText(droppedStatus);
});

test('a PT3 dropped on the grid in Pro comes in as File, Import brings it in: on the Import report, with what changed said once', PLATFORM, async ({ page }) => {
  await open(page, 'pro');
  const bytes = Buffer.from(MOONLIGHT);
  bytes[0x64] = 0;   // speed 0: repaired and reported
  expect(kept(await dropAt(page, { selector: '.grid, .pattern-grid, main' }, [file('moonlight.pt3', bytes)]))).toEqual(KEPT);
  const dialog = page.getByRole('dialog', { name: 'What changed when moonlight.pt3 came in' });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('.report-line')).toHaveText(['The file gives a speed of 0; 1 is used.']);
  await dialog.getByRole('button', { name: 'OK' }).click();
  const s = await state(page);
  expect(s.stage).toBe('convert');
  expect(s.convertTab).toBe('report');
  expect(s.positions).toBeGreaterThan(1);
});

test('a MIDI file, a MOD and a project file dropped on the window come in as File, Import brings them in', PLATFORM, async ({ page }) => {
  await open(page, 'pro');
  const mid = await dropAt(page, { selector: '#app' }, [file('band.mid', midiBytes())]);
  expect(kept(mid)).toEqual(KEPT);
  let dialog = page.getByRole('dialog', { name: 'What changed when band.mid came in' });
  await expect(dialog).toBeVisible();
  expect((await state(page)).title).toBe('band');
  await dialog.getByRole('button', { name: 'OK' }).click();

  expect(kept(await dropAt(page, { selector: '#app' }, [file('tiny.mod', demoMod())]))).toEqual(KEPT);
  dialog = page.getByRole('dialog', { name: 'What changed when tiny.mod came in' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'OK' }).click();
  expect(await page.evaluate(() => window.App.ui.app.store.state.song.patterns[0].parts.tune.length)).toBeGreaterThan(0);

  // A project file is simply opened, as File, Open would.
  const project = await page.evaluate(() => {
    const song = JSON.parse(JSON.stringify(window.App.ui.app.store.state.song));
    song.title = 'Kept song';
    return { name: window.App.core.projectFileName(song, 'x'), bytes: Array.from(window.App.core.writeProject(song).bytes) };
  });
  expect(kept(await dropAt(page, { selector: '#app' }, [file(project.name, Buffer.from(project.bytes))]))).toEqual(KEPT);
  await expect.poll(async () => (await state(page)).title).toBe('Kept song');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('over a dialog a dropped file is kept from the browser and nothing comes in; only the first of several files comes in', PLATFORM, async ({ page }) => {
  await open(page, 'pro');
  const before = (await state(page)).title;
  await page.keyboard.press('Control+Comma');
  const dialog = page.getByRole('dialog').first();
  await expect(dialog).toBeVisible();
  expect(kept(await dropAt(page, { selector: '.dialog-backdrop' }, [file('probe.pt3', PT3)]))).toEqual(KEPT);
  expect(kept(await dropAt(page, { selector: '.dialog-backdrop [role="dialog"], .dialog-backdrop .dialog' }, [file('probe.pt3', PT3)]))).toEqual(KEPT);
  await page.waitForTimeout(300);
  expect((await state(page)).title).toBe(before);
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // Two files at once: the first comes in, as File, Import takes one.
  expect(kept(await dropAt(page, { selector: '#app' }, [file('probe.pt3', PT3), file('band.mid', midiBytes())]))).toEqual(KEPT);
  await expect.poll(async () => (await state(page)).title).toBe('probe');
});

// The drop rulings of 5 December 2026, 1 and 2 (help text BK): over a dialog the status line
// says to close it first; of several files the first opens and the status
// line says the others were left.
test('a drop over a dialog says to close it first; of several files the first opens and the others are said to be left (help text BK)', PLATFORM, async ({ page }) => {
  await open(page, 'pro');
  await page.keyboard.press('Control+Comma');
  await expect(page.getByRole('dialog').first()).toBeVisible();
  expect(kept(await dropAt(page, { selector: '.dialog-backdrop' }, [file('probe.pt3', PT3)]))).toEqual(KEPT);
  await expect(status(page)).toHaveText('Close this box first, then drop the file again.');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(kept(await dropAt(page, { selector: '#app' }, [file('probe.pt3', PT3), file('band.mid', midiBytes()), file('three.mod', demoMod())]))).toEqual(KEPT);
  await expect.poll(async () => (await state(page)).title).toBe('probe');
  await expect(status(page)).toHaveText('Opened probe.pt3. 2 other files were left: open them one at a time.');
});

// The drop rulings of 5 December 2026, 4 (help text BK): while a file is dragged over the window,
// an amber outline round it with drop.hint; over My sounds, round My sounds
// with drop.hint.sounds. Ruling 3: a file dropped on My sounds brings its
// sounds into My sounds, not a song.
async function dragOnly(page, where) {
  return page.evaluate((w) => {
    const el = w.selector ? document.querySelector(w.selector) : document.elementFromPoint(w.x, w.y);
    const dt = new DataTransfer();
    dt.items.add(new File([new Uint8Array([1])], 'x.pt3'));
    el.dispatchEvent(new DragEvent('dragenter', { bubbles: true, cancelable: true, dataTransfer: dt }));
    el.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, where);
}
test('while a file is dragged over the window an amber outline says Drop to open; over My sounds it outlines My sounds; a file dropped there goes to My sounds', PLATFORM, async ({ page }) => {
  await open(page, 'simple');
  await page.evaluate(() => { window.App.ui.app.store.set({ start: false, stage: 'write' }); });
  const hint = page.locator('.drop-hint');
  await dragOnly(page, { selector: '#app' });
  await expect(hint).toBeVisible();
  await expect(hint).toHaveText('Drop to open');
  const box = await hint.boundingBox();
  const size = page.viewportSize();
  expect(Math.round(box.width)).toBe(size.width);
  expect(Math.round(box.height)).toBe(size.height);
  expect(await hint.evaluate((el) => getComputedStyle(el).borderTopColor)).toBe(await page.evaluate(() => {
    const probe = document.createElement('span');
    probe.style.color = 'var(--accent)';
    document.getElementById('app').appendChild(probe);
    const c = getComputedStyle(probe).color;
    probe.remove();
    return c;
  }));
  // The drag leaves the window: the outline goes.
  await page.evaluate(() => document.documentElement.dispatchEvent(new DragEvent('dragleave', { bubbles: true, relatedTarget: null })));
  await expect(hint).toBeHidden();

  await page.evaluate(() => window.App.ui.app.store.set({ stage: 'sounds' }));
  const stage = page.locator('section.sounds');
  await stage.locator('.sound-family', { hasText: 'My sounds' }).click();
  const mine = stage.locator('.mine-main');
  await expect(mine).toBeVisible();
  await dragOnly(page, { selector: '.mine-main' });
  await expect(hint).toHaveText('Drop to add to My sounds');
  const over = await hint.boundingBox();
  const area = await page.locator('[data-mine="true"]').boundingBox();
  expect(Math.round(over.x)).toBe(Math.round(area.x));
  expect(Math.round(over.width)).toBe(Math.round(area.width));
  const before = await state(page);
  expect(kept(await dropAt(page, { selector: '.mine-main' }, [file('probe.pt3', PT3)]))).toEqual(KEPT);
  await expect(hint).toBeHidden();
  await expect(page.getByRole('dialog', { name: 'Sounds found' })).toBeVisible();
  expect((await state(page)).title).toBe(before.title);
});

test('a link dragged onto the window is kept from the browser, so the page is never left', PLATFORM, async ({ page }) => {
  await open(page, 'pro');
  const r = await dropAt(page, { selector: '#app' }, [], 'https://example.invalid/tune.pt3');
  expect(kept(r)).toEqual(KEPT);
  expect(page.url()).toMatch(/index\.html/);
});

// Review pictures for the design side: Write just after a PT3 comes in,
// in Simple and in Pro (a test song of tests/fixtures).
test('review pictures: Write after a PT3 comes in, in Simple and in Pro', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'web-chromium', 'pictures from one project');
  const out = reviewDir();
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, 'simple');
  expect(kept(await dropAt(page, { selector: '.start-bring' }, [file('probe.pt3', PT3)]))).toEqual(KEPT);
  await expect.poll(async () => (await state(page)).title).toBe('probe');
  expect(await state(page)).toMatchObject({ view: 'simple', start: false, stage: 'write' });
  await page.mouse.move(2, 2);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(out, 'import-pt3-simple-write.png') });
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'pro', stage: 'write' }));
  await expect(page.getByRole('grid', { name: /pattern/i })).toBeVisible();
  await page.mouse.move(2, 2);
  await page.screenshot({ path: path.join(out, 'import-pt3-pro-write.png') });
});

// FMT-029, FMT-030: a project file from a test version before release 1 (an
// earlier layout, its channels by position) is turned away with the plain
// message in the status bar; the song open is left as it was, and nothing
// reaches the console.
test('a project file from before release 1 is turned away with a plain message, never a console error', PLATFORM, async ({ page }) => {
  const logged = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logged.push(m.text()); });
  await open(page, 'pro');
  const before = await state(page);
  const old = await page.evaluate(() => {
    const song = JSON.parse(JSON.stringify(window.App.ui.app.store.state.song));
    song.title = 'Old song';
    const text = JSON.stringify({ mark: window.App.core.PROJECT_MARK, version: 14, savedWith: '', song });
    return { name: window.App.core.projectFileName(song, 'x'), bytes: Array.from(new TextEncoder().encode(text)),
      words: window.App.ui.t('placeholder.open.before-release', null, 'pro') };
  });
  expect(old.words).not.toContain('[');
  expect(kept(await dropAt(page, { selector: '#app' }, [file(old.name, Buffer.from(old.bytes))]))).toEqual(KEPT);
  await expect(status(page)).toHaveText(old.words);
  expect((await state(page)).title).toBe(before.title);
  expect(logged).toEqual([]);
});
