// SPDX-License-Identifier: GPL-3.0-or-later
// An instrument in the one sound form (FMT-032; docs/02-architecture.md,
// "An instrument in the one sound form"): an instrument's lines held as the
// lanes the cell machine plays, one step a frame played, each lane with its
// own length and loop or hold, as sound-lanes.js holds a lane sound, and the
// adds-up mark kept on each step (D0k, CH 812), so every table line and
// every lane sound is held exactly.
//
//   { lanes }
//   lanes: { volume, switches?, pitch?, noise?, buzz?, shape? }, each
//     { steps: [...], loop: n } (after its last step it goes back to step n)
//     or { steps: [...], hold: true } (it stays on its last step).
//     Steps:
//       volume    0 to 15, or { level: 0 to 15, slide: -1 or 1 } (the
//                 level, and the running volume offset moved by one)
//       switches  { tone?, noise?, buzz?, restart? }: true where on; buzz:
//                 the buzz sounds on this frame, its shape and period taken
//                 from the cell (or the instrument's own envelope); restart:
//                 the shape written again on this frame
//       pitch     {} or { period: -32768 to 32767, keep? }: whole periods
//                 added to the note's period; keep: added to the running
//                 total that stays for the note's later frames; { keep }
//                 alone: a table line's mark where it adds nothing, kept
//                 as the exports write it (noise and buzz the same)
//       noise     {} or { offset: -16 to 15, keep? }: added to the base
//                 noise on a frame whose noise is on
//       buzz      {} or { offset: -128 to 127, keep? }: added to the chip's
//                 buzz period on a frame whose noise is off
//       shape     0 to 15 (a buzz shape to write on this frame), or null
//     An absent lane plays its default every frame and does not move:
//     volume 15, switches { tone }, pitch {}, noise {}, buzz {}, shape null.
//     A table's lines are held as five lanes of the table's length and loop
//     (none left out), so a sound changed under a held note goes on from
//     the same line in every lane, as one table position did.
//
//   core.instrumentForm.of(instrument) -> its form: from its lines (frames
//     and loop) or its lanes (a lane sound, sound-lanes.js)
//   core.instrumentForm.fromTable(frames, loop) -> the form of a table
//   core.instrumentForm.fromLanes(lanes) -> the form of a lane sound's lanes
//   core.instrumentForm.errors(form) -> [{ at, why }], empty when valid (a
//     volume lane needed, but in a stored lane sound, which may leave it
//     out as the lane editor does: it plays 15)
//   core.instrumentForm.positions() -> a channel's six lane positions at a
//     note's start
//   core.instrumentForm.frame(form, positions) -> { line, shape, restart }:
//     the line the lanes give this frame (the fields of a table line, as
//     the cell machine reads them), the buzz shape to write (null for none)
//     and whether to write it again; the positions are moved on. Called
//     once a frame played: a frame the channel is silent on (an on/off
//     effect's off time) does not move the lanes.
//   core.instrumentForm.jump(form, positions, line) -> every lane moved to
//     step `line`, held at its own last step (the sample position effect)
//   core.instrumentForm.linesOf(instrument) -> { frames, loop }: the lines
//     an instrument plays, read from its form (toTable of `of`), or null
//     where no table line can hold it; every reader of an instrument's
//     lines reads them here, so only `of` knows how a song stores it
//   core.instrumentForm.toStored(instrument) -> the instrument as a song
//     stores it: its other fields, its form's `lanes` and `labels:
//     { editor: 'table' | 'lanes' }`, the editor it belongs to (nothing else
//     added; one already stored is given back as it is); fromStored(stored) -> the instrument as the editors and the
//     song check hold it today (a table's `frames` and `loop`, or a lane
//     sound's `lanes`), playing every frame the same; storedErrors(stored)
//     -> [{ at, why }], empty when it reads back exactly
//   core.instrumentForm.isStored(instrument) -> true where it is held as
//     stored; editorOf(instrument) -> 'table' | 'lanes' in either shape;
//     soundLanes(instrument) -> a lane sound's lanes as sound-lanes.js holds
//     them (null for a table); tableLines(instrument) -> a table's own
//     { frames, loop } (null for a lane sound); withLines(like, frames,
//     loop) and withSoundLanes(like, lanes) -> a new instrument with like's
//     other fields holding those lines or lanes, in like's shape. Every
//     reader and writer of an instrument goes through these, so either shape
//     plays, edits and exports the same. editable(instrument) -> as the
//     editors hold it (fromStored where stored, else itself);
//     shapedLike(like, instrument) -> an instrument an editor made, in the
//     shape of `like`, the one it replaces.
//   core.instrumentForm.toTable(form) -> { frames, loop }: the table lines
//     playing every frame as the form does, or null where none can (a
//     shape or restart step, a repeat longer than 64 frames, or an offset
//     a table line cannot hold)
//
// Pure: no page, no sound output.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var core = App.core = App.core || {};
  var isInt = core.small.isInt;
  var isObject = core.small.isObject;

  var NAMES = ['volume', 'switches', 'pitch', 'noise', 'buzz', 'shape'];
  var MOST_STEPS = 65535;
  var TABLE_MOST = 64;
  var RANGES = { pitch: [-32768, 32767, 'period'], noise: [-16, 15, 'offset'], buzz: [-128, 127, 'offset'] };
  var SWITCHES = ['tone', 'noise', 'buzz', 'restart'];

  function positions() { return [0, 0, 0, 0, 0, 0]; }

  // ---- from today's lines

  // keepEmpty: a table line's adds-up mark is kept even where it adds
  // nothing ({ keep: true }), as the exports write the mark's bit there too.
  var offsetStep = function (field, value, keep, keepEmpty) {
    if (!value) return keep && keepEmpty ? { keep: true } : {};
    var s = {};
    s[field] = value;
    if (keep) s.keep = true;
    return s;
  };

  function fromTable(frames, loop) {
    var lane = function (steps) { return { steps: steps, loop: loop }; };
    return {
      lanes: {
        volume: lane(frames.map(function (f) { return f.volumeSlide ? { level: f.volume, slide: f.volumeSlide } : f.volume; })),
        switches: lane(frames.map(function (f) {
          var s = {};
          if (f.tone) s.tone = true;
          if (f.noise) s.noise = true;
          if (f.env) s.buzz = true;
          return s;
        })),
        pitch: lane(frames.map(function (f) { return offsetStep('period', f.pitch || 0, f.pitchAccumulates, true); })),
        // A table line keeps one offset, read as the noise's on a line with
        // noise on and as the buzz's otherwise, with one adds-up mark.
        noise: lane(frames.map(function (f) { return f.noise ? offsetStep('offset', f.noiseOffset || 0, f.offsetAccumulates, true) : {}; })),
        buzz: lane(frames.map(function (f) { return f.noise ? {} : offsetStep('offset', f.envOffset || 0, f.offsetAccumulates, true); }))
      }
    };
  }

  // keepEmpty: a lane's adds-up mark kept on its steps that add nothing too
  // (as stored, so a lane of 0 steps keeps its mark).
  function fromLanes(lanes, keepEmpty) {
    var out = {};
    NAMES.forEach(function (name) {
      var l = lanes[name];
      if (!l) return;
      var steps = l.steps.map(function (s) {
        if (name === 'volume') return s.slide ? { level: s.volume, slide: s.slide } : s.volume;
        if (name === 'switches') {
          var x = {};
          SWITCHES.forEach(function (k) { if (s[k]) x[k] = true; });
          return x;
        }
        if (name === 'shape') return s;
        return offsetStep(RANGES[name][2], s, l.keep, keepEmpty);
      });
      out[name] = l.hold ? { steps: steps, hold: true } : { steps: steps, loop: l.loop };
    });
    return { lanes: out };
  }

  // An instrument held as stored (FMT-032): its form's lanes and the label
  // naming its editor. Every reader below takes either shape.
  function isStored(instrument) {
    return isObject(instrument) && isObject(instrument.labels) && instrument.labels.editor !== undefined;
  }
  function editorOf(instrument) {
    if (isStored(instrument)) return instrument.labels.editor;
    return instrument.lanes !== undefined ? 'lanes' : 'table';
  }

  function of(instrument) {
    if (isStored(instrument)) return { lanes: instrument.lanes };
    if (instrument.lanes !== undefined) return fromLanes(instrument.lanes);
    return fromTable(instrument.frames, instrument.loop);
  }

  // ---- the check

  function stepWhy(name, s) {
    if (name === 'volume') {
      if (isInt(s, 0, 15)) return null;
      if (!isObject(s) || Object.keys(s).some(function (k) { return k !== 'level' && k !== 'slide'; })) return 'must be a level 0 to 15, or { level, slide }';
      if (!isInt(s.level, 0, 15)) return 'level must be 0 to 15';
      return s.slide === -1 || s.slide === 1 ? null : 'slide must be -1 or 1';
    }
    if (name === 'shape') return s === null || isInt(s, 0, 15) ? null : 'must be a shape 0 to 15, or null';
    if (!isObject(s)) return 'must be an object';
    var keys = Object.keys(s);
    if (name === 'switches') {
      for (var i = 0; i < keys.length; i++) {
        if (SWITCHES.indexOf(keys[i]) === -1) return 'unknown field ' + keys[i];
        if (s[keys[i]] !== true) return keys[i] + ' must be true, or left out';
      }
      return null;
    }
    var r = RANGES[name];
    for (var j = 0; j < keys.length; j++) {
      if (keys[j] !== r[2] && keys[j] !== 'keep') return 'unknown field ' + keys[j];
    }
    if (!keys.length) return null;
    if (keys.length === 1 && keys[0] === 'keep') return s.keep === true ? null : 'keep must be true, or left out';
    if (!isInt(s[r[2]], r[0], r[1]) || s[r[2]] === 0) return r[2] + ' must be a whole number from ' + r[0] + ' to ' + r[1] + ', not 0 ({} for none)';
    return s.keep === undefined || s.keep === true ? null : 'keep must be true, or left out';
  }

  // laneSound: a lane sound may leave its volume lane out, as the lane
  // editor leaves out a lane that is one held default step (a held 15).
  function errors(form, laneSound) {
    var out = [];
    var bad = function (at, why) { out.push({ at: at, why: why }); };
    if (!isObject(form)) { bad('', 'must be an instrument'); return out; }
    Object.keys(form).forEach(function (k) { if (k !== 'lanes') bad('.' + k, 'is not a field of an instrument'); });
    var lanes = form.lanes;
    if (!isObject(lanes)) { bad('.lanes', 'must be an object of lanes'); return out; }
    if (!lanes.volume && !laneSound) bad('.lanes.volume', 'is needed');
    Object.keys(lanes).forEach(function (name) {
      var lane = lanes[name];
      var at = '.lanes.' + name;
      if (NAMES.indexOf(name) === -1) { bad(at, 'is not a lane'); return; }
      if (!isObject(lane)) { bad(at, 'must be an object'); return; }
      Object.keys(lane).forEach(function (k) { if (['steps', 'loop', 'hold'].indexOf(k) === -1) bad(at, 'unknown field ' + k); });
      if (!Array.isArray(lane.steps) || lane.steps.length < 1 || lane.steps.length > MOST_STEPS) { bad(at + '.steps', 'must hold 1 to ' + MOST_STEPS + ' steps'); return; }
      if (lane.hold !== undefined && lane.hold !== true) bad(at + '.hold', 'must be true, or left out');
      if (lane.hold === true) {
        if (lane.loop !== undefined) bad(at + '.loop', 'a lane that holds has no loop');
      } else if (!isInt(lane.loop, 0, lane.steps.length - 1)) bad(at + '.loop', 'must point at one of its steps');
      lane.steps.forEach(function (s, i) {
        var why = stepWhy(name, s);
        if (why) bad(at + '.steps[' + i + ']', why);
      });
    });
    return out;
  }

  // ---- playing

  // The step lane i plays this frame, and its position moved on. A
  // position past the lane's last step (a sound changed under a held note,
  // after a longer one): a lane that loops goes on from its loop step; one
  // that holds plays its last step again, which adds nothing to a running
  // total (compact-player-spec 18.3 points 1 and 5).
  function stepOf(lane, pos, i) {
    var last = lane.steps.length - 1;
    var p = pos[i];
    if (p > last) {
      if (lane.hold) return { step: lane.steps[last], again: true };
      p = lane.loop;
    }
    pos[i] = p < last ? p + 1 : (lane.hold ? last + 1 : lane.loop);
    return { step: lane.steps[p], again: false };
  }

  var NONE = {};
  function offsetOf(lanes, name, pos) {
    var lane = lanes[name];
    if (!lane) return NONE;
    var at = stepOf(lane, pos, NAMES.indexOf(name));
    return at.again && at.step.keep ? NONE : at.step;
  }

  function frame(form, pos) {
    var lanes = form.lanes;
    var vol = lanes.volume ? stepOf(lanes.volume, pos, 0).step : 15;
    var sw = lanes.switches ? stepOf(lanes.switches, pos, 1).step : { tone: true };
    var pitch = offsetOf(lanes, 'pitch', pos);
    var noise = offsetOf(lanes, 'noise', pos);
    var buzz = offsetOf(lanes, 'buzz', pos);
    var shape = lanes.shape ? stepOf(lanes.shape, pos, 5).step : null;
    var noiseOn = !!sw.noise;
    var level = typeof vol === 'number' ? vol : vol.level;
    var line = {
      volume: level, volumeSlide: typeof vol === 'number' ? 0 : vol.slide, tone: !!sw.tone, noise: noiseOn, env: !!sw.buzz,
      pitch: pitch.period || 0, pitchAccumulates: !!pitch.keep, noiseOffset: noise.offset || 0, envOffset: buzz.offset || 0,
      offsetAccumulates: noiseOn ? !!noise.keep : !!buzz.keep
    };
    return { line: line, shape: shape, restart: !!sw.restart };
  }

  function jump(form, pos, line) {
    NAMES.forEach(function (name, i) {
      var lane = form.lanes[name];
      if (lane) pos[i] = Math.max(0, Math.min(line, lane.steps.length - 1));
    });
  }

  // ---- back to a table

  function toTable(form) {
    var lanes = form.lanes;
    if (lanes.shape && lanes.shape.steps.some(function (s) { return s !== null; })) return null;
    if (lanes.switches && lanes.switches.steps.some(function (s) { return s.restart; })) return null;
    var pos = positions();
    var seen = {};
    var frames = [];
    for (;;) {
      var key = pos.join(',');
      if (seen[key] !== undefined) return { frames: frames, loop: seen[key] };
      if (frames.length === TABLE_MOST) return null;
      seen[key] = frames.length;
      var line = frame(form, pos).line;
      var off = line.noise ? line.noiseOffset : line.envOffset;
      if (off < -16 || off > 15) return null;
      var f = { tone: line.tone, noise: line.noise, env: line.env, volume: line.volume, pitch: line.pitch, noiseOffset: line.noise ? off : 0, volumeSlide: line.volumeSlide };
      if (!line.noise && off) f.envOffset = off;
      if (line.pitchAccumulates) f.pitchAccumulates = true;
      if (line.offsetAccumulates) f.offsetAccumulates = true;
      frames.push(f);
    }
  }

  // A lane sound's lines as its own lanes give them (core.lanesToTable,
  // whose lines the exports were written from), a table's from its form.
  function linesOf(instrument) {
    if (!instrument) return null;
    if (editorOf(instrument) === 'lanes') return core.lanesToTable ? core.lanesToTable(soundLanes(instrument)) : toTable(of(instrument));
    return toTable(of(instrument));
  }

  // ---- as stored (FMT-032): the form's lanes and the editor label

  var TABLE_LANES = ['volume', 'switches', 'pitch', 'noise', 'buzz'];
  var EDITORS = ['table', 'lanes'];

  function toStored(instrument) {
    // One already stored is given back as it is (a copy), never stored twice.
    if (isStored(instrument)) return JSON.parse(JSON.stringify(instrument));
    var out = {};
    Object.keys(instrument).forEach(function (k) {
      if (k !== 'frames' && k !== 'loop' && k !== 'lanes') out[k] = instrument[k];
    });
    var isLanes = instrument.lanes !== undefined;
    out.lanes = isLanes ? fromLanes(instrument.lanes, true).lanes : fromTable(instrument.frames, instrument.loop).lanes;
    out.labels = { editor: isLanes ? 'lanes' : 'table' };
    return out;
  }

  // A table's lines from its five lanes, step i of each lane line i.
  function tableOf(lanes) {
    var frames = lanes.volume.steps.map(function (vol, i) {
      var sw = lanes.switches.steps[i];
      var pitch = lanes.pitch.steps[i];
      var noise = lanes.noise.steps[i];
      var buzz = lanes.buzz.steps[i];
      var f = {
        tone: !!sw.tone, noise: !!sw.noise, env: !!sw.buzz, volume: typeof vol === 'number' ? vol : vol.level,
        pitch: pitch.period || 0, noiseOffset: noise.offset || 0, volumeSlide: typeof vol === 'number' ? 0 : vol.slide
      };
      if (buzz.offset) f.envOffset = buzz.offset;
      if (pitch.keep) f.pitchAccumulates = true;
      if (sw.noise ? noise.keep : buzz.keep) f.offsetAccumulates = true;
      return f;
    });
    return { frames: frames, loop: lanes.volume.loop };
  }

  // A lane sound's lanes (sound-lanes.js) from the form's.
  function soundLanesOf(lanes) {
    var out = {};
    NAMES.forEach(function (name) {
      var l = lanes[name];
      if (!l) return;
      var keep = false;
      var steps = l.steps.map(function (s) {
        if (name === 'volume') return typeof s === 'number' ? { volume: s } : { volume: s.level, slide: s.slide };
        if (name === 'switches') return Object.assign({}, s);
        if (name === 'shape') return s;
        if (s.keep) keep = true;
        return s[RANGES[name][2]] || 0;
      });
      var lane = l.hold ? { steps: steps, hold: true } : { steps: steps, loop: l.loop };
      if (keep) lane.keep = true;
      out[name] = lane;
    });
    return out;
  }

  function fromStored(stored) {
    var out = {};
    Object.keys(stored).forEach(function (k) {
      if (k !== 'lanes' && k !== 'labels') out[k] = stored[k];
    });
    if (stored.labels.editor === 'lanes') out.lanes = soundLanesOf(stored.lanes);
    else {
      var t = tableOf(stored.lanes);
      out.frames = t.frames;
      out.loop = t.loop;
    }
    return out;
  }

  // What a stored instrument must hold so that it reads back exactly: a
  // table as five lanes of one length and loop, its noise offset only on
  // lines with noise on and its buzz offset (-16 to 15) only on the others;
  // a lane sound with each offset lane's adds-up mark on all its steps or
  // none.
  function storedErrors(stored) {
    var out = [];
    var bad = function (at, why) { out.push({ at: at, why: why }); };
    if (!isObject(stored)) { bad('', 'must be an instrument'); return out; }
    if (stored.frames !== undefined) bad('.frames', 'an instrument is stored as lanes, not lines');
    if (stored.loop !== undefined) bad('.loop', 'an instrument is stored as lanes, not lines');
    var lb = stored.labels;
    if (!isObject(lb) || Object.keys(lb).some(function (k) { return k !== 'editor'; })) bad('.labels', 'must be { editor }');
    else if (EDITORS.indexOf(lb.editor) === -1) bad('.labels.editor', 'must be table or lanes');
    errors({ lanes: stored.lanes }, isObject(lb) && lb.editor === 'lanes').forEach(function (e) { out.push(e); });
    if (out.length) return out;
    var lanes = stored.lanes;
    if (lb.editor === 'lanes') {
      ['pitch', 'noise', 'buzz'].forEach(function (name) {
        var l = lanes[name];
        if (!l) return;
        var kept = l.steps.filter(function (x) { return x.keep; }).length;
        if (kept && kept !== l.steps.length) bad('.lanes.' + name, 'a lane sound\'s adds-up mark is on every step of a lane or on none');
      });
      return out;
    }
    if (lanes.shape) bad('.lanes.shape', 'a table has no shape lane');
    var first = lanes.volume;
    var whole = TABLE_LANES.every(function (name) {
      var l = lanes[name];
      return l && !l.hold && l.steps.length === first.steps.length && l.loop === first.loop;
    });
    if (!whole) { bad('.lanes', 'a table holds five lanes (volume, switches, pitch, noise, buzz) of one length and loop'); return out; }
    lanes.switches.steps.forEach(function (sw, i) {
      if (sw.restart) bad('.lanes.switches.steps[' + i + ']', 'a table line has no restart');
      var n = lanes.noise.steps[i];
      var b = lanes.buzz.steps[i];
      if (!sw.noise && Object.keys(n).length) bad('.lanes.noise.steps[' + i + ']', 'a table line keeps a noise offset only with noise on');
      if (sw.noise && Object.keys(b).length) bad('.lanes.buzz.steps[' + i + ']', 'a table line keeps a buzz offset only with noise off');
      if (b.offset !== undefined && (b.offset < -16 || b.offset > 15)) bad('.lanes.buzz.steps[' + i + ']', 'a table line\'s buzz offset is -16 to 15');
    });
    return out;
  }

  // A lane sound's lanes as the lane editor and sound-lanes.js hold them,
  // or null for a table.
  function soundLanes(instrument) {
    if (!instrument || editorOf(instrument) !== 'lanes') return null;
    return isStored(instrument) ? soundLanesOf(instrument.lanes) : instrument.lanes;
  }
  // A table's own lines, as the table editor holds them, or null for a lane
  // sound.
  function tableLines(instrument) {
    if (!instrument || editorOf(instrument) !== 'table') return null;
    return isStored(instrument) ? tableOf(instrument.lanes) : { frames: instrument.frames, loop: instrument.loop };
  }
  // A new instrument with `like`'s other fields holding a table's lines (or
  // a lane sound's lanes), in `like`'s shape: stored where `like` is. Held
  // as the editors hold it, its fields keep like's order, the new ones last.
  function holding(like, put) {
    var out = {};
    var stored = isStored(like);
    Object.keys(like).forEach(function (k) {
      if (k === 'labels' && stored) return;
      if (k === 'frames' || k === 'loop' || k === 'lanes') { if (put[k] !== undefined) out[k] = put[k]; return; }
      out[k] = like[k];
    });
    Object.keys(put).forEach(function (k) { if (out[k] === undefined) out[k] = put[k]; });
    return stored ? toStored(out) : out;
  }
  function withLines(like, frames, loop) { return holding(like, { frames: frames, loop: loop }); }
  function withSoundLanes(like, lanes) { return holding(like, { lanes: lanes }); }

  // The instrument as the editors hold it (a table's frames and loop, or a
  // lane sound's lanes), from either shape; an instrument an editor made,
  // in the shape `like` (the one it replaces) is held in.
  function editable(instrument) { return isStored(instrument) ? fromStored(instrument) : instrument; }
  function shapedLike(like, instrument) { return like && isStored(like) && !isStored(instrument) ? toStored(instrument) : instrument; }

  core.instrumentForm = {
    editable: editable,
    shapedLike: shapedLike,
    isStored: isStored,
    editorOf: editorOf,
    soundLanes: soundLanes,
    tableLines: tableLines,
    withLines: withLines,
    withSoundLanes: withSoundLanes,
    toStored: toStored,
    fromStored: fromStored,
    storedErrors: storedErrors,
    LANES: NAMES,
    of: of,
    linesOf: linesOf,
    fromTable: fromTable,
    fromLanes: fromLanes,
    errors: errors,
    positions: positions,
    frame: frame,
    jump: jump,
    toTable: toTable
  };
})();
