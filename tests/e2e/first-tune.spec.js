// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: BGN-013, BGN-014, BGN-015, BGN-016, BGN-018, UIX-021.
// The first tune, start to finish (docs/design/lessons.md sections 3, 5, 6
// and 9). The Start screen laid out inside the screen and a style starter
// started (desktop and tablets; the phone Start screen waits for its board).
// The lesson card at desktop, tablet and phone sizes: the Four-chord pop
// lesson, the first-run lesson, opens its own song and is walked through
// all 8 steps, each moving on by itself as soon as it is done, with no Skip;
// Play makes sound and step 8 saves a valid .tap from Share (BGN-018); the
// done card names the skill, its guide topic and the next lesson. Progress
// is kept across a reload, with Carry on from step n and Start again; the
// song open before the lesson stays in Recent; a step the song can no
// longer do says so; the card shows in Pro too; on a phone held sideways it
// stands below the top bar and the chips row. Review pictures of the card
// go to capture-out/review/design/lessons/.
'use strict';
const path = require('node:path');
const { test, expect } = require('../helpers/clean-page.js');
const { PLATFORM } = require('../helpers/e2e-sets.js');
const { reviewDir } = require('../helpers/review-dir.js');
const { readTap, readHeader } = require('../helpers/z80-harness');

const isPhone = (testInfo) => /phone/.test(testInfo.project.name);
const isTablet = (testInfo) => /tablet/.test(testInfo.project.name);

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const state = (page, key) => page.evaluate((k) => JSON.parse(JSON.stringify(window.App.ui.app.store.state[k])), key);
const card = (page) => page.locator('.lesson-card:not(.tip-card)');

// Nothing sideways: the page is no wider than the window, and the named
// control is whole inside it, left and right.
async function expectInside(page, locator, what) {
  const vw = await page.evaluate(() => document.documentElement.clientWidth);
  const box = await locator.boundingBox();
  expect(box, what + ' is drawn').not.toBeNull();
  expect(box.x, what + ' starts inside the window').toBeGreaterThanOrEqual(0);
  expect(box.x + box.width, what + ' ends inside the window').toBeLessThanOrEqual(vw + 0.5);
}
async function expectNoSidewaysScroll(page) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over).toBeLessThanOrEqual(1);
}
// A touch target is at least 40 px each way on a tablet (docs/14).
async function expectTouchSize(locator, what) {
  const box = await locator.boundingBox();
  expect(box.height, what + ' is tall enough to touch').toBeGreaterThanOrEqual(40);
  expect(box.width, what + ' is wide enough to touch').toBeGreaterThanOrEqual(40);
}
// The card whole inside the window, its own buttons reachable.
async function cardInView(page, what, buttons) {
  const c = card(page);
  await expectInside(page, c, 'the lesson card at ' + what);
  const box = await c.boundingBox();
  const vh = await page.evaluate(() => window.innerHeight);
  expect(box.y, 'the lesson card at ' + what + ' starts inside the window').toBeGreaterThanOrEqual(0);
  expect(box.y + box.height, 'the lesson card at ' + what + ' ends inside the window').toBeLessThanOrEqual(vh + 0.5);
  for (const sel of buttons) {
    const b = c.locator(sel);
    await b.scrollIntoViewIfNeeded();
    await expectInside(page, b, sel + ' at ' + what);
  }
  await expectNoSidewaysScroll(page);
}
async function picture(page, name) {
  await page.screenshot({ path: path.join(reviewDir(), 'lessons', name + '-' + test.info().project.name + '.png') });
}

// Chooses Four-chord pop in the lessons list from the Start page. The tablet and the phone boards (tablet-141, phone-286) have no
// demo strip and so no lesson button on Start: there the list is reached by the top bar's More menu (tablet) and the Menu's Help page
// (phone), as the other sizes' Help menu does.
async function chooseFourChordPop(page) {
  if (await page.locator('.start-lessons').isVisible()) {
    await page.locator('.start-lessons').click();
    await page.locator('.lessons-row[data-lesson="fourChordPop"]').click();
    return;
  }
  if (/phone/.test(test.info().project.name)) {
    const body = page.locator('.pp-body');
    // The phone's Start page has no Menu button of its own (phone-286): Back to the song, then Menu.
    await page.locator('#app > .pp-header .pp-back').click();
    await page.locator('.menu-button').click();
    await body.locator('.pp-menu-item', { hasText: 'Help' }).first().click();
    await body.locator('.pp-menu-item', { hasText: 'Lessons' }).first().click();
    await body.locator('.pp-lessons .pp-menu-item').first().click();
    return;
  }
  await page.locator('.more-button').click();
  await page.locator('.menu-item.more-lessons').click();
  await page.locator('.lessons-row[data-lesson="fourChordPop"]').click();
}

// Opens the first-run lesson from the Start screen's lesson button.
async function openLesson(page) {
  // The Start page's one lesson button opens the list; Four-chord pop is its first row (D0k, 8 December 2026).
  await chooseFourChordPop(page);
  await expect(card(page)).toBeVisible();
}

// The song edits each step asks for, made in the block the step began on.
const edits = {
  tune: () => { const st = window.App.ui.app.store; st.edit((s) => { const t = s.patterns[st.patternIndex()].parts.tune; t[0].note += 2; t[1].note += 2; t[2].note -= 2; return true; }, { patterns: [st.patternIndex()] }); },
  sound: () => window.App.load('sounds').then(() => { window.App.ui.app.store.edit((s) => { window.App.ui.soundsModel.useSound(s, 'tune', window.App.presets.library.sounds.flute); return true; }); }),
  drums: () => { const st = window.App.ui.app.store; st.edit((s) => { const p = s.patterns[st.patternIndex()]; p.parts.drums = (p.parts.drums || []).concat([1, 3, 5, 7].map((row) => ({ row, drum: 'hat' }))); return true; }, { patterns: [st.patternIndex()] }); },
  chordsNote: () => { const st = window.App.ui.app.store; st.edit((s) => { const p = s.patterns[st.patternIndex()]; p.parts.chords = (p.parts.chords || []).concat([{ row: 60, length: 2, note: 60 }]); return true; }, { patterns: [st.patternIndex()] }); },
  bar3: () => { const st = window.App.ui.app.store; st.edit((s) => { const c = s.patterns[st.patternIndex()].chords.filter((x) => x.bar === 2)[0]; c.root = 2; c.quality = 'minor'; return true; }, { patterns: [st.patternIndex()] }); },
  // Bars 1 to 4 become Am, F, C, G, one bar at a time.
  chordBar: ([bar, root, quality]) => { const st = window.App.ui.app.store; st.edit((s) => { const c = s.patterns[st.patternIndex()].chords.filter((x) => x.bar === bar)[0]; c.root = root; c.quality = quality; return true; }, { patterns: [st.patternIndex()] }); },
};

test('Start is laid out inside the screen with its Play, lesson, starters and side cards reachable', async ({ page }, testInfo) => {
  test.skip(isPhone(testInfo), 'the phone Start page has its own test (phone-286)');
  await expect(page.locator('section.start-stage')).toBeVisible();
  await expectNoSidewaysScroll(page);
  for (const [sel, what] of [['h1.start-title', 'the title'], ...(isTablet(testInfo) ? [] : [['.start-demo', 'the demo card'], ['.start-play', 'Play'], ['.start-lessons', 'the lessons button']]), ['.style-grid', 'the style grid'], ['.start-with-button', 'Start with']]) {
    await expectInside(page, page.locator(sel).first(), what);
  }
  if (isTablet(testInfo)) {
    // (no demo strip on the tablet board, tablet-141)
    await expectTouchSize(page.locator('.style-card').first(), 'a style card');
    // (There is no More styles button any more: all ten starters show at once, D0k, 11 December 2026.)
  }
  // The side cards (open, bring in, examples) can be scrolled to and used.
  await page.locator('.start-examples').scrollIntoViewIfNeeded();
  await expectInside(page, page.locator('.start-examples'), 'See the examples');
  // Style cards never overflow their column: one card's text stays inside it.
  const spill = await page.locator('.style-card').evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth + 1).length);
  expect(spill).toBe(0);
});

test('a style starter: pick it with a finger or click, Start with it, and the Write stage opens with its song', async ({ page }, testInfo) => {
  test.skip(isPhone(testInfo), 'the phone Start screen waits for its board');
  const c = page.locator('.style-card').filter({ hasText: 'Reggae and ska' }); // was Rock band, taken out (the ten-styles ruling, 11 December 2026)
  await c.scrollIntoViewIfNeeded();
  await c.click();
  const go = page.locator('.start-with-button');
  await expect(go).toHaveText('Start with Reggae and ska');
  await go.scrollIntoViewIfNeeded();
  await expectInside(page, go, 'Start with');
  await go.click();
  await expect(page.locator('section.start-stage')).toBeHidden();
  await expect(page.locator('section.write-stage, .write-host').first()).toBeVisible();
  expect(await state(page, 'stage')).toBe('write');
  await expectNoSidewaysScroll(page);
});

test('the Four-chord pop lesson walked through all 8 steps, each moving on by itself with no Skip: sound is made, a valid .tap is saved, and the done card follows', PLATFORM, async ({ page }) => {
  test.setTimeout(90000);
  await openLesson(page);
  const c = card(page);
  await expect(c).toContainText('Four-chord pop · step 1 of 8');
  // The lesson opened its own song: the Four-chord pop starter's tune, in C.
  expect(await page.evaluate(() => {
    const a = window.App.ui.app.store.state.song, b = window.App.ui.lessonsModel.buildSong('fourChordPop');
    return JSON.stringify(a.patterns.map((p) => p.parts)) === JSON.stringify(b.patterns.map((p) => p.parts));
  })).toBe(true);
  // Skip is never pressed: a press on it fails the test.
  await page.evaluate(() => document.addEventListener('click', (e) => { if (e.target.closest('.lesson-skip')) window.skipPressed = true; }, true));
  const buttons = ['.lesson-skip', '.lesson-leave'];
  await cardInView(page, 'step 1', buttons);
  await picture(page, 'step');

  // Step 1: the real Play, heard on the output, then Stop.
  await page.evaluate(() => window.App.ui.app.transport.toggle());
  await expect.poll(() => state(page, 'playing'), { timeout: 15000 }).toBe(true);
  await page.evaluate(() => {
    const player = window.App.ui.app.transport.player();
    const meter = player.context.createAnalyser();
    meter.fftSize = 2048;
    player.output.connect(meter);
    window.lessonPeak = 0;
    const data = new Float32Array(meter.fftSize);
    window.lessonTimer = setInterval(() => {
      meter.getFloatTimeDomainData(data);
      for (let i = 0; i < data.length; i++) window.lessonPeak = Math.max(window.lessonPeak, Math.abs(data[i]));
    }, 50);
  });
  await expect.poll(() => page.evaluate(() => window.lessonPeak), { timeout: 20000, message: 'the output carries a signal' }).toBeGreaterThan(0.001);
  expect(await page.evaluate(() => window.App.ui.app.transport.player().info().underruns)).toBe(0);
  await page.evaluate(() => { clearInterval(window.lessonTimer); window.App.ui.app.transport.stop(); });
  await expect(c).toContainText('step 2 of 8');
  await cardInView(page, 'step 2', buttons);

  // Step 2: three tune notes, the count shown.
  await expect(c.locator('.lesson-count')).toHaveText('0 of 3 changed');
  await picture(page, 'counted-step');
  await page.evaluate(edits.tune);
  await expect(c).toContainText('step 3 of 8');
  expect(await state(page, 'stage')).toBe('sounds');
  await cardInView(page, 'step 3', buttons);
  await page.evaluate(edits.sound);
  await expect(c).toContainText('step 4 of 8');
  expect(await state(page, 'stage')).toBe('write');
  await cardInView(page, 'step 4', buttons);
  await page.evaluate(edits.drums);
  await expect(c).toContainText('step 5 of 8');
  await cardInView(page, 'step 5', buttons);
  await page.evaluate(edits.chordsNote);
  await expect(c).toContainText('step 6 of 8');
  await cardInView(page, 'step 6', buttons);
  await page.evaluate(edits.bar3);

  // Step 7, the skill, on block A: bars 1 to 4 become Am, F, C, G, counted.
  await expect(c).toContainText('step 7 of 8');
  await expect(c.locator('h2')).toHaveText('Turn the chords round');
  expect(await page.evaluate(() => { const s = window.App.ui.app.store; return s.state.song.patterns[s.patternIndex()].name; })).toBe('A');
  await expect(page.locator('.status-hint')).toHaveText('Lesson: make bars 1 to 4 Am, F, C, G');
  await cardInView(page, 'step 7', buttons);
  await page.evaluate(edits.chordBar, [0, 9, 'minor']);
  await expect(c.locator('.lesson-count')).toHaveText('1 of 4');
  await page.evaluate(edits.chordBar, [1, 5, 'major']);
  await page.evaluate(edits.chordBar, [2, 0, 'major']);
  await page.evaluate(edits.chordBar, [3, 7, 'major']);

  // Step 8: Go to Share, Play on a Spectrum, the file caught as it is saved.
  await expect(c).toContainText('step 8 of 8');
  await expect(c.locator('h2')).toHaveText('Play it on a Spectrum');
  await cardInView(page, 'step 8', buttons.concat(['.lesson-share']));
  await c.locator('.lesson-share').click();
  expect(await state(page, 'stage')).toBe('share');
  await page.evaluate(() => {
    window.saved = [];
    window.showSaveFilePicker = async (opts) => ({
      name: opts.suggestedName,
      async createWritable() { let data = null; return { async write(b) { data = b; }, async close() { window.saved.push({ name: opts.suggestedName, bytes: Array.from(new Uint8Array(data.buffer ? data.buffer : data)) }); } }; },
    });
  });
  await page.waitForFunction(() => window.App.loaded('share'));
  await page.evaluate(() => { const b = Array.from(document.querySelectorAll('.share-save:not(.share-save-project)')).find((x) => /\.tap$/.test(x.textContent.trim()) || /\.tap$/.test(x.getAttribute('aria-label') || '')); (b || document.querySelector('.share-save:not(.share-save-project)')).scrollIntoView({ block: 'center' }); });
  await page.getByRole('button', { name: /\.tap$/ }).first().click();
  await page.waitForFunction(() => window.saved.length === 1);
  const saved = await page.evaluate(() => window.saved[0]);
  expect(saved.name).toMatch(/\.tap$/);
  // Valid: every block's length fits the file and its checksum holds
  // (readTap throws otherwise); it starts with a BASIC program header whose
  // block matches it; and it carries more than the loader.
  const blocks = readTap(Uint8Array.from(saved.bytes));
  expect(blocks.length).toBeGreaterThanOrEqual(4);
  const head = readHeader(blocks[0]);
  expect(head.type).toBe(0);
  expect(blocks[1].flag).toBe(0xff);
  expect(blocks[1].data.length).toBe(head.length);
  expect(blocks.slice(2).reduce((n, b) => n + b.data.length, 0)).toBeGreaterThan(200);

  // The done card: the skill, its guide topic, the next lesson.
  await expect(c).toContainText('Four-chord pop · finished');
  await expect(c.locator('h2')).toHaveText('You made a Four-chord pop tune');
  await expect(c.locator('.lesson-skill')).toHaveText('New skill: turning four chords round');
  await expect(c.locator('.lesson-guide')).toContainText('Read more: Notes and scales');
  // The line is a link to the guide's page (BGN-021).
  await c.locator('.lesson-guide-link').click();
  await expect(page.getByRole('dialog', { name: 'How songs work' }).locator('.guide-title')).toHaveText('Notes and scales');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'How songs work' })).toHaveCount(0);
  await expect(c.locator('.lesson-next')).toHaveText('Next lesson: Game loop');
  await cardInView(page, 'the end', ['.lesson-close', '.lesson-next']);
  await picture(page, 'done');
  expect(await page.evaluate(() => window.skipPressed === true)).toBe(false);
  // Finished is kept.
  await expect.poll(() => page.evaluate(() => window.App.platform.ready().then((a) => a.getSetting('lessons')).then((r) => r && r.lessons.fourChordPop))).toEqual({ done: true, step: null, songId: null });
  await c.locator('.lesson-close').click();
  await expect(c).toBeHidden();
  expect(await state(page, 'lesson')).toBe(null);
  await expectNoSidewaysScroll(page);
});

test('progress is kept across a reload: Carry on from step n opens the lesson\'s song as it was left; Start again begins at step 1 with a fresh copy', PLATFORM, async ({ page }) => {
  test.setTimeout(60000);
  await openLesson(page);
  const c = card(page);
  await expect(c).toContainText('step 1 of 8');
  await page.evaluate(() => { const s = window.App.ui.app.store; s.set({ playing: true }); s.set({ playing: false }); });
  await expect(c).toContainText('step 2 of 8');
  await page.evaluate(edits.tune);
  await expect(c).toContainText('step 3 of 8');
  const left = await page.evaluate(() => window.App.ui.app.store.state.song.patterns[0].parts.tune.slice(0, 3).map((n) => n.note));
  // The change is kept before the reload.
  await page.evaluate(() => window.App.ui.app.store.set({ stage: 'write' }));
  await expect.poll(() => page.evaluate(() => window.App.platform.ready().then((a) => a.getSetting('lessons')).then((r) => r && r.lessons.fourChordPop && r.lessons.fourChordPop.step))).toBe(3);
  await page.waitForTimeout(1500);
  await page.reload();
  await page.evaluate(() => window.App.ui.app.ready);
  // The lesson's song, left with a change, is not offered by Restore your
  // work (it is on screen before the app is ready, when there is one):
  // Carry on is the way back to it.
  await expect(page.getByRole('dialog', { name: 'Restore your work' })).toHaveCount(0);
  await openLesson(page);
  await expect(c.locator('.lesson-resume')).toHaveText('Carry on from step 3');
  await expect(c.locator('.lesson-restart')).toHaveText('Start again');
  await cardInView(page, 'Carry on', ['.lesson-resume', '.lesson-restart']);
  await picture(page, 'carry-on');
  await c.locator('.lesson-resume').click();
  await expect(c.locator('.lesson-resume')).toHaveCount(0);
  await expect(c).toContainText('Four-chord pop · step 3 of 8');
  await expect(c.locator('h2')).toHaveText("Swap the tune's sound");
  expect(await page.evaluate(() => window.App.ui.app.store.state.song.patterns[0].parts.tune.slice(0, 3).map((n) => n.note))).toEqual(left);
  // Leave, then open again: Start again gives step 1 and a fresh copy.
  await c.locator('.lesson-leave').click();
  await expect(c).toBeHidden();
  await page.evaluate(() => window.App.ui.app.store.set({ start: true }));
  await openLesson(page);
  await expect(c.locator('.lesson-resume')).toHaveText('Carry on from step 3');
  await c.locator('.lesson-restart').click();
  await expect(c).toContainText('Four-chord pop · step 1 of 8');
  const fresh = await page.evaluate(() => window.App.ui.lessonsModel.buildSong('fourChordPop').patterns[0].parts.tune.slice(0, 3).map((n) => n.note));
  expect(await page.evaluate(() => window.App.ui.app.store.state.song.patterns[0].parts.tune.slice(0, 3).map((n) => n.note))).toEqual(fresh);
  expect(fresh).not.toEqual(left);
});

test('the song open before the lesson stays in Recent, unchanged', PLATFORM, async ({ page }, testInfo) => {
  test.skip(isPhone(testInfo), 'started from a style card of the Start screen, which waits for its phone board');
  const c0 = page.locator('.style-card').filter({ hasText: 'Reggae and ska' }); // was Rock band, taken out (the ten-styles ruling, 11 December 2026)
  await c0.scrollIntoViewIfNeeded();
  // A card chooses the style and Start with opens it (the ten-starter Start screen, D0k, 11 December 2026); was a double click.
  await c0.click();
  await page.locator('.start-with-button').click();
  await expect(page.locator('section.start-stage')).toBeHidden();
  // A change of the person's own, kept by autosave.
  await page.evaluate(() => { const st = window.App.ui.app.store; st.edit((s) => { s.title = 'My rock song'; return true; }); });
  const before = await page.evaluate(() => JSON.stringify(window.App.ui.app.store.state.song.patterns));
  await page.evaluate(() => window.App.ui.app.store.set({ start: true }));
  // The Start page's one lesson button opens the list; Four-chord pop is its first row (D0k, 8 December 2026).
  await chooseFourChordPop(page);
  // The song has a step to lose, so a new project asks first (UIX-029).
  await page.getByRole('dialog', { name: 'Start a new project? The changes made to this one can no longer be undone.' }).getByRole('button', { name: 'Start new' }).click();
  await expect(card(page)).toContainText('Four-chord pop · step 1 of 8');
  const recent = () => page.evaluate(() => window.App.ui.app.files.recent().then((l) => l.map((r) => r.title)));
  await expect.poll(recent).toContain('My rock song');
  const id = await page.evaluate(() => window.App.ui.app.files.recent().then((l) => l.filter((r) => r.title === 'My rock song')[0].songId));
  await card(page).locator('.lesson-leave').click();
  await page.evaluate((songId) => window.App.ui.app.files.openRecent(songId), id);
  await expect.poll(() => page.evaluate(() => window.App.ui.app.store.state.song.title)).toBe('My rock song');
  expect(await page.evaluate(() => JSON.stringify(window.App.ui.app.store.state.song.patterns))).toBe(before);
});

test('Skip moves past a step; on the last it shows the done card, whose Next lesson opens the next lesson', async ({ page }) => {
  await openLesson(page);
  const c = card(page);
  for (let n = 1; n <= 8; n++) { await expect(c).toContainText('step ' + n + ' of 8'); await c.locator('.lesson-skip').click(); }
  await expect(c).toContainText('Four-chord pop · finished');
  await c.locator('.lesson-next').click();
  await expect(c).toContainText('Game loop · step 1 of 8');
});

test('a step the song can no longer do says so and offers Skip and Start again', async ({ page }) => {
  await openLesson(page);
  const c = card(page);
  await c.locator('.lesson-skip').click();
  await expect(c).toContainText('step 2 of 8');
  // Every tune note of the block taken out: three cannot be changed.
  await page.evaluate(() => { const st = window.App.ui.app.store; st.edit((s) => { s.patterns[st.patternIndex()].parts.tune = []; return true; }, { patterns: [st.patternIndex()] }); });
  await expect(c.locator('.lesson-cannot')).toContainText('This step needs');
  await expect(c.locator('.lesson-cannot')).toContainText('Skip this step, or start the lesson again.');
  await cardInView(page, 'the cannot line', ['.lesson-skip', '.lesson-restart']);
  await picture(page, 'cannot');
  // Undo brings the notes back and the line goes.
  await page.evaluate(() => window.App.ui.app.store.undo());
  await expect(c.locator('.lesson-cannot')).toHaveCount(0);
  await page.evaluate(() => { const st = window.App.ui.app.store; st.edit((s) => { s.patterns[st.patternIndex()].parts.tune = []; return true; }, { patterns: [st.patternIndex()] }); });
  await c.locator('.lesson-restart').click();
  // The lesson's song takes the place of the open one and the edit is a step to lose, so a new project asks first (UIX-029).
  await page.getByRole('dialog', { name: 'Start a new project? The changes made to this one can no longer be undone.' }).getByRole('button', { name: 'Start new' }).click();
  await expect(c).toContainText('step 1 of 8');
  expect(await page.evaluate(() => window.App.ui.app.store.state.song.patterns[0].parts.tune.length)).toBeGreaterThan(0);
});

test('the card stays in Pro, and Leave closes it', async ({ page }) => {
  await openLesson(page);
  const c = card(page);
  await expect(c).toContainText('step 1 of 8');
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'pro' }));
  await expect(c).toBeVisible();
  await expect(c).toContainText('Four-chord pop · step 1 of 8');
  await c.locator('.lesson-leave').click();
  await expect(c).toBeHidden();
  expect(await state(page, 'lesson')).toBe(null);
});

test('on a phone held sideways the card stands below the top bar and the chips row, Play and Stop uncovered', async ({ page }, testInfo) => {
  test.skip(!isPhone(testInfo), 'the phone card held sideways');
  // The Start page's one lesson button opens the list; Four-chord pop is its first row (D0k, 8 December 2026).
  await chooseFourChordPop(page);
  const c = card(page);
  await expect(c).toContainText('step 1 of 8');
  const covered = (sel) => page.evaluate((s) => {
    const b = Array.from(document.querySelectorAll(s)).find((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden');
    if (!b) return 'not shown';
    const r = b.getBoundingClientRect();
    const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return at && b.contains(at) ? 'clear' : 'covered';
  }, sel);
  const play = '.transport [data-help="transport.play"]';
  expect(await covered(play)).toBe('clear');
  const box = await c.boundingBox();
  const vh = await page.evaluate(() => window.innerHeight);
  for (const sel of ['.topbar', '.write-bar']) {
    const bar = page.locator(sel).first();
    if (!(await bar.isVisible())) continue;
    const b = await bar.boundingBox();
    if (b.y > vh / 2) continue;
    expect(box.y, 'the card starts below ' + sel).toBeGreaterThanOrEqual(b.y + b.height - 0.5);
  }
  expect(box.y + box.height).toBeLessThanOrEqual(vh + 0.5);
  await picture(page, 'card-phone-step1');
  // Play, then Stop, pressed where they are: the step moves on.
  await page.locator(play).first().click();
  await expect.poll(() => page.evaluate(() => window.App.ui.app.store.state.playing)).toBe(true);
  const stop = '.transport [data-help="transport.stop"]';
  const stopShown = await covered(stop);
  expect(stopShown === 'clear' || stopShown === 'not shown').toBe(true);
  if (stopShown === 'clear') await page.locator(stop).first().click(); else await page.locator(play).first().click();
  await expect(c).toContainText('step 2 of 8');
});
