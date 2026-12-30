// SPDX-License-Identifier: GPL-3.0-or-later
// The Write tools' workings (Simple slice 7, board desktop-25): tap tempo
// and the tempo played true (EDT-020), tidy timing, move up and move
// down, box selection, the span a selection plays, and the notes a recording
// writes (docs/design/simple-mode.md 4.4; BGN-010, BGN-011, BGN-019,
// EDT-009, EDT-010, EDT-011).
//
// Pure: no page, no sound. Nothing here changes a song; each function
// returns what should change and the screen makes the one undo step.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  var core = App.core;

  // A pause longer than this starts the taps again. 2,000 ms is 30 taps a
  // minute [C: 60,000 ms / 2,000 ms], below the slowest tempo anyone taps.
  var TAP_RESET_MS = 2000;
  var TAPS_NEEDED = 4;       // "After four taps" (help text O.2, tempo.tap)
  var TAPS_KEPT = 8;         // the mean gap is of the last eight taps [A: enough to smooth a slip, few enough to follow a change of mind]
  var SPEED_MIN = 1, SPEED_MAX = 255;   // pt3.limit.speed, help text P.1

  var mod12 = function (n) { return ((n % 12) + 12) % 12; };

  // ---- tap tempo (EDT-010)

  // The taps kept after one more at `at` (ms): all the earlier ones, unless
  // too long has passed, when this one starts afresh.
  function tapsAfter(taps, at) {
    var last = taps.length ? taps[taps.length - 1] : null;
    if (last !== null && at - last > TAP_RESET_MS) return [at];
    return taps.concat([at]);
  }

  // The tempo tapped: { bpm } from the mean gap of the last taps, or null
  // before four taps.
  function tapTempo(taps) {
    if (taps.length < TAPS_NEEDED) return null;
    var use = taps.slice(-TAPS_KEPT);
    var gap = (use[use.length - 1] - use[0]) / (use.length - 1);
    return { bpm: Math.round(60000 / gap) };
  }

  var rowsPerBeat = App.core.small.rowsPerBeat;
  function bpmAt(song, speed) { return Math.round(core.rateOf(song) * 60 / (speed * rowsPerBeat(song))); }

  // The speed whose tempo is nearest to a tapped one, and that tempo as it
  // will really play: { speed, bpm }.
  function nearestTempo(song, bpm) {
    var exact = core.rateOf(song) * 60 / (Math.max(1, bpm) * rowsPerBeat(song));
    var best = null;
    var lo = Math.max(SPEED_MIN, Math.min(SPEED_MAX, Math.floor(exact)));
    var hi = Math.max(SPEED_MIN, Math.min(SPEED_MAX, Math.ceil(exact)));
    [lo, hi].forEach(function (speed) {
      var d = Math.abs(core.rateOf(song) * 60 / (speed * rowsPerBeat(song)) - bpm);
      if (best === null || d < best.d) best = { speed: speed, d: d };
    });
    return { speed: best.speed, bpm: bpmAt(song, best.speed) };
  }

  // The tempo as it will really play (true tempo, EDT-020): the tempo
  // asked for, at the speeds that give it on the song's machine. ->
  // { bpm, speeds, speed (the first) }. Held to the tempos whose speeds are
  // 1 to 255 frames a step.
  // Every whole tempo the player can play the song at (D0k's ruling,
  // 6 December 2026): from the slowest step (255 frames) to the fastest
  // (1 frame), on the song's machine and steps in a beat. A tempo between two
  // speeds is played true by a run of speeds (EDT-020).
  // -> { lowest, highest } in whole beats a minute.
  function tempoRange(song) {
    var perBeat = rowsPerBeat(song) * 1;
    var rate = core.rateOf(song);
    return { lowest: Math.max(1, Math.ceil(rate * 60 / (SPEED_MAX * perBeat))), highest: Math.floor(rate * 60 / (SPEED_MIN * perBeat)) };
  }
  function trueTempo(song, bpm) {
    var exact = core.rateOf(song) * 60 / (Math.max(1e-6, bpm) * rowsPerBeat(song));
    var asked = exact < SPEED_MIN ? bpmAt(song, SPEED_MIN) : (exact > SPEED_MAX ? bpmAt(song, SPEED_MAX) : bpm);
    var speeds = core.tempoSpeeds(song, asked);
    return { bpm: asked, speeds: speeds.slice(), speed: speeds[0] };
  }

  // ---- tempo changes (simple-mode.md 2.3)
  // A tempo change is the speed effect on a step (Pro's B effect), written
  // on the first channel's cell of that step; it holds until the next one.
  // The song's own speed is the tempo before any change.

  // The pace (tempo.js) in force as position `position` of the order starts.
  function paceBefore(song, position) {
    var pace = core.songPace(song);
    for (var p = 0; p < position && p < song.positions.length; p++) pace = core.blockPace(song, song.positions[p], pace).end;
    return pace;
  }
  // The pace a step of a position starts with, the step's own change counting.
  // before: the position's paceBefore when the caller already has it.
  function paceAt(song, position, row, before) {
    var pace = before || paceBefore(song, position);
    var pattern = song.patterns[song.positions[position]];
    var last = Math.max(0, Math.min(row, pattern.rows - 1));
    for (var r = 0; r <= last; r++) {
      App.core.positionCells(pattern).forEach(function (list) {
        var cell = list[r];
        if (cell && cell.effects) cell.effects.forEach(function (fx) { if (fx.type === 'speed') pace = core.effectPace(song, fx); });
      });
      if (r < last) pace = core.paceNext(pace);
    }
    return pace;
  }
  // The speed (frames) the first step of a position takes, before its own change.
  function speedBefore(song, position) { return core.paceLength(paceBefore(song, position)); }
  // The speed (frames) of a step of a position, the step's own change counting.
  function speedAt(song, position, row) { return core.paceLength(paceAt(song, position, row)); }
  // The tempo, in beats a minute, at a step of a position: the tempo its
  // run of speeds plays, to the nearest beat.
  function tempoAt(song, position, row) { return Math.round(core.paceBpm(song, paceAt(song, position, row))); }

  // The tempo box is live (D0k, 15 December 2026): the place whose tempo the top bar shows, from the store's
  // state: while the song plays the place playing, so the box changes where the song changes tempo, as the
  // position does; stopped, the cursor. -> { position, row }
  function tempoPlace(state) {
    var at = state.playPosition, row = state.playRow;
    var playing = row !== null && row !== undefined && at !== null && at !== undefined && !!state.song.positions && state.song.positions[at] !== undefined;
    return playing ? { position: at, row: row } : { position: state.position, row: state.row };
  }
  function paceHere(state) { var p = tempoPlace(state); return paceAt(state.song, p.position, p.row); }
  function tempoHere(state) { var p = tempoPlace(state); return tempoAt(state.song, p.position, p.row); }
  // paceHere and tempoHere for readouts drawn on every row played: the pace
  // the place's position starts with is kept while the store's changes are
  // only play ticks (ui.playTick: the song cannot have changed), and the
  // place's own pace until the place moves. Walking the order from its top
  // on every row (paceBefore) held a slow machine's page for longer than a
  // row lasts, more the further down a long song played (NFR-011).
  // keeper.tell(changed) before the readouts, on every store change.
  function paceKeeper() {
    var kept = null;
    function pace(state) {
      var p = tempoPlace(state);
      if (!kept || kept.song !== state.song || kept.position !== p.position) kept = { song: state.song, position: p.position, before: paceBefore(state.song, p.position), row: null, pace: null };
      if (kept.row !== p.row) { kept.pace = paceAt(state.song, p.position, p.row, kept.before); kept.row = p.row; }
      return kept.pace;
    }
    return {
      tell: function (changed) { if (!(ui.playTick && ui.playTick(changed))) kept = null; },
      paceHere: pace,
      tempoHere: function (state) { return Math.round(core.paceBpm(state.song, pace(state))); }
    };
  }

  // The tempo changes of a block: [{ row, frames }], by step.
  function changesIn(song, patternIndex) {
    var pattern = song.patterns[patternIndex];
    var out = [];
    for (var row = 0; row < pattern.rows; row++) {
      var frames = null;
      App.core.positionCells(pattern).forEach(function (list) {
        var cell = list[row];
        if (cell && cell.effects) cell.effects.forEach(function (fx) { if (fx.type === 'speed') frames = fx.frames; });
      });
      if (frames !== null) out.push({ row: row, frames: frames });
    }
    return out;
  }
  // Takes any tempo change off a step (changes `song`). -> true if there was one.
  function removeTempo(song, patternIndex, row) {
    var found = false;
    App.core.positionCells(song.patterns[patternIndex]).forEach(function (list) {
      var cell = list[row];
      if (!cell || !cell.effects) return;
      var kept = cell.effects.filter(function (fx) { return fx.type !== 'speed'; });
      if (kept.length === cell.effects.length) return;
      found = true;
      if (kept.length) cell.effects = kept; else delete cell.effects;
      if (!Object.keys(cell).length) list[row] = null;
    });
    return found;
  }
  // Sets the speed from a step on (changes `song`); `bpm` (optional) makes
  // it a tempo, played at its true speeds (EDT-020), `speed` its first.
  function setTempo(song, patternIndex, row, speed, bpm) {
    removeTempo(song, patternIndex, row);
    var list = App.core.positionCells(song.patterns[patternIndex])[0];
    var cell = list[row] || {};
    var fx = { type: 'speed', frames: speed };
    if (typeof bpm === 'number') fx.bpm = bpm;
    cell.effects = (cell.effects || []).concat([fx]);
    list[row] = cell;
  }
  // Sets a tempo from a step on, at its true speeds (changes `song`).
  function setTrueTempo(song, patternIndex, row, bpm) {
    var tt = trueTempo(song, bpm);
    setTempo(song, patternIndex, row, tt.speed, tt.bpm);
  }
  // The whole song's tempo (changes `song`): -> true if anything changed.
  function setSongTempo(song, bpm) {
    var tt = trueTempo(song, bpm);
    if (song.bpm === tt.bpm && song.speed === tt.speed) return false;
    song.bpm = tt.bpm;
    song.speed = tt.speed;
    return true;
  }

  // ---- tidy timing (EDT-011)

  // The grid's spacing in steps: a beat, half a beat or a quarter, never
  // less than one step.
  function gridSteps(song, grid) {
    var beat = rowsPerBeat(song);
    var n = grid === 'half' ? beat / 2 : (grid === 'quarter' ? beat / 4 : beat);
    return Math.max(1, Math.floor(n));
  }

  // A block's notes by part: an imported song's channel parts
  // (docs/design/imported-songs.md), or the block's own parts.
  function partsIn(song, patternIndex) {
    var cp = core.channelParts;
    if (cp && cp.isCellSong(song)) return cp.notesOf(song, patternIndex);
    return song.patterns[patternIndex].parts || {};
  }
  function noteOf(song, patternIndex, pick) {
    var parts = partsIn(song, patternIndex);
    return (parts[pick.part] || [])[pick.index] || null;
  }

  // What tidying the chosen notes would do: { changes, moved } where
  // changes[i] is the note picks[i] would become ({ part, index, row,
  // length, note }) and moved counts the notes whose step changes. Fully
  // puts a note on the nearest grid line (half a gap goes later); half-way
  // goes half the distance. Nothing leaves the block.
  function tidy(song, patternIndex, picks, options) {
    var o = options || {};
    var g = gridSteps(song, o.grid);
    var rows = song.patterns[patternIndex].rows;
    var topLine = Math.floor((rows - 1) / g) * g;
    var moved = 0;
    var changes = [];
    picks.forEach(function (pick) {
      var n = noteOf(song, patternIndex, pick);
      if (!n) return;
      var line = Math.min(topLine, Math.round(n.row / g) * g);
      var row = o.amount === 'half' ? Math.round(n.row + (line - n.row) / 2) : line;
      row = Math.max(0, Math.min(rows - 1, row));
      var length = Math.max(1, Math.min(n.length, rows - row));
      if (row !== n.row) moved += 1;
      changes.push({ part: pick.part, index: pick.index, row: row, length: length, note: n.note });
    });
    return { changes: changes, moved: moved };
  }

  // ---- move up and move down (EDT-009)

  // The lowest and highest note the song can play.
  function range(song) { var r = core.noteRange(song); return { min: r.min, max: r.max }; }

  // The chosen notes moved by `by` steps (above zero is higher): a step is a
  // semitone, or the next note of the key with scale lock on; with unit
  // 'octave' it is twelve semitones. A note that would leave the range stays
  // and is counted. -> { changes, moved, outOfRange }
  function moveNotes(song, patternIndex, picks, by, unit) {
    var octaves = unit === 'octave';
    var inKey = !octaves && song.scaleLock === true ? core.scaleNotes(song.key) : null;
    var r = range(song);
    var changes = [];
    var moved = 0, out = 0;
    picks.forEach(function (pick) {
      var n = noteOf(song, patternIndex, pick);
      if (!n) return;
      var wanted = n.note;
      if (octaves) wanted += 12 * by;
      else if (!inKey) wanted += by;
      else {
        var dir = by < 0 ? -1 : 1;
        for (var left = Math.abs(by); left > 0; left--) { do { wanted += dir; } while (!inKey[mod12(wanted)]); }
      }
      var note = n.note;
      if (wanted < r.min || wanted > r.max) out += 1;
      else if (wanted !== n.note) { note = wanted; moved += 1; }
      changes.push({ part: pick.part, index: pick.index, row: n.row, length: n.length, note: note });
    });
    return { changes: changes, moved: moved, outOfRange: out };
  }

  // ---- box selection

  // The notes a box touches, in the parts that are shown. box: { row0, row1,
  // note0, note1 } in either order. -> [{ part, index }]
  function notesInBox(song, patternIndex, hidden, box) {
    var r0 = Math.min(box.row0, box.row1), r1 = Math.max(box.row0, box.row1);
    var n0 = Math.min(box.note0, box.note1), n1 = Math.max(box.note0, box.note1);
    var parts = partsIn(song, patternIndex);
    var out = [];
    (core.channelParts && core.channelParts.isCellSong(song) ? Object.keys(parts) : core.MELODIC_PARTS).forEach(function (part) {
      if (hidden && hidden[part]) return;
      (parts[part] || []).forEach(function (n, index) {
        if (n.note >= n0 && n.note <= n1 && n.row <= r1 && n.row + n.length - 1 >= r0) out.push({ part: part, index: index });
      });
    });
    return out;
  }

  // The steps a selection covers: from its first step to the end of its
  // last note, or null with nothing chosen.
  function spanOf(song, patternIndex, picks) {
    var from = null, to = null;
    picks.forEach(function (pick) {
      var n = noteOf(song, patternIndex, pick);
      if (!n) return;
      if (from === null || n.row < from) from = n.row;
      if (to === null || n.row + n.length - 1 > to) to = n.row + n.length - 1;
    });
    return from === null ? null : { fromRow: from, toRow: to };
  }

  // How many notes are chosen, and their part when they are all one.
  function describeSelection(song, patternIndex, picks) {
    var part = null, same = true;
    picks.forEach(function (pick, i) {
      if (i === 0) part = pick.part; else if (pick.part !== part) same = false;
    });
    return { count: picks.length, part: picks.length && same ? part : null };
  }

  // The notes chosen: the ones picked with the Select tool, or else the one
  // note clicked. -> [{ part, index }]
  function chosen(state) {
    if (state.selection && state.selection.length) return state.selection;
    return state.note ? [state.note] : [];
  }

  // ---- recording (BGN-010, BGN-019)

  // The Snap grid in steps, as recording lands notes on it.
  function gridSnap(state, song) { return state.snap === 'beat' ? rowsPerBeat(song) : 1; }

  // Milliseconds in a step, and in a beat.
  function stepMs(song) { return song.speed / core.rateOf(song) * 1000; }
  function beatMs(song) { return stepMs(song) * rowsPerBeat(song); }
  // One bar of clicks before recording starts.
  function countIn(song) {
    return { beats: song.timeSignature ? song.timeSignature.beats : 4, beatMs: beatMs(song) };
  }

  // The nearest note of the key to a note; the lower one on a tie.
  function nearestInKey(note, key) {
    var inKey = core.scaleNotes(key);
    for (var d = 0; d < 12; d++) {
      if (inKey[mod12(note - d)]) return note - d;
      if (inKey[mod12(note + d)]) return note + d;
    }
    return note;
  }

  // The notes a recording writes. played: [{ note, on, off }] with times in
  // steps from the start of the block (off null while still held). options:
  // { rows, snap, keep, scaleLock, key }. With tidy timing on (keep false)
  // a note starts and ends on the Snap grid and lasts at least one grid;
  // with Keep my timing it keeps the step it was played at. Nothing goes
  // past the block; a note that began after its end is dropped.
  function fromPlayed(played, options) {
    var o = options;
    var snap = Math.max(1, o.snap || 1);
    var q = o.keep ? 1 : snap;
    var out = [];
    played.forEach(function (p) {
      var row = Math.round(p.on / q) * q;
      if (row < 0) row = 0;
      if (row >= o.rows) return;
      var end = p.off === null ? o.rows : Math.min(o.rows, Math.round(p.off / q) * q);
      var length = Math.max(q, end - row);
      length = Math.min(length, o.rows - row);
      out.push({ row: row, length: length, note: o.scaleLock ? nearestInKey(p.note, o.key) : p.note });
    });
    return out;
  }

  // A part's notes after a recording: Replace drops those that start inside
  // the span the recording ran over; Add keeps them all.
  function mergeRecorded(existing, recorded, mode, span) {
    var kept = mode === 'replace'
      ? existing.filter(function (n) { return n.row < span.from || n.row > span.to; })
      : existing.slice();
    return kept.concat(recorded);
  }

  ui.writeTools = {
    tempoRange: tempoRange,
    TAP_RESET_MS: TAP_RESET_MS,
    TAPS_NEEDED: TAPS_NEEDED,
    tapsAfter: tapsAfter,
    tapTempo: tapTempo,
    nearestTempo: nearestTempo,
    trueTempo: trueTempo,
    paceBefore: paceBefore,
    paceAt: paceAt,
    tempoPlace: tempoPlace,
    paceHere: paceHere,
    tempoHere: tempoHere,
    paceKeeper: paceKeeper,
    setTrueTempo: setTrueTempo,
    setSongTempo: setSongTempo,
    speedBefore: speedBefore,
    speedAt: speedAt,
    tempoAt: tempoAt,
    changesIn: changesIn,
    removeTempo: removeTempo,
    setTempo: setTempo,
    gridSteps: gridSteps,
    tidy: tidy,
    range: range,
    moveNotes: moveNotes,
    notesInBox: notesInBox,
    spanOf: spanOf,
    describeSelection: describeSelection,
    chosen: chosen,
    gridSnap: gridSnap,
    stepMs: stepMs,
    beatMs: beatMs,
    countIn: countIn,
    fromPlayed: fromPlayed,
    mergeRecorded: mergeRecorded
  };
})();
