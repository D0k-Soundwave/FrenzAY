// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-001, SND-002, SND-003. The workings of the Pro Sound stage
// (Instrument Studio): the lanes of an instrument as bars to draw on, the
// editing of them (a bar, a line, the loop, the length, the base volume), the
// hardware envelope shapes, the simple settings that compile to the lanes,
// where an instrument is used and the note the Test button plays. Pure: no
// page, no sound. The Simple, Draw and Advanced views all edit the same
// frames of a song's instrument (docs/02-architecture.md, "samples"); what
// the model cannot hold of a view is kept in the instrument's `meta`.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  var LANES = ['volume', 'pitch', 'noise', 'mix'];
  // The values each lane takes. Volume and noise are the song model's own
  // limits. The pitch lane draws 16 periods either way of the note; a larger
  // value in an imported instrument is kept until its bar is drawn on [A: a
  // display range, not a limit of the model, which holds any whole number].
  var RANGE = { volume: [0, 15], pitch: [-16, 16], noise: [-16, 15] };
  var MIX_ROWS = ['tone', 'noise', 'env'];
  // The longest an instrument runs: the song's own limit, the length the user
  // sets (core.SONG_LIMITS.sampleLength, FMT-040). PT3 keeps its own: a song
  // with a longer instrument is not offered as PT3 and saves as .xay.
  var MAX_FRAMES = function () { return App.core.SONG_LIMITS.sampleLength; };
  // The hardware envelope shapes that differ (0 to 7 repeat 9 and 15), 8 to 15.
  var SHAPES = [8, 9, 10, 11, 12, 13, 14, 15];
  // The words under each envelope picture (help text W.14): the string id of a shape's name.
  // The string of a shape's name (help text W.14): buzz.shape.N.
  function shapeName(n) { return n >= 0 && n <= 15 ? 'buzz.shape.' + n : null; }
  // The shapes each as the points of its first two cycles: 1 is the top of
  // the volume, 0 the bottom. Drawn as thumbnails.
  var SHAPE_PATH = {
    8: [[0, 1], [1, 0], [1, 1], [2, 0]], 9: [[0, 1], [1, 0], [2, 0]], 10: [[0, 1], [1, 0], [2, 1], [3, 0]], 11: [[0, 1], [1, 0], [1, 1], [2, 1]],
    12: [[0, 0], [1, 1], [1, 0], [2, 1]], 13: [[0, 0], [1, 1], [2, 1]], 14: [[0, 0], [1, 1], [2, 0], [3, 1]], 15: [[0, 0], [1, 1], [1, 0], [2, 0]]
  };

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function copy(o) { return JSON.parse(JSON.stringify(o)); }

  // How many frames a bar covers: meta.step, 1 to 8.
  function stepOf(sample) {
    var s = sample.meta && sample.meta.step;
    return typeof s === 'number' && s >= 1 && s <= 8 ? Math.floor(s) : 1;
  }
  // The bars of the lanes: one for each `step` frames.
  function barCount(sample) { return Math.ceil(sample.frames.length / stepOf(sample)); }
  function framesOfBar(sample, bar) {
    var step = stepOf(sample), out = [];
    for (var i = bar * step; i < Math.min(sample.frames.length, (bar + 1) * step); i++) out.push(i);
    return out;
  }

  // The value of a lane at a bar (its first frame's); mix returns the three
  // on/off values.
  function valueAt(sample, lane, bar) {
    var f = sample.frames[bar * stepOf(sample)];
    if (!f) return lane === 'mix' ? { tone: false, noise: false, env: false } : 0;
    if (lane === 'volume') return f.volume;
    if (lane === 'pitch') return f.pitch;
    if (lane === 'noise') return f.noiseOffset;
    return { tone: f.tone, noise: f.noise, env: f.env };
  }
  function setFrameValue(f, lane, value) {
    if (lane === 'volume') f.volume = clamp(Math.round(value), RANGE.volume[0], RANGE.volume[1]);
    else if (lane === 'pitch') f.pitch = clamp(Math.round(value), RANGE.pitch[0], RANGE.pitch[1]);
    else if (lane === 'noise') f.noiseOffset = clamp(Math.round(value), RANGE.noise[0], RANGE.noise[1]);
  }
  // Drawing by hand ends what the simple settings made.
  function handMade(sample) { if (sample.meta) delete sample.meta.simple; }

  // Copy lane (interaction.md section 2): the lane's value on every frame, and the loop. The clipboard's
  // kind 'lane'; the Lanes view's copies say from: 'lanes' (sound-lanes-model.js laneClip).
  function laneClip(sample, lane) {
    var values = sample.frames.map(function (f) {
      if (lane === 'volume') return f.volume;
      if (lane === 'pitch') return f.pitch;
      if (lane === 'noise') return f.noiseOffset;
      return { tone: !!f.tone, noise: !!f.noise, env: !!f.env };
    });
    return { lane: lane, from: 'draw', values: values, loop: sample.loop };
  }
  // Paste lane: the copied lane in place of the same lane, frame by frame (a shorter sound keeps what fits,
  // a longer one the rest of its own). From the Lanes view only the loudness comes across: both count it 0 to
  // 15 a frame; their pitch and hiss count differently. -> whether anything changed.
  function pasteLane(sample, lane, data) {
    if (!data || data.lane !== lane || !Array.isArray(data.values)) return false;
    if (data.from !== 'draw' && !(data.from === 'lanes' && lane === 'volume')) return false;
    var before = JSON.stringify(sample.frames);
    var n = Math.min(sample.frames.length, data.values.length);
    for (var i = 0; i < n; i++) {
      var f = sample.frames[i], v = data.values[i];
      if (lane === 'mix') { if (v && typeof v === 'object') MIX_ROWS.forEach(function (row) { f[row] = !!v[row]; }); } else if (typeof v === 'number') setFrameValue(f, lane, v);
    }
    if (JSON.stringify(sample.frames) === before) return false;
    handMade(sample);
    return true;
  }

  // A run of the Lanes view's loudness lane pasted here (interaction.md 1.3): only the loudness means the same in
  // both views, so each step becomes a frame like the frame before the place it goes (the first frame at the
  // start; a plain tone frame in a sound with none), with the step's loudness. -> the new frames.
  function framesOfLoudness(sample, at, steps) {
    var like = sample.frames.length ? sample.frames[Math.max(0, Math.min(sample.frames.length, at) - 1)] : null;
    return (steps || []).map(function (st) {
      var f = like ? copy(like) : { tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0 };
      setFrameValue(f, 'volume', st && typeof st.volume === 'number' ? st.volume : 0);
      return f;
    });
  }

  // Draws one bar of a lane. For mix, value is { row, on }. The sample is
  // changed in place. -> whether anything changed.
  function setBar(sample, lane, bar, value) {
    var before = JSON.stringify(sample);
    framesOfBar(sample, bar).forEach(function (i) {
      var f = sample.frames[i];
      if (lane === 'mix') f[value.row] = !!value.on; else setFrameValue(f, lane, value);
    });
    if (JSON.stringify(sample) === before) return false;
    handMade(sample);
    return true;
  }
  // A straight line from bar b0 at v0 to bar b1 at v1 (Shift-drag).
  function setLine(sample, lane, b0, v0, b1, v1) {
    if (b1 < b0) { var tb = b0; b0 = b1; b1 = tb; var tv = v0; v0 = v1; v1 = tv; }
    var changed = false;
    for (var b = b0; b <= b1; b++) {
      var v = b1 === b0 ? v1 : v0 + (v1 - v0) * (b - b0) / (b1 - b0);
      if (setBar(sample, lane, b, v)) changed = true;
    }
    return changed;
  }
  function setLoop(sample, frame) {
    var n = clamp(Math.round(frame), 0, sample.frames.length - 1);
    if (n === sample.loop) return false;
    sample.loop = n; handMade(sample);
    return true;
  }
  // Longer: the last frame repeats; shorter: the end goes and the loop stays inside.
  function setLength(sample, n) {
    n = clamp(Math.round(n), 1, MAX_FRAMES());
    if (n === sample.frames.length) return false;
    while (sample.frames.length < n) sample.frames.push(copy(sample.frames[sample.frames.length - 1]));
    sample.frames.length = n;
    if (sample.loop > n - 1) sample.loop = n - 1;
    handMade(sample);
    return true;
  }
  function setStep(sample, n) {
    n = clamp(Math.round(n), 1, 8);
    if (n === stepOf(sample)) return false;
    sample.meta = sample.meta || {};
    sample.meta.step = n;
    return true;
  }
  // The loudest line is the instrument's base volume; setting it scales every
  // line by it, so the shape stays and a sound is never made silent.
  function baseVolume(sample) {
    return sample.frames.reduce(function (m, f) { return Math.max(m, f.volume); }, 0);
  }
  function setBaseVolume(sample, n) {
    n = clamp(Math.round(n), 1, 15);
    var old = baseVolume(sample);
    if (old === n) return false;
    sample.frames.forEach(function (f) {
      f.volume = old === 0 ? n : f.volume === 0 ? 0 : clamp(Math.round(f.volume * n / old), 1, 15);
    });
    handMade(sample);
    return true;
  }
  // The instrument's own envelope (sample.envelope: { shape, followsNote,
  // period }), which the song plays and exports with each note
  // (sequencer.js). Shown as shape 8 following the note, period 256, until
  // one is set; the period is written only when it is not 256.
  // Picking the shape already chosen removes the envelope: the instrument's
  // notes then start none (its lines on the envelope play one a cell starts).
  function setEnvShape(sample, shape) {
    if (SHAPES.indexOf(shape) === -1) return false;
    if (sample.envelope && sample.envelope.shape === shape) { delete sample.envelope; return true; }
    sample.envelope = ownEnvelope(shape, followsNote(sample), envPeriod(sample));
    return true;
  }
  function ownEnvelope(shape, follows, period) {
    var e = { shape: shape, followsNote: follows };
    if (period !== App.core.INSTRUMENT_ENVELOPE_PERIOD) e.period = period;
    return e;
  }
  // The shape the instrument has chosen, or null when it has no envelope of its own.
  function chosenShape(sample) { return sample.envelope ? sample.envelope.shape : null; }
  function envShape(sample) { return sample.envelope ? sample.envelope.shape : 8; }
  function followsNote(sample) { return !sample.envelope || sample.envelope.followsNote !== false; }
  function envPeriod(sample) {
    return sample.envelope && sample.envelope.period !== undefined ? sample.envelope.period : App.core.INSTRUMENT_ENVELOPE_PERIOD;
  }
  function setFollowsNote(sample, on) {
    if (sample.envelope && followsNote(sample) === !!on) return false;
    sample.envelope = ownEnvelope(envShape(sample), !!on, envPeriod(sample));
    return true;
  }
  // The buzz pitch: the envelope period used when Follows note is off.
  function setEnvPeriod(sample, period) {
    if (typeof period !== 'number' || !isFinite(period) || Math.floor(period) !== period || period < 0 || period > 65535) return false;
    if (envPeriod(sample) === period) return false;
    sample.envelope = ownEnvelope(envShape(sample), followsNote(sample), period);
    return true;
  }
  // After a change: an instrument whose first line has just been put on
  // the envelope, with no envelope of its own, takes the one the Studio
  // shows, so its notes in the song buzz as its Test note does. An
  // instrument that had lines on the envelope already (one read from a PT3
  // file, whose envelope its cells give) is left as it is. before: the
  // instrument before the change. -> whether it was given one.
  function keepEnvelope(sample, before) {
    if (sample.envelope || usesEnvelope(before) || !usesEnvelope(sample)) return false;
    sample.envelope = ownEnvelope(envShape(sample), followsNote(sample), envPeriod(sample));
    return true;
  }
  // Draw a wave (SND-025): the chip's way for the drawing (a way of
  // App.analysis.drawWave) given to the instrument: every line's tone, hiss
  // and envelope as the way plays them, and its envelope shape following
  // the note (the instrument's envelope cannot take a way's ratio: an
  // octave or a fifth way plays its buzz at the note).
  function applyWay(sample, way) {
    var buzz = way.shape !== undefined;
    var tone = !buzz || /\+tone$|^octave$|^fifth$/.test(way.id);
    var hiss = way.cost === 'hiss';
    sample.frames.forEach(function (f) { f.tone = tone; f.noise = hiss; f.env = buzz; });
    if (buzz) sample.envelope = ownEnvelope(way.shape, true, envPeriod(sample));
    else delete sample.envelope;
    return true;
  }

  // Draw a wave's whole drawing given to the instrument (SND-025): one line a frame, as drawn. The loudness, the square's steps,
  // the hiss and the pitch come from the strips; the way's buzz is the envelope. A pitch step is a period offset worked out at
  // `note` (an instrument's pitch is a period, the strips' a number of semitones), so it is exact at that note; a buzz that plays
  // once or slowly is an envelope of its own period (its seconds, at the chip's clock); the ratio (the buzz below the note) and
  // the restart markers have no place in an instrument. draft: App.ui.drawWaveModel's draft. -> true.
  function applyDrawn(sample, draft, note, clock) {
    var M = ui.drawWaveModel, core = App.core;
    var w = M.wayOf(draft), n = draft.frames;
    var buzz = w.shape !== undefined;
    var base = core.periodForFrequency(core.noteToFrequency(note), clock);
    var frames = [];
    for (var i = 0; i < n; i++) {
      var p = 32 - draft.hiss[i];
      var f = {
        tone: !!w.tone && !!draft.square[i] && !w.level ? true : false,
        noise: draft.hiss[i] > 0 && !w.level,
        env: buzz && !w.level,
        volume: buzz && !w.level ? 15 : draft.loud[i],
        pitch: 0, noiseOffset: 0, volumeSlide: 0
      };
      if (f.noise) f.noiseOffset = p >= 16 ? p - 32 : p;
      var semis = draft.pitch[i] || 0;
      if (semis && !w.level) f.pitch = core.periodForFrequency(core.noteToFrequency(note + semis), clock) - base;
      if (w.hiss && !f.noise && !buzz && !w.tone) f.noise = true;
      frames.push(f);
    }
    sample.frames = frames;
    sample.loop = draft.hold ? n - 1 : Math.max(0, Math.min(n - 1, draft.loopFrom || 0));
    if (buzz && !w.level) {
      var seconds = w.once ? draft.seconds : w.slow ? draft.slow / 2 : 0;
      var period = seconds > 0 ? Math.max(1, Math.min(65535, Math.round(seconds * clock / 256))) : envPeriod(sample);
      sample.envelope = ownEnvelope(w.shape, !(w.once || w.slow), period);
    } else delete sample.envelope;
    return true;
  }

  // An instrument's envelope has no ratio, so it cannot hold the octave and
  // fifth ways. -> the best way in a Draw a wave result that it can hold.
  function holdableWay(result) {
    var ways = result.ways || [result.best];
    for (var i = 0; i < ways.length; i++) if (ways[i].id !== 'octave' && ways[i].id !== 'fifth') return ways[i];
    return result.best;
  }

  // Does any line switch the hardware envelope on?
  function usesEnvelope(sample) { return App.core.soundUsesBuzz(sample); }

  // Advanced view: one line's field changed. field: tone, noise, env,
  // volume, pitch, noiseOffset, envOffset, volumeSlide, pitchAccumulates,
  // offsetAccumulates. -> whether anything changed.
  var FLAGS = ['tone', 'noise', 'env', 'pitchAccumulates', 'offsetAccumulates'];
  function setField(sample, index, field, value) {
    var f = sample.frames[index];
    if (!f) return false;
    var v;
    if (FLAGS.indexOf(field) !== -1) v = !!value;
    else if (field === 'volume') v = clamp(Math.round(value), 0, 15);
    else if (field === 'pitch') v = clamp(Math.round(value), -32768, 32767);
    else if (field === 'noiseOffset' || field === 'envOffset') v = clamp(Math.round(value), -16, 15);
    else if (field === 'volumeSlide') v = clamp(Math.round(value), -1, 1);
    else return false;
    if (isNaN(v)) return false;
    if (f[field] === v || (f[field] === undefined && (v === false || v === 0))) return false;
    f[field] = v;
    handMade(sample);
    return true;
  }

  // ---- Simple view: a few settings that compile to the lanes
  var SIMPLE_DEFAULTS = { loudness: 15, attack: 0, fade: 3, hiss: 0, wobble: 0, length: 16 };
  var SIMPLE_RANGE = { loudness: [1, 15], attack: [0, 8], fade: [0, 8], hiss: [0, 8], wobble: [0, 4], length: [4, 32] };
  function simpleOf(sample) {
    var s = sample.meta && sample.meta.simple;
    var out = {};
    Object.keys(SIMPLE_DEFAULTS).forEach(function (k) { out[k] = s && typeof s[k] === 'number' ? s[k] : SIMPLE_DEFAULTS[k]; });
    return out;
  }
  // Frames from the settings: attack frames up to the loudness, then a fall
  // of one level every `fade` frames (0: held) down to a held tail, noise for
  // the first `hiss` frames, and a wobble of the pitch of +/- `wobble`
  // periods once the note has started.
  function compileSimple(s) {
    var frames = [];
    for (var i = 0; i < s.length; i++) {
      var v = s.loudness;
      if (i < s.attack) v = Math.max(1, Math.round(s.loudness * (i + 1) / (s.attack + 1)));
      else if (s.fade > 0) v = Math.max(s.loudness > 0 ? 1 : 0, s.loudness - Math.floor((i - s.attack) / s.fade));
      var cycle = [0, 1, 0, -1][i % 4] * s.wobble;
      frames.push({ tone: true, noise: i < s.hiss, env: false, volume: v, pitch: i >= s.attack ? cycle : 0, noiseOffset: i < s.hiss ? 2 : 0, volumeSlide: 0 });
    }
    return frames;
  }
  // Sets one simple setting and rewrites the lanes from all of them.
  function setSimple(sample, key, value) {
    if (!SIMPLE_RANGE[key]) return false;
    var s = simpleOf(sample);
    var v = clamp(Math.round(value), SIMPLE_RANGE[key][0], SIMPLE_RANGE[key][1]);
    if (sample.meta && sample.meta.simple && s[key] === v) return false;
    s[key] = v;
    sample.frames = compileSimple(s);
    sample.loop = sample.frames.length - 1;
    sample.meta = sample.meta || {};
    sample.meta.simple = s;
    return true;
  }

  // ---- where an instrument is used
  // -> { patterns: [pattern numbers], channels: [channel numbers] } where a
  // note takes the instrument (a cell that names it).
  function usedIn(song, index) {
    var patterns = [], channels = [];
    song.patterns.forEach(function (p, pi) {
      App.core.positionCells(p).forEach(function (list, ci) {
        for (var r = 0; r < list.length; r++) {
          if (list[r] && list[r].sample === index) {
            if (patterns.indexOf(pi) === -1) patterns.push(pi);
            if (channels.indexOf(ci) === -1) channels.push(ci);
            break;
          }
        }
      });
    });
    return { patterns: patterns, channels: channels.sort(function (a, b) { return a - b; }) };
  }

  // ---- the Test button
  // The cell the Test button plays: the note with this instrument, and the
  // hardware envelope when any line uses it, in the shape chosen, tuned to
  // the note if Follows note is on.
  function testCell(song, sample, index, note) {
    var cell = { note: note, sample: index, volume: 15 };
    // The instrument's own envelope, worked out as the song's notes have it;
    // an instrument without one starts none, as its notes in the song do not.
    var own = App.core.instrumentEnvelopeOf({ samples: [sample] }, 0, note, App.core.songPeriodLookup(song));
    if (own) cell.envelope = own;
    return cell;
  }

  // ---- naming and numbering as the lists show them
  function numberOf(index) { var s = (index + 1).toString(16).toUpperCase(); return s.length < 2 ? '0' + s : s; }

  ui.instrumentModel = {
    LANES: LANES, RANGE: RANGE, MIX_ROWS: MIX_ROWS, SHAPES: SHAPES, shapeName: shapeName, SHAPE_PATH: SHAPE_PATH, SIMPLE_RANGE: SIMPLE_RANGE, SIMPLE_DEFAULTS: SIMPLE_DEFAULTS,
    maxFrames: MAX_FRAMES, stepOf: stepOf, barCount: barCount, framesOfBar: framesOfBar, valueAt: valueAt,
    setBar: setBar, setLine: setLine, laneClip: laneClip, pasteLane: pasteLane, framesOfLoudness: framesOfLoudness, setLoop: setLoop, setLength: setLength, setStep: setStep,
    baseVolume: baseVolume, setBaseVolume: setBaseVolume,
    applyWay: applyWay, applyDrawn: applyDrawn, holdableWay: holdableWay, envShape: envShape, chosenShape: chosenShape, setEnvShape: setEnvShape, followsNote: followsNote, setFollowsNote: setFollowsNote,
    envPeriod: envPeriod, setEnvPeriod: setEnvPeriod, keepEnvelope: keepEnvelope, usesEnvelope: usesEnvelope,
    setField: setField, simpleOf: simpleOf, compileSimple: compileSimple, setSimple: setSimple,
    usedIn: usedIn, testCell: testCell, numberOf: numberOf
  };
})();
