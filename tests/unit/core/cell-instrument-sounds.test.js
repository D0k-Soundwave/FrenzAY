// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-032, FMT-033. Imports keep everything (D0k, 20 December 2026): a cell naming an instrument
// by its id in the song's one id space (`sound: { id }`, a palette instrument) may hold what a cell
// playing that instrument holds: its buzz, ornament, base noise, the keep-slide mark, any effect, and
// a change of instrument under a held note (the sound without a note). These take their part from the
// cell, as an instrument's own do; a palette tone and a drum still decide them themselves, and the
// song check refuses them beside those (cell-sounds.test.js). The proof that nothing heard changes:
// every PT3 and STC test song, its cells naming their instruments by id in place of `sample`, plays
// the same register frames on the 128K and the Pentagon.
'use strict';
const fs = require('fs');
const path = require('path');
const { describe, it, expect, REPO_ROOT } = require('../../helpers/harness.js');
const G = require('../../helpers/plan-guard.js');

const App = G.app();
const core = App.core;
const F = App.formats;
const clone = (x) => JSON.parse(JSON.stringify(x));
const MACHINES = ['ZX128', 'PENTAGON'];

// The song with every cell naming its instrument by `sample` (the imported song names each by its id
// in the song's one sounds list, core.listInstruments): the form it was read in before.
function bySample(song) {
  const s = clone(song);
  let changed = 0;
  const lists = [s.patterns].concat((s.subsongs || []).map((x) => x.patterns || []));
  lists.forEach((patterns) => patterns.forEach((p) => Object.keys(p.channels || {}).forEach((k) => {
    const col = p.channels[k];
    if (!Array.isArray(col)) return;
    col.forEach((c) => {
      if (!c || !core.namesInstrumentById(song, c)) return;
      const id = core.cellInstrument(song, c);
      delete c.sound;
      c.sample = id;
      changed++;
    });
  })));
  s.palette.sounds = s.palette.sounds.filter((e) => e.list !== true);
  // Every instrument as the editors hold it: an imported one is held in the stored shape (FMT-032).
  s.samples = s.samples.map((x) => (core.instrumentForm.isStored(x) ? core.instrumentForm.fromStored(x) : x));
  return { song: s, changed };
}
// How many cells name an instrument by `sample`.
function sampleCells(song) {
  let n = 0;
  [song.patterns].concat((song.subsongs || []).map((x) => x.patterns || [])).forEach((ps) => ps.forEach((p) => Object.keys(p.channels || {}).forEach((k) => (p.channels[k] || []).forEach((c) => { if (c && c.sample !== undefined) n++; }))));
  return n;
}

const frames = (song, machine) => {
  const s = clone(song);
  s.target = Object.assign({}, s.target, { machine });
  return core.renderRegisterFrames(core.soundForm.songAtClock ? core.soundForm.songAtClock(s) : s).map((r) => Array.from(r).join(','));
};

function songsOf(dir, parse) {
  const at = path.join(REPO_ROOT, 'docs/specs/test-songs', dir);
  if (!fs.existsSync(at)) return [];
  return fs.readdirSync(at).filter((f) => new RegExp('\\.' + dir + '$', 'i').test(f)).map((f) => ({ name: dir + '/' + f, song: parse(new Uint8Array(fs.readFileSync(path.join(at, f)))) }));
}

const SONGS = songsOf('pt3', (b) => F.parsePT3(b)).concat(songsOf('stc', (b) => (F.parseSTC || F.readSTC)(b)));

describe('a cell naming an instrument by its id holds what the instrument takes from the cell', () => {
  it('the song check takes, beside a palette instrument, its buzz, ornament, base noise, keep-slide mark and any effect, and the instrument changed under a held note', () => {
    const s = core.createSong({ rows: 16 });
    s.palette = { name: '', sounds: [{ id: 'lead', name: 'lead', kind: 'instrument', sample: s.samples[0].id !== undefined ? s.samples[0].id : 0 }] };
    const col = s.patterns[0].channels[Object.keys(s.patterns[0].channels)[0]];
    col[0] = { note: 60, sound: { id: 'lead' }, envelope: { shape: 10, period: 200 }, ornament: 0, noise: 3, keepSlide: true, effects: [{ type: 'vibrato', frames: 1, depth: 9 }] };
    col[4] = { sound: { id: 'lead' } };
    const errors = core.validateSong(s).errors;
    expect(errors).toEqual([]);
    // Not an instrument as well, nor a note end naming it.
    col[0] = { note: 60, sound: { id: 'lead' }, sample: 0 };
    expect(core.validateSong(s).errors.length).toBe(1);
    col[0] = { note: 'off', sound: { id: 'lead' } };
    expect(core.validateSong(s).errors.length).toBe(1);
  });

  it('there are test songs to prove it on', () => {
    expect(SONGS.filter((x) => x.name.indexOf('pt3/') === 0).length).toBe(6);
  });

  for (const { name, song } of SONGS) {
    it(name + ': imported, every instrument is in the one sounds list and every cell names its instrument by id; it passes the song check and plays the same frames on the 128K and the Pentagon as with the cells naming them by sample', () => {
      expect(song.samples.every((x, place) => core.instrumentEntryOf(song, core.instrumentIdAt(song, place)))).toBe(true);
      expect(sampleCells(song)).toBe(0);
      // Every instrument held in the stored shape: its lanes and the editor it belongs to (FMT-032).
      expect(song.samples.every((x) => core.instrumentForm.isStored(x))).toBe(true);
      const { song: plain, changed } = bySample(song);
      expect(changed).toBeGreaterThan(0);
      expect(core.validateSong(song).errors.slice(0, 3)).toEqual([]);
      for (const m of MACHINES) {
        const a = frames(plain, m);
        const b = frames(song, m);
        expect(b.length, m).toBe(a.length);
        const first = a.findIndex((x, i) => x !== b[i]);
        expect(first, name + ' on ' + m + ': first frame that differs').toBe(-1);
      }
    });
    if (name.indexOf('pt3/') === 0) {
      it(name + ': out to PT3 and back, byte for byte the same file and the same song, its instruments named by the same ids', () => {
        const bytes = F.writePT3(song);
        expect(Array.from(F.writePT3(bySample(song).song))).toEqual(Array.from(bytes));
        const back = F.parsePT3(bytes);
        expect(Array.from(F.writePT3(back))).toEqual(Array.from(bytes));
        expect(back.palette).toEqual(song.palette);
        expect(sampleCells(back)).toBe(0);
      });
    }
  }
});
