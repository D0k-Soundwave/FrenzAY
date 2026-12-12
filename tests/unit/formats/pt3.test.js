// SPDX-License-Identifier: GPL-3.0-or-later
// Spec: docs/04-file-formats.md (PT3) + docs/specs/pt3-spec.md (written in M2.3). REQ: FMT-001
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { isPT3, parsePT3, writePT3 } = load('src/formats/pt3.js').formats;
const { createSong } = load('src/core/song.js').core;
const { renderRegisterFrames } = load('src/core/sequencer.js').core;

describe('PT3', () => {
  const song = createSong({ title: 'Round trip', author: 'Tester' });

  it('writes the ProTracker 3 magic and a version digit 5-7', () => {
    const b = writePT3(song);
    expect(String.fromCharCode(...b.slice(0, 13))).toBe('ProTracker 3.');
    expect(['5', '6', '7']).toContain(String.fromCharCode(b[13]));
    expect(isPT3(b)).toBe(true);
  });

  it('rejects non-PT3 data', () => {
    expect(isPT3(new TextEncoder().encode('Not a module at all...'))).toBe(false);
  });

  it('round-trips title, author, speed and positions', () => {
    const back = parsePT3(writePT3(song));
    expect(back.title).toBe('Round trip');
    expect(back.author).toBe('Tester');
    expect(back.speed).toBe(song.speed);
    expect(back.positions).toEqual(song.positions);
  });

  it('round-trips to identical register output', () => {
    const a = renderRegisterFrames(song);
    const b = renderRegisterFrames(parsePT3(writePT3(song)));
    expect(b.length).toBe(a.length);
    for (let i = 0; i < a.length; i++) expect(Array.from(b[i])).toEqual(Array.from(a[i]));
  });

  it.todo('imports real PT3 fixtures and matches recorded reference register streams (tests/golden)');
});
