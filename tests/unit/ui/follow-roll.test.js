// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-028, UIX-015. The Simple roll follows the music while it plays: on a tablet or a sideways phone
// at zoom 1 it turns to the bar playing; zoomed in, or on a desktop at any zoom, it scrolls sideways a page
// at a time, the playing step a quarter of the way in, and only when the step has left the view. Nothing
// moves while the step is in view, so playing costs no scrolling frame by frame.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/ui/dom.js');
const App = load('src/ui/roll-model.js');
const ui = App.ui;
const follow = ui.rollModel.followRoll;

describe('the place to scroll to (shared by the views that follow)', () => {
  it('nothing moves while the place is in view', () => {
    expect(ui.scrollToKeep(0, 400, 10, 12)).toBe(null);
    expect(ui.scrollToKeep(100, 400, 100, 500)).toBe(null);
  });

  it('a place past the end brings it a quarter of the way in', () => {
    expect(ui.scrollToKeep(0, 400, 450, 452)).toBe(350);     // [C: 450 - 400 / 4]
  });

  it('a place before the start does the same, never before 0', () => {
    expect(ui.scrollToKeep(800, 400, 300, 302)).toBe(200);
    expect(ui.scrollToKeep(800, 400, 40, 42)).toBe(0);
  });

  it('a box with no size does not move', () => {
    expect(ui.scrollToKeep(0, 0, 450, 452)).toBe(null);
  });

  it('keepInView moves the box by the same rule, sideways or down', () => {
    const box = { scrollLeft: 0, scrollTop: 0, clientWidth: 400, clientHeight: 200 };
    ui.keepInView(box, 450, 452, true);
    expect(box.scrollLeft).toBe(350);
    ui.keepInView(box, 500, 502, true);
    expect(box.scrollLeft).toBe(350);
    ui.keepInView(box, 300, 310, false);
    expect(box.scrollTop).toBe(250);                          // [C: 300 - 200 / 4]
  });
});

describe('the Simple roll follows the step playing', () => {
  // A block of 64 steps, 16 to a bar (4 bars).
  const base = { steps: 64, perBar: 16 };

  it('paged at zoom 1: the bar playing is the bar shown', () => {
    expect(follow(Object.assign({ row: 5, paged: true, zoom: 1, viewBar: 0 }, base))).toBe(null);
    expect(follow(Object.assign({ row: 16, paged: true, zoom: 1, viewBar: 0 }, base))).toEqual({ bar: 1 });
    expect(follow(Object.assign({ row: 63, paged: true, zoom: 1, viewBar: 1 }, base))).toEqual({ bar: 3 });
    // The song goes round: back to the first bar.
    expect(follow(Object.assign({ row: 0, paged: true, zoom: 1, viewBar: 3 }, base))).toEqual({ bar: 0 });
  });

  it('paged and zoomed in: it scrolls, a page at a time, and does not snap to a bar', () => {
    // Zoom 2 on a 300 px view: each bar is 600 px, the block 2400 px.
    const o = { paged: true, zoom: 2, viewBar: 0, start: 0, view: 300, gridW: 2400 };
    expect(follow(Object.assign({ row: 4 }, base, o))).toBe(null);              // [C: step 4 at 150 px, in view]
    expect(follow(Object.assign({ row: 8 }, base, o))).toEqual({ scroll: 225 }); // [C: 8 x 37.5 = 300; 300 - 75]
  });

  it('desktop, zoomed in: it scrolls a page at a time with the step a quarter in', () => {
    const o = { paged: false, zoom: 4, start: 0, view: 800, gridW: 3200 };      // 50 px a step
    expect(follow(Object.assign({ row: 10 }, base, o))).toBe(null);
    expect(follow(Object.assign({ row: 16 }, base, o))).toEqual({ scroll: 600 }); // [C: 16 x 50 = 800; 800 - 200]
    // Back to the top as the song goes round.
    expect(follow(Object.assign({ row: 0 }, base, o, { start: 2400 }))).toEqual({ scroll: 0 });
  });

  it('desktop at zoom 1, the block fitting the view: nothing to move', () => {
    expect(follow(Object.assign({ row: 63, paged: false, zoom: 1, start: 0, view: 1000, gridW: 1000 }, base))).toBe(null);
  });

  it('no size known yet: nothing moves', () => {
    expect(follow(Object.assign({ row: 40, paged: false, zoom: 2, start: 0, view: 0, gridW: 0 }, base))).toBe(null);
  });
});

describe('a hand move on a view where one finger draws', () => {
  const { createDocument } = require('../../helpers/mini-dom.js');
  it('two fingers or the wheel count as a hand move; one finger drawing does not', () => {
    const doc = createDocument();
    const box = doc.body.appendChild(doc.createElement('div'));
    const moves = [];
    ui.onHandScroll(box, (e) => moves.push(e.type), { touch: (e) => e.touches.length > 1 });
    box.dispatchEvent({ type: 'touchmove', touches: [{}] });
    expect(moves).toEqual([]);
    box.dispatchEvent({ type: 'touchmove', touches: [{}, {}] });
    box.dispatchEvent({ type: 'wheel', ctrlKey: false });
    expect(moves).toEqual(['touchmove', 'wheel']);
  });

  it('without the choice every finger move counts, as before', () => {
    const doc = createDocument();
    const box = doc.body.appendChild(doc.createElement('div'));
    const moves = [];
    ui.onHandScroll(box, (e) => moves.push(e.type));
    box.dispatchEvent({ type: 'touchmove', touches: [{}] });
    expect(moves).toEqual(['touchmove']);
  });
});

describe('a follower: a view that keeps a place in sight from sizes it keeps itself', () => {
  // A box standing in for a scrolling element: it counts each time a size or the scroll is read.
  function fakeBox(width, left) {
    const box = { reads: 0, listeners: {}, _left: left || 0, addEventListener(t, f) { this.listeners[t] = f; } };
    Object.defineProperty(box, 'clientWidth', { get() { box.reads++; return width; } });
    Object.defineProperty(box, 'scrollLeft', { get() { box.reads++; return box._left; }, set(v) { box._left = v; } });
    return box;
  }
  function fakeWin() {
    const made = [];
    return { made, ResizeObserver: class { constructor(fn) { this.fn = fn; made.push(this); } observe() { this.fn(); } } };
  }

  it('scrolls a page at a time and reads no size while the place stays in view', () => {
    const box = fakeBox(400);
    const f = ui.follower(box, true, fakeWin());
    const before = box.reads;
    for (let x = 0; x < 390; x += 10) expect(f.keep(x, x + 2)).toBe(false);
    expect(box.reads).toBe(before);
    expect(f.keep(450, 452)).toBe(true);
    expect(box._left).toBe(350);
    expect(f.keep(500, 502)).toBe(false);
    expect(box.reads).toBe(before);
  });

  it('a scroll by hand or by the app is taken from the scroll event', () => {
    const box = fakeBox(400);
    const f = ui.follower(box, true, fakeWin());
    box._left = 1000;
    box.listeners.scroll();
    expect(f.keep(1100, 1102)).toBe(false);
    expect(f.keep(100, 102)).toBe(true);
    expect(box._left).toBe(0);
  });

  it('without a resize observer it reads the size when asked', () => {
    const box = fakeBox(400);
    const f = ui.follower(box, true, {});
    expect(f.keep(450, 452)).toBe(true);
    expect(box._left).toBe(350);
  });

  it('down the page as well as sideways', () => {
    const box = { listeners: {}, scrollTop: 0, clientHeight: 200, addEventListener(t, fn) { this.listeners[t] = fn; } };
    const f = ui.follower(box, false, {});
    expect(f.keep(300, 320)).toBe(true);
    expect(box.scrollTop).toBe(250);
  });
});

describe('a list keeps the item playing in sight (the position list)', () => {
  // A list box 200 px tall, scrolled to the top, holding an item at `top` px down its contents.
  function rig(top, overflow) {
    const win = { getComputedStyle: (n) => ({ overflowY: n.over || 'visible' }) };
    const doc = { defaultView: win };
    const box = { nodeType: 1, over: overflow, scrollTop: 0, clientHeight: 200, scrollHeight: 2000, clientTop: 0, parentNode: null,
      getBoundingClientRect() { return { top: 100, height: 200 }; } };
    const list = { nodeType: 1, parentNode: box };
    const item = { nodeType: 1, ownerDocument: doc, parentNode: list,
      getBoundingClientRect() { return { top: 100 + top - box.scrollTop, height: 20 }; } };
    return { box, item };
  }

  it('an item below the view brings it a quarter of the way in', () => {
    const r = rig(500, 'auto');
    expect(ui.keepItemInView(r.item)).toBe(true);
    expect(r.box.scrollTop).toBe(450);                       // [C: 500 - 200 / 4]
  });

  it('an item in view: nothing moves', () => {
    const r = rig(50, 'auto');
    expect(ui.keepItemInView(r.item)).toBe(false);
    expect(r.box.scrollTop).toBe(0);
  });

  it('nothing that scrolls above it: nothing moves', () => {
    const r = rig(500, 'visible');
    expect(ui.keepItemInView(r.item)).toBe(false);
  });
});
