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
// Nothing here is saved: the project file holds what it held before
// (target.chips, target.chipType, target.clock and the lists by position),
// and every file ever saved reads through these as it did.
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
  function has(song, n) { return whole(n) && n < channelCount(song); }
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
