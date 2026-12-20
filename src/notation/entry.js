// SPDX-License-Identifier: GPL-3.0-or-later
// Entering notes in notation (NOT-003, docs/15-notation-and-tab.md section
// 5): the lengths the duration bar offers, the rows each fills, the letter
// keys, and the edits a note, a rest, a tie and a sharp, flat or natural
// make to the song. Pure: no page; the caller makes each one an undoable
// edit of the block it touches. Loaded on first use (the notation group),
// after pitch.js.
//
//   App.notation.ENTRY_VALUES: whole to sixteenth, keys 1 to 5 in order
//   App.notation.valueForDigit('1'..'5') -> a value, or null
//   App.notation.entryRows(song, value, dotted) -> the rows the length
//     fills at the song's rows per beat and time signature, or 0 when that
//     is not a whole number of rows
//   App.notation.letterNote(letter, fifths, near) -> the note a letter key
//     enters: its sharp or flat from the key signature, in the octave
//     nearest `near` (up when both are as near); null for a key that is not A to G
//   App.notation.padKeys(octave) -> [{ letter, note, black, after }]: the
//     touch pad's one octave from C: seven white keys then five black ones
//     (the C sharp as C, its letter the white key it follows; `after` is
//     the index of the white key a black one sits after)
//   App.notation.lineNote(line, fifths) -> the note on a staff position
//     (octave * 7 + letter, C 0 to B 6) with the key's sharp or flat, or null
//   App.notation.staffTarget(staffId) -> { channel } or { part }, or null
//     for a staff that does not take notes this way (the drums)
//   A place is { position, row, staff }: the song-order entry, the row in
//   its block and the staff written to.
//   App.notation.enterNote(song, place, { note, rows, sample }) -> the
//     place after the note { position, row }, or null
//   App.notation.enterRest(song, place, rows) -> the place after, or null
//   App.notation.tieOn(song, place, rows) -> the place after, or null when
//     no note sounds up to the place
//   App.notation.noteBefore(song, place) -> { position, row, note } of the
//     note starting at or before the place in its block, or null
//   App.notation.alterBefore(song, place, semitones) -> true if changed
//   App.notation.naturalBefore(song, place, fifths) -> true if changed: the
//     note as the key spells it, its sharp or flat taken off (one of the
//     key's own too, as a natural sign does)
//
// Our own rules:
// - A channel's note is written on the first row of its length; the notes
//   on the other rows of that length are taken out (volumes and effects
//   stay), and a note off goes on the row after it unless a note is there
//   (the setting "End notes with note-off" is not built: always on).
// - A part's note replaces the part's notes starting under it and cuts one
//   sounding into it.
// - Nothing runs past its block: a length is cut at the block's end, and
//   the place moves on to the next song-order entry (or stays on the last
//   row of the last one).
// - A rest takes the notes out of its rows; on a channel it ends a note
//   sounding into it with a note off.
// - A tie holds on the note sounding up to the place for the length.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var notation = App.notation = App.notation || {};

  var ENTRY_VALUES = ['whole', 'half', 'quarter', 'eighth', '16th'];
  var QUARTERS = { whole: 4, half: 2, quarter: 1, eighth: 0.5, '16th': 0.25 };
  var CHANNELS = { A: 0, B: 1, C: 2, D: 3 };
  var PARTS = { tune: true, chords: true, bass: true };
  var LETTER_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  var NOTE_MIN = 0;
  var NOTE_MAX = 119;   // [P: the highest note the tracker writes, B-9, tracker-basics.js]

  function valueForDigit(d) {
    var i = Number(d) - 1;
    return /^[1-5]$/.test(String(d)) ? ENTRY_VALUES[i] : null;
  }

  function entryRows(song, value, dotted) {
    var ts = song.timeSignature && song.timeSignature.unit > 0 ? song.timeSignature : { unit: 4 };
    var rpb = song.rowsPerBeat > 0 ? song.rowsPerBeat : 4;
    var rows = QUARTERS[value] * rpb * ts.unit / 4 * (dotted ? 1.5 : 1);
    return rows >= 1 && Math.abs(rows - Math.round(rows)) < 1e-9 ? Math.round(rows) : 0;
  }

  function letterNote(letter, fifths, near) {
    var l = String(letter).toUpperCase();
    if (!Object.prototype.hasOwnProperty.call(LETTER_PC, l)) return null;
    var pc = LETTER_PC[l] + (notation.keyAlters ? notation.keyAlters(fifths || 0)[l] : 0);
    var best = null;
    for (var octave = 0; octave <= 10; octave++) {
      var n = octave * 12 + pc;
      if (n < NOTE_MIN || n > NOTE_MAX) continue;
      if (best === null || Math.abs(n - near) <= Math.abs(best - near)) best = n;   // an even way up or down goes up
    }
    return best;
  }

  function lineNote(line, fifths) {
    if (!(line >= 0)) return null;
    var letter = 'CDEFGAB'.charAt(line % 7);
    var n = (Math.floor(line / 7) + 1) * 12 + LETTER_PC[letter] + (notation.keyAlters ? notation.keyAlters(fifths || 0)[letter] : 0);
    return n >= NOTE_MIN && n <= NOTE_MAX ? n : null;
  }

  function staffTarget(id) {
    if (Object.prototype.hasOwnProperty.call(CHANNELS, id)) return { channel: CHANNELS[id] };
    return PARTS[id] ? { part: id } : null;
  }

  function blockOf(song, place) {
    var pi = song.positions[place.position];
    var p = pi === undefined ? null : song.patterns[pi];
    return p && place.row >= 0 && place.row < p.rows ? p : null;
  }

  function after(song, place, end) {
    var p = blockOf(song, place);
    if (end < p.rows) return { position: place.position, row: end };
    if (place.position + 1 < song.positions.length) return { position: place.position + 1, row: 0 };
    return { position: place.position, row: p.rows - 1 };
  }

  // ---- a channel's cells

  function column(p, ch) {
    return App.core.songChips.cellsOfChannel(p, ch);
  }
  function noteOut(col, r) {
    var c = col[r];
    if (!c || c.note === undefined) return;
    var rest = Object.assign({}, c);
    delete rest.note;
    delete rest.sample;
    // A sound named by id (an instrument, FMT-033, or any other) goes with its note.
    delete rest.sound;
    delete rest.keepSlide;
    col[r] = Object.keys(rest).length ? rest : null;
  }
  function hasNote(col, r) { return !!(col[r] && col[r].note !== undefined); }
  // The note sounding into row r from above in the block, or null.
  function heldInto(col, r) {
    for (var i = r - 1; i >= 0; i--) {
      if (hasNote(col, i)) return typeof col[i].note === 'number' ? i : null;
    }
    return null;
  }
  function clearSpan(col, from, end) { for (var r = from; r < end; r++) noteOut(col, r); }
  function offAt(col, r, song) {
    if (r >= col.length || hasNote(col, r)) return;
    col[r] = Object.assign({}, col[r] || {}, { note: App.core.noteEndAt(col, r, song) });
  }

  // ---- a part's notes

  function partList(p, part, make) {
    p.parts = p.parts || (make ? {} : null);
    if (!p.parts) return null;
    if (!Array.isArray(p.parts[part])) { if (!make) return null; p.parts[part] = []; }
    return p.parts[part];
  }
  // Takes the notes starting in [from, end) out and cuts one sounding into from.
  function clearPart(list, from, end) {
    for (var i = list.length - 1; i >= 0; i--) {
      var n = list[i];
      if (n.row >= from && n.row < end) list.splice(i, 1);
      else if (n.row < from && n.row + n.length > from) n.length = from - n.row;
    }
  }
  function sortPart(list) { list.sort(function (a, b) { return a.row - b.row || a.note - b.note; }); }

  function span(song, place, rows) {
    var p = blockOf(song, place);
    var target = staffTarget(place.staff);
    if (!p || !target || !(rows >= 1)) return null;
    return { p: p, target: target, end: Math.min(p.rows, place.row + rows) };
  }

  function enterNote(song, place, entry) {
    var s = span(song, place, entry.rows);
    if (!s || typeof entry.note !== 'number' || entry.note < NOTE_MIN || entry.note > NOTE_MAX) return null;
    if (s.target.part) {
      var list = partList(s.p, s.target.part, true);
      clearPart(list, place.row, s.end);
      list.push({ row: place.row, length: s.end - place.row, note: entry.note });
      sortPart(list);
    } else {
      var col = column(s.p, s.target.channel);
      if (!col) return null;
      clearSpan(col, place.row + 1, s.end);
      var cell = Object.assign({}, col[place.row] || {}, { note: entry.note });
      if (typeof entry.sample === 'number') App.core.setCellInstrument(song, cell, entry.sample);
      col[place.row] = cell;
      offAt(col, s.end, song);
    }
    return after(song, place, s.end);
  }

  function enterRest(song, place, rows) {
    var s = span(song, place, rows);
    if (!s) return null;
    if (s.target.part) {
      var list = partList(s.p, s.target.part, false);
      if (list) clearPart(list, place.row, s.end);
    } else {
      var col = column(s.p, s.target.channel);
      if (!col) return null;
      clearSpan(col, place.row, s.end);
      if (heldInto(col, place.row) !== null) offAt(col, place.row, song);
    }
    return after(song, place, s.end);
  }

  function tieOn(song, place, rows) {
    var s = span(song, place, rows);
    if (!s) return null;
    if (s.target.part) {
      var list = partList(s.p, s.target.part, false);
      var held = list ? list.filter(function (n) { return n.row < place.row && n.row + n.length === place.row; }) : [];
      if (!held.length) return null;
      clearPart(list, place.row, s.end);
      held.forEach(function (n) { n.length = s.end - n.row; });
    } else {
      var col = column(s.p, s.target.channel);
      if (!col) return null;
      var c = col[place.row];
      if (c && typeof c.note === 'number') return null;
      // The note before, ended by nothing or by a note off on this row.
      var from = null;
      for (var i = place.row - 1; i >= 0 && from === null; i--) if (hasNote(col, i)) from = typeof col[i].note === 'number' ? i : -1;
      if (from === null || from < 0) return null;
      clearSpan(col, place.row, s.end);
      offAt(col, s.end, song);
    }
    return after(song, place, s.end);
  }

  // The note starting at or before the place in its block: a channel's
  // cell, or a part's note (the highest of a chord).
  function found(song, place) {
    var p = blockOf(song, place);
    var target = staffTarget(place.staff);
    if (!p || !target) return null;
    if (target.part) {
      var list = partList(p, target.part, false) || [];
      var best = null;
      list.forEach(function (n) { if (n.row <= place.row && (!best || n.row > best.row || (n.row === best.row && n.note > best.note))) best = n; });
      return best ? { get: function () { return best.note; }, set: function (v) { best.note = v; }, row: best.row } : null;
    }
    var col = column(p, target.channel);
    for (var r = place.row; col && r >= 0; r--) {
      if (col[r] && typeof col[r].note === 'number') {
        var at = r;
        return { get: function () { return col[at].note; }, set: function (v) { col[at] = Object.assign({}, col[at], { note: v }); }, row: r };
      }
    }
    return null;
  }

  function noteBefore(song, place) {
    var f = found(song, place);
    return f ? { position: place.position, row: f.row, note: f.get() } : null;
  }

  function setNote(f, v) {
    if (!f || v < NOTE_MIN || v > NOTE_MAX || v === f.get()) return false;
    f.set(v);
    return true;
  }

  function alterBefore(song, place, semitones) {
    var f = found(song, place);
    return f ? setNote(f, f.get() + semitones) : false;
  }

  function naturalBefore(song, place, fifths) {
    var f = found(song, place);
    if (!f) return false;
    var sp = notation.spellPitch(f.get(), fifths || 0);
    return sp.alter ? setNote(f, f.get() - sp.alter) : false;
  }

  var PAD_WHITE = [['C', 0], ['D', 2], ['E', 4], ['F', 5], ['G', 7], ['A', 9], ['B', 11]];
  function padKeys(octave) {
    var base = (octave + 1) * 12;
    var keys = PAD_WHITE.map(function (w) { return { letter: w[0], note: base + w[1], black: false, after: -1 }; });
    PAD_WHITE.forEach(function (w, i) {
      if (i === 2 || i === 6) return;   // no black key between E and F or B and C
      keys.push({ letter: w[0], note: base + w[1] + 1, black: true, after: i });
    });
    return keys;
  }

  notation.ENTRY_VALUES = ENTRY_VALUES;
  notation.padKeys = padKeys;
  notation.valueForDigit = valueForDigit;
  notation.entryRows = entryRows;
  notation.letterNote = letterNote;
  notation.lineNote = lineNote;
  notation.staffTarget = staffTarget;
  notation.enterNote = enterNote;
  notation.enterRest = enterRest;
  notation.tieOn = tieOn;
  notation.noteBefore = noteBefore;
  notation.alterBefore = alterBefore;
  notation.naturalBefore = naturalBefore;
})();
