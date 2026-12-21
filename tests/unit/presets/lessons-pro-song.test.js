// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: BGN-022, EXP-008, EXP-012. The Pro lesson song (presets/lessons.js
// proSong; docs/design/lessons.md sections 2 point 3, 8 and 9): written in
// channel cells, not parts, with cells on A to C; the Four-chord pop
// starter's tune and chords at its tempo; two or more instruments and two
// or more blocks; it plays, a virtual note has room in it, and every export
// plays every register of every frame as the app on the 128K and the
// Pentagon (the .xay, the compact form, the stream form, the .tap and the
// game .asm build in each form); PT3 fits it exactly.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/ui/lessons-model.js');
['src/ui/song-model.js', 'src/presets/starter-tunes.js'].forEach((f) => load(f));
const { loadApp } = require('../../../scripts/app-loader.js');
const App = loadApp(['formats', 'export', 'optimise', 'fixes']);
const z80 = require('../../helpers/z80-harness.js');
const { appFrames, onTarget, same } = require('../../helpers/golden-songs.js');
const core = App.core;
const F = App.formats;
const M = App.ui.lessonsModel;
const S = App.ui.startModel;
const MACHINES = ['ZX128', 'PENTAGON'];
const MODEL = { ZX128: '128k', PENTAGON: 'pentagon' };

let built = null;
const songOf = () => (built = built || M.buildProSong());
const starter = App.presets.starterTunes.list.filter((d) => d.id === 'fourChordPop')[0];
const isNote = (c) => !!c && typeof c.note === 'number';

// The first frame Play writes in a .tap run (as tests/players/loop-hiss-exports.test.js finds it).
function firstPlayed(run, tap) {
  let first = 0;
  while (first < run.frameWrites.length && !run.frameWrites[first].length) first++;
  if (!tap.packed) return first;
  const end = tap.form === 'compact' ? '11:0 12:0 7:63 8:0 9:0 10:0' : '7:63 8:0 9:0 10:0 11:0 12:0';
  let acc = [];
  for (let k = first; k < first + 3 && k < run.frameWrites.length; k++) {
    acc = acc.concat(run.frameWrites[k]);
    const all = acc.map((x) => x.reg + ':' + x.value).join(' ');
    if (!(all + ' ').includes(end + ' ')) continue;
    first = all.endsWith(end) ? k + 1 : k;
    break;
  }
  while (first < run.frameWrites.length && !run.frameWrites[first].length) first++;
  return first;
}
function atLeast(actual, expected, what) {
  if (actual.length < expected.length) throw new Error(`${what}: ${actual.length} frames, the app ${expected.length}`);
  same(actual.slice(0, expected.length), expected, what);
}

describe('the Pro lesson song: in cells, the Four-chord pop tune and chords', () => {
  it('is a valid song written in cells: no part notes, cells on A, B and C of every block', () => {
    const song = songOf();
    expect(core.validateSong(song).errors).toEqual([]);
    expect(core.channelParts.isCellSong(song)).toBe(true);
    song.patterns.forEach((p) => {
      expect(p.parts === undefined || Object.keys(p.parts).length === 0, p.name).toBe(true);
      expect(App.core.positionCells(p).length).toBe(3);
      App.core.positionCells(p).forEach((ch, c) => expect(ch.some(isNote), p.name + ' channel ' + c).toBe(true));
    });
  });

  it('has two or more instruments and two or more blocks; each channel names its instrument in every block', () => {
    const song = songOf();
    expect(song.samples.length >= 2).toBe(true);
    expect(song.patterns.length >= 2).toBe(true);
    expect(song.positions).toEqual([0, 1]);
    expect(song.loopPosition).toBe(0);
    song.patterns.forEach((p) => {
      // Read through the accessor: the song lists its instruments and its cells name them by id (FMT-033).
      const used = App.core.positionCells(p).map((ch) => App.core.cellInstrument(song, ch.filter(isNote)[0]));
      used.forEach((s) => expect(s >= 0 && s < song.samples.length).toBe(true));
      expect(new Set(used).size >= 2).toBe(true);
    });
  });

  it('is the starter\'s tempo, time and key, the same on the 128K and the Pentagon', () => {
    const song = songOf();
    const tuneSong = S.buildStarterTune(starter);
    expect(song.bpm).toBe(tuneSong.bpm);
    expect(song.speed).toBe(tuneSong.speed);
    expect(song.timeSignature).toEqual(tuneSong.timeSignature);
    expect(song.rowsPerBeat).toBe(tuneSong.rowsPerBeat);
    expect(song.key).toEqual(tuneSong.key);
    MACHINES.forEach((m) => expect(App.ui.exportModel.songFor(song, m).bpm).toBe(App.ui.exportModel.songFor(tuneSong, m).bpm));
  });

  it('channel A plays the starter\'s tune and channel B its bass, note for note and step for step, a stop at each rest', () => {
    const song = songOf();
    const tuneSong = S.buildStarterTune(starter);
    [['tune', 0], ['bass', 1]].forEach(([part, c]) => {
      tuneSong.patterns.forEach((p, pi) => {
        const want = p.parts[part].map((n) => n.row + ':' + n.note);
        const cells = App.core.positionCells(song.patterns[pi])[c];
        const got = [];
        cells.forEach((cell, row) => { if (isNote(cell)) got.push(row + ':' + cell.note); });
        expect(got, part + ' ' + p.name).toEqual(want);
        // Every note sounds for its length: the next note or a stop comes where it ends.
        p.parts[part].forEach((n) => {
          const end = n.row + n.length;
          if (end < cells.length) expect(cells[end] !== null, part + ' ' + p.name + ' row ' + end).toBe(true);
        });
      });
    });
  });

  it('channel C strikes each bar\'s chord as the starter does (three steps on, one off): its root with the chord\'s arpeggio', () => {
    const song = songOf();
    const tuneSong = S.buildStarterTune(starter);
    tuneSong.patterns.forEach((p, pi) => {
      const cells = song.patterns[pi].channels['1C'];
      p.chords.forEach((ch) => {
        for (let k = 0; k < 4; k++) {
          const row = ch.bar * 16 + k * 4;
          const cell = cells[row];
          expect(((cell.note % 12) + 12) % 12, p.name + ' bar ' + (ch.bar + 1)).toBe(ch.root);
          const steps = song.ornaments[cell.ornament].steps;
          expect(steps).toEqual(core.chordShape(ch.quality));
          expect(cells[row + 3]).toEqual({ note: 'off' });
        }
      });
      // The Chords notes the starter writes are those chords, struck the same way.
      const struck = [...new Set(p.parts.chords.map((n) => n.row))].sort((a, b) => a - b);
      const ours = [];
      cells.forEach((cell, row) => { if (isNote(cell)) ours.push(row); });
      expect(ours).toEqual(struck);
    });
  });
});

describe('the Pro lesson song plays, and every step has room', () => {
  it('plays on the 128K and the Pentagon: every channel sounds', () => {
    MACHINES.forEach((m) => {
      const p = core.sequenceSong(onTarget(songOf(), m));
      expect(p.frames.length > 0).toBe(true);
      [8, 9, 10].forEach((r) => expect(p.frames.some((f) => (f[r] & 15) > 0), m + ' register ' + r).toBe(true));
    });
  });

  it('a note written in the virtual channel lands on a real channel in every block (step 6)', () => {
    const song = songOf();
    song.patterns.forEach((p, pi) => {
      const room = core.virtualRoom(song, pi);
      expect(room.open > 0, p.name + ' has ' + room.open + ' open rows').toBe(true);
    });
  });

  it('holds no vibrato and no virtual note, and each block plays once (no step already done)', () => {
    const song = songOf();
    song.patterns.forEach((p) => {
      App.core.positionCells(p).forEach((ch) => ch.forEach((cell) => expect(!cell || !cell.effects).toBe(true)));
      expect(core.patternHasVirtualNotes(p)).toBe(false);
    });
    expect(App.ui.songModel.blocks(song).map((b) => b.count)).toEqual([1, 1]);
  });
});

describe('every export of the Pro lesson song plays exactly', () => {
  MACHINES.forEach((machine) => {
    it(`.xay and the compact form on the ${machine}`, () => {
      const song = songOf();
      const want = appFrames(song, machine);
      const model = App.ui.exportModel;
      const made = model.makeFiles(song, model.cleanChoice({ target: machine, files: ['xay'], own: true }), { untitled: 'Song' });
      expect(made.errors, JSON.stringify(made.errors)).toEqual([]);
      const back = F.readXay(made.files[0].bytes);
      expect(back.ok).toBe(true);
      atLeast(F.playCompact(back.data, want.length, null, null, back.layout), want, `.xay on the ${machine}`);
      const c = F.buildCompact(onTarget(song, machine), { target: machine });
      expect(c.ok, c.reason).toBe(true);
      atLeast(c.frames, want, `compact form on the ${machine}`);
    });

    it(`stream form on the ${machine}`, () => {
      const played = core.sequenceSong(onTarget(songOf(), machine));
      const want = appFrames(songOf(), machine);
      const back = F.unpackStream(F.packStream(played.frames, { loopFrame: played.loopFrame }), want.length);
      atLeast(back.frames || back, want, `stream on the ${machine}`);
    });

    it(`.tap in each form on the ${machine}, run on the Z80`, () => {
      const song = songOf();
      const want = appFrames(song, machine);
      ['compact', 'stream'].forEach((form) => {
        const t = F.exportTap(song, { target: machine, name: 'lesson', form });
        expect(t.ok, form + ': ' + (t.ok ? '' : t.id + ' ' + JSON.stringify(t.values))).toBe(true);
        const run = z80.runTap(t.bytes, { model: MODEL[machine], frames: want.length + 20 });
        atLeast(run.frames.slice(firstPlayed(run, t)), want, `.tap (${form}) on the ${machine}`);
      });
    });

    it(`the game .asm build in each form on the ${machine}, run on the Z80`, () => {
      const song = songOf();
      const want = appFrames(song, machine);
      ['compact', 'stream'].forEach((form) => {
        const r = F.buildGame(song, { target: machine, address: 32768, form });
        expect(r.ok, form + ': ' + r.id + ' ' + (r.values ? JSON.stringify(r.values) : '')).toBe(true);
        const m = z80.createMachine({ model: MODEL[machine] });
        m.load(r.address, r.bin);
        const run = z80.playFrames(m, { start: r.address, play: r.address + 3, frames: want.length });
        same(run.frames, want, `.asm build (${form}) on the ${machine}`);
      });
    });

    it(`PT3 fits it exactly on the ${machine}`, () => {
      const r = F.fitPT3(onTarget(songOf(), machine));
      expect(r.ok, (r.reasons || []).map((x) => x.id || x).join(', ')).toBe(true);
    });
  });
});
