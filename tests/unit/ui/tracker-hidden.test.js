// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-024, UIX-036, NFR-011. The Pro tracker does not draw while it is hidden in Simple view:
// a change to the song, the cursor or the playing row made in Simple builds no row and asks for
// no room bars (the room bars replay the whole song); what was missed is drawn once, when Pro is
// next shown, from the song as it is then. In Pro nothing changes: every change is drawn at once.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { createDocument } = require('../../helpers/mini-dom.js');
const App = load('src/ui/frame.js');
load('src/ui/tracker-model.js');
load('src/ui/tracker.js');
const core = App.core;

function rig(view) {
  const doc = createDocument();
  doc.getElementById = () => null;
  doc.createDocumentFragment = () => doc.createElement('fragment');
  const proto = Object.getPrototypeOf(doc.createElement('div'));
  proto.scrollIntoView = function () {};
  const song = core.createSong({ rows: 16, speed: 3 });
  song.patterns.push(JSON.parse(JSON.stringify(song.patterns[0])));
  song.positions = [0, 1];
  const store = App.ui.createStore({ song: song, view: view || 'pro' });
  const grid = App.ui.createTracker(doc, store, {});
  return { doc, store, grid, proto };
}
const rowsOf = (grid) => grid.querySelectorAll('.tracker-row');
// What the grid's work costs while fn runs: rows built and room bars asked for.
function during(r, fn) {
  const realRoom = core.virtualRoom;
  const realMake = r.doc.createElement;
  let rooms = 0;
  let made = 0;
  core.virtualRoom = function () { rooms++; return realRoom.apply(this, arguments); };
  r.doc.createElement = function () { made++; return realMake.apply(this, arguments); };
  try { fn(); } finally { core.virtualRoom = realRoom; r.doc.createElement = realMake; }
  return { rooms, made };
}
const typeNote = (store, row, note) => store.edit((song) => {
  song.patterns[store.patternIndex()].channels['1A'][row] = { note: note, sample: 0 };
  return true;
}, { pattern: store.patternIndex(), channel: 0, row: row });
// The same note written as a change of the whole song, which a shown grid draws by drawing every row
// (the page stand-in has no replaceChild for the one-cell path's channel heads).
const writeNote = (store, row, note) => store.edit((song) => {
  song.patterns[store.patternIndex()].channels['1A'][row] = { note: note, sample: 0 };
  return true;
});

describe('the Pro tracker while it is hidden in Simple view', () => {
  it('a note written, a whole-song change, the cursor and the playing row draw nothing and ask for no room', () => {
    const r = rig('pro');
    r.store.set({ view: 'simple' });
    const first = rowsOf(r.grid)[0];
    const cost = during(r, () => {
      typeNote(r.store, 2, 60);
      r.store.edit((song) => { song.patterns[0].rows = 24; return true; });
      r.store.set({ row: 5, channel: 1 });
      r.store.set({ position: 1 });
      r.store.set({ playing: true, playPosition: 0, playRow: 3 });
      r.store.set({ playing: false });
    });
    expect(cost.rooms).toBe(0);
    expect(cost.made).toBe(0);
    // The rows are the ones drawn before Simple was shown.
    expect(rowsOf(r.grid)[0]).toBe(first);
    delete r.proto.scrollIntoView;
  });

  it('shown again, the grid is drawn once from the song as it is now', () => {
    const r = rig('pro');
    r.store.set({ view: 'simple' });
    typeNote(r.store, 2, 60);
    r.store.edit((song) => { song.patterns[0].rows = 24; return true; });
    r.store.set({ row: 5, channel: 1 });
    const before = rowsOf(r.grid)[0];
    const cost = during(r, () => r.store.set({ view: 'pro' }));
    expect(cost.made).toBeGreaterThan(0);
    const rows = rowsOf(r.grid);
    expect(rows.length).toBe(24);
    expect(rows[0]).not.toBe(before);
    // The note written in Simple is in its cell, and the cursor is where it was put.
    const fresh = rig('pro');
    writeNote(fresh.store, 2, 60);
    fresh.store.edit((song) => { song.patterns[0].rows = 24; return true; });
    fresh.store.set({ row: 5, channel: 1 });
    expect(rows[2].textContent).toBe(rowsOf(fresh.grid)[2].textContent);
    expect(r.grid.querySelectorAll('.cursor').length).toBe(fresh.grid.querySelectorAll('.cursor').length);
    expect(rows[5].querySelectorAll('.cursor').length).toBe(rowsOf(fresh.grid)[5].querySelectorAll('.cursor').length);
    delete r.proto.scrollIntoView;
  });

  it('nothing missed, nothing drawn: Simple and back with no change keeps the rows', () => {
    const r = rig('pro');
    const first = rowsOf(r.grid)[0];
    r.store.set({ view: 'simple' });
    const cost = during(r, () => r.store.set({ view: 'pro' }));
    expect(cost.made).toBe(0);
    expect(rowsOf(r.grid)[0]).toBe(first);
    delete r.proto.scrollIntoView;
  });

  it('a tracker first made while Simple is shown is drawn when Pro is shown', () => {
    const r = rig('simple');
    typeNote(r.store, 1, 62);
    r.store.set({ view: 'pro' });
    const fresh = rig('pro');
    writeNote(fresh.store, 1, 62);
    expect(rowsOf(r.grid).length).toBe(16);
    expect(rowsOf(r.grid)[1].textContent).toBe(rowsOf(fresh.grid)[1].textContent);
    delete r.proto.scrollIntoView;
  });

  it('in Pro every change is drawn at once, as before', () => {
    const r = rig('pro');
    const cost = during(r, () => r.store.edit((song) => { song.patterns[0].rows = 24; return true; }));
    expect(cost.made).toBeGreaterThan(0);
    expect(rowsOf(r.grid).length).toBe(24);
    delete r.proto.scrollIntoView;
  });
});
