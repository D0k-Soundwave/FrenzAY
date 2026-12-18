// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: PLT-008, PLT-016. Keeping the open song: the "unsaved" and "waiting"
// flags, the autosave loop and the state the top bar shows
// (docs/design/saving.md sections 2, 4 and 12).
'use strict';
const { describe, it, expect, load, gridOf } = require('../../helpers/harness.js');
const App = load('src/ui/keeper.js');
load('src/ui/tracker-model.js');
const { createStore, createKeeper, tracker, KEEPING } = App.ui;
const { createSong } = App.core;

// A clock the test moves by hand.
function fakeClock() {
  let now = 0;
  let next = 1;
  const timers = new Map();
  return {
    now: () => now,
    setTimeout(fn, ms) { const id = next++; timers.set(id, { fn, at: now + ms }); return id; },
    clearTimeout(id) { timers.delete(id); },
    // Moves time on, running each timer that falls due, in order.
    async advance(ms) {
      const end = now + ms;
      for (;;) {
        let due = null;
        for (const [id, t] of timers) if (t.at <= end && (!due || t.at < due[1].at)) due = [id, t];
        if (!due) break;
        timers.delete(due[0]);
        now = due[1].at;
        due[1].fn();
        await settle();
      }
      now = end;
      await settle();
    },
  };
}
const settle = () => new Promise((resolve) => setImmediate(resolve));

// Stands in for the project file layer: records each autosave.
function fakeIO(options) {
  const o = options || {};
  const writes = [];
  let hold = null;
  return {
    writes,
    // Makes the next autosave wait until release() is called.
    holdNext() { let release; hold = new Promise((r) => { release = r; }); return () => release(); },
    autosaveSong(songId, song) {
      const text = JSON.stringify(song);
      const answer = () => {
        writes.push({ songId, text });
        return o.refuse ? { ok: false, error: 'refused' } : { ok: true, kept: 1, time: 0 };
      };
      if (hold) { const h = hold; hold = null; return h.then(answer); }
      return Promise.resolve(answer());
    },
  };
}

function setup(options) {
  const o = options || {};
  const clock = fakeClock();
  const io = fakeIO(o);
  const store = createStore({ song: createSong({ rows: 8 }) });
  let n = 0;
  const keeper = createKeeper(store, {
    io: () => Promise.resolve(io), clock, newId: () => 'song' + (++n),
    persistent: o.persistent === undefined ? true : o.persistent,
    leave: o.leave, handOver: o.handOver, forget: o.forget,
  });
  return { clock, io, store, keeper };
}
// Writes a note into the first channel; each call a different note, so each is a change.
let nextNote = 40;
const typeNote = (store, row) => {
  nextNote = nextNote >= 90 ? 40 : nextNote + 1;
  return store.edit(() => tracker.editCell(gridOf(store.pattern()), 0, row || 0, { note: nextNote }), { pattern: store.patternIndex(), channel: 0, row: row || 0 });
};

describe('keeping the open song', () => {
  it('waits 2 seconds after the last change, and at most 10 seconds while changes keep coming', () => {
    expect(KEEPING.quiet).toBe(2000);
    expect(KEEPING.longest).toBe(10000);
  });

  it('a new song has nothing unsaved and nothing waiting, and the top bar says it is kept', () => {
    const { keeper, store } = setup();
    expect(keeper.info()).toMatchObject({ songId: 'song1', unsaved: false, waiting: false, file: null });
    expect(keeper.shown()).toBe('kept');
    expect(store.state.keeping).toBe('kept');
  });

  it('a change is waiting and shows "saving"; it is written 2 seconds after the last change, and then shows "kept"', async () => {
    const { keeper, store, io, clock } = setup();
    typeNote(store);
    expect(keeper.info()).toMatchObject({ unsaved: true, waiting: true });
    expect(store.state.keeping).toBe('saving');
    await clock.advance(1999);
    expect(io.writes.length).toBe(0);
    await clock.advance(1);
    expect(io.writes.length).toBe(1);
    expect(io.writes[0].songId).toBe('song1');
    expect(io.writes[0].text).toBe(JSON.stringify(store.state.song));
    expect(keeper.info()).toMatchObject({ unsaved: true, waiting: false });
    expect(store.state.keeping).toBe('kept');
  });

  it('while changes keep coming a copy is still written within 10 seconds of the first', async () => {
    const { store, io, clock } = setup();
    for (let s = 0; s < 9; s++) { typeNote(store, s % 8); await clock.advance(1000); }
    expect(io.writes.length).toBe(0);
    typeNote(store, 1);
    await clock.advance(1000);
    expect(io.writes.length).toBe(1);
  });

  it('a change made while a copy is being written is written after it', async () => {
    const { store, io, clock, keeper } = setup();
    typeNote(store, 0);
    const release = io.holdNext();
    await clock.advance(2000);
    expect(store.state.keeping).toBe('saving');
    typeNote(store, 1);
    release();
    await settle();
    expect(io.writes.length).toBe(1);
    expect(keeper.info().waiting).toBe(true);
    await clock.advance(2000);
    expect(io.writes.length).toBe(2);
    expect(io.writes[1].text).toBe(JSON.stringify(store.state.song));
    expect(keeper.info().waiting).toBe(false);
  });

  it('flush writes a waiting change at once, for when the tab is hidden', async () => {
    const { store, io, keeper, clock } = setup();
    typeNote(store);
    await keeper.flush();
    expect(io.writes.length).toBe(1);
    expect(keeper.info().waiting).toBe(false);
    // Nothing more is written when the timer would have run.
    await clock.advance(10000);
    expect(io.writes.length).toBe(1);
    // With nothing waiting, flush writes nothing.
    await keeper.flush();
    expect(io.writes.length).toBe(1);
  });

  // REQ: PLT-008. saving.md 2: "at once when the tab is hidden or the page is
  // about to close". A page that is going may be stopped before a database
  // write ends (measured in Chromium and Firefox, 4 December 2026), so the
  // waiting song is first handed over at once, in the same moment.
  it('leaving hands the waiting song over at once, in the same moment, and only when a change waits', () => {
    const left = [];
    const { store, keeper } = setup({ leave: (songId, song) => left.push({ songId, song }) });
    keeper.leaving();
    expect(left.length).toBe(0);
    typeNote(store);
    keeper.leaving();
    expect(left.length).toBe(1);
    expect(left[0].songId).toBe('song1');
    expect(left[0].song).toBe(store.state.song);
  });

  // The same for a copy whose write has begun but not ended: the page may be
  // stopped before it ends, so the song is handed over too. Once written, it
  // is not (seen lost in the whole browser matrix, 4 December 2026: a note
  // typed and the page reloaded at once, under load).
  it('leaving also hands over a song whose copy is still being written, and not one already written', async () => {
    const left = [];
    const { store, keeper, io, clock } = setup({ leave: (songId, song) => left.push({ songId, song }) });
    typeNote(store);
    const release = io.holdNext();
    await clock.advance(KEEPING.quiet);
    expect(keeper.info().writing).toBe(true);
    expect(keeper.info().waiting).toBe(false);
    keeper.leaving();
    expect(left.length).toBe(1);
    expect(left[0].song).toBe(store.state.song);
    release();
    await settle();
    await settle();
    expect(keeper.info().writing).toBe(false);
    keeper.leaving();
    expect(left.length).toBe(1);
  });

  // A page that goes may not run, or not finish, its last moment: measured
  // 7 December 2026, the next start found no hand-over and no copy after a
  // note typed and the page reloaded at once (2 of about 1,000 in Chrome).
  // So the waiting song is handed over as it changes too.
  it('a change hands the song over at once, then at most every quarter second while changes keep coming', async () => {
    const handed = [];
    const { store, keeper, clock } = setup({ handOver: (songId, song) => handed.push({ songId, song, at: clock.now() }) });
    typeNote(store);
    expect(handed.length).toBe(1);
    expect(handed[0].songId).toBe('song1');
    expect(handed[0].song).toBe(store.state.song);
    // Three more changes inside the quarter second: one more hand-over, at its end.
    await clock.advance(50);
    typeNote(store);
    await clock.advance(50);
    typeNote(store);
    typeNote(store, 1);
    expect(handed.length).toBe(1);
    await clock.advance(KEEPING.handOver);
    expect(handed.map((h) => h.at)).toEqual([0, KEEPING.handOver]);
    expect(KEEPING.handOver).toBe(250);
    // After a pause, at once again.
    await clock.advance(KEEPING.handOver);
    keeper.flush();
    typeNote(store);
    expect(handed.length).toBe(3);
  });

  it('once a copy is written and nothing waits, or the song is saved, its hand-over is forgotten; not while a change still waits', async () => {
    const forgot = [];
    const { store, keeper, io, clock } = setup({ handOver: () => {}, forget: (songId) => forgot.push(songId) });
    typeNote(store);
    const release = io.holdNext();
    await clock.advance(KEEPING.quiet);
    // A change comes while the copy is written: still waiting, not forgotten.
    typeNote(store);
    release();
    await settle();
    await settle();
    expect(forgot).toEqual([]);
    await keeper.flush();
    expect(forgot).toEqual(['song1']);
    typeNote(store);
    keeper.saved({ name: 'x' + App.identity.fileExtension, handle: null, how: 'download' }, store.revision());
    expect(forgot).toEqual(['song1', 'song1']);
  });

  it('a refused copy keeps the hand-over', async () => {
    const forgot = [];
    const { store, keeper } = setup({ refuse: true, handOver: () => {}, forget: (songId) => forgot.push(songId) });
    typeNote(store);
    await keeper.flush();
    expect(forgot).toEqual([]);
  });

  it('undo and redo are changes; moving the cursor is not', async () => {
    const { store, io, clock } = setup();
    store.set({ row: 3 });
    await clock.advance(5000);
    expect(io.writes.length).toBe(0);
    typeNote(store);
    await clock.advance(2000);
    store.undo();
    await clock.advance(2000);
    expect(io.writes.length).toBe(2);
    expect(io.writes[1].text).toBe(JSON.stringify(store.state.song));
  });

  it('when the browser keeps nothing, the first change shows "not kept"', async () => {
    const { store, clock } = setup({ persistent: false });
    expect(store.state.keeping).toBe('kept');
    typeNote(store);
    expect(store.state.keeping).toBe('not-kept');
    await clock.advance(2000);
    expect(store.state.keeping).toBe('not-kept');
  });

  it('learns later that the browser keeps nothing, as the storage answers after the screen is drawn', async () => {
    const { store, keeper } = setup({ persistent: null });
    typeNote(store);
    expect(store.state.keeping).toBe('saving');
    keeper.setPersistent(false);
    expect(store.state.keeping).toBe('not-kept');
  });

  it('a copy the browser refuses shows "not kept" and stays waiting', async () => {
    const { store, clock, keeper } = setup({ refuse: true });
    typeNote(store);
    await clock.advance(2000);
    expect(store.state.keeping).toBe('not-kept');
    expect(keeper.info()).toMatchObject({ waiting: true, notKept: true });
  });

  it('another song put in the store starts afresh under a new id', async () => {
    const { store, keeper, io, clock } = setup();
    typeNote(store);
    await clock.advance(2000);
    store.setSong(createSong({ rows: 8 }));
    expect(keeper.info()).toMatchObject({ songId: 'song2', unsaved: false, waiting: false, file: null });
    expect(store.state.keeping).toBe('kept');
    typeNote(store);
    await clock.advance(2000);
    expect(io.writes.map((w) => w.songId)).toEqual(['song1', 'song2']);
  });

  it('a song id never holds the character the copies use to separate their names', () => {
    const { keeper } = setup();
    const real = createKeeper(createStore({ song: createSong({ rows: 8 }) }), { io: () => Promise.resolve(fakeIO()), clock: fakeClock() });
    expect(keeper.info().songId).toBe('song1');
    expect(real.info().songId).toMatch(/^[a-z0-9]+$/);
    const other = createKeeper(createStore({ song: createSong({ rows: 8 }) }), { io: () => Promise.resolve(fakeIO()), clock: fakeClock() });
    expect(other.info().songId).not.toBe(real.info().songId);
  });
});

// import-export.md 12.2 point 3, help text BJ: only the project file keeps
// everything. A save without it leaves the song "saved as" those types.
describe('a save without the project file (saved.partial)', () => {
  it('a song saved only as other types shows the partial state, with the types, until a project file is saved', async () => {
    const { store, clock, keeper } = setup();
    typeNote(store);
    await clock.advance(2000);
    keeper.savedOthers(['wav', 'pt3'], store.revision());
    expect(store.state.keeping).toBe('partial');
    expect(store.state.savedTypes).toEqual(['wav', 'pt3']);
    expect(keeper.atRisk()).toBe(true);
    keeper.saved({ name: 'x' + App.identity.fileExtension, handle: null, how: 'download' }, store.revision());
    expect(store.state.keeping).toBe('saved');
    expect(store.state.savedTypes).toEqual([]);
    expect(keeper.atRisk()).toBe(false);
  });
  it('a project file up to date stays Saved after another type is saved; a change after that is partial', async () => {
    const { store, clock, keeper } = setup();
    typeNote(store);
    await clock.advance(2000);
    keeper.saved({ name: 'x' + App.identity.fileExtension, handle: null, how: 'download' }, store.revision());
    keeper.savedOthers(['wav'], store.revision());
    expect(store.state.keeping).toBe('saved');
    typeNote(store);
    await clock.advance(2000);
    expect(store.state.keeping).toBe('partial');
  });
  it('a change after a project save alone is kept as before (Autosaved), and another song starts afresh', async () => {
    const { store, clock, keeper } = setup();
    keeper.saved({ name: 'x' + App.identity.fileExtension, handle: null, how: 'download' }, store.revision());
    typeNote(store);
    await clock.advance(2000);
    expect(store.state.keeping).toBe('kept');
    keeper.savedOthers(['wav'], store.revision());
    store.setSong(createSong({ rows: 8 }));
    expect(store.state.keeping).toBe('kept');
    expect(store.state.savedTypes).toEqual([]);
  });
});
