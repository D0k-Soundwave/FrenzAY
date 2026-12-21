// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-027, EDT-021, UIX-021. The Lanes view and the move editor as the boards draw them (desktop-50, 51;
// tablet-31 to 33): Hold and Keep as switches with their label at the right, the pencil and line tools after
// the view switch (and no Draw a wave), each lane in its own colour, the Moves chart with its value axis, step
// values and playhead, the As heard ruler, boxed - and + buttons, the Play it with codes in boxes, drawing on
// the Switches and Buzz shape strips, the straight-line tool, deleting and duplicating a move, the status line
// and Enter for an effect cell that holds a move, the project panel docked at the side on a tablet, and the
// Table / Lanes switch at 44 px on a tablet.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { startInPro } = require('../helpers/start-in-pro.js');

startInPro(test);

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
const sound = (page, i = 0) => page.evaluate((n) => JSON.parse(JSON.stringify(window.App.core.instrumentForm.editable(window.App.ui.app.store.state.song.samples[n]))), i);
const moves = (page) => page.evaluate(() => JSON.parse(JSON.stringify(window.App.ui.app.store.state.song.moves || [])));
const row = (page, lane) => studio(page).locator('.sl-row[data-lane="' + lane + '"]');
const text = (page, lane) => row(page, lane).locator('.sl-text');
const box = (loc) => loc.evaluate((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom }; });

async function open(page, o = {}) {
  await page.evaluate(async (opt) => {
    await window.App.load('instrument');
    const App = window.App;
    const song = App.core.createSong({ rows: 32 });
    const lane = (steps, loop) => (loop === undefined ? { steps, hold: true } : { steps, loop });
    song.samples = [
      { name: 'Buzz bass', lanes: {
        volume: lane([{ volume: 15 }, { volume: 13, slide: -1 }, { volume: 12 }, { volume: 10, slide: 1 }, { volume: 11 }], 2),
        switches: lane([{ tone: true, noise: true, buzz: true }, { tone: true, buzz: true }, { tone: true, buzz: true }]),
        pitch: lane([0, 0, 2, 4, 2, 0, -2, -4, -2, 0], 2),
        noise: lane([5, 2, 0, 1], 2),
        buzz: lane([0, 2, 2, 2, -2, -2, -2], 1),
        shape: lane([10, null, null, null, null, null, 14, null, null, null, null, null], 0)
      } }
    ]; window.App.core.storeInstruments(song);
    song.moves = [{ name: 'Wobble', steps: [0, 1, 2, 1, 0, -1, -2, -1], loop: 0 }, { name: 'Dive', steps: [0, -1, -2, -4], hold: true }];
    song.patterns[0].channels['1B'][0] = { note: 60, sample: 0 };
    song.patterns[0].channels['1B'][4] = { note: 62, sample: 0, effects: [{ type: 'buzzMove', frames: 3, move: 2 }] };
    song.patterns[0].channels['1A'][2] = { note: 64, sample: 0, effects: [{ type: 'move', frames: 2, move: 1 }] };
    App.ui.app.store.setSong(song);
    App.ui.app.store.set({ view: 'pro', instrument: 0, stage: opt.stage || 'write', move: null });
  }, o);
  if (!o.stay) {
    await page.locator('.stage-tab[data-stage="sound"]').click();
    await expect(studio(page)).toBeVisible();
  }
  // The boards show the bottom dock folded, so every row is in reach.
  await page.evaluate(() => window.App.ui.app.store.set({ panels: { bottom: 'collapsed' } }));
}
const chooseMove = (page, i) => page.evaluate((n) => { const st = window.App.ui.app.store; st.set({ move: n, moveFor: st.state.instrument }); }, i);
const colourOf = (page, token) => page.evaluate((t) => { const e = document.createElement('i'); e.style.color = 'var(' + t + ')'; document.getElementById('app').appendChild(e); const c = getComputedStyle(e).color; e.remove(); return c; }, token);
const fillOf = (loc) => loc.evaluate((e) => getComputedStyle(e).fill);

test('Hold and Keep are switches with their label at the right of the track', async ({ page }) => {
  await open(page);
  for (const [lane, name] of [['pitch', 'Hold'], ['pitch', 'Keep'], ['volume', 'Hold']]) {
    const sw = row(page, lane).getByRole('switch', { name });
    const track = await box(sw.locator('.sl-track'));
    const label = await box(sw.locator('.sl-switch-label'));
    expect(label.x).toBeGreaterThanOrEqual(track.right - 1);
    expect(track.w).toBeGreaterThan(20);
    expect(await sw.evaluate((e) => getComputedStyle(e).borderTopWidth)).toBe('0px');
  }
});

test('the pencil and line tools sit after the Table / Lanes switch; Draw a wave is not in the Lanes view or the move editor', async ({ page }) => {
  await open(page);
  const forms = await box(studio(page).locator('.studio-forms'));
  const tools = studio(page).locator('.studio-tools');
  await expect(tools.locator('[data-tool]:visible')).toHaveCount(2);
  await expect(tools.locator('[data-tool="draw"]')).toBeVisible();
  await expect(tools.locator('[data-tool="line"]')).toBeVisible();
  await expect(tools.locator('[data-tool="select"]')).toBeHidden();
  expect((await box(tools)).x).toBeGreaterThanOrEqual(forms.right);
  await expect(studio(page).locator('.draw-open')).toBeHidden();
  await chooseMove(page, 1);
  await expect(studio(page).locator('.sl-move')).toBeVisible();
  const name = await box(studio(page).locator('.studio-name'));
  const t2 = await box(studio(page).locator('.studio-tools'));
  const bar = await box(studio(page).locator('.studio-movebar'));
  expect(t2.x).toBeGreaterThanOrEqual(name.right);
  expect(bar.x).toBeGreaterThanOrEqual(t2.right);
  await expect(studio(page).locator('.draw-open')).toBeHidden();
});

test('each lane keeps its own colour in the loop and in the repeats; Keep on Buzz draws a dotted line', async ({ page }) => {
  await open(page);
  const want = { volume: '--part-2', pitch: '--part-3', noise: '--noise', buzz: '--part-4', shape: '--part-4' };
  for (const [lane, token] of Object.entries(want)) {
    const c = await colourOf(page, token);
    const bars = row(page, lane).locator('.sl-bar');
    const n = await bars.count();
    expect(n).toBeGreaterThan(4);
    for (let i = 0; i < n; i++) expect(await fillOf(bars.nth(i))).toBe(c);
  }
  expect(await fillOf(row(page, 'switches').locator('.sl-sw-tone.on').first())).toBe(await colourOf(page, '--part-2'));
  expect(await fillOf(row(page, 'switches').locator('.sl-sw-noise.on').first())).toBe(await colourOf(page, '--noise'));
  expect(await fillOf(row(page, 'switches').locator('.sl-sw-buzz.on').first())).toBe(await colourOf(page, '--part-4'));
  await expect(row(page, 'buzz').locator('.sl-keep-line')).toHaveCount(0);
  await row(page, 'buzz').getByRole('switch', { name: 'Keep' }).click();
  await expect(row(page, 'buzz').locator('.sl-keep-line')).toHaveCount(1);
  expect(await row(page, 'buzz').locator('.sl-keep-line').evaluate((e) => getComputedStyle(e).strokeDasharray)).not.toBe('none');
  await expect(row(page, 'pitch').locator('.sl-keep-line')).toHaveCount(0);
  await chooseMove(page, 0);
  const green = await colourOf(page, '--move');
  const cells = studio(page).locator('.sl-move .sl-strip .sl-bar');
  for (let i = 0; i < await cells.count(); i++) expect(await fillOf(cells.nth(i))).toBe(green);
  expect(await fillOf(studio(page).locator('.sl-move .sl-heard-path'))).toBe('none');
  expect(await studio(page).locator('.sl-move .sl-heard-path').evaluate((e) => getComputedStyle(e).stroke)).toBe(green);
});

test('the Moves chart has its value axis, the step values, the loop flag and a playhead', async ({ page }) => {
  await open(page);
  await chooseMove(page, 0);
  const axis = studio(page).locator('.sl-move .sl-axis-labels span');
  await expect(axis).toHaveText(['+4', '0', '-4']);
  const values = studio(page).locator('.sl-move .sl-step-values span');
  await expect(values).toHaveText(['0', '1', '2', '1', '0', '-1', '-2', '-1']);
  await expect(studio(page).locator('.sl-move .sl-tag')).toHaveText('LOOP');
  await expect(studio(page).locator('.sl-move .sl-loop-line')).toHaveCount(1);
  await expect(studio(page).locator('.sl-move .sl-strip .sl-playhead')).toHaveCount(1);
  // the values sit under their steps, in order
  const a = await box(values.nth(0)), b = await box(values.nth(7));
  expect(b.x).toBeGreaterThan(a.x + 60);
  expect(Math.abs(a.y - b.y)).toBeLessThan(2);
  const strip = await box(studio(page).locator('.sl-move .sl-strip'));
  expect(a.y).toBeGreaterThanOrEqual(strip.bottom - 1);
});

test('As heard has its frame ruler and a playhead that moves while a test sounds', async ({ page }) => {
  await open(page);
  await chooseMove(page, 0);
  const marks = studio(page).locator('.sl-heard-ruler span');
  expect(await marks.allTextContents()).toEqual(['0', '4', '8', '12', '16', '20', '24', '28', '32', '36', '40', '44', '48', '52', '56', '60']);
  const head = studio(page).locator('.sl-heard-host .sl-playhead');
  await expect(head).toHaveCount(1);
  await expect(head).toBeHidden();
  await studio(page).locator('.studio-test').click();
  await expect(head).toBeVisible();
  const x1 = (await box(head)).x;
  await page.waitForTimeout(300);
  const x2 = (await box(head)).x;
  expect(x2).toBeGreaterThan(x1);
  // The line runs on the audio clock's side: it waits out the output latency (the transport's, a fixed 0.9 s
  // here, near the longest it takes: under 1 s) before it moves, so it meets the sound it is drawn for (follow
  // gap 8). The still check below spans 420 ms of timers plus the round trips; a loaded runner took more than
  // half a second over them (CI, 18 December 2026), so the latency leaves it room.
  expect(await page.evaluate(() => typeof window.App.ui.app.transport.latency)).toBe('function');
  await page.evaluate(() => window.App.ui.soundLanesPlay(document, 48, () => 0.9));
  await expect(head).toBeVisible();
  await page.waitForTimeout(120);
  const w1 = (await box(head)).x;
  await page.waitForTimeout(300);
  expect((await box(head)).x).toBe(w1);
  await expect.poll(async () => (await box(head)).x, { timeout: 4000 }).toBeGreaterThan(w1);
  // the Lanes ruler is under the rows, with the playhead in the strips too
  await page.evaluate(() => window.App.ui.app.store.set({ move: null }));
  await expect(studio(page).locator('.sl-ruler')).toBeVisible();
  await expect(studio(page).locator('.sl-row[data-lane="volume"] .sl-playhead')).toHaveCount(1);
});

test('- and + beside Every are boxed buttons, and the Play it with codes are in boxes with the name beside them', async ({ page }) => {
  await open(page);
  await chooseMove(page, 0);
  for (const which of ['less', 'more']) {
    const b = studio(page).locator('[data-every="' + which + '"]');
    expect(await b.evaluate((e) => getComputedStyle(e).borderTopWidth)).not.toBe('0px');
    expect((await box(b)).w).toBeGreaterThanOrEqual(28);
  }
  const codes = page.locator('.move-code');
  await expect(codes).toHaveCount(2);
  for (const [i, [code, name]] of [['Cx01', 'Note move'], ['Dx01', 'Buzz move']].entries()) {
    const c = codes.nth(i).locator('code');
    await expect(c).toHaveText(code);
    expect(await c.evaluate((e) => getComputedStyle(e).borderTopWidth)).not.toBe('0px');
    const label = codes.nth(i).locator('span');
    await expect(label).toHaveText(name);
    expect((await box(label)).x).toBeGreaterThan((await box(c)).right);
  }
});

test('with the dock closed the Buzz shape row, the Frame ruler and the syntax line are all on the screen', async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.App.ui.app.store.set({ panels: { bottom: 'collapsed' } }));
  const view = page.viewportSize();
  for (const sel of ['.sl-row[data-lane="shape"]', '.sl-ruler', '.sl-syntax']) {
    await expect(studio(page).locator(sel)).toBeVisible();
    const b = await box(studio(page).locator(sel));
    expect(b.bottom).toBeLessThanOrEqual(view.height);
    // and nothing lies over it: the point at its foot belongs to it
    const top = await studio(page).locator(sel).evaluate((e) => { const r = e.getBoundingClientRect(); const hit = document.elementFromPoint(r.x + 20, r.bottom - 4); return !!hit && e.contains(hit); });
    expect(top).toBe(true);
  }
});

test('drawing on the Switches strip sets one switch of a step; a stroke paints the value the first step took', async ({ page }) => {
  await open(page);
  const strip = row(page, 'switches').locator('.sl-svg');
  const b = await box(strip);
  const cell = b.w / 48;
  const at = (f, y) => [b.x + cell * (f + 0.5), b.y + b.h * y];
  await page.mouse.click(...at(2, 0.5));
  expect((await sound(page)).lanes.switches.steps[2]).toEqual({ tone: true, noise: true, buzz: true });
  await expect(text(page, 'switches')).toHaveValue('tnb tb tnb');
  await page.evaluate(() => window.App.ui.app.store.undo());
  await expect(text(page, 'switches')).toHaveValue('tnb tb tb');
  // a stroke on the tone row: the first step has it on, so it turns off along the stroke
  await page.mouse.move(...at(0, 0.1));
  await page.mouse.down();
  await page.mouse.move(...at(1, 0.1), { steps: 3 });
  await page.mouse.move(...at(2, 0.1), { steps: 3 });
  await page.mouse.up();
  await expect(text(page, 'switches')).toHaveValue('nb b b');
  await page.evaluate(() => window.App.ui.app.store.undo());
  await expect(text(page, 'switches')).toHaveValue('tnb tb tb');
});

test('drawing on the Buzz shape strip sets a shape by height, the foot meaning none', async ({ page }) => {
  await open(page);
  const strip = row(page, 'shape').locator('.sl-svg');
  const b = await box(strip);
  const cell = b.w / 48;
  const at = (f, y) => [b.x + cell * (f + 0.5), b.y + b.h * y];
  await page.mouse.click(...at(1, 0.02));
  expect((await sound(page)).lanes.shape.steps[1]).toBe(15);
  await page.mouse.click(...at(0, 0.97));
  expect((await sound(page)).lanes.shape.steps[0]).toBe(null);
  await expect(text(page, 'shape')).toHaveValue('/ - 15 - - - - 14 - - - - -');
});

test('the line tool draws a straight run from the press to the release, as one change', async ({ page }) => {
  await open(page);
  await studio(page).locator('.studio-tools [data-tool="line"]').click();
  await expect(studio(page).locator('.studio-tools [data-tool="line"]')).toHaveAttribute('aria-checked', 'true');
  const strip = row(page, 'volume').locator('.sl-svg');
  const b = await box(strip);
  const cell = b.w / 48;
  await page.mouse.move(b.x + cell * 0.5, b.y + 0.2);
  await page.mouse.down();
  await page.mouse.move(b.x + cell * 2.5, b.y + b.h * 0.6, { steps: 4 });
  await page.mouse.move(b.x + cell * 4.5, b.y + b.h - 0.2, { steps: 4 });
  await page.mouse.up();
  expect((await sound(page)).lanes.volume.steps.map((s) => s.volume)).toEqual([15, 11, 8, 4, 0]);
  await page.evaluate(() => window.App.ui.app.store.undo());
  expect((await sound(page)).lanes.volume.steps.map((s) => s.volume)).toEqual([15, 13, 12, 10, 11]);
});

test('a move can be duplicated and deleted from its settings; each is one step of undo, and cells that used it stop', async ({ page }) => {
  await open(page);
  await chooseMove(page, 1);
  // the Used in list names the cell as the grid writes it: D, frames per step, move number
  await expect(page.locator('.studio-panel .used-list').first()).toContainText('D302');
  await page.locator('[data-move-action="duplicate"]').click();
  expect((await moves(page)).map((m) => m.name)).toEqual(['Wobble', 'Dive', 'Dive copy']);
  await expect(studio(page).locator('.studio-name')).toContainText('Move 03');
  await page.evaluate(() => window.App.ui.app.store.undo());
  expect((await moves(page)).length).toBe(2);
  await chooseMove(page, 1);
  await page.locator('[data-move-action="delete"]').click();
  expect((await moves(page)).map((m) => m.name)).toEqual(['Wobble']);
  const fx = await page.evaluate(() => window.App.ui.app.store.state.song.patterns[0].channels['1B'][4].effects[0]);
  expect(fx).toEqual({ type: 'buzzMove', frames: 3, move: 0 });
  await expect(studio(page).locator('.sl-move')).toHaveCount(0);
  await page.evaluate(() => window.App.ui.app.store.undo());
  expect((await moves(page)).length).toBe(2);
  expect((await page.evaluate(() => window.App.ui.app.store.state.song.patterns[0].channels['1B'][4].effects[0].move))).toBe(2);
});

test('the status line names a move effect under the cursor, and Enter there edits the move', async ({ page }) => {
  await open(page, { stay: true });
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'pro', stage: 'write', position: 0, row: 4, channel: 1, field: 'effect', displayMode: 'tracker' }));
  const status = page.locator('.status-hint');
  await expect(status).toHaveText('Effect D302: buzz move 02, a step every 3 frames · Enter edits the move');
  await page.evaluate(() => window.App.ui.app.store.set({ row: 2, channel: 0 }));
  await expect(status).toHaveText('Effect C201: note move 01, a step every 2 frames · Enter edits the move');
  await page.evaluate(() => window.App.ui.app.store.set({ row: 3 }));
  await expect(status).not.toContainText('Enter edits the move');
  await page.evaluate(() => window.App.ui.app.store.set({ row: 2 }));
  await page.locator('.tracker[role="grid"]').focus();
  await page.keyboard.press('Enter');
  await expect(studio(page).locator('.studio-name')).toHaveText('Move 01 · Wobble');
});

test('on a tablet the project panel docks at the side from a button, pushing the editor, with the Moves list in it', async ({ page }) => {
  await open(page);
  await page.setViewportSize({ width: 1024, height: 768 });
  const toggle = page.locator('.project-toggle');
  await expect(toggle).toBeVisible();
  expect((await box(toggle)).h).toBeGreaterThanOrEqual(44);
  await expect(page.locator('.project')).toBeHidden();
  const before = await box(studio(page));
  await toggle.click();
  await expect(page.locator('.project')).toBeVisible();
  const panel = await box(page.locator('.project'));
  expect(panel.w).toBeGreaterThanOrEqual(240);
  expect(panel.w).toBeLessThanOrEqual(300);
  const after = await box(studio(page));
  expect(after.x).toBeGreaterThanOrEqual(panel.right - 1);
  expect(after.x).toBeGreaterThan(before.x);
  await expect(page.locator('.project .panel-title')).toHaveText('Project');
  await expect(page.locator('.project .moves-list .list-item')).toHaveCount(2);
  await expect(page.locator('.project .section-count').first()).toBeVisible();
  const close = page.locator('.project .project-close');
  expect((await box(close)).h).toBeGreaterThanOrEqual(44);
  await close.click();
  await expect(page.locator('.project')).toBeHidden();
  expect((await box(studio(page))).x).toBeLessThanOrEqual(before.x + 1);
  // a desktop window has no such button
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(toggle).toBeHidden();
  await expect(page.locator('.project')).toBeVisible();
});

test('on a tablet the Table / Lanes switch and the tools are 44 px', async ({ page }) => {
  await open(page);
  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(page.locator('#app')).toHaveAttribute('data-layout', 'tablet');
  for (const sel of ['.studio-forms [data-form="table"]', '.studio-forms [data-form="lanes"]', '.studio-tools [data-tool="draw"]', '.studio-tools [data-tool="line"]']) {
    const b = await box(studio(page).locator(sel));
    expect(b.h).toBeGreaterThanOrEqual(44);
    expect(b.w).toBeGreaterThanOrEqual(44);
  }
});
