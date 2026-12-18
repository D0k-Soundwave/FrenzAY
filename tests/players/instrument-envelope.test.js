// SPDX-License-Identifier: GPL-3.0-or-later
// A song whose notes take their envelope from the instrument sounds and
// exports the same everywhere: live (the sequencer), WAV, PT3, and the
// Spectrum players (compact and stream, run in the test-only Z80 core on
// the 128K and the Pentagon). Each is checked against the same song with
// the envelopes written by hand in the cells. REQ: ENG-008, ENG-010,
// ENG-011, EXP-001, EXP-004, FMT-002, SND-001.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const z80 = require('../helpers/z80-harness.js');
const { songWith, sound } = require('../helpers/compact-songs.js');

const App = load('src/formats/pt3.js');
load('src/formats/pt3-fit.js');
load('src/formats/compact.js');
load('src/formats/stream.js');
load('src/formats/wav.js');
load('src/players/index.js');
load('src/players/compact-bin.js');
load('src/players/stream-bin.js');
const { buildCompact, exportPT3, importPT3, packStream, streamBytes, exportWAV } = App.formats;
const core = App.core;
const TARGETS = [['ZX128', '128k'], ['PENTAGON', 'pentagon']];
const copy = (x) => JSON.parse(JSON.stringify(x));

const onMachine = (song, machine) => {
  const s = copy(song);
  s.target.machine = machine;
  s.target.clock = core.CLOCKS[machine];
  return s;
};
const buzz = (envelope) => Object.assign(sound([{ env: true, volume: 15 }, { env: true, volume: 14 }, { env: true, volume: 13, noise: true, noiseOffset: 2 }], 1), { name: 'Buzz', envelope });
// Channel A: a buzz following the note, its later notes naming no
// instrument; B: a plain tune; C: a buzz at a fixed period, then a note
// whose cell turns the envelope off. Two patterns, the loop on the second.
function theSong(own, machine) {
  const song = onMachine(songWith(core, [
    { A: { 0: { note: 36, sample: 1, volume: 15 }, 4: { note: 43 }, 8: { note: 41 }, 12: { note: 'off' } },
      B: { 0: { note: 60, sample: 0, volume: 12 }, 6: { note: 64 } },
      C: { 2: { note: 48, sample: 2, volume: 15 } } },
    { A: { 0: { note: 38 }, 8: { note: 31, sample: 1 } },
      B: { 4: { note: 67, sample: 0 } },
      C: { 0: { note: 50 }, 6: { note: 52, envelope: 'off' } } }
  ], { patterns: 2, positions: [0, 1], loop: 1, speed: 3, samples: [buzz({ shape: 10, followsNote: true }), buzz({ shape: 12, followsNote: false })] }), machine || 'ZX128');
  if (!own) return song;
  // The same song with each envelope written in its cell by hand.
  const hand = copy(song);
  hand.samples.forEach((s) => { delete s.envelope; });
  const p = core.songPeriodLookup(song);
  const at = (pat, ch, row, shape, period) => { App.core.positionCells(hand.patterns[pat])[ch][row].envelope = { shape, period }; };
  // Shape 10, a triangle: half a saw's period, so it sounds at the note.
  const tuned = (n) => core.buzzPeriodForNote(p(n), 10);
  at(0, 0, 0, 10, tuned(36)); at(0, 0, 4, 10, tuned(43)); at(0, 0, 8, 10, tuned(41));
  at(1, 0, 0, 10, tuned(38)); at(1, 0, 8, 10, tuned(31));
  at(0, 2, 2, 12, 256); at(1, 2, 0, 12, 256);
  return hand;
}
const arrays = (frames) => frames.map((f) => Array.from(f));
function compare(actual, expected, what) {
  expect(actual.length, what).toBe(expected.length);
  for (let i = 0; i < expected.length; i++) {
    for (let r = 0; r < 14; r++) {
      if (actual[i][r] !== expected[i][r]) throw new Error(`${what} frame ${i} reg ${r}: got ${actual[i][r]}, app ${expected[i][r]}`);
    }
  }
}
// The song once and its loop twice more.
function appFrames(song) {
  const p = core.sequenceSong(song);
  const again = p.frames.slice(p.loopFrame);
  return p.frames.concat(again, again);
}

describe('the song with instrument envelopes', () => {
  it('is a real test: the instruments give envelopes, and the hand-written song has none from them', () => {
    expect(core.instrumentEnvelopeOf(theSong(false), 1, 36)).not.toBe(null);
    expect(theSong(true).samples.every((s) => s.envelope === undefined)).toBe(true);
  });
  it('plays live every frame as the song with the envelopes in its cells', () => {
    for (const [machine] of TARGETS) {
      const a = core.sequenceSong(theSong(false, machine));
      const b = core.sequenceSong(theSong(true, machine));
      expect(arrays(a.frames)).toEqual(arrays(b.frames));
      expect(a.loopFrame).toBe(b.loopFrame);
    }
  });
  it('renders the same WAV', () => {
    const f = (s) => core.sequenceSong(s);
    const a = f(theSong(false)), b = f(theSong(true));
    const o = { rate: core.rateOf(theSong(false)), loopFrame: a.loopFrame, loops: 1 };
    const wa = exportWAV(arrays(a.frames), o), wb = exportWAV(arrays(b.frames), Object.assign({}, o, { loopFrame: b.loopFrame }));
    expect(wa.ok).toBe(true);
    expect(Buffer.from(wa.bytes).equals(Buffer.from(wb.bytes))).toBe(true);
  });
});

describe('PT3', () => {
  it('writes the instrument envelope as each note\'s envelope: the same file as the song with them in its cells', () => {
    const a = exportPT3(theSong(false)), b = exportPT3(theSong(true));
    expect(a.ok, a.error).toBe(true);
    expect(a.report.path).toBe('cells');
    expect(Buffer.from(a.bytes).equals(Buffer.from(b.bytes))).toBe(true);
  });
  it('read back, plays every frame as the app does', () => {
    const song = theSong(false);
    const back = importPT3(exportPT3(song).bytes).song;
    expect(back.patterns[0].channels['1A'][4].envelope.shape).toBe(10);
    expect(back.patterns[0].channels['1C'][2].envelope).toEqual({ shape: 12, period: 256 });
    // The file names the note table nearest the app's own; the envelope
    // periods are the song's, so compare them and the shape writes.
    const a = core.sequenceSong(song).frames, b = core.sequenceSong(back).frames;
    expect(b.length).toBe(a.length);
    for (let i = 0; i < a.length; i++) {
      expect(b[i][13], 'frame ' + i).toBe(a[i][13]);
      expect(b[i][11] | (b[i][12] << 8), 'frame ' + i).toBe(a[i][11] | (a[i][12] << 8));
      for (let c = 8; c < 11; c++) expect(b[i][c], 'frame ' + i).toBe(a[i][c]);
    }
  });
  it('does not change the song it is given', () => {
    const song = theSong(false), before = copy(song);
    exportPT3(song);
    expect(song).toEqual(before);
  });
});

describe('the Spectrum players, in the Z80 core', () => {
  for (const [machine, model] of TARGETS) {
    it(`the compact player on the ${model === '128k' ? '128K' : 'Pentagon'} plays every frame as the app`, () => {
      const song = theSong(false, machine);
      const built = buildCompact(song, { target: machine });
      expect(built.ok, built.reason).toBe(true);
      const want = appFrames(song);
      compare(built.frames, want, 'compact model');
      const m = z80.createMachine({ model });
      const player = App.players.compact;
      m.load(player.origin, App.players.bytesOf(player));
      m.load(player.labels.song, built.data);
      compare(z80.playFrames(m, { start: player.labels.start, play: player.labels.play, frames: want.length }).frames, want, 'Z80');
      // The same data as the song with the envelopes in its cells.
      expect(Buffer.from(built.data).equals(Buffer.from(buildCompact(theSong(true, machine), { target: machine }).data))).toBe(true);
    });
    it(`the stream player on the ${model === '128k' ? '128K' : 'Pentagon'} plays every frame as the app`, () => {
      const played = core.sequenceSong(theSong(false, machine));
      const packed = packStream(played.frames, { loopFrame: played.loopFrame });
      const want = appFrames(theSong(false, machine));
      const player = App.players.stream;
      const m = z80.createMachine({ model });
      m.load(player.origin, App.players.bytesOf(player));
      m.load(player.labels.song, streamBytes(packed));
      if (packed.banks[0] !== 0xff) packed.segments.forEach((s, i) => m.loadBank(packed.banks[i], 0, s));
      m.setPaging(0x10);
      m.poke(0x5b5c, 0x10);
      compare(z80.playFrames(m, { start: player.labels.start, play: player.labels.play, frames: want.length }).frames, want, 'Z80');
    });
  }
});
