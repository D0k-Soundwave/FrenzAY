// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-029, FMT-031, EXP-004, EXP-017, ENG-016. The .xay record (read the
// header of tests/helpers/xay-record.js): for every guard song, lesson state,
// project-file fixture, and every guard song written as cells, on the 128K
// and the Pentagon, the exporter writes today the .xay bytes, path, size and
// item list tests/golden/xay-record recorded. The writer from the cells
// (the .xay block's part 3a) changes these bytes on purpose, in a commit of
// its own that re-records the files with the reason in its message:
//
//   node tests/helpers/xay-record.js record
'use strict';
const { describe, it, expect } = require('../helpers/harness.js');
const R = require('../helpers/xay-record.js');

const songs = R.readSongs();
const cells = R.readCells();
if (!songs || !cells) throw new Error('no record: run node tests/helpers/xay-record.js record');
const nowSongs = R.measureSongs();
const nowCells = R.measureCells();

// The entries differing from the record, by song and machine, with what differs.
function differing(was, now) {
  const out = [];
  Object.keys(was.songs).forEach((id) => R.MACHINES.forEach((m) => {
    const a = was.songs[id][m];
    const b = now.songs[id] && now.songs[id][m];
    if (!b) { out.push(id + ' ' + m + ': not written now'); return; }
    if (a.file !== b.file) out.push(id + ' ' + m + ': bytes ' + a.size + ' -> ' + b.size);
    else if (JSON.stringify(a) !== JSON.stringify(b)) out.push(id + ' ' + m + ': the same bytes, another record');
  }));
  Object.keys(now.songs).forEach((id) => { if (!was.songs[id]) out.push(id + ': not recorded'); });
  return out;
}

describe('the .xay record: songs, lesson states and project-file fixtures', () => {
  it('holds both machines for every song and every entry is a written file', () => {
    const ids = Object.keys(songs.songs);
    expect(ids.length > 80).toBe(true);
    ids.forEach((id) => R.MACHINES.forEach((m) => {
      const e = songs.songs[id][m];
      expect(!!e && !e.refused).toBe(true);
      const bytes = R.bytesOf(songs, e);
      expect(bytes.length).toBe(e.size);
      expect(R.key(bytes)).toBe(e.file);
      expect([bytes[0], bytes[1], bytes[2]].join(',')).toBe('88,65,89');
      expect(bytes[3]).toBe(e.version);
      expect(bytes[4]).toBe(e.layoutByte);
    }));
  });
  it('takes both paths, fitted and plain cells', () => {
    const paths = new Set();
    Object.keys(songs.songs).forEach((id) => R.MACHINES.forEach((m) => paths.add(songs.songs[id][m].path)));
    expect(Array.from(paths).sort().join(',')).toBe('fitted,plain');
  });
  it('is written as recorded, byte for byte, on both machines', () => {
    expect(differing(songs, nowSongs).join('\n')).toBe('');
  });
  it('holds the same files', () => {
    expect(Object.keys(nowSongs.files).sort().join(',')).toBe(Object.keys(songs.files).sort().join(','));
  });
});

describe('the .xay record: every guard song written as cells', () => {
  it('holds both machines for every song with blocks, each a fitted file with the cells counted', () => {
    const ids = Object.keys(cells.songs);
    expect(ids.length > 50).toBe(true);
    ids.forEach((id) => R.MACHINES.forEach((m) => {
      const e = cells.songs[id][m];
      expect(!!e && !e.refused).toBe(true);
      expect(e.path).toBe('fitted');
      expect(e.errors).toBe(0);
      const bytes = R.bytesOf(cells, e);
      expect(bytes.length).toBe(e.size);
      expect(R.key(bytes)).toBe(e.file);
      expect(e.cells.notes > 0).toBe(true);
    }));
  });
  it('is written as recorded, byte for byte, on both machines, with the cells counted as recorded', () => {
    expect(differing(cells, nowCells).join('\n')).toBe('');
    Object.keys(cells.songs).forEach((id) => R.MACHINES.forEach((m) => {
      expect(JSON.stringify(nowCells.songs[id][m].cells)).toBe(JSON.stringify(cells.songs[id][m].cells));
    }));
  });
});
