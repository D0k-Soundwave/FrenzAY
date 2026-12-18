// SPDX-License-Identifier: GPL-3.0-or-later
// Text tab in and out (NOT-016, roadmap M4.21; docs/design/tab-song-building.md
// section 6): the plain-text tab found on the internet (groups of six lines
// of dashes and fret numbers, four for a bass) read into notes, with the
// one question it cannot answer itself (how many columns make one beat)
// and a report of what it could not read; a staff's tab written out the
// same way. Pure: no page. Loaded on first use (the notation group), after
// score.js and entry.js.
//
//   App.notation.readTextTab(text) -> { ok, strings: open notes highest
//     first, tuning (a preset's id or 'custom'), instrument, steps (columns
//     of time), notes: [{ step, notes: [{ string, fret, midi }] lowest
//     first, slide }], bars (steps a bar line comes before), guess (columns
//     a beat, from the bar lines), skipped: [{ line, text }] (lines that
//     look like tab but could not be read), techniques (letters read and
//     played as ordinary notes) }; ok false when no tab is found
//   App.notation.textTabEvents(read, columnsPerBeat, rowsPerBeat) ->
//     { rows, events: [{ row, rows, notes: [midi], strings: [string], slide }] }
//   App.notation.placeTextTab(song, staffId, step, read, columnsPerBeat,
//     sample) -> { notes, left, chordsLeft, blocksAdded, moved }: the notes
//     written on the staff's channel from the song-order row `step`, its
//     tab set to the tuning read; left: notes past the song's end, not
//     written; chordsLeft: chords written as their lowest note for want of
//     room; moved (only where some were): notes (a chord counts once) moved
//     by whole octaves into the song's notes (21 to 119), so the song stays
//     one that can be saved
//   App.notation.writeTextTab(song, staffId) -> the staff's tab as text:
//     a line for each string, its name first, a column for each row (two
//     where a fret has two digits), a bar line between bars; null when the
//     staff shows no tab
//
// Our own rules:
// - A tab line: an optional string name (E, e, A, F#, Bb...), an optional
//   bar line, then dashes, fret numbers, bar lines and the letters of
//   guitar techniques, with at least MIN_DASHES dashes. Lines that are
//   next to each other make a group; a group of 4 to 8 lines is a staff's
//   strings, top line the highest string. Groups follow each other in
//   time. A line with dashes that is not a tab line, or a group of another
//   size, is listed as skipped by its line number (from 1).
// - Every character column is one step of time, apart from bar lines. Two
//   digits that make a fret on the neck (up to 24) are one fret. / or \
//   between two frets of a string is a slide from the first; h, p, b, r,
//   ~, x and the like are counted and the notes played as ordinary notes.
// - The tuning is read from the names when every line has one and they
//   are a preset's; names alone are given octaves from the top string
//   down, each the nearest below the one above; no names: standard tuning
//   for the number of strings.
// - The guess: the most common bar length in steps over the time
//   signature's 4 beats [A: most text tab is in 4/4], at least 1; with no
//   bar lines, NO_BARS_GUESS.
// - A note lasts until the next one starts; the last until the end.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var notation = App.notation = App.notation || {};

  var MIN_DASHES = 4;        // [A: a line of tab has a run of dashes; prose seldom has four]
  var BEATS = 4;             // [A: most text tab is in 4/4]
  var NO_BARS_GUESS = 2;     // [A: two columns a beat, eighth notes as one column each]
  var NECK = 24;             // [P: as tab.js, a 24-fret neck]
  var BARS_A_LINE = 4;       // copy as text: a new set of lines every 4 bars (ruled 30 November 2026)
  var MOST_POSITIONS = 255;  // [P: PT3's most positions, src/core/song.js]: a paste adds blocks up to this, the rest is left out and counted
  var LF = String.fromCharCode(10);
  var LINE = /^\s*([A-Ga-g][#b]?)?\s*[|:]?(.*)$/;
  var BODY = /^[-0-9|hpbrxX/\\~()sStv^.*=<>]+$/;
  var TECH = /[hpbrxX~()sStv^.*=<>]/;
  var LETTERS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  var FLAT = { Db: 1, Eb: 3, Gb: 6, Ab: 8, Bb: 10 };
  var TOP = { guitar: 64, bass: 43 };   // [P: the top string of standard tuning, E4 and G2]
  var NOTE_MIN = 21;         // [P: the song's lowest note, src/core/song.js]
  var NOTE_MAX = 119;        // [P: the song's highest note, src/core/song.js]

  function pcOf(name) {
    var n = name.charAt(0).toUpperCase() + name.slice(1);
    if (FLAT[n] !== undefined) return FLAT[n];
    var i = LETTERS.indexOf(n);
    return i === -1 ? null : i;
  }

  // Each line as a tab line ({ name, body }) or not (null).
  function tabLine(text) {
    var line = text.replace(/\s+$/, '');
    var m = LINE.exec(line);
    if (!m) return null;
    var body = m[2].replace(/\s+$/, '');
    if ((body.match(/-/g) || []).length < MIN_DASHES) return null;
    return { name: m[1] || null, body: body, good: BODY.test(body) };
  }

  function tuningFor(names, count) {
    var instrument = count <= 5 ? 'bass' : 'guitar';
    var presets = notation.TAB_TUNINGS.filter(function (t) { return t.strings.length === count; });
    var upper = names.every(Boolean) ? names.map(function (n) { return n.toUpperCase(); }) : null;
    if (upper) {
      var found = presets.filter(function (t) {
        return notation.stringNames(t.strings).map(function (n) { return n.toUpperCase(); }).join(' ') === upper.join(' ');
      })[0];
      if (found) return { tuning: found.id, strings: found.strings.slice(), instrument: found.instrument };
      // Names alone: octaves from the top string down.
      var pcs = names.map(pcOf);
      if (pcs.every(function (p) { return p !== null; })) {
        var top = TOP[instrument];
        var strings = [];
        pcs.forEach(function (pc, i) {
          var below = i === 0 ? top + 1 : strings[i - 1];
          var m = below - 1;
          while (((m % 12) + 12) % 12 !== pc) m -= 1;
          strings.push(m);
        });
        // Read downwards with no floor, the lowest string can fall below the
        // song's lowest note (a ukulele's names read as a bass, a group whose
        // names repeat): the strings are moved up by whole octaves until it
        // is not.
        var lowest = Math.min.apply(null, strings);
        var up = lowest < NOTE_MIN ? 12 * Math.ceil((NOTE_MIN - lowest) / 12) : 0;
        return { tuning: 'custom', strings: strings.map(function (m) { return m + up; }), instrument: instrument };
      }
    }
    var first = presets.filter(function (t) { return t.instrument === instrument; })[0] || presets[0];
    if (!first) return null;
    return { tuning: first.id, strings: first.strings.slice(), instrument: first.instrument };
  }

  function readTextTab(text) {
    var lines = String(text || '').split(/\r?\n/);
    var skipped = [];
    var groups = [];
    var run = [];
    function endRun() {
      if (run.length >= 4 && run.length <= 8) groups.push(run);
      else run.forEach(function (r) { skipped.push({ line: r.at + 1, text: lines[r.at] }); });
      run = [];
    }
    lines.forEach(function (text, at) {
      var t = tabLine(text);
      if (t && t.good) { run.push({ at: at, name: t.name, body: t.body }); return; }
      endRun();
      if (t) skipped.push({ line: at + 1, text: text });
    });
    endRun();
    if (!groups.length) return { ok: false, skipped: skipped };
    // The tuning of the first group; later groups of another size are skipped.
    var count = groups[0].length;
    var tuning = tuningFor(groups[0].map(function (r) { return r.name; }), count);
    if (!tuning) return { ok: false, skipped: skipped };
    var notes = [];
    var bars = [];
    var techniques = 0;
    var step = 0;
    var open = {};          // string -> the last note on it: { note, slide pending }
    groups.forEach(function (g) {
      if (g.length !== count) { g.forEach(function (r) { skipped.push({ line: r.at + 1, text: lines[r.at] }); }); return; }
      var width = Math.max.apply(null, g.map(function (r) { return r.body.length; }));
      var cols = [];
      for (var c = 0; c < width; c++) cols.push({ bar: 0, frets: [], slides: [] });
      g.forEach(function (r, si) {
        var b = r.body;
        for (var i = 0; i < b.length; i++) {
          var ch = b.charAt(i);
          if (/[0-9]/.test(ch)) {
            var two = /[0-9]/.test(b.charAt(i + 1)) ? Number(b.substr(i, 2)) : null;
            var fret = two !== null && two <= NECK ? two : Number(ch);
            cols[i].frets.push({ string: si + 1, fret: fret });
            if (two !== null && two <= NECK) i += 1;
          } else if (ch === '|') cols[i].bar += 1;
          else if (ch === '/' || ch === '\\') cols[i].slides.push(si + 1);
          else if (TECH.test(ch)) techniques += 1;
        }
      });
      cols.forEach(function (col) {
        if (col.bar * 2 > count && !col.frets.length) {
          if (step > 0 && bars[bars.length - 1] !== step) bars.push(step);
          return;
        }
        col.slides.forEach(function (s) { if (open[s]) open[s].slide = true; });
        if (col.frets.length) {
          var list = col.frets.map(function (f) { return { string: f.string, fret: f.fret, midi: tuning.strings[f.string - 1] + f.fret }; });
          list.sort(function (a, b) { return a.midi - b.midi || b.string - a.string; });
          var ev = { step: step, notes: list, slide: false };
          notes.push(ev);
          list.forEach(function (n) { open[n.string] = ev; });
        }
        step += 1;
      });
    });
    if (!notes.length) return { ok: false, skipped: skipped };
    // The guess: the most common bar length over four beats.
    var lengths = {};
    var best = null;
    bars.forEach(function (b, i) {
      var len = b - (i ? bars[i - 1] : 0);
      if (len <= 0) return;
      lengths[len] = (lengths[len] || 0) + 1;
      if (best === null || lengths[len] > lengths[best]) best = len;
    });
    var guess = best === null ? NO_BARS_GUESS : Math.max(1, Math.round(best / BEATS));
    return {
      ok: true, strings: tuning.strings, tuning: tuning.tuning, instrument: tuning.instrument, steps: step,
      notes: notes, bars: bars, guess: guess, skipped: skipped, techniques: techniques
    };
  }

  function textTabEvents(read, columnsPerBeat, rowsPerBeat) {
    var cpb = Math.max(1, Math.floor(columnsPerBeat));
    var rowOf = function (step) { return Math.round(step * rowsPerBeat / cpb); };
    var rows = Math.max(1, rowOf(read.steps));
    var events = read.notes.map(function (n, i) {
      var row = rowOf(n.step);
      var next = i + 1 < read.notes.length ? rowOf(read.notes[i + 1].step) : rows;
      return { row: row, rows: Math.max(1, next - row), notes: n.notes.map(function (p) { return p.midi; }), strings: n.notes.map(function (p) { return p.string; }), slide: n.slide };
    });
    // Two notes rounded onto one row: the later wins.
    events = events.filter(function (e, i) { return i + 1 >= events.length || events[i + 1].row !== e.row; });
    return { rows: rows, events: events };
  }

  // A block added at the song's end, as long as its last block, empty:
  // its cells and its parts' notes.
  function addBlock(song) {
    var last = song.patterns[song.positions[song.positions.length - 1]];
    var block = JSON.parse(JSON.stringify(last));
    App.core.songChips.cellAddresses(block).forEach(function (at) { App.core.songChips.setCellsAt(block, at, App.core.songChips.cellsAt(block, at).map(function () { return null; })); });
    if (block.parts) Object.keys(block.parts).forEach(function (k) { block.parts[k] = []; });
    delete block.events;
    delete block.chords;
    delete block.name;
    song.patterns.push(block);
    song.positions.push(song.patterns.length - 1);
  }

  // The text tab written from row `step` of the song on the staff's
  // channel; blocks are added at the end as the notes need them.
  // -> { notes, left, chordsLeft, blocksAdded }
  function placeTextTab(song, staffId, step, read, columnsPerBeat, sample) {
    var ch = notation.staffChannel(staffId);
    var out = { notes: 0, left: 0, chordsLeft: 0, blocksAdded: 0 };
    if (ch === null) return out;
    notation.setTab(song, staffId, { instrument: read.instrument });
    if (read.tuning === 'custom') notation.setTab(song, staffId, { tuning: 'custom', strings: read.strings });
    else notation.setTab(song, staffId, { tuning: read.tuning });
    var made = textTabEvents(read, columnsPerBeat, song.rowsPerBeat || 4);
    made.events.forEach(function (e) {
      var low = Math.min.apply(null, e.notes);
      var high = Math.max.apply(null, e.notes);
      var by = low < NOTE_MIN ? 12 * Math.ceil((NOTE_MIN - low) / 12) : high > NOTE_MAX ? -12 * Math.ceil((high - NOTE_MAX) / 12) : 0;
      if (!by) return;
      e.notes = e.notes.map(function (m) { return Math.max(NOTE_MIN, Math.min(NOTE_MAX, m + by)); });
      out.moved = (out.moved || 0) + 1;
    });
    if (made.events.length && song.positions.length) {
      var lastRow = step + made.events[made.events.length - 1].row;
      while (!notation.placeOfRow(song, lastRow) && song.positions.length < MOST_POSITIONS) { addBlock(song); out.blocksAdded += 1; }
    }
    var placed = [];
    made.events.forEach(function (e) {
      var where = notation.placeOfRow(song, step + e.row);
      if (!where) { out.left += 1; return; }
      var at = { position: where.position, row: where.row, staff: staffId };
      var entry = { note: e.notes[0], rows: e.rows };
      if (typeof sample === 'number') entry.sample = sample;
      if (!notation.enterNote(song, at, entry)) { out.left += 1; return; }
      out.notes += 1;
      placed.push({ at: at, e: e, step: step + e.row });
    });
    placed.forEach(function (p) {
      if (p.e.notes.length > 1) {
        var r = notation.writeTabChord(song, p.at, ch, p.e.notes, notation.tabOptions(song, staffId).chords);
        if (r.full) out.chordsLeft += 1;
        if (r.done) notation.setTab(song, staffId, { pin: { step: p.step, strings: p.e.strings } });
      } else {
        notation.setTab(song, staffId, { pin: { step: p.step, string: p.e.strings[0] } });
      }
    });
    placed.forEach(function (p) { if (p.e.slide) notation.setTabSlide(song, p.at, ch, true); });
    return out;
  }

  // The staff as text tab: one line per string, name first, a column per
  // row (two when any fret has two digits), a bar line between bars, slides
  // marked; a new set of lines every BARS_A_LINE bars, a blank line between.
  function writeTextTab(song, staffId) {
    var score = notation.buildScore(song, {});
    if (!score.ok) return null;
    var staff = score.staves.filter(function (s) { return s.id === staffId; })[0];
    var setting = staff ? notation.tabSetting(song, staff) : null;
    if (!setting) return null;
    var ch = notation.staffChannel(staffId);
    var frets = notation.tabFrets(staff, setting, score.rowsPerBar, ch === null ? null : notation.tabChords(song, ch, { kept: true }), score.key,
      ch === null ? null : notation.tabSlides(song, ch));
    var total = score.measures * score.rowsPerBar;
    var at = {};
    var wide = false;
    frets.forEach(function (f) {
      if (f.tied || f.string === null) return;
      var list = f.chord ? f.chord.filter(function (c) { return c.string !== null; }) : [{ string: f.string, fret: f.fret, midi: f.midi }];
      at[f.step] = { list: list, slide: f.slide, midi: f.midi };
      list.forEach(function (c) { if (c.fret > 9) wide = true; });
    });
    var w = wide ? 2 : 1;
    var nameWidth = Math.max.apply(null, setting.names.map(function (n) { return n.length; }));
    var pad = function (text, n, by) { while (text.length < n) text += by; return text; };
    var steps = Object.keys(at).map(Number).sort(function (a, b) { return a - b; });
    var per = BARS_A_LINE * score.rowsPerBar;
    var systems = [];
    for (var from = 0; from < total; from += per) systems.push(system(from, Math.min(total, from + per)));
    return systems.join(LF + LF);
    function system(start, end) {
      return setting.names.map(function (name, si) {
        var line = pad(name, nameWidth, ' ') + '|';
        var mark = null;     // a slide to write in the next empty column of this string
        for (var r = start; r < end; r++) {
        var here = at[r];
        var mine = here ? here.list.filter(function (c) { return c.string === si + 1; })[0] : null;
        var cell;
        if (mine) {
          cell = pad(String(mine.fret), w, '-');
          mark = null;
          if (here.slide) {
            var next = steps.filter(function (s) { return s > r; })[0];
            if (next !== undefined) mark = at[next].midi >= here.midi ? '/' : '\\';
          }
        } else if (mark) { cell = pad(mark, w, '-'); mark = null; } else cell = pad('', w, '-');
        line += cell;
        if ((r + 1) % score.rowsPerBar === 0) line += '|';
        }
        return line;
      }).join(LF);
    }
  }

  notation.readTextTab = readTextTab;
  notation.textTabEvents = textTabEvents;
  notation.placeTextTab = placeTextTab;
  notation.writeTextTab = writeTextTab;
})();
