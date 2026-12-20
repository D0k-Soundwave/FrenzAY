// SPDX-License-Identifier: GPL-3.0-or-later
// For the importers' tests (FMT-033, DSK-878): an imported song lists every instrument in its one
// sounds list and names it by id in every cell. formCheck(App, song) checks that, and that the song
// passes the song check and plays every register of every frame on the 128K and the Pentagon as the
// same song with its cells naming the instruments by `sample` (the form imports wrote before).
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

module.exports = { formCheck, bySample };
