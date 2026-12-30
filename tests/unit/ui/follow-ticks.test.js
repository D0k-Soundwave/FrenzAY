// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NFR-011, UIX-028. A row played asks little of the page: a change that is only a play tick
// (where the song is playing, and the place Follow moves to) is known as one, so a score moves only
// its playhead; a score's page turn writes the scroll only when it moves; a grid out of sight is not
// measured.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { createDocument } = require('../../helpers/mini-dom.js');
const App = load('src/ui/frame.js');
const ui = App.ui;

// A box that scrolls, counting the writes to its scroll.
function box(height) {
  let top = 0;
  const b = { writes: 0, clientHeight: height, clientWidth: 300, scrollLeft: 0, addEventListener() {} };
  Object.defineProperty(b, 'scrollTop', { get: () => top, set: (v) => { top = v; b.writes++; } });
  return b;
}

describe('a play tick is known as one', () => {
  it('a change of only the row and block playing, and the place followed, is a play tick', () => {
    expect(ui.playTick(['playRow'])).toBe(true);
    expect(ui.playTick(['playRow', 'playPosition'])).toBe(true);
    expect(ui.playTick(['playRow', 'playPosition', 'position'])).toBe(true);
  });
  it('any other change, or no list of changes, is not', () => {
    expect(ui.playTick(['playRow', 'song'])).toBe(false);
    expect(ui.playTick(['row'])).toBe(false);
    expect(ui.playTick([])).toBe(false);
    expect(ui.playTick(undefined)).toBe(false);
  });
});

describe("the scores' page turn", () => {
  it('scrolls when the line is not wholly in sight, and not when it is', () => {
    const b = box(400);
    const f = ui.follower(b, false, {});
    expect(f.show(10, 100, 10)).toBe(false);
    expect(b.writes).toBe(0);
    expect(f.show(500, 600, 476)).toBe(true);
    expect(b.scrollTop).toBe(476);
    expect(f.show(-20, 80, -20)).toBe(true);
    expect(b.scrollTop).toBe(0);
  });
  it('a line taller than the box is scrolled to once, not again on every row', () => {
    const b = box(464);
    const f = ui.follower(b, false, {});
    expect(f.show(4, 606, 4)).toBe(true);
    for (let i = 0; i < 10; i++) expect(f.show(4, 606, 4)).toBe(false);
    expect(b.writes).toBe(1);
    expect(b.scrollTop).toBe(4);
  });
});

describe('a grid out of sight', () => {
  it('is known from the hidden attribute above it, and is not brought into sight', () => {
    const doc = createDocument();
    const outer = doc.createElement('div');
    const row = doc.createElement('div');
    outer.appendChild(row);
    doc.body.appendChild(outer);
    expect(ui.hiddenTree(row)).toBe(false);
    outer.setAttribute('hidden', '');
    expect(ui.hiddenTree(row)).toBe(true);
    expect(ui.keepItemInView(row)).toBe(false);
  });
});
