// SPDX-License-Identifier: GPL-3.0-or-later
// Folder-run proof for the microphone (before Make a sound). Opened
// from a folder (file://) or from a web address, this page asks for the
// microphone, records 3 seconds, shows a level meter while it does, plays the
// recording back, and states plainly what happened: allowed, refused, no
// device, or recorded n samples at r Hz.
//
// It measures rather than trusts: a recording counts only if samples really
// arrived and are not all zero. The samples are taken by an audio-thread
// worklet started from text held here (no file to fetch), and by a script
// node if the worklet is refused, so a refusal of one route does not end the
// proof. "?force=refused", "?force=nodevice" and "?force=worklet-off" are for
// the automated test: they swap in the browser's own error or switch a route
// off, to prove the page says the right thing for each.
'use strict';
(function () {
  var RECORD_MS = 3000;
  // A recording is silent below this peak (full scale is 1). A working
  // microphone in a quiet room still shows its own noise above 0.0005.
  var SILENT_PEAK = 0.0005;
  // The seconds a recording may be short of 3 before it is called a fault:
  // the capture starts a few audio blocks after the stream opens.
  var SHORT_TOLERANCE = 0.25;

  var WORKLET_TEXT = [
    "class MicTap extends AudioWorkletProcessor {",
    "  process(inputs) {",
    "    var ch = inputs[0] && inputs[0][0];",
    "    if (ch && ch.length) this.port.postMessage(ch.slice(0));",
    "    return true;",
    "  }",
    "}",
    "registerProcessor('mic-tap', MicTap);"
  ].join('\n');

  var els = {};
  var results = { project: null, steps: {}, recording: null, played: false };
  window.micResults = results;
  var recorded = null;   // { chunks: [Float32Array], rate }

  var force = (new window.URLSearchParams(window.location.search)).get('force') || '';

  function $(id) { return document.getElementById(id); }
  function setState(state, text) {
    document.body.setAttribute('data-state', state);
    els.status.textContent = text;
    results.state = state;
    results.message = text;
    if (state === 'recorded' || state === 'played' || state === 'refused' || state === 'nodevice' ||
        state === 'silent' || state === 'error') {
      document.body.setAttribute('data-done', 'true');
    }
    renderReport();
  }
  function step(name, ok, detail) {
    results.steps[name] = { ok: ok, detail: detail };
    renderReport();
  }

  function addressKind() {
    var p = window.location.protocol;
    return p === 'file:' ? 'a folder (file://)' : p === 'https:' ? 'a web address (https)' : 'a web address (' + p.replace(':', '') + ')';
  }

  // The browser's plain name and main version, read from its identity
  // string, so the report does not start with "Mozilla/5.0". Edge and
  // Opera add their own word after Chrome's; Brave gives Chrome's string
  // and is told by navigator.brave (extra.brave); a Chrome run by a test
  // tool calls itself HeadlessChrome.
  function browserName(ua, extra) {
    var s = String(ua || '');
    var find = function (re) { var m = s.match(re); return m ? m[1] : null; };
    var v;
    if ((v = find(/Edg(?:e|A|iOS)?\/(\d+)/))) return 'Edge ' + v;
    if ((v = find(/OPR\/(\d+)/))) return 'Opera ' + v;
    if ((v = find(/Firefox\/(\d+)/))) return 'Firefox ' + v;
    if ((v = find(/HeadlessChrome\/(\d+)/))) return 'Chromium ' + v;
    if ((v = find(/Chrome\/(\d+)/))) return (extra && extra.brave ? 'Brave ' : 'Chrome ') + v;
    return 'not known';
  }
  window.micBrowserName = browserName;

  function renderReport() {
    var rows = els.rows;
    while (rows.firstChild) rows.removeChild(rows.firstChild);
    var lines = [
      ['Opened from', addressKind()],
      ['Secure context', String(window.isSecureContext)],
      ['Microphone interface', navigator.mediaDevices && navigator.mediaDevices.getUserMedia ? 'present' : 'MISSING']
    ];
    Object.keys(results.steps).forEach(function (k) {
      var s = results.steps[k];
      lines.push([k, (s.ok ? 'ok' : 'FAILED') + (s.detail ? ': ' + s.detail : '')]);
    });
    if (results.recording) {
      var r = results.recording;
      lines.push(['Recording', r.samples + ' samples at ' + r.rate + ' Hz = ' + r.seconds.toFixed(2) + ' s; peak ' + r.peak.toFixed(4) + '; route ' + r.route]);
    }
    lines.push(['Played back', results.played ? 'yes' : 'no']);
    lines.forEach(function (l) {
      var tr = document.createElement('tr');
      var a = document.createElement('td'); a.textContent = l[0];
      var b = document.createElement('td'); b.textContent = l[1];
      tr.appendChild(a); tr.appendChild(b); rows.appendChild(tr);
    });
    els.report.textContent = 'Browser: ' + browserName(navigator.userAgent, { brave: !!navigator.brave }) + '\n' +
      'Identity string: ' + navigator.userAgent + '\n' +
      lines.map(function (l) { return l[0] + ': ' + l[1]; }).join('\n') + '\n' +
      'Result: ' + (results.message || 'nothing yet');
  }

  function getStream() {
    if (force === 'refused') {
      var e = new Error('Permission denied (forced for the test)'); e.name = 'NotAllowedError';
      return Promise.reject(e);
    }
    if (force === 'nodevice') {
      var e2 = new Error('Requested device not found (forced for the test)'); e2.name = 'NotFoundError';
      return Promise.reject(e2);
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      var e3 = new Error('This browser has no microphone interface here'); e3.name = 'NotSupportedError';
      return Promise.reject(e3);
    }
    // Echo cancelling and the like would hide a real sound the app wants to
    // copy; ask for the raw microphone.
    return navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
    });
  }

  function explain(err) {
    var n = err && err.name;
    if (n === 'NotAllowedError' || n === 'SecurityError' || n === 'PermissionDeniedError') {
      return { state: 'refused', text: 'Refused: the browser or you said no to the microphone (' + (err.message || n) + ').' };
    }
    if (n === 'NotFoundError' || n === 'OverconstrainedError' || n === 'DevicesNotFoundError') {
      return { state: 'nodevice', text: 'No microphone found: this computer has no input device the browser can use (' + (err.message || n) + ').' };
    }
    return { state: 'error', text: 'Failed: ' + (n || 'Error') + ': ' + ((err && err.message) || 'unknown') };
  }

  // Take samples from a stream for RECORD_MS. Resolves { chunks, rate, route }.
  function capture(stream) {
    var AC = window.AudioContext || window.webkitAudioContext;
    var ctx = new AC();
    var chunks = [];
    var source = ctx.createMediaStreamSource(stream);
    var analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    source.connect(analyser);
    var silent = ctx.createGain();
    silent.gain.value = 0;
    silent.connect(ctx.destination);
    var meterBuf = new Float32Array(analyser.fftSize);
    var meterOn = true;
    function meter() {
      if (!meterOn) return;
      analyser.getFloatTimeDomainData(meterBuf);
      var peak = 0;
      for (var i = 0; i < meterBuf.length; i++) { var a = Math.abs(meterBuf[i]); if (a > peak) peak = a; }
      var pct = Math.min(100, Math.round(Math.sqrt(peak) * 100));
      els.bar.style.width = pct + '%';
      els.meter.setAttribute('aria-valuenow', String(pct));
      window.requestAnimationFrame(meter);
    }
    window.requestAnimationFrame(meter);

    function useWorklet() {
      if (force === 'worklet-off' || !ctx.audioWorklet) return Promise.reject(new Error('worklet switched off or missing'));
      var url = 'data:text/javascript;base64,' + window.btoa(WORKLET_TEXT);
      return ctx.audioWorklet.addModule(url).then(function () {
        var node = new AudioWorkletNode(ctx, 'mic-tap', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1 });
        node.port.onmessage = function (e) { chunks.push(e.data); };
        source.connect(node);
        node.connect(silent);
        return { route: 'audio worklet', stop: function () { node.port.onmessage = null; node.disconnect(); } };
      });
    }
    function useScript() {
      var node = ctx.createScriptProcessor(2048, 1, 1);
      node.onaudioprocess = function (e) { chunks.push(new Float32Array(e.inputBuffer.getChannelData(0))); };
      source.connect(node);
      node.connect(silent);
      return Promise.resolve({ route: 'script node', stop: function () { node.onaudioprocess = null; node.disconnect(); } });
    }

    return ctx.resume().then(function () {
      return useWorklet().then(function (r) { step('Capture by audio worklet', true, 'started from text, no file read'); return r; },
        function (err) {
          step('Capture by audio worklet', false, (err && err.message) || String(err));
          return useScript();
        });
    }).then(function (route) {
      return new Promise(function (resolve) {
        window.setTimeout(function () {
          meterOn = false;
          route.stop();
          source.disconnect();
          stream.getTracks().forEach(function (t) { t.stop(); });
          var rate = ctx.sampleRate;
          ctx.close();
          els.bar.style.width = '0%';
          resolve({ chunks: chunks, rate: rate, route: route.route });
        }, RECORD_MS);
      });
    });
  }

  function summarise(cap) {
    var total = 0, peak = 0, j;
    cap.chunks.forEach(function (c) {
      total += c.length;
      for (j = 0; j < c.length; j++) { var a = Math.abs(c[j]); if (a > peak) peak = a; }
    });
    return { samples: total, rate: cap.rate, seconds: total / cap.rate, peak: peak, route: cap.route };
  }

  function onRecord() {
    els.record.disabled = true;
    els.play.disabled = true;
    recorded = null;
    results.recording = null;
    results.played = false;
    document.body.removeAttribute('data-done');
    setState('asking', 'Asking the browser for the microphone. Choose Allow if it asks.');
    getStream().then(function (stream) {
      var track = stream.getAudioTracks()[0];
      step('Microphone allowed', true, track ? track.label || 'unnamed device' : 'no track');
      setState('recording', 'Recording for 3 seconds. Make some noise.');
      return capture(stream);
    }).then(function (cap) {
      var s = summarise(cap);
      results.recording = s;
      step('Samples arrived', s.samples > 0, s.samples + ' samples');
      if (s.samples === 0) {
        setState('error', 'Allowed, but no samples arrived from the microphone.');
      } else if (s.seconds < RECORD_MS / 1000 - SHORT_TOLERANCE) {
        setState('error', 'Recorded only ' + s.seconds.toFixed(2) + ' s of 3 s: ' + s.samples + ' samples at ' + s.rate + ' Hz.');
      } else if (s.peak < SILENT_PEAK) {
        setState('silent', 'Allowed and recorded ' + s.samples + ' samples at ' + s.rate + ' Hz, but it is completely silent. Is the microphone muted?');
      } else {
        recorded = cap;
        els.play.disabled = false;
        setState('recorded', 'Recorded ' + s.samples + ' samples at ' + s.rate + ' Hz (' + s.seconds.toFixed(1) + ' s, loudest ' + s.peak.toFixed(3) + '). Press Play it back.');
      }
    }).catch(function (err) {
      var x = explain(err);
      step('Microphone allowed', false, (err && err.name) + ': ' + ((err && err.message) || ''));
      setState(x.state, x.text);
    }).then(function () { els.record.disabled = false; });
  }

  function onPlay() {
    if (!recorded) return;
    var AC = window.AudioContext || window.webkitAudioContext;
    var ctx = new AC();
    var total = 0;
    recorded.chunks.forEach(function (c) { total += c.length; });
    var buf = ctx.createBuffer(1, total, recorded.rate);
    var data = buf.getChannelData(0), at = 0;
    recorded.chunks.forEach(function (c) { data.set(c, at); at += c.length; });
    var src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    els.play.disabled = true;
    ctx.resume().then(function () {
      src.onended = function () {
        results.played = true;
        els.play.disabled = false;
        ctx.close();
        step('Play back', true, 'ran to the end');
        setState('played', 'Played back to the end. Did you hear yourself?');
      };
      src.start();
      document.body.setAttribute('data-playing', 'true');
    }).catch(function (err) {
      step('Play back', false, (err && err.message) || String(err));
      setState('error', 'Could not play the recording back: ' + ((err && err.message) || 'unknown'));
      els.play.disabled = false;
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    els.record = $('record'); els.play = $('play'); els.status = $('status');
    els.rows = $('rows'); els.report = $('report'); els.bar = $('bar'); els.meter = $('meter');
    els.record.addEventListener('click', onRecord);
    els.play.addEventListener('click', onPlay);
    renderReport();
  });
}());
