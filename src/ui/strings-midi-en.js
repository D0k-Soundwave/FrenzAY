// SPDX-License-Identifier: GPL-3.0-or-later
// English text for MIDI import (FMT-010, roadmap M4.27): the report's
// sentences and the refusals, loaded with the MIDI reader the first time a
// MIDI file is opened. The words are help text AT and the MIDI report's.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  ui.addStrings('en', {
    'midi.import.parts': {
      pro: 'Tune: channel {tune}. Chords: {chords}. Bass: {bass}. Drums: {drums}.',
      simple: '{app} put the music into four parts: Tune, Chords, Bass and Drums.'
    },
    'midi.import.none': 'none',
    'midi.import.tempo': { pro: 'Plays at {bpm} bpm, {speed} frames a step, as in the file.', simple: 'Plays at {bpm} bpm, as in the file.' },
    'midi.import.tempo-changes': { pro: '{n} tempo changes are kept, each on its step.', simple: 'The tempo changes are kept.' },
    'midi.import.tempo-changes.one': { pro: '1 tempo change is kept, on its step.', simple: 'The tempo change is kept.' },
    'midi.import.meter-changes': { pro: 'The file changes its time signature {n} times. The song keeps the first.', simple: 'The song keeps the time signature the file starts with.' },
    'midi.import.meter-changes.one': { pro: 'The file changes its time signature once. The song keeps the first.', simple: 'The song keeps the time signature the file starts with.' },
    'midi.import.quantised': { pro: '{n} notes are moved to the nearest step.', simple: '{n} notes were moved a little to fit the beat.' },
    'midi.import.quantised.one': { pro: '1 note is moved to the nearest step.', simple: '1 note was moved a little to fit the beat.' },
    'midi.import.together': { pro: '{n} notes played with another in the Tune or the Bass are left out, because the Chords had no room for them.', simple: '{n} notes played at the same time in the tune or the bass are left out: there was no room for them.' },
    'midi.import.together.one': { pro: '1 note played with another in the Tune or the Bass is left out, because the Chords had no room for it.', simple: '1 note played at the same time in the tune or the bass is left out: there was no room for it.' },
    'midi.import.together-kept': { pro: '{n} notes played with another in the Tune or the Bass are kept in the Chords.', simple: '{n} notes played at the same time in the tune or the bass are kept in the chords.' },
    'midi.import.together-kept.one': { pro: '1 note played with another in the Tune or the Bass is kept in the Chords.', simple: '1 note played at the same time in the tune or the bass is kept in the chords.' },
    'midi.import.chord-notes': { pro: '{n} chord notes beyond three are left out.', simple: 'Chords keep three notes. {n} more notes are left out.' },
    'midi.import.chord-notes.one': { pro: '1 chord note beyond three is left out.', simple: 'Chords keep three notes. 1 more note is left out.' },
    'midi.import.octave': { pro: '{n} notes are moved by octaves into the chip\'s range.', simple: '{n} notes were too high or too low and are moved by an octave.' },
    'midi.import.octave.one': { pro: '1 note is moved by octaves into the chip\'s range.', simple: '1 note was too high or too low and is moved by an octave.' },
    'midi.import.drums-left-out': { pro: '{n} drum hits with no drum like them in the kit are left out.', simple: '{n} drum hits have no drum like them in the kit and are left out.' },
    'midi.import.drums-left-out.one': { pro: '1 drum hit with no drum like it in the kit is left out.', simple: '1 drum hit has no drum like it in the kit and is left out.' },
    'midi.import.merged': { pro: '{n} more channels are merged into the part nearest in range.', simple: 'The file has more parts than four. {n} are joined to the nearest part.' },
    'midi.import.merged.one': { pro: '1 more channel is merged into the part nearest in range.', simple: 'The file has more parts than four. 1 is joined to the nearest part.' },
    'midi.import.cut': { pro: '{n} notes are cut at the end of their block.', simple: '{n} long notes are cut at the end of their block.' },
    'midi.import.cut.one': { pro: '1 note is cut at the end of its block.', simple: '1 long note is cut at the end of its block.' },
    'midi.import.range-down': { pro: 'The {part} is moved down {n} octaves into the chip\'s good range.', simple: 'The {part} was too high for the chip and is moved down {n} octaves.' },
    'midi.import.range-down.one': { pro: 'The {part} is moved down an octave into the chip\'s good range.', simple: 'The {part} was too high for the chip and is moved down an octave.' },
    'midi.import.range-up': { pro: 'The {part} is moved up {n} octaves into the chip\'s good range.', simple: 'The {part} was too low for the chip and is moved up {n} octaves.' },
    'midi.import.range-up.one': { pro: 'The {part} is moved up an octave into the chip\'s good range.', simple: 'The {part} was too low for the chip and is moved up an octave.' },
    'midi.import.balanced': { pro: '{n} parts are made louder or softer by whole levels, to match the others.', simple: '{n} parts were made louder or softer to match the others.' },
    'midi.import.balanced.one': { pro: '1 part is made louder or softer by whole levels, to match the others.', simple: '1 part was made louder or softer to match the others.' },
    'midi.import.part.tune': { pro: 'Tune', simple: 'tune' },
    'midi.import.part.chords': { pro: 'Chords', simple: 'chords' },
    'midi.import.part.bass': { pro: 'Bass', simple: 'bass' },
    'midi.import.unended': { pro: '{n} notes are never ended in the file. Each ends where its track ends.', simple: 'Some notes in the file never stop. They stop at the end.' },
    'midi.import.unended.one': { pro: '1 note is never ended in the file. It ends where its track ends.', simple: 'A note in the file never stops. It stops at the end.' },
    'midi.import.cut-short': { pro: 'The file is cut short. Everything before the cut is read.', simple: 'This file is cut short. The music up to that point is kept.' },
    'midi.refuse.not-midi': { pro: 'The file is not a MIDI file.', simple: "This file isn't a MIDI file." },
    'midi.refuse.type2': { pro: "This MIDI file holds separate songs in its tracks (type 2), which {app} doesn't read.", simple: "This kind of MIDI file holds several songs, which {app} can't open." },
    'midi.refuse.smpte': { pro: "This MIDI file counts time in frames a second, not in beats, which {app} doesn't read yet.", simple: "This MIDI file keeps time in a way {app} can't read yet." },
    'midi.refuse.no-tracks': { pro: 'The MIDI file has no tracks.', simple: 'This MIDI file is empty.' },
    'midi.refuse.no-notes': { pro: 'The MIDI file has no notes.', simple: 'This MIDI file has no notes in it.' },
    'midi.import.tempo-left-out': { pro: '{n} tempo marks the song cannot hold are left out.', simple: '{n} tempo marks that could not be used are left out.' },
    'midi.import.tempo-left-out.one': { pro: '1 tempo mark the song cannot hold is left out.', simple: '1 tempo mark that could not be used is left out.' }
  });
})();
