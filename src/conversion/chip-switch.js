// SPDX-License-Identifier: GPL-3.0-or-later
// The AY and YM chip switch, with its optional retune (CNV-001,
// docs/06-conversions.md). Pure: a song in, a new song and a report out;
// the song given is not changed.
//
//   App.conversion.switchChip(song, { chipType, clock, retune })
//     chipType  a live chip's id (AY or YM, core/chips.js) for every chip, or
//               a list with one per chip;
//               absent keeps the song's
//     clock     the chip clock in Hz, a whole number; absent keeps the song's
//     retune    true (the default): when the clock changes, every period the
//               song holds is moved by the new clock over the old, so each
//               note keeps its pitch. false: the periods are kept as they
//               are, and so sound higher or lower by the clocks' ratio.
//   -> { song, report: { changed, approximated, dropped } }
//     changed       { what: 'clock', from, to }; { what: 'pitch', cents }
//                   (no retune: how far the kept periods move, + is higher);
//                   { what: 'retuned', kind, count } for each kind of period
//                   moved: tuning, envelope, noise, slide, sample, sound;
//                   { what: 'chip', from, to }
//     approximated  { what: 'held', where, from, to } for a value pushed past
//                   the end of its range and held there; { what: 'tuning',
//                   largestCents, averageCents }, what rounding the song's own
//                   note table to whole periods leaves; { what: 'slide',
//                   where, from, to, cents } for a tone's slide or glide
//                   whose speed moves by more than 1 cent a frame, at the
//                   note it slides ("slide speed changed slightly")
//     dropped       always empty: nothing is taken out
//
// Notes in the machine's own tuning (song.tuning.kind 'machine') take their
// periods from the clock as they play, so they follow it either way; the
// periods moved are the ones the song holds itself:
//   - its own note table (tuning.kind 'table', an imported PT3's);
//   - a cell's buzz period and hiss pitch, and the steps of its slides,
//     glides and buzz slides;
//   - an instrument's pitch, hiss and buzz offsets, frame by frame;
//   - the moves a Simple part's note or sound carries (vibrato depths and
//     curve steps, in periods);
//   - the parts' chosen sounds: their hiss pitch and the buzz's detunes and
//     drift (a sound's frequencies in Hz and its cents need nothing).
// Every song of the project is moved: they share the machine.
// A frequency is the clock over a multiple of the period, so the period that
// keeps it is the period times the new clock over the old. Rounded to a whole
// period it is within half a period of exact [C]. An offset that was not
// nothing is never rounded to nothing: a step of 1 stays 1. Hiss pitch 0 and
// buzz period 0 (which the chip plays as 1) are kept as 0.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var C = App.conversion = App.conversion || {};

  var isInt = App.core.small.isInt;
  var copy = function (v) { return JSON.parse(JSON.stringify(v)); };
  var tenth = function (v) { return Math.round(v * 10) / 10; };

  // The ranges each kind of value may take (src/core/song.js).
  var TONE = [1, 4095];
  var ENVELOPE = [1, 65535];
  var NOISE = [1, 31];
  var OFFSET = [-16, 15];
  var PITCH = [-32768, 32767];
  var DETUNE = [-255, 255];
  var DEPTH = [0, 255];
  var LANE_NOISE = [-16, 15];
  var LANE_BUZZ = [-128, 127];
  // A slide's speed moved by more than this is listed [A: set by ruling,
  // 29 November 2026; a cent a frame is a semitone in two seconds at 50
  // frames a second, C: 100 / 1 / 50 = 2].
  var SLIDE_CENTS = 1;
  var STEPS = { slide: [-32768, 32767], portamento: [-32768, 32768], envelopeSlide: [-32768, 32767] };

  function chipList(song, chipType) {
    var chips = song.target.chips;
    var list = Array.isArray(chipType) ? chipType.slice() : [];
    if (!Array.isArray(chipType)) for (var c = 0; c < chips; c++) list.push(chipType);
    if (list.length !== chips || !list.every(function (x) { return App.core.chips.playable(x); })) {
      throw new RangeError('chipType must be AY or YM, one for all chips or one for each of ' + chips);
    }
    return list;
  }

  function switchChip(song, options) {
    var o = options || {};
    if (o.clock !== undefined && !isInt(o.clock, 1, 100000000)) throw new RangeError('clock must be a whole number of Hz');
    if (o.retune !== undefined && typeof o.retune !== 'boolean') throw new RangeError('retune must be true or false');
    var out = copy(song);
    var report = { changed: [], approximated: [], dropped: [] };
    var fromClock = song.target.clock;
    var toClock = o.clock === undefined ? fromClock : o.clock;

    if (toClock !== fromClock) {
      out.target.clock = toClock;
      report.changed.push({ what: 'clock', from: fromClock, to: toClock });
      if (o.retune === false) report.changed.push({ what: 'pitch', cents: tenth(1200 * Math.log(toClock / fromClock) / Math.LN2) });
      else retune(out, toClock / fromClock, report, App.core.songPeriodLookup(song));
    }

    if (o.chipType !== undefined) {
      var to = chipList(song, o.chipType);
      var from = song.target.chipType.slice();
      if (to.join() !== from.join()) {
        out.target.chipType = to;
        report.changed.push({ what: 'chip', from: from, to: to });
      }
    }
    // The song's stored sounds written at its clock (FMT-032).
    if (toClock !== fromClock) App.core.soundForm.songAtClock(out);
    return { song: out, report: report };
  }

  // A slide's speed in cents a frame: its step added to the period of the
  // note it slides, once every `delay` frames.
  function centsAFrame(period, step, delay) {
    return Math.abs(1200 * Math.log(Math.max(1, period + step) / period) / Math.LN2) / delay;
  }

  // The note a channel holds at a row: the note in that cell or the last one
  // above it, in its block or in the blocks played before it; null if none.
  function noteAt(patterns, positions, pi, ci, ri) {
    var up = function (rows, from) {
      for (var r = from; r >= 0; r--) if (rows[r] && typeof rows[r].note === 'number') return rows[r].note;
      return null;
    };
    var own = up(App.core.songChips.cellsOfChannel(patterns[pi], ci), ri);
    if (own !== null) return own;
    var at = (positions || []).indexOf(pi);
    for (var p = at - 1; p >= 0; p--) {
      var rows = patterns[positions[p]] ? App.core.songChips.cellsOfChannel(patterns[positions[p]], ci) : undefined;
      var n = rows ? up(rows, rows.length - 1) : null;
      if (n !== null) return n;
    }
    return null;
  }

  function retune(song, k, report, periodWas) {
    var counts = {};
    var count = function (kind) { counts[kind] = (counts[kind] || 0) + 1; };
    var held = function (where, from, to) { report.approximated.push({ what: 'held', where: where, from: from, to: to }); };
    // A period: moved, rounded, held within its range; 0 is kept as 0.
    var absolute = function (p, range, where, kind) {
      if (p === 0) return 0;
      var q = Math.round(p * k);
      var r = Math.max(range[0], Math.min(range[1], q));
      if (r !== q) held(where, p, r);
      if (r !== p) count(kind);
      return r;
    };
    // An amount added to a period: moved and rounded, never to nothing.
    var relative = function (d, range, where, kind) {
      if (d === 0) return 0;
      var q = Math.round(d * k);
      if (q === 0) q = d > 0 ? 1 : -1;
      var r = Math.max(range[0], Math.min(range[1], q));
      if (r !== q) held(where, d, r);
      if (r !== d) count(kind);
      return r;
    };

    // The song's own note table.
    if (song.tuning && song.tuning.kind === 'table' && Array.isArray(song.tuning.periods)) {
      var largest = 0;
      var sum = 0;
      var n = 0;
      song.tuning.periods = song.tuning.periods.map(function (p, i) {
        var r = absolute(p, TONE, 'tuning.periods[' + i + ']', 'tuning');
        var exact = p * k;
        if (exact >= TONE[0] && exact <= TONE[1]) {
          var c = Math.abs(1200 * Math.log(r / exact) / Math.LN2);
          if (c > largest) largest = c;
          sum += c;
          n++;
        }
        return r;
      });
      report.approximated.push({ what: 'tuning', largestCents: tenth(largest), averageCents: tenth(n ? sum / n : 0) });
    }

    // A move kept on a part's note or sound ({ note, buzz }): a vibrato's
    // depth or a curve's steps, in periods, moved as the slides' steps are.
    var ownMove = function (mv, w, kind) {
      if (!mv || typeof mv !== 'object') return;
      ['note', 'buzz'].forEach(function (t) {
        var m = mv[t];
        if (!m || typeof m !== 'object') return;
        if (m.depth !== undefined) m.depth = relative(m.depth, [1, 255], w + '.' + t + '.depth', kind);
        else if (Array.isArray(m.steps)) m.steps = m.steps.map(function (d, i) { return relative(d, PITCH, w + '.' + t + '.steps[' + i + ']', kind); });
      });
    };
    var partNotes = function (patterns, at) {
      (patterns || []).forEach(function (pat, pi) {
        var parts = pat && pat.parts;
        if (!parts) return;
        Object.keys(parts).forEach(function (name) {
          if (!Array.isArray(parts[name])) return;
          parts[name].forEach(function (n, ni) {
            if (n && n.move) ownMove(n.move, at + 'patterns[' + pi + '].parts.' + name + '[' + ni + '].move', 'slide');
          });
        });
      });
    };

    // Every song's cells.
    var cells = function (patterns, at, positions) {
      (patterns || []).forEach(function (pat, pi) {
        App.core.songChips.forEachCells(pat, function (rows, a, ci) {
          rows.forEach(function (cell, ri) {
            if (!cell) return;
            var w = at + 'patterns[' + pi + '].channels[' + ci + '][' + ri + ']';
            if (cell.envelope && typeof cell.envelope === 'object') cell.envelope.period = absolute(cell.envelope.period, ENVELOPE, w + '.envelope.period', 'envelope');
            if (cell.noise !== undefined) cell.noise = absolute(cell.noise, NOISE, w + '.noise', 'noise');
            (cell.effects || []).forEach(function (fx, fi) {
              // A vibrato's depth is a size in periods, moved as a slide's step is; 0 stops it.
              if (fx.type === 'vibrato' || fx.type === 'buzzVibrato') { fx.depth = relative(fx.depth, DEPTH, w + '.effects[' + fi + '].depth', 'slide'); return; }
              if (!STEPS[fx.type]) return;
              var where = w + '.effects[' + fi + '].step';
              var was = fx.step;
              fx.step = relative(fx.step, STEPS[fx.type], where, 'slide');
              // A tone's slide or glide whose speed moves by more than
              // SLIDE_CENTS a frame: listed. A slide with no note under it
              // is not heard.
              if (fx.type === 'envelopeSlide' || !fx.delay || !was) return;
              var note = noteAt(patterns, positions, pi, ci, ri);
              if (note === null) return;
              var p = periodWas(note);
              var moved = Math.abs(centsAFrame(p * k, fx.step, fx.delay) - centsAFrame(p * k, was * k, fx.delay));
              if (moved > SLIDE_CENTS) report.approximated.push({ what: 'slide', where: where, from: was, to: fx.step, cents: tenth(moved) });
            });
          });
        });
      });
    };
    cells(song.patterns, '', song.positions);
    (song.subsongs || []).forEach(function (sub, si) { cells(sub.patterns, 'subsongs[' + si + '].', sub.positions); });
    partNotes(song.patterns, '');
    (song.subsongs || []).forEach(function (sub, si) { partNotes(sub.patterns, 'subsongs[' + si + '].'); });

    // The instruments, frame by frame.
    // An instrument held as stored (core.instrumentForm) is read as the
    // editors hold it and written back in its own shape.
    var IF = App.core.instrumentForm;
    (song.samples || []).forEach(function (smp, si) {
      var lines = IF.tableLines(smp);
      if (!lines) return;
      (lines.frames || []).forEach(function (f, fi) {
        var w = 'samples[' + si + '].frames[' + fi + ']';
        f.pitch = relative(f.pitch, PITCH, w + '.pitch', 'sample');
        f.noiseOffset = relative(f.noiseOffset, OFFSET, w + '.noiseOffset', 'sample');
        if (f.envOffset !== undefined) f.envOffset = relative(f.envOffset, OFFSET, w + '.envOffset', 'sample');
      });
      if (IF.isStored(smp)) song.samples[si] = IF.withLines(smp, lines.frames, lines.loop);
    });

    // Lane sounds: the pitch, hiss and buzz lanes' offsets, step by step (sound-lanes.md 3).
    (song.samples || []).forEach(function (smp, si) {
      var lanes = IF.soundLanes(smp);
      if (!lanes) return;
      [['pitch', PITCH], ['noise', LANE_NOISE], ['buzz', LANE_BUZZ]].forEach(function (l) {
        var lane = lanes[l[0]];
        if (lane) lane.steps = lane.steps.map(function (d, i) { return relative(d, l[1], 'samples[' + si + '].lanes.' + l[0] + '.steps[' + i + ']', 'sample'); });
      });
      if (IF.isStored(smp)) song.samples[si] = IF.withSoundLanes(smp, lanes);
    });

    // The Moves list, step by step, as the slides' steps are (pro-grid.md 6).
    (song.moves || []).forEach(function (m, mi) {
      m.steps = m.steps.map(function (d, i) { return relative(d, PITCH, 'moves[' + mi + '].steps[' + i + ']', 'slide'); });
    });

    // The parts' chosen sounds, and their Lite versions.
    var sound = function (s, w) {
      if (!s || typeof s !== 'object') return;
      if (s.noise && typeof s.noise === 'object') s.noise.period = absolute(s.noise.period, NOISE, w + '.noise.period', 'sound');
      var b = s.buzz;
      if (b && typeof b === 'object') {
        ['detune', 'toneDetune'].forEach(function (key) { if (b[key] !== undefined) b[key] = relative(b[key], DETUNE, w + '.buzz.' + key, 'sound'); });
        if (b.drift && typeof b.drift === 'object') b.drift.by = relative(b.drift.by, DETUNE, w + '.buzz.drift.by', 'sound');
      }
      ownMove(s.move, w + '.move', 'sound');
      sound(s.lite, w + '.lite');
      if (Array.isArray(s.ranges)) s.ranges.forEach(function (r, ri) { if (r) sound(r.sound, w + '.ranges[' + ri + '].sound'); });
    };
    // A sound the song stores as its written lane form (FMT-032): its
    // settings retuned, then written again at the new clock.
    // A part's sound is held in the sounds list (FMT-033), or by a song
    // built by hand in song.partSounds.
    var partHeld = App.core.partSoundsOf(song);
    if (Object.keys(partHeld).length) {
      Object.keys(partHeld).forEach(function (part) {
        var v = part === 'drums' ? null : App.core.partSoundEntry(song, part) || partHeld[part];
        if (!v || typeof v !== 'object' || v.sound === undefined) return;
        var own = JSON.parse(JSON.stringify(App.core.soundForm.settingsOf(v.sound)));
        sound(own, 'partSounds.' + part + '.sound');
        v.sound = App.core.soundForm.store(own, song.target.clock);
      });
    }

    // The project's sound effects, frame by frame (SND-006).
    (song.effects || []).forEach(function (e, ei) {
      (e.frames || []).forEach(function (f, fi) {
        var w = 'effects[' + ei + '].frames[' + fi + ']';
        if (f.tone !== undefined) f.tone = absolute(f.tone, TONE, w + '.tone', 'effect');
        if (f.noise !== undefined) f.noise = absolute(f.noise, NOISE, w + '.noise', 'effect');
      });
    });

    ['tuning', 'envelope', 'noise', 'slide', 'sample', 'sound', 'effect'].forEach(function (kind) {
      if (counts[kind]) report.changed.push({ what: 'retuned', kind: kind, count: counts[kind] });
    });
  }

  C.switchChip = switchChip;
  C.CHIP_SWITCH = Object.freeze({ TONE: TONE, ENVELOPE: ENVELOPE, NOISE: NOISE });
})();
