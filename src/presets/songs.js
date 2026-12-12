// SPDX-License-Identifier: CC0-1.0
// The demo song and the thirteen example songs (Simple slice 8;
// docs/design/songs.md, version 1, 26 November 2026), as note data for the
// four parts. {app}'s own arrangements, CC0 1.0: they become part of users'
// songs (docs/09-licensing.md). Classical and traditional melodies are
// written down by ear from the melody alone; every other melody here is new.
// Loaded on first use (the demo song is built at start-up from this file).
//
// A song: { id, title, source, style (the style starter whose sounds it
// uses), key (Bm, D), time (4/4, 3/4, 6/8), tempo, order (block names in
// play order; an entry may be { block, speed } to start that block at
// that many frames a step, a tempo change), loop (the block the song repeats from), sounds (the library
// ids that differ from the starter), fill ({ bass, chords }: the Fill for me
// lines), beat, thicken (the parts marked Thicken when there is room,
// songs.md 18), loudness ({ part: level }: the stored level of a part's notes
// where a Rebalance pass settled on one), blocks }.
// A block: { name, bars, like, tuneOff, off, bass }.
// A bar: 'Chord | note:steps note:steps ...; drums=beat; bass=note:steps'.
// Notes are named with the octave, middle C = C4; '-' is a rest; Bb is B
// flat. '@A.2' is bar 2 of block A (its notes too). '=' marks a bar that a
// long note from the bar before runs on through. like: the block takes its
// chords from another block, and tuneOff leaves its Tune empty. off: parts
// the block does not have ('chords' or 'drums'). bass: another Fill for me
// line for the block, or 'held' (a root a bar).
'use strict';
(function () {
  var App = window.App = window.App || {};
  var presets = App.presets = App.presets || {};

  function block(name, bars, more) {
    var b = { name: name, bars: bars };
    Object.keys(more || {}).forEach(function (k) { b[k] = more[k]; });
    return b;
  }
  function song(id, title, source, head, blocks) {
    var s = { id: id, title: title, source: source, blocks: blocks };
    Object.keys(head).forEach(function (k) { s[k] = head[k]; });
    return s;
  }

  presets.songs = {
    // The demo song: loaded on first open.
    demo: song('demo', 'In the Hall of the Mountain King',
      'Grieg, Peer Gynt, 1875 (public domain); the arrangement is new and CC0 1.0',
      { thicken: ['tune'], style: 'demoTune', scaleLock: false, key: 'Bm', time: '4/4', tempo: 125, fill: { bass: 'octaves', chords: 'pulse' }, beat: 'break-2',
        // The tempo rises block by block: 94, 107, 125, 150 and 188 beats a minute
        // are 8, 7, 6, 5 and 4 frames a step (songs.md 2, simple-mode.md 2.3).
        order: [{ block: 'Intro', speed: 8 }, { block: 'Theme', speed: 7 }, { block: 'Theme', speed: 6 }, { block: 'Theme up', speed: 5 }, { block: 'Theme', speed: 4 }, 'Outro'], loop: 'Intro' }, [
        block('Intro', ['@Theme.1', '@Theme.2', '@Theme.3', '@Theme.4'], { off: ['chords', 'drums'], bass: 'rootFifth' }),
        block('Theme', [
          'Bm | B3:2 C#4:2 D4:2 E4:2 F#4:2 D4:2 F#4:4',
          'F# | F4:2 C#4:2 F4:4 E4:2 C4:2 E4:4',
          'Bm | B3:2 C#4:2 D4:2 E4:2 F#4:2 D4:2 F#4:2 B4:2',
          'F# | A4:2 F#4:2 D4:2 F#4:2 A4:8'
        ]),
        block('Theme up', [
          'F# | F#4:2 G#4:2 A#4:2 B4:2 C#5:2 A#4:2 C#5:4',
          'Bm | D5:2 A#4:2 D5:4 C#5:2 A#4:2 C#5:4',
          'F# | F#4:2 G#4:2 A#4:2 B4:2 C#5:2 A#4:2 C#5:2 F#5:2',
          'F# | E5:2 C#5:2 A#4:2 C#5:2 E5:8'
        ]),
        block('Outro', ['Bm | B4:16; bass=B1:16; drums=crash-in'])
      ]),
    // The first lesson's own short song: four bars in A minor, every note in
    // the key (so scale lock marks none), with a beat and Fill for me parts.
    lesson: song('neon-harbour', 'Neon Harbour', 'The song of the first lesson (new, CC0 1.0)',
      { style: 'rockBand', key: 'Am', time: '4/4', tempo: 125, fill: { bass: 'rootFifth', chords: 'held' }, beat: 'rock-2',
        order: ['Verse 1'], loop: 'Verse 1' }, [
        block('Verse 1', ['Am | A4:4 C5:4 E5:4 D5:4', 'F | C5:4 B4:4 A4:4 G4:4', 'G | G4:4 B4:4 D5:4 B4:4', 'Em | E4:8 A4:8'])
      ]),
    examples: [
      song('ode-to-joy', 'Ode to Joy', 'Beethoven, Symphony No. 9, 1824 (public domain)',
        { style: 'littleOrchestra', key: 'D', time: '4/4', tempo: 108, fill: { bass: 'rootFifth', chords: 'held' }, beat: 'march',
          order: ['A', 'A2', 'B', 'A2'], loop: 'A' }, [
          block('A', ['D | F#4:4 F#4:4 G4:4 A4:4', 'A | A4:4 G4:4 F#4:4 E4:4', 'D | D4:4 D4:4 E4:4 F#4:4', 'A | F#4:6 E4:2 E4:8']),
          block('A2', ['@A.1', '@A.2', '@A.3', 'D | E4:6 D4:2 D4:8']),
          block('B', ['A | E4:4 E4:4 F#4:4 D4:4', 'D | E4:4 F#4:2 G4:2 F#4:4 D4:4', 'A | E4:4 F#4:2 G4:2 F#4:4 E4:4', 'A | D4:4 E4:4 A3:8'])
        ]),
      song('irish-washerwoman', 'The Irish Washerwoman', 'Traditional jig, printed in the 1790s (public domain)',
        { loudness: { chords: 13 }, style: 'folkTune', key: 'G', time: '6/8', tempo: 116, fill: { bass: 'rootFifth', chords: 'held' }, beat: 'jig',
          order: ['A', 'A', 'B', 'B'], loop: 'A' }, [
          block('A', [
            'G | B4:2 G4:2 G4:2 D4:2 G4:2 G4:2', 'G | B4:2 G4:2 B4:2 D5:2 C5:2 B4:2',
            'Am | C5:2 A4:2 A4:2 E4:2 A4:2 A4:2', 'D | C5:2 B4:2 C5:2 E5:2 D5:2 C5:2',
            'G | B4:2 G4:2 G4:2 D4:2 G4:2 G4:2', 'G | B4:2 G4:2 B4:2 D5:2 C5:2 B4:2',
            'D | C5:2 B4:2 C5:2 A4:2 D5:2 C5:2', 'G | B4:2 G4:2 G4:2 G4:4 -:2'
          ]),
          block('B', [
            'D | F#5:2 D5:2 D5:2 A4:2 D5:2 D5:2', 'D | F#5:2 D5:2 D5:2 F#5:2 G5:2 A5:2',
            'C | E5:2 C5:2 C5:2 G4:2 C5:2 C5:2', 'C | E5:2 C5:2 C5:2 E5:2 F#5:2 G5:2',
            'D | F#5:2 D5:2 D5:2 A4:2 D5:2 D5:2', 'D | F#5:2 D5:2 D5:2 F#5:2 G5:2 A5:2',
            'Em | B5:2 G5:2 E5:2 F#5:2 G5:2 A5:2', 'G | G5:2 D5:2 B4:2 G4:4 -:2'
          ])
        ]),
      song('wiegenlied', 'Lullaby', 'Brahms, Wiegenlied Op. 49 No. 4, 1868 (public domain)',
        { style: 'lullaby', key: 'C', time: '3/4', tempo: 72, fill: { bass: 'rootFifth', chords: 'held' }, beat: null,
          order: ['Song'], loop: 'Song' }, [
          block('Song', [
            'C | -:8 E4:2 E4:2', 'C | G4:8 E4:2 E4:2', 'C | G4:8 E4:2 G4:2', 'G | C5:4 B4:6 A4:2',
            'G | A4:4 G4:4 D4:2 E4:2', 'G | F4:4 D4:4 D4:2 E4:2', 'G | F4:8 D4:2 F4:2', 'G | B4:2 A4:2 G4:4 B4:4',
            'C | C5:8 C4:2 C4:2', 'F | C5:8 A4:2 F4:2', 'C | G4:8 E4:2 C4:2', 'F | F4:4 G4:4 A4:4',
            'C | G4:8 C4:2 C4:2', 'F | C5:8 A4:2 F4:2', 'C | G4:8 E4:2 C4:2', 'G | F4:4 E4:4 D4:4', 'C | C4:12'
          ])
        ]),
      song('toccata', 'Toccata in D minor, opening', 'Attributed to J. S. Bach, BWV 565, before 1750 (public domain)',
        { thicken: ['tune'], style: 'rockBand', key: 'Dm', time: '4/4', tempo: 120, fill: { bass: 'eighths', chords: 'stabs' }, beat: 'rock-1',
          order: ['Intro', 'Riff', 'Riff', 'Big', 'Riff', 'Outro'], loop: 'Riff' }, [
          block('Intro', [
            'Dm | A5:1 G5:1 A5:12 -:2', 'A | G5:1 F5:1 E5:1 D5:1 C#5:8 D5:4', 'Dm | A4:1 G4:1 A4:12 -:2',
            'A | G4:1 F4:1 E4:1 D4:1 C#4:8 D4:4', 'Dm | A3:1 G3:1 A3:12 -:2', 'Dm | E3:4 F3:4 C#3:4 D3:4; drums=crash-in'
          ], { off: ['chords', 'drums'], bass: 'held' }),
          block('Riff', [
            'Dm | D4:2 D4:2 A4:2 D4:2 C5:2 A4:2 G4:2 A4:2', 'A | F4:2 E4:2 D4:2 C#4:2 D4:8',
            'Dm | D4:2 D4:2 A4:2 D4:2 C5:2 A4:2 G4:2 A4:2', 'A | F4:2 G4:2 A4:2 G4:2 F4:2 E4:2 C#4:4'
          ]),
          block('Big', [
            'Dm | A4:1 G4:1 A4:12 -:2', 'A | G4:1 F4:1 E4:1 D4:1 C#4:8 D4:4', 'Dm | A4:1 G4:1 A4:12 -:2',
            'A | G4:1 F4:1 E4:1 D4:1 C#4:8 D4:4; drums=snare-roll'
          ]),
          block('Outro', ['Dm | D4:16; drums=crash-in'])
        ]),
      song('infernal-galop', 'Infernal Galop', 'Offenbach, Orpheus in the Underworld, 1858 (public domain)',
        { style: 'gameLoop', key: 'C', time: '4/4', tempo: 160, fill: { bass: 'walking', chords: 'stabs' }, beat: 'game-1',
          order: ['A', 'A', 'B', 'B', 'A', 'A'], loop: 'A' }, [
          block('A', [
            'C | C5:4 C5:2 D5:2 F5:2 E5:2 D5:2 G5:2', 'G | G5:4 G5:2 A5:2 E5:2 F5:2 D5:4',
            'G | D5:4 D5:2 F5:2 E5:2 D5:2 C5:2 C6:2', 'C | B5:2 A5:2 G5:2 F5:2 E5:2 D5:2 C5:4'
          ]),
          block('B', [
            'C | C5:2 E5:2 G5:2 C6:2 G5:2 E5:2 C5:4', 'G | B4:2 D5:2 G5:2 B5:2 G5:2 D5:2 B4:4',
            'F | A4:2 C5:2 F5:2 A5:2 F5:2 C5:2 A4:4', 'G | G4:2 B4:2 D5:2 G5:2 F5:4 -:4'
          ])
        ]),
      song('envelope-dance', 'Envelope dance', 'An original tune',
        { style: 'demoTune', key: 'Am', time: '4/4', tempo: 125, fill: { bass: 'octaves', chords: 'pulse' }, beat: 'break-2',
          order: ['Groove', 'A', 'A', 'B', 'A', 'B', 'Outro'], loop: 'A' }, [
          block('Groove', ['@A.1', '@A.2', '@A.3', '@A.4'], { like: 'A', tuneOff: true }),
          block('A', [
            'Am | A4:4 C5:2 E5:2 A5:4 G5:2 E5:2', 'F | F5:4 E5:2 C5:2 A4:8', 'G | G4:4 B4:2 D5:2 G5:4 F5:2 D5:2', 'E | E5:6 D5:2 C5:2 B4:2 G#4:4'
          ]),
          block('B', [
            'Am | E5:2 E5:2 -:2 E5:2 D5:2 C5:2 D5:4', 'F | C5:2 C5:2 -:2 C5:2 B4:2 A4:2 C5:4',
            'G | B4:2 B4:2 -:2 D5:2 G5:4 F5:2 D5:2', 'E | E5:12 -:4'
          ]),
          block('Outro', ['Am | A4:16; drums=crash-in'])
        ]),
      song('neon-drive', 'Neon drive', 'An original tune',
        { thicken: ['bass'], style: 'synthwave', key: 'Am', time: '4/4', tempo: 108, fill: { bass: 'octaves', chords: 'held' }, beat: 'synthwave-1',
          order: ['Intro', 'Verse', 'Chorus', 'Chorus', 'Verse', 'Chorus', 'Outro'], loop: 'Verse' }, [
          block('Intro', ['Am |', 'F |', 'C |', 'G |']),
          block('Verse', ['Am | E5:6 D5:2 C5:4 A4:4', 'F | C5:6 A4:2 F4:8', 'C | G4:4 C5:4 E5:4 G5:4', 'G | F5:6 E5:2 D5:8']),
          block('Chorus', ['Am | A5:8 G5:4 E5:4', 'F | F5:8 E5:4 C5:4', 'C | E5:4 G5:4 C6:4 B5:4', 'G | B5:8 G5:4 D5:4; drums=synth-tom-fill']),
          block('Outro', ['Am | A5:16; drums=crash-in'])
        ]),
      song('cold-city', 'Cold city', 'An original tune',
        { loudness: { tune: 13 }, thicken: ['bass'], style: 'darkwave', key: 'Em', time: '4/4', tempo: 120, fill: { bass: 'eighths', chords: 'held' }, beat: 'darkwave-1',
          order: ['Intro', 'A', 'A', 'B', 'A', 'B', 'Outro'], loop: 'A' }, [
          block('Intro', ['Em |', 'C |', 'Am |', 'Bm |'], { off: ['chords'] }),
          block('A', ['Em | B4:8 G4:4 E4:4', 'C | C5:8 B4:4 G4:4', 'Am | A4:6 B4:2 C5:4 E5:4', 'Bm | D5:8 B4:4 F#4:4']),
          block('B', ['Em | E5:4 D5:4 B4:8', 'C | E5:4 G5:4 E5:8', 'Am | C5:4 B4:4 A4:4 C5:4', 'Bm | B4:16']),
          block('Outro', ['Em | E4:16'], { off: ['drums'] })
        ]),
      song('deep-space', 'Deep space', 'An original tune',
        { style: 'sciFi', key: 'Am', time: '4/4', tempo: 90, fill: { bass: 'steady', chords: 'held' }, beat: 'sci-fi-pulse',
          order: ['Intro', 'A', 'B', 'A', 'Outro'], loop: 'Intro' }, [
          block('Intro', ['@A.1', '@A.2', '@A.3', '@A.4'], { like: 'A', tuneOff: true, off: ['drums'] }),
          block('A', ['Am | E5:12 D5:4', 'Bb | F5:12 E5:2 D5:2', 'Am | E5:8 A4:8', 'G | B4:8 D5:4 G5:4']),
          block('B', ['Am | A5:16', 'Bb | Bb5:8 A5:4 F5:4', 'Am | E5:16', 'G | D5:8 B4:8']),
          block('Outro', ['Am | A4:32', 'Am | ='], { off: ['drums'] })
        ]),
      song('red-alert', 'Red alert', 'An original tune',
        { thicken: ['bass'], style: 'sciFi', key: 'Dm', time: '4/4', tempo: 140, sounds: { chords: 'padArp8', bass: 'bassBuzz2' }, fill: { bass: 'eighths', chords: 'pulse' }, beat: 'sci-fi-pulse',
          order: ['Intro', 'A', 'A', 'B', 'A', 'Outro'], loop: 'A' }, [
          block('Intro', ['Dm |', 'Eb |'], { off: ['chords'] }),
          block('A', [
            'Dm | D5:2 D5:2 -:2 D5:2 F5:2 D5:2 A5:4', 'Eb | Eb5:2 Eb5:2 -:2 Eb5:2 G5:2 Eb5:2 Bb5:4',
            'Dm | D5:2 D5:2 -:2 D5:2 F5:2 D5:2 A5:2 F5:2', 'C | E5:4 C5:4 G4:8'
          ]),
          block('B', ['Dm | A5:8 F5:8', 'Eb | G5:8 Eb5:8', 'Dm | F5:4 E5:4 D5:4 A4:4', 'C | C5:8 E5:8']),
          block('Outro', ['Dm | D5:16; drums=crash-in'])
        ]),
      song('press-start', 'Press start', 'An original tune',
        { style: 'gameLoop', key: 'C', time: '4/4', tempo: 140, fill: { bass: 'walking', chords: 'stabs' }, beat: 'game-1',
          order: ['A', 'A', 'B'], loop: 'A' }, [
          block('A', [
            'C | G4:2 C5:2 E5:2 G5:6 E5:2 G5:2', 'Bb | F5:4 D5:4 Bb4:8', 'F | A4:2 C5:2 F5:2 A5:6 G5:2 F5:2', 'C | E5:4 G5:4 C6:8'
          ]),
          block('B', [
            'C | C6:2 C6:2 C6:2 G5:2 C6:8', 'Bb | Bb5:2 Bb5:2 Bb5:2 F5:2 Bb5:8',
            'F | A5:2 G5:2 F5:2 A5:2 G5:2 F5:2 E5:2 D5:2', 'C | C5:4 G4:4 C5:8; drums=build-up'
          ])
        ]),
      song('level-1', 'Level 1', 'An original tune',
        { style: 'gameLoop', key: 'G', time: '4/4', tempo: 150, sounds: { chords: 'padPlain8', bass: 'bassPlain3' }, fill: { bass: 'walking', chords: 'stabs' }, beat: 'game-2',
          order: ['A', 'A', 'B', 'B', 'A'], loop: 'A' }, [
          block('A', [
            'G | B4:2 D5:2 G5:2 D5:2 B4:2 D5:2 G5:4', 'D | A4:2 D5:2 F#5:2 D5:2 A4:2 D5:2 F#5:4',
            'Em | G4:2 B4:2 E5:2 B4:2 G4:2 B4:2 E5:4', 'C | E5:2 D5:2 C5:2 B4:2 A4:4 D5:4'
          ]),
          block('B', ['G | G5:4 F#5:4 E5:4 D5:4', 'D | F#5:6 E5:2 D5:8', 'Em | E5:4 D5:4 B4:4 G4:4', 'C | A4:6 B4:2 C5:4 D5:4'])
        ]),
      song('boss-fight', 'Boss fight', 'An original tune',
        { style: 'gameLoop', key: 'Em', time: '4/4', tempo: 165, sounds: { chords: 'padArp2', bass: 'bassBuzz8' }, fill: { bass: 'octaves', chords: 'pulse' }, beat: 'break-1',
          order: ['Intro', 'A', 'A', 'B', 'A'], loop: 'A' }, [
          block('Intro', ['Em |', 'Em |'], { off: ['chords'] }),
          block('A', [
            'Em | E5:2 E5:2 G5:2 E5:2 B5:4 A5:2 G5:2', 'C | E5:2 E5:2 G5:2 E5:2 C6:4 B5:2 A5:2',
            'D | D5:2 F#5:2 A5:2 D6:4 C6:2 B5:2 A5:2', 'B | B5:4 A5:2 G5:2 F#5:4 D#5:4'
          ]),
          block('B', ['Em | E6:8 D6:4 B5:4', 'C | C6:8 B5:4 G5:4', 'D | A5:4 F#5:4 D5:4 A5:4', 'B | B5:16; drums=snare-roll'])
        ])
    ]
  };
})();
