// SPDX-License-Identifier: GPL-3.0-or-later
// Save this sound as a WAV (SND-030; boards desktop-75, desktop-76, tablet-54,
// tablet-55, phone-52, phone-53; help text BW.3 and BW.4): the workings. A
// sound (a library sound, one of the song's, one of My sounds, an instrument)
// played on one note, or on every note of a range in Pro, for a length, on the
// 128K or the Pentagon, written as a stereo WAV with the sound in the centre,
// as the song's own WAV export writes its files (44,100 Hz, 16 bits).
//
// A sound that loops never ends by itself, so its file is at least the
// "Looping sounds, at least" time; a sound that ends is cut at Length. The
// note is held for the whole file, so what the file holds is the sound as the
// song plays it, from the same engine (rule 7).
//
// Pure: no page. Loaded on first use, with the soundTools group.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  var core = App.core;

  var SAMPLE_RATE = 44100;     // the song export's own rate (export-model.js wavOptions default)
  var BITS = 16;
  var NOTE_LOW = 24;           // PT3's range, C-1 (core.PT3_LIMITS.noteMin)
  var NOTE_HIGH = 119;         // B-8
  var DEFAULT_NOTE = 60;       // C-4 (middle C)
  // The slider's and the stepper's ends [A: chosen for the boards' defaults of 2.00 s and 4.00 s; a
  // quarter of a second to the longest the app's tunes' notes hold, ten seconds]. Not limits of the
  // format: the file size is checked by wavFits.
  var LENGTH_MIN = 0.25, LENGTH_MAX = 10, LENGTH_STEP = 0.05;
  var LOOP_MIN = 0.5, LOOP_MAX = 30, LOOP_STEP = 0.25;
  // The machine: the reference machine (ENG-010) to begin with, or another
  // the machine table lists.
  var DEFAULTS = { mode: 'one', note: DEFAULT_NOTE, from: 48, to: 72, length: 2, loopMin: 4, machine: null };
  function machineIds() { return core.machines.listed().map(function (m) { return m.id; }); }

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function round2(v) { return Math.round(v * 100) / 100; }

  // ---- the choice
  // Cleans what the dialog holds: every field kept in its range, in order.
  function clean(c) {
    var o = Object.assign({}, DEFAULTS, c || {});
    var out = {};
    out.mode = o.mode === 'range' ? 'range' : 'one';
    out.note = clamp(Math.round(o.note), NOTE_LOW, NOTE_HIGH);
    out.from = clamp(Math.round(o.from), NOTE_LOW, NOTE_HIGH);
    out.to = clamp(Math.round(o.to), NOTE_LOW, NOTE_HIGH);
    if (out.to < out.from) out.to = out.from;
    out.length = round2(clamp(isFinite(Number(o.length)) ? Number(o.length) : DEFAULTS.length, LENGTH_MIN, LENGTH_MAX));
    out.loopMin = round2(clamp(isFinite(Number(o.loopMin)) ? Number(o.loopMin) : DEFAULTS.loopMin, LOOP_MIN, LOOP_MAX));
    out.machine = machineIds().indexOf(o.machine) === -1 ? machineIds()[0] : o.machine;
    return out;
  }
  function notesOf(c) {
    var o = clean(c);
    if (o.mode === 'one') return [o.note];
    var list = [];
    for (var n = o.from; n <= o.to; n++) list.push(n);
    return list;
  }

  // ---- machines
  function machineInfo(id) {
    var m = core.machines.machine(machineIds().indexOf(id) === -1 ? machineIds()[0] : id);
    return { id: m.id, clock: m.chipClock, rate: m.frameRate, mhz: (m.chipClock / 1e6).toFixed(4).replace(/0+$/, '').replace(/\.$/, '') };
  }

  // ---- what the sound does by itself
  // Whether a sound held for ever never ends: its level, after its loop (or
  // its last frame where it has none), is above zero.
  function neverEnds(source) {
    if (source.kind === 'sample') {
      var own = App.core.instrumentForm.tableLines(source.sample) || source.sample;
      var f = own.frames, loop = Math.max(0, Math.min(own.loop || 0, f.length - 1));
      return f.slice(loop).some(function (x) { return x.volume > 0; });
    }
    var s = source.sound;
    if (!s || typeof s.volume !== 'string') return false;
    if (s.buzz) return true;
    var at = s.volume.indexOf('|');
    var levels = s.volume.replace('|', '').split('').map(function (c) { return parseInt(c, 16); });
    if (at < 0) at = levels.length - 1;
    return levels.slice(at).some(function (v) { return v > 0; });
  }

  // How long each file is, in seconds: Length, or for a sound that loops, no less than the minimum.
  function fileSeconds(source, c) {
    var o = clean(c);
    return neverEnds(source) ? Math.max(o.length, o.loopMin) : o.length;
  }
  function fileFrames(source, c) {
    var rate = machineInfo(clean(c).machine).rate;
    return Math.max(1, Math.round(fileSeconds(source, c) * rate));
  }

  // ---- sizes [C: a file is a 58-byte header and the samples, 2 sides of 2 bytes (16 bits)]
  function fileBytes(source, c) {
    var o = clean(c);
    var m = machineInfo(o.machine);
    var samples = Math.round(fileFrames(source, o) * SAMPLE_RATE / m.rate);
    return 58 + samples * 2 * (BITS / 8) + 1;
  }
  function plan(source, c) {
    var o = clean(c);
    var notes = notesOf(o);
    var each = fileBytes(source, o);
    return { notes: notes, files: notes.length, seconds: fileSeconds(source, o), frames: fileFrames(source, o), eachBytes: each, totalBytes: each * notes.length, sampleRate: SAMPLE_RATE };
  }

  // ---- names
  var NAMES = ['C-', 'C#', 'D-', 'D#', 'E-', 'F-', 'F#', 'G-', 'G#', 'A-', 'A#', 'B-'];
  // Pro: C-4. Simple: C4.
  function noteName(note, pro) {
    var s = NAMES[((note % 12) + 12) % 12] + (Math.floor(note / 12) - 1);
    return pro ? s : s.replace('-', '');
  }
  // "Flute C5.wav" (Simple) or "Lead square C-3.wav" (Pro): the characters a file name cannot hold become a space.
  function fileName(name, note, pro) {
    var plain = String(name || '').replace(/[\\/:*?"<>|]/g, ' ').split('').map(function (ch) { return ch.charCodeAt(0) < 32 ? ' ' : ch; }).join('');
    var base = plain.replace(/\s+/g, ' ').trim() || 'Sound';
    return base + ' ' + noteName(note, pro) + '.wav';
  }

  // ---- the frames of the sound on a note
  // source: { kind: 'sound', name, sound } (a sound table) or { kind: 'sample', name, sample, ornament? } (an instrument).
  // -> a list of 14-register frames, one chip, `frames` long, the sound on channel B (the centre of ABC).
  function framesOf(source, note, c) {
    var o = clean(c);
    var m = machineInfo(o.machine);
    var frames = fileFrames(source, o);
    var song = core.createSong({ rows: 1, speed: 1, target: { machine: m.id, chips: 1, stereo: 'ABC' } });
    var chips;
    if (source.kind === 'sample') {
      // The sound as the scratch song's second instrument, by its place (an id it holds in its own song is left out).
      var own = JSON.parse(JSON.stringify(source.sample));
      delete own.id;
      song.samples = [song.samples[0], own];
      core.storeInstruments(song);
      var cell = { note: note, sample: 1, volume: 15 };
      if (source.ornament) { song.ornaments = [song.ornaments[0], JSON.parse(JSON.stringify(source.ornament))]; cell.ornament = 1; }
      // Every row a frame where it fits (a pattern holds 256 rows), else a few frames a row.
      var speed = Math.max(1, Math.ceil(frames / 255));
      var rows = Math.ceil(frames / speed) + 1;
      var lists = [0, 1, 2].map(function (i) {
        var a = [];
        for (var r = 0; r < rows; r++) a.push(r === 0 && i === 0 ? cell : null);
        return a;
      });
      song.patterns = [{ rows: rows, channels: core.songChips.cellsFrom(lists) }];
      song.speed = speed;
      song.positions = [0];
      chips = core.sequenceSong(song).chips;
    } else {
      core.setPartSounds(song, { tune: { id: 'wav', name: source.name || 'Sound', sound: core.soundForm.store(core.soundForm.settingsOf(source.sound), song.target.clock) } });
      chips = ui.transportModel.partsFrames(song, { tune: [{ row: 0, length: frames, note: note }] }, frames - 1, core.sequenceSong);
    }
    var out = core.songChips.framesOf(chips, 0).slice(0, frames);
    while (out.length < frames) out.push(new out[0].constructor(14));
    return centre(out);
  }

  // Moves the sounding channel to B, which ABC puts in the centre, swapping the two channels' registers.
  function centre(frames) {
    var loud = [0, 0, 0];
    frames.forEach(function (r) { for (var c = 0; c < 3; c++) loud[c] = Math.max(loud[c], r[8 + c] & 15); });
    if (loud[1] > 0 || (loud[0] === 0 && loud[2] === 0)) return frames;
    var from = loud[0] >= loud[2] ? 0 : 2;
    var setBit = function (v, pos, bit) { return (v & ~(1 << pos)) | (bit << pos); };
    return frames.map(function (r) {
      var x = new r.constructor(14);
      for (var i = 0; i < 14; i++) x[i] = r[i];
      x[from * 2] = r[2]; x[from * 2 + 1] = r[3]; x[8 + from] = r[9];
      x[2] = r[from * 2]; x[3] = r[from * 2 + 1]; x[9] = r[8 + from];
      // The mixer's tone and noise bits for the two channels trade places too.
      var mix = r[7];
      var m = setBit(mix, 1, (mix >> from) & 1);
      m = setBit(m, from, (mix >> 1) & 1);
      m = setBit(m, 4, (mix >> (3 + from)) & 1);
      m = setBit(m, 3 + from, (mix >> 4) & 1);
      x[7] = m;
      return x;
    });
  }

  // ---- the file
  function wavOptions(o, name) {
    var m = machineInfo(o.machine);
    return {
      clock: m.clock, rate: m.rate, chipType: 'AY', stereo: 'ABC', stereoWidth: core.createSong({ rows: 1 }).target.stereoWidth,
      bits: BITS, sampleRate: SAMPLE_RATE, loopFrame: null, loops: 0, fadeSeconds: 0,
      tags: { title: name || '', author: '' }
    };
  }
  // The file of one note: -> { ok, bytes, name } | { ok: false, error }.
  function write(source, note, c, pro) {
    var o = clean(c);
    var made = App.formats.exportWAVChips([framesOf(source, note, o)], wavOptions(o, source.name));
    if (!made.ok) return made;
    return { ok: true, bytes: made.bytes, name: fileName(source.name, note, pro), note: note };
  }
  // The files of the choice, in order: -> [{ ok, bytes, name, note }].
  function writeAll(source, c, pro) {
    return notesOf(c).map(function (n) { return write(source, n, c, pro); });
  }

  ui.soundWavModel = {
    SAMPLE_RATE: SAMPLE_RATE, BITS: BITS, NOTE_LOW: NOTE_LOW, NOTE_HIGH: NOTE_HIGH, DEFAULTS: DEFAULTS, machineIds: machineIds,
    LENGTH: { min: LENGTH_MIN, max: LENGTH_MAX, step: LENGTH_STEP }, LOOP: { min: LOOP_MIN, max: LOOP_MAX, step: LOOP_STEP },
    clean: clean, notesOf: notesOf, machineInfo: machineInfo, neverEnds: neverEnds,
    fileSeconds: fileSeconds, fileFrames: fileFrames, fileBytes: fileBytes, plan: plan,
    noteName: noteName, fileName: fileName, framesOf: framesOf, centre: centre, write: write, writeAll: writeAll
  };
})();
