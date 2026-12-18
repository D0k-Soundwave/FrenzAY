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
// back. In memory the extra columns are held by address, as in the file
// (mapFor, mapProblem); the cells and the virtual part are still held by
// position until every reader takes addresses, and the project file's one
// adapter (core/project.js) is where the two meet.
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
  function addressOf(n) {
    if (!whole(n)) refuse('channel', n);
    return String(Math.floor(n / CHANNELS) + 1) + LETTERS.charAt(n % CHANNELS);
  }
  // True for a chip channel's address (any chip, any of A, B, C).
  function isAddress(a) {
    var m = typeof a === 'string' ? ADDRESS.exec(a) : null;
    return !!m && LETTERS.indexOf(m[2]) !== -1;
  }
  // The position of the channel at address `a`: 0 for '1A', 5 for '2C'.
  function indexOfAddress(a) {
    if (!isAddress(a)) refuse('channel address', a);
    var m = ADDRESS.exec(a);
    return (Number(m[1]) - 1) * CHANNELS + LETTERS.indexOf(m[2]);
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

  // [{ index, kind, clock }] for each chip: today every chip takes the
  // song's one clock (an absent per-chip field means target.clock).
  function chips(song) {
    var t = song.target;
    var kinds = Array.isArray(t.chipType) ? t.chipType : [];
    var out = [];
    for (var c = 0; c < chipCount(song); c++) out.push({ index: c, kind: kinds[c], clock: t.clock });
    return out;
  }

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
    chipCount: chipCount,
    channelCount: channelCount,
    chips: chips,
    channels: channels,
    channel: channel,
    has: has,
    framesOf: framesOf,
    frameCount: frameCount,
    playable: playable
  });
})();
