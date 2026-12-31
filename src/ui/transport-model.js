// SPDX-License-Identifier: GPL-3.0-or-later
// What to hand the player for each way of playing (EDT-008): the whole
// song from a place, one pattern or a block of rows round and round, one
// row, or one note just typed. The sequencer plays the song once into
// register frames; these pick the frames to play and say where each one
// came from, so the playhead can be shown.
//
// The frames are always the sequencer's own, so what is heard while editing
// is what an export holds.
//
// Pure: no page, no sound.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  // The first frame of a row of a position, or -1 if the song never
  // reaches it. sequence: what sequenceSong returns.
  function frameOf(sequence, position, row) {
    var rows = sequence.rows;
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].position === position && rows[i].row === row) return rows[i].frame;
    }
    return -1;
  }

  // The frame after the last frame of a row.
  function endOfRow(sequence, position, row) {
    var rows = sequence.rows;
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].position === position && rows[i].row === row) {
        return i + 1 < rows.length ? rows[i + 1].frame : sequence.frames.length;
      }
    }
    return -1;
  }

  // The row sounding at a frame of the sequence: { position, row }.
  function rowAt(sequence, frame) {
    var rows = sequence.rows;
    var lo = 0, hi = rows.length - 1;
    while (lo < hi) {
      var mid = (lo + hi + 1) >> 1;
      if (rows[mid].frame <= frame) lo = mid; else hi = mid - 1;
    }
    return rows.length ? { position: rows[lo].position, row: rows[lo].row } : null;
  }

  function slice(sequence, from, to) {
    return sequence.chips.map(function (frames) { return frames.slice(from, to); });
  }

  // What to play.
  //   request: { what: 'song', position, row }
  //              the song from that row, on through the song and round its loop
  //            { what: 'pattern', position, row, lastRow }
  //              that position's pattern from that row to its last, then
  //              round the whole pattern
  //            { what: 'block', position, fromRow, toRow, loop }
  //              those rows of that position, once or round and round
  //              (a whole pattern is rows 0 to its last)
  //            { what: 'span', fromPosition, fromRow, toPosition, toRow, loop }
  //              from a row of one position to a row of a later one (Play
  //              this, Play the choice: interaction.md 1.6)
  // Returns { chips, loopFrom, source } or null if the song never reaches
  // that place.
  //   chips     one list of frames per chip, to give the player
  //   loopFrom  the frame of that list to go back to after the last, or null
  //   source(i) which frame of the sequence the i-th played frame is
  function plan(sequence, request) {
    var total = sequence.frames.length;
    var start, end;
    if (request.what === 'block' || request.what === 'span') {
      var span = request.what === 'span';
      start = frameOf(sequence, span ? request.fromPosition : request.position, request.fromRow);
      end = endOfRow(sequence, span ? request.toPosition : request.position, request.toRow);
      if (start < 0 || end <= start) return null;
      return {
        chips: slice(sequence, start, end),
        loopFrom: request.loop ? 0 : null,
        source: function (i) { return start + i; }
      };
    }
    if (request.what === 'pattern') {
      // From a row to the end of its pattern, then round the whole pattern.
      var top = frameOf(sequence, request.position, 0);
      start = frameOf(sequence, request.position, request.row);
      end = endOfRow(sequence, request.position, request.lastRow);
      if (top < 0 || start < 0 || end < 0) return null;
      var first = end - start;
      return {
        chips: sequence.chips.map(function (frames) { return frames.slice(start, end).concat(frames.slice(top, start)); }),
        loopFrom: 0,
        source: function (i) { return i < first ? start + i : top + (i - first); }
      };
    }
    start = frameOf(sequence, request.position, request.row);
    if (start < 0) return null;
    // A song set to play once plays to its last frame and stops (EXP-014);
    // so, until the rest is made, does a song made only so far ahead
    // (core.sequenceSong's ahead: partial).
    if (sequence.playsOnce || sequence.partial) {
      return { chips: slice(sequence, start, total), loopFrom: null, source: function (i) { return start + i; } };
    }
    var loop = sequence.loopFrame;
    if (loop >= start) {
      return {
        chips: slice(sequence, start, total),
        loopFrom: loop - start,
        source: function (i) { return start + i; }
      };
    }
    // Starting after the loop point: play to the end, then the stretch from
    // the loop point up to where play began, and go round from the top. That
    // is the same order of frames the song itself goes round in.
    var tail = total - start;
    return {
      chips: sequence.chips.map(function (frames) { return frames.slice(start, total).concat(frames.slice(loop, start)); }),
      loopFrom: 0,
      source: function (i) { return i < tail ? start + i : loop + (i - tail); }
    };
  }

  // ---- the same place in a changed song (UIX-024)

  // For each position of the old song's order, the position of the new
  // order holding the same block, or -1 where it is gone: the longest run
  // of patterns the two orders share, in order. A block copied, added or
  // taken out elsewhere leaves the others where they belong.
  function samePositions(before, after) {
    var n = before.length, m = after.length, i, j;
    var out = new Int32Array(n).fill(-1);
    var same = n === m;
    for (i = 0; same && i < n; i++) if (before[i] !== after[i]) same = false;
    if (same) { for (i = 0; i < n; i++) out[i] = i; return out; }
    var w = m + 1;
    var longest = new Int32Array((n + 1) * w);
    for (i = n - 1; i >= 0; i--) {
      for (j = m - 1; j >= 0; j--) {
        longest[i * w + j] = before[i] === after[j] ? longest[(i + 1) * w + j + 1] + 1
          : Math.max(longest[(i + 1) * w + j], longest[i * w + j + 1]);
      }
    }
    i = 0; j = 0;
    while (i < n && j < m) {
      if (before[i] === after[j]) { out[i] = j; i += 1; j += 1; } else if (longest[(i + 1) * w + j] >= longest[i * w + j + 1]) i += 1; else j += 1;
    }
    return out;
  }

  // The index of the row a frame of the sequence belongs to.
  function rowIndexAt(sequence, frame) {
    var rows = sequence.rows;
    var lo = 0, hi = rows.length - 1;
    while (lo < hi) {
      var mid = (lo + hi + 1) >> 1;
      if (rows[mid].frame <= frame) lo = mid; else hi = mid - 1;
    }
    return lo;
  }

  // Where each frame of what is playing goes when the song changes.
  //   from, to: { sequence, plan, positions } before and after the change
  //   (positions: the song's order, the pattern of each position).
  // Returns a list with, for each frame i of from.plan's frames and one
  // more for its end, the frame of to.plan's frames that sounds in its
  // place: the same block, the same row, the same frame of the row. A frame
  // past the row's new end (a faster tempo) goes on to the next row; a row
  // that is gone goes on to the next place still there; the end is the end.
  function follow(from, to) {
    var oldLength = App.core.songChips.frameCount(from.plan);
    var newLength = App.core.songChips.frameCount(to.plan);
    var seq = to.sequence;
    var total = seq.frames.length;
    var inPlan = new Int32Array(total).fill(-1);
    for (var i = 0; i < newLength; i++) {
      var s = to.plan.source(i);
      if (inPlan[s] < 0) inPlan[s] = i;
    }
    // A row can be played more than once in a sequence (a song that only
    // settles into its loop the second time round): each visit of a row is
    // matched with the same visit in the changed song, else with the first
    // one in what is played.
    var visitsOf = function (rows) {
      var by = new Map();
      var nth = new Int32Array(rows.length);
      rows.forEach(function (r, k) {
        var key = r.position * 65536 + r.row;
        var list = by.get(key);
        if (!list) { list = []; by.set(key, list); }
        nth[k] = list.length;
        list.push(k);
      });
      return { by: by, nth: nth };
    };
    var visits = visitsOf(seq.rows);
    var oldVisits = visitsOf(from.sequence.rows);
    var positions = samePositions(from.positions, to.positions);
    var oldRows = from.sequence.rows;
    var out = new Int32Array(oldLength + 1).fill(-1);
    for (var j = 0; j < oldLength; j++) {
      var at = from.plan.source(j);
      var oldIndex = rowIndexAt(from.sequence, at);
      var old = oldRows[oldIndex];
      var p = positions[old.position];
      var list = p < 0 ? undefined : visits.by.get(p * 65536 + old.row);
      if (!list) continue;
      var k = list[oldVisits.nth[oldIndex]];
      if (k === undefined || inPlan[seq.rows[k].frame] < 0) {
        k = list.filter(function (x) { return inPlan[seq.rows[x].frame] >= 0; })[0];
        if (k === undefined) k = list[0];
      }
      var end = k + 1 < seq.rows.length ? seq.rows[k + 1].frame : total;
      var ns = Math.min(seq.rows[k].frame + (at - old.frame), end);
      if (ns < total && inPlan[ns] >= 0) out[j] = inPlan[ns];
      else if (ns > 0 && inPlan[ns - 1] >= 0) out[j] = inPlan[ns - 1] + 1;
    }
    out[oldLength] = newLength;
    var next = newLength;
    for (var b = oldLength - 1; b >= 0; b--) { if (out[b] < 0) out[b] = next; else next = out[b]; }
    return out;
  }

  // How long a typed note sounds: half a second at about 50 frames a second, long
  // enough to hear an instrument's start and the pitch settle.
  var NOTE_FRAMES = 25;

  // The frames for one note on its own, played through the song's own
  // instruments, tuning and volume rule, as the sequencer would play it.
  //   cell: { note, sample, ... } as it stands in the pattern.
  //   place: { position, row } where the note is typed, or none. Given one
  //   the note sounds with the state in force there, as the song has it and
  //   as Play from here starts (EDT-025): its sound, ornament, volume, buzz,
  //   noise and speed as the earlier rows left them. The other channels are
  //   silent. Without a place, or where the song never reaches it, the cell
  //   sounds alone with the starting state, as before.
  // Returns one list of frames per chip.
  function noteFrames(song, cell, channel, sequenceSong, place) {
    var one = {};
    Object.keys(song).forEach(function (key) { one[key] = song[key]; });
    var channels = App.core.songChips.channelCount(song);
    var lists = [];
    var carried = place && App.core.noteStart ? App.core.noteStart(song, place.position, place.row, channel, cell, NOTE_FRAMES) : null;
    var played = carried ? carried.cell : cell;
    for (var c = 0; c < channels; c++) lists.push([c === channel ? played : null]);
    one.patterns = [{ rows: 1, channels: App.core.songChips.cellsFrom(lists) }];
    one.positions = [0];
    if (!App.core.playsOnce(one)) one.loopPosition = 0;   // a copy of a song with no loop point keeps none
    delete one.loopRow;
    delete one.loopEnd;
    one.speed = NOTE_FRAMES;
    delete one.sections;
    delete one.chordTrack;
    return sequenceSong(one, carried ? { start: carried.start } : undefined).chips.map(function (frames) { return frames.slice(0, NOTE_FRAMES); });
  }

  // The frames for one note of a part on its own (Simple view's roll), as
  // the planner and the sequencer would play it in a block, with the part's
  // sound: the whole note and the start of its fade, at least NOTE_FRAMES
  // and at most PART_NOTE_FRAMES.
  //   n: { note, length, loudness, moves } as the block keeps it.
  var PART_NOTE_FRAMES = 100;   // [A: two seconds is enough to hear a long note's shape]
  //   place: { position } of the block the note is in, or none: the block
  //   plays at the speed in force where it starts (EDT-025), as in the song.
  function partNoteFrames(song, part, n, sequenceSong, place) {
    var one = {};
    var pace = place && App.core.paceAt ? App.core.paceAt(song, place.position) : null;
    var carry = pace ? { start: { pace: pace, chips: [] } } : undefined;
    var perRow = pace ? Math.round(App.core.paceFrames(pace)) : song.speed;
    Object.keys(song).forEach(function (key) { one[key] = song[key]; });
    var rows = n.length + 2;
    var channels = App.core.songChips.channelCount(song);
    var lists = [];
    for (var c = 0; c < channels; c++) { var list = []; for (var r = 0; r < rows; r++) list.push(null); lists.push(list); }
    var cp = App.core.channelParts;
    if (cp && cp.isChannelPart(part)) {
      // An imported song's note: its own cell on its own channel, with the
      // sound it plays (imported-songs.md 4.3); a drum hit at its pitch.
      var cell = { note: typeof n.pitch === 'number' ? n.pitch : n.note };
      ['sample', 'ornament', 'volume', 'envelope'].forEach(function (k) { if (n[k] !== undefined) cell[k] = JSON.parse(JSON.stringify(n[k])); });
      var ch = cp.channelOf(part);
      if (ch < channels) {
        lists[ch][0] = cell;
        if (n.length < rows) lists[ch][n.length] = { note: 'off' };
      }
      one.patterns = [{ rows: rows, channels: App.core.songChips.cellsFrom(lists) }];
      one.positions = [0];
      if (!App.core.playsOnce(one)) one.loopPosition = 0;   // a copy of a song with no loop point keeps none
      delete one.loopRow; delete one.loopEnd; delete one.sections; delete one.chordTrack;
      var wantCell = Math.min(PART_NOTE_FRAMES, Math.max(NOTE_FRAMES, (n.length + 1) * perRow));
      return sequenceSong(one, carry).chips.map(function (frames) { return frames.slice(0, wantCell); });
    }
    var note = { row: 0, length: n.length, note: n.note };
    if (n.loudness !== undefined) note.loudness = n.loudness;
    if (n.moves) note.moves = n.moves;
    // A note with a sound of its own is heard in it (EDT-027).
    if (n.sound !== undefined) note.sound = n.sound;
    var parts = {};
    parts[part] = [note];
    one.patterns = [{ rows: rows, channels: App.core.songChips.cellsFrom(lists), parts: parts }];
    one.positions = [0];
    if (!App.core.playsOnce(one)) one.loopPosition = 0;   // a copy of a song with no loop point keeps none
    delete one.loopRow;
    delete one.loopEnd;
    delete one.sections;
    delete one.chordTrack;
    var want = Math.min(PART_NOTE_FRAMES, Math.max(NOTE_FRAMES, (n.length + 1) * perRow));
    return sequenceSong(one, carry).chips.map(function (frames) { return frames.slice(0, want); });
  }

  // The frames of some drum hits on their own (the drum grid, Simple slice
  // 4): one hit clicked, or a beat heard from the Beats menu. A block of
  // `rows` steps holding only those hits, played through the planner as
  // the song plays them, with the song's kit; the last drum's whole sound
  // is kept.
  //   hits: [{ row, drum, level }] as the block keeps them.
  function drumFrames(song, hits, rows, sequenceSong) {
    var one = {};
    Object.keys(song).forEach(function (key) { one[key] = song[key]; });
    var kit = App.core.kitOf(song);
    var longest = 0;
    kit.drums.forEach(function (d) { longest = Math.max(longest, d.frames.length); });
    var last = 0;
    hits.forEach(function (h) { last = Math.max(last, h.row); });
    var steps = Math.max(rows, last + 1 + Math.ceil(longest / song.speed));
    var channels = App.core.songChips.channelCount(song);
    var lists = [];
    for (var c = 0; c < channels; c++) { var list = []; for (var r = 0; r < steps; r++) list.push(null); lists.push(list); }
    one.patterns = [{ rows: steps, channels: App.core.songChips.cellsFrom(lists), parts: { drums: hits.map(function (h) { var x = { row: h.row, drum: h.drum }; if (h.level !== undefined) x.level = h.level; if (h.roll !== undefined) x.roll = h.roll; if (h.sound !== undefined) x.sound = h.sound; return x; }) } }];
    one.positions = [0];
    if (!App.core.playsOnce(one)) one.loopPosition = 0;   // a copy of a song with no loop point keeps none
    delete one.loopRow;
    delete one.loopEnd;
    delete one.sections;
    delete one.chordTrack;
    return sequenceSong(one).chips.map(function (frames) { return frames.slice(0, steps * song.speed); });
  }

  // The frames of some parts' notes on their own (the chord pads and the
  // chord sets, Simple slice 4b): a block of `rows` steps holding only
  // those notes, played through the planner as the song plays them, with
  // the start of the last note's fade.
  //   parts: { tune, chords, bass: [{ row, length, note }] } as a block keeps them.
  // Stop does something: music plays, or the cursor is not at the start of
  // the song (a second press goes back there), or rows are chosen.
  function stopUseful(state) {
    return !!state.playing || state.position !== 0 || state.row !== 0 || !!state.anchor;
  }

  function partsFrames(song, parts, rows, sequenceSong) {
    var one = {};
    Object.keys(song).forEach(function (key) { one[key] = song[key]; });
    var steps = rows + 2;
    var channels = App.core.songChips.channelCount(song);
    var lists = [];
    for (var c = 0; c < channels; c++) { var list = []; for (var r = 0; r < steps; r++) list.push(null); lists.push(list); }
    var mine = {};
    Object.keys(parts).forEach(function (name) {
      // Drum hits keep their drum, level and roll; notes their length and note.
      mine[name] = parts[name].map(function (n) {
        return name === 'drums' ? { row: n.row, drum: n.drum, level: n.level, roll: n.roll, sound: n.sound } : { row: n.row, length: Math.min(n.length, steps - n.row), note: n.note, sound: n.sound };
      });
      mine[name].forEach(function (n) { if (n.level === undefined) delete n.level; if (name === 'drums' && n.roll === undefined) delete n.roll; if (n.sound === undefined) delete n.sound; });
    });
    one.patterns = [{ rows: steps, channels: App.core.songChips.cellsFrom(lists), parts: mine }];
    one.positions = [0];
    if (!App.core.playsOnce(one)) one.loopPosition = 0;   // a copy of a song with no loop point keeps none
    delete one.loopRow;
    delete one.loopEnd;
    delete one.sections;
    delete one.chordTrack;
    return sequenceSong(one).chips.map(function (frames) { return frames.slice(0, (rows + 1) * song.speed); });
  }

  ui.transportModel = {
    drumFrames: drumFrames,
    partsFrames: partsFrames,
    stopUseful: stopUseful,
    NOTE_FRAMES: NOTE_FRAMES,
    PART_NOTE_FRAMES: PART_NOTE_FRAMES,
    partNoteFrames: partNoteFrames,
    frameOf: frameOf,
    endOfRow: endOfRow,
    rowAt: rowAt,
    plan: plan,
    follow: follow,
    samePositions: samePositions,
    noteFrames: noteFrames
  };
})();
