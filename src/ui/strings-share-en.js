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
    // Share as a link (UIX-032; boards desktop-166 to 168, tablet-138 to 140, phone-272 to 274)
    'share.link.title': 'Send it as a link',
    'share.link.body': 'Anyone with the link can hear your song in their browser, then open a copy of it to change.',
    'share.link.private': 'The song travels inside the link, in the part after the #. It is never sent to a server.',
    'share.link.your': 'Your link',
    'share.link.copy': 'Copy a link to this song',
    'share.link.copied': 'Link copied. Paste it into a message or an email.',
    'share.link.copied.phone': 'Link copied. Paste it into a message.',
    'share.link.select': 'Your browser would not copy it: select the link above and copy it.',
    'share.link.making': 'Packing the song into a link...',
    'share.link.long': 'Very long links are cut short by some chat and mail apps. If that happens, save the song file and send that instead.',
    'share.link.size': 'about {n} characters',
    'share.link.failed': 'The song could not be made into a link: {reason}',
    'share.link.open': 'Open a shared link...',
    'share.link.new': 'New: Send it as a link',
    'link.open.title': 'Open a shared link',
    'link.open.body': 'Paste a link someone sent you. The song is read from the link\'s own text, on this computer, so it works with no internet.',
    'link.open.paste-here': 'Paste the link here',
    'link.open.paste': 'Paste',
    'link.open.placeholder': 'https://.../#s=...',
    'link.open.go': 'Open as a new song',
    'link.open.this': 'Open this song',
    'link.open.cancel': 'Cancel',
    'link.open.hear': 'Hear it first',
    'link.open.hear.stop': 'Stop',
    'link.open.read': 'Link read: {name}',
    'link.open.facts': '{time} - made for the {machine} - {n} parts',
    'link.open.next': 'What happens next',
    'link.open.next.1': 'It opens as a new song in this window.',
    'link.open.next.2': 'The song you have open now is already saved. Find it again with Open a song.',
    'link.open.next.3': 'Your changes stay in your copy until you save.',
    'link.open.cut': 'If a link was cut short, {app} says so and changes nothing.',
    'link.open.none': 'There is no song in what you pasted. Paste the whole link.',
    'link.open.paste-failed': 'Your browser would not let the page read what you copied: paste it into the box.',
    'link.open.offline': 'Read from the link text, offline. Nothing is sent anywhere. The song opens as a copy you can change; your own songs are not touched.',
    'link.shared.from': 'Opened from a link',
    'link.shared.badge': 'Shared song',
    'link.shared.facts': '{machine} - {time} - {n} parts',
    'link.shared.playing': 'Playing in your browser',
    'link.shared.edit': 'Open in {app}',
    'link.shared.edit.sub': 'Opens a copy you can change',
    'link.shared.save': 'Save to open in my own copy',
    'link.shared.save.sub': 'Saves a project file to your computer',
    'link.shared.copy': 'Copy the link',
    'link.shared.copy.sub': 'For Open a shared link in your own copy',
    'link.shared.private': 'Read from the link inside your browser. Nothing was sent to a server.',
    'link.shared.failed': 'This link could not be read: {reason}',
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
