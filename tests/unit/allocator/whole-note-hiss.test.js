// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: VCH-010, SND-008, SND-015. Whole-note hiss (D0k, 8 December 2026):
// for a melodic part whose sound uses hiss, the planner decides the hiss
// once per note. The note keeps its hiss for its whole length, or plays
// without hiss for its whole length; never part of a note. The drums keep
// the one noise generator where they need it, as before; a note that would
// lose its hiss for any frame plays without hiss from its start, and the
// report names it ({ part, what: 'no-hiss', note, frames, to }).
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/allocator/planner.js');
const tool = require('../../../scripts/make-four-parts-pieces.js');
const { wholeNoteBreaks } = require('../../helpers/whole-note-hiss.js');

const { plan } = App.allocator;
const core = App.core;
const M = tool.material;
const S = M.sounds;
const FRAMES = tool.FRAMES;

const noiseOn = (r, c) => (r[7] & (8 << c)) === 0;

// A lead with hiss on every frame, and one with a breath on its first two.
const HISS_LEAD = { volume: 'CCCCCCCCCCCC|C', noise: { period: 3, all: true } };
const BREATH_LEAD = { volume: 'CCCCCCCCCCCC|C', noise: { period: 3, frames: [0, 1] } };
const HISS_BASS = { volume: 'DDDDDDDDDDDD|D', noise: { period: 9, all: true } };
const hat = (noise) => ({ hat: { role: 'hat', frames: [{ level: 12, hz: null, noise }, { level: 6, hz: null, noise }, { level: 1, hz: null, noise }] } });

// Eight Tune notes of 12 frames, and hi-hats at 30 and 66 (inside notes 2 and 5).
function overlap(o) {
  const opts = o || {};
  const notes = [];
  for (let i = 0; i < 8; i++) notes.push({ note: 69 + (i % 3), on: i * 12, off: i * 12 + 12 });
  const parts = {
    tune: { sound: opts.lead || HISS_LEAD, loudness: 15, notes },
    drums: { kit: hat(opts.hatNoise === undefined ? 1 : opts.hatNoise), hits: [{ drum: 'hat', on: 30 }, { drum: 'hat', on: 66 }] },
  };
  if (opts.bass) parts.bass = opts.bass;
  return { machine: opts.machine || 'ZX128', length: 96, parts };
}
const plain = (s) => { const x = { ...s }; delete x.noise; return x; };
const noHiss = (r) => r.report.decisions.filter((d) => d.what === 'no-hiss');

// The listening pieces' song (planner.test.js), with sounds of our choosing.
const notesOf = (list) => list.map((n) => ({ note: n.midi, on: n.on, off: n.off }));
const ROCK = {
  kick: { role: 'kick', frames: [15, 15, 13, 11, 8, 5, 2].map((level, age) => ({ level, hz: 180 * Math.pow(50 / 180, Math.min(age, 4) / 4), noise: age === 0 ? 12 : null })) },
  snare: { role: 'snare', frames: [15, 14, 13, 11, 9, 7, 5, 3, 1].map((level, age) => ({ level, hz: age === 0 ? 200 : age === 1 ? 150 : null, noise: 7 })) },
  hat: { role: 'hat', frames: [12, 6, 1].map((level) => ({ level, hz: null, noise: 1 })) },
};
function pieceSong(o) {
  const opts = o || {};
  const hits = [];
  for (const k of ['kick', 'snare', 'hat']) for (const h of M.hits(k)) hits.push({ drum: h.drum, on: h.on });
  const parts = {
    tune: { sound: opts.tune || S.FLUTE, loudness: M.LOUD.tune, notes: notesOf(M.tuneNotes()) },
    chords: { sound: opts.chords || S.EPIANO, loudness: M.LOUD.chords, speed: 1, chords: M.chordNotes().map((c) => ({ notes: c.chord, on: c.on, off: c.off })) },
    bass: { sound: opts.bass || S.BASS, loudness: M.LOUD.bass, notes: notesOf(M.bassNotes()) },
    drums: { kit: ROCK, hits },
  };
  if (opts.echo) parts.echo = { sound: opts.echo, loudness: M.LOUD.echo, notes: notesOf(M.echoNotes()) };
  const s = { machine: opts.machine || 'ZX128', length: FRAMES, parts, ways: opts.ways || {} };
  if (opts.order) s.order = opts.order;
  return s;
}

describe('whole-note hiss: a note keeps its hiss for its whole length, or plays without it for its whole length', () => {
  it('a hiss lead under hi-hats: the two notes a hat falls in play without hiss from start to end, the rest keep it on every frame', () => {
    for (const machine of ['ZX128', 'PENTAGON']) {
      const r = plan(overlap({ machine }));
      for (let i = 0; i < 8; i++) {
        const lost = i === 2 || i === 5;
        for (let f = i * 12; f < i * 12 + 12; f++) {
          if (r.lanes[f][0] !== 'tune') continue;
          expect(noiseOn(r.frames[f], 0), `${machine} note ${i} frame ${f}`).toBe(!lost);
        }
      }
      expect(noHiss(r)).toEqual([
        { part: 'tune', what: 'no-hiss', note: 2, frames: [24, 35], to: 'drums', cut: 9 },
        { part: 'tune', what: 'no-hiss', note: 5, frames: [60, 71], to: 'drums', cut: 9 },
      ]);
      // The Tune no longer asks for the noise on those notes, so it loses none frame by frame.
      expect(r.report.decisions.filter((d) => d.what === 'lost-noise' && d.part === 'tune')).toEqual([]);
      expect(wholeNoteBreaks(overlap({ machine }), r)).toEqual([]);
    }
  });

  it('the drums keep the noise where they need it, as before: each hat is heard with its own period', () => {
    const r = plan(overlap());
    for (const on of [30, 66]) {
      for (let f = on; f < on + 3; f++) {
        expect(r.frames[f][6], 'frame ' + f).toBe(1);
        const c = r.lanes[f].indexOf('drums');
        expect(c, 'frame ' + f).toBeGreaterThan(-1);
        expect(noiseOn(r.frames[f], c)).toBe(true);
      }
    }
    expect(r.report.hits.every((h) => h.heard === h.sounding)).toBe(true);
  });

  it('a hat that shares the lead\'s noise period takes nothing away: every note keeps its hiss', () => {
    const r = plan(overlap({ hatNoise: 3 }));
    expect(noHiss(r)).toEqual([]);
    for (let f = 0; f < 96; f++) if (r.lanes[f][0] === 'tune') expect(noiseOn(r.frames[f], 0), 'frame ' + f).toBe(true);
  });

  it('a breath on a note\'s first frames is all or nothing too: a hat on a later frame of the note leaves the breath alone, a hat on the breath takes all of it', () => {
    let r = plan(overlap({ lead: BREATH_LEAD }));
    // Hats at 30 and 66: frames 6 of notes 2 and 5, after their breath.
    expect(noHiss(r)).toEqual([]);
    for (let i = 0; i < 8; i++) expect(noiseOn(r.frames[i * 12], 0) && noiseOn(r.frames[i * 12 + 1], 0), 'note ' + i).toBe(true);
    const s = overlap({ lead: BREATH_LEAD });
    s.parts.drums.hits = [{ drum: 'hat', on: 25 }];
    r = plan(s);
    expect(noHiss(r)).toEqual([{ part: 'tune', what: 'no-hiss', note: 2, frames: [24, 35], to: 'drums', cut: 1 }]);
    // Frame 24 had no hat; the note's breath is still left out there.
    expect(noiseOn(r.frames[24], 0)).toBe(false);
    expect(noiseOn(r.frames[25], 0)).toBe(false);
    expect(wholeNoteBreaks(s, r)).toEqual([]);
  });

  it('two melodic parts with hiss: the Bass keeps it, and a Tune note it overlaps for even one frame plays without hiss from its start', () => {
    const s = overlap({ bass: { sound: HISS_BASS, loudness: 15, notes: [{ note: 45, on: 47, off: 49 }] } });
    s.parts.drums.hits = [];
    const r = plan(s);
    expect(noHiss(r)).toEqual([{ part: 'tune', what: 'no-hiss', note: 3, frames: [36, 47], to: 'bass', cut: 11 }, { part: 'tune', what: 'no-hiss', note: 4, frames: [48, 59], to: 'bass', cut: 11 }]);
    expect(noiseOn(r.frames[47], 2) && r.frames[47][6] === 9).toBe(true);
    for (let f = 36; f < 60; f++) expect(noiseOn(r.frames[f], 0), 'frame ' + f).toBe(false);
    expect(wholeNoteBreaks(s, r)).toEqual([]);
  });

  it('the four parts with drums, under every way and order: no note on a part with hiss changes its noise except where its sound asks', () => {
    const lead = { ...S.FLUTE, noise: { period: 2, all: true } };
    const cases = [
      {}, { tune: S.FLUTE_NEW, bass: S.BASS_NEW }, { tune: lead }, { tune: lead, bass: HISS_BASS },
      { chords: { ...S.EPIANO, noise: { period: 4, all: true } } },
      { tune: lead, echo: lead }, { tune: S.FLUTE_NEW, echo: S.FLUTE_NEW, bass: S.BASS_NEW },
      { tune: lead, ways: { drumsOnBass: true } }, { tune: lead, bass: HISS_BASS, ways: { hissOnBass: true } },
      { tune: lead, bass: S.BASS_NEW, order: ['bass', 'tune', 'drums', 'chords'] },
      { tune: lead, order: ['tune', 'bass', 'chords', 'drums'] },
      { tune: lead, machine: 'PENTAGON' },
    ];
    for (const c of cases) {
      const s = pieceSong(c);
      const r = plan(s);
      expect(wholeNoteBreaks(s, r), JSON.stringify(Object.keys(c))).toEqual([]);
    }
  });

  it('a song whose melodic parts have no hiss plays every frame as before, on the 128K and the Pentagon (the listening pieces\' song)', () => {
    // Fingerprints of the frames taken before the whole-note rule (8 December 2026).
    const BEFORE = { ZX128: '5f2ede0d', PENTAGON: 'd7fac819' };
    for (const machine of ['ZX128', 'PENTAGON']) {
      const r = plan(pieceSong({ machine, tune: plain(S.FLUTE), bass: plain(S.BASS) }));
      expect(noHiss(r)).toEqual([]);
      expect(fingerprint(r.frames), machine).toBe(BEFORE[machine]);
    }
  });
});

function fingerprint(frames) {
  let h = 0x811c9dc5;
  for (const fr of frames) for (let r = 0; r < 14; r++) { h ^= fr[r] & 0xff; h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16);
}
void core;
