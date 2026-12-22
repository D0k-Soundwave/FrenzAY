// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-002, EDT-009, EDT-023. The interaction standard, rules 1.1 to 1.4
// (docs/design/interaction.md; help text BM), as one table of rule by view:
// every view of the standard has a row, and each row says for each rule
// either 'has' (the shared tests below run on it) or notYet(why). A view
// that registers with the shared layer (src/ui/interact.js) without a row
// fails tests/unit/ui/interact.test.js, so a new view cannot skip a rule.
//
// The tests are the same for every view: they press the view's items, found
// by their data-ia-item marks, and read the view's probe (its items as time,
// pitch and length, the ids chosen, and how many pixels one grid step is).
// Desktop projects run the mouse and key tests; touch projects run the
// touch rows of 1.1 (a tap chooses; the Choose switch makes every tap add;
// a long press then drag draws a box, by the browser's own touch route).
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { openArpSteps, openSfx, openSongsList } = require('../helpers/edit-views.js');

const notYet = (why) => ({ notYet: why });
// A rule with nothing to act on in that view (a fixed list has nothing to move): no test, the reason kept.
const none = (why) => ({ none: why });

// Each cell: 'has', notYet(why), none(why), or { has: true, skip: { test: why } } where
// one of the shared tests does not apply to that view's items.
const TABLE = {
  'simple-roll': {
    '1.1': 'has', '1.2': 'has', '1.3': 'has', '1.4': 'has',
  },
  // Hits are chosen with the Select tool (set when the view is opened here), Shift or the Choose
  // switch; with the pencil a click still adds or takes away a hit (section 5; tested below).
  'drum-grid': {
    '1.1': 'has', '1.2': { has: true, skip: { 'resize': 'a hit has no length' } },
    '1.3': 'has', '1.4': { has: true, skip: { 'pitch': 'a drum has no pitch: Up and Down make the chosen hits louder or softer (tested below)', 'length': 'a hit has no length' } },
  },
  // The item is a bar with a chord (a split bar's halves go together); time moves in whole bars.
  'chord-row': {
    '1.1': 'has', '1.2': { has: true, skip: { 'resize': 'a chord lasts its bar or half bar: Longer and Shorter are in its menu and on Shift+Left and Right' } },
    '1.3': 'has', '1.4': { has: true, skip: { 'pitch': 'a chord has no octave: Up and Down move it a semitone (tested below)', 'length': 'Longer takes the next bar, not a longer item (tested below)' } },
  },
  'song-blocks': {
    '1.1': 'has', '1.2': { has: true, skip: { 'resize': 'a block\'s edge sets how many times it plays (its own rule, kept)' } },
    '1.3': 'has', '1.4': { has: true, skip: { 'pitch': 'blocks have no pitch', 'length': 'a block\'s plays change from its edge and menu' } },
  },
  // One part of one block (EDT-026): a plain click opens the part in Write (section 2), so bars are chosen with
  // Ctrl+click, Shift+click, Ctrl+A or, on touch, the Choose switch or a long press then drag. A bar is a fixed
  // place: Copy, Cut, Paste and Delete change what it holds, not how many there are (tests/e2e/song-part-bars-responsive.spec.js).
  'song-parts': {
    '1.1': { has: true, skip: { 'click chooses only it': 'a plain click opens the part in Write: Ctrl+click chooses', 'toggle': 'as above: the first click opens Write', 'box': 'a drag on the stage scrolls it: on touch a long press then drag draws the box' } },
    '1.2': none('a part bar stays in its block: it does not move or lengthen'),
    '1.3': { has: true, skip: { 'copy and paste': 'the bars are fixed places: a paste fills the bar chosen (own spec)', 'duplicate': 'a part bar is a place in a block: Duplicate belongs to the block', 'Delete removes': 'Delete clears the part in that block; the bar stays (own spec)', 'cut then paste': 'as Delete (own spec)' } },
    '1.4': none('a part bar has no pitch and does not move'),
  },
  // A plain click still gives the part the sound (sound first) and chooses that card alone; Shift,
  // Ctrl and the Choose switch change the choice only. The library is fixed.
  'sounds': {
    '1.1': 'has', '1.2': none('the library is fixed: nothing in it moves'),
    '1.3': { has: true, skip: { 'copy and paste': 'Paste keeps the copied sounds in My sounds, not in the library (tested below)', 'duplicate': 'the library is fixed', 'Delete removes': 'the library is fixed: Remove is on the cards of My sounds', 'cut then paste': 'as Delete' } },
    '1.4': none('nothing to nudge: the library keeps its own order, and a sound has no pitch or length'),
  },
  // The user's own sounds (EDT-026): a plain click still uses the sound and chooses it alone. A copy is kept as the
  // newest of its group, and Delete asks first, as Remove does (tests/e2e/my-sounds-clipboard-responsive.spec.js).
  'my-sounds': {
    '1.1': 'has', '1.2': none('My sounds keeps its own order: by group, the newest first'),
    '1.3': { has: true, skip: { 'duplicate': 'a copy is kept as the newest of its group, not after the sound (own spec)', 'Delete removes': 'Delete asks first, as Remove does (own spec)' } },
    '1.4': none('nothing to nudge: My sounds keeps its own order, and a sound has no pitch or length'),
  },
  'tracker': {
    '1.1': { has: true, skip: { 'toggle': 'a tracker choice is one block of cells: Ctrl+click widens it, as Shift does' } },
    '1.2': { has: true, skip: { 'resize': 'a cell has no length to pull: a note lasts until the next note or off in its channel' } },
    '1.3': 'has', '1.4': 'has',
  },
  'classic': {
    '1.1': { has: true, skip: { 'toggle': 'as the tracker' } }, '1.2': { has: true, skip: { 'resize': 'as the tracker' } }, '1.3': 'has', '1.4': 'has',
  },
  // The block's notes over its cells: a click on empty space adds a note, so the box is drawn
  // with Shift held, as the Simple roll.
  'pro-roll': {
    '1.1': 'has', '1.2': 'has', '1.3': 'has', '1.4': 'has',
  },
  // Each drawn note of a staff that takes notes; a plain click still picks it (the cursor goes there).
  'notation': {
    '1.1': { has: true, skip: { 'box': 'a click on an empty place of a staff enters a note: Shift+click chooses a range; on touch a long press then drag draws a box' } },
    '1.2': { has: true, skip: { 'resize': 'a note\'s drawing has no end to pull: Length is in its menu and on Shift+Left and Right (tested)' } },
    '1.3': 'has', '1.4': 'has',
  },
  // Each fret (a chord's frets together), as notation; a plain click still picks the fret and its string.
  'tab': {
    '1.1': { has: true, skip: { 'box': 'as notation: a click on an empty place of a tab staff moves the cursor there' } },
    '1.2': { has: true, skip: { 'resize': 'as notation: Length is in its menu' } },
    '1.3': 'has',
    // Its own keys below: the arrows move the cursor between strings and steps, as the tracker's (section 5).
    '1.4': 'has',
  },
  // The score pane follows notation's and Tab's rules (the 'split' view of the layer); the grid pane is the tracker's own.
  'split': {
    '1.1': { has: true, skip: { 'box': 'as notation' } },
    '1.2': { has: true, skip: { 'resize': 'as notation' } },
    '1.3': 'has', '1.4': 'has',
  },
  'order-list': {
    '1.1': 'has', '1.2': { has: true, skip: { 'resize': 'a position plays its pattern once: repeats are positions of their own' } },
    '1.3': 'has', '1.4': { has: true, skip: { 'pitch': 'a position has no pitch', 'length': 'a position is one pattern long' } },
  },
  'timeline-tracks': {
    '1.1': 'has', '1.2': { has: true, skip: { 'resize': 'a clip\'s edge sets how many times its block plays (its own rule, kept)' } },
    '1.3': 'has', '1.4': { has: true, skip: { 'pitch': 'blocks have no pitch', 'length': 'a clip\'s plays change from its edge and menu' } },
  },
  // The block's notes on the chosen track (and the virtual channel's), through the Pro roll's editing: as the Pro roll.
  'timeline-roll': {
    '1.1': 'has', '1.2': 'has', '1.3': 'has', '1.4': 'has',
  },
  // A box stands for its position (choosing one chooses its column): the order list's rules on the song's
  // positions; a click still goes to the position and chooses it alone.
  'arrange': {
    '1.1': { has: true, skip: { 'box': 'the boxes fill the lanes: no empty space to start a box from; Shift+click chooses a run; on touch a long press then drag draws one' } },
    '1.2': { has: true, skip: { 'resize': 'a position plays its pattern once, as the order list' } },
    '1.3': 'has', '1.4': { has: true, skip: { 'pitch': 'a position has no pitch', 'length': 'a position is one pattern long' } },
  },
  // The instruments list: a plain click still shows the instrument and chooses it alone.
  'project-lists': {
    '1.1': { has: true, skip: { 'box': 'the list has no empty space to start a box from: Shift+click chooses a run; on touch a long press then drag draws one' } },
    // Moving, cutting, deleting and nudging renumber every note that uses the items, one undo step (tested below).
    '1.2': { has: true, skip: { 'resize': 'an item is one place in the list: nothing to lengthen' } },
    '1.3': 'has',
    '1.4': { has: true, skip: { 'pitch': 'an instrument has no pitch: Left and Right do nothing in the list', 'length': 'an instrument is one place in the list' } },
  },
  // The arpeggios and moves lists: as the instruments list (a plain click still opens the item).
  'project-arpeggios': {
    '1.1': { has: true, skip: { 'box': 'as the instruments list' } },
    '1.2': { has: true, skip: { 'resize': 'an item is one place in the list: nothing to lengthen' } },
    '1.3': 'has',
    '1.4': { has: true, skip: { 'pitch': 'an arpeggio has no pitch: Left and Right do nothing in the list', 'length': 'an arpeggio is one place in the list' } },
  },
  'project-moves': {
    '1.1': { has: true, skip: { 'box': 'as the instruments list' } },
    '1.2': { has: true, skip: { 'resize': 'an item is one place in the list: nothing to lengthen' } },
    '1.3': 'has',
    '1.4': { has: true, skip: { 'pitch': 'a move has no pitch: Left and Right do nothing in the list', 'length': 'a move is one place in the list' } },
  },
  'mixer': {
    '1.1': notYet('nothing of this kind here'), '1.2': notYet('nothing of this kind here'), '1.3': notYet('nothing of this kind here'), '1.4': notYet('nothing of this kind here'),
  },
  // The bars of the Sound stage's Draw view, chosen with the Select tool (the pencil draws, section 5);
  // the choice is one run of bars, as the tracker's block. The Lanes view and the move editor: 'sound-lanes'.
  'sound-editors': {
    '1.1': { has: true, skip: { 'toggle': 'the choice is one run of bars, as the tracker\'s block: Ctrl+click widens it, as Shift does' } },
    '1.2': { has: true, skip: { 'resize': 'a bar is one step of the sound: nothing of its own to lengthen' } },
    '1.3': 'has',
    '1.4': { has: true, skip: { 'pitch': 'a step has no pitch: Up and Down make the chosen bars louder or softer (tested below)', 'length': 'a bar is one step of the sound' } },
  },
  // The steps of the Lanes view's lanes and of the move editor: they draw with a plain press and their boards give
  // no Select tool, so Shift chooses (1.1); the choice is one run of one lane, as the Draw view's.
  'sound-lanes': {
    '1.1': { has: true, skip: { 'click chooses only it': 'a plain click draws (section 5): Shift+click chooses', 'toggle': 'as the Draw view: Ctrl+click widens the run', 'box': 'a Shift+drag chooses the run it crosses (tested below)', 'Ctrl+A chooses all, Esc clears': 'Ctrl+A chooses the whole lane, not every lane (tested below)' } },
    '1.2': { has: true, skip: { 'resize': 'a step is one frame: the lane\'s length has its own handle' } },
    '1.3': 'has',
    '1.4': { has: true, skip: { 'pitch': 'a step\'s value goes up or down by one with Up and Down (tested below); there is no octave', 'length': 'a step is one frame' } },
  },
  // The Arpeggio Builder's steps (Pro Chords stage): a plain click sets a note (section 5), so steps are chosen
  // with Ctrl+click or Ctrl+drag, Shift+click, Ctrl+A, a long press then drag, or a step's menu; the choice is one
  // run of steps (tests/e2e/arp-steps-clipboard-responsive.spec.js).
  'arp-steps': {
    '1.1': { has: true, skip: { 'click chooses only it': 'a plain click sets a note: Ctrl+click chooses', 'toggle': 'the choice is one run of steps: Ctrl+click starts a run there, Shift+click widens it', 'box': 'a drag over the steps sets notes: Ctrl+drag chooses the run it crosses (own spec); on touch a long press then drag draws a box' } },
    '1.2': none('a step is a place in the arpeggio: Cut and Paste move steps; nothing to drag or lengthen'),
    '1.3': 'has',
    '1.4': none('a step does not move: its note is set by a click, and the arpeggio\'s speed sets its length'),
  },
  // The sound effects designer's lanes: a plain press draws (1.11), so a run of whole frames is chosen with
  // Ctrl+press or Ctrl+drag, Shift+click, Ctrl+A, a long press then drag, or a frame's menu
  // (tests/e2e/sfx-frames-clipboard-responsive.spec.js).
  'sfx-lanes': {
    '1.1': { has: true, skip: { 'click chooses only it': 'a plain press draws: Ctrl+click chooses', 'toggle': 'the choice is one run of frames: Ctrl+click starts a run there, Shift+click widens it', 'box': 'a drag draws: Ctrl+drag chooses the run it crosses (own spec); on touch a long press then drag draws a box' } },
    '1.2': none('a frame is a place in the effect: Cut and Paste move frames; the effect\'s length is its frames'),
    '1.3': 'has',
    '1.4': none('a frame does not move: its values are drawn or typed'),
  },
  // The sound effects list: a plain click opens the effect, plays it and chooses it alone.
  'sfx-list': {
    '1.1': { has: true, skip: { 'box': 'the list has no empty space to start a box from: Shift+click chooses a run; on touch a long press then drag draws one' } },
    '1.2': notYet('a drag does not move an effect yet: Move up and Move down are in its menu, and the arrows move the chosen effects'),
    '1.3': 'has',
    '1.4': { has: true, skip: { 'pitch': 'an effect has no pitch', 'length': 'an effect is one place in the list' } },
  },
  // Songs in this project: a plain click chooses the song alone (Enter or its menu opens it); a mouse drags a row
  // from anywhere on it, a finger from its handle.
  'songs-list': {
    '1.1': { has: true, skip: { 'box': 'the list has no empty space to start a box from: Shift+click chooses a run; on touch a long press then drag draws one' } },
    '1.2': { has: true, skip: { 'Ctrl+drag copies, the pointer says copy': 'a song is copied with Duplicate or Copy and Paste: a drag only moves it', 'resize': 'a song is one place in the list' } },
    '1.3': 'has',
    '1.4': { has: true, skip: { 'pitch': 'a song has no pitch', 'length': 'a song is one place in the list' } },
  },
};
// end of TABLE

// ---- how each view is opened and given three items, at times 0, 4 and 8
// (rolls and the tracker: rows; Song: blocks in order)

async function ready(page) {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.ui.app.store.set({ start: false }));
}

// My sounds in Simple with four sounds of the user's own, kept in this browser (the question about keeping
// them already answered).
async function openMySounds(page) {
  await ready(page);
  await page.evaluate(() => window.App.platform.ready().then((a) => Promise.all([
    a.setSetting('my-sounds', ['Glass', 'Bell', 'Low', 'Reed'].map((n, i) => ({ id: 'mine-' + (i + 1), name: n, category: 'lead', added: 10 - i, from: { how: 'made' }, sound: { volume: 'F|C' } }))),
    a.setSetting('my-sounds-store', 'yes'), a.setSetting('my-sounds-warned', true)
  ])));
  await page.reload();
  await page.evaluate(() => window.App.ui.app.ready);
  if (await page.locator('.dialog.restore').count()) await page.keyboard.press('Escape');
  await page.evaluate(() => window.App.ui.app.store.set({ start: false, view: 'simple', stage: 'sounds', part: 'tune' }));
  await page.locator('section.sounds .sound-family', { hasText: 'My sounds' }).click();
  await expect(page.locator('[data-ia-view="my-sounds"] [data-ia-item]').nth(3)).toBeVisible();
}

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

// A 32-row block with three eighth notes on channel A (C5, B4, A4 at rows 0, 4 and 8), in a score mode.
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
    s.set(Object.assign({ view: 'pro', stage: 'write', position: 0, row: 16, channel: 0, editMode: true, entryValue: 'eighth', entryDot: false }, m));
  }, mode);
  await expect(page.locator(last)).toBeVisible();
}

// The Sound stage's Lanes view: a lane sound whose volume lane is 15 13 11 9 7, and a move to edit.
async function openLanes(page, move) {
  await ready(page);
  await page.evaluate(async (mv) => {
    const App = window.App, s = App.ui.app.store;
    s.set({ view: 'pro' });
    await App.load('pro');
    await App.load('instrument');
    const song = App.core.createSong({ rows: 16 });
    song.samples = [{ name: 'Lanes', lanes: {
      volume: { steps: [15, 13, 11, 9, 7].map((v) => ({ volume: v })), loop: 4 },
      switches: { steps: [{ tone: true }], hold: true },
      pitch: { steps: [0, 2, 4], loop: 0 }
    } }]; window.App.core.storeInstruments(song);
    song.moves = [{ name: 'Wobble', steps: [0, 1, 2, 3, 4], loop: 0 }];
    s.setSong(song);
    s.set({ instrument: 0, stage: 'sound', library: false, move: mv ? 0 : null, moveFor: mv ? 0 : null });
  }, !!move);
  await expect(page.locator(`[data-ia-view="sound-lanes"] [data-ia-item="${move ? 'move' : 'volume'}:4"]`)).toBeVisible();
}

const VIEWS = {
  // Three notes on track A, C5, B4 and A4 at rows 0, 4 and 8, a step each, in the Timeline layout's roll.
  'timeline-roll': {
    async open(page) {
      await ready(page);
      await page.evaluate(async () => {
        const App = window.App, s = App.ui.app.store;
        const song = App.core.createSong({ rows: 32, speed: 6 });
        [0, 4, 8].forEach((r, i) => { song.patterns[0].channels['1A'][r] = { note: [72, 71, 69][i], sample: 0 }; song.patterns[0].channels['1A'][r + 1] = { note: 'off' }; });
        s.setSong(song);
        await App.load('pro');
        s.set({ view: 'pro', stage: 'write', position: 0, row: 0, channel: 0, snap: 'step' });
        App.ui.chooseLayout(s, 'timeline');
      });
      if (await page.evaluate(() => window.App.ui.app.store.state.layoutClass) === 'phone') test.skip(true, 'the Timeline layout has no phone board: on a sideways phone its roll lies below the screen');
      await expect(page.locator('[data-ia-view="timeline-roll"] [data-ia-item="0:8"]')).toBeVisible();
    },
    // With Shift held, from an empty place after the second note and above the first back to below the
    // second: the first two notes.
    async box(page) {
      const a = await item(page, 'timeline-roll', '0:0').boundingBox();
      const b = await item(page, 'timeline-roll', '0:4').boundingBox();
      await page.keyboard.down('Shift');
      await page.mouse.move(b.x + b.width + 6, a.y - 4);
      await page.mouse.down();
      await page.mouse.move(a.x + 4, b.y + b.height + 2, { steps: 8 });
      await page.mouse.up();
      await page.keyboard.up('Shift');
      return ['0:0', '0:4'];
    },
  },
  // Three notes on channel A, C5, B4 and A4 at rows 0, 4 and 8, a step each, in the Pro roll (a channel holds
  // one note at a time: a copy one step on is clear of its original).
  'pro-roll': {
    async open(page) {
      await ready(page);
      await page.evaluate(async () => {
        const App = window.App, s = App.ui.app.store;
        const song = App.core.createSong({ rows: 32, speed: 6 });
        [0, 4, 8].forEach((r, i) => { song.patterns[0].channels['1A'][r] = { note: [72, 71, 69][i], sample: 0 }; song.patterns[0].channels['1A'][r + 1] = { note: 'off' }; });
        s.setSong(song);
        await App.load('pro');
        s.set({ view: 'pro', proLayout: 'standard', displayMode: 'roll', position: 0, row: 0, channel: 0, snap: 'step' });
      });
      await expect(page.locator('[data-ia-view="pro-roll"] [data-ia-item="0:8"]')).toBeVisible();
    },
    // With Shift held, from an empty place after the second note and above the first back to below the
    // second: the first two notes.
    async box(page) {
      const a = await item(page, 'pro-roll', '0:0').boundingBox();
      const b = await item(page, 'pro-roll', '0:4').boundingBox();
      await page.keyboard.down('Shift');
      await page.mouse.move(b.x + b.width + 6, a.y - 20);
      await page.mouse.down();
      await page.mouse.move(a.x + 4, b.y + b.height + 4, { steps: 8 });
      await page.mouse.up();
      await page.keyboard.up('Shift');
      return ['0:0', '0:4'];
    },
  },
  'sound-lanes': {
    open: (page) => openLanes(page),
    // A plain click draws: Shift+click chooses.
    pick: (page, name, id) => item(page, name, id).click({ modifiers: ['Shift'] }),
    async beforeDrag(page, name, id) { await item(page, name, id).click({ modifiers: ['Shift'] }); },
    noTouch: 'a tap draws (section 5): on touch steps are chosen by a long press then drag (tested), or with the Choose switch',
    // The choice is one run of one lane: a box over two lanes chooses the frames it crosses in the lane it starts in.
    // (The box runs from the first item on screen to the middle of the last.)
    boxed: (list) => { const end = Number(list[list.length - 1].split(':')[1]); return list.filter((id) => id.split(':')[0] === list[0].split(':')[0] && Number(id.split(':')[1]) <= end); },
  },
  'simple-roll': {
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
    // The roll draws on a plain click on empty space (section 5): the box is
    // drawn with Shift held. From row 6 above the tune to row 0 below its
    // second note: the first two notes.
    async box(page) {
      const grid = page.getByRole('group', { name: 'Piano roll' });
      const at = async (row, note) => {
        const key = page.locator(`.roll-key[data-note="${note}"]`);
        await key.evaluate((e) => e.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
        const g = await grid.boundingBox();
        const steps = Number(await grid.getAttribute('data-steps'));
        const k = await key.boundingBox();
        return { x: g.x + (row + 0.5) * (g.width / steps), y: k.y + k.height / 2 };
      };
      const from = await at(6, 74), to = await at(0, 70);
      await page.keyboard.down('Shift');
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move(to.x - 4, to.y + 4, { steps: 8 });
      await page.mouse.up();
      await page.keyboard.up('Shift');
      return (await ids(page, 'simple-roll')).slice(0, 2);
    },
  },
  'drum-grid': {
    async open(page) {
      await ready(page);
      await page.evaluate(() => {
        const s = window.App.ui.app.store;
        const song = window.App.core.createSong({ rows: 32 });
        song.speed = 6;
        song.patterns[0].parts = { drums: [{ row: 0, drum: 'kick' }, { row: 4, drum: 'kick' }, { row: 8, drum: 'kick' }] };
        s.setSong(song);
        s.set({ view: 'simple', stage: 'write', part: 'drums', tool: 'select' });
      });
      await expect(page.locator('[data-ia-view="drum-grid"] [data-ia-item="kick:8"]')).toBeVisible();
    },
    // With the Select tool a drag from an empty box draws the box: from step 12 back to the middle of step 4.
    async box(page) {
      const from = await page.locator('.drum-box[data-drum="kick"][data-step="12"]').boundingBox();
      const to = await item(page, 'drum-grid', 'kick:4').boundingBox();
      await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
      await page.mouse.down();
      await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2 + 2, { steps: 8 });
      await page.mouse.up();
      return ['kick:4', 'kick:8'];
    },
  },
  'chord-row': {
    async open(page) {
      await ready(page);
      await page.evaluate(() => {
        const s = window.App.ui.app.store;
        // Bars of eight steps, so six of them are on screen at every size.
        const song = window.App.core.createSong({ rows: 48 });
        song.speed = 6;
        song.rowsPerBeat = 2;
        song.patterns[0].chords = [{ bar: 0, root: 0, quality: 'major' }, { bar: 2, root: 9, quality: 'minor' }, { bar: 4, root: 7, quality: 'major' }];
        s.setSong(song);
        s.set({ view: 'simple', stage: 'write', chordBar: 0, chordHalf: 0, backingOpen: true });
      });
      await expect.poll(async () => (await ids(page, 'chord-row')).length).toBe(3);
    },
    // A tablet shows one bar at a time: its bar buttons bring a chord into view (a phone shows no chord row).
    async reveal(page, id) {
      const next = await page.evaluate(() => window.App.ui.t('write.bar-next'));
      const prev = await page.evaluate(() => window.App.ui.t('write.bar-prev'));
      // -1: left of the view, 1: right of it, 0: its middle in view.
      const where = () => item(page, 'chord-row', id).evaluate((el) => { const v = el.closest('.chord-view').getBoundingClientRect(); const r = el.getBoundingClientRect(); const mid = (r.left + r.right) / 2; return mid < v.left ? -1 : (mid > v.right ? 1 : 0); });
      for (let i = 0; i < 8; i++) {
        const w = await where();
        if (!w) return;
        await page.getByRole('button', { name: w > 0 ? next : prev }).first().tap();
        await page.evaluate(() => new Promise((r) => window.requestAnimationFrame(() => window.requestAnimationFrame(r))));
      }
    },
    // From the bar with no chord after the last back to the middle of the second chord.
    async box(page) {
      const from = await page.locator('.chord-slot[data-bar="5"]').boundingBox();
      const to = await item(page, 'chord-row', 'bar2').boundingBox();
      await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
      await page.mouse.down();
      await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2 + 2, { steps: 8 });
      await page.mouse.up();
      return ['bar2', 'bar4'];
    },
  },
  'song-parts': {
    async open(page) {
      await ready(page);
      await page.evaluate(() => {
        const s = window.App.ui.app.store;
        const song = window.App.core.createSong({ rows: 16 });
        const base = song.patterns[0];
        song.patterns = [0, 1, 2].map((i) => { const p = JSON.parse(JSON.stringify(base)); p.name = 'B' + i; p.parts = { tune: [{ row: 0, length: 4, note: 60 + i }] }; return p; });
        song.positions = [0, 1, 2];
        s.setSong(song);
        s.set({ view: 'simple', stage: 'song' });
      });
      await expect(page.locator('section.song-stage .song-bar[data-ia-item]').first()).toBeVisible();
    },
    pick: (page, name, id) => item(page, name, id).click({ modifiers: ['Control'] }),
    // The bars are a grid (parts down, blocks across): the box from the first bar on screen to the last
    // touches the parts and blocks between them only (a bar covered at the corner is not the last).
    boxed: (list) => {
      const PARTS = ['tune', 'chords', 'bass', 'drums'];
      const at = (id) => ({ p: PARTS.indexOf(id.split(':')[0]), b: Number(id.split(':')[1]) });
      const a = at(list[0]), z = at(list[list.length - 1]);
      return list.filter((id) => { const k = at(id); return k.p >= Math.min(a.p, z.p) && k.p <= Math.max(a.p, z.p) && k.b >= Math.min(a.b, z.b) && k.b <= Math.max(a.b, z.b); });
    },
    noTouch: 'a tap opens the part in Write (section 2): on touch bars are chosen with the Choose switch or a long press then drag (own spec)',
  },
  'song-blocks': {
    async open(page) {
      await ready(page);
      await page.evaluate(() => {
        const s = window.App.ui.app.store;
        const song = window.App.core.createSong({ rows: 16 });
        const base = song.patterns[0];
        song.patterns = [0, 1, 2].map((i) => { const p = JSON.parse(JSON.stringify(base)); p.name = 'B' + i; p.channels['1A'][0] = { note: 60 + i }; return p; });
        song.positions = [0, 1, 2];
        s.setSong(song);
        s.set({ view: 'simple', stage: 'song' });
      });
      await expect(page.locator('section.song-stage .song-block').first()).toBeVisible();
    },
    // From the empty end of the row back to the middle of the second block.
    async box(page) {
      const track = await page.locator('[data-ia-view="song-blocks"]').first().boundingBox();
      const all = await ids(page, 'song-blocks');
      const last = await item(page, 'song-blocks', all[2]).boundingBox();
      const second = await item(page, 'song-blocks', all[1]).boundingBox();
      const y = last.y + last.height / 2;
      await page.mouse.move(Math.min(track.x + track.width - 3, last.x + last.width + 12), y);
      await page.mouse.down();
      await page.mouse.move(second.x + second.width / 2, y + 2, { steps: 8 });
      await page.mouse.up();
      return all.slice(1);
    },
  },
  'sounds': {
    async open(page) {
      await ready(page);
      await page.evaluate(() => window.App.ui.app.store.set({ view: 'simple', stage: 'sounds', part: 'tune' }));
      await expect(page.locator('[data-ia-view="sounds"] .sound-card[data-ia-item]').nth(2)).toBeVisible();
    },
    // Two cards side by side: from just under the second (the gap between rows) back to the middle of the first.
    async box(page) {
      const all = await ids(page, 'sounds');
      for (let i = 0; i + 1 < all.length; i++) {
        const a = await item(page, 'sounds', all[i]).boundingBox();
        const b = await item(page, 'sounds', all[i + 1]).boundingBox();
        if (Math.abs(a.y - b.y) > 1) continue;
        await page.mouse.move(b.x + b.width / 2, b.y + b.height + 4);
        await page.mouse.down();
        await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2, { steps: 8 });
        await page.mouse.up();
        return [all[i], all[i + 1]];
      }
      throw new Error('no two cards side by side');
    },
  },
  'my-sounds': {
    open: (page) => openMySounds(page),
    // The cards are a grid whose columns follow the width: the box from the first card to the middle of the last
    // touches the cards whose rectangles meet it (1.1: everything it touches is chosen).
    boxed: (list, { on, from, to }) => on.filter(({ b }) => b.x <= Math.max(from.x, to.x) && b.x + b.width >= Math.min(from.x, to.x) && b.y <= Math.max(from.y, to.y) && b.y + b.height >= Math.min(from.y, to.y)).map((x) => x.id),
    // Two cards side by side: from just under the second back to the middle of the first.
    async box(page) {
      const all = await ids(page, 'my-sounds');
      for (let i = 0; i + 1 < all.length; i++) {
        const a = await item(page, 'my-sounds', all[i]).boundingBox();
        const b = await item(page, 'my-sounds', all[i + 1]).boundingBox();
        if (Math.abs(a.y - b.y) > 1) continue;
        await page.mouse.move(b.x + b.width / 2, b.y + b.height + 4);
        await page.mouse.down();
        await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2, { steps: 8 });
        await page.mouse.up();
        return [all[i], all[i + 1]];
      }
      throw new Error('no two cards side by side');
    },
  },
  'project-lists': {
    choose: '.section-head[data-section="instruments"] .ia-choose',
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
  },
  'notation': {
    async open(page) {
      await ready(page);
      await page.evaluate(async () => {
        const App = window.App, s = App.ui.app.store;
        const song = App.core.createSong({ rows: 32, speed: 6 });
        song.key = { fifths: 0, mode: 'major' };
        [0, 4, 8].forEach((r, i) => { song.patterns[0].channels['1A'][r] = { note: [72, 71, 69][i], sample: 0 }; song.patterns[0].channels['1A'][r + 2] = { note: 'off' }; });
        s.setSong(song);
        await App.load('pro');
        s.set({ view: 'pro', stage: 'write', displayMode: 'notation', position: 0, row: 16, channel: 0, editMode: true, entryValue: 'eighth', entryDot: false });
      });
      await expect(page.locator('[data-ia-view="notation"] [data-ia-item="A:8"]')).toBeVisible();
    },
    // Pressed on the note's head (the middle of a note's drawing can be empty paper).
    itemPart: '.vf-notehead',
    // Paste goes to the cursor: an empty place after the notes.
    async beforePaste(page) { await page.evaluate(() => window.App.ui.app.store.set({ position: 0, row: 16 })); },
  },
  'tab': {
    open: (page) => openScore(page, { displayMode: 'tab' }, '[data-ia-view="tab"] [data-ia-item="A:8"]'),
    // Pressed on the fret's number.
    itemPart: 'text >> nth=0',
    async beforePaste(page) { await page.evaluate(() => window.App.ui.app.store.set({ position: 0, row: 16 })); },
  },
  'split': {
    async open(page) {
      // Split has no chip on a phone (mode-chips.js): one pane at a time.
      await ready(page);
      if (await page.evaluate(() => window.App.ui.app.store.state.layoutClass) === 'phone') test.skip(true, 'a phone has no Split view');
      await openScore(page, { displayMode: 'split', splitTop: 'tracker', splitBottom: 'notation', linkSelection: true }, '[data-ia-view="split"] [data-ia-item="A:8"]');
    },
    itemPart: '.vf-notehead',
    async beforePaste(page) { await page.evaluate(() => window.App.ui.app.store.set({ position: 0, row: 16 })); },
  },
  'arrange': {
    async open(page) {
      await ready(page);
      await page.evaluate(async () => {
        const App = window.App, s = App.ui.app.store;
        s.set({ view: 'pro' });
        const song = App.core.createSong({ rows: 16 });
        const base = song.patterns[0];
        song.patterns = [0, 1, 2].map((i) => { const p = JSON.parse(JSON.stringify(base)); p.name = 'B' + i; p.channels['1A'][0] = { note: 60 + i }; p.parts = { tune: [{ row: 0, length: 4, note: 72 + i }] }; return p; });
        song.positions = [0, 1, 2];
        s.setSong(song);
        await App.load('pro');
        s.set({ stage: 'arrange', position: 0 });
      });
      await expect(page.locator('[data-ia-view="arrange"] .lane[data-part="tune"] [data-ia-item="p2"]')).toBeVisible();
    },
  },
  'project-arpeggios': {
    choose: '.section-head[data-section="arpeggios"] .ia-choose',
    open: (page) => openProjectList(page, 'arpeggios', '[data-ia-view="project-arpeggios"] [data-ia-item="a3"]'),
  },
  'project-moves': {
    choose: '.section-head[data-section="moves"] .ia-choose',
    open: (page) => openProjectList(page, 'moves', '[data-ia-view="project-moves"] [data-ia-item="m2"]'),
  },
  'sound-editors': {
    open: openSoundEditor,
    // A drag that starts inside the chosen run moves it; from anywhere else it chooses (as the tracker).
    // Chosen by a click, then Shift+click on it (so the drag's press is no double click).
    async beforeDrag(page, name, id) { await item(page, name, id).click(); await item(page, name, id).click({ modifiers: ['Shift'] }); },
    noTouch: 'on touch the Sound stage has the pencil and the line only (its tablet and phone boards hide Select): a tap draws, and bars are chosen by a long press then drag',
    // With Select a drag across bars chooses the run it crosses: from bar 1 to bar 3.
    async box(page) {
      const a = await item(page, 'sound-editors', 's1').boundingBox();
      const b = await item(page, 'sound-editors', 's3').boundingBox();
      await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
      await page.mouse.down();
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 3, { steps: 6 });
      await page.mouse.up();
      return ['s1', 's2', 's3'];
    },
  },
  'timeline-tracks': {
    async open(page) {
      await ready(page);
      await page.evaluate(async () => {
        const App = window.App, s = App.ui.app.store;
        s.set({ view: 'pro' });
        const song = App.core.createSong({ rows: 16 });
        const base = song.patterns[0];
        song.patterns = [0, 1, 2].map((i) => { const p = JSON.parse(JSON.stringify(base)); p.name = 'B' + i; p.channels['1A'][0] = { note: 60 + i }; p.channels['1A'][8] = { note: 64 + i }; return p; });
        song.positions = [0, 1, 2];
        s.setSong(song);
        await App.load('pro');
        App.ui.chooseLayout(s, 'timeline');
      });
      await expect(page.locator('[data-ia-view="timeline-tracks"] [data-ia-item="b2"]')).toBeVisible();
    },
    // From the empty lane past the song's end back to the middle of the second block.
    async box(page) {
      const lanes = await page.locator('[data-ia-view="timeline-tracks"]').boundingBox();
      const all = await ids(page, 'timeline-tracks');
      const last = await item(page, 'timeline-tracks', all[2]).boundingBox();
      const second = await item(page, 'timeline-tracks', all[1]).boundingBox();
      const y = last.y + last.height / 2;
      await page.mouse.move(Math.min(lanes.x + lanes.width - 3, last.x + last.width + 12), y);
      await page.mouse.down();
      await page.mouse.move(second.x + second.width / 2, y + 2, { steps: 8 });
      await page.mouse.up();
      return all.slice(1);
    },
  },
  'order-list': {
    // Its own switch, on the Song order heading: on a phone the project panel lies over the grid's tool row.
    choose: '.section-head[data-section="order"] .ia-choose',
    async open(page) {
      await ready(page);
      await page.evaluate(async () => {
        const App = window.App, s = App.ui.app.store;
        s.set({ view: 'pro' });
        const song = App.core.createSong({ rows: 16 });
        const base = song.patterns[0];
        song.patterns = [0, 1, 2].map((i) => { const p = JSON.parse(JSON.stringify(base)); p.name = 'B' + i; return p; });
        song.positions = [0, 1, 2];
        s.setSong(song);
        await App.load('pro');
        s.set({ panels: { left: 'docked' }, position: 0 });
      });
      // A tablet's project panel folds its lists: open Song order.
      const head = page.locator('.project .section-head[data-section="order"]');
      if (await head.getAttribute('data-open') === 'false' && await page.evaluate(() => window.App.ui.app.store.state.layoutClass) === 'tablet') await head.locator('.section-title').tap();
      await expect(page.locator('[data-ia-view="order-list"] [data-ia-item="p2"]')).toBeVisible();
    },
    // From the list's empty space after the last position back to the middle of the second.
    async box(page) {
      const last = await item(page, 'order-list', 'p2').boundingBox();
      const second = await item(page, 'order-list', 'p1').boundingBox();
      const y = last.y + last.height / 2;
      await page.mouse.move(last.x + last.width * 2, y);
      await page.mouse.down();
      await page.mouse.move(second.x + second.width / 2, y + 2, { steps: 8 });
      await page.mouse.up();
      return ['p1', 'p2'];
    },
  },
  'arp-steps': {
    open: (page) => openArpSteps(page),
    // A plain click sets a note: Ctrl+click chooses.
    pick: (page, name, id) => item(page, name, id).click({ modifiers: ['Control'] }),
    noTouch: 'a tap sets a note (section 5): on touch steps are chosen by a long press then drag (tested), or from a step\'s menu (own spec)',
  },
  'sfx-lanes': {
    open: (page) => openSfx(page),
    // A plain press draws: Ctrl+click chooses.
    pick: (page, name, id) => item(page, name, id).click({ modifiers: ['Control'] }),
    noTouch: 'a tap draws (1.11): on touch frames are chosen by a long press then drag (tested), or from a frame\'s menu (own spec)',
  },
  'sfx-list': {
    // The switch has its own line under the heading (approved boards of 12 December 2026).
    choose: '.sfx-side-choose .ia-choose',
    open: (page) => openSfx(page),
    // A copy takes the next free number after the name (sfx-model.js nameFor), as Add does.
    copyName: (p) => p + ' 2',
  },
  'songs-list': {
    choose: '.songs-stage .ia-choose',
    open: (page) => openSongsList(page),
    // A copy is named "{name} copy" (songs.copy-name).
    copyName: (p) => p + ' copy',
  },
  'tracker': {
    async open(page) { await openGrid(page, 'standard'); },
    box: gridBox,
    itemPart: '.f-note',
    // The tracker pastes at its cursor: put it on an empty cell first.
    async beforePaste(page) { await page.locator('#cell-12-1 .f-note').click(); },
    // A drag moves a chosen block (a drag from anywhere else chooses one, 1.1): the cell chosen as one.
    beforeDrag: chooseCellBlock,
  },
  'classic': {
    async open(page) { await openGrid(page, 'classic'); },
    box: gridBox,
    itemPart: '.f-note',
    async beforePaste(page) { await page.locator('#cell-12-1 .f-note').click(); },
    beforeDrag: chooseCellBlock,
  },
};

async function chooseCellBlock(page, name, id) {
  await item(page, name, id).click();
  await item(page, name, id).click({ modifiers: ['Shift'] });
}

// A drag over the cells from the first note to the second chooses that block.
async function gridBox(page) {
  const a = await page.locator('#cell-0-0 .f-note').boundingBox();
  const b = await page.locator('#cell-4-0 .f-note').boundingBox();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 });
  await page.mouse.up();
  return ['0-0', '4-0'];
}

async function openGrid(page, layout) {
  await ready(page);
  await page.evaluate(async (layout) => {
    const App = window.App;
    const s = App.ui.app.store;
    s.set({ view: 'pro' });
    const song = App.core.createSong({ rows: 16 });
    song.patterns[0].channels['1A'][0] = { note: 60 };
    song.patterns[0].channels['1A'][4] = { note: 64 };
    song.patterns[0].channels['1A'][8] = { note: 67 };
    s.setSong(song);
    await App.load('pro');
    if (layout !== 'standard') App.ui.chooseLayout(s, layout);
    s.set({ editMode: true });
  }, layout);
  await expect(page.getByRole('grid', { name: /pattern/i })).toBeVisible();
}

// ---- reading a view

const probe = (page, name) => page.evaluate((n) => JSON.parse(JSON.stringify(window.App.ui.interact.probe(n))), name);
// An item, or the part of it a press should land on (the tracker: a cell's note).
const item = (page, name, id) => {
  const el = page.locator(`[data-ia-view="${name}"] [data-ia-item="${id}"]`).first();
  return VIEWS[name] && VIEWS[name].itemPart ? el.locator(VIEWS[name].itemPart) : el;
};
const undos = (page) => page.evaluate(() => window.App.ui.app.store.history().undo);
// Chooses an item alone: a plain click, or the view's own way where a plain click draws.
const pick = (page, name, id) => (VIEWS[name] && VIEWS[name].pick ? VIEWS[name].pick(page, name, id) : item(page, name, id).click());
async function ids(page, name) { return (await probe(page, name)).items.map((i) => i.id); }
async function chosen(page, name) { return (await probe(page, name)).chosen.slice().sort(); }
const sorted = (a) => a.slice().sort();

function axisOf(p) { return p.axis || 'x'; }
// Drags an item along the time axis by `steps` grid steps.
async function dragItem(page, name, id, steps, o) {
  const opts = o || {};
  if (VIEWS[name] && VIEWS[name].beforeDrag) await VIEWS[name].beforeDrag(page, name, id);
  const p = await probe(page, name);
  const box = await item(page, name, id).boundingBox();
  const ax = axisOf(p);
  let x = box.x + box.width / 2, y = box.y + box.height / 2;
  if (opts.end) { if (ax === 'x') x = box.x + box.width - 2; else y = box.y + box.height - 2; }
  else if (ax === 'x') x = box.x + Math.min(box.width / 2, p.step / 2);
  // A little past the step, so a view that drops by the middle of what is there takes it.
  const past = opts.end ? 0 : 3;
  const dx = ax === 'x' ? steps * p.step + past : 0, dy = ax === 'y' ? steps * p.step + past : 0;
  for (const m of opts.mods || []) await page.keyboard.down(m);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx / 2, y + dy / 2, { steps: 4 });
  await page.mouse.move(x + dx, y + dy, { steps: 4 });
  if (opts.during) await opts.during();
  if (opts.escape) await page.keyboard.press('Escape');
  await page.mouse.up();
  for (const m of (opts.mods || []).slice().reverse()) await page.keyboard.up(m);
}
const shape = (items) => items.map((i) => [i.t, i.p, i.len].join('/')).sort();

// ---- the shared tests

const RULES = {
  '1.1': {
    'click chooses only it': async (page, name) => {
      const [a, , c] = await ids(page, name);
      await item(page, name, c).click();
      await item(page, name, a).click();
      expect(await chosen(page, name)).toEqual([a]);
    },
    'toggle': async (page, name) => {
      const [a, , c] = await ids(page, name);
      await item(page, name, a).click();
      await item(page, name, c).click({ modifiers: ['Control'] });
      expect(await chosen(page, name)).toEqual(sorted([a, c]));
      await item(page, name, a).click({ modifiers: ['Control'] });
      expect(await chosen(page, name)).toEqual([c]);
    },
    'Shift+click chooses the range': async (page, name) => {
      const [a, b, c] = await ids(page, name);
      await pick(page, name, a);
      await item(page, name, c).click({ modifiers: ['Shift'] });
      expect(await chosen(page, name)).toEqual(sorted([a, b, c]));
    },
    'box': async (page, name) => {
      const want = await VIEWS[name].box(page);
      expect(await chosen(page, name)).toEqual(sorted(want));
    },
    'Ctrl+A chooses all, Esc clears': async (page, name) => {
      const all = await ids(page, name);
      await pick(page, name, all[0]);
      await page.keyboard.press('Control+A');
      expect(await chosen(page, name)).toEqual(sorted(all));
      await page.keyboard.press('Escape');
      expect(await chosen(page, name)).toEqual([]);
    },
  },
  '1.2': {
    'drag moves, one undo step': async (page, name) => {
      const before = await probe(page, name);
      const a = before.items[0];
      const u = await undos(page);
      await dragItem(page, name, a.id, 1);
      const after = await probe(page, name);
      expect(after.items.length).toBe(before.items.length);
      expect(shape(after.items)).not.toEqual(shape(before.items));
      expect(await undos(page)).toBe(u + 1);
      await page.evaluate(() => window.App.ui.app.store.undo());
      expect(shape((await probe(page, name)).items)).toEqual(shape(before.items));
    },
    'Ctrl+drag copies, the pointer says copy': async (page, name) => {
      const before = await probe(page, name);
      const a = before.items[0];
      let pointer = null;
      await dragItem(page, name, a.id, 1, { mods: ['Control'], during: async () => { pointer = await page.evaluate(() => document.documentElement.getAttribute('data-ia-pointer')); } });
      expect(pointer).toBe('copy');
      const after = await probe(page, name);
      expect(after.items.length).toBe(before.items.length + 1);
      expect(shape(after.items)).toContain(shape([a])[0]);
      expect(await page.evaluate(() => document.documentElement.getAttribute('data-ia-pointer'))).toBe(null);
    },
    'Esc cancels a drag': async (page, name) => {
      const before = await probe(page, name);
      const u = await undos(page);
      await dragItem(page, name, before.items[0].id, 1, { escape: true });
      expect(shape((await probe(page, name)).items)).toEqual(shape(before.items));
      expect(await undos(page)).toBe(u);
    },
    'resize': async (page, name) => {
      const before = await probe(page, name);
      const a = before.items[0];
      await dragItem(page, name, a.id, 1, { end: true });
      const after = (await probe(page, name)).items;
      expect(after.find((i) => i.t === a.t && i.p === a.p).len).toBe(a.len + 1);
    },
  },
  '1.3': {
    'copy and paste': async (page, name) => {
      const before = await probe(page, name);
      await pick(page, name, before.items[0].id);
      await page.keyboard.press('Control+C');
      if (VIEWS[name].beforePaste) await VIEWS[name].beforePaste(page);
      await page.keyboard.press('Control+V');
      expect((await probe(page, name)).items.length).toBe(before.items.length + 1);
    },
    'duplicate': async (page, name) => {
      const before = await probe(page, name);
      const a = before.items[0];
      await pick(page, name, a.id);
      await page.keyboard.press('Control+Shift+D');
      const after = (await probe(page, name)).items;
      expect(after.length).toBe(before.items.length + 1);
      // The copy is what was chosen; a list that names its copies afresh says how (copyName).
      const p = VIEWS[name] && VIEWS[name].copyName ? VIEWS[name].copyName(a.p) : a.p;
      expect(shape(after)).toContain([a.t + a.len, p, a.len].join('/'));
    },
    'Delete removes': async (page, name) => {
      const before = await probe(page, name);
      await pick(page, name, before.items[1].id);
      await page.keyboard.press('Delete');
      expect((await probe(page, name)).items.length).toBe(before.items.length - 1);
    },
    'cut then paste': async (page, name) => {
      const before = await probe(page, name);
      await pick(page, name, before.items[1].id);
      await page.keyboard.press('Control+X');
      expect((await probe(page, name)).items.length).toBe(before.items.length - 1);
      await page.keyboard.press('Control+V');
      expect((await probe(page, name)).items.length).toBe(before.items.length);
    },
  },
  '1.4': {
    'nudge': async (page, name) => {
      const before = await probe(page, name);
      const [a, c] = before.items;
      await pick(page, name, a.id);
      await item(page, name, c.id).click({ modifiers: ['Control'] });
      await page.keyboard.press(before.axis === 'y' ? 'ArrowDown' : 'ArrowRight');
      const after = shape((await probe(page, name)).items);
      expect(after).toContain([a.t + before.unit, a.p, a.len].join('/'));
      expect(after).toContain([c.t + before.unit, c.p, c.len].join('/'));
    },
    'pitch': async (page, name) => {
      const before = await probe(page, name);
      const a = before.items[0];
      await item(page, name, a.id).click();
      await page.keyboard.press('ArrowUp');
      expect(shape((await probe(page, name)).items)).toContain([a.t, a.p + 1, a.len].join('/'));
      await page.keyboard.press('Shift+ArrowDown');
      expect(shape((await probe(page, name)).items)).toContain([a.t, a.p - 11, a.len].join('/'));
    },
    'length': async (page, name) => {
      const before = await probe(page, name);
      const a = before.items[0];
      await item(page, name, a.id).click();
      await page.keyboard.press('Shift+ArrowRight');
      expect(shape((await probe(page, name)).items)).toContain([a.t, a.p, a.len + before.unit].join('/'));
    },
  },
};

// The tracker's own keys on the choice (1.4 "Tracker and Classic also";
// section 6: insert and delete row, and interpolate).
const TRACKER_1_4 = {
  'Ctrl+Up/Down a semitone, Ctrl+Shift an octave, on the chosen cells': async (page, name) => {
    await page.locator('#cell-0-0 .f-note').click();
    await page.locator('#cell-4-0 .f-note').click({ modifiers: ['Shift'] });
    await page.keyboard.press('Control+ArrowUp');
    let p = await probe(page, name);
    expect(shape(p.items)).toEqual(shape([{ t: 0, p: 61, len: 1 }, { t: 4, p: 65, len: 1 }, { t: 8, p: 67, len: 1 }]));
    await page.keyboard.press('Control+Shift+ArrowDown');
    p = await probe(page, name);
    expect(shape(p.items)).toEqual(shape([{ t: 0, p: 49, len: 1 }, { t: 4, p: 53, len: 1 }, { t: 8, p: 67, len: 1 }]));
  },
  'Insert and Backspace add and take out a row in the channel; with Shift in every channel': async (page) => {
    const cells = () => page.evaluate(() => { const s = window.App.ui.app.store; const p = s.pattern(); return [0, 1].map((c) => window.App.core.positionCells(p)[c].map((x, r) => (x && x.note !== undefined ? r : -1)).filter((r) => r >= 0)); });
    await page.evaluate(() => { const s = window.App.ui.app.store; s.edit((sg) => { sg.patterns[0].channels['1B'][4] = { note: 50 }; return true; }); });
    await page.locator('#cell-2-0 .f-note').click();
    await page.keyboard.press('Insert');
    expect(await cells(page)).toEqual([[0, 5, 9], [4]]);
    await page.keyboard.press('Backspace');
    expect(await cells(page)).toEqual([[0, 4, 8], [4]]);
    await page.keyboard.press('Shift+Insert');
    expect(await cells(page)).toEqual([[0, 5, 9], [5]]);
    await page.keyboard.press('Shift+Backspace');
    expect(await cells(page)).toEqual([[0, 4, 8], [4]]);
  },
  'Ctrl+I fills the chosen volumes evenly': async (page) => {
    await page.evaluate(() => { const s = window.App.ui.app.store; s.edit((sg) => { const c = sg.patterns[0].channels['1A']; c[0].volume = 15; c[8].volume = 7; return true; }); });
    await page.locator('#cell-0-0 .f-volume').click();
    await page.locator('#cell-8-0 .f-volume').click({ modifiers: ['Shift'] });
    await page.keyboard.press('Control+I');
    const vols = await page.evaluate(() => window.App.ui.app.store.pattern().channels['1A'].slice(0, 9).map((x) => (x && x.volume) || null));
    expect(vols).toEqual([15, 14, 13, 12, 11, 10, 9, 8, 7]);
  },
};

// Tab's keys on the choice: its arrows move the cursor (between strings and steps), as the
// tracker's (section 5); Ctrl+Up and Down change the chosen notes a semitone, Ctrl+Shift an octave.
const TAB_1_4 = {
  'Ctrl+Up/Down a semitone, Ctrl+Shift an octave, on the chosen notes; the arrows still move the cursor': async (page, name) => {
    const [a, b] = (await probe(page, name)).items;
    await item(page, name, a.id).click();
    await item(page, name, b.id).click({ modifiers: ['Shift'] });
    await page.keyboard.press('Control+ArrowUp');
    let p = await probe(page, name);
    expect(shape(p.items)).toEqual(expect.arrayContaining([[a.t, a.p + 1, a.len].join('/'), [b.t, b.p + 1, b.len].join('/')]));
    await page.keyboard.press('Control+Shift+ArrowDown');
    p = await probe(page, name);
    expect(shape(p.items)).toEqual(expect.arrayContaining([[a.t, a.p - 11, a.len].join('/'), [b.t, b.p - 11, b.len].join('/')]));
    const row = await page.evaluate(() => window.App.ui.app.store.state.row);
    await page.keyboard.press('ArrowRight');
    expect(await page.evaluate(() => window.App.ui.app.store.state.row)).not.toBe(row);
    expect(shape((await probe(page, name)).items)).toEqual(shape(p.items));
  },
};

// ---- a run between the sound editors' two views (gap 12): the loudness is the one lane both count the same, 0 to 15 a frame

test.describe('a run between the Draw view and the Lanes view', () => {
  // The Lanes view's sound (instrument 0) and a table sound of four frames, loudness 12 10 8 6 (instrument 1).
  async function both(page) {
    await openLanes(page);
    await page.evaluate(() => {
      const App = window.App, s = App.ui.app.store, song = s.state.song;
      const made = App.presets.instrumentChips.make('pluck');
      made.name = 'Table';
      made.frames = [12, 10, 8, 6].map((v) => Object.assign(JSON.parse(JSON.stringify(made.frames[0])), { volume: v, pitch: 3 }));
      made.loop = 3;
      if (made.meta) delete made.meta.step;
      song.samples.push(made); window.App.core.storeInstruments(song);
      s.setSong(song);
    });
  }
  const run = (page, view, ids, cmd) => page.evaluate(([v, l, c]) => { const ia = window.App.ui.interact; ia.view(v).choose(l); return ia.command(c, v); }, [view, ids, cmd]);
  const undos = (page) => page.evaluate(() => window.App.ui.app.store.history().undo);

  test('Draw view frames pasted into the Lanes view go into its loudness lane after the run chosen, one undo step', async ({ page }, info) => {
    test.skip(!!info.project.use.hasTouch, 'the keys path: desktop projects (touch reaches the same commands from the menu)');
    await both(page);
    await page.evaluate(() => window.App.ui.app.store.set({ instrument: 1 }));
    await expect(page.locator('[data-ia-view="sound-editors"] [data-ia-item="s3"]').first()).toBeVisible();
    await run(page, 'sound-editors', ['s1', 's2'], 'copy');
    await page.evaluate(() => window.App.ui.app.store.set({ instrument: 0 }));
    await expect(page.locator('[data-ia-view="sound-lanes"] [data-ia-item="volume:4"]')).toBeVisible();
    const u = await undos(page);
    await run(page, 'sound-lanes', ['volume:1'], 'paste');
    expect(await page.evaluate(() => window.App.core.instrumentForm.soundLanes(window.App.ui.app.store.state.song.samples[0]).volume.steps.map((x) => x.volume))).toEqual([15, 13, 10, 8, 11, 9, 7]);
    // The pitch lane is not touched: a Draw view's pitch counts differently.
    expect(await page.evaluate(() => window.App.core.instrumentForm.soundLanes(window.App.ui.app.store.state.song.samples[0]).pitch.steps)).toEqual([0, 2, 4]);
    expect(await undos(page)).toBe(u + 1);
  });

  test('a run of the Lanes view\'s loudness pasted into the Draw view adds frames like the one before, one undo step; another lane\'s run does not paste there', async ({ page }, info) => {
    test.skip(!!info.project.use.hasTouch, 'the keys path: desktop projects (touch reaches the same commands from the menu)');
    await both(page);
    await run(page, 'sound-lanes', ['volume:0', 'volume:1'], 'copy');
    await page.evaluate(() => window.App.ui.app.store.set({ instrument: 1 }));
    await expect(page.locator('[data-ia-view="sound-editors"] [data-ia-item="s3"]').first()).toBeVisible();
    const u = await undos(page);
    await run(page, 'sound-editors', ['s1'], 'paste');
    const frames = () => page.evaluate(() => window.App.core.instrumentForm.editable(window.App.ui.app.store.state.song.samples[1]).frames.map((f) => [f.volume, f.pitch]));
    expect(await frames(page)).toEqual([[12, 3], [10, 3], [15, 3], [13, 3], [8, 3], [6, 3]]);
    expect(await undos(page)).toBe(u + 1);
    await page.evaluate(() => window.App.ui.app.store.set({ instrument: 0 }));
    await expect(page.locator('[data-ia-view="sound-lanes"] [data-ia-item="pitch:2"]')).toBeVisible();
    await run(page, 'sound-lanes', ['pitch:0', 'pitch:1'], 'copy');
    await page.evaluate(() => window.App.ui.app.store.set({ instrument: 1 }));
    await expect(page.locator('[data-ia-view="sound-editors"] [data-ia-item="s3"]').first()).toBeVisible();
    await run(page, 'sound-editors', ['s1'], 'paste');
    expect((await frames(page)).length).toBe(6);
    expect(await undos(page)).toBe(u + 1);
  });
});

// ---- the drum grid's own (DSK rule: a plain click with the pencil still places a hit)

test.describe('drum grid', () => {
  const levels = (page) => page.evaluate(() => (window.App.ui.app.store.state.song.patterns[0].parts.drums || []).map((x) => [x.row, x.drum, x.level || 2].join('/')).sort());
  test('with the pencil a click adds or takes away a hit; Shift+click chooses; Up and Down change the chosen hits\' loudness; Esc lets them go', async ({ page }, info) => {
    test.skip(isTouch(info), 'mouse and keys: desktop projects');
    await VIEWS['drum-grid'].open(page);
    await page.evaluate(() => window.App.ui.app.store.set({ tool: 'draw' }));
    const box = (step) => page.locator(`.drum-box[data-drum="kick"][data-step="${step}"]`);
    await box(2).click();
    expect(await levels(page)).toEqual(['0/kick/2', '2/kick/2', '4/kick/2', '8/kick/2']);
    expect(await chosen(page, 'drum-grid')).toEqual([]);
    // (A second press on the same box at once is a double click: a Shift press comes between.)
    await box(0).click({ modifiers: ['Shift'] });
    expect(await chosen(page, 'drum-grid')).toEqual(['kick:0']);
    await box(2).click();
    expect(await levels(page)).toEqual(['0/kick/2', '4/kick/2', '8/kick/2']);
    expect(await chosen(page, 'drum-grid')).toEqual([]);
    await box(0).click({ modifiers: ['Shift'] });
    await box(4).click({ modifiers: ['Shift'] });
    expect(await chosen(page, 'drum-grid')).toEqual(['kick:0', 'kick:4']);
    await page.keyboard.press('ArrowUp');
    expect(await levels(page)).toEqual(['0/kick/3', '4/kick/3', '8/kick/2']);
    await page.keyboard.press('Shift+ArrowDown');
    expect(await levels(page)).toEqual(['0/kick/1', '4/kick/1', '8/kick/2']);
    await page.keyboard.press('Escape');
    expect(await chosen(page, 'drum-grid')).toEqual([]);
    // A drag of a chosen hit moves it with the pencil too; a drag of one not chosen sets its loudness.
    await box(8).click({ modifiers: ['Shift'] });
    const b8 = await box(8).boundingBox();
    const step = (await probe(page, 'drum-grid')).step;
    await page.mouse.move(b8.x + b8.width / 2, b8.y + b8.height / 2);
    await page.mouse.down();
    await page.mouse.move(b8.x + b8.width / 2 + step * 2 + 3, b8.y + b8.height / 2, { steps: 6 });
    await page.mouse.up();
    expect(await levels(page)).toEqual(['0/kick/1', '10/kick/2', '4/kick/1']);
  });
  test('its menu: Copy this bar\'s beat, Paste beat in another bar; the Edit rows act on the chosen hits', async ({ page }, info) => {
    test.skip(isTouch(info), 'mouse: desktop projects');
    await VIEWS['drum-grid'].open(page);
    const box = (step) => page.locator(`.drum-box[data-drum="kick"][data-step="${step}"]`);
    const menu = page.locator('.ia-menu');
    await box(1).click({ button: 'right' });
    await menu.locator('[data-ia-cmd="drum.copy-beat"]').click();
    await box(16).scrollIntoViewIfNeeded();
    await box(16).click({ button: 'right' });
    await menu.locator('[data-ia-cmd="drum.paste-beat"]').click();
    expect(await levels(page)).toEqual(['0/kick/2', '16/kick/2', '20/kick/2', '24/kick/2', '4/kick/2', '8/kick/2']);
    expect(await chosen(page, 'drum-grid')).toEqual(['kick:16', 'kick:20', 'kick:24']);
    // A right click on a hit not chosen chooses it alone; Delete removes it.
    await box(4).scrollIntoViewIfNeeded();
    await box(4).click({ button: 'right' });
    expect(await chosen(page, 'drum-grid')).toEqual(['kick:4']);
    await menu.locator('[data-ia-cmd="remove"]').click();
    expect(await levels(page)).toEqual(['0/kick/2', '16/kick/2', '20/kick/2', '24/kick/2', '8/kick/2']);
  });
});

// ---- the chord row's own

test.describe('chord row', () => {
  const list = (page) => page.evaluate(() => window.App.ui.app.store.pattern().chords.map((c) => [c.bar, c.half || 0, c.root, c.quality].join('/')));
  test('Up and Down move the chosen chords a semitone; Shift+Right is Longer; its menu: Kind, Longer, Shorter, Remove; a double click opens the picker', async ({ page }, info) => {
    test.skip(isTouch(info), 'mouse and keys: desktop projects');
    await VIEWS['chord-row'].open(page);
    await item(page, 'chord-row', 'bar0').click();
    await page.keyboard.press('ArrowUp');
    expect(await list(page)).toEqual(['0/0/1/major', '2/0/9/minor', '4/0/7/major']);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Shift+ArrowRight');
    expect(await list(page)).toEqual(['0/0/0/major', '1/0/0/major', '2/0/9/minor', '4/0/7/major']);
    const menu = page.locator('.ia-menu');
    await item(page, 'chord-row', 'bar4').click({ button: 'right' });
    expect(await chosen(page, 'chord-row')).toEqual(['bar4']);
    await menu.locator('[data-ia-cmd="chord.kind.minor"]').click();
    expect(await list(page)).toContain('4/0/7/minor');
    await item(page, 'chord-row', 'bar4').click({ button: 'right' });
    await menu.locator('[data-ia-cmd="chord.shorter"]').click();
    expect(await list(page)).toEqual(['0/0/0/major', '1/0/0/major', '2/0/9/minor', '4/0/7/minor', '4/1/7/minor']);
    await page.locator('.chord-slot[data-bar="4"][data-half="1"]').click({ button: 'right' });
    await menu.locator('[data-ia-cmd="chord.remove"]').click();
    expect(await list(page)).toEqual(['0/0/0/major', '1/0/0/major', '2/0/9/minor', '4/0/7/minor']);
    // The rows in section 2's order, the Edit rows after Play.
    await item(page, 'chord-row', 'bar2').click({ button: 'right' });
    const rows = await menu.locator('[data-ia-cmd]').evaluateAll((els) => els.map((e) => e.getAttribute('data-ia-cmd')));
    expect(rows).toEqual(['chord.change', 'chord.kind.major', 'chord.kind.minor', 'chord.longer', 'chord.shorter', 'chord.remove', 'chord.fill-from', 'play.choice', 'play.from-here', 'cut', 'copy', 'paste', 'duplicate', 'remove', 'what']);
    await page.keyboard.press('Escape');
    await item(page, 'chord-row', 'bar2').dblclick();
    // a chord opens the full chord selector (EDT-028), the chord chosen under it
    await expect(page.locator('.backing-selector')).toBeVisible();
    expect(await page.evaluate(() => window.App.ui.app.store.state.chordBar)).toBe(2);
  });
});

// ---- paste between views (1.3: notes between the rolls and the tracker)

test.describe('sounds', () => {
  test('a plain click uses the sound and chooses it alone; Ctrl+click only chooses; Copy then Paste and the menu\'s Keep in My sounds keep every chosen sound', async ({ page }, info) => {
    test.skip(isTouch(info), 'mouse and keys: desktop projects');
    await VIEWS.sounds.open(page);
    const [a, b, c] = await ids(page, 'sounds');
    const used = () => page.evaluate(() => { const s = window.App.ui.app.store.state; return window.App.ui.soundsModel.choiceOf(s.song, 'tune').id; });
    await item(page, 'sounds', b).click();
    expect(await used()).toBe(b);
    await item(page, 'sounds', c).click({ modifiers: ['Control'] });
    expect(await used()).toBe(b);
    expect(await chosen(page, 'sounds')).toEqual(sorted([b, c]));
    await page.keyboard.press('Control+C');
    await page.keyboard.press('Control+V');
    // The first sound kept asks whether My sounds stays in this browser (my-sounds.md 2).
    await page.getByRole('dialog').getByRole('button').first().click();
    await item(page, 'sounds', a).click({ button: 'right' });
    await page.locator('.ia-menu [data-ia-cmd="keep"]').click();
    // The family button counts My sounds: the two pasted and the one kept.
    await expect(page.locator('.sound-family[data-family="mine"]')).toHaveText(/^My sounds\D*3$/);
  });
});

// ---- the sound editors' own: Up and Down change the chosen bars' loudness

test.describe('sound editors', () => {
  test('Up and Down make the chosen bars louder or softer by one, one undo step each; Esc lets them go', async ({ page }, info) => {
    test.skip(isTouch(info), 'mouse and keys: desktop projects');
    await openSoundEditor(page);
    const vols = () => page.evaluate(() => window.App.core.instrumentForm.editable(window.App.ui.app.store.state.song.samples[0]).frames.map((f) => f.volume));
    await item(page, 'sound-editors', 's1').click();
    await item(page, 'sound-editors', 's2').click({ modifiers: ['Shift'] });
    const u = await undos(page);
    await page.keyboard.press('ArrowDown');
    expect(await vols()).toEqual([15, 12, 10, 9, 7, 5, 3, 1]);
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    expect(await vols()).toEqual([15, 14, 12, 9, 7, 5, 3, 1]);
    expect(await undos(page)).toBe(u + 3);
    await page.keyboard.press('Escape');
    expect(await chosen(page, 'sound-editors')).toEqual([]);
  });
});

test.describe('sound lanes', () => {
  const vols = (page) => page.evaluate(() => { const r = window.App.core.instrumentForm.editable(window.App.ui.app.store.state.song.samples[0]); return r.lanes ? r.lanes.volume.steps.map((x) => x.volume) : r.frames.map((f) => f.volume); });
  test('Lanes view: a plain click still draws; Shift+drag chooses a run of one lane; Up and Down change its values by one; Ctrl+A the whole lane; Esc', async ({ page }, info) => {
    test.skip(isTouch(info), 'mouse and keys: desktop projects');
    await openLanes(page);
    const a = await item(page, 'sound-lanes', 'volume:1').boundingBox();
    const c = await item(page, 'sound-lanes', 'volume:3').boundingBox();
    await page.keyboard.down('Shift');
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
    await page.mouse.down();
    await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2, { steps: 6 });
    await page.mouse.up();
    await page.keyboard.up('Shift');
    expect(await chosen(page, 'sound-lanes')).toEqual(['volume:1', 'volume:2', 'volume:3']);
    const u = await undos(page);
    await page.keyboard.press('ArrowDown');
    expect((await vols(page)).slice(0, 5)).toEqual([15, 12, 10, 8, 7]);
    await page.keyboard.press('ArrowUp');
    expect((await vols(page)).slice(0, 5)).toEqual([15, 13, 11, 9, 7]);
    expect(await undos(page)).toBe(u + 2);
    await page.keyboard.press('Control+A');
    expect(await chosen(page, 'sound-lanes')).toEqual(['volume:0', 'volume:1', 'volume:2', 'volume:3', 'volume:4']);
    await page.keyboard.press('Escape');
    expect(await chosen(page, 'sound-lanes')).toEqual([]);
  });
  test('move editor: Shift+click chooses steps of the move; Delete takes them out; Ctrl+drag copies the run', async ({ page }, info) => {
    test.skip(isTouch(info), 'mouse and keys: desktop projects');
    await openLanes(page, true);
    const steps = () => page.evaluate(() => window.App.ui.app.store.state.song.moves[0].steps.slice());
    await item(page, 'sound-lanes', 'move:3').click({ modifiers: ['Shift'] });
    await item(page, 'sound-lanes', 'move:4').click({ modifiers: ['Shift'] });
    await page.keyboard.press('Delete');
    expect(await steps()).toEqual([0, 1, 2]);
    await item(page, 'sound-lanes', 'move:1').click({ modifiers: ['Shift'] });
    await dragItem(page, 'sound-lanes', 'move:1', 1, { mods: ['Control'] });
    // The copy lands one step on, where it was dropped.
    expect(await steps()).toEqual([0, 1, 1, 2]);
  });
});

test.describe('paste between views', () => {
  test('notes copied in the Simple roll paste into the tracker, and back', async ({ page }, info) => {
    test.skip(!!info.project.use.hasTouch, 'keys: desktop projects');
    await VIEWS['simple-roll'].open(page);
    const first = (await probe(page, 'simple-roll')).items[0];
    await item(page, 'simple-roll', first.id).click();
    await page.keyboard.press('Control+C');
    await page.evaluate(async () => {
      const App = window.App, s = App.ui.app.store;
      s.set({ view: 'pro' });
      await App.load('pro');
      s.set({ editMode: true, row: 12, channel: 2, anchor: null });
    });
    await expect(page.getByRole('grid', { name: /pattern/i })).toBeVisible();
    await page.getByRole('grid', { name: /pattern/i }).focus();
    await page.keyboard.press('Control+V');
    const cell = await page.evaluate(() => window.App.ui.app.store.pattern().channels['1C'][12]);
    expect(cell && cell.note).toBe(first.p);
    // Back: the tracker's cells into the roll.
    await page.locator('#cell-12-2 .f-note').click();
    await page.keyboard.press('Control+C');
    const kept = await page.evaluate(() => { const c = window.App.ui.interact.latest(); return c && window.App.ui.interact.notesOf(c); });
    expect(kept && kept[0].note).toBe(first.p);
    // and pasted after the roll's last note
    await page.evaluate(() => window.App.ui.app.store.set({ view: 'simple', stage: 'write' }));
    await expect(page.getByRole('group', { name: 'Piano roll' })).toBeVisible();
    const before = (await probe(page, 'simple-roll')).items;
    const last = before[before.length - 1];
    await item(page, 'simple-roll', last.id).click();
    await page.keyboard.press('Control+V');
    const after = (await probe(page, 'simple-roll')).items;
    expect(after.length).toBe(before.length + 1);
    expect(after.map((i) => [i.t, i.p].join('/'))).toContain([last.t + last.len, first.p].join('/'));
  });

  test('blocks copied on the Song stage paste into the Timeline', async ({ page }, info) => {
    test.skip(!!info.project.use.hasTouch, 'keys: desktop projects');
    await VIEWS['song-blocks'].open(page);
    await item(page, 'song-blocks', 'b0').click();
    await page.keyboard.press('Control+C');
    await page.evaluate(async () => { const App = window.App, s = App.ui.app.store; s.set({ view: 'pro' }); await App.load('pro'); App.ui.chooseLayout(s, 'timeline'); });
    await expect(page.locator('[data-ia-view="timeline-tracks"] [data-ia-item="b2"]')).toBeVisible();
    await item(page, 'timeline-tracks', 'b2').click();
    await page.keyboard.press('Control+V');
    const items = (await probe(page, 'timeline-tracks')).items;
    expect(items.map((i) => i.p)).toEqual([60, 61, 62, 60]);
  });
});

// ---- the table run

const isTouch = (info) => !!info.project.use.hasTouch;

for (const [name, row] of Object.entries(TABLE)) {
  test.describe(name, () => {
    for (const rule of ['1.1', '1.2', '1.3', '1.4']) {
      const cell = row[rule];
      if (cell && cell.notYet) {
        test.fixme(`${rule}: not yet (${cell.notYet})`, async () => {});
        continue;
      }
      if (cell && cell.none) {
        test.skip(`${rule}: does not apply (${cell.none})`, async () => {});
        continue;
      }
      const skip = (cell && cell.skip) || {};
      const tests = (name === 'tracker' || name === 'classic') && rule === '1.4' ? TRACKER_1_4 : (name === 'tab' && rule === '1.4' ? TAB_1_4 : RULES[rule]);
      for (const [title, run] of Object.entries(tests)) {
        if (skip[title]) continue;
        test(`${rule} ${title}`, async ({ page }, info) => {
          test.skip(isTouch(info), 'mouse and keys: desktop projects; touch below');
          await VIEWS[name].open(page);
          await run(page, name);
        });
      }
    }
    if (VIEWS[name] && row['1.1'] && !row['1.1'].notYet) {
      test('1.1 touch: a tap chooses; with Choose on every tap adds', async ({ page }, info) => {
        test.skip(!isTouch(info), 'touch projects');
        test.fixme(!!VIEWS[name].noTouch, VIEWS[name].noTouch || '');
        await VIEWS[name].open(page);
        if (!(await page.locator(`[data-ia-view="${name}"]`).first().isVisible())) test.skip(true, 'this view is not shown at this size');
        const [a, , c] = await ids(page, name);
        // Near an item's start: its far end may be a handle (a clip's plays, a note's length).
        const tapStart = async (id) => { if (VIEWS[name].reveal) await VIEWS[name].reveal(page, id); const el = item(page, name, id); const b = await el.boundingBox(); await el.tap({ position: { x: Math.min(8, b.width / 4), y: b.height / 2 } }); };
        await tapStart(a);
        expect(await chosen(page, name)).toEqual([a]);
        // layout.md 6.4: short of room the tablet's Write bar folds Choose into its menu, whose copy acts on the
        // real switch; the switch is the one on the bar if it is there, else the copy in that menu.
        const chooseSel = VIEWS[name].choose || '.ia-choose';
        const pressChoose = async () => {
          const sw = page.locator(`${chooseSel}:visible`).first();
          if (await sw.count()) { await sw.tap(); return; }
          const more = page.locator('.write-bar [data-fold~="more"]:visible').first();
          if (!(await more.count())) throw new Error('no Choose switch on this view\'s tool row');
          await more.tap();
          await page.waitForSelector('.write-folded');
          await page.locator(`.write-folded ${chooseSel}`).first().tap();
          if (await page.locator('.write-folded').count()) await page.keyboard.press('Escape');
        };
        await pressChoose();
        await tapStart(c);
        const now = await chosen(page, name);
        expect(now).toEqual(expect.arrayContaining([a, c]));
        await pressChoose();
      });
      test('1.1 touch: long press then drag draws a box; everything it touches is chosen', async ({ page }, info) => {
        test.skip(!isTouch(info), 'touch projects');
        await VIEWS[name].open(page);
        if (!(await page.locator(`[data-ia-view="${name}"]`).first().isVisible())) test.skip(true, 'this view is not shown at this size');
        // The items wholly on screen, along the time axis.
        const all = await ids(page, name);
        const vp = page.viewportSize();
        const on = [];
        for (const id of all) {
          const b = await item(page, name, id).boundingBox();
          const top = b && await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? e.closest('[data-ia-item]') && e.closest('[data-ia-item]').getAttribute('data-ia-item') : null; }, [b.x + b.width / 2, b.y + b.height / 2]);
          if (b && b.x >= 0 && b.y >= 0 && b.x + b.width <= vp.width && b.y + b.height <= vp.height && top === id) on.push({ id, b });
        }
        if (on.length < 2) test.skip(true, 'fewer than two items on screen at this size');
        const first = on[0], lastOn = on[on.length - 1];
        const from = { x: Math.round(first.b.x + Math.min(8, first.b.width / 3)), y: Math.round(first.b.y + first.b.height / 2) };
        const to = { x: Math.round(lastOn.b.x + lastOn.b.width / 2), y: Math.round(lastOn.b.y + lastOn.b.height / 2) };
        const before = shape((await probe(page, name)).items);
        const client = await page.context().newCDPSession(page);
        await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
        await page.waitForTimeout(700);
        for (let i = 1; i <= 8; i++) {
          await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: Math.round(from.x + (to.x - from.x) * i / 8), y: Math.round(from.y + (to.y - from.y) * i / 8) }] });
        }
        await expect(page.locator('.ia-menu[role="menu"]')).toHaveCount(0);
        await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        const now = await chosen(page, name);
        const want = VIEWS[name].boxed ? VIEWS[name].boxed(on.map((x) => x.id), { on, from, to }) : on.map((x) => x.id);
        expect(now).toEqual(expect.arrayContaining(want));
        // The press drew a box only: nothing moved, nothing was added.
        expect(shape((await probe(page, name)).items)).toEqual(before);
      });
    }
  });
}
