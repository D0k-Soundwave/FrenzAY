// SPDX-License-Identifier: GPL-3.0-or-later
// PT3 for every song that fits it cleanly (EXP-012, roadmap M5.10): the
// fitter, and the exact check that decides whether .pt3 is offered. The
// method is ADR-0016.
//
// The target is the song's register frames as the app plays them: the
// whole-song planner's frames for a block with parts, the sequencer's for a
// block of cells. The fitter writes them as PT3 notes, samples and
// ornaments. A note starts on a line; its sample holds, frame by frame,
// everything its channel does until the next note on that channel, as
// offsets from the note (volume, tone, noise, mixer, the period's
// difference from the note table, the envelope's), and its ornament holds
// the whole semitones the pitch moves by. The written file is read back by
// our own reader, played by our own sequencer and compared with the target
// frame by frame. A file is given only when every frame is the same, apart
// from PT3's own tuning: the round trip of specification section 10 lets a
// tone period differ by no more than section 16.1's leftover error, which
// the export reports (D0k, 25 November 2026). No file is ever
// approximated. Otherwise the song is refused, with each
// reason PT3 cannot play it (help text section AC), and the Spectrum files
// with our own player carry it instead.
//
// Written from docs/specs/pt3-spec.md and from the app's own sequencer and
// planner, and from nothing else. No tracker or player code was read.
//
//   formats.fitPT3(song)                  -> { ok: true, bytes, files, warnings, notes, report }
//                                            or { ok: false, error, reasons, notes, report }
//   formats.fitPT3Steps(song, options)    -> the same fit in steps (a generator; its return value is the result)
//   formats.fitFramesPT3(frames, options) -> the same, for register frames alone
//   formats.comparePT3Frames(target, got) -> { total, exact, flags }
//
// Pure: no page, no sound output. Loaded on first use, after pt3.js.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var formats = App.formats = App.formats || {};
  var core = App.core;

  var LIMIT = core.PT3_LIMITS;
  var SAMPLES = LIMIT.samples;               // 31
  var ORNAMENTS = LIMIT.ornaments - 1;       // 15, besides the empty ornament 0
  var LINES = LIMIT.sampleLength;            // 64 lines in a sample
  var STEPS = LIMIT.ornamentLength;          // 64 steps in an ornament
  var ROWS = LIMIT.rows;                     // 100 lines in a pattern
  var MAX_BYTES = 65535;                     // pointers are 16 bits (specification section 10)
  var FIRST_NOTE = 24;                       // PT3 note 0 is the app's note 24 (section 14)
  var NOTES = 96;
  var NO_SHAPE = 0xff;
  // The note written for a sound with no tone (a hi-hat): its period is
  // never heard, so any note would do; C-4 reads naturally in a tracker.
  var TONELESS_NOTE = 36;

  // The features the scene's PT3 files use that the fitter writes wherever
  // they give our frames exactly (ADR-0033, ADR-0034; in the order of the scene's use,
  // format audit of 8 December 2026 [M]). Each is tried only where the
  // frames come out the same; the file is checked frame for frame as
  // always. All on unless the caller switches one off (options.features).
  //   volume         channel volume (C1-CF): a note's level in the pattern,
  //                  so one sample serves several levels
  //   slide          tone slide (effect 1) for a pitch that moves by the
  //                  same step at the same pace
  //   portamento     glide from the note before to this one (effect 2)
  //   volumeSlide    sample lines that step the volume up or down
  //   toneAcc        sample tone offsets that accumulate
  //   offsetAcc      sample noise offsets that accumulate
  //   noiseBase      the base noise period set in the pattern (20-3F)
  //   envelopeSlide  envelope slide (effect 8)
  //   onOff          on/off (effect 5) for a note gated on and off
  //   position       sample and ornament positions (effects 3 and 4) for a
  //                  note whose sound or chord pattern starts later
  //                  (soundFrom, patternFrom: the song's own, as hints)
  //   oneEffect      at most one effect on a line where it can be helped
  //                  (the speed effect moved to another channel)
  var FEATURES = ['volume', 'slide', 'portamento', 'volumeSlide', 'toneAcc', 'offsetAcc', 'noiseBase', 'envelopeSlide', 'onOff', 'position', 'oneEffect'];
  function featuresOf(given) {
    var out = {};
    FEATURES.forEach(function (k) { out[k] = !(given && given[k] === false); });
    return out;
  }
  var NO_FEATURES = {};
  FEATURES.forEach(function (k) { NO_FEATURES[k] = false; });

  // ---------------------------------------------------------------- registers

  var toneOf = function (r, c) { return (r[2 * c] | (r[2 * c + 1] << 8)) & 0xfff; };
  var envOf = function (r) { return (r[11] | (r[12] << 8)) & 0xffff; };
  var levelOf = function (r, c) { return r[8 + c] & 0x0f; };
  var envFlagOf = function (r, c) { return (r[8 + c] & 0x10) !== 0; };
  var audibleOf = function (r, c) { return envFlagOf(r, c) || levelOf(r, c) > 0; };
  var toneOnOf = function (r, c) { return (r[7] & (1 << c)) === 0; };
  var noiseOnOf = function (r, c) { return (r[7] & (8 << c)) === 0; };
  // Envelope shapes that are the same on the chip: 0 to 3 play as 9, 4 to 7 as 15.
  var sameShape = function (s) { return s === NO_SHAPE ? NO_SHAPE : (s < 4 ? 9 : (s < 8 ? 15 : s)); };
  // The shape a cell can hold (1 to 14): 15 is written as 4, its twin.
  var cellShape = function (s) { var x = sameShape(s); return x === 15 ? 4 : x; };

  // ---------------------------------------------------------------- the judge

  // Compares register frames with the target, frame by frame. A frame is
  // the same when everything the chip can be heard to do is the same:
  //   - each channel silent in both (volume 0, no envelope), or else the
  //     same volume or envelope use, the same tone and noise switches, the
  //     same tone period where the tone is on;
  //   - the same noise period where a channel sounds with noise;
  //   - where a channel sounds with the envelope: the same envelope period,
  //     and the envelope started on the same frame with the same shape (a
  //     start written on one side only puts the two out of step until both
  //     start it again).
  // What is left out cannot be heard: a silent channel's period and
  // switches, a period while its tone is off, the noise period while no
  // channel sounds with noise.
  // The one difference allowed is PT3's own tuning (specification section
  // 10's round trip): a tone period may differ from the app's by no more
  // than `allowed` cents, the leftover error of section 16.1 that the
  // export reports. 0 (or none given) asks for every period exact.
  // -> { total, exact, flags (1 for a frame that is the same), cents (the
  //    largest difference in pitch among the frames that are the same),
  //    centsTotal (every such difference added up, channel by channel) }
  function compareFrames(target, got, allowed) {
    var total = target.length;
    var flags = new Uint8Array(total);
    var inStep = true;
    var exact = 0;
    var room = allowed > 0 ? allowed + 1e-9 : 0;
    var largest = 0;
    var sum = 0;
    for (var f = 0; f < total; f++) {
      var a = target[f];
      var b = got[f];
      if (!b) continue;
      var sa = sameShape(a[13]);
      var sb = sameShape(b[13]);
      var ea = envOf(a);
      var eb = envOf(b);
      if (sa !== sb) inStep = false;
      else if (sa !== NO_SHAPE) inStep = ea === eb;
      else if (ea !== eb) inStep = false;
      var ok = true;
      var envUsed = false;
      var noiseUsed = false;
      var apart = 0;
      var added = 0;
      for (var c = 0; c < 3 && ok; c++) {
        var A = audibleOf(a, c);
        var B = audibleOf(b, c);
        if (!A && !B) continue;
        if (A !== B || envFlagOf(a, c) !== envFlagOf(b, c) || toneOnOf(a, c) !== toneOnOf(b, c) || noiseOnOf(a, c) !== noiseOnOf(b, c)) ok = false;
        else if (!envFlagOf(a, c) && levelOf(a, c) !== levelOf(b, c)) ok = false;
        else if (toneOnOf(a, c) && toneOf(a, c) !== toneOf(b, c)) {
          var d = centsApart(toneOf(a, c), toneOf(b, c));
          if (d > room) ok = false;
          else {
            added += d;
            if (d > apart) apart = d;
          }
        }
        if (envFlagOf(a, c)) envUsed = true;
        if (noiseOnOf(a, c)) noiseUsed = true;
      }
      if (ok && noiseUsed && (a[6] & 0x1f) !== (b[6] & 0x1f)) ok = false;
      if (ok && envUsed && (ea !== eb || !inStep)) ok = false;
      if (ok) { flags[f] = 1; exact++; sum += added; if (apart > largest) largest = apart; }
    }
    return { total: total, exact: exact, flags: flags, cents: largest, centsTotal: sum };
  }

  // ---------------------------------------------------------------- the target

  // The song's frames for a PT3 player: the first chip, played once (and
  // its loop a second time where the loop carries sound over:
  // core.sequenceSong), where each row starts and where each pattern
  // starts, and which part sounds on each channel in each frame (from the
  // planner, for naming parts in the reasons; blocks of cells have none).
  // -> { frames, rowStarts, slotStarts, loopFrame, lanes }
  function songTarget(song) {
    var played = core.sequenceSong(song);
    // PT3 holds one chip (formats.holds.pt3 refuses more).
    var frames = core.songChips.framesOf(played, 0);
    var rowStarts = [];
    var slotStarts = [];
    played.rows.forEach(function (row, i) {
      var prev = played.rows[i - 1];
      if (!prev || row.row === 0 || row.position !== prev.position) slotStarts.push(row.frame);
      rowStarts.push(row.frame);
    });
    var lanes = null;
    var hints = {};
    if (App.allocator && App.allocator.plan && song.patterns.some(core.hasPartNotes)) {
      lanes = new Array(frames.length);
      var i = 0;
      while (i < played.rows.length) {
        var first = played.rows[i];
        var n = 1;
        while (i + n < played.rows.length && played.rows[i + n].position === first.position && played.rows[i + n].row !== 0) n++;
        var pattern = song.patterns[first.pattern];
        if (core.hasPartNotes(pattern)) {
          var end = i + n < played.rows.length ? played.rows[i + n].frame : frames.length;
          var speed = Math.max(1, Math.round((end - first.frame) / pattern.rows));
          var input = core.blockPlan(song, first.pattern, speed);
          var planned = App.allocator.plan(input).lanes;
          for (var g = 0; g < planned.length && first.frame + g < frames.length; g++) lanes[first.frame + g] = planned[g];
          glideHints(input, planned, first.frame, hints);
        }
        i += n;
      }
    }
    return { frames: frames, rowStarts: rowStarts, slotStarts: slotStarts, loopFrame: played.loopFrame, lanes: lanes, hints: hints, heard: played };
  }
  // The song's own glides (SND-028): each Tune or Bass note of a block that
  // carries a portamento, by the frame it starts on and the channel the
  // planner puts it on, 'frame:channel' -> { delay, step, note }, so the
  // fit writes it as effect 2 with the note's own delay and step where the
  // frames stay exact (glideOf).
  function glideHints(input, lanes, at, hints) {
    ['tune', 'bass'].forEach(function (role) {
      var p = input.parts[role];
      if (!p) return;
      p.notes.forEach(function (n) {
        if (!n.portamento || n.on >= lanes.length || !lanes[n.on]) return;
        for (var c = 0; c < 3; c++) {
          var l = lanes[n.on][c];
          if (l && l.split('+').indexOf(role) !== -1) hints[(at + n.on) + ':' + c] = { delay: n.portamento.delay, step: n.portamento.step, note: n.note };
        }
      });
    });
    // A note whose sound or chord pattern starts later (SND-028, job 4):
    // 'pos:frame:channel' -> { soundFrom, patternFrom }, so the fit writes
    // effects 3 and 4 with the note's own values (positioned).
    ['tune', 'bass', 'chords'].forEach(function (role) {
      var p = input.parts[role];
      if (!p) return;
      (role === 'chords' ? p.chords : p.notes).forEach(function (n) {
        if (!(n.soundFrom || n.patternFrom) || n.on >= lanes.length || !lanes[n.on]) return;
        for (var c = 0; c < 3; c++) {
          var l = lanes[n.on][c];
          if (l && l.split('+').indexOf(role) !== -1) hints['pos:' + (at + n.on) + ':' + c] = { soundFrom: n.soundFrom || 0, patternFrom: n.patternFrom || 0 };
        }
      });
    });
  }

  // ---------------------------------------------------------------- the tuning

  // The note table the file names (specification 16.1, as the present
  // exporter): a song still in the note table of the PT3 it came from keeps
  // that table and version, and every period must then be exact; any other
  // is written in the table and set (3.6 the newer, 3.3 the older) whose
  // notes, moved by a whole number of semitones (`shift`), leave the
  // smallest largest distance from the app's pitches for the notes the
  // frames play (D0k, 8 December 2026). The app's note m is then the table's entry
  // m + shift - 24, and its pitch may differ from the app's by the leftover
  // error of section 16.1 (`allowed`, in cents), which the export reports:
  // the round trip of specification section 10 (D0k, 25 November 2026).
  // `app` holds the app's period for each note from core.NOTE_MIN, so a
  // frame's distance from its own note is kept as the sample's offset.
  //   -> { table, version, periods, shift (null: no note moved), app, allowed, chosen }
  function tuningOf(song, frames, clock) {
    var t = song && song.tuning;
    var src = t && t.kind === 'table' ? t.source : null;
    if (src && src.format === 'pt3' && src.table >= 0 && src.table <= 3 && src.version === Math.floor(src.version) &&
        src.version >= 0 && src.version <= 9 && sameList(t.periods, formats.pt3NoteTable(src.table, src.version).periods)) {
      return { table: src.table, version: src.version, periods: t.periods.slice(), shift: null, app: null, allowed: 0, chosen: null };
    }
    var period = song ? core.songPeriodLookup(song) : function (n) { return core.periodForFrequency(core.noteToFrequency(n), clock); };
    var app = [];
    for (var n = core.NOTE_MIN; n <= core.NOTE_MAX; n++) app.push(period(n));
    var seen = {};
    var notes = [];
    // The notes a channel holds for 2 frames or more in a row: only these
    // count towards the tuning warning, not a one-frame pitch kick (D0k,
    // 8 December 2026; pt3-spec.md 16.4 step 3).
    var held = [];
    var last = [null, null, null];
    frames.forEach(function (r) {
      for (var c = 0; c < 3; c++) {
        if (!audibleOf(r, c) || !toneOnOf(r, c)) { last[c] = null; continue; }
        var m = core.NOTE_MIN + nearest(app, toneOf(r, c));
        if (!seen[m]) { seen[m] = true; notes.push(m); }
        if (m === last[c] && held.indexOf(m) < 0) held.push(m);
        last[c] = m;
      }
    });
    var best = formats.pt3ChooseTable(notes, period, undefined, held);
    var table = best ? best.table : 1;
    var version = best ? best.version : 6;
    return {
      table: table, version: version, periods: formats.pt3NoteTable(table, version).periods,
      shift: best ? best.shift : null, app: app, allowed: best ? best.largestCents : 0, chosen: best
    };
  }
  // A tone period's distance from another, in cents, either way.
  var centsApart = function (a, b) { return a > 0 && b > 0 ? Math.abs(1200 * Math.log(a / b) / Math.LN2) : (a === b ? 0 : Infinity); };
  function sameList(a, b) {
    if (!a || !b || a.length !== b.length) return false;
    for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  }
  // The index of the period in a falling list nearest in pitch to p.
  function nearest(list, p) {
    if (p <= 0) return list.length - 1;
    var lo = 0;
    var hi = list.length - 1;
    if (p >= list[0]) return 0;
    if (p <= list[hi]) return hi;
    while (hi - lo > 1) {
      var mid = (lo + hi) >> 1;
      if (list[mid] >= p) lo = mid; else hi = mid;
    }
    // list[lo] >= p > list[hi]: the nearer in cents; a tie to the lower note.
    return Math.log(list[lo] / p) <= Math.log(p / list[hi]) ? lo : hi;
  }

  // ---------------------------------------------------------------- the fitter

  // The steps of ADR-0016, in order. None changes a frame.
  //   1. lines and patterns: the song's rows and speeds, its patterns as PT3
  //      patterns (at most 100 lines each)
  //   2. envelope starts: written on the line they fall on; one that falls
  //      between lines cannot be written (a reason)
  //   3. notes: where each channel's notes start (two ways for each channel;
  //      of the eight ways for the three, the one better() prefers is kept:
  //      the closest sound, then the notes in the fewest lines, then the
  //      most kinds of scene feature, then the smallest)
  //   4. samples and ornaments: each note's frames as offsets, stored once;
  //      a note longer than a sample starts again on a line; a sound that
  //      repeats is a loop; ornaments over 15 are folded into their samples
  //   5. limits: more than 31 samples, a single line longer than a sample,
  //      more than 85 patterns, 255 positions or 65,535 bytes: reasons
  //   6. the check: the file read back, played and compared; it is given
  //      only when every frame is the same
  // In steps (a generator: one step for each placement tried), so the
  // export dialog can run the fit in slices with the page painted between
  // them (D0k, 9 December 2026); finish() runs a fit's steps at once.
  function* fitTargetSteps(target, opts) {
    var best = null;
    for (var mask = 0; mask < 8; mask++) {
      var way = [0, 1, 2].map(function (c) { return mask & (1 << c) ? 'lines' : 'notes'; });
      var made = attempt(target, opts, way);
      if (better(made, best)) best = made;
      yield;
    }
    return best;
  }
  function finish(steps) {
    var r = steps.next();
    while (!r.done) r = steps.next();
    return r.value;
  }

  // Which of two fits is kept (D0k, 8 December 2026, 23:44; ADR-0034):
  //   1. one that fits over one that does not;
  //   2. the closest sound: the smaller largest difference in pitch from
  //      the app's frames, then the smaller sum of them (every fit is
  //      exact apart from PT3's own tuning, which the export reports);
  //   3. the scene's way, judged per note (pt3-spec.md 16.4 step 9, D0k,
  //      9 December 2026): a note held by one effect or one sample feature
  //      beats the same frames spelt line by line, so the fewer pattern
  //      lines as played that start a note or carry a sound effect
  //      (`starts`) win;
  //   4. then the most kinds of the scene's features written (FEATURES,
  //      oneEffect not counted: it is a way of placing, not a feature of
  //      the file);
  //   5. the smaller file (smallest is XAY's job, EXP-008).
  // Between two that do not fit, the one with fewer samples (its reasons
  // are the nearer). On a full tie the one met first is kept.
  var CENTS_SAME = 1e-6;
  function featureCount(m) { return (m.written || []).length; }
  function better(a, b) {
    if (!b) return true;
    if (!!a.fits !== !!b.fits) return !!a.fits;
    // Nearest fits (pt3-spec.md 16.4 step 9): one written over one that is
    // not; then the more frames exact, the fewer volume steps and the
    // fewer cents away, then the smaller file.
    if (!a.fits && !!a.near !== !!b.near) return !!a.near;
    if (!a.fits && a.near) {
      if (a.exact !== b.exact) return a.exact > b.exact;
      if (a.nearest.levels !== b.nearest.levels) return a.nearest.levels < b.nearest.levels;
      if (Math.abs(a.nearest.cents - b.nearest.cents) > CENTS_SAME) return a.nearest.cents < b.nearest.cents;
      return a.bytes.length < b.bytes.length;
    }
    if (!a.fits) return a.samples < b.samples;
    var ca = a.cents || 0;
    var cb = b.cents || 0;
    if (Math.abs(ca - cb) > CENTS_SAME) return ca < cb;
    var ta = a.centsTotal || 0;
    var tb = b.centsTotal || 0;
    if (Math.abs(ta - tb) > CENTS_SAME) return ta < tb;
    if ((a.starts || 0) !== (b.starts || 0)) return (a.starts || 0) < (b.starts || 0);
    if (featureCount(a) !== featureCount(b)) return featureCount(a) > featureCount(b);
    return a.bytes.length < b.bytes.length;
  }

  // One way of placing the notes. -> { fits, bytes, reasons, samples, ... }
  function attempt(target, opts, way) {
    var features = opts.features || NO_FEATURES;
    var tl = timeline(target);
    var env = envelopes(tl, features);
    var notes = noteStarts(tl, env, way, features.glideStarts && (features.slide || features.portamento));
    var store = soundsOf(tl, env, notes, opts.tuning, opts.volume, features, opts.tuning.version, opts.encoded);
    if (features.position) { positioned(store, 'sample', store.samples); positioned(store, 'ornament', store.ornaments); }
    shareExactly(store, 'ornament', store.ornaments, function (n) { return (n.ornamentFrom || 0) + n.steps.length; });
    var folded = foldOrnaments(store);
    shareExactly(store, 'sample', store.samples, function (n) { return (n.sampleFrom || 0) + n.to - n.from; });
    if (features.volume) shareByVolume(store);
    var samples = Object.keys(usage(store, 'sample')).length;
    var tails = 0;
    if (samples > SAMPLES && opts.tails !== false) {
      tails = shareTails(store);
      samples = Object.keys(usage(store, 'sample')).length;
    }
    // A tone locked under the buzz, its offset each note's own: such
    // samples kept together (packBuzzTones).
    var packed = 0;
    if (samples > SAMPLES) {
      packed = packBuzzTones(store);
      samples = Object.keys(usage(store, 'sample')).length;
    }
    // Still more than 31, where the exact search without it found no file:
    // any short samples kept together (packShort, orNearest).
    if (samples > SAMPLES && opts.widePacking) {
      packed += packShort(store);
      samples = Object.keys(usage(store, 'sample')).length;
    }
    // The nearest (opts.nearest): the closest samples merged until 31 fit.
    var merged = 0;
    if (samples > SAMPLES && opts.nearest) {
      merged = mergeNearest(store);
      samples = Object.keys(usage(store, 'sample')).length;
    }
    var file = fileOf(tl, env, store, notes, opts);
    var reasons = [];
    // Written as near as PT3 can in the nearest: an envelope start between
    // lines, or a line longer than a sample, is measured, not refused.
    if (!opts.nearest) {
      betweenLines(env.between, target.lanes).forEach(function (r) { reasons.push(r); });
      if (store.tooLong) reasons.push({ id: 'reason.sample-length', values: { n: store.tooLong, max: LINES } });
    }
    if (samples > SAMPLES) reasons.push({ id: 'reason.samples', values: { n: samples, max: SAMPLES } });
    var patterns = file.song.patterns.length;
    var positions = file.song.positions.length;
    if (patterns > LIMIT.patterns) reasons.push({ id: 'reason.length', values: { n: patterns, max: LIMIT.patterns } });
    else if (positions > LIMIT.positions) reasons.push({ id: 'reason.length', values: { n: positions, max: LIMIT.positions } });
    var out = { way: way, samples: samples, ornaments: file.song.ornaments.length - 1, folded: folded, patterns: patterns, positions: positions,
      tails: tails, packed: packed, merged: merged, splits: !!(target.splits && target.splits.length), written: writtenFeatures(file.song, store), starts: startsPlayed(file.song) };
    if (reasons.length) { out.fits = false; out.reasons = reasons; return out; }
    var written = formats.pt3WriteSong(file.song, opts.tuning.table, opts.tuning.version, opts.share !== false);
    if (written.bytes.length > MAX_BYTES) {
      out.fits = false;
      out.reasons = [{ id: 'reason.length', values: { n: written.bytes.length, max: MAX_BYTES, bytes: true } }];
      return out;
    }
    // The check: read back, played, compared.
    var back = formats.importPT3(written.bytes);
    var got = back.ok && !back.report.warnings.length ? core.sequenceSong(back.song).frames : [];
    var cmp = compareFrames(target.frames, got, opts.tuning.allowed);
    out.frames = cmp.total;
    out.exact = cmp.exact;
    out.cents = cmp.cents;
    out.centsTotal = cmp.centsTotal;
    if (cmp.exact !== cmp.total) {
      out.fits = false;
      out.reasons = differing(cmp.flags, target);
      // The nearest: written all the same where it reads back, with the
      // largest difference measured.
      if (opts.nearest && got.length) {
        out.near = true;
        out.nearest = nearness(target.frames, got);
        out.bytes = written.bytes;
        out.notes = written.notes;
        out.warnings = written.warnings;
      }
      return out;
    }
    out.fits = true;
    out.bytes = written.bytes;
    out.notes = written.notes;
    out.warnings = written.warnings;
    return out;
  }

  // The features of FEATURES a file's song writes, in FEATURES' order
  // (oneEffect is a way of placing, not a feature of the file).
  function writtenFeatures(song, store) {
    var has = {};
    // The song's own positions (not those shareTails finds for room).
    if (store && store.notes.some(function (n) { return (n.soundFrom && n.sampleFrom === n.soundFrom) || (n.patternFrom && n.ornamentFrom); })) has.position = true;
    var played = {};
    song.positions.forEach(function (p) { played[p] = true; });
    song.patterns.forEach(function (pattern, pi) {
      if (!played[pi]) return;
      pattern.channels.forEach(function (list) {
        list.forEach(function (cell) {
          if (!cell) return;
          if (cell.volume !== undefined) has.volume = true;
          if (cell.noise !== undefined) has.noiseBase = true;
          (cell.effects || []).forEach(function (fx) {
            if (fx.type === 'slide') has.slide = true;
            else if (fx.type === 'portamento') has.portamento = true;
            else if (fx.type === 'envelopeSlide') has.envelopeSlide = true;
            else if (fx.type === 'onOff') has.onOff = true;
          });
        });
      });
    });
    song.samples.forEach(function (s) {
      s.frames.forEach(function (l) {
        if (l.volumeSlide) has.volumeSlide = true;
        if (l.pitchAccumulates) has.toneAcc = true;
        if (l.offsetAccumulates) has.offsetAcc = true;
      });
    });
    return FEATURES.filter(function (k) { return has[k]; });
  }

  // The pattern lines that spell a file's notes, as its positions play
  // them: each line of a channel that starts a note (not a note-off) or
  // carries a sound effect (the speed effect, which times the lines, not
  // counted), counted each time its pattern is played. The fewer, the
  // more of each note is held by one effect or by its sample, rather than
  // spelt again line by line (pt3-spec.md 16.4 step 9).
  function startsPlayed(song) {
    var n = 0;
    song.positions.forEach(function (p) {
      var pattern = song.patterns[p];
      if (!pattern) return;
      pattern.channels.forEach(function (list) {
        list.forEach(function (cell) {
          if (!cell) return;
          if (typeof cell.note === 'number' || (cell.effects || []).some(function (fx) { return fx.type !== 'speed'; })) n++;
        });
      });
    });
    return n;
  }

  // ---- step 1: lines and patterns

  // The rows as lines of the PT3 file: where each starts and how long it
  // lasts; the slots (one position each), at most 100 lines long.
  function timeline(target) {
    var frames = target.frames;
    var starts = target.rowStarts.length ? target.rowStarts : [0];
    // Lines split inside the song's rows (`splits`, frames): each part a
    // line of its own, its length set by PT3's speed effect.
    if (target.splits && target.splits.length) {
      var all = {};
      starts.concat(target.splits).forEach(function (f) { if (f >= 0 && f < frames.length) all[f] = true; });
      all[starts[0]] = true;
      starts = Object.keys(all).map(Number).sort(function (a, b) { return a - b; }).filter(function (f) { return f >= starts[0]; });
    }
    var slotSet = {};
    target.slotStarts.forEach(function (f) { slotSet[f] = true; });
    var rows = starts.map(function (f, i) {
      var end = i + 1 < starts.length ? starts[i + 1] : frames.length;
      return { frame: f, frames: end - f };
    });
    var slots = [];
    rows.forEach(function (row, i) {
      var cur = slots[slots.length - 1];
      if (!cur || slotSet[row.frame] || cur.rows.length >= ROWS) {
        cur = { index: slots.length, rows: [], frame: row.frame };
        slots.push(cur);
      }
      row.slot = cur.index;
      row.index = i;
      cur.rows.push(row);
    });
    var loopSlot = 0;
    slots.forEach(function (s) { if (s.frame <= target.loopFrame) loopSlot = s.index; });
    var rowAt = new Int32Array(frames.length);
    rows.forEach(function (row) { for (var f = row.frame; f < row.frame + row.frames; f++) rowAt[f] = row.index; });
    return { frames: frames, rows: rows, slots: slots, loopSlot: loopSlot, rowAt: rowAt, hints: target.hints || {} };
  }

  // ---- step 2: envelope starts

  // Where the file starts the envelope: on the line where the target writes
  // a start on the line's first frame. A start written between lines
  // cannot be placed and is listed (`between`), as is a channel that sounds
  // with the envelope before any start has been written on it. A channel
  // uses the envelope only after a start written on it, so each start is
  // written on every channel that will use the envelope and has not yet
  // been given it (one frame, one start, however many channels).
  // base[f]: the period of the last start.
  // -> { at: { frame: { shape, period, channels } }, base, between: [{ frame, channel }] }
  function envelopes(tl, features) {
    var frames = tl.frames;
    var at = {};
    var between = [];
    for (var f = 0; f < frames.length; f++) {
      var s = frames[f][13];
      if (s === NO_SHAPE) continue;
      if (tl.rows[tl.rowAt[f]].frame !== f) { between.push({ frame: f, channel: envChannelAt(frames, f) }); continue; }
      at[f] = { shape: cellShape(s), period: envOf(frames[f]), channels: [] };
    }
    var on = [false, false, false];
    tl.rows.forEach(function (row) {
      var start = at[row.frame];
      for (var c = 0; c < 3; c++) {
        if (on[c]) continue;
        var first = -1;
        for (var g = row.frame; g < row.frame + row.frames && first < 0; g++) if (envFlagOf(frames[g], c) && audibleOf(frames[g], c)) first = g;
        if (start && (first >= 0 || usesLater(tl, c, row))) { start.channels.push(c); on[c] = true; }
        else if (first >= 0) {
          // Unless that is a start between lines already listed.
          if (!between.some(function (x) { return x.frame === first; })) between.push({ frame: first, channel: c });
          on[c] = true;
        }
      }
      // A start every channel already has the envelope for is written on
      // the channel that uses it in that line (else A): a start is a
      // command on a channel.
      if (start && !start.channels.length) start.channels.push(envChannel(tl, row));
    });
    var base = new Int32Array(frames.length);
    var e = 0;
    for (f = 0; f < frames.length; f++) { if (at[f]) e = at[f].period; base[f] = e; }
    if (features && features.envelopeSlide) envelopeSlides(tl, at, base);
    return { at: at, base: base, between: between };
  }
  // Envelope slide (feature `envelopeSlide`, effect 8): where the envelope
  // period heard after a start moves by the same step every `delay` frames
  // (at least two steps) until the next start, the start carries the slide
  // and base[] follows it, so sample lines hold no envelope offset for it.
  // Only where the next start is in the same pattern or begins the next:
  // the slide runs on until a start stops it, and a pattern must not
  // depend on the one before.
  function envelopeSlides(tl, at, base) {
    var frames = tl.frames;
    var starts = Object.keys(at).map(Number).sort(function (a, b) { return a - b; });
    starts.forEach(function (f0, k) {
      var f1 = starts[k + 1];
      if (f1 === undefined) return;
      var slot = tl.slots[tl.rows[tl.rowAt[f0]].slot];
      var next = tl.slots[slot.index + 1];
      if (f1 > (next ? next.frame : frames.length)) return;
      var heard = [];
      for (var g = f0; g < f1; g++) {
        for (var c = 0; c < 3; c++) {
          if (envFlagOf(frames[g], c) && audibleOf(frames[g], c)) { heard.push({ i: g - f0, d: envOf(frames[g]) - at[f0].period }); break; }
        }
      }
      if (heard.length < 3 || heard.every(function (h) { return h.d === 0; })) return;
      for (var d = 1; d <= Math.min(32, f1 - f0); d++) {
        var u = null;
        for (var j = 0; j < heard.length && !u; j++) if (Math.floor(heard[j].i / d) > 0) u = heard[j];
        if (!u) return;
        var step = u.d / Math.floor(u.i / d);
        if (step === 0 || step !== Math.floor(step) || Math.abs(step) > 0x7fff) continue;
        var amounts = {};
        var fits = heard.every(function (h) { amounts[Math.floor(h.i / d)] = true; return h.d === Math.floor(h.i / d) * step; });
        if (!fits || Object.keys(amounts).length < 3) continue;
        at[f0].slide = { type: 'envelopeSlide', delay: d, step: step };
        for (g = f0; g < f1; g++) base[g] += Math.floor((g - f0) / d) * step;
        return;
      }
    });
  }
  function usesLater(tl, c, row) {
    var frames = tl.frames;
    for (var g = row.frame; g < frames.length; g++) if (envFlagOf(frames[g], c) && audibleOf(frames[g], c)) return true;
    return false;
  }
  function envChannel(tl, row) {
    for (var g = row.frame; g < row.frame + row.frames; g++) {
      for (var c = 0; c < 3; c++) if (envFlagOf(tl.frames[g], c) && audibleOf(tl.frames[g], c)) return c;
    }
    return 0;
  }
  // The channel that sounds with the envelope at frame f, or from the
  // nearest frame after it that has one; -1 if none.
  function envChannelAt(frames, f) {
    for (var g = f; g < frames.length; g++) for (var c = 0; c < 3; c++) if (envFlagOf(frames[g], c) && audibleOf(frames[g], c)) return c;
    return -1;
  }

  // ---- step 3: where notes start

  // Each channel's notes and rests, on lines. A note starts on the first
  // line of each pattern (so a pattern does not depend on the one before),
  // on a line where an envelope start is written on its channel, and where
  // the channel starts to sound after a whole silent line; then, by `way`:
  //   'notes': where the sound changes as a new note does (the pitch moves
  //            to another note, the volume rises, the tone, noise or
  //            envelope switches change);
  //   'lines': on every line.
  // A whole silent line is a rest. -> per channel, per row index:
  // 'note', 'rest' or null (the note before carries on).
  // With `glides` (features slide and portamento), a pitch still moving
  // the same way as over the frames before the line does not start a
  // note: a slide or a glide stays one note, for its effect to carry.
  function noteStarts(tl, env, way, glides) {
    var frames = tl.frames;
    var out = [];
    for (var c = 0; c < 3; c++) {
      var marks = new Array(tl.rows.length);
      var sounding = false;
      var lastNote = -1;
      tl.rows.forEach(function (row, i) {
        var heard = false;
        for (var g = row.frame; g < row.frame + row.frames && !heard; g++) heard = audibleOf(frames[g], c);
        var slotStart = tl.slots[row.slot].frame === row.frame;
        if (!heard) { marks[i] = 'rest'; sounding = false; return; }
        var start = !sounding || slotStart || (env.at[row.frame] && env.at[row.frame].channels.indexOf(c) !== -1) || way[c] === 'lines';
        if (!start && row.frame > 0) {
          var a = frames[row.frame - 1];
          var b = frames[row.frame];
          if (!audibleOf(a, c) && audibleOf(b, c)) start = true;
          else if (audibleOf(b, c)) {
            start = toneOnOf(a, c) !== toneOnOf(b, c) || noiseOnOf(a, c) !== noiseOnOf(b, c) || envFlagOf(a, c) !== envFlagOf(b, c) ||
              (!envFlagOf(b, c) && levelOf(b, c) > levelOf(a, c)) ||
              (toneOnOf(b, c) && lastNote >= 0 && noteOfPeriod(toneOf(b, c)) !== lastNote && !(glides && stillMoving(frames, c, row.frame))) ||
              (glides && toneOnOf(a, c) && toneOnOf(b, c) && startsMoving(frames, c, row.frame, row.frame + row.frames));
          }
        }
        marks[i] = start ? 'note' : null;
        sounding = true;
        if (audibleOf(frames[row.frame], c) && toneOnOf(frames[row.frame], c)) lastNote = noteOfPeriod(toneOf(frames[row.frame], c));
      });
      out.push(marks);
    }
    return out;
  }
  // Whether channel c's tone period at frame f is still moving the way it
  // moved over the frames before: the last change before f (within 16
  // frames, the tone heard on each) goes the same way as the change at f
  // or the next change after it.
  function stillMoving(frames, c, f) {
    var heard = function (g) { return g >= 0 && g < frames.length && audibleOf(frames[g], c) && toneOnOf(frames[g], c); };
    var before = 0;
    for (var g = f; g > f - 16 && heard(g) && heard(g - 1) && !before; g--) before = toneOf(frames[g], c) - toneOf(frames[g - 1], c);
    var after = 0;
    for (g = f + 1; g < f + 16 && heard(g) && heard(g - 1) && !after; g++) after = toneOf(frames[g], c) - toneOf(frames[g - 1], c);
    return before !== 0 && after !== 0 && (before > 0) === (after > 0);
  }
  // Whether channel c's tone period, steady over the frame before f and
  // frame f, moves before frame `end` (a glide starting on this line).
  function startsMoving(frames, c, f, end) {
    if (f < 1 || toneOf(frames[f], c) !== toneOf(frames[f - 1], c)) return false;
    for (var g = f + 1; g < end && g < frames.length; g++) {
      if (!audibleOf(frames[g], c) || !toneOnOf(frames[g], c)) return false;
      if (toneOf(frames[g], c) !== toneOf(frames[f], c)) return true;
    }
    return false;
  }
  // A semitone index for a tone period, for telling notes apart.
  function noteOfPeriod(p) { return p > 0 ? Math.round(12 * Math.log(4096 / p) / Math.LN2) : -1; }

  // The note table entry a tone period belongs to: the entry of the app's
  // note nearest it, moved by the shift (specification 16.1); where there
  // is no shift, or the entry is past the table, the entry nearest it.
  function entryOf(tuning, p) {
    if (tuning.shift !== null) {
      var k = core.NOTE_MIN + nearest(tuning.app, p) + tuning.shift - FIRST_NOTE;
      if (k >= 0 && k < NOTES) return k;
    }
    return nearest(tuning.periods, p);
  }

  // The period the file plays for a frame whose period is p, on a channel
  // that sounds with the envelope or not: the table's pitch for the app's
  // note, moved by the frame's own distance from that note (a vibrato or a
  // slide keeps its shape), wherever that stays within PT3's own tuning
  // error (`allowed`); otherwise p itself. With the table's own pitches a
  // sound played on several notes needs one sample, not one a pitch. A
  // buzz keeps its exact period: its tone and its envelope are set to
  // each other, and only the tone would move.
  function playedPeriod(tuning, p, env) {
    if (tuning.shift === null || env || !(tuning.allowed > 0)) return p;
    var i = nearest(tuning.app, p);
    var k = core.NOTE_MIN + i + tuning.shift - FIRST_NOTE;
    if (k < 0 || k >= NOTES) return p;
    var want = tuning.periods[k] + (p - tuning.app[i]);
    return want >= 1 && want <= 0xfff && centsApart(want, p) <= tuning.allowed + 1e-9 ? want : p;
  }

  // ---- step 4: samples and ornaments

  // Every note as frames: from its line to the next note or rest on its
  // channel, cut where it is too long for one sample (on a line, starting
  // the same note again, which nothing hears), each frame as a sample line
  // relative to the note and an ornament step. Samples and ornaments the
  // same frame for frame are stored once. A single line too long for a
  // sample, and not a repeating sound, is counted (store.tooLong).
  function soundsOf(tl, env, notes, tuning, volume, features, version, encodedCache) {
    var store = { notes: [], samples: new Interner(), ornaments: new Interner(), lines: new Interner(), tooLong: 0, tuning: tuning, env: env, tl: tl, volume: volume,
      features: features || NO_FEATURES, levels: levelTables(version), encoded: encodedCache };
    if (store.features.noiseBase) {
      store.noiseBase = noiseBases(tl, notes);
      if (store.noiseBase) store.noiseAt = store.noiseBase.at;
    }
    for (var c = 0; c < 3; c++) {
      var marks = notes[c];
      for (var i = 0; i < tl.rows.length; i++) {
        if (marks[i] !== 'note') continue;
        var j = i + 1;
        while (j < tl.rows.length && marks[j] === null) j++;
        var from = tl.rows[i].frame;
        var to = j < tl.rows.length ? tl.rows[j].frame : tl.frames.length;
        cutNote(store, c, i, from, to);
      }
    }
    store.notes.forEach(function (n) { place(store, n); });
    return store;
  }

  // The base noise period set in the pattern (feature `noiseBase`, command
  // 20-3F): on the line where a note with noise starts, the noise period
  // of its first frame with noise (the first channel's, of A, B and C,
  // where several start), where it differs from the base before; and on
  // each pattern's first line, so a pattern does not depend on the one
  // before. Written on the channel of that note (else the first channel
  // with a note on the line, else A). Sample lines then hold the noise as
  // offsets from the base, so a sound played at several noise periods is
  // one sample. -> { per (the base at each frame), at (line index ->
  // { value, channel }) }, or null where no base above 0 is ever set.
  function noiseBases(tl, notes) {
    var frames = tl.frames;
    var rows = tl.rows;
    var base = 0;
    var at = {};
    var per = new Int32Array(frames.length);
    var used = false;
    rows.forEach(function (row, i) {
      var set = null;
      var by = -1;
      for (var c = 0; c < 3 && set === null; c++) {
        if (notes[c][i] !== 'note') continue;
        var j = i + 1;
        while (j < rows.length && notes[c][j] === null) j++;
        var end = j < rows.length ? rows[j].frame : frames.length;
        for (var g = row.frame; g < end && set === null; g++) {
          if (audibleOf(frames[g], c) && noiseOnOf(frames[g], c)) { set = frames[g][6] & 0x1f; by = c; }
        }
      }
      if (set !== null && set !== base) { base = set; at[i] = { value: base, channel: by }; }
      if (base !== 0) used = true;
      for (var h = row.frame; h < row.frame + row.frames; h++) per[h] = base;
    });
    if (!used) return null;
    tl.slots.forEach(function (slot) {
      var i = slot.rows[0].index;
      if (at[i]) return;
      var channel = 0;
      for (var c = 2; c >= 0; c--) if (notes[c][i] === 'note') channel = c;
      at[i] = { value: per[slot.frame], channel: channel };
    });
    return { per: per, at: at };
  }

  // One note from frame `from` to `to` on channel c, starting at row `row`:
  // cut into pieces each one sample and one ornament can hold exactly.
  function cutNote(store, c, row, from, to) {
    var tl = store.tl;
    while (from < to) {
      var n = noteAt(store, c, row, from, to);
      // An on/off note is always whole (noteAt).
      var reach = n.play ? to - from : Math.min(longest(n.ids, LINES), longest(n.steps, STEPS));
      var end = to;
      if (reach < to - from) {
        // The last line start inside the reach.
        end = from;
        for (var k = row + 1; k < tl.rows.length && tl.rows[k].frame <= from + reach && tl.rows[k].frame < to; k++) end = tl.rows[k].frame;
        if (end === from) {
          // A single line longer than any sample can hold exactly.
          end = row + 1 < tl.rows.length ? Math.min(to, tl.rows[row + 1].frame) : to;
          store.tooLong++;
        }
        n = noteAt(store, c, row, from, end);
      }
      store.notes.push(n);
      while (row < tl.rows.length && tl.rows[row].frame < end) row++;
      from = end;
    }
  }

  // A note's frames as sample lines (ids) and ornament steps.
  function noteAt(store, c, row, from, to, noGate) {
    var frames = store.tl.frames;
    // On/off (feature `onOff`): the sample plays only the frames the
    // note is on.
    var gate = store.features.onOff && !noGate ? gateOf(frames, c, from, to) : null;
    var list = [];
    for (var f = from; f < to; f++) if (!gate || (f - from) % (gate.on + gate.off) < gate.on) list.push(f);
    // The note: the one most of its tone frames belong to; the lowest on a tie.
    var count = {};
    list.forEach(function (g) {
      if (audibleOf(frames[g], c) && toneOnOf(frames[g], c)) {
        var k = entryOf(store.tuning, toneOf(frames[g], c));
        count[k] = (count[k] || 0) + 1;
      }
    });
    var base = -1;
    Object.keys(count).forEach(function (k) { k = Number(k); if (base < 0 || count[k] > count[base] || (count[k] === count[base] && k < base)) base = k; });
    if (base < 0) base = TONELESS_NOTE;
    var steps = [];
    var step = 0;
    list.forEach(function (g) {
      if (audibleOf(frames[g], c) && toneOnOf(frames[g], c)) step = Math.max(-128, Math.min(127, entryOf(store.tuning, toneOf(frames[g], c)) - base));
      steps.push(step);
    });
    var n = { channel: c, row: row, from: from, to: to, note: base, steps: steps, folded: false, volume: store.features.volume ? 15 : undefined };
    // The song's own sample and ornament positions (feature `position`).
    var pos = store.features.position ? store.tl.hints['pos:' + from + ':' + c] : null;
    if (pos) { n.soundFrom = pos.soundFrom; n.patternFrom = pos.patternFrom; }
    if (gate) {
      n.play = list;
      n.gate = { type: 'onOff', on: gate.on, off: gate.off };
      n.ids = linesOf(store, n);
      // The whole note in one sample and one ornament, else no on/off.
      if (longest(n.ids, LINES) < n.ids.length || longest(n.steps, STEPS) < n.steps.length) return noteAt(store, c, row, from, to, true);
      return n;
    }
    var glide = (store.features.slide || store.features.portamento) ? glideOf(store, c, from, to) : null;
    if (glide) {
      n.note = glide.note;
      n.steps = steps.map(function () { return 0; });
      n.glide = glide;
    }
    n.ids = linesOf(store, n);
    return n;
  }

  // A note heard for `on` frames, then silent for `off`, over and over
  // from its first frame, at least twice on: PT3's on/off (effect 5,
  // specification section 6), whose off frames do not move the sample on.
  // -> { on, off } or null
  function gateOf(frames, c, from, to) {
    var heard = function (i) { return audibleOf(frames[from + i], c); };
    var len = to - from;
    var on = 0;
    while (on < len && heard(on)) on++;
    var off = 0;
    while (on + off < len && !heard(on + off)) off++;
    if (on < 1 || off < 1 || on > 255 || off > 255 || on + off >= len) return null;
    for (var i = 0; i < len; i++) if (heard(i) !== ((i % (on + off)) < on)) return null;
    return { on: on, off: off };
  }

  // A note whose pitch moves as PT3's tone slide or portamento moves it
  // (features `slide` and `portamento`, specification section 6): the
  // effect, the note written, and the sample's one tone offset; or null.
  // Every frame from the note's start counts (the slide counts while the
  // channel sounds); only the frames with the tone heard must match.
  //   slide: the period moves by `step` every `delay` frames from the
  //     first frame on, never stopping (at least two steps);
  //   portamento: from the note before on this channel (in the same
  //     pattern, with nothing between them, itself no portamento) to this
  //     one, stopping on it, as the reference player does.
  // The tone offset is the table's pitch moved as playedPeriod moves it
  // where every frame stays within PT3's own tuning, else the exact period.
  // -> { note, pitch, fx } or null
  function glideOf(store, c, from, to) {
    var frames = store.tl.frames;
    var tones = [];
    for (var f = from; f < to; f++) if (audibleOf(frames[f], c) && toneOnOf(frames[f], c)) tones.push({ i: f - from, p: toneOf(frames[f], c) });
    if (tones.length < 3 || tones.every(function (t) { return t.p === tones[0].p; })) return null;
    var tuning = store.tuning;
    var periods = tuning.periods;
    var allowed = tuning.allowed > 0 ? tuning.allowed + 1e-9 : 0;
    var len = to - from;
    // The tone offset for base period P on table entry k: the played one
    // where every frame's period stays in tuning, else exact.
    var offsetFor = function (P, k, periodAt) {
      var played = playedPeriod(tuning, P, false);
      if (played !== P && tones.every(function (t) { return centsApart(periodAt(t.i, played - periods[k]), t.p) <= allowed; })) return played - periods[k];
      return P - periods[k];
    };
    // The song's own glide on this note (glideHints): effect 2 with the
    // note's own delay and step, tried first, kept where every frame is
    // exact (SND-028, ruled 9 December 2026).
    var hint = store.features.portamento ? store.tl.hints[from + ':' + c] : null;
    var hinted = hint ? hintedGlide(store, c, from, tones, len, hint) : null;
    if (hinted) return hinted;
    if (store.features.slide) {
      for (var d = 1; d <= Math.min(16, len); d++) {
        var t0 = tones[0];
        var t1 = null;
        for (var j = 1; j < tones.length && !t1; j++) if (Math.floor(tones[j].i / d) !== Math.floor(t0.i / d)) t1 = tones[j];
        if (!t1) break;
        var span = Math.floor(t1.i / d) - Math.floor(t0.i / d);
        var step = (t1.p - t0.p) / span;
        if (step === 0 || step !== Math.floor(step) || Math.abs(step) > 0x7fff) continue;
        var P = t0.p - Math.floor(t0.i / d) * step;
        var amounts = {};
        var fits = tones.every(function (t) { amounts[Math.floor(t.i / d)] = true; return t.p === P + Math.floor(t.i / d) * step; });
        if (!fits || Object.keys(amounts).length < 3 || P < 1 || P > 0xfff) continue;
        var k = entryOf(tuning, P);
        var dd = d;
        var st = step;
        var pitch = offsetFor(P, k, function (i, off) { return periods[k] + off + Math.floor(i / dd) * st; });
        return { note: k, pitch: pitch, fx: { type: 'slide', delay: d, step: step } };
      }
    }
    if (store.features.portamento) {
      var prev = null;
      for (var q = store.notes.length - 1; q >= 0 && !prev; q--) if (store.notes[q].channel === c) prev = store.notes[q];
      var tl = store.tl;
      var slotFrame = tl.slots[tl.rows[tl.rowAt[from]].slot].frame;
      // A rest between them leaves the note before, and no slide.
      if (!prev || prev.from < slotFrame || (prev.glide && prev.glide.fx.type === 'portamento')) return null;
      var last = tones[tones.length - 1].p;
      var target = entryOf(tuning, last);
      if (target === prev.note) return null;
      var carried = prev.to === from && prev.glide && prev.glide.fx.type === 'slide' ? Math.floor((prev.to - prev.from) / prev.glide.fx.delay) * prev.glide.fx.step : 0;
      var first = tones[0];
      for (var pd = 1; pd <= Math.min(16, len); pd++) {
        var u = null;
        for (var m = 1; m < tones.length && !u; m++) if (tones[m].p !== first.p) u = tones[m];
        if (!u) return null;
        var sp = Math.floor(u.i / pd) - Math.floor(first.i / pd);
        if (sp < 1) continue;
        var size = Math.abs(u.p - first.p) / sp;
        if (size === 0 || size !== Math.floor(size) || size > 0xffff) continue;
        var plays = portaPeriods(periods, prev.note, target, carried, pd, size, len);
        // The tone offset from the last frame: the target's period exactly.
        var off = [last - periods[target]];
        var heldPlayed = playedPeriod(tuning, last, false);
        if (heldPlayed !== last) off.unshift(heldPlayed - periods[target]);
        for (var o = 0; o < off.length; o++) {
          var x = off[o];
          var ok = tones.every(function (t) {
            var got = plays[t.i] + x;
            return got === t.p || (o === 0 && off.length > 1 && centsApart(got, t.p) <= allowed);
          });
          if (ok) return { note: target, pitch: x, fx: { type: 'portamento', delay: pd, step: size } };
        }
      }
      // A glide whose sound's pitch walks as it glides (feature toneAcc):
      // the sample's tone offsets carry the walk on top of the effect.
      // The walk is the sound's, so the note before, itself no glide,
      // walks too: its pitch moves while it plays.
      // The try with notes kept whole through glides only looks, marking
      // that there are such glides for the try of their own to be run.
      if (store.features.toneAcc && (store.features.walkingGlides || store.features.glideStarts) && !prev.glide && pitchMoves(frames, c, prev.from, prev.to)) {
        var walk = walkingGlide(periods, prev.note, target, carried, tones, len);
        if (store.features.walkingGlides) return walk;
        if (walk) store.features.walkFound = true;
      }
    }
    return null;
  }
  // The note before on channel c that a portamento at `from` can glide
  // from: in the same pattern, itself no portamento; with the slide its
  // tone slide left where it runs up to this note. -> { prev, carried } or null
  function glideFrom(store, c, from) {
    var prev = null;
    for (var q = store.notes.length - 1; q >= 0 && !prev; q--) if (store.notes[q].channel === c) prev = store.notes[q];
    var tl = store.tl;
    var slotFrame = tl.slots[tl.rows[tl.rowAt[from]].slot].frame;
    if (!prev || prev.from < slotFrame || (prev.glide && prev.glide.fx.type === 'portamento')) return null;
    var carried = prev.to === from && prev.glide && prev.glide.fx.type === 'slide' ? Math.floor((prev.to - prev.from) / prev.glide.fx.delay) * prev.glide.fx.step : 0;
    return { prev: prev, carried: carried };
  }
  // A glide written as the song's own note says (hint { delay, step, note }):
  // to the table entry of the note, with one tone offset on every frame.
  // -> { note, pitch, fx } or null where the frames are not exact so
  function hintedGlide(store, c, from, tones, len, hint) {
    var g = glideFrom(store, c, from);
    if (!g) return null;
    var tuning = store.tuning;
    var k = tuning.shift !== null && tuning.app ? hint.note + tuning.shift - FIRST_NOTE : -1;
    if (k < 0 || k >= NOTES) k = entryOf(tuning, tuning.app ? tuning.app[Math.max(0, Math.min(tuning.app.length - 1, hint.note - core.NOTE_MIN))] : tones[tones.length - 1].p);
    if (k === g.prev.note) return null;
    var plays = portaPeriods(tuning.periods, g.prev.note, k, g.carried, hint.delay, hint.step, len);
    var x = tones[0].p - plays[tones[0].i];
    if (!tones.every(function (t) { return t.p - plays[t.i] === x; })) return null;
    return { note: k, pitch: x, fx: { type: 'portamento', delay: hint.delay, step: hint.step } };
  }
  // Whether channel c's tone period moves between frames from and to, on
  // the frames the tone is heard.
  function pitchMoves(frames, c, from, to) {
    var seen = -1;
    for (var f = from; f < to; f++) {
      if (!audibleOf(frames[f], c) || !toneOnOf(frames[f], c)) continue;
      if (seen >= 0 && toneOf(frames[f], c) !== seen) return true;
      seen = toneOf(frames[f], c);
    }
    return false;
  }
  // A portamento from table entry `prev` to `target` with the sound's own
  // pitch moving on top of it: the tone offset each frame is what is left
  // once the glide is taken away. The glide must carry the move: at least
  // two of its steps are heard on the way (one step is a jump, as an
  // arpeggio makes), and every offset left is under a quarter of the pitch
  // the glide moves over the frames heard (a trill, or a sound falling from
  // a pitch of its own, is not a glide from the note before) [A]; and the
  // offsets walk, moving under half a step of the glide from one frame
  // heard to the next (a glide that stops off its note, or a slide that
  // runs on, jumps or moves by whole steps) [A].
  // The step is searched near the one the first move gives, within 8 [A]
  // periods either way, as the walk moves that first move; of the steps
  // that fit, the one leaving the narrowest offsets. The offsets must
  // change, else the plain search above would have found the glide.
  // -> { note, pitch, pitches, fx } or null
  function walkingGlide(periods, prev, target, carried, tones, len) {
    var first = tones[0];
    var best = null;
    for (var pd = 1; pd <= Math.min(16, len); pd++) {
      var u = null;
      for (var m = 1; m < tones.length && !u; m++) if (Math.floor(tones[m].i / pd) !== Math.floor(first.i / pd)) u = tones[m];
      if (!u) break;
      var sp = Math.floor(u.i / pd) - Math.floor(first.i / pd);
      var guess = Math.round(Math.abs(u.p - first.p) / sp);
      for (var size = Math.max(1, guess - 8); size <= Math.min(0xffff, guess + 8); size++) {
        var plays = portaPeriods(periods, prev, target, carried, pd, size, len);
        // The offsets walk: from one frame heard to the next they move by
        // under half a step of the glide (checked first, as the cheapest).
        var left = [];
        var walks = true;
        for (var w = 0; w < tones.length && walks; w++) {
          left.push(tones[w].p - plays[tones[w].i]);
          walks = w === 0 || Math.abs(left[w] - left[w - 1]) * 2 < size;
        }
        if (!walks) continue;
        var low = Math.min.apply(null, left);
        var high = Math.max.apply(null, left);
        var span = high - low;
        if (span === 0 || (best && span >= best.span)) continue;
        // At least two steps heard on the way, between the two notes, and
        // every offset under a quarter of the pitch the glide moves.
        var way = {};
        var heard = tones.map(function (t) { return plays[t.i]; });
        heard.forEach(function (p) { if (p !== plays[0] && p !== periods[target]) way[p] = true; });
        if (Object.keys(way).length < 2 || Math.max(high, -low) * 4 >= Math.max.apply(null, heard) - Math.min.apply(null, heard)) continue;
        // Each frame's offset; a frame without the tone keeps the one before.
        var pitches = [];
        var k = 0;
        for (var i = 0; i < len; i++) {
          while (k + 1 < tones.length && tones[k + 1].i <= i) k++;
          pitches.push(left[k]);
        }
        best = { span: span, glide: { note: target, pitch: left[left.length - 1], pitches: pitches, fx: { type: 'portamento', delay: pd, step: size } } };
      }
    }
    return best ? best.glide : null;
  }
  // The table period (without the sample's tone offset) each frame of a
  // portamento plays, as the sequencer plays it (specification section 6):
  // from the note before, with the slide it left, to the target, then the
  // target from the frame after the slide reaches it.
  function portaPeriods(periods, prev, target, carried, delay, size, len) {
    var distance = periods[target] - periods[prev];
    var amount = carried;
    var step = (distance - amount) < 0 ? -size : size;
    var counter = delay;
    var reached = false;
    var out = [];
    for (var i = 0; i < len; i++) {
      out.push(reached ? periods[target] : periods[prev] + amount);
      if (counter > 0) {
        counter -= 1;
        if (counter === 0) {
          amount += step;
          counter = delay;
          if ((step < 0 && amount <= distance) || (step >= 0 && amount >= distance)) { reached = true; amount = 0; counter = 0; }
        }
      }
    }
    return out;
  }

  // The file's volume table (the version names it): table[v][x] is the
  // level the chip is given at channel volume v for a line volume x.
  function levelTables(version) {
    return { table: formats.pt3VolumeTable(version === undefined ? 6 : version).table };
  }
  // The sample lines of note n, as ids: with its ornament, or with the
  // ornament folded into the sample (n.folded).
  function linesOf(store, n) {
    var frames = store.tl.frames;
    var periods = store.tuning.periods;
    var lines = [];
    var count = n.play ? n.play.length : n.to - n.from;
    for (var i = 0; i < count; i++) {
      var f = n.play ? n.play[i] : n.from + i;
      var step = n.folded ? 0 : n.steps[i];
      var index = Math.max(0, Math.min(NOTES - 1, n.note + step));
      var line = lineAt(store, frames[f], n.channel, periods[index], f);
      // A glide: the one tone offset; the effect moves the pitch.
      if (n.glide && line.tone) {
        var moved = {};
        Object.keys(line).forEach(function (k) { moved[k] = line[k]; });
        moved.pitch = n.glide.pitches ? n.glide.pitches[i] : n.glide.pitch;
        line = moved;
      }
      lines.push(line);
    }
    return encodeLines(store, lines).map(function (l) { return store.lines.id(l); });
  }

  // A note's sample lines written the way that holds the note in the
  // fewest lines (features volumeSlide, toneAcc, offsetAcc; specification
  // section 3): as they are; with the tone offset accumulating (each line
  // the change from the one before); with the noise offset accumulating;
  // both; and each of those with the volume stepping up or down by the
  // line's volume slide. Every way plays the same frames from the note's
  // start (the running totals start at 0 with each note). The way that
  // reaches furthest in one sample wins, then the one with the shortest
  // list (looking at the first 256 frames), then the one with more of the
  // scene's features, then the first in that order.
  function encodeLines(store, lines) {
    var f = store.features;
    if (!f.volumeSlide && !f.toneAcc && !f.offsetAcc) return lines;
    // Only the ways that can change anything: a tone offset or a noise
    // offset that moves, a level that steps by one.
    var pitches = {};
    var noises = {};
    var steps = false;
    var row = store.levels.table[15];
    lines.forEach(function (l, i) {
      if (l.tone) pitches[l.pitch] = true;
      if (l.noise) noises[l.noiseOffset] = true;
      var m = lines[i + 1];
      if (!steps && m && !l.env && !m.env && l !== SILENT && m !== SILENT && Math.abs(row[l.volume] - row[m.volume]) === 1) steps = true;
    });
    var tone = f.toneAcc && Object.keys(pitches).length > 1;
    var noise = f.offsetAcc && Object.keys(noises).length > 1;
    // An envelope period moved past one line's reach (lineAt's envMove).
    var envWalk = f.offsetAcc && lines.some(function (l) { return l.envMove !== undefined; });
    if (!tone && !noise && !envWalk && !(f.volumeSlide && steps)) return lines;
    var cache = store.encoded;
    var key = cache ? lines.map(lineKey).join('|') : null;
    if (cache && Object.prototype.hasOwnProperty.call(cache, key)) return cache[key];
    // Each way with the count of the scene's features it uses.
    var ways = [{ lines: lines, kinds: 0 }];
    if (tone) ways.push({ lines: accumulateTone(lines), kinds: 1 });
    if (noise) ways.push({ lines: accumulateNoise(lines), kinds: 1 });
    if (tone && noise) ways.push({ lines: accumulateNoise(accumulateTone(lines)), kinds: 2 });
    if (envWalk) {
      ways.slice().forEach(function (w) { var walked = accumulateEnv(w.lines); if (walked) ways.push({ lines: walked, kinds: w.kinds + 1 }); });
    }
    if (f.volumeSlide && steps) {
      ways.slice().forEach(function (w) { var slid = slideVolumes(store, w.lines); if (slid) ways.push({ lines: slid, kinds: w.kinds + 1 }); });
    }
    if (ways.length === 1) return lines;
    // With `linesByFeatures` (a try of withFeatures) the way with the most
    // features is taken even where it needs more lines; otherwise only
    // where the lines are as few (ADR-0034).
    var byFeatures = !!f.linesByFeatures;
    var best = null;
    ways.forEach(function (w) {
      var keys = w.lines.slice(0, 256).map(lineKey);
      var reach = longest(keys, LINES);
      var size = reach === keys.length ? compress(keys, LINES).list.length : LINES + 1;
      var take = !best || reach > best.reach;
      if (!take && reach === best.reach) {
        if (byFeatures) take = w.kinds > best.kinds || (w.kinds === best.kinds && size < best.size);
        else take = size < best.size || (size === best.size && w.kinds > best.kinds);
      }
      if (take) best = { lines: w.lines, reach: reach, size: size, kinds: w.kinds };
    });
    if (cache) cache[key] = best.lines;
    return best.lines;
  }
  var withFields = function (l, fields) {
    var out = {};
    Object.keys(l).forEach(function (k) { out[k] = l[k]; });
    Object.keys(fields).forEach(function (k) { out[k] = fields[k]; });
    return out;
  };
  // Tone offsets as changes from the line before, accumulating (byte 1 bit 6).
  function accumulateTone(lines) {
    var sum = 0;
    return lines.map(function (l) {
      if (l === SILENT || !l.tone) return l;
      var d = l.pitch - sum;
      sum = l.pitch;
      return withFields(l, { pitch: d, pitchAcc: true });
    });
  }
  // Noise offsets as changes from the line before, accumulating (byte 1
  // bit 5, on lines with noise on; the chip's noise period has 5 bits, so
  // each change is taken within -16 to 15).
  function accumulateNoise(lines) {
    var sum = 0;
    return lines.map(function (l) {
      if (l === SILENT || !l.noise) return l;
      var d = signed5((l.noiseOffset - sum) & 0x1f);
      sum += d;
      return withFields(l, { noiseOffset: d, offsetAcc: true });
    });
  }
  // Envelope offsets as changes from the line before, accumulating (byte 1
  // bit 5 on lines with noise off; their running total is the envelope's
  // own, apart from the noise's), each change within -16 to 15. -> the
  // lines, or null where a change is too large for five bits.
  function accumulateEnv(lines) {
    var sum = 0;
    var out = [];
    for (var i = 0; i < lines.length; i++) {
      var l = lines[i];
      if (l === SILENT || l.noise || !l.env) { out.push(l); continue; }
      var move = l.envMove === undefined ? l.envOffset : l.envMove;
      var d = move - sum;
      if (d < -16 || d > 15) return null;
      sum = move;
      var x = withFields(l, { envOffset: d, offsetAcc: true });
      delete x.envMove;
      out.push(x);
    }
    return out;
  }
  // The volume stepped by the lines' volume slides (byte 0 bits 7 and 6):
  // a line repeats the one before wherever that gives this frame's level
  // with the running offset, and a new line slides the way the level goes
  // next. The offset holds within -15 to 15 and the line's volume plus it
  // within 0 to 15, as the sequencer has it. A silent frame repeats the
  // line before where that is silent too. -> the lines, or null where no
  // line slides or a silent frame would sound.
  function slideVolumes(store, lines) {
    var row = store.levels.table[15];
    var clampOffset = function (o) { return o > 15 ? 15 : (o < -15 ? -15 : o); };
    var clamp = function (v) { return v > 15 ? 15 : (v < 0 ? 0 : v); };
    var out = [];
    var o = 0;
    var used = false;
    for (var i = 0; i < lines.length; i++) {
      var d = lines[i];
      var silent = d === SILENT || (!d.env && row[d.volume] === 0);
      var prev = out[i - 1];
      if (prev) {
        var o2 = clampOffset(o + (prev.volumeSlide || 0));
        var lv = row[clamp(prev.volume + o2)];
        var again = silent ? (!prev.env && lv === 0 && !prev.noise && !prev.pitchAcc && !prev.offsetAcc) : (sameButVolume(prev, d) && (d.env || lv === row[d.volume]));
        if (again) {
          if (prev.volumeSlide) used = true;
          out.push(prev);
          o = o2;
          continue;
        }
      }
      if (silent) {
        if (o > 0) return null;
        out.push(d);
        continue;
      }
      if (d.env) { out.push(d); continue; }
      var next = lines[i + 1];
      var trend = 0;
      if (next && next !== SILENT && !next.env && sameButVolume(next, d)) {
        var t = row[next.volume] - row[d.volume];
        trend = t === 1 ? 1 : (t === -1 ? -1 : 0);
      }
      var made = null;
      [trend, 0, -1, 1].some(function (sl) {
        var o3 = clampOffset(o + sl);
        var want = row[d.volume];
        var v = -1;
        if (d.volume - o3 >= 0 && d.volume - o3 <= 15) v = d.volume - o3;
        for (var x = 0; x < 16 && v < 0; x++) if (row[clamp(x + o3)] === want) v = x;
        if (v < 0) return false;
        made = { line: sl ? withFields(d, { volume: v, volumeSlide: sl }) : (v === d.volume ? d : withFields(d, { volume: v })), offset: o3 };
        return true;
      });
      if (!made) return null;
      out.push(made.line);
      o = made.offset;
    }
    return used ? out : null;
  }
  function sameButVolume(a, b) {
    return a.tone === b.tone && a.noise === b.noise && a.env === b.env && a.pitch === b.pitch && a.noiseOffset === b.noiseOffset &&
      a.envOffset === b.envOffset && !a.pitchAcc === !b.pitchAcc && !a.offsetAcc === !b.offsetAcc;
  }

  // One frame of one channel as a sample line, at channel volume 15,
  // relative to the table period `p`. A line the chip cannot be heard to
  // play is the one silent line.
  function lineAt(store, r, c, p, f) {
    if (!audibleOf(r, c)) return SILENT;
    var env = envFlagOf(r, c);
    var tone = toneOnOf(r, c);
    var noise = noiseOnOf(r, c);
    var line = {
      tone: tone, noise: noise, env: env,
      volume: env ? 0 : store.volume[levelOf(r, c)],
      pitch: tone ? playedPeriod(store.tuning, toneOf(r, c), env) - p : 0,
      noiseOffset: noise ? signed5((r[6] - (store.noiseBase ? store.noiseBase.per[f] : 0)) & 0x1f) : 0,
      envOffset: 0
    };
    // The envelope period moves by up to 16 down or 15 up from its last
    // start on the line of the channel that uses it (specification 3); a
    // line with noise cannot move it. Beyond that the file differs, and the
    // check says so.
    if (env && !noise) line.envOffset = Math.max(-16, Math.min(15, envOf(r) - store.env.base[f]));
    // Where it moves further (a buzz walking by its sound's accumulating
    // offsets, SND-028), the move itself is kept for the way that writes
    // the offsets accumulating (accumulateEnv).
    var moved = envOf(r) - store.env.base[f];
    if (env && !noise && (line.envOffset === -16 || line.envOffset === 15) && moved !== line.envOffset) line.envMove = moved;
    return line;
  }
  var SILENT = { tone: false, noise: false, env: false, volume: 0, pitch: 0, noiseOffset: 0, envOffset: 0 };
  var signed5 = function (v) { return v >= 16 ? v - 32 : v; };
  var lineKey = function (l) {
    return [l.tone ? 1 : 0, l.noise ? 1 : 0, l.env ? 1 : 0, l.volume, l.pitch, l.noiseOffset, l.envOffset, l.volumeSlide || 0, l.pitchAcc ? 1 : 0, l.offsetAcc ? 1 : 0].join(',') +
      (l.envMove === undefined ? '' : ',m' + l.envMove);
  };

  // Values kept once each, by key, with an id.
  function Interner() { this.keys = {}; this.list = []; }
  Interner.prototype.id = function (value, key) {
    var k = key === undefined ? lineKey(value) : key;
    if (Object.prototype.hasOwnProperty.call(this.keys, k)) return this.keys[k];
    this.keys[k] = this.list.length;
    this.list.push(value);
    return this.list.length - 1;
  };

  // The longest start of `seq` that a list of at most `most` entries with a
  // loop gives exactly.
  function longest(seq, most) {
    var n = seq.length;
    if (n <= most) return n;
    var best = most;
    for (var s = 1; s <= most; s++) {
      for (var lp = 0; lp < s; lp++) {
        var span = s - lp;
        var i = s;
        while (i < n && seq[i] === seq[lp + (i - lp) % span]) i++;
        if (i > best) best = i;
        if (best === n) return n;
      }
    }
    return best;
  }

  // The shortest list with a loop that gives `seq` exactly for its whole
  // length; for a sequence no list of `most` entries gives exactly (a line
  // too long, counted as a reason), its first `most` entries.
  function compress(seq, most) {
    var n = seq.length;
    for (var s = 1; s <= Math.min(n, most); s++) {
      for (var lp = s - 1; lp >= 0; lp--) {
        var span = s - lp;
        var i = s;
        while (i < n && seq[i] === seq[lp + (i - lp) % span]) i++;
        if (i === n) return { list: seq.slice(0, s), loop: lp };
      }
    }
    return { list: seq.slice(0, most), loop: most - 1 };
  }

  // Gives note n its sample and ornament (stored once each).
  function place(store, n) {
    // A note whose sound starts later (n.soundFrom, feature `position`)
    // plays its sample from that line (effect 3): the lines before it,
    // never heard from this note, are its first line again, until a
    // sample of the sound's other notes is found to hold them (positioned).
    var ahead = function (k, list) { var out = []; for (var i = 0; i < k; i++) out.push(list[0]); return out.concat(list); };
    var k = n.soundFrom && n.soundFrom <= 255 && longest(ahead(n.soundFrom, n.ids), LINES) >= n.soundFrom + n.ids.length ? n.soundFrom : 0;
    var s = compress(k ? ahead(k, n.ids) : n.ids, LINES);
    n.sampleFrom = k;
    n.sample = store.samples.id(s, s.list.join(',') + '|' + s.loop);
    var steps = n.folded ? [0] : n.steps;
    n.ornamentFrom = 0;
    if (steps.every(function (x) { return x === 0; })) n.ornament = -1;
    else {
      // Its chord pattern started later (n.patternFrom): the ornament from that step (effect 4).
      var j = n.patternFrom && n.patternFrom <= 255 && longest(ahead(n.patternFrom, steps), STEPS) >= n.patternFrom + steps.length ? n.patternFrom : 0;
      var o = compress(j ? ahead(j, steps) : steps, STEPS);
      n.ornamentFrom = j;
      n.ornament = store.ornaments.id(o, o.list.join(',') + '|' + o.loop);
    }
  }
  // A positioned note's sample (or ornament) stored as another note's that
  // holds, from the note's line (or step) on, what the note plays: the
  // sound's own, with its lines before (SND-028, job 4). Nothing changes
  // in what is heard.
  function positioned(store, what, interner) {
    var at = what === 'sample' ? 'sampleFrom' : 'ornamentFrom';
    var list = function (n) { return what === 'sample' ? n.ids : n.steps; };
    var played = function (item, i) {
      var len = item.list.length;
      return i < len ? item.list[i] : item.list[item.loop + (i - item.loop) % (len - item.loop)];
    };
    var used = usage(store, what);
    store.notes.forEach(function (n) {
      var k = n[at];
      if (!k || n[what] < 0) return;
      var mine = list(n);
      var ids = Object.keys(used).map(Number).filter(function (y) { return y !== n[what] && used[y].some(function (m) { return !m[at]; }); });
      for (var q = 0; q < ids.length; q++) {
        var y = ids[q];
        var b = interner.list[y];
        var same = true;
        for (var i = 0; i < mine.length && same; i++) same = played(b, k + i) === mine[i];
        if (!same) continue;
        used[n[what]] = used[n[what]].filter(function (m) { return m !== n; });
        if (!used[n[what]].length) delete used[n[what]];
        n[what] = y;
        used[y].push(n);
        return;
      }
    });
  }

  // Ornaments over 15: the least used are folded into their notes'
  // samples, which then carry the semitones in their offsets. Nothing
  // changes in what is heard; it may need more samples.
  function foldOrnaments(store) {
    var folded = 0;
    for (;;) {
      var used = usage(store, 'ornament');
      var live = Object.keys(used);
      if (live.length <= ORNAMENTS) return folded;
      live.sort(function (a, b) { return used[a].length - used[b].length || Number(b) - Number(a); });
      used[live[0]].forEach(function (n) { n.folded = true; n.ids = linesOf(store, n); place(store, n); });
      folded++;
    }
  }
  // A sample (or ornament) whose every use plays, frame for frame, what
  // another one plays at those frames is stored as that other one: the
  // uses differ only after they end. Nothing changes in what is heard
  // (this is not a merge of things that differ). The shorter is given up
  // first, so the one kept is the one that reaches furthest.
  function shareExactly(store, what, interner, lengthOf) {
    var played = function (item, i) {
      var len = item.list.length;
      return i < len ? item.list[i] : item.list[item.loop + (i - item.loop) % (len - item.loop)];
    };
    var used = usage(store, what);
    var ids = Object.keys(used).map(Number);
    var longestUse = {};
    ids.forEach(function (id) { longestUse[id] = Math.max.apply(null, used[id].map(lengthOf)); });
    ids.sort(function (a, b) { return longestUse[a] - longestUse[b] || interner.list[a].list.length - interner.list[b].list.length || a - b; });
    var alive = {};
    ids.forEach(function (id) { alive[id] = true; });
    ids.forEach(function (x) {
      var a = interner.list[x];
      for (var k = ids.length - 1; k >= 0; k--) {
        var y = ids[k];
        if (y === x || !alive[y]) continue;
        var b = interner.list[y];
        var same = true;
        for (var i = 0; i < longestUse[x] && same; i++) same = played(a, i) === played(b, i);
        if (!same) continue;
        used[x].forEach(function (n) { n[what] = y; });
        used[y] = used[y].concat(used[x]);
        longestUse[y] = Math.max(longestUse[y], longestUse[x]);
        alive[x] = false;
        return;
      }
    });
  }
  // Channel volume (feature `volume`, C1-CF): a sample whose every use
  // plays, frame for frame, what another sample plays at some channel
  // volume is stored as that other one, its notes written at that channel
  // volume (the file's volume table gives the levels). The shorter is
  // given up first, as in shareExactly. Nothing changes in what is heard.
  function shareByVolume(store) {
    var interner = store.samples;
    var lines = store.lines.list;
    var table = store.levels.table;
    var played = function (item, i) {
      var len = item.list.length;
      return i < len ? item.list[i] : item.list[item.loop + (i - item.loop) % (len - item.loop)];
    };
    var used = usage(store, 'sample');
    // A sample a note plays from a later line (feature `position`) is not shared by volume.
    var ids = Object.keys(used).map(Number).filter(function (id) { return !used[id].some(function (n) { return n.sampleFrom; }); });
    // Each sample's longest use at each channel volume its notes have.
    var uses = function (id) {
      var g = {};
      used[id].forEach(function (n) { g[n.volume] = Math.max(g[n.volume] || 0, n.to - n.from); });
      return g;
    };
    var longestUse = {};
    ids.forEach(function (id) { longestUse[id] = Math.max.apply(null, used[id].map(function (n) { return n.to - n.from; })); });
    ids.sort(function (a, b) { return longestUse[a] - longestUse[b] || interner.list[a].list.length - interner.list[b].list.length || a - b; });
    var alive = {};
    ids.forEach(function (id) { alive[id] = true; });
    // Each frame's line volume with the running volume slide added (the
    // level is the table's for that at the note's channel volume).
    var levels = {};
    var most = Math.max.apply(null, ids.map(function (id) { return longestUse[id]; }).concat([1]));
    var levelsOf = function (id) {
      if (levels[id]) return levels[id];
      var item = interner.list[id];
      var out = [];
      var o = 0;
      for (var i = 0; i < most; i++) {
        var l = lines[played(item, i)];
        if (l.volumeSlide) o = Math.max(-15, Math.min(15, o + l.volumeSlide));
        out.push(Math.max(0, Math.min(15, l.volume + o)));
      }
      levels[id] = out;
      return out;
    };
    ids.forEach(function (x) {
      var a = interner.list[x];
      var g = uses(x);
      for (var k = ids.length - 1; k >= 0; k--) {
        var y = ids[k];
        if (y === x || !alive[y]) continue;
        var b = interner.list[y];
        var map = {};
        var ok = Object.keys(g).every(function (vk) {
          var va = Number(vk);
          for (var w = 15; w >= 1; w--) {
            var same = true;
            for (var i = 0; i < g[vk] && same; i++) same = sameAtVolume(lines[played(a, i)], levelsOf(x)[i], va, lines[played(b, i)], levelsOf(y)[i], w, table);
            if (same) { map[vk] = w; return true; }
          }
          return false;
        });
        if (!ok) continue;
        used[x].forEach(function (n) { n.sample = y; n.volume = map[n.volume]; });
        used[y] = used[y].concat(used[x]);
        alive[x] = false;
        return;
      }
    });
  }
  // Whether sample line la at channel volume va plays as lb at vb: the
  // same switches and offsets, and the same level where no envelope; two
  // lines the chip cannot hear are the same unless one moves the noise
  // (a line with noise on sets the chip's noise offset even when silent).
  // xa, xb: the lines' volumes with the running volume slide added. Lines
  // whose tone or noise offsets accumulate must be the same either way.
  function sameAtVolume(la, xa, va, lb, xb, vb, table) {
    if (!la.pitchAcc !== !lb.pitchAcc || !la.offsetAcc !== !lb.offsetAcc) return false;
    if ((la.pitchAcc || la.offsetAcc) && (la.pitch !== lb.pitch || la.noiseOffset !== lb.noiseOffset || la.noise !== lb.noise || la.tone !== lb.tone)) return false;
    var ha = la.env || table[va][xa] > 0;
    var hb = lb.env || table[vb][xb] > 0;
    if (!ha && !hb) return la.noise === lb.noise && (!la.noise || la.noiseOffset === lb.noiseOffset);
    if (ha !== hb || la.env !== lb.env || la.tone !== lb.tone || la.noise !== lb.noise) return false;
    if (la.pitch !== lb.pitch || la.noiseOffset !== lb.noiseOffset || la.envOffset !== lb.envOffset) return false;
    return la.env || table[va][xa] === table[vb][xb];
  }

  // More samples than PT3 holds: a sample whose every use plays, frame for
  // frame, another sample from one of its later lines on is stored as that
  // other one, and its notes start it at that line (PT3's sample position
  // effect, specification section 6). Nothing changes in what is heard.
  // The shortest are given up first. -> how many were given up.
  function shareTails(store) {
    var interner = store.samples;
    var played = function (item, i) {
      var len = item.list.length;
      return i < len ? item.list[i] : item.list[item.loop + (i - item.loop) % (len - item.loop)];
    };
    var used = usage(store, 'sample');
    var ids = Object.keys(used).map(Number);
    var reach = {};
    ids.forEach(function (id) { reach[id] = Math.max.apply(null, used[id].map(function (n) { return (n.sampleFrom || 0) + n.to - n.from; })); });
    ids.sort(function (a, b) { return reach[a] - reach[b] || interner.list[a].list.length - interner.list[b].list.length || a - b; });
    var alive = {};
    ids.forEach(function (id) { alive[id] = true; });
    var given = 0;
    // A sample with running totals (volume slides, accumulating offsets)
    // plays differently started at a later line: never shared that way.
    var running = function (item) {
      return item.list.some(function (id) { var l = store.lines.list[id]; return l.volumeSlide || l.pitchAcc || l.offsetAcc; });
    };
    ids.forEach(function (x) {
      var a = interner.list[x];
      if (running(a)) return;
      for (var k = ids.length - 1; k >= 0; k--) {
        var y = ids[k];
        if (y === x || !alive[y] || running(interner.list[y])) continue;
        var b = interner.list[y];
        for (var at = 1; at < b.list.length && at <= 255; at++) {
          var same = true;
          for (var i = 0; i < reach[x] && same; i++) same = played(a, i) === played(b, at + i);
          if (!same) continue;
          used[x].forEach(function (n) { n.sample = y; n.sampleFrom = at + (n.sampleFrom || 0); });
          used[y] = used[y].concat(used[x]);
          reach[y] = Math.max(reach[y], at + reach[x]);
          alive[x] = false;
          given++;
          return;
        }
      }
    });
    return given;
  }

  // Still more than 31 samples: samples alike but for the tone offset on
  // lines with the envelope (a tone locked under the buzz keeps its exact
  // period, so its distance from the note table, and with it the sample,
  // is each note's own) are kept together in one sample, one after
  // another, each to as far as its notes play it and the last with its own
  // loop; each note starts at its own line (effect 3, specification 6). A
  // note's running totals start at 0 where it starts, at whatever line, so
  // nothing heard changes and the file is checked frame for frame as
  // always (D0k, 10 December 2026: the writer carries the tone offset, so
  // a locked tone plays exactly). Only as many are kept together as bring
  // the count to 31. -> how many samples given up
  function packBuzzTones(store) {
    var interner = store.samples;
    var lines = store.lines.list;
    var played = function (item, i) {
      var len = item.list.length;
      return i < len ? item.list[i] : item.list[item.loop + (i - item.loop) % (len - item.loop)];
    };
    var used = usage(store, 'sample');
    var count = Object.keys(used).length;
    var reach = {};
    var groups = {};
    var order = [];
    Object.keys(used).map(Number).forEach(function (id) {
      if (used[id].some(function (n) { return n.sampleFrom; })) return;
      var item = interner.list[id];
      var buzzTone = false;
      var key = item.list.map(function (lid) {
        var l = lines[lid];
        if (!(l.env && l.tone)) return lineKey(l);
        buzzTone = true;
        return lineKey(withFields(l, { pitch: 0 }));
      }).join('|') + '|' + item.loop;
      if (!buzzTone) return;
      reach[id] = Math.max.apply(null, used[id].map(function (n) { return n.to - n.from; }));
      if (!groups[key]) { groups[key] = []; order.push(key); }
      groups[key].push(id);
    });
    var given = 0;
    order.forEach(function (key) {
      var ids = groups[key];
      var i = 0;
      while (i < ids.length - 1 && count > SAMPLES) {
        // The members before the last take their reach, the last its list.
        var bin = [ids[i++]];
        var before = 0;
        while (i < ids.length && bin.length <= count - SAMPLES) {
          var last = bin[bin.length - 1];
          if (before + reach[last] + interner.list[ids[i]].list.length > LINES) break;
          before += reach[last];
          bin.push(ids[i++]);
        }
        if (bin.length < 2) continue;
        var list = [];
        var at = {};
        bin.forEach(function (id, k) {
          var item = interner.list[id];
          at[id] = list.length;
          if (k < bin.length - 1) for (var f = 0; f < reach[id]; f++) list.push(played(item, f));
          else list = list.concat(item.list);
        });
        var tail = bin[bin.length - 1];
        var loop = at[tail] + interner.list[tail].loop;
        var packed = interner.id({ list: list, loop: loop }, list.join(',') + '|' + loop);
        bin.forEach(function (id) { used[id].forEach(function (n) { n.sample = packed; n.sampleFrom = at[id]; }); });
        count -= bin.length - 1;
        given += bin.length - 1;
      }
    });
    return given;
  }

  // Still more than 31 samples after the locked tones' packing: any
  // samples, alike or not, kept together the same way (D0k, 10 December
  // 2026: PT3 as widely as possible), one after another in one sample,
  // each to as far as its notes play it (its loop played out) and the last
  // with its own lines and loop, all within one sample's 64 lines; each
  // note starts at its own line with the sample position effect. The
  // shortest first, so the most fit in each; only as many kept together as
  // bring the count to 31. A sample some note already starts partway into
  // is left as it is. Every frame is checked as always. -> how many
  // samples given up
  function packShort(store) {
    var interner = store.samples;
    var played = function (item, i) {
      var len = item.list.length;
      return i < len ? item.list[i] : item.list[item.loop + (i - item.loop) % (len - item.loop)];
    };
    var used = usage(store, 'sample');
    var count = Object.keys(used).length;
    var reach = {};
    var ids = Object.keys(used).map(Number).filter(function (id) {
      if (used[id].some(function (n) { return n.sampleFrom; })) return false;
      reach[id] = Math.max.apply(null, used[id].map(function (n) { return n.to - n.from; }));
      return interner.list[id].list.length <= LINES && reach[id] < LINES;
    });
    ids.sort(function (a, b) { return reach[a] - reach[b] || a - b; });
    var given = 0;
    var i = 0;
    while (i < ids.length - 1 && count > SAMPLES) {
      // The members before the last take their reach, the last its list.
      var bin = [ids[i++]];
      var before = 0;
      while (i < ids.length && bin.length <= count - SAMPLES) {
        var last = bin[bin.length - 1];
        if (before + reach[last] + interner.list[ids[i]].list.length > LINES) break;
        before += reach[last];
        bin.push(ids[i++]);
      }
      if (bin.length < 2) continue;
      var list = [];
      var at = {};
      bin.forEach(function (id, k) {
        var item = interner.list[id];
        at[id] = list.length;
        if (k < bin.length - 1) for (var f = 0; f < reach[id]; f++) list.push(played(item, f));
        else list = list.concat(item.list);
      });
      var tail = bin[bin.length - 1];
      var loop = at[tail] + interner.list[tail].loop;
      var packed = interner.id({ list: list, loop: loop }, list.join(',') + '|' + loop);
      bin.forEach(function (id) { used[id].forEach(function (n) { n.sample = packed; n.sampleFrom = at[id]; }); });
      count -= bin.length - 1;
      given += bin.length - 1;
    }
    return given;
  }

  function usage(store, what) {
    var out = {};
    store.notes.forEach(function (n) {
      var id = n[what];
      if (id < 0) return;
      (out[id] = out[id] || []).push(n);
    });
    return out;
  }

  // ---- the nearest (pt3-spec.md 16.4 step 9)

  // How far what a file plays is from the app's frames, at its largest:
  // in cents, a tone period (a channel heard with its tone on both sides)
  // and the envelope period (a channel heard with the envelope on both
  // sides), and in volume steps, a channel's level (0 where it is silent
  // or plays the envelope). -> { cents, levels }
  function nearness(want, got) {
    var cents = 0;
    var levels = 0;
    for (var f = 0; f < want.length; f++) {
      var a = want[f];
      var b = got[f];
      if (!b) continue;
      for (var c = 0; c < 3; c++) {
        var A = audibleOf(a, c);
        var B = audibleOf(b, c);
        if (!A && !B) continue;
        var la = A && !envFlagOf(a, c) ? levelOf(a, c) : 0;
        var lb = B && !envFlagOf(b, c) ? levelOf(b, c) : 0;
        if (Math.abs(la - lb) > levels) levels = Math.abs(la - lb);
        if (A && B && toneOnOf(a, c) && toneOnOf(b, c) && toneOf(a, c) !== toneOf(b, c)) {
          var d = centsApart(toneOf(a, c), toneOf(b, c));
          if (d > cents && d < Infinity) cents = d;
        }
        if (A && B && envFlagOf(a, c) && envFlagOf(b, c) && envOf(a) !== envOf(b)) {
          var e = centsApart(envOf(a), envOf(b));
          if (e > cents && e < Infinity) cents = e;
        }
      }
    }
    return { cents: cents, levels: levels };
  }

  // More samples than PT3 holds, even after the tails: the two closest
  // are merged, again and again, until 31 are left; the notes of the one
  // given up play the other from its start. Closest is measured over the
  // frames the given-up sample's notes play, at channel volume 15 and its
  // first note's pitch: a tone, noise or envelope switch that differs on
  // a frame heard counts most (16 steps), then the largest difference in
  // volume steps plus a tenth of the largest in cents, then the same
  // summed over the frames [A: the weights are a choice, the file is
  // measured and the export says the real figures]. -> how many merged
  function mergeNearest(store) {
    var interner = store.samples;
    var lines = store.lines.list;
    var periods = store.tuning.periods;
    var merged = 0;
    var played = function (item, i) {
      var len = item.list.length;
      return i < len ? item.list[i] : item.list[item.loop + (i - item.loop) % (len - item.loop)];
    };
    // What a sample plays frame by frame from line `from` (running totals
    // from 0, as a note starts them), for `len` frames.
    var heardOf = function (id, from, len) {
      var item = interner.list[id];
      var out = [];
      var vo = 0;
      var po = 0;
      var no = 0;
      for (var i = 0; i < from + len; i++) {
        var l = lines[played(item, i)];
        if (l.volumeSlide) vo = Math.max(-15, Math.min(15, vo + l.volumeSlide));
        po = l.pitchAcc ? po + l.pitch : l.pitch;
        no = l.offsetAcc ? no + l.noiseOffset : l.noiseOffset;
        if (i < from) continue;
        var level = l.env ? 0 : Math.max(0, Math.min(15, l.volume + vo));
        var on = l.env || level > 0;
        out.push({ on: on, tone: on && l.tone, noise: on && l.noise, env: on && l.env, level: on ? level : 0, pitch: po, noiseOffset: no, envOffset: l.envOffset });
      }
      return out;
    };
    for (;;) {
      var used = usage(store, 'sample');
      var ids = Object.keys(used).map(Number);
      if (ids.length <= SAMPLES) return merged;
      var info = {};
      ids.forEach(function (id) {
        var len = Math.max.apply(null, used[id].map(function (n) { return n.to - n.from; }));
        var from = used[id][0].sampleFrom || 0;
        var p = periods[Math.max(0, Math.min(NOTES - 1, used[id][0].note))] || 1;
        info[id] = { len: len, from: from, period: p, heard: heardOf(id, from, len), uses: used[id].length };
      });
      var best = null;
      ids.forEach(function (x) {
        var a = info[x];
        ids.forEach(function (y) {
          if (y === x) return;
          var b = heardOf(y, 0, a.len);
          var worst = 0;
          var sum = 0;
          for (var i = 0; i < a.len; i++) {
            var u = a.heard[i];
            var v = b[i];
            if (!u.on && !v.on) continue;
            var cost;
            if (u.tone !== v.tone || u.noise !== v.noise || u.env !== v.env) cost = 16;
            else {
              cost = Math.abs(u.level - v.level);
              if (u.tone && u.pitch !== v.pitch) cost += centsApart(Math.max(1, a.period + u.pitch), Math.max(1, a.period + v.pitch)) / 10;
              if (u.noise) cost += Math.abs(u.noiseOffset - v.noiseOffset);
              if (u.env) cost += Math.abs(u.envOffset - v.envOffset);
            }
            sum += cost;
            if (cost > worst) worst = cost;
          }
          // Ties: the sample with fewer notes is given up, then the later.
          if (!best || worst < best.worst - 1e-9 || (Math.abs(worst - best.worst) <= 1e-9 &&
              (sum < best.sum - 1e-9 || (Math.abs(sum - best.sum) <= 1e-9 && (a.uses < best.uses || (a.uses === best.uses && x > best.x)))))) {
            best = { x: x, y: y, worst: worst, sum: sum, uses: a.uses };
          }
        });
      });
      used[best.x].forEach(function (n) { n.sample = best.y; n.sampleFrom = 0; });
      merged++;
    }
  }

  // ---- the file

  // The cells of every slot, the patterns stored once, the positions.
  // -> { song: a PT3 song in the model's terms }
  function fileOf(tl, env, store, notes, opts) {
    // Samples and ornaments in the order first used, numbered from 0 (PT3 1)
    // and from 1 (0 is the empty ornament).
    var sampleNumber = {};
    var ornamentNumber = {};
    var samples = [];
    var ornaments = [{ name: '', loop: 0, steps: [0] }];
    var lines = store.lines.list;
    var noteAtRow = [{}, {}, {}];
    store.notes.forEach(function (n) {
      noteAtRow[n.channel][n.row] = n;
      if (sampleNumber[n.sample] === undefined) {
        sampleNumber[n.sample] = samples.length;
        var s = store.samples.list[n.sample];
        samples.push({ name: '', loop: s.loop, frames: s.list.map(function (id) { return modelLine(lines[id]); }) });
      }
      if (n.ornament >= 0 && ornamentNumber[n.ornament] === undefined) {
        ornamentNumber[n.ornament] = ornaments.length;
        var o = store.ornaments.list[n.ornament];
        ornaments.push({ name: '', loop: o.loop, steps: o.list.slice() });
      }
    });
    var patterns = [];
    var keys = {};
    var positions = [];
    var lastFrames = tl.rows.length ? tl.rows[tl.rows.length - 1].frames : 1;
    // Channel volume (feature `volume`): on a channel with any note below
    // 15, written on each pattern's first note and wherever it changes, so
    // a pattern does not depend on the one before (and the same bars are
    // stored once).
    var usesVolume = [0, 1, 2].map(function (c) {
      return store.notes.some(function (n) { return n.channel === c && n.volume !== undefined && n.volume !== 15; });
    });
    tl.slots.forEach(function (slot) {
      var channels = [[], [], []];
      var lastVolume = [null, null, null];
      slot.rows.forEach(function (row, r) {
        var prev = r > 0 ? slot.rows[r - 1] : tl.rows[row.index - 1];
        for (var c = 0; c < 3; c++) {
          var cell = {};
          var start = env.at[row.frame];
          if (start && start.channels.indexOf(c) !== -1) {
            cell.envelope = { shape: start.shape, period: start.period };
            // The slide on the last channel that starts it: each start
            // stops the slide, and the channels are read A, B, C.
            if (start.slide && c === Math.max.apply(null, start.channels)) cell.effects = (cell.effects || []).concat([start.slide]);
          }
          // The base noise period where the store sets one (compact-fit.js).
          // (A number from compact-fit.js, on channel A; { value, channel } from noiseBases.)
          var said = store.noiseAt ? store.noiseAt[row.index] : undefined;
          if (said !== undefined && c === (typeof said === 'object' ? said.channel : 0)) cell.noise = typeof said === 'object' ? said.value : said;
          var n = noteAtRow[c][row.index];
          if (n && n.from === row.frame) {
            // Sample and ornament on every note, so a pattern does not
            // depend on what played before it (nor on the loop).
            cell.sample = sampleNumber[n.sample];
            cell.ornament = n.ornament >= 0 ? ornamentNumber[n.ornament] : 0;
            cell.note = FIRST_NOTE + n.note;
            if (usesVolume[c] && n.volume !== lastVolume[c]) { cell.volume = n.volume; lastVolume[c] = n.volume; }
            if (n.sampleFrom) cell.effects = (cell.effects || []).concat([{ type: 'samplePosition', line: n.sampleFrom }]);
            if (n.ornamentFrom && n.ornament >= 0) cell.effects = (cell.effects || []).concat([{ type: 'ornamentPosition', step: n.ornamentFrom }]);
            if (n.glide) cell.effects = (cell.effects || []).concat([n.glide.fx]);
            if (n.gate) cell.effects = (cell.effects || []).concat([n.gate]);
          } else if (notes[c][row.index] === 'rest' && (r === 0 || notes[c][row.index - 1] !== 'rest')) {
            cell.note = 'off';
          }
          // The line's length, where it differs from the line before (a
          // pattern's first line says it always, but the song's very first
          // where the header says it); the loop's first line also where the
          // song's last line differs.
          if (c === 0) {
            var says = r === 0 || !prev || prev.frames !== row.frames;
            var speed = (says && !(slot.index === 0 && r === 0)) || (r === 0 && slot.index === tl.loopSlot && lastFrames !== row.frames);
            if (speed) cell.effects = (cell.effects || []).concat([{ type: 'speed', frames: row.frames }]);
          }
          channels[c].push(Object.keys(cell).length ? cell : null);
        }
        if (store.features && store.features.oneEffect) speedAlone(channels, channels[0].length - 1);
      });
      var pattern = { rows: slot.rows.length, channels: channels };
      var key = JSON.stringify(pattern);
      if (keys[key] === undefined) { keys[key] = patterns.length; patterns.push(pattern); }
      positions.push(keys[key]);
    });
    return {
      song: {
        title: opts.title || '', author: opts.author || '',
        speed: tl.rows.length ? tl.rows[0].frames : 1,
        positions: positions, loopPosition: tl.loopSlot,
        patterns: patterns, samples: samples, ornaments: ornaments
      }
    };
  }
  // One effect a line (feature `oneEffect`, D0k, 8 December 2026: a
  // tracker shows one effect column): where channel A's cell on line i
  // has the speed effect and another, the speed moves to a channel whose
  // cell has no effect (one with a cell first, else an empty one). The
  // speed applies to the whole song whichever channel carries it.
  function speedAlone(channels, i) {
    var a = channels[0][i];
    if (!a || !a.effects || a.effects.length < 2) return;
    var at = -1;
    for (var k = 0; k < a.effects.length; k++) if (a.effects[k].type === 'speed') at = k;
    if (at < 0) return;
    var to = -1;
    for (var c = 1; c < 3 && to < 0; c++) if (channels[c][i] && !channels[c][i].effects) to = c;
    for (c = 1; c < 3 && to < 0; c++) if (!channels[c][i]) to = c;
    if (to < 0) return;
    var fx = a.effects.splice(at, 1);
    if (!channels[to][i]) channels[to][i] = {};
    channels[to][i].effects = fx;
  }
  function modelLine(l) {
    var out = { tone: l.tone, noise: l.noise, env: l.env, volume: l.volume, pitch: l.pitch, noiseOffset: l.noiseOffset, volumeSlide: l.volumeSlide || 0 };
    if (!l.noise && l.envOffset) out.envOffset = l.envOffset;
    if (l.pitchAcc) out.pitchAccumulates = true;
    if (l.offsetAcc) out.offsetAccumulates = true;
    return out;
  }

  // ---- the reasons

  // Envelope starts PT3 cannot place, by the part that sounds with the
  // envelope there (the planner's lanes; none for blocks of cells).
  function betweenLines(list, lanes) {
    if (!list.length) return [];
    var parts = {};
    var order = [];
    list.forEach(function (x) {
      var lane = lanes && x.channel >= 0 && lanes[x.frame] ? lanes[x.frame][x.channel] : null;
      var part = lane ? lane.split('+').pop() : '';
      if (!parts[part]) { parts[part] = 0; order.push(part); }
      parts[part]++;
    });
    return order.map(function (p) { return { id: 'reason.between-lines', values: { n: parts[p], part: p } }; });
  }

  // Frames the check found different, when no other reason explains them:
  // each run of different frames is one change PT3 cannot place, named by
  // the part sounding where the run starts.
  function differing(flags, target) {
    var list = [];
    for (var f = 0; f < flags.length; f++) {
      if (flags[f] || (f > 0 && !flags[f - 1])) continue;
      var channel = -1;
      var r = target.frames[f];
      for (var c = 0; c < 3 && channel < 0; c++) if (audibleOf(r, c)) channel = c;
      list.push({ frame: f, channel: channel });
    }
    return betweenLines(list, target.lanes);
  }

  // ---------------------------------------------------------------- results

  // The volume a sample line needs, at channel volume 15, for each level
  // the chip is given: the line volume the file's volume table turns into
  // that level (the nearest where none does; the check would then refuse).
  function volumeMap(version) {
    var row = formats.pt3VolumeTable(version).table[15];
    var out = [];
    for (var v = 0; v < 16; v++) {
      var best = 0;
      for (var x = 0; x < 16; x++) if (Math.abs(row[x] - v) < Math.abs(row[best] - v)) best = x;
      out.push(best);
    }
    return out;
  }

  function reportOf(made) {
    return {
      path: 'fitted', fits: !!made.fits, way: made.way.join(','), samples: made.samples, ornaments: made.ornaments, folded: made.folded,
      patterns: made.patterns, positions: made.positions, frames: made.frames, exact: made.exact, cents: made.cents,
      splits: !!made.splits, tails: made.tails || 0, packed: made.packed || 0, merged: made.merged || 0, features: made.written || [],
      nearest: made.near ? made.nearest : undefined
    };
  }
  // A file that plays the song: the tuning first, as the cells path says it
  // (the shift, and the largest difference in pitch the file was measured
  // to play, which is never more than section 16.1's leftover error), then
  // what the writer says, then that it fits. `tuning` is section 16.1's
  // choice with that measured figure as `playedCents`; null for a song
  // still in its PT3 file's own table, which plays every period exactly.
  function given(made, tuning) {
    var said = tuning.chosen ? formats.pt3TuningReport(tuning.table, tuning.shift, made.cents, tuning.chosen) : { warnings: [], notes: [] };
    // The nearest says how far it is (help text P, pt3.export.nearest):
    // the cents rounded up to a whole one ("up to"), the volume steps.
    var last = made.near ? { id: 'nearest', values: { c: Math.ceil(made.nearest.cents - 1e-9), v: made.nearest.levels } } : { id: 'fits', values: {} };
    var notes = said.notes.concat(made.notes, [last]);
    var info = null;
    if (tuning.chosen) {
      info = {};
      Object.keys(tuning.chosen).forEach(function (k) { info[k] = tuning.chosen[k]; });
      info.playedCents = made.cents;
    }
    var out = { ok: true, bytes: made.bytes, files: [made.bytes], warnings: said.warnings.concat(made.warnings), notes: notes, tuning: info, report: reportOf(made) };
    if (made.near) out.nearest = { cents: made.nearest.cents, levels: made.nearest.levels };
    return out;
  }
  // A song PT3 cannot play exactly: nothing is written; the reasons, as
  // ids and values, between pt3.export.not-fit and pt3.export.not-fit-next.
  function refused(reasons, report) {
    var notes = [{ id: 'not-fit', values: {} }].concat(reasons, [{ id: 'not-fit-next', values: {} }]);
    return { ok: false, fits: false, error: 'PT3 cannot play this song exactly.', issues: reasons.map(function (r) { return r.id; }), reasons: reasons, notes: notes, report: report };
  }

  // PT3 for a song that fits it cleanly (EXP-012): the song's frames,
  // fitted, and given only when the file plays them exactly.
  // Can a PT3 file hold this? (core/frame.js) One chip, once a frame.
  // Its reasons are PT3's own ids (pt3.limit.chips is worded;
  // pt3.limit.extras is not yet).
  var HOLDS = Object.freeze({ chips: LIMIT.chips, extras: false, reasons: { chips: 'limit.chips', extras: 'limit.extras' } });
  function holds(heard) { return App.core.frame.canHold(HOLDS, heard); }

  function fitPT3(song, options) { return finish(fitPT3Steps(song, options)); }
  function* fitPT3Steps(song, options) {
    var t = song.target;
    var pre = [];
    // PT3's "can I hold this?" (core/frame.js): one chip; the writes
    // inside a frame are checked once the song is played, below.
    var chipsHeld = holds({ chips: t.chips });
    if (!chipsHeld.ok) pre.push({ id: chipsHeld.id, values: chipsHeld.values });
    if (t.rate !== LIMIT.rate) pre.push({ id: 'reason.showcase', values: { what: 'rate' } });
    // A song with moves (EDT-021) is fitted like any other: written where
    // its frames fit PT3's samples and effects exactly, else refused with
    // the fitter's reason (D0k, 8 December 2026; pt3-spec.md 16.4 step 6).
    if (pre.length) return refused(pre, { path: 'fitted', fits: false });
    var target = songTarget(song);
    var held = holds(target.heard);
    if (!held.ok) return refused([{ id: held.id, values: held.values }], { path: 'fitted', fits: false });
    var tuning = tuningOf(song, target.frames, t.clock);
    var bars = !(options && options.bars === false);
    var fitOpts = { tuning: tuning, volume: volumeMap(tuning.version), title: song.title, author: song.author, share: bars };
    fitOpts.tails = !(options && options.tails === false);
    var made = yield* orNearest(fitOpts, options, function* (o) {
      return yield* withSplits(target, o, options, function* (t) {
        var m = yield* fitTargetSteps(t, o);
        // Bar sharing (EXP-008, D0k, 2 December 2026): the same frames with a
        // pattern at every bar line too (each bar then stores its channels
        // once, pt3.js), kept where better() prefers it; the check is the
        // same read-back as for every fit.
        var barred = bars ? barTarget(song, t) : null;
        if (barred) {
          var split = yield* fitTargetSteps(barred, o);
          if ((split.fits || split.near) && better(split, m)) { m = split; m.bars = true; }
        }
        return m;
      });
    });
    var out = made.fits || made.near ? given(made, tuning) : refused(made.reasons, reportOf(made));
    if (out.ok && out.report) out.report.bars = made.bars ? 'all' : null;
    return out;
  }

  // The exact search (withFeatures); where it finds no file that plays
  // every frame, and the reason is not one of PT3's hard limits, the same
  // search again writing the nearest (pt3-spec.md 16.4 step 9, D0k,
  // 9 December 2026): the closest samples merged until 31 fit, an
  // envelope start between lines or a line longer than a sample written
  // as near as PT3 can, the file read back and played and its largest
  // difference measured (made.near, made.nearest { cents, levels }). The
  // hard limits stay refusals: more than 85 patterns, 255 positions or
  // 65,535 bytes (another player rate and more than one chip are refused
  // before any fit). `options.nearest` false: the exact search alone.
  // Between the two (10 December 2026, PT3 as widely as possible): where
  // the exact search finds no file, the same search again with any short
  // samples kept together (packShort), so a song that fits without it is
  // written exactly as before and only a song that did not fit changes;
  // the nearest keeps them together too, before it merges any.
  // `options.packing` false: neither (the tests' way of showing what the
  // other ways give alone).
  function* orNearest(fitOpts, options, run) {
    var made = yield* withFeatures(fitOpts, options, run);
    if (made.fits) return made;
    if ((made.reasons || []).some(function (r) { return r.id === 'reason.length'; })) return made;
    var copy = function (more) {
      var o = {};
      Object.keys(fitOpts).forEach(function (k) { o[k] = fitOpts[k]; });
      Object.keys(more).forEach(function (k) { o[k] = more[k]; });
      return o;
    };
    var packing = !(options && options.packing === false);
    if (packing) {
      var wide = yield* withFeatures(copy({ widePacking: true }), options, run);
      if (wide.fits) return wide;
    }
    if (options && options.nearest === false) return made;
    var near = yield* withFeatures(copy({ nearest: true, widePacking: packing }), options, run);
    return near.fits || near.near ? near : made;
  }

  // The scene's features (FEATURES) and the plain fit of before, each
  // checked frame for frame, and the best kept by better(): the closest
  // sound, then the most features, then the smaller file (D0k, 8 December
  // 2026, 23:44; ADR-0034). A feature is written only where it gives the
  // same frames; no frame is moved to make room for one. Where none fits,
  // the plain fit's reasons, as before. `options.features`: a feature set
  // to false is not tried (the tests' way of showing what each adds).
  // `options.plain` false: the features alone (for measuring what they
  // give).
  //
  // The tries with the features place notes in all eight ways (fitTarget),
  // so the way that finds the most features is found; and, where slides or
  // portamento are on, also with notes kept whole through a glide
  // (noteStarts' `glides`), and without slides and portamento, which change
  // where notes and samples fall and so may leave room for other features.
  function* withFeatures(fitOpts, options, run) {
    var features = featuresOf(options && options.features);
    var copy = function (f) {
      var o = {};
      Object.keys(fitOpts).forEach(function (k) { o[k] = fitOpts[k]; });
      o.features = f;
      // The ways each note's lines were written, kept for the fit's tries
      // with these features (encodeLines).
      o.encoded = {};
      return o;
    };
    var tries = [features];
    // Each note's lines in the form with the most features, even where
    // that takes more lines (encodeLines).
    if (features.volumeSlide || features.toneAcc || features.offsetAcc) {
      var lined = {};
      Object.keys(features).forEach(function (k) { lined[k] = features[k]; });
      lined.linesByFeatures = true;
      tries.push(lined);
    }
    if (features.slide || features.portamento) {
      var whole = {};
      var still = {};
      Object.keys(features).forEach(function (k) { whole[k] = features[k]; still[k] = features[k]; });
      whole.glideStarts = true;
      still.slide = false;
      still.portamento = false;
      tries.push(whole, still);
      // Also glides whose sound's pitch walks on top of them (walkingGlide),
      // a try of their own so the fit order decides where they are kept;
      // run only where the try before found such a glide.
      if (features.portamento && features.toneAcc) {
        var walking = {};
        Object.keys(whole).forEach(function (k) { walking[k] = whole[k]; });
        walking.walkingGlides = true;
        tries.push(walking);
      }
    }
    var some = FEATURES.some(function (k) { return k !== 'oneEffect' && features[k]; });
    var best = null;
    if (!(some && options && options.plain === false)) {
      // One effect a line is a way of placing, not a feature that changes
      // the samples: the plain fit follows it too.
      var placed = {};
      Object.keys(NO_FEATURES).forEach(function (k) { placed[k] = false; });
      placed.oneEffect = features.oneEffect;
      best = yield* run(copy(placed));
      if (!some) return best;
    }
    var plain = best;
    for (var i = 0; i < tries.length; i++) {
      if (tries[i].walkingGlides && !whole.walkFound) continue;
      var rich = yield* run(copy(tries[i]));
      // Where nothing fits, the plain fit's reasons are the ones given
      // (in the nearest, the nearest of them all).
      if (plain && !rich.fits && !(rich.near && fitOpts.nearest)) continue;
      if (better(rich, best)) best = rich;
    }
    return best;
  }

  // The fit as the song's rows give it; where that cannot be made, the same
  // frames on lines split inside the rows, finer each time, until one
  // fits (D0k, 8 December 2026: PT3 as widely as possible). The first that
  // fits is kept: a coarser split is the smaller file. Where none fits,
  // the reasons of the one that came nearest (no envelope start left
  // between lines, then the fewest samples). `options.splits` false: the
  // rows only, as before.
  //   1. where an envelope starts between two lines, and every 32 frames
  //      of a line longer than a sample holds;
  //   2. also where a channel starts to sound or switches its tone, noise
  //      or envelope on or off;
  //   3. also where a channel's volume rises or its tone moves to another
  //      note.
  function* withSplits(target, opts, options, fit) {
    var made = yield* fit(target);
    if (made.fits || (options && options.splits === false)) return made;
    var nearest = made;
    var levels = splitLevels(target);
    for (var i = 0; i < levels.length; i++) {
      if (!levels[i].length) continue;
      var t = {};
      Object.keys(target).forEach(function (k) { t[k] = target[k]; });
      t.splits = levels[i];
      var m = yield* fit(t);
      if (m.fits) return m;
      if (closer(m, nearest)) nearest = m;
    }
    return nearest;
  }
  function closer(a, b) {
    if (a.near || b.near) return better(a, b);
    var between = function (m) { return (m.reasons || []).some(function (r) { return r.id === 'reason.between-lines'; }); };
    if (between(a) !== between(b)) return !between(a);
    return a.samples < b.samples;
  }
  // The frames each level of withSplits splits at (each level's list holds
  // the one before).
  function splitLevels(target) {
    var frames = target.frames;
    var rowStart = {};
    target.rowStarts.forEach(function (f) { rowStart[f] = true; });
    var one = [];
    var two = [];
    var three = [];
    var lineFrom = 0;
    for (var f = 1; f < frames.length; f++) {
      if (rowStart[f]) lineFrom = f;
      else if ((f - lineFrom) % (LINES / 2) === 0) one.push(f);
      var a = frames[f - 1];
      var b = frames[f];
      if (b[13] !== NO_SHAPE) one.push(f);
      for (var c = 0; c < 3; c++) {
        if (!audibleOf(b, c)) continue;
        if (!audibleOf(a, c) || toneOnOf(a, c) !== toneOnOf(b, c) || noiseOnOf(a, c) !== noiseOnOf(b, c) || envFlagOf(a, c) !== envFlagOf(b, c)) two.push(f);
        else if ((!envFlagOf(b, c) && levelOf(b, c) > levelOf(a, c)) || (toneOnOf(b, c) && noteOfPeriod(toneOf(a, c)) !== noteOfPeriod(toneOf(b, c)))) three.push(f);
      }
    }
    two = one.concat(two);
    three = two.concat(three);
    return [one, two, three];
  }

  // The target with a pattern starting at every bar line of each block
  // (rows a beat times beats a bar, from the block's first row), or null
  // where that adds none.
  function barTarget(song, target) {
    var bar = formats.barRows ? formats.barRows(song) : 16;
    var rows = core.sequenceSong(song).rows;
    var starts = {};
    target.slotStarts.forEach(function (f) { starts[f] = true; });
    var added = false;
    rows.forEach(function (row) {
      if (row.row % bar === 0 && !starts[row.frame]) { starts[row.frame] = true; added = true; }
    });
    if (!added) return null;
    var out = {};
    Object.keys(target).forEach(function (k) { out[k] = target[k]; });
    out.slotStarts = Object.keys(starts).map(Number).sort(function (a, b) { return a - b; });
    return out;
  }

  // Register frames alone (the listening pieces): rows of options.rowFrames
  // frames, options.rowsPerPattern rows to a pattern, looping to
  // options.loopFrame; the app's own tuning on options.machine; parts named
  // from options.lanes where given.
  function fitFramesPT3(frames, options) {
    var o = options || {};
    var step = o.rowFrames || 6;
    var per = o.rowsPerPattern || 64;
    // A line lasts at most 255 frames (the speed is a byte) and a pattern
    // holds at most 100 lines.
    if (!(step >= 1 && step <= 255 && step === Math.floor(step))) throw new RangeError('fitFramesPT3: rowFrames must be 1 to 255');
    if (!(per >= 1 && per <= ROWS && per === Math.floor(per))) throw new RangeError('fitFramesPT3: rowsPerPattern must be 1 to ' + ROWS);
    var rowStarts = [];
    var slotStarts = [];
    for (var f = 0, r = 0; f < frames.length; f += step, r++) {
      rowStarts.push(f);
      if (r % per === 0) slotStarts.push(f);
    }
    var target = { frames: frames.map(function (x) { return Uint8Array.from(x); }), rowStarts: rowStarts, slotStarts: slotStarts, loopFrame: o.loopFrame || 0, lanes: o.lanes || null };
    var tuning = tuningOf(null, target.frames, core.machines.chipClock(o.machine || core.machines.listed()[0].id));
    var opts = { tuning: tuning, volume: volumeMap(tuning.version), title: o.title || '', author: o.author || '', tails: o.tails !== false };
    var made = finish(orNearest(opts, o, function* (x) { return yield* withSplits(target, x, o, function* (t) { return yield* fitTargetSteps(t, x); }); }));
    return made.fits || made.near ? given(made, tuning) : refused(made.reasons, reportOf(made));
  }

  formats.holds = formats.holds || {};
  formats.holds.pt3 = holds;
  formats.fitPT3 = fitPT3;
  formats.fitPT3Steps = fitPT3Steps;
  formats.fitFramesPT3 = fitFramesPT3;
  formats.comparePT3Frames = compareFrames;
  // The steps the compact form's fitter shares (compact-fit.js, ADR-0023):
  // the target, the lines and patterns, the envelope starts, where notes
  // start, storing once, loops, and the cells of the song.
  formats.pt3FitSteps = {
    songTarget: songTarget, timeline: timeline, envelopes: envelopes, noteStarts: noteStarts,
    Interner: Interner, longest: longest, place: place, shareExactly: shareExactly, usage: usage,
    fileOf: fileOf, nearest: nearest, LINES: LINES, STEPS: STEPS, FIRST_NOTE: FIRST_NOTE, NOTES: NOTES
  };
  // Which of two fits the PT3 fitter keeps (ADR-0034), for the tests.
  formats.pt3BetterFit = better;
})();
