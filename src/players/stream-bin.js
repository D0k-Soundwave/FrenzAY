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
    size: 395,
    hex: (
    '3a5c5b328a61cd3e60cd156020fbcd156028fb1818fb76cd8e603a8961b720083e3fdbfe2fe601c9cd6f6018f3cd6f603a8a6101fd7ff3325c5bed79fbc9af328661328761328961cd3e612a8161227f6101fdff160006ffed5106bfaf5f7afe' +
    '077b20023e3fed79147afe0d20e8c901fdff3e07ed7906bf3e3fed79160806ffed5106bfafed79147afe0b20f1c93a8961b7c03a8661b728063d32866118742a7f617e23fe40384afec0384bfefd2874fefe382c281e3a8b611f30103a8c61cd' +
    '3e612a8d61ed5b81611918d63e01328961c36f603a85613ccd3e612a816118c2d6bf3287615e2356232283612a81611918b03286611819328861b7f205615e231600cd28613a8861e63f5f1608cd2861227f613a8761b7c83d328761c02a8361' +
    '227f61c923c3a2600efdcb3b300a06ffed5106bf7e23ed79147bb720edc93285615f1600219061197efeff200c3a8f615f21906119228161c95f3a5c5be6f8b35fed57ea6861ed57f3f57b325c5b01fd7fed79f1e27861fb2100c0228161c900' +
    '0000000000000000000000'
    ),
    labels: Object.freeze({
    control: 24968,
    finished: 24969,
    play: 24718,
    program: 24576,
    read_pos: 24959,
    replay: 24967,
    replay_ret: 24963,
    saved_bank: 24970,
    seg_base: 24961,
    segment: 24965,
    select_segment: 24894,
    song: 24971,
    start: 24638,
    stop: 24687,
    wait: 24966,
    write_marked: 24872
    })
  });
})();
