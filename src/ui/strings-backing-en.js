// SPDX-License-Identifier: GPL-3.0-or-later
// The backing chords' words in English (EDT-027's hidden chord row, EDT-028;
// boards desktop-147, 148, 159, 160 and their tablet and phone versions).
// Wording taken from the boards. Simple's words say "chord", "time" and
// seconds, never "bar" (NFR-007). Loaded with the Write stage on first use.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  ui.addStrings('en', {
    // The Backing line (board desktop-147)
    'backing.label': 'Backing',
    'backing.line': '{chords} from your song\'s mood ({mood}) and Fill for me',
    'backing.line-none': 'Chords come from your song\'s mood ({mood}) and Fill for me',
    'backing.mood': '{mood}, {key}',
    'backing.history.channel': 'Move the chords to another channel',
    'backing.change': 'Change the backing',
    'backing.change.short': 'Change',
    // The open row's header (board desktop-148)
    'backing.open-label': 'Backing chords',
    'backing.open-note': 'Mood {mood} - each chord plays for the time shown',
    'backing.row-label': 'Chords',
    'backing.row-unit': 'in seconds',
    'backing.fill': 'Fill for me',
    'backing.done': 'Done',
    'backing.times': '{from} to {to} - {length} s',
    'backing.empty': 'No chord at {time}',
    'backing.no-chord': 'No chord',
    // The chords' channel (board desktop-160)
    'backing.channel': 'Chords on {text}',
    'backing.channel.title': 'Chords play on',
    'backing.channel.footer': 'The other parts move to fit, nothing is lost, and you see a report with Undo.',
    'backing.here-alone': 'chords are here now. Nothing else is here.',
    'backing.here-with-one': 'chords are here now. {parts} is here too.',
    'backing.here-with-many': 'chords are here now. {parts} are here too.',
    'backing.free': 'Nothing is here. The chords would move to {text}.',
    'backing.move-one': '{parts} is here. It would move to {text}.',
    'backing.move-many': '{parts} are here. They would move to {text} to make room.',
    'backing.go-along': '{parts}, which play with the chords, would go to {text}.',
    'backing.and': 'and',
    'backing.report.chords': 'Chords now play on {text}.',
    'backing.report.moved': '{parts} moved to {text} to make room.',
    'backing.report.along': '{parts}, which play with the chords, moved to {text}.',
    'backing.report.kept': 'Nothing was lost, and no note changed.',
    'backing.report.see': 'See what moved',
    'backing.report.undo': 'Undo',
    'backing.report.title': 'What moved',
    'backing.report.line': '{part}: {from} to {to}',
    'backing.report.none': 'Nothing else had to move.',
    // The full chord selector (board desktop-159)
    'backing.pick.title': 'Choose a chord',
    'backing.pick.for': 'for {time}',
    'backing.pick.hint': 'Tap a chord to hear it. Choose Use this chord to put it in the song.',
    'backing.pick.mood': 'Fits your song\'s mood',
    'backing.pick.every': 'Every chord',
    'backing.pick.every-hint': 'choose a root, then a kind',
    'backing.pick.root-in-key': 'root is in your key',
    'backing.pick.fits': 'fits your song\'s mood',
    'backing.pick.close': 'Close',
    'backing.pick.play': 'Play',
    'backing.pick.cancel': 'Cancel',
    'backing.pick.use': 'Use this chord',
    'backing.pick.change-channel': 'Change channel',
    'backing.pick.plays-on': 'Plays on {text}',
    'backing.pick.hear': 'Hear {chord}',
    'backing.notes': '{chord} notes {notes}',
    'backing.open-selector': 'Choose from every chord',
    // What each kind sounds like, in the selector's words
    'backing.kind.major': 'Major, bright, open',
    'backing.kind.minor': 'Minor, sad, soft',
    'backing.kind.seventh': 'Seventh, bluesy pull',
    'backing.kind.majorSeventh': 'Major 7th, dreamy',
    'backing.kind.minorSeventh': 'Minor 7th, mellow',
    'backing.kind.suspendedSecond': 'Suspended 2nd, open, hanging',
    'backing.kind.suspendedFourth': 'Suspended 4th, wants to move',
    'backing.kind.diminished': 'Diminished, tense',
    'backing.kind.augmented': 'Augmented, odd, floating',
    'backing.kind.sixth': 'Sixth, warm, old-style',
    'backing.kind.minorSixth': 'Minor 6th, wistful',
    'backing.kind.ninth': 'Ninth, jazzy',
    'backing.kind.addNinth': 'Add 9, shimmering',
    'backing.kind.power': 'Power (no third), hard, plain',
    'backing.kind.minorNinth': 'Minor 9th, deep, rainy'
  });
})();
