// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: CNV-001. The AY and YM chip switch with its optional retune: a song
// moved to the other chip, or to another chip clock, keeps every note at its
// pitch when retuned. The periods the song holds (its own note table, the
// buzz's periods, the hiss, slides and an instrument's pitch offsets, the
// parts' sounds) are moved by the new clock over the old; a value pushed
// past the end of its range is held there and reported. Without the retune
// the periods are kept as they are and the report says how far they move.
//
// The figures:
//   a whole period p is within half a period of the exact one, 1200 *
//     log2((p + 0.5) / p) cents [C]. A note of the machine's own tuning is
//     rounded once in each song and an offset added to it once more, so a
//     retuned tone is within three of those of the tone before [C];
//   1,773,400 Hz (128K), 1,750,000 Hz (Pentagon), 2,000,000 Hz (Atari ST)
//     [P: docs/03-hardware-reference.md, src/core/tuning.js].
'use strict';
const heldSong = (s) => require('../../helpers/song-held.js').held(global.App.core, s);
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/allocator/planner.js');
load('src/presets/part-sounds.js');
const App = load('src/conversion/chip-switch.js');
const core = App.core;
const C = App.conversion;

const CLOCKS = { ZX128: 1773400, PENTAGON: 1750000, ATARI_ST: 2000000 };
const copy = (v) => JSON.parse(JSON.stringify(v));

// A Pro song using every kind of period the song can hold.
function proSong(o) {
  const song = core.createSong({ target: { machine: 'ZX128' }, rows: 16 });
  song.samples.push({
    name: 'hissy', loop: 0,
    frames: [
      { tone: true, noise: true, env: false, volume: 15, pitch: 6, noiseOffset: 3, volumeSlide: 0 },
      { tone: true, noise: false, env: false, volume: 13, pitch: -6, noiseOffset: 0, volumeSlide: 0 }
    ]
  });
  const ch = App.core.positionCells(song.patterns[0]);
  ch[0][0] = { note: 48, sample: 1, noise: 12 };
  ch[0][4] = { note: 52, sample: 0, effects: [{ type: 'slide', delay: 1, step: -3 }] };
  ch[0][8] = { note: 55, sample: 0, effects: [{ type: 'portamento', delay: 1, step: 20 }] };
  ch[1][0] = { note: 36, sample: 0, envelope: { shape: 10, period: 120 } };
  ch[1][8] = { note: 40, sample: 0, envelope: { shape: 8, period: 3000 }, effects: [{ type: 'envelopeSlide', delay: 1, step: 2 }] };
  ch[2][0] = { note: 72, sample: 0 };
  // Slides add the same step frame after frame, so the step's rounding
  // grows with the slide: they are compared step by step, not by ear.
  if (o && o.still) [ch[0][4], ch[0][8], ch[1][8]].forEach((cell) => delete cell.effects);
  if (o && o.table) song.tuning = { kind: 'table', name: 'own', firstNote: 24, periods: Array.from(core.buildNoteTable(CLOCKS.ZX128, { firstMidi: 24, count: 96 })) };
  require('../../helpers/song-held.js').held(global.App.core, song);
  return song;
}

// What each frame sounds like: each channel's tone, the buzz and the hiss
// as frequencies, and the levels, for comparing two clocks.
function heard(song) {
  const clock = song.target.clock;
  return core.renderRegisterFrames(heldSong(song)).map((f) => {
    const tone = [0, 1, 2].map((c) => (f[2 * c] | (f[2 * c + 1] << 8)) || 1);
    const env = (f[11] | (f[12] << 8)) || 1;
    return {
      tone: tone.map((p) => clock / (16 * p)), tonePeriod: tone,
      env: clock / (256 * env), envPeriod: env,
      noise: clock / (16 * ((f[6] & 31) || 1)), noisePeriod: f[6] & 31,
      mixer: f[7], levels: [f[8], f[9], f[10]], shape: f[13]
    };
  });
}
const cents = (a, b) => Math.abs(1200 * Math.log2(a / b));
const within = (p) => 1200 * Math.log2((p + 0.5) / p);

describe('the chip switch', () => {
  it('AY to YM at the same clock changes the chip and nothing else, and the old song is left as it was', () => {
    const song = proSong();
    const before = copy(song);
    const r = C.switchChip(heldSong(song), { chipType: 'YM' });
    expect(song).toEqual(before);
    expect(r.song.target.chipType).toEqual(['YM']);
    const rest = copy(r.song);
    rest.target.chipType = ['AY'];
    expect(rest).toEqual(before);
    expect(core.validateSong(r.song).errors).toEqual([]);
    expect(r.report.changed).toEqual([{ what: 'chip', from: ['AY'], to: ['YM'] }]);
    expect(r.report.approximated).toEqual([]);
    expect(r.report.dropped).toEqual([]);
    // And back again.
    expect(C.switchChip(r.song, { chipType: 'AY' }).song).toEqual(before);
  });

  it('a chip for each chip of the song, or one for all', () => {
    const song = core.createSong({ target: { machine: 'ZX128', chips: 2 } });
    expect(C.switchChip(heldSong(song), { chipType: 'YM' }).song.target.chipType).toEqual(['YM', 'YM']);
    expect(C.switchChip(heldSong(song), { chipType: ['AY', 'YM'] }).song.target.chipType).toEqual(['AY', 'YM']);
    expect(() => C.switchChip(heldSong(song), { chipType: ['YM'] })).toThrow(RangeError);
    expect(() => C.switchChip(heldSong(song), { chipType: 'SN' })).toThrow(RangeError);
    expect(() => C.switchChip(heldSong(song), { clock: 0 })).toThrow(RangeError);
    expect(() => C.switchChip(heldSong(song), { clock: 1773400.5 })).toThrow(RangeError);
  });

  it('nothing asked, nothing changed', () => {
    const song = proSong();
    const r = C.switchChip(heldSong(song), {});
    expect(r.song).toEqual(song);
    expect(r.report).toEqual({ changed: [], approximated: [], dropped: [] });
  });
});

describe('the retune', () => {
  for (const [from, to] of [['ZX128', 'ATARI_ST'], ['ZX128', 'PENTAGON'], ['ATARI_ST', 'ZX128']]) {
    it('a song moved from the ' + from + ' clock to the ' + to + ' clock sounds at the same pitches, frame by frame', () => {
      const song = proSong({ still: true });
      song.target.clock = CLOCKS[from];
      const r = C.switchChip(heldSong(song), { clock: CLOCKS[to] });
      expect(r.song.target.clock).toBe(CLOCKS[to]);
      expect(core.validateSong(r.song).errors).toEqual([]);
      const a = heard(song);
      const b = heard(r.song);
      expect(b.length).toBe(a.length);
      let largest = 0;
      a.forEach((x, i) => {
        const y = b[i];
        expect(y.mixer, 'frame ' + i).toBe(x.mixer);
        expect(y.levels, 'frame ' + i).toEqual(x.levels);
        expect(y.shape, 'frame ' + i).toBe(x.shape);
        for (let c = 0; c < 3; c++) {
          const allowed = 3 * within(Math.min(x.tonePeriod[c], y.tonePeriod[c]));
          const d = cents(x.tone[c], y.tone[c]);
          if (d > largest) largest = d;
          expect(d <= allowed, 'frame ' + i + ' channel ' + c + ': ' + d.toFixed(1) + ' cents').toBe(true);
        }
        expect(cents(x.env, y.env) <= 3 * within(Math.min(x.envPeriod, y.envPeriod)), 'frame ' + i + ' buzz').toBe(true);
        expect(cents(x.noise, y.noise) <= 3 * within(Math.min(x.noisePeriod || 1, y.noisePeriod || 1)), 'frame ' + i + ' hiss').toBe(true);
      });
      console.log('NOTE: retuned from ' + from + ' to ' + to + ': the largest move of a tone ' + largest.toFixed(1) + ' cents');
      expect(r.report.changed[0]).toEqual({ what: 'clock', from: CLOCKS[from], to: CLOCKS[to] });
    });
  }

  it('the song\'s own note table is retuned, and the largest difference left is reported', () => {
    const song = proSong({ table: true });
    const r = C.switchChip(heldSong(song), { clock: CLOCKS.ATARI_ST });
    const ratio = CLOCKS.ATARI_ST / CLOCKS.ZX128;
    r.song.tuning.periods.forEach((p, i) => expect(p).toBe(Math.min(4095, Math.round(song.tuning.periods[i] * ratio))));
    expect(r.song.tuning.firstNote).toBe(24);
    const tuning = r.report.approximated.find((x) => x.what === 'tuning');
    let largest = 0;
    r.song.tuning.periods.forEach((p, i) => {
      if (p === 4095) return;
      largest = Math.max(largest, cents(p, song.tuning.periods[i] * ratio));
    });
    expect(tuning.largestCents).toBeCloseTo(Math.round(largest * 10) / 10, 5);
    const retuned = r.report.changed.find((x) => x.what === 'retuned' && x.kind === 'tuning');
    expect(retuned.count).toBeGreaterThan(80);
  });

  it('a period pushed past its end is held there and reported', () => {
    const song = proSong({ table: true });
    // A note this low at 1.7734 MHz needs more than 4095 at 2 MHz.
    song.tuning.periods[0] = 4000;
    const r = C.switchChip(heldSong(song), { clock: CLOCKS.ATARI_ST });
    const held = r.report.approximated.filter((x) => x.what === 'held');
    expect(held.length).toBeGreaterThan(0);
    held.forEach((x) => {
      expect(typeof x.where).toBe('string');
      expect(x.to === 4095 || x.to === 1 || x.to === 31 || x.to === 65535 || x.to === 0, JSON.stringify(x)).toBe(true);
    });
    expect(held.some((x) => x.where.startsWith('tuning.periods['))).toBe(true);
    // An envelope period at the top held at 65535.
    const big = proSong();
    big.patterns[0].channels['1B'][0].envelope.period = 65000;
    const rb = C.switchChip(big, { clock: CLOCKS.ATARI_ST });
    expect(rb.song.patterns[0].channels['1B'][0].envelope.period).toBe(65535);
    expect(rb.report.approximated.filter((x) => x.what === 'held')).toEqual([{ what: 'held', where: 'patterns[0].channels[1][0].envelope.period', from: 65000, to: 65535 }]);
  });

  it('every period the song holds is moved: buzz, hiss, slides, an instrument\'s offsets, the parts\' sounds, every song of the project', () => {
    const song = proSong();
    core.addSubsong(song, { title: 'two' });
    song.subsongs[0].patterns[0].channels['1A'][0] = { note: 50, sample: 0, envelope: { shape: 12, period: 400 } };
    song.partSounds = { bass: { id: 'x', name: 'x', sound: { volume: 'F', noise: { period: 20, all: true }, buzz: { shape: 8, detune: 10, toneDetune: -8, drift: { by: 4, every: 2 } }, lite: { volume: 'F' } } } };
    const r = C.switchChip(heldSong(song), { clock: CLOCKS.ATARI_ST });
    const k = CLOCKS.ATARI_ST / CLOCKS.ZX128;
    const s = r.song;
    const ch = App.core.positionCells(s.patterns[0]);
    expect(ch[1][0].envelope.period).toBe(Math.round(120 * k));
    expect(ch[1][8].envelope.period).toBe(Math.round(3000 * k));
    expect(ch[0][0].noise).toBe(Math.round(12 * k));
    expect(ch[0][4].effects[0].step).toBe(Math.round(-3 * k));
    expect(ch[0][8].effects[0].step).toBe(Math.round(20 * k));
    expect(ch[1][8].effects[0].step).toBe(Math.round(2 * k));
    const smp1 = core.instrumentForm.editable(core.instrumentOf(s, 1));
    expect(smp1.frames[0].pitch).toBe(Math.round(6 * k));
    expect(smp1.frames[1].pitch).toBe(Math.round(-6 * k));
    expect(smp1.frames[0].noiseOffset).toBe(Math.round(3 * k));
    expect(s.subsongs[0].patterns[0].channels['1A'][0].envelope.period).toBe(Math.round(400 * k));
    const b = core.soundForm.settingsOf(s.partSounds.bass.sound);
    expect(b.noise.period).toBe(Math.round(20 * k));
    expect(b.buzz.detune).toBe(Math.round(10 * k));
    expect(b.buzz.toneDetune).toBe(Math.round(-8 * k));
    expect(b.buzz.drift.by).toBe(Math.round(4 * k));
    expect(core.validateSong(heldSong(s)).errors).toEqual([]);
    const kinds = r.report.changed.filter((x) => x.what === 'retuned').map((x) => x.kind).sort();
    expect(kinds).toEqual(['envelope', 'noise', 'sample', 'slide', 'sound']);
  });

  it('the sound effects of the project are moved too: the tone and hiss periods of each frame (SND-006)', () => {
    const song = proSong();
    song.effects = [{ id: 'jump', name: 'Jump', frames: [{ volume: 15, tone: 400 }, { volume: 12, tone: 4000, noise: 20 }, { volume: 8 }] }];
    const r = C.switchChip(heldSong(song), { clock: CLOCKS.ATARI_ST });
    const k = CLOCKS.ATARI_ST / CLOCKS.ZX128;
    const f = r.song.effects[0].frames;
    expect(f[0].tone).toBe(Math.round(400 * k));
    expect(f[1].tone).toBe(4095);
    expect(f[1].noise).toBe(Math.round(20 * k));
    expect(f[2]).toEqual({ volume: 8 });
    expect(r.report.changed.some((x) => x.what === 'retuned' && x.kind === 'effect')).toBe(true);
    expect(r.report.approximated.some((x) => x.where === 'effects[0].frames[1].tone')).toBe(true);
    expect(core.validateSong(r.song).errors).toEqual([]);
  });

  it('a small move never takes an offset to nothing: a step of 1 stays 1', () => {
    const song = proSong();
    song.patterns[0].channels['1A'][4].effects[0].step = -1;
    const r = C.switchChip(heldSong(song), { clock: CLOCKS.PENTAGON });
    expect(r.song.patterns[0].channels['1A'][4].effects[0].step).toBe(-1);
  });

  it('a slide whose speed the retune moves by more than 1 cent a frame is listed under approximated; a slide moved less is not', () => {
    // A slide's speed in cents a frame is 1200 x log2((p + step) / p) over
    // its delay, at the period p of the note it slides [C]. Note 96 on a
    // 128K is period 53 (2,093 Hz): a step of 1 is 32 cents a frame. At the
    // Atari ST clock the period is 60 and the exact step 1.13, kept as 1:
    // 28.9 cents a frame against 32.6 [C], listed. Note 36 (period 1,696)
    // with a step of 10, kept as 11 for an exact 11.28: under 0.3 cents a
    // frame apart [C], not listed.
    const song = core.createSong({ target: { machine: 'ZX128' }, rows: 16 });
    const ch = App.core.positionCells(song.patterns[0]);
    ch[0][0] = { note: 96, sample: 0, effects: [{ type: 'slide', delay: 1, step: 1 }] };
    ch[1][0] = { note: 36, sample: 0, effects: [{ type: 'slide', delay: 1, step: 10 }] };
    // A glide in a later row slides the note above it.
    ch[2][0] = { note: 96, sample: 0 };
    ch[2][4] = { effects: [{ type: 'portamento', delay: 2, step: 1 }] };
    const r = C.switchChip(heldSong(song), { clock: CLOCKS.ATARI_ST });
    const slides = r.report.approximated.filter((x) => x.what === 'slide');
    expect(slides.map((x) => x.where)).toEqual(['patterns[0].channels[0][0].effects[0].step', 'patterns[0].channels[2][4].effects[0].step']);
    expect(slides[0]).toMatchObject({ from: 1, to: 1 });
    expect(slides[0].cents > 1 && slides[0].cents < 6).toBe(true);
    // A glide every two frames moves half as many cents a frame.
    expect(Math.abs(slides[1].cents - slides[0].cents / 2) < 0.2).toBe(true);
    // Without the retune nothing is moved, so nothing is listed.
    expect(C.switchChip(heldSong(song), { clock: CLOCKS.ATARI_ST, retune: false }).report.approximated).toEqual([]);
    // A slide with no note sounding is not heard and not listed.
    const lone = core.createSong({ target: { machine: 'ZX128' }, rows: 16 });
    lone.patterns[0].channels['1A'][0] = { effects: [{ type: 'slide', delay: 1, step: 1 }] };
    expect(C.switchChip(lone, { clock: CLOCKS.ATARI_ST }).report.approximated).toEqual([]);
  });

  it('without the retune the periods are kept, and the report says how far they move', () => {
    const song = proSong({ table: true });
    const r = C.switchChip(heldSong(song), { clock: CLOCKS.ATARI_ST, retune: false });
    const rest = copy(r.song);
    rest.target.clock = CLOCKS.ZX128;
    expect(rest).toEqual(song);
    const moved = r.report.changed.find((x) => x.what === 'pitch');
    expect(moved.cents).toBeCloseTo(1200 * Math.log2(CLOCKS.ATARI_ST / CLOCKS.ZX128), 1);
    expect(r.report.changed.some((x) => x.what === 'retuned')).toBe(false);
  });

  it('a song in the machine\'s own tuning plays its notes at the new clock\'s own tuning either way', () => {
    const song = proSong();
    const a = heard(song);
    for (const retune of [true, false]) {
      const b = heard(C.switchChip(heldSong(song), { clock: CLOCKS.ATARI_ST, retune }).song);
      // The first frame of channel C: a plain note, no offsets.
      expect(cents(a[0].tone[2], b[0].tone[2]) <= within(b[0].tonePeriod[2]), String(retune)).toBe(true);
    }
  });

  it('a song of Simple parts keeps its pitches: the planner\'s notes follow the clock', () => {
    const song = core.createSong({ target: { machine: 'ZX128' }, rows: 16 });
    song.patterns[0].parts = { tune: [{ row: 0, length: 8, note: 64 }], bass: [{ row: 0, length: 16, note: 40 }], drums: [{ row: 0, drum: 'kick' }, { row: 8, drum: 'snare' }] };
    const r = C.switchChip(heldSong(song), { clock: CLOCKS.PENTAGON });
    expect(core.validateSong(r.song).errors).toEqual([]);
    const a = heard(song);
    const b = heard(r.song);
    expect(b.length).toBe(a.length);
    a.forEach((x, i) => {
      for (let c = 0; c < 3; c++) {
        if (!x.levels[c] || (x.mixer >> c) & 1) continue;
        // The notes and the drums' pitches follow the clock.
        expect(cents(x.tone[c], b[i].tone[c]) <= 3 * within(Math.min(x.tonePeriod[c], b[i].tonePeriod[c])), 'frame ' + i + ' channel ' + c).toBe(true);
      }
    });
  });

  it('moves its moves, vibrato depths and lane sounds as it moves slide steps: each by the ratio of the clocks, never to nothing', () => {
    const song = proSong();
    song.moves = [{ name: 'wobble', steps: [0, 10, -10, 1], loop: 0 }];
    song.samples.push({ name: 'lanes', lanes: { pitch: { steps: [0, 20, -20], loop: 0 }, noise: { steps: [1, 4], hold: true }, buzz: { steps: [0, 8, -8], loop: 1, keep: true } } });
    song.patterns[0].channels['1C'][4] = { effects: [{ type: 'vibrato', frames: 2, depth: 40 }] };
    song.patterns[0].channels['1C'][8] = { effects: [{ type: 'buzzVibrato', frames: 1, depth: 1 }] };
    const k = CLOCKS.PENTAGON / CLOCKS.ZX128;
    const r = C.switchChip(heldSong(song), { clock: CLOCKS.PENTAGON });
    const want = (d) => (d === 0 ? 0 : Math.round(d * k) || (d > 0 ? 1 : -1));
    expect(r.song.moves[0].steps).toEqual(song.moves[0].steps.map(want));
    expect(r.song.moves[0].steps[3]).toBe(1);
    const lanes = core.instrumentForm.soundLanes(r.song.samples[song.samples.length - 1]);
    expect(lanes.pitch.steps).toEqual([0, 20, -20].map(want));
    expect(lanes.noise.steps).toEqual([1, 4].map(want));
    expect(lanes.buzz.steps).toEqual([0, 8, -8].map(want));
    expect(lanes.buzz.keep).toBe(true);
    expect(r.song.patterns[0].channels['1C'][4].effects[0].depth).toBe(want(40));
    expect(r.song.patterns[0].channels['1C'][8].effects[0].depth).toBe(1);
    expect(core.validateSong(r.song).errors).toEqual([]);
    expect(song.moves[0].steps).toEqual([0, 10, -10, 1]);
  });

  // How far a move swings: the widest offset in periods its curve reaches.
  const width = (steps) => Math.max(0, ...steps) - Math.min(0, ...steps);
  function moveSong() {
    const song = proSong({ still: true });
    song.moves = [{ name: 'wobble', steps: [0, 40, -40, 20], loop: 0 }, { name: 'buzzy', steps: [0, 90, 30], loop: 1 }];
    song.samples.push({ name: 'lanes', lanes: { pitch: { steps: [0, 60, -60], loop: 0 } } });
    const ch = App.core.positionCells(song.patterns[0]);
    ch[2][4] = { effects: [{ type: 'vibrato', frames: 2, depth: 40 }] };
    ch[2][6] = { effects: [{ type: 'buzzVibrato', frames: 2, depth: 25 }] };
    ch[2][8] = { effects: [{ type: 'move', frames: 2, move: 1 }] };
    ch[2][10] = { effects: [{ type: 'buzzMove', frames: 2, move: 2 }] };
    return song;
  }
  // Every swing the song holds, in periods, in a fixed order.
  function swings(song) {
    const out = [];
    const ch = App.core.positionCells(song.patterns[0]);
    [4, 6].forEach((r) => out.push(ch[2][r].effects[0].depth * 2));
    song.moves.forEach((m) => out.push(width(m.steps)));
    out.push(width(core.instrumentForm.soundLanes(song.samples[song.samples.length - 1]).pitch.steps));
    return out;
  }

  it('a vibrato, a note move, a buzz move and a lane offset keep their width within a period after 128K to Pentagon to 128K, and AY to YM leaves them as they are', () => {
    const song = moveSong();
    const there = C.switchChip(heldSong(song), { clock: CLOCKS.PENTAGON });
    const back = C.switchChip(there.song, { clock: CLOCKS.ZX128 });
    const was = swings(song);
    const now = swings(back.song);
    // A depth is a half swing, so its width counts twice: two periods allowed.
    was.forEach((w, i) => expect(Math.abs(now[i] - w) <= (i < 2 ? 2 : 1), 'swing ' + i + ': ' + w + ' -> ' + now[i]).toBe(true));
    // The swings really moved on the way (the Pentagon's periods are smaller).
    expect(swings(there.song)).not.toEqual(was);
    const ym = C.switchChip(heldSong(song), { chipType: 'YM' });
    expect(swings(ym.song)).toEqual(was);
    expect(ym.song.moves).toEqual(song.moves);
    expect(core.validateSong(back.song).errors).toEqual([]);
  });

  it('the moves a Simple note or a part sound carries are moved the same way, and reported under slide and sound', () => {
    const song = core.createSong({ target: { machine: 'ZX128' }, rows: 16 });
    song.patterns[0].parts = {
      tune: [{ row: 0, length: 8, note: 64, move: { note: { frames: 2, depth: 40 }, buzz: { frames: 1, steps: [0, 30, -30, 1], loop: 0 } } }],
      bass: [{ row: 0, length: 16, note: 40, move: { note: { frames: 3, steps: [0, 20], hold: true } } }]
    };
    core.addSubsong(song, { title: 'two' });
    song.subsongs[0].patterns[0].parts = { tune: [{ row: 0, length: 4, note: 60, move: { note: { frames: 1, depth: 1 } } }] };
    song.partSounds = { tune: { id: 'x', name: 'x', sound: { volume: 'F', move: { note: { frames: 2, depth: 100 } }, lite: { volume: 'F', move: { buzz: { frames: 2, steps: [0, 60], hold: true } } }, ranges: [{ from: 0, to: 127, sound: { volume: 'F', move: { note: { frames: 1, depth: 10 } } } }] } } };
    expect(core.validateSong(heldSong(song)).errors).toEqual([]);
    const k = CLOCKS.PENTAGON / CLOCKS.ZX128;
    const want = (d) => (d === 0 ? 0 : Math.round(d * k) || (d > 0 ? 1 : -1));
    const r = C.switchChip(heldSong(song), { clock: CLOCKS.PENTAGON });
    expect(core.validateSong(r.song).errors).toEqual([]);
    const t = r.song.patterns[0].parts.tune[0].move;
    expect(t.note.depth).toBe(want(40));
    expect(t.buzz.steps).toEqual([0, 30, -30, 1].map(want));
    expect(t.buzz.steps[3]).toBe(1);
    expect(r.song.patterns[0].parts.bass[0].move.note.steps).toEqual([0, 20].map(want));
    expect(r.song.patterns[0].parts.bass[0].move.note.hold).toBe(true);
    expect(r.song.subsongs[0].patterns[0].parts.tune[0].move.note.depth).toBe(1);
    const s = r.song.partSounds.tune.sound;
    expect(s.move.note.depth).toBe(want(100));
    expect(s.lite.move.buzz.steps).toEqual([0, 60].map(want));
    expect(s.ranges[0].sound.move.note.depth).toBe(want(10));
    expect(song.patterns[0].parts.tune[0].move.note.depth).toBe(40);
    const kinds = r.report.changed.filter((x) => x.what === 'retuned').map((x) => x.kind);
    expect(kinds).toContain('slide');
    expect(kinds).toContain('sound');
    // Round trip: each part move's width within a period.
    const back = C.switchChip(r.song, { clock: CLOCKS.ZX128 }).song;
    expect(Math.abs(back.patterns[0].parts.tune[0].move.note.depth - 40) <= 1).toBe(true);
    expect(Math.abs(width(back.patterns[0].parts.tune[0].move.buzz.steps) - 60) <= 1).toBe(true);
    expect(Math.abs(back.partSounds.tune.sound.move.note.depth - 100) <= 1).toBe(true);
  });
});
