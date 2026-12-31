// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-042, EXP-044, ENG-016. A .xay 2.0 plays as the app (src/formats/
// xay.js): for every shipped song and every test song on both machines, the
// .xay is saved and reopened; the song data the file holds, loaded where a
// program puts it beside the one complete player's Player only build of the
// reopened song, plays on the Z80 core every frame of the engine's sequence
// of the reopened song (the song and its loop twice more).
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const z80 = require('../helpers/z80-harness.js');
const G = require('../helpers/foundation-guard.js');
const MS = require('../helpers/mixed-songs.js');

G.shippedSongs();
const App = load('src/formats/xay.js');
load('src/formats/xay-read.js');
const F = App.formats;
const core = App.core;
const MACHINES = { ZX128: '128k', PENTAGON: 'pentagon' };
const AT = 50000;

function engine(song, machine) {
  const p = core.sequenceSong(F.songOnMachine(JSON.parse(JSON.stringify(core.loopCut(song))), machine));
  return p.playsOnce ? p.frames : MS.threePasses(p.frames, p.loopFrame);
}

describe('every .xay 2.0 reopened plays every frame as the engine on the one player', () => {
  for (const [id, song] of MS.songs()) {
    for (const machine of Object.keys(MACHINES)) {
      it(`${id} on ${machine}`, () => {
        const r = F.readXaySong(F.writeXay(song, { target: machine }).bytes);
        expect(r.ok).toBe(true);
        const player = F.buildGame(core.loopCut(r.song), { target: machine, what: 'player', songAddress: AT });
        expect(player.ok).toBe(true);
        const want = engine(r.song, machine);
        const m = z80.createMachine({ model: MACHINES[machine] });
        m.load(player.address, player.bin);
        m.load(AT, r.data);
        m.call(player.entries.start);
        const frames = [];
        for (let k = 0; k < want.length; k++) frames.push(z80.snapshot(m.ay.regs, m.call(player.entries.play).writes));
        MS.sameFrames(frames, want, id + ' ' + machine);
        expect(frames.length).toBe(want.length);
      });
    }
  }
});
