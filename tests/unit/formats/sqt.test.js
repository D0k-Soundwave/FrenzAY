// SPDX-License-Identifier: GPL-3.0-or-later
// SQT import (FMT-014, SQT part): small SQ-Tracker files built by hand, read
// by the ported ZXTune decoder into a song, and the song as the app plays it
// compared frame by frame with the ported player; and every SQT song of the
// scene collection when a copy of it is on this computer.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const fs = require('node:fs');
const path = require('node:path');
const App = load('src/formats/sqt.js');
load('src/formats/pt3.js');
load('src/formats/pt3-fit.js');
const { importSQT, isSQT } = App.formats;
const zx = App.formats.zxtune;
const { validateSong, sequenceSong } = App.core;
const { sline, chan, build } = require('../../helpers/sqt-file.js');

const fall = Array.from({ length: 32 }, (_, i) => sline(Math.max(0, 15 - (i >> 1)), 0, true, false, 0));
const held = Array.from({ length: 32 }, (_, i) => sline(i < 2 ? 15 : 12, 0, true, false, 0));
const noisy = Array.from({ length: 32 }, (_, i) => sline(i < 8 ? 14 - i : 0, 5, false, true, 0));
const wobble = Array.from({ length: 32 }, (_, i) => sline(13, 0, true, false, (i % 4) - 2));
const buzz = Array.from({ length: 32 }, () => sline(0, 0, false, false, 0));

function song(patterns, positions, extra) {
  return build(Object.assign({
    samples: [{ loop: 32, loopSize: 0, lines: fall }, { loop: 2, loopSize: 30, lines: held }, { loop: 32, loopSize: 0, lines: noisy },
      { loop: 0, loopSize: 32, lines: wobble }, { loop: 0, loopSize: 32, lines: buzz }],
    ornaments: [{ loop: 0, loopSize: 3, steps: [0, 4, 7].concat(Array(29).fill(0)) }],
    patterns: patterns,
    positions: positions,
    loop: 0
  }, extra || {}));
}
const silent = [16, 0xaf];
const pos = (tempo, a, b, c) => ({ tempo: tempo, a: a, b: b, c: c });

// The song as the app plays it against the ported player, every frame.
function exact(bytes) {
  const r = importSQT(bytes);
  expect(r.ok).toBe(true);
  expect(validateSong(r.song).ok).toBe(true);
  return r.report.frames;
}

describe('SQT: a hand-built song', () => {
  const bytes = song([[16, 24, 0x82, 0xaf], silent], [pos(5, chan(1), chan(2), chan(2))]);
  const r = importSQT(bytes);

  it('is found by the decoder check and read into a song the app accepts', () => {
    expect(zx.sqtCheck(bytes)).toBe(true);
    expect(isSQT(bytes)).toBe(true);
    expect(r.ok).toBe(true);
    expect(validateSong(r.song).ok).toBe(true);
  });
  it('builds every block by address: the file\'s A, B and C at 1A, 1B and 1C (FMT-030)', () => {
    r.song.patterns.forEach((p) => expect(Object.keys(p.channels)).toEqual(['1A', '1B', '1C']));
  });
  it('plays the SQ-Tracker note table, note 0 as C-1, and takes the tempo as the speed', () => {
    expect(r.song.tuning.periods).toEqual(Array.from(zx.SQT_TABLE));
    expect(r.song.tuning.firstNote).toBe(24);
    expect(r.song.speed).toBe(5);
    expect(r.song.keyUnknown).toBe(true);
  });
  it('imported: every instrument is in the song\'s one sounds list, every cell names its instrument by id, and the song passes the check and plays every frame as with the cells naming them by sample (FMT-033)', () => {
    const got = require('../../helpers/instrument-ids.js').formCheck(App, r.song);
    expect(got).toEqual({ listed: true, sampleCells: 0, idCells: got.idCells, errors: [], firstDiffer: { ZX128: -1, PENTAGON: -1 } });
    expect(got.idCells).toBeGreaterThan(0);
    // Every instrument held in the stored shape: its lanes and the editor it belongs to (FMT-032).
    expect(r.song.samples.every((x) => App.core.instrumentForm.isStored(x))).toBe(true);
  });
  it('writes the note as a cell with its sample', () => {
    const cell = r.song.patterns[r.song.positions[0]].channels['1A'][0];
    expect(cell.note).toBe(48);
    expect(App.core.cellInstrument(r.song, cell)).toBe(0);
  });
  it('keeps the sample: 32 lines, a loop at line 32 ending in silence', () => {
    expect(App.core.instrumentForm.tableLines(r.song.samples[0]).frames.length).toBe(33);
    expect(App.core.instrumentForm.tableLines(r.song.samples[0]).loop).toBe(32);
    expect(App.core.instrumentForm.tableLines(r.song.samples[0]).frames[0].volume).toBe(15);
  });
  it('plays every frame as the ported player does', () => {
    const f = r.report.frames;
    expect(f.frames).toBe(16 * 5);
    expect(f.same).toBe(f.frames);
    expect(r.report.notes.length).toBe(0);
  });
});

describe('SQT: its features, each played as the ported player plays it', () => {
  it('a sample loop to a loop limit', () => {
    const f = exact(song([[16, 30, 0x84, 0xaf], silent], [pos(6, chan(1), chan(2), chan(2))]));
    expect(f.same).toBe(f.frames);
  });
  it('an ornament, kept as a note pattern', () => {
    const bytes = song([[16, 30, 0xc4, 0x10, 0xaf], silent], [pos(6, chan(1), chan(2), chan(2))]);
    const r = importSQT(bytes);
    expect(r.song.ornaments.length).toBe(2);
    expect(r.song.ornaments[1].steps.slice(0, 3)).toEqual([0, 4, 7]);
    expect(r.report.frames.same).toBe(r.report.frames.frames);
  });
  it('the position attenuation, kept as the channel volume through the volume table', () => {
    const bytes = song([[16, 24, 0x82, 0xaf], silent], [pos(4, chan(1, 0, 5), chan(2), chan(2))]);
    const r = importSQT(bytes);
    const cell = r.song.patterns[0].channels['1A'][0];
    expect(r.song.volumeTable.levels[cell.volume][15]).toBe(10);
    expect(r.report.frames.same).toBe(r.report.frames.frames);
  });
  it('attenuation 15, played by a muted copy of the sample', () => {
    const f = exact(song([[16, 24, 0x82, 0xaf], silent], [pos(4, chan(1, 0, 15), chan(2), chan(2)), pos(4, chan(1, 0, 3), chan(2), chan(2))]));
    expect(f.same).toBe(f.frames);
  });
  it('an attenuation change in the pattern (effect 1) and an added one (effect 2)', () => {
    const f = exact(song([[16, 24, 0xc2, 0x01, 6, 0xa3, 0x60 + 2, 0xfe, 0xaa], silent], [pos(4, chan(1), chan(2), chan(2))]));
    expect(f.same).toBe(f.frames);
  });
  it('a transposition in the position', () => {
    const bytes = song([[16, 24, 0x82, 0xaf], silent], [pos(4, chan(1, 3), chan(2), chan(2)), pos(4, chan(1, -2), chan(2), chan(2))]);
    const r = importSQT(bytes);
    expect(r.song.patterns[r.song.positions[0]].channels['1A'][0].note).toBe(51);
    expect(r.song.patterns[r.song.positions[1]].channels['1A'][0].note).toBe(46);
    expect(r.report.frames.same).toBe(r.report.frames.frames);
  });
  it('a note changed without restarting its sample: restarted part-way through it', () => {
    const bytes = song([[16, 24, 0x84, 0xa2, 28, 0x80, 0xa3, 0x83, 0xa6], silent], [pos(3, chan(1), chan(2), chan(2))]);
    const r = importSQT(bytes);
    const cell = r.song.patterns[0].channels['1A'][4];
    expect(cell.note).toBe(52);
    expect(cell.effects[0]).toEqual({ type: 'samplePosition', line: 12 });
    expect(r.report.legatoNotes).toBeGreaterThan(0);
    expect(r.report.frames.same).toBe(r.report.frames.frames);
  });
  it('the buzz: an envelope effect, kept as the cell envelope', () => {
    const bytes = song([[16, 12, 0xca, 0x0b, 0x20, 0xaf], silent], [pos(4, chan(1), chan(2), chan(2))]);
    const r = importSQT(bytes);
    expect(r.song.patterns[0].channels['1A'][0].envelope).toEqual({ shape: 10, period: 0x20 });
    expect(r.report.frames.same).toBe(r.report.frames.frames);
  });
  it('a glissando up and down, kept as a slide', () => {
    const bytes = song([[16, 36, 0xc8, 0x08, 3, 0xa3, 40, 0xc8, 0x07, 2, 0xab], silent], [pos(3, chan(1), chan(2), chan(2))]);
    const r = importSQT(bytes);
    const first = r.song.patterns[0].channels['1A'][0].effects;
    expect(first.filter((fx) => fx.type !== 'speed')).toEqual([{ type: 'slide', delay: 1, step: 3 }]);
    // The pattern names its speed on its first row (the loop's second time).
    expect(first.filter((fx) => fx.type === 'speed')).toEqual([{ type: 'speed', frames: 3 }]);
    expect(r.report.frames.same).toBe(r.report.frames.frames);
  });
  it('a note changed without its sample while a glissando runs keeps the slide built up so far (keepSlide, scene-features spec 0.2), every frame as the ported player', () => {
    const bytes = song([[16, 36, 0xc8, 0x08, 3, 0xa3, 40, 0x80, 0xab], silent], [pos(3, chan(1), chan(2), chan(2))]);
    const r = importSQT(bytes);
    const cell = r.song.patterns[0].channels['1A'][5];
    expect(cell.note).toBe(r.song.patterns[0].channels['1A'][0].note + 4);
    expect(cell.keepSlide).toBe(true);
    expect(cell.effects.filter((fx) => fx.type === 'slide')).toEqual([{ type: 'slide', delay: 1, step: 3 }]);
    expect(r.report.frames.same).toBe(r.report.frames.frames);
    expect(r.report.loopFrames.same).toBe(r.report.loopFrames.frames);
    // A note started with its sample, or with the glissando named again, starts afresh.
    expect(r.song.patterns[0].channels['1A'][0].keepSlide).toBe(undefined);
    const again = importSQT(song([[16, 36, 0xc8, 0x08, 3, 0xa3, 40, 0x08, 3, 0xab], silent], [pos(3, chan(1), chan(2), chan(2))]));
    expect(again.song.patterns[0].channels['1A'][5].keepSlide).toBe(undefined);
    expect(again.report.frames.same).toBe(again.report.frames.frames);
  });
  it('the downward glissando (effect 8) is the tone slide in period steps with the step adding to the period; PT3 writes it as effect 1 down', () => {
    const bytes = song([[16, 36, 0xc8, 0x08, 3, 0xaf], silent], [pos(3, chan(1), chan(2), chan(2))]);
    const r = importSQT(bytes);
    expect(r.report.frames.same).toBe(r.report.frames.frames);
    const slide = r.song.patterns[0].channels['1A'][0].effects.filter((fx) => fx.type === 'slide');
    expect(slide).toEqual([{ type: 'slide', delay: 1, step: 3 }]);
    // The same { delay, step } a Simple note's toneSlide holds (SND-028).
    expect(App.core.toneSlideErrors({ delay: slide[0].delay, step: slide[0].step })).toEqual([]);
    // Heard going down: the tone period grows frame by frame.
    const tone = (f) => f[0] | ((f[1] & 15) << 8);
    const frames = sequenceSong(r.song).frames;
    expect(tone(frames[6])).toBeGreaterThan(tone(frames[1]));
    // To PT3: effect 1 with the step as written, the period going up, every frame of the slide the same.
    const out = App.formats.exportPT3(r.song);
    expect(out.ok).toBe(true);
    const back = App.formats.importPT3(out.bytes).song;
    const slides = back.patterns.flatMap((p) => p.channels['1A']).filter(Boolean).flatMap((c) => (c.effects || []).filter((fx) => fx.type === 'slide'));
    expect(slides).toEqual([{ type: 'slide', delay: 1, step: 3 }]);
    const again = sequenceSong(back).frames;
    for (let i = 1; i < 16 * 3; i++) expect(tone(again[i]) - tone(again[i - 1]), 'frame ' + i).toBe(tone(frames[i]) - tone(frames[i - 1]));
  });
  it('noise, a rest and a sample started with no new note', () => {
    const f = exact(song([[16, 24, 0x86, 0xa1, 0x6f, 0xa1, 0xc1, 0xaa], silent], [pos(4, chan(1), chan(2), chan(2))]));
    expect(f.same).toBe(f.frames);
  });
  it('noise on two channels at once: the song names the player\'s noise order, C, B, A, so A\'s noise wins as there', () => {
    const hissing = Array.from({ length: 32 }, () => sline(12, 9, false, true, 0));
    const bytes = song([[16, 24, 0x86, 0xaf], silent, [16, 30, 0x8c, 0xaf]], [pos(4, chan(1), chan(2), chan(3))],
      { samples: [{ loop: 32, loopSize: 0, lines: fall }, { loop: 2, loopSize: 30, lines: held }, { loop: 32, loopSize: 0, lines: noisy },
        { loop: 0, loopSize: 32, lines: wobble }, { loop: 0, loopSize: 32, lines: buzz }, { loop: 0, loopSize: 32, lines: hissing }] });
    const r = importSQT(bytes);
    expect(r.song.noiseOrder).toBe('CBA');
    expect(r.report.frames.same).toBe(r.report.frames.frames);
    // Without it, C's noise would win in the frames both play noise.
    const plain = Object.assign({}, r.song);
    delete plain.noiseOrder;
    expect(App.formats.zxImport.compare(sequenceSong(plain).frames, zx.sqtPlay(zx.sqtParse(bytes)).frames).same).toBeLessThan(r.report.frames.frames);
  });
  it('a tempo change (effect 5), kept as a speed change', () => {
    const bytes = song([[16, 24, 0xc2, 0x05, 3, 0xaf], silent], [pos(6, chan(1), chan(2), chan(2)), pos(6, chan(2), chan(2), chan(2))]);
    const r = importSQT(bytes);
    expect(r.song.speed).toBe(3);
    expect(r.song.patterns[r.song.positions[1]].channels['1A'][0].effects).toEqual([{ type: 'speed', frames: 6 }]);
    expect(r.report.frames.same).toBe(r.report.frames.frames);
  });
  it('effects switched off in the position: the attenuation and tempo effects are not played', () => {
    const f = exact(song([[16, 24, 0xc2, 0x05, 3, 0xa0, 0x60 + 1, 9, 0xad], silent], [pos(5, chan(1, 0, 0, false), chan(2), chan(2))]));
    expect(f.same).toBe(f.frames);
  });
  it('the loop goes to the loop position', () => {
    const bytes = song([[16, 24, 0x82, 0xaf], [16, 31, 0x84, 0xaf], silent], [pos(4, chan(1), chan(3), chan(3)), pos(4, chan(2), chan(3), chan(3))], { loop: 1 });
    const r = importSQT(bytes);
    expect(r.song.loopPosition).toBe(1);
    expect(r.report.frames.same).toBe(r.report.frames.frames);
  });
});

// The loop's second time through, as the ported player plays it: what the
// song ends with goes on into the loop (the speed, the buzz, a held note).
// First rows that do not depend on how they are entered (a speed on each
// pattern's first row, the buzz turned off on first notes), then, where
// the loop still differs, a copy of the loop's positions written from how
// the loop is entered, with the loop going to the copy.
function loopExact(bytes) {
  const r = importSQT(bytes);
  expect(r.ok).toBe(true);
  expect(r.report.frames.same).toBe(r.report.frames.frames);
  expect(r.report.loopFrames.frames).toBeGreaterThan(0);
  expect(r.report.loopFrames.same).toBe(r.report.loopFrames.frames);
  expect(r.report.loopDiffers).toBe(false);
  expect(r.report.notes.map((n) => n.id)).toEqual([]);
  return r;
}
describe('SQT: the loop, the second time through', () => {
  it('the speed the song ends on: each pattern names its speed on its first row', () => {
    const r = loopExact(song([[16, 24, 0x82, 0xaf], [16, 31, 0x82, 0xaf], silent], [pos(4, chan(1), chan(3), chan(3)), pos(6, chan(2), chan(3), chan(3))]));
    r.song.positions.forEach((p) => expect(r.song.patterns[p].channels['1A'][0].effects.some((fx) => fx.type === 'speed')).toBe(true));
    expect(r.report.loopCopies).toBe(0);
  });
  it('the buzz the song ends with: a first note without it turns it off', () => {
    const r = loopExact(song([[16, 24, 0x82, 0xaf], [16, 12, 0xca, 0x0b, 0x20, 0xaf], silent], [pos(4, chan(1), chan(3), chan(3)), pos(4, chan(2), chan(3), chan(3))]));
    expect(r.song.patterns[r.song.positions[0]].channels['1A'][0].envelope).toBe('off');
    expect(r.report.loopCopies).toBe(0);
  });
  it('a note held over the loop and moved there: the loop positions written again from how the loop is entered', () => {
    const bytes = song([silent, [16, 30, 0x88, 0xaf]], [pos(4, chan(1, 3), chan(1), chan(1)), pos(4, chan(2), chan(1), chan(1))]);
    const r = loopExact(bytes);
    expect(r.report.loopCopies).toBe(1);
    expect(r.song.positions.length).toBe(4);
    expect(r.song.loopPosition).toBe(2);
  });
  it('a song whose loop plays the same needs no copy', () => {
    const r = loopExact(song([[16, 24, 0x82, 0xaf], silent], [pos(5, chan(1), chan(2), chan(2))]));
    expect(r.report.loopCopies).toBe(0);
    expect(r.song.positions.length).toBe(1);
  });
});

describe('SQT: files it cannot read', () => {
  it('a file with no SQT module says so', () => {
    const r = importSQT(new Uint8Array(400));
    expect(r.ok).toBe(false);
    expect(isSQT(new Uint8Array(400))).toBe(false);
  });
  it('a module after a player in front of it is found and read', () => {
    const inner = song([[16, 24, 0x82, 0xaf], silent], [pos(5, chan(1), chan(2), chan(2))]);
    const front = new Uint8Array(300).fill(0xc9);
    const both = new Uint8Array(front.length + inner.length);
    both.set(front); both.set(inner, front.length);
    const r = importSQT(both);
    expect(r.ok).toBe(true);
    expect(r.report.offset).toBe(300);
  });
  it('a pattern outside the decoder limits is refused with the reason', () => {
    const r = importSQT(song([[70, 24, 0x82, 0xaf], silent], [pos(5, chan(1), chan(2), chan(2))]));
    expect(r.ok).toBe(false);
    expect(r.error.indexOf('70 lines') !== -1).toBe(true);
  });
});

// The scene collection is not in the repository (other composers' songs);
// SCENE_SONGS names the folder if it is elsewhere. Every SQT file there
// must load and play.
const sceneDir = process.env.SCENE_SONGS || path.join(__dirname, '../../../capture-out/scene-songs');
describe('SQT: the scene collection', () => {
  const dir = path.join(sceneDir, 'top-sqt');
  if (!fs.existsSync(dir)) {
    it('is not on this computer: nothing to read', () => { expect(true).toBe(true); });
    return;
  }
  const files = fs.readdirSync(dir).sort();
  it('every file loads and plays [M: 78 of 78, 9 December 2026]', () => {
    const failed = [];
    let frames = 0;
    const differing = { first: 0, loop: 0 };
    files.forEach((name) => {
      const r = importSQT(new Uint8Array(fs.readFileSync(path.join(dir, name))));
      if (!r.ok) { failed.push(name + ': ' + r.error); return; }
      if (!(sequenceSong(r.song).frames.length > 0)) failed.push(name + ': no frames');
      frames += r.report.frames.frames;
      differing.first += r.report.frames.frames - r.report.frames.same;
      differing.loop += r.report.loopFrames.frames - r.report.loopFrames.same;
    });
    expect(failed).toEqual([]);
    expect(frames).toBeGreaterThan(0);
    // [M: 78 of 78 every frame the same as the ported player, the first time
    // and the loop's second time, 9 December 2026. Before keep the slide,
    // one song differed in 24 frames each time: a glissando carried through
    // a note changed without its sample.]
    expect(differing).toEqual({ first: 0, loop: 0 });
  });
});
