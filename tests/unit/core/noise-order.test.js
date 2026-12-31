// SPDX-License-Identifier: GPL-3.0-or-later
// The song's noise order: which channel's noise period the chip is left
// with in a frame where more than one channel plays noise. The channels
// set it in the order named and the last wins; with no order (the
// default) A, B, C, so C's wins, as every song has played until now. An
// SQT import names C, B, A (the SQ-Tracker player's), so A's wins. The
// compact form plays the order (compact-player-spec.md section 20; the Z80
// player in tests/players/noise-order.test.js); PT3's cells take a song
// only where its order changes nothing, otherwise the PT3 fitter, which
// follows the frames.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/formats/pt3.js');
for (const f of ['src/formats/pt3-fit.js', 'src/formats/stream.js', 'src/players/index.js', 'src/players/stream-bin.js', 'src/players/compact-bin.js',
  'src/players/compact-lite-bin.js', 'src/formats/compact.js', 'src/formats/spectrum.js']) load(f);
const core = App.core;
const formats = App.formats;
const { songWith, sound } = require('../../helpers/compact-songs.js');

// Two hiss sounds with their own noise periods, 5 and 9.
const hiss = (n) => sound([{ tone: false, noise: true, noiseOffset: n }]);
function clash(order, cells) {
  const song = songWith(core, cells || { A: { 0: { note: 48, sample: 1 } }, C: { 0: { note: 48, sample: 2 } } }, { samples: [hiss(5), hiss(9)] });
  if (order !== undefined) song.noiseOrder = order;
  return song;
}
const noiseOf = (song) => core.sequenceSong(song).frames.map((r) => r[6]);

// Every Spectrum export plays the one complete player (EXP-044).
load('src/formats/mixed.js');

describe('the song\'s noise order', () => {
  it('is optional, and when given is one of the six orders of A, B and C', () => {
    for (const o of ['ABC', 'ACB', 'BAC', 'BCA', 'CAB', 'CBA']) expect(core.validateSong(clash(o)).ok, o).toBe(true);
    for (const o of ['AB', 'ABD', 'AAB', 'abc', 5, null]) {
      const r = core.validateSong(clash(o));
      expect(r.ok, String(o)).toBe(false);
      expect(r.errors[0]).toMatch(/^noiseOrder/);
    }
  });

  it('with none, C\'s noise wins where A and C play noise together, as before', () => {
    expect(noiseOf(clash()).every((v) => v === 9)).toBe(true);
    expect(noiseOf(clash('ABC'))).toEqual(noiseOf(clash()));
  });

  it('C, B, A: A\'s noise wins; the rest of every frame is unchanged', () => {
    const a = core.sequenceSong(clash()).frames;
    const b = core.sequenceSong(clash('CBA')).frames;
    expect(b.every((r) => r[6] === 5)).toBe(true);
    a.forEach((r, i) => { for (let k = 0; k < 14; k++) if (k !== 6) expect(b[i][k]).toBe(r[k]); });
  });

  it('decides between the channels playing noise in that frame only: one alone sets it whatever the order', () => {
    const cells = { A: { 0: { note: 48, sample: 1 }, 4: { note: 'off' } }, C: { 0: { note: 48, sample: 2 } } };
    const n = noiseOf(clash('CBA', cells));
    const speed = 3;
    expect(n.slice(0, 4 * speed).every((v) => v === 5)).toBe(true);
    expect(n.slice(4 * speed).every((v) => v === 9)).toBe(true);
    // All three playing noise: the last channel named wins.
    const three = { A: { 0: { note: 48, sample: 1 } }, B: { 0: { note: 48, sample: 3 } }, C: { 0: { note: 48, sample: 2 } } };
    const song = songWith(core, three, { samples: [hiss(5), hiss(9), hiss(13)] });
    song.noiseOrder = 'ACB';
    expect(noiseOf(song).every((v) => v === 13)).toBe(true);
    song.noiseOrder = 'BAC';
    expect(noiseOf(song).every((v) => v === 9)).toBe(true);
    song.noiseOrder = 'BCA';
    expect(noiseOf(song).every((v) => v === 5)).toBe(true);
  });

  it('noiseOrderMatters: only where the order changes a frame', () => {
    expect(core.noiseOrderMatters(clash())).toBe(false);
    expect(core.noiseOrderMatters(clash('ABC'))).toBe(false);
    expect(core.noiseOrderMatters(clash('CBA'))).toBe(true);
    const alone = clash('CBA', { A: { 0: { note: 48, sample: 1 } }, C: { 0: { note: 48, sample: 0 } } });
    expect(core.noiseOrderMatters(alone)).toBe(false);
  });

  it('is kept in the project file, which is then written in layout 8; a song without one is written as before', () => {
    const song = clash('CBA');
    const text = core.writeProject(song).text;
    const back = core.readProject(text);
    expect(back.ok).toBe(true);
    expect(back.song.noiseOrder).toBe('CBA');
    expect(noiseOf(back.song)).toEqual(noiseOf(song));
    expect(JSON.parse(text).version).toBe(core.PROJECT_VERSION);
    expect(JSON.parse(core.writeProject(clash()).text).version).toBe(core.PROJECT_VERSION);
  });
});

describe('the exports with a noise order', () => {
  it('the compact form takes a song whose order changes nothing as before, and one where it does with the order written (section 20), playing every frame as the app', () => {
    const quiet = clash('CBA', { A: { 0: { note: 48, sample: 1 } }, C: { 0: { note: 48, sample: 0 } } });
    const q = formats.buildCompact(quiet, { target: 'ZX128' });
    expect(q.ok).toBe(true);
    expect(q.report.noiseOrder).toBe(false);
    const song = clash('CBA');
    const c = formats.buildCompact(song, { target: 'ZX128' });
    expect(c.ok).toBe(true);
    expect(c.report.noiseOrder).toBe(true);
    const want = core.sequenceSong(song).frames;
    want.forEach((f, i) => { for (let k = 0; k < 14; k++) expect(c.frames[i][k], 'frame ' + i + ' reg ' + k).toBe(f[k]); });
    expect(formats.buildCompact(clash(), { target: 'ZX128' }).report.noiseOrder).toBe(false);
    // The .tap picks the smaller form, as for the song without an order:
    // the compact form is no longer refused.
    const s = formats.buildSpectrum(song, { target: 'ZX128' });
    const plain = formats.buildSpectrum(clash(), { target: 'ZX128' });
    expect(s.compactReasonId).toBe(plain.compactReasonId);
    expect(s.form).toBe(plain.form);
    expect(s.why).toBe(plain.why);
  });

  it('PT3: the cells are not written as they are where the order changes a frame; the file written plays every frame or says how near it is', () => {
    const plain = formats.exportPT3(clash());
    expect(plain.ok).toBe(true);
    expect(plain.report.path).toBe('cells');
    const song = clash('CBA');
    const r = formats.exportPT3(song);
    expect(r.report && r.report.path).not.toBe('cells');
    if (r.ok && !(r.report && r.report.nearest)) {
      const back = formats.importPT3(r.bytes);
      expect(noiseOf(back.song)).toEqual(noiseOf(song));
    }
  });
});
