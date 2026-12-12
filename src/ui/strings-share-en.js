// SPDX-License-Identifier: GPL-3.0-or-later
// The Share stage's wording (Simple view slice 2, board desktop-26), in
// English. Loaded with the stage the first time it is opened, and joined to
// the table (NFR-008).
//
// Ids from help text N.6, O.2 and V carry the design's words. The two lists
// of steps are share.onto.sd and share.onto.emulator split into their
// numbered sentences; the Pentagon has its own second emulator step and
// third SD card step.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  ui.addStrings('en', {
    // Help text N.6
    'simple.share.spectrum': 'Play on a Spectrum',
    'simple.share.hear': 'Hear the file',
    'share.hear.stop': 'Stop the file',
    'simple.share.audio': 'Share',
    'simple.share.mp3': 'MP3 · small',
    'simple.share.wav': 'WAV · best quality',
    'simple.share.more': 'More formats',

    // Help text O.2
    'share.onto.title': 'Get it onto your Spectrum',
    'share.onto.sd': 'With an SD card',
    'share.onto.sd.1': 'Save the file.',
    'share.onto.sd.2': 'Copy it to the SD card.',
    'share.onto.sd.3': 'Put the card in the Spectrum’s SD add-on and switch on.',
    'share.onto.sd.4': 'Choose the file from the list on screen. It loads and plays by itself.',
    'share.onto.emulator': 'In an emulator',
    'share.onto.emulator.1': 'Save the file.',
    'share.onto.emulator.2': 'Open your Spectrum emulator and set it to a 128K machine.',
    'share.onto.emulator.3': 'Open the file from the emulator’s File menu. It loads and plays by itself.',

    // Help text V
    'share.title': 'Share “{song}”',
    'share.spectrum.body.ZX128': 'One file that loads and plays by itself on a Spectrum 128K, +2, +3 or an emulator.',
    'share.spectrum.body.PENTAGON': 'One file that loads and plays by itself on a Pentagon or an emulator.',
    'share.size': 'File size, made as small as possible',
    'share.bytes': '{n} bytes',
    'share.memory.ZX128': 'About {n}% of a 128K Spectrum’s memory',
    'share.memory.PENTAGON': 'About {n}% of a Pentagon’s memory',
    'share.memory-small.ZX128': 'Less than 1% of a 128K Spectrum’s memory',
    'share.memory-small.PENTAGON': 'Less than 1% of a Pentagon’s memory',
    'share.save': 'Save {file}',
    'share.audio.body': 'A sound file anyone can play on a phone or computer, or post online.',
    'share.more.open': 'See every format',
    // The third card, first (import-export.md 12.2 point 5, help text BJ).
    'share.keep': 'Keep working on it later',
    'share.keep.sub': 'Saves a project file with everything in it.',
    'share.hint': 'Pick how you want to save it',
    'share.onto.emulator.2.PENTAGON': 'Open your Spectrum emulator and set it to a Pentagon machine.',
    'share.how-open': 'How to get it onto your Spectrum',
    'share.tab-sd': 'SD card',
    'share.tab-emulator': 'Emulator',
    'share.sd-note': 'Works with DivMMC and similar SD add-ons.',
    'share.got-it': 'Got it',
    // Stems (FMT-027): a WAV of each part, from the Share card.
    'share.stems': 'One file per part',
    'share.save-stems': 'Save a file for each part',
    'share.onto.sd.3.PENTAGON': 'Put the card in your Pentagon’s SD card interface and switch on.'
  });
})();
