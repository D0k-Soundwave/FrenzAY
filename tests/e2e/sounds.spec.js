// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-012, SND-015, SND-023, BGN-002, BGN-003, BGN-005, VCH-010,
// NFR-007, NFR-008. Simple view slice 5 (docs/design/simple-build-plan.md,
// board desktop-20; docs/design/simple-mode.md 2.2; help text N.1 and N.4):
// the Sounds stage. The library by family, loaded on first use; a sound
// heard on hover and used for the part chosen with Use for on a click; the
// drum kits as one choice each; the badges; Shape it with its six sliders
// and the live picture; Make it a chord; Find a sound; and the one buzz.
'use strict';
const { test, expect, expectMessage, KNOWN } = require('../helpers/clean-page.js');
const proWords = require('../helpers/pro-words.js');
const { loudest } = require('../helpers/loudest.js');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  // The first-run tips are off, so they never stand over what a test clicks.
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
  // Simple view begins at the Start screen (slice 8): these tests begin on a stage.
  await page.evaluate(() => window.App.ui.app.store.set({ start: false }));
  // The demo song is open at first; these tests begin with a new empty song.
  await page.evaluate(() => { const st = window.App.ui.app.store; st.setSong(window.App.ui.newSong(st.state.view)); });
  await page.evaluate(() => {
    const song = window.App.core.createSong({ rows: 32 });
    song.key = { fifths: 0, mode: 'minor' };
    window.App.ui.app.store.setSong(song);
  });
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const tabs = (page) => page.getByRole('navigation', { name: 'Workspace' }).getByRole('button');
const stage = (page) => page.locator('section.sounds');
const families = (page) => stage(page).locator('.sound-family');
const family = (page, name) => families(page).filter({ has: page.locator('.family-name', { hasText: new RegExp('^' + name + '$') }) });
const cards = (page) => stage(page).locator('.sound-card');
const card = (page, name) => cards(page).filter({ has: page.locator('.sound-name', { hasText: new RegExp('^' + name.replace(/[()]/g, '\\$&') + '$') }) });
const panel = (page) => stage(page).locator('.sound-panel');
const useFor = (page) => stage(page).getByRole('radiogroup', { name: 'Use for' });
// The parts' chosen sounds, each sound read as the settings it was made with
// (the labels of the written lane form the song holds, FMT-032).
const chosen = (page) => page.evaluate(() => {
  const song = window.App.ui.app.store.state.song;
  const ps = window.App.core.holdsPartSounds(song) ? window.App.core.partSoundsOf(song) : undefined;
  if (!ps) return ps;
  const out = {};
  Object.keys(ps).forEach((k) => {
    const v = ps[k];
    out[k] = v && typeof v === 'object' && v.sound && k !== 'drums' ? Object.assign({}, v, { sound: JSON.parse(JSON.stringify(window.App.core.soundForm.settingsOf(v.sound))) }) : v;
  });
  return out;
});
const undoCount = (page) => page.evaluate(() => window.App.ui.app.store.history().undo);
// A family's number of sounds, read from the library's data.
const size = (page, id) => page.evaluate((fid) => window.App.presets.library.families.find((f) => f.id === fid).sounds.length, id);

async function openSounds(page) {
  await tabs(page).filter({ hasText: 'Sounds' }).click();
  await expect(stage(page)).toBeVisible();
  await expect(cards(page).first()).toBeVisible();
}

test('the Sounds stage loads on first use: the families with their counts, the part\'s own family open, its sound marked', async ({ page }) => {
  expect(await page.evaluate(() => window.App.loaded('sounds'))).toBe(false);
  await openSounds(page);
  expect(await page.evaluate(() => window.App.loaded('sounds'))).toBe(true);
  await expect(page.locator('.simple-soon')).toBeHidden();
  await expect(stage(page).locator('.families-title')).toHaveText('Families');
  // The chip library's families first, then the sounds there before, under their own heading.
  await expect(families(page).locator('.family-name')).toHaveText(['My sounds', 'Lead', 'Bass', 'Pad', 'Kick', 'Snare', 'Hat', 'Zaps and sweeps',
    'Chip classics', 'Band', 'Orchestra', 'Folk', 'Keys & mallets', 'Synthwave and darkwave', 'Sci-fi', 'Drum kits']);
  // Each family's count is its number of sounds in the library's data (My sounds empty at first),
  // so the counts follow the library as sounds are added or removed.
  const counts = await page.evaluate(() => window.App.presets.library.families.map((f) => String(f.sounds.length)));
  expect(counts.length).toBe(15);
  expect(counts.every((n) => Number(n) > 0)).toBe(true);
  await expect(families(page).locator('.family-count')).toHaveText(['0'].concat(counts));
  await expect(stage(page).locator('.families-earlier')).toHaveText('Earlier sounds');
  expect(await stage(page).locator('.family-list > *').evaluateAll((els) => els.map((e) => e.classList.contains('families-earlier') ? 'heading' : e.querySelector('.family-name').textContent).slice(7, 10)))
    .toEqual(['Zaps and sweeps', 'heading', 'Chip classics']);
  // The Tune's first sound is the Steady lead, of the chip library's Lead (re-voiced, 6 December 2026).
  await expect(family(page, 'Lead')).toHaveAttribute('aria-pressed', 'true');
  await expect(stage(page).locator('.sounds-title')).toHaveText('Lead');
  await expect(stage(page).locator('.sounds-count')).toHaveText(`${await size(page, 'lead')} sounds · hover to hear, click to use`);
  await expect(cards(page)).toHaveCount(await size(page, 'lead'));
  await expect(card(page, 'Steady lead')).toHaveClass(/current/);
  await expect(panel(page).locator('.sound-panel-name')).toHaveText('Steady lead');
  await expect(useFor(page).getByRole('radio', { name: 'Tune' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('footer.status .status-hint')).toHaveText('Hover a sound to hear it · click to use it for the selected part');
  await family(page, 'Orchestra').click();
  await expect(cards(page)).toHaveCount(await size(page, 'orchestra'));
  // A card: its name, its picture, its range and a badge (board desktop-20).
  await expect(card(page, 'Violin').locator('.sound-range')).toHaveText('G3–E7');
  await expect(card(page, 'Violin').locator('.badge')).toHaveText(['uses buzz']);
  // The Piccolo keeps its hiss; the Flute's was taken out (no hiss in a melodic sound, 8 December 2026).
  await expect(card(page, 'Piccolo').locator('.badge')).toHaveText(['uses hiss']);
  await expect(card(page, 'Clarinet').locator('.badge')).toHaveCount(0);
  await expect(card(page, 'Violin').locator('svg.sound-wave path')).toHaveCount(1);
});

test('a card on screen stays the same card when the browser has kept no sounds of the user\'s, however slowly that is read', async ({ page }) => {
  // The browser is made slow to answer, as it is when it is busy.
  await page.evaluate(() => window.App.platform.ready().then((a) => {
    const get = a.getSetting.bind(a);
    a.getSetting = (key) => new Promise((done) => setTimeout(done, 400)).then(() => get(key));
  }));
  await openSounds(page);
  await page.evaluate(() => { window.__card = document.querySelector('section.sounds .sound-card'); });
  await page.waitForTimeout(1200);
  expect(await page.evaluate(() => window.__card.isConnected)).toBe(true);
});

test('a mouse over a card hears it on the chosen part; a click uses it for that part, as one undo step', async ({ page }) => {
  await openSounds(page);
  await family(page, 'Orchestra').click();
  const before = await undoCount(page);
  await card(page, 'Cello').hover();
  expect(await loudest(page, 400)).toBeGreaterThan(0.02);
  await expect(card(page, 'Cello').locator('.sound-playing')).toHaveText('Playing');
  expect(await chosen(page)).toBe(undefined);
  await card(page, 'Violin').click();
  expect((await chosen(page)).tune.id).toBe('violin');
  expect(await undoCount(page)).toBe(before + 1);
  await expect(card(page, 'Violin')).toHaveClass(/current/);
  await expect(card(page, 'Flute')).not.toHaveClass(/current/);
  await expect(panel(page).locator('.sound-panel-name')).toHaveText('Violin');
  await expect(panel(page).locator('.sound-about')).toContainText('Sounds best from G3 to E7.');
  // The Write stage's Selected note panel names it.
  await page.evaluate(() => {
    const s = window.App.ui.app.store;
    s.edit((song) => { song.patterns[0].parts = { tune: [{ row: 0, length: 4, note: 72 }] }; return true; });
    s.set({ note: { part: 'tune', index: 0 }, part: 'tune' });
  });
  await tabs(page).filter({ hasText: 'Write' }).click();
  await expect(page.locator('.note-sound')).toHaveText('Violin');
  await tabs(page).filter({ hasText: 'Sounds' }).click();
  await page.getByRole('button', { name: 'Undo (Ctrl+Z)' }).click();
  await page.getByRole('button', { name: 'Undo (Ctrl+Z)' }).click();
  expect(await chosen(page)).toBe(undefined);
});

test('Use for: the Bass shows its own sound and family, and a click gives the Bass the sound', async ({ page }) => {
  await openSounds(page);
  await useFor(page).getByRole('radio', { name: 'Bass' }).click();
  await expect(family(page, 'Bass')).toHaveAttribute('aria-pressed', 'true');
  await expect(card(page, 'Quick fading bass')).toHaveClass(/current/);
  await family(page, 'Chip classics').click();
  // The chip classics in their groups.
  await expect(stage(page).locator('.sound-group-title').first()).toHaveText('Buzz basses');
  await card(page, 'Saw buzz bass').click();
  expect(await chosen(page)).toEqual({ bass: expect.objectContaining({ id: 'sawBuzzBass', name: 'Saw buzz bass' }) });
  expect(await page.evaluate(() => window.App.ui.app.store.state.part)).toBe('bass');
});

test('the drum kits are one choice each: a click changes the Drums\' kit and keeps the rhythm', async ({ page }) => {
  await openSounds(page);
  await family(page, 'Drum kits').click();
  await expect(cards(page).locator('.sound-name')).toHaveText(['Rock kit', 'Chip kit', 'Synthwave kit', 'Darkwave kit', 'Orchestra percussion', 'Hand percussion', 'Sci-fi kit', 'Lo-fi kit']);
  await expect(useFor(page)).toBeHidden();
  await expect(card(page, 'Rock kit')).toHaveClass(/current/);
  await card(page, 'Synthwave kit').hover();
  expect(await loudest(page, 400)).toBeGreaterThan(0.02);
  await card(page, 'Synthwave kit').click();
  // The song keeps its own copy of the kit (a song holds what it uses).
  expect((await chosen(page)).drums.id).toBe('synthwaveKit');
  expect((await chosen(page)).drums.kit.drums.length).toBeGreaterThan(0);
  await expect(card(page, 'Synthwave kit')).toHaveClass(/current/);
});

test('Shape it: six sliders with their words; each move is one undo step, is heard, and redraws the picture', async ({ page }) => {
  await openSounds(page);
  // The Orchestra family, where the earlier Violin is (the Tune's default is now in Lead).
  await family(page, 'Orchestra').click();
  await card(page, 'Violin').click();
  const shape = panel(page).locator('.shape');
  await expect(shape.locator('.shape-title')).toHaveText('Shape it');
  await expect(shape.locator('.shape-label')).toHaveText(['Punch', 'Fade', 'Hold', 'Tail', 'Brightness', 'Wobble']);
  // Hold loud: the Violin's Lite holds at its design's level again (loud is good, 8 December 2026);
  // it read medium while the family levelling had it lower.
  await expect(shape.locator('.shape-word')).toHaveText(['soft', 'none', 'loud', '0 s', 'sharp', '6 a second']);
  const picture = () => panel(page).locator('svg.sound-wave path').getAttribute('d');
  const was = await picture();
  const before = await undoCount(page);
  const punch = shape.getByRole('slider', { name: 'Punch' });
  await punch.focus();
  await page.keyboard.press('End');
  await expect(shape.locator('.shape-word').first()).toHaveText('hard');
  expect(await undoCount(page)).toBe(before + 1);
  expect((await chosen(page)).tune.shape).toEqual({ punch: 4 });
  expect((await chosen(page)).tune.sound.buzz.from).toBe(0);
  expect(await picture()).not.toBe(was);
  expect(await loudest(page, 400)).toBeGreaterThan(0.02);
  await shape.getByRole('slider', { name: 'Wobble' }).focus();
  await page.keyboard.press('Home');
  await expect(shape.locator('.shape-word').last()).toHaveText('none');
  expect((await chosen(page)).tune.sound.vibrato).toBe(undefined);
  // Hear it plays it.
  await panel(page).getByRole('button', { name: 'Hear it', exact: true }).click();
  expect(await loudest(page, 400)).toBeGreaterThan(0.02);
});

test('Make it a chord: Off, Major, Minor and High and low; the choice is kept on the part', async ({ page }) => {
  await openSounds(page);
  const make = panel(page).getByRole('radiogroup', { name: 'Make it a chord' });
  await expect(make.getByRole('radio')).toHaveText(['Off', 'Major', 'Minor', 'High and low']);
  await expect(make.getByRole('radio', { name: 'Off' })).toHaveAttribute('aria-checked', 'true');
  await make.getByRole('radio', { name: 'Major' }).click();
  await expect(make.getByRole('radio', { name: 'Major' })).toHaveAttribute('aria-checked', 'true');
  const t = (await chosen(page)).tune;
  expect([t.id, t.chord, t.sound.arp]).toEqual(['leadPlain3', 'major', { steps: [0, 4, 7], speed: 1 }]);
});

test('the chip library: each family in its groups by type; a click copies that one sound into the song; its keyboard plays', async ({ page }) => {
  expectMessage(KNOWN.midiAsk);
  await openSounds(page);
  await family(page, 'Lead').click();
  await expect(family(page, 'Lead')).toHaveAttribute('aria-pressed', 'true');
  await expect(stage(page).locator('.sound-group-title')).toHaveText(['Plain', 'Fast chords', 'Buzz', 'Tone and hiss']);
  await expect(cards(page)).toHaveCount(await size(page, 'lead'));
  const first = await page.evaluate(() => window.App.presets.library.families.find((f) => f.id === 'lead').sounds[0]);
  const entry = await page.evaluate((id) => window.App.presets.library.sounds[id], first);
  await card(page, entry.name).click();
  expect(await chosen(page)).toEqual({ tune: { id: entry.id, name: entry.name, sound: entry.sound } });
  // A drum of the chip library, heard from its own keyboard.
  await family(page, 'Kick').click();
  await expect(cards(page)).toHaveCount(await size(page, 'kick'));
  await page.evaluate(() => {
    window.__played = 0;
    const t = window.App.ui.app.transport;
    const was = t.soundParts;
    t.soundParts = function () { window.__played += 1; return was.apply(this, arguments); };
  });
  const kick = await page.evaluate(() => window.App.presets.library.sounds[window.App.presets.library.families.find((f) => f.id === 'kick').sounds[0]].name);
  await card(page, kick).click();
  const before = await page.evaluate(() => JSON.stringify(window.App.ui.app.store.state.song));
  await panel(page).getByRole('button', { name: 'Play it yourself' }).click();
  const keys = stage(page).locator('.mine-keys');
  await expect(keys).toContainText(kick);
  const n = await page.evaluate(() => window.__played);
  await keys.locator('.mine-key').first().dispatchEvent('pointerdown');
  await expect.poll(() => page.evaluate(() => window.__played)).toBeGreaterThanOrEqual(n + 1);
  expect(await page.evaluate(() => JSON.stringify(window.App.ui.app.store.state.song))).toBe(before);
});

test('Find a sound searches every family by name', async ({ page }) => {
  await openSounds(page);
  await stage(page).getByRole('button', { name: 'Find a sound' }).click();
  const field = stage(page).getByRole('searchbox', { name: 'Find a sound' });
  await expect(field).toBeFocused();
  await field.fill('buzz bass');
  await expect(card(page, 'Saw buzz bass')).toBeVisible();
  await expect(card(page, 'Violin')).toHaveCount(0);
  await field.fill('zzzz');
  await expect(stage(page).locator('.sounds-none')).toHaveText('No sound is called that.');
  await page.keyboard.press('Escape');
  await expect(field).toBeHidden();
  // Back to the family it opened on: the Tune's default sound's, Lead.
  await expect(cards(page)).toHaveCount(await size(page, 'lead'));
});

test('the one buzz: the Bass keeps it, and the Tune\'s Lite version is said where both play', async ({ page }) => {
  await page.evaluate(() => {
    const s = window.App.ui.app.store;
    // A over C: a C would sit octaves above the Bass's buzz, where the
    // planner shares one buzz between them and no Lite version is needed.
    // A3, in the Violin's buzz: from D4 up it plays its tone-only version
    // (its `ranges`, the buzz tuning limit, 8 December 2026), which has no
    // buzz to give way, so a D5 there says nothing.
    s.edit((song) => { song.patterns[0].parts = { tune: [{ row: 0, length: 16, note: 57 }], bass: [{ row: 0, length: 16, note: 36 }] }; return true; });
  });
  await openSounds(page);
  // The Orchestra family, where the earlier Violin is (the Tune's default is now in Lead).
  await family(page, 'Orchestra').click();
  await expect(panel(page).locator('.buzz-note')).toContainText('Only one buzz sound can play at a time.');
  await card(page, 'Violin').click();
  await useFor(page).getByRole('radio', { name: 'Bass' }).click();
  await family(page, 'Chip classics').click();
  await card(page, 'Saw buzz bass').click();
  await expect(page.locator('footer.status .status-hint')).toHaveText('The Tune plays its Lite version where the Bass has the buzz.');
});

test('plain words and hover help on every control of the Sounds stage', async ({ page }) => {
  await openSounds(page);
  // The Orchestra family, where the earlier Violin is (the Tune's default is now in Lead).
  await family(page, 'Orchestra').click();
  await card(page, 'Violin').click();
  await panel(page).locator('.shape').getByRole('button', { name: 'Show more' }).click();
  await expect(panel(page).locator('.shape-more')).toBeVisible();
  for (const name of ['Chip classics', 'Orchestra', 'Drum kits']) {
    await family(page, name).click();
    const text = await stage(page).innerText();
    expect(proWords.found(text), name).toEqual([]);
  }
  const missing = await page.evaluate(() => {
    const kinds = ['button', 'input', 'select', '[role=button]', '[role=radio]', '[role=slider]', '.badge'];
    const out = [];
    for (const el of document.querySelectorAll(kinds.map((k) => '#app section.sounds ' + k).join(', '))) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (!el.closest('[data-help]')) out.push((el.getAttribute('aria-label') || el.textContent || el.tagName).trim().slice(0, 40));
    }
    return out;
  });
  expect(missing).toEqual([]);
  await expect(card(page, 'Rock kit')).toHaveAttribute('data-help', 'simple.change-kit');
  await family(page, 'Orchestra').click();
  await expect(card(page, 'Violin').locator('.badge')).toHaveAttribute('data-help', 'simple.badge.buzz');
  await expect(card(page, 'Violin')).toHaveAttribute('data-help', 'simple.sound-card');
});

test('at 1366 x 768 the library, the panel and the status bar fit, and Make it a chord can be reached', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await openSounds(page);
  const status = await page.locator('footer.status').boundingBox();
  const grid = await stage(page).locator('.sound-grid').boundingBox();
  const side = await panel(page).boundingBox();
  expect(grid.x + grid.width).toBeLessThanOrEqual(side.x + 1);
  expect(side.x + side.width).toBeLessThanOrEqual(1366);
  // Four cards a row, as the board.
  const first = await cards(page).nth(0).boundingBox();
  const fourth = await cards(page).nth(3).boundingBox();
  expect(Math.abs(first.y - fourth.y)).toBeLessThan(2);
  const make = panel(page).getByRole('radio', { name: 'High and low' });
  await make.scrollIntoViewIfNeeded();
  await expect(make).toBeInViewport();
  const box = await make.boundingBox();
  expect(box.y + box.height).toBeLessThanOrEqual(status.y + 1);
});

test('every library sound can be heard in a tune and played yourself from the panel; nothing is written to the song', async ({ page }) => {
  expectMessage(KNOWN.midiAsk);
  await openSounds(page);
  // The Orchestra family, where the earlier Violin is (the Tune's default is now in Lead).
  await family(page, 'Orchestra').click();
  await card(page, 'Violin').click();
  await page.evaluate(() => {
    window.__played = 0;
    const t = window.App.ui.app.transport;
    const was = t.soundParts;
    t.soundParts = function () { window.__played += 1; return was.apply(this, arguments); };
  });
  const before = await page.evaluate(() => JSON.stringify(window.App.ui.app.store.state.song));
  const hear = panel(page).locator('.lib-example');
  await expect(hear).toHaveText('Hear it in a tune');
  await expect(panel(page).getByRole('button', { name: 'Play it yourself' })).toBeVisible();
  await expect(panel(page).locator('.lib-play-hint')).toHaveText('Play with the keys or the keys on screen. Nothing goes into your song.');
  await expect(panel(page).locator('.lib-example-use')).toBeHidden();
  await hear.click();
  await expect(hear).toHaveAttribute('aria-pressed', 'true');
  await expect(hear).toHaveText('Stop');
  await expect.poll(() => page.evaluate(() => window.__played)).toBeGreaterThanOrEqual(1);
  // Another card's choice stops the example.
  await hear.click();
  await expect(hear).toHaveText('Hear it in a tune');

  await panel(page).getByRole('button', { name: 'Play it yourself' }).click();
  const keys = stage(page).locator('.mine-keys');
  await expect(keys).toBeVisible();
  await expect(keys).toContainText('Violin');
  const n = await page.evaluate(() => window.__played);
  await keys.locator('.mine-key').nth(4).dispatchEvent('pointerdown');
  await expect.poll(() => page.evaluate(() => window.__played)).toBeGreaterThanOrEqual(n + 1);
  expect(await page.evaluate(() => JSON.stringify(window.App.ui.app.store.state.song))).toBe(before);
  await keys.getByRole('button', { name: 'Close' }).click();
  await expect(keys).toBeHidden();
  // A drum kit's panel has no tune to hear: the kit cards keep their own way.
  await family(page, 'Drum kits').click();
  await expect(panel(page).locator('.lib-example')).toBeHidden();
});
