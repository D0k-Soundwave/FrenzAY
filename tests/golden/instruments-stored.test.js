// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-032, ENG-016, EXP-008. Every reader of an instrument takes it as
// stored (core.instrumentForm.toStored: its form's lanes and the label
// naming its editor) as it takes it today. Each song of the foundation guard
// with every instrument as stored plays the recorded register frames on the
// 128K and the Pentagon and makes the recorded .pt3, .psg, .ym, .vgm and
// .musicxml (or the same refusal), and the guard's quick songs every
// recorded Spectrum export; each other song the planner's guard holds (the
// Start songs, the Pro lesson song, the real PT3 files) plays and exports
// the same as with its instruments as the editors hold them. Only the
// project file is left out: it holds the song as in memory, so it changes
// with the shape (layout 23 is its own step).
'use strict';
const { describe, it, expect } = require('../helpers/harness.js');
const G = require('../helpers/foundation-guard.js');
const guard = require('../helpers/plan-guard.js');

const baseline = G.readBaseline();
if (!baseline) throw new Error('no baseline: run node tests/helpers/foundation-guard.js record');
const SHIPPED = G.shippedSongs();
const App = global.App;
const word = (m) => (m === 'ZX128' ? '128K' : 'Pentagon');

// The song with every instrument as stored.
function stored(song) {
  const A = App;
  const out = JSON.parse(JSON.stringify(song));
  out.samples = out.samples.map((s) => A.core.instrumentForm.toStored(s));
  return out;
}
// A record without the project file.
function withoutProject(rec) {
  const out = JSON.parse(JSON.stringify(rec));
  for (const part of ['quick', 'exports']) {
    if (!out[part] || !out[part].files) continue;
    for (const k of Object.keys(out[part].files)) if (k.startsWith('project ')) delete out[part].files[k];
  }
  return out;
}

describe('an instrument as stored: the shipped songs play and export as recorded', () => {
  for (const [id, song] of SHIPPED) {
    for (const machine of G.MACHINES) {
      const parts = G.QUICK_SONGS.includes(id) ? ['quick', 'exports'] : ['quick'];
      it(`${id} on the ${word(machine)}: every instrument as stored`, () => {
        const twin = stored(song);
        const A = App;
        expect(A.core.validateSong(twin), id + ': the song check').toEqual(A.core.validateSong(song));
        expect(twin.samples.every((s) => A.core.instrumentForm.isStored(s))).toBe(true);
        const was = withoutProject(baseline.songs[id][machine]);
        const now = withoutProject(G.measure(twin, machine, parts));
        const moved = parts.flatMap((p) => G.differences(was[p], now[p], p));
        if (moved.length) throw new Error(`${id} on the ${word(machine)}, what moved:\n  ` + moved.join('\n  '));
      });
    }
  }
});

describe('an instrument as stored: the other songs the guards hold play and export the same', () => {
  const shipped = new Set(SHIPPED.map((s) => s[0]));
  const others = guard.songs().filter(([id]) => !shipped.has(id) && !id.startsWith('starter ') && id !== 'demo');
  it('holds the Start songs, the Pro lesson song and the real PT3 files', () => {
    expect(others.some(([id]) => id.startsWith('Start '))).toBe(true);
    expect(others.some(([id]) => id.startsWith('pt3 '))).toBe(true);
    expect(others.some(([id]) => id === 'the Pro lesson song')).toBe(true);
  });
  for (const [id, song] of others) {
    for (const machine of G.MACHINES) {
      it(`${id} on the ${word(machine)}: every instrument as stored`, () => {
        const was = withoutProject(G.measure(song, machine, ['quick']));
        const now = withoutProject(G.measure(stored(song), machine, ['quick']));
        const moved = G.differences(was.quick, now.quick, 'quick');
        if (moved.length) throw new Error(`${id} on the ${word(machine)}, what moved:\n  ` + moved.join('\n  '));
      });
    }
  }
});
