// SPDX-License-Identifier: GPL-3.0-or-later
// Loudness balancing and automatic stereo (OPT-003;
// docs/08-sound-optimisation.md, "Import optimisation"). Pure: songs in,
// measurements and new songs out; a song given is not changed.
//
//   App.optimise.partLoudness(song) -> { parts: [{ part, db, frames }], peak }
//     Each part rendered alone by our own engine (in mono, the song's own
//     clock and frame rate), its RMS in dB of full scale over the frames it
//     sounds. A song of parts names its parts as the planner does (tune,
//     chords, bass, drums, echo); a block of cells counts each channel as a
//     part, A, B and C, and on a second chip chip2-A and so on. peak: the whole song's largest sample, in its own
//     stereo, as a share of full scale.
//   App.optimise.fitLoudness(song) -> { target, parts: [{ part, db, steps }], peak, overload }
//     The Tune, the Chords and the Bass of a song of parts are moved by
//     whole chip levels towards the middle of the three (target, their mean
//     in dB). The drums (soft, normal and strong hits) and the channels of a
//     song of cells are measured and left as written (steps 0). overload:
//     the peak is over full scale.
//   App.optimise.applyLoudness(song, fit) -> a copy with every note of each
//     part moved by its steps: never past 15, and never below 4 by a step
//     down (a note already below 4 is left there).
//   App.optimise.fitStereo(song) -> { stereo, swap, bass }
//     The Bass in the centre, the Tune and the Chords at the sides, with the
//     two spreads of ENG-004: ACB (C centre) and ABC (B centre). bass is the
//     channel with the lowest notes on average; in a song of parts the
//     planner keeps the Bass on C, and with no Bass the spread is kept. Bass on C gives ACB and on B gives ABC,
//     nothing else moved; bass on A keeps the song's spread and swap names
//     A and its centre channel, to trade places in every block of cells. A
//     mono song stays mono.
//   App.optimise.applyStereo(song, fit) -> a copy with the spread and the swap
//   App.optimise.render(song) -> { left, right } (the song as heard)
//   App.optimise.partLoudnessFromFrames(song) -> { parts: [{ part, db, frames }] }
//     or null: the same figures worked out from the chip's register frames,
//     with no sound rendered (D0k, 3 December 2026); null where they cannot
//     be (the engine's tables are not loaded, or a part sounds but has
//     nothing the frames can measure). No peak: the frames do not give one.
//   App.optimise.fitLoudnessFromFrames(song) -> { target, parts } or null:
//     fitLoudness's rule on those figures
//   App.optimise.balanceImport(song) -> { song, moved, stereo }: what an
//     import makes (MIDI, MOD, MusicXML, Copy a whole song): the fit from the
//     frames (the render's fitLoudness where the frames cannot be worked
//     out) and applyLoudness, moved the parts whose notes changed, then
//     fitStereo and applyStereo
//
// Figures:
//   LEVEL_DB 3 [P]: a chip level is about 3 dB (src/core/volume.js).
//   HALF 1.5 dB [C]: half a level; a part nearer the target than that is
//     already as near as whole levels can bring it.
//   FLOOR 4 [P]: docs/08-sound-optimisation.md, quiet parts stay above
//     level 4.
//   SAMPLE_RATE 44,100 Hz [A]: the rate measured at; RMS does not depend on it.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var core = App.core;
  var O = App.optimise = App.optimise || {};

  var LEVEL_DB = 3;
  var HALF = 1.5;
  var FLOOR = 4;
  var SAMPLE_RATE = 44100;
  var BALANCED = ['tune', 'chords', 'bass'];
  var CHANNEL_NAMES = ['A', 'B', 'C'];
  var CENTRE = { ABC: 1, ACB: 2 };

  var copy = function (v) { return JSON.parse(JSON.stringify(v)); };
  var levelOf = function (frame, c) { var v = frame[8 + c]; return v & 0x10 ? 15 : v & 15; };

  // Work in steps (a generator that yields between them), as the analysis
  // does it (src/analysis/dsp.js): run() goes straight through; Copy a
  // whole song runs the steps paced, so the page is never held.
  var run = core.runSteps;
  function renderFrames(song, chips, stereo) { return run(renderFramesSteps(song, chips, stereo)); }
  // The chips' frames rendered PIECE samples at a time, as live playback
  // renders (the engine's FrameMixer, the code renderOfflineChips runs).
  //   PIECE 8,192 samples [A: 0.19 s of sound a step].
  var PIECE = 8192;
  function* renderFramesSteps(song, chips, stereo) {
    var s = core.stereoOf(song);
    var engine = App.engine;
    var o = {
      clock: song.target.clock, rate: core.rateOf(song), sampleRate: SAMPLE_RATE,
      chipType: song.target.chipType, stereo: stereo || s.stereo, stereoWidth: s.stereoWidth, machine: song.target.machine
    };
    if (!engine.FrameMixer || !engine.mixerOptions) return engine.renderOfflineChips(chips, o);
    chips.forEach(function (frames) { engine.checkFrames(frames); });
    var mixer = new engine.FrameMixer(engine.mixerOptions(o, chips.length));
    var total = Math.round(core.songChips.frameCount(chips) * o.sampleRate / o.rate);
    var left = new Float32Array(total);
    var right = new Float32Array(total);
    mixer.play(chips, o.rate, -1);
    for (var at = 0; at < total; at += PIECE) {
      mixer.render(left, right, Math.min(PIECE, total - at), at);
      yield;
    }
    return { left: left, right: right, sampleRate: o.sampleRate };
  }
  function render(song) {
    return renderFrames(song, core.sequenceSong(song).chips);
  }

  // Who holds each channel of chip k (0 the first), frame by frame: the
  // planner's part names, or the channel's name in a block of cells (the
  // second chip's named chip2-A and so on), and every name in the order
  // first heard. In steps (UIX-023): yields every HOLDERS_PIECE frames where
  // the paced run's time would be up by the next piece (core.pacedDueAhead),
  // so a long song's frames do not hold the page in one step. -> { who, names }
  //   HOLDERS_PIECE 512 [A]: frames between asking the time; a piece is a
  //   fraction of a millisecond.
  var HOLDERS_PIECE = 512;
  function* holdersSteps(frames, lanes, k) {
    var who = new Array(frames.length);
    var names = [];
    var seen = {};
    var prefix = k > 0 ? 'chip' + (k + 1) + '-' : '';
    var name = function (x) {
      var n = prefix + x;
      if (!seen[n]) { seen[n] = true; names.push(n); }
      return n;
    };
    for (var i = 0; i < frames.length; i++) {
      if (i && i % HOLDERS_PIECE === 0 && core.pacedDueAhead()) yield;
      var lane = k === 0 && lanes ? lanes[i] : null;
      var f = frames[i];
      var chs = [];
      for (var c = 0; c < 3; c++) {
        if (lane) chs.push(lane[c] ? lane[c].split('+').map(name) : []);
        else chs.push(levelOf(f, c) > 0 ? [name(CHANNEL_NAMES[c])] : []);
      }
      who[i] = chs;
    }
    return { who: who, names: names };
  }

  // The measuring of one render, written to stand alone (it names nothing
  // from around it), so the same text runs in a render thread
  // (src/engine/threads.js) and in the page: the samples made PIECE at a
  // time by the engine's FrameMixer, as live playback makes them, and
  // measured as they are made.
  //   job: { mixer: engine.mixerOptions, chips, rate, samples, piece,
  //          ranges: [from, to, from, to ...] the samples of the left side
  //          to measure, in order, or null; peak: true to find the largest
  //          sample of both sides }
  //   -> { sum: of the squares of the samples measured, in order, count,
  //        peak }
  function measureCode() {
    return function* measureSteps(made, job) {
      var mixer = new made.FrameMixer(job.mixer);
      var size = Math.max(1, Math.min(job.piece, job.samples));
      var left = new Float32Array(size);
      var right = new Float32Array(size);
      var ranges = job.ranges || [];
      var r = 0;
      var sum = 0;
      var count = 0;
      var peak = 0;
      mixer.play(job.chips, job.rate, -1);
      for (var at = 0; at < job.samples; at += size) {
        var n = Math.min(size, job.samples - at);
        mixer.render(left, right, n, 0);
        if (job.peak) {
          for (var i = 0; i < n; i++) {
            if (Math.abs(left[i]) > peak) peak = Math.abs(left[i]);
            if (Math.abs(right[i]) > peak) peak = Math.abs(right[i]);
          }
        }
        while (r < ranges.length) {
          var to = Math.min(ranges[r + 1], at + n);
          for (var k = Math.max(ranges[r], at); k < to; k++) { sum += left[k - at] * left[k - at]; count++; }
          if (ranges[r + 1] > at + n) break;
          r += 2;
        }
        yield;
      }
      return { sum: sum, count: count, peak: peak };
    };
  }
  var measureSteps = measureCode();
  var MEASURE = '(' + measureCode.toString() + ')()';

  // A render to measure: the song's own clock, rate and machine.
  function measureJob(song, chips, stereo, ranges, peak) {
    var s = core.stereoOf(song);
    var engine = App.engine;
    var o = {
      clock: song.target.clock, rate: core.rateOf(song), sampleRate: SAMPLE_RATE,
      chipType: song.target.chipType, stereo: stereo || s.stereo, stereoWidth: s.stereoWidth, machine: song.target.machine
    };
    chips.forEach(function (frames) { engine.checkFrames(frames); });
    return {
      mixer: engine.mixerOptions(o, chips.length), chips: chips, rate: o.rate,
      samples: Math.round(core.songChips.frameCount(chips) * o.sampleRate / o.rate), piece: PIECE, ranges: ranges, peak: !!peak
    };
  }

  // Every part alone and the whole song are asked for at once: a paced
  // runner with render threads (App.core.runPaced) measures them side
  // by side and sends the figures back; given nothing back (run() straight
  // through, or no thread would start) they are measured here, one by one.
  function partLoudness(song) { return run(partLoudnessSteps(song)); }
  function* partLoudnessSteps(song) {
    var r = yield* core.sequenceSongSteps(song);
    yield;
    var rate = core.rateOf(song);
    var asks = [];
    for (var k = 0; k < r.chips.length; k++) {
      var frames = r.chips[k];
      // The planner's parts are on the first chip; a block of cells has each
      // channel of every chip, the second chip's named chip2-A and so on.
      var who = (yield* holdersSteps(frames, r.lanes, k)).who;
      asks = asks.concat(chipParts(song, frames, who, rate));
    }
    var jobs = asks.map(function (a) { return a.job; }).concat([measureJob(song, r.chips, null, null, true)]);
    var got = yield { threads: { work: MEASURE, jobs: jobs } };
    if (!got) {
      got = [];
      for (var j = 0; j < jobs.length; j++) got.push(yield* sharedMeasure(jobs[j], j / jobs.length, (j + 1) / jobs.length));
    }
    var parts = asks.map(function (a, i) {
      var m = got[i];
      var rms = m.count ? Math.sqrt(m.sum / m.count) : 0;
      return { part: a.part, db: rms > 0 ? 20 * Math.log(rms) / Math.LN10 : -Infinity, frames: a.heard };
    });
    return { parts: parts, peak: got[jobs.length - 1].peak };
  }

  // One measure in the page, its pieces yielded as { share } of the whole
  // balance, from `from` to `to` (0 to 1), so an import's progress line
  // moves through it.
  function* sharedMeasure(job, from, to) {
    var steps = measureSteps(App.engine, job);
    var pieces = Math.max(1, Math.ceil(job.samples / Math.max(1, Math.min(job.piece, job.samples))));
    var k = 0;
    for (;;) {
      var r = steps.next();
      if (r.done) return r.value;
      k++;
      yield { share: from + (to - from) * Math.min(1, k / pieces) };
    }
  }

  function chipParts(song, frames, who, rate) {
    var names = [];
    who.forEach(function (chs) { chs.forEach(function (list) { list.forEach(function (n) { if (names.indexOf(n) === -1) names.push(n); }); }); });
    return names.map(function (name) { return partAlone(song, frames, who, rate, name); });
  }
  // One part alone, in mono, measured over the samples of the frames it
  // sounds in. -> { part, heard: how many frames, job }
  function partAlone(song, frames, who, rate, name) {
    var total = Math.round(frames.length * SAMPLE_RATE / rate);
    var ranges = [];
    var heard = 0;
    var alone = frames.map(function (f, i) {
      var g = Array.prototype.slice.call(f);
      var any = false;
      for (var c = 0; c < 3; c++) {
        if (who[i][c].indexOf(name) === -1) g[8 + c] = 0;
        else if (levelOf(f, c) > 0) any = true;
      }
      if (any) {
        heard++;
        var a = Math.round(i * SAMPLE_RATE / rate);
        var b = Math.min(total, Math.round((i + 1) * SAMPLE_RATE / rate));
        // A frame straight after the last: one range, the same samples in the same order.
        if (ranges.length && ranges[ranges.length - 1] === a) ranges[ranges.length - 1] = b;
        else ranges.push(a, b);
      }
      return g;
    });
    return { part: name, heard: heard, job: measureJob(song, [alone], 'MONO', ranges, false) };
  }

  // ---- the loudness from the register frames ----
  //
  // A channel's output in a frame is taken as a steady level (its mean)
  // plus a moving part (its power). The moving part's power comes from the
  // chip's level table (a tone or a hiss at level a has power a x a / 4),
  // every harmonic of a tone, a hiss's band and a buzz's wave weighed by
  // what the engine's three filters pass (the decimation filter, the
  // steady-offset remover, the machine's output stage). Added to it, what
  // the steady-offset remover lets through each time the steady level steps
  // from one frame to the next (a note starting, a level changing). Each
  // part is measured, as the render measures it, over the frames it sounds
  // in, alone and in mono. Measured against the render on 121 songs, 317
  // balanced parts: 315 get the same steps, the 2 others 1 step apart, in
  // one shipped song; every imported part the same [M, 3 December 2026].
  //
  // Figures:
  //   FIR_POINTS 2,048 [A]: the decimation filter's power read from a table
  //     of this many points up to 4 times the sample rate (it is smooth).
  //   OFFSET_POINTS 8 [A]: the points a frame at which the offset let
  //     through is taken.
  //   The hiss's band summed every 2 Hz up to 2,000 Hz (where the offset
  //     remover ripples) and every 50 Hz above [A]. All three are the
  //     first choices, not tuned to the comparison set.
  //   PIECE_FRAMES 256 [A]: frames worked through between asks of the one
  //     clock's look-ahead (core.pacedDueAhead), which yields where the
  //     paced run's time would be up by the next piece (UIX-023). It was
  //     1,024 [A] with a yield after every piece (about 20 s of song; a
  //     5-minute song's whole balance took 85 ms in Node), until a piece
  //     took 50 ms on Firefox [M, 2 January 2027, the long MIDI import of
  //     tests/e2e/paced-steps.spec.js, folder-firefox, 1 worker].
  //   SEQUENCE_SHARE 0.3 [A]: the share of the work that making the frames
  //     is taken as, for the progress line (0.39 s of 1.04 s over the 121 songs measured).
  var FIR_POINTS = 2048;
  var OFFSET_POINTS = 8;
  var PIECE_FRAMES = 256;
  var SEQUENCE_SHARE = 0.3;
  // The envelope's shapes: what it does first and after its first 32
  // steps: 0 slide down, 1 slide up, 2 hold at the bottom, 3 hold at the
  // top (docs/specs: the chip's R13).
  var ENV = [
    [0, 2], [0, 2], [0, 2], [0, 2], [1, 2], [1, 2], [1, 2], [1, 2],
    [0, 0], [0, 2], [0, 1], [0, 3], [1, 1], [1, 3], [1, 0], [1, 2]
  ];
  // The envelope's level (0 to 31) `s` steps after it was started.
  function envAt(shape, s) {
    var second = ENV[shape][1];
    if (s >= 32 && second >= 2) return second === 3 ? 31 : 0;
    var action = s < 32 ? ENV[shape][0] : (Math.floor(s / 32) & 1) === 0 ? ENV[shape][0] : second;
    var k = s % 32;
    return action === 0 ? 31 - k : k;
  }

  // The tables for one clock, chip and output stage, kept between songs.
  var estimators = {};
  function estimatorFor(o) {
    var key = o.clock + '|' + o.chipType + '|' + o.lowPassHz;
    if (!estimators[key]) estimators[key] = makeEstimator(o);
    return estimators[key];
  }

  // o: { clock, chipType, lowPassHz }; at SAMPLE_RATE.
  function makeEstimator(o) {
    var engine = App.engine;
    var fs = SAMPLE_RATE;
    var dcSize = engine.DC_FILTER_SIZE;
    var dac = new engine.Ayumi({ clock: o.clock, sampleRate: fs, type: o.chipType }).dacTable;
    var taps = engine.FILTER_TAPS;
    var lp = o.lowPassHz > 0 ? -Math.expm1(-2 * Math.PI * o.lowPassHz / fs) : 1;
    var top = 4 * fs; // the decimation filter works at 8 times the sample rate
    var fir = new Float64Array(FIR_POINTS + 1);
    for (var p = 0; p <= FIR_POINTS; p++) {
      var wf = 2 * Math.PI * (p * top / FIR_POINTS) / (8 * fs);
      var h = 0.125;
      for (var t = 0; t < taps.index.length; t++) h += 2 * taps.weight[t] * Math.cos(wf * (96 - taps.index[t]));
      fir[p] = h * h;
    }
    // How much of the power of a steady tone at f Hz reaches the measurement.
    function pass(f) {
      if (!(f < top)) return 0;
      var x = f * FIR_POINTS / top;
      var i = Math.floor(x);
      var h2 = fir[i] + (fir[i + 1] - fir[i]) * (x - i);
      var fa = f % fs;
      if (fa > fs / 2) fa = fs - fa;
      var w = 2 * Math.PI * fa / fs;
      var dc2 = 0;
      if (w > 1e-9) {
        var d = Math.sin(w * dcSize / 2) / (dcSize * Math.sin(w / 2));
        dc2 = 1 - 2 * d * Math.cos(w * (dcSize - 1) / 2) + d * d;
      }
      var lp2 = lp < 1 ? lp * lp / (1 + (1 - lp) * (1 - lp) - 2 * (1 - lp) * Math.cos(w)) : 1;
      return h2 * dc2 * lp2;
    }
    // A tone of level 1: its power after the filters (1/4 with none).
    var tones = {};
    function tonePower(period) {
      if (tones[period] !== undefined) return tones[period];
      var f0 = o.clock / (16 * period);
      var sum = 0;
      for (var k = 1; k * f0 < top; k += 2) sum += 2 / (Math.PI * Math.PI * k * k) * pass(k * f0);
      tones[period] = sum;
      return sum;
    }
    // A hiss of level 1: its power after the filters (1/4 with none).
    var grid = null;
    var hisses = {};
    function noisePower(period) {
      if (hisses[period] !== undefined) return hisses[period];
      if (!grid) {
        grid = { f: [], df: [] };
        for (var a = 1; a < 2000; a += 2) { grid.f.push(a); grid.df.push(2); }
        for (var b = 2025; b < top; b += 50) { grid.f.push(b); grid.df.push(50); }
        grid.w = grid.f.map(pass);
      }
      var T = 16 * period / o.clock;
      var sum = 0;
      for (var i = 0; i < grid.f.length; i++) {
        var x = Math.PI * grid.f[i] * T;
        var s = Math.sin(x) / x;
        sum += 0.5 * T * s * s * grid.w[i] * grid.df[i];
      }
      hisses[period] = sum;
      return sum;
    }
    // A repeating envelope's wave: the mean and mean square of its levels,
    // and the power of each harmonic.
    var shapes = {};
    function shapeOf(shape) {
      if (shapes[shape]) return shapes[shape];
      var n = 64;
      var x = [];
      var mean = 0;
      var sq = 0;
      for (var s = 0; s < n; s++) { var v = dac[envAt(shape, 64 + s)]; x.push(v); mean += v / n; sq += v * v / n; }
      var harm = [];
      for (var k = 1; k <= n / 2; k++) {
        var re = 0;
        var im = 0;
        for (var j = 0; j < n; j++) { re += x[j] * Math.cos(2 * Math.PI * k * j / n); im -= x[j] * Math.sin(2 * Math.PI * k * j / n); }
        var mag2 = (re * re + im * im) / (n * n);
        harm.push(k === n / 2 ? mag2 : 2 * mag2);
      }
      var repeats = ENV[shape][1] < 2;
      shapes[shape] = { mean: mean, sq: sq, harm: harm, repeats: repeats, cycle: repeats ? (shape === 8 || shape === 12 ? 32 : 64) : 0 };
      return shapes[shape];
    }
    var buzzes = {};
    function buzzPass(shape, period) {
      var key = shape * 65536 + period;
      if (buzzes[key] !== undefined) return buzzes[key];
      var sh = shapeOf(shape);
      var f1 = o.clock / (8 * period * 64);
      var all = 0;
      var kept = 0;
      for (var k = 1; k <= 32; k++) { all += sh.harm[k - 1]; kept += sh.harm[k - 1] * pass(k * f1); }
      buzzes[key] = all > 0 ? kept / all : 1;
      return buzzes[key];
    }

    // The envelope through the song, frame by frame (a frame whose R13 is
    // 0xFF does not restart it): the mean and mean square of its level in
    // each frame, and how much of its own wave passes the filters.
    function envelopeFrames(frames, rate) {
      var out = new Array(frames.length);
      var shape = 0;
      var pos = 0;
      for (var i = 0; i < frames.length; i++) {
        var r = frames[i];
        if (r[13] !== 0xff) { shape = r[13] & 15; pos = 0; }
        var period = (r[11] | (r[12] << 8)) & 0xffff;
        if (period === 0) period = 1;
        var n = o.clock / (8 * period * rate);
        if ((r[8] | r[9] | r[10]) & 0x10) {
          var sh = shapeOf(shape);
          var s0 = Math.floor(pos);
          var count = Math.max(1, Math.floor(pos + n) - s0);
          if (s0 >= 128) s0 = 64 + (s0 % 64);
          var mean = 0;
          var sq = 0;
          if (count > 128) { mean = sh.mean; sq = sh.sq; } else {
            for (var s = s0; s < s0 + count; s++) { var v = dac[envAt(shape, s)]; mean += v; sq += v * v; }
            mean /= count;
            sq /= count;
          }
          out[i] = { mean: mean, sq: sq, ratio: sh.repeats && count >= sh.cycle ? buzzPass(shape, period) : 1 };
        } else out[i] = null;
        pos += n;
      }
      return out;
    }

    // One channel of one frame -> its steady level and the power of its
    // moving part, into `into` ([mean, power]).
    function channel(r, c, env, into) {
      var v = r[8 + c];
      var tOff = (r[7] >> c) & 1;
      var nOff = (r[7] >> (c + 3)) & 1;
      var a2, m, vary, ratio;
      if (v & 0x10) {
        a2 = env.sq; m = env.mean; vary = Math.max(0, a2 - m * m); ratio = env.ratio;
      } else {
        m = dac[(v & 15) * 2 + 1]; a2 = m * m; vary = 0; ratio = 1;
      }
      if (a2 === 0) { into[0] = 0; into[1] = 0; return; }
      var gt = 0.25;
      var gn = 0.25;
      if (!tOff) { var tp = (r[2 * c] | (r[2 * c + 1] << 8)) & 0xfff; gt = tonePower(tp === 0 ? 1 : tp); }
      if (!nOff) { var np = r[6] & 0x1f; gn = noisePower(np === 0 ? 1 : np); }
      if (tOff && nOff) { into[0] = m; into[1] = vary * ratio; } else if (!tOff && nOff) { into[0] = m / 2; into[1] = a2 * gt + vary * ratio / 4; } else if (tOff && !nOff) { into[0] = m / 2; into[1] = a2 * gn + vary * ratio / 4; } else { into[0] = m / 4; into[1] = a2 * (gt / 4 + gn / 2) + vary * ratio / 16; }
    }

    // frames: one chip's register frames; who: holders(); names: the parts;
    // rate: frames a second; gains: each channel's gain in mono; share(x):
    // the { share } to yield when x (0 to 1) of this chip's work is done.
    // Asks the look-ahead every PIECE_FRAMES frames. -> [{ part, db, frames }]
    function* estimateSteps(frames, who, names, rate, gains, share) {
      var n = frames.length;
      var env = envelopeFrames(frames, rate);
      var bounds = new Float64Array(n + 1);
      for (var b = 0; b <= n; b++) bounds[b] = Math.round(b * fs / rate);
      var total = bounds[n];
      var pair = [0, 0];
      var out = [];
      for (var at = 0; at < names.length; at++) {
        var name = names[at];
        var M = new Float64Array(n);
        var P = new Float64Array(n);
        var heard = new Uint8Array(n);
        var frameCount = 0;
        for (var i = 0; i < n; i++) {
          var r = frames[i];
          var m = 0;
          var p = 0;
          for (var c = 0; c < 3; c++) {
            if (who[i][c].indexOf(name) === -1) continue;
            if (levelOf(r, c) > 0) heard[i] = 1;
            channel(r, c, env[i], pair);
            m += gains[c] * pair[0];
            p += gains[c] * gains[c] * pair[1];
          }
          M[i] = m;
          P[i] = p;
          if (heard[i]) frameCount++;
          if (i % PIECE_FRAMES === PIECE_FRAMES - 1 && core.pacedDueAhead()) yield share((at + i / n / 2) / names.length);
        }
        // The running sum of the steady level, sample by sample, at the
        // frame boundaries, for the offset remover's moving mean.
        var C = new Float64Array(n + 1);
        for (var j = 0; j < n; j++) C[j + 1] = C[j] + M[j] * (bounds[j + 1] - bounds[j]);
        var sumAt = function (s, near) {
          if (s <= 0) return 0;
          if (s >= total) return C[n];
          var f = near;
          while (f > 0 && bounds[f] > s) f--;
          while (f < n - 1 && bounds[f + 1] <= s) f++;
          return C[f] + (s - bounds[f]) * M[f];
        };
        var sum = 0;
        var count = 0;
        for (var k = 0; k < n; k++) {
          if (!heard[k]) continue;
          var len = Math.min(total, bounds[k + 1]) - bounds[k];
          if (len <= 0) continue;
          var off = 0;
          for (var q = 0; q < OFFSET_POINTS; q++) {
            var s = bounds[k] + Math.floor((q + 0.5) * len / OFFSET_POINTS);
            var d = M[k] - (sumAt(s + 1, k) - sumAt(s + 1 - dcSize, k)) / dcSize;
            off += d * d;
          }
          sum += (P[k] + off / OFFSET_POINTS) * len;
          count += len;
          if (k % PIECE_FRAMES === PIECE_FRAMES - 1 && core.pacedDueAhead()) yield share((at + 0.5 + k / n / 2) / names.length);
        }
        out.push({ part: name, db: count && sum > 0 ? 10 * Math.log(sum / count) / Math.LN10 : -Infinity, frames: frameCount });
        yield share((at + 1) / names.length);
      }
      return out;
    }
    return { estimateSteps: estimateSteps };
  }

  function partLoudnessFromFrames(song) { return run(partLoudnessFromFramesSteps(song)); }
  // Yields { share } (0 to 1) as it goes; -> the figures, or null.
  function* partLoudnessFromFramesSteps(song) {
    var engine = App.engine;
    if (!engine || !engine.Ayumi || !engine.FILTER_TAPS || !engine.DC_FILTER_SIZE || !engine.mixerOptions) return null;
    // A play that keeps (the sequencer's options.keep): the loop's second
    // and third times through are taken from the first where they come
    // together, not played and stored again, the same frames frame for
    // frame. Played again, a long song's times through fill the browser's
    // young heap with frames that all stay, and clearing it paused one
    // step by 70 ms or more on Firefox (UIX-023).
    var r = yield* core.sequenceSongSteps(song, { keep: true });
    yield { share: SEQUENCE_SHARE };
    var rate = core.rateOf(song);
    var s = core.stereoOf(song);
    // The render's own settings for a part alone: one chip, in mono.
    var mo = engine.mixerOptions({
      clock: song.target.clock, rate: rate, sampleRate: SAMPLE_RATE, chipType: song.target.chipType,
      stereo: 'MONO', stereoWidth: s.stereoWidth, machine: song.target.machine
    }, 1);
    var est = estimatorFor({ clock: mo.clock, chipType: mo.chipTypes[0], lowPassHz: mo.lowPassHz });
    var gains = [0, 1, 2].map(function (c) { return mo.gain * mo.levels.left[c]; });
    var parts = [];
    for (var k = 0; k < r.chips.length; k++) {
      var frames = r.chips[k];
      var held = yield* holdersSteps(frames, r.lanes, k);
      var who = held.who;
      var names = held.names;
      var from = SEQUENCE_SHARE + (1 - SEQUENCE_SHARE) * k / r.chips.length;
      var width = (1 - SEQUENCE_SHARE) / r.chips.length;
      parts = parts.concat(yield* est.estimateSteps(frames, who, names, rate, gains, function (x) { return { share: from + width * x }; }));
    }
    // A part that sounds but reads as nothing is beyond the frames.
    if (parts.some(function (p) { return p.frames > 0 && !isFinite(p.db); })) return null;
    return { parts: parts };
  }

  function fitLoudness(song) { return run(fitLoudnessSteps(song)); }
  function* fitLoudnessSteps(song) {
    var m = yield* partLoudnessSteps(song);
    var fit = fitParts(m.parts);
    fit.peak = m.peak;
    fit.overload = m.peak > 1;
    return fit;
  }
  // The rule, on any figures: the Tune, the Chords and the Bass moved by
  // whole levels towards their mean in dB.
  function fitParts(parts) {
    var moved = parts.filter(function (p) { return BALANCED.indexOf(p.part) !== -1 && isFinite(p.db); });
    var target = moved.length ? moved.reduce(function (s, p) { return s + p.db; }, 0) / moved.length : null;
    return {
      target: target,
      parts: parts.map(function (p) {
        var steps = 0;
        if (target !== null && moved.indexOf(p) !== -1 && Math.abs(target - p.db) >= HALF) steps = Math.round((target - p.db) / LEVEL_DB);
        return { part: p.part, db: p.db, steps: steps };
      })
    };
  }
  function fitLoudnessFromFrames(song) { return run(fitLoudnessFromFramesSteps(song)); }
  function* fitLoudnessFromFramesSteps(song) {
    var m = yield* partLoudnessFromFramesSteps(song);
    return m ? fitParts(m.parts) : null;
  }

  function eachPattern(song, fn) {
    (song.patterns || []).forEach(fn);
    (song.subsongs || []).forEach(function (sub) { (sub.patterns || []).forEach(fn); });
  }

  function applyLoudness(song, fit) {
    var out = copy(song);
    var steps = {};
    (fit && fit.parts || []).forEach(function (p) { if (BALANCED.indexOf(p.part) !== -1 && p.steps) steps[p.part] = p.steps; });
    eachPattern(out, function (pat) {
      if (!pat.parts) return;
      Object.keys(steps).forEach(function (name) {
        (pat.parts[name] || []).forEach(function (n) {
          var l = n.loudness === undefined ? 15 : n.loudness;
          var to = steps[name] > 0 ? Math.min(15, l + steps[name]) : l < FLOOR ? l : Math.max(FLOOR, l + steps[name]);
          if (to === 15) delete n.loudness;
          else n.loudness = to;
        });
      });
    });
    return out;
  }

  // The channel with the lowest notes on average: cells by their channel,
  // the parts where the planner puts them (the Tune on A, the Chords on B,
  // the Bass on C).
  // A song of parts has its Bass on C, and no bass channel without a Bass:
  // its cells (tempo changes and the like) are never swapped.
  function bassChannel(song) {
    var sum = [0, 0, 0];
    var count = [0, 0, 0];
    var add = function (c, note) { if (typeof note === 'number') { sum[c] += note; count[c]++; } };
    var parts = false;
    eachPattern(song, function (pat) { if (core.hasPartNotes ? core.hasPartNotes(pat) : pat.parts) parts = true; });
    if (parts) {
      var bass = false;
      eachPattern(song, function (pat) { if (((pat.parts || {}).bass || []).length) bass = true; });
      return bass ? 2 : null;
    }
    eachPattern(song, function (pat) {
      core.songChips.addressesFor(1).forEach(function (a, c) { var rows = core.songChips.cellsAt(pat, a); if (rows) rows.forEach(function (cell) { if (cell) add(c, cell.note); }); });
    });
    var best = null;
    for (var c = 0; c < 3; c++) if (count[c] && (best === null || sum[c] / count[c] < sum[best] / count[best])) best = c;
    return best;
  }

  function fitStereo(song) {
    var stereo = song.target.stereo;
    var bass = bassChannel(song);
    if (stereo === 'MONO' || bass === null) return { stereo: stereo, swap: null, bass: bass };
    if (bass === 2) return { stereo: 'ACB', swap: null, bass: bass };
    if (bass === 1) return { stereo: 'ABC', swap: null, bass: bass };
    return { stereo: stereo, swap: [0, CENTRE[stereo]], bass: bass };
  }

  function applyStereo(song, fit) {
    var out = copy(song);
    out.target.stereo = fit.stereo;
    if (fit.swap) {
      var a = fit.swap[0];
      var b = fit.swap[1];
      eachPattern(out, function (pat) {
        if (!pat.channels) return;
        var S = core.songChips;
        var t = S.cellsOfChannel(pat, a);
        S.setCellsAt(pat, S.addressOf(a), S.cellsOfChannel(pat, b));
        S.setCellsAt(pat, S.addressOf(b), t);
      });
    }
    return out;
  }

  // The loudness balance and auto stereo an import makes (OPT-003): the
  // Tune, the Chords and the Bass moved by whole levels towards the middle
  // of the three (src/optimise/balance.js), then the Bass put in the
  // centre. -> { song, moved: parts whose notes changed, stereo }
  function balanceImport(song) { return run(balanceImportSteps(song)); }
  function* balanceImportSteps(song) {
    var fit = yield* fitLoudnessFromFramesSteps(song);
    if (!fit) fit = yield* fitLoudnessSteps(song);
    var out = O.applyLoudness(song, fit);
    var moved = 0;
    fit.parts.forEach(function (p) {
      if (!p.steps) return;
      var changed = out.patterns.some(function (pat, i) {
        return JSON.stringify((pat.parts || {})[p.part] || []) !== JSON.stringify((song.patterns[i].parts || {})[p.part] || []);
      });
      if (changed) moved++;
    });
    var stereo = O.fitStereo(out);
    out = O.applyStereo(out, stereo);
    return { song: out, moved: moved, stereo: stereo };
  }

  O.balanceImport = balanceImport;
  O.balanceImportSteps = balanceImportSteps;
  O.partLoudness = partLoudness;
  O.partLoudnessSteps = partLoudnessSteps;
  O.fitLoudness = fitLoudness;
  O.partLoudnessFromFrames = partLoudnessFromFrames;
  O.fitLoudnessFromFrames = fitLoudnessFromFrames;
  O.applyLoudness = applyLoudness;
  O.fitStereo = fitStereo;
  O.applyStereo = applyStereo;
  O.render = render;
  O.BALANCE = Object.freeze({ LEVEL_DB: LEVEL_DB, HALF: HALF, FLOOR: FLOOR });
})();
