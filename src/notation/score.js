// SPDX-License-Identifier: GPL-3.0-or-later
// A song as a score model (NOT-004, NOT-005, docs/15-notation-and-tab.md
// sections 2 and 3), for the notation drawing to come. Pure: no page.
// Loaded on first use (the notation group), after rhythm.js and pitch.js.
//
//   App.notation.buildScore(song, { showD, drumLines }) ->
//     { ok: true, measures, timeSignature, key, rowsPerBar, rowsPerQuarter,
//       rowsPerGroup, tuplet, tempos: [{ measure, row, bpm, beat: { value,
//       dots } }], staves: [{ id, kind, clef, measures: [{ number, voices:
//       [{ events, beams, tuplets }] }] }] }
//     tuplet: null, or on a triplet grid { actual, normal, rows }: a beat's
//     `rows` steps written as `actual` values in the time of `normal`;
//     an event inside one carries tuplet: { actual, normal }, and a voice's
//     tuplets are the index lists of the events of each such beat.
//     or { ok: false, id: 'notation.refuse.steps-a-beat', values: { steps } }
//     when a row is neither a note value nor a triplet of one (5 steps a
//     beat).
//   App.notation.DRUM_LINES: each kit drum's place on the percussion staff
//     { step, octave, head } (kick F4, snare C5, hi-hat G5 with x heads)
//
// Our own rules:
// - The song once through, its blocks in order. Bars of the time signature
//   from the first step; the last bar filled out with rests.
// - Staves: the Tune, the Chords and the Bass (the four parts' notes), then
//   a staff for each channel of cells (A, B, C; the virtual fourth, D, only
//   with showD), then the Drums; only those with notes (the Tune alone when
//   none has). A cell's note holds to the channel's next note or note off,
//   across blocks, or to the song's end.
// - Notes struck together for the same length are one chord (lowest
//   first); a note overlapping another of a different length goes to the
//   first voice free at its start. A note is cut at each bar line and
//   written as the fewest tied values (rhythm.js).
// - Triplet grids (3, 6 or 12 steps a beat): a note or rest is cut at the
//   beat lines; a run of whole beats is written in plain values, a part of
//   a beat in that beat's tuplet, a step written as the value two thirds
//   of a beat's steps make (an eighth at 3 steps a quarter).
// - Beat groups: the time signature's unit, two eighths in a time of
//   eighths not divisible by three, three eighths when it is (6/8, 9/8,
//   12/8). Rests: an empty bar is one bar rest; otherwise a rest never
//   hides a group's start: within a group it is written in values that
//   each start on a multiple of their own length; whole groups join into
//   one value that starts on a multiple of its length (in compound time,
//   dotted values of whole groups). A voice other than the first with
//   nothing in a bar is left out of it.
// - Beams: the eighths and shorter notes of a voice inside one beat group,
//   two or more in a row, no rest between.
// - Clefs: the Tune treble; the Drums percussion; any other staff in the
//   bass clef when its notes sound below middle C (60, the note between
//   the treble and bass staves) for more than half the time they sound,
//   else treble.
// - Pitches spelt by the key (pitch.js, with the minor's raised seventh).
//   accidental: 'sharp', 'flat', 'natural', 'double-sharp' or
//   'double-flat' where a reader needs one: when the note differs from what
//   the signature or an earlier note in the bar on the same line and
//   octave says. A note tied in from before takes none (and a later note
//   on its line in that bar says its sign again). A sign lasts to the
//   bar's end.
// - Drums: each hit lasts to the next hit or the end of its beat group;
//   hits struck together are one chord, lowest line first; level 1 soft,
//   2 normal, 3 strong.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var notation = App.notation = App.notation || {};
  var core = App.core;

  var MIDDLE_C = 60;   // [P: scientific pitch notation, C4; the line between the treble and bass staves]
  var PART_STAVES = ['tune', 'chords', 'bass'];
  var CHANNEL_IDS = ['A', 'B', 'C', 'D'];
  var STEP_INDEX = { C: 0, D: 1, E: 2, F: 3, G: 4, A: 5, B: 6 };
  var ACCIDENTALS = { '-2': 'double-flat', '-1': 'flat', 0: 'natural', 1: 'sharp', 2: 'double-sharp' };
  var BEAMED = { eighth: true, '16th': true, '32nd': true };

  // Each kit drum's line or space on the five-line percussion staff
  // [A: kick F4, snare C5 and hi-hat G5 with x heads as the notation spec
  // gives; the rest where the MusicXML export writes them].
  var DRUM_LINES = Object.freeze({
    kick: Object.freeze({ step: 'F', octave: 4, head: null }),
    snare: Object.freeze({ step: 'C', octave: 5, head: null }),
    hat: Object.freeze({ step: 'G', octave: 5, head: 'x' }),
    clap: Object.freeze({ step: 'D', octave: 5, head: 'x' }),
    crash: Object.freeze({ step: 'A', octave: 5, head: 'x' }),
    openHat: Object.freeze({ step: 'G', octave: 5, head: 'circle-x' }),
    ride: Object.freeze({ step: 'F', octave: 5, head: 'x' }),
    highTom: Object.freeze({ step: 'E', octave: 5, head: null }),
    lowTom: Object.freeze({ step: 'A', octave: 4, head: null }),
    rim: Object.freeze({ step: 'C', octave: 5, head: 'x' }),
    noiseSnare: Object.freeze({ step: 'C', octave: 5, head: null }),
    zapTom: Object.freeze({ step: 'D', octave: 5, head: null }),
    riser: Object.freeze({ step: 'B', octave: 5, head: 'x' }),
    metal: Object.freeze({ step: 'F', octave: 5, head: 'diamond' }),
    crackle: Object.freeze({ step: 'G', octave: 5, head: 'diamond' })
  });

  var lineOf = function (x) { return x.octave * 7 + STEP_INDEX[x.step]; };
  var isPowerOfTwo = function (x) { var l = Math.log2(x); return Math.abs(l - Math.round(l)) < 1e-9; };

  // The song once through: each part's notes and each channel's held
  // notes on one line of rows, the tempo at each row that changes it.
  function lineUp(song, showD) {
    var parts = { tune: [], chords: [], bass: [], drums: [] };
    var channels = [];
    var tempos = [];
    var total = 0;
    var speed = core.songPace(song);
    var held = [];   // per channel: the note sounding { row, note }
    var close = function (c, at) {
      var h = held[c];
      if (h && at > h.row) channels[c].push({ row: h.row, length: at - h.row, note: h.note });
      held[c] = null;
    };
    song.positions.forEach(function (pi) {
      var p = song.patterns[pi];
      // The tempo in force (its frames a step on average: a tempo played
      // true alternates two speeds, EDT-020), marked where it changes.
      var paced = core.blockPace(song, pi, speed);
      paced.means.forEach(function (sp, row) {
        if (!tempos.length || tempos[tempos.length - 1].speed !== sp) tempos.push({ row: total + row, speed: sp });
      });
      speed = paced.end;
      PART_STAVES.concat(['drums']).forEach(function (k) {
        ((p.parts || {})[k] || []).forEach(function (n) {
          if (n.row >= p.rows) return;
          if (k === 'drums') parts.drums.push({ row: total + n.row, drum: n.drum, level: n.level || 2 });
          else parts[k].push({ row: total + n.row, length: Math.max(1, Math.min(n.length || 1, p.rows - n.row)), note: n.note });
        });
      });
      (core.positionCells(p) || []).forEach(function (col, c) {
        if (c > 3 || (c === 3 && !showD)) return;
        if (!channels[c]) channels[c] = [];
        for (var r = 0; r < p.rows; r++) {
          var cell = col[r];
          if (!cell || cell.note === undefined) continue;
          close(c, total + r);
          if (typeof cell.note === 'number') held[c] = { row: total + r, note: cell.note };
        }
      });
      total += p.rows;
    });
    channels.forEach(function (x, c) { close(c, total); });
    return { parts: parts, channels: channels, tempos: tempos, total: total };
  }

  // Notes into voices: groups by start and length, each in the first voice
  // free at its start.
  function voicesOf(list) {
    var groups = [];
    var byKey = {};
    list.forEach(function (n) {
      var k = n.row + ' ' + n.length;
      if (!byKey[k]) groups.push(byKey[k] = { row: n.row, length: n.length, notes: [] });
      if (byKey[k].notes.indexOf(n.note) === -1) byKey[k].notes.push(n.note);
    });
    groups.sort(function (a, b) { return a.row - b.row || a.length - b.length; });
    var voices = [];
    groups.forEach(function (g) {
      g.notes.sort(function (a, b) { return a - b; });
      var v = null;
      for (var i = 0; i < voices.length && !v; i++) if (voices[i].end <= g.row) v = voices[i];
      if (!v) { v = { end: 0, groups: [] }; voices.push(v); }
      v.groups.push(g);
      v.end = g.row + g.length;
    });
    return voices;
  }

  function buildScore(song, options) {
    var o = options || {};
    var ts = song.timeSignature && song.timeSignature.beats > 0 && song.timeSignature.unit > 0 ? song.timeSignature : { beats: 4, unit: 4 };
    var rpb = song.rowsPerBeat > 0 ? song.rowsPerBeat : 4;
    var rpq = rpb * ts.unit / 4;
    // A row must be a note value, a whole down to a 32nd, or, on a triplet
    // grid (3, 6 or 12 steps a beat), a written value in a tuplet of the
    // beat's steps in the time of two thirds of them.
    var rowQuarters = 1 / rpq;
    var fits = function (q) { return isPowerOfTwo(q) && q <= 4 && q >= 0.125; };
    var tuplet = null;
    if (!fits(rowQuarters)) {
      if (rpb % 3 || !fits(rowQuarters * 3 / 2)) return { ok: false, id: 'notation.refuse.steps-a-beat', values: { steps: rpb } };
      tuplet = { actual: rpb, normal: rpb * 2 / 3, rows: rpb };
    }
    // Rows a written quarter inside a tuplet.
    var rpqWritten = tuplet ? rpq * 2 / 3 : rpq;
    var span = tuplet ? tuplet.rows : 0;
    var bar = ts.beats * rpb;
    var compound = ts.unit >= 8 && ts.beats % 3 === 0;
    var group = Math.min(bar, compound ? 3 * rpb : ts.unit === 8 ? 2 * rpb : rpb);
    var key = song.key && typeof song.key.fifths === 'number' ? { fifths: song.key.fifths, mode: song.key.mode === 'minor' ? 'minor' : 'major' } : { fifths: 0, mode: 'major' };
    var lines = Object.assign({}, DRUM_LINES, o.drumLines || {});
    var line = lineUp(song, !!o.showD);
    var measures = Math.max(1, Math.ceil(line.total / bar));
    var end = measures * bar;
    var signature = notation.keyAlters(key.fifths);
    var beatValue = notation.valueOf(rpb, rpq) || { value: 'quarter', dots: 0 };
    var rate = core.rateOf(song);

    var tempos = line.tempos.map(function (t) {
      return { measure: Math.floor(t.row / bar), row: t.row % bar, bpm: Math.round(rate * 60 / (t.speed * rpb)), beat: { value: beatValue.value, dots: beatValue.dots } };
    });

    // A rest from a to b inside one bar (rows from the bar's start).
    var plainRests = function (a, b, out) {
      var p = a;
      while (p < b) {
        var gs = Math.floor(p / group) * group;
        var ge = gs + group;
        var len = 0;
        if (p === gs && b >= ge) {
          // Whole groups: the longest value of whole groups starting on a
          // multiple of its own length.
          for (var k = Math.floor((b - p) / group); k >= 1 && !len; k--) {
            var rows = k * group;
            if (p % rows === 0 && notation.valueOf(rows, rpq) && (compound || !notation.valueOf(rows, rpq).dots)) len = rows;
          }
          if (!len) len = group;
        } else {
          var to = Math.min(b, ge);
          notation.PLAIN.forEach(function (v) {
            var r = v.quarters * rpq;
            if (!len && r >= 1 && Math.abs(r - Math.round(r)) < 1e-9 && (p - gs) % r === 0 && p + r <= to) len = Math.round(r);
          });
          if (!len) len = to - p;
        }
        notation.splitDuration(len, rpq).forEach(function (pc) {
          out.push({ kind: 'rest', row: p, rows: pc.rows, value: pc.value, dots: pc.dots });
          p += pc.rows;
        });
      }
    };

    // On a triplet grid: rows a to b cut at the beat lines; runs of whole
    // beats as plain values, a part of a beat in its tuplet.
    var bySpans = function (a, b) {
      if (!tuplet) return [{ at: a, len: b - a, tuplet: false }];
      var out = [];
      var p = a;
      while (p < b) {
        var ss = Math.floor(p / span) * span;
        if (p === ss && b >= ss + span) {
          var n = Math.floor((b - p) / span) * span;
          out.push({ at: p, len: n, tuplet: false });
          p += n;
        } else {
          var to = Math.min(b, ss + span);
          out.push({ at: p, len: to - p, tuplet: true });
          p = to;
        }
      }
      return out;
    };
    var tupletMark = function () { return { actual: tuplet.actual, normal: tuplet.normal }; };
    var rests = function (a, b, out) {
      bySpans(a, b).forEach(function (piece) {
        if (!piece.tuplet) { plainRests(piece.at, piece.at + piece.len, out); return; }
        var p = piece.at;
        notation.splitDuration(piece.len, rpqWritten).forEach(function (pc) {
          out.push({ kind: 'rest', row: p, rows: pc.rows, value: pc.value, dots: pc.dots, tuplet: tupletMark() });
          p += pc.rows;
        });
      });
    };

    // One staff's measures from its voices (each { groups: [{ row, length,
    // notes }] }); `makeNotes(group)` gives an event's notes.
    var staffMeasures = function (voices, makeNotes) {
      var out = [];
      for (var m = 0; m < measures; m++) out.push({ number: m + 1, voices: [] });
      if (!voices.length) voices = [{ groups: [] }];
      voices.forEach(function (v, vi) {
        var perBar = [];
        for (var m2 = 0; m2 < measures; m2++) perBar.push([]);
        v.groups.forEach(function (g) {
          var len = Math.min(g.length, end - g.row);
          if (len <= 0) return;
          var vals = [];
          notation.splitAtBars(g.row, len, bar).forEach(function (piece) {
            var mi = Math.floor(piece.startRow / bar);
            var start = piece.startRow - mi * bar;
            bySpans(start, start + piece.lengthRows).forEach(function (part) {
              var at = part.at;
              notation.splitDuration(part.len, part.tuplet ? rpqWritten : rpq).forEach(function (val) {
                vals.push({ mi: mi, at: at, val: val, tuplet: part.tuplet });
                at += val.rows;
              });
            });
          });
          vals.forEach(function (x, i) {
            var e = {
              kind: 'note', row: x.at, rows: x.val.rows, value: x.val.value, dots: x.val.dots,
              tieFromPrevious: i > 0,
              tieToNext: i < vals.length - 1,
              notes: makeNotes(g)
            };
            if (x.tuplet) e.tuplet = tupletMark();
            perBar[x.mi].push(e);
          });
        });
        perBar.forEach(function (evs, mi) {
          if (!evs.length && vi > 0) return;
          var events = [];
          if (!evs.length) {
            events.push({ kind: 'rest', row: 0, rows: bar, value: 'whole', dots: 0, measureRest: true });
          } else {
            var at = 0;
            evs.forEach(function (e) { if (e.row > at) rests(at, e.row, events); events.push(e); at = e.row + e.rows; });
            if (at < bar) rests(at, bar, events);
          }
          out[mi].voices.push({ events: events, beams: beamsOf(events), tuplets: tupletsOf(events) });
        });
      });
      return out;
    };

    // Each tuplet: the indexes of the events in one beat of a triplet grid.
    var tupletsOf = function (events) {
      var out = [];
      var last = -1;
      events.forEach(function (e, i) {
        if (!e.tuplet) return;
        var at = Math.floor(e.row / span);
        if (at !== last) { out.push([]); last = at; }
        out[out.length - 1].push(i);
      });
      return out;
    };

    var beamsOf = function (events) {
      var beams = [];
      var run = [];
      var runGroup = -1;
      var flush = function () { if (run.length > 1) beams.push(run); run = []; runGroup = -1; };
      events.forEach(function (e, i) {
        var g = Math.floor(e.row / group);
        var inside = Math.floor((e.row + e.rows - 1) / group) === g;
        if (e.kind !== 'note' || !BEAMED[e.value] || !inside) { flush(); return; }
        if (g !== runGroup) flush();
        run.push(i);
        runGroup = g;
      });
      flush();
      return beams;
    };

    // Accidentals: per bar, per line and octave, what the reader has been
    // told; a note tied in takes none and tells nothing, so a later note
    // on its line in the bar says its sign again.
    var markAccidentals = function (staffMeasuresList) {
      staffMeasuresList.forEach(function (m) {
        var told = {};
        var events = [];
        m.voices.forEach(function (v) { v.events.forEach(function (e) { if (e.kind === 'note') events.push(e); }); });
        events.sort(function (a, b) { return a.row - b.row; });
        events.forEach(function (e) {
          e.notes.forEach(function (n) {
            var where = n.step + n.octave;
            var now = told[where] !== undefined ? told[where] : signature[n.step];
            if (e.tieFromPrevious) { n.accidental = null; return; }
            n.accidental = now !== n.alter ? ACCIDENTALS[n.alter] : null;
            told[where] = n.alter;
          });
        });
      });
    };

    var pitched = function (n) {
      var sp = notation.spellPitch(n, key.fifths, key.mode);
      return { midi: n, step: sp.step, alter: sp.alter, octave: sp.octave, name: sp.name, accidental: null };
    };

    var clefOf = function (id, list) {
      if (id === 'tune') return 'treble';
      var low = 0;
      var all = 0;
      list.forEach(function (n) { all += n.length; if (n.note < MIDDLE_C) low += n.length; });
      return low * 2 > all ? 'bass' : 'treble';
    };

    var staves = [];
    var addPitched = function (id, list) {
      if (!list.length) return;
      var ms = staffMeasures(voicesOf(list), function (g) { return g.notes.map(pitched); });
      markAccidentals(ms);
      staves.push({ id: id, kind: 'pitched', clef: clefOf(id, list), measures: ms });
    };
    var addPercussion = function (id, hitList) {
      if (!hitList.length) return;
      // Hits as groups: each lasts to the next hit or its beat group's end.
      var starts = [];
      hitList.forEach(function (h) { if (starts.indexOf(h.row) === -1) starts.push(h.row); });
      starts.sort(function (a, b) { return a - b; });
      var groups = starts.map(function (row, i) {
        var next = i + 1 < starts.length ? starts[i + 1] : end;
        var hits = hitList.filter(function (h) { return h.row === row; });
        return { row: row, length: Math.max(1, Math.min(next, (Math.floor(row / group) + 1) * group) - row), notes: hits };
      });
      var ms = staffMeasures([{ groups: groups }], function (g) {
        var seen = {};
        return g.notes.filter(function (h) { if (seen[h.drum]) return false; seen[h.drum] = true; return true; }).map(function (h) {
          var l = lines[h.drum] || lines.snare;
          return { drum: h.drum, step: l.step, octave: l.octave, head: l.head, level: h.level };
        }).sort(function (a, b) { return lineOf(a) - lineOf(b); });
      });
      staves.push({ id: id, kind: 'percussion', clef: 'percussion', measures: ms });
    };
    // A channel of a drum kit's sound is a drum part: its notes become hits, the
    // lowest pitch a kick, the next a snare, then hat, high tom, low tom.
    var KIT_ORDER = ['kick', 'snare', 'hat', 'highTom', 'lowTom'];
    var kitHits = function (list) {
      var pitches = [];
      list.forEach(function (n) { if (pitches.indexOf(n.note) === -1) pitches.push(n.note); });
      pitches.sort(function (x, y) { return x - y; });
      return list.map(function (n) { return { row: n.row, drum: KIT_ORDER[Math.min(pitches.indexOf(n.note), KIT_ORDER.length - 1)], level: 2 }; });
    };
    PART_STAVES.forEach(function (k) { addPitched(k, line.parts[k]); });
    line.channels.forEach(function (list, c) {
      if (!list) return;
      var sound = notation.channelSound ? notation.channelSound(song, c) : null;
      if (list.length && sound !== null && notation.isDrumSample && notation.isDrumSample(song.samples[sound])) addPercussion(CHANNEL_IDS[c], kitHits(list));
      else addPitched(CHANNEL_IDS[c], list);
    });

    addPercussion('drums', line.parts.drums);
    if (!staves.length) staves.push({ id: 'tune', kind: 'pitched', clef: 'treble', measures: staffMeasures([], function () { return []; }) });

    return {
      ok: true, measures: measures, timeSignature: { beats: ts.beats, unit: ts.unit }, key: key,
      rowsPerBar: bar, rowsPerQuarter: rpq, rowsPerGroup: group, tuplet: tuplet, tempos: tempos, staves: staves
    };
  }

  notation.buildScore = buildScore;
  notation.DRUM_LINES = DRUM_LINES;
})();
