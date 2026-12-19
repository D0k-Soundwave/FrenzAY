// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: OPT-003. The balance from the register frames against the render, on
// the demo and the thirteen examples as built, on the 128K and again on the
// Pentagon's clock and frame rate. These songs are not imported; they hold
// the buzz (envelope) sounds the imports do not, so they are the frames'
// hardest test. Every balanced part must get the render's steps. Before the
// re-voice with the chip library (5 December 2026) Cold city on the 128K
// differed in two parts, its Post-punk bass reading about 0.5 dB low from
// the frames [M, 3 December 2026]; re-voiced, no part differs.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
['src/ui/simple-model.js', 'src/ui/roll-model.js', 'src/ui/write-tools-model.js', 'src/ui/drum-model.js', 'src/ui/chord-model.js',
  'src/presets/part-sounds.js', 'src/presets/sound-library.js', 'src/ui/sounds-model.js', 'src/presets/beats.js', 'src/presets/chord-sets.js',
  'src/presets/styles.js', 'src/presets/songs.js'].forEach((f) => load(f));
load('src/allocator/planner.js');
load('src/optimise/index.js');
load('src/engine/render.js');
load('src/optimise/balance.js');
const App = load('src/ui/start-model.js');
const core = App.core;
const O = App.optimise;
const BALANCED = ['tune', 'chords', 'bass'];
const copy = (v) => JSON.parse(JSON.stringify(v));
const all = [App.presets.songs.demo].concat(App.presets.songs.examples);

// The known differences: song (machine) part -> rendered steps -> frames' steps. None since the re-voice.
const KNOWN = [];

function pentagon(song) {
  const pent = copy(song);
  const t = core.createSong({ target: { machine: 'PENTAGON', stereo: song.target.stereo } }).target;
  pent.target = Object.assign({}, song.target, { machine: t.machine, clock: t.clock });
  if (t.rate !== undefined) pent.target.rate = t.rate;
  if (t.frameRate !== undefined) pent.target.frameRate = t.frameRate;
  // The song's stored lanes written again at the Pentagon's clock, as the app's machine switch does.
  core.soundForm.songAtClock(pent);
  return pent;
}

describe('the shipped songs: steps from the frames against the render', () => {
  it('there are fourteen songs', () => { expect(all.length).toBe(14); });
  const differ = [];
  let parts = 0;
  for (const machine of ['ZX128', 'PENTAGON']) {
    all.forEach((def) => {
      it(def.title + ' (' + machine + ')', () => {
        const built = App.ui.startModel.buildSong(def);
        const song = machine === 'PENTAGON' ? pentagon(built) : built;
        expect(core.validateSong(song).errors).toEqual([]);
        expect(song.target.machine).toBe(machine);
        const rendered = O.fitLoudness(song).parts;
        const frames = O.fitLoudnessFromFrames(song).parts;
        expect(frames.map((p) => p.part)).toEqual(rendered.map((p) => p.part));
        rendered.forEach((p, i) => {
          if (!BALANCED.includes(p.part)) return;
          parts++;
          const step = frames[i].steps - p.steps;
          expect(Math.abs(step) <= 1, p.part + ' differs by ' + step + ' steps').toBe(true);
          if (step) differ.push(def.title + ' (' + machine + ') ' + p.part + ' ' + p.steps + ' -> ' + frames[i].steps);
        });
      });
    });
  }
  it('no part differs', () => {
    expect(parts).toBe(84);
    expect(differ).toEqual(KNOWN);
  });
});
