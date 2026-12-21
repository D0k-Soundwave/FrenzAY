// SPDX-License-Identifier: GPL-3.0-or-later
// A song made ready for a 128K or Pentagon: the player and the data, the
// smaller form kept (docs/specs/compact-player-spec.md v1.2, section 11).
// REQ: EXP-001, EXP-004, EXP-008, FMT-003, ENG-010, ENG-011.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { readdirSync } = require('node:fs');
const { songWith } = require('../../helpers/compact-songs.js');
const { fixture, pt3 } = require('../../helpers/golden-songs.js');

const App = load('src/formats/pt3.js');
load('src/formats/stream.js');
load('src/formats/compact.js');
load('src/players/index.js');
load('src/players/stream-bin.js');
load('src/players/compact-bin.js');
load('src/players/compact-lite-bin.js');
load('src/formats/spectrum.js');
const { buildSpectrum } = App.formats;
const core = App.core;

const PT3 = readdirSync('tests/golden/pt3').filter((f) => f.endsWith('.pt3')).sort();

describe('the full or the lite compact player (section 10.4)', () => {
  // The file held the prebuilt lite or full player. Since M5.9 (EXP-011)
  // it holds that player trimmed to the song (playerBuild), never larger;
  // player and playerKey still name the one it is trimmed from.
  it('a song using none of #E1 to #E5 gets the lite player, and its size counts the lite player', () => {
    const r = buildSpectrum(pt3('moonlight.pt3'), { target: 'ZX128' });
    expect(r.form).toBe('compact');
    expect(r.player).toBe('lite');
    expect(r.playerKey).toBe('compactLite');
    const lite = r.playerBuild;
    // Since M5.11 the player may carry XAY 1.5 parts where the whole, player
    // and data, comes out smaller than the prebuilt lite player and the plain data.
    const plain = App.formats.buildCompact(pt3('moonlight.pt3'), { target: 'ZX128' }).data.length;
    expect(r.bytes).toBeLessThan(App.players.compactLite.size + plain + 1);
    expect(r.bytes).toBe(lite.size + r.code.length - lite.size);
    expect(Array.from(r.code.slice(0, lite.size))).toEqual(Array.from(lite.bytes));
    expect(r.entries.play).toBe(lite.labels.play);
    expect(r.sizes.compact).toBe(r.bytes);
  });

  it('a song using any of them gets the full player', () => {
    const r = buildSpectrum(pt3('proper_summer.pt3'), { target: 'ZX128' });
    expect(r.form).toBe('compact');
    expect(r.player).toBe('full');
    expect(r.playerKey).toBe('compact');
    expect(r.playerBuild.size).toBeLessThan(App.players.compact.size + 1);
    expect(Array.from(r.code.slice(0, r.playerBuild.size))).toEqual(Array.from(r.playerBuild.bytes));
  });

  it('the stream form names no compact player', () => {
    expect(buildSpectrum(fixture('tones'), { target: 'ZX128' }).player).toBe(null);
  });
});

describe('the smaller form is kept (section 11, point 8)', () => {
  it('a real PT3 song is far smaller in the compact form', () => {
    const r = buildSpectrum(pt3('summer.pt3'), { target: 'ZX128' });
    expect(r.ok).toBe(true);
    expect(r.form).toBe('compact');
    expect(r.why).toBe('smaller');
    expect(r.sizes.compact).toBeLessThan(r.sizes.stream);
    expect(r.bytes).toBe(r.sizes.compact);
  });

  it('a very short piece can be smaller as a stream, and then the stream is kept', () => {
    const r = buildSpectrum(fixture('envelope-bass'), { target: 'ZX128' });
    expect(r.form).toBe('stream');
    expect(r.why).toBe('smaller');
    expect(r.sizes.stream).toBeLessThan(r.sizes.compact);
  });

  it('every test song, both machines: the form with the smaller whole size is kept', () => {
    for (const s of [...['tones', 'noise-drums', 'envelope-bass', 'ornaments', 'effects'].map(fixture), ...PT3.map(pt3)]) {
      for (const target of ['ZX128', 'PENTAGON']) {
        const r = buildSpectrum(s, { target });
        expect(r.ok).toBe(true);
        expect(r.bytes).toBe(Math.min(r.sizes.compact, r.sizes.stream));
        expect(r.code.length + r.banks.reduce((n, b) => n + b.bytes.length, 0)).toBe(r.bytes);
      }
    }
  });
});

describe('the fallback (section 12)', () => {
  it('a song with extra parts is exported in the stream form, and the report says why', () => {
    const song = songWith(core, { A: { 0: { note: 60 } } });
    song.parts = [{ id: 'p1', name: 'Bass', priority: 0 }];
    const r = buildSpectrum(song, { target: 'ZX128' });
    expect(r.ok).toBe(true);
    expect(r.form).toBe('stream');
    expect(r.why).toBe('compact-cannot');
    expect(r.compactReason).toMatch(/parts/);
    expect(r.compactReasonId).toBe('parts');
    expect(r.sizes.compact).toBe(null);
  });

  it('a note below C-1 (the app\'s lowest three) cannot be held by the compact form', () => {
    const r = buildSpectrum(songWith(core, { A: { 0: { note: 22 } } }), { target: 'ZX128' });
    expect(r.form).toBe('stream');
    expect(r.compactReason).toMatch(/below C-1/);
    expect(r.compactReasonId).toBe('note-range');
  });

  it('every reason the compact form gives has an id, and its values', () => {
    const many = songWith(core, { A: { 0: { note: 60 } } });
    many.samples[0] = core.instrumentForm.withLines(many.samples[0], Array.from({ length: 65 }, () => ({ tone: true, noise: false, env: false, volume: 9, pitch: 0, noiseOffset: 0, volumeSlide: 0 })), 0);
    const m = App.formats.buildCompact(many, { target: 'ZX128' });
    expect(m.reasonId).toBe('sound-long');
    expect(m.reasonValues).toEqual({ n: 0 });
    expect(m.reason).toBe('instrument 0 is longer than 64 lines');
  });

  it('a song too long for one block below #C000 goes into memory banks', () => {
    const song = core.createSong({ rows: 64, speed: 1 });
    // Every row a different note on every channel, with a different
    // instrument line each frame: nothing for the packer to repeat.
    song.samples[0] = core.instrumentForm.withLines(song.samples[0], Array.from({ length: 64 }, (_, i) => ({ tone: true, noise: i % 3 === 0, env: false, volume: 15 - (i % 16), pitch: i * 3, noiseOffset: i % 7, volumeSlide: 0 })), 0);
    for (let p = 1; p < 60; p++) song.patterns.push(JSON.parse(JSON.stringify(song.patterns[0])));
    song.positions = Array.from({ length: 60 }, (_, i) => i);
    const { rng } = require('../../helpers/frames.js');
    const next = rng(5);
    song.patterns.forEach((pat) => App.core.positionCells(pat).forEach((list) => {
      for (let r = 0; r < 64; r++) list[r] = { note: 24 + Math.floor(next() * 90), volume: 1 + Math.floor(next() * 15), noise: Math.floor(next() * 32) };
    }));
    // The parts make the compact form impossible, so the stream is measured.
    song.parts = [{ id: 'p1', name: 'x', priority: 0 }];
    require('../../helpers/song-held.js').held(core, song);
    const r = buildSpectrum(song, { target: 'ZX128' });
    expect(r.ok).toBe(true);
    expect(r.form).toBe('stream');
    expect(r.banks.length).toBeGreaterThan(1);
    expect(r.banks.map((b) => b.bank)).toEqual([0, 1, 3, 4, 6].slice(0, r.banks.length));
  });

  it('a song needing more than the five banks is refused with export.too-long, saying what it needs', () => {
    const song = core.createSong({ rows: 64, speed: 1 });
    song.samples[0] = core.instrumentForm.withLines(song.samples[0], Array.from({ length: 64 }, (_, i) => ({ tone: true, noise: i % 3 === 0, env: false, volume: 15 - (i % 16), pitch: i * 3, noiseOffset: i % 7, volumeSlide: 0 })), 0);
    for (let p = 1; p < 250; p++) song.patterns.push(JSON.parse(JSON.stringify(song.patterns[0])));
    song.positions = Array.from({ length: 250 }, (_, i) => i);
    const { rng } = require('../../helpers/frames.js');
    const next = rng(7);
    song.patterns.forEach((pat) => App.core.positionCells(pat).forEach((list) => {
      for (let r = 0; r < 64; r++) list[r] = { note: 24 + Math.floor(next() * 90), volume: 1 + Math.floor(next() * 15), noise: Math.floor(next() * 32) };
    }));
    song.parts = [{ id: 'p1', name: 'x', priority: 0 }];
    require('../../helpers/song-held.js').held(core, song);
    const r = buildSpectrum(song, { target: 'ZX128' });
    expect(r.ok).toBe(false);
    expect(r.id).toBe('export.too-long');
    expect(r.values.max).toBe(81920);
    expect(r.values.n).toBeGreaterThan(81920);
  });
});

describe('what is reported (section 11, point 9)', () => {
  it('the size, the share of the 128K\'s 131,072 bytes, the form and why, the rate and the loop', () => {
    const r = buildSpectrum(pt3('proper_summer.pt3'), { target: 'PENTAGON' });
    expect(r.share).toBe(r.bytes / 131072);
    expect(r.rate).toBeCloseTo(48.828, 2);
    expect(r.loop.settles).toBe(false);
    expect(r.target).toBe('PENTAGON');
    expect(buildSpectrum(pt3('proper_summer.pt3'), { target: 'ZX128' }).rate).toBeCloseTo(50.021, 2);
  });

  it('refuses a machine it is not for', () => {
    const r = buildSpectrum(fixture('tones'), { target: 'NEXT' });
    expect(r.ok).toBe(false);
    expect(r.id).toBe('export.spectrum.machine');
  });
});

describe('the target machine is honoured (ENG-011, ENG-012)', () => {
  // A song in the app's own tuning takes the target's chip clock, so its
  // tone periods, and with them the data, differ between the 128K and the
  // Pentagon. A song carrying an imported note table keeps that table's
  // periods on every machine (docs/specs/pt3-spec.md section 14), so only
  // the frame rate differs, and its sizes may match.
  const tune = (song) => { const s = JSON.parse(JSON.stringify(song)); s.tuning = { kind: 'machine' }; return s; };
  const tones = (frames) => frames.map((f) => [f[0] | (f[1] << 8), f[2] | (f[3] << 8), f[4] | (f[5] << 8)]);

  it("a song in the app's tuning is played at the Pentagon's clock, whatever machine it was made for", () => {
    // A song made for the 128K (a PT3 import is set on the Pentagon, so it
    // is taken there first), and one set on the Pentagon with the 128K's
    // clock (a PT3 import as read): both play at the Pentagon's clock there.
    const song = tune(core.onMachine(pt3('moonlight.pt3'), 'ZX128'));
    expect(song.target.machine).toBe('ZX128');
    const zx = buildSpectrum(song, { target: 'ZX128' });
    const pe = buildSpectrum(song, { target: 'PENTAGON' });
    const made = core.onMachine(song, 'PENTAGON');
    expect(made.target.clock).toBe(core.CLOCKS.PENTAGON);
    expect(tones(pe.frames)).toEqual(tones(core.sequenceSong(made).frames));
    const read = tune(pt3('moonlight.pt3'));
    expect(read.target.clock).toBe(core.CLOCKS.ZX128);
    const there = JSON.parse(JSON.stringify(read));
    there.target.clock = core.CLOCKS.PENTAGON;
    expect(tones(buildSpectrum(read, { target: 'PENTAGON' }).frames)).toEqual(tones(core.sequenceSong(there).frames));
    expect(tones(pe.frames)).not.toEqual(tones(zx.frames));
    expect(pe.rate).toBeCloseTo(48.828, 2);
    if (pe.form === 'compact' && zx.form === 'compact') expect(Array.from(pe.code)).not.toEqual(Array.from(zx.code));
  });

  it('a song with an imported note table keeps its periods on both machines; only the rate differs', () => {
    const song = pt3('moonlight.pt3');
    const zx = buildSpectrum(song, { target: 'ZX128' });
    const pe = buildSpectrum(song, { target: 'PENTAGON' });
    // The song keeps its tempo on each machine (EDT-020), so the rows fall
    // on other frames (and a slide reaches other values between notes); the
    // note table goes with it unchanged, and each machine plays every frame
    // as the app does there.
    const z = core.onMachine(song, 'ZX128');
    expect(z.tuning).toEqual(song.tuning);
    expect(zx.frames).toEqual(core.sequenceSong(z).frames);
    expect(pe.frames).toEqual(core.sequenceSong(song).frames);
    expect(pe.rate).not.toBe(zx.rate);
  });
});

describe('purity (section 12)', () => {
  it('the code is the player and the song data, and nothing else', () => {
    for (const target of ['ZX128', 'PENTAGON']) {
      const s = pt3('moonlight.pt3');
      s.title = 'A title that must not appear';
      s.author = 'Someone';
      const r = buildSpectrum(s, { target });
      // The player in the file: since M5.9 the one trimmed to the song.
      const bytes = r.playerBuild.bytes;
      expect(Array.from(r.code.subarray(0, bytes.length))).toEqual(Array.from(bytes));
      // The data as chosen with XAY 1.5's items (since M5.11, formats.bestCompact).
      const data = r.form === 'compact' ? App.formats.bestCompact(s, { target }).built.data : null;
      if (data) expect(Array.from(r.code.subarray(bytes.length))).toEqual(Array.from(data));
      const text = Buffer.from(r.code).toString('latin1');
      for (const word of ['title', 'Someone', 'GPL', 'icence', 'icense', 'http', 'opyright']) expect(text).not.toContain(word);
    }
  });
});
