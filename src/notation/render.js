// SPDX-License-Identifier: GPL-3.0-or-later
// The score drawn (NOT-004, NOT-005, docs/15-notation-and-tab.md section 3,
// boards desktop-15-notation, desktop-17-split, phone-07-notation): the
// score model (score.js) drawn with the drawing library (VexFlow, its music
// font inside the file, vendor/vexflow/) into an SVG in the page. Loaded on
// first use (the notation group), after the library.
//
//   App.notation.renderScore(host, score, options) -> drawing
//     options: { width, staves (ids to draw; all when left out), label(id)
//       -> the staff's name, colour(id) -> a CSS colour or null, minWidth
//       (a measure's least width), keySpec, measureLabel(index) -> the
//       text over a measure (its number when left out), scale (the drawing
//       shrunk by this; 1 when left out), tab(id) -> null or { names (the
//       strings, highest first), frets (tab.js tabFrets) }: a tab staff
//       under the staff, notation(id) -> false to leave the staff's notes
//       out and draw its tab alone (true when left out), background (the
//       colour behind a fret number), lineStartLabels (a bar number only at
//       each line's start), header(id) -> a line of text over
//       each staff at each line's start, in place of the names at the
//       left (none when left out), chords: [{ measure, row, name,
//       guessed }] (harmony.js chordSymbols) drawn over the top notation
//       staff, clear of its notes; a guessed name in italic, in
//       guessColour (a CSS colour; the text colour when left out); with
//       help: true each name carries data-help and data-help-values for
//       the app's hover card (notation.chord-symbol, or
//       notation.chord-guessed for a guess) }
//     A chord name's element is a group of class chord-symbol, and
//     chord-guessed as well for a guess, carrying data-measure and
//     data-row.
//     A tab staff starts with small T, A, B letters inside it; its frets
//     have stems and beams under it, so the tab alone shows the rhythm.
//     drawing: { svg, height, scale, systemHeight, top, systems (count),
//       staffHeight, measures: [{ index, system, x0, x1, top, bottom,
//       points: [{ row, x }] }], notes: [{ staff, measure, row, rows,
//       element }], xOfRow(rowInSong) -> { x, top, bottom } or null,
//       noteAt(staffId, rowInSong) -> the drawn note sounding there or
//       null, placeAt(x, y) -> { staff, clef, measure, row, line } under a
//       point, or null; tabNoteAt(staffId, rowInSong) -> the drawn fret
//       sounding there, tabPlaceAt(x, y) -> { staff, measure, row, string }
//       under a point of a tab staff, or null, tabLineAt(staffId,
//       rowInSong) -> { x, top, spacing, strings } of the tab staff there }
//     A tab fret's element carries data-tab and data-string (a chord's:
//     its highest note's string), and the class tab-shifted when the note
//     is shown an octave nearer than it sounds. A chord's frets stand on
//     their strings at one place, its name (frets' name) over the tab.
//     The places xOfRow, placeAt and the sizes give are on the page, after
//     the scale; a measure's own x0, x1 and points are the drawing's. line
//     is the staff position under the point as a step count (octave * 7 +
//     letter, C 0 to B 6), so the treble clef's top line, F5, is 38.
//
// Our own layout: a margin for the staff names, which stand at its right
// against the line's start; as many measures to a line as fit
// (draw-model.js systemsFor); the staves of a line one under the other
// joined at the left; the clef and key at each line's start, the time at
// the first; the tempo over the top staff where it changes; each measure's
// label over the top staff. Ties across a line's end are drawn as far as
// the line goes.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var notation = App.notation = App.notation || {};

  var MARGIN = 64;        // least room for the staff names at the left [A: fits "Chords" at 13 px]
  var TEMPO_REACH = 140;  // from a bar's start, where its tempo mark can reach [A: the note, '=' and a three digit number]
  var TEMPO_LEFT = 4;     // a mark over the clef starts this far into the line [A: as the measure number's 4]
  var TEMPO_WIDTH = 62;   // a tempo mark's width: the note, '=' and three digits [M: 30 November 2026, the drawn mark in the tab browser test, 60 px in Chrome and Firefox at 1440 x 900, 62 at 1366 x 768]
  var TEMPO_GAP = 4;      // from a mark over the clef to the first note [A: as TEMPO_LEFT]
  var TEMPO_HEIGHT = 56;  // the name's baseline over the staff's top line, clear of a tempo mark [A: set so the name clears the 24 px tall mark; checked by the chord name test]
  var NAME_CHAR = 7.5;    // a staff name's width a letter at 13 px [A: Inter's average letter]
  // The top line of each clef as a step count (octave * 7 + letter).
  var TOP_LINE = { treble: 38, percussion: 38, bass: 26 };   // [P: F5 and A3, the staves' top lines]
  var STAVE_GAP = 92;     // from one staff to the next in a line [A: the board's spacing, desktop-15]
  var SYSTEM_GAP = 40;    // between lines, under the last staff [A]
  var TOP = 36;           // over the first line, for measure numbers and tempo [A]
  var FIRST_EXTRA = 90;   // a line's first measure: its clef, key and time [A]
  var MIN_WIDTH = 300;    // a measure's least width [A: two measures to a line at the board's 760]
  var TAB_SPACING = 15;   // between tab lines [C: a fret digit at 11 pt is about 12 px tall, plus 3 px; the library's own 13 px let a chord's digits touch]
  var TAB_ROOM = 2;       // tab line spaces kept over and under a tab staff [A: room for the octave marks]
  var TAB_UNDER = 92;     // from a staff to its tab staff under it [A: as STAVE_GAP]
  var STRING_ROOM = 14;   // the string names' column at the left of a tab staff [A: one letter and a sharp at 10 px]
  var TAB_BELOW = 4;      // tab line spaces kept under a tab staff for the stems and beams [A: a stem's 35 px and a beam]
  var TAB_LETTERS = 22;   // room at a tab line's start for the T, A, B letters [A: a 9 px letter and its gap]
  var HEADER_ROOM = 18;   // over each staff for its header line [A: a 13 px line of text and a gap]
  var CHORD_CLEAR = 8;    // a chord's name stands this far over the top line, or over its highest note [A: a gap of one line space]
  var NOTE_HALF = 5;      // half a note head's height [A]
  var CHORD_SIZE = 13;    // a chord name's size in points over the score [A: as the staff names; the board's names stand as tall as them]
  var TEMPO_LIFT = 6;     // a mark over the clef stands this much higher, over the measure number [C: it met the number by 4 px (mark foot 311 px, number top 307 px; measured 30 November 2026 in the tab browser test) + a 2 px gap]
  var TEMPO_ROOM = 16 + TEMPO_LIFT; // more under the first staff's header when a tempo mark stands over its first bar [A: the mark's height; C: + TEMPO_LIFT, so the mark keeps its gap under the header]
  var HEADER_MARGIN = 44; // the left margin when headers replace the names [A: about the board desktop-16-tab's]

  var ACC = { sharp: '#', flat: 'b', natural: 'n', 'double-sharp': '##', 'double-flat': 'bb' };
  var MAJORS = ['Cb', 'Gb', 'Db', 'Ab', 'Eb', 'Bb', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#'];
  var MINORS = ['Abm', 'Ebm', 'Bbm', 'Fm', 'Cm', 'Gm', 'Dm', 'Am', 'Em', 'Bm', 'F#m', 'C#m', 'G#m', 'D#m', 'A#m'];

  function keySpec(key) {
    var i = Math.max(0, Math.min(14, (key && key.fifths || 0) + 7));
    return key && key.mode === 'minor' ? MINORS[i] : MAJORS[i];
  }

  function renderScore(host, score, options) {
    var VF = window.VexFlow;
    if (!VF) throw new Error('the drawing library has not loaded');
    var o = options || {};
    var width = Math.max(200, Math.floor(o.width || host.clientWidth || 800));
    var ids = o.staves || score.staves.map(function (s) { return s.id; });
    var staves = score.staves.filter(function (s) { return ids.indexOf(s.id) !== -1; });
    if (!staves.length) staves = score.staves.slice(0, 1);
    var label = o.label || function (id) { return id; };
    var colour = o.colour || function () { return null; };
    var measureLabel = o.measureLabel || function (mi) { return String(mi + 1); };
    var scale = o.scale > 0 ? Math.min(4, o.scale) : 1;   // smaller to fit a pane; larger for a zoom (at most 4 times)
    var shown = width;
    width = Math.floor(width / scale);
    var header = o.header || null;
    // A name's width as the page's text font draws it (the estimate by letters
    // where there is no canvas to measure with).
    var measureCtx = null;
    try { measureCtx = host.ownerDocument.createElement('canvas').getContext('2d'); } catch { measureCtx = null; }
    if (measureCtx) measureCtx.font = '13pt Inter, sans-serif';   // the drawing library's sizes are points: 13 pt is 17.3 px
    var nameWidth = function (text) { return measureCtx ? measureCtx.measureText(String(text)).width : String(text).length * NAME_CHAR; };
    var longest = Math.max.apply(null, staves.map(function (st) { return nameWidth(label(st.id)); }));
    var margin = header ? HEADER_MARGIN : Math.max(MARGIN, Math.ceil(longest) + 16);
    var firstOnly = !!o.lineStartLabels;   // bar numbers at each line's start only
    var headRoom = header ? HEADER_ROOM : 0;
    // Each staff's notation, its tab, or both; and where each starts in a line.
    var tabOf = {};
    var shows = {};
    staves.forEach(function (st) {
      var tb = o.tab ? o.tab(st.id) : null;
      tabOf[st.id] = tb && tb.names && tb.names.length ? tb : null;
      shows[st.id] = !tabOf[st.id] || !o.notation || o.notation(st.id) !== false;
    });
    var anyTab = staves.some(function (st) { return tabOf[st.id]; });
    if (anyTab) margin += STRING_ROOM;
    var tabHeight = function (tb) { return (tb.names.length - 1 + TAB_ROOM + TAB_BELOW) * TAB_SPACING + 24; };
    var offsets = [];
    var blockTop = 0;
    // With headers, the tempo mark stands under the first one, over the first bar.
    var tempoRoom = header && score.tempos && score.tempos.length ? TEMPO_ROOM : 0;
    staves.forEach(function (st, sti) {
      var tb = tabOf[st.id];
      var room = headRoom + (sti === 0 ? tempoRoom : 0);
      offsets.push({ head: blockTop, staff: blockTop + room, tab: blockTop + room + (shows[st.id] ? TAB_UNDER : 0) });
      blockTop += room + (shows[st.id] ? STAVE_GAP : 0) + (tb ? tabHeight(tb) : 0);
    });
    var linesHeight = blockTop;
    var fretAt = {};
    var tempoOverClef = {};   // measures whose tempo mark stands over the clef, left of the notes
    staves.forEach(function (st) {
      var map = fretAt[st.id] = {};
      if (tabOf[st.id]) tabOf[st.id].frets.forEach(function (f) { map[f.measure + ':' + f.row] = f; });
    });
    var systems = notation.systemsFor(score.measures, width - margin - 8, { minWidth: o.minWidth || MIN_WIDTH, firstExtra: FIRST_EXTRA });
    var systemHeight = linesHeight + SYSTEM_GAP;
    var height = TOP + systems.length * systemHeight;
    var placed = [];   // per line, per staff: each measure's stave and edges
    var tabPlaced = [];   // per line: each tab staff's measures

    host.textContent = '';
    var renderer = new VF.Renderer(host, VF.Renderer.Backends.SVG);
    renderer.resize(width, height);
    var ctx = renderer.getContext();
    ctx.setFillStyle('currentColor');
    ctx.setStrokeStyle('currentColor');
    if (o.background && ctx.setBackgroundFillStyle) ctx.setBackgroundFillStyle(o.background);
    var svg = host.querySelector('svg');

    var ts = score.timeSignature.beats + '/' + score.timeSignature.unit;
    var spec = o.keySpec || keySpec(score.key);
    var drawnMeasures = [];
    var drawnNotes = [];
    var slideFrom = {};    // staff id -> the last fret drawn, while it slides: { n, system, midi }
    var slides = [];
    var pendingTies = {};   // staff id + voice -> the last drawn note tied on, with its line
    var ties = [];

    // A chord typed on a tab staff plays as one note of the song; the
    // score shows all its notes on one stem: the tab's chord notes added
    // to the event's own, lowest first, spelt by the key.
    function withChord(e, st, mi) {
      var f = tabOf[st.id] && e.kind === 'note' ? fretAt[st.id][mi + ':' + e.row] : null;
      if (!f || !f.chord || f.chord.length < 2) return e;
      var sig = notation.keyAlters(score.key.fifths);
      var have = {};
      e.notes.forEach(function (n) { if (n.midi !== undefined) have[n.midi] = n; });
      var list = f.chord.map(function (c) {
        if (have[c.midi]) return have[c.midi];
        var sp = notation.spellPitch(c.midi, score.key.fifths, score.key.mode);
        var acc = sp.alter !== (sig[sp.step] || 0) ? ({ '-2': 'double-flat', '-1': 'flat', 0: 'natural', 1: 'sharp', 2: 'double-sharp' })[sp.alter] : null;
        return { midi: c.midi, step: sp.step, alter: sp.alter, octave: sp.octave, name: sp.name, accidental: e.tieFromPrevious ? null : acc };
      });
      var out = {};
      Object.keys(e).forEach(function (k) { out[k] = e[k]; });
      out.notes = list;
      return out;
    }
    // A staff's tab for one measure: a fret for each note of its first
    // voice; its rests and the notes tied on from before take their time
    // with nothing drawn.
    function tabVoice(st, sti, m, mi) {
      var v = m.voices[0];
      var events = v ? v.events : [];
      var notes = events.map(function (e) {
        var f = fretAt[st.id][mi + ':' + e.row];
        var dur = notation.vexDuration({ kind: 'note', value: e.value, dots: e.dots });
        if (e.kind !== 'note' || !f || f.tied || f.string === null) return new VF.GhostNote(dur);
        var n = new VF.TabNote({ positions: tabPositions(f), duration: dur, stemDirection: -1 }, true);
        var c = colour(st.id);
        if (c) n.setStyle({ fillStyle: c, strokeStyle: c });
        return n;
      });
      // Beams as the score has them, where every note of the group has a fret drawn.
      var beams = ((v && v.beams) || []).filter(function (list) {
        return list.every(function (i) { return notes[i] instanceof VF.TabNote; });
      }).map(function (list) { return new VF.Beam(list.map(function (i) { return notes[i]; })); });
      ((v && v.tuplets) || []).forEach(function (list) {
        var e0 = events[list[0]];
        new VF.Tuplet(list.map(function (i) { return notes[i]; }), { numNotes: e0.tuplet.actual, notesOccupied: e0.tuplet.normal, ratioed: false });
      });
      var voice = new VF.Voice({ numBeats: score.timeSignature.beats, beatValue: score.timeSignature.unit });
      voice.setMode(VF.Voice.Mode.SOFT);
      voice.addTickables(notes);
      return { st: st, sti: sti, voice: voice, notes: notes, events: events, beams: beams };
    }
    // The strings and frets a tab note shows: the chord's when it has one.
    function tabPositions(f) {
      var list = f.chord && f.chord.length ? f.chord.filter(function (p) { return p.string !== null; }) : [f];
      return list.map(function (p) { return { str: p.string, fret: String(p.fret) }; });
    }

    // The chord names by measure.
    var chordsIn = {};
    (o.chords || []).forEach(function (c) { (chordsIn[c.measure] = chordsIn[c.measure] || []).push(c); });
    var chordWidth = function (text) { return nameWidth(text) * CHORD_SIZE / 13; };

    // A measure's chord names over its top notation staff: each at the
    // column of the note or rest at or before its row, not over the
    // measure's number, clear of the notes and stems under it and of a
    // tempo mark at the bar's start.
    function drawChords(mi, x, points, perStaff, drawnStaves) {
      var list = chordsIn[mi];
      if (!list) return;
      var top = null;
      for (var i = 0; i < perStaff.length && !top; i++) if (drawnStaves[perStaff[i].sti]) top = perStaff[i];
      if (!top) return;
      var stave = drawnStaves[top.sti];
      var notesUnder = [];
      top.made.forEach(function (mv) { mv.voice.events.forEach(function (e, j) { if (e.kind === 'note') notesUnder.push(mv.notes[j]); }); });
      var tempoHere = top.sti === 0 && !tempoOverClef[mi] && score.tempos.some(function (tp) { return tp.measure === mi && tp.row === 0; });
      list.forEach(function (c) {
        var at = null;
        points.forEach(function (p) { if (p.row <= c.row && (!at || p.row > at.row || (p.row === at.row && p.x < at.x))) at = p; });
        if (!at) points.forEach(function (p) { if (!at || p.x < at.x) at = p; });
        var nameX = (at ? at.x : x + 12) - 4;
        if (c.row === 0) nameX = Math.max(nameX, x + 8 + 7 * String(measureLabel(mi)).length);
        var w = chordWidth(c.name);
        var y = stave.getYForLine(0) - CHORD_CLEAR;
        notesUnder.forEach(function (n) {
          var nx = n.getAbsoluteX();
          if (nx > nameX + w + 4 || nx + 12 < nameX - 4) return;
          var ys = n.getYs ? n.getYs() : [];
          var high = ys.length ? Math.min.apply(null, ys) - NOTE_HALF : y + CHORD_CLEAR;
          var stem = n.getStemExtents && n.hasStem && n.hasStem() ? n.getStemExtents() : null;
          if (stem && isFinite(stem.topY)) high = Math.min(high, stem.topY);
          y = Math.min(y, high - CHORD_CLEAR);
        });
        if (tempoHere && nameX < x + TEMPO_REACH) y = Math.min(y, stave.getYForLine(0) - TEMPO_HEIGHT - 4);
        var g = ctx.openGroup('chord-symbol');
        if (g && g.setAttribute) {
          g.setAttribute('class', 'vf-chord-symbol' + (c.guessed ? ' chord-guessed' : ''));
          g.setAttribute('data-measure', String(mi));
          g.setAttribute('data-row', String(c.row));
        }
        ctx.save();
        ctx.setFont('Inter, sans-serif', CHORD_SIZE, 'bold', c.guessed ? 'italic' : 'normal');
        if (c.guessed && o.guessColour) ctx.setFillStyle(o.guessColour);
        if (o.help && g && g.setAttribute) {
          g.setAttribute('data-help', c.guessed ? 'notation.chord-guessed' : 'notation.chord-symbol');
          g.setAttribute('data-help-values', JSON.stringify({ chord: c.name }));
        }
        ctx.fillText(c.name, nameX, y);
        ctx.restore();
        ctx.closeGroup();
      });
    }

    systems.forEach(function (line, si) {
      var y0 = TOP + si * systemHeight;
      var extra = FIRST_EXTRA;
      var widths = line.map(function (mi, k) { return k === 0 ? extra : 0; });
      var free = width - margin - 8 - widths.reduce(function (t, w) { return t + w; }, 0);
      var each = free / line.length;
      var x = margin;
      placed[si] = staves.map(function () { return []; });
      tabPlaced[si] = [];
      line.forEach(function (mi, k) {
        var w = each + widths[k];
        var drawnStaves = [];
        var tabStaves = [];
        staves.forEach(function (st, sti) {
          var tb = tabOf[st.id];
          var head = k === 0 && header ? header(st.id) : null;
          if (head) {
            ctx.openGroup('staff-header');
            ctx.save();
            ctx.setFont('Inter, sans-serif', 13, 'bold');
            ctx.fillText(String(head), x + 6, y0 + offsets[sti].head + 12);
            ctx.restore();
            ctx.closeGroup();
          }
          if (tb) {
            var tabStave = new VF.TabStave(x, y0 + offsets[sti].tab, w, { numLines: tb.names.length, spaceAboveStaffLn: TAB_ROOM, spaceBelowStaffLn: TAB_BELOW, spacingBetweenLinesPx: TAB_SPACING });
            // With Tab only, the tempo mark stands over the tab staff, as over a notation staff.
            if (sti === 0 && !shows[st.id]) {
              score.tempos.forEach(function (t) {
                if (t.measure !== mi || t.row !== 0) return;
                tabStave.setTempo({ duration: notation.vexDuration({ kind: 'note', value: t.beat.value, dots: t.beat.dots }).replace(/d+$/, ''), dots: t.beat.dots, bpm: t.bpm }, 2);
              });
            }
            tabStave.setContext(ctx).draw();
            var tabTop = tabStave.getYForLine(0);
            if (k === 0) {
              ctx.openGroup('string-names');
              ctx.save();
              ctx.setFont('JetBrains Mono, monospace', 10);
              tb.names.forEach(function (nm, i) { ctx.fillText(nm, x - STRING_ROOM + 2, tabTop + i * TAB_SPACING + 3); });
              ctx.restore();
              ctx.closeGroup();
              // T, A and B, small, one under the other inside the staff's start.
              var span = (tb.names.length - 1) * TAB_SPACING;
              var step = Math.min(11, span / 3);
              ctx.openGroup('tab-letters');
              ctx.save();
              ctx.setFont('Inter, sans-serif', 9, 'bold');
              ['T', 'A', 'B'].forEach(function (letter, i) { ctx.fillText(letter, x + 5, tabTop + span / 2 + (i - 1) * step + 3); });
              ctx.restore();
              ctx.closeGroup();
              if (!shows[st.id] && !header) {
                var tname = String(label(st.id));
                ctx.openGroup('staff-name');
                ctx.save();
                ctx.setFont('Inter, sans-serif', 13);
                ctx.fillText(tname, margin - STRING_ROOM - 10 - nameWidth(tname), tabStave.getYForLine((tb.names.length - 1) / 2) + 5);
                ctx.restore();
                ctx.closeGroup();
              }
            }
            if (sti === 0 && !shows[st.id] && (!firstOnly || k === 0)) {
              ctx.openGroup('measure-label');
              ctx.save();
              ctx.setFont('JetBrains Mono, monospace', 11);
              ctx.fillText(measureLabel(mi), x + 4, tabTop - 18);
              ctx.restore();
              ctx.closeGroup();
            }
            tabStaves[sti] = tabStave;
            tabPlaced[si].push({ st: st, x0: x, x1: x + w, measure: mi, top: tabTop, strings: tb.names.length,
              pairTop: y0 + offsets[sti].head, pairBottom: tabTop + (tb.names.length - 1 + TAB_BELOW) * TAB_SPACING });
          }
          if (!shows[st.id]) return;
          var stave = new VF.Stave(x, y0 + offsets[sti].staff, w);
          if (k === 0) {
            stave.addClef(st.clef);
            if (st.kind === 'pitched') stave.addKeySignature(spec);
            if (si === 0) stave.addTimeSignature(ts);
          }
          if (sti === 0) {
            score.tempos.forEach(function (t) {
              if (t.measure !== mi || t.row !== 0) return;
              stave.setTempo({ duration: notation.vexDuration({ kind: 'note', value: t.beat.value, dots: t.beat.dots }).replace(/d+$/, ''), dots: t.beat.dots, bpm: t.bpm }, k === 0 ? -14 - TEMPO_LIFT : -14);
              // At a line's start the mark stands over the clef, key and
              // time, above the measure number, and the notes start after
              // it (below): it is left of the first note's column and the
              // chord names keep their height over the notes. VexFlow
              // places it from the first note's column: moved back.
              if (k === 0) {
                var mods = stave.getModifiers();
                mods[mods.length - 1].setXShift(TEMPO_LEFT - stave.getModifierXShift(mods.length - 1));
                tempoOverClef[mi] = true;
              }
            });
          }
          stave.setContext(ctx).draw();
          var topLine = stave.getYForLine(0);
          if (k === 0 && !header) {
            // The staff's name, at the margin's right against the line's start.
            var name = String(label(st.id));
            ctx.openGroup('staff-name');
            ctx.save();
            ctx.setFont('Inter, sans-serif', 13);
            ctx.fillText(name, margin - 10 - (anyTab ? STRING_ROOM : 0) - nameWidth(name), stave.getYForLine(2) + 5);
            ctx.restore();
            ctx.closeGroup();
          }
          if (sti === 0 && (!firstOnly || k === 0)) {
            ctx.openGroup('measure-label');
            ctx.save();
            ctx.setFont('JetBrains Mono, monospace', 11);
            ctx.fillText(measureLabel(mi), x + 4, topLine - 18);
            ctx.restore();
            ctx.closeGroup();
          }
          placed[si][sti].push({ st: st, x0: x, x1: x + w, measure: mi, top: topLine, spacing: stave.getSpacingBetweenLines() });
          drawnStaves[sti] = stave;
        });
        var column = [];
        staves.forEach(function (st, sti) { if (drawnStaves[sti]) column.push(drawnStaves[sti]); if (tabStaves[sti]) column.push(tabStaves[sti]); });
        if (k === 0 && column.length > 1) {
          new VF.StaveConnector(column[0], column[column.length - 1]).setType('singleLeft').setContext(ctx).draw();
        }
        // The notes of every staff, laid out together so beats line up.
        var formatter = new VF.Formatter();
        var all = [];
        var perStaff = [];
        var tabVoices = [];
        staves.forEach(function (st, sti) {
          var m = st.measures[mi];
          var voices = [];
          var made = [];
          if (tabStaves[sti]) tabVoices.push(tabVoice(st, sti, m, mi));
          if (!drawnStaves[sti]) return;
          m.voices.forEach(function (v, vi) {
            var notes = v.events.map(function (e0) {
              var e = withChord(e0, st, mi);
              var opts = { keys: notation.vexKeys(e, st.clef), duration: notation.vexDuration(e), clef: st.clef, autoStem: m.voices.length === 1 };
              if (m.voices.length > 1) opts.stemDirection = vi === 0 ? 1 : -1;
              if (e.measureRest) opts.alignCenter = true;
              var n = new VF.StaveNote(opts);
              if (e.kind === 'note') {
                e.notes.forEach(function (p, pi) { if (p.accidental && ACC[p.accidental]) n.addModifier(new VF.Accidental(ACC[p.accidental]), pi); });
                var c = colour(st.id);
                if (c) n.setStyle({ fillStyle: c, strokeStyle: c });
              }
              if (e.dots) VF.Dot.buildAndAttach([n], { all: true });
              n.setStave(drawnStaves[sti]);
              return n;
            });
            var beams = v.beams.map(function (list) { return new VF.Beam(list.map(function (i) { return notes[i]; })); });
            var tuplets = (v.tuplets || []).map(function (list) {
              var e0 = v.events[list[0]];
              return new VF.Tuplet(list.map(function (i) { return notes[i]; }), { numNotes: e0.tuplet.actual, notesOccupied: e0.tuplet.normal, ratioed: false });
            });
            var voice = new VF.Voice({ numBeats: score.timeSignature.beats, beatValue: score.timeSignature.unit });
            voice.setMode(VF.Voice.Mode.SOFT);
            voice.addTickables(notes);
            voices.push(voice);
            made.push({ voice: v, vi: vi, notes: notes, beams: beams, tuplets: tuplets });
          });
          formatter.joinVoices(voices);
          all = all.concat(voices);
          perStaff.push({ st: st, sti: sti, voices: voices, made: made });
        });
        tabVoices.forEach(function (tv) { formatter.joinVoices([tv.voice]); all.push(tv.voice); });
        var start = Math.max.apply(null, column.map(function (s) { return s.getNoteStartX(); }));
        if (k === 0 && tabStaves.some(Boolean)) start = Math.max(start, x + TAB_LETTERS);
        if (tempoOverClef[mi]) start = Math.max(start, x + TEMPO_LEFT + TEMPO_WIDTH + TEMPO_GAP);
        column.forEach(function (s) { s.setNoteStartX(start); });
        var room = x + w - start - 14;
        formatter.format(all, Math.max(40, room));
        var points = [];
        perStaff.forEach(function (ps) {
          ps.voices.forEach(function (voice) { voice.draw(ctx, drawnStaves[ps.sti]); });
          ps.made.forEach(function (mv) {
            mv.beams.forEach(function (b) { b.setContext(ctx).draw(); });
            mv.tuplets.forEach(function (t) { t.setContext(ctx).draw(); });
            mv.voice.events.forEach(function (e, i) {
              var n = mv.notes[i];
              var nx = n.getAbsoluteX();
              points.push({ row: e.row, x: nx });
              if (e.kind !== 'note') return;
              var el = n.getSVGElement ? n.getSVGElement() : null;
              if (el) {
                el.setAttribute('data-staff', ps.st.id);
                el.setAttribute('data-measure', String(mi));
                el.setAttribute('data-row', String(e.row));
              }
              drawnNotes.push({ staff: ps.st.id, measure: mi, row: e.row, rows: e.rows, element: el, x: nx, tieFromPrevious: !!e.tieFromPrevious });
              var key = ps.st.id + ' ' + mv.vi;
              if (e.tieFromPrevious && pendingTies[key]) {
                var from = pendingTies[key];
                var idx = e.notes.map(function (p, pi) { return pi; });
                ties.push({ firstNote: from.note.system === si ? from.note.n : null, lastNote: n, firstIndexes: idx, lastIndexes: idx, from: from });
              }
              pendingTies[key] = e.tieToNext ? { note: { n: n, system: si }, count: e.notes.length } : null;
            });
          });
        });
        // Each notation note by staff and row, so a chord's name can stand clear of its highest note.
        var heldAt = {};
        perStaff.forEach(function (ps) {
          ps.made.forEach(function (mv) { mv.voice.events.forEach(function (e, i) { if (e.kind === 'note') heldAt[ps.st.id + ':' + e.row] = mv.notes[i]; }); });
        });
        drawChords(mi, x, points, perStaff, drawnStaves);
        tabVoices.forEach(function (tv) {
          tv.voice.draw(ctx, tabStaves[tv.sti]);
          tv.beams.forEach(function (b) { b.setContext(ctx).draw(); });
          tv.events.forEach(function (e, i) {
            var n = tv.notes[i];
            var nx = n.getAbsoluteX();
            points.push({ row: e.row, x: nx });
            var f = fretAt[tv.st.id][mi + ':' + e.row];
            if (e.kind !== 'note' || !f || f.tied || f.string === null) return;
            var el = n.getSVGElement ? n.getSVGElement() : null;
            if (el) {
              el.setAttribute('data-staff', tv.st.id);
              el.setAttribute('data-measure', String(mi));
              el.setAttribute('data-row', String(e.row));
              el.setAttribute('data-tab', 'true');
              el.setAttribute('data-string', String(f.string));
              if (f.name) {
                // The chord's name over the tab, above any octave mark.
                ctx.openGroup('tab-chord-name');
                ctx.save();
                ctx.setFont('Inter, sans-serif', 11, 'bold');
                var nameX = nx - 4;
                var nameY = tabStaves[tv.sti].getYForLine(0) - (f.shift ? 18 : 8);
                var above = drawnStaves[tv.sti];
                if (above) {
                  // With the notation shown, the name stands over its staff, clear of the highest note and its stem.
                  var top = above.getYForLine(0) - CHORD_CLEAR;
                  var held = heldAt[tv.st.id + ':' + e.row];
                  if (held) {
                    var ys = held.getYs ? held.getYs() : [];
                    var high = ys.length ? Math.min.apply(null, ys) - NOTE_HALF : top + CHORD_CLEAR;
                    var stem = held.getStemExtents ? held.getStemExtents() : null;
                    if (stem && isFinite(stem.topY)) high = Math.min(high, stem.topY);
                    top = Math.min(top, high - CHORD_CLEAR);
                  }
                  // Over the tempo mark when the name stands where it is drawn, at a bar's start,
                  // unless the mark stands over the clef, left of the notes.
                  if (tv.sti === 0 && !tempoOverClef[mi] && nameX < x + TEMPO_REACH && score.tempos.some(function (tp) { return tp.measure === mi && tp.row === 0; })) {
                    top = Math.min(top, above.getYForLine(0) - TEMPO_HEIGHT - 4);
                  }
                  nameY = top;
                  // Not over the measure's number at its start.
                  if (tv.sti === 0) nameX = Math.max(nameX, x + 8 + 7 * String(measureLabel(mi)).length);
                }
                ctx.fillText(f.name, nameX, nameY);
                ctx.restore();
                ctx.closeGroup();
              }
              if (f.shift) {
                el.classList.add('tab-shifted');
                // The note sounds an octave below (8vb) or above (8va) the fret shown.
                ctx.openGroup('tab-octave');
                ctx.save();
                ctx.setFont('JetBrains Mono, monospace', 9);
                ctx.fillText(f.shift > 0 ? '8vb' : '8va', nx - 8, tabStaves[tv.sti].getYForLine(0) - 8);
                ctx.restore();
                ctx.closeGroup();
              }
            }
            drawnNotes.push({ staff: tv.st.id, measure: mi, row: e.row, rows: e.rows, element: el, x: nx, tab: true, string: f.string });
            // A slide runs from the fret before, on the same line, to this one.
            var from = slideFrom[tv.st.id];
            if (from && from.system === si) slides.push({ first: from.n, last: n, up: f.midi >= from.midi });
            slideFrom[tv.st.id] = f.slide ? { n: n, system: si, midi: f.midi } : null;
          });
        });
        points.sort(function (a, b) { return a.row - b.row || a.x - b.x; });
        drawnMeasures.push({
          index: mi, system: si, x0: start, x1: x + w,
          top: y0 - 8, bottom: y0 + linesHeight - 20, points: points
        });
        x += w;
      });
    });

    slides.forEach(function (sl) {
      ctx.openGroup('tab-slide');
      var make = sl.up ? VF.TabSlide.createSlideUp : VF.TabSlide.createSlideDown;
      make({ firstNote: sl.first, lastNote: sl.last, firstIndexes: [0], lastIndexes: [0] }).setContext(ctx).draw();
      ctx.closeGroup();
    });

    ties.forEach(function (t) {
      // A tie whose two ends are on different lines is drawn from the line's start.
      var first = t.firstNote;
      var last = t.lastNote;
      var tie = new VF.StaveTie({ firstNote: first, lastNote: last, firstIndexes: t.firstIndexes, lastIndexes: t.lastIndexes });
      tie.setContext(ctx).draw();
      if (!first && t.from.note.n) {
        new VF.StaveTie({ firstNote: t.from.note.n, lastNote: null, firstIndexes: t.firstIndexes, lastIndexes: t.lastIndexes }).setContext(ctx).draw();
      }
    });

    // A bar wider than its line (a large zoom in a narrow view): the drawing widens to hold it.
    var reach = width;
    drawnMeasures.forEach(function (m) { reach = Math.max(reach, Math.ceil(m.x1 + 8)); });
    if (reach > width) shown = shown * reach / width;
    // Scaled: the drawing keeps its own size as its view; the page's is smaller or larger.
    if (svg && (scale !== 1 || reach > width)) {
      svg.setAttribute('viewBox', '0 0 ' + reach + ' ' + height);
      svg.setAttribute('width', String(Math.round(shown)));
      svg.setAttribute('height', String(Math.round(height * scale)));
      svg.style.width = Math.round(shown) + 'px';
      svg.style.height = Math.round(height * scale) + 'px';
    }
    var sc = function (v) { return v * scale; };

    function xOfRow(step) {
      var bar = score.rowsPerBar;
      var mi = Math.floor(step / bar);
      var m = drawnMeasures[mi];
      if (!m) return null;
      var r = step - mi * bar;
      var before = { row: 0, x: m.x0 };
      var after = { row: bar, x: m.x1 - 10 };
      m.points.forEach(function (p) {
        if (p.row <= r && p.row >= before.row) before = p;
        if (p.row > r && p.row < after.row) after = p;
      });
      var f = after.row > before.row ? (r - before.row) / (after.row - before.row) : 0;
      return { x: sc(before.x + (after.x - before.x) * f), top: sc(m.top), bottom: sc(m.bottom), measure: mi, system: m.system };
    }

    // The staff, measure, row and staff position under a point of the page:
    // the line's staff whose middle is nearest, the measure across, the
    // row between the drawn events either side.
    function placeAt(px, py) {
      var x = px / scale, y = py / scale;
      var si = Math.floor((y - TOP + SYSTEM_GAP / 2) / systemHeight);
      var line = placed[Math.max(0, Math.min(placed.length - 1, si))];
      if (!line || !line.some(function (l) { return l.length; })) return null;
      var best = null;
      line.forEach(function (list, sti) {
        if (!list.length) return;
        var mid = list[0].top + 2 * list[0].spacing;
        if (!best || Math.abs(y - mid) < Math.abs(y - best.mid)) best = { sti: sti, mid: mid };
      });
      var m = null;
      line[best.sti].forEach(function (c) { if (x >= c.x0 && x < c.x1) m = c; });
      if (!m) return null;
      var dm = drawnMeasures[m.measure];
      var bar = score.rowsPerBar;
      var pts = dm.points.concat([{ row: bar, x: dm.x1 - 10 }]);
      var before = { row: 0, x: dm.x0 };
      pts.forEach(function (p) { if (p.x <= x && p.row >= before.row) before = p; });
      var next = null;
      pts.forEach(function (p) { if (p.row > before.row && (!next || p.row < next.row)) next = p; });
      var row = before.row;
      if (next && next.x > before.x && x > before.x) row = before.row + Math.floor((x - before.x) / (next.x - before.x) * (next.row - before.row));
      var half = Math.round((y - m.top) / (m.spacing / 2));
      return { staff: m.st.id, clef: m.st.clef, measure: m.measure, row: Math.max(0, Math.min(bar - 1, row)), line: (TOP_LINE[m.st.clef] || TOP_LINE.treble) - half };
    }

    function noteAt(staffId, step) {
      var bar = score.rowsPerBar;
      var mi = Math.floor(step / bar);
      var r = step - mi * bar;
      for (var i = 0; i < drawnNotes.length; i++) {
        var d = drawnNotes[i];
        if (!d.tab && d.staff === staffId && d.measure === mi && d.row <= r && r < d.row + d.rows) return d;
      }
      return null;
    }

    // A tab fret sounding at a step: the one starting at or before it on
    // that staff, held to its length.
    function tabNoteAt(staffId, step) {
      var bar = score.rowsPerBar;
      var found = null;
      drawnNotes.forEach(function (d) {
        if (!d.tab || d.staff !== staffId) return;
        var at = d.measure * bar + d.row;
        if (at <= step && (!found || at > found.measure * bar + found.row)) found = d;
      });
      return found && found.measure * bar + found.row + found.rows > step ? found : null;
    }

    // Where a staff's tab is drawn at a step: the x of the step and the
    // top string's line, with the room between strings.
    function tabLineAt(staffId, step) {
      var at = xOfRow(step);
      if (!at) return null;
      var line = tabPlaced[at.system] || [];
      for (var i = 0; i < line.length; i++) {
        var c = line[i];
        if (c.st.id === staffId && c.measure === at.measure) return { x: at.x, top: sc(c.top), spacing: sc(TAB_SPACING), strings: c.strings, pairTop: sc(c.pairTop), pairBottom: sc(c.pairBottom) };
      }
      return null;
    }

    // The tab staff, measure, row and string under a point of the page.
    function tabPlaceAt(px, py) {
      var x = px / scale, y = py / scale;
      var found = null;
      tabPlaced.forEach(function (line) {
        line.forEach(function (c) {
          var bottom = c.top + (c.strings - 1) * TAB_SPACING;
          if (x >= c.x0 && x < c.x1 && y >= c.top - TAB_SPACING / 2 && y <= bottom + TAB_SPACING / 2) found = c;
        });
      });
      if (!found) return null;
      var dm = drawnMeasures[found.measure];
      var bar = score.rowsPerBar;
      var pts = dm.points.concat([{ row: bar, x: dm.x1 - 10 }]);
      var before = { row: 0, x: dm.x0 };
      pts.forEach(function (p) { if (p.x <= x && p.row >= before.row) before = p; });
      var next = null;
      pts.forEach(function (p) { if (p.row > before.row && (!next || p.row < next.row)) next = p; });
      var row = before.row;
      if (next && next.x > before.x && x > before.x) row = before.row + Math.floor((x - before.x) / (next.x - before.x) * (next.row - before.row));
      var string = Math.max(1, Math.min(found.strings, Math.round((y - found.top) / TAB_SPACING) + 1));
      return { staff: found.st.id, measure: found.measure, row: Math.max(0, Math.min(bar - 1, row)), string: string };
    }

    // A note answers the pointer over its head only. The drawing library
    // puts a clear box over the whole of a note (head, stem and the music
    // font's room around them), which reached a staff space above the top
    // line; that box takes no pointer here, and a clear box of one staff
    // space over each head (the head glyph's baseline is its middle) does,
    // so a click just above or below a note reaches the staff. Every head
    // is measured before any box is added: a box added between two
    // measurements makes the browser lay the whole score out again for the
    // next (measured 7 December 2026 [M]: 6.5 of the 7.2 seconds a long
    // imported song's tab took to draw on a phone-sized page).
    var heads = [], clear = [];
    drawnNotes.forEach(function (d) {
      if (d.tab || !d.element) return;
      Array.prototype.forEach.call(d.element.children, function (c) {
        if (c.tagName.toLowerCase() === 'rect' && c.getAttribute('opacity') === '0') clear.push(c);
      });
      Array.prototype.forEach.call(d.element.querySelectorAll('.vf-notehead > text'), function (glyph) {
        var gx = Number(glyph.getAttribute('x')), gy = Number(glyph.getAttribute('y'));
        if (!isFinite(gx) || !isFinite(gy)) return;
        var w = 12;   // the usual head width [A], where the glyph is not laid out
        try { w = glyph.getBBox().width || w; } catch { /* kept */ }
        heads.push({ glyph: glyph, x: gx, y: gy, w: w });
      });
    });
    clear.forEach(function (c) { c.setAttribute('pointer-events', 'none'); });
    heads.forEach(function (head) {
      var hit = head.glyph.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'rect');
      hit.setAttribute('class', 'note-hit');
      hit.setAttribute('x', String(head.x));
      hit.setAttribute('y', String(head.y - 5));
      hit.setAttribute('width', String(head.w));
      hit.setAttribute('height', '10');
      hit.setAttribute('opacity', '0');
      hit.setAttribute('pointer-events', 'auto');
      head.glyph.parentNode.appendChild(hit);
    });

    return {
      svg: svg, height: sc(height), scale: scale, systemHeight: sc(systemHeight), top: sc(TOP), systems: systems.length,
      staffHeight: sc(linesHeight - 12),
      measures: drawnMeasures, notes: drawnNotes, xOfRow: xOfRow, noteAt: noteAt, placeAt: placeAt, tabNoteAt: tabNoteAt, tabPlaceAt: tabPlaceAt, tabLineAt: tabLineAt
    };
  }

  notation.renderScore = renderScore;
  notation.keySpec = keySpec;
})();
