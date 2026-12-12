// SPDX-License-Identifier: CC0-1.0
// The Rock band starter tune as it was before the genre rewrites (b-work
// 3cd3ff78, 9 December 2026): the song the hiss-check tests give their
// earlier lead and bass, a song the whole-note hiss rule reaches.
'use strict';
module.exports = {
 id: 'rockBand',
 time: '4/4',
 blocks: [
  {
   name: 'A',
   bars: [
    'Em | E4:2 -:1 E4:1 G4:2/ E4:1 -:1 A4:2/ G4:1 E4:1 D4:2 E4:2 ; chords=E2+B2+E3:2 (E2+B2+E3:1 -:1)*2 E2+B2+E3:3 -:1 (E2+B2+E3:1 -:1)*3 ; bass=E1:2*8',
    'C | E4:2 -:1 E4:1 G4:2/ E4:1 -:1 A4:2/ G4:1 E4:1 G4:2 C5:2 ; chords=C3+G3+C4:2 (C3+G3+C4:1 -:1)*2 C3+G3+C4:3 -:1 (C3+G3+C4:1 -:1)*3 ; bass=C2:2*8',
    'D | E4:2 -:1 E4:1 G4:2/ E4:1 -:1 A4:2/ A4:1 B4:1 A4:2 F#4:2 ; chords=D3+A3+D4:2 (D3+A3+D4:1 -:1)*2 D3+A3+D4:3 -:1 (D3+A3+D4:1 -:1)*3 ; bass=D2:2*8',
    'Em | E4:2 -:1 E4:1 G4:2/ A4:1 B4:1 D5:2/ B4:2 E5:4/ ; chords=E2+B2+E3:2 (E2+B2+E3:1 -:1)*2 E2+B2+E3:3 -:1 (E2+B2+E3:1 -:1)*3 ; bass=E1:2*6 G1:2 A1:2',
    '@A.1',
    '@A.2',
    '@A.3',
    'B | B3:2 -:1 B3:1 D4:2/ B3:1 -:1 F#4:2/ E4:1 D4:1 B3:4 ; chords=B2+F#3+B3:2 (B2+F#3+B3:1 -:1)*2 B2+F#3+B3:3 -:1 (B2+F#3+B3:1 -:1)*3 ; bass=B1:2*6 A1:2 F#1:2'
   ],
   beat: 'rock-crash'
  },
  {
   name: 'B',
   bars: [
    'G | G4:2 B4:2 D5:8/ B4:2 D5:2 ; chords=(G2+D3+G3:4 (G2+D3+G3:1 -:1)*2)*2 ; bass=G1:2*8',
    'D | F#5:2 E5:2 D5:8/ A4:4 ; chords=(D3+A3+D4:4 (D3+A3+D4:1 -:1)*2)*2 ; bass=D2:2*8',
    'Em | G5:2 F#5:2 E5:8/ B4:2 D5:2 ; chords=(E2+B2+E3:4 (E2+B2+E3:1 -:1)*2)*2 ; bass=E1:2*8',
    'C | E5:2 D5:2 C5:4/ E5:4 G5:4 ; chords=(C3+G3+C4:4 (C3+G3+C4:1 -:1)*2)*2 ; bass=C2:2*8',
    '@B.1',
    '@B.2',
    'C | G5:2 E5:2 G5:4/ A5:8/ ; chords=(C3+G3+C4:4 (C3+G3+C4:1 -:1)*2)*2 ; bass=C2:2*8',
    'B | B5:6/ A5:2 F#5:2 D5:2 B4:4 ; chords=(B2+F#3+B3:4 (B2+F#3+B3:1 -:1)*2)*2 ; bass=B1:2*8 ; drums=tom-run'
   ],
   beat: 'rock-crash'
  }
 ],
 key: 'Em',
 tempo: 125,
 kit: 'rockKit',
 fill: {
  bass: 'eighths',
  chords: 'stabs'
 },
 sounds: {
  tune: 'leadPlain3',
  chords: 'padPlain8',
  bass: 'bassBuzz2'
 },
 planner: {
  partWays: {
   chords: {
    sharedChordNotes: false,
    doubledNotes: false
   }
  }
 },
 beats: {
  'rock-crash': {
   bars: 8,
   lines: {
    kick: 'X.......x.x.....X.......x.x.....X.......x.x.....X.......x.x.....X.......x.x.....X.......x.x.....X.......x.x.....X.......x.x.....',
    snare: '....X.......X.......X.......X.......X.......X.......X.......X.......X.......X.......X.......X.......X.......X.......X.......X...',
    hat: '..x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.',
    crash: 'X...............................................................................................................................'
   }
  }
 },
 order: [
  'A',
  'B'
 ],
 loop: 'A'
};
