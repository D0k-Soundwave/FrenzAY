// SPDX-License-Identifier: GPL-3.0-or-later
// The frame hand-over (ENG-016): the shape of what passes from a producer
// (the sequencer, the planner) to every consumer (the engine, the
// exporters, the WAV and the stems).
//
// The base frame: for each chip, for each frame, 14 numbers, one for each
// register R0 to R13, applied together at the frame's start. 255 in R13
// means "do not write the shape" (writing the shape restarts the buzz).
// Every song today needs nothing more.
//
// Extras: a list beside the frames, for what one value a register a frame
// cannot say. It is empty for every song today; a producer's result holds
// NONE (`extras: none`). Each entry is tied to a chip and a frame:
//   { kind: 'write', chip, frame, at, register, value }
//     a further write: at `at` millionths of a second after the frame's
//     start, write `value` (0 to 255) to `register` (0 to 15: registers
//     beyond 13 are allowed, the ports among them)
//   { kind: 'voice', chip, frame, register, rate, table }
//     a timed voice: from this frame, write `register` from `table` (one
//     or more values 0 to 255) at `rate` writes a second, until stopped
//     The time unit belongs to no machine; the timer that drives a voice
//     comes from the machine's row. Nothing makes or plays extras yet:
//     that is the v2 timer work (ENG-014).
//
// Each consumer says what it can hold ({ chips, extras }) and asks
// canHold(); what it cannot write is refused with a plain reason, never
// dropped silently. A song with no extras takes exactly today's path.
(function () {
  'use strict';
  var App = window.App = window.App || {};
  var core = App.core = App.core || {};

  var REGISTERS = 14;
  var SHAPE = 13;
  var NO_WRITE = 0xff;
  var NONE = Object.freeze([]);
  var EXTRA_KINDS = Object.freeze(['write', 'voice']);
  var MOST_REGISTER = 15;

  // A frame with every register 0 and the shape not written.
  function blank() {
    var f = new Array(REGISTERS).fill(0);
    f[SHAPE] = NO_WRITE;
    return f;
  }
  function copy(f) { return Array.prototype.slice.call(f); }
  function same(a, b) {
    for (var r = 0; r < REGISTERS; r++) if (a[r] !== b[r]) return false;
    return true;
  }
  function isFrame(f) {
    if (!f || f.length !== REGISTERS) return false;
    for (var r = 0; r < REGISTERS; r++) if (!(f[r] >= 0 && f[r] <= 255 && f[r] === Math.floor(f[r]))) return false;
    return true;
  }

  var whole = function (v, lo, hi) { return typeof v === 'number' && v === Math.floor(v) && v >= lo && v <= hi; };
  function isExtra(e) {
    if (!e || typeof e !== 'object' || EXTRA_KINDS.indexOf(e.kind) === -1) return false;
    if (!whole(e.chip, 0, 3) || !whole(e.frame, 0, Infinity) || !whole(e.register, 0, MOST_REGISTER)) return false;
    if (e.kind === 'write') return whole(e.at, 0, Infinity) && whole(e.value, 0, 255);
    return typeof e.rate === 'number' && e.rate > 0 && Array.isArray(e.table) && e.table.length > 0 &&
      e.table.every(function (v) { return whole(v, 0, 255); });
  }

  // The extras of a producer's result (NONE when it has none).
  function extrasOf(heard) { return heard && Array.isArray(heard.extras) ? heard.extras : NONE; }
  function hasExtras(heard) {
    return extrasOf(heard).length > 0 || !!(heard && heard.outro && extrasOf(heard.outro).length > 0);
  }

  // Can a consumer hold what a producer handed over?
  // holds: { chips: the most chips it writes, extras: true if it writes
  //   them, reasons: { chips, extras } its own reason ids (optional) }.
  // heard: a producer's result ({ chips: [frames...], extras, outro }), or
  //   { chips: a count, extras }.
  // -> { ok: true } or { ok: false, what: 'chips' or 'extras', id, values,
  //   error }: id is the string id of the reason, error the same in plain
  //   words for logs and tests.
  function canHold(holds, heard) {
    var h = heard || {};
    var reasons = holds.reasons || {};
    var chips = Array.isArray(h.chips) ? h.chips.length : typeof h.chips === 'number' ? h.chips : 1;
    if (chips > holds.chips) {
      return { ok: false, what: 'chips', id: reasons.chips || 'export.reason.chips', values: { n: chips }, error: 'it uses more than one chip' };
    }
    if (!holds.extras && hasExtras(h)) {
      return { ok: false, what: 'extras', id: reasons.extras || 'placeholder.export.reason.extras', values: {},
        error: 'it has register writes inside a frame or timed voices, which this file cannot hold' };
    }
    return { ok: true };
  }

  core.frame = Object.freeze({
    REGISTERS: REGISTERS, SHAPE: SHAPE, NO_WRITE: NO_WRITE, NONE: NONE, EXTRA_KINDS: EXTRA_KINDS,
    blank: blank, copy: copy, same: same, isFrame: isFrame, isExtra: isExtra,
    extrasOf: extrasOf, hasExtras: hasExtras, canHold: canHold
  });
})();
