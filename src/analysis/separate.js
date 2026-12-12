// SPDX-License-Identifier: GPL-3.0-or-later
// A part taken out of a mix (SND-022, Pull it out of a mix): "the drums",
// "the tune", and "follow this note". Our own code; pure; no trained model.
//
// How: the recording's frames are split into what holds steady through time
// (notes: lines along the spectrogram) and what is spread across pitch at
// one moment (hits: lines up it), by taking each bin's middle value over
// time and over pitch and sharing the bin between the two in proportion
// [P: FitzGerald, "Harmonic/percussive separation using median filtering",
// DAFx 2010]. "The drums" is the second. "The tune" is the first, with only
// the harmonics of its loudest note kept in each frame. "Follow this note"
// keeps the harmonics of one pitch through the whole recording.
//
// Figures ([P] published, [C] computed, [A] chosen):
//   FRAME_S 0.046 [A]: 2,048 samples at 44,100 Hz, bins 21.5 Hz apart
//     [C: 44100 / 2048]; the step is a quarter of it.
//   MIDDLE_OF 17 [P]: frames and bins the middle value is taken over
//     (FitzGerald 2010): 0.2 s of time [C: 17 x 512 / 44100] and 366 Hz
//     of pitch [C: 17 x 21.5].
//   TUNE_LOW 60, TUNE_HIGH 96 [A]: the tune is looked for from C4 to C7,
//     where melodies sit; a lower line is taken with "follow this note".
//   TUNE_QUIET 0.2 [A]: a frame whose loudest note is under this share of
//     the recording's loudest is not the tune.
//   NEAR 2^(1/24) [C]: a harmonic keeps a quarter tone either side of it,
//     so the next semitone's harmonics fall outside; never less than a bin
//     and a half, with one bin more to fall away over.
//   FOLLOW_S 0.093 [A]: "follow this note" uses frames twice as long, bins
//     10.8 Hz apart, to hold bass notes apart from their neighbours.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var A = App.analysis = App.analysis || {};

  var FRAME_S = 0.046;
  var FOLLOW_S = 0.093;
  var MIDDLE_OF = 17;
  var TUNE_LOW = 60;
  var TUNE_HIGH = 96;
  var TUNE_QUIET = 0.2;
  var NEAR = Math.pow(2, 1 / 24);
  // Harmonics kept [C]: past the 17th the quarter-tone bands of neighbouring
  // harmonics touch and nothing is left out: 1 / (2 x (2^(1/24) - 1)) = 17.1.
  var KEPT = 16;
  var HARMONICS = 8;        // harmonics added up to find the tune's note [A]
  var EACH = 0.8;           // each harmonic counts this much less than the one below [A]

  var hzOf = function (midi) { return 440 * Math.pow(2, (midi - 69) / 12); };

  // Each bin's steady share (0 to 1) of every frame; the rest is the hits'.
  // The middle values are kept in a sorted window moved along one value at
  // a time (one out, one in), which gives the values sorting each window
  // gives, in a fraction of the time.
  function steadyShare(st) { return A.run(steadyShareSteps(st)); }
  function* steadyShareSteps(st) {
    var half = MIDDLE_OF >> 1;
    var win = new Float32Array(MIDDLE_OF);
    var len = 0;
    var put = function (v) {
      var i = len++;
      while (i > 0 && win[i - 1] > v) { win[i] = win[i - 1]; i--; }
      win[i] = v;
    };
    var take = function (v) {
      var i = 0;
      while (i < len - 1 && win[i] !== v) i++;
      for (; i < len - 1; i++) win[i] = win[i + 1];
      len--;
    };
    var share = [];
    var t;
    var k;
    var i;
    var overTime = [];
    for (t = 0; t < st.count; t++) {
      overTime.push(new Float32Array(st.bins));
      if (t % 64 === 63) yield;
    }
    for (k = 0; k < st.bins; k++) {
      len = 0;
      for (i = 0; i <= half && i < st.count; i++) put(st.mag[i][k]);
      for (t = 0; t < st.count; t++) {
        overTime[t][k] = win[len >> 1];
        if (t - half >= 0) take(st.mag[t - half][k]);
        if (t + half + 1 < st.count) put(st.mag[t + half + 1][k]);
      }
      yield;
    }
    for (t = 0; t < st.count; t++) {
      var row = new Float32Array(st.bins);
      var m = st.mag[t];
      len = 0;
      for (i = 0; i <= half && i < st.bins; i++) put(m[i]);
      for (k = 0; k < st.bins; k++) {
        var p = win[len >> 1];
        var h = overTime[t][k];
        row[k] = h * h / (h * h + p * p + 1e-20);
        if (k - half >= 0) take(m[k - half]);
        if (k + half + 1 < st.bins) put(m[k + half + 1]);
      }
      share.push(row);
      yield;
    }
    return share;
  }

  // How much of each bin a note at `hz` keeps: 1 on its harmonics and a
  // quarter tone either side, falling to 0 over as much again.
  function harmonicsOf(hz, bins, binHz, into) {
    var row = into || new Float32Array(bins);
    for (var h = 1; h <= KEPT && h * hz < (bins - 1) * binHz; h++) {
      var centre = h * hz / binHz;
      var width = Math.max(1.5, centre * (NEAR - 1));
      for (var k = Math.max(0, Math.floor(centre - width - 1)); k <= Math.min(bins - 1, Math.ceil(centre + width + 1)); k++) {
        var far = Math.abs(k - centre);
        var g = far <= width ? 1 : Math.max(0, 1 - (far - width));
        if (g > row[k]) row[k] = g;
      }
    }
    return row;
  }

  function takeFromMix(rec, what) {
    A.checkedRecording(rec);
    if (what !== 'drums' && what !== 'tune') throw new RangeError('what to take must be drums or tune');
    return A.run(takeFromMixSteps(rec, what));
  }
  function* takeFromMixSteps(rec, what) {
    A.checkedRecording(rec);
    if (what !== 'drums' && what !== 'tune') throw new RangeError('what to take must be drums or tune');
    var size = A.sizeFor(rec.rate, FRAME_S);
    var st = yield* A.stftSteps(rec.samples, size, size / 4);
    var share = yield* steadyShareSteps(st);
    var t;
    var k;
    if (what === 'drums') {
      for (t = 0; t < st.count; t++) for (k = 0; k < st.bins; k++) share[t][k] = 1 - share[t][k];
      return A.recording([yield* A.istftSteps(st, rec.samples.length, share)], rec.rate);
    }
    // The tune: in each frame the note whose harmonics add up loudest in
    // the steady part, a quarter tone at a time; a single frame out of line
    // with its neighbours is put back in line.
    var binHz = rec.rate / size;
    var steps = (TUNE_HIGH - TUNE_LOW) * 2 + 1;
    var best = new Float32Array(st.count);
    var loud = new Float32Array(st.count);
    for (t = 0; t < st.count; t++) {
      var top = 0;
      var topAt = -1;
      for (var s = 0; s < steps; s++) {
        var hz = hzOf(TUNE_LOW + s / 2);
        var sum = 0;
        var weight = 1;
        for (var h = 1; h <= HARMONICS; h++) {
          var c = Math.round(h * hz / binHz);
          if (c >= st.bins - 1) break;
          var m = Math.max(st.mag[t][c - 1] * share[t][c - 1], st.mag[t][c] * share[t][c], st.mag[t][c + 1] * share[t][c + 1]);
          sum += weight * m;
          weight *= EACH;
        }
        if (sum > top) { top = sum; topAt = s; }
      }
      best[t] = topAt;
      loud[t] = top;
      yield;
    }
    var loudest = 0;
    for (t = 0; t < st.count; t++) if (loud[t] > loudest) loudest = loud[t];
    var gains = [];
    for (t = 0; t < st.count; t++) {
      var near = [];
      for (var d = -2; d <= 2; d++) if (t + d >= 0 && t + d < st.count) near.push(best[t + d]);
      var step = A.median(near);
      var row = new Float32Array(st.bins);
      if (loud[t] >= TUNE_QUIET * loudest && step >= 0) {
        harmonicsOf(hzOf(TUNE_LOW + step / 2), st.bins, binHz, row);
        for (k = 0; k < st.bins; k++) row[k] *= share[t][k];
      }
      gains.push(row);
    }
    return A.recording([yield* A.istftSteps(st, rec.samples.length, gains)], rec.rate);
  }

  // The note of a mark (or any { hz }) kept through the whole recording.
  function followNote(rec, mark) {
    A.checkedRecording(rec);
    if (!mark || !(mark.hz > 0)) throw new RangeError('only a note with a pitch can be followed');
    var size = A.sizeFor(rec.rate, FOLLOW_S);
    var st = A.stft(rec.samples, size, size / 4);
    var row = harmonicsOf(mark.hz, st.bins, rec.rate / size);
    var gains = [];
    for (var t = 0; t < st.count; t++) gains.push(row);
    return A.recording([A.istft(st, rec.samples.length, gains)], rec.rate);
  }

  A.SEPARATE = Object.freeze({ FRAME_S: FRAME_S, FOLLOW_S: FOLLOW_S, MIDDLE_OF: MIDDLE_OF, TUNE_LOW: TUNE_LOW, TUNE_HIGH: TUNE_HIGH, TUNE_QUIET: TUNE_QUIET });
  A.takeFromMix = takeFromMix;
  A.steadyShare = steadyShare;
  A.takeFromMixSteps = takeFromMixSteps;
  A.steadyShareSteps = steadyShareSteps;
  A.harmonicsOf = harmonicsOf;
  A.followNote = followNote;
})();
