// SPDX-License-Identifier: GPL-3.0-or-later
// A song made ready for a ZX Spectrum 128K or Pentagon (EXP-001, EXP-008,
// FMT-003, EXP-044): the one complete player and the song's data
// (docs/specs/mixed-player-spec.md).
//
//   buildSpectrum(song, options) -> { ok: true, ... } or { ok: false, error, id, values }
//     A song too long for the five memory banks: id 'export.too-long',
//     values { n: the bytes its stream needs, max: 81,920 }.
//     options  { target: a machine id of the table } (default: the song's machine)
//     The result is mixedSpectrum's (src/formats/mixed.js): form 'mixed',
//     playerBuild, origin, code, banks, needs128, entries, bytes, share,
//     frames, loopFrame, loop, rate, target.
//
// Loaded on first use, with the players.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var formats = App.formats = App.formats || {};

  var MACHINE_BYTES = 131072;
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
    var s = forTarget(song, machine);
    var played;
    try {
      played = yield* App.core.sequenceSongSteps(s);
    } catch (e) {
      return { ok: false, id: 'export.spectrum.cannot', error: String(e.message || e) };
    }
    // What it cannot hold is refused with the reason, never cut to the
    // first chip (audit row F01).
    var held = holds(played);
    if (!held.ok) return held;

    // Placement in Pro (15.10.4): the player's address, and the song apart.
    var tapAt = o.tapAddress === undefined || o.tapAddress === null ? null : o.tapAddress;
    var songAt = o.songAddress === undefined || o.songAddress === null ? null : o.songAddress;
    if ((tapAt !== null && (!Number.isInteger(tapAt) || tapAt < ROM_TOP)) || (songAt !== null && (!Number.isInteger(songAt) || songAt < ROM_TOP))) {
      return { ok: false, id: 'export.game.rom', values: {}, error: 'That address is in the ROM.' };
    }
    // A .tap's player is loaded below the banked memory (#C000).
    if (tapAt !== null && tapAt >= TOP) return { ok: false, id: 'export.game.past-end', values: {}, error: 'The player would run past the memory a .tap loads into.' };
    // Every Spectrum export plays the one complete player (EXP-044).
    return yield* mixedSpectrum(song, machine, played, s, tapAt, songAt);
  }

  // The mixed form's .tap build (mixed-player-spec.md 10.1): the program
  // build of the one player (src/formats/mixed.js), at the .tap's usual
  // place or Pro's (15.10.4), its working memory at #BD00; the song after
  // the player or apart at its own address.
  var MIXED_ORIGIN = 0x6000;      // the .tap's usual place
  var MIXED_WORK = 0xbd00;        // where the player's working memory starts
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
    // The player as a game has it, without the program that starts the music
    // and waits for a key (help text CB: the tape says what it adds).
    var gameSize;
    try { gameSize = formats.mixedPlayer(built.packed, { origin: pb.origin, work: pb.work, songAt: songAt === null ? undefined : songAt }).size; } catch { gameSize = null; }
    var banks = built.packed.banked ? built.packed.segments.map(function (b, i) { return { bank: built.packed.banks[i], bytes: b }; }) : [];
    var size = pb.size + data.length + banks.reduce(function (n, b) { return n + b.bytes.length; }, 0);
    var result = {
      ok: true, target: machine, frames: built.frames, loopFrame: built.loopFrame, loop: built.loop, rate: App.core.rateOf(s),
      sizes: { compact: null, stream: null, mixed: size },
      memory: { compact: null, stream: null, mixed: built.memory },
      compactReason: null, compactReasonId: null, compactReasonValues: null,
      why: 'asked', form: 'mixed', player: null, playerKey: null,
      playerBuild: { name: 'mixed', bytes: pb.bytes, size: pb.size, gameSize: gameSize, origin: pb.origin, labels: pb.labels, defines: pb.defines, work: pb.work, workSize: pb.workSize, switches: [] },
      items: [], buzzMovesShared: played.buzzMovesShared || 0, trimmed: 0,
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
