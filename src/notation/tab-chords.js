// SPDX-License-Identifier: GPL-3.0-or-later
// Chords in a tab part (NOT-013, roadmap M4.19;
// docs/design/tab-song-building.md sections 3 and 4): a chord typed on the
// strings of a channel's tab plays on that one channel as a Strum (its
// notes one after another, fast, over and over: an ornament made from the
// chord's shape) or a Power chord (root and fifth, one shape for every
// chord); each shape's ornament is made once and reused, and the shapes
// are counted against the song's limit. Pure: no page. Loaded on first use
// (the notation group), after tab.js.
//
//   App.notation.POWER_SHAPE: a power chord's semitones over its root
//   App.notation.CHORD_SHAPES_MAX: the ornaments a song has for shapes
//   App.notation.chordShape(ornament) -> { offsets, frames } when the
//     ornament is a chord's shape, else null
//   App.notation.strumSteps(offsets, frames) -> the ornament's steps
//   App.notation.chordOrnament(song, offsets, frames) -> the index of the
//     ornament with those steps, made if the song has none; null when the
//     song has no room for another (the song is then unchanged)
//   App.notation.chordShapes(song) -> { used, max, full }
//   App.notation.tabChords(song, channel, { kept }) -> { step: offsets }
//     for each note of the channel that plays a chord shape; kept: a
//     power chord shows the shape typed for it, when the part keeps one
//   App.notation.setStrumSpeed(song, staffId, frames) -> true if the song
//     changed: the part's strum speed (1 to 8 frames a note), and every
//     strum of its channel played at it; false, and nothing changed, when
//     a full song has no room for the new shapes
//   App.notation.partTakesChords(staffId) -> true for the Chords part
//   App.notation.writePartChord(song, place, notes) -> true if the song
//     changed: the Chords part's notes starting at place made `notes`,
//     each as long as the longest there; false when none start there
//   App.notation.writeTabChord(song, place, channel, notes, way) ->
//     { done, full }: the note starting at place ({ position, row }) made
//     the chord `notes` (one note: an ordinary note); way 'strum' or
//     'power'. full: refused because the song has no room for its shape.
//   App.notation.setChordWay(song, staffId, way) -> true if the song
//     changed: the staff's setting, and every chord of its channel played
//     that way; false, and nothing changed, when a full song has no room
//     for the shape even with the ones these chords leave
//
// Our own rules:
// - A chord's shape is an ornament that loops from its start and holds
//   each of two to eight different notes, lowest first, for the same
//   number of frames, no two a semitone apart (that is a slide), all
//   within 48 semitones.
// - An ornament stays on a channel until a cell changes it, so writing a
//   chord also writes, on the channel's next note, the ornament that note
//   played before, when it did not say its own. A note going back to one
//   note loses the chord's ornament; an ornament of its own that is not a
//   chord is kept.
// - A strum holds each note for the part's strum speed (song.tab, 2
//   frames unless set); a power chord one frame a note.
// - While the part plays power chords, the shapes typed are kept in the
//   part's tab setting by step, shown in the tab, and played again when
//   it goes back to Strum.
// - The Chords part takes chords as more notes of the part at a step; the
//   Tune and Bass parts stay one note at a time.
// - Shapes the tab made (named by their semitones, "0 7 12") that no
//   cell uses any more are taken out of the song after each change, and
//   the cells' ornament numbers moved down to match.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var notation = App.notation = App.notation || {};

  var POWER_SHAPE = Object.freeze([0, 7]);  // [P: the Band set's Power chord sound, arp 0 7, src/presets/sound-library.js]
  var POWER_FRAMES = 1;      // [P: the same sound, one frame a note]
  var ORNAMENTS = App.core.SONG_LIMITS.ornaments;   // the song's own, the empty one first (FMT-039; core.SONG_LIMITS)
  var CHORD_SHAPES_MAX = ORNAMENTS - 1;   // [C: 255 - the empty ornament = 254]
  var NOTES_MAX = 8;         // [A: as many notes as the most strings a tab has, tab.js STRINGS_MAX]
  var SPAN_MAX = 48;         // [A: a 24-fret guitar's whole range, E2 to E6]
  var CHANNELS = { A: 0, B: 1, C: 2, D: 3 };
  var LETTERS = ['A', 'B', 'C', 'D'];
  var OURS = /^\d+( \d+)+$/;

  function chordShape(orn) {
    if (!orn || orn.loop !== 0 || !Array.isArray(orn.steps) || !orn.steps.length) return null;
    var offsets = [];
    var runs = [];
    orn.steps.forEach(function (v, i) {
      if (i > 0 && v === orn.steps[i - 1]) runs[runs.length - 1] += 1;
      else { offsets.push(v); runs.push(1); }
    });
    if (offsets.length < 2 || offsets.length > NOTES_MAX || offsets[0] !== 0) return null;
    for (var i = 1; i < offsets.length; i++) if (offsets[i] - offsets[i - 1] < 2) return null;
    if (offsets[offsets.length - 1] > SPAN_MAX) return null;
    if (runs.some(function (r) { return r !== runs[0]; })) return null;
    return { offsets: offsets, frames: runs[0] };
  }

  function strumSteps(offsets, frames) {
    var steps = [];
    offsets.forEach(function (o) { for (var f = 0; f < frames; f++) steps.push(o); });
    return steps;
  }

  function findOrnament(song, steps) {
    var want = JSON.stringify(steps);
    for (var i = 1; i < song.ornaments.length; i++) {
      var o = song.ornaments[i];
      if (o && o.loop === 0 && JSON.stringify(o.steps) === want) return i;
    }
    return null;
  }

  function chordOrnament(song, offsets, frames) {
    var steps = strumSteps(offsets, frames);
    var found = findOrnament(song, steps);
    if (found !== null) return found;
    if (song.ornaments.length >= ORNAMENTS) return null;
    song.ornaments.push({ name: offsets.join(' '), loop: 0, steps: steps });
    return song.ornaments.length - 1;
  }

  function chordShapes(song) {
    var used = 0, other = 0;
    song.ornaments.forEach(function (o, i) {
      if (i === 0) return;
      if (chordShape(o)) used += 1; else other += 1;
    });
    return { used: used, max: CHORD_SHAPES_MAX - other, full: song.ornaments.length >= ORNAMENTS };
  }

  // Each note cell of a channel in song order, with the ornament it plays.
  function eachNote(song, ch, fn) {
    var heard = 0, step = 0;
    song.positions.forEach(function (pi, position) {
      var p = song.patterns[pi];
      var col = (p && App.core.songChips.cellsOfChannel(p, ch)) || [];
      for (var row = 0; row < p.rows; row++) {
        var cell = col[row];
        var before = heard;
        if (cell && cell.ornament !== undefined) heard = cell.ornament;
        if (cell && typeof cell.note === 'number') fn({ cell: cell, position: position, row: row, step: step + row, heard: heard, before: before });
      }
      step += p.rows;
    });
  }

  function tabChords(song, ch, o) {
    var out = {};
    var kept = o && o.kept ? keptShapes(song, LETTERS[ch]) : {};
    eachNote(song, ch, function (n) {
      var shape = chordShape(song.ornaments[n.heard]);
      if (shape) out[n.step] = isPower(shape) && kept[n.step] ? kept[n.step] : shape.offsets;
    });
    return out;
  }

  // Takes out the shapes the tab made that no cell uses, moving the cells' numbers down.
  function prune(song) {
    var used = {};
    song.patterns.forEach(function (p) {
      App.core.songChips.forEachCells(p, function (col) { (col || []).forEach(function (c) { if (c && c.ornament !== undefined) used[c.ornament] = true; }); });
    });
    for (var i = song.ornaments.length - 1; i >= 1; i--) {
      var o = song.ornaments[i];
      if (used[i] || !o || !OURS.test(o.name) || !chordShape(o)) continue;
      song.ornaments.splice(i, 1);
      song.patterns.forEach(function (p) {
        App.core.songChips.forEachCells(p, function (col) { (col || []).forEach(function (c) { if (c && c.ornament > i) c.ornament -= 1; }); });
      });
    }
  }

  function sameList(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  function isPower(shape) { return shape.frames === POWER_FRAMES && sameList(shape.offsets, POWER_SHAPE); }
  function keptShapes(song, staffId) {
    var own = song.tab && song.tab[staffId];
    return (own && own.shapes) || {};
  }
  function snapshot(song) { return JSON.stringify({ tab: song.tab, ornaments: song.ornaments, patterns: song.patterns }); }
  function restore(song, snap) {
    var was = JSON.parse(snap);
    if (was.tab === undefined) delete song.tab; else song.tab = was.tab;
    song.ornaments = was.ornaments;
    song.patterns = was.patterns;
  }

  function writeTabChord(song, place, ch, notes, way) {
    var p = song.patterns[song.positions[place.position]];
    var cell = p && App.core.songChips.cellsOfChannel(p, ch) ? App.core.songChips.cellsOfChannel(p, ch)[place.row] : null;
    if (!cell || typeof cell.note !== 'number' || !notes.length) return { done: false, full: false };
    var staffId = LETTERS[ch];
    var list = [];
    notes.forEach(function (m) { if (list.indexOf(m) === -1) list.push(m); });
    list.sort(function (a, b) { return a - b; });
    // What this note and the next one play now.
    var here = null, next = null;
    eachNote(song, ch, function (n) {
      if (here && !next) next = n;
      if (!here && n.position === place.position && n.row === place.row) here = n;
    });
    if (!here) return { done: false, full: false };
    var ornament;
    var typed = null;
    if (list.length === 1) {
      ornament = chordShape(song.ornaments[here.heard]) ? (here.before === 0 ? undefined : 0) : cell.ornament;
    } else {
      var power = way === 'power';
      typed = list.map(function (m) { return m - list[0]; });
      ornament = power ? chordOrnament(song, POWER_SHAPE, POWER_FRAMES) : chordOrnament(song, typed, notation.tabOptions(song, staffId).strum);
      if (ornament === null) return { done: false, full: true };
      if (!power) typed = null;
    }
    var nextPlays = next ? next.heard : null;
    cell.note = list[0];
    if (ornament === undefined) delete cell.ornament; else cell.ornament = ornament;
    var nowHeard = ornament === undefined ? here.before : ornament;
    if (next && next.cell.ornament === undefined && nextPlays !== nowHeard) next.cell.ornament = nextPlays;
    prune(song);
    // The shape typed is kept while the part plays power chords.
    if (typed || keptShapes(song, staffId)[here.step]) notation.setTab(song, staffId, { shape: { step: here.step, offsets: typed } });
    return { done: true, full: false };
  }

  // Rewrites the chords of a staff's channel: pick(shape, step) gives
  // each one's new { offsets, frames }, or null to leave it. All or
  // nothing: false, and the song as it was, when a shape has no room.
  function rechord(song, staffId, pick) {
    var ch = CHANNELS[staffId];
    var snap = snapshot(song);
    var todo = [], seen = [];
    eachNote(song, ch, function (n) {
      if (n.cell.ornament === undefined || seen.indexOf(n.cell) !== -1) return;
      var shape = chordShape(song.ornaments[n.cell.ornament]);
      if (!shape) return;
      seen.push(n.cell);
      var want = pick(shape, n.step);
      if (want && !(want.frames === shape.frames && sameList(want.offsets, shape.offsets))) todo.push({ cell: n.cell, want: want });
    });
    if (!todo.length) return true;
    todo.forEach(function (x) { delete x.cell.ornament; });
    prune(song);
    for (var i = 0; i < todo.length; i++) {
      var index = chordOrnament(song, todo[i].want.offsets, todo[i].want.frames);
      if (index === null) { restore(song, snap); return false; }
      todo[i].cell.ornament = index;
    }
    prune(song);
    return true;
  }

  function setChordWay(song, staffId, way) {
    if (CHANNELS[staffId] === undefined || (way !== 'strum' && way !== 'power')) return false;
    var before = JSON.stringify([song.tab || null, song.ornaments, song.patterns]);
    var frames = notation.tabOptions(song, staffId).strum;
    var kept = keptShapes(song, staffId);
    var record = {};
    var ok = rechord(song, staffId, function (shape, step) {
      if (way === 'power') {
        if (!isPower(shape)) record[step] = shape.offsets;
        return { offsets: POWER_SHAPE, frames: POWER_FRAMES };
      }
      return isPower(shape) ? { offsets: kept[step] || POWER_SHAPE, frames: frames } : null;
    });
    if (!ok) return false;
    if (way === 'power') Object.keys(record).forEach(function (step) { notation.setTab(song, staffId, { shape: { step: step, offsets: record[step] } }); });
    else if (Object.keys(kept).length) notation.setTab(song, staffId, { shapes: null });
    notation.setTab(song, staffId, { chords: way });
    return JSON.stringify([song.tab || null, song.ornaments, song.patterns]) !== before;
  }

  function setStrumSpeed(song, staffId, frames) {
    if (CHANNELS[staffId] === undefined || typeof frames !== 'number' || Math.floor(frames) !== frames ||
        frames < notation.STRUM_MIN || frames > notation.STRUM_MAX) return false;
    var opts = notation.tabOptions(song, staffId);
    if (opts.strum === frames) return false;
    var ok = rechord(song, staffId, function (shape) {
      return opts.chords === 'power' && isPower(shape) ? null : { offsets: shape.offsets, frames: frames };
    });
    if (!ok) return false;
    notation.setTab(song, staffId, { strum: frames });
    return true;
  }

  // ---- the Chords part: a chord is more notes of the part at that step
  function partTakesChords(staffId) { return staffId === 'chords'; }

  function writePartChord(song, place, notes) {
    if (!partTakesChords(place.staff) || !notes.length) return false;
    var p = song.patterns[song.positions[place.position]];
    var list = p && p.parts && Array.isArray(p.parts.chords) ? p.parts.chords : null;
    if (!list) return false;
    var starting = list.filter(function (n) { return n.row === place.row; });
    if (!starting.length) return false;
    var length = Math.max.apply(null, starting.map(function (n) { return n.length; }));
    var want = [];
    notes.forEach(function (m) { if (want.indexOf(m) === -1) want.push(m); });
    want.sort(function (a, b) { return a - b; });
    var had = starting.map(function (n) { return n.note; }).sort(function (a, b) { return a - b; });
    if (sameList(had, want) && starting.every(function (n) { return n.length === length; })) return false;
    var kept = list.filter(function (n) { return n.row !== place.row; });
    want.forEach(function (m) { kept.push({ row: place.row, length: length, note: m }); });
    kept.sort(function (a, b) { return a.row - b.row || a.note - b.note; });
    list.length = 0;
    kept.forEach(function (n) { list.push(n); });
    return true;
  }

  notation.POWER_SHAPE = POWER_SHAPE;
  notation.CHORD_SHAPES_MAX = CHORD_SHAPES_MAX;
  notation.chordShape = chordShape;
  notation.strumSteps = strumSteps;
  notation.chordOrnament = chordOrnament;
  notation.chordShapes = chordShapes;
  notation.tabChords = tabChords;
  notation.writeTabChord = writeTabChord;
  notation.setChordWay = setChordWay;
  notation.setStrumSpeed = setStrumSpeed;
  notation.partTakesChords = partTakesChords;
  notation.writePartChord = writePartChord;
})();
