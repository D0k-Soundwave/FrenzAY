// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-024, VCH-010, EDT-020, EDT-023, EDT-028, FMT-030, FMT-031, FMT-033, SND-034. Song-wide edits on every
// guard song (one-format.md 5.2): each song of the block fixture
// (tests/helpers/block-fixture.js: shipped songs, starters, Start songs,
// lessons and their steps, golden and Simple songs) held on the 128K and the
// Pentagon, every block of parts written as labelled cells
// (core.planCells.place, block by block), every part's sound given its copy
// in the list first, as a save does. Then Tempo (one frame a step slower, a
// plain speed), Swap channels (the first and the third), a kit change (to
// Synthwave, whose kit lacks most drums, so the nearest plays; Rock for a
// Synthwave song) and the Tune part's sound (given the Bass part's) are each
// made on it (core.planEdits.tempo, swapChannels, kit, sound), and the same change is made on the
// song of parts and written as labelled cells from scratch. Every block whose
// planner input rebuilds equal from its cells and labels (J6a's idempotence,
// compared where the input rebuilds equal: 268 of 320 fixture blocks at J6a; the
// others counted) is the same after the edit as from scratch, cell for cell,
// its record ids in their order. A cell's ornament number is set aside: the
// rewrite may reuse another ornament already in the song that plays every
// heard frame the same (FMT-038), which the unit tests (plan-edits-song)
// hold frame for frame. The song check passes after every edit, and the
// ornaments the edit added are no two the same. The sound edit leaves every
// block whose cells do not name the sound byte for byte as it was.
'use strict';
const { describe, it, expect } = require('../helpers/harness.js');
const B = require('../helpers/block-fixture.js');
const W = require('../helpers/foundation-guard-wide.js');
const { held } = require('../helpers/song-held.js');
const { canonInput } = require('../helpers/plan-cells-check.js');

const A = W.app();
const core = A.core;
const clone = (x) => JSON.parse(JSON.stringify(x));

function labelled(P) {
  const L = clone(P);
  for (let pi = 0; pi < L.patterns.length; pi++) if (core.blockKind(L, pi) === 'parts') core.planCells.place(L, pi);
  return L;
}
// Each block as text, a cell's ornament number set aside, record ids in their order.
function blockText(song, pi) {
  const p = clone(song.patterns[pi]);
  core.songChips.forEachCells(p, (list) => list.forEach((c) => { if (c && typeof c.ornament === 'number' && c.ornament) c.ornament = 'o'; }));
  return core.planCells.resultKey(p);
}
// The blocks whose planner input rebuilds equal from their cells and labels.
function steady(P, L) {
  const out = new Set();
  L.patterns.forEach((p, pi) => {
    if (!core.planEdits.isLabelled(L, pi) || p.labels.copyOf !== undefined || core.blockKind(P, pi) !== 'parts') return;
    const ctx = core.planCells.contextsOf(L, [pi])[0] || { pace: core.songPace(L), before: null };
    const want = JSON.stringify(canonInput(core.planCells.fromParts(P, pi, ctx.pace, null).input));
    const got = JSON.stringify(canonInput(core.planCells.input(L, pi, ctx.pace, null).input));
    if (want === got) out.add(pi);
  });
  return out;
}
const kitFor = (s) => (core.kitOf(s).id === 'synthwaveKit' ? 'rockKit' : 'synthwaveKit');
const tuneId = (s) => { const e = core.partSoundEntry(s, 'tune'); return e ? e.id : null; };
const bassSound = (s) => ({ id: 'bass-as-tune', name: 'Bass as tune', sound: clone(core.partSoundEntry(s, 'bass').sound) });
const hasBoth = (s) => !!core.partSoundEntry(s, 'tune') && !!core.partSoundEntry(s, 'bass');
const EDITS = [
  ['Tempo', (s) => core.planEdits.tempo(s, { speed: s.speed + 1 }), (s) => { s.speed += 1; delete s.bpm; }],
  ['Swap channels', (s) => core.planEdits.swapChannels(s, 0, 2), (s) => { core.partCells.swapChannels(s, 0, 2); }],
  ['Kit', (s) => core.planEdits.kit(s, kitFor(s)), (s) => { core.setPartSound(s, 'drums', kitFor(s)); }],
  ['Tune sound', (s) => core.planEdits.sound(s, tuneId(s), (x) => { core.setPartSound(x, 'tune', bassSound(x)); }), (s) => { core.setPartSound(s, 'tune', bassSound(s)); }, hasBoth]
];

describe('song-wide edits on every guard song: the same as the song of parts given the change and written from scratch', () => {
  it('Tempo and Swap channels, every block that rebuilds equal compared, on the 128K and the Pentagon', () => {
    const tally = { songs: 0, compared: 0, notSteady: 0 };
    B.songs().forEach(([id, song0]) => {
      B.MACHINES.forEach((machine) => {
        const P = held(core, A.ui.exportModel.songFor(song0, machine));
        const copies = core.withCopies(P);
        if (copies) core.setPartSounds(P, copies);
        if (!P.patterns.some((p, pi) => core.blockKind(P, pi) === 'parts')) return;
        const L = labelled(P);
        if (!L.patterns.some((p, pi) => core.planEdits.isLabelled(L, pi))) return;
        tally.songs += 1;
        const ok = steady(P, L);
        EDITS.forEach(([name, edit, change, when]) => {
          if (when && !when(L)) return;
          const label = id + ' | ' + machine + ' | ' + name;
          const X = clone(L);
          const listBefore = X.ornaments.length;
          const r = edit(X);
          tally[name] = (tally[name] || 0) + 1;
          // Blocks a sound edit does not reach stay byte for byte (one-format.md 5.2).
          if (name === 'Tune sound') L.patterns.forEach((p, pi) => {
            if (r.blocks.some((b) => b.block === pi) || X.patterns[pi] === undefined) return;
            if (core.planEdits.isLabelled(L, pi) && !core.planEdits.namesSound(L, pi, tuneId(L))) { tally.untouched = (tally.untouched || 0) + 1; expect(JSON.stringify(X.patterns[pi]), label + ' block ' + pi + ' not reached').toBe(JSON.stringify(p)); }
          });
          expect(core.validateSong(X).errors, label).toEqual([]);
          const seen = new Set();
          X.ornaments.forEach((o, i) => {
            const k = JSON.stringify([o.loop, o.steps]);
            if (i >= listBefore) expect(seen.has(k), label + ': ornament ' + i + ' twice').toBe(false);
            seen.add(k);
          });
          const Q = clone(P);
          change(Q);
          const Wn = labelled(Q);
          expect(X.positions.length, label).toBe(Wn.positions.length);
          L.patterns.forEach((p, pi) => {
            if (!core.planEdits.isLabelled(L, pi) || p.labels.copyOf !== undefined) return;
            if (!ok.has(pi)) { tally.notSteady += 1; return; }
            tally.compared += 1;
            expect(blockText(X, pi), label + ' block ' + pi).toBe(blockText(Wn, pi));
          });
        });
      });
    });
    console.log('  song-wide edits: ' + JSON.stringify(tally));
    // 128 compared (32 for each edit), 1,152 counted, 60 blocks the sound edit does not reach [M: 22 December 2026;
    // before the kit and sound edits: 64 and 576, Tempo and Swap alone]: the input compared strictly, with no allowance for
    // pieces not heard anywhere (J6a's 268 of 320 leaves them out first); a fall is a block lost.
    expect(tally.compared >= 128, JSON.stringify(tally)).toBe(true);
    expect(tally.untouched >= 60, JSON.stringify(tally)).toBe(true);
  });
});

// The Chords stage, Fill for me and the drum grid (core.planEdits.onParts, J6c part 2a): on the first labelled block
// holding chords (and the first labelled block, for the hit), the chord of bar 1 moved up a tone with Fill for me's
// notes following it, Fill for me on the block, a Bass line chosen for every block, and a closed hi-hat toggled on step
// 1, each decided by ui.chordModel or ui.drumModel on the copy and on the song of parts, then compared as above.
describe('the Chords stage, Fill for me and the drum grid on every guard song: the same as the song of parts given the action and written from scratch', () => {
  it('a chord, Fill for me, a Bass line and a hit, every block that rebuilds equal compared, on the 128K and the Pentagon', () => {
    const cm = A.ui.chordModel;
    const dm = A.ui.drumModel;
    const SETS = A.presets.chordSets;
    const tally = { songs: 0, compared: 0, notSteady: 0, untouched: 0 };
    const cellsText = (p) => { const x = clone(p); delete x.chords; return JSON.stringify(x); };
    B.songs().forEach(([id, song0]) => {
      B.MACHINES.forEach((machine) => {
        const P = held(core, A.ui.exportModel.songFor(song0, machine));
        const copies = core.withCopies(P);
        if (copies) core.setPartSounds(P, copies);
        if (!P.patterns.some((p, pi) => core.blockKind(P, pi) === 'parts')) return;
        const L = labelled(P);
        const blocks = L.patterns.map((p, pi) => pi).filter((pi) => core.planEdits.isLabelled(L, pi) && L.patterns[pi].labels.copyOf === undefined && core.blockKind(P, pi) === 'parts');
        if (!blocks.length) return;
        tally.songs += 1;
        const ok = steady(P, L);
        const withChords = blocks.filter((pi) => (L.patterns[pi].chords || []).length)[0];
        const bassNow = (P.fill && P.fill.bass) || SETS.bass[0].id;
        const ACTIONS = [
          ['Hit', (s) => dm.toggle(s.patterns[blocks[0]].parts, core.kitOf(s), 'hat', 1)]
        ];
        if (withChords !== undefined) {
          const pi = withChords;
          ACTIONS.push(['Chord', (s) => {
            const c = cm.chordAt(s.patterns[pi], cm.chordBars(s.patterns[pi])[0]);
            const bar = cm.chordBars(s.patterns[pi])[0];
            if (!cm.setChord(s.patterns[pi], bar, { root: (c.root + 2) % 12, quality: c.quality })) return false;
            const found = cm.filledBars(s, pi, [bar]);
            if (found.length) cm.update(s, pi, found, SETS);
            return [bar];
          }]);
          ACTIONS.push(['Fill for me', (s) => cm.fill(s, pi, SETS, {})]);
          ACTIONS.push(['Bass line', (s) => {
            s.fill = Object.assign({}, s.fill || {}, { bass: SETS.bass.filter((b) => b.id !== bassNow)[0].id });
            s.patterns.forEach((p, index) => { const found = cm.filledBars(s, index, cm.chordBars(p)); if (found.length) cm.update(s, index, found, SETS); });
            return true;
          }]);
        }
        ACTIONS.forEach(([name, decide]) => {
          const label = id + ' | ' + machine + ' | ' + name;
          const X = clone(L);
          const listBefore = X.ornaments.length;
          const r = core.planEdits.onParts(X, decide);
          tally[name] = (tally[name] || 0) + 1;
          expect(r.notice, label).toBe(null);
          expect(core.validateSong(X).errors, label).toEqual([]);
          const seen = new Set();
          X.ornaments.forEach((o, i) => {
            const k = JSON.stringify([o.loop, o.steps]);
            if (i >= listBefore) expect(seen.has(k), label + ': ornament ' + i + ' twice').toBe(false);
            seen.add(k);
          });
          const Q = clone(P);
          decide(Q);
          // The labelled blocks the action does not reach stay byte for byte, their chord track aside; a block of
          // parts (one no position plays stays one) takes the same rules as on the song of parts.
          L.patterns.forEach((p, pi) => {
            if (r.blocks.some((b) => b.block === pi) || X.patterns[pi] === undefined) return;
            if (core.blockKind(L, pi) === 'parts') { expect(JSON.stringify(X.patterns[pi]), label + ' block of parts ' + pi).toBe(JSON.stringify(Q.patterns[pi])); return; }
            tally.untouched += 1;
            expect(cellsText(X.patterns[pi]), label + ' block ' + pi + ' not reached').toBe(cellsText(p));
          });
          const Wn = labelled(Q);
          expect(X.positions.length, label).toBe(Wn.positions.length);
          blocks.forEach((pi) => {
            if (!ok.has(pi)) { tally.notSteady += 1; return; }
            tally.compared += 1;
            expect(blockText(X, pi), label + ' block ' + pi).toBe(blockText(Wn, pi));
          });
        });
      });
    });
    console.log('  chords, fill and drums: ' + JSON.stringify(tally));
    // 116 compared, 1,110 counted, 608 labelled blocks not reached [M: 23 December 2026]: the same strict comparison as
    // above; a fall is a block lost.
    expect(tally.compared >= 116, JSON.stringify(tally)).toBe(true);
    expect(tally.untouched >= 608, JSON.stringify(tally)).toBe(true);
    expect(tally.Chord > 0 && tally['Fill for me'] > 0, JSON.stringify(tally)).toBe(true);
  });
});

// The Song stage (core.planEdits.songStage): the last block moved to the front, the first block played
// once more, the first block copied (the user's copy, ids of its own) and the second block taken out, each by
// ui.songModel's own rule on the labelled song and on the song of parts, then compared as above. The copy rule runs
// again: the blocks that now start at a pace their cells were not written for are planned again (compared where they
// rebuild equal), every other labelled block byte for byte as it was.
describe('the Song stage on every guard song: the same as the song of parts given the action and written from scratch', () => {
  it('move, play again, copy and take out a block, every block that rebuilds equal compared, on the 128K and the Pentagon', () => {
    const { load } = require('../helpers/harness.js');
    load('src/ui/song-model.js');
    const sm = A.ui.songModel;
    const tally = { songs: 0, compared: 0, notSteady: 0, untouched: 0, reached: 0 };
    B.songs().forEach(([id, song0]) => {
      B.MACHINES.forEach((machine) => {
        const P = held(core, A.ui.exportModel.songFor(song0, machine));
        const copies = core.withCopies(P);
        if (copies) core.setPartSounds(P, copies);
        if (!P.patterns.some((p, pi) => core.blockKind(P, pi) === 'parts')) return;
        const L = labelled(P);
        if (!L.patterns.some((p, pi) => core.planEdits.isLabelled(L, pi))) return;
        tally.songs += 1;
        const ok = steady(P, L);
        const n = sm.blocks(L).length;
        // Each action with the block index (after it) of each block before it, or -1 where it went.
        const keep = (pi) => pi;
        const ACTIONS = [
          ['Move', (s) => sm.move(s, n - 1, 0), keep],
          ['Play again', (s) => sm.setPlays(s, 0, sm.blocks(s)[0].count + 1), keep],
          ['Copy', (s) => sm.copy(s, 0, null) >= 0, keep]
        ];
        if (n > 1) {
          const gone = sm.blocks(L)[1].pattern;
          const goes = L.positions.filter((x) => x === gone).length === sm.blocks(L)[1].count;
          ACTIONS.push(['Take out', (s) => sm.remove(s, 1), (pi) => (!goes ? pi : pi === gone ? -1 : pi > gone ? pi - 1 : pi)]);
        }
        ACTIONS.forEach(([name, action, after]) => {
          const label = id + ' | ' + machine + ' | ' + name;
          const X = clone(L);
          const r = core.planEdits.songStage(X, action);
          if (r.changed === false) return;
          tally[name] = (tally[name] || 0) + 1;
          expect(core.validateSong(X).errors, label).toEqual([]);
          const Q = clone(P);
          expect(action(Q), label).not.toBe(false);
          const Wn = labelled(Q);
          expect(X.positions, label).toEqual(Wn.positions);
          L.patterns.forEach((p, pi) => {
            const at = after(pi);
            if (at < 0 || !core.planEdits.isLabelled(L, pi) || p.labels.copyOf !== undefined) return;
            if (!r.blocks.some((b) => b.block === at)) {
              tally.untouched += 1;
              expect(JSON.stringify(X.patterns[at]), label + ' block ' + pi + ' not reached').toBe(JSON.stringify(p));
              return;
            }
            tally.reached += 1;
            if (!ok.has(pi)) { tally.notSteady += 1; return; }
            tally.compared += 1;
            expect(blockText(X, at), label + ' block ' + pi).toBe(blockText(Wn, at));
          });
        });
      });
    });
    console.log('  the Song stage: ' + JSON.stringify(tally));
    // 1,168 labelled blocks not reached and byte for byte, 4 reached (none of them rebuilding equal, so counted)
    // [M: 23 December 2026]: almost no guard song changes its pace inside a block, so an order change reaches almost no
    // block; a fall in the first is a block written that the action did not reach.
    expect(tally.untouched >= 1168, JSON.stringify(tally)).toBe(true);
    expect(tally.songs > 0 && tally.Move > 0 && tally.Copy > 0 && tally['Take out'] > 0, JSON.stringify(tally)).toBe(true);
  });
});
