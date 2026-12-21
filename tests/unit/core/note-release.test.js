// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-036, FMT-032. A note can end with a release (D0k, 18 December
// 2026): a cell ends a note with `off` (silent at once) or `release`. A
// release fades the level the note has at that moment, before the channel
// volume scales it, stepping down on the release frame itself: by the
// sound's own release (one step every n frames), by the note's own
// (`release`: 1 to 15 frames a step) or over a whole length in frames
// (`releaseFrames`: 1 to 65,535), silent on exactly that frame. A new
// note, `off` or another release ends a release. A sound with no release is
// cut by `release` as by `off`. The model, the song check, the project file
// and the sequencer hold and play all three, for a note naming a song sound
// (the one sound form) and for a note an instrument plays, on the 128K and
// the Pentagon. A release in a block of a song sound stops at the block's
// end, as the sound's fade did before release came. Simple writes release
// where its notes end, so every fade sounds as it did.
'use strict';
const heldSong = (s) => require('../../helpers/song-held.js').held(global.App.core, s);
const { describe, it, expect } = require('../../helpers/harness.js');
const G = require('../../helpers/plan-guard.js');

const App = G.app();
const core = App.core;
const MACHINES = ['ZX128', 'PENTAGON'];
const NAME = { ZX128: '128K', PENTAGON: 'Pentagon' };
const ROWS = 16;
const SPEED = 3;
const clone = (x) => JSON.parse(JSON.stringify(x));

// Song sounds as a part keeps them.
const SOUNDS = {
  plain: { volume: 'FEDCBA98|7', fade: 2, noise: { period: 3, frames: [0, 1] } },
  slow: { volume: 'FEDCBA98|7', fade: 3, noise: { period: 3, frames: [0, 1] } },
  none: { volume: 'FEDC|B' },
  vibrato: { volume: 'DDDD|C', fade: 3, vibrato: { cents: 25, hz: 6, from: 3 } }
};
for (let level = 1; level <= 15; level++) SOUNDS['flat' + level] = { volume: level.toString(16).toUpperCase() };

function blank(machine, rows, speed) {
  const s = core.createSong({ rows: rows || ROWS, target: { machine } });
  s.speed = speed || SPEED;
  core.setPlaysOnce(s, true);
  require('../../helpers/song-held.js').held(global.App.core, s);
  return s;
}
function withPalette(s) {
  s.palette = { name: '', sounds: Object.keys(SOUNDS).map((id) => ({ id, name: id, kind: 'tone', sound: clone(SOUNDS[id]) })) };
  return s;
}
// A block of parts: the Tune's notes as Simple writes them.
function partsSong(machine, notes) {
  const s = withPalette(blank(machine));
  s.patterns[0].parts = { tune: clone(notes) };
  return core.soundForm.songAtClock(s);
}
// A block of cells, `cells` { row: cell } on channel 0 (and `more` { channel: { row: cell } }).
function cellsSong(machine, cells, rows, more, speed) {
  const s = withPalette(blank(machine, rows, speed));
  const put = (c, list) => Object.keys(list).forEach((row) => { core.positionCells(s.patterns[0])[c][row] = clone(list[row]); });
  put(0, cells);
  Object.keys(more || {}).forEach((c) => put(c, more[c]));
  return core.soundForm.songAtClock(s);
}
// Every register of a frame, a silent channel's mixer bits aside (a block
// of parts writes them off at level 0, a block of cells leaves them on).
function asHeard(r) {
  const x = Array.from(r);
  for (let c = 0; c < 3; c++) if ((x[8 + c] & 0x1f) === 0) x[7] &= ~(9 << c);
  return x.join(',');
}
function framesOf(s) {
  expect(core.validateSong(heldSong(s)).errors).toEqual([]);
  return core.sequenceSong(heldSong(s)).frames;
}
const level = (r, c = 0) => r[8 + c] & 0x0f;
const levels = (frames, c = 0) => frames.map((r) => level(r, c));
// The frame row `row` starts on (speed SPEED, no delays).
const at = (row) => row * SPEED;

describe('the song check holds a note end as off or release', () => {
  const errs = (cell) => {
    const s = cellsSong('ZX128', { 2: { note: 60, sound: { id: 'plain' } }, 8: cell });
    return core.validateSong(heldSong(s)).errors;
  };
  it('takes release with the sound\'s fade, its own step 1 to 15 or a whole length 1 to 65,535 frames', () => {
    for (const c of [{ note: 'release' }, { note: 'release', release: 1 }, { note: 'release', release: 15 },
      { note: 'release', releaseFrames: 1 }, { note: 'release', releaseFrames: 65535 }, { note: 'release', volume: 9 }]) {
      expect(errs(c)).toEqual([]);
    }
  });
  it('refuses a step or length out of range, both at once, or either beside no release', () => {
    for (const c of [{ note: 'release', release: 0 }, { note: 'release', release: 16 }, { note: 'release', release: 2.5 },
      { note: 'release', releaseFrames: 0 }, { note: 'release', releaseFrames: 65536 }, { note: 'release', release: 3, releaseFrames: 30 },
      { note: 'off', release: 3 }, { note: 60, releaseFrames: 9 }, { release: 3 }, { note: 'release', sound: { id: 'plain' } }]) {
      expect(errs(c).length > 0, JSON.stringify(c)).toBe(true);
    }
  });
  it('refuses a release in a part note\'s own cells (a part note ends by its length)', () => {
    const s = partsSong('ZX128', [{ row: 2, length: 6, note: 60, sound: 'plain', cells: [{ at: 3, note: 'release' }] }]);
    expect(core.validateSong(heldSong(s)).errors.length > 0).toBe(true);
  });
  it('core.isNoteEnd reads off and release as a note end, and nothing else', () => {
    expect(core.isNoteEnd('off')).toBe(true);
    expect(core.isNoteEnd('release')).toBe(true);
    for (const x of [60, 0, undefined, null, 'rest']) expect(core.isNoteEnd(x)).toBe(false);
  });
});

for (const machine of MACHINES) {
  const on = ' (' + NAME[machine] + ')';
  describe('a note naming a song sound, ended by off or release' + on, () => {
    it('release plays the sound\'s fade exactly as the planner plays a part note of that length', () => {
      for (const id of ['plain', 'vibrato', 'none']) {
        const p = framesOf(partsSong(machine, [{ row: 2, length: 6, note: 62, sound: id }])).map(asHeard);
        const c = framesOf(cellsSong(machine, { 2: { note: 62, sound: { id } }, 8: { note: 'release' } })).map(asHeard);
        expect(c, id).toEqual(p);
      }
    });
    it('off is silent at once: the release frame and every frame after it are silent', () => {
      const f = framesOf(cellsSong(machine, { 2: { note: 62, sound: { id: 'plain' } }, 8: { note: 'off' } }));
      expect(level(f[at(8) - 1]) > 0).toBe(true);
      expect(levels(f).slice(at(8))).toEqual(new Array(f.length - at(8)).fill(0));
    });
    it('release on a sound with no release cuts as off does', () => {
      const a = framesOf(cellsSong(machine, { 2: { note: 62, sound: { id: 'none' } }, 8: { note: 'release' } })).map(asHeard);
      const b = framesOf(cellsSong(machine, { 2: { note: 62, sound: { id: 'none' } }, 8: { note: 'off' } })).map(asHeard);
      expect(a).toEqual(b);
    });
    it('a note\'s own step plays as the same sound with that fade, and wins over the sound\'s', () => {
      const own = framesOf(cellsSong(machine, { 2: { note: 62, sound: { id: 'plain' } }, 8: { note: 'release', release: 3 } })).map(asHeard);
      const slow = framesOf(cellsSong(machine, { 2: { note: 62, sound: { id: 'slow' } }, 8: { note: 'release' } })).map(asHeard);
      expect(own).toEqual(slow);
      // And by the rule: one step down every 3 frames from the level before the release, from the release frame on.
      const f = framesOf(cellsSong(machine, { 2: { note: 62, sound: { id: 'none' } }, 8: { note: 'release', release: 3 } }));
      const L = level(f[at(8) - 1]);
      expect(L).toBe(11);
      for (let k = 1; k <= 40 && at(8) + k - 1 < f.length; k++) expect(level(f[at(8) + k - 1]), 'k ' + k).toBe(Math.max(0, L - (Math.floor((k - 1) / 3) + 1)));
    });
    it('a whole length in frames is silent on exactly its last frame, from every start level', () => {
      for (const D of [1, 2, 14, 15, 16, 37, 255, 256, 1000]) {
        // Long enough to hear the whole fade and a frame after it.
        const speed = D > 600 ? 6 : SPEED;
        const rows = 3 + Math.ceil((D + 2) / speed);
        for (let L = 1; L <= 15; L++) {
          const f = framesOf(cellsSong(machine, { 0: { note: 62, sound: { id: 'flat' + L } }, 2: { note: 'release', releaseFrames: D } }, rows, null, speed));
          const r = 2 * speed;
          expect(level(f[r - 1])).toBe(L);
          for (let k = 1; k <= D; k++) {
            const want = Math.ceil(L * (D - k) / D);
            if (level(f[r + k - 1]) !== want) throw new Error(`L ${L}, D ${D}: frame ${k} of the fade is ${level(f[r + k - 1])}, not ${want}`);
          }
          expect(levels(f).slice(r + D - 1).every((v) => v === 0), `L ${L}, D ${D}`).toBe(true);
        }
      }
    });
    it('a new note, off or another release ends a release', () => {
      const base = { 0: { note: 62, sound: { id: 'none' } }, 2: { note: 'release', release: 4 } };
      // A new note: plays from its attack.
      const n = framesOf(cellsSong(machine, Object.assign({}, base, { 4: { note: 60, sound: { id: 'none' } } })));
      expect(level(n[at(4)])).toBe(15);
      // Off: silent from its frame.
      const o = framesOf(cellsSong(machine, Object.assign({}, base, { 4: { note: 'off' } })));
      expect(level(o[at(4) - 1]) > 0).toBe(true);
      expect(levels(o).slice(at(4)).every((v) => v === 0)).toBe(true);
      // Another release: fades on from the level the note has then, by its own length.
      const r = framesOf(cellsSong(machine, Object.assign({}, base, { 4: { note: 'release', releaseFrames: 5 } })));
      // 11 before the first release, stepped down every 4 frames from it for 6 frames.
      const L = level(r[at(4) - 1]);
      expect(L).toBe(11 - (Math.floor(5 / 4) + 1));
      expect(levels(r).slice(at(4), at(4) + 6)).toEqual([1, 2, 3, 4, 5, 6].map((k) => Math.ceil(L * (5 - Math.min(k, 5)) / 5)));
    });
    it('the fade is of the sound\'s level, before the channel volume scales it', () => {
      const f = framesOf(cellsSong(machine, { 0: { note: 62, sound: { id: 'flat15' }, volume: 8 }, 2: { note: 'release', release: 1 } }));
      const reg = (lv) => core.scaleVolume(8, lv);
      for (let k = 1; k <= 15; k++) expect(level(f[at(2) + k - 1]), 'k ' + k).toBe(reg(15 - k));
    });
    it('a release stops at its block\'s end, as a song sound\'s fade did before', () => {
      const s = cellsSong(machine, { 0: { note: 62, sound: { id: 'flat15' } }, 4: { note: 'release', releaseFrames: 300 } }, 8);
      s.patterns.push({ rows: 8, channels: clone(s.patterns[0].channels) });
      Object.keys(s.patterns[1].channels).forEach((k) => { s.patterns[1].channels[k] = new Array(8).fill(null); });
      s.positions = [0, 1];
      const f = framesOf(s);
      expect(level(f[at(8) - 1]) > 0).toBe(true);
      expect(levels(f).slice(at(8)).every((v) => v === 0)).toBe(true);
    });
  });

  describe('a note an instrument plays, ended by off or release' + on, () => {
    const SAMPLE = { name: 'steps', loop: 3, frames: [15, 13, 12, 10].map((v) => ({ tone: true, noise: false, env: false, volume: v, pitch: 0, noiseOffset: 0, volumeSlide: 0 })) };
    const song = (end, rows) => {
      const s = core.createSong({ rows: rows || 16, target: { machine } });
      s.speed = 2;
      core.setPlaysOnce(s, true);
      s.samples = [clone(SAMPLE)];
      core.positionCells(s.patterns[0])[0][0] = { note: 60, sample: 0 };
      if (end) core.positionCells(s.patterns[0])[0][4] = end;
      require('../../helpers/song-held.js').held(global.App.core, s);
      return s;
    };
    const play = (end, rows) => framesOf(song(end, rows));
    it('release with the instrument\'s release (an instrument has none) cuts as off does', () => {
      expect(play({ note: 'release' }).map(asHeard)).toEqual(play({ note: 'off' }).map(asHeard));
    });
    it('a note\'s own step fades the level of the frame before, its lines moving on', () => {
      const f = play({ note: 'release', release: 2 });
      expect(level(f[7])).toBe(10);
      for (let k = 1; k <= 24; k++) expect(level(f[7 + k]), 'k ' + k).toBe(Math.max(0, 10 - (Math.floor((k - 1) / 2) + 1)));
      // Its tone goes on as the lines give it.
      expect(f[8][0] | (f[8][1] << 8)).toBe(f[7][0] | (f[7][1] << 8));
    });
    it('a whole length in frames is silent on exactly its last frame', () => {
      for (const D of [1, 2, 15, 37]) {
        const f = play({ note: 'release', releaseFrames: D }, 32);
        for (let k = 1; k <= D; k++) expect(level(f[7 + k]), `D ${D} k ${k}`).toBe(Math.ceil(10 * (D - k) / D));
        expect(levels(f).slice(7 + D).every((v) => v === 0)).toBe(true);
      }
    });
    it('a release carries on into the next block, as an instrument\'s note does', () => {
      const s = song({ note: 'release', releaseFrames: 30 }, 6);
      s.patterns.push({ rows: 6, channels: {} });
      Object.keys(s.patterns[0].channels).forEach((k) => { s.patterns[1].channels[k] = new Array(6).fill(null); });
      s.positions = [0, 1];
      const f = framesOf(s);
      expect(level(f[12])).toBe(Math.ceil(10 * (30 - 5) / 30));
    });
  });

  describe('the project file holds every note end' + on, () => {
    it('saves and opens off, release, a note\'s own step and a whole length, playing the same frames', () => {
      const s = cellsSong(machine, { 0: { note: 62, sound: { id: 'plain' } }, 2: { note: 'release' }, 4: { note: 64, sound: { id: 'plain' } },
        6: { note: 'release', release: 5 }, 8: { note: 60, sound: { id: 'vibrato' } }, 10: { note: 'release', releaseFrames: 9 }, 12: { note: 65, sound: { id: 'plain' } }, 14: { note: 'off' } });
      const w = core.writeProject(s);
      expect(JSON.parse(w.text).version).toBe(23);
      const r = core.readProject(w.text);
      expect(r.ok).toBe(true);
      const list = core.positionCells(r.song.patterns[0])[0];
      expect(list[2]).toEqual({ note: 'release' });
      expect(list[6]).toEqual({ note: 'release', release: 5 });
      expect(list[10]).toEqual({ note: 'release', releaseFrames: 9 });
      expect(list[14]).toEqual({ note: 'off' });
      expect(framesOf(r.song).map(asHeard)).toEqual(framesOf(s).map(asHeard));
      expect(core.writeProject(r.song).text).toBe(w.text);
    });
  });
}

describe('Simple writes release where its notes end, keeping today\'s fades', () => {
  for (const machine of MACHINES) {
    const on = ' (' + NAME[machine] + ')';
    it('a note given its length on a block of cells ends with release after a song sound, off after an instrument' + on, () => {
      const s = cellsSong(machine, { 2: { note: 62, sound: { id: 'plain' } } });
      core.positionCells(s.patterns[0])[1][2] = { note: 60, sample: 0 };
      core.partCells.edit(s, 0, { channel: 0, row: 2 }, { kind: 'length', rows: 6 }, {});
      core.partCells.edit(s, 0, { channel: 1, row: 2 }, { kind: 'length', rows: 6 }, {});
      expect(core.positionCells(s.patterns[0])[0][8]).toEqual({ note: 'release' });
      expect(core.positionCells(s.patterns[0])[1][8]).toEqual({ note: 'off' });
      const p = framesOf(partsSong(machine, [{ row: 2, length: 6, note: 62, sound: 'plain' }]));
      expect(levels(framesOf(s))).toEqual(levels(p));
    });
    it('a note ended on a block of cells after a song sound ends with release' + on, () => {
      const s = cellsSong(machine, { 2: { note: 62, sound: { id: 'plain' } } });
      core.partCells.edit(s, 0, { channel: 0, row: 8 }, { kind: 'off' }, {});
      expect(core.positionCells(s.patterns[0])[0][8]).toEqual({ note: 'release' });
    });
  }
});
