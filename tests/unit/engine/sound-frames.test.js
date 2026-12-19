// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-032, FMT-029, ENG-008. The frames fixture: the register frames of
// every sound of the library, the parts' sounds, the instrument chips and
// every kit drum, on the 128K and the Pentagon, at every note length the test
// songs and starters use, recorded from the code as it was before the one
// sound form (tests/helpers/sound-frames.js). Today's code plays against it,
// so that the work after it, which takes the old path away, can be checked
// register for register against what the app played before. A change to how
// a sound plays fails here; re-recording is a deliberate act in a commit of
// its own.
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const S = require('../../helpers/sound-frames.js');

const fixture = S.read();
const NAME = { ZX128: '128K', PENTAGON: 'Pentagon' };

// The first frame at which two lists differ, as text, or null.
function firstDifference(want, got) {
  if (want.length !== got.length) return 'the frame count: fixture ' + want.length + ', played ' + got.length;
  const at = want.findIndex((x, i) => x !== got[i]);
  return at === -1 ? null : 'frame ' + at + ': fixture ' + want[at] + ', played ' + got[at];
}

describe('the frames fixture is there and whole', () => {
  it('is recorded', () => {
    expect(fixture !== null).toBe(true);
  });
  const groups = S.groups();
  it('holds a group for every sound, kit drum and instrument chip, and nothing else', () => {
    expect(Object.keys(fixture.groups).sort()).toEqual(groups.map((g) => g.key).sort());
  });
  it('holds both machines for each', () => {
    expect(fixture.machines).toEqual(S.MACHINES);
    expect(Object.keys(fixture.groups).every((k) => fixture.groups[k].length === S.MACHINES.length)).toBe(true);
  });
  it('holds every length the test songs and starters use, for the middle note of every library sound', () => {
    const g = groups.filter((x) => x.key.indexOf('library ') === 0 && x.lengths.length > 3)[0];
    expect(g.lengths.length).toBe(70);
    expect(g.lengths.indexOf(267) !== -1 && g.lengths.indexOf(4) !== -1).toBe(true);
  });
  it('has sounding frames in every group (a recording of silence would prove nothing)', () => {
    const silent = groups.filter((g) => fixture.groups[g.key].every((m) => S.expand(m, Math.max.apply(null, g.lengths)).every((x) => x.split(',')[1] === '0')));
    expect(silent.map((g) => g.key)).toEqual([]);
  });
});

describe('today\'s code plays the fixture, frame for frame', () => {
  if (!fixture) return;
  const groups = S.groups();
  S.MACHINES.forEach((machine, mi) => {
    // One test per kind, so a failure names the sound and the length.
    [['tone', 'library and part sounds'], ['instrument', 'instrument chips'], ['drum', 'kit drums']].forEach(([kind, what]) => {
      it(what + ' on the ' + NAME[machine], () => {
        const bad = [];
        let played = 0;
        groups.filter((g) => g.kind === kind).forEach((g) => {
          g.lengths.forEach((n) => {
            const c = S.caseOf(g, n);
            const d = firstDifference(S.expand(fixture.groups[g.key][mi], n), S.play(c, machine));
            played++;
            if (d && bad.length < 10) bad.push(g.key + ' length ' + n + ', ' + d);
          });
        });
        expect(played > 0).toBe(true);
        expect(bad).toEqual([]);
      });
    });
  });
});
