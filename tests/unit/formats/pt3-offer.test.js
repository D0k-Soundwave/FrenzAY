// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EXP-012 (D0k, 10 December 2026).
// PT3 is offered only for songs written for PT3: Pro's tracker-cell songs
// that use only what PT3 holds, and imported PT3 files. Every other song
// (Simple parts, extra columns, moves, lane sounds) is not offered PT3 and
// says why; no approximated PT3 is ever written. The live check
// (core.pt3Marks) finds, per cell, block and sound, what would stop the
// song saving as PT3, from the checks the exporter itself uses.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/formats/pt3-fit.js');
const { formats: F, core } = App;

const cellSong = () => {
  const s = core.createSong({ title: 'Cells' });
  s.patterns[0].channels[0][0] = { note: 60, sample: 0, volume: 15 };
  s.patterns[0].channels[0][4] = { note: 64, sample: 0, volume: 15 };
  return s;
};
const withParts = () => {
  const s = cellSong();
  s.patterns[0].parts = { tune: [{ row: 0, note: 60, length: 4 }] };
  return s;
};

describe('PT3 is offered only for songs written for PT3', () => {
  it('a song of cells, using only what PT3 holds, is offered and written', () => {
    const song = cellSong();
    expect(core.pt3Offer(song)).toEqual({ offered: true, reasons: [] });
    const r = F.exportPT3(song);
    expect(r.ok).toBe(true);
    expect(r.bytes.length > 0).toBe(true);
  });

  it('a song with Simple parts is not offered: a plain reason, no file', () => {
    const song = withParts();
    const offer = core.pt3Offer(song);
    expect(offer.offered).toBe(false);
    expect(offer.reasons.map((x) => x.id)).toEqual(['reason.written-parts']);
    const r = F.exportPT3(song);
    expect(r.ok).toBe(false);
    expect(r.offered).toBe(false);
    expect(r.bytes).toBe(undefined);
    expect(r.reasons.map((x) => x.id)).toEqual(['reason.written-parts']);
    expect(r.notes.map((n) => n.id)).toEqual(['not-written', 'reason.written-parts', 'not-fit-next']);
  });

  it('a song with a vibrato or move is not offered', () => {
    const moved = cellSong();
    moved.patterns[0].channels[0][0].effects = [{ type: 'vibrato', frames: 4, depth: 2 }];
    expect(core.validateSong(moved).ok).toBe(true);
    expect(core.pt3Offer(moved).reasons.map((x) => x.id)).toEqual(['reason.written-moves']);
    expect(F.exportPT3(moved).offered).toBe(false);
    const m = core.pt3Marks(moved);
    expect(m.cells['0:0:0'].map((f) => f.id)).toEqual(['move']);
  });

  it('exportPT3Any is the same writer without the offer: the fitter measured on any song', () => {
    const song = withParts();
    const r = F.exportPT3Any(song);
    expect(r.offered).toBe(undefined);
    expect(typeof r.ok).toBe('boolean');
  });

  it('the export never writes the nearest, even when asked', () => {
    const song = withParts();
    const r = F.exportPT3Any(song, { nearest: true });
    expect((r.notes || []).some((n) => n.id === 'nearest')).toBe(false);
    expect(r.nearest).toBe(undefined);
  });

  it('an imported PT3 is offered again and writes back exactly', () => {
    const first = F.exportPT3(cellSong());
    const back = F.importPT3(first.bytes);
    expect(back.ok).toBe(true);
    expect(core.pt3Offer(back.song).offered).toBe(true);
    const again = F.exportPT3(back.song);
    expect(again.ok).toBe(true);
    const want = core.sequenceSong(back.song).frames;
    const got = core.sequenceSong(F.importPT3(again.bytes).song).frames;
    expect(F.comparePT3Frames(want, got, 0).exact).toBe(want.length);
  });
});

describe('the live check: what would stop the song saving as PT3, where it is', () => {
  it('a clean cell song finds nothing', () => {
    const m = core.pt3Marks(cellSong());
    expect(m.ok).toBe(true);
    expect(m.offered).toBe(true);
    expect(m.findings).toEqual([]);
  });

  it('a block with parts is marked on its block, with words by id', () => {
    const m = core.pt3Marks(withParts());
    expect(m.ok).toBe(false);
    expect(m.offered).toBe(false);
    expect(m.blocks[0].map((f) => f.id)).toEqual(['parts']);
    expect(m.blocks[0][0].words).toBe('pt3.mark.parts');
    expect(m.blocks[0][0].kind).toBe('written');
  });

  it('a note below C-1 is marked on its cell (block, channel, row)', () => {
    const song = cellSong();
    song.patterns[0].channels[1][3] = { note: 22, sample: 0, volume: 15 };
    const m = core.pt3Marks(song);
    expect(Object.keys(m.cells)).toEqual(['0:1:3']);
    expect(m.cells['0:1:3'][0].id).toBe('note-low');
    expect(m.ok).toBe(false);
    expect(m.offered).toBe(true);
  });

  it('a sound longer than PT3 holds is marked on that sound', () => {
    const song = cellSong();
    const frames = [];
    for (let i = 0; i < 70; i++) frames.push({ tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 });
    song.samples[0] = { name: '', frames, loop: 0 };
    const m = core.pt3Marks(song);
    expect(m.sounds['sample:0'].map((f) => f.id)).toEqual(['sample-length']);
    expect(m.sounds['sample:0'][0].values).toEqual({ n: 70, max: 64 });
  });

  it('too many blocks for PT3 is marked on the song', () => {
    const song = cellSong();
    for (let i = 0; i < 90; i++) song.patterns.push(core.createSong().patterns[0]);
    const m = core.pt3Marks(song);
    expect(m.song.map((f) => f.id)).toContain('patterns');
  });

  it('agrees with the exporter: the same song is refused by the checks the exporter uses, in the same words', () => {
    const song = cellSong();
    song.patterns[0].channels[1][3] = { note: 22, sample: 0, volume: 15 };
    const compat = core.pt3Compatibility(song);
    expect(compat.compatible).toBe(false);
    expect(compat.issues).toEqual(['1 note(s) are below C-1, the lowest note PT3 holds.']);
    expect(core.pt3Marks(song).ok).toBe(false);
    expect(core.pt3Marks(cellSong()).ok).toBe(core.pt3Compatibility(cellSong()).compatible);
  });

  it('every finding id has plain words in the string table', () => {
    const ids = ['parts', 'columns', 'move', 'lane', 'lane-unfit', 'sample-length', 'ornament-length', 'note-low', 'note-high', 'effect-value',
      'pattern-rows', 'patterns', 'positions', 'samples', 'ornaments', 'chips', 'rate', 'virtual-parts', 'speed', 'invalid'];
    const text = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', '..', '..', 'src', 'ui', 'strings-export-en.js'), 'utf8');
    ids.forEach((id) => expect(text.includes("'pt3.mark." + id + "'"), id).toBe(true));
  });
});
