// SPDX-License-Identifier: GPL-3.0-or-later
// Range fitting and the tuning optimiser (OPT-001;
// docs/08-sound-optimisation.md, "Import optimisation").
//
// The chip makes a tone of clock / (16 x period) Hz from a whole-number
// period, so every note is a little out of tune, more so the higher it is.
// Below a period of 16 the steps between periods are wider than a third of
// a semitone [C: periods 16 and 15 are 1200 x log2(16/15) = 112 cents
// apart], so notes there are poorly tuned; 4095 is the largest period the
// chip holds (12 bits).
//
// Range fitting: each part (a part of a song of parts, or a chip channel of
// a song of cells) may be moved by whole octaves. A part every note of which
// has a period from 16 to 4095 stays where it is written. Otherwise the
// smallest move that brings every note into that range is taken; where no
// move does, the move with the fewest notes outside, then the smallest. The
// sum of the notes' errors in cents decides between moves equal so far.
// (Taken alone, that sum falls with every octave down, as a longer period
// rounds more finely, so it would always move a part to the bottom of the
// chip; it is kept as the deciding measure, not the first.) A move never
// takes a note past the notes the song can hold.
//
// The tuning optimiser: for the song's chip clock, the app's tuning (equal
// temperament from A4 = 440 Hz) and that tuning detuned by -50 to +50 cents
// in 5-cent steps are weighed; the one with the lowest RMS error over the
// song's notes is kept, a tie going to the smaller detune. The error of a
// note is how far the period's tone is from the note's own frequency at
// that detune. The detune is kept in the song as tuning
// { kind: 'machine', detune }, so the sequencer and the planner play it.
//
// The notes counted are the written ones, each time the order plays its
// block: the Tune, the Chords and the Bass of a song of parts, and every
// note of a channel of cells. The Drums have no notes; an ornament's or a
// sound's own pitch steps are not counted.
//
// Pure: no page. Loaded on first use (the optimise group).
'use strict';
(function () {
  var App = window.App = window.App || {};
  var core = App.core;
  var optimise = App.optimise = App.optimise || {};

  // A period below this is poorly tuned (see above).
  var LOW_PERIOD = 16;
  var HIGH_PERIOD = core.MAX_TONE_PERIOD;
  // The detunes weighed, in cents [P: docs/08-sound-optimisation.md].
  var DETUNE_MOST = 50;
  var DETUNE_STEP = 5;
  // The most octaves a part is moved: the song's notes span 99 (21 to 119),
  // so 8 octaves either way covers every move that keeps a note in the song
  // [C: 99 / 12 = 8.25].
  var SHIFT_MOST = 8;
  var MELODIC = ['tune', 'chords', 'bass'];
  var CHANNELS = ['a', 'b', 'c'];

  var copy = function (x) { return JSON.parse(JSON.stringify(x)); };
  var detuneOf = function (song) {
    var t = song.tuning;
    return t && t.kind !== 'table' && typeof t.detune === 'number' ? t.detune : 0;
  };
  var isTable = function (song) { return !!(song.tuning && song.tuning.kind === 'table'); };

  function channelName(song, c) {
    var S = core.songChips;
    var chips = Math.max(1, Math.round(core.positionCells(song.patterns[0]).length / S.CHANNELS));
    return chips > 1 ? 'chip' + (S.chipOf(c) + 1) + '-' + CHANNELS[S.placeOf(c)] : CHANNELS[S.placeOf(c)];
  }

  // Each part's written notes, each time the order plays its block.
  // -> [{ part, notes: [note] }]: the parts with notes, Tune, Chords and
  // Bass first, then the channels of cells.
  function notesOf(song) {
    var byPart = {};
    var order = [];
    var add = function (part, note) {
      if (!byPart[part]) { byPart[part] = []; order.push(part); }
      byPart[part].push(note);
    };
    var channels = core.positionCells(song.patterns[0]).length;
    MELODIC.forEach(function (part) {
      song.positions.forEach(function (pi) {
        var list = (song.patterns[pi].parts || {})[part] || [];
        list.forEach(function (n) { add(part, n.note); });
      });
    });
    for (var c = 0; c < channels; c++) {
      song.positions.forEach(function (pi) {
        (core.positionCells(song.patterns[pi])[c] || []).forEach(function (cell) {
          if (cell && typeof cell.note === 'number') add(channelName(song, c), cell.note);
        });
      });
    }
    return order.map(function (part) { return { part: part, notes: byPart[part] }; });
  }

  // A note's tone under a tuning: { period (as played), raw (before it is
  // held to the chip's periods; 0 past the song's note table), cents (its
  // error) }. detune: in cents, or null for the song's own tuning (its note
  // table, if it carries one).
  function tone(song, note, detune) {
    var clock = song.target.clock;
    if (detune === null && isTable(song)) {
      var t = song.tuning;
      var i = note - t.firstNote;
      var inside = i >= 0 && i < t.periods.length;
      var p = t.periods[Math.max(0, Math.min(t.periods.length - 1, i))];
      return { period: p, raw: inside ? p : 0, cents: core.tuningErrorCents(p, core.noteToFrequency(note), clock) };
    }
    var d = detune === null ? detuneOf(song) : detune;
    var f = core.noteToFrequency(note, 440 * Math.pow(2, d / 1200));
    var raw = clock / (16 * f);
    var period = core.periodForFrequency(f, clock);
    return { period: period, raw: raw, cents: core.tuningErrorCents(period, f, clock) };
  }
  var outsideOf = function (t) { return t.raw < LOW_PERIOD - 0.5 || t.raw > HIGH_PERIOD + 0.5; };

  // One part at one move: { shift, outside, cents }, or null when a note
  // would leave the notes the song can hold.
  function weigh(song, notes, shift, range) {
    var outside = 0;
    var cents = 0;
    for (var i = 0; i < notes.length; i++) {
      var n = notes[i] + 12 * shift;
      if (n < range.min || n > range.max) return null;
      var t = tone(song, n, null);
      if (outsideOf(t)) outside++;
      cents += Math.abs(t.cents);
    }
    return { shift: shift, outside: outside, cents: cents };
  }

  // Range fitting: -> [{ part, shift, notes (how many), outside, cents,
  // before: { outside, cents } }], one for each part with notes.
  function fitRange(song) {
    // A note past the song's note table is counted outside, not refused.
    var range = { min: core.NOTE_MIN, max: core.NOTE_MAX };
    return notesOf(song).map(function (p) {
      var at = weigh(song, p.notes, 0, range);
      var best = at;
      for (var k = 1; k <= SHIFT_MOST; k++) {
        [-k, k].forEach(function (s) {
          var w = weigh(song, p.notes, s, range);
          if (!w) return;
          var better = w.outside < best.outside ||
            (w.outside === best.outside && Math.abs(w.shift) === Math.abs(best.shift) && w.cents < best.cents);
          if (better) best = w;
        });
      }
      return { part: p.part, shift: best.shift, notes: p.notes.length, outside: best.outside, cents: best.cents,
        before: { outside: at.outside, cents: at.cents } };
    });
  }

  // The song with each part moved by its shift (fitRange's answer).
  function applyRange(song, fits) {
    var s = copy(song);
    var shift = {};
    fits.forEach(function (f) { if (f.shift) shift[f.part] = 12 * f.shift; });
    s.patterns.forEach(function (p) {
      MELODIC.forEach(function (part) {
        if (!shift[part] || !p.parts || !p.parts[part]) return;
        p.parts[part].forEach(function (n) { n.note += shift[part]; });
      });
      core.positionCells(p).forEach(function (ch, c) {
        var by = shift[channelName(s, c)];
        if (!by) return;
        ch.forEach(function (cell) { if (cell && typeof cell.note === 'number') cell.note += by; });
      });
    });
    return s;
  }

  function rmsAt(song, all, detune) {
    if (!all.length) return 0;
    var sum = 0;
    for (var i = 0; i < all.length; i++) {
      var e = tone(song, all[i], detune).cents;
      sum += e * e;
    }
    return Math.sqrt(sum / all.length);
  }

  // The tuning optimiser: -> { detune, rms, current: { detune (null for
  // the song's own note table), rms }, candidates: [{ detune, rms }] }.
  function fitTuning(song) {
    var all = [];
    notesOf(song).forEach(function (p) { all = all.concat(p.notes); });
    var candidates = [];
    for (var d = -DETUNE_MOST; d <= DETUNE_MOST; d += DETUNE_STEP) candidates.push({ detune: d, rms: rmsAt(song, all, d) });
    var best = null;
    candidates.forEach(function (c) {
      if (!best || c.rms < best.rms || (c.rms === best.rms && Math.abs(c.detune) < Math.abs(best.detune))) best = c;
    });
    return {
      detune: best.detune, rms: best.rms, candidates: candidates,
      current: { detune: isTable(song) ? null : detuneOf(song), rms: rmsAt(song, all, null) }
    };
  }

  // The song in the app's tuning at a detune (0: no detune written).
  function applyTuning(song, detune) {
    var s = copy(song);
    s.tuning = detune ? { kind: 'machine', detune: detune } : { kind: 'machine' };
    return s;
  }

  // Both: range first, then the tuning over the notes as moved.
  // -> { song, range, tuning, kept }. A song carrying its own note table
  // (from a PT3 file) is weighed but kept as it is (kept: true): its table
  // is the composer's, pitched as they chose, and a PT3 export of it must
  // stay exact (EXP-012).
  function run(song) {
    var range = fitRange(song);
    if (isTable(song)) return { song: song, range: range, tuning: fitTuning(song), kept: true };
    var moved = applyRange(song, range);
    var tuning = fitTuning(moved);
    return { song: applyTuning(moved, tuning.detune), range: range, tuning: tuning, kept: false };
  }

  optimise.LOW_PERIOD = LOW_PERIOD;
  optimise.notesOf = notesOf;
  // A note's tone in the song's own tuning: { period, raw, cents }.
  optimise.toneOf = function (song, note) { return tone(song, note, null); };
  optimise.fitRange = fitRange;
  optimise.applyRange = applyRange;
  optimise.fitTuning = fitTuning;
  optimise.applyTuning = applyTuning;
  optimise.optimise = run;
})();
