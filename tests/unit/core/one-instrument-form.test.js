// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-032, FMT-033, NFR-011. One form (D0k, 21 December 2026): every song made in the app lists
// its instruments in the one sounds list and every cell, a part note's own cells too, names its
// instrument by id. A new song's first instrument is #1; a part note's cell naming its instrument by
// id passes the song check and plays every frame as the same note naming it by `sample`, on both
// machines; the Pro lesson song holds no cell naming an instrument by `sample`.
'use strict';
const heldSong = (s) => require('../../helpers/song-held.js').held(global.App.core, s);
const { describe, it, expect } = require('../../helpers/harness.js');
const G = require('../../helpers/plan-guard.js');
const { bySample } = require('../../helpers/instrument-ids.js');

const App = G.app();
require('../../helpers/harness.js').load('src/core/list-items.js');
const core = App.core;
const MACHINES = ['ZX128', 'PENTAGON'];
const line = (volume, o) => Object.assign({ tone: true, noise: false, env: false, volume, pitch: 0, noiseOffset: 0, volumeSlide: 0 }, o || {});
const frames = (s) => JSON.stringify(core.sequenceSong(heldSong(s)).frames);
const clone = (x) => JSON.parse(JSON.stringify(x));

// A song in parts whose Tune note names two instruments in its own cells, as the app writes them.
function partsSong(machine) {
  const s = core.createSong({ rows: 16, target: { machine } });
  s.speed = 2;
  core.setPlaysOnce(s, true);
  const a = core.instrumentAdd(s, { name: 'a', loop: 0, frames: [line(13, { pitch: 3 })] });
  const b = core.instrumentAdd(s, { name: 'b', loop: 0, frames: [line(9, { noise: true, noiseOffset: 2 })] });
  const first = { at: 0 };
  const later = { at: 3 };
  core.setCellInstrument(s, first, a);
  core.setCellInstrument(s, later, b);
  s.patterns[0].parts = { tune: [{ row: 0, length: 8, note: 60, cells: [first, later] }, { row: 8, length: 4, note: 64 }] };
  require('../../helpers/song-held.js').held(global.App.core, s);
  return s;
}
// The same song with the part note's cells naming the instruments by `sample` (the earlier form).
function partsBySample(song) {
  const s = clone(song);
  s.patterns[0].parts.tune[0].cells = song.patterns[0].parts.tune[0].cells.map((c) => core.cellBySample(song, c));
  require('../../helpers/song-held.js').held(global.App.core, s);
  return s;
}

describe('a song made in the app lists its instruments', () => {
  it('the first instrument is #1 of the one sounds list, and the song check takes it', () => {
    for (const m of MACHINES) {
      const s = core.createSong({ target: { machine: m } });
      expect(s.palette).toEqual({ name: '', sounds: [{ id: '#1', kind: 'instrument', sample: 0, list: true }] });
      expect(core.listsInstruments(s)).toBe(true);
      expect(core.validateSong(heldSong(s)).errors).toEqual([]);
    }
  });
  it('the Pro lesson song lists every instrument and names each by id in its cells', () => {
    const s = App.ui.lessonsModel.buildProSong();
    expect(s.samples.every((x, place) => !!core.instrumentEntryOf(s, core.instrumentIdAt(s, place)))).toBe(true);
    let bySampleCells = 0;
    let byId = 0;
    s.patterns.forEach((p) => Object.keys(p.channels).forEach((k) => p.channels[k].forEach((c) => {
      if (c && c.sample !== undefined) bySampleCells++;
      if (c && core.namesInstrumentById(s, c)) byId++;
    })));
    expect(bySampleCells).toBe(0);
    expect(byId > 0).toBe(true);
    expect(core.validateSong(heldSong(s)).errors).toEqual([]);
    for (const m of MACHINES) {
      const t = clone(s);
      t.target = core.createSong({ target: { machine: m } }).target;
      expect(frames(core.soundForm.songAtClock(t))).toBe(frames(core.soundForm.songAtClock(bySample(App, t))));
    }
  });
});

describe('a part note\'s own cells name their instrument by id', () => {
  it('written by id, pass the song check and play every frame as by `sample`, on both machines', () => {
    for (const m of MACHINES) {
      const s = partsSong(m);
      const cells = s.patterns[0].parts.tune[0].cells;
      expect(cells).toEqual([{ at: 0, sound: core.instrumentRef(core.instrumentEntryOf(s, 1)) }, { at: 3, sound: core.instrumentRef(core.instrumentEntryOf(s, 2)) }]);
      expect(core.validateSong(heldSong(s)).errors).toEqual([]);
      const plain = partsBySample(s);
      expect(plain.patterns[0].parts.tune[0].cells).toEqual([{ at: 0, sample: 1 }, { at: 3, sample: 2 }]);
      expect(frames(s)).toBe(frames(plain));
      // The song check takes the earlier form still, until the hand-built tests move (part 4).
      expect(core.validateSong(heldSong(plain)).errors).toEqual([]);
    }
  });
  it('core.listInstruments names them by id; the exports\' form names them by place', () => {
    const s = partsBySample(partsSong('ZX128'));
    core.listInstruments(s);
    expect(s.patterns[0].parts.tune[0].cells.every((c) => c.sample === undefined && typeof c.sound === 'number')).toBe(true);
    const out = core.instrumentsByPlace(s);
    expect(out.patterns[0].parts.tune[0].cells).toEqual([{ at: 0, sample: core.instrumentPlace(s, 1) }, { at: 3, sample: core.instrumentPlace(s, 2) }]);
  });
  it('the song check refuses a number naming no instrument, and one beside `sample`', () => {
    const none = partsSong('ZX128');
    none.patterns[0].parts.tune[0].cells[1].sound = 40;
    expect(core.validateSong(heldSong(none)).errors.join()).toContain('there is no instrument listed as #40');
    const both = partsSong('ZX128');
    both.patterns[0].parts.tune[0].cells[0].sample = 1;
    expect(core.validateSong(heldSong(both)).errors.join()).toContain('is named by the sound: not written beside it');
  });
  it('Delete of an instrument a part note\'s cell names by id ends the note there, as by `sample`', () => {
    const s = partsSong('ZX128');
    const plain = partsBySample(s);
    core.deleteItems(s, 'instruments', [core.instrumentPlace(s, 2)]);
    core.deleteItems(plain, 'instruments', [core.instrumentPlace(plain, 2)]);
    expect(s.patterns[0].parts.tune[0].length).toBe(3);
    expect(plain.patterns[0].parts.tune[0].length).toBe(3);
    expect(frames(s)).toBe(frames(plain));
    expect(core.validateSong(heldSong(s)).errors).toEqual([]);
  });
});
