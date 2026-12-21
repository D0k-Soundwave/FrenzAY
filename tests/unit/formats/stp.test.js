// SPDX-License-Identifier: GPL-3.0-or-later
// STP import (FMT-022, STP part): small Sound Tracker Pro files built by
// hand, read by the ported ZXTune decoder into a song, and the song as the
// app plays it compared frame by frame with the ported player; and every
// STP song of the scene collection when a copy of it is on this computer.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const fs = require('node:fs');
const path = require('node:path');
const App = load('src/formats/stp.js');
const { importSTP, isSTP } = App.formats;
const zx = App.formats.zxtune;
const { validateSong, sequenceSong } = App.core;
const { pline, build } = require('../../helpers/stp-file.js');

const fall = Array.from({ length: 16 }, (_, i) => pline(15 - i, false, true, 0, false, 0));
const held = Array.from({ length: 4 }, (_, i) => pline(13 - i, false, true, 0, false, i - 1));
const hiss = Array.from({ length: 6 }, (_, i) => pline(12 - i, true, false, 7 + i, false, 0));
const buzz = [pline(0, true, true, 0, true, 0)];
const orn0 = { loop: 0, steps: [0] };
const chord = { loop: 0, steps: [0, 3, 7] };
const quiet = [0x80 + 15, 0xe0, 0x80 + 15, 0xe0, 0x80 + 15, 0xe0, 0x80 + 15, 0xe0];

function song(a, positions, extra) {
  return build(Object.assign({
    tempo: 4,
    samples: [{ loop: -1, lines: fall }, { loop: 1, lines: held }, { loop: 2, lines: hiss }, { loop: 0, lines: buzz }],
    ornaments: [orn0, chord],
    patterns: [[a.concat([0]), quiet, quiet]],
    positions: positions || [[0, 0]],
    loop: 0
  }, extra || {}));
}
const rest = (n) => [0x80 + n, 0xe0];
function check(bytes) {
  const r = importSTP(bytes);
  expect(r.ok).toBe(true);
  expect(validateSong(r.song).ok).toBe(true);
  expect(r.report.frames.frames).toBeGreaterThan(0);
  expect(r.report.frames.same).toBe(r.report.frames.frames);
  return r;
}

describe('STP: a hand-built song', () => {
  const bytes = song([0x61, 25].concat(rest(15)), null, { title: 'HAND MADE' });
  const r = importSTP(bytes);
  it('is found by the decoder check and read into a song the app accepts', () => {
    expect(zx.stpCheck(bytes)).toBe(true);
    expect(isSTP(bytes)).toBe(true);
    expect(r.ok).toBe(true);
    expect(validateSong(r.song).ok).toBe(true);
  });
  it('builds every block by address: the file\'s A, B and C at 1A, 1B and 1C (FMT-030)', () => {
    r.song.patterns.forEach((p) => expect(Object.keys(p.channels)).toEqual(['1A', '1B', '1C']));
  });
  it('takes the tempo as the speed, the title, and the Sound Tracker Pro note table, note 0 as C-1', () => {
    expect(r.song.speed).toBe(4);
    expect(r.song.title).toBe('HAND MADE');
    expect(r.song.tuning.periods).toEqual(Array.from(zx.STP_TABLE));
    expect(r.song.tuning.firstNote).toBe(24);
  });
  it('imported: every instrument is in the song\'s one sounds list, every cell names its instrument by id, and the song passes the check and plays every frame as with the cells naming them by sample (FMT-033)', () => {
    const got = require('../../helpers/instrument-ids.js').formCheck(App, r.song);
    expect(got).toEqual({ listed: true, sampleCells: 0, idCells: got.idCells, errors: [], firstDiffer: { ZX128: -1, PENTAGON: -1 } });
    expect(got.idCells).toBeGreaterThan(0);
    // Every instrument held in the stored shape: its lanes and the editor it belongs to (FMT-032).
    expect(r.song.samples.every((x) => App.core.instrumentForm.isStored(x))).toBe(true);
  });
  it('writes the note with its sample; a sample with no loop ends in silence', () => {
    const cell = r.song.patterns[0].channels['1A'][0];
    expect(cell.note).toBe(48);
    expect(App.core.cellInstrument(r.song, cell)).toBe(0);
    expect(App.core.instrumentForm.tableLines(r.song.samples[0]).frames.length).toBe(17);
    expect(App.core.instrumentForm.tableLines(r.song.samples[0]).loop).toBe(16);
  });
  it('plays every frame as the ported player does', () => {
    expect(r.report.frames.same).toBe(r.report.frames.frames);
    expect(r.report.notes).toEqual([]);
  });
});

describe('STP: its features, each played as the ported player plays it', () => {
  it('a looped sample with vibrato, and noise', () => {
    check(song([0x62, 25, 0xe0, 0xe0, 0x63, 30].concat(rest(12))));
  });
  it('an ornament, kept as a note pattern', () => {
    const r = check(song([0x62, 0x71, 25].concat(rest(15))));
    expect(r.song.ornaments[1].steps).toEqual([0, 3, 7]);
  });
  it('the volume command, kept as the channel volume through the volume table', () => {
    const r = check(song([0x62, 0xf1 + 4, 25].concat(rest(15))));
    const cell = r.song.patterns[0].channels['1A'][0];
    expect(r.song.volumeTable.levels[cell.volume][13]).toBe(9);
  });
  it('the buzz holds the note pattern; a note pattern command lets it go', () => {
    check(song([0x62, 0x71, 25, 0xe0, 0xe0, 0xc0 + 10, 0x30, 0x64, 25, 0xe0, 0xe0, 0x71, 0x62, 0xe0, 0xe0].concat(rest(8))));
  });
  it('a glissando, kept as a slide, across notes and stopped by a note pattern command', () => {
    const r = check(song([0x62, 0xf0, 3, 25, 0xe0, 30, 0xe0, 0xf0, 0xfe, 0xe0, 0x71, 0xe0].concat(rest(9))));
    expect(r.song.patterns[0].channels['1A'][0].effects).toEqual([{ type: 'slide', delay: 1, step: 3 }]);
  });
  it('a rest, and the transposition of each position', () => {
    const r = check(song([0x62, 25, 0xe0, 0xd0, 0xe0, 0x62, 27].concat(rest(10)), [[0, 0], [0, 5], [0, -3]]));
    expect(r.song.patterns[r.song.positions[1]].channels['1A'][0].note).toBe(53);
  });
  it('the loop goes to the loop position', () => {
    const r = check(song([0x62, 25].concat(rest(15)), [[0, 0], [0, 2]], { loop: 1 }));
    expect(r.song.loopPosition).toBe(1);
  });
});

describe('STP: the loop, the second time through', () => {
  it('a note held over the loop and moved there: the loop positions written again from how the loop is entered', () => {
    const empty = [0x80 + 15, 0xe0, 0];
    const bytes = build({
      tempo: 4,
      samples: [{ loop: -1, lines: fall }, { loop: 1, lines: held }, { loop: 2, lines: hiss }, { loop: 0, lines: buzz }],
      ornaments: [orn0, chord],
      patterns: [[[0x62, 25].concat(rest(15), [0]), quiet, quiet], [empty, quiet, quiet]],
      positions: [[1, 3], [0, 0]],
      loop: 0
    });
    const r = check(bytes);
    expect(r.report.loopFrames.frames).toBeGreaterThan(0);
    expect(r.report.loopFrames.same).toBe(r.report.loopFrames.frames);
    expect(r.report.loopDiffers).toBe(false);
    expect(r.report.loopCopies).toBe(1);
    expect(r.song.loopPosition).toBe(2);
  });

  it('a sound held through a loop whose length is not a whole number of its turns: copies until our own sequencer finds the loop settles, every time through as the ported player', () => {
    // The held sound loops over three lines; the loop is 16 rows of 4
    // frames, 64 frames, so each time through starts it one line later,
    // and the third time comes round again after three.
    const empty = [0x80 + 15, 0xe0, 0];
    const bytes = build({
      tempo: 4,
      samples: [{ loop: -1, lines: fall }, { loop: 1, lines: held }, { loop: 2, lines: hiss }, { loop: 0, lines: buzz }],
      ornaments: [orn0, chord],
      patterns: [[[0x62, 25].concat(rest(15), [0]), quiet, quiet], [empty, quiet, quiet]],
      positions: [[0, 0], [1, 0]],
      loop: 1
    });
    const r = check(bytes);
    expect(r.report.loopDiffers).toBe(false);
    expect(r.report.loopCopies).toBe(2);
    expect(r.song.positions.length).toBe(4);
    expect(r.song.loopPosition).toBe(1);
    const p = sequenceSong(r.song);
    expect(p.loop.settles).toBe(true);
    // Seven times through: the ported player on the module with the loop's
    // position written five more times.
    const mod = zx.stpParse(bytes);
    mod.positions = mod.positions.concat(Array(5).fill(mod.positions[1]));
    const theirs = zx.stpPlay(mod);
    const ours = p.frames.slice();
    while (ours.length < theirs.frames.length) ours.push(...p.frames.slice(p.loopFrame));
    const c = App.formats.zxImport.compare(ours.slice(0, theirs.frames.length), theirs.frames);
    expect(c.frames).toBe(theirs.frames.length);
    expect(c.same).toBe(c.frames);
  });
});

describe('STP: files it cannot read', () => {
  it('a file with no STP module says so', () => {
    expect(importSTP(new Uint8Array(300)).ok).toBe(false);
    expect(isSTP(new Uint8Array(300))).toBe(false);
  });
  it('a module after a player in front of it is found and read', () => {
    const inner = song([0x61, 25].concat(rest(15)));
    const both = new Uint8Array(500 + inner.length);
    both.fill(0xc9, 0, 500);
    both.set(inner, 500);
    const r = importSTP(both);
    expect(r.ok).toBe(true);
    expect(r.report.offset).toBe(500);
  });
});

// The scene collection is not in the repository (other composers' songs);
// SCENE_SONGS names the folder if it is elsewhere. Every STP file there
// must load and play.
const sceneDir = process.env.SCENE_SONGS || path.join(__dirname, '../../../capture-out/scene-songs');
describe('STP: the scene collection', () => {
  const dir = path.join(sceneDir, 'top-stp');
  if (!fs.existsSync(dir)) {
    it('is not on this computer: nothing to read', () => { expect(true).toBe(true); });
    return;
  }
  it('every file loads and plays [M: 100 of 100, 9 December 2026]', () => {
    const failed = [];
    const differ = [];
    const unsettled = [];
    fs.readdirSync(dir).sort().forEach((name) => {
      const r = importSTP(new Uint8Array(fs.readFileSync(path.join(dir, name))));
      if (!r.ok) { failed.push(name + ': ' + r.error); return; }
      if (!(sequenceSong(r.song).frames.length > 0)) failed.push(name + ': no frames');
      const f = r.report.frames, l = r.report.loopFrames;
      if (f.same !== f.frames || l.same !== l.frames || r.report.loopDiffers) differ.push(name);
      if (!sequenceSong(r.song).loop.settles) unsettled.push(name);
    });
    expect(failed).toEqual([]);
    // [M: 100 of 100 every frame the same as the ported player, the first
    // time and the loop's second time, 9 December 2026]
    expect(differ).toEqual([]);
    // [M: and every loop settles in our own sequencer, Ruff 1's after three
    // copies, so every time through is the ported player's, 9 December 2026]
    expect(unsettled).toEqual([]);
  });
});
