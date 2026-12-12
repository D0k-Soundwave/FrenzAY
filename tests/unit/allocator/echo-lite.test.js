// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: VCH-009, VCH-007. The Echo of a buzz sound plays its Lite version
// (10 December 2026): the Echo is a quieter copy of a note some steps late,
// in the room the parts leave; where its sound is a buzz sound it plays the
// sound's Lite version (a tone) on every frame, never the buzz, so the one
// buzz stays the parts' own, even where no part asks for it that frame (as
// the counter line and Thicken's layer already do; every buzz sound has a
// Lite version, the planner refuses one without). An Echo of a sound with
// no buzz is as before. (Its notes are a G, which no part holds, so none
// is merged into a part that plays its note already.)
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/allocator/planner.js');

const { plan } = App.allocator;
const A = 0, B = 1;
const STEP = 6;
const envOn = (f, c) => !!(f[8 + c] & 16);
const level = (f, c) => f[8 + c] & 15;
const toneOn = (f, c) => !(f[7] & (1 << c));

const notes = (list) => list.map(([note, on, len, loudness]) => {
  const n = { note, on: on * STEP, off: (on + len) * STEP };
  if (loudness !== undefined) n.loudness = loudness;
  return n;
});
// A lead on A that rests on steps 4 to 7 and 12 to 15, a bass on C, a chord
// on B for the whole block, and the Echo given.
function input(lead, echo, o) {
  o = o || {};
  const parts = {
    tune: { sound: lead, notes: notes([[76, 0, 4], [74, 8, 4]]) },
    bass: { sound: { volume: '|C', fade: 0 }, notes: notes([[40, 0, 16]]) },
  };
  if (o.chords !== false) parts.chords = { sound: { volume: '|A', fade: 0 }, speed: 1, chords: [{ notes: [64, 67, 71], on: 0, off: 16 * STEP }] };
  parts.echo = { sound: echo.sound || lead, notes: notes(echo.notes) };
  return { machine: 'ZX128', length: 16 * STEP, parts };
}
const BUZZ = { volume: '|F', fade: 0, buzz: { shape: 8, tone: true, ratio: 8 }, lite: { volume: '|C', fade: 0 } };
const echoFrames = (r) => {
  const out = [];
  r.lanes.forEach((l, h) => l.forEach((x, c) => { if (x === 'echo') out.push([h, c]); }));
  return out;
};

describe('the Echo of a buzz sound plays its Lite version', () => {
  it('in the lead\'s rests, where no part asks for the buzz: the Echo is heard as its Lite version\'s tone, never the buzz', () => {
    const r = plan(input(BUZZ, { notes: [[79, 4, 3, 13]] }));
    const heard = echoFrames(r);
    expect(heard.length).toBe(3 * STEP);
    heard.forEach(([h, c]) => {
      expect(c, 'frame ' + h).toBe(A);
      expect(envOn(r.frames[h], c), 'frame ' + h).toBe(false);
      expect(toneOn(r.frames[h], c), 'frame ' + h).toBe(true);
      // The Lite version's level C at channel volume 13: 12 x 13 / 15, to the nearest.
      expect(level(r.frames[h], c), 'frame ' + h).toBe(10);
    });
    // The lead keeps the buzz on its own notes.
    for (let h = 0; h < 4 * STEP; h++) expect(envOn(r.frames[h], A), 'lead frame ' + h).toBe(true);
    expect(r.report.echo.placed).toBe(1);
  });

  it('beside the lead\'s buzz on another channel: the Echo plays its Lite version and the lead keeps the buzz, no Lite decision for the lead', () => {
    const lead = Object.assign({}, BUZZ);
    const p = input(lead, { notes: [[79, 0, 4, 13]] }, { chords: false });
    const r = plan(p);
    const heard = echoFrames(r);
    expect(heard.length > 0).toBe(true);
    heard.forEach(([h, c]) => {
      expect(c, 'frame ' + h).toBe(B);
      expect(envOn(r.frames[h], c), 'frame ' + h).toBe(false);
      expect(level(r.frames[h], c), 'frame ' + h).toBe(10);
    });
    for (let h = 0; h < 4 * STEP; h++) expect(envOn(r.frames[h], A), 'lead frame ' + h).toBe(true);
    expect(r.report.decisions.filter((d) => d.what === 'lite' && d.part === 'tune')).toEqual([]);
  });

  it('an Echo of a sound with no buzz plays its sound as before', () => {
    const plain = { volume: '|C', fade: 0 };
    const r = plan(input(plain, { notes: [[79, 4, 3, 13]] }));
    const heard = echoFrames(r);
    expect(heard.length).toBe(3 * STEP);
    heard.forEach(([h, c]) => expect(level(r.frames[h], c), 'frame ' + h).toBe(10));
  });
});
