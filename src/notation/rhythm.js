// SPDX-License-Identifier: GPL-3.0-or-later
// Rows to note values (NOT-004, docs/15-notation-and-tab.md sections 2 and
// 3). Pure: no page. Loaded on first use (the notation group).
//
//   App.notation.splitAtBars(startRow, lengthRows, rowsPerBar) ->
//     [{ startRow, lengthRows }]: the note cut at each bar line it crosses
//   App.notation.splitDuration(lengthRows, rowsPerQuarter) ->
//     [{ value, dots, rows, tieToNext }]: the length as note values (whole,
//     half, quarter, eighth, 16th, 32nd; single dots up to a dotted half,
//     never a dotted whole), the fewest that add up to it, largest first,
//     each tied to the next. rowsPerQuarter is the song's rows a quarter
//     note (4 when a row is a sixteenth). A RangeError for a length that is
//     not a whole number of rows above 0, or that no values add up to.
//   App.notation.valueOf(rows, rowsPerQuarter) -> { value, dots } of the
//     single value that long, or null
//   App.notation.PLAIN: the plain values in quarters, longest first
'use strict';
(function () {
  var App = window.App = window.App || {};
  var notation = App.notation = App.notation || {};

  // Each value's length in quarter notes, longest first; dotted after plain.
  var VALUES = [
    { value: 'whole', dots: 0, quarters: 4 },
    { value: 'half', dots: 1, quarters: 3 },
    { value: 'half', dots: 0, quarters: 2 },
    { value: 'quarter', dots: 1, quarters: 1.5 },
    { value: 'quarter', dots: 0, quarters: 1 },
    { value: 'eighth', dots: 1, quarters: 0.75 },
    { value: 'eighth', dots: 0, quarters: 0.5 },
    { value: '16th', dots: 1, quarters: 0.375 },
    { value: '16th', dots: 0, quarters: 0.25 },
    { value: '32nd', dots: 1, quarters: 0.1875 },
    { value: '32nd', dots: 0, quarters: 0.125 }
  ];
  var PLAIN = VALUES.filter(function (v) { return !v.dots; });

  var whole = function (x) { return Math.abs(x - Math.round(x)) < 1e-9; };

  // The values a row count can use at this many rows a quarter: those that
  // are a whole number of rows.
  function usable(rowsPerQuarter) {
    var out = [];
    VALUES.forEach(function (v) {
      var rows = v.quarters * rowsPerQuarter;
      if (rows >= 1 - 1e-9 && whole(rows)) out.push({ value: v.value, dots: v.dots, rows: Math.round(rows) });
    });
    return out;
  }

  function valueOf(rows, rowsPerQuarter) {
    var list = usable(rowsPerQuarter);
    for (var i = 0; i < list.length; i++) if (list[i].rows === rows) return { value: list[i].value, dots: list[i].dots };
    return null;
  }

  function splitDuration(lengthRows, rowsPerQuarter) {
    if (!(typeof lengthRows === 'number' && Number.isInteger(lengthRows) && lengthRows > 0)) {
      throw new RangeError('a length must be a whole number of rows above 0');
    }
    if (!(rowsPerQuarter > 0)) throw new RangeError('rows a quarter must be above 0');
    var list = usable(rowsPerQuarter);
    // The fewest values for each count of rows up to the length (a table,
    // as a greedy choice can miss: 5 rows at 16 a quarter is a dotted 32nd
    // and a 32nd, which no largest-first choice finds).
    var best = [0];
    for (var n = 1; n <= lengthRows; n++) {
      var b = Infinity;
      for (var i = 0; i < list.length; i++) {
        var r = list[i].rows;
        if (r <= n && best[n - r] + 1 < b) b = best[n - r] + 1;
      }
      best.push(b);
    }
    if (best[lengthRows] === Infinity) throw new RangeError('no note values add up to ' + lengthRows + ' rows');
    var out = [];
    var left = lengthRows;
    while (left > 0) {
      for (var j = 0; j < list.length; j++) {
        var v = list[j];
        if (v.rows <= left && best[left - v.rows] === best[left] - 1) {
          out.push({ value: v.value, dots: v.dots, rows: v.rows, tieToNext: true });
          left -= v.rows;
          break;
        }
      }
    }
    out[out.length - 1].tieToNext = false;
    return out;
  }

  function splitAtBars(startRow, lengthRows, rowsPerBar) {
    var out = [];
    var at = startRow;
    var end = startRow + lengthRows;
    while (at < end) {
      var barEnd = (Math.floor(at / rowsPerBar) + 1) * rowsPerBar;
      var to = Math.min(end, barEnd);
      out.push({ startRow: at, lengthRows: to - at });
      at = to;
    }
    return out;
  }

  notation.splitAtBars = splitAtBars;
  notation.splitDuration = splitDuration;
  notation.valueOf = valueOf;
  notation.PLAIN = PLAIN.map(function (v) { return { value: v.value, quarters: v.quarters }; });
})();
