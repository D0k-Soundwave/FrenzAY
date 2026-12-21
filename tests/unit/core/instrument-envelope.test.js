// SPDX-License-Identifier: GPL-3.0-or-later
// An instrument's own envelope: { shape, followsNote, period } in the
// instrument, period optional (256 when not given) and used only when
// Follows note is off.
// A note that plays the instrument and has no envelope setting of its own
// plays as if the cell named the instrument's envelope: its shape, with the
// period tuned to the note when Follows note is on. A cell's own envelope
// still wins. The cell-writing exporters write it into the cells, so what
// is heard is what exports. REQ: ENG-008, SND-001, FMT-016.
'use strict';
const heldSong = (s) => require('../../helpers/song-held.js').held(global.App.core, s);
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/core/sequencer.js');
load('src/core/project.js');
load('src/engine/render.js');
const core = App.core;
const { createSong, sequenceSong, validateSong, buzzPeriodForNote, songPeriodLookup } = core;

const line = (o) => ({ tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0, ...o });
const buzz = (envelope, n = 4) => {
  const s = { name: 'Buzz', loop: n - 1, frames: Array.from({ length: n }, () => line({ env: true })) };
  if (envelope) s.envelope = envelope;
  return s;
};
const plain = () => ({ name: 'Plain', loop: 0, frames: [line({})] });

// One pattern; cells are [channel, row, cell].
function make(cells, o = {}) {
  const s = createSong({ rows: o.rows || 8, speed: o.speed || 2 });
  s.samples = o.samples || [plain(), buzz({ shape: 10, followsNote: true })];
  for (const [ch, row, cell] of cells) App.core.positionCells(s.patterns[0])[ch][row] = cell;
  if (o.change) o.change(s);
  require('../../helpers/song-held.js').held(global.App.core, s);
  const check = validateSong(heldSong(s), { firstNotes: false });
  if (!check.ok) throw new Error('test song is not valid: ' + check.errors[0]);
  return s;
}
const copy = (x) => JSON.parse(JSON.stringify(x));
const framesOf = (song) => sequenceSong(heldSong(song)).chips.map((c) => c.map((f) => Array.from(f)));
// The period that plays `shape` at the note: a triangle's (10, 14) half a
// saw's. (Once envelopePeriodForNote for every shape, which put the
// triangle of these tests an octave under its note.)
const tuned = (song, note, shape = 10) => buzzPeriodForNote(songPeriodLookup(song)(note), shape);

describe('the instrument envelope in the song model', () => {
  it('is { shape, followsNote }: shapes 1 to 15, followsNote true or false', () => {
    for (const shape of [1, 8, 14, 15]) expect(validateSong(make([], { samples: [buzz({ shape, followsNote: false })] })).ok).toBe(true);
    const bad = [{ shape: 0, followsNote: true }, { shape: 16, followsNote: true }, { shape: 8 }, { shape: 8, followsNote: 1 },
      { shape: 8, followsNote: true, extra: 3 }, { shape: 8, followsNote: false, period: -1 }, { shape: 8, followsNote: false, period: 65536 },
      { shape: 8, followsNote: false, period: 1.5 }, { shape: 8, followsNote: false, period: '300' }, 'on', null];
    for (const envelope of bad) {
      const s = make([]);
      s.samples[1].envelope = envelope;
      const r = validateSong(s);
      expect(r.ok, JSON.stringify(envelope)).toBe(false);
      expect(r.errors[0]).toContain('samples[1].envelope');
    }
  });
  it("may carry its own period, 0 to 65535, as a cell's envelope may", () => {
    for (const period of [0, 1, 256, 4000, 65535]) {
      expect(validateSong(make([], { samples: [plain(), buzz({ shape: 8, followsNote: false, period })] })).ok, String(period)).toBe(true);
    }
  });
  it('an instrument without one is valid as before', () => {
    expect(validateSong(make([], { samples: [plain(), buzz(null)] })).ok).toBe(true);
  });
});

describe('a note played with the instrument', () => {
  it('sounds as the same note with the instrument envelope written in the cell, tuned to the note', () => {
    const song = make([[0, 0, { note: 48, sample: 1, volume: 15 }], [0, 4, { note: 55 }]]);
    const hand = make([[0, 0, { note: 48, sample: 1, volume: 15, envelope: { shape: 10, period: tuned(song, 48) } }],
      [0, 4, { note: 55, envelope: { shape: 10, period: tuned(song, 55) } }]]);
    expect(framesOf(song)).toEqual(framesOf(hand));
    const f = sequenceSong(heldSong(song)).frames;
    expect(f[0][13]).toBe(10);
    expect(f[0][11] | (f[0][12] << 8)).toBe(tuned(song, 48));
    expect(f[8][11] | (f[8][12] << 8)).toBe(tuned(song, 55));
    expect(f[0][8] & 0x10).toBe(0x10);
  });
  it('with Follows note off, every note has the same fixed period', () => {
    const song = make([[0, 0, { note: 48, sample: 1 }], [0, 4, { note: 60 }]], { samples: [plain(), buzz({ shape: 12, followsNote: false })] });
    const f = sequenceSong(heldSong(song)).frames;
    expect(f[0][11] | (f[0][12] << 8)).toBe(core.INSTRUMENT_ENVELOPE_PERIOD);
    expect(f[8][11] | (f[8][12] << 8)).toBe(core.INSTRUMENT_ENVELOPE_PERIOD);
    expect(core.INSTRUMENT_ENVELOPE_PERIOD).toBe(256);
  });
  it("with Follows note off, the instrument's own period is played, for every note", () => {
    const song = make([[0, 0, { note: 48, sample: 1 }], [0, 4, { note: 60 }]], { samples: [plain(), buzz({ shape: 12, followsNote: false, period: 1234 })] });
    const f = sequenceSong(heldSong(song)).frames;
    expect(f[0][11] | (f[0][12] << 8)).toBe(1234);
    expect(f[8][11] | (f[8][12] << 8)).toBe(1234);
    expect(f[0][13]).toBe(12);
    expect(core.instrumentEnvelopeOf(song, 1, 60)).toEqual({ shape: 12, period: 1234 });
  });
  it("with Follows note on, the period is tuned to the note and the instrument's own period is not used", () => {
    const song = make([[0, 0, { note: 48, sample: 1 }]], { samples: [plain(), buzz({ shape: 10, followsNote: true, period: 1234 })] });
    const f = sequenceSong(heldSong(song)).frames;
    expect(f[0][11] | (f[0][12] << 8)).toBe(tuned(song, 48));
  });
  it('shape 15 is played as shape 4, the same envelope on the chip, which a cell can hold', () => {
    const song = make([[0, 0, { note: 48, sample: 1 }]], { samples: [plain(), buzz({ shape: 15, followsNote: true })] });
    expect(sequenceSong(heldSong(song)).frames[0][13]).toBe(4);
    expect(core.instrumentEnvelopeOf(song, 1, 48)).toEqual({ shape: 4, period: tuned(song, 48, 15) });
  });
  it('shape 15 and shape 4 sound the same: the engine gives the same output for every frame', () => {
    const at = (shape) => {
      const frames = [];
      for (let i = 0; i < 40; i++) frames.push(Uint8Array.from([0, 1, 0, 0, 0, 0, 0, 0x3e, 0x10, 0, 0, 3, 0, i === 0 ? shape : 0xff]));
      const r = App.engine.renderOffline(frames, { sampleRate: 44100, rate: 50.02, clock: 1773400 });
      return Array.from(r.left).concat(Array.from(r.right));
    };
    const a = at(15), b = at(4);
    expect(a.length > 1000).toBe(true);
    expect(a).toEqual(b);
    expect(a).not.toEqual(at(8));
  });
  it('a cell\'s own envelope wins, and so does a cell that turns the envelope off', () => {
    const own = make([[0, 0, { note: 48, sample: 1, envelope: { shape: 14, period: 99 } }], [0, 4, { note: 50, envelope: 'off' }]]);
    const f = sequenceSong(heldSong(own)).frames;
    expect(f[0][13]).toBe(14);
    expect(f[0][11]).toBe(99);
    expect(f[8][8] & 0x10).toBe(0);
  });
  it('an instrument with no line on the envelope never touches it', () => {
    const quiet = { name: 'q', loop: 0, frames: [line({})], envelope: { shape: 10, followsNote: true } };
    const song = make([[0, 0, { note: 48, sample: 1 }]], { samples: [plain(), quiet] });
    expect(core.instrumentEnvelopeOf(song, 1, 48)).toBe(null);
    expect(framesOf(song)).toEqual(framesOf(make([[0, 0, { note: 48, sample: 1 }]], { samples: [plain(), { name: 'q', loop: 0, frames: [line({})] }] })));
  });
  it('a note with no instrument of its own takes the channel\'s, across patterns', () => {
    const song = make([[1, 0, { note: 48, sample: 1 }]], {
      change: (s) => { s.patterns.push(copy(s.patterns[0])); s.patterns[1].channels['1B'][0] = { note: 52 }; s.positions = [0, 1]; }
    });
    const rows = sequenceSong(heldSong(song)).rows;
    const at = rows.find((r) => r.position === 1 && r.row === 0).frame;
    const f = sequenceSong(heldSong(song)).frames[at];
    expect(f[13]).toBe(10);
    expect(f[11] | (f[12] << 8)).toBe(tuned(song, 52));
  });
  it('a note off, an instrument change alone and an empty row do not start it', () => {
    const song = make([[0, 0, { note: 48, sample: 0 }], [0, 2, { sample: 1 }], [0, 4, { note: 'off' }]]);
    const f = sequenceSong(heldSong(song)).frames;
    for (const fr of f) expect(fr[13]).toBe(0xff);
  });
});

describe('writing the instrument envelope into the cells', () => {
  it('gives a song that plays every frame the same, with the envelope in each note\'s cell', () => {
    const song = make([[0, 0, { note: 48, sample: 1 }], [0, 3, { note: 55 }], [1, 1, { note: 60, sample: 0 }], [2, 2, { note: 36, sample: 1, envelope: 'off' }]]);
    const before = copy(song);
    const low = core.withInstrumentEnvelopes(song);
    expect(song).toEqual(before);
    expect(low.patterns[0].channels['1A'][0].envelope).toEqual({ shape: 10, period: tuned(song, 48) });
    expect(low.patterns[0].channels['1A'][3].envelope).toEqual({ shape: 10, period: tuned(song, 55) });
    expect(low.patterns[0].channels['1B'][1].envelope).toBe(undefined);
    expect(low.patterns[0].channels['1C'][2].envelope).toBe('off');
    expect(validateSong(heldSong(low)).ok).toBe(true);
    expect(framesOf(low)).toEqual(framesOf(song));
    // Done once is done: the cells now have their own.
    expect(core.withInstrumentEnvelopes(low)).toEqual(low);
  });
  it("writes the instrument's own period into the cells when Follows note is off", () => {
    const song = make([[0, 0, { note: 48, sample: 1 }], [0, 4, { note: 60 }]], { samples: [plain(), buzz({ shape: 12, followsNote: false, period: 777 })] });
    const low = core.withInstrumentEnvelopes(song);
    expect(low.patterns[0].channels['1A'][0].envelope).toEqual({ shape: 12, period: 777 });
    expect(low.patterns[0].channels['1A'][4].envelope).toEqual({ shape: 12, period: 777 });
    expect(validateSong(heldSong(low)).ok).toBe(true);
    expect(framesOf(low)).toEqual(framesOf(song));
  });
  it('gives back the same song when no instrument has an envelope to give', () => {
    const song = make([[0, 0, { note: 48, sample: 1 }]], { samples: [plain(), buzz(null)] });
    expect(core.withInstrumentEnvelopes(song)).toBe(song);
  });
  it('a pattern played after different instruments is copied for each, and plays the same', () => {
    // Channel A's note in pattern 1 names no instrument: after pattern 0 it
    // takes the buzz, after pattern 2 the plain one.
    const song = make([[0, 0, { note: 48, sample: 1 }]], {
      change: (s) => {
        s.patterns.push(copy(s.patterns[0]), copy(s.patterns[0]));
        s.patterns[1].channels['1A'][0] = { note: 50 };
        s.patterns[2].channels['1A'][0] = { note: 48, sample: 0 };
        s.positions = [0, 1, 2, 1];
      }
    });
    const low = core.withInstrumentEnvelopes(song);
    expect(low.patterns.length).toBe(4);
    expect(low.positions).toEqual([0, 1, 2, 3]);
    expect(low.patterns[1].channels['1A'][0].envelope).toEqual({ shape: 10, period: tuned(song, 50) });
    expect(low.patterns[3].channels['1A'][0].envelope).toBe(undefined);
    expect(framesOf(low)).toEqual(framesOf(song));
  });
  it('a loop whose second time takes another instrument is written twice, as it plays', () => {
    // Position 1 (the loop) has a note with no instrument; the first time
    // it follows the buzz of position 0, then the plain one it sets itself.
    const song = make([[0, 0, { note: 48, sample: 1 }]], {
      change: (s) => {
        s.patterns.push(copy(s.patterns[0]));
        s.patterns[1].channels['1A'][0] = { note: 50 };
        s.patterns[1].channels['1A'][4] = { note: 52, sample: 0 };
        s.positions = [0, 1];
        s.loopPosition = 1;
      }
    });
    const low = core.withInstrumentEnvelopes(song);
    expect(low.positions.length).toBe(3);
    expect(low.loopPosition).toBe(2);
    const p = sequenceSong(heldSong(song)), q = sequenceSong(heldSong(low));
    const looped = (r) => r.frames.concat(r.frames.slice(r.loopFrame), r.frames.slice(r.loopFrame)).map((f) => Array.from(f));
    expect(looped(q)).toEqual(looped(p).slice(0, looped(q).length));
    expect(validateSong(heldSong(low)).ok).toBe(true);
  });
});

describe('a project saved before the instrument envelope', () => {
  const old = (meta) => {
    const song = make([], { samples: [plain(), Object.assign(buzz(null), { meta })] });
    const file = JSON.parse(core.writeProject(song).text);
    file.version = 1;
    return JSON.stringify(file);
  };
  it('is from a test version before release 1: refused with the plain message, never brought up (FMT-029)', () => {
    [{ envShape: 12, followsNote: false, step: 2 }, { envShape: 10 }, { followsNote: false }, { step: 3 }].forEach((meta) => {
      const r = core.readProject(old(meta));
      expect(r.ok).toBe(false);
      expect(r.beforeRelease).toBe(true);
      expect(r.wording).toBe('open.before-release');
    });
  });
  it('an instrument envelope saved in the current layout opens as it was', () => {
    const song = make([], { samples: [plain(), Object.assign(buzz(null), { envelope: { shape: 12, followsNote: false }, meta: { step: 2 } })] });
    const r = core.readProject(core.writeProject(song).text);
    expect(r.ok).toBe(true);
    expect(r.song.samples[1].envelope).toEqual({ shape: 12, followsNote: false });
    expect(r.song.samples[1].meta).toEqual({ step: 2 });
    expect(r.warnings).toEqual([]);
  });
  it('the layout version is now 9 (extra columns, EDT-022, then kit copies, then seventh chords, then drum rolls, then the scene features of SND-028, then the Echo settings and the planner switches of a block); a song with none of them is still written in layout 3 (lane sounds, sound-lanes.md 9.2)', () => {
    // 8 until 10 December 2026.
    // 10 since the counter line (10 December 2026); it was 9.
    // 11 since the ways a song sound holds (one-shot-buzz spec 8.2, 13 December 2026); it was 10.
    // 13 since a part note holds cells (UIX-026, 16 December 2026); it was 12.
    // 14 since a tracker cell may name a song sound (18 December 2026); it was 13.
    expect(core.PROJECT_VERSION).toBe(23);
    expect(JSON.parse(core.writeProject(make([])).text).version).toBe(core.PROJECT_VERSION);
  });
});
