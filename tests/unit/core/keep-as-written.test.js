// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: BGN-011, SND-008, SND-015, VCH-010, UIX-029. Undo on a fix row and
// Keep as written on a labelled block (docs/design/foundation.md 1.4;
// answers.md Q3; D0k, 17 December 2026: "undoing a clash fix marks the note
// 'kept', and the planner never changes a kept item again; the mark is a
// label saved with the song"; D0k, 19 December 2026: Check my song leaves a kept note out
// for the rule it was kept against; D0k, 23 December 2026: two kept things
// that clash need the user's choice, naming both; a kept area is a mark on
// each thing, worked out from the kept things around a new one).
// - Undo is a new edit, one call: the thing back as written, kept against
//   the fix's kind; the planner never changes it again; an edit of it
//   clears the mark; Let the app fix it takes the mark off and it is fixed.
// - Lighter-version rows and choices offer no Undo.
// - Keep as written on a note, a chord, a hit, a selection, a part, a
//   channel and a block; every kept thing listed with its rules.
// - What the cells cannot carry (a hit kept or moved beside a note, a hit
//   left silent, a Tune or Bass note no cell plays) is kept aside on the
//   block, read back as written, saved and reopened, and placed again when
//   an edit frees room.
// - Check my song: a kept note is not listed for its rule, and is for others.
// - validateSong refuses a malformed mark.
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const C = require('../../helpers/cell-cases.js');
const { loadApp } = require('../../../scripts/app-loader.js');

C.app();
const App = loadApp(['fixes', 'optimise']);
const core = App.core;
const allocator = App.allocator;
const edits = core.planEdits;
const clone = (x) => JSON.parse(JSON.stringify(x));

const BUZZ_TUNE = { volume: 'F', buzz: { shape: 8 }, lite: { volume: 'CCCC|C', fade: 2 } };
const BUZZ_CHORDS = { volume: 'F', buzz: { shape: 8 }, lite: { volume: 'DDDD|D', fade: 2 } };

// A song of parts (as written-fixes.test.js makes them).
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
// Written as labelled blocks, through the writer an edit uses (undone: the tests' way to the later steps).
function labelled(P, undone) {
  const L = clone(P);
  const write = undone ? (s, at, ctx) => core.planCells.writtenAt(s, at, Object.assign({ undone }, ctx)) : undefined;
  L.patterns.forEach((p, pi) => { if (core.blockKind(L, pi) === 'parts') core.planCells.place(L, pi, write ? { write } : undefined); });
  return L;
}
function labelledPlain(P) {
  const keep = allocator.blockFixes;
  allocator.blockFixes = undefined;
  try { return labelled(P); } finally { allocator.blockFixes = keep; }
}
const cellFrames = (L) => C.textOf(core.sequenceSong(clone(L)).frames);
function sameFrames(want, got, label) {
  expect(got.length, label).toBe(want.length);
  const at = want.findIndex((v, i) => v !== got[i]);
  expect(at === -1 ? null : { frame: at, want: want[at], got: got[at] }, label).toBe(null);
}
const rows = (L) => allocator.writtenFixes(L).fixes.map((f) => [f.part, f.kind, f.row]);
const valid = (L) => expect(core.validateSong(L).errors).toEqual([]);
const intent = (L) => core.planCells.intent(L, 0).parts;
// The block written again from its own cells, as an edit elsewhere leaves it.
const again = (L, undone) => {
  const x = clone(L);
  core.planCells.place(x, 0, undone ? { write: (s, at, ctx) => core.planCells.writtenAt(s, at, Object.assign({ undone }, ctx)) } : undefined);
  return x;
};

const HAT = { parts: { bass: [{ row: 0, length: 16, note: 33 }], drums: [{ row: 4, drum: 'snare' }, { row: 5, drum: 'hat' }] }, o: { ways: { hissOnBass: true } } };
const KICK = { parts: { bass: [{ row: 4, length: 1, note: 45 }], drums: [{ row: 4, drum: 'kick' }] }, o: { ways: { drumsOnBass: true } } };
const BLOCKING = {
  parts: { chords: [{ row: 0, length: 8, note: 59 }, { row: 0, length: 8, note: 64 }], tune: [{ row: 4, length: 8, note: 69 }] },
  o: { sounds: { tune: BUZZ_TUNE, chords: BUZZ_CHORDS } }
};

for (const m of C.MACHINES) {
  const on = ' (' + C.NAME[m] + ')';
  describe('Undo on a fix row: back as written, kept' + on, () => {
    it('a hit moved a step: Undo is one edit, the hit back on its written step, kept against the move; the cells play the notes as written' + on, () => {
      const P = partsSong(m, HAT.parts, HAT.o);
      const L = labelled(P);
      const f = allocator.writtenFixes(L).fixes.find((x) => x.kind === 'moved');
      if (!f) return; // the Pentagon's own frames may leave room
      const r = edits.undoFix(L, f);
      expect(r.kind).toBe('labels');
      expect(r.blocks).toEqual([0]);
      valid(L);
      const hat = intent(L).drums.find((d) => d.drum === 'hat');
      expect([hat.row, hat.keep]).toEqual([5, ['moved']]);
      expect(rows(L)).toEqual([]);
      sameFrames(cellFrames(labelledPlain(P)), cellFrames(L), 'undone');
      // The planner never changes it again: written again, and after an edit of another thing.
      expect(again(L).patterns[0]).toEqual(L.patterns[0]);
      edits.onParts(L, (s) => { s.patterns[0].parts.bass[0].length = 15; return true; });
      const hat2 = intent(L).drums.find((d) => d.drum === 'hat');
      expect([hat2.row, hat2.keep]).toEqual([5, ['moved']]);
      expect(rows(L)).toEqual([]);
    });
  });
}

describe('kept things and the planner', () => {
  it('step 7 undone: the kick kept as written; the Bass it covers then needs the user\'s choice, kept in the song as written', () => {
    const L = labelled(partsSong('ZX128', KICK.parts, KICK.o));
    edits.undoFix(L, allocator.writtenFixes(L).fixes[0]);
    valid(L);
    const it = intent(L);
    expect([it.drums[0].row, it.drums[0].keep]).toEqual([4, ['moved']]);
    expect(it.bass).toEqual([{ row: 4, length: 1, note: 45 }]);
    const r = allocator.writtenFixes(L);
    expect(r.fixes.map((f) => [f.part, f.kind, f.was, f.row, f.undo, f.with])).toEqual([['bass', 'choice', 'not-heard', 4, false, undefined]]);
    expect(r.choices).toBe(1);
  });

  it('two kept things that clash: neither changes; the choice names the other and what they both need (D0k, 23 December 2026)', () => {
    const L = labelled(partsSong('ZX128', KICK.parts, KICK.o));
    edits.undoFix(L, allocator.writtenFixes(L).fixes[0]);
    edits.keep(L, 0, { part: 'bass' });
    valid(L);
    const f = allocator.writtenFixes(L).fixes;
    expect(f.map((x) => [x.part, x.kind, x.was, x.with, x.why])).toEqual([['bass', 'choice', 'not-heard', { part: 'drums', row: 4 }, 'channel']]);
    const it = intent(L);
    expect([it.bass[0].keep, it.drums[0].keep, it.drums[0].row]).toEqual([['written'], ['moved'], 4]);
  });

  it('a Tune note kept as written: the Chords that hold the buzz are cut short instead; their Undo keeps them, and the clash of two kept things is the user\'s choice', () => {
    const L = labelled(partsSong('ZX128', BLOCKING.parts, BLOCKING.o));
    expect(rows(L)).toEqual([['tune', 'lite', 4]]);
    edits.keep(L, 0, { things: [{ part: 'tune', id: core.planCells.intent(L, 0).ids.tune[0] }] });
    valid(L);
    expect(rows(L)).toEqual([['chords', 'shortened', 0]]);
    expect(intent(L).tune[0].keep).toEqual(['written']);
    edits.undoFix(L, allocator.writtenFixes(L).fixes[0]);
    valid(L);
    expect(L.patterns[0].labels.chords.map((c) => [c.row, c.length, c.keep, c.fix])).toEqual([[0, 8, ['shortened'], undefined]]);
    const f = allocator.writtenFixes(L).fixes;
    expect(f.map((x) => [x.part, x.kind, x.was, x.with, x.why])).toEqual([['tune', 'choice', 'lite', { part: 'chords', row: 0 }, 'buzz']]);
    // An edit of the chord clears its mark: it is cut short again.
    edits.onParts(L, (s) => { s.patterns[0].parts.chords.forEach((n) => { n.length = 7; }); return true; });
    valid(L);
    expect(L.patterns[0].labels.chords[0].keep).toBe(undefined);
    expect(rows(L)).toEqual([['chords', 'shortened', 0]]);
    // An edit of the Tune note clears its mark too: it plays Lite again, listed.
    edits.onParts(L, (s) => { s.patterns[0].parts.tune[0].length = 7; return true; });
    expect(intent(L).tune[0].keep).toBe(undefined);
    expect(rows(L)).toEqual([['tune', 'lite', 4]]);
  });

  it('Let the app fix it takes the mark off, and the writing fixes it again', () => {
    const L = labelled(partsSong('ZX128', KICK.parts, KICK.o));
    const fixed = clone(L);
    edits.undoFix(L, allocator.writtenFixes(L).fixes[0]);
    const r = edits.letFix(L, 0, { things: [{ part: 'drums', row: 4, drum: 'kick' }] });
    expect(r.blocks).toEqual([0]);
    valid(L);
    expect(edits.kept(L)).toEqual([]);
    expect(rows(L)).toEqual([['drums', 'moved', 4]]);
    sameFrames(cellFrames(fixed), cellFrames(L), 'fixed again');
  });

  it('Lighter-version rows and choices offer no Undo: nothing is written', () => {
    const L = labelled(partsSong('ZX128', BLOCKING.parts, BLOCKING.o));
    const r = allocator.writtenFixes(L);
    expect(r.liteRows.map((x) => x.undo)).toEqual([false]);
    expect(r.fixes.map((x) => x.undo)).toEqual([false]);
    const before = clone(L);
    expect(edits.undoFix(L, r.liteRows[0]).notice).toBe('no-undo');
    expect(edits.undoFix(L, r.fixes[0]).notice).toBe('no-undo');
    expect(L).toEqual(before);
  });
});

describe('Keep as written on each kind of thing, and the list of kept things', () => {
  const SONG = {
    tune: [{ row: 0, length: 4, note: 69 }, { row: 4, length: 4, note: 71 }, { row: 8, length: 4, note: 72 }],
    bass: [{ row: 0, length: 8, note: 45 }],
    chords: [{ row: 0, length: 8, note: 57 }, { row: 0, length: 8, note: 60 }, { row: 0, length: 8, note: 64 }],
    drums: [{ row: 0, drum: 'kick' }, { row: 4, drum: 'snare' }]
  };
  const kept = (L) => edits.kept(L).map((k) => [k.part, k.row, k.rules]);
  it('a note, a chord (an arpeggio is a chord played in turn), a drum hit', () => {
    const L = labelled(partsSong('ZX128', SONG));
    const ids = core.planCells.intent(L, 0).ids;
    edits.keep(L, 0, { things: [{ part: 'tune', id: ids.tune[1] }] });
    edits.keep(L, 0, { things: [{ part: 'chords', row: 0 }] });
    edits.keep(L, 0, { things: [{ part: 'drums', id: ids.drums[1], row: 4, drum: 'snare' }] });
    valid(L);
    expect(kept(L)).toEqual([['tune', 4, ['written']], ['chords', 0, ['written']], ['drums', 4, ['written']]]);
    // Nothing heard changes: the song had nothing to fix.
    sameFrames(cellFrames(labelledPlain(partsSong('ZX128', SONG))), cellFrames(L), 'kept');
    // Kept again against another rule: one list, each rule once.
    edits.keep(L, 0, { things: [{ part: 'tune', id: ids.tune[1] }] }, 'out-of-tune');
    edits.keep(L, 0, { things: [{ part: 'tune', id: ids.tune[1] }] }, 'out-of-tune');
    expect(kept(L)[0]).toEqual(['tune', 4, ['written', 'out-of-tune']]);
    expect(() => edits.keep(L, 0, { all: true }, 'no-such-rule')).toThrow(/no such rule/);
  });
  it('a selection, a part, a channel and the block; Let the app fix it on the block takes every mark off', () => {
    const L = labelled(partsSong('ZX128', SONG));
    edits.keep(L, 0, { sel: { rows: [3, 9], channels: [0, 2] } });
    expect(kept(L).map((k) => [k[0], k[1]])).toEqual([['tune', 4], ['tune', 8], ['drums', 4]]);
    edits.letFix(L, 0, { all: true });
    expect(kept(L)).toEqual([]);
    edits.keep(L, null, { part: 'bass' });
    expect(kept(L)).toEqual([['bass', 0, ['written']]]);
    const ch = core.planCells.recordsOf(L.patterns[0]).records[core.planCells.intent(L, 0).ids.bass[0]].cells[0].address;
    edits.letFix(L, 0, { all: true });
    edits.keep(L, 0, { channel: core.songChips.indexOfAddress(ch) });
    expect(kept(L).some((k) => k[0] === 'bass')).toBe(true);
    edits.keep(L, 0, { all: true });
    expect(kept(L).length).toBe(3 + 1 + 1 + 2);
    valid(L);
  });
  it('a note added inside a kept area: the kept things around it say so; nothing is stored for the area', () => {
    const L = labelled(partsSong('ZX128', SONG));
    const ids = core.planCells.intent(L, 0).ids;
    edits.keep(L, 0, { things: [{ part: 'tune', id: ids.tune[0] }, { part: 'tune', id: ids.tune[2] }] }, 'out-of-tune');
    expect(edits.keptArea(L, 0, { part: 'tune', id: ids.tune[1] })).toEqual({ inside: true, rules: ['out-of-tune'] });
    expect(edits.keptArea(L, 0, { part: 'tune', id: ids.tune[2] })).toEqual({ inside: false, rules: [] });
    expect(edits.keptArea(L, 0, { part: 'bass', id: ids.bass[0] })).toEqual({ inside: false, rules: [] });
  });
});

describe('what the cells cannot carry is kept aside on the block (labels.aside)', () => {
  it('a hit left silent is kept as written with its fix; written again the same; placed again when an edit frees room', () => {
    const noMove = { '0:drums:1': ['moved'] };
    const L = labelled(partsSong('ZX128', HAT.parts, HAT.o), noMove);
    valid(L);
    expect(L.patterns[0].labels.aside).toEqual([{ id: L.patterns[0].labels.aside[0].id, part: 'drums', row: 5, drum: 'hat', fix: 'silenced', silent: true }]);
    expect(rows(L)).toEqual([['drums', 'silenced', 5]]);
    expect(intent(L).drums.map((d) => [d.row, d.drum])).toEqual([[4, 'snare'], [5, 'hat']]);
    expect(again(L, noMove).patterns[0]).toEqual(L.patterns[0]);
    // The snare taken out: the hat is heard on its own step, with a record of its own.
    edits.onParts(L, (s) => { s.patterns[0].parts.drums = s.patterns[0].parts.drums.filter((d) => d.drum !== 'snare'); return true; });
    valid(L);
    expect(L.patterns[0].labels.aside).toBe(undefined);
    expect(intent(L).drums.map((d) => [d.row, d.drum])).toEqual([[5, 'hat']]);
    expect(rows(L)).toEqual([]);
  });
  it('a Bass note the plan cannot play at all, needing the user\'s choice, is kept in the song as written', () => {
    const L = labelled(partsSong('ZX128', KICK.parts, KICK.o));
    edits.undoFix(L, allocator.writtenFixes(L).fixes[0]);
    const e = L.patterns[0].labels.aside;
    expect(e.map((x) => [x.part, x.row, x.length, x.note, x.fix, x.silent])).toEqual([['bass', 4, 1, 45, 'choice:not-heard', true]]);
    expect(again(L).patterns[0]).toEqual(L.patterns[0]);
    // Its suggestion as an edit places it.
    const f = allocator.writtenFixes(L).fixes[0];
    expect(f.suggestions.length > 0).toBe(true);
    edits.suggest(L, 0, f, f.suggestions[0]);
    valid(L);
    expect((L.patterns[0].labels.aside || []).filter((x) => x.part === 'bass')).toEqual([]);
    expect(intent(L).bass.length).toBe(1);
  });
  it('a hit moved onto a step beside a note (its cell carries the note\'s label) keeps its written step and its mark there', () => {
    const P = partsSong('ZX128', { chords: [{ row: 0, length: 16, note: 60 }, { row: 0, length: 16, note: 64 }], drums: [{ row: 4, drum: 'snare' }, { row: 5, drum: 'hat' }] }, KICK.o);
    const L = labelled(P);
    valid(L);
    const fixes = allocator.writtenFixes(L).fixes;
    expect(fixes.map((f) => [f.part, f.kind, f.row, f.undo])).toEqual([['drums', 'moved', 5, true]]);
    const aside = L.patterns[0].labels.aside;
    expect(aside.map((e) => [e.part, e.row, e.drum, e.fix, e.silent])).toEqual([['drums', 5, 'hat', 'moved:later', undefined]]);
    expect(Object.values(L.patterns[0].labels.notes).filter((r) => r.part === 'drums').length).toBe(1);
    expect(intent(L).drums.map((d) => [d.row, d.drum])).toEqual([[4, 'snare'], [5, 'hat']]);
    expect(again(L).patterns[0]).toEqual(L.patterns[0]);
    // Undo keeps it on its written step.
    edits.undoFix(L, fixes[0]);
    valid(L);
    const hat = intent(L).drums.find((d) => d.drum === 'hat');
    expect([hat.row, hat.keep]).toEqual([5, ['moved']]);
    expect(again(L).patterns[0]).toEqual(L.patterns[0]);
  });
});

describe('kept marks are saved with the song', () => {
  it('a kept note, a kept chord and the aside list survive save and reopen', () => {
    const L = labelled(partsSong('ZX128', KICK.parts, KICK.o));
    edits.undoFix(L, allocator.writtenFixes(L).fixes[0]);
    edits.keep(L, 0, { part: 'bass' });
    const saved = core.writeProject(L);
    expect(saved.ok).toBe(true);
    const back = core.readProject(saved.text);
    expect(back.ok).toBe(true);
    expect(back.song.patterns[0].labels).toEqual(L.patterns[0].labels);
    expect(edits.kept(back.song)).toEqual(edits.kept(L));
  });
});

describe('Check my song leaves a kept note out for the rule it was kept against (D0k, 19 December 2026)', () => {
  it('kept against out of tune: not listed for it; kept against another rule: still listed', () => {
    const P = partsSong('ZX128', { tune: [{ row: 0, length: 4, note: 60 }] });
    let off = null;
    for (let n = 24; n <= 107 && off === null; n++) if (Math.abs(App.optimise.toneOf(P, n).cents) > 20) off = n;
    expect(off !== null).toBe(true);
    const L = labelled(partsSong('ZX128', { tune: [{ row: 0, length: 4, note: off }, { row: 8, length: 4, note: off }] }));
    const listed = (S) => App.optimise.checkSong(S).findings.filter((f) => f.rule === 'out-of-tune').map((f) => [f.row, f.values.n]);
    expect(listed(L)).toEqual([[0, 2]]);
    const ids = core.planCells.intent(L, 0).ids.tune;
    edits.keep(L, 0, { things: [{ part: 'tune', id: ids[0] }] }, 'fast-arp');
    expect(listed(L)).toEqual([[0, 2]]);
    edits.keep(L, 0, { things: [{ part: 'tune', id: ids[0] }] }, 'out-of-tune');
    expect(listed(L)).toEqual([[8, 1]]);
    edits.keep(L, 0, { things: [{ part: 'tune', id: ids[1] }] }, 'out-of-tune');
    expect(listed(L)).toEqual([]);
    // An edit of the note clears its mark: listed again.
    edits.onParts(L, (s) => { s.patterns[0].parts.tune[1].length = 3; return true; });
    expect(listed(L)).toEqual([[8, 1]]);
  });
});

describe('validateSong refuses a malformed mark', () => {
  const L0 = labelled(partsSong('ZX128', KICK.parts, KICK.o));
  edits.undoFix(L0, allocator.writtenFixes(L0).fixes[0]);
  const broken = (fn) => { const L = clone(L0); fn(L.patterns[0].labels); return core.validateSong(L).errors.join(' | '); };
  const kick = (lab) => Object.values(lab.notes).find((r) => r.part === 'drums');
  it('a keep that is no list of rules, or names a rule twice', () => {
    expect(broken((lab) => { kick(lab).keep = []; })).toMatch(/must be a list of the rules/);
    expect(broken((lab) => { kick(lab).keep = 'moved'; })).toMatch(/must be a list of the rules/);
    expect(broken((lab) => { kick(lab).keep = ['nope']; })).toMatch(/which is no rule/);
    expect(broken((lab) => { kick(lab).keep = ['moved', 'moved']; })).toMatch(/twice/);
  });
  it('a kept thing that is also fixed', () => {
    expect(broken((lab) => { kick(lab).fix = 'moved:later'; })).toMatch(/kept as written and fixed/);
  });
  it('a hit left silent on a record, a note moved', () => {
    expect(broken((lab) => { delete kick(lab).keep; kick(lab).fix = 'silenced'; })).toMatch(/kept aside/);
  });
  it('an aside entry that is broken', () => {
    expect(broken((lab) => { lab.aside[0].part = 'chords'; })).toMatch(/must be tune, bass or drums/);
    expect(broken((lab) => { delete lab.aside[0].fix; })).toMatch(/carries nothing/);
    expect(broken((lab) => { lab.aside[0].id = Object.keys(lab.notes)[0]; })).toMatch(/another record or entry has/);
    expect(broken((lab) => { delete lab.aside[0].silent; })).toMatch(/only when no cell plays it/);
    expect(broken((lab) => { lab.aside[0].fix = 'shortened:1'; })).toMatch(/needs a choice/);
    expect(broken((lab) => { lab.aside[0].wrong = 1; })).toMatch(/unknown field wrong/);
    expect(broken((lab) => { lab.aside.push({ id: 'n99', part: 'drums', row: 2, drum: 'kick', keep: ['written'] }); })).toMatch(/no cell beside a note holds/);
  });
  it('a choice naming another thing in a form it has not', () => {
    expect(broken((lab) => { lab.aside[0].fix = 'choice:not-heard:echo@4'; })).toMatch(/must be a clash fix/);
  });
});
