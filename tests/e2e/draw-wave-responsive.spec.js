// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-025, SND-032, SND-033, EDT-026. Draw a wave, built to the approved boards (desktop-80 to 116, tablet-59 to
// 95, phone-59 to 95): one test for every board state, in Simple and Pro, AY and YM, at whichever size the project
// runs (desktop 1440 x 900, tablet 1024 x 768, phone 844 x 390). Each checks what the board shows and what the
// chip then plays, and saves a review picture of the state to the review folder (tests/helpers/review-dir.js, not
// committed) for the design side to lay beside the board. There is no Freehand tool.
'use strict';
const path = require('path');
const { test, expect } = require('@playwright/test');
const { reviewDir } = require('../helpers/review-dir.js');
const { ready } = require('../helpers/edit-views.js');

const REVIEW = reviewDir();

async function layout(page) { return page.evaluate(() => document.getElementById('app').dataset.layout); }
const panel = (page) => page.locator('.draw-wave').first();

// Runs in the page: the panel's draft, changed by `fn(model, draft)` and loaded back.
async function edit(page, fn, arg) {
  await page.evaluate(([src, a]) => {
    const M = window.App.ui.drawWaveModel;
    const p = document.querySelector('.draw-wave').drawWave;
    const d = p.draft();
    new Function('M', 'd', 'a', src)(M, d, a);
    if (!p.load(d)) throw new Error('the draft was refused');
  }, [fn, arg]);
}
async function settled(page) {
  await expect(page.locator('.draw-wave[data-settling="true"], .draw-wave[data-working="true"]')).toHaveCount(0);
  await page.waitForFunction(() => document.querySelector('.draw-wave').getAttribute('data-heard') === 'true');
}

async function openSimple(page, chip) {
  await ready(page);
  await page.evaluate((c) => {
    const s = window.App.ui.app.store;
    s.set({ view: 'simple' });
    s.setSong(window.App.core.createSong({ rows: 32, target: c === 'YM' ? { chipType: 'YM' } : undefined }));
  }, chip || 'AY');
  await page.locator('.stage-tab', { hasText: 'Sounds' }).first().click();
  if (await layout(page) !== 'desktop') await page.locator('.make-open').first().click();
  await page.locator('.make-way', { hasText: 'Draw a wave' }).click();
  await expect(panel(page)).toBeVisible();
  await settled(page);
}
async function openPro(page, chip) {
  await ready(page);
  await page.evaluate(async (c) => {
    await window.App.load('instrument');
    const song = window.App.core.createSong({ rows: 32, target: c === 'YM' ? { chipType: 'YM' } : undefined });
    song.samples = [window.App.presets.instrumentChips.make('pluck')];
    window.App.ui.app.store.setSong(song);
    window.App.ui.app.store.set({ view: 'pro', instrument: 0, stage: 'write' });
  }, chip || 'AY');
  const tab = (await layout(page)) === 'desktop' ? page.locator('.stage-tab[data-stage="sound"]') : page.getByRole('navigation', { name: 'Workspace' }).getByRole('button', { name: 'Sound', exact: true });
  await tab.click();
  // The held-sideways Pro Sound screen hides this button (board phone-03 has no place for it, and a test holds that), so
  // there the dialog is opened by the button's own click; a visible route is a question for the design side.
  if ((await layout(page)) === 'phone') await page.locator('section.studio .draw-open').evaluate((el) => el.click());
  else await page.locator('section.studio .draw-open').click();
  await expect(page.getByRole('dialog', { name: 'Draw a wave' })).toBeVisible();
  await settled(page);
}

async function drag(page, loc, points, options) {
  await loc.scrollIntoViewIfNeeded();
  const b = await loc.boundingBox();
  const at = (p) => [b.x + p[0] * b.width, b.y + p[1] * b.height];
  await page.mouse.move(...at(points[0]));
  if (options && options.shift) await page.keyboard.down('Shift');
  await page.mouse.down();
  for (const p of points.slice(1)) await page.mouse.move(...at(p), { steps: 5 });
  await page.mouse.up();
  if (options && options.shift) await page.keyboard.up('Shift');
}
async function shot(page, name, view) {
  await page.mouse.move(2, 2);
  const size = await layout(page);
  await page.screenshot({ path: path.join(REVIEW, `draw-${name}-${view}-${size}-page.png`) });
  {
    // The panel is taller than any window it is shown in (a window made taller turns portrait and shows the turn screen),
    // so it is shown in three parts, each scrolled to.
    const parts = ['.draw-tone', '.draw-changes', '.draw-actions'];
    for (let i = 0; i < parts.length; i++) {
      await panel(page).locator(parts[i]).scrollIntoViewIfNeeded();
      await page.screenshot({ path: path.join(REVIEW, `draw-${name}-${view}-${size}-part${i + 1}.png`) });
    }
  }
}
const card = (page, id) => panel(page).locator(`.draw-card[data-way="${id}"]`);
const strip = (page, id) => panel(page).locator(`canvas.draw-strip[data-strip="${id}"]`);
const compiled = (page) => page.evaluate(() => document.querySelector('.draw-wave').drawWave.sound());

// Each board state: its name (the board's), whether it has a Pro board, what to do and what to see.
const STATES = [
  { name: 'pick', pro: true, run: async (page) => {
    await expect(panel(page).locator('.draw-mode')).toHaveText(['Pick', 'Blocks', 'Line']);
    await expect(card(page, 'square')).toHaveAttribute('aria-checked', 'true');
    await expect(panel(page).locator('.draw-page[data-page="steady"]')).toHaveAttribute('aria-checked', 'true');
    await expect(panel(page).locator('.draw-card')).toHaveCount(14);
    await expect(panel(page).locator('.draw-freehand, [data-tool="freehand"]')).toHaveCount(0);
  } },
  { name: 'simple', pro: true, run: async (page, view) => {
    // The sound opens as a Pluck: its loudness falls, the first two steps carry hiss and a rise in pitch.
    await expect(panel(page).locator('.draw-strip-row')).toHaveCount(3);
    const s = await compiled(page);
    expect(s.noise.frames).toEqual([0, 1]);
    expect(s.pitch[0]).toBe(12);
    await expect(panel(page).locator('.draw-length')).toContainText(view === 'simple' ? 'Length · 0.80 s' : 'Length · 40 steps · 40 frames');
    await expect(panel(page).locator('.draw-hear-canvas')).toBeVisible();
  } },
  { name: 'buzz', run: async (page) => {
    await card(page, 'saw-down').click();
    await expect(panel(page).locator('.draw-hatch')).toContainText('so this strip waits');
    await expect(strip(page, 'buzz')).toBeVisible();
    expect((await compiled(page)).buzz.shape).toBe(8);
  } },
  { name: 'buzz-tune', pro: true, run: async (page, view) => {
    await card(page, 'triangle').click();
    await panel(page).locator('.draw-sits[data-sits="octave"]').click();
    await panel(page).locator('.draw-beat[data-beat="slow"]').click();
    await edit(page, 'd.sweep = 5;');
    await expect(panel(page).locator('.draw-sweep')).toContainText('Sweep · down 5 semitones');
    await expect(panel(page).locator('.draw-strip-tag.beat')).toContainText('Beat · Slow beat');
    const s = await compiled(page);
    expect(s.buzz).toMatchObject({ shape: 10, ratio: 2, detune: 1, free: true });
    expect(s.buzz.sweep).toBeGreaterThan(0);
    if (view === 'pro') await expect(panel(page).locator('.draw-ratio')).toBeVisible();
  } },
  { name: 'buzz-free', pro: true, run: async (page, view) => {
    await card(page, 'saw-down+tone').click();
    await panel(page).locator('.draw-sits[data-sits="bell"]').click();
    await expect(panel(page).locator('.draw-free-note')).toBeVisible();
    await expect(panel(page).locator('.draw-sits-handle')).toContainText('Sits · 13.6 semitones below');
    const s = await compiled(page);
    expect(s.buzz).toMatchObject({ shape: 8, tone: true, ratio: 2.2, free: true });
    // A free ratio plays its buzz on every note: the sound is marked.
    if (view === 'pro') { await expect(panel(page).locator('.draw-ratio')).toHaveValue('2.2'); }
  } },
  { name: 'more', pro: true, run: async (page) => {
    await panel(page).locator('.draw-page[data-page="more"]').click();
    await expect(panel(page).locator('.draw-card')).toHaveCount(7);
    await expect(panel(page).locator('.draw-group-title')).toHaveCount(3);
  } },
  { name: 'once', pro: true, run: async (page) => {
    await panel(page).locator('.draw-page[data-page="more"]').click();
    await card(page, 'once-fall').click();
    await expect(panel(page).locator('.draw-takes')).toContainText('Takes · 0.30 s');
    const s = await compiled(page);
    expect(s.buzz).toMatchObject({ shape: 9, seconds: 0.3 });
    await panel(page).locator('.draw-strike-box').check();
    expect((await compiled(page)).buzz.strikeAgain).toBe(true);
  } },
  { name: 'click', pro: true, run: async (page) => {
    await panel(page).locator('.draw-page[data-page="more"]').click();
    await card(page, 'level').click();
    await edit(page, 'd.loud = d.loud.map((v, i) => (i < 2 ? 15 : i === 6 ? 9 : 0));');
    await expect(panel(page).locator('.draw-ramp-msg')).toContainText('this strip is the sound');
    expect((await compiled(page)).levelOnly).toEqual({ all: true });
  } },
  { name: 'slow', pro: true, run: async (page) => {
    await panel(page).locator('.draw-page[data-page="more"]').click();
    await card(page, 'slow-triangle').click();
    await panel(page).locator('.draw-slow[data-slow="fast"]').click();
    expect((await compiled(page)).buzz).toMatchObject({ shape: 10, tone: true, seconds: 0.25 });
    await expect(panel(page).locator('.draw-fast')).toContainText('One cycle · 0.25 s');
  } },
  { name: 'drum', pro: true, run: async (page) => {
    await panel(page).locator('.draw-shape[data-shape="drum"]').click();
    await expect(strip(page, 'square')).toBeVisible();
    await expect(panel(page).locator('.draw-hint')).toContainText('A drum hit: two steps of hiss, then the square');
    const s = await compiled(page);
    expect(s.toneOff.frames).toEqual([0, 1]);
    expect(s.noise.frames).toEqual([0, 1]);
  } },
  { name: 'restart', pro: true, run: async (page) => {
    await panel(page).locator('.draw-page[data-page="more"]').click();
    await card(page, 'once-fall').click();
    await panel(page).locator('.draw-add-restart').click();
    await panel(page).locator('.draw-add-restart').click();
    await expect(panel(page).locator('.draw-marker')).toHaveCount(2);
    expect((await compiled(page)).buzz.restarts).toEqual([{ at: 14 }, { at: 26 }]);
  } },
  { name: 'restart-shape', pro: true, run: async (page, view) => {
    await panel(page).locator('.draw-page[data-page="more"]').click();
    await card(page, 'once-fall').click();
    await panel(page).locator('.draw-add-restart').click();
    await panel(page).locator('.draw-add-restart').click();
    await panel(page).locator('.draw-marker').nth(1).click();
    await panel(page).locator('.draw-rshape[data-rshape="13"]').click();
    expect((await compiled(page)).buzz.restarts).toEqual([{ at: 14 }, { at: 26, shape: 13 }]);
    await expect(panel(page).locator('.draw-marker').nth(1)).toContainText(view === 'simple' ? 'Starts again · 0.52 s' : 'Restart · frame 26');
    // Dragged off the picture it goes.
    await panel(page).locator('.draw-marker').nth(0).scrollIntoViewIfNeeded();
    const m = await panel(page).locator('.draw-marker').nth(0).boundingBox();
    await page.mouse.move(m.x + m.width / 2, m.y + m.height / 2);
    await page.mouse.down();
    const vh = page.viewportSize().height;
    await page.mouse.move(m.x + m.width / 2, m.y > vh / 2 ? 1 : vh - 2, { steps: 6 });
    await page.mouse.up();
    await expect(panel(page).locator('.draw-marker')).toHaveCount(1);
    await page.evaluate(() => document.querySelector('.draw-wave').drawWave.undo());
    await expect(panel(page).locator('.draw-marker')).toHaveCount(2);
  } },
  { name: 'drawing', run: async (page) => {
    // A drag across the Loudness strip: each column takes the height under the finger; the path stays as a faint line.
    await drag(page, strip(page, 'loud'), [[0.02, 0.9], [0.3, 0.6], [0.55, 0.15]]);
    const s = await compiled(page);
    expect(s.volume.length).toBeGreaterThan(30);
    const loud = await page.evaluate(() => document.querySelector('.draw-wave').drawWave.draft().loud);
    expect(loud[Math.round(0.55 * 40)]).toBeGreaterThan(loud[0]);
    await expect(panel(page).locator('.draw-hint')).toContainText('each column you pass takes the height under your finger');
  } },
  { name: 'blocks', pro: true, run: async (page) => {
    await panel(page).locator('.draw-mode[data-mode="blocks"]').click();
    await settled(page);
    await expect(panel(page).locator('.draw-across')).toHaveText(['8', '16', '32']);
    await expect(panel(page).locator('.draw-across[data-across="16"]')).toHaveAttribute('aria-checked', 'true');
    await drag(page, panel(page).locator('canvas.draw-box'), [[0.03, 0.1], [0.4, 0.5], [0.8, 0.9]]);
    await settled(page);
    await expect(panel(page).locator('.draw-close')).toHaveText(/^How close: \d+%$/);
    await expect(panel(page).locator('.draw-chip-plays')).toHaveText('The chip plays');
  } },
  { name: 'line', pro: true, run: async (page) => {
    await panel(page).locator('.draw-mode[data-mode="line"]').click();
    await settled(page);
    await drag(page, panel(page).locator('canvas.draw-box'), [[0.2, 0.9], [0.8, 0.1]]);
    await settled(page);
    await expect(panel(page).locator('.draw-close')).toHaveText(/^How close: \d+%$/);
  } },
  { name: 'far', run: async (page) => {
    await panel(page).locator('.draw-mode[data-mode="blocks"]').click();
    await settled(page);
    await panel(page).locator('.draw-across[data-across="16"]').click();
    for (const [x, y] of [[0.05, 0.1], [0.2, 0.9], [0.32, 0.2], [0.45, 0.8], [0.58, 0.05], [0.7, 0.95], [0.82, 0.3], [0.94, 0.7]]) {
      await drag(page, panel(page).locator('canvas.draw-box'), [[x, y], [x + 0.02, y]]);
      await settled(page);
    }
    const close = Number((await panel(page).locator('.draw-close').textContent()).match(/\d+/)[0]);
    if (close <= 50) {
      await expect(panel(page).locator('.draw-far')).toContainText('No steady tone the chip plays comes close to this');
      await expect(panel(page).locator('.draw-other')).toHaveCount(3);
    } else await expect(panel(page).locator('.draw-other')).toHaveCount(1);
  } },
  { name: 'ym', pro: true, chip: 'YM', run: async (page) => {
    await card(page, 'saw-down').click();
    await expect(panel(page).locator('.draw-ym-note')).toContainText('YM2149');
    await expect(panel(page).locator('.draw-strip-msg.ym')).toContainText('On a YM the low levels are quieter');
    await expect(panel(page)).toHaveAttribute('data-chip', 'YM');
  } },
  { name: 'more-ym', pro: true, chip: 'YM', run: async (page) => {
    await panel(page).locator('.draw-page[data-page="more"]').click();
    await expect(panel(page).locator('.draw-ym-note')).toBeVisible();
    await card(page, 'once-fall').click();
    const ramp = await page.evaluate(() => { const M = window.App.ui.drawWaveModel; const d = document.querySelector('.draw-wave').drawWave.draft(); d.seconds = 0.8; return new Set(M.rampOf(d, 50, M.stepsOf('YM'))).size; });
    expect(ramp).toBeGreaterThan(16);
  } },
  { name: 'slow-ym', pro: true, chip: 'YM', run: async (page) => {
    await panel(page).locator('.draw-page[data-page="more"]').click();
    await card(page, 'slow-swell').click();
    await expect(panel(page).locator('.draw-ym-note')).toBeVisible();
    expect((await compiled(page)).buzz.shape).toBe(12);
  } },
  { name: 'copy-paste', pro: true, run: async (page, view) => {
    await panel(page).locator('.draw-menu-button').click();
    await panel(page).locator('.draw-copy').click();
    await expect(panel(page).locator('.draw-toast')).toContainText('its tone and how it changes');
    await panel(page).locator('.draw-shape[data-shape="swell"]').click();
    const swell = await page.evaluate(() => document.querySelector('.draw-wave').drawWave.draft().loud);
    await panel(page).locator('.draw-menu-button').click();
    await expect(panel(page).locator('.draw-paste')).toContainText('Paste the drawn sound: ');
    await panel(page).locator('.draw-paste').click();
    const back = await page.evaluate(() => document.querySelector('.draw-wave').drawWave.draft().loud);
    expect(back).not.toEqual(swell);
    expect(back[0]).toBe(15);
    await panel(page).locator('.draw-menu-button').click();
    await expect(panel(page).locator('.draw-menu')).toBeVisible();
    expect(view).toBeTruthy();
  } }
];

for (const view of ['simple', 'pro']) {
  for (const st of STATES) {
    if (view === 'pro' && !st.pro) continue;
    test(`${view}: board state ${st.name}${st.chip ? ' (' + st.chip + ')' : ''}`, async ({ page }, testInfo) => {
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await (view === 'simple' ? openSimple : openPro)(page, st.chip);
      await st.run(page, view);
      await settled(page);
      await shot(page, st.name + (st.chip === 'YM' ? '' : ''), view);
      expect(errors, testInfo.title).toEqual([]);
    });
  }
}

test('there is no Freehand tool anywhere in Draw a wave', async ({ page }) => {
  await openSimple(page);
  await expect(page.getByText('Freehand')).toHaveCount(0);
  await expect(panel(page).locator('[data-tool="freehand"]')).toHaveCount(0);
});

test('Simple: Use it gives the part the sound the strips and the tone make, and what is played is what is kept', async ({ page }) => {
  await openSimple(page);
  await card(page, 'saw-down+tone').click();
  await panel(page).locator('.draw-shape[data-shape="fade"]').click();
  await settled(page);
  await page.locator('.make-use').click();
  const sound = await page.evaluate(() => { const s = window.App.ui.app.store.state.song; return window.App.core.partSoundOf(s, 'tune').sound; });
  expect(sound.buzz).toMatchObject({ shape: 8, tone: true });
  expect(sound.volume.replace('|', '')[39]).toBe('0');
  expect(await page.evaluate((s) => window.App.core.soundErrors(s), sound)).toEqual([]);
});

test('every control is a real button, at least 44 px tall on touch, and nothing runs off the page sideways', async ({ page }) => {
  await openSimple(page);
  if (await layout(page) === 'desktop') test.skip(true, 'touch sizes only');
  await panel(page).locator('.draw-menu-button').scrollIntoViewIfNeeded();
  const small = await page.evaluate(() => [...document.querySelectorAll('#app .draw-wave :is(button, select, input):not(.draw-handle)')]
    .map((el) => [el, el.getBoundingClientRect()])
    .filter(([, b]) => b.width > 0 && b.height > 0 && b.height < 43.5)
    .map(([el, b]) => (el.getAttribute('aria-label') || el.textContent.trim() || el.className) + ' ' + Math.round(b.width) + 'x' + Math.round(b.height)));
  expect(small).toEqual([]);
  // A handle's tag is small; the touch area around it (its ::after) is 44 px or more each way.
  const hitAreas = await page.evaluate(() => [...document.querySelectorAll('#app .draw-wave .draw-handle')].map((el) => {
    const c = getComputedStyle(el, '::after');
    return Math.min(parseFloat(c.width), parseFloat(c.height));
  }));
  expect(hitAreas.length).toBeGreaterThan(0);
  hitAreas.forEach((v) => expect(v).toBeGreaterThanOrEqual(44));
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test('Pro: Use it gives the instrument the chip\'s way for the tone, one undo step', async ({ page }) => {
  await openPro(page);
  const dialog = page.getByRole('dialog', { name: 'Draw a wave' });
  await card(page, 'saw-down').click();
  await settled(page);
  const undoBefore = await page.evaluate(() => window.App.ui.app.store.history().undo);
  await dialog.locator('.draw-use').click();
  await expect(dialog).toHaveCount(0);
  const s = await page.evaluate(() => JSON.parse(JSON.stringify(window.App.ui.app.store.state.song.samples[0])));
  expect(s.envelope).toEqual({ shape: 8, followsNote: true });
  expect(await page.evaluate(() => window.App.ui.app.store.history().undo)).toBe(undoBefore + 1);
});

// ---- The stage as the boards lay it out (the design side's review of board desktop-97 against the build)

// Text that is a raw string id ("[menu.item.tools.sfx]") anywhere on the page, shown or in a label.
async function rawIds(page) {
  return page.evaluate(() => {
    const out = [];
    const ID = /\[[a-z][a-z0-9_-]*(\.[a-z0-9_-]+)+\]/i;
    const text = document.body.innerText || '';
    (text.match(new RegExp(ID.source, 'gi')) || []).forEach((m) => out.push('text ' + m));
    for (const el of document.querySelectorAll('#app *, dialog, [role="dialog"], [role="dialog"] *')) {
      for (const a of ['aria-label', 'title', 'placeholder', 'alt']) {
        const v = el.getAttribute(a);
        if (v && ID.test(v)) out.push(a + ' ' + v);
      }
    }
    return out;
  });
}
async function noRawIds(page, title) { expect(await rawIds(page), 'raw string ids shown: ' + (title || '')).toEqual([]); }
async function insideWindow(page, loc, what) {
  await expect(loc, what).toBeVisible();
  const b = await loc.boundingBox();
  const v = page.viewportSize();
  expect(b.y, what + ' top').toBeGreaterThanOrEqual(-0.5);
  expect(b.y + b.height, what + ' bottom is inside the window').toBeLessThanOrEqual(v.height + 0.5);
  expect(b.x, what + ' left').toBeGreaterThanOrEqual(-0.5);
  expect(b.x + b.width, what + ' right').toBeLessThanOrEqual(v.width + 0.5);
}
const bar = (page) => page.locator('.sounds .draw-actions');

test('layout: Draw a wave takes the whole stage; its strips and its bottom bar are inside the window', async ({ page }) => {
  await openSimple(page);
  const size = await layout(page);
  await card(page, 'saw-down').click();
  await settled(page);
  // No library list, no right-hand column, no header line over the panel.
  await expect(page.locator('.sounds .sound-family:visible')).toHaveCount(0);
  await expect(page.locator('.sounds .sound-panel')).toBeHidden();
  await expect(page.locator('.sounds .sounds-head')).toBeHidden();
  await expect(page.locator('.sounds .make-way')).toHaveText(['New from scratch', 'Copy a sound', 'Blend two', 'Draw a wave']);
  await expect(page.locator('.describe-word:visible, .make-describe:visible, .make-blend-panel:visible')).toHaveCount(0);
  await expect(page.getByText('Draw the shape of the sound; the chip plays the closest it can').filter({ visible: true })).toHaveCount(0);
  await expect(page.locator('.draw-title')).toHaveCount(1);
  // The panel has the stage's width (the way list takes up to 200 px on a desktop).
  const stage = await page.locator('.sounds').boundingBox();
  const wave = await panel(page).boundingBox();
  expect(wave.width).toBeGreaterThanOrEqual(stage.width - (size === 'desktop' ? 220 : 40));
  // The bottom bar: Play, Test it at, Before and Now, Undo, Use it, Keep in My sounds.
  await expect(bar(page).locator('.draw-play')).toHaveText('Play');
  await expect(bar(page).locator('.draw-testat')).toHaveText('Test it at');
  await expect(bar(page).locator('.draw-note')).toHaveText(['Low C2', 'Middle C4', 'High C6']);
  await expect(bar(page).locator('.draw-version')).toHaveText(['Before', 'Now']);
  await expect(bar(page).locator('.draw-undo')).toHaveText('Undo');
  await expect(bar(page).locator('.make-use')).toHaveText('Use it for this sound');
  await expect(bar(page).locator('.make-keep')).toHaveText('Keep in My sounds');
  await expect(page.locator('.status-hint')).toHaveText('Pick a tone · click or drag across a strip to set its blocks · Shift+drag for a straight line · every change plays');
  // Everything the board shows without scrolling is in the window, at 1440 x 900 and at 1024 x 768.
  if (size !== 'phone') {
    await insideWindow(page, panel(page).locator('.draw-strips'), 'the strips');
    await insideWindow(page, panel(page).locator('.draw-hearing'), 'the You hear picture');
    for (const sel of ['.draw-play', '.draw-note', '.draw-version', '.draw-undo', '.make-use', '.make-keep']) await insideWindow(page, bar(page).locator(sel).first(), sel);
    // The page itself does not scroll.
    expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
  }
  await noRawIds(page, size);
});

test('layout: the cards wrap as the board wraps them', async ({ page }) => {
  await openSimple(page);
  if (await layout(page) !== 'desktop') test.skip(true, 'the card rows are a desktop board');
  const rows = await page.evaluate(() => {
    const by = {};
    document.querySelectorAll('.draw-wave .draw-card').forEach((c) => { const y = Math.round(c.getBoundingClientRect().top / 30); (by[y] = by[y] || []).push(c.querySelector('.draw-card-name').textContent); });
    return Object.values(by).map((r) => r.length);
  });
  expect(rows).toEqual([7, 7]);
  const groups = await page.evaluate(() => [...document.querySelectorAll('.draw-wave .draw-group')].map((g) => [Math.round(g.getBoundingClientRect().top / 30), g.querySelector('.draw-group-title').textContent]));
  const firstRow = groups.filter((g) => g[0] === groups[0][0]).map((g) => g[1]);
  expect(firstRow).toEqual(['Plain', 'The buzz', 'Buzz and square together']);
});

test('no raw string id shows on any Draw a wave state, in either view', async ({ page }) => {
  await openSimple(page);
  await noRawIds(page, 'simple, opened');
  for (const [way, more] of [['saw-down', false], ['once-fall', true], ['slow-triangle', true], ['level', true]]) {
    if (more) await panel(page).locator('.draw-page[data-page="more"]').click();
    await card(page, way).click();
    await noRawIds(page, way);
  }
  for (const m of ['blocks', 'line']) { await panel(page).locator(`.draw-mode[data-mode="${m}"]`).click(); await settled(page); await noRawIds(page, m); }
  await panel(page).locator('.draw-menu-button').click();
  await noRawIds(page, 'menu open');
  // The Sounds stage's other ways in, and the library, with the effects button.
  await page.locator('.sounds .make-way', { hasText: 'New from scratch' }).click();
  await noRawIds(page, 'new from scratch');
});

test('the Sounds stage never shows a string the menus bundle would have loaded', async ({ page }) => {
  await ready(page);
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'simple' }));
  await page.locator('.stage-tab', { hasText: 'Sounds' }).first().click();
  await expect(page.locator('.sounds')).toBeVisible();
  await noRawIds(page, 'the library');
  await expect(page.locator('.sounds-effects')).toHaveText('Sound effects…');
});
