// SPDX-License-Identifier: GPL-3.0-or-later
// The song's time (UIX-030): the second every row of every block plays at,
// from the song's real tempo and its machine's real frame rate (ENG-011), so
// the time bar, the time column, a note's start and length and the Song
// page's lengths all read the one clock. A tempo that needs two speeds (6, 6,
// 6, 7), a speed or tempo change on a step and a tempo that carries on across
// blocks are all taken as the player takes them (core.blockPace).
//
//   core.songTimes(song) -> { rate, frames, seconds, blocks, loop }
//     rate: frames a second; frames, seconds: the song played once;
//     blocks[i]: { position, pattern, rows, startFrame, endFrame, start,
//       end, length, rowFrames } for entry i of the song order: start and
//       end in seconds from the song's start, length in seconds, and
//       rowFrames the frame each row starts on (rows + 1 numbers, from the
//       block's own start)
//     loop: { start, end } in seconds from the song's start, the loop's
//       own start and end (core.loopOf)
//   core.blockTimes(times, position) -> the block of that entry, or null
//   core.timeOfRow(times, position, row) -> seconds from the song's start
//     at which `row` (a whole or fractional row) of that entry plays
//   core.timeInBlock(times, position, row) -> the same, from the block's start
//   core.rowOfTime(times, seconds) -> { position, row } the place a time
//     falls in (row fractional); past the end, the end of the last block
//   core.secondsOfRows(times, position, from, to) -> seconds from row `from`
//     to row `to` of that entry
//   core.formatTime(seconds, places) -> "m:ss" with `places` (0 to 2)
//     decimals, floored so a time never reads later than it is: "0:12.8"
//   core.formatLength(seconds) -> "0.4 s" for under a minute ("12.8 s"),
//     else "1:05.3": a length, not a place
//   core.barsOf(song, rows) -> the bars the rows make, to one decimal where
//     they are not whole: 8, 2.5
'use strict';
(function () {
  var App = window.App = window.App || {};
  var core = App.core = App.core || {};

  function songTimes(song) {
    var rate = core.rateOf(song);
    var pace = core.songPace(song);
    var frame = 0;
    var blocks = song.positions.map(function (index, position) {
      var pattern = song.patterns[index];
      var paced = core.blockPace(song, index, pace);
      pace = paced.end;
      var rowFrames = [0];
      paced.speeds.forEach(function (n) { rowFrames.push(rowFrames[rowFrames.length - 1] + n); });
      var startFrame = frame;
      frame += rowFrames[rowFrames.length - 1];
      return {
        position: position, pattern: index, rows: pattern.rows,
        startFrame: startFrame, endFrame: frame,
        start: startFrame / rate, end: frame / rate, length: (frame - startFrame) / rate,
        rowFrames: rowFrames
      };
    });
    var times = { rate: rate, frames: frame, seconds: frame / rate, blocks: blocks, loop: { start: 0, end: frame / rate } };
    if (core.loopOf && blocks.length) {
      var lp = core.loopOf(song);
      times.loop = {
        start: timeOfRow(times, lp.start.position, lp.start.row),
        end: timeOfRow(times, lp.end.position, lp.end.row)
      };
    }
    return times;
  }

  function blockTimes(times, position) { return times.blocks[position] || null; }

  // Seconds from the song's start at a (fractional) row of an entry.
  function timeOfRow(times, position, row) {
    var b = times.blocks[position];
    if (!b) return position >= times.blocks.length ? times.seconds : 0;
    var r = Math.max(0, Math.min(b.rows, row));
    var whole = Math.floor(r);
    var a = b.rowFrames[whole];
    var z = b.rowFrames[Math.min(whole + 1, b.rows)];
    return (b.startFrame + a + (z - a) * (r - whole)) / times.rate;
  }

  function timeInBlock(times, position, row) {
    var b = times.blocks[position];
    return b ? timeOfRow(times, position, row) - b.start : 0;
  }

  function secondsOfRows(times, position, from, to) {
    return timeOfRow(times, position, to) - timeOfRow(times, position, from);
  }

  // The place a time falls in; row is fractional.
  function rowOfTime(times, seconds) {
    var f = seconds * times.rate;
    var blocks = times.blocks;
    if (!blocks.length) return { position: 0, row: 0 };
    if (f >= blocks[blocks.length - 1].endFrame) return { position: blocks.length - 1, row: blocks[blocks.length - 1].rows };
    if (f < 0) f = 0;
    var lo = 0, hi = blocks.length - 1;
    while (lo < hi) {
      var mid = (lo + hi + 1) >> 1;
      if (blocks[mid].startFrame <= f) lo = mid; else hi = mid - 1;
    }
    var b = blocks[lo];
    var inside = f - b.startFrame;
    var r = 0;
    while (r < b.rows - 1 && b.rowFrames[r + 1] <= inside) r++;
    var span = b.rowFrames[r + 1] - b.rowFrames[r];
    return { position: lo, row: r + (span > 0 ? (inside - b.rowFrames[r]) / span : 0) };
  }

  // A tiny bias keeps a time that is a whole tenth or hundredth (to floating
  // point) from reading one below.
  function formatTime(seconds, places) {
    var p = places === undefined ? 1 : places;
    var scale = Math.pow(10, p);
    var total = Math.floor(Math.max(0, seconds) * scale + 1e-6);
    var whole = Math.floor(total / scale);
    var m = Math.floor(whole / 60);
    var s = whole % 60;
    var text = m + ':' + (s < 10 ? '0' : '') + s;
    if (p > 0) {
      var frac = String(total % scale);
      while (frac.length < p) frac = '0' + frac;
      text += '.' + frac;
    }
    return text;
  }

  function formatLength(seconds) {
    if (seconds >= 60) return formatTime(seconds, 1);
    var v = Math.round(Math.max(0, seconds) * 10) / 10;
    return v.toFixed(1) + ' s';
  }

  function barsOf(song, rows) {
    var beats = song.timeSignature ? song.timeSignature.beats : 4;
    var perBar = (song.rowsPerBeat || 4) * beats;
    var v = rows / perBar;
    return Math.round(v * 10) / 10;
  }

  core.songTimes = songTimes;
  core.blockTimes = blockTimes;
  core.timeOfRow = timeOfRow;
  core.timeInBlock = timeInBlock;
  core.secondsOfRows = secondsOfRows;
  core.rowOfTime = rowOfTime;
  core.formatTime = formatTime;
  core.formatLength = formatLength;
  core.barsOf = barsOf;
})();
