// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-001, SND-002, SND-003, BGN-005, NFR-008. The Pro Sound stage, the
// Instrument Studio (roadmap M4.2, board desktop-04): opened from the stage
// tab and from F2, loaded on first use; the three views edit the same lines;
// drawing, a line, the loop, Start from, the settings, the envelope shapes,
// the keyboard; every change one step of undo. Review pictures go to
// the review folder (tests/helpers/review-dir.js).
'use strict';
const path = require('node:path');
const { test, expect } = require('../helpers/clean-page.js');
const { reviewDir } = require('../helpers/review-dir.js');
const { startInPro } = require('../helpers/start-in-pro.js');
const { chip, putAway } = require('../helpers/toolbar-choice.js');

startInPro(test);

const REVIEW = reviewDir();

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
  await page.evaluate(() => window.App.ui.app.store.set({ start: false }));
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const studio = (page) => page.locator('section.studio');
// An instrument of the song as the editors hold it (the song holds it stored, FMT-032).
const sample = (page, i = 0) => page.evaluate((n) => JSON.parse(JSON.stringify(window.App.core.instrumentForm.editable(window.App.ui.app.store.state.song.samples[n]))), i);
const volumes = async (page) => (await sample(page)).frames.map((f) => f.volume);

async function openStudio(page) {
  await page.evaluate(async () => {
    await window.App.load('instrument');
    const song = window.App.core.createSong({ rows: 32 });
    const chips = window.App.presets.instrumentChips;
    song.samples = ['pluck', 'buzzBass', 'kick'].map((id) => chips.make(id));
    song.samples[0].name = 'Lead square';
    song.samples[0].frames = song.samples[0].frames.slice(0, 8);
    song.samples[0].loop = 7;
    window.App.core.storeInstruments(song);
    song.patterns[0].channels['1B'][0] = { note: 60, sample: 1 };
    song.patterns[1] = JSON.parse(JSON.stringify(song.patterns[0]));
    song.patterns[1].channels['1C'][4] = { note: 62, sample: 1 };
    window.App.ui.app.store.setSong(song);
    window.App.ui.app.store.set({ view: 'pro', instrument: 0, stage: 'write' });
  });
  await page.locator('.stage-tab[data-stage="sound"]').click();
  await expect(studio(page)).toBeVisible();
}
// The place on a lane of a bar and a height (0 top, 1 bottom).
async function laneAt(page, lane, bar, fraction) {
  const box = await studio(page).locator('.lane-svg.lane-' + lane).boundingBox();
  const bars = await page.evaluate(() => window.App.ui.instrumentModel.barCount(window.App.core.instrumentForm.editable(window.App.ui.app.store.state.song.samples[window.App.ui.app.store.state.instrument])));
  return { x: box.x + box.width * (bar + 0.5) / bars, y: box.y + box.height * fraction };
}

test('the stage loads on first use, and F2 opens it', async ({ page }) => {
  await page.evaluate(() => { window.App.ui.app.store.set({ view: 'pro', stage: 'write' }); });
  expect(await page.locator('section.studio').count()).toBe(0);
  expect(await page.evaluate(() => window.App.files.start.some((f) => /instrument/.test(f)))).toBe(false);
  await page.keyboard.press('F2');
  await expect(studio(page)).toBeVisible();
  expect(await page.evaluate(() => window.App.ui.app.store.state.stage)).toBe('sound');
  await page.locator('.stage-tab[data-stage="write"]').click();
  await expect(studio(page)).toBeHidden();
});

test('the head: the name, the three views, Start from and Test', async ({ page }) => {
  await openStudio(page);
  await expect(studio(page).locator('.studio-name')).toHaveText('01 · Lead square');
  await expect(studio(page).locator('.studio-views').getByRole('radio', { name: 'Draw', exact: true })).toHaveAttribute('aria-checked', 'true');
  for (const v of ['Simple', 'Draw', 'Advanced']) await expect(studio(page).locator('.studio-views').getByRole('radio', { name: v, exact: true })).toHaveCount(1);
  await expect(studio(page).locator('.studio-chips .chip')).toHaveText(['Pluck', 'Buzz bass', 'Kick', 'Snare', 'Hat', 'Tom', 'Clap', 'Flute', 'Pad']);
  await expect(studio(page).locator('.studio-test')).toHaveText('Test C-3');
  await expect(studio(page).locator('.lane-row')).toHaveCount(4);
  const d = await studio(page).locator('.wave-path').getAttribute('d');
  expect(d.length).toBeGreaterThan(500);
});

test('dragging on the Volume lane draws bars, as one step of undo', async ({ page }) => {
  await openStudio(page);
  const before = await volumes(page);
  const a = await laneAt(page, 'volume', 1, 0.5);
  const b = await laneAt(page, 'volume', 4, 0.5);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 6 });
  await page.mouse.up();
  const after = await volumes(page);
  expect(after).not.toEqual(before);
  for (const i of [1, 2, 3, 4]) { expect(after[i]).toBeGreaterThanOrEqual(6); expect(after[i]).toBeLessThanOrEqual(9); }
  expect(after[0]).toBe(before[0]);
  expect(after[6]).toBe(before[6]);
  await page.evaluate(() => window.App.ui.app.store.undo());
  expect(await volumes(page)).toEqual(before);
});

test('Shift-drag draws a straight line and Alt-click sets the loop', async ({ page }) => {
  await openStudio(page);
  const a = await laneAt(page, 'volume', 0, 0.02);
  const b = await laneAt(page, 'volume', 7, 0.98);
  await page.keyboard.down('Shift');
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 5 });
  await page.mouse.up();
  await page.keyboard.up('Shift');
  const v = await volumes(page);
  expect(v[0]).toBeGreaterThanOrEqual(14);
  expect(v[7]).toBeLessThanOrEqual(1);
  for (let i = 1; i < 8; i++) expect(v[i]).toBeLessThanOrEqual(v[i - 1]);
  const c = await laneAt(page, 'pitch', 3, 0.5);
  await page.keyboard.down('Alt');
  await page.mouse.click(c.x, c.y);
  await page.keyboard.up('Alt');
  expect((await sample(page)).loop).toBe(3);
  await expect(studio(page).locator('[data-setting-unit="loop"]')).toHaveText('→ 7');
});

test('the loop shows both ends on every lane, with the frames between them shaded', async ({ page }) => {
  await openStudio(page);
  const s = await sample(page);
  const bars = await page.evaluate(() => window.App.ui.instrumentModel.barCount(window.App.core.instrumentForm.editable(window.App.ui.app.store.state.song.samples[0])));
  for (const lane of ['volume', 'pitch', 'noise', 'mix']) {
    const svg = studio(page).locator('.lane-svg.lane-' + lane);
    const lines = await svg.locator('.loop-line').evaluateAll((els) => els.map((e) => Number(e.getAttribute('x1'))).sort((a, b) => a - b));
    expect(lines.length).toBe(2);
    expect(lines[0]).toBe(s.loop * 32);
    expect(lines[1]).toBeGreaterThan((bars - 0.1) * 32 - 1);
    const shade = await svg.locator('.lane-loop').evaluate((e) => [Number(e.getAttribute('x')), Number(e.getAttribute('width'))]);
    expect(shade).toEqual([s.loop * 32, (bars - s.loop) * 32]);
  }
});

test('each setting is one box holding its value and its unit', async ({ page }) => {
  await openStudio(page);
  const want = { length: ['8', 'frames'], loop: ['7', '→ 7'], speed: ['1', 'frame / step'], 'base-volume': ['15', ''] };
  for (const name of Object.keys(want)) {
    const input = studio(page).locator('[data-setting="' + name + '"]');
    const boxEl = input.locator('xpath=ancestor::*[contains(@class,"value-box")][1]');
    await expect(boxEl).toHaveCount(1);
    expect(await input.inputValue()).toBe(want[name][0]);
    const unit = want[name][1];
    if (unit) await expect(boxEl.locator('.value-unit')).toHaveText(unit);
    else await expect(boxEl.locator('.value-unit')).toHaveCount(0);
  }
  await expect(studio(page).locator('.setting-note')).toHaveCount(0);
});

test('the Used in card fits the settings column at 1440 x 900', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openStudio(page);
  await page.evaluate(() => window.App.ui.app.store.set({ instrument: 1 }));
  const used = studio(page).locator('.studio-panel .panel-card', { hasText: 'Used in' });
  await expect(used).toBeVisible();
  const r = await page.evaluate(() => { const p = document.querySelector('.studio-panel'); const c = [...p.querySelectorAll('.panel-card')].pop(); return { bottom: c.getBoundingClientRect().bottom, panel: p.getBoundingClientRect().bottom, over: p.scrollHeight - p.clientHeight }; });
  expect(r.over).toBeLessThanOrEqual(0);
  expect(r.bottom).toBeLessThanOrEqual(r.panel);
});

test('Speed has its own hover help, saying it changes the view and not the sound', async ({ page }) => {
  await openStudio(page);
  await expect(studio(page).locator('.setting', { hasText: 'Speed' })).toHaveAttribute('data-help', 'studio.speed');
});

test('the Mix lane switches the tone, noise and envelope of a bar', async ({ page }) => {
  await openStudio(page);
  const noiseRow = await laneAt(page, 'mix', 2, 0.5);
  await page.mouse.click(noiseRow.x, noiseRow.y);
  expect((await sample(page)).frames[2].noise).toBe(true);
  const envRow = await laneAt(page, 'mix', 2, 0.9);
  await page.mouse.click(envRow.x, envRow.y);
  expect((await sample(page)).frames[2].env).toBe(true);
  await page.mouse.click(noiseRow.x, noiseRow.y);
  expect((await sample(page)).frames[2].noise).toBe(false);
});

test('Start from replaces the lines and keeps the name; Undo brings them back', async ({ page }) => {
  await openStudio(page);
  const before = await sample(page);
  await (await chip(page, 'Flute')).click();
  await putAway(page);
  const flute = await sample(page);
  expect(flute.name).toBe('Lead square');
  expect(flute.frames.length).toBe(12);
  await page.evaluate(() => window.App.ui.app.store.undo());
  expect(await sample(page)).toEqual(before);
});

test('in a list whose ids are not its places: Start from keeps the slot\'s id; a new instrument takes the lowest free id and is chosen (FMT-033)', async ({ page }) => {
  await openStudio(page);
  // The list as [kick (2), Lead square (0)]: Buzz bass deleted, kick moved to the top.
  await page.evaluate(() => {
    const s = window.App.ui.app.store, core = window.App.core;
    s.edit((sg) => { core.deleteItems(sg, 'instruments', [1]); core.moveItems(sg, 'instruments', [1], 0); return true; });
    s.set({ instrument: 0, panels: { left: 'docked' } });
  });
  const ids = () => page.evaluate(() => { const sg = window.App.ui.app.store.state.song; return sg.samples.map((x, i) => window.App.core.instrumentIdAt(sg, i)); });
  expect(await ids()).toEqual([2, 0]);
  await expect(studio(page).locator('.studio-title')).toContainText('Lead square');
  await (await chip(page, 'Flute')).click();
  await putAway(page);
  expect((await sample(page, 1)).frames.length).toBe(12);
  expect(await ids()).toEqual([2, 0]);
  expect(await page.evaluate(() => window.App.core.validateSong(window.App.ui.app.store.state.song).ok)).toBe(true);
  await page.locator('.project .section-head[data-section="instruments"] button').last().click();
  await expect.poll(ids).toEqual([2, 0, 1]);
  expect(await page.evaluate(() => window.App.ui.app.store.state.instrument)).toBe(1);
  expect(await page.evaluate(() => window.App.core.validateSong(window.App.ui.app.store.state.song).ok)).toBe(true);
});

test('the settings: Length, Loop, Base volume and Speed', async ({ page }) => {
  await openStudio(page);
  const set = async (name, value) => {
    const box = studio(page).locator('[data-setting="' + name + '"]');
    await box.fill(value);
    await box.dispatchEvent('change');
  };
  await set('length', '12');
  expect((await sample(page)).frames.length).toBe(12);
  await set('loop', '5');
  expect((await sample(page)).loop).toBe(5);
  await set('base-volume', '8');
  expect(Math.max(...await volumes(page))).toBe(8);
  await set('speed', '2');
  await expect(studio(page).locator('.ruler-mark')).toHaveCount(6);
  await page.evaluate(() => window.App.ui.app.store.undo());
  await expect(studio(page).locator('.ruler-mark')).toHaveCount(12);
});

test('the envelope shapes are thumbnails, and Follows note switches', async ({ page }) => {
  await openStudio(page);
  await expect(studio(page).locator('.shape-button')).toHaveCount(8);
  // Each picture's hover title and label give its number and name (help text W.14, W.17); only the chosen shape's name is shown, on one line.
  const names = { 8: 'Sawtooth down', 9: 'Fade once', 10: 'Triangle', 11: 'Fade, then loud', 12: 'Sawtooth up', 13: 'Rise and hold', 14: 'Triangle (rising first)', 15: 'Rise once, then silent' };
  for (const n of Object.keys(names)) {
    const b = studio(page).locator('.shape-button[data-shape="' + n + '"]');
    await expect(b).toHaveAttribute('aria-label', 'Envelope shape ' + n + ': ' + names[n]);
    await expect(b).toHaveAttribute('data-help-tip', 'Envelope shape ' + n + ': ' + names[n]);
  }
  await expect(studio(page).locator('.shape-name')).toHaveCount(0);
  await expect(studio(page).locator('.shape-chosen')).toHaveText('');
  await studio(page).locator('.shape-button[data-shape="14"]').click();
  await expect(studio(page).locator('.shape-chosen')).toHaveText('Triangle (rising first)');
  expect(await studio(page).locator('.shape-chosen').evaluate((e) => e.getBoundingClientRect().height < 24)).toBe(true);
  // The shape and Follows note are the instrument's own envelope, which the song plays and exports.
  expect((await sample(page)).envelope).toEqual({ shape: 14, followsNote: true });
  await expect(studio(page).locator('.shape-button[data-shape="14"]')).toHaveAttribute('aria-checked', 'true');
  await studio(page).locator('[data-setting="follows-note"]').click();
  expect((await sample(page)).envelope.followsNote).toBe(false);
  await studio(page).locator('[data-setting="follows-note"]').click();
  expect((await sample(page)).envelope.followsNote).toBe(true);
  expect((await sample(page)).meta || {}).not.toHaveProperty('envShape');
});

test('clicking the chosen shape again removes the envelope, in one undo step', async ({ page }) => {
  await openStudio(page);
  // An instrument with no envelope of its own shows no shape chosen.
  await expect(studio(page).locator('.shape-button[aria-checked="true"]')).toHaveCount(0);
  await studio(page).locator('.shape-button[data-shape="14"]').click();
  expect((await sample(page)).envelope).toEqual({ shape: 14, followsNote: true });
  const chosen = studio(page).locator('.shape-button[data-shape="14"]');
  await expect(chosen).toHaveAttribute('aria-checked', 'true');
  await expect(chosen).toHaveAttribute('data-help', 'studio.env.off');
  await expect(studio(page).locator('.shape-button[data-shape="12"]')).toHaveAttribute('data-help', 'sound.env-shape');
  await chosen.click();
  expect((await sample(page)).envelope).toBe(undefined);
  await expect(studio(page).locator('.shape-button[aria-checked="true"]')).toHaveCount(0);
  await page.evaluate(() => window.App.ui.app.store.undo());
  expect((await sample(page)).envelope).toEqual({ shape: 14, followsNote: true });
  await expect(studio(page).locator('.shape-button[data-shape="14"]')).toHaveAttribute('aria-checked', 'true');
});

test('the buzz pitch is shown when Follows note is off, and is the instrument envelope period', async ({ page }) => {
  await openStudio(page);
  await page.evaluate(() => window.App.ui.app.store.set({ instrument: 1 }));
  await expect(studio(page).locator('[data-setting="env-period"]')).toHaveCount(0);
  await studio(page).locator('[data-setting="follows-note"]').click();
  const box = studio(page).locator('[data-setting="env-period"]');
  await expect(box).toHaveValue('256');
  await expect(studio(page).locator('.setting[data-help="studio.env.period"] .setting-label')).toHaveText('Buzz pitch');
  await box.fill('600');
  await box.dispatchEvent('change');
  expect((await sample(page, 1)).envelope).toEqual({ shape: 8, followsNote: false, period: 600 });
  await expect(studio(page).locator('.setting[data-help="studio.env.period"] .setting-label')).toHaveText('Buzz pitch');
  await expect(box).toHaveValue('600');
  // The song's notes of it play that period.
  const period = await page.evaluate(() => {
    const song = window.App.ui.app.store.state.song;
    const f = window.App.core.sequenceSong(song).frames[0];
    return f[11] | (f[12] << 8);
  });
  expect(period).toBe(600);
  await studio(page).locator('[data-setting="follows-note"]').click();
  await expect(studio(page).locator('[data-setting="env-period"]')).toHaveCount(0);
  expect((await sample(page, 1)).envelope).toEqual({ shape: 8, followsNote: true, period: 600 });
});

test('Used in names the patterns and channels; the list picks the instrument shown', async ({ page }) => {
  await openStudio(page);
  await expect(studio(page).locator('.used-list')).toHaveText('Not used yet');
  await page.evaluate(() => window.App.ui.app.store.set({ instrument: 1 }));
  await expect(studio(page).locator('.used-list')).toHaveText('Patterns 00, 01 · channels B, C');
  await expect(studio(page).locator('.studio-name')).toHaveText('02 · Buzz bass');
});

test('Simple, Draw and Advanced edit the same lines', async ({ page }) => {
  await openStudio(page);
  await studio(page).locator('.studio-views').getByRole('radio', { name: 'Advanced', exact: true }).click();
  await expect(studio(page).locator('.adv-table tbody tr')).toHaveCount(8);
  const cell = studio(page).locator('tr[data-frame="3"] input[data-field="volume"]');
  await cell.fill('2');
  await cell.dispatchEvent('change');
  expect((await volumes(page))[3]).toBe(2);
  await studio(page).locator('.studio-views').getByRole('radio', { name: 'Draw', exact: true }).click();
  expect((await volumes(page))[3]).toBe(2);
  await studio(page).locator('.studio-views').getByRole('radio', { name: 'Simple', exact: true }).click();
  const fade = studio(page).locator('input[data-simple="fade"]');
  await fade.fill('1');
  await fade.dispatchEvent('change');
  const s = await sample(page);
  expect(s.meta.simple.fade).toBe(1);
  expect(s.frames.length).toBe(16);
  await studio(page).locator('.studio-views').getByRole('radio', { name: 'Draw', exact: true }).click();
  await expect(studio(page).locator('.lane-row')).toHaveCount(4);
});

test('the computer keyboard plays keys: Z is the C of the octave, and the Test label follows', async ({ page }) => {
  await openStudio(page);
  await page.evaluate(() => window.App.ui.app.store.set({ octave: 4 }));
  await expect(page.locator('.dock .key-dock-range')).toHaveText('C-4 to C-6');
  await expect(page.locator('.dock .touch-dock .key[data-note="60"] .key-cap')).toHaveText('Z');
  await page.keyboard.press('z');
  await expect(studio(page).locator('.studio-test')).toHaveText('Test C-4');
  await expect(page.locator('.dock .key.lit')).toHaveAttribute('data-note', '60');
  await page.keyboard.press('q');
  await expect(studio(page).locator('.studio-test')).toHaveText('Test C-5');
});

test('Select then Delete cuts the frames out, one step of undo', async ({ page }) => {
  await openStudio(page);
  await studio(page).locator('.studio-tools').getByRole('radio', { name: 'Select' }).click();
  const a = await laneAt(page, 'volume', 2, 0.5);
  const b = await laneAt(page, 'volume', 3, 0.5);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 3 });
  await page.mouse.up();
  await page.keyboard.press('Delete');
  expect((await sample(page)).frames.length).toBe(6);
  await page.evaluate(() => window.App.ui.app.store.undo());
  expect((await sample(page)).frames.length).toBe(8);
});

test('an instrument dragged from the list onto a channel chooses the channel and the instrument', async ({ page }) => {
  await openStudio(page);
  await page.locator('.stage-tab[data-stage="write"]').click();
  await page.evaluate(() => window.App.ui.app.store.set({ panels: { left: 'docked' } }));
  await expect(page.locator('.tracker-ch').first()).toBeVisible();
  await page.locator('.list-item').nth(2).dragTo(page.locator('.tracker-ch[data-channel="2"]'));
  const s = await page.evaluate(() => ({ c: window.App.ui.app.store.state.channel, i: window.App.ui.app.store.state.instrument }));
  expect(s).toEqual({ c: 2, i: 2 });
});

// FMT-032: an instrument the song holds as stored (its form's lanes and the
// label naming its editor) is edited as the table it is and stays stored.
test('an instrument held as stored is drawn on as its table, and stays stored', async ({ page }) => {
  await openStudio(page);
  await page.evaluate(() => {
    const st = window.App.ui.app.store;
    const song = JSON.parse(JSON.stringify(st.state.song));
    song.samples = song.samples.map((x) => window.App.core.instrumentForm.toStored(x));
    st.setSong(song);
    st.set({ view: 'pro', instrument: 0, stage: 'sound' });
  });
  const lines = () => page.evaluate(() => {
    const IF = window.App.core.instrumentForm;
    const x = window.App.ui.app.store.state.song.samples[0];
    return { stored: IF.isStored(x), volumes: IF.editable(x).frames.map((f) => f.volume), loop: IF.editable(x).loop };
  });
  const before = await lines();
  expect(before.stored).toBe(true);
  expect(before.volumes.length).toBe(8);
  const box = await studio(page).locator('.lane-svg.lane-volume').boundingBox();
  const at = (bar) => ({ x: box.x + box.width * (bar + 0.5) / 8, y: box.y + box.height * 0.5 });
  await page.mouse.move(at(1).x, at(1).y);
  await page.mouse.down();
  await page.mouse.move(at(4).x, at(4).y, { steps: 6 });
  await page.mouse.up();
  const after = await lines();
  expect(after.stored).toBe(true);
  for (const i of [1, 2, 3, 4]) { expect(after.volumes[i]).toBeGreaterThanOrEqual(6); expect(after.volumes[i]).toBeLessThanOrEqual(9); }
  expect(after.volumes[0]).toBe(before.volumes[0]);
  expect(after.loop).toBe(before.loop);
  expect(await page.evaluate(() => window.App.core.validateSong(window.App.ui.app.store.state.song, { firstNotes: false }).errors)).toEqual([]);
  await page.evaluate(() => window.App.ui.app.store.undo());
  expect(await lines()).toEqual(before);
});

test('review pictures: the Sound stage at 1440 x 900 and 1366 x 768', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'folder-chromium', 'pictures from one browser');
  await page.setViewportSize({ width: 1440, height: 900 });
  await openStudio(page);
  await studio(page).getByRole('button', { name: 'Buzz bass', exact: true }).click();
  await page.waitForTimeout(400);
  await page.mouse.move(2, 2);
  await page.screenshot({ path: path.join(REVIEW, 'desktop-04-sound.png') });
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.waitForTimeout(400);
  await page.mouse.move(2, 2);
  await page.screenshot({ path: path.join(REVIEW, 'desktop-04-sound-1366.png') });
});
