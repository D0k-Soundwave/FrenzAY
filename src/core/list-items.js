// SPDX-License-Identifier: GPL-3.0-or-later
// Moving, deleting and nudging items in the song's three lists: the
// instruments (song.samples), the arpeggios (song.ornaments, from 1: 0 is
// "no arpeggio" and never moves) and the moves (song.moves, named from 1 in
// the move effects). An instrument is named by its permanent id (FMT-033,
// song.js "instruments by id"), so moving, nudging and pasting instruments
// change only the list's order and no cell, palette instrument, part note
// or kit drum. Every cell that uses a moved or deleted arpeggio or move is
// renumbered everywhere in the project: the cells of every column
// (channels, extra columns, the virtual channel) of every block of every
// song in it. Pure: no page. Each change is one call, so the screen makes
// it one undo step (store.edit).
//
//   App.core.LIST_KINDS                     -> { instruments, arpeggios, moves }:
//     each { field, first }: the song's list and the first item that can move
//   App.core.itemUses(song, kind)           -> [notes using each item, by index]
//   App.core.itemUseCount(song, kind, list) -> notes using any item of list
//     (each note once): what the delete question says
//   App.core.moveItems(song, kind, list, to) -> { changed, map, unsure }
//     the items of list (any order, gaps allowed) taken out and put back
//     together in list order, the first of them landing at index `to` of
//     the new list (kept between `first` and the end)
//   App.core.nudgeItems(song, kind, list, by) -> { changed, map, unsure }
//     each item of list one place up (by -1) or down (+1); nothing moves
//     when one of them is at the end it would leave
//   App.core.deleteItems(song, kind, list)  -> { changed, map, unsure, notes }
//   App.core.insertItems(song, kind, at, items) -> { changed, map, unsure, at, count }
//     copies of items put in at index `at` (kept between `first` and the
//     end), the items after renumbered: Paste and Duplicate
//   App.core.mapIndices(map, list)          -> the new indices of list, the gone left out
//   App.core.renumberItems(song, kind, map) -> { changed, map, unsure }
//     map[old index] = new index, or -1 for an item deleted
//   App.core.keptInstrument(before, after, id) -> the id the screen holds
//     after a change: the same while the list has it, else the one now at
//     its place (or the last); null for an empty list
//
// The map is also how the screen follows: an item it had chosen or open at
// index i is now at map[i] (-1: gone). What the screen holds by an
// instrument's id needs no map (keptInstrument).
//
// The instruments by id: a list without ids is given them (each its place)
// before its order changes; a new copy (Paste, Duplicate) takes the lowest
// free id (core.instrumentAdd); a list whose ids are all its places after
// a change holds none, so a song moved and moved back is the song it was.
//
// What a note uses: the instrument, arpeggio and moves in force on its
// column at each row while it sounds (a note sounds from its row until the
// next note or stop in its column), walked in the order the song plays,
// the loop's second time included; a block the order list never reaches
// counts only what its cells name.
//
// A part note (and a drum hit) uses the instrument its own first cell
// names, else the palette instrument its sound names, and from each later
// cell of its own the instrument that cell names.
//
// Deleting (one reading each, recorded with the job's report):
//   an instrument: every note that would play it stops there instead (its
//     note becomes a stop; the cell's other fields stay, as they set what
//     later notes play); a kit drum that plays it is taken out of its kit;
//     a palette instrument that plays it is taken out of the palette; a
//     part note that plays it from its start is taken out of its part, one
//     that changes to it partway ends there. Every other instrument keeps
//     its id.
//   an arpeggio: cells that start it start "no arpeggio" (0) instead
//   a move: effects that start it stop the move on that target instead
//
// The first instrument: a column starts playing the instrument at the
// list's place 0 until a cell names one (sequencer.js, newChannel). When a
// change puts another instrument first, the first note of each column that
// played it without naming it is given its id. Where that same cell is
// also reached with another instrument in force (its block played again
// later, or by the loop), that later playing changes: `unsure` counts
// those cells.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var core = App.core = App.core || {};

  var KINDS = Object.freeze({
    instruments: Object.freeze({ field: 'samples', first: 0 }),
    arpeggios: Object.freeze({ field: 'ornaments', first: 1 }),
    moves: Object.freeze({ field: 'moves', first: 0 })
  });
  var MOVE_TYPES = { move: 'note', buzzMove: 'buzz', vibrato: 'note', buzzVibrato: 'buzz' };

  function kindOf(kind) {
    if (!Object.prototype.hasOwnProperty.call(KINDS, kind)) throw new RangeError('there is no list ' + kind);
    return KINDS[kind];
  }
  function itemsOf(song, kind) { return song[kindOf(kind).field] || []; }

  // The indices asked for, checked, each once, in order.
  function cleanList(song, kind, list) {
    var k = kindOf(kind);
    var count = itemsOf(song, kind).length;
    if (!Array.isArray(list)) throw new TypeError('the items must be a list of indices');
    var out = [];
    list.forEach(function (i) {
      if (typeof i !== 'number' || Math.floor(i) !== i || i < k.first || i >= count) throw new RangeError('there is no ' + kind + ' item ' + i + ' that can move');
      if (out.indexOf(i) === -1) out.push(i);
    });
    return out.sort(function (a, b) { return a - b; });
  }

  // ---- the songs of the project and their columns

  // Each song of the project as { patterns, positions, loopPosition }: the
  // project's own and every subsong (subsongs.js), live, not copies.
  function songsOf(song) {
    var out = [song];
    if (Array.isArray(song.subsongs)) song.subsongs.forEach(function (s) { if (s && Array.isArray(s.patterns)) out.push(s); });
    return out;
  }

  // A pattern's columns: each channel's own cells, its extra columns, the
  // virtual channel. key names the column, the same in every pattern.
  function columnsOf(pattern) {
    var out = [];
    core.songChips.forEachCells(pattern, function (list, at, ci) {
      out.push({ key: ci + ':0', list: list });
      var lists = pattern.extra && pattern.extra[core.songChips.addressOf(ci)];
      if (Array.isArray(lists)) lists.forEach(function (l, k) { if (Array.isArray(l)) out.push({ key: ci + ':' + (k + 1), list: l }); });
    });
    var v = core.songChips.cellsAt(pattern, core.songChips.VIRTUAL);
    if (v) out.push({ key: 'v', list: v });
    return out;
  }

  function eachCell(song, fn) {
    songsOf(song).forEach(function (s) {
      (s.patterns || []).forEach(function (p) {
        columnsOf(p).forEach(function (c) { c.list.forEach(function (cell, row) { if (cell) fn(cell, c.list, row); }); });
      });
    });
  }

  function freshState(first) { return { sample: first, named: false, ornament: 0, note: null, move: { note: 0, buzz: 0 } }; }
  // The id of the instrument a column plays until a cell names one: the
  // one at the list's place 0 (-1 for an empty list).
  function firstId(song) { return core.instrumentIdAt(song, 0); }

  // Walks one song in the order it plays: every position, then the loop's
  // second time with what the first left in force. visit(cell, column
  // list, row, state before the cell, state after it, first time?, the
  // column's key) for
  // every row; patterns never played are walked last with nothing in force
  // (unknown: -1), so only what their cells name counts. first: the id of
  // the instrument a column starts with.
  function walk(s, visit, firstSample, owner) {
    var states = {};
    var seen = {};
    var stateFor = function (key) { if (!states[key]) states[key] = freshState(firstSample); return states[key]; };
    function playPattern(p, first, own) {
      columnsOf(p).forEach(function (c) {
        var st = own ? own(c.key) : stateFor(c.key);
        for (var row = 0; row < c.list.length; row++) {
          var cell = c.list[row];
          var before = { sample: st.sample, named: st.named, ornament: st.ornament, note: st.note, move: { note: st.move.note, buzz: st.move.buzz } };
          if (cell) {
            var named = core.cellInstrument(owner || s, cell);
            if (named !== undefined) { st.sample = named; st.named = true; }
            if (cell.ornament !== undefined) st.ornament = cell.ornament;
            (cell.effects || []).forEach(function (fx) {
              var target = MOVE_TYPES[fx.type];
              if (!target) return;
              st.move[target] = fx.type === 'move' || fx.type === 'buzzMove' ? fx.move : 0;
            });
            if (typeof cell.note === 'number') st.note = cell;
            else if (core.isNoteEnd(cell.note)) st.note = null;
          }
          visit(cell, c.list, row, before, st, first, c.key);
        }
        // A virtual note lasts to the end of its block (virtual.js).
        if (c.key === 'v') st.note = null;
      });
    }
    var positions = Array.isArray(s.positions) ? s.positions : [];
    var patterns = s.patterns || [];
    positions.forEach(function (pi) { if (patterns[pi]) { seen[pi] = true; playPattern(patterns[pi], true); } });
    // The loop: moves stop there (moves.js); the rest carries over.
    Object.keys(states).forEach(function (k) { states[k].move = { note: 0, buzz: 0 }; });
    var loop = typeof s.loopPosition === 'number' ? s.loopPosition : 0;
    for (var at = loop; at < positions.length; at++) if (patterns[positions[at]]) playPattern(patterns[positions[at]], false);
    patterns.forEach(function (p, pi) {
      if (seen[pi]) return;
      var own = {};
      playPattern(p, false, function (key) {
        if (!own[key]) { own[key] = freshState(-1); own[key].ornament = -1; }
        return own[key];
      });
    });
  }

  // Every part note and drum hit of every song of the project (each block's
  // parts): fn(note, its part's list, its index there).
  function eachPartNote(song, fn) {
    songsOf(song).forEach(function (s) {
      (s.patterns || []).forEach(function (p) {
        var ps = p && p.parts && typeof p.parts === 'object' ? p.parts : null;
        if (!ps) return;
        Object.keys(ps).forEach(function (k) {
          if (!Array.isArray(ps[k])) return;
          for (var i = ps[k].length - 1; i >= 0; i--) if (ps[k][i] && typeof ps[k][i] === 'object') fn(ps[k][i], ps[k], i);
        });
      });
    });
  }
  // The instrument a palette sound names (a palette `instrument`), or undefined.
  function paletteSample(song, id) {
    var e = id !== undefined && core.paletteEntry ? core.paletteEntry(song, id) : null;
    return e && e.kind === 'instrument' && typeof e.sample === 'number' ? e.sample : undefined;
  }
  // The instruments a part note plays: [{ at, id }], from its start (at 0:
  // its own first cell's, else its palette instrument's) and from each
  // later cell of its own that names one.
  function partNoteUses(song, n) {
    var out = [];
    var cells = Array.isArray(n.cells) ? n.cells : [];
    var own = cells.filter(function (c) { return c && c.at === 0 && core.cellInstrument(song, c) !== undefined; })[0];
    var start = own ? core.cellInstrument(song, own) : paletteSample(song, n.sound);
    if (typeof start === 'number') out.push({ at: 0, id: start });
    cells.forEach(function (c) { var id = c && c.at > 0 ? core.cellInstrument(song, c) : undefined; if (typeof id === 'number') out.push({ at: c.at, id: id }); });
    return out;
  }

  // The items each sounding note uses: on(note cell, item index) for every
  // row it sounds, in every song of the project; for the instruments, the
  // part notes too.
  function eachUse(song, kind, on) {
    kindOf(kind);
    var first = firstId(song);
    var place = function (id) { return core.instrumentPlace(song, id); };
    songsOf(song).forEach(function (s) {
      walk(s, function (cell, list, row, before, st) {
        if (!st.note) return;
        if (kind === 'instruments') { if (st.sample >= 0 && place(st.sample) !== -1) on(st.note, place(st.sample)); }
        else if (kind === 'arpeggios') { if (st.ornament >= 0) on(st.note, st.ornament); }
        else {
          if (st.move.note > 0) on(st.note, st.move.note - 1);
          if (st.move.buzz > 0) on(st.note, st.move.buzz - 1);
        }
      }, first, song);
    });
    if (kind === 'instruments') {
      eachPartNote(song, function (n) {
        partNoteUses(song, n).forEach(function (u) { if (place(u.id) !== -1) on(n, place(u.id)); });
      });
    }
  }

  function itemUses(song, kind) {
    var count = itemsOf(song, kind).length;
    var sets = [];
    for (var i = 0; i < count; i++) sets.push(new Set());
    eachUse(song, kind, function (note, item) { if (sets[item]) sets[item].add(note); });
    return sets.map(function (set) { return set.size; });
  }

  function itemUseCount(song, kind, list) {
    var want = cleanList(song, kind, list);
    var notes = new Set();
    eachUse(song, kind, function (note, item) { if (want.indexOf(item) !== -1) notes.add(note); });
    return notes.size;
  }

  // ---- renumbering

  // The first note of each column that plays the first instrument (id
  // `first`) without naming it, in each song; and how many of them are also
  // reached with another instrument in force.
  function firstUnnamed(song, first) {
    var pins = new Set();
    songsOf(song).forEach(function (s) {
      var done = {};
      walk(s, function (cell, list, row, before, st, once, col) {
        if (!once || done[col]) return;
        if (before.named) { done[col] = true; return; }
        if (!cell) return;
        if (core.cellInstrument(song, cell) !== undefined) { done[col] = true; return; }
        if (typeof cell.note === 'number') { pins.add(cell); done[col] = true; }
      }, first, song);
    });
    var unsure = new Set();
    if (pins.size) {
      songsOf(song).forEach(function (s) {
        walk(s, function (cell, list, row, before) {
          if (cell && pins.has(cell) && before.sample !== first) unsure.add(cell);
        }, first, song);
      });
    }
    return { pins: pins, unsure: unsure.size };
  }

  // The instruments put in a new order (map[old place] = new place, -1 for
  // one deleted), every id kept: no cell is renumbered (FMT-033).
  function reorderInstruments(song, map) {
    var list = song.samples;
    var idOf = list.map(function (x, i) { return core.instrumentIdAt(song, i); });
    var hadIds = list.some(function (x) { return x && x.id !== undefined; });
    var goneIds = {};
    var anyGone = false;
    map.forEach(function (to, from) { if (to === -1) { goneIds[idOf[from]] = true; anyGone = true; } });
    var gone = function (id) { return typeof id === 'number' && goneIds[id] === true; };
    var first = idOf[0];
    var unsure = 0;
    // Notes that would play a deleted instrument stop there instead.
    var stops = new Set();
    if (anyGone) {
      songsOf(song).forEach(function (s) {
        walk(s, function (cell, l, row, before) {
          if (!cell) return;
          var own = core.cellInstrument(song, cell);
          var named = own !== undefined;
          if (named && gone(own)) { if (typeof cell.note === 'number' || before.note) stops.add(cell); }
          else if (!named && typeof cell.note === 'number' && before.sample >= 0 && gone(before.sample)) stops.add(cell);
        }, first, song);
      });
    }
    // Another instrument first: the unnamed notes that played the first keep it by its id.
    var pinned = map[0] !== 0 && map[0] !== -1 ? firstUnnamed(song, first) : null;
    eachCell(song, function (cell, l, row) {
      if (stops.has(cell)) cell.note = 'off';
      var own = core.cellInstrument(song, cell);
      if (own !== undefined && gone(own)) core.clearCellInstrument(song, cell);
      if (pinned && pinned.pins.has(cell)) core.setCellInstrument(song, cell, first);
      if (Object.keys(cell).length === 0) l[row] = null;
    });
    if (pinned) unsure = pinned.unsure;
    if (anyGone) {
      // The part notes and drum hits that play it: from the start, taken
      // out; partway, ending there.
      eachPartNote(song, function (n, part, i) {
        var uses = partNoteUses(song, n).filter(function (u) { return gone(u.id); });
        if (!uses.length) return;
        var at = Math.min.apply(null, uses.map(function (u) { return u.at; }));
        if (at === 0) { part.splice(i, 1); return; }
        n.length = at;
        n.cells = n.cells.filter(function (c) { return !(c && c.at >= at); });
      });
      // The palette instruments that play it (a Pro kit's drums among them,
      // FMT-033), and what names them.
      var pal = song.palette && Array.isArray(song.palette.sounds) ? song.palette.sounds : null;
      if (pal) {
        var out = {};
        pal.forEach(function (e) { if (e && e.kind === 'instrument' && gone(e.sample)) out[e.id] = true; });
        if (Object.keys(out).length) {
          song.palette.sounds = pal.filter(function (e) { return !(e && out[e.id]); });
          eachPartNote(song, function (n) { if (n.sound !== undefined && out[n.sound] === true) delete n.sound; });
        }
      }
    }
    // The list in its new order, each keeping its id; a list whose ids are its places holds none.
    var next = [];
    map.forEach(function (to, from) {
      if (to === -1) return;
      next[to] = list[from];
      if (!hadIds && next[to]) next[to].id = from;
    });
    if (next.every(function (x, i) { return x && x.id === i; })) next.forEach(function (x) { delete x.id; });
    song.samples = next;
    return { changed: true, map: map.slice(), unsure: unsure };
  }

  function checkMap(song, kind, map) {
    var k = kindOf(kind);
    var count = itemsOf(song, kind).length;
    if (!Array.isArray(map) || map.length !== count) throw new RangeError('the map must give every item of the list');
    var kept = map.filter(function (v) { return v !== -1; });
    var sorted = kept.slice().sort(function (a, b) { return a - b; });
    sorted.forEach(function (v, i) { if (v !== i) throw new RangeError('the map must number the items kept from 0 without gaps'); });
    for (var i = 0; i < k.first; i++) if (map[i] !== i) throw new RangeError('item ' + i + ' of ' + kind + ' never moves');
  }

  function renumberItems(song, kind, map) {
    checkMap(song, kind, map);
    var k = kindOf(kind);
    var list = itemsOf(song, kind);
    var identity = map.every(function (v, i) { return v === i; });
    if (identity) return { changed: false, map: map.slice(), unsure: 0 };
    if (kind === 'instruments') return reorderInstruments(song, map);
    var gone = map.map(function (v) { return v === -1; });

    if (kind === 'arpeggios') {
      eachCell(song, function (cell) {
        if (cell.ornament === undefined) return;
        cell.ornament = gone[cell.ornament] ? 0 : map[cell.ornament];
      });
    } else {
      eachCell(song, function (cell) {
        (cell.effects || []).forEach(function (fx) {
          if ((fx.type !== 'move' && fx.type !== 'buzzMove') || !(fx.move > 0) || fx.move > map.length) return;
          var to = map[fx.move - 1];
          fx.move = to === -1 ? 0 : to + 1;
        });
      });
    }

    // The list itself, in its new order.
    var next = [];
    map.forEach(function (to, from) { if (to !== -1) next[to] = list[from]; });
    if (kind === 'moves' && next.length === 0) delete song[k.field];
    else song[k.field] = next;
    return { changed: true, map: map.slice(), unsure: 0 };
  }

  // ---- moving, nudging, deleting

  function orderMap(count, order) {
    var map = [];
    for (var i = 0; i < count; i++) map.push(-1);
    order.forEach(function (from, to) { map[from] = to; });
    return map;
  }

  function moveItems(song, kind, list, to) {
    var k = kindOf(kind);
    var moving = cleanList(song, kind, list);
    var count = itemsOf(song, kind).length;
    var stay = [];
    for (var i = 0; i < count; i++) if (moving.indexOf(i) === -1) stay.push(i);
    if (moving.length === 0) return { changed: false, map: orderMap(count, stay), unsure: 0 };
    if (typeof to !== 'number' || !isFinite(to)) throw new TypeError('the place to move to must be a number');
    var at = Math.max(k.first, Math.min(Math.floor(to), count - moving.length));
    var order = stay.slice(0, at).concat(moving, stay.slice(at));
    return renumberItems(song, kind, orderMap(count, order));
  }

  function nudgeItems(song, kind, list, by) {
    var k = kindOf(kind);
    var moving = cleanList(song, kind, list);
    var count = itemsOf(song, kind).length;
    var order = [];
    for (var i = 0; i < count; i++) order.push(i);
    if (by !== -1 && by !== 1) throw new RangeError('a nudge is one place up (-1) or down (1)');
    var blocked = moving.length === 0 || (by < 0 ? moving[0] <= k.first : moving[moving.length - 1] >= count - 1);
    if (blocked) return { changed: false, map: order, unsure: 0 };
    // Each item swaps with its neighbour, nearest the end it moves to first,
    // so items side by side move together.
    var walkOrder = by < 0 ? moving : moving.slice().reverse();
    walkOrder.forEach(function (item) {
      var at = order.indexOf(item);
      var other = order[at + by];
      order[at + by] = item;
      order[at] = other;
    });
    return renumberItems(song, kind, orderMap(count, order));
  }

  function deleteItems(song, kind, list) {
    var going = cleanList(song, kind, list);
    var count = itemsOf(song, kind).length;
    var stay = [];
    for (var i = 0; i < count; i++) if (going.indexOf(i) === -1) stay.push(i);
    var map = orderMap(count, stay);
    if (going.length === 0) return { changed: false, map: map, unsure: 0, notes: 0 };
    if (kind === 'instruments' && stay.length === 0) throw new RangeError('a song keeps at least one instrument');
    var notes = itemUseCount(song, kind, going);
    var out = renumberItems(song, kind, map);
    out.notes = notes;
    return out;
  }

  // Copies of `items` put in at index `at` (kept between the kind's first
  // index and the end), the items from there on renumbered: Paste and
  // Duplicate (rule 1.3). The copies go in at the end first, then move to
  // their place, so the first instrument's unnamed notes are kept as a move
  // keeps them. map is over the list as it was.
  function insertItems(song, kind, at, items) {
    var k = kindOf(kind);
    if (!Array.isArray(items)) throw new TypeError('the items must be a list');
    var count = itemsOf(song, kind).length;
    var keep = [];
    for (var i = 0; i < count; i++) keep.push(i);
    if (typeof at !== 'number' || !isFinite(at)) throw new TypeError('the place to put them must be a number');
    var place = Math.max(k.first, Math.min(Math.floor(at), count));
    if (items.length === 0) return { changed: false, map: keep, unsure: 0, at: place, count: 0 };
    if (!Array.isArray(song[k.field])) song[k.field] = [];
    // A copy of an instrument takes the lowest free id (FMT-033).
    if (kind === 'instruments') items.forEach(function (x) { core.instrumentAdd(song, x); });
    else items.forEach(function (x) { song[k.field].push(JSON.parse(JSON.stringify(x))); });
    var added = [];
    for (var j = 0; j < items.length; j++) added.push(count + j);
    var unsure = 0;
    if (place < count) unsure = moveItems(song, kind, added, place).unsure;
    var map = keep.map(function (v) { return v < place ? v : v + items.length; });
    return { changed: true, map: map, unsure: unsure, at: place, count: items.length };
  }

  // The new indices of `list` after a change whose map is `map`, the gone left out.
  function mapIndices(map, list) {
    var out = [];
    (list || []).forEach(function (i) { var v = map[i]; if (typeof v === 'number' && v !== -1 && out.indexOf(v) === -1) out.push(v); });
    return out.sort(function (a, b) { return a - b; });
  }

  // The instrument the screen holds by `id` after a change from `before`
  // to `after`: the same while `after` has it, else the one now at the
  // place it had (or the last); null when no instrument is left.
  function keptInstrument(before, after, id) {
    var n = after && Array.isArray(after.samples) ? after.samples.length : 0;
    if (!n) return null;
    if (core.instrumentPlace(after, id) !== -1) return id;
    var was = core.instrumentPlace(before, id);
    return core.instrumentIdAt(after, Math.max(0, Math.min(was === -1 ? 0 : was, n - 1)));
  }

  core.LIST_KINDS = KINDS;
  core.keptInstrument = keptInstrument;
  core.insertItems = insertItems;
  core.mapIndices = mapIndices;
  core.itemUses = itemUses;
  core.itemUseCount = itemUseCount;
  core.moveItems = moveItems;
  core.nudgeItems = nudgeItems;
  core.deleteItems = deleteItems;
  core.renumberItems = renumberItems;
})();
