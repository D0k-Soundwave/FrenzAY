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
      expect(['layout.md 3', 'proposed']).toContain(row.source);
      expect(typeof row.built).toBe('boolean');
      const ids = row.items.map((x) => x.id);
      expect(new Set(ids).size).toBe(ids.length);
      row.items.forEach((x) => expect(typeof x.select).toBe('string'));
    });
  });
  it('only the Pro editor toolbar is built so far; every other row is a "not built yet" entry', () => {
    const built = Object.keys(ORDERS).filter((n) => ORDERS[n].built);
    expect(built).toEqual(['pro-toolbar']);
  });
  it('every row measured as overflowing has an entry, and the survey names only rows with an entry', () => {
    Object.keys(orders.FOLD_SURVEY).forEach((n) => expect(!!ORDERS[n]).toBe(true));
    ['pro-toolbar', 'simple-write-bar', 'simple-part-chips', 'simple-song-head', 'pro-sound-chips', 'pro-notation-bar', 'menu-bar'].forEach((n) => expect(!!orders.FOLD_SURVEY[n]).toBe(true));
  });
  it('the proposed orders keep a heading as the first item, never folded (the row says what it is)', () => {
    Object.keys(ORDERS).filter((n) => ORDERS[n].source === 'proposed').forEach((n) => {
      const items = ORDERS[n].items;
      expect(items.length).toBeGreaterThan(0);
      expect(items[0].keep).toBe(true);
    });
  });
  it('the Simple part chips never fold: they compact (editing, letter, dot) and each one is kept', () => {
    const chips = ORDERS['simple-part-chips'];
    expect(chips.levels).toEqual(['editing', 'letter', 'dot']);
    chips.items.forEach((x) => expect(x.keep).toBe(true));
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
  it('an item that is not on the row (hidden by the app) is skipped, not counted as folded', () => {
    const m = model(widths, kept, [], 700);
    m.present = m.present.filter((id) => id !== 'spread');
    const r = plan.foldPlan(m);
    expect(r.folded).not.toContain('spread');
  });
});
