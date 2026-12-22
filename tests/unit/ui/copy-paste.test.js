// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-002. Copy, cut and paste for chosen rows of the pattern grid:
// the rules apart from the page, and the three actions through the store,
// where a cut and a paste are each one undo step.
'use strict';
const { describe, it, expect, load, gridOf } = require('../../helpers/harness.js');
const App = load('src/ui/frame.js');
load('src/ui/tracker.js');
const { named } = require('../../helpers/instrument-ids.js');
const { createStore, tracker, copyChosen, cutChosen, pasteAtCursor, t } = App.ui;
const { createSong, validateSong } = App.core;

// One pattern of 8 rows; a second instrument and one ornament besides the empty one.
function song() {
  const s = createSong({ rows: 8 });
  s.samples.push(JSON.parse(JSON.stringify(s.samples[0])));
  s.ornaments.push({ name: '', loop: 0, steps: [0, 4, 7] });
  const ch = App.core.positionCells(s.patterns[0]);
  ch[0][0] = { note: 60, sample: 0, volume: 15 };
  ch[0][1] = { note: 62, sample: 1, ornament: 1 };
  ch[0][2] = { note: 'off' };
  ch[1][0] = { note: 48, sample: 0, envelope: { shape: 8, period: 300 } };
  ch[2][7] = { note: 72, sample: 0, effects: [{ type: 'slide', delay: 1, step: -4 }] };
  expect(validateSong(s).errors).toEqual([]);
  return s;
}
const at = (row, channel) => ({ row, channel });
const cells = (s, channel) => App.core.positionCells(s.patterns[0])[channel];

describe('copyBlock', () => {
  it('takes the cells between two corners, whichever way round they are given', () => {
    const s = song();
    const block = tracker.copyBlock(gridOf(s.patterns[0]), at(2, 1), at(0, 0));
    expect(block).toEqual({
      rows: 3,
      channels: [
        [{ note: 60, sample: 0, volume: 15 }, { note: 62, sample: 1, ornament: 1 }, { note: 'off' }],
        [{ note: 48, sample: 0, envelope: { shape: 8, period: 300 } }, null, null],
      ],
    });
  });

  it('is a copy: changing it leaves the song alone, and changing the song leaves it alone', () => {
    const s = song();
    const block = tracker.copyBlock(gridOf(s.patterns[0]), at(0, 1), at(0, 1));
    block.channels[0][0].envelope.period = 1;
    expect(cells(s, 1)[0].envelope.period).toBe(300);
    cells(s, 1)[0].note = 50;
    expect(block.channels[0][0].note).toBe(48);
  });

  it('one cell is a block of one row and one channel', () => {
    expect(tracker.copyBlock(gridOf(song().patterns[0]), at(3, 2), at(3, 2))).toEqual({ rows: 1, channels: [[null]] });
  });
});

describe('clearBlock', () => {
  it('empties the cells and says how many held something', () => {
    const s = song();
    expect(tracker.clearBlock(gridOf(s.patterns[0]), at(0, 0), at(2, 1))).toBe(4);
    expect(cells(s, 0).slice(0, 3)).toEqual([null, null, null]);
    expect(cells(s, 1)[0]).toBe(null);
    expect(cells(s, 2)[7]).toEqual({ note: 72, sample: 0, effects: [{ type: 'slide', delay: 1, step: -4 }] });
    expect(tracker.clearBlock(gridOf(s.patterns[0]), at(0, 0), at(2, 1))).toBe(0);
  });
});

describe('pasteBlock', () => {
  const limits = (s) => ({ samples: s.samples.length, ornaments: s.ornaments.length });

  it('writes the block with its top left corner at the given cell, over what was there', () => {
    const s = song();
    const block = tracker.copyBlock(gridOf(s.patterns[0]), at(0, 0), at(2, 1));
    cells(s, 1)[5] = { note: 40, sample: 0 };
    const result = tracker.pasteBlock(gridOf(s.patterns[0]), block, at(4, 1), limits(s));
    expect(result).toEqual({ changed: true, rowsLeftOut: 0, channelsLeftOut: 0, dropped: 0, noInstrument: 0, noOrnament: 0 });
    expect(cells(s, 1).slice(4, 7)).toEqual([{ note: 60, sample: 0, volume: 15 }, { note: 62, sample: 1, ornament: 1 }, { note: 'off' }]);
    // An empty cell of the block empties the cell it lands on.
    expect(cells(s, 2).slice(4, 7)).toEqual([{ note: 48, sample: 0, envelope: { shape: 8, period: 300 } }, null, null]);
    expect(validateSong(s).errors).toEqual([]);
  });

  it('pastes copies, so two pastes do not share a cell', () => {
    const s = song();
    const block = tracker.copyBlock(gridOf(s.patterns[0]), at(0, 1), at(0, 1));
    tracker.pasteBlock(gridOf(s.patterns[0]), block, at(3, 1), limits(s));
    tracker.pasteBlock(gridOf(s.patterns[0]), block, at(4, 1), limits(s));
    cells(s, 1)[3].envelope.period = 9;
    expect(cells(s, 1)[4].envelope.period).toBe(300);
    expect(block.channels[0][0].envelope.period).toBe(300);
  });

  it('stops at the end of the pattern and at the last channel, and says what was left out', () => {
    const s = song();
    const block = tracker.copyBlock(gridOf(s.patterns[0]), at(0, 0), at(2, 1));
    const result = tracker.pasteBlock(gridOf(s.patterns[0]), block, at(6, 2), limits(s));
    expect(result).toEqual({ changed: true, rowsLeftOut: 1, channelsLeftOut: 1, dropped: 0, noInstrument: 0, noOrnament: 0 });
    expect(cells(s, 2).slice(6)).toEqual([{ note: 60, sample: 0, volume: 15 }, { note: 62, sample: 1, ornament: 1 }]);
    expect(App.core.positionCells(s.patterns[0]).length).toBe(3);
    expect(cells(s, 2).length).toBe(8);
  });

  it('says nothing changed when the cells already hold the same', () => {
    const s = song();
    const block = tracker.copyBlock(gridOf(s.patterns[0]), at(0, 0), at(2, 1));
    expect(tracker.pasteBlock(gridOf(s.patterns[0]), block, at(0, 0), limits(s)).changed).toBe(false);
  });

  it('leaves out an instrument or an ornament the song does not have, and counts them', () => {
    const s = song();
    const block = { rows: 2, channels: [[{ note: 60, sample: 7, ornament: 5 }, { sample: 9 }]] };
    const result = tracker.pasteBlock(gridOf(s.patterns[0]), block, at(4, 0), limits(s));
    expect(result.dropped).toBe(3);
    expect(result.noInstrument).toBe(2);
    expect(result.noOrnament).toBe(1);
    expect(cells(s, 0).slice(4, 6)).toEqual([{ note: 60 }, null]);
    expect(validateSong(s).errors).toEqual([]);
  });

  it('does not carry "where the note was before a fix moved it" to the new place', () => {
    const s = song();
    const block = { rows: 1, channels: [[{ note: 60, sample: 0, placedAt: 3 }]] };
    tracker.pasteBlock(gridOf(s.patterns[0]), block, at(6, 0), limits(s));
    expect(cells(s, 0)[6]).toEqual({ note: 60, sample: 0 });
  });
});

describe('a block as text, for the clipboard', () => {
  it('goes to text and back unchanged', () => {
    const block = tracker.copyBlock(gridOf(song().patterns[0]), at(0, 0), at(7, 2));
    const text = tracker.blockToText(block);
    expect(typeof text).toBe('string');
    expect(tracker.blockFromText(text)).toEqual(block);
  });

  it('text that is not a block gives null and never throws', () => {
    const good = tracker.blockToText({ rows: 1, channels: [[{ note: 60 }]] });
    const bad = [
      '', 'C-4', '{}', 'null', '[1,2]', '{"kind":"pattern-block"', good.replace('pattern-block', 'something-else'),
      good.replace('"rows":1', '"rows":2'),               // says two rows, holds one
      good.replace('"rows":1', '"rows":0'),
      good.replace('"note":60', '"note":500'),            // not a note
      good.replace('"note":60', '"nite":60'),             // not a field of a cell
      good.replace('[[{"note":60}]]', '[]'),
      good.replace('[[{"note":60}]]', '[[{}]]'),
      good.replace('[[{"note":60}]]', '{"0":[null]}'),
      good.replace('"version":1', '"version":2'),
    ];
    bad.forEach((text) => expect(tracker.blockFromText(text)).toBe(null));
    expect(tracker.blockFromText(undefined)).toBe(null);
    expect(tracker.blockFromText(42)).toBe(null);
  });

  it('holds no name of the app (NFR-009)', () => {
    const text = tracker.blockToText({ rows: 1, channels: [[null]] });
    expect(text.toLowerCase().includes(App.identity.name.toLowerCase())).toBe(false);
  });
});

describe('copy, cut and paste through the store', () => {
  const choose = (store, from, to) => store.set({ anchor: from, row: to.row, channel: to.channel });

  it('copy takes the chosen block and changes nothing', () => {
    const store = createStore({ song: song() });
    store.set({ keys: 'write' });                             // the keys write (UIX-042: each visit starts on Try out)
    const before = JSON.stringify(store.state.song);
    choose(store, at(0, 0), at(1, 1));
    const block = copyChosen(store);
    expect(block.rows).toBe(2);
    expect(block.channels.length).toBe(2);
    expect(JSON.stringify(store.state.song)).toBe(before);
    expect(store.canUndo()).toBe(false);
  });

  it('with no rows chosen, copy and cut take the cell under the cursor', () => {
    const store = createStore({ song: song() });
    store.set({ keys: 'write' });                             // the keys write (UIX-042: each visit starts on Try out)
    store.set({ row: 1, channel: 0 });
    expect(copyChosen(store)).toEqual({ rows: 1, channels: [[{ note: 62, sample: 1, ornament: 1 }]] });
    expect(cutChosen(store)).toEqual({ rows: 1, channels: [[{ note: 62, sample: 1, ornament: 1 }]] });
    expect(cells(store.state.song, 0)[1]).toBe(null);
  });

  it('cut empties the block as one undo step and gives back what it held', () => {
    const store = createStore({ song: song() });
    store.set({ keys: 'write' });                             // the keys write (UIX-042: each visit starts on Try out)
    const before = JSON.stringify(store.state.song);
    choose(store, at(0, 0), at(2, 1));
    const block = cutChosen(store);
    expect(block.channels[0][0]).toEqual({ note: 60, sample: 0, volume: 15 });
    expect(cells(store.state.song, 0).slice(0, 3)).toEqual([null, null, null]);
    expect(store.history().undo).toBe(1);
    store.undo();
    expect(JSON.stringify(store.state.song)).toBe(before);
    // The rows are still chosen after the undo, as they were when cut.
    expect(store.state.anchor).toEqual(at(0, 0));
  });

  it('cutting empty cells is not a step', () => {
    const store = createStore({ song: song() });
    store.set({ keys: 'write' });                             // the keys write (UIX-042: each visit starts on Try out)
    choose(store, at(4, 0), at(6, 0));
    expect(cutChosen(store).rows).toBe(3);
    expect(store.canUndo()).toBe(false);
  });

  it('paste writes the block at the cursor as one undo step', () => {
    const store = createStore({ song: song() });
    store.set({ keys: 'write' });                             // the keys write (UIX-042: each visit starts on Try out)
    choose(store, at(0, 0), at(2, 1));
    const block = copyChosen(store);
    const before = JSON.stringify(store.state.song);
    store.set({ anchor: null, row: 4, channel: 1 });
    const result = pasteAtCursor(store, block);
    expect(result.changed).toBe(true);
    expect(cells(store.state.song, 1)[4]).toEqual({ note: 60, ...named(App, store.state.song, 0), volume: 15 });
    expect(cells(store.state.song, 2)[4]).toEqual({ note: 48, ...named(App, store.state.song, 0), envelope: { shape: 8, period: 300 } });
    expect(store.history().undo).toBe(1);
    expect(validateSong(store.state.song).errors).toEqual([]);
    store.undo();
    expect(JSON.stringify(store.state.song)).toBe(before);
    store.redo();
    expect(cells(store.state.song, 1)[5]).toEqual({ note: 62, ...named(App, store.state.song, 1), ornament: 1 });
  });

  it('with rows chosen, paste lands at the top row of the chosen block in its first channel, wherever the cursor is in it', () => {
    const block = { rows: 2, channels: [[{ note: 70 }, { note: 71 }]] };
    // The block chosen is rows 3 to 5 of channels B and C. Each of its four
    // corners in turn is where the cursor is.
    const ways = [[at(3, 1), at(5, 2)], [at(5, 2), at(3, 1)], [at(3, 2), at(5, 1)], [at(5, 1), at(3, 2)]];
    for (const [anchor, cursor] of ways) {
      const store = createStore({ song: song() });
      store.set({ keys: 'write' });                             // the keys write (UIX-042: each visit starts on Try out)
      choose(store, anchor, cursor);
      pasteAtCursor(store, block);
      expect(cells(store.state.song, 1).slice(3, 6)).toEqual([{ note: 70 }, { note: 71 }, null]);
      expect(cells(store.state.song, 2).slice(3, 6)).toEqual([null, null, null]);
      expect(store.history().undo).toBe(1);
      // The rows stay chosen and the cursor stays where it was.
      expect(store.state.anchor).toEqual(anchor);
      expect({ row: store.state.row, channel: store.state.channel }).toEqual(cursor);
    }
  });

  it('with rows chosen, what does not fit is measured from the top of the chosen block', () => {
    const store = createStore({ song: song() });
    store.set({ keys: 'write' });                             // the keys write (UIX-042: each visit starts on Try out)
    const block = { rows: 3, channels: [[{ note: 70 }, { note: 71 }, { note: 72 }]] };
    choose(store, at(6, 0), at(7, 0));
    expect(pasteAtCursor(store, block).rowsLeftOut).toBe(1);
    expect(cells(store.state.song, 0).slice(6)).toEqual([{ note: 70 }, { note: 71 }]);
  });

  it('cut then paste moves the rows, and two undos bring the song back', () => {
    const store = createStore({ song: song() });
    store.set({ keys: 'write' });                             // the keys write (UIX-042: each visit starts on Try out)
    const before = JSON.stringify(store.state.song);
    choose(store, at(0, 0), at(1, 0));
    const block = cutChosen(store);
    store.set({ anchor: null, row: 5, channel: 0 });
    pasteAtCursor(store, block);
    expect(cells(store.state.song, 0)).toEqual([null, null, { note: 'off' }, null, null, { note: 60, ...named(App, store.state.song, 0), volume: 15 }, { note: 62, ...named(App, store.state.song, 1), ornament: 1 }, null]);
    store.undo();
    store.undo();
    expect(JSON.stringify(store.state.song)).toBe(before);
  });

  it('a paste that does not all fit says so in the status bar; one that fits clears the message', () => {
    const store = createStore({ song: song() });
    store.set({ keys: 'write' });                             // the keys write (UIX-042: each visit starts on Try out)
    choose(store, at(0, 0), at(2, 0));
    const block = copyChosen(store);
    store.set({ anchor: null, row: 7, channel: 0 });
    expect(pasteAtCursor(store, block).rowsLeftOut).toBe(2);
    expect(store.state.notice).toBe('Pasted 1 of 3 rows. The rest would run past the end of the pattern.');
    store.set({ row: 3 });
    pasteAtCursor(store, block);
    expect(store.state.notice).toBe('');
  });

  it('a paste that had to leave out instruments says so', () => {
    const store = createStore({ song: song() });
    store.set({ keys: 'write' });                             // the keys write (UIX-042: each visit starts on Try out)
    pasteAtCursor(store, { rows: 1, channels: [[{ note: 60, sample: 20 }]] });
    expect(cells(store.state.song, 0)[0]).toEqual(Object.assign({ note: 60 }, named(App, store.state.song, 0)));
    expect(store.state.notice).toBe('1 pasted note uses an instrument this song does not have. It is pasted without an instrument.');
    pasteAtCursor(store, { rows: 2, channels: [[{ note: 60, sample: 20 }, { note: 62, sample: 21 }]] });
    expect(store.state.notice).toBe('2 pasted notes use instruments this song does not have. They are pasted without an instrument.');
  });

  it('the paste sentences have their Simple view wording, with the same numbers', () => {
    expect(t('paste.cut-short', { n: 1, m: 3 }, 'simple')).toBe('Only part of what you copied fits here. 1 of 3 rows were pasted.');
    expect(t('paste.no-instrument', { n: 2 }, 'simple')).toBe("2 of the pasted notes use sounds this song doesn't have, so they have no sound set. Choose one for them.");
    expect(t('paste.not-rows', null, 'simple')).toBe("There's nothing copied that can be pasted here.");
    expect(t('paste.not-rows')).toBe('The clipboard does not hold rows from a pattern. Nothing was pasted.');
    expect(t('paste.cut-short.channels', { n: 1, m: 3 }, 'simple')).toBe('Only part of what you copied fits here. 1 of 3 parts were pasted.');
    expect(t('paste.no-instrument.one', null, 'simple')).toBe("1 of the pasted notes uses a sound this song doesn't have, so it has no sound set. Choose one for it.");
    expect(t('paste.no-ornament', { n: 2 }, 'simple')).toBe("2 of the pasted notes use a chord pattern this song doesn't have, so they play as plain notes.");
    expect(t('paste.no-ornament', { n: 2 })).toBe('2 pasted notes use ornaments this song does not have. They are pasted without an ornament.');
    expect(t('paste.no-ornament.one', null, 'simple')).toBe("1 of the pasted notes uses a chord pattern this song doesn't have, so it plays as a plain note.");
  });

  it('paste and merge with nothing copied in this window has its wording (help text Q.7, paste.merge-none)', () => {
    expect(t('paste.merge-none')).toBe('Nothing has been copied in this window yet. Copy or paste rows here first, then paste and merge.');
    expect(t('paste.merge-none', null, 'simple')).toBe('Copy something here first, then you can paste and merge it.');
    expect(App.ui.hasString('placeholder.paste.merge-none')).toBe(false);
    expect(require('node:fs').readFileSync('src/ui/tracker.js', 'utf8')).toContain("t('paste.merge-none'");
  });

  it('a paste cut short both ways, with instruments and ornaments missing, says the first and counts the rest', () => {
    const store = createStore({ song: song() });
    store.set({ keys: 'write' });                             // the keys write (UIX-042: each visit starts on Try out)
    store.set({ row: 7, channel: 2 });
    const cell = { note: 60, sample: 20, ornament: 9 };
    pasteAtCursor(store, { rows: 2, channels: [[cell, cell], [cell, cell]] });
    expect(store.state.notice).toBe('Pasted 1 of 2 rows. The rest would run past the end of the pattern. (+3 more)');
  });

  it('when two sentences apply, the more important is shown: channels before instruments, instruments before ornaments', () => {
    const store = createStore({ song: song() });
    store.set({ keys: 'write' });                             // the keys write (UIX-042: each visit starts on Try out)
    store.set({ row: 0, channel: 2 });
    const lost = { note: 60, sample: 20, ornament: 9 };
    pasteAtCursor(store, { rows: 1, channels: [[lost], [lost]] });
    expect(store.state.notice).toBe('Pasted 1 of 2 channels. The rest would run past the last channel. (+2 more)');
    store.set({ row: 0, channel: 0 });
    pasteAtCursor(store, { rows: 1, channels: [[lost]] });
    expect(store.state.notice).toBe('1 pasted note uses an instrument this song does not have. It is pasted without an instrument. (+1 more)');
    store.set({ view: 'simple' });
    pasteAtCursor(store, { rows: 1, channels: [[lost]] });
    expect(store.state.notice).toBe("1 of the pasted notes uses a sound this song doesn't have, so it has no sound set. Choose one for it. (+1 more)");
  });

  it('with edit mode off, copy works and cut and paste change nothing', () => {
    const store = createStore({ song: song() });
    store.set({ keys: 'write' });                             // the keys write (UIX-042: each visit starts on Try out)
    store.set({ editMode: false });
    const before = JSON.stringify(store.state.song);
    choose(store, at(0, 0), at(1, 0));
    const block = copyChosen(store);
    expect(block.rows).toBe(2);
    expect(cutChosen(store)).toBe(null);
    store.set({ anchor: null, row: 5 });
    expect(pasteAtCursor(store, block)).toBe(null);
    expect(JSON.stringify(store.state.song)).toBe(before);
    expect(store.canUndo()).toBe(false);
  });

  it('pasting nothing does nothing', () => {
    const store = createStore({ song: song() });
    store.set({ keys: 'write' });                             // the keys write (UIX-042: each visit starts on Try out)
    expect(pasteAtCursor(store, null)).toBe(null);
    expect(store.canUndo()).toBe(false);
  });
});

// Event markers belong to the whole row, not to a channel, and are copied,
// cut and pasted as the noise is (game-extras.md section 3). A block carries
// the markers of its rows when it covers channel A, the channel beside the
// row's own columns; a block with no marker on its rows carries none, and
// then leaves the markers where it lands alone.
describe('event markers in copy, cut and paste', () => {
  const marked = () => { const s = song(); s.patterns[0].events = [{ row: 1, value: 0x0a }, { row: 6, value: 2 }]; return s; };
  const limits = (s) => ({ samples: s.samples.length, ornaments: s.ornaments.length });
  const withRow4 = () => { const s = marked(); s.patterns[0].events = [{ row: 1, value: 0x0a }, { row: 4, value: 3 }, { row: 6, value: 2 }]; return s; };

  it('a block that covers channel A carries the markers of its rows, counted from its top row', () => {
    const s = marked();
    expect(tracker.copyBlock(gridOf(s.patterns[0]), at(0, 0), at(2, 1)).events).toEqual([{ row: 1, value: 0x0a }]);
    expect(tracker.copyBlock(gridOf(s.patterns[0]), at(5, 2), at(7, 0)).events).toEqual([{ row: 1, value: 2 }]);
    // Not covering channel A, or no marker on its rows: none.
    expect('events' in tracker.copyBlock(gridOf(s.patterns[0]), at(0, 1), at(7, 2))).toBe(false);
    expect('events' in tracker.copyBlock(gridOf(s.patterns[0]), at(2, 0), at(4, 2))).toBe(false);
  });

  it('clearing a block that covers channel A takes its rows\' markers off; one that does not leaves them', () => {
    const s = marked();
    tracker.clearBlock(gridOf(s.patterns[0]), at(0, 1), at(7, 2));
    expect(s.patterns[0].events).toEqual([{ row: 1, value: 0x0a }, { row: 6, value: 2 }]);
    expect(tracker.clearBlock(gridOf(s.patterns[0]), at(5, 0), at(7, 0))).toBe(1);   // the marker only: no cell held anything there
    expect(s.patterns[0].events).toEqual([{ row: 1, value: 0x0a }]);
    tracker.clearBlock(gridOf(s.patterns[0]), at(0, 0), at(1, 0));
    expect('events' in s.patterns[0]).toBe(false);
  });

  it('paste puts the block\'s markers on the rows they land on, over what was there; merge keeps what is there', () => {
    let s = marked();
    const block = tracker.copyBlock(gridOf(s.patterns[0]), at(0, 0), at(2, 0));     // a marker on its second row
    tracker.pasteBlock(gridOf(s.patterns[0]), block, at(5, 2), limits(s));
    // Rows 5 to 7: 0A lands on row 6 over its 02.
    expect(s.patterns[0].events).toEqual([{ row: 1, value: 0x0a }, { row: 6, value: 0x0a }]);
    // An empty row of the block takes the marker off the row it lands on.
    s = withRow4();
    tracker.pasteBlock(gridOf(s.patterns[0]), block, at(4, 0), limits(s));
    expect(s.patterns[0].events).toEqual([{ row: 1, value: 0x0a }, { row: 5, value: 0x0a }]);
    s = withRow4();
    tracker.pasteBlock(gridOf(s.patterns[0]), block, at(4, 0), limits(s), true);
    expect(s.patterns[0].events).toEqual([{ row: 1, value: 0x0a }, { row: 4, value: 3 }, { row: 5, value: 0x0a }, { row: 6, value: 2 }]);
    // Past the end of the pattern a marker is left out.
    s = marked();
    const result = tracker.pasteBlock(gridOf(s.patterns[0]), block, at(7, 0), limits(s));
    expect(result.rowsLeftOut).toBe(2);
    expect(s.patterns[0].events).toEqual([{ row: 1, value: 0x0a }, { row: 6, value: 2 }]);
    expect(validateSong(s).errors).toEqual([]);
  });

  it('a block with no markers leaves the markers where it lands alone; a paste of only a marker is a change', () => {
    const s = marked();
    tracker.pasteBlock(gridOf(s.patterns[0]), { rows: 2, channels: [[null, null]] }, at(5, 0), limits(s));
    expect(s.patterns[0].events).toEqual([{ row: 1, value: 0x0a }, { row: 6, value: 2 }]);
    expect(tracker.pasteBlock(gridOf(s.patterns[0]), { rows: 1, channels: [[null]], events: [{ row: 0, value: 9 }] }, at(3, 0), limits(s)).changed).toBe(true);
    expect(s.patterns[0].events[1]).toEqual({ row: 3, value: 9 });
  });

  it('the markers go to text and back; bad markers make the text not a block', () => {
    const block = tracker.copyBlock(gridOf(marked().patterns[0]), at(0, 0), at(7, 2));
    expect(block.events).toEqual([{ row: 1, value: 0x0a }, { row: 6, value: 2 }]);
    expect(tracker.blockFromText(tracker.blockToText(block))).toEqual(block);
    const good = tracker.blockToText({ rows: 2, channels: [[null, null]], events: [{ row: 1, value: 5 }] });
    expect(tracker.blockFromText(good)).toEqual({ rows: 2, channels: [[null, null]], events: [{ row: 1, value: 5 }] });
    const bad = [
      good.replace('"value":5', '"value":0'), good.replace('"value":5', '"value":256'), good.replace('"row":1', '"row":2'),
      good.replace('[{"row":1,"value":5}]', '[{"row":1,"value":5},{"row":1,"value":6}]'), good.replace('[{"row":1,"value":5}]', '{}'),
      good.replace('"value":5', '"value":5,"x":1'),
    ];
    for (const text of bad) expect(tracker.blockFromText(text), text).toBe(null);
  });

  it('through the store: a cut of channel A\'s cell takes the row\'s marker, and one undo puts both back', () => {
    const store = createStore({ song: marked() });
    store.set({ keys: 'write' });                             // the keys write (UIX-042: each visit starts on Try out)
    const before = JSON.stringify(store.state.song);
    store.set({ row: 1, channel: 0 });
    expect(cutChosen(store)).toEqual({ rows: 1, channels: [[{ note: 62, sample: 1, ornament: 1 }]], events: [{ row: 0, value: 0x0a }] });
    expect(store.state.song.patterns[0].events).toEqual([{ row: 6, value: 2 }]);
    store.undo();
    expect(JSON.stringify(store.state.song)).toBe(before);
    // Pasted at channel B the marker still goes on the row: it has no channel.
    store.set({ row: 3, channel: 1 });
    pasteAtCursor(store, { rows: 1, channels: [[null]], events: [{ row: 0, value: 4 }] });
    expect(store.state.song.patterns[0].events).toEqual([{ row: 1, value: 0x0a }, { row: 3, value: 4 }, { row: 6, value: 2 }]);
  });
});
