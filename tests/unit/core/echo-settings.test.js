// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: VCH-010, BGN-002. The song's Echo settings (10 December 2026): how
// many steps late an Echo note sounds and how many levels quieter than its
// note, kept on the song as song.echo = { steps, down } (each optional).
// Without them the Echo is as it always was: core.ECHO_STEPS (2) steps late
// at half its note's loudness, so no song without them changes. `down` 0 is
// as loud as the note; a copy brought to level 0 is silent and is left out.
// A block may keep its own planner switches (pattern.planner: ways and
// partWays, over the song's), so a way can be used in some blocks only.
// Songs holding either are written in project layout 9, so an app from
// before them says the file is newer rather than playing it differently.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/allocator/planner.js');
const core = App.core;

function songWith(parts, o) {
  const opts = o || {};
  const s = core.createSong({ rows: opts.rows || 32 });
  s.speed = 6;
  s.patterns[0].parts = parts;
  if (opts.echo) s.echo = opts.echo;
  return s;
}
const lead = (loudness) => ({ tune: [{ row: 0, length: 4, note: 69, moves: { echo: true }, ...(loudness === undefined ? {} : { loudness }) }] });
const echoOf = (s) => core.blockPlan(s, 0, 6).parts.echo;

describe('the Echo\'s delay and level as settings on the song', () => {
  it('without them: two steps late, half the note\'s loudness, as before', () => {
    expect(core.ECHO_STEPS).toBe(2);
    const e = echoOf(songWith(lead(10))).notes[0];
    expect([e.on, e.off, e.loudness]).toEqual([2 * 6, 6 * 6, 5]);
    expect(echoOf(songWith(lead())).notes[0].loudness).toBe(8);
  });

  it('three steps late and four levels down', () => {
    const s = songWith(lead(), { echo: { steps: 3, down: 4 } });
    expect(core.validateSong(s)).toEqual({ ok: true, errors: [] });
    const e = echoOf(s).notes[0];
    expect([e.on, e.off, e.loudness]).toEqual([3 * 6, 7 * 6, 11]);
  });

  it('each on its own: a delay with the half loudness kept, a level with the two steps kept', () => {
    expect(echoOf(songWith(lead(12), { echo: { steps: 5 } })).notes[0]).toMatchObject({ on: 30, loudness: 6 });
    expect(echoOf(songWith(lead(12), { echo: { down: 1 } })).notes[0]).toMatchObject({ on: 12, loudness: 11 });
    expect(echoOf(songWith(lead(12), { echo: { down: 0 } })).notes[0]).toMatchObject({ loudness: 12 });
  });

  it('a copy brought to level 0 or below is left out; one past the block\'s end is left out as before', () => {
    expect(echoOf(songWith(lead(4), { echo: { down: 4 } }))).toBe(undefined);
    expect(echoOf(songWith({ tune: [{ row: 28, length: 2, note: 69, moves: { echo: true } }] }, { echo: { steps: 4 } }))).toBe(undefined);
    expect(echoOf(songWith({ tune: [{ row: 27, length: 2, note: 69, moves: { echo: true } }] }, { echo: { steps: 4 } })).notes[0].off).toBe(32 * 6);
  });

  it('the Chords\' and the Bass\'s Echo notes follow the same settings', () => {
    const s = songWith({ bass: [{ row: 0, length: 4, note: 45, loudness: 10, moves: { echo: true } }],
      chords: [{ row: 4, length: 2, note: 60, moves: { echo: true } }, { row: 4, length: 2, note: 64, moves: { echo: true } }] }, { echo: { steps: 1, down: 2 } });
    expect(echoOf(s).notes.map((n) => [n.note, n.on, n.loudness])).toEqual([[45, 6, 8], [64, 30, 13]]);
  });

  it('refuses settings that are not whole numbers in range or not known', () => {
    const bad = (echo) => !core.validateSong(songWith(lead(), { echo })).ok;
    expect(bad({ steps: 0 })).toBe(true);
    expect(bad({ steps: 256 })).toBe(true);
    expect(bad({ steps: 1.5 })).toBe(true);
    expect(bad({ down: -1 })).toBe(true);
    expect(bad({ down: 16 })).toBe(true);
    expect(bad({ late: 2 })).toBe(true);
    expect(bad([])).toBe(true);
    expect(bad({ steps: 255, down: 15 })).toBe(false);
    expect(bad({})).toBe(false);
  });

  it('saves and opens unchanged, in layout 9; a song without them is written as before', () => {
    const s = songWith(lead(), { echo: { steps: 3, down: 4 } });
    const w = core.writeProject(s);
    expect(JSON.parse(w.text).version).toBe(core.PROJECT_VERSION);
    const back = core.readProject(w.text);
    expect(back.ok).toBe(true);
    expect(back.song.echo).toEqual({ steps: 3, down: 4 });
    expect(JSON.parse(core.writeProject(songWith(lead())).text).version).toBe(core.PROJECT_VERSION);
  });
});

describe('a block\'s own planner switches', () => {
  const twoBlocks = (blockPlanner) => {
    const s = core.createSong({ rows: 16 });
    s.speed = 6;
    s.patterns.push(JSON.parse(JSON.stringify(s.patterns[0])));
    s.positions = [0, 1];
    s.planner = { ways: { hopMidNote: false }, partWays: { chords: { doubledNotes: false } } };
    if (blockPlanner) s.patterns[1].planner = blockPlanner;
    return s;
  };

  it('over the song\'s: a way switched on or off in one block only, the song\'s own kept for the rest', () => {
    const s = twoBlocks({ ways: { echoInGaps: false }, partWays: { bass: { buzzVoice: true }, chords: { doubledNotes: true } } });
    expect(core.validateSong(s)).toEqual({ ok: true, errors: [] });
    expect(core.blockPlan(s, 0, 6).ways).toEqual({ hopMidNote: false });
    expect(core.blockPlan(s, 0, 6).partWays).toEqual({ chords: { doubledNotes: false } });
    expect(core.blockPlan(s, 1, 6).ways).toEqual({ hopMidNote: false, echoInGaps: false });
    expect(core.blockPlan(s, 1, 6).partWays).toEqual({ chords: { doubledNotes: true }, bass: { buzzVoice: true } });
  });

  it('a song with none plans as before', () => {
    const s = twoBlocks(null);
    expect(core.blockPlan(s, 1, 6)).toEqual(core.blockPlan(s, 0, 6));
    expect(JSON.parse(core.writeProject(s).text).version).toBe(core.PROJECT_VERSION);
  });

  it('refuses a part order (song-wide only), an unknown field, way or part', () => {
    const bad = (pl) => !core.validateSong(twoBlocks(pl)).ok;
    expect(bad({ order: ['tune', 'bass', 'chords', 'drums'] })).toBe(true);
    expect(bad({ speed: 2 })).toBe(true);
    expect(bad({ ways: { noSuchWay: true } })).toBe(true);
    expect(bad({ partWays: { bass: { sharedChordNotes: true } } })).toBe(true);
    expect(bad({ ways: { buzzVoice: 1 } })).toBe(true);
    expect(bad('on')).toBe(true);
    expect(bad({ ways: { buzzVoice: true } })).toBe(false);
  });

  it('saves and opens unchanged, in layout 9', () => {
    const s = twoBlocks({ partWays: { bass: { buzzVoice: true, cleanBuzzShare: true } } });
    const w = core.writeProject(s);
    expect(JSON.parse(w.text).version).toBe(core.PROJECT_VERSION);
    const back = core.readProject(w.text);
    expect(back.ok).toBe(true);
    expect(back.song.patterns[1].planner).toEqual({ partWays: { bass: { buzzVoice: true, cleanBuzzShare: true } } });
  });
});
