// SPDX-License-Identifier: GPL-3.0-or-later
// The one sound form (FMT-032; docs/02-architecture.md, "The one sound
// form"): a sound stored as the lanes the chip plays, one step a frame, in
// the song's machine units, with what the sound editors were set with kept
// as labels that never play.
//
//   { lanes, release?, ranges?, labels }
//   lanes: { volume, switches?, pitch?, noise? }, each
//     { steps: [...], loop: n } (after its last step it goes back to step n)
//     or { steps: [...], hold: true } (it stays on its last step).
//     Steps:
//       volume    0 to 15, the sound's level before the channel volume scales it
//       switches  { tone?, noise?, levelOnly? }: true where on; a frame
//                 with neither tone nor noise is silent unless levelOnly
//                 (the level held, heard as a steady level)
//       pitch     { semitones?, cents? } relative to the note (cents are
//                 worked out into a period per note, so a pitch keeps its
//                 width on every note), or { fixedPeriod: 1 to 4095 } (a
//                 fixed pitch, in periods of the song's chip clock)
//       noise     0 to 31, the noise period on frames whose noise is on
//     An absent lane plays its default every frame: switches { tone },
//     pitch {}, noise 0.
//   release  1 to 255: after the note ends the level falls one step every
//            `release` frames from the level of the note's last frame,
//            starting on the note-off frame; left out, the note is cut
//   ranges   [{ from (a note), sound (this same form) }]: the last range
//            whose note is reached plays in place of the sound
//   labels   { settings }: the settings the sound was made with (the
//            editors' words: hex volume text, the fade, noise frames,
//            chord pattern, slide, a pitch in Hz). They never play; the
//            lanes are written from them (fromSettings) when the sound is
//            made, and again when the song's chip clock changes (rewrite),
//            as a fixed pitch is in periods of that clock.
//
//   core.soundForm.fromSettings(settings, clock) -> { form } or
//     { cannot: [field names] }: the lane form of a sound's settings for a
//     chip clock, or the settings it cannot yet hold exactly (a buzz, a
//     vibrato in Hz, a gate, a glide, a move, the scene's slides and
//     offsets: these still play by the planner, core.soundRunFrames)
//   core.soundForm.rewrite(form, clock) -> the form written again from its
//     labels for another chip clock
//   core.soundForm.errors(form) -> [{ at, why }], empty when the form is valid
//   core.soundForm.of(settings, clock) -> the form, kept for the same
//     settings object and clock, or null where it cannot hold them
//   core.soundForm.step(lane, age) -> the step a lane plays `age` frames
//     into a note
//   core.soundForm.wayOf(form, note) -> the form or the range a note plays
//
// Pure: no page, no sound output.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var core = App.core = App.core || {};
  var isInt = core.small.isInt;
  var isObject = core.small.isObject;

  // The most steps a lane holds: a frame count of a note at its longest
  // (a block's frames are counted in 16 bits).
  var MOST_STEPS = 65535;
  var LANE_NAMES = ['volume', 'switches', 'pitch', 'noise'];
  // The settings the lane form holds exactly, and those it keeps as labels
  // only because they do not play on a note of their own (Thicken's
  // cents play only where a part is marked to thicken).
  var HELD = ['volume', 'fade', 'noise', 'toneOff', 'levelOnly', 'pitch', 'arp', 'hz', 'slide', 'ranges', 'thicken'];

  function step(lane, age) {
    var n = lane.steps.length;
    if (age < n) return lane.steps[age];
    if (lane.hold) return lane.steps[n - 1];
    return lane.steps[lane.loop + (age - lane.loop) % (n - lane.loop)];
  }

  // A lane from a value a frame: `settle` is the first frame from which the
  // values repeat every `period` frames (period 0: they hold from there).
  function laneOf(at, settle, period) {
    var steps = [];
    var count = settle + Math.max(period, 1);
    if (count > MOST_STEPS) return null;
    for (var a = 0; a < count; a++) steps.push(at(a));
    if (!period) return { steps: steps, hold: true };
    return { steps: steps, loop: settle };
  }
  var framesOn = function (x, a) { return !!x && (x.all === true || x.frames.indexOf(a) !== -1); };
  // The frame after the last listed (0 for none listed or every frame).
  var settleOf = function (x) { return x && x.all !== true ? Math.max.apply(null, x.frames) + 1 : 0; };
  var same = function (x, y) { return JSON.stringify(x) === JSON.stringify(y); };
  // A lane whose every step is the default is left out.
  var DEFAULT = { switches: { tone: true }, pitch: {}, noise: 0 };

  function wayFromSettings(s, clock, cannot) {
    Object.keys(s).forEach(function (k) { if (HELD.indexOf(k) === -1 && cannot.indexOf(k) === -1) cannot.push(k); });
    if (cannot.length) return null;
    var lanes = {};
    // Volume: the hex digits, '|' before the part that loops; with none
    // the last level holds.
    var digits = s.volume.replace('|', '').split('').map(function (c) { return parseInt(c, 16); });
    var bar = s.volume.indexOf('|');
    lanes.volume = bar < 0 || bar >= digits.length ? { steps: digits, hold: true } : { steps: digits, loop: bar };
    // Switches: the tone off on the frames listed, the hiss on the frames
    // listed, the level alone on the frames listed (no tone there; the
    // hiss listed for the frame wins over the level alone).
    var sw = laneOf(function (a) {
      var x = {};
      var noise = !!s.noise && framesOn(s.noise, a);
      var only = framesOn(s.levelOnly, a);
      if (!framesOn(s.toneOff, a) && !only) x.tone = true;
      if (noise) x.noise = true;
      if (only && !noise) x.levelOnly = true;
      return x;
    }, Math.max(settleOf(s.noise), settleOf(s.toneOff), settleOf(s.levelOnly)), 0);
    if (!sw) { cannot.push('noise'); return null; }
    lanes.switches = sw;
    if (s.noise) lanes.noise = { steps: [s.noise.period], hold: true };
    // Pitch: a fixed pitch in periods of the clock; else the chord
    // pattern's step (for its first `frames` only, if it says) and the
    // pitch steps (the last held) in semitones, and the slide in from
    // below in cents.
    if (s.hz) lanes.pitch = { steps: [{ fixedPeriod: core.periodForFrequency(s.hz, clock) }], hold: true };
    else {
      var arp = s.arp || null;
      var arpLimited = !!arp && arp.frames !== undefined;
      var settle = Math.max(s.pitch ? s.pitch.length - 1 : 0, s.slide ? s.slide.frames : 0, arpLimited ? arp.frames : 0);
      var period = arp && !arpLimited ? arp.speed * arp.steps.length : 0;
      var pitch = laneOf(function (a) {
        var semis = (arp && (!arpLimited || a < arp.frames) ? arp.steps[Math.floor(a / arp.speed) % arp.steps.length] : 0) +
          (s.pitch ? s.pitch[Math.min(a, s.pitch.length - 1)] : 0);
        var cents = s.slide && a < s.slide.frames ? s.slide.cents * (s.slide.frames - a) / s.slide.frames : 0;
        var x = {};
        if (semis) x.semitones = semis;
        if (cents) x.cents = cents;
        return x;
      }, settle, period);
      if (!pitch) { cannot.push('arp'); return null; }
      lanes.pitch = pitch;
    }
    Object.keys(DEFAULT).forEach(function (name) {
      var l = lanes[name];
      if (l && l.steps.every(function (x) { return same(x, DEFAULT[name]); })) delete lanes[name];
    });
    var form = { lanes: lanes };
    if (s.fade) form.release = s.fade;
    return form;
  }

  function fromSettings(settings, clock) {
    var cannot = [];
    if (!isObject(settings)) return { cannot: ['volume'] };
    var form = wayFromSettings(settings, clock, cannot);
    if (form && Array.isArray(settings.ranges)) {
      form.ranges = settings.ranges.map(function (r) {
        var w = wayFromSettings(r.sound, clock, cannot);
        return w ? { from: r.from, sound: w } : null;
      });
    }
    if (cannot.length) return { cannot: cannot };
    form.labels = { settings: JSON.parse(JSON.stringify(settings)) };
    return { form: form };
  }

  function rewrite(form, clock) {
    var made = fromSettings(form.labels.settings, clock);
    if (made.cannot) throw new RangeError('the sound\'s labels cannot be written as lanes: ' + made.cannot.join(', '));
    return made.form;
  }

  function wayOf(form, note) {
    var w = form;
    if (Array.isArray(form.ranges)) form.ranges.forEach(function (r) { if (note >= r.from) w = r.sound; });
    return w;
  }

  // ---- the check
  function stepWhy(name, x) {
    if (name === 'volume') return isInt(x, 0, 15) ? null : 'must be a level 0 to 15';
    if (name === 'noise') return isInt(x, 0, 31) ? null : 'must be a noise period 0 to 31';
    if (!isObject(x)) return 'must be an object';
    var keys = Object.keys(x);
    if (name === 'switches') {
      for (var i = 0; i < keys.length; i++) {
        if (['tone', 'noise', 'levelOnly'].indexOf(keys[i]) === -1) return 'unknown field ' + keys[i];
        if (x[keys[i]] !== true) return keys[i] + ' must be true, or left out';
      }
      if (x.levelOnly && (x.tone || x.noise)) return 'levelOnly is a frame with neither tone nor noise';
      return null;
    }
    if (x.fixedPeriod !== undefined) {
      if (keys.length !== 1) return 'a fixed period stands alone';
      return isInt(x.fixedPeriod, 1, 4095) ? null : 'fixedPeriod must be 1 to 4095';
    }
    for (var j = 0; j < keys.length; j++) {
      if (keys[j] !== 'semitones' && keys[j] !== 'cents') return 'unknown field ' + keys[j];
    }
    if (x.semitones !== undefined && !isInt(x.semitones, -144, 144)) return 'semitones must be a whole number -144 to 144';
    if (x.cents !== undefined && !(typeof x.cents === 'number' && isFinite(x.cents) && Math.abs(x.cents) <= 14400)) return 'cents must be a number';
    return null;
  }
  function wayErrors(form, at, out, inRange) {
    var bad = function (where, why) { out.push({ at: at + where, why: why }); };
    if (!isObject(form)) { bad('', 'must be a sound'); return; }
    Object.keys(form).forEach(function (k) {
      var allowed = inRange ? ['lanes', 'release'] : ['lanes', 'release', 'ranges', 'labels'];
      if (allowed.indexOf(k) === -1) bad('.' + k, 'is not a field of a sound');
    });
    if (form.release !== undefined && !isInt(form.release, 1, 255)) bad('.release', 'must be 1 to 255 frames a step, or left out');
    var lanes = form.lanes;
    if (!isObject(lanes)) { bad('.lanes', 'must be an object of lanes'); return; }
    if (lanes.volume === undefined) bad('.lanes.volume', 'is needed');
    Object.keys(lanes).forEach(function (name) {
      var lane = lanes[name];
      var w = '.lanes.' + name;
      if (LANE_NAMES.indexOf(name) === -1) { bad(w, 'is not a lane'); return; }
      if (!isObject(lane)) { bad(w, 'must be an object'); return; }
      Object.keys(lane).forEach(function (k) { if (['steps', 'loop', 'hold'].indexOf(k) === -1) bad(w, 'unknown field ' + k); });
      if (!Array.isArray(lane.steps) || !lane.steps.length || lane.steps.length > MOST_STEPS) { bad(w + '.steps', 'must hold 1 to ' + MOST_STEPS + ' steps'); return; }
      if (lane.hold !== undefined) {
        if (lane.hold !== true) bad(w + '.hold', 'must be true, or left out');
        if (lane.loop !== undefined) bad(w + '.loop', 'a lane that holds has no loop');
      } else if (!isInt(lane.loop, 0, lane.steps.length - 1)) bad(w + '.loop', 'must point at one of its steps, or the lane must hold');
      for (var i = 0; i < lane.steps.length; i++) {
        var why = stepWhy(name, lane.steps[i]);
        if (why) { bad(w + '.steps[' + i + ']', why); break; }
      }
    });
  }
  function errors(form) {
    var out = [];
    wayErrors(form, '', out, false);
    if (!isObject(form)) return out;
    if (form.ranges !== undefined) {
      if (!Array.isArray(form.ranges) || !form.ranges.length) out.push({ at: '.ranges', why: 'must list its ranges, or be left out' });
      else {
        form.ranges.forEach(function (r, i) {
          if (!isObject(r) || !isInt(r.from, 0, 127)) { out.push({ at: '.ranges[' + i + ']', why: 'must have a note it starts from' }); return; }
          if (i > 0 && isObject(form.ranges[i - 1]) && r.from <= form.ranges[i - 1].from) out.push({ at: '.ranges[' + i + '].from', why: 'must be above the range before' });
          wayErrors(r.sound, '.ranges[' + i + '].sound', out, true);
        });
      }
    }
    if (!isObject(form.labels) || !isObject(form.labels.settings)) out.push({ at: '.labels', why: 'must hold the settings the sound was made with' });
    return out;
  }

  // The forms made, kept by the settings and the clock, so a song played
  // again does not write its sounds' lanes again. Kept by the settings'
  // text, not the object, so a sound edited in place is written afresh.
  var KEPT_MOST = 512;
  var kept = new Map();
  function of(settings, clock) {
    if (!isObject(settings)) return null;
    var key = clock + ':' + JSON.stringify(settings);
    if (kept.has(key)) return kept.get(key);
    var form = fromSettings(settings, clock).form || null;
    if (kept.size >= KEPT_MOST) kept.clear();
    kept.set(key, form);
    return form;
  }

  core.soundForm = {
    MOST_STEPS: MOST_STEPS,
    fromSettings: fromSettings,
    rewrite: rewrite,
    errors: errors,
    of: of,
    step: step,
    wayOf: wayOf
  };
})();
