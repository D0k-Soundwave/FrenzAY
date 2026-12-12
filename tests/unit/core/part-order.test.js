// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: VCH-007, VCH-009, VCH-010. The song keeps the order of its parts and each part's own planner
// switches (docs/design/four-parts.md 4, planner-rules.md 6); the block's planner input carries them;
// mute and solo per part reach the planner only when the caller asks (playing and the WAV), never in the
// song's own frames that every other export writes.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/allocator/planner.js');
const core = App.core;

function songWith(parts, planner) {
  const s = core.createSong({ rows: 16 });
  s.speed = 6;
  s.patterns[0].parts = parts;
  if (planner) s.planner = planner;
  return s;
}
const band = () => ({
  tune: [{ row: 0, length: 16, note: 76 }],
  bass: [{ row: 0, length: 16, note: 45 }],
  chords: [{ row: 0, length: 8, note: 60 }, { row: 0, length: 8, note: 64 }],
  drums: [{ row: 4, drum: 'kick' }, { row: 12, drum: 'snare' }],
});
const ok = (planner) => core.validateSong(songWith(band(), planner)).ok;

describe('the song keeps the part order and each part\'s switches', () => {
  it('an order of the four parts, each once, and switches by part for the ways that act on it, are well formed and saved', () => {
    expect(ok({ order: ['tune', 'bass', 'chords', 'drums'] })).toBe(true);
    expect(ok({ partWays: { drums: { drumsAttackOnly: false }, chords: { sharedChordNotes: false } } })).toBe(true);
    expect(ok({ ways: { hissOnBass: true }, order: ['chords', 'tune', 'bass', 'drums'], partWays: { bass: { buzzVoice: true } } })).toBe(true);
    const s = songWith(band(), { order: ['tune', 'bass', 'chords', 'drums'], partWays: { drums: { drumsAttackOnly: false } } });
    const again = core.readProject(core.writeProject(s).text);
    expect(again.ok).toBe(true);
    expect(again.song.planner).toEqual(s.planner);
  });

  it('refuses an order that is not the four parts each once, and a switch for a way that does not act on the part', () => {
    expect(ok({ order: ['tune', 'bass', 'drums'] })).toBe(false);
    expect(ok({ order: ['tune', 'bass', 'drums', 'tune'] })).toBe(false);
    expect(ok({ order: ['tune', 'bass', 'drums', 'echo'] })).toBe(false);
    expect(ok({ order: 'tune' })).toBe(false);
    expect(ok({ partWays: { tune: { drumsAttackOnly: false } } })).toBe(false);
    expect(ok({ partWays: { piano: {} } })).toBe(false);
    expect(ok({ partWays: { drums: { drumsAttackOnly: 1 } } })).toBe(false);
    expect(ok({ partWays: [] })).toBe(false);
  });

  it('the block\'s planner input carries the order and the part switches', () => {
    const s = songWith(band(), { order: ['tune', 'bass', 'chords', 'drums'], partWays: { drums: { drumsAttackOnly: false } } });
    const input = core.blockPlan(s, 0, 6);
    expect(input.order).toEqual(['tune', 'bass', 'chords', 'drums']);
    expect(input.partWays).toEqual({ drums: { drumsAttackOnly: false } });
    const plain = core.blockPlan(songWith(band()), 0, 6);
    expect(plain.order).toBe(undefined);
    expect(plain.partWays).toBe(undefined);
  });

  it('the order changes what plays: with the Chords before the Drums no chord takes turns', () => {
    const turns = (s) => App.allocator.plan(core.blockPlan(s, 0, 6)).report.decisions.filter((d) => d.what === 'turn').length;
    expect(turns(songWith(band()))).toBeGreaterThan(0);
    expect(turns(songWith(band(), { order: ['tune', 'bass', 'chords', 'drums'] }))).toBe(0);
  });
});

describe('mute and solo per part reach the frames only when asked', () => {
  it('sequenceSong(song, { listen }) plays the part muted; sequenceSong(song) never does', () => {
    const s = songWith(band());
    const all = core.sequenceSong(s);
    const muted = core.sequenceSong(s, { listen: { mute: ['tune'] } });
    expect(core.sequenceSong(s).frames).toEqual(all.frames);
    const tuneFrames = all.lanes.map((l, f) => (l[0] === 'tune' ? f : -1)).filter((f) => f >= 0);
    expect(tuneFrames.length).toBeGreaterThan(0);
    tuneFrames.forEach((f) => { expect(muted.frames[f][8]).toBe(0); expect(all.frames[f][8]).toBeGreaterThan(0); });
    // The other channels are as they were.
    all.frames.forEach((r, f) => { expect(muted.frames[f][9]).toBe(r[9]); expect(muted.frames[f][10]).toBe(r[10]); });
  });

  it('an empty listen, or none, plays everything', () => {
    const s = songWith(band());
    expect(core.sequenceSong(s, { listen: { mute: [], solo: [], giveRoom: false } }).frames).toEqual(core.sequenceSong(s).frames);
    expect(core.listenOf(null)).toBe(null);
    expect(core.listenOf({ mute: [], solo: [], giveRoom: true })).toBe(null);
    expect(core.listenOf({ mute: ['drums'], solo: [], giveRoom: false })).toEqual({ mute: ['drums'], solo: [], giveRoom: false });
  });
});
