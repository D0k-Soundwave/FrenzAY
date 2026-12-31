// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: BGN-013, SND-009, VCH-009, EXP-008, EXP-012, EDT-020. The starter
// tunes (presets/starter-tunes.js): a 16-bar tune for a style starter, an
// 8-bar A and an 8-bar B, every part written, one drum fill, sounds from the
// chip library. Each fits the chip in the planner's room (no clash to fix,
// every chord heard, nothing the sound check would fix, the buzz in tune)
// and exports exactly to .xay and .tap on the 128K and the Pentagon: every
// register of every frame as the app plays it.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
['src/ui/simple-model.js', 'src/ui/roll-model.js', 'src/ui/write-tools-model.js', 'src/ui/drum-model.js', 'src/ui/chord-model.js',
  'src/presets/part-sounds.js', 'src/presets/sound-library.js', 'src/ui/sounds-model.js', 'src/presets/beats.js', 'src/presets/chord-sets.js',
  'src/presets/styles.js', 'src/presets/songs.js', 'src/ui/start-model.js', 'src/presets/starter-tunes.js'].forEach((f) => load(f));
const { loadApp } = require('../../../scripts/app-loader.js');
const App = loadApp(['formats', 'export', 'optimise', 'fixes']);
const z80 = require('../../helpers/z80-harness.js');
const { appFrames } = require('../../helpers/golden-songs.js');
const { firstPlayIndex, xayFrames } = require('../../helpers/player-runs.js');
const S = App.ui.startModel;
const core = App.core;
const F = App.formats;
const model = App.ui.exportModel;
const lib = App.presets.library.sounds;
const tunes = App.presets.starterTunes.list;
const awaiting = App.presets.starterTunes.awaiting;
const awaiting3 = App.presets.starterTunes.awaiting3;
const awaiting4 = App.presets.starterTunes.awaiting4;
const MACHINES = ['ZX128', 'PENTAGON'];
const MODEL = { ZX128: '128k', PENTAGON: 'pentagon' };
const ROLE = { tune: 'lead', chords: 'pad', bass: 'bass' };
// The starter tunes whose lead loses hiss on some notes under whole-note
// hiss, awaiting D0k's ruling on their sounds. None since no harsh hiss gave
// Rock band, Sci-fi and Spooky leads with no hiss (D0k, 8 December 2026):
// every starter tune has no clash to fix at all.
const HISS_RULING = [];
// The genre rewrites (D0k, 9 December 2026; docs/design/presets/
// genre-rewrites.md): each starter written again from its brief, its tests
// the brief's instead of the 16-bar form: the brief's tempo, key, kit and
// sounds (the approved style designs), its form as blocks in order, the
// loop back to the verse, at least 48 bars before the loop, a crash on the
// first step of every block with drums and a drum fill in the last bar of
// every block that leads into another; Tune, Chords, Bass and drums in
// every block (Fill for me's tests and the lessons need each part in every
// block, so a part the brief rests is written sparse instead: the readings
// in each tune's comment). `tone`: a part whose design has the buzz, played by its tone version, as
// the brief names it or as one buzz a song needs. Readings: Rock band
// plays the pre-chorus before both choruses and Metal the verse before
// the second chorus, so each has 48 bars or more (the brief's forms are
// 44 and 42 bars); Metal's end riff is 4 bars, not 2 (a 2-bar block cannot
// hold its 160 bpm within 0.25% on the Pentagon).
const GENRE = {
  // Rock band, Trance and Spooky taken out with their styles (the ten-styles
  // ruling, 11 December 2026), were: rockBand: 128 bpm, Em, rockKit, loop
  // Verse, leadGuitar, powerChord, bassPicked, Intro 4, Verse 8, Pre 4,
  // Chorus 8, Solo 8, Pre 4, Chorus 8, Outro 4; trance: 138 bpm, Am,
  // synthwaveKit, loop Build, tranceLead, arpPluck, pulseBass, Intro 16,
  // Build 8, Breakdown 16, Build 8, Drop 16, Outro 8, tone tune; spooky: 80
  // bpm, Dm, orchestraKit, loop A, musicBox, tremoloOrgan, cello, Intro 4,
  // A 8, B 8, A2 8, B 8, A2 8, End 4.
  // Metal's lead is D0k's pick of 10 December 2026, the Overdriven guitar
  // with its buzz, so the Bass gives the buzz up (was tune: 'leadGuitar',
  // tone: ['chords']).
  metal: { tempo: 160, key: 'Em', kit: 'rockKit', loop: 'Verse', sounds: { tune: 'overdrivenGuitar', chords: 'powerChord', bass: 'palmChug' },
    form: [['Intro', 4], ['Verse', 8], ['Chorus', 8], ['Break', 4], ['Solo', 8], ['Verse', 8], ['Chorus', 8], ['End', 4]], tone: ['chords', 'bass'] },
  // Synthwave and Darkwave are withdrawn (D0k, 10 December 2026; were
  // synthwave: 110.1 bpm, F#m, synthwaveKit, outrunLead, neonPad,
  // octaveBass, Intro 8, Verse 8, Chorus 8, Bridge 8, Chorus 8, Outro 8, and
  // darkwave: 126 bpm, Em, darkwaveKit, darkLead, coldPad, postPunkBass,
  // Intro 8, Verse 8, Chorus 8, Break 4, Verse 8, Chorus 8, Outro 4).
  drumAndBass: { tempo: 174, key: 'Dm', kit: 'chipKit', loop: 'Drop', sounds: { tune: 'softLead', chords: 'coldPad', bass: 'buzzChorus' },
    form: [['Intro', 8], ['Drop', 16], ['Break', 8], ['Drop', 16], ['Outro', 8]] }
};

function same(actual, expected, what) {
  if (actual.length < expected.length) throw new Error(`${what}: ${actual.length} frames, the app ${expected.length}`);
  for (let i = 0; i < expected.length; i++) {
    for (let r = 0; r < 14; r++) if (actual[i][r] !== expected[i][r]) throw new Error(`${what} frame ${i} reg ${r}: got ${actual[i][r]}, the app ${expected[i][r]}`);
  }
}
// The first frame Play writes in a .tap run, the unpacking frames left out
// (as tests/players/planner-compact.test.js finds it): where a block was
// packed, Start's writes end with Stop's (R7 = #3F, then R8 to R10 = 0;
// the compact player writes R11 and R12 = 0 before them, the stream player
// after), and a frame with no writes between Start's and Play's is neither's.
function firstPlayed(run, tap) {
  // The one complete player (EXP-044): its own Start writes (player-runs.js).
  if (tap.form === 'mixed') return firstPlayIndex(run);
  let first = 0;
  while (first < run.frameWrites.length && !run.frameWrites[first].length) first++;
  if (!tap.packed) return first;
  const end = tap.form === 'compact' ? '11:0 12:0 7:63 8:0 9:0 10:0' : '7:63 8:0 9:0 10:0 11:0 12:0';
  let acc = [];
  for (let k = first; k < first + 3 && k < run.frameWrites.length; k++) {
    acc = acc.concat(run.frameWrites[k]);
    const all = acc.map((x) => x.reg + ':' + x.value).join(' ');
    if (!(all + ' ').includes(end + ' ')) continue;
    first = all.endsWith(end) ? k + 1 : k;
    break;
  }
  while (first < run.frameWrites.length && !run.frameWrites[first].length) first++;
  return first;
}
const built = {};
const songOf = (def) => (built[def.id] = built[def.id] || S.buildStarterTune(def));
const tuneDef = (blocks, more) => Object.assign({ id: 't', key: 'C', tempo: 125, kit: 'rockKit', time: '4/4',
  sounds: { tune: 'leadPlain3', chords: 'padPlain5', bass: 'bassPlain6' }, order: ['A'], loop: 'A', blocks }, more || {});

describe('a starter tune\'s bars', () => {
  it('repeats: a token, and a run of tokens in brackets', () => {
    expect(S.expandTokens('E4:2*3 -:2')).toEqual(['E4:2', 'E4:2', 'E4:2', '-:2']);
    expect(S.expandTokens('(-:2 c:1 -:1)*2 G4:8')).toEqual(['-:2', 'c:1', '-:1', '-:2', 'c:1', '-:1', 'G4:8']);
  });
  it('a bar: its chord, the Tune, notes together on the Chords, the bar\'s chord as Fill for me voices it, the Bass and its drums', () => {
    const bar = S.parseTuneBar('Am | A4:4 -:12 ; chords=E2+B2:8 c:8 ; bass=A1:16 ; drums=snare-roll');
    expect(bar.chord).toEqual({ root: 9, quality: 'minor' });
    expect(bar.tune).toEqual([{ notes: [69], steps: 4 }, { rest: true, steps: 12 }]);
    expect(bar.chords).toBe('E2+B2:8 c:8');
    expect(bar.drums).toBe('snare-roll');
    const r = S.resolveTune(tuneDef([{ name: 'A', bars: ['Am | A4:4 -:12 ; chords=E2+B2:8 c:8 ; bass=A1:16'] }]));
    expect(r[0].bars[0].chords).toEqual([{ notes: [40, 47], steps: 8 }, { notes: App.ui.chordModel.notesOf({ root: 9, quality: 'minor' }), steps: 8 }]);
    expect(r[0].bars[0].bass).toEqual([{ notes: [33], steps: 16 }]);
  });
  it('a bar\'s chord may be a seventh chord: A7, Cmaj7 and Em7, the bar\'s chord on the Chords as its four notes', () => {
    expect(S.parseTuneBar('A7 | A4:16').chord).toEqual({ root: 9, quality: 'seventh' });
    expect(S.parseTuneBar('Cmaj7 | C5:16').chord).toEqual({ root: 0, quality: 'majorSeventh' });
    expect(S.parseTuneBar('Em7 | E5:16').chord).toEqual({ root: 4, quality: 'minorSeventh' });
    expect(S.parseTuneBar('Bbm | Bb4:16').chord).toEqual({ root: 10, quality: 'minor' });
    const r = S.resolveTune(tuneDef([{ name: 'A', chords: 'c:16', bars: ['G7 | G4:16 ; bass=G1:16'] }]));
    expect(r[0].bars[0].chords).toEqual([{ notes: [55, 59, 62, 65], steps: 16 }]);
  });
  it('a note marked \'/\' after its steps slides in from below (its Slide in movement); a chord or a rest cannot', () => {
    const bar = S.parseTuneBar('Em | E4:2 G4:2/ -:12');
    expect(bar.tune).toEqual([{ notes: [64], steps: 2 }, { notes: [67], steps: 2, slideIn: true }, { rest: true, steps: 12 }]);
    expect(() => S.parseTuneBar('Em | -:2/ E4:14')).toThrow();
    const song = S.buildStarterTune(tuneDef([{ name: 'A', bars: ['C | C5:8 E5:8/ ; bass=C2:16/ ; chords=c:16'] }]));
    const p = song.patterns[0];
    expect(p.parts.tune).toEqual([{ row: 0, length: 8, note: 72 }, { row: 8, length: 8, note: 76, moves: { slideIn: true } }]);
    expect(p.parts.bass).toEqual([{ row: 0, length: 16, note: 36, fill: true, moves: { slideIn: true } }]);
    expect(core.validateSong(song).errors).toEqual([]);
  });
  it('a tune\'s own planner settings (a way switched off for a part) go to its song; a tune with none leaves the song\'s as they were', () => {
    const def = tuneDef([{ name: 'A', bars: ['C | C5:16 ; bass=C2:16 ; chords=c:16'] }], { planner: { partWays: { chords: { sharedChordNotes: false } } } });
    const song = S.buildStarterTune(def);
    expect(song.planner).toEqual({ partWays: { chords: { sharedChordNotes: false } } });
    expect(song.planner === def.planner).toBe(false);
    expect(core.validateSong(song).errors).toEqual([]);
    expect(S.buildStarterTune(tuneDef([{ name: 'A', bars: ['C | C5:16'] }])).planner === undefined).toBe(true);
  });
  it('a part a tune names in `tone` plays its sound\'s tone version (its Lite), the id and name kept; a sound without one is named', () => {
    const def = tuneDef([{ name: 'A', bars: ['Em | E4:16 ; bass=E2:16 ; chords=c:16'] }],
      { sounds: { tune: 'darkLead', chords: 'padPlain5', bass: 'postPunkBass' }, tone: ['tune'] });
    expect(S.tuneProblems(def)).toEqual([]);
    const song = S.buildStarterTune(def);
    expect(core.partSoundOf(song, 'tune')).toEqual({ id: 'darkLead', name: lib.darkLead.name, sound: lib.darkLead.sound.lite });
    expect(core.partSoundOf(song, 'tune').sound === lib.darkLead.sound.lite).toBe(false);
    expect(!!core.partSoundOf(song, 'bass').sound.buzz).toBe(true);
    expect(core.validateSong(song).errors).toEqual([]);
    expect(S.tuneProblems(Object.assign({}, def, { tone: ['chords'] }))).toEqual(['t: chords padPlain5 has no tone version']);
  });
  it('a bar\'s counter line (\'counter=\', single notes and rests, each at an optional loudness \'@n\') goes to the block\'s parts.counter; the tune\'s counter sound to the song', () => {
    const bar = S.parseTuneBar('C | C5:16 ; counter=-:2 E5:1@11 G5:1 -:12');
    expect(bar.counter).toBe('-:2 E5:1@11 G5:1 -:12');
    const def = tuneDef([{ name: 'A', bars: ['C | C5:16 ; bass=C2:16 ; counter=-:2 E5:1@11 G5:1 -:12', '@A.1', '@A.1 ; counter=-:16'] }],
      { sounds: { tune: 'leadPlain3', chords: 'padPlain5', bass: 'bassPlain6', counter: 'arpPluck' }, own: { sounds: { counter: { name: 'Answer pluck', sound: { volume: 'FC97|7', fade: 1 } } } } });
    expect(S.tuneProblems(def)).toEqual([]);
    const song = S.buildStarterTune(def);
    // '@A.1' keeps the bar's counter line; a bar's own 'counter=' replaces it.
    expect(song.patterns[0].parts.counter).toEqual([{ row: 2, length: 1, note: 76, loudness: 11 }, { row: 3, length: 1, note: 79 },
      { row: 18, length: 1, note: 76, loudness: 11 }, { row: 19, length: 1, note: 79 }]);
    // The counter sound: the library's id, the tune's own shape of it.
    expect(core.partSoundsOf(song).counter).toEqual({ id: 'arpPluck', name: 'Answer pluck', sound: core.soundForm.store({ volume: 'FC97|7', fade: 1 }, song.target.clock) });
    expect(core.validateSong(song).errors).toEqual([]);
    // Without a counter sound the song holds none: the counter line plays the Tune's.
    const plain = S.buildStarterTune(tuneDef([{ name: 'A', bars: ['C | C5:16 ; counter=E5:16'] }]));
    expect(core.partSoundsOf(plain).counter).toBe(undefined);
    expect(plain.patterns[0].parts.counter).toEqual([{ row: 0, length: 16, note: 76 }]);
    // Only single notes: a chord or a slide is named; so are steps that do not add up, and a sound not there.
    expect(S.tuneProblems(tuneDef([{ name: 'A', bars: ['C | C5:16 ; counter=C5+E5:16'] }])).some((x) => /counter/.test(x) && /single note/.test(x))).toBe(true);
    expect(S.tuneProblems(tuneDef([{ name: 'A', bars: ['C | C5:16 ; counter=C5:16/'] }])).some((x) => /counter/.test(x) && /single note/.test(x))).toBe(true);
    const p = S.tuneProblems(tuneDef([{ name: 'A', bars: ['C | C5:16 ; counter=E5:16', 'C | C5:16 ; counter=E5:15'] }], { sounds: { tune: 'leadPlain3', chords: 'padPlain5', bass: 'bassPlain6', counter: 'noSuchPluck' } }));
    expect(p.some((x) => /bar 2 counter has 15 steps/.test(x))).toBe(true);
    expect(p.some((x) => /no sound noSuchPluck/.test(x))).toBe(true);
  });
  // Moved here from the example track's own tests when that track was taken
  // out of the app (10 December 2026); the same three problems, on a test tune.
  it('a tune\'s marks name its own blocks and parts, and set fields on the notes they match only', () => {
    const bad = tuneDef([{ name: 'A', bars: ['C | C5:16'] }], {
      marks: [{ blocks: ['Nowhere'], part: 'tune', set: { moves: { echo: true } } }, { blocks: ['A'], part: 'drums', set: {} }, { part: 'tune' }]
    });
    expect(S.tuneProblems(bad)).toEqual([
      't: mark 1 names a block that is not there: Nowhere',
      't: mark 2 is for the Tune, the Chords or the Bass, not drums',
      't: mark 3 needs blocks and the fields to set']);
    const def = tuneDef([{ name: 'A', bars: ['C | C5:4 E5:2 G5:2 C6:8', 'C | E5:16'] }],
      { marks: [{ blocks: ['A'], part: 'tune', bars: [1], minLength: 4, set: { portamento: 2, moves: { echo: true } } }] });
    expect(S.tuneProblems(def)).toEqual([]);
    const tune = S.buildStarterTune(def).patterns[0].parts.tune;
    expect(tune.map((n) => [n.row, n.portamento || 0, !!(n.moves && n.moves.echo)])).toEqual([[0, 2, true], [4, 0, false], [6, 0, false], [8, 2, true], [16, 0, false]]);
  });
  it('a block\'s chords line is every bar\'s that has none; \'@A.1\' is a bar of the same block or another, its own Bass kept', () => {
    const def = tuneDef([
      { name: 'A', chords: 'c:16', bars: ['C | C5:16 ; bass=C2:16', '@A.1', 'G | G4:16 ; chords=-:16'] },
      { name: 'B', bars: ['@A.1 ; bass=E2:16'] }
    ], { order: ['A', 'B'] });
    const r = S.resolveTune(def);
    expect(r[0].bars[1]).toEqual(r[0].bars[0]);
    expect(r[0].bars[2].chords).toEqual([{ rest: true, steps: 16 }]);
    expect(r[1].bars[0].tune).toEqual(r[0].bars[0].tune);
    expect(r[1].bars[0].bass).toEqual([{ notes: [40], steps: 16 }]);
  });
  it('a bar whose steps do not add up, a drum the kit lacks, a sound or a beat that is not there: each is named', () => {
    const def = tuneDef([{ name: 'A', beat: 'mine', bars: ['C | C5:15 ; bass=C2:16', 'C | C5:16 ; drums=nothing'] }],
      { beats: { mine: { lines: { kick: 'X...', cowbell: 'x...' } } }, sounds: { tune: 'leadPlain3', chords: 'padPlain5', bass: 'noSuchBass' } });
    const p = S.tuneProblems(def);
    expect(p.some((x) => /bar 1 tune has 15 steps/.test(x))).toBe(true);
    expect(p.some((x) => /no drum cowbell/.test(x))).toBe(true);
    expect(p.some((x) => /no sound noSuchBass/.test(x))).toBe(true);
    expect(p.some((x) => /no beat nothing/.test(x))).toBe(true);
  });
  it('the song: every part\'s notes where the bars put them, the chord track, the tune\'s own beat over the block, a bar\'s fill in its place', () => {
    const def = tuneDef([{ name: 'A', beat: 'mine', bars: ['C | C5:8 -:8 ; chords=c:4 -:12 ; bass=C2:16', 'G | G4:16 ; drums=snare-roll'] }],
      { beats: { mine: { lines: { kick: 'X.......x.......' } } } });
    expect(S.tuneProblems(def)).toEqual([]);
    const song = S.buildStarterTune(def);
    const p = song.patterns[0];
    expect(p.rows).toBe(32);
    expect(p.chords).toEqual([{ bar: 0, root: 0, quality: 'major' }, { bar: 1, root: 7, quality: 'major' }]);
    expect(p.parts.tune).toEqual([{ row: 0, length: 8, note: 72 }, { row: 16, length: 16, note: 67 }]);
    expect(p.parts.chords.map((n) => [n.row, n.length])).toEqual([[0, 4], [0, 4], [0, 4]]);
    expect(p.parts.bass).toEqual([{ row: 0, length: 16, note: 36, fill: true }]);
    expect(p.parts.drums.filter((h) => h.row < 16)).toEqual([{ row: 0, drum: 'kick', level: 3 }, { row: 8, drum: 'kick' }]);
    expect(p.parts.drums.filter((h) => h.row >= 16)).toEqual(App.ui.drumModel.beatHits(S.findBeat('snare-roll'), 16).map((h) => Object.assign(h, { row: h.row + 16 })));
    // The Bass and the Chords are Fill for me's notes, the Tune is not (ruling of 8 December 2026).
    expect(p.parts.tune.every((n) => n.fill === undefined)).toBe(true);
    expect([p.parts.chords, p.parts.bass].every((l) => l.every((n) => n.fill === true))).toBe(true);
    expect(song.positions).toEqual([0]);
    expect(song.loopPosition).toBe(0);
  });
});

describe('the first four starter tunes', () => {
  it('Reggae and ska, Metal, Game loop and the four-chord pop song', () => {
    // Was Reggae and ska, Metal, Game loop, Synthwave and the four-chord pop song (Synthwave taken out, the ten-styles ruling, 11 December 2026).
    expect(tunes.map((t) => t.id)).toEqual(['reggaeSka', 'metal', 'gameLoop', 'fourChordPop']);
  });
  tunes.forEach(tuneTests);
});

// The next in the starter list's order, kept apart until they are
// marked: Demo tune (was Demo tune, Rock band, Little orchestra, Folk tune
// and Lullaby; the last four taken out, the ten-styles ruling, 11 December 2026).
describe('the next starter tune, awaiting marks', () => {
  it('Demo tune: the next starter with no tune, in the starter list\'s order', () => {
    expect(awaiting.map((t) => t.id)).toEqual(['demoTune']);
    const styles = App.presets.styles.list.map((s) => s.id);
    const done = tunes.map((t) => t.id);
    expect(styles.filter((id) => id !== 'empty' && done.indexOf(id) === -1).slice(0, awaiting.length)).toEqual(awaiting.map((t) => t.id));
  });
  it('in the time of its style starter', () => {
    awaiting.forEach((def) => {
      const style = App.presets.styles.list.filter((s) => s.id === def.id)[0];
      expect([def.time, def.steps || 4], def.id).toEqual([style.time, style.steps]);
    });
  });
  awaiting.forEach(tuneTests);
});

// The third batch in the starter list's order, kept apart for their own
// marks: Sci-fi, Drum and bass and Italo disco (was Darkwave, Sci-fi,
// Trance, Drum and bass and Italo disco; Darkwave and Trance taken out,
// the ten-styles ruling, 11 December 2026).
describe('the third batch of starter tunes, awaiting marks', () => {
  it('Sci-fi, Drum and bass and Italo disco: the next starters with no tune, in the starter list\'s order', () => {
    expect(awaiting3.map((t) => t.id)).toEqual(['sciFi', 'drumAndBass', 'italoDisco']);
    const styles = App.presets.styles.list.map((s) => s.id);
    const done = tunes.concat(awaiting).map((t) => t.id);
    expect(styles.filter((id) => id !== 'empty' && done.indexOf(id) === -1).slice(0, awaiting3.length)).toEqual(awaiting3.map((t) => t.id));
  });
  it('in the time of its style starter', () => {
    awaiting3.forEach((def) => {
      const style = App.presets.styles.list.filter((s) => s.id === def.id)[0];
      expect([def.time, def.steps || 4], def.id).toEqual([style.time, style.steps]);
    });
  });
  awaiting3.forEach(tuneTests);
});

// The fourth batch, the last starters in the list's order with no tune,
// kept apart for their own marks: Blues (12 steps a bar, the shuffle) and
// Lo-fi beats (12 steps a bar, swung). Was Baroque, Spooky, Fanfare, Funk,
// Blues and Lo-fi beats (the first four taken out, the ten-styles ruling, 11 December 2026).
describe('the fourth batch of starter tunes, awaiting marks', () => {
  it('Blues and Lo-fi beats: every starter left with no tune, in the starter list\'s order', () => {
    expect(awaiting4.map((t) => t.id)).toEqual(['blues', 'lofiBeats']);
    const styles = App.presets.styles.list.map((s) => s.id);
    const done = tunes.concat(awaiting, awaiting3).map((t) => t.id);
    expect(styles.filter((id) => id !== 'empty' && done.indexOf(id) === -1)).toEqual(awaiting4.map((t) => t.id));
  });
  it('in the time of its style starter', () => {
    awaiting4.forEach((def) => {
      const style = App.presets.styles.list.filter((s) => s.id === def.id)[0];
      expect([def.time, def.steps || 4], def.id).toEqual([style.time, style.steps]);
    });
  });
  awaiting4.forEach(tuneTests);
});

describe('Metal\'s lead (D0k, 10 December 2026): the Overdriven guitar with its buzz, two octaves down, as picked on the audition page', () => {
  const def = tunes.find((d) => d.id === 'metal');
  const vib = { cents: 15, hz: 5.5, from: 15 };
  const tone = { volume: 'FFFFFF|F', vibrato: vib, fade: 1 };

  it('the lead sounds as heard there (two level steps up in its tone version), the Bass plays its tone version', () => {
    const song = songOf(def);
    expect(core.partSoundOf(song, 'tune')).toEqual({ id: 'overdrivenGuitar', name: lib.overdrivenGuitar.name,
      sound: { volume: 'F', buzz: { shape: 8, tone: true, detune: 1 }, vibrato: vib, lite: tone, ranges: [{ from: 41, sound: tone }] } });
    expect(core.partSoundOf(song, 'bass').sound).toEqual(lib.palmChug.sound.lite);
  });

  it('the tune lies from E2 to E4; 20 of its 183 notes keep the buzz on the 128K, as on the page', () => {
    const song = model.songFor(songOf(def), 'ZX128');
    const pace = core.songPace(song);
    let notes = 0, buzzed = 0, low = 999, high = 0;
    song.patterns.forEach((p, i) => {
      const input = core.blockPlan(song, i, pace);
      const r = App.allocator.plan(input);
      input.parts.tune.notes.forEach((n) => {
        notes++;
        low = Math.min(low, n.note); high = Math.max(high, n.note);
        let buzz = false;
        for (let f = n.on; f < n.off && f < r.frames.length; f++) for (let c = 0; c < 3; c++) if (r.frames[f][8 + c] & 16) buzz = true;
        if (buzz) buzzed++;
      });
    });
    expect([low, high]).toEqual([40, 64]);
    expect([buzzed, notes]).toEqual([20, 183]);
  });
});

describe('the section crash rings alone on the first beat in Metal (D0k, 10 December 2026), as in Drum and bass', () => {
  // Measured: the crash's 6 frames all heard at the start of every block on
  // both machines (before: 2 of 6, cut to its attack where the Chords held a
  // note and under the kick).
  // Was ['rockBand', 'metal']: Rock band taken out with its style (the
  // ten-styles ruling, 11 December 2026).
  ['metal'].forEach((id) => {
    const def = [].concat(tunes, awaiting).find((d) => d.id === id);
    MACHINES.forEach((machine) => {
      it(id + ' on the ' + machine + ': the crash on the first step of a block has every frame heard, with no other drum in the first beat', () => {
        const song = model.songFor(songOf(def), machine);
        const pace = core.songPace(song);
        song.patterns.forEach((p, i) => {
          const input = core.blockPlan(song, i, pace);
          const r = App.allocator.plan(input);
          const hits = input.parts.drums.hits;
          const crash = hits.find((h) => h.drum === 'crash' && h.on === 0);
          expect(!!crash, id + ' ' + p.name).toBe(true);
          const len = input.parts.drums.kit.crash.frames.length;
          let heard = 0;
          for (let f = 0; f < len; f++) if (r.lanes[f].some((l) => l && l.split('+').indexOf('drums') !== -1)) heard++;
          expect(heard, id + ' ' + p.name + ' crash frames heard').toBe(len);
          const beat = song.rowsPerBeat;
          expect(p.parts.drums.filter((h) => h.row < beat && h.drum !== 'crash').map((h) => h.drum), id + ' ' + p.name + ' first beat').toEqual([]);
        });
      });
    });
  });
});

function tuneTests(def) {
  describe(def.id, () => {
    it('has nothing wrong in its data', () => expect(S.tuneProblems(def)).toEqual([]));

    const brief = GENRE[def.id];
    if (brief) {
      it('the brief\'s form: its sections in order, the loop back to the verse, 48 bars or more; a crash starting every block with drums, a fill into every new section', () => {
        expect(def.order.map((name) => [name, def.blocks.find((b) => b.name === name).bars.length])).toEqual(brief.form);
        expect(def.loop).toBe(brief.loop);
        expect(brief.form.reduce((n, f) => n + f[1], 0) >= 48).toBe(true);
        const song = songOf(def);
        const resolved = S.resolveTune(def);
        song.patterns.forEach((p, i) => {
          const steps = p.rows / resolved[i].bars.length;
          ['tune', 'chords', 'bass'].forEach((part) => expect((p.parts[part] || []).length > 0, def.id + ' ' + p.name + ' ' + part).toBe(true));
          for (let bar = 0; bar < resolved[i].bars.length; bar++) expect((p.parts.drums || []).some((h) => h.row >= bar * steps && h.row < bar * steps + steps), def.id + ' ' + p.name + ' bar ' + (bar + 1)).toBe(true);
          expect(p.parts.drums.some((h) => h.row === 0 && h.drum === 'crash'), def.id + ' ' + p.name + ' crash').toBe(true);
        });
        def.order.forEach((name, k) => {
          const next = def.order[(k + 1) % def.order.length];
          if (next === name) return;
          const r = resolved.find((x) => x.block.name === name);
          const last = r.bars[r.bars.length - 1];
          expect(!!last.drums && last.drums !== '-', def.id + ' ' + name + ' into ' + next).toBe(true);
        });
      });
    } else it('16 bars: an 8-bar A, then an 8-bar B, repeated from A; Tune, Chords and Bass in both; drums all through, one fill', () => {
      expect(def.blocks.map((b) => [b.name, b.bars.length])).toEqual([['A', 8], ['B', 8]]);
      expect(def.order).toEqual(['A', 'B']);
      expect(def.loop).toBe('A');
      const song = songOf(def);
      song.patterns.forEach((p) => {
        ['tune', 'chords', 'bass', 'drums'].forEach((part) => expect((p.parts[part] || []).length > 0, def.id + ' ' + p.name + ' ' + part).toBe(true));
        const steps = p.rows / 8;
        for (let bar = 0; bar < 8; bar++) expect(p.parts.drums.some((h) => h.row >= bar * steps && h.row < bar * steps + steps), def.id + ' ' + p.name + ' bar ' + (bar + 1)).toBe(true);
      });
      const fills = S.resolveTune(def).reduce((n, r) => n + r.bars.filter((b) => b.drums && b.drums !== '-').length, 0);
      expect(fills).toBe(1);
    });

    if (brief) {
      it('the brief\'s tempo, key, kit and sounds; the song plays at most one buzz sound, a design with the buzz on another part by its tone version; every note in its sound\'s range', () => {
        expect([def.tempo, def.key, def.kit]).toEqual([brief.tempo, brief.key, brief.kit]);
        expect(def.sounds).toEqual(brief.sounds);
        const song = songOf(def);
        const played = Object.keys(ROLE).map((part) => core.partSoundOf(song, part));
        expect(played.filter((x) => !!x.sound.buzz).length <= 1).toBe(true);
        (brief.tone || []).forEach((part) => {
          expect(core.partSoundOf(song, part).sound, def.id + ' ' + part).toEqual(lib[def.sounds[part]].sound.lite);
        });
        song.patterns.forEach((p) => Object.keys(ROLE).forEach((part) => {
          const range = lib[def.sounds[part]].range;
          (p.parts[part] || []).forEach((n) => expect(n.note >= range[0] && n.note <= range[1], def.id + ' ' + p.name + ' ' + part + ' note ' + n.note + ' row ' + n.row).toBe(true));
        }));
      });
    } else it('its sounds are chip library sounds of their part\'s family, at most one of them using the buzz, and every note is in its sound\'s range', () => {
      Object.keys(ROLE).forEach((part) => {
        const e = lib[def.sounds[part]];
        expect(!!e && e.family === ROLE[part], def.id + ' ' + part + ' ' + def.sounds[part]).toBe(true);
      });
      expect(Object.keys(ROLE).filter((part) => !!lib[def.sounds[part]].sound.buzz).length <= 1).toBe(true);
      expect(App.presets.KITS.indexOf(def.kit) !== -1, def.kit).toBe(true);
      songOf(def).patterns.forEach((p) => Object.keys(ROLE).forEach((part) => {
        const range = lib[def.sounds[part]].range;
        p.parts[part].forEach((n) => expect(n.note >= range[0] && n.note <= range[1], def.id + ' ' + p.name + ' ' + part + ' note ' + n.note + ' row ' + n.row).toBe(true));
      }));
    });

    // A tempo with a whole number of frames a step on the 128K plays on that
    // number; one without (the four-chord pop song's 120 bpm, D0k's ruling of
    // 6 December 2026) plays the app's true-tempo run. Each is heard within
    // 0.1% of its tempo on the 128K, and on the Pentagon within EDT-020's
    // second limit, 0.25% (Metal and Game loop's 150 bpm: 0.16% there).
    it('plays at its tempo on the 128K and the Pentagon: on whole frames a step where the tempo has them, within 0.1% on the 128K and 0.25% on the Pentagon', () => {
      const song = songOf(def);
      MACHINES.forEach((machine) => {
        const speeds = core.songPace(model.songFor(song, machine)).speeds;
        const mean = speeds.reduce((a, b) => a + b, 0) / speeds.length;
        const heard = core.frameRate(machine) * 60 / (mean * song.rowsPerBeat);
        expect(Math.abs(heard - def.tempo) / def.tempo, def.id + ' on the ' + machine + ': ' + speeds.join(',')).toBeLessThanOrEqual(machine === 'ZX128' ? 0.001 : 0.0025);
      });
      const whole = Math.round(core.frameRate('ZX128') * 60 / (def.tempo * song.rowsPerBeat));
      if (Math.abs(core.frameRate('ZX128') * 60 / (whole * song.rowsPerBeat) - def.tempo) / def.tempo <= 0.001) {
        const speeds = core.songPace(song).speeds;
        expect(speeds.every((s) => s === whole), def.id + ' ' + speeds.join(',')).toBe(true);
      }
    });

    it('fits the chip in the planner\'s room: no clash to fix, every chord heard, nothing the sound check would fix, the buzz in tune', () => {
      const song = songOf(def);
      // Whole-note hiss (D0k, 8 December 2026) cuts the lead's hiss on
      // notes of these three, which keep their sounds until D0k rules on
      // them (hiss-check.test.js names each note); every other clash is
      // still none.
      const waiting = HISS_RULING.includes(def.id);
      expect(App.allocator.clashFixes(song).fixes.filter((f) => !(waiting && f.kind === 'no-hiss'))
        .map((f) => f.kind + ' ' + f.part + ' block ' + f.pattern + ' row ' + f.row)).toEqual([]);
      if (waiting) expect(App.allocator.clashFixes(song).fixes.some((f) => f.kind === 'no-hiss')).toBe(true);
      expect(App.optimise.checkSong(song).counts.fix).toBe(0);
      song.patterns.forEach((p, pi) => {
        const r = App.allocator.plan(core.blockPlan(song, pi, core.songPace(song)));
        expect(r.report.decisions.filter((d) => d.what === 'out-of-tune').length, def.id + ' ' + p.name).toBe(0);
      });
    });

    MACHINES.forEach((machine) => {
      it(`exports exactly on the ${machine}: the .xay, the compact form and the .tap play every frame as the app`, () => {
        const song = songOf(def);
        const want = appFrames(model.songFor(song, machine));
        const made = model.makeFiles(song, model.cleanChoice({ target: machine, files: ['xay'], own: true }), { untitled: 'Song' });
        expect(made.errors).toEqual([]);
        // The .xay 2.0 plays its song data on the one complete player (FMT-042).
        same(xayFrames(made.files[0].bytes, machine, want.length).frames, want, `${def.id} .xay on the ${machine}`);
        const c = F.buildCompact(song, { target: machine });
        expect(c.ok).toBe(true);
        same(c.frames, want, `${def.id} compact form on the ${machine}`);
        const t = F.exportTap(song, { target: machine, name: 'tune' });
        expect(t.ok).toBe(true);
        const run = z80.runTap(t.bytes, { model: MODEL[machine], frames: want.length + 20 });
        same(run.frames.slice(firstPlayed(run, t)), want, `${def.id} .tap on the ${machine}`);
      });
    });
  });
}
