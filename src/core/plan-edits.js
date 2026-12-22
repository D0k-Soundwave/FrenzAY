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
//         | { kind: 'length', rows } (change length; a key held and dragged is a
//           note, then its length: two calls, two Undo steps)
//         | { kind: 'move', row, channel, note } (onto another channel the
//           record's part becomes that channel's home part)
//         | { kind: 'sound', sound (list id) | drum (kit drum: the note becomes
//           a hit) | sample (song instrument, null: taken off) }
//         | { kind: 'volume', volume } | { kind: 'effect', effects }
//         | { kind: 'noise', noise } | { kind: 'envelope', envelope }
//         | { kind: 'ornament', ornament } (on a chord: open 'chord-selector')
//     opts: { lastPart, drum (the instrument column names a kit drum), volume,
//             sample (the instrument carried when typing) }
//   App.core.planEdits.fade(song, patternIndex, sel, from, to) -> result: Fade
//       in or out over the records whose heads are heard in the selection
//   App.core.planEdits.write(song, patternIndex, op | [op], opts) -> result: the
//       rolls' edits (core.partColumns.write's: add, move, length, delete; a
//       move may carry `length`), a list decided on one intent, written once
//     result: { kind: 'labels', notice, landed, becomes, added, removed, changed, status, copies }
//       notice   the status line's short name (as core.partCells.edit's:
//                'delete-rest', 'delete-echo', 'delete-thicken', 'nothing-sounding',
//                'no-home', 'landed', 'not-heard', 'hit-length', 'move-not-head',
//                'sound-not-head', 'hit-sound', 'volume-<role>', 'nothing-sounding';
//                'needs-made-instrument': a field only an instrument takes from
//                its cell, on a note playing a tone sound: nothing written), or null
//       open     'chord-selector' (ornament on a chord), else absent
//       landed   a note typed, moved or lengthened: { part, id (its record), row,
//                channel (where it is heard, or null), typed }
//       becomes  a move onto another channel: the part it now belongs to, or null
//       added, removed, changed  record ids of the block (changed: its cells or
//                record differ, re-planning included)
//       status, copies  core.planCells.place's (a copy made for a position)
// The caller wraps the call in one store.edit, so it is one undo step. Every
// edit takes the one path (run): a cell an edit empties loses its label in the
// same step, and a record left with no cell goes with it (core.labels.writeCell).
//
// Pure: no page.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var core = App.core = App.core || {};

  var clone = function (x) { return JSON.parse(JSON.stringify(x)); };
  var EDITS = ['note', 'off', 'delete', 'length', 'move', 'sound', 'volume', 'effect', 'noise', 'envelope', 'ornament'];
  // A note's own fields beside its sound that no cell holds beside a tone
  // sound (the song check allows a speed and a portamento only): a note
  // holding them plays its sound as an instrument under them, the
  // planner-made instrument (one-format.md 3.1), not written yet.
  var OWN_ONLY = ['toneSlide', 'onOff', 'buzzSlide', 'soundFrom', 'patternFrom', 'baseNoise', 'move', 'moves'];
  var ROLL_EDITS = ['add', 'move', 'length', 'delete'];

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

  // What of a block's intent its cells cannot say yet, as text by thing:
  // a Tune or Bass note holding cells that name no song instrument on its
  // own step, or a note's own field beside its tone sound (OWN_ONLY); a
  // chord or a hit holding cells. An edit that would add one writes nothing.
  function unsaid(song, parts) {
    var out = [];
    Object.keys(parts).forEach(function (part) {
      (parts[part] || []).forEach(function (n) {
        var cells = Array.isArray(n.cells) ? n.cells : null;
        var e = n.sound !== undefined ? core.listEntryOf(song, n.sound) : null;
        var inst = (cells && cells[0] && cells[0].at === 0 && core.cellInstrument(song, cells[0]) !== undefined) || (e && e.kind === 'instrument');
        var bad = part === 'tune' || part === 'bass' ? (cells && !inst) || (!inst && OWN_ONLY.some(function (k) { return n[k] !== undefined; })) : !!cells;
        if (bad) out.push(part + ':' + n.row);
      });
    });
    return out;
  }

  // The one path every edit takes: `decide(scratch)` makes the edit on the
  // block's intent held as parts in a copy of the song (core.partCells'
  // rules) and gives each step's result; the block is then written again
  // from that intent at every position it plays, every record keeping its
  // id. Every cell is written through core.labels.writeCell
  // (core.planCells.write), so a cell an edit empties loses its label in
  // the same step and a record left with no cell goes with it (FMT-030).
  function run(song, pi, decide) {
    if (!isLabelled(song, pi)) throw new Error('not a labelled block: ' + pi);
    var x = scratchOf(song, pi);
    var had = unsaid(song, x.song.patterns[pi].parts);
    var steps = decide(x.song);
    var last = function (f) { for (var i = steps.length - 1; i >= 0; i--) if (steps[i][f]) return steps[i][f]; return null; };
    var out = { kind: 'labels', notice: last('notice'), landed: null, becomes: last('becomes'), added: [], removed: [], changed: [], status: null, copies: [] };
    // Nothing changed (a rest piece, an echo or a thicken layer; nothing
    // sounding; a hit's length): nothing is written.
    var open = last('open');
    if (open) out.open = open;
    if (!steps.some(function (r) { return r.changed.length; })) return out;
    // What the cells cannot say yet (a tone sound's note given cells or a
    // field only an instrument takes from its cell): nothing is written, and
    // the status line names it, until the planner-made instrument is built.
    // Counted, so an edit of a thing already unsaid (an imported note's own move) still writes.
    if (unsaid(song, x.song.patterns[pi].parts).length > had.length) { out.notice = 'needs-made-instrument'; return out; }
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
    var after = recordTexts(song.patterns[pi]);
    Object.keys(after).forEach(function (id) {
      if (!Object.prototype.hasOwnProperty.call(was, id)) out.added.push(id);
      else if (was[id] !== after[id]) out.changed.push(id);
    });
    Object.keys(was).forEach(function (id) { if (!Object.prototype.hasOwnProperty.call(after, id)) out.removed.push(id); });
    var l = last('landed');
    if (l) {
      var lab = l.channel === null ? null : core.labels.labelAt(song.patterns[pi], { address: core.songChips.addressOf(l.channel), column: 0, row: l.row });
      out.landed = { part: l.part, id: lab ? lab.id : null, row: l.row, channel: l.channel, typed: l.typed };
    }
    return out;
  }

  function edit(song, pi, where, e, opts) {
    if (!isLabelled(song, pi)) throw new Error('not a labelled block: ' + pi);
    if (!e || EDITS.indexOf(e.kind) === -1) throw new Error('no such edit on a labelled block: ' + (e && e.kind));
    return run(song, pi, function (s) { return [core.partCells.edit(s, pi, where, e, opts || {})]; });
  }

  // Fade in or out (one-format.md 5.1): the loudness stepped from `from` to
  // `to` over the records whose heads are heard in the selection (sel: {
  // rows: [first, last], channels: [first, last] }), as on a block of parts
  // (core.partCells.fade). One call, one Undo step.
  function fade(song, pi, sel, from, to) {
    return run(song, pi, function (s) { return [core.partCells.fade(s, pi, sel, from, to)]; });
  }

  // The rolls' edits (Pro piano roll, Timeline roll: draw, drag, change
  // length, nudge, a block moved), a list in the order the roll makes them
  // (core.partColumns.write's edits), decided one after another on the one
  // intent and written once: one call, one Undo step. A move that also
  // changes the note's length carries `length`, set after the move on the
  // channel it landed on, as the roll does for a block of parts.
  function write(song, pi, ops, opts) {
    if (!isLabelled(song, pi)) throw new Error('not a labelled block: ' + pi);
    var list = Array.isArray(ops) ? ops : [ops];
    list.forEach(function (op) { if (!op || ROLL_EDITS.indexOf(op.kind) === -1) throw new Error('no such roll edit on a labelled block: ' + (op && op.kind)); });
    var o = opts || {};
    return run(song, pi, function (s) {
      var steps = [];
      list.forEach(function (op) {
        var r = core.partColumns.write(s, pi, op, o);
        steps.push(r);
        if (op.kind === 'move' && op.length) {
          var ch = r.landed && r.landed.channel !== null ? r.landed.channel : op.to.channel;
          steps.push(core.partColumns.write(s, pi, { kind: 'length', channel: ch, row: op.to.row, length: op.length }, o));
        }
      });
      return steps;
    });
  }

  core.planEdits = Object.freeze({ isLabelled: isLabelled, edit: edit, write: write, fade: fade });
})();
