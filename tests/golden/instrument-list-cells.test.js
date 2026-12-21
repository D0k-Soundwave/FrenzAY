// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-033, FMT-032, EXP-008, EXP-012. Imports keep everything (D0k, 20 December 2026): a song's
// instruments in its one sounds list, each with a permanent id of the song's own (`{ id: '#n', kind:
// 'instrument', sample, list: true }`, core.listInstruments), and its cells naming them by that id
// (`sound: n`, the number of the id '#n', the shortest form that keeps the id, D0k 21 December 2026)
// in place of `sample`, beside everything else the cell holds. Such a cell plays, is
// read and exports as an instrument cell: every song the guards hold, so written, plays the same
// register frames on the 128K and the Pentagon and makes the same .pt3, .psg, .ym, .vgm and .musicxml
// (or the same refusal), and the real PT3 files and the guard's quick songs every Spectrum export (xay,
// tap, tzx, asm, each song form, the builds), byte for byte. Only the project file is left out: it
// holds the song as in memory.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const G = require('../helpers/foundation-guard.js');
const guard = require('../helpers/plan-guard.js');
const { bySample } = require('../helpers/instrument-ids.js');

const App = guard.app();
if (!App.core.deleteItems) load('src/core/list-items.js');
const core = App.core;
const word = (m) => (m === 'ZX128' ? '128K' : 'Pentagon');
const clone = (x) => JSON.parse(JSON.stringify(x));

function listed(song) {
  const out = clone(song);
  core.listInstruments(out);
  return out;
}
// How many cells name an instrument by id.
function byId(song) {
  let n = 0;
  const lists = [song.patterns].concat((song.subsongs || []).map((s) => s.patterns || []));
  lists.forEach((ps) => ps.forEach((p) => Object.keys(p.channels || {}).forEach((a) => (p.channels[a] || []).forEach((c) => { if (c && core.namesInstrumentById(song, c)) n++; }))));
  return n;
}
function withoutProject(rec) {
  const out = clone(rec);
  for (const part of ['quick', 'exports']) {
    if (!out[part] || !out[part].files) continue;
    for (const k of Object.keys(out[part].files)) if (k.startsWith('project ')) delete out[part].files[k];
  }
  return out;
}

const SHIPPED = G.shippedSongs();
const shippedIds = new Set(SHIPPED.map((s) => s[0]));
const OTHERS = guard.songs().filter(([id]) => !shippedIds.has(id) && !id.startsWith('starter ') && id !== 'demo');

describe('instruments named by id: what the cells hold reads the same', () => {
  it('a cell names its instrument by sample or by the id of its sound in the list, and is given one in the form the song lists it', () => {
    // A song in the earlier form (built by hand, its instruments not listed): a song made in the app lists them.
    expect(core.listsInstruments(core.createSong({ rows: 8 }))).toBe(true);
    const s = bySample(App, core.createSong({ rows: 8 }));
    const id0 = core.instrumentIdAt(s, 0);
    const col = s.patterns[0].channels[Object.keys(s.patterns[0].channels)[0]];
    col[0] = { note: 60, sample: id0, volume: 12 };
    expect(core.cellInstrument(s, col[0])).toBe(id0);
    expect(core.listsInstruments(s)).toBe(false);
    core.listInstruments(s);
    expect(core.listsInstruments(s)).toBe(true);
    const e = core.instrumentEntryOf(s, id0);
    expect(e).toEqual({ id: '#1', kind: 'instrument', sample: id0, list: true });
    // The cell names it by id, in the place `sample` stood.
    expect(col[0]).toEqual({ note: 60, sound: 1, volume: 12 });
    expect(Object.keys(col[0])).toEqual(['note', 'sound', 'volume']);
    expect(core.cellInstrument(s, col[0])).toBe(id0);
    expect(core.namesInstrumentById(s, col[0])).toBe(true);
    expect(core.validateSong(s).errors).toEqual([]);
    // Given an instrument, a cell of a song that lists them names it by id; taken off, nothing is left.
    col[2] = { note: 62 };
    core.setCellInstrument(s, col[2], id0);
    expect(col[2]).toEqual({ note: 62, sound: 1 });
    core.clearCellInstrument(s, col[2]);
    expect(col[2]).toEqual({ note: 62 });
    // A song that does not list them keeps `sample`.
    const t = bySample(App, core.createSong({ rows: 8 }));
    const c2 = { note: 60, sound: { id: 'nope' } };
    const c3 = { note: 60 };
    core.setCellInstrument(t, c3, 0);
    expect(c3).toEqual({ note: 60, sample: 0 });
    // A cell naming another sound is not one naming an instrument.
    expect(core.cellInstrument(t, c2)).toBe(undefined);
  });

  it('a listed instrument is named by its number alone: one form, the song check refusing the others', () => {
    const s = core.createSong({ rows: 8 });
    const col = s.patterns[0].channels[Object.keys(s.patterns[0].channels)[0]];
    col[0] = { note: 60, sample: 0 };
    core.listInstruments(s);
    expect(col[0]).toEqual({ note: 60, sound: 1 });
    expect(JSON.stringify(col[0])).toBe('{"note":60,"sound":1}');
    expect(core.validateSong(s).errors).toEqual([]);
    // The object form for a listed instrument is not written: one form.
    const obj = clone(s); obj.patterns[0].channels[Object.keys(obj.patterns[0].channels)[0]][0] = { note: 60, sound: { id: '#1' } };
    expect(core.validateSong(obj).errors.join('\n')).toContain('named by its number');
    // A number names an instrument's own list sound, and only one the song has.
    const none = clone(s); none.patterns[0].channels[Object.keys(none.patterns[0].channels)[0]][0] = { note: 60, sound: 7 };
    expect(core.validateSong(none).ok).toBe(false);
    const half = clone(s); half.patterns[0].channels[Object.keys(half.patterns[0].channels)[0]][0] = { note: 60, sound: 1.5 };
    expect(core.validateSong(half).ok).toBe(false);
    // The project file holds the cell as memory does, and reads it back the same.
    const w = core.writeProject(s);
    expect(w.ok).toBe(true);
    expect(w.text).toContain('{"note":60,"sound":1}');
    const r = core.readProject(w.text);
    expect(r.ok).toBe(true);
    expect(r.song.patterns[0].channels[Object.keys(r.song.patterns[0].channels)[0]][0]).toEqual({ note: 60, sound: 1 });
    expect(core.cellInstrument(r.song, col[0])).toBe(core.instrumentIdAt(s, 0));
  });

  it('the export form names each instrument by its place, and the cell machine plays and exports such a cell', () => {
    const s = core.createSong({ rows: 8 });
    const col = s.patterns[0].channels[Object.keys(s.patterns[0].channels)[0]];
    col[0] = { note: 60, sample: 0, ornament: 0, envelope: { shape: 10, period: 200 } };
    core.listInstruments(s);
    expect(core.hasSoundCells(s)).toBe(false);
    const placed = core.instrumentsByPlace(s);
    const c = placed.patterns[0].channels[Object.keys(placed.patterns[0].channels)[0]][0];
    expect(c).toEqual({ note: 60, sample: 0, ornament: 0, envelope: { shape: 10, period: 200 } });
    // A note end written after it is `off`, as after any instrument note.
    expect(core.noteEndFor(col[0], s)).toBe('off');
  });

  it('the song check refuses an instrument listed twice, a list sound that is not an instrument, or one with a name, colour or out mark', () => {
    const s = core.createSong({ rows: 8 });
    core.listInstruments(s);
    const ok = clone(s);
    expect(core.validateSong(ok).errors).toEqual([]);
    const twice = clone(s); twice.palette.sounds.push({ id: '#9', kind: 'instrument', sample: twice.palette.sounds[0].sample, list: true });
    expect(core.validateSong(twice).errors.join('\n')).toContain('listed more than once');
    const named = clone(s); named.palette.sounds[0].name = 'x';
    expect(core.validateSong(named).errors.join('\n')).toContain('an instrument\'s own sound has none');
    const notTrue = clone(s); notTrue.palette.sounds[0].list = 1;
    expect(core.validateSong(notTrue).ok).toBe(false);
    const tone = clone(s); tone.palette.sounds[0].kind = 'tone';
    expect(core.validateSong(tone).ok).toBe(false);
    const none = clone(s); none.palette.sounds[0].sample = 77;
    expect(core.validateSong(none).errors.join('\n')).toContain('there is no instrument 77');
    // Never in the palette, never in a set-up.
    expect(core.paletteOf(s)).toEqual([]);
  });

  it('deleting an instrument stops the notes naming it by id, and takes its sound from the list', () => {
    const s = core.createSong({ rows: 8 });
    s.samples.push(clone(s.samples[0]));
    const col = s.patterns[0].channels[Object.keys(s.patterns[0].channels)[0]];
    col[0] = { note: 60, sample: 1 };
    col[4] = { note: 62, sample: 0 };
    const plain = clone(s);
    core.listInstruments(s);
    core.deleteItems(plain, 'instruments', [1]);
    core.deleteItems(s, 'instruments', [1]);
    expect(core.validateSong(s).errors).toEqual([]);
    expect(s.palette.sounds.map((e) => e.sample)).toEqual([0]);
    const cs = s.patterns[0].channels[Object.keys(s.patterns[0].channels)[0]];
    const cp = plain.patterns[0].channels[Object.keys(plain.patterns[0].channels)[0]];
    expect(cs[0]).toEqual(cp[0]);
    expect(core.cellInstrument(s, cs[4])).toBe(core.cellInstrument(plain, cp[4]));
  });
});

describe('instruments named by id: the shipped songs play and export as recorded', () => {
  const baseline = G.readBaseline();
  for (const [id, song] of SHIPPED) {
    for (const machine of G.MACHINES) {
      const parts = G.QUICK_SONGS.includes(id) ? ['quick', 'exports'] : ['quick'];
      it(`${id} on the ${word(machine)}: every instrument named by id`, () => {
        const twin = listed(song);
        expect(core.validateSong(twin).errors.slice(0, 3)).toEqual(core.validateSong(song).errors.slice(0, 3));
        const was = withoutProject(baseline.songs[id][machine]);
        const now = withoutProject(G.measure(twin, machine, parts));
        const moved = parts.flatMap((p) => G.differences(was[p], now[p], p));
        if (moved.length) throw new Error(`${id} on the ${word(machine)}, what moved:\n  ` + moved.join('\n  '));
      });
    }
  }
});

describe('instruments named by id: the other songs the guards hold play and export the same', () => {
  it('holds the real PT3 files', () => {
    expect(OTHERS.filter(([id]) => id.startsWith('pt3 ')).length).toBeGreaterThan(5);
  });
  for (const [id, song] of OTHERS) {
    const parts = id.startsWith('pt3 ') ? ['quick', 'exports'] : ['quick'];
    for (const machine of G.MACHINES) {
      it(`${id} on the ${word(machine)}: every instrument named by id`, () => {
        const twin = listed(song);
        if (id.startsWith('pt3 ')) expect(byId(twin)).toBeGreaterThan(0);
        expect(core.validateSong(twin).errors.slice(0, 3)).toEqual(core.validateSong(song).errors.slice(0, 3));
        const was = withoutProject(G.measure(song, machine, parts));
        const now = withoutProject(G.measure(twin, machine, parts));
        const moved = parts.flatMap((p) => G.differences(was[p], now[p], p));
        if (moved.length) throw new Error(`${id} on the ${word(machine)}, what moved:\n  ` + moved.join('\n  '));
      });
    }
  }
});
