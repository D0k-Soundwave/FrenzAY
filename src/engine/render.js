// SPDX-License-Identifier: GPL-3.0-or-later
// Offline rendering: register frames in, sound samples out (ENG-001, ENG-007).
// Used for WAV export, for tests, and for hearing an exported file. Live
// playback uses the same chip code (ayumi.js), so what is heard is what
// is rendered.
//
// A register frame is 14 values, R0 to R13, applied once per player frame.
// R13 = 0xFF means "do not write the envelope shape" (no envelope restart).
//
// Pure: no page, no sound output.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var engine = App.engine = App.engine || {};

  var REGISTERS = 14;

  // The spread used when none is given: the same as a new song's (ENG-004).
  var DEFAULT_STEREO = 'ACB';

  // Where each channel sits, 0 = left, 1 = right, for a stereo mode and a
  // width from 0 (all in the centre) to 1 (the side channels fully apart).
  //   ACB: A left, B right, C centre.   ABC: A left, B centre, C right.
  function pansFor(stereo, width) {
    if (stereo === undefined) stereo = DEFAULT_STEREO;
    var w = width === undefined ? 1 : width;
    if (!(w >= 0 && w <= 1)) throw new RangeError('stereoWidth must be 0 to 1');
    var left = 0.5 - w / 2;
    var right = 0.5 + w / 2;
    if (stereo === 'MONO') return [0.5, 0.5, 0.5];
    if (stereo === 'ABC') return [left, 0.5, right];
    if (stereo === 'ACB') return [left, right, 0.5];
    throw new RangeError('stereo must be ABC, ACB or MONO');
  }

  // How much of each channel reaches each side (ENG-004), as stereo
  // hardware is wired: a channel on one side is at full level there and
  // silent on the other; the channel in the centre is at full level in
  // both. It is not turned down for being in the middle. As a side channel
  // is brought in (a narrower width) its far side rises towards full and
  // its near side stays at full; at width 0, and in mono, all three are at
  // full level in both sides.
  //   left = the smaller of 1 and 2 x (1 - position); right = of 1 and 2 x position.
  function levelsFor(stereo, width) {
    var pans = pansFor(stereo, width);
    return {
      left: pans.map(function (p) { return Math.min(1, 2 * (1 - p)); }),
      right: pans.map(function (p) { return Math.min(1, 2 * p); })
    };
  }

  // The most one side can receive, in channels at full level: the larger of
  // the two sides' totals. 2 for ACB and ABC at full width (a side channel
  // and the centre one); 3 in mono and at width 0; 3 - width in between.
  // levels may be a list, one for each chip (chips of different layouts,
  // ENG-004): each side's total is then over every chip's channels.
  function mostASideReceives(levels) {
    var list = Array.isArray(levels) ? levels : [levels];
    var left = 0, right = 0;
    list.forEach(function (l) {
      left += l.left[0] + l.left[1] + l.left[2];
      right += l.right[0] + l.right[1] + l.right[2];
    });
    return Math.max(left, right);
  }

  // The output level, set so that one chip can never pass full scale,
  // whatever the song does. Worked out, not chosen:
  //   - A side receives at most mostASideReceives() channels at full level.
  //   - The chip's output filter rings on sharp edges, so its output can go
  //     beyond its input by up to the sum of the sizes of its taps (about
  //     1.774); and removing the steady offset can move the signal by its
  //     whole range. Together the output stays within that many times the sum.
  // So the gain is 1 / (2 x 1.774) = 0.282 for ACB and ABC at full width
  // and 1 / (3 x 1.774) = 0.188 in mono. In mono one channel therefore
  // comes out at two thirds of the level it has in its side in stereo: three
  // channels share the one output, where a stereo side never holds more
  // than two.
  // This is the true worst case, which ordinary music does not reach, so
  // the level is on the quiet side. Raising it is a loudness decision
  // (OPT-003), to be made by measuring real songs, not by lowering this
  // guarantee by guess.
  function headroomGain(levels) {
    return 1 / (mostASideReceives(levels) * engine.FILTER_ABS_SUM);
  }
  // The gain for the default spread at full width.
  var HEADROOM_GAIN = headroomGain(levelsFor(DEFAULT_STEREO, 1));

  function checkFrames(frames) {
    if (!Array.isArray(frames)) throw new TypeError('frames must be a list of register frames');
    for (var i = 0; i < frames.length; i++) {
      if (!frames[i] || frames[i].length !== REGISTERS) throw new RangeError('frame ' + i + ' must hold 14 register values');
    }
  }

  // chipFrames: one list of register frames per chip, all the same length.
  // options: { clock, chipClocks, sampleRate, rate, chipType, stereo,
  //            chipStereo, stereoWidth, machine, output }
  //   chipClocks a clock in Hz for each chip (App.core.soundOf gives it
  //             for a song whose chips differ in clock); one left out
  //             takes `clock`
  //   chipStereo a stereo layout (ABC, ACB or MONO) for each chip
  //             (App.core.soundOf); one left out takes `stereo`
  //   machine   the machine table's id: its output stage is used (the
  //             reference machine's when left out)
  //   output    { lowPassHz } outright, in place of the machine's
  //   rate      player frames a second: the machine's real rate, from
  //             App.core.rateOf(song) (50.0212 on a 128K, 48.828125 on a Pentagon)
  //   chipType  a live chip's id (AY or YM, core/chips.js), or a list with
  //             one per chip
  // Returns { left, right, sampleRate }: Float32Array samples.
  function renderOfflineChips(chipFrames, options) { return runAll(renderOfflineChipsSteps(chipFrames, options)); }
  // The same in steps: it hands back before each RENDER_BLOCK samples, so a
  // page working through many renders (Copy a sound for each sample of a
  // MOD import) can answer a click between them. The mixer carries on from
  // where it stopped, as live playback's blocks do, so the samples are the
  // same as in one go.
  //   RENDER_BLOCK 2048 samples [C: Copy a sound's hiss table, 31 renders
  //   of 8 frames, 218,736 samples, took 66 ms in Node [M, 4 December
  //   2026], 0.3 us a sample; Firefox ran such steps up to 2.2 times as
  //   long as Chromium (207 against 95 ms [M]), so about 0.7 us a sample
  //   and 2,048 samples about 1.4 ms, far under the 50 ms a step may hold
  //   the page].
  var RENDER_BLOCK = 2048;
  function* renderOfflineChipsSteps(chipFrames, options) {
    var o = options || {};
    if (!Array.isArray(chipFrames) || chipFrames.length === 0) throw new TypeError('at least one chip is needed');
    if (!(o.rate > 0)) throw new RangeError('rate must be above zero');
    if (!(o.sampleRate > 0)) throw new RangeError('sampleRate must be above zero');
    var frameCount = chipFrames[0].length;
    chipFrames.forEach(function (frames) {
      checkFrames(frames);
      if (frames.length !== frameCount) throw new RangeError('every chip needs the same number of frames');
    });
    var mixer = new engine.FrameMixer(mixerOptions(o, chipFrames.length));

    // Frame boundaries are placed from the start of the song, not added up
    // frame by frame, so rounding never drifts: 50 frames at 50 a second are
    // exactly one second of samples. The timing itself is in FrameMixer
    // (ayumi.js), the same code live playback uses.
    var total = Math.round(frameCount * o.sampleRate / o.rate);
    var left = new Float32Array(total);
    var right = new Float32Array(total);
    mixer.play(chipFrames, o.rate, -1);
    for (var at = 0; at < total; at += RENDER_BLOCK) {
      yield;
      mixer.render(left, right, Math.min(RENDER_BLOCK, total - at), at);
    }
    return { left: left, right: right, sampleRate: o.sampleRate };
  }
  function runAll(steps) {
    var r = steps.next();
    while (!r.done) r = steps.next();
    return r.value;
  }

  // What a FrameMixer needs, from the options the renderer and the live
  // player both take. Plain values only, so it can be sent to the audio thread.
  function mixerOptions(o, chipCount) {
    var types = [];
    for (var c = 0; c < chipCount; c++) {
      var type = (Array.isArray(o.chipType) ? o.chipType[c] : o.chipType) || App.core.chips.reference().id;
      if (!App.core.chips.playable(type)) throw new RangeError('chipType must be AY or YM');
      types.push(type);
    }
    // A clock for each chip: chipClocks[c] where given, else the one clock.
    var clocks = [];
    for (c = 0; c < chipCount; c++) {
      var clock = Array.isArray(o.chipClocks) && o.chipClocks[c] !== undefined ? o.chipClocks[c] : o.clock;
      if (!(clock > 0)) throw new RangeError('clock must be above zero');
      clocks.push(clock);
    }
    // A stereo layout for each chip (ENG-004): chipStereo[c] where given,
    // else the one layout; the one width for every chip.
    var stereos = [];
    for (c = 0; c < chipCount; c++) {
      stereos.push(Array.isArray(o.chipStereo) && o.chipStereo[c] !== undefined ? o.chipStereo[c] : o.stereo);
    }
    var differ = stereos.some(function (s) { return (s || DEFAULT_STEREO) !== (stereos[0] || DEFAULT_STEREO); });
    var levels = levelsFor(stereos[0], o.stereoWidth);
    var out = {
      clock: clocks[0],
      chipClocks: clocks,
      sampleRate: o.sampleRate,
      chipTypes: types,
      levels: levels,
      gain: headroomGain(levels) / chipCount,
      lowPassHz: lowPassOf(o)
    };
    // Only chips that differ in layout get levels each, and the gain from
    // the most one side receives over every chip (ENG-013): every chip in
    // one layout keeps the gain above, so such a song sounds as it did.
    if (differ) {
      out.chipLevels = stereos.map(function (s) { return levelsFor(s, o.stereoWidth); });
      out.gain = headroomGain(out.chipLevels);
    }
    return out;
  }

  // The machine's output stage (machines.js, `output`): given outright as
  // `output`, or the machine's (`machine`, an id of the machine table), or
  // the reference machine's when neither is given. 0 where the table is
  // not loaded or the machine has none.
  function lowPassOf(o) {
    var stage = o.output;
    if (stage === undefined || stage === null) {
      var table = App.core && App.core.machines;
      var row = table ? table.machine(o.machine || table.listed()[0].id) : null;
      if (row && !row.output && row.as) row = table.machine(row.as);
      stage = row && row.output ? row.output : null;
    }
    if (!stage) return 0;
    var hz = stage.lowPassHz === undefined ? 0 : stage.lowPassHz;
    if (typeof hz !== 'number' || !(hz >= 0) || hz === Infinity) throw new RangeError('the output low-pass must be 0 or more hertz');
    return hz;
  }

  // One chip: frames is a list of register frames.
  function renderOffline(frames, options) {
    return renderOfflineChips([frames], options);
  }
  function renderOfflineSteps(frames, options) { return renderOfflineChipsSteps([frames], options); }

  engine.mixerOptions = mixerOptions;
  engine.checkFrames = checkFrames;
  engine.HEADROOM_GAIN = HEADROOM_GAIN;
  engine.DEFAULT_STEREO = DEFAULT_STEREO;
  engine.pansFor = pansFor;
  engine.levelsFor = levelsFor;
  engine.mostASideReceives = mostASideReceives;
  engine.headroomGain = headroomGain;
  engine.renderOffline = renderOffline;
  engine.renderOfflineChips = renderOfflineChips;
  engine.renderOfflineSteps = renderOfflineSteps;
  engine.renderOfflineChipsSteps = renderOfflineChipsSteps;
  engine.RENDER_BLOCK = RENDER_BLOCK;
})();
