// SPDX-License-Identifier: GPL-3.0-or-later
// The margin notes of the example songs (songs.md section 17), in English.
// Each note is one or two sentences; [words](target) is a link to the
// control the words name (margin-model.js). Loaded with the example songs.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  ui.addStrings('en', {
    'margin.title': 'How it is made',
    'margin.hide': 'Hide notes',
    'margin.show': 'Show notes',

    'example.demo.1': 'The bass uses [Saw buzz bass](sound:sawBuzzBass): the chip\'s buzz gives a deep, growling bass that a plain tone can\'t.',
    'example.demo.2': 'The music speeds up at each block: open [Song](stage-song) and see "From here" under each block ([Change tempo here](tempo-flag)).',
    'example.demo.3': 'Four parts play on a chip with three voices: the [room map](room) shows where the drums take turns with the bass.',

    'example.ode-to-joy.1': 'The [Clarinet](sound:clarinet) is the chip\'s square tone, which is already hollow like a real clarinet.',
    'example.ode-to-joy.2': 'The chords come from the [chord track](chord-track); [Fill for me](fill) wrote the strings and the cello from them.',

    'example.irish-washerwoman.1': 'This is a jig: three steps to a beat, set in [Key and time](key-time).',
    'example.irish-washerwoman.2': 'The hand drum is hiss only, so it can sit on top of another part: see the [room map](room).',

    'example.wiegenlied.1': 'The [Music box](sound:musicBox) starts each note with a quick high blip, the "ting" of a real music box.',
    'example.wiegenlied.2': 'The echo you hear is a second, quieter copy of each note played in the same voice, where the song leaves room: the [room map](room) shows it as "Room by a trick".',

    'example.toccata.1': 'The opening uses the slide-in of [Lead guitar](sound:leadGuitar) for the organ\'s ornament.',
    'example.toccata.2': 'The band\'s power chords are [Stabs](fill) from [Fill for me](fill).',

    'example.infernal-galop.1': 'The drums are short hits only, so they never hold a voice for long: good for game loops.',
    'example.infernal-galop.2': 'Press [Repeat](repeat) to hear how cleanly the loop joins.',

    'example.envelope-dance.1': 'The bass is the chip\'s buzz, its [envelope](envelope), used as a sound: one buzz a song, so the tune is a plain tone ([Sounds](stage-sounds)).',
    'example.envelope-dance.2': '[Describe it](describe) "More buzz" on the bass to hear it grow.',

    'example.neon-drive.1': 'The [Octave bass](sound:octaveBass) jumps between a note and the same note higher, the synthwave pulse.',
    'example.neon-drive.2': 'The snare is cut off sharply: the "gated" sound of 1980s records ([Synthwave kit](kit)).',

    'example.cold-city.1': 'A minor key and a ride cymbal on every half beat give darkwave its cold drive ([Beats](beats)).',
    'example.cold-city.2': 'The [Cathedral organ](sound:cathedralOrgan) flickers between octave and fifth to sound like pipes.',

    'example.deep-space.1': 'The [Space drone](sound:spaceDrone) is the buzz moving slowly: one long sound under everything.',
    'example.deep-space.2': 'The chord set leans on a strange chord a step above home ([Chord for this bar](chord-for-bar)).',

    'example.red-alert.1': 'The bass pulses on every half beat ([Fill for me](fill): Eighth pulse).',
    'example.red-alert.2': '[Tap tempo](tap-tempo) and try it faster.',

    'example.press-start.1': 'A title tune: bright, major, ending on a fanfare that leads back to the start ([Repeats from](repeats-from)).',
    'example.press-start.2': 'The [Walking](fill) bass moves through each chord\'s notes.',

    'example.level-1.1': 'Eight bars that loop without a join: game music has to play for minutes.',
    'example.level-1.2': 'Try [Change kit](kit): every kit plays the same beat.',

    'example.boss-fight.1': 'Fast and minor; the drums and the buzz bass take turns where the [room map](room) shows.',
    'example.boss-fight.2': 'Use [Move up](move-up) on the tune to hear it climb an octave with Shift.'
  });
})();
