// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-021, EDT-022, UIX-002, UIX-024. Renumbering in the project panel's
// instruments, arpeggios and moves lists (docs/design/interaction.md 1.2 to
// 1.5 and section 2's project panel row; help text BM): moving an item by
// Up and Down, by a drag, by the menu's Move up and Move down, copying it by
// Ctrl+drag, Paste and Duplicate leave every frame of the song as it was,
// one undo step each; Delete of an item notes use asks first ("Keep it"
// changes nothing, "Remove" is one undo step); the last instrument's Remove
// is shown unavailable. On a tablet and a phone held sideways the same by
// the long press's menu. The song's notes use every item, on A, B, C and an
// extra column, with note moves and buzz moves.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');

const isTouch = (info) => !!info.project.use.hasTouch;
const LISTS = {
  instruments: { view: 'project-lists', prefix: 'i', section: 'instruments', first: 0 },
  arpeggios: { view: 'project-arpeggios', prefix: 'a', section: 'arpeggios', first: 1 },
  moves: { view: 'project-moves', prefix: 'm', section: 'moves', first: 0 },
};

// Three instruments (told apart by loudness), three arpeggios after the empty
// one, three moves; every item used by a note.
async function open(page, section) {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(async () => {
    const App = window.App, s = App.ui.app.store;
    s.set({ start: false, view: 'pro' });
    const song = App.core.createSong({ rows: 16, speed: 3 });
    const line = (v) => ({ tone: true, noise: false, env: false, volume: v, pitch: 0, noiseOffset: 0, volumeSlide: 0 });
    song.samples = [15, 11, 7].map((v, i) => ({ name: 'S' + i, loop: 0, frames: [line(v), line(v - 2)] })); window.App.core.storeInstruments(song);
    song.ornaments = [song.ornaments[0]].concat([0, 1, 2].map((i) => ({ name: 'A' + i, loop: 0, steps: [0, 3 + i, 7] })));
    song.moves = [0, 1, 2].map((i) => ({ name: 'M' + i, steps: [0, 2 + i, 0], loop: 0 }));
    const p = song.patterns[0];
    p.channels['1A'][0] = { note: 60, sample: 0, ornament: 1, effects: [{ type: 'move', frames: 1, move: 1 }] };
    p.channels['1A'][8] = { note: 62, sample: 2, ornament: 3, effects: [{ type: 'move', frames: 1, move: 3 }] };
    p.channels['1B'][0] = { note: 48, sample: 1, ornament: 2, effects: [{ type: 'move', frames: 1, move: 2 }] };
    p.channels['1C'][4] = { note: 55, sample: 2 };
    song.extraColumns = { '1A': 1, '1B': 0, '1C': 0 };
    p.extra = { '1A': [new Array(16).fill(null)], '1B': [], '1C': [] };
    p.extra['1A'][0][2] = { note: 72, sample: 1, ornament: 3, effects: [{ type: 'move', frames: 1, move: 3 }] };
    s.setSong(song);
    await App.load('pro');
    s.set({ panels: { left: 'docked' }, instrument: 0 });
  });
  const head = page.locator(`.project .section-head[data-section="${section}"]`);
  if (await head.getAttribute('data-open') === 'false' && await page.evaluate(() => window.App.ui.app.store.state.layoutClass) === 'tablet') await head.locator('.section-title').tap();
}

// Every register of every frame the song plays, on the machine it is set to and on the other one.
const frames = (page) => page.evaluate(() => {
  const App = window.App, song = App.ui.app.store.state.song;
  const other = JSON.parse(JSON.stringify(song));
  other.target.machine = song.target.machine === 'PENTAGON' ? 'ZX128' : 'PENTAGON';
  other.target.clock = App.core.CLOCKS[other.target.machine];
  // Its stored lanes written again at that clock, as the machine switch does.
  App.core.soundForm.songAtClock(other);
  return [song, other].map((s) => App.core.sequenceSong(s).frames.map((f) => Array.from(f).slice(0, 14).join(',')).join(';'));
});
const names = (page, field) => page.evaluate((f) => (window.App.ui.app.store.state.song[f] || []).map((x) => x.name), field);
const fieldOf = { instruments: 'samples', arpeggios: 'ornaments', moves: 'moves' };
const undos = (page) => page.evaluate(() => window.App.ui.app.store.history().undo);
const item = (page, l, i) => page.locator(`[data-ia-view="${l.view}"] [data-ia-item="${l.prefix}${i}"]`);
const menu = (page) => page.locator('.ia-menu');

for (const [kind, l] of Object.entries(LISTS)) {
  test.describe(`the ${kind} list renumbers`, () => {
    test('Down, a drag, Move up on the menu, Ctrl+drag, Paste and Duplicate: every frame as before, one undo step each', async ({ page }, info) => {
      test.skip(isTouch(info), 'mouse and keys: desktop projects');
      await open(page, l.section);
      const want = await frames(page);
      const a = l.first, b = l.first + 1;
      let u = await undos(page);
      const step = async (what, act) => {
        await act();
        expect(await frames(page), what).toEqual(want);
        expect(await undos(page), what).toBe(u + 1);
        u += 1;
      };
      const start = await names(page, fieldOf[kind]);
      await step('Down', async () => { await item(page, l, a).click(); await page.keyboard.press('ArrowDown'); });
      expect((await names(page, fieldOf[kind]))[b]).toBe(start[a]);
      // The instrument shown is held by its id, which the move keeps (FMT-033): still the one moved.
      if (kind === 'instruments') {
        expect(await page.evaluate(() => { const st = window.App.ui.app.store.state; return window.App.core.instrumentOf(st.song, st.instrument).name; })).toBe(start[a]);
      }
      await step('a drag', async () => {
        const box = await item(page, l, b).boundingBox();
        const next = await item(page, l, b + 1).boundingBox();
        const step = next.y - box.y;
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await page.mouse.down();
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + step / 2, { steps: 4 });
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + step + 3, { steps: 4 });
        await page.mouse.up();
      });
      await step('Move up on the menu', async () => {
        await item(page, l, b).click({ button: 'right' });
        await menu(page).locator('[data-ia-cmd="list.move.up"]').click();
      });
      await step('Ctrl+drag copies', async () => {
        const box = await item(page, l, a).boundingBox();
        const next = await item(page, l, a + 1).boundingBox();
        await page.keyboard.down('Control');
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await page.mouse.down();
        await page.mouse.move(box.x + box.width / 2, next.y + next.height * 0.75, { steps: 6 });
        await page.mouse.up();
        await page.keyboard.up('Control');
      });
      expect((await names(page, fieldOf[kind])).length).toBe(start.length + 1);
      await step('Paste after the chosen item', async () => {
        await item(page, l, a).click();
        await page.keyboard.press('Control+C');
        await page.keyboard.press('Control+V');
      });
      await step('Duplicate', async () => { await item(page, l, a + 1).click(); await page.keyboard.press('Control+Shift+D'); });
      // Every step taken back: the list as it began.
      for (let k = 0; k < 6; k++) await page.evaluate(() => window.App.ui.app.store.undo());
      expect(await names(page, fieldOf[kind])).toEqual(start);
      expect(await frames(page)).toEqual(want);
    });

    test('Delete of an item notes use asks first: Keep it changes nothing; Remove is one undo step that puts every frame back', async ({ page }, info) => {
      test.skip(isTouch(info), 'mouse and keys: desktop projects');
      await open(page, l.section);
      const want = await frames(page);
      const start = await names(page, fieldOf[kind]);
      const u = await undos(page);
      await item(page, l, l.first + 1).click();
      await page.keyboard.press('Delete');
      const ask = page.locator('.dialog.list-remove');
      await expect(ask).toBeVisible();
      await ask.locator('[data-answer="keep"]').click();
      await expect(ask).toHaveCount(0);
      expect(await names(page, fieldOf[kind])).toEqual(start);
      expect(await undos(page)).toBe(u);
      await item(page, l, l.first + 1).click();
      await page.keyboard.press('Delete');
      await ask.locator('[data-answer="remove"]').click();
      expect((await names(page, fieldOf[kind])).length).toBe(start.length - 1);
      expect(await undos(page)).toBe(u + 1);
      expect(await frames(page)).not.toEqual(want);
      await page.evaluate(() => window.App.ui.app.store.undo());
      expect(await names(page, fieldOf[kind])).toEqual(start);
      expect(await frames(page)).toEqual(want);
    });

    test('touch: the long press\'s menu moves it down and back up, every frame as before; its Delete asks first', async ({ page }, info) => {
      test.skip(!isTouch(info), 'touch: tablet and phone held sideways');
      await open(page, l.section);
      const want = await frames(page);
      const start = await names(page, fieldOf[kind]);
      const hold = async (el) => {
        await el.scrollIntoViewIfNeeded();
        const b = await el.boundingBox();
        const client = await page.context().newCDPSession(page);
        const point = [{ x: Math.round(b.x + Math.min(8, b.width / 3)), y: Math.round(b.y + b.height / 2) }];
        await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point });
        await page.waitForTimeout(800);
        await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await expect(menu(page)).toBeVisible();
      };
      await hold(item(page, l, l.first));
      await menu(page).locator('[data-ia-cmd="list.move.down"]').tap();
      expect((await names(page, fieldOf[kind]))[l.first + 1]).toBe(start[l.first]);
      expect(await frames(page)).toEqual(want);
      await hold(item(page, l, l.first + 1));
      await menu(page).locator('[data-ia-cmd="list.move.up"]').tap();
      expect(await names(page, fieldOf[kind])).toEqual(start);
      expect(await frames(page)).toEqual(want);
      await hold(item(page, l, l.first));
      await menu(page).locator('[data-ia-cmd="remove"]').tap();
      await expect(page.locator('.dialog.list-remove')).toBeVisible();
      await page.locator('.dialog.list-remove [data-answer="keep"]').tap();
      expect(await names(page, fieldOf[kind])).toEqual(start);
    });
  });
}

test('the last instrument\'s Remove is shown unavailable; an instrument dragged onto a channel\'s head is used there', async ({ page }, info) => {
  test.skip(isTouch(info), 'mouse: desktop projects');
  await open(page, 'instruments');
  await page.evaluate(() => {
    const s = window.App.ui.app.store;
    s.edit((sg) => { sg.samples = sg.samples.slice(0, 1); window.App.core.storeInstruments(sg); sg.patterns[0].extra = { '1A': [new Array(16).fill(null)], '1B': [], '1C': [] }; window.App.core.positionCells(sg.patterns[0]).forEach((c) => c.forEach((x) => { if (x) x.sample = 0; })); return true; });
  });
  await item(page, LISTS.instruments, 0).click({ button: 'right' });
  await expect(menu(page).locator('[data-ia-cmd="remove"]')).toBeDisabled();
  await expect(menu(page).locator('[data-ia-cmd="cut"]')).toBeDisabled();
  await page.keyboard.press('Escape');
  await page.evaluate(() => { const s = window.App.ui.app.store; s.edit((sg) => { sg.samples.push(JSON.parse(JSON.stringify(sg.samples[0]))); window.App.core.storeInstruments(sg); sg.samples[1].name = 'S1'; return true; }); });
  await item(page, LISTS.instruments, 1).dragTo(page.locator('.tracker-ch[data-channel="2"]'));
  expect(await page.evaluate(() => [window.App.ui.app.store.state.channel, window.App.ui.app.store.state.instrument])).toEqual([2, 1]);
});
