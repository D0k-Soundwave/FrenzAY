// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: BGN-021, UIX-006, NFR-008, QAL-001. The "How songs work" guide under Help: each of its seven pages opens, every
// example on them plays and opens in the editor, command search finds each page by its title and by a word from its
// text, and a page opens from its own search row. No console error, warning or Issues entry on any of it (the shared
// page watcher).
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { startInPro } = require('../helpers/start-in-pro.js');

startInPro(test);

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const TOPICS = [
  ['notes', 'Notes and scales', 4], ['rhythm', 'Rhythm and beats', 4], ['chords', 'Chords and how they fit together', 4], ['bass', 'Bass lines', 5],
  ['melody', 'Writing a melody', 4], ['structure', 'Song structure: intro, verse, chorus and the rest', 4], ['channels', 'Getting more from three channels', 4]
];
const nav = (page) => page.getByRole('navigation', { name: 'Main menu' });
const guide = (page) => page.getByRole('dialog', { name: 'How songs work' });
const run = (page, fn, arg) => page.evaluate(fn, arg);
async function openGuide(page) {
  await nav(page).getByRole('button', { name: 'Help', exact: true }).click();
  await page.getByRole('menu', { name: 'Help', exact: true }).getByRole('menuitem', { name: 'How songs work', exact: true }).click();
  await expect(guide(page)).toBeVisible();
}
const playing = (page) => run(page, () => !!window.App.ui.app.store.state.playing);

test('Help, How songs work opens on the first page; each of the seven pages opens from its button, in order', async ({ page }) => {
  await openGuide(page);
  const buttons = guide(page).locator('.guide-page-button');
  await expect(buttons).toHaveText(TOPICS.map((t) => t[1]));
  await expect(guide(page).locator('.guide-title')).toHaveText('Notes and scales');
  for (const [topic, title, examples] of TOPICS) {
    await buttons.filter({ hasText: title }).click();
    await expect(guide(page).locator('.guide-title')).toHaveText(title);
    await expect(guide(page).locator('.guide-page-button[aria-current="page"]')).toHaveText(title);
    await expect(guide(page).locator('.guide-example')).toHaveCount(examples);
    expect(await guide(page).locator('.guide-text').count(), topic).toBeGreaterThan(1);
    expect(await run(page, () => document.querySelector('.guide-page').textContent), topic).not.toContain('[guide.');
  }
  await page.keyboard.press('Escape');
  await expect(guide(page)).toHaveCount(0);
});

for (const [, title, examples] of TOPICS) {
  test(`every example on "${title}" plays, stops and opens in the editor`, async ({ page }) => {
    await openGuide(page);
    await guide(page).locator('.guide-page-button', { hasText: title }).click();
    await expect(guide(page).locator('.guide-example')).toHaveCount(examples);
    for (let i = 0; i < examples; i++) {
      const example = guide(page).locator('.guide-example').nth(i);
      const id = await example.getAttribute('data-example');
      // Play: it sounds, the button says Stop, and a second press stops it.
      await example.getByRole('button', { name: 'Play', exact: true }).click();
      await expect.poll(() => playing(page), { message: id + ' plays' }).toBe(true);
      await expect(example.getByRole('button', { name: 'Stop', exact: true })).toBeVisible();
      await example.getByRole('button', { name: 'Stop', exact: true }).click();
      await expect.poll(() => playing(page), { message: id + ' stops' }).toBe(false);
    }
    // Open: the last example opens in the editor with its notes, and the guide closes.
    const last = guide(page).locator('.guide-example').nth(examples - 1);
    const name = await run(page, (id) => window.App.ui.guideModel.nameOf(window.App.ui.guideModel.example(id)), await last.getAttribute('data-example'));
    await last.getByRole('button', { name: 'Open in the editor', exact: true }).click();
    await expect(guide(page)).toHaveCount(0);
    await expect.poll(() => run(page, () => window.App.ui.app.store.state.song.title)).toBe(name);
    const notes = await run(page, () => window.App.ui.app.store.state.song.patterns.reduce((n, p) => n + Object.keys(p.parts || {}).reduce((m, k) => m + (p.parts[k] || []).length, 0), 0));
    expect(notes).toBeGreaterThan(0);
  });
}

test('every example of every page opens as a song the editor keeps', async ({ page }) => {
  test.setTimeout(240000);
  await openGuide(page);
  const ids = await run(page, () => window.App.ui.guideData.examples.map((e) => e.id));
  expect(ids.length).toBe(29);
  await page.keyboard.press('Escape');
  for (const id of ids) {
    const topic = id.split('.')[0];
    const title = TOPICS.filter((t) => t[0] === topic)[0][1];
    await openGuide(page);
    await guide(page).locator('.guide-page-button', { hasText: title }).click();
    await guide(page).locator(`.guide-example[data-example="${id}"]`).getByRole('button', { name: 'Open in the editor', exact: true }).click();
    await expect(guide(page)).toHaveCount(0);
    const made = await run(page, (x) => ({ title: window.App.ui.app.store.state.song.title, want: window.App.ui.guideModel.nameOf(window.App.ui.guideModel.example(x)) }), id);
    expect(made.title, id).toBe(made.want);
  }
});

test('command search finds each page by its title and by a word from its text, and opens it', async ({ page }) => {
  const box = page.getByRole('dialog', { name: 'Search commands' });
  const probe = { notes: 'pentatonic', rhythm: 'shuffle', chords: 'progression', bass: 'walking', melody: 'hum', structure: 'breakdown', channels: 'hiss' };
  for (const [topic, title] of TOPICS) {
    for (const query of [title, probe[topic]]) {
      await page.keyboard.press('Control+k');
      await expect(box).toBeVisible();
      await box.getByRole('combobox').fill(query);
      const row = box.getByRole('option').filter({ hasText: title });
      await expect(row.first(), `${query} finds ${title}`).toBeVisible();
      if (query === title) {
        await expect(box.getByRole('option').first()).toContainText(title);
        await page.keyboard.press('Enter');
        await expect(guide(page)).toBeVisible();
        await expect(guide(page).locator('.guide-title')).toHaveText(title);
        await page.keyboard.press('Escape');
        await expect(guide(page)).toHaveCount(0);
      } else {
        await page.keyboard.press('Escape');
        await expect(box).toHaveCount(0);
      }
    }
  }
});

test('the guide loads on first use only', async ({ page }) => {
  expect(await run(page, () => window.App.loaded('guide'))).toBe(false);
  await openGuide(page);
  expect(await run(page, () => window.App.loaded('guide'))).toBe(true);
});

test('the guide at 1024 by 768 keeps its pages and buttons inside the window', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await openGuide(page);
  const box = await guide(page).locator('.dialog').boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(1024);
  expect(box.y + box.height).toBeLessThanOrEqual(768);
  await expect(guide(page).getByRole('button', { name: 'Close' })).toBeVisible();
});

test('the guide saves its pictures', async ({ page }) => {
  test.skip(!process.env.GUIDE_PICTURES, 'pictures are taken on request');
  const fs = require('node:fs');
  const dir = process.env.GUIDE_PICTURES;
  fs.mkdirSync(dir, { recursive: true });
  await page.setViewportSize({ width: 1440, height: 900 });
  await openGuide(page);
  await page.screenshot({ path: `${dir}/cod885b-notes-1440x900.png` });
  await guide(page).locator('.guide-page-button', { hasText: 'Song structure' }).click();
  await page.screenshot({ path: `${dir}/cod885b-structure-1440x900.png` });
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.screenshot({ path: `${dir}/cod885b-touch-1024x768.png` });
});
