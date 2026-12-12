// SPDX-License-Identifier: GPL-3.0-or-later
// The players' time as a figure, not a gate (NFR-005), the way the start-up
// size is reported: timeReport gives a NOTE line with the slowest frame of
// every test song, and a WARNING line for each song above 15% of its
// machine's frame. The test runner repeats both kinds in its summary. The
// game build will decide what it needs; until then nothing fails on time.
'use strict';
const { FRAME_T } = require('./z80-harness.js');

const LIMIT = 0.15;               // NFR-005: 15% of a frame
const MACHINE = { '128k': '128K', pentagon: 'Pentagon' };
const commas = (n) => n.toLocaleString('en-US');
const share = (t, machine) => (100 * t / FRAME_T[machine]).toFixed(2) + '%';

// rows: [{ song, machine: '128k' or 'pentagon', longest: T-states }]
function timeReport(player, rows) {
  const parts = rows.map((r) => `${r.song} ${commas(r.longest)} T (${share(r.longest, r.machine)} of a ${MACHINE[r.machine]} frame)`);
  const worst = rows.reduce((a, r) => (r.longest / FRAME_T[r.machine] > a.longest / FRAME_T[a.machine] ? r : a), rows[0]);
  const lines = [`NOTE: ${player}, slowest frame of each test song: ${parts.join(', ')}; slowest ${commas(worst.longest)} T, ${share(worst.longest, worst.machine)}`];
  for (const r of rows) {
    if (r.longest > LIMIT * FRAME_T[r.machine]) {
      lines.push(`WARNING: ${player}: ${r.song} on the ${MACHINE[r.machine]} takes ${commas(r.longest)} T-states in its slowest frame, ` +
        `${share(r.longest, r.machine)} of a frame, above the 15% of NFR-005 (a warning, not a failure)`);
    }
  }
  return lines;
}

module.exports = { timeReport, LIMIT };
