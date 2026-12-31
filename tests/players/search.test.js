// SPDX-License-Identifier: GPL-3.0-or-later
// The combination search (docs/specs/compact-player-spec.md 15.7 and 15.8
// test 3): the form kept is never larger, by EXP-008's order (memory while
// playing, then file; Pro can put the file first), than any combination of
// the XAY 1.5 items, each with the register writes unrolled or in a loop
// within the time limit; and the ready check lists what was used.
// REQ: EXP-008, NFR-005.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const { readdirSync } = require('node:fs');
const { fixture, pt3 } = require('../helpers/golden-songs.js');

const App = load('src/formats/game.js');
const F = App.formats;
const PT3 = readdirSync('tests/golden/pt3').filter((f) => f.endsWith('.pt3')).sort();
const SONGS = PT3.map((f) => [f, pt3(f)]).concat([['ornaments', fixture('ornaments')], ['effects', fixture('effects')]]);
const ITEMS = [{ rule: true }, { endings: true }, { shifted: true }, { form: { numbered: true } }, { form: { counts: true } }];
const LIMIT = 0.15 * 70908;

// Every combination, worked out here on its own: { memory, file, ok }.
function everyCombination(song, game) {
  const out = [];
  for (let mask = 0; mask < 32; mask++) {
    const opts = { target: 'ZX128', form: {} };
    ITEMS.forEach((it, i) => { if (mask & (1 << i)) { if (it.form) Object.assign(opts.form, it.form); else Object.assign(opts, it); } });
    const b = F.buildCompact(song, opts);
    if (!b.ok) continue;
    const u = F.compactUses(b.data, b.report.form);
    const sw = F.compactSwitches(u, { game, events: u.events }).concat(F.compactItems(u));
    for (const loop of [false, true]) {
      const p = F.buildPlayer('compact', { game, events: game && u.events, switches: loop ? sw.concat(['LOOPREGS']) : sw });
      if (loop) {
        const times = F.gameFrameTimes(Object.assign({}, p, { form: b.report.form }), b.data, b.frames.length * 2);
        if (Math.max(...times) + F.GAME.MARGIN > LIMIT) continue;
      }
      out.push({ memory: p.size + b.data.length + p.workSize, file: p.size + b.data.length });
    }
  }
  return out;
}

// Every Spectrum export plays the one complete player (EXP-044).
load('src/formats/mixed.js');

describe('the combination search (15.7)', () => {
  for (const [name, song] of SONGS) {
    it(`${name}: no combination of the items is smaller, memory first then file, nor file first then memory`, () => {
      const all = everyCombination(song, true);
      const best = F.bestCompact(song, { target: 'ZX128', game: true });
      const mine = { memory: best.memory, file: best.size };
      for (const c of all) {
        const smaller = c.memory < mine.memory || (c.memory === mine.memory && c.file < mine.file);
        expect(smaller, name + ' ' + JSON.stringify(c) + ' against ' + JSON.stringify(mine)).toBe(false);
      }
      const ff = F.bestCompact(song, { target: 'ZX128', game: true, fileFirst: true });
      for (const c of all) {
        const smaller = c.file < ff.size || (c.file === ff.size && c.memory < ff.memory);
        expect(smaller, name + ' file first').toBe(false);
      }
      expect(best.search.tried).toBeLessThan(65);
      if (best.items.includes('loopRegs')) expect(best.slowestT).toBeLessThan(LIMIT + 1);
    });
  }

  // The savings are the compact reference's search (15.7, EXP-044): named here.
  it('the .tap and the .asm ready checks list the savings used', () => {
    const song = pt3('moonlight.pt3');
    const tap = F.exportTap(song, { target: 'ZX128', name: 'x', form: 'compact' });
    const note = tap.notes.find((n) => n.id === 'xay-items');
    expect(note.values.items).toEqual(tap.spectrum.items);
    expect(note.values.items.length).toBeGreaterThan(0);
    const g = F.exportGame(song, { target: 'ZX128', t: (id) => id, form: 'compact' });
    expect(g.notes.find((n) => n.id === 'xay-items').values.items).toEqual(g.game.items);
  });
});
