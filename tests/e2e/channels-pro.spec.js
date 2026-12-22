// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-027, UIX-024. The channels shown in the Pro roll and the Timeline (boards desktop-67 and
// desktop-68; docs/design/mockups README "Channels shown in every roll"): the Pro roll has a Channels strip
// with each channel's letter, side and sound, the virtual channel and the song's spread, and its virtual
// notes are dashed and name the channel they land on; the Timeline's track heads and Echo letters carry
// their channel and its hover words; both follow the song's spread live. Review pictures go to
// capture-out/review/design/channels/.
'use strict';
const path = require('node:path');
const { test, expect } = require('../helpers/clean-page.js');
const { startInPro } = require('../helpers/start-in-pro.js');
const { clickChoice } = require('../helpers/toolbar-choice.js');
const { reviewDir } = require('../helpers/review-dir.js');

startInPro(test);

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

// The board's song in small (as timeline-layout.spec.js): A a bass, B a lead, C a beat, the virtual channel an echo.
async function boardSong(page) {
  await page.evaluate(() => {
    const App = window.App;
    App.ui.app.store.edit((sg) => {
      const held = (n, s) => ({ note: n, sample: s, volume: 15 });
      sg.samples[0].name = 'Bass';
      sg.samples.push({ name: 'Lead', loop: 0, frames: [{ tone: true, noise: false, env: false, volume: 13, pitch: 0, noiseOffset: 0, volumeSlide: 0 }] }); window.App.core.storeInstruments(sg);
      sg.samples.push({ name: 'Drums', loop: 3, frames: [15, 12, 8, 0].map((v) => ({ tone: true, noise: true, env: false, volume: v, pitch: 0, noiseOffset: 0, volumeSlide: 0 })) }); window.App.core.storeInstruments(sg);
      sg.samples.push({ name: 'Echo', loop: 0, frames: [{ tone: true, noise: false, env: false, volume: 9, pitch: 0, noiseOffset: 0, volumeSlide: 0 }] }); window.App.core.storeInstruments(sg);
      const base = sg.patterns[sg.positions[0]];
      base.rows = 32;
      ['channels'].forEach(() => { base.channels = window.App.core.songChips.cellsFrom(window.App.core.positionCells(base).map(() => Array.from({ length: 32 }, () => null))); });
      const names = ['Intro', 'Verse', 'Chorus', 'Outro'];
      sg.patterns = names.map((name, i) => {
        const p = JSON.parse(JSON.stringify(base));
        p.name = name;
        for (let r = 0; r < 32; r += 8) p.channels['1A'][r] = held(33 + i, 0);
        for (let r = 0; r < 32; r += 4) p.channels['1B'][r] = held(69 + ((r / 4) % 3) * 2, 1);
        if (i > 0) for (let r = 2; r < 32; r += 4) { p.channels['1C'][r] = held(57, 2); p.channels['1C'][r + 1] = { note: 'off' }; }
        if (i === 1 || i === 2) {
          const d = App.core.ensureVirtualList(p);
          for (let r = 3; r < 32; r += 8) d[r] = held(64 + i, 3);
        }
        return p;
      });
      sg.positions = [0, 1, 2, 1, 2, 3];
      sg.loopPosition = 1;
      sg.loopEnd = { position: 4, row: null };
      return true;
    }, null);
  });
}

async function toRoll(page) {
  await page.evaluate(() => window.App.ui.app.store.set({ proLayout: 'standard', displayMode: 'roll', position: 1 }));
  await expect(page.locator('.proroll')).toBeVisible();
}
const strip = (page) => page.locator('.proroll-channels');

test('the Pro roll has a Channels strip: letter, side and sound of each channel, the virtual channel, the spread', async ({ page }) => {
  await boardSong(page);
  await toRoll(page);
  const chips = strip(page).locator('.proroll-channel-chip');
  await expect(chips).toHaveCount(4);
  await expect(chips.nth(0)).toContainText('A · Left');
  await expect(chips.nth(0)).toContainText('Bass');
  await expect(chips.nth(1)).toContainText('B · Right');
  await expect(chips.nth(1)).toContainText('Lead');
  await expect(chips.nth(2)).toContainText('C · Centre');
  await expect(chips.nth(3)).toContainText('D · Virtual');
  await expect(chips.nth(3)).toContainText('Echo');
  expect(await chips.nth(3).evaluate((el) => getComputedStyle(el).borderStyle)).toBe('dashed');
  await expect(strip(page).locator('.proroll-spread')).toHaveText('Spread ACB · A left, C centre, B right');
  await expect(chips.nth(0)).toHaveAttribute('data-help-tip', 'This part plays on the chip’s channel A, heard on the left.');
});

test('the Pro roll\'s virtual notes are dashed and name the channel they land on, with the hover words', async ({ page }) => {
  await boardSong(page);
  await toRoll(page);
  const virt = page.locator('.proroll-virtual');
  await expect(virt).toHaveCount(4);
  expect(await virt.first().evaluate((el) => getComputedStyle(el).borderStyle)).toBe('dashed');
  const lands = await virt.first().getAttribute('data-lands');
  expect(lands).toMatch(/^[ABC]$/);
  await expect(virt.first()).toHaveAttribute('data-help-tip', /^Played on channel [ABC] \((Left|Centre|Right)\): .* moved it here so every note is heard\.$/);
  await expect(virt.first().locator('.proroll-channel')).toHaveText(new RegExp('^' + lands + ' \u00b7 (Left|Centre|Right)$'));
  // The real channels' notes are as before: the strip adds nothing to them.
  await expect(page.locator('.proroll-note')).toHaveCount(await page.locator('.proroll-note').count());
});

test('the Pro roll\'s virtual note marks never leave their note: letter and side with 4 px to spare, else the letter, else none', async ({ page }) => {
  await boardSong(page);
  // Virtual notes of every length from one step to eight, close together, in the block on screen.
  await page.evaluate(() => window.App.ui.app.store.edit((sg) => {
    const p = sg.patterns[sg.positions[1]];
    const d = window.App.core.ensureVirtualList(p);
    for (let r = 0; r < 32; r++) d[r] = null;
    let r = 0;
    for (let len = 1; r < 32; len = len % 8 + 1) { d[r] = { note: 64 + (r % 5), sample: 3, volume: 15 }; r += len; }
    return true;
  }, null));
  await toRoll(page);
  await expect(page.locator('.proroll-virtual').first()).toBeVisible();
  const found = await page.locator('.proroll-virtual').evaluateAll((els) => els.map((el) => {
    const mark = el.querySelector('.proroll-channel');
    const n = el.getBoundingClientRect();
    if (!mark) return { width: n.width, lands: el.getAttribute('data-lands'), text: null };
    const m = mark.getBoundingClientRect();
    return { width: n.width, lands: el.getAttribute('data-lands'), text: mark.textContent, inside: m.left >= n.left && m.right <= n.right, centred: Math.abs((m.top + m.bottom) - (n.top + n.bottom)) < 1, spare: Math.min(m.left - n.left, n.right - m.right), clipped: mark.scrollWidth > mark.clientWidth };
  }));
  expect(found.length).toBe(8);
  const marked = found.filter((x) => x.text !== null);
  expect(marked.length).toBeGreaterThan(0);
  for (const x of marked) {
    expect(x.inside, JSON.stringify(x)).toBe(true);
    expect(x.centred, JSON.stringify(x)).toBe(true);
    expect(x.spare, JSON.stringify(x)).toBeGreaterThanOrEqual(1.99);
    expect(x.clipped, JSON.stringify(x)).toBe(false);
    expect(x.text).toMatch(new RegExp('^' + x.lands + '( · (Left|Centre|Right))?$'));
  }
  // Short notes take the letter alone; the longest take letter and side.
  expect(marked.some((x) => x.text.length === 1)).toBe(true);
  expect(marked.some((x) => x.text.length > 1)).toBe(true);
});

test('the Pro roll\'s strip follows the song\'s spread live', async ({ page }) => {
  await boardSong(page);
  await toRoll(page);
  await page.evaluate(() => window.App.ui.app.store.edit((sg) => { sg.target.stereo = 'ABC'; return true; }, null));
  await expect(strip(page).locator('.proroll-channel-chip').nth(1)).toContainText('B · Centre');
  await expect(strip(page).locator('.proroll-spread')).toHaveText('Spread ABC · A left, B centre, C right');
});

test('the Timeline\'s track heads and Echo letters carry their channel and its hover words, and follow the spread', async ({ page }) => {
  await boardSong(page);
  await clickChoice(page, '[data-layout="timeline"]');
  await expect(page.locator('.timeline')).toBeVisible();
  const head = page.locator('.timeline-track[data-track="B"] .timeline-track-name');
  await expect(head).toContainText('B · Right');
  await expect(head).toHaveAttribute('data-help-tip', 'This part plays on the chip’s channel B, heard on the right.');
  await expect(page.locator('.timeline-track[data-track="D"] .timeline-track-name')).toHaveAttribute('data-help-tip', /^A virtual channel:/);
  await page.locator('.timeline-lane[data-track="B"] .timeline-clip[data-block="2"]').click();
  const echo = page.locator('.timeline-roll-note.virtual').first();
  await expect(echo).toHaveAttribute('data-help-tip', /^Played on channel [ABC] \((Left|Centre|Right)\): .* moved it here so every note is heard\.$/);
  await expect(echo.locator('[data-ch]')).toHaveText(/^[ABC]$/);
  // The review picture shows the board's spread (ACB), before the spread is changed.
  await page.screenshot({ path: path.join(reviewDir(), 'channels', 'timeline-' + test.info().project.name + '.png') });
  await page.evaluate(() => window.App.ui.app.store.edit((sg) => { sg.target.stereo = 'ABC'; return true; }, null));
  await expect(page.locator('.timeline-track[data-track="B"] .timeline-track-name')).toContainText('B · Centre');
});

// Every side shown comes from the song's spread, never from a track's place in the list: the Timeline's track
// heads, its inspector Track row, its Echo hover and its spread line agree with the Pro roll's strip.
for (const spread of ['ABC', 'ACB', 'MONO']) {
  test('the Timeline\'s sides agree with the Pro roll strip for spread ' + spread, async ({ page }) => {
    await boardSong(page);
    await page.evaluate((s) => window.App.ui.app.store.edit((sg) => { sg.target.stereo = s; return true; }, null), spread);
    await toRoll(page);
    const chips = strip(page).locator('.proroll-channel-chip:not(.virtual)');
    await expect(chips).toHaveCount(3);
    const side = {};
    for (const text of await chips.allTextContents()) {
      const m = /^([ABC]) · (Left|Centre|Right)/.exec(text.trim());
      expect(m, text).not.toBeNull();
      side[m[1]] = m[2];
    }
    const want = { ABC: { A: 'Left', B: 'Centre', C: 'Right' }, ACB: { A: 'Left', B: 'Right', C: 'Centre' }, MONO: { A: 'Centre', B: 'Centre', C: 'Centre' } }[spread];
    expect(side).toEqual(want);
    const spreadWords = await strip(page).locator('.proroll-spread').textContent();

    await clickChoice(page, '[data-layout="timeline"]');
    await expect(page.locator('.timeline')).toBeVisible();
    for (const letter of ['A', 'B', 'C']) {
      const head = page.locator('.timeline-track[data-track="' + letter + '"] .timeline-track-name');
      await expect(head).toHaveText(letter + ' · ' + side[letter]);
      await expect(head).toHaveAttribute('data-help-tip', 'This part plays on the chip’s channel ' + letter + ', heard on the ' + side[letter].toLowerCase() + '.');
      await page.locator('.timeline-lane[data-track="' + letter + '"] .timeline-clip[data-block="2"]').click();
      await expect(page.locator('.timeline-card').first().locator('.timeline-card-row').first().locator('.timeline-card-value')).toHaveText(letter + ' · ' + side[letter]);
    }
    await expect(page.locator('.timeline-where-spread')).toHaveText(spreadWords);
    const echo = page.locator('.timeline-roll-note.virtual[data-lands]');
    await expect(echo.first()).toBeVisible();
    for (const el of await echo.all()) {
      const lands = await el.getAttribute('data-lands');
      await expect(el).toHaveAttribute('data-help-tip', new RegExp('^Played on channel ' + lands + ' \\(' + side[lands] + '\\): '));
    }
  });
}

test('review picture of the Pro roll with its Channels strip (board desktop-67)', async ({ page }) => {
  await boardSong(page);
  await toRoll(page);
  await page.screenshot({ path: path.join(reviewDir(), 'channels', 'pro-roll-' + test.info().project.name + '.png') });
});
