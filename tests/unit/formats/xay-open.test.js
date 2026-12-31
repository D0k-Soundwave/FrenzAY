// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-042, FMT-016, FMT-029, NFR-011. Opening a .xay (foundation.md 2.3: everything the app saves, it
// loads back): the one project reader (core.readProjectReady) takes the .xay's bytes through the one .xay
// reader and gives what it gives for a project file, so Open, a file drop, Open recent, a shared link and
// restore all open one. Every shipped song and every test song, written for each machine and read again:
// the song equals the project file's song, field by field (0 differences); a damaged file is refused with
// a sentence.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const G = require('../../helpers/foundation-guard.js');

G.shippedSongs();
const MS = require('../../helpers/mixed-songs.js');
const App = load('src/formats/xay.js');
load('src/formats/xay-read.js');
const F = App.formats;
const core = App.core;
App.load = () => Promise.resolve();
const SONGS = MS.songs();
const MACHINES = ['ZX128', 'PENTAGON'];
const viaProject = (s) => core.readProject(core.writeProject(s).bytes);

describe('a .xay opens through the project reader (FMT-042)', () => {
  for (const [name, song] of SONGS) {
    for (const machine of MACHINES) {
      it(`${name}, ${machine}: the same song as the project file gives (0 differences)`, async () => {
        const x = F.writeXay(song, { target: machine });
        expect(x.ok).toBe(true);
        const r = await core.readProjectReady(x.bytes);
        expect(r.ok).toBe(true);
        expect(r.machine).toBe(machine);
        expect(JSON.stringify(r.song)).toBe(JSON.stringify(viaProject(song).song));
        expect(r.song.target.machine).toBe(song.target.machine);
      });
    }
  }
  it('the Open dialog offers the .xay beside the project endings, and the save ending list is unchanged', () => {
    expect(core.openableSongExtensions()).toEqual(core.projectFileExtensions().concat(['.xay']));
    expect(core.projectFileExtensions()).not.toContain('.xay');
  });
  it('a project file still opens as before, and a damaged .xay is refused with a sentence', async () => {
    const song = SONGS[0][1];
    expect((await core.readProjectReady(core.writeProject(song).bytes)).ok).toBe(true);
    const x = F.writeXay(song, { target: 'ZX128' }).bytes.slice();
    x[x.length - 3] ^= 0xff;
    const r = await core.readProjectReady(x);
    expect(r.ok).toBe(false);
    expect(typeof r.error).toBe('string');
    const cut = await core.readProjectReady(x.subarray(0, 9));
    expect(cut.ok).toBe(false);
  });
});
