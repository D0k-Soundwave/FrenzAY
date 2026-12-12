// SPDX-License-Identifier: 0BSD
// The Z80 players that are copied into exported files, as sources and as
// prebuilt bytes held in script files. Everything in this folder is 0BSD and
// written from our own specifications. Loaded on first use.
// Files in this folder attach their public functions to App.players.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var players = App.players = App.players || {};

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
