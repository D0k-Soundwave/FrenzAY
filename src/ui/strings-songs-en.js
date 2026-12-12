// SPDX-License-Identifier: GPL-3.0-or-later
// The Songs in this project screen's wording (boards desktop-69/70,
// tablet-48/49, phone-46/47), in English. Every id is a stand-in
// (songs.*) until the design side's help text takes them;
// those from the boards' word list come first, the ones the build needed
// after them (marked). Loaded with the screen the first time it opens
// (NFR-008).
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  ui.addStrings('en', {
    // The boards' word list
    'songs.add': 'Add a song',
    'songs.back': 'Back to the song',
    'songs.copy': 'Copy',
    'songs.copy-open': 'Copy this song',
    'songs.first': 'Plays first',
    'songs.hint': 'Drag a song to change the order · double click to open it · right click for more',
    'songs.menu.down': 'Move down',
    'songs.menu.help': 'What is this?',
    'songs.menu.open': 'Open',
    'songs.menu.play': 'Play from here',
    'songs.menu.rename': 'Rename…',
    'songs.menu.up': 'Move up',
    'songs.meta': '{bars} bars · {len} · {bpm} bpm · {time}',
    'songs.more': 'More for this song',
    'songs.open': 'Open',
    'songs.open-now': 'Open now',
    'songs.phone-sub': 'Song {n} open',
    'songs.play': 'Play from here',
    'songs.set': 'One file for a game: all {n} songs and one player. The game picks which song plays.',
    'songs.set-button': 'Share all the songs…',
    'songs.set-button-pro': 'Export song set…',
    'songs.set-pro': 'One player and all {n} songs in one file. The game starts a song by its number, 00 to {last}.',
    'songs.set-title': 'For a game',
    'songs.set-title-pro': 'Song set',
    'songs.shared': 'Change a sound once and every song hears it. Each song keeps its own tempo, key and blocks.',
    'songs.shared-effects': 'Sound effects',
    'songs.shared-open': 'What every song shares',
    'songs.shared-pro': 'Also shared: the chip and its clock, the tuning, instruments, ornaments, kits and the planner\'s switches. Each song keeps its own tempo, speed, key, patterns, order and loop.',
    'songs.shared-short': 'Same sounds in every song',
    'songs.shared-title': 'Shared by every song',
    'songs.status': 'Click a song to choose it · double click to open it · drag to change the order',
    'songs.status-pro': 'Click a song to choose it · double click to open · drag to reorder · right click for more',
    'songs.sub': '{n} songs · they all use the same sounds',
    'songs.sub-pro': '{n} songs · one player · shared instruments',
    'songs.title': 'Songs in this project',

    // Needed by the build, not on the boards' word list (to be given words by the help text)
    'songs.untitled': 'Song {n}',
    'songs.copy-name': '{name} copy',
    'songs.meta-one': '1 bar · {len} · {bpm} bpm · {time}',
    'songs.meta-pro': '{positions} positions · speed {speed} · {bpm} bpm · {time} · {len} · loops to {loop}',
    'songs.meta-pro-one': '1 position · speed {speed} · {bpm} bpm · {time} · {len} · loops to {loop}',
    'songs.sub-one': '1 song · it uses the project\'s sounds',
    'songs.sub-pro-one': '1 song · one player · shared instruments',
    'songs.set-one': 'Add a second song to make a set.',
    'songs.full': 'A project holds up to {n} songs.',
    'songs.last': 'The last song of a project cannot be taken out.',
    'songs.pasted-some': 'Only {n} of the songs fit: a project holds up to {most}.',
    'songs.set-saved': 'Saved {file}: {n} songs and one player.',
    'songs.set-failed': 'The song set could not be made: {reason}',
    'songs.set-busy': 'Making the song set…',
    'songs.rename-label': 'Name of song {n}',
    'songs.list': 'The songs of this project',
    'songs.drag': 'Drag to change the order',
    'songs.key.open': 'Enter',
    'songs.key.rename': 'F2',
    'songs.key.up': 'Alt+Up',
    'songs.key.down': 'Alt+Down',
    'songs.key.play': 'Shift+Space'
  });
})();
