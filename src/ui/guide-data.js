// SPDX-License-Identifier: GPL-3.0-or-later
// The "How songs work" guide's pages and examples as data (BGN-021; docs/design/how-songs-work.md).
// A page: { topic, blocks }, each block { p: id }, { l: [ids] } or { ex: example id }, its words
// under guide.<topic>.* in strings-guide-en.js. An example is either
//   { id, caption, tune }  a short pattern, written as a starter tune (ui/start-model.js), or
//   { id, caption, cut }   bars cut out of a built-in song: { from (a starter tune's id), segs, order },
//                          each seg { block, bars: [first, last], name, drop: [parts], dropBars: { bars, parts } }.
// The bar lines are the starter tunes' own: 'Chord | notes ; chords=... ; bass=... ; drums=...'.
// Loaded with the guide and with command search (NFR-008).
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  // A short pattern: its blocks, one bar each line; the sounds and the beat are the guide's own.
  function tune(id, head, blocks) {
    var t = {
      id: id, time: '4/4', key: 'C', tempo: 120, kit: 'rockKit',
      fill: { bass: 'rootFifth', chords: 'held' },
      sounds: { tune: 'leadPlain3', chords: 'padPlain3', bass: 'bassPlain1' },
      blocks: blocks
    };
    Object.keys(head || {}).forEach(function (k) { t[k] = head[k]; });
    t.order = t.blocks.map(function (b) { return b.name; });
    t.loop = t.order[0];
    return t;
  }
  function one(bars, beat) { return [{ name: 'A', beat: beat, bars: bars }]; }
  function ex(id, caption, def) { return { id: id, caption: caption, tune: def }; }
  function cutOf(id, caption, from, segs, order) { return { id: id, caption: caption, cut: { from: from, segs: segs, order: order } }; }
  function seg(block, first, last, more) {
    var s = { block: block, bars: [first, last] };
    Object.keys(more || {}).forEach(function (k) { s[k] = more[k]; });
    return s;
  }

  // The 48-bar plan (page 6): an intro and a bridge of their own, the verse (A) and chorus (B) of Four-chord pop.
  var PLAN = [
    seg('A', 1, 4, { name: 'Intro', drop: ['tune', 'drums'] }),
    seg('A', 1, 8, { name: 'A' }),
    seg('B', 1, 8, { name: 'B' }),
    seg('B', 1, 4, { name: 'Bridge', drop: ['drums'] })
  ];
  var PLAN_TAKEN = PLAN.concat([seg('B', 1, 8, { name: 'B2', dropBars: { bars: [7, 8], parts: ['bass', 'drums'] } })]);

  var examples = [
    // Page 1. Notes
    ex('notes.a', 'guide.notes.a', tune('guideScaleMajor', {}, one([
      'C | C4:2 D4:2 E4:2 F4:2 G4:2 A4:2 B4:2 C5:2'
    ]))),
    ex('notes.b', 'guide.notes.b', tune('guideScaleMinor', { key: 'Am' }, one([
      'Am | A3:2 B3:2 C4:2 D4:2 E4:2 F4:2 G4:2 A4:2'
    ]))),
    ex('notes.c', 'guide.notes.c', tune('guideScalePenta', { key: 'Am' }, one([
      'Am | A3:2 C4:2 D4:2 E4:2 G4:2 E4:2 D4:2 C4:2'
    ]))),
    ex('notes.d', 'guide.notes.d', tune('guideOctave', {}, one([
      'C | C4:8 C5:8'
    ]))),

    // Page 2. Rhythm
    ex('rhythm.a', 'guide.rhythm.a', tune('guideLengths', {}, one([
      'C | G4:4 G4:2 A4:2 B4:8'
    ]))),
    ex('rhythm.b', 'guide.rhythm.b', tune('guideRock', {}, [{ name: 'A', beat: 'rock-1', bars: ['C | -:16'] }])),
    ex('rhythm.c', 'guide.rhythm.c', tune('guideDisco', {}, [{ name: 'A', beat: 'disco-1', bars: ['C | -:16'] }])),
    cutOf('rhythm.d', 'guide.rhythm.d', 'blues', [seg('A', 1, 2)], [0]),

    // Page 3. Chords
    ex('chords.a', 'guide.chords.a', tune('guideMajorMinor', {}, one([
      'C | -:16 ; chords=c:16',
      'Am | -:16 ; chords=c:16'
    ]))),
    cutOf('chords.b', 'guide.chords.b', 'fourChordPop', [seg('A', 1, 4), seg('B', 1, 4)], [0, 1]),
    ex('chords.c', 'guide.chords.c', tune('guideOpenClosed', {}, one([
      'C | -:16 ; chords=c:16 ; bass=C2:16', 'F | -:16 ; chords=c:16 ; bass=F2:16', 'C | -:16 ; chords=c:16 ; bass=C2:16', 'G | -:16 ; chords=c:16 ; bass=G2:16',
      'C | -:16 ; chords=c:16 ; bass=C2:16', 'F | -:16 ; chords=c:16 ; bass=F2:16', 'G | -:16 ; chords=c:16 ; bass=G2:16', 'C | -:16 ; chords=c:16 ; bass=C2:16'
    ]))),
    cutOf('chords.d', 'guide.chords.d', 'blues', [seg('A', 1, 4)], [0]),

    // Page 4. Bass
    ex('bass.a', 'guide.bass.a', tune('guideBassSteady', {}, one(['C | -:16 ; chords=c:16 ; bass=C2:4 C2:4 C2:4 C2:4']))),
    ex('bass.b', 'guide.bass.b', tune('guideBassFifth', {}, one(['C | -:16 ; chords=c:16 ; bass=C2:8 G2:8']))),
    cutOf('bass.c', 'guide.bass.c', 'gameLoop', [seg('A', 1, 1)], [0]),
    ex('bass.d', 'guide.bass.d', tune('guideBassWalk', {}, one([
      'C | -:16 ; chords=c:16 ; bass=C2:4 E2:4 G2:4 E2:4',
      'F | -:16 ; chords=c:16 ; bass=F2:16'
    ]))),
    cutOf('bass.e', 'guide.bass.e', 'fourChordPop', [seg('A', 1, 5)], [0]),

    // Page 5. Melody
    ex('melody.a', 'guide.melody.a', tune('guideQuestion', {}, one([
      'C | E4:2 G4:2 A4:2 G4:6 -:4 ; chords=c:16',
      'G | D4:8 -:8 ; chords=c:16',
      'C | E4:2 G4:2 A4:2 G4:6 -:4 ; chords=c:16',
      'C | C4:8 -:8 ; chords=c:16'
    ]))),
    cutOf('melody.b', 'guide.melody.b', 'fourChordPop', [seg('A', 1, 4)], [0]),
    cutOf('melody.c', 'guide.melody.c', 'fourChordPop', [seg('A', 5, 8)], [0]),
    cutOf('melody.d', 'guide.melody.d', 'gameLoop', [seg('A', 1, 2)], [0]),

    // Page 6. Song structure
    cutOf('structure.a', 'guide.structure.a', 'fourChordPop', PLAN, [0, 1, 2, 1, 2, 3, 2]),
    cutOf('structure.b', 'guide.structure.b', 'gameLoop', [seg('A', 1, 8), seg('B', 1, 8)], [0, 1]),
    cutOf('structure.c', 'guide.structure.c', 'gameLoop', [seg('A', 8, 8)], [0]),
    cutOf('structure.d', 'guide.structure.d', 'fourChordPop', PLAN_TAKEN, [0, 1, 2, 1, 4, 3, 2]),

    // Page 7. Channels
    ex('channels.a', 'guide.channels.a', tune('guideRun', { sounds: { tune: 'leadPlain3', chords: 'padArp7', bass: 'bassPlain1' } }, one([
      'C | -:16 ; chords=C4:16',
      'C | C4:2 E4:2 G4:2 C4:2 E4:2 G4:2 C4:2 E4:2'
    ]))),
    ex('channels.b', 'guide.channels.b', tune('guideTurns', {}, one([
      'C | E4:2 G4:2 C5:4 -:8 ; bass=C2:8 D2:2 E2:2 F2:2 G2:2'
    ]))),
    ex('channels.c', 'guide.channels.c', tune('guideEcho', { sounds: { tune: 'leadPlain3', chords: 'padPlain3', bass: 'bassPlain1', counter: 'leadPlain3' } }, one([
      'C | C5:3 -:1 E5:3 -:1 G5:7 -:1 ; counter=-:3 C5:3@8 -:1 E5:3@8 -:1 G5:5@8'
    ]))),
    cutOf('channels.d', 'guide.channels.d', 'blues', [seg('A', 1, 2)], [0])
  ];

  var pages = [
    { topic: 'notes', blocks: [{ p: 'p1' }, { p: 'p2' }, { p: 'p3' }, { l: ['l1', 'l2', 'l3'] }, { p: 'p4' }, { p: 'p5' }, { ex: ['notes.a', 'notes.b', 'notes.c', 'notes.d'] }] },
    { topic: 'rhythm', blocks: [{ p: 'p1' }, { p: 'p2' }, { p: 'p3' }, { l: ['l1', 'l2', 'l3', 'l4', 'l5'] }, { p: 'p4' }, { p: 'p5' }, { l: ['l6', 'l7', 'l8'] }, { p: 'p6' }, { p: 'p7' }, { ex: ['rhythm.a', 'rhythm.b', 'rhythm.c', 'rhythm.d'] }] },
    { topic: 'chords', blocks: [{ p: 'p1' }, { p: 'p2' }, { l: ['l1', 'l2'] }, { p: 'p3' }, { p: 'p4' }, { p: 'p5' }, { l: ['l3', 'l4'] }, { p: 'p6' }, { p: 'p7' }, { ex: ['chords.a', 'chords.b', 'chords.c', 'chords.d'] }] },
    { topic: 'bass', blocks: [{ p: 'p1' }, { p: 'p2' }, { p: 'p3' }, { l: ['l1', 'l2', 'l3', 'l4'] }, { p: 'p4' }, { p: 'p5' }, { p: 'p6' }, { p: 'intro' }, { ex: ['bass.a', 'bass.b', 'bass.c', 'bass.d', 'bass.e'] }] },
    { topic: 'melody', blocks: [{ p: 'p1' }, { p: 'p2' }, { l: ['l1', 'l2', 'l3', 'l4', 'l5'] }, { p: 'p3' }, { ex: ['melody.a', 'melody.b', 'melody.c', 'melody.d'] }] },
    { topic: 'structure', blocks: [{ p: 'p1' }, { p: 'p2' }, { l: ['l1', 'l2', 'l3', 'l4', 'l5', 'l6', 'l7', 'l8'] }, { p: 'p3' }, { p: 'p4' }, { p: 'p5' }, { ex: ['structure.a', 'structure.b', 'structure.c', 'structure.d'] }] },
    { topic: 'channels', blocks: [{ p: 'p1' }, { p: 'p2' }, { l: ['l1', 'l2', 'l3', 'l4', 'l5', 'l6'] }, { p: 'p3' }, { ex: ['channels.a', 'channels.b', 'channels.c', 'channels.d'] }] }
  ];

  ui.guideData = { pages: pages, examples: examples };
})();
