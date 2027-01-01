// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-027, EDT-021. The workings of the Pro Sound stage's Lanes view and Moves editor (docs/design/
// sound-lanes.md sections 4, 7 to 9; pro-grid.md section 6): a lane as text and back, the checks that say why
// a text does not read, a lane's length, loop, hold and keep, what a lane sound repeats after, whether a
// sound can be shown as lanes or as a table, and the form a sound is stored in (smallest first, as the
// compact export sizes them). Pure: no page.
//
// Text: values separated by spaces; `/` before the step the lane loops back to; no `/` holds the last step.
// Volume steps are 0 to 15 with `+` or `-` straight after for a slide; Switches steps are one word of t, n,
// b, r or `-` for none; Buzz shape steps are 0 to 15 or `-` for none; the rest are whole numbers.
// Everything counts from 0.
//
//   M.parseLane(name, text) -> { ok: true, lane: { steps, loop | hold } } or { ok: false, id, vars }
//   M.laneText(name, lane) -> the text
//   M.setHold(lane, on), M.setLoop(lane, i), M.setLength(name, lane, n), M.setKeep(lane, on) -> a new lane
//   M.setLane(lanes, name, lane) -> new lanes (the lane written, left out where it is only the default)
//   M.period(lanes) -> { first, every } or { first, every: null } where Keep makes it never repeat
//   M.keepsChanging(lanes) -> { lane, n } or null
//   M.asLanes(sound) -> lanes or null; M.asTable(sound) -> { frames, loop } or null
//   M.tableOff(sound), M.lanesOff(sound) -> null, or the id of the reason the view is not offered
//   M.toLanesSound(sound, lanes) -> the sound with these lanes (a lane sound, settled)
//   M.toTableSound(sound, table) -> the sound with this table, as lanes again where they fit (sound-lanes.md 8.5)
//   M.settle(sound) -> the sound in the form it is stored in
//   M.storedForm(sound) -> 'table' or 'lanes'
//   M.baseVolume(lanes), M.setBaseVolume(lanes, n)
//   M.moveSteps parse: M.parseMove(text); M.moveText(move); M.moveRange(move); M.moveUsedIn(song, n)
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  var core = App.core;

  var NAMES = ['volume', 'switches', 'pitch', 'noise', 'buzz', 'shape'];
  var RANGE = { volume: [0, 15], pitch: [-32768, 32767], noise: [-16, 15], buzz: [-128, 127], shape: [0, 15], move: [-32768, 32767] };
  var KEEPS = { pitch: true, noise: true, buzz: true };
  var MOST = 64;
  var DEFAULTS = {
    volume: { volume: 15 }, switches: { tone: true }, pitch: 0, noise: 0, buzz: 0, shape: null
  };
  var LETTERS = [['tone', 't'], ['noise', 'n'], ['buzz', 'b'], ['restart', 'r']];

  function copy(v) { return JSON.parse(JSON.stringify(v)); }
  function fail(id, vars) { return { ok: false, id: id, vars: vars || {} }; }

  function stepText(name, s) {
    if (name === 'volume') return String(s.volume) + (s.slide > 0 ? '+' : s.slide < 0 ? '-' : '');
    if (name === 'switches') {
      var out = LETTERS.filter(function (l) { return s[l[0]]; }).map(function (l) { return l[1]; }).join('');
      return out || '-';
    }
    if (name === 'shape') return s === null ? '-' : String(s);
    return String(s);
  }

  function laneText(name, lane) {
    var out = [];
    lane.steps.forEach(function (s, i) {
      if (!lane.hold && i === lane.loop) out.push('/');
      out.push(stepText(name, s));
    });
    return out.join(' ');
  }

  function rangeText(name) { var r = RANGE[name]; return r[0] + ' to ' + r[1]; }

  function parseStep(name, tok) {
    var m;
    if (name === 'volume') {
      m = /^(\d+)([+-]?)$/.exec(tok);
      if (!m) return fail('lanes.text.error.bad', { value: tok });
      var v = parseInt(m[1], 10);
      if (v > 15) return fail('lanes.text.error.range', { value: tok, range: rangeText(name) });
      var s = { volume: v };
      if (m[2]) s.slide = m[2] === '+' ? 1 : -1;
      return { ok: true, step: s };
    }
    if (name === 'switches') {
      if (tok === '-') return { ok: true, step: {} };
      if (!/^[tnbr]+$/.test(tok)) return fail('lanes.text.error.bad', { value: tok });
      var sw = {};
      LETTERS.forEach(function (l) { if (tok.indexOf(l[1]) !== -1) sw[l[0]] = true; });
      return { ok: true, step: sw };
    }
    if (name === 'shape' && tok === '-') return { ok: true, step: null };
    if (!/^[+-]?\d+$/.test(tok)) return fail('lanes.text.error.bad', { value: tok });
    var n = parseInt(tok, 10);
    var r = RANGE[name];
    if (n < r[0] || n > r[1]) return fail('lanes.text.error.range', { value: tok, range: rangeText(name) });
    return { ok: true, step: n };
  }

  // name: a lane name, or 'move'.
  function parseLane(name, text) {
    var tokens = String(text).replace(/\//g, ' / ').split(/\s+/).filter(Boolean);
    var steps = [];
    var loop = null;
    for (var i = 0; i < tokens.length; i++) {
      if (tokens[i] === '/') {
        if (loop !== null) return fail('lanes.text.error.slash');
        loop = steps.length;
        continue;
      }
      var r = parseStep(name, tokens[i]);
      if (!r.ok) return r;
      steps.push(r.step);
    }
    if (!steps.length) return fail('lanes.text.error.empty');
    if (steps.length > MOST) return fail('lanes.text.error.many', { n: MOST });
    if (loop !== null && loop >= steps.length) return fail('lanes.text.error.after');
    return { ok: true, lane: loop === null ? { steps: steps, hold: true } : { steps: steps, loop: loop } };
  }

  function setHold(lane, on) {
    var out = copy(lane);
    if (on) { delete out.loop; out.hold = true; } else { delete out.hold; out.loop = out.steps.length - 1; }
    return out;
  }
  function setLoop(lane, i) {
    var out = copy(lane);
    delete out.hold;
    out.loop = Math.max(0, Math.min(out.steps.length - 1, Math.round(i)));
    return out;
  }
  function setLength(name, lane, n) {
    var out = copy(lane);
    n = Math.max(1, Math.min(MOST, Math.round(n)));
    var last = out.steps[out.steps.length - 1];
    while (out.steps.length < n) out.steps.push(copy(last));
    out.steps.length = n;
    if (out.loop !== undefined && out.loop > n - 1) out.loop = n - 1;
    return out;
  }
  function setKeep(lane, on) {
    var out = copy(lane);
    if (on) out.keep = true; else delete out.keep;
    return out;
  }
  function setLane(lanes, name, lane) {
    var out = copy(lanes || {});
    if (lane.steps.length === 1 && lane.hold && core.laneIsDefault(name, lane) && !lane.keep) delete out[name]; else out[name] = lane;
    return out;
  }
  function laneOf(lanes, name) {
    return lanes && lanes[name] ? lanes[name] : { steps: [copy(DEFAULTS[name])], hold: true };
  }

  function gcd(a, b) { return b ? gcd(b, a % b) : a; }
  function loopSum(name, lane) {
    var sum = 0;
    for (var i = lane.loop; i < lane.steps.length; i++) sum += lane.steps[i];
    return sum;
  }
  // The lane whose Keep adds something every loop, so the sound never repeats exactly.
  function keepsChanging(lanes) {
    var found = null;
    ['pitch', 'noise', 'buzz'].forEach(function (name) {
      var lane = lanes && lanes[name];
      if (found || !lane || !lane.keep || lane.hold) return;
      var sum = loopSum(name, lane);
      if (sum) found = { lane: name, n: sum };
    });
    return found;
  }
  function period(lanes) {
    var first = 0, every = 1;
    NAMES.forEach(function (name) {
      var lane = lanes && lanes[name];
      if (!lane) return;
      var settle = lane.hold ? lane.steps.length - 1 : lane.loop;
      var len = lane.hold ? 1 : lane.steps.length - lane.loop;
      if (settle > first) first = settle;
      every = every / gcd(every, len) * len;
    });
    return { first: first, every: keepsChanging(lanes) ? null : every };
  }

  // ---- table and lanes
  function stepOf(sound) {
    var s = sound.meta && sound.meta.step;
    return typeof s === 'number' && s >= 1 && s <= 8 ? Math.floor(s) : 1;
  }
  // A table sound with a speed of n repeats each line n times as lanes (sound-lanes.md 7.4).
  function expanded(sound) {
    var n = stepOf(sound);
    if (n === 1) return { frames: sound.frames, loop: sound.loop };
    var frames = [];
    sound.frames.forEach(function (f) { for (var i = 0; i < n; i++) frames.push(f); });
    return { frames: frames, loop: sound.loop * n };
  }
  function asLanes(sound) {
    if (core.isLaneSound(sound)) return sound.lanes;
    var t = expanded(sound);
    if (t.frames.length > MOST) return null;
    return core.tableToLanes({ frames: t.frames, loop: t.loop });
  }
  function asTable(sound) {
    if (!core.isLaneSound(sound)) return { frames: sound.frames, loop: sound.loop };
    return core.lanesToTable(sound.lanes);
  }
  function tableOff(sound) { return asTable(sound) ? null : 'sound.view.table.off'; }
  function lanesOff(sound) { return asLanes(sound) ? null : 'sound.view.lanes.off'; }

  // A sound's size as the removed compact form counted it (compact-player-spec.md sections 6 and 18),
  // kept to choose how a sound is stored; tests/unit/ui/sound-lanes-model holds the counts it gave.
  function laneBytes(lanes) {
    var n = 1;
    NAMES.forEach(function (name) {
      var lane = lanes[name];
      if (!lane || core.laneIsDefault(name, lane)) return;
      var k = lane.steps.length;
      n += 1 + (lane.hold ? 0 : 1);
      n += name === 'switches' ? Math.ceil(k / 2) : name === 'pitch' ? 2 * k : k;
    });
    return n;
  }
  function tableBytes(t) {
    var size = 1;
    t.frames.forEach(function (l) {
      var off = l.noise ? (l.noiseOffset || 0) : (l.envOffset || 0);
      if (off || l.offsetAccumulates || l.volumeSlide) size = Math.max(size, 2);
      if (l.pitch || l.pitchAccumulates) size = 4;
    });
    return 2 + t.frames.length * size;
  }
  function storedForm(sound) {
    if (!core.isLaneSound(sound)) return 'table';
    var t = core.lanesToTable(sound.lanes);
    return t && tableBytes(t) <= laneBytes(sound.lanes) ? 'table' : 'lanes';
  }
  function plain(sound) {
    var out = copy(sound);
    if (out.meta) { delete out.meta.step; delete out.meta.simple; if (!Object.keys(out.meta).length) delete out.meta; }
    return out;
  }
  function settle(sound) {
    if (!core.isLaneSound(sound) || storedForm(sound) === 'lanes') return sound;
    var t = core.lanesToTable(sound.lanes);
    var out = copy(sound);
    delete out.lanes;
    out.frames = t.frames;
    out.loop = t.loop;
    return out;
  }
  function toLanesSound(sound, lanes) {
    var out = plain(sound);
    delete out.frames;
    delete out.loop;
    out.lanes = lanes;
    return settle(out);
  }
  function toTableSound(sound, table) {
    var out = plain(sound);
    delete out.lanes;
    out.frames = table.frames;
    out.loop = table.loop;
    var lanes = core.tableToLanes({ frames: table.frames, loop: table.loop });
    if (!lanes) return out;
    var as = copy(out);
    delete as.frames;
    delete as.loop;
    as.lanes = lanes;
    return storedForm(as) === 'lanes' ? as : out;
  }

  function baseVolume(lanes) {
    var v = lanes && lanes.volume;
    return v ? v.steps.reduce(function (m, s) { return Math.max(m, s.volume); }, 0) : 15;
  }
  function setBaseVolume(lanes, n) {
    n = Math.max(1, Math.min(15, Math.round(n)));
    var old = baseVolume(lanes);
    if (old === n) return lanes;
    var out = copy(lanes);
    var lane = laneOf(out, 'volume');
    lane.steps = lane.steps.map(function (s) {
      var step = { volume: old === 0 ? n : s.volume === 0 ? 0 : Math.max(1, Math.min(15, Math.round(s.volume * n / old))) };
      if (s.slide) step.slide = s.slide;
      return step;
    });
    out.volume = lane;
    return out;
  }

  // ---- moves: one lane of offsets
  function parseMove(text) { return parseLane('move', text); }
  function moveText(m) { return laneText('move', m); }
  function moveRange(m) {
    return { low: Math.min.apply(null, m.steps), high: Math.max.apply(null, m.steps) };
  }
  // Where the song uses move n (1 to 255) in a cell, in the song's order of patterns, rows and channels.
  function moveUsedIn(song, n) {
    var out = [];
    (song.patterns || []).forEach(function (p, pi) {
      (App.core.positionCells(p) || []).forEach(function (list, ci) {
        list.forEach(function (c, ri) {
          if (!c || !Array.isArray(c.effects)) return;
          c.effects.forEach(function (e) {
            if (e && (e.type === 'move' || e.type === 'buzzMove') && e.move === n) out.push({ pattern: pi, row: ri, channel: ci, effect: e });
          });
        });
      });
    });
    return out;
  }
  // The curve as heard: each step held for `every` frames, for `frames` frames, looping or holding.
  function moveHeard(m, every, frames) {
    var out = [];
    var pos = 0;
    for (var f = 0; f < frames; f++) {
      out.push(m.steps[pos]);
      if ((f + 1) % every === 0) {
        if (pos < m.steps.length - 1) pos += 1; else if (!m.hold) pos = m.loop;
      }
    }
    return out;
  }

  // ---- loop numbers as the boards print them: the first step is 1 (the text and the song model count from 0)
  function loopNumber(lane) { return lane.hold ? null : lane.loop + 1; }
  function fromLoopNumber(lane, n) { return setLoop(lane, Math.max(1, Math.min(lane.steps.length, Math.round(n))) - 1); }

  // ---- drawing on the Switches and Buzz shape strips (y: 0 at the top of the strip, 1 at its foot)
  function switchAt(y) { return y < 1 / 3 ? 'tone' : y < 2 / 3 ? 'noise' : 'buzz'; }
  function setSwitch(lane, i, key, on) {
    if (!lane.steps[i] || !!lane.steps[i][key] === !!on) return null;
    var out = copy(lane);
    if (on) out.steps[i][key] = true; else delete out.steps[i][key];
    return out;
  }
  // The shape strip: the top is shape 15, the lowest band means "none".
  var NONE_BAND = 0.85;
  function shapeAt(y) { return y >= NONE_BAND ? null : Math.max(0, Math.min(15, Math.round((1 - y) * 15))); }
  // The straight-line tool: the height at step f on the line from a to b, each { f, y }.
  function lineAt(a, b, f) {
    if (a.f === b.f) return b.y;
    var lo = a.f < b.f ? a : b, hi = a.f < b.f ? b : a;
    return lo.y + (hi.y - lo.y) * (f - lo.f) / (hi.f - lo.f);
  }

  // ---- the Moves list: duplicate and delete (a draft song, changed in place)
  function duplicateMove(song, i) {
    if (!song.moves || !song.moves[i] || song.moves.length >= 255) return -1;
    var made = copy(song.moves[i]);
    made.name = arguments.length > 2 ? arguments[2] : made.name;
    song.moves.push(made);
    return song.moves.length - 1;
  }
  // Later moves move down one number; a cell that used the deleted one now stops the move (.00).
  function deleteMove(song, i) {
    var stopped = 0;
    if (!song.moves || !song.moves[i]) return { stopped: 0 };
    song.moves.splice(i, 1);
    (song.patterns || []).forEach(function (p) {
      (App.core.positionCells(p) || []).forEach(function (list) {
        list.forEach(function (c) {
          if (!c || !Array.isArray(c.effects)) return;
          c.effects.forEach(function (e) {
            if (!e || (e.type !== 'move' && e.type !== 'buzzMove')) return;
            if (e.move === i + 1) { e.move = 0; stopped += 1; } else if (e.move > i + 1) e.move -= 1;
          });
        });
      });
    });
    return { stopped: stopped };
  }

  // Copy lane (interaction.md section 2): the whole lane, and for the loudness its value a frame (so the Draw
  // view's loudness lane takes it: instrument-model.js pasteLane). The clipboard's kind 'lane'.
  function laneClip(name, lane) {
    // whole: the lane as it is (whatever else it keeps, as a pitch lane that keeps adding).
    var c = { lane: name, from: 'lanes', steps: JSON.parse(JSON.stringify(lane.steps)), loop: lane.loop, whole: JSON.parse(JSON.stringify(lane)) };
    if (lane.hold) c.hold = true;
    if (name === 'volume') c.values = lane.steps.map(function (v) { return v && typeof v.volume === 'number' ? v.volume : 0; });
    return c;
  }
  // Paste lane: the copied lane in place of the same lane (its steps, loop and hold), or the Draw view's loudness,
  // a step a frame. -> the new lane, or null when the copy is not that lane.
  function pastedLane(name, lane, data) {
    if (!data || data.lane !== name) return null;
    var out;
    if (data.from === 'lanes' && Array.isArray(data.steps) && data.steps.length) {
      out = data.whole ? JSON.parse(JSON.stringify(data.whole)) : { loop: data.loop };
      out.steps = JSON.parse(JSON.stringify(data.steps.slice(0, MOST)));
      if (data.hold) out.hold = true;
    } else if (data.from === 'draw' && name === 'volume' && Array.isArray(data.values) && data.values.length) {
      out = { steps: data.values.slice(0, MOST).map(function (v) { return { volume: Math.max(RANGE.volume[0], Math.min(RANGE.volume[1], Math.round(Number(v) || 0))) }; }), loop: data.loop };
    } else return null;
    out.loop = Math.max(0, Math.min(out.steps.length - 1, Number(out.loop) || 0));
    return out;
  }

  // A run of the Draw view's frames pasted into the loudness lane (interaction.md 1.3): only the loudness means
  // the same in both views, so each frame becomes a step of its loudness. -> the steps.
  function stepsOfFrames(frames) {
    return (frames || []).map(function (f) {
      var v = f && typeof f.volume === 'number' ? Math.round(f.volume) : 0;
      return { volume: Math.max(RANGE.volume[0], Math.min(RANGE.volume[1], v)) };
    });
  }

  ui.soundLanesModel = {
    loopNumber: loopNumber, fromLoopNumber: fromLoopNumber, switchAt: switchAt, setSwitch: setSwitch, shapeAt: shapeAt, lineAt: lineAt,
    duplicateMove: duplicateMove, deleteMove: deleteMove, laneClip: laneClip, pastedLane: pastedLane, stepsOfFrames: stepsOfFrames,
    NAMES: NAMES, RANGE: RANGE, KEEPS: KEEPS, MOST: MOST, DEFAULTS: DEFAULTS,
    parseLane: parseLane, laneText: laneText, setHold: setHold, setLoop: setLoop, setLength: setLength, setKeep: setKeep,
    setLane: setLane, laneOf: laneOf, period: period, keepsChanging: keepsChanging,
    asLanes: asLanes, asTable: asTable, tableOff: tableOff, lanesOff: lanesOff,
    toLanesSound: toLanesSound, toTableSound: toTableSound, settle: settle, storedForm: storedForm,
    laneBytes: laneBytes, tableBytes: tableBytes, baseVolume: baseVolume, setBaseVolume: setBaseVolume,
    parseMove: parseMove, moveText: moveText, moveRange: moveRange, moveUsedIn: moveUsedIn, moveHeard: moveHeard
  };
})();
