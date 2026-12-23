// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: BGN-015, BGN-021, UIX-024, VCH-010, FMT-030, NFR-011.
// The lessons' changes on labelled blocks (one-format.md 5.2): each change a
// lesson makes to its starter tune (presets/lessons.js: fill, sound, last
// note, shift, plain chords) made on the starter written as labelled cells by
// the matching action (core.planEdits.onParts with the lesson's own rule,
// ui.lessonsModel.applyChange; plain chords as the Chords stage sets a chord,
// ui.chordModel, the Fill for me notes following), and the same on the song
// of parts, on the 128K and the Pentagon.
// - Every block whose planner input rebuilds equal from its cells and labels
//   is the same after the change as the song of parts given it and written
//   from scratch, cell for cell; a song whose every block does is the same
//   frame for frame. The others are counted and named.
// - The song of parts given the change is the lesson's own song
//   (ui.lessonsModel.buildSong) where the change is made after the tune is
//   built; plain chords, which the lesson makes on the tune before it is
//   built, are counted and named where the two differ.
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const C = require('../../helpers/cell-cases.js');
const { canonInput } = require('../../helpers/plan-cells-check.js');

const App = C.app();
const core = App.core;
const ui = App.ui;
const lm = ui.lessonsModel;
const cm = ui.chordModel;
const SETS = App.presets.chordSets;
const clone = (x) => JSON.parse(JSON.stringify(x));

function labelled(P) {
  const L = clone(P);
  L.patterns.forEach((p, pi) => { if (core.blockKind(L, pi) === 'parts') core.planCells.place(L, pi); });
  return L;
}
function blockText(song, pi) {
  const p = clone(song.patterns[pi]);
  core.songChips.forEachCells(p, (list) => list.forEach((c) => { if (c && typeof c.ornament === 'number' && c.ornament) c.ornament = 'o'; }));
  return core.planCells.resultKey(p);
}
// The labelled blocks of L whose planner input rebuilds equal from their cells and labels (P: the song of parts).
function steady(P, L) {
  const out = new Set();
  L.patterns.forEach((p, pi) => {
    if (!core.planEdits.isLabelled(L, pi) || core.blockKind(P, pi) !== 'parts') return;
    const ctx = core.planCells.contextsOf(L, [pi])[0] || { pace: core.songPace(L), before: null };
    const want = JSON.stringify(canonInput(core.planCells.fromParts(P, pi, ctx.pace, null).input));
    const got = JSON.stringify(canonInput(core.planCells.input(L, pi, ctx.pace, null).input));
    if (want === got) out.add(pi);
  });
  return out;
}
const heard = (song) => C.textOf(core.sequenceSong(clone(song)).frames).join(';');
const PLAIN = { seventh: 'major', majorSeventh: 'major', minorSeventh: 'minor' };
// The matching action of a lesson's change, as decided on a song of parts (onParts' decide).
function actionOf(c) {
  if (c.change !== 'plainChords') return (s) => { lm.applyChange(s, c); return true; };
  return (s) => {
    const pi = s.patterns.findIndex((p) => p.name === c.block);
    const bars = cm.chordBars(s.patterns[pi]).filter((bar) => {
      const ch = cm.chordAt(s.patterns[pi], bar);
      return ch && PLAIN[ch.quality] ? cm.setChord(s.patterns[pi], bar, { root: ch.root, quality: PLAIN[ch.quality] }) : false;
    });
    if (!bars.length) return false;
    const found = cm.filledBars(s, pi, bars);
    if (found.length) cm.update(s, pi, found, SETS);
    return bars;
  };
}
// Each simple lesson's starter, held, every part's sound given its copy in the list first.
function starterOf(id, machine) {
  const s = ui.startModel.buildStarterTune(clone(lm.tuneOf(id)));
  const song = ui.exportModel.songFor(s, machine);
  C.held(song);
  const copies = core.withCopies(song);
  if (copies) core.setPartSounds(song, copies);
  return song;
}

describe('the lessons\' changes on labelled blocks: the same as the song of parts given the change', () => {
  it('every lesson change on the 128K and the Pentagon: blocks that rebuild equal compared, the others counted and named', () => {
    const tally = { changes: 0, compared: 0, notSteady: 0, songsSame: 0, kinds: {} };
    const named = { notSteady: new Set(), notLessonSong: new Set() };
    // The lessons' own changes, and on every lesson's starter the two kinds the data allows that no lesson makes yet
    // (presets/lessons.js: last note and shift), on its first block's Tune.
    const lessons = App.presets.lessons.simple.filter((l) => (l.changes || []).length);
    expect(lessons.length).toBeGreaterThan(0);
    App.presets.lessons.simple.forEach((l) => {
      const block = lm.tuneOf(l.id).blocks[0].name;
      lessons.push({ id: l.id, changes: [{ change: 'lastNote', part: 'tune', block, to: 'D5' }, { change: 'shift', part: 'tune', block, by: -2 }], made: true });
    });
    lessons.forEach((lesson) => {
      C.MACHINES.forEach((machine) => {
        const P = starterOf(lesson.id, machine);
        const L = labelled(P);
        const X = clone(L);
        const Q = clone(P);
        lesson.changes.forEach((c) => {
          const label = lesson.id + ' | ' + machine + ' | ' + c.change;
          const act = actionOf(c);
          const r = core.planEdits.onParts(X, act);
          expect(r.notice, label).toBe(null);
          expect(core.validateSong(X).errors, label).toEqual([]);
          expect(act(Q), label).not.toBe(false);
          tally.changes += 1;
          tally.kinds[c.change] = (tally.kinds[c.change] || 0) + 1;
        });
        const label = lesson.id + ' | ' + machine;
        // The song of parts given the changes is the lesson's own song where the lesson makes them after the build.
        if (lesson.made) { checkBlocks(); return; }
        const own = ui.exportModel.songFor(lm.buildSong(lesson.id), machine);
        C.held(own);
        const copies = core.withCopies(own);
        if (copies) core.setPartSounds(own, copies);
        if (heard(own) !== heard(Q)) {
          expect(lesson.changes.some((c) => c.change === 'plainChords'), label + ': only plain chords is made before the build').toBe(true);
          named.notLessonSong.add(lesson.id);
        }
        checkBlocks();
        function checkBlocks() {
          const W = labelled(Q);
          const ok = steady(P, L);
          let all = true;
          L.patterns.forEach((p, pi) => {
            if (!core.planEdits.isLabelled(L, pi)) return;
            if (!ok.has(pi)) { tally.notSteady += 1; named.notSteady.add(lesson.id); all = false; return; }
            tally.compared += 1;
            expect(blockText(X, pi), label + ' block ' + pi).toBe(blockText(W, pi));
          });
          if (all) {
            expect(heard(X) === heard(W), label + ' frame for frame').toBe(true);
            tally.songsSame += 1;
          }
        }
      });
    });
    console.log('  lessons: ' + JSON.stringify(tally) + '; not rebuilding equal: ' + [...named.notSteady].join(', ') +
      '; plain chords not the lesson\'s own song: ' + ([...named.notLessonSong].join(', ') || 'none'));
    expect(Object.keys(tally.kinds).sort()).toEqual(['fill', 'lastNote', 'plainChords', 'shift', 'sound']);
    // 46 changes, 6 blocks compared and equal, 58 counted (their input does not rebuild equal from the cells), no song
    // whose every block does [M: 23 December 2026]; a fall in the first two is a change or a block lost.
    expect(tally.changes >= 46 && tally.compared >= 6, JSON.stringify(tally)).toBe(true);
  });
});
