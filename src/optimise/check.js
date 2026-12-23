// SPDX-License-Identifier: GPL-3.0-or-later
// The sound quality check (OPT-004; docs/08-sound-optimisation.md, "Sound
// quality check"): seven rules, each with its one-click fix. What is heard
// is what is checked: the levels and the needs of the noise and the
// envelope come from the sequencer's frames, the same ones every export is
// made from. In a block of parts the planner shares the one noise and the
// one buzz itself, and its fixes are the clash list's (src/allocator/
// fixes.js), so the two clash rules look only at blocks of cells.
//
//   App.optimise.checkSong(song) -> { findings, counts: { fix, better, idea } }
//   App.optimise.applyCheckFix(song, finding, { levelsOnly }) -> a new song
//             (Rebalance chosen by hand also sets the stereo, the Bass in
//             the centre; levelsOnly, as Check my song makes it, does not)
//   App.optimise.applySafeFixes(song) -> { song, applied, findings }
//
// A finding: { key, rule, severity, part, pattern, row, values, fix, safe }
// and, for the two clash rules, channels: the two channels' letters.
//   rule      out-of-tune, noise-clash, envelope-clash, too-loud,
//             quiet-part, fast-arp, echo-room, tab-reach (only when the
//             notation files are loaded)
//   severity  fix (sounds wrong), better (could sound nicer), idea
//             (optional): help text J, check.summary
//   part      tune, chords or bass in a song of parts; a, b or c (or
//             chip2-a ...) for a channel of cells; '' for the whole block
//   fix       octave-down, retime, soft-envelope, balance, rebalance,
//             slow-down, add-echo; null where no fix can be made here
//   safe      true for a fix that changes only levels, never a note, its
//             timing or its sound: Check my song makes these by itself
//
// Pure: no page. Loaded on first use (the optimise group).
'use strict';
(function () {
  var App = window.App = window.App || {};
  var core = App.core;
  var optimise = App.optimise = App.optimise || {};

  // Out of tune: more than 15 cents [P: docs/08-sound-optimisation.md].
  var CENTS_MOST = 15;
  // The checks' thresholds were set on the reference chip (the AY-3-8912,
  // core/chips.js): its sixteen levels as amplitudes, full level 1 [C: the
  // odd entries of its 32-step level table], and its top level (15).
  var REFERENCE = core.chips.reference();
  var LEVELS = REFERENCE.ay.levels.table.filter(function (x, i) { return i % 2 === 1; });
  var TOP = REFERENCE.ay.levels.curve.top;
  // Much quieter: 10 dB or more under the loudest part, which the ear hears
  // as about half as loud [P: the common rule of thumb that 10 dB is twice
  // or half as loud]. On the AY that is five levels under full [C: level 10
  // is 20 x log10(0.292) = -10.7 dB; level 11 is -8.6 dB].
  var QUIET_DB = 10;
  // Balance and Rebalance move levels by two: 3.9 dB at the top of the
  // scale [C: 20 x log10(0.636) = -3.9 dB], a little and still heard [A].
  var STEP = 2;
  // Two levels under full in dB: 3.9 [C: 20 x log10(0.635)].
  var STEP_DB = -20 * Math.log10(LEVELS[TOP - STEP]);
  // An echo plays six levels under the note it echoes [A: clearly softer,
  // 13.8 dB at the top, C: 20 x log10(0.205)], a beat after it starts.
  var ECHO_SOFTER = 6;
  // Severity order for the list.
  var ORDER = { fix: 0, better: 1, idea: 2 };
  var LETTERS = ['a', 'b', 'c'];
  var MELODIC = ['tune', 'chords', 'bass'];

  var copy = function (x) { return JSON.parse(JSON.stringify(x)); };
  var beatOf = function (song) { return song.rowsPerBeat || 4; };
  var barOf = function (song) { return beatOf(song) * (song.timeSignature ? song.timeSignature.beats : 4); };
  var loud = function (n) { return n.loudness === undefined ? TOP : n.loudness; };

  function channelName(song, c) {
    var S = core.songChips;
    var chips = Math.max(1, Math.round(core.songChips.cellAddresses(song.patterns[0]).length / S.CHANNELS));
    return chips > 1 ? 'chip' + (S.chipOf(c) + 1) + '-' + LETTERS[S.placeOf(c)] : LETTERS[S.placeOf(c)];
  }
  function channelIndex(song, name) {
    for (var c = 0; c < core.songChips.cellAddresses(song.patterns[0]).length; c++) if (channelName(song, c) === name) return c;
    return -1;
  }
  // The blocks the order plays, each once, in order.
  function played(song) {
    var seen = {};
    return song.positions.filter(function (p) { if (seen[p]) return false; seen[p] = true; return true; });
  }
  var hasParts = function (p) { return core.hasPartNotes && core.hasPartNotes(p); };
  // A channel's level in a frame: its volume, full while it plays a
  // repeating envelope; a one-shot envelope at the level it plays in that
  // frame (envLevels, one-shot-buzz spec 2.7).
  var ENV_LEVEL = typeof WeakMap === 'function' ? new WeakMap() : null;
  var levelOf = function (frame, c) {
    if (!(frame[8 + c] & 0x10)) return frame[8 + c] & 0x0f;
    var v = ENV_LEVEL ? ENV_LEVEL.get(frame) : undefined;
    return v === undefined ? TOP : v;
  };
  // The envelope's level frame by frame where its shape plays once: inside
  // the ramp the mean of the steps it passes in the frame, after it the
  // level the shape holds (0, or 15 for codes 11 and 13); a repeating
  // shape is left at full, as before. One ramp is 16 steps of 16 x period /
  // clock seconds each [P: docs/03-hardware-reference.md].
  function envLevels(frames, clock, rate) {
    if (!ENV_LEVEL || !(clock > 0) || !(rate > 0)) return;
    var shape = -1;
    var pos = 0;
    var level = function (sh, k) {
      var rises = sh >= 4 && sh <= 7 || sh === 13 || sh === 15;
      if (k < 16) return rises ? k : 15 - k;
      return sh === 11 || sh === 13 ? 15 : 0;
    };
    for (var f = 0; f < frames.length; f++) {
      var r = frames[f];
      if (r[13] !== 0xff) { shape = r[13] & 15; pos = 0; }
      var period = (r[11] | (r[12] << 8)) || 1;
      var n = clock / (16 * period * rate);
      if (shape >= 0 && core.isOneShotShape(shape) && ((r[8] | r[9] | r[10]) & 0x10)) {
        // The mean over the frame's span of steps, each step for the part of it the frame holds.
        var sum = 0;
        var end = pos + n;
        for (var x = pos; x < end;) {
          var k = Math.floor(x);
          if (k >= 16) { sum += level(shape, 16) * (end - x); break; }
          var next = Math.min(k + 1, end);
          sum += level(shape, k) * (next - x);
          x = next;
        }
        ENV_LEVEL.set(r, Math.round(sum / n * 1e6) / 1e6);
      }
      pos += n;
    }
  }

  // A note of a labelled block kept as written against `rule` (its record's
  // or its chord's keep, BGN-011) is not listed for that rule, and for no
  // other rule is it left out (D0k, 19 December 2026).
  function keptAgainst(pattern, address, row, rule) {
    return !!(pattern && pattern.labels && core.labels && row >= 0) && core.labels.keptAt(pattern, { address: address, column: 0, row: row }).indexOf(rule) !== -1;
  }
  // A finding on one channel's note (its channel and step) that note is kept against.
  function keptFinding(song, f) {
    if (f.rule === 'out-of-tune' || f.pattern === undefined || !song.patterns[f.pattern]) return false;
    var c = channelIndex(song, f.part);
    if (c < 0) return false;
    var row = f.cell ? f.cell.row : noteRow(song, f.pattern, c, f.row);
    return keptAgainst(song.patterns[f.pattern], core.songChips.addressOf(c), row, f.rule);
  }

  // ---- 1. out of tune

  function outOfTune(song, add) {
    var groups = {};
    var keys = [];
    var note = function (part, n, pattern, row) {
      var t = optimise.toneOf(song, n);
      if (Math.abs(t.cents) <= CENTS_MOST) return;
      var k = part + ':' + n;
      if (!groups[k]) { groups[k] = { part: part, note: n, cents: Math.abs(t.cents), n: 0, pattern: pattern, row: row }; keys.push(k); }
      groups[k].n++;
    };
    played(song).forEach(function (pi) {
      var p = song.patterns[pi];
      if (hasParts(p)) {
        MELODIC.forEach(function (part) { ((p.parts || {})[part] || []).forEach(function (n) { note(part, n.note, pi, n.row); }); });
        return;
      }
      core.songChips.forEachCells(p, function (ch, a, c) {
        ch.forEach(function (cell, row) { if (cell && typeof cell.note === 'number' && !keptAgainst(p, a, row, 'out-of-tune')) note(channelName(song, c), cell.note, pi, row); });
      });
    });
    keys.forEach(function (k) {
      var g = groups[k];
      var lower = g.note - 12;
      var can = lower >= core.NOTE_MIN && Math.abs(optimise.toneOf(song, lower).cents) <= CENTS_MOST;
      add({ key: 'out-of-tune:' + k, rule: 'out-of-tune', severity: 'fix', part: g.part, pattern: g.pattern, row: g.row,
        note: g.note, values: { cents: Math.round(g.cents), n: g.n }, fix: can ? 'octave-down' : null, safe: false });
    });
  }

  // ---- frames, and where each lies

  function framesOf(song) {
    var seq = core.sequenceSong(song);
    if (song.target) envLevels(seq.frames, song.target.clock, core.rateOf(song));
    // Only the song played once: a loop played again finds nothing new.
    var length = seq.loop && seq.loop.carried ? seq.loopFrame : seq.frames.length;
    var at = [];
    seq.rows.forEach(function (r, i) {
      var end = i + 1 < seq.rows.length ? seq.rows[i + 1].frame : seq.frames.length;
      for (var f = r.frame; f < end && f < length; f++) at[f] = r;
    });
    return { seq: seq, length: length, at: at };
  }

  // The row a channel's sounding note started on, in its block, or -1.
  function noteRow(song, pattern, c, row) {
    var ch = core.songChips.cellsOfChannel(song.patterns[pattern], c);
    for (var r = row; r >= 0; r--) if (ch[r] && typeof ch[r].note === 'number') return r;
    return -1;
  }

  // ---- 2 and 3. two channels needing the one noise or envelope differently

  function clashes(song, fr, add) {
    var same = { noise: function (a, b) { return a === b; }, envelope: function (a, b) { return a.period === b.period && a.shape === b.shape; } };
    ['noise', 'envelope'].forEach(function (what) {
      var open = {};      // 'c1-c2' -> run
      var close = function (k, f) {
        var run = open[k];
        delete open[k];
        var start = fr.at[run.from];
        var pattern = start.pattern;
        var a = noteRow(song, pattern, run.c1, start.row);
        var b = noteRow(song, pattern, run.c2, start.row);
        var later = b >= a ? run.c2 : run.c1;
        var from = Math.max(a, b);
        var rule = what === 'noise' ? 'noise-clash' : 'envelope-clash';
        var finding = { key: rule + ':' + pattern + ':' + start.row + ':' + k, rule: rule, severity: 'fix', part: channelName(song, later),
          channels: [channelName(song, run.c1), channelName(song, run.c2)], pattern: pattern, row: start.row,
          values: { frames: f - run.from }, fix: null, safe: false };
        if (from >= 0 && what === 'envelope') { finding.fix = 'soft-envelope'; finding.cell = { channel: later, row: from }; }
        if (from >= 0 && what === 'noise') {
          // Re-time: the later note to the first row after the clash, in its
          // block, with nothing written in between.
          var end = fr.at[f - 1];
          var to = end.row + 1 < song.patterns[pattern].rows ? end.row + 1 : -1;
          var ch = core.songChips.cellsOfChannel(song.patterns[pattern], later);
          var free = to > from && end.pattern === pattern && f < fr.length;
          for (var q = from + 1; free && q <= to; q++) if (ch[q]) free = false;
          if (free) { finding.fix = 'retime'; finding.move = { channel: later, from: from, to: to }; }
        }
        add(finding);
      };
      for (var f = 0; f < fr.length; f++) {
        var w = fr.seq.wants[f];
        var frame = fr.seq.frames[f];
        var now = {};
        if (w) {
          for (var c1 = 0; c1 < 3; c1++) {
            for (var c2 = c1 + 1; c2 < 3; c2++) {
              var x = w[c1] && w[c1][what];
              var y = w[c2] && w[c2][what];
              if (x === null || y === null || x === undefined || y === undefined) continue;
              if (levelOf(frame, c1) === 0 || levelOf(frame, c2) === 0 || same[what](x, y)) continue;
              var k = c1 + '-' + c2;
              now[k] = true;
              // A run stays within its block.
              if (open[k] && fr.at[open[k].from].position !== fr.at[f].position) close(k, f);
              if (!open[k]) open[k] = { c1: c1, c2: c2, from: f };
            }
          }
        }
        Object.keys(open).forEach(function (k2) { if (!now[k2]) close(k2, f); });
      }
      Object.keys(open).forEach(function (k3) { close(k3, fr.length); });
    });
  }

  // ---- 4. too loud: all three channels at full level for a beat or more

  function tooLoud(song, fr, add) {
    var seen = {};
    var from = -1;
    var rowsIn = 0;
    var lastRow = null;
    var end = function () {
      if (from >= 0 && rowsIn >= beatOf(song)) {
        var r = fr.at[from];
        if (!seen[r.pattern]) {
          seen[r.pattern] = true;
          add({ key: 'too-loud:' + r.pattern, rule: 'too-loud', severity: 'better', part: '', pattern: r.pattern, row: r.row,
            values: {}, fix: 'balance', safe: true });
        }
      }
      from = -1;
      rowsIn = 0;
      lastRow = null;
    };
    for (var f = 0; f < fr.length; f++) {
      var frame = fr.seq.frames[f];
      var full = levelOf(frame, 0) === 15 && levelOf(frame, 1) === 15 && levelOf(frame, 2) === 15;
      if (full && from >= 0 && fr.at[from].position !== fr.at[f].position) end();
      if (!full) { end(); continue; }
      if (from < 0) from = f;
      if (fr.at[f] !== lastRow) { rowsIn++; lastRow = fr.at[f]; }
    }
    end();
  }

  // ---- 5. a part much quieter than the others
  // A part's loudness is the loudness balance's own measure
  // (src/optimise/balance.js): the part played alone, its RMS over the
  // frames it sounds. Rebalance raises its notes by the levels that close
  // the gap to STEP levels under the loudest part, read on the AY's table
  // at the part's own level (the mean of its notes' peaks).

  function quietPart(song, fr, add) {
    var sum = {};
    var count = {};
    var first = {};
    var take = function (part, level, f) {
      if (!count[part]) { count[part] = 0; sum[part] = 0; first[part] = fr.at[f]; }
      count[part]++;
      sum[part] += level;
    };
    var runs = [{}, {}, {}];      // channel -> part -> { peak, from }
    var endRun = function (c, part) { var r = runs[c][part]; delete runs[c][part]; take(part, r.peak, r.from); };
    for (var f = 0; f < fr.length; f++) {
      var frame = fr.seq.frames[f];
      var lane = fr.seq.lanes[f];
      for (var c = 0; c < 3; c++) {
        var level = levelOf(frame, c);
        var who = [];
        if (level > 0) {
          if (lane) who = (lane[c] || '').split('+').filter(function (x) { return MELODIC.indexOf(x) !== -1; });
          else who = [channelName(song, c)];
        }
        Object.keys(runs[c]).forEach(function (part) { if (who.indexOf(part) === -1) endRun(c, part); });
        who.forEach(function (part) {
          var r = runs[c][part] || (runs[c][part] = { peak: 0, from: f });
          if (level > r.peak) r.peak = level;
        });
      }
    }
    for (var e = 0; e < 3; e++) Object.keys(runs[e]).forEach(function (part) { endRun(e, part); });
    var chips = Math.max(1, Math.round(core.songChips.cellAddresses(song.patterns[0]).length / 3));
    var nameOf = function (n) {
      if (MELODIC.indexOf(n) !== -1) return n;
      var m = /^(chip\d+-)?([ABC])$/.exec(n);
      if (!m) return null;
      return m[1] ? m[1] + m[2].toLowerCase() : chips > 1 ? 'chip1-' + m[2].toLowerCase() : m[2].toLowerCase();
    };
    var db = {};
    var order = [];
    optimise.partLoudness(song).parts.forEach(function (p) {
      var name = nameOf(p.part);
      if (name && isFinite(p.db)) { db[name] = p.db; order.push(name); }
    });
    if (order.length < 2) return;
    var best = null;
    order.forEach(function (p) { if (best === null || db[p] > db[best]) best = p; });
    order.forEach(function (p) {
      if (p === best) return;
      var gap = db[best] - db[p];
      if (gap < QUIET_DB) return;
      var at = first[p] || fr.at[0];
      var own = count[p] ? Math.max(1, Math.min(15, Math.round(sum[p] / count[p]))) : 15;
      var raise = raiseFor(own, gap - STEP_DB);
      var finding = { key: 'quiet-part:' + p, rule: 'quiet-part', severity: 'better', part: p, pattern: at.pattern, row: at.row,
        values: { db: Math.round(gap) }, fix: null, safe: true, raise: raise };
      if (raise > 0 && canRaise(song, p)) finding.fix = 'rebalance';
      add(finding);
    });
  }
  // The levels to raise a part at `level` by so it gains `want` dB, read on
  // the AY's table: the nearest, none if none gains anything.
  function raiseFor(level, want) {
    var best = 0;
    var bestOff = Math.abs(want);
    for (var k = 1; level + k <= 15; k++) {
      var off = Math.abs(20 * Math.log10(LEVELS[level + k] / LEVELS[level]) - want);
      if (off < bestOff) { best = k; bestOff = off; }
    }
    return best;
  }

  // True if some note of the part is under full level, so raising it is heard.
  function canRaise(song, part) {
    var c = channelIndex(song, part);
    return song.patterns.some(function (p) {
      if (c >= 0) return core.songChips.cellsOfChannel(p, c).some(function (cell) { return cell && typeof cell.note === 'number' && cell.volume !== undefined && cell.volume < 15; });
      return ((p.parts || {})[part] || []).some(function (n) { return loud(n) < 15; });
    });
  }

  // ---- 6. an arpeggio that steps every frame

  function fastArp(song, add) {
    if (!core.partSoundOf) return;
    var uses = {};
    played(song).forEach(function (pi) {
      var p = song.patterns[pi];
      if (!hasParts(p)) return;
      MELODIC.forEach(function (part) {
        var list = (p.parts || {})[part] || [];
        if (list.length && !uses[part]) uses[part] = { pattern: pi, row: list[0].row };
      });
    });
    // The Chords' own steps are how the chip plays a chord, not an arpeggio.
    ['tune', 'bass'].forEach(function (part) {
      if (!uses[part]) return;
      var arp = core.partSoundOf(song, part).sound.arp;
      if (!arp || arp.speed !== 1 || !arp.steps || arp.steps.length < 2) return;
      add({ key: 'fast-arp:' + part, rule: 'fast-arp', severity: 'idea', part: part, pattern: uses[part].pattern, row: uses[part].row,
        values: { n: arp.speed }, fix: 'slow-down', safe: false });
    });
  }

  // ---- 7. room for an echo after a Tune phrase

  // A note is an echo when it repeats the note before it, softer.
  var isEcho = function (list, i) { return i > 0 && list[i - 1].note === list[i].note && loud(list[i]) < loud(list[i - 1]); };

  function echoRoom(song, add) {
    played(song).forEach(function (pi) {
      var p = song.patterns[pi];
      if (!hasParts(p)) return;
      var list = ((p.parts || {}).tune || []).slice().sort(function (a, b) { return a.row - b.row; });
      list.forEach(function (n, i) {
        if (isEcho(list, i)) return;
        var end = n.row + n.length;
        var next = i + 1 < list.length ? list[i + 1].row : p.rows;
        if (next - end < barOf(song)) return;
        var row = Math.max(n.row + beatOf(song), end);
        add({ key: 'echo-room:' + pi + ':' + end, rule: 'echo-room', severity: 'idea', part: 'tune', pattern: pi, row: end,
          values: {}, fix: row < p.rows ? 'add-echo' : null, safe: false, echo: { of: n.row, row: row } });
      });
    });
  }

  // ---- 8. tab notes out of reach (NOT-009): a note no string of the staff's
  // tab reaches, shown an octave nearer. Only when the notation files are
  // loaded; no fix (the note is the author's to move), the finding opens it.

  function tabReach(song, add) {
    var nt = App.notation;
    if (!nt || !nt.buildScore || !nt.tabFrets || !nt.tabSetting || !nt.tabOutOfRange || !nt.staffChannel) return;
    var score;
    try { score = nt.buildScore(song, {}); } catch { return; }
    if (!score || !score.ok) return;
    var starts = [];
    var at = 0;
    song.positions.forEach(function (pi) { starts.push({ pattern: pi, from: at }); at += song.patterns[pi].rows; });
    var place = function (step) {
      for (var i = starts.length - 1; i >= 0; i--) if (step >= starts[i].from) return { pattern: starts[i].pattern, row: step - starts[i].from };
      return null;
    };
    score.staves.forEach(function (staff) {
      if (staff.kind !== 'pitched') return;
      var setting = nt.tabSetting(song, staff);
      if (!setting) return;
      var ch = nt.staffChannel(staff.id);
      var frets;
      try {
        frets = nt.tabFrets(staff, setting, score.rowsPerBar, ch === null ? null : nt.tabChords(song, ch, { kept: true }), score.key,
          ch === null ? null : nt.tabSlides(song, ch));
      } catch { return; }
      var part = ch === null ? staff.id : channelName(song, ch);
      nt.tabOutOfRange(frets).forEach(function (x) {
        var where = place(x.step);
        if (!where) return;
        add({ key: 'tab-reach:' + where.pattern + ':' + where.row + ':' + part, rule: 'tab-reach', severity: 'idea', part: part,
          pattern: where.pattern, row: where.row, values: { n: 1 }, fix: null, safe: false });
      });
    });
  }

  // ---- the check

  // ---- a buzz that plays once longer than the song's machine plays
  // (one-shot-buzz spec 2.3): it plays at period 65,535, and the sound is
  // named.
  function buzzTooLong(song, add) {
    var clock = song.target && song.target.clock;
    if (!(clock > 0)) return;
    var longest = core.buzzLongestSeconds(clock);
    var ps = core.partSoundsOf(song);
    Object.keys(ps).forEach(function (part) {
      var v = ps[part];
      if (!v || typeof v !== 'object' || !v.sound || part === 'drums') return;
      var vs = core.soundForm.settingsOf(v.sound);
      var list = [vs].concat((vs.ranges || []).map(function (r) { return r.sound; }));
      var b = list.filter(function (x) { return x && x.buzz && core.isOneShotShape(x.buzz.shape) && x.buzz.seconds > longest; })[0];
      if (!b) return;
      add({ key: 'buzz-too-long:' + part, rule: 'buzz-too-long', severity: 'better', part: part,
        pattern: song.positions[0] || 0, row: 0, values: { sound: v.name, seconds: b.buzz.seconds, longest: Math.floor(longest * 1000) / 1000 }, fix: null, safe: false });
    });
    // A palette sound a note plays in (EDT-027) is held to the same limit, and named.
    ((song.palette && song.palette.sounds) || []).forEach(function (e) {
      if (!e || e.kind !== 'tone' || !e.sound || e.part !== undefined || !core.paletteUsed(song, e.id)) return;
      var es = core.soundForm.settingsOf(e.sound);
      var own = [es].concat((es.ranges || []).map(function (r) { return r.sound; }));
      var long = own.filter(function (x) { return x && x.buzz && core.isOneShotShape(x.buzz.shape) && x.buzz.seconds > longest; })[0];
      if (!long) return;
      add({ key: 'buzz-too-long:palette:' + e.id, rule: 'buzz-too-long', severity: 'better', part: 'tune',
        pattern: song.positions[0] || 0, row: 0, values: { sound: e.name, seconds: long.buzz.seconds, longest: Math.floor(longest * 1000) / 1000 }, fix: null, safe: false });
    });
  }

  // Each frame's level on each channel as Check my song counts it.
  optimise.heardLevels = function (song) {
    var fr = framesOf(song);
    return fr.seq.frames.map(function (r) { return [levelOf(r, 0), levelOf(r, 1), levelOf(r, 2)]; });
  };

  function checkSong(song) {
    var findings = [];
    var keys = {};
    var add = function (f) { if (!keys[f.key] && !keptFinding(song, f)) { keys[f.key] = true; findings.push(f); } };
    outOfTune(song, add);
    var fr = framesOf(song);
    clashes(song, fr, add);
    tooLoud(song, fr, add);
    quietPart(song, fr, add);
    fastArp(song, add);
    echoRoom(song, add);
    tabReach(song, add);
    buzzTooLong(song, add);
    var position = {};
    song.positions.forEach(function (p, i) { if (position[p] === undefined) position[p] = i; });
    findings.sort(function (a, b) {
      return ORDER[a.severity] - ORDER[b.severity] || (position[a.pattern] || 0) - (position[b.pattern] || 0) || a.row - b.row;
    });
    var counts = { fix: 0, better: 0, idea: 0 };
    findings.forEach(function (f) { counts[f.severity]++; });
    return { findings: findings, counts: counts };
  }

  // ---- the fixes

  // options: { levelsOnly } (Check my song's own pass: Rebalance changes
  // levels only, and the stereo is left as it is).
  function applyCheckFix(song, f, options) {
    var levelsOnly = !!(options && options.levelsOnly);
    var s = copy(song);
    var c = channelIndex(s, f.part);
    switch (f.fix) {
      case 'octave-down':
        s.patterns.forEach(function (p) {
          if (c >= 0) core.songChips.cellsOfChannel(p, c).forEach(function (cell) { if (cell && cell.note === f.note) cell.note -= 12; });
          else ((p.parts || {})[f.part] || []).forEach(function (n) { if (n.note === f.note) n.note -= 12; });
        });
        break;
      case 'retime': {
        var ch = core.songChips.cellsOfChannel(s.patterns[f.pattern], f.move.channel);
        ch[f.move.to] = ch[f.move.from];
        ch[f.move.from] = null;
        break;
      }
      case 'soft-envelope': {
        var cell = core.songChips.cellsOfChannel(s.patterns[f.pattern], f.cell.channel)[f.cell.row];
        cell.envelope = 'off';
        break;
      }
      case 'balance': {
        var p = s.patterns[f.pattern];
        if (hasParts(p)) {
          ['chords', 'bass'].forEach(function (part) {
            ((p.parts || {})[part] || []).forEach(function (n) { n.loudness = Math.max(1, loud(n) - STEP); });
          });
        } else {
          // Channel A kept; the others' notes in the block two levels down.
          core.songChips.forEachCells(p, function (chn, a, ci) {
            if (core.songChips.placeOf(ci) === 0) return;
            chn.forEach(function (x) { if (x && typeof x.note === 'number') x.volume = Math.min(x.volume === undefined ? 15 : x.volume, 15 - STEP); });
          });
        }
        break;
      }
      case 'rebalance':
        s.patterns.forEach(function (pat) {
          if (c >= 0) {
            core.songChips.cellsOfChannel(pat, c).forEach(function (x) {
              if (x && typeof x.note === 'number' && x.volume !== undefined) x.volume = Math.min(15, x.volume + f.raise);
            });
          } else {
            ((pat.parts || {})[f.part] || []).forEach(function (n) {
              if (n.loudness === undefined) return;
              var to = Math.min(15, n.loudness + f.raise);
              if (to === 15) delete n.loudness; else n.loudness = to;
            });
          }
        });
        // Chosen by hand, Rebalance also puts the Bass in the centre, the
        // one time besides an import that the stereo is set for the user.
        if (!levelsOnly) s = optimise.applyStereo(s, optimise.fitStereo(s));
        break;
      case 'slow-down': {
        var own = core.partSoundOf(s, f.part);
        var sound = copy(own.sound);
        sound.arp.speed = 2;
        core.setPartSound(s, f.part, { id: own.id, name: own.name, sound: core.soundForm.store(sound, s.target.clock) });
        break;
      }
      case 'add-echo': {
        var block = s.patterns[f.pattern];
        var tune = block.parts.tune;
        var of = tune.filter(function (n) { return n.row === f.echo.of; })[0];
        var echo = { row: f.echo.row, length: Math.min(of.length, block.rows - f.echo.row), note: of.note, loudness: Math.max(1, loud(of) - ECHO_SOFTER) };
        tune.push(echo);
        tune.sort(function (a, b) { return a.row - b.row; });
        break;
      }
      default:
        throw new Error('there is no fix for that finding');
    }
    return s;
  }

  // Check my song: every safe fix made, in one new song.
  function applySafeFixes(song) {
    var s = song;
    var applied = [];
    var first = checkSong(song);
    first.findings.forEach(function (f) {
      if (!f.safe || !f.fix) return;
      s = applyCheckFix(s, f, { levelsOnly: true });
      applied.push(f);
    });
    if (!applied.length) return { song: s, applied: applied, findings: first.findings };
    // A raise is worked out on the chip's table of levels, which the measured
    // loudness follows only closely: when a safe fix leaves its own finding
    // standing, it is made again on what is measured now (at most three more
    // times), so Check my song does not hand back what it just fixed.
    var found = checkSong(s).findings;
    for (var again = 0; again < 3; again++) {
      var left = found.filter(function (f) { return f.safe && f.fix && applied.some(function (a) { return a.key === f.key; }); });
      if (!left.length) break;
      left.forEach(function (f) { s = applyCheckFix(s, f, { levelsOnly: true }); });
      found = checkSong(s).findings;
    }
    return { song: s, applied: applied, findings: found };
  }

  optimise.CENTS_MOST = CENTS_MOST;
  optimise.checkSong = checkSong;
  optimise.applyCheckFix = applyCheckFix;
  optimise.applySafeFixes = applySafeFixes;
})();
