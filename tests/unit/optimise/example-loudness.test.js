// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: OPT-004, BGN-003, SND-024; roadmap M6.3. The demo song and the
// thirteen example songs are shipped already balanced: none of them is told
// it has a quiet part by Check my song (songs.md 4, 10 and 11: the part
// that needed it is raised by one Rebalance pass and stored at that level).
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
['src/ui/simple-model.js', 'src/ui/roll-model.js', 'src/ui/write-tools-model.js', 'src/ui/drum-model.js', 'src/ui/chord-model.js',
  'src/presets/part-sounds.js', 'src/presets/sound-library.js', 'src/ui/sounds-model.js', 'src/presets/beats.js', 'src/presets/chord-sets.js',
  'src/presets/styles.js', 'src/presets/songs.js'].forEach((f) => load(f));
load('src/allocator/planner.js');
load('src/optimise/index.js');
load('src/optimise/range-tuning.js');
load('src/engine/render.js');
load('src/optimise/balance.js');
load('src/optimise/check.js');
const App = load('src/ui/start-model.js');
const all = [App.presets.songs.demo].concat(App.presets.songs.examples);

describe('the demo and the examples trip no quiet-part finding', () => {
  it('there are fourteen songs', () => { expect(all.length).toBe(14); });
  all.forEach((def) => {
    it(def.title, () => {
      const song = App.ui.startModel.buildSong(def);
      const quiet = App.optimise.checkSong(song).findings.filter((f) => f.rule === 'quiet-part').map((f) => f.part + ' ' + f.values.db + ' dB');
      expect(quiet).toEqual([]);
    });
  });
});
