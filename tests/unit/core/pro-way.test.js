// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: BGN-011, SND-008, SND-015, VCH-010, UIX-026. Pro's way on a labelled
// block (answers.md Q2: Simple writes clash fixes with the edit and lists
// them; Pro writes as typed, marks the clash, Fix writes it;
// docs/design/clash-fixes.md 4; D0k, 23 December 2026: a Pro edit on a
// tool-written block writes the typed note as typed, the planner re-places
// only its own notes around it, never the user's, and any clash left is
// shown, not fixed).
// - The same edit made in Simple and in Pro: Simple's fix written; Pro's
//   note as typed, no fix written, the clash found (core.planEdits.clashes)
//   as the fix Simple wrote, with no Undo and the channel the grid marks.
// - Fix in Pro (core.planEdits.fixClash) writes the cells and marks Simple
//   would have written, one call; a lighter-version row writes nothing.
// - Which view is asked changes nothing stored; the song names no view.
// - A fix the user takes by editing the thing where it plays becomes an
//   ordinary edit: its mark clears.
// - A Pro edit leaves the fixes already written as they are; song-wide
//   edits take the view too.
// - No Tune or Bass note is left out: a thing no cell can play is kept
//   aside as typed, saved and reopened; validateSong refuses a broken one.
// - The shipped songs and starters show no clash.
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const C = require('../../helpers/cell-cases.js');
const { loadApp } = require('../../../scripts/app-loader.js');

C.app();
const App = loadApp(['fixes']);
const core = App.core;
const allocator = App.allocator;
const edits = core.planEdits;
const clone = (x) => JSON.parse(JSON.stringify(x));
const PRO = { view: 'pro' };

const BUZZ_TUNE = { volume: 'F', buzz: { shape: 8 }, lite: { volume: 'CCCC|C', fade: 2 } };
const BUZZ_BASS = { volume: 'F', buzz: { shape: 8 }, lite: { volume: 'FEDDCC|C', fade: 2 } };

// A song of parts on `machine` (as written-fixes.test.js makes them).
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
// The song written as labelled blocks, through the writer an edit uses.
function labelled(P) {
  const L = clone(P);
  L.patterns.forEach((p, pi) => { if (core.blockKind(L, pi) === 'parts') core.planCells.place(L, pi); });
  return L;
}
const frames = (L) => C.textOf(core.sequenceSong(clone(L)).frames);
// Every mark the block holds: records, chord list and the aside list.
const marks = (L) => {
  const lab = L.patterns[0].labels || { notes: {} };
  const out = [];
  Object.keys(lab.notes).forEach((id) => { if (lab.notes[id].fix !== undefined) out.push([lab.notes[id].part, lab.notes[id].fix]); });
  (lab.chords || []).forEach((c) => { if (c.fix !== undefined) out.push(['chords', c.fix]); });
  (lab.aside || []).forEach((e) => { if (e.fix !== undefined) out.push([e.part, e.fix]); });
  return out.sort();
};
const rows = (r) => r.fixes.map((f) => [f.part, f.kind, f.row]);
const hitsAt = (L) => [0, 1, 2].map((c) => core.songChips.cellsOfChannel(L.patterns[0], c).map((x, r) => (x && x.hit ? r + ':' + x.hit.id : null)).filter(Boolean));
const written = (L, part) => core.planCells.intent(L, 0).parts[part] || [];

// The edits: one that a song without a clash takes, causing a clash; the
// same edit is made in Simple and in Pro.
const CASES = [
  {
    name: 'a hat typed on the step after the snare loses the hiss (a hit moved, step 2)',
    parts: { bass: [{ row: 0, length: 16, note: 33 }], drums: [{ row: 4, drum: 'snare' }] }, o: { ways: { hissOnBass: true } },
    edit: (L, view) => edits.edit(L, 0, { channel: 2, row: 5 }, { kind: 'note', note: 60 }, Object.assign({ drum: 'hat' }, view)),
    typed: (L) => written(L, 'drums').some((d) => d.drum === 'hat' && d.row === 5)
  },
  {
    name: 'a kick typed over the Bass note (the part that took its room fixed, step 7)',
    parts: { bass: [{ row: 4, length: 1, note: 45 }] }, o: { ways: { drumsOnBass: true } },
    edit: (L, view) => edits.edit(L, 0, { channel: 2, row: 4 }, { kind: 'note', note: 60 }, Object.assign({ drum: 'kick' }, view)),
    typed: (L) => written(L, 'drums').some((d) => d.drum === 'kick' && d.row === 4) && written(L, 'bass').some((n) => n.row === 4 && n.note === 45)
  },
  {
    name: 'a Bass note added under a Tune that holds the buzz (the Lite version, step 1)',
    parts: { tune: [{ row: 0, length: 8, note: 69 }] }, o: { sounds: { tune: BUZZ_TUNE, bass: BUZZ_BASS } },
    edit: (L, view) => edits.onParts(L, (s) => { s.patterns[0].parts.bass = [{ row: 4, length: 4, note: 33 }]; return true; }, view),
    typed: (L) => written(L, 'bass').some((n) => n.row === 4 && n.length === 4)
  }
];

for (const m of C.MACHINES) {
  const on = ' (' + C.NAME[m] + ')';
  describe('the same edit in Simple and in Pro' + on, () => {
    for (const c of CASES) {
      it(c.name + ': Simple\'s fix written, Pro\'s note as typed with the clash found' + on, () => {
        const L = labelled(partsSong(m, c.parts, c.o));
        expect(marks(L)).toEqual([]);
        expect(edits.clashes(L).fixes).toEqual([]);
        const simple = clone(L);
        const pro = clone(L);
        c.edit(simple);
        c.edit(pro, PRO);
        const fixed = allocator.writtenFixes(simple);
        // The case causes its clash (on the 128K; the Pentagon's own frames may leave room).
        if (m === 'ZX128') expect(fixed.fixes.length > 0).toBe(true);
        expect(edits.clashes(simple).fixes).toEqual([]);
        // Pro: as typed, nothing written, the clash found as the fix Simple wrote.
        expect(core.validateSong(pro).errors).toEqual([]);
        expect(c.typed(pro)).toBe(true);
        expect(marks(pro)).toEqual([]);
        expect(allocator.writtenFixes(pro).fixes).toEqual([]);
        const found = edits.clashes(pro);
        expect(rows(found)).toEqual(rows(fixed));
        found.fixes.forEach((f) => {
          expect(f.clash).toBe(true);
          expect(f.undo).toBe(false);
          expect(f.channel === null || (Number.isInteger(f.channel) && f.channel >= 0 && f.channel <= 2)).toBe(true);
        });
        // Fix on each clash: the cells and marks Simple would have written, one call each.
        let left = found;
        while (left.fixes.length) {
          const r = edits.fixClash(pro, left.fixes[0]);
          expect(r.kind).toBe('labels');
          left = edits.clashes(pro);
        }
        expect(JSON.stringify(pro.patterns)).toBe(JSON.stringify(simple.patterns));
        expect(frames(pro)).toEqual(frames(simple));
      });
    }
  });
}

describe('which view is asked changes nothing stored', () => {
  it('asking for the clashes, the fixes and the kept things leaves the song byte for byte; the song names no view', () => {
    const c = CASES[0];
    const L = labelled(partsSong('ZX128', c.parts, c.o));
    c.edit(L, PRO);
    const before = JSON.stringify(L);
    const heard = frames(L);
    edits.clashes(L);
    edits.clashes(L, 0);
    allocator.writtenFixes(L);
    edits.kept(L);
    expect(JSON.stringify(L)).toBe(before);
    expect(frames(L)).toEqual(heard);
    expect(/"view"/.test(before)).toBe(false);
  });
  it('a view that is neither is refused', () => {
    const L = labelled(partsSong('ZX128', CASES[0].parts, CASES[0].o));
    expect(() => CASES[0].edit(L, { view: 'classic' })).toThrow(/no such view/);
  });
});

describe('Pro and the fixes already written', () => {
  const c = CASES[0];
  const simpleSong = () => {
    const L = labelled(partsSong('ZX128', c.parts, c.o));
    c.edit(L);
    expect(marks(L)).toEqual([['drums', 'moved:later']]);
    expect(hitsAt(L)[2]).toEqual(['6:hat']);
    return L;
  };
  it('a fix taken by editing the thing where it plays becomes an ordinary edit: its mark clears', () => {
    const L = simpleSong();
    // The hat plays on step 6 (written on 5, moved a step later); in Pro it is moved on from where it plays.
    const r = edits.edit(L, 0, { channel: 2, row: 6 }, { kind: 'move', row: 7, channel: 2, note: 60 }, PRO);
    expect(r.changed.length + r.added.length > 0).toBe(true);
    expect(marks(L)).toEqual([]);
    expect(hitsAt(L)[2]).toEqual(['7:hat']);
    expect(written(L, 'drums').filter((d) => d.drum === 'hat').map((d) => d.row)).toEqual([7]);
    expect(edits.clashes(L).fixes).toEqual([]);
    expect(core.validateSong(L).errors).toEqual([]);
  });
  it('a Pro edit of another thing leaves the written fix as it is, the cells too', () => {
    const L = simpleSong();
    edits.onParts(L, (s) => { s.patterns[0].parts.drums.push({ row: 12, drum: 'kick' }); return true; }, PRO);
    expect(marks(L)).toEqual([['drums', 'moved:later']]);
    expect(hitsAt(L)[2].indexOf('6:hat') !== -1).toBe(true);
    expect(edits.clashes(L).fixes).toEqual([]);
  });
  it('song-wide edits take the view: Pro\'s tempo leaves its clash shown and Simple\'s fix kept; Simple\'s writes the fix', () => {
    const P = labelled(partsSong('ZX128', c.parts, c.o));
    c.edit(P, PRO);
    const pro = clone(P);
    edits.tempo(pro, { speed: 5 }, PRO);
    expect(marks(pro)).toEqual([]);
    expect(rows(edits.clashes(pro))).toEqual([['drums', 'moved', 5]]);
    const simple = clone(P);
    edits.tempo(simple, { speed: 5 });
    expect(marks(simple)).toEqual([['drums', 'moved:later']]);
    expect(edits.clashes(simple).fixes).toEqual([]);
    const kept = simpleSong();
    edits.tempo(kept, { speed: 5 }, PRO);
    expect(marks(kept)).toEqual([['drums', 'moved:later']]);
  });
  it('a later Simple edit of the block writes the fix Pro left (Simple\'s way)', () => {
    const L = labelled(partsSong('ZX128', c.parts, c.o));
    c.edit(L, PRO);
    edits.onParts(L, (s) => { s.patterns[0].parts.drums.push({ row: 12, drum: 'kick' }); return true; });
    expect(marks(L)).toEqual([['drums', 'moved:later']]);
    expect(edits.clashes(L).fixes).toEqual([]);
  });
});

describe('lighter versions in Pro', () => {
  it('the Lite version plays the same in both views; its row is one per part and sound; Fix on that row writes nothing, on the note writes the mark', () => {
    const c = CASES[2];
    const L = labelled(partsSong('ZX128', c.parts, c.o));
    const simple = clone(L);
    const pro = clone(L);
    c.edit(simple);
    c.edit(pro, PRO);
    expect(frames(pro)).toEqual(frames(simple));
    const found = edits.clashes(pro);
    expect(found.liteRows.length).toBe(1);
    expect(found.liteRows[0].undo).toBe(false);
    expect(found.liteRows[0].clash).toBe(true);
    const before = JSON.stringify(pro);
    expect(edits.fixClash(pro, found.liteRows[0]).notice).toBe('no-fix');
    expect(JSON.stringify(pro)).toBe(before);
    edits.fixClash(pro, found.fixes[0]);
    expect(marks(pro)).toEqual([['tune', 'lite']]);
    expect(frames(pro)).toEqual(frames(simple));
  });
});

describe('a thing no cell can play, typed in Pro, is kept aside as typed', () => {
  const c = CASES[0];
  const proSong = () => {
    const L = labelled(partsSong('ZX128', c.parts, c.o));
    c.edit(L, PRO);
    return L;
  };
  it('the hat that loses the hiss is in the song as typed, with no mark, saved and reopened', () => {
    const L = proSong();
    const aside = L.patterns[0].labels.aside;
    expect(aside.length).toBe(1);
    expect(aside[0].part).toBe('drums');
    expect(aside[0].row).toBe(5);
    expect(aside[0].typed).toBe(true);
    expect(aside[0].silent).toBe(true);
    expect(aside[0].fix).toBe(undefined);
    const back = JSON.parse(JSON.stringify(L));
    expect(core.validateSong(back).errors).toEqual([]);
    expect(c.typed(back)).toBe(true);
    expect(rows(edits.clashes(back))).toEqual([['drums', 'moved', 5]]);
  });
  it('the Bass note a typed kick takes the channel from is not left out', () => {
    const k = CASES[1];
    const L = labelled(partsSong('ZX128', k.parts, k.o));
    k.edit(L, PRO);
    expect(written(L, 'bass').map((n) => [n.row, n.note])).toEqual([[4, 45]]);
    expect(core.validateSong(JSON.parse(JSON.stringify(L))).errors).toEqual([]);
  });
  const broken = (change) => {
    const L = proSong();
    change(L.patterns[0].labels.aside[0]);
    return core.validateSong(L).errors.join(' | ');
  };
  it('validateSong refuses a broken one', () => {
    expect(broken((e) => { e.typed = false; })).toMatch(/must be true when present/);
    expect(broken((e) => { e.fix = 'moved:later'; })).toMatch(/has no fix and no cell plays it/);
    expect(broken((e) => { delete e.typed; })).toMatch(/carries nothing/);
  });
});

describe('the shipped songs and starters show no clash in Pro', () => {
  it('0 clashes when written as labelled blocks [M: one-format.md 4.4: 0 fixes, 0 choices]', () => {
    const G = require('../../helpers/plan-guard.js');
    const songs = G.songs().filter(([id]) => !/^pt3 /.test(id));
    expect(songs.length > 20).toBe(true);
    const counts = songs.map(([id, song]) => {
      const r = edits.clashes(labelled(song));
      return [id, r.fixes.length];
    }).filter((x) => x[1]);
    expect(counts).toEqual([]);
  });
});
