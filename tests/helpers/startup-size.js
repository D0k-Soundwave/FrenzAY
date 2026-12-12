// SPDX-License-Identifier: GPL-3.0-or-later
// The start-up size guideline (NFR-002; D0k, 21 November 2026, figures
// raised 1 December 2026): plan for 2,000,000 bytes or less; 4,000,000 is
// the guideline ceiling. A guideline, not a limit: judge() never turns a
// size into a failure. It gives the line to print on every run and, above
// either number, a warning.
'use strict';

const PLAN = 2000000;
const CEILING = 4000000;
// The on-demand groups the first open loads before the app is ready.
const FIRST_OPEN_GROUPS = ['write', 'start', 'fixes'];
const commas = (n) => n.toLocaleString('en-GB');

function judge(total) {
  const line = `start-up size: ${commas(total)} bytes; plan for ${commas(PLAN)} or less ` +
    `(${(100 * total / PLAN).toFixed(1)}%), guideline ceiling ${commas(CEILING)}`;
  if (total > CEILING) {
    return {
      level: 'over-ceiling', line,
      warning: `WARNING: start-up size ${commas(total)} bytes is ABOVE THE GUIDELINE CEILING of ` +
        `${commas(CEILING)} by ${commas(total - CEILING)}. Move what the first screen does not need ` +
        'to load on first use, and report the reason.',
    };
  }
  if (total > PLAN) {
    return {
      level: 'over-plan', line,
      warning: `WARNING: start-up size ${commas(total)} bytes is above the plan of ${commas(PLAN)} ` +
        `by ${commas(total - PLAN)}. Report the reason.`,
    };
  }
  return { level: 'within', line, warning: null };
}

module.exports = { PLAN, CEILING, FIRST_OPEN_GROUPS, judge };
