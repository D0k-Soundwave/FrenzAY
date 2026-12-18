// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-026, EDT-004, UIX-024. Mute and solo of the virtual channel's track (the Timeline
// layout, docs/design/pro-grid.md section 9): muted, the song plays without its notes; soloed,
// only its notes play, each on the real channel it lands on, at the same frames as in the whole
// song. Playing and the WAV only: without the option every export hears the whole song.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');

const App = load('src/core/sequencer.js');
load('src/core/virtual.js');
const core = App.core;

const level = (f, k) => f[8 + k] & 0x1f;
const held = (note) => ({ note: note, sample: 0, volume: 15 });
// One frame a row; A and C hold notes, the virtual note on row 2 lands on B.
function songOf() {
  const song = core.createSong({ rows: 16, speed: 1 });
  const p = song.patterns[0];
  p.channels['1A'][0] = held(48);
  p.channels['1C'][0] = held(55);
  core.ensureVirtualList(p)[2] = held(60);
  return song;
}

describe('virtual channel: mute and solo', () => {
  it('the whole song: A, the virtual note on B, and C all heard', () => {
    const seq = core.sequenceSong(songOf());
    expect([level(seq.frames[4], 0), level(seq.frames[4], 1), level(seq.frames[4], 2)]).toEqual([15, 15, 15]);
  });
  it('muted: the virtual note is not heard; the channels\' own notes are', () => {
    const seq = core.sequenceSong(songOf(), { virtual: false });
    expect([level(seq.frames[4], 0), level(seq.frames[4], 1), level(seq.frames[4], 2)]).toEqual([15, 0, 15]);
  });
  it('soloed: only the virtual note is heard, on the channel it lands on, from the same frame', () => {
    const seq = core.sequenceSong(songOf(), { virtual: 'only' });
    expect(level(seq.frames[1], 1)).toBe(0);
    expect([level(seq.frames[4], 0), level(seq.frames[4], 1), level(seq.frames[4], 2)]).toEqual([0, 15, 0]);
  });
  it('soloed in a song with no virtual notes: silence', () => {
    const song = songOf();
    delete song.patterns[0].channels.v1;
    const seq = core.sequenceSong(song, { virtual: 'only' });
    expect(seq.frames.every((f) => level(f, 0) === 0 && level(f, 1) === 0 && level(f, 2) === 0)).toBe(true);
  });
  it('the song itself is never changed by either', () => {
    const song = songOf();
    const before = JSON.stringify(song);
    core.sequenceSong(song, { virtual: 'only' });
    core.sequenceSong(song, { virtual: false });
    expect(JSON.stringify(song)).toBe(before);
  });
});
