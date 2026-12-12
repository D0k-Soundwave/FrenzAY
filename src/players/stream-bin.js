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
    size: 390,
    hex: (
    '3a5c5b328561cd3960cd156020fbcd156028fb1813fb76cd89603a8461b72007afdbfe2fe61fc9f1cd6a603a856101fd7ff3325c5bed79fbc9af328161328261328461cd39612a7c61227a6101fdff160006ffed5106bfaf5f7afe077b20023e' +
    '3fed79147afe0d20e8c901fdff3e07ed7906bf3e3fed79160806ffed5106bfafed79147afe0b20f1c93a8461b7c03a8161b728063d32816118742a7a617e23fe40384afec0384bfefd2874fefe382c281e3a86611f30103a8761cd39612a8861' +
    'ed5b7c611918d63e01328461c36a603a80613ccd39612a7c6118c2d6bf3282615e235623227e612a7c611918b03281611819328361b7f200615e231600cd23613a8361e63f5f1608cd2361227a613a8261b7c83d328261c02a7e61227a61c923' +
    'c39d600efdcb3b300a06ffed5106bf7e23ed79147bb720edc93280615f1600218b61197efeff200c3a8a615f218b6119227c61c95f3a5c5be6f8b35fed57ea6361ed57f3f57b325c5b01fd7fed79f1e27361fb2100c0227c61c9000000000000' +
    '000000000000'
    ),
    labels: Object.freeze({
    control: 24963,
    finished: 24964,
    play: 24713,
    program: 24576,
    read_pos: 24954,
    replay: 24962,
    replay_ret: 24958,
    saved_bank: 24965,
    seg_base: 24956,
    segment: 24960,
    select_segment: 24889,
    song: 24966,
    start: 24633,
    stop: 24682,
    wait: 24961,
    write_marked: 24867
    })
  });
})();
