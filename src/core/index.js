// SPDX-License-Identifier: GPL-3.0-or-later
// Song model, tuning, volume curves, clocks and the sequencer. Pure: no
// page, no sound output, so it also runs in the test runner. The one paced
// clock below is handed the window it runs in.
// Files in this folder attach their public functions to App.core.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var core = App.core = App.core || {};
  // Work written as a generator that yields between steps: runs it straight
  // through and gives its result. Imports and the loudness balance use it;
  // the paced runner (core.runPaced) hands the page back between steps.
  // Straight through means no time is up (core.pacedDue) while it runs.
  core.runSteps = function (steps) {
    var outer = due;
    due = null;
    try {
      var r = steps.next();
      while (!r.done) r = steps.next();
      return r.value;
    } finally { due = outer; }
  };
  // The paced run's time (core.runPaced): the clock and the time its
  // present chunk of work ends, or null where nothing is paced.
  var due = null;
  // Whether the paced run's chunk of work is used up (UIX-023): a long
  // step (the sequencer's positions, a packer's blocks) asks it between its
  // parts and yields where it is, so that no step runs on past its time, on
  // a slow computer as on a fast one. False outside a paced run.
  core.pacedDue = function () { return due !== null && due.clock.now() >= due.until; };
  // The same, looking one part ahead: also true where the part just done,
  // done once more, would run past the time (the time since `since` where
  // it is given, else since the last ask in this chunk, or since the chunk
  // began). For a step whose parts are long (the sequencer's positions),
  // so it hands back before its time is passed rather than just after it;
  // the paced runner asks it after each step, with the step's start. False
  // outside a paced run.
  core.pacedDueAhead = function (since) {
    if (due === null) return false;
    var now = due.clock.now();
    var part = now - (since !== undefined ? since : due.asked === undefined ? due.from : due.asked);
    due.asked = now;
    return now + part >= due.until;
  };

  // ---- the one paced clock (NFR-011, UIX-023) ----------------------------
  // Every paced job of the tool is timed and handed back by this clock: the
  // builds, the PT3 fit, the imports, Copy a song, the drum grid's room
  // marks (core.runPaced below), the song-wide edit's slices
  // (ui.createSlices) and the rest of a song made while it plays (the
  // transport). Each keeps its own step limit; the clock only tells the
  // time and says when to go on.
  //   core.pacedClock(w) -> { now() -> ms, soon(fn) -> id (fn as the page's
  //     next task: a message to itself, which a browser does not hold back as
  //     it does a timer; a timer where there is no MessageChannel),
  //     idle(fn, within) -> id (fn in idle time, and within ms at the latest
  //     where within is given; a timer where there is no requestIdleCallback),
  //     cancel(id), layout() (lays the page out, as the browser does before
  //     its next paint, so its time can be measured) }
  //     w: the window (this one where none is given).
  core.pacedClock = function (w) {
    w = w || window;
    var p = w.performance;
    var channel = null;
    var queue = [];
    // The next message's work; the channel is closed once none is waiting,
    // so an idle page (or the test runner) holds no port open.
    function onMessage() {
      var job = queue.shift();
      if (!queue.length && channel) { channel.port1.close(); channel = null; }
      if (job && !job.cancelled) job.fn();
    }
    return {
      now: function () { return p && p.now ? p.now() : Date.now(); },
      soon: function (fn) {
        if (typeof w.MessageChannel !== 'function') return { timer: w.setTimeout(fn, 0) };
        var job = { fn: fn, cancelled: false };
        queue.push(job);
        if (!channel) {
          channel = new w.MessageChannel();
          channel.port1.onmessage = onMessage;
        }
        channel.port2.postMessage(0);
        return { soon: job };
      },
      idle: function (fn, within) {
        if (!w.requestIdleCallback) return { timer: w.setTimeout(fn, 0) };
        return { idle: within ? w.requestIdleCallback(fn, { timeout: within }) : w.requestIdleCallback(fn) };
      },
      cancel: function (id) {
        if (!id) return;
        if (id.soon) id.soon.cancelled = true;
        if (id.idle !== undefined && w.cancelIdleCallback) w.cancelIdleCallback(id.idle);
        if (id.timer !== undefined) w.clearTimeout(id.timer);
      },
      layout: function () { if (w.document && w.document.body) w.document.body.getBoundingClientRect(); }
    };
  };

  // ---- work in steps, paced ----------------------------------------------
  // A long piece of work written as a generator that yields between its
  // steps (a frame, a bin, a note, a packing way), and may yield a word
  // naming the stage it has reached. core.runSteps goes straight through;
  // core.runPaced works for up to chunkMs, then hands control back to the
  // page (the clock's soon), so the page repaints and hears a press, and
  // asks stop() whether to go on. It hands back where the next step, as
  // long as the one just done, would reach the chunk's end
  // (core.pacedDueAhead), so a chunk is not passed by a last slow step;
  // the first step of a chunk always runs.
  // A step may yield { threads: { work, jobs } }: renders to be done side by
  // side in render threads (src/engine/threads.js). runPaced has them done
  // there and sends the results back into the steps; where no thread will
  // start, or the threads are not loaded, and always in runSteps, it sends
  // nothing back and the steps do the work themselves.
  //   PACED_CHUNK_MS 50 [A]: a twentieth of a second of work between repaints.
  var PACED_CHUNK_MS = 50;
  // options: { progress(word), stop() -> true to stop, chunkMs (this job's
  //   step limit), clock (core.pacedClock's kind; this window's where none),
  //   window (where render threads start; for tests) }
  // -> a Promise of the work's result, or of core.STOPPED where stop() said so.
  var STOPPED = Object.freeze({ stopped: true });
  function runPaced(steps, options) {
    var o = options || {};
    var chunk = o.chunkMs > 0 ? o.chunkMs : PACED_CHUNK_MS;
    var clock = o.clock || core.pacedClock();
    return new Promise(function (resolve, reject) {
      var ended = false;
      var done = function (fn, v) { ended = true; fn(v); };
      var later = function () { clock.soon(step); };
      var back;
      function step() {
        if (ended) return;
        try {
          if (o.stop && o.stop()) { done(resolve, STOPPED); return; }
          var from = clock.now();
          var until = from + chunk;
          var outer = due;
          due = { clock: clock, until: until, from: from };
          try {
            var began = from;
            var ahead;
            do {
              var r = steps.next(back);
              back = undefined;
              if (r.done) { done(resolve, r.value); return; }
              if (typeof r.value === 'string' && o.progress) o.progress(r.value);
              if (r.value && r.value.threads && inThreads(r.value.threads)) return;
              ahead = core.pacedDueAhead(began);
              began = due.asked;
            } while (!ahead);
          } finally { due = outer; }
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
      later();
    });
  }
  core.runPaced = runPaced;
  core.STOPPED = STOPPED;
  core.PACED_CHUNK_MS = PACED_CHUNK_MS;
})();
