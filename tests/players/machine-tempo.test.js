// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-020, ENG-011, ENG-012, EXP-012, FMT-003. Every song keeps its
// tempo on every machine, songs set by plain speeds included: moved to a
// machine with another frame rate, each plain speed becomes the tempo it
// played where it was set and is fitted by the true-tempo rule there, as a
// song with a tempo is; the same run in playback, WAV and every export.
// And the compact form holds every song it can hold exactly, so the demo
// song and the starters are offered as .xay on both machines: an envelope
// start between two of the song's rows starts a row of the song of cells,
// and a noise period set while no channel has noise is written as the base
// noise period on its row.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const { xayFrames } = require('../helpers/player-runs.js');
const { appFrames } = require('../helpers/golden-songs.js');

const App = load('src/ui/export-model.js');
for (const f of ['src/presets/sound-library.js', 'src/presets/part-sounds.js', 'src/ui/simple-model.js', 'src/ui/roll-model.js',
  'src/ui/write-tools-model.js', 'src/ui/drum-model.js', 'src/ui/chord-model.js', 'src/ui/sounds-model.js', 'src/presets/beats.js',
  'src/presets/chord-sets.js', 'src/presets/styles.js', 'src/presets/songs.js', 'src/ui/start-model.js', 'src/formats/game.js',
  'src/formats/compact-fit.js', 'src/conversion/index.js', 'src/ui/convert-model.js']) load(f);
const model = App.ui.exportModel;
const F = App.formats;
const core = App.core;
const MACHINES = ['ZX128', 'PENTAGON'];

const SONGS = {
  'the demo song': () => App.ui.startModel.buildSong(App.presets.songs.demo),
  // 'the Rock band starter' (buildStarter('rockBand')) was used by no test; taken out with the style (the ten-styles ruling, 11 December 2026).
  // The Little orchestra starter as it was built before the re-voice, saved
  // as a project file: its buzz period jumps further than the lines free of
  // hiss can carry, which the buzz slide test needs.
  'the Little orchestra starter': () => {
    const text = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'fixtures', 'revoice', 'little-orchestra-before.json'), 'utf8');
    const read = core.readProject(text);
    if (!read.ok) throw new Error(read.error);
    return read.song;
  }
};

function same(actual, expected, what) {
  if (actual.length < expected.length) throw new Error(`${what}: ${actual.length} frames, the app ${expected.length}`);
  for (let i = 0; i < expected.length; i++) {
    for (let r = 0; r < 14; r++) if (actual[i][r] !== expected[i][r]) throw new Error(`${what} frame ${i} reg ${r}: got ${actual[i][r]}, the app ${expected[i][r]}`);
  }
}
// The frames each position takes, in the order played once through.
function positionFrames(played) {
  const out = [];
  played.rows.forEach((row, i) => {
    const end = i + 1 < played.rows.length ? played.rows[i + 1].frame : played.frames.length;
    if (!out.length || row.position !== out[out.length - 1].position || row.row === 0) out.push({ position: row.position, frames: 0 });
    out[out.length - 1].frames += end - row.frame;
  });
  require('../helpers/song-held.js').held(global.App.core, out);
  return out;
}

describe('every song keeps its tempo on every machine, songs set by speed included (EDT-020, ENG-012)', () => {
  it('a song of plain speeds moved to the Pentagon: each speed becomes the 128K tempo, fitted by the true-tempo rule', () => {
    const song = core.createSong({ title: 'Speeds', rows: 16, speed: 6 });
    song.samples = [{ name: '', loop: 0, frames: [{ tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 }] }]; global.App.core.storeInstruments(song);
    song.patterns[0].channels['1A'][0] = { note: 60, sample: 0 };
    song.patterns[0].channels['1A'][8] = { note: 64, sample: 0, effects: [{ type: 'speed', frames: 4 }] };
    const p = core.onMachine(song, 'PENTAGON');
    expect(p).not.toBe(song);
    expect(song.target.machine).toBe('ZX128');
    expect(song.bpm).toBe(undefined);
    expect(p.target.machine).toBe('PENTAGON');
    expect(p.target.clock).toBe(core.CLOCKS.PENTAGON);
    const rate = core.frameRate('ZX128');
    expect(p.bpm).toBe(rate * 60 / (6 * 4));
    expect(p.patterns[0].channels['1A'][8].effects[0].bpm).toBe(rate * 60 / (4 * 4));
    expect(core.validateSong(p).ok).toBe(true);
    // The run each speed plays there is the true-tempo rule's.
    expect(core.songPace(p).speeds).toEqual(core.speedPattern(6 * core.frameRate('PENTAGON') / rate, 16).slice());
    expect(core.effectPace(p, p.patterns[0].channels['1A'][8].effects[0]).speeds).toEqual(core.speedPattern(4 * core.frameRate('PENTAGON') / rate, 16).slice());
    // On its own machine nothing changes; back again, it plays as before.
    expect(JSON.stringify(core.onMachine(song, 'ZX128'))).toBe(JSON.stringify(song));
    const back = core.onMachine(p, 'ZX128');
    expect(core.sequenceSong(back).frames.length).toBe(core.sequenceSong(song).frames.length);
  });

  it('a song with a tempo keeps it as it is; a speed change in it becomes a tempo too', () => {
    const song = core.createSong({ title: 'Tempo', rows: 16, speed: 6 });
    song.bpm = 125;
    song.patterns[0].channels['1B'][4] = { effects: [{ type: 'speed', frames: 3 }] };
    const p = core.onMachine(song, 'PENTAGON');
    expect(p.bpm).toBe(125);
    expect(p.patterns[0].channels['1B'][4].effects[0].bpm).toBe(core.frameRate('ZX128') * 60 / (3 * 4));
  });

  it('a PT3 file is set on the Pentagon: its own speeds there, the tempo it had there on the 128K', () => {
    const fs = require('fs');
    const path = require('path');
    const read = F.importPT3(fs.readFileSync(path.join(__dirname, '..', 'golden', 'pt3', 'summer.pt3')));
    expect(read.ok).toBe(true);
    const song = read.song;
    expect(song.target.machine).toBe('PENTAGON');
    // Only its speeds are set on the Pentagon: the chip clock (and so the
    // pitch) stays the one the import has always given.
    expect(song.target.clock).toBe(core.CLOCKS.ZX128);
    expect(core.usesTempo(song)).toBe(false);
    // On the Pentagon: the file's own speeds, every frame as the file plays.
    // On the Pentagon: its own speeds, every frame as the song plays them,
    // at the Pentagon's clock, as every export for the Pentagon has had.
    const p = core.onMachine(song, 'PENTAGON');
    expect(p.target.clock).toBe(core.CLOCKS.PENTAGON);
    expect(p.speed).toBe(song.speed);
    expect(core.sequenceSong(p).frames).toEqual(core.sequenceSong(song).frames);
    expect(model.songFor(song, 'PENTAGON').speed).toBe(song.speed);
    expect(model.songFor(song, 'PENTAGON').target.clock).toBe(core.CLOCKS.PENTAGON);
    // On the 128K: each speed the tempo it played on the Pentagon, fitted there.
    const z = core.onMachine(song, 'ZX128');
    expect(z.target.machine).toBe('ZX128');
    expect(z.target.clock).toBe(core.CLOCKS.ZX128);
    expect(z.bpm).toBe(core.frameRate('PENTAGON') * 60 / (song.speed * core.small.rowsPerBeat(song)));
    const a = core.sequenceSong(song);
    const b = core.sequenceSong(z);
    const secondsA = a.frames.length / core.rateOf(song);
    const secondsB = b.frames.length / core.rateOf(z);
    expect(Math.abs(secondsB - secondsA) / secondsA).toBeLessThanOrEqual(core.TEMPO_ERROR_WIDE);
    // PT3 written for the Pentagon: the file's own speeds back.
    const out = F.exportPT3(song);
    expect(out.ok).toBe(true);
    const again = F.importPT3(out.bytes).song;
    expect(core.sequenceSong(again).frames.length).toBe(a.frames.length);
  });

  it('the demo song on the Pentagon: each speed played by the true-tempo rule run, the whole song within its limits of its time on the 128K', () => {
    const song = SONGS['the demo song']();
    expect(core.usesTempo(song)).toBe(false);
    const p = model.songFor(song, 'PENTAGON');
    const a = core.sequenceSong(song);
    const b = core.sequenceSong(p);
    const ratio = core.frameRate('PENTAGON') / core.frameRate('ZX128');
    const blocksA = positionFrames(a);
    const blocksB = positionFrames(b);
    expect(blocksB.length).toBe(blocksA.length);
    let worst = 0;
    blocksA.forEach((x, i) => {
      const want = x.frames * ratio;
      worst = Math.max(worst, Math.abs(blocksB[i].frames - want) / want);
    });
    // Each plain speed of the demo (8, 7, 6, 5 and 4 frames a step) plays
    // the run the rule gives for its 128K tempo there: the shortest run
    // dividing the blocks within 0.1%, else 0.25%, else the closest.
    for (const speed of [8, 7, 6, 5, 4]) {
      const fx = p.patterns.flatMap((q) => q.channels['1A']).find((c) => c && c.effects && c.effects[0].type === 'speed' && Math.abs(c.effects[0].bpm - core.frameRate('ZX128') * 60 / (speed * 4)) < 1e-9);
      const bpm = speed === 8 ? p.bpm : fx.effects[0].bpm;
      expect(bpm).toBe(core.frameRate('ZX128') * 60 / (speed * 4));
      const run = core.tempoSpeeds(p, bpm);
      expect(run.slice()).toEqual(core.speedPattern(speed * ratio, core.blockLength(p)).slice());
    }
    const secondsA = a.frames.length / core.rateOf(song);
    const secondsB = b.frames.length / core.rateOf(p);
    console.log(`NOTE: the demo song, 128K ${a.frames.length} frames (${secondsA.toFixed(3)} s), Pentagon ${b.frames.length} frames (${secondsB.toFixed(3)} s); worst block ${(100 * worst).toFixed(3)}%`);
    expect(Math.abs(secondsB - secondsA) / secondsA).toBeLessThanOrEqual(core.TEMPO_ERROR_WIDE);
    expect(b.loopFrame).not.toBe(a.loopFrame);
  });

  it('the demo song on the Pentagon: the same run in playback, the chip switch, WAV, .xay, the compact .tap, .asm and PT3', () => {
    const song = SONGS['the demo song']();
    const p = model.songFor(song, 'PENTAGON');
    const want = core.sequenceSong(p);
    // Made for and the Chip tab move the song the same way.
    const switched = App.ui.convertModel.chipResult(song, { chip: 'AY', machine: 'PENTAGON', retune: true }).song;
    expect(core.sequenceSong(switched).frames.length).toBe(want.frames.length);
    expect(core.sequenceSong(switched).rows.map((r) => r.frame)).toEqual(want.rows.map((r) => r.frame));
    const choice = (files) => model.cleanChoice({ target: 'PENTAGON', files, own: true });
    // WAV: the frames at the Pentagon's rate.
    const wav = model.makeFiles(song, choice(['wav']), { untitled: 'Demo' });
    expect(wav.errors).toEqual([]);
    const bytes = wav.files[0].bytes;
    const chunks = {};
    for (let at = 12; at + 8 <= bytes.length;) {
      const tag = String.fromCharCode(...bytes.slice(at, at + 4));
      const n = bytes[at + 4] + bytes[at + 5] * 256 + bytes[at + 6] * 65536 + bytes[at + 7] * 16777216;
      chunks[tag] = { at: at + 8, size: n };
      at += 8 + n + (n & 1);
    }
    const fmt = chunks['fmt '].at;
    const size = chunks.data.size;
    const frameBytes = bytes[fmt + 12] | (bytes[fmt + 13] << 8);
    const sampleRate = bytes[fmt + 4] | (bytes[fmt + 5] << 8) | (bytes[fmt + 6] << 16);
    // Against the WAV on the 128K: shorter by the song's time, within the rule's limits.
    const wav128 = model.makeFiles(song, model.cleanChoice({ target: 'ZX128', files: ['wav'], own: true }), { untitled: 'Demo' }).files[0].bytes;
    const at128 = Buffer.from(wav128).indexOf('data', 12);
    const size128 = wav128[at128 + 4] + wav128[at128 + 5] * 256 + wav128[at128 + 6] * 65536 + wav128[at128 + 7] * 16777216;
    const a = core.sequenceSong(song);
    const timeRatio = (want.frames.length / core.rateOf(p)) / (a.frames.length / core.rateOf(song));
    expect(sampleRate).toBeGreaterThan(0);
    expect(Math.abs((size / frameBytes) / (size128 / frameBytes) - timeRatio)).toBeLessThanOrEqual(core.TEMPO_ERROR_WIDE);
    expect(Math.abs(timeRatio - 1)).toBeLessThanOrEqual(core.TEMPO_ERROR_WIDE);
    // .xay and the compact form: every register of every frame.
    const x = F.exportXay(song, { target: 'PENTAGON' });
    expect(x.ok).toBe(true);
    const back = F.readXay(x.bytes);
    same(F.playCompact(back.data, appFrames(p).length, null, null, back.layout), appFrames(p), '.xay');
    const built = F.buildCompact(song, { target: 'PENTAGON' });
    expect(built.ok).toBe(true);
    same(built.frames, appFrames(p), 'compact form');
    const sp = F.buildSpectrum(song, { target: 'PENTAGON' });
    expect(sp.ok).toBe(true);
    // PT3: the rows' lengths as the app plays them.
    const pt3 = F.exportPT3(p);
    if (pt3.ok) {
      const read = F.importPT3(pt3.bytes);
      expect(read.ok).toBe(true);
      read.song.target.machine = 'PENTAGON';
      read.song.target.clock = core.CLOCKS.PENTAGON;
      expect(core.sequenceSong(read.song).frames.length).toBe(want.frames.length);
    }
  });
});

describe('the compact form holds every song it can hold exactly: .xay offered (EXP-012)', () => {
  // Every song the app ships, on both machines: the demo, the lesson's song
  // and every example, as the app builds it (EXP-012; the re-voice keeps
  // them exact).
  const shipped = [App.presets.songs.demo, App.presets.songs.lesson].concat(App.presets.songs.examples);
  for (const def of shipped) {
    for (const machine of MACHINES) {
      it(`the ${def.id} song, on the ${machine}: .xay made and plays every frame as the app`, () => {
        const song = App.ui.startModel.buildSong(def);
        const made = model.makeFiles(song, model.cleanChoice({ target: machine, files: ['xay'], own: true }), { untitled: 'Song' });
        expect(made.errors).toEqual([]);
        const want = appFrames(model.songFor(song, machine));
        // The .xay 2.0 plays its song data on the one complete player (FMT-042).
        same(xayFrames(made.files[0].bytes, machine, want.length).frames, want, `.xay on the ${machine}`);
      });
    }
  }

  // Every starter, on both machines (D0k, 4 December 2026, EXP-012):
  // .xay made and every frame played as the app. A buzz period moved
  // further than the lines free of hiss can carry (Little orchestra set it
  // back by 63 at each block's start while nothing used it, with two such
  // channels: 32 at most) is held by the buzz slide.
  for (const style of App.presets.styles.list) {
    for (const machine of MACHINES) {
      it(`the ${style.id} starter, on the ${machine}: .xay made and plays every frame as the app`, () => {
        const song = App.ui.startModel.buildStarter(style.id);
        const made = model.makeFiles(song, model.cleanChoice({ target: machine, files: ['xay'], own: true }), { untitled: 'Song' });
        expect(made.errors).toEqual([]);
        const want = appFrames(model.songFor(song, machine));
        // The .xay 2.0 plays its song data on the one complete player (FMT-042).
        same(xayFrames(made.files[0].bytes, machine, want.length).frames, want, `.xay on the ${machine}`);
      });
    }
  }

  // Little orchestra as it was built before the re-voice (a project file
  // saved then, tests/fixtures/revoice): the buzz period drops from 63 to
  // 0 at the start of each block while nothing uses the buzz, further than
  // its two lines free of hiss can carry. The song of cells reads the buzz
  // slide there, and the .xay plays every frame as the app.
  for (const machine of MACHINES) {
    it(`the Little orchestra starter as saved before the re-voice, its buzz period set back, on the ${machine}: held by the buzz slide`, () => {
      const song = model.songFor(SONGS['the Little orchestra starter'](), machine);
      const frames = core.sequenceSong(song).frames;
      const env = (r) => r[11] | (r[12] << 8);
      const uses = (r) => [0, 1, 2].some((c) => (r[8 + c] & 0x10) !== 0);
      let jump = 0;
      for (let f = 1; f < frames.length; f++) if (!uses(frames[f]) && frames[f][13] === 0xff) jump = Math.max(jump, Math.abs(env(frames[f]) - env(frames[f - 1])));
      expect(jump > 32).toBe(true);
      const fit = F.fitCompactSong(song);
      expect(fit.ok).toBe(true);
      const slides = [];
      fit.song.patterns.forEach((p) => p.channels['1C'].forEach((cell) => (cell && cell.effects || []).forEach((e) => { if (e.type === 'envelopeSlide') slides.push(e); })));
      expect(slides.some((e) => e.delay === 1 && e.step !== 0)).toBe(true);
      const x = F.exportXay(song, { target: machine });
      expect(x.ok).toBe(true);
      const back = F.readXay(x.bytes);
      const want = appFrames(song);
      same(F.playCompact(back.data, want.length, null, null, back.layout), want, `.xay on the ${machine}`);
    });
  }

  it('a noise period changed at a row while no channel has noise: written as the base noise period on that row', () => {
    const frames = [];
    for (let f = 0; f < 24; f++) {
      const noisy = f < 12;
      frames.push([0x40, 0x01, 0, 0, 0, 0, noisy ? 6 : 0, noisy ? 0x36 : 0x3e, 12, 0, 0, 0, 0, 0xff]);
    }
    const r = F.fitCompactFrames(frames, { rowFrames: 6 });
    expect(r.ok).toBe(true);
    same(core.sequenceSong(r.song).frames, frames, 'song of cells');
    same(F.buildCompact(r.song, { target: 'ZX128' }).frames, frames, 'compact form');
  });

  // A song looping from a frame with no hiss whose hiss falls only between
  // rows (a drum's second frame, as Ode to Joy's with a lead free of hiss):
  // the player carries the last noise offset round the loop, so the loop's
  // first frame would play the period the song's end left. A row started on
  // the last hiss frame takes the base that leaves the offset the loop
  // started with, and the loop plays as the first time.
  it('a loop from a frame with no hiss, the hiss only between rows: a row started on the last hiss, and the loop plays exactly', () => {
    const frames = [];
    for (let f = 0; f < 48; f++) {
      const noisy = f % 12 === 1;
      frames.push([0x40, 0x01, 0, 0, 0, 0, f === 0 ? 0 : 10, noisy ? 0x36 : 0x3e, 12, 0, 0, 0, 0, 0xff]);
    }
    const r = F.fitCompactFrames(frames, { rowFrames: 6, loopFrame: 0 });
    expect(r.ok).toBe(true);
    const played = core.sequenceSong(r.song);
    same(played.frames, frames, 'song of cells');
    const round = played.frames.slice(played.loopFrame);
    same(round.length ? round : played.frames, frames, 'song of cells round the loop');
    same(F.buildCompact(r.song, { target: 'ZX128' }).frames, frames, 'compact form');
  });

  it('an envelope start between two rows: the song of cells starts a row there, and plays exactly', () => {
    const frames = [];
    for (let f = 0; f < 24; f++) frames.push([0x40, 0x01, 0, 0, 0, 0, 0, 0x3e, f < 9 ? 12 : 0x10, 0, 0, f < 9 ? 0 : 0x20, 0, f === 9 ? 8 : 0xff]);
    const r = F.fitCompactFrames(frames, { rowFrames: 6 });
    expect(r.ok).toBe(true);
    same(core.sequenceSong(r.song).frames, frames, 'song of cells');
    same(F.buildCompact(r.song, { target: 'ZX128' }).frames, frames, 'compact form');
  });

  it('where the compact form truly cannot hold a song, the ready check names what stops it', () => {
    // The noise period changed in the middle of a row while no channel has noise.
    const frames = [];
    for (let f = 0; f < 24; f++) frames.push([0x40, 0x01, 0, 0, 0, 0, f < 15 ? 6 : 0, f < 12 ? 0x36 : 0x3e, 12, 0, 0, 0, 0, 0xff]);
    const r = F.fitCompactFrames(frames, { rowFrames: 6 });
    expect(r.ok).toBe(false);
    expect(r.reasonId).toBe('differs-at');
    expect(r.reasonValues.what).toBe('noise');
    expect(r.reasonValues.frame).toBe(15);
    const words = model.reasonWords('differs-at', { what: 'noise', frame: 15, rate: 50 }, null);
    expect(words.indexOf('placeholder.')).toBe(-1);
    expect(words).toBe(App.ui.t('export.reason.differs-at', { what: App.ui.t('export.reason.what.noise'), time: '0:00.30' }));
  });
});
