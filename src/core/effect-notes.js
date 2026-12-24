// SPDX-License-Identifier: GPL-3.0-or-later
// Game effects at another pitch, and a song instrument as an effect
// (SND-006; docs/specs/mixed-player-spec.md 12.1). One set of rules, used by
// the exporter and by the tool's own preview alike (NFR-011, absolute rule
// 7): the note each tone of an effect stands for, the effect's frames at a
// shift, the check of a declared shift range, and an instrument of the song
// recorded by the engine at a note for a length, with its release. Pure: no
// page. Loaded on first use (the effects group, and with the exporter).
//
//   App.core.effects.notesOf(effect, periods) -> [{ n, r } or null]: for each
//     frame, the nearest note of the table to its tone (n, the note's place
//     in periods) and the offset r (period - the note's period); null on a
//     frame without a tone (core.nearestNote: on a tie, or the same period,
//     the lower note)
//   App.core.effects.atShift(effect, periods, shift) -> { ok, frames } or
//     { ok: false, id, values }: the effect's frames played `shift` notes up
//     (down where negative): every tone the period of its note moved by the
//     shift, plus its own offset; volume and hiss as recorded (12.1 points 2,
//     5, 6). Refused where a moved note leaves the table or a period leaves
//     0 to 4,095
//   App.core.effects.rangeCheck(effect, periods, range) -> { ok } or the
//     refusal: every shift from range.low to range.high (12.1 point 3)
//   App.core.effects.fromInstrument(song, how) -> { ok, frames } or
//     { ok: false, id, values }: song instrument how.sample (its place in
//     song.samples) played by the engine on the song's machine at how.note
//     (a note number) for how.length frames, with how.ornament and
//     how.volume (15 if not given), then its release (how.release and
//     how.releaseFrames, as a note end holds them, FMT-036; none: the note
//     cuts) to its end. Refused where the instrument uses the buzz
//
// Figures [C, from the format]: an offset of -128 to 127 (one signed byte);
// a period of 0 to 4,095 (twelve bits); at most 256 frames recorded (the
// most rows one block holds, one row a frame).
'use strict';
(function () {
  var App = window.App = window.App || {};
  var core = App.core = App.core || {};
  var effects = core.effects = core.effects || {};

  var MOST_PERIOD = 4095;
  var MOST_ROWS = 256;

  function fits(r) { return r >= -128 && r <= 127; }

  function notesOf(effect, periods) {
    return effect.frames.map(function (f) { return f.tone === undefined ? null : core.nearestNote(periods, f.tone); });
  }

  function refuse(id, values) { return { ok: false, id: id, values: values || {} }; }

  function atShift(effect, periods, shift) {
    var notes = notesOf(effect, periods);
    var out = [];
    for (var i = 0; i < effect.frames.length; i++) {
      var f = effect.frames[i];
      var x = { volume: f.volume };
      var nr = notes[i];
      if (nr) {
        if (!fits(nr.r)) return refuse('export.effects.pitch-offset', { frame: i + 1 });
        var n = nr.n + shift;
        if (n < 0 || n >= periods.length) return refuse('export.effects.pitch-table', { frame: i + 1, shift: shift });
        var p = periods[n] + nr.r;
        if (p < 0 || p > MOST_PERIOD) return refuse('export.effects.pitch-period', { frame: i + 1, shift: shift });
        x.tone = p;
      }
      if (f.noise !== undefined) x.noise = f.noise;
      out.push(x);
    }
    return { ok: true, frames: out };
  }

  function rangeCheck(effect, periods, range) {
    var low = range.low;
    var high = range.high;
    if (!(low <= 0 && high >= 0 && low >= -128 && high <= 127 && Math.floor(low) === low && Math.floor(high) === high)) {
      return refuse('export.effects.pitch-range', { low: low, high: high });
    }
    for (var s = low; s <= high; s++) {
      var r = atShift(effect, periods, s);
      if (!r.ok) return r;
    }
    return { ok: true };
  }

  // The instrument alone on channel A of a one-block song of the same
  // machine, tuning, instruments and ornaments, one row a frame; the frames
  // kept up to the last one that sounds.
  function fromInstrument(song, how) {
    var h = how || {};
    var samples = song.samples || [];
    if (!(h.sample >= 0 && h.sample < samples.length)) return refuse('export.effects.instrument-none', { sample: h.sample });
    if (!(h.length >= 1 && h.length < MOST_ROWS && Math.floor(h.length) === h.length)) return refuse('export.effects.instrument-length', { length: h.length, max: MOST_ROWS - 1 });
    // An instrument whose lines use the buzz is refused as an effect (SND-006).
    var lines = core.instrumentForm && core.instrumentForm.linesOf ? core.instrumentForm.linesOf(samples[h.sample]) : null;
    if (lines && lines.frames.some(function (f) { return !!f.env; })) return refuse('export.effects.instrument-buzz', { sample: h.sample });
    var s = core.createSong({ target: { machine: song.target.machine, chips: 1, clock: song.target.clock, rate: song.target.rate }, speed: 1, rows: MOST_ROWS });
    s.tuning = JSON.parse(JSON.stringify(song.tuning || { kind: 'machine' }));
    s.samples = JSON.parse(JSON.stringify(samples));
    s.ornaments = JSON.parse(JSON.stringify(song.ornaments && song.ornaments.length ? song.ornaments : s.ornaments));
    if (song.volumeTable) s.volumeTable = JSON.parse(JSON.stringify(song.volumeTable));
    core.setPlaysOnce(s, true);
    var rows = [];
    for (var r = 0; r < MOST_ROWS; r++) rows.push(null);
    var start = { note: h.note, sample: h.sample, volume: h.volume === undefined ? 15 : h.volume };
    if (h.ornament !== undefined) start.ornament = h.ornament;
    rows[0] = start;
    var end = { note: 'release' };
    if (h.release) end.release = h.release;
    if (h.releaseFrames) end.releaseFrames = h.releaseFrames;
    rows[h.length] = end;
    var empty = function () { return rows.map(function () { return null; }); };
    s.patterns[0].channels = core.songChips.cellsFrom([rows, empty(), empty()]);
    var played = core.sequenceSong(s);
    var frames = [];
    var last = -1;
    for (var i = 0; i < played.frames.length && i < MOST_ROWS; i++) {
      var g = played.frames[i];
      if (g[8] & 0x10) return refuse('export.effects.instrument-buzz', { sample: h.sample });
      var x = { volume: g[8] & 15 };
      if (!(g[7] & 1)) x.tone = g[0] | ((g[1] & 15) << 8);
      if (!(g[7] & 8)) x.noise = g[6] & 31;
      // A tone period of 0 plays as 1 on the chip; the model holds 1 to 4,095.
      if (x.tone === 0) x.tone = 1;
      frames.push(x);
      if (x.volume > 0 && (x.tone !== undefined || x.noise !== undefined)) last = i;
    }
    if (last < 0) return refuse('export.effects.instrument-silent', { sample: h.sample });
    return { ok: true, frames: frames.slice(0, last + 1) };
  }

  effects.notesOf = notesOf;
  effects.atShift = atShift;
  effects.rangeCheck = rangeCheck;
  effects.fromInstrument = fromInstrument;
})();
