// SPDX-License-Identifier: GPL-3.0-or-later
// Tuning: notes, frequencies and the chip's tone and envelope periods
// (ENG-002, OPT-001; docs/03-hardware-reference.md).
//
// The chip makes a tone of  clock / (16 x period)  Hz, where the period is a
// whole number from 1 to 4095. Because the period is a whole number, most
// notes are slightly out of tune, more so the higher they are; the functions
// here work out the nearest period and how far out it is.
//
// Pure: no page, no sound output.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var core = App.core = App.core || {};

  // What sets how often a machine's music player is called: the processor's
  // clock in Hz and the length of one screen frame in processor steps
  // (T-states), both in the machine's row of the machine table
  // (core/machines.js, its frame). The player runs once a frame, so the
  // real frame rate is one divided by the other: 50.0212 a second on a
  // 128K, 48.828125 on a Pentagon. Never a round 50 (ENG-011). A row with
  // no frame timing of its own gives its own frame rate. The chip clocks
  // (core.CLOCKS) and the frame timing (core.FRAME_TIMING) are read-outs of
  // the same table.
  function frameRate(machine) {
    var row = core.machines ? core.machines.machine(machine) : null;
    if (row && row.frame) return row.frame.cpuClock / row.frame.tstates;
    if (row && row.frameRate > 0) return row.frameRate;
    throw new RangeError('unknown machine: ' + machine);
  }

  var MIN_PERIOD = 1;
  var MAX_PERIOD = 4095; // 12 bits

  function need(value, name) {
    if (typeof value !== 'number' || !isFinite(value)) throw new RangeError(name + ' must be a number');
    return value;
  }

  function needPositive(value, name) {
    if (!(need(value, name) > 0)) throw new RangeError(name + ' must be above zero');
    return value;
  }

  function clampPeriod(p) {
    if (p < MIN_PERIOD) return MIN_PERIOD;
    if (p > MAX_PERIOD) return MAX_PERIOD;
    return p;
  }

  // Equal temperament: MIDI note 69 is A4.
  function noteToFrequency(midiNote, a4) {
    var ref = a4 === undefined ? 440 : needPositive(a4, 'a4');
    return ref * Math.pow(2, (need(midiNote, 'midiNote') - 69) / 12);
  }

  // The nearest tone period for a frequency, held within what the chip has.
  // A frequency too low for the chip gives the lowest note it can play (4095);
  // one too high gives the highest (1).
  function periodForFrequency(freq, clock) {
    needPositive(clock, 'clock');
    if (!(need(freq, 'freq') > 0)) return MAX_PERIOD;
    return clampPeriod(Math.round(clock / (16 * freq)));
  }

  function frequencyForPeriod(period, clock) {
    return needPositive(clock, 'clock') / (16 * needPositive(period, 'period'));
  }

  // Tone periods for `count` notes upwards from `firstMidi`. The default is
  // 96 notes from A0 (MIDI 21), so A4 is at index 48.
  function buildNoteTable(clock, options) {
    var o = options || {};
    var a4 = o.a4 === undefined ? 440 : o.a4;
    var firstMidi = o.firstMidi === undefined ? 21 : o.firstMidi;
    var count = o.count === undefined ? 96 : o.count;
    if (!(count >= 0) || Math.floor(count) !== count) throw new RangeError('count must be a whole number');
    var table = new Uint16Array(count);
    for (var i = 0; i < count; i++) {
      table[i] = periodForFrequency(noteToFrequency(firstMidi + i, a4), clock);
    }
    return table;
  }

  // How far the tone a period really makes is from the wanted frequency, in
  // cents (hundredths of a semitone). Negative means flat.
  function tuningErrorCents(period, targetFreq, clock) {
    var actual = frequencyForPeriod(period, clock);
    return 1200 * Math.log(actual / needPositive(targetFreq, 'targetFreq')) / Math.LN2;
  }

  // The period that keeps the same pitch on a chip with a different clock.
  function retunePeriod(period, fromClock, toClock) {
    needPositive(period, 'period');
    return clampPeriod(Math.round(period * needPositive(toClock, 'toClock') / needPositive(fromClock, 'fromClock')));
  }

  // The envelope period that makes the hardware envelope buzz in tune with a
  // tone period: one sixteenth of it. Each octave of shift halves the period
  // (raising the buzz an octave). Never below 1.
  function envelopePeriodForNote(tonePeriod, octaveShift) {
    var shift = octaveShift === undefined ? 0 : need(octaveShift, 'octaveShift');
    var p = Math.round(needPositive(tonePeriod, 'tonePeriod') / 16 * Math.pow(2, -shift));
    return p < 1 ? 1 : p;
  }

  // The repeating triangle shapes (10 and 14) rise and fall in one cycle:
  // two ramps of the envelope period, where a saw (8 and 12) is one. For
  // the same note a triangle's period is half a saw's.
  function isTriangleShape(shape) { return shape === 10 || shape === 14; }

  // The envelope period that plays a buzz of `shape` at its note: one
  // sixteenth of the tone period for a saw, one thirty-second for a
  // triangle, times `ratio` (2 an octave down, 0.5 an octave up; 1 when not
  // given), rounded once. Never below 1.
  function buzzPeriodForNote(tonePeriod, shape, ratio) {
    var r = ratio === undefined ? 1 : needPositive(ratio, 'ratio');
    var p = Math.round(needPositive(tonePeriod, 'tonePeriod') / (isTriangleShape(shape) ? 32 : 16) * r);
    return p < 1 ? 1 : p;
  }

  // The buzz that plays once (one-shot-buzz spec 2.2 and 2.3): every shape
  // code but the four repeating ones (8, 10, 12, 14) rises or falls once.
  // The compact form's envelope item holds codes 1 to 14 only, and its
  // fitter writes each group of codes that sound the same as one code (0 to
  // 3 as 9, 4 to 7 and 15 as 4, the PT3 fitter's envelope step), so the
  // planner writes that code: the same sound on the chip [P: the GI
  // AY-3-8910 and Yamaha YM2149 data sheets], and the compact form holds it
  // [M, 13 December 2026: codes 1, 2, 3, 5, 6 and 7 written as stored failed
  // the compact fit, every other code fitted].
  function isOneShotShape(shape) { return shape !== 8 && shape !== 10 && shape !== 12 && shape !== 14; }
  function buzzWrittenShape(shape) { return shape < 4 ? 9 : shape < 8 || shape === 15 ? 4 : shape; }
  // One ramp lasts 256 x period / clock seconds [P: docs/03-hardware-reference.md];
  // R11 and R12 hold 1 to 65,535 [P].
  var BUZZ_LONGEST_PERIOD = 65535;
  function buzzPeriodOfSeconds(seconds, clock) {
    var p = Math.round(clock * needPositive(seconds, 'seconds') / 256);
    return p < 1 ? 1 : p > BUZZ_LONGEST_PERIOD ? BUZZ_LONGEST_PERIOD : p;
  }
  function buzzSecondsOfPeriod(period, clock) { return needPositive(period, 'period') * 256 / clock; }
  // The nearest length the chip plays to `seconds`, and the longest.
  function buzzNearestSeconds(seconds, clock) { return buzzSecondsOfPeriod(buzzPeriodOfSeconds(seconds, clock), clock); }
  function buzzLongestSeconds(clock) { return buzzSecondsOfPeriod(BUZZ_LONGEST_PERIOD, clock); }

  // The buzz tuning limit (chip-techniques.md R2): a buzz note further
  // than this from its note plays its sound's Lite (tone) version instead.
  //   30 cents [A: chip-techniques.md R2; D0k's ruling, 1 December 2026].
  var BUZZ_TUNING_CENTS = 30;

  // How far, in cents, a buzz that follows a note of frequency `freq`
  // sounds from the note it is asked for (freq / ratio), once the tone
  // period and the envelope period are whole numbers. Negative means flat.
  function buzzCentsOut(freq, clock, shape, ratio) {
    var r = ratio === undefined ? 1 : needPositive(ratio, 'ratio');
    var p = buzzPeriodForNote(periodForFrequency(needPositive(freq, 'freq'), clock), shape, r);
    var heard = clock / ((isTriangleShape(shape) ? 512 : 256) * p);
    return 1200 * Math.log(heard * r / freq) / Math.LN2;
  }

  // The formant gate: the buzz carries the note and the tone runs a whole
  // number n of times faster, n the formant over the buzz's pitch, rounded,
  // at least 2, so the hump of the tone stays near the formant as the notes
  // move. The tone period fits n of its cycles in one of the buzz: 16 x the
  // envelope period / n for a saw, 32 x for a triangle, rounded [C: clock /
  // (16 x tone) = n x clock / (256 x buzz)]. Where the rounding leaves the
  // two apart, the colour sweeps round at the difference, in Hz (`sweep`);
  // n one either side is tried (the nearer the formant first) where n's
  // sweep is over `maxSweep` (core.GATE_SWEEP_HZ when not given).
  // -> { n, period, sweep } or null when none sweeps slowly enough
  //   GATE_SWEEP_HZ 1 [A: the slowest sweep a steady instrument takes in the
  //   sample-lab research's prototypes, 1 December 2026].
  var GATE_SWEEP_HZ = 1;
  function gateTone(envPeriod, shape, gateHz, clock, maxSweep) {
    var limit = maxSweep === undefined ? GATE_SWEEP_HZ : maxSweep;
    var steps = isTriangleShape(shape) ? 32 : 16;
    var buzzHz = clock / (16 * steps * needPositive(envPeriod, 'envPeriod'));
    var want = needPositive(gateHz, 'gateHz') / buzzHz;
    var n = Math.max(2, Math.round(want));
    var tries = [n, n - 1, n + 1].filter(function (k) { return k >= 2; });
    tries = [tries[0]].concat(tries.slice(1).sort(function (a, b) { return Math.abs(a - want) - Math.abs(b - want); }));
    for (var i = 0; i < tries.length; i++) {
      var k = tries[i];
      var period = Math.max(MIN_PERIOD, Math.min(MAX_PERIOD, Math.round(steps * envPeriod / k)));
      var sweep = Math.abs(clock / (16 * period) - k * buzzHz);
      if (sweep < 1e-9) sweep = 0;
      if (sweep <= limit) return { n: k, period: period, sweep: sweep };
    }
    return null;
  }

  // The note of a table nearest to a tone period, and how far the period
  // is from it: { n (the note's place in the list), r (period - its
  // period) }, or null for an empty list. On a tie, or where two notes have
  // the same period, the lower place (docs/specs/mixed-player-spec.md 5.1
  // point 1: the one rule for music, effects and the tool's preview).
  function nearestNote(periods, p) {
    var best = -1;
    var dist = 0;
    for (var n = 0; n < periods.length; n++) {
      var d = Math.abs(p - periods[n]);
      if (best < 0 || d < dist) { best = n; dist = d; }
    }
    return best < 0 ? null : { n: best, r: p - periods[best] };
  }

  core.nearestNote = nearestNote;
  core.gateTone = gateTone;
  core.GATE_SWEEP_HZ = GATE_SWEEP_HZ;
  core.frameRate = frameRate;
  core.MIN_TONE_PERIOD = MIN_PERIOD;
  core.MAX_TONE_PERIOD = MAX_PERIOD;
  core.noteToFrequency = noteToFrequency;
  core.periodForFrequency = periodForFrequency;
  core.frequencyForPeriod = frequencyForPeriod;
  core.buildNoteTable = buildNoteTable;
  core.tuningErrorCents = tuningErrorCents;
  core.retunePeriod = retunePeriod;
  core.envelopePeriodForNote = envelopePeriodForNote;
  core.isTriangleShape = isTriangleShape;
  core.buzzPeriodForNote = buzzPeriodForNote;
  core.isOneShotShape = isOneShotShape;
  core.buzzWrittenShape = buzzWrittenShape;
  core.BUZZ_LONGEST_PERIOD = BUZZ_LONGEST_PERIOD;
  core.buzzPeriodOfSeconds = buzzPeriodOfSeconds;
  core.buzzSecondsOfPeriod = buzzSecondsOfPeriod;
  core.buzzNearestSeconds = buzzNearestSeconds;
  core.buzzLongestSeconds = buzzLongestSeconds;
  core.buzzCentsOut = buzzCentsOut;
  core.BUZZ_TUNING_CENTS = BUZZ_TUNING_CENTS;
})();
