// SPDX-License-Identifier: GPL-3.0-or-later
// An Amiga MOD module made into a song of four parts (FMT-011): its
// patterns and order read into notes on the rows they play, then made into
// Tune, Chords, Bass and Drums as MIDI import makes them
// (App.conversion.songFromNotes), so the whole-song planner fits them to
// the chip when the song plays and exports (VCH-007, VCH-010). Each sample
// the song plays becomes a chip sound: Copy a sound (SND-010) against the
// sample's own audio (App.formats.renderModSample) at the period it plays
// most; a sample with no pitch, or a short one-shot played on one or two
// notes, is a drum and becomes the kit drum of its kind. Our own code from
// the published layout (docs/04-file-formats.md, "MOD"); pure.
//
//   App.conversion.modNotes(mod, { offsets }) -> { ppq: 4, notes, tempos,
//       meters: [], programs: [], names: [title], warnings, rows,
//       effects: { mapped: { kind: n }, dropped: { kind: n } } }
//     the notes as the MIDI reader gives them, one tick a row:
//     { channel, tick, length, note, velocity, loudness, moves, sample,
//       period }; offsets[s - 1]: semitones sample s sounds above the
//     period's own note (60 at period 428, C-2), its measured pitch
//   App.conversion.importMOD(bytes, { machine, title }) ->
//     { ok: true, song, report: { notes: [{ id, values }], parts,
//       samples: [{ n, name, kind: 'tune'|'chords'|'bass'|'drum'|'unused',
//       note, offset, closeness, drum }] (the samples with bytes; empty
//       slots left out) } }
//     or { ok: false, id } (mod.refuse.too-short, mod.refuse.no-notes)
//   App.conversion.importModSteps(bytes, options), fitSamplesSteps(mod,
//     first, machine) -> generators of the same work, yielding between
//     samples (a yielded string is the whole percent done, as text);
//     importMOD runs them straight through
//
// How (our own rules):
// - Rows play in the order's positions; a pattern break (D) goes to its
//   row (two decimal digits) of the next position, a jump (B) to its
//   position; a row already played ends the song (a module's loop is
//   played once). Speed (F under 32: ticks a row) and tempo (F 32 and up:
//   a tick lasts 2.5 s over it) become the song's tempo and its changes:
//   a beat is four rows [A: the trackers' usual 4 rows a beat], so speed 6
//   at 125 is 125 a minute.
// - A note lasts to the next note in its channel, to a volume of 0 (C00),
//   to its cut (ECx, ended on its row), to the end of a sample with no
//   loop, or to the song's end. Its pitch: 60 at period 428 [A: the
//   trackers' C-2 written as C4], by the twelfth root of two, plus its
//   sample's own pitch there (offsets) and the finetune.
// - Followed where the chip can: arpeggio (0xy) as the chord of the note
//   and its two steps, which the Chords part plays as the chip's own
//   arpeggio; vibrato (4, 6) as the note's vibrato; a slide to the note
//   (3, 5) as the note's slide in; a volume sliding down (A, EB) as its
//   fade; the volume on the note's row (C) as its loudness. Listed, not
//   followed: slides up and down (1, 2, E1, E2), tremolo (7), panning (8,
//   E8), sample offset (9), a volume sliding up, a volume change during a
//   note, retrigger (E9), note delay (ED), pattern loop (E6), pattern
//   delay (EE) and the rest of E.
//
// Figures: SAMPLE_S 0.5 s [A]: the audio fitted from each sample, long
// enough for Copy a sound's held part; DRUM_S 0.3 s [A]: a one-shot
// sample shorter than this, played on at most DRUM_NOTES 2 notes [A], is a
// drum hit; VELOCITY: a note's loudness (0 to 15) times 127 / 15, so the
// drums' soft and strong hits follow the module's volume.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var formats = App.formats = App.formats || {};
  var conversion = App.conversion = App.conversion || {};
  var core = App.core;

  var ROWS = 64;
  var ROWS_A_BEAT = 4;
  var SAMPLE_S = 0.5;
  var DRUM_S = 0.3;
  var DRUM_NOTES = 2;
  var DRUM_CHANNEL = 9;
  var RATE = 44100;
  // The share of the work each stage is counted as, in percent.
  var MOD_FIT_FROM = 10;
  var MOD_FIT_TO = 90;

  var add = function (map, key) { map[key] = (map[key] || 0) + 1; };
  var noteOfPeriod = function (period, offset) { return 60 + 12 * Math.log2(428 / period) + (offset || 0); };
  var usPerBeat = function (speed, bpm) { return Math.round(ROWS_A_BEAT * speed * 2500000 / bpm); };

  function modNotes(mod, options) {
    var o = options || {};
    var offsets = o.offsets || [];
    var mapped = {};
    var dropped = {};
    var notes = [];
    var tempos = [];
    var speed = 6;
    var bpm = 125;
    var tick = 0;
    var open = [];
    var volume = [];
    var sampleOf = [];
    var periodOf = [];
    var rowS = function () { return speed * 2.5 / bpm; };
    var close = function (c, at) {
      var n = open[c];
      if (!n) return;
      var len = Math.max(1, at - n.tick);
      // A sample with no loop is silent past its end.
      var smp = mod.samples[n.sample - 1];
      if (smp && !(smp.loopLength > 2) && n.period > 0) {
        var lasts = smp.length / (formats.MOD_PAL_HALF / n.period);
        len = Math.min(len, Math.max(1, Math.ceil(lasts / n.rowS - 1e-9)));
      }
      n.length = len;
      delete n.rowS;
      open[c] = null;
    };
    var start = function (c, period, moves) {
      var s = sampleOf[c];
      var loud = Math.round((volume[c] === undefined ? 64 : volume[c]) * 15 / 64);
      var n = { channel: c, tick: tick, length: 1, note: Math.round(noteOfPeriod(period, (offsets[s - 1] || 0) + ((mod.samples[s - 1] || {}).finetune || 0) / 8)), velocity: Math.round(loud * 127 / 15), loudness: loud, sample: s, period: period, rowS: rowS() };
      if (moves) n.moves = moves;
      notes.push(n);
      open[c] = n;
      return n;
    };
    tempos.push({ tick: 0, usPerBeat: usPerBeat(speed, bpm) });

    var played = {};
    var pos = 0;
    var row = 0;
    var ended = false;
    while (!ended && pos < mod.order.length) {
      var key = pos + ':' + row;
      if (played[key]) break;
      played[key] = true;
      var cells = (mod.patterns[mod.order[pos]] || [])[row] || [];
      var next = null;
      var tempoChanged = false;
      var arps = [];
      for (var c = 0; c < cells.length; c++) {
        var cell = cells[c];
        var fx = cell.effect;
        var x = cell.param >> 4;
        var y = cell.param & 15;
        if (cell.sample > 0) { sampleOf[c] = cell.sample; volume[c] = (mod.samples[cell.sample - 1] || {}).volume; }
        var slideTo = fx === 3 || fx === 5;
        var began = null;
        if (cell.period > 0 && sampleOf[c]) {
          close(c, tick);
          periodOf[c] = cell.period;
          if (fx === 0xc) volume[c] = Math.min(64, cell.param);
          if (fx === 0xc && cell.param === 0) { add(mapped, 'volume'); continue; }
          began = start(c, cell.period, slideTo ? { slideIn: true } : null);
          if (slideTo) add(mapped, 'slideTo');
        }
        var n = open[c];
        if (fx === 0 && cell.param) {
          if (n) { if (!n.arp) { n.arp = [x, y]; arps.push(n); add(mapped, 'arpeggio'); } } else add(dropped, 'arpeggio-alone');
        } else if (fx === 1 || fx === 2) add(dropped, 'slide');
        else if (slideTo && !began) {
          // Still sliding to its note: the slide in is the note's own.
          if (fx === 5) add(dropped, 'volume-slide');
        } else if (fx === 4 || fx === 6) {
          if (n) { n.moves = Object.assign(n.moves || {}, { vibrato: true }); if (began || !n.vib) add(mapped, 'vibrato'); n.vib = true; }
          if (fx === 6) add(dropped, 'volume-slide');
        } else if (fx === 7) add(dropped, 'tremolo');
        else if (fx === 8) add(dropped, 'panning');
        else if (fx === 9) add(dropped, 'offset');
        else if (fx === 0xa) {
          if (y && !x && n) { if (!(n.moves && n.moves.fadeOut)) add(mapped, 'fade'); n.moves = Object.assign(n.moves || {}, { fadeOut: true }); } else add(dropped, 'volume-slide');
        } else if (fx === 0xb) { if (next === null) next = { pos: cell.param, row: 0 }; else next.pos = cell.param; }
        else if (fx === 0xc) {
          if (!began) {
            volume[c] = Math.min(64, cell.param);
            if (cell.param === 0 && n) { close(c, tick); add(mapped, 'volume'); } else if (n) add(dropped, 'volume-change');
          } else add(mapped, 'volume');
        } else if (fx === 0xd) {
          var to = x * 10 + y;
          next = { pos: next ? next.pos : pos + 1, row: to < ROWS ? to : 0 };
        } else if (fx === 0xe) {
          if (x === 0xc) { if (n) { close(c, tick + 1); add(mapped, 'cut'); } }
          else if (x === 0xb && y && n) { if (!(n.moves && n.moves.fadeOut)) add(mapped, 'fade'); n.moves = Object.assign(n.moves || {}, { fadeOut: true }); }
          else if (x === 1 || x === 2) add(dropped, 'slide');
          else if (x === 6) add(dropped, 'pattern-loop');
          else if (x === 0xe) add(dropped, 'pattern-delay');
          else if (x === 0xd) add(dropped, 'note-delay');
          else if (x === 9) add(dropped, 'retrigger');
          else if (x === 0xa) add(dropped, 'volume-slide');
          else if (x === 8) add(dropped, 'panning');
          else if (cell.param) add(dropped, 'other');
        } else if (fx === 0xf) {
          if (cell.param === 0) ended = true;
          else if (cell.param < 32) speed = cell.param;
          else bpm = cell.param;
          tempoChanged = true;
        }
      }
      // An arpeggio is the note with its two steps above it, struck together.
      arps.forEach(function (n) {
        [n.arp[0], n.arp[1]].filter(function (s, i, all) { return s && all.indexOf(s) === i; }).forEach(function (s) {
          notes.push({ channel: n.channel, tick: n.tick, length: 1, note: n.note + s, velocity: n.velocity, loudness: n.loudness, sample: n.sample, period: n.period, chordOf: n });
        });
      });
      if (tempoChanged) {
        var us = usPerBeat(speed, bpm);
        var last = tempos[tempos.length - 1];
        if (last.tick === tick) last.usPerBeat = us;
        else if (last.usPerBeat !== us) tempos.push({ tick: tick, usPerBeat: us });
        open.forEach(function (n) { if (n && n.tick === tick) n.rowS = rowS(); });
      }
      tick++;
      if (ended) break;
      if (next) { pos = next.pos; row = next.row; } else if (++row >= ROWS) { row = 0; pos++; }
    }
    for (var k = 0; k < open.length; k++) close(k, tick);
    // An arpeggio's added notes last as long as the note they go with.
    notes.forEach(function (n) {
      if (n.chordOf) { n.length = n.chordOf.length; delete n.chordOf; }
      delete n.arp;
      delete n.vib;
      delete n.rowS;
    });
    notes.sort(function (a, b) { return a.tick - b.tick || a.channel - b.channel || a.note - b.note; });
    return { ppq: ROWS_A_BEAT, notes: notes, tempos: tempos, meters: [], programs: [], names: [mod.title], warnings: mod.warnings || [], rows: tick, effects: { mapped: mapped, dropped: dropped } };
  }

  // What Convert's Samples view plays and draws of a sample: its first PCM_S seconds as the song plays it, a
  // sample a byte at PCM_RATE, as signed bytes in base 64 text. PCM_RATE 8000 and PCM_S 0.5 are [A: chosen to keep
  // a sample to 4,000 bytes [C: 8,000 x 0.5], 5,336 as text [C: ceil(4,000 / 3) x 4]].
  var PCM_RATE = 8000;
  var PCM_S = 0.5;
  function previewOf(smp, period) {
    var heard = formats.renderModSample(smp, period, { seconds: PCM_S, rate: RATE });
    var n = Math.round(PCM_S * PCM_RATE);
    var bytes = '';
    for (var i = 0; i < n; i++) {
      var v = heard[Math.min(heard.length - 1, Math.floor(i * RATE / PCM_RATE))] || 0;
      bytes += String.fromCharCode(Math.max(-127, Math.min(127, Math.round(v * 127))) & 255);
    }
    return window.btoa(bytes);
  }

  // Each sample the song plays, fitted: { n, name, kind, note, offset,
  // closeness, sound, drum }, one sample a step; a yielded string is the
  // whole percent done.
  function* fitSamplesSteps(mod, first, machine) {
    var A = App.analysis;
    var uses = {};
    first.notes.forEach(function (n) {
      var u = uses[n.sample] || (uses[n.sample] = { periods: {}, notes: 0 });
      u.periods[n.period] = (u.periods[n.period] || 0) + 1;
      u.notes++;
    });
    var fitted = [];
    for (var i = 0; i < mod.samples.length; i++) {
      yield String(Math.round(MOD_FIT_FROM + (MOD_FIT_TO - MOD_FIT_FROM) * i / Math.max(1, mod.samples.length)));
      var smp = mod.samples[i];
      var n = i + 1;
      var u = uses[n];
      var out = { n: n, name: smp.name, kind: 'unused', offset: 0, closeness: 0, bytes: smp.data ? smp.data.length : 0 };
      fitted.push(out);
      if (!u || !smp.data || smp.data.length < 4) continue;
      var periods = Object.keys(u.periods).map(Number);
      var most = periods.sort(function (a, b) { return u.periods[b] - u.periods[a]; })[0];
      var rec = A.recording([formats.renderModSample(smp, 428, { seconds: SAMPLE_S, rate: RATE })], RATE);
      var copy = yield* A.copySoundSteps(rec, { machine: machine });
      if (!copy.ok) continue;
      out.closeness = copy.closeness;
      var seconds = smp.loopLength > 2 ? Infinity : smp.length / (formats.MOD_PAL_HALF / most);
      var drum = !copy.pitched || (seconds < DRUM_S && periods.length <= DRUM_NOTES);
      if (drum) {
        yield;
        var heard = A.recording([formats.renderModSample(smp, most, { seconds: SAMPLE_S, rate: RATE })], RATE);
        var hit = yield* A.copySoundSteps(heard, { machine: machine, part: 'drums' });
        out.kind = 'drum';
        out.pcm = previewOf(smp, most);
        out.drum = hit.ok && hit.drum ? hit.drum.id : 'snare';
        out.closeness = hit.ok ? hit.closeness : 0;
        continue;
      }
      out.kind = 'pitched';
      out.pcm = previewOf(smp, 428);
      out.note = copy.note;
      out.offset = Math.round(copy.note - 60 - (smp.finetune || 0) / 8);
      out.sound = copy.sound;
      if (most !== 428) {
        yield;
        var at = A.recording([formats.renderModSample(smp, most, { seconds: SAMPLE_S, rate: RATE })], RATE);
        var there = yield* A.copySoundSteps(at, { machine: machine });
        if (there.ok && there.pitched) { out.sound = there.sound; out.closeness = there.closeness; }
      }
    }
    return fitted;
  }

  // importMOD run straight through; importModSteps the same in steps.
  function importMOD(bytes, options) { return core.runSteps(importModSteps(bytes, options)); }
  function* importModSteps(bytes, options) {
    var o = options || {};
    // The reference machine (ENG-010) where none is asked for.
    var machine = o.machine || core.machines.listed()[0].id;
    yield '0';
    var mod = formats.readMOD(bytes);
    if (!mod.ok) return mod;
    yield '4';
    var first = modNotes(mod);
    if (!first.notes.length) return { ok: false, id: 'mod.refuse.no-notes' };
    yield String(MOD_FIT_FROM);
    var fitted = yield* fitSamplesSteps(mod, first, machine);
    yield String(MOD_FIT_TO);
    var read = modNotes(mod, { offsets: fitted.map(function (f) { return f.offset; }) });
    var drumFrom = {};
    read.notes.forEach(function (n) {
      var f = fitted[n.sample - 1];
      if (f && f.kind === 'drum') { drumFrom[n.channel] = true; n.drum = f.drum; n.channel = DRUM_CHANNEL; }
    });
    yield '94';
    // The song made without its balance: the parts get their fitted sounds
    // first, so the balance measures the sounds the user then hears.
    var made = yield* conversion.sharedSteps(conversion.songFromNotesSteps(read, { machine: machine, title: o.title && !mod.title ? o.title : mod.title || o.title, balance: false }), 94, 96);
    if (!made.ok) return made;
    var song = made.song;
    var parts = {};
    Object.keys(made.report.parts).forEach(function (k) {
      parts[k] = made.report.parts[k].filter(function (c) { return c !== DRUM_CHANNEL; }).map(function (c) { return c + 1; });
    });
    Object.keys(drumFrom).forEach(function (c) { if (parts.drums.indexOf(+c + 1) < 0) parts.drums.push(+c + 1); });
    parts.drums.sort(function (a, b) { return a - b; });
    var partOf = {};
    ['tune', 'chords', 'bass'].forEach(function (p) { made.report.parts[p].forEach(function (c) { partOf[c] = p; }); });
    var counts = { tune: {}, chords: {}, bass: {} };
    read.notes.forEach(function (n) { var p = partOf[n.channel]; if (p && n.channel !== DRUM_CHANNEL) add(counts[p], n.sample); });
    // Notes struck together kept as chord notes play in the Chords: they
    // count for the Chords' sound (a song with no chord channel gets one).
    (made.kept || []).forEach(function (n) { if (n.sample) add(counts.chords, n.sample); });
    song.partSounds = song.partSounds || {};
    ['tune', 'chords', 'bass'].forEach(function (p) {
      var best = Object.keys(counts[p]).sort(function (a, b) { return counts[p][b] - counts[p][a]; })[0];
      var f = best && fitted[best - 1];
      // Stored as its written lane form at the song's chip clock (FMT-032).
      if (f && f.sound) song.partSounds[p] = { id: 'made', name: f.name || String(f.n), sound: core.soundForm.store(f.sound, song.target.clock) };
    });
    // Then the loudness balance and the stereo, on those sounds.
    var balanced = yield* conversion.sharedSteps(App.optimise.balanceImportSteps(song), 96, 99);
    song = balanced.song;
    if (balanced.moved) made.report.notes.push({ id: 'balanced', values: { n: balanced.moved } });
    fitted.forEach(function (f) {
      if (f.kind !== 'pitched') return;
      var p = ['tune', 'chords', 'bass'].filter(function (k) { return counts[k][f.n]; }).sort(function (a, b) { return counts[b][f.n] - counts[a][f.n]; })[0];
      f.kind = p || 'unused';
    });
    var notes = made.report.notes;
    var say = function (id, values) { notes.push({ id: id, group: core.small.reportGroup(id), values: values || {} }); };
    Object.keys(read.effects.mapped).forEach(function (k) { say('mod-mapped', { effect: k, n: read.effects.mapped[k] }); });
    Object.keys(read.effects.dropped).forEach(function (k) { say('mod-dropped', { effect: k, n: read.effects.dropped[k] }); });
    var check = core.validateSong(song);
    if (!check.ok) throw new Error('the MOD song is not valid: ' + check.errors[0]);
    return {
      ok: true, song: song,
      report: {
        notes: notes, parts: parts,
        samples: fitted.filter(function (f) { return f.bytes >= 4; }).map(function (f) { return { n: f.n, name: f.name, kind: f.kind, note: f.note, offset: f.offset, closeness: f.closeness, drum: f.drum, sound: f.sound, pcm: f.pcm }; })
      }
    };
  }

  conversion.modNotes = modNotes;
  conversion.importMOD = importMOD;
  conversion.importModSteps = importModSteps;
  conversion.fitSamplesSteps = fitSamplesSteps;
  formats.importMOD = importMOD;
  formats.importModSteps = importModSteps;
})();
