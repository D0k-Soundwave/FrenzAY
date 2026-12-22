// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-042, UIX-040. The Keys choice (Try out or Write) and Edit mode are one thing in the store: the very first
// visit starts on Try out (start.js then puts back the choice kept on the device); naming either one in a patch sets
// both, so every reader of editMode is unchanged; a choice that does not exist is refused. The choice is app state: it is not part of the song the store holds.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/store.js');
const { createStore } = App.ui;
const { createSong } = App.core;

describe('the Keys choice and Edit mode are one', () => {
  it('the very first visit starts on Try out, with writing off', () => {
    const store = createStore({ song: createSong({ rows: 8 }) });
    expect(store.state.keys).toBe('try');
    expect(store.state.editMode).toBe(false);
  });

  it('naming keys sets Edit mode, and naming Edit mode sets keys', () => {
    const store = createStore({ song: createSong({ rows: 8 }) });
    store.set({ keys: 'write' });
    expect(store.state.editMode).toBe(true);
    store.set({ keys: 'try' });
    expect(store.state.editMode).toBe(false);
    store.set({ editMode: true });
    expect(store.state.keys).toBe('write');
    store.set({ editMode: false });
    expect(store.state.keys).toBe('try');
  });

  it('listeners hear both names change in the one update', () => {
    const store = createStore({ song: createSong({ rows: 8 }) });
    const heard = [];
    store.subscribe((state, changed) => heard.push(changed.slice().sort().join(',')));
    store.set({ keys: 'write' });
    expect(heard).toEqual(['editMode,keys']);
  });

  it('a choice that does not exist is refused and changes nothing', () => {
    const store = createStore({ song: createSong({ rows: 8 }) });
    expect(() => store.set({ keys: 'sing' })).toThrow(RangeError);
    expect(store.state.keys).toBe('try');
  });

  it('the song the store holds says nothing of the choice', () => {
    const store = createStore({ song: createSong({ rows: 8 }) });
    store.set({ keys: 'write' });
    expect(JSON.stringify(store.state.song)).not.toMatch(/"keys"|editMode/);
  });
});
