// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-028, NOT-002, UIX-015. Simple always follows the song while it plays, whatever the Pro Follow
// switch says (D0k, 11 December 2026); a hand scroll in Simple pauses following until the next Play, and
// that pause does not change the Pro switch. In Pro, the one shared switch rules as before.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/frame.js');
load('src/ui/tracker-model.js');
const { createStore, createTransport } = App.ui;
const { createSong } = App.core;

function song() {
  const s = createSong({ rows: 8, speed: 3 });
  const empty = () => ({ rows: 8, channels: App.core.songChips.cellsFrom([new Array(8).fill(null), new Array(8).fill(null), new Array(8).fill(null)]) });
  s.patterns = [empty(), empty()];
  s.patterns[0].channels['1A'][0] = { note: 60, sample: 0, volume: 15 };
  s.patterns[1].channels['1B'][0] = { note: 48, sample: 0, volume: 12 };
  s.positions = [0, 1, 0];
  return s;
}

function rig(view) {
  const handlers = {};
  const player = {
    context: { currentTime: 0 },
    on: (name, fn) => { handlers[name] = fn; },
    start: () => Promise.resolve({ started: true }),
    play: () => undefined,
    listen: () => {},
    stop: () => {},
    close: () => {},
  };
  const win = { setTimeout: (fn) => { fn(); return 1; }, clearTimeout: () => {} };
  const store = createStore({ song: song(), view: view });
  const transport = createTransport(store, win, { createPlayer: () => player });
  return { store, transport, handlers };
}

describe('which views follow: one rule for every view', () => {
  it('Pro follows when the shared switch is on', () => {
    expect(App.ui.following({ view: 'pro', follow: true })).toBe(true);
    expect(App.ui.following({ view: 'pro', follow: false })).toBe(false);
  });

  it('Simple follows whatever the Pro switch says, unless a hand scroll paused it', () => {
    expect(App.ui.following({ view: 'simple', follow: false })).toBe(true);
    expect(App.ui.following({ view: 'simple', follow: true })).toBe(true);
    expect(App.ui.following({ view: 'simple', follow: true, simpleFollowPaused: true })).toBe(false);
  });

  it('the store starts with Simple not paused', () => {
    expect(createStore({ song: song() }).state.simpleFollowPaused).toBe(false);
  });
});

describe('a hand scroll pauses following', () => {
  it('in Simple it pauses Simple only and leaves the Pro switch as it was', () => {
    for (const follow of [true, false]) {
      const store = createStore({ song: song(), view: 'simple' });
      store.set({ follow: follow, playing: true, playPosition: 0, playRow: 2 });
      App.ui.pauseFollow(store);
      expect(store.state.simpleFollowPaused).toBe(true);
      expect(store.state.follow).toBe(follow);
      expect(store.state.followPaused).toBe(false);
      expect(App.ui.following(store.state)).toBe(false);
    }
  });

  it('in Simple nothing is paused while the song is stopped', () => {
    const store = createStore({ song: song(), view: 'simple' });
    App.ui.pauseFollow(store);
    expect(store.state.simpleFollowPaused).toBe(false);
  });

  it('in Pro it pauses the shared switch as before', () => {
    const store = createStore({ song: song(), view: 'pro' });
    store.set({ follow: true, playing: true, playPosition: 0, playRow: 2 });
    App.ui.pauseFollow(store);
    expect(store.state).toMatchObject({ follow: false, followPaused: true, simpleFollowPaused: false });
  });
});

describe('the block on screen follows the song', () => {
  it('in Simple with the Pro switch off, the block on screen still changes with the music', async () => {
    const r = rig('simple');
    r.store.set({ follow: false });
    await r.transport.play();
    r.handlers.position({ frame: 31, at: 0 });
    expect(r.store.state).toMatchObject({ playPosition: 1, playRow: 2, position: 1 });
  });

  it('in Simple paused by hand, the block on screen stays put; the next Play resumes and the Pro switch is unchanged', async () => {
    const r = rig('simple');
    r.store.set({ follow: false });
    await r.transport.play();
    r.handlers.position({ frame: 0, at: 0 });
    App.ui.pauseFollow(r.store);
    r.handlers.position({ frame: 31, at: 0 });
    expect(r.store.state).toMatchObject({ playPosition: 1, position: 0 });
    r.transport.stop();
    await r.transport.play();
    expect(r.store.state).toMatchObject({ simpleFollowPaused: false, follow: false });
    r.handlers.position({ frame: 31, at: 0 });
    expect(r.store.state.position).toBe(1);
  });

  it('in Pro with the switch off, the block on screen stays put', async () => {
    const r = rig('pro');
    r.store.set({ follow: false, position: 0 });
    await r.transport.play();
    r.handlers.position({ frame: 31, at: 0 });
    expect(r.store.state).toMatchObject({ playPosition: 1, position: 0 });
  });
});
