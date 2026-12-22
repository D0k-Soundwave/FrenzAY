// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NFR-011, UIX-024, BGN-011. The memories of answers already worked out for a block (the fix
// list's fixed plans, the lanes the time bar and the channel names draw from, the drum boxes'
// room answers, a block's heard pieces) are sized from the song, by one rule (core.keptBlocks),
// never by a fixed count: a song of 85 blocks, asked about block by block as every edit asks,
// finds every answer it was given before, and after a change that touches every block the
// answers of the song as it was are still there for Undo.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/drum-model.js');
load('src/ui/channel-model.js');
load('src/allocator/fixes.js');
load('src/core/part-columns.js');
const core = App.core;
const allocator = App.allocator;

const BLOCKS = 85;
// A song of `n` blocks of parts, no two alike, each played once.
function longSong(n, shift) {
  const s = core.createSong({ rows: 16 });
  s.speed = 6;
  s.patterns = [];
  s.positions = [];
  for (let k = 0; k < n; k++) {
    const p = JSON.parse(JSON.stringify(core.createSong({ rows: 16 }).patterns[0]));
    p.parts = {
      tune: [{ row: 0, length: 1 + Math.floor(k / 36), note: 48 + (k % 36) + (shift || 0) }, { row: 8, length: 4, note: 72 }],
      bass: [{ row: 0, length: 8, note: 36 + (k % 12) }],
      chords: [{ row: 4, length: 4, note: 60 }, { row: 4, length: 4, note: 64 }],
      drums: [{ row: 4, drum: 'snare' }, { row: 8, drum: 'kick', level: 3 }]
    };
    s.patterns.push(p);
    s.positions.push(k);
  }
  return s;
}
// The planner's runs while fn runs.
function counted(fn) {
  const real = allocator.plan;
  let runs = 0;
  allocator.plan = function () { runs++; return real.apply(this, arguments); };
  try { fn(); } finally { allocator.plan = real; }
  return runs;
}

describe('how many blocks a memory of kept answers holds (core.keptBlocks)', () => {
  it('follows the song: its blocks, or its order where that is longer, twice over', () => {
    const s = longSong(BLOCKS);
    expect(core.keptBlocks(s)).toBe(2 * BLOCKS);
    const played = longSong(3);
    played.positions = [0, 1, 2, 0, 1, 2, 0, 1];
    expect(core.keptBlocks(played)).toBe(16);
    expect(core.keptBlocks(core.createSong())).toBe(2);
    // Never less than one song's worth, whatever it is handed.
    expect(core.keptBlocks({})).toBe(2);
    expect(core.keptBlocks(null)).toBe(2);
  });
  it('is enough for the longest song the model holds', () => {
    const s = longSong(2);
    s.positions = new Array(255).fill(0);
    expect(core.keptBlocks(s)).toBe(510);
  });
});

describe('a song of 85 blocks finds every answer it was given', () => {
  it('the fix list: a second pass over the song plans nothing; one block changed plans that block alone', () => {
    const s = longSong(BLOCKS);
    const first = counted(() => allocator.clashFixes(s));
    expect(first).toBeGreaterThan(BLOCKS - 1);
    expect(counted(() => allocator.clashFixes(s))).toBe(0);
    // One block changed: only that block is planned again, and the rest stay kept after it.
    const was = JSON.stringify(s.patterns[40]);
    s.patterns[40].parts.tune[1].note = 74;
    const one = counted(() => allocator.clashFixes(s));
    expect(one).toBeGreaterThan(0);
    expect(one).toBeLessThan(first / 10);
    expect(counted(() => allocator.clashFixes(s))).toBe(0);
    // Undo: the block as it was is still kept.
    s.patterns[40] = JSON.parse(was);
    expect(counted(() => allocator.clashFixes(s))).toBe(0);
  });

  it('the fix list: the plan a block plays from is kept beside the list\'s', () => {
    const s = longSong(BLOCKS, 1);
    counted(() => allocator.clashFixes(s));
    expect(counted(() => { for (let p = 0; p < BLOCKS; p++) allocator.fixedBlockPlan(s, p, core.songPace(s)); })).toBe(0);
    expect(counted(() => allocator.clashFixes(s))).toBe(0);
  });

  it('the lanes of every block (the time bar, the channel names): a second pass plans nothing', () => {
    const s = longSong(BLOCKS, 2);
    const all = () => { for (let p = 0; p < BLOCKS; p++) App.ui.channelModel.forBlock(s, p); };
    expect(counted(all)).toBe(BLOCKS);
    expect(counted(all)).toBe(0);
    // A change that touches every block, then Undo: the answers of the song as it was are still there.
    const sounds = s.partSounds;
    s.partSounds = Object.assign({}, sounds || {}, { tune: { id: 'kept-test', name: 'Kept test', sound: { volume: 'F' } } });
    expect(counted(all)).toBe(BLOCKS);
    s.partSounds = sounds;
    expect(counted(all)).toBe(0);
  });

  it('the drum boxes: a second pass over every block\'s boxes asks the planner nothing', () => {
    const s = longSong(BLOCKS, 3);
    const all = () => { for (let p = 0; p < BLOCKS; p++) { const map = App.ui.drumModel.roomMap(s, p); map.at('kick', 0); map.at('snare', 4); } };
    expect(counted(all)).toBeGreaterThan(BLOCKS - 1);
    expect(counted(all)).toBe(0);
  });

  it('a block\'s heard pieces: a second pass plans nothing', () => {
    const s = longSong(BLOCKS, 4);
    if (!core.partColumns || !core.partColumns.heard) return;
    const all = () => { for (let p = 0; p < BLOCKS; p++) core.partColumns.heard(s, p); };
    counted(all);
    expect(counted(all)).toBe(0);
  });

  it('a short song asked about meanwhile does not empty a long song\'s answers', () => {
    const s = longSong(BLOCKS, 5);
    const small = longSong(2, 9);
    counted(() => allocator.clashFixes(s));
    counted(() => allocator.clashFixes(small));
    // The two answers the short song added let go of at most two of the long song's.
    const again = counted(() => allocator.clashFixes(s));
    const oneBlock = counted(() => allocator.clashFixes(longSong(1, 11)));
    expect(again).toBeLessThanOrEqual(2 * oneBlock);
  });
});
