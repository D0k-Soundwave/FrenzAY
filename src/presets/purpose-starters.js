// SPDX-License-Identifier: CC0-1.0
// Starters by purpose (UIX-033): a short tune of its own for what the music
// is for, in the app's existing sounds (the Game loop style's sounds and
// chip kit). Each sets the song's length, whether it loops, a fitting tempo
// and the profile: 'game' (game-safe export, a size made to fit inside a
// game) or 'alone' (a tune on its own, showcase). The tunes are written as
// the style starters' tunes are (presets/starter-tunes.js, ui/start-model.js):
// 'Chord | tune ; bass=... ; drums=beat', 16 steps a bar.
//
// Length is the bars of the order at the tempo: seconds = bars x 4 x 60 /
// tempo [C]: 96 bpm 12 bars = 30.0 s; 144 bpm 3 bars = 5.0 s; 128 bpm 48
// bars = 90.0 s; 96 bpm 18 bars = 45.0 s; 144 bpm 24 bars = 40.0 s; 120 bpm
// 3 bars = 6.0 s. A tune that plays once has loops: false, the tag on its
// card; its song has no loop point (EXP-014, core.playsOnce).
'use strict';
(function () {
  var App = window.App = window.App || {};
  var presets = App.presets = App.presets || {};

  var SOUNDS = { tune: 'leadPlain3', chords: 'padArp2', bass: 'bassArp7' };
  var CHORDS = '(c:3 -:1)*4';

  function block(name, beat, bars) { return { name: name, beat: beat, chords: CHORDS, bars: bars }; }
  function def(head, blocks) {
    var t = { time: '4/4', kit: 'chipKit', sounds: SOUNDS, fill: { bass: 'walking', chords: 'stabs' }, blocks: blocks };
    Object.keys(head).forEach(function (k) { t[k] = head[k]; });
    return t;
  }

  presets.purposeStarters = {
    list: [
      // Game level loop: 12 bars of C, Am, F, G, the last bar leading back to the first.
      def({ id: 'gameLevel', title: 'Game level loop', seconds: 30, loops: true, profile: 'game', key: 'C', tempo: 96, order: ['A', 'B', 'C'], loop: 'A' }, [
        block('A', 'game-1', [
          'C | C5:2 E5:2 G5:4 E5:2 C5:2 G4:4 ; bass=(C2:2 C3:2)*4',
          'Am | A4:2 C5:2 E5:4 C5:2 A4:2 E4:4 ; bass=(A1:2 A2:2)*4',
          'F | F4:2 A4:2 C5:4 A4:2 F4:2 C5:4 ; bass=(F1:2 F2:2)*4',
          'G | G4:2 B4:2 D5:4 B4:2 G4:2 D5:4 ; bass=(G1:2 G2:2)*4'
        ]),
        block('B', 'game-1', [
          'C | E5:4 G5:4 E5:4 C5:4 ; bass=(C2:2 C3:2)*4',
          'Am | E5:4 A5:4 E5:4 C5:4 ; bass=(A1:2 A2:2)*4',
          'F | A5:4 F5:4 C5:4 A4:4 ; bass=(F1:2 F2:2)*4',
          'G | D5:4 G5:4 B4:4 D5:4 ; bass=(G1:2 G2:2)*4'
        ]),
        block('C', 'game-1', [
          '@A.1', '@B.2', '@A.3',
          'G | G4:2 B4:2 D5:2 G5:2 D5:4 B4:4 ; bass=(G1:2 G2:2)*4 ; drums=snare-roll'
        ])
      ]),

      // Jingle: three bars, a rising run, a turn and a held end note; it plays once.
      def({ id: 'jingle', title: 'Jingle', seconds: 5, loops: false, profile: 'game', key: 'C', tempo: 144, order: ['A'], loop: 'A' }, [
        block('A', 'game-1', [
          'C | C5:2 E5:2 G5:2 C6:2 G5:2 E5:2 G5:2 C6:2 ; bass=C2:4 C3:4 C2:4 C3:4',
          'G | G5:2 B5:2 G5:2 B5:2 D5:2 G5:2 B5:2 G5:2 ; bass=G1:4 G2:4 G1:4 G2:4',
          'C | E5:2 G5:2 C6:12 ; bass=C2:16'
        ])
      ]),

      // Loading-screen tune: 48 bars, a flowing minor tune and its answer, round three times.
      def({ id: 'loadingScreen', title: 'Loading-screen tune', seconds: 90, loops: true, profile: 'alone', key: 'Am', tempo: 128,
        order: ['A', 'B', 'A', 'B', 'A', 'B'], loop: 'A' }, [
        block('A', 'game-2', [
          'Am | A4:2 C5:2 E5:2 C5:2 A4:2 C5:2 E5:4 ; bass=(A1:2 A2:2)*4',
          'F | F4:2 A4:2 C5:2 A4:2 F4:2 A4:2 C5:4 ; bass=(F1:2 F2:2)*4',
          'C | C5:2 E5:2 G5:2 E5:2 C5:2 E5:2 G5:4 ; bass=(C2:2 C3:2)*4',
          'G | G4:2 B4:2 D5:2 B4:2 G4:2 B4:2 D5:4 ; bass=(G1:2 G2:2)*4',
          '@A.1', '@A.2', '@A.3',
          'G | G4:2 B4:2 D5:4 B4:4 G4:4 ; bass=(G1:2 G2:2)*4 ; drums=snare-roll'
        ]),
        block('B', 'game-2', [
          'Am | E5:4 A5:4 G5:4 E5:4 ; bass=(A1:2 A2:2)*4',
          'F | F5:4 A5:4 G5:2 F5:2 C5:4 ; bass=(F1:2 F2:2)*4',
          'C | G5:4 E5:4 C5:4 E5:4 ; bass=(C2:2 C3:2)*4',
          'G | D5:4 G5:4 B5:4 G5:4 ; bass=(G1:2 G2:2)*4',
          '@B.1', '@B.2', '@B.3',
          'G | G5:2 F5:2 D5:4 B4:4 G4:4 ; bass=(G1:2 G2:2)*4 ; drums=snare-roll'
        ])
      ]),

      // Title tune: 18 bars, a slow rising theme, a lift and a close that comes back round.
      def({ id: 'titleTune', title: 'Title tune', seconds: 45, loops: true, profile: 'alone', key: 'Am', tempo: 96, order: ['A', 'B', 'C'], loop: 'A' }, [
        block('A', 'rock-half', [
          'Am | E5:6 A5:2 G5:4 E5:4 ; bass=A1:8 A2:8',
          'F | F5:6 A5:2 C6:4 A5:4 ; bass=F1:8 F2:8',
          'C | G5:6 E5:2 C5:4 E5:4 ; bass=C2:8 C3:8',
          'G | D5:6 G5:2 B5:4 G5:4 ; bass=G1:8 G2:8',
          'Am | E5:4 A5:4 C6:4 A5:4 ; bass=A1:8 A2:8',
          'G | B5:4 G5:4 D5:4 B4:4 ; bass=G1:8 G2:8'
        ]),
        block('B', 'rock-half', [
          'F | A5:4 C6:4 A5:4 F5:4 ; bass=F1:8 F2:8',
          'C | G5:4 C6:4 G5:4 E5:4 ; bass=C2:8 C3:8',
          'G | G5:4 B5:4 G5:4 D5:4 ; bass=G1:8 G2:8',
          'Am | E5:4 A5:4 E5:4 C5:4 ; bass=A1:8 A2:8',
          '@A.5',
          'G | D5:4 G4:4 B4:4 D5:4 ; bass=G1:8 G2:8 ; drums=snare-roll'
        ]),
        block('C', 'rock-half', [
          '@A.1', '@A.2', '@A.3', '@A.4',
          'Am | C6:4 A5:4 E5:4 A4:4 ; bass=A1:8 A2:8',
          'C | C5:12 -:4 ; bass=C2:16'
        ])
      ]),

      // Boss fight: 24 bars at 144 bpm, running sixteenths over a driving bass, a high block that answers.
      def({ id: 'bossFight', title: 'Boss fight', seconds: 40, loops: true, profile: 'game', key: 'Am', tempo: 144,
        order: ['A', 'B', 'A', 'B', 'A', 'B'], loop: 'A' }, [
        block('A', 'game-2', [
          'Am | A4:1 C5:1 E5:1 C5:1 A4:1 C5:1 E5:1 C5:1 A4:1 C5:1 E5:1 A5:1 G5:2 E5:2 ; bass=(A1:1 A1:1 A2:2)*4',
          'Dm | D5:1 F5:1 A5:1 F5:1 D5:1 F5:1 A5:1 F5:1 D5:2 F5:2 A5:4 ; bass=(D2:1 D2:1 D3:2)*4',
          'G | G5:1 B5:1 D5:1 B5:1 G5:1 B5:1 D5:1 B5:1 G5:2 B5:2 D5:4 ; bass=(G1:1 G1:1 G2:2)*4',
          'Am | E5:2 C5:2 A4:4 E5:2 A5:2 C6:4 ; bass=(A1:1 A1:1 A2:2)*4 ; drums=snare-roll'
        ]),
        block('B', 'game-2', [
          'F | F5:2 A5:2 C6:4 A5:2 F5:2 C5:4 ; bass=(F1:1 F1:1 F2:2)*4',
          'G | G5:2 B5:2 G5:4 D5:2 G5:2 B5:4 ; bass=(G1:1 G1:1 G2:2)*4',
          'Am | A5:1 G5:1 E5:1 C5:1 A4:1 C5:1 E5:1 G5:1 A5:8 ; bass=(A1:1 A1:1 A2:2)*4',
          'G | B4:2 D5:2 G5:4 D5:2 B4:2 G4:4 ; bass=(G1:1 G1:1 G2:2)*4 ; drums=snare-roll'
        ])
      ]),

      // Level complete: three bars, a climbing fanfare and a held chord; it plays once.
      def({ id: 'levelComplete', title: 'Level complete', seconds: 6, loops: false, profile: 'game', key: 'C', tempo: 120, order: ['A'], loop: 'A' }, [
        block('A', 'game-1', [
          'C | G4:2 C5:2 E5:2 G5:2 E5:2 G5:2 C6:4 ; bass=C2:4 C3:4 C2:4 C3:4',
          'F | A4:2 C5:2 F5:2 A5:2 F5:2 A5:2 C6:4 ; bass=F1:4 F2:4 F1:4 F2:4',
          'C | E5:2 G5:2 C6:12 ; bass=C2:16'
        ])
      ])
    ]
  };
})();
