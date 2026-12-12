// SPDX-License-Identifier: CC0-1.0
// The Drum and bass starter tune as it was before the genre rewrites (b-work
// 9dbb892e, 10 December 2026): the song the buzz-end-low tests give a marked
// buzz bass, whose PT3 they export (the rewrite with that bass swapped in
// is not exact in PT3: 3,737 of 3,864 frames on the 128K, measured).
'use strict';
module.exports = {
 id: 'drumAndBass',
 time: '4/4',
 blocks: [
  {
   name: 'A',
   bars: [
    'Fm | C5:16 ; bass=F1:3 F1:3 F1:2 F1:3 F1:3 F1:2',
    '@A.1',
    'Db | Db5:16 ; bass=Db1:3 Db1:3 Db1:2 Db1:3 Db1:3 Db1:2',
    'Eb | Db5:16 ; bass=Eb1:3 Eb1:3 Eb1:2 Eb1:3 Eb1:3 Eb1:2',
    'Fm | Eb5:16 ; bass=F1:3 F1:3 F1:2 F1:3 F1:3 F1:2',
    '@A.5',
    'Db | F5:16 ; bass=Db1:3 Db1:3 Db1:2 Db1:3 Db1:3 Db1:2',
    'Eb | F5:12 -:4 ; bass=Eb1:3 Eb1:3 Eb1:2 Eb1:3 Eb1:3 Eb1:2'
   ],
   beat: 'dnb-intro-drop',
   chords: 'c:16'
  },
  {
   name: 'B',
   bars: [
    'Db | F5:8 Ab5:8 ; bass=Db1:16',
    'Db | Ab5:16 ; bass=Db1:16!sink',
    'Fm | G5:8 F5:8 ; bass=F1:16',
    'Fm | C5:16 ; bass=F1:16!sink',
    '@B.1',
    'Db | Bb5:16 ; bass=Db1:16',
    'Eb | G5:8 Bb5:8 ; bass=Eb1:16',
    'Eb | G5:12 -:4 ; bass=Eb1:16!sink ; drums=dnb-fill'
   ],
   beat: 'dnb-2',
   chords: 'c:16'
  }
 ],
 key: 'Fm',
 tempo: 187.6,
 kit: 'chipKit',
 fill: {
  bass: 'rolling',
  chords: 'held'
 },
 sounds: {
  tune: 'leadPlain9',
  chords: 'padArp6',
  bass: 'bassBuzz8'
 },
 marks: {
  sink: {
   buzzSlide: {
    delay: 2,
    step: 1
   }
  }
 },
 beats: {
  'dnb-intro-drop': {
   bars: 8,
   lines: {
    kick: 'X.........X.....X.........X.....X.........X.....X.........X.....X.........X.....X.x.......X.....X.........X.....X.x.......X.....',
    snare: '....X.......X.......X.......X.......X.......X.......X.......X.......X..o.o..X.......X.......X.oo....X..o.o..X.......X.......X.oo',
    hat: 'x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.'
   }
  },
  'dnb-fill': {
   lines: {
    kick: 'X.........X.....',
    snare: '....X..o.o.xXxXX',
    hat: 'x.x.x.x.x.......'
   }
  }
 },
 order: [
  'A',
  'B'
 ],
 loop: 'A'
};
