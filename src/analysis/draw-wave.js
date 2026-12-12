// SPDX-License-Identifier: GPL-3.0-or-later
// Draw a wave (SND-025, docs/design/draw-a-wave.md): one cycle drawn by the
// user, played at a note, and the chip's closest way to play it. The
// drawing is turned into a short recording (the cycle repeated at the
// note) and read as Copy a sound reads a recording (copy-sound.js, heard);
// each way the chip can offer for one cycle (draw-a-wave.md section 2) is
// played by the app's own planner and engine at the same note, and scored
// by how its overtones line up with the drawing's: the tone colour Copy a
// sound compares, each band's share of the loudness, over the steady part.
// Our own code; pure.
//
// Figures ([P] published, [C] computed, [A] chosen):
//   SECONDS 0.5 [A]: the drawing and each way are heard for half a second,
//     long enough for the band reading (46 ms windows every 10 ms) to
//     settle, short enough to play on a loop while drawing.
//   LEVEL 0.5 [A]: the drawing's loudest point, as a share of full scale,
//     so a drawing never clips.
//   OUT_OF_TUNE 15 cents [A]: above this the line warns that the buzz is
//     out of tune at that note (draw-a-wave.md section 3, the tuning
//     warning of the figures register).
//   HISS_PITCH 8 [A]: the hiss of the "tone with hiss" way, in the middle
//     of the chip's 1 to 31.
//   SKIP 5 steps [C]: the first 50 ms of each reading are left out, so the
//     colour is the steady wave's and not its start (the engine's output
//     settles in about 23 ms, copy-sound.js).
'use strict';
(function () {
  var App = window.App = window.App || {};
  var A = App.analysis = App.analysis || {};
  var core = App.core;

  var SECONDS = 0.5;
  var LEVEL = 0.5;
  var OUT_OF_TUNE = 15;
  var HISS_PITCH = 8;
  var SKIP = 5;
  var RATE = 44100;
  var STEADY_FROM = 0.3;         // the steady part of a way's recording starts here, as a share of its length [A: well past the 50 ms the engine takes to settle]

  // The ways of draw-a-wave.md section 2, simplest first. shape: the buzz
  // shape; ratio: the buzz's period against the note's (1 at the note for
  // every shape: core.buzzPeriodForNote gives a triangle half a saw's
  // period, its wave being two ramps); tone: the tone
  // with the buzz; cost: what the way takes that other parts share.
  var WAYS = Object.freeze([
    { id: 'tone', cost: 'none' },
    { id: 'saw-down', shape: 8, ratio: 1, cost: 'buzz' },
    { id: 'saw-up', shape: 12, ratio: 1, cost: 'buzz' },
    { id: 'triangle', shape: 10, ratio: 1, cost: 'buzz' },
    { id: 'triangle-rising', shape: 14, ratio: 1, cost: 'buzz' },
    { id: 'saw-down+tone', shape: 8, ratio: 1, tone: true, cost: 'buzz' },
    { id: 'saw-up+tone', shape: 12, ratio: 1, tone: true, cost: 'buzz' },
    { id: 'triangle+tone', shape: 10, ratio: 1, tone: true, cost: 'buzz' },
    { id: 'tone+hiss', hiss: true, cost: 'hiss' },
    { id: 'octave', shape: 8, ratio: 2, tone: true, cost: 'buzz' },
    { id: 'fifth', shape: 8, ratio: 1.5, tone: true, cost: 'buzz' }
  ].map(Object.freeze));

  var defaultMachine = function () { return core.machines.listed()[0].id; };

  // A drawing: at least two numbers, each -1 to 1 (one cycle, left to right).
  function checkedWave(wave) {
    if (!wave || typeof wave.length !== 'number' || wave.length < 2) throw new TypeError('draw a wave: a cycle needs at least two points');
    for (var i = 0; i < wave.length; i++) {
      if (typeof wave[i] !== 'number' || !(wave[i] >= -1 && wave[i] <= 1)) throw new RangeError('draw a wave: point ' + i + ' is not a number from -1 to 1');
    }
    return wave;
  }

  // The drawing as a recording: the cycle repeated at `hz` for `seconds`,
  // its middle taken out and its loudest point at LEVEL. A cycle of n
  // points is read as n steps, each joined to the next by a straight line
  // (the last to the first), as the drawing shows it.
  function waveRecording(wave, hz, options) {
    var o = options || {};
    checkedWave(wave);
    var rate = o.sampleRate || RATE;
    var n = wave.length;
    var mean = 0;
    for (var i = 0; i < n; i++) mean += wave[i];
    mean /= n;
    var peak = 0;
    for (i = 0; i < n; i++) peak = Math.max(peak, Math.abs(wave[i] - mean));
    var gain = peak > 0 ? LEVEL / peak : 0;
    var count = Math.round(rate * (o.seconds || SECONDS));
    var out = new Float32Array(count);
    for (var s = 0; s < count; s++) {
      var at = (s * hz / rate) % 1 * n;
      var k = Math.floor(at);
      var f = at - k;
      var a = wave[k % n];
      var b = wave[(k + 1) % n];
      out[s] = (a + (b - a) * f - mean) * gain;
    }
    return A.recording([out], rate);
  }

  // A way as a sound of the library (docs/02-architecture.md, "A sound, as
  // the planner plays it"): held at full level; a buzz way carries the
  // plain tone as its Lite version.
  function soundOf(way) {
    var s = { volume: 'F' };
    if (way.hiss) s.noise = { period: HISS_PITCH, all: true };
    if (way.shape !== undefined) {
      s.buzz = { shape: way.shape };
      if (way.ratio !== 1) s.buzz.ratio = way.ratio;
      if (way.tone) s.buzz.tone = true;
      s.lite = { volume: 'F' };
    }
    return s;
  }

  // The steady colour of a reading: each band's share, averaged over the
  // loud steps after the first SKIP.
  function colourOf(h) {
    var sum = new Float64Array(h.bands);
    var count = 0;
    for (var t = SKIP; t < h.loud.length; t++) {
      if (!(h.loud[t] > 0)) continue;
      for (var b = 0; b < h.bands; b++) sum[b] += h.colour[t][b];
      count++;
    }
    if (!count) return null;
    for (b = 0; b < h.bands; b++) sum[b] /= count;
    return sum;
  }
  // How close two colours are, 0 to 100: the shares they have in common.
  function colourCloseness(a, b) {
    if (!a || !b) return 0;
    var apart = 0;
    for (var k = 0; k < a.length; k++) apart += Math.abs(a[k] - b[k]);
    return Math.round(Math.max(0, 1 - apart / 2) * 100);
  }

  // How far the buzz of a way is from the note, in cents (0 for a way with
  // no buzz): the envelope period is a whole number, as the planner sets it
  // (src/allocator/planner.js).
  function buzzCents(way, note, machine) {
    if (way.shape === undefined) return 0;
    var tone = core.periodForFrequency(core.noteToFrequency(note), core.machines.chipClock(machine));
    var period = core.buzzPeriodForNote(tone, way.shape, way.ratio);
    return 1200 * Math.log(period / (tone * way.ratio / (core.isTriangleShape(way.shape) ? 32 : 16))) / Math.LN2;
  }

  // Whether a way's buzz is past the tuning limit at this note, so that a
  // song plays its Lite version there (core.BUZZ_TUNING_CENTS).
  function liteForTune(way, note, machine) {
    if (way.shape === undefined) return false;
    return Math.abs(core.buzzCentsOut(core.noteToFrequency(note), core.machines.chipClock(machine), way.shape, way.ratio)) > core.BUZZ_TUNING_CENTS;
  }

  // Which of two ways that sound alike the drawing is: a saw down or up by
  // which way the drawing's slow slope runs; a triangle by whether it
  // rises or falls first.
  function slopeOf(wave) {
    var up = 0;
    var down = 0;
    for (var i = 0; i < wave.length; i++) {
      var d = wave[(i + 1) % wave.length] - wave[i];
      // The big jump is the saw's edge; the slope is the rest.
      if (Math.abs(d) > 1) continue;
      if (d > 0) up += d; else down -= d;
    }
    return up >= down ? 'up' : 'down';
  }
  function risesFirst(wave) {
    return wave[Math.floor(wave.length / 4)] > wave[0];
  }

  // One cycle of what the engine plays, as `n` heights from -1 to 1: the
  // steady part of a recording averaged over whole cycles (so the hiss of
  // a hiss way averages away and the tone is left), its length found from
  // the recording itself (the chip's tone and buzz periods are whole
  // numbers, so its cycle is never exactly the note's), and turned to the
  // phase that lies closest to `like`, the drawing, so the box settles
  // without sliding sideways. Lowest to -1, highest to 1.
  function cycleOf(rec, hz, n, like) {
    var x = rec.samples;
    var from = Math.round(x.length * STEADY_FROM);
    var want = rec.rate / hz;
    var lo = Math.max(2, Math.floor(want * 0.85));
    var hi = Math.ceil(want * 1.15);
    var span = Math.min(x.length - from - hi - 1, Math.round(want * 8));
    if (span < want) return null;
    // The period: the lag at which the steady part best repeats itself, refined to a fraction.
    var corr = function (lag) { var c = 0; for (var i = 0; i < span; i++) c += x[from + i] * x[from + i + lag]; return c; };
    var bestLag = lo;
    var best = -Infinity;
    var table = {};
    for (var lag = lo; lag <= hi; lag++) { table[lag] = corr(lag); if (table[lag] > best) { best = table[lag]; bestLag = lag; } }
    // Prefer the shortest lag that is nearly as good: a lag of two cycles repeats as well as one.
    for (lag = lo; lag < bestLag; lag++) if (table[lag] > best * 0.98 && table[lag] >= table[lag - 1] && table[lag] >= (table[lag + 1] || 0)) { bestLag = lag; break; }
    var period = bestLag;
    if (table[bestLag - 1] !== undefined && table[bestLag + 1] !== undefined) {
      var a = table[bestLag - 1]; var b = table[bestLag]; var c = table[bestLag + 1];
      var d = a - 2 * b + c;
      if (d < 0) period = bestLag + 0.5 * (a - c) / d;
    }
    var cycles = Math.max(1, Math.floor((x.length - from - 2) / period));
    var avg = new Float64Array(n);
    for (var k = 0; k < n; k++) {
      var sum = 0;
      for (var m = 0; m < cycles; m++) {
        var at = from + (m + k / n) * period;
        var i0 = Math.floor(at);
        var f = at - i0;
        sum += x[i0] + ((x[i0 + 1] === undefined ? x[i0] : x[i0 + 1]) - x[i0]) * f;
      }
      avg[k] = sum / cycles;
    }
    var min = Infinity; var max = -Infinity;
    for (k = 0; k < n; k++) { min = Math.min(min, avg[k]); max = Math.max(max, avg[k]); }
    if (!(max - min > 1e-9)) return null;
    var norm = []; 
    for (k = 0; k < n; k++) norm.push(-1 + 2 * (avg[k] - min) / (max - min));
    // The phase nearest the drawing.
    var shift = 0;
    if (like && like.length === n) {
      var top = -Infinity;
      for (var sh = 0; sh < n; sh++) {
        var dot = 0;
        for (k = 0; k < n; k++) dot += norm[(k + sh) % n] * like[k];
        if (dot > top) { top = dot; shift = sh; }
      }
    }
    var out = [];
    for (k = 0; k < n; k++) out.push(norm[(k + shift) % n]);
    return out;
  }

  // options: { note (MIDI, 60), machine, sampleRate, buzzBusy (another
  // part of the song uses the buzz at the same time) }.
  // -> { ok: true, note, machine, ways: [{ id, cost, closeness, sound,
  //      cents, cycle (one cycle of what the engine plays, as many points as the drawing) }] best first (ties keep the simpler way first), best (the
  //      first), standIn (the best needs the buzz and another part has it:
  //      the planner plays its Lite version), outOfTune (the best's buzz
  //      is more than 15 cents off), liteForTune (the best's buzz is past
  //      the tuning limit at this note, so a song, and the copy heard,
  //      play its Lite version), drawing (the recording), ours (the
  //      best played by the engine) } or { ok: false, reason: 'flat' }.
  function drawWave(wave, options) {
    var o = options || {};
    checkedWave(wave);
    var machine = o.machine || defaultMachine();
    var note = o.note === undefined ? 60 : o.note;
    var rate = o.sampleRate || RATE;
    var lo = Infinity;
    var hi = -Infinity;
    for (var i = 0; i < wave.length; i++) { lo = Math.min(lo, wave[i]); hi = Math.max(hi, wave[i]); }
    if (!(hi - lo > 1e-3)) return { ok: false, reason: 'flat' };
    var drawing = waveRecording(wave, core.noteToFrequency(note), { sampleRate: rate });
    var want = colourOf(A.heard(drawing));
    var fps = core.frameRate(machine);
    var total = Math.max(2, Math.round(SECONDS * fps));
    var slope = slopeOf(wave);
    var rises = risesFirst(wave);
    var ways = [];
    WAYS.forEach(function (way, order) {
      // Of two ways that sound the same, the one the drawing looks like.
      if (way.id === 'saw-down' && slope === 'up') return;
      if (way.id === 'saw-up' && slope === 'down') return;
      if (way.id === 'saw-down+tone' && slope === 'up') return;
      if (way.id === 'saw-up+tone' && slope === 'down') return;
      if (way.id === 'triangle' && rises) return;
      if (way.id === 'triangle-rising' && !rises) return;
      var sound = soundOf(way);
      // Judged by its own shape, the buzz heard whatever its tuning; where
      // the buzz is past the tuning limit at this note a song plays the
      // Lite version, and that is the copy heard and shown (liteForTune).
      var judged = A.playSound(sound, note, total, total, { machine: machine, sampleRate: rate, anyTuning: true });
      var lite = liteForTune(way, note, machine);
      var ours = lite ? A.playSound(sound, note, total, total, { machine: machine, sampleRate: rate }) : judged;
      ways.push({
        id: way.id, cost: way.cost, shape: way.shape, tone: !!way.tone || way.shape === undefined, sound: sound,
        closeness: colourCloseness(want, colourOf(A.heard(judged))), cents: Math.round(buzzCents(way, note, machine)),
        order: order, ours: ours, liteForTune: lite, cycle: cycleOf(ours, core.noteToFrequency(note), wave.length, wave)
      });
    });
    ways.sort(function (a, b) { return b.closeness - a.closeness || a.order - b.order; });
    var best = ways[0];
    var out = ways.map(function (w) {
      var r = { id: w.id, cost: w.cost, closeness: w.closeness, sound: w.sound, cents: w.cents, cycle: w.cycle, ours: w.ours, liteForTune: w.liteForTune };
      if (w.shape !== undefined) r.shape = w.shape;
      return r;
    });
    return {
      ok: true, note: note, machine: machine, ways: out, best: out[0],
      standIn: best.cost === 'buzz' && !!o.buzzBusy,
      outOfTune: Math.abs(best.cents) > OUT_OF_TUNE,
      liteForTune: best.liteForTune,
      drawing: drawing, ours: best.ours, buzzBusy: !!o.buzzBusy
    };
  }

  // The same result with another of its ways made the chosen one (the user
  // picked one of the next two): the best, the copy heard, the stand-in
  // and tuning flags follow it. -> a new result, or null for no such way.
  function chooseWay(result, id) {
    var way = null;
    result.ways.forEach(function (w) { if (w.id === id) way = w; });
    if (!way) return null;
    var out = {};
    Object.keys(result).forEach(function (k) { out[k] = result[k]; });
    out.best = way;
    out.ours = way.ours;
    out.standIn = way.cost === 'buzz' && !!result.buzzBusy;
    out.outOfTune = Math.abs(way.cents) > OUT_OF_TUNE;
    out.liteForTune = way.liteForTune;
    return out;
  }

  // The three starting waves, `n` points each (256 at first), drawn as the
  // chip plays them, so each start is its own way exactly: a square (the
  // tone), a sawtooth falling as buzz shape 8 runs, and a triangle falling
  // first as shape 10 runs. A buzz moves through the chip's 16 levels, and
  // the levels are steps of loudness, not of height (the engine's own
  // volume curve, chipLevels), so the chip's sawtooth and triangle curve.
  function startWave(kind, n, machine) {
    var size = n || 256;
    var table = A.chipLevels(machine || defaultMachine());
    var level = function (l) { return 2 * table[l] - 1; };
    var out = [];
    for (var i = 0; i < size; i++) {
      var x = i / size;
      if (kind === 'square') out.push(x < 0.5 ? 1 : -1);
      else if (kind === 'sawtooth') out.push(level(15 - Math.floor(x * 16)));
      else if (kind === 'triangle') { var step = Math.floor(x * 32); out.push(level(step < 16 ? 15 - step : step - 16)); }
      else throw new RangeError('draw a wave: no start called ' + kind);
    }
    return out;
  }

  A.DRAW = Object.freeze({ SECONDS: SECONDS, LEVEL: LEVEL, OUT_OF_TUNE: OUT_OF_TUNE, HISS_PITCH: HISS_PITCH, WAYS: WAYS });
  A.waveRecording = waveRecording;
  A.drawWave = drawWave;
  A.chooseWay = chooseWay;
  A.startWave = startWave;
})();
