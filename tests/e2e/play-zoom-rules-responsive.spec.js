// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-002, UIX-015, EDT-008, EXP-014. The interaction standard, rules 1.6
// (not scrub) and 1.7 (docs/design/interaction.md; help text BM), as one table
// of rule by view: every view of the standard has a row, and each row says for
// each test either 'has' (the shared test below runs on it) or none(why) (it
// does not apply to the view, with why).
//
//   place     a click on the ruler (a row number in the tracker) sets the place;
//             while the song plays it carries on from there
//   here      "Play from here" on an item's menu plays the song from that item
//   this      "Play this" on a block, pattern or clip plays only it, round and round
//   choice    "Play the choice" plays only the chosen items' span, round and round
//   buttons   Zoom in and Zoom out in the tool row change the zoom along the time axis
//   wheel     Ctrl+wheel zooms at the pointer: the place under it stays still
//   fit       Ctrl+0 and Fit show the whole of what the view shows
//   to-choice Zoom to the choice fits the chosen item in the view
//   move      the middle button drags the view; Shift+wheel scrolls the other axis
//   pinch     two fingers apart zoom in (touch, Chromium's own touch route)
//
// New tests run in the desktop and sideways projects only (sideways only, 6
// December 2026). Mouse and key tests on desktop; buttons and pinch sideways.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { zoomChoice, reach, putAway } = require('../helpers/toolbar-choice.js');

const none = (why) => ({ none: why });
const TESTS = ['place', 'here', 'this', 'choice', 'buttons', 'wheel', 'fit', 'to-choice', 'move', 'pinch'];
const all = (v) => Object.fromEntries(TESTS.map((k) => [k, v]));
const NO_TIME = (what) => all(none(what + ': no time line and no zoom'));

const TABLE = {
  // The ruler: a click sets the place; its loop rows are on its menu (tested in loop-end.spec.js).
  'simple-roll': { ...all('has'), this: none('the roll shows one block: Play this is on the block in Song') },
  'song-blocks': { ...all('has'), place: none('Song has no ruler: a block\'s menu plays from it'), here: 'has' },
  // A row number is the ruler: a click sets the place. Zoom makes the rows taller or shorter.
  'tracker': { ...all('has'), this: none('a cell is no block: Play this is on the position of a pattern in the order list') },
  'classic': { ...all('has'), this: none('as the tracker') },
  // A position's menu plays it; a list of positions has no ruler and no zoom (a click shows the pattern).
  'order-list': {
    ...all(none('a list of positions: no time line to zoom')), place: none('a list of positions: a click shows that pattern; its menu plays from it'),
    here: 'has', this: 'has', choice: 'has',
  },
  // Its ruler of bars sets the place; the clips grow and shrink along the song.
  'timeline-tracks': all('has'),
  // In the Write stage under and over the roll: the roll's ruler sets the place for the stage, and their
  // boxes and chords keep a whole bar in view at a finger's size (UIX-002), so they have no zoom of their own.
  'drum-grid': {
    ...all(none('a bar of boxes at a finger size, the whole bar in view: no zoom of its own')),
    place: none('the ruler of the roll above sets the place for the Write stage'), this: none('a box is no block: Play this is on the block in Song'),
    here: 'has', choice: 'has',
  },
  'chord-row': {
    ...all(none('its chords fill their bars over the roll: no zoom of its own')),
    place: none('as the drum grid'), this: none('as the drum grid'),
    here: 'has', choice: 'has',
  },
  // A ruler of steps over the roll sets the place, and the notes grow and shrink along the block; a note's
  // menu plays from it, and the notes chosen play round and round (the shared roll editing, 8 December 2026).
  'pro-roll': {
    ...all('has'),
    this: none('the roll shows one block: Play this is on the position in the order list'),
  },
  'timeline-roll': {
    ...all('has'),
    this: none('the roll shows one block: Play this is on the clip above'),
  },
  // The bar numbers over the score are its ruler: a click sets the place. Zoom draws the score larger or
  // smaller (fewer or more bars to a line); the score scrolls down its lines.
  'notation': { ...all('has'), this: none('a note is no block: Play this is on the block in Song') },
  'tab': { ...all('has'), this: none('as notation') },
  // A score pane fits whole lines to its height (Split's own rule), so the zoom is in each mode's own view.
  'split': {
    ...all(none('a pane fits whole lines to its height: zoom is in the own view of the mode it shows')),
    place: 'has', here: 'has', choice: 'has', this: none('as notation'),
  },
  // Its ruler of positions sets the place; the boxes grow and shrink along the song.
  'arrange': { ...all('has'), pinch: 'has' },
  // A sound's own frames, not the song's time: the place and the Play rows do not apply (the sound is heard from
  // its keys and Test). Zoom widens the lanes along the frames; at 1 the whole sound is in view.
  'sound-editors': {
    ...all('has'),
    ...Object.fromEntries(['place', 'here', 'this', 'choice'].map((k) => [k, none('a sound\'s own frames, not the song: it is heard from its keys and Test')])),
    // A second finger cancels the pencil stroke and becomes a pinch zoom (D0k's ruling): the sound is
    // left as it was.
  },
  'sound-lanes': {
    ...all('has'),
    ...Object.fromEntries(['place', 'here', 'this', 'choice'].map((k) => [k, none('as the Draw view')])),
  },
  'sounds': NO_TIME('a list of sounds'),
  'project-lists': NO_TIME('a list'),
  'project-arpeggios': NO_TIME('a list'),
  'project-moves': NO_TIME('a list'),
  'mixer': NO_TIME('the mixer'),
};

// ---- opening the views

async function ready(page) {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.ui.app.store.set({ start: false }));
}
const state = (page, key) => page.evaluate((k) => window.App.ui.app.store.state[k], key);
const request = (page) => page.evaluate(() => { const r = window.App.ui.app.transport.request(); return r ? JSON.parse(JSON.stringify(r)) : null; });
const zoomOf = (page, name) => page.evaluate((n) => window.App.ui.interact.zoomOf(n).get(), name);
// The scroller's size and place along its time axis.
const scroller = (page, name) => page.evaluate((n) => {
  const el = document.querySelector(`[data-ia-zoomable="${n}"]`);
  const r = el.getBoundingClientRect();
  const z = window.App.ui.interact.zoomOf(n);
  const y = z.axis === 'y';
  return { size: y ? el.scrollHeight : el.scrollWidth, client: y ? el.clientHeight : el.clientWidth, pos: y ? el.scrollTop : el.scrollLeft, other: y ? el.scrollLeft : el.scrollTop, box: { x: r.x, y: r.y, width: r.width, height: r.height }, axis: z.axis };
}, name);
// A zoom button of a view's tool row: the one on the row, or its copy in the row's More where the row has folded the
// zoom group (layout.md 3; toolbar-choice.js). putAway() closes More again before the work area is used.
const zoomButton = (page, name, sel) => reach(page, `[data-ia-zoom="${name}"] ${sel}`);
const stop = (page) => page.evaluate(() => { const t = window.App.ui.app.transport; if (window.App.ui.app.store.state.playing) t.stop(); });

// Three blocks B0, B1, B2 of 16 rows; channel A has a note at rows 0, 4 and 8 of B0.
const blocksSong = (rows) => {
  const App = window.App;
  const song = App.core.createSong({ rows: rows || 16 });
  const base = song.patterns[0];
  song.patterns = [0, 1, 2].map((i) => { const p = JSON.parse(JSON.stringify(base)); p.name = 'B' + i; p.channels['1A'][0] = { note: 60 + i }; p.parts = { tune: [{ row: 0, length: 4, note: 72 + i }] }; return p; });
  [4, 8].forEach((r) => { song.patterns[0].channels['1A'][r] = { note: 64 }; });
  song.positions = [0, 1, 2];
  App.ui.app.store.setSong(song);
};
// rows: the tracker and Classic open a pattern of 64 rows, as a song's usually are, so the view has
// room to scroll and a zoom can keep the place under the pointer still.
async function openGrid(page, layout, rows) {
  await ready(page);
  await page.evaluate(blocksSong, rows || 16);
  await page.evaluate(async (layout) => {
    const App = window.App, s = App.ui.app.store;
    // The order list's panel docked on desktop; on a phone it would lie over the grid.
    s.set({ view: 'pro', panels: { left: s.state.layoutClass === 'desktop' ? 'docked' : 'collapsed' } });
    await App.load('pro');
    if (layout !== 'standard') App.ui.chooseLayout(s, layout);
    s.set({ editMode: false, row: 0, channel: 0, position: 0 });
  }, layout);
  await expect(page.getByRole('grid', { name: /pattern/i })).toBeVisible();
}

// Each view: open; ruler(page) -> { at: locator to click, want: { position, row } };
// item(page): an item; menuItem: the item whose menu is opened, its place (here) and span (this);
// choose(page): chooses items and gives the span they make.
// A 32-row block (two bars of 16 rows) with three eighth notes on channel A (C5, B4, A4 at rows 0, 4
// and 8), in a score mode.
// rows: as openGrid's; the tab view opens 64 rows (four bars), so its lines have room to scroll at every window width
// and a zoom can keep the place under the pointer still (at 1366 x 768 two bars still fit its wider view after a
// zoom, with 22 px to scroll where the place needed 37 [M: 23 December 2026]).
async function openScore(page, mode, last, rows) {
  await ready(page);
  await page.evaluate(async ([m, rows]) => {
    const App = window.App, s = App.ui.app.store;
    const song = App.core.createSong({ rows, speed: 6 });
    song.key = { fifths: 0, mode: 'major' };
    [0, 4, 8].forEach((r, i) => { song.patterns[0].channels['1A'][r] = { note: [72, 71, 69][i], sample: 0 }; song.patterns[0].channels['1A'][r + 2] = { note: 'off' }; });
    s.setSong(song);
    await App.load('pro');
    await App.load('notation');
    s.set(Object.assign({ view: 'pro', stage: 'write', position: 0, row: 0, channel: 0, editMode: false, entryValue: 'eighth', entryDot: false }, m));
  }, [mode, rows || 32]);
  await expect(page.locator(last)).toBeVisible();
}
// The chosen notes' span: the first chosen step to the last one sounding.
const scoreChoice = (name, ids) => async (page) => {
  await page.evaluate(([n, list]) => window.App.ui.interact.view(n).choose(list), [name, ids]);
  return { fromPosition: 0, fromRow: 0, toPosition: 0, toRow: 5 };
};

// A note's item is pressed on its head (the middle of a note's drawing can be empty paper), a fret on its number.
const VIEWS = {
  'simple-roll': {
    sideways: true,
    async open(page) {
      await ready(page);
      await page.evaluate(() => {
        const s = window.App.ui.app.store;
        s.set({ view: 'simple', stage: 'write' });
        const song = window.App.core.createSong({ rows: 32 });
        song.speed = 6;
        song.patterns[0].parts = { tune: [{ row: 0, length: 2, note: 72 }, { row: 4, length: 2, note: 71 }, { row: 8, length: 2, note: 69 }] };
        s.setSong(song);
      });
      await expect(page.getByRole('group', { name: 'Piano roll' })).toBeVisible();
    },
    ruler: (page) => ({ at: page.locator('.roll-ruler-step[data-step="6"]'), want: { position: 0, row: 6 } }),
    rulerMenu: ['Loop starts on this step', 'Loop ends after this step', 'Play from here'],
    item: (page) => page.locator('[data-ia-view="simple-roll"] [data-ia-item="tune:1"]'),
    here: { position: 0, row: 4 },
    async choose(page) {
      // Choosing is rule 1.1's (interaction-rules-responsive.spec.js): here the choice is handed over.
      await page.evaluate(() => window.App.ui.interact.view('simple-roll').choose(['tune:0', 'tune:1']));
      return { fromPosition: 0, fromRow: 0, toPosition: 0, toRow: 5 };
    },
  },
  'song-blocks': {
    sideways: true,
    async open(page) {
      await ready(page);
      await page.evaluate(blocksSong);
      await page.evaluate(() => window.App.ui.app.store.set({ view: 'simple', stage: 'song' }));
      await expect(page.locator('[data-ia-view="song-blocks"] [data-ia-item="b2"]')).toBeVisible();
    },
    item: (page) => page.locator('[data-ia-view="song-blocks"] [data-ia-item="b1"]'),
    here: { position: 1, row: 0 },
    this: { fromPosition: 1, fromRow: 0, toPosition: 1, toRow: 15 },
    async choose(page) {
      await page.locator('[data-ia-view="song-blocks"] [data-ia-item="b0"]').click();
      await page.locator('[data-ia-view="song-blocks"] [data-ia-item="b1"]').click({ modifiers: ['Shift'] });
      await page.evaluate(() => window.App.ui.app.store.set({ stage: 'song' }));
      return { fromPosition: 0, fromRow: 0, toPosition: 1, toRow: 15 };
    },
  },
  'drum-grid': {
    async open(page) {
      await ready(page);
      await page.evaluate(() => {
        const s = window.App.ui.app.store;
        s.setSong(window.App.core.createSong({ rows: 32 }));
        s.set({ view: 'simple', stage: 'write', part: 'drums' });
      });
      await expect(page.locator('.drum-box').first()).toBeVisible();
      // Two hits on the first drum's row, at steps 2 and 6.
      const row = page.locator('.drum-row').first();
      await row.locator('.drum-box').nth(2).click();
      await row.locator('.drum-box').nth(6).click();
      await expect.poll(() => page.evaluate(() => window.App.ui.interact.probe('drum-grid').items.length)).toBe(2);
      await page.keyboard.press('Escape');
    },
    item: (page) => page.locator('.drum-row').first().locator('.drum-box').nth(2),
    here: { position: 0, row: 2 },
    async choose(page) {
      await page.evaluate(() => { const ia = window.App.ui.interact; ia.view('drum-grid').choose(ia.probe('drum-grid').items.map((i) => i.id)); });
      return { fromPosition: 0, fromRow: 2, toPosition: 0, toRow: 6 };
    },
  },
  'chord-row': {
    async open(page) {
      await ready(page);
      await page.evaluate(() => {
        const s = window.App.ui.app.store;
        const song = window.App.core.createSong({ rows: 48 });
        song.rowsPerBeat = 2;
        song.patterns[0].chords = [{ bar: 0, root: 0, quality: 'major' }, { bar: 2, root: 9, quality: 'minor' }];
        s.setSong(song);
        s.set({ view: 'simple', stage: 'write', chordBar: 0, chordHalf: 0, backingOpen: true });
      });
      await expect.poll(() => page.evaluate(() => window.App.ui.interact.probe('chord-row').items.length)).toBe(2);
    },
    item: (page) => page.locator('[data-ia-view="chord-row"] [data-ia-item="bar0"]'),
    here: { position: 0, row: 0 },
    async choose(page) {
      await page.evaluate(() => window.App.ui.interact.view('chord-row').choose(['bar0', 'bar2']));
      const per = await page.evaluate(() => window.App.ui.rollModel.stepsPerBar(window.App.ui.app.store.state.song));
      return { fromPosition: 0, fromRow: 0, toPosition: 0, toRow: Math.min(47, 3 * per - 1) };
    },
  },
  'tracker': {
    sideways: true,
    open: (page) => openGrid(page, 'standard', 64),
    ruler: (page) => ({ at: page.locator('[data-ia-view="tracker"] .tracker-row[data-row="6"] .tracker-num'), want: { position: 0, row: 6 } }),
    item: (page) => page.locator('#cell-4-0'),
    here: { position: 0, row: 4 },
    async choose(page) {
      await page.locator('#cell-4-0 .f-note').click();
      await page.locator('#cell-8-0 .f-note').click({ modifiers: ['Shift'] });
      return { fromPosition: 0, fromRow: 4, toPosition: 0, toRow: 8 };
    },
  },
  'classic': {
    sideways: true,
    open: (page) => openGrid(page, 'classic', 64),
    ruler: (page) => ({ at: page.locator('[data-ia-view="classic"] .tracker-row[data-row="6"] .tracker-num'), want: { position: 0, row: 6 } }),
    item: (page) => page.locator('#cell-4-0'),
    here: { position: 0, row: 4 },
    async choose(page) { return VIEWS.tracker.choose(page); },
  },
  'order-list': {
    async open(page) {
      await openGrid(page, 'standard');
      if (!(await page.locator('.order-item').nth(2).isVisible())) test.skip(true, 'the order list is shown on desktop widths only');
    },
    item: (page) => page.locator('[data-ia-view="order-list"] [data-ia-item]').nth(1),
    here: { position: 1, row: 0 },
    this: { fromPosition: 1, fromRow: 0, toPosition: 1, toRow: 15 },
    async choose(page) {
      const items = page.locator('[data-ia-view="order-list"] [data-ia-item]');
      await items.nth(1).click();
      await items.nth(2).click({ modifiers: ['Shift'] });
      return { fromPosition: 1, fromRow: 0, toPosition: 2, toRow: 15 };
    },
  },
  'arrange': {
    sideways: true,
    async open(page) {
      await ready(page);
      await page.evaluate(blocksSong);
      await page.evaluate(async () => {
        const App = window.App, s = App.ui.app.store;
        s.set({ view: 'pro' });
        await App.load('pro');
        s.set({ stage: 'arrange', position: 0 });
      });
      await expect(page.locator('.lane[data-part="tune"] .lane-cell[data-position="2"]')).toBeVisible();
    },
    ruler: (page) => ({ at: page.locator('.lane-ruler .lane-pos[data-position="1"]'), want: { position: 1, row: 0 } }),
    item: (page) => page.locator('.lane[data-part="tune"] .lane-cell[data-position="1"]'),
    here: { position: 1, row: 0 },
    this: { fromPosition: 1, fromRow: 0, toPosition: 1, toRow: 15 },
    async choose(page) {
      await page.locator('.lane[data-part="tune"] .lane-cell[data-position="0"]').click();
      await page.locator('.lane[data-part="tune"] .lane-cell[data-position="1"]').click({ modifiers: ['Shift'] });
      return { fromPosition: 0, fromRow: 0, toPosition: 1, toRow: 15 };
    },
  },
  'notation': {
    sideways: true,
    open: (page) => openScore(page, { displayMode: 'notation' }, '[data-ia-view="notation"] [data-ia-item="A:8"]'),
    ruler: (page) => ({ at: page.locator('[data-ia-view="notation"] .score-bar[data-measure="1"]'), want: { position: 0, row: 16 } }),
    item: (page) => page.locator('[data-ia-view="notation"] [data-ia-item="A:4"] .vf-notehead').first(),
    here: { position: 0, row: 4 },
    choose: scoreChoice('notation', ['A:0', 'A:4']),
  },
  'tab': {
    sideways: true,
    open: (page) => openScore(page, { displayMode: 'tab' }, '[data-ia-view="tab"] [data-ia-item="A:8"]', 64),
    ruler: (page) => ({ at: page.locator('[data-ia-view="tab"] .score-bar[data-measure="1"]'), want: { position: 0, row: 16 } }),
    item: (page) => page.locator('[data-ia-view="tab"] [data-ia-item="A:4"] text').first(),
    here: { position: 0, row: 4 },
    choose: scoreChoice('tab', ['A:0', 'A:4']),
  },
  'split': {
    sideways: true,
    async open(page) {
      await ready(page);
      if (await page.evaluate(() => window.App.ui.app.store.state.layoutClass) === 'phone') test.skip(true, 'a phone has no Split view');
      await openScore(page, { displayMode: 'split', splitTop: 'tracker', splitBottom: 'notation', linkSelection: true }, '[data-ia-view="split"] [data-ia-item="A:8"]');
    },
    ruler: (page) => ({ at: page.locator('[data-ia-view="split"] .score-bar[data-measure="1"]'), want: { position: 0, row: 16 } }),
    item: (page) => page.locator('[data-ia-view="split"] [data-ia-item="A:4"] .vf-notehead').first(),
    here: { position: 0, row: 4 },
    choose: scoreChoice('split', ['A:0', 'A:4']),
  },
  // The Draw view of a sound of eight frames, the Select tool on (desktop).
  'sound-editors': {
    sideways: true,
    async open(page) {
      await ready(page);
      await page.evaluate(async () => {
        const App = window.App, s = App.ui.app.store;
        s.set({ view: 'pro' });
        await App.load('pro');
        await App.load('instrument');
        const song = App.core.createSong({ rows: 16 });
        const made = App.presets.instrumentChips.make('pluck');
        made.frames = [15, 13, 11, 9, 7, 5, 3, 1].map((v) => Object.assign(JSON.parse(JSON.stringify(made.frames[0])), { volume: v }));
        made.loop = 7;
        if (made.meta) delete made.meta.step;
        song.samples = [made]; window.App.core.storeInstruments(song);
        s.setSong(song);
        s.set({ instrument: 0, stage: 'sound', library: false });
      });
      await expect(page.locator('section.studio')).toBeVisible();
      const tool = page.locator('section.studio .studio-tool[data-tool="select"]');
      if (await tool.isVisible()) await tool.click();
      await expect(page.locator('[data-ia-view="sound-editors"] [data-ia-item="s7"]').first()).toBeVisible();
    },
    data: (page) => page.evaluate(() => JSON.stringify(window.App.ui.app.store.state.song.samples[0])),
    item: (page) => page.locator('[data-ia-view="sound-editors"] [data-ia-item="s3"]').first(),
    async choose(page) { await page.evaluate(() => window.App.ui.interact.view('sound-editors').choose(['s2', 's3'])); },
  },
  // The Lanes view of a lane sound whose volume lane has five steps.
  'sound-lanes': {
    sideways: true,
    async open(page) {
      await ready(page);
      await page.evaluate(async () => {
        const App = window.App, s = App.ui.app.store;
        s.set({ view: 'pro' });
        await App.load('pro');
        await App.load('instrument');
        const song = App.core.createSong({ rows: 16 });
        song.samples = [{ name: 'Lanes', lanes: {
          volume: { steps: [15, 13, 11, 9, 7].map((v) => ({ volume: v })), loop: 4 },
          switches: { steps: [{ tone: true }], hold: true },
          pitch: { steps: [0, 2, 4], loop: 0 },
        } }]; window.App.core.storeInstruments(song);
        s.setSong(song);
        s.set({ instrument: 0, stage: 'sound', library: false, move: null, moveFor: null });
      });
      await expect(page.locator('[data-ia-view="sound-lanes"] [data-ia-item="volume:4"]')).toBeVisible();
    },
    data: (page) => page.evaluate(() => JSON.stringify(window.App.ui.app.store.state.song.samples[0])),
    item: (page) => page.locator('[data-ia-view="sound-lanes"] [data-ia-item="volume:3"]'),
    async choose(page) { await page.evaluate(() => window.App.ui.interact.view('sound-lanes').choose(['volume:2', 'volume:3'])); },
  },
  // The Piano roll display mode of the Standard layout: channel A's notes of B0 at rows 0, 4 and 8.
  'pro-roll': {
    sideways: true,
    async open(page) {
      await openGrid(page, 'standard', 64);
      await page.evaluate(() => window.App.ui.app.store.set({ displayMode: 'roll' }));
      await expect(page.locator('.proroll-note[data-channel="0"][data-row="8"]')).toBeVisible();
    },
    ruler: (page) => ({ at: page.locator('.proroll-step[data-row="6"]'), want: { position: 0, row: 6 } }),
    item: (page) => page.locator('.proroll-note[data-channel="0"][data-row="4"]'),
    here: { position: 0, row: 4 },
    // Notes at rows 0 and 4 chosen: their span.
    choose: (page) => page.evaluate((n) => {
      const ia = window.App.ui.interact;
      ia.view(n).choose(['0:0', '0:4']);
      const p = ia.probe(n);
      const its = p.items.filter((x) => p.chosen.includes(x.id));
      return { fromPosition: 0, fromRow: 0, toPosition: 0, toRow: Math.max(...its.map((x) => x.t + x.len - 1)) };
    }, 'pro-roll'),
  },
  // The Timeline layout's roll under the tracks: the block at the cursor on channel A.
  'timeline-roll': {
    sideways: true,
    async open(page) {
      await VIEWS['timeline-tracks'].open(page);
      if (await page.evaluate(() => window.App.ui.app.store.state.layoutClass) === 'phone') test.skip(true, 'the Timeline layout has no phone board: on a sideways phone its roll lies below the screen');
      await expect(page.locator('.timeline-roll-note[data-row="8"]')).toBeVisible();
    },
    ruler: (page) => ({ at: page.locator('.timeline-roll-step[data-row="6"]'), want: { position: 0, row: 6 } }),
    item: (page) => page.locator('.timeline-roll-note[data-row="4"]'),
    here: { position: 0, row: 4 },
    // Notes at rows 0 and 4 chosen: their span.
    choose: (page) => page.evaluate((n) => {
      const ia = window.App.ui.interact;
      ia.view(n).choose(['0:0', '0:4']);
      const p = ia.probe(n);
      const its = p.items.filter((x) => p.chosen.includes(x.id));
      return { fromPosition: 0, fromRow: 0, toPosition: 0, toRow: Math.max(...its.map((x) => x.t + x.len - 1)) };
    }, 'timeline-roll'),
  },
  'timeline-tracks': {
    sideways: true,
    async open(page) {
      await ready(page);
      await page.evaluate(blocksSong, 64);
      await page.evaluate(async () => {
        const App = window.App, s = App.ui.app.store;
        s.set({ view: 'pro' });
        await App.load('pro');
        App.ui.chooseLayout(s, 'timeline');
      });
      await expect(page.locator('[data-ia-view="timeline-tracks"] [data-ia-item="b1"]')).toBeVisible();
    },
    ruler: (page) => ({ at: page.locator('.timeline-ruler'), atPosition: 1, want: { position: 1 } }),
    item: (page) => page.locator('[data-ia-view="timeline-tracks"] [data-ia-item="b1"]'),
    here: { position: 1, row: 0 },
    this: { fromPosition: 1, fromRow: 0, toPosition: 1, toRow: 63 },
    async choose(page) {
      await page.locator('[data-ia-view="timeline-tracks"] [data-ia-item="b0"]').click({ position: { x: 8, y: 8 } });
      await page.locator('[data-ia-view="timeline-tracks"] [data-ia-item="b1"]').click({ position: { x: 8, y: 8 }, modifiers: ['Shift'] });
      return { fromPosition: 0, fromRow: 0, toPosition: 1, toRow: 63 };
    },
  },
};

// ---- the table is whole: every view of the standard, every test

test('the table has every view of the standard and every test', async () => {
  for (const [name, row] of Object.entries(TABLE)) {
    for (const k of TESTS) expect(row[k], `${name} ${k}`).toBeTruthy();
    if (Object.values(row).some((c) => c === 'has')) expect(VIEWS[name], `${name} is opened by this spec`).toBeTruthy();
  }
});

// ---- the shared tests

const isTouch = (info) => !!info.project.use.hasTouch;

// The Pro tool row folds what it has no room for into More (layout.md section 3), so these views are measured in a
// wide window where the tools they press are on the row; the folding itself is tested in toolbar-fold.spec.js.
test.beforeEach(async ({ page }, info) => {
  const proTools = info.titlePath.some((t) => /^(tracker|classic|pro-roll|timeline-roll|timeline-tracks)$/.test(t) || /Pro tool row/.test(t));
  if (proTools && !info.project.use.hasTouch) await page.setViewportSize({ width: 1920, height: 1080 });
});


async function openMenu(page, v) {
  const el = v.item(page);
  await el.click({ button: 'right' });
  await expect(page.getByRole('menu')).toBeVisible();
}

const RUN = {
  // A click on the ruler sets the place; while playing, the song carries on from there.
  async place(page, v) {
    const r = v.ruler(page);
    const click = async () => {
      if (r.atPosition !== undefined) {
        const box = await r.at.boundingBox();
        const x = await page.evaluate((p) => { const z = window.App.ui.interact.zoomOf('timeline-tracks'); return z.placeX(p); }, r.atPosition);
        await page.mouse.click(box.x + x + 2, box.y + box.height / 2);
      } else await r.at.click();
    };
    await click();
    for (const [k, want] of Object.entries(r.want)) expect(await state(page, k), k).toBe(want);
    expect(await state(page, 'playing')).toBe(false);
    await page.evaluate(() => { const s = window.App.ui.app.store; s.set({ position: 0, row: 0 }); return window.App.ui.app.transport.play(); });
    await expect.poll(() => state(page, 'playing')).toBe(true);
    await click();
    await expect.poll(async () => { const q = await request(page); return q && q.what === 'song' && q.position === r.want.position && (r.want.row === undefined || q.row === r.want.row); }).toBe(true);
    await stop(page);
  },
  async here(page, v) {
    await openMenu(page, v);
    await page.getByRole('menuitem', { name: 'Play from here' }).click();
    await expect.poll(async () => { const q = await request(page); return q && q.what === 'song' ? [q.position, q.row] : null; }).toEqual([v.here.position, v.here.row]);
    await stop(page);
  },
  async this(page, v) {
    await openMenu(page, v);
    await page.getByRole('menuitem', { name: 'Play this' }).click();
    await expect.poll(async () => { const q = await request(page); return q && q.what === 'span' ? { fromPosition: q.fromPosition, fromRow: q.fromRow, toPosition: q.toPosition, toRow: q.toRow, loop: q.loop } : null; }).toEqual({ ...v.this, loop: true });
    await stop(page);
  },
  async choice(page, v) {
    const want = await v.choose(page);
    await v.item(page).click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Play the choice' }).click();
    await expect.poll(async () => { const q = await request(page); return q && q.what === 'span' ? { fromPosition: q.fromPosition, fromRow: q.fromRow, toPosition: q.toPosition, toRow: q.toRow, loop: q.loop } : null; }).toEqual({ ...want, loop: true });
    await stop(page);
  },
  async buttons(page, v, name, info) {
    const tools = page.locator(`[data-ia-zoom="${name}"]`);
    const press = (sel) => (isTouch(info) ? tools.locator(sel).tap() : tools.locator(sel).click());
    const z0 = await zoomOf(page, name);
    const y = (await scroller(page, name)).axis === 'y';
    const along = async () => { const r = await v.item(page).boundingBox(); return y ? r.height : r.width; };
    const w0 = await along();
    await press('.ia-zoom-in');
    await press('.ia-zoom-in');
    const a = await along();
    expect(await zoomOf(page, name)).toBeGreaterThan(z0);
    expect(a, 'Zoom in makes an item longer along the time axis').toBeGreaterThan(w0);
    await press('.ia-zoom-out');
    expect(await along(), 'Zoom out makes it shorter').toBeLessThan(a);
    if (isTouch(info)) {
      for (const sel of ['.ia-zoom-in', '.ia-zoom-out', '.ia-fit']) {
        const box = await tools.locator(sel).boundingBox();
        expect(Math.min(box.width, box.height), `${sel} is a touch target`).toBeGreaterThanOrEqual(43.5);
      }
    }
  },
  async wheel(page, v, name) {
    const el = v.item(page);
    await el.scrollIntoViewIfNeeded();
    const before = await el.boundingBox();
    const s0 = await scroller(page, name);
    const y = s0.axis === 'y';
    const at = { x: before.x + before.width / 2, y: before.y + before.height / 2 };
    await page.mouse.move(at.x, at.y);
    await page.keyboard.down('Control');
    await page.mouse.wheel(0, -100);
    await page.keyboard.up('Control');
    // While the view draws again at the new zoom the item may have no box for a moment (Firefox): read as not grown yet, so the poll looks again.
    await expect.poll(async () => { const r = await el.boundingBox(); return r ? (y ? r.height : r.width) : 0; }).toBeGreaterThan(y ? before.height : before.width);
    expect((await scroller(page, name)).size).toBeGreaterThanOrEqual(s0.size);
    const after = await el.boundingBox();
    // The place under the pointer stays still: the item's middle stays within a few px of it, or
    // the item grew around it.
    const lo = y ? after.y : after.x, hi = y ? after.y + after.height : after.x + after.width, p = y ? at.y : at.x;
    expect(lo - 3, 'the item is still under the pointer').toBeLessThanOrEqual(p);
    expect(hi + 3).toBeGreaterThanOrEqual(p);
    expect(page.viewportSize().width, 'the page itself did not zoom').toBe(await page.evaluate(() => window.innerWidth));
  },
  async fit(page, v, name) {
    for (let i = 0; i < 8; i++) await (await zoomButton(page, name, '.ia-zoom-in')).click();
    await putAway(page);
    expect((await scroller(page, name)).size).toBeGreaterThan((await scroller(page, name)).client + 4);
    // The item's menu makes the view the one the keys act on: pressed on the part of the item in view (a
    // note's head drawn four times larger can be taller than the score's view).
    await v.item(page).scrollIntoViewIfNeeded();
    const ib = await v.item(page).boundingBox(), sb = (await scroller(page, name)).box;
    const y0 = Math.max(ib.y, sb.y), y1 = Math.min(ib.y + ib.height, sb.y + sb.height);
    const x0 = Math.max(ib.x, sb.x), x1 = Math.min(ib.x + ib.width, sb.x + sb.width);
    await page.mouse.click((x0 + x1) / 2, (y0 + y1) / 2, { button: 'right' });
    await page.keyboard.press('Escape');
    await page.keyboard.press('Control+0');
    await expect.poll(async () => { const s = await scroller(page, name); return s.size <= s.client + 2; }, 'Ctrl+0 fits the whole block').toBe(true);
    for (let i = 0; i < 3; i++) await (await zoomButton(page, name, '.ia-zoom-in')).click();
    await (await zoomButton(page, name, '.ia-fit')).click();
    await putAway(page);
    await expect.poll(async () => { const s = await scroller(page, name); return s.size <= s.client + 2; }, 'Fit fits the whole block').toBe(true);
  },
  async 'to-choice'(page, v, name) {
    await page.keyboard.press('Escape');
    if (v.choose) await v.choose(page); else await v.item(page).click();
    // It is the first item the Pro tool row folds, so it may be in More (toolbar-choice.js).
    const btn = name === 'timeline-tracks' ? page.locator(`[data-ia-zoom="${name}"] .ia-zoom-choice`) : await zoomChoice(page, name);
    // The Timeline tracks have no button of their own (their tool row leaves it out): the View menu's
    // "Zoom to the choice" acts on the view in use. The other views press their button.
    const viaMenu = name === 'timeline-tracks';
    const openView = async () => {
      await page.locator('.menubar').getByRole('button', { name: 'View', exact: true }).click();
      return page.getByRole('menuitem', { name: 'Zoom to the choice' });
    };
    if (viaMenu) {
      const off = await openView();
      await expect(off, 'Zoom to the choice is on with a choice').toBeEnabled();
      await page.keyboard.press('Escape');
    } else await expect(btn).toBeEnabled();
    const z0 = await zoomOf(page, name);
    if (viaMenu) await (await openView()).click(); else await btn.click();
    expect(await zoomOf(page, name)).toBeGreaterThan(z0);
    const s = await scroller(page, name);
    const b = await v.item(page).boundingBox();
    const lo = s.axis === 'y' ? b.y : b.x, hi = s.axis === 'y' ? b.y + b.height : b.x + b.width;
    const vlo = s.axis === 'y' ? s.box.y : s.box.x, vhi = vlo + (s.axis === 'y' ? s.box.height : s.box.width);
    expect(lo, 'the chosen item is in view').toBeGreaterThanOrEqual(vlo - 1);
    expect(hi).toBeLessThanOrEqual(vhi + 1);
  },
  async move(page, v, name) {
    for (let i = 0; i < 8; i++) await (await zoomButton(page, name, '.ia-zoom-in')).click();
    await putAway(page);
    const s0 = await scroller(page, name);
    const y = s0.axis === 'y';
    const mid = { x: s0.box.x + s0.box.width / 2, y: s0.box.y + s0.box.height / 2 };
    // Back to the start, then the middle button drags the view along its time axis.
    await page.evaluate((n) => { const el = document.querySelector(`[data-ia-zoomable="${n}"]`); el.scrollLeft = 0; el.scrollTop = 0; }, name);
    await page.mouse.move(mid.x, mid.y);
    await page.mouse.down({ button: 'middle' });
    await page.mouse.move(mid.x - (y ? 0 : 120), mid.y - (y ? 120 : 0), { steps: 6 });
    await page.mouse.up({ button: 'middle' });
    const s1 = await scroller(page, name);
    expect(s1.pos, 'the middle button moved the view').toBeGreaterThan(60);
    // Shift+wheel: sideways.
    const left0 = await page.evaluate((n) => document.querySelector(`[data-ia-zoomable="${n}"]`).scrollLeft, name);
    await page.evaluate((n) => { document.querySelector(`[data-ia-zoomable="${n}"]`).scrollLeft = 0; }, name);
    // Where the wheel already runs along the song (Song, the Timeline), a plain wheel scrolls sideways.
    const wheelAlong = await page.evaluate((n) => window.App.ui.interact.zoomOf(n).wheel === 'x', name);
    if (!wheelAlong) await page.keyboard.down('Shift');
    await page.mouse.wheel(0, 100);
    if (!wheelAlong) await page.keyboard.up('Shift');
    const sw = await page.evaluate((n) => { const el = document.querySelector(`[data-ia-zoomable="${n}"]`); return { left: el.scrollLeft, room: el.scrollWidth - el.clientWidth }; }, name);
    if (sw.room > 0) await expect.poll(() => page.evaluate((n) => document.querySelector(`[data-ia-zoomable="${n}"]`).scrollLeft, name), 'Shift+wheel (a plain wheel where it runs along the song) scrolls sideways').toBeGreaterThan(0);
    expect(left0).toBeGreaterThanOrEqual(0);
  },
  async pinch(page, v, name) {
    const client = await page.context().newCDPSession(page);
    const send = (type, pts) => client.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: Math.round(p.x), y: Math.round(p.y), id: i })) });
    const s0 = await scroller(page, name);
    const z0 = await zoomOf(page, name);
    // Where a finger draws (the sound views' pencil), the second finger cancels the stroke: nothing is written.
    const before = v.data ? await v.data(page) : null;
    const c = { x: s0.box.x + s0.box.width / 2, y: s0.box.y + s0.box.height / 2 };
    const y = s0.axis === 'y';
    const pts = (d) => [{ x: c.x - (y ? 0 : d), y: c.y - (y ? d : 0) }, { x: c.x + (y ? 0 : d), y: c.y + (y ? d : 0) }];
    await send('touchStart', pts(30));
    for (let d = 40; d <= 110; d += 10) await send('touchMove', pts(d));
    await send('touchEnd', []);
    await expect.poll(() => zoomOf(page, name), 'a pinch zooms in').toBeGreaterThan(z0 * 1.3);
    if (v.data) expect(await v.data(page), 'the pinch wrote nothing').toBe(before);
  },
};

// Which projects run which test.
const WHERE = {
  place: 'both', here: 'desktop', this: 'desktop', choice: 'desktop', buttons: 'both', wheel: 'desktop',
  fit: 'desktop', 'to-choice': 'desktop', move: 'desktop', pinch: 'touch',
};

test.describe.configure({ timeout: 60000 });
for (const [name, row] of Object.entries(TABLE)) {
  test.describe(name, () => {
    for (const k of TESTS) {
      const cell = row[k];
      if (cell !== 'has') {
        test.skip(`${k}: does not apply: ${cell.none}`, () => {});
        continue;
      }
      test(`${k}`, async ({ page, browserName }, info) => {
        const touch = isTouch(info);
        if (WHERE[k] === 'desktop') test.skip(touch, 'mouse and keys: desktop projects');
        if (WHERE[k] === 'touch') test.skip(!touch || browserName !== 'chromium', 'touch: Chromium sideways projects');
        if (touch) test.skip(!VIEWS[name].sideways, 'this view is not on a touch screen\'s tests');
        const v = VIEWS[name];
        await v.open(page);
        if (k === 'place' && touch) {
          // A tap is a click: the ruler sets the place.
          const r = v.ruler(page);
          if (r.atPosition !== undefined) test.skip(true, 'the Timeline ruler is tested with the mouse');
          // The phone's music page has the time strip where the bar ruler was (board phone-201): a tap on it sets the place.
          if (name === 'simple-roll' && await page.evaluate(() => window.App.ui.app.store.state.layoutClass) === 'phone') {
            const strip = page.locator('.write-host .timebar-in:visible').first();
            await expect(strip).toBeVisible();
            const sb = await strip.boundingBox();
            await page.touchscreen.tap(sb.x + sb.width * 0.4, sb.y + sb.height / 2);
            await expect.poll(() => state(page, 'row')).toBeGreaterThan(0);
            return;
          }
          // Held sideways the ruler follows the desktop's rule (7 December 2026): a tap sets the place.
          await expect(r.at).toBeVisible();
          const b = await r.at.boundingBox();
          // The roll's ruler is a finger's height (UIX-002); a row number is its row's height.
          // On a phone the ruler over the roll is 16 px (board phone-22: the roll keeps 6 note rows); its steps
          // are 44 px wide (as phone.spec.js has it).
          const phoneRuler = await page.evaluate(() => window.App.ui.app.store.state.layoutClass) === 'phone' && await r.at.evaluate((el) => !!el.closest('.roll-ruler'));
          if (v.rulerMenu && phoneRuler) {
            expect(b.width, 'a ruler step is a finger wide (UIX-002)').toBeGreaterThanOrEqual(43.5);
            expect(b.height, 'the phone ruler is 16 px (board phone-22)').toBeGreaterThanOrEqual(15.5);
          } else if (v.rulerMenu) expect(b.height, 'the ruler is a finger height (UIX-002)').toBeGreaterThanOrEqual(43.5);
          await r.at.tap();
          for (const [key, want] of Object.entries(r.want)) expect(await state(page, key), key).toBe(want);
          // A long press opens the ruler's menu: loop start and end, Play from here.
          if (v.rulerMenu && browserName === 'chromium') {
            const client = await page.context().newCDPSession(page);
            const pt = [{ x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2) }];
            await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt });
            await page.waitForTimeout(800);
            try {
              await expect(page.getByRole('menu')).toBeVisible();
              for (const row of v.rulerMenu) await expect(page.getByRole('menuitem', { name: row })).toBeVisible();
            } finally { await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
            await page.getByRole('menuitem', { name: v.rulerMenu[1] }).tap();
            await expect(r.at).toHaveClass(/loop-end/);
          }
          return;
        }
        if (k === 'buttons' && !(await page.locator(`[data-ia-zoom="${name}"]`).isVisible())) test.skip(true, 'this view is not shown at this size');
        await RUN[k](page, v, name, info);
      });
    }
  });
}

// Shift+Space plays from the cursor, and Stop pressed again goes back to the start (1.6).
test('Shift+Space plays from the cursor; Stop pressed again goes back to the start', async ({ page }, info) => {
  test.skip(isTouch(info), 'keys: desktop projects');
  await VIEWS['song-blocks'].open(page);
  await page.evaluate(() => window.App.ui.app.store.set({ position: 1, row: 4 }));
  await page.keyboard.press('Shift+Space');
  await expect.poll(async () => { const q = await request(page); return q ? [q.what, q.position, q.row] : null; }).toEqual(['song', 1, 4]);
  await page.evaluate(() => window.App.ui.app.transport.stop());
  await page.evaluate(() => window.App.ui.app.transport.stop());
  expect([await state(page, 'position'), await state(page, 'row')]).toEqual([0, 0]);
});

// Fit pressed again shows the whole song only where the view can: elsewhere the hover help greys that
// sentence, so no hint promises a press that does nothing (7 December 2026).
test('Fit\'s hover help greys "press again" where the view cannot show the whole song', async ({ page }, info) => {
  test.skip(isTouch(info), 'hover: desktop projects');
  await VIEWS['simple-roll'].open(page);
  const fit = await zoomButton(page, 'simple-roll', '.ia-fit');
  await expect(fit).toHaveAttribute('data-again', 'none');
  await fit.hover();
  await expect(page.getByRole('tooltip').locator('.help-off')).toHaveText(/again/);
});
