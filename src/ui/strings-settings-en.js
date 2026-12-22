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
    // Settings > Help and the Look row of the hover text size: the words of boards desktop-204 and desktop-195
    'settings.section.help': 'Help',
    'settings.hover-mode': 'Hover help · Show after a pause / Only when I press F1',
    'settings.hover-pause': 'Pause',
    'settings.hover-card': 'Card · Short / Full',
    'settings.hover-size.short': 'Text size',
    'settings.hover-size': 'Hover help text',
    'settings.hover-size.unit': 'px',
    'settings.hover-size.help': 'The size of the hover help cards. Each size grows with Text size: 12 at Larger shows as about 14.',
    'settings.hover-size.also': 'Also in Settings > Help, with the other hover help choices.',
    'settings.help.note': 'With "Only when I press F1", F1 shows the card for whatever the mouse is over; F1 again or Esc closes it. Text size changes the hover text only, an app setting kept on this device, never in a song.',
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
    // Text size (UIX-043): board desktop-195's words
    'settings.text-size': 'Text size · Automatic / Smaller / Normal / Larger / Largest',
    'settings.text-size.help': 'Makes all the text in the app smaller or larger. Buttons, rows and fields grow with it, and the screen rearranges to fit. Automatic is Normal, growing a little on large screens.',
    'settings.text-size.preview': 'Aa {size}: {n}%',
    'settings.text-size.cell': 'C-5 T1 F',
    'settings.text-size.kept': 'Kept on this device only, never in a song.',
    'settings.env-period': 'Show buzz periods as · Notes / Numbers',
    'settings.env-period.help': 'In the Pro grid, a buzz period that matches a note shows as that note. Numbers shows every period as a number.',
    'settings.empty': 'Nothing to set here yet.',
    'settings.my-sounds-store': 'Keep My sounds in this browser',
    // Hover help appears after (D0k, 20 December 2026, his words); the value's unit a stand-in until the help text has it.
    'settings.hover-wait': 'Hover help appears after',
    'settings.hover-wait.value': '{n} s',
    // Reset panel sizes (D0k, 21 December 2026, UIX-039; the words are the design's)
    'settings.panel-reset': 'Reset panel sizes',
    'settings.panel-reset.help': 'Puts every panel back to its first size on this kind of screen.',
    'settings.panel-reset.button': 'Reset',
    // Start completely fresh (D0k, 15 December 2026): stand-in wording until the help text has it
    'settings.fresh': 'Start completely fresh',
    'settings.fresh.help': 'Clears everything {app} keeps in this browser and starts again as on a first visit.',
    'settings.fresh.button': 'Start fresh',
    'fresh.cancel': 'Cancel',
    'fresh.save': 'Save your project first?',
    'fresh.save.body': 'Starting fresh clears every song kept in this browser. Save the project to a file first to keep it.',
    'fresh.save.save': 'Save the project',
    'fresh.save.dont': 'Go on without saving',
    'fresh.confirm': 'Wipe everything and start fresh?',
    'fresh.confirm.body': 'This clears everything {app} keeps in this browser:',
    'fresh.confirm.songs': 'every song kept here, with its earlier copies and anything waiting to be restored',
    'fresh.confirm.sounds': 'My sounds',
    'fresh.confirm.settings': 'all your settings, your keys and how you like to work',
    'fresh.confirm.folders': 'the files and folders it remembers',
    'fresh.confirm.offline': 'its offline copy',
    'fresh.confirm.kept': 'Files you have saved on this device are not touched. This cannot be undone. {app} then starts again as on your first visit.',
    'fresh.confirm.go': 'Wipe and start fresh'
  });
})();
