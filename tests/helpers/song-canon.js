// SPDX-License-Identifier: GPL-3.0-or-later
// A song as text with every cell's ornament named by its steps and loop (an
// ornament's number is the order the writing met it in) and each block's
// record ids renamed in their order (core.planCells.resultKey: a rewrite keeps
// its ids, a writing from scratch gives new ones), its copy mark kept. Two
// songs with the same canon play the same and hold the same cells, whatever
// order their blocks were written in.
'use strict';
const clone = (x) => JSON.parse(JSON.stringify(x));

function canon(core, song) {
  const s = clone(song);
  const blocks = s.patterns.map((p) => {
    core.songChips.forEachCells(p, (list) => list.forEach((c) => {
      if (c && typeof c.ornament === 'number') c.ornament = c.ornament ? JSON.stringify([song.ornaments[c.ornament].loop, song.ornaments[c.ornament].steps]) : 0;
    }));
    return [p.labels ? p.labels.copyOf : undefined, core.planCells.resultKey(p)];
  });
  delete s.ornaments;
  delete s.patterns;
  return JSON.stringify([s, blocks]);
}

module.exports = { canon };
