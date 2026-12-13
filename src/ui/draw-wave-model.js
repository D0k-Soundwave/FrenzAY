// SPDX-License-Identifier: GPL-3.0-or-later
// Draw a wave, the model (SND-025, SND-032, docs/design/draw-a-wave.md
// sections 6 to 9). Pure: no page. A drawn wave is a plain object (the
// "draft"): the way the tone is made (one of the chip's real choices), and
// the strips that say how the sound changes over its length, one value a
// frame, every value one the chip has. `compile` turns it into an ordinary
// song sound (docs/specs/one-shot-buzz-spec.md) that passes
// core.soundErrors, so what the screen plays is what the planner plays.
//
// Figures: LEVELS 16 [P: the AY's volume steps]; YM_STEPS 32 [P: the
// YM2149's envelope steps]; FRAMES 40 [A: 0.80 s at 50 frames a second, the
// length the boards show]; MOST_FRAMES 150 [A: 3 s at 50 a second]; HISS 31
// [P: the noise period register, 5 bits]; PITCH 12 [A: an octave either way
// is more than a sound's pitch strip needs]; BELL 2.2 [boards: 13.6
// semitones below]; METAL 3.5 [A: set by listening, not yet chosen].
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  var core = App.core;

  var LEVELS = 16;
  var YM_STEPS = 32;
  var FRAMES = 40;
  var LEAST_FRAMES = 2;
  var MOST_FRAMES = 150;
  var HISS = 31;
  var HISS_DEFAULT = 12;
  var PITCH = 12;
  var BELL = 2.2;
  var METAL = 3.5;
  var FAR = 50;                  // a copy this close or less is "far": no steady tone comes close [A: half]
  var BEAT = { steady: 0, slow: 1, fast: 2 };   // buzz periods of detune [A: the finest the chip makes]

  // The chip's real choices for the tone, in the order of the boards. group
  // is the heading; page is steady or more; shape the buzz code the planner
  // writes (the cards store 9, 4, 11 and 13: one-shot-buzz-spec 2.2).
  var WAYS = [
    { id: 'square', group: 'plain', page: 'steady', tone: true },
    { id: 'saw-down', group: 'buzz', page: 'steady', shape: 8 },
    { id: 'saw-up', group: 'buzz', page: 'steady', shape: 12 },
    { id: 'triangle', group: 'buzz', page: 'steady', shape: 10 },
    { id: 'saw-down+tone', group: 'both', page: 'steady', shape: 8, tone: true },
    { id: 'saw-up+tone', group: 'both', page: 'steady', shape: 12, tone: true },
    { id: 'triangle+tone', group: 'both', page: 'steady', shape: 10, tone: true },
    { id: 'octave', group: 'below', page: 'steady', shape: 8, tone: true, ratio: 2 },
    { id: 'fifth', group: 'below', page: 'steady', shape: 8, tone: true, ratio: 1.5 },
    { id: 'tone+hiss', group: 'hiss', page: 'steady', tone: true, hiss: true },
    { id: 'hiss', group: 'hiss', page: 'steady', hiss: true },
    { id: 'saw-down+hiss', group: 'hiss', page: 'steady', shape: 8, hiss: true },
    { id: 'saw-up+hiss', group: 'hiss', page: 'steady', shape: 12, hiss: true },
    { id: 'triangle+hiss', group: 'hiss', page: 'steady', shape: 10, hiss: true },
    { id: 'once-fall', group: 'once', page: 'more', shape: 9, once: true },
    { id: 'once-rise-silent', group: 'once', page: 'more', shape: 4, once: true },
    { id: 'once-rise-hold', group: 'once', page: 'more', shape: 13, once: true },
    { id: 'once-fall-loud', group: 'once', page: 'more', shape: 11, once: true },
    { id: 'slow-triangle', group: 'slow', page: 'more', shape: 10, tone: true, slow: true },
    { id: 'slow-swell', group: 'slow', page: 'more', shape: 12, tone: true, slow: true },
    { id: 'level', group: 'level', page: 'more', level: true }
  ];
  var GROUPS = { steady: ['plain', 'buzz', 'both', 'below', 'hiss'], more: ['once', 'slow', 'level'] };
  var SHAPES = ['pluck', 'swell', 'fade', 'wobble', 'fall', 'drum'];
  var SITS = { note: 1, octave: 2, fifth: 1.5, bell: BELL, metal: METAL };
  var SLOW_SECONDS = { slow: 1, medium: 0.5, fast: 0.25 };   // How fast: a whole rise and fall [A]
  var STRIPS = ['loud', 'pitch', 'hiss', 'square', 'buzz'];

  function way(id) {
    for (var i = 0; i < WAYS.length; i++) if (WAYS[i].id === id) return WAYS[i];
    return null;
  }
  function repeating(w) { return !!(w && w.shape !== undefined && !w.once && !w.slow); }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function fill(n, v) { var a = []; for (var i = 0; i < n; i++) a.push(typeof v === 'function' ? v(i) : v); return a; }
  function copy(d) { return JSON.parse(JSON.stringify(d)); }

  function blank(options) {
    var o = options || {};
    var frames = o.frames || FRAMES;
    var d = {
      v: 1, mode: 'pick', page: 'steady', way: 'square', across: 16, cycle: null, blocks: null,
      frames: frames, hold: true, loopFrom: Math.floor(frames / 2),
      loud: fill(frames, LEVELS - 1), pitch: fill(frames, 0), hiss: fill(frames, 0), square: fill(frames, 1), squareStrip: false,
      ratio: 1, free: false, beat: 'steady', sweep: 0, until: null,
      seconds: 0.3, strikeAgain: false, restarts: [], slow: 0.5, plays: false
    };
    return d;
  }

  // ---- the strips: what each holds, its blocks and its range
  function stripRange(strip) {
    return { loud: [0, LEVELS - 1], pitch: [-PITCH, PITCH], hiss: [0, HISS], square: [0, 1], buzz: [0, 24] }[strip];
  }
  // How many rows a strip is drawn with.
  function stripRows(strip) { var r = stripRange(strip); return r[1] - r[0] + 1; }
  function setStrip(d, strip, frame, value) {
    var a = strip === 'buzz' ? null : d[strip];
    var r = stripRange(strip);
    if (strip === 'buzz') { d.ratio = Math.pow(2, clamp(Math.round(value * 10) / 10, 0, 24) / 12); d.free = [1, 2, 1.5].indexOf(d.ratio) === -1; return d; }
    if (frame < 0 || frame >= d.frames) return d;
    a[frame] = clamp(Math.round(value), r[0], r[1]);
    return d;
  }
  // A straight run of blocks between two frames, every frame taking the
  // nearest value the chip has (the straight-line helper).
  function line(d, strip, f0, v0, f1, v1) {
    if (f1 < f0) { var tf = f0; f0 = f1; f1 = tf; var tv = v0; v0 = v1; v1 = tv; }
    for (var f = Math.max(0, f0); f <= Math.min(d.frames - 1, f1); f++) {
      setStrip(d, strip, f, f1 === f0 ? v1 : v0 + (v1 - v0) * (f - f0) / (f1 - f0));
    }
    return d;
  }
  function sitsOf(d) {
    var found = null;
    Object.keys(SITS).forEach(function (k) { if (SITS[k] === d.ratio && (k === 'note' || k === 'octave' || k === 'fifth' || d.free)) found = k; });
    return found || 'free';
  }
  function setSits(d, id) { d.ratio = SITS[id]; d.free = id === 'bell' || id === 'metal'; return d; }
  function semitonesBelow(d) { return Math.round(12 * Math.log(d.ratio) / Math.LN2 * 10) / 10; }
  function setBeat(d, b) { d.beat = b; return d; }

  // Resize every strip to a new length: a longer sound repeats its last
  // block, a shorter one cuts. Restarts past the end go.
  function setFrames(d, n) {
    n = clamp(Math.round(n), LEAST_FRAMES, MOST_FRAMES);
    ['loud', 'pitch', 'hiss', 'square'].forEach(function (k) {
      var a = d[k];
      if (n < a.length) a.length = n; else while (a.length < n) a.push(a[a.length - 1]);
    });
    d.frames = n;
    d.restarts = d.restarts.filter(function (r) { return r.at < n; });
    d.loopFrom = Math.min(d.loopFrom, n - 1);
    if (d.until !== null) d.until = Math.min(d.until, n);
    return d;
  }

  // ---- ready-made shapes
  function preset(d, id) {
    var n = d.frames;
    var h = function (i, from, to, over) { return Math.round(from + (to - from) * Math.min(1, i / Math.max(1, over))); };
    d.pitch = fill(n, 0); d.hiss = fill(n, 0); d.square = fill(n, 1); d.squareStrip = false;
    if (id === 'pluck') {
      d.loud = fill(n, function (i) { return h(i, 15, 2, Math.round(n / 2)); });
      d.pitch[0] = 12; d.pitch[1] = 12;
      d.hiss[0] = 8; d.hiss[1] = 8;
    } else if (id === 'swell') {
      d.loud = fill(n, function (i) { return h(i, 2, 15, Math.round(n * 0.6)); });
    } else if (id === 'fade') {
      d.loud = fill(n, function (i) { return h(i, 15, 0, n - 1); });
    } else if (id === 'wobble') {
      d.loud = fill(n, function (i) { return Math.round(11.5 + 3.5 * Math.cos(i * Math.PI / 4)); });
    } else if (id === 'fall') {
      d.loud = fill(n, function (i) { return h(i, 15, 9, n - 1); });
      d.pitch = fill(n, function (i) { return h(i, 0, -12, n - 1); });
    } else if (id === 'drum') {
      d.loud = fill(n, function (i) { return h(i, 15, 0, Math.min(n - 1, 14)); });
      d.hiss[0] = 20; d.hiss[1] = 20;
      d.square[0] = 0; d.square[1] = 0;
      d.squareStrip = true;
    } else return null;
    return d;
  }

  // ---- the tone
  function setWay(d, id) {
    var w = way(id);
    if (!w) return null;
    d.way = id;
    d.page = w.page;
    if (w.ratio !== undefined) { d.ratio = w.ratio; d.free = false; }
    if (w.hiss && !d.hiss.some(function (v) { return v > 0; })) d.hiss = fill(d.frames, HISS_DEFAULT);
    if (!w.once && d.restarts.length && w.shape === undefined) d.restarts = [];
    return d;
  }
  function wayOf(d) { return way(d.way); }
  // What the loudness strip is for this way: 'volume' (drawn), 'waits' (the
  // buzz is its own loudness), 'ramp' (the buzz that plays once, or a slow
  // buzz: its own shape, shown) or 'level' (the strip is the sound).
  function loudKind(d) {
    var w = wayOf(d);
    if (w.level) return 'level';
    if (w.once || w.slow) return 'ramp';
    if (w.shape !== undefined) return 'waits';
    return 'volume';
  }
  // Which strips the board shows for this draft, in order.
  function stripsOf(d) {
    var w = wayOf(d);
    var out = ['loud', 'pitch'];
    if (w.tone && (d.squareStrip || d.square.some(function (v) { return !v; }) || w.shape !== undefined)) out.push('square');
    out.push('hiss');
    if (repeating(w)) out.push('buzz');
    return out;
  }
  function squareShown(d) { return stripsOf(d).indexOf('square') !== -1; }

  // ---- the buzz that plays once, and the slow buzz, as levels a frame
  // steps: 16 on an AY, 32 on a YM (draw-a-wave.md section 8). Returns 0 to
  // 1 for each frame of the sound (the mean of the frame's start and end).
  function rampOf(d, fps, steps) {
    var w = wayOf(d);
    var n = d.frames;
    if (!(w.once || w.slow)) return null;
    var out = [];
    var marks = d.restarts.map(function (r) { return { at: r.at, shape: r.shape }; });
    var shapeAt = function (f) { var s = w.shape; marks.forEach(function (m) { if (m.at <= f && m.shape !== undefined) s = m.shape; }); return s; };
    var startOf = function (f) { var s = 0; marks.forEach(function (m) { if (m.at <= f) s = m.at; }); return s; };
    var cycle = w.slow ? d.slow : d.seconds;
    var q = function (x) { return Math.floor(clamp(x, 0, 0.999999) * steps) / (steps - 1); };
    var at = function (t, shape) {
      if (w.slow) {
        var x = (t / cycle) % 1;
        if (shape === 10 || shape === 14) return x < 0.5 ? q(1 - 2 * x) : q(2 * x - 1);
        return shape === 12 ? q(x) : q(1 - x);
      }
      var x1 = t / cycle;
      var fall = shape === 9 || shape === 11 || (shape >= 0 && shape <= 3);
      var holds = shape === 13 || shape === 11;
      if (x1 >= 1) return holds ? 1 : 0;
      return fall ? q(1 - x1) : q(x1);
    };
    for (var f = 0; f < n; f++) {
      var s = shapeAt(f);
      var from = startOf(f);
      var a = at((f - from) / fps, s);
      var b = at((f + 1 - from) / fps - 1e-9, s);
      out.push((a + b) / 2);
    }
    return out;
  }

  // ---- the sound: an ordinary song sound the planner plays
  function hex(v) { return v.toString(16).toUpperCase(); }
  function volumeOf(d) {
    var s = d.loud.map(hex);
    var at = d.hold ? d.frames - 1 : clamp(d.loopFrom, 0, d.frames - 1);
    return s.slice(0, at).join('') + '|' + s.slice(at).join('');
  }
  function pitchOf(d) {
    var last = -1;
    d.pitch.forEach(function (v, i) { if (v !== 0) last = i; });
    if (last < 0) return null;
    return d.pitch.slice(0, Math.min(d.frames, last + 2));
  }
  function framesWhere(a, test) { var out = []; a.forEach(function (v, i) { if (test(v)) out.push(i); }); return out; }
  // The sound's own plain tone: its levels, pitch and hiss, with no buzz.
  function plain(d, vol) {
    var s = { volume: vol };
    var p = pitchOf(d);
    if (p) s.pitch = p;
    var on = framesWhere(d.hiss, function (v) { return v > 0; });
    if (on.length) {
      var period = function (v) { return clamp(HISS + 1 - v, 1, HISS); };
      var base = period(d.hiss[on[0]]);
      s.noise = on.length === d.frames ? { period: base, all: true } : { period: base, frames: on };
      var offs = d.hiss.map(function (v) { return v > 0 ? { by: clamp(period(v) - base, -16, 15) } : { by: 0 }; });
      if (offs.some(function (o) { return o.by !== 0; })) s.noiseBuzzOffsets = offs;
    }
    return s;
  }
  function compile(d, options) {
    var o = options || {};
    var w = wayOf(d);
    var vol = volumeOf(d);
    var s = plain(d, vol);
    var offFrames = framesWhere(d.square, function (v) { return !v; });
    if (w.level) { s.levelOnly = { all: true }; delete s.pitch; }
    else if (w.shape === undefined) {
      if (!w.tone) s.toneOff = { all: true };
      else if (offFrames.length) s.toneOff = offFrames.length === d.frames ? { all: true } : { frames: offFrames };
    } else {
      var b = { shape: w.shape };
      if (w.once) {
        b.seconds = d.seconds;
        if (d.strikeAgain) b.strikeAgain = true;
      } else if (w.slow) {
        b.seconds = d.slow;
        b.tone = true;
      } else {
        if (w.tone) b.tone = true;
        if (d.ratio !== 1) b.ratio = d.ratio;
        if (d.free) b.free = true;
        if (BEAT[d.beat]) { b.detune = BEAT[d.beat]; b.free = true; }
        if (d.sweep) b.sweep = Math.round((Math.pow(2, d.sweep / 12) - 1) * 100) / 100;
        if (d.until !== null) b.until = d.until;
      }
      if (d.restarts.length) {
        b.restarts = d.restarts.map(function (r) { var x = { at: r.at }; if (r.shape !== undefined) x.shape = r.shape; return x; });
      }
      if (b.tone && offFrames.length) b.toneOff = offFrames.length === d.frames ? { all: true } : { frames: offFrames };
      s.buzz = b;
      s.lite = plain(d, vol);
      if (!w.tone && !w.slow && !w.once) { delete s.lite.toneOff; }
    }
    return s;
  }
  function errorsOf(d) { return core.soundErrors(compile(d)); }

  // ---- a drawn cycle (Blocks, Line) settles into a way
  // The ids the analysis gives -> this table's ids.
  function wayFromAnalysis(id) {
    if (id === 'tone') return 'square';
    if (id === 'triangle-rising') return 'triangle';
    if (id === 'triangle-rising+tone') return 'triangle+tone';
    return way(id) ? id : null;
  }
  // The columns of a Blocks drawing the chip's copy cannot follow: each
  // column's drawn level against the chip's cycle, in the chip's own levels.
  function cannotFollow(drawn, copy) {
    var out = [];
    drawn.forEach(function (l, c) { if (Math.abs(l - copy[c]) > 0) out.push(c); });
    return out;
  }
  function isFar(closeness) { return closeness <= FAR; }

  // ---- restarts
  function addRestart(d) {
    var n = d.frames;
    var last = d.restarts.length ? d.restarts[d.restarts.length - 1].at : null;
    var at;
    if (last === null) at = Math.round(n * 0.35);
    else if (last + 12 < n - 1) at = last + 12;
    else {
      var pts = [0].concat(d.restarts.map(function (r) { return r.at; }), [n]);
      var gap = 0;
      at = -1;
      for (var i = 0; i + 1 < pts.length; i++) if (pts[i + 1] - pts[i] > gap) { gap = pts[i + 1] - pts[i]; at = pts[i] + Math.floor(gap / 2); }
    }
    if (at <= 0 || at >= n || d.restarts.some(function (r) { return r.at === at; })) return null;
    d.restarts.push({ at: at });
    d.restarts.sort(function (a, b) { return a.at - b.at; });
    return at;
  }
  function moveRestart(d, index, at) {
    var r = d.restarts[index];
    if (!r) return false;
    var lo = index > 0 ? d.restarts[index - 1].at + 1 : 1;
    var hi = index < d.restarts.length - 1 ? d.restarts[index + 1].at - 1 : d.frames - 1;
    r.at = clamp(Math.round(at), lo, hi);
    return true;
  }
  function removeRestart(d, index) { return d.restarts.splice(index, 1).length === 1; }

  // ---- the shape of the picture on a YM (32 steps) or an AY (16)
  function stepsOf(chip) { return String(chip).toUpperCase() === 'YM' ? YM_STEPS : LEVELS; }
  function seconds(d, fps) { return d.frames / fps; }

  // ---- copy and paste of the whole drawn wave (EDT-026: the cycle and the
  // strips; never a part)
  var MARK = 'drawn-wave';
  function exportDrawn(d, name) { return { kind: MARK, version: 1, name: name || '', draft: copy(d) }; }
  function importDrawn(p) {
    if (!p || p.kind !== MARK || p.version !== 1 || !p.draft || typeof p.draft !== 'object') return null;
    var x = p.draft;
    var base = blank({ frames: Number.isInteger(x.frames) ? clamp(x.frames, LEAST_FRAMES, MOST_FRAMES) : FRAMES });
    if (!way(x.way)) return null;
    var out = copy(base);
    Object.keys(base).forEach(function (k) { if (x[k] !== undefined && typeof x[k] === typeof base[k] && Array.isArray(x[k]) === Array.isArray(base[k])) out[k] = copy(x[k]); });
    out.until = x.until === null || Number.isInteger(x.until) ? x.until : null;
    out.cycle = Array.isArray(x.cycle) ? x.cycle.slice() : null;
    out.blocks = Array.isArray(x.blocks) ? x.blocks.slice() : null;
    ['loud', 'pitch', 'hiss', 'square'].forEach(function (k) {
      var r = stripRange(k);
      if (out[k].length !== out.frames) out[k] = fill(out.frames, function (i) { return out[k][Math.min(i, out[k].length - 1)] || 0; });
      out[k] = out[k].map(function (v) { return clamp(Math.round(Number(v)) || 0, r[0], r[1]); });
    });
    out.restarts = (Array.isArray(x.restarts) ? x.restarts : []).filter(function (r) { return r && Number.isInteger(r.at) && r.at > 0 && r.at < out.frames; });
    return errorsOf(out).length ? null : out;
  }

  ui.drawWaveModel = {
    LEVELS: LEVELS, YM_STEPS: YM_STEPS, FRAMES: FRAMES, MOST_FRAMES: MOST_FRAMES, LEAST_FRAMES: LEAST_FRAMES, HISS: HISS, PITCH: PITCH, FAR: FAR,
    WAYS: WAYS, GROUPS: GROUPS, SHAPES: SHAPES, SITS: SITS, SLOW_SECONDS: SLOW_SECONDS, STRIPS: STRIPS, BEAT: BEAT,
    way: way, wayOf: wayOf, repeating: repeating, blank: blank, copy: copy,
    stripRange: stripRange, stripRows: stripRows, setStrip: setStrip, line: line, setFrames: setFrames, preset: preset,
    setWay: setWay, loudKind: loudKind, stripsOf: stripsOf, squareShown: squareShown, rampOf: rampOf,
    sitsOf: sitsOf, setSits: setSits, semitonesBelow: semitonesBelow, setBeat: setBeat,
    volumeOf: volumeOf, compile: compile, errorsOf: errorsOf,
    wayFromAnalysis: wayFromAnalysis, cannotFollow: cannotFollow, isFar: isFar,
    addRestart: addRestart, moveRestart: moveRestart, removeRestart: removeRestart,
    stepsOf: stepsOf, seconds: seconds, exportDrawn: exportDrawn, importDrawn: importDrawn
  };
})();
