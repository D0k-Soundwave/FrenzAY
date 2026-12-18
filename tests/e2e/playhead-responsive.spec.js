// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-015. The playhead in every view that shows the song, or a
// recording, in time: while playing it is visible, inside its view, amber
// (--accent) and somewhere else a moment later; when stopped it is gone or
// parked, as that view does. Desktop, tablet and phone projects; a view a
// layout does not have is skipped there, with the reason.
'use strict';
const path = require('node:path');
const { test, expect } = require('../helpers/clean-page.js');
const { reviewDir } = require('../helpers/review-dir.js');
const { makeWav } = require('../helpers/wav-file.js');
const { demoMod } = require('../helpers/mod-bytes.js');

const REVIEW = reviewDir();

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
  // Follow is on at first start and keeps the playing row in one place while the rows scroll
  // (follow-scroll.spec.js): off here, so the playhead itself is seen to move.
  await page.evaluate(() => window.App.ui.app.store.set({ start: false, follow: false }));
});
test.afterEach(async ({ page }, testInfo) => {
  await page.evaluate(() => { const a = window.App.ui.app; if (a.store.state.playing) a.transport.stop(); });
  expect(testInfo.errors_).toEqual([]);
});

const layoutOf = (page) => page.evaluate(() => document.getElementById('app').dataset.layout);

// Every shown element the selector finds: where it is, whether it is amber,
// and whether it lies inside its view and the screen.
function where(page, sel, viewSel) {
  return page.evaluate(([s, v]) => {
    const probe = document.createElement('span');
    probe.style.color = 'var(--accent)';
    document.getElementById('app').appendChild(probe);
    const accent = getComputedStyle(probe).color;
    probe.remove();
    // The view: the first of the selector's elements that has a box (a
    // container drawn as its children only has none).
    const view = [...document.querySelectorAll(v)].find((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; });
    const vr = view ? view.getBoundingClientRect() : null;
    const found = [...document.querySelectorAll(s)].filter((el) => {
      const r = el.getBoundingClientRect();
      return !el.closest('[hidden]') && r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
    });
    return found.map((el) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      const amber = cs.backgroundColor === accent || (cs.outlineStyle !== 'none' && cs.outlineColor === accent) || cs.boxShadow.includes(accent);
      const overlap = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) >= 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) >= 1;
      const screen = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
      return { x: Math.round(r.left), y: Math.round(r.top), step: el.getAttribute('data-step'), amber, inside: !!vr && overlap(r, vr) && overlap(r, screen) };
    });
  }, [sel, viewSel]);
}
const placeOf = (list) => list.map((p) => p.x + ',' + p.y + ',' + p.step).join(' ');

// Plays, and requires a visible amber playhead inside the view that moves;
// then stops, and requires it gone or parked.
async function proves(page, sel, viewSel, picture, testInfo, moveTimeout) {
  await page.evaluate(() => window.App.ui.app.transport.play());
  await expect.poll(async () => (await where(page, sel, viewSel)).length, { message: sel + ' shown while playing' }).toBeGreaterThan(0);
  const first = await where(page, sel, viewSel);
  expect(first.every((p) => p.amber), sel + ' is amber').toBe(true);
  expect(first.some((p) => p.inside), sel + ' is inside its view and the screen').toBe(true);
  await expect.poll(async () => placeOf(await where(page, sel, viewSel)), { message: sel + ' moves', timeout: moveTimeout || 5000 }).not.toBe(placeOf(first));
  if (picture && testInfo.project.name === 'folder-chromium') await page.screenshot({ path: path.join(REVIEW, 'playhead-' + picture + '.png') });
  await page.evaluate(() => window.App.ui.app.transport.stop());
  await page.waitForTimeout(150);
  const stopped = placeOf(await where(page, sel, viewSel));
  await page.waitForTimeout(400);
  expect(placeOf(await where(page, sel, viewSel)), sel + ' is gone or parked when stopped').toBe(stopped);
}

const set = (page, state) => page.evaluate((s) => window.App.ui.app.store.set(s), state);

// [name, layouts it is in, the state that shows it, playhead selector, view selector, picture]
const VIEWS = [
  ['Simple Write: the roll', ['desktop', 'tablet', 'phone'], { view: 'simple', stage: 'write', part: 'tune' }, '.roll-playhead', '.roll-grid', 'simple-roll'],
  ['Simple Write: the drum grid', ['desktop', 'tablet'], { view: 'simple', stage: 'write', part: 'tune' }, '.drum-box.playing', '.drum-grid', 'simple-drums'],
  ['Simple Write: the drums part', ['phone'], { view: 'simple', stage: 'write', part: 'drums' }, '.drum-box.playing', '.drum-grid', null],
  ['Simple Write: the chord row', ['desktop', 'tablet'], { view: 'simple', stage: 'write', part: 'tune', backingOpen: true }, '.chord-playhead', '.chord-row', 'simple-chords'],
  ['Simple Write: the loop ruler', ['tablet'], { view: 'simple', stage: 'write', part: 'tune', loopSetting: true }, '.loop-ruler-playhead', '.loop-ruler', null],
  ['Simple Song: the blocks', ['desktop', 'tablet', 'phone'], { view: 'simple', stage: 'song' }, '.song-playhead', '.song-grid', 'simple-song'],
  ['Pro Write: Tracker', ['desktop', 'tablet', 'phone'], { view: 'pro', stage: 'write', proLayout: 'standard', displayMode: 'tracker' }, '.tracker-row.playing', '.body, .editor-pro', 'pro-tracker'],
  ['Pro Write: Piano roll', ['desktop', 'tablet', 'phone'], { view: 'pro', stage: 'write', proLayout: 'standard', displayMode: 'roll' }, '.proroll-playhead', '.body, .editor-pro', 'pro-roll'],
  ['Pro Write: Notation', ['desktop', 'tablet', 'phone'], { view: 'pro', stage: 'write', proLayout: 'standard', displayMode: 'notation' }, '.score-playhead', '.body, .editor-pro', 'pro-notation'],
  ['Pro Write: Tab', ['desktop', 'tablet', 'phone'], { view: 'pro', stage: 'write', proLayout: 'standard', displayMode: 'tab' }, '.score-playhead', '.body, .editor-pro', 'pro-tab'],
  ['Pro Write: Split, the score pane', ['desktop', 'tablet'], { view: 'pro', stage: 'write', proLayout: 'standard', displayMode: 'split' }, '.split .score-playhead', '.body, .editor-pro', 'pro-split'],
  ['Pro Write: Split, the tracker pane', ['desktop', 'tablet'], { view: 'pro', stage: 'write', proLayout: 'standard', displayMode: 'split' }, '.split .tracker-row.playing', '.body, .editor-pro', null],
  ['Pro Write: Classic', ['desktop', 'tablet'], { view: 'pro', stage: 'write', proLayout: 'classic', displayMode: 'tracker' }, '.tracker-row.playing', '.body, .editor-pro', 'pro-classic'],
  ['Pro Write: Timeline, the tracks', ['desktop', 'tablet'], { view: 'pro', stage: 'write', proLayout: 'timeline', displayMode: 'tracker' }, '.timeline-playhead', '.body, .editor-pro', 'pro-timeline'],
  ['Pro Write: Timeline, its roll', ['desktop', 'tablet'], { view: 'pro', stage: 'write', proLayout: 'timeline', displayMode: 'tracker' }, '.timeline-roll-playhead', '.body, .editor-pro', null],
  ['Pro: the order list', ['desktop'], { view: 'pro', stage: 'write', proLayout: 'standard', displayMode: 'tracker' }, '.order-item.playing', '.project', 'pro-order-list'],
  ['Pro Arrange', ['desktop', 'tablet', 'phone'], { view: 'pro', stage: 'arrange', proLayout: 'standard' }, '.lane-playhead', '.body, .lanes, .lane-board', 'pro-arrange'],
];

for (const [name, layouts, state, sel, viewSel, picture] of VIEWS) {
  test(name + ': a moving amber playhead while playing', async ({ page }, testInfo) => {
    const layout = await layoutOf(page);
    test.skip(!layouts.includes(layout), 'not a view of the ' + layout + ' layout');
    await set(page, state);
    // A laptop starts the Project panel as a rail: it is opened, as a user would, to see the order list.
    const expand = page.getByRole('button', { name: 'Expand project panel' });
    if (sel === '.order-item.playing' && await expand.isVisible()) await expand.click();
    // The order list's mark moves on once a position has played through (64 rows: about 16 s).
    const order = sel === '.order-item.playing';
    if (order) test.setTimeout(60000);
    await page.waitForTimeout(300);
    await proves(page, sel, viewSel, picture, testInfo, order ? 30000 : 0);
  });
}

// Follow off: the playhead stays where the user is looking; it still shows
// while the song plays the bar on screen.
test('Pro Write: with Follow off the playhead still moves where the user is looking', async ({ page }) => {
  await set(page, { view: 'pro', stage: 'write', proLayout: 'standard', displayMode: 'tracker', follow: false, position: 0 });
  await page.waitForTimeout(300);
  await proves(page, '.tracker-row.playing', '.body, .editor-pro', null, test.info());
});

// With reduced motion the playhead still moves (tokens.md).
test('with reduced motion the playhead still moves', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await set(page, { view: 'simple', stage: 'write', part: 'tune' });
  await page.waitForTimeout(300);
  await proves(page, '.roll-playhead', '.roll-grid', null, test.info());
});

// Copy a sound (Pick a note is part of it): the line runs over the strip
// while the recording, or the chip's copy of it, is heard.
test('Copy a sound: a moving amber playhead over the strip while a sound is heard', async ({ page }, testInfo) => {
  await set(page, { view: 'simple', stage: 'sounds' });
  const stage = page.locator('section.sounds');
  // The Sounds stage loads on first use: whether its make button shows is read once it is there.
  await expect(stage.locator('.make-way').first()).toBeAttached();
  // On a tablet or phone the ways to make a sound open from their own button first.
  const open = page.locator('.make-open');
  if (await open.isVisible()) await open.click();
  await stage.locator('.make-way', { hasText: 'Copy a sound' }).click();
  const long = makeWav([{ at: 0.1, hz: 220 }], 2.5);
  await stage.locator('.copy-file').setInputFiles({ name: 'long-note.wav', mimeType: 'audio/wav', buffer: long });
  for (const which of ['recording', 'ours']) {
    const play = stage.locator('.copy-play[data-play="' + which + '"]');
    await expect(play).toBeVisible();
    await play.click();
    await expect.poll(async () => (await where(page, '.copy-playhead', '.copy-strip')).length, { message: which + ': shown' }).toBe(1);
    const first = await where(page, '.copy-playhead', '.copy-strip');
    expect(first[0].amber, which + ': amber').toBe(true);
    expect(first[0].inside, which + ': inside the strip').toBe(true);
    if (which === 'recording' && testInfo.project.name === 'folder-chromium') await page.screenshot({ path: path.join(REVIEW, 'playhead-copy-a-sound.png') });
    await expect.poll(async () => placeOf(await where(page, '.copy-playhead', '.copy-strip')), { message: which + ': moves', timeout: 2000 }).not.toBe(placeOf(first));
    await expect.poll(async () => (await where(page, '.copy-playhead', '.copy-strip')).length, { message: which + ': gone when heard to the end', timeout: 5000 }).toBe(0);
  }
});

// The Samples view of a MOD import: the line runs over the wave of the sample heard.
test('Convert, Samples: a moving amber playhead over the sample heard', async ({ page }, testInfo) => {
  const layout = await layoutOf(page);
  test.skip(layout === 'phone', 'the phone Convert stage is not in this test');
  await page.evaluate(async (list) => {
    await window.App.load('mod');
    const read = window.App.formats.importMOD(new Uint8Array(list), { title: 'sunset groove' });
    read.song.importReport = window.App.ui.importReportOf('mod', 'sunset-groove.mod', read);
    window.App.ui.app.store.setSong(read.song);
  }, Array.from(demoMod()));
  await set(page, { view: 'pro', stage: 'convert' });
  await page.locator('.convert-tab[data-tab="samples"]').click();
  const row = page.locator('.convert-row[data-sample]').first();
  await row.locator('[data-play="sample"]').click();
  await expect.poll(async () => (await where(page, '.cr-playhead', '.convert-row[data-sample]')).length).toBe(1);
  const first = await where(page, '.cr-playhead', '.convert-row[data-sample]');
  expect(first[0].amber).toBe(true);
  expect(first[0].inside).toBe(true);
  if (testInfo.project.name === 'folder-chromium') await page.screenshot({ path: path.join(REVIEW, 'playhead-samples.png') });
  await expect.poll(async () => placeOf(await where(page, '.cr-playhead', '.convert-row[data-sample]')), { timeout: 2000 }).not.toBe(placeOf(first));
});
