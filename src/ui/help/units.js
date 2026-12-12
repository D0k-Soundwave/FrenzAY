// SPDX-License-Identifier: GPL-3.0-or-later
// Real units for the numbers the app shows (UIX-017, docs/17-hover-help.md
// section 3): frames as time, rows as time, a tone period as a pitch and
// the nearest note. The same code works the number out and words it, so a
// help card and a readout can never disagree.
//
// All timing is the target machine's own (ENG-011): a frame is 19.99 ms on
// a 128K and 20.48 ms on a Pentagon, never a round 20. The figures are the
// core's; nothing is kept twice.
//
// The words come from the text table (NFR-007), under units.*.
//
// Pure: no page, no sound.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  var help = ui.help = ui.help || {};
  var core = App.core;

  // Frames a second on each machine. The 128K's and the Pentagon's are the
  // core's. The 48K is for reference only (it has no sound chip built in):
  // 3,500,000 Hz / 69,888 T-states. [P: docs/17-hover-help.md section 3]
  var FRAME_RATE = Object.freeze({
    '128k': core.frameRate(core.machines.listed()[0].id),
    pentagon: core.frameRate('PENTAGON'),
    '48k': 3500000 / 69888
  });

  // The sound chip's clock in Hz on each machine that has one (ENG-002).
  var AY_CLOCK = Object.freeze({
    '128k': core.machines.listed()[0].chipClock,
    pentagon: core.machines.chipClock('PENTAGON')
  });

  // The song model's names for the machines are taken as well. The Next
  // stands on the 128K's timing until its own is known, as in the core. [A]
  var SONG_NAMES = Object.freeze({ ZX128: '128k', PENTAGON: 'pentagon', NEXT: '128k' });

  function machineKey(machine) {
    var key = Object.prototype.hasOwnProperty.call(SONG_NAMES, machine) ? SONG_NAMES[machine] : machine;
    if (!Object.prototype.hasOwnProperty.call(FRAME_RATE, key)) throw new RangeError('unknown machine: ' + machine);
    return key;
  }

  function need(value, name) {
    if (typeof value !== 'number' || !isFinite(value)) throw new RangeError(name + ' must be a number');
    return value;
  }

  function needPositive(value, name) {
    if (!(need(value, name) > 0)) throw new RangeError(name + ' must be above zero');
    return value;
  }

  // ---- the maths

  // One frame in milliseconds.
  function frameMs(machine) { return 1000 / FRAME_RATE[machineKey(machine)]; }

  function framesToMs(frames, machine) { return need(frames, 'frames') * frameMs(machine); }

  // How many times a second something happens that takes `frames` frames.
  function perSecond(frames, machine) { return FRAME_RATE[machineKey(machine)] / needPositive(frames, 'frames'); }

  // Rows at a speed (frames a row) as milliseconds.
  function rowsToMs(rows, speed, machine) { return framesToMs(need(rows, 'rows') * need(speed, 'speed'), machine); }

  // The pitch of a tone period in Hz, for a chip clock in Hz.
  function toneHz(period, clock) { return core.frequencyForPeriod(period, clock); }

  var NOTE_LETTERS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

  // The nearest note to a pitch (A4 = 440 Hz) and how far the pitch is from
  // it in whole cents, above zero for sharp: { name: 'A4', cents: 0 }.
  // Never -0.
  function noteName(hz) {
    var exact = 69 + 12 * Math.log(needPositive(hz, 'hz') / 440) / Math.LN2;
    var nearest = Math.round(exact);
    var cents = Math.round((exact - nearest) * 100);
    // Half a semitone out rounds to 50 either way; keep it on the note found.
    return {
      name: NOTE_LETTERS[((nearest % 12) + 12) % 12] + (Math.floor(nearest / 12) - 1),
      cents: cents === 0 ? 0 : cents
    };
  }

  // ---- the wording (docs/17 section 3, "Formatting rules")

  // A number to at most `places` decimals, with no trailing zeros.
  function upTo(value, places) {
    var scale = Math.pow(10, places);
    var rounded = Math.round(value * scale) / scale;
    return String(rounded === 0 ? 0 : rounded);
  }

  // Seconds to two decimals. A time too short to show that way keeps its
  // first two digits that are not zero, so it never reads "0 seconds".
  function secondsText(ms) {
    var s = ms / 1000;
    var text = upTo(s, 2);
    if (text === '0' && s !== 0) text = String(Number(s.toPrecision(2)));
    return ui.t(text === '1' ? 'units.second' : 'units.seconds', { n: text });
  }

  // The whole or tenths of milliseconds a time is shown as, or null when it
  // is shown in seconds: under 1 ms one decimal, up to 999 ms whole.
  function msNumber(ms) {
    if (Math.round(ms) >= 1000) return null;
    if (ms < 1) {
      var tenths = upTo(ms, 1);
      if (Number(tenths) < 1) return tenths;
    }
    return String(Math.round(ms));
  }

  // A time in the short form: '0.5 ms', '80 ms', '1 second', '1.92 seconds'.
  function formatDuration(ms) {
    var n = msNumber(need(ms, 'ms'));
    return n === null ? secondsText(ms) : ui.t('units.ms', { n: n });
  }

  // A time always in seconds: '0.08 seconds', '1 second'.
  function formatSeconds(ms) { return secondsText(need(ms, 'ms')); }

  // A time in full. Under a second both forms are given:
  // '80 milliseconds (0.08 seconds)'. From a second up: '1.92 seconds'.
  function formatLong(ms) {
    var n = msNumber(need(ms, 'ms'));
    if (n === null) return secondsText(ms);
    return ui.t('units.both', {
      ms: ui.t(n === '1' ? 'units.millisecond' : 'units.milliseconds', { n: n }),
      s: secondsText(ms)
    });
  }

  // A rate to at most one decimal: '50', '16.7', '12.5'.
  function formatRate(rate) { return upTo(need(rate, 'rate'), 1); }

  // Everything a card or a readout says about a number of frames:
  // { value: '4 frames', time: '80 ms', long: '80 milliseconds (0.08
  // seconds)', rate: '12.5 a second' }.
  function explainFrames(frames, machine) {
    var ms = framesToMs(frames, machine);
    return {
      value: ui.t(frames === 1 ? 'units.frame' : 'units.frames', { n: frames }),
      time: formatDuration(ms),
      long: formatLong(ms),
      rate: ui.t('units.a-second', { n: formatRate(perSecond(frames, machine)) })
    };
  }

  help.FRAME_RATE = FRAME_RATE;
  help.AY_CLOCK = AY_CLOCK;
  help.frameMs = frameMs;
  help.framesToMs = framesToMs;
  help.perSecond = perSecond;
  help.rowsToMs = rowsToMs;
  help.toneHz = toneHz;
  help.noteName = noteName;
  help.formatDuration = formatDuration;
  help.formatSeconds = formatSeconds;
  help.formatLong = formatLong;
  help.formatRate = formatRate;
  help.explainFrames = explainFrames;
})();
