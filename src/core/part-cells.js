// SPDX-License-Identifier: GPL-3.0-or-later
// Every display edits every song, build job 3 (UIX-026; docs/design/
// every-view.md 3.1 to 3.4, section 10): the parts lens writes back. An
// edit made in a display that shows columns of cells (Pro's tracker, piano
// roll, Timeline) changes the stored thing the block plays, and only that:
// in a block of parts a part note or hit, in a block of cells a cell. A
// display never writes a main-channel cell into a block of parts (it would
// not be heard) and never a part note into a block of cells. Nothing is
// refused for being the wrong kind of note: where a part note has no field
// of its own for what a cell holds, it takes it in its cells (3.4).
//
// Each call changes `song` (the caller wraps it in one store.edit, so it
// is one undo step) and returns what changed and where it landed:
//   { kind: 'parts' | 'cells', changed: [stored things], landed, notice, ... }
// A stored thing: { part, index } (a part note or hit, its index after the
// edit), { part, removed: true }, { part: 'chords', row }, { cell: [channel,
// row] }, { planner: 'channels' }. `landed` (a note added or changed in a
// block of parts): { part, key, row, channel (where it is heard, or null),
// typed (the channel it was typed on) }. `notice`: an id of what the
// status line says (a short name; its words come with the screens, every-view.md
// section 10, job 10), or null.
//
//   App.core.partCells.homes(song, patternIndex) -> { tune, chords, bass, drums, counter }: each part's channel
//   App.core.partCells.homePart(song, patternIndex, channel, lastPart) -> the part a new note on the channel goes to
//   App.core.partCells.at(song, patternIndex, channel, row) -> what is written or heard there
//   App.core.partCells.edit(song, patternIndex, { channel, row }, edit, opts) -> result
//     edit: { kind: 'note', note } | { kind: 'off' } | { kind: 'delete', note (Shift: one chord note) }
//         | { kind: 'length', rows } | { kind: 'move', row, channel, note }
//         | { kind: 'sound', sound (palette id) | drum (kit drum) | sample (instrument number) }
//         | { kind: 'volume', volume } | { kind: 'effect', effects } | { kind: 'noise', noise }
//         | { kind: 'envelope', envelope } | { kind: 'ornament', ornament }
//     opts: { lastPart, drum (the instrument column names a kit drum), sample (carried instrument), volume }
//   App.core.partColumns.write(song, patternIndex, edit, opts): the rolls' edits, the same machine
//     edit: { kind: 'add', channel, row, length, note } | { kind: 'move', channel, row, to: { channel, row, note } }
//         | { kind: 'length', channel, row, length } | { kind: 'delete', channel, row }
//   App.core.partCells.drawn(song, patternIndex) -> the cells the grid draws for a block of parts (2.3)
//   Block operations (sel: { rows: [first, last], channels: [first, last] }):
//     copy(song, patternIndex, sel) -> { kind, cells, notes }
//     paste(song, patternIndex, { channel, row }, clip, { magic }) -> result
//     insertRow / deleteRow(song, patternIndex, row, channel (null: the whole row)) -> result
//     transpose(song, patternIndex, sel, semitones) -> result
//     fade(song, patternIndex, sel, from, to) -> result (loudness stepped over the notes chosen)
//     interpolate(song, patternIndex, sel, 'volume' | 'effect') -> result (a block of parts; evenly between the end heads)
//     swapChannels(song, a, b, patternIndex) -> result (a song of parts: every block, `everyBlock: true`)
//
// Pure: no page.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var core = App.core = App.core || {};

  var MELODIC = ['tune', 'bass', 'chords'];
  var DEFAULT_HOME = { tune: 0, chords: 1, bass: 2, drums: 1, counter: 0 };
  // The drum grid's levels from a cell's volume (drum-model.js hitsOfCells).
  function levelOf(v) { return v === undefined ? 2 : v <= 10 ? 1 : v <= 13 ? 2 : 3; }
  function copyOf(x) { return x === undefined ? undefined : JSON.parse(JSON.stringify(x)); }
  function patternOf(song, pi) { return song.patterns[pi]; }
  // The rows of channel n, read at its address (FMT-030).
  function cellsOf(p, n) { return core.songChips.cellsOfChannel(p, n); }
  function partsOf(song, pi) {
    var p = patternOf(song, pi);
    if (!p.parts) p.parts = {};
    return p.parts;
  }
  function listOf(song, pi, part) {
    var parts = partsOf(song, pi);
    if (!Array.isArray(parts[part])) parts[part] = [];
    return parts[part];
  }
  function result(kind) { return { kind: kind, changed: [], landed: null, notice: null }; }

  // ---- where things are ----------------------------------------------------

  // Each part's channel in the block: where the planner plays most of it,
  // else the usual one (Tune A, Chords B, Bass C, drums B).
  function homes(song, pi) {
    var out = {};
    Object.keys(DEFAULT_HOME).forEach(function (k) { out[k] = DEFAULT_HOME[k]; });
    if (core.blockKind(song, pi) !== 'parts') return out;
    var h = core.partColumns.heard(song, pi);
    var count = {};
    h.pieces.forEach(function (p) {
      if (!p.heard || !p.source) return;
      var part = p.source.part;
      if (!count[part]) count[part] = [0, 0, 0];
      count[part][p.channel] += p.to - p.from;
    });
    Object.keys(count).forEach(function (part) {
      var n = count[part];
      var best = n[0] >= n[1] && n[0] >= n[2] ? 0 : n[1] >= n[2] ? 1 : 2;
      if (n[best] > 0 && out[part] !== undefined) out[part] = best;
    });
    return out;
  }
  // The part a note added on `channel` goes to (3.2): the part whose home it
  // is (the Tune, then the Bass, then the Chords), else the part chosen last.
  function homePart(song, pi, channel, lastPart) {
    var h = homes(song, pi);
    for (var i = 0; i < MELODIC.length; i++) if (h[MELODIC[i]] === channel) return MELODIC[i];
    return MELODIC.indexOf(lastPart) !== -1 ? lastPart : 'tune';
  }

  // What is written or heard on a channel at a step of a block of parts:
  // { head (a piece starting there that edits a note: head, counter or drum),
  //   heard (the piece heard there: any role), ended (where nothing starts
  //   there, a note heard on the channel whose written end is the step: the
  //   tracker's R--; its sound's fade may still ring past it) }
  function at(song, pi, channel, row) {
    var out = { head: null, heard: null, ended: null };
    if (core.blockKind(song, pi) !== 'parts') return out;
    var h = core.partColumns.heard(song, pi);
    h.pieces.forEach(function (p) {
      if (p.channel !== channel || !p.source) return;
      if (p.heard && p.row === row && !out.head && (p.role === 'head' || p.role === 'counter' || p.role === 'drum')) out.head = p;
      if (p.heard && p.row <= row && row < p.rowEnd && !out.heard) out.heard = p;
    });
    if (!out.head) {
      h.pieces.forEach(function (p) {
        if (p.channel !== channel || !p.heard || !p.source || out.ended) return;
        if (p.role !== 'head' && p.role !== 'rest' && p.role !== 'counter') return;
        var n = noteOfSource(song, pi, p.source);
        if (n && n.row + n.length === row) out.ended = p;
      });
    }
    return out;
  }

  // The written note of a source ({ part, index }; a chord's first note).
  function noteOfSource(song, pi, s) {
    var parts = partsOf(song, pi);
    if (s.part === 'chords') return parts.chords ? parts.chords[s.indexes[0]] : null;
    if (s.part === 'tune' || s.part === 'bass' || s.part === 'counter' || s.part === 'drums') return parts[s.part] ? parts[s.part][s.index] : null;
    return null;
  }
  // The notes a source names: a chord's every note.
  function notesOfSource(song, pi, s) {
    var parts = partsOf(song, pi);
    if (s.part === 'chords') return s.indexes.map(function (i) { return parts.chords[i]; });
    var n = noteOfSource(song, pi, s);
    return n ? [n] : [];
  }
  function keyOf(part, n, song, pi) {
    if (part === 'chords') return 'chords:' + n.row;
    return part + ':' + listOf(song, pi, part).indexOf(n);
  }
  // Where a note now plays: the channel of its head piece, or null.
  function landed(song, pi, part, n, typed) {
    var key = keyOf(part, n, song, pi);
    var ch = null;
    if (core.blockKind(song, pi) === 'parts') {
      var h = core.partColumns.heard(song, pi);
      for (var i = 0; i < h.pieces.length; i++) {
        var p = h.pieces[i];
        if (p.key === key && p.heard && (p.role === 'head' || p.role === 'counter' || p.role === 'drum')) { ch = p.channel; break; }
      }
    }
    return { part: part, key: key, row: n.row, channel: ch, typed: typed };
  }
  function changedNote(song, pi, part, n) {
    return part === 'chords' ? { part: 'chords', row: n.row } : { part: part, index: listOf(song, pi, part).indexOf(n) };
  }

  // ---- the part note takes it (3.4) -------------------------------------------

  // A cell's effect as the one-effect field a part note has for it (3.3,
  // the effect column), or null where it has none.
  function sceneFieldOf(fx, part) {
    if (fx.type === 'slide') return { field: 'toneSlide', value: { delay: fx.delay, step: fx.step } };
    if (fx.type === 'portamento' && part !== 'chords' && fx.step > 0) return { field: 'portamento', value: { delay: fx.delay, step: fx.step } };
    if (fx.type === 'onOff') return { field: 'onOff', value: { on: fx.on, off: fx.off } };
    if (fx.type === 'envelopeSlide' && fx.step !== 0) return { field: 'buzzSlide', value: { delay: fx.delay, step: fx.step } };
    if (fx.type === 'samplePosition' && fx.line >= 1) return { field: 'soundFrom', value: fx.line };
    if (fx.type === 'ornamentPosition' && part === 'chords' && fx.step >= 1) return { field: 'patternFrom', value: fx.step };
    return null;
  }
  // The note's cell at step `step` (made where it has none). The note keeps
  // everything else it holds: its sound, its one-effect fields, its own move
  // and its movements stay beside its cells and are played with them (D0k,
  // 16 December 2026).
  function cellOf(n, step) {
    if (!Array.isArray(n.cells)) n.cells = [];
    var c = n.cells.filter(function (x) { return x.at === step; })[0];
    if (!c) {
      c = { at: step };
      n.cells.push(c);
      n.cells.sort(function (a, b) { return a.at - b.at; });
    }
    return c;
  }
  // Takes empty cells out of a note's cells (and the list where none is left).
  function tidyCells(n) {
    if (!Array.isArray(n.cells)) return;
    n.cells = n.cells.filter(function (c) { return Object.keys(c).length > 1; });
    if (!n.cells.length) delete n.cells;
  }
  // An instrument (`sample`) is written in the form the song names it in (FMT-033).
  function setCellField(song, n, step, field, value) {
    var c = cellOf(n, step);
    if (field === 'sample') {
      if (value === undefined || value === null) core.clearCellInstrument(song, c); else core.setCellInstrument(song, c, value);
    } else if (value === undefined || value === null) delete c[field]; else c[field] = copyOf(value);
    tidyCells(n);
  }

  // ---- the edits on a block of parts -------------------------------------------

  // The step a part's next note (a chord: next chord) starts after `row`, else the block's end.
  function nextStart(song, pi, part, row) {
    var rows = patternOf(song, pi).rows;
    var next = rows;
    listOf(song, pi, part).forEach(function (n) { if (n.row > row && n.row < next) next = n.row; });
    return next;
  }
  // The part's note before `row` (the last starting before it), or null.
  function noteBefore(song, pi, part, row) {
    var best = null;
    listOf(song, pi, part).forEach(function (n) { if (n.row < row && (!best || n.row > best.row)) best = n; });
    return best;
  }
  // Cut the part's notes sounding at `row` (started before it) to end there.
  function cutAt(song, pi, part, row, out) {
    listOf(song, pi, part).forEach(function (n) {
      if (n.row < row && n.row + n.length > row) {
        n.length = row - n.row;
        if (Array.isArray(n.cells)) { n.cells = n.cells.filter(function (c) { return c.at < n.length; }); tidyCells(n); }
        out.changed.push(changedNote(song, pi, part, n));
      }
    });
  }

  // Type a note on a step of a block of parts (3.3 rows 1 to 3).
  function typeNote(song, pi, channel, row, note, opts, out) {
    var here = at(song, pi, channel, row);
    var head = here.head;
    // A kit drum named by the instrument column: a hit of that drum.
    if (opts.drum) {
      var drums = listOf(song, pi, 'drums');
      if (head && head.source.part === 'drums') drums.splice(head.source.index, 1);
      var had = drums.filter(function (x) { return x.row === row && x.drum === opts.drum; })[0];
      var hit = had || { row: row, drum: opts.drum };
      if (opts.volume !== undefined) hit.level = levelOf(opts.volume);
      if (!had) drums.push(hit);
      out.changed.push(changedNote(song, pi, 'drums', hit));
      out.landed = landed(song, pi, 'drums', hit, channel);
      return;
    }
    if (head && head.role === 'head' && head.source.part !== 'drums') {
      // Over a head: the note takes the new pitch; a chord moves whole, its lowest the typed note.
      var notes = notesOfSource(song, pi, head.source);
      var low = Math.min.apply(null, notes.map(function (n) { return n.note; }));
      notes.forEach(function (n) { n.note = clampNote(n.note + note - low); });
      out.changed.push(changedNote(song, pi, head.source.part, notes[0]));
      out.landed = landed(song, pi, head.source.part, notes[0], channel);
      return;
    }
    if (head && head.role === 'counter') {
      var c = noteOfSource(song, pi, head.source);
      c.note = note;
      out.changed.push(changedNote(song, pi, 'counter', c));
      out.landed = landed(song, pi, 'counter', c, channel);
      return;
    }
    // A drum hit typed over: the tracker's cell takes the note (the hit goes).
    if (head && head.role === 'drum') {
      listOf(song, pi, 'drums').splice(head.source.index, 1);
      out.changed.push({ part: 'drums', removed: true });
    }
    var part = homePart(song, pi, channel, opts.lastPart);
    if (MELODIC.indexOf(opts.lastPart) !== -1 && homes(song, pi)[part] !== channel) out.notice = 'no-home';
    var list = listOf(song, pi, part);
    // A second Tune or Bass note on one step replaces the first (the tracker's rule).
    var same = part !== 'chords' ? list.filter(function (n) { return n.row === row; })[0] : null;
    if (same) {
      same.note = note;
      out.changed.push(changedNote(song, pi, part, same));
      out.replaced = true;
      out.landed = landed(song, pi, part, same, channel);
      return;
    }
    cutAt(song, pi, part, row, out);
    var before = noteBefore(song, pi, part, row);
    var made = { row: row, length: Math.max(1, nextStart(song, pi, part, row) - row), note: note };
    if (part === 'chords') {
      // A chord on that step already: the typed note joins it as its new lowest.
      var chord = list.filter(function (n) { return n.row === row; });
      if (chord.length) made.length = chord[0].length;
    }
    if (before && before.loudness !== undefined) made.loudness = before.loudness;
    if (before && before.sound !== undefined) {
      var e = core.paletteEntry ? core.paletteEntry(song, before.sound) : null;
      if (e && e.kind !== 'drum') made.sound = before.sound;
    }
    if (opts.sample !== undefined && opts.sample !== null) { made.cells = [{ at: 0 }]; core.setCellInstrument(song, made.cells[0], opts.sample); }
    if (opts.volume !== undefined) made.loudness = opts.volume;
    list.push(made);
    out.changed.push(changedNote(song, pi, part, made));
    out.landed = landed(song, pi, part, made, channel);
    if (out.landed.channel !== null && out.landed.channel !== channel && !out.notice) out.notice = 'landed';
    if (out.landed.channel === null) out.notice = 'not-heard';
  }
  function clampNote(n) { return Math.max(core.NOTE_MIN || 21, Math.min(core.NOTE_MAX || 119, n)); }

  // The written note(s) an edit on a step acts on: the head starting there,
  // else (for the fields of a sounding note) the note heard there.
  function target(song, pi, channel, row, sounding) {
    var here = at(song, pi, channel, row);
    var p = here.head || (sounding ? here.heard : null);
    if (!p || !p.source) return { piece: here.heard, notes: [], part: null };
    var s = p.source;
    if (s.part === 'echo' || s.part === 'thicken') return { piece: p, notes: [], part: s.part };
    return { piece: p, notes: notesOfSource(song, pi, s), part: s.part, step: row - noteOfSource(song, pi, s).row };
  }

  function editParts(song, pi, channel, row, e, opts, out) {
    var t;
    var rows = patternOf(song, pi).rows;
    switch (e.kind) {
      case 'note':
        typeNote(song, pi, channel, row, e.note, opts, out);
        return;
      case 'off': {
        var here = at(song, pi, channel, row);
        var p = here.heard;
        var n = p && p.source && p.source.part !== 'drums' && p.source.part !== 'echo' && p.source.part !== 'thicken' ? notesOfSource(song, pi, p.source) : [];
        n = n.filter(function (x) { return x.row < row && x.row + x.length > row; });
        if (!n.length) { out.notice = 'nothing-sounding'; return; }
        n.forEach(function (x) {
          x.length = row - x.row;
          if (Array.isArray(x.cells)) { x.cells = x.cells.filter(function (c) { return c.at < x.length; }); tidyCells(x); }
        });
        out.changed.push(changedNote(song, pi, p.source.part, n[0]));
        return;
      }
      case 'delete': {
        var h = at(song, pi, channel, row);
        if (h.head) {
          var s = h.head.source;
          if (s.part === 'chords') {
            var list = listOf(song, pi, 'chords');
            var gone = s.indexes.map(function (i) { return list[i]; }).filter(function (x) { return e.note === undefined || x.note === e.note; });
            partsOf(song, pi).chords = list.filter(function (x) { return gone.indexOf(x) === -1; });
          } else listOf(song, pi, s.part).splice(s.index, 1);
          out.changed.push({ part: s.part, removed: true });
          return;
        }
        if (h.ended) {
          // A removed note off lets the note ring on to its part's next note or the block's end.
          var ns = notesOfSource(song, pi, h.ended.source).filter(function (x) { return x.row + x.length === row; });
          var part = h.ended.source.part;
          ns.forEach(function (x) { x.length = nextStart(song, pi, part, x.row) - x.row; });
          out.changed.push(changedNote(song, pi, part, ns[0]));
          return;
        }
        // A piece that is not where its note is edited: say what it is.
        out.notice = h.heard ? (h.heard.role === 'rest' ? 'delete-rest' : 'delete-' + h.heard.role) : null;
        return;
      }
      case 'length': {
        t = target(song, pi, channel, row, false);
        if (!t.notes.length || t.part === 'drums') { out.notice = t.part === 'drums' ? 'hit-length' : null; return; }
        t.notes.forEach(function (x) {
          x.length = Math.max(1, Math.min(e.rows, rows - x.row));
          if (Array.isArray(x.cells)) { x.cells = x.cells.filter(function (c) { return c.at < x.length; }); tidyCells(x); }
        });
        out.changed.push(changedNote(song, pi, t.part, t.notes[0]));
        out.landed = landed(song, pi, t.part, t.notes[0], channel);
        return;
      }
      case 'move': {
        t = target(song, pi, channel, row, false);
        if (!t.notes.length) { out.notice = at(song, pi, channel, row).heard ? 'move-not-head' : null; return; }
        var to = { row: e.row === undefined ? row : e.row, channel: e.channel === undefined ? channel : e.channel };
        var low = Math.min.apply(null, t.notes.map(function (x) { return x.note === undefined ? 0 : x.note; }));
        var shift = e.note === undefined || t.part === 'drums' ? 0 : e.note - low;
        var dest = t.part;
        if (to.channel !== channel && t.part !== 'drums' && t.part !== 'counter') dest = homePart(song, pi, to.channel, opts.lastPart);
        var src = listOf(song, pi, t.part);
        t.notes.forEach(function (x) {
          x.row = Math.max(0, Math.min(rows - 1, to.row));
          if (x.length !== undefined) x.length = Math.max(1, Math.min(x.length, rows - x.row));
          if (Array.isArray(x.cells)) { x.cells = x.cells.filter(function (c) { return x.length === undefined || c.at < x.length; }); tidyCells(x); }
          if (shift) x.note = clampNote(x.note + shift);
          if (dest !== t.part) {
            src.splice(src.indexOf(x), 1);
            listOf(song, pi, dest).push(x);
          }
        });
        out.becomes = dest !== t.part ? dest : null;
        out.changed.push(changedNote(song, pi, dest, t.notes[0]));
        out.landed = landed(song, pi, dest, t.notes[0], to.channel);
        return;
      }
      case 'sound': {
        t = target(song, pi, channel, row, false);
        if (!t.notes.length) { out.notice = 'sound-not-head'; return; }
        var entry = e.sound !== undefined && core.paletteEntry ? core.paletteEntry(song, e.sound) : null;
        var drum = e.drum || (entry && entry.kind === 'drum' ? entry.drum.role : null);
        if (drum && t.part !== 'drums') {
          // A drum turns the note into a hit of that drum (a chord: its whole chord, one hit).
          var first = t.notes[0];
          var gone2 = t.notes;
          var part2 = t.part;
          partsOf(song, pi)[part2] = listOf(song, pi, part2).filter(function (x) { return gone2.indexOf(x) === -1; });
          var hit = { row: first.row, drum: kitDrum(song, drum) };
          if (entry && entry.kind === 'drum') hit.sound = entry.id;
          listOf(song, pi, 'drums').push(hit);
          out.changed.push({ part: part2, removed: true }, changedNote(song, pi, 'drums', hit));
          out.landed = landed(song, pi, 'drums', hit, channel);
          return;
        }
        if (t.part === 'drums') {
          var x = t.notes[0];
          if (drum) { x.drum = kitDrum(song, drum); if (entry && entry.kind === 'drum') x.sound = entry.id; else delete x.sound; }
          else if (e.sample !== undefined) setCellField(song, x, 0, 'sample', e.sample);
          else out.notice = 'hit-sound';
          out.changed.push(changedNote(song, pi, 'drums', x));
          return;
        }
        t.notes.forEach(function (n) {
          // A song instrument: the note takes it in its own step's cell and plays it as a cell would.
          if (e.sample !== undefined) setCellField(song, n, 0, 'sample', e.sample);
          // A palette sound is the note's own; its cells stay and play over it.
          else if (entry) n.sound = entry.id;
          else delete n.sound;
        });
        out.changed.push(changedNote(song, pi, t.part, t.notes[0]));
        return;
      }
      case 'volume': {
        t = target(song, pi, channel, row, true);
        if (!t.notes.length) { out.notice = t.piece ? 'volume-' + t.piece.role : 'nothing-sounding'; return; }
        if (t.part === 'drums') {
          if (t.step === 0) t.notes[0].level = levelOf(e.volume);
          else setCellField(song, t.notes[0], t.step, 'volume', e.volume);
        } else t.notes.forEach(function (n) {
          if (t.step === 0) { if (e.volume === undefined || e.volume === null) delete n.loudness; else n.loudness = e.volume; } else setCellField(song, n, t.step, 'volume', e.volume);
        });
        out.changed.push(changedNote(song, pi, t.part, t.notes[0]));
        return;
      }
      case 'effect': {
        var fx = (e.effects || []).filter(function (f) { return f && f.type !== 'speed'; });
        var speed = (e.effects || []).filter(function (f) { return f && f.type === 'speed'; });
        // The row's tempo (B) is the block's tempo cell, written as today.
        if (speed.length) {
          var chs = cellsOf(patternOf(song, pi), channel);
          var cell = chs[row] = chs[row] || {};
          cell.effects = (cell.effects || []).filter(function (f) { return f.type !== 'speed'; }).concat(copyOf(speed));
          out.changed.push({ cell: [channel, row] });
        }
        if (!fx.length && speed.length) return;
        t = target(song, pi, channel, row, true);
        if (!t.notes.length) { out.notice = t.piece ? 'effect-' + t.piece.role : 'nothing-sounding'; return; }
        t.notes.forEach(function (n) {
          var one = fx.length === 1 && t.step === 0 && !Array.isArray(n.cells) ? sceneFieldOf(fx[0], t.part) : null;
          var others = core.NOTE_EFFECTS.filter(function (k) { return n[k] !== undefined && (!one || k !== one.field); });
          if (one && !others.length && t.part !== 'drums') { n[one.field] = one.value; return; }
          if (!fx.length) {
            // Effects cleared: the note's one-effect fields and its cell's effects.
            core.NOTE_EFFECTS.forEach(function (k) { delete n[k]; });
            if (Array.isArray(n.cells)) setCellField(song, n, t.step, 'effects', null);
            return;
          }
          setCellField(song, n, t.step, 'effects', fx);
        });
        out.changed.push(changedNote(song, pi, t.part, t.notes[0]));
        return;
      }
      case 'noise':
      case 'envelope':
      case 'ornament': {
        t = target(song, pi, channel, row, true);
        if (!t.notes.length) { out.notice = t.piece ? e.kind + '-' + t.piece.role : 'nothing-sounding'; return; }
        if (e.kind === 'ornament' && t.part === 'chords' && t.step === 0) { out.open = 'chord-selector'; return; }
        var value = e[e.kind];
        t.notes.forEach(function (n) {
          // The base noise of a note starting on the step is its own field.
          if (e.kind === 'noise' && t.step === 0 && !Array.isArray(n.cells) && t.part !== 'drums') {
            if (value === undefined || value === null) delete n.baseNoise; else n.baseNoise = value;
            return;
          }
          setCellField(song, n, t.step, e.kind === 'noise' ? 'noise' : e.kind, value);
        });
        out.changed.push(changedNote(song, pi, t.part, t.notes[0]));
        return;
      }
    }
    throw new Error('no such edit: ' + e.kind);
  }
  // A drum named by what it is, as the kit holds it.
  function kitDrum(song, drum) {
    return core.PART_DRUMS && core.PART_DRUMS.indexOf(drum) !== -1 ? drum : 'snare';
  }

  // ---- the same edits on a block of cells (as today) ----------------------------------

  // A cell without its note end (and a release's own fade).
  function withoutEnd(c) {
    var out = Object.assign({}, c, { note: undefined });
    delete out.release;
    delete out.releaseFrames;
    return out;
  }
  function editCells(song, pi, channel, row, e, opts, out) {
    var p = patternOf(song, pi);
    var list = cellsOf(p, channel);
    var cell = list[row] ? list[row] : null;
    var put = function (r, c) { list[r] = c && Object.keys(c).length ? c : null; out.changed.push({ cell: [channel, r] }); };
    var withField = function (k, v) {
      var c = Object.assign({}, cell || {});
      if (v === undefined || v === null) delete c[k]; else c[k] = copyOf(v);
      put(row, c);
    };
    switch (e.kind) {
      case 'note': {
        var c = Object.assign({}, cell || {}, { note: e.note });
        if (opts.sample !== undefined && core.cellInstrument(song, c) === undefined) core.setCellInstrument(song, c, opts.sample);
        if (opts.volume !== undefined && c.volume === undefined) c.volume = opts.volume;
        put(row, c);
        return;
      }
      // A note end: `release` after a note naming a sound (FMT-036), so it fades as before.
      case 'off': put(row, { note: core.noteEndAt(list, row) }); return;
      case 'delete': put(row, null); return;
      case 'length': {
        var end = row + e.rows;
        for (var r = row + 1; r < Math.min(end, p.rows); r++) if (list[r] && core.isNoteEnd(list[r].note)) put(r, withoutEnd(list[r]));
        if (end < p.rows) put(end, Object.assign(withoutEnd(list[end] || {}), { note: core.noteEndFor(cell) }));
        return;
      }
      case 'move': {
        if (!cell) return;
        var to = cellsOf(p, e.channel === undefined ? channel : e.channel);
        var moved = Object.assign({}, cell);
        if (e.note !== undefined && typeof moved.note === 'number') moved.note = e.note;
        list[row] = null;
        out.changed.push({ cell: [channel, row] });
        to[e.row === undefined ? row : e.row] = moved;
        out.changed.push({ cell: [e.channel === undefined ? channel : e.channel, e.row === undefined ? row : e.row] });
        return;
      }
      case 'sound': {
        var named = Object.assign({}, cell || {});
        if (e.sample === undefined || e.sample === null) core.clearCellInstrument(song, named); else core.setCellInstrument(song, named, e.sample);
        put(row, named);
        return;
      }
      case 'volume': withField('volume', e.volume); return;
      case 'effect': withField('effects', e.effects && e.effects.length ? e.effects : null); return;
      case 'noise': withField('noise', e.noise); return;
      case 'envelope': withField('envelope', e.envelope); return;
      case 'ornament': withField('ornament', e.ornament); return;
    }
    throw new Error('no such edit: ' + e.kind);
  }

  // Strips undefined fields left by Object.assign over `undefined`.
  function clean(song, pi) {
    core.songChips.forEachCells(patternOf(song, pi), function (list) {
      list.forEach(function (c, r) {
        if (!c) return;
        Object.keys(c).forEach(function (k) { if (c[k] === undefined) delete c[k]; });
        if (!Object.keys(c).length) list[r] = null;
      });
    });
  }

  function edit(song, pi, where, e, opts) {
    opts = opts || {};
    var kind = core.blockKind(song, pi);
    if (kind === 'empty') kind = core.songKind(song);
    var out = result(kind);
    if (kind === 'parts') editParts(song, pi, where.channel, where.row, e, opts, out);
    else { editCells(song, pi, where.channel, where.row, e, opts, out); clean(song, pi); }
    return out;
  }

  // ---- the rolls' edits (Pro piano roll, Timeline roll) ------------------------------------

  function write(song, pi, e, opts) {
    opts = opts || {};
    var where = { channel: e.channel, row: e.row };
    if (e.kind === 'add') {
      var out = edit(song, pi, where, { kind: 'note', note: e.note }, opts);
      // A drawn note keeps its drawn length (every-view.md 8).
      if (out.kind === 'parts' && out.landed && e.length) {
        var n = findNote(song, pi, out.landed);
        if (n && n.length !== undefined) {
          n.length = Math.max(1, Math.min(e.length, patternOf(song, pi).rows - n.row));
          if (Array.isArray(n.cells)) { n.cells = n.cells.filter(function (c) { return c.at < n.length; }); tidyCells(n); }
        }
      } else if (out.kind === 'cells' && e.length) edit(song, pi, where, { kind: 'length', rows: e.length }, opts);
      return out;
    }
    if (e.kind === 'move') return edit(song, pi, where, { kind: 'move', row: e.to.row, channel: e.to.channel, note: e.to.note }, opts);
    if (e.kind === 'length') return edit(song, pi, where, { kind: 'length', rows: e.length }, opts);
    if (e.kind === 'delete') return edit(song, pi, where, { kind: 'delete', note: e.note }, opts);
    throw new Error('no such roll edit: ' + e.kind);
  }
  function findNote(song, pi, l) {
    var list = listOf(song, pi, l.part);
    if (l.part === 'chords') return list.filter(function (n) { return n.row === l.row; })[0] || null;
    return list[Number(l.key.split(':')[1])] || null;
  }

  // ---- block operations (3.3, the rows after the eleventh) ---------------------------------

  function inSel(sel, channel, row) {
    return row >= sel.rows[0] && row <= sel.rows[1] && channel >= sel.channels[0] && channel <= sel.channels[1];
  }
  // The written notes whose head (where they start) is heard inside the selection.
  function chosenNotes(song, pi, sel) {
    var out = [];
    var seen = {};
    core.partColumns.heard(song, pi).pieces.forEach(function (p) {
      if (!p.heard || !p.source || !inSel(sel, p.channel, p.row)) return;
      if (p.role !== 'head' && p.role !== 'counter' && p.role !== 'drum') return;
      if (seen[p.key]) return;
      seen[p.key] = true;
      notesOfSource(song, pi, p.source).forEach(function (n) { out.push({ part: p.source.part, note: n, channel: p.channel }); });
    });
    return out;
  }

  var isSpeed = function (f) { return !!f && f.type === 'speed'; };
  // A cell without its speed effects (a part note's cells never hold one:
  // the speed is the block's tempo cell), or null where nothing is left.
  function withoutSpeed(cell) {
    var c = copyOf(cell);
    if (Array.isArray(c.effects)) {
      c.effects = c.effects.filter(function (f) { return !isSpeed(f); });
      if (!c.effects.length) delete c.effects;
    }
    return Object.keys(c).length ? c : null;
  }
  // A column's note of a block of cells as a part note holding everything
  // the cells give it (D0k, 16 December 2026): its step, length and pitch,
  // its own cell's fields with the instrument, ornament and volume the
  // column carries to it (so it plays as it did), its volume as its
  // loudness, and the cells under it as its later steps. A column that
  // names no instrument before it plays the first of the list, named by
  // its id (FMT-033).
  function noteOfColumn(song, list, n) {
    var own = withoutSpeed(Object.assign({}, list[n.row] || {})) || {};
    delete own.note;
    var out = { row: n.row, length: n.length, note: n.note };
    var volume = own.volume !== undefined ? own.volume : n.volume;
    delete own.volume;
    if (volume !== undefined) out.loudness = volume;
    var first = { at: 0 };
    var ownInstrument = core.cellInstrument(song, own);
    core.clearCellInstrument(song, own);
    first.sample = ownInstrument !== undefined ? ownInstrument : n.sample !== undefined ? n.sample : Math.max(0, core.instrumentIdAt(song, 0));
    // Named as the song names its instruments (FMT-033).
    core.setCellInstrument(song, first, first.sample);
    if (own.ornament === undefined && n.ornament !== undefined && n.ornament !== 0) first.ornament = n.ornament;
    Object.keys(own).forEach(function (k) { first[k] = own[k]; });
    var cells = [first];
    for (var r = n.row + 1; r < n.row + n.length; r++) {
      var c = list[r] ? withoutSpeed(list[r]) : null;
      if (!c || c.note !== undefined) continue;
      cells.push(Object.assign({ at: r - n.row }, c));
    }
    out.cells = cells;
    return out;
  }
  // The cells a column of part notes is drawn as (the pasted cells form of
  // a block of parts): each note's own cell (its pitch, its own step's
  // fields, its loudness as the volume), its later cells, and a note off
  // where it ends before anything else starts; the lowest note of a chord.
  function cellsOfNotes(notes, height) {
    var col = [];
    for (var r = 0; r < height; r++) col.push(null);
    var starts = {};
    notes.forEach(function (n) { if (n.row >= 0 && n.row < height) starts[n.row] = true; });
    notes.slice().sort(function (a, b) { return a.row - b.row || a.note - b.note; }).forEach(function (n) {
      if (n.note === undefined || n.row < 0 || n.row >= height || (col[n.row] && col[n.row].note !== undefined)) return;
      var own = { note: n.note };
      (n.cells || []).forEach(function (c) {
        var cell = Object.assign({}, c);
        delete cell.at;
        if (c.at === 0) Object.keys(cell).forEach(function (k) { own[k] = cell[k]; });
        else if (n.row + c.at < height) col[n.row + c.at] = Object.assign(col[n.row + c.at] || {}, copyOf(cell));
      });
      if (n.loudness !== undefined) own.volume = n.loudness;
      col[n.row] = Object.assign(col[n.row] || {}, copyOf(own));
      var end = n.row + (n.length === undefined ? 1 : n.length);
      if (end < height && !starts[end]) col[end] = Object.assign(col[end] || {}, { note: 'off' });
    });
    return col;
  }

  function copy(song, pi, sel) {
    var kind = core.blockKind(song, pi);
    var p = patternOf(song, pi);
    var height = sel.rows[1] - sel.rows[0] + 1;
    var cells = [];
    for (var c = sel.channels[0]; c <= sel.channels[1]; c++) {
      var col = [];
      for (var r = sel.rows[0]; r <= sel.rows[1]; r++) col.push(copyOf(cellsOf(p, c)[r]) || null);
      cells.push(col);
    }
    var notes;
    var tempo = [];
    if (kind === 'parts') {
      notes = chosenNotes(song, pi, sel).map(function (x) {
        var n = copyOf(x.note);
        n.row -= sel.rows[0];
        return { part: x.part, channel: x.channel - sel.channels[0], note: n };
      });
      // The cells form: the notes drawn as cells, over the block's tempo cells.
      cells = cells.map(function (col, i) {
        var drawn = cellsOfNotes(notes.filter(function (x) { return x.channel === i && x.part !== 'drums'; }).map(function (x) { return x.note; }), height);
        return col.map(function (cell, j) {
          var speed = cell && Array.isArray(cell.effects) ? cell.effects.filter(isSpeed) : [];
          var d = drawn[j];
          if (!speed.length) return d;
          d = d || {};
          d.effects = (d.effects || []).concat(speed);
          return d;
        });
      });
    } else {
      notes = [];
      for (var ch = sel.channels[0]; ch <= sel.channels[1]; ch++) {
        var list = cellsOf(p, ch);
        core.channelParts.columnNotes(song, p, ch).forEach(function (n) {
          if (n.row < sel.rows[0] || n.row > sel.rows[1]) return;
          var x = noteOfColumn(song, list, n);
          x.row -= sel.rows[0];
          notes.push({ part: null, channel: ch - sel.channels[0], note: x });
        });
        for (var rr = sel.rows[0]; rr <= sel.rows[1]; rr++) {
          var sp = list[rr] && Array.isArray(list[rr].effects) ? list[rr].effects.filter(isSpeed) : [];
          if (sp.length) tempo.push({ channel: ch - sel.channels[0], row: rr - sel.rows[0], effects: copyOf(sp) });
        }
      }
    }
    return { kind: kind, from: kind === 'parts' ? 'parts' : 'cells', cells: cells, notes: notes, tempo: tempo };
  }
  // The instrument, ornament and volume a column of cells carries to row
  // `row` (from the block's start: the first instrument by its id, no
  // ornament, volume 15).
  function inForce(song, list, row) {
    var st = { sample: Math.max(0, core.instrumentIdAt(song, 0)), ornament: 0, volume: 15 };
    for (var r = 0; r < row; r++) {
      var c = list[r];
      if (!c) continue;
      var id = core.cellInstrument(song, c);
      if (id !== undefined) st.sample = id;
      ['ornament', 'volume'].forEach(function (k) { if (c[k] !== undefined) st[k] = c[k]; });
    }
    return st;
  }

  function paste(song, pi, where, clip, opts) {
    opts = opts || {};
    var kind = core.blockKind(song, pi);
    if (kind === 'empty') kind = core.songKind(song);
    var out = result(kind);
    var p = patternOf(song, pi);
    if (kind !== 'parts') {
      // The cells form, as today. Drawn from a block of parts, a note's
      // instrument, ornament and volume are written only where the column
      // does not already carry them to it, as a tracker writes them.
      clip.cells.forEach(function (col, i) {
        var c = where.channel + i;
        if (c > 2) return;
        col.forEach(function (cell, j) {
          var r = where.row + j;
          if (r >= p.rows || (opts.magic && cellsOf(p, c)[r])) return;
          var put = copyOf(cell) || null;
          if (put && clip.from === 'parts' && typeof put.note === 'number') {
            var st = inForce(song, cellsOf(p, c), r);
            if (core.cellInstrument(song, put) === st.sample) core.clearCellInstrument(song, put);
            ['ornament', 'volume'].forEach(function (k) { if (put[k] === st[k]) delete put[k]; });
          }
          // An instrument the clip names by `sample` is written as the song names it (FMT-033).
          if (put && put.sample !== undefined) core.setCellInstrument(song, put, put.sample);
          cellsOf(p, c)[r] = put;
          out.changed.push({ cell: [c, r] });
        });
      });
      return out;
    }
    // The tempo the cells held: the block's tempo cells, on the channel each lands on.
    (clip.tempo || []).forEach(function (x) {
      var r = where.row + x.row;
      var ch = Math.min(2, where.channel + x.channel);
      if (r >= p.rows) return;
      var cell = cellsOf(p, ch)[r] = cellsOf(p, ch)[r] || {};
      cell.effects = (cell.effects || []).filter(function (f) { return !isSpeed(f); }).concat(copyOf(x.effects));
      out.changed.push({ cell: [ch, r] });
    });
    var h = homes(song, pi);
    clip.notes.forEach(function (x) {
      var row = where.row + x.note.row;
      if (row >= p.rows) return;
      var ch = Math.min(2, where.channel + x.channel);
      // A note copied from a block of parts or a labelled block goes to its own part.
      var part = (clip.from === 'parts' || clip.from === 'labels') && x.part ? x.part : homePart(song, pi, ch, opts.lastPart);
      var list = listOf(song, pi, part);
      var n = copyOf(x.note);
      n.row = row;
      if (n.length !== undefined) n.length = Math.max(1, Math.min(n.length, p.rows - row));
      if (Array.isArray(n.cells)) { n.cells = n.cells.filter(function (c) { return n.length === undefined || c.at < n.length; }); tidyCells(n); }
      if (part === 'tune' || part === 'bass' || part === 'counter') {
        var same = list.filter(function (m) { return m.row === row; })[0];
        if (same) {
          if (opts.magic) return;
          list.splice(list.indexOf(same), 1);
        }
      } else if (opts.magic && list.some(function (m) { return m.row === row && (part !== 'drums' || m.drum === n.drum); })) return;
      list.push(n);
      out.changed.push(changedNote(song, pi, part, n));
    });
    out.homes = h;
    return out;
  }

  // Insert (by = 1) or delete (by = -1) a row: on one channel, the notes of
  // the parts whose home it is, from the row on; on the whole row, every
  // part, the tempo cells and the event markers; the chord track only by
  // whole bars.
  function shiftRows(song, pi, row, channel, by) {
    var kind = core.blockKind(song, pi);
    if (kind === 'empty') kind = core.songKind(song);
    var out = result(kind);
    var p = patternOf(song, pi);
    var shiftList = function (list) {
      var r;
      if (by > 0) { for (r = p.rows - 1; r > row; r--) list[r] = list[r - 1] || null; list[row] = null; }
      else { for (r = row; r < p.rows - 1; r++) list[r] = list[r + 1] || null; list[p.rows - 1] = null; }
    };
    if (kind !== 'parts') {
      (channel === null ? [0, 1, 2] : [channel]).forEach(function (c) { shiftList(cellsOf(p, c)); out.changed.push({ cell: [c, row] }); });
      return out;
    }
    var h = homes(song, pi);
    var parts = channel === null ? Object.keys(p.parts || {}) : Object.keys(h).filter(function (k) { return h[k] === channel && p.parts && p.parts[k]; });
    parts.forEach(function (part) {
      var list = listOf(song, pi, part);
      var keep = [];
      list.forEach(function (n) {
        var len = n.length === undefined ? 1 : n.length;
        if (n.row >= row) {
          if (by < 0 && n.row === row) { out.changed.push({ part: part, removed: true }); return; }
          n.row += by;
          if (n.row >= p.rows) { out.changed.push({ part: part, removed: true }); return; }
        } else if (n.row + len > row && n.length !== undefined) n.length = Math.max(1, n.length + by);
        if (n.length !== undefined) n.length = Math.max(1, Math.min(n.length, p.rows - n.row));
        if (Array.isArray(n.cells)) { n.cells = n.cells.filter(function (c) { return n.length === undefined || c.at < n.length; }); tidyCells(n); }
        keep.push(n);
      });
      partsOf(song, pi)[part] = keep;
      out.changed.push({ part: part, from: row });
    });
    if (channel === null) {
      [0, 1, 2].forEach(function (c) { shiftList(cellsOf(p, c)); });
      out.changed.push({ cells: 'tempo', from: row });
      if (Array.isArray(p.chords) && p.chords.length) out.notice = 'chords-stay';
    }
    return out;
  }
  function insertRow(song, pi, row, channel) { return shiftRows(song, pi, row, channel === undefined ? null : channel, 1); }
  function deleteRow(song, pi, row, channel) { return shiftRows(song, pi, row, channel === undefined ? null : channel, -1); }

  function transpose(song, pi, sel, semitones) {
    var kind = core.blockKind(song, pi);
    var out = result(kind);
    if (kind === 'parts') {
      chosenNotes(song, pi, sel).forEach(function (x) {
        if (x.part === 'drums') return;
        x.note.note = clampNote(x.note.note + semitones);
        out.changed.push(changedNote(song, pi, x.part, x.note));
      });
      return out;
    }
    var p = patternOf(song, pi);
    for (var c = sel.channels[0]; c <= sel.channels[1]; c++) {
      for (var r = sel.rows[0]; r <= sel.rows[1]; r++) {
        var cell = cellsOf(p, c)[r];
        if (cell && typeof cell.note === 'number') { cell.note = clampNote(cell.note + semitones); out.changed.push({ cell: [c, r] }); }
      }
    }
    return out;
  }

  // Fade (EDT-023) and Interpolate on volume: the loudness stepped from
  // `from` to `to` over the notes chosen, in order of start.
  function fade(song, pi, sel, from, to) {
    var kind = core.blockKind(song, pi);
    var out = result(kind);
    var step = function (i, n) { return n < 2 ? to : Math.round(from + (to - from) * i / (n - 1)); };
    if (kind === 'parts') {
      var chosen = chosenNotes(song, pi, sel).filter(function (x) { return x.part !== 'drums'; });
      var heads = [];
      chosen.forEach(function (x) { if (heads.indexOf(x.note.row) === -1) heads.push(x.note.row); });
      heads.sort(function (a, b) { return a - b; });
      chosen.forEach(function (x) {
        x.note.loudness = step(heads.indexOf(x.note.row), heads.length);
        out.changed.push(changedNote(song, pi, x.part, x.note));
      });
      return out;
    }
    var p = patternOf(song, pi);
    for (var c = sel.channels[0]; c <= sel.channels[1]; c++) {
      var rowsWith = [];
      for (var r = sel.rows[0]; r <= sel.rows[1]; r++) if (cellsOf(p, c)[r] && typeof cellsOf(p, c)[r].note === 'number') rowsWith.push(r);
      rowsWith.forEach(function (r2, i) { cellsOf(p, c)[r2].volume = step(i, rowsWith.length); out.changed.push({ cell: [c, r2] }); });
    }
    return out;
  }

  // Interpolate (interaction.md 1.4; 3.3's Interpolate row) on a block of
  // parts, over the written notes whose heads are heard in the selection, in
  // order of start (three heads at least; the first and the last are the
  // ends): 'volume' the loudness evenly from the first head's to the last's
  // (Fade's rule); 'effect' the numbers of the ends' first effects, when
  // both have one of the same kind, evenly on each head between, set through
  // the effect column (edit). The drums take neither. A block of cells is
  // the tracker's own (tracker-model.js interpolateBlock): nothing here.
  function interpolate(song, pi, sel, field) {
    var kind = core.blockKind(song, pi);
    var out = result(kind);
    if (kind !== 'parts') return out;
    var chosen = chosenNotes(song, pi, sel).filter(function (x) { return x.part !== 'drums'; });
    var heads = [];
    chosen.forEach(function (x) { if (heads.indexOf(x.note.row) === -1) heads.push(x.note.row); });
    heads.sort(function (a, b) { return a - b; });
    if (heads.length < 3) return out;
    var at = function (row) { return chosen.filter(function (x) { return x.note.row === row; })[0]; };
    var first = at(heads[0]);
    var last = at(heads[heads.length - 1]);
    if (field === 'volume') {
      var loud = function (x) { return x.note.loudness !== undefined ? x.note.loudness : core.partLoudnessOf(song, x.part); };
      return fade(song, pi, sel, loud(first), loud(last));
    }
    if (field !== 'effect') throw new Error('no such field to interpolate: ' + field);
    var e0 = effectsOfNote(first.note)[0];
    var e1 = effectsOfNote(last.note)[0];
    if (!e0 || !e1 || e0.type !== e1.type) return out;
    var keys = Object.keys(e0).filter(function (k) { return k !== 'type' && typeof e0[k] === 'number' && typeof e1[k] === 'number'; });
    if (!keys.length) return out;
    for (var i = 1; i < heads.length - 1; i++) {
      var fx = { type: e0.type };
      Object.keys(e0).forEach(function (k) { if (k !== 'type') fx[k] = keys.indexOf(k) >= 0 ? Math.round(e0[k] + (e1[k] - e0[k]) * i / (heads.length - 1)) : copyOf(e0[k]); });
      var x = at(heads[i]);
      var r = edit(song, pi, { channel: x.channel, row: heads[i] }, { kind: 'effect', effects: [fx] }, {});
      r.changed.forEach(function (c) { out.changed.push(c); });
      if (r.notice) out.notice = r.notice;
    }
    return out;
  }

  // Swap channels (EDT-023): in a song the planner plans (a song of parts, or
  // one holding a labelled block: core.planEdits.isLabelled, as a song of
  // only labelled blocks is a song of cells by core.songKind), the song's
  // channel order for the planner (EDT-028), song wide: every block (the
  // confirmation says so first: `everyBlock`; core.planEdits.swapChannels
  // writes the labelled blocks again); on a block of plain cells, its cells,
  // as today.
  function swapChannels(song, a, b, pi) {
    var labelled = function (i) { return !!core.planEdits && core.planEdits.isLabelled(song, i); };
    var planned = core.songKind(song) === 'parts' || (song.patterns || []).some(function (p, i) { return labelled(i); });
    var parts = planned && (pi === undefined || core.blockKind(song, pi) !== 'cells' || labelled(pi));
    var out = result(parts ? 'parts' : 'cells');
    if (parts) {
      song.planner = song.planner || {};
      // The order says which channel each of the planner's channels plays on: the two swap places.
      // Held by address (FMT-030): ['1A', '1C', '1B']; a and b are places on the parts' chip.
      var SC = core.songChips;
      var at = function (place) { return SC.addressOf(SC.indexOf(SC.PARTS_CHIP, place)); };
      var order = Array.isArray(song.planner.channels) ? song.planner.channels.slice() : [0, 1, 2].map(at);
      var ia = order.indexOf(at(a));
      var ib = order.indexOf(at(b));
      order[ia] = at(b);
      order[ib] = at(a);
      song.planner.channels = order;
      out.everyBlock = true;
      out.changed.push({ planner: 'channels' });
      return out;
    }
    var p = patternOf(song, pi);
    var S = core.songChips;
    var t = cellsOf(p, a);
    S.setCellsAt(p, S.addressOf(a), cellsOf(p, b));
    S.setCellsAt(p, S.addressOf(b), t);
    out.changed.push({ cell: [a, 0] }, { cell: [b, 0] });
    return out;
  }

  // ---- the grid's view of a block of parts (every-view.md 2.3, build job 5) ----

  // The tag of a note's sound in the instrument column: the part's sound
  // (T1 Tune, C1 Chords, B1 Bass, L1 counter line, D1 the kit), a palette
  // sound P1 to P9, PA ... (its place in the song's palette); a note playing
  // a song instrument shows that instrument's number, as a cell does.
  var PART_TAG = { tune: 'T1', chords: 'C1', bass: 'B1', counter: 'L1', drums: 'D1' };
  function soundTag(song, part, n) {
    var own = n && Array.isArray(n.cells) && n.cells[0] && n.cells[0].at === 0 ? n.cells[0] : null;
    var ownInstrument = own ? core.cellInstrument(song, own) : undefined;
    if (typeof ownInstrument === 'number') return { sample: ownInstrument };
    if (n && n.sound !== undefined && typeof n.sound !== 'object') {
      var e = core.paletteEntry ? core.paletteEntry(song, n.sound) : null;
      if (e && e.kind === 'instrument' && typeof e.sample === 'number') return { sample: e.sample };
      var at = (song.palette || []).indexOf(e);
      if (at >= 0) return { tag: 'P' + (at + 1).toString(36).toUpperCase() };
    }
    return { tag: PART_TAG[part] || 'T1' };
  }
  // A note's effects in the effect column's form (cell effects): its
  // one-effect fields, its own move, then its own step's cell effects.
  function effectsOfNote(n) {
    var out = [];
    if (!n) return out;
    var as = core.noteFieldsAsCell || {};
    ['toneSlide', 'portamento', 'soundFrom', 'patternFrom', 'onOff', 'buzzSlide'].forEach(function (k) {
      if (n[k] !== undefined && as[k]) { var x = as[k](n[k]); if (x.effect) out.push(x.effect); }
    });
    if (n.move !== undefined && n.move !== null) {
      if (typeof n.move === 'object' && n.move.type && core.MOVE_EFFECTS && core.MOVE_EFFECTS[n.move.type] !== undefined) out.push(copyOf(n.move));
      else if (typeof n.move === 'number') out.push({ type: 'move', frames: 1, move: n.move });
    }
    var own = Array.isArray(n.cells) && n.cells[0] && n.cells[0].at === 0 ? n.cells[0] : null;
    if (own && Array.isArray(own.effects)) own.effects.forEach(function (e) { out.push(copyOf(e)); });
    return out;
  }
  // The drum grid's levels as a cell's volume (the top of each band of hitsOfCells).
  var LEVEL_VOLUME = { 1: 10, 2: 13, 3: 15 };

  // The cells a block of parts would hold if it were written as a tracker
  // song of what is heard, built from the heard pieces; drawn, never stored.
  //   drawn(song, patternIndex) -> { kind, channels: [channel][row] -> null | drawn cell, noise: [row] -> n | null }
  // A drawn cell: { role: 'head' | 'rest' | 'echo' | 'counter' | 'thicken' | 'drum' | 'off', part, key,
  //   note (the pitch: a chord's lowest heard note; null for a drum and an off), drum (a hit's drum),
  //   chord (true on a chord), tag ('T1' ...) or sample (a song instrument), envelope (its own step's), ornament
  //   (its own step's), volume (absent: 15), effects (cell form; the row's tempo cells after them), also
  //   (what else starts on that row of that channel: [{ role, part, key, note, drum, frames }]), frames }.
  // `R--` (role 'off') where a written end leaves the channel silent before anything else starts there.
  function drawn(song, pi) {
    var p = patternOf(song, pi);
    var rows = p.rows;
    var kind = core.blockKind(song, pi);
    var out = { kind: kind, channels: core.songChips.cellAddresses(p).map(function () { var a = []; for (var r = 0; r < rows; r++) a.push(null); return a; }), noise: [] };
    for (var rn = 0; rn < rows; rn++) out.noise.push(null);
    if (kind !== 'parts') return out;
    var h = core.partColumns.heard(song, pi);
    var parts = p.parts || {};
    // The chord notes left out (shared or merged): a chord shows its lowest heard note.
    var leftOut = {};
    h.pieces.forEach(function (q) { if (q.role === 'shared' && q.key) (leftOut[q.key] = leftOut[q.key] || []).push(q.note); });
    function describe(q) {
      var src = q.source || {};
      var of = src.part === 'echo' || src.part === 'thicken' ? src.of : src;
      var part = of && of.part ? of.part : null;
      var n = of ? noteOfSource(song, pi, of) : null;
      var d = { role: q.role, part: q.role === 'echo' || q.role === 'thicken' ? q.role : part, of: q.role === 'echo' || q.role === 'thicken' ? part : undefined,
        key: q.key, note: q.note, frames: q.to - q.from };
      if (q.role === 'drum') {
        var hit = parts.drums ? parts.drums[src.index] : null;
        d.note = null;
        d.drum = hit ? hit.drum : null;
        d.tag = 'D1';
        d.volume = hit && hit.cells && hit.cells[0] && hit.cells[0].at === 0 && hit.cells[0].volume !== undefined ? hit.cells[0].volume : LEVEL_VOLUME[hit && hit.level ? hit.level : 2];
        d.effects = [];
        return d;
      }
      if (part === 'chords' && of.indexes) {
        var gone = (leftOut[q.key] || []).slice();
        var heardNotes = of.indexes.map(function (i) { return parts.chords[i] ? parts.chords[i].note : null; }).filter(function (x) {
          if (x === null) return false;
          var at = gone.indexOf(x);
          if (at !== -1) { gone.splice(at, 1); return false; }
          return true;
        });
        if (heardNotes.length && q.role === 'head') d.note = Math.min.apply(null, heardNotes);
        d.chord = true;
      }
      var t = soundTag(song, part, n);
      if (t.sample !== undefined) d.sample = t.sample; else d.tag = t.tag;
      var own = n && Array.isArray(n.cells) && n.cells[0] && n.cells[0].at === 0 ? n.cells[0] : null;
      if (own && own.envelope !== undefined) d.envelope = copyOf(own.envelope);
      if (own && own.ornament !== undefined) d.ornament = own.ornament;
      d.volume = own && own.volume !== undefined ? own.volume : (n && n.loudness !== undefined ? n.loudness : 15);
      d.effects = effectsOfNote(n);
      if (q.role === 'head' || q.role === 'counter') {
        var noise = own && own.noise !== undefined ? own.noise : (n && n.baseNoise !== undefined ? n.baseNoise : null);
        if (noise !== null && out.noise[q.row] === null) out.noise[q.row] = noise;
      }
      return d;
    }
    // A rest piece is drawn after a turn (something else heard on its channel since the note's last
    // piece) or a hop (its last piece on another channel); a gap of the note's own (its on and off, its
    // sound's silence) is a held note, drawn as nothing, as a tracker shows it.
    var lastPiece = {};
    function ownGap(q) {
      var prev = lastPiece[q.key];
      if (!prev || prev.channel !== q.channel) return false;
      return !h.pieces.some(function (o) { return o !== q && o.channel === q.channel && o.key !== q.key && o.heard !== false && o.role !== 'shared' && o.from < q.from && o.to > prev.to; });
    }
    h.pieces.forEach(function (q) {
      if (q.heard === false || q.role === 'shared' || q.row >= rows || !out.channels[q.channel]) return;
      // A drum roll's quick hits are its written hit's.
      if (q.role === 'drum' && q.source && q.source.roll) return;
      var skip = q.role === 'rest' && ownGap(q);
      if (q.key) lastPiece[q.key] = q;
      if (skip) return;
      var d = describe(q);
      var col = out.channels[q.channel];
      if (!col[q.row]) { d.also = []; col[q.row] = d; } else col[q.row].also.push({ role: d.role, part: d.part, key: d.key, note: d.note, drum: d.drum, frames: d.frames });
    });
    // R--: a written end that leaves the channel silent before anything else starts there.
    var last = {};
    h.pieces.forEach(function (q) {
      if (q.heard === false || !q.key || (q.role !== 'head' && q.role !== 'rest' && q.role !== 'counter')) return;
      if (!last[q.key] || q.to > last[q.key].to) last[q.key] = q;
    });
    Object.keys(last).forEach(function (key) {
      var q = last[key];
      var n = noteOfSource(song, pi, q.source);
      if (!n) return;
      var end = n.row + (n.length === undefined ? 1 : n.length);
      if (end <= q.row || end >= rows) return;
      var col = out.channels[q.channel];
      if (!col || col[end]) return;
      var at = h.starts[end];
      var busy = h.pieces.some(function (o) { return o.channel === q.channel && o.heard !== false && o.role !== 'shared' && o.key !== key && o.from <= at && at < o.to; });
      if (busy) return;
      col[end] = { role: 'off', part: q.source.part, key: key, note: null, also: [] };
    });
    // The row's tempo cells, from the real cells (a parts block reads them).
    core.songChips.forEachCells(p, function (list, a, c) {
      for (var r = 0; r < rows; r++) {
        var cell = list[r];
        var speed = cell && Array.isArray(cell.effects) ? cell.effects.filter(isSpeed) : [];
        if (!speed.length) continue;
        var d = out.channels[c][r] || (out.channels[c][r] = { role: 'tempo', part: null, key: null, note: null, also: [], effects: [] });
        d.effects = (d.effects || []).concat(copyOf(speed));
      }
    });
    return out;
  }

  core.partCells = Object.freeze({
    homes: homes, homePart: homePart, at: at, edit: edit,
    copy: copy, paste: paste, insertRow: insertRow, deleteRow: deleteRow,
    transpose: transpose, fade: fade, interpolate: interpolate, swapChannels: swapChannels, drawn: drawn
  });
  // The rolls' edits beside the heard pieces (part-columns.js).
  core.partColumns = Object.freeze(Object.assign({}, core.partColumns, { write: write }));
})();
