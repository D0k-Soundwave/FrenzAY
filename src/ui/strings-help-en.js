// SPDX-License-Identifier: GPL-3.0-or-later
// The words around a hover card and the sentences of its real units
// (docs/17-hover-help.md sections 2 and 3, help text A.1). The help text
// itself is in registry-data.js; this is only what the card adds to it.
// Loaded with the help card, on first use (NFR-008).
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  ui.addStrings('en', {
    // Help text A.1, in the design's words. {frames} is "4 frames", {long}
    // is "80 milliseconds (0.08 seconds)", {rate} is "12.5 a second".
    'units.frames-line': '{frames} = {long}, so {rate}.',
    'units.speed-line': "Each row lasts {frames} = {long}. That's {rate} rows a second.",
    'units.tempo-line': '{n} beats a minute: one beat every {time}.',
    // Help text transport.tempo and simple.tempo: the speeds a tempo takes in turn.
    'units.tempo-speeds': 'Speeds {speeds} at {rate} Hz, {rpb} rows a beat.',
    'units.tempo-pro': 'In Pro view: speeds {speeds}.',
    'units.rate-line': 'The music is updated {n} times a second, once every {ms}.',
    'units.tone-line': 'Period {n} plays {hz} Hz, closest to {note}, {off}.',
    'units.tone-in-tune': 'in tune',
    'units.tone-sharp': '{n} cents sharp',
    'units.tone-flat': '{n} cents flat',
    'units.volume-line': 'Level {n} of 15: {word}.',
    'units.volume-0': 'silent',
    'units.volume-quiet': 'quiet',
    'units.volume-medium': 'medium',
    'units.volume-loud': 'loud',
    'units.volume-full': 'full',
    'units.noise-line': 'Period {n}: {word}.',
    'units.noise-fizz': 'high fizz',
    'units.noise-hiss': 'hiss',
    'units.noise-rough': 'rough hiss',
    'units.noise-rumble': 'low rumble',
    'units.size-line': "{kb} KB ({bytes} bytes), about {pct}% of a 128K Spectrum's memory.",
    'units.clock-line': '{n} million ticks a second. Pitch is worked out from this, so the same song plays slightly higher on a faster clock.',
    // Docs/17 section 2, "Machine note".
    'help.on-machine': 'On a {machine}: {value}.',
    'help.machine-128k': '128K',
    'help.machine-pentagon': 'Pentagon',
    // Docs/17 section 2, the heading over the terms.
    'help.words': 'What the words mean',
    // Stand-in words for an item the help text has no row for yet. Each
    // is reported; the design side replaces them.
    'help.what': 'Help for this item is not written yet.'
  });
})();
