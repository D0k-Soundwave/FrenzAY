// SPDX-License-Identifier: GPL-3.0-or-later
// Moves (EDT-021, docs/design/pro-grid.md section 6, compact-player-spec.md
// section 19): curves played on a channel's note (added to its tone
// period) or on the buzz (added to the envelope period), one step every x
// frames, from the row that starts one until another move effect on that
// target replaces it, .00 stops it, or the song loops back to its loop
// position.
//
// The song's Moves list: song.moves (left out when empty), numbered from 1
// in the grid (01 to FF), each
//   { name: text, steps: [offsets, -32768 to 32767, 1 to 64 of them],
//     loop: n }  (loops back to step n after its last) or
//   { name, steps, hold: true }  (stays on its last step)
// as one lane of a lane sound (sound-lanes.js), with no keep.
//
// The four effects of a cell (song.js EFFECT_RANGES):
//   { type: 'vibrato', frames: 1 to 16, depth: 0 to 255 }      7xyz
//   { type: 'buzzVibrato', frames, depth }                     8xyz
//   { type: 'move', frames, move: 0 to 255 }                   Cxyz
//   { type: 'buzzMove', frames, move }                         Dxyz
// A depth or move of 0 stops the move on that target.
//
//   core.MOVE_EFFECTS -> { type: 'note' | 'buzz' }: the four and their targets (features.js)
//   core.moveErrors(moves) -> [{ at, why }], empty when the list is valid
//   core.vibratoCurve(depth) -> { steps, loop: 0 }: the built-in curve
//   core.moveCurve(song, fx) -> { steps, loop } or { steps, hold } that the
//     effect plays, or null where it stops
//   core.startMove(song, fx) -> a channel's state for the move, or null
//   core.moveStep(state) -> the offset the move gives this frame (0 for none; features.js)
//   core.moveOn(state) -> the move moved on by one frame (19.3 point 3; features.js)
//   core.usesMoves(song) -> true where a cell holds one of the four effects (features.js)
//   core.ownMoveErrors(move) -> [{ at, why }]: a move kept on a part's note
//     or sound, { note, buzz } (see below)
//   core.ownMoveCurve(m) -> { steps, loop } (loop -1: it holds)
//   core.ownMoveStep(m, age) -> the offset `age` frames into its note
//   core.partsUseMoves(song) -> true where a part's note or sound has a move (features.js)
//
// Pure: no page, no sound output.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var core = App.core = App.core || {};

  var MOST_MOVES = 255;
  var MOST_STEPS = 64;
  var isInt = core.small.isInt;
  var isObject = core.small.isObject;
  // The four effects' targets, a move stepped on, and whether a song uses
  // moves are answered at start-up (features.js).

  // The vibrato's 16 steps for a depth of 64: up to the depth on step 4,
  // through 0 on step 8, down to minus the depth on step 12 (a sine,
  // rounded). Stored as whole numbers so every machine makes the same
  // curve; the exporter writes the same steps (19.1).
  var VIBRATO = [0, 24, 45, 59, 64, 59, 45, 24, 0, -24, -45, -59, -64, -59, -45, -24];

  function moveErrors(moves) {
    var out = [];
    var bad = function (at, why) { out.push({ at: at, why: why }); };
    if (!Array.isArray(moves)) { bad('', 'must be a list of moves'); return out; }
    if (moves.length > MOST_MOVES) bad('', 'holds at most ' + MOST_MOVES + ' moves');
    moves.forEach(function (m, i) {
      var at = '[' + i + ']';
      if (!isObject(m)) { bad(at, 'must be an object'); return; }
      var extra = Object.keys(m).filter(function (k) { return ['name', 'steps', 'loop', 'hold'].indexOf(k) === -1; });
      if (extra.length) bad(at, 'unknown field ' + extra[0]);
      if (typeof m.name !== 'string') bad(at + '.name', 'must be text');
      if (!Array.isArray(m.steps) || m.steps.length < 1 || m.steps.length > MOST_STEPS) {
        bad(at + '.steps', 'must hold 1 to ' + MOST_STEPS + ' steps');
        return;
      }
      if (m.hold !== undefined && m.hold !== true) bad(at + '.hold', 'must be true, or left out');
      if (m.hold === true) {
        if (m.loop !== undefined) bad(at + '.loop', 'a move that holds has no loop');
      } else if (!isInt(m.loop, 0, m.steps.length - 1)) bad(at + '.loop', 'must point at one of its steps');
      m.steps.forEach(function (s, k) {
        if (!isInt(s, -32768, 32767)) bad(at + '.steps[' + k + ']', 'must be a whole number from -32768 to 32767');
      });
    });
    return out;
  }

  // A step of the curve for a depth: the size rounded half up, the sign kept.
  function vibratoCurve(depth) {
    return {
      steps: VIBRATO.map(function (t) {
        var size = Math.floor((Math.abs(t) * depth + 32) / 64);
        return t < 0 ? -size : size;
      }),
      loop: 0
    };
  }

  function moveCurve(song, fx) {
    if (fx.type === 'vibrato' || fx.type === 'buzzVibrato') return fx.depth > 0 ? vibratoCurve(fx.depth) : null;
    if (!(fx.move > 0)) return null;
    return (song.moves || [])[fx.move - 1] || null;
  }

  // A channel's state for one target: the curve's steps, its loop step
  // (-1 where it holds), frames per step, the step it is on and the frames
  // played on that step.
  function startMove(song, fx) {
    var m = moveCurve(song, fx);
    if (!m) return null;
    return { steps: m.steps, loop: m.hold ? -1 : m.loop, frames: fx.frames, pos: 0, count: 0 };
  }



  // ---- a move kept on a note or a sound (blocks played from Simple parts)
  //
  // A part's note, a chord of the Chords, or a part's sound may carry its
  // own moves: { note: m, buzz: m }, each target optional, at least one,
  // where m is
  //   { frames: 1 to 16, depth: 1 to 255 }   the built-in vibrato (7 / 8)
  //   { frames, steps, loop } or { frames, steps, hold: true }
  //                                          a curve of its own (C / D), as a
  //                                          Moves list entry, with no name
  // The planner plays it from the note's first frame for as long as the
  // note sounds: step n of the curve on the frames n x frames to
  // (n + 1) x frames - 1, then its loop step or its last.
  var OWN_TARGETS = ['note', 'buzz'];
  function ownMoveErrors(move) {
    var out = [];
    var bad = function (at, why) { out.push({ at: at, why: why }); };
    if (!isObject(move)) { bad('', 'must be an object'); return out; }
    var keys = Object.keys(move);
    if (!keys.length) bad('', 'must name the note or the buzz');
    keys.forEach(function (k) {
      if (OWN_TARGETS.indexOf(k) === -1) { bad('.' + k, 'is not the note or the buzz'); return; }
      var m = move[k];
      var at = '.' + k;
      if (!isObject(m)) { bad(at, 'must be an object'); return; }
      if (!isInt(m.frames, 1, 16)) bad(at + '.frames', 'must be 1 to 16 frames a step');
      if (m.depth !== undefined) {
        var extra = Object.keys(m).filter(function (x) { return x !== 'frames' && x !== 'depth'; });
        if (extra.length) bad(at, 'a vibrato has only frames and depth');
        if (!isInt(m.depth, 1, 255)) bad(at + '.depth', 'must be 1 to 255');
        return;
      }
      var rest = {};
      Object.keys(m).forEach(function (x) { if (x !== 'frames') rest[x] = m[x]; });
      rest.name = '';
      moveErrors([rest]).forEach(function (e) { bad(at + e.at.replace(/^\[0\]/, ''), e.why); });
    });
    return out;
  }

  // The curve of one target: { steps, loop } (loop -1 where it holds).
  function ownMoveCurve(m) {
    if (m.depth !== undefined) return { steps: vibratoCurve(m.depth).steps, loop: 0 };
    return { steps: m.steps, loop: m.hold ? -1 : m.loop };
  }

  // The offset a move of one target gives `age` frames into its note.
  function ownMoveStep(m, age) {
    if (!m) return 0;
    var c = ownMoveCurve(m);
    var n = Math.floor(age / m.frames);
    var last = c.steps.length - 1;
    if (n <= last) return c.steps[n];
    if (c.loop < 0) return c.steps[last];
    return c.steps[c.loop + (n - c.loop) % (c.steps.length - c.loop)];
  }

  // True where a note of a block's parts, or a part's chosen sound (or one
  // of its ranges or its Lite version), carries a move.

  core.ownMoveErrors = ownMoveErrors;
  core.ownMoveCurve = ownMoveCurve;
  core.ownMoveStep = ownMoveStep;
  core.MOST_MOVES = MOST_MOVES;
  core.moveErrors = moveErrors;
  core.vibratoCurve = vibratoCurve;
  core.moveCurve = moveCurve;
  core.startMove = startMove;
  (core.featureFiles = core.featureFiles || {}).moves = true;
})();
