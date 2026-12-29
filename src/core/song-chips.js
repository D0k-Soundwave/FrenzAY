// SPDX-License-Identifier: GPL-3.0-or-later
// The song accessors (ENG-016): the one place that answers "which chips and
// channels does this song have, and where is channel n" for every caller.
//
// The position rule: a song's channels are numbered from 0, three to a chip,
// in chip order, so channel n is channel (n mod 3) of chip (n div 3). A
// pattern's `channels` and the song's `extraColumns` are lists in that
// order. This file alone holds the rule; every other file asks it, so that
// a later machine with more channels a chip, or a voice that belongs to no
// chip, changes this file and not the callers.
//
// The address (FMT-030): every channel is named by its chip, counted from
// 1, and its letter: 1A, 1B, 1C, 2A ... The project file stores every
// channel under its address (docs/04-file-formats.md, "Project file"); a
// source that is no chip channel is a letter and a number (v1 the virtual
// part; s1, b1 and d1 are kept for the sampled drum track, the beeper and a
// DAC, not built). addresses(song) lists a song's channel addresses in
// order; addressOf and indexOfAddress turn a position into its address and
// back. In memory every channel is held by address, as in the file, so the
// file needs no conversion: the cells and the virtual part
// (pattern.channels), the extra columns (mapFor, mapProblem) and the
// planner's channel order (song.planner.channels). Every reader of the
// cells goes through the accessors by address (cellsAt, setCellsAt,
// cellAddresses, forEachCells); the screens alone still read through
// positionCells.
//
// Every channel today is one of a chip's tone channels (kind 'tone'). A
// channel the song does not have is refused (RangeError), never guessed.
(function () {
  'use strict';
  var App = window.App = window.App || {};
  var core = App.core = App.core || {};

  // Channels a chip: the AY family's three (A, B, C).
  var CHANNELS = 3;
  // The chip the planner's parts play on (Simple view): the planner fits the
  // parts onto one chip's channels; any other chip is silent in those blocks.
  var PARTS_CHIP = 0;

  function whole(n) { return typeof n === 'number' && Number.isInteger(n) && n >= 0; }
  function refuse(what, n) { throw new RangeError('no ' + what + ' ' + String(n)); }

  // ---------------------------------------------------- the position rule
  // Channel n's chip.
  function chipOf(n) {
    if (!whole(n)) refuse('channel', n);
    return Math.floor(n / CHANNELS);
  }
  // Channel n's place on its chip (0, 1, 2 for A, B, C).
  function placeOf(n) {
    if (!whole(n)) refuse('channel', n);
    return n % CHANNELS;
  }
  // The song's channel number for place `place` of chip `chip`.
  function indexOf(chip, place) {
    if (!whole(chip)) refuse('chip', chip);
    if (!whole(place) || place >= CHANNELS) refuse('channel place', place);
    return chip * CHANNELS + place;
  }
  // How many channels `chips` chips have.
  function channelsFor(chips) { return chips * CHANNELS; }

  // ------------------------------------------------------- the address
  var LETTERS = 'ABC';
  var ADDRESS = /^([1-9][0-9]*)([A-Z])$/;
  // The virtual part's address (UIX-025): the one source today that is no chip channel.
  var VIRTUAL = 'v1';
  // Channel n's address: '1A' for channel 0, '2C' for channel 5.
  var ADDRESS_AT = [];
  function addressOf(n) {
    if (ADDRESS_AT[n] !== undefined) return ADDRESS_AT[n];
    if (!whole(n)) refuse('channel', n);
    var a = String(Math.floor(n / CHANNELS) + 1) + LETTERS.charAt(n % CHANNELS);
    if (n < 64) ADDRESS_AT[n] = a;
    return a;
  }
  // True for a chip channel's address (any chip, any of A, B, C).
  function isAddress(a) {
    var m = typeof a === 'string' ? ADDRESS.exec(a) : null;
    return !!m && LETTERS.indexOf(m[2]) !== -1;
  }
  // The position of the channel at address `a`: 0 for '1A', 5 for '2C'.
  var INDEX_AT = Object.create(null);
  function indexOfAddress(a) {
    if (typeof a === 'string' && INDEX_AT[a] !== undefined) return INDEX_AT[a];
    if (!isAddress(a)) refuse('channel address', a);
    var m = ADDRESS.exec(a);
    var n = (Number(m[1]) - 1) * CHANNELS + LETTERS.indexOf(m[2]);
    INDEX_AT[a] = n;
    return n;
  }
  // The addresses of `chips` chips' channels, in order.
  function addressesFor(chips) {
    var out = [];
    for (var n = 0; n < channelsFor(chips); n++) out.push(addressOf(n));
    return out;
  }

  // ------------------------------------------------------------- a song
  function chipCount(song) { return (song && song.target && song.target.chips) || 1; }
  function channelCount(song) { return channelsFor(chipCount(song)); }

  // [{ index, kind, clock, stereo }] for each chip. A chip's clock is its
  // entry of target.clocks, held only by a song whose chips differ in clock
  // (the song check refuses a list naming one clock for every chip); with
  // no list, every chip takes the song's one clock, target.clock (the first
  // chip's in a list). Its stereo layout is the same way its entry of
  // target.stereos, else target.stereo (ENG-004).
  function chips(song) {
    var t = song.target;
    var kinds = Array.isArray(t.chipType) ? t.chipType : [];
    var clocks = Array.isArray(t.clocks) ? t.clocks : null;
    var stereos = Array.isArray(t.stereos) ? t.stereos : null;
    var out = [];
    for (var c = 0; c < chipCount(song); c++) {
      out.push({
        index: c, kind: kinds[c],
        clock: clocks && clocks[c] !== undefined ? clocks[c] : t.clock,
        stereo: stereos && stereos[c] !== undefined ? stereos[c] : t.stereo
      });
    }
    return out;
  }
  // The clock of each chip in Hz, in chip order (chips' clock).
  function clocks(song) { return chips(song).map(function (x) { return x.clock; }); }
  // The stereo layout of each chip, in chip order (chips' stereo).
  function stereos(song) { return chips(song).map(function (x) { return x.stereo; }); }

  function describe(n) { return { index: n, chip: Math.floor(n / CHANNELS), channel: n % CHANNELS, kind: 'tone' }; }

  // [{ index, chip, channel, kind }] for each channel, in order.
  function channels(song) {
    var out = [];
    for (var n = 0; n < channelCount(song); n++) out.push(describe(n));
    return out;
  }
  // The song's channel addresses, in order: ['1A', '1B', '1C'] on one chip.
  function addresses(song) { return addressesFor(chipCount(song)); }
  function has(song, n) { return whole(n) && n < channelCount(song); }

  // --------------------------------------------- lists held by address
  // A song setting held by address in memory and in the file (the extra
  // columns: song.extraColumns, pattern.extra) names every channel of the
  // song, in order, and nothing else.
  // A map naming each of the song's addresses, in order: fn(address, n).
  function mapFor(song, fn) {
    var out = {};
    addresses(song).forEach(function (a, n) { out[a] = fn(a, n); });
    return out;
  }
  function isMap(x) { return !!x && typeof x === 'object' && !Array.isArray(x); }
  // Null when `map` names exactly the song's addresses, else what is wrong,
  // naming the address.
  function mapProblem(song, map) {
    if (!isMap(map)) return 'must name each channel by its chip and letter (1A, 1B ...)';
    var want = addresses(song);
    var keys = Object.keys(map);
    for (var i = 0; i < keys.length; i++) {
      if (want.indexOf(keys[i]) === -1) return 'names ' + keys[i] + ', which is no channel of the song';
    }
    for (var j = 0; j < want.length; j++) {
      if (!Object.prototype.hasOwnProperty.call(map, want[j])) return 'has no ' + want[j];
    }
    return null;
  }
  // ---------------------------------------------- a pattern's cells
  // A pattern holds its cells by address, in memory as in the project file
  // (FMT-030): `channels` is a map with one list of rows (a cell or null a
  // row) for each of the song's channels, { '1A': rows, '1B': rows, ... },
  // and, when it has notes there, the virtual part at 'v1'. Core reads and
  // replaces them by address through cellsAt and setCellsAt, and so do the
  // formats, conversion, optimise, the allocator and notation; the screens
  // still read them through positionCells, the one live view by position
  // (removed when the last of them takes addresses). cellsFrom makes the
  // held form from lists by position, for core code that builds a pattern
  // from lists; an import builds its patterns by address.
  // The rows of `pattern` at address `a` (a chip channel or v1); null when
  // the pattern holds none there (v1 without notes).
  function cellsAt(pattern, a) {
    if (a !== VIRTUAL) indexOfAddress(a);
    var rows = pattern && pattern.channels ? pattern.channels[a] : null;
    return Array.isArray(rows) ? rows : null;
  }
  // Puts `rows` at address `a`; null at v1 drops the virtual part.
  function setCellsAt(pattern, a, rows) {
    if (a === VIRTUAL) {
      if (rows) pattern.channels[VIRTUAL] = rows; else delete pattern.channels[VIRTUAL];
      return;
    }
    indexOfAddress(a);
    pattern.channels[a] = rows;
  }
  // The chip channels' addresses a pattern holds, in order (1A, 1B ...: a
  // song's channels run on from 1A without a gap; v1 is never one of them).
  function cellAddresses(pattern) {
    var map = pattern && pattern.channels;
    var out = [];
    if (!isMap(map)) return out;
    for (var i = 0; Object.prototype.hasOwnProperty.call(map, addressOf(i)); i++) out.push(addressOf(i));
    return out;
  }
  // Walks the chip channels' rows by address, in order: fn(rows, address, n).
  function forEachCells(pattern, fn) { cellAddresses(pattern).forEach(function (a, n) { fn(cellsAt(pattern, a), a, n); }); }
  // True when fn(rows, address, n) is true for some chip channel.
  function someCells(pattern, fn) { return cellAddresses(pattern).some(function (a, n) { return fn(cellsAt(pattern, a), a, n); }); }
  // The rows of channel n, read at its address (a walk by the song's order).
  function cellsOfChannel(pattern, n) { return cellsAt(pattern, addressOf(n)); }
  // The live view: the chip channels' row lists by position, the very lists
  // the pattern holds (a cell changed through it changes the song); a new
  // list each call, so putting a list at a position changes nothing.
  function positionCells(pattern) { return cellAddresses(pattern).map(function (a) { return pattern.channels[a]; }); }
  // The held form of chip channels' row lists given by position: the list
  // at position n goes to channel n's address.
  function cellsFrom(lists) {
    var out = {};
    lists.forEach(function (rows, n) { out[addressOf(n)] = rows; });
    return out;
  }

  // Where channel n is: { index, chip, channel, kind }; refused if the song
  // has no channel n.
  function channel(song, n) {
    if (!has(song, n)) refuse('channel', n);
    return describe(n);
  }

  // ------------------------------------- frames made for a song's chips
  // A producer's result (the sequencer's, a loop cut) holds `chips`: one
  // list of frames a chip, every list the same length. Both take the
  // result or its `chips` list.
  function listOf(result) { return Array.isArray(result) ? result : result.chips; }
  function framesOf(result, chip) {
    var list = listOf(result);
    if (!whole(chip) || chip >= list.length) refuse('chip', chip);
    return list[chip];
  }
  function frameCount(result) { return listOf(result)[0].length; }
  // The frames as the player takes them: one chip's list for a one-chip
  // song, else the list of chips.
  function playable(list) { return list.length === 1 ? list[0] : list; }

  core.songChips = Object.freeze({
    CHANNELS: CHANNELS,
    PARTS_CHIP: PARTS_CHIP,
    chipOf: chipOf,
    placeOf: placeOf,
    indexOf: indexOf,
    channelsFor: channelsFor,
    VIRTUAL: VIRTUAL,
    addressOf: addressOf,
    isAddress: isAddress,
    indexOfAddress: indexOfAddress,
    addressesFor: addressesFor,
    addresses: addresses,
    mapFor: mapFor,
    isMap: isMap,
    mapProblem: mapProblem,
    cellsAt: cellsAt,
    setCellsAt: setCellsAt,
    cellAddresses: cellAddresses,
    forEachCells: forEachCells,
    someCells: someCells,
    cellsOfChannel: cellsOfChannel,
    positionCells: positionCells,
    cellsFrom: cellsFrom,
    chipCount: chipCount,
    channelCount: channelCount,
    chips: chips,
    clocks: clocks,
    stereos: stereos,
    channels: channels,
    channel: channel,
    has: has,
    framesOf: framesOf,
    frameCount: frameCount,
    playable: playable
  });
  // The one live view by position, for every reader outside core (removed
  // when the last of them takes addresses).
  core.positionCells = positionCells;
})();
