// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: BGN-013, BGN-014, BGN-015, SND-024, UIX-008, EDT-010, NFR-007, NFR-008.
// Simple view slice 8 (docs/design/simple-build-plan.md, boards desktop-18
// and desktop-23; docs/design/simple-mode.md 2.3, 5 and 6): the Start screen
// with the demo song loaded on first open, the style starters, the example
// songs, the first lesson, the first-run tips; and the tempo changes of
// the tempo changes (Change tempo here, flags on the step row).
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { reviewDir } = require('../helpers/review-dir.js');
const { PACED } = require('../helpers/e2e-sets.js');
const identity = require('../helpers/identity.js');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const state = (page, key) => page.evaluate((k) => JSON.parse(JSON.stringify(window.App.ui.app.store.state[k])), key);
const start = (page) => page.locator('section.start-stage');
const cards = (page) => page.locator('.style-card');

test('the first open shows the Start screen with the demo song loaded and ready', async ({ page }, testInfo) => {
  await expect(start(page)).toBeVisible();
  await expect(page.locator('h1.start-title')).toHaveText('Make music for the ZX Spectrum');
  await expect(page.locator('.start-demo h2')).toHaveText(/^Press Play to hear what .+ can do$/);
  await expect(page.locator('.start-demo p')).toHaveText('"In the Hall of the Mountain King", a short demo song. Then change it and make it yours.');
  expect(await page.evaluate(() => window.App.ui.app.store.state.song.title)).toBe('In the Hall of the Mountain King');
  await expect(page.locator('.status-hint')).toHaveText('Pick a style, or press Play');
  // The transport and the stages give way to it, as the board shows.
  await expect(page.locator('#app .transport')).toBeHidden();
  // All ten starters at once, no More styles (D0k, 11 December 2026): four columns on a desktop or a tablet, five on a
  // phone held sideways (boards desktop-78, tablet-57, phone-55). Was seven cards and More styles (3).
  await expect(cards(page)).toHaveCount(10);
  await expect(cards(page).first().locator('.style-name')).toHaveText('Game loop');
  await expect(cards(page).last().locator('.style-name')).toHaveText('Empty');
  await expect(page.locator('.style-more')).toHaveCount(0);
  const cols = await page.locator('.style-grid').evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length);
  expect(cols).toBe(/phone/.test(testInfo.project.name) ? 5 : 4);
});

test('at 1440 x 900 Start with a style stays in view without scrolling, and the title is 28 px with a 15 px subtitle, as on the board', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await cards(page).filter({ hasText: 'Reggae and ska' }).click(); // was Rock band, taken out (the ten-styles ruling, 11 December 2026)
  const box = await page.locator('.start-with-button').boundingBox();
  expect(box.y + box.height).toBeLessThanOrEqual(900);
  await cards(page).filter({ hasText: 'Metal' }).click();
  await expect(page.locator('.start-with-button')).toHaveText('Start with Metal');
  const size = await page.locator('h1.start-title').evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  expect(size).toBe(28);
  const sub = await page.locator('.start-sub').evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  expect(sub).toBe(15);
});

test('the lesson opens its own in-key song, the Four-chord pop starter\'s tune, not the demo', async ({ page }) => {
  // The Start page's one lesson button opens the list; Four-chord pop is its first row (D0k, 8 December 2026).
  await page.locator('.start-lessons').click();
  await page.locator('.lessons-row[data-lesson="fourChordPop"]').click();
  await expect(page.locator('.lesson-card:not(.tip-card)')).toContainText('Four-chord pop · step 1 of 8');
  expect(await page.evaluate(() => window.App.ui.app.store.state.song.title)).not.toBe(await page.evaluate(() => window.App.presets.songs.demo.title));
  expect(await page.evaluate(() => {
    const a = window.App.ui.app.store.state.song, b = window.App.ui.lessonsModel.buildSong('fourChordPop');
    return JSON.stringify(a.patterns.map((p) => p.parts)) === JSON.stringify(b.patterns.map((p) => p.parts));
  })).toBe(true);
  expect(await page.evaluate(() => window.App.ui.app.store.state.song.scaleLock)).toBe(true);
});

test('the demo song opens with scale lock off', async ({ page }) => {
  expect(await page.evaluate(() => window.App.ui.app.store.state.song.scaleLock)).toBe(false);
});

test('the big Play button plays the demo song, and again stops it', async ({ page }) => {
  await page.locator('.start-play').click();
  await page.waitForFunction(() => window.App.ui.app.store.state.playing === true, null, { timeout: 15000 });
  await page.locator('.start-play').click();
  await page.waitForFunction(() => window.App.ui.app.store.state.playing === false);
});

test('picking a style then Start with it opens a song with its sounds, beat, chords, tempo and its tune in named blocks', async ({ page }) => {
  // Nothing chosen: Start with waits, disabled, above the line about what it loads.
  await expect(page.locator('.start-with-button')).toBeDisabled();
  await expect(page.locator('.start-loads')).toHaveText('Loads sounds, a beat, chords and a tempo. Change anything later.');
  await cards(page).filter({ hasText: 'Metal' }).click();
  // Chosen, as board desktop-79 shows: the style's name and its two lines, Start empty and Start with it; the
  // nothing-chosen line is gone. Was: the line about what it loads, still shown after the choice.
  await expect(page.locator('.start-with-button')).toHaveText('Start with Metal');
  await expect(page.locator('.start-chosen-name')).toHaveText('Metal');
  await expect(page.locator('.start-chosen-lines')).toHaveText('Band set with buzz overdrive · Riffs, fast double kick');
  await expect(page.locator('.start-empty-button')).toHaveText('Start empty');
  await expect(page.locator('.start-loads')).toHaveCount(0);
  await page.locator('.start-with-button').click();
  await expect(start(page)).toBeHidden();
  const info = await page.evaluate(() => {
    const s = window.App.ui.app.store.state.song;
    const core = window.App.core;
    return {
      tune: core.partSoundOf(s, 'tune').name, kit: core.kitOf(s).id, names: s.patterns.map((p) => p.name),
      key: s.key, bars: s.patterns[0].chords.length, drums: s.patterns[0].parts.drums.length > 0, scaleLock: s.scaleLock
    };
  });
  // Start with Metal opens Metal's own tune (the ten starters, D0k, 11 December 2026), with its own sounds and blocks. Was the
  // style's four empty blocks: tune 'Slow fading lead', names Verse 1, Verse 2, Chorus, Ending.
  expect(info).toEqual({ tune: 'Overdriven guitar', kit: 'rockKit', names: ['Intro', 'Verse', 'Chorus', 'Break', 'Solo', 'End'], key: { fifths: 1, mode: 'minor' }, bars: 4, drums: true, scaleLock: true });
  await expect(page.locator('section.write-stage, .write-host').first()).toBeVisible();
});

test('every style starter opens (with its tune and empty), and Start with Sci-fi opens its tune sounds', async ({ page }) => {
  // The starter tunes use moves and the scene's features: their code (the features group) is loaded first, as opening one does.
  const ids = await page.evaluate(() => window.App.load('start').then(() => window.App.load('features')).then(() => window.App.presets.styles.list.map((s) => s.id)));
  expect(ids.length).toBe(10); // was 19
  const bad = await page.evaluate((list) => list.filter((id) => !window.App.core.validateSong(window.App.ui.startModel.buildStarterSong(id)).ok
    || !window.App.core.validateSong(window.App.ui.startModel.buildStarterSong(id, { empty: true })).ok), ids);
  expect(bad).toEqual([]);
  await cards(page).filter({ hasText: 'Sci-fi' }).click();
  await page.locator('.start-with-button').click();
  await expect(start(page)).toBeHidden();
  // Was bassBuzz4 (the style's own sounds; a double click started it): the starter opens with its tune's sounds.
  expect(await page.evaluate(() => window.App.core.partSoundOf(window.App.ui.app.store.state.song, 'bass').id)).toBe('bassBuzz2');
});

test('a card touched plays its tune and chooses it: the card is marked, the bar shows Stop, and Stop ends the tune', async ({ page }) => {
  await page.locator('.style-card[data-style="blues"]').click();
  await expect(page.locator('.style-card.selected')).toHaveCount(1);
  await expect(page.locator('.style-card[data-style="blues"]')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => state(page, 'sampling')).toBe('blues');
  await expect(page.locator('.start-stop')).toHaveAttribute('aria-label', 'Stop the sample of Blues');
  await page.locator('.start-stop').click();
  await expect.poll(() => state(page, 'sampling')).toBe(null);
  await expect(page.locator('.style-card[data-style="blues"]')).toHaveAttribute('aria-pressed', 'true');
});

test('See the examples lists thirteen songs, and one opens in Write', async ({ page }) => {
  await page.locator('.start-examples').click();
  await expect(page.locator('.example-card')).toHaveCount(13);
  await page.locator('.example-card').filter({ hasText: 'Ode to Joy' }).locator('.example-open').click();
  await expect(start(page)).toBeHidden();
  expect(await page.evaluate(() => window.App.ui.app.store.state.song.title)).toBe('Ode to Joy');
  expect(await state(page, 'stage')).toBe('write');
});

test('Help opens the lesson, the examples and the tips; the lesson walks eight steps, each done by doing it, the last waiting for the saved file', async ({ page }) => {
  // The Start page's one lesson button opens the list; Four-chord pop is its first row (D0k, 8 December 2026).
  await page.locator('.start-lessons').click();
  await page.locator('.lessons-row[data-lesson="fourChordPop"]').click();
  const card = page.locator('.lesson-card:not(.tip-card)');
  await expect(card).toBeVisible();
  await expect(card).toContainText('Four-chord pop · step 1 of 8');
  await expect(page.locator('.status-hint')).toHaveText('Lesson: press Play, then Stop');
  // Step 1: Play, then Stop.
  await page.evaluate(() => window.App.ui.app.store.set({ playing: true }));
  await page.evaluate(() => window.App.ui.app.store.set({ playing: false }));
  await expect(card).toContainText('step 2 of 8');
  await expect(card.locator('h2')).toHaveText('Change three notes');
  await expect(card).toContainText('0 of 3 changed');
  await expect(page.locator('.status-hint')).toHaveText('Lesson: drag a blue note to a new row');
  // Step 2: three notes changed (one at a time, the count follows).
  await page.evaluate(() => { window.App.ui.app.store.edit((s) => { const i = window.App.ui.app.store.patternIndex(); s.patterns[i].parts.tune[0].note += 2; return true; }, { patterns: [window.App.ui.app.store.patternIndex()] }); });
  await expect(card).toContainText('1 of 3 changed');
  await page.evaluate(() => { const st = window.App.ui.app.store; st.edit((s) => { const t = s.patterns[st.patternIndex()].parts.tune; t[1].note += 2; t[2].note -= 2; return true; }, { patterns: [st.patternIndex()] }); });
  await expect(card).toContainText('step 3 of 8');
  expect(await state(page, 'stage')).toBe('sounds');
  // Step 3: another sound for the Tune.
  await page.evaluate(() => window.App.load('sounds').then(() => {
    const st = window.App.ui.app.store;
    st.edit((s) => { window.App.ui.soundsModel.useSound(s, 'tune', window.App.presets.library.sounds.flute); return true; });
  }));
  await expect(card).toContainText('step 4 of 8');
  expect(await state(page, 'stage')).toBe('write');
  // Step 4: four hits in the drum grid.
  await page.evaluate(() => {
    const st = window.App.ui.app.store;
    st.edit((s) => { const p = s.patterns[st.patternIndex()]; p.parts.drums = (p.parts.drums || []).concat([1, 3, 5, 7].map((row) => ({ row, drum: 'hat' }))); return true; }, { patterns: [st.patternIndex()] });
  });
  await expect(card).toContainText('step 5 of 8');
  // Step 5: a Chords note of the user's own.
  await page.evaluate(() => {
    const st = window.App.ui.app.store;
    st.edit((s) => { const p = s.patterns[st.patternIndex()]; p.parts.chords = (p.parts.chords || []).concat([{ row: 60, length: 2, note: 60 }]); return true; }, { patterns: [st.patternIndex()] });
  });
  await expect(card).toContainText('step 6 of 8');
  // Step 6: another chord for bar 3.
  await page.evaluate(() => {
    const st = window.App.ui.app.store;
    st.edit((s) => { const c = s.patterns[st.patternIndex()].chords.filter((x) => x.bar === 2)[0]; c.root = (c.root + 5) % 12; return true; }, { patterns: [st.patternIndex()] });
  });
  // Step 7: the lesson's skill, bars 1 to 4 Am, F, C, G.
  await expect(card).toContainText('step 7 of 8');
  await expect(card.locator('h2')).toHaveText('Turn the chords round');
  await expect(page.locator('.status-hint')).toHaveText('Lesson: make bars 1 to 4 Am, F, C, G');
  await page.evaluate(() => {
    const st = window.App.ui.app.store;
    st.edit((s) => { [[9, 'minor'], [5, 'major'], [0, 'major'], [7, 'major']].forEach(([root, quality], bar) => { const c = s.patterns[st.patternIndex()].chords.filter((x) => x.bar === bar)[0]; c.root = root; c.quality = quality; }); return true; }, { patterns: [st.patternIndex()] });
  });
  // Step 8: waits for Play on a Spectrum to be saved in Share.
  await expect(card).toContainText('step 8 of 8');
  await expect(card.locator('h2')).toHaveText('Play it on a Spectrum');
  await expect(page.locator('.status-hint')).toHaveText('Lesson: press Play on a Spectrum in Share');
  await card.locator('.lesson-share').click();
  expect(await state(page, 'stage')).toBe('share');
  await expect(card).toContainText('step 8 of 8');
  await page.evaluate(() => window.App.ui.app.store.set({ spectrumSaved: window.App.ui.app.store.state.spectrumSaved + 1 }));
  await expect(card).toContainText('Four-chord pop · finished');
  await expect(card.locator('h2')).toHaveText('You made a Four-chord pop tune');
  await expect(page.locator('.status-hint')).toHaveText('Lesson finished');
  await card.locator('.lesson-close').click();
  await expect(card).toBeHidden();
  expect(await state(page, 'lesson')).toBe(null);
});

test('Skip this step moves on, and Leave the lesson closes it', async ({ page }) => {
  // The Start page's one lesson button opens the list; Four-chord pop is its first row (D0k, 8 December 2026).
  await page.locator('.start-lessons').click();
  await page.locator('.lessons-row[data-lesson="fourChordPop"]').click();
  const card = page.locator('.lesson-card:not(.tip-card)');
  await card.locator('.lesson-skip').click();
  await expect(card).toContainText('step 2 of 8');
  await card.locator('.lesson-leave').click();
  await expect(card).toBeHidden();
  expect(await state(page, 'lesson')).toBe(null);
});

// The keys sheet is in Simple's Help too (interaction.md 1.13: every view).
test('the Help menu offers the lesson, the examples, the tips and the keys, and restarts the lesson', async ({ page }) => {
  await cards(page).filter({ hasText: 'Empty' }).click();
  await page.locator('.start-empty-button').click(); // was More styles and a double click (ten starters, D0k, 11 December 2026)
  await page.getByRole('button', { name: 'Help' }).click();
  await expect(page.getByRole('menuitem')).toHaveText(['Your first tune in 5 minutes', 'Lessons', 'How songs work', 'See the examples', 'Show tips while I work', 'Keys', 'About ' + identity.name]);
  await page.getByRole('menuitem', { name: 'Your first tune in 5 minutes' }).click();
  await expect(page.locator('.lesson-card:not(.tip-card)')).toContainText('step 1 of 8');
});

test('first-run tips: one the first time each stage is opened, Next hides it, Skip tips turns them off', async ({ page }) => {
  await cards(page).filter({ hasText: 'Empty' }).click();
  await page.locator('.start-empty-button').click(); // was More styles and a double click (ten starters, D0k, 11 December 2026)
  const tip = page.locator('.tip-card');
  await expect(tip).toContainText('Tip 1 of 4 · Click to add a note');
  await tip.getByRole('button', { name: 'Next' }).click();
  await expect(tip).toBeHidden();
  await page.getByRole('navigation', { name: 'Workspace' }).getByRole('button', { name: 'Sounds' }).click();
  await expect(tip).toContainText('Tip 2 of 4 · Try a sound');
  await tip.getByRole('button', { name: 'Skip tips' }).click();
  await expect(tip).toBeHidden();
  await page.getByRole('navigation', { name: 'Workspace' }).getByRole('button', { name: 'Song' }).click();
  await expect(tip).toBeHidden();
});

test('a tip steps aside while the fixes list or any panel is open, and comes back when it closes', async ({ page }) => {
  await cards(page).filter({ hasText: 'Empty' }).click();
  await page.locator('.start-empty-button').click(); // was More styles and a double click (ten starters, D0k, 11 December 2026)
  const tip = page.locator('.tip-card');
  await expect(tip).toContainText('Tip 1 of 4');
  expect(await page.evaluate(() => window.App.ui.fixesReady)).toBe(true);
  await page.evaluate(() => window.App.ui.fixes.open(true));
  await expect(page.locator('.fixes-panel')).toBeVisible();
  await expect(tip).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(page.locator('.fixes-panel')).toHaveCount(0);
  await expect(tip).toBeVisible();
  await page.getByRole('button', { name: 'Help' }).click();
  await expect(page.getByRole('menu')).toBeVisible();
  await expect(tip).toBeHidden();
});

// ---- tempo changes at any block and any step 

async function openDemo(page) {
  await page.evaluate(() => window.App.ui.app.store.set({ start: false }));
}

test('the demo song rises in tempo, block by block, and the top bar shows the tempo where the cursor is', async ({ page }) => {
  await openDemo(page);
  const tempoAt = (pos) => page.evaluate((p) => { const st = window.App.ui.app.store; st.set({ position: p, row: 0 }); return window.App.ui.writeTools.tempoAt(st.state.song, p, 0); }, pos);
  expect([await tempoAt(0), await tempoAt(1), await tempoAt(2), await tempoAt(3), await tempoAt(4)]).toEqual([94, 107, 125, 150, 188]);
  await page.evaluate(() => window.App.ui.app.store.set({ position: 3, row: 0 }));
  await expect(page.locator('.simple-tempo .readout-value')).toContainText('150');
});

test('the Tempo box offers the whole song or from here on; from here on adds a flag on the step row, one undo step', async ({ page }) => {
  await openDemo(page);
  await page.evaluate(() => window.App.ui.app.store.set({ position: 1, row: 16 }));
  await page.locator('.simple-tempo').click();
  const box = page.locator('.tempo-box');
  const scope = box.getByRole('radio');
  await expect(scope).toHaveText(['The whole song', 'From here on']);
  await expect(box.getByRole('radio', { name: 'From here on' })).toHaveAttribute('aria-checked', 'true');
  const undoBefore = await page.evaluate(() => window.App.ui.app.store.history().undo);
  await box.locator('.tempo-slider').fill('200');
  // Played true (EDT-020): the tempo asked for, its steps at their true speeds.
  const nearest = await page.evaluate(() => window.App.ui.writeTools.trueTempo(window.App.ui.app.store.state.song, 200));
  expect(nearest.bpm).toBe(200);
  // The demo's second block already starts at a new tempo, flagged on its first step.
  const flag = page.locator('.tempo-flag[data-row="16"]');
  await expect(flag).toHaveCount(1);
  await expect(flag).toHaveText(nearest.bpm + ' bpm');
  expect(await page.evaluate(() => window.App.ui.app.store.history().undo)).toBe(undoBefore + 1);
  const pi = await page.evaluate(() => window.App.ui.app.store.patternIndex());
  const changes = await page.evaluate((i) => window.App.ui.writeTools.changesIn(window.App.ui.app.store.state.song, i), pi);
  expect(changes).toEqual([{ row: 0, frames: 7 }, { row: 16, frames: nearest.speed }]);
  // Clicking the flag opens the box for it, which can remove it.
  await flag.click();
  await page.getByRole('button', { name: 'Remove this tempo change' }).click();
  await expect(flag).toHaveCount(0);
  await page.evaluate(() => window.App.ui.app.store.undo());
  await expect(flag).toHaveCount(1);
});

test('on the song\'s first step the Tempo box changes the whole song', async ({ page }) => {
  await openDemo(page);
  await page.evaluate(() => window.App.ui.app.store.set({ position: 0, row: 0 }));
  await page.locator('.simple-tempo').click();
  await expect(page.locator('.tempo-box').getByRole('radio')).toHaveCount(0);
  await page.locator('.tempo-slider').fill('100');
  const speed = await page.evaluate(() => window.App.ui.app.store.state.song.speed);
  expect(speed).toBe(await page.evaluate(() => window.App.ui.writeTools.trueTempo(window.App.ui.app.store.state.song, 100).speed));
  // The whole song plays 100 true (EDT-020).
  expect(await page.evaluate(() => window.App.ui.app.store.state.song.bpm)).toBe(100);
});

test('a tempo change in the middle of a block really changes how long the steps last', async ({ page }) => {
  await openDemo(page);
  const gaps = await page.evaluate(() => {
    const st = window.App.ui.app.store;
    const core = window.App.core;
    const pi = st.state.song.positions[0];
    st.edit((s) => { window.App.ui.writeTools.setTempo(s, pi, 8, 3); return true; }, { patterns: [pi] });
    const rows = core.sequenceSong(st.state.song).rows.filter((r) => r.position === 0);
    return [rows[1].frame - rows[0].frame, rows[9].frame - rows[8].frame, rows[12].frame - rows[11].frame];
  });
  expect(gaps).toEqual([8, 3, 3]);
});

test('Change tempo here is in a block\'s menu on the Song stage, and the block says where it changes', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('navigation', { name: 'Workspace' }).getByRole('button', { name: 'Song' }).click();
  const second = page.locator('section.song-stage .song-block').nth(1);
  await expect(second.locator('.song-block-tempo')).toHaveText('From here: 107 bpm');
  await second.click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Change tempo here' }).click();
  await expect(page.locator('.tempo-box')).toBeVisible();
  await page.locator('.tempo-slider').fill('120');
  // Played true (EDT-020): the tempo asked for.
  await expect(second.locator('.song-block-tempo')).toHaveText('From here: 120 bpm');
});

test('Settings in Simple view is reached through Find anything and Ctrl+Comma', async ({ page }) => {
  await page.locator('.simple-find').click();
  const find = page.getByRole('dialog', { name: 'Find anything' });
  await expect(find).toBeVisible();
  await find.getByRole('searchbox').fill('sett');
  await find.getByRole('option', { name: 'Settings…' }).click();
  await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible();
  await page.getByRole('dialog', { name: 'Settings' }).getByRole('button', { name: 'Close' }).click();
  await page.keyboard.press('Control+,');
  await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible();
});

test('the Write stage is not a start-up file: it loads after Start is drawn, and Key and Tempo wait for it', async ({ page }) => {
  const own = require('node:fs').readFileSync('index.html', 'utf8');
  for (const f of ['src/ui/roll.js', 'src/ui/write-tools.js', 'src/ui/drum-grid.js', 'src/ui/chord-track.js']) expect(own).not.toContain(f);
  await expect(start(page)).toBeVisible();
  // Once Start is up the Write files have been fetched, after Start's own.
  expect(await page.evaluate(() => window.App.loaded('write'))).toBe(true);
  const order = await page.evaluate(() => [...document.querySelectorAll('script[src]')].map((s) => s.getAttribute('src')));
  expect(order.indexOf('src/ui/start.js')).toBeGreaterThan(-1);
  expect(order.indexOf('src/ui/roll.js')).toBeGreaterThan(order.indexOf('src/ui/start.js'));
  // Opening Write needs no wait: the stage is built.
  await page.evaluate(() => window.App.ui.app.store.set({ start: false }));
  await expect(page.locator('.write .roll')).toBeVisible();
});

test('the Write stage is not drawn behind the Start screen: no room map is worked out until Write is shown, then it is drawn whole', async ({ page }) => {
  // Count the room maps asked for, from the first script on.
  await page.addInitScript(() => {
    window.__maps = { drums: 0, roll: 0 };
    const ui = {};
    const wrap = (name, count) => {
      let model;
      Object.defineProperty(ui, name, {
        configurable: true, enumerable: true,
        get() { return model; },
        set(m) {
          const own = m.roomMap;
          m.roomMap = function () { window.__maps[count]++; return own.apply(this, arguments); };
          model = m;
        }
      });
    };
    wrap('drumModel', 'drums');
    wrap('rollModel', 'roll');
    window.App = { ui };
  });
  await page.reload();
  await page.evaluate(() => window.App.ui.app.ready);
  await expect(start(page)).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.App.loaded('write'))).toBe(true);
  // The Write files have run and the stage is built, but nothing of it is drawn.
  await expect.poll(() => page.evaluate(() => document.querySelectorAll('.write').length)).toBe(1);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.__maps)).toEqual({ drums: 0, roll: 0 });
  expect(await page.locator('.write .drum-box').count()).toBe(0);
  // Write shown: the roll, its notes, the drum boxes and their room, all drawn.
  await page.evaluate(() => window.App.ui.app.store.set({ start: false }));
  await expect(page.locator('.write .roll')).toBeVisible();
  const maps = await page.evaluate(() => window.__maps);
  expect(maps.drums).toBeGreaterThan(0);
  expect(maps.roll).toBeGreaterThan(0);
  const notes = await page.evaluate(() => {
    const s = window.App.ui.app.store;
    const parts = s.state.song.patterns[s.patternIndex()].parts || {};
    return ['tune', 'chords', 'bass'].reduce((n, p) => n + (parts[p] || []).length, 0);
  });
  expect(notes).toBeGreaterThan(0);
  await expect(page.locator('.write .roll-note')).toHaveCount(notes);
  await expect(page.locator('.write .drum-row').first().locator('.drum-box')).toHaveCount(await page.evaluate(() => window.App.ui.app.store.pattern().rows));
});

test('Key opens its chooser whether or not the Write files have loaded', async ({ page }) => {
  await page.evaluate(() => window.App.ui.app.store.set({ start: false }));
  await page.locator('.simple-key').click();
  await expect(page.locator('.key-chooser')).toBeVisible();
});

// ---- Margin notes of the example songs (songs.md 17)
test('an example song opens with its margin notes, and a link opens and lights its control', PACED, async ({ page }) => {
  await page.locator('.start-examples').click();
  await page.locator('.example-card').filter({ hasText: 'Ode to Joy' }).locator('.example-open').click();
  const notes = page.locator('.margin-notes');
  await expect(notes).toBeVisible();
  await expect(notes.locator('.margin-note')).toHaveCount(2);
  // The words of a note are the design's, with the links as buttons.
  await expect(notes.locator('.margin-note').first()).toContainText('The Clarinet is the chip');
  await notes.locator('.margin-link', { hasText: 'Clarinet' }).click();
  await expect.poll(() => state(page, 'stage')).toBe('sounds');
  await expect(page.locator('.margin-lit')).toHaveCount(1);
  await expect(page.locator('.margin-lit')).toHaveAttribute('data-sound', 'clarinet');
  // The light goes out after two seconds.
  await expect(page.locator('.margin-lit')).toHaveCount(0, { timeout: 4000 });
});

test('the notes can be hidden and shown, and go when another song is opened', async ({ page }) => {
  await page.locator('.start-examples').click();
  await page.locator('.example-card').filter({ hasText: 'Lullaby' }).locator('.example-open').click();
  const notes = page.locator('.margin-notes');
  await expect(notes.locator('.margin-note')).toHaveCount(2);
  await notes.getByRole('button', { name: 'Hide notes' }).click();
  await expect(page.locator('.margin-note')).toHaveCount(0);
  await page.getByRole('button', { name: 'Show notes' }).click();
  await expect(page.locator('.margin-note')).toHaveCount(2);
  await page.evaluate(() => window.App.ui.app.store.set({ start: true }));
  await expect(page.locator('.margin-notes')).toHaveCount(0);
});

test('the demo song has three notes and the room map link lights the room legend', async ({ page }) => {
  await page.locator('.start-play').click();
  const notes = page.locator('.margin-notes');
  await page.evaluate(() => window.App.ui.app.store.set({ start: false }));
  await expect(notes.locator('.margin-note')).toHaveCount(3);
  await notes.locator('.margin-link', { hasText: 'room map' }).click();
  await expect(page.locator('.margin-lit')).toHaveCount(1);
});

test('Write in guitar tab is the last of the four cards in the right column (Copy a whole song withdrawn, NOT-020); Start a tab song opens a tab song in Pro, Write, Tab', async ({ page }) => {
  const cardsRight = page.locator('.start-side .start-card');
  await expect(cardsRight).toHaveCount(4);
  await expect(page.locator('.start-copysong')).toHaveCount(0);
  const card = page.locator('.start-side .start-tab');
  await expect(card.locator('h3')).toHaveText('Write in guitar tab');
  await expect(card).toContainText('Guitar and bass tab with a drum kit, ready for you to type frets. Tab, notes and tracker are the same song.');
  const go = card.getByRole('button', { name: 'Start a tab song' });
  await expect(go).toHaveAttribute('data-help', 'start.tab.go');
  // It follows the three cards before it, last in the column.
  expect(await page.locator('.start-side').evaluate((el) => Array.from(el.children).map((c) => c.className.replace('start-card', '').trim() || 'card').pop())).toBe('start-tab');
  await go.click();
  await expect.poll(() => state(page, 'view')).toBe('pro');
  expect(await state(page, 'stage')).toBe('write');
  expect(await state(page, 'displayMode')).toBe('tab');
  expect(await state(page, 'start')).toBe(false);
  const tab = await page.evaluate(() => window.App.ui.app.store.state.song.tab);
  expect(tab).toEqual({ tune: { instrument: 'guitar' }, bass: { instrument: 'bass' }, chords: { instrument: 'none' } });
  await expect(page.getByRole('region', { name: 'Tab' }).first().locator('svg')).toBeVisible();
});

test('review pictures: Start with the guitar tab card, at 1440 x 900 and on a tablet', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'folder-chromium', 'pictures from one browser');
  const out = reviewDir();
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.locator('.start-side .start-tab')).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: require('node:path').join(out, 'desktop-34-start-guitar-tab.png') });
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: require('node:path').join(out, 'tablet-24-start-guitar-tab.png') });
});
