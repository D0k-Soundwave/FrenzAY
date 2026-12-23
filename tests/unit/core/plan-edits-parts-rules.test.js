// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-024, UIX-029, UIX-037, VCH-010, BGN-007, EDT-021, EDT-027, EDT-028, FMT-030, FMT-033, FMT-035, NFR-011.
// Song-wide edits B, first piece (one-format.md 5.2): the Chords stage and
// Fill for me, and the drum grid, on labelled blocks. Each action is decided
// by the rules a block of parts takes today (ui.chordModel, ui.drumModel),
// called on a copy of the song in which every labelled block holds its
// intent as parts (core.planEdits.onParts); the blocks whose intent changed
// are written again through the song-wide runner (core.planEdits.songJob).
// - Each action (set, split, join, longer, shorter, remove a chord; copy, move
//   and transpose bars; a chord set; Fill for me, Keep mine and from a bar;
//   the Bass line or Chord part chosen, every block; toggle a hit, its level,
//   a roll, paste a beat, a beat of the library, move and copy hits, take
//   them out; use a kit): the song after it equals the song of parts given
//   the same action and written as labelled cells from scratch, cell for cell
//   (ornaments by their steps, record ids in their order) and frame for frame;
//   the song check passes; the blocks it does not reach stay byte for byte.
// - Fill for me's mark (a note it wrote that the user has not changed) is
//   kept in the labels (a record's fill, a chord list entry's fill), so a
//   chord changed later writes again only Fill for me's notes; the song check
//   takes the mark and refuses anything else.
// - One store step: Undo puts the song back. Nothing changed: nothing written.
//   A block of parts in the same song takes the same rules as today. An
//   action whose result the cells cannot say yet writes nothing.
// - A roll the labelled room map offers (the counts the step's frames play,
//   UIX-037) is written and played as on a block of parts.
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const C = require('../../helpers/cell-cases.js');

const App = C.app();
const core = App.core;
const cm = App.ui.chordModel;
const dm = App.ui.drumModel;
const SETS = App.presets.chordSets;
const clone = (x) => JSON.parse(JSON.stringify(x));

const chord = (bar, root, quality) => ({ bar, root, quality: quality || 'major' });
// Block 0: a Tune, two bars of chords, filled. Block 1: a Tune, chords, filled, and a Bass note of the user's own in its
// second bar. Block 2: a Tune and drums, no chords.
const TUNE = (n) => [{ row: 0, length: 12, note: 72 + n, sound: 'plain' }, { row: 16, length: 12, note: 76 + n, sound: 'plain' }];
const DRUMS = [{ row: 0, drum: 'kick' }, { row: 4, drum: 'snare' }, { row: 8, drum: 'kick', level: 3 }, { row: 12, drum: 'snare' }, { row: 20, drum: 'snare' }];
function partsSong(machine, opts) {
  const o = opts || {};
  const s = C.blank(machine, 32, o.speed || 6, 3, [0, 1, 2, 0]);
  s.patterns[0].parts = { tune: TUNE(0), drums: clone(DRUMS) };
  s.patterns[0].chords = [chord(0, 0), chord(1, 9, 'minor')];
  s.patterns[1].parts = { tune: TUNE(2), drums: clone(DRUMS) };
  s.patterns[1].chords = [chord(0, 5), chord(1, 7)];
  s.patterns[2].parts = { tune: TUNE(4), drums: clone(DRUMS) };
  C.held(s);
  cm.fill(s, 0, SETS);
  cm.fill(s, 1, SETS);
  // The user's own Bass note over a Fill for me note in block 1's second bar.
  const own = s.patterns[1].parts.bass.filter((n) => n.row >= 16)[0];
  delete own.fill;
  own.note += 2;
  C.held(s);
  // Every part's sound given its copy in the list first, as a save does.
  const copies = core.withCopies(s);
  if (copies) core.setPartSounds(s, copies);
  return s;
}
// The same song with every block of parts written as labelled cells, in block order.
function labelled(P) {
  const L = clone(P);
  L.patterns.forEach((p, pi) => { if (core.blockKind(L, pi) === 'parts') core.planCells.place(L, pi); });
  return L;
}
// The song as text: each cell's ornament by its steps, each block's record ids in their order.
function canon(song) {
  const s = clone(song);
  const blocks = s.patterns.map((p) => {
    core.songChips.forEachCells(p, (list) => list.forEach((c) => {
      if (c && typeof c.ornament === 'number') c.ornament = c.ornament ? JSON.stringify([song.ornaments[c.ornament].loop, song.ornaments[c.ornament].steps]) : 0;
    }));
    return [p.labels ? p.labels.copyOf : undefined, core.planCells.resultKey(p)];
  });
  delete s.ornaments;
  delete s.patterns;
  return JSON.stringify([s, blocks]);
}
function samePlay(a, b) {
  const want = C.textOf(C.play(clone(a)));
  const got = C.textOf(C.play(clone(b)));
  expect(got.length).toBe(want.length);
  const at = want.findIndex((v, i) => v !== got[i]);
  expect(at === -1 ? null : { frame: at }).toBe(null);
}
// The action on the labelled song (core.planEdits.onParts) and on the song of parts, then the song of parts written
// from scratch: the two the same. -> { X (the labelled song after it), r (its result) }
function sameAsParts(P, decide, opts) {
  const L = labelled(P);
  const X = clone(L);
  const r = core.planEdits.onParts(X, decide, opts);
  expect(r.kind).toBe('labels');
  expect(core.validateSong(X).errors).toEqual([]);
  const Q = clone(P);
  const answer = decide(Q);
  expect(JSON.stringify(r.decided)).toBe(JSON.stringify(answer));
  const want = labelled(Q);
  expect(canon(X)).toBe(canon(want));
  samePlay(want, X);
  // The blocks the action did not reach stay byte for byte, apart from their chord track (a block's own field,
  // compared above).
  const cells = (p) => { const x = clone(p); delete x.chords; return JSON.stringify(x); };
  L.patterns.forEach((p, pi) => {
    if (r.blocks.some((b) => b.block === pi)) return;
    expect(cells(X.patterns[pi]), 'block ' + pi + ' not reached').toBe(cells(p));
  });
  return { L, X, r };
}
// What chord-track.js does with a chord action (BGN-007): the bars it changed, and the Fill for me notes in them,
// as Fill for me wrote them, written again for the bars' new chords.
const follow = (pi, change) => (s) => {
  const list = change(s);
  if (list === false) return false;
  const found = cm.filledBars(s, pi, list);
  if (found.length) cm.update(s, pi, found, SETS);
  return list;
};
const at = (pi) => (s) => s.patterns[pi];
const partsOf = (s, pi) => s.patterns[pi].parts;

for (const m of C.MACHINES) {
  const on = ' (' + C.NAME[m] + ')';
  describe('the Chords stage on labelled blocks' + on, () => {
    const P = partsSong(m);
    const CASES = [
      ['set a chord (its Fill for me notes follow)', follow(0, (s) => (cm.setChord(at(0)(s), 1, chord(1, 2, 'minor')) ? [1] : false))],
      ['set a chord over the user\'s own Bass note (kept)', follow(1, (s) => (cm.setChord(at(1)(s), 1, chord(1, 4, 'minor')) ? [1] : false))],
      ['split a bar', (s) => cm.split(at(0)(s), 0)],
      ['split, then a chord on the second half', follow(0, (s) => { cm.split(at(0)(s), 0); return cm.setChord(at(0)(s), 0, chord(0, 7), 1) ? [0] : false; })],
      ['longer', follow(0, (s) => cm.longer(at(0)(s), 0, 0, 2))],
      ['shorter', follow(0, (s) => cm.shorter(at(0)(s), 1, 0))],
      ['remove a chord', (s) => cm.removeChord(at(0)(s), 1, 0)],
      ['copy bars', follow(1, (s) => cm.moveBars(at(1)(s), [0], 1, true, 2) || false)],
      ['move bars', follow(0, (s) => cm.moveBars(at(0)(s), [1], -1, false, 2) || false)],
      ['transpose bars', follow(0, (s) => { const c = cm.transposeBars(at(0)(s), [0, 1], 1); return c.length ? c : false; })],
      ['a chord set', follow(1, (s) => { const c = cm.useSet(s, 1, SETS.sets.filter((x) => x.id === 'sadBallad')[0]); return c.length ? c : false; })],
      ['Fill for me, Replace', (s) => cm.fill(s, 1, SETS, {})],
      ['Fill for me, Keep mine', (s) => cm.fill(s, 1, SETS, { keepMine: true })],
      ['Fill for me from bar 2', (s) => cm.fill(s, 0, SETS, { from: 1 })],
      ['a chord set on a block with no chords, then Fill for me', (s) => { cm.useSet(s, 2, SETS.sets.filter((x) => x.id === 'pop')[0]); return cm.fill(s, 2, SETS, {}); }]
    ];
    for (const [name, decide] of CASES) {
      it(name + ': the same as the song of parts given it and written from scratch; only its block reached' + on, () => {
        const { r } = sameAsParts(P, decide);
        expect(r.blocks.length <= 1).toBe(true);
      });
    }
    it('a Bass line chosen: every block Fill for me wrote is written again in it, the others byte for byte' + on, () => {
      const decide = (s) => {
        s.fill = Object.assign({}, s.fill || {}, { bass: 'walking' });
        let written = 0;
        s.patterns.forEach((p, index) => {
          const found = cm.filledBars(s, index, cm.chordBars(p));
          if (found.length) written += cm.update(s, index, found, SETS).written;
        });
        return written;
      };
      const { X, r } = sameAsParts(P, decide);
      expect(r.blocks.map((b) => b.block)).toEqual([0, 1]);
      expect(X.fill.bass).toBe('walking');
    });
    it('Fill for me\'s mark is kept in the labels: a record\'s fill, a chord list entry\'s fill; the intent gives it back' + on, () => {
      const L = labelled(P);
      const L1 = L.patterns[1].labels;
      const bass = Object.keys(L1.notes).filter((id) => L1.notes[id].part === 'bass');
      expect(bass.filter((id) => L1.notes[id].fill === true).length).toBe(bass.length - 1);
      expect(L1.chords.length > 0 && L1.chords.every((c) => c.fill === true)).toBe(true);
      const it1 = core.planCells.intent(L, 1).parts;
      const strip = (list) => list.map((n) => [n.row, n.note, n.fill === true]).sort();
      expect(strip(it1.bass)).toEqual(strip(P.patterns[1].parts.bass));
      expect(strip(it1.chords)).toEqual(strip(P.patterns[1].parts.chords));
      // One note of a chord changed by the user: the entry names the notes Fill for me wrote.
      const Q = clone(P);
      const ch = Q.patterns[0].parts.chords.filter((n) => n.row === 0).sort((a, b) => a.note - b.note);
      delete ch[1].fill;
      const LQ = labelled(Q);
      const entry = LQ.patterns[0].labels.chords.filter((c) => c.row === 0)[0];
      expect(entry.fill).toEqual([ch[0].note, ch[2].note]);
      expect(strip(core.planCells.intent(LQ, 0).parts.chords)).toEqual(strip(Q.patterns[0].parts.chords));
      // A chord changed afterwards: only Fill for me's notes are written again, as on the block of parts.
      sameAsParts(Q, follow(0, (s) => (cm.setChord(at(0)(s), 0, chord(0, 2, 'minor')) ? [0] : false)));
    });
    it('the song check takes the mark and refuses anything else' + on, () => {
      const L = labelled(P);
      expect(core.validateSong(L).errors).toEqual([]);
      const bad = (f) => { const x = clone(L); f(x.patterns[0].labels); return core.validateSong(x).errors.join('; '); };
      const anyBass = (Lb) => Lb.notes[Object.keys(Lb.notes).filter((id) => Lb.notes[id].part === 'bass')[0]];
      expect(bad((Lb) => { anyBass(Lb).fill = false; })).toMatch(/fill/);
      expect(bad((Lb) => { Lb.chords[0].fill = 'yes'; })).toMatch(/fill/);
      expect(bad((Lb) => { Lb.chords[0].fill = [1]; })).toMatch(/fill/);
      expect(bad((Lb) => { Lb.chords[0].fill = []; })).toMatch(/fill/);
    });
    it('one store step: Undo puts the song back; nothing changed writes nothing' + on, () => {
      const L = labelled(P);
      const store = App.ui.createStore({ song: clone(L) });
      const before = JSON.stringify(store.state.song);
      expect(store.edit((song) => core.planEdits.onParts(song, follow(0, (s) => (cm.setChord(at(0)(s), 1, chord(1, 2, 'minor')) ? [1] : false))).blocks.length > 0, null)).toBe(true);
      expect(JSON.stringify(store.state.song)).not.toBe(before);
      expect(store.undo()).toBe(true);
      expect(JSON.stringify(store.state.song)).toBe(before);
      const X = clone(L);
      const r = core.planEdits.onParts(X, (s) => cm.setChord(at(0)(s), 0, chord(0, 0)));
      expect(r.decided).toBe(false);
      expect(r.blocks).toEqual([]);
      expect(JSON.stringify(X)).toBe(JSON.stringify(L));
      // The chord track changed with no note to follow: the block's chords change, no cell is written again.
      const Y = clone(L);
      const r2 = core.planEdits.onParts(Y, (s) => cm.setChord(at(2)(s), 0, chord(0, 4)));
      expect(r2.blocks).toEqual([]);
      expect(Y.patterns[2].chords).toEqual([chord(0, 4)]);
      const Z = clone(Y);
      delete Z.patterns[2].chords;
      const L2 = clone(L);
      delete L2.patterns[2].chords;
      expect(JSON.stringify(Z)).toBe(JSON.stringify(L2));
    });
    it('a block of parts in the same song takes the same rules, as today' + on, () => {
      const L = labelled(P);
      // Block 1 back to a block of parts.
      L.patterns[1] = clone(P.patterns[1]);
      expect(core.blockKind(L, 1)).toBe('parts');
      const X = clone(L);
      const decide = (s) => { follow(0, (x) => (cm.setChord(at(0)(x), 1, chord(1, 2, 'minor')) ? [1] : false))(s); return follow(1, (x) => (cm.setChord(at(1)(x), 0, chord(0, 2)) ? [0] : false))(s); };
      const r = core.planEdits.onParts(X, decide);
      expect(r.blocks.map((b) => b.block)).toEqual([0]);
      const Q = clone(L);
      decide(Q);
      expect(JSON.stringify(X.patterns[1])).toBe(JSON.stringify(Q.patterns[1]));
      expect(core.validateSong(X).errors).toEqual([]);
    });
    it('an action whose result the cells cannot say yet writes nothing (needs-made-instrument)' + on, () => {
      const L = labelled(P);
      const X = clone(L);
      const r = core.planEdits.onParts(X, (s) => { partsOf(s, 0).bass[0].toneSlide = { delay: 0, step: 2 }; return true; });
      expect(r.notice).toBe('needs-made-instrument');
      expect(r.blocks).toEqual([]);
      expect(JSON.stringify(X)).toBe(JSON.stringify(L));
    });
    it('a song setting the decision changes that can change how a block plays: every labelled block written again' + on, () => {
      const L = labelled(P);
      const X = clone(L);
      const id = core.kitOf(X).id === 'synthwave' ? 'rock' : 'synthwave';
      const r = core.planEdits.onParts(X, (s) => { dm.useKit(s, id); return true; });
      expect(r.blocks.map((b) => b.block)).toEqual([0, 1, 2]);
      const Q = clone(P);
      dm.useKit(Q, id);
      expect(canon(X)).toBe(canon(labelled(Q)));
    });
  });

  describe('the drum grid on labelled blocks' + on, () => {
    const P = partsSong(m);
    const kit = (s) => core.kitOf(s);
    const beats = App.presets.beats;
    const CASES = [
      ['toggle: a hit added', (s) => dm.toggle(partsOf(s, 0), kit(s), 'hat', 2)],
      ['toggle: a hit taken away', (s) => dm.toggle(partsOf(s, 0), kit(s), 'snare', 4)],
      ['level', (s) => { dm.setLevel(partsOf(s, 2), kit(s), 'kick', 0, 3); return true; }],
      ['level on an empty box adds the hit', (s) => { dm.setLevel(partsOf(s, 2), kit(s), 'hat', 6, 1); return true; }],
      ['paste a beat', (s) => dm.pasteBeat(partsOf(s, 0), kit(s), dm.barAt(s, 0, 16), dm.barBeat(partsOf(s, 1), kit(s), dm.barAt(s, 1, 0)))],
      ['a beat of the library', (s) => { partsOf(s, 2).drums = dm.beatHits(dm.findBeat(beats, 'rock-2'), s.patterns[2].rows); return true; }],
      ['move hits', (s) => dm.moveHits(partsOf(s, 0), kit(s), [{ drum: 'snare', step: 4 }, { drum: 'kick', step: 8 }], 2, false, 32)],
      ['copy hits', (s) => dm.moveHits(partsOf(s, 0), kit(s), [{ drum: 'snare', step: 4 }], 2, true, 32)],
      ['take hits out', (s) => { dm.removeHits(partsOf(s, 1), kit(s), [{ drum: 'kick', step: 0 }, { drum: 'snare', step: 12 }]); return true; }]
    ];
    for (const [name, decide] of CASES) {
      it(name + ': the drum records and their cells written by the plan, as from scratch; only its block reached' + on, () => {
        const { r } = sameAsParts(P, decide);
        expect(r.blocks.length).toBe(1);
      });
    }
    it('a roll the room map offers (the counts the step\'s frames play, UIX-037) is written and played as on a block of parts' + on, () => {
      [6, 2].forEach((speed) => {
        const Ps = partsSong(m, { speed });
        const L = labelled(Ps);
        const offered = dm.roomMap(L, 2).rolls('snare', 4);
        // A step of two frames plays two quick hits at most.
        if (speed === 2) expect(offered.every((n) => n <= 2)).toBe(true);
        else expect(offered.length > 0).toBe(true);
        offered.forEach((n) => {
          const { X } = sameAsParts(Ps, (s) => dm.setRoll(partsOf(s, 2), kit(s), 'snare', 4, n));
          expect(core.planCells.intent(X, 2).parts.drums.filter((d) => d.row === 4)[0].roll).toBe(n);
        });
      });
    });
    it('use a kit: core.planEdits.kit with the kit drum-model gives, as the song of parts given it' + on, () => {
      const L = labelled(P);
      const X = clone(L);
      const id = kit(X).id === 'synthwave' ? 'rock' : 'synthwave';
      core.planEdits.kit(X, core.kitCopy(App.presets.kits[id], X.target.clock));
      const Q = clone(P);
      dm.useKit(Q, id);
      expect(canon(X)).toBe(canon(labelled(Q)));
      samePlay(labelled(Q), X);
    });
  });
}
