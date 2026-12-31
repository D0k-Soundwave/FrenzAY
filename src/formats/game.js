// SPDX-License-Identifier: GPL-3.0-or-later
// A song made ready for the user's own Spectrum program: the .asm and binary
// export (FMT-006, EXP-002, EXP-008, NFR-005; docs/design/game-export.md).
// Our player's game build and the song's data in one block, with no memory
// banks: three jumps to Start, Play and Stop and the finished flag at the
// start, the working memory outside the block, at any byte (the compact
// player's laid out for the address, compact-player-spec.md 15.10.3).
//
//   buildGame(song, options) -> { ok: true, ... } or { ok: false, id, values }
//     options  target    a live machine of the machine table (default: the song's machine)
//              address   where the block starts (default 32,768)
//              work      where the working memory starts, any byte
//                        (default: where the memory used ends lowest,
//                        after the block)
//              player    'smallest' (default) or 'quickest': the quickest
//                        player that fits (section 9: the stream player, or,
//                        where it does not fit, the quickest that does;
//                        why is then 'quickest-fallback')
//              form      'compact' or 'stream': only that form (for comparing);
//                        'mixed' (with src/formats/mixed.js loaded, test-only:
//                        no export picks it) the one complete player's game
//                        build: the song after the player or apart, Player
//                        only, Song data only, with the song's effects;
//                        result.mixed holds its packing, its effects and
//                        the frames it plays; buildGameSet takes form
//                        'mixed' too (song sets and effect sets), and
//                        bank 4 or 6 gives its bank build (15.6) behind
//                        the same stub as the compact form's
//              romSafe   true for a player kept in read-only memory (a
//                        cartridge, or a game that checks its code): no
//                        state held in the player's own code (15.6
//                        SELFSTATE), so Start and Play write only into
//                        the working memory (help text export.rom-safe)
//              fade      true for the music volume and fade (the .asm
//                        details row's tick, docs/design/game-extras.md
//                        section 4); event markers are put in whenever the
//                        song has one
//   buildGameSteps(song, options): the same work in steps (a generator, as
//     the PT3 export's is): the page is given back after each play of a
//     song, each way of the fit, each try of the search and each stretch of
//     the player's model. buildGame runs them straight through.
//   buildGamePaced(song, options, { stop }) -> a promise of buildGame's
//     result, the steps run by the paced runner (App.analysis.runPaced),
//     one build at a time: asked again for the same song and options while
//     it runs, the same run answers; asked for anything else, the run
//     before is dropped and answers null, as does a run whose stop() says
//     so. A dropped run leaves nothing half made.
//     refusals (the ready check's sentences, help text S.5):
//       export.game.too-low     the address is below 24,576
//       export.game.past-end    the block or its working memory would run
//                               past 65,535 (and would fit lower down)
//       export.game.overlap     the working memory chosen overlaps the block
//       export.game-too-big     { n: block and working memory, max: free }
//     ok result:
//       form, player ('full', 'lite' or null), playerKey, why  as
//                 buildSpectrum gives them
//       address, end        the block, from address to end - 1
//       work, workEnd, workSize   the working memory
//       data      the song data; bin: the whole block at address
//       entries   { start, play, stop, finished, event, eventCount,
//                 volumeTarget, fadeSpeed, volumeNow }: addresses
//       events    whether the event marker code is in; fade, whether the
//                 music volume and fade is in (game-extras.md section 4)
//       stack     the most stack Start, Play or Stop uses
//       slowestT  the slowest frame in T-states [C: the time model below];
//       frameT    the T-states of one frame on the target; slowest: their
//                 share; slow: above 15% of a frame (NFR-005)
//       bytes     the block's size; sizes { compact, stream }
//
//   writeGameAsm(result, options) -> the .asm text (section 4)
//     options  prefix (default 'music_'), title, t(id, values): the words
//
// The time model and the address reader (parseAddress, isPrefix) are in
// frame-time.js, loaded before this file.
//
// Loaded on first use, with the players and the Export dialog.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var formats = App.formats = App.formats || {};

  var LOWEST = 24576;            // below: the screen and the system variables (no longer a limit, 15.10.1)
  var HIGHEST = 61440;           // the highest address offered before 15.10 (no longer a limit)
  var ROM_TOP = 16384;           // below: the ROM, the only address refused (15.10.1)
  var TOP = 65536;
  var DEFAULT_ADDRESS = 32768;   // [A: the usual place for a 128K program's music]
  var PREFIX = 'music_';
  var RARE = [0xe1, 0xe2, 0xe3, 0xe4, 0xe5];

  // ---- the time a frame takes, and the address reader (frame-time.js,
  // loaded before this file)

  var MARGIN = formats.GAME_MARGIN;
  var STREAM_SLOWEST = formats.GAME_STREAM_SLOWEST.stream;
  var streamSlowest = formats.gameStreamSlowest;
  // ---- the forms

  function forTarget(song, machine) {
    if (machine === song.target.machine && song.target.clock === formats.machineClock(machine)) return song;
    var s = JSON.parse(JSON.stringify(song));
    s.target.machine = machine;
    s.target.clock = formats.machineClock(machine);
    // Its stored sounds written at the new clock (FMT-032).
    App.core.soundForm.songAtClock(s);
    // Its tempo kept (EDT-020).
    return App.core.keepTempo(s, song.target.machine);
  }
  var pageUp = function (n) { return Math.ceil(n / 256) * 256; };

  // The key of a player's game build with the optional parts asked for
  // (scripts/build-players.js: Events, then Volume, added to the player's).
  function buildKey(player, events, fade) { return player + (events ? 'Events' : '') + (fade ? 'Volume' : ''); }

  // Each form the song can be held in, without memory banks: { key (the
  // prebuilt game build it is trimmed from), build (its player trimmed to
  // the song, EXP-011), form, data, size (the block), slowestT }.
  // how: { apart (the song kept apart: SONG_ADDR, 15.10.2), noLayouts (no
  // layout item), any (a player that plays any song: every part, every
  // layout, for "Player only, Any song"), work (the working memory's
  // address, where chosen: the search lays it out there) }. Song data exported on its own
  // may use the layout items: the data is marked with its layout, and every
  // larger player reads it (compact-player-spec.md 15.11).
  function* formsSteps(s, played, machine, address, fade, how) {
    var h = how || {};
    var players = App.players;
    // The players, from the player list by the form each reads.
    var compactPlayer = players.forForm('spectrum', 'compact');
    var streamPlayer = players.forForm('spectrum', 'stream');
    var out = [];
    // XAY 1.5's items where they make the song smaller (formats.bestCompact).
    // A working-memory address chosen is where the search lays it out
    // (15.10.3: the layout, and so its size, depends on the address);
    // left empty, at a multiple of 256.
    var bo = { target: machine, game: true, volume: fade, songApart: !!h.apart, noLayouts: !!h.noLayouts, fileFirst: !!h.fileFirst };
    // Sound effects (compact-player-spec.md 16): the bank and the lists go
    // with the song data; only the compact player plays them.
    if (h.effects) bo.effects = h.effects;
    // A player kept in read-only memory: no state held in its own code.
    if (h.romSafe) bo.selfState = false;
    if (h.work !== null && h.work !== undefined) bo.work = h.work;
    // The song as played here is handed on: the search plays it no more.
    bo.played = { song: s, result: played };
    var best = yield* formats.bestCompactSteps(s, bo);
    var compact = best.ok ? best.built : best;
    if (compact.ok) {
      var lite = !compact.report.effects.some(function (e) { return RARE.indexOf(e) !== -1; });
      var events = compact.report.events > 0;
      var key = buildKey(lite ? compactPlayer.lite : compactPlayer.whole, events, fade);
      var cb = best.player;
      if (h.any) {
        cb = formats.buildPlayer(compactPlayer.id, { game: true, events: true, volume: fade, effects: !!h.effects, switches: formats.COMPACT_ANY_PARTS.slice() });
        cb.form = {};
        key = buildKey(compactPlayer.whole, true, fade);
        lite = false;
      }
      var slowestT = yield* formats.gameSlowestSteps(cb, compact.data, compact.frames.length);
      out.push({ key: key, build: cb, items: h.any ? [] : best.items, form: 'compact', player: lite ? 'lite' : 'full', data: compact.data, report: compact.report,
        size: cb.size + (h.apart ? 0 : compact.data.length), slowestT: slowestT });
    }
    yield;
    var streamEvents = played.events.length > 0;
    var streamKey = buildKey(streamPlayer.whole, streamEvents, fade);
    var sp = players.game[streamKey];
    var room = TOP - address - sp.size - 6;
    if (room > 0 && !h.effects) {
      try {
        var packed = formats.packStream(played.frames, { loopFrame: played.loopFrame, loops: !played.playsOnce, segmentLimit: room, events: played.events });
        var data = formats.streamBytes(packed);
        var sw = h.any ? ['SONG_ADDR'] : formats.streamSwitches({ repeats: packed.repeats, banked: false, game: true });
        if (h.apart && sw.indexOf('SONG_ADDR') === -1) sw.push('SONG_ADDR');
        var sb = formats.buildPlayer(streamPlayer.id, { game: true, events: h.any || streamEvents, volume: fade, switches: sw });
        // Repeated runs need a part of the player: kept only where the
        // player and the data together take less memory (EXP-008).
        if (packed.repeats && !h.any) {
          var packed0 = null;
          try {
            packed0 = formats.packStream(played.frames, { loopFrame: played.loopFrame, loops: !played.playsOnce, segmentLimit: room, events: played.events, repeats: false });
          } catch (e0) {
            if (!(e0 instanceof RangeError)) throw e0;  // without them it does not fit here
          }
          var sw0 = formats.streamSwitches({ repeats: 0, banked: false, game: true });
          if (h.apart && sw0.indexOf('SONG_ADDR') === -1) sw0.push('SONG_ADDR');
          var sb0 = formats.buildPlayer(streamPlayer.id, { game: true, events: streamEvents, volume: fade, switches: sw0 });
          var data0 = packed0 ? formats.streamBytes(packed0) : null;
          if (data0 && sb0.size + data0.length + sb0.workSize < sb.size + data.length + sb.workSize) { packed = packed0; data = data0; sb = sb0; }
        }
        out.push({ key: streamKey, build: sb, form: 'stream', player: null, data: data,
          report: { bytes: data.length, segments: 1, repeats: packed.repeats, banked: false },
          size: sb.size + (h.apart ? 0 : data.length), slowestT: streamSlowest(streamKey) + (h.apart ? 10 : 0) });
      } catch (e) {
        if (!(e instanceof RangeError)) throw e;      // too big for one block here
      }
    }
    return { list: out, compact: compact };
  }

  // Where a form goes: { ok, work, workEnd } or { ok: false, why }. With
  // the song apart (songAt), its data must not overlap the block or the
  // working memory, nor run past 65,535 (15.10.1).
  var overlaps = function (a0, a1, b0, b1) { return a0 < b1 && b0 < a1; };
  function place(f, address, work, songAt) {
    var p = f.build;
    var end = address + f.size;
    if (end > TOP) return { ok: false, why: 'past-end' };
    // The working memory at any byte (15.10.3). The stream player's is the
    // same at every address; the compact player's layout is worked out for
    // the address, so its size depends on it. Left empty, it goes where
    // the memory used ends lowest: from the first byte its layout uses
    // after the song.
    var lay = p.name === 'compact' ? function (n) { return formats.compactLayout(p.switches.concat(p.parts), n); } : null;
    var after = function (n) { return lay ? lay(n).from : n; };
    var sizeAt = function (n) { return lay ? lay(n).size : p.workSize; };
    var w = work === null || work === undefined ? after(end) : work;
    // The song apart may lie where the working memory would go: then after it.
    if ((work === null || work === undefined) && songAt !== null && songAt !== undefined && overlaps(w, w + sizeAt(w), songAt, songAt + f.data.length)) w = after(songAt + f.data.length);
    var size = sizeAt(w);
    if (w + size > TOP) return { ok: false, why: 'past-end' };
    if (overlaps(w, w + size, address, end)) return { ok: false, why: 'overlap' };
    if (songAt !== null && songAt !== undefined) {
      if (songAt + f.data.length > TOP) return { ok: false, why: 'past-end' };
      if (overlaps(songAt, songAt + f.data.length, address, end) || overlaps(songAt, songAt + f.data.length, w, w + size)) return { ok: false, why: 'overlap' };
    }
    return { ok: true, work: w, workEnd: w + size };
  }

  // The amber warnings of 15.10.1 for the memory used: the screen, the
  // system variables, the slower memory below 32,768 on the 128K, and the
  // paged memory from 49,152. -> note ids, each once.
  var ZONES = [['screen', 16384, 23296], ['system', 23296, 23755], ['slow-memory', 16384, 32768], ['paged', 49152, 65536]];
  // Contended memory (15.10.1, 15.9.5, EXP-013): on the 128K, the memory
  // from 16,384 to 32,767 (bank 5) is held up while the screen is drawn.
  // Play is called at the frame interrupt (asm.play), so it runs first in
  // the top border, where nothing is held up: up to the machine's first
  // held-up T-state, from the machine table (14,361 on the 128K [P: World
  // of Spectrum, 128K reference]; none on the Pentagon). Past that, each
  // 4 T of the player's work may wait up to 6 T more [P: the 128K's waits
  // run 6, 5, 4, 3, 2, 1, 0, 0 T]: so the slowest frame of a block, song
  // or working memory in that memory is counted as itself up to that
  // T-state and two and a half times itself past it, an upper bound.
  function contendedFrom(machine) {
    var row = App.core.machines && App.core.machines.machine(machine);
    return row ? row.contendedFrom : null;
  }
  // The reference machine's (ENG-010), the table's first listed row.
  var CONTENTION_FREE = App.core.machines ? App.core.machines.listed()[0].contendedFrom : null;
  function contendedT(slowestT, machine, ranges) {
    var free = contendedFrom(machine);
    if (free === null) return 0;
    if (!ranges.some(function (r) { return r[1] > r[0] && overlaps(r[0], r[1], 16384, 32768); })) return 0;
    return Math.ceil(Math.max(0, slowestT - free) * 1.5);
  }
  function warningsFor(ranges) {
    var out = [];
    ZONES.forEach(function (z) {
      if (ranges.some(function (r) { return r[1] > r[0] && overlaps(r[0], r[1], z[1], z[2]); })) out.push(z[0]);
    });
    return out;
  }

  // ---- the bank build (compact-player-spec.md 15.6)

  // The player, its song and its working memory in memory bank 4 or 6 at
  // 49,152 or above, and a stub in main memory (src/players/bank-stub.asm)
  // that the game calls as it would call the player: the same entry points
  // and game bytes, each call paging the bank in with interrupts off and
  // putting back the game's own value of port #7FFD (the stub's bank_back
  // byte). Banks 4 and 6 are never held up on the 128K [P], so only the
  // stub's place counts for contended memory.
  var BANKS = [4, 6];
  var BANK_FROM = 49152;
  var BANK_BACK = 0x10;          // [A: bank 0, the normal screen, the 48K BASIC ROM: the paging a program started from BASIC has]
  // The stub's T-states on each call, by the parts it copies: the path
  // through it with interrupts off at the call (ret po taken), counted from
  // its instructions and checked in the test-only Z80 core. The interrupt
  // state is read twice, as the players read it: JP PE not taken (10) and
  // the second LD A,I (9).
  function stubT(d) {
    var t = 125 + 29 + 13 + 10 + 12 + 10 + 11 + 10 + 9;
    if (d.VOLUME) t += 32 + 58;
    if (d.SONG_ADDR) t += 32;
    if (d.SONG_SET) t += 26;
    // Effect now and Effect channel read back after every call (16.2).
    if (d.EFFECTS) t += 32;
    t += d.EVENTS ? 58 : 26;
    return t;
  }
  function stubDefines(r, stubAt, bank, back) {
    var p = r.playerBuild;
    var d = { ORIGIN: stubAt, PLAYER: r.address, BANK: bank, BACK: back };
    // The one complete player (EXP-044): the music volume, the song
    // address, the song number and the Effect entry always in, at the
    // places the stub copies (6.1); its labels are addresses.
    if (r.form === 'mixed') {
      var at = function (n) { return p.labels[n] - r.address; };
      if (at('volume_target') !== 12 || at('song_address') !== 15 || at('song_number') !== 17 || at('game_effect') !== 18 || at('effect_now') !== 21) {
        throw new Error('the complete player\'s game bytes are not where the stub copies them');
      }
      if (r.events) d.EVENTS = true;
      d.VOLUME = true;
      d.SONG_ADDR = true;
      d.SONG = r.songAddress !== null ? r.songAddress : r.address + p.size;
      d.SONG_SET = true;
      d.EFFECTS = true;
      // Its Effect takes the shift in B too (spec 12).
      d.PITCH = true;
      return d;
    }
    if (r.events) d.EVENTS = true;
    if (r.fade) d.VOLUME = true;
    if (p.labels.songAddress !== undefined) {
      if (p.labels.songAddress !== 15) throw new Error('the song address is not at start + 15');
      d.SONG_ADDR = true;
      d.SONG = r.songAddress !== null ? r.songAddress : r.address + p.size;
    }
    if (p.labels.songNumber !== undefined) d.SONG_SET = true;
    // Sound effects (16.2): the Effect entry at + 18 and its two bytes.
    if (p.labels.effect !== undefined) {
      if (p.labels.effect !== 18 || !d.SONG_ADDR) throw new Error('the Effect entry is not at start + 18');
      d.EFFECTS = true;
    }
    return d;
  }
  function* bankGameSteps(song, o) {
    var bank = o.bank;
    if (BANKS.indexOf(bank) === -1) return { ok: false, id: 'bank-which', values: {} };
    var stubAt = o.stubAddress === undefined || o.stubAddress === null ? DEFAULT_ADDRESS : o.stubAddress;
    if (!Number.isInteger(stubAt) || stubAt < ROM_TOP) return { ok: false, id: 'export.game.rom', values: {} };
    var address = o.address === undefined || o.address === null ? BANK_FROM : o.address;
    var work = o.work === undefined ? null : o.work;
    if (!Number.isInteger(address) || address < BANK_FROM || (work !== null && (!Number.isInteger(work) || work < BANK_FROM))) {
      return { ok: false, id: 'bank-range', values: {} };
    }
    var r = yield* buildGameSteps(song, Object.assign({}, o, { bank: null, address: address }));
    if (!r.ok || r.what === 'data') return r;
    var back = o.bankBack === undefined || o.bankBack === null ? BANK_BACK : o.bankBack;
    var d = stubDefines(r, stubAt, bank, back);
    var made = formats.z80asm.assemble(App.players.sources.bankStub, { defines: d });
    var size = made.labels.stub_end - stubAt;
    if (stubAt + size > BANK_FROM) return { ok: false, id: 'bank-stub-range', values: {} };
    var stub = made.bytes.slice(0, size);
    var songRange = r.apart && r.what !== 'player' && r.songAddress < BANK_FROM ? [[r.songAddress, r.songAddress + r.data.length]] : [];
    if (songRange.length && overlaps(stubAt, stubAt + size, songRange[0][0], songRange[0][1])) return { ok: false, id: 'export.game.overlap', values: {} };
    var ranges = [[stubAt, stubAt + size]].concat(songRange);
    var t = stubT(d);
    var waits = contendedT(r.slowestT - r.contendedT + t, r.target, ranges);
    var slowestT = r.slowestT - r.contendedT + t + waits;
    var L = made.labels;
    return Object.assign(r, {
      bank: bank,
      bankBack: back,
      // The block in the bank, and the stub the game calls.
      stub: { address: stubAt, bytes: stub, size: size, t: t, bankBack: L.bank_back, defines: d },
      entries: { start: stubAt, play: stubAt + 3, stop: stubAt + 6, finished: stubAt + 9, event: stubAt + 10,
        eventCount: stubAt + 11, volumeTarget: stubAt + 12, fadeSpeed: stubAt + 13, volumeNow: stubAt + 14,
        songAddress: d.SONG_ADDR ? L.song_address : undefined, songNumber: d.SONG_SET ? L.song_number : undefined, bankBack: L.bank_back,
        effect: d.EFFECTS ? L.effect : null, effectNow: d.EFFECTS ? L.effect_now : null, effectChannel: d.EFFECTS ? L.effect_channel : null },
      warnings: warningsFor(ranges),
      // The stub keeps the interrupt state and its own return on the
      // stack while the player runs: four bytes more than the player
      // called directly [M: tests/players/bank-asm.test.js].
      stack: r.stack + 4,
      slowestT: slowestT,
      contendedT: waits,
      slowest: slowestT / r.frameT,
      slow: slowestT / r.frameT > formats.SLOW_GUIDE,
      // Main memory the bank build leaves free: the block and the working
      // memory are in the bank; only the stub is in main memory.
      mainMemory: size
    });
  }

  // The sound effects an export carries (compact-player-spec.md 16): the
  // song's effects as a bank, and its channel lists (the planner's least
  // harm a frame, 16.4) unless a channel is asked for (options.effectChannel
  // 0, 1 or 2), when every effect plays there and no lists are stored.
  // options.effects false leaves them out; options.effectForm 'runs' or
  // 'bits' takes that form of the lists (else the smaller). -> null, a refusal, or the parts
  // the compact form stores: { bank, channel, lists, count }.
  function effectsOf(s, played, o) {
    if (o.effects === false || !Array.isArray(s.effects) || !s.effects.length || !formats.effectBank) return null;
    var bank = formats.effectBank(s.effects);
    if (!bank.ok) return bank;
    var where = formats.effectListsFor(s, played, o);
    return { bank: bank.bytes, channel: where.channel, lists: where.lists, count: s.effects.length };
  }

  // Can the game build (.asm, .bin) hold this? (core/frame.js) Its
  // players write one chip, once a frame: no second chip and no writes
  // inside a frame.
  var HOLDS = Object.freeze({ chips: 1, extras: false });
  function holds(heard) { return App.core.frame.canHold(HOLDS, heard); }

  function buildGame(song, options) { return App.core.runSteps(buildGameSteps(song, options)); }
  function* buildGameSteps(song, options) {
    var o = options || {};
    if (o.bank !== undefined && o.bank !== null) return yield* bankGameSteps(song, o);
    // Every game build plays the one complete player (EXP-044); the compact
    // and stream forms below only when a test names one.
    if (!formats.referenceForm(o)) return yield* mixedGameSteps(song, o);
    var machine = o.target || song.target.machine;
    // The machines the Spectrum players serve: the live rows of the one
    // table (docs/design/machines.md).
    if (!formats.servesMachine(machine)) return formats.machineRefusal();
    var address = o.address === undefined || o.address === null ? DEFAULT_ADDRESS : o.address;
    var work = o.work === undefined ? null : o.work;
    var songAt = o.songAddress === undefined ? null : o.songAddress;
    var what = o.what || 'both';
    // Any RAM address (15.10.1): only the ROM is refused here; running past
    // 65,535 is refused when the block is placed.
    if (!Number.isInteger(address) || address < ROM_TOP) return { ok: false, id: 'export.game.rom', values: {} };
    if (address >= TOP) return { ok: false, id: 'export.game.past-end', values: {} };
    if (songAt !== null && (!Number.isInteger(songAt) || songAt < ROM_TOP)) return { ok: false, id: 'export.game.rom', values: {} };
    if (work !== null && (!Number.isInteger(work) || work < ROM_TOP)) return { ok: false, id: 'export.game.rom', values: {} };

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
    yield;
    var apart = songAt !== null || what !== 'both';
    var fx = effectsOf(s, played, o);
    if (fx && fx.ok === false) return fx;
    if (fx) yield;
    var made = yield* formsSteps(s, played, machine, address, !!o.fade, { apart: apart, any: what === 'player' && o.playerFor === 'any', fileFirst: !!o.fileFirst, work: work, romSafe: !!o.romSafe,
      effects: fx });
    // The least memory while playing: the player, the song (wherever it
    // goes) and the working memory; the file breaks a tie (EXP-008).
    var together = function (f) { return f.size + (apart ? f.data.length : 0); };
    // The working memory as it is laid out where it goes (15.10.3: the
    // compact player's size depends on the address).
    var memoryOf = function (f) {
      if (f.memory === undefined) {
        var at0 = what === 'data' ? null : place(f, address, work, songAt);
        f.memory = together(f) + (at0 && at0.ok ? at0.workEnd - at0.work : f.build.workSize);
      }
      return f.memory;
    };
    var list = made.list.slice().sort(function (a, b) { return memoryOf(a) - memoryOf(b) || together(a) - together(b); });
    // Quickest: by the slowest frame, so the stream player first, then
    // the quickest that fits (section 9).
    if (o.player === 'quickest') list.sort(function (a, b) { return a.slowestT - b.slowestT || a.size - b.size; });
    // A form asked for (the user's choice, import-export.md 3.1): only that
    // form; if it cannot hold the song here, the export says why and names
    // the nearest form that can, never swapping it silently.
    if (o.form) {
      var others = list.filter(function (f) { return f.form !== o.form; });
      list = list.filter(function (f) { return f.form === o.form; });
      var fits = function (f) { return what === 'data' || place(f, address, work, songAt).ok; };
      if (!list.some(fits) && others.some(fits)) {
        var c0 = made.compact;
        var whyNot = o.form === 'compact' && !c0.ok ? c0.reasonId : 'too-big';
        return { ok: false, id: 'export.form-cannot', error: 'The ' + o.form + ' form cannot hold this song.',
          values: { form: o.form, nearest: others.filter(fits)[0].form, reason: whyNot, detail: o.form === 'compact' && !c0.ok && c0.reasonValues ? c0.reasonValues : {} } };
      }
    }
    // "Player only, Any song": the compact player with every part, which
    // plays the data of any song held in the compact form.
    if (what === 'player' && o.playerFor === 'any') list = list.filter(function (f) { return f.form === 'compact'; });
    var chosen = null;
    var spot = null;
    var first = null;
    for (var i = 0; i < list.length && !chosen; i++) {
      var at = what === 'data' ? { ok: true, work: null, workEnd: null } : place(list[i], address, work, songAt);
      if (!first) first = at;
      if (at.ok) { chosen = list[i]; spot = at; }
    }
    if (!chosen) {
      var smallest = list[0];
      if (first && first.why === 'overlap') return { ok: false, id: 'export.game.overlap', values: {} };
      if (first && first.why === 'work-help') return { ok: false, id: 'export.game.work-help', values: {} };
      var need = smallest ? smallest.size + smallest.build.workSize : null;
      // It would fit lower down: say so; else it is too big for one block.
      if (need !== null && pageUp(ROM_TOP + smallest.size) + smallest.build.workSize <= TOP && work === null) {
        return { ok: false, id: 'export.game.past-end', values: {} };
      }
      return { ok: false, id: 'export.game-too-big', values: { n: need === null ? 0 : need, max: TOP - address } };
    }

    // The chosen player assembled where it goes.
    var b0 = chosen.build;
    var effectsIn = b0.parts.indexOf('EFFECTS') !== -1;
    var p = formats.buildPlayer(b0.name, { game: true, events: b0.parts.indexOf('EVENTS') !== -1, volume: b0.parts.indexOf('VOLUME') !== -1,
      effects: effectsIn, switches: b0.switches, origin: address, work: spot.work === null ? 0xc000 : spot.work });
    // What the effects take (16.6): the bank, the lists and the header's
    // bytes in the data, and the code, against the same player without it
    // (and without the song address, where only the effects asked for it).
    var effects = null;
    if (effectsIn) {
      var keepAddr = apart || b0.switches.indexOf('LAYOUTS') !== -1;
      var without = formats.buildPlayer(b0.name, { game: true, events: b0.parts.indexOf('EVENTS') !== -1, volume: b0.parts.indexOf('VOLUME') !== -1,
        switches: b0.switches.filter(function (n) { return n !== 'EFF_RUNS' && n !== 'EFF_BITS' && (n !== 'SONG_ADDR' || keepAddr); }),
        origin: address, work: spot.work === null ? 0xc000 : spot.work });
      var sz = chosen.report.parts;
      effects = { count: fx.count, channel: fx.lists ? null : fx.channel, lists: fx.lists ? (fx.lists.bits ? 'bits' : 'runs') : null,
        bankBytes: sz.effectBank, listBytes: sz.effectLists, headerBytes: sz.effectHeader, codeBytes: p.size - without.size };
    }
    p.form = b0.form;
    var bin = new Uint8Array(chosen.size);
    bin.set(p.bytes, 0);
    if (!apart) bin.set(chosen.data, p.size);
    // The song address at start + 15 (15.10.2): where the song is put, or
    // straight after the player.
    var songHere = songAt !== null ? songAt : address + p.size;
    if (apart && p.labels.songAddress !== undefined) { bin[p.labels.songAddress] = songHere & 0xff; bin[p.labels.songAddress + 1] = songHere >> 8; }
    var ranges = what === 'data' ? [[songHere, songHere + chosen.data.length]]
      : [[address, address + chosen.size], [spot.work, spot.workEnd]].concat(apart && what !== 'player' ? [[songHere, songHere + chosen.data.length]] : []);
    var whole = App.players.game[buildKey(p.name === 'stream' ? 'stream' : 'compact', p.parts.indexOf('EVENTS') !== -1, p.parts.indexOf('VOLUME') !== -1)];
    var frameT = App.core.machines.machine(machine).frameT;
    var waits = contendedT(chosen.slowestT, machine, ranges);
    var compact = made.compact;
    var sizes = { compact: null, stream: null };
    var memory = { compact: null, stream: null };
    made.list.forEach(function (f) { sizes[f.form] = together(f); memory[f.form] = memoryOf(f); });
    var why = o.form ? 'asked'
      // The stream player is the quickest (section 6); any other is a fallback.
      : o.player === 'quickest' ? (chosen.form === 'stream' ? 'asked' : 'quickest-fallback')
        : chosen.form === 'compact' ? 'smaller'
        : !compact.ok ? 'compact-cannot' : memory.compact !== null && memory.compact >= memory.stream ? 'smaller' : 'compact-too-big';
    return {
      ok: true,
      target: machine,
      // Frames where two channels have a buzz move (19.3: the exporter warns).
      buzzMovesShared: played.buzzMovesShared || 0,
      rate: App.core.rateOf(s),
      clock: s.target.clock,
      form: chosen.form,
      player: chosen.player,
      playerKey: chosen.key,
      // The player in the block, trimmed to the song (EXP-011), and how many
      // bytes smaller it is than the whole player with the same parts.
      playerBuild: p,
      trimmed: whole.size - p.size,
      why: why,
      // The memory each form takes while playing: the order they are chosen in.
      memory: memory,
      compactReasonId: compact.ok ? null : compact.reasonId,
      compactReasonValues: compact.ok ? null : compact.reasonValues,
      address: address,
      end: address + chosen.size,
      // The song apart (15.10.2), player only and song data only (game-export.md 2).
      what: what,
      apart: apart,
      items: chosen.items || [],
      // What the true tempo costs in the data, the #ED code counted (17.2.5).
      tempoCost: chosen.form === 'compact' && chosen.report && chosen.report.tempoCost > 0 ? chosen.report.tempoCost : 0,
      songAddress: apart ? songHere : null,
      songBin: apart ? chosen.data : null,
      warnings: warningsFor(ranges),
      // The scratch bytes lent to the game (15.9.4), in the working memory.
      scratch: p.labels.scratch !== undefined ? { from: p.labels.scratch, to: p.labels.scratch + p.labels.scratchSize - 1, size: p.labels.scratchSize } : null,
      work: spot.work,
      workEnd: spot.workEnd,
      workSize: p.workSize,
      data: chosen.data,
      bin: bin,
      entries: { start: address, play: address + 3, stop: address + 6, finished: address + 9, event: address + 10,
        eventCount: address + 11, volumeTarget: address + 12, fadeSpeed: address + 13, volumeNow: address + 14,
        effect: effectsIn ? address + p.labels.effect : null, effectNow: effectsIn ? address + p.labels.effectNow : null,
        effectChannel: effectsIn ? address + p.labels.effectChannel : null },
      events: p.parts.indexOf('EVENTS') !== -1,
      fade: p.parts.indexOf('VOLUME') !== -1,
      // Sound effects (16.2, 16.6): what they take, or null.
      effects: effects,
      stack: p.stack,
      slowestT: chosen.slowestT + waits,
      // The waits counted for contended memory (0 where none is used, or
      // where the slowest frame ends before the screen starts).
      contendedT: waits,
      frameT: frameT,
      slowest: (chosen.slowestT + waits) / frameT,
      slow: (chosen.slowestT + waits) / frameT > formats.SLOW_GUIDE,
      bytes: chosen.size,
      sizes: sizes,
      report: chosen.report
    };
  }

  // ---- the mixed form's game build (mixed-player-spec.md 6.1, 7, 8, 14)

  // The mixed player's game build (src/formats/mixed.js, loaded with the
  // tests only: no export picks it, no switch shows): the block of 6.1 at
  // the address, the song after the player or apart at its own address
  // (the song address at start + 15, read by Start), the working memory at
  // any byte (left empty, straight after the block, or after the song
  // where that lies there). The one complete player (EXP-044): events, the
  // music volume and fade and game effects always there; o.fade (a game
  // that moves the music volume) judges each way by the fade's bound (14).
  // The song is its description, then with effects the channel list, then
  // its data, then the effect bank (12). what 'player' (Player only): the
  // player alone, the song address where the song will be (o.songAddress,
  // else straight after the player); its working memory the song's, or
  // with playerFor 'any' the most any song takes. what 'data' (Song data
  // only): the song alone, timed where it will sit. The same result as the
  // other forms', so the .asm and the binary go through the same writers.
  function* mixedGameSteps(song, o) {
    if (!formats.buildMixed) throw new Error('The mixed form needs src/formats/mixed.js.');
    var machine = o.target || song.target.machine;
    if (!formats.servesMachine(machine)) return formats.machineRefusal();
    var address = o.address === undefined || o.address === null ? DEFAULT_ADDRESS : o.address;
    var work = o.work === undefined ? null : o.work;
    var songAt = o.songAddress === undefined ? null : o.songAddress;
    var what = o.what || 'both';
    if (!Number.isInteger(address) || address < ROM_TOP) return { ok: false, id: 'export.game.rom', values: {} };
    if (address >= TOP) return { ok: false, id: 'export.game.past-end', values: {} };
    if (songAt !== null && (!Number.isInteger(songAt) || songAt < ROM_TOP)) return { ok: false, id: 'export.game.rom', values: {} };
    if (work !== null && (!Number.isInteger(work) || work < ROM_TOP)) return { ok: false, id: 'export.game.rom', values: {} };
    var s = forTarget(song, machine);
    var played;
    try {
      played = App.core.sequenceSong(s);
    } catch (e) {
      return { ok: false, id: 'export.spectrum.cannot', error: String(e.message || e) };
    }
    var held = holds(played);
    if (!held.ok) return held;
    // Game effects (12): the song's own effects and the song instruments
    // asked for (o.instruments), o.pitch those of changeable pitch.
    var effects = o.effects !== false && ((Array.isArray(s.effects) && s.effects.length > 0) || (Array.isArray(o.instruments) && o.instruments.length > 0));
    yield;
    var apart = songAt !== null || what !== 'both';
    var alone = what === 'player';
    var dataOnly = what === 'data';
    // Where a way of these sizes goes ({ player, data, work }): the block
    // at the address, the working memory where chosen, else straight after
    // the block (or after the song apart where that lies there), the song
    // apart at its own address. One rule for the choice and the result.
    var placeOf = function (z) {
      var end = address + z.player + (apart ? 0 : z.data);
      var w = work;
      var songHere = songAt !== null ? songAt : address + z.player;
      if (w === null) {
        w = end;
        if (apart && !alone && overlaps(w, w + z.work, songHere, songHere + z.data)) w = songHere + z.data;
      }
      if (dataOnly) return { end: end, work: w, songHere: songHere, ranges: [[songHere, songHere + z.data]] };
      return { end: end, work: w, songHere: songHere, ranges: [[address, end], [w, w + z.work]].concat(apart && !alone ? [[songHere, songHere + z.data]] : []) };
    };
    // Made at the usual place to learn the sizes (the time and the size do
    // not depend on the place), then assembled where it goes. Each way is
    // judged by its slowest frame with the contended waits where it goes,
    // against the game build's limit (14 point 4, NFR-005).
    // Timed where the song will sit (a near call's low byte may borrow); a
    // player that cannot fit below the top of memory is past the end.
    var timeAt;
    try {
      timeAt = songAt !== null ? songAt : formats.mixedSongAt(address);
    } catch {
      return { ok: false, id: 'export.game.past-end', values: {} };
    }
    // A song too big for one block (game-export.md section 5, help text
    // S.5) is refused with the bytes it needs and the bytes free: data
    // past 64 KB counts the player and the data (its working memory is not
    // known then, so the count is the least it needs).
    var tooBig = function (n) { return { ok: false, id: 'export.game-too-big', values: { n: n, max: TOP - address } }; };
    var made;
    try {
      made = yield* formats.buildMixedSteps(s, { target: machine, played: { song: s, result: played }, origin: DEFAULT_ADDRESS, work: 0xc000, events: true, fade: !!o.fade, songHere: timeAt, steady: !!o.steady,
        effects: effects, instruments: o.instruments, pitch: o.pitch,
        slow: formats.SLOW_GUIDE, contended: function (t, z) { return contendedT(t, machine, placeOf(z).ranges); } });
    } catch (e) {
      if (!(e instanceof RangeError) || e.bytes === undefined) throw e;
      return tooBig(formats.mixedSongAt(address) - address + e.bytes);
    }
    if (!made.ok) return made;
    yield;
    var data = made.player.song;
    // Player only, Any song: the working memory the deepest song takes.
    var workSize = alone && o.playerFor === 'any' ? formats.mixedWorkMost() : made.player.workSize;
    var at = placeOf({ player: made.player.size, data: data.length, work: workSize });
    var size = at.end - address;
    var end = at.end;
    // Past the top of memory, the song in the block: past the end here
    // where the block and its working memory would fit from the lowest
    // address, else too big for one block (as the compact player's refusal).
    var need = at.end - address + (dataOnly ? 0 : workSize);
    if (!apart && (end > TOP || (!dataOnly && at.work + workSize > TOP)) && !(ROM_TOP + need <= TOP && work === null)) return tooBig(need);
    if (end > TOP) return { ok: false, id: 'export.game.past-end', values: {} };
    var w = at.work;
    var songHere = at.songHere;
    if (!dataOnly) {
      if (w + workSize > TOP) return { ok: false, id: 'export.game.past-end', values: {} };
      if (overlaps(w, w + workSize, address, end)) return { ok: false, id: 'export.game.overlap', values: {} };
    }
    if (apart && !alone) {
      if (songHere + data.length > TOP) return { ok: false, id: 'export.game.past-end', values: {} };
      if (!dataOnly && (overlaps(songHere, songHere + data.length, address, end) || overlaps(songHere, songHere + data.length, w, w + workSize))) return { ok: false, id: 'export.game.overlap', values: {} };
    }
    var pb = formats.mixedPlayer(made.packed, { origin: address, work: w, songAt: apart ? songHere : null, effects: made.effects, steady: !!o.steady });
    if (pb.song.length !== data.length || pb.song.some(function (x, i) { return x !== data[i]; })) throw new Error('the song moved with the place');
    var bin = dataOnly ? data : new Uint8Array(size);
    if (!dataOnly) bin.set(pb.bytes, 0);
    if (!apart) bin.set(data, pb.size);
    var ranges = at.ranges;
    var frameT = App.core.machines.machine(machine).frameT;
    // Contended memory (14 point 4): the model's figure is uncontended; the
    // bound counts each T past the first held-up T as up to 2.5 times itself
    // (the figure the way was chosen by).
    var waits = made.contendedT;
    if (waits !== contendedT(made.slowest, machine, ranges)) throw new Error('the contended waits moved after the choice');
    var memory = (dataOnly ? 0 : pb.size + workSize) + (alone ? 0 : data.length);
    var events = !!made.packed.events;
    var fade = true;
    // The effects (16.6's figures for this form): the bank and the list in
    // the song, the description's 11 bytes more; the code always in.
    var fx = made.effects;
    var fxList = fx ? formats.mixedEffectListOf(fx) : null;
    var effectsOut = fx ? { count: fx.bank.count, channel: fx.lists ? null : fx.channel, lists: fx.lists ? (fx.lists.bits ? 'bits' : 'runs') : null,
      bankBytes: fx.bank.bytes.length, listBytes: fxList.bytes.length, headerBytes: 11, codeBytes: 0,
      ranges: made.ranges, list: made.effectList.map(function (e) { return e.id; }) } : null;
    return {
      ok: true, target: machine, buzzMovesShared: played.buzzMovesShared || 0, rate: App.core.rateOf(s), clock: s.target.clock,
      form: 'mixed', player: null, playerKey: null,
      playerBuild: { name: 'mixed', game: true, bytes: pb.bytes, size: pb.size, origin: address, labels: pb.labels, defines: pb.defines, work: w, workSize: workSize,
        switches: [], parts: [].concat(events ? ['EVENTS'] : [], fade ? ['VOLUME'] : [], fx ? ['EFFECTS'] : [], apart ? ['SONG_ADDR'] : []), stack: pb.stack, form: {} },
      trimmed: 0, why: 'asked',
      memory: { compact: null, stream: null, mixed: memory },
      compactReasonId: null, compactReasonValues: null,
      address: address, end: end, what: what, apart: apart, items: [], tempoCost: 0,
      songAddress: apart ? songHere : null, songBin: apart && !alone ? data : null,
      warnings: warningsFor(ranges),
      scratch: { from: pb.scratch.from, to: pb.scratch.from + pb.scratch.size - 1, size: pb.scratch.size },
      work: w, workEnd: w + workSize, workSize: workSize,
      data: data, bin: bin,
      entries: { start: address, play: address + 3, stop: address + 6, finished: address + 9, event: address + 10,
        eventCount: address + 11, volumeTarget: address + 12, fadeSpeed: address + 13, volumeNow: address + 14,
        songAddress: apart ? pb.songAddress : null, effect: fx ? pb.effect : null, effectNow: fx ? pb.effectNow : null, effectChannel: fx ? pb.effectChannel : null },
      events: events, fade: fade, effects: effectsOut,
      stack: pb.stack,
      slowestT: made.slowest + waits, contendedT: waits, frameT: frameT,
      slowest: (made.slowest + waits) / frameT, slow: (made.slowest + waits) / frameT > formats.SLOW_GUIDE,
      bytes: size,
      sizes: { compact: null, stream: null, mixed: size },
      report: { bytes: data.length },
      // The song as it is stored (Song data only gives it as the data).
      mixed: { notePart: made.notePart, table12: made.table12, form6: made.form6, across: made.across, typical: made.typical, packed: made.packed,
        frames: made.frames, loopFrame: made.loopFrame, loops: made.loops, events: made.events, effects: made.effects }
    };
  }

  // One game build at a time, paced (UIX-023: the page never waits for the
  // whole search). The run in hand is known by its song (as text) and its
  // options.
  var pacedRun = null;
  function buildGamePaced(song, options, how) {
    var h = how || {};
    var key = JSON.stringify([song, options || {}]);
    if (pacedRun && pacedRun.key === key) return pacedRun.promise;
    if (pacedRun) pacedRun.dropped = true;
    var A = App.analysis;
    var run = { key: key, dropped: false, promise: null };
    pacedRun = run;
    run.promise = A.runPaced(buildGameSteps(song, options), { stop: function () { return run.dropped || !!(h.stop && h.stop()); } }).then(function (r) {
      if (pacedRun === run) pacedRun = null;
      return r === A.STOPPED ? null : r;
    }, function (e) {
      if (pacedRun === run) pacedRun = null;
      throw e;
    });
    return run.promise;
  }

  // ---- the .asm text (section 4)

  // The header comment: what a user needs, in plain words, and nothing else
  // (EXP-004: no product name, credit, licence text, date or link).
  // The string id of a machine's name, from the machine table: its own, or
  // that of the machine it plays as.
  function machineName(id) {
    var row = App.core.machines.machine(id);
    var as = row && row.as ? App.core.machines.machine(row.as) : null;
    return (row && row.exportName) || (as && as.exportName) || App.core.machines.listed()[0].exportName;
  }

  function writeGameAsm(r, options) {
    var o = options || {};
    var t = o.t;
    var prefix = o.prefix || PREFIX;
    var label = function (n) { return prefix + n; };
    var percent = (Math.ceil(r.slowest * 1000) / 10).toFixed(1);
    // The bank build's block (15.6): where it loads; the game calls it
    // only through the part in main memory, whose header has the rest.
    if (o.bankPart) {
      return asmBody(r, prefix, [
        t('asm.song', { song: o.title || '' }),
        t('asm.machine', { machine: t(machineName(r.target)), rate: r.rate.toFixed(2), clock: r.clock }),
        t('bank.load', { bank: r.bank, address: r.address }),
        t('asm.work', { n: r.workSize, label: label('work') }),
        t('asm.size', { n: r.bytes })], t);
    }
    var head = [
      t('asm.song', { song: o.title || '' }),
      t('asm.machine', { machine: t(machineName(r.target)), rate: r.rate.toFixed(2), clock: r.clock }),
      t('asm.start', { label: label('start') }),
      t('asm.play', { label: label('play') }),
      t('asm.stop', { label: label('stop') }),
      t('asm.finished', { label: label('finished') })
    ];
    // The five bytes after the finished flag (game-extras.md section 1),
    // described for the parts that are in.
    if (r.events) head.push(t('asm.event', { label: label('event') }), t('asm.event-count', { label: label('event_count') }));
    if (r.fade) {
      head.push(t('asm.volume-target', { label: label('volume_target') }), t('asm.fade-speed', { label: label('fade_speed') }),
        t('asm.volume-now', { label: label('volume_now') }));
    }
    // Sound effects (compact-player-spec.md 16.2; stand-in words).
    if (r.effects) {
      head.push(t('effects.asm-effect', { label: label('effect') }), t('effects.asm-now', { label: label('effect_now') }),
        t('effects.asm-channel', { label: label('effect_channel') }));
    }
    // The player alone lists its parts by their names (game-export.md 2,
    // help text AK), so data can be matched to it.
    if (r.what === 'player' && playerParts(r).length) head.push(t('export.player-parts', { groups: partWords(playerParts(r), t) }));
    head.push(
      t('asm.registers', { n: r.stack }),
      t('asm.work', { n: r.workSize, label: label('work') }),
      t('asm.size', { n: r.bytes }),
      t('asm.slowest', { p: percent }));
    return asmBody(r, prefix, head, t);
  }
  // The header, the working memory's EQU, the player and (unless apart) the song.
  function asmBody(r, prefix, head, t) {
    var label = function (n) { return prefix + n; };
    var lines = head.map(function (h) { return '; ' + h; });
    lines.push('');
    // The compact player's layout holds at any address with the same low
    // byte; the stream player's at any address (15.10.3).
    // The machine it is made for (FMT-043): 0 the 128K, 1 the Pentagon
    // (formats.machineMark), for the game's own source to check. It sits above
    // the working-memory comment, so the comment labels the work EQU below it.
    var mark = formats.machineMark(r.target);
    if (mark.n !== null) lines.push(label('machine') + ' EQU ' + mark.n);
    lines.push('; ' + t(r.form === 'compact' ? 'work-same-low-byte' : 'asm.work-change'));
    lines.push(label('work') + ' EQU ' + r.work);
    // The scratch bytes (15.9.4): the game may use them between Play calls.
    if (r.scratch) {
      lines.push(label('scratch') + ' EQU ' + label('work') + '+' + (r.scratch.from - r.work));
      lines.push(label('scratch_size') + ' EQU ' + r.scratch.size);
    }
    // The mixed player's song apart (6.1): its address one EQU, which the
    // block's song address holds, as the binary does.
    var songEqu = r.form === 'mixed' && r.apart;
    if (songEqu) lines.push(label('song') + ' EQU ' + r.songAddress);
    lines.push('');
    formats.playerAsmText(r.playerBuild).split('\n').forEach(function (l) { if (!(songEqu && l === '@song:')) lines.push(l.replace(/@/g, prefix)); });
    // The song apart (15.10.2) is a file of its own: no data here.
    if (!r.apart) dataLines(r.data).forEach(function (l) { lines.push(l); });
    return lines.join('\n') + '\n';
  }
  function dataLines(d) {
    var out = [];
    for (var i = 0; i < d.length; i += 16) out.push('        DEFB ' + Array.prototype.slice.call(d, i, i + 16).join(', '));
    return out;
  }
  // The bank build's part for main memory (15.6, help text AO): the stub
  // the game calls, in the game's words: its entry points and bytes, the
  // stack, bank_back, and where the block in the bank is. Its labels have
  // the prefix; the block's have the prefix and "bank4_" or "bank6_", so
  // both parts can be assembled in one project.
  function writeBankAsm(r, options) {
    var o = options || {};
    var t = o.t;
    var prefix = o.prefix || PREFIX;
    var label = function (n) { return prefix + n; };
    var percent = (Math.ceil(r.slowest * 1000) / 10).toFixed(1);
    var head = [
      t('asm.song', { song: o.title || '' }),
      t('asm.machine', { machine: t(machineName(r.target)), rate: r.rate.toFixed(2), clock: r.clock }),
      t('asm.start', { label: label('start') }),
      t('asm.play', { label: label('play') }),
      t('asm.stop', { label: label('stop') }),
      t('asm.finished', { label: label('finished') })
    ];
    if (r.events) head.push(t('asm.event', { label: label('event') }), t('asm.event-count', { label: label('event_count') }));
    if (r.fade) {
      head.push(t('asm.volume-target', { label: label('volume_target') }), t('asm.fade-speed', { label: label('fade_speed') }),
        t('asm.volume-now', { label: label('volume_now') }));
    }
    head.push(
      t('asm.registers', { n: r.stack }));
    // Sound effects (compact-player-spec.md 16.2; stand-in words).
    if (r.effects) {
      head.push(t('effects.asm-effect', { label: label('effect') }), t('effects.asm-now', { label: label('effect_now') }),
        t('effects.asm-channel', { label: label('effect_channel') }));
    }
    head.push(
      t('asm.bank-stack'),
      t('asm.bank-back'),
      t('bank.part', { bank: r.bank, from: r.address, to: r.workEnd - 1 }),
      t('bank.size', { n: r.stub.size }),
      t('asm.slowest', { p: percent }));
    var lines = head.map(function (h) { return '; ' + h; });
    lines.push('');
    lines.push('; ' + t('bank.player'));
    lines.push(label('player') + ' EQU ' + r.address);
    lines.push('');
    var text = formats.z80asm.portable(App.players.sources.bankStub, { defines: r.stub.defines, external: { PLAYER: 'player' } });
    text.forEach(function (l) { lines.push(l.replace(/@/g, prefix)); });
    return lines.join('\n') + '\n';
  }

  // Song data only (game-export.md section 2): one label, then the bytes,
  // which work at any address.
  function writeSongAsm(r, options) {
    var o = options || {};
    var prefix = o.prefix || PREFIX;
    var lines = ['; ' + o.t('asm.song', { song: o.title || '' }), '; ' + o.t('export.game.data-only', { n: r.data.length }),
      '; ' + o.t('export.needs', { features: partWords(needsOf(r), o.t) }), '', prefix + 'song:'];
    return lines.concat(dataLines(r.data)).join('\n') + '\n';
  }

  // The .asm export, with its binary when asked (FMT-006): -> { ok: true,
  // asm, bin (or null), notes, game } or a refusal from buildGame.
  // options: target, address, work, player, fade, prefix, binary (default true),
  // title (for the header), t (the words). The notes are what the ready
  // check says (help text S.3 and S.5): the size, the two address ranges,
  // the entry points, the form and why, the slowest frame and, above 15%,
  // the warning.
  function exportGame(song, options) {
    var o = options || {};
    var r = buildGame(song, o);
    if (!r.ok) return r;
    var prefix = o.prefix || PREFIX;
    if (r.what === 'data') return dataOnly(r, o, prefix);
    var text = r.bank ? writeBankAsm(r, { prefix: prefix, title: o.title, t: o.t }) : writeGameAsm(r, { prefix: prefix, title: o.title, t: o.t });
    var asm = new TextEncoder().encode(text);
    var p = r.playerBuild;
    var percent = (Math.ceil(r.slowest * 1000) / 10).toFixed(1);
    // "Player only" (game-export.md 2): the size and the place are the player's alone.
    var alone = r.what === 'player';
    var notes = [
      alone ? { id: 'fits-player', values: { player: p.size } } : { id: 'fits', values: { song: r.bytes - p.size, player: p.size } },
      { id: alone ? 'range-player' : 'range', values: { from: r.address, to: r.end - 1, wfrom: r.work, wto: r.workEnd - 1 } },
      { id: 'entry', values: { start: prefix + 'start', play: prefix + 'play', stop: prefix + 'stop' } }
    ];
    // A form chosen that is larger than the smallest says by how much (help text AG).
    var otherForm = r.form === 'compact' ? 'stream' : 'compact';
    var both = r.sizes.compact !== null && r.sizes.stream !== null;
    var larger = r.why === 'asked' && both ? r.sizes[r.form] - r.sizes[otherForm] : 0;
    // The one complete player (EXP-044, help text CB): its size, no form or why.
    if (r.form === 'mixed') notes.push({ id: 'form-one', values: { n: p.size } });
    else if (larger > 0) notes.push({ id: 'form-chosen', values: { form: r.form, n: larger } });
    else if (r.why === 'asked') notes.push({ id: 'form-asked', values: { form: r.form } });
    // Chosen for the memory it takes while playing (EXP-008) though the
    // player and song together are the larger: the memory saved, and the
    // extra bytes.
    else if (r.why === 'smaller' && both && r.sizes[r.form] > r.sizes[otherForm]) notes.push({ id: 'form-memory', values: { form: r.form, n: r.memory[otherForm] - r.memory[r.form], file: r.sizes[r.form] - r.sizes[otherForm] } });
    // The player's full name, as the player line gives it (help text T).
    else if (r.why === 'quickest-fallback') notes.push({ id: 'quickest-fallback', values: { form: r.player === 'lite' ? 'lite compact' : r.form } });
    else if (r.player === 'lite') notes.push({ id: 'form-lite', values: { n: p.size } });
    else if (r.form === 'compact') { if (r.sizes.stream !== null) notes.push({ id: 'form-compact', values: { n: r.sizes.stream - r.sizes.compact } }); }
    else if (r.why === 'compact-cannot') notes.push({ id: 'form-stream-cannot', values: { reason: r.compactReasonId, detail: r.compactReasonValues } });
    else if (r.why === 'compact-too-big') notes.push({ id: 'form-stream-big', values: {} });
    else notes.push({ id: 'form-stream', values: { n: r.sizes.compact - r.sizes.stream } });
    // The player carries only what the song uses (EXP-011).
    if (r.trimmed > 0) notes.push({ id: 'trimmed', values: { n: r.trimmed } });
    if (r.items && r.items.length) notes.push({ id: 'xay-items', values: { items: r.items } });
    // True tempo (EDT-020): the bytes it costs, when it costs any (17.2.5).
    if (r.tempoCost > 0) notes.push({ id: 'tempo-cost', values: { n: r.tempoCost } });
    if (r.buzzMovesShared > 0) notes.push({ id: 'buzz-moves-shared', values: { n: r.buzzMovesShared } });
    // Which optional parts are in (game-extras.md section 4).
    if (r.events) notes.push({ id: 'events-in', values: {} });
    if (r.fade) notes.push({ id: 'fade-in', values: {} });
    // The effect bank, the channel lists and the effect code, each apart (16.6).
    if (r.effects) {
      notes.push({ id: 'effects-in', values: { n: r.effects.count, bank: r.effects.bankBytes, lists: r.effects.listBytes, code: r.effects.codeBytes,
        effect: prefix + 'effect' } });
    }
    notes.push({ id: 'time', values: { p: percent } });
    if (r.slow) notes.push({ id: 'slow', values: { p: percent } });
    // Placement (15.10, game-export.md section 2): the song apart, the
    // player alone, and the memory that needs a word.
    if (r.what === 'player') {
      notes.push({ id: 'player-only', values: { from: r.address, to: r.end - 1, start: prefix + 'start' } });
      notes.push({ id: 'player-parts', values: { features: playerParts(r) } });
    }
    else if (r.apart) notes.push({ id: 'song-apart', values: { file: songFile(o), address: r.songAddress } });
    r.warnings.forEach(function (w) { notes.push({ id: w, values: { play: prefix + 'play' } }); });
    if (r.scratch) notes.push({ id: 'scratch', values: { from: r.scratch.from, to: r.scratch.to, play: prefix + 'play' } });
    var also = r.apart && r.what !== 'player' ? r.songBin : null;
    if (r.bank) {
      // Main memory the bank build frees (help text AO): the block and the
      // working memory in the bank, less the stub left in main memory.
      notes.push({ id: 'bank-frees', values: { bytes: r.bytes + (r.workEnd - r.work) - r.stub.size } });
      var bankText = writeGameAsm(r, { prefix: prefix + 'bank' + r.bank + '_', title: o.title, t: o.t, bankPart: true });
      return { ok: true, asm: asm, bin: o.binary === false ? null : r.stub.bytes, song: also, notes: notes, game: r,
        bank: { n: r.bank, address: r.address, asm: new TextEncoder().encode(bankText), bin: o.binary === false ? null : r.bin } };
    }
    return { ok: true, asm: asm, bin: o.binary === false ? null : r.bin, song: also, notes: notes, game: r };
  }
  var songFile = function (o) { return (o.name || 'song') + '-song.bin'; };
  // Song data only: the data and its .asm, what player it needs.
  function dataOnly(r, o, prefix) {
    var asm = new TextEncoder().encode(writeSongAsm(r, { prefix: prefix, title: o.title, t: o.t }));
    var notes = [{ id: 'data-only', values: { n: r.data.length } }, { id: 'needs', values: { features: needsOf(r) } }];
    r.warnings.forEach(function (w) { notes.push({ id: w, values: { play: prefix + 'play' } }); });
    return { ok: true, asm: asm, bin: o.binary === false ? null : r.data, song: null, notes: notes, game: r };
  }
  // The parts of a player, by name, and what a song's data needs of a player
  // (game-export.md 2, compact-player-spec.md 15.11 point 3): every part a
  // player trimmed to its songs can lack has a name, so that a part the data
  // uses and a player lacks is always named.
  var PART_NAMES = { NO_NOISE: 'noise', NO_ENV: 'envelope', NO_ORN: 'ornaments', NO_FX: 'effects', NO_VOLSLIDE: 'volume-slides',
    NO_CHVOL: 'channel-volumes', ITEM_SOUNDN: 'many-sounds', ITEM_ORNN: 'many-ornaments', ITEM_CONT: 'shared-endings', ITEM_SHIFT: 'shifted-copies',
    ITEM_SPEEDPAT: 'speed-pattern',
    // The layout items (15.11 point 3): a player that lacks one is not given the data.
    VOLRULE: 'volume-rule', NUMBERED: 'numbered-tracks', COUNTS: 'header-counts',
    // Each effect, and the other parts left out of a player whose songs do
    // not use them (EXP-011; the names at the top of compact.asm).
    NO_SLIDE: 'tone-slides', NO_GLIDE: 'glides', NO_LINE: 'sound-lines', NO_STEP: 'ornament-steps', NO_ONOFF: 'on-off',
    NO_ENVSLIDE: 'env-slides', NO_SPEED: 'speed-changes', NO_OFFSETS: 'period-offsets', NO_LINE2: 'two-byte-lines',
    NO_LINE4: 'four-byte-lines', NO_SPACING: 'spacing', NO_NOTEOFF: 'note-offs',
    // Parts only a song using them is given (sections 18, 19 and 20), named by their own words.
    ITEM_LANES: 'lanes', ITEM_MOVES: 'moves', NOISEORD: 'noise-order',
    // Events on any frame (14.1.3: the ready check names it, so a player
    // without the countdown is never given data with #F8).
    ITEM_LATEEV: 'late-events' };
  // The plain layout's three ways of reading. A player made for a layout
  // item reads only that layout, unless it holds more than one (LAYOUTS).
  var PLAIN_NAMES = { VOLRULE: 'stored-volume-rows', NUMBERED: 'tracks-by-offset', COUNTS: 'header-offsets' };
  // The parts a player build has.
  function partsOf(build, events) {
    if (build.name === 'stream') return ['stream-player'];
    var sw = build.switches;
    var defined = function (k) { return sw.indexOf(k) !== -1; };
    var out = [];
    Object.keys(PART_NAMES).forEach(function (k) {
      if (k.indexOf('NO_') === 0 ? !defined(k) : defined(k)) out.push(PART_NAMES[k]);
    });
    Object.keys(PLAIN_NAMES).forEach(function (k) {
      if (!defined(k) || defined('LAYOUTS')) out.push(PLAIN_NAMES[k]);
    });
    // The base noise item (#E7): read by a player that has noise and reads
    // the items from #E0 up.
    if (!defined('NO_NOISE') && !defined('NO_EITEMS')) out.push('base-noise');
    if (events) out.push('events');
    return out;
  }
  // A player's parts as the player-only export lists them: its parts, and
  // the music volume and fade where it is in.
  function playerParts(r) {
    if (r.form === 'mixed') return [];
    var out = partsOf(r.playerBuild, r.events);
    if (r.fade) out.push('fade');
    return out;
  }
  // Part names in the .asm header's words (help text AK); fade has no name
  // of its own and is said by its group.
  function partWords(list, t) {
    return list.map(function (x) { return x === 'fade' ? t('export.group.volume') : t('export.feature.' + x); }).join(', ');
  }
  // What a player needs to play the data: the parts of the player trimmed
  // to it (the parts a player for "Any song" has all of).
  function needsOf(r) {
    // Data in the stream form needs the stream player, whatever it holds.
    if (r.form === 'stream') return ['stream-player'];
    // The complete player (EXP-044) is the same for every song and holds
    // every part: the note names only its parts this data uses, never a
    // trimmed player's (help text AK).
    if (r.form === 'mixed') return [].concat(r.events ? ['events'] : [], r.effects ? ['sound-effects'] : [], r.fade ? ['fade'] : []);
    var out = partsOf(r.playerBuild, r.events);
    // Its own player reads the base noise item whenever it reads any item
    // from #E0 up; the data needs that only where it holds one.
    if (r.data && !formats.compactUses(r.data).noiseItems) out = out.filter(function (n) { return n !== 'base-noise'; });
    return out;
  }

  // A song set (compact-player-spec.md 15.9.3): several songs (subsongs, sound
  // effects) with one player built for everything any of them uses. The set
  // is one byte, the number of songs, then a two-byte offset to each song's
  // header, then each song's data, every offset counted from the set's
  // first byte. Each song is in the plain layout. The game writes the song
  // number at start + 17 and calls Start.
  // Sound effects (compact-player-spec.md 16, EXP-006): the set holds one
  // effect bank, stored once after everything else, and every song's
  // header points at it; each song keeps its own channel lists. A song
  // with effects is marked (the layout byte holds only the effect bits).
  //   buildGameSet(songs, { target, address, work, share, effects,
  //     effectChannel, effectForm }) -> { ok, bin, set, player, songs:
  //     [{ offset, bytes }], address, work, workEnd, entries, effects: null
  //     or { count, bankBytes, bankAt, listBytes: [a song] }, sizes:
  //     { separate (each song with its own player), together } } or a refusal
  // The song's data without its effect bank, its offsets counted from `at`.
  function relocated(d, at) {
    var m = d[4] & 0x80 ? 1 : 0;
    if (m && (d[5] & 3)) throw new Error('a song of a set is in the plain layout');
    var fx = m && (d[5] & 0x08);
    var out = Uint8Array.from(fx ? d.subarray(0, d[16] | (d[17] << 8)) : d);
    var w = function (o) { return out[o] | (out[o + 1] << 8); };
    var put = function (o, v) { out[o] = v & 0xff; out[o + 1] = (v >> 8) & 0xff; };
    var pat = w(5 + m);
    var snd = w(7 + m);
    var notes = w(11 + m);
    for (var o = pat; o < snd; o += 2) put(o, w(o) + at);
    for (o = snd; o < notes; o += 2) put(o, w(o) + at);
    [5, 7, 9, 11, 13].forEach(function (f) { if (w(f + m)) put(f + m, w(f + m) + at); });
    // The lists' offset; the bank's is written when the set is laid out.
    if (fx && (d[5] & 0x10)) put(18, w(18) + at);
    return out;
  }
  // The effects every song of a set carries: those of the songs that have
  // any, which must be the same (one bank). -> null, a list, or a refusal.
  function setEffects(songs, o) {
    if (o.effects === false) return null;
    var list = null;
    var key = null;
    for (var i = 0; i < songs.length; i++) {
      var e = songs[i].effects;
      if (!Array.isArray(e) || !e.length) continue;
      var k = JSON.stringify(e.map(function (x) { return x.frames; }));
      if (list === null) { list = e; key = k; } else if (k !== key) return { ok: false, id: 'export.effects.set-differ', values: { song: i + 1 }, error: 'The songs of a set carry one effect bank.' };
    }
    return list;
  }
  // buildGameSetSteps(songs, options): the same as steps for a paced
  // runner (UIX-023): the one player's set hands the page back as each
  // song's ways are packed and played.
  function buildGameSet(songs, options) { return App.core.runSteps(buildGameSetSteps(songs, options)); }
  function* buildGameSetSteps(songs, options) {
    var o = options || {};
    var machine = o.target || App.core.machines.listed()[0].id;
    if (!songs || songs.length < 2 || songs.length > 127) return { ok: false, id: 'export.game.set-count', error: 'A set holds 2 to 127 songs.' };
    var effects = setEffects(songs, o);
    if (effects && effects.ok === false) return effects;
    if (!formats.referenceForm(o)) return yield* mixedGameSet(songs, o, machine, effects);
    var built = [];
    var fxs = [];
    for (var i = 0; i < songs.length; i++) {
      var one = forTarget(songs[i], machine);
      var fx = null;
      if (effects) {
        one.effects = effects;
        var played;
        try {
          played = App.core.sequenceSong(one);
        } catch (e) {
          return { ok: false, id: 'export.spectrum.cannot', error: String(e.message || e), song: i };
        }
        fx = effectsOf(one, played, o);
        if (fx && fx.ok === false) return fx;
      }
      var b = formats.buildCompact(one, { target: machine, effects: fx });
      if (!b.ok) return { ok: false, id: 'export.reason.' + b.reasonId, error: b.reason, song: i };
      built.push(b);
      fxs.push(fx);
    }
    var bank = effects ? fxs[0].bank : null;
    // One player for all: a part is left out only where every song leaves it out.
    var lists = built.map(function (b) {
      var u = formats.compactUses(b.data);
      return { switches: formats.compactSwitches(u, { game: true, events: true }), items: formats.compactItems(u), events: u.events || u.lateEvents };
    });
    var switches = lists[0].switches.filter(function (n) { return lists.every(function (l) { return l.switches.indexOf(n) !== -1; }); });
    lists.forEach(function (l) { l.items.forEach(function (n) { if (switches.indexOf(n) === -1) switches.push(n); }); });
    var events = lists.some(function (l) { return l.events; });
    if (!events) switches = switches.filter(function (n) { return n !== 'NO_EITEMS'; });
    switches.push('SONG_ADDR', 'SONG_SET');
    // The channel lists' forms the songs use (16.4).
    if (bank) {
      if (fxs.some(function (f) { return f.lists && !f.lists.bits; })) switches.push('EFF_RUNS');
      if (fxs.some(function (f) { return f.lists && f.lists.bits; })) switches.push('EFF_BITS');
    }
    var address = o.address === undefined ? DEFAULT_ADDRESS : o.address;
    if (!Number.isInteger(address) || address < ROM_TOP) return { ok: false, id: 'export.game.rom', values: {} };
    // The working memory as buildGame checks it: refused, never thrown.
    var workAt = o.work === undefined || o.work === null ? null : o.work;
    if (workAt !== null && (!Number.isInteger(workAt) || workAt < ROM_TOP)) return { ok: false, id: 'export.game.rom', values: {} };
    var probe = formats.buildPlayer('compact', { game: true, events: events, effects: !!bank, switches: switches, origin: address, work: 0xc000 });
    var head = 1 + 2 * built.length;
    var at = head;
    var parts = built.map(function (b) { var x = { offset: at, bytes: relocated(b.data, at) }; at += x.bytes.length; return x; });
    var set = new Uint8Array(at);
    set[0] = built.length;
    parts.forEach(function (x, k) { set[1 + 2 * k] = x.offset & 0xff; set[2 + 2 * k] = x.offset >> 8; set.set(x.bytes, x.offset); });
    // What the songs have in common stored once (15.9.3): tracks, sounds,
    // ornaments and volume rows with the same bytes, where that is smaller.
    var shared = o.share === false ? null : formats.shareCompactSet(built.map(function (b) { return b.data; }));
    var setSizes = { apart: set.length, shared: shared && shared.ok ? shared.set.length : null };
    if (shared && shared.ok && shared.set.length < set.length) {
      set = shared.set;
      parts = shared.offsets.map(function (off) { return { offset: off, bytes: null }; });
    }
    // The one effect bank after everything else, every song's header
    // pointing at it (the offset after the header and the layout byte).
    var bankAt = null;
    if (bank) {
      bankAt = set.length;
      var withBank = new Uint8Array(set.length + bank.length);
      withBank.set(set, 0);
      withBank.set(bank, bankAt);
      set = withBank;
      parts.forEach(function (x) { set[x.offset + 16] = bankAt & 0xff; set[x.offset + 17] = bankAt >> 8; });
      setSizes.apart += bank.length;
      if (setSizes.shared !== null) setSizes.shared += bank.length;
    }
    var end = address + probe.size + set.length;
    var work = o.work === undefined || o.work === null ? formats.compactLayout(probe.switches, end).from : o.work;
    if (work + formats.compactLayout(probe.switches, work).size > TOP || end > TOP) return { ok: false, id: 'export.game.past-end', values: {} };
    var player = formats.buildPlayer('compact', { game: true, events: events, effects: !!bank, switches: switches, origin: address, work: work });
    if (bank && player.labels.effect !== 18) throw new Error('the Effect entry is not at start + 18');
    var bin = new Uint8Array(player.size + set.length);
    bin.set(player.bytes, 0);
    bin.set(set, player.size);
    var separate = 0;
    songs.forEach(function (song) {
      var one = formats.bestCompact(forTarget(song, machine), { target: machine, game: true, loopRegs: false });
      separate += one.size;
    });
    return { ok: true, bin: bin, set: set, player: player, songs: parts, address: address, work: work, workEnd: work + player.workSize,
      entries: { start: address, play: address + 3, stop: address + 6, songAddress: address + player.labels.songAddress, songNumber: address + player.labels.songNumber,
        effect: bank ? address + player.labels.effect : undefined, effectNow: bank ? address + player.labels.effectNow : undefined,
        effectChannel: bank ? address + player.labels.effectChannel : undefined },
      effects: bank ? { count: effects.length, bankBytes: bank.length, bankAt: bankAt,
        listBytes: fxs.map(function (f) { return f.lists ? f.lists.bytes.length : 0; }) } : null,
      sizes: { separate: separate, together: bin.length, data: setSizes } };
  }

  // The mixed form's set (mixed-player-spec.md 11, EXP-006; test-only, no
  // export picks it): one complete player, then the set: one byte, the
  // number of songs, then for song n (n = count - 1 down to 1) the two-byte
  // offset from song 0's description to song n's, then each song (its
  // description, with effects its channel list, then its data), then the
  // effect bank stored once, every song's description pointing at it. The
  // song address (start + 15) names song 0's description; the game writes
  // the song number (start + 17, 0 for the first) and calls Start. Each
  // song is packed and timed where it sits; the working memory is the
  // largest song's. Effects of changeable pitch are refused here: a note
  // form in the bank reads the song's own note table, which differs from
  // song to song. -> buildGameSet's result for this form, with songs[k]
  // { at (its description's address), offset, bytes, slowestT, workSize,
  // packed, effects (with bankAt, where the one bank sits) } and slowestT
  // the set's slowest frame.
  function* mixedGameSet(songs, o, machine, effects) {
    if (!formats.buildMixed) throw new Error('The mixed form needs src/formats/mixed.js.');
    if (!formats.servesMachine(machine)) return formats.machineRefusal();
    if (o.pitch && Object.keys(o.pitch).length) return formats.mixedCannot('set-pitch', 'compact');
    var address = o.address === undefined || o.address === null ? DEFAULT_ADDRESS : o.address;
    if (!Number.isInteger(address) || address < ROM_TOP) return { ok: false, id: 'export.game.rom', values: {} };
    var workAt = o.work === undefined || o.work === null ? null : o.work;
    if (workAt !== null && (!Number.isInteger(workAt) || workAt < ROM_TOP)) return { ok: false, id: 'export.game.rom', values: {} };
    var n = songs.length;
    var head = 1 + 2 * (n - 1);
    var setAt;
    try {
      setAt = formats.mixedSongAt(address);
    } catch {
      return { ok: false, id: 'export.game.past-end', values: {} };
    }
    var first = setAt + head;
    // The one bank (raw tones: every song reads it the same way), at the
    // depth that takes the least memory: its bytes and the effect's two
    // sub-stream states (6 + 4 a level each).
    var bank = null;
    // A depth whose bank is too big for one block is skipped; only where
    // every depth is, the set is refused (game-export.md section 5).
    if (effects) {
      var least = null;
      [0, 1, 2].forEach(function (d) {
        var b;
        try {
          b = formats.packEffects(effects, { depth: d });
        } catch (e) {
          if (!(e instanceof RangeError) || e.bytes === undefined) throw e;
          if (least === null || e.bytes < least) least = e.bytes;
          return;
        }
        var cost = function (x) { return x.bytes.length + 6 + 4 * x.depths[0] + (x.hiss ? 6 + 4 * x.depths[1] : 0); };
        if (!bank || cost(b) < cost(bank)) bank = b;
      });
      if (!bank) return { ok: false, id: 'export.game-too-big', values: { n: setAt - address + least, max: TOP - address } };
      yield;
    }
    var parts = [];
    var at = first;
    for (var i = 0; i < n; i++) {
      var one = forTarget(songs[i], machine);
      if (effects) one.effects = JSON.parse(JSON.stringify(effects));
      var made = yield* formats.buildMixedSteps(one, { target: machine, origin: address, work: 0xc000, events: true, songHere: at, effects: !!effects, effectBank: bank, slow: formats.SLOW_GUIDE, steady: !!o.steady });
      if (!made.ok) return Object.assign({}, made, { song: i });
      parts.push({ made: made, at: at });
      at += made.player.song.length - (bank ? bank.bytes.length : 0);
    }
    var bankAt = bank ? at : null;
    var end = at + (bank ? bank.bytes.length : 0);
    var workSize = Math.max.apply(null, parts.map(function (x) { return x.made.player.workSize; }));
    var work = workAt === null ? end : workAt;
    if (end > TOP || work + workSize > TOP) return { ok: false, id: 'export.game.past-end', values: {} };
    if (overlaps(work, work + workSize, address, end)) return { ok: false, id: 'export.game.overlap', values: {} };
    var bin = new Uint8Array(end - address);
    var player = null;
    var out = [];
    parts.forEach(function (x) {
      var fx = x.made.effects ? Object.assign({}, x.made.effects, { bankFrom: (bankAt - (x.at + 16)) & 0xffff, bankAt: bankAt }) : null;
      var pb = formats.mixedPlayer(x.made.packed, { origin: address, work: work, songAt: first, effects: fx, steady: !!o.steady });
      if (!player) { player = pb; bin.set(pb.bytes, 0); }
      bin.set(pb.song, x.at - address);
      out.push({ at: x.at, offset: x.at - first, bytes: pb.song, slowestT: x.made.slowest, workSize: x.made.player.workSize, packed: x.made.packed, effects: fx });
    });
    var s0 = setAt - address;
    bin[s0] = n;
    for (var k = 1; k < n; k++) {
      var off = out[k].offset;
      bin[s0 + head - 2 * k] = off & 0xff;
      bin[s0 + head - 2 * k + 1] = off >> 8;
    }
    if (bank) bin.set(bank.bytes, bankAt - address);
    var L = player.labels;
    var slowestT = Math.max.apply(null, out.map(function (x) { return x.slowestT; }));
    var frameT = App.core.machines.machine(machine).frameT;
    var separate = 0;
    parts.forEach(function (x) { separate += x.made.player.size + x.made.player.song.length; });
    return { ok: true, form: 'mixed', target: machine, bin: bin, set: bin.subarray(s0), player: player, songs: out, address: address, work: work, workEnd: work + workSize, workSize: workSize,
      entries: { start: address, play: address + 3, stop: address + 6, songAddress: L.song_address, songNumber: L.song_number,
        effect: bank ? L.game_effect : undefined, effectNow: bank ? L.effect_now : undefined, effectChannel: bank ? L.effect_channel : undefined },
      effects: bank ? { count: effects.length, bankBytes: bank.bytes.length, bankAt: bankAt,
        listBytes: parts.map(function (x) { return formats.mixedEffectListOf(x.made.effects).bytes.length; }) } : null,
      slowestT: slowestT, frameT: frameT, slow: slowestT / frameT > formats.SLOW_GUIDE,
      sizes: { separate: separate, together: bin.length, data: { apart: bin.length - player.size, shared: null } } };
  }

  formats.buildGameSet = buildGameSet;
  formats.buildGameSetSteps = buildGameSetSteps;
  // A project's songs (EDT-013: song 0 and its subsongs, sharing the
  // project's sounds) as one song set with one player (EXP-006); a project
  // of one song is refused as buildGameSet refuses it.
  formats.buildProjectSet = function (song, options) {
    var songs = [];
    for (var i = 0; i < App.core.subsongCount(song); i++) songs.push(App.core.subsongOf(song, i));
    return buildGameSet(songs, options);
  };
  formats.exportGame = exportGame;
  formats.gameContendedT = contendedT;
  formats.GAME = Object.freeze({ LOWEST: LOWEST, HIGHEST: HIGHEST, DEFAULT_ADDRESS: DEFAULT_ADDRESS, PREFIX: PREFIX, CONTENTION_FREE: CONTENTION_FREE,
    MARGIN: MARGIN, STREAM_SLOWEST: STREAM_SLOWEST });
  formats.holds = formats.holds || {};
  formats.holds.game = holds;
  formats.buildGame = buildGame;
  formats.buildGameSteps = buildGameSteps;
  formats.buildGamePaced = buildGamePaced;
  formats.writeGameAsm = writeGameAsm;
  formats.writeBankAsm = writeBankAsm;
  formats.gameNeeds = needsOf;
  formats.playerFeatures = function (build) { return partsOf(build, build.parts.indexOf('EVENTS') !== -1); };
})();
