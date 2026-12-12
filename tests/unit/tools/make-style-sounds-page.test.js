// SPDX-License-Identifier: GPL-3.0-or-later
// The style sounds' listening page tool (scripts/make-style-sounds-page.js):
// a measuring tool only. Proves the library's pruning groups are made as
// docs/research/style-palettes.md 5 asks: the eight arpeggio pads in three
// groups, each drum family in eight, the breathy and noisy melodic sounds in
// one with two kept, the same-job sets within the distance the drums' cuts
// give; every sound in one group of its section; a keeper in every group,
// the sounds the palettes name always kept.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/allocator/planner.js');
load('src/engine/render.js');
const App = load('src/presets/sound-library.js');
const P = require('../../../scripts/make-style-sounds-page.js');
const M = require('../../../scripts/measure-library-sounds.js');

const lib = App.presets.library;
const g = P.groupsOf(App);
const section = (id) => g.sections.find((s) => s.id === id);

describe('the pruning groups', () => {
  it('the arpeggio pads in three groups; each drum family in eight', () => {
    expect(section('pads').groups.length).toBe(3);
    Object.keys(P.KITS).forEach((fam) => {
      expect(section(fam).groups.length, fam).toBe(8);
      const ids = Object.keys(lib.sounds).filter((id) => lib.sounds[id].family === fam).sort();
      expect(section(fam).groups.flatMap((x) => x.ids).sort(), fam).toEqual(ids);
    });
  });
  it('the same-job distance is the mean of the drum families\' cuts', () => {
    expect(Math.abs(g.distance - (g.cuts.kick + g.cuts.snare + g.cuts.hat) / 3) < 1e-12).toBe(true);
    expect(g.distance > 0 && g.distance < 1).toBe(true);
  });
  it('the breathy and noisy melodic sounds: one group, two kept', () => {
    const b = section('breathy').groups;
    expect(b.length).toBe(1);
    expect(b[0].keep.length).toBe(2);
    expect(b[0].ids.slice().sort()).toEqual(P.BREATHY.filter((id) => lib.sounds[id]).sort());
  });
  it('every sound of a section in one group; every group keeps one, or each sound the palettes name', () => {
    g.sections.forEach((sec) => {
      const all = sec.groups.flatMap((x) => x.ids);
      expect(new Set(all).size, sec.id).toBe(all.length);
      sec.groups.forEach((grp) => {
        expect(grp.keep.length >= 1, sec.id).toBe(true);
        grp.keep.forEach((id) => expect(grp.ids, sec.id).toContain(id));
        const named = grp.ids.filter((id) => M.roleOf(id));
        if (sec.id !== 'breathy') expect(grp.keep.length, sec.id + ' ' + grp.ids.join()).toBe(Math.max(1, named.length));
      });
    });
  });
  it('the same-job sets: every sound of section 5\'s sets, each group within the distance', () => {
    const pairs = section('pairs').groups;
    expect(pairs.flatMap((x) => x.ids).sort()).toEqual(P.PAIRS.flat().filter((id) => lib.sounds[id]).sort());
    pairs.forEach((grp) => grp.ids.forEach((a) => grp.ids.forEach((b) => {
      expect(M.distance(g.measures[a], g.measures[b]) <= g.distance + 1e-12, a + ' ' + b).toBe(true);
    })));
  });
});
