// SPDX-License-Identifier: GPL-3.0-or-later
// Walking every cell and every part note of a project, and the arpeggios
// list's renumbering through them: the one copy the list moves
// (src/core/list-items.js, loaded with Pro) and the labelled-block writer
// (src/core/plan-cells.js, loaded at start: it tidies the ornaments a
// chord in turn leaves unnamed) both use. Pure: no page.
//
//   App.core.songWalk.songsOf(song)        -> [the project's own song and each subsong], live
//   App.core.songWalk.columnsOf(pattern)   -> [{ key, list }]: each channel's cells,
//     its extra columns, the virtual channel (key 'chip:column' or 'v')
//   App.core.songWalk.eachCell(song, fn)   fn(cell, column list, row) for every cell
//     of every column of every block of every song of the project
//   App.core.songWalk.eachPartNote(song, fn) fn(note, part list, index) for every
//     part note and drum hit of every block's parts (last to first in each list)
//   App.core.songWalk.ornamentsNamed(song) -> [true | false, by ornament]: named by a
//     cell, a part note or a part note's own cell anywhere in the project
//   App.core.songWalk.renumberOrnaments(song, map) every cell, part note and part
//     note's own cell naming ornament i names map[i] (0 where map[i] is -1).
//     The list itself is the caller's.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var core = App.core = App.core || {};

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

  // fn(x) for every cell, part note and part note's own cell (UIX-026).
  function eachOrnamentHolder(song, fn) {
    eachCell(song, fn);
    eachPartNote(song, function (n) {
      fn(n);
      if (Array.isArray(n.cells)) n.cells.forEach(function (c) { if (c) fn(c); });
    });
  }

  function ornamentsNamed(song) {
    var out = (song.ornaments || []).map(function () { return false; });
    eachOrnamentHolder(song, function (x) {
      if (x && typeof x.ornament === 'number' && x.ornament >= 0 && x.ornament < out.length) out[x.ornament] = true;
    });
    return out;
  }

  function renumberOrnaments(song, map) {
    eachOrnamentHolder(song, function (x) {
      if (!x || x.ornament === undefined) return;
      var to = map[x.ornament];
      x.ornament = to === -1 ? 0 : to;
    });
  }

  core.songWalk = Object.freeze({ songsOf: songsOf, columnsOf: columnsOf, eachCell: eachCell, eachPartNote: eachPartNote, ornamentsNamed: ornamentsNamed, renumberOrnaments: renumberOrnaments });
})();
