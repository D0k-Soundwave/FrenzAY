// SPDX-License-Identifier: GPL-3.0-or-later
// Sound lanes (SND-027, docs/design/sound-lanes.md, compact-player-spec.md
// section 18): a sound built from six lanes, each with its own length (1 to
// 64 steps) and its own loop or hold. Each frame every lane plays one step;
// the six steps of a frame make exactly the fields of one table line, which
// the sequencer then plays as it plays a line.
//
// A lane sound is a sound with `lanes` in place of `frames` and `loop`:
//   lanes: { volume, switches, pitch, noise, buzz, shape }, each optional
//   (an absent lane plays its default every frame), each
//   { steps: [...], loop: n } (loops back to step n after its last) or
//   { steps: [...], hold: true } (stays on its last step), and for pitch,
//   noise and buzz `keep: true` (each step's offset is added to a running
//   total that stays, as a table line's keep mark does). Steps:
//     volume    { volume: 0 to 15, slide: -1, 0 or 1 (left out for 0) }
//     switches  { tone, noise, buzz, restart }: true where on (left out where off)
//     pitch     -32768 to 32767 (an offset to the note's period)
//     noise     -16 to 15 (an offset to the noise period)
//     buzz      -128 to 127 (an offset to the buzz period)
//     shape     0 to 15 (a buzz shape to write), or null (none)
//
//   core.LANES -> the six lane names, in the stored order (18.1)
//   core.isLaneSound(sound) -> true for a sound made of lanes (features.js)
//   core.laneErrors(lanes) -> [{ at, why }], empty when the lanes are valid
//   core.lanePositions() -> a channel's six lane positions at a note's start (features.js)
//   core.laneFrame(lanes, positions) -> { line, shape, restart }: the line
//     the lanes give this frame (the fields of a table line), the buzz
//     shape to write (null for none) and whether to restart the buzz; the
//     positions are moved on (18.3)
//   core.laneStep(lane, positions, i) -> { step, again }: the step lane i
//     plays this frame (again: a held step played again), positions moved on
//   core.laneIsDefault(name, lane) -> true where every step is the default
//   core.soundUsesBuzz(sound) -> true where a line or a step lets the buzz sound (features.js)
//   core.soundUsesNoise(sound) -> true where a line or a step lets the noise sound (features.js)
//   core.tableToLanes(sound) -> the lanes playing every frame of a table
//     sound as it does, or null (a lane's keep marks differ between lines)
//   core.lanesToTable(lanes) -> { frames, loop }: the table sound playing
//     every frame as the lanes do, or null (a shape or restart step, a
//     repeat longer than 64 frames, or an offset a table line cannot hold)
//   core.lanesAsTables(song) -> the song with each lane sound written as its
//     table, or null where one has none (PT3)
//
// Pure: no page, no sound output.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var core = App.core = App.core || {};

  var LANES = ['volume', 'switches', 'pitch', 'noise', 'buzz', 'shape'];
  var MOST_STEPS = 64;
  var TABLE_MOST = 64;
  var KEEPS = { pitch: true, noise: true, buzz: true };
  var RANGES = { pitch: [-32768, 32767], noise: [-16, 15], buzz: [-128, 127] };
  var SWITCHES = ['tone', 'noise', 'buzz', 'restart'];

  var isInt = core.small.isInt;
  var isObject = core.small.isObject;

  // Whether a sound is made of lanes, its buzz and its lane positions are
  // answered at start-up (features.js).
  var isLaneSound = function (sound) { return core.isLaneSound(sound); };

  function stepError(name, s) {
    if (name === 'volume') {
      if (!isObject(s)) return 'must be { volume, slide }';
      if (!isInt(s.volume, 0, 15)) return 'volume must be 0 to 15';
      if (s.slide !== undefined && [-1, 0, 1].indexOf(s.slide) === -1) return 'slide must be -1, 0 or 1';
      var extra = Object.keys(s).filter(function (k) { return k !== 'volume' && k !== 'slide'; });
      return extra.length ? 'unknown field ' + extra[0] : null;
    }
    if (name === 'switches') {
      if (!isObject(s)) return 'must be { tone, noise, buzz, restart }';
      var keys = Object.keys(s);
      for (var i = 0; i < keys.length; i++) {
        if (SWITCHES.indexOf(keys[i]) === -1) return 'unknown field ' + keys[i];
        if (typeof s[keys[i]] !== 'boolean') return keys[i] + ' must be true or false';
      }
      return null;
    }
    if (name === 'shape') return s === null || isInt(s, 0, 15) ? null : 'must be a shape 0 to 15, or null';
    var r = RANGES[name];
    return isInt(s, r[0], r[1]) ? null : 'must be a whole number from ' + r[0] + ' to ' + r[1];
  }

  function laneErrors(lanes) {
    var out = [];
    var bad = function (at, why) { out.push({ at: at, why: why }); };
    if (!isObject(lanes)) { bad('', 'must be an object of lanes'); return out; }
    Object.keys(lanes).forEach(function (name) {
      var lane = lanes[name];
      var at = '.' + name;
      if (LANES.indexOf(name) === -1) { bad(at, 'is not a lane'); return; }
      if (!isObject(lane)) { bad(at, 'must be an object'); return; }
      Object.keys(lane).forEach(function (k) {
        if (['steps', 'loop', 'hold', 'keep'].indexOf(k) === -1) bad(at, 'unknown field ' + k);
      });
      if (!Array.isArray(lane.steps) || lane.steps.length < 1 || lane.steps.length > MOST_STEPS) {
        bad(at + '.steps', 'must hold 1 to ' + MOST_STEPS + ' steps');
        return;
      }
      if (lane.hold !== undefined && lane.hold !== true) bad(at + '.hold', 'must be true, or left out');
      if (lane.hold === true) {
        if (lane.loop !== undefined) bad(at + '.loop', 'a lane that holds has no loop');
      } else if (!isInt(lane.loop, 0, lane.steps.length - 1)) bad(at + '.loop', 'must point at one of its steps');
      if (lane.keep !== undefined && (!KEEPS[name] || typeof lane.keep !== 'boolean')) bad(at + '.keep', KEEPS[name] ? 'must be true or false' : 'this lane has no keep');
      lane.steps.forEach(function (s, i) {
        var why = stepError(name, s);
        if (why) bad(at + '.steps[' + i + ']', why);
      });
    });
    return out;
  }


  // The step lane i plays this frame, and its position moved on (18.3
  // points 1 and 5). A position past the lane's last step (a lane sound
  // chosen in the middle of a note, after a longer one): a lane that loops
  // goes on from its loop step; one that holds plays its last step again.
  // A held step played again leaves the position as it is.
  function laneStep(lane, positions, i) {
    var last = lane.steps.length - 1;
    var p = positions[i];
    if (p > last) {
      if (lane.hold) return { step: last, again: true };
      p = lane.loop;
    }
    positions[i] = p < last ? p + 1 : (lane.hold ? last + 1 : lane.loop);
    return { step: p, again: false };
  }

  // A step's value, as the lane gives it this frame: a held step played
  // again adds nothing to a running total (18.3 point 5).
  function valueOf(lanes, name, positions, fallback) {
    var lane = lanes[name];
    if (!lane) return fallback;
    var at = laneStep(lane, positions, LANES.indexOf(name));
    if (at.again && lane.keep) return 0;
    return lane.steps[at.step];
  }

  function laneFrame(lanes, positions) {
    var vol = valueOf(lanes, 'volume', positions, { volume: 15 });
    var sw = valueOf(lanes, 'switches', positions, { tone: true });
    var pitch = valueOf(lanes, 'pitch', positions, 0);
    var noise = valueOf(lanes, 'noise', positions, 0);
    var buzz = valueOf(lanes, 'buzz', positions, 0);
    var shape = valueOf(lanes, 'shape', positions, null);
    var keep = function (name) { return !!(lanes[name] && lanes[name].keep); };
    var noiseOn = !!sw.noise;
    // One line with exactly the fields of a four-byte line (18.3 point 3):
    // the offset used is the noise lane's on a frame with noise on, else
    // the buzz lane's, each with its own lane's keep mark.
    var line = {
      volume: vol.volume, volumeSlide: vol.slide || 0, tone: !!sw.tone, noise: noiseOn, env: !!sw.buzz,
      pitch: pitch, pitchAccumulates: keep('pitch'), noiseOffset: noise, envOffset: buzz,
      offsetAccumulates: noiseOn ? keep('noise') : keep('buzz')
    };
    return { line: line, shape: shape === undefined ? null : shape, restart: !!sw.restart };
  }

  var SAME_DEFAULT = {
    volume: function (s) { return s.volume === 15 && !s.slide; },
    switches: function (s) { return s.tone === true && !s.noise && !s.buzz && !s.restart; },
    pitch: function (s) { return s === 0; },
    noise: function (s) { return s === 0; },
    buzz: function (s) { return s === 0; },
    shape: function (s) { return s === null; }
  };
  function laneIsDefault(name, lane) { return lane.steps.every(SAME_DEFAULT[name]); }


  // A lane's keep mark from the lines that move it: null where those lines
  // differ (a lane has one keep mark, a table line its own). A line that
  // moves nothing is the same either way.
  function keepOf(frames, moves, keeps) {
    var marks = [];
    frames.forEach(function (f) { if (moves(f)) marks.push(!!keeps(f)); });
    if (marks.some(function (m) { return m !== marks[0]; })) return null;
    return marks.length ? marks[0] : false;
  }

  function tableToLanes(sound) {
    var frames = sound.frames;
    var loop = sound.loop;
    var pitchKeep = keepOf(frames, function (f) { return !!f.pitch; }, function (f) { return f.pitchAccumulates; });
    var noiseKeep = keepOf(frames, function (f) { return f.noise && !!f.noiseOffset; }, function (f) { return f.offsetAccumulates; });
    var buzzKeep = keepOf(frames, function (f) { return !f.noise && !!f.envOffset; }, function (f) { return f.offsetAccumulates; });
    if (pitchKeep === null || noiseKeep === null || buzzKeep === null) return null;
    var lane = function (steps, keep) {
      var l = { steps: steps, loop: loop };
      if (keep) l.keep = true;
      return l;
    };
    var all = {
      volume: lane(frames.map(function (f) { return f.volumeSlide ? { volume: f.volume, slide: f.volumeSlide } : { volume: f.volume }; })),
      switches: lane(frames.map(function (f) {
        var s = {};
        if (f.tone) s.tone = true;
        if (f.noise) s.noise = true;
        if (f.env) s.buzz = true;
        return s;
      })),
      pitch: lane(frames.map(function (f) { return f.pitch || 0; }), pitchKeep),
      noise: lane(frames.map(function (f) { return f.noise ? f.noiseOffset || 0 : 0; }), noiseKeep),
      buzz: lane(frames.map(function (f) { return f.noise ? 0 : f.envOffset || 0; }), buzzKeep)
    };
    var out = {};
    LANES.forEach(function (name) { if (all[name] && !laneIsDefault(name, all[name])) out[name] = all[name]; });
    return out;
  }

  function lanesToTable(lanes) {
    if (lanes.shape && !laneIsDefault('shape', lanes.shape)) return null;
    if (lanes.switches && lanes.switches.steps.some(function (s) { return s.restart; })) return null;
    var positions = core.lanePositions();
    var seen = {};
    var frames = [];
    for (;;) {
      var key = positions.join(',');
      if (seen[key] !== undefined) return { frames: frames, loop: seen[key] };
      if (frames.length === TABLE_MOST) return null;
      seen[key] = frames.length;
      var line = laneFrame(lanes, positions).line;
      // A table line keeps one offset, read as the noise's on a line with
      // noise on and as the buzz's otherwise, from -16 to 15.
      var off = line.noise ? line.noiseOffset : line.envOffset;
      if (off < -16 || off > 15) return null;
      line.noiseOffset = line.noise ? off : 0;
      line.envOffset = line.noise ? 0 : off;
      frames.push(line);
    }
  }

  function lanesAsTables(song) {
    if (!song.samples.some(isLaneSound)) return song;
    var out = JSON.parse(JSON.stringify(song));
    for (var i = 0; i < out.samples.length; i++) {
      var smp = out.samples[i];
      if (!isLaneSound(smp)) continue;
      var t = lanesToTable(core.instrumentForm.soundLanes(smp));
      if (!t) return null;
      out.samples[i] = core.instrumentForm.withLines(smp, t.frames, t.loop);
    }
    return out;
  }

  core.LANES = LANES;
  core.LANE_MOST_STEPS = MOST_STEPS;
  core.laneErrors = laneErrors;
  core.laneStep = laneStep;
  core.laneFrame = laneFrame;
  core.laneIsDefault = laneIsDefault;
  core.tableToLanes = tableToLanes;
  core.lanesToTable = lanesToTable;
  core.lanesAsTables = lanesAsTables;
  (core.featureFiles = core.featureFiles || {}).lanes = true;
})();
