// SPDX-License-Identifier: GPL-3.0-or-later
// STP (compiled Sound Tracker Pro modules): import (FMT-022, STP part).
//
// The file is read by ZXTune's decoder, ported (src/formats/zxtune/stp.js),
// and played by its ported player row by row; each row of the song is
// written as the cells that make the app's sequencer do what the player
// does, using the app's own features: notes, sounds (samples), note
// patterns (ornaments, which the player holds while the buzz is on), the
// buzz (envelope), the channel volume through a volume table, slides for
// the glissando, and a note restarted part-way through its sound where a
// position's transposition changes a held note. The song is then played by
// the app and compared frame by frame with the ported player.
//
//   importSTP(bytes) -> { ok: true, song, report } or { ok: false, error }
//   isSTP(bytes)     -> true or false (the decoder's check, at the start or
//                       after a player in front of the module)
//
// Pure: no page, no sound output. Loaded on first use.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var formats = App.formats = App.formats || {};
  var core = App.core;
  // The file's channels A, B and C are chip 1's, in the chip's order, as the
  // song accessors give them (an import reads them into 1A, 1B, 1C).
  var CHIP = core.songChips.addressesFor(1);
  var zx = formats.zxtune;
  var shared = formats.zxImport;
  var CMD = zx.STP_COMMANDS;
  var STEP = zx.stpStep;

  var FIRST_NOTE = 24;      // STP's note table is Sound Tracker's: note 0 as C-1, as the STC import
  var SILENT = Object.freeze({ tone: false, noise: false, env: false, volume: 0, pitch: 0, noiseOffset: 0, volumeSlide: 0 });

  function frameOf(line) {
    return {
      tone: !line.toneMask,
      noise: !line.noiseMask,
      env: line.envelopeMask,
      volume: line.level,
      pitch: line.vibrato,
      noiseOffset: line.noiseMask ? 0 : (line.noise >= 16 ? line.noise - 32 : line.noise),
      volumeSlide: 0
    };
  }

  // A sample's lines, then its loop; with no loop the note ends in silence.
  // A sample of no lines plays one line past its end again and again.
  function sampleFrom(smp) {
    if (!smp.lines.length) return { name: '', loop: 0, frames: [{ tone: false, noise: false, env: true, volume: 0, pitch: 0, noiseOffset: 0, volumeSlide: 0 }] };
    var frames = smp.lines.map(frameOf);
    if (smp.loop < smp.lines.length) return { name: '', loop: smp.loop, frames: frames };
    return { name: '', loop: frames.length, frames: frames.concat([Object.assign({}, SILENT)]) };
  }
  function ornamentFrom(orn) {
    if (!orn.lines.length) return null;
    if (orn.loop < orn.lines.length) return { name: '', loop: orn.loop, steps: orn.lines.slice() };
    return { name: '', loop: orn.lines.length, steps: orn.lines.concat([0]) };
  }

  function isSTP(bytes) {
    var b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
    return !!shared.findModule(b, zx.stpCheck, zx.stpParse);
  }

  function importSTP(input) {
    var b = input instanceof Uint8Array ? input : new Uint8Array(input || []);
    var found = shared.findModule(b, zx.stpCheck, zx.stpParse);
    if (!found) return { ok: false, error: 'The file is not a Sound Tracker Pro song.' };
    try {
      return convert(zx.stpParse(found.bytes), found.offset);
    } catch (e) {
      if (e instanceof zx.StpFail) return { ok: false, error: 'The STP file is damaged: ' + e.why + '.' };
      throw e;
    }
  }

  function envelopeCell(type, period) {
    var shape = type & 15;
    if (shape === 0) shape = 9;
    if (shape === 15) shape = 4;
    return { shape: shape, period: period };
  }

  function convert(mod, offset) {
    var count = { noteRange: 0, slideRestarted: 0, legato: 0, envelopeKept: 0 };
    var sampleNumbers = Object.keys(mod.samples).map(Number).sort(function (x, y) { return x - y; });
    var samples = sampleNumbers.map(function (n) { return sampleFrom(mod.samples[n]); });
    var sampleIndex = {};
    sampleNumbers.forEach(function (n, i) { sampleIndex[n] = i; });
    // The sample a channel plays: its own, or while a glissando runs a copy
    // with every line's pitch moved by the glissando's step. The player adds
    // the step before the frame plays and the app's slide after it, so the
    // two differ by exactly the step in force [C: from a note, both start at
    // 0 and the player is one step ahead; a new step g' after g leaves the
    // player g' ahead]; the copy makes up the difference.
    var variants = {};
    var sampleOf = function (S) {
      var si = sampleIndex[S.sample] === undefined ? 0 : sampleIndex[S.sample];
      if (!S.glissade) return si;
      var key = si + ':' + S.glissade;
      if (variants[key] === undefined) {
        variants[key] = samples.length;
        samples.push({ name: '', loop: samples[si].loop, frames: samples[si].frames.map(function (fr) {
          return Object.assign({}, fr, { pitch: Math.max(-32768, Math.min(32767, fr.pitch + S.glissade)) });
        }) });
      }
      return variants[key];
    };
    var ornaments = [{ name: '', loop: 0, steps: [0] }];
    var ornamentNumbers = [0];
    var ornamentIndex = {};
    Object.keys(mod.ornaments).map(Number).sort(function (x, y) { return x - y; }).forEach(function (n) {
      var made = ornamentFrom(mod.ornaments[n]);
      if (!made || made.steps.every(function (s) { return s === 0; })) { ornamentIndex[n] = 0; return; }
      ornamentIndex[n] = ornaments.length;
      ornaments.push(made);
      ornamentNumbers.push(n);
    });
    var ornamentOf = function (S) { return S.envelope ? 0 : (ornamentIndex[S.ornament] || 0); };

    var chans = [STEP.newChannel(), STEP.newChannel(), STEP.newChannel()];
    var ours = [0, 1, 2].map(function () {
      return { sounding: false, sample: -1, ornament: 0, att: 0, env: false, note: null, slide: 0 };
    });
    var envelope = { type: 0, period: 0 };   // the chip's envelope registers as last written
    var used = {};

    function buildPosition(p) {
      var pos = mod.positions[p];
      var pat = mod.patterns[pos.pattern];
      var rows = pat.size;
      var channels = [0, 1, 2].map(function () { var a = []; for (var r = 0; r < rows; r++) a.push(null); return a; });
      var cell = function (c, r) { return channels[c][r] || (channels[c][r] = {}); };
      // A pattern names the sample, note pattern and volume on their first
      // use, so it means the same wherever it is played (as the STC import).
      // The buzz too: a pattern turns it off where the player has it off, so
      // the pattern plays the same however it is entered (the loop's second time).
      ours.forEach(function (O) { O.sample = -1; O.ornament = -1; O.att = -1; O.env = null; });
      for (var row = 0; row < rows; row++) {
        var cells = pat.lines[row] || [null, null, null];
        var w = new STEP.Writer();
        for (var c = 0; c < 3; c++) {
          if (cells[c]) STEP.applyCell(cells[c], chans[c], w);
          writeChannel(c, row, cells[c], pos.transposition, cell);
        }
        if (w.written & (1 << 13)) envelope = { type: w.regs[13], period: w.regs[11] | (w.regs[12] << 8) };
        for (var q = 0; q < mod.tempo; q++) {
          var was = chans.map(function (x) { return x.enabled; });
          STEP.synthesize(mod, chans, pos.transposition, new STEP.Writer());
          // A sample that ends by itself leaves the app's channel on its
          // silent last frame: the note has ended there too.
          for (var j = 0; j < 3; j++) if (was[j] && !chans[j].enabled) ours[j].sounding = false;
        }
      }
      var pattern = { rows: rows, channels: {} };
      CHIP.forEach(function (a, n) { core.songChips.setCellsAt(pattern, a, channels[n]); });
      return pattern;
    }

    function writeChannel(c, row, src, transposition, cell) {
      var S = chans[c];
      var O = ours[c];
      var at = function () { return cell(c, row); };
      var fx = function () { var x = at(); return (x.effects = x.effects || []); };
      var raw = S.note + transposition;
      var envCmd = null, ornCmd = false, glissCmd = false;
      (src ? src.commands : []).forEach(function (cmd) {
        if (cmd.type === CMD.ENVELOPE) envCmd = cmd;
        if (cmd.type === CMD.ORNAMENT) ornCmd = true;
        if (cmd.type === CMD.GLISS) glissCmd = true;
      });
      if (envCmd) {
        if (!envCmd.p1) count.envelopeKept += 1;
        at().envelope = envCmd.p1 ? envelopeCell(envCmd.p1, envCmd.p2) : envelopeCell(envelope.type || 9, envelope.period);
        O.env = true;
      }
      if (!S.envelope && (O.env || (O.env === null && S.enabled))) { at().envelope = 'off'; O.env = false; }
      var noteSet = !!(src && src.note !== undefined);
      if (src && src.enabled === false) {
        if (O.sounding) { at().note = 'off'; O.sounding = false; }
      } else if (noteSet) {
        startNote(at, raw, S, O);
        O.slide = 0;
        if (S.glissade) { fx().push({ type: 'slide', delay: 1, step: S.glissade }); O.slide = S.glissade; }
      } else if (S.enabled && O.sounding && raw !== O.note) {
        // a held note moved by the position's transposition
        count.legato += 1;
        if (S.tonSlide) count.slideRestarted += 1;
        startNote(at, raw, S, O);
        fx().push({ type: 'samplePosition', line: S.samplePos });
        if (O.ornament) fx().push({ type: 'ornamentPosition', step: S.ornamentPos });
        O.slide = 0;
        if (S.glissade) { fx().push({ type: 'slide', delay: 1, step: S.glissade }); O.slide = S.glissade; }
      } else if (S.enabled && O.sounding) {
        var si = sampleOf(S);
        if (si !== O.sample) { at().sample = si; O.sample = si; }
        var target = ornamentOf(S);
        if (ornCmd || envCmd || target !== O.ornament) {
          at().ornament = target;
          O.ornament = target;
          if (target && S.ornamentPos) fx().push({ type: 'ornamentPosition', step: S.ornamentPos });
        }
        if (S.glissade !== O.slide || (glissCmd && S.glissade)) {
          fx().push({ type: 'slide', delay: 1, step: S.glissade });
          O.slide = S.glissade;
        }
      }
      if (S.volume !== O.att) { at().att = S.volume; O.att = S.volume; }
      used[S.volume] = true;
    }

    function startNote(at, raw, S, O) {
      var n = raw;
      if (n < 0 || n > 95) { count.noteRange += 1; n = Math.max(0, Math.min(95, n)); }
      var x = at();
      x.note = FIRST_NOTE + n;
      var si = sampleOf(S);
      if (si !== O.sample) { x.sample = si; O.sample = si; }
      var orn = ornamentOf(S);
      if (orn !== O.ornament) { x.ornament = orn; O.ornament = orn; }
      O.sounding = true;
      O.note = raw;
    }

    var built = mod.positions.map(function (pos, p) { return JSON.stringify(buildPosition(p)); });
    var loop = Math.min(mod.loop, mod.positions.length - 1);
    // The loop's positions written again from how the loop is entered, where
    // they differ from the first time (zx-import.js, loopCopies).
    var again = shared.loopCopies(built.slice(loop), function () {
      var out = [];
      for (var lp = loop; lp < mod.positions.length; lp++) out.push(JSON.stringify(buildPosition(lp)));
      return out;
    }, shared.MOST_LOOP_COPIES);
    var order = shared.withCopies(built, loop, again);

    var vol = shared.volumes(used);
    var patterns = [];
    var byKey = {};
    var positions = order.positions.map(function (text) {
      var pat = JSON.parse(text);
      core.songChips.forEachCells(pat, function (list) {
        list.forEach(function (x) {
          if (!x || x.att === undefined) return;
          x.volume = vol.rowFor(x.att);
          delete x.att;
        });
      });
      var key = JSON.stringify(pat);
      if (byKey[key] === undefined) { byKey[key] = patterns.length; patterns.push(pat); }
      return byKey[key];
    });

    var warnings = [];
    var notes = [];
    var say = function (id, values, sentence) { warnings.push(sentence); notes.push({ id: id, values: values || {} }); };
    if (count.noteRange) say('note-range', { n: count.noteRange }, count.noteRange + ' note(s) are past the ends of the note table; they are held to its ends.');

    var song = shared.song({
      title: mod.title, format: 'stp', tableName: 'Sound Tracker Pro note table', periods: zx.STP_TABLE,
      volumeTable: vol.table, speed: mod.tempo, positions: positions, loopPosition: order.loop,
      patterns: patterns, samples: samples, ornaments: ornaments, createdWith: 'Sound Tracker Pro'
    });
    // Every instrument held in the stored shape: its lanes and the editor it
    // belongs to (FMT-032), before the song check, which takes no other.
    core.storeInstruments(song);
    var valid = core.validateSong(song);
    if (!valid.ok) return { ok: false, error: 'The STP file holds something the app cannot use: ' + valid.errors[0] };
    // Copies until our own sequencer finds the loop settles too (zx-import.js,
    // settleLoop).
    var settled = shared.settleLoop(song, again.copies.length);
    song = settled.song;

    var theirs = zx.stpPlay(mod);
    var compared, looped;
    try {
      var both = shared.compareWithLoop(settled.played, theirs);
      compared = both.first;
      looped = both.loop;
    } catch (e) {
      compared = { frames: 0, same: 0, first: 0, error: String(e && e.message) };
      looped = { frames: 0, same: 0, first: 0 };
    }
    var loopDiffers = !again.settled || looped.same < looped.frames;
    if (loopDiffers) say('loop-differs', null, 'When the song loops, a channel starts with a different sound from the first time; the app uses the first.');
    if (!compared.frames || compared.same < compared.frames) say('approx', null, 'This song may sound slightly different from the original.');
    // Every instrument in the song's one sounds list under an id of its own,
    // every cell naming its instrument by that id (FMT-033).
    App.core.listInstruments(song);

    return {
      ok: true,
      song: song,
      report: {
        savedBy: 'Sound Tracker Pro',
        offset: offset,
        patterns: patterns.length,
        samples: sampleNumbers.length,
        ornaments: ornaments.length - 1,
        ornamentNumbers: ornamentNumbers,
        legatoNotes: count.legato,
        slidesRestarted: count.slideRestarted,
        envelopesRestarted: count.envelopeKept,
        volumesMerged: vol.merged,
        loopDiffers: loopDiffers,
        loopCopies: again.copies.length + settled.added,
        frames: compared,
        loopFrames: looped,
        warnings: warnings,
        notes: notes
      }
    };
  }

  formats.importSTP = importSTP;
  formats.isSTP = isSTP;
})();
