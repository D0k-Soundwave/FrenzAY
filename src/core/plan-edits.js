// SPDX-License-Identifier: GPL-3.0-or-later
// Pro's edits on a labelled block (UIX-026; one-format.md 5.1 and 5.3;
// docs/design/every-view.md 3.2 and 3.3; docs/02-architecture.md, "Pro's
// edits on a labelled block"): an edit on a block written as labelled cells
// changes the written intent (the record and the cells of the note named),
// plans the block again and writes its labelled cells again, at every order
// position it plays (core.planCells.place: a position that needs other cells
// gets the shared copy). The decisions are the ones a block of parts takes
// (core.partCells.edit: which part a new note goes to, how a chord moves,
// how lengths change), made on the block's intent read in the shape of a
// block of parts (core.planCells.intent) in a copy of the song, so there is
// one set of rules for both kinds of block. The block keeps no parts: its
// cells and labels are written again by core.planCells.write, every record
// keeping its id. Nothing live calls this yet: every song users open is
// still a song of parts and plays by the parts path (until the switch-over).
//
//   App.core.planEdits.isLabelled(song, patternIndex) -> whether the block is a
//       labelled block (labels, no parts): the block these edits are for
//   App.core.planEdits.edit(song, patternIndex, { channel, row }, edit, opts) -> result
//     edit: { kind: 'note', note } (type a note) | { kind: 'off' } (rest or
//           note off) | { kind: 'delete', note? } (note: Shift, one chord note)
//     opts: { lastPart, drum (the instrument column names a kit drum), volume }
//     result: { kind: 'labels', notice, landed, added, removed, changed, status, copies }
//       notice   the status line's short name (as core.partCells.edit's:
//                'delete-rest', 'delete-echo', 'delete-thicken', 'nothing-sounding',
//                'no-home', 'landed', 'not-heard'), or null
//       landed   a note typed: { part, id (its record), row, channel (where it is
//                heard, or null), typed }
//       added, removed, changed  record ids of the block (changed: its cells or
//                record differ, re-planning included)
//       status, copies  core.planCells.place's (a copy made for a position)
// The caller wraps the call in one store.edit, so it is one undo step.
//
// Pure: no page.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var core = App.core = App.core || {};

  var clone = function (x) { return JSON.parse(JSON.stringify(x)); };
  var EDITS = ['note', 'off', 'delete'];

  function isLabelled(song, pi) {
    var p = song && song.patterns ? song.patterns[pi] : null;
    return !!p && !core.hasPartNotes(p) && !!p.labels;
  }

  // Each record of the block with what it holds (record, chord entry and
  // labelled cells), as text: { id: text }.
  function recordTexts(pattern) {
    var out = {};
    var got = core.planCells.recordsOf(pattern).records;
    Object.keys(got).forEach(function (id) {
      var chords = (pattern.labels && pattern.labels.chords || []).filter(function (c) { return c.id === id; });
      out[id] = JSON.stringify([got[id].record, chords, got[id].cells.map(function (x) { return [x.address, x.column, x.row, x.role, x.cell]; })]);
    });
    return out;
  }

  // The song's copy in which the block holds its intent as parts (labels and
  // cells kept, as a block of parts keeps its tempo cells), and the record id
  // of each written thing by the thing itself.
  function scratchOf(song, pi) {
    var made = core.planCells.intent(song, pi);
    var s = {};
    Object.keys(song).forEach(function (k) { s[k] = song[k]; });
    s.patterns = song.patterns.slice();
    s.patterns[pi] = clone(song.patterns[pi]);
    s.patterns[pi].parts = made.parts;
    var ids = new Map();
    Object.keys(made.parts).forEach(function (part) { made.parts[part].forEach(function (x, i) { if (made.ids[part][i]) ids.set(x, made.ids[part][i]); }); });
    return { song: s, ids: ids };
  }

  function edit(song, pi, where, e, opts) {
    if (!isLabelled(song, pi)) throw new Error('not a labelled block: ' + pi);
    if (!e || EDITS.indexOf(e.kind) === -1) throw new Error('no such edit on a labelled block: ' + (e && e.kind));
    // A carried instrument (opts.sample) is the sound edit's (a cell's
    // `sample`), not typing's: a note typed here names its part's sound.
    var o = {};
    Object.keys(opts || {}).forEach(function (k) { if (k !== 'sample') o[k] = opts[k]; });
    var x = scratchOf(song, pi);
    var r = core.partCells.edit(x.song, pi, where, e, o);
    var out = { kind: 'labels', notice: r.notice, landed: null, added: [], removed: [], changed: [], status: null, copies: [] };
    // Nothing changed (a rest piece, an echo or a thicken layer; nothing
    // sounding): nothing is written.
    if (!r.changed.length) return out;
    var parts = x.song.patterns[pi].parts;
    var given = { parts: {}, ids: {} };
    Object.keys(parts).forEach(function (part) {
      if (!parts[part].length) return;
      given.parts[part] = parts[part];
      given.ids[part] = parts[part].map(function (t) { return x.ids.get(t) || null; });
    });
    var was = recordTexts(song.patterns[pi]);
    var write = function (s, at, ctx) { return core.planCells.writtenAt(s, at, ctx, given); };
    var contexts = core.planCells.contextsOf(song, [pi].concat(core.planCells.copiesOf(song, pi)));
    if (contexts.length) {
      var placed = core.planCells.place(song, pi, { contexts: contexts, write: write });
      out.status = placed.status;
      out.copies = placed.copies;
    } else {
      // A block no order position plays is written at the song's pace.
      var own = song.patterns[pi];
      var p = write(song, pi, { pace: core.songPace(song), before: null });
      if (own.name !== undefined) p.name = own.name;
      song.patterns[pi] = p;
    }
    var now = recordTexts(song.patterns[pi]);
    Object.keys(now).forEach(function (id) {
      if (!Object.prototype.hasOwnProperty.call(was, id)) out.added.push(id);
      else if (was[id] !== now[id]) out.changed.push(id);
    });
    Object.keys(was).forEach(function (id) { if (!Object.prototype.hasOwnProperty.call(now, id)) out.removed.push(id); });
    if (r.landed) {
      var lab = r.landed.channel === null ? null : core.labels.labelAt(song.patterns[pi], { address: core.songChips.addressOf(r.landed.channel), column: 0, row: r.landed.row });
      out.landed = { part: r.landed.part, id: lab ? lab.id : null, row: r.landed.row, channel: r.landed.channel, typed: r.landed.typed };
    }
    return out;
  }

  core.planEdits = Object.freeze({ isLabelled: isLabelled, edit: edit });
})();
