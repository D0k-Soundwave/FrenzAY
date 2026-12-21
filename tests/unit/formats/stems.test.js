// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-027, ENG-007. Stems: a WAV of each part, or of each chip
// channel, from the same register frames and the same engine as the whole
// WAV and live playback. A channel's stem is the song with the other
// channels at level 0, so the three add up to the whole mix; a part's stem
// keeps, frame by frame, the channels the planner gave that part.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/ui/simple-model.js');
load('src/ui/roll-model.js');
load('src/ui/write-tools-model.js');
load('src/ui/drum-model.js');
load('src/ui/chord-model.js');
load('src/presets/part-sounds.js');
load('src/presets/sound-library.js');
load('src/ui/sounds-model.js');
load('src/presets/beats.js');
load('src/presets/chord-sets.js');
load('src/presets/styles.js');
load('src/presets/songs.js');
load('src/ui/start-model.js');
load('src/formats/wav.js');
const App = load('src/formats/stems.js');
const { core, formats } = App;

const ENV = 0x10;
const toneOn = (r, c) => (r[7] & (1 << c)) === 0;
const noiseOn = (r, c) => (r[7] & (8 << c)) === 0;
const sounding = (r, c) => (r[8 + c] & ENV) !== 0 || (r[8 + c] > 0 && (toneOn(r, c) || noiseOn(r, c)));
const exampleOf = (id) => [App.presets.songs.demo].concat(App.presets.songs.examples).find((d) => d.id === id);

// A song of the example's first block that has every part, played once.
function shortSong(id) {
  const song = App.ui.startModel.buildSong(exampleOf(id));
  const pi = song.patterns.findIndex((p) => p.parts && p.parts.tune && p.parts.chords && p.parts.bass && p.parts.drums);
  song.positions = [pi];
  song.loopPosition = 0;
  return song;
}
// A song of cells (Pro view): a note on channel A only.
function cellSong() {
  const s = core.createSong({ title: 'Cells', rows: 8, speed: 3 });
  s.samples = [{ name: '', loop: 0, frames: [{ tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 }] }];
  s.patterns[0].channels['1A'][0] = { note: 60, sample: 0 };
  require('../../helpers/song-held.js').held(global.App.core, s);
  return s;
}
// The samples of a float WAV (the data chunk found by its tag).
function samples(bytes) {
  for (let at = 12; at + 8 <= bytes.length;) {
    const tag = String.fromCharCode(...bytes.slice(at, at + 4));
    const size = bytes[at + 4] | (bytes[at + 5] << 8) | (bytes[at + 6] << 16) | (bytes[at + 7] << 24);
    if (tag === 'data') return new Float32Array(bytes.slice(at + 8, at + 8 + size).buffer);
    at += 8 + size + (size & 1);
  }
  throw new Error('no data chunk');
}
const options = (song) => {
  const s = core.soundOf(song);
  return { clock: s.clock, rate: s.rate, chipType: s.chipType[0], stereo: s.stereo, stereoWidth: s.stereoWidth };
};

describe('the sequencer says who holds each channel (FMT-027)', () => {
  it('a block played from its parts gives the planner\'s lanes frame by frame; a block of cells gives none', () => {
    const song = shortSong('neon-drive');
    const heard = core.sequenceSong(song);
    expect(heard.lanes.length).toBe(heard.frames.length);
    const planned = App.allocator.plan(core.blockPlan(song, song.positions[0], core.songPace(song)));
    expect(heard.lanes.slice(0, planned.lanes.length)).toEqual(planned.lanes);
    const cells = core.sequenceSong(cellSong());
    expect(cells.lanes.every((l) => l === null)).toBe(true);
  });
});

describe('a stem for each chip channel', () => {
  it('three stems, A, B and C: each the song with the other two channels at level 0', () => {
    const song = shortSong('neon-drive');
    const heard = core.sequenceSong(song);
    const r = formats.stemFrames(heard, 'channel');
    expect(r.ok).toBe(true);
    expect(r.stems.map((s) => s.id)).toEqual(['a', 'b', 'c']);
    r.stems.forEach((s, c) => {
      s.chips[0].forEach((x, f) => {
        const a = heard.frames[f];
        for (let k = 0; k < 14; k++) {
          if (k >= 8 && k <= 10 && k - 8 !== c) expect(x[k]).toBe(0);
          else expect(x[k], `stem ${s.id} register ${k} at ${f}`).toBe(a[k]);
        }
      });
    });
  });

  it('the three add up to the whole WAV, sample for sample (floats)', () => {
    const song = shortSong('cold-city');
    const heard = core.sequenceSong(song);
    const o = Object.assign(options(song), { bits: 'float' });
    const whole = samples(formats.exportWAVChips(heard.chips, o).bytes);
    const r = formats.exportStems(heard, Object.assign({ by: 'channel' }, o));
    expect(r.ok).toBe(true);
    const parts = r.stems.map((s) => samples(s.bytes));
    let most = 0;
    for (let i = 0; i < whole.length; i++) most = Math.max(most, Math.abs(parts[0][i] + parts[1][i] + parts[2][i] - whole[i]));
    console.log(`NOTE: Stems by channel against the whole WAV, largest difference: ${most.toExponential(2)}`);
    expect(most < 1e-5).toBe(true);
  });

  it('a song heard on channel A only: its A stem is the whole WAV, byte for byte (the same engine)', () => {
    const song = cellSong();
    const heard = core.sequenceSong(song);
    const o = Object.assign(options(song), { bits: 16 });
    const whole = formats.exportWAVChips(heard.chips, o).bytes;
    const r = formats.exportStems(heard, Object.assign({ by: 'channel' }, o));
    expect(Array.from(r.stems[0].bytes)).toEqual(Array.from(whole));
  });
});

describe('a stem for each part', () => {
  it('Tune, Chords, Bass and Drums, those heard, in that order; each keeps only the channels the planner gave it', () => {
    const song = shortSong('neon-drive');
    const heard = core.sequenceSong(song);
    const r = formats.stemFrames(heard, 'part');
    expect(r.ok).toBe(true);
    expect(r.stems.map((s) => s.id)).toEqual(['tune', 'chords', 'bass', 'drums']);
    let shared = 0;
    for (const s of r.stems) {
      s.chips[0].forEach((x, f) => {
        const a = heard.frames[f];
        for (let c = 0; c < 3; c++) {
          const who = (heard.lanes[f][c] || '').split('+').map((p) => (p === 'echo' ? 'tune' : p)).filter(Boolean);
          if (who.indexOf(s.id) === -1) { expect(sounding(x, c), `${s.id} channel ${c} at ${f}`).toBe(false); continue; }
          if (who.length === 1) {
            expect([x[2 * c], x[2 * c + 1], x[8 + c], toneOn(x, c), noiseOn(x, c)]).toEqual([a[2 * c], a[2 * c + 1], a[8 + c], toneOn(a, c), noiseOn(a, c)]);
            continue;
          }
          shared++;
          // Shared: the Drums keep the noise, the other part the tone.
          if (s.id === 'drums') expect(toneOn(x, c)).toBe(false);
          else if (!(a[8 + c] & ENV)) expect(noiseOn(x, c)).toBe(false);
        }
      });
    }
    console.log(`NOTE: Stems by part, Neon drive block: ${shared} channel-frames shared by two parts`);
    // The noise, the buzz and the shared registers are the song's own.
    for (const s of r.stems) s.chips[0].forEach((x, f) => { for (const k of [6, 11, 12, 13]) expect(x[k]).toBe(heard.frames[f][k]); });
  });

  it('the Echo is the Tune\'s, and a Thicken layer its own part\'s', () => {
    // Neon drive's Bass is marked (songs.md 18); its layer is in later blocks.
    const song = App.ui.startModel.buildSong(exampleOf('neon-drive'));
    const heard = core.sequenceSong(song);
    const layered = heard.lanes.some((l) => l && l.filter((p) => p === 'bass').length > 1);
    const r = formats.stemFrames(heard, 'part');
    const bass = r.stems.find((s) => s.id === 'bass');
    let both = 0;
    bass.chips[0].forEach((x) => { let n = 0; for (let c = 0; c < 3; c++) if (sounding(x, c)) n++; if (n > 1) both++; });
    expect(layered).toBe(true);
    expect(both > 0).toBe(true);
  });

  it('a channel two parts share: the Drums keep the noise and the other part the tone; a buzz and the tone under it go to the part of the buzz', () => {
    // Frame 0: channel C has the Bass's tone and the Drums' hiss at level 12.
    // Frame 1: channel B has the Chords' tone under the Bass's buzz.
    const f0 = Uint8Array.from([0, 0, 0, 0, 200, 0, 5, 0b011011, 0, 0, 12, 0, 0, 0xFF]);
    const f1 = Uint8Array.from([0, 0, 100, 0, 0, 0, 5, 0b111101, 0, ENV, 0, 40, 0, 8]);
    const heard = { chips: [[f0, f1]], frames: [f0, f1], lanes: [[null, null, 'bass+drums'], [null, 'chords+bass', null]] };
    const r = formats.stemFrames(heard, 'part');
    const of = (id) => r.stems.find((x) => x.id === id).chips[0];
    // The Chords are heard only under the buzz here, so they have no stem.
    expect(r.stems.map((x) => x.id)).toEqual(['bass', 'drums']);
    expect([toneOn(of('bass')[0], 2), noiseOn(of('bass')[0], 2), of('bass')[0][10]]).toEqual([true, false, 12]);
    expect([toneOn(of('drums')[0], 2), noiseOn(of('drums')[0], 2), of('drums')[0][10]]).toEqual([false, true, 12]);
    expect(of('bass')[1][9]).toBe(ENV);
    expect(toneOn(of('bass')[1], 1)).toBe(true);
    expect(sounding(of('drums')[1], 1)).toBe(false);
  });

  it('a song with blocks of cells that sound has no parts to split: refused with a reason', () => {
    const r = formats.stemFrames(core.sequenceSong(cellSong()), 'part');
    expect(r).toEqual({ ok: false, id: 'stems.no-parts' });
  });

  it('the stems of the demo song: four WAVs, and what they add up to against the whole WAV is printed', () => {
    const song = App.ui.startModel.buildSong(exampleOf('demo'));
    const heard = core.sequenceSong(song);
    const o = Object.assign(options(song), { bits: 'float' });
    const t0 = Date.now();
    const whole = samples(formats.exportWAVChips(heard.chips, o).bytes);
    const t1 = Date.now();
    const r = formats.exportStems(heard, Object.assign({ by: 'part' }, o));
    const t2 = Date.now();
    expect(r.stems.map((s) => s.id)).toEqual(['tune', 'chords', 'bass', 'drums']);
    const parts = r.stems.map((s) => samples(s.bytes));
    let off = 0;
    for (let i = 0; i < whole.length; i++) if (Math.abs(parts.reduce((a, p) => a + p[i], 0) - whole[i]) > 1e-4) off++;
    console.log(`NOTE: Stems by part, the demo (${(heard.frames.length / core.soundOf(song).rate).toFixed(1)} s): whole WAV ${t1 - t0} ms, four stems ${t2 - t1} ms; samples where the four do not add up to the whole (shared channels): ${(100 * off / whole.length).toFixed(1)}%`);
    expect(parts.every((p) => p.length === whole.length)).toBe(true);
  });
});

// ---- made in render threads (src/engine/threads.js) ----
// Each stem is written in a thread of its own, side by side: the same files
// as the page makes, byte for byte.
describe('stems made in render threads', () => {
  const { fakeWindow } = require('../../helpers/fake-threads.js');

  it('by part and by channel: the page\'s files, byte for byte, the stems side by side', async () => {
    const song = shortSong('demo');
    const heard = core.sequenceSong(song);
    for (const by of ['part', 'channel']) {
      for (const extra of [{}, { bits: 24, loopFrame: 0, loops: 1, fadeSeconds: 0.5 }]) {
        const o = Object.assign({ by }, options(song), extra);
        const f = fakeWindow({ cpus: 8 });
        const got = await formats.exportStemsInThreads(heard, o, { window: f.window });
        const page = formats.exportStems(heard, o);
        expect(got, by).toEqual(page);
        expect(f.started.length, by).toBe(Math.min(7, page.stems.length));
      }
    }
  });

  it('where no thread will start the page makes them; a song with no parts is refused as before', async () => {
    const song = shortSong('demo');
    const heard = core.sequenceSong(song);
    const o = Object.assign({ by: 'part' }, options(song));
    const f = fakeWindow({ refuse: ['blob', 'data'] });
    expect(await formats.exportStemsInThreads(heard, o, { window: f.window })).toEqual(formats.exportStems(heard, o));
    const cells = core.sequenceSong(cellSong());
    const g = fakeWindow({ cpus: 4 });
    expect(await formats.exportStemsInThreads(cells, Object.assign({ by: 'part' }, options(cellSong())), { window: g.window })).toEqual({ ok: false, id: 'stems.no-parts' });
    expect(g.started.length).toBe(0);
  });
});
