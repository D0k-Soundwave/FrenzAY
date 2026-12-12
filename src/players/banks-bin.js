// SPDX-License-Identifier: 0BSD
// The bank loader of a .tap file whose stream fills memory banks.
// Assembled from banks.asm by scripts/build-players.js with sjasmplus 1.24.0.
// Made by that script: run npm run players after changing the source; never
// edit this file by hand.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var players = App.players = App.players || {};
  players.banks = Object.freeze({
    source: 'banks.asm',
    origin: 24320,
    size: 70,
    hex: (
    '3a5c5b32455f21465f4623c53a5c5be6f8b623cd3a5f5e235623e5dd2100c03eff37cd5605e1c1300b10e03a455fcd3a5fc300603a455fc33a5f01fd7ff3325c5bed79fbc900'
    ),
    labels: Object.freeze({
    first_bank: 24389,
    program: 24320,
    select: 24378,
    table: 24390
    })
  });
})();
