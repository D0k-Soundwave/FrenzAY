// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-026, ARC-001, VCH-001, EDT-006, FMT-030, FMT-033, SND-019. Pro's edits on a
// labelled block, the second half's first piece (one-format.md 5.1 and 5.3;
// every-view.md 3.3): sound (a palette tone; a kit drum turns the note into a hit;
// a song instrument is the cell's instrument), volume, Fade in and out over the
// selection's records, the effect column on the head cell, noise and the
// envelope with its period on the cell typed (a later cell of a sounding note is
// a rest cell of its record), ornament (on a chord the chord selector, on a note
// its head cell), and a carried instrument when typing. Each edit
// (core.planEdits.edit, core.planEdits.fade) is made on a block of parts written
// as labelled cells and the same edit on the same block of parts
// (core.partCells): the rebuilt planner input is the parts block's, it plays the
// parts block's frames on the 128K and the Pentagon, the song check passes, the
// records not named are kept, one store step. A note playing a song instrument
// says every cell field in its cells; on a note playing a tone sound, a field
// only an instrument takes from its cell (a later volume, a slide, noise,
// envelope, ornament) needs the planner-made instrument, not built yet: the edit
// writes nothing and names it ('needs-made-instrument').
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const { App, core, C, clone, pair, both, checked, headId, othersKept } = require('../../helpers/plan-edits-check.js');

const TUNE = { tune: [{ row: 0, length: 8, note: 60, sound: 'plain' }, { row: 8, length: 6, note: 64, sound: 'plain' }] };
const cellsOf = (song, ch) => core.songChips.cellsOfChannel(song.patterns[0], ch);
const withOrnament = (s) => { s.ornaments.push({ name: '', loop: 0, steps: [0, 4, 7] }); };
// The first instrument's id (FMT-033).
const firstInstrument = (song) => core.instrumentIdAt(song, 0);
// Instruments that use the noise and the buzz (their switches on), after the song's first.
function withUsing(s) {
  const one = s.samples[0];
  [{ tone: true, noise: true }, { tone: true, buzz: true }].forEach((sw) => {
    const x = clone(one);
    x.lanes.switches = { steps: [sw], loop: 0 };
    s.samples.push(x);
  });
}
// A song whose first Tune note plays the song's instrument at `place` (0:
// its first; withUsing's 1 the noise, 2 the buzz), as a block of parts and
// written as labelled cells.
function instrumentPair(m, parts, opts, place) {
  const pr = pair(m, parts || TUNE, opts);
  const x = both(pr, { channel: 0, row: 0 }, { kind: 'sound', sample: core.instrumentIdAt(pr.parts, place || 0) });
  return { parts: x.P, labelled: x.L };
}
// Nothing written: the labelled song is as it was.
function nothingWritten(x, before) {
  expect(JSON.stringify(x.L)).toBe(JSON.stringify(before));
}

for (const m of C.MACHINES) {
  const on = ' (' + C.NAME[m] + ')';
  describe('Pro\'s edits on a labelled block: sound' + on, () => {
    it('a palette tone: the head cell names it, the record keeps its id' + on, () => {
      const pr = pair(m, TUNE);
      const first = headId(pr.labelled, 0, 0);
      const x = both(pr, { channel: 0, row: 0 }, { kind: 'sound', sound: 'hissy' });
      checked(x, pr.labelled);
      expect(x.rl.changed).toEqual([first]);
      expect(cellsOf(x.L, 0)[0].sound).toEqual({ id: 'hissy' });
      othersKept(pr.labelled, x.L, [first]);
    });
    it('a kit drum turns the note into a hit' + on, () => {
      const pr = pair(m, TUNE);
      const x = both(pr, { channel: 0, row: 8 }, { kind: 'sound', drum: 'snare' });
      checked(x, pr.labelled);
      expect(x.rl.landed.part).toBe('drums');
      expect(core.planCells.intent(x.L, 0).parts.tune.map((n) => n.row)).toEqual([0]);
      const hits = core.planCells.intent(x.L, 0).parts.drums;
      expect(hits.map((h) => [h.row, h.drum])).toEqual([[8, 'snare']]);
    });
    it('a song instrument: the head cell plays it, the record keeps the note\'s own tone' + on, () => {
      const pr = pair(m, TUNE);
      const first = headId(pr.labelled, 0, 0);
      const x = both(pr, { channel: 0, row: 0 }, { kind: 'sound', sample: firstInstrument(pr.parts) });
      checked(x, pr.labelled);
      expect(x.rl.changed).toEqual([first]);
      const head = cellsOf(x.L, 0)[0];
      expect(core.cellInstrument(x.L, head)).toBe(firstInstrument(x.L));
      expect(head.sound === undefined || core.namesInstrumentById(x.L, head)).toBe(true);
      expect(x.L.patterns[0].labels.notes[first].tone).toBe('plain');
      othersKept(pr.labelled, x.L, [first]);
    });
    it('the instrument taken off again: the note plays its own tone' + on, () => {
      const pr = instrumentPair(m);
      const first = headId(pr.labelled, 0, 0);
      const x = both(pr, { channel: 0, row: 0 }, { kind: 'sound', sample: null });
      checked(x, pr.labelled);
      expect(cellsOf(x.L, 0)[0].sound).toEqual({ id: 'plain' });
      expect(x.L.patterns[0].labels.notes[first].tone).toBe(undefined);
    });
    it('a hit given another kit drum' + on, () => {
      const pr = pair(m, { tune: [{ row: 0, length: 16, note: 60, sound: 'plain' }], drums: [{ row: 4, drum: 'kick' }] });
      const H = core.partColumns.heard(pr.parts, 0).pieces.filter((p) => p.heard && p.role === 'drum')[0];
      const x = both(pr, { channel: H.channel, row: 4 }, { kind: 'sound', drum: 'snare' });
      checked(x, pr.labelled);
      expect(core.planCells.intent(x.L, 0).parts.drums.map((h) => h.drum)).toEqual(['snare']);
    });
    it('not on a head: nothing written, the status line says so' + on, () => {
      const pr = pair(m, TUNE);
      const x = both(pr, { channel: 0, row: 3 }, { kind: 'sound', sound: 'hissy' });
      expect(x.rp.notice).toBe('sound-not-head');
      expect(x.rl.notice).toBe('sound-not-head');
      nothingWritten(x, pr.labelled);
    });
    it('typing with a carried instrument: the new note plays it' + on, () => {
      const pr = pair(m, TUNE);
      const x = both(pr, { channel: 0, row: 4 }, { kind: 'note', note: 67 }, { sample: firstInstrument(pr.parts) });
      checked(x, pr.labelled);
      expect(x.rl.added.length).toBe(1);
      expect(core.cellInstrument(x.L, cellsOf(x.L, 0)[4])).toBe(firstInstrument(x.L));
    });
  });

  describe('Pro\'s edits on a labelled block: volume and Fade' + on, () => {
    it('volume on a head: the head cell\'s volume, the record\'s loudness' + on, () => {
      const pr = pair(m, TUNE);
      const first = headId(pr.labelled, 0, 0);
      const x = both(pr, { channel: 0, row: 0 }, { kind: 'volume', volume: 9 });
      checked(x, pr.labelled);
      expect(x.rl.changed).toEqual([first]);
      expect(cellsOf(x.L, 0)[0].volume).toBe(9);
      othersKept(pr.labelled, x.L, [first]);
    });
    it('volume on a chord: the chord\'s loudness' + on, () => {
      const pr = pair(m, { chords: [{ row: 0, length: 8, note: 60 }, { row: 0, length: 8, note: 64 }, { row: 0, length: 8, note: 67 }] });
      const id = pr.labelled.patterns[0].labels.chords[0].id;
      const ch = core.songChips.indexOfAddress(core.planCells.recordsOf(pr.labelled.patterns[0]).records[id].cells[0].address);
      const x = both(pr, { channel: ch, row: 0 }, { kind: 'volume', volume: 10 });
      // A chord turned on one channel is not said by its cells yet (with D0k): the input is.
      checked(x, pr.labelled, false);
      expect(core.planCells.intent(x.L, 0).parts.chords.map((n) => n.loudness)).toEqual([10, 10, 10]);
    });
    it('volume on a hit: its level' + on, () => {
      const pr = pair(m, { tune: [{ row: 0, length: 16, note: 60, sound: 'plain' }], drums: [{ row: 4, drum: 'kick' }] });
      const H = core.partColumns.heard(pr.parts, 0).pieces.filter((p) => p.heard && p.role === 'drum')[0];
      const x = both(pr, { channel: H.channel, row: 4 }, { kind: 'volume', volume: 8 });
      checked(x, pr.labelled);
      expect(core.planCells.intent(x.L, 0).parts.drums[0].level).toBe(1);
    });
    it('volume on a later step of a note playing an instrument: a rest cell of its record' + on, () => {
      const pr = instrumentPair(m);
      const first = headId(pr.labelled, 0, 0);
      const x = both(pr, { channel: 0, row: 3 }, { kind: 'volume', volume: 7 });
      checked(x, pr.labelled);
      expect(cellsOf(x.L, 0)[3]).toEqual({ volume: 7 });
      expect(core.labels.labelAt(x.L.patterns[0], { address: core.songChips.addressOf(0), column: 0, row: 3 })).toEqual({ id: first, role: 'rest' });
    });
    it('volume on a later step of a note playing a tone sound: nothing written yet' + on, () => {
      const pr = pair(m, TUNE);
      const x = both(pr, { channel: 0, row: 3 }, { kind: 'volume', volume: 7 });
      expect(x.rl.notice).toBe('needs-made-instrument');
      nothingWritten(x, pr.labelled);
    });
    it('nothing sounding: nothing written, the status line says so' + on, () => {
      const pr = pair(m, { tune: [{ row: 0, length: 4, note: 60, sound: 'plain' }] });
      const x = both(pr, { channel: 0, row: 10 }, { kind: 'volume', volume: 7 });
      expect(x.rl.notice).toBe(x.rp.notice);
      expect(x.rl.notice).toBe('nothing-sounding');
      nothingWritten(x, pr.labelled);
    });
    it('Fade in over the selection\'s records' + on, () => {
      const pr = pair(m, { tune: [{ row: 0, length: 4, note: 60, sound: 'plain' }, { row: 4, length: 4, note: 62, sound: 'plain' }, { row: 8, length: 4, note: 64, sound: 'plain' }, { row: 12, length: 4, note: 65, sound: 'plain' }] });
      const sel = { rows: [0, 11], channels: [0, 2] };
      const P = clone(pr.parts);
      core.partCells.fade(P, 0, sel, 3, 12);
      const L = clone(pr.labelled);
      const r = core.planEdits.fade(L, 0, sel, 3, 12);
      const x = { P, L, rp: null, rl: r };
      checked(x, pr.labelled);
      expect([0, 4, 8, 12].map((row) => cellsOf(L, 0)[row].volume)).toEqual([3, 8, 12, 15]);
      expect(r.changed.length).toBe(3);
    });
  });

  describe('Pro\'s edits on a labelled block: effect, noise, envelope, ornament' + on, () => {
    it('a glide (portamento) on a head: the head cell\'s effect' + on, () => {
      const pr = pair(m, TUNE);
      const x = both(pr, { channel: 0, row: 8 }, { kind: 'effect', effects: [{ type: 'portamento', delay: 1, step: 20 }] });
      checked(x, pr.labelled);
      expect(cellsOf(x.L, 0)[8].effects).toEqual([{ type: 'portamento', delay: 1, step: 20 }]);
    });
    it('an effect on the head of a note playing an instrument: the head cell\'s effect' + on, () => {
      const pr = instrumentPair(m);
      const x = both(pr, { channel: 0, row: 0 }, { kind: 'effect', effects: [{ type: 'slide', delay: 1, step: 20 }] });
      checked(x, pr.labelled);
      expect(cellsOf(x.L, 0)[0].effects).toEqual([{ type: 'slide', delay: 1, step: 20 }]);
    });
    it('a slide on a note playing a tone sound: nothing written yet' + on, () => {
      const pr = pair(m, TUNE);
      const x = both(pr, { channel: 0, row: 8 }, { kind: 'effect', effects: [{ type: 'slide', delay: 1, step: 20 }] });
      expect(x.rl.notice).toBe('needs-made-instrument');
      nothingWritten(x, pr.labelled);
    });
    it('noise on a later step of a note playing an instrument: a rest cell of its record' + on, () => {
      const pr = instrumentPair(m, TUNE, { song: withUsing }, 1);
      const first = headId(pr.labelled, 0, 0);
      const x = both(pr, { channel: 0, row: 2 }, { kind: 'noise', noise: 5 });
      checked(x, pr.labelled);
      expect(cellsOf(x.L, 0)[2]).toEqual({ noise: 5 });
      expect(core.labels.labelAt(x.L.patterns[0], { address: core.songChips.addressOf(0), column: 0, row: 2 })).toEqual({ id: first, role: 'rest' });
    });
    it('the envelope and its period on the head of a note playing an instrument' + on, () => {
      const pr = instrumentPair(m, TUNE, { song: withUsing }, 2);
      const env = { shape: 10, period: 300 };
      const x = both(pr, { channel: 0, row: 0 }, { kind: 'envelope', envelope: env });
      checked(x, pr.labelled);
      expect(cellsOf(x.L, 0)[0].envelope).toEqual(env);
    });
    it('noise, envelope or ornament on a note playing a tone sound: nothing written yet' + on, () => {
      const pr = pair(m, TUNE, { song: withOrnament });
      [{ kind: 'noise', noise: 5 }, { kind: 'envelope', envelope: { shape: 10, period: 300 } }, { kind: 'ornament', ornament: 1 }].forEach((e) => {
        const x = both(pr, { channel: 0, row: 0 }, e);
        expect(x.rl.notice).toBe('needs-made-instrument');
        nothingWritten(x, pr.labelled);
      });
    });
    it('ornament on the head of a note playing an instrument: the head cell\'s ornament' + on, () => {
      const pr = instrumentPair(m, TUNE, { song: withOrnament });
      const x = both(pr, { channel: 0, row: 0 }, { kind: 'ornament', ornament: 1 });
      checked(x, pr.labelled);
      expect(cellsOf(x.L, 0)[0].ornament).toBe(1);
    });
    it('ornament on a chord: the chord selector opens, nothing written' + on, () => {
      const pr = pair(m, { chords: [{ row: 0, length: 8, note: 60 }, { row: 0, length: 8, note: 64 }, { row: 0, length: 8, note: 67 }] });
      const id = pr.labelled.patterns[0].labels.chords[0].id;
      const ch = core.songChips.indexOfAddress(core.planCells.recordsOf(pr.labelled.patterns[0]).records[id].cells[0].address);
      const x = both(pr, { channel: ch, row: 0 }, { kind: 'ornament', ornament: 1 });
      expect(x.rp.open).toBe('chord-selector');
      expect(x.rl.open).toBe('chord-selector');
      nothingWritten(x, pr.labelled);
    });
  });

  describe('Pro\'s edits on a labelled block: the second half is one Undo step each' + on, () => {
    it('a sound edit and a Fade, each one store step, Undo puts the song back' + on, () => {
      const pr = pair(m, TUNE);
      const store = App.ui.createStore({ song: clone(pr.labelled) });
      const before = JSON.stringify(store.state.song);
      expect(store.edit((song) => { core.planEdits.edit(song, 0, { channel: 0, row: 0 }, { kind: 'sound', sample: firstInstrument(song) }); return true; }, null)).toBe(true);
      const sounded = JSON.stringify(store.state.song);
      expect(store.edit((song) => { core.planEdits.fade(song, 0, { rows: [0, 15], channels: [0, 2] }, 5, 15); return true; }, null)).toBe(true);
      expect(core.validateSong(store.state.song).errors).toEqual([]);
      expect(store.undo()).toBe(true);
      expect(JSON.stringify(store.state.song)).toBe(sounded);
      expect(store.undo()).toBe(true);
      expect(JSON.stringify(store.state.song)).toBe(before);
    });
  });
}
