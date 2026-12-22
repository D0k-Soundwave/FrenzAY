// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-024, NFR-011. A single-block edit's contexts and write on a long
// song, in Chromium (one-format.md 5.2 and 5.4): the positions' paces are read
// from the one walk of the order (core.positionPaces: the order, the loop and
// the speed cells, no note played), so taking them no longer plays the song,
// and one labelled block's contexts plus its write (core.planCells.contextsOf,
// then core.planCells.place from its written intent, the tail of every edit of
// a labelled block) stay under 100 ms [P: Nielsen 1993, the limit for an
// answer felt as at once] at 85 positions (PT3's most) and at 255 (the most an
// order holds, src/ui/song-model.js). The block is the slowest of the guard
// songs to write (lesson metal on the 128K, block 1: 39.2 ms in its own song
// [M: 22 December 2026, Chromium]), copied into every block of the song. Before
// the one walk, its contexts alone took 109.7 ms at 85 positions and its write
// 205.9 ms [M: 22 December 2026, Node and Chromium, scripts/measure-block-plan.js].
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { PACED } = require('../helpers/e2e-sets.js');
const B = require('../helpers/block-fixture.js');
const W = require('../helpers/foundation-guard-wide.js');
const { held } = require('../helpers/song-held.js');

const MOST_MS = 100;

// The song holding the slowest block, every block of parts written as labelled cells.
function slowSong() {
  const A = W.app();
  const core = A.core;
  const song0 = B.songs().find(([id]) => id === 'lesson metal')[1];
  const song = held(core, A.ui.exportModel.songFor(song0, 'ZX128'));
  const copy = JSON.parse(JSON.stringify(song));
  for (let pi = 0; pi < copy.patterns.length; pi++) {
    if (core.blockKind(copy, pi) !== 'parts') continue;
    const ctx = core.planCells.contextsOf(copy, [pi])[0] || { pace: core.songPace(copy), before: null };
    copy.patterns[pi] = core.planCells.writtenAt(copy, pi, ctx);
  }
  return copy;
}
// Block `pi` copied into `n` blocks, played in order.
function repeated(song, pi, n) {
  const s = JSON.parse(JSON.stringify(song));
  const one = s.patterns[pi];
  s.patterns = [];
  s.positions = [];
  for (let k = 0; k < n; k++) { s.patterns.push(JSON.parse(JSON.stringify(one))); s.positions.push(k); }
  return s;
}

test.describe('a single-block edit on a long song: contexts and write in time', () => {
  test('85 and 255 positions: one labelled block\'s contexts and write under 100 ms', PACED, async ({ page }, info) => {
    test.skip(info.project.name !== 'folder-chromium', 'Chromium from the folder: the engine the figures were measured on');
    test.setTimeout(240000);
    const base = slowSong();
    await page.goto('index.html');
    await page.evaluate(() => window.App.ui.app.ready);
    for (const n of [85, 255]) {
      const song = repeated(base, 1, n);
      const got = await page.evaluate(([s, at]) => {
        const core = window.App.core;
        const clone = (x) => JSON.parse(JSON.stringify(x));
        const given = core.planCells.intent(s, at);
        const times = [];
        for (let k = 0; k < 6; k++) {
          const x = clone(s);
          const t = performance.now();
          const contexts = core.planCells.contextsOf(x, [at].concat(core.planCells.copiesOf(x, at)));
          core.planCells.place(x, at, { contexts, write: (s2, pi, ctx) => core.planCells.writtenAt(s2, pi, ctx, given) });
          if (k) times.push(performance.now() - t);
          if (!core.planEdits.isLabelled(x, at)) return { error: 'not written as a labelled block' };
        }
        times.sort((a, b) => a - b);
        return { median: times[Math.floor(times.length / 2)], worst: times[times.length - 1] };
      }, [song, Math.floor(n / 2)]);
      expect(got.error).toBe(undefined);
      expect(got.median, n + ' positions: ' + JSON.stringify(got)).toBeLessThan(MOST_MS);
    }
  });
});
