// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-032, FMT-033, FMT-010, FMT-020. A MIDI file and a MusicXML score become songs that list
// their instruments in the one sounds list and name them by id (every song made in the app does,
// D0k, 21 December 2026): each imported song passes the song check, every instrument is listed,
// and it plays every register of every frame on the 128K and the Pentagon as the same song with
// its cells naming the instruments by `sample` (the form the importers wrote before).
'use strict';
const fs = require('fs');
const path = require('path');
const { describe, it, expect, load } = require('../../helpers/harness.js');
global.DOMParser = require('../../helpers/xml.js').DOMParser;
const G = require('../../helpers/plan-guard.js');
const { formCheck } = require('../../helpers/instrument-ids.js');

const App = G.app();
load('src/formats/midi.js');
load('src/conversion/midi-song.js');
load('src/formats/musicxml.js');
const F = App.formats;

// A small MIDI file: a tune, chords, a bass and drums, one bar.
function vlq(n) {
  const out = [n & 0x7f];
  for (n >>= 7; n; n >>= 7) out.unshift((n & 0x7f) | 0x80);
  return out;
}
const word = (n) => [(n >> 8) & 0xff, n & 0xff];
const long = (n) => [(n >>> 24) & 0xff, (n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
const ascii = (s) => Array.from(s, (c) => c.charCodeAt(0));
const chunk = (id, body) => ascii(id).concat(long(body.length), body);
function track(events) {
  const sorted = events.slice().sort((a, b) => a[0] - b[0]);
  let body = [];
  let last = 0;
  for (const [tick, ...bytes] of sorted) { body = body.concat(vlq(tick - last), bytes); last = tick; }
  return chunk('MTrk', body.concat([0, 0xff, 0x2f, 0]));
}
const notes = (ch, list) => list.flatMap(([t, len, n, v]) => [[t, 0x90 | ch, n, v || 100], [t + len, 0x80 | ch, n, 0]]);
const program = (ch, p) => [0, 0xc0 | ch, p];
const S = 24;
const band = () => Uint8Array.from([].concat(chunk('MThd', word(1).concat(word(5), word(96))),
  track([[0, 0xff, 0x51, 3, 0x07, 0xa1, 0x20]]),
  track([program(0, 73)].concat(notes(0, [[0, 2 * S, 76], [2 * S, 2 * S, 79], [4 * S, 4 * S, 81], [8 * S, 8 * S, 79]]))),
  track([program(1, 0)].concat(notes(1, [[0, 8 * S, 60], [0, 8 * S, 64], [0, 8 * S, 67], [8 * S, 8 * S, 57], [8 * S, 8 * S, 60]]))),
  track([program(2, 33)].concat(notes(2, [[0, 4 * S, 36], [4 * S, 4 * S, 43], [8 * S, 8 * S, 33]]))),
  track(notes(9, [[0, S, 36, 120], [4 * S, S, 38, 100], [8 * S, S, 36, 120], [12 * S, S, 38, 100]]))));

const SCORE = path.join(__dirname, '..', '..', 'golden', 'musicxml', 'voice-piano-drums.musicxml');

function checked(song) {
  const r = formCheck(App, song);
  expect(r.errors).toEqual([]);
  expect(r.listed).toBe(true);
  // No cell names an instrument by `sample`: one form.
  expect(r.sampleCells).toBe(0);
  expect(r.firstDiffer).toEqual({ ZX128: -1, PENTAGON: -1 });
  // The sounds the song holds pass the sound form's check (the song check reads them too).
  expect(App.core.validateSong(song).ok).toBe(true);
}

describe('an imported MIDI file lists its instruments and plays as before', () => {
  for (const machine of ['ZX128', 'PENTAGON']) {
    it('made on the ' + (machine === 'ZX128' ? '128K' : 'Pentagon'), () => {
      const r = F.importMIDI(band(), { machine });
      expect(r.ok).toBe(true);
      expect(App.core.listsInstruments(r.song)).toBe(true);
      checked(r.song);
    });
  }
});

describe('an imported MusicXML score lists its instruments and plays as before', () => {
  for (const machine of ['ZX128', 'PENTAGON']) {
    it('made on the ' + (machine === 'ZX128' ? '128K' : 'Pentagon'), () => {
      const r = F.importMusicXML(new Uint8Array(fs.readFileSync(SCORE)), { machine });
      expect(r.ok).toBe(true);
      expect(App.core.listsInstruments(r.song)).toBe(true);
      checked(r.song);
    });
  }
});
