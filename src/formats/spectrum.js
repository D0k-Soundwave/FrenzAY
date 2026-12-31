// SPDX-License-Identifier: GPL-3.0-or-later
// A song made ready for a ZX Spectrum 128K or Pentagon (EXP-001, EXP-008,
// FMT-003): our player and the song's data, in whichever form is smaller.
// docs/specs/compact-player-spec.md section 11 and
// docs/specs/stream-player-spec.md sections 7 and 9.
//
//   buildSpectrum(song, options) -> { ok: true, ... } or { ok: false, error, id, values }
//     A song too long for the five memory banks: id 'export.too-long',
//     values { n: the bytes its stream needs, max: 81,920 }.
//     options  { target: a machine id of the table } (default: the song's machine),
//              { form: 'compact' or 'stream' } to ask for one form (where it
//              can be made), for comparing the two; { form: 'mixed' } the
//              mixed form's program build (test-only, EXP-017: with
//              src/formats/mixed.js loaded; never chosen otherwise), its
//              figures also in `mixed`
//     ok result:
//       form      'compact' or 'stream'
//       player    'full' or 'lite' for the compact form (10.4: the lite
//                 player for a song that plays none of #E1 to #E5), null
//                 for the stream form
//       playerBuild  the player in the file: assembled for this song with
//                 only the parts it uses (EXP-011, formats.buildPlayer)
//       trimmed   how many bytes smaller that is than the whole player
//       why       'smaller' (both forms were made and this one is smaller),
//                 'asked' (the form asked for in options),
//                 'compact-cannot' (the compact form cannot hold the song;
//                 compactReason says why) or 'compact-too-big' (it does not
//                 fit below the player's working memory)
//       origin    the load address of `code`
//       code      the player and the song data, to load at origin
//       banks     [{ bank, bytes }]: for a long stream (or, in the mixed
//                 form, a banked song), the segments loaded into memory
//                 banks at #C000 (empty otherwise)
//       needs128  the mixed form's banked song: its .tap checks for 128K
//                 paging before any bank block loads (mixed-player-spec.md
//                 9.9); false or absent otherwise
//       entries   { program, start, play, stop, finished }: addresses
//       bytes     the whole size: player, data and banks
//       sizes     { compact, stream }: each form's whole size (compact null
//                 if it cannot hold the song)
//       share     bytes as a share of the 128K's 131,072 bytes (ENG-010)
//       frames    the song's frames as the sequencer gives them for the target
//       loopFrame, loop: { carried, settles }
//       rate      frames a second on the target (ENG-011)
//       target, compactReason (plain English, for developer reports),
//       compactReasonId and compactReasonValues (the wording: export.reason.<id>)
//
// Loaded on first use, with the players.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var formats = App.formats = App.formats || {};

  var MACHINE_BYTES = 131072;
  // The effects the lite compact player leaves out (compact-player-spec.md 10.4).
  var RARE = [0xe1, 0xe2, 0xe3, 0xe4, 0xe5];
  var TOP = 0xc000;               // banked memory starts here
  var ROM_TOP = 16384;            // below: the ROM (15.10.1)

  function forTarget(song, machine) {
    if (machine === song.target.machine && song.target.clock === clockOf(machine)) return song;
    var s = JSON.parse(JSON.stringify(song));
    s.target.machine = machine;
    s.target.clock = clockOf(machine);
    // Its stored sounds written at the new clock (FMT-032).
    App.core.soundForm.songAtClock(s);
    // Its tempo kept (EDT-020).
    return App.core.keepTempo(s, song.target.machine);
  }
  // A machine's chip clock, from its row of the machine table.
  function clockOf(machine) {
    return App.core.machines.chipClock(machine);
  }

  // This is the Spectrum pipeline's exporter: it serves the listed rows of
  // the one table that name it (docs/design/machines.md; ENG-016); any
  // other is refused, in a sentence naming them from the table: each by
  // its Export dialog name where the strings are loaded, otherwise by its
  // row's name.
  var PIPELINE = 'spectrum';
  // The players of this family, found in the player list (App.players.LIST)
  // by the form of song data each reads.
  var FAMILY = 'spectrum';
  function playerOf(form) { return App.players.forForm(FAMILY, form); }
  function serves(machine) {
    var row = App.core.machines ? App.core.machines.machine(machine) : null;
    return !!(row && row.live && !row.as && row.pipeline === PIPELINE);
  }
  function machineRefusal() {
    var rows = App.core.machines.servedBy(PIPELINE);
    var t = App.ui && App.ui.t;
    var names = rows.map(function (r) {
      var shown = t && r.exportName ? t(r.exportName) : null;
      return 'the ' + (shown && shown !== r.exportName ? shown : r.name);
    });
    var list = names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0];
    return { ok: false, id: 'export.spectrum.machine', values: { machines: rows.map(function (r) { return r.id; }) },
      error: 'This export is for ' + list + '.' };
  }

  function join(a, b) {
    var out = new Uint8Array(a.length + b.length);
    out.set(a, 0);
    out.set(b, a.length);
    return out;
  }

  // Can a .tap, .tzx or .xay build hold this? (core/frame.js) Its players
  // write one chip, once a frame: no second chip and no writes inside a
  // frame.
  var HOLDS = Object.freeze({ chips: 1, extras: false });
  function holds(heard) { return App.core.frame.canHold(HOLDS, heard); }

  // buildSpectrumSteps(song, options): the same as steps for a paced
  // runner (UIX-023): the one player's .tap build hands the page back as
  // each way is packed and played.
  function buildSpectrum(song, options) { return App.core.runSteps(buildSpectrumSteps(song, options)); }
  function* buildSpectrumSteps(song, options) {
    var o = options || {};
    var machine = o.target || song.target.machine;
    if (!serves(machine)) return machineRefusal();
    var players = App.players;
    var compactPlayer = playerOf('compact');
    var streamPlayer = playerOf('stream');
    var s = forTarget(song, machine);
    var played;
    try {
      played = App.core.sequenceSong(s);
    } catch (e) {
      return { ok: false, id: 'export.spectrum.cannot', error: String(e.message || e) };
    }
    // What it cannot hold is refused with the reason, never cut to the
    // first chip (audit row F01).
    var held = holds(played);
    if (!held.ok) return held;

    // The compact form, if it can hold the song, with its player trimmed to
    // what the song uses (EXP-011): every part its data does not need is
    // left out. 'lite' still names a player without the five rarer effects.
    // XAY 1.5's items (compact-player-spec.md 15) are used where they make
    // the song smaller (formats.bestCompact).
    // Placement in Pro (15.10.4): the player's address, and the song apart.
    var tapAt = o.tapAddress === undefined || o.tapAddress === null ? null : o.tapAddress;
    var songAt = o.songAddress === undefined || o.songAddress === null ? null : o.songAddress;
    if ((tapAt !== null && (!Number.isInteger(tapAt) || tapAt < ROM_TOP)) || (songAt !== null && (!Number.isInteger(songAt) || songAt < ROM_TOP))) {
      return { ok: false, id: 'export.game.rom', values: {}, error: 'That address is in the ROM.' };
    }
    // A .tap's player is loaded below the banked memory (#C000).
    if (tapAt !== null && tapAt >= TOP) return { ok: false, id: 'export.game.past-end', values: {}, error: 'The player would run past the memory a .tap loads into.' };
    // Every Spectrum export plays the one complete player (EXP-044); the
    // compact and stream forms below only when a test names one.
    if (!formats.referenceForm(o)) return yield* mixedSpectrum(song, machine, played, s, tapAt, songAt);
    // The file a .tap would be: packed where that is smaller (15.5, 15.7:
    // packing is tried with every data saving), 53 bytes of unpacker [M: 26 November 2026, with the near copy].
    var fileOf = function (r) {
      if (!formats.packBytes || songAt !== null) return r.size;
      return Math.min(r.size, formats.packBytes(join(r.player.bytes, r.built.data)).length + 53);
    };
    // The song as played here is handed on: the search plays it no more.
    var best = formats.bestCompact(s, { played: { song: s, result: played }, target: machine, origin: tapAt === null ? undefined : tapAt, songApart: songAt !== null, fileOf: fileOf, fileFirst: !!o.fileFirst, bars: o.bars });
    var compact = best.ok ? best.built : best;
    var cp = null;
    var lite = false;
    var compactSize = null;
    var compactFits = false;
    if (compact.ok) {
      lite = !compact.report.effects.some(function (e) { return RARE.indexOf(e) !== -1; });
      cp = best.player;
      compactSize = cp.size + compact.data.length;
      compactFits = songAt === null ? cp.labels.song + compact.data.length <= cp.labels.work_area
        : cp.labels.song <= cp.labels.work_area && songAt + compact.data.length <= TOP + 0x4000 &&
          !(songAt < cp.labels.song && cp.origin < songAt + compact.data.length) && !(songAt < cp.labels.work_area + 768 && cp.labels.work_area < songAt + compact.data.length);
    }

    // The stream form: one segment after the player if it fits below
    // #C000, otherwise in memory banks. The room is worked out for the
    // whole player; the one trimmed to the stream is never larger.
    var sp = players[streamPlayer.whole];
    var room = TOP - (tapAt === null ? sp.labels.song : tapAt + sp.size);
    var packed;
    var banked = false;
    try {
      packed = formats.packStream(played.frames, { loopFrame: played.loopFrame, loops: !played.playsOnce, segmentLimit: room - 5 - 1 });
    } catch {             // too big for one block below #C000
      try {
        packed = formats.packStream(played.frames, { loopFrame: played.loopFrame, loops: !played.playsOnce, banked: true });
        banked = true;
      } catch {           // too long even for the banks
        packed = null;
      }
    }
    var streamHead = packed ? formats.streamBytes(packed) : null;
    // The .tap's stream holds no Event items (stream-player-spec.md 13).
    var spb = packed ? formats.buildPlayer(streamPlayer.id, { switches: formats.streamSwitches({ repeats: packed.repeats, banked: banked, events: false }),
      origin: tapAt !== null && !banked ? tapAt : undefined }) : null;
    var streamSize = packed ? spb.size + streamHead.length + (banked ? packed.bytes : 0) : null;
    // Repeated runs need a part of the player: they are kept only where the
    // player and the data together take less memory (EXP-008).
    if (packed && !banked && packed.repeats) {
      var packed0;
      try {
        packed0 = formats.packStream(played.frames, { loopFrame: played.loopFrame, loops: !played.playsOnce, segmentLimit: room - 5 - 1, repeats: false });
      } catch {             // without them it does not fit below #C000
        packed0 = null;
      }
      if (packed0) {
        var head0 = formats.streamBytes(packed0);
        var spb0 = formats.buildPlayer(streamPlayer.id, { switches: formats.streamSwitches({ repeats: 0, banked: false, events: false }), origin: tapAt !== null ? tapAt : undefined });
        var size0 = spb0.size + head0.length;
        if (size0 + spb0.workSize < streamSize + spb.workSize) { packed = packed0; streamHead = head0; spb = spb0; streamSize = size0; }
      }
    }

    // EXP-008: the form that takes the least memory while playing (the
    // player, the data and the working memory); the file breaks a tie.
    var compactMemory = compact.ok ? compactSize + cp.workSize : null;
    var streamMemory = packed ? streamSize + spb.workSize : null;
    var useCompact = compact.ok && compactFits && (streamSize === null || compactMemory < streamMemory || (compactMemory === streamMemory && compactSize <= streamSize));
    // A form asked for (for comparing the two), where it can be made.
    if (o.form === 'stream' && packed) useCompact = false;
    if (o.form === 'compact' && compact.ok && compactFits) useCompact = true;
    // The song apart (15.10.4) is the compact player's: asked for, it is
    // used wherever the compact form holds the song, as a form asked for.
    var apartAsked = songAt !== null && o.form !== 'stream' && compact.ok && compactFits && !useCompact;
    if (apartAsked) useCompact = true;
    var why = useCompact || !compact.ok ? (compact.ok ? 'smaller' : 'compact-cannot') : (compactFits ? 'smaller' : 'compact-too-big');
    if (o.form && (o.form === 'compact') === useCompact && compact.ok && packed) why = 'asked';
    if (apartAsked) why = 'asked';
    if (!useCompact && !packed) {
      var most = formats.STREAM.BANKS.length * formats.STREAM.SEGMENT_BYTES;
      var needs = formats.packStream(played.frames, { loopFrame: played.loopFrame, loops: !played.playsOnce, banked: true, measure: true }).bytes;
      return {
        ok: false, id: 'export.too-long', values: { n: needs, max: most },
        error: 'The song is too long for a 128K: it needs ' + needs + ' bytes and ' + most + ' are free.'
      };
    }

    var base = {
      ok: true,
      target: machine,
      frames: played.frames,
      loopFrame: played.loopFrame,
      loop: played.loop,
      rate: App.core.rateOf(s),
      sizes: { compact: compact.ok ? compactSize : null, stream: streamSize },
      // The memory each form takes while playing: the order they are chosen in.
      memory: { compact: compactMemory, stream: streamMemory },
      compactReason: compact.ok ? (compactFits ? null : 'it does not fit in the memory below #BD00') : compact.reason,
      compactReasonId: compact.ok ? null : compact.reasonId,
      compactReasonValues: compact.ok ? null : compact.reasonValues,
      why: why
    };
    var player = useCompact ? cp : spb;
    var bytes = player.bytes;
    var result = Object.assign(base, {
      form: useCompact ? 'compact' : 'stream',
      player: useCompact ? (lite ? 'lite' : 'full') : null,
      // The prebuilt player this one is trimmed from, and the build itself.
      playerKey: useCompact ? (lite ? compactPlayer.lite : compactPlayer.whole) : streamPlayer.whole,
      playerBuild: player,
      // The XAY 1.5 savings used (15.7), for the ready check.
      items: useCompact && best.items ? best.items.slice() : [],
      // What the true tempo costs in the data, the #ED code counted (17.2.5).
      tempoCost: useCompact && compact.report.tempoCost > 0 ? compact.report.tempoCost : 0,
      // Frames where two channels have a buzz move, the last winning
      // (compact-player-spec.md 19.3: the exporter warns).
      buzzMovesShared: played.buzzMovesShared || 0,
      // How much smaller than the whole player (the compact or the stream).
      trimmed: players[(useCompact ? compactPlayer : streamPlayer).whole].size - player.size,
      origin: player.origin,
      entries: {
        program: player.labels.program, start: player.labels.start, play: player.labels.play,
        stop: player.labels.stop, finished: player.labels.finished
      }
    });
    if (useCompact) {
      if (songAt === null) result.code = join(bytes, compact.data);
      else {
        // The song apart: its own CODE block at its address, which the
        // player is assembled to find there (15.10.4).
        var code = Uint8Array.from(bytes);
        var at = cp.labels.song_address - cp.origin;
        code[at] = songAt & 0xff;
        code[at + 1] = songAt >> 8;
        result.code = code;
        result.songBlock = { address: songAt, bytes: compact.data };
      }
      result.banks = [];
      result.bytes = compactSize;
      result.report = compact.report;
    } else {
      result.code = join(bytes, streamHead);
      result.banks = banked ? packed.segments.map(function (seg, i) { return { bank: packed.banks[i], bytes: seg }; }) : [];
      result.bytes = streamSize;
      result.report = { bytes: streamHead.length + (banked ? packed.bytes : 0), segments: packed.segments.length, repeats: packed.repeats, banked: banked };
    }
    result.share = result.bytes / MACHINE_BYTES;
    return result;
  }

  // The mixed form's .tap build (mixed-player-spec.md 10.1): the program
  // build of the mixed player (src/formats/mixed.js, loaded with the tests
  // only), at the .tap's usual place or Pro's (15.10.4), its working memory
  // where both players' starts (WORK, #BD00); the song after the player or
  // apart at its own address. The same shape as the other forms' builds.
  var MIXED_ORIGIN = 0x6000;      // the .tap's usual place, as both players' (ORIGIN in compact.asm and stream.asm)
  var MIXED_WORK = 0xbd00;        // where both players' working memory starts (WORK in compact.asm and stream.asm)
  function* mixedSpectrum(song, machine, played, s, tapAt, songAt) {
    if (!formats.buildMixed) throw new Error('The mixed form needs src/formats/mixed.js.');
    var origin = tapAt === null ? MIXED_ORIGIN : tapAt;
    var built = null;
    try {
      built = yield* formats.buildMixedSteps(s, { target: machine, played: { song: s, result: played }, prog: true, origin: origin, work: MIXED_WORK, songAt: songAt === null ? undefined : songAt });
    } catch (e) {
      if (!(e instanceof RangeError)) throw e;      // too big for one block: the banks below
    }
    if (built && !built.ok) return built;
    var over = function (a0, a1, b0, b1) { return a0 < b1 && b0 < a1; };
    // The song after the player ends below the working memory; a song apart
    // may load anywhere up to the top of memory (bank 0 at #C000, as the
    // compact player's), clear of the player and the working memory.
    var roomFor = function (b) {
      var pb = b.player;
      var data = pb.song;   // the description and the song data (EXP-044)
      var work = [pb.work, pb.work + pb.workSize];
      var songAt0 = songAt === null ? pb.labels.player_end : songAt;
      return pb.labels.player_end <= work[0] && songAt0 + data.length <= (songAt === null ? work[0] : TOP + 0x4000) && !over(songAt0, songAt0 + data.length, work[0], work[1]) &&
        (songAt === null || !over(songAt0, songAt0 + data.length, pb.origin, pb.labels.player_end));
    };
    var cannot = { ok: false, id: 'export.form-cannot', error: 'The mixed form cannot hold this song there.', values: { form: 'mixed', nearest: 'mixed', reason: 'too-big', detail: {} } };
    // A song that does not fit below the working memory goes into memory
    // banks (mixed-player-spec.md section 9), the player at its usual place
    // or the one chosen, with the bank loader just below it, as the
    // stream's; the .tap then checks for 128K paging first (9.9). The song
    // apart has no banked form.
    if (!built || !roomFor(built)) {
      if (songAt !== null) return cannot;
      built = yield* formats.buildMixedSteps(s, { target: machine, played: { song: s, result: played }, prog: true, origin: origin, work: MIXED_WORK, banked: true });
      if (!built.ok) return built;
      if (!roomFor(built)) return cannot;
    }
    var pb = built.player;
    var data = pb.song;
    var banks = built.packed.banked ? built.packed.segments.map(function (b, i) { return { bank: built.packed.banks[i], bytes: b }; }) : [];
    var size = pb.size + data.length + banks.reduce(function (n, b) { return n + b.bytes.length; }, 0);
    var result = {
      ok: true, target: machine, frames: built.frames, loopFrame: built.loopFrame, loop: built.loop, rate: App.core.rateOf(s),
      sizes: { compact: null, stream: null, mixed: size },
      memory: { compact: null, stream: null, mixed: built.memory },
      compactReason: null, compactReasonId: null, compactReasonValues: null,
      why: 'asked', form: 'mixed', player: null, playerKey: null,
      playerBuild: { name: 'mixed', bytes: pb.bytes, size: pb.size, origin: pb.origin, labels: pb.labels, defines: pb.defines, work: pb.work, workSize: pb.workSize, switches: [] },
      items: [], tempoCost: 0, buzzMovesShared: played.buzzMovesShared || 0, trimmed: 0,
      origin: pb.origin,
      // the routines the program calls (as with the song bar's call, tap.js)
      entries: { program: pb.labels.program, start: pb.labels.start, play: pb.labels.play, stop: pb.labels.stop, finished: pb.labels.finished },
      banks: banks, needs128: banks.length > 0, bytes: size,
      mixed: { notePart: built.notePart, table12: built.table12, form6: built.form6, across: built.across, slowest: built.slowest, typical: built.typical, packed: built.packed },
      report: { bytes: data.length }
    };
    if (songAt === null) result.code = join(pb.bytes, data);
    else {
      result.code = Uint8Array.from(pb.bytes);
      result.songBlock = { address: songAt, bytes: data };
    }
    result.share = result.bytes / MACHINE_BYTES;
    return result;
  }

  // The machine mark (FMT-043): every Spectrum export records the machine
  // it is made for, at no cost in playing memory. code: the second
  // parameter of each CODE header on a tape (the ROM does not use it; the
  // 128K keeps the 32768 every tape had before, so its recorded files are
  // unchanged); line: the one-block tape's run line and autostart; n: the
  // .asm's machine EQU; file: the binary's file-name suffix. Our own
  // convention (not a published one), one row for each machine served.
  var MARKS = Object.freeze({
    ZX128: Object.freeze({ n: 0, code: 32768, line: 2, file: '128k' }),
    PENTAGON: Object.freeze({ n: 1, code: 32769, line: 3, file: 'pentagon' })
  });
  // A machine served without a row here (one added to the table later,
  // until it is given its own) is written as before the mark: 32768, line
  // 2, no EQU (n null), its id as the file suffix.
  function machineMark(machine) {
    var row = App.core.machines ? App.core.machines.machine(machine) : null;
    var id = row && row.as ? row.as : machine;
    return MARKS[id] || { n: null, code: 32768, line: 2, file: String(id).toLowerCase() };
  }
  formats.machineMark = machineMark;
  formats.SPECTRUM = Object.freeze({ MACHINE_BYTES: MACHINE_BYTES });
  formats.holds = formats.holds || {};
  formats.holds.spectrum = holds;
  formats.buildSpectrum = buildSpectrum;
  formats.buildSpectrumSteps = buildSpectrumSteps;
  formats.servesMachine = serves;
  formats.machineRefusal = machineRefusal;
  formats.machineClock = clockOf;
  // The song as it plays on a machine: its clock, sounds and tempo (the mixed form plays it the same way).
  formats.songOnMachine = forTarget;
})();
