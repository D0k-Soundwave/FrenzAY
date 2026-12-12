// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-021, BGN-007, BGN-002. Simple's "Add movement" (Vibrato, Slide
// in, Fade out, Echo; simple-mode.md 2.1) belongs to the note: it follows
// the note when the note is moved, retimed or copied, and when Fill for me
// writes the note again, for a changed chord or a changed bass line or
// chord part (simple-mode.md 4.2). Adding a movement to a note Fill for me
// wrote leaves it Fill for me's, so a chord change still rewrites it, and
// the movement goes to the note written in its place. A move on the note
// (EDT-021) follows it the same way.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/chord-model.js');
load('src/ui/roll-model.js');
load('src/ui/song-model.js');
load('src/presets/chord-sets.js');
const core = App.core;
const chords = App.ui.chordModel;
const roll = App.ui.rollModel;
const songModel = App.ui.songModel;
const presets = App.presets;

const C = { fifths: 0, mode: 'major' };
const chord = (bar, root, quality) => ({ bar, root, quality: quality || 'major' });

function filled(fill) {
  const s = core.createSong({ rows: 32 });
  s.speed = 6;
  s.key = C;
  s.patterns[0].parts = {};
  s.patterns[0].chords = [chord(0, 0), chord(1, 7)];
  if (fill) s.fill = fill;
  chords.fill(s, 0, presets.chordSets);
  return s;
}
const at = (list, row) => list.filter((n) => n.row === row).sort((a, b) => a.note - b.note);
const MOVE = { note: { frames: 2, steps: [0, 3, -3], loop: 1 } };

describe('a movement added to a note stays the note\'s', () => {
  it('adding or taking off a movement keeps Fill for me\'s mark; the other movements are kept', () => {
    const s = filled();
    const n = at(s.patterns[0].parts.bass, 16)[0];
    expect(n.fill).toBe(true);
    roll.setMovement(n, 'vibrato', true);
    roll.setMovement(n, 'fadeOut', true);
    expect(n.moves).toEqual({ vibrato: true, fadeOut: true });
    expect(n.fill).toBe(true);
    roll.setMovement(n, 'vibrato', false);
    expect(n.moves).toEqual({ fadeOut: true });
    roll.setMovement(n, 'fadeOut', false);
    expect(n.moves).toBe(undefined);
    expect(n.fill).toBe(true);
    expect(core.validateSong(s).ok).toBe(true);
  });

  it('a chord change rewrites the note for the new chord, and the movement goes with it', () => {
    const s = filled();
    const p = s.patterns[0].parts;
    roll.setMovement(at(p.bass, 20)[0], 'vibrato', true);
    at(p.bass, 24)[0].move = MOVE;
    roll.setMovement(at(p.chords, 16)[1], 'slideIn', true);
    chords.setChord(s.patterns[0], 1, { root: 5, quality: 'major' });
    chords.update(s, 0, [1], presets.chordSets);
    // Rewritten for F: the bass is F, and the notes on those steps keep their movement.
    expect(at(p.bass, 20)[0].note).toBe(29);
    expect(at(p.bass, 20)[0].moves).toEqual({ vibrato: true });
    expect(at(p.bass, 20)[0].fill).toBe(true);
    expect(at(p.bass, 24)[0].move).toEqual(MOVE);
    expect(at(p.bass, 16)[0].moves).toBe(undefined);
    expect(at(p.chords, 16).map((n) => n.note)).toEqual([65, 69, 72]);
    expect(at(p.chords, 16)[1].moves).toEqual({ slideIn: true });
    expect(at(p.chords, 16)[0].moves).toBe(undefined);
    expect(core.validateSong(s).ok).toBe(true);
  });

  it('a chord set used on the block rewrites the notes with their movements', () => {
    const s = filled();
    const p = s.patterns[0].parts;
    roll.setMovement(at(p.bass, 4)[0], 'echo', true);
    s.patterns[0].chords = [chord(0, 9, 'minor'), chord(1, 5)];
    chords.update(s, 0, [0, 1], presets.chordSets);
    expect(at(p.bass, 4)[0].note).toBe(33);
    expect(at(p.bass, 4)[0].moves).toEqual({ echo: true });
  });

  it('Fill for me with another bass line: the movement goes to the new note on that step, or the one sounding over it', () => {
    const s = filled({ bass: 'steady', chords: 'held' });
    const p = s.patterns[0].parts;
    roll.setMovement(at(p.bass, 0)[0], 'vibrato', true);
    roll.setMovement(at(p.bass, 4)[0], 'fadeOut', true);
    s.fill = { bass: 'rootFifth', chords: 'held' };
    chords.fill(s, 0, presets.chordSets);
    // Root and fifth: notes on steps 0 and 8 of each bar.
    expect(p.bass.filter((n) => n.row < 16).map((n) => n.row)).toEqual([0, 8]);
    expect(at(p.bass, 0)[0].moves).toEqual({ vibrato: true });
    // Step 4 has no note now: the note sounding over it has one already, so
    // the movement lands on no other note.
    expect(at(p.bass, 8)[0].moves).toBe(undefined);
    expect(core.validateSong(s).ok).toBe(true);
  });

  it('a step whose note is now covered by a longer note without a movement gives it to that note', () => {
    const s = filled({ bass: 'steady', chords: 'held' });
    const p = s.patterns[0].parts;
    roll.setMovement(at(p.bass, 20)[0], 'slideIn', true);
    s.fill = { bass: 'rootFifth', chords: 'held' };
    chords.fill(s, 0, presets.chordSets);
    expect(at(p.bass, 16)[0].moves).toEqual({ slideIn: true });
  });

  it('moved, retimed and copied with its block, the note keeps its movement', () => {
    const s = filled();
    const p = s.patterns[0].parts;
    const n = at(p.bass, 8)[0];
    roll.setMovement(n, 'vibrato', true);
    n.move = MOVE;
    // The roll moves and retimes a note in place.
    n.row = 10; n.note = 40; n.length = 2;
    expect(core.validateSong(s).ok).toBe(true);
    const copied = songModel.copy(s, 0);
    expect(copied).toBe(1);
    const twin = at(s.patterns[s.positions[1]].parts.bass, 10)[0];
    expect(twin.moves).toEqual({ vibrato: true });
    expect(twin.move).toEqual(MOVE);
    // A copy, not the same note.
    twin.moves.vibrato = false;
    expect(n.moves.vibrato).toBe(true);
  });
});
