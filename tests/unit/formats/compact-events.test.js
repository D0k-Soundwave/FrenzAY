// SPDX-License-Identifier: GPL-3.0-or-later
// Event markers in the compact form (docs/specs/compact-player-spec.md
// version 1.4, section 14): the setting item #E8 and its value, written in
// channel A's track on the row it belongs to, and the app's own twin of the
// player handing each one on, on the frame its row starts. REQ: EXP-009.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { fixture } = require('../../helpers/golden-songs.js');

const App = load('src/formats/compact.js');
load('src/core/sequencer.js');
const { buildCompact, playCompact } = App.formats;
const { sequenceSong, createSong } = App.core;

const FIXTURES = ['tones', 'noise-drums', 'envelope-bass', 'ornaments', 'effects'];

// Every pattern given events on rows 0, 3 and every fifth row, values
// running from 1 and wrapping before 0.
function withEvents(song) {
  const s = JSON.parse(JSON.stringify(song));
  let v = 0;
  s.patterns.forEach((p) => {
    p.events = [];
    for (let r = 0; r < p.rows; r++) if (r === 0 || r === 3 || r % 5 === 0) p.events.push({ row: r, value: (v++ % 255) + 1 });
  });
  return s;
}

// The events the twin hands on, as { frame, value }.
function twinEvents(data, count) {
  const out = [];
  playCompact(data, count, (name, v) => { if (name === 'event') out.push(v); });
  return out;
}

// The sequencer's events over the frames buildCompact matches: the song
// once and, if its loop settles, the loop twice more.
function wanted(song, count) {
  const p = sequenceSong(song);
  let events = p.events.slice();
  if (p.loop.settles) {
    const loopLength = p.frames.length - p.loopFrame;
    const loopEvents = p.events.filter((e) => e.frame >= p.loopFrame);
    for (const k of [1, 2]) events = events.concat(loopEvents.map((e) => ({ frame: e.frame + k * loopLength, value: e.value })));
  }
  return events.filter((e) => e.frame < count);
}

describe('event markers in the compact form (#E8)', () => {
  for (const name of FIXTURES) {
    it(`${name}: every event fires on the frame its row starts, with its value`, () => {
      const song = withEvents(fixture(name));
      const r = buildCompact(song);
      expect(r.ok, r.reason).toBe(true);
      const events = twinEvents(r.data, r.frames.length);
      expect(events.length).toBeGreaterThan(0);
      expect(events).toEqual(wanted(song, r.frames.length));
      // The sound is the same as without them.
      const plain = buildCompact(fixture(name));
      expect(Array.from(r.frames.map((f) => Array.from(f).join(',')))).toEqual(plain.frames.map((f) => Array.from(f).join(',')));
    });
  }

  it('a song with no event markers holds no #E8, and its data is as before', () => {
    const song = fixture('tones');
    const a = buildCompact(song);
    const b = buildCompact(Object.assign({}, song, { patterns: song.patterns.map((p) => Object.assign({}, p, { events: [] })) }));
    expect(Array.from(b.data)).toEqual(Array.from(a.data));
    expect(twinEvents(a.data, a.frames.length)).toEqual([]);
  });

  it('an event on a row channel A leaves empty, inside a run or a note\'s spacing, still fires', () => {
    const s = createSong({ rows: 16, speed: 3 });
    s.patterns[0].channels['1A'][0] = { note: 60, sample: 0 };
    s.patterns[0].channels['1B'][8] = { note: 64, sample: 0 };
    s.patterns[0].events = [{ row: 2, value: 5 }, { row: 9, value: 6 }, { row: 15, value: 7 }];
    const r = buildCompact(s);
    expect(r.ok, r.reason).toBe(true);
    expect(twinEvents(r.data, 48)).toEqual([{ frame: 6, value: 5 }, { frame: 27, value: 6 }, { frame: 45, value: 7 }]);
  });

  it('is written first on its row, before every other item, in channel A', () => {
    const s = createSong({ rows: 4, speed: 2 });
    s.patterns[0].channels['1A'][1] = { note: 60, sample: 0, volume: 9, noise: 3, effects: [{ type: 'slide', delay: 1, step: 4 }] };
    s.patterns[0].events = [{ row: 1, value: 0x42 }];
    const r = buildCompact(s);
    expect(r.ok, r.reason).toBe(true);
    const d = Array.from(r.data);
    const at = d.indexOf(0xe8);
    expect(at).toBeGreaterThan(0);
    expect(d[at + 1]).toBe(0x42);
    // Nothing of row 1 comes before it: the item before is row 0's (an empty row, #61).
    expect(d[at - 1]).toBe(0x61);
    expect(twinEvents(r.data, 8)).toEqual([{ frame: 2, value: 0x42 }]);
  });

  it('two patterns that differ only in their events keep their own tracks', () => {
    const s = createSong({ rows: 4, speed: 2 });
    s.patterns[0].channels['1A'][0] = { note: 60, sample: 0 };
    s.patterns.push(JSON.parse(JSON.stringify(s.patterns[0])));
    s.patterns[1].events = [{ row: 2, value: 1 }];
    s.positions = [0, 1, 0];
    const r = buildCompact(s);
    expect(r.ok, r.reason).toBe(true);
    expect(r.report.patterns).toBe(2);
    expect(twinEvents(r.data, 24).slice(0, 1)).toEqual([{ frame: 12, value: 1 }]);
  });

  it('is not an effect: it does not count against the lite player (10.4)', () => {
    const r = buildCompact(withEvents(fixture('tones')));
    expect(r.report.effects.includes(0xe8)).toBe(false);
    expect(r.report.events).toBeGreaterThan(0);
  });
});
