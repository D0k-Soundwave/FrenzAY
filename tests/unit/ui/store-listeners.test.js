// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-023, EDT-002. A change reaches every part of the screen in the same
// frame: the store tells each listener even when one before it fails, and the
// failure is still thrown, on its own, straight after, so it is never hidden.
// (A room map that failed on a song at its true tempo once left the rest of the
// screen undrawn until the next change: notes, sounds and lists seemed not to go.)
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/store.js');
const { createStore, callEach } = App.ui;
const { createSong } = App.core;

// Catches what is thrown later, instead of letting it end the test run.
function catchingLater(run) {
  const was = global.setTimeout;
  const later = [];
  global.setTimeout = (fn) => { later.push(fn); return 0; };
  try { run(); } finally { global.setTimeout = was; }
  const thrown = [];
  later.forEach((fn) => { try { fn(); } catch (e) { thrown.push(e.message); } });
  return thrown;
}

describe('every listener hears every change', () => {
  it('an edit reaches the listeners after one that fails, and the edit is kept', () => {
    const store = createStore({ song: createSong({ rows: 8 }) });
    const heard = [];
    store.subscribe(() => heard.push('first'));
    store.subscribe(() => { throw new Error('a part of the screen failed'); });
    store.subscribe((state, changed) => heard.push('last:' + changed.join(',')));
    let done;
    const thrown = catchingLater(() => { done = store.edit((s) => { s.title = 'Changed'; return true; }); });
    expect(done).toBe(true);
    expect(store.state.song.title).toBe('Changed');
    expect(heard).toEqual(['first', 'last:song']);
    expect(thrown).toEqual(['a part of the screen failed']);
    expect(store.canUndo()).toBe(true);
  });

  it('undo, redo and settings reach them too', () => {
    const store = createStore({ song: createSong({ rows: 8 }) });
    let count = 0;
    store.subscribe(() => { throw new Error('fails every time'); });
    store.subscribe(() => { count++; });
    const thrown = catchingLater(() => {
      store.edit((s) => { s.title = 'A'; return true; });
      store.undo();
      store.redo();
      store.set({ position: 0, row: 3 });
    });
    expect(count).toBe(4);
    expect(thrown.length).toBe(4);
  });

  it('callEach runs a list the same way, for the frame\'s own list of screen parts', () => {
    const ran = [];
    const thrown = catchingLater(() => callEach([
      (a, b) => ran.push(a + b),
      () => { throw new Error('one'); },
      (a) => ran.push(a * 10),
    ], [2, 3]));
    expect(ran).toEqual([5, 20]);
    expect(thrown).toEqual(['one']);
  });
});
