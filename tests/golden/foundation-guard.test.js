// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: ENG-016, EXP-008. The foundation guard, quick part. D0k, 12 December
// 2026: the structure for later machines goes in from the ground up, and a
// ZX Spectrum 128K or Pentagon song never grows by a byte or slows by a
// T-state because of it. On the 128K and the Pentagon, the app's output
// today must be what the baseline recorded:
//   - for every shipped song (the demo, the examples, the starter tunes):
//     the stream of chip register frames the engine plays (a hash), and the
//     project file, .psg, .ym, .vgm, .musicxml, and PT3 where it is offered
//     (else the reason it is not), by length and a hash of the bytes;
//   - for the demo and two starter tunes (QUICK_SONGS in the helper): every
//     Spectrum export: the .xay, and in each song form (smallest, compact,
//     stream) the .tap, .tzx, .asm and bare binaries, by length and hash,
//     and the builds behind the .tap and the .asm: the form chosen, the
//     player size, the working memory, the song data size, the block size
//     and the slowest frame in T-states as the game build counts it;
//   - the project files: every shipped song saved and opened again plays the
//     same frames as the song, and the older layouts' saved files the tests
//     keep (layouts 1, 2, 3 and 5) open and play the same frames as recorded.
// Growing fails, and so does shrinking: a deliberate improvement re-records
// the baseline in a commit of its own, with the reason in its message:
//
//   node tests/helpers/foundation-guard.js record
//
// The full part, tests/golden/foundation-guard-full.test.js, checks the
// Spectrum exports of the other shipped songs, and for every song the
// rendered WAV and each form's player run on the Z80. The split is by time:
// every Spectrum export fits the song to the compact form first, about 0.6 s
// a song and machine (measured 12 December 2026). The measurements and the
// recorder: tests/helpers/foundation-guard.js.
'use strict';
const { describe, it, expect } = require('../helpers/harness.js');
const G = require('../helpers/foundation-guard.js');

const baseline = G.readBaseline();
if (!baseline) throw new Error('no baseline: run node tests/helpers/foundation-guard.js record');
const songs = G.shippedSongs();
const word = (m) => (m === 'ZX128' ? '128K' : 'Pentagon');

// The parts of one song on one machine against the baseline.
function check(id, song, machine, parts) {
  const was = baseline.songs[id] && baseline.songs[id][machine];
  if (!was) throw new Error(`${id} on the ${word(machine)}: not in the baseline`);
  const now = G.measure(song, machine, parts);
  const moved = parts.flatMap((p) => G.differences(was[p], now[p], p));
  if (moved.length) throw new Error(`${id} on the ${word(machine)}, what moved:\n  ` + moved.join('\n  '));
}

describe('the foundation guard: the shipped songs are the ones recorded', () => {
  it('the same songs as the baseline, none added or taken out', () => {
    expect(songs.map((s) => s[0])).toEqual(Object.keys(baseline.songs));
  });
  it('the songs whose Spectrum exports are checked here are shipped songs', () => {
    for (const id of G.QUICK_SONGS) expect(songs.some((s) => s[0] === id), id).toBe(true);
  });
});

describe('the foundation guard: every shipped song plays and saves as recorded on both machines', () => {
  for (const [id, song] of songs) {
    for (const machine of G.MACHINES) {
      it(`${id} on the ${word(machine)}: register frames, project file, PC files${G.QUICK_SONGS.includes(id) ? ', every Spectrum export' : ''}`,
        () => check(id, song, machine, G.QUICK_SONGS.includes(id) ? ['quick', 'exports'] : ['quick']));
    }
  }
});

describe('the foundation guard: project files open and play as recorded', () => {
  const files = G.projectFiles(songs);
  it('the same project files as the baseline', () => {
    expect(files.map((f) => f[0])).toEqual(Object.keys(baseline.projects));
  });
  for (const [name, text] of files) {
    it(`${name}: opens and plays the recorded frames on both machines`, () => {
      const now = G.playProject(text);
      const moved = G.differences(baseline.projects[name], now);
      if (moved.length) throw new Error(`${name}, what moved:\n  ` + moved.join('\n  '));
      // A shipped song saved and opened again plays as the song itself.
      if (name.startsWith('shipped ')) {
        const id = name.slice('shipped '.length);
        for (const machine of G.MACHINES) {
          expect(now[machine], `${name} on the ${word(machine)}: the frames of the saved song`).toBe(baseline.songs[id][machine].quick.frames.sha);
        }
      }
    });
  }
});
