// SPDX-License-Identifier: CC0-1.0
// The built-in songs on the one format (FMT-029): every song the app ships
// (the demo, the example songs, the starter tunes and the purpose starters;
// the lessons and the beats library below) remade with the new engine, in
// batches, beside the live songs. Nothing in
// the app reads this list yet: the app switches to it at the switch-over.
//
// An entry: { id, kind ('demo', 'example', 'starter tune', 'purpose
// starter'), style (its style starter's id), from (where its definition
// lives, in the existing preset shape: 'songs.demo', 'songs.examples.<id>',
// 'starterTunes.<id>', 'purposeStarters.<id>'), batch, route, song }.
// route is 'remade' (the definition as it stands, written by the planner as
// labelled tracker cells, every sound in the one sound form) or 'new' (a
// new song in the same style and length, written here as song in the shape
// of the definition it replaces, and made the same way; a new arrangement
// of a starter tune or a purpose starter is its live definition with one
// change, named beside it); null until its batch is done. A remade song keeps its definition's
// licence (CC0 1.0, as every song the app ships: docs/09-licensing.md); a
// new arrangement written here is CC0 1.0 too.
//
// Each done song passes the automatic checks (tests/unit/presets/
// built-in-songs.test.js): it saves and reopens identically, plays every
// frame without faults, Check my song finds nothing, no harsh hiss, every
// Spectrum export on the one player within the limits on the 128K and the
// Pentagon, PT3 where it fits, and no bigger than the live song's.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var presets = App.presets = App.presets || {};

  function entry(id, kind, style, from, batch, route, song) {
    var e = { id: id, kind: kind, style: style, from: from, batch: batch, route: route || null };
    if (song) e.song = song;
    return e;
  }

  // The live definition at `from` ('starterTunes.<id>', 'purposeStarters.<id>').
  function definitionAt(from) {
    var at = from.indexOf('.'), list = from.slice(0, at), id = from.slice(at + 1);
    var T = presets.starterTunes || {};
    var all = list === 'starterTunes' ? [].concat(T.list || [], T.awaiting || [], T.awaiting3 || [], T.awaiting4 || [])
      : ((presets[list] && presets[list].list) || []);
    for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
    throw new Error('no definition at ' + from);
  }
  // A new arrangement that is the live definition with one change: its song
  // is a copy of the definition, taken when it is asked for (the lists load
  // in any order), with the change made and the new arrangement's licence.
  function changed(e, change) {
    Object.defineProperty(e, 'song', { enumerable: true, get: function () {
      var d = JSON.parse(JSON.stringify(definitionAt(e.from)));
      change(d);
      d.source = 'An original tune; this arrangement is new and CC0 1.0';
      return d;
    } });
    return e;
  }
  // New arrangements (batch 4): the live starter with one change where its
  // labelled cells would otherwise miss a rule for our own songs, same
  // tempo, length, sounds and blocks. Boss fight's chord stabs, played in
  // turn for 3 steps, would need 18 ornaments, past PT3's 15: they are 2
  // steps long. Reggae and ska, Metal, the Demo tune and Sci-fi were a few
  // bytes bigger than the live song on one machine or both: Reggae's B bar 6
  // repeats bar 2 as it is (its bass too); Metal's solo bar 6 repeats solo
  // bar 2 (the same C chord); the Demo tune's B bar 4 holds its D for the
  // whole bar; Sci-fi's A bar 8 holds its D, and its B bar 5 repeats bar 1.
  // Batch 5, the same way: Lo-fi beats was 9 bytes bigger than the live song
  // on both machines; its B bar 7 repeats B bar 3 (the same Dm7, up to C
  // rather than E).
  function bar(d, block, n, text) {
    d.blocks.filter(function (b) { return b.name === block; })[0].bars[n - 1] = text;
  }

  // New arrangements (batch 2): the same tune, style and length as the live
  // song, each changed where its labelled cells would otherwise miss a rule
  // for our own songs. The Irish Washerwoman's held chords, played in turn
  // across its 6/8 bars, would need 19 ornaments, past PT3's 15: its chords
  // are stabs, at 120 beats a minute. The Lullaby's held chords made its
  // tape a byte bigger than the live song's: its chords are soft stabs, as
  // a music box plays them. The Infernal Galop runs at 167 beats a minute,
  // where its Pentagon tape is smaller than the live song's.
  var washerwoman = {
    id: 'irish-washerwoman', title: 'The Irish Washerwoman',
    source: 'Traditional jig, printed in the 1790s (public domain); this arrangement is new and CC0 1.0',
    loudness: { chords: 13 }, style: 'folkTune', key: 'G', time: '6/8', tempo: 120, fill: { bass: 'rootFifth', chords: 'stabs' }, beat: 'jig',
    order: ['A', 'A', 'B', 'B'], loop: 'A',
    blocks: [
      { name: 'A', bars: [
        'G | B4:2 G4:2 G4:2 D4:2 G4:2 G4:2', 'G | B4:2 G4:2 B4:2 D5:2 C5:2 B4:2',
        'Am | C5:2 A4:2 A4:2 E4:2 A4:2 A4:2', 'D | C5:2 B4:2 C5:2 E5:2 D5:2 C5:2',
        'G | B4:2 G4:2 G4:2 D4:2 G4:2 G4:2', 'G | B4:2 G4:2 B4:2 D5:2 C5:2 B4:2',
        'D | C5:2 B4:2 C5:2 A4:2 D5:2 C5:2', 'G | B4:2 G4:2 G4:2 G4:4 -:2'
      ] },
      { name: 'B', bars: [
        'D | F#5:2 D5:2 D5:2 A4:2 D5:2 D5:2', 'D | F#5:2 D5:2 D5:2 F#5:2 G5:2 A5:2',
        'C | E5:2 C5:2 C5:2 G4:2 C5:2 C5:2', 'C | E5:2 C5:2 C5:2 E5:2 F#5:2 G5:2',
        'D | F#5:2 D5:2 D5:2 A4:2 D5:2 D5:2', 'D | F#5:2 D5:2 D5:2 F#5:2 G5:2 A5:2',
        'Em | B5:2 G5:2 E5:2 F#5:2 G5:2 A5:2', 'G | G5:2 D5:2 B4:2 G4:4 -:2'
      ] }
    ]
  };
  var lullaby = {
    id: 'wiegenlied', title: 'Lullaby',
    source: 'Brahms, Wiegenlied Op. 49 No. 4, 1868 (public domain); this arrangement is new and CC0 1.0',
    style: 'lullaby', key: 'C', time: '3/4', tempo: 72, fill: { bass: 'rootFifth', chords: 'stabs' }, beat: null,
    order: ['Song'], loop: 'Song',
    blocks: [
      { name: 'Song', bars: [
        'C | -:8 E4:2 E4:2', 'C | G4:8 E4:2 E4:2', 'C | G4:8 E4:2 G4:2', 'G | C5:4 B4:6 A4:2',
        'G | A4:4 G4:4 D4:2 E4:2', 'G | F4:4 D4:4 D4:2 E4:2', 'G | F4:8 D4:2 F4:2', 'G | B4:2 A4:2 G4:4 B4:4',
        'C | C5:8 C4:2 C4:2', 'F | C5:8 A4:2 F4:2', 'C | G4:8 E4:2 C4:2', 'F | F4:4 G4:4 A4:4',
        'C | G4:8 C4:2 C4:2', 'F | C5:8 A4:2 F4:2', 'C | G4:8 E4:2 C4:2', 'G | F4:4 E4:4 D4:4', 'C | C4:12'
      ] }
    ]
  };
  var galop = {
    id: 'infernal-galop', title: 'Infernal Galop',
    source: 'Offenbach, Orpheus in the Underworld, 1858 (public domain); this arrangement is new and CC0 1.0',
    style: 'gameLoop', key: 'C', time: '4/4', tempo: 167, fill: { bass: 'walking', chords: 'stabs' }, beat: 'game-1',
    order: ['A', 'A', 'B', 'B', 'A', 'A'], loop: 'A',
    blocks: [
      { name: 'A', bars: [
        'C | C5:4 C5:2 D5:2 F5:2 E5:2 D5:2 G5:2', 'G | G5:4 G5:2 A5:2 E5:2 F5:2 D5:4',
        'G | D5:4 D5:2 F5:2 E5:2 D5:2 C5:2 C6:2', 'C | B5:2 A5:2 G5:2 F5:2 E5:2 D5:2 C5:4'
      ] },
      { name: 'B', bars: [
        'C | C5:2 E5:2 G5:2 C6:2 G5:2 E5:2 C5:4', 'G | B4:2 D5:2 G5:2 B5:2 G5:2 D5:2 B4:4',
        'F | A4:2 C5:2 F5:2 A5:2 F5:2 C5:2 A4:4', 'G | G4:2 B4:2 D5:2 G5:2 F5:4 -:4'
      ] }
    ]
  };

  // New arrangements (batch 3): the same tune, sound and style as the live
  // song, at a tempo where both machines' tapes are smaller than the live
  // song's: Deep space at 91 beats a minute (was 90), Boss fight at 167
  // (was 165).
  var deepSpace = {
    id: 'deep-space', title: 'Deep space',
    source: 'An original tune; this arrangement is new and CC0 1.0',
    style: 'sciFi', key: 'Am', time: '4/4', tempo: 91, fill: { bass: 'steady', chords: 'held' }, beat: 'sci-fi-pulse',
    order: ['Intro', 'A', 'B', 'A', 'Outro'], loop: 'Intro',
    blocks: [
      { name: 'Intro', bars: ['@A.1', '@A.2', '@A.3', '@A.4'], like: 'A', tuneOff: true, off: ['drums'] },
      { name: 'A', bars: ['Am | E5:12 D5:4', 'Bb | F5:12 E5:2 D5:2', 'Am | E5:8 A4:8', 'G | B4:8 D5:4 G5:4'] },
      { name: 'B', bars: ['Am | A5:16', 'Bb | Bb5:8 A5:4 F5:4', 'Am | E5:16', 'G | D5:8 B4:8'] },
      { name: 'Outro', bars: ['Am | A4:32', 'Am | ='], off: ['drums'] }
    ]
  };
  var bossFight = {
    id: 'boss-fight', title: 'Boss fight',
    source: 'An original tune; this arrangement is new and CC0 1.0',
    style: 'gameLoop', key: 'Em', time: '4/4', tempo: 167, sounds: { chords: 'padArp2', bass: 'bassBuzz8' }, fill: { bass: 'octaves', chords: 'pulse' }, beat: 'break-1',
    order: ['Intro', 'A', 'A', 'B', 'A'], loop: 'A',
    blocks: [
      { name: 'Intro', bars: ['Em |', 'Em |'], off: ['chords'] },
      { name: 'A', bars: [
        'Em | E5:2 E5:2 G5:2 E5:2 B5:4 A5:2 G5:2', 'C | E5:2 E5:2 G5:2 E5:2 C6:4 B5:2 A5:2',
        'D | D5:2 F#5:2 A5:2 D6:4 C6:2 B5:2 A5:2', 'B | B5:4 A5:2 G5:2 F#5:4 D#5:4'
      ] },
      { name: 'B', bars: ['Em | E6:8 D6:4 B5:4', 'C | C6:8 B5:4 G5:4', 'D | A5:4 F#5:4 D5:4 A5:4', 'B | B5:16; drums=snare-roll'] }
    ]
  };

  presets.builtInSongs = {
    list: [
      // Batch 1: the demo and the two starters that play once.
      entry('demo', 'demo', 'demoTune', 'songs.demo', 1, 'remade'),
      entry('jingle', 'purpose starter', 'gameLoop', 'purposeStarters.jingle', 1, 'remade'),
      entry('levelComplete', 'purpose starter', 'gameLoop', 'purposeStarters.levelComplete', 1, 'remade'),
      // Batch 2: eight example songs.
      entry('ode-to-joy', 'example', 'littleOrchestra', 'songs.examples.ode-to-joy', 2, 'remade'),
      entry('irish-washerwoman', 'example', 'folkTune', 'songs.examples.irish-washerwoman', 2, 'new', washerwoman),
      entry('wiegenlied', 'example', 'lullaby', 'songs.examples.wiegenlied', 2, 'new', lullaby),
      entry('toccata', 'example', 'rockBand', 'songs.examples.toccata', 2, 'remade'),
      entry('infernal-galop', 'example', 'gameLoop', 'songs.examples.infernal-galop', 2, 'new', galop),
      entry('envelope-dance', 'example', 'demoTune', 'songs.examples.envelope-dance', 2, 'remade'),
      entry('neon-drive', 'example', 'synthwave', 'songs.examples.neon-drive', 2, 'remade'),
      entry('cold-city', 'example', 'darkwave', 'songs.examples.cold-city', 2, 'remade'),
      // Batch 3: five example songs and three looping purpose starters.
      entry('deep-space', 'example', 'sciFi', 'songs.examples.deep-space', 3, 'new', deepSpace),
      entry('red-alert', 'example', 'sciFi', 'songs.examples.red-alert', 3, 'remade'),
      entry('press-start', 'example', 'gameLoop', 'songs.examples.press-start', 3, 'remade'),
      entry('level-1', 'example', 'gameLoop', 'songs.examples.level-1', 3, 'remade'),
      entry('boss-fight', 'example', 'gameLoop', 'songs.examples.boss-fight', 3, 'new', bossFight),
      entry('gameLevel', 'purpose starter', 'gameLoop', 'purposeStarters.gameLevel', 3, 'remade'),
      entry('loadingScreen', 'purpose starter', 'gameLoop', 'purposeStarters.loadingScreen', 3, 'remade'),
      entry('titleTune', 'purpose starter', 'gameLoop', 'purposeStarters.titleTune', 3, 'remade'),
      // Batch 4: a purpose starter and seven starter tunes.
      changed(entry('bossFight', 'purpose starter', 'gameLoop', 'purposeStarters.bossFight', 4, 'new'), function (d) {
        d.blocks.forEach(function (b) { b.chords = '(c:2 -:2)*4'; });
      }),
      changed(entry('reggaeSka', 'starter tune', 'reggaeSka', 'starterTunes.reggaeSka', 4, 'new'), function (d) { bar(d, 'B', 6, '@B.2'); }),
      changed(entry('metal', 'starter tune', 'metal', 'starterTunes.metal', 4, 'new'), function (d) { bar(d, 'Solo', 6, '@Solo.2'); }),
      entry('gameLoop', 'starter tune', 'gameLoop', 'starterTunes.gameLoop', 4, 'remade'),
      entry('fourChordPop', 'starter tune', 'fourChordPop', 'starterTunes.fourChordPop', 4, 'remade'),
      changed(entry('demoTune', 'starter tune', 'demoTune', 'starterTunes.demoTune', 4, 'new'), function (d) { bar(d, 'B', 4, 'G | D5:16!glide ; bass=(G1:2 G2:2)*4'); }),
      changed(entry('sciFi', 'starter tune', 'sciFi', 'starterTunes.sciFi', 4, 'new'), function (d) {
        bar(d, 'A', 8, 'G | D5:16 ; bass=G1:4*4');
        bar(d, 'B', 5, '@B.1');
      }),
      entry('drumAndBass', 'starter tune', 'drumAndBass', 'starterTunes.drumAndBass', 4, 'remade'),
      // Batch 5, the last: three starter tunes.
      entry('italoDisco', 'starter tune', 'italoDisco', 'starterTunes.italoDisco', 5, 'remade'),
      entry('blues', 'starter tune', 'blues', 'starterTunes.blues', 5, 'remade'),
      changed(entry('lofiBeats', 'starter tune', 'lofiBeats', 'starterTunes.lofiBeats', 5, 'new'), function (d) { bar(d, 'B', 7, '@B.3'); })
    ],

    // The lessons (BGN-015; presets/lessons.js), shipped content of FMT-029
    // too. A Simple lesson's song is its starter tune as the list above has
    // it (the new arrangement where the starter has one) with the lesson's
    // own changes; the two Pro lessons share the Pro lesson song, written in
    // channel cells already (lessons.proSong). Every lesson is remade: its
    // data and its words are unchanged, and its steps still match its song.
    lessons: [
      entry('fourChordPop', 'lesson', 'fourChordPop', 'lessons.simple.fourChordPop', 6, 'remade'),
      entry('gameLoop', 'lesson', 'gameLoop', 'lessons.simple.gameLoop', 6, 'remade'),
      entry('demoTune', 'lesson', 'demoTune', 'lessons.simple.demoTune', 6, 'remade'),
      entry('sciFi', 'lesson', 'sciFi', 'lessons.simple.sciFi', 6, 'remade'),
      entry('drumAndBass', 'lesson', 'drumAndBass', 'lessons.simple.drumAndBass', 6, 'remade'),
      entry('italoDisco', 'lesson', 'italoDisco', 'lessons.simple.italoDisco', 6, 'remade'),
      entry('blues', 'lesson', 'blues', 'lessons.simple.blues', 6, 'remade'),
      entry('reggaeSka', 'lesson', 'reggaeSka', 'lessons.simple.reggaeSka', 6, 'remade'),
      entry('metal', 'lesson', 'metal', 'lessons.simple.metal', 6, 'remade'),
      entry('lofiBeats', 'lesson', 'lofiBeats', 'lessons.simple.lofiBeats', 6, 'remade'),
      entry('proSong', 'lesson', 'fourChordPop', 'lessons.proSong', 6, 'remade')
    ]
  };

  // The beats library (FMT-029): every beat of the drum grid's Beats menu
  // (presets/beats.js) and of the Beats tab (presets/beat-library.js), its
  // lines unchanged. Not done yet (route null): on the one format most beat
  // songs' tapes are a few bytes bigger than the same song of parts, which
  // the smallest size rule does not allow; the route is chosen when that is
  // settled. On the one format a beat is heard in a
  // song, so each entry's song is the beat alone, two bars of it looping, on
  // the kit and at the tempo of the style it belongs to (BEAT_HOMES: the
  // style starter whose kit it suits, or the nearest). It is built as an
  // example song (a bar of rest in C, in 4/4 at four steps a beat, or three
  // for a twelve-step beat), its block's parts then only the beat's hits as
  // the Beats menu or tab puts them in a block. These songs are new and CC0
  // 1.0, as the beats are. The list is made when it is read: the beats load
  // on first use.
  var BEAT_HOMES = {
    beats: {
      rock: ['rockBand', 'rockKit', 120], disco: ['italoDisco', 'synthwaveKit', 118], break: ['demoTune', 'chipKit', 125],
      game: ['gameLoop', 'chipKit', 150], other: ['littleOrchestra', 'orchestraKit', 100], synth: ['synthwave', 'synthwaveKit', 108],
      fills: ['rockBand', 'rockKit', 120]
    },
    beatLibrary: {
      rock: ['rockBand', 'rockKit', 120], pop: ['italoDisco', 'synthwaveKit', 118], funk: ['rockBand', 'rockKit', 100],
      hiphop: ['lofiBeats', 'lofiKit', 85], break: ['drumAndBass', 'chipKit', 172], electronic: ['synthwave', 'synthwaveKit', 120],
      latin: ['reggaeSka', 'handKit', 110], jazz: ['blues', 'rockKit', 120], reggae: ['reggaeSka', 'rockKit', 80],
      metal: ['metal', 'rockKit', 150], chip: ['gameLoop', 'chipKit', 150], gentle: ['littleOrchestra', 'orchestraKit', 100],
      fills: ['rockBand', 'rockKit', 120]
    }
  };
  function beatSong(id, beat, home) {
    var rest = 'C | -:' + beat.steps;
    return {
      id: id, title: beat.name, source: 'A beat written fresh; this song of it is new and CC0 1.0',
      style: beat.steps === 12 ? 'blues' : 'rockBand', kit: home[1], key: 'C', time: '4/4', tempo: home[2],
      fill: { bass: 'steady', chords: 'held' }, beat: null, order: ['Beat'], loop: 'Beat',
      blocks: [{ name: 'Beat', bars: [rest, rest] }]
    };
  }
  Object.defineProperty(presets.builtInSongs, 'beats', { enumerable: true, get: function () {
    var out = [];
    ['beats', 'beatLibrary'].forEach(function (lib) {
      ((presets[lib] && presets[lib].groups) || []).forEach(function (g) {
        var home = BEAT_HOMES[lib][g.id];
        if (!home) throw new Error('no home style for the ' + lib + ' group ' + g.id);
        g.beats.forEach(function (b) {
          var e = entry(lib + '.' + b.id, lib === 'beats' ? 'menu beat' : 'library beat', home[0], lib + '.' + b.id, 6, null, beatSong(lib + '.' + b.id, b, home));
          e.group = g.id;
          e.beat = b;
          out.push(e);
        });
      });
    });
    return out;
  } });
})();
