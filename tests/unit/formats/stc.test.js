// SPDX-License-Identifier: GPL-3.0-or-later
// Spec: docs/specs/stc-spec.md (reading compiled Sound Tracker modules). REQ: FMT-014
// Small STC files built by hand from the specification's tables, and every
// STC song of the scene collection when a copy of it is on this computer.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const fs = require('node:fs');
const path = require('node:path');
const App = load('src/formats/stc.js');
const { importSTC, isSTC, stcCheck, stcReadings } = App.formats;
const { validateSong, renderRegisterFrames } = App.core;

const { line, build } = require('../../helpers/stc-file.js');

const loud = Array.from({ length: 32 }, (_, i) => line(15 - (i >> 1), i, true, 0, false, true));
const basic = {
  delay: 5,
  text: 'TEST TUNE',
  samples: [{ number: 1, lines: loud, repeat: 0, length: 0 }],
  positions: [[1, 0]],
  patterns: [{ number: 1, channels: [[0x61, 12, 0xff], [0x81, 0xff], [0x81, 0xff]] }]
};

describe('STC: header, tuning and positions', () => {
  const r = importSTC(build(basic));

  it('reads a hand-built file into a song the app accepts', () => {
    expect(r.ok).toBe(true);
    expect(validateSong(r.song).ok).toBe(true);
  });
  it('builds every block by address: the file\'s A, B and C at 1A, 1B and 1C (FMT-030)', () => {
    r.song.patterns.forEach((p) => expect(Object.keys(p.channels)).toEqual(['1A', '1B', '1C']));
    expect(typeof r.song.patterns[0].channels['1A'][0].note).toBe('number');
  });

  it('marks the key unknown: the file holds none (ruling of 6 December 2026)', () => {
    expect(r.song.keyUnknown).toBe(true);
  });
  it('takes the delay as the song speed, frames per row', () => {
    expect(r.song.speed).toBe(5);
  });
  it('plays the Sound Tracker note table as published, note 0 as C-1', () => {
    expect(r.song.tuning.kind).toBe('table');
    expect(r.song.tuning.firstNote).toBe(24);
    expect(r.song.tuning.periods.length).toBe(96);
    expect(r.song.tuning.periods[0]).toBe(0xef8);
    expect(r.song.tuning.periods[12]).toBe(0x77c);
    expect(r.song.tuning.periods[95]).toBe(0x00f);
  });
  it('reads the positions list as its length less one, then pattern number and transposition', () => {
    const two = importSTC(build(Object.assign({}, basic, { positions: [[1, 0], [1, 0], [1, 0]] })));
    expect(two.song.positions).toEqual([0, 0, 0]);
  });
  it('says the song may sound slightly different from the original', () => {
    expect(r.report.notes.some((n) => n.id === 'approx')).toBe(true);
  });
  it('knows an STC file by its shape and refuses other bytes', () => {
    expect(isSTC(build(basic))).toBe(true);
    expect(isSTC(new TextEncoder().encode('ProTracker 3.6 compilation of something long enough'))).toBe(false);
    expect(importSTC(new Uint8Array([1, 2, 3])).ok).toBe(false);
  });
});

describe('STC: samples', () => {
  const lines = Array.from({ length: 32 }, (_, i) => line(i % 16, 0x123, i % 2 === 0, i, i === 3, i !== 4));
  const withRepeat = Object.assign({}, basic, { samples: [{ number: 1, lines: lines, repeat: 5, length: 4 }] });
  // The instrument's table lines (an imported instrument is held as lanes, FMT-032).
  const smp = App.core.instrumentForm.tableLines(importSTC(build(withRepeat)).song.samples[0]);

  it('reads a line: volume, noise period, tone and noise switches', () => {
    expect(smp.frames[4].volume).toBe(4);
    expect(smp.frames[4].noise).toBe(true);
    expect(smp.frames[4].noiseOffset).toBe(4);
    expect(smp.frames[3].tone).toBe(false);
    expect(smp.frames[5].tone).toBe(true);
    expect(smp.frames[5].noise).toBe(false);
  });
  it('a noise period of 16 to 31 still reaches the chip as itself', () => {
    expect(smp.frames[20].noiseOffset & 0x1f).toBe(0);   // noise off on line 20: no offset kept
    const all = Array.from({ length: 32 }, (_, i) => line(15, 0, false, i, false, false));
    const s = App.core.instrumentForm.tableLines(importSTC(build(Object.assign({}, basic, { samples: [{ number: 1, lines: all, repeat: 0, length: 0 }] }))).song.samples[0]);
    for (let i = 0; i < 32; i++) expect(s.frames[i].noiseOffset & 0x1f).toBe(i);
  });
  it('reads the 12-bit pitch shift, added to the period when bit 5 is set and taken from it when clear', () => {
    expect(smp.frames[0].pitch).toBe(0x123);
    expect(smp.frames[1].pitch).toBe(-0x123);
  });
  it('plays all 32 lines, then the repeat from line (position - 1) for its length, again and again', () => {
    expect(smp.frames.length).toBe(36);
    expect(smp.loop).toBe(32);
    for (let k = 0; k < 4; k++) expect(smp.frames[32 + k]).toEqual(smp.frames[4 + k]);
  });
  it('a repeat that runs past line 32 carries on from line 0', () => {
    const s = App.core.instrumentForm.tableLines(importSTC(build(Object.assign({}, basic, { samples: [{ number: 1, lines: lines, repeat: 31, length: 4 }] }))).song.samples[0]);
    expect(s.frames.length).toBe(36);
    expect(s.frames[32]).toEqual(s.frames[30]);
    expect(s.frames[33]).toEqual(s.frames[31]);
    expect(s.frames[34]).toEqual(s.frames[0]);
  });
  it('a repeat position of 0 leaves the channel silent after the last line', () => {
    const s = App.core.instrumentForm.tableLines(importSTC(build(basic)).song.samples[0]);
    expect(s.frames.length).toBe(33);
    expect(s.loop).toBe(32);
    expect(s.frames[32].volume).toBe(0);
    expect(s.frames[32].tone).toBe(false);
    expect(s.frames[32].noise).toBe(false);
    expect(s.frames[32].env).toBe(false);
  });
  it('lets the envelope through on every line (the envelope belongs to the channel in STC)', () => {
    expect(smp.frames.slice(0, 32).every((f) => f.env)).toBe(true);
  });
  it('places samples by their number, not their order in the file', () => {
    const two = Object.assign({}, basic, {
      samples: [{ number: 3, lines: loud, repeat: 0, length: 0 }, { number: 1, lines: lines, repeat: 5, length: 4 }],
      patterns: [{ number: 1, channels: [[0x63, 12, 0x61, 12, 0xff], [0x81, 0x81, 0xff], [0x81, 0x81, 0xff]] }]
    });
    const s = importSTC(build(two)).song;
    expect(App.core.instrumentForm.tableLines(s.samples[0]).frames.length).toBe(36);
    expect(App.core.instrumentForm.tableLines(s.samples[2]).frames[0].volume).toBe(15);
    // Named by id in the song's one sounds list (FMT-033).
    expect(App.core.cellInstrument(s, s.patterns[0].channels['1A'][0])).toBe(2);
    expect(App.core.cellInstrument(s, s.patterns[0].channels['1A'][1])).toBe(0);
  });
});

describe('STC: ornaments', () => {
  const steps = Array.from({ length: 32 }, (_, i) => (i % 3 === 0 ? 0 : (i % 3 === 1 ? 4 : -5)));
  const file = Object.assign({}, basic, {
    samples: [{ number: 1, lines: loud, repeat: 3, length: 2 }],
    ornaments: [{ number: 0, steps: [] }, { number: 2, steps: steps }],
    patterns: [{ number: 1, channels: [[0x72, 0x61, 12, 0x70, 12, 0xff], [0x81, 0x81, 0xff], [0x81, 0x81, 0xff]] }]
  });
  const r = importSTC(build(file));
  const cells = r.song.patterns[0].channels['1A'];

  it('reads semitone steps as signed bytes', () => {
    const orn = r.song.ornaments[cells[0].ornament];
    expect(orn.steps.slice(0, 6)).toEqual([0, 4, -5, 0, 4, -5]);
  });
  it('steps with the sample\'s lines and repeats with the sample\'s repeat', () => {
    const orn = r.song.ornaments[cells[0].ornament];
    expect(orn.steps.length).toBe(34);
    expect(orn.loop).toBe(32);
    expect(orn.steps[32]).toBe(steps[2]);
    expect(orn.steps[33]).toBe(steps[3]);
  });
  it('choosing an ornament turns the envelope off; ornament 0 is no ornament', () => {
    expect(cells[0].envelope).toBe('off');
    expect(cells[1].ornament).toBe(0);
    expect(r.song.ornaments[0].steps).toEqual([0]);
  });
});

describe('STC: channel data', () => {
  // Row 0: sample 1, note 12. Row 1: empty. Row 2: rest. Row 3: envelope
  // shape 10, period 0x40, note 0. Row 4: both off. Row 5: skip 2 rows after
  // each note, note 24 (rows 6 and 7 empty), note 25 at row 8 (9, 10 empty).
  const ch = [0x60 | 1, 12, 0x81, 0x80, 0x8a, 0x40, 0, 0x82, 0x81, 0xa1 + 2, 24, 25, 0xff];
  const file = Object.assign({}, basic, {
    patterns: [{ number: 1, channels: [ch, [0xa1 + 10, 0x81, 0xff], [0xa1 + 10, 0x81, 0xff]] }]
  });
  const r = importSTC(build(file));
  const p = r.song.patterns[0];
  const cells = p.channels['1A'];

  it('imported: every instrument is in the song\'s one sounds list, every cell names its instrument by id, and the song passes the check and plays every frame as with the cells naming them by sample (FMT-033)', () => {
    const got = require('../../helpers/instrument-ids.js').formCheck(App, r.song);
    expect(got).toEqual({ listed: true, sampleCells: 0, idCells: got.idCells, errors: [], firstDiffer: { ZX128: -1, PENTAGON: -1 } });
    expect(got.idCells).toBeGreaterThan(0);
    // Every instrument held in the stored shape: its lanes and the editor it belongs to (FMT-032).
    expect(r.song.samples.every((x) => App.core.instrumentForm.isStored(x))).toBe(true);
  });
  it('a note byte plays the note (0 is C-1) with the sample chosen before it, and ends the row', () => {
    expect(cells[0].note).toBe(24 + 12);
    expect(App.core.cellInstrument(r.song, cells[0])).toBe(0);
  });
  it('0x81 is an empty row and 0x80 a rest', () => {
    expect(cells[1]).toBe(null);
    expect(cells[2].note).toBe('off');
  });
  it('0x83 to 0x8E set the envelope shape and its period low byte', () => {
    expect(cells[3].envelope).toEqual({ shape: 10, period: 0x40 });
    expect(cells[3].note).toBe(24);
  });
  it('0x82 turns the envelope and the ornament off', () => {
    expect(cells[4].envelope).toBe('off');
  });
  it('0xA1 and on: that many empty rows after each following note', () => {
    expect(cells[5].note).toBe(48);
    expect(cells[6]).toBe(null);
    expect(cells[7]).toBe(null);
    expect(cells[8].note).toBe(49);
    expect(p.rows).toBe(11);
    expect(r.report.misalignedChannels).toBe(0);
  });
  it('plays: the note\'s period plus the line\'s shift, at the line\'s volume', () => {
    const frames = renderRegisterFrames(r.song);
    expect(frames[0][0] | (frames[0][1] << 8)).toBe(0x77c + 0);   // line 0 shift 0
    expect(frames[1][0] | (frames[1][1] << 8)).toBe(0x77c + 1);   // line 1 shift 1, added
    expect(frames[0][8]).toBe(15);
  });
});

describe('STC: transposition', () => {
  const file = Object.assign({}, basic, { positions: [[1, 0], [1, 5], [1, -3], [1, 5]] });
  const r = importSTC(build(file));

  it('each pattern and transposition pair becomes one song pattern, notes moved by it', () => {
    expect(r.song.positions).toEqual([0, 1, 2, 1]);
    expect(r.song.patterns[0].channels['1A'][0].note).toBe(36);
    expect(r.song.patterns[1].channels['1A'][0].note).toBe(41);
    expect(r.song.patterns[2].channels['1A'][0].note).toBe(33);
  });
});

describe('STC: readings the specification leaves open', () => {
  it('a file built the way the specification reads parses cleanly under that reading', () => {
    expect(stcCheck(build(basic), stcReadings).clean).toBe(true);
  });
  it('the other order of the position bytes names a pattern that is not there', () => {
    const other = Object.assign({}, stcReadings, { positionOrder: 'transposition-first' });
    const c = stcCheck(build(Object.assign({}, basic, { positions: [[1, 7]] })), other);
    expect(c.clean).toBe(false);
    expect(c.problems.some((p) => p.what === 'pattern-missing')).toBe(true);
  });
  it('an unknown pattern is refused with the reason', () => {
    const bad = importSTC(build(Object.assign({}, basic, { positions: [[4, 0]] })));
    expect(bad.ok).toBe(false);
    expect(bad.error).toMatch(/pattern 4/);
  });
  it('a channel without its end byte is refused', () => {
    const bytes = build(basic);
    const cut = bytes.slice(0, bytes.length - 1);
    expect(importSTC(cut).ok).toBe(false);
  });
});

// The scene collection is not in the repository (other composers' songs
// are never shipped); when a copy is on this computer, every STC song in it
// must read cleanly. SCENE_SONGS names the folder if it is elsewhere.
const sceneDir = process.env.SCENE_SONGS || path.join(__dirname, '../../../capture-out/scene-songs');
function stcFiles(dir) {
  const out = [];
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) out.push(...stcFiles(full));
    else if (/\.stc$/i.test(name)) out.push(full);
  }
  return out;
}

describe('STC: the scene collection', () => {
  // No copy of the collection here, or a copy that holds no STC song:
  // skipped, as CI skips it.
  const files = fs.existsSync(sceneDir) ? stcFiles(sceneDir) : [];
  if (!files.length) {
    it.skip('every STC song reads cleanly (no STC song of the collection here)', () => {});
    return;
  }
  it('holds STC songs', () => { expect(files.length > 0).toBe(true); });
  it('every STC song reads cleanly under the readings kept', () => {
    const failed = files.filter((f) => !stcCheck(fs.readFileSync(f), stcReadings).clean).map((f) => path.basename(f));
    expect(failed).toEqual([]);
  });
  it('every STC song becomes a song the app accepts', () => {
    const failed = files.filter((f) => !importSTC(fs.readFileSync(f)).ok).map((f) => path.basename(f));
    expect(failed).toEqual([]);
  });
});
