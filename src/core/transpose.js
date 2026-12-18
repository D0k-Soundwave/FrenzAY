// SPDX-License-Identifier: GPL-3.0-or-later
// Transpose (EDT-009): moving notes higher or lower by the same amount, for
// some chosen rows, a channel, a pattern or the whole song.
//
// - One step is a semitone. With the song's scale lock on, one step is the
//   next note of the song's key instead, so notes stay in the key.
// - An octave is always 12 semitones, which keeps a note in the key.
// - A note that would leave the range the song can play is left where it
//   was and reported; the others still move.
//
// Pure: no page, no sound output.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var core = App.core = App.core || {};

  var MAJOR = [0, 2, 4, 5, 7, 9, 11];

  // The lowest and highest note a song can play: the ends of its own note
  // table if it carries one (a song from a PT3 file has 96 notes from C-1),
  // otherwise of the app's tuning. Never wider than the song model allows.
  function noteRange(song) {
    var min = core.NOTE_MIN, max = core.NOTE_MAX;
    var tuning = song.tuning;
    if (tuning && tuning.kind === 'table') {
      min = Math.max(min, tuning.firstNote);
      max = Math.min(max, tuning.firstNote + tuning.periods.length - 1);
    }
    return { min: min, max: max };
  }

  // Which of the twelve notes are in a key: a list of 12 true or false,
  // C first. key: { fifths, mode } as in the song: fifths is the key
  // signature (sharps above zero, flats below), so a minor key has the same
  // notes as the major key with the same signature.
  function scaleNotes(key) {
    var fifths = key && typeof key.fifths === 'number' ? key.fifths : 0;
    var tonic = ((fifths * 7) % 12 + 12) % 12;
    var inKey = [];
    for (var i = 0; i < 12; i++) inKey.push(false);
    MAJOR.forEach(function (step) { inKey[(tonic + step) % 12] = true; });
    return inKey;
  }

  // A note moved by `by` steps. inKey: from scaleNotes(), or null for
  // semitones. In a key, each step goes to the next note of the key in that
  // direction, so a note outside the key lands in it on the first step.
  function moveNote(note, by, inKey) {
    if (!inKey) return note + by;
    var dir = by < 0 ? -1 : 1;
    for (var left = Math.abs(by); left > 0; left--) {
      do { note += dir; } while (!inKey[((note % 12) + 12) % 12]);
    }
    return note;
  }

  function span(pair, last) {
    if (pair === undefined || pair === null) return [0, last];
    var from = Math.max(0, Math.min(pair[0], pair[1]));
    var to = Math.min(last, Math.max(pair[0], pair[1]));
    return [from, to];
  }

  // Moves the notes of part of a song. The song is changed in place.
  //   where: { pattern, channels: [from, to], rows: [from, to] }
  //          Leave out pattern for every pattern; channels for every
  //          channel; rows for every row. So {} is the whole song,
  //          { pattern: 2 } one pattern, { channels: [1, 1] } one channel
  //          through the whole song.
  //   move:  { by, unit }: by is a whole number, above zero for higher;
  //          unit is 'note' (the default) or 'octave'.
  // Returns { moved, patterns, outOfRange }:
  //   moved       how many notes changed
  //   patterns    which patterns changed, lowest first
  //   outOfRange  the notes left where they were because the move would
  //               take them out of range: { pattern, channel, row, note, wanted }
  function transpose(song, where, move) {
    var w = where || {};
    var m = move || {};
    var by = m.by;
    if (typeof by !== 'number' || Math.floor(by) !== by) throw new RangeError('by must be a whole number');
    if (m.unit !== undefined && m.unit !== 'note' && m.unit !== 'octave') throw new RangeError('unit must be note or octave');
    var octaves = m.unit === 'octave';
    var inKey = !octaves && song.scaleLock === true ? scaleNotes(song.key) : null;
    var range = noteRange(song);
    var result = { moved: 0, patterns: [], outOfRange: [] };
    if (by === 0) return result;

    var first = 0, last = song.patterns.length - 1;
    if (w.pattern !== undefined && w.pattern !== null) {
      if (!(w.pattern >= 0 && w.pattern <= last)) throw new RangeError('no such pattern: ' + w.pattern);
      first = last = w.pattern;
    }
    for (var p = first; p <= last; p++) {
      var pattern = song.patterns[p];
      var channels = span(w.channels, core.songChips.cellAddresses(pattern).length - 1);
      var rows = span(w.rows, pattern.rows - 1);
      var touched = false;
      for (var c = channels[0]; c <= channels[1]; c++) {
        // the channel's own column and its extra columns (EDT-022)
        var extra = pattern.extra && pattern.extra[core.songChips.addressOf(c)];
        var lists = [core.songChips.cellsOfChannel(pattern, c)].concat(extra || []);
        for (var li = 0; li < lists.length; li++) {
          var list = lists[li];
          for (var r = rows[0]; r <= rows[1]; r++) {
            var cell = list[r];
            if (!cell || typeof cell.note !== 'number') continue;
            var wanted = octaves ? cell.note + 12 * by : moveNote(cell.note, by, inKey);
            if (wanted < range.min || wanted > range.max) {
              result.outOfRange.push({ pattern: p, channel: c, row: r, note: cell.note, wanted: wanted });
              continue;
            }
            if (wanted === cell.note) continue;
            var copy = {};
            for (var k in cell) copy[k] = cell[k];
            copy.note = wanted;
            // A buzz period that follows its note moves with it.
            if (cell.envelope && cell.envelope !== 'off' && cell.envelope.follow !== undefined) {
              var env = cell.envelope;
              copy.envelope = { shape: env.shape, period: core.buzzPeriodForNote(core.songPeriodLookup(song)(wanted), env.shape, Math.pow(2, -env.follow)), follow: env.follow };
            }
            list[r] = copy;
            result.moved += 1;
            touched = true;
          }
        }
      }
      if (touched) result.patterns.push(p);
    }
    return result;
  }

  core.noteRange = noteRange;
  core.scaleNotes = scaleNotes;
  core.transpose = transpose;
})();
