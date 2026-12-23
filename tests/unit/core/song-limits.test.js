// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-039, FMT-040, NFR-011. A song holds what it holds of its own, not
// Pro Tracker 3's limits: up to 255 ornaments (the empty one included) of up
// to 255 steps, up to 255 instruments, an instrument up to 256 steps long, the
// length the user sets. One table says so (core.SONG_LIMITS) and every editor
// and writer reads it. Such a song goes through the project file byte for byte
// and plays frame for frame as the tool plays it. PT3 keeps its own limits
// (31 instruments, 15 ornaments besides the empty one, 64 lines, 64 steps): a
// song past any of them is not offered as PT3, the export names the limit, and
// the nearest file offered is .xay (Pro view).
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/ui/export-model.js');
load('src/ui/tracker-model.js');
load('src/ui/arp-model.js');
load('src/ui/instrument-model.js');
const App = load('src/notation/tab-chords.js');
const core = App.core;
const { createSong, validateSong, writeProject, readProject, renderRegisterFrames, SONG_LIMITS, PT3_LIMITS } = core;
const exportModel = App.ui.exportModel;
const tracker = App.ui.tracker;

const line = (k, pitch) => ({ tone: true, noise: false, env: false, volume: 15 - (k % 16), pitch: pitch, noiseOffset: 0, volumeSlide: 0 });
// A table instrument of `length` lines, each a period further from the note (so every line is heard), looping on its last.
const table = (name, length) => core.instrumentForm.toStored({ name: name, loop: length - 1, frames: Array.from({ length: length }, (_, k) => line(k, k)) });
// An ornament of `length` steps that loops to its start, each step a semitone offset of -12 to 12.
const stepsOf = (length) => Array.from({ length: length }, (_, k) => (k % 25) - 12);
const toneOf = (fr, ch) => fr[2 * ch] | (fr[2 * ch + 1] << 8);

// The song at every limit of its own: 255 instruments, the last 256 lines;
// 255 ornaments, the last 255 steps; cells naming instruments and ornaments
// past PT3's.
function fullSong() {
  const s = createSong({ title: 'Every limit', rows: 128 });
  s.speed = 3;
  while (s.samples.length < SONG_LIMITS.samples - 1) core.instrumentAdd(s, table('Sound ' + s.samples.length, 1 + (s.samples.length % 8)));
  const longId = core.instrumentAdd(s, table('Long', SONG_LIMITS.sampleLength));
  for (let i = 1; i < SONG_LIMITS.ornaments - 1; i++) s.ornaments.push({ name: 'Orn ' + i, loop: 0, steps: [0, (i % 48) - 24, Math.floor(i / 48)] });
  s.ornaments.push({ name: 'Long', loop: 0, steps: stepsOf(SONG_LIMITS.ornamentLength) });
  const plainId = core.instrumentIdAt(s, 0);
  const cells = (ch) => core.songChips.cellsAt(s.patterns[0], core.songChips.addressesFor(1)[ch]);
  cells(0)[0] = { note: 60, sample: longId };
  cells(1)[0] = { note: 48, sample: plainId, ornament: SONG_LIMITS.ornaments - 1 };
  cells(2)[0] = { note: 55, sample: core.instrumentIdAt(s, 31), ornament: 16 };
  cells(2)[64] = { note: 57, sample: core.instrumentIdAt(s, 200), ornament: 200 };
  return { song: s, longId: longId };
}

describe('the one table of what a song holds (FMT-039, FMT-040)', () => {
  it('255 ornaments of up to 255 steps, 255 instruments of up to 256 steps; PT3 keeps its own', () => {
    expect(SONG_LIMITS).toEqual({ ornaments: 255, ornamentLength: 255, samples: 255, sampleLength: 256 });
    expect(Object.isFrozen(SONG_LIMITS)).toBe(true);
    expect([PT3_LIMITS.samples, PT3_LIMITS.ornaments, PT3_LIMITS.sampleLength, PT3_LIMITS.ornamentLength]).toEqual([31, 16, 64, 64]);
  });

  it('every editor reads it: the Chords stage, Tab chords, the instrument length, the tracker\'s paste', () => {
    const arp = App.ui.arpModel;
    expect(arp.MAX_ORNAMENTS).toBe(SONG_LIMITS.ornaments);
    expect(arp.mostSteps(1)).toBe(SONG_LIMITS.ornamentLength);
    expect(App.notation.CHORD_SHAPES_MAX).toBe(SONG_LIMITS.ornaments - 1);
    expect(App.ui.instrumentModel.maxFrames()).toBe(SONG_LIMITS.sampleLength);
    // The instrument length is set by the user up to 256 lines, the last line repeating.
    const editable = core.instrumentForm.editable(table('', 2));
    App.ui.instrumentModel.setLength(editable, 300);
    expect(editable.frames.length).toBe(256);
    // A block pasted from another song brings sounds and ornaments past PT3's.
    const s = createSong({ rows: 4 });
    while (s.samples.length < 40) core.instrumentAdd(s, table('', 1 + (s.samples.length % 5)));
    while (s.ornaments.length < 20) s.ornaments.push({ name: '', loop: 0, steps: [0, s.ornaments.length] });
    const from = { clock: s.target.clock, samples: { 0: table('Brought', 7) }, ornaments: { 0: { name: '', loop: 0, steps: [0, 77] } } };
    const block = { rows: 1, channels: [[{ note: 60, sample: 0, ornament: 0 }], [null], [null]] };
    const got = tracker.carryBlock(s, block, from);
    expect(got.left).toBe(0);
    expect(got.added).toBe(2);
    expect(s.samples.length).toBe(41);
    expect(s.ornaments.length).toBe(21);
    expect(got.block.channels[0][0].ornament).toBe(20);
  });
});

describe('the tracker\'s ornament column past F (FMT-039)', () => {
  const song16 = () => { const s = createSong({ rows: 4 }); while (s.ornaments.length < 16) s.ornaments.push({ name: '', loop: 0, steps: [0, 3] }); return s; };
  const song40 = () => { const s = song16(); while (s.ornaments.length < 40) s.ornaments.push({ name: '', loop: 0, steps: [0, 3] }); return s; };
  it('one character while every ornament number is 0 to F; two in a song holding more, every cell alike', () => {
    expect(tracker.ornamentPlaces(song16())).toBe(1);
    expect(tracker.cellText({ note: 60, ornament: 15 }, song16()).ornament).toBe('F');
    expect(tracker.ornamentPlaces(song40())).toBe(2);
    expect(tracker.cellText({ note: 60, ornament: 39 }, song40()).ornament).toBe('27');
    expect(tracker.cellText({ note: 60, ornament: 3 }, song40()).ornament).toBe('03');
  });
  it('two digits typed one after the other name an ornament past F, only one the song has', () => {
    const s = song40();
    const ctx = (cell) => ({ song: s, cell: cell, samples: s.samples.length, ornaments: s.ornaments.length });
    expect(tracker.keyToPatch('ornament', '2', ctx({ note: 60 }))).toEqual({ ornament: 2 });
    expect(tracker.keyToPatch('ornament', '7', ctx({ note: 60, ornament: 2 }))).toEqual({ ornament: 0x27 });
    // 0x75 is past the song's 40: the digit alone.
    expect(tracker.keyToPatch('ornament', '5', ctx({ note: 60, ornament: 0x27 }))).toEqual({ ornament: 5 });
    expect(tracker.refusal('ornament', 'z', ctx({ note: 60 })).id).toBe('tracker.refuse.digit');
    const s16 = song16();
    expect(tracker.keyToPatch('ornament', '7', { song: s16, cell: { note: 60, ornament: 2 }, ornaments: 16 })).toEqual({ ornament: 7 });
  });
});

describe('a song at every limit of its own (FMT-039, FMT-040)', () => {
  const { song, longId } = fullSong();

  it('is a valid song', () => {
    expect(validateSong(song).errors).toEqual([]);
    expect(song.samples.length).toBe(255);
    expect(song.ornaments.length).toBe(255);
  });

  it('goes through the project file byte for byte', () => {
    const w = writeProject(song);
    expect(w.ok).toBe(true);
    const r = readProject(w.bytes);
    expect(r.ok).toBe(true);
    expect(r.song).toEqual(song);
    const again = writeProject(r.song);
    expect(Buffer.from(again.bytes).equals(Buffer.from(w.bytes))).toBe(true);
    expect(renderRegisterFrames(r.song).map((f) => Array.from(f))).toEqual(renderRegisterFrames(song).map((f) => Array.from(f)));
  });

  it('plays every one of the 256 lines and every one of the 255 steps, frame for frame', () => {
    const frames = renderRegisterFrames(song);
    expect(frames.length).toBe(128 * 3);
    // Channel A: the 256-line instrument moves the period one further a line, then holds its last line (its loop).
    const a0 = toneOf(frames[0], 0);
    expect(longId).toBe(core.instrumentIdAt(song, song.samples.length - 1));
    expect(core.instrumentForm.editable(song.samples[song.samples.length - 1]).frames.length).toBe(256);
    const moved = [];
    for (let k = 0; k < 256; k++) moved.push(Math.abs(toneOf(frames[k], 0) - a0));
    expect(moved).toEqual(Array.from({ length: 256 }, (_, k) => k));
    expect(toneOf(frames[256], 0)).toBe(toneOf(frames[255], 0));
    // Channel B: the 255-step ornament gives the note plus each step, then starts again (loop 0).
    const lookup = core.songPeriodLookup(song);
    const steps = stepsOf(255);
    const want = [];
    const got = [];
    for (let k = 0; k < 260; k++) { want.push(lookup(48 + steps[k % 255])); got.push(toneOf(frames[k], 1)); }
    expect(got).toEqual(want);
  });
});

describe('PT3 keeps its own limits: a song past one is not offered as PT3, the limit named (FMT-039, FMT-040)', () => {
  const base = () => {
    const s = createSong({ title: 'Short', rows: 8 });
    s.speed = 3;
    core.songChips.cellsAt(s.patterns[0], core.songChips.addressesFor(1)[0])[0] = { note: 60, sample: core.instrumentIdAt(s, 0) };
    return s;
  };
  const offer = (s) => App.formats.exportPT3(s);
  const ids = (r) => (r.reasons || []).map((x) => x.id);

  it('a song inside every PT3 limit is offered as before', () => {
    const s = base();
    while (s.samples.length < PT3_LIMITS.samples) core.instrumentAdd(s, table('', 2));
    while (s.ornaments.length < PT3_LIMITS.ornaments) s.ornaments.push({ name: '', loop: 0, steps: stepsOf(PT3_LIMITS.ornamentLength) });
    s.samples[0] = table('', PT3_LIMITS.sampleLength);
    expect(validateSong(s).errors).toEqual([]);
    expect(offer(s).offered).toBe(true);
  });

  const cases = [
    ['32 instruments', (s) => { while (s.samples.length < 32) core.instrumentAdd(s, table('', 2)); }, { id: 'reason.samples', values: { n: 32, max: 31 } }],
    ['16 ornaments besides the empty one', (s) => { while (s.ornaments.length < 17) s.ornaments.push({ name: '', loop: 0, steps: [0, s.ornaments.length] }); }, { id: 'reason.ornaments', values: { n: 16, max: 15 } }],
    ['an instrument of 65 lines', (s) => { s.samples[0] = Object.assign(table('', 65), { id: s.samples[0].id }); }, { id: 'reason.sample-length', values: { n: 1, max: 64 } }],
    ['an ornament of 65 steps', (s) => { s.ornaments.push({ name: '', loop: 0, steps: stepsOf(65) }); }, { id: 'reason.ornament-length', values: { n: 1, max: 64 } }]
  ];
  for (const [what, past, reason] of cases) {
    it(what + ': refused by name, the words given, .xay offered in its place', () => {
      const s = base();
      past(s);
      expect(validateSong(s).errors).toEqual([]);
      const r = offer(s);
      expect(r.ok).toBe(false);
      expect(r.offered).toBe(false);
      expect(r.reasons).toEqual([reason]);
      expect(ids(r)).toEqual([reason.id]);
      expect(App.ui.hasString('pt3.' + reason.id)).toBe(true);
      const said = exportModel.sentence('pt3', reason, 'pro');
      expect(said.reason).toBe(true);
      expect(said.text).toMatch(new RegExp(String(reason.values.max)));
      expect(exportModel.pt3OfferFor(s).offered).toBe(false);
      const cannot = exportModel.cannotHold(exportModel.cleanChoice({ target: 'ZX128', files: ['pt3'] }), s, 'pro');
      expect(cannot.length).toBe(1);
      expect(cannot[0].offers.map((o) => o.id)).toEqual(['project', 'xay']);
    });
  }
});
