// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: BGN-011, SND-008, SND-015, VCH-010, NFR-007. Simple view slice 9,
// clash fixes (docs/design/clash-fixes.md, board desktop-19's status bar,
// help text AD and AM): the status line after a change that causes fixes,
// the list with Hear it, Show me and Undo, Undo moving on to the next
// gentlest fix and then to Needs your choice, a lighter version shown as
// one row for the part with Use another sound, Check my song, and Pro view
// showing the same cases as warnings without fixing them.
'use strict';
// The songs built here were written with the earlier part defaults and Rock kit: a part with no
// sound named keeps them (core.keepEarlierSounds), as a song saved before the re-voice does.
const { test, expect } = require('../helpers/clean-page.js');
const identity = require('../helpers/identity.js');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  // The fixes load once the first screen is up.
  expect(await page.evaluate(() => window.App.ui.fixesReady)).toBe(true);
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const line = (page) => page.locator('footer.status .fixes-line');
const list = (page) => page.getByRole('dialog', { name: 'What ' + identity.name + ' changed' });
const rows = (page) => list(page).locator('.fix-row');

// A song whose Bass holds the hiss on the snare's step: the snare is
// written first, then the hat on the next step, which cannot have the one
// hiss, is added as an edit (the change that causes the fix).
async function clashAfterEdit(page) {
  await page.evaluate(() => {
    const App = window.App;
    const store = App.ui.app.store;
    const song = App.core.createSong({ rows: 16 });
    song.speed = 6;
    song.planner = { ways: { hissOnBass: true } };
    song.patterns[0].parts = { bass: [{ row: 0, length: 16, note: 33 }], drums: [{ row: 4, drum: 'snare' }] };
    store.setSong(window.App.core.keepEarlierSounds(song));
    store.set({ view: 'simple', stage: 'write', start: false });
  });
  await expect(line(page)).toBeHidden();
  await page.evaluate(() => {
    window.App.ui.app.store.edit((s) => { s.patterns[0].parts.drums.push({ row: 5, drum: 'hat' }); return true; }, { patterns: [0] });
  });
}

// A song whose Tune and Bass both use the one buzz: the Tune plays the
// lighter version of its sound wherever the Bass has the buzz.
async function liteAfterEdit(page) {
  await page.evaluate(() => {
    const App = window.App;
    const store = App.ui.app.store;
    const song = App.core.createSong({ rows: 16 });
    song.speed = 6;
    song.partSounds = {
      tune: { id: 'buzz-lead', name: 'Buzz lead', sound: { volume: 'F', buzz: { shape: 8 }, lite: { volume: 'CCCC|C', fade: 2 } } },
      bass: { id: 'buzz-bass', name: 'Buzz bass', sound: { volume: 'F', buzz: { shape: 8 }, lite: { volume: 'FEDDCC|C', fade: 2 } } }
    };
    song.patterns[0].parts = { tune: [{ row: 0, length: 8, note: 69 }, { row: 8, length: 8, note: 72 }] };
    store.setSong(window.App.core.keepEarlierSounds(song));
    store.set({ view: 'simple', stage: 'write', start: false });
  });
  await page.evaluate(() => {
    window.App.ui.app.store.edit((s) => { s.patterns[0].parts.bass = [{ row: 0, length: 16, note: 33 }]; return true; }, { patterns: [0] });
  });
}

test('a change that causes a fix shows the status line; the list names what, where, with Hear it, Show me and Undo', async ({ page }) => {
  await clashAfterEdit(page);
  await expect(line(page)).toBeVisible();
  await expect(line(page)).toHaveText(identity.name + " adjusted 1 note so it doesn't clash");
  await expect(line(page)).toHaveAttribute('data-help', 'simple.adjusted');
  // Simple plays the fixes.
  expect(await page.evaluate(() => window.App.core.planFixes !== null)).toBe(true);
  await line(page).click();
  await expect(list(page)).toBeVisible();
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first().locator('.fix-text')).toHaveText('Drums: a hit moved one step later');
  await expect(rows(page).first().locator('.fix-where')).toHaveText('Block 1, bar 1');
  for (const name of ['Hear it', 'Show me', 'Undo']) await expect(rows(page).first().getByRole('button', { name, exact: true })).toBeVisible();
  // Hear it plays the bar with the fix, then as written: two bars of frames.
  const heard = await page.evaluate(() => {
    const t = window.App.ui.app.transport;
    const was = t.soundFrames;
    let frames = null;
    t.soundFrames = (f) => { frames = f.length; return Promise.resolve(true); };
    document.querySelector('.fix-row .fix-buttons button').click();
    t.soundFrames = was;
    return frames;
  });
  expect(heard).toBe(2 * 16 * 6);
  // Esc closes the list; nothing in it blocks editing.
  await list(page).press('Escape');
  await expect(list(page)).toBeHidden();
});

test('Undo puts the note back and tries the next gentlest fix; with none left it needs the user\'s choice', async ({ page }) => {
  await clashAfterEdit(page);
  await line(page).click();
  await rows(page).first().getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(rows(page).first().locator('.fix-text')).toHaveText('Drums: a hi-hat left silent, because the hiss was busy');
  // The song keeps the hit as written.
  expect(await page.evaluate(() => window.App.ui.app.store.state.song.patterns[0].parts.drums[1].row)).toBe(5);
  await rows(page).first().getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(list(page).getByRole('heading', { name: 'Needs your choice' })).toBeVisible();
  await expect(rows(page).first()).toHaveClass(/choice/);
  await expect(rows(page).first().locator('.fix-text')).toHaveText("Drums: There's no other way to fit this note. Choose one of these:");
  await expect(line(page)).toHaveText('1 note needs your choice so it can be heard');
  // A suggestion is an ordinary edit: the hit is later, nothing is left to fix.
  await rows(page).first().getByRole('button', { name: 'Start 1 step later' }).click();
  expect(await page.evaluate(() => window.App.ui.app.store.state.song.patterns[0].parts.drums[1].row)).toBe(6);
  await expect(list(page).getByText('Nothing to fix')).toBeVisible();
  await expect(line(page)).toBeHidden();
});

test('Show me goes to the place on the piano roll', async ({ page }) => {
  await clashAfterEdit(page);
  await page.evaluate(() => window.App.ui.app.store.set({ row: 0, stage: 'sounds' }));
  await line(page).click();
  await rows(page).first().getByRole('button', { name: 'Show me', exact: true }).click();
  await expect(list(page)).toBeHidden();
  expect(await page.evaluate(() => [window.App.ui.app.store.state.stage, window.App.ui.app.store.state.row])).toEqual(['write', 5]);
});

test('a lighter version is one row for the part, not counted in the status line, and Use another sound opens Sounds for that part', async ({ page }) => {
  await liteAfterEdit(page);
  await expect(line(page)).toBeHidden();
  await page.evaluate(() => window.App.ui.fixes.open(true));
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first().locator('.fix-text')).toHaveText('Tune plays a lighter version of Buzz lead all through: the chip has one buzz.');
  await expect(rows(page).first().getByRole('button', { name: 'Undo', exact: true })).toHaveCount(0);
  await rows(page).first().getByRole('button', { name: 'Use another sound' }).click();
  await expect(list(page)).toBeHidden();
  expect(await page.evaluate(() => [window.App.ui.app.store.state.stage, window.App.ui.app.store.state.part])).toEqual(['sounds', 'tune']);
});

test('the list with nothing in it says "Nothing to fix"; Check my song opens it and says the song sounds good', async ({ page }) => {
  await page.evaluate(() => {
    const store = window.App.ui.app.store;
    const song = window.App.core.createSong({ rows: 16 });
    song.patterns[0].parts = { tune: [{ row: 0, length: 4, note: 72 }] };
    store.setSong(window.App.core.keepEarlierSounds(song));
    store.set({ view: 'simple', stage: 'write', start: false });
  });
  await page.evaluate(() => window.App.ui.fixes.open(false));
  await expect(list(page)).toBeVisible();
  await expect(list(page).getByText('Nothing to fix')).toBeVisible();
  await list(page).getByRole('button', { name: 'Close' }).click();
  await expect(list(page)).toBeHidden();
  await page.getByRole('button', { name: 'Check my song' }).click();
  await expect(list(page)).toBeVisible();
  await expect(list(page).locator('.check-result')).toHaveText('Sounds good');
  await expect(list(page).getByText('Nothing to fix')).toBeVisible();
  await list(page).getByRole('button', { name: 'Close' }).click();
  await expect(list(page)).toBeHidden();
});

// Check my song (M6.3, OPT-004): the safe fix made by itself, with Hear it
// and Undo; what is left listed with its one-click fix.
test('Check my song makes the safe fix, lists the rest, and each can be undone or fixed with one click', async ({ page }) => {
  await page.evaluate(() => {
    const store = window.App.ui.app.store;
    const song = window.App.core.createSong({ rows: 32 });
    song.patterns[0].parts = {
      tune: [{ row: 0, length: 16, note: 72 }, { row: 16, length: 16, note: 108 }],
      bass: [{ row: 0, length: 32, note: 36, loudness: 5 }]
    };
    store.setSong(window.App.core.keepEarlierSounds(song));
    store.set({ view: 'simple', stage: 'write', start: false });
  });
  const bass = () => page.evaluate(() => window.App.ui.app.store.state.song.patterns[0].parts.bass[0].loudness);
  await page.getByRole('button', { name: 'Check my song' }).click();
  await expect(list(page)).toBeVisible();
  // The high Tune note is out of tune and, too high for a guitar's neck, out of reach of its tab.
  await expect(list(page).locator('.check-result')).toHaveText('2 to look at');
  const done = list(page).locator('.check-row.done');
  await expect(done).toHaveCount(1);
  await expect(done.locator('.fix-text')).toContainText('Turned the Bass up');
  await expect(done.getByRole('button', { name: 'Hear it' })).toBeVisible();
  expect(await bass()).toBeGreaterThan(5);
  const tune = list(page).locator('.check-row[data-kind="check-out-of-tune"]');
  await expect(tune).toHaveCount(1);
  await tune.getByRole('button', { name: 'Octave down' }).click();
  expect(await page.evaluate(() => window.App.ui.app.store.state.song.patterns[0].parts.tune[1].note)).toBe(96);
  await expect(list(page).locator('.check-row[data-kind="check-out-of-tune"]')).toHaveCount(0);
  // An octave down is in tune but still beyond the neck: the tab note is left to look at, with no fix to make.
  await expect(list(page).locator('.check-result')).toHaveText('1 to look at');
  const reach = list(page).locator('.check-row[data-kind="check-tab-reach"]');
  await expect(reach).toHaveCount(1);
  await expect(reach.locator('.fix-text')).toContainText('tab');
  await expect(reach.getByRole('button', { name: 'Show me' })).toBeVisible();
  // The song has changed since the check, so its change can no longer be undone from here; the editor's Undo can.
  await expect(done.getByRole('button', { name: 'Undo', exact: true })).toHaveCount(0);
  await list(page).getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Check my song' }).click();
  // A fresh check starts from the song as it is now: it carries nothing over from the one before (the first
  // check turned the Bass up until it was no longer quiet, so nothing is done again; nothing of the Tune's
  // change is listed as done; the tab note is still there to look at).
  await expect(list(page).locator('.check-result')).toHaveText('1 to look at');
  await expect(list(page).locator('.check-row.done')).toHaveCount(0);
  await expect(list(page).locator('.check-row[data-kind="check-quiet-part"]')).toHaveCount(0);
  await expect(list(page).locator('.check-row[data-kind="check-out-of-tune"]')).toHaveCount(0);
  await expect(list(page).locator('.check-row[data-kind="check-tab-reach"]')).toHaveCount(1);
  // A fresh check of a song with a soft Bass: Undo puts the Bass back as written.
  await page.evaluate(() => {
    const store = window.App.ui.app.store;
    const song = window.App.core.createSong({ rows: 32 });
    song.patterns[0].parts = { tune: [{ row: 0, length: 32, note: 72 }], bass: [{ row: 0, length: 32, note: 36, loudness: 5 }] };
    store.setSong(window.App.core.keepEarlierSounds(song));
  });
  await list(page).getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Check my song' }).click();
  await list(page).locator('.check-row.done').getByRole('button', { name: 'Undo', exact: true }).click();
  expect(await bass()).toBe(5);
  await expect(list(page).locator('.check-row[data-kind="check-quiet-part"]')).toHaveCount(1);
});

test('Pro view fixes nothing: the same case is a warning, and switching views changes nothing in the song', async ({ page }) => {
  await clashAfterEdit(page);
  const before = await page.evaluate(() => JSON.stringify(window.App.ui.app.store.state.song));
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'pro' }));
  expect(await page.evaluate(() => window.App.core.planFixes)).toBe(null);
  await expect(line(page)).toHaveText('1 clash to look at');
  await line(page).click();
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first().getByRole('button', { name: 'Undo', exact: true })).toHaveCount(0);
  await expect(rows(page).first().getByRole('button', { name: 'Make this change' })).toBeVisible();
  await list(page).press('Escape');
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'simple' }));
  expect(await page.evaluate(() => JSON.stringify(window.App.ui.app.store.state.song))).toBe(before);
  await expect(line(page)).toHaveText(identity.name + " adjusted 1 note so it doesn't clash");
});
