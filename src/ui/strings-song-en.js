// SPDX-License-Identifier: GPL-3.0-or-later
// The Song stage's wording (Simple view slice 6, board desktop-21), in
// English. Loaded with the stage the first time it is opened, and joined to
// the table (NFR-008).
//
// Ids from help text N.5 carry the design's words; "plays once", "plays
// twice" and "plays {n} times" are the three forms of simple.block's
// title. The ids below it were settled at the slice 6 review.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  ui.addStrings('en', {
    // Help text N.5
    'simple.song-summary': '{n} blocks · {length} · repeats from {block}',
    'simple.block.once': 'plays once',
    'simple.block.twice': 'plays twice',
    'simple.block.times': 'plays {n} times',
    'simple.add-block': 'Add a block',
    'simple.copy-block': 'Copy block',
    'simple.repeats-from': 'Repeats from',

    // Settled 26 November 2026 (help text N.5)
    'simple.song-summary.one': '{n} block · {length} · repeats from {block}',
    'song.drag': 'Drag blocks to reorder',
    'song.hint': 'Drag a block to move it · pull its edge to repeat it',
    'song.this-song': 'This song',
    'song.length': 'Length',
    'song.blocks': 'Blocks of the song',
    'song.parts': 'Where each part plays',
    'song.copy-name': '{block} copy',
    'song.menu': 'More for {block}',
    'song.menu.earlier': 'Move earlier',
    'song.menu.later': 'Move later',
    'song.menu.more': 'Play once more',
    'song.menu.fewer': 'Play one time fewer',
    'song.menu.rename': 'Rename',
    'song.menu.remove': 'Take out of the song',
    // Help text AI: a tempo change at a block.
    'song.menu.tempo': 'Change tempo here',
    'song.tempo-from': 'From here: {bpm} bpm',
    'song.bar': '{part} in {block}: open in Write'
  });
})();
