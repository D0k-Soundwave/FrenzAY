// SPDX-License-Identifier: GPL-3.0-or-later
// A recording brought into the app for Copy a sound (SND-010, SND-020): a
// sound file read by the browser's own decoder (WAV, MP3, OGG and whatever
// else it reads; no decoder of ours or anyone else's is carried), and the
// microphone, by the route proved in tests/folder-run/mic-proof.js: the raw
// microphone, its samples taken by an audio-thread worklet started from
// text held here (no file to fetch, so it runs from a folder), or by a
// script node where the worklet is refused. Nothing leaves the page.
// Loaded on first use, with the analysis.
//
// A failure carries `reason`, for the screen's own words:
//   'cannot-read'  the browser cannot decode the file
//   'refused'      the browser or the user said no to the microphone
//   'nodevice'     no microphone the browser can use
//   'error'        anything else
'use strict';
(function () {
  var App = window.App = window.App || {};
  var platform = App.platform = App.platform || {};

  var WORKLET_TEXT = [
    'class RecordingTap extends AudioWorkletProcessor {',
    '  process(inputs) {',
    '    var ch = inputs[0] && inputs[0][0];',
    '    if (ch && ch.length) this.port.postMessage(ch.slice(0));',
    '    return true;',
    '  }',
    '}',
    "registerProcessor('recording-tap', RecordingTap);"
  ].join('\n');

  function failed(reason, cause) {
    var e = new Error((cause && cause.message) || reason);
    e.reason = reason;
    e.cause = cause;
    return e;
  }
  function reasonOf(err) {
    var n = err && err.name;
    if (n === 'NotAllowedError' || n === 'SecurityError' || n === 'PermissionDeniedError') return 'refused';
    if (n === 'NotFoundError' || n === 'OverconstrainedError' || n === 'DevicesNotFoundError' || n === 'NotSupportedError') return 'nodevice';
    return 'error';
  }

  // A sound file's bytes -> { channels: [Float32Array], rate }. The
  // decoder works without any sound output, so nothing has to be allowed.
  function decodeRecording(bytes) {
    var Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!Offline) return Promise.reject(failed('cannot-read'));
    var buffer = bytes instanceof ArrayBuffer ? bytes.slice(0) : bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    return new Promise(function (resolve, reject) {
      var ctx;
      var done = function (audio) {
        var channels = [];
        for (var c = 0; c < audio.numberOfChannels; c++) channels.push(new Float32Array(audio.getChannelData(c)));
        resolve({ channels: channels, rate: audio.sampleRate });
      };
      var bad = function (e) { reject(failed('cannot-read', e)); };
      try {
        ctx = new Offline(1, 1, 44100);
        var p = ctx.decodeAudioData(buffer, done, bad);
        if (p && p.catch) p.catch(bad);
      } catch (e) {
        bad(e);
      }
    });
  }

  // Start recording from the microphone. -> a promise of
  //   { route ('audio worklet' or 'script node'), rate, level() (the peak
  //     since it was last asked, 0 to 1, for a meter),
  //     stop() -> a promise of { channels: [Float32Array], rate } }
  // options.getStream stands in for the browser's own request (for tests).
  function recordMicrophone(options) {
    var o = options || {};
    var ask = o.getStream || function () {
      if (!window.navigator.mediaDevices || !window.navigator.mediaDevices.getUserMedia) {
        var e = new Error('no microphone interface here');
        e.name = 'NotSupportedError';
        return Promise.reject(e);
      }
      // Echo cancelling and the like would change the sound to be copied:
      // the raw microphone is asked for.
      return window.navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    };
    return Promise.resolve().then(ask).then(function (stream) {
      var AC = window.AudioContext || window.webkitAudioContext;
      var ctx = new AC();
      var chunks = [];
      var peak = 0;
      var take = function (data) {
        chunks.push(data);
        for (var i = 0; i < data.length; i++) { var a = data[i] < 0 ? -data[i] : data[i]; if (a > peak) peak = a; }
      };
      var source = ctx.createMediaStreamSource(stream);
      var silent = ctx.createGain();
      silent.gain.value = 0;
      silent.connect(ctx.destination);
      function useWorklet() {
        if (o.worklet === false || !ctx.audioWorklet) return Promise.reject(new Error('no worklet'));
        return ctx.audioWorklet.addModule('data:text/javascript;base64,' + window.btoa(WORKLET_TEXT)).then(function () {
          var node = new window.AudioWorkletNode(ctx, 'recording-tap', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1 });
          node.port.onmessage = function (e) { take(e.data); };
          source.connect(node);
          node.connect(silent);
          return { route: 'audio worklet', stop: function () { node.port.onmessage = null; node.disconnect(); } };
        });
      }
      function useScript() {
        var node = ctx.createScriptProcessor(2048, 1, 1);
        node.onaudioprocess = function (e) { take(new Float32Array(e.inputBuffer.getChannelData(0))); };
        source.connect(node);
        node.connect(silent);
        return { route: 'script node', stop: function () { node.onaudioprocess = null; node.disconnect(); } };
      }
      return ctx.resume().then(function () { return useWorklet().catch(useScript); }).then(function (route) {
        return {
          route: route.route,
          rate: ctx.sampleRate,
          level: function () { var p = peak; peak = 0; return Math.min(1, p); },
          stop: function () {
            route.stop();
            source.disconnect();
            stream.getTracks().forEach(function (t) { t.stop(); });
            var rate = ctx.sampleRate;
            var total = 0;
            chunks.forEach(function (c) { total += c.length; });
            var samples = new Float32Array(total);
            var at = 0;
            chunks.forEach(function (c) { samples.set(c, at); at += c.length; });
            return Promise.resolve(ctx.close()).then(function () { return { channels: [samples], rate: rate }; }, function () { return { channels: [samples], rate: rate }; });
          }
        };
      });
    }, function (err) {
      throw failed(reasonOf(err), err);
    });
  }

  platform.decodeRecording = decodeRecording;
  platform.recordMicrophone = recordMicrophone;
})();
