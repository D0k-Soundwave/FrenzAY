// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: VCH-010, VCH-007. A fifth line for the planner (10 December 2026):
// the counter line, a soft line of its own notes beside the four parts (a
// counter-arpeggio answering the lead, say), made the Echo's way: a part
// the planner places only in the room the others leave, not a fifth part
// in the part order. Its room rule: a note is placed only on a channel free
// for its whole written length (nothing playing there and no part holding a
// note), on time and whole, or not at all; past its end it sounds on only
// while that channel stays free, until the next counter note. It is placed
// after the four parts and the Echo, before Thicken, so it gives way to
// all of them; it plays tone only (no hiss, no buzz: a buzz sound plays its
// Lite version), so it never takes the one noise or the one buzz, never
// makes another part quieter and never makes a clash. It plays in the
// Tune's sound, each note at its own loudness. Off by default: the way
// `counterInGaps` (on the Tune), so no song changes.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/allocator/planner.js');

const { plan } = App.allocator;
const core = App.core;
const A = 0, B = 1;
const STEP = 6;

const tone = (f, c) => f[c * 2] | ((f[c * 2 + 1] & 15) << 8);
const toneOn = (f, c) => !(f[7] & (1 << c));
const noiseOn = (f, c) => !(f[7] & (8 << c));
const level = (f, c) => f[8 + c];
const periodOf = (machine, midi) => core.periodForFrequency(core.noteToFrequency(midi), core.CLOCKS[machine]);

// A lead on A with rests between its phrases, a bass on C, a chord on B,
// the counter notes given, all in steps of 6 frames.
const notes = (list) => list.map(([note, on, len]) => ({ note, on: on * STEP, off: (on + len) * STEP }));
function input(o) {
  const parts = {
    tune: { sound: o.lead || { volume: 'F|E', fade: 0 }, notes: notes(o.tune || [[76, 0, 4], [74, 8, 4]]) },
    bass: { sound: { volume: '|C', fade: 0 }, notes: notes([[40, 0, 16]]) },
  };
  if (o.chords !== false) parts.chords = { sound: { volume: '|A', fade: 0 }, speed: 1, chords: [{ notes: [64, 67, 71], on: 0, off: 16 * STEP }] };
  if (o.drums) parts.drums = o.drums;
  if (o.echo) parts.echo = o.echo;
  if (o.counter) parts.counter = { sound: o.counterSound || o.lead || { volume: 'F|E', fade: 0 }, notes: o.counter };
  return { machine: o.machine || 'ZX128', length: 16 * STEP, ways: o.ways === undefined ? { counterInGaps: true } : o.ways, parts };
}
// The counter-arpeggio answering the lead in its rests (steps 4 to 7 and 12 to 15).
const answer = () => [
  { note: 64, on: 4 * STEP, off: 5 * STEP, loudness: 11 }, { note: 67, on: 5 * STEP, off: 6 * STEP, loudness: 11 },
  { note: 71, on: 6 * STEP, off: 7 * STEP, loudness: 11 }, { note: 67, on: 12 * STEP, off: 14 * STEP, loudness: 11 },
];
const counterDecisions = (r) => r.report.decisions.filter((d) => d.part === 'counter');

describe('the fifth line: a counter line placed only in the room the four parts leave', () => {
  it('is a section 4 way on the Tune, off by default, with no listening piece of its own', () => {
    const w = core.PLANNER_WAYS.find((x) => x.id === 'counterInGaps');
    expect(!!w).toBe(true);
    expect(w.on).toBe(false);
    expect(w.parts).toEqual(['tune']);
    expect(w.piece).toBe('');
  });

  it('off (the default): no counter note plays, and the frames are those of the song without them', () => {
    const off = plan(input({ counter: answer(), ways: {} }));
    const none = plan(input({ ways: {} }));
    expect(off.frames).toEqual(none.frames);
    expect(off.lanes).toEqual(none.lanes);
    expect(counterDecisions(off).map((d) => d.what + ' ' + d.why)).toEqual(['left-out no-way-on', 'left-out no-way-on', 'left-out no-way-on', 'left-out no-way-on']);
    expect(off.report.counter).toEqual({ total: 4, placed: 0, leftOut: 4 });
    expect(off.report.waysUsed).not.toContain('counterInGaps');
  });

  it('a plan with no counter part has no counter in its report', () => {
    expect(plan(input({})).report.counter).toBe(undefined);
  });

  it('on: the counter-arpeggio sounds in the lead\'s rests, on the lead\'s channel, at its own pitch and loudness', () => {
    const r = plan(input({ counter: answer() }));
    expect(r.report.counter).toEqual({ total: 4, placed: 4, leftOut: 0 });
    expect(r.report.waysUsed).toContain('counterInGaps');
    expect(counterDecisions(r).map((d) => [d.what, d.channel, d.start, d.heard])).toEqual([
      ['placed', A, 24, 6], ['placed', A, 30, 6], ['placed', A, 36, 6], ['placed', A, 72, 12]]);
    for (let f = 4 * STEP; f < 7 * STEP; f++) {
      expect(r.lanes[f][A]).toBe('counter');
      expect(toneOn(r.frames[f], A)).toBe(true);
      expect(noiseOn(r.frames[f], A)).toBe(false);
    }
    expect(tone(r.frames[4 * STEP], A)).toBe(periodOf('ZX128', 64));
    expect(tone(r.frames[6 * STEP], A)).toBe(periodOf('ZX128', 71));
    expect(level(r.frames[4 * STEP], A)).toBe(11);
  });

  it('it never changes a frame of another part: every channel another part is heard on plays the same registers', () => {
    for (const machine of ['ZX128', 'PENTAGON']) {
      const on = plan(input({ machine, counter: answer() }));
      const without = plan(input({ machine }));
      for (let f = 0; f < without.frames.length; f++) {
        for (let c = 0; c < 3; c++) {
          if (!without.lanes[f][c]) continue;
          expect(on.lanes[f][c]).toBe(without.lanes[f][c]);
          expect([tone(on.frames[f], c), level(on.frames[f], c), toneOn(on.frames[f], c), noiseOn(on.frames[f], c)])
            .toEqual([tone(without.frames[f], c), level(without.frames[f], c), toneOn(without.frames[f], c), noiseOn(without.frames[f], c)]);
        }
        // The one noise period and the one buzz are the others'.
        expect([on.frames[f][6], on.frames[f][11], on.frames[f][12], on.frames[f][13]]).toEqual([without.frames[f][6], without.frames[f][11], without.frames[f][12], without.frames[f][13]]);
      }
    }
  });

  it('a note with no channel free for its whole length is left out whole, never cut or started late', () => {
    // The lead holds A over steps 0 to 3 and 8 to 11; B and C are held throughout.
    const r = plan(input({ counter: [{ note: 64, on: 2 * STEP, off: 5 * STEP }, { note: 67, on: 7 * STEP, off: 9 * STEP }] }));
    expect(counterDecisions(r).map((d) => d.what + ' ' + d.why)).toEqual(['left-out no-room', 'left-out no-room']);
    expect(r.lanes.some((l) => l.indexOf('counter') !== -1)).toBe(false);
  });

  it('a drum hit inside the note on the only free channel: left out, the drum plays as without it', () => {
    const kit = { snare: { role: 'snare', frames: [{ level: 15, hz: 200, noise: 6 }, { level: 12, hz: null, noise: 6 }] } };
    const drums = { kit, hits: [{ drum: 'snare', on: 13 * STEP }] };
    // No chords: B is the Drums' alone, free but for the hit.
    const o = { chords: false, drums, tune: [[76, 0, 16]], counter: [{ note: 67, on: 12 * STEP, off: 15 * STEP }] };
    const r = plan(input(o));
    expect(counterDecisions(r).map((d) => d.what + ' ' + d.why)).toEqual(['left-out no-room']);
    expect(r.frames).toEqual(plan(input({ ...o, counter: undefined })).frames);
  });

  it('it takes the next free channel when the lead\'s is held, and keeps the one it had while it stays free', () => {
    const r = plan(input({ chords: false, tune: [[76, 0, 16]], counter: answer() }));
    expect(counterDecisions(r).map((d) => [d.what, d.channel])).toEqual([['placed', B], ['placed', B], ['placed', B], ['placed', B]]);
  });

  it('tone only: a sound with hiss plays no hiss; a buzz sound plays its Lite version, never the buzz', () => {
    const hiss = plan(input({ counter: answer(), counterSound: { volume: '|C', fade: 0, noise: { period: 4, all: true } } }));
    for (let f = 4 * STEP; f < 7 * STEP; f++) expect(noiseOn(hiss.frames[f], A)).toBe(false);
    const buzz = { volume: '|F', fade: 0, buzz: { shape: 8 }, lite: { volume: '|9' } };
    const z = plan(input({ counter: answer(), counterSound: buzz }));
    for (let f = 4 * STEP; f < 7 * STEP; f++) expect(z.frames[f][8] & 16).toBe(0);
  });

  it('it gives way to the Echo: an Echo note in the same gap keeps it', () => {
    const echo = { sound: { volume: '|8', fade: 0 }, notes: [{ note: 78, on: 4 * STEP, off: 7 * STEP }] };
    const r = plan(input({ echo, counter: answer() }));
    expect(r.report.decisions.filter((d) => d.part === 'echo').map((d) => d.what)).toEqual(['placed']);
    expect(counterDecisions(r).slice(0, 3).map((d) => d.what + ' ' + d.why)).toEqual(['left-out no-room', 'left-out no-room', 'left-out no-room']);
  });

  it('it comes before Thicken: a thickened lead\'s layer gets only what the counter line leaves', () => {
    const p = input({ counter: answer() });
    p.parts.bass.thicken = true;
    const r = plan(p);
    expect(r.report.counter.placed).toBe(4);
  });
});
