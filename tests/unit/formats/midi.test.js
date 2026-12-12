// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-010. Spec: docs/04-file-formats.md, "MIDI"; roadmap M4.27. The
// reader of a standard MIDI file (type 0 and 1), our own code: the header,
// each track's events with their delta times, running status, a note-on at
// velocity 0 as a note-off, the tempo and time signature, programs, track
// names, system-exclusive and other meta events passed over, notes left
// sounding ended at the track's end, and the files it refuses.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/formats/midi.js');
const { isMIDI, readMIDI } = App.formats;

// A small writer for the tests: chunks, variable-length numbers, events.
function vlq(n) {
  const out = [n & 0x7f];
  while ((n >>= 7) > 0) out.unshift((n & 0x7f) | 0x80);
  return out;
}
const word = (n) => [(n >> 8) & 0xff, n & 0xff];
const long = (n) => [(n >>> 24) & 0xff, (n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
const ascii = (s) => Array.from(s, (c) => c.charCodeAt(0));
function chunk(id, body) { return ascii(id).concat(long(body.length), body); }
function header(type, tracks, division) { return chunk('MThd', word(type).concat(word(tracks), word(division))); }
// events: [delta, ...bytes]; the end of track is added.
function track(events, noEnd) {
  let body = [];
  for (const [delta, ...bytes] of events) body = body.concat(vlq(delta), bytes);
  if (!noEnd) body = body.concat([0, 0xff, 0x2f, 0]);
  return chunk('MTrk', body);
}
const file = (...parts) => Uint8Array.from([].concat(...parts));
const tempo = (us) => [0xff, 0x51, 3, (us >> 16) & 0xff, (us >> 8) & 0xff, us & 0xff];

describe('a standard MIDI file is read (FMT-010)', () => {
  it('is known by its header, and anything else is not', () => {
    expect(isMIDI(file(header(0, 1, 96), track([])))).toBe(true);
    expect(isMIDI(Uint8Array.from(ascii('PT3!')))).toBe(false);
    expect(isMIDI(new Uint8Array(0))).toBe(false);
  });

  it('type 0: notes with their ticks and lengths, the tempo, the time signature, programs and the name', () => {
    const r = readMIDI(file(header(0, 1, 96), track([
      [0, 0xff, 0x03, 4, ...ascii('Lead')],
      [0, ...tempo(500000)],
      [0, 0xff, 0x58, 4, 3, 2, 24, 8],
      [0, 0xc0, 73],
      [0, 0x90, 60, 100],
      [96, 0x80, 60, 64],
      [0, 0x90, 64, 90],
      [48, 0x90, 64, 0],
      [0, 0x99, 36, 120],
      [24, 0x89, 36, 0]
    ])));
    expect(r.ok).toBe(true);
    expect(r.type).toBe(0);
    expect(r.ppq).toBe(96);
    expect(r.notes).toEqual([
      { tick: 0, length: 96, note: 60, velocity: 100, channel: 0, track: 0 },
      { tick: 96, length: 48, note: 64, velocity: 90, channel: 0, track: 0 },
      { tick: 144, length: 24, note: 36, velocity: 120, channel: 9, track: 0 }
    ]);
    expect(r.tempos).toEqual([{ tick: 0, usPerBeat: 500000 }]);
    expect(r.meters).toEqual([{ tick: 0, beats: 3, unit: 4 }]);
    expect(r.programs).toEqual([{ tick: 0, channel: 0, program: 73 }]);
    expect(r.names).toEqual(['Lead']);
    expect(r.end).toBe(168);
    expect(r.warnings).toEqual([]);
  });

  it('type 1: every track read, ticks counted in each track from its start; running status; a note-on at velocity 0 ends a note', () => {
    const r = readMIDI(file(header(1, 3, 480),
      track([[0, ...tempo(400000)], [1920, ...tempo(600000)]]),
      track([[0, 0x90, 48, 80], [480, 50, 80], [0, 48, 0], [480, 50, 0]]),
      track([[240, 0x91, 72, 70], [240, 0x81, 72, 0]])));
    expect(r.ok).toBe(true);
    expect(r.type).toBe(1);
    expect(r.tracks).toBe(3);
    expect(r.notes).toEqual([
      { tick: 0, length: 480, note: 48, velocity: 80, channel: 0, track: 1 },
      { tick: 240, length: 240, note: 72, velocity: 70, channel: 1, track: 2 },
      { tick: 480, length: 480, note: 50, velocity: 80, channel: 0, track: 1 }
    ]);
    expect(r.tempos).toEqual([{ tick: 0, usPerBeat: 400000 }, { tick: 1920, usPerBeat: 600000 }]);
    expect(r.meters).toEqual([]);
  });

  it('the same note struck twice before it ends: each note-off ends the earliest; a note never ended lasts to its track\'s end', () => {
    const r = readMIDI(file(header(0, 1, 96), track([
      [0, 0x90, 60, 100], [10, 0x90, 60, 100], [10, 0x80, 60, 0], [10, 0x80, 60, 0],
      [0, 0x90, 67, 100], [50, 0xff, 0x01, 2, ...ascii('hi')]
    ])));
    expect(r.notes).toEqual([
      { tick: 0, length: 20, note: 60, velocity: 100, channel: 0, track: 0 },
      { tick: 10, length: 20, note: 60, velocity: 100, channel: 0, track: 0 },
      { tick: 30, length: 50, note: 67, velocity: 100, channel: 0, track: 0 }
    ]);
    expect(r.warnings).toEqual([{ id: 'unended', values: { n: 1 } }]);
  });

  it('passes over system-exclusive messages, other meta events, controllers, pitch bends and chunks it does not know', () => {
    const r = readMIDI(file(header(0, 1, 96), chunk('XFIH', [1, 2, 3]), track([
      [0, 0xf0, 3, 0x7e, 0x7f, 0xf7],
      [0, 0xb0, 7, 100],
      [0, 0xe0, 0, 64],
      [0, 0xd0, 30],
      [0, 0xa0, 60, 10],
      [0, 0xff, 0x7f, 3, 0, 0, 0x41],
      [0, 0xf7, 1, 0x00],
      [0, 0x90, 62, 100],
      [12, 0x80, 62, 0]
    ])));
    expect(r.ok).toBe(true);
    expect(r.notes).toEqual([{ tick: 0, length: 12, note: 62, velocity: 100, channel: 0, track: 0 }]);
  });

  it('a track cut short is read up to where it stops, and says so', () => {
    const whole = file(header(0, 1, 96), track([[0, 0x90, 60, 100], [96, 0x80, 60, 0], [0, 0x90, 62, 100], [96, 0x80, 62, 0]]));
    const cut = whole.slice(0, whole.length - 8);
    const r = readMIDI(cut);
    expect(r.ok).toBe(true);
    expect(r.notes[0]).toEqual({ tick: 0, length: 96, note: 60, velocity: 100, channel: 0, track: 0 });
    expect(r.warnings.map((w) => w.id)).toContain('cut-short');
  });

  it('refuses a file that is not MIDI, a type 2 file, frames-per-second timing and a file with no tracks', () => {
    expect(readMIDI(Uint8Array.from(ascii('RIFF0000'))).id).toBe('midi.refuse.not-midi');
    expect(readMIDI(file(header(2, 1, 96), track([]))).id).toBe('midi.refuse.type2');
    expect(readMIDI(file(header(0, 1, 0xe728), track([]))).id).toBe('midi.refuse.smpte');
    expect(readMIDI(file(header(1, 0, 96))).id).toBe('midi.refuse.no-tracks');
    expect(readMIDI(file(header(0, 1, 96), track([]))).ok).toBe(true);
  });
});
