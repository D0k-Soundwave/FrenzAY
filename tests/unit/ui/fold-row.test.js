// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-039, UIX-036, UIX-037. Spec: docs/design/layout.md section 3 (rows of controls never get cut off).
// The folding of a row is data and one choice: the written orders (src/ui/fold-orders.js) and ui.foldPlan.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { describe, it, expect, load } = require('../../helpers/harness.js');
const orders = load('src/ui/fold-orders.js').ui;
const plan = load('src/ui/fold-row.js').ui;

const ORDERS = orders.FOLD_ORDERS;
const proOrder = ORDERS['pro-toolbar'];

describe('the written orders are data (layout.md 3)', () => {
  it('the Pro editor toolbar follows layout.md: name, display, Inspector, New, columns, zoom, Snap, Layout, Order, Spread, Zoom to the choice', () => {
    const doc = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'docs', 'design', 'layout.md'), 'utf8');
    const line = doc.split('\n').find((l) => l.indexOf('**Pro editor toolbar:**') !== -1);
    expect(!!line).toBe(true);
    const words = ['pattern name', 'display (', 'Inspector button', 'New;', 'Notes, Volumes, Effects', 'zoom (', 'Snap;', 'Layout (', 'Order (', 'Spread text', 'Zoom to the choice'];
    const at = words.map((w) => line.indexOf(w));
    at.forEach((n) => expect(n).toBeGreaterThan(-1));
    for (let i = 1; i < at.length; i++) expect(at[i]).toBeGreaterThan(at[i - 1]);
    const ids = ['title', 'display', 'inspector', 'new', 'columns', 'zoom', 'snap', 'layout', 'order', 'spread', 'zoom-choice'];
    const index = (id) => proOrder.items.findIndex((x) => x.id === id);
    for (let i = 1; i < ids.length; i++) expect(index(ids[i])).toBeGreaterThan(index(ids[i - 1]));
  });
  it('the Pro editor toolbar keeps its name and its More button, compacts labels then icons, and is built', () => {
    expect(proOrder.built).toBe(true);
    expect(proOrder.levels).toEqual(['labels', 'icons']);
    expect(proOrder.items.filter((x) => x.keep).map((x) => x.id)).toEqual(['title', 'more']);
  });
  it('each row has unique item ids, a selector for each, a source and a built flag', () => {
    Object.keys(ORDERS).forEach((name) => {
      const row = ORDERS[name];
      expect(typeof row.row).toBe('string');
      expect(['layout.md 3', 'layout.md 6', 'proposed']).toContain(row.source);
      expect(typeof row.built).toBe('boolean');
      const ids = row.items.map((x) => x.id);
      expect(new Set(ids).size).toBe(ids.length);
      row.items.forEach((x) => expect(typeof x.select).toBe('string'));
    });
  });
  it('the rows the engine folds are built; the rows fixed by their own layout say so; one row is a "not built yet" entry', () => {
    const folded = Object.keys(ORDERS).filter((n) => ORDERS[n].built && ORDERS[n].engine !== false);
    expect(folded.sort()).toEqual(['play-bar', 'play-bar-phone', 'play-bar-simple', 'play-bar-simple-tablet', 'pro-arrange-head', 'pro-notation-bar', 'pro-sound-chips', 'pro-tab-bar', 'pro-toolbar', 'simple-drum-header', 'simple-song-head', 'simple-write-bar', 'simple-write-bar-tablet']);
    const own = Object.keys(ORDERS).filter((n) => ORDERS[n].engine === false);
    expect(own.sort()).toEqual(['menu-bar', 'pro-export-tiles', 'share-link-actions']);
    own.forEach((n) => expect(typeof ORDERS[n].how).toBe('string'));
    expect(Object.keys(ORDERS).filter((n) => !ORDERS[n].built)).toEqual(['simple-sound-families']);
  });
  it('the Start from chips of the Sound stage are the preset chips, in order, and the notation bars have a zoom item', () => {
    const chips = ORDERS['pro-sound-chips'].items.filter((x) => /^chip-/.test(x.id)).map((x) => x.id.slice(5));
    expect(chips).toEqual(['pluck', 'buzzBass', 'kick', 'snare', 'hat', 'tom', 'clap', 'flute', 'pad']);
    ['pro-notation-bar', 'pro-tab-bar', 'pro-arrange-head', 'simple-song-head'].forEach((n) => expect(ORDERS[n].items.map((x) => x.id)).toContain('zoom'));
  });
  it('every row measured as overflowing has an entry, and the survey names only rows with an entry', () => {
    Object.keys(orders.FOLD_SURVEY).forEach((n) => expect(!!ORDERS[n]).toBe(true));
    ['pro-toolbar', 'simple-write-bar', 'simple-song-head', 'pro-sound-chips', 'pro-notation-bar', 'menu-bar'].forEach((n) => expect(!!orders.FOLD_SURVEY[n]).toBe(true));
  });
  it('the proposed orders keep a heading as the first item, never folded (the row says what it is)', () => {
    Object.keys(ORDERS).filter((n) => ORDERS[n].source === 'proposed').forEach((n) => {
      const items = ORDERS[n].items;
      expect(items.length).toBeGreaterThan(0);
      expect(items[0].keep).toBe(true);
    });
  });
  it('the Simple Write bar follows layout.md: block, part chips, New block, tools, zoom, Snap, Zoom to the choice', () => {
    const doc = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'docs', 'design', 'layout.md'), 'utf8');
    const line = doc.split('\n').find((l) => l.indexOf('**Simple Write toolbar:**') !== -1);
    expect(!!line).toBe(true);
    const words = ['block name and time', 'part chips', 'New block', 'tools', 'zoom;', 'Snap;', 'Zoom to the choice'];
    const at = words.map((w) => line.indexOf(w));
    at.forEach((n) => expect(n).toBeGreaterThan(-1));
    for (let i = 1; i < at.length; i++) expect(at[i]).toBeGreaterThan(at[i - 1]);
    const bar = ORDERS['simple-write-bar'];
    const ids = ['block', 'chips', 'new-block', 'tools', 'zoom', 'snap', 'zoom-choice'];
    const index = (id) => bar.items.findIndex((x) => x.id === id);
    for (let i = 1; i < ids.length; i++) expect(index(ids[i])).toBeGreaterThan(index(ids[i - 1]));
  });
  it('the Simple part chips never fold: the bar compacts them (editing, letter, dot) before anything leaves, and they are kept', () => {
    const bar = ORDERS['simple-write-bar'];
    expect(bar.built).toBe(true);
    expect(bar.levels).toEqual(['editing', 'letter', 'dot']);
    expect(bar.items.filter((x) => x.keep).map((x) => x.id)).toEqual(['block', 'chips', 'more']);
    expect(ORDERS['simple-part-chips']).toBe(undefined);
  });
  it('the Simple drum header follows layout.md: Drums with its channel, Beats, Change kit, Hide drums, Show more, key, help line', () => {
    const head = ORDERS['simple-drum-header'];
    expect(head.items.map((x) => x.id)).toEqual(['title', 'beats', 'kit', 'hide', 'show-more', 'key', 'help-line', 'more']);
    expect(head.items.filter((x) => x.keep).map((x) => x.id)).toEqual(['title', 'more']);
  });
});

// A row of items with widths (px); compaction level n takes `saving[n-1]` off the whole row.
function model(widths, kept, saving, room) {
  const order = Object.keys(widths).map((id) => ({ id, keep: kept.indexOf(id) !== -1 }));
  const overflows = (s) => {
    const total = order.reduce((n, it) => n + (s.folded.indexOf(it.id) === -1 ? widths[it.id] : 0), 0);
    const cut = saving.slice(0, s.level).reduce((n, v) => n + v, 0);
    return total - cut > room;
  };
  return { order, present: order.map((x) => x.id), levels: saving.length, overflows };
}

describe('the play bar order (layout.md 3, the transport paragraph)', () => {
  const bar = ORDERS['play-bar'];
  it('is built, and its levels are the written order: meter, Octave and Step, chip name, channels, the word Keys, Speed rate', () => {
    expect(bar.built).toBe(true);
    expect(bar.levels.slice(0, 6)).toEqual(['meter', 'octave-step', 'chip-name', 'channels', 'keys-word', 'speed-hz']);
    const doc = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'docs', 'design', 'layout.md'), 'utf8');
    const line = doc.split('\n').find((l) => l.indexOf('**Transport and title bars') !== -1);
    const words = ['level meter hides', 'Octave and Step share one box', 'short name', 'channels meter hides', 'word "Keys"', 'Speed readout drops'];
    const at = words.map((w) => line.indexOf(w));
    at.forEach((n) => expect(n).toBeGreaterThan(-1));
    for (let i = 1; i < at.length; i++) expect(at[i]).toBeGreaterThan(at[i - 1]);
  });
  // Every Text size on every screen (ruling of 22 December 2026): after the levels, items leave into the bar's More;
  // Play, Stop and Keys never leave (the meters only hide, by their levels; More itself stays).
  it('after its levels it folds into More; Play, Stop and Keys stay, then Position and Tempo leave last', () => {
    expect(bar.items.filter((x) => x.keep && x.built !== false).map((x) => x.id)).toEqual(['stop', 'play', 'keys', 'channels', 'meter', 'more']);
    const leaving = bar.items.filter((x) => !x.keep).map((x) => x.id);
    expect(leaving.slice(0, 2)).toEqual(['position', 'tempo']);
    const index = (id) => bar.items.findIndex((x) => x.id === id);
    ['stop', 'play', 'keys', 'position', 'tempo'].forEach((id, i, a) => { if (i) expect(index(id)).toBeGreaterThan(index(a[i - 1])); });
  });
  // Pro's Play at (UIX-044) sits in the menu row beside the search (board desktop-215b), so the play bar holds no room
  // for it; the menu row's entry keeps its widths from the boards for the job that builds it.
  it('Scroll and the song progress bar are "not built yet" entries; Pro\'s Play at is the menu row\'s, beside the search', () => {
    const open = bar.items.filter((x) => x.built === false).map((x) => x.id);
    expect(open).toEqual(['scroll', 'progress']);
    const menu = ORDERS['menu-bar'].items;
    const playAt = menu.find((x) => x.id === 'play-at');
    expect(playAt.built).toBe(false);
    expect(playAt.width).toEqual({ one: 96, four: 228 });
    expect(playAt.fourFrom).toBe(1600);
    expect(menu.findIndex((x) => x.id === 'play-at') + 1).toBe(menu.findIndex((x) => x.id === 'search'));
  });
  it('Pro\'s play bar reserves no room for what is not built and has no width (Scroll, the progress bar)', () => {
    expect(plan.reservedWidth('play-bar', 1599)).toBe(0);
    expect(plan.reservedWidth('play-bar', 1600)).toBe(0);
    expect(plan.reservedWidth('pro-toolbar', 1600)).toBe(0);
  });
});

// Simple's play bar (layout.md 3): no second line. It folds like Pro's: first the play bar's written levels, as far as
// Simple holds them (the word "Keys" in its box hides, then the gaps close up; at Normal that is still the first
// thing to go, ruling of 22 December 2026), then items leave into More from the end, Made for first.
describe('Simple\'s play bar order (layout.md 3; no second line)', () => {
  const bar = ORDERS['play-bar-simple'];
  const pro = ORDERS['play-bar'];
  it('is built, on the same row as Pro\'s, with the play bar\'s levels that Simple holds, in the written order', () => {
    expect(bar.built).toBe(true);
    expect(bar.row).toBe(pro.row);
    expect(bar.levels).toEqual(pro.levels.filter((l) => ['keys-word', 'close'].indexOf(l) !== -1));
    expect(bar.levels).toEqual(['keys-word', 'close']);
  });
  it('Made for leaves first, after the levels; Play, Stop and Keys never leave; Where and Tempo leave last', () => {
    const leaves = bar.items.filter((x) => !x.keep).map((x) => x.id);
    expect(leaves[leaves.length - 1]).toBe('made-for');
    expect(leaves.slice(0, 2)).toEqual(['position', 'tempo']);
    expect(bar.items.filter((x) => x.keep && x.built !== false).map((x) => x.id)).toEqual(['stop', 'play', 'keys', 'more']);
    bar.items.forEach((x) => expect(x.early).toBe(undefined));
  });
  it('holds board 191\'s items: undo, redo, stop, play, Keys, loop, Where, Tempo, Key, Metronome, Play at, Made for', () => {
    expect(bar.items.map((x) => x.id)).toEqual(['stop', 'play', 'keys', 'play-at', 'position', 'tempo', 'loop', 'undo', 'redo', 'key', 'metronome', 'made-for', 'more']);
    const index = (id) => bar.items.findIndex((x) => x.id === id);
    ['stop', 'play', 'keys', 'play-at', 'position', 'tempo'].forEach((id, i, a) => { if (i) expect(index(id)).toBeGreaterThan(index(a[i - 1])); });
    expect(bar.items.find((x) => x.id === 'play-at').built).toBe(false);
  });
  it('reserves Play at\'s room in the bar (board desktop-202: right of Metronome)', () => {
    expect(plan.reservedWidth('play-bar-simple', 1599)).toBe(96 + 8);
    expect(plan.reservedWidth('play-bar-simple', 1600)).toBe(228 + 8);
  });
});

// A tablet's Simple play bar (ruling of 22 December 2026): Undo and Redo stay on the bar, as anything of real value to a
// beginner is never hidden in Simple; Where, Tempo and Key leave first, in that order; if it still cannot fit, the
// top bar takes a second line (tablet.css, data-play-fits).
describe('a tablet\'s Simple play bar order', () => {
  const bar = ORDERS['play-bar-simple-tablet'];
  it('is built on the same row, with Simple\'s levels', () => {
    expect(bar.built).toBe(true);
    expect(bar.row).toBe(ORDERS['play-bar-simple'].row);
    expect(bar.levels).toEqual(ORDERS['play-bar-simple'].levels);
  });
  it('keeps Stop, Play, Keys, Undo and Redo; Where leaves first, then Tempo, then Key', () => {
    expect(bar.items.filter((x) => x.keep && x.built !== false).map((x) => x.id)).toEqual(['stop', 'play', 'keys', 'undo', 'redo', 'more']);
    const leaves = bar.items.filter((x) => !x.keep).map((x) => x.id).reverse();
    expect(leaves.slice(0, 3)).toEqual(['position', 'tempo', 'key']);
  });
  it('holds the same items as the desktop order', () => {
    expect(bar.items.map((x) => x.id).sort()).toEqual(ORDERS['play-bar-simple'].items.map((x) => x.id).sort());
  });
});

describe('foldPlan (the choice of what compacts and what leaves)', () => {
  const widths = { title: 100, display: 300, new: 80, columns: 200, zoom: 150, snap: 100, layout: 220, order: 160, spread: 250, more: 28 };
  const kept = ['title', 'more'];
  it('does nothing when the row fits', () => {
    const r = plan.foldPlan(model(widths, kept, [40, 30], 5000));
    expect(r).toEqual({ level: 0, folded: [], fits: true });
  });
  it('compacts before anything leaves: level 1, then level 2, and only then the last item goes', () => {
    const all = Object.values(widths).reduce((a, b) => a + b, 0);
    expect(plan.foldPlan(model(widths, kept, [40, 30], all - 30)).level).toBe(1);
    expect(plan.foldPlan(model(widths, kept, [40, 30], all - 30)).folded).toEqual([]);
    expect(plan.foldPlan(model(widths, kept, [40, 30], all - 60)).level).toBe(2);
    const r = plan.foldPlan(model(widths, kept, [40, 30], all - 71));
    expect(r.level).toBe(2);
    expect(r.folded).toEqual(['spread']);
  });
  it('items leave from the lowest end, one at a time, in the written order backwards', () => {
    const r = plan.foldPlan(model(widths, kept, [], 560));
    expect(r.folded).toEqual(['spread', 'order', 'layout', 'snap', 'zoom', 'columns']);
    expect(r.fits).toBe(true);
  });
  it('an item that is kept never leaves; when only kept items remain and it is still wide, fits is false', () => {
    const r = plan.foldPlan(model(widths, kept, [], 100));
    expect(r.folded).toEqual(['spread', 'order', 'layout', 'snap', 'zoom', 'columns', 'new', 'display']);
    expect(r.fits).toBe(false);
  });
  it('more room never folds more: the folded set only shrinks as the row widens (every width from 100 to 1600)', () => {
    let before = null;
    for (let room = 100; room <= 1600; room += 7) {
      const r = plan.foldPlan(model(widths, kept, [40, 30], room));
      if (before) {
        expect(r.folded.length).toBeLessThanOrEqual(before.folded.length);
        expect(r.level).toBeLessThanOrEqual(before.level);
        r.folded.forEach((id) => expect(before.folded).toContain(id));
      }
      before = r;
    }
  });
  it('every level applies before any item leaves', () => {
    const m = model(widths, kept, [40, 30], 0);
    const all = Object.values(widths).reduce((a, b) => a + b, 0);
    m.overflows = model(widths, kept, [40, 30], all - 30).overflows;
    expect(plan.foldPlan(m)).toEqual({ level: 1, folded: [], fits: true });
    m.overflows = model(widths, kept, [40, 30], all - 71).overflows;
    expect(plan.foldPlan(m).level).toBe(2);
  });
  it('an item that is not on the row (hidden by the app) is skipped, not counted as folded', () => {
    const m = model(widths, kept, [], 700);
    m.present = m.present.filter((id) => id !== 'spread');
    const r = plan.foldPlan(m);
    expect(r.folded).not.toContain('spread');
  });
});
