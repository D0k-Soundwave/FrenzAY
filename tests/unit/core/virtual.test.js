// SPDX-License-Identifier: GPL-3.0-or-later
// The virtual channel of the Classic layout (UIX-025, docs/design/pro-grid.md
// section 8): a fourth column of cells after the chip's channels; each note
// lands on a real channel that is silent on its row and is heard there, under
// the channel's own columns (leftmost sounding wins); a row where every real
// channel sounds is blocked. Also each channel's side from the song's spread,
// the As heard order and the room of every row. REQ: UIX-025, UIX-024, EXP-012.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');

const App = load('src/core/sequencer.js');
load('src/core/virtual.js');
load('src/core/project.js');
const core = App.core;

const level = (f, k) => f[8 + k] & 0x1f;
// A sound of `n` frames at full volume, then silent.
const short = (n) => ({
  name: 'hit', loop: n,
  frames: Array.from({ length: n + 1 }, (_, i) => ({ tone: true, noise: false, env: false, volume: i < n ? 15 : 0, pitch: 0, noiseOffset: 0, volumeSlide: 0 }))
});
// A song at speed 1 (one frame a row), 16 rows; sample 1 is a 1-frame hit.
// cells: { A: { row: cell }, B: ..., C: ..., D: ... }; D is the virtual channel.
function songOf(cells, o) {
  const song = core.createSong({ rows: 16, speed: 1 });
  song.samples.push(short(1));
  const p = song.patterns[0];
  ['A', 'B', 'C'].forEach((name, k) => {
    for (const [r, cell] of Object.entries(cells[name] || {})) App.core.positionCells(p)[k][Number(r)] = cell;
  });
  if (cells.D) {
    const list = core.ensureVirtualList(p);
    for (const [r, cell] of Object.entries(cells.D)) list[Number(r)] = cell;
  }
  if (o && o.stereo) song.target.stereo = o.stereo;
  require('../../helpers/song-held.js').held(global.App.core, song);
  return song;
}
// A held note: the plain instrument 0 loops forever at its level.
const held = (note) => ({ note: note, sample: 0, volume: 15 });
const hit = (note) => ({ note: note, sample: 1, volume: 15 });

describe('virtual channel: sides and order from the spread', () => {
  it('ACB: A left, B right, C centre; As heard is A, C, B', () => {
    const song = songOf({});
    expect(core.channelSides(song)).toEqual(['left', 'right', 'centre']);
    expect(core.heardOrder(song)).toEqual([0, 2, 1]);
  });
  it('ABC: A left, B centre, C right; As heard is A, B, C', () => {
    const song = songOf({}, { stereo: 'ABC' });
    expect(core.channelSides(song)).toEqual(['left', 'centre', 'right']);
    expect(core.heardOrder(song)).toEqual([0, 1, 2]);
  });
  it('mono: every channel in the centre, chip order', () => {
    const song = songOf({}, { stereo: 'MONO' });
    expect(core.channelSides(song)).toEqual(['centre', 'centre', 'centre']);
    expect(core.heardOrder(song)).toEqual([0, 1, 2]);
  });
});

describe('virtual channel: the model', () => {
  it('a song with notes on it is valid, keeps layout 4 and is not exact in PT3', () => {
    const song = songOf({ D: { 0: held(48) } });
    expect(core.validateSong(song).ok).toBe(true);
    expect(core.hasVirtualNotes(song)).toBe(true);
    expect(core.hasColumnNotes(song)).toBe(true);
    expect(JSON.parse(core.writeProject(song).text).version).toBe(core.PROJECT_VERSION);
  });
  it('a list of the wrong length is refused', () => {
    const song = songOf({});
    song.patterns[0].channels.v1 = [null];
    expect(core.validateSong(song).ok).toBe(false);
  });
  it('an empty list is no notes', () => {
    const song = songOf({});
    core.ensureVirtualList(song.patterns[0]);
    expect(core.hasVirtualNotes(song)).toBe(false);
  });
});

describe('virtual channel: room', () => {
  it('a row is open while some real channel is silent and blocked when all three sound', () => {
    // A and B hold from row 0; C holds from row 8.
    const song = songOf({ A: { 0: held(48) }, B: { 0: held(52) }, C: { 8: held(55) } });
    const room = core.virtualRoom(song, 0);
    expect(room.rows[2].sounding).toEqual([true, true, false]);
    expect(room.rows[2].open).toBe(true);
    expect(room.rows[2].free).toEqual([2]);
    expect(room.rows[9].open).toBe(false);
    expect(room.open).toBe(8);
    expect(room.blocked).toBe(8);
  });
  it('a sound that has ended leaves its channel free (what is actually heard)', () => {
    const song = songOf({ A: { 0: hit(48) }, B: { 0: held(52) }, C: { 0: held(55) } });
    const room = core.virtualRoom(song, 0);
    expect(room.rows[0].open).toBe(false);
    expect(room.rows[1].open).toBe(true);
    expect(room.rows[1].free).toEqual([0]);
  });
  it('a note-off frees the channel from its row', () => {
    const song = songOf({ A: { 0: held(48), 4: { note: 'off' } }, B: { 0: held(52) }, C: { 0: held(55) } });
    const room = core.virtualRoom(song, 0);
    expect(room.rows[3].open).toBe(false);
    expect(room.rows[4].open).toBe(true);
  });
});

describe('virtual channel: where each note lands', () => {
  it('lands on the one free channel and is heard there', () => {
    const song = songOf({ A: { 0: held(48) }, C: { 0: held(55) }, D: { 2: held(60) } });
    const room = core.virtualRoom(song, 0);
    expect(room.rows[2].lands).toBe(1);
    const seq = core.sequenceSong(song);
    expect(level(seq.frames[1], 1)).toBe(0);
    expect(level(seq.frames[2], 1)).toBe(15);
  });
  it('a note on a blocked row lands nowhere and is not heard', () => {
    const song = songOf({ A: { 0: held(48) }, B: { 0: held(52) }, C: { 0: held(55) }, D: { 2: held(60) } });
    const room = core.virtualRoom(song, 0);
    expect(room.rows[2].lands).toBe(null);
    expect(room.rows[2].blocked).toBe(true);
    const plain = core.sequenceSong(songOf({ A: { 0: held(48) }, B: { 0: held(52) }, C: { 0: held(55) } }));
    const seq = core.sequenceSong(song);
    expect(Array.from(seq.frames[5])).toEqual(Array.from(plain.frames[5]));
  });
  it('a later note on the channel cuts the virtual note (the channel\'s own wins)', () => {
    const song = songOf({ A: { 0: held(48) }, C: { 0: held(55) }, B: { 6: held(52) }, D: { 2: held(60) } });
    const seq = core.sequenceSong(song);
    const tone = (f, k) => f[2 * k] | ((f[2 * k + 1] & 0x0f) << 8);
    const own = core.sequenceSong(songOf({ A: { 0: held(48) }, C: { 0: held(55) }, B: { 6: held(52) } }));
    expect(tone(seq.frames[7], 1)).toBe(tone(own.frames[7], 1));
  });
  it('prefers the channel free for most of the note, then the one used last, then chip order', () => {
    // A silent throughout, B silent until row 3, C sounding: lands on A.
    const song = songOf({ B: { 3: held(52) }, C: { 0: held(55) }, D: { 0: held(60), 8: held(62) } });
    const room = core.virtualRoom(song, 0);
    expect(room.rows[0].lands).toBe(0);
    expect(room.rows[8].lands).toBe(0);
  });
  it('a virtual note stops where the next lands elsewhere, and at its block end', () => {
    // D 0 lands on A (B, C busy); A takes a note at 4 -> D 6 lands on... A is held, B/C busy -> blocked.
    const song = songOf({ B: { 0: held(52) }, C: { 0: held(55) }, D: { 0: held(60), 6: { note: 'off' } } });
    const seq = core.sequenceSong(song);
    expect(level(seq.frames[5], 0)).toBe(15);
    expect(level(seq.frames[6], 0)).toBe(0);
  });
  it('a note without an instrument plays the virtual channel\'s last one', () => {
    const song = songOf({ B: { 0: held(52) }, C: { 0: held(55) }, D: { 0: hit(60), 4: { note: 62 } } });
    const seq = core.sequenceSong(song);
    expect(level(seq.frames[4], 0)).toBe(15);
    expect(level(seq.frames[5], 0)).toBe(0);
  });
  it('places worked out again after a change show what is there now (UIX-024)', () => {
    const song = songOf({ A: { 0: held(48) }, C: { 0: held(55) }, D: { 2: held(60) } });
    expect(core.virtualRoom(song, 0).rows[2].lands).toBe(1);
    song.patterns[0].channels['1B'][0] = held(52);
    expect(core.virtualRoom(song, 0).rows[2].lands).toBe(null);
  });
  it('the room of a block costs well under a frame for a 64-row block', () => {
    const song = core.createSong({ rows: 64, speed: 6 });
    for (let r = 0; r < 64; r += 4) { song.patterns[0].channels['1A'][r] = held(48); song.patterns[0].channels['1C'][r + 2] = held(55); }
    const list = core.ensureVirtualList(song.patterns[0]);
    for (let r = 1; r < 64; r += 4) list[r] = held(60);
    core.virtualRoom(song, 0);
    const t0 = process.hrtime.bigint();
    for (let i = 0; i < 5; i++) core.virtualRoom(song, 0);
    const ms = Number(process.hrtime.bigint() - t0) / 5e6;
    expect(ms < 20).toBe(true);
  });
});
