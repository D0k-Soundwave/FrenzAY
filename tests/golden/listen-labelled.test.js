// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-024, VCH-010, FMT-030, NFR-011. Mute and solo on labelled blocks on
// every guard song (one-format.md 5.2): each song of the block fixture held on
// the 128K and the Pentagon, every block of parts written as labelled cells
// (core.planCells.place), every part's sound given its copy in the list first.
// Where the labelled song plays frame for frame as the song of parts with
// nothing muted (a song with a block whose input does not rebuild equal plays
// otherwise, and is counted), it also plays frame for frame as the song of
// parts with the Drums muted, the Tune muted and the Bass soloed: the mask
// over the labelled cells by their labels gives what the planner's mute gives.
'use strict';
const { describe, it, expect } = require('../helpers/harness.js');
const B = require('../helpers/block-fixture.js');
const W = require('../helpers/foundation-guard-wide.js');
const { held } = require('../helpers/song-held.js');
const C = require('../helpers/cell-cases.js');

const A = W.app();
const core = A.core;
const clone = (x) => JSON.parse(JSON.stringify(x));

function labelled(P) {
  const L = clone(P);
  for (let pi = 0; pi < L.patterns.length; pi++) if (core.blockKind(L, pi) === 'parts') core.planCells.place(L, pi);
  return L;
}
const heard = (song, listen) => C.textOf(core.sequenceSong(clone(song), listen ? { listen } : undefined).frames).join(';');
const LISTENS = [['Drums muted', { mute: ['drums'] }], ['Tune muted', { mute: ['tune'] }], ['Bass soloed', { solo: ['bass'] }]];

describe('mute and solo on every guard song: the labelled song as the song of parts', () => {
  it('the Drums muted, the Tune muted and the Bass soloed, on the 128K and the Pentagon', () => {
    const tally = { songs: 0, compared: 0, counted: 0, muted: 0 };
    B.songs().forEach(([id, song0]) => {
      B.MACHINES.forEach((machine) => {
        const P = held(core, A.ui.exportModel.songFor(song0, machine));
        const copies = core.withCopies(P);
        if (copies) core.setPartSounds(P, copies);
        if (!P.patterns.some((p, pi) => core.blockKind(P, pi) === 'parts')) return;
        const L = labelled(P);
        if (!L.patterns.some((p, pi) => core.planEdits.isLabelled(L, pi))) return;
        tally.songs += 1;
        if (heard(P) !== heard(L)) { tally.counted += 1; return; }
        tally.compared += 1;
        LISTENS.forEach(([name, listen]) => {
          const want = heard(P, listen);
          if (want !== heard(P)) tally.muted += 1;
          expect(heard(L, listen) === want, id + ' | ' + machine + ' | ' + name).toBe(true);
        });
      });
    });
    console.log('  mute and solo: ' + JSON.stringify(tally));
    // 44 songs compared (122 of their 132 mutes and solos change what is heard), 82 counted [M: 23 December 2026]; a fall
    // is a song lost.
    expect(tally.compared >= 44 && tally.muted >= 122, JSON.stringify(tally)).toBe(true);
  });
});
