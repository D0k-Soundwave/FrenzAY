// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-002, UIX-001, UIX-009, UIX-010, NFR-009. The app frame and the
// pattern grid (M4.1), from a folder and from a web address.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { startInPro } = require('../helpers/start-in-pro.js');
const { chooseKeys } = require('../helpers/keys-choice.js');

// These are Pro view's screens; Simple is the default for a new user.
startInPro(test);
const identity = require('../helpers/identity.js');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const app = (page) => page.getByRole('application', { name: identity.name });
const grid = (page) => page.getByRole('grid', { name: /pattern/i });
const cell = (page, row, channel) => page.locator(`#cell-${row}-${channel}`);

test('the frame has every part the boards show, each with its name', async ({ page }) => {
  await expect(app(page)).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Main menu' }).getByRole('button')).toHaveText(['File', 'Edit', 'View', 'Song', 'Pattern', 'Instrument', 'Tools', 'Help']);
  await expect(page.getByRole('toolbar', { name: 'Transport' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Workspace' }).getByRole('button')).toHaveCount(7);
  await expect(page.getByRole('complementary', { name: 'Inspector' })).toBeVisible();
  await expect(page.getByRole('complementary', { name: 'Project browser' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Bottom panel' })).toBeVisible();
  // The real frame rate of a 128K, not a round 50 (ENG-011).
  await expect(page.getByRole('contentinfo')).toContainText('AY 1.7734 MHz · 50.02 Hz');
  // The Speed readout shows the same rate, and a Pentagon's own.
  await expect(page.locator('.readout.speed .readout-value')).toHaveText('6 · 50.02Hz');
  await page.evaluate(() => window.App.ui.app.store.setSong(window.App.core.createSong({ target: { machine: 'PENTAGON' } })));
  await expect(page.locator('.readout.speed .readout-value')).toHaveText('6 · 48.83Hz');
  await page.evaluate(() => window.App.ui.app.store.setSong(window.App.core.createSong()));
  await expect(page.locator('.app-name')).toHaveText(identity.name);
  // The status bar's hint while writing in the Pro grid (help text Q.8).
  await expect(page.locator('.status-hint')).toHaveText('Notes Z–M and Q–U · A note-off · Space plays · Enter plays from here · Ctrl+Z undo');
  // No text is missing from the table: a gap would show as [its.name].
  expect(await app(page).innerText()).not.toMatch(/\[[a-z]+\.[a-z.-]+\]/);
});

test('a new song shows one empty pattern of 64 rows and three channels', async ({ page }) => {
  await expect(grid(page)).toHaveAttribute('aria-label', 'Pattern 00');
  await expect(grid(page).getByRole('row')).toHaveCount(65);              // the heading row and 64 rows
  await expect(grid(page).getByRole('columnheader')).toHaveCount(5);      // the corner, the row's own two columns, and A, B, C
  await expect(grid(page).getByRole('rowheader').nth(12)).toHaveText('0C');
  await expect(cell(page, 0, 0)).toHaveClass(/cursor/);
});

test('each band is as high as the design says, with its dividing line beside it', async ({ page }) => {
  // The full-width bar: the Keys box takes room, so a narrower window shares Octave and Step and the position drops its label.
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.evaluate(() => window.App.ui.app.store.set({ panels: { left: 'docked', right: 'docked', bottom: 'dock' } }));
  const box = async (selector) => { const b = await page.locator(selector).first().boundingBox(); return [Math.round(b.y), Math.round(b.height)]; };
  expect(await box('.menubar')).toEqual([0, 35]);            // 34 and its line
  expect(await box('.transport')).toEqual([35, 57]);         // 56 and its line
  expect(await box('.stages')).toEqual([92, 39]);            // 38 and its line
  expect(await box('.toolbar')).toEqual([131, 59]);          // 46, 6 above and below, and its line
  expect(await box('.timebar-slim-line')).toEqual([190, 28]); // the Pro strip's slim line, its own line (D0k, 14 December 2026)
  expect((await box('.tracker-head'))[0]).toBe(218);         // where the channel headings start: was 190, moved down by the slim line
  expect((await box('.status'))[1]).toBe(29);                // 28 and its line
  expect((await box('.readout.position'))[1]).toBe(42);      // 40 and its outline
  // bar.beat beside position, pattern and row in every layout (UIX-026, pro-grid.md 9.5), the
  // box as board desktop-58 draws it: was 144 (122, 10 each side, and its outline) before the bar.
  expect(Math.round((await page.locator('.readout.position').boundingBox()).width)).toBe(195);
  expect((await box('.tracker-row'))[1]).toBe(20);
});

test('the fonts that come with the app load, from a folder as from a web address, and the screen uses them', async ({ page }) => {
  const faces = [['Inter', 400], ['Inter', 500], ['Inter', 600], ['Inter', 700], ['JetBrains Mono', 400], ['JetBrains Mono', 600], ['Space Grotesk', 600], ['Space Grotesk', 700]];
  const loaded = await page.evaluate((list) => Promise.all(list.map(([family, weight]) =>
    document.fonts.load(weight + ' 13px "' + family + '"').then((got) => got.length === 1 && got[0].status === 'loaded', () => false))), faces);
  expect(loaded).toEqual(faces.map(() => true));
  const used = await page.evaluate(() => ({
    ui: getComputedStyle(document.querySelector('.menu')).fontFamily.split(',')[0],
    grid: getComputedStyle(document.querySelector('.tracker-row')).fontFamily.split(',')[0].replace(/["']/g, ''),
    name: getComputedStyle(document.querySelector('.app-name')).fontFamily.split(',')[0].replace(/["']/g, ''),
  }));
  expect(used).toEqual({ ui: 'Inter', grid: 'JetBrains Mono', name: 'Space Grotesk' });
  // Nothing was asked of the network beyond the app's own folder or address.
  const outside = await page.evaluate(() => performance.getEntriesByType('resource').map((e) => e.name)
    .filter((name) => !name.startsWith(location.href.replace(/index.html.*$/, ''))));
  expect(outside).toEqual([]);
});

test('the frame fills the window and the page never scrolls', async ({ page }) => {
  const size = await page.evaluate(() => ({
    wide: document.documentElement.scrollWidth - innerWidth,
    tall: document.documentElement.scrollHeight - innerHeight,
    status: document.querySelector('.status').getBoundingClientRect().bottom - innerHeight,
  }));
  expect(size).toEqual({ wide: 0, tall: 0, status: 0 });
});

test('the layout follows the window: panels fold on a 1366 x 768 screen', async ({ page }) => {
  const { width, height } = page.viewportSize();
  await expect(app(page)).toHaveAttribute('data-layout', 'desktop');
  const project = page.getByRole('complementary', { name: 'Project browser' });
  const folded = width < 1440;
  await expect(project).toHaveClass(folded ? /collapsed/ : /^project$/);
  expect(Math.round((await project.boundingBox()).width)).toBe(folded ? 49 : 237);       // 48 or 236, and the dividing line
  await expect(page.getByRole('region', { name: 'Bottom panel' })).toHaveClass(height < 800 ? /collapsed/ : /^dock$/);
});

test('panels fold and open by button and by Ctrl+B and Ctrl+J', async ({ page }) => {
  const project = page.getByRole('complementary', { name: 'Project browser' });
  const dock = page.getByRole('region', { name: 'Bottom panel' });
  const inspector = page.getByRole('complementary', { name: 'Inspector' });
  // Start from everything open, whatever the window's size folded.
  await page.evaluate(() => window.App.ui.app.store.set({ panels: { left: 'docked', right: 'docked', bottom: 'dock' } }));
  await expect(project).not.toHaveClass(/collapsed/);
  await project.getByRole('button', { name: 'Collapse panel' }).click();
  await expect(project).toHaveClass(/collapsed/);
  await project.getByRole('button', { name: 'Expand project panel' }).click();
  await expect(project).not.toHaveClass(/collapsed/);
  await grid(page).focus();
  await page.keyboard.press('Control+b');
  await expect(project).toHaveClass(/collapsed/);
  await page.keyboard.press('Control+j');
  await expect(dock).toHaveClass(/collapsed/);
  await dock.getByRole('button', { name: 'Expand dock' }).click();
  await expect(dock).not.toHaveClass(/collapsed/);
  await inspector.getByRole('button', { name: 'Collapse panel' }).click();
  await expect(inspector).toHaveClass(/collapsed/);
  await inspector.getByRole('button', { name: 'Expand inspector' }).click();
  await expect(inspector).not.toHaveClass(/collapsed/);
});

test('typing notes: Q writes C-5 with the instrument, the cursor steps down, A stops, Delete clears', async ({ page }) => {
  await chooseKeys(page, 'write');
  await grid(page).click();
  await cell(page, 0, 0).locator('.f-note').click();
  await page.keyboard.press('q');
  await expect(cell(page, 0, 0)).toHaveText(/^C-5\s*01/);                 // the first instrument is shown as 01
  await expect(cell(page, 1, 0)).toHaveClass(/cursor/);
  await page.keyboard.press('z');
  await expect(cell(page, 1, 0)).toHaveText(/^C-4/);
  await page.keyboard.press('a');
  await expect(cell(page, 2, 0)).toHaveText(/^R--/);
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Delete');
  await expect(cell(page, 2, 0).locator('.f-note')).toHaveClass(/empty/);
  // The song itself holds what the grid shows, and is still a valid song.
  const held = await page.evaluate(() => {
    const song = window.App.ui.app.store.state.song;
    // Each naming its instrument by `sample` (core.cellBySample: the song lists its instruments, FMT-033).
    return { cells: song.patterns[0].channels['1A'].slice(0, 3).map((c) => window.App.core.cellBySample(song, c)), ok: window.App.core.validateSong(song).ok };
  });
  expect(held).toEqual({ cells: [{ note: 72, sample: 0 }, { note: 60, sample: 0 }, null], ok: true });
  // bar.beat before it in every layout (pro-grid.md 9.5).
  await expect(page.locator('.readout-value').first()).toHaveText('Bar 1.1  00 · P00 · 02');
});

test('the cursor moves with the arrow keys and Tab, and the inspector follows it', async ({ page }) => {
  await chooseKeys(page, 'write');
  await grid(page).focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Tab');
  await expect(cell(page, 2, 1)).toHaveClass(/cursor/);
  await expect(grid(page)).toHaveAttribute('aria-activedescendant', 'cell-2-1');
  await expect(page.getByRole('complementary', { name: 'Inspector' })).toContainText('Row 02 · channel B');
  await page.keyboard.press('ArrowRight');
  await expect(cell(page, 2, 1).locator('.f-instrument')).toHaveClass(/at/);
  // On past the envelope and the ornament to the volume.
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('c');
  await expect(cell(page, 2, 1).locator('.f-volume')).toHaveText('C');
  await expect(page.getByRole('complementary', { name: 'Inspector' })).toContainText('C (12)');
  await page.keyboard.press('End');
  await expect(cell(page, 63, 1)).toHaveClass(/cursor/);
  await expect(cell(page, 63, 1)).toBeInViewport();
  // Tab from the last channel leaves the grid: the keyboard is never trapped.
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement.getAttribute('role'))).not.toBe('grid');
});

test('with Try out chosen, typing changes nothing', async ({ page }) => {
  await chooseKeys(page, 'write');
  await chooseKeys(page, 'try');
  await expect(page.getByRole('radio', { name: 'Try out' })).toHaveAttribute('aria-checked', 'true');
  await grid(page).focus();
  await page.keyboard.press('q');
  await expect(cell(page, 0, 0).locator('.f-note')).toHaveClass(/empty/);
  await expect(cell(page, 0, 0)).toHaveClass(/cursor/);
});

test('columns can be hidden, and the theme changes from the status bar', async ({ page }) => {
  const volumes = page.getByRole('button', { name: 'Volumes' });
  await expect(volumes).toHaveAttribute('aria-pressed', 'true');
  await volumes.click();
  await expect(volumes).toHaveAttribute('aria-pressed', 'false');
  await expect(cell(page, 0, 0).locator('.f-volume')).toBeHidden();
  await expect(cell(page, 0, 0).locator('.f-note')).toBeVisible();
  const colour = () => page.evaluate(() => getComputedStyle(document.getElementById('app')).backgroundColor);
  expect(await colour()).toBe('rgb(18, 20, 24)');
  for (const [name, theme, background] of [['Dark', 'light', 'rgb(244, 242, 238)'], ['Light', 'contrast', 'rgb(0, 0, 0)'], ['High contrast', 'retro', 'rgb(0, 0, 0)'], ['Retro', 'dark', 'rgb(18, 20, 24)']]) {
    await page.getByRole('button', { name: 'Theme: ' + name }).click();
    await expect(app(page)).toHaveAttribute('data-theme', theme);
    expect(await colour()).toBe(background);
  }
});

test('nothing that can be pressed is smaller than 28 px, and no text is cut off', async ({ page }) => {
  const found = await page.evaluate(() => {
    const small = [...document.querySelectorAll('#app button, #app input')]
      .map((el) => [el, (el.closest('label') || el).getBoundingClientRect()])
      .filter(([, r]) => r.width > 0 && Math.min(r.width, r.height) < 28)
      .map(([el, r]) => `${el.getAttribute('aria-label') || el.textContent.trim()} ${Math.round(r.width)}x${Math.round(r.height)}`);
    const clipped = [...document.querySelectorAll('#app button, #app span')]
      .filter((el) => {
        const cs = getComputedStyle(el);
        return el.children.length === 0 && el.textContent.trim() && el.scrollWidth > el.clientWidth + 1
          && cs.textOverflow !== 'ellipsis' && cs.overflow !== 'visible';
      })
      .map((el) => el.textContent.trim());
    return { small, clipped };
  });
  expect(found).toEqual({ small: [], clipped: [] });
});
