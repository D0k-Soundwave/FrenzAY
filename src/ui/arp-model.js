// SPDX-License-Identifier: GPL-3.0-or-later
// The Arpeggio Builder's workings (Pro Chords stage, board desktop-05; help text G): an ornament
// is a list of semitone offsets, one for each frame the note is held. The builder works in steps
// of a chosen speed: each step lasts `speed` frames, so the stored ornament repeats every step
// that many times. This file builds the stored ornament from the steps, reads one back, fills the
// steps from a chord, orders them by direction, captures played notes and words the readouts, and cuts, puts in
// and duplicates a run of steps (cutSteps, insertSteps, duplicateSteps).
//
// Pure: no page. Loaded with the stage the first time it is opened (NFR-008).
//
//   App.ui.arpModel
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  // The most steps an ornament holds (the song's limit, in frames) and the most ornaments (the empty one
  // included): the song's own (core.SONG_LIMITS, FMT-039, FMT-040), not PT3's.
  var MAX_FRAMES = App.core.SONG_LIMITS.ornamentLength;
  var MAX_ORNAMENTS = App.core.SONG_LIMITS.ornaments;
  var MAX_SPEED = 8;
  var GRID_COLUMNS = 16;
  var LOWEST = -96, HIGHEST = 96;

  // The chords of the board's buttons, in its order: the semitones above the root.
  var CHORDS = Object.freeze([
    Object.freeze({ id: 'major', notes: Object.freeze([0, 4, 7]) }),
    Object.freeze({ id: 'minor', notes: Object.freeze([0, 3, 7]) }),
    Object.freeze({ id: 'minor7', notes: Object.freeze([0, 3, 7, 10]) }),
    Object.freeze({ id: 'major7', notes: Object.freeze([0, 4, 7, 11]) }),
    Object.freeze({ id: 'sus4', notes: Object.freeze([0, 5, 7]) }),
    Object.freeze({ id: 'power', notes: Object.freeze([0, 7, 12]) }),
    Object.freeze({ id: 'octave', notes: Object.freeze([0, 12]) }),
    Object.freeze({ id: 'diminished', notes: Object.freeze([0, 3, 6]) })
  ]);
  var DIRECTIONS = Object.freeze(['up', 'down', 'updown', 'random']);

  // The names of the lines of the grid, by semitones above the root (the board's seven, and the others a chord needs).
  var INTERVALS = Object.freeze({ 0: 'root', 1: 'm2', 2: 'M2', 3: 'm3', 4: 'M3', 5: '4th', 6: 'b5', 7: '5th', 8: 'm6', 9: 'M6', 10: 'm7', 11: 'M7', 12: 'octave' });

  function chordById(id) {
    for (var i = 0; i < CHORDS.length; i++) if (CHORDS[i].id === id) return CHORDS[i];
    return null;
  }

  function gcd(a, b) { return b === 0 ? a : gcd(b, a % b); }
  function clampStep(n) { return Math.max(LOWEST, Math.min(HIGHEST, Math.round(n))); }

  // The stored ornament made from a builder's steps:
  //   a: { steps: [semitones], speed: frames a step lasts, loop: the step the cycle goes back to }
  // -> { name, loop, steps } as the song keeps it; the name is left to the caller.
  function build(a) {
    var speed = Math.max(1, Math.min(MAX_SPEED, a.speed | 0));
    var most = Math.max(1, Math.floor(MAX_FRAMES / speed));
    var list = a.steps.slice(0, most);
    if (!list.length) list = [0];
    var frames = [];
    list.forEach(function (n) { for (var i = 0; i < speed; i++) frames.push(clampStep(n)); });
    var loop = Math.max(0, Math.min(list.length - 1, a.loop | 0));
    return { loop: loop * speed, steps: frames };
  }

  // The builder's steps read back from a stored ornament: each run of the same offset taken in
  // lengths of the largest speed that every run is a whole multiple of (so what was built reads
  // back as built, and an ornament from a file reads as its own steps).
  //   -> { steps, speed, loop }
  function read(ornament) {
    var frames = ornament.steps;
    var runs = [];
    for (var i = 0; i < frames.length; i++) {
      if (i && frames[i] === frames[i - 1]) runs[runs.length - 1] += 1; else runs.push(1);
    }
    var speed = runs.reduce(gcd, 0) || 1;
    if (speed > MAX_SPEED || ornament.loop % speed !== 0) speed = 1;
    var steps = [];
    for (var f = 0; f < frames.length; f += speed) steps.push(frames[f]);
    return { steps: steps, speed: speed, loop: ornament.loop / speed };
  }

  // The most steps at a speed.
  function mostSteps(speed) { return Math.max(1, Math.floor(MAX_FRAMES / Math.max(1, speed))); }

  // The distinct offsets, lowest first.
  function notesOf(steps) {
    var seen = {}, out = [];
    steps.forEach(function (n) { if (!seen[n]) { seen[n] = true; out.push(n); } });
    return out.sort(function (a, b) { return a - b; });
  }

  // The order of one cycle of a chord's notes in a direction. `random` shuffles with rng() (0 to 1).
  function order(notes, direction, rng) {
    var up = notes.slice().sort(function (a, b) { return a - b; });
    if (direction === 'down') return up.reverse();
    if (direction === 'updown') return up.concat(up.slice(1, -1).reverse());
    if (direction === 'random') {
      var r = rng || Math.random;
      for (var i = up.length - 1; i > 0; i--) {
        var j = Math.floor(r() * (i + 1));
        var x = up[i]; up[i] = up[j]; up[j] = x;
      }
      return up;
    }
    return up;
  }

  // `count` steps that go round the notes in the direction.
  function fill(notes, direction, count, rng) {
    var cycle = order(notes, direction, rng);
    var out = [];
    for (var i = 0; i < count; i++) out.push(cycle[i % cycle.length]);
    return out;
  }

  // A chord's arpeggio: one step for each note of the cycle (a power chord is up, 7, 12), the
  // direction applied. -> the steps.
  function fromChord(chordId, direction, rng) {
    var chord = chordById(chordId);
    if (!chord) return null;
    var cycle = order(chord.notes, direction, rng);
    return cycle;
  }

  // The same steps with one cell chosen: the step plays `semitones` above the root; a cell chosen
  // again switches off and the step goes back to the root. A step beyond the end makes the arpeggio
  // that long (the steps between play the root). Returns a new list, or null when the step is out of reach.
  function setStep(steps, speed, index, semitones) {
    if (index < 0 || index >= mostSteps(speed)) return null;
    var out = steps.slice();
    while (out.length <= index) out.push(0);
    out[index] = out[index] === semitones && index < steps.length ? 0 : clampStep(semitones);
    return out;
  }

  // The same steps made `count` long: cut, or the cycle carried on.
  function withCount(steps, speed, count) {
    var n = Math.max(1, Math.min(mostSteps(speed), count | 0));
    var out = steps.slice(0, n);
    for (var i = out.length; i < n; i++) out.push(steps[i % steps.length]);
    return out;
  }

  // The steps and the loop kept when the speed changes: the step count shortens to fit the song's limit.
  function withSpeed(a, speed) {
    var s = Math.max(1, Math.min(MAX_SPEED, speed | 0));
    var steps = a.steps.slice(0, mostSteps(s));
    return { steps: steps, speed: s, loop: Math.min(a.loop, steps.length - 1) };
  }

  // ---- a run of steps (interaction.md 1.3, EDT-026). a: { steps, speed, loop }. Each returns a new builder's view,
  // or null when nothing changes: an arpeggio keeps one step, and holds at most mostSteps(speed). The loop stays on
  // the step it was on (on the step after a cut run that held it).
  function cutSteps(a, from, to) {
    var x = Math.max(0, Math.min(from, to)), z = Math.min(a.steps.length - 1, Math.max(from, to));
    var n = z - x + 1;
    if (n < 1 || n >= a.steps.length) return null;
    var steps = a.steps.slice(0, x).concat(a.steps.slice(z + 1));
    var loop = a.loop > z ? a.loop - n : (a.loop >= x ? x : a.loop);
    return { a: { steps: steps, speed: a.speed, loop: Math.min(loop, steps.length - 1) }, at: Math.min(x, steps.length - 1) };
  }
  function insertSteps(a, at, add) {
    if (!add || !add.length || a.steps.length + add.length > mostSteps(a.speed)) return null;
    var where = Math.max(0, Math.min(a.steps.length, at));
    var steps = a.steps.slice(0, where).concat(add.map(clampStep), a.steps.slice(where));
    var loop = a.loop >= where && where < a.steps.length ? a.loop + add.length : a.loop;
    return { a: { steps: steps, speed: a.speed, loop: loop }, from: where, to: where + add.length - 1 };
  }
  function duplicateSteps(a, from, to) {
    var x = Math.max(0, Math.min(from, to)), z = Math.min(a.steps.length - 1, Math.max(from, to));
    return insertSteps(a, z + 1, a.steps.slice(x, z + 1));
  }

  // The lines of the grid, highest first: the twelve above the root and the octave, and any
  // line the steps use beyond them.
  function rows(steps) {
    var low = Math.min(0, Math.min.apply(null, steps)), high = Math.max(12, Math.max.apply(null, steps));
    var out = [];
    for (var n = high; n >= low; n--) out.push(n);
    return out;
  }

  // The name of a line: the interval's id for 0 to 12, else the signed number.
  function intervalId(n) { return INTERVALS[n] || null; }
  function signed(n) { return (n >= 0 ? '+' : '-') + Math.abs(n); }

  // The frames a cycle lasts, and the time at a frame rate.
  function cycleFrames(a) { return a.steps.length * a.speed; }
  function msOf(frames, rate) { return Math.round(frames * 1000 / rate); }
  function perSecond(speed, rate) { return Math.round(rate / speed * 10) / 10; }

  // Notes played one after another become steps. The first note is the root; each next note is
  // its distance from it. `played`: note numbers in the order played. -> steps (up to the limit), or null.
  function capture(played, speed) {
    if (!played.length) return null;
    var root = played[0];
    var out = played.map(function (n) { return clampStep(n - root); });
    return out.slice(0, mostSteps(speed));
  }

  // The first number free in the list of ornaments, or -1 when the song holds the most.
  function nextFree(song) { return song.ornaments.length < MAX_ORNAMENTS ? song.ornaments.length : -1; }

  // The cells of the song that take an ornament: every note of an instrument (Attach to), in every pattern.
  // Returns the places [{ pattern, channel, row }].
  function notesOfInstrument(song, instrument) {
    var out = [];
    song.patterns.forEach(function (p, pi) {
      (App.core.positionCells(p) || []).forEach(function (list, ci) {
        for (var r = 0; r < list.length; r++) {
          var cell = list[r];
          if (cell && typeof cell.note === 'number' && App.core.cellInstrument(song, cell) === instrument) out.push({ pattern: pi, channel: ci, row: r });
        }
      });
    });
    return out;
  }

  // The numbers of the patterns a list of places touches, once each.
  function patternsOf(places) {
    var seen = {}, out = [];
    places.forEach(function (p) { if (!seen[p.pattern]) { seen[p.pattern] = true; out.push(p.pattern); } });
    return out;
  }

  ui.arpModel = {
    MAX_FRAMES: MAX_FRAMES, MAX_ORNAMENTS: MAX_ORNAMENTS, MAX_SPEED: MAX_SPEED, GRID_COLUMNS: GRID_COLUMNS, CHORDS: CHORDS, DIRECTIONS: DIRECTIONS,
    chordById: chordById, build: build, read: read, mostSteps: mostSteps, notesOf: notesOf, order: order, fill: fill, fromChord: fromChord,
    setStep: setStep, withCount: withCount, withSpeed: withSpeed, rows: rows, intervalId: intervalId, signed: signed,
    cycleFrames: cycleFrames, msOf: msOf, perSecond: perSecond, capture: capture, nextFree: nextFree,
    notesOfInstrument: notesOfInstrument, patternsOf: patternsOf,
    cutSteps: cutSteps, insertSteps: insertSteps, duplicateSteps: duplicateSteps
  };
})();
