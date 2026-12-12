// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NFR-005. The players' time is a figure, not a gate (as the start-up
// size is): the size-and-time tests print the slowest frame of every test
// song, and a warning for any song above 15% of a frame, which the test
// runner repeats in its summary. They never fail on time.
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const { timeReport, LIMIT } = require('../../helpers/frame-time.js');

describe('the slowest frame of every test song (NFR-005)', () => {
  it('one note line naming every song, its machine, the T-states and the share of that machine\'s frame', () => {
    const lines = timeReport('compact player', [
      { song: 'tones', machine: '128k', longest: 8363 },
      { song: 'tones', machine: 'pentagon', longest: 8363 },
    ]);
    expect(lines).toEqual([
      'NOTE: compact player, slowest frame of each test song: tones 8,363 T (11.79% of a 128K frame), tones 8,363 T (11.67% of a Pentagon frame); slowest 8,363 T, 11.79%',
    ]);
  });

  it('above 15% of its machine\'s frame, a warning line for that song; at or below, none', () => {
    expect(LIMIT).toBe(0.15);
    const over = Math.floor(0.15 * 70908) + 1;
    const lines = timeReport('compact player', [
      { song: 'busy', machine: '128k', longest: over },
      { song: 'calm', machine: 'pentagon', longest: Math.floor(0.15 * 71680) },
    ]);
    expect(lines.length).toBe(2);
    expect(lines[1]).toBe(`WARNING: compact player: busy on the 128K takes ${over.toLocaleString('en-US')} T-states in its slowest frame, 15.00% of a frame, above the 15% of NFR-005 (a warning, not a failure)`);
  });

  it('every line starts NOTE: or WARNING:, so the test runner repeats it in its summary', () => {
    const lines = timeReport('x', [{ song: 'a', machine: '128k', longest: 20000 }]);
    for (const l of lines) expect(l).toMatch(/^(NOTE|WARNING): /);
  });
});
