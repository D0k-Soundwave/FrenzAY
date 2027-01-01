// SPDX-License-Identifier: GPL-3.0-or-later
// Render threads: long sound work (the import's loudness balance, WAV and
// stems) done in background threads, so it takes less time on a processor
// with several cores and the page is never held while it runs (ENG-007,
// OPT-003, FMT-027).
//
// A thread is started from text this app already holds, as the audio thread
// is (player.js): the chip code (App.engine.chipCodeText) and the piece of
// work, first from a Blob address and, where the browser refuses that, from
// a data address. Nothing is loaded from a file, so it works from a folder
// as from a web page (PLT-014). The work is written as text that stands
// alone, and the page runs the same function itself where no thread will
// start, so what a thread gives is what the page would have made.
//
//   threadText(work) -> the thread's text
//     work: the text of an expression giving function (made, job), where
//     made is the chip code's answer (FrameMixer and the rest) and job one
//     job; it gives the result, or a generator whose return is the result
//     (paced work, run straight through in a thread). Typed lists in the
//     result are handed over, not copied.
//   runInThreads(work, jobs, options) -> a Promise of the results in the
//     order of the jobs; or null where no thread would start (the caller
//     does the work in the page instead); or STOPPED_IN_THREADS where
//     options.stop() said so. Rejects with the message of a job that threw.
//     options: { stop() -> true to stop, window (for tests) }
//   threadInfo() -> { method: 'blob' or 'data', threads, jobs } for the last
//     work run in threads, or null
//
// Loaded on first use, with the groups that render: never at start-up.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var engine = App.engine = App.engine || {};

  // How many threads: one fewer than the processor's cores, so one is kept
  // for the page and the audio thread playing; at least one; never more than
  // there are jobs. Where the browser does not say, 2 cores [A: the fewest a
  // phone of the last ten years has].
  var CORES_UNKNOWN = 2;
  // How often stop() is asked while the threads work: as often as the paced
  // runner hands the page back (core.runPaced in src/core/index.js, PACED_CHUNK_MS 50).
  var STOP_MS = 50;
  // How long a thread may take to say it is ready before the page does the
  // work itself. A thread starts in well under a second here [M: see the
  // render-threads browser test, which records it]; ten seconds [A] leaves
  // room for a phone and a busy machine, and a thread that has not started
  // by then is not waited for.
  var START_MS = 10000;

  var STOPPED_IN_THREADS = Object.freeze({ stoppedInThreads: true });
  var last = null;

  // The program each thread runs: the chip code, the work, and a loop that
  // does one job per message and answers with its id.
  function threadText(work) {
    return [
      '"use strict";',
      'var made = ' + engine.chipCodeText + ';',
      'var work = ' + work + ';',
      'function handed(v) {',
      '  var list = [];',
      '  if (v && typeof v === "object") Object.keys(v).forEach(function (k) {',
      '    var x = v[k];',
      '    if (x && ArrayBuffer.isView(x) && list.indexOf(x.buffer) === -1) list.push(x.buffer);',
      '  });',
      '  return list;',
      '}',
      'self.onmessage = function (e) {',
      '  var m = e.data;',
      '  try {',
      '    var v = work(made, m.job);',
      '    if (v && typeof v.next === "function" && typeof v[Symbol.iterator] === "function") {',
      '      var r = v.next();',
      '      while (!r.done) r = v.next();',
      '      v = r.value;',
      '    }',
      '    self.postMessage({ id: m.id, value: v }, handed(v));',
      '  } catch (err) {',
      '    self.postMessage({ id: m.id, error: String(err && err.message || err) });',
      '  }',
      '};',
      'self.postMessage({ ready: true });'
    ].join('\n');
  }

  function toBase64(win, text) { return win.btoa(unescape(encodeURIComponent(text))); }

  // Starts one thread by one route ('blob' or 'data'). -> a Promise of the
  // thread once it says it is ready, or of null where it will not start.
  function startOne(win, text, how) {
    return new Promise(function (resolve) {
      var url = null;
      var worker;
      var settled = false;
      var timer = null;
      function end(value) {
        if (settled) return;
        settled = true;
        if (timer !== null) win.clearTimeout(timer);
        if (url) { try { win.URL.revokeObjectURL(url); } catch { /* already let go */ } }
        if (!value && worker) { try { worker.terminate(); } catch { /* already ended */ } }
        resolve(value);
      }
      try {
        if (how === 'blob') {
          url = win.URL.createObjectURL(new win.Blob([text], { type: 'text/javascript' }));
          worker = new win.Worker(url);
        } else {
          worker = new win.Worker('data:text/javascript;base64,' + toBase64(win, text));
        }
      } catch {
        end(null);
        return;
      }
      worker.onerror = function (e) { if (e && e.preventDefault) e.preventDefault(); end(null); };
      worker.onmessage = function (e) { if (e.data && e.data.ready) end(worker); };
      timer = win.setTimeout(function () { timer = null; end(null); }, START_MS);
    });
  }

  // Starts `count` threads: the first by a Blob address, then a data
  // address; the rest by the route that worked. -> { method, workers } or null.
  function startThreads(win, text, count) {
    return startOne(win, text, 'blob').then(function (w) {
      if (w) return { method: 'blob', first: w };
      return startOne(win, text, 'data').then(function (d) { return d ? { method: 'data', first: d } : null; });
    }).then(function (got) {
      if (!got) return null;
      var more = [];
      for (var i = 1; i < count; i++) more.push(startOne(win, text, got.method));
      return Promise.all(more).then(function (list) {
        return { method: got.method, workers: [got.first].concat(list.filter(Boolean)) };
      });
    });
  }

  function threadCount(win, jobs) {
    var nav = win.navigator;
    var cores = nav && nav.hardwareConcurrency > 0 ? nav.hardwareConcurrency : CORES_UNKNOWN;
    return Math.max(1, Math.min(jobs, cores - 1));
  }

  function runInThreads(work, jobs, options) {
    var o = options || {};
    var win = o.window || window;
    if (!jobs.length) return Promise.resolve([]);
    if (typeof win.Worker !== 'function' || !win.Blob || !win.URL) return Promise.resolve(null);
    if (o.stop && o.stop()) return Promise.resolve(STOPPED_IN_THREADS);
    var text = threadText(work);
    return startThreads(win, text, threadCount(win, jobs.length)).then(function (pool) {
      if (!pool) return null;
      return new Promise(function (resolve, reject) {
        var workers = pool.workers;
        var results = new Array(jobs.length);
        var next = 0;
        var done = 0;
        var finished = false;
        var poll = null;
        last = { method: pool.method, threads: workers.length, jobs: jobs.length };
        function end() {
          finished = true;
          if (poll !== null) { win.clearInterval(poll); poll = null; }
          workers.forEach(function (w) { try { w.terminate(); } catch { /* already ended */ } });
        }
        function give(w) {
          if (finished || next >= jobs.length) return;
          var id = next++;
          w.postMessage({ id: id, job: jobs[id] });
        }
        workers.forEach(function (w) {
          w.onmessage = function (e) {
            if (finished) return;
            var m = e.data;
            if (m.error !== undefined) { end(); reject(new Error(m.error)); return; }
            results[m.id] = m.value;
            done += 1;
            if (done === jobs.length) { end(); resolve(results); return; }
            give(w);
          };
          w.onerror = function (e) {
            if (e && e.preventDefault) e.preventDefault();
            if (finished) return;
            end();
            reject(new Error((e && e.message) || 'a render thread stopped'));
          };
        });
        if (o.stop) {
          poll = win.setInterval(function () {
            if (finished) return;
            var stop;
            try { stop = o.stop(); } catch (e) { end(); reject(e); return; }
            if (stop) { end(); resolve(STOPPED_IN_THREADS); }
          }, STOP_MS);
        }
        workers.forEach(give);
      });
    });
  }

  function threadInfo() { return last ? { method: last.method, threads: last.threads, jobs: last.jobs } : null; }

  engine.threadText = threadText;
  engine.runInThreads = runInThreads;
  engine.threadInfo = threadInfo;
  engine.STOPPED_IN_THREADS = STOPPED_IN_THREADS;
  engine.THREADS = Object.freeze({ coresUnknown: CORES_UNKNOWN, stopMs: STOP_MS, startMs: START_MS });
})();
