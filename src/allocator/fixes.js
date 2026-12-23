// SPDX-License-Identifier: GPL-3.0-or-later
// Clash fixes (Simple slice 9; BGN-011, SND-008, SND-015, VCH-010; roadmap
// M4.14). The rules are docs/design/clash-fixes.md: a fix is a change the
// planner makes to a note the user wrote that can be heard as different
// from what was written (section 1). For each clash the gentlest fix that
// works is used (section 2); an undone fix moves on to the next gentlest,
// and with none left the note is kept as written and needs the user's
// choice, with the room map's suggestions. The song keeps the notes as
// written: the fixes are worked out again from it whenever it is asked,
// never saved as edits (section 4).
//
// Pure: no page, no sound output. Loaded with the planner.
//
//   App.allocator.clashFixes(song, options)  -> { fixes, count, choices, liteRows }
//   App.allocator.fixedBlockPlan(song, patternIndex, speed, options) -> planner input
//   App.allocator.applySuggestion(song, fix, suggestion) -> a new song
//
// options: { undone: { key: [kinds undone, in order] }, off: true for the
// notes as written, kept: { key: true } the things kept as written (a
// labelled block's keep marks, BGN-011: never changed; the part that took
// their room is fixed instead, and two kept things that clash need the
// user's choice), held: { key: true } the things a Pro edit writes as typed
// (answers.md Q2; D0k, 23 December 2026: the planner never changes the
// user's notes, any clash left is shown, not fixed): never changed, never
// the one fixed for another, and no choice written for them (the clash is
// found again by core.planEdits.clashes) }. The fix objects are set out in docs/02-architecture.md
// ("src/allocator/fixes.js").
'use strict';
(function () {
  var App = window.App = window.App || {};
  var allocator = App.allocator = App.allocator || {};
  var core = App.core;

  // How far later a note or hit is looked for a place with room, for a
  // suggestion: the room map's own reach (roll-model.js) [A: two beats].
  var LATEST = 8;

  function copy(x) { return JSON.parse(JSON.stringify(x)); }
  var stepsPerBar = App.core.small.stepsPerBar;
  function plan(input) { return allocator.plan(input); }

  // ---- one block's clashes, as the planner leaves them

  // Which entry of a list (input order) sounds at frame f: the newest started.
  function entryAt(list, f) {
    var best = -1;
    for (var i = 0; i < list.length; i++) {
      var n = list[i];
      if (n.on <= f && f < n.off && (best < 0 || n.on >= list[best].on)) best = i;
    }
    return best;
  }

  function listOf(input, part) {
    var p = input.parts[part];
    if (!p) return [];
    return part === 'chords' ? p.chords : p.notes;
  }

  // The frames of each note played as its sound's Lite version.
  function liteFrames(input, r) {
    var out = {};
    r.report.decisions.forEach(function (d) {
      if (d.what !== 'lite') return;
      var list = listOf(input, d.part);
      for (var f = d.frames[0]; f <= d.frames[1]; f++) {
        var i = entryAt(list, f);
        if (i < 0) continue;
        var k = d.part + ':' + i;
        if (!out[k]) out[k] = { part: d.part, index: i, frames: [] };
        out[k].frames.push(f);
      }
    });
    return out;
  }

  function stepFrames(b, row) { return b.starts[row + 1] - b.starts[row]; }

  // The notes the planner plays without their hiss where it had some to
  // lose (whole-note hiss, D0k, 8 December 2026): { part, index } each, by
  // their place in the input. A note whose every frame of hiss another part
  // took anyway (a one-frame pick under a Kick) is as it always was.
  function hisslessNotes(r) {
    return r.report.decisions.filter(function (d) { return d.what === 'no-hiss' && d.cut > 0; }).map(function (d) { return { part: d.part, index: d.note }; });
  }
  var hissless = function (r, part, index) { return hisslessNotes(r).some(function (x) { return x.part === part && x.index === index; }); };

  // A hit that has no tone of its own and was not heard at all because a
  // hit on an earlier step held the one hiss. Two drums written on the same
  // step are the kit playing, not a clash.
  function silencedHits(r) {
    var out = [];
    (r.report.hits || []).forEach(function (h, i) {
      // A roll's quick hits go with their written hit (7 December 2026).
      if (h && h.rollOf !== undefined) return;
      if (h && h.sounding > 0 && h.heard === 0 && h.rivals.some(function (on) { return on !== h.on; })) out.push(i);
    });
    return out;
  }

  // A chord heard on no channel, its notes not all played by the Tune or
  // the Bass (sharing a note is a way, not a fix).
  function chordsLeftOut(input, r) {
    var out = [];
    listOf(input, 'chords').forEach(function (c, i) {
      for (var f = c.on; f < Math.min(c.off, r.lanes.length); f++) {
        if (r.lanes[f].some(function (l) { return l && l.split('+').indexOf('chords') !== -1; })) return;
      }
      var shared = {};
      r.report.decisions.forEach(function (d) { if (d.what === 'shared' && d.chord === i) shared[d.note] = true; });
      if (c.notes.every(function (n) { return shared[n]; })) return;
      out.push(i);
    });
    return out;
  }

  // ---- the block

  // given (optional): { input, parts }, the block's planner input and its
  // written notes in the shape of a block of parts, where the caller has
  // them already (a labelled block's writer: its intent and the input it
  // writes from, core.planCells.writtenAt).
  function blockOf(song, patternIndex, speed, given) {
    var pattern = song.patterns[patternIndex];
    var parts = given ? given.parts : pattern.parts || {};
    var chordRows = [];
    (parts.chords || []).forEach(function (n) { if (chordRows.indexOf(n.row) === -1) chordRows.push(n.row); });
    chordRows.sort(function (x, y) { return x - y; });
    return {
      song: song, pattern: patternIndex, rows: pattern.rows, parts: parts, chordRows: chordRows,
      starts: core.rowStarts(song, patternIndex, speed),
      input: given ? given.input : core.blockPlan(song, patternIndex, speed)
    };
  }
  function hasNotes(parts) { return Object.keys(parts || {}).some(function (k) { return Array.isArray(parts[k]) && parts[k].length > 0; }); }

  // The note of the song an entry of the input is: its index in the part's
  // list, and its step (a chord: its first note).
  function songNote(b, part, index) {
    if (part === 'chords') {
      var row = b.chordRows[index];
      var first = -1;
      (b.parts.chords || []).forEach(function (n, i) { if (first < 0 && n.row === row) first = i; });
      return { index: first, row: row, key: b.pattern + ':chords:r' + row };
    }
    var n = b.parts[part][index];
    return { index: index, row: n.row, key: b.pattern + ':' + part + ':' + index };
  }

  function lengthOf(b, part, index) {
    if (part === 'chords') {
      var row = b.chordRows[index];
      var end = row;
      b.parts.chords.forEach(function (n) { if (n.row === row) end = Math.max(end, n.row + n.length); });
      return end - row;
    }
    return b.parts[part][index].length;
  }

  // The gentlest length that leaves at most one step of Lite: never below
  // half the written length, and never below 1 step. -1: none.
  function shortestFit(b, lite, part, index, row) {
    var written = Math.min(lengthOf(b, part, index), b.rows - row);
    var least = Math.max(1, Math.ceil(written / 2));
    for (var l = written - 1; l >= least; l--) {
      var end = b.starts[row + l];
      var left = lite.frames.filter(function (f) { return f < end; }).length;
      if (left <= stepFrames(b, row)) return l;
    }
    return -1;
  }

  function hitMoved(input, b, index, row) {
    var out = copy(input);
    hitTo(out, b, index, row);
    return out;
  }

  // A written hit put on `row`, its roll's quick hits with it,
  // spaced through the new step as core.blockPlan spaces them (a quick hit
  // the new step has no frame for plays on its last).
  function hitTo(out, b, index, row) {
    var hits = out.parts.drums.hits;
    hits[index].on = b.starts[row];
    var roll = (b.parts.drums[index] || {}).roll;
    if (!roll) return;
    var offs = core.rollFrames(stepFrames(b, row), roll);
    var k = 1;
    hits.forEach(function (h) {
      if (h.rollOf !== index) return;
      h.on = b.starts[row] + offs[Math.min(k, offs.length - 1)];
      k++;
    });
  }

  function sameDrumAt(b, index, row) {
    var drums = b.parts.drums || [];
    var mine = drums[index];
    return drums.some(function (h, i) { return i !== index && h.row === row && h.drum === mine.drum; });
  }

  // A drum moved one step, later first, then earlier [A: later keeps the
  // beat's downbeats where they are]; kept when the hit is heard there and
  // no other hit is left silent by it.
  function tryMove(input, b, index, before) {
    var row = b.parts.drums[index].row;
    var tries = [[row + 1, 'later'], [row - 1, 'earlier']];
    for (var t = 0; t < tries.length; t++) {
      var to = tries[t][0];
      if (to < 0 || to >= b.rows || sameDrumAt(b, index, to)) continue;
      var moved = hitMoved(input, b, index, to);
      var r = plan(moved);
      var after = silencedHits(r).filter(function (i) { return i !== index; });
      if (r.report.hits[index].heard > 0 && after.length <= before.filter(function (i) { return i !== index; }).length) {
        return { input: moved, direction: tries[t][1] };
      }
    }
    return null;
  }

  // ---- suggestions for a note that needs the user's choice: the room
  // map's two ("Start {n} steps later", "Make it {n} steps shorter"), each
  // worked out with the planner on the notes as written.

  function fits(problem, input, b, r) {
    if (problem.kind === 'silenced') return r.report.hits[problem.index].heard > 0;
    if (problem.kind === 'left-out') return chordsLeftOut(input, r).indexOf(problem.index) === -1;
    if (problem.kind === 'not-heard') return !r.report.suggestions.some(function (x) { return x.part === problem.part && x.note === problem.index; });
    if (problem.kind === 'no-hiss') return !hissless(r, problem.part, problem.index);
    var lite = liteFrames(input, r)[problem.part + ':' + problem.index];
    return !lite || lite.frames.length <= stepFrames(b, problem.row);
  }

  function withEntry(input, b, problem, row, length) {
    var out = copy(input);
    if (problem.part === 'drums') { hitTo(out, b, problem.index, row); return out; }
    var e = listOf(out, problem.part)[problem.index];
    e.on = b.starts[row];
    e.off = b.starts[Math.min(b.rows, row + length)];
    return out;
  }

  function suggestionsFor(b, problem) {
    var out = [];
    var written = b.input;
    var length = problem.part === 'drums' ? 1 : Math.min(lengthOf(b, problem.part, problem.index), b.rows - problem.row);
    for (var k = 1; k <= LATEST && problem.row + k < b.rows; k++) {
      if (problem.part === 'drums' && sameDrumAt(b, problem.index, problem.row + k)) continue;
      var moved = withEntry(written, b, problem, problem.row + k, Math.min(length, b.rows - problem.row - k));
      if (fits(problem, moved, b, plan(moved))) { out.push({ kind: 'later', steps: k }); break; }
    }
    if (problem.part !== 'drums') {
      for (var l = length - 1; l >= 1; l--) {
        var short = withEntry(written, b, problem, problem.row, l);
        if (fits(problem, short, b, plan(short))) { out.push({ kind: 'shorter', length: l }); break; }
      }
    }
    return out;
  }

  // ---- the ladder (section 2)

  function work(song, patternIndex, speed, options) {
    var o = options || {};
    var undone = o.undone || {};
    var kept = o.kept || {};
    var held = o.held || {};
    var b = blockOf(song, patternIndex, speed, o.given);
    var input = copy(b.input);
    var fixes = [];
    if (o.off || !(o.given ? hasNotes(b.parts) : core.hasPartNotes(song.patterns[patternIndex]))) return { input: b.input, fixes: fixes, drop: [] };
    var r0 = plan(b.input);
    var bar = function (row) { return Math.floor(row / stepsPerBar(song)) + 1; };
    var dropChords = [];

    var problems = [];
    var silenced = silencedHits(r0);
    silenced.forEach(function (i) { problems.push({ kind: 'silenced', part: 'drums', index: i }); });
    var lite = liteFrames(b.input, r0);
    Object.keys(lite).forEach(function (k) {
      var l = lite[k];
      var at = songNote(b, l.part, l.index);
      if (l.frames.length > stepFrames(b, at.row)) problems.push({ kind: 'lite', part: l.part, index: l.index, lite: l });
    });
    chordsLeftOut(b.input, r0).forEach(function (i) { problems.push({ kind: 'left-out', part: 'chords', index: i }); });
    r0.report.suggestions.forEach(function (x) { problems.push({ kind: 'not-heard', part: x.part, index: x.note }); });
    // A note played without its hiss, whole (D0k, 8 December 2026): named
    // as a fix; undone, the part that took the hiss is fixed instead where
    // it can be (step 7), else the user's choice.
    hisslessNotes(r0).forEach(function (x) {
      if (b.parts[x.part] || x.part === 'chords') problems.push({ kind: 'no-hiss', part: x.part, index: x.index });
    });

    problems.forEach(function (p) {
      var at = p.part === 'drums' ? { index: p.index, row: b.parts.drums[p.index].row, key: b.pattern + ':drums:' + p.index } : songNote(b, p.part, p.index);
      p.row = at.row;
      var refused = undone[at.key] || [];
      // A kept thing is never changed (BGN-011): none of its own fixes is tried.
      var isKept = kept[at.key] === true || held[at.key] === true;
      var free = function (kind) { return !isKept && refused.indexOf(kind) === -1; };
      var fix = { key: at.key, pattern: b.pattern, part: p.part, index: at.index, row: at.row, bar: bar(at.row), length: p.part === 'drums' ? 1 : lengthOf(b, p.part, p.index) };
      var listed = function (kind, extra) {
        fix.kind = kind;
        Object.keys(extra || {}).forEach(function (k) { fix[k] = extra[k]; });
        fixes.push(fix);
      };
      // A kept thing nothing else gives way for stays as written and is not
      // listed (the user kept it), but where the thing that took its room is
      // kept too, both stay and the clash needs the user's choice, naming
      // the other (D0k, 23 December 2026).
      var choice = function () {
        // Held as typed (a Pro edit): the clash is shown, not written.
        if (held[at.key] === true && kept[at.key] !== true) return;
        if (!isKept) { listed('choice', { was: p.kind, suggestions: suggestionsFor(b, p) }); return; }
        var rival = keptRival(p);
        if (rival) listed('choice', { was: p.kind, with: rival, suggestions: suggestionsFor(b, p) });
      };
      // Step 7: a Tune or Bass note is never left out. With nothing safe
      // left for it, it is kept as written, and the part that took its
      // room is the one fixed (steps 2, 3 and 6); failing that, the user's
      // choice.
      var keptOrChoice = function () {
        var other = (p.part === 'tune' || p.part === 'bass') ? fixOther(p, at) : null;
        if (!other) { choice(); return; }
        input = other.input;
        if (other.drop !== undefined) dropChords.push(other.drop);
        fixes.push(other.fix);
      };

      if (p.kind === 'silenced') {
        var drum = b.input.parts.drums.hits[p.index].drum;
        if (free('moved')) {
          var moved = tryMove(input, b, p.index, silenced);
          if (moved) { input = moved.input; listed('moved', { direction: moved.direction, drum: drum }); return; }
        }
        if (free('silenced')) listed('silenced', { drum: drum });
        else choice();
        return;
      }
      if (p.kind === 'lite') {
        var name = core.partSoundOf(song, p.part).name;
        if (free('lite')) { listed('lite', { steps: Math.ceil(p.lite.frames.length / stepFrames(b, at.row)), which: 'buzz', sound: name }); return; }
        if (free('shortened')) {
          var l = shortestFit(b, p.lite, p.part, p.index, at.row);
          if (l > 0) {
            var written = Math.min(lengthOf(b, p.part, p.index), b.rows - at.row);
            listOf(input, p.part)[p.index].off = b.starts[at.row + l];
            listed('shortened', { steps: written - l });
            return;
          }
        }
        if (p.part === 'chords' && free('left-out')) { dropChords.push(p.index); listed('left-out'); return; }
        keptOrChoice();
        return;
      }
      if (p.kind === 'left-out') {
        if (free('left-out')) listed('left-out');
        else choice();
        return;
      }
      if (p.kind === 'no-hiss') {
        if (free('no-hiss')) { listed('no-hiss', { sound: core.partSoundOf(song, p.part).name, which: 'hiss' }); return; }
        keptOrChoice();
        return;
      }
      keptOrChoice();
    });

    // The input as it will be played: the chords left out so far removed
    // (and one more, when one is being tried).
    function played(inp, alsoDrop) {
      var drop = alsoDrop === undefined ? dropChords : dropChords.concat([alsoDrop]);
      if (!drop.length || !inp.parts.chords) return inp;
      var out = copy(inp);
      var kept = out.parts.chords.chords.filter(function (c, i) { return drop.indexOf(i) === -1; });
      if (kept.length) out.parts.chords.chords = kept;
      else delete out.parts.chords;
      return out;
    }

    // Step 7 for a Tune or Bass note p: the parts whose notes or hits sound
    // over it (for a note played Lite, only the part that held the buzz)
    // are tried in turn, drums first, each by the gentlest of: a hit moved
    // one step, a note shortened (never below half its written length, a
    // Tune or Bass note never below 1 step), a chord left out. A change is
    // kept when the note then fits. -> { input, fix, drop } or null.
    function fixOther(p, at) {
      var mine = listOf(b.input, p.part)[p.index];
      var holders = null;
      if (p.kind === 'lite') {
        holders = {};
        r0.report.decisions.forEach(function (d) {
          if (d.what === 'lite' && d.part === p.part && d.to && d.frames[0] < mine.off && d.frames[1] >= mine.on) holders[d.to] = true;
        });
      }
      var problem = { kind: p.kind, part: p.part, index: p.index, row: at.row };
      var works = function (inp) { var x = played(inp); return fits(problem, x, b, plan(x)); };
      var parts = ['drums', 'chords', 'tune', 'bass'].filter(function (q) { return q !== p.part && (!holders || holders[q]) && input.parts[q]; });
      // A kept thing of another part is never the one fixed (BGN-011).
      for (var n = 0; n < parts.length; n++) {
        var q = parts[n];
        if (q === 'drums') {
          var hits = input.parts.drums.hits;
          for (var j = 0; j < hits.length; j++) {
            // A roll's quick hits move with their written hit.
            if (hits[j].rollOf !== undefined) continue;
            var d = input.parts.drums.kit[hits[j].drum];
            var len = App.core.soundForm.drumLength(d);
            if (hits[j].on >= mine.off || hits[j].on + len <= mine.on) continue;
            var key = b.pattern + ':drums:' + j;
            if ((undone[key] || []).indexOf('moved') !== -1 || kept[key] || held[key]) continue;
            var row = b.parts.drums[j].row;
            var tries = [[row + 1, 'later'], [row - 1, 'earlier']];
            for (var t = 0; t < tries.length; t++) {
              var to = tries[t][0];
              if (to < 0 || to >= b.rows || sameDrumAt(b, j, to)) continue;
              var movedIn = hitMoved(input, b, j, to);
              if (!works(movedIn)) continue;
              return {
                input: movedIn,
                fix: { key: key, pattern: b.pattern, part: 'drums', index: j, row: row, bar: bar(row), length: 1, kind: 'moved', direction: tries[t][1], drum: b.input.parts.drums.hits[j].drum, instead: at.key }
              };
            }
          }
          continue;
        }
        var list = listOf(input, q);
        for (var i = 0; i < list.length; i++) {
          if (q === 'chords' && dropChords.indexOf(i) !== -1) continue;
          if (list[i].on >= mine.off || list[i].off <= mine.on) continue;
          var their = songNote(b, q, i);
          if (kept[their.key] || held[their.key]) continue;
          var refused = undone[their.key] || [];
          var base = { key: their.key, pattern: b.pattern, part: q, index: their.index, row: their.row, bar: bar(their.row), length: lengthOf(b, q, i), instead: at.key };
          var written = Math.min(lengthOf(b, q, i), b.rows - their.row);
          if (refused.indexOf('shortened') === -1) {
            var least = Math.max(1, Math.ceil(written / 2));
            for (var l = written - 1; l >= least; l--) {
              var shorter = copy(input);
              listOf(shorter, q)[i].off = b.starts[their.row + l];
              if (!works(shorter)) continue;
              base.kind = 'shortened';
              base.steps = written - l;
              return { input: shorter, fix: base };
            }
          }
          if (q === 'chords' && refused.indexOf('left-out') === -1) {
            var x = played(input, i);
            if (fits(problem, x, b, plan(x))) {
              base.kind = 'left-out';
              return { input: input, fix: base, drop: i };
            }
          }
        }
      }
      return null;
    }

    // The kept thing of another part (another hit, for a hit) sounding over
    // p's thing as written (for a note played Lite, only the parts that held
    // the buzz): { part, row (its written step) }, or null.
    function keptRival(p) {
      var spanOf = function (inp, part, i) {
        if (part !== 'drums') return listOf(inp, part)[i];
        var h = inp.parts.drums.hits[i];
        return { on: h.on, off: h.on + App.core.soundForm.drumLength(inp.parts.drums.kit[h.drum]) };
      };
      var mine = spanOf(b.input, p.part, p.index);
      var holders = null;
      if (p.kind === 'lite') {
        holders = {};
        r0.report.decisions.forEach(function (d) { if (d.what === 'lite' && d.part === p.part && d.to && d.frames[0] < mine.off && d.frames[1] >= mine.on) holders[d.to] = true; });
      }
      var parts = ['drums', 'chords', 'tune', 'bass'].filter(function (q) { return (q !== p.part || q === 'drums') && (!holders || holders[q]) && b.input.parts[q]; });
      for (var n = 0; n < parts.length; n++) {
        var q = parts[n];
        var list = q === 'drums' ? b.input.parts.drums.hits : listOf(b.input, q);
        for (var i = 0; i < list.length; i++) {
          if (q === 'drums' && (list[i].rollOf !== undefined || (p.part === 'drums' && i === p.index))) continue;
          var span = spanOf(b.input, q, i);
          if (span.on >= mine.off || span.off <= mine.on) continue;
          var at = q === 'drums' ? { key: b.pattern + ':drums:' + i, row: b.parts.drums[i].row } : songNote(b, q, i);
          if (kept[at.key]) return { part: q, row: at.row };
        }
      }
      return null;
    }

    if (dropChords.length) {
      var left = input.parts.chords.chords.filter(function (c, i) { return dropChords.indexOf(i) === -1; });
      if (left.length) input.parts.chords.chords = left;
      else delete input.parts.chords;
    }
    // The plan of the input as given, where the fixes changed nothing the
    // planner takes (none moved, shortened or left out): the writer plays it
    // as it is and need not plan the block again.
    var same = !fixes.some(function (f) { return f.kind === 'moved' || f.kind === 'shortened' || f.kind === 'left-out'; });
    return { input: input, fixes: fixes, drop: dropChords.slice().sort(function (x, y) { return x - y; }), plan: same ? r0 : null };
  }

  // The fixes of one block from its own input and written notes (given:
  // { input, parts }, blockOf's): what a labelled block's writer writes
  // with the edit (foundation.md 1.4; one-format.md 4.1). Kept answers are
  // not used: the writer asks once an edit. options.undone as clashFixes';
  // options.kept: { key: true }, the things kept as written (work's keys);
  // options.held: { key: true }, the things a Pro edit writes as typed.
  // -> { input: the input with the fixes made, fixes, drop: the chords of
  // the input left out by a fix, by their place in it, plan: the plan of
  // the input where the fixes did not change it, else null }
  function blockFixes(song, patternIndex, speed, given, options) {
    var o = options || {};
    return work(song, patternIndex, speed, { undone: o.undone || {}, kept: o.kept || {}, held: o.held || {}, given: given });
  }

  // The room map's suggestions for a note that needs the user's choice
  // (step 7), on the block's input and written notes (given, blockOf's):
  // problem { kind: what it lost (fixes' `was`), part, index (its place in
  // the input's list, a chord its place among the block's chords), row }.
  function choiceSuggestions(song, patternIndex, speed, given, problem) {
    return suggestionsFor(blockOf(song, patternIndex, speed, given), problem);
  }

  // ---- a little memory: the same block asked again gives the same answer

  // The answers for the last blocks asked (a song's blocks, as playback and
  // the list ask for them), as many as the song's own size asks for
  // (core.keptBlocks: one pass over the song twice over), the one asked for
  // longest ago let go first: a pass over the whole song touches every
  // answer still current, so what goes is an answer the song no longer asks.
  var memo = new Map();
  function remembered(song, patternIndex, speed, options) {
    var o = options || {};
    var pattern = song.patterns[patternIndex];
    var undone = {};
    Object.keys(o.undone || {}).forEach(function (k) { if (k.split(':')[0] === String(patternIndex)) undone[k] = o.undone[k]; });
    var key = JSON.stringify([patternIndex, speed, !!o.off, undone, pattern.rows, pattern.parts, core.songChips.cellAddresses(pattern).map(function (a) {
      return core.songChips.cellsAt(pattern, a).map(function (cell) { return cell && cell.effects ? cell.effects : 0; });
    }), song.partSounds, song.palette, song.kits || null, song.planner, song.target.machine, song.rowsPerBeat, song.timeSignature]);
    var had = memo.get(key);
    if (had) { memo.delete(key); memo.set(key, had); return had; }
    var value = work(song, patternIndex, speed, { undone: undone, off: o.off });
    if (memo.size >= core.keptBlocks(song)) memo.delete(memo.keys().next().value);
    memo.set(key, value);
    return value;
  }

  function fixedBlockPlan(song, patternIndex, speed, options) {
    return copy(remembered(song, patternIndex, speed, options).input);
  }

  // Every block of the song once, in order, at the pace it first plays at:
  // a true tempo is a run of speeds carried on across blocks (EDT-020), so
  // a block starts at its own place in the run, and its frames, and the
  // notes that lose their hiss, are the ones the song plays there (as the
  // sequencer plans it), not those of the song's first speed.
  function clashFixes(song, options) {
    var fixes = [];
    var seen = {};
    var pace = core.songPace ? core.songPace(song) : song.speed;
    (song.positions || []).forEach(function (p) {
      if (!song.patterns[p]) return;
      var start = pace;
      pace = core.blockPace(song, p, pace).end;
      if (seen[p]) return;
      seen[p] = true;
      if (!core.hasPartNotes(song.patterns[p])) return;
      remembered(song, p, start, options).fixes.forEach(function (f) { fixes.push(copy(f)); });
    });
    return summary(fixes);
  }

  // The list's counts and lighter-version rows, from its fixes (the play-time
  // pass's and the written fixes' alike).
  function summary(fixes) {
    var choices = fixes.filter(function (f) { return f.kind === 'choice'; }).length;
    // A sound played as its lighter (Lite) version is one row for the part
    // and the sound, however many notes it covers, and is not counted in
    // the status line's {n} (clash-fixes.md, end).
    var liteRows = [];
    var rowOf = {};
    fixes.forEach(function (f) {
      if (f.kind !== 'lite') return;
      var id = f.part + ':' + f.sound;
      if (!rowOf[id]) {
        // Lighter-version rows have no Undo; Use another sound is their action (clash-fixes.md, end).
        rowOf[id] = { kind: 'lite-row', key: 'lite:' + id, part: f.part, sound: f.sound, which: f.which, pattern: f.pattern, row: f.row, bar: f.bar, index: f.index, notes: 0, keys: [], undo: false };
        liteRows.push(rowOf[id]);
      }
      rowOf[id].notes++;
      rowOf[id].keys.push(f.key);
    });
    var lite = fixes.filter(function (f) { return f.kind === 'lite'; }).length;
    return { fixes: fixes, count: fixes.length - choices - lite, choices: choices, liteRows: liteRows };
  }

  // ---- the fixes written into labelled blocks (foundation.md 1.4;
  // one-format.md 4.1): read from the marks the writer left on the records
  // and the chord list (core.labels.fixOf), not worked out at play time.

  // What two kept things that clash both need, by what the one lost.
  var WHY = { lite: 'buzz', 'no-hiss': 'hiss', silenced: 'hiss', 'not-heard': 'channel', 'left-out': 'channel' };

  // One labelled block's written fixes, in the order its things are written.
  function blockWritten(song, pi) {
    var pattern = song.patterns[pi];
    var it = core.planCells.intent(song, pi);
    var notes = pattern.labels.notes || {};
    // What the cells cannot carry (labels.aside) is read like the records.
    var aside = {};
    (pattern.labels.aside || []).forEach(function (e) { aside[e.id] = e; });
    var out = [];
    var bar = function (row) { return Math.floor(row / stepsPerBar(song)) + 1; };
    var scratch = null;
    var suggestions = function (f) {
      if (!scratch) {
        var s = core.planEdits.asParts(song, pi);
        // The room map's question, as the room maps ask it of a labelled block (core.planEdits.inputOf).
        scratch = { song: s, given: { input: core.planEdits.inputOf(s, pi), parts: s.patterns[pi].parts }, pace: core.songPace(s) };
      }
      var index = f.part === 'chords' ? (pattern.labels.chords || []).map(function (c) { return c.row; }).indexOf(f.row) : f.place;
      return choiceSuggestions(scratch.song, pi, scratch.pace, scratch.given, { kind: f.was, part: f.part, index: index, row: f.row });
    };
    var add = function (mark, x) {
      var m = core.labels.fixOf(mark);
      if (!m) return;
      var f = { key: pi + ':' + x.part + ':' + (x.part === 'chords' ? 'r' + x.row : x.id), id: x.id, pattern: pi, part: x.part, index: x.index, row: x.row, bar: bar(x.row), length: x.length, kind: m.kind };
      if (m.direction) f.direction = m.direction;
      if (m.steps) f.steps = m.steps;
      if (m.kind === 'lite' || m.kind === 'no-hiss') { f.sound = core.partSoundOf(song, x.part).name; f.which = m.kind === 'lite' ? 'buzz' : 'hiss'; }
      if (x.part === 'drums') f.drum = x.drum;
      if (m.kind === 'choice') { f.was = m.was; f.place = x.place; f.suggestions = suggestions(f); delete f.place; }
      // Two kept things that clash (BGN-011, D0k 23 December 2026): the
      // other one, and which shared part of the chip they both need.
      if (m.with) { f.with = m.with; f.why = WHY[m.was]; }
      // Lighter versions are listed as one row per part (summary); every
      // other row but a choice offers Undo (clash-fixes.md 3).
      f.undo = m.kind !== 'choice' && m.kind !== 'lite';
      out.push(f);
    };
    ['tune', 'bass', 'drums'].forEach(function (part) {
      (it.parts[part] || []).forEach(function (n, i) {
        var id = it.ids[part][i];
        var rec = id ? notes[id] || aside[id] || null : null;
        if (rec && rec.fix !== undefined) add(rec.fix, { part: part, id: id, index: i, place: i, row: n.row, length: part === 'drums' ? 1 : n.length, drum: n.drum });
      });
    });
    (pattern.labels.chords || []).forEach(function (c) {
      if (c.fix === undefined) return;
      var first = (it.parts.chords || []).findIndex(function (n) { return n.row === c.row; });
      add(c.fix, { part: 'chords', id: c.id || null, index: first, row: c.row, length: c.length });
    });
    return out.sort(function (a, b) { return a.row - b.row; });
  }

  // Every fix written into the song's labelled blocks, each block once in
  // the order it first plays (a block of parts is the play-time pass's,
  // clashFixes), in clashFixes' shape: { fixes, count, choices, liteRows }.
  function writtenFixes(song) {
    var fixes = [];
    var seen = {};
    (song.positions || []).forEach(function (pi) {
      var p = song.patterns[pi];
      if (seen[pi] || !p || !p.labels || core.hasPartNotes(p)) return;
      seen[pi] = true;
      blockWritten(song, pi).forEach(function (f) { fixes.push(f); });
    });
    return summary(fixes);
  }

  // The list's rows in their order (clash-fixes.md 3): Needs your choice
  // first, then by block, the block with the newest fix first, newest first
  // within it, then the lighter-version rows. age(fix): a number, larger
  // for a fix listed later (the list's own count of when it first saw it).
  function orderFixes(result, age) {
    var newest = {};
    result.fixes.forEach(function (f) { newest[f.pattern] = Math.max(newest[f.pattern] || 0, age(f)); });
    var rows = result.fixes.filter(function (f) { return f.kind !== 'lite'; });
    return rows.sort(function (a, b) {
      var ca = a.kind === 'choice' ? 1 : 0;
      var cb = b.kind === 'choice' ? 1 : 0;
      if (ca !== cb) return cb - ca;
      if (a.pattern !== b.pattern) return newest[b.pattern] - newest[a.pattern];
      return age(b) - age(a);
    }).concat(result.liteRows);
  }

  // A suggestion on the notes of a block of parts (parts, the block's rows),
  // in place: the note (every note of a chord) starts later or is shorter.
  function suggestOn(parts, rows, fix, suggestion) {
    var list = parts[fix.part];
    var notes = fix.part === 'chords' ? list.filter(function (n) { return n.row === fix.row; }) : [list[fix.index]];
    notes.forEach(function (n) {
      if (suggestion.kind === 'later') {
        n.row += suggestion.steps;
        if (n.length !== undefined) n.length = Math.max(1, Math.min(n.length, rows - n.row));
      } else if (suggestion.kind === 'shorter') {
        n.length = Math.min(n.length, suggestion.length);
      }
    });
  }

  // A suggestion made as an ordinary edit (a block of parts). -> a new song;
  // the one given is not changed. A labelled block's: core.planEdits.suggest.
  function applySuggestion(song, fix, suggestion) {
    var out = copy(song);
    suggestOn(out.patterns[fix.pattern].parts, out.patterns[fix.pattern].rows, fix, suggestion);
    return out;
  }

  // A fix made as an ordinary edit (Pro view, where nothing is fixed by
  // itself): the hit moved, the note shortened, the chord left out.
  // -> a new song; the one given is not changed.
  function applyFix(song, fix) {
    var out = copy(song);
    var parts = out.patterns[fix.pattern].parts;
    var list = parts[fix.part];
    if (fix.kind === 'moved') list[fix.index].row += fix.direction === 'later' ? 1 : -1;
    else if (fix.kind === 'shortened') {
      list.forEach(function (n, i) {
        if (fix.part === 'chords' ? n.row === fix.row : i === fix.index) n.length = Math.max(1, Math.min(n.length, fix.length - fix.steps));
      });
    } else if (fix.kind === 'left-out' && fix.part === 'chords') {
      parts.chords = list.filter(function (n) { return n.row !== fix.row; });
    }
    return out;
  }

  allocator.clashFixes = clashFixes;
  allocator.applyFix = applyFix;
  allocator.fixedBlockPlan = fixedBlockPlan;
  allocator.applySuggestion = applySuggestion;
  allocator.suggestOn = suggestOn;
  allocator.blockFixes = blockFixes;
  allocator.choiceSuggestions = choiceSuggestions;
  allocator.writtenFixes = writtenFixes;
  allocator.blockWrittenFixes = blockWritten;
  allocator.fixSummary = summary;
  allocator.orderFixes = orderFixes;
})();
