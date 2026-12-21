// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-002, UIX-013, UIX-021. Pro on a phone held on its side
// (docs/14-responsive-ui.md sections 1 and 2; boards phone-02 to phone-07,
// phone-31 and phone-33): the stage bar down the left
// with Write, Sound, Song, Convert and More; tracker rows of 38 px at 16 px
// type; one channel at a time, chosen by its tab or a swipe; the note pad in
// the tracker; the Sound lanes drawn by finger and pen; the Chords keys clear
// of the dock; every Pro control at least 44 px. As the boards: the top bar
// one row (the song, undo, Play, More) with the rest of the transport, the
// Layout and the Order in More; the row-wide columns as a Row tab after the
// channels; Sound one lane at a time with its switch under it; Convert's and
// Export's main buttons pinned at the foot; Notation's duration row over its
// keys. Review pictures go to capture-out/review/phone-pro/.
'use strict';
const path = require('node:path');
const { test, expect } = require('../helpers/clean-page.js');
const { startInPro } = require('../helpers/start-in-pro.js');
const { demoMod } = require('../helpers/mod-bytes.js');

startInPro(test);

const REVIEW = path.join(__dirname, '..', '..', 'capture-out', 'review', 'phone-pro');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  test.skip(await page.evaluate(() => document.getElementById('app').dataset.layout) !== 'phone', 'phone layouts only');
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
  await page.evaluate(async () => {
    await window.App.load('pro');
    const song = window.App.core.createSong({ rows: 32 });
    await window.App.load('instrument');
    const chips = window.App.presets.instrumentChips;
    song.samples = ['pluck', 'buzzBass', 'kick'].map((id) => chips.make(id)); window.App.core.storeInstruments(song);
    song.samples[0].name = 'Lead';
    song.samples[1].name = 'Bass';
    song.samples[2].name = 'Drums';
    const p = song.patterns[0];
    [[0, 0, 60], [0, 4, 64], [1, 0, 36], [2, 0, 48]].forEach(([c, r, n]) => { window.App.core.positionCells(p)[c][r] = Object.assign({}, window.App.core.positionCells(p)[c][r], { note: n, sample: c }); });
    window.App.ui.app.store.setSong(song);
    window.App.ui.app.store.set({ start: false, view: 'pro', stage: 'write', displayMode: 'tracker', channel: 0, row: 0, field: 'note', instrument: 0 });
  });
  await expect(page.locator('.editor-pro .tracker')).toBeVisible();
  await page.waitForTimeout(300);
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const state = (page, key) => page.evaluate((k) => window.App.ui.app.store.state[k], key);
const { goStage: goPage, backToSong } = require('../helpers/phone-nav.js');
const phoneTabs = (page) => page.locator('.edge-button');
const rect = (page, sel) => page.locator(sel).first().evaluate((e) => { const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, bottom: b.bottom, right: b.right }; });

// What a finger cannot hit: every control on screen under 44 px either way.
// The grid's cells, the lanes and the keys of a keyboard are surfaces, not
// buttons; UIX-002's one exception (drum boxes) is Simple's.
const smallControls = (page) => page.evaluate(() => [...document.querySelectorAll('#app button, #app select, #app [role=slider], #app input, #app [role=tab], #app [role=menuitem]')]
  .map((el) => [el, el.getBoundingClientRect()])
  .filter(([el, b]) => b.width > 0 && b.height > 0 && getComputedStyle(el).visibility !== 'hidden' && b.bottom > 0 && b.top < innerHeight && b.right > 0 && b.left < innerWidth
    && !el.closest('.tracker') && !el.closest('.piano') && !el.closest('.arp-piano') && !el.closest('.studio-touch-keys') && Math.min(b.width, b.height) < 43.5)
  .map(([el, b]) => (el.getAttribute('aria-label') || el.textContent.trim().slice(0, 24) || el.className) + ' ' + Math.round(b.width) + 'x' + Math.round(b.height)));

// The stage reached by its edge button and big button (boards phone-204 and phone-302); Pro's Share reads Export.
async function goStage(page, name) {
  const word = { write: 'Write', sound: 'Sound', arrange: 'Song', convert: 'Convert', chords: 'Chords', polish: 'Polish', export: 'Export' }[name];
  await goPage(page, word);
  // Export is a page of the Share edge button (board phone-279): the stage stays on Write.
  if (name === 'export') return;
  await expect.poll(() => state(page, 'stage')).toBe(name);
  await page.waitForTimeout(500);
}

// A finger: touch points sent straight to the page, as a screen does.
async function finger(page, points) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p) => ({ x: p.x, y: p.y, id: 1 })) });
  await send('touchStart', [points[0]]);
  for (const p of points.slice(1)) await send('touchMove', [p]);
  await send('touchEnd', []);
  await cdp.detach();
}
// A pen: pointer events of the pen kind.
async function pen(page, points) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type, p, buttons) => cdp.send('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: type === 'mouseMoved' && !buttons ? 'none' : 'left', buttons, clickCount: 1, pointerType: 'pen' });
  await send('mouseMoved', points[0], 0);
  await send('mousePressed', points[0], 1);
  for (const p of points.slice(1)) await send('mouseMoved', p, 1);
  await send('mouseReleased', points[points.length - 1], 0);
  await cdp.detach();
}
const line = (a, b, n) => { const pts = []; for (let i = 0; i <= n; i++) pts.push({ x: a.x + (b.x - a.x) * i / n, y: a.y + (b.y - a.y) * i / n }); return pts; };

test('the eight edge buttons down the right, Share reading Export (board phone-204); the seven stage tabs are not shown', async ({ page }) => {
  expect(await phoneTabs(page).allTextContents()).toEqual(['Sounds', 'Chords', 'Beats', 'Movements', 'Song', 'Versions', 'Export', 'Settings']);
  await expect(page.locator('.stage-tabs.pro-only:not(.pro-phone-tabs)')).toBeHidden();
  await expect(page.locator('.pro-phone-tabs')).toBeHidden();
  const v = page.viewportSize();
  const tabs = await phoneTabs(page).evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }));
  for (const b of tabs) { expect(b.w).toBeGreaterThanOrEqual(44); expect(b.h).toBeGreaterThanOrEqual(44); expect(b.x + b.w).toBeLessThanOrEqual(v.width + 1); expect(b.y + b.h).toBeLessThanOrEqual(v.height + 1); }
  for (const b of tabs) expect(b.x).toBeGreaterThan(v.width - 100);
  expect(tabs[0].y).toBeLessThan(tabs[7].y);
});

test('every Pro stage is reached from a list page, under Back to the song and the mini-player', async ({ page }) => {
  for (const name of ['chords', 'polish', 'export', 'sound', 'convert', 'arrange']) {
    await goStage(page, name);
    await expect(page.locator('.pp-header')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Back to the song' })).toBeVisible();
  }
  await backToSong(page);
  await expect.poll(() => state(page, 'stage')).toBe('write');
});

test('the tracker: rows 38 px tall at 16 px type', async ({ page }) => {
  const r = await page.locator('.editor-pro .tracker-row').first().evaluate((e) => ({ h: e.getBoundingClientRect().height, fs: parseFloat(getComputedStyle(e).fontSize) }));
  expect(r.h).toBeGreaterThanOrEqual(37.5);
  expect(r.h).toBeLessThanOrEqual(38.5);
  expect(r.fs).toBe(16);
});

test('one channel at a time: its tab chooses it, only its cells show and the grid has no sideways scroll', async ({ page }) => {
  const tabs = page.locator('.phone-channels [role=tab][data-channel]');
  await expect(tabs).toHaveCount(3);
  expect((await tabs.allTextContents()).map((s) => s.replace(/\s+/g, ' ').trim())).toEqual(['A Lead', 'B Bass', 'C Drums']);
  for (const b of await tabs.evaluateAll((els) => els.map((e) => e.getBoundingClientRect()))) { expect(b.height).toBeGreaterThanOrEqual(44); expect(b.width).toBeGreaterThanOrEqual(44); }
  const shown = () => page.evaluate(() => [...new Set([...document.querySelectorAll('.editor-pro .tracker-cell')].filter((c) => c.getBoundingClientRect().width > 0).map((c) => Number(c.dataset.channel)))]);
  expect(await shown()).toEqual([0]);
  await tabs.nth(1).click();
  expect(await state(page, 'channel')).toBe(1);
  await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
  expect(await shown()).toEqual([1]);
  const grid = await page.locator('.editor-pro .tracker').evaluate((g) => ({ over: g.scrollWidth - g.clientWidth, right: g.getBoundingClientRect().right }));
  expect(grid.over).toBeLessThanOrEqual(1);
  expect(grid.right).toBeLessThanOrEqual(page.viewportSize().width + 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test('a swipe across the grid changes the channel: to the left goes on, to the right goes back', async ({ page }) => {
  const g = await rect(page, '.editor-pro .tracker');
  const y = g.y + Math.min(g.h / 2, 120);
  await finger(page, line({ x: g.x + g.w * 0.8, y }, { x: g.x + g.w * 0.2, y: y + 6 }, 6));
  await expect.poll(() => state(page, 'channel')).toBe(1);
  await finger(page, line({ x: g.x + g.w * 0.8, y }, { x: g.x + g.w * 0.2, y }, 6));
  await expect.poll(() => state(page, 'channel')).toBe(2);
  await finger(page, line({ x: g.x + g.w * 0.2, y }, { x: g.x + g.w * 0.8, y }, 6));
  await expect.poll(() => state(page, 'channel')).toBe(1);
  // An up-and-down drag is a scroll, not a swipe.
  await finger(page, line({ x: g.x + g.w / 2, y: y + 60 }, { x: g.x + g.w / 2 + 20, y: y - 40 }, 6));
  await page.waitForTimeout(200);
  expect(await state(page, 'channel')).toBe(1);
});

test('the note pad in the tracker: octave buttons, one octave of keys, Rest, Delete and Step; a key writes its note', async ({ page }) => {
  const pad = page.locator('.editor-pro .touch-dock');
  await expect(pad).toBeVisible();
  await expect(pad.getByRole('button', { name: 'Octave down' })).toBeVisible();
  await expect(pad.getByRole('button', { name: 'Octave up' })).toBeVisible();
  const keys = pad.locator('.piano-key:visible');
  await expect(keys).toHaveCount(12);
  await expect(pad.getByRole('button', { name: 'Rest', exact: true })).toBeVisible();
  await expect(pad.getByRole('button', { name: 'Delete', exact: true })).toBeVisible();
  await expect(pad.locator('.touch-step')).toBeVisible();
  // The pad is inside the screen and above the stage bar.
  const p = await rect(page, '.editor-pro .touch-dock');
  const v = page.viewportSize();
  expect(p.right).toBeLessThanOrEqual(v.width + 1);
  expect(p.bottom).toBeLessThanOrEqual(v.height + 1);
  for (const b of await pad.locator('button:visible:not(.piano-key), select:visible').evaluateAll((els) => els.map((e) => e.getBoundingClientRect()))) {
    expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(43.5);
  }
  await page.evaluate(() => window.App.ui.app.store.set({ editMode: true, octave: 4, row: 2, channel: 0, field: 'note' }));
  await pad.locator('.piano-key[data-key="c"]').dispatchEvent('pointerdown', { button: 0, pointerType: 'touch', isPrimary: true });
  const cell = await page.evaluate(() => window.App.ui.app.store.state.song.patterns[0].channels['1A'][2].note);
  expect(cell).toBe(64); // E in octave 4: the third white key
  // The step chooser sets how far the cursor moves after a note.
  await pad.locator('.touch-step').selectOption('2');
  expect(await state(page, 'step')).toBe(2);
});

for (const name of ['write', 'sound', 'chords', 'arrange', 'convert', 'polish', 'export']) {
  test('Pro ' + name + ': every control at least 44 px and no sideways page scroll', async ({ page }) => {
    await goStage(page, name);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    expect(await smallControls(page)).toEqual([]);
  });
}

test('Sound: the Volume lane takes the width, and a finger and a pen both draw on it', async ({ page }) => {
  await goStage(page, 'sound');
  const lane = page.locator('section.studio .lane-svg.lane-volume');
  await lane.scrollIntoViewIfNeeded();
  const box = await lane.boundingBox();
  expect(box.width).toBeGreaterThanOrEqual(page.viewportSize().width * 0.5);
  const bars = await page.evaluate(() => { const s = window.App.ui.app.store.state; return window.App.ui.instrumentModel.barCount(window.App.core.instrumentForm.editable(s.song.samples[s.instrument])); });
  const at = (bar, f) => ({ x: box.x + box.width * (bar + 0.5) / bars, y: box.y + box.height * f });
  const vol = () => page.evaluate(() => { const s = window.App.ui.app.store.state; return window.App.core.instrumentForm.editable(s.song.samples[s.instrument]).frames.map((f) => f.volume); });
  await finger(page, line(at(1, 0.95), at(4, 0.95), 6));
  let v = await vol();
  expect(v[1]).toBeLessThanOrEqual(2);
  expect(v[4]).toBeLessThanOrEqual(2);
  await pen(page, line(at(1, 0.05), at(4, 0.05), 6));
  v = await vol();
  expect(v[1]).toBeGreaterThanOrEqual(13);
  expect(v[4]).toBeGreaterThanOrEqual(13);
});

test('Chords: every arpeggio key is clear of the dock and inside the screen', async ({ page }) => {
  await goStage(page, 'chords');
  const keys = page.locator('.arp-piano .arp-key');
  await expect(keys.first()).toBeVisible();
  const v = page.viewportSize();
  const bars = await page.evaluate(() => ['.dock', '.pro-phone-tabs'].map((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return r.height > 0 ? { x: r.x, y: r.y, right: r.right, bottom: r.bottom } : null; }).filter(Boolean));
  const list = await keys.evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, right: r.right, bottom: r.bottom }; }));
  for (const k of list) {
    expect(k.bottom).toBeLessThanOrEqual(v.height + 1);
    expect(k.right).toBeLessThanOrEqual(v.width + 1);
    for (const b of bars) {
      const overlap = k.x < b.right - 1 && k.right > b.x + 1 && k.y < b.bottom - 1 && k.bottom > b.y + 1;
      expect(overlap).toBe(false);
    }
  }
});

// The top bar's More (board phone-02's dots at the right).
const topMore = (page) => page.locator('.topbar .pro-more');
const moreMenu = (page) => page.getByRole('menu', { name: 'More' });
const shown = (page, sel) => page.locator(sel).evaluateAll((els) => els.filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0; }).length);

test('the top bar is one row as board phone-203: Menu, the song with where under it, the display-mode chips, undo, Stop, Play, Record and More', async ({ page }) => {
  const bar = await rect(page, '#app > .topbar');
  expect(bar.h).toBeLessThanOrEqual(64);
  for (const sel of ['.topbar .menu-button', '.topbar .song-title', '.topbar .pp-where', '.topbar .mode-chips', '.topbar [data-help="top.undo"]', '.topbar [data-help="transport.stop"]', '.topbar [data-help="transport.play"]', '.topbar [data-help="transport.edit-mode"]', '.topbar .pro-more']) {
    const b = await rect(page, sel);
    expect(b.w, sel).toBeGreaterThan(0);
    expect(b.y, sel).toBeGreaterThanOrEqual(bar.y - 1);
    expect(b.bottom, sel).toBeLessThanOrEqual(bar.bottom + 1);
  }
  await expect(page.locator('.topbar .pp-where')).toContainText(/of \d+:\d\d/);
  const xs = [];
  for (const sel of ['.topbar .menu-button', '.topbar .song-title', '.topbar .mode-chips', '.topbar [data-help="top.undo"]', '.topbar [data-help="transport.stop"]', '.topbar [data-help="transport.play"]', '.topbar .pro-more']) xs.push((await rect(page, sel)).x);
  expect([...xs].sort((a, b) => a - b)).toEqual(xs);
  const play = await rect(page, '.topbar [data-help="transport.play"]');
  expect(play.w).toBeGreaterThanOrEqual(48);
  for (const sel of ['[data-help="transport.loop"]', '[data-help="transport.follow"]', '[data-help="transport.position"]', '[data-help="top.redo"]', '.project-toggle', '.view-switch']) {
    expect(await shown(page, '#app > .topbar ' + sel), sel).toBe(0);
  }
  expect(await page.evaluate(() => { const t = document.querySelector('#app > .topbar'); return t.scrollWidth - t.clientWidth; })).toBeLessThanOrEqual(1);
});

test('More in the top bar holds the project panel, Stop, Edit mode, Loop, Follow, the position, the Layout and the Order', async ({ page }) => {
  await topMore(page).click();
  const menu = moreMenu(page);
  await expect(menu).toBeVisible();
  for (const name of ['Project', 'Stop', 'Edit mode', 'Loop pattern', 'Follow playback', 'Timeline', 'Classic', 'Standard', 'Chip order', 'Simple']) {
    await expect(menu.getByRole(/^(Timeline|Classic|Standard|Chip order)$/.test(name) ? 'menuitemradio' : /^(Edit mode|Loop pattern|Follow playback)$/.test(name) ? 'menuitemcheckbox' : 'menuitem', { name, exact: true }), name).toBeVisible();
  }
  await expect(menu.locator('.more-position')).toContainText('Position');
  // Each does what its control does, and shows its state.
  const loop = await state(page, 'loop');
  await menu.getByRole('menuitemcheckbox', { name: 'Loop pattern' }).click();
  expect(await state(page, 'loop')).toBe(!loop);
  await topMore(page).click();
  await expect(moreMenu(page).getByRole('menuitemcheckbox', { name: 'Loop pattern' })).toHaveAttribute('aria-checked', String(!loop));
  await moreMenu(page).getByRole('menuitemradio', { name: 'Classic', exact: true }).click();
  expect(await state(page, 'proLayout')).toBe('classic');
  await topMore(page).click();
  await expect(moreMenu(page).getByRole('menuitemradio', { name: 'Classic', exact: true })).toHaveAttribute('aria-checked', 'true');
  await moreMenu(page).getByRole('menuitem', { name: 'Project', exact: true }).click();
  await expect(page.locator('.project:not(.collapsed)')).toBeVisible();
  // The menus are one tap away: the Menu button opens the hub page (board phone-215), not a sheet.
  await page.locator('.topbar .menu-button').click();
  await expect(page.locator('.pp-header .pp-title')).toHaveText('Menu');
  await expect(page.locator('.menu-panel')).toHaveCount(0);
});

test('the Layout and Order switches are not on the phone toolbar', async ({ page }) => {
  expect(await shown(page, '.editor-pro > .toolbar [data-layout], .editor-pro > .toolbar [data-order]')).toBe(0);
  expect(await shown(page, '.editor-pro > .toolbar .toolbar-label')).toBe(0);
});

test('no toolbar row on the phone: the Inspector, the spread note, the column switches and New pattern are in More', async ({ page }) => {
  expect(await shown(page, '.editor-pro > .toolbar')).toBe(0);
  await topMore(page).click();
  const menu = moreMenu(page);
  await expect(menu.getByRole('menuitemcheckbox', { name: 'Inspector', exact: true })).toBeVisible();
  await expect(menu.locator('.more-spread')).toContainText('Spread');
  for (const name of ['Volumes', 'Effects']) await expect(menu.getByRole('menuitemcheckbox', { name, exact: true }), name).toBeVisible();
  await expect(menu.getByRole('menuitem', { name: 'New pattern', exact: true })).toBeVisible();
  // Each does what its button did, and shows its state.
  const volumes = await page.evaluate(() => window.App.ui.app.store.state.columns.volumes);
  await menu.getByRole('menuitemcheckbox', { name: 'Volumes', exact: true }).click();
  expect(await page.evaluate(() => window.App.ui.app.store.state.columns.volumes)).toBe(!volumes);
  await topMore(page).click();
  await expect(moreMenu(page).getByRole('menuitemcheckbox', { name: 'Volumes', exact: true })).toHaveAttribute('aria-checked', String(!volumes));
  const open = await page.evaluate(() => window.App.ui.app.store.state.panels.right === 'docked');
  await moreMenu(page).getByRole('menuitemcheckbox', { name: 'Inspector', exact: true }).click();
  expect(await page.evaluate(() => window.App.ui.app.store.state.panels.right === 'docked')).toBe(!open);
  const patterns = await page.evaluate(() => window.App.ui.app.store.state.song.patterns.length);
  await topMore(page).click();
  await moreMenu(page).getByRole('menuitem', { name: 'New pattern', exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.App.ui.app.store.state.song.patterns.length)).toBe(patterns + 1);
});

test('the channel header on a phone is only the room bar, a thin strip under the tabs; the grid has the rows back', async ({ page }) => {
  const head = await rect(page, '.editor-pro .tracker-head');
  expect(head.h, 'the head strip').toBeLessThanOrEqual(14);
  await expect(page.locator('.editor-pro .tracker-head .tracker-room:visible')).toHaveCount(1);
  expect(await shown(page, '.editor-pro .tracker-head .tracker-ch-sub, .editor-pro .tracker-head .tracker-ch-buttons > *, .editor-pro .tracker-head .tracker-ch-count')).toBe(0);
  // The strip sits right under the channel tabs.
  const tabs = await rect(page, '.editor-pro .phone-channels');
  // (Held sideways the mode chips are in the top bar, not under the tabs.)
  expect(head.y).toBeGreaterThanOrEqual(tabs.bottom - 1);
  // The first row follows at once.
  const first = await rect(page, '.editor-pro .tracker-row');
  expect(first.y - head.bottom).toBeLessThanOrEqual(2);
});

test('Play is the big green primary button of the board', async ({ page }) => {
  const play = page.locator('.topbar [data-help="transport.play"]');
  const colours = await play.evaluate((e) => { const probe = document.createElement('i'); probe.style.background = 'var(--playing)'; document.getElementById('app').appendChild(probe); const want = getComputedStyle(probe).backgroundColor; probe.remove(); return [getComputedStyle(e).backgroundColor, want]; });
  expect(colours[0]).toBe(colours[1]);
  const b = await rect(page, '.topbar [data-help="transport.play"]');
  expect(b.w).toBeGreaterThanOrEqual(48);
  expect(b.h).toBeGreaterThanOrEqual(44);
});

test('More offers the chip, the tempo and the speed: the chip opens the Chip tab, the tempo opens its box', async ({ page }) => {
  await topMore(page).click();
  const menu = moreMenu(page);
  await expect(menu.getByRole('menuitem', { name: /^Chip/ })).toBeVisible();
  await expect(menu.getByRole('menuitem', { name: /^Tempo/ })).toBeVisible();
  await expect(menu.locator('.more-speed')).toContainText('Speed');
  await expect(menu.locator('.more-speed')).toContainText('6');
  await menu.getByRole('menuitem', { name: /^Tempo/ }).click();
  await expect(page.locator('.tempo-box')).toBeVisible();
  await page.keyboard.press('Escape');
  await topMore(page).click();
  await moreMenu(page).getByRole('menuitem', { name: /^Chip/ }).click();
  await expect.poll(() => page.evaluate(() => [window.App.ui.app.store.state.stage, window.App.ui.app.store.state.convertTab].join())).toBe('convert,chip');
});

test('the row-wide columns are a Row tab after the channels: the channel shows alone, Row shows Env, Ns and Ev alone', async ({ page }) => {
  const tabs = page.locator('.phone-channels [role=tab]');
  expect((await tabs.allTextContents()).map((x) => x.replace(/\s+/g, ' ').trim())).toEqual(['A Lead', 'B Bass', 'C Drums', 'Row Env Ns Ev']);
  const wide = () => shown(page, '.editor-pro .tracker-wide');
  const cells = () => shown(page, '.editor-pro .tracker-cell');
  // A channel: no row-wide columns; the channel takes the width.
  expect(await wide()).toBe(0);
  const cell = await rect(page, '.editor-pro .tracker-cell[data-channel="0"]');
  expect(cell.w).toBeGreaterThanOrEqual((await rect(page, '.editor-pro .tracker')).w - 34 - 20);
  await tabs.last().click();
  await expect(tabs.last()).toHaveAttribute('aria-selected', 'true');
  expect(await state(page, 'field')).toBe('period');
  expect(await cells()).toBe(0);
  expect(await wide()).toBeGreaterThan(0);
  // A channel tab brings its channel back.
  await tabs.nth(2).click();
  expect(await state(page, 'channel')).toBe(2);
  expect(await state(page, 'field')).toBe('note');
  expect(await wide()).toBe(0);
  // A swipe on from the last channel is the Row tab; back from Row is the last channel.
  const g = await rect(page, '.editor-pro .tracker');
  const y = g.y + Math.min(g.h / 2, 120);
  await finger(page, line({ x: g.x + g.w * 0.8, y }, { x: g.x + g.w * 0.2, y }, 6));
  await expect.poll(() => state(page, 'field')).toBe('period');
  await finger(page, line({ x: g.x + g.w * 0.2, y }, { x: g.x + g.w * 0.8, y }, 6));
  await expect.poll(() => state(page, 'field')).toBe('note');
  expect(await state(page, 'channel')).toBe(2);
});

test('Sound as board phone-03: the name and Test, the starting sounds, one lane with the lane switch under it, the Buzz shapes, Length and Loop', async ({ page }) => {
  await goStage(page, 'sound');
  const name = await rect(page, 'section.studio .studio-name');
  const testB = await rect(page, 'section.studio .studio-test');
  expect(Math.abs(name.y - testB.y)).toBeLessThanOrEqual(8);
  expect(testB.right).toBeLessThanOrEqual(page.viewportSize().width + 1);
  expect((await rect(page, 'section.studio .studio-chips')).y).toBeGreaterThan(name.y);
  // Draw a wave and the view switches are in More, not on the stage.
  for (const sel of ['.draw-open', '.studio-forms', '.studio-views', '.studio-tools']) expect(await shown(page, 'section.studio ' + sel), sel).toBe(0);
  // One lane at a time, the switch under it.
  expect(await shown(page, 'section.studio .lane-row')).toBe(1);
  const sw = page.locator('section.studio .lane-switch');
  await expect(sw).toBeVisible();
  expect((await sw.getByRole('radio').allTextContents()).map((x) => x.trim())).toEqual(['Volume', 'Pitch', 'Noise', 'Mix']);
  expect((await rect(page, 'section.studio .lane-switch')).y).toBeGreaterThan((await rect(page, 'section.studio .lane-row:not([hidden]) .lane-pic')).y);
  await expect(page.locator('section.studio .lane-row[data-lane-row="volume"]')).toBeVisible();
  await sw.getByRole('radio', { name: 'Pitch' }).click();
  await expect(sw.getByRole('radio', { name: 'Pitch' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('section.studio .lane-row[data-lane-row="pitch"]')).toBeVisible();
  expect(await shown(page, 'section.studio .lane-row')).toBe(1);
  // The Buzz shapes as big buttons, then Length and Loop.
  const shape = await rect(page, 'section.studio .shape-button');
  expect(shape.h).toBeGreaterThanOrEqual(52);
  expect((await rect(page, 'section.studio [data-help="sound.length"]')).y).toBeGreaterThan(shape.y);
  expect((await rect(page, 'section.studio .shape-grid')).y).toBeGreaterThan((await rect(page, 'section.studio .lane-switch')).y);
  // Draw a wave is a big button on the Sounds page (board phone-204 and its list), not on the stage.
  await page.locator('.pp-header').getByRole('button', { name: 'Back to the song' }).click();
  await page.locator('.edge-button[data-edge="sounds"]').click();
  await page.locator('.pp-list .pp-item', { hasText: 'Draw a wave' }).first().click();
  await expect(page.locator('.draw-dialog')).toBeVisible();
});

async function importMod(page) {
  await page.evaluate(async (list) => {
    await window.App.load('mod');
    const read = window.App.formats.importMOD(new Uint8Array(list), { title: 'sunset groove' });
    read.song.importReport = window.App.ui.importReportOf('mod', 'sunset-groove.mod', read);
    window.App.ui.app.store.setSong(read.song);
  }, Array.from(demoMod()));
}
// A pinned button: whole on screen and at the foot of the area it sits in, above the stage bar.
async function pinnedAtFoot(page, sel, areaSel) {
  const b = await rect(page, sel);
  const area = await rect(page, areaSel);
  const v = page.viewportSize();
  expect(b.h).toBeGreaterThanOrEqual(44);
  expect(b.bottom).toBeLessThanOrEqual(area.bottom + 1);
  expect(area.bottom - b.bottom).toBeLessThanOrEqual(24);
  expect(b.bottom).toBeLessThanOrEqual(v.height + 1);
}

test('Convert as board phone-05: the main button is pinned at the foot, before and after a scroll', async ({ page }) => {
  await importMod(page);
  await goStage(page, 'convert');
  await page.locator('.convert-tab[data-tab="chip"]').click();
  await page.locator('.convert-radio[data-chip="YM"]').click();
  await pinnedAtFoot(page, '.convert-switch-row', '.convert-body');
  await page.locator('.convert-body').evaluate((e) => { e.scrollTop = e.scrollHeight; });
  await pinnedAtFoot(page, '.convert-switch-row', '.convert-body');
  await page.locator('.convert-tab[data-tab="samples"]').click();
  await page.locator('.convert-row[data-sample] .convert-swap').first().click();
  await pinnedAtFoot(page, '.convert-side .convert-use', '.convert-side');
});

// Rewritten to board phone-279 (14 December 2026 decision): Export is a page of the Share edge button; its Export button
// stays at the foot of the page, before and after a scroll.
test('Export as board phone-279: the Export button is pinned at the foot, before and after a scroll', async ({ page }) => {
  await goStage(page, 'export');
  await page.locator('.pp-export-host .export-go').waitFor({ state: 'visible', timeout: 30000 });
  await pinnedAtFoot(page, '.pp-export-host .export-go', '.pp-body');
  await page.locator('.pp-body').evaluate((e) => { e.scrollTop = e.scrollHeight; });
  await pinnedAtFoot(page, '.pp-export-host .export-go', '.pp-body');
});

test('Notation as board phone-07: the duration row over one octave of keys, the note pad of the tracker put away', async ({ page }) => {
  await page.evaluate(() => window.App.ui.app.store.set({ displayMode: 'notation' }));
  await expect(page.locator('.editor-pro .entry-pad')).toBeVisible();
  expect(await shown(page, '.editor-pro .touch-dock')).toBe(0);
  const lengths = await page.locator('.entry-pad .pad-lengths .pad-length:visible, .entry-pad .pad-lengths .pad-rest:visible').evaluateAll((els) => els.map((e) => { const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; }));
  expect(lengths.length).toBe(5);
  for (const b of lengths) { expect(b.h).toBeGreaterThanOrEqual(44); expect(Math.abs(b.y - lengths[0].y)).toBeLessThanOrEqual(1); expect(Math.abs(b.w - lengths[0].w)).toBeLessThanOrEqual(2); }
  await expect(page.locator('.entry-pad .pad-keys')).not.toHaveCount(0);
});

test('review pictures: Pro on a phone, every stage, at the boards\' sizes', async ({ page }, testInfo) => {
  test.skip(!/folder-phone-/.test(testInfo.project.name), 'pictures from the two folder phone projects');
  const shoot = (name) => page.screenshot({ path: path.join(REVIEW, 'sideways-' + name + '.png') });
  await page.evaluate(() => window.App.ui.app.store.set({ row: 12 }));
  await page.waitForTimeout(200);
  await shoot('write');
  await topMore(page).click();
  await page.waitForTimeout(200);
  await shoot('write-more');
  await page.keyboard.press('Escape');
  await page.locator('.phone-channels [role=tab]').last().click();
  await shoot('write-row');
  await page.locator('.phone-channels [role=tab]').first().click();
  await page.evaluate(() => window.App.ui.app.store.set({ displayMode: 'notation' }));
  await page.waitForTimeout(800);
  await shoot('notation');
  await page.evaluate(() => window.App.ui.app.store.set({ displayMode: 'tracker', instrument: 1 }));
  for (const name of ['sound', 'chords', 'arrange', 'polish', 'export']) { await goStage(page, name); await shoot(name); }
  await importMod(page);
  await goStage(page, 'convert');
  await shoot('convert');
  await page.locator('.convert-tab[data-tab="chip"]').click();
  await page.waitForTimeout(300);
  await shoot('convert-chip');
  await goStage(page, 'write');
  await page.locator('.dock-grabber').click();
  await page.waitForTimeout(300);
  await shoot('mixer');
});
