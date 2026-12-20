// SPDX-License-Identifier: GPL-3.0-or-later
// Spec: docs/04-file-formats.md (MOD). REQ: FMT-011, VCH-007, VCH-010, OPT-001
// MOD import: an Amiga module played through its own samples (the
// renderer), its patterns and order read into notes on the rows they play
// (the jumps and breaks followed, the speed and tempo kept), then made into
// a song of four parts as MIDI import makes one; each sample becomes a chip
// sound found by Copy a sound against the sample's own audio, a drum sample
// a kit drum; effects the chip can follow are mapped and the rest listed.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');

load('src/analysis/copy-sound.js');
load('src/presets/part-sounds.js');
load('src/allocator/planner.js');
load('src/engine/render.js');
load('src/optimise/index.js');
load('src/optimise/range-tuning.js');
load('src/optimise/balance.js');
load('src/formats/mod.js');
load('src/conversion/index.js');
load('src/conversion/midi-song.js');
const App = load('src/conversion/mod-song.js');
const F = App.formats;
const C = App.conversion;
const core = App.core;

const PAL_HALF = 3546894.6;

// A module built by the layout of docs/04-file-formats.md (MOD).
// samples: [{ name, data (Int8Array), volume, loopStart, loopLength
// (bytes), finetune }]; patterns: [[[row, channel, sample, period, effect,
// param], ...]]; order: pattern numbers.
function buildMod(o) {
  const samples = o.samples || [];
  const patterns = o.patterns || [[]];
  const order = o.order || patterns.map((_, i) => i);
  const head = 20 + 31 * 30 + 2 + 128 + 4;
  const dataBytes = samples.reduce((t, s) => t + s.data.length, 0);
  const b = new Uint8Array(head + patterns.length * 1024 + dataBytes);
  const text = (at, s) => { for (let i = 0; i < s.length; i++) b[at + i] = s.charCodeAt(i); };
  const u16 = (at, v) => { b[at] = v >> 8; b[at + 1] = v & 255; };
  text(0, o.title || 'mod test');
  samples.forEach((s, i) => {
    const at = 20 + i * 30;
    text(at, s.name || '');
    u16(at + 22, s.data.length / 2);
    b[at + 24] = (s.finetune || 0) & 15;
    b[at + 25] = s.volume === undefined ? 64 : s.volume;
    u16(at + 26, (s.loopStart || 0) / 2);
    u16(at + 28, (s.loopLength || 2) / 2);
  });
  const ord = 20 + 31 * 30;
  b[ord] = order.length;
  b[ord + 1] = 127;
  order.forEach((p, i) => { b[ord + 2 + i] = p; });
  text(ord + 130, 'M.K.');
  patterns.forEach((cells, p) => cells.forEach(([row, ch, sample, period, effect, param]) => {
    const at = head + ((p * 64 + row) * 4 + ch) * 4;
    b[at] = (sample & 0xf0) | (period >> 8);
    b[at + 1] = period & 255;
    b[at + 2] = ((sample & 15) << 4) | (effect || 0);
    b[at + 3] = param || 0;
  }));
  let at = head + patterns.length * 1024;
  samples.forEach((s) => { for (let i = 0; i < s.data.length; i++) b[at + i] = s.data[i] & 255; at += s.data.length; });
  return b;
}
// One cycle of a wave, `n` bytes long, as signed bytes.
function cycle(n, f) { const d = new Int8Array(n); for (let i = 0; i < n; i++) d[i] = Math.round(100 * f(i / n)); return d; }
const square = (n) => cycle(n, (t) => (t < 0.5 ? 1 : -1));
const saw = (n) => cycle(n, (t) => 2 * t - 1);
// Hiss: a fixed sequence of signed bytes, falling away (a one-shot drum).
function hiss(n) { const d = new Int8Array(n); let x = 12345; for (let i = 0; i < n; i++) { x = (x * 1103515245 + 12345) & 0x7fffffff; d[i] = Math.round(((x >> 16) % 200 - 100) * Math.exp(-4 * i / n)); } return d; }
// The strongest pitch of a rendered sample by counting rising zero crossings.
function hzOf(x, rate) { let n = 0; for (let i = 1; i < x.length; i++) if (x[i - 1] < 0 && x[i] >= 0) n++; return n * rate / x.length; }

describe('the MOD renderer: a sample played at a period', () => {
  it('plays at the Amiga rate for the period (PAL clock / 2 / period) and loops its loop', () => {
    const s = { data: square(32), volume: 64, loopStart: 0, loopLength: 32, finetune: 0 };
    const x = F.renderModSample(s, 428, { seconds: 0.5, rate: 44100 });
    expect(x.length).toBe(22050);
    const want = PAL_HALF / 428 / 32;
    expect(Math.abs(hzOf(x, 44100) - want) / want).toBeLessThan(0.01);
    // An octave up at half the period.
    expect(Math.abs(hzOf(F.renderModSample(s, 214, { seconds: 0.5, rate: 44100 }), 44100) / want - 2)).toBeLessThan(0.02);
  });
  it('a sample with no loop stops at its end; its volume and finetune are heard', () => {
    const one = { data: square(32 * 10), volume: 32, loopStart: 0, loopLength: 2, finetune: 0 };
    const x = F.renderModSample(one, 428, { seconds: 1, rate: 44100 });
    const playedFor = 320 / (PAL_HALF / 428);
    let last = 0;
    for (let i = 0; i < x.length; i++) if (x[i] !== 0) last = i;
    expect(Math.abs(last / 44100 - playedFor)).toBeLessThan(0.002);
    let peak = 0;
    for (const v of x) peak = Math.max(peak, Math.abs(v));
    expect(Math.abs(peak - 0.5 * 100 / 128)).toBeLessThan(0.02);
    const up = { data: square(32), volume: 64, loopStart: 0, loopLength: 32, finetune: 7 };
    const hz = hzOf(F.renderModSample(up, 428, { seconds: 0.5, rate: 44100 }), 44100);
    // Finetune +7 is seven eighths of a semitone up.
    expect(Math.abs(12 * Math.log2(hz / (PAL_HALF / 428 / 32)) - 7 / 8)).toBeLessThan(0.1);
  });
});

describe('a module read into notes on the rows they play', () => {
  const lead = { name: 'lead', data: square(32), volume: 64, loopStart: 0, loopLength: 32 };
  it('each note lasts to the next in its channel; the pitch is the period at its sample\'s own pitch; speed and tempo kept', () => {
    const mod = F.readMOD(buildMod({
      samples: [lead],
      patterns: [[[0, 0, 1, 428, 0, 0], [4, 0, 0, 381, 0, 0], [8, 0, 1, 214, 0xc, 32], [12, 0, 0, 0, 0xc, 0], [16, 0, 0, 0, 0xf, 3], [16, 1, 1, 428, 0xf, 150]]]
    }));
    const r = C.modNotes(mod, { offsets: [0] });
    const ch0 = r.notes.filter((n) => n.channel === 0);
    expect(ch0.map((n) => [n.tick, n.length, n.note])).toEqual([[0, 4, 60], [4, 4, 62], [8, 4, 72]]);
    expect(ch0[2].loudness).toBe(8);
    expect(ch0[0].loudness).toBe(15);
    // Speed 6 at 125 a minute is 0.12 s a row, four rows a beat; speed 3
    // at 150 a minute from row 16.
    expect(r.ppq).toBe(4);
    expect(r.tempos[0]).toEqual({ tick: 0, usPerBeat: 480000 });
    expect(r.tempos[r.tempos.length - 1]).toEqual({ tick: 16, usPerBeat: 200000 });
    expect(r.rows).toBe(64);
  });
  it('a sample\'s own pitch moves its notes: an offset of -12 plays a C-2 as C3', () => {
    const mod = F.readMOD(buildMod({ samples: [lead], patterns: [[[0, 0, 1, 428, 0, 0]]] }));
    expect(C.modNotes(mod, { offsets: [-12] }).notes[0].note).toBe(48);
  });
  it('follows the order, a pattern break to a row of the next and a jump back, playing each row once', () => {
    const mod = F.readMOD(buildMod({
      samples: [lead],
      patterns: [
        [[0, 0, 1, 428, 0, 0], [3, 0, 0, 0, 0xd, 0x10]],
        [[0, 0, 1, 381, 0, 0], [10, 0, 1, 339, 0, 0], [16, 0, 1, 320, 0, 0], [20, 0, 0, 0, 0xb, 0]]
      ],
      order: [0, 1]
    }));
    const r = C.modNotes(mod, { offsets: [0] });
    // Pattern 0 plays rows 0 to 3, then pattern 1 from row 10 (break to 10
    // decimal, written 0x10) to row 20, whose jump goes back to position 0,
    // already played: the song ends there.
    expect(r.notes.map((n) => [n.tick, n.note])).toEqual([[0, 60], [4, 64], [10, 65]]);
    expect(r.rows).toBe(4 + 11);
  });
  it('maps what the chip can follow: arpeggio as a chord, vibrato, a slide to the note, a fade, a note cut; lists the rest', () => {
    const mod = F.readMOD(buildMod({
      samples: [lead],
      patterns: [[
        [0, 0, 1, 428, 0x0, 0x47],     // arpeggio: C, E, G
        [8, 0, 1, 428, 0x4, 0x44],     // vibrato
        [16, 0, 0, 381, 0x3, 0x10],    // slide to D
        [24, 0, 1, 428, 0xa, 0x04],    // volume sliding down
        [32, 0, 1, 428, 0xe, 0xc3],    // cut on tick 3
        [40, 0, 1, 428, 0x9, 0x10],    // sample offset: not followed
        [48, 0, 1, 428, 0x1, 0x02]     // slide up: not followed
      ]]
    }));
    const r = C.modNotes(mod, { offsets: [0] });
    const at = (t) => r.notes.filter((n) => n.tick === t);
    expect(at(0).map((n) => n.note).sort()).toEqual([60, 64, 67]);
    expect(at(8)[0].moves).toEqual({ vibrato: true });
    expect(at(16)[0]).toMatchObject({ note: 62, moves: { slideIn: true } });
    expect(at(24)[0].moves).toEqual({ fadeOut: true });
    expect(at(32)[0].length).toBe(1);
    expect(r.effects.mapped).toMatchObject({ arpeggio: 1, vibrato: 1, slideTo: 1, fade: 1, cut: 1 });
    expect(r.effects.dropped).toMatchObject({ offset: 1, slide: 1 });
  });
});

describe('importMOD: a module becomes a song of four parts with chip sounds', () => {
  const lead = { name: 'lead', data: square(32), volume: 64, loopStart: 0, loopLength: 32 };
  const bass = { name: 'bass', data: saw(64), volume: 64, loopStart: 0, loopLength: 64 };
  const drum = { name: 'snare', data: hiss(2400), volume: 64, loopStart: 0, loopLength: 2 };
  function band() {
    const cells = [];
    const tune = [428, 381, 339, 320, 285, 320, 339, 381];
    tune.forEach((p, i) => cells.push([i * 8, 0, 1, p, 0, 0]));
    [0, 16, 32, 48].forEach((r, i) => cells.push([r, 1, 2, [856, 640, 762, 570][i], 0, 0]));
    for (let r = 4; r < 64; r += 8) cells.push([r, 2, 3, 428, 0, 0]);
    return buildMod({ title: 'band', samples: [lead, bass, drum], patterns: [cells] });
  }
  it('the song is valid; tune, bass and drums found from the channels; each sample fitted', () => {
    const r = C.importMOD(band(), { machine: 'ZX128' });
    expect(r.ok).toBe(true);
    expect(core.validateSong(r.song).errors).toEqual([]);
    expect(r.song.title).toBe('band');
    expect(r.report.parts.tune).toEqual([1]);
    expect(r.report.parts.bass).toEqual([2]);
    const notes = (part) => r.song.patterns[0].parts[part];
    expect(notes('tune').length).toBe(8);
    expect(notes('bass').length).toBe(4);
    expect(notes('drums').length).toBe(8);
    // Samples: the lead and the bass as chip sounds, the hiss as a drum.
    const kinds = r.report.samples.map((s) => [s.n, s.kind]);
    expect(kinds).toEqual([[1, 'tune'], [2, 'bass'], [3, 'drum']]);
    expect(typeof r.report.samples[2].drum).toBe('string');
    expect(typeof core.partSoundsOf(r.song).tune.sound).toBe('object');
    expect(typeof core.partSoundsOf(r.song).bass.sound).toBe('object');
    expect(r.report.samples.every((s) => s.closeness >= 0)).toBe(true);
  });
  ['ZX128', 'PENTAGON'].forEach((machine) => {
    it(`its sounds are stored in the one sound form and play frame for frame as their settings did (FMT-032, ${machine})`, () => {
      const r = C.importMOD(band(), { machine });
      ['tune', 'bass'].forEach((p) => {
        const stored = core.partSoundsOf(r.song)[p].sound;
        expect(core.soundForm.isStored(stored)).toBe(true);
        expect(core.soundForm.errors(core.soundForm.read(stored))).toEqual([]);
        expect(core.soundForm.storedErrors(stored, r.song.target.clock, core.soundErrors)).toEqual([]);
      });
      // The same song with each sound as the settings the import made plays the same frames.
      const asSettings = JSON.parse(JSON.stringify(r.song));
      ['tune', 'bass'].forEach((p) => { core.partSoundEntry(asSettings, p).sound = JSON.parse(JSON.stringify(core.soundForm.settingsOf(core.partSoundsOf(r.song)[p].sound))); });
      // (played as before, settings and all: the check, which now refuses them, stood aside)
      const real = core.validateSong;
      let before;
      core.validateSong = () => ({ ok: true, errors: [] });
      try { before = JSON.stringify(core.sequenceSong(asSettings).chips); } finally { core.validateSong = real; }
      expect(JSON.stringify(core.sequenceSong(r.song).chips)).toEqual(before);
    });
  });
  it('the tune is the module\'s own notes, step for step (the direct route)', () => {
    const r = C.importMOD(band(), { machine: 'ZX128' });
    const want = C.modNotes(F.readMOD(band()), { offsets: r.report.samples.map((s) => s.offset) }).notes.filter((n) => n.channel === 0);
    const got = r.song.patterns[0].parts.tune;
    expect(got.map((n) => n.row)).toEqual(want.map((n) => n.tick));
    // Range fitting may move a whole part by octaves; the names match.
    expect(got.map((n) => n.note % 12)).toEqual(want.map((n) => n.note % 12));
  });
  it('a channel merged into the Tune keeps its notes struck with the Tune as the Chords, which take its sample as their sound', () => {
    const cells = [];
    const tune = [428, 381, 339, 320, 285, 320, 339, 381];
    // A second lead channel a third below, on the same rows.
    tune.forEach((p, i) => { cells.push([i * 8, 0, 1, p, 0, 0]); cells.push([i * 8, 3, 1, Math.round(p * 1.26), 0, 0]); });
    [0, 16, 32, 48].forEach((r, i) => cells.push([r, 1, 2, [856, 640, 762, 570][i], 0, 0]));
    const r = C.importMOD(buildMod({ title: 'harmony', samples: [lead, bass], patterns: [cells] }), { machine: 'ZX128' });
    expect(core.validateSong(r.song).errors).toEqual([]);
    expect(r.report.parts.tune).toEqual([1, 4]);
    expect(r.report.parts.chords).toEqual([]);
    const p = r.song.patterns[0].parts;
    expect(p.tune.length).toBe(8);
    // Each of the eight is kept, a step below its Tune note (by its name).
    expect(p.chords.map((n) => n.row)).toEqual(p.tune.map((n) => n.row));
    expect(p.chords.every((n, i) => n.note < p.tune[i].note)).toBe(true);
    expect(r.report.notes.find((n) => n.id === 'together-kept').values).toEqual({ n: 8 });
    expect(core.partSoundsOf(r.song).chords.id).toBe('made');
    expect(core.partSoundsOf(r.song).chords.sound).toEqual(core.partSoundsOf(r.song).tune.sound);
  });
  it('the parts get their fitted sounds first and the balance is measured on those sounds', () => {
    // A loud lead and a quiet bass: the sounds fitted to them differ in
    // loudness, so a balance on the default sounds would be a different one.
    const quietBass = Object.assign({}, bass, { volume: 12 });
    const cells = [];
    [428, 381, 339, 320, 285, 320, 339, 381].forEach((p, i) => cells.push([i * 8, 0, 1, p, 0, 0]));
    [0, 16, 32, 48].forEach((r, i) => cells.push([r, 1, 2, [856, 640, 762, 570][i], 0, 0]));
    const bytes = buildMod({ title: 'quiet bass', samples: [lead, quietBass], patterns: [cells] });
    const O = App.optimise;
    const real = O.balanceImportSteps;
    const handed = [];
    O.balanceImportSteps = function (song) { handed.push(JSON.parse(JSON.stringify(song))); return real.apply(this, arguments); };
    let r;
    try { r = C.importMOD(bytes, { machine: 'ZX128' }); } finally { O.balanceImportSteps = real; }
    expect(r.ok).toBe(true);
    expect(handed.length).toBe(1);
    const given = handed[0];
    // The song the balance measured already carries the fitted sounds.
    expect(core.partSoundsOf(given).tune).toEqual(core.partSoundsOf(r.song).tune);
    expect(core.partSoundsOf(given).bass).toEqual(core.partSoundsOf(r.song).bass);
    expect(core.partSoundsOf(given).tune.id).toBe('made');
    expect(core.partSoundsOf(given).bass.id).toBe('made');
    // The fitted sounds differ in loudness from the default sounds.
    // Measured with the part defaults this test was written around (Flute
    // and Bass guitar), as the other tests whose premise is a default's
    // loudness: the Tune's default moved to a louder lead with the near
    // twins (6 December 2026).
    const plain = JSON.parse(JSON.stringify(given));
    const earlier = (p) => { const e = App.presets.earlierPartSounds[p]; return { id: e.id, name: e.name, sound: core.soundForm.store(e.sound, plain.target.clock) }; };
    core.setPartSound(plain, 'tune', earlier('tune'));
    core.setPartSound(plain, 'bass', earlier('bass'));
    const db = (song) => Object.fromEntries(O.partLoudness(song).parts.map((p) => [p.part, p.db]));
    const fitted = db(given);
    const asDefault = db(plain);
    const gap = (m) => m.tune - m.bass;
    expect(Math.abs(gap(fitted) - gap(asDefault)) > 3, gap(fitted).toFixed(2) + ' against ' + gap(asDefault).toFixed(2)).toBe(true);
    // And the song is the one balanced on the fitted sounds.
    const balanced = O.balanceImport(given);
    expect(r.song.patterns).toEqual(balanced.song.patterns);
    expect(r.song.target.stereo).toBe(balanced.song.target.stereo);
    const say = r.report.notes.find((n) => n.id === 'balanced');
    expect(say ? say.values.n : 0).toBe(balanced.moved);
  });
  it('a file that is not a module is refused', () => {
    expect(C.importMOD(new Uint8Array(100)).ok).toBe(false);
    const empty = C.importMOD(buildMod({ samples: [lead], patterns: [[]] }));
    expect(empty).toEqual({ ok: false, id: 'mod.refuse.no-notes' });
  });
});
