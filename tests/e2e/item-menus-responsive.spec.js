// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-002, UIX-003, UIX-019, EDT-009. The interaction standard, rule 1.5
// and section 2 (docs/design/interaction.md; help text BM): every item's own
// menu and its double click, as one table of rule by view. Every view of the
// standard has a row; each row says for each of the four ways either 'has'
// (the shared tests below run on it) or notYet(why). A view that registers
// with the shared layer (src/ui/interact.js) without a row here fails
// tests/unit/ui/interact.test.js, so a new view cannot skip the rule.
//
//   menu      a right click on an item opens its own menu, in section 2's
//             order: its own actions, Play, Cut / Copy / Paste / Duplicate /
//             Delete (the Edit menu's commands), "What is this?" last; the
//             browser's own menu stays away
//   double    a double click does the item's main action (section 2's column)
//   long      a touch long press opens the same menu, and no help sheet
//   key       the Menu key and Shift+F10 open it from the keyboard
//
// Desktop projects run menu, double and key; touch projects run long.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { openArpSteps, openSfx, openSongsList } = require('../helpers/edit-views.js');

const notYet = (why) => ({ notYet: why });
const WAYS = ['menu', 'double', 'long', 'key'];

const TABLE = {
  'simple-roll': { item: 'note', menu: 'has', double: 'has', long: 'has', key: 'has' },
  'drum-grid': { item: 'box', menu: 'has', double: 'has', long: 'has', key: 'has' },
  'chord-row': { item: 'chord', menu: 'has', double: 'has', long: 'has', key: 'has' },
  'song-blocks': { item: 'block', menu: 'has', double: 'has', long: 'has', key: 'has' },
  // One part of one block: Cut, Copy, Paste and Clear this part in this block (the Edit rows; Sound, Mute and Solo
  // are not built yet). A click already opens the part in Write, so a double click does the same.
  'song-parts': { item: 'part bar', menu: 'has', double: 'has', long: 'has', key: 'has' },
  // The library's cards: Hear an example, Keep in My sounds, Favourite (Play it yourself, Rename, Change
  // category, Export and Remove are on the cards of My sounds, whose menu is its own).
  'sounds': { item: 'sound', menu: 'has', double: 'has', long: 'has', key: 'has' },
  // The user's own sounds: Use for the part, Rename (own sounds), Save this sound, Save as a WAV, then the Edit rows
  // (Delete is its Remove, which asks first) and "What is this?". The More button of a Pro row opens the same menu.
  'my-sounds': { item: 'sound', menu: 'has', double: 'has', long: 'has', key: 'has' },
  'tracker': { item: 'cell', menu: 'has', double: 'has', long: 'has', key: 'has' },
  'classic': { item: 'cell', menu: 'has', double: 'has', long: 'has', key: 'has' },
  // A note: Shorter, Longer, Use this sound for new notes, Effect, Sound and ornament, then Play, the Edit
  // rows, "What is this?" (as the Simple roll, plus the Pro rows).
  'pro-roll': { item: 'note', menu: 'has', double: 'has', long: 'has', key: 'has' },
  // A note: Length (the five values), Dot, Tie, Octave up and down (Tab adds the strings it can be played
  // on), then Play, the Edit rows, "What is this?". Chord name is hidden until built (menus.md).
  'notation': { item: 'note', menu: 'has', double: 'has', long: 'has', key: 'has' },
  'tab': { item: 'note', menu: 'has', double: 'has', long: 'has', key: 'has' },
  // The score pane's notes (as notation); the grid pane's cells are the tracker's own row.
  'split': { item: 'note in the score pane', menu: 'has', double: 'has', long: 'has', key: 'has' },
  'order-list': { item: 'position', menu: 'has', double: 'has', long: notYet('the order list is shown on desktop widths only'), key: 'has' },
  'timeline-tracks': { item: 'clip', menu: 'has', double: 'has', long: 'has', key: 'has' },
  // A note: as the Pro roll's (the shared roll editing).
  'timeline-roll': { item: 'note', menu: 'has', double: 'has', long: 'has', key: 'has' },
  'arrange': { item: 'box', menu: 'has', double: 'has', long: 'has', key: 'has' },
  // The instruments list: Rename (in its editor), then the Edit rows (Copy, Paste, Duplicate; Cut and
  // Delete wait for renumbering, see the rule table).
  'project-lists': { item: 'instrument', menu: 'has', double: 'has', long: 'has', key: 'has' },
  // The arpeggios and moves lists: Rename (in their editors), then the Edit rows, as the instruments list.
  'project-arpeggios': { item: 'arpeggio', menu: 'has', double: 'has', long: 'has', key: 'has' },
  'project-moves': { item: 'move', menu: 'has', double: 'has', long: 'has', key: 'has' },
  'mixer': {
    item: 'strip', menu: notYet('Back to normal and Show this channel are commands of job 4 (1.8)'),
    double: notYet('as menu'), long: notYet('as menu'), key: notYet('as menu'),
  },
  // The bars of the Draw view: Loop starts here, then the Edit rows (Back to normal, Copy lane, Paste
  // lane, Hold here and the straight line are commands of job 4, 1.8 and 1.11: hidden until built).
  'sound-editors': { item: 'step', menu: 'has', double: 'has', long: 'has', key: 'has' },
  // The steps of the Lanes view and the move editor: Loop starts here, then the Edit rows; a double click puts
  // the keyboard in the lane's text.
  'sound-lanes': { item: 'step', menu: 'has', double: 'has', long: 'has', key: 'has' },
  // The Arpeggio Builder's steps and the sound effects designer's frames: the Edit rows on the run chosen.
  'arp-steps': { item: 'step', menu: 'has', double: notYet('a click sets a note, so a double click sets and clears it: a step has no main action of its own (section 2 names none)'), long: 'has', key: 'has' },
  'sfx-lanes': { item: 'frame', menu: 'has', double: notYet('a press draws, so a double click draws twice: a frame has no main action of its own (section 2 names none)'), long: 'has', key: 'has' },
  'sfx-list': { item: 'effect', menu: 'has', double: 'has', long: 'has', key: 'has' },
  'songs-list': { item: 'song', menu: 'has', double: 'has', long: 'has', key: 'has' },
};
// end of TABLE

// ---- how each view is opened, and its item

async function ready(page) {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.ui.app.store.set({ start: false }));
}
const state = (page, key) => page.evaluate((k) => window.App.ui.app.store.state[k], key);
const probe = (page, name) => page.evaluate((n) => JSON.parse(JSON.stringify(window.App.ui.interact.probe(n))), name);
const count = async (page, name) => (await probe(page, name)).items.length;

async function openGrid(page, layout) {
  await ready(page);
  await page.evaluate(async (layout) => {
    const App = window.App, s = App.ui.app.store;
    s.set({ view: 'pro' });
    const song = App.core.createSong({ rows: 16 });
    song.patterns[0].channels['1A'][0] = { note: 60 };
    song.patterns[0].channels['1A'][4] = { note: 64 };
    song.patterns[0].channels['1A'][8] = { note: 67 };
    s.setSong(song);
    await App.load('pro');
    if (layout !== 'standard') App.ui.chooseLayout(s, layout);
    s.set({ editMode: true, row: 0, channel: 0 });
  }, layout);
  await expect(page.getByRole('grid', { name: /pattern/i })).toBeVisible();
}

// Puts a song of three blocks (B0, B1, B2) in the store.
const blocksSong = () => {
  const App = window.App;
  const song = App.core.createSong({ rows: 16 });
  const base = song.patterns[0];
  song.patterns = [0, 1, 2].map((i) => { const p = JSON.parse(JSON.stringify(base)); p.name = 'B' + i; p.channels['1A'][0] = { note: 60 + i }; p.parts = { tune: [{ row: 0, length: 4, note: 72 + i }] }; return p; });
  song.positions = [0, 1, 2];
  App.ui.app.store.setSong(song);
};

// The project panel's lists: three instruments, three arpeggios (after ornament 0) and three moves.
async function openProjectList(page, section, last) {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(async () => {
    const App = window.App, s = App.ui.app.store;
    s.set({ start: false, view: 'pro' });
    const song = App.core.createSong({ rows: 16 });
    song.samples = [0, 1, 2].map((i) => Object.assign(JSON.parse(JSON.stringify(song.samples[0])), { name: 'S' + i })); window.App.core.storeInstruments(song);
    song.ornaments = [song.ornaments[0]].concat([0, 1, 2].map((i) => ({ name: 'A' + i, loop: 0, steps: [0, 3 + i, 7] })));
    song.moves = [0, 1, 2].map((i) => ({ name: 'M' + i, steps: [0, 2 + i, 0], loop: 0 }));
    s.setSong(song);
    await App.load('pro');
    s.set({ panels: { left: 'docked' }, instrument: 0 });
  });
  // A tablet's project panel folds its lists: open this one.
  const head = page.locator(`.project .section-head[data-section="${section}"]`);
  if (await head.getAttribute('data-open') === 'false' && await page.evaluate(() => window.App.ui.app.store.state.layoutClass) === 'tablet') await head.locator('.section-title').tap();
  await expect(page.locator(last)).toBeVisible();
}

// The Sound stage's Draw view with an eight-bar sound, each bar a different loudness, and the Select tool.
async function openSoundEditor(page) {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(async () => {
    const App = window.App, s = App.ui.app.store;
    s.set({ start: false, view: 'pro' });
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
  // The Select tool (desktop; on touch the boards give the pencil and the line only).
  await expect(page.locator('section.studio')).toBeVisible();
  const tool = page.locator('section.studio .studio-tool[data-tool="select"]');
  if (await tool.isVisible()) await tool.click();
  await expect(page.locator('[data-ia-view="sound-editors"] [data-ia-item="s7"]').first()).toBeVisible();
}

// A 32-row block with three eighth notes on channel A (rows 0, 4 and 8), in a score mode.
async function openScore(page, mode, last) {
  await ready(page);
  await page.evaluate(async (m) => {
    const App = window.App, s = App.ui.app.store;
    const song = App.core.createSong({ rows: 32, speed: 6 });
    song.key = { fifths: 0, mode: 'major' };
    [0, 4, 8].forEach((r, i) => { song.patterns[0].channels['1A'][r] = { note: [72, 71, 69][i], sample: 0 }; song.patterns[0].channels['1A'][r + 2] = { note: 'off' }; });
    s.setSong(song);
    await App.load('pro');
    await App.load('notation');
    s.set(Object.assign({ view: 'pro', stage: 'write', position: 0, row: 16, channel: 0, editMode: false, entryValue: 'eighth', entryDot: false }, m));
  }, mode);
  await expect(page.locator(last)).toBeVisible();
}
// A double click on a note picks it for typing: Edit mode on, the cursor on it, the keyboard on the score.
async function scoreDouble(page, el, region) {
  await el.dblclick();
  await expect.poll(() => state(page, 'editMode')).toBe(true);
  expect(await state(page, 'row')).toBe(4);
  await expect(page.getByRole('region', { name: region }).first()).toBeFocused();
}

const VIEWS = {
  // Three notes on channel A at rows 0, 4 and 8, in the Pro roll.
  'pro-roll': {
    async open(page) {
      await ready(page);
      await page.evaluate(async () => {
        const App = window.App, s = App.ui.app.store;
        const song = App.core.createSong({ rows: 32, speed: 6 });
        [0, 4, 8].forEach((r, i) => { song.patterns[0].channels['1A'][r] = { note: [72, 71, 69][i], sample: 0 }; song.patterns[0].channels['1A'][r + 2] = { note: 'off' }; });
        s.setSong(song);
        await App.load('pro');
        s.set({ view: 'pro', proLayout: 'standard', displayMode: 'roll', position: 0, row: 0, channel: 0, snap: 'step' });
      });
      await expect(VIEWS['pro-roll'].item(page)).toBeVisible();
    },
    item: (page) => page.locator('[data-ia-view="pro-roll"] [data-ia-item="0:4"]'),
    // A double click on a note takes it out; on an empty step it adds one (as a click).
    // between: what happens between the two double clicks (the long-after test lets time pass there).
    async double(page, between) {
      const before = await count(page, 'pro-roll');
      await VIEWS['pro-roll'].item(page).dblclick({ position: { x: 4, y: 8 } });
      await expect.poll(() => count(page, 'pro-roll')).toBe(before - 1);
      if (between) await between();
      const b = await page.locator('[data-ia-view="pro-roll"] [data-ia-item="0:8"]').boundingBox();
      const s = await page.locator('.proroll-step[data-row="16"]').boundingBox();
      await page.mouse.dblclick(s.x + s.width / 2, b.y + b.height / 2);
      await expect.poll(() => count(page, 'pro-roll')).toBe(before);
    },
    edits: true,
  },
  'timeline-roll': {
    async open(page) {
      await ready(page);
      await page.evaluate(async () => {
        const App = window.App, s = App.ui.app.store;
        const song = App.core.createSong({ rows: 32, speed: 6 });
        [0, 4, 8].forEach((r, i) => { song.patterns[0].channels['1A'][r] = { note: [72, 71, 69][i], sample: 0 }; song.patterns[0].channels['1A'][r + 2] = { note: 'off' }; });
        s.setSong(song);
        await App.load('pro');
        s.set({ view: 'pro', stage: 'write', position: 0, row: 0, channel: 0, snap: 'step' });
        App.ui.chooseLayout(s, 'timeline');
      });
      await expect(VIEWS['timeline-roll'].item(page)).toBeVisible();
    },
    item: (page) => page.locator('[data-ia-view="timeline-roll"] [data-ia-item="0:4"]'),
    // A double click on a note takes it out; on an empty step it adds one (as a click).
    async double(page) {
      const before = await count(page, 'timeline-roll');
      await VIEWS['timeline-roll'].item(page).dblclick({ position: { x: 4, y: 4 } });
      await expect.poll(() => count(page, 'timeline-roll')).toBe(before - 1);
      const b = await page.locator('[data-ia-view="timeline-roll"] [data-ia-item="0:8"]').boundingBox();
      const s = await page.locator('.timeline-roll-step[data-row="16"]').boundingBox();
      await page.mouse.dblclick(s.x + s.width / 2, b.y + b.height / 2);
      await expect.poll(() => count(page, 'timeline-roll')).toBe(before);
    },
    edits: true,
  },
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
        song.samples = [{ name: 'Lanes', lanes: { volume: { steps: [15, 13, 11, 9, 7].map((v) => ({ volume: v })), loop: 4 }, pitch: { steps: [0, 2, 4], loop: 0 } } }]; window.App.core.storeInstruments(song);
        s.setSong(song);
        s.set({ instrument: 0, stage: 'sound', library: false });
      });
      await expect(VIEWS['sound-lanes'].item(page)).toBeVisible();
    },
    item: (page) => page.locator('[data-ia-view="sound-lanes"] [data-ia-item="volume:1"]'),
    async double(page) {
      await VIEWS['sound-lanes'].item(page).dblclick();
      await expect(page.locator('.sl-row[data-lane="volume"] .sl-text')).toBeFocused();
    },
    edits: true,
  },
  'notation': {
    sideways: true,
    open: (page) => openScore(page, { displayMode: 'notation' }, '[data-ia-view="notation"] [data-ia-item="A:8"]'),
    item: (page) => page.locator('[data-ia-view="notation"] [data-ia-item="A:4"] .vf-notehead').first(),
    double: (page) => scoreDouble(page, VIEWS.notation.item(page), 'Notation'),
    edits: true,
  },
  'tab': {
    sideways: true,
    open: (page) => openScore(page, { displayMode: 'tab' }, '[data-ia-view="tab"] [data-ia-item="A:8"]'),
    item: (page) => page.locator('[data-ia-view="tab"] [data-ia-item="A:4"] text').first(),
    double: (page) => scoreDouble(page, VIEWS.tab.item(page), 'Tab'),
    edits: true,
  },
  'split': {
    sideways: true,
    async open(page) {
      await ready(page);
      if (await state(page, 'layoutClass') === 'phone') test.skip(true, 'a phone has no Split view');
      await openScore(page, { displayMode: 'split', splitTop: 'tracker', splitBottom: 'notation', linkSelection: true }, '[data-ia-view="split"] [data-ia-item="A:8"]');
    },
    item: (page) => page.locator('[data-ia-view="split"] [data-ia-item="A:4"] .vf-notehead').first(),
    double: (page) => scoreDouble(page, VIEWS.split.item(page), 'Notation'),
    edits: true,
  },
  'simple-roll': {
    async open(page) {
      await ready(page);
      await page.evaluate(() => {
        const s = window.App.ui.app.store;
        s.set({ view: 'simple', stage: 'write', part: 'tune' });
        const song = window.App.core.createSong({ rows: 32 });
        song.speed = 6;
        song.patterns[0].parts = { tune: [{ row: 0, length: 2, note: 72 }, { row: 4, length: 2, note: 71 }, { row: 8, length: 2, note: 69 }] };
        s.setSong(song);
      });
      await expect(page.getByRole('group', { name: 'Piano roll' })).toBeVisible();
    },
    item: (page) => page.locator('[data-ia-view="simple-roll"] [data-ia-item="tune:1"]'),
    // A double click on a note takes it out; on an empty step it adds one (as a click).
    // between: what happens between the two double clicks (the long-after test lets time pass there).
    async double(page, between) {
      const before = await count(page, 'simple-roll');
      await VIEWS['simple-roll'].item(page).dblclick({ position: { x: 4, y: 4 } });
      await expect.poll(() => count(page, 'simple-roll')).toBe(before - 1);
      if (between) await between();
      const grid = page.getByRole('group', { name: 'Piano roll' });
      const g = await grid.boundingBox();
      const steps = Number(await grid.getAttribute('data-steps'));
      const key = page.locator('.roll-key[data-note="72"]');
      const k = await key.boundingBox();
      await page.mouse.dblclick(g.x + 16.5 * (g.width / steps), k.y + k.height / 2);
      await expect.poll(() => count(page, 'simple-roll')).toBe(before);
    },
    edits: true,
  },
  'drum-grid': {
    async open(page) {
      await ready(page);
      await page.evaluate(() => {
        const s = window.App.ui.app.store;
        const song = window.App.core.createSong({ rows: 32 });
        s.setSong(song);
        s.set({ view: 'simple', stage: 'write', part: 'drums' });
      });
      await expect(page.locator('.drum-box').first()).toBeVisible();
      // One hit to act on: the Edit rows act on the chosen hits (an empty box has nothing to copy).
      const box = page.locator('.drum-box').nth(2);
      await box.click();
      await expect(box).toHaveAttribute('aria-pressed', 'true');
    },
    item: (page) => page.locator('.drum-box').nth(2),
    // Ticks or unticks, as a click.
    async double(page) {
      const box = VIEWS['drum-grid'].item(page);
      const on = async () => (await box.getAttribute('aria-pressed')) === 'true';
      const was = await on();
      await box.dblclick();
      await expect.poll(on).toBe(!was);
    },
    edits: true,
  },
  'my-sounds': {
    async open(page) {
      await ready(page);
      await page.evaluate(() => window.App.platform.ready().then((a) => Promise.all([
        a.setSetting('my-sounds', ['Glass', 'Bell', 'Low'].map((n, i) => ({ id: 'mine-' + (i + 1), name: n, category: 'lead', added: 10 - i, from: { how: 'made' }, sound: { volume: 'F|C' } }))),
        a.setSetting('my-sounds-store', 'yes'), a.setSetting('my-sounds-warned', true)
      ])));
      await page.reload();
      await page.evaluate(() => window.App.ui.app.ready);
      if (await page.locator('.dialog.restore').count()) await page.keyboard.press('Escape');
      await page.evaluate(() => window.App.ui.app.store.set({ start: false, view: 'simple', stage: 'sounds', part: 'tune' }));
      await page.locator('section.sounds .sound-family', { hasText: 'My sounds' }).click();
      await expect(page.locator('[data-ia-view="my-sounds"] [data-ia-item]').nth(2)).toBeVisible();
    },
    item: (page) => page.locator('[data-ia-view="my-sounds"] [data-ia-item]').nth(2).locator('.mine-pick'),
    // Uses the sound for the part (the first click of the two already did).
    async double(page) {
      const el = page.locator('[data-ia-view="my-sounds"] [data-ia-item]').nth(2);
      const id = await el.getAttribute('data-ia-item');
      await el.locator('.mine-pick').dblclick();
      await expect.poll(() => page.evaluate(() => window.App.ui.soundsModel.choiceOf(window.App.ui.app.store.state.song, 'tune').id)).toBe(id);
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
    // Opens the chord picker: the bar's card, its chord's pad ready for the keyboard; where the card is
    // beside the row, the full chord selector (EDT-028) opens over it, and is put away again.
    async double(page) {
      await VIEWS['chord-row'].item(page).dblclick();
      await expect(page.locator('.backing-selector, .chord-pad.current:focus').first()).toBeVisible();
      if (await page.locator('.backing-selector').count()) { await page.keyboard.press('Escape'); await expect(page.locator('.backing-selector')).toHaveCount(0); }
    },
    edits: true,
  },
  'song-parts': {
    async open(page) {
      await ready(page);
      await page.evaluate(blocksSong);
      await page.evaluate(() => {
        const st = window.App.ui.app.store;
        st.edit((sg) => { sg.patterns.forEach((p, i) => { p.parts = { tune: [{ row: 0, length: 4, note: 60 + i }] }; }); return true; });
        st.set({ view: 'simple', stage: 'song' });
      });
      await expect(page.locator('section.song-stage .song-bar[data-ia-item]').first()).toBeVisible();
    },
    item: (page) => page.locator('[data-ia-view="song-parts"] .song-bar[data-ia-item="tune:1"]'),
    // Its own rows as the approved board draws them: Clear this part in this block, Sound..., Mute, Solo.
    own: ['clear-here', 'part.sound', 'part.mute', 'part.solo'],
    // Opens the part in Write.
    async double(page) {
      await VIEWS['song-parts'].item(page).dblclick();
      await expect.poll(() => state(page, 'stage')).toBe('write');
      expect(await state(page, 'part')).toBe('tune');
    },
  },
  'song-blocks': {
    async open(page) {
      await ready(page);
      await page.evaluate(blocksSong);
      await page.evaluate(() => window.App.ui.app.store.set({ view: 'simple', stage: 'song' }));
      await expect(page.locator('section.song-stage .song-block').first()).toBeVisible();
    },
    item: (page) => page.locator('[data-ia-view="song-blocks"] [data-ia-item="b1"]'),
    // Opens it in Write.
    async double(page) {
      await VIEWS['song-blocks'].item(page).dblclick();
      await expect.poll(() => state(page, 'stage')).toBe('write');
      expect(await state(page, 'position')).toBe(1);
    },
    edits: true,
  },
  'timeline-tracks': {
    async open(page) {
      await ready(page);
      await page.evaluate(blocksSong);
      await page.evaluate(async () => {
        const App = window.App, s = App.ui.app.store;
        s.set({ view: 'pro' });
        await App.load('pro');
        App.ui.chooseLayout(s, 'timeline');
      });
      await expect(page.locator('[data-ia-view="timeline-tracks"] [data-ia-item="b1"]')).toBeVisible();
    },
    item: (page) => page.locator('[data-ia-view="timeline-tracks"] [data-ia-item="b1"]'),
    // Opens it in the roll below: the song goes to the block, the roll has the keyboard.
    async double(page) {
      const el = VIEWS['timeline-tracks'].item(page);
      const b = await el.boundingBox();
      await el.dblclick({ position: { x: Math.min(10, b.width / 4), y: b.height / 2 } });
      await expect.poll(() => state(page, 'position')).toBe(1);
      await expect(page.locator('.timeline-roll-grid')).toBeFocused();
    },
    edits: true,
  },
  'tracker': {
    open: (page) => openGrid(page, 'standard'),
    item: (page) => page.locator('#cell-4-0 .f-note'),
    // Starts typing in it: edit mode on, the cursor on the cell.
    async double(page) {
      await page.evaluate(() => window.App.ui.app.store.set({ editMode: false }));
      await page.locator('#cell-4-1 .f-note').dblclick();
      await expect.poll(() => state(page, 'editMode')).toBe(true);
      expect([await state(page, 'row'), await state(page, 'channel')]).toEqual([4, 1]);
    },
    edits: true,
  },
  'classic': {
    open: (page) => openGrid(page, 'classic'),
    item: (page) => page.locator('#cell-4-0 .f-note'),
    double: (page) => VIEWS.tracker.double(page),
    edits: true,
  },
  'order-list': {
    async open(page) {
      await ready(page);
      await page.evaluate(blocksSong);
      await page.evaluate(async () => {
        const App = window.App, s = App.ui.app.store;
        s.set({ view: 'pro' });
        await App.load('pro');
        s.set({ panels: { left: 'docked' }, position: 0 });
      });
      await expect(page.locator('.order-item').nth(2)).toBeVisible();
    },
    item: (page) => page.locator('.order-item').nth(2),
    // Shows that pattern.
    async double(page) {
      await page.locator('.order-item').nth(2).dblclick();
      await expect.poll(() => state(page, 'position')).toBe(2);
    },
    edits: true,
  },
  'sounds': {
    async open(page) {
      await ready(page);
      await page.evaluate(() => window.App.ui.app.store.set({ view: 'simple', stage: 'sounds', part: 'tune' }));
      await expect(VIEWS.sounds.item(page)).toBeVisible();
    },
    item: (page) => page.locator('[data-ia-view="sounds"] .sound-card[data-ia-item]').nth(1),
    // Uses the sound for the part chosen.
    async double(page) {
      const id = await VIEWS.sounds.item(page).getAttribute('data-ia-item');
      await VIEWS.sounds.item(page).dblclick();
      await expect.poll(() => page.evaluate(() => { const s = window.App.ui.app.store.state; return window.App.ui.soundsModel.choiceOf(s.song, 'tune').id; })).toBe(id);
    },
  },
  'sound-editors': {
    sideways: true,
    open: openSoundEditor,
    item: (page) => page.locator('[data-ia-view="sound-editors"] [data-ia-item="s1"]').first(),
    // Types its value: the Advanced view, the bar's first box.
    async double(page) {
      await VIEWS['sound-editors'].item(page).dblclick();
      await expect(page.locator('.adv-table tr[data-frame="1"] input.number-box').first()).toBeFocused();
    },
    edits: true,
  },
  'project-arpeggios': {
    sideways: true,
    open: (page) => openProjectList(page, 'arpeggios', '[data-ia-view="project-arpeggios"] [data-ia-item="a3"]'),
    item: (page) => page.locator('[data-ia-view="project-arpeggios"] [data-ia-item="a2"]'),
    // Opens it in the Arpeggio Builder on the Chords stage.
    async double(page) {
      await VIEWS['project-arpeggios'].item(page).dblclick();
      await expect.poll(() => page.evaluate(() => { const st = window.App.ui.app.store.state; return [st.stage, st.arpeggio]; })).toEqual(['chords', 2]);
    },
    edits: true,
  },
  'project-moves': {
    sideways: true,
    open: (page) => openProjectList(page, 'moves', '[data-ia-view="project-moves"] [data-ia-item="m2"]'),
    item: (page) => page.locator('[data-ia-view="project-moves"] [data-ia-item="m1"]'),
    // Opens it in its editor on the Sound stage.
    async double(page) {
      await VIEWS['project-moves'].item(page).dblclick();
      await expect.poll(() => page.evaluate(() => { const st = window.App.ui.app.store.state; return [st.stage, st.move]; })).toEqual(['sound', 1]);
    },
    edits: true,
  },
  'project-lists': {
    async open(page) {
      await page.goto('index.html');
      await page.evaluate(() => window.App.ui.app.ready);
      await page.evaluate(async () => {
        const App = window.App, s = App.ui.app.store;
        s.set({ start: false, view: 'pro' });
        const song = App.core.createSong({ rows: 16 });
        song.samples = [0, 1, 2].map((i) => Object.assign(JSON.parse(JSON.stringify(song.samples[0])), { name: 'S' + i })); window.App.core.storeInstruments(song);
        s.setSong(song);
        await App.load('pro');
        s.set({ panels: { left: 'docked' }, instrument: 0 });
      });
      // A tablet's project panel folds its lists: open Instruments.
      const head = page.locator('.project .section-head[data-section="instruments"]');
      if (await head.getAttribute('data-open') === 'false' && await page.evaluate(() => window.App.ui.app.store.state.layoutClass) === 'tablet') await head.locator('.section-title').tap();
      await expect(page.locator('[data-ia-view="project-lists"] [data-ia-item="i2"]')).toBeVisible();
    },
    item: (page) => page.locator('[data-ia-view="project-lists"] [data-ia-item="i1"]'),
    // Opens it in its editor on the Sound stage.
    async double(page) {
      await VIEWS['project-lists'].item(page).dblclick();
      await expect.poll(() => page.evaluate(() => { const st = window.App.ui.app.store.state; return [st.stage, st.instrument]; })).toEqual(['sound', 1]);
    },
    edits: true,
  },
  'arrange': {
    async open(page) {
      await page.goto('index.html');
      await page.evaluate(() => window.App.ui.app.ready);
      await page.evaluate(blocksSong);
      await page.evaluate(async () => {
        const App = window.App, s = App.ui.app.store;
        s.set({ start: false, view: 'pro' });
        await App.load('pro');
        s.set({ stage: 'arrange', position: 0 });
      });
      await expect(page.locator('.lane[data-part="tune"] .lane-cell[data-position="1"]')).toBeVisible();
    },
    item: (page) => page.locator('.lane[data-part="tune"] .lane-cell[data-position="1"]'),
    // Opens its notes: Write, that part, that position.
    async double(page) {
      await VIEWS.arrange.item(page).dblclick();
      await expect.poll(() => page.evaluate(() => { const st = window.App.ui.app.store.state; return [st.stage, st.part, st.position]; })).toEqual(['write', 'tune', 1]);
    },
    // Its Edit rows act on the chosen positions (the box right-clicked chosen first).
    edits: true,
  },
  // The Arpeggio Builder's steps: the step right-clicked is chosen first; the menu is the Edit rows.
  'arp-steps': {
    sideways: true,
    open: (page) => openArpSteps(page),
    item: (page) => page.locator('[data-ia-view="arp-steps"] .arp-cell[data-ia-item="s2"]').first(),
    edits: true,
    // Section 2 names no own action for a step of the Arpeggio Builder: its menu starts with the Edit rows.
    noOwn: true,
  },
  // The sound effects designer's frames: the frame right-clicked is chosen first; the menu is the lane actions
  // (Copy lane, Paste lane: the sound editors' row of section 2, owner's ruling of 12 December 2026), then the Edit rows.
  'sfx-lanes': {
    sideways: true,
    open: (page) => openSfx(page),
    item: (page) => page.locator('[data-ia-view="sfx-lanes"] .sfx-track[data-lane="loud"] .sfx-cell[data-frame="2"]'),
    edits: true,
    own: ['lane.copy', 'lane.paste'],
  },
  // The sound effects list: Rename, Move up, Move down, Hear it, then the Edit rows.
  'sfx-list': {
    sideways: true,
    open: (page) => openSfx(page),
    item: (page) => page.locator('[data-ia-view="sfx-list"] [data-ia-item="f2"]'),
    // Opens the effect.
    async double(page) {
      await VIEWS['sfx-list'].item(page).dblclick();
      await expect(VIEWS['sfx-list'].item(page)).toHaveAttribute('aria-current', 'true');
    },
    edits: true,
  },
  // Songs in this project: Open, Rename, Play, then the Edit rows.
  'songs-list': {
    sideways: true,
    open: (page) => openSongsList(page),
    item: (page) => page.locator('[data-ia-view="songs-list"] [data-ia-item="s2"]'),
    // Opens the song.
    async double(page) {
      await VIEWS['songs-list'].item(page).dblclick();
      await expect.poll(() => state(page, 'songOpen')).toBe(2);
    },
    edits: true,
  },
};

// ---- reading a menu

const menu = (page) => page.locator('.ia-menu[role="menu"]');
const groups = (page) => menu(page).locator('[data-ia-row]').evaluateAll((els) => els.map((e) => e.getAttribute('data-ia-row')));
const cmds = (page) => menu(page).locator('.menu-item').evaluateAll((els) => els.map((e) => e.getAttribute('data-ia-cmd')));
// Section 2's order: own actions, then Play, then the five Edit commands, then "What is this?" last. An item
// section 2 gives no own action (noOwn) starts with the Edit rows.
function inOrder(list, noOwn) {
  const rank = { own: 0, play: 1, edit: 2, what: 3 };
  for (let i = 1; i < list.length; i++) if (rank[list[i]] < rank[list[i - 1]]) return false;
  return list[0] === (noOwn ? 'edit' : 'own') && list[list.length - 1] === 'what' && list.filter((g) => g === 'what').length === 1;
}

// A right click on the item: true when the app kept the browser's own menu away.
async function rightClick(page, el) {
  await el.scrollIntoViewIfNeeded();
  await page.evaluate(() => {
    window.__browserMenu = null;
    window.addEventListener('contextmenu', (e) => { window.__browserMenu = !e.defaultPrevented; }, { once: true });
  });
  const b = await el.boundingBox();
  await el.click({ button: 'right', position: { x: Math.min(6, b.width / 3), y: b.height / 2 } });
  return (await page.evaluate(() => window.__browserMenu)) === false;
}

// A finger down for 800 ms near the item's start, by the browser's own touch route.
async function hold(page, el, then) {
  await el.scrollIntoViewIfNeeded();
  const b = await el.boundingBox();
  const client = await page.context().newCDPSession(page);
  const point = [{ x: Math.round(b.x + Math.min(8, b.width / 3)), y: Math.round(b.y + b.height / 2) }];
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point });
  await page.waitForTimeout(800);
  try { await then(); } finally { await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
}

const WAY_TESTS = {
  menu: {
    'a right click opens the item\'s menu in section 2\'s order; the browser\'s own stays away': async (page, name) => {
      const kept = await rightClick(page, VIEWS[name].item(page));
      await expect(menu(page)).toBeVisible();
      expect(inOrder(await groups(page), !!VIEWS[name].noOwn), (await groups(page)).join(',')).toBe(true);
      expect(await cmds(page)).toEqual(expect.arrayContaining(['what']));
      // A view whose own rows are named here lists them first, in that order.
      if (VIEWS[name].own) expect((await cmds(page)).slice(0, VIEWS[name].own.length)).toEqual(VIEWS[name].own);
      expect(kept).toBe(true);
    },
    '"What is this?" opens the item\'s help': async (page, name) => {
      await rightClick(page, VIEWS[name].item(page));
      await menu(page).locator('[data-ia-cmd="what"]').click();
      await expect(menu(page)).toHaveCount(0);
      await expect(page.getByRole('tooltip')).toBeVisible();
    },
    'its Edit rows are the Edit menu\'s commands: Duplicate adds a copy, one undo step': async (page, name) => {
      test.skip(!VIEWS[name].edits, 'this view\'s items are not on the shared layer\'s clipboard');
      const before = await count(page, name);
      const undo = await page.evaluate(() => window.App.ui.app.store.history().undo);
      await rightClick(page, VIEWS[name].item(page));
      expect(await cmds(page)).toEqual(expect.arrayContaining(['cut', 'copy', 'paste', 'duplicate', 'remove']));
      await menu(page).locator('[data-ia-cmd="duplicate"]').click();
      await expect.poll(() => count(page, name)).toBe(before + 1);
      expect(await page.evaluate(() => window.App.ui.app.store.history().undo)).toBe(undo + 1);
    },
  },
  double: {
    'a double click does the item\'s main action': async (page, name) => { await VIEWS[name].double(page); },
  },
  key: {
    'the Menu key and Shift+F10 open the same menu': async (page, name) => {
      await rightClick(page, VIEWS[name].item(page));
      const want = await cmds(page);
      await page.keyboard.press('Escape');
      await expect(menu(page)).toHaveCount(0);
      // The right click chose the item; the keyboard is on it (or on its view).
      await page.keyboard.press('ContextMenu');
      await expect(menu(page)).toBeVisible();
      expect(await cmds(page)).toEqual(want);
      await page.keyboard.press('Escape');
      await expect(menu(page)).toHaveCount(0);
      await page.keyboard.press('Shift+F10');
      await expect(menu(page)).toBeVisible();
      expect(await cmds(page)).toEqual(want);
    },
  },
  long: {
    'a long press opens the item\'s menu, and no help sheet': async (page, name) => {
      await hold(page, VIEWS[name].item(page), async () => {
        await expect(menu(page)).toBeVisible();
        await expect(page.getByRole('tooltip')).toHaveCount(0);
        expect(inOrder(await groups(page), !!VIEWS[name].noOwn), (await groups(page)).join(',')).toBe(true);
      });
    },
  },
};

// ---- a score's note menu (section 2): Length, Dot, Tie, an octave up or down; Tab's strings

test.describe('score note menu', () => {
  const cells = (page) => page.evaluate(() => window.App.ui.app.store.state.song.patterns[0].channels['1A'].slice(0, 12).map((c) => (c && c.note !== undefined ? c.note : null)));
  test('notation: the rows in order; Length, Dot, Octave up and Tie change the chosen notes, one undo step each', async ({ page }, info) => {
    test.skip(!!info.project.use.hasTouch, 'mouse: desktop projects');
    await VIEWS.notation.open(page);
    await rightClick(page, VIEWS.notation.item(page));
    expect(await cmds(page)).toEqual(['length.whole', 'length.half', 'length.quarter', 'length.eighth', 'length.16th', 'dot', 'tie', 'octave.up', 'octave.down',
      'play.choice', 'play.from-here', 'cut', 'copy', 'paste', 'duplicate', 'remove', 'what']);
    // The eighth is the note's own length: shown off.
    await expect(menu(page).locator('[data-ia-cmd="length.eighth"]')).toBeDisabled();
    const undo = await page.evaluate(() => window.App.ui.app.store.history().undo);
    await menu(page).locator('[data-ia-cmd="dot"]').click();
    expect(await cells(page)).toEqual([72, null, 'off', null, 71, null, null, 'off', 69, null, 'off', null]);
    expect(await page.evaluate(() => window.App.ui.app.store.history().undo)).toBe(undo + 1);
    await rightClick(page, VIEWS.notation.item(page));
    await menu(page).locator('[data-ia-cmd="length.16th"]').click();
    expect(await cells(page)).toEqual([72, null, 'off', null, 71, 'off', null, null, 69, null, 'off', null]);
    await rightClick(page, VIEWS.notation.item(page));
    await menu(page).locator('[data-ia-cmd="octave.up"]').click();
    expect(await cells(page)).toEqual([72, null, 'off', null, 83, 'off', null, null, 69, null, 'off', null]);
    // Tie: the first note held on into the next eighth.
    await rightClick(page, page.locator('[data-ia-view="notation"] [data-ia-item="A:0"] .vf-notehead').first());
    await menu(page).locator('[data-ia-cmd="tie"]').click();
    expect(await cells(page)).toEqual([72, null, null, null, 83, 'off', null, null, 69, null, 'off', null]);
  });
  test('tab: the strings the note can be played on, after the shared rows; one moves it there', async ({ page }, info) => {
    test.skip(!!info.project.use.hasTouch, 'mouse: desktop projects');
    await VIEWS.tab.open(page);
    await page.evaluate(() => window.App.ui.app.store.set({ editMode: true }));
    await rightClick(page, VIEWS.tab.item(page));
    const list = await cmds(page);
    expect(list.slice(0, 9)).toEqual(['length.whole', 'length.half', 'length.quarter', 'length.eighth', 'length.16th', 'dot', 'tie', 'octave.up', 'octave.down']);
    const strings = list.filter((c) => /^string\.\d$/.test(c));
    expect(strings.length).toBeGreaterThan(1);
    const off = await menu(page).locator('[data-ia-cmd^="string."]:disabled').getAttribute('data-ia-cmd');
    const other = strings.filter((c) => c !== off)[0];
    await menu(page).locator(`[data-ia-cmd="${other}"]`).click();
    await expect.poll(() => page.evaluate(() => window.App.ui.app.store.state.song.tab && JSON.stringify(window.App.ui.app.store.state.song.tab))).toContain(`"4":${other.slice(7)}`);
  });
});

// ---- the project panel's arpeggios and moves: Rename opens the name field in the item's editor

test.describe('project panel lists', () => {
  for (const [name, field] of [['project-arpeggios', 'input.arp-name'], ['project-moves', 'input.studio-name-input']]) {
    test(`${name}: the menu's Rename opens its editor with the name field`, async ({ page }, info) => {
      test.skip(!!info.project.use.hasTouch, 'mouse and keys: desktop projects');
      await VIEWS[name].open(page);
      await rightClick(page, VIEWS[name].item(page));
      await menu(page).locator('[data-ia-cmd="rename"]').click();
      await expect(page.locator(field)).toBeFocused();
    });
  }
});

// ---- a double click long after the one before (UIX-019): the second press is judged once. A note taken
// out by a double click, then, after a pause longer than the double-click window (500 ms, DOUBLE_MS in
// src/ui/interact.js), a double click on an empty step: the step's note is added and stays. A busy page
// delays the browser's double click in the same way, so a real user's slower hand and a slow machine both
// met the note being added and taken out again.

test.describe('a double click long after the one before', () => {
  for (const name of ['simple-roll', 'pro-roll']) {
    test(`${name}: a double click on an empty step adds a note that stays`, async ({ page }, info) => {
      test.skip(!!info.project.use.hasTouch, 'mouse: desktop projects');
      await page.clock.install();
      await VIEWS[name].open(page);
      // Twice the double-click window: the earlier pair is over in every reading of it.
      await VIEWS[name].double(page, () => page.clock.fastForward(1000));
    });
  }
});

// ---- the table run

const isTouch = (info) => !!info.project.use.hasTouch;

for (const [name, row] of Object.entries(TABLE)) {
  test.describe(`${name} (${row.item})`, () => {
    for (const way of WAYS) {
      const cell = row[way];
      if (cell && cell.notYet) {
        test.fixme(`1.5 ${way}: not yet (${cell.notYet})`, async () => {});
        continue;
      }
      for (const [title, run] of Object.entries(WAY_TESTS[way])) {
        test(`1.5 ${way}: ${title}`, async ({ page }, info) => {
          if (way === 'long') test.skip(!isTouch(info), 'touch projects');
          if (!VIEWS[name].sideways) test.skip(isTouch(info), 'mouse and keys: desktop projects');
          const errors = [];
          page.on('pageerror', (e) => errors.push(e.message));
          await VIEWS[name].open(page);
          if (!(await VIEWS[name].item(page).isVisible())) test.skip(true, 'this view is not shown at this size');
          // Pressed near its start (as rightClick and hold do): an item under another panel at this size cannot be reached.
          const item = VIEWS[name].item(page);
          await item.scrollIntoViewIfNeeded();
          const reach = await item.evaluate((el) => {
            const b = el.getBoundingClientRect();
            const top = document.elementFromPoint(b.left + Math.min(6, b.width / 3), b.top + b.height / 2);
            return !!top && (top === el || el.contains(top));
          });
          if (!reach) test.skip(true, 'the item is under another panel at this size');
          await run(page, name);
          expect(errors).toEqual([]);
        });
      }
    }
  });
}

// ---- the sound editors' Copy lane and Paste lane (section 2): a whole lane in place of the same lane of another sound

test.describe('Copy lane and Paste lane', () => {
  test('the Lanes view: the loudness lane copied from one sound pastes in place of another\'s, one undo step', async ({ page }) => {
    await VIEWS['sound-lanes'].open(page);
    await page.evaluate(() => {
      const s = window.App.ui.app.store, song = s.state.song;
      // Four steps, the loop on the last: on touch the loop and length handles (44 px, interaction.md section 3) lie
      // over the steps at the lane's end, so the first step is left free to press.
      song.samples.push({ name: 'Other', lanes: { volume: { steps: [3, 3, 3, 3].map((v) => ({ volume: v })), loop: 3 }, pitch: { steps: [0], loop: 0 } } }); window.App.core.storeInstruments(song);
      s.setSong(song);
      s.set({ instrument: 0 });
    });
    await rightClick(page, VIEWS['sound-lanes'].item(page));
    await menu(page).locator('[data-ia-cmd="lane.copy"]').click();
    await page.evaluate(() => window.App.ui.app.store.set({ instrument: 1 }));
    const undo = await page.evaluate(() => window.App.ui.app.store.history().undo);
    await rightClick(page, page.locator('[data-ia-view="sound-lanes"] [data-ia-item="volume:0"]'));
    await menu(page).locator('[data-ia-cmd="lane.paste"]').click();
    // A sound is kept in its smaller form, lanes or table (SND-027): a table here, as the lanes now fit one exactly.
    await expect.poll(() => page.evaluate(() => { const x = window.App.core.instrumentForm.editable(window.App.ui.app.store.state.song.samples[1]); return x.lanes ? x.lanes.volume.steps.map((s) => s.volume) : x.frames.map((f) => f.volume); })).toEqual([15, 13, 11, 9, 7]);
    expect(await page.evaluate(() => window.App.ui.app.store.history().undo)).toBe(undo + 1);
  });
  test('the Draw view: Copy lane then Paste lane on another sound\'s loudness, one undo step', async ({ page }) => {
    await openSoundEditor(page);
    await page.evaluate(() => {
      const s = window.App.ui.app.store, song = s.state.song;
      const other = JSON.parse(JSON.stringify(window.App.core.instrumentForm.editable(song.samples[0])));
      other.name = 'Other';
      other.frames.forEach((f) => { f.volume = 2; });
      song.samples.push(other); window.App.core.storeInstruments(song);
      s.setSong(song);
      s.set({ instrument: 0 });
    });
    await rightClick(page, page.locator('[data-ia-view="sound-editors"] svg[data-lane="volume"] [data-ia-item="s1"]'));
    await menu(page).locator('[data-ia-cmd="lane.copy"]').click();
    await page.evaluate(() => window.App.ui.app.store.set({ instrument: 1 }));
    const undo = await page.evaluate(() => window.App.ui.app.store.history().undo);
    await rightClick(page, page.locator('[data-ia-view="sound-editors"] svg[data-lane="volume"] [data-ia-item="s1"]'));
    await menu(page).locator('[data-ia-cmd="lane.paste"]').click();
    await expect.poll(() => page.evaluate(() => window.App.core.instrumentForm.editable(window.App.ui.app.store.state.song.samples[1]).frames.map((f) => f.volume))).toEqual([15, 13, 11, 9, 7, 5, 3, 1]);
    expect(await page.evaluate(() => window.App.ui.app.store.history().undo)).toBe(undo + 1);
  });
});
