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

  // ---- the written form (FMT-032; docs/04-file-formats.md, "The written
  // sound form"): how a form is written in a preset file or a project file,
  // so a run of equal steps is written once and a label does not repeat
  // what the lanes hold. read(write(form)) is the form, field for field.
  //   A lane is written as text where each step is one character: the
  //   volume (0 to F, hex), the switches (a hex digit of their sum: tone 1,
  //   noise 2, levelOnly 4, mute 8) and the noise (0 to V, base 32). The
  //   pitch and the buzz are written as a list of steps, each a short word:
  //   a pitch of semitones alone as its number (0 for none), else its parts
  //   in a text, apart by spaces: the semitones as a number, the cents
  //   ending c, a fixed period ending p ("12 -50c", "-100c", "284p"); a buzz
  //   step "-" where the buzz is off, else its shape (a hex digit), t where
  //   the tone plays under it, r where the shape is written again, and the
  //   periods added with their sign ("8tr", "C", "A+2"). A run of equal
  //   steps is written once with its count, X(n) in text, [n, step] in a
  //   list, where that is the shorter. A bar, '|' in text or "|" in a list,
  //   stands before the step the lane loops back to; with none the lane
  //   holds its last step.
  //   A range whose sound is the sound's Lite version, lanes and all, is
  //   written "lite" (so is its label where it is the Lite's).
  //   A label written "=" is read from the lanes: a volume text, a noise,
  //   the tone's off frames, the pitch steps, a slide, a chord pattern, a
  //   vibrato and a buzz, wherever the lanes give the setting exactly
  //   (write checks it field by field) and "=" is the shorter.
  var TEXT_DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUV';
  var SWITCH_BITS = [['tone', 1], ['noise', 2], ['levelOnly', 4], ['mute', 8]];
  var TEXT_LANES = {
    volume: { most: 15, of: function (x) { return x; }, step: function (v) { return v; } },
    noise: { most: 31, of: function (x) { return x; }, step: function (v) { return v; } },
    switches: {
      most: 15,
      of: function (x) { return SWITCH_BITS.reduce(function (sum, b) { return sum + (x[b[0]] ? b[1] : 0); }, 0); },
      step: function (v) { var x = {}; SWITCH_BITS.forEach(function (b) { if (v & b[1]) x[b[0]] = true; }); return x; }
    }
  };
  var FROM_LANES = '=';
  var LITE = 'lite';
  var BUZZ_OFF = '-';

  // A lane's steps cut into runs of equal steps: [{ step, count }].
  function runsOf(steps) {
    var out = [];
    steps.forEach(function (x) {
      var last = out[out.length - 1];
      if (last && same(last.step, x)) last.count += 1;
      else out.push({ step: x, count: 1 });
    });
    return out;
  }
  // A number as written, read back exactly.
  var numberText = function (n) { return String(n); };
  var numberOf = function (t, no) {
    var n = Number(t);
    if (t === '' || !isFinite(n) || String(n) !== t) no('has a step it cannot hold: ' + t);
    return n;
  };
  var LIST_STEPS = {
    pitch: {
      write: function (x) {
        var keys = Object.keys(x);
        if (!keys.length) return 0;
        if (keys.length === 1 && keys[0] === 'semitones') return x.semitones;
        return keys.map(function (k) {
          return numberText(x[k]) + (k === 'cents' ? 'c' : k === 'fixedPeriod' ? 'p' : '');
        }).join(' ');
      },
      read: function (w, no) {
        if (typeof w === 'number') {
          if (!isInt(w, -144, 144)) no('has a step it cannot hold: ' + w);
          return w ? { semitones: w } : {};
        }
        if (typeof w !== 'string') no('has a step it cannot hold: ' + JSON.stringify(w));
        var x = {};
        w.split(' ').forEach(function (part) {
          var unit = part.slice(-1);
          var k = unit === 'c' ? 'cents' : unit === 'p' ? 'fixedPeriod' : 'semitones';
          if (x[k] !== undefined) no('has a step it cannot hold: ' + w);
          x[k] = numberOf(k === 'semitones' ? part : part.slice(0, -1), no);
        });
        return x;
      }
    },
    buzz: {
      write: function (x) {
        if (x.shape === undefined) return BUZZ_OFF;
        var keys = Object.keys(x);
        var order = ['shape', 'tone', 'restart', 'add'].filter(function (k) { return x[k] !== undefined; });
        // A step whose fields are not in the written order stays an object.
        if (!same(keys, order)) return x;
        return TEXT_DIGITS[x.shape] + (x.tone ? 't' : '') + (x.restart ? 'r' : '') +
          (x.add === undefined ? '' : (x.add < 0 ? '' : '+') + numberText(x.add));
      },
      read: function (w, no) {
        if (w === BUZZ_OFF) return {};
        if (isObject(w)) return JSON.parse(JSON.stringify(w));
        var m = typeof w === 'string' ? /^([0-9A-F])(t?)(r?)([+-][0-9]+)?$/.exec(w) : null;
        if (!m) no('has a step it cannot hold: ' + JSON.stringify(w));
        var x = { shape: TEXT_DIGITS.indexOf(m[1]) };
        if (m[2]) x.tone = true;
        if (m[3]) x.restart = true;
        if (m[4] !== undefined) x.add = numberOf(m[4][0] === '+' ? m[4].slice(1) : m[4], no);
        return x;
      }
    }
  };
  function writeLane(name, lane) {
    var cut = lane.hold ? [lane.steps] : [lane.steps.slice(0, lane.loop), lane.steps.slice(lane.loop)];
    var text = TEXT_LANES[name];
    if (text) {
      return cut.map(function (part) {
        return runsOf(part).map(function (r) {
          var c = TEXT_DIGITS[text.of(r.step)];
          var run = c + '(' + r.count + ')';
          return run.length < r.count ? run : new Array(r.count + 1).join(c);
        }).join('');
      }).join('|');
    }
    var out = [];
    cut.forEach(function (part, i) {
      if (i) out.push('|');
      runsOf(part).forEach(function (r) {
        var x = LIST_STEPS[name].write(r.step);
        var one = JSON.stringify(x);
        if (JSON.stringify([r.count, x]).length < r.count * (one.length + 1) - 1) out.push([r.count, x]);
        else for (var k = 0; k < r.count; k++) out.push(x);
      });
    });
    return out;
  }
  function readLane(name, w, at) {
    var no = function (why) { throw new RangeError('the sound ' + at + ' ' + why); };
    var steps = [];
    var loop = null;
    var bar = function () {
      if (loop !== null) no('has two bars');
      loop = steps.length;
    };
    var text = TEXT_LANES[name];
    if (text) {
      if (typeof w !== 'string') no('must be written as text');
      for (var i = 0; i < w.length; i++) {
        if (w[i] === '|') { bar(); continue; }
        var v = TEXT_DIGITS.indexOf(w[i]);
        if (v < 0 || v > text.most) no('has a step it cannot hold: ' + w[i]);
        var count = 1;
        if (w[i + 1] === '(') {
          var close = w.indexOf(')', i);
          var n = close < 0 ? '' : w.slice(i + 2, close);
          if (!/^[0-9]+$/.test(n)) no('has a run without its count');
          count = parseInt(n, 10);
          i = close;
        }
        if (count < 1 || steps.length + count > MOST_STEPS) no('is longer than ' + MOST_STEPS + ' steps');
        for (var k = 0; k < count; k++) steps.push(text.step(v));
      }
    } else {
      if (!Array.isArray(w)) no('must be written as a list');
      w.forEach(function (x) {
        if (x === '|') { bar(); return; }
        var many = Array.isArray(x);
        if (many && (x.length !== 2 || !isInt(x[0], 1, MOST_STEPS))) no('has a run without its count');
        var count = many ? x[0] : 1;
        if (steps.length + count > MOST_STEPS) no('is longer than ' + MOST_STEPS + ' steps');
        var one = LIST_STEPS[name].read(many ? x[1] : x, no);
        for (var c = 0; c < count; c++) steps.push(c ? JSON.parse(JSON.stringify(one)) : one);
      });
    }
    if (!steps.length) no('has no steps');
    if (loop === steps.length) no('has its bar after its last step');
    return loop === null ? { steps: steps, hold: true } : { steps: steps, loop: loop };
  }
  // What a setting is, read from a way's lanes, where the lanes hold it. A
  // label is written "=" only where this gives it exactly, so each reading
  // need only be the same every time it is made.
  var onlyKeys = function (x, keys) { return Object.keys(x).every(function (k) { return keys.indexOf(k) !== -1; }); };
  var DERIVED = {
    volume: function (w) {
      var l = w.lanes.volume;
      var digits = l.steps.map(function (v) { return TEXT_DIGITS[v]; });
      if (!l.hold) digits.splice(l.loop, 0, '|');
      return digits.join('');
    },
    vibrato: function (w) { return w.vibrato; },
    // The pitch steps in semitones, the last held, where the lane holds them
    // alone.
    pitch: function (w) {
      var l = w.lanes.pitch;
      if (!l || !l.hold || !l.steps.every(function (x) { return onlyKeys(x, ['semitones']); })) return undefined;
      return l.steps.map(function (x) { return x.semitones || 0; });
    },
    // A slide in from below: the first step's cents over the steps that
    // have cents.
    slide: function (w) {
      var l = w.lanes.pitch;
      if (!l || !l.hold || l.steps[0].cents === undefined) return undefined;
      var frames = 0;
      while (frames < l.steps.length && l.steps[frames].cents !== undefined) frames += 1;
      return { cents: l.steps[0].cents, frames: frames };
    },
    // A chord pattern one frame a step, where the whole lane loops.
    arp: function (w) {
      var l = w.lanes.pitch;
      if (!l || l.hold || l.loop !== 0 || !l.steps.every(function (x) { return onlyKeys(x, ['semitones']); })) return undefined;
      return { steps: l.steps.map(function (x) { return x.semitones || 0; }), speed: 1 };
    },
    noise: function (w) {
      var sw = w.lanes.switches;
      if (!sw) return undefined;
      var on = function (x) { return !!x.noise; };
      var period = w.lanes.noise ? w.lanes.noise.steps[0] : 0;
      if (sw.hold && sw.steps.every(on)) return { period: period, all: true };
      var frames = [];
      sw.steps.forEach(function (x, a) { if (on(x)) frames.push(a); });
      return { period: period, frames: frames };
    },
    // The frames with the tone off (not those of the level alone).
    toneOff: function (w) {
      var sw = w.lanes.switches;
      if (!sw) return undefined;
      var off = function (x) { return !x.tone && !x.levelOnly; };
      if (sw.hold && sw.steps.every(off)) return { all: true };
      var frames = [];
      sw.steps.forEach(function (x, a) { if (off(x)) frames.push(a); });
      return { frames: frames };
    },
    // A buzz from its first frame on to the end of the note or to its
    // last, the tone under it on all its frames or none, its shape written
    // once; with how its period is found.
    buzz: function (w) {
      var l = w.lanes.buzz;
      var b = w.buzz;
      if (!l || !b || !l.hold) return undefined;
      var on = [];
      l.steps.forEach(function (x, a) { if (x.shape !== undefined) on.push(a); });
      if (!on.length) return undefined;
      var out = { shape: b.shape };
      if (l.steps[on[0]].tone) out.tone = true;
      ['ratio', 'detune', 'toneDetune', 'sweep', 'atNote', 'free', 'endLow', 'strikeAgain', 'gate', 'gateSweep'].forEach(function (k) {
        if (b[k] !== undefined) out[k] = b[k];
      });
      if (on[0]) out.from = on[0];
      if (l.steps[l.steps.length - 1].shape === undefined) out.until = on[on.length - 1] + 1;
      return out;
    }
  };
  function markSettings(s, w) {
    var out = {};
    Object.keys(s).forEach(function (k) {
      var v = s[k];
      if (k === 'lite' && isObject(v) && w.lite) v = markSettings(v, w.lite);
      else if (k === 'ranges' && Array.isArray(v) && Array.isArray(w.ranges) && w.ranges.length === v.length) {
        v = v.map(function (r, i) {
          var sound = isObject(s.lite) && same(r.sound, s.lite) && same(w.ranges[i].sound, w.lite) ? LITE : markSettings(r.sound, w.ranges[i].sound);
          return Object.assign({}, r, { sound: sound });
        });
      } else if (DERIVED[k] && JSON.stringify(v).length > FROM_LANES.length + 2 && same(DERIVED[k](w), v)) v = FROM_LANES;
      out[k] = v;
    });
    return out;
  }
  function unmarkSettings(s, w, at) {
    var out = {};
    Object.keys(s).forEach(function (k) {
      var v = s[k];
      if (v === FROM_LANES) {
        v = DERIVED[k] ? DERIVED[k](w) : undefined;
        if (v === undefined) throw new RangeError('the sound ' + at + '.' + k + ' is not held by its lanes');
        v = JSON.parse(JSON.stringify(v));
      } else if (k === 'lite' && isObject(v) && w.lite) v = unmarkSettings(v, w.lite, at + '.lite');
      else if (k === 'ranges' && Array.isArray(v) && Array.isArray(w.ranges) && w.ranges.length === v.length) {
        v = v.map(function (r, i) {
          if (isObject(r) && r.sound === LITE) {
            if (!isObject(out.lite)) throw new RangeError('the sound ' + at + '.ranges[' + i + '] names a Lite version it does not have');
            return Object.assign({}, r, { sound: JSON.parse(JSON.stringify(out.lite)) });
          }
          return Object.assign({}, r, { sound: unmarkSettings(r.sound, w.ranges[i].sound, at + '.ranges[' + i + ']') });
        });
      } else v = JSON.parse(JSON.stringify(v));
      out[k] = v;
    });
    return out;
  }
  function wayWritten(w, toWritten, at) {
    var out = {};
    Object.keys(w).forEach(function (k) {
      var v = w[k];
      if (k === 'lanes' && isObject(v)) {
        var lanes = {};
        Object.keys(v).forEach(function (name) {
          if (LANE_NAMES.indexOf(name) === -1) throw new RangeError('the sound ' + at + '.lanes.' + name + ' is not a lane');
          lanes[name] = toWritten ? writeLane(name, v[name]) : readLane(name, v[name], at + '.lanes.' + name);
        });
        v = lanes;
      } else if (k === 'lite' && isObject(v)) v = wayWritten(v, toWritten, at + '.lite');
      else if (k === 'ranges' && Array.isArray(v)) {
        v = v.map(function (r, i) {
          if (!isObject(r)) return r;
          var sound;
          if (toWritten) sound = isObject(w.lite) && same(r.sound, w.lite) ? LITE : wayWritten(r.sound, true, at + '.ranges[' + i + ']');
          else if (r.sound === LITE) {
            if (!isObject(out.lite)) throw new RangeError('the sound ' + at + '.ranges[' + i + '] names a Lite version it does not have');
            sound = JSON.parse(JSON.stringify(out.lite));
          } else sound = wayWritten(r.sound, false, at + '.ranges[' + i + ']');
          return Object.assign({}, r, { sound: sound });
        });
      } else if (k !== 'labels') v = JSON.parse(JSON.stringify(v));
      out[k] = v;
    });
    return out;
  }
  // The form as it is written. Its labels' settings are marked against the
  // form's lanes, so a form must be whole (its lanes readable) to be written.
  function write(form) {
    var out = wayWritten(form, true, '');
    if (isObject(form.labels)) {
      out.labels = {};
      Object.keys(form.labels).forEach(function (k) {
        var v = form.labels[k];
        out.labels[k] = k === 'settings' && isObject(v) ? markSettings(v, form) : k === 'hz' && Array.isArray(v) ? hzWritten(v) : JSON.parse(JSON.stringify(v));
      });
    }
    return out;
  }
  // The form a written form holds; a RangeError where it cannot be read
  // (the check, errors, says what is wrong with a form read).
  function read(written) {
    if (!isObject(written)) throw new RangeError('the sound must be an object');
    var form = wayWritten(written, false, '');
    if (isObject(written.labels)) {
      form.labels = {};
      Object.keys(written.labels).forEach(function (k) {
        var v = written.labels[k];
        form.labels[k] = k === 'settings' && isObject(v) && isObject(form.lanes) ? unmarkSettings(v, form, '.labels.settings') : k === 'hz' ? hzRead(v) : JSON.parse(JSON.stringify(v));
      });
    }
    return form;
  }

  // ---- a sound as a song stores it (FMT-032; docs/04-file-formats.md, "A
  // song's sounds"): the written form of its lanes at the song's chip clock,
  // its settings kept as labels; a sound the lane form cannot hold yet (a
  // glide: outrunLead) is stored as its settings. The song holds
  // the written form in memory as in its file, so nothing is converted on
  // save or load; what is read from it is kept by the written object, so a
  // written form is never changed in place: an edit stores a new one.
  var isStored = function (x) { return isObject(x) && x.lanes !== undefined; };
  var readKept = new WeakMap();
  var freeze = function (v) {
    if (v && typeof v === 'object' && !Object.isFrozen(v)) { Object.freeze(v); Object.keys(v).forEach(function (k) { freeze(v[k]); }); }
    return v;
  };
  // The form a stored sound holds (null for a sound stored as its
  // settings); frozen, as it is shared by every reader.
  function formOf(x) {
    if (!isStored(x)) return null;
    var f = readKept.get(x);
    if (!f) { f = freeze(read(x)); readKept.set(x, f); }
    return f;
  }
  // The settings a stored sound was made with (its labels), as the planner
  // and the parts path read them; frozen for a written form.
  function settingsOf(x) {
    var f = formOf(x);
    return f ? f.labels.settings : x;
  }
  // The sound as a song stores it, written from `settings` at the chip
  // `clock` (the editors write it so at edit time, and every copy into a
  // song is written so).
  function store(settings, clock) {
    var made = fromSettings(settings, clock);
    // A form that does not pass the form's own check (a buzz longer than a period holds) stays as its settings.
    return made.form && !errors(made.form).length ? write(made.form) : JSON.parse(JSON.stringify(settings));
  }
  // The stored sound written again at another chip clock (the song's
  // machine changed): its lanes from its labels, as a fixed pitch in Hz and
  // a buzz in seconds are in periods of the clock.
  function storedAt(x, clock) { return isStored(x) ? store(settingsOf(x), clock) : x; }
  // A key-order-free text of a value, to compare forms.
  function canon(v) {
    if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
    if (isObject(v)) return '{' + Object.keys(v).sort().map(function (k) { return JSON.stringify(k) + ':' + canon(v[k]); }).join(',') + '}';
    return JSON.stringify(v);
  }
  var withoutLabels = function (f) { var o = {}; Object.keys(f).forEach(function (k) { if (k !== 'labels') o[k] = f[k]; }); return o; };
  // What is wrong with a stored sound at the song's chip clock: [why], empty
  // when it is valid. A written form must read, pass the form's check (errors)
  // and hold the lanes its labels write at that clock, so the planner (which
  // reads the labels) and the sequencer (which reads the lanes) play one
  // sound. A sound held as its settings where the form holds them is refused
  // (songAtClock writes it as its lanes); one the form cannot hold (a buzz
  // longer than a period holds) is checked as settings. `settingsErrors`
  // checks the settings (core.soundErrors).
  function storedErrors(x, clock, settingsErrors) {
    if (!isObject(x)) return ['must be a sound'];
    if (!isStored(x)) {
      var own = settingsErrors(x);
      if (own.length) return own;
      // Held as settings where the form holds them: refused (FMT-032).
      var form = of(x, clock);
      return form && !errors(form).length ? ['must be held as its lanes, written at the song\'s chip clock (core.soundForm.songAtClock)'] : [];
    }
    var f;
    try { f = read(x); } catch (e) { return [e.message]; }
    var bad = errors(f).map(function (e) { return e.at + ' ' + e.why; });
    if (bad.length) return bad;
    var s = settingsErrors(f.labels.settings);
    if (s.length) return s.map(function (m) { return 'labels.settings: ' + m; });
    var made = of(f.labels.settings, clock);
    if (!made) return ['labels.settings: the lane form cannot hold these settings'];
    if (canon(withoutLabels(made)) !== canon(withoutLabels(f))) return ['its lanes are not the ones its labels write at the song\'s chip clock'];
    return [];
  }
  // Every sound a song stores as a sound (the parts' sounds, the counter
  // line's, the palette's tones), each as fn(holder, key): the stored sound
  // is holder[key].
  function eachStored(song, fn) {
    var ps = isObject(song.partSounds) ? song.partSounds : {};
    Object.keys(ps).forEach(function (k) { if (k !== 'drums' && isObject(ps[k]) && ps[k].sound !== undefined) fn(ps[k], 'sound'); });
    var pal = isObject(song.palette) && Array.isArray(song.palette.sounds) ? song.palette.sounds : [];
    pal.forEach(function (e) { if (isObject(e) && e.kind === 'tone' && e.sound !== undefined) fn(e, 'sound'); });
  }
  // The song's sounds written as it stores them, at its chip clock: after
  // the clock changed (the machine changed), and for a song given its
  // sounds as settings (an import, a test's song), each written as its
  // lanes where the lane form holds it. Changes `song`.
  function songAtClock(song) {
    var clock = song.target && song.target.clock;
    eachStored(song, function (h, k) { h[k] = store(settingsOf(h[k]), clock); });
    eachStoredDrum(song, function (h, k) { h[k] = storeDrum(drumFramesOf(formOf(h[k])), clock); });
    return song;
  }

  // ---- a kit drum in the one sound form (FMT-032; docs/04-file-formats.md,
  // "A kit drum"): a drum is stored as the lanes it plays at the song's chip
  // clock, in the same lanes and written form as every other sound.
  //
  //   { lanes: { volume, switches?, pitch?, noise? }, labels?: { hz } }
  //   volume    the drum's level on each of its frames, held: a drum plays
  //             its volume lane's steps once, one a frame, and then ends (a
  //             drum has no loop and no release)
  //   switches  { tone?, noise? } each frame (left out: the tone alone)
  //   pitch     { fixedPeriod } on each frame whose tone is on, in periods of
  //             the chip clock; a frame with the tone off holds the step
  //             before it
  //   noise     the noise period on each frame whose noise is on; a frame
  //             with the noise off holds the period before it (the first,
  //             before the first)
  //   labels.hz the pitch in Hz of each frame whose tone is on, in order:
  //             the drum as it was made, from which its fixed pitch is
  //             written again when the clock changes. A drum with no tone
  //             has no labels.
  //   Each lane but the volume ends where its steps stop changing (it
  //   holds its last), and a lane whose every step is the default is left
  //   out, as for every sound.
  //
  // In memory and in the planner's input a drum as it was made is its
  // frames: [{ level 0 to 15, hz (a pitch in Hz, or null: no tone), noise
  // (0 to 31, or null: none) }].
  var DRUM_LANES = ['volume', 'switches', 'pitch', 'noise'];
  // At most 256 frames a drum [A: five seconds at 50 frames a second, far
  // past the longest drum of any kit, 32 frames, M 5 December 2026].
  var MOST_DRUM_FRAMES = 256;
  var toneOnIn = function (x) { return x.hz !== null && x.hz !== undefined; };
  var noiseOnIn = function (x) { return x.noise !== null && x.noise !== undefined; };
  // A lane of a step a frame that holds, its repeated last steps cut to one.
  function heldLane(steps) {
    var n = steps.length;
    while (n > 1 && same(steps[n - 1], steps[n - 2])) n--;
    return { steps: steps.slice(0, n), hold: true };
  }
  // The lane form of a drum made as `frames`, at the chip `clock`.
  function drumForm(frames, clock) {
    var firstTone = frames.filter(toneOnIn)[0];
    var firstNoise = frames.filter(noiseOnIn)[0];
    var period = firstTone ? core.periodForFrequency(firstTone.hz, clock) : null;
    var noise = firstNoise ? firstNoise.noise : 0;
    var hz = [];
    var steps = { switches: [], pitch: [], noise: [] };
    var levels = frames.map(function (x) {
      var sw = {};
      if (toneOnIn(x)) { sw.tone = true; period = core.periodForFrequency(x.hz, clock); hz.push(x.hz); }
      if (noiseOnIn(x)) { sw.noise = true; noise = x.noise; }
      steps.switches.push(sw);
      steps.pitch.push(period === null ? {} : { fixedPeriod: period });
      steps.noise.push(noise);
      return x.level;
    });
    var lanes = { volume: { steps: levels, hold: true } };
    ['switches', 'pitch', 'noise'].forEach(function (name) {
      if (!steps[name].every(function (x) { return same(x, DEFAULT[name]); })) lanes[name] = heldLane(steps[name]);
    });
    var form = { lanes: lanes };
    if (hz.length) form.labels = { hz: hz };
    return form;
  }
  // What a drum's lanes play, frame by frame: [{ level, tone (a period, or
  // null: no tone), noise (a period, or null: none) }]; kept by the form.
  var playedKept = new WeakMap();
  function drumPlayed(form) {
    var got = playedKept.get(form);
    if (got) return got;
    var l = form.lanes;
    got = l.volume.steps.map(function (level, a) {
      var sw = l.switches ? step(l.switches, a) : DEFAULT.switches;
      var p = l.pitch ? step(l.pitch, a) : DEFAULT.pitch;
      return { level: level, tone: sw.tone && p.fixedPeriod !== undefined ? p.fixedPeriod : null, noise: sw.noise ? (l.noise ? step(l.noise, a) : 0) : null };
    });
    if (Object.isFrozen(form)) freeze(got);
    playedKept.set(form, got);
    return got;
  }
  // A drum as it was made, read from its lanes and labels: [{ level, hz, noise }].
  function drumFramesOf(form) {
    var hz = isObject(form.labels) && Array.isArray(form.labels.hz) ? form.labels.hz : [];
    var k = 0;
    return drumPlayed(form).map(function (x) { return { level: x.level, hz: x.tone !== null ? hz[k++] : null, noise: x.noise }; });
  }
  // What is wrong with a drum's form, as [{ at, why }]; with `clock`, also
  // where its lanes are not the ones its labels write at that clock.
  function drumErrors(form, clock) {
    var out = [];
    var bad = function (at, why) { out.push({ at: at, why: why }); };
    if (!isObject(form)) return [{ at: '', why: 'must be a drum' }];
    Object.keys(form).forEach(function (k) { if (k !== 'lanes' && k !== 'labels') bad('.' + k, 'is not a field of a drum'); });
    if (!isObject(form.lanes)) { bad('.lanes', 'must be an object of lanes'); return out; }
    wayErrors({ lanes: form.lanes }, '', out, true, true);
    if (out.length) return out;
    var l = form.lanes;
    Object.keys(l).forEach(function (name) {
      if (DRUM_LANES.indexOf(name) === -1) bad('.lanes.' + name, 'is not a lane of a drum');
      else if (l[name].hold !== true) bad('.lanes.' + name, 'must hold its last step: a drum plays once');
    });
    if (out.length) return out;
    var n = l.volume.steps.length;
    if (n > MOST_DRUM_FRAMES) bad('.lanes.volume', 'must hold 1 to ' + MOST_DRUM_FRAMES + ' frames');
    if (l.switches) l.switches.steps.forEach(function (x, i) { if (x.levelOnly || x.mute) bad('.lanes.switches.steps[' + i + ']', 'a drum\'s frame has its tone, its noise or neither'); });
    if (l.pitch) l.pitch.steps.forEach(function (x, i) { if (Object.keys(x).length && x.fixedPeriod === undefined) bad('.lanes.pitch.steps[' + i + ']', 'a drum\'s pitch is a fixed period'); });
    var toned = 0;
    for (var a = 0; a < n; a++) {
      var sw = l.switches ? step(l.switches, a) : DEFAULT.switches;
      if (!sw.tone) continue;
      toned += 1;
      if (!l.pitch || step(l.pitch, a).fixedPeriod === undefined) { bad('.lanes.pitch', 'must give a fixed period on frame ' + a + ', whose tone is on'); break; }
    }
    var labels = form.labels;
    if (labels !== undefined && (!isObject(labels) || Object.keys(labels).some(function (k) { return k !== 'hz'; }))) bad('.labels', 'a drum\'s labels are its pitches in Hz, { hz }');
    var hz = isObject(labels) ? labels.hz : undefined;
    if (toned && !(Array.isArray(hz) && hz.length === toned && hz.every(function (v) { return typeof v === 'number' && isFinite(v) && v > 0; }))) {
      bad('.labels.hz', 'must list the pitch in Hz of each of its ' + toned + ' frames whose tone is on');
    } else if (!toned && labels !== undefined) bad('.labels', 'a drum with no tone has no labels');
    if (out.length || !clock) return out;
    if (canon(drumForm(drumFramesOf(form), clock)) !== canon(form)) bad('', 'its lanes are not the ones its labels write at the song\'s chip clock');
    return out;
  }
  // A drum as a song stores it: its form written (core.soundForm.write) at the chip `clock`.
  function storeDrum(frames, clock) { return write(drumForm(frames, clock)); }
  // What is wrong with a stored drum at the song's chip clock: [why], empty when it is valid.
  function storedDrumErrors(x, clock) {
    if (!isStored(x)) return ['must be a drum in the lane form'];
    var f;
    try { f = read(x); } catch (e) { return [e.message]; }
    return drumErrors(f, clock).map(function (e) { return (e.at ? e.at + ' ' : '') + e.why; });
  }
  // A kit drum as it is read: { id, name, role, sound (as stored), form (its
  // lanes, read), frames (as it was made) }, frozen and kept by the stored
  // drum, so a kit read again is not read afresh. `clock` (optional): the
  // drum written again at that clock where it was stored at another (a
  // preset kit, stored at the 128K's, in a song for another machine).
  // Kept by the stored drum, not its holder: a holder given its drum
  // written again at another clock (songAtClock) is read afresh.
  var viewKept = new WeakMap();
  function drumView(d, clock) {
    var held = isObject(d.sound) ? d.sound : d;
    var byClock = viewKept.get(held);
    if (!byClock) { byClock = new Map(); viewKept.set(held, byClock); }
    var key = clock || 0;
    var v = byClock.get(key);
    if (v && v.id === d.id && v.name === d.name && v.role === d.role) return v;
    var stored = d.sound;
    if (clock) {
      var base = drumView(d);
      stored = storeDrum(base.frames, clock);
      if (canon(stored) === canon(d.sound)) stored = d.sound;
    }
    var form = formOf(stored);
    v = Object.freeze({ id: d.id, name: d.name, role: d.role, sound: stored, form: form, frames: freeze(drumFramesOf(form)) });
    byClock.set(key, v);
    return v;
  }
  // The chip clock the presets are stored at: the reference machine's
  // (ENG-010; the first of the machine table, the 128K).
  function presetClock() { return core.machines.chipClock(core.machines.listed()[0].id); }
  // A kit drum stored from what it is: { id, name, role, sound } at the chip `clock`.
  function kitDrum(id, name, role, frames, clock) {
    return { id: id, name: name, role: role, sound: storeDrum(frames, clock) };
  }
  // A drum the planner or the sequencer is handed, as its form: `x` is
  // { role, form } (a kit drum's lanes) or { role, frames } (a drum as made,
  // a test's or a copied sound's, written at `clock`), kept by its frames'
  // text and the clock.
  var drumKeptByText = new Map();
  function drumFormOf(x, clock) {
    if (isObject(x.form)) return x.form;
    if (!Array.isArray(x.frames)) return null;
    var key = clock + ':' + JSON.stringify(x.frames);
    var got = drumKeptByText.get(key);
    if (got) return got;
    got = freeze(drumForm(x.frames, clock));
    if (drumKeptByText.size >= KEPT_MOST) drumKeptByText.clear();
    drumKeptByText.set(key, got);
    return got;
  }
  // How many frames a drum handed to the planner sounds: { form } or
  // { frames } (1 for neither).
  function drumLength(x) {
    if (x && isObject(x.form)) return x.form.lanes.volume.steps.length;
    return x && Array.isArray(x.frames) ? x.frames.length : 1;
  }
  // Every drum a song stores, each as fn(holder, key): the stored drum is
  // holder[key] (the song's own copy of its kit, and the drums of its
  // palette, { role, sound }).
  function eachStoredDrum(song, fn) {
    var v = isObject(song.partSounds) ? song.partSounds.drums : null;
    if (isObject(v) && isObject(v.kit) && Array.isArray(v.kit.drums)) {
      v.kit.drums.forEach(function (d) { if (isObject(d) && isStored(d.sound)) fn(d, 'sound'); });
    }
    var pal = isObject(song.palette) && Array.isArray(song.palette.sounds) ? song.palette.sounds : [];
    pal.forEach(function (e) { if (isObject(e) && e.kind === 'drum' && isObject(e.drum) && isStored(e.drum.sound)) fn(e.drum, 'sound'); });
  }
  // A drum written at the chip `clock` as a song stores it, from a drum
  // given as { role, sound } (written at any clock) or { role, frames }
  // (as made): { role, sound }.
  function storedDrumAt(d, clock) {
    var frames = isStored(d.sound) ? drumFramesOf(formOf(d.sound)) : d.frames;
    return { role: d.role, sound: storeDrum(frames, clock) };
  }
  // A run of equal pitches in Hz written once with its count, [n, hz],
  // where that is the shorter (as a list lane's steps).
  function hzWritten(list) {
    var out = [];
    runsOf(list).forEach(function (r) {
      if (JSON.stringify([r.count, r.step]).length < r.count * (JSON.stringify(r.step).length + 1) - 1) out.push([r.count, r.step]);
      else for (var k = 0; k < r.count; k++) out.push(r.step);
    });
    return out;
  }
  function hzRead(w) {
    if (!Array.isArray(w)) throw new RangeError('the drum .labels.hz must be a list');
    var out = [];
    w.forEach(function (x) {
      if (Array.isArray(x)) {
        if (x.length !== 2 || !isInt(x[0], 1, MOST_DRUM_FRAMES) || out.length + x[0] > MOST_DRUM_FRAMES) throw new RangeError('the drum .labels.hz has a run without its count');
        for (var k = 0; k < x[0]; k++) out.push(x[1]);
      } else out.push(x);
    });
    return out;
  }

  core.soundForm = {
    isStored: isStored,
    formOf: formOf,
    settingsOf: settingsOf,
    store: store,
    storedAt: storedAt,
    storedErrors: storedErrors,
    eachStored: eachStored,
    songAtClock: songAtClock,
    drumForm: drumForm,
    drumPlayed: drumPlayed,
    drumFramesOf: drumFramesOf,
    drumErrors: drumErrors,
    storeDrum: storeDrum,
    storedDrumErrors: storedDrumErrors,
    drumView: drumView,
    kitDrum: kitDrum,
    drumFormOf: drumFormOf,
    drumLength: drumLength,
    presetClock: presetClock,
    eachStoredDrum: eachStoredDrum,
    storedDrumAt: storedDrumAt,
    MOST_DRUM_FRAMES: MOST_DRUM_FRAMES,
    read: read,
    write: write,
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
