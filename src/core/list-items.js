// SPDX-License-Identifier: GPL-3.0-or-later
// Moving, deleting and nudging items in the song's three lists: the
// instruments (song.samples), the arpeggios (song.ornaments, from 1: 0 is
// "no arpeggio" and never moves) and the moves (song.moves, named from 1 in
// the move effects). Every note and cell that uses a moved or deleted item
// is renumbered everywhere in the project: the cells of every column
// (channels, extra columns, the virtual channel) of every block of every
// song in it, and the kits' drums. Pure: no page. Each change is one call,
// so the screen makes it one undo step (store.edit).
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
//
// The map is also how the screen follows: an item it had chosen or open at
// index i is now at map[i] (-1: gone).
//
// What a note uses: the instrument, arpeggio and moves in force on its
// column at each row while it sounds (a note sounds from its row until the
// next note or stop in its column), walked in the order the song plays,
// the loop's second time included; a block the order list never reaches
// counts only what its cells name.
//
// Deleting (one reading each, recorded with the job's report):
//   an instrument: every note that would play it stops there instead (its
//     note becomes a stop; the cell's other fields stay, as they set what
//     later notes play); a kit drum that plays it is taken out of its kit
//   an arpeggio: cells that start it start "no arpeggio" (0) instead
//   a move: effects that start it stop the move on that target instead
//
// The first instrument: a column starts playing instrument 0 until a cell
// names one (sequencer.js, newChannel). When a move changes which
// instrument is 0, the first note of each column that played it without
// naming it is given its new number. Where that same cell is also reached
// with another instrument in force (its block played again later, or by
// the loop), that later playing changes: `unsure` counts those cells.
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

  function freshState() { return { sample: 0, named: false, ornament: 0, note: null, move: { note: 0, buzz: 0 } }; }

  // Walks one song in the order it plays: every position, then the loop's
  // second time with what the first left in force. visit(cell, column
  // list, row, state before the cell, state after it, first time?, the
  // column's key) for
  // every row; patterns never played are walked last with nothing in force
  // (unknown: -1), so only what their cells name counts.
  function walk(s, visit) {
    var states = {};
    var seen = {};
    var stateFor = function (key) { if (!states[key]) states[key] = freshState(); return states[key]; };
    function playPattern(p, first, own) {
      columnsOf(p).forEach(function (c) {
        var st = own ? own(c.key) : stateFor(c.key);
        for (var row = 0; row < c.list.length; row++) {
          var cell = c.list[row];
          var before = { sample: st.sample, named: st.named, ornament: st.ornament, note: st.note, move: { note: st.move.note, buzz: st.move.buzz } };
          if (cell) {
            if (cell.sample !== undefined) { st.sample = cell.sample; st.named = true; }
            if (cell.ornament !== undefined) st.ornament = cell.ornament;
            (cell.effects || []).forEach(function (fx) {
              var target = MOVE_TYPES[fx.type];
              if (!target) return;
              st.move[target] = fx.type === 'move' || fx.type === 'buzzMove' ? fx.move : 0;
            });
            if (typeof cell.note === 'number') st.note = cell;
            else if (cell.note === 'off') st.note = null;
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
        if (!own[key]) { own[key] = freshState(); own[key].sample = -1; own[key].ornament = -1; }
        return own[key];
      });
    });
  }

  // The items each sounding note uses: on(note cell, item index) for every
  // row it sounds, in every song of the project.
  function eachUse(song, kind, on) {
    kindOf(kind);
    songsOf(song).forEach(function (s) {
      walk(s, function (cell, list, row, before, st) {
        if (!st.note) return;
        if (kind === 'instruments') { if (st.sample >= 0) on(st.note, st.sample); }
        else if (kind === 'arpeggios') { if (st.ornament >= 0) on(st.note, st.ornament); }
        else {
          if (st.move.note > 0) on(st.note, st.move.note - 1);
          if (st.move.buzz > 0) on(st.note, st.move.buzz - 1);
        }
      });
    });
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

  // The first note of each column that plays instrument 0 without naming
  // it, in each song; and how many of them are also reached with another
  // instrument in force.
  function firstUnnamed(song) {
    var pins = new Set();
    songsOf(song).forEach(function (s) {
      var done = {};
      walk(s, function (cell, list, row, before, st, first, col) {
        if (!first || done[col]) return;
        if (before.named) { done[col] = true; return; }
        if (!cell) return;
        if (cell.sample !== undefined) { done[col] = true; return; }
        if (typeof cell.note === 'number') { pins.add(cell); done[col] = true; }
      });
    });
    var unsure = new Set();
    if (pins.size) {
      songsOf(song).forEach(function (s) {
        walk(s, function (cell, list, row, before) {
          if (cell && pins.has(cell) && before.sample !== 0) unsure.add(cell);
        });
      });
    }
    return { pins: pins, unsure: unsure.size };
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
    var gone = map.map(function (v) { return v === -1; });
    var unsure = 0;

    if (kind === 'instruments') {
      // Notes that would play a deleted instrument stop there instead.
      var stops = new Set();
      if (gone.some(Boolean)) {
        songsOf(song).forEach(function (s) {
          walk(s, function (cell, l, row, before) {
            if (!cell) return;
            var named = cell.sample !== undefined;
            if (named && gone[cell.sample]) { if (typeof cell.note === 'number' || before.note) stops.add(cell); }
            else if (!named && typeof cell.note === 'number' && before.sample >= 0 && gone[before.sample]) stops.add(cell);
          });
        });
      }
      var first = map[0] !== 0 && map[0] !== -1 ? firstUnnamed(song) : null;
      eachCell(song, function (cell, l, row) {
        if (stops.has(cell)) cell.note = 'off';
        if (cell.sample !== undefined) {
          if (gone[cell.sample]) delete cell.sample;
          else cell.sample = map[cell.sample];
        }
        if (first && first.pins.has(cell)) cell.sample = map[0];
        if (Object.keys(cell).length === 0) l[row] = null;
      });
      if (first) unsure = first.unsure;
      // The kits' drums (song.js: { name, sample }).
      (song.kits || []).forEach(function (kit) {
        if (!kit || !Array.isArray(kit.drums)) return;
        kit.drums = kit.drums.filter(function (d) { return !(d && gone[d.sample]); });
        kit.drums.forEach(function (d) { if (d && typeof d.sample === 'number') d.sample = map[d.sample]; });
      });
    } else if (kind === 'arpeggios') {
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
    return { changed: true, map: map.slice(), unsure: unsure };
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
    items.forEach(function (x) { song[k.field].push(JSON.parse(JSON.stringify(x))); });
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

  core.LIST_KINDS = KINDS;
  core.insertItems = insertItems;
  core.mapIndices = mapIndices;
  core.itemUses = itemUses;
  core.itemUseCount = itemUseCount;
  core.moveItems = moveItems;
  core.nudgeItems = nudgeItems;
  core.deleteItems = deleteItems;
  core.renumberItems = renumberItems;
})();
