// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-042, FMT-016, FMT-029, EXP-044, NFR-011. A .xay holds every song
// detail (foundation.md 2.3; src/formats/xay.js): version 2.0 is the
// family head, the machine byte, the one complete player's song data
// unchanged (as Song data only gives it), then the song section: everything
// the project file holds of the song, in the column form, packed by the
// app's own LHA packer with the version's fixed reference in its window.
//   The reference is frozen: its bytes are locked here, byte for byte.
//   The column form gives back any JSON value exactly (keys, their order,
//     every array place); the packer's dictionary option leaves every other
//     packing as it was.
//   Every shipped song and every test song, on both machines: saved as
//     .xay, reopened, the song equal to the project file's song field by
//     field (0 differences), and the song data equal to the one player's.
//   A damaged file is refused with a sentence, never a throw.
'use strict';
const fs = require('node:fs');
const crypto = require('node:crypto');
const { describe, it, expect, load } = require('../../helpers/harness.js');
const G = require('../../helpers/foundation-guard.js');

G.shippedSongs();
const MS = require('../../helpers/mixed-songs.js');
const App = load('src/formats/xay.js');
load('src/formats/xay-read.js');
const F = App.formats;
const core = App.core;
const MACHINES = ['ZX128', 'PENTAGON'];
const SONGS = MS.songs();

const savedOf = (s) => JSON.parse(core.writeProject(s).text).song;
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
// Every path where two values differ (key order too), as the study's check did.
function diff(a, b, path, out) {
  const J = (v) => JSON.stringify(v === undefined ? null : v);
  if (J(a) === J(b)) return out;
  const isObj = (v) => v && typeof v === 'object';
  if (!isObj(a) || !isObj(b) || Array.isArray(a) !== Array.isArray(b)) { out.push(path); return out; }
  const keys = new Set(Object.keys(a).concat(Object.keys(b)));
  for (const k of keys) diff(a[k], b[k], path + '.' + k, out);
  if (Object.keys(a).join() !== Object.keys(b).join() && !out.length) out.push(path + ' (key order)');
  return out;
}

describe('the version 2.0 reference is frozen (FMT-029)', () => {
  it('its 5,824 bytes are exactly as released', () => {
    const r = F.xayReference[0x20];
    expect(r.bytes.length).toBe(5824);
    expect(r.size).toBe(5824);
    expect(crypto.createHash('sha256').update(r.bytes).digest('hex')).toBe('9f20b84b528d2596daee8ab6d095b75e20a6a419a61c44ade9c4705ad40efc56');
  });
  it('it fits the packer window, and names no app (the name lives in the identity file)', () => {
    const r = F.xayReference[0x20];
    expect(r.bytes.length).toBeLessThanOrEqual(8192);
    expect(Buffer.from(r.bytes).toString('latin1').toLowerCase().includes(App.identity.name.toLowerCase())).toBe(false);
  });
});

describe('the column form gives back any value exactly', () => {
  const values = [
    null, true, false, 0, -16, 223, 224, -17, 1e15, -987654321, 0.5, -3.25, 1e-9, '', 'plain', 'Ünïcode Åuthor ♪',
    [], {}, [null, null, null, null, 7], [{ a: 1, b: 'x' }, { a: 3, b: 'y' }, { a: -2, b: null }],
    [{ a: 1 }, { b: 2 }], { z: 1, a: [1, 2, 3], m: { k: [{ x: 1.5 }, { x: 2 }] } }, { 10: 'n', b: 1, 2: 'm' },
    JSON.parse('{"__proto__": {"x": 1}, "y": 2}')
  ];
  values.forEach((v, i) => {
    it(`value ${i}: ${JSON.stringify(v).slice(0, 40)}`, () => {
      const back = F.songSection.decode(F.songSection.encode(v));
      expect(JSON.stringify(back)).toBe(JSON.stringify(v));
      if (v && typeof v === 'object' && !Array.isArray(v)) expect(Object.keys(back)).toEqual(Object.keys(v));
    });
  });
  it('a damaged column form throws a RangeError, never loops', () => {
    const b = F.songSection.encode(savedOf(SONGS[0][1]));
    for (const cut of [1, 10, 100, b.length - 1]) expect(() => F.songSection.decode(b.subarray(0, cut))).toThrow(RangeError);
  });
});

describe('the LHA packer\'s dictionary (lha.js)', () => {
  const data = F.songSection.encode(savedOf(SONGS[1][1]));
  const ref = F.xayReference[0x20].bytes;
  it('without one, packing is byte for byte as before', () => {
    expect(same(F.packLh5(data, { dictionary: new Uint8Array(0) }), F.packLh5(data))).toBe(true);
    const r = F.unwrapLha(F.wrapLh5('x', data));
    expect(r.ok).toBe(true);
    expect(same(r.data, data)).toBe(true);
  });
  it('with one, the reader given the same bytes gives back the data, and the packing is smaller', () => {
    const p = F.packLh5(data, { dictionary: ref });
    const r = F.unpackLh5(p, 0, p.length, data.length, ref);
    expect(r.ranOut).toBe(false);
    expect(same(r.data, data)).toBe(true);
    expect(p.length).toBeLessThan(F.packLh5(data).length);
  });
});

describe('the .xay 2.0 file layout', () => {
  const song = SONGS[0][1];
  for (const machine of MACHINES) {
    it(`${machine}: the head, the machine byte, the data length, the one player's song data unchanged, the section`, () => {
      const x = F.writeXay(song, { target: machine });
      expect(x.ok).toBe(true);
      const b = x.bytes;
      expect(Array.from(b.subarray(0, 5))).toEqual([0x58, 0x41, 0x59, 0x20, 0x08]);
      expect(b[5]).toBe(machine === 'ZX128' ? 0 : 1);
      const n = b[6] | (b[7] << 8) | (b[8] << 16);
      const data = F.buildGame(core.loopCut(song), { target: machine, what: 'data' }).data;
      expect(n).toBe(data.length);
      expect(same(b.subarray(9, 9 + n), data)).toBe(true);
      expect(same(b.subarray(9 + n), x.section)).toBe(true);
      expect(b.length).toBe(9 + n + x.section.length);
      expect(x.machine).toBe(machine);
    });
  }
  it('the pipeline writes the .xay with writeXay', () => {
    const a = F.exportFor('xay', song, { target: 'PENTAGON' });
    expect(a.ok).toBe(true);
    expect(same(a.bytes, F.writeXay(song, { target: 'PENTAGON' }).bytes)).toBe(true);
  });
});

describe('every shipped song and every test song, both machines: the .xay reopens as the project file\'s song', () => {
  for (const [id, song] of SONGS) {
    for (const machine of MACHINES) {
      it(`${id} on ${machine}`, () => {
        const x = F.writeXay(song, { target: machine });
        expect(x.ok).toBe(true);
        const r = F.readXaySong(x.bytes);
        expect(r.ok).toBe(true);
        expect(r.machine).toBe(machine);
        expect(r.version).toBe(0x20);
        expect(diff(r.song, savedOf(song), 'song', [])).toEqual([]);
        // The song data stored is the one the reopened song builds.
        const again = F.buildGame(core.loopCut(r.song), { target: machine, what: 'data' });
        expect(same(r.data, again.data)).toBe(true);
      });
    }
  }
});

describe('fields no shipped song uses: events, two chips, names, a non-ASCII author', () => {
  const reopen = (song) => {
    const sec = F.songSection.pack(savedOf(song));
    const u = F.songSection.unpack(sec, 0);
    expect(u.ok).toBe(true);
    return core.readProject(JSON.stringify({ mark: core.PROJECT_MARK, version: core.PROJECT_LATEST, savedWith: '', song: u.value }));
  };
  it('the event-frames fixture (layout 24)', () => {
    const ev = core.readProject(fs.readFileSync('tests/fixtures/event-frames/layout-24.json'));
    expect(ev.ok).toBe(true);
    const r = reopen(ev.song);
    expect(r.ok).toBe(true);
    expect(diff(r.song, savedOf(ev.song), 'song', [])).toEqual([]);
  });
  it('two chips, every sound and ornament named, a title, author and comment', () => {
    const two = core.createSong({ target: { machine: 'ZX128', chips: 2 } });
    two.title = 'Two chips'; two.author = 'Someone'; two.meta = Object.assign({}, two.meta, { notes: 'a comment' });
    two.samples.forEach((x, i) => { x.name = 'Sound ' + i; });
    two.ornaments.forEach((x, i) => { x.name = 'Ornament ' + i; });
    const r = reopen(two);
    expect(r.ok).toBe(true);
    expect(diff(r.song, savedOf(two), 'song', [])).toEqual([]);
  });
  it('the demo with a non-ASCII author and every sound named, through the whole file', () => {
    const demo = JSON.parse(JSON.stringify(SONGS[0][1]));
    demo.author = 'Ünïcode Åuthor'; demo.samples.forEach((x, i) => { x.name = 'Named ' + i; }); demo.ornaments.forEach((x, i) => { x.name = 'Orn ' + i; });
    const x = F.writeXay(demo, { target: 'ZX128' });
    expect(x.ok).toBe(true);
    const r = F.readXaySong(x.bytes);
    expect(r.ok).toBe(true);
    expect(r.song.author).toBe('Ünïcode Åuthor');
    expect(diff(r.song, savedOf(demo), 'song', [])).toEqual([]);
  });
});

describe('a damaged .xay 2.0 is refused with a sentence, never a throw', () => {
  const b = F.writeXay(SONGS[0][1], { target: 'ZX128' }).bytes;
  const n = b[6] | (b[7] << 8) | (b[8] << 16);
  const cases = {
    'cut in the head': b.subarray(0, 7),
    'cut in the data': b.subarray(0, 9 + (n >> 1)),
    'cut in the section': b.subarray(0, b.length - 20),
    'a byte of the section changed': (() => { const c = Uint8Array.from(b); c[c.length - 30] ^= 0x55; return c; })(),
    'the check value changed': (() => { const c = Uint8Array.from(b); c[9 + n + 3] ^= 1; return c; })(),
    'a machine byte no member has': (() => { const c = Uint8Array.from(b); c[5] = 7; return c; })(),
    'another layout byte': (() => { const c = Uint8Array.from(b); c[4] = 0x09; return c; })(),
    'a later version': (() => { const c = Uint8Array.from(b); c[3] = 0x21; return c; })()
  };
  for (const [name, bytes] of Object.entries(cases)) {
    it(name, () => {
      let r;
      expect(() => { r = F.readXaySong(bytes); }).not.toThrow();
      expect(r.ok).toBe(false);
      expect(typeof r.error).toBe('string');
    });
  }
});

describe('the Export dialog\'s .xay is the 2.0 file of the song', () => {
  it('a shipped song saved from the dialog reopens as itself', () => {
    load('src/ui/export-model.js');
    // A song with a loop end before its end: the data is cut there, the song is kept whole.
    const song = JSON.parse(JSON.stringify(SONGS.find(([, s]) => s.positions.length >= 2)[1]));
    song.loopPosition = 0;
    song.loopEnd = { position: 0, row: null };
    expect(JSON.stringify(core.loopCut(song))).not.toBe(JSON.stringify(song));
    const made = App.ui.exportModel.makeFiles(song, { target: song.target.machine, files: ['xay'] });
    const file = (made.files || made).find ? (made.files || made).find((f) => /\.xay$/.test(f.name)) : null;
    expect(!!file).toBe(true);
    const r = F.readXaySong(file.bytes);
    expect(r.ok).toBe(true);
    expect(diff(r.song, savedOf(song), 'song', [])).toEqual([]);
  });
});
