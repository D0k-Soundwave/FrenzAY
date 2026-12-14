// SPDX-License-Identifier: GPL-3.0-or-later
// The chord track's workings (Simple slice 4b, board desktop-19;
// docs/design/simple-mode.md 4.2; docs/design/presets/chord-sets.md): the
// chords that fit the key as pads with their feel words, chord names, the
// block's chords (one a bar), chord sets, and Fill for me, which writes a
// bass line and a chord part as ordinary notes and keeps only the chords
// the planner lets be heard (VCH-010), and which, when a chord changes,
// rewrites only the notes it wrote that the user has not changed.
//
// A block's chord is { bar, root, quality } (docs/02-architecture.md,
// "Parts in a block"), quality one of App.core.CHORD_QUALITIES: major,
// minor, or a seventh chord (7, maj7, m7); a bar split in two halves also holds a second chord,
// { bar, half: 1, root, quality }, for its second half (the first half's
// chord is the bar's own entry). A note Fill for me wrote carries
// `fill: true` until the user changes it.
//
// Pure: no page.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  var core = App.core;

  var mod12 = function (n) { return ((n % 12) + 12) % 12; };

  // The pads: the key's chords from its home note up, major and minor only
  // (no diminished chord). A minor key's fifth chord is major, as the board
  // has it (E in A minor): it pulls back home.
  var PADS = {
    major: [[0, 'major'], [2, 'minor'], [4, 'minor'], [5, 'major'], [7, 'major'], [9, 'minor']],
    minor: [[0, 'minor'], [3, 'major'], [5, 'minor'], [7, 'major'], [8, 'major'], [10, 'major']]
  };

  // How a chord feels in the key (help text N.3), by its distance from the
  // key's home note and whether it is major or minor. From chord-sets.md 1;
  // a major key's minor second and third chords, and its major third, which
  // no set there names, feel as they do in the relative minor key (Dm sad,
  // Em tension and E pull in both C major and A minor) [A]. A chord not
  // here has no feel word.
  var FEEL = {
    major: { '0M': 'home', '2m': 'sad', '4m': 'tension', '4M': 'pull', '5M': 'lift', '7M': 'tension', '9m': 'sad', '10M': 'bright' },
    minor: { '0m': 'home', '3M': 'bright', '5m': 'sad', '7M': 'pull', '7m': 'tension', '8M': 'lift', '10M': 'tension' }
  };
  var FEELS = Object.freeze(['home', 'tension', 'lift', 'sad', 'pull', 'bright']);

  function keyOf(key) { return key || { fifths: 0, mode: 'major' }; }

  function padsFor(key) {
    var k = keyOf(key);
    var home = core.homeOf(k);
    return PADS[k.mode === 'minor' ? 'minor' : 'major'].map(function (p) { return { root: mod12(home + p[0]), quality: p[1] }; });
  }

  // The chord's notes as semitones up from its root (App.core.chordShape);
  // an unknown kind is a major chord.
  function shapeOf(chord) { return core.chordShape(chord.quality) || core.chordShape('major'); }
  // Whether the chord's third is minor: minor and m7.
  function minorThird(chord) { return shapeOf(chord)[1] === 3; }
  // The name's ending for each kind, as the score names chords (tab.js).
  var SUFFIX = {
    major: '', minor: 'm', seventh: '7', majorSeventh: 'maj7', minorSeventh: 'm7',
    suspendedSecond: 'sus2', suspendedFourth: 'sus4', diminished: 'dim', augmented: 'aug', sixth: '6',
    minorSixth: 'm6', ninth: '9', addNinth: 'add9', power: '5', minorNinth: 'm9'
  };

  // A seventh chord feels as its own three-note chord does: 7 and maj7 as
  // major, m7 as minor [A: the seventh colours the chord, its place in the
  // key is its root and third].
  function feelOf(chord, key) {
    var k = keyOf(key);
    var at = mod12(chord.root - core.homeOf(k)) + (minorThird(chord) ? 'm' : 'M');
    return FEEL[k.mode === 'minor' ? 'minor' : 'major'][at] || null;
  }

  // "Am", "C", "B♭", "G7", "Cmaj7", "Am7": spelt as the key spells its notes, and with flats for
  // a chord whose home note is outside the key.
  function nameOf(chord, key) {
    var k = keyOf(key);
    var flats = k.fifths < 0 || !core.inKey(chord.root, k);
    var name = ui.rollModel.noteName(60 + chord.root, { fifths: flats ? -1 : 0 }).replace(/-?\d+$/, '');
    return name + (SUFFIX[chord.quality] || '');
  }

  function same(a, b) { return !!a && !!b && a.root === b.root && a.quality === b.quality; }

  // A chord's notes on the Chords: root, third and fifth, and a seventh
  // chord's seventh on top, the root from G3 to F♯4 [A: just under the
  // Tune, over the Bass]; the highest, F♯maj7's seventh, is F5.
  function notesOf(chord) {
    var root = 55 + mod12(chord.root - 7);
    return shapeOf(chord).map(function (i) { return root + i; });
  }
  // The Bass's root: from F1 to E2 (an octave lower, set by ear, batch 07).
  function bassRoot(chord) { return 29 +mod12(chord.root - 5); }

  // ---- the block's chords, one a bar, or two where the bar is split
  // The bar's own chord: the whole bar's, or the first half's when split.
  function chordAt(pattern, bar) {
    var list = pattern.chords || [];
    for (var i = 0; i < list.length; i++) if (list[i].bar === bar && !list[i].half) return list[i];
    return null;
  }
  // The second half's chord, or null where the bar is not split.
  function halfAt(pattern, bar) {
    var list = pattern.chords || [];
    for (var i = 0; i < list.length; i++) if (list[i].bar === bar && list[i].half === 1) return list[i];
    return null;
  }
  function isSplit(pattern, bar) { return !!halfAt(pattern, bar); }
  // Half 0 (or none) is the bar's own chord, half 1 the second half's.
  function chordOf(pattern, bar, half) { return half === 1 ? halfAt(pattern, bar) : chordAt(pattern, bar); }
  function sortChords(pattern) {
    pattern.chords.sort(function (a, b) { return a.bar - b.bar || (a.half || 0) - (b.half || 0); });
  }
  // Sets bar `bar`'s chord, or its second half's with `half` 1 (changes
  // `pattern`). -> true if it changed.
  function setChord(pattern, bar, chord, half) {
    var h = half === 1 ? 1 : 0;
    var old = chordOf(pattern, bar, h);
    if (same(old, chord)) return false;
    var list = (pattern.chords || []).filter(function (c) { return !(c.bar === bar && (c.half || 0) === h); });
    var entry = { bar: bar, root: chord.root, quality: chord.quality };
    if (h) entry.half = 1;
    list.push(entry);
    pattern.chords = list;
    sortChords(pattern);
    return true;
  }
  // Split a bar that has a chord in two: the second half starts as the
  // first's chord. -> true if it changed.
  function split(pattern, bar) {
    var first = chordAt(pattern, bar);
    if (!first || isSplit(pattern, bar)) return false;
    return setChord(pattern, bar, first, 1);
  }
  // Join the halves again, keeping the first half's chord. -> true if it changed.
  function join(pattern, bar) {
    if (!isSplit(pattern, bar)) return false;
    pattern.chords = pattern.chords.filter(function (c) { return !(c.bar === bar && c.half === 1); });
    return true;
  }
  // The bars of the block that hold a chord, each once.
  function chordBars(pattern) {
    var out = [];
    (pattern.chords || []).forEach(function (c) { if (out.indexOf(c.bar) === -1) out.push(c.bar); });
    return out.sort(function (a, b) { return a - b; });
  }

  // ---- chords chosen (docs/design/interaction.md 1.1 to 1.4): the item is a
  // bar with a chord; a split bar's two halves go together.

  // A bar's chords without their bar: [{ root, quality, half? }].
  function barEntries(pattern, bar) {
    return (pattern.chords || []).filter(function (c) { return c.bar === bar; }).map(function (c) {
      var e = { root: c.root, quality: c.quality };
      if (c.half === 1) e.half = 1;
      return e;
    });
  }
  function dropBars(pattern, bars) {
    pattern.chords = (pattern.chords || []).filter(function (c) { return bars.indexOf(c.bar) === -1; });
  }
  // Takes the chords out of `bars`. -> the bars that had one.
  function removeBars(pattern, bars) {
    var had = bars.filter(function (b) { return barEntries(pattern, b).length; });
    dropBars(pattern, had);
    return had;
  }
  // The chords of `bars` as the clipboard keeps them, bars counted from the first.
  function copyBars(pattern, bars) {
    var list = bars.filter(function (b) { return barEntries(pattern, b).length; }).sort(function (a, b) { return a - b; });
    if (!list.length) return [];
    return list.map(function (b) { return { bar: b - list[0], chords: barEntries(pattern, b) }; });
  }
  // Puts copied bars from bar `at`, each over what its bar had; those past the
  // block's `total` bars are left out. -> the bars written.
  function putBars(pattern, copied, at, total) {
    var out = [];
    copied.forEach(function (x) {
      var bar = x.bar + at;
      if (bar < 0 || bar >= total || !x.chords.length) return;
      dropBars(pattern, [bar]);
      pattern.chords = pattern.chords || [];
      x.chords.forEach(function (c) { var e = { bar: bar, root: c.root, quality: c.quality }; if (c.half === 1) e.half = 1; pattern.chords.push(e); });
      out.push(bar);
    });
    if (pattern.chords) sortChords(pattern);
    return out;
  }
  // Moves (or with `copy` copies) the chords of `bars` by `by` bars. Nothing
  // changes if one would leave the block. -> the bars they landed on, or null.
  function moveBars(pattern, bars, by, copy, total) {
    var copied = copyBars(pattern, bars);
    if (!copied.length || !by) return null;
    var first = Math.min.apply(null, bars.filter(function (b) { return barEntries(pattern, b).length; }));
    if (copied.some(function (x) { return x.bar + first + by < 0 || x.bar + first + by >= total; })) return null;
    if (!copy) removeBars(pattern, bars);
    return putBars(pattern, copied, first + by, total);
  }
  // Up or down a semitone: every chord of `bars`. -> the bars changed.
  function transposeBars(pattern, bars, by) {
    var out = [];
    (pattern.chords || []).forEach(function (c) {
      if (bars.indexOf(c.bar) === -1) return;
      c.root = mod12(c.root + by);
      if (out.indexOf(c.bar) === -1) out.push(c.bar);
    });
    return out;
  }
  // Kind: the chord on that bar (or half) of another kind (major, minor, 7,
  // maj7, m7). -> true if it changed.
  function setKind(pattern, bar, half, quality) {
    var c = chordOf(pattern, bar, half);
    return !!c && setChord(pattern, bar, { root: c.root, quality: quality }, half);
  }
  // Longer: a half bar's chord takes its whole bar; a whole bar's chord takes the next bar
  // too. -> the bars changed, or false (the block's last bar).
  function longer(pattern, bar, half, total) {
    var c = chordOf(pattern, bar, half);
    if (!c) return false;
    if (isSplit(pattern, bar)) {
      if (half === 1) setChord(pattern, bar, c, 0);
      join(pattern, bar);
      return [bar];
    }
    if (bar + 1 >= total) return false;
    var changed = join(pattern, bar + 1);
    if (setChord(pattern, bar + 1, c, 0)) changed = true;
    return changed ? [bar + 1] : false;
  }
  // Shorter: a whole bar's chord keeps only the first half; the second half
  // starts as the same chord, ready for another (as Split). A half bar is the
  // shortest. -> the bars changed, or false.
  function shorter(pattern, bar, half) {
    if (isSplit(pattern, bar) || half === 1) return false;
    return split(pattern, bar) ? [bar] : false;
  }
  // Remove on one chord: a whole bar's goes; a half's, and its bar's other half takes the whole bar.
  function removeChord(pattern, bar, half) {
    if (!isSplit(pattern, bar)) return removeBars(pattern, [bar]).length ? [bar] : false;
    var other = chordOf(pattern, bar, half === 1 ? 0 : 1);
    dropBars(pattern, [bar]);
    setChord(pattern, bar, other, 0);
    return [bar];
  }

  function perBar(song) { return ui.rollModel.stepsPerBar(song); }
  // Steps in a bar's first half: half the bar, rounded down.
  function halfSteps(song) { return Math.floor(perBar(song) / 2); }
  function barsOf(song, patternIndex) { return ui.rollModel.bars(song, patternIndex); }

  // A set's chords in the song's key; a set of the other key type moves to
  // its relative key (chord-sets.md 1), so it fits scale lock.
  function chordsOf(set, key) {
    var k = keyOf(key);
    var home = core.homeOf(k);
    if (set.mode !== k.mode) home += set.mode === 'major' ? 3 : 9;
    return set.chords.map(function (c) { return { root: mod12(home + c.step), quality: c.quality }; });
  }

  // Using a set fills every bar of the block from its first chord, round
  // again after four. Changes `song`. -> the bars whose chord changed.
  function useSet(song, patternIndex, set) {
    var list = chordsOf(set, song.key);
    var pattern = song.patterns[patternIndex];
    var changed = [];
    for (var bar = 0; bar < barsOf(song, patternIndex); bar++) {
      var did = join(pattern, bar);
      if (setChord(pattern, bar, list[bar % list.length])) did = true;
      if (did) changed.push(bar);
    }
    return changed;
  }

  // ---- Fill for me
  function choiceOf(song, sets) {
    var want = song.fill || {};
    var find = function (list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return list[0]; };
    return { bass: find(sets.bass, want.bass), chords: find(sets.chords, want.chords) };
  }

  // The notes Fill for me writes for one bar, or for the steps `from` to `to`
  // of it where the bar is split (the half's own chord): { bass: [...],
  // chords: [[...] a chord] }.
  function barNotes(song, rows, bar, chord, choice, from, to) {
    var size = perBar(song);
    var beat = song.rowsPerBeat || 4;
    var start = bar * size;
    var end = Math.min(start + size, rows);
    var span = end - start;
    var lo = from || 0;
    var hi = to === undefined ? span : Math.min(to, span);
    var root = bassRoot(chord);
    var third = root + (minorThird(chord) ? 3 : 4);
    var sixth = core.inKey(root + 9, song.key) ? root + 9 : root + 8;
    var NOTE = { R: root, 5: root + 7, 8: root + 12, 3: third, 6: sixth };
    var line = size === 12 && choice.bass.waltz ? choice.bass.waltz : null;
    var marks = [];
    for (var i = lo; i < hi; i++) {
      var c = line ? line.charAt(i) : choice.bass.steps.charAt(i % choice.bass.steps.length);
      if (NOTE[c] !== undefined) marks.push({ at: i, note: NOTE[c] });
    }
    var bass = marks.map(function (m, j) {
      var next = j + 1 < marks.length ? marks[j + 1].at : hi;
      return { row: start + m.at, length: next - m.at, note: m.note };
    });

    // The chord part: when each chord starts and how long it lasts.
    var times = [];
    var id = choice.chords.id;
    if (id === 'stabs') {
      // Beats 2 and 4 (every other beat from the second), short [A: an eighth note].
      for (var k = 1; k * beat < hi; k += 2) if (k * beat >= lo) times.push([start + k * beat, Math.min(Math.max(1, beat / 2), hi - k * beat)]);
    } else if (id === 'pulse') {
      // Every eighth note, short [A: one step].
      var every = Math.max(1, beat / 2);
      for (var r = 0; r < hi; r += every) if (r >= lo) times.push([start + r, 1]);
    } else {
      times.push([start + lo, hi - lo]);
    }
    var notes = notesOf(chord);
    var chords = times.map(function (t) { return notes.map(function (n) { return { row: t[0], length: t[1], note: n }; }); });
    return { bass: bass, chords: chords };
  }

  var overlaps = function (a, row, length) { return a.row < row + length && row < a.row + a.length; };
  function inBar(song, n, bar) { var size = perBar(song); return n.row >= bar * size && n.row < (bar + 1) * size; }

  // Writes the bars' notes where nothing of that part is in the way, then
  // leaves out the chords the planner cannot let be heard anywhere.
  function write(song, patternIndex, bars, sets, carry) {
    var pattern = song.patterns[patternIndex];
    var parts = pattern.parts = pattern.parts || {};
    var choice = choiceOf(song, sets);
    var written = 0;
    var rows = [];
    var fresh = { bass: [], chords: [] };
    bars.forEach(function (bar) {
      var chord = chordAt(pattern, bar);
      if (!chord) return;
      var second = halfAt(pattern, bar);
      var made;
      if (second) {
        var mid = halfSteps(song);
        var a = barNotes(song, pattern.rows, bar, chord, choice, 0, mid);
        var b = barNotes(song, pattern.rows, bar, second, choice, mid);
        made = { bass: a.bass.concat(b.bass), chords: a.chords.concat(b.chords) };
      } else {
        made = barNotes(song, pattern.rows, bar, chord, choice);
      }
      parts.bass = parts.bass || [];
      made.bass.forEach(function (n) {
        if (parts.bass.some(function (x) { return overlaps(x, n.row, n.length); })) return;
        n.fill = true;
        parts.bass.push(n);
        fresh.bass.push(n);
        written++;
      });
      parts.chords = parts.chords || [];
      made.chords.forEach(function (group) {
        if (parts.chords.some(function (x) { return overlaps(x, group[0].row, group[0].length); })) return;
        group.forEach(function (n) { n.fill = true; parts.chords.push(n); fresh.chords.push(n); written++; });
        rows.push(group[0].row);
      });
    });
    var gone = unheard(song, patternIndex, rows);
    var dropped = 0;
    if (gone.length) {
      parts.chords = parts.chords.filter(function (n) {
        var out = n.fill === true && gone.indexOf(n.row) !== -1;
        if (out) dropped++;
        return !out;
      });
    }
    if (carry) {
      ['bass', 'chords'].forEach(function (name) {
        var kept = (parts[name] || []).filter(function (n) { return fresh[name].indexOf(n) !== -1; });
        give(carry[name], kept);
      });
    }
    ['bass', 'chords'].forEach(function (name) {
      if (parts[name] && !parts[name].length) delete parts[name];
      else if (parts[name]) parts[name].sort(function (a, b) { return a.row - b.row || a.note - b.note; });
    });
    return { written: written - dropped, leftOut: gone.length };
  }

  // ---- movements follow the note (simple-mode.md 2.1, EDT-021)
  //
  // A note Fill for me writes again (a changed chord, chord set, bass line
  // or chord part) gets the movement of the note it replaces: the note
  // written on the same step (of a chord, the one in the same place from
  // the bottom), else the note sounding over that step if it has none yet.
  // A movement whose step has neither goes with its note.
  var hasMovement = function (n) { return n.moves !== undefined || n.move !== undefined; };
  function movementsOf(list) {
    return list.filter(hasMovement).map(function (n) {
      // Its place from the bottom among the notes on its step.
      var at = list.filter(function (x) { return x.row === n.row; }).sort(function (a, b) { return a.note - b.note; }).indexOf(n);
      var out = { row: n.row, note: n.note, at: at };
      if (n.moves !== undefined) out.moves = JSON.parse(JSON.stringify(n.moves));
      if (n.move !== undefined) out.move = JSON.parse(JSON.stringify(n.move));
      return out;
    });
  }
  // Takes the notes of `bars` out of the Bass and the Chords (only Fill for
  // me's where `onlyFill`), keeping their movements. -> { bass, chords }
  function takeOut(song, parts, bars, onlyFill) {
    var carry = { bass: [], chords: [] };
    ['bass', 'chords'].forEach(function (name) {
      if (!parts[name]) return;
      var out = parts[name].filter(function (n) { return (!onlyFill || n.fill === true) && bars.some(function (b) { return inBar(song, n, b); }); });
      carry[name] = movementsOf(out);
      parts[name] = parts[name].filter(function (n) { return out.indexOf(n) === -1; });
    });
    return carry;
  }
  function give(old, fresh) {
    if (!old || !old.length) return;
    var put = function (to, m) {
      if (m.moves !== undefined) to.moves = m.moves;
      if (m.move !== undefined) to.move = m.move;
    };
    var left = [];
    old.forEach(function (m) {
      var same = fresh.filter(function (n) { return n.row === m.row; }).sort(function (a, b) { return a.note - b.note; });
      var to = same[Math.min(m.at, same.length - 1)];
      if (to && !hasMovement(to)) put(to, m); else if (!to) left.push(m);
    });
    left.forEach(function (m) {
      var over = fresh.filter(function (n) { return n.row < m.row && m.row < n.row + n.length && !hasMovement(n); })[0];
      if (over) put(over, m);
    });
  }

  // The chords starting on `rows` that the planner gives no frame and no
  // shared note: in Simple view nothing is placed where it cannot be heard
  // (docs/design/four-parts.md).
  function unheard(song, patternIndex, rows) {
    if (!rows.length) return [];
    var input = core.blockPlan(song, patternIndex, core.songPace(song));
    if (!input.parts.chords) return [];
    var r = App.allocator.plan(input);
    var starts = core.rowStarts(song, patternIndex, core.songPace(song));
    var list = input.parts.chords.chords;
    var out = [];
    rows.forEach(function (row) {
      var on = starts[row];
      var index = -1;
      list.forEach(function (c, i) { if (c.on === on) index = i; });
      if (index < 0) return;
      var c = list[index];
      var heard = false;
      for (var f = c.on; f < c.off && f < r.lanes.length && !heard; f++) {
        heard = (r.lanes[f] || []).some(function (l) { return !!l && l.split('+').indexOf('chords') !== -1; });
      }
      if (!heard) heard = r.report.decisions.some(function (d) { return d.part === 'chords' && d.what === 'shared' && d.chord === index; });
      if (!heard) out.push(row);
    });
    return out;
  }

  // The bars with a chord that hold Bass or Chords notes the user wrote (a
  // note without Fill for me's mark): Fill for me asks before replacing
  // them (simple-build-plan.md 9, fill.replace).
  function ownBars(song, patternIndex) {
    var pattern = song.patterns[patternIndex];
    var parts = pattern.parts || {};
    var own = (parts.bass || []).concat(parts.chords || []).filter(function (n) { return n.fill !== true; });
    return chordBars(pattern)
      .filter(function (b) { return own.some(function (n) { return inBar(song, n, b); }); })
      .sort(function (a, b) { return a - b; });
  }

  // Fill for me: every bar with a chord gets the chosen bass line and chord
  // part in place of the Bass and Chords notes that start there; the Tune,
  // the Drums and bars with no chord are kept. With opts.keepMine ("Keep
  // mine"), the bars holding the user's own notes are left as they are.
  // Changes `song`.
  // sets: App.presets.chordSets. -> { written, leftOut } (notes, chords)
  function fill(song, patternIndex, sets, opts) {
    var pattern = song.patterns[patternIndex];
    var bars = chordBars(pattern);
    // Fill for me from here: only the bars from `opts.from` on.
    if (opts && opts.from) bars = bars.filter(function (b) { return b >= opts.from; });
    if (opts && opts.keepMine) {
      var mine = ownBars(song, patternIndex);
      bars = bars.filter(function (b) { return mine.indexOf(b) === -1; });
    }
    if (!bars.length) return { written: 0, leftOut: 0 };
    var parts = pattern.parts = pattern.parts || {};
    var carry = takeOut(song, parts, bars, false);
    return write(song, patternIndex, bars, sets, carry);
  }

  // Of `bars`, those holding notes Fill for me wrote that are still as it
  // wrote them: the ones a changed chord offers to update.
  function filledBars(song, patternIndex, bars) {
    var parts = song.patterns[patternIndex].parts || {};
    var mine = (parts.bass || []).concat(parts.chords || []).filter(function (n) { return n.fill === true; });
    return bars.filter(function (b) { return mine.some(function (n) { return inBar(song, n, b); }); });
  }

  // A changed chord's update (simple-mode.md 4.2): in `bars`, the notes
  // Fill for me wrote and the user has not changed are written again for
  // the bar's chord; the user's own notes stay, and nothing new is written
  // over them. Changes `song`. -> { written, leftOut }
  function update(song, patternIndex, bars, sets) {
    var parts = song.patterns[patternIndex].parts = song.patterns[patternIndex].parts || {};
    var carry = takeOut(song, parts, bars, true);
    return write(song, patternIndex, bars, sets, carry);
  }

  ui.chordModel = {
    FEELS: FEELS,
    padsFor: padsFor,
    feelOf: feelOf,
    shapeOf: shapeOf,
    suffixOf: function (quality) { return SUFFIX[quality] || ''; },
    nameOf: nameOf,
    same: same,
    notesOf: notesOf,
    bassRoot: bassRoot,
    chordAt: chordAt,
    halfAt: halfAt,
    isSplit: isSplit,
    chordOf: chordOf,
    split: split,
    join: join,
    barEntries: barEntries,
    removeBars: removeBars,
    copyBars: copyBars,
    putBars: putBars,
    moveBars: moveBars,
    transposeBars: transposeBars,
    setKind: setKind,
    longer: longer,
    shorter: shorter,
    removeChord: removeChord,
    chordBars: chordBars,
    halfSteps: halfSteps,
    setChord: setChord,
    chordsOf: chordsOf,
    useSet: useSet,
    fill: fill,
    ownBars: ownBars,
    filledBars: filledBars,
    update: update
  };
})();
