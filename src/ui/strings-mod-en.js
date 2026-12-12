// SPDX-License-Identifier: GPL-3.0-or-later
// English text for MOD import (FMT-011): the report's sentences beyond
// MIDI import's (which it shares: src/ui/strings-midi-en.js) and the
// refusals, loaded with the MOD reader the first time a module is opened.
// The wording is help text AS.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  ui.addStrings('en', {
    'import.mod.parts': {
      pro: 'Tune: channel {tune}. Chords: {chords}. Bass: {bass}. Drums: {drums}.',
      simple: '{app} put the music into four parts: Tune, Chords, Bass and Drums.'
    },
    'import.mod.samples': {
      pro: '{n} samples became chip sounds and {drums} became kit drums.',
      simple: "The file's sounds were matched to chip sounds and drums."
    },
    'import.mod.mod-mapped': { pro: '{effect}: {n} followed.', simple: '' },
    'import.mod.mod-dropped': { pro: '{effect}: {n} left out.', simple: '' },
    'import.mod.effect.arpeggio': 'Arpeggio (0)',
    'import.mod.effect.vibrato': 'Vibrato (4)',
    'import.mod.effect.slideTo': 'Slide to note (3)',
    'import.mod.effect.fade': 'Volume slide down (A)',
    'import.mod.effect.volume': 'Volume (C)',
    'import.mod.effect.cut': 'Note cut (EC)',
    'import.mod.effect.slide': 'Slide up or down (1, 2)',
    'import.mod.effect.tremolo': 'Tremolo (7)',
    'import.mod.effect.panning': 'Panning (8)',
    'import.mod.effect.offset': 'Sample offset (9)',
    'import.mod.effect.volume-slide': 'Volume slide up (A)',
    'import.mod.effect.volume-change': 'Volume change during a note (C)',
    'import.mod.effect.pattern-loop': 'Pattern loop (E6)',
    'import.mod.effect.pattern-delay': 'Pattern delay (EE)',
    'import.mod.effect.note-delay': 'Note delay (ED)',
    'import.mod.effect.retrigger': 'Retrigger (E9)',
    'import.mod.effect.arpeggio-alone': 'Arpeggio with no note',
    'import.mod.effect.other': 'Other E effects',
    'import.mod.refuse.too-short': { pro: 'The file is too short to be a MOD module.', simple: "This file isn't a MOD file." },
    'import.mod.refuse.no-notes': { pro: 'The MOD module has no notes.', simple: 'This MOD file has no notes in it.' },
    'mod.refuse.not-mod': { pro: 'This does not look like a MOD module: its sample or song lengths are outside what the layout allows.', simple: 'This file isn\'t a MOD file.' }
  });
})();
