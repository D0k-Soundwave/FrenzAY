// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-023, VCH-009, BGN-005. Every free drum box of the demo song and
// of every style starter's blocks, every drum of the kit: the box is
// blocked (no room) exactly where a hit placed there would change no frame
// of the block's plan, so a box shown open is always heard and a box that
// would not be heard is never shown open (docs/design/four-parts.md 1 and 3).
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/ui/simple-model.js');
load('src/ui/roll-model.js');
load('src/ui/write-tools-model.js');
load('src/ui/drum-model.js');
load('src/ui/chord-model.js');
load('src/presets/part-sounds.js');
load('src/presets/sound-library.js');
load('src/ui/sounds-model.js');
load('src/presets/beats.js');
load('src/presets/chord-sets.js');
load('src/presets/styles.js');
load('src/presets/songs.js');
const App = load('src/ui/start-model.js');
const core = App.core;
const drums = App.ui.drumModel;
const start = App.ui.startModel;

const framesOf = (song, pi) => App.allocator.plan(core.blockPlan(song, pi, core.songPace(song))).frames.map((f) => Array.from(f).join());

function checkSong(name, song) {
  const out = { boxes: 0, blocked: 0, wrong: [] };
  const seen = {};
  for (const pi of song.positions) {
    if (seen[pi]) continue;
    seen[pi] = true;
    const map = drums.roomMap(song, pi);
    const cells = drums.cells(song, pi);
    const base = framesOf(song, pi);
    const n = song.patterns[pi].rows;
    for (const r of drums.rowsFor(song, pi, true)) {
      for (let step = 0; step < n; step++) {
        if (cells[r.id + ':' + step]) continue;
        out.boxes++;
        const blocked = map.at(r.id, step).state === 'none';
        if (blocked) out.blocked++;
        const copy = core.blockCopy(song, pi);
        const parts = copy.patterns[pi].parts;
        parts.drums = (parts.drums || []).concat([{ row: step, drum: r.id }]);
        const after = framesOf(copy, pi);
        const silent = after.length === base.length && after.every((f, i) => f === base[i]);
        if (silent !== blocked) out.wrong.push(name + ' block ' + pi + ' ' + r.id + ' step ' + (step + 1) + (blocked ? ': blocked but heard' : ': open but never heard'));
      }
    }
  }
  return out;
}

describe('drum boxes that cannot be heard are blocked (UIX-023)', () => {
  it('the demo song: every free box of every block, every drum of its kit', () => {
    const r = checkSong('demo', start.buildSong(App.presets.songs.demo));
    expect(r.boxes).toBeGreaterThan(0);
    expect(r.blocked).toBeGreaterThan(0);
    expect(r.wrong.slice(0, 10)).toEqual([]);
  });

  it('every style starter: every free box of its four blocks, every drum of its kit', () => {
    const wrong = [];
    let boxes = 0;
    for (const s of App.presets.styles.list) {
      const r = checkSong(s.id, start.buildStarter(s.id));
      boxes += r.boxes;
      wrong.push(...r.wrong);
    }
    expect(boxes).toBeGreaterThan(0);
    expect(wrong.slice(0, 10)).toEqual([]);
    expect(wrong.length).toBe(0);
  });
});
