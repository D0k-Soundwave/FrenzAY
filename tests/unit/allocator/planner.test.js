// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: VCH-001, VCH-002, VCH-003, VCH-007, VCH-010. The whole-song planner:
// four parts (Tune, Chords, Bass, Drums) and an optional Echo on one chip's
// three channels, by the ways, order and rules of
// docs/design/planner-rules.md sections 1 to 4 (approved by D0k on
// 24 November 2026 from his listening marks). The method is ADR-0014.
//
// The listening pieces D0k marked were written by hand, frame by frame, by
// scripts/make-four-parts-pieces.js. Given the same song, with its switches
// set to the ways each piece used, the planner must make the same frames.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/allocator/planner.js');
const tool = require('../../../scripts/make-four-parts-pieces.js');
const { rng } = require('../../helpers/frames.js');

const { plan, WAYS, waysFor } = App.allocator;
const core = App.core;

const pieces = tool.buildPieces();
const piece = (id) => pieces.find((p) => p.id === id).chips[0];
const M = tool.material;
const S = M.sounds;
const FRAMES = tool.FRAMES;
const STEP = tool.STEP;

const ENV = 0x10;
const toneOn = (r, c) => (r[7] & (1 << c)) === 0;
const noiseOn = (r, c) => (r[7] & (8 << c)) === 0;
const period = (r, c) => r[2 * c] | (r[2 * c + 1] << 8);

// The Rock kit of docs/design/presets/real-instruments.md, frame by frame,
// as the listening pieces play it: level, tone in Hz (null: tone off) and
// noise period (null: no noise).
const hexLevels = (t) => t.split('').map((c) => parseInt(c, 16));
const ROCK = {
  kick: { role: 'kick', frames: hexLevels('FFDB852').map((level, age) => ({ level, hz: 180 * Math.pow(50 / 180, Math.min(age, 4) / 4), noise: age === 0 ? 12 : null })) },
  snare: { role: 'snare', frames: hexLevels('FEDB97531').map((level, age) => ({ level, hz: age === 0 ? 200 : age === 1 ? 150 : null, noise: 7 })) },
  hat: { role: 'hat', frames: hexLevels('C61').map((level) => ({ level, hz: null, noise: 1 })) },
};

// The listening pieces' song as the planner's input.
const notesOf = (list) => list.map((n) => ({ note: n.midi, on: n.on, off: n.off }));
function song(o) {
  const opts = o || {};
  const drums = opts.drums || ['kick', 'snare', 'hat'];
  const parts = {
    tune: { sound: opts.flute || S.FLUTE, loudness: M.LOUD.tune, notes: notesOf(M.tuneNotes()) },
    chords: { sound: S.EPIANO, loudness: M.LOUD.chords, speed: 1, chords: M.chordNotes().map((c) => ({ notes: c.chord, on: c.on, off: c.off })) },
    bass: { sound: opts.bass || S.BASS, loudness: M.LOUD.bass, notes: notesOf(M.bassNotes()) },
  };
  if (drums.length) {
    const hits = [];
    for (const k of drums) for (const h of M.hits(k)) hits.push({ drum: h.drum, on: h.on });
    parts.drums = { kit: ROCK, hits };
  }
  if (opts.echo) parts.echo = { sound: opts.echo, loudness: M.LOUD.echo, notes: notesOf(M.echoNotes()) };
  return { machine: 'ZX128', length: FRAMES, parts, ways: opts.ways || {} };
}
// The two ways no listening piece used together with the drums.
const OFF12 = { sharedChordNotes: false, doubledNotes: false };
const SECTION2 = ['sharedChordNotes', 'doubledNotes', 'drumsAttackOnly', 'echoInTails', 'echoInGaps', 'echoInTuneRests', 'hopMidNote'];
// The counter line's way added on 10 December 2026 (the list ended at 'cleanBuzzShare').
const SECTION4 = ['hissOnBass', 'drumsOnBass', 'swapEveryFrame', 'chordCarriesOn', 'buzzRestart', 'buzzSweep', 'buzzBeating', 'acid', 'buzzVoice', 'cleanBuzzShare', 'counterInGaps'];

// What became of each Echo note (the noise it lost is listed apart).
const echoDecisions = (r) => r.report.decisions.filter((d) => d.part === 'echo' && d.what !== 'lost-noise' && d.what !== 'no-hiss');

describe('the chip clock (CNV-001)', () => {
  it('a song\'s own chip clock, where given, sets every note\'s and drum\'s period; absent, the machine\'s', () => {
    const input = (clock) => ({
      machine: 'ZX128', length: 12, clock,
      parts: { tune: { sound: { volume: 'F' }, notes: [{ note: 69, on: 0, off: 10 }] }, drums: { kit: ROCK, hits: [{ drum: 'kick', on: 0 }] } }
    });
    const mine = plan(input(2000000)).frames;
    const machine = plan(input(undefined)).frames;
    expect(plan(input(core.CLOCKS.ZX128)).frames).toEqual(machine);
    // The tune's A4 is 440 Hz at either clock.
    const tuneAt = (frames, clock) => frames.map((r) => [0, 1, 2].filter((c) => toneOn(r, c) && r[8 + c]).map((c) => clock / (16 * period(r, c))));
    for (const [frames, clock] of [[mine, 2000000], [machine, core.CLOCKS.ZX128]]) {
      const heard = tuneAt(frames, clock)[5];
      expect(heard.some((hz) => Math.abs(1200 * Math.log2(hz / 440)) < 5), String(clock)).toBe(true);
    }
    expect(() => plan(input(0))).toThrow();
    expect(() => plan(input(1773400.5))).toThrow();
  });
});

describe('the ways and their switches (planner-rules.md sections 2, 4 and 6)', () => {
  it('section 2\'s seven ways, in their order, are on; section 4\'s are off', () => {
    expect(WAYS.filter((w) => w.on).map((w) => w.id)).toEqual(SECTION2);
    expect(WAYS.filter((w) => !w.on).map((w) => w.id).sort()).toEqual(SECTION4.slice().sort());
    expect(WAYS).toEqual(core.PLANNER_WAYS);
  });

  it('a song carries only the switches it changes; the rest are the defaults', () => {
    const s = core.createSong();
    const all = waysFor(s);
    for (const w of WAYS) expect(all[w.id]).toBe(w.on);
    s.planner = { ways: { hopMidNote: false, hissOnBass: true } };
    expect(core.validateSong(s).ok).toBe(true);
    const some = waysFor(s);
    expect(some.hopMidNote).toBe(false);
    expect(some.hissOnBass).toBe(true);
    expect(some.sharedChordNotes).toBe(true);
  });

  it('the switches are saved in the project file and read back', () => {
    const s = core.createSong({ title: 'Switches' });
    s.planner = { ways: { echoInGaps: false, chordCarriesOn: true } };
    const saved = core.writeProject(s);
    expect(saved.ok).toBe(true);
    const back = core.readProject(saved.text);
    expect(back.ok).toBe(true);
    expect(back.song.planner).toEqual({ ways: { echoInGaps: false, chordCarriesOn: true } });
  });

  it('a song with a way that does not exist, or a switch that is not true or false, is not valid', () => {
    const s = core.createSong();
    s.planner = { ways: { fastSharing: true } };
    expect(core.validateSong(s).errors).toEqual(['planner.ways.fastSharing: there is no such way']);
    s.planner = { ways: { hopMidNote: 'no' } };
    expect(core.validateSong(s).errors).toEqual(['planner.ways.hopMidNote: must be true or false']);
    s.planner = { ways: [] };
    expect(core.validateSong(s).errors).toEqual(['planner.ways: must be an object']);
    s.planner = { ways: {}, parts: 1 };
    expect(core.validateSong(s).errors).toEqual(['planner: unknown field parts']);
    expect(() => plan(song({ ways: { fastSharing: true } }))).toThrow();
  });

  it('a hit may carry its own loudness (the drum grid\'s levels): 0 to 15, scaling the drum; 15 or none is the drum as written', () => {
    const one = (extra) => ({ machine: 'ZX128', length: 12, parts: { drums: { kit: ROCK, hits: [Object.assign({ drum: 'snare', on: 0 }, extra)] } } });
    const full = plan(one({})).frames;
    expect(plan(one({ loudness: 15 })).frames).toEqual(full);
    const soft = plan(one({ loudness: 8 })).frames;
    const lvl = (frames) => frames.map((f) => Math.max(f[8], f[9], f[10]));
    expect(lvl(soft)[0] < lvl(full)[0]).toBe(true);
    expect(lvl(soft)[0] > 0).toBe(true);
    expect(() => plan(one({ loudness: 16 }))).toThrow();
    expect(() => plan(one({ loudness: 'loud' }))).toThrow();
  });
});

// Whole-note hiss (D0k, 8 December 2026): the pieces were made with the
// hiss shared frame by frame, so a Flute whose two-frame breath lost its
// first frame kept its second. The planner now decides the hiss once a note:
// its frames are the piece's, except that each note it names as playing
// without hiss ('no-hiss') has the noise off on its own channel from its
// start until the part's next note (the noise period, unheard on a frame
// with no noise on, may stay as it was).
function differencesFromPiece(r, s, want) {
  const out = [];
  const hissless = r.report.decisions.filter((d) => d.what === 'no-hiss').map((d) => {
    const list = d.part === 'chords' ? s.parts.chords.chords : s.parts[d.part].notes;
    const on = list[d.note].on;
    const next = list.map((n) => n.on).filter((x) => x > on).sort((x, y) => x - y)[0];
    return { part: d.part, from: on, to: next === undefined ? want.length : next };
  });
  const cut = (f, c) => hissless.some((h) => r.lanes[f][c] === h.part && f >= h.from && f < h.to);
  if (r.frames.length !== want.length) out.push({ frames: r.frames.length, piece: want.length });
  for (let f = 0; f < want.length; f++) {
    const got = r.frames[f];
    const w = want[f];
    for (let i = 0; i < 14; i++) {
      if (got[i] === w[i]) continue;
      if (i === 6 && [0, 1, 2].every((c) => !noiseOn(got, c))) continue;
      if (i === 7 && (got[7] & 7) === (w[7] & 7) && [0, 1, 2].every((c) => noiseOn(got, c) === noiseOn(w, c) || (!noiseOn(got, c) && cut(f, c)))) continue;
      out.push({ frame: f, reg: i, got: got[i], piece: w[i] });
    }
  }
  return { differences: out.slice(0, 5), hissless: hissless.length };
}

describe('the pieces D0k marked, frame for frame', () => {
  it('10c (the kept ways): the planner makes the listening tool\'s frames with the two ways 10c did not use switched off', () => {
    const r = plan(song({ flute: S.FLUTE_NEW, bass: S.BASS_NEW, ways: OFF12 }));
    expect(r.frames).toEqual(piece('10c'));
  });

  const cases = [
    ['12', 'every drum taking turns, attack only', {}],
    ['02', 'every drum taking turns, whole drums (attack only switched off)', { ways: { drumsAttackOnly: false } }],
    ['02b', 'the Kick and the Snare taking turns, whole drums', { drums: ['kick', 'snare'], ways: { drumsAttackOnly: false } }],
    ['01', 'three parts, no drums', { drums: [] }],
    ['10e', 'the chord carrying on after each drum (section 4, switched on)', { flute: S.FLUTE_NEW, bass: S.BASS_NEW, ways: { chordCarriesOn: true } }],
    ['10', 'hi-hats as hiss on top of the Bass (section 4, switched on)', { ways: { drumsAttackOnly: false, hissOnBass: true } }],
    ['10b', 'the Kick and the Snare on the Bass channel (section 4, switched on)', { ways: { drumsOnBass: true } }],
    ['04a', 'the buzz voice under the chords (section 4, switched on)', { ways: { buzzVoice: true } }],
    ['07', 'the Echo and the Chords swapping every frame (section 4, switched on)', { drums: [], echo: S.FLUTE,
      ways: { echoInTails: false, echoInGaps: false, echoInTuneRests: false, hopMidNote: false, swapEveryFrame: true } }],
  ];
  for (const [id, what, o] of cases) {
    it(id + ': ' + what + ', each note whole in its hiss', () => {
      const s = song({ ...o, ways: { ...OFF12, ...(o.ways || {}) } });
      const r = plan(s);
      expect(differencesFromPiece(r, s, piece(id)).differences).toEqual([]);
    });
  }

  it('13: shared chord notes, the default, with no drums, each note whole in its hiss', () => {
    const s = song({ drums: [] });
    expect(differencesFromPiece(plan(s), s, piece('13')).differences).toEqual([]);
  });

  it('the pieces whose Flute lost part of its breath now play those notes without it, and only those', () => {
    // 01 has no drums: the Bass's pick takes the first frame of a breath it
    // starts with. 12 has the drums as well.
    for (const id of ['01', '12']) {
      const o = cases.find((c) => c[0] === id)[2];
      const s = song({ ...o, ways: { ...OFF12, ...(o.ways || {}) } });
      const r = plan(s);
      expect(differencesFromPiece(r, s, piece(id)).hissless, id).toBeGreaterThan(0);
      expect(r.report.decisions.some((x) => x.what === 'no-hiss' && x.part === 'tune'), id).toBe(true);
    }
  });
});

describe('section 1: where each part goes', () => {
  const r = plan(song({ flute: S.FLUTE_NEW, bass: S.BASS_NEW }));
  const ten = piece('10c');

  it('with every default way on, the Tune and the Bass are 10c\'s frame for frame; only the Chords change', () => {
    for (let f = 0; f < FRAMES; f++) {
      expect([period(r.frames[f], 0), r.frames[f][8]]).toEqual([period(ten[f], 0), ten[f][8]]);
      expect([period(r.frames[f], 2), r.frames[f][10]]).toEqual([period(ten[f], 2), ten[f][10]]);
    }
  });

  it('the Drums take turns only with the Chords channel, and play as in 10c', () => {
    for (let f = 0; f < FRAMES; f++) {
      expect(['tune', null].includes(r.lanes[f][0])).toBe(true);
      expect(['chords', 'drums', null].includes(r.lanes[f][1])).toBe(true);
      expect(['bass', null].includes(r.lanes[f][2])).toBe(true);
      if (r.lanes[f][1] === 'drums') expect(r.frames[f][9]).toBe(ten[f][9]);
    }
    expect(r.lanes.filter((l) => l[1] === 'drums').length).toBe(2 * 64);    // 8 bars x 8 hits, 2 frames each
  });

  it('shared chord notes: the chord never plays a note the Tune or the Bass is holding', () => {
    // Bar 1, steps 0 to 2: the Tune holds A4 and the Bass A2, so the Am chord
    // (A3 C4 E4) plays C4 and E4 only, after the Kick's 2 frames (before the
    // Electric piano's vibrato starts, on its frame 6).
    const heard = new Set(r.frames.slice(2, 8).map((x) => period(x, 1)));
    expect([...heard].sort()).toEqual([336, 424]);
    const shared = r.report.decisions.filter((d) => d.what === 'shared');
    expect(shared.length).toBeGreaterThan(0);
    expect(shared[0]).toEqual({ part: 'chords', what: 'shared', way: 'sharedChordNotes', chord: 0, note: 57, with: 'tune', frames: [0, 23] });
    expect(r.report.waysUsed.includes('sharedChordNotes')).toBe(true);
  });
});

describe('section 2: the ways', () => {
  it('drums keep their first 2 frames where a chord is held, and the chord starts its note again from its attack', () => {
    const r = plan(song({ ways: OFF12 }));
    // The hi-hat on step 2 of bar 1: 2 frames of noise alone on B, then the chord at its attack.
    const at = 2 * STEP;
    expect([0, 1].map((k) => r.lanes[at + k][1])).toEqual(['drums', 'drums']);
    expect(r.lanes[at + 2][1]).toBe('chords');
    expect(r.frames[at + 2][9]).toBe(10);       // Electric piano level F at loudness 10
    const cut = r.report.decisions.filter((d) => d.what === 'drum-cut');
    expect(cut.length).toBe(64);
    expect(cut[0]).toEqual({ part: 'drums', what: 'drum-cut', way: 'drumsAttackOnly', hit: 0, drum: 'kick', kept: 2, of: 7, at: 0 });
    const turns = r.report.decisions.filter((d) => d.what === 'turn');
    expect(turns.length).toBe(64);
    expect(turns[0]).toEqual({ part: 'chords', what: 'turn', hit: 0, frames: [0, 1], restart: 2 });
  });

  it('a drum where no chord is held plays its whole sound: nothing needs the room', () => {
    const s = song({ drums: ['snare'], ways: OFF12 });
    // The chords stop after step 2 of bar 1; the Snare on step 4 has the channel to itself.
    s.parts.chords.chords = [{ notes: [57, 60, 64], on: 0, off: 2 * STEP }];
    const r = plan(s);
    const snare = 4 * STEP;
    expect(r.lanes.slice(snare, snare + 9).every((l) => l[1] === 'drums')).toBe(true);
    expect(r.frames.slice(snare, snare + 9).map((x) => x[9])).toEqual(hexLevels('FEDB97531'));
    expect(r.report.decisions.some((d) => d.what === 'drum-cut' && d.at === snare)).toBe(false);
  });

  it('doubled notes merged: a chord note doubled at the octave inside the chord is played once', () => {
    const s = song({ drums: [], ways: { sharedChordNotes: false } });
    s.parts.chords.chords = [{ notes: [48, 60, 64], on: 0, off: 4 * STEP }];   // C3, C4, E4
    const r = plan(s);
    const heard = new Set(r.frames.slice(0, 6).map((x) => period(x, 1)));
    expect(heard.size).toBe(2);
    expect(r.report.decisions.filter((d) => d.what === 'merged')).toEqual([
      { part: 'chords', what: 'merged', way: 'doubledNotes', chord: 0, note: 60, with: 'chords' },
    ]);
    // Switched off, all three are played.
    const all = plan({ ...s, ways: { sharedChordNotes: false, doubledNotes: false } });
    expect(new Set(all.frames.slice(0, 6).map((x) => period(x, 1))).size).toBe(3);
  });

  it('doubled notes merged: an Echo note the Tune holds for its whole length is played once, by the Tune', () => {
    const s = small();
    s.parts.tune.notes = [{ note: 69, on: 0, off: 60 }];
    s.parts.echo.notes = [{ note: 57, on: 10, off: 20 }];         // A3 under the Tune's A4
    const r = plan(s);
    expect(echoDecisions(r)).toEqual([{ part: 'echo', what: 'merged', way: 'doubledNotes', note: 0, with: 'tune' }]);
    expect(r.lanes.some((l) => l.includes('echo'))).toBe(false);
  });

  it('the Echo goes into a faded tail first (the Tune\'s, then the Chords\'), then a gap, then the Tune\'s own rests', () => {
    // Bass silent from 0 (a gap on C), Chords held at 4 (a faded tail on B):
    // the tail comes first.
    const s = small();
    s.parts.tune.notes = [{ note: 69, on: 0, off: 60 }];
    s.parts.chords.sound = { volume: '|4', fade: 0 };
    s.parts.bass.notes = [];
    let r = plan(s);
    expect(echoDecisions(r)[0]).toEqual({ part: 'echo', what: 'placed', way: 'echoInTails', note: 0, channel: 1, start: 10, late: 0, cut: 0, heard: 10 });
    // Tails switched off: the gap on C.
    r = plan({ ...s, ways: { echoInTails: false } });
    expect(echoDecisions(r)[0]).toMatchObject({ what: 'placed', way: 'echoInGaps', channel: 2, start: 10 });
    // No tail and no gap: the Tune's own rest, where its note has ended but its fade is still loud.
    const t = small();
    t.parts.tune.notes = [{ note: 69, on: 0, off: 10 }, { note: 71, on: 40, off: 60 }];
    t.parts.tune.sound = { volume: '|F', fade: 3 };
    r = plan(t);
    expect(echoDecisions(r)[0]).toMatchObject({ what: 'placed', way: 'echoInTuneRests', channel: 0, start: 10 });
  });

  it('an Echo note may start up to 6 frames late to find room, never more', () => {
    for (const [free, placed] of [[13, true], [16, true], [17, false]]) {
      const s = small();
      s.parts.tune.notes = [{ note: 69, on: 0, off: 60 }];
      s.parts.bass.notes = [{ note: 45, on: 0, off: free }];       // C is free from `free`
      s.parts.echo.notes = [{ note: 76, on: 10, off: 40 }];
      const d = echoDecisions(plan(s))[0];
      if (placed) expect(d).toMatchObject({ what: 'moved', channel: 2, start: free, late: free - 10 });
      else expect(d).toMatchObject({ what: 'left-out', why: 'no-room' });
    }
  });

  it('a hop mid-note is the last resort: once, and only when nothing else keeps half the note', () => {
    // A is free 5 to 17 (13 frames, under half of 30); C is free only from
    // 14, too late to start in. Starting on A and hopping to C at 18 keeps it all.
    const s = hopSong();
    let r = plan(s);
    expect(echoDecisions(r)[0]).toEqual({ part: 'echo', what: 'hopped', way: 'hopMidNote', note: 0, channel: 0, start: 5, late: 0, cut: 0, heard: 30, hop: { at: 18, channel: 2 } });
    for (let f = 5; f < 18; f++) expect(r.lanes[f][0]).toBe('echo');
    for (let f = 18; f < 35; f++) expect(r.lanes[f][2]).toBe('echo');
    // Switched off, the note is left out: 13 frames on A is under half.
    r = plan({ ...s, ways: { hopMidNote: false } });
    expect(echoDecisions(r)[0]).toEqual({ part: 'echo', what: 'left-out', note: 0, why: 'too-short', heard: 13 });
    // Never twice: C is needed again at 25 and A is free again then, but the note does not hop back.
    const t = hopSong();
    t.parts.tune.notes = [{ note: 69, on: 18, off: 24 }];
    t.parts.bass.notes = [{ note: 45, on: 0, off: 14 }, { note: 45, on: 25, off: 60 }];
    r = plan(t);
    expect(echoDecisions(r)[0]).toMatchObject({ what: 'hopped', heard: 20, cut: 10, hop: { at: 18, channel: 2 } });
    for (let f = 25; f < 60; f++) expect(r.lanes[f].includes('echo')).toBe(false);
  });
});

describe('section 2: the one noise generator, frame by frame', () => {
  it('a drum before the Bass\'s pick before the Flute\'s breath; the losers play without it, and the report says so', () => {
    const r = plan(song({ flute: S.FLUTE_NEW, bass: S.BASS_NEW }));
    // Frame 0: the Kick's click (12), the Bass's pick (6) and the Flute's breath (1).
    expect(r.frames[0][6]).toBe(12);
    expect([noiseOn(r.frames[0], 0), noiseOn(r.frames[0], 1), noiseOn(r.frames[0], 2)]).toEqual([false, true, false]);
    // Whole-note hiss (D0k, 8 December 2026): each loser's note is named,
    // played without its hiss from its start.
    const lost = r.report.decisions.filter((d) => (d.what === 'lost-noise' || d.what === 'no-hiss') && d.frames[0] === 0);
    expect(lost).toEqual([
      { part: 'tune', what: 'no-hiss', note: 0, frames: [0, 23], to: 'drums', cut: 0 },
      { part: 'bass', what: 'no-hiss', note: 0, frames: [0, 17], to: 'drums', cut: 0 },
    ]);
  });

  it('the Snare before a hi-hat; a hi-hat with no tone that loses the noise is silent (10b)', () => {
    const r = plan(song({ ways: { ...OFF12, drumsOnBass: true } }));
    // Step 4: the Snare on C, a hi-hat on B.
    expect(r.frames[24][6]).toBe(7);
    expect(noiseOn(r.frames[24], 2)).toBe(true);
    expect(r.frames[24][9]).toBe(0);
    expect(r.lanes[24][1]).toBe(null);
  });
});

describe('section 3: the rules the planner keeps', () => {
  it('10f\'s Echo: a note cut to less than half its length is left out; every note is listed', () => {
    // 10f's ways: tails on A and B, then gaps; no rests, no hop.
    const ways = { ...OFF12, chordCarriesOn: true, echoInTuneRests: false, hopMidNote: false };
    const r = plan(song({ flute: S.FLUTE_NEW, bass: S.BASS_NEW, echo: S.FLUTE_NEW, ways }));
    const lines = pieces.find((p) => p.id === '10f').notes.filter((n) => /^Echo /.test(n));
    const notes = M.echoNotes();
    expect(lines.length).toBe(notes.length);
    const decisions = echoDecisions(r);
    expect(decisions.map((d) => d.note)).toEqual(notes.map((n, i) => i));
    let shortInTool = 0;
    let leftOut = 0;
    notes.forEach((n, i) => {
      const written = n.off - n.on;
      const late = Number((/moved (\d+) frames later/.exec(lines[i]) || [0, 0])[1]);
      const short = Number((/cut (\d+) frames short/.exec(lines[i]) || [0, 0])[1]);
      const toolHeard = written - late - short;
      const d = decisions[i];
      if (toolHeard * 2 < written) {
        shortInTool++;
        if (d.what === 'left-out') { leftOut++; expect(d.why).toBe('too-short'); } else expect(d.heard * 2 >= written).toBe(true);
      }
    });
    expect(shortInTool).toBeGreaterThan(0);
    expect(leftOut).toBeGreaterThan(0);
    checkEchoHeard(r, notes);
  });

  it('every way of section 4 is never used unless switched on', () => {
    const r = plan(song({ flute: S.FLUTE_NEW, bass: S.BASS_NEW, echo: S.FLUTE_NEW }));
    for (const id of SECTION4) expect(r.report.waysUsed.includes(id)).toBe(false);
    neverSection4(r);
    // Each one switched on is used (the buzz tricks with the buzz voice they change).
    const on = (ways) => plan(song({ flute: S.FLUTE_NEW, bass: S.BASS_NEW, echo: S.FLUTE_NEW, ways }));
    for (const id of ['hissOnBass', 'drumsOnBass', 'chordCarriesOn', 'buzzVoice']) expect(on({ [id]: true }).report.waysUsed.includes(id)).toBe(true);
    expect(on({ echoInTails: false, echoInGaps: false, echoInTuneRests: false, hopMidNote: false, swapEveryFrame: true }).report.waysUsed.includes('swapEveryFrame')).toBe(true);
    for (const id of ['buzzRestart', 'buzzSweep', 'cleanBuzzShare']) {
      expect(on({ [id]: true }).report.waysUsed.includes(id)).toBe(false);
      expect(on({ buzzVoice: true, [id]: true }).report.waysUsed.includes(id)).toBe(true);
    }
    // The tone tricks need the Bass's own tone on its channel, which the buzz voice gives to the Chords.
    for (const id of ['buzzBeating', 'acid']) {
      const x = on({ buzzVoice: true, [id]: true });
      expect(x.report.waysUsed.includes(id)).toBe(false);
      expect(x.report.decisions.filter((d) => d.what === 'not-applied')).toEqual([{ part: 'bass', what: 'not-applied', way: id, why: 'needs-bass-tone' }]);
    }
  });

  it('08b and 08c, switched on with the buzz voice: the shape written every frame; the period swept 12% up and back', () => {
    const restart = plan(song({ ways: { ...OFF12, buzzVoice: true, buzzRestart: true } })).frames;
    expect(restart.slice(0, 3 * STEP).every((x) => x[13] === 8)).toBe(true);
    const sweep = plan(song({ ways: { ...OFF12, buzzVoice: true, buzzSweep: true } })).frames.slice(0, 3 * STEP).map((x) => x[11] | (x[12] << 8));
    expect(sweep[0]).toBe(63);
    expect(Math.max(...sweep)).toBe(71);
  });

  it('the report lists what moved, what was cut short, what was left out, and why', () => {
    const r = plan(song({ flute: S.FLUTE_NEW, bass: S.BASS_NEW, echo: S.FLUTE_NEW }));
    const kinds = new Set(echoDecisions(r).map((d) => d.what));
    for (const k of kinds) expect(['placed', 'moved', 'hopped', 'merged', 'left-out', 'swapped'].includes(k)).toBe(true);
    for (const d of echoDecisions(r)) {
      if (d.what === 'left-out') expect(['no-room', 'too-short', 'no-way-on'].includes(d.why)).toBe(true);
      else if (d.what !== 'merged') expect(d.heard * 2 >= M.echoNotes()[d.note].off - M.echoNotes()[d.note].on).toBe(true);
    }
    expect(r.report.echo.total).toBe(36);
    expect(r.report.echo.placed + r.report.echo.leftOut + r.report.echo.merged).toBe(36);
    expect(r.report.suggestions).toEqual([]);
  });

  it('the Bass does give way when the drums are switched onto its channel, and a note it loses becomes a suggestion', () => {
    const s = small();
    s.parts.bass.notes = [{ note: 45, on: 10, off: 12 }];
    s.parts.drums = { kit: ROCK, hits: [{ drum: 'kick', on: 10 }] };
    s.parts.echo.notes = [];
    const r = plan({ ...s, ways: { drumsOnBass: true } });
    expect(r.report.suggestions).toEqual([{ part: 'bass', note: 0, why: 'not-heard' }]);
    expect(plan(s).report.suggestions).toEqual([]);
  });
});

describe('invariants on random songs, with the section 2 ways switched on and off', () => {
  for (let seed = 1; seed <= 40; seed++) {
    it('seed ' + seed, () => {
      const r0 = rng(seed);
      const s = randomSong(r0);
      // Each seed switches a different set of the section 2 ways off.
      s.ways = {};
      SECTION2.forEach((id, i) => { if (((seed * 37) >> i) & 1) s.ways[id] = false; });
      const r = plan(s);
      const again = plan(s);
      expect(JSON.stringify(r)).toBe(JSON.stringify(again));
      expect(r.frames.length).toBe(s.length);
      expect(r.lanes.length).toBe(s.length);
      for (const x of r.frames) {
        expect(x.length).toBe(14);
        for (const v of x) expect(Number.isInteger(v) && v >= 0 && v <= 255).toBe(true);
        // A channel with neither tone nor noise has no volume left on (a click).
        for (let c = 0; c < 3; c++) if (!toneOn(x, c) && !noiseOn(x, c) && !(x[8 + c] & ENV)) expect(x[8 + c]).toBe(0);
      }
      // Never drop a Tune or Bass note: while one is held, nothing else is on its channel.
      for (const [name, c] of [['tune', 0], ['bass', 2]]) {
        const notes = s.parts[name].notes;
        for (let f = 0; f < s.length; f++) {
          const n = notes.filter((x) => x.on <= f).pop();
          if (n && f < n.off) expect([name, null].includes(r.lanes[f][c]), name + ' at ' + f).toBe(true);
        }
      }
      // Every drum keeps at least its first 2 frames.
      const hitFrames = new Set(s.parts.drums.hits.map((h) => h.on));
      for (const f of hitFrames) for (const k of [0, 1]) if (f + k < s.length) expect(r.lanes[f + k][1], 'drum at ' + (f + k)).toBe('drums');
      neverSection4(r);
      // Only ways switched on are used, and every Echo note is listed once.
      for (const id of r.report.waysUsed) expect(s.ways[id] !== false).toBe(true);
      expect(echoDecisions(r).map((d) => d.note)).toEqual(s.parts.echo.notes.map((n, i) => i));
      for (const d of echoDecisions(r)) if (d.way) expect(s.ways[d.way] !== false).toBe(true);
      checkEchoHeard(r, s.parts.echo.notes);
    });
  }
});

// ---- helpers ---------------------------------------------------------------

// A short song for one rule at a time: 60 frames; the Tune holds A4 at full
// level from frame 0 to 10 then rests; the Chords hold a C chord loud all
// through; the Bass holds A2 all through; one Echo note from 10 to 20.
function small() {
  const loud = { volume: '|F', fade: 0 };
  return {
    machine: 'ZX128',
    length: 60,
    parts: {
      tune: { sound: loud, loudness: 15, notes: [{ note: 69, on: 0, off: 10 }] },
      chords: { sound: loud, loudness: 15, speed: 1, chords: [{ notes: [48, 52, 55], on: 0, off: 60 }] },
      bass: { sound: loud, loudness: 15, notes: [{ note: 45, on: 0, off: 60 }] },
      echo: { sound: loud, loudness: 9, notes: [{ note: 76, on: 10, off: 20 }] },
    },
    ways: {},
  };
}

// For the hop: the Tune is silent until 18, the Bass until 14 then silent;
// the Chords never free; one Echo note from 5 to 35 (30 frames).
function hopSong() {
  const s = small();
  s.parts.tune.notes = [{ note: 69, on: 18, off: 60 }];
  s.parts.bass.notes = [{ note: 45, on: 0, off: 14 }];
  s.parts.echo.notes = [{ note: 76, on: 5, off: 35 }];
  return s;
}

// No frame shows a way of section 4: no buzz, nothing but the Bass or the
// Echo on the Bass channel, the chord starting again after every drum.
function neverSection4(r) {
  for (let f = 0; f < r.frames.length; f++) {
    const x = r.frames[f];
    for (let c = 0; c < 3; c++) expect(x[8 + c] & ENV).toBe(0);
    expect(x[13]).toBe(0xFF);
    expect(['bass', 'echo', null].includes(r.lanes[f][2])).toBe(true);
    for (const lane of r.lanes[f]) expect(lane === null || !lane.includes('+')).toBe(true);
  }
  for (const d of r.report.decisions) if (d.way) expect(SECTION4.includes(d.way)).toBe(false);
}

// Every Echo note that is played is heard for at least half its written
// length (rule 3.2), counted from the lanes.
function checkEchoHeard(r, notes) {
  const decisions = echoDecisions(r);
  notes.forEach((n, i) => {
    const d = decisions[i];
    const end = i + 1 < notes.length ? Math.min(notes[i + 1].on, n.off) : n.off;
    let heard = 0;
    for (let f = n.on; f < Math.min(end, r.lanes.length); f++) if (r.lanes[f].includes('echo')) heard++;
    if (d.what === 'left-out' || d.what === 'merged') expect(heard, 'Echo ' + i + ' left out').toBe(0);
    else expect(heard * 2 >= n.off - n.on, 'Echo ' + i + ' heard ' + heard + ' of ' + JSON.stringify(n) + ': ' + JSON.stringify(d)).toBe(true);
  });
}

// A random song: a Tune with rests, a Bass, chords with rests, every drum of
// the Rock kit, an Echo of the Tune a random delay later, random sounds.
function randomSong(r0) {
  const int = (a, b) => a + Math.floor(r0() * (b - a + 1));
  const length = int(200, 400);
  // A sound; `audible`: never below 8 while held (the Echo's, so its heard
  // frames can be counted from the lanes).
  const sound = (audible) => {
    const n = int(1, 8);
    let v = '';
    for (let i = 0; i < n; i++) v += 'FEDCBA9876543210'[int(0, audible ? 7 : 15)];
    if (r0() < 0.6) v = v.slice(0, -1) + '|' + v.slice(-1);
    const s = { volume: v, fade: int(0, 3) };
    if (r0() < 0.5) s.noise = { period: int(1, 31), frames: [0] };
    if (r0() < 0.3) s.vibrato = { cents: int(4, 12), hz: int(3, 6), from: int(4, 14) };
    return s;
  };
  const line = (low, high) => {
    const out = [];
    let f = int(0, 6);
    while (f < length) {
      const len = int(2, 30);
      if (r0() < 0.8) out.push({ note: int(low, high), on: f, off: Math.min(length, f + len) });
      f += len + (r0() < 0.3 ? int(1, 12) : 0);
    }
    return out;
  };
  const tune = line(60, 84);
  const delay = int(6, 24);
  const echo = tune.map((n) => ({ note: n.note, on: n.on + delay, off: Math.min(length, n.off + delay) })).filter((n) => n.on < length);
  const chords = [];
  for (let f = 0; f < length; f += int(12, 48)) if (r0() < 0.8) { const root = int(48, 60); chords.push({ notes: [root, root + int(3, 4), root + 7], on: f, off: Math.min(length, f + int(6, 48)) }); }
  const hits = [];
  for (let f = 0; f < length; f += int(2, 14)) hits.push({ drum: ['kick', 'snare', 'hat'][int(0, 2)], on: f });
  return {
    machine: r0() < 0.5 ? 'ZX128' : 'PENTAGON',
    length,
    parts: {
      tune: { sound: sound(), loudness: int(8, 15), notes: tune },
      chords: { sound: sound(), loudness: int(6, 13), speed: int(1, 3), chords },
      bass: { sound: sound(), loudness: int(8, 15), notes: line(33, 52) },
      drums: { kit: ROCK, hits },
      echo: { sound: sound(true), loudness: int(8, 11), notes: echo },
    },
  };
}
