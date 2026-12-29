// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-024, VCH-010, EDT-020, EDT-021, EDT-023, EDT-028, FMT-031, FMT-033, FMT-038, FMT-039, SND-034, NFR-011.
// Song-wide edits on labelled blocks (one-format.md 5.2): one pace source, one
// runner, Tempo, Swap channels, a kit change, a sound of the one list, the
// Moves list and the ornaments at 255.
// - One pace source: core.positionPaces (the order, the loop and the speed
//   cells, no note played) gives every position the pace the sequencer starts
//   it at on the song's first play, on every guard song on the 128K and the
//   Pentagon and on songs with tempo changes, a loop end before the song's end
//   and a song that plays once; core.planCells.contextsOf and core.paceAt both
//   read it; contexts taken once for an edit still hold after a block's writing
//   makes or drops a copy.
// - The runner (core.planEdits.songJob, everyBlock): every labelled block written
//   again from its own intent, read once before the change; a block of parts or
//   of plain cells untouched; one block a step; one store step, so Undo puts the
//   song back.
// - Tempo and Swap channels: the song after the edit equals the same songs of
//   parts given the same change and written as labelled cells from scratch (the
//   ornaments compared by their steps, as their numbers differ), cell for cell
//   and frame for frame; nothing is written where nothing changes; Swap on a
//   song of labelled blocks alone (core.songKind 'cells') is the planner's
//   channel order, song wide, and on a block of plain cells that block's cells.
// - Ornaments: a rewrite reuses the song's ornaments (no two the same), an
//   ornament the song had keeps its number and stays when no cell names it any
//   more, and a chord in turn needing a 17th ornament is written as one (FMT-039).
//   At 255 a new one takes the place of the lowest-numbered ornament no cell
//   names (two chords of one writing never the same place), every named one
//   keeping its number; with every one named the writer says there is no room.
// - A kit change: every labelled block planned again, as the song of parts
//   given the kit and written from scratch; a hit keeps the drum it names, one
//   the kit lacks plays the nearest, and the first kit again gives the song back.
// - A sound of the one list (a part's sound, a palette sound): the blocks whose
//   cells name it planned again as from scratch, every other block byte for byte.
// - The Moves list: editing an entry changes no cell; the cell naming it plays it.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const B = require('../../helpers/block-fixture.js');
const { held } = require('../../helpers/song-held.js');
const C = require('../../helpers/cell-cases.js');
const { canon: canonOf } = require('../../helpers/song-canon.js');

const App = C.app();
load('src/core/state-here.js');
const core = App.core;
const clone = (x) => JSON.parse(JSON.stringify(x));

// The pace each position starts at on the song's first play, as the sequencer
// plays it (what contextsOf and core.paceAt read before: the reference).
function sequencedPaces(song) {
  const out = song.positions.map(() => null);
  core.sequenceSong(song, { watch: (kind, info) => { if (kind === 'block' && out[info.position] === null) out[info.position] = clone(core.paceOf(info.pace)); } });
  return out;
}
const paceText = (list) => JSON.stringify(list.map((p) => (p ? core.paceOf(p) : null)));

const TUNE = (n) => ({ tune: [{ row: 0, length: 8, note: 60 + n, sound: 'plain' }, { row: 8, length: 8, note: 64 + n, sound: 'plain' }] });
const FULL = { tune: [{ row: 0, length: 8, note: 72, sound: 'plain' }, { row: 8, length: 6, note: 76, sound: 'plain' }], bass: [{ row: 0, length: 16, note: 36 }], drums: [{ row: 4, drum: 'snare' }, { row: 12, drum: 'kick', level: 3 }] };
// A chord of `notes` under the Tune and the Bass: played in turn on one channel (FMT-038).
const CHORD = (notes) => ({ tune: [{ row: 0, length: 16, note: 76, sound: 'plain' }], bass: [{ row: 0, length: 16, note: 45 }], chords: notes.map((note) => ({ row: 8, length: 8, note })) });

// A song of blocks of 16 rows, block b holding blocks[b] (parts), played in `positions`.
function partsSong(machine, blocks, positions, opts) {
  const o = opts || {};
  const s = C.blank(machine, 16, o.speed || 6, blocks.length, positions);
  blocks.forEach((parts, b) => { s.patterns[b].parts = clone(parts); });
  if (o.song) o.song(s);
  return C.held(s);
}
// The same song with the blocks `which` (every block of parts by default)
// written as labelled cells, in block order, as an edit leaves them.
function labelled(P, which) {
  const L = clone(P);
  const list = which || L.patterns.map((p, i) => i).filter((i) => core.blockKind(L, i) === 'parts');
  list.forEach((pi) => { core.planCells.place(L, pi); });
  return L;
}
// The song as text, ornaments by their steps (tests/helpers/song-canon.js).
const canon = (song) => canonOf(core, song);
// The ornaments list has no two the same.
function noDuplicates(song) {
  const seen = new Set();
  song.ornaments.forEach((o, i) => {
    const k = JSON.stringify([o.loop, o.steps]);
    expect(seen.has(k), 'ornament ' + i + ' twice').toBe(false);
    seen.add(k);
  });
}
function samePlay(a, b) {
  const want = C.textOf(C.play(clone(a)));
  const got = C.textOf(C.play(clone(b)));
  expect(got.length).toBe(want.length);
  const at = want.findIndex((v, i) => v !== got[i]);
  expect(at === -1 ? null : { frame: at }).toBe(null);
}
const tempoOf = (s, bpm) => { const sp = core.tempoSpeeds(s, bpm); return { speed: sp[0], bpm }; };
const setTempo = (t) => (s) => { s.speed = t.speed; if (t.bpm === undefined) delete s.bpm; else s.bpm = t.bpm; };
const tempoCell = (pi, row, frames) => (s) => { core.positionCells(s.patterns[pi])[0][row] = { effects: [{ type: 'speed', frames }] }; };

describe('one pace source: the order, the loop and the speed cells, no note played', () => {
  it('every guard song on the 128K and the Pentagon: each position starts at the pace the sequencer starts it at', () => {
    const W = require('../../helpers/foundation-guard-wide.js');
    const A = W.app();
    let n = 0;
    B.songs().forEach(([id, song0]) => {
      B.MACHINES.forEach((machine) => {
        const song = held(A.core, A.ui.exportModel.songFor(song0, machine));
        expect(paceText(A.core.positionPaces(song)), id + ' | ' + machine).toBe(paceText(sequencedPaces(song)));
        n += 1;
      });
    });
    expect(n > 100).toBe(true);
  });
  for (const m of C.MACHINES) {
    it('tempo changes on a step, a true tempo, a loop end before the song\'s end, a song that plays once (' + C.NAME[m] + ')', () => {
      const P = partsSong(m, [TUNE(0), TUNE(2), TUNE(4)], [0, 1, 2, 1, 0], { song: (s) => { tempoCell(1, 5, 4)(s); tempoCell(2, 9, 7)(s); } });
      const L = labelled(P);
      [P, L].forEach((s) => {
        expect(paceText(core.positionPaces(s))).toBe(paceText(sequencedPaces(s)));
        const bpm = clone(s);
        setTempo(tempoOf(bpm, 131))(bpm);
        expect(core.songPace(bpm).speeds.length > 1).toBe(true);
        expect(paceText(core.positionPaces(bpm))).toBe(paceText(sequencedPaces(bpm)));
        const ends = clone(s);
        expect(core.setLoopEnd(ends, 2, 8).ok).toBe(true);
        const got = core.positionPaces(ends);
        expect(got[3]).toBe(null);
        expect(got[4]).toBe(null);
        expect(paceText(got)).toBe(paceText(sequencedPaces(ends)));
        const once = clone(s);
        core.setPlaysOnce(once, true);
        expect(paceText(core.positionPaces(once))).toBe(paceText(sequencedPaces(once)));
      });
      // core.paceAt and contextsOf read it.
      expect(paceText(L.positions.map((x, i) => core.paceAt(L, i)))).toBe(paceText(sequencedPaces(L)));
      expect(core.planCells.contextsOf(L, [1]).map((c) => c.position)).toEqual([1, 3]);
      expect(paceText(core.planCells.contextsOf(L, [1]).map((c) => c.pace))).toBe(paceText([1, 3].map((i) => sequencedPaces(L)[i])));
    });
  }
});

for (const m of C.MACHINES) {
  const on = ' (' + C.NAME[m] + ')';
  describe('song-wide edits: Tempo' + on, () => {
    it('every labelled block written again at the paces it now plays at: the same as the song of parts given the tempo and written from scratch' + on, () => {
      const P = partsSong(m, [FULL, TUNE(3), CHORD([60, 64, 67])], [0, 1, 2, 0], { song: tempoCell(1, 8, 4) });
      const L = labelled(P);
      [tempoOf(L, 150), tempoOf(L, 97), { speed: 4 }].forEach((t) => {
        const X = clone(L);
        const r = core.planEdits.tempo(X, t);
        expect(r.kind).toBe('labels');
        expect(r.changed).toBe(true);
        expect(r.blocks.map((b) => b.block)).toEqual([0, 1, 2]);
        expect(core.validateSong(X).errors).toEqual([]);
        const Q = clone(P);
        setTempo(t)(Q);
        const want = labelled(Q);
        expect(canon(X)).toBe(canon(want));
        samePlay(want, X);
        noDuplicates(X);
      });
    });
    it('a block of parts and a block of plain cells are not touched; the same tempo again writes nothing' + on, () => {
      const P = partsSong(m, [FULL, TUNE(3), TUNE(5)], [0, 1, 2]);
      const L = labelled(P, [0]);
      L.patterns[2].parts = undefined;
      delete L.patterns[2].parts;
      core.songChips.cellsOfChannel(L.patterns[2], 0)[0] = { note: 60, sample: 1, volume: 15 };
      expect(core.blockKind(L, 1)).toBe('parts');
      expect(core.blockKind(L, 2)).toBe('cells');
      const X = clone(L);
      const r = core.planEdits.tempo(X, { speed: 3 });
      expect(r.blocks.map((b) => b.block)).toEqual([0]);
      expect(JSON.stringify(X.patterns[1])).toBe(JSON.stringify(L.patterns[1]));
      expect(JSON.stringify(X.patterns[2])).toBe(JSON.stringify(L.patterns[2]));
      const again = clone(X);
      const r2 = core.planEdits.tempo(again, { speed: 3 });
      expect(r2.changed).toBe(false);
      expect(r2.blocks).toEqual([]);
      expect(JSON.stringify(again)).toBe(JSON.stringify(X));
    });
    it('a copy no position needs any more is dropped, the blocks after it renumbered, and every block still written at the paces walked once' + on, () => {
      // Block 1 sets 4 frames a step from its row 8, so block 0 plays at two paces.
      const P = partsSong(m, [FULL, TUNE(3), TUNE(5)], [0, 1, 0, 2], { speed: 6, song: tempoCell(1, 8, 4) });
      const L = labelled(P);
      expect(L.patterns.length).toBe(3);
      // A copy of block 0 (block 2) played at position 2, the block after it now block 3.
      const copy = clone(L.patterns[0]);
      core.labels.ownIds(L, copy);
      copy.labels.copyOf = 0;
      L.patterns.splice(2, 0, copy);
      L.positions = [0, 1, 2, 3];
      expect(core.validateSong(L).errors).toEqual([]);
      const X = clone(L);
      const r = core.planEdits.tempo(X, { speed: 5 });
      // The writer gives block 0 one result at both paces: the copy goes, block 3 is block 2 again.
      expect(X.patterns.length).toBe(3);
      expect(X.positions).toEqual([0, 1, 0, 2]);
      expect(r.blocks.map((b) => b.block)).toEqual([0, 1, 2]);
      const Q = clone(P);
      setTempo({ speed: 5 })(Q);
      const want = labelled(Q);
      expect(canon(X)).toBe(canon(want));
      samePlay(want, X);
      expect(paceText(core.planCells.contextsOf(X, [0]).map((c) => c.pace))).toBe(paceText([0, 2].map((i) => sequencedPaces(X)[i])));
    });
    it('one block a step, and one store step: Undo puts the song back' + on, () => {
      const P = partsSong(m, [FULL, TUNE(3), TUNE(1)], [0, 1, 2]);
      const L = labelled(P);
      const X = clone(L);
      const job = core.planEdits.songJob(X, (s) => { setTempo({ speed: 5 })(s); return true; });
      expect(job.blocks).toBe(3);
      let steps = 0;
      while (job.step()) steps += 1;
      expect(steps).toBe(2);
      expect(job.step()).toBe(false);
      expect(job.result.blocks.length).toBe(3);
      const Y = clone(L);
      core.planEdits.tempo(Y, { speed: 5 });
      expect(JSON.stringify(X)).toBe(JSON.stringify(Y));
      const store = App.ui.createStore({ song: clone(L) });
      const before = JSON.stringify(store.state.song);
      expect(store.edit((song) => { core.planEdits.tempo(song, { speed: 5 }); return true; }, null)).toBe(true);
      expect(store.undo()).toBe(true);
      expect(JSON.stringify(store.state.song)).toBe(before);
    });
  });

  describe('song-wide edits: Swap channels' + on, () => {
    it('a song of labelled blocks alone (core.songKind says cells): the planner\'s channel order, every block planned again, as the song of parts swapped and written from scratch' + on, () => {
      const P = partsSong(m, [FULL, CHORD([60, 64, 67])], [0, 1]);
      const L = labelled(P);
      expect(core.songKind(L)).toBe('cells');
      const X = clone(L);
      const r = core.planEdits.swapChannels(X, 0, 2);
      expect(r.everyBlock).toBe(true);
      expect(r.blocks.map((b) => b.block)).toEqual([0, 1]);
      const Q = clone(P);
      core.partCells.swapChannels(Q, 0, 2);
      expect(X.planner.channels).toEqual(Q.planner.channels);
      expect(X.planner.channels).not.toEqual(L.planner && L.planner.channels ? L.planner.channels : [0, 1, 2].map((c) => core.songChips.addressOf(c)));
      expect(core.validateSong(X).errors).toEqual([]);
      const want = labelled(Q);
      expect(canon(X)).toBe(canon(want));
      samePlay(want, X);
      // core.partCells.swapChannels itself takes the same branch on such a song.
      const Z = clone(L);
      const rz = core.partCells.swapChannels(Z, 0, 2);
      expect(rz.everyBlock).toBe(true);
      expect(Z.planner.channels).toEqual(Q.planner.channels);
    });
    it('on a block of plain cells: that block\'s cells, as today, and nothing else' + on, () => {
      const P = partsSong(m, [FULL, TUNE(3)], [0, 1]);
      const L = labelled(P, [0]);
      delete L.patterns[1].parts;
      core.songChips.cellsOfChannel(L.patterns[1], 0)[0] = { note: 60, sample: 1, volume: 15 };
      const X = clone(L);
      const r = core.planEdits.swapChannels(X, 0, 1, 1);
      expect(r.kind).toBe('cells');
      expect(core.songChips.cellsOfChannel(X.patterns[1], 1)[0]).toEqual({ note: 60, sample: 1, volume: 15 });
      expect(JSON.stringify(X.patterns[0])).toBe(JSON.stringify(L.patterns[0]));
      expect(JSON.stringify(X.planner)).toBe(JSON.stringify(L.planner));
    });
  });

  describe('song-wide edits: ornaments (FMT-038, FMT-039)' + on, () => {
    it('a rewrite reuses the song\'s ornaments: no two the same, each the song had keeps its number' + on, () => {
      const P = partsSong(m, [CHORD([60, 64, 67]), CHORD([60, 64, 67]), CHORD([62, 65, 69])], [0, 1, 2]);
      const L = labelled(P);
      noDuplicates(L);
      const had = clone(L.ornaments);
      expect(had.length > 2).toBe(true);
      const X = clone(L);
      core.planEdits.tempo(X, { speed: 3 });
      noDuplicates(X);
      had.forEach((o, i) => expect(X.ornaments[i]).toEqual(o));
      const Q = clone(P);
      setTempo({ speed: 3 })(Q);
      expect(canon(X)).toBe(canon(labelled(Q)));
    });
    it('an ornament no cell names any more after an edit stays in the song' + on, () => {
      const P = partsSong(m, [CHORD([60, 64, 67]), TUNE(2)], [0, 1]);
      const L = labelled(P);
      const had = clone(L.ornaments);
      const k = had.length - 1;
      expect(k > 0).toBe(true);
      // The chord taken out: no cell names its ornament.
      const X = clone(L);
      const recs = Object.keys(X.patterns[0].labels.notes).filter((id) => X.patterns[0].labels.notes[id].part === 'chords');
      expect(recs.length > 0).toBe(true);
      // The chord's head cell deleted (its record goes with it).
      const head = Object.keys(X.patterns[0].labels.cells).filter((k) => X.patterns[0].labels.cells[k].role === 'head' && recs.indexOf(X.patterns[0].labels.cells[k].id) >= 0)[0];
      const address = head.split('.')[0];
      const r = core.planEdits.edit(X, 0, { channel: core.songChips.indexOfAddress(address), row: 8 }, { kind: 'delete' });
      expect(r.removed.length > 0).toBe(true);
      expect(core.songWalk.ornamentsNamed(X)[k]).toBe(false);
      expect(X.ornaments[k]).toEqual(had[k]);
      expect(core.validateSong(X).errors).toEqual([]);
    });
    it('a chord in turn that needs a 17th ornament is written as one: a song holds up to 255 (FMT-039)' + on, () => {
      const P = partsSong(m, [CHORD([60, 64, 67])], [0]);
      for (let i = 1; i < 16; i++) P.ornaments.push({ name: 'mine ' + i, loop: 0, steps: [0, i + 20, 0, i + 40] });
      expect(P.ornaments.length).toBe(16);
      const L = labelled(P);
      expect(L.ornaments.length > 16).toBe(true);
      const used = [];
      core.songChips.forEachCells(L.patterns[0], (list) => list.forEach((c) => { if (c && c.ornament) used.push(c.ornament); }));
      expect(used.some((n) => n >= 16)).toBe(true);
      expect(core.validateSong(L).errors).toEqual([]);
      for (let i = 1; i < 16; i++) expect(L.ornaments[i]).toEqual(P.ornaments[i]);
      expect(core.SONG_LIMITS.ornaments).toBe(255);
    });
    it('at 255, a chord in turn needing a new ornament takes the place of the lowest one no cell names: every used ornament keeps its number, and the song plays as with room' + on, () => {
      // Two chords in turn in one block: the writing needs k new ornaments (k from the roomy song).
      const block = { tune: [{ row: 0, length: 16, note: 76, sound: 'plain' }], bass: [{ row: 0, length: 16, note: 45 }], chords: [60, 64, 67].map((note) => ({ row: 0, length: 8, note })).concat([62, 65, 69].map((note) => ({ row: 8, length: 8, note }))) };
      const used = 100;
      // The user's own, none starting on 0, so no chord's steps reuse one.
      const mine = (i) => ({ name: 'mine ' + i, loop: 0, steps: [(i % 40) + 1, -((i % 37) + 1), (i % 29) + 2] });
      const base = (list) => {
        // Blocks 1 to 6 are plain cells, their cells naming the ornaments `list`.
        const P = partsSong(m, [block, {}, {}, {}, {}, {}, {}], [0, 1, 2, 3, 4, 5, 6]);
        for (let i = 1; i < used + 1; i++) P.ornaments.push(mine(i));
        let at = 0;
        for (let b = 1; b <= 6; b++) {
          delete P.patterns[b].parts;
          for (let ch = 0; ch < 3; ch++) for (let row = 0; row < 16; row++) {
            const k = list[at++];
            if (k !== undefined) core.songChips.cellsOfChannel(P.patterns[b], ch)[row] = { note: 60, sample: 0, volume: 15, ornament: k };
          }
        }
        return P;
      };
      const firsts = Array.from({ length: used }, (x, i) => i + 1);
      const roomy = base(firsts);
      const R = labelled(roomy, [0]);
      const k = R.ornaments.length - (used + 1);
      expect(k >= 2).toBe(true);
      expect(core.validateSong(R).errors).toEqual([]);
      // The full song: ornaments 1 to 100 and 101 + k to 254 named by cells, k free between them.
      const later = Array.from({ length: 254 - used - k }, (x, i) => used + k + 1 + i);
      const full = base(firsts.concat(later));
      for (let i = used + 1; i < 255; i++) full.ornaments.push(mine(i));
      expect(full.ornaments.length).toBe(255);
      const F = labelled(full, [0]);
      expect(F.ornaments.length).toBe(255);
      expect(core.validateSong(F).errors).toEqual([]);
      // Every ornament a cell named before keeps its number and its steps.
      firsts.concat(later).forEach((i) => expect(F.ornaments[i]).toEqual(full.ornaments[i]));
      // The chords took the free places, as the roomy song put them at its end.
      for (let i = used + 1; i <= used + k; i++) expect(F.ornaments[i]).toEqual(R.ornaments[i]);
      expect(JSON.stringify(F.patterns[0])).toBe(JSON.stringify(R.patterns[0]));
      const named = core.songWalk.ornamentsNamed(F);
      for (let i = 1; i < 255; i++) expect(named[i], 'ornament ' + i).toBe(true);
      // Through an edit too: a tempo change on the full song writes every chord again.
      const X = clone(F);
      core.planEdits.tempo(X, { speed: 5 });
      const Y = clone(R);
      core.planEdits.tempo(Y, { speed: 5 });
      expect(core.validateSong(X).errors).toEqual([]);
      firsts.concat(later).forEach((i) => expect(X.ornaments[i]).toEqual(full.ornaments[i]));
      expect(X.patterns[0].labels.chords.length).toBe(2);
      // The chord block's cells the same as the roomy song's, each ornament by its steps
      // (the roomy song's new ones go at its end, the full song's in the free places).
      const byStep = (s) => { const p = clone(s.patterns[0]); core.songChips.forEachCells(p, (list) => list.forEach((c) => { if (c && c.ornament) c.ornament = JSON.stringify([s.ornaments[c.ornament].loop, s.ornaments[c.ornament].steps]); })); return JSON.stringify(p); };
      expect(byStep(X)).toBe(byStep(Y));
    });
    it('at 255 with every ornament named by a cell, the writer says the chord has no room; with one free, it writes it' + on, () => {
      const P = partsSong(m, [CHORD([60, 64, 67]), {}, {}, {}, {}, {}, {}], [0, 1, 2, 3, 4, 5, 6]);
      for (let i = 1; i < 255; i++) P.ornaments.push({ name: 'mine ' + i, loop: 0, steps: [(i % 40) + 1, -((i % 37) + 1), (i % 29) + 2] });
      let n = 1;
      for (let b = 1; b <= 6; b++) {
        delete P.patterns[b].parts;
        for (let ch = 0; ch < 3; ch++) for (let row = 0; row < 16; row++) if (n < 255) core.songChips.cellsOfChannel(P.patterns[b], ch)[row] = { note: 60, sample: 0, volume: 15, ornament: n++ };
      }
      // Every part's sound given its copy in the list first, as a save does (core.withCopies).
      const copies = core.withCopies(P);
      if (copies) core.setPartSounds(P, copies);
      const said = (song) => {
        const pace = core.songPace(song);
        const made = core.planCells.fromParts(song, 0, pace, null);
        made.starts = core.rowStarts(song, 0, pace);
        made.dry = true;
        return !core.planCells.write(song, 0, made).unsaid.some((u) => /no room/.test(u.why));
      };
      expect(said(P)).toBe(false);
      const one = clone(P);
      // Ornament 200's cell emptied: no cell names it.
      core.songWalk.eachCell(one, (c) => { if (c.ornament === 200) delete c.ornament; });
      expect(said(one)).toBe(true);
      const before = clone(one.ornaments);
      const L = labelled(one, [0]);
      expect(L.ornaments.length).toBe(255);
      L.ornaments.forEach((o, i) => { if (i !== 200) expect(o).toEqual(before[i]); });
      expect(L.ornaments[200]).not.toEqual(before[200]);
      expect(core.songWalk.ornamentsNamed(L)[200]).toBe(true);
    });
  });

  describe('song-wide edits: a kit change (every block)' + on, () => {
    // Synthwave has no low tom and no crash: they play the high tom and the open hat (core.resolveDrum).
    const DRUMS = { tune: [{ row: 0, length: 16, note: 72 }], bass: [{ row: 0, length: 16, note: 36 }], drums: [{ row: 0, drum: 'kick' }, { row: 4, drum: 'lowTom' }, { row: 8, drum: 'hat', level: 1 }, { row: 12, drum: 'crash', level: 3 }] };
    const hitsOf = (song, pi) => {
      const out = [];
      core.songChips.forEachCells(song.patterns[pi], (list) => list.forEach((c) => { if (c && c.hit) out.push(c.hit.id); }));
      return out.sort();
    };
    it('every labelled block planned again with the new kit, as the song of parts given the kit and written from scratch; a drum the kit lacks plays its nearest and keeps its name' + on, () => {
      const P = partsSong(m, [DRUMS, TUNE(3), FULL], [0, 1, 2, 0]);
      // Every part's sound given its copy in the list first, as a save does, so the lists' order compares.
      const copies = core.withCopies(P);
      if (copies) core.setPartSounds(P, copies);
      const L = labelled(P);
      const X = clone(L);
      const r = core.planEdits.kit(X, 'synthwaveKit');
      expect(r.kind).toBe('labels');
      expect(r.changed).toBe(true);
      expect(r.blocks.map((b) => b.block)).toEqual([0, 1, 2]);
      expect(core.validateSong(X).errors).toEqual([]);
      expect(core.kitOf(X).id).toBe('synthwaveKit');
      const Q = clone(P);
      core.setPartSound(Q, 'drums', 'synthwaveKit');
      const want = labelled(Q);
      expect(canon(X)).toBe(canon(want));
      samePlay(want, X);
      // The low tom and the crash keep their names in the cells, and play the kit's nearest.
      expect(hitsOf(X, 0)).toEqual(['crash', 'hat', 'kick', 'lowTom']);
      const kit = core.kitOf(X);
      expect(kit.drums.some((d) => d.id === 'lowTom' || d.id === 'crash')).toBe(false);
      const N = clone(P);
      N.patterns[0].parts.drums.forEach((h) => { h.drum = core.resolveDrum(kit, h.drum); });
      core.setPartSound(N, 'drums', 'synthwaveKit');
      samePlay(labelled(N), X);
      // The first kit again: the rhythm is the one written, every drum its own again.
      const Y = clone(X);
      core.planEdits.kit(Y, 'rockKit');
      const Q2 = clone(P);
      core.setPartSound(Q2, 'drums', 'rockKit');
      expect(canon(Y)).toBe(canon(labelled(Q2)));
      samePlay(L, Y);
    });
    it('the same kit again writes nothing, a block of parts is not touched, and one store step: Undo puts the song back' + on, () => {
      const P = partsSong(m, [DRUMS, FULL], [0, 1]);
      const L = labelled(P, [0]);
      const X = clone(L);
      const r = core.planEdits.kit(X, 'chipKit');
      expect(r.blocks.map((b) => b.block)).toEqual([0]);
      expect(JSON.stringify(X.patterns[1])).toBe(JSON.stringify(L.patterns[1]));
      const again = clone(X);
      const r2 = core.planEdits.kit(again, 'chipKit');
      expect(r2.changed).toBe(false);
      expect(r2.blocks).toEqual([]);
      expect(JSON.stringify(again)).toBe(JSON.stringify(X));
      const store = App.ui.createStore({ song: clone(L) });
      const before = JSON.stringify(store.state.song);
      expect(store.edit((song) => { core.planEdits.kit(song, 'chipKit'); return true; }, null)).toBe(true);
      expect(JSON.stringify(store.state.song)).toBe(JSON.stringify(X));
      expect(store.undo()).toBe(true);
      expect(JSON.stringify(store.state.song)).toBe(before);
    });
  });

  describe('song-wide edits: a sound in the one list' + on, () => {
    // Block 0: the Bass alone; 1: Tune notes in the palette sound 'plain'; 2: both and the drums; 3: the Tune in its part's sound.
    const BASS = { bass: [{ row: 0, length: 8, note: 36 }, { row: 8, length: 8, note: 43 }] };
    const OWN = { tune: [{ row: 0, length: 8, note: 67 }, { row: 8, length: 8, note: 71 }] };
    const song = () => {
      const P = partsSong(m, [BASS, TUNE(3), FULL, OWN], [0, 1, 2, 3, 2]);
      // Every part's sound given its copy in the list first, as a save does (core.withCopies).
      const copies = core.withCopies(P);
      if (copies) core.setPartSounds(P, copies);
      return P;
    };
    const other = (s, from) => ({ id: 'lib', name: 'Other', sound: core.soundForm.store(core.soundForm.settingsOf(core.listEntryOf(s, from).sound), s.target.clock) });
    const cases = [
      // A part's sound (the Sounds stage, My sounds, Copy a sound): the entry keeps its id.
      ['the Bass part\'s sound', (s) => core.partSoundEntry(s, 'bass').id, (s) => { core.setPartSound(s, 'bass', other(s, 'hissy')); }, [0, 2]],
      // A sound of the list itself (Draw a wave, the sound editor writing its lanes).
      ['the palette sound a note names', () => 'plain', (s) => { core.listEntryOf(s, 'plain').sound = clone(core.listEntryOf(s, 'hissy').sound); }, [1, 2]],
      ['the Tune part\'s sound', (s) => core.partSoundEntry(s, 'tune').id, (s) => { core.setPartSound(s, 'tune', other(s, 'oneShot')); }, [3]]
    ];
    cases.forEach(([name, idOf, change, reached]) => {
      it(name + ': the blocks whose cells name it planned again, as the song of parts given the change and written from scratch; every other block byte for byte unchanged' + on, () => {
        const P = song();
        const L = labelled(P);
        const id = idOf(L);
        const X = clone(L);
        const r = core.planEdits.sound(X, id, change);
        expect(r.kind).toBe('labels');
        expect(r.changed).toBe(true);
        expect(r.blocks.map((b) => b.block)).toEqual(reached);
        expect(core.validateSong(X).errors).toEqual([]);
        L.patterns.forEach((p, pi) => { if (reached.indexOf(pi) < 0) expect(JSON.stringify(X.patterns[pi]), 'block ' + pi).toBe(JSON.stringify(p)); });
        const Q = clone(P);
        change(Q);
        const want = labelled(Q);
        expect(canon(X)).toBe(canon(want));
        samePlay(want, X);
      });
    });
    // The job reads each block's intent at its own turn, from the list as it stood before the change.
    it('each block it reaches is written from its intent as read before the change, though the change alters what an intent reads' + on, () => {
      const L = labelled(song());
      const X = clone(L);
      const job = core.planEdits.jobs.sound(X, 'plain', (s) => { core.listEntryOf(s, 'plain').kind = 'drum'; });
      expect(job.result.changed).toBe(true);
      const rest = job.rest();
      expect(rest.map((x) => x.index)).toEqual([1, 2]);
      rest.forEach((x) => expect(JSON.stringify(x.given), 'block ' + x.index).toBe(JSON.stringify(core.planCells.intent(L, x.index))));
      expect(rest.some((x) => JSON.stringify(x.given) !== JSON.stringify(core.planCells.intent(X, x.index)))).toBe(true);
      expect(core.listEntryOf(X, 'plain').kind).toBe('drum');
      expect(JSON.stringify(X.patterns)).toBe(JSON.stringify(L.patterns));
    });
    it('a sound left as it was writes nothing; a sound no cell names reaches no block; one store step' + on, () => {
      const L = labelled(song());
      const X = clone(L);
      const r = core.planEdits.sound(X, 'plain', () => true);
      expect(r.changed).toBe(false);
      expect(r.blocks).toEqual([]);
      expect(JSON.stringify(X)).toBe(JSON.stringify(L));
      const r2 = core.planEdits.sound(X, 'layer', (s) => { core.listEntryOf(s, 'layer').sound = clone(core.listEntryOf(s, 'hissy').sound); });
      expect(r2.changed).toBe(true);
      expect(r2.blocks).toEqual([]);
      expect(JSON.stringify(X.patterns)).toBe(JSON.stringify(L.patterns));
      const store = App.ui.createStore({ song: clone(L) });
      const before = JSON.stringify(store.state.song);
      expect(store.edit((s) => { core.planEdits.sound(s, 'plain', (t) => { core.listEntryOf(t, 'plain').sound = clone(core.listEntryOf(t, 'hissy').sound); }); return true; }, null)).toBe(true);
      expect(store.undo()).toBe(true);
      expect(JSON.stringify(store.state.song)).toBe(before);
    });
  });

  describe('the Moves list (EDT-021): a cell names a move by its number, so editing an entry changes no cell' + on, () => {
    it('an entry edited: every block, labelled or not, byte for byte as it was, and the cell naming it plays the new move' + on, () => {
      const P = partsSong(m, [FULL, TUNE(2)], [0, 1]);
      const L = labelled(P, [0]);
      delete L.patterns[1].parts;
      core.songChips.cellsOfChannel(L.patterns[1], 0)[0] = { note: 60, sample: 0, volume: 15, effects: [{ type: 'move', frames: 1, move: 1 }] };
      L.moves = [{ name: '', steps: [0, 2, 4, 2, 0, -2, -4, -2], loop: 0 }];
      expect(core.validateSong(L).errors).toEqual([]);
      const X = clone(L);
      // As the Moves list's editor writes an entry (one store step on song.moves).
      X.moves[0].steps = [0, 6, 12, 6, 0, -6, -12, -6];
      expect(JSON.stringify(X.patterns)).toBe(JSON.stringify(L.patterns));
      expect(core.validateSong(X).errors).toEqual([]);
      const was = C.textOf(C.play(clone(L)));
      const now = C.textOf(C.play(clone(X)));
      expect(now.some((v, i) => v !== was[i])).toBe(true);
    });
  });
}
