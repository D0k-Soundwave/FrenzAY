// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: BGN-015, BGN-021, BGN-022.
// The lessons list (docs/design/lessons.md sections 7 and 9; help text BP,
// BQ, BS; menus.md, the first page from the menu). Help > Lessons in Simple
// and Pro and the Start page's Lessons button open the same list: Start
// here first, the 19 in the starters' order, then the two Pro lessons (first
// in Pro); finished lessons ticked, a lesson part way showing its step, both
// kept across a reload. Every Simple lesson opened from the list at desktop
// size, skipped to step 7, its skill done, step 8 shown; the skill's words
// name chords in the song's key. A Pro lesson opens its song in its layout
// with a card naming it. File > Start page shows the first page. The desktop
// card keeps the lesson's name and step on one line. Review pictures go to
// capture-out/review/design/lessons/.
'use strict';
const path = require('node:path');
const { test, expect } = require('../helpers/clean-page.js');
const { PLATFORM } = require('../helpers/e2e-sets.js');
const { reviewDir } = require('../helpers/review-dir.js');

const isPhone = (testInfo) => /phone/.test(testInfo.project.name);
const isTablet = (testInfo) => /tablet/.test(testInfo.project.name);
const isDesktop = (testInfo) => !isPhone(testInfo) && !isTablet(testInfo);

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const card = (page) => page.locator('.lesson-card:not(.tip-card)');
const list = (page) => page.getByRole('dialog', { name: 'Lessons', exact: true });
const row = (page, id) => list(page).locator('.lessons-row[data-lesson="' + id + '"]');
async function picture(page, name) {
  await page.screenshot({ path: path.join(reviewDir(), 'lessons', name + '-' + test.info().project.name + '.png') });
}

// Help > Lessons in Simple: the top bar's Help menu.
async function listFromSimpleHelp(page) {
  await page.locator('.simple-help').click();
  await page.locator('.menu-item.help-lessons').click();
  await expect(list(page)).toBeVisible();
}
// Help > Lessons in Pro: the menu bar.
async function listFromProHelp(page) {
  const nav = page.getByRole('navigation', { name: 'Main menu' });
  await nav.getByRole('button', { name: 'Help', exact: true }).click();
  await page.getByRole('menu', { name: 'Help', exact: true }).getByRole('menuitem', { name: 'Lessons', exact: true }).click();
  await expect(list(page)).toBeVisible();
}
// The rows' lessons in order (read in the page: a locator's evaluateAll inside the dialog crashes Firefox's page).
const ids = (page) => page.evaluate(() => Array.from(document.querySelectorAll('[role=dialog] .lessons-list .lessons-row')).map((r) => r.getAttribute('data-lesson')));

// The skill of each kind done on the song, in the block the skill step began
// on, as the controls the step names would do it.
const doSkill = (lessonId) => {
  const App = window.App, st = App.ui.app.store, M = App.ui.lessonsModel;
  const spec = M.skillCheck(lessonId);
  const pi = st.patternIndex();
  const home = App.core.homeOf(st.state.song.key);
  const steps = (s) => (s.timeSignature ? s.timeSignature.beats : 4) * (s.rowsPerBeat || 4);
  const chords = (s, bar) => s.patterns[pi].chords.filter((c) => c.bar === bar);
  const DEG = { I: 0, II: 2, III: 4, IV: 5, V: 7, VI: 9, VII: 11 };
  const inBlock = (fn) => st.edit((s) => { fn(s, s.patterns[pi]); return true; }, { patterns: [pi] });
  const whole = (fn) => st.edit((s) => { fn(s); return true; });
  switch (spec.kind) {
    case 'chordOrder': return inBlock((s) => spec.degrees.forEach((d, bar) => chords(s, bar).forEach((c) => { c.root = (home + DEG[d.toUpperCase()]) % 12; c.quality = d === d.toUpperCase() ? 'major' : 'minor'; })));
    case 'loop': return whole((s) => { s.loopRow = (App.core.loopOf(s).start.row || 0) + 4; });
    case 'move': return inBlock((s, p) => p.parts[spec.part].slice(0, spec.need).forEach((n) => { n.moves = Object.assign({}, n.moves, { [spec.move || 'vibrato']: true }); }));
    case 'order': return whole((s) => {
      const at = (name) => s.patterns.findIndex((p) => p.name === name);
      s.positions = [at(spec.verse), at(spec.chorus), at(spec.verse), at(spec.chorus)].concat(s.positions.slice(4));
    });
    case 'fillPattern': return whole((s) => { s.fill = Object.assign({}, s.fill, { [spec.part]: spec.pattern }); });
    case 'endsOnHome': return inBlock((s, p) => {
      const t = p.parts[spec.part || 'tune'];
      const last = t.reduce((a, x) => (x.row > a.row || (x.row === a.row && x.note > a.note) ? x : a));
      last.note -= (((last.note - home) % 12) + 12) % 12;
    });
    case 'octave': return inBlock((s, p) => p.parts[spec.part].forEach((n) => { n.note += spec.by || 12; }));
    case 'hits': return inBlock((s, p) => {
      const size = steps(s);
      const from = spec.bar === 'last' ? Math.ceil(p.rows / size) * size - size : 0;
      const taken = {};
      (p.parts.drums || []).forEach((h) => { taken[h.row + ':' + h.drum] = h; });
      const drum = spec.drum || 'hat';
      let added = 0;
      for (let r = from; r < from + size && added < spec.need; r++) {
        const had = taken[r + ':' + drum];
        if (spec.roll) { if (had) { had.roll = 2; added += 1; continue; } p.parts.drums.push({ row: r, drum, roll: 2 }); added += 1; continue; }
        if (!had) { p.parts.drums = (p.parts.drums || []).concat([{ row: r, drum }]); added += 1; }
      }
    });
    case 'beat': return inBlock((s, p) => {
      const beats = App.presets.beats;
      const group = beats.groups.find((g) => g.id === spec.group);
      const now = App.ui.drumModel.beatOf(s, pi, beats);
      const b = group.beats.find((x) => x.id !== now && x.id !== (spec.starter || {})[pi] && (!x.steps || x.steps === steps(s)));
      p.parts.drums = App.ui.drumModel.beatHits(b, p.rows);
    });
    case 'sound': return whole((s) => { App.ui.soundsModel.useSound(s, spec.part, App.presets.library.sounds[spec.ids[0]]); });
    case 'ownNotes': return inBlock((s, p) => {
      const bass = p.parts[spec.part];
      bass.slice(0, spec.need).forEach((n) => { n.note += 2; delete n.fill; });
    });
    case 'sameChord': return inBlock((s) => { const f = chords(s, 0)[0]; for (let b = 0; b < spec.bars; b++) chords(s, b).forEach((c) => { c.root = f.root; c.quality = f.quality; }); });
    case 'chordIs': return inBlock((s) => {
      if (spec.degree) chords(s, spec.bar).forEach((c) => { c.root = (home + DEG[spec.degree.toUpperCase()]) % 12; c.quality = 'major'; });
      else chords(s, 0).forEach((c) => { c.quality = spec.kinds[0]; });
    });
    default: throw new Error('no edit for ' + spec.kind);
  }
};

// Ten since the ten-styles ruling (11 December 2026; were also rockBand,
// littleOrchestra, folkTune, lullaby, trance, baroque, spooky, fanfare, funk).
const SIMPLE = ['fourChordPop', 'gameLoop', 'demoTune', 'sciFi', 'drumAndBass', 'italoDisco', 'blues', 'reggaeSka', 'metal', 'lofiBeats'];

for (const id of SIMPLE) {
  test('the ' + id + ' lesson opened from Help > Lessons, skipped to step 7, its skill done, step 8 shown', async ({ page }, testInfo) => {
    test.skip(!isDesktop(testInfo), 'every lesson at desktop size (lessons.md section 9)');
    test.setTimeout(60000);
    if (id === 'italoDisco') await page.evaluate(() => window.App.load('sounds'));
    await listFromSimpleHelp(page);
    await row(page, id).click();
    await expect(list(page)).toBeHidden();
    const c = card(page);
    await expect(c).toContainText('step 1 of 8');
    // The lesson's own song, named "{lesson} lesson".
    const name = await page.evaluate((x) => window.App.ui.t(window.App.ui.lessonsModel.nameId(x)), id);
    await expect.poll(() => page.evaluate(() => window.App.ui.app.store.state.song.title)).toBe(name + ' lesson');
    for (let n = 1; n <= 6; n++) { await expect(c).toContainText('step ' + n + ' of 8'); await c.locator('.lesson-skip').click(); }
    await expect(c).toContainText(name + ' · step 7 of 8');
    // The skill's words, with their chords and notes in the song's key.
    const words = await page.evaluate((x) => window.App.ui.lessonCard.stepText(x, 7, 'body', window.App.ui.app.store.state.song), id);
    await expect(c.locator('.lesson-body')).toHaveText(words);
    if (id === 'blues') await expect(c.locator('.lesson-body')).toContainText('(E in A)');
    if (id === 'fourChordPop') await expect(c.locator('.lesson-body')).toContainText('Am, F, C, G');
    await page.evaluate(doSkill, id);
    await expect(c).toContainText(name + ' · step 8 of 8');
    await expect(c.locator('h2')).toHaveText('Play it on a Spectrum');
  });
}

test('the list from the Start page and from Help in Simple and Pro, in its order, with no Pro lessons (v2)', async ({ page }, testInfo) => {
  test.skip(!isDesktop(testInfo), 'the menu bar and the Start page at desktop size; the phone and tablet reach Help through More');
  // The Start page's Lessons button.
  await expect(page.locator('section.start-stage')).toBeVisible();
  await page.locator('.start-lessons').click();
  await expect(list(page)).toBeVisible();
  const simple = await ids(page);
  // The two Pro lessons are v2 (D0k, 11 December 2026): the list is the ten Simple lessons only.
  expect(simple).toEqual(SIMPLE);
  await expect(row(page, 'fourChordPop')).toContainText('Start here');
  await expect(list(page)).not.toContainText('For the tracker and the timeline');
  await expect(row(page, 'classic')).toHaveCount(0);
  await expect(row(page, 'timeline')).toHaveCount(0);
  await picture(page, 'list-simple');
  await page.keyboard.press('Escape');
  await expect(list(page)).toBeHidden();
  // Help > Lessons in Simple: the same list.
  await listFromSimpleHelp(page);
  expect(await ids(page)).toEqual(simple);
  await page.keyboard.press('Escape');
  // Help > Lessons in Pro: the same ten lessons, no Pro lessons (v2).
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'pro' }));
  await listFromProHelp(page);
  expect(await ids(page)).toEqual(SIMPLE);
  await picture(page, 'list-pro');
  await page.keyboard.press('Escape');
  // File > Start page: Simple's Start, the song as it is.
  const before = await page.evaluate(() => JSON.stringify(window.App.ui.app.store.state.song));
  const nav = page.getByRole('navigation', { name: 'Main menu' });
  await nav.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('menu', { name: 'File', exact: true }).getByRole('menuitem', { name: 'Start page', exact: true }).click();
  await expect(page.locator('.front-page')).toBeVisible();
  await page.locator('.front-card-choices').click();
  await expect(page.locator('section.start-stage')).toBeVisible();
  expect(await page.evaluate(() => window.App.ui.app.store.state.view)).toBe('simple');
  expect(await page.evaluate(() => JSON.stringify(window.App.ui.app.store.state.song))).toBe(before);
});

test('ticks and part-way steps are kept across a reload; a lesson\'s own song is not offered by Restore your work', PLATFORM, async ({ page }, testInfo) => {
  test.skip(isPhone(testInfo), 'the Help menu of the phone is in More: the phone list is reached there');
  test.setTimeout(90000);
  const c = card(page);
  // Game loop finished (every step skipped).
  await listFromSimpleHelp(page);
  await row(page, 'gameLoop').click();
  for (let n = 1; n <= 8; n++) { await expect(c).toContainText('step ' + n + ' of 8'); await c.locator('.lesson-skip').click(); }
  await expect(c).toContainText('Game loop · finished');
  await c.locator('.lesson-close').click();
  // Blues left at step 3, with a change of the person's own.
  await listFromSimpleHelp(page);
  await row(page, 'blues').click();
  await expect(c).toContainText('Blues · step 1 of 8');
  await c.locator('.lesson-skip').click();
  await c.locator('.lesson-skip').click();
  await expect(c).toContainText('step 3 of 8');
  await page.evaluate(() => { const st = window.App.ui.app.store; st.edit((s) => { s.patterns[st.patternIndex()].parts.tune[0].note += 2; return true; }, { patterns: [st.patternIndex()] }); });
  await expect.poll(() => page.evaluate(() => window.App.platform.ready().then((a) => a.getSetting('lessons')).then((r) => r && r.lessons.blues && r.lessons.blues.step))).toBe(3);
  await page.waitForTimeout(1500);
  await page.reload();
  await page.evaluate(() => window.App.ui.app.ready);
  // Restore your work, if it comes, never offers the lesson's song: Carry on is the way back to it.
  const restore = page.getByRole('dialog', { name: 'Restore your work' });
  if (await restore.isVisible()) {
    await expect(restore).not.toContainText('Blues lesson');
    await restore.getByRole('button', { name: /^Don.t restore$/ }).click();
  }
  await listFromSimpleHelp(page);
  await expect(row(page, 'gameLoop')).toHaveClass(/done/);
  await expect(row(page, 'gameLoop')).toContainText('Finished');
  await expect(row(page, 'blues')).toContainText('Step 3 of 8');
  await expect(row(page, 'blues')).not.toContainText('Finished');
  await expect(row(page, 'lofiBeats')).not.toContainText('Step'); // was funk (taken out, 11 December 2026)
  await picture(page, 'list-ticks');
  // The part-way lesson offers Carry on from its step.
  await row(page, 'blues').click();
  await expect(c.locator('.lesson-resume')).toHaveText('Carry on from step 3');
  await c.locator('.lesson-resume').click();
  await expect(c).toContainText('Blues · step 3 of 8');
});

test('the desktop card keeps the lesson\'s name and step on one line', async ({ page }, testInfo) => {
  test.skip(!isDesktop(testInfo), 'the desktop card header');
  await listFromSimpleHelp(page);
  // Was Little orchestra, taken out (11 December 2026): Reggae and ska is the longest name left.
  await row(page, 'reggaeSka').click();
  const step = card(page).locator('.lesson-step');
  await expect(step).toHaveText('Reggae and ska · step 1 of 8');
  const lines = await step.evaluate((e) => { const r = e.getBoundingClientRect(); const lh = parseFloat(getComputedStyle(e).lineHeight) || parseFloat(getComputedStyle(e).fontSize) * 1.3; return Math.round(r.height / lh); });
  expect(lines).toBe(1);
  expect(await step.evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
  await page.evaluate(() => { const st = window.App.ui.app.store; st.set({ start: false }); });
  await picture(page, 'card-desktop-step1');
});
