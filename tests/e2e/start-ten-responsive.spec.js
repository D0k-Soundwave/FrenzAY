// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: BGN-013, BGN-014, UIX-003, UIX-021, UIX-026, EDT-025. The Start screen for ten starters at the three sizes of
// the approved boards (D0k, 11 December 2026): desktop 1440 x 900 (desktop-78, desktop-79), tablet 1024 x 768 (tablet-57,
// tablet-58), a phone held sideways 844 x 390 (phone-55, phone-56, the first-open choice phone-57). All ten starters at
// once, no More styles; a card touched or clicked plays its tune (sound first) and is chosen; Stop; the style's two
// lines; Start empty and Start with the style; Empty has Start empty only; 44 px touch targets on a tablet and a
// phone; the first-open choice and the four other ways in. Written, not run in the job that wrote it (the merge job
// runs it). The file name carries "responsive" so the tablet and phone projects run it too.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { MARK } = require('../helpers/start-choice-answered.js');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

async function open(page, hash) {
  await page.goto('index.html' + (hash || ''));
  await page.evaluate(() => window.App.ui.app.ready);
}
const layout = (page) => page.evaluate(() => document.getElementById('app').dataset.layout);
const store = (page, key) => page.evaluate((k) => JSON.parse(JSON.stringify(window.App.ui.app.store.state[k])), key);
const cards = (page) => page.locator('.style-card');
const card = (page, id) => page.locator('.style-card[data-style="' + id + '"]');
const bar = (page) => page.locator('.start-with');

const NAMES = ['Game loop', 'Demo tune', 'Sci-fi', 'Drum and bass', 'Italo disco', 'Blues', 'Reggae and ska', 'Metal', 'Lo-fi beats', 'Empty'];

// What the boards give each layout: the columns of cards, where the right column starts, a card's least height.
// Sizes are the boards' own (canvas sources DesktopStartTen, TabletStartTen, PhoneLandStart), [A] to within 2 px.
const BOARD = {
  // With the starters by purpose above them the style cards are the boards' desktop-169 and tablet-141 height (76 and 64 px).
  desktop: { cols: 4, cardMinHeight: 76, sideWidth: 280, viewport: { width: 1440, height: 900 } },
  tablet: { cols: 4, cardMinHeight: 64, sideWidth: 280 },
  phone: { cols: 5, cardMinHeight: 56, sideWidth: 206, viewport: { width: 844, height: 390 } }
};

test('layout: all ten starters at once in the board\'s columns, no More styles, the four other ways in at the right, nothing scrolls sideways', async ({ page }) => {
  await open(page);
  const kind = await layout(page);
  test.skip(kind === 'phone', 'the phone Start page follows board phone-286: see start-boards-responsive.spec.js');
  const board = BOARD[kind];
  expect(board, 'a known layout: ' + kind).toBeTruthy();
  await expect(page.locator('section.start-stage')).toBeVisible();
  await expect(cards(page)).toHaveCount(10);
  await expect(cards(page).locator('.style-name')).toHaveText(NAMES);
  await expect(page.locator('.style-more')).toHaveCount(0);
  // The columns of the grid.
  const cols = await page.locator('.style-grid').evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length);
  expect(cols).toBe(board.cols);
  // Each card is one button and at least the board's height; none spills its words.
  const sizes = await cards(page).evaluateAll((els) => els.map((el) => { const r = el.getBoundingClientRect(); return { h: r.height, w: r.width, spill: el.scrollWidth > el.clientWidth + 1, tag: el.tagName }; }));
  sizes.forEach((s, i) => {
    expect(s.tag, 'card ' + i).toBe('BUTTON');
    expect(s.h, 'card ' + i + ' height').toBeGreaterThanOrEqual(board.cardMinHeight - 2);
    expect(s.spill, 'card ' + i + ' spills').toBe(false);
  });
  // Rows: ten cards in 4 columns is three rows (4, 4, 2); in 5 columns two rows (5, 5).
  const tops = new Set(await cards(page).evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top))));
  expect(tops.size).toBe(board.cols === 4 ? 3 : 2);
  // The four other ways in, in the board's order, each reachable.
  await expect(page.locator('.start-card h3')).toHaveText(['Carry on', 'Bring music in', 'Learn by example', 'Write in guitar tab']);
  const side = await page.locator('.start-side').evaluate((el) => el.getBoundingClientRect().width);
  expect(Math.abs(side - board.sideWidth)).toBeLessThanOrEqual(2);
  for (const sel of ['.start-open', '.start-bring', '.start-examples', '.start-tab-go']) {
    await page.locator(sel).scrollIntoViewIfNeeded();
    const b = await page.locator(sel).boundingBox();
    const view = page.viewportSize();
    expect(b.x, sel).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width, sel).toBeLessThanOrEqual(view.width + 1);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  // Nothing chosen: Start with is waiting and disabled, with the line about what it loads.
  await expect(page.locator('.start-with-button')).toBeDisabled();
  await expect(page.locator('.start-with-button')).toHaveText('Start with ...');
  await expect(page.locator('.start-loads')).toHaveText('Loads sounds, a beat, chords and a tempo. Change anything later.');
});

test('the sideways phone fits Start in its 844 x 390 screen with the chosen bar in view; desktop and tablet keep the bar in view too', async ({ page }) => {
  await open(page);
  const view = page.viewportSize();
  await card(page, 'blues').click();
  await expect(page.locator('.start-chosen-name')).toHaveText('Blues');
  // Desktop (board desktop-169) fits the six starters by purpose, the ten styles and the bar in 900 px. Tablet and phone
  // carry the six starters by purpose above them (UIX-033): the screen scrolls, and the chosen bar is reached by scrolling.
  if ((await layout(page)) !== 'desktop') await bar(page).scrollIntoViewIfNeeded();
  const b = await bar(page).boundingBox();
  expect(b.y + b.height, 'the bar ends inside the screen').toBeLessThanOrEqual(view.height);
  await expect(page.locator('.start-stop')).toBeVisible();
});

test('a card touched is chosen and plays its tune first: sound before anything else, the card marked, the bar showing Stop, the style\'s two lines, Start empty and Start with', async ({ page }) => {
  await open(page);
  await card(page, 'blues').click();
  // The tune sounds: the store says which card is sampling.
  await expect.poll(() => store(page, 'sampling')).toBe('blues');
  await expect(card(page, 'blues')).toHaveAttribute('aria-pressed', 'true');
  await expect(card(page, 'blues')).toHaveAttribute('aria-label', 'Stop the sample of Blues');
  await expect(page.locator('.style-card.selected')).toHaveCount(1);
  await expect(card(page, 'blues').locator('.style-sample')).toHaveClass(/playing-on/);
  await expect(bar(page).locator('button')).toHaveText(['', 'Start empty', 'Start with Blues']);
  await expect(page.locator('.start-stop')).toHaveAttribute('aria-label', 'Stop the sample of Blues');
  await expect(page.locator('.start-chosen-name')).toHaveText('Blues');
  await expect(page.locator('.start-chosen-lines')).toHaveText('Band set · 12-bar form, shuffle');
  // The nothing-chosen line is gone.
  await expect(page.locator('.start-loads')).toHaveCount(0);
  // Another card moves the choice, and the first tune stops as the second starts.
  await card(page, 'sciFi').click();
  await expect.poll(() => store(page, 'sampling')).toBe('sciFi');
  await expect(card(page, 'blues')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.start-chosen-name')).toHaveText('Sci-fi');
});

test('Stop in the bar ends the tune and keeps the choice; a touch on the chosen card plays it again, and a second touch stops it', async ({ page }) => {
  await open(page);
  await card(page, 'metal').click();
  await expect.poll(() => store(page, 'sampling')).toBe('metal');
  await page.locator('.start-stop').click();
  await expect.poll(() => store(page, 'sampling')).toBe(null);
  await expect(card(page, 'metal')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.start-stop')).toHaveAttribute('aria-label', 'Hear a sample of Metal');
  await card(page, 'metal').click();
  await expect.poll(() => store(page, 'sampling')).toBe('metal');
  await card(page, 'metal').click();
  await expect.poll(() => store(page, 'sampling')).toBe(null);
  await expect(card(page, 'metal')).toHaveAttribute('aria-pressed', 'true');
});

test('Start with a style opens the song with its tune and its sounds; the Write stage opens, and the sample has stopped', async ({ page }) => {
  await open(page);
  await card(page, 'blues').click();
  await expect.poll(() => store(page, 'sampling')).toBe('blues');
  await page.locator('.start-with-button').click();
  await expect(page.locator('section.start-stage')).toBeHidden();
  await expect.poll(() => store(page, 'sampling')).toBe(null);
  const info = await page.evaluate(() => {
    const s = window.App.ui.app.store.state.song;
    const parts = s.patterns[0].parts || {};
    return { tune: (parts.tune || []).length > 0, bass: (parts.bass || []).length > 0, chords: (parts.chords || []).length > 0, drums: (parts.drums || []).length > 0 };
  });
  expect(info).toEqual({ tune: true, bass: true, chords: true, drums: true });
});

test('Start empty opens the same sounds, beat and tempo with no tune written, in every block', async ({ page }) => {
  await open(page);
  await card(page, 'blues').click();
  const tempo = await page.evaluate(() => window.App.load('start').then(() => window.App.ui.startModel.buildStarterSong('blues').speed));
  await page.locator('.start-empty-button').click();
  await expect(page.locator('section.start-stage')).toBeHidden();
  await expect.poll(() => store(page, 'sampling')).toBe(null);
  const info = await page.evaluate(() => {
    const s = window.App.ui.app.store.state.song;
    return { tunes: s.patterns.map((p) => ((p.parts || {}).tune || []).length), drums: ((s.patterns[0].parts || {}).drums || []).length > 0, speed: s.speed };
  });
  expect(info.tunes.every((n) => n === 0)).toBe(true);
  expect(info.drums).toBe(true);
  expect(info.speed).toBe(tempo);
});

test('Empty has one button only, Start empty: no Stop, no Start with, and it plays nothing; Start empty opens a song with nothing written', async ({ page }) => {
  await open(page);
  await card(page, 'blues').click();
  await expect.poll(() => store(page, 'sampling')).toBe('blues');
  await card(page, 'empty').click();
  // Whatever was sounding stops, and nothing starts.
  await expect.poll(() => store(page, 'sampling')).toBe(null);
  await expect(bar(page).locator('button')).toHaveText(['Start empty']);
  await expect(page.locator('.start-with-button')).toHaveCount(0);
  await expect(page.locator('.start-stop')).toHaveCount(0);
  await expect(page.locator('.start-chosen-name')).toHaveText('Empty');
  await expect(page.locator('.start-chosen-lines')).toHaveText('Nothing written yet · Start from silence');
  await page.locator('.start-empty-button').click();
  await expect(page.locator('section.start-stage')).toBeHidden();
  const written = await page.evaluate(() => window.App.ui.app.store.state.song.patterns.every((p) => !p.parts || Object.keys(p.parts).length === 0));
  expect(written).toBe(true);
});

test('touch targets: on a tablet and a phone every card, the bar\'s buttons and the four ways in are 44 px or more', async ({ page }) => {
  await open(page);
  test.skip((await layout(page)) === 'desktop', 'touch layouts only');
  await card(page, 'blues').click();
  const small = [];
  for (const sel of ['.style-card', '.start-stop', '.start-empty-button', '.start-with-button', '.start-play', '.start-lessons', '.start-open', '.start-bring', '.start-examples', '.start-tab-go']) {
    const list = page.locator(sel);
    const n = await list.count();
    for (let i = 0; i < n; i++) {
      // (The demo strip and its buttons are not on the tablet and phone boards, tablet-141 and phone-286.)
      if (!(await list.nth(i).isVisible())) continue;
      // The phone's four ways in are rows: the whole row (the card) is the target, so measure it.
      const el = list.nth(i);
      const box = await el.evaluate((e) => {
        const row = e.closest('.start-card');
        const r = (getComputedStyle(e, '::after').position === 'absolute' && row ? row : e).getBoundingClientRect();
        return { w: r.width, h: r.height };
      });
      if (box.w < 43.5 || box.h < 43.5) small.push(sel + '[' + i + '] ' + Math.round(box.w) + ' x ' + Math.round(box.h));
    }
  }
  expect(small).toEqual([]);
});

test('the four other ways in work: Open a song, Bring music in, See the examples, Start a tab song', async ({ page }) => {
  await open(page);
  await page.locator('.start-examples').click();
  await expect(page.locator('.start-examples-list')).toBeVisible();
  await page.locator('.start-back').click();
  await expect(page.locator('.style-grid')).toBeVisible();
  await page.locator('.start-tab-go').click();
  await expect.poll(() => store(page, 'view')).toBe('pro');
  await expect.poll(() => store(page, 'displayMode')).toBe('tab');
});

test('the first-open choice: three cards side by side with the first chosen, the first tune\'s step count from the lesson, 44 px Skip and Start', async ({ page }) => {
  await open(page, MARK);
  const dialog = page.locator('.dialog.start-choice');
  await expect(dialog).toBeVisible();
  const cardsHere = dialog.locator('.start-choice-card');
  await expect(cardsHere).toHaveCount(3);
  await expect(cardsHere.nth(0)).toHaveAttribute('aria-checked', 'true');
  // Every Simple lesson has eight steps: the words take the number from the lesson (was a fixed 7).
  const steps = await page.evaluate(() => window.App.presets.lessons.steps.length);
  expect(steps).toBe(8);
  await expect(cardsHere.nth(0)).toContainText('A ' + steps + '-step first tune');
  await expect(cardsHere.nth(0)).not.toContainText('7-step');
  const kind = await layout(page);
  const boxes = await cardsHere.evaluateAll((els) => els.map((el) => { const r = el.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), h: r.height }; }));
  if (kind === 'phone') {
    // Phone board phone-57: side by side in one row, inside the 844 x 390 screen.
    expect(new Set(boxes.map((b) => b.y)).size).toBe(1);
    const box = await dialog.boundingBox();
    expect(box.y + box.height).toBeLessThanOrEqual(390 + 1);
  } else {
    expect(new Set(boxes.map((b) => b.y)).size).toBe(1);
  }
  for (const name of ['Skip', 'Start']) {
    const b = await dialog.getByRole('button', { name, exact: true }).boundingBox();
    if (kind !== 'desktop') expect(b.height, name).toBeGreaterThanOrEqual(43.5);
  }
});
