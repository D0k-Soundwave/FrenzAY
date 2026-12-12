// SPDX-License-Identifier: GPL-3.0-or-later
// Spec: docs/02-architecture.md data model. REQ: EDT-001, EDT-005
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { createSong, validateSong, pt3Compatibility } = load('src/core/song.js').core;

describe('a volume table of the song\'s own', () => {
  const levels = () => Array.from({ length: 16 }, (_, cv) => Array.from({ length: 16 }, (_, lv) => Math.floor(cv * lv / 15)));

  it('is optional, and when given is 16 rows of 16 chip levels with a name', () => {
    const s = createSong();
    expect(s.volumeTable).toBe(undefined);
    s.volumeTable = { name: 'Rounded down', levels: levels() };
    expect(validateSong(s).ok).toBe(true);
  });

  it('is refused when it is not that shape', () => {
    const bad = (change) => { const s = createSong(); s.volumeTable = { name: 'x', levels: levels() }; change(s.volumeTable); return validateSong(s); };
    expect(bad((v) => { v.levels.pop(); }).ok).toBe(false);
    expect(bad((v) => { v.levels[3].pop(); }).ok).toBe(false);
    expect(bad((v) => { v.levels[3][3] = 16; }).ok).toBe(false);
    expect(bad((v) => { v.levels[3][3] = 1.5; }).ok).toBe(false);
    expect(bad((v) => { delete v.name; }).ok).toBe(false);
    expect(bad((v) => { v.levels = 'no'; }).errors[0]).toContain('volumeTable.levels');
    const s = createSong();
    s.volumeTable = 5;
    expect(validateSong(s).ok).toBe(false);
  });
});

describe('createSong', () => {
  it('creates a valid default 128K song', () => {
    const s = createSong({ title: 'Test', author: 'Me' });
    expect(s.formatVersion).toBe(1);
    expect(s.target.machine).toBe('ZX128');
    expect(s.target.clock).toBe(1773400);
    expect(s.target.rate).toBe(50);
    expect(s.speed).toBe(6);
    expect(s.patterns.length).toBeGreaterThanOrEqual(1);
    expect(s.positions.length).toBeGreaterThanOrEqual(1);
    expect(validateSong(s).ok).toBe(true);
  });
  it('supports Next targets with 3 chips', () => {
    const s = createSong({ target: { machine: 'NEXT', chips: 3 } });
    expect(s.target.chips).toBe(3);
    expect(s.target.chipType.length).toBe(3);
  });
});

describe('validateSong', () => {
  it('rejects invalid speed and empty positions', () => {
    const s = createSong();
    s.speed = 0;
    s.positions = [];
    const r = validateSong(s);
    expect(r.ok).toBe(false);
    expect(r.errors.length).toBeGreaterThanOrEqual(2);
  });
});

describe('pt3Compatibility', () => {
  it('flags features PT3 cannot store', () => {
    const s = createSong({ target: { machine: 'NEXT', chips: 3, rate: 100 } });
    const r = pt3Compatibility(s);
    expect(r.compatible).toBe(false);
    expect(r.issues.some((i) => /rate/i.test(i))).toBe(true);
    expect(r.issues.some((i) => /chip/i.test(i))).toBe(true);
  });
  it('accepts a default song', () => {
    expect(pt3Compatibility(createSong()).compatible).toBe(true);
  });
});

describe('the tab settings of the song\'s staves (NOT-006; docs/15-notation-and-tab.md section 4)', () => {
  it('are optional; each staff may say its instrument, tuning, custom strings, capo and strings chosen by hand', () => {
    const s = createSong();
    expect(s.tab).toBe(undefined);
    s.tab = {
      A: { instrument: 'guitar', tuning: 'guitar-drop-d', capo: 2, pins: { 16: 2 } },
      B: { instrument: 'bass', tuning: 'custom', strings: [43, 38, 33, 26] },
      C: { instrument: 'none' },
      tune: { instrument: 'guitar' }
    };
    expect(validateSong(s).ok).toBe(true);
  });

  it('each staff may also say whether its notes are shown over the tab (show) and how its chords play (chords); with no instrument said it has the default', () => {
    const s = createSong();
    s.tab = { A: { instrument: 'guitar', show: 'tab', chords: 'power' }, B: { instrument: 'bass', show: 'both', chords: 'strum' }, C: { pins: { 4: 2, 8: [5, 4, 3, 2, 1] } } };
    expect(validateSong(s).ok).toBe(true);
  });

  it('a staff may also keep its strum speed, the chord shapes typed while it plays power chords, and the slides typed before the note they go to', () => {
    const s = createSong();
    s.tab = { A: { instrument: 'guitar', strum: 3, chords: 'power', shapes: { 0: [0, 7, 12, 15, 19], 8: [0, 4, 7] }, slides: { 4: 1 } } };
    expect(validateSong(s).ok).toBe(true);
  });

  it.each([
    [{ A: 5 }, 'tab.A'],
    [{ E: { instrument: 'guitar' } }, 'tab.E'],
    [{ A: { instrument: 'banjo' } }, 'tab.A.instrument'],
    [{ A: { instrument: 'guitar', tuning: 7 } }, 'tab.A.tuning'],
    [{ A: { instrument: 'guitar', tuning: 'custom', strings: [] } }, 'tab.A.strings'],
    [{ A: { instrument: 'guitar', tuning: 'custom', strings: [64, 200] } }, 'tab.A.strings'],
    [{ A: { instrument: 'guitar', capo: 13 } }, 'tab.A.capo'],
    [{ A: { instrument: 'guitar', pins: { x: 1 } } }, 'tab.A.pins'],
    [{ A: { instrument: 'guitar', pins: { 4: 9 } } }, 'tab.A.pins'],
    [{ A: { instrument: 'guitar', pins: { 4: [3, 3] } } }, 'tab.A.pins'],
    [{ A: { instrument: 'guitar', pins: { 4: [] } } }, 'tab.A.pins'],
    [{ A: { instrument: 'guitar', colour: 'red' } }, 'tab.A'],
    [{ A: { instrument: 'guitar', show: 'notes' } }, 'tab.A.show'],
    [{ A: { instrument: 'guitar', chords: 'spread' } }, 'tab.A.chords'],
    [{ A: { instrument: 'guitar', strum: 0 } }, 'tab.A.strum'],
    [{ A: { instrument: 'guitar', strum: 9 } }, 'tab.A.strum'],
    [{ A: { instrument: 'guitar', shapes: { 0: [0] } } }, 'tab.A.shapes'],
    [{ A: { instrument: 'guitar', shapes: { 0: [2, 7] } } }, 'tab.A.shapes'],
    [{ A: { instrument: 'guitar', shapes: { 0: [0, 7, 7] } } }, 'tab.A.shapes'],
    [{ A: { instrument: 'guitar', shapes: { x: [0, 7] } } }, 'tab.A.shapes'],
    [{ A: { instrument: 'guitar', slides: { 4: 2 } } }, 'tab.A.slides'],
    [{ A: { instrument: 'guitar', slides: { y: 1 } } }, 'tab.A.slides'],
    [[], 'tab'],
  ])('refuses %j', (tab, where) => {
    const s = createSong();
    s.tab = tab;
    const check = validateSong(s);
    expect(check.ok).toBe(false);
    expect(check.errors[0].indexOf(where + ':')).toBe(0);
  });
});
