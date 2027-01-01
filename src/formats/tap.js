// SPDX-License-Identifier: GPL-3.0-or-later
// The .tap file (FMT-003, EXP-001): a tape image that loads on a ZX
// Spectrum 128K or a Pentagon and plays the song by itself. Layout from
// docs/04-file-formats.md (TAP) and docs/specs/stream-player-spec.md
// section 8.
//
//   tapBlock(flag, data)        -> one block: length, flag, data, checksum
//   tapHeader({ type, name, length, param1, param2 }) -> a 17-byte header
//   buildTap(blocks)            -> the blocks one after another
//   tapFloor(loads)             -> the lowest address the code may load at,
//                                  with the loader's 1 or 2 CODE loads
//   exportTap(song, options)    -> { ok: true, bytes, form, notes, spectrum, packed }
//                                  or { ok: false, error, id, values }:
//                                  export.tap.too-low { addr } below the floor
//     options  { target: a machine id of the table, name: the tape name, form,
//              pack: false to keep the code block unpacked, bar: false for
//              the tape without its screen and song bar (for comparing; no
//              switch in the app)
//              oneBlock: true for the .tap in one BASIC block
//              (mixed-player-spec.md 10.2; test-only until the hand checks
//              of its point 7 pass: no export asks for it) }
//     tape     { blocks: 1, packed, program, code, floor, margin } (the
//              program's length, line 1's code, the lowest address the
//              code may go to) or { blocks: 2, why, floor } (why: 'margin'
//              where one block was asked for and the code lies below that
//              floor, else null)
//     packed   null, or { load, usr, packed, unpacker, margin, saved, main,
//              banks, screen } when anything is packed (compact-player-spec.md
//              15.5): main, the code block packed (load, usr, packed,
//              unpacker and margin are its; else the plain block's load and
//              usr); banks, how many bank blocks are packed; screen, the
//              loading screen's packed bytes carried with the code (0 where
//              the picture is a block of its own); saved, bytes smaller
//              than the .tap with nothing packed
//     notes    [{ id, values }]: what the ready check says (the size, the
//              form and why, and anything to know)
//     bar      the song bar (below): { made: true, at, size, code, digits,
//              shape, state, frames, columns, seconds ({ add, cmp,
//              start }), total (the song's length, the time the clock
//              starts at), loops (the song loops: the infinity mark is
//              drawn), loop ({ frame, column, seconds }: where the bar
//              goes back to when the song loops, and the time remaining
//              the clock shows there), stack } or
//              { made: false, why: 'asked' (bar: false), 'empty' (no
//              frames), 'timing' (no frame timing in the machine's row),
//              'long' (100 minutes or more), 'room' (no memory free after
//              the code) }
//   songBar(sp, loops) -> the bar for a build of buildSpectrum (loops: the
//              song loops, !core.playsOnce): { made, why } or
//              { made: true, sp (the build with the bar: the player's
//              program calling it, the code with the bar after it),
//              screen (the picture with the bar drawn in), and the figures
//              above }
//
// What the file holds, in order:
//   1. a BASIC loader:  10 BORDER VAL "0": CLEAR VAL "c": LOAD "" CODE :
//      RANDOMIZE USR VAL "a", started by itself on loading (line 10);
//   2. one code block: the player (program build) and the song data, or,
//      for a stream long enough to need memory banks, the bank loader just
//      below the player, then the player and the stream's header (and the
//      song's own block after it where the song is placed apart); packed,
//      with the unpacker, and the loading screen packed after it;
//   3. the screen (EXP-015): the standard picture
//      (src/presets/tape-screen.js) with the song bar's colours, centre
//      line and the clock at the song's length drawn in (and the infinity
//      mark right of the bar for a song that loops); the plain picture
//      where the song has no bar. Packed by our own packer and carried in
//      the code block (EXP-015, "the loading screen is packed"): the
//      unpacker the block already carries unpacks it first, to 16384, its
//      colours black on black until its own come, so the whole picture
//      shows at once and covers the "Bytes:" line the ROM printed; then
//      the player and the song. Where the code is not packed (packing it
//      does not pay or does not fit), the code goes as it is with the same
//      unpacker and the packed screen after it, unpacking only the screen.
//      Only with pack: false (or no room below #C000 for it) is the screen
//      a block of its own, last of the blocks BASIC loads, loaded as
//      SCREEN$ (LOAD "" SCREEN$ : before RANDOMIZE);
//   4. for a banked stream: one code block per segment, which the bank
//      loader loads into its bank at #C000; or, packed where that is
//      smaller, higher in the bank, and unpacks there to #C000.
// The song bar (EXP-015, board desktop-216c variant A, the shape of
// desktop-216d way 3): the player's program, assembled with BAR, calls the
// bar's routine (src/players/bar.asm) once a frame after Play; its block
// goes straight after the code (the player and its song data, or a banked
// stream's header), and takes the song's shape (core.songShape of the
// frames played once), its length in frames and the machine's seconds clock,
// with only the parts the song runs (EXP-008: the digits that can change,
// and the loop's part only where the song begins again).
// Nothing else: no text, no name and no message (EXP-004). The tape
// headers carry the name given (the song's file name), which the Spectrum
// shows while it loads.
//
// Pure: no page. Loaded on first use, with the players.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var formats = App.formats = App.formats || {};

  var TOKEN = { CLEAR: 0xfd, LOAD: 0xef, CODE: 0xaf, SCREEN: 0xaa, RANDOMIZE: 0xf9, USR: 0xc0, VAL: 0xb0, BORDER: 0xe7, IF: 0xfa, THEN: 0xcb, PRINT: 0xf5, REM: 0xea, PEEK: 0xbe };
  // The one text in any export: a banked mixed-form song's starting line
  // prints it on a machine without 128K paging (EXP-017; the wording is
  // the project's own ruling, mixed-player-spec.md 9.9 point 2).
  var NEEDS_128K = 'Needs a 128K';
  var NAME_LENGTH = 10;

  // The lowest address a .tap may load at (compact-player-spec.md 15.10.4):
  // everything BASIC holds below the code while the loader runs, then the
  // machine stack, which grows down from just under the code, rounded up
  // to the next 256-byte page. Working in docs/figures-register.md.
  var BASIC_START = 23755;   // where BASIC programs start (PROG) [P: Spectrum manual, system variables]
  var VARS_END = 1;          // the variables, empty after CLEAR: their end mark [P: ROM CLEAR, #1EB7]
  var EDIT_LINE = 15;        // the command that loaded it: LOAD, a 10-letter name in quotes, ENTER, end mark [C: 1 + 12 + 1 + 1]
  var LOAD_ROOM = 34;        // work space LOAD takes for its two headers [P: ROM SAVE-ETC, #0616 to #061F]
  var VAL_ROOM = 21;         // VAL "address": five digits and ENTER, three calculator entries of five [C: 6 + 3 x 5]
  var ROM_STACK = 50;        // the room CLEAR insists on above the work space [P: ROM CLEAR, #1EC9]
  var STACK_MARKS = 3;       // the GO SUB end mark and the error address under the code [P: ROM CLEAR, #1EE2 to #1EE6]
  var PLAYER_STACK = 14;     // the deepest either player's stack goes [M: 26 November 2026, test-only Z80 core]
  var BAR_STACK = 20;        // the deepest the program goes with the song bar: USR's return, the frame's call, the bar's and its own 12, and the one complete player's program (EXP-044) [M: 30 December 2026, test-only Z80 core, tests/players/mixed-one-block.test.js: 20 deep with the complete player; 18 before it (24 December 2026, song-bar.test.js), 20 before the bar was made smaller (EXP-008), 18 before it went back to the loop point]
  // screen: the loader also loads the screen (the most it may hold, so the
  // floor is the same with the screen packed); bar: the program calls the bar.
  function tapFloor(loads, screen, bar, check) {
    var end = BASIC_START + basicLoader(65535, 65535, loads, screen, check).length + VARS_END + EDIT_LINE + LOAD_ROOM + VAL_ROOM;
    var low = end + ROM_STACK + STACK_MARKS + (bar ? Math.max(PLAYER_STACK, BAR_STACK) : PLAYER_STACK);
    return Math.ceil(low / 256) * 256;
  }

  // ---------------------------------------------------------- one BASIC block
  // The .tap in one BASIC block (mixed-player-spec.md 10.2): line 1 REM and
  // the code (the unpacker or a plain copy, addressed from BC, then the
  // packed or plain player and song); line 2 the starting line, which finds
  // line 1's code through PROG. Asked for with oneBlock: true (test-only
  // until the hand checks of 10.2 point 7 pass; no export offers it).
  var CODE_AT = 5;           // the code's place in the program: line number 2, line length 2, REM 1 [C: spec 10.2 point 3]
  // VAL "PEEK 23635+256*PEEK 23636+5": 19 characters (PEEK a token) and
  // ENTER, a hidden five-byte number with its mark after each of the four
  // numbers where the ROM's check inserts them [A: not read in the ROM],
  // three calculator entries of five at the deepest [C: 20 + 4 x 6 + 3 x 5]
  var VAL_PROG_ROOM = 59;
  // How far the program may move above the usual start (TR-DOS 112 bytes
  // [C from P, spec 10.2 point 4]; Interface 1 unknown) and the one-block
  // form still be used [A: 256 is the spec's suggestion, not a measurement;
  // set from the hand checks on real machines]. The rule is conditional on it.
  var PROG_MARGIN = 256;
  var PROG_TEXT = [TOKEN.PEEK].concat(digits(23635), [0x2b], digits(256), [0x2a, TOKEN.PEEK], digits(23636), [0x2b], digits(CODE_AT));
  // The lowest address the code may unpack or be copied to with a program
  // of progLength bytes: its end with the program moved up by the margin,
  // the work space and the stack under the code, as tapFloor counts them
  // (no LOAD "" CODE: the screen's LOAD the only header work space).
  function oneBlockFloor(progLength, screen, bar) {
    var end = BASIC_START + PROG_MARGIN + progLength + VARS_END + EDIT_LINE + (screen ? LOAD_ROOM : 0) + Math.max(VAL_ROOM, VAL_PROG_ROOM);
    return end + ROM_STACK + STACK_MARKS + (bar ? Math.max(PLAYER_STACK, BAR_STACK) : PLAYER_STACK);
  }
  // Line 1: REM and the code.
  function remLine(code) {
    var n = code.length + 2;
    var out = new Uint8Array(4 + n);
    out.set([0, 1, n & 0xff, n >> 8, TOKEN.REM], 0);
    out.set(code, 5);
    out[out.length - 1] = 0x0d;
    return out;
  }
  // Line 1's code: the unpacker or the copy (src/players/unpack.asm with
  // FROM_BC), then the bytes. code goes to dest, the song apart to its own
  // address; go is where the program starts. Packed where the tape comes
  // out smaller (10.2 point 9; noPack, the export's pack: false); packed,
  // with screen (the loading screen's packed bytes, EXP-015), it carries
  // the screen too, after the player's and the song's, and unpacks it
  // first: the tape then has no screen block. { code, packed, screen } or
  // null where the sources are not loaded.
  function lineOneCode(code, dest, go, apart, noPack, screen) {
    if (!formats.z80asm || !App.players.sources || !App.players.sources.unpack) return null;
    var asm = function (d) { return formats.z80asm.assemble(App.players.sources.unpack, { defines: Object.assign({ ORIGIN: BASIC_START + CODE_AT, FROM_BC: true, DEST: dest, GO: go }, d) }).bytes; };
    var plainDefs = apart ? { COPY: code.length, DEST2: apart.address, COPY2: apart.bytes.length } : { COPY: code.length };
    var plain = join([asm(plainDefs), code].concat(apart ? [apart.bytes] : []));
    if (!formats.packBytes || noPack) return { code: plain, packed: false, screen: false };
    var p1 = formats.packBytes(code);
    var p2 = apart ? formats.packBytes(apart.bytes) : null;
    var defs = apart ? { PACKED2: p1.length, DEST2: apart.address } : {};
    if (screen) defs.SCREEN = p1.length + (p2 ? p2.length : 0);
    var packed = join([asm(defs), p1].concat(p2 ? [p2] : [], screen ? [screen] : []));
    // On tape: the program, and the screen as a block of its own where line 1 does not carry it.
    var packedTape = packed.length + (screen ? 0 : SCREEN_TAPE);
    return packedTape < plain.length + SCREEN_TAPE ? { code: packed, packed: true, screen: !!screen } : { code: plain, packed: false, screen: false };
  }

  function tapBlock(flag, data) {
    var out = new Uint8Array(data.length + 4);
    var n = data.length + 2;
    out[0] = n & 0xff;
    out[1] = n >> 8;
    out[2] = flag;
    out.set(data, 3);
    var x = flag;
    for (var i = 0; i < data.length; i++) x ^= data[i];
    out[out.length - 1] = x;
    return out;
  }

  // A tape name: printable 7-bit characters only, cut to 10, padded with spaces.
  function tapeName(name) {
    var s = String(name || '').replace(/[^\x20-\x7e]/g, '');
    var out = [];
    for (var i = 0; i < NAME_LENGTH; i++) out.push(i < s.length ? s.charCodeAt(i) : 0x20);
    return out;
  }

  function tapHeader(h) {
    var out = new Uint8Array(17);
    out[0] = h.type;
    out.set(tapeName(h.name), 1);
    out[11] = h.length & 0xff;
    out[12] = (h.length >> 8) & 0xff;
    out[13] = h.param1 & 0xff;
    out[14] = (h.param1 >> 8) & 0xff;
    out[15] = h.param2 & 0xff;
    out[16] = (h.param2 >> 8) & 0xff;
    return out;
  }

  function buildTap(blocks) {
    var n = 0;
    blocks.forEach(function (b) { n += b.length; });
    var out = new Uint8Array(n);
    var at = 0;
    blocks.forEach(function (b) { out.set(b, at); at += b.length; });
    return out;
  }

  // The digits of a number, as character codes.
  function digits(n) { return String(n).split('').map(function (c) { return c.charCodeAt(0); }); }

  // Line 10: [BORDER VAL "0":] CLEAR VAL "clear": LOAD "" CODE : [LOAD ""
  // SCREEN$ :] RANDOMIZE USR VAL "start". VAL "..." keeps the line free of
  // the hidden five-byte numbers. loads: how many CODE blocks it loads (two
  // with the song apart, 15.10.4); screen: the listening tape's screen
  // (EXP-015), with the border black, the screen loaded last: the ROM
  // prints "Bytes: name" on the bottom lines for each CODE header it finds,
  // and the screen's own block then loads over it (CLEAR clears the
  // screen, so the screen comes after CLEAR). check: a banked mixed-form
  // song (mixed-player-spec.md 9.9): IF USR VAL "start" THEN PRINT "Needs a
  // 128K" in RANDOMIZE's place; the code returns BC = 0 after the music and
  // not 0 where the machine cannot page. screen 'packed': the screen comes
  // packed in the code (EXP-015), so the border is set black and nothing
  // more is loaded for it.
  // start may be the text inside VAL's quotes, as bytes (the one-block
  // form's PROG sum); line, the line's number (10 unless given).
  function basicLoader(clear, start, loads, screen, check, line) {
    var load = [];
    for (var i = 0; i < (loads === undefined ? 1 : loads); i++) load.push(TOKEN.LOAD, 0x22, 0x22, TOKEN.CODE, 0x3a);
    if (screen && screen !== 'packed') load.push(TOKEN.LOAD, 0x22, 0x22, TOKEN.SCREEN, 0x3a);
    var border = screen ? [TOKEN.BORDER, TOKEN.VAL, 0x22, 0x30, 0x22, 0x3a] : [];
    var run = [check ? TOKEN.IF : TOKEN.RANDOMIZE, TOKEN.USR, TOKEN.VAL, 0x22].concat(Array.isArray(start) ? start : digits(start), [0x22]);
    if (check) run = run.concat([TOKEN.THEN, TOKEN.PRINT, 0x22], NEEDS_128K.split('').map(function (c) { return c.charCodeAt(0); }), [0x22]);
    var text = border.concat([TOKEN.CLEAR, TOKEN.VAL, 0x22], digits(clear), [0x22, 0x3a], load, run, [0x0d]);
    var number = line === undefined ? 10 : line;
    return Uint8Array.from([number >> 8, number & 0xff, text.length & 0xff, text.length >> 8].concat(text));
  }

  function join(parts) {
    var n = 0;
    parts.forEach(function (p) { n += p.length; });
    var out = new Uint8Array(n);
    var at = 0;
    parts.forEach(function (p) { out.set(p, at); at += p.length; });
    return out;
  }

  function exportTap(song, options) {
    var o = options || {};
    var sp = formats.buildSpectrum(song, { target: o.target, form: o.form, tapAddress: o.tapAddress, songAddress: o.songAddress, bars: o.bars });
    if (!sp.ok) return { ok: false, error: sp.error, id: sp.id, values: sp.values };
    // A form the user chose (import-export.md 3.1) is never swapped
    // silently: if it cannot hold the song, the export says why and names
    // the nearest form that plays it exactly.
    if (o.form && sp.form !== o.form) {
      var cannotCompact = o.form === 'compact';
      return {
        ok: false, id: 'export.form-cannot', error: 'The ' + o.form + ' form cannot hold this song.',
        values: { form: o.form, nearest: sp.form, reason: cannotCompact ? (sp.compactReasonId || 'too-big') : 'too-big', detail: cannotCompact && sp.compactReasonValues ? sp.compactReasonValues : {} }
      };
    }
    var name = o.name === undefined ? (song.title || 'music') : o.name;
    var players = App.players;
    // The machine it is for (FMT-043): each CODE header's second parameter,
    // and the one-block tape's run line.
    var mark = formats.machineMark(sp.target);
    // The screen and the song bar (EXP-015): the build with the bar where
    // it can have one, else the plain picture.
    var bar = o.bar === false ? { made: false, why: 'asked' } : songBar(sp, !App.core.playsOnce(song));
    var screen = o.bar === false ? null : bar.made ? bar.screen : App.presets.tapeScreen();
    // The screen packed by our own packer (EXP-015), carried in the packed
    // code block where there is room; not where nothing is packed.
    var screenPacked = screen && o.pack !== false && formats.packBytes ? formats.packBytes(screen) : null;
    var songPlayer = sp.playerBuild;   // the song's player as built, before the bar's call is added
    if (bar.made) sp = bar.sp;
    // A banked stream's bank blocks as they are, and packed where that
    // makes the .tap smaller (15.5): both are made, the smaller kept.
    var plainSegs = bankSegments(sp.banks, false);
    var made = makeTap(plainSegs, false);
    if (made.ok === false) return made;
    var unpackedTap = made.plainTap;
    if (o.pack !== false && sp.banks.length) {
      var packedSegs = bankSegments(sp.banks, true, sp.origin + sp.code.length);
      if (packedSegs.some(function (x) { return x.packed; })) {
        var withBanks = makeTap(packedSegs, true);
        if (withBanks.ok !== false && withBanks.bytes.length < made.bytes.length) made = withBanks;
      }
    }
    var codeStart = made.codeStart;
    var pack = made.pack;
    var usePacked = made.usePacked;
    var screenOnly = made.screenOnly;
    var packedBanks = made.segs.filter(function (x) { return x.packed; }).length;
    var chosenTap = made.bytes;
    var one = made.one && made.one.ok ? made.one : null;
    // Which tape was written: { blocks: 1, packed, program, code, floor } or
    // { blocks: 2, why } (why: 'margin' where the one block was asked for
    // and the code lies below its floor, with that floor; null where it was
    // not asked for).
    var tape = one ? { blocks: 1, packed: one.packed, program: one.program, code: one.code, floor: one.floor, margin: PROG_MARGIN }
      : { blocks: 2, why: made.one ? made.one.why : null, floor: made.one ? made.one.floor : null };

    function makeTap(segs, banksPacked) {
      var codeStart = sp.origin;
      var code = sp.code;
      if (segs.length) {
        // The bank loader goes just below the player, its table after it,
        // then nothing until the player. With packed bank blocks, the loader
        // that unpacks them, and where each block loads in its bank.
        var table = [segs.length];
        segs.forEach(function (b) {
          table.push(b.bank, b.bytes.length & 0xff, b.bytes.length >> 8);
          if (banksPacked) table.push(b.load & 0xff, b.load >> 8);
        });
        var loader = banksPacked || sp.needs128 ? loaderFor(sp.origin, banksPacked, !!sp.needs128, table.length) : players.banks;
        if (!loader) return { ok: false, error: 'The bank loader cannot be made.' };
        var gap = sp.origin - loader.labels.table - table.length;
        if (gap < 0) return { ok: false, error: 'The bank loader does not fit below the player.' };
        code = join([loader.bytes || players.bytesOf(loader), Uint8Array.from(table), new Uint8Array(gap), sp.code]);
        codeStart = loader.origin;
      }
      // The code block as it is, or packed (compact-player-spec.md 15.5) when
      // the file comes out smaller: the packed bytes, then the unpacker, loaded
      // so that the packed bytes end past where the unpacked ones will end
      // (the in-place margin); BASIC runs the unpacker, which unpacks the
      // player and song into place and goes on to the program.
      var apart = sp.songBlock || null;
      // Nothing may load below the floor: BASIC and the loader need the
      // memory under it (a CLEAR lower than that is refused or crashes).
      // An address chosen below it is refused even where the form chosen
      // does not use it.
      var floor = tapFloor(apart || (o.songAddress !== undefined && o.songAddress !== null) ? 2 : 1, !!screen, bar.made, !!sp.needs128);
      var chosenLow = [o.tapAddress, o.songAddress].some(function (a) { return Number.isInteger(a) && a < floor; });
      if (chosenLow || (apart ? Math.min(codeStart, apart.address) : codeStart) < floor) {
        return { ok: false, id: 'export.tap.too-low', values: { addr: floor }, error: 'A .tap cannot start below ' + floor + '.' };
      }
      // screenIn: the block carries the screen packed (no screen block).
      function tapOf(load, block, usr, screenIn) {
        var basic = basicLoader((apart ? Math.min(codeStart, apart.address) : codeStart) - 1, usr, apart ? 2 : 1, screenIn ? 'packed' : !!screen, !!sp.needs128);
        var list = [];
        list.push(tapBlock(0x00, tapHeader({ type: 0, name: name, length: basic.length, param1: 10, param2: basic.length })));
        list.push(tapBlock(0xff, basic));
        list.push(tapBlock(0x00, tapHeader({ type: 3, name: name, length: block.length, param1: load, param2: mark.code })));
        list.push(tapBlock(0xff, block));
        if (apart) {
          list.push(tapBlock(0x00, tapHeader({ type: 3, name: name, length: apart.bytes.length, param1: apart.address, param2: mark.code })));
          list.push(tapBlock(0xff, apart.bytes));
        }
        if (screen && !screenIn) list = list.concat(screenBlocks(name, screen, mark.code));
        segs.forEach(function (b) { list.push(tapBlock(0xff, b.bytes)); });
        return buildTap(list);
      }
      // Two packed blocks: the player's with the unpacker after it, then the
      // song's, each loaded where it unpacks in place.
      function tapOfTwo(pk) {
        var basic = basicLoader(Math.min(pk.load, pk.song.load, codeStart, apart.address) - 1, pk.usr, 2, pk.screen ? 'packed' : !!screen);
        return buildTap([
          tapBlock(0x00, tapHeader({ type: 0, name: name, length: basic.length, param1: 10, param2: basic.length })),
          tapBlock(0xff, basic),
          tapBlock(0x00, tapHeader({ type: 3, name: name, length: pk.block.length, param1: pk.load, param2: mark.code })),
          tapBlock(0xff, pk.block),
          tapBlock(0x00, tapHeader({ type: 3, name: name, length: pk.song.block.length, param1: pk.song.load, param2: mark.code })),
          tapBlock(0xff, pk.song.block)
        ].concat(screen && !pk.screen ? screenBlocks(name, screen, mark.code) : []));
      }
      var plainTap = tapOf(codeStart, code, codeStart);
      // The code as it is, then the unpacker and the screen packed (EXP-015),
      // the unpacker unpacking the screen alone and going on to the program:
      // { block, usr, unpacker, screen } or null where it lands on the song
      // apart or past #C000.
      function plainWithScreen() {
        if (!screenPacked || !formats.z80asm || !App.players.sources || !App.players.sources.unpack) return null;
        var at = codeStart + code.length;
        var asm = function (screenAt) { return formats.z80asm.assemble(App.players.sources.unpack, { defines: { ORIGIN: at, PACKED: screenAt, DEST: SCREEN_AT, GO: codeStart, HIDE: true } }).bytes; };
        var screenAt = at + asm(0).length;
        var end = screenAt + screenPacked.length;
        if (end > PACK_TOP || (apart && apart.address < end && at < apart.address + apart.bytes.length)) return null;
        var stub = asm(screenAt);
        return { block: join([code, stub, screenPacked]), usr: at, unpacker: stub.length, screen: screenPacked.length };
      }
      var packedTap = null;
      // The song apart (15.10.4): each of the two blocks packed, and one
      // unpacker run that unpacks the player, then the song (ADR-0025).
      var pack = o.pack === false ? null : apart ? packedApart(code, codeStart, apart, screenPacked) : packedBlock(code, codeStart, screenPacked);
      if (pack && pack.song) packedTap = tapOfTwo(pack);
      else if (pack) packedTap = tapOf(pack.load, pack.block, pack.usr, pack.screen > 0);
      var ps = o.pack === false || (pack && pack.screen) ? null : plainWithScreen();
      var screenTap = ps ? tapOf(codeStart, ps.block, ps.usr, true) : null;
      var usePacked = !!packedTap && packedTap.length < plainTap.length && !(screenTap && screenTap.length < packedTap.length);
      var useScreen = !usePacked && !!screenTap && screenTap.length < plainTap.length;
      // One BASIC block (10.2), where it is asked for and the code's
      // address passes the margin rule (point 6); else the two-block .tap.
      var one = o.oneBlock ? oneBlockTap() : null;
      function oneBlockTap() {
        var low = apart ? Math.min(codeStart, apart.address) : codeStart;
        // The screen packed in line 1 (EXP-015) where the margin rule still
        // holds with it (no LOAD for it, so no header work space); else, so
        // that the tape stays one block, line 1 without it and the screen
        // as SCREEN$, as before.
        var line1 = null;
        var prog = null;
        var floor = null;
        [screenPacked, null].some(function (scr) {
          line1 = lineOneCode(code, codeStart, codeStart, apart, o.pack === false, scr);
          if (!line1) return true;
          prog = join([remLine(line1.code), basicLoader(low - 1, PROG_TEXT, 0, line1.screen ? 'packed' : !!screen, !!sp.needs128, mark.line)]);
          floor = oneBlockFloor(prog.length, !!screen && !line1.screen, bar.made);
          return low >= floor;
        });
        if (!line1) return { ok: false, why: 'sources' };
        if (low < floor) return { ok: false, why: 'margin', floor: floor, program: prog.length };
        var list = [tapBlock(0x00, tapHeader({ type: 0, name: name, length: prog.length, param1: mark.line, param2: prog.length })), tapBlock(0xff, prog)];
        if (screen && !line1.screen) list = list.concat(screenBlocks(name, screen, mark.code));
        segs.forEach(function (b) { list.push(tapBlock(0xff, b.bytes)); });
        return { ok: true, bytes: buildTap(list), packed: line1.packed, screen: line1.screen ? screenPacked.length : 0, program: prog.length, code: line1.code.length, floor: floor };
      }
      var chosen = one && one.ok ? one.bytes : usePacked ? packedTap : useScreen ? screenTap : plainTap;
      return { codeStart: codeStart, pack: pack, usePacked: usePacked && !(one && one.ok), screenOnly: useScreen && !(one && one.ok) ? ps : null, plainTap: plainTap, bytes: chosen, segs: segs, one: one };
    }

    // What the ready check says: the size (export.fits), the form and why,
    // and the loop that does not settle (stream-player-spec.md section 2).
    // The player's size is the song's player alone, without the bar's call
    // (the bar is the tape's, not the song's: the game exports have none).
    var player = songPlayer;
    var notes = [{ id: 'fits', values: { song: sp.bytes - sp.playerBuild.size, player: player.size } }];
    // A form chosen that is larger than the smallest says by how much (help text AG).
    var otherForm = sp.form === 'compact' ? 'stream' : 'compact';
    var both = sp.sizes.compact !== null && sp.sizes.stream !== null;
    var larger = o.form && both ? sp.sizes[sp.form] - sp.sizes[otherForm] : 0;
    // The one complete player (EXP-044, help text CB): its size, no form or why.
    if (sp.form === 'mixed') notes.push({ id: 'form-one', values: { n: player.size } });
    else if (larger > 0) notes.push({ id: 'form-chosen', values: { form: sp.form, n: larger } });
    else if (sp.why === 'asked') notes.push({ id: 'form-asked', values: { form: sp.form } });
    // Chosen for the memory it takes while playing (EXP-008) though its
    // file is the larger: the memory saved, and the extra bytes of the file.
    else if (both && sp.sizes[sp.form] > sp.sizes[otherForm]) notes.push({ id: 'form-memory', values: { form: sp.form, n: sp.memory[otherForm] - sp.memory[sp.form], file: sp.sizes[sp.form] - sp.sizes[otherForm] } });
    else if (sp.player === 'lite') notes.push({ id: 'form-lite', values: { n: player.size } });
    else if (sp.form === 'compact') notes.push({ id: 'form-compact', values: { n: sp.sizes.stream - sp.sizes.compact } });
    else if (sp.why === 'compact-cannot') notes.push({ id: 'form-stream-cannot', values: { reason: sp.compactReasonId, detail: sp.compactReasonValues } });
    else if (sp.why === 'compact-too-big') notes.push({ id: 'form-stream-big', values: {} });
    else notes.push({ id: 'form-stream', values: { n: sp.sizes.compact - sp.sizes.stream } });
    // The player carries only what the song uses (EXP-011).
    if (sp.trimmed > 0) notes.push({ id: 'trimmed', values: { n: sp.trimmed } });
    // The XAY 1.5 savings the search kept (15.7).
    if (sp.items && sp.items.length) notes.push({ id: 'xay-items', values: { items: sp.items } });
    // True tempo (EDT-020): the bytes it costs, when it costs any (17.2.5).
    if (sp.tempoCost > 0) notes.push({ id: 'tempo-cost', values: { n: sp.tempoCost } });
    if (sp.buzzMovesShared > 0) notes.push({ id: 'buzz-moves-shared', values: { n: sp.buzzMovesShared } });
    // Packed: how much smaller the file is (a stand-in until worded).
    var saved = unpackedTap.length - chosenTap.length;
    var anyPacked = usePacked || packedBanks > 0 || !!(one && one.packed) || !!screenOnly;
    if (anyPacked) notes.push({ id: 'packed', values: { n: saved } });
    if (sp.banks.length) notes.push({ id: 'banks', values: { n: sp.banks.length } });
    // A stream long enough for the banks keeps its player in its usual
    // place, under them: an address chosen is not used, and that is said.
    if (sp.banks.length && o.tapAddress !== undefined && o.tapAddress !== null && o.tapAddress !== sp.origin) notes.push({ id: 'address-dropped', values: { addr: sp.origin } });
    if (!sp.loop.settles) notes.push({ id: 'loop-unsettled', values: {} });
    return { ok: true, bytes: chosenTap, form: sp.form, notes: notes, spectrum: sp, bar: barFigures(bar), tape: tape,
      packed: !anyPacked ? null : one ? { load: null, usr: null, packed: null, unpacker: 0, margin: 0, saved: saved, songLoad: null, main: one.packed, banks: packedBanks, screen: one.screen } : usePacked ? { load: pack.load, usr: pack.usr, packed: pack.packedLength, unpacker: pack.unpacker, margin: pack.margin, saved: saved,
        songLoad: pack.song ? pack.song.load : null, main: true, banks: packedBanks, screen: pack.screen }
        : { load: codeStart, usr: screenOnly ? screenOnly.usr : codeStart, packed: null, unpacker: screenOnly ? screenOnly.unpacker : 0, margin: 0, saved: saved, songLoad: null, main: false, banks: packedBanks,
          screen: screenOnly ? screenOnly.screen : 0 } };
  }

  // ---------------------------------------------------------------- the song bar

  // The screen block: a CODE header for 6,912 bytes at 16,384, as
  // LOAD "" SCREEN$ reads it, then the picture.
  var SCREEN_AT = 16384;
  var SCREEN_BYTES = 6912;
  // The screen's two blocks on tape: header and data, each with its
  // length, flag and checksum [C: (2 + 1 + 17 + 1) + (2 + 1 + 6,912 + 1)].
  var SCREEN_TAPE = 21 + SCREEN_BYTES + 4;
  function screenBlocks(name, screen, code) {
    return [tapBlock(0x00, tapHeader({ type: 3, name: name, length: SCREEN_BYTES, param1: SCREEN_AT, param2: code })), tapBlock(0xff, screen)];
  }

  // Where the bar is on the screen (board desktop-216c variant A).
  var BAR = Object.freeze({
    ROWS: [14, 15],                   // character rows
    // the colours of those rows, set once in the picture: [first column, last, attribute]
    COLOURS: [[0, 3, 0x47], [5, 26, 0x41], [28, 31, 0x07]],   // bright white, bright blue, white, all on black
    LINE_Y: 119, LINE_FROM: 41, LINE_TO: 214,                 // the thin centre line
    TIME_Y: 116,                      // the clock's top row (7 rows)
    CLOCK_X: 7, CLOCK_X_LONG: 1,      // the time remaining: m:ss, or mm:ss for a song of 10 minutes or more (both end at x 27)
    // the infinity mark right of the bar, for a song that loops: x 224 to
    // 236 on the digits' rows 116 to 122, where the total was; the first
    // byte the routine never clears (at the loop it clears from the loop
    // point's column to x 223); character columns 28 and 29 of rows 14 and
    // 15 are coloured bright white for it, as columns 0 to 3
    MARK_X: 224, MARK_Y: 116, MARK_ROWS: 7, MARK_COLUMNS: [28, 29],
    DIGIT: 6, COLON: 4,               // advances, in pixels
    LONG: 600,                        // seconds from which the minutes take two digits
    LONGEST: 6000                     // 100 minutes: the times have two minute digits at most
  });
  var CLOCK_TOP = 65536;              // the bar's two clocks are 16 bits (bar.asm)
  // The seconds clock's pair is the simplest whose count drifts less than
  // this many frames over the longest time the bar shows.
  var DRIFT_FRAMES = 1;

  // The best fractions p / q for num / den, simplest first (Euclid's
  // continued fraction): [[p, q], ...].
  function convergents(num, den) {
    var out = [];
    var p0 = 1, q0 = 0, p1 = 0, q1 = 1;
    while (den) {
      var a = Math.floor(num / den);
      var p = a * p0 + p1;
      var q = a * q0 + q1;
      out.push([p, q]);
      p1 = p0; q1 = q0; p0 = p; q0 = q;
      var r = num - a * den;
      num = den;
      den = r;
    }
    return out;
  }
  // The seconds clock: SEC_ADD a frame against SEC_CMP, SEC_CMP / SEC_ADD
  // the machine's frames a second (its processor clock over the T-states of
  // a frame, ENG-011): 47 against 2,351 on the 128K, 64 against 3,125 on
  // the Pentagon.
  // The machine's own timing, from its row in the table (the frame's
  // T-states, or the clock over the frame rate for a row without them).
  function timingOf(machine) {
    var row = App.core.machines.machine(machine);
    return row && row.cpuClock > 0 && row.frameT > 0 ? { cpuClock: row.cpuClock, tstates: row.frameT } : null;
  }
  function secondsPair(machine) {
    var f = timingOf(machine);
    var rate = f.cpuClock / f.tstates;
    var list = convergents(f.cpuClock, f.tstates);
    for (var i = 0; i < list.length; i++) {
      var p = list[i][0];
      var q = list[i][1];
      if (p + q > CLOCK_TOP) break;
      if (Math.abs(rate - p / q) * BAR.LONGEST < DRIFT_FRAMES || i === list.length - 1) return { add: q, cmp: p };
    }
    return null;
  }
  // The column clock: COL_ADD a frame against FRAMES, so 174 columns take
  // the song's frames; for a song too long for 16 bits the nearest pair that
  // fits.
  function columnPair(frames, columns) {
    if (frames + columns <= CLOCK_TOP) return { add: columns, cmp: frames };
    var best = null;
    convergents(columns, frames).forEach(function (c) { if (c[0] >= 1 && c[0] + c[1] <= CLOCK_TOP) best = { add: c[0], cmp: c[1] }; });
    return best;
  }

  // Where the bar goes back to when the song loops (bar.asm, restart). The
  // bar begins again on the frame a column past its last falls due: after
  // the frames played once, where the column clock is exact. From there the player plays the loop, frames.length - loopFrame
  // frames, and begins again; so the bar is put as it stood that many
  // frames before: on the loop point's frame, m (for a song that loops to
  // its start, frame 0). For it: the last column drawn by m's frame and the
  // column clock's sum after it; the seconds counted and the seconds clock's sum
  // before it (in the frame the bar begins again, the seconds clock runs
  // after the columns). { frame, column, cclock, seconds, sclock }
  function loopPoint(sp, once, cols, columns, secs, start) {
    var again = Math.floor(columns * cols.cmp / cols.add);
    var round = sp.frames.length - sp.loopFrame;
    var m = Math.max(0, Math.min(once - 1, again - round));
    var sum = cols.cmp - 1 + (m + 1) * cols.add;
    var s = m * secs.add + start;
    return { frame: m, column: Math.floor(sum / cols.cmp) - 1, cclock: sum % cols.cmp, seconds: Math.floor(s / secs.cmp), sclock: s % secs.cmp };
  }

  // The shape as the routine reads it: each height less one in 3 bits, in
  // three bytes for each screen byte the bar is in (from x 40), the highest
  // bit in the first, each column's bit at its own pixel there.
  function packShape(heights, block, at) {
    heights.forEach(function (h, i) {
      var x = BAR.LINE_FROM + i;
      for (var b = 0; b < 3; b++) if (((h - 1) >> (2 - b)) & 1) block[at + 3 * ((x >> 3) - (BAR.LINE_FROM >> 3)) + b] |= 0x80 >> (x & 7);
    });
  }

  // A pixel of the screen: its byte (from 16,384) and bit.
  function pixelAt(x, y) { return ((y & 0xc0) << 5) | ((y & 7) << 8) | ((y & 0x38) << 2) | (x >> 3); }
  function plot(screen, x, y) { screen[pixelAt(x, y)] |= 0x80 >> (x & 7); }
  // A time, m:ss or mm:ss, drawn from x on the times' rows in the bar's own
  // digits (glyphs[0] to [9], 7 rows of 5 pixels) and colon.
  function drawTime(screen, seconds, long, x, glyphs, colon) {
    var m = Math.floor(seconds / 60);
    var ss = seconds % 60;
    var text = (long && m < 10 ? '0' : '') + m + ':' + (ss < 10 ? '0' : '') + ss;
    for (var i = 0; i < text.length; i++) {
      var g = text[i] === ':' ? colon : glyphs[text.charCodeAt(i) - 48];
      g.forEach(function (row, k) {
        for (var b = 0; b < 8; b++) if (row & (0x80 >> b)) plot(screen, x + b, BAR.TIME_Y + k);
      });
      x += text[i] === ':' ? BAR.COLON : BAR.DIGIT;
    }
  }

  function songBar(sp, loops) {
    var core = App.core;
    if (!formats.z80asm || !App.players.sources || !App.players.sources.bar || !core.songShape || !App.presets || !App.presets.tapeScreen) {
      throw new Error('The song bar needs src/formats/z80asm.js, src/players/sources.js, src/core/song-shape.js and src/presets/tape-screen.js.');
    }
    // The song played once: its frames before the loop's second time
    // through (core.playingSeconds counts the same).
    var once = sp.loop && sp.loop.carried ? sp.loopFrame : sp.frames.length;
    if (!once) return { made: false, why: 'empty' };
    var f = timingOf(sp.target);
    if (!f) return { made: false, why: 'timing' };
    var heights = core.songShape(sp.frames.slice(0, once));
    var cols = columnPair(once, heights.length);
    var secs = secondsPair(sp.target);
    // The seconds go by on the time played to the nearest second: the
    // seconds clock starts at half its number, so after n frames it has
    // counted (n x SEC_ADD + start) / SEC_CMP, rounded down; the total is
    // that count after the frames played once, and the clock shows the
    // total less the count: the time remaining, 0:00 on the last frame.
    var start = Math.floor(secs.cmp / 2);
    var shows = function (n) { return Math.floor((n * secs.add + start) / secs.cmp); };
    var total = shows(once);
    if (total >= BAR.LONGEST) return { made: false, why: 'long' };
    var loop = loopPoint(sp, once, cols, heights.length, secs, start);
    var left = total - loop.seconds;     // the time remaining from the loop point
    var defines = { FRAMES: cols.cmp, COL_ADD: cols.add, SEC_ADD: secs.add, SEC_CMP: secs.cmp, SEC_START: start, TOTAL_SECS: total,
      LOOP_COL: loop.column, LOOP_CCLOCK: loop.cclock, LOOP_SECS: left, LOOP_SCLOCK: loop.sclock };
    // Only what the song runs (EXP-008): the digits that can change (none
    // left of the total's first), and the loop's part where column 174
    // falls due while the song plays (on the call the column clock's sum,
    // FRAMES - 1 + calls x COL_ADD, reaches 175 x FRAMES).
    [10, 60, 600].forEach(function (s, i) { if (total >= s) defines['DIGITS' + (i + 2)] = true; });
    if (loops || Math.ceil((heights.length * cols.cmp + 1) / cols.add) <= once) defines.LOOPS = true;
    // The loop's clear keeps no pixel of its first byte where it starts at
    // the byte's left edge or at column 0 (x 40, left of the bar, is empty).
    var clearX = BAR.LINE_FROM + loop.column;
    if (defines.LOOPS && (loop.column === 0 || !(clearX & 7))) defines.CLEAR_WHOLE = true;
    // The player's program with the call (BAR), at the same place: 3 bytes
    // longer, its song data after it as before.
    var pb = sp.playerBuild;
    var data = sp.code.subarray(pb.size);
    // (The mixed player is assembled from its own defines, its song apart
    // at SONG_AT among them; its end is player_end.)
    var callFor = function (at) {
      var d = { ORIGIN: pb.origin, BAR: at };
      if (pb.name === 'mixed') d = Object.assign({}, pb.defines, { BAR: at });
      else pb.switches.forEach(function (n) { d[n] = true; });
      return formats.z80asm.assemble(App.players.sources[pb.name], { defines: d });
    };
    var probe = callFor(0);
    var size = (probe.labels.player_end !== undefined ? probe.labels.player_end : probe.labels.song) - probe.labels.program;
    var barAt = pb.origin + size + data.length;
    var made = formats.z80asm.assemble(App.players.sources.bar, { defines: Object.assign({ ORIGIN: barAt }, defines) });
    var B = made.labels;
    var block = Uint8Array.from(made.bytes.subarray(0, B.bar_end - barAt));
    packShape(heights, block, B.shape - barAt);
    // Room: below the banked memory, and clear of the working memory and a
    // song placed apart.
    var end = barAt + block.length;
    var over = function (a0, a1) { return barAt < a1 && a0 < end; };
    if (end > 0xc000 || ((pb.name === 'compact' || pb.name === 'mixed') && pb.work !== null && over(pb.work, pb.work + pb.workSize)) ||
        (sp.songBlock && over(sp.songBlock.address, sp.songBlock.address + sp.songBlock.bytes.length))) return { made: false, why: 'room' };
    var withCall = callFor(barAt);
    var L = withCall.labels;
    var playerBytes = Uint8Array.from(withCall.bytes.subarray(0, size));
    if (sp.songBlock && L.song_address !== undefined) {
      var at = L.song_address - pb.origin;
      playerBytes[at] = sp.songBlock.address & 0xff;
      playerBytes[at + 1] = sp.songBlock.address >> 8;
    }
    var labels = {};
    Object.keys(pb.labels).forEach(function (k) { labels[k] = L[k]; });
    var player = Object.assign({}, pb, { size: size, bytes: playerBytes, hex: null, labels: labels, bar: barAt, barCall: size - pb.size });
    var withBar = Object.assign({}, sp, {
      playerBuild: player,
      code: join([playerBytes, data, block]),
      bytes: sp.bytes + size - pb.size,
      entries: { program: L.program, start: L.start, play: L.play, stop: L.stop, finished: L.finished }
    });
    // The picture: the bar's colours, its centre line, the clock at the
    // song's length and, for a song that loops, the infinity mark (and its
    // colour cells).
    var screen = App.presets.tapeScreen();
    BAR.ROWS.forEach(function (row) {
      BAR.COLOURS.forEach(function (c) { for (var col = c[0]; col <= c[1]; col++) screen[6144 + row * 32 + col] = c[2]; });
    });
    for (var x = BAR.LINE_FROM; x <= BAR.LINE_TO; x++) plot(screen, x, BAR.LINE_Y);
    var glyph = function (lab, n) { return Array.from(made.bytes.subarray(lab - barAt, lab - barAt + n)); };
    var glyphs = [];
    for (var d = 0; d < 10; d++) glyphs.push(glyph(B.font + 7 * d, 7));
    var colon = glyph(B.colon, 7);
    var long = total >= BAR.LONG;
    drawTime(screen, total, long, long ? BAR.CLOCK_X_LONG : BAR.CLOCK_X, glyphs, colon);
    if (loops) {
      BAR.ROWS.forEach(function (row) { BAR.MARK_COLUMNS.forEach(function (col) { screen[6144 + row * 32 + col] = BAR.COLOURS[0][2]; }); });
      var mark = made.bytes.subarray(B.infinity - barAt, B.infinity - barAt + 2 * BAR.MARK_ROWS);
      for (var k = 0; k < BAR.MARK_ROWS; k++) {
        for (var p = 0; p < 16; p++) if ((mark[2 * k + (p >> 3)] << (p & 7)) & 0x80) plot(screen, BAR.MARK_X + p, BAR.MARK_Y + k);
      }
    }
    return {
      made: true, sp: withBar, screen: screen, at: barAt, size: block.length,
      code: B.digits - barAt, state: B.font - B.digits, digits: B.shape - B.font, shape: B.bar_end - B.shape,
      frames: once, columns: cols, seconds: Object.assign({ start: start }, secs), total: total, loops: !!loops, heights: heights, labels: B,
      loop: { frame: loop.frame, column: loop.column, seconds: left }
    };
  }
  function barFigures(b) {
    if (!b.made) return { made: false, why: b.why };
    return { made: true, at: b.at, size: b.size, code: b.code, state: b.state, digits: b.digits, shape: b.shape, frames: b.frames,
      columns: b.columns, seconds: b.seconds, total: b.total, loops: b.loops, heights: b.heights, labels: b.labels, loop: b.loop, stack: BAR_STACK };
  }

  // A banked stream's bank blocks (15.5): { bank, bytes, load, packed }.
  // Packed, a block is loaded into main memory at `scratch`, past the end
  // of the player and the stream's header, and unpacked from there into
  // its bank at #C000: nothing there is in use until the music starts, so
  // a block may fill its whole bank (in place it could not, with its
  // margin). Only where it is smaller and the packed bytes end below #C000.
  var BANK_AT = 0xc000;
  function bankSegments(banks, packIt, scratch) {
    return banks.map(function (b) {
      var seg = { bank: b.bank, bytes: b.bytes, load: BANK_AT, packed: false };
      if (!packIt || !formats.packBytes) return seg;
      var p = formats.packBytes(b.bytes);
      if (p.length < b.bytes.length && scratch + p.length <= BANK_AT) { seg.bytes = p; seg.load = scratch; seg.packed = true; }
      return seg;
    });
  }
  // The bank loader that unpacks its blocks (banks.asm with PACKED), or
  // that first checks for 128K paging (CHECK128, a banked mixed-form song,
  // mixed-player-spec.md 9.9), or both, at the prebuilt loader's place,
  // just below the player. A player placed above its usual place (the
  // mixed form's banked song at an address chosen) has the loader and its
  // table (tableLength bytes) straight below it, nothing between, so the
  // code below the player stays as short as at the usual place.
  var LOADER_PLAYER = 0x6000;   // the player's usual place below which the prebuilt loader sits (PLAYER in banks.asm)
  function loaderFor(player, packIt, check, tableLength) {
    if (!formats.z80asm || !App.players.sources || !App.players.sources.banks) return null;
    var base = App.players.banks;
    var d = { ORIGIN: base.origin, PLAYER: player };
    if (packIt) d.PACKED = true;
    if (check) d.CHECK128 = true;
    var made = formats.z80asm.assemble(App.players.sources.banks, { defines: d });
    if (player !== LOADER_PLAYER && player - (made.labels.table - made.origin) - tableLength > base.origin) {
      d.ORIGIN = player - (made.labels.table - made.origin) - tableLength;
      made = formats.z80asm.assemble(App.players.sources.banks, { defines: d });
    }
    return { origin: made.origin, labels: made.labels, bytes: made.bytes };
  }

  // The highest address the packed block and its unpacker may reach: the
  // top of the memory that is always paged in (#C000; banks start there).
  var PACK_TOP = 0xc000;

  // The unpacker for an absolute-address .tap (defines as unpack.asm
  // names them), and with the loading screen's packed bytes straight after
  // it (EXP-015) where they end at or below #C000: { stub, screenAt } with
  // screenAt null where the screen is not carried (none given, or no room).
  // The screen unpacks first, before anything it could be in the way of.
  function unpackerWith(defines, scr) {
    var asm = function (d) { return formats.z80asm.assemble(App.players.sources.unpack, { defines: d }).bytes; };
    if (scr) {
      var len = asm(Object.assign({ SCREEN: 0 }, defines)).length;
      var at = defines.ORIGIN + len;
      if (at + scr.length <= PACK_TOP) return { stub: asm(Object.assign({ SCREEN: at }, defines)), screenAt: at };
    }
    return { stub: asm(defines), screenAt: null };
  }

  // The code block packed, with the unpacker after it (and the screen
  // packed after that, scr, where it fits), or null where it does not fit:
  // { load, usr, block, packedLength, unpacker, margin, screen } (screen,
  // the screen's packed bytes carried, 0 for none).
  function packedBlock(code, start, scr) {
    if (!formats.packBytes || !formats.z80asm || !App.players.sources || !App.players.sources.unpack) return null;
    var packed = formats.packBytes(code);
    var margin = formats.packMargin(packed, code.length);
    var load = start + code.length + margin - packed.length;
    if (load < start) return null;
    var at = load + packed.length;
    var un = unpackerWith({ ORIGIN: at, PACKED: load, DEST: start, GO: start }, scr);
    var stub = un.stub;
    if (at + stub.length > PACK_TOP) return null;
    var tail = un.screenAt !== null ? scr : new Uint8Array(0);
    var block = join([packed, stub, tail]);
    return { load: load, usr: at, block: block, packedLength: packed.length, unpacker: stub.length, margin: margin, screen: tail.length };
  }

  // The player's block and the song's block apart (15.10.4), each packed
  // and loaded where it unpacks in place, the unpacker after the player's
  // packed bytes; null where any of it would land on something still needed
  // (the unpacker on the song, the song's packed bytes on the player) or
  // past the memory a .tap loads into.
  // With scr, the screen packed after the unpacker where it lands on
  // neither the song's packed block (loaded after it) nor past #C000.
  function packedApart(code, start, apart, scr) {
    if (!formats.packBytes || !formats.z80asm || !App.players.sources || !App.players.sources.unpack) return null;
    var p1 = formats.packBytes(code);
    var p2 = formats.packBytes(apart.bytes);
    var load1 = start + code.length + formats.packMargin(p1, code.length) - p1.length;
    var load2 = apart.address + apart.bytes.length + formats.packMargin(p2, apart.bytes.length) - p2.length;
    if (load1 < start || load2 < apart.address) return null;
    var at = load1 + p1.length;
    var defs = { ORIGIN: at, PACKED: load1, DEST: start, GO: start, PACKED2: load2, DEST2: apart.address };
    var over = function (a, b) { return a[0] < b[1] && b[0] < a[1]; };
    var un = unpackerWith(defs, scr);
    if (un.screenAt !== null && over([un.screenAt, un.screenAt + scr.length], [load2, load2 + p2.length])) un = unpackerWith(defs, null);
    var stub = un.stub;
    var tail = un.screenAt !== null ? scr : new Uint8Array(0);
    var unp = [at, at + stub.length];
    var packedSong = [load2, load2 + p2.length];
    var player = [start, start + code.length];
    var song = [apart.address, apart.address + apart.bytes.length];
    if (over(unp, song) || over(unp, packedSong) || over(packedSong, player) || over([load1, at], packedSong)) return null;
    if (unp[1] > PACK_TOP || packedSong[1] > PACK_TOP || song[1] > PACK_TOP) return null;
    var block = join([p1, stub, tail]);
    return { load: load1, usr: at, block: block, packedLength: p1.length, unpacker: stub.length, screen: tail.length, song: { load: load2, block: p2 } };
  }

  formats.tapBlock = tapBlock;
  formats.tapHeader = tapHeader;
  formats.buildTap = buildTap;
  formats.tapBasicLoader = basicLoader;
  formats.tapFloor = tapFloor;
  // The one-block form's figures (10.2): the program's allowed move, the
  // code's place in it, and its floor for a program of a given length.
  formats.TAP_ONE_BLOCK = Object.freeze({ margin: PROG_MARGIN, codeAt: CODE_AT, valRoom: VAL_PROG_ROOM, floor: oneBlockFloor });
  formats.exportTap = exportTap;
  formats.songBar = songBar;
  formats.TAP_BAR = BAR;
  // The stack the .tap's floor counts below the code: the players' own, and the program's with the song bar.
  formats.TAP_STACKS = Object.freeze({ player: PLAYER_STACK, bar: BAR_STACK });
})();
