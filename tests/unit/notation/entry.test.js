// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NOT-003; roadmap M4.9 (note entry). Spec: docs/15-notation-and-tab.md
// section 5. Entering notes in notation, apart from the page: the lengths
// offered, rows a length fills, the letter keys spelt by the key and put in
// the octave nearest the last note, and the edits a note, a rest, a tie and
// a sharp, flat or natural make to a channel's cells and to a part's notes.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/notation/entry.js');
const N = App.notation;
const core = App.core;

function channelSong(rows) {
  const song = core.createSong({ target: { machine: 'ZX128' }, rows: rows || 16, speed: 6 });
  return song;
}
const cells = (song, ch, pi) => App.core.positionCells(song.patterns[pi || 0])[ch].map((c) => (c && c.note !== undefined ? c.note : null));

describe('lengths for note entry (NOT-003)', () => {
  it('1 to 5 choose whole to sixteenth; other keys none', () => {
    expect(N.ENTRY_VALUES).toEqual(['whole', 'half', 'quarter', 'eighth', '16th']);
    expect(['1', '2', '3', '4', '5'].map(N.valueForDigit)).toEqual(N.ENTRY_VALUES);
    expect(N.valueForDigit('6')).toBe(null);
    expect(N.valueForDigit('0')).toBe(null);
  });

  it('rows a length fills at the song\'s rows per beat and time signature; a dot adds half; none when not whole rows', () => {
    const song = channelSong();
    expect(N.ENTRY_VALUES.map((v) => N.entryRows(song, v, false))).toEqual([16, 8, 4, 2, 1]);
    expect(N.entryRows(song, 'quarter', true)).toBe(6);
    expect(N.entryRows(song, '16th', true)).toBe(0);
    song.rowsPerBeat = 2;
    expect(N.entryRows(song, '16th', false)).toBe(0);
    expect(N.entryRows(song, 'eighth', false)).toBe(1);
    song.rowsPerBeat = 4;
    song.timeSignature = { beats: 6, unit: 8 };
    expect(N.entryRows(song, 'eighth', false)).toBe(4);
  });
});

describe('the letter keys (NOT-003)', () => {
  it('a letter takes the key\'s sharp or flat and the octave nearest the note before', () => {
    expect(N.letterNote('C', 0, 60)).toBe(60);
    expect(N.letterNote('B', 0, 60)).toBe(59);
    expect(N.letterNote('G', 0, 60)).toBe(55);
    expect(N.letterNote('F', 0, 60)).toBe(65);
    expect(N.letterNote('F', 1, 60)).toBe(66);
    expect(N.letterNote('B', -1, 72)).toBe(70);
    expect(N.letterNote('c', 0, 66)).toBe(72);   // as near either way: up
    expect(N.letterNote('c', 0, 65)).toBe(60);
    expect(N.letterNote('H', 0, 60)).toBe(null);
  });

  it('which staves take entry: a channel\'s or a melodic part\'s, not the drums', () => {
    expect(N.staffTarget('A')).toEqual({ channel: 0 });
    expect(N.staffTarget('D')).toEqual({ channel: 3 });
    expect(N.staffTarget('bass')).toEqual({ part: 'bass' });
    expect(N.staffTarget('drums')).toBe(null);
  });
});

describe('entering into a channel\'s cells (NOT-003)', () => {
  it('a note on the first row of its length, the rows under it emptied, a note off after it, the place after it given back', () => {
    const song = channelSong();
    song.patterns[0].channels['1A'][2] = { note: 50, sample: 1, volume: 9 };
    const next = N.enterNote(song, { position: 0, row: 0, staff: 'A' }, { note: 60, rows: 4, sample: 2 });
    expect(next).toEqual({ position: 0, row: 4 });
    expect(cells(song, 0).slice(0, 6)).toEqual([60, null, null, null, 'off', null]);
    expect(song.patterns[0].channels['1A'][0].sample).toBe(2);
    // A cell's volume stays; only the note goes.
    expect(song.patterns[0].channels['1A'][2]).toEqual({ volume: 9 });
  });

  it('the note off is not written over a note that follows; a note running past the block ends there and the place moves on', () => {
    const song = channelSong();
    song.patterns.push(JSON.parse(JSON.stringify(song.patterns[0])));
    song.positions = [0, 1];
    song.patterns[0].channels['1B'][4] = { note: 64, sample: 0 };
    N.enterNote(song, { position: 0, row: 0, staff: 'B' }, { note: 60, rows: 4 });
    expect(cells(song, 1).slice(0, 5)).toEqual([60, null, null, null, 64]);
    const next = N.enterNote(song, { position: 0, row: 12, staff: 'B' }, { note: 62, rows: 8 });
    expect(next).toEqual({ position: 1, row: 0 });
    expect(cells(song, 1).slice(12)).toEqual([62, null, null, null]);
  });

  it('a rest ends the note sounding with a note off and empties its rows; nothing to end writes nothing', () => {
    const song = channelSong();
    song.patterns[0].channels['1A'][0] = { note: 60, sample: 0 };
    song.patterns[0].channels['1A'][6] = { note: 62, sample: 0 };
    expect(N.enterRest(song, { position: 0, row: 4, staff: 'A' }, 4)).toEqual({ position: 0, row: 8 });
    expect(cells(song, 0).slice(0, 9)).toEqual([60, null, null, null, 'off', null, null, null, null]);
    const quiet = channelSong();
    expect(N.enterRest(quiet, { position: 0, row: 0, staff: 'A' }, 4)).toEqual({ position: 0, row: 4 });
    expect(cells(quiet, 0).every((c) => c === null)).toBe(true);
  });

  it('a tie holds the note before on for the length: its note off moves to the new end', () => {
    const song = channelSong();
    N.enterNote(song, { position: 0, row: 0, staff: 'A' }, { note: 60, rows: 4 });
    expect(N.tieOn(song, { position: 0, row: 4, staff: 'A' }, 2)).toEqual({ position: 0, row: 6 });
    expect(cells(song, 0).slice(0, 7)).toEqual([60, null, null, null, null, null, 'off']);
    // Nothing sounding before: no tie.
    expect(N.tieOn(channelSong(), { position: 0, row: 4, staff: 'A' }, 2)).toBe(null);
  });

  it('sharp, flat and natural change the note at or before the place, as the key spells it', () => {
    const song = channelSong();
    N.enterNote(song, { position: 0, row: 0, staff: 'A' }, { note: 65, rows: 4 });
    const at = { position: 0, row: 4, staff: 'A' };
    expect(N.noteBefore(song, at)).toEqual({ position: 0, row: 0, note: 65 });
    expect(N.alterBefore(song, at, 1)).toBe(true);
    expect(cells(song, 0)[0]).toBe(66);
    // A natural takes the sharp off, the key's own too; a natural note stays.
    expect(N.naturalBefore(song, at, 1)).toBe(true);
    expect(cells(song, 0)[0]).toBe(65);
    expect(N.naturalBefore(song, at, 0)).toBe(false);
    N.alterBefore(song, at, -1);
    expect(N.naturalBefore(song, at, -1)).toBe(false);   // E in F major
    N.alterBefore(song, at, -1);
    expect(N.naturalBefore(song, at, -1)).toBe(true);    // E flat back to E
    expect(cells(song, 0)[0]).toBe(64);
    N.alterBefore(song, at, 1);
    expect(N.alterBefore(song, at, -1)).toBe(true);
    expect(cells(song, 0)[0]).toBe(64);
    expect(N.alterBefore(channelSong(), at, 1)).toBe(false);
  });
});

describe('entering into a part\'s notes (NOT-003)', () => {
  it('a note replaces the notes starting under it and cuts one sounding into it; a rest only cuts; a tie lengthens', () => {
    const song = channelSong();
    song.patterns[0].parts = { tune: [{ row: 0, length: 6, note: 60 }, { row: 8, length: 2, note: 67 }, { row: 12, length: 4, note: 69 }] };
    expect(N.enterNote(song, { position: 0, row: 4, staff: 'tune' }, { note: 64, rows: 8 })).toEqual({ position: 0, row: 12 });
    expect(song.patterns[0].parts.tune).toEqual([{ row: 0, length: 4, note: 60 }, { row: 4, length: 8, note: 64 }, { row: 12, length: 4, note: 69 }]);
    expect(N.noteBefore(song, { position: 0, row: 6, staff: 'tune' })).toEqual({ position: 0, row: 4, note: 64 });
    N.enterRest(song, { position: 0, row: 8, staff: 'tune' }, 4);
    expect(song.patterns[0].parts.tune).toEqual([{ row: 0, length: 4, note: 60 }, { row: 4, length: 4, note: 64 }, { row: 12, length: 4, note: 69 }]);
    expect(N.tieOn(song, { position: 0, row: 8, staff: 'tune' }, 2)).toEqual({ position: 0, row: 10 });
    expect(N.tieOn(song, { position: 0, row: 11, staff: 'tune' }, 1)).toBe(null);
    expect(song.patterns[0].parts.tune[1]).toEqual({ row: 4, length: 6, note: 64 });
    expect(N.alterBefore(song, { position: 0, row: 10, staff: 'tune' }, 1)).toBe(true);
    expect(song.patterns[0].parts.tune[1].note).toBe(65);
  });

  it('a part with no notes yet gets its list', () => {
    const song = channelSong();
    N.enterNote(song, { position: 0, row: 0, staff: 'bass' }, { note: 40, rows: 4 });
    expect(song.patterns[0].parts.bass).toEqual([{ row: 0, length: 4, note: 40 }]);
  });
});

describe('placing with the mouse (NOT-003)', () => {
  it('a staff position (octave * 7 + letter) is a note with the key\'s sharp or flat', () => {
    expect(N.lineNote(38, 0)).toBe(77);    // F5, the treble clef's top line
    expect(N.lineNote(38, 1)).toBe(78);    // F sharp in G major
    expect(N.lineNote(26, 0)).toBe(57);    // A3, the bass clef's top line
    expect(N.lineNote(28, 0)).toBe(60);    // middle C
    expect(N.lineNote(34, -1)).toBe(70);   // B flat in F major
    expect(N.lineNote(-1, 0)).toBe(null);
  });
});

describe('the touch note pad: one octave of keys (NOT-005)', () => {
  it('seven white keys C to B and five black keys, each a note of the chosen octave', () => {
    const keys = N.padKeys(4);
    expect(keys.filter((k) => !k.black).map((k) => k.letter)).toEqual(['C', 'D', 'E', 'F', 'G', 'A', 'B']);
    expect(keys.filter((k) => !k.black).map((k) => k.note)).toEqual([60, 62, 64, 65, 67, 69, 71]);
    expect(keys.filter((k) => k.black).map((k) => k.note)).toEqual([61, 63, 66, 68, 70]);
  });
  it('a black key sits between the two white keys a half step either side of it', () => {
    const keys = N.padKeys(3);
    keys.filter((k) => k.black).forEach((b) => {
      const left = keys.find((k) => !k.black && k.note === b.note - 1);
      const right = keys.find((k) => !k.black && k.note === b.note + 1);
      expect(!!left).toBe(true);
      expect(!!right).toBe(true);
      expect(b.after).toBe(keys.filter((k) => !k.black).indexOf(left));
    });
  });
  it('the octave moves the keys, kept inside the range the grid allows', () => {
    expect(N.padKeys(5)[0].note).toBe(72);
    expect(N.padKeys(0)[0].note).toBe(12);
  });
});
