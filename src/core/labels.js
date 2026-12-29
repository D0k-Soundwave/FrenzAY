// SPDX-License-Identifier: GPL-3.0-or-later
// Labels on the tracker data (docs/design/foundation.md 1.5, FMT-030): what
// only Simple uses (which part a note belongs to, its role, the few fields
// the cells cannot say) is kept beside the cells as labels, never as a
// second copy of the notes. What plays is the cells; a label never plays.
//
// The model (docs/02-architecture.md, "Labels"; docs/04-file-formats.md):
//   pattern.labels  optional: { cells: { key: { id, role } }, notes: { id: record }, chords? }
//     key     '<address>.<column>.<row>': '1A.0.12' is chip 1, channel A,
//             the channel's own cells, row 12; '2B.1.12' extra column 1 of
//             chip 2's channel B; 'v1.0.12' the virtual part. The address is
//             the cells' own (pattern.channels['1A']), so a label and its
//             cell are named the same way, with nothing to convert.
//     role    head, rest, drum, echo or thicken; id names the record the
//             cell belongs to (for echo and thicken, the note echoed or
//             thickened)
//     record  { part, length?, tone?, echo?, fix?, keep?, fill? }: a drum's
//             record holds only part: 'drums', its drum, level and roll
//             being the cell's hit (FMT-035); fill: true, a note Fill for me
//             wrote that the user has not changed (ui.chordModel)
//   chords  optional, the block's chord list: [{ row, length, notes, id?, fill?, fix?, keep? }]
//             by step, the notes as the planner takes them, id the record
//             of the chord's cells (none where no cell holds the chord);
//             fill: Fill for me wrote the chord and the user has not changed
//             it (true), or the notes of it still as Fill for me wrote them
//   aside   optional, what the block's cells cannot carry (BGN-011): [{ id,
//             part, row, ...the thing as written, fix?, keep?, silent? }]: a
//             hit moved beside a note or kept there (no record of its own:
//             the cell carries the note's label), a hit left silent, a Tune
//             or Bass note the planner cannot place (silent: true, no cell
//             plays it). The block's intent reads it like the records
//             (core.planCells.intent), so nothing written is ever lost.
//   copyOf  optional: the number of the block this block is the planner's
//             copy of, for the order positions that need other cells than
//             that block's (core.planCells.place)
//   song.labels     optional: { parts: { part: { name?, home? } } }, home an
//                   address (1A ... or v1) of the song
// A record id names a record of its block; the app gives a copied block
// ids of its own (ownIds), so an id names one record in the song, and no
// copy mark (ownBlock).
//
// Every action that moves, removes or renumbers cells moves, removes or
// renumbers their labels in the same step through move() (one function, so
// no action can forget); the store's undo step holds the pattern or song
// the action changed, labels included. validateSong refuses a key whose
// source, channel, column or row the song does not have, a key naming an
// empty cell, a label naming no record and a record no key names
// (problems()). Nothing live writes labels yet: writeCell is the cell
// writer the planner will use.
(function () {
  'use strict';
  var App = window.App = window.App || {};
  var core = App.core = App.core || {};
  var S = core.songChips;
  var small = core.small;

  var KEY = /^([1-9][0-9]*[A-Z]|[a-z][1-9][0-9]*)\.([0-9]+)\.([0-9]+)$/;
  var ROLES = Object.freeze(['head', 'rest', 'drum', 'echo', 'thicken']);
  var RECORD_FIELDS = Object.freeze(['part', 'length', 'tone', 'echo', 'fix', 'keep', 'fill']);
  var CHORD_FIELDS = Object.freeze(['row', 'length', 'notes', 'id', 'fill', 'fix', 'keep']);
  var ASIDE_TONE = Object.freeze(['id', 'part', 'row', 'length', 'note', 'sound', 'loudness', 'portamento', 'fill', 'fix', 'keep', 'silent', 'typed']);
  var ASIDE_HIT = Object.freeze(['id', 'part', 'row', 'drum', 'level', 'roll', 'sound', 'fix', 'keep', 'silent', 'typed']);
  // A clash fix written with the edit (foundation.md 1.4; one-format.md
  // 4.1; docs/design/clash-fixes.md 1 and 2), on the record of the note or
  // hit, or on a chord's chord list entry: its kind, and what the list's
  // row says of it. The record and the chord list keep the thing as
  // written; its cells play the fix.
  //   lite, no-hiss          played as its Lite version / without its hiss
  //   left-out               a chord left out (its entry kept, no cell)
  //   moved:later, moved:earlier   a hit moved one step (its cell there)
  //   silenced               a hit left silent (it lost the one hiss; no cell)
  //   shortened:<steps>      cut short by that many steps (its cells end there)
  //   choice:<what it lost>  nothing safe works: kept as written, Needs your choice
  //   choice:<what it lost>:<part>@<step>  two kept things clash (BGN-011,
  //                          D0k 23 December 2026): neither changes; the other
  //                          one named by its part and written step
  var FIX = /^(lite|no-hiss|left-out|silenced|moved:(later|earlier)|shortened:([1-9][0-9]{0,4})|choice:(lite|no-hiss|left-out|not-heard|silenced)(?::(tune|bass|chords|drums)@(0|[1-9][0-9]{0,4}))?)$/;
  // Keep as written (BGN-011, D0k 17 December 2026; D0k, 19 December 2026): a record's,
  // chord's or aside entry's `keep` is the list of rules it is kept against:
  // the planner never changes a kept thing again, and Check my song does
  // not list it for those rules. written: Keep as written from the menu
  // (every change the planner would make); a clash fix undone: its kind;
  // Check my song's rules: their names (src/optimise/check.js).
  var KEEP = Object.freeze(['written', 'lite', 'no-hiss', 'left-out', 'moved', 'shortened', 'silenced', 'not-heard',
    'out-of-tune', 'noise-clash', 'envelope-clash', 'too-loud', 'quiet-part', 'fast-arp', 'echo-room', 'tab-reach', 'buzz-too-long']);
  function keepProblem(keep) {
    if (!Array.isArray(keep) || !keep.length) return 'must be a list of the rules it is kept against';
    for (var i = 0; i < keep.length; i++) {
      if (KEEP.indexOf(keep[i]) === -1) return 'names ' + String(keep[i]) + ', which is no rule: one of ' + KEEP.join(', ');
      if (keep.indexOf(keep[i]) !== i) return 'names ' + keep[i] + ' twice';
    }
    return null;
  }
  // A kept thing is never changed: its only fix can be a choice.
  var keptAndFixed = function (x) { return x.keep !== undefined && x.fix !== undefined && !/^choice/.test(x.fix); };
  // The mark read: { kind, direction?, steps?, was?, with?: { part, row } }, or null.
  function fixOf(text) {
    var m = typeof text === 'string' ? FIX.exec(text) : null;
    if (!m) return null;
    var kind = m[1].split(':')[0];
    var out = { kind: kind };
    if (m[2]) out.direction = m[2];
    if (m[3]) out.steps = Number(m[3]);
    if (m[4]) out.was = m[4];
    if (m[5]) out.with = { part: m[5], row: Number(m[6]) };
    return out;
  }
  // The mark for a fix of allocator.blockFixes ({ kind, direction, steps, was }).
  function fixMark(f) {
    if (f.kind === 'moved') return 'moved:' + f.direction;
    if (f.kind === 'shortened') return 'shortened:' + f.steps;
    if (f.kind === 'choice') return 'choice:' + f.was + (f.with ? ':' + f.with.part + '@' + f.with.row : '');
    return f.kind;
  }
  var ID = /^[a-z][a-z0-9]{0,15}$/;
  // The letters of sources that are no chip channel (FMT-030):
  // v the virtual part (built); s the sampled drum track, b the beeper and
  // d a DAC are kept for later, and refused until built.
  var LATER = { s: 'the sampled drum track', b: 'the beeper', d: 'a DAC' };

  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  var isObject = small.isObject;

  // ------------------------------------------------------------- keys
  function keyOf(address, column, row) { return address + '.' + column + '.' + row; }
  // { address, column, row } of a key, or null when it is no key.
  function parseKey(key) {
    var m = typeof key === 'string' ? KEY.exec(key) : null;
    if (!m) return null;
    if (m[2].length > 1 && m[2].charAt(0) === '0') return null;
    if (m[3].length > 1 && m[3].charAt(0) === '0') return null;
    return { address: m[1], column: Number(m[2]), row: Number(m[3]) };
  }

  // The rows list at an address and column of a pattern, or null.
  function listAt(pattern, address, column) {
    if (column === 0) return S.cellsAt(pattern, address);
    var lists = pattern.extra && pattern.extra[address];
    return Array.isArray(lists) && Array.isArray(lists[column - 1]) ? lists[column - 1] : null;
  }

  // Why a key names nothing the song has (its source, channel, column or
  // row), or null.
  function placeProblem(song, pattern, at) {
    var a = at.address;
    if (a === S.VIRTUAL) {
      if (at.column !== 0) return 'names column ' + at.column + ' of v1: the virtual part has only its own';
    } else if (S.isAddress(a)) {
      if (S.addresses(song).indexOf(a) === -1) return 'names ' + a + ', which is no channel of the song';
      var extra = S.isMap(song.extraColumns) && small.isInt(song.extraColumns[a], 0, 4) ? song.extraColumns[a] : 0;
      if (at.column > extra) return 'names column ' + at.column + ' of ' + a + ', which has ' + (extra ? 'only ' + extra + ' extra' : 'no extra') + ' column' + (extra === 1 ? '' : 's');
    } else if (has(LATER, a.charAt(0))) {
      return 'names ' + a + ': this version has no ' + LATER[a.charAt(0)];
    } else return 'names ' + a + ', which is no source of the song';
    if (at.row >= pattern.rows) return 'names row ' + at.row + ': the block has ' + pattern.rows + ' rows';
    return null;
  }

  // ------------------------------------------------------------ checks
  function recordProblems(rec, w, bad) {
    if (!isObject(rec)) { bad(w, 'must be an object'); return; }
    Object.keys(rec).forEach(function (k) { if (RECORD_FIELDS.indexOf(k) === -1) bad(w, 'unknown field ' + k); });
    var parts = core.PART_NAMES.concat([core.COUNTER_PART]);
    if (parts.indexOf(rec.part) === -1) bad(w + '.part', 'must be one of ' + parts.join(', '));
    if (rec.length !== undefined && !small.isInt(rec.length, 1, 65535)) bad(w + '.length', 'must be 1 to 65535 rows');
    if (rec.tone !== undefined && typeof rec.tone !== 'string') bad(w + '.tone', 'must be text');
    if (rec.echo !== undefined && typeof rec.echo !== 'boolean') bad(w + '.echo', 'must be true or false');
    if (rec.fix !== undefined && !fixOf(rec.fix)) bad(w + '.fix', 'must be a clash fix: lite, no-hiss, left-out, moved:later or moved:earlier, shortened:<steps>, or choice:<what it lost>');
    else if (rec.fix !== undefined && rec.part === 'drums' && !/^(moved|choice|silenced)/.test(rec.fix)) bad(w + '.fix', 'a hit is fixed only by a move, or needs a choice');
    else if (rec.fix === 'silenced') bad(w + '.fix', 'a hit left silent has no cell: it is kept aside (labels.aside)');
    else if (rec.fix !== undefined && rec.part !== 'drums' && /^(moved|silenced)/.test(rec.fix)) bad(w + '.fix', 'only a hit is moved or left silent');
    if (rec.keep !== undefined) { var why = keepProblem(rec.keep); if (why) bad(w + '.keep', why); }
    if (keptAndFixed(rec)) bad(w, 'is kept as written and fixed: a kept thing is never changed');
    if (rec.fill !== undefined && rec.fill !== true) bad(w + '.fill', 'must be true when present');
  }

  // Every problem of one block's labels, through bad(where, what).
  function blockProblems(song, pattern, w, bad) {
    var L = pattern.labels;
    if (L === undefined) return;
    if (!isObject(L)) { bad(w, 'must be { cells, notes }'); return; }
    Object.keys(L).forEach(function (k) { if (k !== 'cells' && k !== 'notes' && k !== 'chords' && k !== 'copyOf' && k !== 'aside') bad(w, 'unknown field ' + k); });
    // A block the planner wrote for some of the positions of another (core.planCells.place): the number of that block.
    if (L.copyOf !== undefined) {
      var of = song.patterns ? song.patterns[L.copyOf] : undefined;
      if (typeof L.copyOf !== 'number' || L.copyOf % 1 !== 0 || !of || of === pattern) bad(w + '.copyOf', 'must name another block of the song by its number');
      else if (of.labels && of.labels.copyOf !== undefined) bad(w + '.copyOf', 'names a copy: a copy names the block it copies');
    }
    var cells = isObject(L.cells) ? L.cells : {};
    var notes = isObject(L.notes) ? L.notes : {};
    if (!isObject(L.cells)) bad(w + '.cells', 'must be an object of labels by cell');
    if (!isObject(L.notes)) bad(w + '.notes', 'must be an object of records by id');
    var named = {};
    Object.keys(cells).forEach(function (key) {
      var cw = w + '.cells.' + key;
      var at = parseKey(key);
      if (!at) { bad(cw, 'is no label key: a key is the address, the column and the row, as 1A.0.12'); return; }
      var why = placeProblem(song, pattern, at);
      if (why) { bad(cw, why); return; }
      var list = listAt(pattern, at.address, at.column);
      if (!list || list[at.row] === null || list[at.row] === undefined) bad(cw, 'names an empty cell: a label belongs on a cell that holds something');
      var lab = cells[key];
      if (!isObject(lab)) { bad(cw, 'must be { id, role }'); return; }
      Object.keys(lab).forEach(function (k) { if (k !== 'id' && k !== 'role') bad(cw, 'unknown field ' + k); });
      if (ROLES.indexOf(lab.role) === -1) bad(cw + '.role', 'must be one of ' + ROLES.join(', '));
      if (typeof lab.id !== 'string' || !has(notes, lab.id)) bad(cw + '.id', 'names ' + String(lab.id) + ', which is no record of the block');
      else named[lab.id] = true;
    });
    if (L.chords !== undefined) chordProblems(L.chords, notes, pattern, w + '.chords', bad);
    if (L.aside !== undefined) asideProblems(song, L.aside, notes, pattern, w + '.aside', bad);
    Object.keys(notes).forEach(function (id) {
      var nw = w + '.notes.' + id;
      if (!ID.test(id)) bad(nw, 'is no record id: a small letter, then up to 15 small letters or digits');
      if (!has(named, id)) bad(nw, 'is named by no label: a record belongs to at least one cell');
      recordProblems(notes[id], nw, bad);
    });
  }

  // The block's chord list (FMT-034): [{ row, length, notes, id? }] by
  // step, each chord's notes as the planner takes them (lowest first), id
  // the record of its cells where any cell holds it (a chord the planner
  // shares out whole has none).
  function chordProblems(list, notes, pattern, w, bad) {
    if (!Array.isArray(list)) { bad(w, 'must be a list of chords'); return; }
    var rowsSeen = {};
    list.forEach(function (c, i) {
      var cw = w + '[' + i + ']';
      if (!isObject(c)) { bad(cw, 'must be { row, length, notes }'); return; }
      Object.keys(c).forEach(function (k) { if (CHORD_FIELDS.indexOf(k) === -1) bad(cw, 'unknown field ' + k); });
      if (!small.isInt(c.row, 0, pattern.rows - 1)) bad(cw + '.row', 'must be a row of the block');
      else if (has(rowsSeen, c.row)) bad(cw + '.row', 'has a chord already');
      else if (i > 0 && isObject(list[i - 1]) && list[i - 1].row > c.row) bad(cw + '.row', 'must come after the chord before it');
      rowsSeen[c.row] = true;
      if (!small.isInt(c.length, 1, 65535)) bad(cw + '.length', 'must be 1 to 65535 rows');
      if (!Array.isArray(c.notes) || !c.notes.length || !c.notes.every(function (n, k) { return small.isInt(n, 0, 127) && (k === 0 || n > c.notes[k - 1]); })) bad(cw + '.notes', 'must be the chord\'s notes, lowest first, each 0 to 127 once');
      if (c.id !== undefined && !(has(notes, c.id) && isObject(notes[c.id]) && notes[c.id].part === 'chords')) bad(cw + '.id', 'names ' + String(c.id) + ', which is no Chords record of the block');
      if (c.fix !== undefined && !(fixOf(c.fix) && !/^(moved|silenced)/.test(c.fix))) bad(cw + '.fix', 'must be a clash fix of a chord: lite, no-hiss, left-out, shortened:<steps>, or choice:<what it lost>');
      if (c.keep !== undefined) { var why = keepProblem(c.keep); if (why) bad(cw + '.keep', why); }
      if (keptAndFixed(c)) bad(cw, 'is kept as written and fixed: a kept thing is never changed');
      if (c.fill !== undefined && c.fill !== true && !(Array.isArray(c.fill) && c.fill.length && Array.isArray(c.notes) && c.fill.every(function (n, k) { return c.notes.indexOf(n) !== -1 && (k === 0 || n > c.fill[k - 1]); }))) bad(cw + '.fill', 'must be true, or some of the chord\'s notes, lowest first');
    });
  }
  // The block's aside list: each entry a Tune or Bass note or a hit as
  // written, with an id of the record space no record has, and the mark it
  // carries (a fix, a keep, or typed: as a Pro edit typed it, no cell playing it). A hit not silent is on a cell of its drum, at its step or the
  // step its move names, beside a note (that cell's label is the note's).
  function asideProblems(song, list, notes, pattern, w, bad) {
    if (!Array.isArray(list)) { bad(w, 'must be a list of the things the cells cannot carry'); return; }
    var seen = {};
    list.forEach(function (e, i) {
      var ew = w + '[' + i + ']';
      if (!isObject(e)) { bad(ew, 'must be { id, part, row, ... }'); return; }
      var hit = e.part === 'drums';
      if (['tune', 'bass', 'drums'].indexOf(e.part) === -1) { bad(ew + '.part', 'must be tune, bass or drums (a chord stays in the chord list)'); return; }
      Object.keys(e).forEach(function (k) { if ((hit ? ASIDE_HIT : ASIDE_TONE).indexOf(k) === -1) bad(ew, 'unknown field ' + k); });
      if (typeof e.id !== 'string' || !ID.test(e.id)) bad(ew + '.id', 'is no record id: a small letter, then up to 15 small letters or digits');
      else if (has(notes, e.id) || has(seen, e.id)) bad(ew + '.id', 'names ' + e.id + ', which another record or entry has');
      seen[e.id] = true;
      if (!small.isInt(e.row, 0, pattern.rows - 1)) bad(ew + '.row', 'must be a row of the block');
      if (hit) {
        if (typeof e.drum !== 'string' || !e.drum) bad(ew + '.drum', 'must name a drum');
        if (e.level !== undefined && !small.isInt(e.level, 0, 3)) bad(ew + '.level', 'must be 0 to 3');
        if (e.roll !== undefined && !small.isInt(e.roll, 2, 4)) bad(ew + '.roll', 'must be 2, 3 or 4');
      } else {
        if (!small.isInt(e.note, 0, 127)) bad(ew + '.note', 'must be a note 0 to 127');
        if (!small.isInt(e.length, 1, 65535)) bad(ew + '.length', 'must be 1 to 65535 rows');
        if (e.loudness !== undefined && !small.isInt(e.loudness, 0, 15)) bad(ew + '.loudness', 'must be 0 to 15');
        if (e.fill !== undefined && e.fill !== true) bad(ew + '.fill', 'must be true when present');
      }
      if (e.silent !== undefined && e.silent !== true) bad(ew + '.silent', 'must be true when present');
      if (e.fix === undefined && e.keep === undefined && e.typed === undefined) bad(ew, 'carries nothing: an entry holds a fix or a keep, or is typed');
      // Typed: a thing a Pro edit wrote as typed that no cell plays (its clash is shown, not written).
      if (e.typed !== undefined && e.typed !== true) bad(ew + '.typed', 'must be true when present');
      else if (e.typed === true && (e.fix !== undefined || e.silent !== true)) bad(ew + '.typed', 'a thing kept aside as typed has no fix and no cell plays it');
      var m = e.fix !== undefined ? fixOf(e.fix) : null;
      if (e.fix !== undefined && !m) bad(ew + '.fix', 'must be a clash fix');
      else if (m && hit && ['moved', 'silenced', 'choice'].indexOf(m.kind) === -1) bad(ew + '.fix', 'a hit is fixed only by a move or left silent, or needs a choice');
      else if (m && !hit && m.kind !== 'choice') bad(ew + '.fix', 'a Tune or Bass note kept aside needs a choice');
      if (e.keep !== undefined) { var why = keepProblem(e.keep); if (why) bad(ew + '.keep', why); }
      if (keptAndFixed(e)) bad(ew, 'is kept as written and fixed: a kept thing is never changed');
      if (!hit && e.silent !== true) bad(ew + '.silent', 'a Tune or Bass note is kept aside only when no cell plays it');
      if (m && m.kind === 'silenced' && e.silent !== true) bad(ew + '.silent', 'a hit left silent has no cell');
      if (hit && e.silent !== true && small.isInt(e.row, 0, pattern.rows - 1)) {
        var at = e.row + (m && m.kind === 'moved' ? (m.direction === 'later' ? 1 : -1) : 0);
        var on = at >= 0 && at < pattern.rows && S.cellAddresses(pattern).some(function (a) {
          var cell = S.cellsAt(pattern, a)[at];
          var lab = labelAt(pattern, { address: a, column: 0, row: at });
          return cell && cell.hit && cell.hit.id === e.drum && lab && lab.role !== 'drum';
        });
        if (!on) bad(ew, 'names a hit no cell beside a note holds');
      }
    });
  }

  function songProblems(song, bad) {
    var L = song.labels;
    if (L === undefined) return;
    if (!isObject(L)) { bad('labels', 'must be { parts }'); return; }
    Object.keys(L).forEach(function (k) { if (k !== 'parts') bad('labels', 'unknown field ' + k); });
    if (L.parts === undefined) return;
    if (!isObject(L.parts)) { bad('labels.parts', 'must be an object by part'); return; }
    var parts = core.PART_NAMES.concat([core.COUNTER_PART]);
    Object.keys(L.parts).forEach(function (part) {
      var pw = 'labels.parts.' + part;
      var v = L.parts[part];
      if (parts.indexOf(part) === -1) bad(pw, 'there is no such part');
      if (!isObject(v)) { bad(pw, 'must be { name, home }'); return; }
      Object.keys(v).forEach(function (k) { if (k !== 'name' && k !== 'home') bad(pw, 'unknown field ' + k); });
      if (v.name !== undefined && (typeof v.name !== 'string' || v.name.length > 40)) bad(pw + '.name', 'must be text of up to 40 letters');
      if (v.home !== undefined && v.home !== S.VIRTUAL && S.addresses(song).indexOf(v.home) === -1) bad(pw + '.home', 'names ' + String(v.home) + ', which is no channel of the song');
    });
  }

  // Every label problem of a song, through bad(where, what) (validateSong).
  function problems(song, bad, only) {
    (Array.isArray(song.patterns) ? song.patterns : []).forEach(function (p, pi) {
      if (only && only.indexOf(pi) === -1) return;
      if (isObject(p) && small.isInt(p.rows, 1, 256)) blockProblems(song, p, 'patterns[' + pi + '].labels', bad);
    });
    songProblems(song, bad);
  }

  // ------------------------------------------------------------ moving
  // The one function that moves, removes or renumbers a block's labels with
  // its cells. to(at) is given { key, address, column, row } for each
  // labelled cell and returns where the cell is now ({ address, column,
  // row }) or null when it is gone. A record whose cells are all gone goes
  // too. Two labels moved onto one cell: the later in to's order loses
  // (the caller moves cells one way only). Returns whether anything changed.
  function move(holder, to) {
    var L = holder && holder.labels;
    if (!isObject(L) || !isObject(L.cells)) return false;
    var out = {};
    var changed = false;
    Object.keys(L.cells).forEach(function (key) {
      var at = parseKey(key);
      var now = at ? to({ key: key, address: at.address, column: at.column, row: at.row }) : null;
      if (!now) { changed = true; return; }
      var k = keyOf(now.address, now.column, now.row);
      if (k !== key) changed = true;
      if (has(out, k)) { changed = true; return; }
      out[k] = L.cells[key];
    });
    if (!changed) return false;
    L.cells = out;
    tidy(holder);
    return true;
  }

  // Drops records no label names, and the labels when none are left.
  function tidy(holder) {
    var L = holder.labels;
    var named = {};
    Object.keys(L.cells).forEach(function (k) { named[L.cells[k].id] = true; });
    if (isObject(L.notes)) Object.keys(L.notes).forEach(function (id) { if (!has(named, id)) delete L.notes[id]; });
    // A chord whose record has gone keeps its place in the chord list without it.
    if (Array.isArray(L.chords)) L.chords.forEach(function (c) { if (isObject(c) && c.id !== undefined && !(isObject(L.notes) && has(L.notes, c.id))) delete c.id; });
    if (!Object.keys(L.cells).length && !(Array.isArray(L.chords) && L.chords.length) && !(Array.isArray(L.aside) && L.aside.length)) delete holder.labels;
  }

  // Takes the labels off every cell for which gone(at) is true (cells that
  // were emptied or written over). Returns whether anything changed.
  function remove(holder, gone) {
    return move(holder, function (at) { return gone(at) ? null : at; });
  }

  // A label move for an action on grid columns (core.gridView): the grid
  // column c, its address and column. -1 or a column the view lacks: null.
  function gridPlace(view, c) {
    var col = view && view.columns ? view.columns[c] : null;
    if (!col) return null;
    return { address: col.virtual ? S.VIRTUAL : S.addressOf(col.channel), column: col.virtual ? 0 : col.column };
  }
  // The grid column of an address and column in a view, or -1.
  function gridColumnOf(view, address, column) {
    for (var c = 0; c < view.columns.length; c++) {
      var p = gridPlace(view, c);
      if (p.address === address && p.column === column) return c;
    }
    return -1;
  }

  // ------------------------------------------------------- record ids
  // The next record id free in the song: n1, n2 ...
  function nextId(song) {
    var most = 0;
    (song.patterns || []).forEach(function (p) {
      var notes = p && isObject(p.labels) && isObject(p.labels.notes) ? p.labels.notes : {};
      var aside = p && isObject(p.labels) && Array.isArray(p.labels.aside) ? p.labels.aside.map(function (e) { return e && e.id; }) : [];
      Object.keys(notes).concat(aside).forEach(function (id) {
        var m = /^n([0-9]+)$/.exec(id);
        if (m && Number(m[1]) > most) most = Number(m[1]);
      });
    });
    return function () { most += 1; return 'n' + most; };
  }

  // Gives the labels of `pattern` (a block just copied into `song`) record
  // ids of their own, unique in the song. Returns the pattern.
  function ownIds(song, pattern) {
    var L = pattern && pattern.labels;
    if (!isObject(L) || !isObject(L.notes)) return pattern;
    var fresh = nextId(song);
    var map = {};
    var notes = {};
    Object.keys(L.notes).forEach(function (id) { map[id] = fresh(); notes[map[id]] = L.notes[id]; });
    Object.keys(L.cells).forEach(function (k) {
      var lab = L.cells[k];
      if (has(map, lab.id)) L.cells[k] = { id: map[lab.id], role: lab.role };
    });
    // The chord list names its chords' records too.
    if (Array.isArray(L.chords)) L.chords.forEach(function (c) { if (c && has(map, c.id)) c.id = map[c.id]; });
    if (Array.isArray(L.aside)) L.aside.forEach(function (e) { if (e) e.id = fresh(); });
    L.notes = notes;
    return pattern;
  }
  // A block the user makes from another (a copy, a paste, a separate copy):
  // record ids of its own (ownIds), and no copy mark (copyOf), so it is a
  // block of its own that core.planCells.place never claims or removes
  // (FMT-033: the user's edits stay). Returns the pattern.
  function ownBlock(song, pattern) {
    ownIds(song, pattern);
    if (pattern && isObject(pattern.labels)) delete pattern.labels.copyOf;
    return pattern;
  }

  // ------------------------------------------------- song-wide changes
  // Every block's labels moved by to(at, pattern) and the song-level homes
  // by home(address) (an address or null). Returns whether anything changed.
  function moveSong(song, to, home) {
    var changed = false;
    (song.patterns || []).forEach(function (p) {
      if (move(p, function (at) { return to(at, p); })) changed = true;
    });
    var parts = song.labels && song.labels.parts;
    if (isObject(parts) && home) {
      Object.keys(parts).forEach(function (part) {
        var v = parts[part];
        if (!isObject(v) || v.home === undefined) return;
        var now = home(v.home);
        if (now === v.home) return;
        changed = true;
        if (now) v.home = now; else delete v.home;
      });
    }
    return changed;
  }

  // -------------------------------------------------- the cell writer
  // Writes one cell and its label in one step (the writer the planner will
  // use to write its plan into cells): at { address, column, row }; cell
  // the cell or null (empty: the label goes with it); label { id, role } or null (a plain
  // cell); record, when given, is the record the label names. An extra
  // column's list is made if the pattern has none yet. Returns the key.
  // opts.tidy false: the caller tidies the labels itself afterwards (tidy),
  // once for many cells, where the result is the same as tidying after each
  // (core.planCells.write: a block written cell by cell).
  function writeCell(song, pi, at, cell, label, record, opts) {
    var pattern = song.patterns[pi];
    var why = placeProblem(song, pattern, at);
    if (why) throw new RangeError('cannot write ' + keyOf(at.address, at.column, at.row) + ': it ' + why);
    if (label && !cell) throw new RangeError('a label belongs on a cell that holds something');
    var list = listAt(pattern, at.address, at.column);
    if (!list) {
      list = [];
      for (var r = 0; r < pattern.rows; r++) list.push(null);
      if (at.column === 0) S.setCellsAt(pattern, at.address, list);
      else {
        if (!pattern.extra) pattern.extra = S.mapFor(song, function () { return []; });
        var lists = pattern.extra[at.address];
        while (lists.length < at.column) { var e = []; for (var q = 0; q < pattern.rows; q++) e.push(null); lists.push(e); }
        list = lists[at.column - 1];
      }
    }
    list[at.row] = cell || null;
    if (!cell && at.address === S.VIRTUAL && list.every(function (c) { return c === null; })) S.setCellsAt(pattern, S.VIRTUAL, null);
    var key = keyOf(at.address, at.column, at.row);
    if (label) {
      if (!isObject(pattern.labels)) pattern.labels = { cells: {}, notes: {} };
      pattern.labels.cells[key] = { id: label.id, role: label.role };
      if (record) pattern.labels.notes[label.id] = record;
      if (!opts || opts.tidy !== false) tidy(pattern);
    } else if (isObject(pattern.labels) && has(pattern.labels.cells, key)) {
      delete pattern.labels.cells[key];
      if (!opts || opts.tidy !== false) tidy(pattern);
    }
    return key;
  }

  // The label on a cell, or null.
  function labelAt(pattern, at) {
    var L = pattern && pattern.labels;
    var k = keyOf(at.address, at.column, at.row);
    return isObject(L) && isObject(L.cells) && has(L.cells, k) ? L.cells[k] : null;
  }

  // The rules the thing a cell belongs to is kept against (a note's or a
  // hit's record, a chord's chord list entry), or [] (Check my song; D0k, 19 December 2026).
  function keptAt(pattern, at) {
    var lab = labelAt(pattern, { address: at.address, column: at.column || 0, row: at.row });
    var L = pattern && pattern.labels;
    if (!lab || !isObject(L.notes) || !has(L.notes, lab.id)) return [];
    var rec = L.notes[lab.id];
    if (rec.part === 'chords') {
      var c = (L.chords || []).filter(function (x) { return x && x.id === lab.id; })[0];
      return c && Array.isArray(c.keep) ? c.keep.slice() : [];
    }
    return Array.isArray(rec.keep) ? rec.keep.slice() : [];
  }

  core.labels = Object.freeze({
    ROLES: ROLES,
    KEEP: KEEP,
    keptAt: keptAt,
    RECORD_FIELDS: RECORD_FIELDS,
    fixOf: fixOf,
    fixMark: fixMark,
    keyOf: keyOf,
    parseKey: parseKey,
    listAt: listAt,
    problems: problems,
    move: move,
    remove: remove,
    moveSong: moveSong,
    gridPlace: gridPlace,
    gridColumnOf: gridColumnOf,
    ownIds: ownIds,
    nextId: nextId,
    ownBlock: ownBlock,
    writeCell: writeCell,
    tidy: tidy,
    labelAt: labelAt
  });
})();
