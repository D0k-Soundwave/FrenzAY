// SPDX-License-Identifier: GPL-3.0-or-later
// For the importers' tests (FMT-033): an imported song lists every instrument in its one
// sounds list and names it by id in every cell. formCheck(App, song) checks that, and that the song
// passes the song check and plays every register of every frame on the 128K and the Pentagon as the
// same song with its cells naming the instruments by `sample` and its instruments as the editors hold
// them (the form imports wrote before).
// -> { listed, sampleCells, idCells, errors, firstDiffer: { ZX128, PENTAGON } (-1: none) }
'use strict';

const clone = (x) => JSON.parse(JSON.stringify(x));

function eachCell(song, fn) {
  [song.patterns].concat((song.subsongs || []).map((x) => x.patterns || [])).forEach((ps) => ps.forEach((p) => {
    Object.keys(p.channels || {}).forEach((k) => (p.channels[k] || []).forEach((c) => { if (c) fn(c); }));
  }));
}

// The song with every cell naming its instrument by `sample`, and no instrument in the list.
function bySample(App, song) {
  const core = App.core;
  const s = clone(song);
  eachCell(s, (c) => {
    if (!core.namesInstrumentById(song, c)) return;
    const id = core.cellInstrument(song, c);
    delete c.sound;
    c.sample = id;
  });
  if (s.palette && Array.isArray(s.palette.sounds)) s.palette.sounds = s.palette.sounds.filter((e) => e.list !== true);
  // Every instrument as the editors hold it (a table's frames, a lane sound's lanes): an imported
  // instrument is held in the stored shape (core.instrumentForm.toStored, FMT-032).
  const F = core.instrumentForm;
  s.samples = s.samples.map((x) => (F && F.isStored(x) ? F.fromStored(x) : x));
  return s;
}

function formCheck(App, song) {
  const core = App.core;
  let sampleCells = 0;
  let idCells = 0;
  eachCell(song, (c) => { if (c.sample !== undefined) sampleCells++; if (core.namesInstrumentById(song, c)) idCells++; });
  const listed = song.samples.every((x, place) => !!core.instrumentEntryOf(song, core.instrumentIdAt(song, place)));
  const plain = bySample(App, song);
  const firstDiffer = {};
  for (const machine of ['ZX128', 'PENTAGON']) {
    const on = (s) => { const t = clone(s); t.target = Object.assign({}, t.target, { machine }); return core.renderRegisterFrames(core.soundForm.songAtClock(t)).map((r) => Array.from(r).join(',')); };
    const a = on(plain);
    const b = on(song);
    firstDiffer[machine] = a.length !== b.length ? Math.min(a.length, b.length) : a.findIndex((x, i) => x !== b[i]);
  }
  return { listed, sampleCells, idCells, errors: core.validateSong(song).errors.slice(0, 3), firstDiffer };
}

// How a cell of `song` names the instrument `id`: { sound: n } where the song lists it in its one
// sounds list (every song made in the app does, FMT-033), else { sample: id } (a song built by hand
// in the earlier form). For a test's expected cell: Object.assign({ note: 60 }, named(App, song, 0)).
function named(App, song, id) {
  const e = App.core.instrumentEntryOf(song, id);
  return e ? { sound: App.core.instrumentRef(e) } : { sample: id };
}

// What a cell holds of how it names its instrument (its `sample` and `sound`, where it has them),
// to compare with named(): expect(ref(cell)).toEqual(named(App, song, 1)).
function ref(cell) {
  const out = {};
  if (cell && cell.sample !== undefined) out.sample = cell.sample;
  if (cell && cell.sound !== undefined) out.sound = cell.sound;
  return out;
}

// The song's one sounds list without the instruments' own sounds (list: true): the sounds a test
// about parts, kits or the palette reads, in their order.
function soundsBesideInstruments(song) {
  return (song.palette && Array.isArray(song.palette.sounds) ? song.palette.sounds : []).filter((e) => !(e && e.list === true));
}

// Takes every instrument out of `song` with their own sounds in the list (a song with no
// instrument, as a test builds one). Changes `song` and gives it back.
function withoutInstruments(song) {
  song.samples = [];
  if (song.palette && Array.isArray(song.palette.sounds)) song.palette.sounds = song.palette.sounds.filter((e) => !(e && e.list === true));
  return song;
}

// Every instrument of `song` as the editors hold it (a table's frames and loop, a lane sound's lanes),
// for a test that builds a song by hand and writes an instrument's lines itself: a song made in the
// app holds them stored (FMT-032, layout 23), and the song check takes either. Changes `song` and
// gives it back.
function asEditorsHold(App, song) {
  song.samples = song.samples.map((x) => App.core.instrumentForm.editable(x));
  return song;
}

module.exports = { formCheck, bySample, named, ref, soundsBesideInstruments, withoutInstruments, asEditorsHold };
