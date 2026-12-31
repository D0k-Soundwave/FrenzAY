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
  // family it plays on and how it reaches the chip, the form of song data
  // it reads, and its prebuilt players in this folder (whole: every part;
  // lite: without the five rarer effects, compact-player-spec.md 10.4).
  // The exporters find a player here, by family and form. Both write the
  // chip through ports #FFFD (select) and #BFFD (write) [M: compact.asm
  // and stream.asm, write_regs, 13 December 2026].
  var SPECTRUM_PORTS = Object.freeze({ by: 'ports', select: 0xFFFD, write: 0xBFFD });
  var LIST = Object.freeze([
    Object.freeze({ id: 'compact', form: 'compact', processor: 'Z80', family: 'spectrum', access: SPECTRUM_PORTS,
      whole: 'compact', lite: 'compactLite', source: 'compact.asm', spec: 'compact-player-spec.md' }),
    Object.freeze({ id: 'stream', form: 'stream', processor: 'Z80', family: 'spectrum', access: SPECTRUM_PORTS,
      whole: 'stream', lite: null, source: 'stream.asm', spec: 'stream-player-spec.md' })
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
  // The player a prebuilt one ('compact', 'compactLite', 'stream') is of, or null.
  // No key (the one complete player's build, EXP-044) is no listed player,
  // though a player without a lite build has null for it.
  players.ofBuild = function (key) {
    if (key === null || key === undefined) return null;
    for (var i = 0; i < LIST.length; i++) if (LIST[i].whole === key || LIST[i].lite === key) return LIST[i];
    return null;
  };

  // A player's bytes, from the hex text its script file holds.
  players.bytesOf = function (player) {
    var hex = player.hex;
    var out = new Uint8Array(hex.length / 2);
    for (var i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
    return out;
  };

  // The .asm text of one game build (players.game.*): its player's lines in
  // game-asm.js, which the four builds of that player share. A line marked
  // {n} at its start is in the builds whose bits n holds: bit 0 the build
  // without the optional parts, 1 with event markers, 2 with the music
  // volume and fade, 3 with both (docs/design/game-extras.md section 4).
  players.gameAsmText = function (build) {
    var variant = (build.parts.indexOf('EVENTS') !== -1 ? 1 : 0) + (build.parts.indexOf('VOLUME') !== -1 ? 2 : 0);
    var out = [];
    players.gameAsm[build.player].split('\n').forEach(function (line) {
      var m = /^\{(\d+)\}/.exec(line);
      if (!m) { out.push(line); return; }
      if (Number(m[1]) & (1 << variant)) out.push(line.slice(m[0].length));
    });
    return out.join('\n');
  };

  // A game build (players.game.*) placed with its block at `origin` and its
  // working memory at `work`, a multiple of 256: the 16-bit addresses
  // listed in `code` move with the block, the bytes listed in `page` with
  // the working memory (docs/design/game-export.md sections 3 and 5).
  players.placeGame = function (player, origin, work) {
    if (work % 256 !== 0) throw new RangeError('the working memory must start at a multiple of 256');
    var out = players.bytesOf(player);
    var d = origin - player.origin;
    player.code.forEach(function (i) {
      var v = (out[i] | (out[i + 1] << 8)) + d;
      out[i] = v & 0xff;
      out[i + 1] = (v >> 8) & 0xff;
    });
    var dp = (work - player.work) >> 8;
    player.page.forEach(function (i) { out[i] = (out[i] + dp) & 0xff; });
    return out;
  };
})();
