// SPDX-License-Identifier: GPL-3.0-or-later
// Folder-run proof for live playback (roadmap M1.4; ENG-001, ENG-004,
// PLT-015). It drives the app's real player in a real browser, opened from a
// folder or from a web address, and measures what comes out. The browser
// test reads window.proof.
'use strict';
(function () {
  var engine = window.App.engine;
  var core = window.App.core;
  var CLOCK = core.CLOCKS.ZX128;
  var RATE_128K = core.frameRate('ZX128');   // player frames a second on a 128K
  var TONE_PERIOD = 252;     // A4 on a 128K: 1773400 / (16 x 252) = 439.83 Hz
  var TONE_HZ = CLOCK / (16 * TONE_PERIOD);
  var query = window.location.search;
  var forceFallback = /[?&]force=fallback\b/.test(query);

  var proof = window.proof = { events: [], forceFallback: forceFallback };
  var player = null;
  var analyser = null;

  function show(status) {
    if (status) document.getElementById('status').textContent = status;
    document.getElementById('out').textContent = JSON.stringify(proof, null, 2);
  }
  function note(name, value, status) {
    proof[name] = value;
    proof.events.push(name);
    show(status);
  }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  // One register frame: a tone on channel A at a period and volume.
  function toneFrame(period, volume) {
    return [period & 0xff, (period >> 8) & 0x0f, 0, 0, 0, 0, 0, 0x3e, volume, 0, 0, 0, 0, 0xff];
  }

  // Peak level and pitch (from zero crossings) of what is passing through.
  function measure() {
    var data = new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(data);
    var peak = 0;
    var crossings = [];
    for (var i = 0; i < data.length; i++) {
      var a = Math.abs(data[i]);
      if (a > peak) peak = a;
      if (i > 0 && data[i - 1] < 0 && data[i] >= 0) crossings.push(i - 1 + (-data[i - 1]) / (data[i] - data[i - 1]));
    }
    var hz = 0;
    if (crossings.length >= 3) {
      hz = player.context.sampleRate / ((crossings[crossings.length - 1] - crossings[0]) / (crossings.length - 1));
    }
    return { peak: Math.round(peak * 10000) / 10000, hz: Math.round(hz * 100) / 100 };
  }

  function requireStarted() {
    if (!player || !player.info().started) { show('Press "Start sound" first.'); return false; }
    return true;
  }

  document.getElementById('start').addEventListener('click', function () {
    if (player) return;
    player = engine.createPlayer({ clock: CLOCK, stereo: 'MONO', forceFallback: forceFallback });
    var began = performance.now();
    player.start().then(function (info) {
      analyser = player.context.createAnalyser();
      analyser.fftSize = 4096;
      player.output.connect(analyser);
      info.startMs = Math.round(performance.now() - began);
      note('started', info, 'Sound started: ' + info.method + ', ' + info.sampleRate + ' samples a second.');
    }, function (e) {
      player = null;
      note('startError', String(e && e.message || e), 'Sound could not start: ' + (e && e.message || e));
    });
  });

  document.getElementById('tone').addEventListener('click', function () {
    if (!requireStarted()) return;
    var frames = [];
    for (var i = 0; i < 150; i++) frames.push(toneFrame(TONE_PERIOD, 15));
    var positions = 0;
    var off = player.on('position', function () { positions += 1; });
    player.play(frames, { rate: RATE_128K });
    // Listen once the tone has settled: 0.6 s in.
    wait(600).then(function () {
      var m = measure();
      off();
      m.expectedHz = Math.round(TONE_HZ * 100) / 100;
      m.positionsSeen = positions;
      m.underruns = player.info().underruns;
      note('tone', m, 'Test tone: ' + m.hz + ' Hz (expected ' + m.expectedHz + '), level ' + m.peak + '.');
    });
  });

  document.getElementById('stop').addEventListener('click', function () {
    if (!requireStarted()) return;
    player.stop();
    wait(400).then(function () {
      note('stopped', measure(), 'Stopped.');
    });
  });

  // A small song made in the app's own song model and turned into register
  // frames by the sequencer: bass, a chord played as an arpeggio, and drums.
  // It loops until Stop is pressed.
  function demoSong() {
    var song = core.createSong({ rows: 16, speed: 6 });
    var f = function (o) {
      var line = { tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 };
      for (var k in o) line[k] = o[k];
      return line;
    };
    song.samples = [
      { name: '', loop: 3, frames: [f({ volume: 15 }), f({ volume: 13 }), f({ volume: 11 }), f({ volume: 10 })] },
      { name: '', loop: 7, frames: [15, 14, 12, 10, 8, 6, 4, 0].map(function (v) { return f({ volume: v }); }) },
      { name: '', loop: 4, frames: [f({ noise: true, volume: 15 }), f({ volume: 13, pitch: 80 }), f({ volume: 9, pitch: 200 }),
        f({ volume: 5, pitch: 360 }), f({ tone: false, volume: 0 })] },
      { name: '', loop: 3, frames: [f({ tone: false, noise: true, volume: 11 }), f({ tone: false, noise: true, volume: 6 }),
        f({ tone: false, noise: true, volume: 3 }), f({ tone: false, volume: 0 })] }
    ]; core.storeInstruments(song);
    song.ornaments.push({ name: '', loop: 0, steps: [0, 4, 7] }, { name: '', loop: 0, steps: [0, 3, 7] });
    var a = song.patterns[0].channels['1A'];
    var b = song.patterns[0].channels['1B'];
    var c = song.patterns[0].channels['1C'];
    // bass
    a[0] = { note: 36, sample: 0, volume: 14 }; a[4] = { note: 36 }; a[6] = { note: 43 };
    a[8] = { note: 33 }; a[12] = { note: 33 }; a[14] = { note: 31 };
    // arpeggio chords: C major, then A minor
    b[0] = { note: 60, sample: 1, ornament: 1, volume: 12 }; b[3] = { note: 60 }; b[6] = { note: 64 };
    b[8] = { note: 57, ornament: 2 }; b[11] = { note: 57 }; b[14] = { note: 60 };
    // drums
    c[0] = { note: 36, sample: 2, volume: 15, noise: 6 }; c[2] = { note: 72, sample: 3, noise: 2 };
    c[4] = { note: 60, sample: 3, noise: 12 }; c[6] = { note: 72, sample: 3, noise: 2 };
    c[8] = { note: 36, sample: 2, noise: 6 }; c[10] = { note: 72, sample: 3, noise: 2 };
    c[12] = { note: 60, sample: 3, noise: 12 }; c[14] = { note: 72, sample: 3, noise: 2 }; c[15] = { note: 72, sample: 3, noise: 1 };
    return song;
  }

  document.getElementById('song').addEventListener('click', function () {
    if (!requireStarted()) return;
    var result = core.sequenceSong(demoSong());
    var rowsSeen = 0;
    var off = player.on('position', function () { rowsSeen += 1; });
    player.play(result.frames, { rate: RATE_128K, loopFrom: result.loopFrame });
    wait(700).then(function () {
      var m = measure();
      off();
      note('song', { frames: result.frames.length, rows: result.rows.length, loopFrame: result.loopFrame,
        positionsSeen: rowsSeen, peak: m.peak, valid: core.validateSong(demoSong()).ok },
      'Playing a song made in the song model (' + result.frames.length + ' frames, looping). Press Stop to end it.');
    });
  });

  // A real PT3 file, read by the importer, turned into register frames by
  // the sequencer and played. It loops as the song says.
  var pt3Input = document.getElementById('pt3-file');
  document.getElementById('pt3').addEventListener('click', function () {
    if (!requireStarted()) return;
    pt3Input.value = '';
    pt3Input.click();
  });
  pt3Input.addEventListener('change', function () {
    var file = pt3Input.files && pt3Input.files[0];
    if (!file) return;
    file.arrayBuffer().then(function (buffer) {
      var read = window.App.formats.importPT3(new Uint8Array(buffer));
      if (!read.ok) { note('pt3', { ok: false, error: read.error }, 'Could not open that file: ' + read.error); return; }
      var result = core.sequenceSong(read.song);
      player.play(result.frames, { rate: RATE_128K, loopFrom: result.loopFrame });
      wait(1500).then(function () {
        var m = measure();
        var seconds = Math.round(result.frames.length / RATE_128K);
        note('pt3', {
          ok: true, title: read.song.title, author: read.song.author, savedBy: read.report.savedBy,
          noteTable: read.report.noteTable, noteTableKnown: read.report.noteTableKnown,
          frames: result.frames.length, loop: result.loop, warnings: read.report.warnings, peak: m.peak
        }, 'Playing "' + read.song.title + '" (' + seconds + ' s before it loops). ' +
          (read.report.warnings.length ? 'Note: ' + read.report.warnings[0] : '') + ' Press Stop to end it.');
      });
    });
  });

  // A short rising tune, so a person can hear that it is really music.
  document.getElementById('tune').addEventListener('click', function () {
    if (!requireStarted()) return;
    var notes = [60, 64, 67, 72, 67, 64, 60, 55, 60];
    var frames = [];
    notes.forEach(function (midi, n) {
      var period = core.periodForFrequency(core.noteToFrequency(midi), CLOCK);
      var length = n === notes.length - 1 ? 30 : 10;
      for (var f = 0; f < length; f++) {
        // A quick fade inside each note, in the chip's own volume steps.
        frames.push(toneFrame(period, Math.max(6, 15 - Math.floor(f / 2))));
      }
    });
    var ended = false;
    var off = player.on('ended', function () { ended = true; off(); note('tuneEnded', true, 'Tune finished.'); });
    player.play(frames, { rate: RATE_128K });
    note('tune', { frames: frames.length, ended: ended }, 'Playing a tune...');
  });

  // The audio-thread program, run in an offline audio context, must give
  // exactly the samples that offline rendering gives.
  document.getElementById('compare').addEventListener('click', function () {
    var Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!Offline) { note('compare', { error: 'no offline audio context' }, 'This browser cannot run the comparison.'); return; }
    var sampleRate = 44100;
    var frames = [];
    for (var i = 0; i < 100; i++) {
      frames.push([200 + i * 3, 0, 150 + i, 1, 90, 0, i % 32, i % 2 ? 0x30 : 0x38, 15, 12, 16, 40, 0, i % 25 === 0 ? 10 : 0xff]);
    }
    var options = { clock: CLOCK, sampleRate: sampleRate, rate: RATE_128K, stereo: 'ABC', chipType: 'AY' };
    var expected = engine.renderOffline(frames, options);
    var length = expected.left.length;
    var ctx = new Offline(2, length, sampleRate);
    engine.loadAudioThread(ctx, engine.playerWorkletText).then(function (how) {
      var node = new AudioWorkletNode(ctx, engine.PLAYER_PROCESSOR_NAME, {
        numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2],
        processorOptions: {
          mixer: engine.mixerOptions(options, 1),
          initial: { type: 'play', chipFrames: [frames], rate: RATE_128K, loopFrom: -1 }
        }
      });
      node.connect(ctx.destination);
      return ctx.startRendering().then(function (buffer) {
        var left = buffer.getChannelData(0);
        var right = buffer.getChannelData(1);
        var different = 0;
        var worst = 0;
        var peak = 0;
        for (var n = 0; n < length; n++) {
          var d = Math.max(Math.abs(left[n] - expected.left[n]), Math.abs(right[n] - expected.right[n]));
          if (d > 0) different += 1;
          if (d > worst) worst = d;
          if (Math.abs(expected.left[n]) > peak) peak = Math.abs(expected.left[n]);
        }
        note('compare', { how: how, samples: length, different: different, worst: worst, peak: Math.round(peak * 1000) / 1000 },
          different === 0 ? 'Live and export are identical: ' + length + ' samples.' : 'Live and export DIFFER in ' + different + ' samples.');
      });
    }).catch(function (e) {
      note('compare', { error: String(e && e.message || e) }, 'The comparison could not run: ' + (e && e.message || e));
    });
  });

  // How much faster than real time this browser makes sound.
  document.getElementById('speed').addEventListener('click', function () {
    var sampleRate = player && player.context ? player.context.sampleRate : 48000;
    var frames = [];
    for (var i = 0; i < 500; i++) frames.push([200 + (i % 50), 0, 300, 0, 400, 0, i % 32, 0x00, 15, 14, 13, 0, 0, 0xff]);
    var began = performance.now();
    var out = engine.renderOffline(frames, { clock: CLOCK, sampleRate: sampleRate, rate: 50, stereo: 'ABC' });
    var ms = performance.now() - began;
    var seconds = out.left.length / sampleRate;
    note('speed', { sampleRate: sampleRate, seconds: seconds, ms: Math.round(ms), timesRealTime: Math.round(seconds * 1000 / ms * 10) / 10 },
      'Made ' + seconds + ' s of sound in ' + Math.round(ms) + ' ms.');
  });

  // Keeps the page busy for a set time (?hold=milliseconds, default 100) to
  // see whether the fallback's queue runs dry.
  document.getElementById('hold').addEventListener('click', function () {
    if (!requireStarted()) return;
    var m = query.match(/[?&]hold=(\d+)/);
    var ms = m ? Number(m[1]) : 100;
    var before = player.info().underruns;
    var until = performance.now() + ms;
    while (performance.now() < until) { /* busy on purpose */ }
    wait(300).then(function () {
      note('held', { ms: ms, underrunsBefore: before, underrunsAfter: player.info().underruns, method: player.info().method },
        'Held the page for ' + ms + ' ms.');
    });
  });

  show();
  document.body.setAttribute('data-ready', 'true');
})();
