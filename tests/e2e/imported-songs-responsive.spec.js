// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: BGN-001, UIX-002, UIX-023, EXP-012. Imported songs in Simple view (docs/design/imported-songs.md;
// boards ImportedWrite, ImportedNotePanel, ImportedOneNote, ImportedSong, ImportedSounds,
// TabletImportedWrite, TabletPortImportedWrite, PhoneImportedWrite, PhoneLandImportedWrite, approved
// 6 December 2026 with D0k's rulings): a tracker song shows one part for each channel, named by what it
// mostly plays with the bigger share first; pressing a part button chooses the part written, the others
// stay shown and dimmed; every note of the block is on the roll, drum hits in a row at the foot; Simple
// edits the cells directly, one note at a time on a part, the status line naming every part free on that
// step; a note's effect is named and can be taken off; the chord row and drum grid give way to one drum
// line. Opened in Simple and left unchanged, the song saves and exports byte for byte as before.
// Desktop, tablet both ways and phone both ways.
'use strict';
const fs = require('fs');
const path = require('path');
const { test, expect } = require('../helpers/clean-page.js');
const { pressInBar } = require('../helpers/fold-reach.js');

const SUMMER = fs.readFileSync(path.join(__dirname, '..', 'golden', 'pt3', 'summer.pt3'));
// Review pictures go where REVIEW_DIR says, else into the git-ignored capture-out folder.
const REVIEW = process.env.REVIEW_DIR || path.join(__dirname, '..', '..', 'capture-out', 'review', 'imported');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const touchProject = (info) => /tablet|phone/.test(info.project.name);
const set = (page, s) => page.evaluate((x) => window.App.ui.app.store.set(x), s);
const cellsOf = (page) => page.evaluate(() => JSON.stringify(window.App.core.positionCells(window.App.ui.app.store.state.song.patterns[0])));

// The test song read by the app's own PT3 reader, with `tweak` applied, then shown in Simple Write.
async function openImported(page, tweak) {
  await page.evaluate(async ([bytes, tw]) => {
    await window.App.load('export');
    const song = window.App.formats.importPT3(new Uint8Array(bytes)).song;
    if (tw) new Function('song', tw)(song);
    window.App.ui.app.store.setSong(song);
    window.App.ui.app.store.set({ start: false, view: 'simple', stage: 'write' });
  }, [Array.from(SUMMER), tweak || null]);
  await expect(page.locator('.cell-chips .cell-chip').first()).toBeVisible();
}
const chip = (page, name) => page.locator('.cell-chips .cell-chip', { hasText: name });

test('an imported song shows one part for each channel, named bigger share first, with every note of the block', async ({ page }, info) => {
  await openImported(page);
  // Each chip names its part and, apart, the channel it plays on (UIX-027): one part per channel, A, B, C.
  await expect(page.locator('.cell-chips .cell-chip .chip-name')).toHaveText(['Drums and bass', 'Lead 1', 'Lead 2']);
  await expect(page.locator('.cell-chips .cell-chip [data-ch]')).toHaveText(['A · Left', 'B · Right', 'C · Centre']);
  // Tune, Chords, Bass and Drums give way to the song's own parts.
  await expect(page.locator('.part-chips:not(.cell-chips)')).toBeHidden();
  // Every note of the first block: 64 on A, 32 on B, 23 on C.
  await expect(page.locator('.roll-note')).toHaveCount(119);
  await expect(page.locator('.roll-note[data-part="ch0"]')).toHaveCount(64);
  // Drum hits sit in the row at the foot, not at their pitch (ruling 3).
  await expect(page.locator('.roll-note.drum-hit')).toHaveCount(42);
  const tops = await page.evaluate(() => {
    const row = document.querySelector('.roll-lane.drum-row');
    return { row: row && row.style.top, hits: [...new Set([...document.querySelectorAll('.roll-note.drum-hit')].map((n) => n.style.top))] };
  });
  expect(tops.hits).toEqual([tops.row]);
  // The chord row and the drum grid give way to one drum line with its button.
  await expect(page.locator('.chord-row')).toBeHidden();
  await expect(page.locator('.drum-grid')).toBeHidden();
  const line = page.locator('.imported-drums');
  await expect(line).toBeVisible();
  await expect(line).toContainText("This song's drums are inside its parts.");
  // Where the whole words do not fit the button says the part's name alone (ruling of 6 December 2026: no clipped
  // text); its accessible name keeps the whole words.
  await expect(line.locator('.imported-drums-show')).toHaveText('Show Drums and bass');
  await expect(line.locator('.imported-drums-show')).toHaveAttribute('aria-label', 'Show Drums and bass');
  // Nothing is wider than the page.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  if (touchProject(info)) {
    // UIX-002: 44 px targets for the part buttons and the drum line's button.
    for (const el of await page.locator('.cell-chips .cell-chip, .imported-drums-show').all()) {
      const b = await el.boundingBox();
      expect(b.height).toBeGreaterThanOrEqual(44);
    }
  }
  fs.mkdirSync(REVIEW, { recursive: true });
  await page.screenshot({ path: path.join(REVIEW, info.project.name + '-write.png') });
});

test('a part button chooses the part written; the other parts stay shown, dimmed', async ({ page }) => {
  await openImported(page);
  await expect(chip(page, 'Drums and bass')).toHaveAttribute('aria-pressed', 'true');
  await chip(page, 'Lead 2').click();
  await expect(chip(page, 'Lead 2')).toHaveAttribute('aria-pressed', 'true');
  await expect(chip(page, 'Drums and bass')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.roll-note[data-part="ch2"]:not(.other)')).toHaveCount(23);
  await expect(page.locator('.roll-note[data-part="ch0"].other')).toHaveCount(64);
  // The drum line's button goes to the part holding the drums.
  await page.locator('.imported-drums-show').click();
  await expect(chip(page, 'Drums and bass')).toHaveAttribute('aria-pressed', 'true');
});

// Rulings of 6 December 2026 on the review pictures (boards ImportedWrite and PhoneImportedWrite).
test('the drum row stays at the foot of the roll in view whatever the roll scroll, a hit named where its step has room', async ({ page }) => {
  await openImported(page);
  const measure = (where) => page.evaluate((w) => {
    const sc = document.querySelector('.roll-grid').closest('.roll');
    sc.scrollTop = w === 'top' ? 0 : w === 'middle' ? Math.round((sc.scrollHeight - sc.clientHeight) / 2) : sc.scrollHeight;
    sc.dispatchEvent(new window.Event('scroll'));
    return new Promise((done) => window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
      const box = (el) => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, height: r.height }; };
      const s = sc.getBoundingClientRect();
      const hits = [...document.querySelectorAll('.roll-note.drum-hit')].map(box);
      done({
        view: { top: s.top + sc.clientTop, bottom: s.top + sc.clientTop + sc.clientHeight },
        lane: box(document.querySelector('.roll-lane.drum-row')),
        key: box(document.querySelector('.roll-key.drum-row')),
        rowKey: box(document.querySelector('.roll-key:not(.drum-row)')),
        hitTops: [...new Set(hits.map((h) => Math.round(h.top)))]
      });
    })));
  }, where);
  for (const where of ['top', 'middle', 'bottom']) {
    const m = await measure(where);
    // The row is a row of the roll, as tall as the others, its name beside it.
    expect(m.key.height).toBeCloseTo(m.rowKey.height, 0);
    expect(m.lane.height).toBeCloseTo(m.rowKey.height, 0);
    expect(Math.abs(m.key.top - m.lane.top)).toBeLessThanOrEqual(1);
    // In view, at the foot.
    expect(m.lane.top).toBeGreaterThanOrEqual(m.view.top - 1);
    expect(m.lane.bottom).toBeLessThanOrEqual(m.view.bottom + 1);
    expect(m.lane.bottom).toBeGreaterThanOrEqual(m.view.bottom - 2);
    // Every hit on it.
    expect(m.hitTops.length).toBe(1);
    expect(Math.abs(m.hitTops[0] - m.lane.top)).toBeLessThanOrEqual(3);
  }
  // A hit shows its drum's name only where the step has room for it, never cut off.
  const names = await page.evaluate(() => [...document.querySelectorAll('.roll-note.drum-hit')].map((h) => {
    const n = h.querySelector('.roll-note-name');
    const shown = !!n && getComputedStyle(n).display !== 'none';
    return { shown, clipped: shown && h.scrollWidth > h.clientWidth + 1, mark: !!h.querySelector('svg') };
  }));
  expect(names.filter((n) => n.clipped)).toEqual([]);
  expect(names.every((n) => n.mark)).toBe(true);
  // Zoomed in until a step is wide, the names show.
  await page.evaluate(() => {
    const g = document.querySelector('.roll-grid');
    g.style.minWidth = '0'; g.style.flex = 'none'; g.style.width = (Number(g.getAttribute('data-steps')) * 60) + 'px';
  });
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('.roll-note.drum-hit .roll-note-name')]
    .filter((n) => getComputedStyle(n).display !== 'none').length)).toBe(42);
});

test('no words of the part buttons or the drum line are cut off or run past the screen', async ({ page }) => {
  await openImported(page);
  const over = await page.evaluate(() => [...document.querySelectorAll('.cell-chips, .cell-chips .cell-chip, .imported-drums, .imported-drums > *')]
    .filter((el) => el.offsetParent !== null)
    .map((el) => ({ text: el.textContent, over: el.scrollWidth > el.clientWidth + 1 || el.getBoundingClientRect().right > window.innerWidth + 0.5 }))
    .filter((x) => x.over));
  expect(over).toEqual([]);
});

// Each sideways board's row height (desktop ImportedWrite 24 px, tablet sideways TabletImportedWrite
// 18 px, phone sideways PhoneLandImportedWrite 16 px; ruling of 6 December 2026). A note is exactly one
// row tall: its box sits inside its row (the upright phone fault, checked here on the sideways layouts).
test('sideways and on desktop the roll has its board row height, and every note sits inside its row', async ({ page }, info) => {
  await openImported(page);
  const want = /phone/.test(info.project.name) ? 16 : /tablet/.test(info.project.name) ? 18 : 24;
  const m = await page.evaluate(() => {
    // A drum hit belongs to the drum row, held at the foot of the view over the rows it covers.
    const keys = [...document.querySelectorAll('.roll-keys .roll-key:not(.drum-row)')];
    const drumKey = document.querySelector('.roll-keys .roll-key.drum-row');
    const rowOf = (y) => keys.find((k) => { const r = k.getBoundingClientRect(); return y >= r.top - 0.5 && y < r.bottom - 0.5; });
    const out = [];
    for (const n of document.querySelectorAll('.roll-note')) {
      const b = n.getBoundingClientRect();
      if (b.height === 0) continue;
      const k = n.classList.contains('drum-hit') ? drumKey : rowOf(b.top + b.height / 2);
      const r = k && k.getBoundingClientRect();
      if (!r || b.top < r.top - 0.5 || b.bottom > r.bottom + 0.5) out.push({ note: n.getAttribute('aria-label'), top: b.top, bottom: b.bottom, row: r && [r.top, r.bottom] });
    }
    return { row: keys[0].getBoundingClientRect().height, drumRow: drumKey.getBoundingClientRect().height, notes: document.querySelectorAll('.roll-note').length, outside: out.slice(0, 5) };
  });
  expect(m.row).toBeCloseTo(want, 0);
  expect(m.drumRow).toBeCloseTo(want, 0);
  expect(m.notes).toBeGreaterThan(0);
  expect(m.outside).toEqual([]);
});

// On a phone the display modes are in More (board phone-22; D0k's ruling of 8 December 2026).
async function chooseMode(page, name) {
  await page.locator('#app .topbar .more-button').click();
  const item = page.locator('.more-list').getByRole('menuitemradio', { name, exact: true });
  await item.click();
  await page.locator('#app .topbar .more-button').click();
  await expect(page.locator('.more-list').getByRole('menuitemradio', { name, exact: true })).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Escape');
}

test('on a phone, Notation and Tab draw an imported song: its own channels, as the piano roll shows them', async ({ page }, info) => {
  test.skip(!/phone/.test(info.project.name), 'the display modes are chosen from More on phones');
  await openImported(page);
  for (const mode of ['notation', 'tab']) {
    await chooseMode(page, mode === 'notation' ? 'Notation' : 'Tab');
    await expect.poll(() => page.evaluate(() => {
      const s = document.querySelector('.simple-score:not([hidden])');
      return s ? s.querySelectorAll('svg *').length : 0;
    }), { timeout: 20000 }).toBeGreaterThan(1000);
  }
  await chooseMode(page, 'Piano roll');
  await expect(page.locator('.roll-note')).toHaveCount(119);
});

test('a key never read from the file shows as not set, until one is chosen', async ({ page }, info) => {
  await openImported(page);
  // On a tablet Key may be in the top bar's More (the whole Keys box shows there): read through its text.
  const keyText = page.locator('#app .transport .simple-key');
  await expect(keyText).toContainText('Not set');
  await expect(keyText).not.toContainText('major');
  await set(page, { stage: 'song' });
  await expect(page.locator('.song-key')).toHaveText('Not set');
  await set(page, { stage: 'write' });
  test.skip(/phone/.test(info.project.name), 'choosing a key is tested where the readout opens the chooser');
  await pressInBar(page, '.simple-key');
  const chooser = page.locator('.key-chooser');
  await expect(chooser.locator('.key-choice[aria-pressed="true"]')).toHaveCount(0);
  await chooser.locator('.key-choice', { hasText: 'C major' }).click();
  await expect(keyText).toContainText('C major');
  expect(await page.evaluate(() => window.App.ui.app.store.state.song.keyUnknown)).toBeUndefined();
});

// The middle of a step on the row of a note, on the roll.
async function point(page, row, note) {
  const grid = page.getByRole('group', { name: 'Piano roll' });
  const steps = Number(await grid.getAttribute('data-steps'));
  const key = page.locator(`.roll-key[data-note="${note}"]`);
  await key.scrollIntoViewIfNeeded();
  const k = await key.boundingBox();
  const g = await grid.boundingBox();
  return { x: g.x + (row + 0.5) * (g.width / steps), y: k.y + k.height / 2 };
}

test('a note added on a free step changes only its cell, and undo puts it back', async ({ page }, info) => {
  test.skip(touchProject(info), 'the pointer route; touch layouts are covered by the tests above');
  await openImported(page);
  await chip(page, 'Lead 2').click();
  await set(page, { noteLength: 1 });
  const before = JSON.parse(await cellsOf(page));
  const p = await point(page, 2, 72);
  await page.mouse.click(p.x, p.y);
  await expect(page.locator('.roll-note[data-part="ch2"]')).toHaveCount(24);
  const after = JSON.parse(await cellsOf(page));
  // Channels A and B are untouched; on C only the new note's step and its note off.
  expect(after[0]).toEqual(before[0]);
  expect(after[1]).toEqual(before[1]);
  const changed = after[2].map((c, r) => (JSON.stringify(c) !== JSON.stringify(before[2][r]) ? r : -1)).filter((r) => r >= 0);
  expect(changed).toEqual([2, 3]);
  expect(after[2][2]).toEqual({ note: 72 });
  // The block's other notes still sound: the notes before and after are there.
  await expect(page.locator('.roll-note[data-part="ch0"]')).toHaveCount(64);
  await page.keyboard.press('Control+z');
  expect(JSON.parse(await cellsOf(page))).toEqual(before);
});

test('a second note on a taken step is refused and the status line names every part free there', async ({ page }, info) => {
  test.skip(touchProject(info), 'the pointer route');
  await openImported(page);
  const before = await cellsOf(page);
  // Step 6 (row 5): Drums and bass has a hi-hat starting there; Lead 1 and Lead 2 are free.
  const p = await point(page, 5, 69);
  await page.mouse.click(p.x, p.y);
  await expect(page.locator('footer')).toContainText('A part plays one note at a time: this step already has one. Try Lead 1 or Lead 2.');
  expect(await cellsOf(page)).toBe(before);
  await page.screenshot({ path: path.join(REVIEW, info.project.name + '-one-note.png') });
});

test('a note with an effect names it in plain words and Take it off removes it from its cell', async ({ page }, info) => {
  await openImported(page, "song.patterns[0].channels['1A'][2].effects = [{ type: 'slide', delay: 1, step: 4 }];");
  await expect(page.locator('.roll-note[data-effect="slides-down"]')).toHaveCount(1);
  await set(page, { note: { part: 'ch0', index: 2 } });
  // On touch the Selected note sheet opens from the Write menu (a phone's More menu).
  if (/tablet/.test(info.project.name)) {
    await page.getByRole('button', { name: 'More for this block' }).click();
    await page.getByRole('menu', { name: 'More for this block' }).getByRole('menuitem', { name: 'Selected note', exact: true }).click();
  } else if (/phone/.test(info.project.name)) {
    await page.getByRole('button', { name: 'More', exact: true }).click();
    await page.getByRole('menu', { name: 'More' }).getByRole('menuitem', { name: 'Selected note', exact: true }).click();
  }
  const card = page.locator('.imported-effect');
  await expect(card).toBeVisible();
  await expect(card).toContainText('Slides down');
  if (!touchProject(info)) {
    await expect(page.locator('.imported-fill')).toContainText('This song came from a tracker, so it has no chord track.');
    await expect(page.locator('.imported-fill .fill-button')).toBeDisabled();
    await page.screenshot({ path: path.join(REVIEW, info.project.name + '-note-panel.png') });
  }
  await card.getByRole('button', { name: 'Take it off' }).click();
  expect(await page.evaluate(() => window.App.ui.app.store.state.song.patterns[0].channels['1A'][2].effects)).toBeUndefined();
  await expect(page.locator('.roll-note[data-effect]')).toHaveCount(0);
});

test('opened in Simple and left unchanged, the song saves and exports byte for byte as before', async ({ page }) => {
  test.setTimeout(180000);
  // Every file the song can become, as text: bytes and all.
  const files = () => page.evaluate(async () => {
    const f = window.App.formats, core = window.App.core;
    const song = JSON.parse(JSON.stringify(window.App.ui.app.store.state.song));
    const flat = (v) => JSON.stringify(v, (k, x) => (x instanceof Uint8Array || x instanceof ArrayBuffer || ArrayBuffer.isView(x) ? Array.from(new Uint8Array(x.buffer || x)) : x));
    const out = { project: flat(core.writeProject(song)), frames: flat(Array.from(core.renderRegisterFrames(song), (x) => Array.from(x))) };
    for (const name of ['exportPT3', 'exportPSG', 'exportYM', 'exportVGM', 'exportXay', 'exportTap']) {
      try { out[name] = flat(await f[name](song)); } catch (e) { out[name] = 'threw ' + e.message; }
    }
    return out;
  });
  await page.evaluate(async (bytes) => {
    await window.App.load('export');
    const song = window.App.formats.importPT3(new Uint8Array(bytes)).song;
    window.App.ui.app.store.setSong(song);
  }, Array.from(SUMMER));
  const before = await files();
  // Into Simple: Write, each part chosen, a note chosen and let go, Song, Sounds, back to Write.
  await set(page, { view: 'simple', stage: 'write' });
  await expect(page.locator('.cell-chips .cell-chip').first()).toBeVisible();
  for (const name of ['Lead 1', 'Lead 2', 'Drums and bass']) await chip(page, name).click();
  await set(page, { note: { part: 'ch1', index: 3 } });
  await set(page, { note: null });
  await set(page, { stage: 'song' });
  await set(page, { stage: 'sounds' });
  await set(page, { stage: 'write' });
  const after = await files();
  for (const k of Object.keys(before)) expect(after[k], k).toBe(before[k]);
  expect(Object.keys(before).length).toBe(8);
});

test('Song shows a row for each of the song own parts, and a part bar opens Write on that part', async ({ page }, info) => {
  await openImported(page);
  await set(page, { stage: 'song' });
  const rows = page.locator('.song-cell-parts .song-part');
  await expect(rows).toHaveCount(3);
  await expect(rows.locator('.song-part-name')).toHaveText(['Drums and bass', 'Lead 1', 'Lead 2']);
  await expect(page.locator('.song-parts > .song-part[data-part="tune"]')).toBeHidden();
  // 22 places in the play order; a block played twice in a row is one tile.
  await expect(page.locator('.song-blocks > *').first()).toBeVisible();
  fs.mkdirSync(REVIEW, { recursive: true });
  await page.screenshot({ path: path.join(REVIEW, info.project.name + '-song.png') });
  await rows.nth(2).locator('.song-bar.on').first().click();
  await expect.poll(() => page.evaluate(() => window.App.ui.app.store.state.stage)).toBe('write');
  await expect(chip(page, 'Lead 2')).toHaveAttribute('aria-pressed', 'true');
});

test('Sounds shows This song first, its own sounds under their categories', async ({ page }, info) => {
  await openImported(page);
  await set(page, { stage: 'sounds' });
  const fam = page.locator('.sound-family[data-family="this-song"]');
  await expect(fam).toBeVisible();
  await expect(fam).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.sound-family').first()).toHaveAttribute('data-family', 'this-song');
  const cards = page.locator('.own-sound');
  expect(await cards.count()).toBeGreaterThan(10);
  await expect(page.locator('.sound-group-title').first()).toHaveText('Drums');
  await expect(cards.first()).toContainText('Kick 1');
  fs.mkdirSync(REVIEW, { recursive: true });
  await page.screenshot({ path: path.join(REVIEW, info.project.name + '-sounds.png') });
});

test('the Tempo box shows the imported tempo as read and offers every tempo the player can play', async ({ page }, info) => {
  await openImported(page);
  const read = await page.evaluate(() => window.App.ui.writeTools.tempoAt(window.App.ui.app.store.state.song, 0, 0));
  const range = await page.evaluate(() => window.App.ui.writeTools.tempoRange(window.App.ui.app.store.state.song));
  // A PT3 counts as written on the Pentagon: 3 to 732 beats a minute at 4 steps a beat.
  expect(range).toEqual({ lowest: 3, highest: 732 });
  // On a phone Tempo is in the More menu; the box opens under it.
  if (/phone/.test(info.project.name)) await page.evaluate(() => window.App.ui.tempoBox.openAt({ position: 0, row: 0, anchor: document.querySelector('.more-button') }));
  else await pressInBar(page, '.simple-tempo');
  const box = page.locator('.tempo-box');
  await expect(box.locator('.tempo-value')).toHaveText(read + ' bpm');
  await expect(box.locator('.tempo-slider')).toHaveAttribute('min', '3');
  await expect(box.locator('.tempo-slider')).toHaveAttribute('max', '732');
  await expect(box.locator('.tempo-slider')).toHaveValue(String(read));
  await box.locator('.tempo-field').fill('600');
  await box.locator('.tempo-field').press('Enter');
  await expect.poll(() => page.evaluate(() => window.App.ui.writeTools.tempoAt(window.App.ui.app.store.state.song, 0, 0))).toBe(600);
});
