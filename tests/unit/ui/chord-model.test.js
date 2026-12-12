// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: BGN-007, BGN-002, VCH-010, NFR-007. The chord track and Fill for me
// (Simple slice 4b, board desktop-19; docs/design/simple-mode.md 4.2;
// docs/design/presets/chord-sets.md): chord pads that fit the key with
// their feel words, the six chord sets, the bass and chord-part choices,
// Fill for me writing ordinary notes through the planner, and the offer to
// update them when a chord changes.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/chord-model.js');
load('src/presets/chord-sets.js');
const core = App.core;
const chords = App.ui.chordModel;
const presets = App.presets;

const C = { fifths: 0, mode: 'major' };
const Am = { fifths: 0, mode: 'minor' };
const Dm = { fifths: -1, mode: 'minor' };
const names = (list, key) => list.map((c) => chords.nameOf(c, key));
const feels = (list, key) => list.map((c) => chords.feelOf(c, key));
const set = (id) => presets.chordSets.sets.find((s) => s.id === id);

function songWith(o) {
  const opts = o || {};
  const s = core.createSong({ rows: opts.rows || 32 });
  s.speed = 6;
  s.key = opts.key || C;
  if (opts.beats) s.timeSignature = { beats: opts.beats, unit: 4 };
  s.patterns[0].parts = opts.parts || {};
  if (opts.chords) s.patterns[0].chords = opts.chords;
  return s;
}
const chord = (bar, root, quality) => ({ bar, root, quality: quality || 'major' });
const strip = (list) => (list || []).map((n) => ({ row: n.row, length: n.length, note: n.note }));
const byRow = (list) => strip(list).sort((a, b) => a.row - b.row || a.note - b.note);

describe('chord pads that fit the key (simple-mode.md 4.2, board desktop-19)', () => {
  it('A minor: Am, C, Dm, E, F, G with the board\'s feel words', () => {
    const pads = chords.padsFor(Am);
    expect(names(pads, Am)).toEqual(['Am', 'C', 'Dm', 'E', 'F', 'G']);
    expect(feels(pads, Am)).toEqual(['home', 'bright', 'sad', 'pull', 'lift', 'tension']);
  });

  it('C major: the six chords of the key with no diminished chord; ii and iii feel as in the relative minor', () => {
    const pads = chords.padsFor(C);
    expect(names(pads, C)).toEqual(['C', 'Dm', 'Em', 'F', 'G', 'Am']);
    expect(feels(pads, C)).toEqual(['home', 'sad', 'tension', 'lift', 'tension', 'sad']);
  });

  it('a key with flats is spelt with flats; a chord outside the key is spelt with flats', () => {
    expect(names(chords.padsFor(Dm), Dm)).toEqual(['Dm', 'F', 'Gm', 'A', 'B♭', 'C']);
    expect(chords.nameOf(chord(0, 10), C)).toBe('B♭');
    expect(chords.nameOf(chord(0, 3, 'minor'), C)).toBe('E♭m');
  });

  it('a pad\'s notes: root, third and fifth, the root from G3 to F♯4; the bass root from F1 to E2', () => {
    expect(chords.notesOf(chord(0, 9, 'minor'))).toEqual([57, 60, 64]);
    expect(chords.notesOf(chord(0, 0))).toEqual([60, 64, 67]);
    expect(chords.notesOf(chord(0, 7))).toEqual([55, 59, 62]);
    expect(chords.notesOf(chord(0, 5))).toEqual([65, 69, 72]);
    expect([0, 2, 4, 5, 7, 9, 10, 11].map((pc) => chords.bassRoot(chord(0, pc)))).toEqual([36, 38, 40, 29, 31, 33, 34, 35]);
  });

  it('every pad\'s notes fit the key, but the minor key\'s pull chord, whose third is raised', () => {
    for (const key of [C, Am, Dm, { fifths: 3, mode: 'major' }, { fifths: -4, mode: 'minor' }]) {
      chords.padsFor(key).forEach((c) => {
        const out = chords.notesOf(c).filter((n) => !core.inKey(n, key));
        const pull = key.mode === 'minor' && chords.feelOf(c, key) === 'pull';
        expect(out.length, chords.nameOf(c, key)).toBe(pull ? 1 : 0);
      });
    }
  });
});

describe('the six chord sets (chord-sets.md 1) and the twelve more (more-styles.md 4)', () => {
  it('as written, in their example keys, with their feel words', () => {
    const table = {
      pop: ['Pop', C, 'C G Am F', 'home tension sad lift'],
      sadBallad: ['Sad ballad', Am, 'Am Dm Am E', 'home sad home pull'],
      adventure: ['Adventure', C, 'C B♭ F C', 'home bright lift home'],
      bossFight: ['Boss fight', Am, 'Am F G E', 'home lift tension pull'],
      synthwave: ['Synthwave', Am, 'Am F C G', 'home lift bright tension'],
      darkwave: ['Darkwave', Am, 'Am F Dm Em', 'home lift sad tension'],
    };
    expect(presets.chordSets.sets.map((s) => s.id).slice(0, 6)).toEqual(Object.keys(table));
    for (const [id, [name, key, example, feel]] of Object.entries(table)) {
      const s = set(id);
      expect(s.name, id).toBe(name);
      expect(s.mode, id).toBe(key.mode);
      const list = chords.chordsOf(s, key);
      expect(names(list, key).join(' '), id).toBe(example);
      expect(feels(list, key).join(' '), id).toBe(feel);
    }
  });

  it('the twelve more, as more-styles.md 4 writes them, in their example keys', () => {
    const more = {
      sciFi: ['Sci-fi', Am, 'Am B♭ Am G'],
      trance: ['Trance', Am, 'Am G F G'],
      drumAndBass: ['Drum and bass', { fifths: -4, mode: 'minor' }, 'Fm Fm D♭ E♭'],
      italo: ['Italo', Am, 'Am Dm G C'],
      baroque: ['Baroque', { fifths: 2, mode: 'major' }, 'D A Bm F♯m'],
      spooky: ['Spooky', Dm, 'Dm B♭ Gm A'],
      fanfare: ['Fanfare', { fifths: -2, mode: 'major' }, 'B♭ E♭ F B♭'],
      funk: ['Funk', { fifths: 1, mode: 'minor' }, 'Em A Em A'],
      blues: ['12-bar blues', { fifths: 3, mode: 'major' }, 'A A A A D D A A E D A E'],
      reggae: ['Reggae', { fifths: 1, mode: 'major' }, 'G C D C'],
      metal: ['Metal', { fifths: 1, mode: 'minor' }, 'Em C D Em'],
      lofi: ['Lo-fi', C, 'Dm G C Am']
    };
    expect(presets.chordSets.sets.map((s) => s.id).slice(6)).toEqual(Object.keys(more));
    for (const [id, [name, key, example]] of Object.entries(more)) {
      expect(set(id).name, id).toBe(name);
      expect(names(chords.chordsOf(set(id), key), key).join(' '), id).toBe(example);
    }
  });

  it('a set used in a song of the other key type moves to its relative key, so it fits scale lock', () => {
    expect(names(chords.chordsOf(set('pop'), Am), Am)).toEqual(['C', 'G', 'Am', 'F']);
    expect(names(chords.chordsOf(set('sadBallad'), C), C)).toEqual(['Am', 'Dm', 'Am', 'E']);
  });

  it('using a set fills the block\'s bars from its first chord on, round again after four', () => {
    const s = songWith({ rows: 96 });
    const changed = chords.useSet(s, 0, set('pop'));
    expect(changed).toEqual([0, 1, 2, 3, 4, 5]);
    expect(s.patterns[0].chords.map((c) => chords.nameOf(c, C))).toEqual(['C', 'G', 'Am', 'F', 'C', 'G']);
    const two = songWith({ rows: 32 });
    chords.useSet(two, 0, set('pop'));
    expect(two.patterns[0].chords).toEqual([chord(0, 0), chord(1, 7)]);
  });

  it('style starters map to a set, a bass line and a chord part (chord-sets.md 3)', () => {
    expect(presets.chordSets.starters).toEqual({
      gameLoop: { set: 'adventure', bass: 'walking', chords: 'stabs' },
      demoTune: { set: 'bossFight', bass: 'octaves', chords: 'pulse' },
      // Taken out with the style (the ten-styles ruling, 11 December 2026), was: rockBand: { set: 'pop', bass: 'eighths', chords: 'stabs' },
      // Taken out with the style (the ten-styles ruling, 11 December 2026), was: littleOrchestra: { set: 'adventure', bass: 'rootFifth', chords: 'held' },
      // Taken out with the style (the ten-styles ruling, 11 December 2026), was: folkTune: { set: 'pop', bass: 'rootFifth', chords: 'held' },
      // Taken out with the style (the ten-styles ruling, 11 December 2026), was: lullaby: { set: 'sadBallad', bass: 'rootFifth', chords: 'held' },
      // Taken out with the style (the ten-styles ruling, 11 December 2026), was: synthwave: { set: 'synthwave', bass: 'octaves', chords: 'held' },
      // Taken out with the style (the ten-styles ruling, 11 December 2026), was: darkwave: { set: 'darkwave', bass: 'eighths', chords: 'held' },
      sciFi: { set: 'sciFi', bass: 'steady', chords: 'held' },
      // Taken out with the style (the ten-styles ruling, 11 December 2026), was: trance: { set: 'trance', bass: 'offbeat', chords: 'pulse' },
      drumAndBass: { set: 'drumAndBass', bass: 'rolling', chords: 'held' },
      italoDisco: { set: 'italo', bass: 'octaves', chords: 'pulse' },
      // Taken out with the style (the ten-styles ruling, 11 December 2026), was: baroque: { set: 'baroque', bass: 'walking', chords: 'held' },
      // Taken out with the style (the ten-styles ruling, 11 December 2026), was: spooky: { set: 'spooky', bass: 'rootFifth', chords: 'held' },
      // Taken out with the style (the ten-styles ruling, 11 December 2026), was: fanfare: { set: 'fanfare', bass: 'rootFifth', chords: 'stabs' },
      // Taken out with the style (the ten-styles ruling, 11 December 2026), was: funk: { set: 'funk', bass: 'funky', chords: 'stabs' },
      blues: { set: 'blues', bass: 'boogie', chords: 'held' },
      reggaeSka: { set: 'reggae', bass: 'rootFifth', chords: 'stabs' },
      metal: { set: 'metal', bass: 'eighths', chords: 'stabs' },
      lofiBeats: { set: 'lofi', bass: 'rootFifth', chords: 'held' },
    });
  });
});

describe('the chord track lives in the block (docs/02-architecture.md)', () => {
  it('one chord a bar: set, read and replaced', () => {
    const s = songWith();
    expect(chords.chordAt(s.patterns[0], 1)).toBe(null);
    chords.setChord(s.patterns[0], 1, { root: 7, quality: 'major' });
    chords.setChord(s.patterns[0], 0, { root: 9, quality: 'minor' });
    expect(s.patterns[0].chords).toEqual([chord(0, 9, 'minor'), chord(1, 7)]);
    chords.setChord(s.patterns[0], 1, { root: 5, quality: 'major' });
    expect(chords.chordAt(s.patterns[0], 1)).toEqual(chord(1, 5));
    expect(core.validateSong(s).ok).toBe(true);
  });

  it('validateSong takes a block\'s chords, a note Fill wrote and the song\'s Fill choice, and refuses bad ones', () => {
    const good = () => {
      const s = songWith({ chords: [chord(0, 0), chord(1, 9, 'minor')], parts: { bass: [{ row: 0, length: 4, note: 48, fill: true }] } });
      s.fill = { bass: 'walking', chords: 'stabs' };
      return s;
    };
    expect(core.validateSong(good()).errors).toEqual([]);
    const broken = (change) => { const s = good(); change(s); return !core.validateSong(s).ok; };
    expect(broken((s) => { s.patterns[0].chords[1].bar = 2; })).toBe(true);
    expect(broken((s) => { s.patterns[0].chords[1].bar = 0; })).toBe(true);
    expect(broken((s) => { s.patterns[0].chords[0].root = 12; })).toBe(true);
    expect(broken((s) => { s.patterns[0].chords[0].quality = 'diminished'; })).toBe(true);
    expect(broken((s) => { s.patterns[0].chords[0].name = 'C'; })).toBe(true);
    expect(broken((s) => { s.patterns[0].chords = {}; })).toBe(true);
    expect(broken((s) => { s.patterns[0].parts.bass[0].fill = false; })).toBe(true);
    expect(broken((s) => { s.fill.bass = ''; })).toBe(true);
    expect(broken((s) => { s.fill.tune = 'held'; })).toBe(true);
  });
});

describe('Fill for me (chord-sets.md 2)', () => {
  const C_G = [chord(0, 0), chord(1, 7)];

  it('by default, steady roots and a held chord, every note marked as written by Fill for me', () => {
    const s = songWith({ chords: C_G });
    const r = chords.fill(s, 0, presets.chordSets);
    const p = s.patterns[0].parts;
    expect(byRow(p.bass)).toEqual([
      { row: 0, length: 4, note: 36 }, { row: 4, length: 4, note: 36 }, { row: 8, length: 4, note: 36 }, { row: 12, length: 4, note: 36 },
      { row: 16, length: 4, note: 31 }, { row: 20, length: 4, note: 31 }, { row: 24, length: 4, note: 31 }, { row: 28, length: 4, note: 31 },
    ]);
    expect(byRow(p.chords)).toEqual([
      { row: 0, length: 16, note: 60 }, { row: 0, length: 16, note: 64 }, { row: 0, length: 16, note: 67 },
      { row: 16, length: 16, note: 55 }, { row: 16, length: 16, note: 59 }, { row: 16, length: 16, note: 62 },
    ]);
    expect(p.bass.concat(p.chords).every((n) => n.fill === true)).toBe(true);
    expect(r).toEqual({ written: 14, leftOut: 0 });
    expect(core.validateSong(s).errors).toEqual([]);
  });

  it('each bass line as written: root and fifth, eighth pulse, octave pulse, walking', () => {
    const bass = (id, chordList, key) => {
      const s = songWith({ rows: 16, chords: chordList || [chord(0, 0)], key: key || C });
      s.fill = { bass: id, chords: 'held' };
      chords.fill(s, 0, presets.chordSets);
      return byRow(s.patterns[0].parts.bass).map((n) => [n.row, n.length, n.note]);
    };
    expect(bass('rootFifth')).toEqual([[0, 8, 36], [8, 8, 43]]);
    expect(bass('eighths')).toEqual([0, 2, 4, 6, 8, 10, 12, 14].map((r) => [r, 2, 36]));
    expect(bass('octaves')).toEqual([0, 2, 4, 6, 8, 10, 12, 14].map((r, i) => [r, 2, i % 2 ? 48 : 36]));
    expect(bass('walking')).toEqual([[0, 4, 36], [4, 4, 40], [8, 4, 43], [12, 4, 45]]);
    // The sixth is the key's: over A minor in C major it is F, not F sharp.
    expect(bass('walking', [chord(0, 9, 'minor')])).toEqual([[0, 4, 33], [4, 4, 36], [8, 4, 40], [12, 4, 41]]);
  });

  it('in 3/4, root and fifth plays its waltz form', () => {
    const s = songWith({ rows: 24, beats: 3, chords: [chord(0, 0), chord(1, 7)] });
    s.fill = { bass: 'rootFifth', chords: 'held' };
    chords.fill(s, 0, presets.chordSets);
    expect(byRow(s.patterns[0].parts.bass).map((n) => [n.row, n.length, n.note])).toEqual([[0, 4, 36], [4, 4, 43], [8, 4, 43], [12, 4, 31], [16, 4, 38], [20, 4, 38]]);
    expect(byRow(s.patterns[0].parts.chords).map((n) => [n.row, n.length])).toEqual([[0, 12], [0, 12], [0, 12], [12, 12], [12, 12], [12, 12]]);
  });

  it('each chord part as written: stabs on beats 2 and 4, short; a pulse every eighth note, short', () => {
    const part = (id) => {
      const s = songWith({ rows: 16, chords: [chord(0, 0)] });
      s.fill = { bass: 'steady', chords: id };
      chords.fill(s, 0, presets.chordSets);
      const rows = {};
      s.patterns[0].parts.chords.forEach((n) => { rows[n.row] = (rows[n.row] || []).concat([n.note]); expect(n.length).toBe(id === 'stabs' ? 2 : 1); });
      return rows;
    };
    expect(part('stabs')).toEqual({ 4: [60, 64, 67], 12: [60, 64, 67] });
    expect(Object.keys(part('pulse')).map(Number)).toEqual([0, 2, 4, 6, 8, 10, 12, 14]);
  });

  it('only bars with a chord are filled; there the Bass and the Chords are replaced, the Tune and the Drums kept', () => {
    const s = songWith({
      rows: 48, chords: [chord(1, 5)],
      parts: {
        tune: [{ row: 0, length: 8, note: 72 }],
        bass: [{ row: 0, length: 16, note: 40 }, { row: 20, length: 4, note: 40 }],
        chords: [{ row: 16, length: 8, note: 70 }],
        drums: [{ row: 16, drum: 'kick' }],
      },
    });
    chords.fill(s, 0, presets.chordSets);
    const p = s.patterns[0].parts;
    expect(strip(p.tune)).toEqual([{ row: 0, length: 8, note: 72 }]);
    expect(p.drums).toEqual([{ row: 16, drum: 'kick' }]);
    expect(byRow(p.bass)[0]).toEqual({ row: 0, length: 16, note: 40 });
    expect(p.bass.filter((n) => n.row >= 16 && n.row < 32).map((n) => n.note)).toEqual([29, 29, 29, 29]);
    expect(p.bass.some((n) => n.row >= 32)).toBe(false);
    expect(byRow(p.chords)).toEqual([{ row: 16, length: 16, note: 65 }, { row: 16, length: 16, note: 69 }, { row: 16, length: 16, note: 72 }]);
  });

  it('names the bars with a chord that hold the user\'s own Bass or Chords notes, not those Fill for me wrote (slice 4b review, reading 6)', () => {
    const s = songWith({
      rows: 48, chords: [chord(0, 0), chord(1, 5), chord(2, 7)],
      parts: {
        tune: [{ row: 16, length: 8, note: 72 }],
        bass: [{ row: 20, length: 4, note: 40 }, { row: 40, length: 4, note: 43, fill: true }],
        drums: [{ row: 0, drum: 'kick' }],
      },
    });
    expect(chords.ownBars(s, 0)).toEqual([1]);
    s.patterns[0].parts.chords = [{ row: 2, length: 4, note: 60 }];
    expect(chords.ownBars(s, 0)).toEqual([0, 1]);
    // A bar with no chord is not asked about.
    s.patterns[0].chords = [chord(2, 7)];
    expect(chords.ownBars(s, 0)).toEqual([]);
  });

  it('"Keep mine" fills only the bars without the user\'s own notes; Fill for me\'s own notes there are written again', () => {
    const s = songWith({
      rows: 48, chords: [chord(0, 0), chord(1, 5), chord(2, 7)],
      parts: { bass: [{ row: 20, length: 4, note: 40 }, { row: 32, length: 16, note: 30, fill: true }] },
    });
    const r = chords.fill(s, 0, presets.chordSets, { keepMine: true });
    const p = s.patterns[0].parts;
    // Bar 1 is the user's: only their note is there, and no chord was written over it.
    expect(strip(p.bass.filter((n) => n.row >= 16 && n.row < 32))).toEqual([{ row: 20, length: 4, note: 40 }]);
    expect((p.chords || []).some((n) => n.row >= 16 && n.row < 32)).toBe(false);
    // Bars 0 and 2 are filled; the old Fill note in bar 2 is replaced.
    expect(p.bass.filter((n) => n.row < 16).map((n) => n.note)).toEqual([36, 36, 36, 36]);
    expect(p.bass.filter((n) => n.row >= 32).map((n) => n.note)).toEqual([31, 31, 31, 31]);
    expect(r).toEqual({ written: 14, leftOut: 0 });
    // Without it, every bar with a chord is replaced, the user's notes too.
    const t = songWith({ rows: 48, chords: [chord(1, 5)], parts: { bass: [{ row: 20, length: 4, note: 40 }] } });
    chords.fill(t, 0, presets.chordSets);
    expect(t.patterns[0].parts.bass.map((n) => n.note)).toEqual([29, 29, 29, 29]);
  });

  it('a bar cut short by the block\'s end keeps every note inside the block', () => {
    const s = songWith({ rows: 24, chords: [chord(0, 0), chord(1, 7)] });
    chords.fill(s, 0, presets.chordSets);
    expect(core.validateSong(s).errors).toEqual([]);
    expect(byRow(s.patterns[0].parts.chords).filter((n) => n.row === 16).map((n) => n.length)).toEqual([8, 8, 8]);
  });

  it('through the planner: a chord that cannot be heard anywhere is left out and counted', () => {
    // Every voice taken: the Tune, and at two frames a step a kick on every
    // step (each drum keeps its 2 frames, planner-rules.md), with the sharing
    // of chord notes switched off (a Pro switch), so the Chords never get a turn.
    const drums = [];
    for (let row = 0; row < 16; row++) drums.push({ row, drum: 'kick' });
    const s = songWith({ rows: 16, chords: [chord(0, 7)], parts: { tune: [{ row: 0, length: 16, note: 76 }], drums } });
    s.speed = 2;
    s.planner = { ways: { sharedChordNotes: false } };
    const r = chords.fill(s, 0, presets.chordSets);
    expect(r).toEqual({ written: 4, leftOut: 1 });
    expect(s.patterns[0].parts.chords || []).toEqual([]);
    expect(s.patterns[0].parts.bass.length).toBe(4);
  });
});

describe('a chord changed after Fill for me (simple-mode.md 4.2)', () => {
  function filled() {
    const s = songWith({ chords: [chord(0, 0), chord(1, 7)] });
    chords.fill(s, 0, presets.chordSets);
    return s;
  }

  it('says which of the changed bars hold notes Fill for me wrote that are still as it wrote them', () => {
    const s = filled();
    expect(chords.filledBars(s, 0, [0, 1])).toEqual([0, 1]);
    // An edited note is the user's: Fill for me's mark goes.
    s.patterns[0].parts.bass.concat(s.patterns[0].parts.chords).filter((n) => n.row >= 16).forEach((n) => { delete n.fill; });
    expect(chords.filledBars(s, 0, [0, 1])).toEqual([0]);
  });

  it('updating rewrites only those notes, for the new chord, and leaves the edited ones', () => {
    const s = filled();
    const p = s.patterns[0].parts;
    const mine = p.bass.find((n) => n.row === 20);
    delete mine.fill;
    mine.note = 36;
    chords.setChord(s.patterns[0], 1, { root: 5, quality: 'major' });
    const r = chords.update(s, 0, [1], presets.chordSets);
    const bar1 = (list) => byRow(list).filter((n) => n.row >= 16);
    expect(bar1(p.bass)).toEqual([{ row: 16, length: 4, note: 29 }, { row: 20, length: 4, note: 36 }, { row: 24, length: 4, note: 29 }, { row: 28, length: 4, note: 29 }]);
    expect(bar1(p.chords).map((n) => n.note)).toEqual([65, 69, 72]);
    // Bar 0 is as it was.
    expect(byRow(p.bass).filter((n) => n.row < 16).map((n) => n.note)).toEqual([36, 36, 36, 36]);
    expect(r).toEqual({ written: 6, leftOut: 0 });
  });
});

describe('Split this bar: two chords, half a bar each (BGN-007, board desktop-31)', () => {
  const Gc = { root: 7, quality: 'major' };

  it('split makes a second half that starts as the first half\'s chord; join keeps the first half\'s', () => {
    const s = songWith({ chords: [chord(0, 9, 'minor'), chord(1, 0)] });
    const p = s.patterns[0];
    expect(chords.isSplit(p, 0)).toBe(false);
    expect(chords.split(p, 0)).toBe(true);
    expect(p.chords).toEqual([chord(0, 9, 'minor'), { bar: 0, half: 1, root: 9, quality: 'minor' }, chord(1, 0)]);
    expect(chords.split(p, 0)).toBe(false);
    expect(chords.isSplit(p, 0)).toBe(true);
    expect(core.validateSong(s).errors).toEqual([]);
    expect(chords.setChord(p, 0, Gc, 1)).toBe(true);
    expect(chords.chordOf(p, 0, 1)).toEqual({ bar: 0, half: 1, root: 7, quality: 'major' });
    expect(chords.chordOf(p, 0, 0)).toEqual(chord(0, 9, 'minor'));
    expect(chords.chordAt(p, 0)).toEqual(chord(0, 9, 'minor'));
    expect(chords.join(p, 0)).toBe(true);
    expect(p.chords).toEqual([chord(0, 9, 'minor'), chord(1, 0)]);
    expect(chords.join(p, 0)).toBe(false);
  });

  it('a bar with no chord cannot be split', () => {
    const s = songWith();
    expect(chords.split(s.patterns[0], 0)).toBe(false);
    expect(s.patterns[0].chords).toBe(undefined);
  });

  it('a half bar is half the steps of the bar, rounded down', () => {
    expect(chords.halfSteps(songWith())).toBe(8);
    expect(chords.halfSteps(songWith({ beats: 3 }))).toBe(6);
  });

  it('validateSong takes a second half and refuses a stray one, a repeat, or another value', () => {
    const good = () => songWith({ chords: [chord(0, 9, 'minor'), { bar: 0, half: 1, root: 7, quality: 'major' }] });
    expect(core.validateSong(good()).errors).toEqual([]);
    const broken = (change) => { const s = good(); change(s); return !core.validateSong(s).ok; };
    expect(broken((s) => { s.patterns[0].chords.splice(0, 1); })).toBe(true);
    expect(broken((s) => { s.patterns[0].chords[1].half = 2; })).toBe(true);
    expect(broken((s) => { s.patterns[0].chords.push({ bar: 0, half: 1, root: 0, quality: 'major' }); })).toBe(true);
    expect(broken((s) => { s.patterns[0].chords[1].half = 0; })).toBe(true);
  });

  it('Fill for me writes each half for its own chord: the bass and the chord part change at the half', () => {
    const s = songWith({ chords: [chord(0, 9, 'minor'), { bar: 0, half: 1, root: 7, quality: 'major' }] });
    const r = chords.fill(s, 0, presets.chordSets);
    const p = s.patterns[0].parts;
    expect(byRow(p.bass)).toEqual([
      { row: 0, length: 4, note: 33 }, { row: 4, length: 4, note: 33 },
      { row: 8, length: 4, note: 31 }, { row: 12, length: 4, note: 31 }
    ]);
    expect(byRow(p.chords)).toEqual([
      { row: 0, length: 8, note: 57 }, { row: 0, length: 8, note: 60 }, { row: 0, length: 8, note: 64 },
      { row: 8, length: 8, note: 55 }, { row: 8, length: 8, note: 59 }, { row: 8, length: 8, note: 62 }
    ]);
    expect(r.written).toBe(10);
  });

  it('a set used on a split bar gives it one chord again', () => {
    const s = songWith({ chords: [chord(0, 9, 'minor'), { bar: 0, half: 1, root: 7, quality: 'major' }] });
    const changed = chords.useSet(s, 0, set('pop'));
    expect(changed).toEqual([0, 1]);
    expect(chords.isSplit(s.patterns[0], 0)).toBe(false);
  });

  it('updating a split bar rewrites both halves for the chords now there', () => {
    const s = songWith({ chords: [chord(0, 9, 'minor')] });
    chords.fill(s, 0, presets.chordSets);
    chords.split(s.patterns[0], 0);
    chords.setChord(s.patterns[0], 0, { root: 5, quality: 'major' }, 1);
    chords.update(s, 0, [0], presets.chordSets);
    expect(byRow(s.patterns[0].parts.chords).filter((n) => n.row === 8).map((n) => n.note)).toEqual([65, 69, 72]);
    expect(byRow(s.patterns[0].parts.chords).filter((n) => n.row === 0).map((n) => n.note)).toEqual([57, 60, 64]);
  });
});

describe('chords chosen (interaction.md 1.1 to 1.4, section 2: Kind, Longer, Shorter, Remove, Fill for me from here)', () => {
  const pat = () => ({ rows: 128, chords: [{ bar: 0, root: 0, quality: 'major' }, { bar: 2, root: 9, quality: 'minor' }, { bar: 2, half: 1, root: 5, quality: 'major' }, { bar: 4, root: 7, quality: 'major' }] });
  const list = (p) => p.chords.map((c) => [c.bar, c.half || 0, c.root, c.quality[1]].join('/'));
  it('moves bars with their chords, a split bar whole; nothing moves past the block', () => {
    const p = pat();
    expect(chords.moveBars(p, [0, 2], 1, false, 8)).toEqual([1, 3]);
    expect(list(p)).toEqual(['1/0/0/a', '3/0/9/i', '3/1/5/a', '4/0/7/a']);
    const q = pat();
    expect(chords.moveBars(q, [4], 4, false, 8)).toBe(null);
    expect(list(q)).toEqual(list(pat()));
  });
  it('a copy keeps the originals and lands over what was there', () => {
    const p = pat();
    expect(chords.moveBars(p, [2], 2, true, 8)).toEqual([4]);
    expect(list(p)).toEqual(['0/0/0/a', '2/0/9/i', '2/1/5/a', '4/0/9/i', '4/1/5/a']);
  });
  it('copies from the first bar and pastes from a bar; past the block left out; removes', () => {
    const p = pat();
    const c = chords.copyBars(p, [2, 4]);
    expect(c.map((x) => x.bar)).toEqual([0, 2]);
    expect(chords.putBars(p, c, 6, 8)).toEqual([6]);
    expect(list(p)).toEqual(['0/0/0/a', '2/0/9/i', '2/1/5/a', '4/0/7/a', '6/0/9/i', '6/1/5/a']);
    expect(chords.removeBars(p, [6, 7])).toEqual([6]);
    expect(list(p)).toEqual(list(pat()));
  });
  it('Up and Down move every chord of the bars a semitone; Kind makes one major or minor', () => {
    const p = pat();
    expect(chords.transposeBars(p, [0, 2], -1)).toEqual([0, 2]);
    expect(list(p)).toEqual(['0/0/11/a', '2/0/8/i', '2/1/4/a', '4/0/7/a']);
    expect(chords.setKind(p, 4, 0, 'minor')).toBe(true);
    expect(chords.setKind(p, 4, 0, 'minor')).toBe(false);
    expect(chords.setKind(p, 5, 0, 'minor')).toBe(false);
  });
  it('Longer: a half takes its bar, a whole bar the next bar too; Shorter splits a whole bar; Remove on a half gives the bar to the other half', () => {
    let p = pat();
    expect(chords.longer(p, 2, 1, 8)).toEqual([2]);
    expect(list(p)).toEqual(['0/0/0/a', '2/0/5/a', '4/0/7/a']);
    expect(chords.longer(p, 0, 0, 8)).toEqual([1]);
    expect(list(p)).toEqual(['0/0/0/a', '1/0/0/a', '2/0/5/a', '4/0/7/a']);
    expect(chords.longer(p, 4, 0, 5)).toBe(false);
    expect(chords.shorter(p, 4, 0)).toEqual([4]);
    expect(chords.shorter(p, 4, 1)).toBe(false);
    p = pat();
    expect(chords.removeChord(p, 2, 0)).toEqual([2]);
    expect(list(p)).toEqual(['0/0/0/a', '2/0/5/a', '4/0/7/a']);
    expect(chords.removeChord(p, 0, 0)).toEqual([0]);
    expect(chords.removeChord(p, 1, 0)).toBe(false);
  });
  it('Fill for me from here fills only the bars from that bar on', () => {
    const s = core.createSong({ rows: 64 });
    s.patterns[0].chords = [{ bar: 0, root: 0, quality: 'major' }, { bar: 2, root: 9, quality: 'minor' }];
    chords.fill(s, 0, presets.chordSets, { from: 1 });
    const per = core.small.stepsPerBar(s);
    const bars = (s.patterns[0].parts.bass || []).map((n) => Math.floor(n.row / per));
    expect(bars.length > 0).toBe(true);
    expect(bars.every((b) => b === 2)).toBe(true);
  });
});
