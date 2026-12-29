// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-042, UIX-040, UIX-037, UIX-012, EDT-007. The Keys selector (docs/design/layout.md section 10, board
// desktop-194): one labelled box after Play in Simple and Pro. Try out (keys only sound), Write (keys write notes at
// the cursor and move on by Step), Record (play along after a one-bar count-in: into the chosen part in Simple, into
// the channel at the cursor in Pro; BGN-010). App state, never in a song, a project file or an export: kept on this device, each visit
// opens on what was used last (Try out on the very first; Record chosen last opens on Write: a recording never starts
// by itself; ruling of 22 December 2026). A phone shows the current choice as one button; a tablet the whole box.
// What the old controls did that the new one still does: Pro's Edit mode button turned writing on and off, said so
// by its state and in the status bar; Simple's Record button started and stopped a recording, was named Stop
// recording while it ran, and was lit.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { startInPro } = require('../helpers/start-in-pro.js');
const { chooseKeys } = require('../helpers/keys-choice.js');

const grid = (page) => page.getByRole('grid', { name: /pattern/i });
const cell = (page, row, channel) => page.locator(`#cell-${row}-${channel}`);
const state = (page, key) => page.evaluate((k) => window.App.ui.app.store.state[k], key);
const names = (page) => page.locator('.keys-box .keys-group .keys-choice:visible').evaluateAll((els) => els.map((e) => e.textContent.trim()));

async function open(page, view) {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate((v) => window.App.ui.app.store.set({ start: false, view: v, stage: 'write', displayMode: v === 'simple' ? 'roll' : 'tracker' }), view);
  await expect(page.locator('.keys-box')).toBeVisible();
}

test.describe('Pro', () => {
  startInPro(test);

  test('the box is labelled Keys, after Play, and offers Try out, Write and Record; the first visit starts on Try out', async ({ page }) => {
    await open(page, 'pro');
    await expect(page.locator('.keys-box .keys-label')).toHaveText('Keys');
    expect(await names(page)).toEqual(['Try out', 'Write', 'Record']);
    // The phone's one button is not shown beside the choices: each choice is in the box once.
    await expect(page.locator('.keys-box .keys-current')).toBeHidden();
    expect(await state(page, 'keys')).toBe('try');
    expect(await state(page, 'editMode')).toBe(false);
    await expect(page.getByRole('radio', { name: 'Try out' })).toHaveAttribute('aria-checked', 'true');
    // Right after Play in the bar.
    const order = await page.evaluate(() => [...document.querySelectorAll('.transport > *')].filter((e) => e.getBoundingClientRect().width).map((e) => (e.matches('.keys-box') ? 'keys' : e.getAttribute('data-help') || '')));
    expect(order.indexOf('keys')).toBe(order.indexOf('transport.play') + 1);
    // The old red Edit mode button and Simple's Record button are gone.
    await expect(page.locator('[data-help="transport.edit-mode"]')).toHaveCount(0);
    expect(await page.locator('.transport > .keys-record, .transport > [data-help="transport.record"]').count()).toBe(0);
  });

  test('Record plays along into the channel at the cursor: a count-in, then the notes played are written in time, one undo step', async ({ page }) => {
    await open(page, 'pro');
    await page.evaluate(() => { const st = window.App.ui.app.store; st.setSong(window.App.core.createSong({ rows: 64 })); st.set({ channel: 1, row: 0, position: 0, instrument: null }); });
    await chooseKeys(page, 'record');
    // An empty channel: no question, straight into the count-in, which the play bar shows in Pro too.
    await page.waitForFunction(() => window.App.ui.app.store.state.recording === 'count');
    await expect(page.locator('.transport .count-in')).toBeVisible();
    await expect(page.getByRole('radio', { name: 'Stop recording' })).toHaveAttribute('aria-checked', 'true');
    await page.waitForFunction(() => window.App.ui.app.store.state.recording === 'on' && window.App.ui.app.store.state.playRow !== null, null, { timeout: 15000 });
    await page.keyboard.down('q');
    await page.waitForTimeout(400);
    await page.keyboard.up('q');
    await page.waitForTimeout(300);
    await page.keyboard.down('e');
    await page.waitForTimeout(200);
    await page.keyboard.up('e');
    await page.locator('.transport > [data-help="transport.stop"]').click();
    await page.waitForFunction(() => window.App.ui.app.store.state.recording === null, null, { timeout: 15000 });
    const cells = await page.evaluate(() => { const st = window.App.ui.app.store; return window.App.ui.gridPattern(st).channels.map((ch) => ch.map((c, r) => (c ? r + ':' + c.note : null)).filter(Boolean)); });
    const played = cells[1].filter((x) => !/off$/.test(x)).map((x) => Number(x.split(':')[1]));
    // The notes the keys Q and E play at the octave in force (the one key-to-note map).
    const want = await page.evaluate(() => ['q', 'e'].map((k) => window.App.ui.tracker.keyToNote(k, window.App.ui.app.store.state.octave, false)));
    expect(played).toEqual(want);
    // Nothing goes into the other channels.
    expect(cells[0]).toEqual([]);
    expect(cells[2]).toEqual([]);
    await expect(page.locator('.notice, [role="status"]').filter({ hasText: 'Recorded 2 notes into Channel B.' }).first()).toBeAttached();
    // One undo step takes the whole recording back.
    await page.evaluate(() => window.App.ui.app.store.undo());
    const after = await page.evaluate(() => window.App.ui.gridPattern(window.App.ui.app.store).channels[1].filter(Boolean).length);
    expect(after).toBe(0);
    expect(await state(page, 'keys')).not.toBe('record');
  });

  test('Record on the virtual channel: the question names the channel, and a note where there is no room is refused with the room message', async ({ page }) => {
    await open(page, 'pro');
    await page.evaluate(() => {
      const App = window.App, st = App.ui.app.store;
      st.setSong(App.core.createSong({ rows: 64 }));
      st.edit((sg) => {
        const p = sg.patterns[sg.positions[0]];
        // A, B and C sound on every row: the virtual channel has no room anywhere.
        ['1A', '1B', '1C'].forEach((c, i) => { for (let r = 0; r < p.rows; r++) p.channels[c][r] = { note: 40 + 12 * i, sample: 0, volume: 15 }; });
        App.core.ensureVirtualList(p)[60] = { note: 57, sample: 0, volume: 15 };
        return true;
      }, null);
    });
    const d = await page.evaluate(() => window.App.ui.gridPattern(window.App.ui.app.store).columns.findIndex((c) => c && c.virtual));
    expect(d).toBeGreaterThan(-1);
    await page.evaluate((c) => window.App.ui.app.store.set({ channel: c, row: 0, position: 0, instrument: null }), d);
    const before = await page.evaluate((c) => window.App.ui.gridPattern(window.App.ui.app.store).channels[c].filter(Boolean).length, d);
    await chooseKeys(page, 'record');
    // The channel has a note: Pro's question says channel, not part (record.ask.pro).
    const ask = page.getByRole('dialog', { name: 'This channel already has notes here.' });
    await expect(ask).toBeVisible();
    await ask.locator('.record-add').click();
    await page.waitForFunction(() => window.App.ui.app.store.state.recording === 'on' && window.App.ui.app.store.state.playRow !== null, null, { timeout: 15000 });
    await page.keyboard.down('q');
    await page.waitForTimeout(300);
    await page.keyboard.up('q');
    await page.locator('.transport > [data-help="transport.stop"]').click();
    await page.waitForFunction(() => window.App.ui.app.store.state.recording === null, null, { timeout: 15000 });
    // Nothing is written on D, and the notice is the tracker's room message.
    const after = await page.evaluate((c) => window.App.ui.gridPattern(window.App.ui.app.store).channels[c].filter(Boolean).length, d);
    expect(after).toBe(before);
    expect(await state(page, 'notice')).toMatch(/^No room on row [0-9A-F]{2}: A, B, C all sound there\.$/);
  });

  // Some notes with room and some without: one notice says both (help text BY, record.some-left-out).
  test('Record on the virtual channel: notes with room are written, and one notice names those left out and why', async ({ page }) => {
    await open(page, 'pro');
    await page.evaluate(() => {
      const App = window.App, st = App.ui.app.store;
      st.setSong(App.core.createSong({ rows: 64 }));
      st.edit((sg) => {
        const p = sg.patterns[sg.positions[0]];
        // A, B and C sound on the first 32 rows only, each ended at row 32: the virtual channel has room from there on.
        ['1A', '1B', '1C'].forEach((c, i) => {
          for (let r = 0; r < 32; r++) p.channels[c][r] = { note: 40 + 12 * i, sample: 0, volume: 15 };
          p.channels[c][32] = { note: 'off' };
        });
        App.core.ensureVirtualList(p)[60] = { note: 57, sample: 0, volume: 15 };
        return true;
      }, null);
    });
    const d = await page.evaluate(() => window.App.ui.gridPattern(window.App.ui.app.store).columns.findIndex((c) => c && c.virtual));
    expect(d).toBeGreaterThan(-1);
    await page.evaluate((c) => window.App.ui.app.store.set({ channel: c, row: 0, position: 0, instrument: null }), d);
    await chooseKeys(page, 'record');
    await page.getByRole('dialog', { name: 'This channel already has notes here.' }).locator('.record-add').click();
    await page.waitForFunction(() => window.App.ui.app.store.state.recording === 'on' && window.App.ui.app.store.state.playRow !== null, null, { timeout: 15000 });
    await page.waitForFunction(() => window.App.ui.app.store.state.playRow >= 4, null, { timeout: 15000 });
    await page.keyboard.down('q');
    await page.waitForTimeout(150);
    await page.keyboard.up('q');
    await page.waitForFunction(() => window.App.ui.app.store.state.playRow >= 40, null, { timeout: 15000 });
    await page.keyboard.down('w');
    await page.waitForTimeout(150);
    await page.keyboard.up('w');
    await page.locator('.transport > [data-help="transport.stop"]').click();
    await page.waitForFunction(() => window.App.ui.app.store.state.recording === null, null, { timeout: 15000 });
    const rows = await page.evaluate((c) => window.App.ui.gridPattern(window.App.ui.app.store).channels[c].map((x, r) => (x && typeof x.note === 'number' ? r : -1)).filter((r) => r >= 0), d);
    // The note kept at row 60, and the one recorded with room; the one where A, B and C sound is left out.
    expect(rows.length).toBe(2);
    expect(rows[0]).toBeGreaterThanOrEqual(32);
    expect(rows[1]).toBe(60);
    expect(await state(page, 'notice')).toMatch(/^Recorded 1 notes into Channel [A-Z]\. 1 had no room and were left out: No room on row [0-9A-F]{2}: A, B, C all sound there\.$/);
  });

  test('the Keys box and each of its choices show one card: what each choice does and the keyboards it covers (board desktop-194)', async ({ page }) => {
    await open(page, 'pro');
    await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
    await page.locator('.keys-box .keys-write').hover();
    const card = page.locator('#help-card');
    await expect(card).toBeVisible({ timeout: 5000 });
    await expect(card.locator('.help-title')).toHaveText('Keys: what your keys do');
    await expect(card.locator('.help-row')).toHaveText([
      'Try out: keys only sound, nothing is written.',
      'Write: keys write notes at the cursor, then move it on by Step.',
      'Record: play along after a one-bar count-in; notes are written in time.'
    ]);
    await expect(card.locator('.help-note')).toHaveText('Works for the computer keys, the touch keyboard and a MIDI keyboard.');
    await expect(card).not.toContainText('not written yet');
  });

  test('Write is the old Edit mode: typing writes, Try out only sounds, and the status bar says which in words', async ({ page }) => {
    await open(page, 'pro');
    await expect(page.locator('.status-keys')).toContainText('Keys only sound');
    await grid(page).click();
    await cell(page, 0, 0).locator('.f-note').click();
    await page.keyboard.press('q');
    await expect(cell(page, 0, 0).locator('.f-note')).toHaveClass(/empty/);
    await chooseKeys(page, 'write');
    expect(await state(page, 'editMode')).toBe(true);
    await expect(page.getByRole('radio', { name: 'Write' })).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('.status-keys')).toContainText('Keys write notes');
    await cell(page, 0, 0).locator('.f-note').click();
    await page.keyboard.press('q');
    await expect(cell(page, 0, 0)).toHaveText(/^C-5/);
    await chooseKeys(page, 'try');
    expect(await state(page, 'editMode')).toBe(false);
    await expect(page.locator('.status-keys')).toContainText('Keys only sound');
  });

  test('the choice is app state: a project file holds nothing of it, and a new visit opens on what was used last', async ({ page }) => {
    await open(page, 'pro');
    await chooseKeys(page, 'write');
    const text = await page.evaluate(() => window.App.core.writeProject(window.App.ui.app.store.state.song).text);
    expect(text).not.toMatch(/"keys"|editMode|keysChoice/);
    await page.reload();
    await page.evaluate(() => window.App.ui.app.ready);
    await page.waitForFunction(() => window.App.ui.app.store.state.keys === 'write');
    expect(await state(page, 'editMode')).toBe(true);
    await chooseKeys(page, 'try');
    await page.reload();
    await page.evaluate(() => window.App.ui.app.ready);
    // Given time for the settings kept on the device to arrive: it stays on Try out.
    await page.waitForTimeout(300);
    expect(await state(page, 'keys')).toBe('try');
  });

  test('store.set keeps the choice and Edit mode as one: either one named sets both', async ({ page }) => {
    await open(page, 'pro');
    await page.evaluate(() => window.App.ui.app.store.set({ editMode: true }));
    expect(await state(page, 'keys')).toBe('write');
    await page.evaluate(() => window.App.ui.app.store.set({ keys: 'try' }));
    expect(await state(page, 'editMode')).toBe(false);
    const refused = await page.evaluate(() => { try { window.App.ui.app.store.set({ keys: 'sing' }); return false; } catch (e) { return e instanceof RangeError; } });
    expect(refused).toBe(true);
  });

  test('each choice has its hover help, and Write is amber while its words stay', async ({ page }) => {
    await open(page, 'pro');
    for (const id of ['keys.try', 'keys.write', 'keys.record']) await expect(page.locator(`.keys-box [data-help="${id}"]`)).toHaveCount(1);
    await chooseKeys(page, 'write');
    await expect(page.locator('.keys-box .keys-write')).toHaveText('Write');
    // Amber is the accent, the same as the dot beside the word (UIX-012: the word stays whatever the colour).
    await expect.poll(() => page.locator('.keys-box .keys-write').evaluate((el) => getComputedStyle(el).color)).toBe(await page.locator('.keys-box .keys-write .keys-dot').evaluate((el) => getComputedStyle(el).backgroundColor));
  });
});

test.describe('Simple', () => {
  test('three choices: Try out, Write and Record; the roll\'s keys sound, write at the cursor, and Record keeps its own path', async ({ page }) => {
    await open(page, 'simple');
    expect(await names(page)).toEqual(['Try out', 'Write', 'Record']);
    await expect(page.locator('.keys-box .keys-current')).toBeHidden();
    expect(await state(page, 'keys')).toBe('try');
    await expect(page.locator('.status-keys')).toContainText('Keys only sound');
    const notes = () => page.evaluate(() => { const s = window.App.ui.app.store; const p = s.state.song.patterns[s.patternIndex()]; return JSON.stringify(p.parts || p.channels); });
    const before = await notes();
    const tune = () => page.evaluate(() => { const s = window.App.ui.app.store; return ((s.state.song.patterns[s.patternIndex()].parts || {}).tune || []).length; });
    const count = await tune();
    await page.locator('.roll-grid').focus();
    await page.keyboard.press('q');
    expect(await notes()).toBe(before);
    await chooseKeys(page, 'write');
    await expect(page.locator('.status-keys')).toContainText('Keys write notes');
    await page.locator('.roll-grid').focus();
    await page.keyboard.press('q');
    await page.keyboard.press('w');
    expect(await notes()).not.toBe(before);
    expect(await tune()).toBe(count + 2);
    // Record is the recorder's own: it starts with the count-in, is named Stop recording while it runs, and Try out ends it.
    await chooseKeys(page, 'record');
    // The part has notes, so the recorder asks first, as it always has: Add.
    await page.locator('.record-add').click();
    await page.waitForFunction(() => ['count', 'on'].includes(window.App.ui.app.store.state.recording));
    await expect(page.getByRole('radio', { name: 'Stop recording' })).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('.status-keys')).toContainText('Keys record notes');
    await chooseKeys(page, 'try');
    await page.waitForFunction(() => window.App.ui.app.store.state.recording === null, null, { timeout: 15000 });
    expect(await state(page, 'keys')).toBe('try');
  });
});

test('Record chosen last: the next visit opens on Write, with no recording going', async ({ page }) => {
  await open(page, 'simple');
  await chooseKeys(page, 'record');
  // A part with notes asks first, as it always has: Add.
  if (await page.locator('.record-add').isVisible()) await page.locator('.record-add').click();
  await page.waitForFunction(() => ['count', 'on'].includes(window.App.ui.app.store.state.recording));
  await page.reload();
  await page.evaluate(() => window.App.ui.app.ready);
  await page.waitForFunction(() => window.App.ui.app.store.state.keys === 'write');
  expect(await state(page, 'recording')).toBe(null);
});

test('on a tablet the whole box shows, Try out, Write and Record (board desktop-194)', async ({ page }) => {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  test.skip(await page.evaluate(() => document.getElementById('app').dataset.layout) !== 'tablet', 'tablets only');
  await page.evaluate(() => window.App.ui.app.store.set({ start: false, view: 'simple', stage: 'write' }));
  await expect(page.locator('.keys-box .keys-current')).toBeHidden();
  expect(await names(page)).toEqual(['Try out', 'Write', 'Record']);
  for (const b of await page.locator('.keys-box .keys-choice').all()) expect((await b.boundingBox()).height).toBeGreaterThanOrEqual(44);
});

test('on a phone the box shows the current choice as one button, and a tap opens the choices', async ({ page }) => {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  test.skip(await page.evaluate(() => document.getElementById('app').dataset.layout) !== 'phone', 'phones only (a tablet shows the whole box)');
  await page.evaluate(() => window.App.ui.app.store.set({ start: false, view: 'simple', stage: 'write' }));
  const one = page.locator('.keys-box .keys-current');
  await expect(one).toBeVisible();
  await expect(one).toHaveText('Try out');
  await one.click();
  const menu = page.locator('.keys-menu');
  await expect(menu.getByRole('menuitemradio')).toHaveCount(3);
  await menu.locator('.keys-menu-write').click();
  await expect(one).toHaveText('Write');
  expect(await state(page, 'editMode')).toBe(true);
});

test.describe('the key that changes Keys', () => {
  test('F9 changes Try out to Write and back, in Simple and in Pro; Record is only ever chosen in the box', async ({ page }) => {
    await open(page, 'simple');
    await page.keyboard.press('F9');
    expect(await state(page, 'keys')).toBe('write');
    await page.keyboard.press('F9');
    expect(await state(page, 'keys')).toBe('try');
    expect(await state(page, 'recording')).toBe(null);
    await page.evaluate(() => window.App.ui.app.store.set({ view: 'pro', displayMode: 'tracker' }));
    await page.keyboard.press('F9');
    expect(await state(page, 'editMode')).toBe(true);
  });

  test('it is one of the rebindable actions, with a name in the key list', async ({ page }) => {
    await open(page, 'pro');
    const kb = await page.evaluate(() => { const a = window.App.ui.keyBindings; return a ? a.ACTIONS.filter((x) => x.id === 'keys-cycle').map((x) => [x.key, window.App.ui.t(x.name)]) : null; });
    // The key bindings load with Settings: when they are not loaded yet, load them as Settings does.
    if (kb === null) {
      await page.evaluate(() => window.App.load('settings'));
    }
    const now = await page.evaluate(() => window.App.ui.keyBindings.ACTIONS.filter((x) => x.id === 'keys-cycle').map((x) => [x.key, window.App.ui.t(x.name)]));
    expect(now).toEqual([['F9', 'Change what the keys do: Try out or Write']]);
  });
});
