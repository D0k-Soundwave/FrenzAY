// SPDX-License-Identifier: GPL-3.0-or-later
// Live playback of register frames (ENG-001, ENG-004, PLT-015; ADR-0013).
//
// The player makes sound by whichever route the browser allows, measured in
// roadmap M0.5:
//   1. the audio thread, started from text this app already holds: first
//      from a Blob address, then, if the browser refuses that (Chrome and
//      Safari's engine do when the page was opened from a folder), from a
//      data address;
//   2. if both are refused, or the browser has no audio thread: the same
//      chip code runs in the page and its output is queued on the audio
//      clock in short buffers.
// Either way the samples come from FrameMixer (ayumi.js), the code offline
// rendering uses, so what is heard is what is exported.
//
// Sound can only start from a user action (a click, tap or key press):
// browsers refuse it otherwise. Call start() from one.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var engine = App.engine = App.engine || {};

  var PROCESSOR_NAME = 'chip-player';

  // The audio-thread program: the chip code, then a small processor around
  // a FrameMixer. It reports each new frame so the page can show where
  // playback has reached: the frame of the list (`gen`, the number the page
  // gave that list) and the count of frames begun since play.
  var WORKLET_TEXT = [
    'var made = ' + engine.chipCodeText + ';',
    'class ChipPlayer extends AudioWorkletProcessor {',
    '  constructor(options) {',
    '    super();',
    '    var o = options.processorOptions;',
    '    o.mixer.sampleRate = sampleRate;',
    '    this.mixer = new made.FrameMixer(o.mixer);',
    '    this.reported = -1;',
    '    if (o.initial) this.mixer.command(o.initial);',
    '    this.port.onmessage = (e) => { this.mixer.command(e.data); };',
    '  }',
    '  process(inputs, outputs) {',
    '    var out = outputs[0];',
    '    var mixer = this.mixer;',
    '    mixer.render(out[0], out.length > 1 ? out[1] : null, out[0].length, 0);',
    '    if (mixer.playing && mixer.framesStarted !== this.reported) {',
    '      this.reported = mixer.framesStarted;',
    '      this.port.postMessage({ type: "position", frame: mixer.frameIndex - 1, at: currentTime, gen: mixer.generation, count: mixer.framesStarted });',
    '    }',
    '    if (mixer.ended) {',
    '      mixer.ended = false;',
    '      this.reported = -1;',
    '      this.port.postMessage({ type: "ended", at: currentTime, gen: mixer.generation });',
    '    }',
    '    return true;',
    '  }',
    '}',
    'registerProcessor("' + PROCESSOR_NAME + '", ChipPlayer);'
  ].join('\n');

  function toBase64(win, text) { return win.btoa(unescape(encodeURIComponent(text))); }

  // Loads audio-thread text into a context: Blob address first, then data
  // address. Resolves 'blob' or 'data'; rejects if the browser refuses both
  // or has no audio thread.
  function loadAudioThread(ctx, text, win) {
    var w = win || window;
    if (!ctx.audioWorklet) return Promise.reject(new Error('this browser has no audio thread'));
    var blobUrl = w.URL.createObjectURL(new w.Blob([text], { type: 'text/javascript' }));
    return ctx.audioWorklet.addModule(blobUrl).then(function () {
      w.URL.revokeObjectURL(blobUrl);
      return 'blob';
    }, function () {
      w.URL.revokeObjectURL(blobUrl);
      return ctx.audioWorklet.addModule('data:text/javascript;base64,' + toBase64(w, text))
        .then(function () { return 'data'; });
    });
  }

  // ---- the fallback's timing, each figure with its reason ----
  //
  // One buffer is about one player frame long: 1/50 s. Shorter buffers
  // gain nothing, since registers only change about that often. (Frames
  // are placed by the mixer at the machine's real rate, not by buffers.)
  var CHUNK_SECONDS = 0.02;
  // The queue is topped up twice per buffer, so a top-up is never more than
  // half a buffer late.
  var PUMP_MS = 10;
  // How far ahead of the audio clock sound is queued while the page is in
  // view. A page that stays responsive never holds its thread for more than
  // 100 ms (the response limit in the RAIL model, web.dev); add one buffer
  // and one top-up interval and the queue survives that: 0.13 s. The same
  // figure is the delay before a change is heard on this route.
  var LOOKAHEAD_VISIBLE = 0.1 + CHUNK_SECONDS + PUMP_MS / 1000;
  // When the page is hidden, browsers may run its timers only once a second
  // (pages making sound are usually exempt, but not relied on here). Two
  // such intervals plus the visible figure; nobody is editing a hidden page,
  // so the extra delay costs nothing.
  var LOOKAHEAD_HIDDEN = 2 * 1.0 + LOOKAHEAD_VISIBLE;

  // Accepts one chip's frames, or a list of chips' frames, and returns the
  // list form.
  function asChipFrames(frames, chips) {
    if (!Array.isArray(frames)) throw new TypeError('frames must be a list of register frames');
    var list = (frames.length > 0 && typeof frames[0][0] === 'number') || frames.length === 0 ? [frames] : frames;
    if (list.length !== chips) throw new RangeError('this player has ' + chips + ' chip(s) but was given frames for ' + list.length);
    list.forEach(function (f) {
      engine.checkFrames(f);
      if (f.length !== list[0].length) throw new RangeError('every chip needs the same number of frames');
    });
    return list;
  }

  // options: { clock, chipType, chips, stereo, stereoWidth, machine, output,
  //            forceFallback, window }   machine, output: the output stage, as the renderer's
  //   clock      the chip clock in Hz (App.core.CLOCKS)
  //   chipClocks a clock for each chip, where they differ (App.core.soundOf)
  //   chipStereo a stereo layout for each chip, where they differ (App.core.soundOf)
  //   chips      how many chips (default 1)
  //   chipType   a live chip's id (AY or YM, core/chips.js), or a list with
  //              one per chip
  //   forceFallback  use the queued-buffer route even if the audio thread
  //                  is available (for tests)
  function createPlayer(options) {
    var o = options || {};
    var win = o.window || window;
    var chips = o.chips === undefined ? 1 : o.chips;
    if (!(chips >= 1) || Math.floor(chips) !== chips) throw new RangeError('chips must be a whole number, 1 or more');

    var ctx = null;
    var output = null;
    var node = null;       // audio-thread route
    var mixer = null;      // fallback route
    var method = null;
    var starting = null;
    var closed = false;
    var underruns = 0;
    var listeners = { position: [], ended: [], state: [] };

    // fallback state
    var nextTime = 0;
    var queued = [];
    var timer = null;
    var pumped = false;
    var reported = -1;

    function emit(name, data) {
      listeners[name].slice().forEach(function (fn) { fn(data); });
    }

    function onThreadMessage(e) {
      var m = e.data;
      if (m.type === 'position') emit('position', { frame: m.frame, at: m.at, gen: m.gen, count: m.count });
      else if (m.type === 'ended') emit('ended', { at: m.at, gen: m.gen });
    }

    function lookahead() {
      var hidden = win.document && win.document.visibilityState === 'hidden';
      return hidden ? LOOKAHEAD_HIDDEN : LOOKAHEAD_VISIBLE;
    }

    function dropQueued() {
      queued.forEach(function (src) { try { src.stop(); } catch { /* already finished */ } });
      queued = [];
      nextTime = 0;
      pumped = false;
    }

    // Remembers a queued buffer until it has played, so that a stop or a new
    // song can cancel what has not sounded yet.
    function track(src) {
      queued.push(src);
      src.onended = function () {
        var i = queued.indexOf(src);
        if (i !== -1) queued.splice(i, 1);
      };
    }

    function pump() {
      if (closed) return;
      var now = ctx.currentTime;
      var chunk = Math.max(1, Math.round(ctx.sampleRate * CHUNK_SECONDS));
      if (nextTime < now) {
        // The queue ran dry: the page was held up for longer than the
        // lookahead. Count it, and start again just ahead of the clock.
        if (pumped) underruns += 1;
        nextTime = now + CHUNK_SECONDS;
      }
      pumped = true;
      var limit = now + lookahead();
      while (nextTime < limit) {
        var buffer = ctx.createBuffer(2, chunk, ctx.sampleRate);
        mixer.render(buffer.getChannelData(0), buffer.getChannelData(1), chunk, 0);
        var src = ctx.createBufferSource();
        src.buffer = buffer;
        src.connect(output);
        src.start(nextTime);
        track(src);
        if (mixer.playing && mixer.framesStarted !== reported) {
          reported = mixer.framesStarted;
          emit('position', { frame: mixer.frameIndex - 1, at: nextTime, gen: mixer.generation, count: mixer.framesStarted });
        }
        if (mixer.ended) {
          mixer.ended = false;
          reported = -1;
          emit('ended', { at: nextTime, gen: mixer.generation });
        }
        nextTime += chunk / ctx.sampleRate;
      }
      timer = win.setTimeout(pump, PUMP_MS);
    }

    function send(message) {
      if (node) { node.port.postMessage(message); return; }
      if (!mixer) return;
      // On the fallback route a play or stop takes effect at once: what was
      // queued under the old state is dropped and the queue is rebuilt. A
      // note, a change of mute and solo or new frames for the song playing
      // are heard after what is queued; dropping that would skip part of the
      // song.
      if (message.type !== 'registers' && message.type !== 'listen' && message.type !== 'replace') dropQueued();
      mixer.command(message);
      if (timer !== null) { win.clearTimeout(timer); timer = null; }
      pump();
    }

    function startFallback(mixOptions, refused) {
      mixer = new engine.FrameMixer(mixOptions);
      method = 'queued buffers';
      pump();
      return { method: method, refused: refused || null };
    }

    // Must be called from a user action. Resolves with info() once sound
    // can be made. Safe to call again: it resolves with the same player.
    // A start that fails is forgotten, so calling again tries afresh: the
    // first try may come before the browser will allow sound.
    function start() {
      if (closed) return Promise.reject(new Error('this player has been closed'));
      if (starting) return starting;
      var Ctx = win.AudioContext || win.webkitAudioContext;
      if (!Ctx) return Promise.reject(new Error('this browser has no sound output'));
      try {
        ctx = new Ctx({ latencyHint: 'interactive' });
        // Fail here, with a clear error, if this clock and rate cannot work.
        var mixOptions = engine.mixerOptions({
          clock: o.clock, chipClocks: o.chipClocks, sampleRate: ctx.sampleRate, chipType: o.chipType,
          stereo: o.stereo, chipStereo: o.chipStereo, stereoWidth: o.stereoWidth, machine: o.machine, output: o.output
        }, chips);
        new engine.FrameMixer(mixOptions);
      } catch (e) {
        if (ctx) { try { ctx.close(); } catch { /* nothing to close */ } ctx = null; }
        return Promise.reject(e);
      }
      output = ctx.createGain();
      output.connect(ctx.destination);
      // The browser may suspend sound later (a tab in the background, a
      // locked phone): tell whoever is listening, with the new state.
      var watched = ctx;
      ctx.onstatechange = function () { if (ctx === watched) emit('state', watched.state); };

      starting = Promise.resolve(ctx.resume()).then(function () {
        if (o.forceFallback) return startFallback(mixOptions, 'forced');
        return loadAudioThread(ctx, WORKLET_TEXT, win).then(function (how) {
          node = new win.AudioWorkletNode(ctx, PROCESSOR_NAME, {
            numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2],
            processorOptions: { mixer: mixOptions }
          });
          node.port.onmessage = onThreadMessage;
          node.connect(output);
          method = 'audio thread (' + how + ' address)';
          return { method: method, refused: null };
        }, function (e) {
          return startFallback(mixOptions, (e && e.message) || String(e));
        });
      }).then(function (how) {
        if (listening) send({ type: 'listen', mask: listening });
        var result = info();
        result.refused = how.refused;
        return result;
      }).catch(function (e) {
        // Let go of the sound output that never started, and forget the
        // try, so that the next start() begins again.
        var dead = ctx;
        starting = null;
        ctx = null;
        output = null;
        node = null;
        mixer = null;
        method = null;
        if (timer !== null) { win.clearTimeout(timer); timer = null; }
        if (dead) { try { Promise.resolve(dead.close()).catch(function () {}); } catch { /* nothing to close */ } }
        throw e;
      });
      return starting;
    }

    function requireStarted() {
      if (!method) throw new Error('call start() first, from a click, tap or key press');
    }

    // Each list of frames handed over gets a number, reported back with
    // each position, so the page knows which list a frame index is in.
    var generation = 0;

    function loopOf(s, chipFrames) {
      var loopFrom = s.loopFrom === undefined || s.loopFrom === null ? -1 : s.loopFrom;
      if (loopFrom !== -1 && !(loopFrom >= 0 && loopFrom < chipFrames[0].length)) throw new RangeError('loopFrom must be a frame of the song');
      return loopFrom;
    }

    // frames: one chip's register frames, or a list with one list per chip.
    // settings: { rate, loopFrom, startAt }
    //   rate      player frames a second: the machine's real frame rate
    //   loopFrom  frame to return to after the last; leave out to stop at the end
    //   startAt   frame to begin at; leave out for the first
    // Returns the number of this list of frames (positions carry it as gen).
    function play(frames, settings) {
      requireStarted();
      var s = settings || {};
      if (!(s.rate > 0)) throw new RangeError('rate (frames a second) must be given and above zero');
      var chipFrames = asChipFrames(frames, chips);
      var loopFrom = loopOf(s, chipFrames);
      var startAt = s.startAt === undefined || s.startAt === null ? 0 : s.startAt;
      if (!(startAt >= 0 && startAt < chipFrames[0].length) || Math.floor(startAt) !== startAt) throw new RangeError('startAt must be a frame of the song');
      generation += 1;
      lastLength = chipFrames[0].length;
      send({ type: 'play', chipFrames: chipFrames, rate: s.rate, loopFrom: loopFrom, startAt: startAt, gen: generation });
      return generation;
    }

    // New frames for the song playing, changed while it plays (UIX-024): the
    // music goes on without a break from the frame at the same place.
    // settings: { loopFrom, map }
    //   map  for each frame of the list playing, and one more for its end,
    //        the frame of the new list that sounds in its place
    // Returns the number of the new list. Nothing happens if nothing plays.
    var lastLength = 0;
    function replace(frames, settings) {
      requireStarted();
      var s = settings || {};
      var chipFrames = asChipFrames(frames, chips);
      var loopFrom = loopOf(s, chipFrames);
      var map = s.map;
      if (!map || typeof map.length !== 'number' || map.length !== lastLength + 1) throw new RangeError('map must give a frame for each frame playing and one for the end');
      generation += 1;
      lastLength = chipFrames[0].length;
      send({ type: 'replace', chipFrames: chipFrames, loopFrom: loopFrom, map: map, gen: generation });
      return generation;
    }

    function stop() {
      if (method) send({ type: 'stop' });
    }

    // Sets one chip's registers at once, to hear a note or a sound.
    function audition(registers, chip) {
      requireStarted();
      engine.checkFrames([registers]);
      var index = chip || 0;
      if (!(index >= 0 && index < chips)) throw new RangeError('no such chip');
      send({ type: 'registers', chip: index, registers: registers });
    }

    // The listening mask for mute and solo (ayumi.js, listenFrame), or null
    // for none. It changes only what is heard, from the next frame on, and
    // stays for whatever is played after. Before start() it is kept and
    // sent once the player has started.
    var listening = null;
    function listen(mask) {
      listening = mask || null;
      if (method) send({ type: 'listen', mask: listening });
    }

    function on(name, fn) {
      if (!listeners[name]) throw new RangeError('unknown event ' + name);
      listeners[name].push(fn);
      return function () { listeners[name] = listeners[name].filter(function (f) { return f !== fn; }); };
    }

    // Asks the browser to run sound again. Safe before start and after close.
    function resume() {
      if (!ctx || closed || ctx.state === 'closed') return Promise.resolve();
      return Promise.resolve(ctx.resume()).then(function () {}, function () {});
    }

    function info() {
      return {
        started: !!method,
        method: method,
        sampleRate: ctx ? ctx.sampleRate : null,
        state: ctx ? ctx.state : 'not started',
        chips: chips,
        // Times the fallback's queue ran dry. Always 0 on the audio thread.
        underruns: underruns,
        // Seconds between a change and hearing it, on the fallback route.
        fallbackDelay: method === 'queued buffers' ? lookahead() : 0
      };
    }

    function close() {
      closed = true;
      if (timer !== null) { win.clearTimeout(timer); timer = null; }
      queued.forEach(function (src) { try { src.stop(); } catch { /* already finished */ } });
      queued = [];
      if (node) { try { node.disconnect(); } catch { /* already gone */ } }
      var done = ctx ? ctx.close() : Promise.resolve();
      return Promise.resolve(done).then(function () {}, function () {});
    }

    return {
      start: start,
      play: play,
      replace: replace,
      stop: stop,
      audition: audition,
      listen: listen,
      resume: resume,
      on: on,
      info: info,
      close: close,
      // For tests and meters: the audio context and the node all sound
      // passes through. Null until start() resolves.
      get context() { return ctx; },
      get output() { return output; }
    };
  }

  engine.PLAYER_PROCESSOR_NAME = PROCESSOR_NAME;
  engine.playerWorkletText = WORKLET_TEXT;
  engine.loadAudioThread = loadAudioThread;
  engine.createPlayer = createPlayer;
  engine.PLAYER_TIMING = Object.freeze({
    chunkSeconds: CHUNK_SECONDS, pumpMs: PUMP_MS,
    lookaheadVisible: LOOKAHEAD_VISIBLE, lookaheadHidden: LOOKAHEAD_HIDDEN
  });
})();
