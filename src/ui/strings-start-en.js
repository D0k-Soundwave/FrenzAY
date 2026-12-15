// SPDX-License-Identifier: GPL-3.0-or-later
// The Start screen's, the first lesson's and the first-run tips' wording
// (Simple view slice 8, boards desktop-18 and desktop-23), in English.
// Loaded the first time they are needed and joined to the table (NFR-008).
//
// Ids from help text N.6 and the style table of simple-mode.md section 5
// carry the design's words, and the lesson's step 2 and the Start screen's
// lines are the words of the two boards. Every id carries final words (BG).
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  ui.addStrings('en', {
    // ---- the Start screen (board desktop-18; help text N.6)
    'start.title': 'Make music for the ZX Spectrum',
    'start.sub': 'No experience needed. You can\'t break anything.',
    'simple.start.demo': 'Press Play to hear what {app} can do',
    'start.demo.sub': '"{song}", a short demo song. Then change it and make it yours.',
    'simple.start.lesson': 'Your first tune in 5 minutes',
    'start.pick': 'Or start something new: pick a style',
    'start.with': 'Start with {style}',
    'start.loads': 'Loads sounds, a beat, chords and a tempo. Change anything later.',
    'start.carry': 'Carry on',
    'start.open': 'Open a song...',
    'start.bring': 'Bring music in',
    'start.bring.text': 'Drop a MIDI, MOD or tracker file here. {app} fits it to the Spectrum for you.',
    'start.bring.choose': 'Choose a file...',
    'start.learn': 'Learn by example',
    'start.learn.text': 'Short songs with notes explaining how they\'re made.',
    'simple.start.examples': 'See the examples',
    'start.tab.title': 'Write in guitar tab',
    'start.tab.body': 'Guitar and bass tab with a drum kit, ready for you to type frets. Tab, notes and tracker are the same song.',
    'start.tab.go': 'Start a tab song',
    'start.link.go': 'Open a shared link...',
    'start.hint': 'Pick a style, or press Play',
    'start.sample': 'Hear a sample of {style}',
    'start.sample.stop': 'Stop the sample of {style}',
    'start.demo.playing': 'Playing the demo. Press to stop it.',
    'start.styles': 'Styles',
    'start.recent': 'Songs to carry on with',
    // The style cards: the name, what it is made of, and how it feels
    // (simple-mode.md section 5).
    'start.style.gameLoop': 'Game loop',
    'start.style.gameLoop.sounds': 'Chip classics',
    'start.style.gameLoop.feel': 'Fast, 8 bars, loops cleanly',
    'start.style.demoTune': 'Demo tune',
    'start.style.demoTune.sounds': 'Buzz bass and arpeggio pads',
    'start.style.demoTune.feel': 'Driving, 125 bpm',
    'start.style.rockBand': 'Rock band',
    'start.style.littleOrchestra': 'Little orchestra',
    'start.style.folkTune': 'Folk tune',
    'start.style.lullaby': 'Lullaby',
    'start.style.synthwave': 'Synthwave',
    'start.style.darkwave': 'Darkwave',
    'start.style.sciFi': 'Sci-fi',
    'start.style.sciFi.sounds': 'Synthwave pads, chip classics',
    'start.style.sciFi.feel': 'Slow drones or driving alarms',
    'start.style.drumAndBass': 'Drum and bass',
    'start.style.drumAndBass.sounds': 'Chip classics',
    'start.style.drumAndBass.feel': 'Fast broken beats on the noise, deep buzz bass',
    'start.style.italoDisco': 'Italo disco',
    'start.style.italoDisco.sounds': 'Synthwave sounds and chip classics',
    'start.style.italoDisco.feel': 'Octave bass, bright arpeggios, handclaps',
    'start.style.blues': 'Blues',
    'start.style.blues.sounds': 'Band set',
    'start.style.blues.feel': '12-bar form, shuffle',
    'start.style.reggaeSka': 'Reggae and ska',
    'start.style.reggaeSka.sounds': 'Band set',
    'start.style.reggaeSka.feel': 'Offbeat chords, one-drop beat',
    'start.style.metal': 'Metal',
    'start.style.metal.sounds': 'Band set with buzz overdrive',
    'start.style.metal.feel': 'Riffs, fast double kick',
    'start.style.lofiBeats': 'Lo-fi beats',
    'start.style.lofiBeats.sounds': 'Keys & mallets set',
    'start.style.lofiBeats.feel': 'Slow swing, soft detuned keys',
    'start.style.empty': 'Empty',
    'start.style.empty.sounds': 'Nothing written yet',
    'start.style.empty.feel': 'Start from silence',

    // ---- the lesson card (board desktop-23; help text N.6)
    'simple.lesson.skip': 'Skip this step',
    'simple.lesson.leave': 'Leave the lesson',
    'lesson.step2.title': 'Change three notes',
    'lesson.step2.body': 'Drag any blue note up or down. Every row fits the song\'s key, so whatever you pick will sound right.',
    'lesson.step2.status': 'Lesson: drag a blue note to a new row',
    'lesson.changed': '{n} of 3 changed',
    'lesson.safe': 'You can\'t break anything: Undo takes back every change.',

    // ---- stand-ins for words not written yet
    'lesson.step1.title': 'Press Play, then Stop',
    'lesson.step1.body': 'Press the big Play button to hear the tune. The line moving across the roll shows where you are. Press Stop when you have heard enough.',
    'lesson.step1.status': 'Lesson: press Play, then Stop',
    'lesson.step3.title': 'Swap the tune\'s sound',
    'lesson.step3.body': 'Open Sounds, pick the Tune, and click a different sound. Hover over a sound to hear it first.',
    'lesson.step3.status': 'Lesson: pick a new sound for the Tune',
    'lesson.step4.title': 'Make a beat',
    'lesson.step4.body': 'Click four boxes in the drum grid under the roll. The beat changes as it loops.',
    'lesson.step4.status': 'Lesson: click four boxes in the drum grid',
    'lesson.added': '{n} of 4 added',
    'lesson.step5.title': 'Add a fourth part',
    'lesson.step5.body': 'The chip plays three sounds at once, so a fourth part needs room. Pick Chords, then click a dotted place in the roll to add a note there.',
    'lesson.step5.status': 'Lesson: add a Chords note on a dotted place',
    'lesson.step6.title': 'Pick a different chord',
    'lesson.step6.body': 'Click the chord for bar 3 and choose another. The bass follows the chord.',
    'lesson.step6.status': 'Lesson: choose a different chord for bar 3',
    'lesson.done.body': 'Your tune is saved as a Spectrum file. Load it on a 128K or in an emulator and it plays by itself.',
    'lesson.done.close': 'Close',
    'lesson.done.status': 'Lesson finished',

    // ---- the first-run tips (help text E.2: hints.card, hints.next, hints.skip)
    'hints.card': 'Tip {n} of 4 · {title}',
    'hints.next': 'Next',
    'hints.skip': 'Skip tips',
    'tip.write.title': 'Click to add a note',
    'tip.write.body': 'Click the roll to add a note. Drag it to move it, or drag its right edge to make it longer.',
    'tip.sounds.title': 'Try a sound',
    'tip.sounds.body': 'Pick a part, then click a sound. Hover over a sound to hear it first.',
    'tip.song.title': 'Build the song from blocks',
    'tip.song.body': 'Each block is a short piece of music. Drag blocks into the order you want.',
    'tip.share.title': 'Save it for a Spectrum',
    'tip.share.body': 'One button saves a file that plays by itself on a 128K or in an emulator.',

    // ---- the Help menu, the examples and the sample (help text N.6, start.tips)
    'start.tips': 'Show tips while I work',
    // The ten starters (boards desktop-79, tablet-58, phone-56): Start empty is help text BR's `starter.empty`; the bar's
    // second line joins the card's two lines with a middle dot, as the boards draw it.
    'starter.empty': 'Start empty',
    'start.chosen.lines': '{sounds} \u00B7 {feel}',
    'start.more-styles': 'More styles ({n})',
    'start.fewer-styles': 'Fewer styles',
    'start.back': 'Back to Start',
    'start.examples.title': 'Example songs',
    'start.example.open': 'Open',
    'start.example.made': 'Made with {style}'
  });
})();
