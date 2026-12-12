// SPDX-License-Identifier: GPL-3.0-or-later
// The lessons' wording (docs/design/lessons.md; help text BS), in English:
// the shared words of the lesson card and the list, each Simple lesson's
// skill (step 7) and the Spectrum step (step 8, the first lesson's step 7
// words under their new ids) and Carry on or Start again (help text BQ).
// Loaded on first use, with the lessons, and joined to the table (NFR-008).
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  ui.addStrings('en', {
    'lesson.card': '{lesson} · step {n} of {total}',
    'lesson.card.done': '{lesson} · finished',
    'lesson.done.title': 'You made a {style} tune',
    'lesson.resume': 'Carry on from step {n}',
    'lesson.restart': 'Start again',
    'lesson.restart.help': 'Starts this lesson from step 1 with a fresh copy of its song. Your other songs are not changed.',
    'lesson.done.skill': 'New skill: {skill}',
    'lesson.done.guide': 'Read more: {page}',
    'lesson.done.next': 'Next lesson: {lesson}',
    'lesson.step4.body.soft': 'Click four boxes in the drum grid under the roll. These drums are soft and gentle: listen to them join in.',
    'lesson.cannot': 'This step needs {what}, and the song no longer has it. Skip this step, or start the lesson again.',
    'lessons.title': 'Lessons',
    'lessons.first': 'Start here',
    'lessons.done': 'Finished',
    'lessons.part-way': 'Step {n} of {total}',
    'lessons.pro': 'For the tracker and the timeline',
    'lesson.count': '{n} of {need}',
    'lesson.cannot.notes': 'notes in this part',
    'lesson.cannot.bar': 'more bars',
    'lesson.cannot.block': 'this block',
    'lesson.cannot.room': 'a free place',
    'lesson.guide.notes': 'Notes',
    'lesson.guide.rhythm': 'Rhythm',
    'lesson.guide.chords': 'Chords',
    'lesson.guide.bass': 'Bass',
    'lesson.guide.melody': 'Melody',
    'lesson.guide.structure': 'Song structure',
    'lesson.guide.channels': 'Channels',
    'lesson.song.name': '{lesson} lesson',
    'lesson.fourChordPop.name': 'Four-chord pop',
    // The Pro lessons' names (help text BT); their steps' words follow with their build
    'lesson.classic.name': 'The tracker',
    'lesson.timeline.name': 'The timeline',
    // Each lesson's skill (step 7), and the few words the done card names it by
    'lesson.fourChordPop.skill.title': 'Turn the chords round',
    'lesson.fourChordPop.skill.body': 'The same four chords sound sad when they start on the minor one. Make bars 1 to 4 play Am, F, C, G.',
    'lesson.fourChordPop.skill.status': 'Lesson: make bars 1 to 4 Am, F, C, G',
    'lesson.fourChordPop.done': 'turning four chords round',
    'lesson.gameLoop.skill.title': 'Set where it loops back to',
    'lesson.gameLoop.skill.body': 'A game tune loops for ever. Drag the ends of the loop bar on the Song stage so the song loops from the bar you like.',
    'lesson.gameLoop.skill.status': 'Lesson: move the loop\'s start or end',
    'lesson.gameLoop.done': 'setting a loop',
    'lesson.demoTune.skill.title': 'Give the tune an echo',
    'lesson.demoTune.skill.body': 'Choose a Tune note, open Add movement and pick Echo. Do it on four notes and hear them answer themselves.',
    'lesson.demoTune.skill.status': 'Lesson: add Echo to four Tune notes',
    'lesson.demoTune.done': 'echo',
    'lesson.sciFi.skill.title': 'A drone that moves',
    'lesson.sciFi.skill.body': 'Choose a Bass note, open Add movement and pick any movement. A held note that changes sounds like a machine.',
    'lesson.sciFi.skill.status': 'Lesson: add a movement to a Bass note',
    'lesson.sciFi.done': 'a moving drone',
    'lesson.drumAndBass.skill.title': 'A broken beat',
    'lesson.drumAndBass.skill.body': 'Under the drum grid, pick another of this style\'s beats. The kicks and snares fall in new places.',
    'lesson.drumAndBass.skill.status': 'Lesson: pick another beat',
    'lesson.drumAndBass.done': 'a broken beat',
    'lesson.italoDisco.skill.title': 'Bright arpeggio chords',
    'lesson.italoDisco.skill.body': 'On the Sounds stage, give Chords one of the arpeggio pads. The chords now sparkle note by note.',
    'lesson.italoDisco.skill.status': 'Lesson: pick an arpeggio pad for Chords',
    'lesson.italoDisco.done': 'arpeggio chords',
    'lesson.blues.skill.title': 'The turnaround',
    'lesson.blues.skill.body': 'Make bar 4 the fifth chord of the key (G in C). It pulls the song back round to the start.',
    'lesson.blues.skill.status': 'Lesson: make bar 4 the fifth chord',
    'lesson.blues.done': 'the turnaround',
    'lesson.reggaeSka.skill.title': 'Chords on the offbeats',
    'lesson.reggaeSka.skill.body': 'In Fill for me, set the chords to Stabs. They land between the beats: the skank.',
    'lesson.reggaeSka.skill.status': 'Lesson: set the chords to Stabs',
    'lesson.reggaeSka.done': 'offbeat chords',
    'lesson.metal.skill.title': 'Double kick',
    'lesson.metal.skill.body': 'Add four more kick drum hits. Fast kicks under the riff are the sound of metal.',
    'lesson.metal.skill.status': 'Lesson: add four kick hits',
    'lesson.metal.done': 'double kick',
    'lesson.lofiBeats.skill.title': 'Make a chord a seventh',
    'lesson.lofiBeats.skill.body': 'Open a chord\'s menu and pick a seventh under Kind. One extra note makes it soft and jazzy.',
    'lesson.lofiBeats.skill.status': 'Lesson: make one chord a seventh',
    'lesson.lofiBeats.done': 'seventh chords',
    // Step 8: the first lesson's step 7, renamed (help text BS)
    'lesson.spectrum.title': 'Play it on a Spectrum',
    'lesson.spectrum.body': 'Go to Share and press Play on a Spectrum. You get a file that loads and plays by itself on a 128K or in an emulator.',
    'lesson.spectrum.share': 'Go to Share',
    'lesson.spectrum.status': 'Lesson: press Play on a Spectrum in Share'
  });
})();
