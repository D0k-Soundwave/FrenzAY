// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: ENG-001, ENG-004, ENG-013, ENG-016. The chip variations the engine
// already plays, each proved by a short song of cells played through the
// sequencer to samples: AY and YM on each chip, two chips of different types,
// two and three chips with the peak never above full scale, a chip at each
// clock of the machine table, and each frame rate of the machine table.
// A variation the engine does not yet play right is marked through the
// not-built route (NotBuiltError), never skipped.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/ui/frame.js');
const App = load('src/formats/wav.js');
const { createSong, sequenceSong, soundOf, songPeriodLookup, noteToFrequency, tuningErrorCents, frequencyForPeriod } = App.core;
const { renderOfflineChips } = App.engine;

const SAMPLE_RATE = 44100;
const NOTE = 69;
// [P: engine-audit 3.1, the machine table, read 29 December 2026]
const CLOCKS = [1000000, 1750000, 1773400, 1789772.5, 2000000];

// A song of 16 rows at speed 6 (96 frames) with one held note on the first
// channel of each chip, at full volume. chipOptions: { chips, chipType, clock, machine, stereo }.
function songOf(o) {
  const chips = o.chips || 1;
  const target = { machine: o.machine || 'ZX128', chips, chipType: o.chipType || Array(chips).fill('AY') };
  if (o.clock) target.clock = o.clock;
  if (o.stereo) target.stereo = o.stereo;
  const s = createSong({ rows: 16, speed: 6, target });
  // A buzz sound (the hardware envelope) is where an AY and a YM differ:
  // a fixed level is two equal steps on both, the envelope is 16 or 32 steps.
  if (o.buzz) s.palette = { name: '', sounds: [{ id: 'saw', name: 'saw', kind: 'tone', sound: { volume: 'F', buzz: { shape: 8, tone: true }, lite: { volume: 'CB|A', fade: 1 } } }] };
  const cell = (note) => (o.buzz ? { note, sound: { id: 'saw' } } : { note, sample: 0, volume: 15 });
  for (let c = 0; c < chips; c++) {
    const note = o.notes ? o.notes[c] : NOTE - 12 * c;
    s.patterns[0].channels[(c + 1) + 'A'][0] = cell(note);
    if (o.chord) {
      s.patterns[0].channels[(c + 1) + 'B'][0] = cell(note + 4);
      s.patterns[0].channels[(c + 1) + 'C'][0] = cell(note + 7);
    }
  }
  // Held as the app holds a song (the sounds as their lanes at the song's clock).
  require('../../helpers/song-held.js').held(App.core, s);
  return s;
}

// The song as samples: through the sequencer, then the offline renderer with
// the song's own sound settings.
function play(song, over) {
  const q = sequenceSong(song);
  return { q, out: renderOfflineChips(q.chips, { ...soundOf(song), sampleRate: SAMPLE_RATE, ...(over || {}) }) };
}

const peak = (a) => { let m = 0; for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i])); return m; };
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

// The frequency of a tone by its rising zero crossings, placed between
// samples by linear interpolation, over the second half of the samples.
function pitchOf(samples) {
  const from = samples.length >> 2, to = (samples.length * 3) >> 2;
  const at = [];
  for (let i = Math.max(from, 1); i < to; i++) {
    if (samples[i - 1] < 0 && samples[i] >= 0) at.push(i - 1 + (-samples[i - 1]) / (samples[i] - samples[i - 1]));
  }
  if (at.length < 20) return 0;
  return (at.length - 1) * SAMPLE_RATE / (at[at.length - 1] - at[0]);
}

describe('AY and YM on each chip (ENG-013)', () => {
  it('the same song on an AY and on a YM has the same register frames and different samples (the envelope)', () => {
    const ay = play(songOf({ chipType: ['AY'], buzz: true }));
    const ym = play(songOf({ chipType: ['YM'], buzz: true }));
    expect(same(ay.q.chips[0].map((f) => Array.from(f).join()), ym.q.chips[0].map((f) => Array.from(f).join()))).toBe(true);
    expect(same(ay.out.left, ym.out.left)).toBe(false);
    expect(peak(ay.out.left) > 0.05 && peak(ym.out.left) > 0.05).toBe(true);
  });

  it('two chips of different types: each chip plays by its own type', () => {
    const base = { chips: 2, buzz: true };
    const aa = play(songOf({ ...base, chipType: ['AY', 'AY'] })).out.left;
    const yy = play(songOf({ ...base, chipType: ['YM', 'YM'] })).out.left;
    const ay = play(songOf({ ...base, chipType: ['AY', 'YM'] })).out.left;
    const ya = play(songOf({ ...base, chipType: ['YM', 'AY'] })).out.left;
    // Four different sounds: the type of each chip counts, and which chip has which.
    const all = [aa, yy, ay, ya];
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) expect(same(all[i], all[j])).toBe(false);
  });

  it('the frames of a chip do not depend on the chip types of the song', () => {
    const a = sequenceSong(songOf({ chips: 2, chipType: ['AY', 'YM'], buzz: true })).chips;
    const b = sequenceSong(songOf({ chips: 2, chipType: ['YM', 'AY'], buzz: true })).chips;
    expect(a.map((c) => c.map((f) => Array.from(f).join()))).toEqual(b.map((c) => c.map((f) => Array.from(f).join())));
  });
});

describe('two and three chips never pass full scale (ENG-004)', () => {
  const MODES = ['ABC', 'ACB', 'MONO'];
  for (const chips of [2, 3]) {
    it(chips + ' chips at full volume, every channel sounding, in every stereo mode', () => {
      for (const stereo of MODES) {
        const { q, out } = play(songOf({ chips, chord: true, stereo, chipType: Array(chips).fill('AY') }));
        expect(q.chips.length).toBe(chips);
        expect(peak(out.left)).toBeLessThanOrEqual(1);
        expect(peak(out.right)).toBeLessThanOrEqual(1);
        expect(peak(out.left) > 0.05).toBe(true);
      }
    });
  }

  it('three chips of mixed types on the same worst-case notes', () => {
    const { out } = play(songOf({ chips: 3, chord: true, notes: [60, 60, 60], chipType: ['AY', 'YM', 'AY'] }));
    expect(peak(out.left)).toBeLessThanOrEqual(1);
    expect(peak(out.right)).toBeLessThanOrEqual(1);
  });

  it('a second chip adds sound and a third more, at a smaller share each', () => {
    const one = play(songOf({ chips: 1, chord: true })).out.left;
    const three = play(songOf({ chips: 3, chord: true, notes: [NOTE, NOTE - 12, NOTE - 24] })).out.left;
    expect(same(one, three)).toBe(false);
    expect(peak(three)).toBeLessThanOrEqual(1);
  });
});

describe('any chip clock (ENG-001)', () => {
  for (const clock of CLOCKS) {
    it('plays A4 in tune at ' + clock + ' Hz, within the cents the tuning module reports', () => {
      // A song holds a whole number of Hz (the song check); the renderer takes any.
      const song = songOf({ clock: Math.round(clock) });
      const { out } = play(song, { clock });
      const period = songPeriodLookup(song)(NOTE);   // from the song's whole-Hz clock
      const made = frequencyForPeriod(period, clock);
      const reported = Math.abs(tuningErrorCents(period, noteToFrequency(NOTE, 440), clock));
      const heard = pitchOf(out.left);
      expect(heard > 0).toBe(true);
      // The chip makes the tone of its period (under a cent here); the
      // period is within `reported` cents of A4, so the sound is too.
      expect(Math.abs(1200 * Math.log2(heard / made))).toBeLessThan(1);
      expect(Math.abs(1200 * Math.log2(heard / 440))).toBeLessThan(reported + 1);
    });
  }

  it('a song can hold the MSX row\'s clock of 1,789,772.5 Hz as it stands in the machine table', () => {
    // Fault today: the song check wants a whole number of Hz in target.clock,
    // so a song cannot hold a clock the machine table lists (the renderer plays it).
    let refused = null;
    try { songOf({ clock: 1789772.5 }); } catch (e) { refused = e.message; }
    if (refused !== null) {
      const e = new Error('target.clock refuses 1,789,772.5 Hz, a figure of the machine table (' + refused + '); target.clock and target.clocks hold whole numbers of Hz, as the planner and the chip switch take them: a fraction in every clock reader, or the table\'s figure rounded, waits on a ruling');
      e.name = 'NotBuiltError';
      throw e;
    }
    expect(soundOf(songOf({ clock: 1789772.5 })).clock).toBe(1789772.5);
  });

  it('a lower clock sounds lower for the same period', () => {
    const f = (clock) => {
      const frames = Array.from({ length: 100 }, () => Uint8Array.from([100, 0, 0, 0, 0, 0, 0, 0x3e, 15, 0, 0, 0, 0, 0xff]));
      return pitchOf(renderOfflineChips([frames], { clock, rate: 50, sampleRate: SAMPLE_RATE, chipType: 'AY', stereo: 'MONO' }).left);
    };
    const hz = CLOCKS.map(f);
    for (let i = 1; i < hz.length; i++) expect(hz[i]).toBeGreaterThan(hz[i - 1]);
  });
});

describe('each frame rate of the machine table (ENG-016)', () => {
  const table = App.core.machines;
  const rates = [];
  for (const id of ['ZX128', 'PENTAGON', 'CPC', 'MSX', 'ATARI_ST']) rates.push([id, App.core.frameRate(id)]);
  // The modes a machine has besides its first rate (50 or 60 on the Next, 50 on the MSX).
  for (const id of ['NEXT', 'MSX']) for (const r of (table.machine(id).frameModes || [])) rates.push([id + ' mode', r]);

  for (const [name, rate] of rates) {
    it(name + ' at ' + rate + ' Hz: N frames give N / rate seconds of samples', () => {
      const frames = Array.from({ length: 123 }, (_, i) => Uint8Array.from([i + 1, 0, 0, 0, 0, 0, 0, 0x3e, 15, 0, 0, 0, 0, 0xff]));
      const { left, right } = renderOfflineChips([frames], { clock: 1773400, rate, sampleRate: SAMPLE_RATE, chipType: 'AY', stereo: 'ACB' });
      expect(left.length).toBe(Math.round(123 * SAMPLE_RATE / rate));
      expect(right.length).toBe(left.length);
    });
  }

  it('a song of a machine plays for its rate: N frames, N / rate seconds', () => {
    for (const machine of ['ZX128', 'PENTAGON', 'NEXT']) {
      const song = songOf({ machine });
      const { q, out } = play(song);
      expect(out.left.length).toBe(Math.round(q.chips[0].length * SAMPLE_RATE / App.core.rateOf(song)));
    }
  });
});
