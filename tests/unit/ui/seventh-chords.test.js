// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: BGN-007, VCH-010, NOT-004, FMT-016. Seventh chords on the chord track
// (D0k, 7 December 2026: 7, maj7 and m7 in release 1): the song model holds
// them and refuses any other kind, a song holding one is saved in layout 6
// while earlier files open as before, the chord's four notes on the Chords
// as Fill for me writes them, its name and feel, the Bass's third, chord
// sets written with them, the planner playing all four notes in turn on
// one channel, and their names over the score.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/chord-model.js');
load('src/presets/chord-sets.js');
for (const f of ['src/notation/drum-sound.js', 'src/notation/draw-model.js', 'src/notation/frets.js', 'src/notation/tab.js',
  'src/notation/score.js', 'src/notation/harmony.js']) load(f);
const core = App.core;
const chords = App.ui.chordModel;
const presets = App.presets;

const C = { fifths: 0, mode: 'major' };
const Am = { fifths: 0, mode: 'minor' };
const F = { fifths: -1, mode: 'major' };
const chord = (bar, root, quality) => ({ bar, root, quality: quality || 'major' });
const strip = (list) => (list || []).map((n) => ({ row: n.row, length: n.length, note: n.note }));
const byRow = (list) => strip(list).sort((a, b) => a.row - b.row || a.note - b.note);
const SEVENTHS = ['seventh', 'majorSeventh', 'minorSeventh'];

function songWith(o) {
  const opts = o || {};
  const s = core.createSong({ rows: opts.rows || 32 });
  s.speed = opts.speed || 6;
  s.key = opts.key || C;
  s.patterns[0].parts = opts.parts || {};
  if (opts.chords) s.patterns[0].chords = opts.chords;
  if (opts.fill) s.fill = opts.fill;
  return s;
}

describe('the chord kinds in the song model', () => {
  it('five kinds, each with its notes as semitones up from the root', () => {
    expect(core.CHORD_QUALITIES).toEqual(['major', 'minor', 'seventh', 'majorSeventh', 'minorSeventh']);
    expect(Object.isFrozen(core.CHORD_QUALITIES)).toBe(true);
    expect(core.CHORD_QUALITIES.map((q) => core.chordShape(q))).toEqual([[0, 4, 7], [0, 3, 7], [0, 4, 7, 10], [0, 4, 7, 11], [0, 3, 7, 10]]);
    // The ten kinds that came after (EDT-028) are core.CHORD_KINDS; a name that is none of them has no shape.
    expect(core.chordShape('wobbly')).toBe(null);
    // A copy each time: a caller cannot change the table.
    core.chordShape('seventh').push(14);
    expect(core.chordShape('seventh')).toEqual([0, 4, 7, 10]);
  });

  it('validateSong takes each seventh on a bar and on a half bar, and still refuses any other kind', () => {
    for (const q of SEVENTHS) {
      const s = songWith({ chords: [chord(0, 7, q), { bar: 0, half: 1, root: 0, quality: q }, chord(1, 9, 'minor')] });
      expect(core.validateSong(s).errors).toEqual([]);
    }
    for (const q of ['wobbly', '7', 'maj7', 'm7', 'Seventh', '', null]) {
      const r = core.validateSong(songWith({ chords: [{ bar: 0, root: 0, quality: q }] }));
      expect(r.ok, String(q)).toBe(false);
      expect(r.errors[0]).toContain('quality');
    }
  });
});

describe('a seventh chord on the chord track (chord-model.js)', () => {
  it('is named as the score names it: 7, maj7, m7 after the root, spelt by the key', () => {
    expect(chords.nameOf({ root: 7, quality: 'seventh' }, C)).toBe('G7');
    expect(chords.nameOf({ root: 0, quality: 'majorSeventh' }, C)).toBe('Cmaj7');
    expect(chords.nameOf({ root: 9, quality: 'minorSeventh' }, C)).toBe('Am7');
    expect(chords.nameOf({ root: 10, quality: 'majorSeventh' }, F)).toBe('B♭maj7');
    expect(chords.nameOf({ root: 6, quality: 'minorSeventh' }, C)).toBe('G♭m7');
    // The plain kinds are named as before.
    expect(chords.nameOf({ root: 9, quality: 'minor' }, C)).toBe('Am');
    expect(chords.nameOf({ root: 7, quality: 'major' }, C)).toBe('G');
  });

  it('has the feel of its own three-note chord: 7 and maj7 as major, m7 as minor', () => {
    expect(chords.feelOf({ root: 7, quality: 'seventh' }, C)).toBe(chords.feelOf({ root: 7, quality: 'major' }, C));
    expect(chords.feelOf({ root: 0, quality: 'majorSeventh' }, C)).toBe('home');
    expect(chords.feelOf({ root: 9, quality: 'minorSeventh' }, C)).toBe('sad');
    expect(chords.feelOf({ root: 4, quality: 'seventh' }, Am)).toBe('pull');
  });

  it('its notes on the Chords: the three-note chord as before with the seventh on top, the root from G3 to F♯4', () => {
    expect(chords.notesOf({ root: 7, quality: 'seventh' })).toEqual([55, 59, 62, 65]);
    expect(chords.notesOf({ root: 0, quality: 'majorSeventh' })).toEqual([60, 64, 67, 71]);
    expect(chords.notesOf({ root: 9, quality: 'minorSeventh' })).toEqual([57, 60, 64, 67]);
    // The highest root: F♯maj7 reaches F5.
    expect(chords.notesOf({ root: 6, quality: 'majorSeventh' })).toEqual([66, 70, 73, 77]);
    for (let root = 0; root < 12; root++) {
      expect(chords.notesOf({ root, quality: 'major' })).toEqual(chords.notesOf({ root, quality: 'seventh' }).slice(0, 3));
      expect(chords.notesOf({ root, quality: 'major' })).toEqual(chords.notesOf({ root, quality: 'majorSeventh' }).slice(0, 3));
      expect(chords.notesOf({ root, quality: 'minor' })).toEqual(chords.notesOf({ root, quality: 'minorSeventh' }).slice(0, 3));
    }
  });

  it('Kind, Up and Down, copy and paste keep the seventh', () => {
    const s = songWith({ chords: [chord(0, 0), chord(1, 7)] });
    const p = s.patterns[0];
    expect(chords.setKind(p, 0, 0, 'majorSeventh')).toBe(true);
    expect(chords.setKind(p, 1, 0, 'seventh')).toBe(true);
    expect(chords.setKind(p, 1, 0, 'seventh')).toBe(false);
    expect(chords.transposeBars(p, [1], 2)).toEqual([1]);
    expect(p.chords).toEqual([chord(0, 0, 'majorSeventh'), chord(1, 9, 'seventh')]);
    const copied = chords.copyBars(p, [0, 1]);
    chords.removeBars(p, [0, 1]);
    chords.putBars(p, copied, 0, 2);
    expect(p.chords).toEqual([chord(0, 0, 'majorSeventh'), chord(1, 9, 'seventh')]);
    expect(core.validateSong(s).errors).toEqual([]);
  });
});

describe('Fill for me with seventh chords', () => {
  it('a held chord is the four notes; the Bass is the chord\'s own root, its walking third minor for m7', () => {
    const s = songWith({ chords: [chord(0, 9, 'minorSeventh'), chord(1, 7, 'seventh')], fill: { bass: 'walking', chords: 'held' } });
    const r = chords.fill(s, 0, presets.chordSets);
    const p = s.patterns[0].parts;
    expect(byRow(p.chords)).toEqual([
      { row: 0, length: 16, note: 57 }, { row: 0, length: 16, note: 60 }, { row: 0, length: 16, note: 64 }, { row: 0, length: 16, note: 67 },
      { row: 16, length: 16, note: 55 }, { row: 16, length: 16, note: 59 }, { row: 16, length: 16, note: 62 }, { row: 16, length: 16, note: 65 },
    ]);
    // Walking: root, third, fifth, the key's sixth. Am7 from A1: A, C, E, F; G7 from G1: G, B, D, E.
    expect(byRow(p.bass).map((n) => n.note)).toEqual([33, 36, 40, 41, 31, 35, 38, 40]);
    expect(r).toEqual({ written: 16, leftOut: 0 });
    expect(p.chords.concat(p.bass).every((n) => n.fill === true)).toBe(true);
    expect(core.validateSong(s).errors).toEqual([]);
  });

  it('stabs and pulse strike all four notes each time', () => {
    for (const id of ['stabs', 'pulse']) {
      const s = songWith({ rows: 16, chords: [chord(0, 0, 'majorSeventh')], fill: { bass: 'steady', chords: id } });
      chords.fill(s, 0, presets.chordSets);
      const rows = {};
      s.patterns[0].parts.chords.forEach((n) => { (rows[n.row] = rows[n.row] || []).push(n.note); });
      expect(Object.keys(rows).length).toBe(id === 'stabs' ? 2 : 8);
      Object.values(rows).forEach((list) => expect(list.sort((a, b) => a - b)).toEqual([60, 64, 67, 71]));
    }
  });

  it('a changed kind rewrites only the notes Fill for me wrote that are still as it wrote them', () => {
    const s = songWith({ chords: [chord(0, 0), chord(1, 7)] });
    chords.fill(s, 0, presets.chordSets);
    const p = s.patterns[0];
    const own = p.parts.chords.find((n) => n.row === 16 && n.note === 62);
    own.note = 74;
    delete own.fill;
    chords.setKind(p, 0, 0, 'majorSeventh');
    chords.setKind(p, 1, 0, 'seventh');
    expect(chords.filledBars(s, 0, [0, 1])).toEqual([0, 1]);
    chords.update(s, 0, [0, 1], presets.chordSets);
    expect(byRow(p.parts.chords.filter((n) => n.row === 0))).toEqual([60, 64, 67, 71].map((note) => ({ row: 0, length: 16, note })));
    // Bar 2 holds the user's own note, so nothing new is written over it.
    expect(byRow(p.parts.chords.filter((n) => n.row === 16))).toEqual([{ row: 16, length: 16, note: 74 }]);
  });

  it('a split bar: each half gets its own chord\'s four notes', () => {
    const s = songWith({ rows: 16, chords: [chord(0, 2, 'minorSeventh'), { bar: 0, half: 1, root: 7, quality: 'seventh' }] });
    chords.fill(s, 0, presets.chordSets);
    expect(byRow(s.patterns[0].parts.chords)).toEqual([
      { row: 0, length: 8, note: 62 }, { row: 0, length: 8, note: 65 }, { row: 0, length: 8, note: 69 }, { row: 0, length: 8, note: 72 },
      { row: 8, length: 8, note: 55 }, { row: 8, length: 8, note: 59 }, { row: 8, length: 8, note: 62 }, { row: 8, length: 8, note: 65 },
    ]);
  });
});

describe('chord sets written with sevenths', () => {
  it('a set\'s chords may be 7, maj7 or m7, moved to the song\'s key as any other', () => {
    const set = presets.chordSets.makeSet('test', 'Test', 'major', [[2, 'm7'], [7, '7'], [0, 'maj7'], [9, 'm']]);
    expect(set.chords).toEqual([
      { step: 2, quality: 'minorSeventh' }, { step: 7, quality: 'seventh' }, { step: 0, quality: 'majorSeventh' }, { step: 9, quality: 'minor' },
    ]);
    expect(chords.chordsOf(set, C).map((c) => chords.nameOf(c, C))).toEqual(['Dm7', 'G7', 'Cmaj7', 'Am']);
    expect(chords.chordsOf(set, Am).map((c) => chords.nameOf(c, Am))).toEqual(['Dm7', 'G7', 'Cmaj7', 'Am']);
    const s = songWith({ rows: 64 });
    expect(chords.useSet(s, 0, set)).toEqual([0, 1, 2, 3]);
    expect(s.patterns[0].chords.map((c) => c.quality)).toEqual(['minorSeventh', 'seventh', 'majorSeventh', 'minor']);
    expect(core.validateSong(s).errors).toEqual([]);
  });

  it('an unknown chord sign in a set is refused when the set is made', () => {
    expect(() => presets.chordSets.makeSet('x', 'X', 'major', [[0, 'dim']])).toThrow();
  });

  it('the shipped sets are as they were: major and minor chords only', () => {
    presets.chordSets.sets.forEach((set) => set.chords.forEach((c) => expect(['major', 'minor']).toContain(c.quality)));
  });
});

describe('the planner plays all four notes on one channel', () => {
  // Held chords alone in a block: Fill for me writes them, the planner lays them down.
  function planned(quality, o) {
    const opts = o || {};
    const s = songWith({ rows: 16, speed: opts.speed || 3, chords: [chord(0, 9, quality)], parts: opts.parts });
    s.fill = { bass: 'steady', chords: opts.part || 'held' };
    chords.fill(s, 0, presets.chordSets);
    if (opts.dropBass) delete s.patterns[0].parts.bass;
    const input = core.blockPlan(s, 0, core.songPace(s));
    // The chord speed (frames a note of the chord's pattern), as a chord sound's own pattern gives it.
    if (opts.chordSpeed) input.parts.chords.speed = opts.chordSpeed;
    return { song: s, input, r: App.allocator.plan(input) };
  }
  // The notes each strike of the chord plays, in turn, while it is the chord sounding.
  const turnsByStrike = (input, r) => {
    const heard = chordNotesAt(r);
    const list = input.parts.chords.chords;
    return list.map((c, i) => {
      const end = Math.min(c.off, i + 1 < list.length ? list[i + 1].on : c.off);
      return heard.slice(c.on, end).filter((n, k, all) => n !== null && (k === 0 || all[k - 1] !== n));
    });
  };
  const chordNotesAt = (r) => r.voices.map((v, f) => {
    const c = (r.lanes[f] || []).findIndex((l) => l && l.split('+').indexOf('chords') !== -1);
    return c < 0 || !v[c] ? null : v[c].note;
  });

  it('a held m7 plays its four notes in turn, each as often, the chord\'s own pattern', () => {
    const { r } = planned('minorSeventh', { dropBass: true });
    const notes = chordNotesAt(r).filter((n) => n !== null);
    expect(notes.length).toBe(r.voices.length);
    expect([...new Set(notes)].sort((a, b) => a - b)).toEqual([57, 60, 64, 67]);
    const counts = [57, 60, 64, 67].map((n) => notes.filter((x) => x === n).length);
    expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1);
    // In turn: the four notes come round again every four turns.
    const turns = notes.filter((n, i) => i === 0 || notes[i - 1] !== n);
    for (let i = 4; i < turns.length; i++) expect(turns[i]).toBe(turns[i - 4]);
    expect(r.report.decisions.filter((d) => d.part === 'chords' && d.what === 'left-out')).toEqual([]);
  });

  it('every kind: the notes heard are the chord\'s notes, three or four', () => {
    for (const q of core.CHORD_QUALITIES) {
      const { r } = planned(q, { dropBass: true });
      const heard = [...new Set(chordNotesAt(r).filter((n) => n !== null))].sort((a, b) => a - b);
      expect(heard, q).toEqual(chords.notesOf({ root: 9, quality: q }));
    }
  });

  it('shared chord notes: the seventh the Tune is holding is left out of the chord, and listed', () => {
    const { r } = planned('minorSeventh', { dropBass: true, parts: { tune: [{ row: 0, length: 16, note: 79 }] } });
    const heard = [...new Set(chordNotesAt(r).filter((n) => n !== null))].sort((a, b) => a - b);
    expect(heard).toEqual([57, 60, 64]);
    const shared = r.report.decisions.filter((d) => d.what === 'shared');
    expect(shared.map((d) => [d.note, d.with])).toEqual([[67, 'tune']]);
  });

  it('a pulse of short m7 chords at 6 frames a step: each chord plays all four notes', () => {
    const { song, input, r } = planned('minorSeventh', { part: 'pulse', dropBass: true, speed: 6 });
    expect(song.patterns[0].parts.chords.length).toBe(32);
    // A pulse chord is one step, 6 frames, one note a frame: every strike
    // plays all four notes, the cycle carrying on from the strike before
    // (D0k, 7 December 2026), so the notes come round in turn across strikes.
    const strikes = turnsByStrike(input, r);
    expect(strikes.length).toBe(8);
    strikes.forEach((t, i) => expect([...new Set(t)].sort((a, b) => a - b), 'strike ' + i).toEqual([57, 60, 64, 67]));
    const turns = strikes.flat();
    turns.forEach((n, i) => expect(n, 'turn ' + i).toBe([57, 60, 64, 67][i % 4]));
    expect(r.report.decisions.filter((d) => d.part === 'chords' && d.what === 'left-out')).toEqual([]);
  });

  it('a pulse Am7 at chord speed 2 and 6 frames a step: the seventh is heard, the cycle carrying on across re-strikes (D0k, 7 December 2026)', () => {
    const { input, r } = planned('minorSeventh', { part: 'pulse', dropBass: true, speed: 6, chordSpeed: 2 });
    const strikes = turnsByStrike(input, r);
    expect(strikes.length).toBe(8);
    // Three notes a strike (6 frames, 2 a note), carrying on: A C E, G A C, E G A, C E G, ...
    expect(strikes.slice(0, 4)).toEqual([[57, 60, 64], [67, 57, 60], [64, 67, 57], [60, 64, 67]]);
    strikes.flat().forEach((n, i) => expect(n, 'turn ' + i).toBe([57, 60, 64, 67][i % 4]));
    expect(strikes.flat().filter((n) => n === 67).length).toBe(6);
  });

  it('a pulse Am at chord speed 2: a three-note chord starts again from its first note at every strike, as before', () => {
    const { input, r } = planned('minor', { part: 'pulse', dropBass: true, speed: 6, chordSpeed: 2 });
    const strikes = turnsByStrike(input, r);
    expect(strikes.length).toBe(8);
    strikes.forEach((t, i) => expect(t, 'strike ' + i).toEqual([57, 60, 64]));
  });

  it('a four-note chord struck after a different chord starts from its first note', () => {
    const s = songWith({ rows: 32, speed: 6, chords: [chord(0, 9, 'minor'), chord(1, 9, 'minorSeventh')] });
    s.fill = { bass: 'steady', chords: 'pulse' };
    chords.fill(s, 0, presets.chordSets);
    delete s.patterns[0].parts.bass;
    const input = core.blockPlan(s, 0, core.songPace(s));
    input.parts.chords.speed = 2;
    const list = input.parts.chords.chords;
    const first7 = list.findIndex((c) => c.notes.length === 4);
    expect(first7).toBeGreaterThan(0);
    const strikes = turnsByStrike(input, App.allocator.plan(input));
    expect(strikes[first7 - 1]).toEqual([57, 60, 64]);
    expect(strikes[first7]).toEqual([57, 60, 64]);
    expect(strikes[first7 + 1]).toEqual([67, 57, 60]);
  });
});

describe('seventh chords over the score (NOT-004)', () => {
  function scored(list, key) {
    const s = core.createSong({ target: { machine: 'ZX128' }, rows: 16 * list.length, speed: 6 });
    s.timeSignature = { beats: 4, unit: 4 };
    s.rowsPerBeat = 4;
    s.key = key || C;
    s.patterns[0].parts = { tune: [], chords: [], bass: [], drums: [] };
    s.patterns[0].chords = list;
    return s;
  }
  it('the chord track\'s sevenths are named over the score, spelt by the key: G7, Cmaj7, Am7; B♭maj7 in F', () => {
    const name = (s) => App.notation.chordSymbols(s, App.notation.buildScore(s, {}), { guess: false }).map((c) => c.name);
    expect(name(scored([chord(0, 7, 'seventh'), chord(1, 0, 'majorSeventh'), chord(2, 9, 'minorSeventh')]))).toEqual(['G7', 'Cmaj7', 'Am7']);
    expect(name(scored([chord(0, 10, 'majorSeventh'), chord(1, 2, 'minorSeventh')], F))).toEqual(['B♭maj7', 'Dm7']);
  });
  it('a guess is still a major or minor chord, as before', () => {
    const w = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    [7, 11, 2, 5].forEach((pc) => { w[pc] = 4; });
    expect(['major', 'minor']).toContain(App.notation.guessChord(w, null, C, null).quality);
  });
});

describe('the project file (layout 6)', () => {
  it('a song holding a seventh chord is saved in layout 6 and opens again with it', () => {
    const s = songWith({ chords: [chord(0, 0, 'majorSeventh'), chord(1, 7)] });
    const w = core.writeProject(s);
    expect(w.ok).toBe(true);
    const file = JSON.parse(w.text);
    expect(file.version).toBe(core.PROJECT_VERSION);
    // The newest layout this app reads is 7 (drum rolls); a song of sevenths with no roll is 6.
    const back = core.readProject(w.text);
    expect(back.ok).toBe(true);
    expect(back.song.patterns[0].chords).toEqual([chord(0, 0, 'majorSeventh'), chord(1, 7)]);
  });
  it('a seventh on a later block, or on a half bar, counts too', () => {
    const s = songWith({ chords: [chord(0, 0)] });
    s.patterns.push(JSON.parse(JSON.stringify(s.patterns[0])));
    s.patterns[1].chords = [chord(0, 0), { bar: 0, half: 1, root: 7, quality: 'seventh' }];
    expect(JSON.parse(core.writeProject(s).text).version).toBe(core.PROJECT_VERSION);
  });
  it('a song with no seventh is saved in the one layout and opens as it was; earlier layouts are refused (FMT-029)', () => {
    const s = songWith({ chords: [chord(0, 0), chord(1, 9, 'minor')] });
    const file = JSON.parse(core.writeProject(s).text);
    expect(file.version).toBe(core.PROJECT_VERSION);
    const r = core.readProject(JSON.stringify(file));
    expect(r.ok).toBe(true);
    expect(r.song.patterns[0].chords).toEqual([chord(0, 0), chord(1, 9, 'minor')]);
    for (const v of [3, 4, 5]) {
      file.version = v;
      expect(core.readProject(JSON.stringify(file)).beforeRelease, 'layout ' + v).toBe(true);
    }
  });
});
