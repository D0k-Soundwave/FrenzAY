// SPDX-License-Identifier: GPL-3.0-or-later
// English text for Copy a whole song (CNV-006, roadmap M4.28): the
// report's sentences and the refusals, loaded with the analysis the first
// time a whole song is copied. Every line is a stand-in until the help
// text gives the wording.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  ui.addStrings('en', {
    'copysong.found': {
      pro: 'Found: {tune} Tune notes, {chords} chord notes, {bass} Bass notes and {drums} drum hits, at {bpm} bpm.',
      simple: '{app} heard a tune, chords, a bass and drums, and wrote them as a song to edit.'
    },
    // Help text AV: Pro only, the speeds in turn, or the one speed.
    'copysong.tempo': 'Tempo {bpm} bpm: {speeds} frames a step, in turn.',
    'copysong.tempo.one-speed': 'Tempo {bpm} bpm: {speed} frames a step.',
    'copysong.quantised': { pro: '{n} notes and hits are moved to the nearest step.', simple: '{n} notes were moved a little to fit the beat.' },
    'copysong.quantised.one': { pro: '1 note or hit is moved to the nearest step.', simple: '1 note was moved a little to fit the beat.' },
    'copysong.together': { pro: '{n} notes heard at the same step as another in the Tune or the Bass are left out.', simple: '{n} notes played at the same time in the tune or the bass are left out.' },
    'copysong.together.one': { pro: '1 note heard at the same step as another in the Tune or the Bass is left out.', simple: '1 note played at the same time in the tune or the bass is left out.' },
    'copysong.chord-notes': { pro: '{n} chord notes beyond three are left out.', simple: 'Chords keep three notes. {n} more notes are left out.' },
    'copysong.chord-notes.one': { pro: '1 chord note beyond three is left out.', simple: 'Chords keep three notes. 1 more note is left out.' },
    'copysong.short': { pro: '{n} notes too short to write on a step are left out.', simple: '{n} very short notes are left out.' },
    'copysong.short.one': { pro: '1 note too short to write on a step is left out.', simple: '1 very short note is left out.' },
    'copysong.cut': { pro: '{n} notes are cut at the end of their block.', simple: '{n} long notes are cut at the end of their block.' },
    'copysong.cut.one': { pro: '1 note is cut at the end of its block.', simple: '1 long note is cut at the end of its block.' },
    'copysong.drums-other': { pro: '{n} quiet hits are not taken as drums.', simple: '{n} very quiet hits are left out.' },
    'copysong.drums-other.one': { pro: '1 quiet hit is not taken as a drum.', simple: '1 very quiet hit is left out.' },
    'copysong.drums-pitched': { pro: 'No drums were added: most hits had a clear pitch, so they became notes.', simple: 'No drums were added: most hits had a clear pitch, so they became notes.' },
    'copysong.drums-pitched.one': { pro: 'No drums were added: the hit had a clear pitch, so it became a note.', simple: 'No drums were added: the hit had a clear pitch, so it became a note.' },
    'copysong.drums-notes': { pro: '{n} hits had a clear pitch, so they became notes.', simple: '{n} hits had a clear pitch, so they became notes.' },
    'copysong.drums-notes.one': { pro: '1 hit had a clear pitch, so it became a note.', simple: '1 hit had a clear pitch, so it became a note.' },
    'copysong.drums-add': { pro: 'Add drums anyway', simple: 'Add drums anyway' },
    'copysong.repeats': { pro: '{patterns} patterns; {repeats} blocks repeat an earlier one.', simple: '{repeats} parts of the song repeat an earlier part, so they are stored once.' },
    'copysong.repeats-near': { pro: '{n} near repeats were made the same (a note or two changed in each).', simple: '{n} parts that were almost the same were made the same.' },
    'copysong.repeats-near.one': { pro: '1 near repeat was made the same (a note or two changed).', simple: '1 part that was almost the same was made the same.' },
    'copysong.repeats-keep': { pro: 'Keep every repeat as heard', simple: 'Keep every repeat as heard' },
    'copysong.repeats-keep.help': { pro: 'Puts back each near repeat exactly as it was heard. Exact repeats stay shared. One step to undo.', simple: 'Puts back the parts exactly as they were heard. You can undo this.' },
    'copysong.range-down': { pro: 'The {part} is moved down {n} octaves into the chip\'s good range.', simple: 'The {part} was too high for the chip and is moved down {n} octaves.' },
    'copysong.range-down.one': { pro: 'The {part} is moved down an octave into the chip\'s good range.', simple: 'The {part} was too high for the chip and is moved down an octave.' },
    'copysong.range-up.one': { pro: 'The {part} is moved up an octave into the chip\'s good range.', simple: 'The {part} was too low for the chip and is moved up an octave.' },
    'copysong.range-up': { pro: 'The {part} is moved up {n} octaves into the chip\'s good range.', simple: 'The {part} was too low for the chip and is moved up {n} octaves.' },
    'copysong.balanced': { pro: '{n} parts are made louder or softer by whole levels, to match the others.', simple: '{n} parts were made louder or softer to match the others.' },
    'copysong.balanced.one': { pro: '1 part is made louder or softer by whole levels, to match the others.', simple: '1 part was made louder or softer to match the others.' },
    'copysong.refuse.silent': { pro: 'The recording is silent.', simple: 'There is nothing to hear in this recording.' },
    'copysong.refuse.short': { pro: 'The recording is too short to find a beat in.', simple: 'This recording is too short to copy as a song.' },
    'copysong.four-four': { pro: 'Read as 4/4, in blocks of 4 bars.', simple: '{app} wrote it in 4 beats to a bar.' }
  });
})();
