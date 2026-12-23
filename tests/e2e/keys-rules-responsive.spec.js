// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-002, UIX-016. The interaction standard, rules 1.13 (the keys sheet, keys in menus and
// help cards, the pointer hint; not markers or the overview) and 1.14 (everything by keyboard)
// of docs/design/interaction.md (help text BM), as one table of rule by view: every view of the
// standard has a row, and each row says for each test either 'has' (the shared test below runs on
// it), notYet(why) or none(why).
//
//   caps      the keys sheet's list of what the view answers to (keys-sheet.js CAPS) is what the
//             view registers with the shared layer: the sheet lists what the code binds
//   sheet     Help, Keys shows "Keys for {view}" first for the view the keys go to, with its
//             rows; "Show every view's keys" adds every view
//   menukeys  the item's menu shows each Edit command's key (Ctrl+X, Ctrl+C, Ctrl+V, Ctrl+Shift+D)
//   card      the hover card of the view's zoom buttons shows their keys (Ctrl+0, Ctrl+wheel)
//   hint      the mouse over an item: the status line says what a drag and a right click do
//   keyboard  1.14: Tab reaches the view, its focus is shown, and Shift+F10 opens the item's menu
//
// New tests run in the desktop and sideways projects only (sideways only, 6 December 2026). The
// mouse and keyboard tests run on desktop.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { openArpSteps, openSfx, openSongsList } = require('../helpers/edit-views.js');
const { reach } = require('../helpers/toolbar-choice.js');

const none = (why) => ({ none: why });
const TESTS = ['caps', 'sheet', 'menukeys', 'card', 'hint', 'keyboard'];
const all = (v) => Object.fromEntries(TESTS.map((k) => [k, v]));
const NO_ZOOM = none('no zoom buttons in this view (1.7)');
const NO_MENU = none('no item menu in this view (section 2)');

const TABLE = {
  'simple-roll': all('has'),
  'drum-grid': { ...all('has'), card: none('zoomed with the piano roll above it (1.7)') },
  'chord-row': { ...all('has'), card: none('zoomed with the piano roll above it (1.7)') },
  'song-blocks': all('has'),
  'sounds': { ...all('has'), card: NO_ZOOM },
  'tracker': all('has'),
  'classic': all('has'),
  'pro-roll': all('has'),
  'notation': all('has'),
  'tab': all('has'),
  'split': { ...all('has'), card: none('Split\'s panes carry the zoom of the view each shows'), menukeys: none('each pane gives its own menu: the tracker\'s and the score\'s rows'), hint: none('each pane gives its own hint'), keyboard: none('each pane is reached as its own view') },
  'order-list': { ...all('has'), card: NO_ZOOM },
  'timeline-tracks': all('has'),
  'timeline-roll': all('has'),
  'arrange': all('has'),
  'project-lists': { ...all('has'), card: NO_ZOOM },
  'project-arpeggios': { ...all('has'), card: NO_ZOOM },
  'project-moves': { ...all('has'), card: NO_ZOOM },
  'sound-editors': all('has'),
  'sound-lanes': all('has'),
  'song-parts': { ...all('has'), card: none('zoomed with the Song stage\'s blocks (1.7)') },
  'my-sounds': { ...all('has'), card: NO_ZOOM },
  'arp-steps': { ...all('has'), card: NO_ZOOM },
  'sfx-lanes': { ...all('has'), card: NO_ZOOM },
  'sfx-list': { ...all('has'), card: NO_ZOOM },
  'songs-list': { ...all('has'), card: NO_ZOOM },
  'mixer': { ...all(none('the mixer has no keys of its own beyond play, undo and redo; it is listed under "Show every view\'s keys"')), menukeys: NO_MENU },
};

// ---- opening the views

async function ready(page) {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.ui.app.store.set({ start: false }));
}
const layoutClass = (page) => page.evaluate(() => window.App.ui.app.store.state.layoutClass);

async function simple(page, parts, state) {
  await ready(page);
  await page.evaluate(([p, st]) => {
    const s = window.App.ui.app.store;
    const song = window.App.core.createSong({ rows: 48 });
    song.speed = 6;
    song.rowsPerBeat = 2;
    Object.assign(song.patterns[0], p);
    s.setSong(song);
    s.set(st);
  }, [parts, state]);
}
async function pro(page, fn, arg) {
  await ready(page);
  await page.evaluate(async ([f, a]) => {
    const App = window.App, s = App.ui.app.store;
    s.set({ view: 'pro' });
    const song = App.core.createSong({ rows: 16 });
    const base = song.patterns[0];
    song.patterns = [0, 1, 2].map((i) => { const p = JSON.parse(JSON.stringify(base)); p.name = 'B' + i; p.channels['1A'][0] = { note: 60 + i, sample: 0 }; p.channels['1A'][4] = { note: 64, sample: 0 }; p.channels['1A'][8] = { note: 67, sample: 0 }; p.parts = { tune: [{ row: 0, length: 4, note: 72 + i }] }; return p; });
    song.positions = [0, 1, 2];
    song.samples = [0, 1, 2].map((i) => Object.assign(JSON.parse(JSON.stringify(song.samples[0])), { name: 'S' + i })); window.App.core.storeInstruments(song);
    song.ornaments = [song.ornaments[0]].concat([0, 1, 2].map((i) => ({ name: 'A' + i, loop: 0, steps: [0, 3 + i, 7] })));
    song.moves = [0, 1, 2].map((i) => ({ name: 'M' + i, steps: [0, 2 + i, 0], loop: 0 }));
    s.setSong(song);
    await App.load('pro');
    await (new Function('App', 's', 'a', 'return (async () => {' + f + '})()'))(App, s, a);
  }, [fn, arg]);
}
async function openSection(page, section) {
  const head = page.locator(`.project .section-head[data-section="${section}"]`);
  if (await head.count() && await head.getAttribute('data-open') === 'false' && await layoutClass(page) === 'tablet') await head.locator('.section-title').tap();
}

const OPEN = {
  'simple-roll': (page) => simple(page, { parts: { tune: [{ row: 0, length: 2, note: 72 }, { row: 4, length: 2, note: 71 }] } }, { view: 'simple', stage: 'write', part: 'tune' }),
  'drum-grid': (page) => simple(page, { parts: { drums: [{ row: 0, drum: 'kick' }, { row: 4, drum: 'kick' }] } }, { view: 'simple', stage: 'write', part: 'drums', tool: 'select' }),
  'chord-row': (page) => simple(page, { chords: [{ bar: 0, root: 0, quality: 'major' }, { bar: 2, root: 9, quality: 'minor' }] }, { view: 'simple', stage: 'write', chordBar: 0, chordHalf: 0, backingOpen: true }),
  'song-blocks': (page) => pro(page, 's.set({ view: "simple", stage: "song" });'),
  'sounds': async (page) => { await ready(page); await page.evaluate(() => window.App.ui.app.store.set({ view: 'simple', stage: 'sounds', part: 'tune' })); },
  'tracker': (page) => pro(page, 's.set({ editMode: true });'),
  'classic': (page) => pro(page, 'App.ui.chooseLayout(s, "classic"); s.set({ editMode: true });'),
  'pro-roll': (page) => pro(page, 's.set({ displayMode: "roll" });'),
  'notation': (page) => pro(page, 'await App.load("notation"); s.set({ displayMode: "notation", editMode: true, entryValue: "eighth" });'),
  'tab': (page) => pro(page, 'await App.load("notation"); s.set({ displayMode: "tab", editMode: true, entryValue: "eighth" });'),
  'split': (page) => pro(page, 'await App.load("notation"); s.set({ displayMode: "split", splitTop: "tracker", splitBottom: "notation", editMode: true });'),
  'order-list': async (page) => { await pro(page, 's.set({ panels: { left: "docked" }, position: 0 });'); await openSection(page, 'order'); },
  'timeline-tracks': (page) => pro(page, 'App.ui.chooseLayout(s, "timeline");'),
  'timeline-roll': (page) => pro(page, 'App.ui.chooseLayout(s, "timeline");'),
  'arrange': (page) => pro(page, 's.set({ stage: "arrange", position: 0 });'),
  'project-lists': async (page) => { await pro(page, 's.set({ panels: { left: "docked" }, instrument: 0 });'); await openSection(page, 'instruments'); },
  'project-arpeggios': async (page) => { await pro(page, 's.set({ panels: { left: "docked" }, instrument: 0 });'); await openSection(page, 'arpeggios'); },
  'project-moves': async (page) => { await pro(page, 's.set({ panels: { left: "docked" }, instrument: 0 });'); await openSection(page, 'moves'); },
  'sound-editors': (page) => pro(page, 'await App.load("instrument"); s.set({ instrument: 0, stage: "sound", library: false });'),
  'sound-lanes': (page) => pro(page, 'await App.load("instrument"); const song = JSON.parse(JSON.stringify(s.state.song)); song.samples = [{ name: "Lanes", lanes: { volume: { steps: [15, 13, 11, 9, 7].map((v) => ({ volume: v })), loop: 4 }, switches: { steps: [{ tone: true }], hold: true }, pitch: { steps: [0, 2, 4], loop: 0 } } }]; window.App.core.storeInstruments(song); s.setSong(song); s.set({ instrument: 0, stage: "sound", library: false, move: null });'),
  'song-parts': (page) => pro(page, 's.set({ view: "simple", stage: "song" });'),
  // Three sounds of the user's own, kept in this browser (the question about keeping them already answered).
  'my-sounds': async (page) => {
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
  },
  'arp-steps': (page) => openArpSteps(page),
  'sfx-lanes': (page) => openSfx(page),
  'sfx-list': (page) => openSfx(page),
  'songs-list': (page) => openSongsList(page),
};
const root = (page, name) => page.locator(`[data-ia-view="${name}"]`).first();
// The first item of the view on screen (the tracker: a cell's note), or the view itself.
async function itemOf(page, name) {
  const items = page.locator(`[data-ia-view="${name}"] [data-ia-item]:visible`);
  if (!(await items.count())) return root(page, name);
  const first = items.first();
  if (name === 'tab') return first.locator('text').first();
  return (name === 'tracker' || name === 'classic') ? first.locator('.f-note') : first;
}
async function open(page, name) {
  await OPEN[name](page);
  await expect(root(page, name)).toBeVisible();
}
// The keys go to the view: its first item chosen by keyboard focus where it takes it, else a press on it.
async function focusView(page, name) {
  await page.evaluate((n) => {
    const r = document.querySelector(`[data-ia-view="${n}"]`);
    const el = r.querySelector('[data-ia-item][tabindex], [data-ia-item] [tabindex]') || r.querySelector('[tabindex]') || (r.hasAttribute('tabindex') ? r : null);
    if (el) el.focus();
    r.dispatchEvent(new window.PointerEvent('pointerdown', { bubbles: true }));
  }, name);
}

// ---- the table is whole

const VIEW_NAMES = ['simple-roll', 'drum-grid', 'chord-row', 'song-blocks', 'sounds', 'tracker', 'classic', 'pro-roll', 'notation', 'tab', 'split', 'order-list',
  'timeline-tracks', 'timeline-roll', 'arrange', 'project-lists', 'project-arpeggios', 'project-moves', 'sound-editors', 'sound-lanes', 'mixer',
  'song-parts', 'my-sounds', 'arp-steps', 'sfx-lanes', 'sfx-list', 'songs-list'];
test('the table has every view of the standard and every test', async () => {
  expect(Object.keys(TABLE).sort()).toEqual(VIEW_NAMES.slice().sort());
  for (const [name, row] of Object.entries(TABLE)) {
    for (const k of TESTS) expect(row[k], `${name} ${k}`).toBeTruthy();
    if (Object.values(row).some((c) => c === 'has')) expect(OPEN[name], `${name} is opened by this spec`).toBeTruthy();
  }
});

const isTouch = (info) => !!info.project.use.hasTouch;

// The Pro tool row folds what it has no room for into More (layout.md section 3), so these views are measured in a
// wide window where the tools they press are on the row; the folding itself is tested in toolbar-fold.spec.js.
test.beforeEach(async ({ page }, info) => {
  const proTools = info.titlePath.some((t) => /^(tracker|classic|pro-roll|timeline-roll|timeline-tracks)$/.test(t) || /Pro tool row/.test(t));
  if (proTools && !info.project.use.hasTouch) await page.setViewportSize({ width: 1920, height: 1080 });
});

const loadMenus = (page) => page.evaluate(() => window.App.load('menus'));
const DESKTOP_ONLY = ['card', 'hint', 'keyboard'];

// The sheet as shown: the views in order, and one view's keys and what they do.
const sheetOf = (page, name) => page.evaluate((n) => {
  const text = (sel) => Array.from(document.querySelectorAll(`.menu-keys [data-keys-view="${n}"] ${sel}`)).map((e) => e.textContent);
  return { views: Array.from(document.querySelectorAll('.menu-keys .keys-view')).map((e) => e.getAttribute('data-keys-view')), keys: text('.keys-keys'), does: text('.keys-does') };
}, name);

const RUN = {
  // The sheet's list for a view off screen is what the view registers.
  async caps(page, name) {
    await loadMenus(page);
    const [listed, live] = await page.evaluate((n) => [window.App.ui.keysSheet.CAPS[n], window.App.ui.interact.caps(n)], name);
    expect(live, 'the view answers to what the sheet lists').toEqual(listed);
  },
  async sheet(page, name) {
    await loadMenus(page);
    await focusView(page, name);
    const want = await page.evaluate((n) => {
      const ui = window.App.ui;
      return { heading: ui.t('help.keys.heading', { view: ui.t(ui.keysSheet.VIEWS[n].name) }), rows: ui.keysSheet.rowsFor(n, ui.interact.caps(n)) };
    }, name);
    await page.evaluate(() => window.App.ui.menuDialogs.keys(document.getElementById('app')));
    const dialog = page.getByRole('dialog', { name: 'Keys' });
    await expect(dialog).toBeVisible();
    const section = dialog.locator(`[data-keys-view="${name}"]`);
    await expect(section.locator('.keys-heading')).toHaveText(want.heading);
    const read = await sheetOf(page, name);
    expect(read.views, 'the view the keys go to comes first').toContain(name);
    const { keys, does } = read;
    expect(keys).toEqual(want.rows.map((r) => r.keys));
    expect(does).toEqual(want.rows.map((r) => r.does));
    // Every view on request.
    await dialog.getByRole('button', { name: 'Show every view\'s keys' }).click();
    expect(await dialog.locator('.keys-view').count()).toBeGreaterThanOrEqual(VIEW_NAMES.length);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  },
  async menukeys(page, name) {
    await loadMenus(page);
    const it = await itemOf(page, name);
    // A touch screen's long press arrives as a right click (help-open.js): sent to the item.
    if (await page.evaluate(() => window.App.ui.app.store.state.touch)) await it.dispatchEvent('contextmenu');
    else await it.click({ button: 'right' });
    const menu = page.getByRole('menu').last();
    await expect(menu).toBeVisible();
    const keyOf = async (cmd) => {
      const row = menu.locator(`[data-ia-cmd="${cmd}"]`);
      if (!(await row.count())) return null;
      return row.locator('.menu-key').textContent();
    };
    const shown = { cut: await keyOf('cut'), copy: await keyOf('copy'), paste: await keyOf('paste'), duplicate: await keyOf('duplicate') };
    expect(Object.values(shown).some((x) => x !== null), 'the menu has Edit rows').toBe(true);
    const want = { cut: 'Ctrl+X', copy: 'Ctrl+C', paste: 'Ctrl+V', duplicate: 'Ctrl+Shift+D' };
    for (const [k, v] of Object.entries(shown)) if (v !== null) expect(v, k).toBe(want[k]);
    if (shown.copy !== null) await expect(menu.locator('[data-ia-cmd="copy"]')).toHaveAttribute('aria-keyshortcuts', 'Control+C');
    await page.keyboard.press('Escape');
  },
  async card(page, name) {
    // The zoom buttons on the tool row, or their copies in the row's More where the row has folded them
    // (layout.md 3: the copies keep their hover help; toolbar-choice.js).
    const fit = await reach(page, `[data-ia-zoom="${name}"] .ia-fit`);
    await expect(fit).toBeVisible();
    const card = page.locator('#help-card');
    await fit.hover();
    await expect(card).toBeVisible();
    await expect(card).toContainText('Ctrl+0');
    await page.mouse.move(1, 1);
    const zoomIn = await reach(page, `[data-ia-zoom="${name}"] .ia-zoom-in`);
    await expect(zoomIn).toBeVisible();
    await zoomIn.hover();
    await expect(card).toContainText('Ctrl+wheel to zoom');
  },
  async hint(page, name) {
    const it = await itemOf(page, name);
    await it.hover();
    const line = page.locator('footer.status .status-pointer');
    await expect(line).toBeVisible();
    // A view that names its own item hint (the sound effects list: it cannot be dragged yet, approved boards of
    // 12 December 2026) shows exactly that hint instead of the shared one.
    const own = await page.evaluate((n) => { const v = window.App.ui.interact.view(n); return v && v.itemHint ? v.itemHint.map((id) => window.App.ui.t(id)).join(' · ') : null; }, name);
    if (own) { await expect(line).toHaveText(own); return; }
    const caps = await page.evaluate((n) => window.App.ui.interact.caps(n), name);
    if (caps.includes('menu')) await expect(line).toContainText('Right click for more');
    if (caps.includes('nudge')) await expect(line).toContainText('Drag to move');
  },
  async keyboard(page, name) {
    // Tab from the top of the page reaches the view.
    await page.evaluate(() => { if (document.activeElement) document.activeElement.blur(); });
    await page.locator('body').focus();
    let inside = false;
    for (let i = 0; i < 120 && !inside; i++) {
      await page.keyboard.press('Tab');
      inside = await page.evaluate((n) => { const r = document.querySelector(`[data-ia-view="${n}"]`); return !!(r && document.activeElement && r.contains(document.activeElement)); }, name);
    }
    expect(inside, 'Tab reaches the view').toBe(true);
    // Its focus is shown: an outline or a ring on the focused element or the view's focus box.
    const shown = await page.evaluate(() => {
      for (let el = document.activeElement; el && el !== document.body; el = el.parentElement) {
        const cs = getComputedStyle(el);
        if ((cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || (cs.boxShadow && cs.boxShadow !== 'none')) return true;
        if (el.hasAttribute('data-ia-view')) break;
      }
      return false;
    });
    expect(shown, 'the focus is shown').toBe(true);
    // The item's menu opens from the keyboard.
    const caps = await page.evaluate((n) => window.App.ui.interact.caps(n), name);
    if (caps.includes('menu')) {
      // The menu of what is chosen (1.5): everything chosen by keyboard first where the view can.
      if (caps.includes('selectAll')) await page.keyboard.press('Control+A');
      await page.keyboard.press('Shift+F10');
      await expect(page.getByRole('menu').last()).toBeVisible();
      await page.keyboard.press('Escape');
    }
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
        if (DESKTOP_ONLY.includes(k)) test.skip(isTouch(info), 'mouse and keys: desktop projects');
        if (name === 'split' && isTouch(info) && info.project.use.viewport.width < 900) test.skip(true, 'a phone has no Split view');
        if (name === 'chord-row' && isTouch(info) && info.project.use.viewport.height < 500) test.skip(true, 'a phone held sideways shows no chord row (a question for D0k)');
        await open(page, name);
        await RUN[k](page, name);
      });
    }
  });
}

async function menuBar(page, menuName, item) {
  await page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name: menuName, exact: true }).click();
  await page.getByRole('menu', { name: menuName, exact: true }).getByRole('menuitem', { name: item, exact: true }).click();
}

// The Help menu's Keys opens the sheet of the view on screen; the tracker's lists the design's 30 rows
// and the keys the standard added (Shift+Backspace, Shift+Insert, Ctrl+I, Ctrl+Shift+D, Ctrl+0, the wheel).
test('Help, Keys: the tracker\'s sheet holds the design\'s keys and the standard\'s', async ({ page }, info) => {
  test.skip(isTouch(info), 'the menu bar: desktop projects');
  await open(page, 'tracker');
  await focusView(page, 'tracker');
  await menuBar(page, 'Help', 'Keys');
  const dialog = page.getByRole('dialog', { name: 'Keys' });
  const section = dialog.locator('[data-keys-view="tracker"]');
  await expect(section.locator('.keys-heading')).toHaveText('Keys for Tracker');
  const { keys } = await sheetOf(page, 'tracker');
  for (const k of ['Shift+Backspace', 'Shift+Insert', 'Ctrl+I', 'Ctrl+Shift+D', 'Ctrl+0', 'Ctrl+wheel', 'Shift+wheel', 'Shift+F10, Menu key']) expect(keys, k).toContain(k);
});

// The Help menu's Keys is there in Simple too (1.13: every view).
test('Help, Keys in Simple: the piano roll\'s sheet', async ({ page }, info) => {
  test.skip(isTouch(info), 'the menu bar: desktop projects');
  await open(page, 'simple-roll');
  await focusView(page, 'simple-roll');
  await page.getByRole('button', { name: 'Help', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Keys', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Keys' }).locator('.keys-heading').first()).toHaveText('Keys for Piano roll');
});

// A menu bar row's card shows its key (1.13).
test('a menu row\'s hover card shows its key', async ({ page }, info) => {
  test.skip(isTouch(info), 'hover: desktop projects');
  await open(page, 'tracker');
  await page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name: 'Edit', exact: true }).click();
  const row = page.getByRole('menu', { name: 'Edit', exact: true }).getByRole('menuitem', { name: 'Copy', exact: true });
  await row.hover();
  await expect(page.locator('#help-card')).toContainText('Ctrl+C');
});
