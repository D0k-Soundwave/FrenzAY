// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-026, ARC-001, VCH-001, EDT-006, EDT-009, EDT-023, FMT-030, FMT-035. Pro's
// edits on a labelled block, the second half's second piece (one-format.md 5.1 and
// 5.3; every-view.md 3.3): copy (the cells as stored and the labels they carry),
// paste into a labelled block (each record to its own part, or the home part of
// the channel it lands on; new record ids through core.labels.ownIds; magic paste
// keeps the notes already there), paste into a tracker block (the cells as stored,
// no labels), insert and delete a row (on one channel the records of the parts
// whose home it is; the whole row every record and the tempo cells; the chord list
// stays, it moves by whole bars only, and the status line says so), transpose and
// interpolate (loudness, and the effect column's fields). Extra columns stay
// unlabelled fixed occupants. Each edit is made on a block of parts written as
// labelled cells and the same edit on the same block of parts (core.partCells):
// the edited block's rebuilt planner input equals the parts block's and it plays
// the parts block's frames on the 128K and the Pentagon; the song check passes;
// one store step, so Undo puts the song back. Also: a tempo cell under a written
// cell keeps its speed, and a note given noise or a buzz its instrument does not
// use is written without that field (nothing is heard either way, as the parts path).
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const { App, core, C, clone, pair, pace, sameInput, samePlay, checked, texts, headId } = require('../../helpers/plan-edits-check.js');

const cellsOf = (song, ch) => core.songChips.cellsOfChannel(song.patterns[0], ch);
const ALL = (rows) => ({ rows: rows, channels: [0, 2] });
const TUNE4 = { tune: [0, 4, 8, 12].map((row, i) => ({ row, length: 4, note: 60 + 2 * i, sound: 'plain' })) };
const SONG = { tune: [{ row: 0, length: 8, note: 60, sound: 'plain' }, { row: 8, length: 6, note: 64, sound: 'plain' }], bass: [{ row: 0, length: 16, note: 36 }], drums: [{ row: 4, drum: 'snare', roll: 2 }, { row: 14, drum: 'kick', level: 3 }] };
// A tempo cell on channel A at `row`.
const tempoAt = (row, frames) => (s) => { core.positionCells(s.patterns[0])[0][row] = { effects: [{ type: 'speed', frames }] }; };
const speedOf = (cell) => (cell && cell.effects || []).filter((f) => f.type === 'speed');
// The same block edit on both songs: fp on the block of parts, fl on the labelled block.
function both(pr, fp, fl) {
  const P = clone(pr.parts);
  const L = clone(pr.labelled);
  return { P, L, rp: fp(P), rl: fl(L) };
}
// A paste on the block of parts, its part lists then in step order: the parts
// path lists a pasted thing at its part's end, a labelled block reads its
// records by step (the same things, the same frames).
function pasteParts(P, at, clip, opts) {
  const r = core.partCells.paste(P, 0, at, clip, opts);
  const parts = P.patterns[0].parts;
  Object.keys(parts).forEach((k) => { parts[k] = parts[k].map((n, i) => [n, i]).sort((a, b) => a[0].row - b[0].row || a[1] - b[1]).map((x) => x[0]); });
  return r;
}
const ids = (song) => Object.keys(song.patterns[0].labels ? song.patterns[0].labels.notes : {});

for (const m of C.MACHINES) {
  const on = ' (' + C.NAME[m] + ')';

  describe('Pro\'s edits on a labelled block: copy' + on, () => {
    it('the cells as stored and the labels they carry, each note with its part and record' + on, () => {
      const pr = pair(m, SONG);
      const L = pr.labelled;
      const sel = ALL([0, 7]);
      const before = JSON.stringify(L);
      const clip = core.planEdits.copy(L, 0, sel);
      expect(JSON.stringify(L)).toBe(before);
      expect(clip.kind).toBe('labels');
      expect(clip.from).toBe('labels');
      for (let c = 0; c <= 2; c++) expect(clip.cells[c]).toEqual(cellsOf(L, c).slice(0, 8));
      const want = {};
      Object.keys(L.patterns[0].labels.cells).forEach((k) => {
        const a = core.labels.parseKey(k);
        if (a.column === 0 && a.row <= 7) want[core.songChips.indexOfAddress(a.address) + '.' + a.row] = L.patterns[0].labels.cells[k];
      });
      expect(clip.labels.cells).toEqual(want);
      const named = {};
      Object.keys(want).forEach((k) => { named[want[k].id] = L.patterns[0].labels.notes[want[k].id]; });
      expect(clip.labels.notes).toEqual(named);
      // Every note copied names its record, of its own part.
      expect(clip.notes.length > 0).toBe(true);
      clip.notes.filter((x) => x.record).forEach((x) => expect(clip.labels.notes[x.record].part).toBe(x.part));
      expect(clip.notes.filter((x) => x.part === 'tune').map((x) => x.note.row)).toEqual([0]);
      expect(clip.notes.filter((x) => x.part === 'drums').map((x) => [x.note.row, x.note.roll])).toEqual([[4, 2]]);
    });
    it('only from a labelled block' + on, () => {
      const pr = pair(m, SONG);
      expect(() => core.planEdits.copy(clone(pr.parts), 0, ALL([0, 7]))).toThrow();
    });
  });

  describe('Pro\'s edits on a labelled block: paste' + on, () => {
    it('into a labelled block: each record to its own part, new record ids, the cells written by the plan' + on, () => {
      const pr = pair(m, SONG);
      const was = ids(pr.labelled);
      const sel = ALL([0, 5]);
      const x = both(pr,
        (P) => pasteParts(P, { channel: 0, row: 8 }, core.partCells.copy(P, 0, sel)),
        (L) => core.planEdits.paste(L, 0, { channel: 0, row: 8 }, core.planEdits.copy(L, 0, sel)));
      checked(x, pr.labelled);
      expect(x.rl.kind).toBe('labels');
      expect(x.rl.added.length > 0).toBe(true);
      x.rl.added.forEach((id) => expect(was.indexOf(id)).toBe(-1));
      // The tune note pasted at row 8 replaced the one there (a new record).
      const id8 = headId(x.L, 0, 8);
      expect(x.rl.added.indexOf(id8) >= 0).toBe(true);
      expect(x.L.patterns[0].labels.notes[id8].part).toBe('tune');
      expect(cellsOf(x.L, 0)[8].note).toBe(60);
      expect(cellsOf(x.L, 1)[12].hit).toEqual({ id: 'snare', roll: 2 });
    });
    it('the new ids are core.labels.ownIds\' (the next free in the song)' + on, () => {
      const pr = pair(m, SONG);
      const L = clone(pr.labelled);
      const clip = core.planEdits.copy(L, 0, ALL([0, 5]));
      const holder = { labels: clone(clip.labels) };
      core.labels.ownIds(clone(L), holder);
      const r = core.planEdits.paste(L, 0, { channel: 0, row: 8 }, clip);
      const fresh = Object.keys(holder.labels.notes);
      r.added.forEach((id) => expect(fresh.indexOf(id) >= 0).toBe(true));
    });
    it('from a tracker block: each note to the home part of the channel it lands on, the tempo cells too' + on, () => {
      const pr = pair(m, SONG, { blocks: 2, song: (s) => {
        s.patterns[1].parts = undefined;
        const a = core.positionCells(s.patterns[1])[0];
        a[0] = { note: 67, sample: core.instrumentIdAt(s, 0), volume: 12 };
        a[2] = { note: 'off' };
        a[1] = { effects: [{ type: 'speed', frames: 4 }] };
      } });
      const sel = { rows: [0, 3], channels: [0, 0] };
      const x = both(pr,
        (P) => core.partCells.paste(P, 0, { channel: 0, row: 10 }, core.partCells.copy(P, 1, sel)),
        (L) => core.planEdits.paste(L, 0, { channel: 0, row: 10 }, core.partCells.copy(L, 1, sel)));
      checked(x, pr.labelled);
      const id = headId(x.L, 0, 10);
      expect(x.L.patterns[0].labels.notes[id].part).toBe('tune');
      expect(core.cellInstrument(x.L, cellsOf(x.L, 0)[10])).toBe(core.instrumentIdAt(x.L, 0));
      expect(speedOf(cellsOf(x.L, 0)[11])).toEqual([{ type: 'speed', frames: 4 }]);
    });
    it('a hit pasted on a step holding another drum\'s hit: the cell holds the hit the plan plays, the parts block\'s frames' + on, () => {
      const pr = pair(m, { tune: SONG.tune, drums: [{ row: 4, drum: 'snare', roll: 2 }, { row: 12, drum: 'kick', level: 3 }] });
      const kick = core.labels.labelAt(pr.labelled.patterns[0], { address: core.songChips.addressOf(1), column: 0, row: 12 }).id;
      const sel = ALL([0, 5]);
      const x = both(pr,
        (P) => pasteParts(P, { channel: 0, row: 8 }, core.partCells.copy(P, 0, sel)),
        (L) => core.planEdits.paste(L, 0, { channel: 0, row: 8 }, core.planEdits.copy(L, 0, sel)));
      // One cell holds one hit: the block of parts keeps both, and plays the pasted one.
      expect(core.validateSong(x.L).errors).toEqual([]);
      samePlay(x.P, x.L);
      expect(cellsOf(x.L, 1)[12].hit).toEqual({ id: 'snare', roll: 2 });
      expect(x.rl.removed.indexOf(kick) >= 0).toBe(true);
    });
    it('magic paste keeps the notes already there' + on, () => {
      const pr = pair(m, SONG);
      const sel = ALL([0, 5]);
      const keep = headId(pr.labelled, 0, 8);
      const x = both(pr,
        (P) => pasteParts(P, { channel: 0, row: 8 }, core.partCells.copy(P, 0, sel), { magic: true }),
        (L) => core.planEdits.paste(L, 0, { channel: 0, row: 8 }, core.planEdits.copy(L, 0, sel), { magic: true }));
      checked(x, pr.labelled);
      expect(headId(x.L, 0, 8)).toBe(keep);
      expect(cellsOf(x.L, 0)[8].note).toBe(64);
    });
    it('into a tracker block: the cells as stored, no labels' + on, () => {
      const pr = pair(m, SONG, { blocks: 2, positions: [0, 1], song: (s) => {
        s.patterns[1].parts = undefined;
        core.positionCells(s.patterns[1])[2][0] = { note: 40, sample: core.instrumentIdAt(s, 0) };
      } });
      const L = clone(pr.labelled);
      const clip = core.planEdits.copy(L, 0, ALL([0, 15]));
      const r = core.partCells.paste(L, 1, { channel: 0, row: 0 }, clip);
      expect(r.kind).toBe('cells');
      for (let c = 0; c <= 2; c++) expect(core.songChips.cellsOfChannel(L.patterns[1], c)).toEqual(cellsOf(L, c));
      expect(L.patterns[1].labels).toBe(undefined);
      expect(core.validateSong(L).errors).toEqual([]);
    });
    it('only into a labelled block' + on, () => {
      const pr = pair(m, SONG);
      const clip = core.planEdits.copy(clone(pr.labelled), 0, ALL([0, 5]));
      expect(() => core.planEdits.paste(clone(pr.parts), 0, { channel: 0, row: 8 }, clip)).toThrow();
    });
  });

  describe('Pro\'s edits on a labelled block: insert and delete a row' + on, () => {
    it('insert on one channel: the records of the parts whose home it is move, a note across the row is one step longer' + on, () => {
      const pr = pair(m, SONG);
      const bass = headId(pr.labelled, 2, 0);
      const x = both(pr, (P) => core.partCells.insertRow(P, 0, 4, 0), (L) => core.planEdits.insertRow(L, 0, 4, 0));
      checked(x, pr.labelled);
      expect(cellsOf(x.L, 0)[9].note).toBe(64);
      expect(headId(x.L, 2, 0)).toBe(bass);
      expect(x.rl.removed).toEqual([]);
    });
    it('delete on one channel: a note starting on the row goes' + on, () => {
      const pr = pair(m, SONG);
      const second = headId(pr.labelled, 0, 8);
      const x = both(pr, (P) => core.partCells.deleteRow(P, 0, 8, 0), (L) => core.planEdits.deleteRow(L, 0, 8, 0));
      checked(x, pr.labelled);
      expect(x.rl.removed).toEqual([second]);
    });
    it('the whole row: every record and the tempo cells move' + on, () => {
      const pr = pair(m, SONG, { song: tempoAt(7, 4) });
      const x = both(pr, (P) => core.partCells.insertRow(P, 0, 2), (L) => core.planEdits.insertRow(L, 0, 2));
      checked(x, pr.labelled);
      expect(speedOf(cellsOf(x.L, 0)[8])).toEqual([{ type: 'speed', frames: 4 }]);
      expect(speedOf(cellsOf(x.L, 0)[7])).toEqual([]);
      expect(cellsOf(x.L, 0)[9].note).toBe(64);
      expect(cellsOf(x.L, 1)[5].hit).toEqual({ id: 'snare', roll: 2 });
    });
    it('the whole row deleted: a tempo cell moved under a head keeps its speed' + on, () => {
      const pr = pair(m, SONG, { song: tempoAt(9, 4) });
      const x = both(pr, (P) => core.partCells.deleteRow(P, 0, 2), (L) => core.planEdits.deleteRow(L, 0, 2));
      checked(x, pr.labelled);
      expect(cellsOf(x.L, 0)[7].note).toBe(64);
      expect(speedOf(cellsOf(x.L, 0)[8])).toEqual([{ type: 'speed', frames: 4 }]);
    });
    it('the chord list stays (it moves by whole bars only) and the status line says so' + on, () => {
      const parts = { tune: SONG.tune, chords: [{ row: 0, length: 8, note: 55 }, { row: 0, length: 8, note: 59 }, { row: 0, length: 8, note: 62 }, { row: 8, length: 8, note: 57 }, { row: 8, length: 8, note: 60 }, { row: 8, length: 8, note: 64 }] };
      const pr = pair(m, parts);
      const chordsBefore = clone(pr.labelled.patterns[0].labels.chords);
      const L = clone(pr.labelled);
      const r = core.planEdits.insertRow(L, 0, 2);
      expect(r.notice).toBe('chords-stay');
      expect(L.patterns[0].labels.chords).toEqual(chordsBefore);
      expect(cellsOf(L, 0)[9].note).toBe(64);
      expect(core.validateSong(L).errors).toEqual([]);
      // The same as the block of parts edited the same way with its chords put back.
      const P = clone(pr.parts);
      core.partCells.insertRow(P, 0, 2);
      P.patterns[0].parts.chords = clone(parts.chords);
      // A chord turned on one channel is not said by its cells yet (as part 3a's chord tests): the input is.
      sameInput(P, L);
    });
    it('only on a labelled block' + on, () => {
      const pr = pair(m, SONG);
      expect(() => core.planEdits.insertRow(clone(pr.parts), 0, 2)).toThrow();
    });
  });

  describe('Pro\'s edits on a labelled block: transpose and interpolate' + on, () => {
    it('transpose: the records\' pitches in the selection, a hit kept' + on, () => {
      const pr = pair(m, SONG);
      const sel = ALL([0, 7]);
      const x = both(pr, (P) => core.partCells.transpose(P, 0, sel, 3), (L) => core.planEdits.transpose(L, 0, sel, 3));
      checked(x, pr.labelled);
      expect(cellsOf(x.L, 0)[0].note).toBe(63);
      expect(cellsOf(x.L, 0)[8].note).toBe(64);
      expect(cellsOf(x.L, 1)[4].hit).toEqual({ id: 'snare', roll: 2 });
    });
    it('interpolate the volume: the loudness evenly from the first head to the last' + on, () => {
      const t = clone(TUNE4);
      t.tune[0].loudness = 3;
      const pr = pair(m, t);
      const sel = { rows: [0, 15], channels: [0, 0] };
      const x = both(pr, (P) => core.partCells.interpolate(P, 0, sel, 'volume'), (L) => core.planEdits.interpolate(L, 0, sel, 'volume'));
      checked(x, pr.labelled);
      expect([0, 4, 8, 12].map((row) => cellsOf(x.L, 0)[row].volume)).toEqual([3, 7, 11, 15]);
    });
    it('interpolate the effect column: the first effect\'s numbers evenly, the same kind at both ends' + on, () => {
      const t = clone(TUNE4);
      t.tune[1].portamento = { delay: 1, step: 10 };
      t.tune[3].portamento = { delay: 1, step: 40 };
      const pr = pair(m, t);
      const sel = { rows: [4, 15], channels: [0, 0] };
      const x = both(pr, (P) => core.partCells.interpolate(P, 0, sel, 'effect'), (L) => core.planEdits.interpolate(L, 0, sel, 'effect'));
      checked(x, pr.labelled);
      expect(cellsOf(x.L, 0)[8].effects).toEqual([{ type: 'portamento', delay: 1, step: 25 }]);
    });
    it('interpolate with fewer than three heads, or ends of two kinds: nothing written' + on, () => {
      const pr = pair(m, SONG);
      const L = clone(pr.labelled);
      const r = core.planEdits.interpolate(L, 0, { rows: [0, 15], channels: [0, 0] }, 'volume');
      expect(r.changed).toEqual([]);
      expect(JSON.stringify(L)).toBe(JSON.stringify(pr.labelled));
    });
  });

  describe('Pro\'s edits on a labelled block: extra columns, one store step' + on, () => {
    it('an extra column stays an unlabelled fixed occupant through paste, a row edit and transpose' + on, () => {
      // On channel B, where no planned note or drum sounds while it does: a
      // planned note an extra column cuts is not said by its cells yet (the cell
      // player gives a channel to its leftmost sounding column).
      const extra = (s) => {
        core.addColumn(s, 1);
        core.ensureColumnList(s, s.patterns[0], 1, 1)[6] = { note: 48, sample: core.instrumentIdAt(s, 0), volume: 10 };
        core.ensureColumnList(s, s.patterns[0], 1, 1)[9] = { note: 'off' };
      };
      const pr = pair(m, { tune: SONG.tune, bass: SONG.bass }, { song: extra });
      const own = clone(pr.labelled.patterns[0].extra);
      const sel = ALL([0, 5]);
      [
        [(P) => pasteParts(P, { channel: 0, row: 8 }, core.partCells.copy(P, 0, sel)), (L) => core.planEdits.paste(L, 0, { channel: 0, row: 8 }, core.planEdits.copy(L, 0, sel))],
        [(P) => core.partCells.insertRow(P, 0, 3, 2), (L) => core.planEdits.insertRow(L, 0, 3, 2)],
        [(P) => core.partCells.insertRow(P, 0, 3), (L) => core.planEdits.insertRow(L, 0, 3)],
        [(P) => core.partCells.transpose(P, 0, ALL([0, 15]), -2), (L) => core.planEdits.transpose(L, 0, ALL([0, 15]), -2)]
      ].forEach((f) => {
        const x = both(pr, f[0], f[1]);
        checked(x, pr.labelled);
        expect(x.L.patterns[0].extra).toEqual(own);
        Object.keys(x.L.patterns[0].labels.cells).forEach((k) => expect(core.labels.parseKey(k).column).toBe(0));
      });
    });
    it('each is one store step: Undo puts the song back' + on, () => {
      const pr = pair(m, SONG, { song: tempoAt(7, 4) });
      const sel = ALL([0, 7]);
      const clip = core.planEdits.copy(clone(pr.labelled), 0, sel);
      [
        (s) => core.planEdits.paste(s, 0, { channel: 0, row: 8 }, clip),
        (s) => core.planEdits.insertRow(s, 0, 2),
        (s) => core.planEdits.deleteRow(s, 0, 2, 0),
        (s) => core.planEdits.transpose(s, 0, sel, 5),
        (s) => core.planEdits.interpolate(s, 0, { rows: [0, 15], channels: [0, 2] }, 'volume')
      ].forEach((f) => {
        const store = App.ui.createStore({ song: clone(pr.labelled) });
        const before = JSON.stringify(store.state.song);
        expect(store.edit((song) => { f(song); return true; }, null)).toBe(true);
        expect(core.validateSong(store.state.song).errors).toEqual([]);
        expect(store.undo()).toBe(true);
        expect(JSON.stringify(store.state.song)).toBe(before);
      });
    });
  });

  describe('the writer: tempo cells, and fields an instrument does not use' + on, () => {
    it('a head written on a row holding a tempo cell keeps the speed, and is written again the same' + on, () => {
      const pr = pair(m, SONG, { song: tempoAt(8, 4) });
      const L = pr.labelled;
      expect(cellsOf(L, 0)[8].note).toBe(64);
      expect(speedOf(cellsOf(L, 0)[8])).toEqual([{ type: 'speed', frames: 4 }]);
      expect(core.validateSong(L).errors).toEqual([]);
      sameInput(pr.parts, L);
      samePlay(pr.parts, L);
      const again = core.planCells.writtenAt(L, 0, { pace: pace(L), before: null }, core.planCells.intent(L, 0));
      expect(JSON.stringify(again)).toBe(JSON.stringify(L.patterns[0]));
    });
    it('noise or a buzz given to a note whose instrument does not use it: the field is left off, the parts path\'s frames' + on, () => {
      const pr = pair(m, SONG);
      const inst = core.instrumentIdAt(pr.parts, 0);
      const P0 = clone(pr.parts);
      const L0 = clone(pr.labelled);
      core.partCells.edit(P0, 0, { channel: 0, row: 0 }, { kind: 'sound', sample: inst });
      core.planEdits.edit(L0, 0, { channel: 0, row: 0 }, { kind: 'sound', sample: inst });
      [{ kind: 'noise', noise: 5 }, { kind: 'envelope', envelope: { shape: 10, period: 300 } }].forEach((e) => {
        const P = clone(P0);
        const L = clone(L0);
        core.partCells.edit(P, 0, { channel: 0, row: 0 }, e);
        core.planEdits.edit(L, 0, { channel: 0, row: 0 }, e);
        expect(core.validateSong(L).errors).toEqual([]);
        expect(cellsOf(L, 0)[0][e.kind]).toBe(undefined);
        expect(texts(L)).toEqual(texts(L0));
        samePlay(P, L);
      });
    });
  });
}
