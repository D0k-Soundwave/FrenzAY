// SPDX-License-Identifier: GPL-3.0-or-later
// Where the user sets the song's loop on a row (EXP-014, EDT-001;
// docs/design/import-export.md section 11 point 1): the Simple roll's ruler
// inside a block, Pro's order list and the grid's row numbers. The Song
// stage's block edges use the song model (song-model.js). A change that
// would put the end before the start is refused and the reason said.
//
//   ui.loopPlaces.startAt(song, position, row)  -> core.setLoopStart's answer
//   ui.loopPlaces.endAfter(song, position, row) -> the loop ends after that row
//                                                  (row null: after the whole position)
//   ui.loopPlaces.marks(song, position)         -> { start, end }: the row the loop
//       starts on, and the last row it plays, in that position (null where not there)
//   ui.loopPlaces.reason(why)                   -> the sentence for a refusal
//   ui.loopPlaces.nth(n)                        -> "first", "second", ... "11th", "22nd"
//   ui.loopPlaces.blockOf(song, position)       -> { start, count, name, nth }: the Simple
//       block that position is in (a run of one pattern), its display name, and
//       which of the blocks of that name it is (0 when the name is not repeated)
//   ui.loopPlaces.placeWords(song, which, place, shown, perBar)
//       the words for the loop's start ('start') or end ('end') place, seen from
//       position `shown`: "bar b step s" in the block on screen, else "the start
//       of Chorus" / "the end of the second Chorus", inside another block "bar b
//       step s of Chorus" in that block's own bars (help text BH)
//   ui.loopPlaces.handleTitle(song, which, place, at) -> a ruler handle's title; at is
//       'inside', or the edge it waits at: 'left' or 'right'
//   ui.loopPlaces.apply(store, change)          -> one loop change as one undo step,
//       a refusal said in the status line; true when made
//   ui.loopPlaces.atCursor(store, which)        -> the loop starts on ('start') or ends
//       after ('end') the cursor row (Pro's More on a tablet)
//   ui.loopPlaces.line(song, shown, perBar)     -> "Loop: {start} to {end}"
//   ui.loopPlaces.rowsBefore(song, position)    -> the song's rows before that position
//   ui.loopPlaces.placeAt(song, index)          -> { position, row } of the song's
//       index-th row (null past the end)
//   ui.loopPlaces.openMenu(anchor, store, position, row)
//       a small menu at `anchor`: "Loop starts here" and "Loop ends here"
//       (row null: the whole position, for the order list), each one undo step;
//       a refusal is said in the status line
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  function startAt(song, position, row) { return App.core.setLoopStart(song, position, row || 0); }
  function endAfter(song, position, row) {
    return App.core.setLoopEnd(song, position, row === null || row === undefined ? null : row + 1);
  }
  function marks(song, position) {
    var L = App.core.loopOf(song);
    return {
      start: L.start.position === position ? L.start.row : null,
      end: L.end.position === position ? L.end.row - 1 : null
    };
  }
  function reason(why) { return ui.t(why === 'end-before-start' ? 'loop.end-before-start' : 'loop.no-such-place'); }

  function nth(n) {
    if (n >= 1 && n <= 10) return ui.t('loop.nth.' + n);
    var tens = n % 100, ones = n % 10;
    var end = tens >= 11 && tens <= 13 ? 'th' : ones === 1 ? 'st' : ones === 2 ? 'nd' : ones === 3 ? 'rd' : 'th';
    return ui.t('loop.nth.' + end, { n: n });
  }
  function nameOf(song, p) {
    var pat = song.patterns[p];
    return pat && pat.name ? pat.name : ui.t('simple.block-default', { n: App.core.blockNumber(song, p) });
  }
  // The blocks as Simple's Song stage counts them: a run of one pattern is one block, split where
  // song.blockStarts marks a block's start (App.core.isBlockStart).
  function blocks(song) {
    var out = [];
    song.positions.forEach(function (p, i) {
      var last = out[out.length - 1];
      if (last && !App.core.isBlockStart(song, i)) { last.count += 1; return; }
      out.push({ pattern: p, start: i, count: 1, name: nameOf(song, p) });
    });
    var seen = {}, total = {};
    out.forEach(function (b) { total[b.name] = (total[b.name] || 0) + 1; });
    out.forEach(function (b) { seen[b.name] = (seen[b.name] || 0) + 1; b.nth = total[b.name] > 1 ? seen[b.name] : 0; });
    return out;
  }
  function blockOf(song, position) {
    var list = blocks(song);
    for (var i = 0; i < list.length; i++) if (position >= list[i].start && position < list[i].start + list[i].count) return list[i];
    return null;
  }
  function rowsAt(song, position) {
    var pat = song.patterns[song.positions[position]];
    return pat ? pat.rows : 0;
  }
  function stepWords(row, perBar) {
    return ui.t('loop.place.step', { bar: Math.floor(row / perBar) + 1, step: row % perBar + 1 });
  }
  // which: 'start' (place.row is the first row played) or 'end' (place.row is
  // the row after the last one played).
  function placeWords(song, which, place, shown, perBar) {
    var last = which === 'end' ? place.row - 1 : place.row;
    if (place.position === shown) return stepWords(last, perBar);
    var b = blockOf(song, place.position);
    if (b && which === 'start' && place.row === 0 && place.position === b.start) {
      return b.nth ? ui.t('loop.place.blockStartNth', { nth: nth(b.nth), block: b.name }) : ui.t('loop.place.blockStart', { block: b.name });
    }
    if (b && which === 'end' && place.row === rowsAt(song, place.position) && place.position === b.start + b.count - 1) {
      return b.nth ? ui.t('loop.place.blockEndNth', { nth: nth(b.nth), block: b.name }) : ui.t('loop.place.blockEnd', { block: b.name });
    }
    // Inside another block, away from its edges: the step in that block's own
    // bars (a block played twice in a row counts on from its first time), and
    // the block named, with which one when its name is repeated.
    if (!b) return stepWords(last, perBar);
    var inBlock = last;
    for (var p = b.start; p < place.position; p++) inBlock += rowsAt(song, p);
    var at = { bar: Math.floor(inBlock / perBar) + 1, step: inBlock % perBar + 1, block: b.name };
    if (b.nth) { at.nth = nth(b.nth); return ui.t('loop.place.stepInNth', at); }
    return ui.t('loop.place.stepIn', at);
  }
  // The title of a ruler handle: `at` is 'inside' (its place is in the bar on
  // screen), or the edge it waits at, 'left' or 'right' (help text BH).
  function handleTitle(song, which, place, at) {
    if (at === 'inside') return ui.t('loop.handle.' + which + '.title');
    var b = blockOf(song, place.position);
    var key = which === 'start' ? (at === 'right' ? 'loop.handle.startElsewhere.right' : 'loop.handle.startElsewhere')
      : (at === 'left' ? 'loop.handle.endElsewhere.left' : 'loop.handle.endElsewhere');
    return ui.t(key, { block: b ? b.name : '' });
  }
  function line(song, shown, perBar) {
    var L = App.core.loopOf(song);
    return ui.t('loop.line', { start: placeWords(song, 'start', L.start, shown, perBar), end: placeWords(song, 'end', L.end, shown, perBar) });
  }
  function rowsBefore(song, position) {
    var n = 0;
    for (var i = 0; i < position; i++) n += rowsAt(song, i);
    return n;
  }
  function placeAt(song, index) {
    if (index < 0) return null;
    for (var p = 0; p < song.positions.length; p++) {
      var r = rowsAt(song, p);
      if (index < r) return { position: p, row: index };
      index -= r;
    }
    return null;
  }

  // One loop change as one undo step; a refusal is said in the status line.
  function apply(store, change) {
    var why = null;
    store.edit(function (s) {
      var r = change(s);
      if (!r.ok) why = r.why;
      return r.ok;
    });
    if (why) store.set({ notice: reason(why) });
    return !why;
  }
  // Pro on a tablet: the loop set at the cursor row ('start': it starts on that
  // row; 'end': it ends after it), from the Pro bar's More.
  function atCursor(store, which) {
    var st = store.state;
    return apply(store, function (s) { return which === 'start' ? startAt(s, st.position, st.row) : endAfter(s, st.position, st.row); });
  }

  var open = null;
  function openMenu(anchor, store, position, row) {
    if (!ui.popover || !anchor) return;
    if (open && open.isOpen()) open.close(false);
    var doc = anchor.ownerDocument;
    var h = ui.h, t = ui.t;
    var whole = row === null || row === undefined;
    function run(change) { apply(store, change); }
    open = ui.popover(anchor, {
      role: 'menu', label: t('loop.menu'), cls: 'menu-list',
      build: function (close) {
        var item = function (key, change) {
          return h(doc, 'button', {
            class: 'menu-item', type: 'button', role: 'menuitem', 'data-help': 'loop.menu',
            on: { click: function () { close(false); run(change); } }
          }, [h(doc, 'span', { class: 'menu-label', text: t(key) })]);
        };
        return [
          item(whole ? 'loop.start-position' : 'loop.start-row', function (s) { return startAt(s, position, whole ? 0 : row); }),
          item(whole ? 'loop.end-position' : 'loop.end-row', function (s) { return endAfter(s, position, whole ? null : row); })
        ];
      }
    });
    var first = open.el.querySelector('.menu-item');
    if (first) first.focus();
  }

  ui.loopPlaces = {
    startAt: startAt, endAfter: endAfter, marks: marks, reason: reason, openMenu: openMenu, apply: apply, atCursor: atCursor, handleTitle: handleTitle,
    nth: nth, blockOf: blockOf, placeWords: placeWords, line: line, rowsBefore: rowsBefore, placeAt: placeAt
  };
})();
