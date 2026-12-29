// SPDX-License-Identifier: GPL-3.0-or-later
// WAV sound files (.wav): writing (FMT-007, ENG-007). Register frames are
// turned into sound by the same chip code that plays them live (the frame
// mixer in src/engine/ayumi.js), so the file holds what is heard. Layout
// from docs/04-file-formats.md, "WAV"; no third-party code.
//
//   "RIFF", size of the rest (4), "WAVE"
//   "fmt ", 16 (4), 1 = whole numbers (2), channels (2), samples a second (4),
//           bytes a second (4), bytes for one sample of every channel (2),
//           bits a sample (2)
//   "data", size (4), the samples: left then right, low byte first
//
// As fractions (bits: 'float') the "fmt " part is 18 long with 3 in place
// of 1 and two zero bytes on the end, and a "fact" part giving the number
// of samples comes before "data".
//
//   exportWAV(frames, options)          one chip
//   exportWAVChips(chipFrames, options) one list of frames per chip, mixed
//     -> { ok: true, bytes, sampleRate, channels, bits, samples, seconds,
//          peak, clipped, warnings } or { ok: false, error }
//     options: { clock, chipClocks, rate, chipType, stereo, chipStereo, stereoWidth,   as the renderer's
//                machine, output (its output stage, as the renderer's),
//                sampleRate (44,100), bits (16, 24 or 'float'),
//                loopFrame, loops (0), fadeSeconds (0),
//                tags: { title, author } (written as the file's INFO list:
//                INAM and IART, in UTF-8; an empty one is left out) }
//   encodeWAV({ left, right, sampleRate }, { bits }) -> the same, from
//     samples already made; right left out or null gives one channel
//   writeWAV(frames, options) -> the bytes, or throws
//   exportWAVChipsInThreads(chipFrames, options, run) -> a Promise of
//     exportWAVChips's answer, the file written in a render thread
//     (src/engine/threads.js) so the page is not held; in the page where no
//     thread will start. The writing is one stand-alone function (wavCode)
//     that the page and the thread both run, so the bytes are the same.
//   wavPlan(chipFrames, options) -> { ok: true, plan } or { ok: false, error }:
//     the checked plan a thread is sent; writeWAVPlansInThreads(plans, run)
//     writes several side by side (the stems)
//
// Pure: no page, no sound output. Loaded on first use; needs the engine.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var formats = App.formats = App.formats || {};

  // The reference machine's real frame rate (the 128K's, 50.0212 a second;
  // ENG-010, ENG-011), from the machine table.
  var DEFAULT_RATE = App.core.frameRate(App.core.machines.listed()[0].id);
  var DEFAULT_SAMPLE_RATE = 44100;     // the rate of an audio CD: what a WAV most often is
  // Samples made at a time, so a long song never needs all its sound in
  // memory as fractions as well as in the file. [A: one second at the
  // default rate; any size gives the same file.]
  var CHUNK = 44100;
  // The most a file may come to: the format's own limit. Its size fields are
  // 32 bits, so a file cannot be longer than 4 GB less one byte (D0k, 4
  // December 2026: refuse only what passes that). 16-bit stereo at 44,100 a
  // second: 6 h 45 min [C: 4,294,967,295 / 176,400 / 3600 = 6.76 h].
  var MOST_BYTES = 0xffffffff;
  var TOO_LONG = 'The sound is too long for one WAV file (more than 4 GB).';

  // The tags as the bytes of a RIFF "LIST" part of type "INFO" (title as
  // INAM, author as IART), which follows the samples; [] when both are
  // empty. Text is UTF-8, ended by a zero and made even in length.
  function utf8(text) {
    var out = [];
    for (var i = 0; i < text.length; i++) {
      var c = text.charCodeAt(i);
      if (c >= 0xd800 && c < 0xdc00 && i + 1 < text.length) {
        var d = text.charCodeAt(i + 1);
        if (d >= 0xdc00 && d < 0xe000) { c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00); i++; }
      }
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
      else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return out;
  }
  function tagBytes(tags) {
    var t = tags || {};
    var parts = [];
    function add(id, text) {
      var s = typeof text === 'string' ? text.split('').map(function (ch) { return ch.charCodeAt(0) < 32 ? ' ' : ch; }).join('').trim() : '';
      if (!s) return;
      var body = utf8(s);
      body.push(0);
      var size = body.length;
      if (size & 1) body.push(0);
      parts = parts.concat([id.charCodeAt(0), id.charCodeAt(1), id.charCodeAt(2), id.charCodeAt(3), size & 255, (size >>> 8) & 255, (size >>> 16) & 255, (size >>> 24) & 255], body);
    }
    add('INAM', t.title);
    add('IART', t.author);
    if (!parts.length) return [];
    var total = parts.length + 4;
    return [76, 73, 83, 84, total & 255, (total >>> 8) & 255, (total >>> 16) & 255, (total >>> 24) & 255, 73, 78, 70, 79].concat(parts);
  }

  // The file's layout and the writing of the samples, written to stand
  // alone (it names nothing from around it), so the same text runs in a
  // render thread (src/engine/threads.js) and in the page.
  function wavCode() {
    function formatOf(bits) {
      if (bits === undefined || bits === 16) return { bits: 16, bytes: 2, float: false, scale: 32767 };
      if (bits === 24) return { bits: 24, bytes: 3, float: false, scale: 8388607 };
      if (bits === 'float' || bits === 32) return { bits: 32, bytes: 4, float: true, scale: 1 };
      return null;
    }

    // The file with its headers and room for the samples. -> { bytes, view, at }
    // tail: the bytes that follow the samples (the tags' LIST part), or none.
    function begin(format, channels, sampleRate, samples, tail) {
      var dataBytes = samples * channels * format.bytes;
      var pad = dataBytes & 1;                       // every part of the file is an even number of bytes
      var headBytes = format.float ? 58 : 44;
      var after = tail && tail.length ? tail : [];
      var bytes = new Uint8Array(headBytes + dataBytes + pad + after.length);
      for (var k = 0; k < after.length; k++) bytes[headBytes + dataBytes + pad + k] = after[k];
      var view = new DataView(bytes.buffer);
      var at = 0;
      var text = function (s) { for (var i = 0; i < s.length; i++) bytes[at++] = s.charCodeAt(i); };
      var u32 = function (v) { view.setUint32(at, v, true); at += 4; };
      var u16 = function (v) { view.setUint16(at, v, true); at += 2; };
      text('RIFF'); u32(bytes.length - 8); text('WAVE');
      text('fmt '); u32(format.float ? 18 : 16);
      u16(format.float ? 3 : 1);
      u16(channels);
      u32(sampleRate);
      u32(sampleRate * channels * format.bytes);
      u16(channels * format.bytes);
      u16(format.bits);
      if (format.float) {
        u16(0);                                      // no further format details
        text('fact'); u32(4); u32(samples);
      }
      text('data'); u32(dataBytes);
      return { bytes: bytes, view: view, at: at };
    }

    // Writes `count` samples from left (and right) where the file has got
    // to. fadeFrom: which sample of the fade the first one is, or -1 for no
    // fade. Sample s of a fade of `fade` samples is multiplied by
    // (fade - s - 1) / fade, so the last one is silent.
    function put(file, format, left, right, count, state, fadeFrom, fade) {
      var view = file.view;
      var at = file.at;
      var scale = format.scale;
      for (var i = 0; i < count; i++) {
        var g = fadeFrom < 0 ? 1 : (fade - (fadeFrom + i) - 1) / fade;
        for (var c = 0; c < (right ? 2 : 1); c++) {
          var v = (c ? right[i] : left[i]) * g;
          var size = Math.abs(v);
          if (size > state.peak) state.peak = size;
          if (format.float) { view.setFloat32(at, v, true); at += 4; continue; }
          // Full scale is the largest whole number the sample holds, the
          // same up and down, and a value exactly half way between two
          // steps goes away from zero either side. No noise is added: the
          // same song always gives the same file.
          var n = v < 0 ? -Math.round(-v * scale) : Math.round(v * scale);
          if (n > scale) { n = scale; state.clipped += 1; }
          else if (n < -scale) { n = -scale; state.clipped += 1; }
          if (format.bytes === 2) { view.setInt16(at, n, true); at += 2; }
          else { view.setUint8(at, n & 0xff); view.setUint8(at + 1, (n >> 8) & 0xff); view.setUint8(at + 2, (n >> 16) & 0xff); at += 3; }
        }
      }
      file.at = at;
    }

    // Renders the song and writes the file: plan is wavPlan's.
    // -> { bytes, peak, clipped }
    function write(made, plan) {
      var format = formatOf(plan.bits);
      var mixer = new made.FrameMixer(plan.mixer);
      var samples = plan.samples;
      var fade = plan.fade;
      var fadeStart = samples - fade;
      var file = begin(format, plan.channels, plan.sampleRate, samples, plan.tail);
      var state = { peak: 0, clipped: 0 };
      mixer.play(plan.chips, plan.rate, plan.loopFrom);
      var left = new Float32Array(Math.min(plan.chunk, samples));
      var right = plan.channels === 2 ? new Float32Array(left.length) : null;
      for (var done = 0; done < samples; done += left.length) {
        var count = Math.min(left.length, samples - done);
        mixer.render(left, right, count, 0);
        if (fade && done + count > fadeStart) {
          var first = Math.max(done, fadeStart);
          if (first > done) put(file, format, left, right, first - done, state, -1, 0);
          put(file, format, left.subarray(first - done), right ? right.subarray(first - done) : null, done + count - first,
            state, first - fadeStart, fade);
        } else {
          put(file, format, left, right, count, state, -1, 0);
        }
      }
      return { bytes: file.bytes, peak: state.peak, clipped: state.clipped };
    }

    return { formatOf: formatOf, begin: begin, put: put, write: write };
  }
  var W = wavCode();
  var formatOf = W.formatOf;
  // The work a render thread runs: one plan, one file.
  var WAV_WORK = '(function () { var w = (' + wavCode.toString() + ')(); return function (made, plan) { return w.write(made, plan); }; })()';

  function finish(bytes, format, channels, sampleRate, samples, state) {
    var warnings = [];
    if (state.clipped) {
      // wav.export.clipped
      warnings.push((state.clipped === 1 ? '1 sample was' : state.clipped + ' samples were') +
        ' louder than the file can hold and ' + (state.clipped === 1 ? 'is' : 'are') + ' held at full level.');
    }
    return {
      ok: true, bytes: bytes, sampleRate: sampleRate, channels: channels,
      bits: format.float ? 'float' : format.bits, samples: samples, seconds: samples / sampleRate,
      peak: state.peak, clipped: state.clipped, warnings: warnings
    };
  }

  function wholeRate(v) { return typeof v === 'number' && v === Math.floor(v) && v >= 1 && v <= 0xffffffff; }

  // sound: { left, right, sampleRate }; right may be left out for one channel.
  function encodeWAV(sound, options) {
    var o = options || {};
    var format = formatOf(o.bits);
    if (!format) return { ok: false, error: 'A WAV file is written with 16 or 24 bits a sample, or as fractions ("float").' };
    if (!sound || !sound.left || typeof sound.left.length !== 'number') return { ok: false, error: 'There is no sound to write.' };
    var right = sound.right || null;
    if (right && right.length !== sound.left.length) return { ok: false, error: 'The left and right sides are not the same length.' };
    if (!wholeRate(sound.sampleRate)) return { ok: false, error: 'The sample rate must be a whole number of samples a second.' };
    var channels = right ? 2 : 1;
    var samples = sound.left.length;
    if (58 + tagBytes(o.tags).length + samples * channels * format.bytes + 1 > MOST_BYTES) return { ok: false, error: TOO_LONG };
    var tail = tagBytes(o.tags);
    var file = W.begin(format, channels, sound.sampleRate, samples, tail);
    var state = { peak: 0, clipped: 0 };
    W.put(file, format, sound.left, right, samples, state, -1, 0);
    return finish(file.bytes, format, channels, sound.sampleRate, samples, state);
  }

  // Everything the writing needs, checked: -> { ok: true, plan } or
  // { ok: false, error }. The plan holds plain values only, so it can be
  // sent to a render thread.
  function wavPlan(chipFrames, options) {
    var o = options || {};
    var engine = App.engine;
    if (!engine || !engine.FrameMixer) return { ok: false, error: 'The sound engine is not loaded.' };
    if (!Array.isArray(chipFrames) || chipFrames.length === 0 || !Array.isArray(chipFrames[0])) {
      return { ok: false, error: 'There are no register frames to write.' };
    }
    var frameCount = chipFrames[0].length;
    for (var c = 0; c < chipFrames.length; c++) {
      if (!Array.isArray(chipFrames[c]) || chipFrames[c].length !== frameCount) return { ok: false, error: 'Every chip needs the same number of frames.' };
      for (var k = 0; k < frameCount; k++) {
        if (!chipFrames[c][k] || chipFrames[c][k].length !== 14) return { ok: false, error: 'Frame ' + k + ' does not hold 14 register values.' };
      }
    }
    var format = formatOf(o.bits);
    if (!format) return { ok: false, error: 'A WAV file is written with 16 or 24 bits a sample, or as fractions ("float").' };
    var sampleRate = o.sampleRate === undefined ? DEFAULT_SAMPLE_RATE : o.sampleRate;
    var rate = o.rate === undefined ? DEFAULT_RATE : o.rate;
    var loops = o.loops === undefined ? 0 : o.loops;
    var fadeSeconds = o.fadeSeconds === undefined ? 0 : o.fadeSeconds;
    var loopFrame = o.loopFrame === undefined || o.loopFrame === null ? null : o.loopFrame;
    if (!wholeRate(sampleRate)) return { ok: false, error: 'The sample rate must be a whole number of samples a second.' };
    if (!(typeof rate === 'number' && rate > 0 && rate < Infinity)) return { ok: false, error: 'The player rate must be above zero.' };
    if (!(typeof loops === 'number' && loops === Math.floor(loops) && loops >= 0)) return { ok: false, error: 'The number of times to play the loop again must be a whole number, 0 or more.' };
    if (!(typeof fadeSeconds === 'number' && fadeSeconds >= 0 && fadeSeconds < Infinity)) return { ok: false, error: 'The fade must be 0 seconds or longer.' };
    if (loopFrame !== null && !(typeof loopFrame === 'number' && loopFrame === Math.floor(loopFrame) && loopFrame >= 0 && loopFrame < frameCount)) {
      return { ok: false, error: 'The loop frame must be one of the frames of the music.' };
    }
    if (loops > 0 && loopFrame === null) return { ok: false, error: 'The music has no loop to play again.' };

    // The engine says what it cannot do by throwing (a stereo layout it
    // does not have, a sample rate too low for the chip clock).
    var mixer;
    try {
      mixer = engine.mixerOptions({
        clock: o.clock === undefined ? App.core.machines.clockOf(o.machine) : o.clock, chipClocks: o.chipClocks, sampleRate: sampleRate, chipType: o.chipType,
        stereo: o.stereo, chipStereo: o.chipStereo, stereoWidth: o.stereoWidth, machine: o.machine, output: o.output
      }, chipFrames.length);
      new engine.FrameMixer(mixer);
    } catch (e) {
      return { ok: false, error: 'The sound cannot be made: ' + e.message + '.' };
    }
    // In mono both sides are the same: one channel is written.
    var channels = o.stereo === 'MONO' ? 1 : 2;

    // The song once through, then the part from the loop frame to the end
    // as many more times as asked. Placed from the start, so it never drifts.
    var played = frameCount + loops * (loopFrame === null ? 0 : frameCount - loopFrame);
    var samples = Math.round(played * sampleRate / rate);
    var tail = tagBytes(o.tags);
    if (!(58 + tail.length + samples * channels * format.bytes + 1 <= MOST_BYTES)) return { ok: false, error: TOO_LONG };
    // The fade: a straight line down to silence over the last seconds asked for.
    var fade = Math.min(samples, Math.round(fadeSeconds * sampleRate));
    return {
      ok: true,
      plan: {
        mixer: mixer, chips: chipFrames, rate: rate, loopFrom: loops > 0 ? loopFrame : -1, sampleRate: sampleRate,
        samples: samples, channels: channels, bits: format.float ? 'float' : format.bits, fade: fade, chunk: CHUNK, tail: tail
      }
    };
  }

  // Whether a WAV of this many frames, played so many times, fits the
  // format's limit, said before any sound is made (the ready check).
  // options: the writer's (bits, sampleRate, rate, loops, stereo, tags).
  // -> { fits, bytes, most }
  function wavFits(frameCount, options) {
    var o = options || {};
    var format = formatOf(o.bits);
    if (!format) return { fits: true, bytes: 0, most: MOST_BYTES };
    var sampleRate = o.sampleRate === undefined ? DEFAULT_SAMPLE_RATE : o.sampleRate;
    var rate = o.rate === undefined ? DEFAULT_RATE : o.rate;
    var loops = o.loops === undefined ? 0 : o.loops;
    var loopFrame = o.loopFrame === undefined || o.loopFrame === null ? null : o.loopFrame;
    var played = frameCount + (loopFrame === null ? 0 : loops * (frameCount - loopFrame));
    var channels = o.stereo === 'MONO' ? 1 : 2;
    var bytes = 58 + tagBytes(o.tags).length + Math.round(played * sampleRate / rate) * channels * format.bytes + 1;
    return { fits: bytes <= MOST_BYTES, bytes: bytes, most: MOST_BYTES };
  }

  // A plan written: -> exportWAVChips's answer.
  function finishPlan(plan, written) {
    return finish(written.bytes, formatOf(plan.bits), plan.channels, plan.sampleRate, plan.samples, { peak: written.peak, clipped: written.clipped });
  }

  // Can a WAV hold this? (core/frame.js) It writes every chip and no
  // writes inside a frame.
  var HOLDS = Object.freeze({ chips: Infinity, extras: false });
  function holds(heard) { return App.core.frame.canHold(HOLDS, heard); }

  function exportWAVChips(chipFrames, options) {
    // The producer's whole result: checked first (core/frame.js), then
    // every chip's frames.
    if (chipFrames && !Array.isArray(chipFrames) && Array.isArray(chipFrames.chips)) {
      var held = holds(chipFrames);
      if (!held.ok) return held;
      chipFrames = chipFrames.chips;
    }
    var p = wavPlan(chipFrames, options);
    if (!p.ok) return p;
    return finishPlan(p.plan, W.write(App.engine, p.plan));
  }

  // The same in a render thread, so the page is not held while it is made:
  // -> a Promise of exportWAVChips's answer. Where no thread will start the
  // page writes it. run: { window (for tests) }
  function exportWAVChipsInThreads(chipFrames, options, run) {
    var p = wavPlan(chipFrames, options);
    if (!p.ok) return Promise.resolve(p);
    return writeInThreads([p.plan], run).then(function (got) { return got[0]; }, failed);
  }

  // Plans written side by side in render threads, or in the page where no
  // thread will start. -> a Promise of exportWAVChips's answers, in order.
  function writeInThreads(plans, run) {
    var engine = App.engine;
    var going = typeof engine.runInThreads === 'function' ? engine.runInThreads(WAV_WORK, plans, { window: (run || {}).window }) : Promise.resolve(null);
    return going.then(function (got) {
      return plans.map(function (plan, i) { return finishPlan(plan, got ? got[i] : W.write(engine, plan)); });
    });
  }
  function failed(e) { return { ok: false, error: 'The sound cannot be made: ' + ((e && e.message) || String(e)) + '.' }; }


  function exportWAV(frames, options) {
    if (!Array.isArray(frames)) return { ok: false, error: 'There are no register frames to write.' };
    return exportWAVChips([frames], options);
  }

  function writeWAV(frames, options) {
    var r = exportWAV(frames, options);
    if (!r.ok) throw new Error(r.error);
    return r.bytes;
  }

  formats.encodeWAV = encodeWAV;
  formats.exportWAV = exportWAV;
  formats.holds = formats.holds || {};
  formats.holds.wav = holds;
  formats.exportWAVChips = exportWAVChips;
  formats.wavFits = wavFits;
  formats.exportWAVChipsInThreads = exportWAVChipsInThreads;
  formats.wavPlan = wavPlan;
  formats.finishWAVPlan = finishPlan;
  formats.writeWAVPlansInThreads = writeInThreads;
  formats.WAV_WORK = WAV_WORK;
  formats.writeWAV = writeWAV;
})();
