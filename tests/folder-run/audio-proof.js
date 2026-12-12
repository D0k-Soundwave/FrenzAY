// SPDX-License-Identifier: GPL-3.0-or-later
// Folder-run proof (roadmap M0.5, PLT-013..016). Opened from a folder
// (file://) or from a web address, this page tries every way of making sound
// and of starting background work, one at a time, and measures what really
// comes out: it does not trust "no error" as proof of sound.
//
// Each sound route plays a 440 Hz tone through an analyser. A route passes
// only if the audio clock ran, the signal is loud enough and its measured
// pitch is 440 Hz.
'use strict';
(function () {
  var TONE_HZ = 440;
  // Pass band for the measured pitch. A route that assumed the wrong sample
  // rate (44,100 against 48,000) would be 8.8% out, about 39 Hz at 440 Hz;
  // counting zero crossings over the 2,048-sample window is good to well
  // under 1 Hz. 5 Hz sits far from both.
  var HZ_TOLERANCE = 5;
  // The tone is generated at 0.25 of full scale; anything under a fifth of
  // that is not the tone.
  var TONE_LEVEL = 0.25;
  var MIN_PEAK = TONE_LEVEL / 5;
  var LISTEN_SECONDS = 0.35;   // how long each route plays before measuring
  var GIVE_UP_MS = 4000;       // a route that has not produced sound by now has failed
  var CHUNK = 1024;            // samples per scheduled buffer: two seams per analyser window

  // The audio-thread code, held as text so that it can be started without
  // reading a file. It makes a sine tone and answers a message, which proves
  // the message port that register frames will travel on.
  var WORKLET_TEXT = [
    "class ProofTone extends AudioWorkletProcessor {",
    "  constructor() {",
    "    super();",
    "    this.phase = 0;",
    "    this.hz = 0;",
    "    this.port.onmessage = (e) => {",
    "      this.hz = e.data.hz;",
    "      this.port.postMessage({ ready: true, sampleRate: sampleRate });",
    "    };",
    "  }",
    "  process(inputs, outputs) {",
    "    const out = outputs[0];",
    "    const step = 2 * Math.PI * this.hz / sampleRate;",
    "    for (let i = 0; i < out[0].length; i++) {",
    "      const v = " + TONE_LEVEL + " * Math.sin(this.phase);",
    "      this.phase += step;",
    "      for (let c = 0; c < out.length; c++) out[c][i] = v;",
    "    }",
    "    return true;",
    "  }",
    "}",
    "registerProcessor('proof-tone', ProofTone);"
  ].join('\n');

  var WORKER_TEXT = "onmessage = function (e) { postMessage({ sum: e.data.a + e.data.b }); };";

  function toBase64(text) { return window.btoa(unescape(encodeURIComponent(text))); }

  function withTimeout(promise, ms, what) {
    return new Promise(function (resolve, reject) {
      var t = setTimeout(function () { reject(new Error(what + ': no answer after ' + ms + ' ms')); }, ms);
      promise.then(function (v) { clearTimeout(t); resolve(v); }, function (e) { clearTimeout(t); reject(e); });
    });
  }

  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  // Measures what is arriving at the analyser: peak level, pitch from zero
  // crossings, and how evenly spaced the crossings are (a click or a gap
  // between scheduled buffers shows up as an uneven spacing).
  function measure(analyser, sampleRate) {
    var data = new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(data);
    var peak = 0;
    var crossings = [];
    for (var i = 0; i < data.length; i++) {
      var a = Math.abs(data[i]);
      if (a > peak) peak = a;
      if (i > 0 && data[i - 1] < 0 && data[i] >= 0) {
        crossings.push(i - 1 + (-data[i - 1]) / (data[i] - data[i - 1]));
      }
    }
    var hz = 0;
    var uneven = 0;
    if (crossings.length >= 3) {
      var span = crossings[crossings.length - 1] - crossings[0];
      var mean = span / (crossings.length - 1);
      hz = sampleRate / mean;
      for (var k = 1; k < crossings.length; k++) {
        uneven = Math.max(uneven, Math.abs((crossings[k] - crossings[k - 1]) - mean));
      }
    }
    return { peak: peak, hz: hz, unevenSamples: uneven };
  }

  // Runs one sound route in its own audio context and measures it.
  function runSoundRoute(connect) {
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return Promise.reject(new Error('this browser has no AudioContext'));
    var ctx = new Ctx();
    var analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    var quiet = ctx.createGain();
    quiet.gain.value = 0.2; // audible, not loud
    analyser.connect(quiet);
    quiet.connect(ctx.destination);
    var started = performance.now();

    var close = function () { try { return ctx.close(); } catch { return Promise.resolve(); } };

    return withTimeout(Promise.resolve()
      .then(function () { return ctx.resume(); })
      .then(function () { return connect(ctx, analyser); })
      .then(function (extra) {
        var startMs = Math.round(performance.now() - started);
        var t0 = ctx.currentTime;
        var poll = function () {
          if (ctx.currentTime - t0 >= LISTEN_SECONDS) return null;
          return wait(25).then(poll);
        };
        return Promise.resolve(poll()).then(function () {
          var m = measure(analyser, ctx.sampleRate);
          var result = {
            startMs: startMs,
            sampleRate: ctx.sampleRate,
            state: ctx.state,
            peak: Math.round(m.peak * 1000) / 1000,
            hz: Math.round(m.hz * 100) / 100,
            unevenSamples: Math.round(m.unevenSamples * 1000) / 1000
          };
          if (extra) for (var k in extra) result[k] = extra[k];
          return result;
        });
      }), GIVE_UP_MS, 'sound')
      .then(function (r) { return close().then(function () { return r; }); },
        function (e) { return close().then(function () { throw e; }); });
  }

  function workletRoute(moduleUrl, revoke) {
    return function (ctx, analyser) {
      if (!ctx.audioWorklet) throw new Error('this browser has no AudioWorklet');
      return ctx.audioWorklet.addModule(moduleUrl).then(function () {
        if (revoke) URL.revokeObjectURL(moduleUrl);
        var node = new AudioWorkletNode(ctx, 'proof-tone', { numberOfInputs: 0, outputChannelCount: [2] });
        node.connect(analyser);
        return new Promise(function (resolve) {
          node.port.onmessage = function (e) { resolve({ port: e.data.ready === true }); };
          node.port.postMessage({ hz: TONE_HZ });
        });
      });
    };
  }

  // Fills a buffer with the tone, carrying the phase on from the last buffer.
  function fillTone(out, state, sampleRate) {
    var step = 2 * Math.PI * TONE_HZ / sampleRate;
    for (var i = 0; i < out.length; i++) {
      out[i] = TONE_LEVEL * Math.sin(state.phase);
      state.phase += step;
    }
  }

  // The start method chosen for the app (see the decision record for M0.5).
  // Loads the audio-thread text into the context: first from a Blob address,
  // and if the browser refuses that (Chrome does when the page was opened
  // from a folder), from a data address. Resolves with the method that
  // worked, or rejects if the browser refused both.
  function loadAudioThread(ctx, text) {
    // "?force=fallback" on the page address pretends the browser refused the
    // audio thread, so the fallback path can be tested in any browser.
    if (/[?&]force=fallback\b/.test(window.location.search)) {
      return Promise.reject(new Error('audio thread refused (forced for this test)'));
    }
    if (!ctx.audioWorklet) return Promise.reject(new Error('this browser has no AudioWorklet'));
    var blobUrl = URL.createObjectURL(new Blob([text], { type: 'text/javascript' }));
    return ctx.audioWorklet.addModule(blobUrl).then(function () {
      URL.revokeObjectURL(blobUrl);
      return 'blob';
    }, function () {
      URL.revokeObjectURL(blobUrl);
      return ctx.audioWorklet.addModule('data:text/javascript;base64,' + toBase64(text))
        .then(function () { return 'data'; });
    });
  }

  // Our own fallback: the tone is made in the page and queued on the audio
  // clock in short buffers, each starting exactly where the last one ends.
  function startBufferQueue(ctx, analyser) {
    var state = { phase: 0 };
    var next = ctx.currentTime + 0.05;
    var horizon = 0.25; // seconds of sound kept queued ahead of the clock
    var live = true;
    var pump = function () {
      if (!live || ctx.state === 'closed') return;
      while (next < ctx.currentTime + horizon) {
        var buf = ctx.createBuffer(1, CHUNK, ctx.sampleRate);
        fillTone(buf.getChannelData(0), state, ctx.sampleRate);
        var src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(analyser);
        src.start(next);
        next += CHUNK / ctx.sampleRate;
      }
      setTimeout(pump, 50);
    };
    pump();
    setTimeout(function () { live = false; }, GIVE_UP_MS);
  }

  var soundRoutes = [
    {
      id: 'app-start',
      title: 'The start method chosen for the app: audio thread from text, else queued buffers',
      run: function () {
        return runSoundRoute(function (ctx, analyser) {
          return loadAudioThread(ctx, WORKLET_TEXT).then(function (method) {
            var node = new AudioWorkletNode(ctx, 'proof-tone', { numberOfInputs: 0, outputChannelCount: [2] });
            node.connect(analyser);
            return new Promise(function (resolve) {
              node.port.onmessage = function () { resolve({ method: 'audio thread (' + method + ' address)' }); };
              node.port.postMessage({ hz: TONE_HZ });
            });
          }, function (e) {
            // Same context, after both refusals: the fallback must still work.
            startBufferQueue(ctx, analyser);
            return { method: 'queued buffers', refused: describeError(e) };
          });
        });
      }
    },
    {
      id: 'worklet-blob',
      title: 'Audio thread started from in-app text (Blob address)',
      run: function () {
        var url = URL.createObjectURL(new Blob([WORKLET_TEXT], { type: 'text/javascript' }));
        return runSoundRoute(workletRoute(url, true));
      }
    },
    {
      id: 'worklet-data',
      title: 'Audio thread started from in-app text (data address)',
      run: function () {
        return runSoundRoute(workletRoute('data:text/javascript;base64,' + toBase64(WORKLET_TEXT), false));
      }
    },
    {
      id: 'worklet-file',
      title: 'Audio thread started from a separate file (for comparison only)',
      run: function () { return runSoundRoute(workletRoute('audio-proof-worklet.js', false)); }
    },
    {
      id: 'buffer-queue',
      title: 'Our own fallback: sound made in the page and queued in short buffers',
      run: function () {
        return runSoundRoute(function (ctx, analyser) {
          startBufferQueue(ctx, analyser);
          return { chunk: CHUNK };
        });
      }
    },
    {
      id: 'script-processor',
      title: 'Old built-in fallback (ScriptProcessorNode, deprecated)',
      run: function () {
        return runSoundRoute(function (ctx, analyser) {
          if (!ctx.createScriptProcessor) throw new Error('this browser has no ScriptProcessorNode');
          var state = { phase: 0 };
          var node = ctx.createScriptProcessor(2048, 0, 1);
          node.onaudioprocess = function (e) { fillTone(e.outputBuffer.getChannelData(0), state, ctx.sampleRate); };
          node.connect(analyser);
          window.proofKeepAlive = node; // some browsers stop an unreferenced node
          return null;
        });
      }
    }
  ];

  function workerRoute(makeUrl, revoke) {
    return function () {
      if (!window.Worker) return Promise.reject(new Error('this browser has no Worker'));
      var url = makeUrl();
      var started = performance.now();
      return withTimeout(new Promise(function (resolve, reject) {
        var w;
        try { w = new Worker(url); } catch (e) { reject(e); return; }
        w.onmessage = function (e) {
          w.terminate();
          if (revoke) URL.revokeObjectURL(url);
          if (e.data.sum === 5) resolve({ startMs: Math.round(performance.now() - started) });
          else reject(new Error('wrong answer from worker'));
        };
        w.onerror = function (e) { reject(new Error(e.message || 'worker failed to start')); };
        w.postMessage({ a: 2, b: 3 });
      }), GIVE_UP_MS, 'worker');
    };
  }

  var otherRoutes = [
    {
      id: 'worker-blob',
      title: 'Background worker started from in-app text (Blob address)',
      run: workerRoute(function () { return URL.createObjectURL(new Blob([WORKER_TEXT], { type: 'text/javascript' })); }, true)
    },
    {
      id: 'worker-data',
      title: 'Background worker started from in-app text (data address)',
      run: workerRoute(function () { return 'data:text/javascript;base64,' + toBase64(WORKER_TEXT); }, false)
    }
  ];

  function soundVerdict(r) {
    if (r.state !== 'running') return 'audio clock did not run (' + r.state + ')';
    if (r.peak < MIN_PEAK) return 'silent (peak ' + r.peak + ')';
    if (Math.abs(r.hz - TONE_HZ) > HZ_TOLERANCE) return 'wrong pitch (' + r.hz + ' Hz)';
    return null;
  }

  function describeError(e) { return (e && (e.name ? e.name + ': ' : '') + (e.message || String(e))) || 'failed'; }

  function runAll(onRow) {
    var results = {};
    var chain = Promise.resolve();
    var add = function (route, isSound) {
      chain = chain.then(function () {
        return route.run().then(function (r) {
          var why = isSound ? soundVerdict(r) : null;
          var row = { id: route.id, title: route.title, ok: !why, detail: r };
          if (why) row.error = why;
          return row;
        }, function (e) {
          return { id: route.id, title: route.title, ok: false, error: describeError(e) };
        }).then(function (row) { results[route.id] = row; if (onRow) onRow(row); });
      });
    };
    soundRoutes.forEach(function (r) { add(r, true); });
    otherRoutes.forEach(function (r) { add(r, false); });
    return chain.then(function () { return results; });
  }

  // ---------------------------------------------------------------- page

  function el(tag, text, cls) {
    var n = document.createElement(tag);
    if (text !== undefined) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  }

  function showRow(table, row) {
    var tr = el('tr');
    tr.appendChild(el('td', row.title));
    tr.appendChild(el('td', row.ok ? 'WORKS' : 'NO', row.ok ? 'yes' : 'no'));
    var d = row.detail || {};
    var detail = row.ok
      ? (d.hz !== undefined
        ? (d.method ? 'Used: ' + d.method + '. ' : '') + d.hz + ' Hz, level ' + d.peak + ', started in ' + d.startMs + ' ms, ' + d.sampleRate + ' samples a second'
        : 'started in ' + d.startMs + ' ms')
      : row.error;
    tr.appendChild(el('td', detail));
    table.appendChild(tr);
  }

  function start() {
    var button = document.getElementById('run');
    var table = document.getElementById('rows');
    var summary = document.getElementById('summary');
    document.getElementById('where').textContent =
      (window.location.protocol === 'file:' ? 'Opened from a folder' : 'Opened from a web address') +
      ' (' + window.location.protocol + '//). Browser: ' + navigator.userAgent;

    button.addEventListener('click', function () {
      button.disabled = true;
      table.textContent = '';
      summary.textContent = 'Testing: you should hear up to six short tones...';
      runAll(function (row) { showRow(table, row); }).then(function (results) {
        var app = results['app-start'];
        var fallback = results['buffer-queue'].ok;
        summary.textContent = app.ok
          ? 'Sound works in this browser. The app would use: ' + app.detail.method + '.' +
            (fallback ? '' : ' Warning: the fallback on its own did NOT work.')
          : 'NO sound from the chosen start method in this browser (' + app.error + '). Please report this.';
        summary.className = app.ok ? 'yes' : 'no';
        window.proofResults = {
          protocol: window.location.protocol,
          userAgent: navigator.userAgent,
          routes: results
        };
        document.getElementById('json').textContent = JSON.stringify(window.proofResults, null, 2);
        document.body.setAttribute('data-done', 'true');
        button.disabled = false;
      });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
