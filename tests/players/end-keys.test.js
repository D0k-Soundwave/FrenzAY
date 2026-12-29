// SPDX-License-Identifier: GPL-3.0-or-later
// The keys that end or stop a song on a tape (EXP-015, D0k 29 December
// 2026): ENTER, SPACE or BREAK (CAPS SHIFT and SPACE) and no other key. A
// song that plays once goes silent at its end and keeps its picture until
// one of them is pressed, then returns to BASIC; a looping song stops on
// the same keys; a key still held from loading never counts until it is
// let go and pressed again. After an end key the chip is silent at once
// and the program returns to BASIC only once ENTER and SPACE are both let
// go, so BASIC never sees BREAK still held: every end key gives the same
// return. Each player's program (compact, stream, mixed) run from the
// tape's first block in the test-only Spectrum, with keys read by
// half-row. REQ: EXP-015, NFR-011.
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
// What BASIC is given back: returned or not, the frame it returned in, BC,
// every frame's chip, and the registers and stack a return leaves.
function ret(run) {
  const s = run.machine.cpu.getState();
  return { returned: run.returned, frames: run.frames, value: run.value, sp: s.sp, iy: s.iy, iff1: s.iff1, imode: s.imode };
}

describe('a looping song stops on ENTER, SPACE or BREAK only', () => {
  for (const form of FORMS) {
    it(`${form}: ENTER, SPACE and CAPS SHIFT + SPACE end it; Q, A, CAPS SHIFT and SYMBOL SHIFT do not`, () => {
      const r = tap(pt3('summer.pt3'), form);
      for (const keys of ENDS) {
        const run = z80.runTap(r.bytes, { frames: 300, press: press(keys, 100, 110) });
        expect(run.returned, form + ' ' + keys.join('+')).toBe(true);
        expect(run.frames.length, form + ' ' + keys.join('+')).toBeLessThan(115);
        expect(chip(run.frames[run.frames.length - 1])).toEqual(SILENT);
      }
      for (const keys of NOT) {
        const run = z80.runTap(r.bytes, { frames: 300, press: press(keys, 100, 300) });
        expect(run.returned, form + ' ' + keys.join('+')).toBe(false);
      }
    });
    it(`${form}: an end key held stops the song at once and returns to BASIC only once let go`, () => {
      const r = tap(pt3('summer.pt3'), form);
      for (const keys of ENDS) {
        const held = z80.runTap(r.bytes, { frames: 300, press: press(keys, 100, 400) });
        expect(held.returned, form + ' ' + keys.join('+')).toBe(false);
        // silent from the frame after the key is read to the last
        for (const f of held.frames.slice(102)) expect(chip(f), form + ' ' + keys.join('+')).toEqual(SILENT);
        const run = z80.runTap(r.bytes, { frames: 300, press: press(keys, 100, 150) });
        expect(run.returned, form + ' ' + keys.join('+')).toBe(true);
        expect(run.frames.length, form + ' ' + keys.join('+')).toBeGreaterThan(148);
        expect(run.frames.length, form + ' ' + keys.join('+')).toBeLessThan(153);
      }
    });
    it(`${form}: CAPS SHIFT + SPACE held through the return gives the same return as ENTER`, () => {
      const r = tap(pt3('summer.pt3'), form);
      const enter = ret(z80.runTap(r.bytes, { frames: 300, press: press(['ENTER'], 100, 150) }));
      expect(enter.returned).toBe(true);
      for (const keys of [['SPACE'], ['CAPS', 'SPACE']]) {
        const run = ret(z80.runTap(r.bytes, { frames: 300, press: press(keys, 100, 150) }));
        expect(run, form + ' ' + keys.join('+')).toEqual(enter);
      }
      // CAPS SHIFT let go first, SPACE still held: still no return until SPACE goes
      const late = ret(z80.runTap(r.bytes, { frames: 300, press: press(['CAPS'], 100, 120).concat(press(['SPACE'], 100, 150)) }));
      expect(late).toEqual(enter);
    });
    it(`${form}: a key held from loading does not stop it until let go and pressed again`, () => {
      const r = tap(pt3('summer.pt3'), form);
      const still = z80.runTap(r.bytes, { frames: 300, press: press(['ENTER'], 0, 400) });
      expect(still.returned).toBe(false);
      const run = z80.runTap(r.bytes, { frames: 400, press: press(['ENTER'], 0, 6).concat(press(['SPACE'], 200, 210)) });
      expect(run.returned).toBe(true);
      expect(run.frames.length).toBeGreaterThan(205);
      expect(run.frames.length).toBeLessThan(215);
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
        const run = z80.runTap(r.bytes, { frames: n + 100, press: press(keys, n + 20, n + 30) });
        expect(run.returned, form + ' ' + keys.join('+')).toBe(true);
        expect(run.frames.length).toBeGreaterThan(n + 25);
        expect(run.frames.length).toBeLessThan(n + 35);
      }
    });
    it(`${form}: after its end an end key held returns only once let go, the same return for each`, () => {
      const r = tap(once(pt3('summer.pt3')), form);
      const n = r.spectrum.frames.length;
      const enter = ret(z80.runTap(r.bytes, { frames: n + 100, press: press(['ENTER'], n + 20, n + 60) }));
      expect(enter.returned).toBe(true);
      expect(enter.frames.length).toBeGreaterThan(n + 58);
      expect(enter.frames.length).toBeLessThan(n + 63);
      for (const keys of [['SPACE'], ['CAPS', 'SPACE']]) {
        const held = z80.runTap(r.bytes, { frames: n + 100, press: press(keys, n + 20, n + 200) });
        expect(held.returned, form + ' ' + keys.join('+')).toBe(false);
        const run = ret(z80.runTap(r.bytes, { frames: n + 100, press: press(keys, n + 20, n + 60) }));
        expect(run, form + ' ' + keys.join('+')).toEqual(enter);
      }
    });
    it(`${form}: a key held from loading through its end does not end it until let go and pressed again`, () => {
      const r = tap(once(pt3('summer.pt3')), form);
      const n = r.spectrum.frames.length;
      const held = z80.runTap(r.bytes, { frames: n + 100, press: press(['ENTER'], 0, n + 100) });
      expect(held.returned).toBe(false);
      const run = z80.runTap(r.bytes, { frames: n + 100, press: press(['ENTER'], 0, n + 20).concat(press(['ENTER'], n + 50, n + 60)) });
      expect(run.returned).toBe(true);
      expect(run.frames.length).toBeGreaterThan(n + 55);
      expect(run.frames.length).toBeLessThan(n + 65);
    });
  }
});
