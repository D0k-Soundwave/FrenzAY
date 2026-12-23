// SPDX-License-Identifier: GPL-3.0-or-later
// Songs with parts in the compact form (EXP-008, EXP-012; ADR-0023): the
// whole-song planner's frames written as a song of cells the compact
// player can hold, so a song written in Simple view gets the compact
// player and .xay wherever that is smaller than the stream form.
//
// The steps are the PT3 fitter's (pt3-fit.js, ADR-0016): the song's rows
// as lines, envelope starts on the line they fall on, notes where the
// sound starts or changes as a new note does, each note's frames as one
// sound and one ornament, stored once. What differs:
//   - the target is every register on every frame, as the compact form's
//     own check is (compact-player-spec.md 11, point 1): a silent
//     channel's held tone period and switches, the noise and envelope
//     periods while nothing uses them, all exactly the app's;
//   - so no note is ever ended by a note off (which clears the switches):
//     a silent line carries on the note before, as the planner holds it;
//   - the note table is the song's own (the app's tuning), so every tone
//     period is exact, never moved to another table;
//   - the limits are the compact form's: 256 sounds of up to 64 lines,
//     255 ornaments;
//   - the envelope period's movement on a frame is carried by one channel
//     whose line has no noise (the player adds every channel's offset);
//     where it moves further than those lines can carry, by the buzz
//     slide (#E5) on one-frame rows (buzzSlides below).
// The song of cells is played by our own sequencer and compared with the
// song on every register of every frame, its loop and its event markers;
// it is used only when all are the same. The compact form's own check
// then compares its player with that song, as for any song of cells.
//
// Written from docs/specs/compact-player-spec.md and from the app's own
// sequencer and planner, and from nothing else.
//
//   formats.fitCompactSong(song)           -> { ok: true, song (of cells), report }
//                                             or { ok: false, reasonId, reasonValues, reason, report }
//   formats.fitCompactFrames(frames, options) -> the same, for register frames alone
//     options { rowFrames, rowsPerPattern, loopFrame, machine, title }
//   formats.compactNeedsFit(song)          -> true for a song with notes in a block's parts, extra columns or cells naming a sound
//
// Pure: no page, no sound output. Loaded on first use, after pt3-fit.js
// and compact.js.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var formats = App.formats = App.formats || {};
  var core = App.core;

  var MOST_SOUNDS = 256;          // #80 to #9F and #E9 (15.2)
  var MOST_ORNAMENTS = core.SONG_LIMITS.ornaments;   // #A1 to #AF and #EA (15.2): every ornament a song holds (FMT-039)
  var MOST_POSITIONS = 255;
  var MOST_PATTERNS = 256;        // a position names its pattern in one byte

  var toneOf = function (r, c) { return (r[2 * c] | (r[2 * c + 1] << 8)) & 0xfff; };
  var envOf = function (r) { return (r[11] | (r[12] << 8)) & 0xffff; };
  var levelOf = function (r, c) { return r[8 + c] & 0x0f; };
  var envFlagOf = function (r, c) { return (r[8 + c] & 0x10) !== 0; };
  var audibleOf = function (r, c) { return envFlagOf(r, c) || levelOf(r, c) > 0; };
  var toneOnOf = function (r, c) { return (r[7] & (1 << c)) === 0; };
  var noiseOnOf = function (r, c) { return (r[7] & (8 << c)) === 0; };
  var signed5 = function (v) { return v >= 16 ? v - 32 : v; };
  var signed16 = function (v) { v &= 0xffff; return v >= 0x8000 ? v - 0x10000 : v; };

  function steps() {
    var s = formats.pt3FitSteps;
    if (!s) throw new Error('the PT3 fitter is not loaded');
    return s;
  }

  function compactNeedsFit(song) {
    if (!(song && song.patterns && song.positions)) return false;
    // Notes in a channel's extra columns (EDT-022) are written as the
    // frames they make, as a planned song's are.
    if (core.hasColumnNotes && core.hasColumnNotes(song)) return true;
    // So are cells naming a song sound (layout 14): the planner plays the sound.
    if (core.hasSoundCells && core.hasSoundCells(song)) return true;
    // So are notes ending with a release (FMT-036).
    if (core.hasNoteReleases && core.hasNoteReleases(song)) return true;
    return song.positions.some(function (p) { return core.hasPartNotes(song.patterns[p]); });
  }

  // Every register equal on every frame; the shape register written or
  // not, and its value where written (compact-player-spec.md 12).
  function sameFrames(a, b) {
    if (a.length !== b.length) return false;
    for (var f = 0; f < a.length; f++) for (var r = 0; r < 14; r++) if (a[f][r] !== b[f][r]) return false;
    return true;
  }
  function sameEvents(a, b) {
    if (a.length !== b.length) return false;
    for (var i = 0; i < a.length; i++) if (a[i].frame !== b[i].frame || a[i].value !== b[i].value) return false;
    return true;
  }

  // Where a note starts on each channel: the PT3 fitter's, except that a
  // silent line never ends a note. A silent line is a note where it cannot
  // carry on one (the song's first line, a pattern's first line, a line
  // where an envelope start is written on the channel); otherwise it
  // carries on the note before.
  function noteMarks(tl, env, way) {
    var S = steps();
    var marks = S.noteStarts(tl, env, way);
    for (var c = 0; c < 3; c++) {
      for (var i = 0; i < tl.rows.length; i++) {
        if (marks[c][i] !== 'rest') continue;
        var row = tl.rows[i];
        var slotStart = tl.slots[row.slot].frame === row.frame;
        var start = env.at[row.frame] && env.at[row.frame].channels.indexOf(c) !== -1;
        marks[c][i] = (i === 0 || slotStart || start) ? 'note' : null;
      }
    }
    return marks;
  }

  // The channels that carry the envelope period's movement on frame f,
  // as shares of it written into their lines (the player adds every
  // channel's offset): the first that sounds with the envelope and no
  // noise takes as much as a line holds (-16 to +15), then each other
  // channel with no noise in turn the rest, so a movement further than one
  // line can carry (the period set back while nothing uses the envelope)
  // is held where two or three channels have no noise. shares: 3 a frame.
  function envShares(r, move, shares, at) {
    var order = [];
    for (var c = 0; c < 3; c++) if (envFlagOf(r, c) && !noiseOnOf(r, c)) { order.push(c); break; }
    for (c = 0; c < 3; c++) if (!noiseOnOf(r, c) && order.indexOf(c) === -1) order.push(c);
    order.forEach(function (ch) {
      var share = Math.max(-16, Math.min(15, move));
      shares[at + ch] = share;
      move -= share;
    });
  }

  // One frame of one channel as a sound line, relative to the note-table
  // period p, holding every register exactly.
  function lineAt(store, r, c, p, f) {
    var noise = noiseOnOf(r, c);
    var line = {
      tone: toneOnOf(r, c), noise: noise, env: envFlagOf(r, c),
      volume: levelOf(r, c),
      pitch: toneOf(r, c) - p,
      noiseOffset: noise ? signed5((r[6] - store.noise.base[f]) & 0x1f) : 0,
      envOffset: 0
    };
    if (!noise && store.envShare[3 * f + c]) line.envOffset = store.envShare[3 * f + c];
    return line;
  }

  // The note a span of frames is written as: the note-table entry most of
  // its heard tone frames are nearest (the lowest on a tie); with none, the
  // entry nearest the period the channel holds at its first frame.
  function noteAt(store, c, row, from, to) {
    var S = steps();
    var frames = store.tl.frames;
    var periods = store.periods;
    var count = {};
    for (var f = from; f < to; f++) {
      if (audibleOf(frames[f], c) && toneOnOf(frames[f], c)) {
        var k = S.nearest(periods, toneOf(frames[f], c));
        count[k] = (count[k] || 0) + 1;
      }
    }
    var base = -1;
    Object.keys(count).forEach(function (x) { x = Number(x); if (base < 0 || count[x] > count[base] || (count[x] === count[base] && x < base)) base = x; });
    if (base < 0) base = S.nearest(periods, toneOf(frames[from], c));
    var st = [];
    var step = 0;
    for (f = from; f < to; f++) {
      if (audibleOf(frames[f], c) && toneOnOf(frames[f], c)) step = Math.max(-128, Math.min(127, S.nearest(periods, toneOf(frames[f], c)) - base));
      st.push(step);
    }
    var n = { channel: c, row: row, from: from, to: to, note: base, steps: st, folded: false };
    n.ids = linesOf(store, n);
    return n;
  }

  function linesOf(store, n) {
    var S = steps();
    var frames = store.tl.frames;
    var ids = [];
    for (var i = 0; i < n.to - n.from; i++) {
      var step = n.folded ? 0 : n.steps[i];
      var index = Math.max(0, Math.min(S.NOTES - 1, n.note + step));
      ids.push(store.lines.id(lineAt(store, frames[n.from + i], n.channel, store.periods[index], n.from + i)));
    }
    return ids;
  }

  // A note from frame `from` to `to`, cut into pieces one sound and one
  // ornament hold exactly (cut on a line, the same note started again).
  function cutNote(store, c, row, from, to) {
    var S = steps();
    var tl = store.tl;
    while (from < to) {
      var n = noteAt(store, c, row, from, to);
      var reach = Math.min(S.longest(n.ids, S.LINES), S.longest(n.steps, S.STEPS));
      var end = to;
      if (reach < to - from) {
        end = from;
        for (var k = row + 1; k < tl.rows.length && tl.rows[k].frame <= from + reach && tl.rows[k].frame < to; k++) end = tl.rows[k].frame;
        if (end === from) {
          end = row + 1 < tl.rows.length ? Math.min(to, tl.rows[row + 1].frame) : to;
          store.tooLong++;
        }
        n = noteAt(store, c, row, from, end);
      }
      store.notes.push(n);
      while (row < tl.rows.length && tl.rows[row].frame < end) row++;
      from = end;
    }
  }

  // The base noise period (the #E7 setting) on each frame. The chip's
  // noise period is the base plus the last noise offset a line set; a line
  // with noise sets its offset from the base, so any period it needs is
  // held. On a frame where no channel has noise the period stays, so where
  // the song changes it there the base is written on that row, if the
  // frame is a row's first (else the check finds the difference). Each
  // pattern starts with the base back at 0, as the sequencer has it.
  //
  // The loop: the player resets nothing when it goes back to the loop
  // position (compact-player-spec.md 5, rule 5), so the noise offset it
  // takes into the loop the second time is the one the song's end left,
  // while the app plays the loop as it first played it. Where the two
  // differ and the loop has a frame without noise before its first one
  // with noise, that frame's period would differ on the way round. So the
  // row of the song's last noisy frame (or an earlier row of the same
  // pattern, its first frame noisy) is given the base that makes that
  // last offset the one in force at the loop the first time: the loop
  // then starts from the same offset both ways, as the song first played
  // it, with no byte added to the player.
  // -> { base: per frame, at: { row index: base written on that row } }
  function noiseBases(tl) {
    var frames = tl.frames;
    var noisyAt = function (f) { var r = frames[f]; return noiseOnOf(r, 0) || noiseOnOf(r, 1) || noiseOnOf(r, 2); };
    var loopFrame = tl.slots.length ? tl.slots[tl.loopSlot].frame : -1;
    // forced: { row index: base } written on that row, whatever it holds.
    function walk(forced) {
      var base = new Uint8Array(frames.length);
      var at = {};
      var b = 0, last = 0, entry = 0, lastNoisy = -1;
      tl.rows.forEach(function (row) {
        if (tl.slots[row.slot].frame === row.frame) b = 0;
        if (row.frame === loopFrame) entry = last;
        if (forced[row.index] !== undefined) { b = forced[row.index]; at[row.index] = b; }
        for (var f = row.frame; f < row.frame + row.frames; f++) {
          var r = frames[f];
          if (noisyAt(f)) { last = signed5((r[6] - b) & 0x1f); lastNoisy = f; }
          else if (f === row.frame && ((b + last) & 0x1f) !== (r[6] & 0x1f)) {
            b = (r[6] - last) & 0x1f;
            at[row.index] = b;
          }
          base[f] = b;
        }
      });
      return { base: base, at: at, entry: entry, end: last, lastNoisy: lastNoisy };
    }
    var plain = walk({});
    if (loopFrame < 0 || plain.end === plain.entry || plain.lastNoisy < loopFrame) return { base: plain.base, at: plain.at };
    // Only where the loop starts with a frame without noise.
    if (noisyAt(loopFrame)) return { base: plain.base, at: plain.at };
    var z = plain.lastNoisy;
    var zRow = tl.rows[tl.rowAt[z]];
    var want = (frames[z][6] - plain.entry) & 0x1f;
    for (var i = zRow.index; i >= 0; i--) {
      var row = tl.rows[i];
      if (row.slot !== zRow.slot || row.frame < loopFrame) break;
      if (!noisyAt(row.frame)) continue;
      var forced = {};
      forced[row.index] = want;
      var tried = walk(forced);
      if (tried.end === tried.entry) return { base: tried.base, at: tried.at };
    }
    return { base: plain.base, at: plain.at };
  }

  function soundsOf(tl, env, notes, periods, slides) {
    var S = steps();
    var envShare = new Int8Array(3 * tl.frames.length);
    for (var f = 0; f < tl.frames.length; f++) {
      var move = envOf(tl.frames[f]) - env.base[f];
      if (slides && slides.amount[f]) move = signed16(move - slides.amount[f]);
      envShares(tl.frames[f], move, envShare, 3 * f);
    }
    var noise = noiseBases(tl);
    var store = { notes: [], samples: new S.Interner(), ornaments: new S.Interner(), lines: new S.Interner(), tooLong: 0, tl: tl, env: env, periods: periods, envShare: envShare,
      noise: noise, noiseAt: noise.at };
    for (var c = 0; c < 3; c++) {
      var marks = notes[c];
      for (var i = 0; i < tl.rows.length; i++) {
        if (marks[i] !== 'note') continue;
        var j = i + 1;
        while (j < tl.rows.length && marks[j] === null) j++;
        cutNote(store, c, i, tl.rows[i].frame, j < tl.rows.length ? tl.rows[j].frame : tl.frames.length);
      }
    }
    store.notes.forEach(function (n) { S.place(store, n); });
    return store;
  }

  // Past 255 ornaments the least used are folded into their notes' sounds.
  function foldOrnaments(store) {
    var S = steps();
    var folded = 0;
    for (;;) {
      var used = S.usage(store, 'ornament');
      var live = Object.keys(used);
      if (live.length <= MOST_ORNAMENTS) return folded;
      live.sort(function (a, b) { return used[a].length - used[b].length || Number(b) - Number(a); });
      used[live[0]].forEach(function (n) { n.folded = true; n.ids = linesOf(store, n); S.place(store, n); });
      folded++;
    }
  }

  // The song of cells: the fitter's patterns, samples and ornaments, with
  // the song's own machine, tuning and event markers.
  function cellsSong(file, from, tl, events, slides) {
    var s = file.song;
    var song = core.createSong({ title: s.title, author: s.author, rows: 1, target: from.target });
    song.target = JSON.parse(JSON.stringify(from.target));
    song.tuning = JSON.parse(JSON.stringify(from.tuning || { kind: 'machine' }));
    song.speed = s.speed;
    song.samples = s.samples.length ? s.samples : song.samples;
    core.storeInstruments(song);
    song.ornaments = s.ornaments;
    // Each position its own pattern, with its rows' event markers, then
    // patterns the same stored once.
    var patterns = [];
    var keys = {};
    var positions = [];
    tl.slots.forEach(function (slot, i) {
      var p = JSON.parse(JSON.stringify(s.patterns[s.positions[i]]));
      var marks = [];
      // A marker on any frame of the row (compact-player-spec.md 14.1): the
      // frame counted from the row's first; one a row.
      slot.rows.forEach(function (row, r) {
        for (var f = 0; f < row.frames && f < 256; f++) {
          if (events[row.frame + f] === undefined) continue;
          marks.push(f ? { row: r, value: events[row.frame + f], frame: f } : { row: r, value: events[row.frame + f] });
          break;
        }
      });
      // The buzz slide, on chip 1's channel C (buzzSlides: one chip's frames).
      if (slides) {
        slot.rows.forEach(function (row, r) {
          var step = slides.at[row.frame];
          if (step === undefined) return;
          var cell = core.songChips.cellsAt(p, '1C')[r] || {};
          cell.effects = (cell.effects || []).concat([{ type: 'envelopeSlide', delay: step ? 1 : 0, step: step }]);
          core.songChips.cellsAt(p, '1C')[r] = cell;
        });
      }
      if (marks.length) p.events = marks;
      var key = JSON.stringify(p);
      if (keys[key] === undefined) { keys[key] = patterns.length; patterns.push(p); }
      positions.push(keys[key]);
    });
    song.patterns = patterns;
    song.positions = positions;
    // A song with no loop point keeps none (core.playsOnce).
    if (App.core.playsOnce(s)) delete song.loopPosition; else song.loopPosition = s.loopPosition;
    return song;
  }

  function reason(id, values, text) { return { id: id, values: values || {}, text: text }; }

  // What the song of cells would play differently, named for the ready
  // check: the first frame that differs and what of the sound it is
  // (pitch, noise, volume, buzz or the switches), with the frame rate to
  // say when. A difference in the loop or the event markers alone keeps
  // the plain reason.
  var WHAT = ['pitch', 'pitch', 'pitch', 'pitch', 'pitch', 'pitch', 'noise', 'switches', 'volume', 'volume', 'volume', 'buzz', 'buzz', 'buzz'];
  function differsAt(a, b, rate) {
    for (var f = 0; f < Math.min(a.length, b.length); f++) {
      for (var r = 0; r < 14; r++) {
        if (a[f][r] !== b[f][r]) {
          return reason('differs-at', { what: WHAT[r], frame: f, rate: rate },
            'the song of cells would not play the ' + WHAT[r] + ' at frame ' + f + ' the same');
        }
      }
    }
    return reason('differs', {}, 'the song of cells would not play every register of every frame the same');
  }

  // The buzz slide (#E5, compact-player-spec.md 5.2; the sequencer's
  // envelope slide, pt3-spec.md 7): where the envelope period moves further
  // than the lines free of hiss can carry on that frame (each -16 to +15),
  // the slide moves it instead. The amount slid so far is added to the
  // period on every frame; it goes back to 0 where an envelope is started.
  // To move it by d at frame f, a slide of step d, one frame a step, is
  // read on frame f - 1 (the amount changes after that frame is played)
  // and a slide of delay 0 is read on frame f (it stops): two one-frame
  // rows, unless a further slide is read at f, which replaces it. The new
  // amount takes the whole move, so the lines carry nothing on that frame.
  // The slide is written on channel C, read after any envelope start on
  // the same row (A, B, C in turn, a cell's envelope before its effects),
  // so a start on that row cannot clear it. Where the loop goes back to a
  // frame with the period at another value than the song's end leaves (the
  // last start's period plus the amount), a slide read on the last frame
  // moves it there, and a stop is read on the loop's first frame. The first
  // frame cannot be moved: Start leaves no slide and an amount of 0.
  // -> null where nothing needs the slide (the song of cells stays as it
  //    was), else { amount: per frame, at: { frame: step, 0 to stop } }
  function buzzSlides(target) {
    var frames = target.frames;
    var count = frames.length;
    var amount = new Int32Array(count);
    var at = {};
    var used = false;
    var base = 0, slid = 0;
    var started = function (f) { return frames[f][13] !== 0xff; };
    for (var f = 0; f < count; f++) {
      var r = frames[f];
      if (started(f)) { base = envOf(r); slid = 0; }
      var move = envOf(r) - base;
      if (slid) move = signed16(move - slid);
      var free = 0;
      for (var c = 0; c < 3; c++) if (!noiseOnOf(r, c)) free++;
      if (f > 0 && !started(f) && (move < -16 * free || move > 15 * free)) {
        var want = signed16(envOf(r) - base);
        at[f - 1] = signed16(want - slid);
        at[f] = 0;
        slid = want;
        used = true;
      }
      amount[f] = slid;
    }
    var loop = target.loopFrame;
    if (count > 1 && loop >= 0 && loop < count && !started(loop)) {
      var startBase = 0;
      for (f = 0; f <= loop; f++) if (started(f)) startBase = envOf(frames[f]);
      var step = signed16((startBase + amount[loop]) - (base + slid));
      if (step) {
        at[count - 1] = step;
        if (at[loop] === undefined) at[loop] = 0;
        used = true;
      }
    }
    return used ? { amount: amount, at: at } : null;
  }

  // The rows, with a row started on every frame that reads a buzz slide.
  function rowsAtSlides(target, slides) {
    if (!slides) return target;
    var starts = {};
    target.rowStarts.forEach(function (f) { starts[f] = true; });
    var rows = target.rowStarts.slice();
    Object.keys(slides.at).forEach(function (k) { if (!starts[k]) { starts[k] = true; rows.push(Number(k)); } });
    var out = {};
    for (var key in target) if (Object.prototype.hasOwnProperty.call(target, key)) out[key] = target[key];
    out.rowStarts = rows.sort(function (x, y) { return x - y; });
    return out;
  }

  // The song's rows, with a row started on every frame where the envelope
  // is started between two of them (its shape register written): rows are
  // the song of cells' own, so the start falls on a row's first frame and
  // is held exactly; the speed changes that cost are written as any are.
  function rowsAtEnvelopes(target) {
    var rows = target.rowStarts.length ? target.rowStarts : [0];
    var starts = {};
    rows.forEach(function (f) { starts[f] = true; });
    var added = [];
    for (var f = 0; f < target.frames.length; f++) if (target.frames[f][13] !== 0xff && !starts[f]) added.push(f);
    if (!added.length) return target;
    var out = {};
    for (var k in target) if (Object.prototype.hasOwnProperty.call(target, k)) out[k] = target[k];
    out.rowStarts = rows.concat(added).sort(function (x, y) { return x - y; });
    return out;
  }

  // One way of placing the notes: the song of cells, or the reason it
  // cannot be made or does not play the song exactly.
  // In steps: the way's lines are laid out, the page is given back, and the
  // song of cells is played for the check.
  function* attemptSteps(target, from, periods, way, want, slides) {
    var S = steps();
    var tl = S.timeline(target);
    var env = S.envelopes(tl);
    var notes = noteMarks(tl, env, way);
    var store = soundsOf(tl, env, notes, periods, slides);
    S.shareExactly(store, 'ornament', store.ornaments, function (n) { return n.steps.length; });
    var folded = foldOrnaments(store);
    S.shareExactly(store, 'sample', store.samples, function (n) { return n.to - n.from; });
    var sounds = Object.keys(S.usage(store, 'sample')).length;
    var out = { way: way.join(','), sounds: sounds, folded: folded };
    if (env.between.length) { out.reason = reason('differs', {}, 'an envelope starts between lines'); return out; }
    if (store.tooLong) { out.reason = reason('differs', {}, 'a line is longer than a sound holds'); return out; }
    if (sounds > MOST_SOUNDS) { out.reason = reason('sounds', {}, 'it needs more than 256 sounds'); return out; }
    var file = S.fileOf(tl, env, store, notes, { title: from.title, author: from.author });
    out.ornaments = file.song.ornaments.length - 1;
    if (tl.slots.length > MOST_POSITIONS) { out.reason = reason('positions', {}, 'it has more than 255 positions'); return out; }
    var song = cellsSong(file, from, tl, want.eventAt, slides);
    out.patterns = song.patterns.length;
    if (song.patterns.length > MOST_PATTERNS) { out.reason = reason('differs', {}, 'it needs more than 256 patterns'); return out; }
    // The check: the song of cells, played by our sequencer, is the song.
    yield;
    var played = core.sequenceSong(song);
    if (!sameFrames(played.frames, want.frames) || played.loopFrame !== want.loopFrame || !sameEvents(played.events, want.events)) {
      out.reason = differsAt(played.frames, want.frames, core.rateOf(from));
      // The same once through, but not on the way round the loop: what
      // the loop would play differently, counted from the song's start.
      if (out.reason.id === 'differs' && played.loopFrame >= 0 && want.loopFrame >= 0) {
        var round = differsAt(played.frames.slice(played.loopFrame), want.frames.slice(want.loopFrame), core.rateOf(from));
        if (round.id === 'differs-at') { round.values.frame += want.loopFrame; out.reason = round; }
      }
      return out;
    }
    out.song = song;
    // The song of cells as played: handed on to the build of its data.
    out.played = played;
    return out;
  }

  // Of the eight ways (each channel's notes where the sound changes, or on
  // every line), the one that takes the least memory while playing: its
  // compact data, the player made for that data and its working memory;
  // the data's size breaks a tie (EXP-008). The first reason if none plays
  // the song exactly. report.ways lists each way that does: { way, bytes,
  // memory }.
  function memoryOf(built) {
    if (!formats.buildPlayer || !formats.compactUses) return built.data.length;
    var uses = formats.compactUses(built.data, built.report.form);
    var p = formats.buildPlayer('compact', { switches: formats.compactSwitches(uses, { game: false, events: false }).concat(formats.compactItems(uses)) });
    return p.size + built.data.length + p.workSize;
  }
  function* fitTargetSteps(given, from, want) {
    var slides = buzzSlides(given);
    var target = rowsAtSlides(rowsAtEnvelopes(given), slides);
    var periods = [];
    var lookup = core.songPeriodLookup(from);
    for (var n = 0; n < steps().NOTES; n++) periods.push(lookup(steps().FIRST_NOTE + n));
    var best = null;
    var ways = [];
    var failed = null;     // the first way refused, in the order tried
    for (var mask = 0; mask < 8; mask++) {
      var way = [0, 1, 2].map(function (c) { return mask & (1 << c) ? 'lines' : 'notes'; });
      var made = yield* attemptSteps(target, from, periods, way, want, slides);
      yield;
      if (made.song) {
        // The compact form's own limits and check, on the song of cells,
        // from the frames its check has just played.
        var built = yield* formats.buildCompactSteps(made.song, { target: from.target.machine, played: { song: made.song, result: made.played } });
        yield;
        if (built.ok) { made.bytes = built.data.length; made.memory = memoryOf(built); }
        else { made.reason = reason(built.reasonId, built.reasonValues, built.reason); made.song = null; }
      }
      if (!made.song) { if (!failed) failed = made; continue; }
      ways.push({ way: made.way, bytes: made.bytes, memory: made.memory });
      if (!best || made.memory < best.memory || (made.memory === best.memory && made.bytes < best.bytes)) best = made;
    }
    if (best) {
      // The song of cells as its check played it goes with the answer, off
      // the list of its fields (the answer reads and compares as before).
      return Object.defineProperty({ ok: true, song: best.song, report: { fitted: true, way: best.way, ways: ways, sounds: best.sounds, ornaments: best.ornaments, folded: best.folded, patterns: best.patterns } }, 'played', { value: best.played, enumerable: false });
    }
    var r = failed.reason;
    return { ok: false, reasonId: r.id, reasonValues: r.values, reason: r.text, report: { fitted: false, way: failed.way, sounds: failed.sounds } };
  }

  // What the song plays: frames, loop frame, event markers by frame.
  function wantOf(played) {
    var eventAt = {};
    played.events.forEach(function (e) { eventAt[e.frame] = e.value; });
    return { frames: played.frames, loopFrame: played.loopFrame, events: played.events, eventAt: eventAt };
  }

  // A song whose loop starts with the chip holding what the song's end
  // left there (the buzz or hiss period of the last start) cannot play its
  // first pass and the loop from the same lines. Its song of cells holds
  // the loop twice, as the compact form does with a loop that does not
  // settle (compact-player-spec.md 11): the song once, then the loop again,
  // and loops to that second copy, whose lines are worked out from what the
  // end of the song leaves. Kept only where it plays exactly; else the
  // first reason stands.
  function* loopTwiceSteps(target, song, played, first) {
    var L = played.loopFrame, N = played.frames.length;
    if (!(L >= 0 && L < N)) return first;
    var shift = function (list) { return list.concat(list.filter(function (f) { return f >= L; }).map(function (f) { return f - L + N; })); };
    var frames = played.frames.concat(played.frames.slice(L));
    var t2 = { frames: frames, rowStarts: shift(target.rowStarts), slotStarts: shift(target.slotStarts.indexOf(L) === -1 ? target.slotStarts.concat([L]).sort(function (a, b) { return a - b; }) : target.slotStarts),
      loopFrame: N, lanes: target.lanes ? target.lanes.concat(target.lanes.slice(L)) : null };
    var events = played.events.concat(played.events.filter(function (e) { return e.frame >= L; }).map(function (e) { return { frame: e.frame - L + N, value: e.value }; }));
    var r = yield* fitTargetSteps(t2, song, wantOf({ frames: frames, loopFrame: N, events: events }));
    if (r.ok) r.report.loopTwice = true;
    return r.ok ? r : first;
  }

  // A loop that starts on a frame with no hiss, where every hiss of the
  // loop falls between rows (a drum's second frame): the base noise period
  // changes only on a row, so the offset the song's end leaves can be put
  // back to the loop's own only on a row whose first frame has hiss
  // (noiseBases). The song's rows with one more started on the loop's last
  // hiss frame, or null where the loop starts with hiss, has none, or that
  // frame already starts a row. Tried only where the song's own rows do not
  // play it exactly, so no song that fitted before changes.
  function rowAtLoopNoise(target) {
    var frames = target.frames;
    var L = target.loopFrame;
    var noisy = function (r) { return noiseOnOf(r, 0) || noiseOnOf(r, 1) || noiseOnOf(r, 2); };
    if (!(L >= 0 && L < frames.length) || noisy(frames[L])) return null;
    var z = -1;
    for (var f = frames.length - 1; f >= L && z < 0; f--) if (noisy(frames[f])) z = f;
    if (z < 0 || target.rowStarts.indexOf(z) !== -1) return null;
    var out = {};
    for (var k in target) if (Object.prototype.hasOwnProperty.call(target, k)) out[k] = target[k];
    out.rowStarts = target.rowStarts.concat([z]).sort(function (x, y) { return x - y; });
    return out;
  }
  function* fitWithLoopNoiseSteps(target, from, want, first) {
    var t = rowAtLoopNoise(target);
    if (!t) return first;
    var r = yield* fitTargetSteps(t, from, want);
    return r.ok ? r : first;
  }

  // A song's result is kept for the next export of the same song (the last
  // 4): the exporter builds the compact form of one song many times.
  // fitCompactSongSteps: the same work in steps (a generator, as the PT3
  // export's is): the page is given back after each play of a song and
  // each way tried; fitCompactSong runs them straight through. Nothing is
  // kept until the whole fit is made, so a run dropped part way leaves
  // nothing behind. played (optional): the song as the sequencer plays it,
  // where the caller has just played this very song object.
  var kept = [];
  function fitCompactSong(song, played) { return core.runSteps(fitCompactSongSteps(song, played)); }
  function* fitCompactSongSteps(song, given) {
    var key = JSON.stringify(song);
    for (var k = 0; k < kept.length; k++) if (kept[k].key === key) return kept[k].result;
    var result;
    if (song.target.chips !== 1) result = { ok: false, reasonId: 'chips', reasonValues: {}, reason: 'it uses more than one chip', report: { fitted: false } };
    else {
      var S = steps();
      var played = given || core.sequenceSong(song);
      yield;
      var target = S.songTarget(song, played);
      result = yield* fitTargetSteps(target, song, wantOf(played));
      if (!result.ok) result = yield* fitWithLoopNoiseSteps(target, song, wantOf(played), result);
      if (!result.ok) result = yield* loopTwiceSteps(target, song, played, result);
    }
    kept.unshift({ key: key, result: result });
    if (kept.length > 4) kept.pop();
    return result;
  }

  // Register frames alone (the listening pieces): rows of rowFrames
  // frames, rowsPerPattern rows to a pattern, looping to loopFrame, in the
  // app's own tuning on `machine`. The frames given must be what the song
  // of cells plays once through.
  function fitCompactFrames(frames, options) {
    var o = options || {};
    var step = o.rowFrames || 6;
    var per = o.rowsPerPattern || 64;
    if (!(step >= 1 && step <= 255 && step === Math.floor(step))) throw new RangeError('fitCompactFrames: rowFrames must be 1 to 255');
    if (!(per >= 1 && per <= 100 && per === Math.floor(per))) throw new RangeError('fitCompactFrames: rowsPerPattern must be 1 to 100');
    var rowStarts = [];
    var slotStarts = [];
    for (var f = 0, r = 0; f < frames.length; f += step, r++) {
      rowStarts.push(f);
      if (r % per === 0) slotStarts.push(f);
    }
    var list = frames.map(function (x) { return Uint8Array.from(x); });
    var target = { frames: list, rowStarts: rowStarts, slotStarts: slotStarts, loopFrame: o.loopFrame || 0, lanes: null };
    var from = core.createSong({ title: o.title || '', target: { machine: o.machine || core.machines.listed()[0].id } });
    var want = { frames: list, loopFrame: o.loopFrame || 0, events: [], eventAt: {} };
    var run = core.runSteps;
    var fit = run(fitTargetSteps(target, from, want));
    if (!fit.ok) fit = run(fitWithLoopNoiseSteps(target, from, want, fit));
    return fit.ok ? fit : run(loopTwiceSteps(target, from, { frames: list, loopFrame: o.loopFrame || 0, events: [] }, fit));
  }

  formats.compactNeedsFit = compactNeedsFit;
  formats.fitCompactSong = fitCompactSong;
  formats.fitCompactSongSteps = fitCompactSongSteps;
  // For measuring and tests: start again with no fit kept.
  formats.forgetCompactFits = function () { kept.length = 0; };
  formats.fitCompactFrames = fitCompactFrames;
})();
