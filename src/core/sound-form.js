// SPDX-License-Identifier: GPL-3.0-or-later
// The one sound form (FMT-032; docs/02-architecture.md, "The one sound
// form"): a sound stored as the lanes the chip plays, one step a frame, in
// the song's machine units, with what the sound editors were set with kept
// as labels that never play.
//
//   { lanes, release?, buzz?, lite?, ranges?, labels }
//   lanes: { volume, switches?, pitch?, noise?, buzz? }, each
//     { steps: [...], loop: n } (after its last step it goes back to step n)
//     or { steps: [...], hold: true } (it stays on its last step).
//     Steps:
//       volume    0 to 15, the sound's level before the channel volume scales it
//       switches  { tone?, noise?, levelOnly?, mute? }: true where on; a
//                 frame with neither tone nor noise is silent unless
//                 levelOnly (the level held, heard as a steady level);
//                 mute: a gate's silent frame (silent, its other switches
//                 kept for a buzz playing there)
//       pitch     { semitones?, cents? } relative to the note (cents are
//                 worked out into a period per note, so a pitch keeps its
//                 width on every note), or { fixedPeriod: 1 to 4095 } (a
//                 fixed pitch, in periods of the song's chip clock)
//       noise     0 to 31, the noise period on frames whose noise is on
//       buzz      {} (off) or { shape 0 to 15 (the shape in force), tone?
//                 (the tone under it), restart? (the shape written again
//                 on this frame), add? (periods added: the drift) }; the
//                 buzz plays only while the note is held
//     An absent lane plays its default every frame: switches { tone },
//     pitch {}, noise 0.
//   vibrato  { cents, hz, from }: kept as its setting (D0k, 19 December
//            2026), its width in cents and speed in Hz, from the note's
//            frame `from`; worked out per note at the machine's frame rate
//            (vibratoCents) and added to the pitch lane's cents, as no
//            vibrato of the library repeats in whole frames
//   release  1 to 255: after the note ends the level falls one step every
//            `release` frames from the level of the note's last frame,
//            starting on the note-off frame; left out, the note is cut
//   buzz     with a buzz lane: { shape, ratio?, fixedPeriod?, detune?,
//            toneDetune?, sweep?, atNote?, free?, endLow?, strikeAgain?,
//            gate?, gateSweep?, outOfTuneLite? }: how the buzz period is
//            found (by the note, or fixed: a buzz in seconds in periods of
//            the clock, rewritten with it) and what is worked out per
//            note (the sweep, the formant gate, endLow's last frames, the
//            Lite version standing in for a buzz out of tune)
//   lite     the tone-only version: { lanes, release? }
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
//     chip clock, or the settings it cannot yet hold exactly (a glide,
//     a move, the scene's slides and offsets, a formant gate
//     on a buzz of no note: these still play by the planner,
//     core.soundRunFrames)
//   core.soundForm.rewrite(form, clock) -> the form written again from its
//     labels for another chip clock
//   core.soundForm.errors(form) -> [{ at, why }], empty when the form is valid
//   core.soundForm.of(settings, clock) -> the form, kept for the same
//     settings object and clock, or null where it cannot hold them
//   core.soundForm.step(lane, age) -> the step a lane plays `age` frames
//     into a note
//   core.soundForm.wayOf(form, note) -> the form or the range a note plays
//   core.soundForm.vibratoCents(vibrato, age, rate) -> the vibrato's cents
//     `age` frames into a note at `rate` frames a second (0 before its
//     start); the planner and the sequencer both use it
//   core.soundForm.lowEndMoves(clock, rate, written, from, h, most, asked,
//     periodAt) -> the buzz periods of a note's last frames moved so its
//     wave ends low (endLow; the planner and the sequencer both use it)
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
  var LANE_NAMES = ['volume', 'switches', 'pitch', 'noise', 'buzz'];
  // The settings the lane form holds exactly, and those it keeps as labels
  // only because they do not play on a note of their own (Thicken's
  // cents play only where a part is marked to thicken).
  var HELD = ['volume', 'fade', 'noise', 'toneOff', 'levelOnly', 'pitch', 'arp', 'hz', 'slide', 'vibrato', 'ranges', 'thicken', 'gate', 'buzz', 'lite'];
  // The buzz settings it holds: each frame's (from, until, the restarts,
  // the tone under it, the drift) in the buzz lane, the rest in `buzz`.
  var BUZZ_HELD = ['shape', 'tone', 'toneOff', 'from', 'until', 'restartEvery', 'restarts', 'drift', 'ratio', 'detune', 'toneDetune',
    'seconds', 'sweep', 'atNote', 'endLow', 'free', 'gate', 'gateSweep', 'strikeAgain'];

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

  function wayFromSettings(s, clock, cannot, isLite) {
    var no = function (k) { if (cannot.indexOf(k) === -1) cannot.push(k); };
    Object.keys(s).forEach(function (k) { if (HELD.indexOf(k) === -1) no(k); });
    var b = isObject(s.buzz) ? s.buzz : null;
    if (b) {
      Object.keys(b).forEach(function (k) { if (BUZZ_HELD.indexOf(k) === -1) no('buzz.' + k); });
      // A formant gate on a buzz of no note (seconds, a fixed pitch) has no
      // tone to follow: the planner's case alone.
      if (b.gate && (b.seconds || s.hz)) no('buzz.gate');
    }
    // A Lite version is one way of tone alone.
    if (isLite && (s.ranges || s.lite || b)) no('lite');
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
    // The gate's silent frames are marked `mute`: silent, their other
    // switches kept (a buzz playing there is heard with its hiss), and the
    // volume lane left as it is, so a release starts from the level ungated.
    var gate = isObject(s.gate) ? s.gate : null;
    var sw = laneOf(function (a) {
      var x = {};
      var noise = !!s.noise && framesOn(s.noise, a);
      var only = framesOn(s.levelOnly, a);
      if (!framesOn(s.toneOff, a) && !only) x.tone = true;
      if (noise) x.noise = true;
      if (only && !noise) x.levelOnly = true;
      if (gate && a % (gate.on + gate.off) >= gate.on) x.mute = true;
      return x;
    }, Math.max(settleOf(s.noise), settleOf(s.toneOff), settleOf(s.levelOnly)), gate ? gate.on + gate.off : 0);
    if (!sw) { no('noise'); return null; }
    lanes.switches = sw;
    if (s.noise) lanes.noise = { steps: [s.noise.period], hold: true };
    // The buzz lane: on the frames from `from` up to `until`, the shape in
    // force (the sound's, or the last restart's that names one), the tone
    // under it, a restart where the shape is written again, and the drift's
    // periods added; {} where the buzz is off. The buzz plays only while
    // the note is held.
    if (b) {
      var until = b.until === undefined ? null : b.until;
      var restarts = Array.isArray(b.restarts) ? b.restarts : [];
      var bz = laneOf(function (a) {
        if (a < (b.from || 0) || (until !== null && a >= until)) return {};
        var x = { shape: b.shape };
        restarts.forEach(function (r) { if (r.at <= a && r.shape !== undefined) x.shape = r.shape; });
        if (b.tone && !framesOn(b.toneOff, a)) x.tone = true;
        if (a === (b.from || 0) || b.restartEvery || restarts.some(function (r) { return r.at === a; })) x.restart = true;
        if (b.drift) x.add = Math.floor(a / b.drift.every) % 2 ? -b.drift.by : b.drift.by;
        return x;
      }, Math.max((b.from || 0) + 1, until === null ? 0 : until, settleOf(b.toneOff),
        restarts.length ? restarts[restarts.length - 1].at + 1 : 0), b.drift ? 2 * b.drift.every : 0);
      if (!bz) { no('buzz'); return null; }
      lanes.buzz = bz;
    }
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
    // The vibrato as its setting (D0k, 19 December 2026): no library
    // vibrato repeats in whole frames, so its cents are worked out per note
    // at the machine's frame rate (vibratoCents), not stored as a lane.
    if (isObject(s.vibrato)) form.vibrato = { cents: s.vibrato.cents, hz: s.vibrato.hz, from: s.vibrato.from };
    if (b) form.buzz = buzzOf(s, b, clock);
    if (isObject(s.lite)) {
      var lite = wayFromSettings(s.lite, clock, cannot, true);
      if (!lite) return null;
      form.lite = lite;
    }
    return form;
  }
  // How a sound's buzz period is found (form.buzz): by the note, `ratio`
  // times its tone's (1 left out), or `fixedPeriod`, a buzz in seconds in
  // periods of the clock (on frames of a one-shot shape, or every frame
  // where the sound's own shape repeats), with `detune` added, `sweep`
  // over the note, `atNote` (from the written note, not its pitch moves),
  // `free` (no tuning limit), the formant `gate` and its `gateSweep`, the
  // tone's own `toneDetune` under it, `endLow` and `strikeAgain` as the
  // settings say; `outOfTuneLite` where a note whose buzz is out of tune
  // plays the Lite version (core.liteCoversBuzz: it is heard on every
  // frame the buzz plays).
  function buzzOf(s, b, clock) {
    var out = { shape: b.shape };
    if (b.ratio !== undefined && b.ratio !== 1) out.ratio = b.ratio;
    if (b.seconds) out.fixedPeriod = Math.round(clock * b.seconds / 256);
    ['detune', 'toneDetune', 'sweep'].forEach(function (k) { if (b[k]) out[k] = b[k]; });
    ['atNote', 'free', 'endLow'].forEach(function (k) { if (b[k]) out[k] = true; });
    if (b.strikeAgain !== undefined) out.strikeAgain = b.strikeAgain;
    if (b.gate) {
      out.gate = b.gate;
      out.gateSweep = b.gateSweep === undefined ? core.GATE_SWEEP_HZ : b.gateSweep;
    }
    if (isObject(s.lite) && core.liteCoversBuzz(s) && !b.seconds && !s.hz && (!b.free || b.gate)) out.outOfTuneLite = true;
    return out;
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

  // The vibrato's cents `age` frames into a note, at `rate` frames a second:
  // a sine of its width, at its speed, from its start (0 before it).
  function vibratoCents(v, age, rate) {
    if (!v || age < v.from) return 0;
    return v.cents * Math.sin(2 * Math.PI * v.hz * (age - v.from) / rate);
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
    if (name === 'buzz') {
      if (!keys.length) return null;
      for (var b = 0; b < keys.length; b++) {
        if (['shape', 'tone', 'restart', 'add'].indexOf(keys[b]) === -1) return 'unknown field ' + keys[b];
      }
      if (!isInt(x.shape, 0, 15)) return 'a buzz frame has its shape, 0 to 15 ({} where the buzz is off)';
      if ((x.tone !== undefined && x.tone !== true) || (x.restart !== undefined && x.restart !== true)) return 'tone and restart must be true, or left out';
      if (x.add !== undefined && !isInt(x.add, -255, 255)) return 'add must be whole periods, -255 to 255';
      return null;
    }
    if (name === 'switches') {
      for (var i = 0; i < keys.length; i++) {
        if (['tone', 'noise', 'levelOnly', 'mute'].indexOf(keys[i]) === -1) return 'unknown field ' + keys[i];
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
  function buzzErrors(b, bad) {
    if (!isObject(b)) { bad('.buzz', 'must be an object'); return; }
    Object.keys(b).forEach(function (k) {
      if (['shape', 'ratio', 'fixedPeriod', 'detune', 'toneDetune', 'sweep', 'atNote', 'free', 'endLow', 'strikeAgain', 'gate', 'gateSweep', 'outOfTuneLite'].indexOf(k) === -1) bad('.buzz.' + k, 'is not a field of a buzz');
    });
    if (!isInt(b.shape, 0, 15)) bad('.buzz.shape', 'must be 0 to 15');
    ['ratio', 'gate', 'gateSweep'].forEach(function (k) { if (b[k] !== undefined && !(typeof b[k] === 'number' && isFinite(b[k]) && b[k] > 0)) bad('.buzz.' + k, 'must be more than 0'); });
    if (b.fixedPeriod !== undefined && !isInt(b.fixedPeriod, 0, 65535)) bad('.buzz.fixedPeriod', 'must be 0 to 65535');
    ['detune', 'toneDetune'].forEach(function (k) { if (b[k] !== undefined && !isInt(b[k], -255, 255)) bad('.buzz.' + k, 'must be whole periods'); });
    if (b.sweep !== undefined && !(typeof b.sweep === 'number' && isFinite(b.sweep))) bad('.buzz.sweep', 'must be a number');
    ['atNote', 'free', 'endLow', 'outOfTuneLite'].forEach(function (k) { if (b[k] !== undefined && b[k] !== true) bad('.buzz.' + k, 'must be true, or left out'); });
    if (b.strikeAgain !== undefined && typeof b.strikeAgain !== 'boolean') bad('.buzz.strikeAgain', 'must be true or false');
  }
  function wayErrors(form, at, out, inRange, isLite) {
    var bad = function (where, why) { out.push({ at: at + where, why: why }); };
    if (!isObject(form)) { bad('', 'must be a sound'); return; }
    Object.keys(form).forEach(function (k) {
      var allowed = isLite ? ['lanes', 'release', 'vibrato'] : inRange ? ['lanes', 'release', 'vibrato', 'buzz', 'lite'] : ['lanes', 'release', 'vibrato', 'buzz', 'lite', 'ranges', 'labels'];
      if (allowed.indexOf(k) === -1) bad('.' + k, 'is not a field of ' + (isLite ? 'a Lite version' : 'a sound'));
    });
    if (form.vibrato !== undefined) {
      var v = form.vibrato;
      var num = function (x) { return typeof x === 'number' && isFinite(x); };
      if (!isObject(v) || Object.keys(v).some(function (k) { return ['cents', 'hz', 'from'].indexOf(k) === -1; }) ||
        !num(v.cents) || !num(v.hz) || !isInt(v.from, 0, 1e6)) bad('.vibrato', 'must be { cents, hz, from }: its width, its speed and the frame it starts on');
    }
    if (form.buzz !== undefined) buzzErrors(form.buzz, bad);
    if (isObject(form.lanes) && (form.lanes.buzz !== undefined) !== (form.buzz !== undefined)) bad('.buzz', 'a buzz lane and the buzz go together');
    if (form.lite !== undefined) {
      if (form.buzz === undefined) bad('.lite', 'is the tone-only version of a sound with a buzz');
      wayErrors(form.lite, at + '.lite', out, true, true);
    }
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

  // ---- a buzz that ends at the low point of its wave (buzz.endLow) ---------
  // A buzz cut at a note's end stops wherever its wave is: a triangle (its
  // tone off) cut near the top of its wave drops from full to silence at
  // once, a click the held note never makes (measured 9 December
  // 2026). For a sound marked endLow the note's last buzz frame plays at
  // the buzz period that brings the wave to its lowest step just as the
  // frame ends, so the cut that follows is silent; no frame is added and
  // no level is lowered. The chip's envelope steps once every `period`
  // ticks of the clock over 8, 32 steps a ramp (the engine's count; the
  // chip's 16 levels are its pairs), from the frame its shape was written.
  // The planner and the sequencer's lanes both end a buzz by this.
  var ENV_DOWN = 0, ENV_UP = 1, ENV_BOTTOM = 2, ENV_TOP = 3;
  var ENV_HALVES = [
    [ENV_DOWN, ENV_BOTTOM], [ENV_DOWN, ENV_BOTTOM], [ENV_DOWN, ENV_BOTTOM], [ENV_DOWN, ENV_BOTTOM],
    [ENV_UP, ENV_BOTTOM], [ENV_UP, ENV_BOTTOM], [ENV_UP, ENV_BOTTOM], [ENV_UP, ENV_BOTTOM],
    [ENV_DOWN, ENV_DOWN], [ENV_DOWN, ENV_BOTTOM], [ENV_DOWN, ENV_UP], [ENV_DOWN, ENV_TOP],
    [ENV_UP, ENV_UP], [ENV_UP, ENV_TOP], [ENV_UP, ENV_DOWN], [ENV_UP, ENV_BOTTOM]
  ];
  // The envelope as its shape is written: { shape, half, step (0 to 31), count }.
  function envWritten(shape) {
    var x = { shape: shape & 15, half: 0, step: 0, count: 0 };
    envHalf(x);
    return x;
  }
  function envHalf(x) {
    var act = ENV_HALVES[x.shape][x.half];
    x.step = act === ENV_DOWN || act === ENV_TOP ? 31 : 0;
  }
  // The envelope after `ticks` ticks at `period`.
  function envRun(x, period, ticks) {
    var first = x.count + 1 >= period ? 1 : period - x.count;
    var k = ticks >= first ? 1 + Math.floor((ticks - first) / period) : 0;
    x.count = k ? ticks - first - (k - 1) * period : x.count + ticks;
    // A repeating shape repeats every 64 steps; any other holds within 64.
    var shape = x.shape;
    k = shape === 8 || shape === 10 || shape === 12 || shape === 14 ? k % 64 : Math.min(k, 64);
    // The k steps a ramp at a time (the same as one step at a time): a ramp
    // runs to its end, then the next half starts; a held half holds.
    while (k > 0) {
      var act = ENV_HALVES[shape][x.half];
      var room;
      if (act === ENV_UP) room = 31 - x.step;
      else if (act === ENV_DOWN) room = x.step;
      else break;
      if (k <= room) { x.step += act === ENV_UP ? k : -k; break; }
      k -= room + 1;
      x.half ^= 1;
      envHalf(x);
    }
    return x;
  }
  var envCopy = function (x) { return { shape: x.shape, half: x.half, step: x.step, count: x.count }; };
  // The ticks of frame h of a block, as whole ticks of the running clock.
  var frameTicks = function (clock, rate, h) { var t = clock / 8 / rate; return Math.round((h + 1) * t) - Math.round(h * t); };
  // How far a frame's buzz period may move from the one asked: a PT3
  // sample line moves the envelope period by -16 to 15 from its start
  // (pt3-spec 3), so every export holds the ending exactly.
  var LOW_END_MOVES = [-16, 15];
  // How many of the note's last frames may move [M: 9 December 2026, the 19
  // marked sounds at every third note of their ranges held 40 to 47 frames
  // on the 128K: with 3, 1,286 of 1,352 ends make no step over 1.2 times
  // the held wave's (before, none moving: 527 over); the rest are the lowest
  // notes, where a move of 16 changes the period least, a chord pattern
  // moving the buzz every frame, and a tone tail's own start].
  var LOW_END_FRAMES = 3;
  // Note ends kept between plans: at most this many, then all let go [A: the first starter's whole song
  // has tens of buzz ends; a song of thousands of notes plans in pieces of this].
  var LOW_END_KEPT = 4096;
  var lowEndKept = new Map();
  var lowEndSearched = 0;
  // The chip's level (0 to 15) a step of the envelope plays at.
  var envLevel = function (step) { return step >> 1; };
  // The note's last buzz frame h, its buzz period `asked`: the periods of
  // its last frames moved (the first of them first; [] where none moves),
  // within LOW_END_MOVES, so the wave ends the frame on the chip's level 0,
  // else as low as it can: the lowest level, then the smallest largest
  // move (a bend of the buzz's pitch for a frame or three), then the
  // fewest frames moved. `written`: the shape written on frame `from` (the
  // last frame at or before h that wrote it); `most`: how many of the
  // frames up to h may move (LOW_END_FRAMES at most); periodAt(f): frame
  // f's buzz period. The frames are counted from the block's (or the
  // run's) first, as their ticks are.
  // The ending depends only on the envelope as the shape was written, each frame's period and length from
  // there to the note's end, the period asked and how many frames may move: kept by those, so a song played
  // again after a change (UIX-024) does not search its unchanged notes again.
  function lowEndMoves(clock, rate, written, from, h, most, asked, periodAt) {
    var start = envWritten(written);
    var moves = [];
    for (var d = 0; d <= Math.max(-LOW_END_MOVES[0], LOW_END_MOVES[1]); d++) {
      [-d, d].forEach(function (v) { if (v >= LOW_END_MOVES[0] && v <= LOW_END_MOVES[1] && moves.indexOf(v) === -1 && asked + v >= 1 && asked + v <= 65535) moves.push(v); });
    }
    var key = [start.shape, start.half, start.step, start.count, asked, most].join(',');
    for (var k = from; k <= h; k++) key += ';' + periodAt(k) + ':' + frameTicks(clock, rate, k);
    var kept = lowEndKept.get(key);
    if (!kept) {
      kept = lowEndSearch(clock, rate, periodAt, from, h, most, start, asked, moves);
      if (lowEndKept.size >= LOW_END_KEPT) lowEndKept.clear();
      lowEndKept.set(key, kept);
    }
    return kept;
  }
  // The search itself.
  function lowEndSearch(clock, rate, periodAt, from, h, most, start, asked, moves) {
    lowEndSearched += 1;
    var moved = [];
    var scratch = { shape: 0, half: 0, step: 0, count: 0 };
    var best = { level: 99, most: 0, moved: [] };
    var better = function (level, big, n) {
      return level < best.level || (level === best.level && (big < best.most || (big === best.most && n < best.moved.length)));
    };
    for (var m = 0; m <= most; m++) {
      // The envelope at the start of the first frame that may move (at
      // the end of the note where none moves).
      var x = envCopy(start);
      for (var f = from; f <= h - m; f++) envRun(x, periodAt(f), frameTicks(clock, rate, f));
      if (m === 0) {
        if (better(envLevel(x.step), 0, 0)) best = { level: envLevel(x.step), most: 0, moved: [] };
        continue;
      }
      search(x, h + 1 - m, 0, 0);
    }
    // The same order and the same choice as trying every list of moves, with nothing made per try: the moves
    // so far are in `moved` (depth of them), and the last frame's envelope is run on one scratch copy.
    function search(x, f, depth, big) {
      var ticks = frameTicks(clock, rate, f);
      for (var i = 0; i < moves.length; i++) {
        var d = moves[i];
        var b = Math.max(big, Math.abs(d));
        // No smaller largest move is left for a level 0 already found.
        if (best.level === 0 && b > best.most) break;
        moved[depth] = asked + d;
        if (f < h) { search(envRun(envCopy(x), asked + d, ticks), f + 1, depth + 1, b); continue; }
        scratch.shape = x.shape; scratch.half = x.half; scratch.step = x.step; scratch.count = x.count;
        var level = envLevel(envRun(scratch, asked + d, ticks).step);
        if (better(level, b, depth + 1)) best = { level: level, most: b, moved: moved.slice(0, depth + 1) };
      }
    }
    return best.moved;
  }
  // For the tests: how many note ends were searched (not found kept); reset (true) also lets the kept ones go.
  function lowEndStats(reset) {
    if (reset) { lowEndSearched = 0; lowEndKept.clear(); }
    return { searched: lowEndSearched, kept: lowEndKept.size };
  }

  core.soundForm = {
    LOW_END_FRAMES: LOW_END_FRAMES,
    lowEndMoves: lowEndMoves,
    lowEndStats: lowEndStats,
    fromSettings: fromSettings,
    rewrite: rewrite,
    errors: errors,
    of: of,
    step: step,
    vibratoCents: vibratoCents,
    wayOf: wayOf
  };
})();
