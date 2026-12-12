// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: ENG-016, EXP-008. The foundation guard, full part: the slow half of
// the guard in tests/golden/foundation-guard.test.js (read its header for
// the ruling and the baseline). On the 128K and the Pentagon:
//   - for every shipped song not checked in the quick part: every Spectrum
//     export: the .xay, and in each song form (smallest, compact, stream)
//     the .tap, .tzx, .asm and bare binaries, by length and a hash of the
//     bytes, with the builds behind the .tap and the .asm (the form chosen,
//     the player size, the working memory, the song data size, the block
//     size, the slowest frame in T-states as the game build counts it);
//   - for every shipped song: the rendered WAV (once through, 16 bits, as
//     the export dialog makes it by default), by length and hash; and the
//     game build of each song form (compact and stream) run on the Z80 for
//     as many frames as the song plays: the slowest and the typical
//     (middle) frame in T-states, and a hash of the register frames the
//     player writes.
// Both parts run in the whole unit suite (npm test, run before every push,
// and the CI run). While working, the quick part alone is
// node tests/run-all.js foundation-guard.test; this part alone is
// node tests/run-all.js foundation-guard-full. Growing fails, and so does
// shrinking; a deliberate change re-records the baseline in a commit of its
// own, with the reason in its message:
//
//   node tests/helpers/foundation-guard.js record
'use strict';
const { describe, it } = require('../helpers/harness.js');
const G = require('../helpers/foundation-guard.js');

const baseline = G.readBaseline();
if (!baseline) throw new Error('no baseline: run node tests/helpers/foundation-guard.js record');
const word = (m) => (m === 'ZX128' ? '128K' : 'Pentagon');

describe('the foundation guard, full: the Spectrum exports, the WAV and the players\' time are as recorded', () => {
  for (const [id, song] of G.shippedSongs()) {
    const parts = G.QUICK_SONGS.includes(id) ? ['full'] : ['exports', 'full'];
    for (const machine of G.MACHINES) {
      it(`${id} on the ${word(machine)}: ${parts.includes('exports') ? 'every Spectrum export, ' : ''}the WAV, the players on the Z80`, () => {
        const was = baseline.songs[id] && baseline.songs[id][machine];
        if (!was) throw new Error(`${id} on the ${word(machine)}: not in the baseline`);
        const now = G.measure(song, machine, parts);
        const moved = parts.flatMap((p) => G.differences(was[p], now[p], p));
        if (moved.length) throw new Error(`${id} on the ${word(machine)}, what moved:\n  ` + moved.join('\n  '));
      });
    }
  }
});
