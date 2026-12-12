// SPDX-License-Identifier: GPL-3.0-or-later
// English text for MusicXML import and export (NOT-010, roadmap M4.10): the
// report's sentences and the refusals, loaded with the MusicXML reader the
// first time a score is opened or written. The import's lines are settled
// (help text W.5); the export's and the refusals' are stand-ins until the
// help text gives them. They follow MIDI import's.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  var MIDI_LIKE = {
    'meter-changes': { pro: 'The score changes its time signature {n} times. The song keeps the first.', simple: 'The song keeps the time signature the score starts with.' },
    'meter-changes.one': { pro: 'The score changes its time signature once. The song keeps the first.', simple: 'The song keeps the time signature the score starts with.' },
    merged: { pro: '{n} more staves are merged into the part nearest in range.', simple: 'The score has more parts than four. {n} are joined to the nearest part.' },
    'merged.one': { pro: '1 more staff is merged into the part nearest in range.', simple: 'The score has more parts than four. 1 is joined to the nearest part.' }
  };
  var table = {
    // As MIDI import says them.
    'musicxml.import.tempo': { pro: 'Plays at {bpm} bpm, {speed} frames a step, as in the score.', simple: 'Plays at {bpm} bpm, as in the score.' },
    'musicxml.import.tempo-changes': { pro: '{n} tempo changes are kept, each on its step.', simple: 'The tempo changes are kept.' },
    'musicxml.import.tempo-changes.one': { pro: '1 tempo change is kept, on its step.', simple: 'The tempo change is kept.' },
    'musicxml.import.quantised': { pro: '{n} notes are moved to the nearest step.', simple: '{n} notes were moved a little to fit the beat.' },
    'musicxml.import.quantised.one': { pro: '1 note is moved to the nearest step.', simple: '1 note was moved a little to fit the beat.' },
    'musicxml.import.together': { pro: '{n} notes played with another in the Tune or the Bass are left out, because the Chords had no room for them.', simple: '{n} notes played at the same time in the tune or the bass are left out: there was no room for them.' },
    'musicxml.import.together.one': { pro: '1 note played with another in the Tune or the Bass is left out, because the Chords had no room for it.', simple: '1 note played at the same time in the tune or the bass is left out: there was no room for it.' },
    'musicxml.import.together-kept': { pro: '{n} notes played with another in the Tune or the Bass are kept in the Chords.', simple: '{n} notes played at the same time in the tune or the bass are kept in the chords.' },
    'musicxml.import.together-kept.one': { pro: '1 note played with another in the Tune or the Bass is kept in the Chords.', simple: '1 note played at the same time in the tune or the bass is kept in the chords.' },
    'musicxml.import.chord-notes': { pro: '{n} chord notes beyond three are left out.', simple: 'Chords keep three notes. {n} more notes are left out.' },
    'musicxml.import.chord-notes.one': { pro: '1 chord note beyond three is left out.', simple: 'Chords keep three notes. 1 more note is left out.' },
    'musicxml.import.octave': { pro: '{n} notes are moved by octaves into the chip\'s range.', simple: '{n} notes were too high or too low and are moved by an octave.' },
    'musicxml.import.octave.one': { pro: '1 note is moved by octaves into the chip\'s range.', simple: '1 note was too high or too low and is moved by an octave.' },
    'musicxml.import.drums-left-out': { pro: '{n} drum hits with no drum like them in the kit are left out.', simple: '{n} drum hits have no drum like them in the kit and are left out.' },
    'musicxml.import.drums-left-out.one': { pro: '1 drum hit with no drum like it in the kit is left out.', simple: '1 drum hit has no drum like it in the kit and is left out.' },
    'musicxml.import.cut': { pro: '{n} notes are cut at the end of their block.', simple: '{n} long notes are cut at the end of their block.' },
    'musicxml.import.cut.one': { pro: '1 note is cut at the end of its block.', simple: '1 long note is cut at the end of its block.' },
    'musicxml.import.range-down': { pro: 'The {part} is moved down {n} octaves into the chip\'s good range.', simple: 'The {part} was too high for the chip and is moved down {n} octaves.' },
    'musicxml.import.range-down.one': { pro: 'The {part} is moved down an octave into the chip\'s good range.', simple: 'The {part} was too high for the chip and is moved down an octave.' },
    'musicxml.import.range-up': { pro: 'The {part} is moved up {n} octaves into the chip\'s good range.', simple: 'The {part} was too low for the chip and is moved up {n} octaves.' },
    'musicxml.import.range-up.one': { pro: 'The {part} is moved up an octave into the chip\'s good range.', simple: 'The {part} was too low for the chip and is moved up an octave.' },
    'musicxml.import.balanced': { pro: '{n} parts are made louder or softer by whole levels, to match the others.', simple: '{n} parts were made louder or softer to match the others.' },
    'musicxml.import.balanced.one': { pro: '1 part is made louder or softer by whole levels, to match the others.', simple: '1 part was made louder or softer to match the others.' },
    'musicxml.import.part.tune': { pro: 'Tune', simple: 'tune' },
    'musicxml.import.part.chords': { pro: 'Chords', simple: 'chords' },
    'musicxml.import.part.bass': { pro: 'Bass', simple: 'bass' },
    'musicxml.import.parts': {
      pro: 'Tune: {tune}. Chords: {chords}. Bass: {bass}. Drums: {drums}.',
      simple: '{app} put the music into four parts: Tune, Chords, Bass and Drums.'
    },
    'musicxml.import.staff': { pro: '{name}, staff {staff}', simple: '{name}, staff {staff}' },
    'musicxml.import.grace': { pro: '{n} grace notes are left out.', simple: '{n} very short extra notes are left out.' },
    'musicxml.import.grace.one': { pro: '1 grace note is left out.', simple: '1 very short extra note is left out.' },
    'musicxml.import.cue': { pro: '{n} cue notes are left out.', simple: '{n} small notes for other players are left out.' },
    'musicxml.import.cue.one': { pro: '1 cue note is left out.', simple: '1 small note for another player is left out.' },
    'musicxml.import.repeats': { pro: 'The score has repeat signs. The song plays it once through, as written.', simple: 'The song plays the score once through, without its repeats.' },
    'musicxml.import.repeats.one': { pro: 'The score has a repeat sign. The song plays it once through, as written.', simple: 'The song plays the score once through, without its repeats.' },
    // Help text W.5.
    'musicxml.import.pickup': {
      pro: 'The score starts with a pickup of {n} steps. Rests are added before it so the bar lines fall where the score has them.',
      simple: 'The score starts with lead-in notes. A short rest is added before them so the bars line up.'
    },
    'musicxml.export.cells-as-rests': { pro: '{n} blocks written in the grid are left as rests in the score.', simple: '{n} blocks made in Pro view are left empty in the score.' },
    'musicxml.export.cells-as-rests.one': { pro: '1 block written in the grid is left as rests in the score.', simple: '1 block made in Pro view is left empty in the score.' },
    'musicxml.refuse.not-musicxml': { pro: 'The file is not a MusicXML score.', simple: 'This is not a MusicXML score.' },
    'musicxml.refuse.broken': { pro: 'The score is damaged: its XML cannot be read.', simple: 'This score is damaged and can\'t be opened.' },
    'musicxml.refuse.timewise': { pro: 'This score is written measure by measure (timewise), which {app} does not read.', simple: 'This kind of MusicXML score can\'t be opened.' },
    'musicxml.refuse.mxl-broken': { pro: 'The compressed score is damaged or holds no score.', simple: 'This compressed score is damaged and can\'t be opened.' },
    'musicxml.refuse.no-notes': { pro: 'The score has no notes.', simple: 'This score has no notes in it.' },
    'musicxml.import.tempo-left-out': { pro: '{n} tempo marks the song cannot hold are left out.', simple: '{n} tempo marks that could not be used are left out.' },
    'musicxml.import.tempo-left-out.one': { pro: '1 tempo mark the song cannot hold is left out.', simple: '1 tempo mark that could not be used is left out.' },
    'musicxml.refuse.damaged': { pro: 'The score is damaged: it holds a pitch or a length no score can have.', simple: 'This score is damaged and can\'t be opened.' }
  };
  Object.keys(MIDI_LIKE).forEach(function (k) { table['musicxml.import.' + k] = MIDI_LIKE[k]; });
  ui.addStrings('en', table);
})();
