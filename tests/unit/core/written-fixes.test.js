// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: BGN-011, SND-008, SND-015, VCH-010, UIX-029. Clash fixes written with
// the edit (docs/design/foundation.md 1.4; one-format.md 4.1;
// docs/design/clash-fixes.md 1, 2 and 6 aimed at written fixes; Simple's
// way, answers.md Q2): a labelled block written again by an edit has the
// gentlest fix that works written into its cells in the same writing, and
// the record of the thing fixed (a chord: its chord list entry) keeps it as
// written with the fix's mark. The list is read from the marks
// (App.allocator.writtenFixes), not worked out at play time.
// - For each kind a song that causes it: the gentlest step is the one the
//   play-time pass takes, one row in the list, the cells play what Simple's
//   play-time fixes play, frame for frame, on the 128K and the Pentagon.
// - No Tune or Bass note is left out; nothing outside clash-fixes.md 1's
//   table is listed; a song with no clash has no mark.
// - Each fix rule broken on purpose is caught (a mark naming no fix, a hit
//   shortened, a chord moved).
// - Lighter-version rows have no Undo; every other row but a choice has.
// - Writing again from the cells (another edit of the block) gives the same
//   cells and the same marks: the fixes are worked out again from what was
//   written.
// - A suggestion of Needs your choice is a new edit of the labelled block.
// - The shipped songs and starters have 0 fixes and 0 choices.
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const C = require('../../helpers/cell-cases.js');
const { loadApp } = require('../../../scripts/app-loader.js');

C.app();
const App = loadApp(['fixes']);
const core = App.core;
const allocator = App.allocator;
const clone = (x) => JSON.parse(JSON.stringify(x));

const BUZZ_TUNE = { volume: 'F', buzz: { shape: 8 }, lite: { volume: 'CCCC|C', fade: 2 } };
const BUZZ_BASS = { volume: 'F', buzz: { shape: 8 }, lite: { volume: 'FEDDCC|C', fade: 2 } };
const BUZZ_CHORDS = { volume: 'F', buzz: { shape: 8 }, lite: { volume: 'DDDD|D', fade: 2 } };

// A song of parts on `machine` (one block of 16 steps at speed 6 unless
// said), held as the app holds it, the earlier part defaults and Rock kit
// for a part given no sound (as allocator/fixes.test.js's cases).
function partsSong(machine, parts, o) {
  const opts = o || {};
  const s = C.blank(machine, opts.rows || 16, 6, 1, [0]);
  s.patterns[0].parts = clone(parts);
  s.partSounds = {};
  Object.keys(opts.sounds || {}).forEach((p) => { s.partSounds[p] = { id: 'test-' + p, name: 'Test ' + p, sound: clone(opts.sounds[p]) }; });
  const was = App.presets.earlierPartSounds;
  ['tune', 'chords', 'bass'].forEach((p) => { if (!s.partSounds[p]) s.partSounds[p] = { id: was[p].id, name: was[p].name, sound: clone(was[p].sound) }; });
  s.partSounds.drums = was.drums.kit;
  if (opts.ways) s.planner = { ways: opts.ways };
  C.held(s);
  const copies = core.withCopies(s);
  if (copies) core.setPartSounds(s, copies);
  return s;
}
// The song written as labelled blocks (the converter's writing, through the
// writer an edit uses); undone (optional) the fixes refused, as
// allocator.clashFixes takes them, to reach the later steps of the ladder.
function labelled(P, undone) {
  const L = clone(P);
  const write = undone ? (s, at, ctx) => core.planCells.writtenAt(s, at, Object.assign({ undone }, ctx)) : undefined;
  L.patterns.forEach((p, pi) => { if (core.blockKind(L, pi) === 'parts') core.planCells.place(L, pi, write ? { write } : undefined); });
  return L;
}
// The song written as labelled blocks with no fix worked out (the fixes not loaded): the notes as written.
function labelledPlain(P) {
  const keep = allocator.blockFixes;
  allocator.blockFixes = undefined;
  try { return labelled(P); } finally { allocator.blockFixes = keep; }
}
// The block written again from its own cells and labels, as an edit leaves it (no change).
function writtenAgain(L) {
  const x = clone(L);
  core.planCells.place(x, 0);
  return x;
}
// Simple's play-time pass on the song of parts (the path live songs keep).
function playTime(P) {
  return allocator.clashFixes(P);
}
const cellFrames = (L) => C.textOf(core.sequenceSong(clone(L)).frames);
function sameFrames(want, got, label) {
  expect(got.length, label).toBe(want.length);
  const at = want.findIndex((v, i) => v !== got[i]);
  expect(at === -1 ? null : { frame: at, want: want[at], got: got[at] }, label).toBe(null);
}
const rows = (r) => r.fixes.map((f) => [f.part, f.kind, f.row]);
const marks = (L) => {
  const lab = L.patterns[0].labels || { notes: {} };
  const out = [];
  Object.keys(lab.notes).forEach((id) => { if (lab.notes[id].fix !== undefined) out.push([lab.notes[id].part, lab.notes[id].fix]); });
  (lab.chords || []).forEach((c) => { if (c.fix !== undefined) out.push(['chords', c.fix]); });
  return out.sort();
};

// The cases: a song of parts that causes each kind of fix, the kinds the
// play-time pass lists for it (clash-fixes.md 2's gentlest step), and the marks.
const CASES = [
  {
    name: 'a sound played as its Lite version for more than one step (step 1)',
    parts: { tune: [{ row: 0, length: 8, note: 69 }], bass: [{ row: 4, length: 4, note: 33 }] },
    o: { sounds: { tune: BUZZ_TUNE, bass: BUZZ_BASS } },
    kinds: [['tune', 'lite', 0]], marks: [['tune', 'lite']],
    // The Lite version is the planner's own way of playing it: nothing else changes.
    asEdit: (p) => p
  },
  {
    name: 'a drum that loses the hiss to a hit on the step before is moved one step later (step 2)',
    parts: { bass: [{ row: 0, length: 16, note: 33 }], drums: [{ row: 4, drum: 'snare' }, { row: 5, drum: 'hat' }] },
    o: { ways: { hissOnBass: true } },
    kinds: [['drums', 'moved', 5]], marks: [['drums', 'moved:later']],
    asEdit: (p) => { p.drums[1].row = 6; return p; }
  },
  {
    name: 'a chord the drums leave no room for is left out (the planner\'s, listed)',
    parts: { chords: [{ row: 2, length: 1, note: 60 }, { row: 2, length: 1, note: 64 }], drums: [{ row: 2, drum: 'crash' }] },
    o: { ways: { drumsAttackOnly: false } },
    kinds: [['chords', 'left-out', 2]], marks: [['chords', 'left-out']],
    asEdit: (p) => p
  }
];

for (const m of C.MACHINES) {
  const on = ' (' + C.NAME[m] + ')';
  describe('clash fixes written with the edit, each kind' + on, () => {
    for (const c of CASES) {
      it(c.name + ': the gentlest step written, one row, the cells play it' + on, () => {
        const P = partsSong(m, c.parts, c.o);
        const want = rows(playTime(P));
        // The case causes its fix (on the 128K; the Pentagon's own frames may leave room).
        if (m === 'ZX128') expect(want).toEqual(c.kinds);
        const L = labelled(P);
        expect(core.validateSong(L).errors).toEqual([]);
        expect(marks(L)).toEqual(want.length ? c.marks : []);
        const r = allocator.writtenFixes(L);
        expect(rows(r)).toEqual(want);
        // The stored cells are what plays: the song plays as the same fix made by hand, as an edit of the notes.
        const byHand = partsSong(m, c.asEdit(clone(c.parts)), c.o);
        if (want.length) sameFrames(cellFrames(labelledPlain(byHand)), cellFrames(L), c.name);
      });
    }
  });
}

// Step 7 (clash-fixes.md 2): a Tune or Bass note is never left out; the part
// that took its room is the one fixed, and failing that the note needs the
// user's choice, kept as written.
const BLOCKING_CHORDS = {
  parts: { chords: [{ row: 0, length: 8, note: 59 }, { row: 0, length: 8, note: 64 }], tune: [{ row: 4, length: 8, note: 69 }] },
  o: { sounds: { tune: BUZZ_TUNE, chords: BUZZ_CHORDS } }
};
const KICK_OVER_BASS = { parts: { bass: [{ row: 4, length: 1, note: 45 }], drums: [{ row: 4, drum: 'kick' }] }, o: { ways: { drumsOnBass: true } } };
const TUNE = { '0:tune:0': ['lite'] };

describe('step 7 written: the part that took the room is fixed, kept as written', () => {
  it('a Bass note nothing safe fits keeps its place; the kick that took its room is moved a step later in the cells', () => {
    const P = partsSong('ZX128', KICK_OVER_BASS.parts, KICK_OVER_BASS.o);
    const L = labelled(P);
    expect(rows(allocator.writtenFixes(L))).toEqual([['drums', 'moved', 4]]);
    expect(marks(L)).toEqual([['drums', 'moved:later']]);
    // The kick's cell is on step 5; the record keeps it as written on step 4.
    const it4 = core.planCells.intent(L, 0).parts;
    expect([it4.bass.length, it4.drums[0].row]).toEqual([1, 4]);
    const byHand = partsSong('ZX128', Object.assign(clone(KICK_OVER_BASS.parts), { drums: [{ row: 5, drum: 'kick' }] }), KICK_OVER_BASS.o);
    sameFrames(cellFrames(labelledPlain(byHand)), cellFrames(L), 'kick moved');
  });

  it('the Chords that hold the buzz are cut short: the chord list keeps the chord as written, its cells end where the fix ends it', () => {
    const P = partsSong('ZX128', BLOCKING_CHORDS.parts, BLOCKING_CHORDS.o);
    expect(rows(allocator.clashFixes(P, { undone: TUNE }))).toEqual([['chords', 'shortened', 0]]);
    const L = labelled(P, TUNE);
    expect(core.validateSong(L).errors).toEqual([]);
    expect(marks(L)).toEqual([['chords', 'shortened:3']]);
    expect(L.patterns[0].labels.chords.map((c) => [c.row, c.length, c.notes])).toEqual([[0, 8, [59, 64]]]);
    const r = allocator.writtenFixes(L);
    expect(r.fixes.map((f) => [f.part, f.kind, f.steps, f.length, f.undo])).toEqual([['chords', 'shortened', 3, 8, true]]);
    expect(r.count).toBe(1);
    const byHand = partsSong('ZX128', Object.assign(clone(BLOCKING_CHORDS.parts), { chords: [{ row: 0, length: 5, note: 59 }, { row: 0, length: 5, note: 64 }] }), BLOCKING_CHORDS.o);
    sameFrames(cellFrames(labelledPlain(byHand)), cellFrames(L), 'chords shortened');
  });

  it('a chord left out by the fix stays in the chord list as written, with no cell; the Tune is heard', () => {
    const P = partsSong('ZX128', BLOCKING_CHORDS.parts, BLOCKING_CHORDS.o);
    const undone = Object.assign({ '0:chords:r0': ['shortened'] }, TUNE);
    const L = labelled(P, undone);
    expect(core.validateSong(L).errors).toEqual([]);
    expect(marks(L)).toEqual([['chords', 'left-out']]);
    expect(L.patterns[0].labels.chords.map((c) => [c.row, c.length, c.notes, c.id])).toEqual([[0, 8, [59, 64], undefined]]);
    expect(rows(allocator.writtenFixes(L))).toEqual([['chords', 'left-out', 0]]);
    const byHand = partsSong('ZX128', { tune: BLOCKING_CHORDS.parts.tune }, BLOCKING_CHORDS.o);
    sameFrames(cellFrames(labelledPlain(byHand)), cellFrames(L), 'chord left out');
  });

  it('nothing safe left: the Tune note is kept as written and needs the user\'s choice, with the room map\'s suggestions', () => {
    const P = partsSong('ZX128', BLOCKING_CHORDS.parts, BLOCKING_CHORDS.o);
    const undone = Object.assign({ '0:chords:r0': ['shortened', 'left-out'] }, TUNE);
    const want = allocator.clashFixes(P, { undone });
    expect(rows(want)).toEqual([['tune', 'choice', 4]]);
    const L = labelled(P, undone);
    expect(marks(L)).toEqual([['tune', 'choice:lite']]);
    const r = allocator.writtenFixes(L);
    expect(r.fixes.map((f) => [f.part, f.kind, f.was, f.row, f.length, f.undo])).toEqual([['tune', 'choice', 'lite', 4, 8, false]]);
    expect(r.fixes[0].suggestions).toEqual(want.fixes[0].suggestions);
    expect(r.choices).toBe(1);
    // As written: the Tune and the chord both play, nothing changed.
    sameFrames(cellFrames(labelledPlain(P)), cellFrames(L), 'choice');
  });

  it('no Tune or Bass note is left out, whatever is refused', () => {
    for (const [c, list] of [[KICK_OVER_BASS, [{}]], [BLOCKING_CHORDS, [{}, TUNE, Object.assign({ '0:chords:r0': ['shortened', 'left-out'] }, TUNE)]]]) {
      for (const undone of list) {
        const L = labelled(partsSong('ZX128', c.parts, c.o), undone);
        const it = core.planCells.intent(L, 0).parts;
        ['tune', 'bass'].forEach((p) => expect((it[p] || []).length, p).toBe((c.parts[p] || []).length));
        expect(allocator.writtenFixes(L).fixes.some((f) => (f.part === 'tune' || f.part === 'bass') && f.kind === 'left-out')).toBe(false);
      }
    }
  });

  // A Tune or Bass note the plan cannot play anywhere (Needs your choice,
  // not heard) has no cell to hold it: it is kept on the block's aside list
  // as written, read back by the block's intent (labels.aside).
  it('a Bass note the plan cannot play at all, needing the user\'s choice, is kept in the song as written', () => {
    const P = partsSong('ZX128', KICK_OVER_BASS.parts, KICK_OVER_BASS.o);
    const undone = { '0:drums:0': ['moved'] };
    expect(rows(allocator.clashFixes(P, { undone }))).toEqual([['bass', 'choice', 4]]);
    const L = labelled(P, undone);
    expect(core.validateSong(L).errors).toEqual([]);
    expect(L.patterns[0].labels.aside.map((e) => [e.part, e.row, e.length, e.note, e.fix, e.silent])).toEqual([['bass', 4, 1, 45, 'choice:not-heard', true]]);
    expect(core.planCells.intent(L, 0).parts.bass).toEqual(KICK_OVER_BASS.parts.bass);
    const r = allocator.writtenFixes(L);
    expect(r.fixes.map((f) => [f.part, f.kind, f.was, f.row, f.undo])).toEqual([['bass', 'choice', 'not-heard', 4, false]]);
    expect(r.fixes[0].suggestions).toEqual(allocator.clashFixes(P, { undone }).fixes[0].suggestions);
  });
});

describe('the list read from the records', () => {
  it('a song with no clash has no mark and nothing listed', () => {
    const P = partsSong('ZX128', {
      tune: [{ row: 0, length: 4, note: 69 }, { row: 8, length: 4, note: 72 }],
      bass: [{ row: 0, length: 8, note: 45 }],
      chords: [{ row: 0, length: 8, note: 57 }, { row: 0, length: 8, note: 60 }, { row: 0, length: 8, note: 64 }],
      drums: [0, 2, 4, 6, 8, 10, 12, 14].map((r) => ({ row: r, drum: 'hat' })).concat([{ row: 0, drum: 'kick' }, { row: 4, drum: 'snare' }])
    });
    const L = labelled(P);
    expect(marks(L)).toEqual([]);
    expect(allocator.writtenFixes(L)).toEqual({ fixes: [], count: 0, choices: 0, liteRows: [] });
    // The same song as written by the fixes-free writer: nothing written differs.
    expect(L).toEqual(labelledPlain(P));
  });

  it('the ways that fit four parts are never marked: shared chord notes and drum turns', () => {
    const L = labelled(partsSong('ZX128', {
      tune: [{ row: 0, length: 16, note: 72 }],
      chords: [{ row: 0, length: 16, note: 60 }, { row: 0, length: 16, note: 64 }],
      drums: [{ row: 0, drum: 'snare' }, { row: 4, drum: 'snare' }, { row: 8, drum: 'kick' }]
    }));
    expect(marks(L)).toEqual([]);
  });

  it('lighter versions are one row per part and sound, with no Undo; not counted in {n}', () => {
    const L = labelled(partsSong('ZX128', CASES[0].parts, CASES[0].o));
    const r = allocator.writtenFixes(L);
    expect(r.count).toBe(0);
    expect(r.liteRows.map((x) => [x.kind, x.part, x.sound, x.which, x.notes, x.undo])).toEqual([['lite-row', 'tune', 'Test tune', 'buzz', 1, false]]);
    // The list's order: Needs your choice first, then by block newest first, the lighter rows last.
    expect(allocator.orderFixes(r, () => 0).map((f) => f.kind)).toEqual(['lite-row']);
  });

  it('written again from its own cells (another edit of the block), the cells and the marks are the same', () => {
    for (const [c, undone] of [[CASES[1], null], [KICK_OVER_BASS, null], [CASES[0], null]]) {
      const L = labelled(partsSong('ZX128', c.parts, c.o), undone);
      const again = writtenAgain(L);
      expect(again.patterns[0]).toEqual(L.patterns[0]);
    }
  });

  it('a block used twice is listed once', () => {
    const P = partsSong('ZX128', CASES[1].parts, CASES[1].o);
    P.positions = [0, 0];
    expect(rows(allocator.writtenFixes(labelled(P)))).toEqual([['drums', 'moved', 5]]);
  });
});

describe('each fix rule broken on purpose is caught (core.validateSong)', () => {
  const L0 = labelled(partsSong('ZX128', CASES[1].parts, CASES[1].o));
  const idOf = (L, part) => Object.keys(L.patterns[0].labels.notes).find((id) => L.patterns[0].labels.notes[id].part === part && L.patterns[0].labels.notes[id].fix !== undefined);
  const broken = (fn) => { const L = clone(L0); fn(L); return core.validateSong(L).errors.join(' | '); };
  it('a mark naming no fix', () => {
    expect(broken((L) => { L.patterns[0].labels.notes[idOf(L, 'drums')].fix = 'moved'; })).toMatch(/must be a clash fix/);
    expect(broken((L) => { L.patterns[0].labels.notes[idOf(L, 'drums')].fix = 'shortened:0'; })).toMatch(/must be a clash fix/);
    expect(broken((L) => { L.patterns[0].labels.notes[idOf(L, 'drums')].fix = 'choice:left'; })).toMatch(/must be a clash fix/);
  });
  it('a hit cut short or played Lite', () => {
    expect(broken((L) => { L.patterns[0].labels.notes[idOf(L, 'drums')].fix = 'shortened:1'; })).toMatch(/a hit is fixed only by a move/);
    expect(broken((L) => { L.patterns[0].labels.notes[idOf(L, 'drums')].fix = 'lite'; })).toMatch(/a hit is fixed only by a move/);
  });
  it('a chord moved', () => {
    const L = labelled(partsSong('ZX128', CASES[2].parts, CASES[2].o));
    L.patterns[0].labels.chords[0].fix = 'moved:later';
    expect(core.validateSong(L).errors.join(' | ')).toMatch(/must be a clash fix of a chord/);
  });
});

describe('Needs your choice: a suggestion is a new edit of the labelled block', () => {
  it('the suggestion written: the note fits, nothing is listed, one call', () => {
    const P = partsSong('ZX128', BLOCKING_CHORDS.parts, BLOCKING_CHORDS.o);
    const undone = Object.assign({ '0:chords:r0': ['shortened', 'left-out'] }, TUNE);
    const L = labelled(P, undone);
    const f = allocator.writtenFixes(L).fixes[0];
    const s = f.suggestions[0];
    const out = core.planEdits.suggest(L, 0, f, s);
    expect(out.kind).toBe('labels');
    const it = core.planCells.intent(L, 0).parts.tune[0];
    if (s.kind === 'later') expect(it.row).toBe(4 + s.steps);
    else expect(it.length).toBe(s.length);
    expect(allocator.writtenFixes(L).fixes.filter((x) => x.kind === 'choice')).toEqual([]);
  });
});

describe('the shipped songs and starters have no fix and no choice when written as labelled blocks', () => {
  it('0 fixes and 0 choices [M: one-format.md 4.4], still 0', () => {
    const G = require('../../helpers/plan-guard.js');
    const songs = G.songs().filter(([id]) => !/^pt3 /.test(id));
    expect(songs.length > 20).toBe(true);
    const counts = songs.map(([id, song]) => {
      const L = labelled(song);
      const r = allocator.writtenFixes(L);
      return [id, r.fixes.length, r.choices];
    }).filter((x) => x[1] || x[2]);
    expect(counts).toEqual([]);
  });
});
