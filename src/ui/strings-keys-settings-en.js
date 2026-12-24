// SPDX-License-Identifier: GPL-3.0-or-later
// Wording for the Keyboard section of Settings (EDT-023): the names of the
// Pro actions whose key can be changed and the lines around them. The words are
// the help text's (BG). Loaded with Settings.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  ui.addStrings('en', {
    // Use a MIDI keyboard (EDT-007).
    'settings.midi': 'Use a MIDI keyboard',
    'settings.midi.help': 'Off until you turn it on. When it is on, the keys, Record and the small keyboard play from a MIDI keyboard. Your browser may ask once.',
    'keys.intro': 'Change the keys Pro view uses. A key you choose is kept in this browser. Simple view keeps its own keys.',
    'keys.change': 'Change',
    'keys.change-for': 'Change the key for {action}',
    'keys.waiting': 'Press a key',
    'keys.press': 'Press the new key for {action}. Press the same button again to cancel.',
    'keys.changed': '{action} is now {key}.',
    'keys.reset': 'Reset',
    'keys.reset-for': 'Put the key for {action} back',
    'keys.reset-all': 'Reset to default',
    'keys.reset-done': 'Every key is back to its default.',
    'keys.none': 'None',
    'keys.refused.plain': '{key} types notes and numbers. Add Ctrl or Alt to it.',
    'keys.refused.fixed': '{key} is kept for something else by the app or the browser. Try another key.',
    'keys.refused.taken': '{key} is already the key for {action}. Change that one first.',
    'keys.action.clear': 'Clear the chosen rows',
    'keys.action.clear-row': 'Clear this row in every channel',
    'keys.action.delete-row': 'Delete a row and pull up',
    'keys.action.delete-row-all': 'Delete a row in every channel and pull up',
    'keys.action.insert-row': 'Insert a row',
    'keys.action.insert-row-all': 'Insert a row in every channel',
    'keys.action.interpolate': 'Interpolate',
    'keys.action.transpose-up': 'Move up a note',
    'keys.action.transpose-down': 'Move down a note',
    'keys.action.octave-transpose-up': 'Move up an octave',
    'keys.action.octave-transpose-down': 'Move down an octave',
    'keys.action.paste-merge': 'Paste and merge',
    'keys.action.select-all': 'Choose all',
    'keys.action.octave-up': 'Octave up',
    'keys.action.octave-down': 'Octave down',
    'keys.action.next-channel': 'Next channel',
    'keys.action.prev-channel': 'Previous channel',
    'keys.action.step-up': 'Step up',
    'keys.action.step-down': 'Step down',
    'keys.action.swap-left': 'Swap with the channel on the left',
    'keys.action.swap-right': 'Swap with the channel on the right',
    'keys.action.fade-in': 'Fade in the chosen rows',
    'keys.action.fade-out': 'Fade out the chosen rows',
    'keys.action.play': 'Play and pause',
    'keys.action.play-from-cursor': 'Play from the cursor',
    'keys.action.play-pattern': 'Play the pattern from the cursor',
    'keys.action.stop': 'Stop',
    'keys.action.undo': 'Undo',
    'keys.action.redo': 'Redo',
    'keys.action.keys-cycle': 'Change what the keys do: Try out or Write',
    'keys.action.project-panel': 'Show or hide the project panel',
    'keys.action.mixer-panel': 'Show or hide the mixer',
    // Stand-in words until the help text gives them (board desktop-215b names the key, not its line in the list).
    'keys.action.keyboard-show': 'Show or hide the keyboard'
  });
})();
