// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EXP-012 (D0k, 17 December 2026; pt3-spec.md 16.4, version 1.13).
// Save as PT3 is offered for every song PT3 can hold, whichever view wrote
// it: the offer (core.pt3Offer) is read from the fit, never from the view.
// A song with Simple parts, moves or anything else the app writes is
// offered where its frames fit PT3 exactly; otherwise PT3 is not offered,
// with the fit's own reasons, and no file is written. Tuning that comes
// only from PT3's note tables is reported in cents with the warning over
// 50 cents. The live check (core.pt3Marks) marks the limits PT3's cells
// cannot hold as written; the app's own ways (parts, extra columns, moves,
// lane sounds) are not marked: the fit decides. Replaces the offer of
// 10 December 2026 ("PT3 only for songs written for PT3", reason.written-*).
'use strict';
const heldSong = (s) => require('../../helpers/song-held.js').held(global.App.core, s);
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/formats/pt3-fit.js');
const { formats: F, core } = App;

const cellSong = () => {
  const s = core.createSong({ title: 'Cells' });
  s.patterns[0].channels['1A'][0] = { note: 60, sample: 0, volume: 15 };
  s.patterns[0].channels['1A'][4] = { note: 64, sample: 0, volume: 15 };
  require('../../helpers/song-held.js').held(global.App.core, s);
  return s;
};
const withParts = () => {
  const s = cellSong();
  s.patterns[0].parts = { tune: [{ row: 0, note: 60, length: 4 }] };
  return s;
};
const played = (song, r) => {
  const want = core.sequenceSong(core.withInstrumentEnvelopes(song)).chips[0];
  const got = core.sequenceSong(F.importPT3(r.bytes).song).frames;
  return F.comparePT3Frames(want, got, r.tuning ? (r.tuning.playedCents !== undefined ? r.tuning.playedCents : r.tuning.largestCents) : 0).exact === want.length;
};

describe('the offer is the fit\'s answer', () => {
  it('pt3Offer reads a fit: a file given is offered; none given is not, with the fit\'s reasons; no fit yet is not known', () => {
    expect(core.pt3Offer({ ok: true, bytes: new Uint8Array(1), tuning: null })).toEqual({ offered: true, reasons: [], tuning: null });
    const reasons = [{ id: 'reason.samples', values: { n: 40, max: 31 } }];
    expect(core.pt3Offer({ ok: false, reasons })).toEqual({ offered: false, reasons, tuning: null });
    expect(core.pt3Offer(null).offered).toBe(null);
    expect(core.pt3Offer({ ok: false, pending: true, notes: [] }).offered).toBe(null);
  });

  it('a song of cells, using only what PT3 holds, is offered and written', () => {
    const song = cellSong();
    const r = F.exportPT3(song);
    expect(r.ok).toBe(true);
    expect(r.offered).toBe(true);
    expect(r.bytes.length > 0).toBe(true);
    expect(played(song, r)).toBe(true);
  });

  it('a song with Simple parts is offered where its frames fit, and written exactly', () => {
    const song = withParts();
    const r = F.exportPT3(song);
    expect(r.ok).toBe(true);
    expect(r.offered).toBe(true);
    expect(r.report.path).toBe('fitted');
    expect(played(song, r)).toBe(true);
  });

  it('a song with a vibrato is fitted like any other (pt3-spec.md 16.4 step 6): offered here, written exactly', () => {
    const moved = cellSong();
    moved.patterns[0].channels['1A'][0].effects = [{ type: 'vibrato', frames: 4, depth: 2 }];
    expect(core.validateSong(heldSong(moved)).ok).toBe(true);
    const r = F.exportPT3(moved);
    expect(r.offered).toBe(true);
    expect(played(moved, r)).toBe(true);
  });

  it('a song PT3 cannot hold is not offered: the fit\'s reason, no file', () => {
    const song = cellSong();
    song.target.rate = 100;
    const r = F.exportPT3(song);
    expect(r.ok).toBe(false);
    expect(r.offered).toBe(false);
    expect(r.bytes).toBe(undefined);
    expect(r.reasons).toEqual([{ id: 'reason.showcase', values: { what: 'rate' } }]);
    expect(r.notes.map((n) => n.id)).toEqual(['not-fit', 'reason.showcase', 'not-fit-next']);
    expect(core.pt3Offer(r).reasons).toEqual(r.reasons);
  });

  it('no reason says a song is not written for PT3', () => {
    for (const song of [cellSong(), withParts()]) {
      const r = F.exportPT3(song);
      expect((r.reasons || []).some((x) => /written/.test(x.id))).toBe(false);
      expect((r.notes || []).some((n) => /written/.test(n.id))).toBe(false);
    }
  });

  it('tuning from PT3\'s note tables only is reported in cents and still offered', () => {
    const r = F.exportPT3(cellSong());
    const offer = core.pt3Offer(r);
    expect(offer.offered).toBe(true);
    // 16.3 cents on the 128K, the song's machine [M, 18 December 2026].
    expect(offer.tuning.cents > 0 && offer.tuning.cents < 50).toBe(true);
    expect(offer.tuning.warn).toBe(false);
    expect(r.notes.some((n) => n.id === 'tuning' || n.id === 'tuning-unmoved')).toBe(true);
  });

  it('the warning over 50 cents (D0k\'s threshold, EXP-012): offered, the far notes named', () => {
    const offer = core.pt3Offer({ ok: true, tuning: { largestCents: 107.3, playedCents: 107.3, far: [37], farCents: 107.3 } });
    expect(offer).toEqual({ offered: true, reasons: [], tuning: { cents: 107.3, warn: true, far: [37], farCents: 107.3 } });
  });

  it('an imported PT3 is offered again and writes back exactly', () => {
    const first = F.exportPT3(cellSong());
    const back = F.importPT3(first.bytes);
    expect(back.ok).toBe(true);
    const again = F.exportPT3(back.song);
    expect(again.ok).toBe(true);
    expect(again.offered).toBe(true);
    const want = core.sequenceSong(back.song).frames;
    const got = core.sequenceSong(F.importPT3(again.bytes).song).frames;
    expect(F.comparePT3Frames(want, got, 0).exact).toBe(want.length);
  });
});

describe('the live check: the limits PT3\'s cells cannot hold as written, where they are', () => {
  it('a clean cell song finds nothing; whether PT3 is offered is not known without the fit', () => {
    const m = core.pt3Marks(cellSong());
    expect(m.ok).toBe(true);
    expect(m.offered).toBe(null);
    expect(m.findings).toEqual([]);
  });

  it('given the fit, the marks carry its offer and reasons', () => {
    const song = cellSong();
    song.target.rate = 100;
    const r = F.exportPT3(song);
    const m = core.pt3Marks(song, r);
    expect(m.offered).toBe(false);
    expect(m.reasons).toEqual(r.reasons);
    expect(core.pt3Marks(cellSong(), F.exportPT3(cellSong())).offered).toBe(true);
  });

  it('a block with parts is not marked: the fit decides from the frames', () => {
    const m = core.pt3Marks(withParts());
    expect(m.ok).toBe(true);
    expect(m.blocks).toEqual({});
  });

  it('a note below C-1 is marked on its cell (block, channel, row)', () => {
    const song = cellSong();
    song.patterns[0].channels['1B'][3] = { note: 22, sample: 0, volume: 15 };
    const m = core.pt3Marks(song);
    expect(Object.keys(m.cells)).toEqual(['0:1:3']);
    expect(m.cells['0:1:3'][0].id).toBe('note-low');
    expect(m.ok).toBe(false);
  });

  it('a sound longer than PT3 holds is marked on that sound', () => {
    const song = cellSong();
    const frames = [];
    for (let i = 0; i < 70; i++) frames.push({ tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 });
    song.samples[0] = core.instrumentForm.toStored({ name: '', frames, loop: 0 });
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

  it('agrees with the cells path: the same song is not written cell for cell, in the same words', () => {
    const song = cellSong();
    song.patterns[0].channels['1B'][3] = { note: 22, sample: 0, volume: 15 };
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
