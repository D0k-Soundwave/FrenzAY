// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-028, UIX-015. The tracker while the song plays and Follow is on (D0k, 11 December 2026): when the
// music moves to the next pattern, the new pattern's playing row is brought into sight at once, not a row
// later; moving the cursor or typing does not pause following, and the rows do not jump away from the
// playing line to the cursor (sideways still shows the cursor's channel). Stopped, or with following paused,
// the cursor is brought into sight as before.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { createDocument } = require('../../helpers/mini-dom.js');
const App = load('src/ui/frame.js');
load('src/ui/tracker-model.js');
load('src/ui/tracker.js');

// The page stand-in, with what the tracker asks of it; each element records being scrolled into
// sight, and doing so moves the grid's rows (scrollTop) and columns (scrollLeft) as a browser would.
function rig() {
  const doc = createDocument();
  doc.getElementById = () => null;
  doc.createDocumentFragment = () => doc.createElement('fragment');
  const proto = Object.getPrototypeOf(doc.createElement('div'));
  const seen = [];
  let grid = null;
  proto.scrollIntoView = function () {
    seen.push(this);
    if (grid) { grid.scrollTop = 1000 + seen.length; grid.scrollLeft = 2000 + seen.length; }
  };
  const song = App.core.createSong({ rows: 16, speed: 3 });
  song.patterns.push(JSON.parse(JSON.stringify(song.patterns[0])));
  song.positions = [0, 1];
  const store = App.ui.createStore({ song: song, view: 'pro' });
  grid = App.ui.createTracker(doc, store, {});
  grid.scrollTop = 0; grid.scrollLeft = 0;
  seen.length = 0;
  return { doc, store, grid, seen, proto };
}
// The n-th row of the pattern drawn now.
const rowAt = (grid, n) => grid.querySelectorAll('.tracker-row')[n];

describe('the tracker follows into the next pattern at once', () => {
  it('the new pattern\'s playing row is brought into sight as it is drawn', () => {
    const r = rig();
    r.store.set({ playing: true, playPosition: 0, playRow: 15, follow: true });
    r.seen.length = 0;
    // The music moves on: the transport moves the screen and the row together.
    r.store.set({ position: 1, playPosition: 1, playRow: 0 });
    const rows = r.seen.filter((el) => el.classList.contains('playing'));
    expect(rows.length >= 1).toBe(true);
    expect(rows[rows.length - 1]).toBe(rowAt(r.grid, 0));
    delete r.proto.scrollIntoView;
  });

  it('with Follow off nothing is scrolled to the playing row', () => {
    const r = rig();
    r.store.set({ playing: true, playPosition: 0, playRow: 3, follow: false });
    r.store.set({ position: 1 });
    r.store.set({ playPosition: 1, playRow: 0 });
    expect(r.seen.filter((el) => el.classList.contains('playing')).length).toBe(0);
    delete r.proto.scrollIntoView;
  });
});

describe('moving the cursor while following', () => {
  it('playing with Follow on: the rows stay on the playing line, the columns may move to the cursor', () => {
    const r = rig();
    r.store.set({ playing: true, playPosition: 0, playRow: 2, follow: true });
    r.grid.scrollTop = 40; r.grid.scrollLeft = 0;
    r.store.set({ row: 12, channel: 2 });
    expect(r.grid.scrollTop).toBe(40);
    expect(r.grid.scrollLeft > 0).toBe(true);
    // Following is not paused by it.
    expect(r.store.state).toMatchObject({ follow: true, followPaused: false });
    delete r.proto.scrollIntoView;
  });

  it('stopped: the cursor is brought into sight up and down as before', () => {
    const r = rig();
    r.grid.scrollTop = 40;
    r.store.set({ row: 12 });
    expect(r.grid.scrollTop).not.toBe(40);
    delete r.proto.scrollIntoView;
  });

  it('playing with following paused by a hand scroll: the cursor is brought into sight', () => {
    const r = rig();
    r.store.set({ playing: true, playPosition: 0, playRow: 2, follow: true });
    App.ui.pauseFollow(r.store);
    r.grid.scrollTop = 40;
    r.store.set({ row: 12 });
    expect(r.grid.scrollTop).not.toBe(40);
    delete r.proto.scrollIntoView;
  });
});
