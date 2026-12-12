// SPDX-License-Identifier: GPL-3.0-or-later
// Shares the unit test files between parallel parts of the check by their
// kept run times (tests/helpers/test-times.js), so each part takes about the
// same time. The longest file goes first, each file to the part with the
// least time so far. The answer depends only on the list of files and the
// table, so every part works out the same sharing.
'use strict';

// Seconds a file with no entry in the table is taken to need: the middle
// (median) of the kept times, so a new file lands where an ordinary one would.
function defaultSeconds(times) {
  const known = Object.values(times).filter((s) => typeof s === 'number').sort((a, b) => a - b);
  if (known.length === 0) return 1;
  return known[Math.floor(known.length / 2)];
}

// files: repo-relative paths. times: path -> seconds. n: number of parts.
// Returns an array of n arrays of paths; every file is in exactly one part,
// and each part keeps the order of the input list.
function assignParts(files, times, n) {
  const fallback = defaultSeconds(times);
  const seconds = (f) => (typeof times[f] === 'number' ? times[f] : fallback);
  const order = files.map((f, i) => ({ f, i, s: seconds(f) }))
    .sort((a, b) => b.s - a.s || (a.f < b.f ? -1 : a.f > b.f ? 1 : 0));
  const load = new Array(n).fill(0);
  const parts = Array.from({ length: n }, () => []);
  for (const item of order) {
    let at = 0;
    for (let k = 1; k < n; k++) if (load[k] < load[at]) at = k;
    load[at] += item.s;
    parts[at].push(item);
  }
  return parts.map((p) => p.sort((a, b) => a.i - b.i).map((x) => x.f));
}

// The total seconds a part is expected to take.
function partSeconds(part, times) {
  const fallback = defaultSeconds(times);
  return part.reduce((sum, f) => sum + (typeof times[f] === 'number' ? times[f] : fallback), 0);
}

module.exports = { assignParts, partSeconds, defaultSeconds };
