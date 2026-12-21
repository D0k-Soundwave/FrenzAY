// SPDX-License-Identifier: GPL-3.0-or-later
// SQT (compiled SQ-Tracker modules): import (FMT-014, SQT part).
//
// The file is read by ZXTune's decoder, ported (src/formats/zxtune/sqt.js),
// and played by its ported player row by row; each row of the song is
// written as the cells that make the app's sequencer do what the player
// does, using the app's own features: notes, sounds (samples), note
// patterns (ornaments), the buzz (envelope), the channel volume through a
// volume table of attenuations, slides for the glissando, speed changes,
// and a note restarted part-way through its sound and note pattern for a
// note changed without restarting its sound. The song is then played by
// the app and compared frame by frame with the ported player.
//
//   importSQT(bytes) -> { ok: true, song, report } or { ok: false, error }
//   isSQT(bytes)     -> true or false (the decoder's check, at the start or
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
  var CMD = zx.SQT_COMMANDS;
  var STEP = zx.sqtStep;

  var FIRST_NOTE = 24;      // SQT note 0 is C-1 [C: 1773400 / (16 x 0xd5d) = 32.4 Hz, C-1 32.7 Hz]
  var SILENT = Object.freeze({ tone: false, noise: false, env: false, volume: 0, pitch: 0, noiseOffset: 0, volumeSlide: 0 });
  // A line past the end of the sample: level 0, which lets the buzz through.
  var STUB = Object.freeze({ tone: false, noise: false, env: true, volume: 0, pitch: 0, noiseOffset: 0, volumeSlide: 0 });

  function frameOf(line) {
    return {
      tone: line.enableTone,
      noise: line.enableNoise,
      // The player lets the buzz through on a line of level 0 only.
      env: line.level === 0,
      volume: line.level,
      pitch: line.toneDeviation,
      noiseOffset: line.enableNoise ? (line.noise >= 16 ? line.noise - 32 : line.noise) : 0,
      volumeSlide: 0
    };
  }

  // A sample's 32 lines, then its loop as the player plays it: from the
  // loop line to the loop limit again and again; a loop at line 32 ends the
  // note; a loop of no lines plays on to line 31 and then lines past the end.
  function sampleFrom(smp) {
    var frames = smp.lines.map(frameOf);
    var L = smp.loop, LL = smp.loopLimit;
    if (L === 32) return { name: '', loop: 32, frames: frames.concat([Object.assign({}, SILENT)]) };
    if (LL - L > 0) {
      if (LL === 32) return { name: '', loop: L, frames: frames };
      return { name: '', loop: 32, frames: frames.concat(smp.lines.slice(L, LL).map(frameOf)) };
    }
    var tail = smp.lines.slice(L, 32).map(frameOf).concat([Object.assign({}, STUB)]);
    return { name: '', loop: 32 + tail.length - 1, frames: frames.concat(tail) };
  }

  // An ornament's 32 steps, then its loop, or the sample's when it has none.
  function ornamentFrom(orn, L, LL) {
    var steps = orn.lines.slice(0, 32);
    while (steps.length < 32) steps.push(0);
    if (LL - L > 0) {
      if (LL === 32) return { name: '', loop: L, steps: steps };
      return { name: '', loop: 32, steps: steps.concat(orn.lines.slice(L, LL)) };
    }
    var tail = orn.lines.slice(L, 32).concat([0]);
    return { name: '', loop: 32 + tail.length - 1, steps: steps.concat(tail) };
  }

  function isSQT(bytes) {
    var b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
    return !!shared.findModule(b, zx.sqtCheck, zx.sqtParse);
  }

  function importSQT(input) {
    var b = input instanceof Uint8Array ? input : new Uint8Array(input || []);
    var found = shared.findModule(b, zx.sqtCheck, zx.sqtParse);
    if (!found) return { ok: false, error: 'The file is not an SQ-Tracker song.' };
    try {
      return convert(zx.sqtParse(found.bytes), found.offset);
    } catch (e) {
      if (e instanceof zx.SqtFail) return { ok: false, error: 'The SQT file is damaged: ' + e.why + '.' };
      throw e;
    }
  }

  function convert(mod, offset) {
    var count = { noteRange: 0, slideRestarted: 0, legato: 0 };
    // ---- samples and ornaments of the song
    var sampleNumbers = Object.keys(mod.samples).map(Number).sort(function (x, y) { return x - y; });
    var samples = sampleNumbers.map(function (n) { return sampleFrom(mod.samples[n]); });
    var sampleIndex = {};
    sampleNumbers.forEach(function (n, i) { sampleIndex[n] = i; });
    // The sample a channel plays: its own, or under attenuation 15 its muted
    // copy (every level 0, the buzz let through where the sample lets it).
    var muted = {};
    function sampleFor(S) {
      var n = S.sample ? Number(Object.keys(mod.samples).filter(function (key) { return mod.samples[key] === S.sample; })[0]) : sampleNumbers[0];
      var si = sampleIndex[n] === undefined ? 0 : sampleIndex[n];
      if (S.attenuation !== 15) return si;
      if (muted[si] === undefined) {
        muted[si] = samples.length;
        samples.push({ name: '', loop: samples[si].loop, frames: samples[si].frames.map(function (fr) { return Object.assign({}, fr, { volume: 0 }); }) });
      }
      return muted[si];
    }
    var ornaments = [{ name: '', loop: 0, steps: [0] }];
    var ornamentKeys = {};
    var ornamentNumbers = [0];
    function ornamentFor(sqtChan) {
      var orn = sqtChan.ornament;
      if (!orn) return 0;
      var smp = sqtChan.sample || { loop: 32, loopLimit: 32 };
      var L = orn.loop !== 32 ? orn.loop : smp.loop;
      var LL = orn.loop !== 32 ? orn.loopLimit : smp.loopLimit;
      var n = Object.keys(mod.ornaments).filter(function (k) { return mod.ornaments[k] === orn; })[0];
      var key = n + ':' + L + ':' + LL;
      if (ornamentKeys[key] === undefined) {
        var made = ornamentFrom(orn, L, LL);
        if (made.steps.every(function (s) { return s === 0; })) ornamentKeys[key] = 0;
        else {
          ornamentKeys[key] = ornaments.length;
          ornaments.push(made);
          ornamentNumbers.push(Number(n));
        }
      }
      return ornamentKeys[key];
    }

    // ---- the rows, as the player reads them, written as cells
    var chans = [STEP.newChannel(), STEP.newChannel(), STEP.newChannel()];
    var ours = [0, 1, 2].map(function () {
      return { sounding: false, sample: -1, ornament: 0, att: 0, env: false, note: null, slid: false };
    });
    var k = [0, 0, 0];     // frames since the player started the channel's sample
    var ok = [0, 0, 0];    // frames since it started the channel's ornament
    var flats = mod.positions.map(function (p) { return zx.sqtFlatPattern(mod, p); });
    var tempo = flats[0].rows[0].tempo || 32;
    var speed = tempo;
    var used = {};
    var played = {};

    function buildPosition(p) {
      var flat = flats[p];
      var rows = flat.size;
      var channels = [0, 1, 2].map(function () { var a = []; for (var r = 0; r < rows; r++) a.push(null); return a; });
      var cell = function (c, r) { return channels[c][r] || (channels[c][r] = {}); };
      // A pattern names the sample, note pattern and volume on their first
      // use, so it means the same wherever it is played (as the STC import).
      // The buzz too: a pattern's first note without it turns it off, so the
      // pattern plays the same however it is entered (the loop's second time).
      ours.forEach(function (O) { O.sample = -1; O.ornament = -1; O.att = -1; O.env = null; });
      for (var row = 0; row < rows; row++) {
        var rowData = flat.rows[row];
        var w = new STEP.Writer();
        STEP.applyRow(mod, chans, rowData, p, row, w);
        if (rowData.tempo) tempo = rowData.tempo;
        // The envelope the chip is left with when more than one channel
        // sets it on a row: the player reads C, B, A, so A's wins.
        var envWin = null;
        for (var e = 0; e < 3 && !envWin; e++) envWin = envelopeOf(rowData.cells[e]);
        for (var c = 0; c < 3; c++) writeChannel(c, row, rowData.cells[c], envWin, cell);
        // Each pattern names its speed on its first row, so it plays the
        // same however it is entered (the loop's second time).
        if (tempo !== speed || row === 0) {
          var sc = cell(0, row);
          (sc.effects = sc.effects || []).push({ type: 'speed', frames: tempo });
          speed = tempo;
        }
        for (var q = 0; q < tempo; q++) {
          var before = chans.map(function (x) { return !!x.sample; });
          var orns = chans.map(function (x) { return !!x.ornament; });
          chans.forEach(function (x) {
            if (!x.sample) return;
            var line = x.sample.lines[x.samplePos];
            (played[x.attenuation] = played[x.attenuation] || {})[line ? line.level : 0] = true;
          });
          STEP.synthesize(chans, new STEP.Writer());
          for (var j = 0; j < 3; j++) { if (before[j]) k[j] += 1; if (before[j] && orns[j]) ok[j] += 1; }
          // A sample that ends by itself leaves the app's channel on its
          // silent last frame: the note has ended there too.
          for (var e2 = 0; e2 < 3; e2++) if (before[e2] && !chans[e2].sample) ours[e2].sounding = false;
        }
      }
      var pattern = { rows: rows, channels: {} };
      CHIP.forEach(function (a, n) { core.songChips.setCellsAt(pattern, a, channels[n]); });
      return pattern;
    }

    function envelopeOf(src) {
      if (!src) return null;
      var found = null;
      src.commands.forEach(function (cmd) { if (cmd.type === CMD.ENVELOPE) found = { shape: cmd.p1, period: cmd.p2 }; });
      return found;
    }
    function envelopeCell(env) {
      var shape = env.shape & 15;
      // 0 and 15 are outside the app's 1 to 14: the shapes that sound the same.
      if (shape === 0) shape = 9;
      if (shape === 15) shape = 4;
      return { shape: shape, period: env.period };
    }

    function writeChannel(c, row, src, envWin, cell) {
      var S = chans[c];
      var O = ours[c];
      var sampleSet = !!(src && src.sample !== undefined);
      var ornamentSet = !!(src && src.ornament !== undefined);
      var env = envelopeOf(src);
      var gliss = !!(src && src.commands.some(function (cmd) { return cmd.type === CMD.GLISS; }));
      var sounding = !!S.sample;
      var raw = (S.note >= 0x80000000 ? S.note - 0x100000000 : S.note) + S.transposition;
      var at = function () { return cell(c, row); };
      if (sampleSet) { k[c] = 0; ok[c] = 0; } else if (ornamentSet) ok[c] = 0;

      if (env) { at().envelope = envelopeCell(envWin); O.env = true; }
      if (!sounding) {
        if (O.sounding) { at().note = 'off'; O.sounding = false; }
      } else if (sampleSet || !O.sounding) {
        startNote(c, at, raw, S, O, env);
        if (S.glissade) { (at().effects = at().effects || []).push({ type: 'slide', delay: 1, step: S.glissade }); O.slid = true; }
      } else {
        var legato = raw !== O.note || (gliss && O.slid);
        if (legato) {
          count.legato += 1;
          startNote(c, at, raw, S, O, env);
          // The player keeps the glissando's amount built up so far on a
          // note changed without its sample (keep the slide, scene-features
          // spec 0.2); a glissando named again starts from nothing.
          if (S.glissade && !gliss) { count.slideRestarted += 1; at().keepSlide = true; }
          var fx = at().effects = at().effects || [];
          var smp = samples[O.sample];
          fx.push({ type: 'samplePosition', line: shared.position(k[c], smp.frames.length, smp.loop) });
          if (O.ornament) {
            var orn = ornaments[O.ornament];
            fx.push({ type: 'ornamentPosition', step: shared.position(ok[c], orn.steps.length, orn.loop) });
          }
          if (S.glissade) { fx.push({ type: 'slide', delay: 1, step: S.glissade }); O.slid = true; }
        } else {
          if (ornamentSet || (env && O.ornament)) {
            var target = ornamentFor(S);
            if (ornamentSet || target !== O.ornament) at().ornament = target;
            O.ornament = target;
            if (!ornamentSet && target) {
              var o2 = ornaments[target];
              (at().effects = at().effects || []).push({ type: 'ornamentPosition', step: shared.position(ok[c], o2.steps.length, o2.loop) });
            }
          }
          if (gliss && S.glissade) { (at().effects = at().effects || []).push({ type: 'slide', delay: 1, step: S.glissade }); O.slid = true; }
        }
      }
      // Attenuation 15 leaves only the buzz: the muted copy of the sample
      // plays instead, from the same line, and the volume is left as it is.
      if (sounding && O.sounding && sampleFor(S) !== O.sample) { at().sample = sampleFor(S); O.sample = at().sample; }
      if (S.attenuation !== 15) {
        if (S.attenuation !== O.att) { at().att = S.attenuation; O.att = S.attenuation; }
        used[S.attenuation] = true;
      }
    }

    // A note started in the app as the player starts or changes one.
    function startNote(c, at, raw, S, O, env) {
      var n = raw;
      if (n < 0 || n > 95) { count.noteRange += 1; n = Math.max(0, Math.min(95, n)); }
      var x = at();
      x.note = FIRST_NOTE + n;
      var si = sampleFor(S);
      if (si !== O.sample) { x.sample = si; O.sample = si; }
      var orn = ornamentFor(S);
      if (orn !== O.ornament) { x.ornament = orn; O.ornament = orn; }
      if (!env && S.envelope === false && O.env !== false) { x.envelope = 'off'; O.env = false; }
      O.sounding = true;
      O.note = raw;
      O.slid = false;
    }

    var patterns = [];
    var byKey = {};
    var positions = [];
    var built = [];
    mod.positions.forEach(function (pos, p) {
      var pat = buildPosition(p);
      built.push(JSON.stringify(pat));
    });
    var loop = Math.min(mod.loop, mod.positions.length - 1);
    // The loop's positions written again from how the loop is entered, where
    // they differ from the first time (zx-import.js, loopCopies).
    var again = shared.loopCopies(built.slice(loop), function () {
      var out = [];
      for (var lp = loop; lp < mod.positions.length; lp++) out.push(JSON.stringify(buildPosition(lp)));
      return out;
    }, shared.MOST_LOOP_COPIES);
    var order = shared.withCopies(built, loop, again);

    var vol = shared.volumes(used, played);
    order.positions.forEach(function (text) {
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
      positions.push(byKey[key]);
    });

    var warnings = [];
    var notes = [];
    var say = function (id, values, sentence) { warnings.push(sentence); notes.push({ id: id, values: values || {} }); };
    if (count.noteRange) say('note-range', { n: count.noteRange }, count.noteRange + ' note(s) are past the ends of the note table; they are held to its ends.');

    var song = shared.song({
      title: '', format: 'sqt', tableName: 'SQ-Tracker note table', periods: zx.SQT_TABLE,
      volumeTable: vol.table, speed: flats[0].rows[0].tempo || 32, positions: positions, loopPosition: order.loop,
      patterns: patterns, samples: samples.length ? samples : [{ name: '', loop: 0, frames: [Object.assign({}, SILENT)] }],
      ornaments: ornaments, createdWith: 'SQ-Tracker',
      // The player works the channels out C, B, A, so where two play noise
      // in a frame A's period is the one left on the chip.
      noiseOrder: 'CBA'
    });
    // Every instrument held in the stored shape: its lanes and the editor it
    // belongs to (FMT-032), before the song check, which takes no other.
    core.storeInstruments(song);
    var valid = core.validateSong(song);
    if (!valid.ok) return { ok: false, error: 'The SQT file holds something the app cannot use: ' + valid.errors[0] };
    // Copies until our own sequencer finds the loop settles too (zx-import.js,
    // settleLoop).
    var settled = shared.settleLoop(song, again.copies.length);
    song = settled.song;

    // ---- the app's playback against the ported player's
    var theirs = zx.sqtPlay(mod);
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
        savedBy: 'SQ-Tracker',
        offset: offset,
        patterns: patterns.length,
        samples: sampleNumbers.length,
        ornaments: ornaments.length - 1,
        ornamentNumbers: ornamentNumbers,
        legatoNotes: count.legato,
        slidesRestarted: count.slideRestarted,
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

  formats.importSQT = importSQT;
  formats.isSQT = isSQT;
})();
