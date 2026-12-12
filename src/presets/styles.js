// SPDX-License-Identifier: CC0-1.0
// The style starters of the Start screen (Simple slice 8; simple-mode.md
// section 5 and presets/more-styles.md section 1): ten, with Empty (D0k, 11 December 2026).
// Each starter loads its sounds, its kit, its beat, its chord set, its
// Fill for me lines (chordSets.starters), a tempo and a key together, with
// four empty named blocks. {app}'s own designs, CC0 1.0: they become part of
// users' songs (docs/09-licensing.md). Loaded on first use, with the Start
// screen.
//
// sounds: the library ids of the Tune, the Chords and the Bass. kit: a drum
// kit id. beat: a beat id (beats.js), or null for no drums. key: the home
// note's name, with m for a minor key. time: 'beats/unit'. steps: steps a
// beat, when it is not 4 (a swing or a jig). tempo: beats a minute; the
// nearest the Spectrum can play is used.
//
// One buzz a song (songs.md 16 rule 0): the chip has one buzz, so at most one
// of a starter's three sounds uses it; the others are tone sounds.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var presets = App.presets = App.presets || {};

  function style(id, sounds, kit, beat, key, tempo, more) {
    var s = { id: id, sounds: { tune: sounds[0], chords: sounds[1], bass: sounds[2] }, kit: kit, beat: beat, key: key, tempo: tempo, time: '4/4', steps: 4 };
    Object.keys(more || {}).forEach(function (k) { s[k] = more[k]; });
    return s;
  }

  presets.styles = {
    // The names of a new song's four blocks.
    blocks: ['Verse 1', 'Verse 2', 'Chorus', 'Ending'],
    // Withdrawn as starters (D0k, 10 and 11 December 2026): not on the Start
    // screen and with no tune or lesson; the example songs and the first
    // lesson's song written in them still name them for their sounds, kit and
    // tempo (read by styleOf; buildStarter refuses them).
    songsOnly: [
      style('rockBand', ['leadPlain9', 'padPlain8', 'bassPlain5'], 'rockKit', 'rock-1', 'Em', 120),
      style('littleOrchestra', ['leadPlain3', 'padPlain2', 'bassBuzz4'], 'orchestraKit', 'march', 'D', 108),
      style('folkTune', ['leadBuzz10', 'padPlain4', 'bassPlain3'], 'handKit', 'jig', 'G', 116, { time: '6/8', steps: 2 }),
      style('lullaby', ['leadPlain6', 'padPlain5', 'bassPlain3'], 'orchestraKit', null, 'C', 72, { time: '3/4' }),
      style('synthwave', ['leadArp4', 'padArp6', 'bassBuzz2'], 'synthwaveKit', 'synthwave-1', 'Am', 108),
      style('darkwave', ['leadArp7', 'padArp7', 'bassPlain5'], 'darkwaveKit', 'darkwave-1', 'Em', 120)
    ],
    list: [
      style('gameLoop', ['leadPlain3', 'padArp7', 'bassBuzz4'], 'chipKit', 'game-1', 'C', 150),
      style('demoTune', ['leadPlain3', 'padArp8', 'bassBuzz8'], 'chipKit', 'break-2', 'Am', 125),
      style('sciFi', ['leadArp4', 'padArp4', 'bassBuzz4'], 'scifiKit', 'sci-fi-pulse', 'Am', 90),
      style('drumAndBass', ['leadPlain6', 'padArp7', 'bassPlain6'], 'chipKit', 'dnb-1', 'Fm', 172),
      style('italoDisco', ['leadArp4', 'padPlain6', 'bassBuzz2'], 'synthwaveKit', 'disco-2', 'Am', 118),
      // Twelve steps a bar from three steps a beat: the swing feel.
      style('blues', ['leadBuzz7', 'padPlain8', 'bassPlain3'], 'rockKit', 'shuffle', 'A', 92, { steps: 3, blocks: ['Blues 1', 'Blues 2', 'Blues 3', 'Ending'] }),
      style('reggaeSka', ['leadArp10', 'padPlain1', 'bassBuzz4'], 'rockKit', 'one-drop', 'G', 80),
      style('metal', ['leadPlain9', 'padPlain8', 'bassPlain5'], 'rockKit', 'metal-1', 'Em', 150),
      style('lofiBeats', ['leadArp4', 'padPlain5', 'bassPlain3'], 'lofiKit', 'lofi-swing', 'C', 80, { steps: 3 }),
      // Nothing written: no beat, no chord set, the chip classics.
      style('empty', ['leadPlain3', 'padArp7', 'bassBuzz4'], 'chipKit', null, 'C', 125, { nothing: true })
    ]
  };
})();
