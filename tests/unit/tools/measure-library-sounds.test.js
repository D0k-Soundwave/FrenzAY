// SPDX-License-Identifier: GPL-3.0-or-later
// The library sounds' measuring helper (scripts/measure-library-sounds.js):
// a measuring tool only. Proves it reads, from the planner's register
// frames of one held note, the level shape, the pitch path, the frames of
// tone, hiss and buzz, the buzz's tuning, the level jumps a click is made
// of, and from the sound as heard its brightness; and that its rules find a
// hiss, a click, a buzz out of tune and a level off its family's.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/allocator/planner.js');
load('src/engine/render.js');
const App = load('src/presets/sound-library.js');
const M = require('../../../scripts/measure-library-sounds.js');

const C2 = 36;
const C4 = 60;

describe('one held note, measured', () => {
  it('a plain tone: tone on every frame it is heard, no hiss, no buzz, at the note', () => {
    const m = M.measure(App, { volume: 'FEDD|D', fade: 2 }, C4);
    expect(m.shape.slice(0, 4)).toBe('FEDD');
    expect(m.shape.length).toBe(M.HOLD + M.TAIL);
    expect(m.hiss).toBe(0);
    expect(m.buzz).toBe(0);
    expect(m.tone >= M.HOLD).toBe(true);
    expect(m.pitch[0]).toBe(0);
    expect(m.pitch[M.HOLD - 1]).toBe(0);
    expect(m.buzzCents).toBe(null);
  });
  it('hiss on its frames only', () => {
    expect(M.measure(App, { volume: 'FEDD|D', fade: 2, noise: { period: 3, frames: [0, 1] } }, C4).hiss).toBe(2);
  });
  it('a pitch step and a slide in are read as the pitch path, in cents', () => {
    expect(M.measure(App, { volume: 'F|F', pitch: [12, 0] }, C4).pitch.slice(0, 2)).toEqual([1200, 0]);
    const slide = M.measure(App, { volume: 'F|F', slide: { cents: -200, frames: 4 } }, C4).pitch;
    expect(slide[0] <= -150).toBe(true);
    expect(slide[6]).toBe(0);
  });
  it('a saw buzz at C2 is heard on the held frames, in tune; at C4 its Lite plays (33 cents out)', () => {
    const saw = { volume: 'F', buzz: { shape: 8 }, lite: { volume: 'FEDD|D', fade: 2 } };
    const low = M.measure(App, saw, C2);
    expect(low.buzz >= M.HOLD).toBe(true);
    expect(Math.abs(low.buzzCents) <= 30).toBe(true);
    expect(M.measure(App, saw, C4).buzz).toBe(0);
  });
  it('level jumps: held, and as the note ends', () => {
    expect(M.measure(App, { volume: 'F84|4' }, C4).jump).toBe(7);
    // Held at D and cut: a jump of 13 to silence.
    expect(M.measure(App, { volume: 'DDD|D' }, C4).end).toBe(13);
    // Faded a step a frame: no jump over 1.
    expect(M.measure(App, { volume: 'DDD|D', fade: 1 }, C4).end).toBe(1);
    expect(M.measure(App, { volume: '5|5', fade: 1 }, C4).start).toBe(5);
  });
  it('brightness: hiss is brighter than a tone, and a high tone than a low one', () => {
    const tone = M.measure(App, { volume: 'D|D' }, C4).brightness;
    const high = M.measure(App, { volume: 'D|D' }, C4 + 24).brightness;
    const hiss = M.measure(App, { volume: 'D|D', noise: { period: 1, all: true }, toneOff: { all: true } }, C4).brightness;
    expect(high > tone).toBe(true);
    expect(hiss > high).toBe(true);
  });
  it('a melodic sound at C4, a chip library drum at its own pitch', () => {
    expect(M.noteOf({ family: 'lead', range: [48, 96] })).toBe(C4);
    expect(M.noteOf({ family: 'band', range: [28, 55] })).toBe(C4);
    expect(M.noteOf({ family: 'snare', range: [50, 74] })).toBe(62);
  });
});

describe('how far apart two sounds are, and groups of them', () => {
  const tone = M.measure(App, { volume: 'FEDD|D', fade: 2 }, C4);
  const quieter = M.measure(App, { volume: 'DCBB|B', fade: 2 }, C4);
  const hiss = M.measure(App, { volume: 'FEDD|D', fade: 2, noise: { period: 1, all: true }, toneOff: { all: true } }, C4);
  it('a sound is no distance from itself; a step quieter is near; hiss for tone is far', () => {
    expect(M.distance(tone, tone)).toBe(0);
    expect(M.distance(tone, quieter) < 0.1).toBe(true);
    expect(M.distance(tone, hiss) > 0.3).toBe(true);
    expect(M.distance(tone, hiss)).toBe(M.distance(hiss, tone));
  });
  it('groups to a count, or within a distance, by the furthest members', () => {
    const items = [0, 0.1, 5, 5.2, 9];
    const d = (a, b) => Math.abs(a - b);
    const three = M.cluster(items, d, { k: 3 });
    expect(three.groups).toEqual([[0, 1], [2, 3], [4]]);
    expect(Math.abs(three.cut - 0.2) < 1e-9).toBe(true);
    expect(M.cluster(items, d, { k: 1, most: 1 }).groups).toEqual([[0, 1], [2, 3], [4]]);
    expect(M.cluster(items, d, { k: 2 }).groups.length).toBe(2);
  });
});

describe('the no-distortion rules', () => {
  const near = 1;
  const at = (sound, range) => ({ sound: sound, range: range || [C4, C4] });
  it('a clean, levelled tone has no fault', () => {
    const s = M.bestStep(App, { volume: 'FEDD|D', fade: 2 }, 72, 'lead');
    expect(M.faults(App, at(App.presets.shiftLevel({ volume: 'FEDD|D', fade: 2 }, s.step)), 'lead', near)).toEqual([]);
  });
  it('finds hiss in a melodic sound, but not in an effect', () => {
    const s = { volume: 'BAA|A', fade: 2, noise: { period: 3, frames: [0] } };
    expect(M.faults(App, at(s), 'lead', 99)).toContain('hiss');
    expect(M.faults(App, at(s), 'effect', 99)).not.toContain('hiss');
  });
  it('finds a click held and at the end', () => {
    expect(M.faults(App, at({ volume: 'F84|4', fade: 1 }), 'lead', 99)).toContain('click 7');
    expect(M.faults(App, at({ volume: 'DDD|D' }), 'lead', 99)).toContain('click 13');
  });
  it('a buzz at a ratio is measured against the pitch the ratio asks for, as the planner takes it for its tuning limit', () => {
    const bell = { volume: 'F', buzz: { shape: 10, tone: true, ratio: 2.76 }, lite: { volume: 'FDB98|7', fade: 1 } };
    const m = M.measure(App, bell, 48);
    expect(m.buzz > 0).toBe(true);
    expect(Math.abs(m.buzzCents) <= 30).toBe(true);
  });
  it('finds a buzz out of tune with its pitch, and a buzz with no Lite', () => {
    // A saw buzz detuned by two periods: far out at C4's octave.
    const off = { volume: 'F', buzz: { shape: 8, tone: true, detune: 2 }, lite: { volume: 'FDB98|7', fade: 1 } };
    expect(M.faults(App, at(off, [C4 - 12, C4 - 12]), 'lead', 99).some((f) => /^buzz /.test(f))).toBe(true);
    expect(M.faults(App, at({ volume: 'F', buzz: { shape: 8 } }, [C2, C2]), 'bass', 99)).toContain('no lite');
  });
  // Loud is good (D0k's ruling, 8 December 2026): no sound is made quieter
  // to meet a rule, so only a level below its family's is a fault.
  it('finds a level below its family\'s where a whole step up would bring it nearer; a louder one is no fault', () => {
    expect(M.faults(App, at({ volume: '5|5', fade: 1 }), 'lead', near).some((f) => /^level /.test(f))).toBe(true);
    const loud = { volume: 'FFF|F', fade: 1 };
    expect(M.measure(App, loud, C4).loudness > M.FAMILY_LEVEL.lead + 2).toBe(true);
    expect(M.faults(App, at(loud), 'lead', near)).toEqual([]);
  });
  it('every design style-palettes.md 3 names has a role', () => {
    const lib = App.presets.library;
    Object.keys(M.ROLES).forEach((r) => M.ROLES[r].forEach((id) => expect(M.roleOf(id)).toBe(r)));
    expect(Object.keys(lib.sounds).filter((id) => M.roleOf(id)).length >= 70).toBe(true);
  });
});
