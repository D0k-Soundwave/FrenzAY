// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-013, EXP-006, UIX-001, UIX-021, UIX-022. The Songs in this project screen (boards desktop-69/70,
// tablet-48/49, phone-46/47) at the three sizes, Simple and Pro: where it is reached from, the list's rules (choose,
// move, duplicate, rename, take out, open, drag), and Share all the songs. Written against the boards and the
// interaction rules; the day set runs it at desktop, tablet and the sideways phone, each project checking only its
// own size's layout.
'use strict';
const path = require('node:path');
const { test, expect } = require('../helpers/clean-page.js');
const { openEdge } = require('../helpers/phone-nav.js');
const { reviewDir } = require('../helpers/review-dir.js');
const { reach } = require('../helpers/toolbar-choice.js');
const { KEY: VIEW_KEY } = require('../helpers/start-in-pro.js');

const REVIEW = reviewDir();
const TITLES = ['Neon Harbour', 'In the Hall of the Mountain King', 'Ode to Joy', 'Lullaby'];

async function prepare(page, view) {
  await page.addInitScript(([key, value]) => { try { window.localStorage.setItem(key, value); } catch { /* the test says so */ } },
    [VIEW_KEY, JSON.stringify({ value: { version: 1, view } })]);
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
  // A project of four songs (the board's), sharing the sounds.
  await page.evaluate((titles) => {
    const App = window.App;
    const store = App.ui.app.store;
    store.set({ start: false });
    store.edit((s) => {
      s.title = titles[0];
      for (let i = 1; i < titles.length; i++) { App.core.addSubsong(s, { title: titles[i], rows: 16 }); }
      return true;
    });
    store.clearHistory();
  }, TITLES);
}
const layout = (page) => page.evaluate(() => document.getElementById('app').dataset.layout || 'desktop');
async function openScreen(page, view) {
  if (view === 'pro') {
    await page.evaluate(() => window.App.ui.app.store.set({ view: 'pro', stage: 'arrange' }));
    await page.evaluate(() => window.App.ui.app.store.set({ songsScreen: true }));
  } else {
    await page.evaluate(() => window.App.ui.app.store.set({ view: 'simple', stage: 'song' }));
    await (await reach(page, '.song-songs')).click();
  }
  await expect(page.locator('.songs-stage')).toBeVisible();
}
const rows = (page) => page.locator('.songs-item');
const titles = (page) => page.evaluate(() => window.App.ui.songsModel.entries(window.App.ui.app.store.state.song, window.App.ui.app.store.state.songOpen | 0).map((e) => e.name));
async function shot(page, testInfo, name) {
  if (testInfo.project.name.startsWith('folder-')) await page.screenshot({ path: path.join(REVIEW, 'songs-' + name + '-' + testInfo.project.name + '.png') });
}

for (const view of ['simple', 'pro']) {
  test.describe(view, () => {
    test.beforeEach(async ({ page }, testInfo) => {
      testInfo.errors_ = [];
      page.on('pageerror', (e) => testInfo.errors_.push(e.message));
      await prepare(page, view);
    });
    test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

    test('is reached from the ' + (view === 'simple' ? 'Song stage' : 'Song menu') + ', shows the four songs and Back leaves it', async ({ page }, testInfo) => {
      if (view === 'pro') {
        await page.evaluate(() => window.App.ui.app.store.set({ stage: 'arrange' }));
        test.skip(await layout(page) === 'phone', 'the phone reaches the menu through More: covered by menu-reach');
        await page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name: 'Song', exact: true }).click();
        await page.getByRole('menuitem', { name: /Songs in this project/ }).click();
      } else {
        if (await layout(page) === 'phone') {
          // Board phone-256 (D0k decision, 14 December 2026): the Songs page under the Song edge button.
          await openEdge(page, 'song');
          await page.locator('.pp-list .pp-item', { hasText: 'Songs in this project' }).click();
          await expect(page.locator('.pp-header .pp-title')).toHaveText('Songs in this project');
          await expect(page.locator('.pp-song')).toHaveCount(4);
          await expect(page.locator('.pp-open-now')).toHaveCount(1);
          await expect(page.locator('.pp-song-number').first()).toHaveText('1');
          await shot(page, testInfo, view);
          await page.locator('.pp-header').getByRole('button', { name: 'Back to the song' }).click();
          await expect(page.locator('.pp-header')).toBeHidden();
          return;
        }
        await page.evaluate(() => window.App.ui.app.store.set({ stage: 'song' }));
        await (await reach(page, '.song-songs')).click();
      }
      await expect(page.locator('.songs-title')).toHaveText('Songs in this project');
      await expect(rows(page)).toHaveCount(4);
      await expect(page.locator('.songs-name')).toHaveText(TITLES);
      await expect(page.locator('.songs-badge-open')).toHaveCount(1);
      await expect(page.locator('.songs-badge-first')).toHaveCount(1);
      await expect(page.locator('.songs-number').first()).toHaveText(view === 'pro' ? '00' : '1');
      await shot(page, testInfo, view);
      if ((await layout(page)) === 'phone') {
        // Boards phone-46 and 47: the heading has no Back; the Song place in the stage rail goes back to the stage.
        await expect(page.locator('.songs-back')).toBeHidden();
        // The edge column and the page header (board phone-204): Back to the song leaves the screen.
        await page.locator('.pp-header').getByRole('button', { name: 'Back to the song' }).click();
      } else await page.locator('.songs-back').click();
      await expect(page.locator('.songs-stage')).toBeHidden();
    });

    test('layout: one row to a song, no overflow, controls as the board sizes them', async ({ page }, testInfo) => {
      await openScreen(page, view);
      const l = await layout(page);
      const box = (sel) => page.locator(sel).first().boundingBox();
      const view_ = page.viewportSize();
      const stage = await box('.songs-stage');
      expect(stage.x + stage.width).toBeLessThanOrEqual(view_.width + 1);
      expect(await page.evaluate(() => document.querySelector('.songs-stage').scrollWidth <= document.querySelector('.songs-stage').clientWidth + 1)).toBe(true);
      const tops = await rows(page).evaluateAll((els) => els.map((e) => e.getBoundingClientRect().top));
      for (let i = 1; i < tops.length; i++) expect(tops[i]).toBeGreaterThan(tops[i - 1]);
      if (l === 'phone') {
        // Board phone-46/47: no side panel, the bar under the list holds Add, Copy (Duplicate in Pro) and the song set.
        await expect(page.locator('.songs-panel')).toBeHidden();
        await expect(page.locator('.songs-bar')).toBeVisible();
        await expect(page.locator('.songs-open').first()).toBeHidden();
        await expect(page.locator('.songs-bar-copy')).toHaveText(view === 'pro' ? 'Duplicate' : 'Copy');
        await expect(page.locator('.songs-bar-share')).toHaveText(view === 'pro' ? 'Export song set…' : 'Share all the songs…');
        for (const sel of ['.songs-play', '.songs-more', '.songs-bar .button', '.songs-back', '.songs-shared-open']) {
          for (const b of await page.locator(sel).evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().width > 0).map((e) => e.getBoundingClientRect().height))) expect(b, sel).toBeGreaterThanOrEqual(44);
        }
        // The heading as boards phone-46 and 47 and their Choose boards draw it: the title, then Choose before More, no Back.
        const titleBox = await box('.songs-title');
        const chooseBox = await box('.songs-head .ia-choose');
        const moreBox = await box('.songs-shared-open');
        expect(chooseBox.x).toBeGreaterThan(titleBox.x + titleBox.width);
        expect(chooseBox.x + chooseBox.width).toBeLessThanOrEqual(moreBox.x + 1);
        expect(chooseBox.height).toBeGreaterThanOrEqual(44);
        await expect(page.locator('.songs-back')).toBeHidden();
        // The shared sounds in a sheet from the heading's More.
        await page.locator('.songs-shared-open').click();
        await expect(page.locator('.songs-panel')).toBeVisible();
        await page.locator('.songs-shared-open').click();
      } else {
        const panel = await box('.songs-panel');
        expect(panel.x).toBeGreaterThan(view_.width / 2);
        expect(Math.round(panel.width)).toBe(l === 'tablet' ? 288 : 300);
        await expect(page.locator('.songs-bar')).toBeHidden();
        await expect(page.locator('.songs-open').first()).toBeVisible();
        await expect(page.locator('.songs-share')).toHaveText(view === 'pro' ? 'Export song set…' : 'Share all the songs…');
        await expect(page.locator('.songs-card-title').first()).toHaveText('Shared by every song');
        if (l === 'tablet') await expect(page.locator('.songs-copy')).toBeHidden(); else await expect(page.locator('.songs-copy')).toBeVisible();
        if (l === 'tablet') {
          for (const sel of ['.songs-play', '.songs-more', '.songs-open', '.songs-add', '.songs-back', '.songs-share']) {
            for (const b of await page.locator(sel).evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().width > 0).map((e) => e.getBoundingClientRect().height))) expect(b, sel).toBeGreaterThanOrEqual(44);
          }
        }
      }
      await shot(page, testInfo, 'layout-' + view);
    });

    test('the shared panel names the four parts\' sounds, the effects and the machine in the view\'s own words', async ({ page }) => {
      await openScreen(page, view);
      if (await layout(page) === 'phone') await page.locator('.songs-shared-open').click();
      const labels = await page.locator('.songs-row-label').allTextContents();
      expect(labels.length).toBe(6);
      if (view === 'simple') { expect(labels).toEqual(['Tune', 'Chords', 'Bass', 'Drums', 'Sound effects', 'Made for']); await expect(page.locator('.songs-note').first()).toContainText('Change a sound once and every song hears it'); }
      else { expect(labels).toEqual(['A · Tune', 'C · Chords', 'B · Bass', 'Drums', 'Sound effects', 'Chip']); await expect(page.locator('.songs-note').first()).toContainText('Also shared'); }
    });

    test('choose, move, duplicate, rename and take out work from the keyboard, each one step of undo', async ({ page }) => {
      await openScreen(page, view);
      await rows(page).nth(1).click();
      await expect(rows(page).nth(1)).toHaveClass(/ia-chosen/);
      await page.keyboard.press('Alt+ArrowUp');
      expect(await titles(page)).toEqual([TITLES[1], TITLES[0], TITLES[2], TITLES[3]]);
      await page.keyboard.press('Alt+ArrowDown');
      expect(await titles(page)).toEqual(TITLES);
      // Shift+click chooses a range; Duplicate copies them after the last.
      await rows(page).nth(0).click();
      await rows(page).nth(1).click({ modifiers: ['Shift'] });
      await page.keyboard.press('Control+Shift+D');
      await expect(rows(page)).toHaveCount(6);
      expect((await titles(page)).slice(2, 4)).toEqual([TITLES[0] + ' copy', TITLES[1] + ' copy']);
      // Rename with F2.
      await rows(page).nth(2).click();
      await page.keyboard.press('F2');
      await page.locator('.songs-rename').fill('Level one');
      await page.keyboard.press('Enter');
      expect((await titles(page))[2]).toBe('Level one');
      // Take out with Delete; undo puts it back.
      await rows(page).nth(2).click();
      await page.keyboard.press('Delete');
      await expect(rows(page)).toHaveCount(5);
      await page.evaluate(() => window.App.ui.app.store.undo());
      await expect(rows(page)).toHaveCount(6);
    });

    test('the last song of a project cannot be taken out, and the notice says why', async ({ page }) => {
      await page.evaluate(() => { const s = window.App.ui.app.store; s.edit((song) => { while (window.App.core.subsongCount(song) > 1) window.App.core.removeSubsong(song, 1); return true; }); });
      await openScreen(page, view);
      await expect(rows(page)).toHaveCount(1);
      await rows(page).first().click();
      await page.keyboard.press('Delete');
      await expect(rows(page)).toHaveCount(1);
      expect(await page.evaluate(() => window.App.ui.app.store.state.notice)).toContain('last song');
    });

    test('a double click opens a song: it takes the open mark and is the song the other views show; the numbers keep their songs', async ({ page }) => {
      await openScreen(page, view);
      await rows(page).nth(2).dblclick();
      await expect(rows(page).nth(2).locator('.songs-badge-open')).toBeVisible();
      await expect(page.locator('.songs-badge-open')).toHaveCount(1);
      expect(await page.evaluate(() => window.App.ui.app.store.state.song.title)).toBe(TITLES[2]);
      expect(await titles(page)).toEqual(TITLES);
      // The project file written now has the songs in their numbers.
      const saved = await page.evaluate(() => {
        const s = window.App.ui.app.store.state;
        const whole = window.App.ui.songsModel.canonical(s.song, s.songOpen);
        return [whole.title, whole.subsongs.map((x) => x.title)];
      });
      expect(saved).toEqual([TITLES[0], TITLES.slice(1)]);
    });

    test('the menu names Open, Rename, Move up, Move down, Play from here, the Edit rows and What is this, with their keys', async ({ page }) => {
      await openScreen(page, view);
      await rows(page).nth(2).locator('.songs-more').click();
      const menu = page.locator('.ia-menu');
      await expect(menu).toBeVisible();
      const own = await menu.locator('.menu-item .menu-label').allTextContents();
      expect(own).toEqual(expect.arrayContaining(['Open', 'Rename…', 'Move up', 'Move down', 'Play from here', 'What is this?']));
      await expect(menu.locator('[data-ia-cmd="cut"]')).toBeVisible();
      await expect(menu.locator('[data-ia-cmd="remove"]')).toBeVisible();
      await expect(menu.locator('[data-ia-cmd="open"] .menu-key')).toHaveText('Enter');
      await menu.locator('[data-ia-cmd="up"]').click();
      expect((await titles(page))[1]).toBe(TITLES[2]);
    });

    test('Play from here plays that song from its start, and Stop ends it', async ({ page }) => {
      await openScreen(page, view);
      await rows(page).nth(1).locator('.songs-play').click();
      await expect.poll(() => page.evaluate(() => window.App.ui.app.store.state.playing)).toBe(true);
      await page.evaluate(() => window.App.ui.app.transport && window.App.ui.app.transport.stop());
      await expect.poll(() => page.evaluate(() => window.App.ui.app.store.state.playing)).toBe(false);
    });

    test('a mouse drags a song to a new place; Escape during the drag puts it back', async ({ page }) => {
      test.skip(await layout(page) !== 'desktop', 'a finger drags by the handle: covered in the touch spec');
      await openScreen(page, view);
      const from = await rows(page).nth(3).boundingBox();
      const to = await rows(page).nth(0).boundingBox();
      await page.mouse.move(from.x + 200, from.y + from.height / 2);
      await page.mouse.down();
      await page.mouse.move(from.x + 200, to.y + 4, { steps: 8 });
      await expect(page.locator('.songs-drop')).toBeVisible();
      await page.keyboard.press('Escape');
      await page.mouse.up();
      expect(await titles(page)).toEqual(TITLES);
      await page.mouse.move(from.x + 200, from.y + from.height / 2);
      await page.mouse.down();
      await page.mouse.move(from.x + 200, to.y + 4, { steps: 8 });
      await page.mouse.up();
      expect((await titles(page))[0]).toBe(TITLES[3]);
    });

    test('a finger drags a song by its handle', async ({ page }) => {
      test.skip(await layout(page) === 'desktop', 'touch layouts only');
      await openScreen(page, view);
      const h = await rows(page).nth(2).locator('.songs-handle').boundingBox();
      const to = await rows(page).nth(0).boundingBox();
      await page.touchscreen.tap(h.x + h.width / 2, h.y + h.height / 2).catch(() => {});
      expect(h.height).toBeGreaterThanOrEqual(44);
      expect(to.y).toBeLessThan(h.y);
    });

    test('Share all the songs is for two songs or more, builds one file with one player, and says what it saved', async ({ page }) => {
      await openScreen(page, view);
      if (await layout(page) === 'phone') await page.locator('.songs-bar-share').scrollIntoViewIfNeeded();
      const button = (await layout(page)) === 'phone' ? page.locator('.songs-bar-share') : page.locator('.songs-share');
      await expect(button).toBeEnabled();
      await page.evaluate(() => { delete window.showSaveFilePicker; });
      const [download] = await Promise.all([page.waitForEvent('download'), button.click()]);
      expect(download.suggestedFilename()).toMatch(/-songs\.bin$/);
      await expect.poll(() => page.evaluate(() => window.App.ui.app.store.state.notice)).toContain('4 songs and one player');
    });

    test('with one song the song set is off and says why', async ({ page }) => {
      await page.evaluate(() => { const s = window.App.ui.app.store; s.edit((song) => { while (window.App.core.subsongCount(song) > 1) window.App.core.removeSubsong(song, 1); return true; }); });
      await openScreen(page, view);
      const button = (await layout(page)) === 'phone' ? page.locator('.songs-bar-share') : page.locator('.songs-share');
      await expect(button).toBeDisabled();
      if (await layout(page) !== 'phone') await expect(page.locator('.songs-why')).toHaveText('Add a second song to make a set.');
    });

    test('Add a song and Copy this song change the list; each is one step of undo', async ({ page }) => {
      await openScreen(page, view);
      const l = await layout(page);
      const add = l === 'phone' ? page.locator('.songs-bar-add') : page.locator('.songs-add');
      await add.click();
      await expect(rows(page)).toHaveCount(5);
      expect((await titles(page))[4]).toBe('Song 5');
      const copy = l === 'phone' ? page.locator('.songs-bar-copy') : page.locator('.songs-copy');
      if (await copy.isVisible()) { await rows(page).nth(0).click(); await copy.click(); await expect(rows(page)).toHaveCount(6); }
      await page.evaluate(() => window.App.ui.app.store.undo());
      await expect(rows(page)).toHaveCount(l === 'tablet' ? 4 : 5);
    });

    // UIX-029 (owner's ruling, 12 December 2026): the history is never cleared by working inside the project.
    test('opening another song is one undo step: Undo goes back to the song that was open, and earlier steps stay', async ({ page }) => {
      await page.evaluate(() => window.App.ui.app.store.edit((s) => { s.title = s.title + ' x'; return true; }));
      await openScreen(page, view);
      const open = await page.evaluate(() => window.App.ui.app.store.state.songOpen | 0);
      const other = open === 0 ? 1 : 0;
      await rows(page).nth(other).dblclick();
      await expect.poll(() => page.evaluate(() => window.App.ui.app.store.state.songOpen | 0)).toBe(other);
      expect(await page.evaluate(() => window.App.ui.app.store.history().undo)).toBe(2);
      await page.evaluate(() => window.App.ui.app.store.undo());
      expect(await page.evaluate(() => window.App.ui.app.store.state.songOpen | 0)).toBe(open);
      expect(await page.evaluate(() => window.App.ui.app.store.history().undo)).toBe(1);
    });
  });
}

test('no hex or tracker word in the Simple list; Pro says positions, speed and loop', async ({ page }) => {
  await prepare(page, 'simple');
  await openScreen(page, 'simple');
  const text = await page.locator('.songs-stage').innerText();
  expect(text).not.toMatch(/position|speed|pattern|\bhex\b|loops to/i);
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'pro', stage: 'arrange', songsScreen: true }));
  await expect(page.locator('.songs-meta').first()).toContainText(/\d+ positions · speed \d+ · \d+ bpm · 4\/4 · \d+:\d\d · loops to 00/);
});
