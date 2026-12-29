// SPDX-License-Identifier: GPL-3.0-or-later
// The keys that end or stop a song on a tape (EXP-015, D0k 29 December
// 2026): ENTER, SPACE or BREAK (CAPS SHIFT and SPACE) and no other key. A
// song that plays once goes silent at its end and keeps its picture until
// one of them is pressed, then returns to BASIC; a looping song stops on
// the same keys; a key still held from loading never counts until it is
// let go and pressed again. Each player's program (compact, stream, mixed)
// run from the tape's first block in the test-only Spectrum, with keys
// read by half-row. REQ: EXP-015, NFR-011.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const z80 = require('../helpers/z80-harness.js');
const G = require('../helpers/foundation-guard.js');
const { pt3 } = require('../helpers/golden-songs.js');

G.shippedSongs();
const App = global.App;
load('src/identity.js');
load('src/formats/pt3.js');
load('src/formats/mixed.js');
load('src/formats/tape.js');
const F = App.formats;

const FORMS = ['compact', 'stream', 'mixed'];
const SILENT = [0x3f, 0, 0, 0];
const ENDS = [['ENTER'], ['SPACE'], ['CAPS', 'SPACE']];
const NOT = [['Q'], ['A'], ['CAPS'], ['SYMBOL']];
const press = (names, from, to) => names.map((n) => [from, to, n]);

function once(song) {
  const s = JSON.parse(JSON.stringify(song));
  App.core.setPlaysOnce(s, true);
  return s;
}
function tap(song, form) {
  const r = F.exportTap(song, { target: 'ZX128', name: 'x', form });
  expect(r.ok, form + ': ' + r.error).toBe(true);
  expect(r.form).toBe(form);
  return r;
}
const chip = (f) => [f[7], f[8], f[9], f[10]];

describe('a looping song stops on ENTER, SPACE or BREAK only', () => {
  for (const form of FORMS) {
    it(`${form}: ENTER, SPACE and CAPS SHIFT + SPACE end it; Q, A, CAPS SHIFT and SYMBOL SHIFT do not`, () => {
      const r = tap(pt3('summer.pt3'), form);
      for (const keys of ENDS) {
        const run = z80.runTap(r.bytes, { frames: 300, press: press(keys, 100, 300) });
        expect(run.returned, form + ' ' + keys.join('+')).toBe(true);
        expect(run.frames.length, form + ' ' + keys.join('+')).toBeLessThan(105);
        expect(chip(run.frames[run.frames.length - 1])).toEqual(SILENT);
      }
      for (const keys of NOT) {
        const run = z80.runTap(r.bytes, { frames: 300, press: press(keys, 100, 300) });
        expect(run.returned, form + ' ' + keys.join('+')).toBe(false);
      }
    });
    it(`${form}: a key held from loading does not stop it until let go and pressed again`, () => {
      const r = tap(pt3('summer.pt3'), form);
      const still = z80.runTap(r.bytes, { frames: 300, press: press(['ENTER'], 0, 400) });
      expect(still.returned).toBe(false);
      const run = z80.runTap(r.bytes, { frames: 400, press: press(['ENTER'], 0, 6).concat(press(['SPACE'], 200, 400)) });
      expect(run.returned).toBe(true);
      expect(run.frames.length).toBeGreaterThan(195);
      expect(run.frames.length).toBeLessThan(205);
    });
  }
});

describe('a song that plays once waits at its end, silent, for ENTER, SPACE or BREAK', () => {
  for (const form of FORMS) {
    it(`${form}: silent and waiting after its last frame; Q, A, CAPS SHIFT and SYMBOL SHIFT do not end it; the end keys do`, () => {
      const r = tap(once(pt3('summer.pt3')), form);
      const n = r.spectrum.frames.length;
      const wait = z80.runTap(r.bytes, { frames: n + 100 });
      expect(wait.returned).toBe(false);
      expect(chip(wait.frames[wait.frames.length - 1])).toEqual(SILENT);
      // the picture stays: the screen as loaded, the song bar at its end
      for (const keys of NOT) {
        const run = z80.runTap(r.bytes, { frames: n + 100, press: press(keys, n + 20, n + 100) });
        expect(run.returned, form + ' ' + keys.join('+')).toBe(false);
      }
      for (const keys of ENDS) {
        const run = z80.runTap(r.bytes, { frames: n + 100, press: press(keys, n + 20, n + 100) });
        expect(run.returned, form + ' ' + keys.join('+')).toBe(true);
        expect(run.frames.length).toBeGreaterThan(n + 15);
        expect(run.frames.length).toBeLessThan(n + 25);
      }
    });
    it(`${form}: a key held from loading through its end does not end it until let go and pressed again`, () => {
      const r = tap(once(pt3('summer.pt3')), form);
      const n = r.spectrum.frames.length;
      const held = z80.runTap(r.bytes, { frames: n + 100, press: press(['ENTER'], 0, n + 100) });
      expect(held.returned).toBe(false);
      const run = z80.runTap(r.bytes, { frames: n + 100, press: press(['ENTER'], 0, n + 20).concat(press(['ENTER'], n + 50, n + 100)) });
      expect(run.returned).toBe(true);
      expect(run.frames.length).toBeGreaterThan(n + 45);
      expect(run.frames.length).toBeLessThan(n + 55);
    });
  }
});
