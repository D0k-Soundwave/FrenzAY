// SPDX-License-Identifier: CC0-1.0
// The lessons (BGN-015, BGN-021, BGN-022; docs/design/lessons.md): one
// Simple lesson for each style starter, Four-chord pop first. A lesson is
// data: its starter (whose tune is the lesson's song), the few changes made
// to that song so the skill is not already done when its step begins, the
// skill and its check, and the guide page it links to. The steps every
// Simple lesson shares are here too, the skill taking step 7. {app}'s own,
// CC0 1.0, as the lesson songs become part of users' songs
// (docs/09-licensing.md). Loaded on first use, with the lesson.
//
// A lesson: { id, starter (a starter tune's id), skill (a check, ui/lesson-checks.js),
//   stage (the stage the skill's step opens), changes, guide (a guide page,
//   BGN-021), softDrums (the drum step's soft words), keyed (the phrases of
//   the skill's words that name chords or notes as in C major, filled from
//   the lesson song's key when shown) }.
// A change: { change: 'fill', part, to } (Fill for me's bass line or chord
//   part), { change: 'sound', part, to } (a chip library sound), or
//   { change: 'lastNote', part, block, to } (the block's last note of the
//   part, a note name), { change: 'shift', part, block, by } (every note of
//   the part in the block moved by `by` semitones), or
//   { change: 'plainChords', block } (the block's
//   seventh chords played as plain major and minor chords, their Chords
//   notes with them: made to the tune before its song is built).
// A step: { check, stage, words (the word ids' stem: .title, .body, .status) }.
// The two Pro lessons (section 8), the tracker and the Timeline: { id, pro,
//   layout, steps: [{ check, words }] }, all on the Pro lesson song
//   (proSong), written in channel cells.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var presets = App.presets = App.presets || {};

  function lesson(id, skill, stage, guide, more) {
    var l = { id: id, starter: id, skill: skill, stage: stage, changes: [], guide: guide };
    Object.keys(more || {}).forEach(function (k) { l[k] = more[k]; });
    return l;
  }
  var SEVENTHS = ['seventh', 'majorSeventh', 'minorSeventh'];

  presets.lessons = {
    // The steps of every Simple lesson (section 3); 'skill' is the lesson's own.
    steps: [
      { check: { kind: 'played' }, stage: 'write', words: 'lesson.step1' },
      { check: { kind: 'changed', part: 'tune', need: 3 }, stage: 'write', words: 'lesson.step2' },
      { check: { kind: 'partSound', part: 'tune' }, stage: 'sounds', words: 'lesson.step3' },
      { check: { kind: 'hits', need: 4 }, stage: 'write', words: 'lesson.step4' },
      { check: { kind: 'addOwn', part: 'chords' }, stage: 'write', words: 'lesson.step5' },
      { check: { kind: 'barChord', bar: 2 }, stage: 'write', words: 'lesson.step6' },
      'skill',
      { check: { kind: 'saved' }, stage: null, words: 'lesson.spectrum' }
    ],
    // The Simple lessons in the list's order: Four-chord pop ("Start
    // here"), then the starters' order (presets/styles.js).
    simple: [
      lesson('fourChordPop', { kind: 'chordOrder', degrees: ['vi', 'IV', 'I', 'V'] }, 'write', 'chords', { keyed: ['Am, F, C, G'] }),
      lesson('gameLoop', { kind: 'loop' }, 'song', 'structure'),
      lesson('demoTune', { kind: 'move', part: 'tune', move: 'echo', need: 4 }, 'write', 'channels'),
      lesson('sciFi', { kind: 'move', part: 'bass', need: 1 }, 'write', 'channels'),
      lesson('drumAndBass', { kind: 'beat', group: 'break' }, 'write', 'rhythm'),
      lesson('italoDisco', { kind: 'sound', part: 'chords', group: ['pad', 'arp'] }, 'sounds', 'chords', {
        changes: [{ change: 'sound', part: 'chords', to: 'padPlain6' }]
      }),
      lesson('blues', { kind: 'chordIs', bar: 3, degree: 'V' }, 'write', 'chords', { keyed: ['(G in C)'] }),
      lesson('reggaeSka', { kind: 'fillPattern', part: 'chords', pattern: 'stabs' }, 'write', 'chords', {
        changes: [{ change: 'fill', part: 'chords', to: 'held' }]
      }),
      lesson('metal', { kind: 'hits', drum: 'kick', need: 4 }, 'write', 'rhythm'),
      lesson('lofiBeats', { kind: 'chordIs', kinds: SEVENTHS }, 'write', 'chords', {
        // Every chord of the tune is a seventh, so the skill would be done:
        // block A's chords are played plain (Dm, G, C, Am) in the lesson song.
        changes: [{ change: 'plainChords', block: 'A' }]
      })
    ],
    // The guide's pages (BGN-021) a lesson links to, by topic.
    guides: ['notes', 'rhythm', 'chords', 'bass', 'melody', 'structure', 'channels'],

    // The Pro lessons (section 8): the tracker in the Classic layout and the
    // Timeline, eight steps each, both on the Pro lesson song.
    pro: [
      proLesson('classic', 'classic', [
        { kind: 'played' },
        { kind: 'cells', channel: 0, need: 3 },
        { kind: 'instrument', need: 1 },
        { kind: 'volume', need: 1 },
        { kind: 'vibrato', need: 1 },
        { kind: 'virtual', need: 1 },
        { kind: 'positionsPlayed' },
        { kind: 'exportTap' }
      ]),
      proLesson('timeline', 'timeline', [
        { kind: 'played' },
        { kind: 'orderMoved' },
        { kind: 'moreBlocks' },
        { kind: 'loopMoved' },
        { kind: 'playsMore' },
        { kind: 'muted' },
        { kind: 'layouts', go: 'classic', back: 'timeline' },
        { kind: 'wavTimes', times: 2 }
      ])
    ],

    // The Pro lesson song (section 2 point 3): written in channel cells, not
    // parts, with the Four-chord pop starter's tune and chords at its tempo
    // (presets/starter-tunes.js): the tune on A, the bass on B, the chords on
    // C struck as the starter strikes them, each as its root with a chord
    // arpeggio. Three instruments, two blocks, A then B, repeating from A.
    // A token: 'G4:2' a note for 2 steps, '-:2' a stop then 2 steps of
    // silence, 'C3maj:3' a note with the major chord's arpeggio ('min' the
    // minor's). Each block's first note on a channel names its instrument
    // and volume.
    proSong: {
      key: 'C', tempo: 120, time: '4/4', rowsPerBeat: 4,
      // Instruments as volumes a frame (hex digits) and the frame they loop from.
      instruments: [
        { name: 'Lead', levels: 'FEDCBA', loop: 5 },
        { name: 'Bass', levels: 'FFEEDDC', loop: 6 },
        { name: 'Pluck', levels: 'FEDCBA9876543210', loop: 15 }
      ],
      // The chord arpeggios, in semitones above the root.
      arpeggios: { maj: { name: 'Major', steps: [0, 4, 7] }, min: { name: 'Minor', steps: [0, 3, 7] } },
      // Each channel: its instrument (from 0) and volume.
      channels: [{ instrument: 0, volume: 15 }, { instrument: 1, volume: 14 }, { instrument: 2, volume: 12 }],
      order: ['A', 'B'], loop: 'A',
      blocks: [
        { name: 'A', bars: [
          ['G4:2 C5:2 C5:2 D5:2 E5:4 C5:4', 'C2:8 C2:6 A1:2', strikes('C3maj')],
          ['D5:4 B4:2 G4:2 D5:6 -:2', 'G1:8 G1:6 B1:2', strikes('G3maj')],
          ['C5:2 E5:2 A5:6 G5:2 E5:4', 'A1:8 A1:6 G1:2', strikes('A3min')],
          ['F5:4 E5:2 D5:2 C5:6 -:2', 'F1:8 F1:6 B1:2', strikes('F3maj')],
          ['G4:2 C5:2 C5:2 D5:2 E5:4 C5:4', 'C2:8 C2:6 A1:2', strikes('C3maj')],
          ['D5:4 B4:2 G4:2 B4:4 D5:4', 'G1:8 G1:6 B1:2', strikes('G3maj')],
          ['E5:2 A5:2 C6:6 B5:2 A5:4', 'A1:8 A1:6 G1:2', strikes('A3min')],
          ['A5:4 F5:4 C5:8', 'F1:8 F1:6 G1:2', strikes('F3maj')]
        ] },
        { name: 'B', bars: [
          ['A4:2 A4:2 C5:2 E5:2 -:2 D5:2 C5:2 E5:2', 'A1:8 A1:6 G1:2', strikes('A3min')],
          ['F5:4 E5:2 C5:2 A4:6 -:2', 'F1:8 F1:6 B1:2', strikes('F3maj')],
          ['G4:2 G4:2 C5:2 E5:2 -:2 D5:2 E5:2 G5:2', 'C2:8 C2:6 A1:2', strikes('C3maj')],
          ['G5:4 F5:2 D5:2 B4:6 -:2', 'G1:8 G1:6 B1:2', strikes('G3maj')],
          ['A4:2 A4:2 C5:2 E5:2 -:2 D5:2 C5:2 E5:2', 'A1:8 A1:6 G1:2', strikes('A3min')],
          ['F5:4 A5:4 C6:6 -:2', 'F1:8 F1:6 B1:2', strikes('F3maj')],
          ['C6:4 G5:2 E5:2 G5:4 E5:4', 'C2:8 C2:6 A1:2', strikes('C3maj')],
          ['D5:8 B4:4 D5:4', 'G1:8 G1:6 B1:2', strikes('G3maj')]
        ] }
      ]
    }
  };

  // A chord struck four times in a bar, as the starter's Chords: three
  // steps on, one off.
  function strikes(chord) { return [chord + ':3 -:1', chord + ':3 -:1', chord + ':3 -:1', chord + ':3 -:1'].join(' '); }
  // A Pro lesson: its layout and its steps, each step's words under the
  // lesson's stand-in ids until the help text has them.
  function proLesson(id, layout, checks) {
    return {
      id: id, pro: true, layout: layout,
      steps: checks.map(function (c, i) { return { check: c, words: 'placeholder.lesson.' + id + '.step' + (i + 1) }; })
    };
  }
})();
