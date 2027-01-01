// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: ENG-016, FMT-016, EXP-008, NFR-011. Our extended AY format family
// (foundation.md 2.2; ADR-0038; docs/format-reference.md 8.19): one
// shared base and a part for each machine.
//   The letter before AY is machine data: each Spectrum row of the machine
//     table holds X; a machine whose member is not yet named holds none.
//   The base writes the head (letter, A, Y, version, layout byte) from the
//     machine's row and reads it back to the machine parts the letter
//     names; a damaged head gives a plain sentence, never a throw.
//   A member added in a test only (a 1 MHz chip at 60 frames a second,
//     letter T) writes and reads back a song with no code outside the
//     test: the head is its own, and the song data read back plays every
//     frame as the app plays the song on that machine (its note table for
//     the 1 MHz clock, its speeds for 60 frames a second).
//   The chip clock comes from the machine row: the WAV, YM and VGM writers
//     type no clock of their own.
'use strict';
const fs = require('node:fs');
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { songWith, sound } = require('../../helpers/compact-songs.js');
const { appFrames, same } = require('../../helpers/golden-songs.js');
const { xayFrames } = require('../../helpers/player-runs.js');

const App = load('src/formats/game.js');
load('src/formats/wav.js');
load('src/formats/ym.js');
load('src/formats/vgm.js');
load('src/formats/xay.js');
const F = App.formats;
const core = App.core;
const machines = core.machines;
const fam = F.ayFamily;

const bytesOf = (text) => Array.from(text, (c) => c.charCodeAt(0));
function tune() {
  return songWith(core, { A: { 0: { note: 48, sample: 1 }, 4: { note: 52 }, 8: { note: 55 }, 12: { note: 60 } }, B: { 0: { note: 36, sample: 1 } } },
    { rows: 16, samples: [sound([{ volume: 15 }, { volume: 12 }, { volume: 9 }], 2)] });
}

describe('the letter before AY is machine data', () => {
  it('every Spectrum row holds X, every other row none', () => {
    for (const r of machines.all()) {
      if (r.pipeline === 'spectrum') expect(r.formatLetter, r.id).toBe('X');
      else expect(r.formatLetter, r.id).toBe(null);
    }
    expect(fam.letterOf('ZX128')).toBe('X');
    expect(fam.letterOf('PENTAGON')).toBe('X');
    expect(fam.letterOf('NEXT')).toBe(null);
    expect(fam.letterOf('NO_SUCH_MACHINE')).toBe(null);
  });
  it('a row\'s letter is one capital letter', () => {
    for (const bad of ['x', 'XY', '1', 7, '']) {
      expect(() => machines.add({ id: 'BADLETTER', name: 'Bad', release: 'later', chip: 'AY', chipClock: 1000000, frameRate: 50, formatLetter: bad }), String(bad)).toThrow(RangeError);
    }
    expect(machines.machine('BADLETTER')).toBe(null);
  });
  it('the machine part is the row\'s clock and frame rate; X names the 128K and the Pentagon', () => {
    expect(fam.part('ZX128')).toEqual({ machine: 'ZX128', letter: 'X', clock: machines.chipClock('ZX128'), frameRate: core.frameRate('ZX128') });
    expect(fam.members('X').map((p) => p.machine)).toEqual(['ZX128', 'PENTAGON']);
    expect(fam.members('Q')).toEqual([]);
  });
});

describe('the head: written from the machine row, read back to its machine parts', () => {
  it('head(machine, version, layout) is the letter, A, Y, the version and the layout byte', () => {
    expect(Array.from(fam.head('ZX128', 0x15, 0))).toEqual(bytesOf('XAY').concat([0x15, 0]));
    expect(Array.from(fam.head('PENTAGON', 0x1a, 3))).toEqual(bytesOf('XAY').concat([0x1a, 3]));
    expect(Array.from(fam.head('ZX2A', 0x18, 1))).toEqual(bytesOf('XAY').concat([0x18, 1]));
    expect(() => fam.head('NEXT', 0x15, 0)).toThrow(RangeError);
  });
  it('a written .xay reads back to the X member and version 2.0, and its song data plays as the app, on both machines', () => {
    expect(F.readXay).toBe(fam.read);
    for (const m of ['ZX128', 'PENTAGON']) {
      const x = F.writeXay(tune(), { target: m });
      expect(x.ok, m).toBe(true);
      const back = F.readXay(x.bytes);
      expect(back.ok, m).toBe(true);
      expect(back.letter).toBe('X');
      expect(back.machines).toEqual(['ZX128', 'PENTAGON']);
      expect(back.parts).toEqual(fam.members('X'));
      expect(back.version).toBe(x.bytes[3]);
      expect(back.version).toBe(0x20);
      const want = appFrames(tune(), m);
      same(xayFrames(x.bytes, m, want.length).frames, want, '.xay on the ' + m);
    }
  });
  it('a damaged head gives a plain sentence, never a throw', () => {
    const cases = [null, undefined, 7, 'XAY', [], bytesOf('XAY'), bytesOf('XAY').concat([0x15]),
      bytesOf('XBY').concat([0x15, 0]), bytesOf('xAY').concat([0x15, 0]), bytesOf('QAY').concat([0x15, 0]), bytesOf('@AY').concat([0x15, 0]),
      bytesOf('XAY').concat([0x16, 0]), bytesOf('XAY').concat([0x1c, 0]), bytesOf('XAY').concat([0x14, 0]),
      bytesOf('XAY').concat([0x15, 8]), bytesOf('XAY').concat([0x15, 0x40]), bytesOf('XAY').concat([0x15, 0xc0]),
      // Version 2.0 (FMT-042) has the machine byte's bit alone: no other layout.
      bytesOf('XAY').concat([0x20, 7]), bytesOf('XAY').concat([0x20, 0]), bytesOf('XAY').concat([0x20, 9])];
    for (const c of cases) {
      const input = Array.isArray(c) ? Uint8Array.from(c) : c;
      let r;
      expect(() => { r = F.readXay(input); }, JSON.stringify(c)).not.toThrow();
      expect(r.ok, JSON.stringify(c)).toBe(false);
      expect(typeof r.error === 'string' && r.error.length > 0, JSON.stringify(c)).toBe(true);
    }
    for (const v of fam.VERSIONS) expect(F.readXay(Uint8Array.from(bytesOf('XAY').concat([v, v >= 0x20 ? 8 : 7]))).ok, v.toString(16)).toBe(true);
  });
});

describe('a member added in a test only: its head, its frames, and the one player\'s machines', () => {
  // A 1 MHz chip at 60 frames a second (3,000,000 / 50,000), letter T.
  const ROW = { id: 'FAMILY_T', name: 'Family test member', release: '1', chip: 'AY', chipClock: 1000000,
    frame: { by: 'screen', cpuClock: 3000000, tstates: 50000 }, formatLetter: 'T' };
  it('its head is its own and reads back to its parts; the app plays a song at its frame rate; the one player\'s .xay is for the Spectrum machines only, refused with the reason', () => {
    machines.add(ROW);
    let x;
    try {
      expect(core.frameRate('FAMILY_T')).toBe(60);
      const song = tune();
      // 7.25 frames a row at 60 a second: speeds 7, 7, 7, 8 (EDT-020).
      song.bpm = 3600 / 29;
      x = { bytes: fam.head('FAMILY_T', 0x20, 8) };
      expect(Array.from(x.bytes.subarray(0, 3))).toEqual(bytesOf('TAY'));
      const back = F.readXay(x.bytes);
      expect(back.ok).toBe(true);
      expect(back.letter).toBe('T');
      expect(back.machines).toEqual(['FAMILY_T']);
      expect(back.parts).toEqual([{ machine: 'FAMILY_T', letter: 'T', clock: 1000000, frameRate: 60 }]);
      const want = appFrames(song, 'FAMILY_T');
      // Three passes of 16 rows at 7.25 frames a row.
      expect(want.length).toBe(3 * 116);
      // The one player (EXP-044) is a Spectrum player: its .xay refuses
      // another member, saying which machines it is for.
      const refused = F.writeXay(song, { target: 'FAMILY_T' });
      expect(refused.ok).toBe(false);
      expect(refused.id).toBe('export.spectrum.machine');
      expect(refused.values.machines).toEqual(['ZX128', 'PENTAGON']);
    } finally {
      machines.remove('FAMILY_T');
    }
    // With the member gone, its file is not one this app reads.
    expect(F.readXay(x.bytes).ok).toBe(false);
    expect(fam.members('T')).toEqual([]);
  });
});

describe('the chip clock comes from the machine row', () => {
  const tone = () => {
    const f = new Array(14).fill(0);
    f[0] = 200; f[7] = 0x3e; f[8] = 15; f[13] = core.frame.NO_WRITE;
    return Array.from({ length: 20 }, () => f.slice());
  };
  it('the WAV, YM and VGM writers type no chip clock of their own', () => {
    const clocks = machines.all().map((r) => r.chipClock).filter((c) => c > 0).map(String);
    for (const file of ['src/formats/wav.js', 'src/formats/ym.js', 'src/formats/vgm.js']) {
      const code = fs.readFileSync(file, 'utf8').split(/\r?\n/).map((l) => l.replace(/\/\/.*$/, '')).join('\n');
      for (const c of clocks) expect(new RegExp('(^|[^0-9.])' + c.replace('.', '\\.') + '(?![0-9])').test(code), file + ' ' + c).toBe(false);
      expect(/DEFAULT_CLOCK|ST_CLOCK/.test(code), file).toBe(false);
    }
  });
  it('with no clock given, each writes the reference machine\'s; the WAV writer the machine\'s it is given', () => {
    const ref = machines.clockOf();
    expect(ref).toBe(machines.listed()[0].chipClock);
    expect(Array.from(F.exportVGM(tone()).bytes)).toEqual(Array.from(F.exportVGM(tone(), { clock: ref }).bytes));
    expect(Array.from(F.exportYM(tone(), { lha: false }).bytes)).toEqual(Array.from(F.exportYM(tone(), { clock: ref, lha: false }).bytes));
    expect(Array.from(F.exportWAV(tone()).bytes)).toEqual(Array.from(F.exportWAV(tone(), { clock: ref }).bytes));
    const pentagon = machines.chipClock('PENTAGON');
    const own = F.exportWAV(tone(), { machine: 'PENTAGON' });
    expect(own.ok).toBe(true);
    expect(Array.from(own.bytes)).toEqual(Array.from(F.exportWAV(tone(), { machine: 'PENTAGON', clock: pentagon }).bytes));
    expect(Array.from(own.bytes)).not.toEqual(Array.from(F.exportWAV(tone(), { machine: 'PENTAGON', clock: ref }).bytes));
  });
  it('clockOf: a row\'s own clock, else the reference machine\'s', () => {
    expect(machines.clockOf('PENTAGON')).toBe(machines.chipClock('PENTAGON'));
    expect(machines.clockOf('NEXT')).toBe(machines.listed()[0].chipClock);
    expect(machines.clockOf(null)).toBe(machines.listed()[0].chipClock);
    expect(core.createSong({ rows: 1, target: { machine: 'NEXT' } }).target.clock).toBe(machines.listed()[0].chipClock);
  });
  it('a YM file with no clock of its own is read at the Atari ST row\'s clock', () => {
    // YM3!: the mark, then 14 interleaved registers of one frame.
    const b = Uint8Array.from(bytesOf('YM3!').concat(new Array(14).fill(0)));
    const r = F.importYM(b);
    expect(r.ok).toBe(true);
    expect(r.clock).toBe(machines.chipClock('ATARI_ST'));
    expect(r.clockAssumed).toBe(true);
  });
});
