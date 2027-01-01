// SPDX-License-Identifier: GPL-3.0-or-later
// Copy a sound (SND-010): a note or a hit in a recording measured frame by
// frame at the machine's own frame rate (ENG-011), written as an ordinary
// sound of the library (docs/02-architecture.md, "A sound, as the planner
// plays it"), and how close the chip's copy is to the recording. The copy
// is always played by the app's own planner and sound engine, so what is
// scored is what the song will play. Our own code; pure.
//
// How a sound is copied:
//   1. each frame's loudness (as a chip level, by the engine's own volume
//      curve, read from the engine), pitch, and how much of it is hiss;
//   2. the note is the pitch the sound settles on; pitch movement before
//      that is a slide in or pitch steps, and a steady wobble after it is
//      vibrato;
//   3. four kinds are made and played: plain tone, tone with hiss, the buzz
//      and the buzz with tone; the closest is kept. A buzz sound carries the
//      plain tone as its Lite version.
//
// How close (0 to 100) weighs what ears notice most: loudness over time and
// pitch over time first, tone colour after them. Every 10 ms both
// recordings are read as their loudness (bands a sixth of an octave wide,
// weighted as the ear weighs pitch by the A curve, counted only over the
// range of levels the chip can play), their pitch, and their tone colour
// (each band's share of that loudness). The score adds the share of
// loudness the two have in common over time, the loudness during which
// their pitches agree, and the loudness during which their tone colours
// agree, in the parts of WEIGHT.
//
// Figures ([P] published, [C] computed, [A] chosen; [M] measured 29
// November 2026 on the recordings of tests/helpers/recordings.js):
//   RANGE_DB 45 [C]: 15 chip levels of 3 dB (src/core/volume.js).
//   STEP_S 0.01 [A]: half a chip frame, so a level held for one frame shows.
//   SHIFT 2 [C]: the copy may sit up to 2 steps, 20 ms, either way: a
//     recording's notes do not start on our frame's edge.
//   BAND 2^(1/6) [A]: bands a sixth of an octave wide, never narrower
//     than 21.5 Hz: narrow enough that a saw's even harmonics show beside a
//     square's odd ones.
//   A curve [P]: IEC 61672-1:2013, the A frequency weighting.
//   HISS 0.5 [A]: a frame less periodic than this has no pitch (the same
//     line as a hit in notes.js).
//   FLAT 0.02, SURE 0.8 [M]: a frame is hiss where its spectrum from 300 Hz
//     to 8 kHz is filled this evenly (0 = a few peaks, 1 = every bin alike)
//     and it is less periodic than SURE. Measured: notes, a plucked string
//     and a kick 0.003 or less; the chip's hiss 0.086 (its lowest pitches)
//     to 0.63; tone and hiss together 0.46. A low buzz fills the spectrum
//     too (0.04 to 0.09) but repeats exactly (0.89 or more), where hiss
//     reads 0.62 or less.
//   LOUDNESS 0.3 [P]: Stevens' power law, loudness as intensity to the 0.3.
//   CLEARLY 3 [A]: a less simple kind is kept only where it is at least 3
//     points closer.
//   SETTLED 35 cents [A]: within this of the note for three frames, the
//     pitch has arrived; MOVED 50 cents [A]: less movement than a quarter
//     tone before that is not copied.
//   SLIDE_MOST 400 cents [A]: a wider move is written as pitch steps.
//   WOBBLE 8 cents [A]: a steadier pitch than this has no vibrato; 3 to 10
//     Hz is looked at [A: slower is a slide, faster is roughness].
//   STEADY 8 frames [A]: a level held this long (0.16 s) is a held note,
//     written as a loop.
//   WEIGHT loudness 0.4, pitch 0.4, colour 0.2 [A]: loudness and pitch
//     over time count twice what tone colour does, so a copy that sounds
//     recognisably like the recording scores like it. Measured before and
//     after on the same set: a sine note against the same note with eight
//     harmonics 27 then 85, against itself a semitone up 62 then 55.
//   A tool may weigh the three parts another way (closenessHeard's
//   weight, as shares of their sum); the app always uses WEIGHT.
//   PITCH_SAME 25 cents, PITCH_APART 100 cents [A]: two pitches within a
//     quarter of a semitone agree, a semitone apart they have nothing in
//     common, and between the two they agree in part.
//   PITCH_EVERY 2 steps [C]: the pitch is read every 20 ms, a chip frame
//     (two steps of STEP_S).
//   A hit with no pitch copied for the Drums part is a kit's drum: hiss on
//   every sounding frame and no tone. BRIGHT_HISS 4 [C]: the Rock kit's
//   hi-hats and crash hiss at 1 to 4, its snare and clap at 5 and 7, so a
//   hiss pitch of 4 or under is a hi-hat or a cymbal, above it a snare.
//   SHORT_HAT 6 frames, OPEN_HAT 18 frames [A]: between the Rock kit's
//   hi-hat (3 frames), open hi-hat (11) and crash (27). NEAR_HISS 4 [A]:
//   the hiss pitch read from a few frames is rough (a frame's brightness
//   moves by about 300 Hz either way, where pitches 1 and 5 read about 400 Hz apart [M]), so
//   the pitches 4 either side are tried and the closest kept.
//   A frame's level is read with any straight drift taken out as well as
//   the offset: a level that changes leaves a drift behind it while the
//   output's offset settles (the engine's 1,024 samples, 23 ms at 44.1 kHz
//   [C]). Measured: the Rock kit's hi-hat, levels 12 6 1, read 15 11 7 2
//   with the offset alone and 15 10 5 with the drift, against 15 9 4.
//   A hit with pitch copied for the Drums part is a kit's drum too: its
//   tone glides from one pitch to another in equal steps of pitch (the
//   kits' own glide), with hiss on its first frames (pitchedDrumSteps). Its kind
//   is read from the pitch it ends on. KICK_BELOW 67 Hz [C]: the
//   geometric middle of the kits' highest kick end (50 Hz, Rock) and lowest
//   tom end (90 Hz, Rock and Chip low toms): sqrt(50 x 90) = 67.
//   LOW_TOM_BELOW 116 Hz [C]: the middle of the Rock kit's low and high tom
//   ends, sqrt(90 x 150) = 116.
//   DRUM_HZ 20 to 2,000 Hz [A]: the pitches a drum's glide is searched
//   over, wider than every kit drum's (40 to 300 Hz). HISS_FRAMES_MOST 4
//   [A]: the kits' toned drums hiss on their first 1 or 2 frames.
//   GLIDE_PASSES 4 [A]: moves of one size tried in turn at most this often.
//   A drum with a tone is kept where it is CLEARLY closer than the drum
//   with hiss alone, as a less simple kind is.
//   ABOVE_HEARING [C]: a hit with no pitch has its tone at the clock / 16,
//     110,838 Hz on a 128K: a part's sound cannot switch its tone off.
//   The work hands back often: each render every engine RENDER_BLOCK
//   samples (src/engine/render.js), the measure and the reading as heard
//   after PITCH_READS pitch reads at most. PITCH_READS 8 [C]: the reading
//   as heard hands back every 8 steps of STEP_S, which read the pitch at 4
//   places (PITCH_EVERY) at up to 2 sizes each; the measure hands back
//   after every 4 frames, at up to 2 sizes each. A read took about 0.5 ms
//   in Node [M: 15 ms for one 0.5 s measure of 27 frames, 4 December 2026],
//   so 8 stay far under the 50 ms a step may hold the page.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var A = App.analysis = App.analysis || {};
  var core = App.core;

  var RANGE_DB = 45;
  var STEP_S = 0.01;
  var SHIFT = 2;
  var LOUDNESS = 0.3;       // [P] Stevens' power law: loudness grows as intensity to the power 0.3
  var CLEARLY = 3;          // points a less simple kind must be closer by to be kept [A]
  var HISS = 0.5;
  var FLAT = 0.02;
  var SURE = 0.8;
  var SETTLED = 35;
  var MOVED = 50;
  var SLIDE_MOST = 400;
  var WOBBLE = 8;
  var STEADY = 8;
  var FLOOR = Math.pow(10, -42 / 20);    // the chip's quietest level beside its loudest [C: 14 x 3 dB]
  var SILENT = 1e-4;
  var WEIGHT = { loudness: 0.4, pitch: 0.4, colour: 0.2 };
  var PITCH_SAME = 25;
  var PITCH_APART = 100;
  var PITCH_EVERY = 2;
  var BRIGHT_HISS = 4;
  var NEAR_HISS = 4;
  var SHORT_HAT = 6;
  var OPEN_HAT = 18;
  var KICK_BELOW = 67;
  var DRUM_HZ = [20, 2000];
  var HISS_FRAMES_MOST = 4;
  var GLIDE_PASSES = 4;
  var LEVEL_MOVES = 2;
  var FEW_PITCHED = 3;
  var LOW_TOM_BELOW = 116;
  var PITCH_READS = 8;
  var MEASURE_FRAMES = 4;

  var defaultMachine = function () { return core.machines.listed()[0].id; };
  var hex = function (levels) { return levels.map(function (l) { return l.toString(16).toUpperCase(); }).join(''); };

  // ---- the engine played ------------------------------------------------
  // The chip's own output, without the machine's output stage (machines.js,
  // `output`): a copy is matched on the chip's sound itself, and the stage
  // is added when it is played [M: with the 128K's 10 kHz low-pass in the
  // match the rock kit's snare copied back read 89% close, against 96%
  // without, 1 December 2026: its hidden body weighs more against its
  // hiss]. withStage: through the machine's output stage, as heard (for
  // the instrument fitting tool, which compares with real recordings).
  function* renderSteps(frames, machine, sampleRate, withStage) {
    var r = yield* App.engine.renderOfflineSteps(frames, { clock: core.machines.chipClock(machine), rate: core.frameRate(machine), sampleRate: sampleRate, chipType: 'AY', stereo: 'MONO',
      machine: machine, output: withStage ? undefined : { lowPassHz: 0 } });
    return A.recording([r.left, r.right], sampleRate);
  }
  // A sound of the library played as one note: `held` frames of `total`.
  // options.anyTuning: the buzz played whatever its tuning (the planner's
  // anyTuning), for judging the sound's shape; a song plays it without.
  // options.outputStage: through the machine's output stage, as heard.
  function playSound(sound, note, held, total, options) { return A.run(playSoundSteps(sound, note, held, total, options)); }
  function* playSoundSteps(sound, note, held, total, options) {
    var o = options || {};
    var machine = o.machine || defaultMachine();
    var input = { machine: machine, length: total, parts: { tune: { sound: sound, notes: [{ note: note, on: 0, off: held }] } } };
    if (o.anyTuning) input.anyTuning = true;
    var plan = App.allocator.plan(input);
    return yield* renderSteps(plan.frames.map(function (f) { return Array.prototype.slice.call(f); }), machine, o.sampleRate || 44100, !!o.outputStage);
  }
  // A kit's drum ({ role, frames: [{ level, hz, noise }] }, the form of
  // App.presets.kits) played as one hit lasting `total` frames.
  function playDrum(drum, total, options) { return A.run(playDrumSteps(drum, total, options)); }
  function* playDrumSteps(drum, total, options) {
    var o = options || {};
    var machine = o.machine || defaultMachine();
    var plan = App.allocator.plan({ machine: machine, length: total, parts: { drums: { kit: { hit: { role: drum.role, frames: drum.frames } }, hits: [{ drum: 'hit', on: 0 }] } } });
    return yield* renderSteps(plan.frames.map(function (f) { return Array.prototype.slice.call(f); }), machine, o.sampleRate || 44100, !!o.outputStage);
  }
  // A copied drum kept in My sounds: a kit of one drum, in the kits' own
  // form (stored in the one sound form at the 128K's clock, as the preset
  // kits are, and read: core.soundForm.drumView), so a hit naming any drum
  // plays it (core.resolveDrum) and a mixed kit can hold it beside any
  // kit's drums.
  function drumKit(drum, options) {
    var o = options || {};
    var frames = drum.frames.map(function (f) { return { level: f.level, hz: f.hz, noise: f.noise }; });
    var d = core.soundForm.drumView(core.soundForm.kitDrum(drum.id, o.name, drum.role, frames, core.soundForm.presetClock()));
    return { id: o.id, name: o.name, main: [d.id], drums: [d] };
  }
  // What kind of kit drum a hit with no pitch is, by its hiss pitch and how
  // many frames it sounds, against the Rock kit's own drums
  // (src/presets/part-sounds.js): its hi-hats and crash hiss at 1 to 4, its
  // snare and clap at 5 and 7; the hi-hat sounds 3 frames, the open hi-hat
  // 11 and the crash 27.
  // What kind of kit drum a hit with pitch is, by the pitch it ends on,
  // against the kits' own drums (src/presets/part-sounds.js): their kicks
  // end at 40 to 50 Hz and their toms at 90 Hz or more.
  function pitchedKindOf(endHz) {
    if (endHz < KICK_BELOW) return { role: 'kick', id: 'kick' };
    if (endHz < LOW_TOM_BELOW) return { role: 'tom', id: 'lowTom' };
    return { role: 'tom', id: 'highTom' };
  }
  function drumKindOf(hissPitch, sounding) {
    if (hissPitch > BRIGHT_HISS) return { role: 'snare', id: 'snare' };
    if (sounding <= SHORT_HAT) return { role: 'hat', id: 'hat' };
    if (sounding <= OPEN_HAT) return { role: 'hat', id: 'openHat' };
    return { role: 'cymbal', id: 'crash' };
  }
  var kept = {};
  // The engine's own volume curve: how loud each chip level is beside level 15.
  // Made once for each machine, in steps (chipLevelsSteps) where a copy runs.
  function chipLevels(machine) { return A.run(chipLevelsSteps(machine)); }
  function* chipLevelsSteps(machine) {
    var key = 'levels ' + machine;
    if (!kept[key]) {
      var frames = [];
      for (var l = 1; l <= 15; l++) for (var n = 0; n < 4; n++) frames.push([200, 0, 0, 0, 0, 0, 0, 0x3e, l, 0, 0, 0, 0, 0xff]);
      var r = yield* renderSteps(frames, machine, 44100);
      var per = r.samples.length / frames.length;
      var out = [0];
      for (l = 1; l <= 15; l++) out.push(A.rmsOf(r.samples, Math.round(((l - 1) * 4 + 1) * per), Math.round(l * 4 * per)));
      kept[key] = out.map(function (v) { return v / out[15]; });
    }
    return kept[key];
  }
  // The chip level nearest an amplitude (1 = the loudest frame).
  function levelFor(amplitude, machine) {
    if (!(amplitude > FLOOR / 2)) return 0;
    var table = chipLevels(machine || defaultMachine());
    var best = 1;
    for (var l = 2; l <= 15; l++) if (Math.abs(Math.log(table[l] / amplitude)) < Math.abs(Math.log(table[best] / amplitude))) best = l;
    return best;
  }
  // Where the weight of a stretch's spectrum lies, 50 Hz to 10 kHz.
  function brightness(x, rate, centre) {
    var size = A.sizeFor(rate, 0.023);
    var w = A.hann(size);
    var re = new Float64Array(size);
    var im = new Float64Array(size);
    for (var i = 0; i < size; i++) { var at = centre - size / 2 + i; re[i] = at >= 0 && at < x.length ? x[at] * w[i] : 0; }
    A.fft(re, im);
    var sum = 0;
    var weighted = 0;
    var logs = 0;
    var flatSum = 0;
    var flatCount = 0;
    for (var k = 1; k < size / 2; k++) {
      var hz = k * rate / size;
      if (hz < 50 || hz > 10000) continue;
      var p = re[k] * re[k] + im[k] * im[k];
      sum += p;
      weighted += p * hz;
      // How evenly the spectrum is filled, 300 Hz to 8 kHz: near 0 for a
      // note (a few peaks), towards 1 for hiss (every bin alike).
      if (hz >= 300 && hz <= 8000) { logs += Math.log(p + 1e-30); flatSum += p; flatCount++; }
    }
    return { bright: sum > 0 ? weighted / sum : 0, flat: flatSum > 0 ? Math.exp(logs / flatCount) / (flatSum / flatCount) : 0 };
  }
  // The engine's hiss at each of its 31 pitches, played with the tone the
  // copy will have under it (a part's sound always has its tone on): where
  // its weight lies.
  // Made once for each machine and tone, in steps (hissTableSteps) where a copy runs.
  function* hissTableSteps(machine, tonePeriod) {
    var key = 'hiss ' + machine + ' ' + tonePeriod;
    if (!kept[key]) {
      var out = [0];
      for (var p = 1; p <= 31; p++) {
        var frames = [];
        for (var n = 0; n < 8; n++) frames.push([tonePeriod & 0xff, tonePeriod >> 8, 0, 0, 0, 0, p, 0x36, 15, 0, 0, 0, 0, 0xff]);
        var r = yield* renderSteps(frames, machine, 44100);
        var sum = 0;
        var count = 0;
        for (var c = 2048; c + 2048 < r.samples.length; c += 1024) { sum += brightness(r.samples, r.rate, c).bright; count++; }
        out.push(sum / count);
      }
      kept[key] = out;
    }
    return kept[key];
  }
  function* hissPitchForSteps(bright, machine, tonePeriod) {
    var table = yield* hissTableSteps(machine, tonePeriod);
    var best = 1;
    for (var p = 2; p <= 31; p++) if (Math.abs(Math.log(table[p] / bright)) < Math.abs(Math.log(table[best] / bright))) best = p;
    return best;
  }

  // ---- a recording measured ----------------------------------------------
  // -> { rate (frames a second), from, to, frames: [{ level (amplitude),
  //      hz (null where the frame has no clear pitch), clear, hiss (0 to 1),
  //      bright (Hz) }] }
  function measure(rec, options) { return A.run(measureSteps(rec, options)); }
  function* measureSteps(rec, options) {
    A.checkedRecording(rec);
    var o = options || {};
    var machine = o.machine || defaultMachine();
    var fps = core.frameRate(machine);
    var x = rec.samples;
    var rate = rec.rate;
    var from = Math.max(0, o.from === undefined ? 0 : o.from);
    var to = Math.min(rec.seconds, o.to === undefined ? rec.seconds : o.to);
    var count = Math.max(0, Math.round((to - from) * fps));
    var long = A.sizeFor(rate, 0.046);
    var short = long / 2;
    var frames = [];
    var f;
    var peak = 0;
    for (f = 0; f < count; f++) {
      var s0 = Math.round((from + f / fps) * rate);
      var s1 = Math.round((from + (f + 1) / fps) * rate);
      // The loudness of the frame's own movement: an offset, steady or
      // drifting in a straight line, is not sound. A level that changes
      // leaves such a drift behind it while the output's offset settles
      // (the engine's 23 ms, a recording's own capacitor).
      var a0 = Math.max(0, s0);
      var a1 = Math.min(x.length, s1);
      var len = Math.max(1, a1 - a0);
      var mean = 0;
      var i;
      for (i = a0; i < a1; i++) mean += x[i];
      mean /= len;
      var mid = (a0 + a1 - 1) / 2;
      var sxy = 0;
      var sxx = 0;
      for (i = a0; i < a1; i++) { sxy += (i - mid) * (x[i] - mean); sxx += (i - mid) * (i - mid); }
      var slope = sxx > 0 ? sxy / sxx : 0;
      var power = 0;
      for (i = a0; i < a1; i++) { var r = x[i] - mean - slope * (i - mid); power += r * r; }
      var level = Math.sqrt(power / len);
      if (level > peak) peak = level;
      frames.push({ level: level, hz: null, clear: 0, hiss: 0, bright: 0, flat: 0, at: (s0 + s1) >> 1 });
    }
    var read = function (fr, size) {
      var start = Math.max(0, Math.min(x.length - size, fr.at - (size >> 1)));
      return x.length >= size ? A.pitchAt(x, rate, start, size) : { hz: null, clear: 0 };
    };
    var since = 0;
    for (f = 0; f < frames.length; f++) {
      var fr = frames[f];
      if (!(fr.level > peak * FLOOR) || peak < SILENT) { delete fr.at; continue; }
      if (since === MEASURE_FRAMES) { since = 0; yield; }
      since++;
      var p = read(fr, long);
      // A pitch moving fast is not clear over the longer stretch: the
      // shorter one is tried, which reads down to 86 Hz.
      if (p.clear < HISS) { var q = read(fr, short); if (q.clear >= HISS) p = q; }
      var b = brightness(x, rate, fr.at);
      fr.bright = b.bright;
      fr.flat = b.flat;
      fr.clear = p.clear;
      // Hiss fills the spectrum evenly and does not repeat; a note, even
      // one whose pitch is moving, leaves most of it empty, and a low buzz,
      // which fills it, repeats exactly. 1 where the frame is hiss, else 0.
      fr.hiss = b.flat >= FLAT && p.clear < SURE ? 1 : 0;
      fr.hz = p.hz !== null && p.clear >= HISS && !fr.hiss ? p.hz : null;
      delete fr.at;
    }
    return { rate: fps, machine: machine, from: from, to: to, frames: frames };
  }

  // ---- how close ---------------------------------------------------------
  function aWeight(hz) {
    var f2 = hz * hz;
    var ra = 12194 * 12194 * f2 * f2 / ((f2 + 20.6 * 20.6) * Math.sqrt((f2 + 107.7 * 107.7) * (f2 + 737.9 * 737.9)) * (f2 + 12194 * 12194));
    return ra * ra * 1.5849;      // as power: (RA x 10^(2/20))^2
  }
  var EDGES = (function () {
    var e = [43];
    while (e[e.length - 1] < 10000) e.push(Math.max(e[e.length - 1] + 21.5, e[e.length - 1] * Math.pow(2, 1 / 6)));
    return e;
  })();
  // A recording as heard, every 10 ms: its loudness, its pitch, and its
  // tone colour as the share of its loudness in each band.
  function heard(rec) { return A.run(heardSteps(rec)); }
  function* heardSteps(rec) {
    var size = A.sizeFor(rec.rate, 0.046);
    var hop = Math.max(1, Math.round(rec.rate * STEP_S));
    var st = yield* A.stftSteps(rec.samples, size, hop);
    var binHz = rec.rate / size;
    var nb = EDGES.length - 1;
    var power = [];
    var total = [];
    var top = 0;
    var t;
    var b;
    for (t = 0; t < st.count; t++) {
      var row = new Float64Array(nb);
      var sum = 0;
      for (b = 0; b < nb; b++) {
        var lo = Math.max(1, Math.ceil(EDGES[b] / binHz));
        var hi = Math.min(st.bins - 1, Math.ceil(EDGES[b + 1] / binHz));
        var e = 0;
        for (var k = lo; k < hi; k++) e += st.mag[t][k] * st.mag[t][k];
        row[b] = e * aWeight(Math.sqrt(EDGES[b] * EDGES[b + 1]));
        sum += row[b];
      }
      power.push(row);
      total.push(sum);
      if (sum > top) top = sum;
      if (t % 64 === 63) yield;
    }
    var floor = Math.pow(10, -RANGE_DB / 10);
    var loud = new Float64Array(st.count);
    var colour = [];
    var hz = [];
    var x = rec.samples;
    var reads = {};
    var pitchOf = function (at) {
      if (reads[at] === undefined) {
        var p = { hz: null, clear: 0 };
        for (var w = size; w >= size / 2 && p.clear < HISS; w /= 2) {
          if (x.length < w) continue;
          var q = A.pitchAt(x, rec.rate, Math.max(0, Math.min(x.length - w, at - (w >> 1))), w);
          if (q.clear > p.clear) p = q;
        }
        reads[at] = p.clear >= HISS ? p.hz : null;
      }
      return reads[at];
    };
    for (t = 0; t < st.count; t++) {
      var shares = new Float64Array(nb);
      if (top > 0 && total[t] > top * floor) {
        loud[t] = Math.pow(total[t] / top, LOUDNESS);
        var heardSum = 0;
        for (b = 0; b < nb; b++) { shares[b] = power[t][b] > top * floor ? Math.pow(power[t][b] / top, LOUDNESS) : 0; heardSum += shares[b]; }
        for (b = 0; b < nb && heardSum > 0; b++) shares[b] /= heardSum;
        // The pitch is read every other step, 20 ms, a chip frame.
        hz.push(pitchOf(Math.min(st.count - 1, t - (t % PITCH_EVERY) + (PITCH_EVERY >> 1)) * hop));
      } else hz.push(null);
      colour.push(shares);
      if (t % 8 === 7) yield;
    }
    return { loud: loud, hz: hz, colour: colour, bands: nb, silent: !(top > 1e-12) };
  }
  // How alike two steps' pitches are: alike within 25 cents, nothing in
  // common a semitone apart; two steps with no pitch, two hits, are alike.
  function pitchAlike(ha, hb) {
    if (ha === null || hb === null) return ha === hb ? 1 : 0;
    var cents = Math.abs(1200 * Math.log(ha / hb) / Math.LN2);
    return cents <= PITCH_SAME ? 1 : cents >= PITCH_APART ? 0 : (PITCH_APART - cents) / (PITCH_APART - PITCH_SAME);
  }
  // A weighting of the three parts as shares of their sum: { loudness,
  // pitch, colour }, none below 0, adding to more than 0. None given is
  // WEIGHT, the Copy a sound comparison.
  function weightOf(weight) {
    if (weight === undefined) return WEIGHT;
    var keys = ['loudness', 'pitch', 'colour'];
    var sum = 0;
    keys.forEach(function (k) {
      var v = weight && weight[k];
      if (typeof v !== 'number' || !(v >= 0) || !isFinite(v)) throw new Error('closeness: the weight of ' + k + ' must be a number, 0 or more');
      sum += v;
    });
    if (!(sum > 0)) throw new Error('closeness: the weights must add to more than 0');
    return { loudness: weight.loudness / sum, pitch: weight.pitch / sum, colour: weight.colour / sum };
  }
  // -> { closeness, loudness, pitch, colour } (0 to 100), each part at the
  // shift the weighting scores best.
  function partsOf(a, b, weight) {
    var wt = weightOf(weight);
    var best = { score: 0, loudness: 0, pitch: 0, colour: 0 };
    if (a.silent || b.silent) return best;
    var n = Math.max(a.loud.length, b.loud.length);
    for (var d = -SHIFT; d <= SHIFT; d++) {
      var diff = 0;
      var most = 0;
      var pitch = 0;
      var colour = 0;
      for (var t = -SHIFT; t < n + SHIFT; t++) {
        var la = t >= 0 && t < a.loud.length ? a.loud[t] : 0;
        var u = t + d;
        var lb = u >= 0 && u < b.loud.length ? b.loud[u] : 0;
        if (!(la > 0) && !(lb > 0)) continue;
        var w = la > lb ? la : lb;
        diff += la > lb ? la - lb : lb - la;
        most += w;
        if (!(la > 0 && lb > 0)) continue;
        pitch += w * pitchAlike(a.hz[t], b.hz[u]);
        var apart = 0;
        for (var k = 0; k < a.bands; k++) apart += Math.abs(a.colour[t][k] - b.colour[u][k]);
        colour += w * (1 - apart / 2);
      }
      if (!(most > 0)) continue;
      var parts = { loudness: 1 - diff / most, pitch: pitch / most, colour: colour / most };
      var score = wt.loudness * parts.loudness + wt.pitch * parts.pitch + wt.colour * parts.colour;
      if (score > best.score) best = { score: score, loudness: parts.loudness, pitch: parts.pitch, colour: parts.colour };
    }
    return best;
  }
  function closenessOf(a, b, weight) { return Math.round(partsOf(a, b, weight).score * 100); }
  function closeness(a, b) {
    A.checkedRecording(a);
    A.checkedRecording(b);
    var ha = heard(a);
    var hb = heard(b);
    // The same whichever is given first: the shift is tried both ways round.
    return Math.max(closenessOf(ha, hb), closenessOf(hb, ha));
  }
  // The same for two recordings already read by heard(): for comparing
  // many sounds, each read once.
  // weight: { loudness, pitch, colour } as shares (weightOf); none given
  // is the Copy a sound comparison.
  function closenessHeard(ha, hb, weight) { return Math.max(closenessOf(ha, hb, weight), closenessOf(hb, ha, weight)); }
  // The same with each part on its own: -> { closeness, loudness, pitch,
  // colour } (0 to 100), the parts from the way round that scores best.
  function closenessParts(ha, hb, weight) {
    var x = partsOf(ha, hb, weight);
    var y = partsOf(hb, ha, weight);
    var p = y.score > x.score ? y : x;
    var pc = function (v) { return Math.round(v * 100); };
    return { closeness: pc(p.score), loudness: pc(p.loudness), pitch: pc(p.pitch), colour: pc(p.colour) };
  }

  // ---- the copy ----------------------------------------------------------
  // The levels as a volume: a held level as a loop with its fade, or the
  // levels played through to silence. -> { volume, fade, held }
  function volumeOf(levels) {
    var n = levels.length;
    var best = null;
    for (var a = 0; a < n; a++) {
      var lo = levels[a];
      var hi = levels[a];
      var b = a;
      while (b < n && Math.max(hi, levels[b]) - Math.min(lo, levels[b]) <= 1) { lo = Math.min(lo, levels[b]); hi = Math.max(hi, levels[b]); b++; }
      if (b - a < STEADY || lo < 4) continue;
      // After it the sound may only die away.
      var falls = true;
      for (var i = b; i < n; i++) if (levels[i] > hi || (i > b && levels[i] > levels[i - 1] + 1)) falls = false;
      if (falls && (!best || b - a > best.b - best.a)) best = { a: a, b: b, level: Math.round(A.median(levels.slice(a, b))) };
      a = b - 1;
    }
    if (!best) return { volume: hex(levels) + (levels[n - 1] === 0 ? '' : '0'), fade: 0, held: n };
    // The dying away after it: frames a level. One last quiet frame is the
    // sound being cut, not a fade.
    var tail = n - best.b;
    var fell = best.level - (tail > 0 ? levels[n - 1] : best.level);
    var fade = tail >= 2 ? Math.max(1, Math.round(tail / Math.max(1, fell))) : 0;
    var head = hex(levels.slice(0, best.a));
    return { volume: head ? head + '|' + hex([best.level]) : hex([best.level]), fade: fade, held: best.b };
  }

  // Pitch movement from each frame's cents off the note (null where the
  // frame has no pitch): { slide } or { pitch }, and { vibrato }.
  // The cents of every frame, a frame with no pitch given the one before it.
  function filledCents(cents) {
    var n = cents.length;
    var filled = [];
    for (var i = 0; i < n; i++) {
      var v = cents[i];
      for (var d = 1; v === null && d < n; d++) v = i - d >= 0 && cents[i - d] !== null ? cents[i - d] : null;
      filled.push(v === null ? 0 : v);
    }
    return filled;
  }
  // Where the pitch has arrived: the first of three frames in a row near the note.
  function settledAt(filled) {
    var n = filled.length;
    var k = 0;
    while (k < n && !(Math.abs(filled[k]) < SETTLED && Math.abs(filled[Math.min(n - 1, k + 1)]) < SETTLED && Math.abs(filled[Math.min(n - 1, k + 2)]) < SETTLED)) k++;
    return k >= n ? 0 : k;
  }
  function movementOf(cents, fps) {
    var out = {};
    var n = cents.length;
    var i;
    var filled = filledCents(cents);
    var k = settledAt(filled);
    if (k >= 1) {
      var early = filled.slice(0, k);
      var widest = Math.max.apply(null, early.map(Math.abs));
      if (widest >= MOVED) {
        // A straight line through the early frames: where it starts, and
        // where it reaches the note.
        var sx = 0;
        var sy = 0;
        var sxx = 0;
        var sxy = 0;
        early.forEach(function (c, a) { var t = a + 0.5; sx += t; sy += c; sxx += t * t; sxy += t * c; });
        var slope = k > 1 ? (k * sxy - sx * sy) / (k * sxx - sx * sx) : 0;
        var start = k > 1 ? (sy - slope * sx) / k : early[0];
        var frames = slope !== 0 && start / slope < 0 ? Math.round(-start / slope) : k;
        if (widest <= SLIDE_MOST && k > 1 && frames >= 1 && frames <= 2 * k + 2) out.slide = { cents: Math.round(start), frames: frames };
        else {
          // Pitch steps are whole semitones: less than one is not written.
          var steps = early.map(function (c) { return Math.max(-96, Math.min(96, Math.round(c / 100))); });
          if (steps.some(function (s) { return s !== 0; })) out.pitch = steps.concat([0]);
        }
      }
    }
    // Vibrato: the steady wobble after that, as the sine that fits it best.
    var rest = [];
    for (i = k; i < n; i++) if (cents[i] !== null) rest.push({ t: (i - k) / fps, c: cents[i] });
    if (rest.length >= 12) {
      var mean = rest.reduce(function (s, r) { return s + r.c; }, 0) / rest.length;
      var power = rest.reduce(function (s, r) { return s + (r.c - mean) * (r.c - mean); }, 0) / rest.length;
      if (Math.sqrt(2 * power) >= WOBBLE) {
        var bestHz = 0;
        var bestAmp = 0;
        for (var hz = 3; hz <= 10.001; hz += 0.1) {
          var re = 0;
          var im = 0;
          rest.forEach(function (r) { re += (r.c - mean) * Math.cos(2 * Math.PI * hz * r.t); im += (r.c - mean) * Math.sin(2 * Math.PI * hz * r.t); });
          var amp = 2 * Math.sqrt(re * re + im * im) / rest.length;
          if (amp > bestAmp) { bestAmp = amp; bestHz = hz; }
        }
        // The sine must be most of the wobble, or it is only unsteadiness.
        if (bestAmp >= WOBBLE && bestAmp * bestAmp / 2 >= 0.5 * power) out.vibrato = { cents: Math.round(bestAmp), hz: Math.round(bestHz * 10) / 10, from: k };
      }
    }
    return out;
  }

  // A kit's drum with a tone, fitted to a hit: its tone glides from one
  // pitch to another over some frames (the kits' own glide, in equal steps
  // of pitch), with hiss on its first frames. The pitch a short, low hit
  // gives frame by frame is rough (a 20 ms frame holds one wave of 50 Hz,
  // and such a frame reads as hiss), so the frames that have a pitch give
  // the start, and the glide is then moved a step at a time, keeping each
  // move that sounds closer: the start and the end by 7, 3, 1 and a half
  // semitone, the hiss pitch by 4, 2 and 1 alongside, and the frames of the
  // glide and of the hiss and the levels by one.
  // -> the closest { drum, ours, closeness }, or null where no frame has a pitch.
  function* pitchedDrumSteps(frames, levels, hissPitchOf, scoreOf) {
    var pts = [];
    frames.forEach(function (f, i) { if (f.hz !== null && levels[i] > 0) pts.push({ t: i, y: Math.log(f.hz) / Math.LN2 }); });
    if (!pts.length) return null;
    var lastOn = 0;
    levels.forEach(function (l, i) { if (l > 0) lastOn = i; });
    var slope = 0;
    var mean = pts.reduce(function (s, p) { return s + p.y; }, 0) / pts.length;
    var mt = pts.reduce(function (s, p) { return s + p.t; }, 0) / pts.length;
    if (pts.length >= 2) {
      var sxy = 0;
      var sxx = 0;
      pts.forEach(function (p) { sxy += (p.t - mt) * (p.y - mean); sxx += (p.t - mt) * (p.t - mt); });
      slope = sxx > 0 ? sxy / sxx : 0;
    }
    var hissFirst = 0;
    while (hissFirst < frames.length && levels[hissFirst] > 0 && frames[hissFirst].hz === null && frames[hissFirst].hiss >= HISS) hissFirst++;
    var clampHz = function (hz) { return Math.max(DRUM_HZ[0], Math.min(DRUM_HZ[1], hz)); };
    var drumOf = function (q) {
      var kind = pitchedKindOf(q.to);
      return {
        id: kind.id, role: kind.role,
        frames: levels.map(function (l, i) {
          var hz = q.over > 0 ? q.from * Math.pow(q.to / q.from, Math.min(i, q.over) / q.over) : q.to;
          var level = l > 0 ? Math.max(1, Math.min(15, l + q.lift + (i === 0 ? q.first : 0) + (2 * i > lastOn ? q.tail : 0))) : 0;
          return { level: level, hz: level > 0 ? Math.round(hz * 100) / 100 : null, noise: level > 0 && i < q.hiss ? q.hp : null };
        })
      };
    };
    var seen = {};
    // Each try not scored before is one step: the page is handed back
    // before it (a long hit is many tries, seconds in all).
    var tryAt = function* (q) {
      var key = [q.from.toFixed(2), q.to.toFixed(2), q.over, q.hiss, q.hp, q.lift, q.first, q.tail].join(' ');
      if (!seen[key]) { yield; seen[key] = yield* scoreOf(drumOf(q)); }
      return seen[key];
    };
    var fit = function* (start) {
      var at = start;
      var bestAt = yield* tryAt(at);
      var sizes = [7, 3, 1, 0.5];
      for (var si = 0; si < sizes.length; si++) {
        var semis = sizes[si];
        var k = Math.pow(2, semis / 12);
        var jump = Math.max(1, Math.round(semis / 2));
        for (var pass = 0; pass < GLIDE_PASSES; pass++) {
          var moved = false;
          var changes = [
            { from: at.from * k }, { from: at.from / k }, { to: at.to * k }, { to: at.to / k },
            { over: at.over + 1 }, { over: at.over - 1 }, { hiss: at.hiss + 1 }, { hiss: at.hiss - 1 },
            { hp: at.hp + jump }, { hp: at.hp - jump }, { first: at.first + 1 }, { first: at.first - 1 }, { lift: at.lift + 1 }, { lift: at.lift - 1 },
            { tail: at.tail + 1 }, { tail: at.tail - 1 }
          ];
          for (var ci = 0; ci < changes.length; ci++) {
            var q = Object.assign({}, at, changes[ci]);
            q.from = clampHz(q.from);
            q.to = clampHz(q.to);
            if (q.over < 0 || q.over > lastOn || q.hiss < 0 || q.hiss > HISS_FRAMES_MOST || q.hp < 1 || q.hp > 31) continue;
            if (Math.abs(q.lift) > LEVEL_MOVES || Math.abs(q.first) > LEVEL_MOVES || Math.abs(q.tail) > LEVEL_MOVES) continue;
            var r = yield* tryAt(q);
            if (r.closeness > bestAt.closeness) { bestAt = r; at = q; moved = true; }
          }
          if (!moved) break;
        }
      }
      return bestAt;
    };
    // Where few frames have a pitch, the glide may go on falling past the
    // last of them: it is also started an octave and two octaves lower.
    var from = clampHz(Math.pow(2, mean - slope * mt));
    var to = clampHz(Math.pow(2, mean + slope * (lastOn - mt)));
    var hp = yield* hissPitchOf(hissFirst, from);
    var starts = [to];
    if (pts.length < FEW_PITCHED) starts.push(clampHz(to / 2), clampHz(to / 4));
    var best = null;
    // A glide may arrive before the sound ends: it is started over the
    // whole sound, two thirds of it and half of it.
    var overs = [lastOn, Math.round(lastOn * 2 / 3), Math.round(lastOn / 2)].filter(function (v, i, all) { return all.indexOf(v) === i; });
    for (var s = 0; s < starts.length; s++) {
      for (var v = 0; v < overs.length; v++) {
        var r = yield* fit({ from: from, to: starts[s], over: overs[v], hiss: Math.min(hissFirst, HISS_FRAMES_MOST), hp: hp, lift: 0, first: 0, tail: 0 });
        if (!best || r.closeness > best.closeness) best = r;
      }
    }
    return best;
  }

  var KINDS = ['tone', 'tone+hiss', 'buzz', 'buzz+tone'];
  // options: { from, to, machine, held, part }; part 'drums' copies a hit,
  // with pitch or without, as a kit's drum (kind 'drum').
  // -> { ok, sound, note, pitched, kind, closeness, tried: [{ kind,
  //      closeness }], held, rate, machine, from, to, frames (measured),
  //      ours (the copy as a recording), drum: { frames } (and id and role
  //      for a hit copied for the Drums part) }
  //    or { ok: false, reason: 'silent' | 'short' }.
  // The work is written as steps that yield between its heavy parts (the
  // measure of each try), so a page can run it in chunks (App.core.runPaced, as
  // MOD import does for each sample); copySound goes straight through.
  function copySound(rec, options) { return A.run(copySoundSteps(rec, options)); }
  function* copySoundSteps(rec, options) {
    var o = options || {};
    var m = yield* measureSteps(rec, o);
    yield;
    var machine = m.machine;
    var peak = 0;
    m.frames.forEach(function (f) { if (f.level > peak) peak = f.level; });
    if (!m.frames.length) return { ok: false, reason: 'short' };
    if (peak < SILENT) return { ok: false, reason: 'silent' };
    // The sounding frames: from the first to the last the chip could play.
    var first = 0;
    var last = m.frames.length - 1;
    while (m.frames[first].level < peak * FLOOR) first++;
    while (m.frames[last].level < peak * FLOOR) last--;
    var frames = m.frames.slice(first, last + 1);
    var n = frames.length;
    yield* chipLevelsSteps(machine);
    var levels = frames.map(function (f) { return levelFor(f.level / peak, machine); });

    // The note: the pitch the sound settles on, by the middle value of its
    // pitched frames' later two thirds, the loud ones counted twice.
    var voiced = frames.filter(function (f) { return f.hz !== null; });
    var pitched = voiced.length >= Math.max(2, n / 4);
    var note = 60;
    var cents = null;
    if (pitched) {
      var later = [];
      frames.forEach(function (f, i) {
        if (f.hz === null || i < Math.floor(n / 3)) return;
        later.push(A.midiOf(f.hz));
        if (f.level > peak / 2) later.push(A.midiOf(f.hz));
      });
      if (!later.length) later = voiced.map(function (f) { return A.midiOf(f.hz); });
      note = Math.round(A.median(later));
      // A wave that repeats also fits a period two, three or four times as
      // long: a less than sure reading at such a pitch under the note is
      // the note itself.
      cents = frames.map(function (f) {
        if (f.hz === null) return null;
        var c0 = (A.midiOf(f.hz) - note) * 100;
        for (var m = 2; m <= 4 && f.clear < 0.9; m++) {
          var cm = (A.midiOf(f.hz * m) - note) * 100;
          if (Math.abs(cm) < 50) return cm;
        }
        return c0;
      });
    }

    var vol = volumeOf(levels);
    var held = o.held || vol.held;
    var base = { volume: vol.volume };
    if (vol.fade) base.fade = vol.fade;
    var hissy = [];
    frames.forEach(function (f, i) { if (levels[i] > 0 && f.hiss >= HISS) hissy.push(i); });
    var bright = 0;
    var weight = 0;
    (hissy.length ? hissy : [0]).forEach(function (i) { bright += frames[i].bright * frames[i].level; weight += frames[i].level; });
    var under = pitched ? core.periodForFrequency(core.noteToFrequency(note), core.machines.chipClock(machine)) : 1;
    var hissPitch = yield* hissPitchForSteps(weight > 0 ? bright / weight : 1000, machine, under);
    var sounding = levels.filter(function (l) { return l > 0; }).length;

    var segment = A.recording([rec.samples.subarray(Math.round((m.from + first / m.rate) * rec.rate), Math.round((m.from + (last + 1) / m.rate) * rec.rate))], rec.rate);
    var want = yield* heardSteps(segment);
    var total = n + 2;
    var tried = [];
    var best = null;
    // The same frames as a kit's drum is written, for a hit kept as a drum.
    var drum = { frames: frames.map(function (f, i) { return { level: levels[i], hz: f.hz, noise: f.hiss >= HISS && levels[i] > 0 ? hissPitch : null }; }) };
    var attempt = function* (kind, sound, played) {
      var ours = played || (yield* playSoundSteps(sound, note, Math.min(held, total), total, { machine: machine, sampleRate: rec.rate }));
      var h = yield* heardSteps(ours);
      var score = Math.max(closenessOf(want, h), closenessOf(h, want));
      var entry = tried.filter(function (t) { return t.kind === kind; })[0];
      if (!entry) { entry = { kind: kind, closeness: score }; tried.push(entry); } else if (score > entry.closeness) entry.closeness = score;
      // Kinds are tried simplest first: a later one is kept only where it
      // is clearly closer, another sound of the same kind where it is closer.
      if (!best || score >= best.closeness + (kind === best.kind ? 1 : CLEARLY)) best = { kind: kind, sound: sound, closeness: score, ours: ours };
    };
    var copyOf = function (s) { return JSON.parse(JSON.stringify(s)); };

    if (o.part === 'drums') {
      // For the Drums part a hit is a kit's drum: its levels, a tone or
      // none and a hiss or none, frame by frame, in the kits' own form.
      var hit = copyOf(base);
      hit.noise = { period: hissPitch, all: true };
      hit.hz = core.machines.chipClock(machine) / 16;
      var drumScore = function* (d) {
        var ours = yield* playDrumSteps(d, total, { machine: machine, sampleRate: rec.rate });
        var h = yield* heardSteps(ours);
        return { drum: d, ours: ours, closeness: Math.max(closenessOf(want, h), closenessOf(h, want)) };
      };
      // With no tone: hiss on every sounding frame. The hiss pitch read
      // from a few frames is rough: the pitches around it are tried too,
      // and the closest kept.
      var hissBest = null;
      for (var hp = Math.max(1, hissPitch - NEAR_HISS); hp <= Math.min(31, hissPitch + NEAR_HISS); hp++) {
        var kind = drumKindOf(hp, sounding);
        yield;
        var tryHiss = yield* drumScore({ id: kind.id, role: kind.role, frames: levels.map(function (l) { return { level: l, hz: null, noise: l > 0 ? hp : null }; }) });
        if (!hissBest || tryHiss.closeness > hissBest.closeness) hissBest = tryHiss;
      }
      // With a tone (a kick, a tom): kept where it is clearly closer.
      var toneBest = yield* pitchedDrumSteps(frames, levels, function* (upTo, hz) {
        // The hiss pitch of the first frames alone, over the tone they start at.
        var b = 0;
        var w = 0;
        for (var j = 0; j < Math.max(1, upTo); j++) { b += frames[j].bright * frames[j].level; w += frames[j].level; }
        return yield* hissPitchForSteps(w > 0 ? b / w : 1000, machine, core.periodForFrequency(hz, core.machines.chipClock(machine)));
      }, drumScore);
      var chosen = toneBest && toneBest.closeness >= hissBest.closeness + CLEARLY ? toneBest : hissBest;
      drum = chosen.drum;
      best = { kind: 'drum', sound: chosen === toneBest ? copyOf(base) : hit, closeness: chosen.closeness, ours: chosen.ours };
      tried.push({ kind: 'drum', closeness: chosen.closeness });
    } else if (!pitched) {
      // A hit with no pitch: hiss on every frame, the tone above hearing.
      var hiss = copyOf(base);
      hiss.noise = { period: hissPitch, all: true };
      hiss.hz = core.machines.chipClock(machine) / 16;
      yield* attempt('hiss', hiss);
    } else {
      var move = movementOf(cents, m.rate);
      Object.keys(move).forEach(function (key) { base[key] = move[key]; });
      yield* attempt('tone', copyOf(base));
      var hissed = copyOf(base);
      hissed.noise = hissy.length >= sounding ? { period: hissPitch, all: true } : { period: hissPitch, frames: hissy.length ? hissy : [0] };
      yield* attempt('tone+hiss', hissed);
      // The buzz plays at full level while it lasts: until the sound has
      // fallen four levels, 12 dB, from there the volume carries on.
      var until = -1;
      for (var i = 0; i < n && until === -1; i++) if (levels[i] <= 11 && i > 0) until = i;
      // Shapes 8 and 10; 12 and 14 are the same two played backwards, the
      // same to this measure. Both at the note (core.buzzPeriodForNote).
      var shapes = [[8, 1], [10, 1]];
      for (var si = 0; si < shapes.length; si++) {
        for (var wi = 0; wi < 2; wi++) {
          var shape = shapes[si];
          var withTone = wi === 1;
          var shaped = copyOf(base);
          shaped.buzz = { shape: shape[0] };
          if (shape[1] !== 1) shaped.buzz.ratio = shape[1];
          if (withTone) shaped.buzz.tone = true;
          if (until > 0 && until < held) shaped.buzz.until = until;
          shaped.lite = copyOf(base);
          yield* attempt(withTone ? 'buzz+tone' : 'buzz', shaped);
        }
      }
      tried.sort(function (a, b) { return KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind); });
    }

    // A buzz past the tuning limit at this note plays its Lite version
    // (core.BUZZ_TUNING_CENTS): the copy heard is that, and the screen says so.
    // A Lite version silent where the buzz plays is not played (core.liteCoversBuzz).
    var bz = best.sound && best.sound.buzz;
    var liteForTune = !!bz && !bz.seconds && !best.sound.hz && pitched && core.liteCoversBuzz(best.sound) &&
      Math.abs(core.buzzCentsOut(core.noteToFrequency(note), core.machines.chipClock(machine), bz.shape, bz.ratio)) > core.BUZZ_TUNING_CENTS;
    return {
      ok: true, sound: best.sound, note: note, pitched: pitched, kind: best.kind, closeness: best.closeness, tried: tried, liteForTune: liteForTune,
      held: held, rate: m.rate, machine: machine, from: m.from + first / m.rate, to: m.from + (last + 1) / m.rate, frames: frames, ours: best.ours,
      drum: drum
    };
  }

  // The sentence for each reason the analysis and the recorder give
  // (src/platform/recording.js), by its id in the string table.
  A.COPY_WORDS = Object.freeze({
    silent: 'copy.silent', short: 'copy.short', 'cannot-read': 'copy.cannot-read',
    refused: 'copy.mic-refused', nodevice: 'copy.mic-none', error: 'copy.mic-error'
  });
  A.COPY = Object.freeze({ PITCH_READS: PITCH_READS, RANGE_DB: RANGE_DB, STEP_S: STEP_S, HISS: HISS, SETTLED: SETTLED, MOVED: MOVED, SLIDE_MOST: SLIDE_MOST, WOBBLE: WOBBLE, STEADY: STEADY, KINDS: KINDS });
  A.playSound = playSound;
  A.heardSteps = heardSteps;
  A.playDrum = playDrum;
  A.drumKit = drumKit;
  A.chipLevels = chipLevels;
  A.levelFor = levelFor;
  A.measure = measure;
  A.measureSteps = measureSteps;
  A.closeness = closeness;
  A.closenessHeard = closenessHeard;
  A.closenessParts = closenessParts;
  A.heard = heard;
  A.copySound = copySound;
  A.copySoundSteps = copySoundSteps;
})();
