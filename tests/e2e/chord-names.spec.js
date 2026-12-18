// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NOT-004; roadmap M4.9. Board desktop-15-notation; help text AZ.
// Chord names over the score in a real browser: the chord track's names in
// the score's own colour; for a song without a chord track, names guessed
// from the notes, in italic and the muted text colour, with the hover
// words; Guess chord names in the Score card turns the guesses off (on
// when the app starts); print keeps the same marking, grey on the paper.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { startInPro } = require('../helpers/start-in-pro.js');

startInPro(test);

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
});
test.afterEach(async ({}, testInfo) => {
  expect(testInfo.errors_, 'errors on the page').toEqual([]);
});

// A song of two 32-row blocks in cells with no chord track: an A minor bar,
// then an F major bar, then C major, then G major, a held chord on A and B
// and the root low on C.
async function openSong(page) {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => {
    window.__prints = 0;
    window.print = () => { window.__prints++; };
    const App = window.App;
    const song = App.core.createSong({ rows: 32, speed: 6 });
    song.title = 'Chord names test';
    song.key = { fifths: 0, mode: 'minor' };
    song.patterns.push(JSON.parse(JSON.stringify(song.patterns[0])));
    song.positions = [0, 1];
    const bars = [[69, 72, 45], [69, 72, 41], [67, 72, 48], [67, 71, 43]];
    song.patterns.forEach((p, pi) => {
      [0, 16].forEach((r, k) => {
        const b = bars[pi * 2 + k];
        p.channels['1A'][r] = { note: b[0], sample: 0 };
        p.channels['1B'][r] = { note: b[1], sample: 0 };
        p.channels['1C'][r] = { note: b[2], sample: 0 };
      });
    });
    App.ui.app.store.setSong(song);
    App.ui.app.store.set({ position: 0, row: 0, channel: 0, start: false, view: 'pro', displayMode: 'notation' });
  });
  await expect(page.locator('.score-host svg')).toBeVisible();
}

// Each drawn chord name: its text, whether marked as a guess, its style.
const names = (page, root) => page.evaluate((sel) => Array.from(document.querySelectorAll(sel + ' .vf-chord-symbol')).map((g) => {
  const text = g.querySelector('text');
  const cs = getComputedStyle(text);
  return { name: text.textContent, guessed: g.classList.contains('chord-guessed'), italic: cs.fontStyle, fill: cs.fill, help: g.getAttribute('data-help'), values: g.getAttribute('data-help-values'), svgTitle: g.querySelector('title') !== null };
}), root);
const muted = (page) => page.evaluate(() => {
  const probe = document.createElement('span');
  probe.style.color = 'var(--text-muted)';
  document.querySelector('.notation-view').appendChild(probe);
  const c = getComputedStyle(probe).color;
  probe.remove();
  return c;
});

test('a song without a chord track: each bar\'s chord guessed, in italic and the muted colour, with the hover card, the name over a sentence; the Score card turns them off', async ({ page }) => {
  await openSong(page);
  const list = await names(page, '.score-host');
  expect(list.map((x) => x.name)).toEqual(['Am', 'F', 'C', 'G']);
  const grey = await muted(page);
  list.forEach((x) => {
    expect(x.guessed).toBe(true);
    expect(x.italic).toBe('italic');
    expect(x.fill).toBe(grey);
    expect(x.help).toBe('notation.chord-guessed');
    expect(x.svgTitle).toBe(false);
  });
  // The app's own card, not the browser's tip: the name over the sentence.
  await page.locator('.score-host .chord-guessed').first().hover();
  await expect(page.locator('#help-card .help-title')).toHaveText('Am');
  await expect(page.locator('#help-card')).toContainText('A guess from the notes in this bar. Set your own on the chord track.');
  const tick = page.locator('.inspector .notation-score').getByLabel('Guess chord names');
  await expect(tick).toBeChecked();
  await tick.uncheck();
  await expect(page.locator('.score-host .vf-chord-symbol')).toHaveCount(0);
  await tick.check();
  await expect(page.locator('.score-host .vf-chord-symbol')).toHaveCount(4);
});

test('a chord track\'s names win: drawn as written, upright in the score\'s own colour, never guessed, the setting off or on', async ({ page }) => {
  await openSong(page);
  // A chord track on the first block only: its two bars show it; the second block is guessed.
  await page.evaluate(() => {
    const store = window.App.ui.app.store;
    const song = JSON.parse(JSON.stringify(store.state.song));
    song.patterns[0].chords = [{ bar: 0, root: 2, quality: 'minor' }, { bar: 1, root: 4, quality: 'major' }];
    store.setSong(song);
    store.set({ displayMode: 'notation' });
  });
  await expect.poll(async () => (await names(page, '.score-host')).map((x) => x.name + (x.guessed ? '?' : ''))).toEqual(['Dm', 'E', 'C?', 'G?']);
  const written = (await names(page, '.score-host')).slice(0, 2);
  const grey = await muted(page);
  written.forEach((x) => {
    expect(x.italic).toBe('normal');
    expect(x.fill).not.toBe(grey);
    expect(x.help).toBe('notation.chord-symbol');
    expect(x.svgTitle).toBe(false);
  });
  await page.locator('.inspector .notation-score').getByLabel('Guess chord names').uncheck();
  await expect.poll(async () => (await names(page, '.score-host')).map((x) => x.name)).toEqual(['Dm', 'E']);
});

test('print and PDF: guessed names keep their marking, italic and grey on the paper, with no hover card', async ({ page }) => {
  await openSong(page);
  await page.keyboard.press('Control+p');
  await expect.poll(() => page.evaluate(() => window.__prints)).toBeGreaterThan(0);
  const list = await names(page, '.print-sheet');
  expect(list.map((x) => x.name)).toEqual(['Am', 'F', 'C', 'G']);
  list.forEach((x) => {
    expect(x.guessed).toBe(true);
    expect(x.italic).toBe('italic');
    expect(x.fill).toBe('rgb(102, 102, 102)');
    expect(x.help).toBe(null);
    expect(x.svgTitle).toBe(false);
  });
});

test('a flat or sharp chord name is spelt with the chord track signs, written or guessed', async ({ page }) => {
  await openSong(page);
  await page.evaluate(() => {
    const store = window.App.ui.app.store;
    const song = JSON.parse(JSON.stringify(store.state.song));
    song.key = { fifths: -1, mode: 'major' };
    song.patterns[0].chords = [{ bar: 0, root: 10, quality: 'major' }];
    song.patterns[1].channels = window.App.core.songChips.cellsFrom(window.App.core.positionCells(song.patterns[1]).map((c) => c.map(() => null)));
    [0, 16].forEach((r) => { song.patterns[1].channels['1A'][r] = { note: 70, sample: 0 }; song.patterns[1].channels['1B'][r] = { note: 74, sample: 0 }; song.patterns[1].channels['1C'][r] = { note: 77, sample: 0 }; });
    store.setSong(song);
    store.set({ displayMode: 'notation' });
  });
  await expect.poll(async () => (await names(page, '.score-host')).map((x) => x.name + (x.guessed ? '?' : ''))).toEqual(['B♭', 'B♭?', 'B♭?']);
});
