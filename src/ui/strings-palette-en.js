// SPDX-License-Identifier: GPL-3.0-or-later
// Command search and the History panel's wording (board
// desktop-10-command-search-history.png), in English. Ids from help text E.3
// carry the design's words. Loaded with the palette on first use (NFR-008).
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  ui.addStrings('en', {
    // Help text E.3
    'palette.box': 'Search commands',
    'history.panel': 'History',
    'history.item': '{change} · {time}',
    'history.options': 'History options',
    'history.snapshot': 'Save a snapshot',
    // Wording settled in help text W.6.
    'palette.best': 'Best match',
    'palette.commands': 'Commands',
    'palette.help': 'Help',
    'palette.recent': 'Recent',
    'palette.none': 'Nothing matches',
    'palette.hint-move': 'move',
    'palette.hint-run': 'run',
    'palette.hint-close': 'close',
    'palette.undo': 'Undo',
    'palette.redo': 'Redo',
    'palette.view-simple': 'Switch to Simple view',
    'palette.view-pro': 'Switch to Pro view',
    'palette.theme': 'Theme: {name}',
    'palette.panel-project': 'Show or hide the project panel',
    'palette.panel-mixer': 'Show or hide the mixer',
    'palette.off': '{name} is not available just now.',
    'palette.stages': 'Stages',
    'palette.go-to': 'Go to {name}',
    'palette.stage.write': 'Write',
    'palette.stage.sounds': 'Sounds',
    'palette.stage.song': 'Song',
    'palette.stage.share': 'Share',
    'palette.stage.help': 'Guide',
    'palette.stage.view': 'View',
    'palette.stage.edit': 'Edit',
    'palette.stage.file': 'File',
    'history.intro': 'Click any step to go back to it. Nothing is lost until you make a new change.',
    'history.start': 'Start of the song',
    'history.step.cell': 'Edit notes',
    // Named steps (W.6): what changed and where.
    'history.step.add-notes': 'Add notes · Pattern {pattern}',
    'history.step.move-notes': 'Move notes · rows {from} to {to}',
    // Stand-ins until the final words are written (EDT-023).
    'history.step.fade-in': 'Fade in \u00b7 rows {from} to {to}',
    'history.step.fade-out': 'Fade out \u00b7 rows {from} to {to}',
    'history.step.swap-channels': 'Swap channels {a} and {b}',
    'history.step.move-note': 'Move a note · row {row}',
    'history.step.speed': 'Set speed {n}',
    'history.step.pattern': 'Change a pattern',
    'history.step.song': 'Change the song',
    'history.step.snapshot': 'Go back to a snapshot',
    'history.clear': 'Clear the history',
    'history.snapshot-name': 'Snapshot {n}',
    'history.snapshots': 'Snapshots',
    'history.empty': 'No changes yet.',
    'history.show': 'Show the History panel'
  });
})();
