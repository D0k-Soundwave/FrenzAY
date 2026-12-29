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
//   App.core.planEdits.asParts(song, patternIndex) -> a copy of the song whose
//       labelled block holds its intent as parts (never stored), and
//   App.core.planEdits.suggest(song, patternIndex, fix, suggestion) -> result: a
//       suggestion of Needs your choice (App.allocator.writtenFixes' row) as
//       a new edit, the fixes group loaded
//   App.core.planEdits.keep(song, patternIndex, which, rule) / letFix(song,
//       patternIndex, which) -> result: Keep as written and Let the app fix
//       it (BGN-011) on what `which` names (picks, below: a note, chord,
//       arpeggio or hit; a selection; a part; a channel; the block; pi null:
//       every labelled block), one Undo step; undoFix(song, fix) -> result:
//       Undo on a row of the fix list (the thing kept against the fix's
//       kind); kept(song) -> every kept thing with its rules, for the screens;
//       keptArea(song, patternIndex, { part, id?, row }) -> whether a thing
//       just added sits inside a kept area
//   App.core.planEdits.inputOf(copy, patternIndex) -> the planner input these
//       edits plan it from: what the room maps ask (UIX-037); madeOf(copy,
//       patternIndex) -> that input with its written names and step starts
//   App.core.planEdits.turnsSaid(copy, patternIndex, made, plan, row) -> whether
//       the chord on that step, planned as `plan`, plays in turn as its cells
//       say it (FMT-038), asked of the writer without writing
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
//   Block operations (sel: { rows: [first, last], channels: [first, last] }):
//   App.core.planEdits.copy(song, patternIndex, sel) -> clip: the cells as
//       stored and the labels they carry, with each note's part and record
//   App.core.planEdits.paste(song, patternIndex, { channel, row }, clip, { magic }) -> result
//       (a labelled clip into a tracker block: core.partCells.paste, no labels)
//   App.core.planEdits.insertRow / deleteRow(song, patternIndex, row, channel?) -> result
//       (no channel: the whole row; the chord list stays: 'chords-stay')
//   App.core.planEdits.transpose(song, patternIndex, sel, semitones) -> result
//   App.core.planEdits.interpolate(song, patternIndex, sel, 'volume' | 'effect') -> result
//   App.core.planEdits.onParts(song, decide) -> result: the Chords stage's,
//       Fill for me's and the drum grid's actions, decided by ui.chordModel's
//       and ui.drumModel's rules on every labelled block's intent (below)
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
  // The field a pasted thing carries its new record id in, in the copy of
  // the song the edit is decided in only (never stored, never written).
  var PASTED = 'pastedRecord';
  var isSpeed = function (f) { return !!f && f.type === 'speed'; };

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
    return { song: s, ids: ids, made: made };
  }

  // ---- which view made the edit (answers.md Q2; clash-fixes.md 4; D0k,
  // 23 December 2026: a Pro edit on a tool-written block writes the note as
  // typed, the planner re-places only its own notes around it, never the
  // user's, and any clash left is shown, not fixed) --------------------
  // opts.view: 'simple' (the default: the gentlest fix written with the
  // edit) or 'pro' (what the edit leaves is written as typed: a thing that
  // carried no fix, or that the edit changed, is held (App.allocator's
  // held) and gets none; one the edit left as it was keeps its fix, worked
  // out again). Nothing of the view is stored: the song is what plays in
  // both views.
  var VIEWS = ['simple', 'pro'];
  function viewOf(opts) {
    var v = opts && opts.view !== undefined ? opts.view : 'simple';
    if (VIEWS.indexOf(v) === -1) throw new Error('no such view: ' + v);
    return v;
  }
  var chordText = function (list, row) { return JSON.stringify((list || []).filter(function (n) { return n.row === row; }).map(heldText)); };
  // The things of block pattern (its intent `it`, intent()'s shape) that
  // carry a fix, each as written: { ids: { id: text }, marks: { id: mark },
  // chords: { step: text }, chordMarks: { step: mark } }.
  function fixedOf(pattern, it) {
    var L = pattern.labels || {};
    var notes = L.notes || {};
    var aside = {};
    (L.aside || []).forEach(function (e) { aside[e.id] = e; });
    var out = { ids: {}, marks: {}, chords: {}, chordMarks: {} };
    ['tune', 'bass', 'drums'].forEach(function (part) {
      (it.parts[part] || []).forEach(function (t, i) {
        var id = it.ids[part] ? it.ids[part][i] : null;
        var rec = !id ? null : Object.prototype.hasOwnProperty.call(notes, id) ? notes[id] : aside[id] || null;
        if (!rec || rec.fix === undefined) return;
        out.ids[id] = heldText(t);
        out.marks[id] = rec.fix;
      });
    });
    (L.chords || []).forEach(function (c) {
      if (c.fix === undefined) return;
      out.chords[c.row] = chordText(it.parts.chords, c.row);
      out.chordMarks[c.row] = c.fix;
    });
    return out;
  }
  // What a Pro edit writes as typed (writtenAt's hold): every thing of
  // `given` but one that carried a fix (fixedOf) and is as it was, and but
  // `release` ({ part, id?, row, drum? }: Fix on a clash, the thing let be fixed).
  function holdOf(fixed, given, release) {
    var hold = {};
    var rel = release || null;
    var released = function (part, id, t) {
      if (!rel || rel.part !== part) return false;
      if (part === 'chords') return rel.row === t.row;
      return rel.id ? rel.id === id : rel.row === t.row && (rel.drum === undefined || rel.drum === t.drum);
    };
    ['tune', 'bass', 'drums'].forEach(function (part) {
      (given.parts[part] || []).forEach(function (t, i) {
        var id = given.ids[part] ? given.ids[part][i] : null;
        if (released(part, id, t)) return;
        if (id && Object.prototype.hasOwnProperty.call(fixed.ids, id) && fixed.ids[id] === heldText(t)) return;
        hold[part + ':' + i] = true;
      });
    });
    var rows = [];
    (given.parts.chords || []).forEach(function (n) { if (rows.indexOf(n.row) === -1) rows.push(n.row); });
    rows.forEach(function (r) {
      if (released('chords', null, { row: r })) return;
      if (Object.prototype.hasOwnProperty.call(fixed.chords, r) && fixed.chords[r] === chordText(given.parts.chords, r)) return;
      hold['chords:r' + r] = true;
    });
    return hold;
  }
  // A fix the user takes by editing the thing becomes an ordinary edit
  // (clash-fixes.md 4): in Pro the things a fix moved or cut short are
  // edited as they play (their written step or length made the fixed one)
  // and written so, their fix cleared; the ones the edit leaves as they
  // were are put back as written and keep their fix. asPlayed(parts, ids,
  // fixed, rows) makes each fixed thing its played form in place ->
  // Map(thing -> { written, played }); asWritten(map) puts back those the
  // edit left as they were.
  function asPlayed(parts, ids, fixed, rows) {
    var out = new Map();
    var note = function (t, set) {
      var written = clone(t);
      set(t);
      out.set(t, { written: written, played: heldText(t) });
    };
    ['tune', 'bass', 'drums'].forEach(function (part) {
      (parts[part] || []).forEach(function (t) {
        var id = ids.get(t);
        var m = id && Object.prototype.hasOwnProperty.call(fixed.marks, id) ? core.labels.fixOf(fixed.marks[id]) : null;
        if (m && m.kind === 'moved') note(t, function (x) { x.row += m.direction === 'later' ? 1 : -1; });
        else if (m && m.kind === 'shortened' && part !== 'drums') note(t, function (x) { x.length = Math.max(1, Math.min(x.length, rows - x.row) - m.steps); });
      });
    });
    Object.keys(fixed.chordMarks).forEach(function (r) {
      var m = core.labels.fixOf(fixed.chordMarks[r]);
      if (!m || m.kind !== 'shortened') return;
      var row = Number(r);
      var notes = (parts.chords || []).filter(function (n) { return n.row === row; });
      var end = row;
      notes.forEach(function (n) { end = Math.max(end, n.row + n.length); });
      var left = Math.max(1, Math.min(end, rows) - row - m.steps);
      notes.forEach(function (n) { note(n, function (x) { x.length = Math.max(1, Math.min(x.length, left)); }); });
    });
    return out;
  }
  function asWritten(map) {
    map.forEach(function (v, t) {
      if (heldText(t) !== v.played) return;
      var keep = t.keep;
      Object.keys(t).forEach(function (k) { delete t[k]; });
      Object.assign(t, clone(v.written));
      if (keep === undefined) delete t.keep; else t.keep = keep;
    });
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
  // `prepare(song)`, where given, changes the block's own cells before it is
  // written again (the tempo cells a whole-row edit or a paste moves or
  // writes, with the labels of the cells it moves: core.labels.move).
  // opts: { view (viewOf), release (holdOf's: Fix on a clash) }.
  function run(song, pi, decide, prepare, opts) {
    if (!isLabelled(song, pi)) throw new Error('not a labelled block: ' + pi);
    var pro = viewOf(opts) === 'pro';
    var x = scratchOf(song, pi);
    var had = unsaid(song, x.song.patterns[pi].parts);
    var fixed = pro ? fixedOf(song.patterns[pi], x.made) : null;
    var played = pro ? asPlayed(x.song.patterns[pi].parts, x.ids, fixed, x.song.patterns[pi].rows) : null;
    var wasKept = keptBefore(x.song.patterns[pi].parts);
    var steps = decide(x.song, x.ids);
    keptAfter(x.song.patterns[pi].parts, wasKept);
    if (played) asWritten(played);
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
      // A pasted thing carries the record id it was given (PASTED), kept
      // by the writer, and is written without it.
      given.ids[part] = parts[part].map(function (t) { return x.ids.get(t) || (typeof t[PASTED] === 'string' ? t[PASTED] : null); });
      given.parts[part] = parts[part].map(function (t) {
        if (t[PASTED] === undefined) return t;
        var c = clone(t);
        delete c[PASTED];
        return c;
      });
    });
    if (pro) given.hold = holdOf(fixed, given, opts.release);
    var was = recordTexts(song.patterns[pi]);
    if (prepare) prepare(song);
    var placed = writeBlock(song, pi, given, null);
    out.status = placed.status;
    out.copies = placed.copies;
    recordsChanged(was, recordTexts(song.patterns[pi]), out);
    var l = last('landed');
    if (l) {
      var lab = l.channel === null ? null : core.labels.labelAt(song.patterns[pi], { address: core.songChips.addressOf(l.channel), column: 0, row: l.row });
      out.landed = { part: l.part, id: lab ? lab.id : null, row: l.row, channel: l.channel, typed: l.typed };
    }
    return out;
  }

  // ---- Keep as written (BGN-011; D0k, 19 December 2026) -------------------------------
  // A thing's `keep` (the rules it is kept against) goes with the thing
  // while an edit leaves it as it was, and is cleared by an edit of it: a
  // thing that, apart from its keep, is not one of the kept things as they
  // were before the edit is not kept. The same thing (object) left as it
  // was keeps what the edit set (Keep as written and Let the app fix it set
  // only the keep); a thing made again (a decision that makes its lists
  // again) keeps the keep of the kept thing it equals.
  // keptBefore(parts) -> { texts: Map(thing -> text), kept: { part: [[text,
  // keep]] } }; keptAfter(parts, before) sets or clears each thing's keep.
  var heldText = function (t) { var c = {}; Object.keys(t).forEach(function (k) { if (k !== 'keep') c[k] = t[k]; }); return JSON.stringify(c); };
  function keptBefore(parts) {
    var out = { texts: new Map(), kept: {} };
    Object.keys(parts || {}).forEach(function (part) {
      (parts[part] || []).forEach(function (t) {
        out.texts.set(t, heldText(t));
        if (Array.isArray(t.keep)) (out.kept[part] = out.kept[part] || []).push([heldText(t), t.keep.slice()]);
      });
    });
    return out;
  }
  function keptAfter(parts, before) {
    Object.keys(parts || {}).forEach(function (part) {
      var left = (before.kept[part] || []).slice();
      (parts[part] || []).forEach(function (t) {
        var text = heldText(t);
        if (before.texts.has(t)) {
          if (before.texts.get(t) !== text) delete t.keep;
          return;
        }
        var i = left.findIndex(function (k) { return k[0] === text; });
        if (i < 0) { delete t.keep; return; }
        t.keep = left[i][1].slice();
        left.splice(i, 1);
      });
    });
  }

  // Where each written thing of block pi is heard first: { id: channel },
  // the channel of its head cell (a chord's or a hit's own cell).
  function headChannels(song, pi) {
    var out = {};
    var got = core.planCells.recordsOf(song.patterns[pi]).records;
    Object.keys(got).forEach(function (id) {
      var c = got[id].cells.filter(function (x) { return x.column === 0 && x.role !== 'rest'; })[0];
      if (c) out[id] = core.songChips.indexOfAddress(c.address);
    });
    return out;
  }
  // Whether a written thing (t of `part`, its record id or null) is one
  // `which` names:
  //   { things: [{ part, id?, row?, drum? }] }  one note, chord, arpeggio (a
  //       chord played in turn) or drum hit: a chord by its step, else by its
  //       record id, a thing with none by its part and step (and drum)
  //   { sel: { rows: [first, last], channels: [first, last] } }  a selection:
  //       the things whose first step is in its rows and heard first on its
  //       channels (a thing no cell plays: by its step alone)
  //   { part }  a part (Simple); { channel }  a channel (Pro); { all: true }  the block
  function picks(which, part, t, id, heads) {
    if (which.all) return true;
    if (which.part !== undefined) return part === which.part;
    var ch = id !== null && Object.prototype.hasOwnProperty.call(heads, id) ? heads[id] : null;
    if (which.channel !== undefined) return ch === which.channel;
    if (which.sel) {
      var r = which.sel.rows;
      var c = which.sel.channels;
      return t.row >= r[0] && t.row <= r[1] && (ch === null || (ch >= c[0] && ch <= c[1]));
    }
    return (which.things || []).some(function (w) {
      if (w.part !== part) return false;
      if (part === 'chords') return w.row === t.row;
      if (w.id) return w.id === id;
      return w.row === t.row && (w.drum === undefined || w.drum === t.drum);
    });
  }
  // The keep marks of the things `which` names in block pi (or in every
  // labelled block that is no planner's copy, pi null) set by mark(t): one
  // call, one Undo step; the block written again, its fixes worked out
  // again (a kept thing is never fixed; one let go is fixed by this writing).
  function keeping(song, pi, which, mark, opts) {
    var blocks = pi === null || pi === undefined ? song.patterns.map(function (p, i) { return i; }).filter(function (i) { return isLabelled(song, i) && song.patterns[i].labels.copyOf === undefined; }) : [pi];
    var out = { kind: 'labels', notice: null, landed: null, becomes: null, added: [], removed: [], changed: [], status: null, copies: [], blocks: [] };
    blocks.forEach(function (b) {
      var heads = headChannels(song, b);
      var r = run(song, b, function (s, ids) {
        var parts = s.patterns[b].parts;
        var changed = [];
        Object.keys(parts).forEach(function (part) {
          parts[part].forEach(function (t) {
            var id = ids.get(t) || null;
            if (!picks(which, part, t, id, heads)) return;
            var was = JSON.stringify(t.keep);
            mark(t);
            if (JSON.stringify(t.keep) !== was) changed.push(id || part + ':' + t.row);
          });
        });
        return [{ changed: changed }];
      }, null, opts);
      if (!r.changed.length && !r.added.length && !r.removed.length) return;
      out.blocks.push(b);
      ['added', 'removed', 'changed', 'copies'].forEach(function (k) { out[k] = out[k].concat(r[k]); });
      if (r.status) out.status = r.status;
    });
    return out;
  }
  // Keep as written (rule: the rule it is kept against, core.labels.KEEP;
  // 'written' from the menu): added to each thing's list.
  function keep(song, pi, which, rule, opts) {
    var r = rule || 'written';
    if (core.labels.KEEP.indexOf(r) === -1) throw new Error('no such rule to keep against: ' + r);
    return keeping(song, pi, which, function (t) {
      var list = Array.isArray(t.keep) ? t.keep.slice() : [];
      if (list.indexOf(r) === -1) list.push(r);
      t.keep = list;
    }, opts);
  }
  // Let the app fix it: the keep marks taken off; the planner may fix them again.
  function letFix(song, pi, which, opts) {
    return keeping(song, pi, which, function (t) { delete t.keep; }, opts);
  }
  // Undo on a row of the fix list (App.allocator.writtenFixes'): the thing
  // put back as written and kept against the fix's kind (BGN-011, D0k 17
  // December 2026), a new edit, one Undo step. A row with no Undo (a
  // lighter version, a choice) writes nothing: notice 'no-undo'.
  function undoFix(song, fix, opts) {
    if (!fix || fix.undo !== true) return { kind: 'labels', notice: 'no-undo', landed: null, becomes: null, added: [], removed: [], changed: [], status: null, copies: [], blocks: [] };
    var thing = { part: fix.part, row: fix.row };
    if (fix.part !== 'chords' && fix.id) thing.id = fix.id;
    if (fix.part === 'drums' && !fix.id) thing.drum = fix.drum;
    return keep(song, fix.pattern, { things: [thing] }, fix.kind, opts);
  }
  // Every kept thing of the song's labelled blocks (no planner's copy), for
  // the screens and Check my song's list (D0k, 18 December 2026): [{ pattern, part, id
  // (null where it has none), row, rules, note?, drum? }] in block order.
  function kept(song) {
    var out = [];
    song.patterns.forEach(function (p, pi) {
      if (!isLabelled(song, pi) || p.labels.copyOf !== undefined) return;
      var it = core.planCells.intent(song, pi);
      var chords = {};
      Object.keys(it.parts).forEach(function (part) {
        it.parts[part].forEach(function (t, i) {
          if (!Array.isArray(t.keep)) return;
          if (part === 'chords') {
            if (chords[t.row]) return;
            var notes = it.parts.chords.filter(function (n) { return n.row === t.row; });
            if (!notes.every(function (n) { return Array.isArray(n.keep); })) return;
            chords[t.row] = true;
          }
          var x = { pattern: pi, part: part, id: it.ids[part][i] || null, row: t.row, rules: t.keep.slice() };
          if (t.note !== undefined && part !== 'chords') x.note = t.note;
          if (t.drum !== undefined) x.drum = t.drum;
          out.push(x);
        });
      });
    });
    return out;
  }
  // Whether a thing just added (its part and record id, or its step) sits
  // inside a kept area (BGN-011, D0k 23 December 2026: the area is worked
  // out from the kept things around it, nothing stored): the nearest thing
  // of its part before it and the nearest after it are both kept.
  // -> { inside, rules (the rules both are kept against; 'written' where none
  // is shared) }
  function keptArea(song, pi, thing) {
    var it = core.planCells.intent(song, pi);
    var list = (it.parts[thing.part] || []).map(function (t, i) { return { t: t, id: it.ids[thing.part][i] }; });
    var mine = list.filter(function (x) { return thing.id ? x.id === thing.id : x.t.row === thing.row; })[0];
    var row = mine ? mine.t.row : thing.row;
    var others = list.filter(function (x) { return x !== mine && (thing.part !== 'chords' || x.t.row !== row); });
    var before = others.filter(function (x) { return x.t.row < row; }).sort(function (a, b) { return b.t.row - a.t.row; })[0];
    var after = others.filter(function (x) { return x.t.row > row; }).sort(function (a, b) { return a.t.row - b.t.row; })[0];
    if (!before || !after || !Array.isArray(before.t.keep) || !Array.isArray(after.t.keep)) return { inside: false, rules: [] };
    var both = before.t.keep.filter(function (k) { return after.t.keep.indexOf(k) !== -1; });
    return { inside: true, rules: both.length ? both : ['written'] };
  }

  // The records added, changed and removed between two recordTexts, into
  // out.added, out.changed and out.removed.
  function recordsChanged(was, after, out) {
    Object.keys(after).forEach(function (id) {
      if (!Object.prototype.hasOwnProperty.call(was, id)) out.added.push(id);
      else if (was[id] !== after[id]) out.changed.push(id);
    });
    Object.keys(was).forEach(function (id) { if (!Object.prototype.hasOwnProperty.call(after, id)) out.removed.push(id); });
  }

  // Block pi written again from `given` (an intent, core.planCells.intent's
  // shape, every record keeping its id) at every position it or its copies
  // play (core.planCells.place), from the order's paces `paces` where given
  // (core.positionPaces, walked once for an edit that writes many blocks),
  // else walked now; a block no position plays is written at the song's
  // pace. The one write every edit of a labelled block ends with.
  // -> { status, copies, removed } (core.planCells.place's)
  function writeBlock(song, pi, given, paces) {
    var write = function (s, at, ctx) { return core.planCells.writtenAt(s, at, ctx, given); };
    var contexts = core.planCells.contextsOf(song, [pi].concat(core.planCells.copiesOf(song, pi)), paces || null);
    if (contexts.length) {
      var placed = core.planCells.place(song, pi, { contexts: contexts, write: write });
      return { status: placed.status, copies: placed.copies, removed: placed.removed };
    }
    // The ornaments the writing adds and leaves unnamed go, as core.planCells.place takes them.
    var own = song.patterns[pi];
    var listLength = song.ornaments.length;
    var p = write(song, pi, { pace: core.songPace(song), before: null });
    if (own.name !== undefined) p.name = own.name;
    song.patterns[pi] = p;
    core.planCells.tidyOrnaments(song, listLength);
    return { status: null, copies: [], removed: [] };
  }

  function edit(song, pi, where, e, opts) {
    if (!isLabelled(song, pi)) throw new Error('not a labelled block: ' + pi);
    if (!e || EDITS.indexOf(e.kind) === -1) throw new Error('no such edit on a labelled block: ' + (e && e.kind));
    return run(song, pi, function (s) { return [core.partCells.edit(s, pi, where, e, opts || {})]; }, null, opts);
  }

  // Fade in or out (one-format.md 5.1): the loudness stepped from `from` to
  // `to` over the records whose heads are heard in the selection (sel: {
  // rows: [first, last], channels: [first, last] }), as on a block of parts
  // (core.partCells.fade). One call, one Undo step.
  function fade(song, pi, sel, from, to, opts) {
    return run(song, pi, function (s) { return [core.partCells.fade(s, pi, sel, from, to)]; }, null, opts);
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
    }, null, o);
  }

  // ---- block operations (one-format.md 5.1; every-view.md 3.3) ----------
  // sel: { rows: [first, last], channels: [first, last] }, as core.partCells'.

  // Copy (one-format.md 5.1): the cells as stored and the labels they carry,
  // with the notes form a paste into a labelled block or a block of parts
  // takes (core.partCells.copy's on the block's intent: each note with its
  // part, and the record it is). Changes nothing.
  //   -> { kind: 'labels', from: 'labels', cells: [channel][row], notes: [{ part,
  //        channel, note, record? }], tempo: [{ channel, row, effects }],
  //        labels: { cells: { '<channel>.<row>': { id, role } }, notes: { id: record }, chords? } }
  //   (channels and rows from the selection's first)
  function copy(song, pi, sel) {
    if (!isLabelled(song, pi)) throw new Error('not a labelled block: ' + pi);
    var p = song.patterns[pi];
    var x = scratchOf(song, pi);
    var made = core.partCells.copy(x.song, pi, sel);
    var parts = x.song.patterns[pi].parts;
    var thingKey = function (part, n) { return part + ':' + n.row + ':' + (part === 'drums' ? n.drum : n.note); };
    var idOf = {};
    Object.keys(parts).forEach(function (part) { parts[part].forEach(function (t) { var id = x.ids.get(t); if (id) idOf[thingKey(part, t)] = id; }); });
    var notes = made.notes.map(function (y) {
      var at = Object.assign({}, y.note, { row: y.note.row + sel.rows[0] });
      var id = idOf[thingKey(y.part, at)];
      return id ? { part: y.part, channel: y.channel, note: y.note, record: id } : y;
    });
    var cells = [];
    var tempo = [];
    var labels = { cells: {}, notes: {} };
    for (var c = sel.channels[0]; c <= sel.channels[1]; c++) {
      var list = core.songChips.cellsOfChannel(p, c);
      var address = core.songChips.addressOf(c);
      var col = [];
      for (var r = sel.rows[0]; r <= sel.rows[1]; r++) {
        col.push(list[r] ? clone(list[r]) : null);
        var sp = list[r] && Array.isArray(list[r].effects) ? list[r].effects.filter(isSpeed) : [];
        if (sp.length) tempo.push({ channel: c - sel.channels[0], row: r - sel.rows[0], effects: clone(sp) });
        var lab = core.labels.labelAt(p, { address: address, column: 0, row: r });
        if (!lab) continue;
        labels.cells[(c - sel.channels[0]) + '.' + (r - sel.rows[0])] = { id: lab.id, role: lab.role };
        labels.notes[lab.id] = clone(p.labels.notes[lab.id]);
      }
      cells.push(col);
    }
    var chords = (p.labels.chords || []).filter(function (e) { return e.row >= sel.rows[0] && e.row <= sel.rows[1]; }).map(function (e) {
      var out = clone(e);
      out.row -= sel.rows[0];
      return out;
    });
    if (chords.length) labels.chords = chords;
    return { kind: 'labels', from: 'labels', cells: cells, notes: notes, tempo: tempo, labels: labels };
  }

  // Paste into a labelled block (one-format.md 5.1): the clip's notes go to
  // their own parts where it was copied from a labelled block or a block of
  // parts, else to the home part of the channel each lands on (core.partCells.paste's
  // rules on the block's intent, magic paste keeping the notes already there,
  // opts.magic); a copied record is given a new id (core.labels.ownIds); the
  // clip's tempo cells are written on the channel each lands on; the block's
  // cells are written again by the plan. Pasted into a tracker block, a
  // clip is core.partCells.paste's: the cells as stored, no labels.
  function paste(song, pi, where, clip, opts) {
    if (!isLabelled(song, pi)) throw new Error('not a labelled block: ' + pi);
    var fresh = {};
    var copied = clip.labels && clip.labels.notes ? Object.keys(clip.labels.notes) : [];
    if (copied.length) {
      var holder = { labels: { cells: clone(clip.labels.cells || {}), notes: clone(clip.labels.notes) } };
      core.labels.ownIds(song, holder);
      var now = Object.keys(holder.labels.notes);
      copied.forEach(function (id, i) { fresh[id] = now[i]; });
    }
    var notes = (clip.notes || []).map(function (y) {
      var n = clone(y.note);
      if (y.record && fresh[y.record]) n[PASTED] = fresh[y.record];
      return { part: y.part, channel: y.channel, note: n };
    });
    var shaped = { kind: clip.kind, from: clip.from === 'cells' ? 'cells' : 'parts', cells: clip.cells, notes: notes, tempo: clip.tempo || [] };
    return run(song, pi, function (s) { return [core.partCells.paste(s, pi, where, shaped, opts || {})]; }, function (s) {
      var p = s.patterns[pi];
      // The tempo the clip's cells held, as a block of parts takes it (a written cell keeps it).
      shaped.tempo.forEach(function (t) {
        var r = where.row + t.row;
        var ch = Math.min(2, where.channel + t.channel);
        if (r >= p.rows) return;
        var list = core.songChips.cellsOfChannel(p, ch);
        var cell = list[r] ? clone(list[r]) : {};
        cell.effects = (cell.effects || []).filter(function (f) { return !isSpeed(f); }).concat(clone(t.effects));
        list[r] = cell;
      });
    }, opts);
  }

  // Insert (by 1) or delete (by -1) a row (one-format.md 5.1): on one
  // channel the records of the parts whose home it is, from the row on; the
  // whole row (channel null) every record, the tempo cells and the labels of
  // the cells moved (core.labels.move). A note sounding across the row is a
  // step longer or shorter (core.partCells' rules). The chord list moves by
  // whole bars only: a row leaves it as it is, and the status line says so
  // ('chords-stay').
  function shift(song, pi, row, channel, by, opts) {
    var whole = channel === undefined || channel === null;
    return run(song, pi, function (s) {
      var p = s.patterns[pi];
      var chords = p.parts.chords || [];
      var held = chords.map(function (n) { return JSON.stringify(n); });
      var r = by > 0 ? core.partCells.insertRow(s, pi, row, whole ? null : channel) : core.partCells.deleteRow(s, pi, row, whole ? null : channel);
      if (chords.length && (p.parts.chords !== chords || chords.some(function (n, i) { return JSON.stringify(n) !== held[i]; }))) {
        chords.forEach(function (n, i) {
          Object.keys(n).forEach(function (k) { delete n[k]; });
          Object.assign(n, JSON.parse(held[i]));
        });
        p.parts.chords = chords;
        r.notice = 'chords-stay';
      }
      return [r];
    }, whole ? function (s) {
      // The cells move as a tracker block's do (core.partCells' rule for a
      // block of cells), their labels with them.
      var p = s.patterns[pi];
      if (core.blockKind(s, pi) === 'cells') core.partCells[by > 0 ? 'insertRow' : 'deleteRow'](s, pi, row, null);
      var main = [0, 1, 2].map(function (c) { return core.songChips.addressOf(c); });
      core.labels.move(p, function (at) {
        if (at.column !== 0 || main.indexOf(at.address) < 0 || at.row < row) return at;
        if (by < 0 && at.row === row) return null;
        var to = at.row + by;
        return to < p.rows ? { address: at.address, column: 0, row: to } : null;
      });
    } : null, opts);
  }
  function insertRow(song, pi, row, channel, opts) { return shift(song, pi, row, channel, 1, opts); }
  function deleteRow(song, pi, row, channel, opts) { return shift(song, pi, row, channel, -1, opts); }

  // Transpose (EDT-009): the pitches of the records whose heads are heard in
  // the selection (a hit kept), as on a block of parts; re-planned.
  function transpose(song, pi, sel, semitones, opts) {
    return run(song, pi, function (s) { return [core.partCells.transpose(s, pi, sel, semitones)]; }, null, opts);
  }
  // Interpolate (interaction.md 1.4): 'volume' the records' loudness, 'effect'
  // the effect column's fields, evenly between the first and last heads in
  // the selection (core.partCells.interpolate's rule); re-planned.
  function interpolate(song, pi, sel, field, opts) {
    return run(song, pi, function (s) { return [core.partCells.interpolate(s, pi, sel, field)]; }, null, opts);
  }

  // ---- song-wide edits (one-format.md 5.2; UIX-024, VCH-010) -----------
  // An edit of what every labelled block is planned from (the tempo, the
  // planner's channel order) is one runner over the song's labelled blocks:
  // each block's written intent is read once, before the change
  // (core.planCells.intent, every record keeping its id; for a change that
  // moves nothing an intent reads, the tempo and the channel order, when
  // the block is written, so the edit's first slice reads one); the change is made;
  // the order's paces are walked once (core.positionPaces); then each block
  // is written again from its own intent (writeBlock: at every position it
  // or its copies play, a copy made or dropped as core.planCells.place
  // decides). A block whose settings changed but whose decision did not is
  // so written again from its own intent. A copy (labels.copyOf) is written
  // with the block it copies; a block of parts or of plain cells is not
  // touched (the parts path plans a block of parts from the song as it now
  // is). The caller wraps the whole run in one store.edit: one Undo step.
  //
  //   App.core.planEdits.songJob(song, change, opts) -> job: the run in
  //       steps, one block a step, so a later part can share the work out
  //       between frames (one-format.md 5.4): job.blocks (how many),
  //       job.step() -> true while blocks are left, job.result; change(song)
  //       -> whether it changed anything (false: nothing is written).
  //       opts.decide(given, pi, song) -> the intent block pi is written
  //       from (given, or one decided on it), where an edit decides per block
  //       job.pending() -> the block numbers still to write, in order;
  //       job.first(pis) -> those written next; job.rest() -> what is left,
  //       as opts.carry takes it (a later job writes each from the intent
  //       this one read and decided); App.core.planEdits.rebind(song, rest)
  //       names the blocks of the song put back by Undo or Redo
  //   App.core.planEdits.jobs.tempo / kit / sound / swapChannels(song, ...,
  //       opts) -> the edits below as jobs (ui.createSlices writes them in slices)
  //   App.core.planEdits.everyBlock(song, change, opts) -> result: the job
  //       run to its end in one call (finish(job): any job so run)
  //     result: { kind: 'labels', changed (the change's answer), blocks: [{
  //       block, added, removed, changed (record ids), status, copies }] }
  //   App.core.planEdits.tempo(song, { speed, bpm? }) -> result: the song's
  //       tempo (bpm: a true tempo, its first speed `speed`, as the Tempo
  //       box's and tap tempo's ui.writeTools.trueTempo gives it; no bpm: a
  //       plain speed, as nearestTempo gives it), every labelled block
  //       re-planned at the paces it now plays at (FMT-031: the song keeps
  //       its bpm and speed, its run read as today)
  //   App.core.planEdits.swapChannels(song, a, b, pi?) -> result: Swap
  //       channels (EDT-023) on a song with labelled blocks: the song's
  //       planner channel order (core.partCells.swapChannels), every
  //       labelled block re-planned; on a block of plain cells (pi), that
  //       block's cells, as today (result.kind 'cells', as core.partCells')
  function songJob(song, change, opts) {
    var o = opts || {};
    var pro = viewOf(o) === 'pro';
    var list = [];
    // The blocks to write, each with its intent as it is; `o.late`: read
    // after the change (one that moves no cell: the order, the loop, a
    // block added or copied), `o.only(song, pi, paces)` then deciding from
    // the song as the change left it; `o.lazy`: the change moves nothing an
    // intent reads (the tempo, the planner's channel order), so each block's
    // intent is read when it is written. A block's records as they were
    // (`was`) are read when it is written: no block is changed before its
    // own turn (the writing of another replaces only its own family's).
    // `o.listBefore`: the change edits only the sound of the one list with
    // that id, so each block's intent is read when it is written, from the
    // song with the list as it stood before the change (the sound edited as
    // it was, a copy, in its place): the intent read before the change, as
    // an intent reads the song beside its block only through the list.
    var before = null;
    if (o.listBefore !== undefined && !o.late && core.small && song.palette && Array.isArray(song.palette.sounds)) {
      before = song.palette.sounds.map(function (e) { return e && e.id === o.listBefore ? core.small.copyData(e) : e; });
    }
    var intentOf = function (pi) {
      if (!before) return core.planCells.intent(song, pi);
      var had = Object.prototype.hasOwnProperty.call(song, 'palette');
      var held = song.palette;
      song.palette = Object.assign({}, held, { sounds: before });
      try { return core.planCells.intent(song, pi); } finally { if (had) song.palette = held; else delete song.palette; }
    };
    var gather = function (paces) {
      song.patterns.forEach(function (p, i) {
        if (!isLabelled(song, i) || p.labels.copyOf !== undefined || (o.only && !o.only(song, i, paces))) return;
        list.push({ pattern: p, given: o.lazy || before ? null : core.planCells.intent(song, i), was: null });
      });
    };
    if (!o.late) gather(null);
    var changed = change(song);
    var result = { kind: 'labels', changed: changed, blocks: [] };
    var paces = changed ? core.positionPaces(song) : null;
    if (o.late && changed) gather(paces);
    // The blocks an earlier job left unwritten (its rest, o.carry), each
    // written from the intent that job read: one this job lists is written
    // once, from this job's (its own decision on the same intent).
    if (changed && o.carry) {
      o.carry.forEach(function (x) {
        if (song.patterns.indexOf(x.pattern) < 0) return;
        if (!list.some(function (y) { return y.pattern === x.pattern; })) list.push({ pattern: x.pattern, given: x.given, was: x.was });
      });
    }
    var next = changed ? 0 : list.length;
    var job = { blocks: changed ? list.length : 0, result: result };
    job.step = function () {
      if (next >= list.length) return false;
      var x = list[next++];
      // Found by the block itself: a copy dropped before it renumbers the blocks after it.
      var pi = song.patterns.indexOf(x.pattern);
      if (pi >= 0) {
        var it = x.given || intentOf(pi);
        var given = o.decide ? o.decide(it, pi, song) || it : it;
        // Pro: what the block holds written as typed (holdOf), the things
        // that carried a fix and are as they were fixed again.
        if (pro) given = Object.assign({}, given, { hold: holdOf(fixedOf(x.pattern, it), given) });
        var was = x.was || recordTexts(x.pattern);
        var w = writeBlock(song, pi, given, paces);
        var r = { block: pi, added: [], removed: [], changed: [], status: w.status, copies: w.copies };
        recordsChanged(was, recordTexts(song.patterns[pi]), r);
        result.blocks.push(r);
      }
      return next < list.length;
    };
    // The blocks still to write, by their numbers now, in the order they will be written.
    job.pending = function () {
      return list.slice(next).map(function (x) { return song.patterns.indexOf(x.pattern); }).filter(function (pi) { return pi >= 0; });
    };
    // The blocks `pis` (numbers now) written next, in that order; the others keep theirs.
    job.first = function (pis) {
      var ahead = [];
      (pis || []).forEach(function (pi) {
        var p = song.patterns[pi];
        for (var i = next; i < list.length; i++) {
          if (list[i].pattern === p) { ahead.push(list.splice(i, 1)[0]); return; }
        }
      });
      list.splice.apply(list, [next, 0].concat(ahead));
    };
    // The blocks still to write, as o.carry takes them, each with its number
    // now (the song put back to this moment by Undo or Redo holds new block
    // objects at the same numbers: core.planEdits.rebind).
    job.rest = function () {
      return list.slice(next).filter(function (x) { return song.patterns.indexOf(x.pattern) >= 0; })
        .map(function (x) {
          var pi = song.patterns.indexOf(x.pattern);
          var it = x.given || intentOf(pi);
          // The intent as this job decided it (o.decide), so a later job writes the same.
          return { pattern: x.pattern, index: pi, given: o.decide ? o.decide(it, pi, song) || it : it, was: x.was || recordTexts(x.pattern) };
        });
    };
    return job;
  }
  // A job's rest made to name the blocks of `song` put back to the moment
  // it was taken (Undo or Redo: the same numbers, new block objects).
  function rebind(song, rest) {
    return (rest || []).filter(function (x) { return song.patterns[x.index]; })
      .map(function (x) { return { pattern: song.patterns[x.index], index: x.index, given: x.given, was: x.was }; });
  }
  function everyBlock(song, change, opts) {
    return finish(songJob(song, change, opts));
  }
  // A job run to its end in one call: its result.
  function finish(job) {
    while (job.step()) { /* one block a step */ }
    return job.result;
  }
  // Each song-wide edit below is a job (`xJob(..., opts)`, opts as songJob's:
  // carry), and the edit itself that job run to its end (core.planEdits.jobs:
  // the same edits in steps, for the slices of one-format.md 5.4).
  function tempo(song, t, opts) { return finish(tempoJob(song, t, opts)); }
  function tempoJob(song, t, opts) {
    if (!t || typeof t.speed !== 'number') throw new Error('no such tempo: ' + JSON.stringify(t));
    return songJob(song, function (s) {
      var bpm = typeof t.bpm === 'number' ? t.bpm : undefined;
      if (s.speed === t.speed && s.bpm === bpm) return false;
      s.speed = t.speed;
      if (bpm === undefined) delete s.bpm; else s.bpm = bpm;
      return true;
    }, Object.assign({}, opts, { lazy: true }));
  }
  // Change kit (one-format.md 5.2: every block): the Drums part's kit
  // becomes `k` (a kit's id, or core.kitCopy's shape: core.setPartSound's
  // 'drums'), every labelled block planned again with it. A hit keeps the
  // drum it names; one the kit lacks plays the kit's nearest
  // (core.resolveDrum), as on a block of parts, until J5r.
  function kit(song, k, opts) { return finish(kitJob(song, k, opts)); }
  function kitJob(song, k, opts) {
    var text = function (s) { return JSON.stringify([s.kits, s.partSounds, s.palette && s.palette.sounds]); };
    return songJob(song, function (s) {
      var before = text(s);
      core.setPartSound(s, 'drums', k);
      return text(s) !== before;
    }, opts);
  }
  // Whether a cell of block pi names the sound of the list `id`, or plays
  // it: a cell's sound, its instrument, or its hit's drum (a drum of the
  // song's own by its id; a kit drum as the kit plays it, its nearest where
  // the kit lacks it).
  function namesSound(song, pi, id) {
    var e = core.listEntryOf(song, id);
    var sample = e && e.kind === 'instrument' ? e.sample : undefined;
    var kitNow = null;
    var drumOf = function (hid) {
      var own = core.listEntryOf(song, hid);
      if (own && own.kind === 'drum' && own.kit === undefined) return hid;
      if (core.PART_DRUMS.indexOf(hid) === -1) return hid;
      if (!kitNow) kitNow = core.kitOf(song);
      return core.resolveDrum(kitNow, hid);
    };
    return core.songWalk.columnsOf(song.patterns[pi]).some(function (col) {
      return col.list.some(function (c) {
        if (!c) return false;
        if (c.sound && c.sound.id === id) return true;
        if (sample !== undefined && core.cellInstrument(song, c) === sample) return true;
        return !!c.hit && typeof c.hit.id === 'string' && drumOf(c.hit.id) === id;
      });
    });
  }
  // A sound of the one list edited (one-format.md 5.2: the Sounds stage, My
  // sounds, Copy a sound, Draw a wave; the editor writes its lanes):
  // `change(song)` makes the edit to the sound `id` (it keeps its id,
  // FMT-033); the labelled blocks whose cells name it are planned again, and
  // every other block stays as it is, byte for byte.
  function sound(song, id, change, opts) { return finish(soundJob(song, id, change, opts)); }
  function soundJob(song, id, change, opts) {
    return songJob(song, function (s) {
      var before = JSON.stringify(core.listEntryOf(s, id) || null);
      change(s);
      return JSON.stringify(core.listEntryOf(s, id) || null) !== before;
    }, Object.assign({}, opts, { listBefore: id, only: function (s, pi) { return namesSound(s, pi, id); } }));
  }
  // ---- the Song stage (one-format.md 5.2; the copy rule, one-format.md 3.3) --
  // A context as text: what a position asks of the block it plays.
  var contextText = function (ctx) { return JSON.stringify({ pace: ctx.pace, before: ctx.before }); };
  // What the labelled blocks hold now, by their result (core.planCells.resultKey):
  // the contexts (pace and before) of the positions playing them.
  function heldFor(song) {
    var out = {};
    var all = [];
    song.positions.forEach(function (b) { if (all.indexOf(b) < 0 && isLabelled(song, b)) all.push(b); });
    if (!all.length) return out;
    core.planCells.contextsOf(song, all).forEach(function (ctx) {
      var k = core.planCells.resultKey(song.patterns[song.positions[ctx.position]]);
      (out[k] = out[k] || {})[contextText(ctx)] = true;
    });
    return out;
  }
  // A Song stage action (`change(song)`, ui.songModel's own rule: move,
  // take out, copy, paste, play again or fewer times, add, the loop's start
  // and end, a block's name; false where nothing changed), then the copy
  // rule run again in the same step: each labelled block whose family (the
  // block and its copies) now has a position asking for a context its cells
  // were not written for, a copy at a position the block's own cells fit,
  // or a copy no position plays, is planned again at
  // every position it plays (core.planCells.place: a position that now fits
  // the block goes back to it, a copy no position plays is taken out). Every
  // other block stays byte for byte. The caller wraps it in one store.edit.
  // -> result: songJob's
  function songStage(song, change, opts) {
    var held = heldFor(song);
    var keys = new Map();
    var keyOf = function (p) {
      if (!keys.has(p)) keys.set(p, core.planCells.resultKey(p));
      return keys.get(p);
    };
    return everyBlock(song, change, {
      view: viewOf(opts),
      late: true,
      only: function (s, pi, paces) {
        var family = [pi].concat(core.planCells.copiesOf(s, pi));
        if (family.some(function (b) { return b !== pi && s.positions.indexOf(b) < 0; })) return true;
        // A position asking for a context its block was not written for, or
        // playing a copy where the block's own cells fit (it goes back).
        var own = held[keyOf(s.patterns[pi])] || {};
        return core.planCells.contextsOf(s, family, paces).some(function (ctx) {
          var b = s.positions[ctx.position];
          var text = contextText(ctx);
          if (b !== pi && own[text]) return true;
          var h = held[keyOf(s.patterns[b])];
          return !h || !h[text];
        });
      }
    });
  }
  function hasLabelled(song) {
    return (song.patterns || []).some(function (p, i) { return isLabelled(song, i); });
  }
  function swapChannels(song, a, b, pi, opts) {
    if (pi !== undefined && pi !== null && !isLabelled(song, pi) && core.blockKind(song, pi) === 'cells') return core.partCells.swapChannels(song, a, b, pi);
    return finish(swapJob(song, a, b, opts));
  }
  // Swap channels song wide (the planner's channel order) as a job: its
  // result also says everyBlock and the planner order's change.
  function swapJob(song, a, b, opts) {
    if (!hasLabelled(song)) throw new Error('no labelled block in the song');
    var swapped = null;
    var job = songJob(song, function (s) {
      swapped = core.partCells.swapChannels(s, a, b);
      return true;
    }, Object.assign({}, opts, { lazy: true }));
    job.result.everyBlock = true;
    job.result.planner = swapped.changed;
    return job;
  }

  // ---- edits decided by a block of parts' rules (one-format.md 5.2: the
  // Chords stage and Fill for me, the drum grid) -------------------------
  // The Chords stage's and the drum grid's actions (ui.chordModel: set,
  // split, join, longer, shorter, remove a chord, copy, move and transpose
  // bars, a chord set, Fill for me and what it wrote following a chord;
  // ui.drumModel: toggle a hit, its level, a roll, paste a beat, a beat of
  // the library, move, copy and take out hits) are decided by the rules they
  // take on a block of parts, called by the caller on a copy of the song in
  // which every labelled block holds its intent as parts (the record of each
  // thing kept by the thing). There is one set of rules for both kinds of
  // block and no record version of them. Each labelled block whose intent
  // the decision changed is then written again from it (songJob, its record
  // ids kept, a thing the decision added given the next free id), every
  // other block left byte for byte. What the decision changed outside the
  // notes is taken as it is: a block's own fields (its chord track, also on
  // its copies), a block of parts or plain cells (as the same rules change
  // it today), the song's settings; a setting that can change how a block
  // plays (all but `fill`, Fill for me's choice) has every labelled block
  // written again, as core.planEdits.kit does.
  //
  //   App.core.planEdits.onParts(song, decide) -> result: decide(copy)
  //       makes the action on the copy and gives its answer (false: nothing
  //       changed, nothing is written)
  //     result: { kind: 'labels', decided (decide's answer), notice
  //       ('needs-made-instrument': a thing the cells cannot say yet, nothing
  //       written; else null), blocks: songJob's }
  // The caller wraps the call in one store.edit: one Undo step.
  var PLAN_NEUTRAL = ['fill'];
  var asText = function (x) { return x === undefined ? undefined : JSON.stringify(x); };
  function onParts(song, decide, opts) {
    var view = viewOf(opts);
    var copy = {};
    Object.keys(song).forEach(function (k) { copy[k] = k === 'patterns' || song[k] === undefined ? song[k] : clone(song[k]); });
    copy.patterns = song.patterns.map(function (p) { return p ? clone(p) : p; });
    var held = new Map();
    song.patterns.forEach(function (p, pi) {
      if (!isLabelled(song, pi) || p.labels.copyOf !== undefined) return;
      var made = core.planCells.intent(song, pi);
      var ids = new Map();
      Object.keys(made.parts).forEach(function (part) { made.parts[part].forEach(function (x, i) { ids.set(x, made.ids[part][i]); }); });
      copy.patterns[pi].parts = made.parts;
      held.set(pi, { ids: ids, text: JSON.stringify(made.parts), had: unsaid(song, made.parts).length, kept: keptBefore(made.parts) });
    });
    var out = { kind: 'labels', decided: decide(copy), notice: null, blocks: [] };
    if (out.decided === false) return out;
    // A kept thing the decision changed is kept no more (BGN-011).
    held.forEach(function (h, pi) { keptAfter(copy.patterns[pi].parts || {}, h.kept); });
    if (copy.patterns.length !== song.patterns.length) throw new Error('an action decided on the blocks\' intent adds or takes out no block');
    // Each labelled block whose intent changed, with what it is written from.
    var givens = new Map();
    var refused = false;
    held.forEach(function (h, pi) {
      var parts = copy.patterns[pi].parts || {};
      if (JSON.stringify(parts) === h.text) return;
      if (unsaid(copy, parts).length > h.had) refused = true;
      var given = { parts: {}, ids: {} };
      Object.keys(parts).forEach(function (part) {
        if (!parts[part] || !parts[part].length) return;
        given.parts[part] = parts[part];
        given.ids[part] = parts[part].map(function (t) { return h.ids.get(t) || null; });
      });
      givens.set(song.patterns[pi], given);
    });
    if (refused) { out.notice = 'needs-made-instrument'; return out; }
    // The song's settings as the decision left them.
    var heard = false;
    Object.keys(song).concat(Object.keys(copy)).forEach(function (k) {
      if (k === 'patterns' || asText(song[k]) === asText(copy[k])) return;
      if (PLAN_NEUTRAL.indexOf(k) === -1) heard = true;
      if (copy[k] === undefined) delete song[k]; else song[k] = copy[k];
    });
    song.patterns.forEach(function (p, pi) {
      var c = copy.patterns[pi];
      if (!held.has(pi)) {
        if (asText(p) !== asText(c)) song.patterns[pi] = c;
        return;
      }
      // A labelled block's own fields (its chord track), on it and its copies.
      var family = [pi].concat(core.planCells.copiesOf(song, pi));
      Object.keys(p).concat(Object.keys(c)).forEach(function (k) {
        if (k === 'parts' || asText(p[k]) === asText(c[k])) return;
        family.forEach(function (b) {
          var q = song.patterns[b];
          if (c[k] === undefined) delete q[k]; else q[k] = clone(c[k]);
        });
      });
    });
    if (!heard && !givens.size) return out;
    out.blocks = everyBlock(song, function () { return true; }, {
      view: view,
      only: heard ? null : function (s, pi) { return givens.has(s.patterns[pi]); },
      decide: function (given, pi, s) { return givens.get(s.patterns[pi]) || given; }
    }).blocks;
    return out;
  }

  // A suggestion of Needs your choice (clash-fixes.md 3: the room map's
  // "start later" or "make it shorter") made as a new edit of the labelled
  // block: the note's written intent changed by the one rule both kinds of
  // block use (App.allocator.suggestOn, the fixes group's), the block written
  // again, its fixes worked out again. fix: a row of
  // App.allocator.writtenFixes. One call, one Undo step.
  function suggest(song, pi, fix, suggestion, opts) {
    return run(song, pi, function (s) {
      App.allocator.suggestOn(s.patterns[pi].parts, s.patterns[pi].rows, fix, suggestion);
      return [{ changed: [fix.key] }];
    }, null, opts);
  }

  // ---- Pro's clashes (answers.md Q2; clash-fixes.md 4) -------------------
  // What a block's cells hold that Simple would have fixed: the fixes a
  // Simple writing of the block (core.planCells.writtenAt from its intent,
  // at the first position playing it) would write that the block does not
  // hold, in App.allocator.writtenFixes' row shape, each with clash: true,
  // undo: false and channel (where its head cell is heard, for the grid's
  // tracker.clash mark; null where no cell plays it). Worked out from the
  // plan each time it is asked, never stored. Changes nothing. The fixes
  // group loaded.
  //   App.core.planEdits.clashes(song, patternIndex?) -> { fixes, count,
  //       choices, liteRows } (App.allocator's summary; no patternIndex:
  //       every labelled block the order plays, each once)
  //   App.core.planEdits.fixClash(song, clash) -> result: Fix on a clash
  //       (the Fix card): the gentlest fix Simple would write for that
  //       thing written, as Simple writes it, every other thing as it is;
  //       one call, one Undo step. A lighter-version row ('lite-row': Use
  //       another sound is its action) writes nothing: notice 'no-fix'.
  var rowText = function (f) { return JSON.stringify([f.key, f.kind, f.direction, f.steps, f.was, f.with]); };
  function blockClashes(song, b) {
    var ctx = core.planCells.contextsOf(song, [b], null)[0] || { pace: core.songPace(song), before: null };
    var it = core.planCells.intent(song, b);
    var s = {};
    Object.keys(song).forEach(function (k) { s[k] = song[k]; });
    s.patterns = song.patterns.slice();
    s.patterns[b] = core.planCells.writtenAt(song, b, ctx, it);
    var held = {};
    App.allocator.blockWrittenFixes(song, b).forEach(function (f) { held[rowText(f)] = true; });
    var heads = headChannels(song, b);
    return App.allocator.blockWrittenFixes(s, b).filter(function (f) { return !held[rowText(f)]; }).map(function (f) {
      f.clash = true;
      f.undo = false;
      f.channel = f.id && Object.prototype.hasOwnProperty.call(heads, f.id) ? heads[f.id] : null;
      return f;
    });
  }
  function clashes(song, pi) {
    if (!App.allocator || !App.allocator.blockWrittenFixes) throw new Error('the clash fixes are not loaded');
    var blocks = [];
    if (pi !== undefined && pi !== null) blocks.push(pi);
    else (song.positions || []).forEach(function (b) { if (blocks.indexOf(b) === -1 && isLabelled(song, b)) blocks.push(b); });
    var rows = [];
    blocks.forEach(function (b) { if (isLabelled(song, b)) blockClashes(song, b).forEach(function (f) { rows.push(f); }); });
    var out = App.allocator.fixSummary(rows);
    out.liteRows.forEach(function (r) { r.clash = true; });
    return out;
  }
  function fixClash(song, clash) {
    if (!clash || clash.clash !== true || clash.kind === 'lite-row') return { kind: 'labels', notice: 'no-fix', landed: null, becomes: null, added: [], removed: [], changed: [], status: null, copies: [] };
    var pi = clash.pattern;
    var own = song.patterns[pi] && song.patterns[pi].labels ? song.patterns[pi].labels.copyOf : undefined;
    // A copy is written with its block: the thing named by its step there (a copy's ids are its own).
    if (own !== undefined) pi = own;
    var release = { part: clash.part, row: clash.row };
    if (own === undefined && clash.part !== 'chords' && clash.id) release.id = clash.id;
    if (clash.part === 'drums' && !release.id) release.drum = clash.drum;
    return run(song, pi, function () { return [{ changed: [clash.key] }]; }, null, { view: 'pro', release: release });
  }

  // ---- the room these edits have (UIX-037; foundation 1.8) -------------
  // The room maps (ui.rollModel.roomMap, ui.drumModel.roomMap) ask the
  // planner about a labelled block as these edits decide and plan it: its
  // written intent held as parts in a copy of the song (scratchOf), planned
  // from the edits' own input (core.planCells.fromParts, no `before`: a
  // written note's glide is its head cell's), so a place the map offers is
  // one these edits write where it is heard.
  function asParts(song, pi) {
    if (!isLabelled(song, pi)) throw new Error('not a labelled block: ' + pi);
    return scratchOf(song, pi).song;
  }
  function madeOf(scratch, pi) {
    var pace = core.songPace(scratch);
    var made = core.planCells.fromParts(scratch, pi, pace, null);
    made.starts = core.rowStarts(scratch, pi, pace);
    return made;
  }
  function inputOf(scratch, pi) { return madeOf(scratch, pi).input; }
  // Whether the chord starting on step `row`, planned as `plan` from
  // madeOf's input, is played in turn by the cells these edits write
  // (FMT-038): a chord the plan turns on one channel is its cell's note and
  // an ornament of its steps, which the song's ornaments list must have room
  // for and a cell must be free to change where the steps change. Asks the
  // writer without writing (core.planCells.write's dry).
  var TURN_UNSAID = /chord in turn/;
  function turnsSaid(scratch, pi, made, plan, row) {
    var x = Object.assign({}, made, { plan: plan, dry: true });
    return !core.planCells.write(scratch, pi, x).unsaid.some(function (u) { return u.key === 'chords:' + row && TURN_UNSAID.test(u.why); });
  }

  core.planEdits = Object.freeze({
    isLabelled: isLabelled, suggest: suggest, clashes: clashes, fixClash: fixClash, VIEWS: Object.freeze(VIEWS.slice()), keep: keep, letFix: letFix, undoFix: undoFix, kept: kept, keptArea: keptArea, asParts: asParts, inputOf: inputOf, madeOf: madeOf, turnsSaid: turnsSaid, edit: edit, write: write, fade: fade,
    copy: copy, paste: paste, insertRow: insertRow, deleteRow: deleteRow, transpose: transpose, interpolate: interpolate,
    songJob: songJob, rebind: rebind, everyBlock: everyBlock, finish: finish,
    jobs: Object.freeze({ tempo: tempoJob, kit: kitJob, sound: soundJob, swapChannels: swapJob }), tempo: tempo, swapChannels: swapChannels, kit: kit, sound: sound, namesSound: namesSound, onParts: onParts,
    songStage: songStage
  });
})();
