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
//              pack: false to keep the code block unpacked }
//     packed   null, or { load, usr, packed, unpacker, margin, saved, main,
//              banks } when anything is packed (compact-player-spec.md
//              15.5): main, the code block packed (load, usr, packed,
//              unpacker and margin are its; else the plain block's load and
//              usr); banks, how many bank blocks are packed; saved, bytes
//              smaller than the .tap with nothing packed
//     notes    [{ id, values }]: what the ready check says (the size, the
//              form and why, and anything to know)
//
// What the file holds, in order:
//   1. a BASIC loader:  10 CLEAR VAL "c": LOAD "" CODE : RANDOMIZE USR VAL "a"
//      started by itself on loading (line 10);
//   2. one code block: the player (program build) and the song data, or,
//      for a stream long enough to need memory banks, the bank loader just
//      below the player, then the player and the stream's header;
//   3. for a banked stream: one code block per segment, which the bank
//      loader loads into its bank at #C000; or, packed where that is
//      smaller, higher in the bank, and unpacks there to #C000.
// Nothing else: no text, no name and no message (EXP-004). The tape
// headers carry the name given (the song's file name), which the Spectrum
// shows while it loads.
//
// Pure: no page. Loaded on first use, with the players.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var formats = App.formats = App.formats || {};

  var TOKEN = { CLEAR: 0xfd, LOAD: 0xef, CODE: 0xaf, RANDOMIZE: 0xf9, USR: 0xc0, VAL: 0xb0 };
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
  function tapFloor(loads) {
    var end = BASIC_START + basicLoader(65535, 65535, loads).length + VARS_END + EDIT_LINE + LOAD_ROOM + VAL_ROOM;
    var low = end + ROM_STACK + STACK_MARKS + PLAYER_STACK;
    return Math.ceil(low / 256) * 256;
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

  // Line 10: CLEAR VAL "clear": LOAD "" CODE : RANDOMIZE USR VAL "start".
  // VAL "..." keeps the line free of the hidden five-byte numbers.
  // loads: how many CODE blocks it loads (two with the song apart, 15.10.4).
  function basicLoader(clear, start, loads) {
    var load = [];
    for (var i = 0; i < (loads || 1); i++) load.push(TOKEN.LOAD, 0x22, 0x22, TOKEN.CODE, 0x3a);
    var text = [TOKEN.CLEAR, TOKEN.VAL, 0x22].concat(digits(clear), [0x22, 0x3a], load,
      [TOKEN.RANDOMIZE, TOKEN.USR, TOKEN.VAL, 0x22], digits(start), [0x22, 0x0d]);
    return Uint8Array.from([0, 10, text.length & 0xff, text.length >> 8].concat(text));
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
    var packedBanks = made.segs.filter(function (x) { return x.packed; }).length;
    var chosenTap = made.bytes;

    function makeTap(segs, banksPacked) {
      var codeStart = sp.origin;
      var code = sp.code;
      if (segs.length) {
        // The bank loader goes just below the player, its table after it,
        // then nothing until the player. With packed bank blocks, the loader
        // that unpacks them, and where each block loads in its bank.
        var loader = banksPacked ? packedLoader(sp.origin) : players.banks;
        if (!loader) return { ok: false, error: 'The bank loader cannot be made.' };
        var table = [segs.length];
        segs.forEach(function (b) {
          table.push(b.bank, b.bytes.length & 0xff, b.bytes.length >> 8);
          if (banksPacked) table.push(b.load & 0xff, b.load >> 8);
        });
        var gap = sp.origin - loader.labels.table - table.length;
        if (gap < 0) return { ok: false, error: 'The bank loader does not fit below the player.' };
        code = join([banksPacked ? loader.bytes : players.bytesOf(loader), Uint8Array.from(table), new Uint8Array(gap), sp.code]);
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
      var floor = tapFloor(apart || (o.songAddress !== undefined && o.songAddress !== null) ? 2 : 1);
      var chosenLow = [o.tapAddress, o.songAddress].some(function (a) { return Number.isInteger(a) && a < floor; });
      if (chosenLow || (apart ? Math.min(codeStart, apart.address) : codeStart) < floor) {
        return { ok: false, id: 'export.tap.too-low', values: { addr: floor }, error: 'A .tap cannot start below ' + floor + '.' };
      }
      function tapOf(load, block, usr) {
        var basic = basicLoader((apart ? Math.min(codeStart, apart.address) : codeStart) - 1, usr, apart ? 2 : 1);
        var list = [];
        list.push(tapBlock(0x00, tapHeader({ type: 0, name: name, length: basic.length, param1: 10, param2: basic.length })));
        list.push(tapBlock(0xff, basic));
        list.push(tapBlock(0x00, tapHeader({ type: 3, name: name, length: block.length, param1: load, param2: 32768 })));
        list.push(tapBlock(0xff, block));
        if (apart) {
          list.push(tapBlock(0x00, tapHeader({ type: 3, name: name, length: apart.bytes.length, param1: apart.address, param2: 32768 })));
          list.push(tapBlock(0xff, apart.bytes));
        }
        segs.forEach(function (b) { list.push(tapBlock(0xff, b.bytes)); });
        return buildTap(list);
      }
      // Two packed blocks: the player's with the unpacker after it, then the
      // song's, each loaded where it unpacks in place.
      function tapOfTwo(pk) {
        var basic = basicLoader(Math.min(pk.load, pk.song.load, codeStart, apart.address) - 1, pk.usr, 2);
        return buildTap([
          tapBlock(0x00, tapHeader({ type: 0, name: name, length: basic.length, param1: 10, param2: basic.length })),
          tapBlock(0xff, basic),
          tapBlock(0x00, tapHeader({ type: 3, name: name, length: pk.block.length, param1: pk.load, param2: 32768 })),
          tapBlock(0xff, pk.block),
          tapBlock(0x00, tapHeader({ type: 3, name: name, length: pk.song.block.length, param1: pk.song.load, param2: 32768 })),
          tapBlock(0xff, pk.song.block)
        ]);
      }
      var plainTap = tapOf(codeStart, code, codeStart);
      var packedTap = null;
      // The song apart (15.10.4): each of the two blocks packed, and one
      // unpacker run that unpacks the player, then the song (ADR-0025).
      var pack = o.pack === false ? null : apart ? packedApart(code, codeStart, apart) : packedBlock(code, codeStart);
      if (pack && pack.song) packedTap = tapOfTwo(pack);
      else if (pack) packedTap = tapOf(pack.load, pack.block, pack.usr);
      var usePacked = !!packedTap && packedTap.length < plainTap.length;
      return { codeStart: codeStart, pack: pack, usePacked: usePacked, plainTap: plainTap, bytes: usePacked ? packedTap : plainTap, segs: segs };
    }

    // What the ready check says: the size (export.fits), the form and why,
    // and the loop that does not settle (stream-player-spec.md section 2).
    var player = sp.playerBuild;
    var notes = [{ id: 'fits', values: { song: sp.bytes - player.size, player: player.size } }];
    // A form chosen that is larger than the smallest says by how much (help text AG).
    var otherForm = sp.form === 'compact' ? 'stream' : 'compact';
    var both = sp.sizes.compact !== null && sp.sizes.stream !== null;
    var larger = o.form && both ? sp.sizes[sp.form] - sp.sizes[otherForm] : 0;
    if (larger > 0) notes.push({ id: 'form-chosen', values: { form: sp.form, n: larger } });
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
    var anyPacked = usePacked || packedBanks > 0;
    if (anyPacked) notes.push({ id: 'packed', values: { n: saved } });
    if (sp.banks.length) notes.push({ id: 'banks', values: { n: sp.banks.length } });
    // A stream long enough for the banks keeps its player in its usual
    // place, under them: an address chosen is not used, and that is said.
    if (sp.banks.length && o.tapAddress !== undefined && o.tapAddress !== null && o.tapAddress !== sp.origin) notes.push({ id: 'address-dropped', values: { addr: sp.origin } });
    if (!sp.loop.settles) notes.push({ id: 'loop-unsettled', values: {} });
    return { ok: true, bytes: chosenTap, form: sp.form, notes: notes, spectrum: sp,
      packed: !anyPacked ? null : usePacked ? { load: pack.load, usr: pack.usr, packed: pack.packedLength, unpacker: pack.unpacker, margin: pack.margin, saved: saved,
        songLoad: pack.song ? pack.song.load : null, main: true, banks: packedBanks }
        : { load: codeStart, usr: codeStart, packed: null, unpacker: 0, margin: 0, saved: saved, songLoad: null, main: false, banks: packedBanks } };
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
  // The bank loader that unpacks its blocks (banks.asm with PACKED), at
  // the prebuilt loader's place, just below the player.
  function packedLoader(player) {
    if (!formats.z80asm || !App.players.sources || !App.players.sources.banks) return null;
    var base = App.players.banks;
    var made = formats.z80asm.assemble(App.players.sources.banks, { defines: { PACKED: true, ORIGIN: base.origin, PLAYER: player } });
    return { origin: made.origin, labels: made.labels, bytes: made.bytes };
  }

  // The highest address the packed block and its unpacker may reach: the
  // top of the memory that is always paged in (#C000; banks start there).
  var PACK_TOP = 0xc000;

  // The code block packed, with the unpacker after it, or null where it
  // does not fit: { load, usr, block, packedLength, unpacker, margin }.
  function packedBlock(code, start) {
    if (!formats.packBytes || !formats.z80asm || !App.players.sources || !App.players.sources.unpack) return null;
    var packed = formats.packBytes(code);
    var margin = formats.packMargin(packed, code.length);
    var load = start + code.length + margin - packed.length;
    if (load < start) return null;
    var at = load + packed.length;
    var un = formats.z80asm.assemble(App.players.sources.unpack, { defines: { ORIGIN: at, PACKED: load, DEST: start, GO: start } });
    var stub = un.bytes;
    if (at + stub.length > PACK_TOP) return null;
    var block = new Uint8Array(packed.length + stub.length);
    block.set(packed, 0);
    block.set(stub, packed.length);
    return { load: load, usr: at, block: block, packedLength: packed.length, unpacker: stub.length, margin: margin };
  }

  // The player's block and the song's block apart (15.10.4), each packed
  // and loaded where it unpacks in place, the unpacker after the player's
  // packed bytes; null where any of it would land on something still needed
  // (the unpacker on the song, the song's packed bytes on the player) or
  // past the memory a .tap loads into.
  function packedApart(code, start, apart) {
    if (!formats.packBytes || !formats.z80asm || !App.players.sources || !App.players.sources.unpack) return null;
    var p1 = formats.packBytes(code);
    var p2 = formats.packBytes(apart.bytes);
    var load1 = start + code.length + formats.packMargin(p1, code.length) - p1.length;
    var load2 = apart.address + apart.bytes.length + formats.packMargin(p2, apart.bytes.length) - p2.length;
    if (load1 < start || load2 < apart.address) return null;
    var at = load1 + p1.length;
    var un = formats.z80asm.assemble(App.players.sources.unpack, { defines: { ORIGIN: at, PACKED: load1, DEST: start, GO: start, PACKED2: load2, DEST2: apart.address } });
    var stub = un.bytes;
    var over = function (a, b) { return a[0] < b[1] && b[0] < a[1]; };
    var unp = [at, at + stub.length];
    var packedSong = [load2, load2 + p2.length];
    var player = [start, start + code.length];
    var song = [apart.address, apart.address + apart.bytes.length];
    if (over(unp, song) || over(unp, packedSong) || over(packedSong, player) || over([load1, at], packedSong)) return null;
    if (unp[1] > PACK_TOP || packedSong[1] > PACK_TOP || song[1] > PACK_TOP) return null;
    var block = new Uint8Array(p1.length + stub.length);
    block.set(p1, 0);
    block.set(stub, p1.length);
    return { load: load1, usr: at, block: block, packedLength: p1.length, unpacker: stub.length, song: { load: load2, block: p2 } };
  }

  formats.tapBlock = tapBlock;
  formats.tapHeader = tapHeader;
  formats.buildTap = buildTap;
  formats.tapBasicLoader = basicLoader;
  formats.tapFloor = tapFloor;
  formats.exportTap = exportTap;
})();
