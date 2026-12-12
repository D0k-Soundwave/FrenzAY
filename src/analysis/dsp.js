// SPDX-License-Identifier: GPL-3.0-or-later
// What the analysis of a recording stands on (SND-010, SND-021, SND-022):
// a recording as one channel of samples, the Fourier transform, a recording
// taken apart into overlapping frames and put together again, and the pitch
// of a stretch of samples. Our own code throughout; pure (no page, no sound
// output). Loaded on first use with the rest of this folder.
//
// Figures and where they come from ([P] published, [C] computed, [A] chosen):
//   LOWEST_HZ 40 [C]: just under E1, 41.2 Hz, the lowest note of the bass
//     ranges in the sound library; a lower pitch is not looked for.
//   HIGHEST_HZ 4500 [C]: just over C8, 4186 Hz, the top of the chip's notes.
//   CLEAR 0.15 [P]: the threshold of the YIN pitch method (de Cheveigne and
//     Kawahara, 2002, step 4): the first dip of the normalised difference
//     under it is taken as the period.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var A = App.analysis = App.analysis || {};

  var LOWEST_HZ = 40;
  var HIGHEST_HZ = 4500;
  var CLEAR = 0.15;

  // A recording: one channel of samples (several are averaged), its sample
  // rate and its length in seconds.
  function recording(channels, rate) {
    if (!Array.isArray(channels) || !channels.length) throw new TypeError('a recording needs at least one channel');
    if (!(rate > 0)) throw new RangeError('rate must be above zero');
    var n = channels[0].length;
    var samples = new Float32Array(n);
    for (var c = 0; c < channels.length; c++) {
      var ch = channels[c];
      for (var i = 0; i < n; i++) samples[i] += (ch[i] || 0) / channels.length;
    }
    return { samples: samples, rate: rate, seconds: n / rate };
  }
  // A recording slower than `rate` samples a second moved to `rate` by
  // straight lines between its samples (it only gains samples, so nothing
  // above its own top is made up); one at `rate` or faster is returned as
  // it is.
  function atLeastRate(rec, rate) {
    checked(rec);
    if (rec.rate >= rate) return rec;
    var x = rec.samples;
    var n = Math.floor(x.length * rate / rec.rate);
    var out = new Float32Array(n);
    for (var i = 0; i < n; i++) {
      var t = i * rec.rate / rate;
      var k = Math.floor(t);
      out[i] = k + 1 < x.length ? x[k] + (x[k + 1] - x[k]) * (t - k) : x[x.length - 1];
    }
    return { samples: out, rate: rate, seconds: n / rate };
  }
  function checked(rec) {
    if (!rec || !rec.samples || !(rec.rate > 0)) throw new TypeError('not a recording');
    return rec;
  }

  // The Fourier transform in place, radix 2 (the length must be a power of
  // two); inverse = true undoes it.
  function fft(re, im, inverse) {
    var n = re.length;
    if (n < 2 || (n & (n - 1))) throw new RangeError('the length must be a power of two');
    var i;
    var j = 0;
    for (i = 0; i < n - 1; i++) {
      if (i < j) { var tr = re[i]; re[i] = re[j]; re[j] = tr; var ti = im[i]; im[i] = im[j]; im[j] = ti; }
      var m = n >> 1;
      while (m >= 1 && j >= m) { j -= m; m >>= 1; }
      j += m;
    }
    for (var size = 2; size <= n; size <<= 1) {
      var half = size >> 1;
      var step = (inverse ? 2 : -2) * Math.PI / size;
      var wr = Math.cos(step);
      var wi = Math.sin(step);
      for (var start = 0; start < n; start += size) {
        var cr = 1;
        var ci = 0;
        for (var k = 0; k < half; k++) {
          var a = start + k;
          var b = a + half;
          var xr = re[b] * cr - im[b] * ci;
          var xi = re[b] * ci + im[b] * cr;
          re[b] = re[a] - xr; im[b] = im[a] - xi;
          re[a] += xr; im[a] += xi;
          var nr = cr * wr - ci * wi;
          ci = cr * wi + ci * wr;
          cr = nr;
        }
      }
    }
    if (inverse) for (i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
  }

  var windows = {};
  function hann(size) {
    if (!windows[size]) {
      var w = new Float64Array(size);
      for (var i = 0; i < size; i++) w[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / size);
      windows[size] = w;
    }
    return windows[size];
  }
  // The power of two nearest to `seconds` of samples at `rate`.
  function sizeFor(rate, seconds) {
    return Math.pow(2, Math.max(6, Math.round(Math.log(rate * seconds) / Math.LN2)));
  }

  // A recording taken apart: frames of `size` samples every `hop`, each
  // under a Hann window, as the real and imaginary parts and the magnitude
  // of bins 0 to size / 2. Frame t is centred on sample t x hop.
  function stft(samples, size, hop) { return run(stftSteps(samples, size, hop)); }
  function* stftSteps(samples, size, hop) {
    var w = hann(size);
    var bins = size / 2 + 1;
    var count = Math.max(1, Math.ceil(samples.length / hop) + 1);
    var re = [];
    var im = [];
    var mag = [];
    var r = new Float64Array(size);
    var q = new Float64Array(size);
    for (var t = 0; t < count; t++) {
      var from = t * hop - size / 2;
      for (var i = 0; i < size; i++) {
        var at = from + i;
        r[i] = at >= 0 && at < samples.length ? samples[at] * w[i] : 0;
        q[i] = 0;
      }
      fft(r, q);
      var fr = new Float32Array(bins);
      var fi = new Float32Array(bins);
      var fm = new Float32Array(bins);
      for (var k = 0; k < bins; k++) { fr[k] = r[k]; fi[k] = q[k]; fm[k] = Math.sqrt(r[k] * r[k] + q[k] * q[k]); }
      re.push(fr); im.push(fi); mag.push(fm);
      yield;
    }
    return { size: size, hop: hop, bins: bins, count: count, re: re, im: im, mag: mag };
  }
  // Put together again: each frame transformed back, windowed and added,
  // divided by the windows' own sum. gains, if given, is a list of
  // per-frame lists by which each bin is multiplied first (a mask).
  function istft(st, length, gains) { return run(istftSteps(st, length, gains)); }
  function* istftSteps(st, length, gains) {
    var size = st.size;
    var w = hann(size);
    var out = new Float64Array(length);
    var sum = new Float64Array(length);
    var r = new Float64Array(size);
    var q = new Float64Array(size);
    for (var t = 0; t < st.count; t++) {
      var g = gains ? gains[t] : null;
      for (var k = 0; k < st.bins; k++) {
        var x = g ? g[k] : 1;
        r[k] = st.re[t][k] * x;
        q[k] = st.im[t][k] * x;
        if (k > 0 && k < size / 2) { r[size - k] = r[k]; q[size - k] = -q[k]; }
      }
      fft(r, q, true);
      var from = t * st.hop - size / 2;
      for (var i = 0; i < size; i++) {
        var at = from + i;
        if (at >= 0 && at < length) { out[at] += r[i] * w[i]; sum[at] += w[i] * w[i]; }
      }
      yield;
    }
    var res = new Float32Array(length);
    for (var n = 0; n < length; n++) res[n] = sum[n] > 1e-9 ? out[n] / sum[n] : 0;
    return res;
  }

  // The pitch of `size` samples from `from` (the YIN method: the lag at
  // which the stretch is most like itself moved along): { hz, clear }, hz
  // null where no period is found; clear runs from 0 (noise) to 1 (a
  // perfectly repeating wave). Looked for between `low` and `high` Hz.
  function pitchAt(samples, rate, from, size, low, high) {
    var maxLag = Math.min(Math.floor(rate / (low || LOWEST_HZ)), Math.floor(size / 2));
    var minLag = Math.max(2, Math.floor(rate / (high || HIGHEST_HZ)));
    var w = size - maxLag;
    if (from < 0 || from + size > samples.length || w < 8 || maxLag <= minLag) return { hz: null, clear: 0 };
    var d = new Float64Array(maxLag + 1);
    var energy = 0;
    for (var j = 0; j < w; j++) energy += samples[from + j] * samples[from + j];
    if (energy / w < 1e-10) return { hz: null, clear: 0 };
    var running = 0;
    var best = -1;
    var bestValue = Infinity;
    var found = -1;
    for (var lag = 1; lag <= maxLag; lag++) {
      var s = 0;
      for (var i = 0; i < w; i++) { var diff = samples[from + i] - samples[from + i + lag]; s += diff * diff; }
      running += s;
      d[lag] = running > 0 ? s * lag / running : 1;
      if (lag < minLag) continue;
      if (d[lag] < bestValue) { bestValue = d[lag]; best = lag; }
      // The first dip under the threshold, followed down to its lowest.
      if (found === -1 && d[lag] < CLEAR) found = lag;
      else if (found !== -1 && d[lag] < d[found] && lag === found + 1) found = lag;
      else if (found !== -1 && lag > found + 1) break;
    }
    var at = found !== -1 ? found : best;
    if (at < 1) return { hz: null, clear: 0 };
    var value = d[at];
    // The dip's true lowest point lies between samples: a parabola through
    // its three nearest values.
    var shift = 0;
    if (at > 1 && at < maxLag) {
      var a = d[at - 1];
      var b = d[at];
      var c = d[at + 1];
      var den = a - 2 * b + c;
      if (den > 0) shift = 0.5 * (a - c) / den;
    }
    return { hz: rate / (at + shift), clear: Math.max(0, Math.min(1, 1 - value)) };
  }

  // ---- work in steps ----------------------------------------------------
  // A long piece of work is written as a generator that yields between its
  // steps (a frame, a bin, a note), and may yield a word naming the stage it
  // has reached. run() goes straight through; runPaced() works for about
  // CHUNK_MS, then hands control back to the page (a message to itself,
  // which a browser does not hold back as it does a timer), so the page
  // repaints and hears a press, and asks stop() whether to go on.
  // A step may yield { threads: { work, jobs } }: renders to be done side by
  // side in render threads (src/engine/threads.js). runPaced has them done
  // there and sends the results back into the steps; where no thread will
  // start, or the threads are not loaded, and always in run(), it sends
  // nothing back and the steps do the work themselves, as before.
  //   CHUNK_MS 50 [A]: a twentieth of a second of work between repaints.
  var CHUNK_MS = 50;
  var run = App.core.runSteps;
  // options: { progress(word), stop() -> true to stop, chunkMs, window
  //   (where render threads start; for tests) }
  // -> a Promise of the work's result, or of STOPPED where stop() said so.
  var STOPPED = Object.freeze({ stopped: true });
  function runPaced(steps, options) {
    var o = options || {};
    var chunk = o.chunkMs > 0 ? o.chunkMs : CHUNK_MS;
    var clock = window.performance;
    var now = clock && clock.now ? function () { return clock.now(); } : Date.now;
    return new Promise(function (resolve, reject) {
      var channel = typeof window.MessageChannel === 'function' ? new window.MessageChannel() : null;
      var done = function (fn, v) { if (channel) channel.port1.close(); fn(v); };
      var later = channel ? function () { channel.port2.postMessage(0); } : function () { window.setTimeout(step, 0); };
      var back;
      function step() {
        try {
          if (o.stop && o.stop()) { done(resolve, STOPPED); return; }
          var until = now() + chunk;
          do {
            var r = steps.next(back);
            back = undefined;
            if (r.done) { done(resolve, r.value); return; }
            if (typeof r.value === 'string' && o.progress) o.progress(r.value);
            if (r.value && r.value.threads && inThreads(r.value.threads)) return;
          } while (now() < until);
          later();
        } catch (e) { done(reject, e); }
      }
      // Starts the threads asked for; false where they are not loaded.
      function inThreads(ask) {
        var engine = App.engine;
        if (!engine || typeof engine.runInThreads !== 'function') return false;
        engine.runInThreads(ask.work, ask.jobs, { stop: o.stop, window: o.window }).then(function (got) {
          if (got === engine.STOPPED_IN_THREADS) { done(resolve, STOPPED); return; }
          back = got;
          later();
        }, function (e) { done(reject, e); });
        return true;
      }
      if (channel) channel.port1.onmessage = step;
      later();
    });
  }

  var midiOf = function (hz) { return 69 + 12 * Math.log(hz / 440) / Math.LN2; };
  var median = function (list) {
    if (!list.length) return 0;
    var s = Array.prototype.slice.call(list).sort(function (a, b) { return a - b; });
    var m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  };

  A.LOWEST_HZ = LOWEST_HZ;
  A.HIGHEST_HZ = HIGHEST_HZ;
  A.recording = recording;
  A.checkedRecording = checked;
  A.atLeastRate = atLeastRate;
  A.fft = fft;
  A.hann = hann;
  A.sizeFor = sizeFor;
  A.stft = stft;
  A.istft = istft;
  A.stftSteps = stftSteps;
  A.istftSteps = istftSteps;
  A.run = run;
  A.runPaced = runPaced;
  A.STOPPED = STOPPED;
  A.CHUNK_MS = CHUNK_MS;
  A.pitchAt = pitchAt;
  A.midiOf = midiOf;
  A.median = median;
})();
