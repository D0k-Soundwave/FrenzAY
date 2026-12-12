// SPDX-License-Identifier: GPL-3.0-or-later
// The notes and hits in a recording (SND-021, Pick a note): where each
// starts and ends and its pitch where it has one, as the marks of the strip,
// with the recording's outline to draw. Our own code; pure.
//
// How: a start is a sudden rise in the spectrum (the summed rise of every
// bin's compressed level from one frame to the next), picked where it stands
// above its surroundings; it is then placed on the sample where the sound
// itself rises. An end is where the sound has fallen below what the chip
// could still play beside its loudest frame, or the next start. The pitch
// is the YIN method's, at a few points in the mark; a mark with no clear
// period is a hit.
//
// Figures ([P] published, [C] computed, [A] chosen; [M] where measured, on
// the test recordings of tests/helpers/recordings.js, 29 November 2026):
//   FRAME_S 0.023 [A]: the length of an analysis frame, 1,024 samples at
//     44,100 Hz; a quarter of it, 5.8 ms, is the step [C: 1024 / 4 / 44100].
//   GAP_S 0.05 [C]: two starts are at least this far apart: a 32nd note at
//     150 beats a minute [60 / 150 / 8 = 0.05 s].
//   RISE 0.1 [A]: a start must stand at least this share of the recording's
//     largest rise above the middle value of the half second around it.
//   RANGE_DB 42 [C]: the chip's quietest level is 14 steps of 3 dB under
//     its loudest (src/core/volume.js); a sound further down than that
//     beside its own peak has ended.
//   PITCHED 0.5 [A]: a mark whose clearest frames are less periodic than
//     this is a hit. [M]: plucked and chip notes read 0.93 or more, noise
//     hits 0.35 or less.
//   STRIP_S 0.005 [A]: one column of the outline, 200 a second, finer than
//     the strip is drawn at any width.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var A = App.analysis = App.analysis || {};

  var FRAME_S = 0.023;
  var GAP_S = 0.05;
  var RISE = 0.1;
  var RANGE_DB = 42;
  var PITCHED = 0.5;
  var STRIP_S = 0.005;
  var ENDING = 0.5;         // [C] half the level, 6 dB down
  var PITCH_S = 0.046;      // the stretch one pitch reading looks at [A]: two periods of the lowest note
  var SILENT = 1e-4;        // a recording quieter than this at its peak is silence [C: -80 dB of full scale]

  function peakOf(x, from, to) {
    var p = 0;
    for (var i = Math.max(0, from); i < Math.min(x.length, to); i++) { var a = x[i] < 0 ? -x[i] : x[i]; if (a > p) p = a; }
    return p;
  }
  function rmsOf(x, from, to) {
    var s = 0;
    var a = Math.max(0, from);
    var b = Math.min(x.length, to);
    for (var i = a; i < b; i++) s += x[i] * x[i];
    return b > a ? Math.sqrt(s / (b - a)) : 0;
  }

  // The pitch of a stretch of the recording, read at up to five points:
  // { hz, clear }, hz null where it has no clear period.
  function pitchOf(x, rate, from, to) {
    var size = Math.min(A.sizeFor(rate, PITCH_S), to - from);
    if (size < rate / A.HIGHEST_HZ * 8) return { hz: null, clear: 0 };
    var room = to - from - size;
    var points = Math.max(1, Math.min(5, Math.floor(room / (size / 2)) + 1));
    var got = [];
    for (var p = 0; p < points; p++) {
      var at = from + (points === 1 ? 0 : Math.floor(room * p / (points - 1)));
      var r = A.pitchAt(x, rate, at, size);
      if (r.hz !== null) got.push(r);
    }
    if (!got.length) return { hz: null, clear: 0 };
    got.sort(function (a, b) { return b.clear - a.clear; });
    var clear = got[Math.min(got.length - 1, got.length >> 1)].clear;
    var best = got.filter(function (g) { return g.clear >= PITCHED; });
    if (clear < PITCHED || !best.length) return { hz: null, clear: clear };
    return { hz: A.median(best.map(function (g) { return g.hz; })), clear: clear };
  }

  function findNotes(rec, options) {
    A.checkedRecording(rec);
    return A.run(findNotesSteps(rec, options));
  }
  function* findNotesSteps(rec, options) {
    A.checkedRecording(rec);
    var o = options || {};
    var x = rec.samples;
    var rate = rec.rate;
    var cols = Math.max(1, Math.ceil(rec.seconds / STRIP_S));
    var peaks = new Float32Array(cols);
    var top = peakOf(x, 0, x.length);
    for (var c = 0; c < cols; c++) peaks[c] = top > 0 ? peakOf(x, Math.floor(c * STRIP_S * rate), Math.floor((c + 1) * STRIP_S * rate)) / top : 0;
    var out = { marks: [], seconds: rec.seconds, strip: { peaks: peaks, seconds: STRIP_S } };
    var size = A.sizeFor(rate, FRAME_S);
    if (x.length < size * 2 || top < SILENT) return out;

    var hop = size / 4;
    var st = yield* A.stftSteps(x, size, hop);
    var t;
    var k;
    // The spectrum in bands a third of an octave wide (three bins at
    // least), so hiss, whose single bins jump about, is steady while it
    // lasts. Each band's level is compressed, so a quiet note beside a
    // loud one still shows. The rise is the mean of the four bands that
    // rise most over two steps: a note, which rises in a few bands, counts
    // as much as a hit, which rises in all of them.
    var edges = [1];
    var binHz = rate / size;
    while (edges[edges.length - 1] < st.bins - 1) {
      var last = edges[edges.length - 1];
      edges.push(Math.min(st.bins - 1, Math.max(last + 3, Math.round(last * Math.pow(2, 1 / 3)), Math.round(60 / binHz))));
    }
    var nb = edges.length - 1;
    var bands = [];
    var biggest = 0;
    for (t = 0; t < st.count; t++) {
      var row = new Float32Array(nb);
      for (var b = 0; b < nb; b++) {
        var e2 = 0;
        for (k = edges[b]; k < edges[b + 1]; k++) e2 += st.mag[t][k] * st.mag[t][k];
        row[b] = Math.sqrt(e2);
        if (row[b] > biggest) biggest = row[b];
      }
      bands.push(row);
      if (t % 64 === 63) yield;
    }
    var flux = new Float32Array(st.count);
    var rises = new Float32Array(nb);
    for (t = 2; t < st.count; t++) {
      for (b = 0; b < nb; b++) rises[b] = Math.max(0, Math.log(1 + 100 * bands[t][b] / biggest) - Math.log(1 + 100 * bands[t - 2][b] / biggest));
      var sorted = Array.prototype.slice.call(rises).sort(function (p, q) { return q - p; });
      flux[t] = (sorted[0] + sorted[1] + sorted[2] + sorted[3]) / 4;
      if (t % 64 === 63) yield;
    }
    var most = 0;
    for (t = 0; t < st.count; t++) if (flux[t] > most) most = flux[t];
    var around = Math.round(0.25 * rate / hop);
    var gap = Math.max(1, Math.round(GAP_S * rate / hop));
    var picks = [];
    for (t = 1; t < st.count - 1; t++) {
      if (t % 64 === 0) yield;
      var isPeak = true;
      for (var d = -3; d <= 3 && isPeak; d++) if (d !== 0 && t + d >= 0 && t + d < st.count && flux[t + d] > flux[t]) isPeak = false;
      if (!isPeak) continue;
      var local = A.median(flux.subarray(Math.max(0, t - around), Math.min(st.count, t + around)));
      if (flux[t] < local + (o.rise || RISE) * most) continue;
      if (picks.length && t - picks[picks.length - 1] < gap) {
        if (flux[t] > flux[picks[picks.length - 1]]) picks[picks.length - 1] = t;
        continue;
      }
      picks.push(t);
    }

    // Each start placed on the sample where the sound rises: within the
    // frame around the pick, the first millisecond louder than a quarter of
    // the way from the level before to the level after. A start with no
    // rise in level (one note straight into the next) stays at the pick.
    var ms = Math.max(1, Math.round(rate / 1000));
    var starts = [];
    var rose = [];
    picks.forEach(function (p) { var s0 = startOf(p); if (s0 !== null) { starts.push(s0.at); rose.push(s0.rose); } });
    function startOf(p) {
      var centre = p * hop;
      var before = rmsOf(x, centre - size, centre - size / 2);
      var after = rmsOf(x, centre, centre + size / 2);
      // A sound stopping also spreads across the spectrum for a moment: a
      // pick with less than half the level after it than before it is an
      // end, not a start.
      if (after < before * ENDING) return null;
      if (after < before * 1.5) return { at: Math.max(0, centre - size / 4), rose: false };
      var level = before + (after - before) * 0.25;
      for (var s = centre - size; s < centre + size / 2; s += ms) if (rmsOf(x, s, s + ms) > level) return { at: Math.max(0, s), rose: true };
      return { at: centre, rose: true };
    }

    var floor = Math.pow(10, -RANGE_DB / 20);
    for (var i = 0; i < starts.length; i++) {
      yield;
      var from = starts[i];
      var limit = i + 1 < starts.length ? starts[i + 1] : x.length;
      if (limit - from < ms * 5) continue;
      // The end: the first 10 ms, after the loudest, that stay under the floor.
      var block = ms * 5;
      var loud = 0;
      var loudAt = from;
      var s;
      for (s = from; s < limit; s += block) { var e = rmsOf(x, s, s + block); if (e > loud) { loud = e; loudAt = s; } }
      if (loud < SILENT / 10) continue;
      var end = limit;
      for (s = loudAt; s + 2 * block <= limit; s += block) {
        if (rmsOf(x, s, s + block) < loud * floor && rmsOf(x, s + block, s + 2 * block) < loud * floor) { end = s; break; }
      }
      // The pitch, read where the mark is loud: from its start until it has
      // fallen to a quarter of its loudest (12 dB), 0.3 s at most, and
      // never less than one reading's length.
      var until = Math.min(end, from + Math.round(0.3 * rate));
      for (s = loudAt; s < until; s += block) if (rmsOf(x, s, s + block) < loud * 0.25) { until = s; break; }
      until = Math.min(end, Math.max(until, from + ms * 3 + A.sizeFor(rate, PITCH_S)));
      var pitch = pitchOf(x, rate, from + ms * 3, until);
      var note = pitch.hz === null ? null : Math.round(A.midiOf(pitch.hz));
      // A new mark needs a rise in level, a change of pitch or a change of
      // kind: without any, it is the mark before going on.
      var before = out.marks[out.marks.length - 1];
      if (before && !rose[i] && Math.abs(before.end - from / rate) < 0.001 && before.note === note) {
        before.end = end / rate;
        continue;
      }
      out.marks.push({
        start: from / rate, end: end / rate,
        kind: pitch.hz === null ? 'hit' : 'note',
        hz: pitch.hz, note: note,
        cents: pitch.hz === null ? null : Math.round((A.midiOf(pitch.hz) - note) * 100),
        clear: pitch.clear,
        peak: peakOf(x, from, end) / top
      });
    }
    return out;
  }

  A.NOTES = Object.freeze({ FRAME_S: FRAME_S, GAP_S: GAP_S, RISE: RISE, RANGE_DB: RANGE_DB, PITCHED: PITCHED, STRIP_S: STRIP_S });
  A.pitchOf = pitchOf;
  A.findNotes = findNotes;
  A.findNotesSteps = findNotesSteps;
  A.rmsOf = rmsOf;
  A.peakOf = peakOf;
})();
