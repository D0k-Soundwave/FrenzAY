// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-002, UIX-024, BGN-005. The interaction standard, rules 1.8 to 1.12
// (docs/design/interaction.md; help text BM), as one table of rule by view:
// every view of the standard has a row, and each row says for each test
// either 'has' (the shared test below runs on it), notYet(why) or none(why).
//
//   numbers  a number box or slider of the view: the wheel (with focus) one
//            step, Shift ten; the arrows one step, Page Up and Down ten; a
//            drag up on a number box raises it; a double click types a value
//            (Enter takes it, Esc leaves it); right click "Back to normal" and
//            Ctrl+click give its starting value (1.8)
//   hear     an item placed or changed is heard at once with its own sound,
//            unless the Settings switch is off (1.9)
//   pickup   Alt+click an item takes what it is made with for the next items (1.10)
//   rubout   a double click on an item removes it (1.11)
//   rubber   with the Rubber tool, a drag across items removes them (1.11)
//   snap     the tool row's Snap (Step, Beat, Bar, Off) is shared by every
//            view, and a moved item lands on its grid; Alt moves freely (1.12)
//
// New tests run in the desktop and sideways projects only (sideways only, 6
// December 2026). Mouse and key tests on desktop.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { choice, reach, putAway } = require('../helpers/toolbar-choice.js');

const none = (why) => ({ none: why });
const TESTS = ['numbers', 'hear', 'pickup', 'rubout', 'rubber', 'snap'];
const all = (v) => Object.fromEntries(TESTS.map((k) => [k, v]));
const LIST = (what) => ({
  ...all(none(what + ': no time line, nothing drawn or rubbed out')),
  numbers: none('no number box or slider in the list itself'),
  pickup: none(what + ': picking a sound is choosing it'),
});
// What a view of whole blocks (Song blocks, the order list, Arrange, Timeline tracks) does not do.
const BLOCKS = (what) => ({
  numbers: none(what + ': no number box or slider (Plays is a menu choice)'),
  hear: none(what + ': a block is not one sound; Play this plays it (1.6), its notes are heard where they are written'),
  pickup: none(what + ': a block is made of its notes, there is nothing of it to take for the next'),
  rubout: none(what + ': a double click opens it (section 2); Delete on the choice removes it'),
  rubber: none(what + ': blocks are not drawn; Delete on the choice removes them'),
  snap: none(what + ': blocks stand end to end in the song\'s order, they move by place, not along a grid of steps'),
});
// The score views: notes are typed or clicked in at the cursor with the chosen length.
const SCORE = {
  numbers: 'has', hear: 'has', pickup: 'has',
  rubout: none('a double click edits its pitch or fret (section 2)'),
  rubber: none('notes are typed or clicked in at the cursor, not drawn; Delete on the choice leaves rests'),
  snap: none('the chosen length is the grid of a click (at most a beat), as the score has always placed notes; the tool row hides its Snap here'),
};
// The tracker and Classic: notes are typed into cells.
const GRID = {
  numbers: none('no number box or slider: values are typed into the cells'),
  hear: 'has', pickup: 'has',
  rubout: none('a double click starts typing in the cell (section 2)'),
  rubber: none('notes are typed, not drawn; Delete on the choice clears it'),
  snap: 'has',
};
// The sound editors: values along the frames, drawn or typed.
const SOUND = {
  numbers: 'has', hear: 'has',
  pickup: none('a step is a value of the sound, not something to take for the next'),
  rubout: none('a double click types the step\'s value (section 2)'),
  rubber: none('a step\'s value is drawn, never removed: Back to normal and Delete on the choice'),
  snap: none('the steps are the frames themselves: there is no coarser grid'),
};

const TABLE = {
  // The note sheet's Loudness slider; a note placed is heard; Alt+click takes its part's sound; the Rubber
  // is the third of Draw and Choose.
  'simple-roll': all('has'),
  // A block chosen hears its start.
  'song-blocks': { ...BLOCKS('a block'), hear: 'has' },
  'tracker': GRID,
  'classic': GRID,
  'order-list': BLOCKS('a position'),
  'arrange': BLOCKS('a box'),
  'timeline-tracks': BLOCKS('a clip'),
  // The Write bar's Rubber and Snap; a box ticked is heard; Alt+click takes its loudness.
  'drum-grid': { ...all('has'), numbers: none('a box\'s loudness is soft, normal or accent: its menu and a drag up or down') },
  'chord-row': {
    numbers: none('no number box or slider'),
    hear: 'has',
    pickup: none('the chord picker gives whole chords: there is no kind to take for the next chord'),
    rubout: none('a double click opens the chord picker (section 2)'),
    rubber: none('chords are picked, not drawn; Delete on the choice removes them'),
    snap: none('a chord sits on a bar or half a bar: the chord row has no finer grid'),
  },
  // The score card's Beats in a bar box; Tab's Capo.
  'notation': SCORE,
  'tab': SCORE,
  'split': { ...SCORE, numbers: none('Split shows no score card: its numbers are set in Notation and Tab') },
  // The Base volume box.
  'sound-editors': SOUND,
  'sound-lanes': SOUND,
  // The Pro roll and the Timeline roll write notes (the shared roll editing): a note placed is heard; Alt+click
  // takes its sound; a double click removes it; it moves along the tool row's Snap.
  'pro-roll': {
    numbers: none('no number box or slider in the roll'), hear: 'has', pickup: 'has', rubout: 'has',
    rubber: none('the Pro tool row has no Rubber (board desktop-67): a double click on a note and Delete on the choice rub out'),
    snap: 'has',
  },
  'timeline-roll': {
    numbers: none('no number box or slider in the roll'), hear: 'has', pickup: 'has', rubout: 'has',
    rubber: none('the Pro tool row has no Rubber (board desktop-68): a double click on a note and Delete on the choice rub out'),
    snap: 'has',
  },
  'sounds': { ...LIST('a list of sounds'), hear: 'has' },
  'project-lists': { ...LIST('a list'), hear: 'has' },
  'project-arpeggios': { ...LIST('a list'), hear: none('an arpeggio is not a sound on its own: it is heard on the Chords stage') },
  'project-moves': { ...LIST('a list'), hear: none('a move is not a sound on its own: it is heard on the Sound stage') },
  'mixer': { ...all(none('the mixer: no items placed or moved')), numbers: none('the mixer has mute, solo and meters, no fader or number') },
};

// ---- opening the views

async function ready(page) {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.ui.app.store.set({ start: false }));
}
const state = (page, key) => page.evaluate((k) => window.App.ui.app.store.state[k], key);
// Counts the sounds the transport is asked for (a note, a part's note, drum hits, notes together).
async function countSounds(page) {
  await page.evaluate(() => {
    const t = window.App.ui.app.transport;
    window.__heard = 0;
    ['sound', 'soundPart', 'soundDrums', 'soundParts'].forEach((k) => {
      if (!t[k] || t[k].__counted) return;
      const f = t[k];
      t[k] = function () { window.__heard++; return f.apply(this, arguments); };
      t[k].__counted = true;
    });
  });
}
const heard = (page) => page.evaluate(() => window.__heard);

// The tracker or Classic: a 16-row block with notes on channel A at rows 0, 4 (sound 2, volume 9) and 8.
function gridView(layout) {
  return {
    async open(page) {
      await ready(page);
      await page.evaluate(async (lay) => {
        const App = window.App, s = App.ui.app.store;
        s.set({ view: 'pro' });
        const song = App.core.createSong({ rows: 16 });
        song.samples = [0, 1, 2].map((i) => Object.assign(JSON.parse(JSON.stringify(song.samples[0])), { name: 'S' + i })); window.App.core.storeInstruments(song);
        song.patterns[0].channels['1A'][0] = { note: 60, sample: 0 };
        song.patterns[0].channels['1A'][4] = { note: 64, sample: 1, volume: 9 };
        song.patterns[0].channels['1A'][8] = { note: 67, sample: 0 };
        s.setSong(song);
        await App.load('pro');
        if (lay !== 'standard') App.ui.chooseLayout(s, lay);
        s.set({ editMode: true, instrument: 0, picked: null, snap: 'step' });
      }, layout);
      await expect(page.getByRole('grid', { name: /pattern/i })).toBeVisible();
    },
    // A note typed is heard.
    async hear(page) {
      await page.locator('#cell-12-0 .f-note').click();
      await page.keyboard.press('z');
      await expect.poll(() => page.evaluate(() => typeof (window.App.ui.app.store.state.song.patterns[0].channels['1A'][12] || {}).note)).toBe('number');
    },
    // Its sound, its volume: the next note typed takes both.
    pickup: {
      item: (page) => page.locator('#cell-4-0 .f-note'),
      async took(page) {
        const st = await page.evaluate(() => window.App.ui.app.store.state);
        if (st.instrument !== 1) return false;
        await page.locator('#cell-14-0 .f-note').click();
        await page.keyboard.press('z');
        const c = await page.evaluate(() => { const song = window.App.ui.app.store.state.song; return window.App.core.cellBySample(song, song.patterns[0].channels['1A'][14] || {}); });
        return c.sample === 1 && c.volume === 9;
      },
    },
    snapTools: (page) => page.locator('.toolbar [data-ia-snap]:visible').first(),
    snapTo: 12,
    // Chooses the note at row 4 and drags it six rows down.
    async snapDrag(page) {
      const el = page.locator('#cell-4-0 .f-note');
      await el.click();
      await el.click({ modifiers: ['Shift'] });
      const b = await el.boundingBox();
      const next = await page.locator('#cell-5-0 .f-note').boundingBox();
      const row = next.y - b.y;
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
      await page.mouse.down();
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2 + row * 3, { steps: 4 });
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2 + row * 6, { steps: 4 });
      await page.mouse.up();
      return page.evaluate(() => window.App.ui.app.store.state.song.patterns[0].channels['1A'].map((c, r) => (c && typeof c.note === 'number' ? r : -1)).filter((r) => r >= 0));
    },
  };
}

// A score view of a 32-row block: C5, B4 (sound 2) and A4 on channel A at rows 0, 4 and 8, eighths.
function scoreView(name, mode, region) {
  return {
    async open(page) {
      await ready(page);
      if (name === 'split' && await page.evaluate(() => window.App.ui.app.store.state.layoutClass) === 'phone') test.skip(true, 'a phone has no Split view');
      await page.evaluate(async (m) => {
        const App = window.App, s = App.ui.app.store;
        const song = App.core.createSong({ rows: 32, speed: 6 });
        song.key = { fifths: 0, mode: 'major' };
        song.samples = [0, 1, 2].map((i) => Object.assign(JSON.parse(JSON.stringify(song.samples[0])), { name: 'S' + i })); window.App.core.storeInstruments(song);
        [0, 4, 8].forEach((r, i) => { song.patterns[0].channels['1A'][r] = { note: [72, 71, 69][i], sample: i === 1 ? 1 : 0 }; song.patterns[0].channels['1A'][r + 2] = { note: 'off' }; });
        s.setSong(song);
        await App.load('pro');
        await App.load('notation');
        s.set(Object.assign({ view: 'pro', stage: 'write', position: 0, row: 16, channel: 0, editMode: true, entryValue: 'eighth', entryDot: false, instrument: 0, picked: null, panels: { right: 'docked' } }, m));
      }, mode);
      await expect(page.locator(`[data-ia-view="${name}"] [data-ia-item="A:8"]`)).toBeVisible();
    },
    // The score card's Beats in a bar (normal 4); Tab's Capo (normal 0).
    number: async (page) => page.locator('.score-setting input.score-number:visible').first(),
    normal: name === 'tab' ? 0 : 4,
    // A note typed at the cursor is heard (a fret in Tab).
    async hear(page) {
      await page.getByRole('region', { name: region }).first().focus();
      await page.keyboard.press(name === 'tab' ? '3' : 'c');
      await expect.poll(() => page.evaluate(() => typeof (window.App.ui.app.store.state.song.patterns[0].channels['1A'][16] || {}).note)).toBe('number');
    },
    pickup: {
      item: (page) => page.locator(`[data-ia-view="${name}"] [data-ia-item="A:4"]`).locator(name === 'tab' ? 'text >> nth=0' : '.vf-notehead').first(),
      took: async (page) => (await state(page, 'instrument')) === 1,
    },
  };
}

// The Sound stage: the Draw view of an eight-step sound, or the Lanes view of a lane sound.
function soundView(lanes) {
  return {
    async open(page) {
      await ready(page);
      await page.evaluate(async (ln) => {
        const App = window.App, s = App.ui.app.store;
        s.set({ view: 'pro' });
        await App.load('pro');
        await App.load('instrument');
        const song = App.core.createSong({ rows: 16 });
        if (ln) {
          song.samples = [{ name: 'Lanes', lanes: { volume: { steps: [15, 13, 11, 9, 7].map((v) => ({ volume: v })), loop: 4 }, switches: { steps: [{ tone: true }], hold: true }, pitch: { steps: [0, 2, 4], loop: 0 } } }]; window.App.core.storeInstruments(song);
        } else {
          const made = App.presets.instrumentChips.make('pluck');
          made.frames = [15, 13, 11, 9, 7, 5, 3, 1].map((v) => Object.assign(JSON.parse(JSON.stringify(made.frames[0])), { volume: v }));
          made.loop = 7;
          if (made.meta) delete made.meta.step;
          song.samples = [made]; window.App.core.storeInstruments(song);
        }
        s.setSong(song);
        s.set({ instrument: 0, stage: 'sound', library: false, move: null, moveFor: null });
      }, lanes);
      await expect(page.locator(`[data-ia-view="${lanes ? 'sound-lanes' : 'sound-editors'}"]`).first()).toBeVisible();
    },
    // The Base volume box: normal full.
    number: async (page) => page.locator('section.studio input[data-setting="base-volume"]:visible').first(),
    normal: 15,
    // A change to the sound is heard.
    async hear(page) {
      const box = page.locator('section.studio input[data-setting="base-volume"]:visible').first();
      await box.fill('10');
      await box.press('Tab');
    },
  };
}

// Each view: open(page); number(page) -> its number box or slider, normal: its starting value, and select
// (page) to show it; hear(page): places or changes an item; pickup: { item(page), took(page) -> true };
// items(page) -> how many items; item(page, i); rubberTool(page); snapItem(page) and snapDrag(page) -> the
// row it landed on.
const VIEWS = {
  'simple-roll': {
    async open(page) {
      await ready(page);
      await page.evaluate(() => {
        const s = window.App.ui.app.store;
        s.set({ view: 'simple', stage: 'write', part: 'tune', tool: 'draw', snap: 'step' });
        const song = window.App.core.createSong({ rows: 32 });
        song.speed = 6;
        song.patterns[0].parts = { tune: [{ row: 0, length: 2, note: 72 }, { row: 4, length: 2, note: 71 }, { row: 8, length: 2, note: 69 }], bass: [{ row: 12, length: 2, note: 48 }] };
        s.setSong(song);
      });
      await expect(page.getByRole('group', { name: 'Piano roll' })).toBeVisible();
    },
    async number(page) {
      await page.locator('[data-ia-view="simple-roll"] [data-ia-item="tune:1"]').click();
      return page.locator('input.loudness');
    },
    normal: 15,
    async hear(page) {
      // A click on an empty step adds a note there.
      const grid = page.locator('[data-ia-view="simple-roll"]');
      const b = await page.locator('[data-ia-view="simple-roll"] [data-ia-item="tune:2"]').boundingBox();
      await page.mouse.click(b.x + b.width * 4, b.y + b.height / 2);
      await expect(grid.locator('[data-ia-item="tune:3"]')).toHaveCount(1);
    },
    pickup: {
      item: (page) => page.locator('[data-ia-view="simple-roll"] [data-ia-item^="bass:"]').first(),
      took: async (page) => (await state(page, 'part')) === 'bass',
    },
    items: (page) => page.locator('[data-ia-view="simple-roll"] [data-ia-item^="tune:"]').count(),
    item: (page, i) => page.locator(`[data-ia-view="simple-roll"] [data-ia-item="tune:${i}"]`),
    rubberTool: (page) => page.locator('.write-tools [data-tool="rubber"]:visible, .write-bar [data-tool="rubber"]:visible').first(),
    // On the Write bar, or in its More where the bar has no room for it (layout.md 3.1).
    snapTools: (page) => reach(page, '[data-ia-snap]'),
    // Drags the note at row 4 by six steps to the right: on the grid it lands on.
    async snapDrag(page, alt) {
      const el = page.locator('[data-ia-view="simple-roll"] [data-ia-item="tune:1"]');
      const b = await el.boundingBox();
      const step = b.width / 2;
      await page.mouse.move(b.x + 4, b.y + b.height / 2);
      if (alt) await page.keyboard.down('Alt');
      await page.mouse.down();
      await page.mouse.move(b.x + 4 + step * 3, b.y + b.height / 2, { steps: 4 });
      await page.mouse.move(b.x + 4 + step * 6, b.y + b.height / 2, { steps: 4 });
      await page.mouse.up();
      if (alt) await page.keyboard.up('Alt');
      return page.evaluate(() => { const p = window.App.ui.app.store.state.song.patterns[0].parts.tune; return p.map((n) => n.row).sort((a, b) => a - b); });
    },
  },
  'song-blocks': {
    async open(page) {
      await ready(page);
      await page.evaluate(() => {
        const s = window.App.ui.app.store;
        const song = window.App.core.createSong({ rows: 16 });
        const base = song.patterns[0];
        song.patterns = [0, 1, 2].map((i) => { const p = JSON.parse(JSON.stringify(base)); p.name = 'B' + i; p.parts = { tune: [{ row: 0, length: 4, note: 72 + i }] }; return p; });
        song.positions = [0, 1, 2];
        s.setSong(song);
        s.set({ view: 'simple', stage: 'song' });
      });
      await expect(page.locator('[data-ia-view="song-blocks"] [data-ia-item="b2"]')).toBeVisible();
    },
    // A block chosen hears its start.
    hear: (page) => page.locator('[data-ia-view="song-blocks"] [data-ia-item="b1"]').click(),
  },
  'tracker': gridView('standard'),
  'pro-roll': {
    async open(page) {
      await ready(page);
      await page.evaluate(async (lay) => {
        const App = window.App, s = App.ui.app.store;
        const song = App.core.createSong({ rows: 32, speed: 6 });
        song.samples = [0, 1, 2].map((i) => Object.assign(JSON.parse(JSON.stringify(song.samples[0])), { name: 'S' + i })); window.App.core.storeInstruments(song);
        [0, 4, 8].forEach((r, i) => { song.patterns[0].channels['1A'][r] = { note: [72, 71, 69][i], sample: i === 1 ? 1 : 0 }; song.patterns[0].channels['1A'][r + 2] = { note: 'off' }; });
        s.setSong(song);
        await App.load('pro');
        s.set({ view: 'pro', stage: 'write', position: 0, row: 0, channel: 0, instrument: 0, picked: null, snap: 'step', displayMode: 'roll' });
        App.ui.chooseLayout(s, lay);
      }, 'standard');
      await expect(page.locator('[data-ia-view="pro-roll"] [data-ia-item="0:8"]')).toBeVisible();
    },
    // A click on an empty step adds a note there, heard with its sound.
    async hear(page) {
      const b = await page.locator('[data-ia-view="pro-roll"] [data-ia-item="0:8"]').boundingBox();
      const s = await page.locator('.proroll-step[data-row="12"]').boundingBox();
      await page.mouse.click(s.x + s.width / 2, b.y + b.height / 2);
      await expect(page.locator('[data-ia-view="pro-roll"] [data-ia-item="0:12"]')).toHaveCount(1);
    },
    // The note at row 4 plays sound 2: it becomes the sound in hand.
    pickup: {
      item: (page) => page.locator('[data-ia-view="pro-roll"] [data-ia-item="0:4"]'),
      took: async (page) => (await state(page, 'instrument')) === 1,
    },
    items: (page) => page.locator('[data-ia-view="pro-roll"] [data-ia-item^="0:"]').count(),
    item: (page, i) => page.locator(`[data-ia-view="pro-roll"] [data-ia-item="0:${i * 4}"]`),
    snapTools: (page) => page.locator('.toolbar [data-ia-snap]:visible').first(),
    snapTo: 12,
    // Drags the note at row 4 seven steps to the right: on the beat grid it lands two beats on, at row 12.
    async snapDrag(page) {
      const el = page.locator('[data-ia-view="pro-roll"] [data-ia-item="0:4"]');
      const b = await el.boundingBox();
      const a = await page.locator('.proroll-step[data-row="4"]').boundingBox();
      const c = await page.locator('.proroll-step[data-row="5"]').boundingBox();
      const step = c.x - a.x;
      await page.mouse.move(b.x + 4, b.y + b.height / 2);
      await page.mouse.down();
      await page.mouse.move(b.x + 4 + step * 3, b.y + b.height / 2, { steps: 4 });
      await page.mouse.move(b.x + 4 + step * 7, b.y + b.height / 2, { steps: 4 });
      await page.mouse.up();
      return page.evaluate(() => window.App.ui.app.store.state.song.patterns[0].channels['1A'].map((c, r) => (c && typeof c.note === 'number' ? r : -1)).filter((r) => r >= 0));
    },
  },
  'timeline-roll': {
    async open(page) {
      await ready(page);
      await page.evaluate(async (lay) => {
        const App = window.App, s = App.ui.app.store;
        const song = App.core.createSong({ rows: 32, speed: 6 });
        song.samples = [0, 1, 2].map((i) => Object.assign(JSON.parse(JSON.stringify(song.samples[0])), { name: 'S' + i })); window.App.core.storeInstruments(song);
        [0, 4, 8].forEach((r, i) => { song.patterns[0].channels['1A'][r] = { note: [72, 71, 69][i], sample: i === 1 ? 1 : 0 }; song.patterns[0].channels['1A'][r + 2] = { note: 'off' }; });
        s.setSong(song);
        await App.load('pro');
        s.set({ view: 'pro', stage: 'write', position: 0, row: 0, channel: 0, instrument: 0, picked: null, snap: 'step', displayMode: 'roll' });
        App.ui.chooseLayout(s, lay);
      }, 'timeline');
      await expect(page.locator('[data-ia-view="timeline-roll"] [data-ia-item="0:8"]')).toBeVisible();
    },
    // A click on an empty step adds a note there, heard with its sound.
    async hear(page) {
      const b = await page.locator('[data-ia-view="timeline-roll"] [data-ia-item="0:8"]').boundingBox();
      const s = await page.locator('.timeline-roll-step[data-row="12"]').boundingBox();
      await page.mouse.click(s.x + s.width / 2, b.y + b.height / 2);
      await expect(page.locator('[data-ia-view="timeline-roll"] [data-ia-item="0:12"]')).toHaveCount(1);
    },
    // The note at row 4 plays sound 2: it becomes the sound in hand.
    pickup: {
      item: (page) => page.locator('[data-ia-view="timeline-roll"] [data-ia-item="0:4"]'),
      took: async (page) => (await state(page, 'instrument')) === 1,
    },
    items: (page) => page.locator('[data-ia-view="timeline-roll"] [data-ia-item^="0:"]').count(),
    item: (page, i) => page.locator(`[data-ia-view="timeline-roll"] [data-ia-item="0:${i * 4}"]`),
    snapTools: (page) => page.locator('.toolbar [data-ia-snap]:visible').first(),
    snapTo: 12,
    // Drags the note at row 4 seven steps to the right: on the beat grid it lands two beats on, at row 12.
    async snapDrag(page) {
      const el = page.locator('[data-ia-view="timeline-roll"] [data-ia-item="0:4"]');
      const b = await el.boundingBox();
      const a = await page.locator('.timeline-roll-step[data-row="4"]').boundingBox();
      const c = await page.locator('.timeline-roll-step[data-row="5"]').boundingBox();
      const step = c.x - a.x;
      await page.mouse.move(b.x + 4, b.y + b.height / 2);
      await page.mouse.down();
      await page.mouse.move(b.x + 4 + step * 3, b.y + b.height / 2, { steps: 4 });
      await page.mouse.move(b.x + 4 + step * 7, b.y + b.height / 2, { steps: 4 });
      await page.mouse.up();
      return page.evaluate(() => window.App.ui.app.store.state.song.patterns[0].channels['1A'].map((c, r) => (c && typeof c.note === 'number' ? r : -1)).filter((r) => r >= 0));
    },
  },
  'classic': gridView('classic'),
  'drum-grid': {
    async open(page) {
      await ready(page);
      await page.evaluate(() => {
        const s = window.App.ui.app.store;
        const song = window.App.core.createSong({ rows: 32 });
        song.speed = 6;
        song.patterns[0].parts = { drums: [{ row: 0, drum: 'kick' }, { row: 4, drum: 'kick', level: 3 }, { row: 8, drum: 'kick' }] };
        s.setSong(song);
        s.set({ view: 'simple', stage: 'write', part: 'drums', tool: 'draw', snap: 'step', drumLevel: null });
      });
      await expect(page.locator('[data-ia-view="drum-grid"] [data-ia-item="kick:8"]')).toBeVisible();
    },
    // A click on an empty box ticks it.
    async hear(page) {
      await page.locator('.drum-box[data-drum="kick"][data-step="12"]').click();
      await expect(page.locator('[data-ia-view="drum-grid"] [data-ia-item="kick:12"]')).toHaveCount(1);
    },
    // The accented hit: its loudness goes with the hits to come.
    pickup: {
      item: (page) => page.locator('[data-ia-view="drum-grid"] [data-ia-item="kick:4"]'),
      async took(page) {
        if ((await state(page, 'drumLevel')) !== 3) return false;
        await page.locator('.drum-box[data-drum="kick"][data-step="14"]').click();
        return page.evaluate(() => (window.App.ui.app.store.state.song.patterns[0].parts.drums.filter((h) => h.row === 14)[0] || {}).level === 3);
      },
    },
    items: (page) => page.locator('[data-ia-view="drum-grid"] [data-ia-item^="kick:"]').count(),
    item: (page, i) => page.locator(`[data-ia-view="drum-grid"] [data-ia-item="kick:${i * 4}"]`),
    rubberTool: (page) => page.locator('.write-tools [data-tool="rubber"]:visible, .write-bar [data-tool="rubber"]:visible').first(),
    // On the Write bar, or in its More where the bar has no room for it (layout.md 3.1).
    snapTools: (page) => reach(page, '[data-ia-snap]'),
    snapTo: 12,
    // With the Select tool a press on the hit at step 4 chooses it and a drag moves it seven steps to the right
    // (on the beat grid: two beats, to step 12).
    async snapDrag(page) {
      await page.evaluate(() => window.App.ui.app.store.set({ tool: 'select' }));
      const el = page.locator('[data-ia-view="drum-grid"] [data-ia-item="kick:4"]');
      const b = await el.boundingBox();
      const next = await page.locator('.drum-box[data-drum="kick"][data-step="5"]').boundingBox();
      const step = next.x - b.x;
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
      await page.mouse.down();
      await page.mouse.move(b.x + b.width / 2 + step * 3, b.y + b.height / 2, { steps: 4 });
      await page.mouse.move(b.x + b.width / 2 + step * 7, b.y + b.height / 2, { steps: 4 });
      await page.mouse.up();
      return page.evaluate(() => window.App.ui.app.store.state.song.patterns[0].parts.drums.map((h) => h.row).sort((a, b) => a - b));
    },
  },
  'chord-row': {
    async open(page) {
      await ready(page);
      await page.evaluate(() => {
        const s = window.App.ui.app.store;
        const song = window.App.core.createSong({ rows: 48 });
        song.speed = 6;
        song.rowsPerBeat = 2;
        song.patterns[0].chords = [{ bar: 0, root: 0, quality: 'major' }, { bar: 2, root: 9, quality: 'minor' }, { bar: 4, root: 7, quality: 'major' }];
        s.setSong(song);
        s.set({ view: 'simple', stage: 'write', chordBar: 0, chordHalf: 0, backingOpen: true });
      });
      await expect(page.locator('[data-ia-view="chord-row"] [data-ia-item="bar2"]')).toBeVisible();
    },
    // A chord chosen is heard.
    hear: (page) => page.locator('[data-ia-view="chord-row"] [data-ia-item="bar2"]').click(),
  },
  'notation': scoreView('notation', { displayMode: 'notation' }, 'Notation'),
  'tab': scoreView('tab', { displayMode: 'tab' }, 'Tab'),
  'split': scoreView('split', { displayMode: 'split', splitTop: 'tracker', splitBottom: 'notation', linkSelection: true }, 'Notation'),
  'sound-editors': soundView(false),
  'sound-lanes': soundView(true),
  'sounds': {
    async open(page) {
      await ready(page);
      await page.evaluate(() => window.App.ui.app.store.set({ view: 'simple', stage: 'sounds', part: 'tune' }));
      await expect(page.locator('[data-ia-view="sounds"] .sound-card[data-ia-item]').nth(2)).toBeVisible();
    },
    // A sound picked is heard.
    hear: (page) => page.locator('[data-ia-view="sounds"] .sound-card[data-ia-item]').nth(2).click(),
  },
  'project-lists': {
    async open(page) {
      await ready(page);
      await page.evaluate(async () => {
        const App = window.App, s = App.ui.app.store;
        s.set({ view: 'pro' });
        const song = App.core.createSong({ rows: 16 });
        song.samples = [0, 1, 2].map((i) => Object.assign(JSON.parse(JSON.stringify(song.samples[0])), { name: 'S' + i })); window.App.core.storeInstruments(song);
        s.setSong(song);
        await App.load('pro');
        s.set({ panels: { left: 'docked' }, instrument: 0 });
      });
      await expect(page.locator('[data-ia-view="project-lists"] [data-ia-item="i2"]')).toBeVisible();
    },
    // A sound picked in the list is heard.
    hear: (page) => page.locator('[data-ia-view="project-lists"] [data-ia-item="i2"]').click(),
  },
};

// ---- the table is whole

test('the table has every view of the standard and every test', async () => {
  for (const [name, row] of Object.entries(TABLE)) {
    for (const k of TESTS) expect(row[k], `${name} ${k}`).toBeTruthy();
    if (Object.values(row).some((c) => c === 'has')) expect(VIEWS[name], `${name} is opened by this spec`).toBeTruthy();
  }
});

const isTouch = (info) => !!info.project.use.hasTouch;

// The Pro tool row folds what it has no room for into More (layout.md section 3), so these views are measured in a
// wide window where the tools they press are on the row; the folding itself is tested in toolbar-fold.spec.js.
test.beforeEach(async ({ page }, info) => {
  const proTools = info.titlePath.some((t) => /^(tracker|classic|pro-roll|timeline-roll|timeline-tracks)$/.test(t) || /Pro tool row/.test(t));
  if (proTools && !info.project.use.hasTouch) await page.setViewportSize({ width: 1920, height: 1080 });
});


const RUN = {
  async numbers(page, v) {
    const el = await v.number(page);
    await expect(el).toBeVisible();
    const kind = await el.getAttribute('type');
    const val = async () => Number(await el.inputValue());
    const set = (n) => el.evaluate((e, x) => { e.value = String(x); e.dispatchEvent(new window.Event('input', { bubbles: true })); e.dispatchEvent(new window.Event('change', { bubbles: true })); }, n);
    const lo = Number((await el.getAttribute('min')) || 0);
    await set(lo + 2);
    await el.focus();
    const b = await el.boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    // The wheel: one step; Shift: ten.
    await page.mouse.wheel(0, -100);
    await expect.poll(val, 'the wheel raises it one step').toBe(lo + 3);
    await page.mouse.wheel(0, 100);
    await expect.poll(val).toBe(lo + 2);
    await page.keyboard.down('Shift');
    await page.mouse.wheel(0, -100);
    await page.keyboard.up('Shift');
    await expect.poll(val, 'Shift+wheel: ten steps').toBe(lo + 12);
    // The arrows: one step; Page Up and Down: ten.
    await el.focus();
    await page.keyboard.press('ArrowDown');
    await expect.poll(val).toBe(lo + 11);
    await page.keyboard.press('PageDown');
    await expect.poll(val, 'Page Down: ten steps').toBe(lo + 1);
    await page.keyboard.press('PageUp');
    await expect.poll(val).toBe(lo + 11);
    if (kind === 'number') {
      // A drag up raises it.
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
      await page.mouse.down();
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2 - 24, { steps: 6 });
      await page.mouse.up();
      expect(await val(), 'a drag up raises it').toBeGreaterThan(lo + 11);
    }
    // A double click types a value: Enter takes it, Esc leaves it.
    await el.dblclick();
    const box = page.locator('.ia-number-type:visible, input[type="number"]:focus').first();
    await expect(box).toBeFocused();
    await box.fill(String(lo + 5));
    await page.keyboard.press('Enter');
    await expect.poll(val, 'Enter takes the typed value').toBe(lo + 5);
    if (kind !== 'number') {
      await el.dblclick();
      await page.locator('.ia-number-type:visible').fill(String(lo + 7));
      await page.keyboard.press('Escape');
      await expect(page.locator('.ia-number-type:visible')).toHaveCount(0);
      expect(await val(), 'Esc leaves it').toBe(lo + 5);
    }
    // Back to normal: the menu's row, and Ctrl+click.
    await el.click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Back to normal' }).click();
    await expect.poll(val, 'Back to normal').toBe(v.normal);
    await set(lo + 4);
    await el.click({ modifiers: ['Control'] });
    await expect.poll(val, 'Ctrl+click: back to normal').toBe(v.normal);
  },
  async hear(page, v) {
    await countSounds(page);
    await v.hear(page);
    await expect.poll(() => heard(page), 'the change is heard').toBeGreaterThan(0);
  },
  async pickup(page, v) {
    await v.pickup.item(page).click({ modifiers: ['Alt'] });
    await expect.poll(() => v.pickup.took(page), 'Alt+click takes what the item is made with').toBe(true);
  },
  async rubout(page, v) {
    const n = await v.items(page);
    await v.item(page, 1).dblclick();
    await expect.poll(() => v.items(page), 'a double click removes the item').toBe(n - 1);
  },
  async rubber(page, v) {
    const n = await v.items(page);
    await v.rubberTool(page).click();
    const a = await v.item(page, 0).boundingBox(), b = await v.item(page, 2).boundingBox();
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
    await page.mouse.down();
    // Across the three notes (each of a different pitch), passing over each.
    const c = await v.item(page, 1).boundingBox();
    await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2, { steps: 6 });
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 6 });
    await page.mouse.up();
    await expect.poll(() => v.items(page), 'the Rubber removes what it crosses').toBe(n - 3);
  },
  async snap(page, v) {
    // Found again each time: a copy in More is gone once More is put away for the drag.
    const snapBox = async () => (await v.snapTools(page)).getByRole('combobox', { name: 'Snap' });
    const box = await snapBox();
    await expect(box).toBeVisible();
    expect(await box.locator('option').allTextContents()).toEqual(['Step', 'Beat', 'Bar', 'Off']);
    await box.selectOption('beat');
    expect(await state(page, 'snap')).toBe('beat');
    await putAway(page);
    const rows = await v.snapDrag(page);
    for (const r of rows) expect(r % 4, 'the moved item lands on a beat').toBe(0);
    expect(rows).toContain(v.snapTo || 8);
    // Alt held: freely, step by step.
    await (await snapBox()).selectOption('off');
    expect(await state(page, 'snap')).toBe('off');
    await putAway(page);
  },
};

test.describe.configure({ timeout: 60000 });
for (const [name, row] of Object.entries(TABLE)) {
  test.describe(name, () => {
    for (const k of TESTS) {
      const cell = row[k];
      if (cell !== 'has') {
        test.skip(`${k}: ${cell.notYet ? 'not yet' : 'does not apply'}: ${(cell.notYet || cell.none)}`, () => {});
        continue;
      }
      test(`${k}`, async ({ page }, info) => {
        test.skip(isTouch(info), 'mouse and keys: desktop projects');
        await VIEWS[name].open(page);
        await RUN[k](page, VIEWS[name]);
      });
    }
  });
}

// No control that does nothing: the Pro tool row's Snap is hidden in the score views (notation, tab,
// Split); shown with the tracker, with the Pro roll and in the Timeline layout, whose notes move
// along its grid (8 December 2026).
test('the Pro tool row hides Snap in the score views, and shows it with the tracker and the Pro roll', async ({ page }) => {
  await VIEWS.notation.open(page);
  const snap = page.locator('.toolbar [data-ia-snap]');
  const phone = (await state(page, 'layoutClass')) === 'phone';
  const modes = phone ? ['notation', 'tab'] : ['notation', 'tab', 'split'];
  for (const mode of modes) {
    await page.evaluate((m) => window.App.ui.app.store.set({ displayMode: m }), mode);
    await expect(snap, mode).toBeHidden();
  }
  // With the tracker it is back (a phone's Pro screen has no tool row of its own).
  await page.evaluate(() => window.App.ui.app.store.set({ displayMode: 'tracker' }));
  // On the row, or in More where the row has no room for it (layout.md section 3).
  const offered = async () => {
    // On a tablet the inspector's drawer lies over the right of the row while it is open.
    if ((await state(page, 'layoutClass')) === 'tablet') await page.evaluate(() => window.App.ui.app.store.set({ panels: { right: 'collapsed' } }));
    await expect(await choice(page, '[data-ia-snap]')).toBeVisible();
    if (await page.locator('.pattern-tools').count()) await page.keyboard.press('Escape');
  };
  if (!phone) await offered();
  await page.evaluate(() => window.App.ui.app.store.set({ displayMode: 'roll' }));
  if (!phone) await offered();
});

// The Settings switch turns hearing off (1.9): a note placed is then not heard.
test('the Settings switch "Hear things as I place and change them" turns it off', async ({ page }, info) => {
  test.skip(isTouch(info), 'mouse: desktop projects');
  const v = VIEWS['simple-roll'];
  await v.open(page);
  await page.evaluate(() => window.App.ui.app.store.set({ hearAsYouGo: false }));
  await countSounds(page);
  await v.hear(page);
  await page.waitForTimeout(300);
  expect(await heard(page)).toBe(0);
  await page.evaluate(() => window.App.ui.app.store.set({ hearAsYouGo: true }));
});

// Every number box and slider in the app takes the wheel and Back to normal (1.8), wherever it is.
test('a number box elsewhere (the sound editor) takes the wheel and the arrows', async ({ page }, info) => {
  test.skip(isTouch(info), 'mouse and keys: desktop projects');
  await ready(page);
  await page.evaluate(async () => {
    const App = window.App, s = App.ui.app.store;
    s.set({ view: 'pro' });
    await App.load('pro');
    await App.load('instrument');
    s.set({ instrument: 0, stage: 'sound', library: false });
  });
  const box = page.locator('section.studio input[type="number"]:visible').first();
  await expect(box).toBeVisible();
  await box.evaluate((e) => { e.value = String(Number(e.min || 0) + 1); });
  const v0 = Number(await box.inputValue());
  await box.focus();
  const b = await box.boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.wheel(0, -100);
  await expect.poll(async () => Number(await box.inputValue())).toBe(v0 + Number((await box.getAttribute('step')) || 1));
});
