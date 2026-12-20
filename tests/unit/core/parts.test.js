// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: BGN-002, BGN-003, VCH-007, VCH-010, EDT-001. Where the notes of the
// four parts live (Simple slice 3, docs/02-architecture.md "Parts in a
// block"): a block (pattern) keeps each part's notes in steps; the planner
// fits them onto the chip; the sequencer plays the planner's frames for that
// block, so what is heard is what exports (rule 6). Scale lock and the key
// (docs/design/simple-mode.md 4.1).
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/allocator/planner.js');
const core = App.core;

function songWith(parts, o) {
  const opts = o || {};
  const s = core.createSong({ rows: opts.rows || 32 });
  s.speed = opts.speed || 6;
  s.patterns[0].parts = parts;
  return s;
}

describe('a block keeps its parts\' notes (docs/02, Parts in a block)', () => {
  it('the four parts, in order, and the three that hold notes', () => {
    expect(core.PART_NAMES).toEqual(['tune', 'chords', 'bass', 'drums']);
    expect(core.MELODIC_PARTS).toEqual(['tune', 'chords', 'bass']);
  });

  it('a song with notes in its parts is a well-formed song, and saves and opens unchanged', () => {
    const s = songWith({ tune: [{ row: 0, length: 4, note: 69 }], bass: [{ row: 0, length: 8, note: 45, loudness: 12, moves: { fadeOut: true } }] });
    expect(core.validateSong(s)).toEqual({ ok: true, errors: [] });
    const again = core.readProject(core.writeProject(s).text);
    expect(again.ok).toBe(true);
    expect(again.song.patterns[0].parts).toEqual(s.patterns[0].parts);
  });

  it('refuses a note outside the block, a length past its end, a note out of range, an unknown part or field', () => {
    const bad = (parts) => !core.validateSong(songWith(parts)).ok;
    expect(bad({ tune: [{ row: 32, length: 1, note: 60 }] })).toBe(true);
    expect(bad({ tune: [{ row: 30, length: 3, note: 60 }] })).toBe(true);
    expect(bad({ tune: [{ row: 0, length: 0, note: 60 }] })).toBe(true);
    expect(bad({ tune: [{ row: 0, length: 1, note: 20 }] })).toBe(true);
    expect(bad({ tune: [{ row: 0, length: 1, note: 60, loudness: 16 }] })).toBe(true);
    expect(bad({ tune: [{ row: 0, length: 1, note: 60, moves: { wobble: true } }] })).toBe(true);
    expect(bad({ tune: [{ row: 0, length: 1, note: 60, colour: 'red' }] })).toBe(true);
    expect(bad({ echo: [] })).toBe(true);
    expect(bad({ drums: [{ row: 0, drum: 'cowbell' }] })).toBe(true);
    expect(bad({ drums: [{ row: 0, drum: 'kick', level: 4 }] })).toBe(true);
    expect(bad({ drums: [{ row: 0, drum: 'kick', level: 2 }, { row: 4, drum: 'snare' }] })).toBe(false);
    // Slice 4: every drum of the four kits may be named.
    expect(bad({ drums: ['rim', 'openHat', 'clap', 'ride', 'highTom', 'lowTom', 'noiseSnare', 'zapTom', 'riser', 'metal'].map((drum, row) => ({ row, drum })) })).toBe(false);
    // The Lo-fi kit's Vinyl crackle (8 December 2026).
    expect(bad({ drums: [{ row: 0, drum: 'crackle' }] })).toBe(false);
  });

  it('the kit chosen for the Drums is kept on the song, by name until it is saved, then as its own copy (slice 4, Change kit; a song holds what it uses)', () => {
    const s = songWith({ drums: [{ row: 0, drum: 'kick' }] });
    s.partSounds = { drums: 'chip' };
    expect(core.validateSong(s)).toEqual({ ok: true, errors: [] });
    const again = core.readProject(core.writeProject(s).text);
    expect(core.partSoundsOf(again.song)).toEqual({ drums: core.kitCopy(App.presets.kits.chip) });
    expect(core.kitOf(again.song).drums).toEqual(App.presets.kits.chip.drums);
    const bad = (v) => { const t = songWith({}); t.partSounds = v; return !core.validateSong(t).ok; };
    expect(bad({ drums: 7 })).toBe(true);
    expect(bad({ drums: '' })).toBe(true);
    expect(bad({ flute: 'rock' })).toBe(true);
    expect(bad([])).toBe(true);
    // A kit this version does not have plays as the default kit, the re-voiced Rock kit.
    const unknown = songWith({ drums: [{ row: 0, drum: 'kick' }] });
    unknown.partSounds = { drums: 'later-kit' };
    expect(core.kitOf(unknown).id).toBe('rockKit');
  });

  it('a block with no part notes is played from its cells, exactly as before', () => {
    const s = core.createSong({ rows: 8 });
    s.patterns[0].channels['1A'][0] = { note: 60, sample: 0 };
    const before = core.sequenceSong(s).frames.map((f) => Array.from(f));
    s.patterns[0].parts = { tune: [] };
    expect(core.hasPartNotes(s.patterns[0])).toBe(false);
    expect(core.sequenceSong(s).frames.map((f) => Array.from(f))).toEqual(before);
  });
});

describe('the planner\'s input from a block, and the frames heard (rule 6)', () => {
  it('steps become frames at the song\'s speed; notes on one step of the Chords make one chord', () => {
    const s = songWith({
      tune: [{ row: 2, length: 4, note: 72, loudness: 10 }],
      chords: [{ row: 0, length: 8, note: 57 }, { row: 0, length: 6, note: 60 }, { row: 0, length: 8, note: 64 }, { row: 8, length: 4, note: 62 }],
      bass: [{ row: 0, length: 16, note: 45 }],
      drums: [{ row: 0, drum: 'kick' }, { row: 4, drum: 'snare' }],
    });
    const input = core.blockPlan(s, 0, 6);
    expect(input.machine).toBe('ZX128');
    expect(input.length).toBe(32 * 6);
    expect(input.parts.tune.notes).toEqual([{ note: 72, on: 12, off: 36, loudness: 10 }]);
    expect(input.parts.chords.chords).toEqual([{ notes: [57, 60, 64], on: 0, off: 48 }, { notes: [62], on: 48, off: 72 }]);
    expect(input.parts.bass.notes).toEqual([{ note: 45, on: 0, off: 96 }]);
    // A hit with no level is a normal hit (slice 4: the grid's three levels
    // are heard); a strong hit plays at full and carries no loudness.
    expect(input.parts.drums.hits).toEqual([{ drum: 'kick', on: 0, loudness: core.HIT_LOUDNESS[2] }, { drum: 'snare', on: 24, loudness: core.HIT_LOUDNESS[2] }]);
    // The song's kit, the Rock kit until another is chosen, every drum of it.
    expect(Object.keys(input.parts.drums.kit).sort()).toEqual(['clap', 'crash', 'hat', 'highTom', 'kick', 'lowTom', 'openHat', 'ride', 'rim', 'snare']);
    // Each part has its default sound: chip library sounds since the re-voice (6 December 2026),
    // the Tune's moved to the near twin kept in its place (6 December 2026).
    expect(input.parts.tune.sound.volume).toBe('|BBBBBBBB');
    expect(input.parts.bass.sound.volume).toBe('EEDCCCBAA9988|7');
    expect(input.parts.chords.sound.volume).toBe('9ABBCCCDDDCCCCCBBBAA99998888888899999999888888889|9');
  });

  it('a Pentagon song plans for the Pentagon; the song\'s own switches go to the planner', () => {
    const s = songWith({ tune: [{ row: 0, length: 4, note: 72 }] });
    s.target.machine = 'PENTAGON';
    s.planner = { ways: { hopMidNote: false } };
    const input = core.blockPlan(s, 0, 6);
    expect(input.machine).toBe('PENTAGON');
    expect(input.ways).toEqual({ hopMidNote: false });
  });

  it('the sequencer plays a block with part notes from the planner, frame for frame', () => {
    const s = songWith({
      tune: [{ row: 0, length: 4, note: 72 }, { row: 8, length: 4, note: 74 }],
      chords: [{ row: 0, length: 16, note: 57 }, { row: 0, length: 16, note: 60 }],
      bass: [{ row: 0, length: 16, note: 45 }],
      drums: [{ row: 0, drum: 'kick' }, { row: 4, drum: 'hat' }],
    }, { rows: 16 });
    const planned = App.allocator.plan(core.blockPlan(s, 0, 6)).frames;
    const played = core.sequenceSong(s);
    expect(played.frames.length).toBe(16 * 6);
    expect(played.frames.map((f) => Array.from(f))).toEqual(planned.map((f) => Array.from(f)));
    // Rows still say where the music is, for Where and the playhead.
    expect(played.rows[4]).toEqual({ frame: 24, position: 0, pattern: 0, row: 4 });
  });

  it('a parts block and a cells block play one after the other', () => {
    const s = songWith({ tune: [{ row: 0, length: 4, note: 72 }] }, { rows: 8 });
    s.patterns.push({ rows: 8, channels: App.core.songChips.cellsFrom([Array(8).fill(null), Array(8).fill(null), Array(8).fill(null)]) });
    s.patterns[1].channels['1A'][0] = { note: 60, sample: 0 };
    s.positions = [0, 1];
    const played = core.sequenceSong(s);
    expect(played.frames.length).toBe(16 * 6);
    expect(played.rows[8]).toEqual({ frame: 48, position: 1, pattern: 1, row: 0 });
    const planned = App.allocator.plan(core.blockPlan(s, 0, 6)).frames;
    expect(played.frames.slice(0, 48).map((f) => Array.from(f))).toEqual(planned.map((f) => Array.from(f)));
  });
});

describe('movement and loudness on a note (help text D.2, N.3)', () => {
  const one = (extra) => {
    const s = songWith({ tune: [Object.assign({ row: 0, length: 8, note: 69 }, extra)] }, { rows: 8 });
    return core.sequenceSong(s).frames;
  };
  const level = (f) => f[8] & 15;
  const tone = (f) => f[0] | (f[1] << 8);

  it('loudness scales the note', () => {
    const loud = one({});
    const soft = one({ loudness: 8 });
    expect(level(soft[10])).toBeLessThan(level(loud[10]));
  });

  it('Fade out: the note gets quieter until it stops', () => {
    const f = one({ moves: { fadeOut: true } });
    const plain = one({});
    expect(level(f[40])).toBeLessThan(level(plain[40]));
    expect(level(f[46]) <= level(f[30])).toBe(true);
  });

  it('Slide in: the note starts below its pitch and reaches it', () => {
    const f = one({ moves: { slideIn: true } });
    const plain = one({});
    expect(tone(f[0])).toBeGreaterThan(tone(plain[0])); // a lower note has a larger period
    expect(tone(f[12])).toBe(tone(plain[12]));
  });

  it('Vibrato: the pitch wobbles where the plain note is steady', () => {
    const s = songWith({ bass: [{ row: 0, length: 8, note: 45 }] }, { rows: 8 });
    const plain = core.sequenceSong(s).frames;
    s.patterns[0].parts.bass[0].moves = { vibrato: true };
    const wobbly = core.sequenceSong(s).frames;
    const periods = (fr) => new Set(fr.slice(10, 40).map((x) => x[4] | (x[5] << 8)));
    expect(periods(plain).size).toBe(1);
    expect(periods(wobbly).size).toBeGreaterThan(1);
  });
});

describe('Echo on a note (simple-mode.md 2.1, help id simple.move.echo)', () => {
  it('Echo is a movement a note may carry, and a saved song keeps it', () => {
    expect(core.PART_MOVES).toContain('echo');
    const s = songWith({ tune: [{ row: 0, length: 4, note: 69, moves: { echo: true } }] });
    expect(core.validateSong(s)).toEqual({ ok: true, errors: [] });
    expect(core.readProject(core.writeProject(s).text).song.patterns[0].parts.tune[0].moves).toEqual({ echo: true });
  });

  it('the planner is given a quieter copy of the note a little later, in the Echo part', () => {
    const s = songWith({ tune: [{ row: 0, length: 4, note: 69, moves: { echo: true } }, { row: 8, length: 2, note: 72 }] });
    const input = core.blockPlan(s, 0, 6);
    expect(input.parts.tune.notes.length).toBe(2);
    const echo = input.parts.echo.notes;
    expect(echo.length).toBe(1);
    expect(echo[0].note).toBe(69);
    expect(echo[0].on).toBe(core.ECHO_STEPS * 6);
    expect(echo[0].off - echo[0].on).toBe(4 * 6);
    expect(echo[0].loudness).toBeLessThan(15);
    // The copy plays in the sound of the part the note is on.
    expect(input.parts.echo.sound).toEqual(input.parts.tune.sound);
  });

  it('a note with no Echo gives no Echo part; a copy that would start past the block is left out; a note halves its own loudness', () => {
    const none = core.blockPlan(songWith({ tune: [{ row: 0, length: 4, note: 69 }] }), 0, 6);
    expect(none.parts.echo).toBe(undefined);
    const late = core.blockPlan(songWith({ tune: [{ row: 31, length: 1, note: 69, moves: { echo: true } }] }), 0, 6);
    expect(late.parts.echo).toBe(undefined);
    const edge = core.blockPlan(songWith({ bass: [{ row: 28, length: 4, note: 45, loudness: 10, moves: { echo: true } }] }), 0, 6);
    expect(edge.parts.echo.notes[0].loudness).toBe(5);
    expect(edge.parts.echo.notes[0].off).toBe(32 * 6);
  });

  it('a Chords note with Echo echoes the top note of its chord', () => {
    const s = songWith({ chords: [{ row: 0, length: 8, note: 57, moves: { echo: true } }, { row: 0, length: 8, note: 64 }] });
    expect(core.blockPlan(s, 0, 6).parts.echo.notes[0].note).toBe(64);
  });

  it('the music plays with the Echo in it, from the same frames the planner gives (rule 6)', () => {
    const s = songWith({ tune: [{ row: 0, length: 2, note: 69, moves: { echo: true } }] }, { rows: 16 });
    const plain = songWith({ tune: [{ row: 0, length: 2, note: 69 }] }, { rows: 16 });
    const frames = (x) => core.sequenceSong(x).frames.map((f) => Array.from(f));
    expect(frames(s)).not.toEqual(frames(plain));
    expect(frames(s)).toEqual(App.allocator.plan(core.blockPlan(s, 0, 6)).frames.map((f) => Array.from(f)));
    // Something sounds after the note has ended: the echo, 2 steps in.
    const level = (f) => Math.max(f[8] & 15, f[9] & 15, f[10] & 15);
    const heard = frames(s).slice(2 * 6, 4 * 6).some((f) => level(f) > 0);
    expect(heard).toBe(true);
  });
});

describe('scale lock and the key (simple-mode.md 4.1)', () => {
  it('the notes of a key, from its home note', () => {
    expect(core.scaleOf({ fifths: 0, mode: 'major' })).toEqual([0, 2, 4, 5, 7, 9, 11]);
    expect(core.scaleOf({ fifths: 0, mode: 'minor' })).toEqual([9, 11, 0, 2, 4, 5, 7]);
    expect(core.scaleOf({ fifths: 2, mode: 'major' })).toEqual([2, 4, 6, 7, 9, 11, 1]);
    expect(core.homeOf({ fifths: -3, mode: 'minor' })).toBe(0);
  });

  it('a note in the key, and the nearest one that is (lower on a tie)', () => {
    const c = { fifths: 0, mode: 'major' };
    expect(core.inKey(61, c)).toBe(false);
    expect(core.inKey(60, c)).toBe(true);
    expect(core.nearestInKey(61, c)).toBe(60);
    expect(core.nearestInKey(66, c)).toBe(65);
    expect(core.nearestInKey(64, c)).toBe(64);
  });

  it('Happy and Sad keep the home note', () => {
    expect(core.keyWithMode({ fifths: 0, mode: 'major' }, 'minor')).toEqual({ fifths: -3, mode: 'minor' });
    expect(core.keyWithMode({ fifths: 0, mode: 'minor' }, 'major')).toEqual({ fifths: 3, mode: 'major' });
    expect(core.homeOf(core.keyWithMode({ fifths: -6, mode: 'major' }, 'minor'))).toBe(core.homeOf({ fifths: -6, mode: 'major' }));
    for (let f = -7; f <= 7; f++) {
      for (const m of ['major', 'minor']) {
        const k = core.keyWithMode({ fifths: f, mode: m }, m === 'major' ? 'minor' : 'major');
        expect(k.fifths >= -7 && k.fifths <= 7).toBe(true);
      }
    }
  });
});

describe('one plan for each block in a call of sequenceSong (speed review, finding 3)', () => {
  function counted(fn) {
    const real = App.allocator.plan;
    let runs = 0;
    App.allocator.plan = (input) => { runs++; return real(input); };
    try { fn(); } finally { App.allocator.plan = real; }
    return runs;
  }
  function twoBlocks() {
    const s = core.createSong({ rows: 16 });
    s.speed = 4;
    s.patterns.push(JSON.parse(JSON.stringify(s.patterns[0])));
    s.patterns[0].parts = { tune: [{ row: 0, length: 8, note: 72 }], bass: [{ row: 0, length: 16, note: 45 }], drums: [{ row: 4, drum: 'snare' }] };
    s.patterns[1].parts = { tune: [{ row: 0, length: 4, note: 76 }], chords: [{ row: 0, length: 16, note: 60 }, { row: 0, length: 16, note: 64 }], drums: [{ row: 0, drum: 'kick' }, { row: 15, drum: 'crash' }] };
    s.positions = [0, 1, 0, 1, 1, 0];
    s.loopPosition = 2;
    return s;
  }
  // The frames heard, worked out block by block with the planner itself.
  function byHand(s, listen) {
    const out = [];
    let pace = core.songPace(s);
    s.positions.forEach((p) => {
      out.push(...core.planBlockFull(s, p, pace, listen).frames.slice(0, core.rowStarts(s, p, pace)[s.patterns[p].rows]).map((f) => Array.from(f)));
      pace = core.blockPace(s, p, pace).end;
    });
    return out;
  }
  const firstPass = (r) => (r.loop.carried ? r.frames.slice(0, r.loopFrame) : r.frames).map((f) => Array.from(f));

  it('a block played many times, and again from the loop, is planned once', () => {
    const s = twoBlocks();
    let played;
    expect(counted(() => { played = core.sequenceSong(s); })).toBe(2);
    expect(firstPass(played)).toEqual(byHand(s));
  });

  it('the same block entered at another point of a tempo\'s run of speeds is planned for each, and heard as the planner gives it', () => {
    const s = twoBlocks();
    // A true tempo from the first block's second step on: 140 beats a
    // minute on a 128K is a run of eight speeds (5 and 6), so that block
    // ends seven speeds into it and the blocks after start there. The
    // first block is entered at the song's speed once and inside the run
    // after that; the second always inside the run: three plans.
    s.patterns[0].channels['1A'][1] = { effects: [{ type: 'speed', frames: 5, bpm: 140 }] };
    expect(core.tempoSpeeds(s, 140).length).toBe(8);
    let played;
    expect(counted(() => { played = core.sequenceSong(s); })).toBe(3);
    expect(firstPass(played)).toEqual(byHand(s));
  });

  it('mute and solo are planned with the call\'s own listen, and a later call with another listen is not given the first one\'s plan', () => {
    const s = twoBlocks();
    const solo = { mute: [], solo: ['drums'] };
    const alone = core.sequenceSong(s, { listen: solo });
    expect(firstPass(alone)).toEqual(byHand(s, solo));
    const all = core.sequenceSong(s);
    expect(firstPass(all)).toEqual(byHand(s));
    expect(firstPass(all)).not.toEqual(firstPass(alone));
  });
});
