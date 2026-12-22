// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-002, EDT-009. Undo and redo at the store's one door for edits,
// with no limit on how far back; and moving notes higher and lower from the
// pattern grid, which is one undo step however many notes it moves.
'use strict';
const { describe, it, expect, load, gridOf } = require('../../helpers/harness.js');
const App = load('src/ui/frame.js');
load('src/ui/tracker.js');
load('src/ui/strings-palette-en.js');
const { createStore, tracker, transposeChosen, t } = App.ui;
const { createSong, validateSong } = App.core;

// Two patterns of 8 rows, played one after the other.
function song() {
  const s = createSong({ rows: 8 });
  const empty = () => ({ rows: 8, channels: App.core.songChips.cellsFrom([new Array(8).fill(null), new Array(8).fill(null), new Array(8).fill(null)]) });
  s.patterns = [empty(), empty()];
  s.patterns[0].channels['1A'][0] = { note: 60, sample: 0, volume: 15 };
  s.patterns[0].channels['1A'][2] = { note: 64, sample: 0 };
  s.patterns[0].channels['1B'][0] = { note: 48, sample: 0 };
  s.patterns[1].channels['1C'][7] = { note: 72, sample: 0 };
  s.positions = [0, 1];
  expect(validateSong(s).errors).toEqual([]);
  return s;
}
const type = (store, patch) => {
  const where = { pattern: store.patternIndex(), channel: store.state.channel, row: store.state.row };
  return store.edit(() => tracker.editCell(gridOf(store.pattern()), where.channel, where.row, patch), where);
};
const text = (store) => JSON.stringify(store.state.song);

describe('undo and redo', () => {
  it('a new song has nothing to undo or redo', () => {
    const store = createStore({ song: song() });
    expect(store.canUndo()).toBe(false);
    expect(store.canRedo()).toBe(false);
    expect(store.undo()).toBe(false);
    expect(store.redo()).toBe(false);
  });

  it('undo takes back the last change and redo puts it back', () => {
    const store = createStore({ song: song() });
    const before = text(store);
    store.set({ row: 5, channel: 1 });
    expect(type(store, { note: 62, sample: 0 })).toBe(true);
    const after = text(store);
    expect(after).not.toBe(before);
    expect(store.history()).toEqual({ undo: 1, redo: 0 });

    expect(store.undo()).toBe(true);
    expect(text(store)).toBe(before);
    expect(store.pattern().channels['1B'][5]).toBe(null);
    expect(store.history()).toEqual({ undo: 0, redo: 1 });

    expect(store.redo()).toBe(true);
    expect(text(store)).toBe(after);
    expect(store.history()).toEqual({ undo: 1, redo: 0 });
    expect(validateSong(store.state.song).errors).toEqual([]);
  });

  it('a change that changes nothing is not a step', () => {
    const store = createStore({ song: song() });
    expect(type(store, { note: 60 })).toBe(false);     // the note already there
    expect(store.canUndo()).toBe(false);
  });

  it('steps come back in the opposite order, and go forward again in order', () => {
    const store = createStore({ song: song() });
    const states = [text(store)];
    for (let row = 1; row < 8; row++) {
      store.set({ row });
      type(store, { note: 60 + row, sample: 0 });
      states.push(text(store));
    }
    for (let i = 6; i >= 0; i--) { store.undo(); expect(text(store)).toBe(states[i]); }
    expect(store.undo()).toBe(false);
    for (let i = 1; i <= 7; i++) { store.redo(); expect(text(store)).toBe(states[i]); }
    expect(store.redo()).toBe(false);
  });

  it('a new change after an undo drops what could have been redone', () => {
    const store = createStore({ song: song() });
    store.set({ row: 3 });
    type(store, { note: 65, sample: 0 });
    store.undo();
    expect(store.canRedo()).toBe(true);
    type(store, { note: 67, sample: 0 });
    expect(store.canRedo()).toBe(false);
    expect(store.redo()).toBe(false);
    expect(store.pattern().channels['1A'][3].note).toBe(67);
  });

  it('5,000 changes of a note each are all taken back, to the song as it began', () => {
    const store = createStore({ song: song() });
    const before = text(store);
    for (let i = 0; i < 5000; i++) {
      store.set({ row: i % 8, channel: i % 3 });
      type(store, { note: 36 + (i % 60), sample: 0, volume: 1 + (i % 15) });
    }
    expect(store.history().undo).toBe(5000);
    let steps = 0;
    while (store.undo()) steps += 1;
    expect(steps).toBe(5000);
    expect(text(store)).toBe(before);
  });

  it('undo puts the cursor back where the change was made, on the pattern it was made on', () => {
    const store = createStore({ song: song() });
    store.set({ position: 1, row: 6, channel: 2, field: 'volume' });
    type(store, { volume: 9 });
    store.set({ position: 0, row: 0, channel: 0, field: 'note' });
    store.undo();
    expect(store.state).toMatchObject({ position: 1, row: 6, channel: 2, field: 'volume' });
    store.set({ position: 0, row: 1 });
    store.redo();
    expect(store.state).toMatchObject({ position: 1, row: 6, channel: 2, field: 'volume' });
    expect(store.pattern().channels['1C'][6]).toEqual({ volume: 9 });
  });

  it('listeners hear an undo as a change to the song, with where it was', () => {
    const store = createStore({ song: song() });
    store.set({ row: 4 });
    type(store, { note: 70, sample: 0 });
    const heard = [];
    store.subscribe((state, changed, what) => heard.push([changed, what]));
    store.undo();
    expect(heard.length).toBe(1);
    expect(heard[0][0]).toContain('song');
    expect(heard[0][1]).toEqual({ pattern: 0, channel: 0, row: 4 });
  });

  it('a change to whole patterns, and one to the whole song, are undone whole', () => {
    const store = createStore({ song: song() });
    const before = text(store);
    store.edit((s) => { s.patterns[0].channels['1A'][0] = null; s.patterns[1].channels['1C'][7] = { note: 50, sample: 0 }; return true; }, { patterns: [0, 1] });
    store.edit((s) => { s.title = 'Changed'; s.speed = 3; s.patterns[0].channels['1B'][1] = { note: 40, sample: 0 }; return true; });
    const songObject = store.state.song;
    expect(store.state.song.title).toBe('Changed');
    store.undo();
    expect(store.state.song.speed).toBe(6);
    expect(store.state.song).toBe(songObject);          // the same song, put back, not another
    store.undo();
    expect(text(store)).toBe(before);
    store.redo();
    store.redo();
    expect(store.state.song).toMatchObject({ title: 'Changed', speed: 3 });
    expect(store.state.song.patterns[1].channels['1C'][7]).toEqual({ note: 50, sample: 0 });
  });

  it('what was kept for undo cannot be changed by later edits', () => {
    const store = createStore({ song: song() });
    store.set({ row: 2 });
    type(store, { volume: 7 });                         // row 2 now { note: 64, sample: 0, volume: 7 }
    store.pattern().channels['1A'][2].volume = 1;          // changed behind the store's back
    store.undo();
    expect(store.pattern().channels['1A'][2]).toEqual({ note: 64, sample: 0 });
    store.redo();
    expect(store.pattern().channels['1A'][2]).toEqual({ note: 64, sample: 0, volume: 7 });
  });

  it('opening another song forgets the steps of the one before', () => {
    const store = createStore({ song: song() });
    type(store, { note: 61 });
    store.undo();
    type(store, { note: 62 });
    store.setSong(song());
    expect(store.history()).toEqual({ undo: 0, redo: 0 });
  });
});

// Review finding 14, docs/design/saving.md section 12: the list of steps
// has a cap on the text it holds, so a long session cannot grow it without
// limit. The oldest steps go first.
describe('how much undo keeps', () => {
  it('the steps kept hold at most the cap in text; the oldest are dropped first', () => {
    const store = createStore({ song: song(), undoLimit: 3000 });
    const states = [text(store)];
    for (let i = 0; i < 200; i++) {
      store.set({ row: i % 8, channel: i % 3 });
      type(store, { note: 36 + (i % 60), sample: 0, volume: 1 + (i % 15) });
      states.push(text(store));
    }
    const kept = store.history().undo;
    expect(kept).toBeGreaterThan(5);
    expect(kept).toBeLessThan(200);
    expect(store.undoSize()).toBeLessThanOrEqual(3000);
    // What is kept is the newest steps, and each still undoes exactly.
    for (let i = 199; i >= 200 - kept; i--) { store.undo(); expect(text(store)).toBe(states[i]); }
    expect(store.undo()).toBe(false);
  });

  it('a step bigger than the whole cap is kept on its own, so the last change can always be taken back', () => {
    const store = createStore({ song: song(), undoLimit: 10 });
    type(store, { note: 61 });
    type(store, { note: 62 });
    expect(store.history().undo).toBe(1);
    store.undo();
    expect(store.pattern().channels['1A'][0]).toEqual({ note: 61, sample: 0, volume: 15 });
  });

  it('the cap is 20 million characters: about a hundred changes to the whole of the largest real test song', () => {
    // Measured 21 November 2026: the six real PT3 test songs are 49,649 to
    // 104,091 characters as text; a change to the whole song keeps it twice.
    expect(App.ui.UNDO_LIMIT).toBe(20000000);
  });

  it('counts the changes to the song, so the autosave can tell a change from a move of the cursor', () => {
    const store = createStore({ song: song() });
    const start = store.revision();
    store.set({ row: 3 });
    expect(store.revision()).toBe(start);
    type(store, { note: 61 });
    expect(store.revision()).toBe(start + 1);
    store.undo();
    store.redo();
    expect(store.revision()).toBe(start + 3);
    expect(type(store, { note: 61 })).toBe(false);
    expect(store.revision()).toBe(start + 3);
  });
});

describe('moving notes higher and lower from the grid', () => {
  it('with no rows chosen it moves the note under the cursor, one note or one octave', () => {
    const store = createStore({ song: song() });
    store.set({ keys: 'write' });                             // the keys write (UIX-042: each visit starts on Try out)
    expect(transposeChosen(store, 1, 'note').moved).toBe(1);
    expect(store.pattern().channels['1A'][0].note).toBe(61);
    transposeChosen(store, -1, 'octave');
    expect(store.pattern().channels['1A'][0].note).toBe(49);
    expect(store.pattern().channels['1A'][2].note).toBe(64);
    expect(store.pattern().channels['1B'][0].note).toBe(48);
  });

  it('with rows chosen it moves every note in the block, as one undo step', () => {
    const store = createStore({ song: song() });
    store.set({ keys: 'write' });                             // the keys write (UIX-042: each visit starts on Try out)
    const before = text(store);
    store.set({ anchor: { row: 0, channel: 0 }, row: 3, channel: 1 });
    expect(transposeChosen(store, 2, 'note').moved).toBe(3);
    expect(store.pattern().channels['1A'][0].note).toBe(62);
    expect(store.pattern().channels['1A'][2].note).toBe(66);
    expect(store.pattern().channels['1B'][0].note).toBe(50);
    expect(store.history().undo).toBe(1);
    store.undo();
    expect(text(store)).toBe(before);
    // The block is still chosen after the undo, to move it again.
    expect(store.state.anchor).toEqual({ row: 0, channel: 0 });
    expect(store.state).toMatchObject({ row: 3, channel: 1 });
  });

  it('with scale lock on the notes stay in the key', () => {
    const s = song();
    s.scaleLock = true;
    const store = createStore({ song: s });
    store.set({ keys: 'write' });                             // the keys write (UIX-042: each visit starts on Try out)
    store.set({ anchor: { row: 0, channel: 0 }, row: 7, channel: 0 });
    transposeChosen(store, 1, 'note');
    expect(store.pattern().channels['1A'][0].note).toBe(62);       // C to D
    expect(store.pattern().channels['1A'][2].note).toBe(65);       // E to F
  });

  it('notes that would leave the range stay, and the status bar says how many', () => {
    const s = song();
    s.patterns[0].channels['1A'][4] = { note: 119, sample: 0 };
    s.patterns[0].channels['1A'][5] = { note: 118, sample: 0 };
    const store = createStore({ song: s });
    store.set({ keys: 'write' });                             // the keys write (UIX-042: each visit starts on Try out)
    store.set({ anchor: { row: 0, channel: 0 }, row: 7, channel: 0 });
    const r = transposeChosen(store, 1, 'note');
    expect(r.outOfRange.length).toBe(1);
    expect(store.state.notice).toBe('1 note out of range');
    expect(store.pattern().channels['1A'][4].note).toBe(119);
    expect(store.pattern().channels['1A'][5].note).toBe(119);
    transposeChosen(store, 1, 'note');
    expect(store.state.notice).toBe(t('edit.transpose.report', { n: 2 }));
    expect(store.state.notice).toBe('2 notes out of range');
    // A move that fits clears the message.
    transposeChosen(store, -1, 'note');
    expect(store.state.notice).toBe('');
  });

  it('where nothing moved there is no undo step', () => {
    const store = createStore({ song: song() });
    store.set({ keys: 'write' });                             // the keys write (UIX-042: each visit starts on Try out)
    store.set({ row: 6 });                                      // an empty cell
    expect(transposeChosen(store, 1, 'note').moved).toBe(0);
    expect(store.canUndo()).toBe(false);
  });

  it('with edit mode off nothing moves', () => {
    const store = createStore({ song: song() });
    store.set({ editMode: false });
    expect(transposeChosen(store, 1, 'note')).toBe(null);
    expect(store.pattern().channels['1A'][0].note).toBe(60);
  });
});

describe('the history list (UIX-007)', () => {
  const edit = (store, row, label) => {
    const where = { pattern: 0, channel: 0, row };
    return store.edit(() => tracker.editCell(gridOf(store.pattern()), 0, row, { note: 60 + row, sample: 0 }), where, label);
  };

  it('lists the steps oldest first with a label and a time, the undone ones after the done', () => {
    const store = createStore({ song: song() });
    expect(store.steps()).toEqual([]);
    edit(store, 3, 'history.step.add-notes');
    edit(store, 4);
    edit(store, 5);
    let steps = store.steps();
    expect(steps.map((s) => s.label)).toEqual(['history.step.add-notes', 'history.step.cell', 'history.step.cell']);
    expect(steps.every((s) => typeof s.time === 'number' && s.time > 0)).toBe(true);
    expect(steps.map((s) => s.undone)).toEqual([false, false, false]);
    store.undo();
    steps = store.steps();
    expect(steps.map((s) => s.undone)).toEqual([false, false, true]);
  });

  it('a step with no label gets one from what it touched', () => {
    const store = createStore({ song: song() });
    store.edit((s) => { s.title = 'x'; return true; });
    store.edit((s) => { s.patterns[0].channels['1A'][6] = { note: 50, sample: 0 }; return true; }, { patterns: [0] });
    expect(store.steps().map((s) => s.label)).toEqual(['history.step.song', 'history.step.pattern']);
  });

  it('a step may carry the words that say where it was: a label with values', () => {
    const store = createStore({ song: song() });
    edit(store, 3, { id: 'history.step.add-notes', vars: { pattern: '00' } });
    edit(store, 4);
    const steps = store.steps();
    expect(steps[0].label).toBe('history.step.add-notes');
    expect(steps[0].vars).toEqual({ pattern: '00' });
    expect(steps[1].vars).toBe(undefined);
    store.undo(); store.undo();
    expect(store.steps().map((s) => s.label)).toEqual(['history.step.add-notes', 'history.step.cell']);
    expect(store.steps()[0].vars).toEqual({ pattern: '00' });
  });

  it('moving notes higher or lower names the rows it moved, or the one row', () => {
    const store = createStore({ song: song() });
    store.set({ editMode: true, row: 0, channel: 0 });
    store.set({ anchor: { row: 0, channel: 0 }, row: 5, channel: 1 });
    transposeChosen(store, 1, 'note');
    const s = store.steps()[0];
    expect(s.label).toBe('history.step.move-notes');
    expect(s.vars).toEqual({ from: '00', to: '05' });
    expect(t(s.label, s.vars)).toBe('Move notes · rows 00 to 05');
    const one = createStore({ song: song() });
    one.set({ editMode: true, row: 2, channel: 0 });
    transposeChosen(one, 1, 'note');
    expect(one.steps()[0].label).toBe('history.step.move-note');
    expect(one.steps()[0].vars).toEqual({ row: '02' });
  });

  it('goTo returns the song to just after a step, and to before them all with -1', () => {
    const store = createStore({ song: song() });
    const start = text(store);
    edit(store, 3); const one = text(store);
    edit(store, 4); const two = text(store);
    edit(store, 5);
    expect(store.goTo(1)).toBe(true);
    expect(text(store)).toBe(two);
    expect(store.history()).toEqual({ undo: 2, redo: 1 });
    expect(store.goTo(0)).toBe(true);
    expect(text(store)).toBe(one);
    expect(store.goTo(2)).toBe(true);
    expect(store.history()).toEqual({ undo: 3, redo: 0 });
    expect(store.goTo(-1)).toBe(true);
    expect(text(store)).toBe(start);
    expect(store.goTo(9)).toBe(false);
  });

  it('a new change after going back drops the later steps', () => {
    const store = createStore({ song: song() });
    edit(store, 3); edit(store, 4); edit(store, 5);
    store.goTo(0);
    edit(store, 6);
    expect(store.steps().length).toBe(2);
    expect(store.steps().some((s) => s.undone)).toBe(false);
  });

  it('clearHistory forgets the steps and keeps the song', () => {
    const store = createStore({ song: song() });
    edit(store, 3);
    const now = text(store);
    store.clearHistory();
    expect(store.steps()).toEqual([]);
    expect(store.canUndo()).toBe(false);
    expect(text(store)).toBe(now);
  });

  it('a snapshot keeps the song as it is; restoring it is one step that can be undone', () => {
    const store = createStore({ song: song() });
    // The song as an edit sees it: the versions kept inside it (UIX-034) are not part of an edit.
    const text = (st) => JSON.stringify(Object.assign({}, st.state.song, { versions: undefined }));
    edit(store, 3);
    const kept = text(store);
    expect(store.saveSnapshot('Before the chorus')).toBe(0);
    edit(store, 4); edit(store, 5);
    expect(store.snapshots().map((s) => s.name)).toEqual(['Before the chorus']);
    expect(store.restoreSnapshot(0)).toBe(true);
    expect(text(store)).toBe(kept);
    expect(store.steps().slice(-1)[0].label).toBe('history.step.snapshot');
    store.undo();
    expect(text(store)).not.toBe(kept);
    expect(store.restoreSnapshot(4)).toBe(false);
  });

  it('another song has its own snapshots: those of the song left do not follow', () => {
    const store = createStore({ song: song() });
    store.saveSnapshot('a');
    store.setSong(song());
    expect(store.snapshots()).toEqual([]);
  });

  it('versions are kept inside the song, so they are saved with it, and undo never takes one away (UIX-034)', () => {
    const store = createStore({ song: song() });
    store.saveSnapshot('A');
    edit(store, 3);
    store.saveSnapshot('B');
    expect(store.state.song.versions.map((v) => v.name)).toEqual(['A', 'B']);
    // a kept version holds the song as it was, without versions of its own
    expect(store.state.song.versions[1].song.versions).toBe(undefined);
    store.restoreSnapshot(0);
    expect(store.state.song.versions.length).toBe(2);
    store.undo();
    expect(store.state.song.versions.length).toBe(2);
    store.undo();
    expect(store.state.song.versions.length).toBe(2);
    expect(store.snapshots().length).toBe(2);
  });

  it('the song set aside and put back (Flip keeps it as Now) is one step and keeps the versions', () => {
    const store = createStore({ song: song() });
    store.saveSnapshot('A');
    edit(store, 3);
    const aside = store.copyOfSong();
    expect(aside.versions).toBe(undefined);
    store.restoreSnapshot(0);
    store.restoreCopy(aside);
    expect(JSON.stringify(Object.assign({}, store.state.song, { versions: undefined }))).toBe(JSON.stringify(Object.assign({}, aside, { versions: undefined })));
    expect(store.snapshots().length).toBe(1);
  });
});
