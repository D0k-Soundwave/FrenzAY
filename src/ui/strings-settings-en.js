// SPDX-License-Identifier: GPL-3.0-or-later
// Settings' wording (board desktop-32-settings-files.png), in English.
// Loaded with Settings the first time it is opened, and joined to the
// table (NFR-008). Ids from help text AG carry the design's words; a
// "-help" id is the hover help of the id before it, which the board also
// shows under each setting's name.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  ui.addStrings('en', {
    // Help text AG
    'settings.title': 'Settings',
    'settings.section.look': 'Look',
    'settings.section.sound': 'Sound',
    'settings.section.keys': 'Keyboard and MIDI',
    'settings.section.files': 'Files',
    'settings.section.saving': 'Saving',
    'settings.section.about': 'About',
    'settings.files': 'Files',
    'settings.song-form': 'Spectrum song form · Smallest / Compact (XAY) / Stream',
    'settings.song-form-help': 'Used for every Spectrum file you save, until you change it. You can still change it for one save in Save as.',
    // The help line under the form's choices on the board: export.form's hover help.
    'settings.form-help': 'Smallest lets {app} pick whichever form makes the file smallest. Choose a form to always use that one.',
    'settings.default-files': 'Files to save',
    'settings.default-files-help': 'The files ticked when you open Save as, for each machine.',
    'settings.made-for': 'Made for · Spectrum 128K / Pentagon',
    'settings.made-for-help': 'The machine new songs are made for. Each song keeps its own.',
    'settings.ask-where': 'Ask where to save · Once per export / Every file',
    'settings.ask-where-help': 'Ask for a folder once and save every file there, where the browser allows it.',
    'settings.kept': 'Settings are kept on this device. They change nothing in your songs.',
    // Stand-ins until the design side words them.
    'settings.pc': 'PC',
    'look.theme': 'Colours',
    'look.theme-help': 'Dark, Light, High contrast or Retro colours. Every one keeps the text easy to read.',
    'settings.env-period': 'Show buzz periods as · Notes / Numbers',
    'settings.env-period.help': 'In the Pro grid, a buzz period that matches a note shows as that note. Numbers shows every period as a number.',
    'settings.empty': 'Nothing to set here yet.',
    'settings.my-sounds-store': 'Keep My sounds in this browser'
  });
})();
