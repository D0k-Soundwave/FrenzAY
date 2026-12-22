// SPDX-License-Identifier: GPL-3.0-or-later
// The piano roll's workings (Simple slice 3, board desktop-19) and the room
// map (docs/design/four-parts.md, board desktop-27): which notes are rows
// of the roll under the key and scale lock, snap, note names, the keys to
// choose from, and where a note of the part being edited has room, room by
// a trick, or none. The room map asks the same planner that makes the
// exports (four-parts.md 5), so a note placed where there is room is heard.
//
// Pure: no page.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  var core = App.core;

  // The notes the roll offers: C2 to C7 [A: five octaves cover every part's
  // range in presets/real-instruments.md but the lowest bass notes, E1 to B1].
  var LOWEST = 36;
  var HIGHEST = 96;

  var SHARP = '♯', FLAT = '♭';
  var SHARPS = ['C', 'C' + SHARP, 'D', 'D' + SHARP, 'E', 'F', 'F' + SHARP, 'G', 'G' + SHARP, 'A', 'A' + SHARP, 'B'];
  var FLATS = ['C', 'D' + FLAT, 'D', 'E' + FLAT, 'E', 'F', 'G' + FLAT, 'G', 'A' + FLAT, 'A', 'B' + FLAT, 'B'];
  var mod12 = function (n) { return ((n % 12) + 12) % 12; };

  // A note's name with its octave (C4 is 60), spelt with sharps in a key
  // with sharps (or none) and flats in a key with flats.
  function noteName(note, key) {
    var names = key && key.fifths < 0 ? FLATS : SHARPS;
    return names[mod12(note)] + (Math.floor(note / 12) - 1);
  }

  function partsOf(song, patternIndex) { return song.patterns[patternIndex].parts || {}; }

  // The rows of the roll, highest first: { note, name, home, outside }.
  // With scale lock on, only the key's notes, and any note a part already
  // has outside the key, marked (simple-mode.md 4.1).
  function rowsFor(song, patternIndex) {
    var key = song.key;
    var lock = song.scaleLock === true;
    var home = core.homeOf(key);
    var used = {};
    var parts = partsOf(song, patternIndex);
    core.MELODIC_PARTS.forEach(function (name) { (parts[name] || []).forEach(function (n) { used[n.note] = true; }); });
    var out = [];
    for (var note = HIGHEST; note >= LOWEST; note--) {
      var fits = core.inKey(note, key);
      if (lock && !fits && !used[note]) continue;
      out.push({ note: note, name: noteName(note, key), home: mod12(note) === home, outside: lock && !fits });
    }
    // A note a part has outside the roll's range is still shown.
    Object.keys(used).map(Number).forEach(function (note) {
      if (note > HIGHEST || note < LOWEST) out.push({ note: note, name: noteName(note, key), home: mod12(note) === home, outside: lock && !core.inKey(note, key) });
    });
    out.sort(function (a, b) { return b.note - a.note; });
    return out;
  }

  // Snap: every step, or every beat.
  // Snap (interaction.md 1.12): Step, Beat, Bar, or Off (the finest place, a step).
  function snapSize(song, snap) {
    if (snap === 'beat') return song.rowsPerBeat || 4;
    if (snap === 'bar') return stepsPerBar(song);
    return 1;
  }
  function snapRow(song, row, snap) { var n = snapSize(song, snap); return Math.floor(row / n) * n; }
  var stepsPerBar = App.core.small.stepsPerBar;
  function bars(song, patternIndex) { return Math.max(1, Math.ceil(song.patterns[patternIndex].rows / stepsPerBar(song))); }

  // The twelve keys offered for Happy (major) or Sad (minor): one for each
  // home note, from five flats to six sharps.
  function keyChoices(mode) {
    var out = [];
    for (var f = -5; f <= 6; f++) out.push({ fifths: f, mode: mode });
    return out;
  }

  // ---- the room map

  // The song with one note of a part left out (a note being moved is not
  // counted against itself): a copy of the one block (core.blockCopy).
  function without(song, patternIndex, leave) {
    var copy = core.blockCopy(song, patternIndex);
    if (leave) {
      var parts = copy.patterns[patternIndex].parts;
      var list = parts[leave.part];
      if (list && list[leave.index]) parts[leave.part] = list.filter(function (n, i) { return i !== leave.index; });
    }
    return copy;
  }

  // A labelled block (core.planEdits.isLabelled: labels, no parts; UIX-037,
  // foundation 1.8) is asked about as Pro's edits on it decide and plan it:
  // its written intent held as parts in a copy of the song
  // (core.planEdits.asParts), planned from the edits' own input
  // (core.planEdits.inputOf). A block of parts is asked as before.
  function isLabelled(song, patternIndex) { return !!core.planEdits && core.planEdits.isLabelled(song, patternIndex); }
  function inputOf(song, patternIndex, labelled) {
    return labelled ? core.planEdits.inputOf(song, patternIndex) : core.blockPlan(song, patternIndex, core.songPace(song));
  }

  // What the planner does with one more Chords note at (row, note, length):
  // the frames of its window the Chords are heard on their channel, and
  // whether it shares a note with the Tune or the Bass or takes turns with
  // the drums there.
  function probe(base, patternIndex, row, note, length, work, labelled) {
    var song = core.blockCopy(base, patternIndex);
    var pattern = song.patterns[patternIndex];
    var parts = pattern.parts;
    var len = Math.min(length, pattern.rows - row);
    parts.chords = (parts.chords || []).concat([{ row: row, length: len, note: note }]);
    var made = labelled ? core.planEdits.madeOf(song, patternIndex) : null;
    var input = labelled ? made.input : inputOf(song, patternIndex, false);
    // The map's Tune and Bass work, shared by all its probes.
    if (work) input.share = work;
    var r = App.allocator.plan(input);
    var starts = core.rowStarts(song, patternIndex, core.songPace(song));
    var from = starts[row];
    var to = starts[row + len];
    var heard = 0;
    for (var f = from; f < to; f++) if (r.lanes[f][1] === 'chords') heard++;
    var shared = r.report.decisions.some(function (d) {
      return d.what === 'shared' && mod12(d.note) === mod12(note) && d.frames[1] >= from && d.frames[0] < to;
    });
    var turns = r.report.decisions.some(function (d) {
      return d.part === 'chords' && d.what === 'turn' && d.frames[0] < to && d.frames[1] >= from;
    });
    var ways = [];
    if (shared) ways.push('shared');
    if (turns) ways.push('turns');
    var state = heard === 0 && !shared ? 'none' : (ways.length ? 'trick' : 'room');
    // In a labelled block a chord the plan turns on one channel plays as its
    // cell's note and an ornament of its steps (FMT-038): where the cells
    // cannot say that (no room in the song's ornaments, no cell free where
    // its steps change), it is not offered.
    if (labelled && state !== 'none' && !core.planEdits.turnsSaid(song, patternIndex, made, r, row)) state = 'none';
    return Object.freeze({ state: state, ways: Object.freeze(ways), heard: heard, thick: thickOf(labelled, input, r, 'chords', from) });
  }

  // Thicken when there is room (SND-019): whether the planner gave the note
  // of `part` starting at frame `on` (the one just added) its second layer.
  function layered(input, r, part, on) {
    var p = input.parts[part];
    if (!p || !p.thicken) return false;
    var list = part === 'chords' ? p.chords : p.notes;
    var index = -1;
    if (part === 'chords') list.forEach(function (c, i) { if (c.on === on) index = i; });
    else index = list.length - 1;
    return r.report.decisions.some(function (d) { return d.part === part && d.what === 'thickened' && d.note === index; });
  }
  // In a labelled block the second layer is not offered: its cells do not
  // play it yet (the writer leaves it with the cross-part decisions).
  function thickOf(labelled, input, r, part, on) { return labelled ? false : layered(input, r, part, on); }
  var marked = function (song, part) {
    var v = core.partSoundsOf(song)[part];
    return !!(v && typeof v === 'object' && v.thicken === true);
  };

  // One more Tune or Bass note at (row, note, length): its room is its own
  // channel; with Thicken, whether it gets its layer.
  function probeLayer(base, patternIndex, part, row, note, length, work, labelled) {
    var song = core.blockCopy(base, patternIndex);
    var pattern = song.patterns[patternIndex];
    var parts = pattern.parts;
    var len = Math.min(length, pattern.rows - row);
    parts[part] = (parts[part] || []).concat([{ row: row, length: len, note: note }]);
    var input = inputOf(song, patternIndex, labelled);
    if (work) input.share = work;
    var r = App.allocator.plan(input);
    return Object.freeze({ state: 'room', ways: Object.freeze([]), thick: thickOf(labelled, input, r, part, core.rowStarts(song, patternIndex, core.songPace(song))[row]) });
  }

  // The answers already worked out, by the block's mark (core.blockKey,
  // with the moved note left out), the part and the note length: an answer
  // depends on nothing else, so a block drawn again unchanged asks the
  // planner nothing. The maps drawn last are kept, the oldest let go first.
  var KEPT_MAPS = 16;   // [A: more maps than are drawn between two edits]
  var kept = new Map();
  // The planner's share for each map's answers (App.allocator.share).
  var shares = new WeakMap();
  function shareFor(answers) {
    if (!App.allocator.share) return null;
    if (!shares.has(answers)) shares.set(answers, App.allocator.share());
    return shares.get(answers);
  }
  function answersFor(base, patternIndex, part, length, labelled) {
    var mark = (labelled ? 'labelled:' : '') + part + ':' + length + ':' + core.blockKey(base, patternIndex);
    var answers = kept.get(mark);
    if (answers) { kept.delete(mark); kept.set(mark, answers); return answers; }
    answers = {};
    if (kept.size >= KEPT_MAPS) kept.delete(kept.keys().next().value);
    kept.set(mark, answers);
    return answers;
  }

  var ROOM = Object.freeze({ state: 'room', ways: Object.freeze([]) });

  // The room map for the part being edited and the note length being drawn.
  // -> { part, at(row, note) -> { state: 'room'|'trick'|'none', ways } }
  // The Tune, the Bass and the Drums always have room: each keeps a channel
  // (planner-rules.md 1). The Chords give way to the drums and to the
  // notes the Tune and the Bass already play, so their map is the planner's.
  // options.leave: { part, index }, a note not to count (being moved); in a
  // labelled block the index is in core.planCells.intent's list of the part.
  // A labelled block's map is its edit-time plan's (core.planEdits.asParts),
  // so a place it offers, written by core.planEdits and played, is heard.
  // With Thicken on the part's sound (SND-019), each answer also says
  // whether the note gets its second layer there (`thick`), the planner's
  // own answer.
  function roomMap(song, patternIndex, part, length, options) {
    if (part !== 'chords' && (part === 'drums' || !marked(song, part))) return { part: part, at: function () { return ROOM; } };
    var labelled = isLabelled(song, patternIndex);
    var base = without(labelled ? core.planEdits.asParts(song, patternIndex) : song, patternIndex, options && options.leave);
    var parts = partsOf(base, patternIndex);
    if (part !== 'chords') {
      // A Tune or Bass note changes the rest only through the chord notes it
      // shares, so its answer depends on its pitch class only where a chord
      // of the block plays it.
      var chordClass = {};
      (parts.chords || []).forEach(function (n) { chordClass[mod12(n.note)] = true; });
      var layers = answersFor(base, patternIndex, part, length, labelled);
      return {
        part: part,
        at: function (row, note) {
          var key = row + ':' + (chordClass[mod12(note)] ? mod12(note) : 'free');
          if (!layers[key]) layers[key] = probeLayer(base, patternIndex, part, row, note, length, shareFor(layers), labelled);
          return layers[key];
        }
      };
    }
    // The answer depends on the note only through its pitch class, and only
    // for pitch classes the Tune, the Bass or that step's chord already
    // play; every other pitch class gets the same answer.
    var playing = {};
    ['tune', 'bass'].forEach(function (name) { (parts[name] || []).forEach(function (n) { playing[mod12(n.note)] = true; }); });
    var free = -1;
    var cache = answersFor(base, patternIndex, part, length, labelled);
    function bucket(row, note) {
      var pc = mod12(note);
      var own = (parts.chords || []).some(function (n) { return n.row === row && mod12(n.note) === pc; });
      if (playing[pc] || own) return pc;
      return 'free';
    }
    function freeNote(row) {
      for (var pc = 0; pc < 12; pc++) {
        if (playing[pc]) continue;
        if ((parts.chords || []).some(function (n) { return n.row === row && mod12(n.note) === pc; })) continue;
        return 60 + pc;
      }
      return -1;
    }
    return {
      part: part,
      at: function (row, note) {
        var b = bucket(row, note);
        var key = row + ':' + b;
        if (!cache[key]) {
          var n = note;
          if (b === 'free') { free = freeNote(row); n = free < 0 ? note : free; }
          cache[key] = probe(base, patternIndex, row, n, length, shareFor(cache), labelled);
        }
        return cache[key];
      }
    };
  }

  // The smallest changes that make room for a note where there is none, as
  // the planner can name them: start later, or make it shorter.
  // -> [{ kind: 'later', steps, row, length } | { kind: 'shorter', length }]
  var LATEST = 8;     // steps later to look [A: two beats either way is "near"]
  function suggestions(song, patternIndex, part, row, note, length, options) {
    var rows = song.patterns[patternIndex].rows;
    var out = [];
    var map = roomMap(song, patternIndex, part, length, options);
    for (var k = 1; k <= LATEST && row + k < rows; k++) {
      var len = Math.min(length, rows - row - k);
      var m = len === length ? map : roomMap(song, patternIndex, part, len, options);
      if (m.at(row + k, note).state !== 'none') { out.push({ kind: 'later', steps: k, row: row + k, length: len }); break; }
    }
    for (var l = length - 1; l >= 1; l--) {
      if (roomMap(song, patternIndex, part, l, options).at(row, note).state !== 'none') { out.push({ kind: 'shorter', length: l }); break; }
    }
    return out;
  }

  // How a selected note fits (board desktop-27, "How it fits"): the drum
  // hits its chord takes turns with, and the chord's notes left to the Tune
  // or the Bass. -> { turns, shared: [MIDI notes] }
  function howItFits(song, patternIndex, part, index) {
    var parts = partsOf(song, patternIndex);
    var n = part === 'chords' && parts.chords ? parts.chords[index] : null;
    if (!n) return { turns: 0, shared: [] };
    var input = core.blockPlan(song, patternIndex, core.songPace(song));
    var r = App.allocator.plan(input);
    var chordIndex = -1;
    var rowStart = core.rowStarts(song, patternIndex, core.songPace(song))[n.row];
    input.parts.chords.chords.forEach(function (c, i) { if (c.on === rowStart) chordIndex = i; });
    var chord = input.parts.chords.chords[chordIndex];
    var turns = 0;
    var shared = [];
    r.report.decisions.forEach(function (d) {
      if (d.part === 'chords' && d.what === 'turn' && d.frames[0] < chord.off && d.frames[1] >= chord.on) turns++;
      if (d.what === 'shared' && d.chord === chordIndex && shared.indexOf(d.note) === -1) shared.push(d.note);
    });
    shared.sort(function (a, b) { return a - b; });
    return { turns: turns, shared: shared };
  }

  // Add movement (simple-mode.md 2.1): turns one movement of a part's note
  // on or off, keeping the others. The movement belongs to the note: a
  // note Fill for me wrote stays Fill for me's, so a chord change writes it
  // again with its movement (chord-model.js). Changes `note`.
  function setMovement(note, key, on) {
    var moves = {};
    Object.keys(note.moves || {}).forEach(function (k) { if (note.moves[k]) moves[k] = true; });
    if (on) moves[key] = true; else delete moves[key];
    if (Object.keys(moves).length) note.moves = moves; else delete note.moves;
  }

  // ---- an imported song's parts (docs/design/imported-songs.md 3)

  // A channel part's name: what it mostly plays, two jobs joined with the
  // bigger share first, numbered where two parts would share a name.
  // list: core.channelParts.partList's answer.
  function channelPartName(list, key) {
    var p = (list || []).filter(function (x) { return x.key === key; })[0];
    if (!p) return ui.t('imported.part.channel', { letter: String.fromCharCode(65 + App.core.channelParts.channelOf(key)) });
    var words = p.roles.map(function (r) { return ui.t('imported.part.' + r); });
    // The second job is written small, as in "Drums and bass" (section 8).
    var name = words.length > 1 ? ui.t('imported.part.joined', { a: words[0], b: words[1].toLowerCase() }) : words[0];
    return p.number ? ui.t('imported.part.numbered', { name: name, n: p.number }) : name;
  }
  // The name of the sound a note of an imported song plays: its sample and
  // ornament together are one sound, named by category and number (5.2).
  function cellSoundName(song, n) {
    var list = App.core.channelParts.soundsOf(song);
    var sm = list.filter(function (x) { return x.sample === (n.sample || 0) && x.ornament === (n.ornament || 0); })[0];
    if (!sm) return '';
    var kind = sm.drum ? ui.t('imported.drum.' + sm.drum) : ui.t('imported.part.' + sm.category);
    return ui.t('imported.sound-name', { kind: kind, n: sm.number });
  }
  // A channel part's colour: the channel's own (A blue, B orange, C purple, as the boards).
  function channelColour(key) {
    if (!App.core.channelParts || !App.core.channelParts.isChannelPart(key)) return null;
    return 'var(--part-' + (App.core.channelParts.channelOf(key) % 6 + 1) + ')';
  }

  // Following the step playing (UIX-028). o: { row, steps, perBar, paged,
  // zoom, viewBar, start, view, gridW }: paged at zoom 1 the roll shows the
  // bar playing ({ bar }); otherwise it scrolls sideways a page at a time
  // ({ scroll }: px) when the step has left the view [start, start + view)
  // of a grid gridW px wide. Null: nothing to move.
  function followRoll(o) {
    if (o.paged && o.zoom === 1) {
      var bar = Math.floor(o.row / o.perBar);
      return bar !== o.viewBar ? { bar: bar } : null;
    }
    if (!(o.gridW > 0) || !(o.steps > 0)) return null;
    var stepW = o.gridW / o.steps;
    var at = ui.scrollToKeep(o.start, o.view, o.row * stepW, (o.row + 1) * stepW);
    return at === null ? null : { scroll: at };
  }

  ui.rollModel = {
    channelPartName: channelPartName,
    channelColour: channelColour,
    cellSoundName: cellSoundName,
    setMovement: setMovement,
    LOWEST: LOWEST,
    HIGHEST: HIGHEST,
    noteName: noteName,
    rowsFor: rowsFor,
    snapSize: snapSize,
    snapRow: snapRow,
    stepsPerBar: stepsPerBar,
    bars: bars,
    keyChoices: keyChoices,
    roomMap: roomMap,
    suggestions: suggestions,
    howItFits: howItFits,
    followRoll: followRoll
  };
})();
