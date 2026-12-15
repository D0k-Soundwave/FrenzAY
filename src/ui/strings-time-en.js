// SPDX-License-Identifier: GPL-3.0-or-later
// English text for the time bar, the time column, note lengths and the
// time setting (UIX-030, NFR-007). Seconds and bars are always both shown;
// the View menu and Settings say which leads.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  ui.addStrings('en', {
    'time.bars': '{n} bars',
    'time.bars.one': '1 bar',
    'time.pair': '{first} · {second}',

    // The View menu's setting and Settings' own defaults.
    'time.setting.title': 'Time is shown as',
    'time.setting.help': 'Seconds and bars are always both on screen. Pick which one leads (bigger, first); the other sits beside it, smaller.',
    'time.seconds-first': 'Seconds first',
    'time.seconds-first.eg': '0:03.8 · 2 bars. Simple starts here.',
    'time.bars-first': 'Bars first',
    'time.bars-first.eg': '2 bars · 0:03.8. Pro starts here.',
    'time.setting.note': 'One choice for every screen. Changing between Simple and Pro keeps your choice once you have made one.',
    'time.view-title': 'View',
    'time.view-simple-pro': 'Simple or Pro',
    'time.view-button': 'View settings',
    'settings.time': 'Time shown first',
    'settings.time.help': 'Seconds and bars are always both shown. This is which one leads in each view until you choose in the View menu.',
    'settings.time.simple': 'In Simple view',
    'settings.time.pro': 'In Pro view',
    'settings.time.seconds': 'Seconds',
    'settings.time.bars': 'Bars',
    'settings.background': 'Background items',
    'settings.background.help': 'How strongly guides and the parts behind the one on screen are drawn: faint at the low end, as strong as the rest at 100.',
    'settings.game': 'Biggest tune for a game',
    'settings.game.help': 'How big a song and its player can be and still count as fitting a game. It is only a guide: the right size depends on your game, and nothing is ever blocked. The default is 6 KB.',
    'settings.game.unit': 'KB',
    'settings.background.value': '{n} percent',
    'settings.background.this': 'This part',
    'settings.background.other': 'Other parts on a part page',

    // The time bar.
    'timebar.label': 'Time bar',
    'timebar.label.block': 'Time bar for this block',
    'timebar.label.song': 'Time bar for the whole song',
    'timebar.time': 'Time',
    'timebar.bar': 'Bar {n}',
    'timebar.block.n': 'Block {n}',
    'timebar.seconds': 'Seconds',
    'timebar.whole-song': 'The whole song',
    'timebar.ends': 'Ends {time}',
    'timebar.block-ends': 'Block ends {time}',
    'timebar.song-ends': 'Song ends {time}',
    'timebar.go': 'Go to {time}',
    'timebar.hover': '{time}: click to move here',
    'timebar.lane.noise': 'Noise',
    'timebar.lane.buzz': 'Buzz',
    'timebar.lane.channel': '{letter}',
    'timebar.lane.virtual': '{letter} virtual',
    'timebar.block.hover': '{name} plays {from} to {to}',
    'timebar.block.length': '{first}',
    'timebar.song.length': 'The song is {first} long, {second}.',
    'timebar.playing-at': 'Playing at {time}',

    // The time column and the thin bars down the tracker.
    'timecol.title': 'Time',
    'timecol.hover': 'The second each row plays at. A line marks each whole second.',
    'timecol.row': 'Plays at {time} (bar {bar}, beat {beat})',
    'timecol.bars.label': 'Where each sound is heard, down the rows',

    // A note's length and start, on the note, in its hover help and in the Selected note panel.
    'notetime.starts': 'Starts',
    'notetime.hover': '{name}, starts {start}, plays {length}. {steps}, {part}, {sound}.',
    'notetime.hit.hover': '{name}, starts {start}, hit of 1 step ({length}). {part}, {kit}.',
    'notetime.length': '{steps} · {length}',
    'notetime.place': 'bar {bar}, step {step}',
    'notetime.summary': '{name} selected: starts {start}, plays {length}'
  });
})();
