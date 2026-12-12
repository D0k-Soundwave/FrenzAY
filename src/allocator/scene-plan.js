// SPDX-License-Identifier: GPL-3.0-or-later
// The scene's features in the planner (SND-028; scene-features spec 2 and
// 3, pt3-spec sections 6 and 7), loaded on first use with the features
// group (ruled 9 December 2026): only a plan whose parts use them calls
// these, through the planner (planner.js), which hands over its own
// helpers. On App.allocator.scenePlan:
//   runningAt(s, a, from, frameOf, noiseOf) -> the running totals at age a
//   portaState(ctx, p, i, noteBefore, periodOf) -> note i's glide, or null
//   portaAt(ctx, p, i, a, noteBefore, periodOf) -> { note, amount } or null
//   songWideOf(ctx) -> base noise and buzz slides, or null
//   songWideFrame(w, made, h, slide, ended) -> the buzz slide after frame h
//   restartFeatures(ctx, a, wayOf) -> the features a restart changes
//   lostGlides(ctx) -> names each first note whose glide has no note before
'use strict';
(function () {
  var App = window.App = window.App || {};
  var allocator = App.allocator = App.allocator || {};
  var has = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };

  // The running totals at age a of a note (SND-028; pt3-spec 7 steps 1 and
  // 3), both 0 when the note starts: `volume`, the volume slide's offset
  // after this frame's mark, held to -15 to +15 at every step; `tone`, this
  // frame's tone offset plus the running total before it (which becomes
  // the total where the frame accumulates). They depend on the age alone,
  // so they are worked out once a sound, as far as asked.
  // `noise` and `buzz` (job 3): the frame's noise or buzz offset with its
  // own running total, the noise's on a frame whose noise is on, else the
  // buzz's (pt3-spec 7 step 5). `from` (a note's soundFrom): the note
  // plays the line from that frame, its totals from 0 (kept apart).
  function runningAt(s, a, from, frameOf, noiseOf) {
    var f0 = from || 0;
    var runs = s.running || (s.running = {});
    var r = runs[f0] || (runs[f0] = { volume: [], tone: [], noise: [], buzz: [], total: 0, noiseTotal: 0, buzzTotal: 0 });
    for (var k = r.volume.length; k <= a; k++) {
      var i = frameOf(s, k + f0);
      var v = k ? r.volume[k - 1] : 0;
      if (s.volumeSlide) v = Math.max(-15, Math.min(15, v + s.volumeSlide[i]));
      r.volume.push(v);
      var t = s.toneOffsets ? s.toneOffsets[i] : null;
      var sum = t ? t.by + r.total : 0;
      if (t && t.accumulates) r.total = sum;
      r.tone.push(sum);
      var o = s.noiseBuzzOffsets ? s.noiseBuzzOffsets[i] : null;
      if (!o) { r.noise.push(0); r.buzz.push(0); continue; }
      if (noiseOf(s, k + f0) !== null) {
        var ns = o.by + r.noiseTotal;
        if (o.accumulates) r.noiseTotal = ns;
        r.noise.push(ns);
        r.buzz.push(0);
      } else {
        var bs = o.by + r.buzzTotal;
        if (o.accumulates) r.buzzTotal = bs;
        r.buzz.push(bs);
        r.noise.push(0);
      }
    }
    return { volume: r.volume[a], tone: r.tone[a], noise: r.noise[a], buzz: r.buzz[a] };
  }

  // The portamento in period steps (SND-028; pt3-spec 6 and 7 step 2, as
  // our sequencer plays version 6): note i of part p glides from the note
  // the channel plays when it starts (the note before, or, where that one's
  // own glide has not arrived, the note that glide started from) towards
  // its own, starting from the slide the note before has left (its tone
  // slide, or its unfinished glide's amount), `step` every `delay` frames,
  // and stops on the note on the step that reaches or passes it. The
  // distance is between the two notes' table periods. The first note of a
  // block has no note before: it plays its own note (listed as lost).
  // -> null, or { origin, target, amount0, step, delay, arrive }: `arrive`
  // the number of steps that reach the note.
  function portaState(ctx, p, i, noteBefore, periodOf) {
    p.porta = p.porta || {};
    if (has(p.porta, i)) return p.porta[i];
    var n = p.notes[i];
    var x = null;
    var prev = i > 0 ? noteBefore(ctx, p, i - 1) : p.before;
    if (n.portamento && prev) {
      var age = n.on - prev.on;
      var from = prev.note;
      var left = 0;
      var ps = prev.porta;
      if (ps) {
        var k = Math.floor(age / ps.delay);
        if (k < ps.arrive) { from = ps.origin; left = ps.amount0 + k * ps.step; }
      } else if (prev.toneSlide) {
        left = prev.toneSlide.step * Math.floor(age / prev.toneSlide.delay);
      }
      var distance = periodOf(ctx, n.note, 0) - periodOf(ctx, from, 0);
      var step = distance - left < 0 ? -n.portamento.step : n.portamento.step;
      var arrive = Math.max(1, Math.ceil((distance - left) / step));
      x = { origin: from, target: n.note, amount0: left, step: step, delay: n.portamento.delay, arrive: arrive };
    }
    p.porta[i] = x;
    return x;
  }
  // The note the channel plays and the amount slid at age `a` of note i's
  // glide: on its own note, nothing slid, once it has arrived.
  function portaAt(ctx, p, i, a, noteBefore, periodOf) {
    var x = portaState(ctx, p, i, noteBefore, periodOf);
    if (!x) return null;
    var k = Math.floor(a / x.delay);
    return k >= x.arrive ? { note: x.target, amount: 0 } : { note: x.origin, amount: x.amount0 + k * x.step };
  }

  // Base noise and the buzz slide (SND-028; pt3-spec 5, 6 and 7 step 3),
  // song-wide, from the Tune's, the Chords' and the Bass's notes (an Echo
  // copy has neither): -> null where no note has one, else { base (the
  // base noise period each frame: 0 from the block's start, as PT3 starts
  // each pattern, then each note's from its first frame; of two on one
  // frame the Bass's, then the Chords'), slides ({ frame: { delay, step } }) }.
  function songWideOf(ctx) {
    var base = null;
    var slides = null;
    [ctx.tune, ctx.chords, ctx.bass].forEach(function (p) {
      if (!p) return;
      (p.role === 'chords' ? p.chords : p.notes).forEach(function (n) {
        if (n.baseNoise !== null && n.baseNoise !== undefined && n.on < ctx.length) (base = base || []).push({ on: n.on, value: n.baseNoise });
        if (n.buzzSlide && n.on < ctx.length) (slides = slides || {})[n.on] = { delay: n.buzzSlide.delay, step: n.buzzSlide.step, part: p.role, note: n.index, off: n.off };
      });
    });
    if (!base && !slides) return null;
    var per = null;
    if (base) {
      per = new Uint8Array(ctx.length);
      // Later starts win (a stable sort keeps the Tune, the Chords, then
      // the Bass on one frame, so the Bass's is the one kept).
      base.sort(function (x, y) { return x.on - y.on; }).forEach(function (x) { for (var f = x.on; f < ctx.length; f++) per[f] = x.value; });
    }
    return { base: per, slides: slides };
  }
  // One frame's registers with base noise and the buzz slide: the base
  // added to the noise period where a channel has the noise on (a frame
  // without keeps the last, as before); the slide's amount added to the
  // buzz period on frames with a buzz, from the note that starts it (0 on
  // its first frame, `step` more every `delay` frames), until a buzz shape
  // is written again on a later frame (PT3's envelope command clears it) or
  // another starts. -> the slide as it stands after the frame, or null.
  // A slide ended while its note still sounds by another part's buzz shape
  // (a buzz starting, or changing hands) is pushed onto `ended` (job 4).
  function songWideFrame(w, made, h, slide, ended) {
    var r = made.r;
    if (w.base && w.base[h] && (r[7] & 0x38) !== 0x38) r[6] = (r[6] + w.base[h]) & 0x1f;
    var started = w.slides && has(w.slides, h);
    if (started) slide = { delay: w.slides[h].delay, step: w.slides[h].step, counter: w.slides[h].delay, amount: 0, from: w.slides[h] };
    else if (slide && r[13] !== 0xFF) {
      var by = made.env ? made.env.role : null;
      if (h < slide.from.off && by && by !== slide.from.part) ended.push({ part: slide.from.part, what: 'lost', feature: 'buzzSlide', note: slide.from.note, frame: h, to: by, why: 'buzz-written' });
      slide = null;
    }
    if (!slide) return null;
    if (made.env) {
      var period = ((r[11] | (r[12] << 8)) + slide.amount) & 0xffff;
      r[11] = period & 0xFF;
      r[12] = period >> 8;
    }
    slide.counter -= 1;
    if (slide.counter === 0) { slide.counter = slide.delay; slide.amount += slide.step; }
    return slide;
  }

  // The scene's features of the note an ask plays that change when the
  // note starts again after taking turns (a new note line in PT3): its tone
  // slide (the note's own, else its sound's way's, wayOf the planner's)
  // starts again from 0; its portamento is not played.
  // -> { again: [...], lost: [...] }
  function restartFeatures(ctx, a, wayOf) {
    var out = { again: [], lost: [] };
    var key = a.key || '';
    var colon = key.indexOf(':');
    if (colon < 0) return out;
    var p = ctx[key.slice(0, colon)];
    var index = Number(key.slice(colon + 1));
    var list = p ? (p.role === 'chords' ? p.chords : p.notes) : null;
    var n = list ? list.filter(function (x) { return x.index === index; })[0] : null;
    if (!n) return out;
    var way = wayOf(p.sound, a.note === undefined ? n.note : a.note);
    if (n.portamento) out.lost.push('portamento');
    else if (n.onOff) out.again.push('onOff');
    else if (n.toneSlide || way.toneSlide) out.again.push('toneSlide');
    return out;
  }

  // Each Tune, Bass or Echo note whose portamento has no note before it in
  // the block, named in the plan's report: { part, what: 'lost', feature:
  // 'portamento', note, why: 'no-note-before' }.
  function lostGlides(ctx) {
    [ctx.tune, ctx.bass, ctx.echo].forEach(function (p) {
      if (p && p.notes.length && p.notes[0].portamento && !p.before) ctx.decisions.push({ part: p.role, what: 'lost', feature: 'portamento', note: p.notes[0].index, why: 'no-note-before' });
    });
  }

  allocator.scenePlan = {
    runningAt: runningAt,
    portaState: portaState,
    portaAt: portaAt,
    songWideOf: songWideOf,
    songWideFrame: songWideFrame,
    restartFeatures: restartFeatures,
    lostGlides: lostGlides
  };
  var core = App.core = App.core || {};
  (core.featureFiles = core.featureFiles || {}).scenePlan = true;
})();
