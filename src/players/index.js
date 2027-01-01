// SPDX-License-Identifier: 0BSD
// The Z80 players that are copied into exported files, as sources and as
// prebuilt bytes held in script files. Everything in this folder is 0BSD and
// written from our own specifications. Loaded on first use.
// Files in this folder attach their public functions to App.players.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var players = App.players = App.players || {};

  // The list of players (ENG-016): each with its processor, the machine
  // family it plays on and how it reaches the chip, and the form of song
  // data it reads. One today: the complete player (EXP-044), assembled for
  // each export from its source (sources.js). It writes the chip through
  // ports #FFFD (select) and #BFFD (write), as mixed.asm's write_regs does.
  var SPECTRUM_PORTS = Object.freeze({ by: 'ports', select: 0xFFFD, write: 0xBFFD });
  var LIST = Object.freeze([
    Object.freeze({ id: 'mixed', form: 'mixed', processor: 'Z80', family: 'spectrum', access: SPECTRUM_PORTS,
      source: 'mixed.asm', spec: 'mixed-player-spec.md' })
  ]);
  players.LIST = LIST;
  // A player by its id, or null.
  players.player = function (id) {
    for (var i = 0; i < LIST.length; i++) if (LIST[i].id === id) return LIST[i];
    return null;
  };
  // The players of a machine family.
  players.listed = function (family) {
    return LIST.filter(function (p) { return p.family === family; });
  };
  // The player of a family that reads a form of song data, or null.
  players.forForm = function (family, form) {
    for (var i = 0; i < LIST.length; i++) if (LIST[i].family === family && LIST[i].form === form) return LIST[i];
    return null;
  };
  // A player's bytes, from the hex text its script file holds.
  players.bytesOf = function (player) {
    var hex = player.hex;
    var out = new Uint8Array(hex.length / 2);
    for (var i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
    return out;
  };
})();
