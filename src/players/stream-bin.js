// SPDX-License-Identifier: 0BSD
// The stream player, program build (.tap export).
// Assembled from stream.asm by scripts/build-players.js with sjasmplus 1.24.0.
// Made by that script: run npm run players after changing the source; never
// edit this file by hand.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var players = App.players = App.players || {};
  players.stream = Object.freeze({
    source: 'stream.asm',
    origin: 24576,
    size: 401,
    hex: (
    '3a5c5b329061cd4460cd156020fbcd156028fb1818fb76cd94603a8f61b720083e3fdbfe2fe601c9cd756018f3cd756076cd206020fa3a906101fd7ff3325c5bed79fbc9af328c61328d61328f61cd44612a876122856101fdff160006ffed51' +
    '06bfaf5f7afe077b20023e3fed79147afe0d20e8c901fdff3e07ed7906bf3e3fed79160806ffed5106bfafed79147afe0b20f1c93a8f61b7c03a8c61b728063d328c6118742a85617e23fe40384afec0384bfefd2874fefe382c281e3a91611f' +
    '30103a9261cd44612a9361ed5b87611918d63e01328f61c375603a8b613ccd44612a876118c2d6bf328d615e2356232289612a87611918b0328c611819328e61b7f20b615e231600cd2e613a8e61e63f5f1608cd2e612285613a8d61b7c83d32' +
    '8d61c02a8961228561c923c3a8600efdcb3b300a06ffed5106bf7e23ed79147bb720edc9328b615f1600219661197efeff200c3a95615f21966119228761c95f3a5c5be6f8b35fed57ea6e61ed57f3f57b325c5b01fd7fed79f1e27e61fb2100' +
    'c0228761c9000000000000000000000000'
    ),
    labels: Object.freeze({
    control: 24974,
    finished: 24975,
    play: 24724,
    program: 24576,
    read_pos: 24965,
    replay: 24973,
    replay_ret: 24969,
    saved_bank: 24976,
    seg_base: 24967,
    segment: 24971,
    select_segment: 24900,
    song: 24977,
    start: 24644,
    stop: 24693,
    wait: 24972,
    write_marked: 24878
    })
  });
})();
