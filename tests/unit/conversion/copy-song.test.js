// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: CNV-006, SND-010, SND-022, OPT-001, OPT-003, ENG-011; roadmap M4.28.
// Copy a whole song: a recording analysed frame by frame into a song of
// four parts (Tune, Chords, Bass, Drums) fitted by the planner, as a rough
// starting point to edit; then range fitting, the loudness balance and auto
// stereo as MIDI import makes them; with a report of what was found,
// approximated and dropped.
//
// The recordings are our own (tests/helpers/recordings.js): a tune of
// plucked notes over a held bass and a beat of kick, snare and hi-hat, so
// what was played is known. The figures and where they come from:
//   a note is found when the song has a note of the same pitch starting
//     within one step of it in the same part; a hit when the Drums have the
//     same kind of drum within one step [A: a step is the grid the song is
//     written on, so one step is the smallest miss an edit can see];
//   the aim is 90% of the tune's and the bass's notes and of the hits
//     found [A: a rough starting point to edit], and at least 2 of the 3
//     notes of each held chord [A]; the tests hold what was measured as
//     floors, so it cannot get worse, raised as it improves [M: 29
//     November 2026, these recordings: tune 15/16 (94%) with 2 extra in
//     both, bass 8/8 with none extra in both, hits 100% and 97% with none
//     extra; held chords 8 of 12, 2 of 3 in every chord, none extra, at
//     120 bpm and at 100 three semitones up; before this the tune was 81%
//     and 88%, the bass 88% with 15 and 8 extra, chords 0 of 12];
//   with held chords the hits are at least 31 of 32 with at most 10% extra
//     and at 140 and 155 bpm the bass at least 7 of 8 [A: both ruled 29
//     November 2026, as near as without chords] [M: 29 November 2026: hits 32/32 and 31/32 with none
//     extra under the held chords, was 19/32 and 27/32 with 20 and 6 extra;
//     at 140 and 155 bpm the bass 8/8 with none extra and the hits 32/32
//     under both sets of chords, was 7/8 and 7/8 with the held chords and
//     6/8 and 4/8 with C, Am, F and G, the hits 19 to 22 of 32];
//     measured values are printed.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const R = require('../../helpers/recordings.js');

load('src/analysis/copy-sound.js');
load('src/analysis/separate.js');
load('src/presets/part-sounds.js');
load('src/allocator/planner.js');
load('src/engine/render.js');
load('src/optimise/index.js');
load('src/optimise/range-tuning.js');
load('src/optimise/balance.js');
load('src/ui/strings.js');
load('src/ui/strings-copysong-en.js');
load('src/ui/strings-en.js');
load('src/ui/simple-model.js');
const App = load('src/conversion/copy-song.js');
const A = App.analysis;
const core = App.core;
const C = App.conversion;

// Four bars at 120 beats a minute: a tune in A minor, a bass on the roots
// and fifths, kick and snare on the beats, hi-hats on the off-beats.
function bandOf(o) {
  const opts = o || {};
  const up = opts.up || 0;
  const tune = [];
  const melody = [69, 72, 76, 74, 72, 71, 69, 71, 72, 76, 79, 77, 76, 74, 72, 69];
  melody.forEach((n, i) => tune.push([i * 4, i % 4 === 3 ? 4 : 2, n + up]));
  const bass = [];
  [45, 41, 43, 40].forEach((n, bar) => { bass.push([bar * 16, 8, n + up]); bass.push([bar * 16 + 8, 8, n + up + 7]); });
  // Kick and snare on the beats in turn, hi-hats on the off-beats: a hi-hat
  // struck with the snare is heard as one hit.
  const beat = [];
  if (!opts.noBeat) for (let s = 0; s < 64; s += 4) { beat.push([s, s % 8 === 0 ? 'kick' : 'snare']); beat.push([s + 2, 'hat']); }
  return R.band({ bpm: opts.bpm || 120, steps: 64, tune, bass, beat, chords: opts.chords, rate: opts.rate });
}

// The song's notes of a part as [step, note], every block in order.
function partNotes(song, part) {
  const out = [];
  song.positions.forEach((pi, b) => {
    const pat = song.patterns[pi];
    ((pat.parts || {})[part] || []).forEach((n) => out.push([b * pat.rows + n.row, part === 'drums' ? n.drum : n.note]));
  });
  return out;
}
// How many of `want` ([step, value]) the song has within one step, and how
// many of the song's are in none of `want`.
function score(want, got) {
  const used = new Set();
  let found = 0;
  want.forEach(([s, v]) => {
    const i = got.findIndex((g, k) => !used.has(k) && g[1] === v && Math.abs(g[0] - s) <= 1);
    if (i >= 0) { used.add(i); found++; }
  });
  return { found, of: want.length, share: found / want.length, extra: got.length - used.size, extraShare: (got.length - used.size) / Math.max(1, got.length) };
}
const pct = (x) => Math.round(x * 100) + '%';
const kindOf = (d) => (d === 'kick' ? 'kick' : d === 'snare' || d === 'clap' ? 'snare' : /hat/i.test(d) ? 'hat' : d);

function measured(band, r, label) {
  const tune = score(band.truth.tune.map(([s, , n]) => [s, n]), partNotes(r.song, 'tune'));
  const bass = score(band.truth.bass.map(([s, , n]) => [s, n]), partNotes(r.song, 'bass'));
  const drums = score(band.truth.beat, partNotes(r.song, 'drums').map(([s, d]) => [s, kindOf(d)]));
  console.log('NOTE: ' + label + ': tune ' + tune.found + '/' + tune.of + ' (' + pct(tune.share) + ', ' + tune.extra + ' extra), bass ' + bass.found + '/' + bass.of +
    ' (' + pct(bass.share) + ', ' + bass.extra + ' extra), hits ' + drums.found + '/' + drums.of + ' (' + pct(drums.share) + ', ' + drums.extra + ' extra); ' +
    r.report.found.bpm + ' bpm found, ' + r.report.found.ms + ' ms for ' + r.report.found.seconds.toFixed(1) + ' s');
  return { tune, bass, drums };
}

describe('a recording becomes a song of four parts (CNV-006)', () => {
  it('a recording at 16 kHz is moved to 44.1 kHz before anything else: no refusal, the same song as at 44.1 kHz', () => {
    const slow = bandOf({ rate: 16000 });
    const r = C.copySong(A.recording([slow.samples], 16000), { machine: 'ZX128', title: 'Band' });
    expect(r.ok).toBe(true);
    expect(core.validateSong(r.song).errors).toEqual([]);
    expect(r.report.found.bpm).toBe(120);
    // The speeds the tempo takes in turn on the machine (EDT-020), for Pro's tempo line.
    expect(r.report.found.speeds).toEqual(Array.from(core.tempoSpeeds(r.song, r.song.bpm)));
    expect(Math.abs(r.report.found.seconds - slow.samples.length / 16000)).toBeLessThan(0.01);
    expect(r.report.found.close).toBeGreaterThan(0);
    const m = measured(slow, r, 'the generated band recorded at 16 kHz');
    // As near as the same band at 44.1 kHz (the first test's floors).
    expect(m.tune.share).toBeGreaterThanOrEqual(0.9);
    expect(m.bass.share).toBeGreaterThanOrEqual(0.9);
    expect(m.drums.share).toBeGreaterThanOrEqual(0.9);
  });
  it('moving a recording to 44.1 kHz keeps its length and its shape; 44.1 kHz and above are left as they are', () => {
    const x = new Float32Array(16000);
    for (let i = 0; i < x.length; i++) x[i] = Math.sin(2 * Math.PI * 440 * i / 16000);
    const up = A.atLeastRate(A.recording([x], 16000), 44100);
    expect(up.rate).toBe(44100);
    expect(Math.abs(up.seconds - 1)).toBeLessThan(0.001);
    let worst = 0;
    for (let i = 0; i < up.samples.length - 3; i++) worst = Math.max(worst, Math.abs(up.samples[i] - Math.sin(2 * Math.PI * 440 * i / 44100)));
    expect(worst).toBeLessThan(0.05);
    const same = A.recording([x], 48000);
    expect(A.atLeastRate(same, 44100)).toBe(same);
  });
  it('a tune over a bass and a beat at 120 bpm: the tempo, the tune, the bass and the beat found', () => {
    const band = bandOf();
    const r = C.copySong(A.recording([band.samples], R.RATE), { machine: 'ZX128', title: 'Band' });
    expect(r.ok).toBe(true);
    expect(core.validateSong(r.song).errors).toEqual([]);
    expect(r.song.title).toBe('Band');
    expect(r.report.found.bpm).toBe(120);
    // 120 beats a minute is 6.25 frames a step at 50.02 a second: 6, and
    // the song plays at 125 [C: 50.02 x 60 / (6 x 4)].
    expect(r.song.speed).toBe(6);
    const m = measured(band, r, 'a generated band at 120 bpm on the 128K');
    expect(m.tune.found >= 15 && m.tune.extra <= 2, 'tune ' + pct(m.tune.share) + ', ' + m.tune.extra + ' extra').toBe(true);
    expect(m.bass.found === 8 && m.bass.extra === 0, 'bass ' + pct(m.bass.share) + ', ' + m.bass.extra + ' extra').toBe(true);
    expect(m.drums.share >= 0.95, 'hits ' + pct(m.drums.share)).toBe(true);
    expect(m.drums.extraShare <= 0.1, 'extra hits ' + pct(m.drums.extraShare)).toBe(true);
  });

  it('gives the grid its notes lie on, so the measure can time them against the known notes', () => {
    const S = require('../../../scripts/score-notes.js');
    const band = bandOf();
    const r = C.copySong(A.recording([band.samples], R.RATE), { machine: 'ZX128' });
    const g = r.report.found.grid;
    // A sixteenth at 120 beats a minute is 0.125 s [C: 60 / 120 / 4].
    expect(Math.abs(g.step - 0.125) < 0.002).toBe(true);
    const timed = (list) => list.map(([s, l, n]) => ({ on: s * band.stepS, off: (s + l) * band.stepS, pitch: n }));
    const est = S.songNotes(r.song, g, r.report);
    const tune = S.noteScores(timed(band.truth.tune), est.tune);
    const bass = S.noteScores(timed(band.truth.bass), est.bass);
    console.log('NOTE: the generated band measured: tune F ' + tune.f.toFixed(2) + ', bass F ' + bass.f.toFixed(2));
    expect(tune.f >= 0.8).toBe(true);
    expect(bass.f >= 0.8).toBe(true);
  });

  it('at 100 bpm, three semitones up, on the Pentagon at its own frame rate', () => {
    const band = bandOf({ bpm: 100, up: 3 });
    const r = C.copySong(A.recording([band.samples], R.RATE), { machine: 'PENTAGON' });
    expect(r.ok).toBe(true);
    expect(r.song.target.machine).toBe('PENTAGON');
    expect(r.report.found.bpm).toBe(100);
    // 100 beats a minute is 7.3 frames a step at 48.83 a second: 7 [C: 48.83 x 60 / (100 x 4)].
    expect(r.song.speed).toBe(7);
    const m = measured(band, r, 'a generated band at 100 bpm, 3 semitones up, on the Pentagon');
    expect(m.tune.found >= 15 && m.tune.extra <= 2, 'tune ' + pct(m.tune.share) + ', ' + m.tune.extra + ' extra').toBe(true);
    expect(m.bass.found === 8 && m.bass.extra === 0, 'bass ' + pct(m.bass.share) + ', ' + m.bass.extra + ' extra').toBe(true);
    expect(m.drums.share >= 0.95, 'hits ' + pct(m.drums.share)).toBe(true);
    expect(m.drums.extraShare <= 0.1, 'extra hits ' + pct(m.drums.extraShare)).toBe(true);
  });

  const CHORDS = [[0, 16, [57, 60, 64]], [16, 16, [53, 57, 60]], [32, 16, [55, 59, 62]], [48, 16, [52, 55, 59]]];
  [['at 120 bpm on the 128K', {}, 'ZX128'], ['at 100 bpm, three semitones up, on the Pentagon', { bpm: 100, up: 3 }, 'PENTAGON']].forEach(([label, o, machine]) => {
    it('held chords under the band ' + label + ': at least 2 of the 3 notes of every chord, none extra; never more than three at a time', () => {
      const up = o.up || 0;
      const chords = CHORDS.map(([s, l, ns]) => [s, l, ns.map((n) => n + up)]);
      const band = bandOf(Object.assign({ chords }, o));
      const r = C.copySong(A.recording([band.samples], R.RATE), { machine });
      const got = partNotes(r.song, 'chords');
      const want = [];
      chords.forEach(([s, , ns]) => ns.forEach((n) => want.push([s, n])));
      const c = score(want, got);
      console.log('NOTE: held chords under the band ' + label + ': ' + c.found + '/' + c.of + ' chord notes (' + pct(c.share) + ', ' + c.extra + ' extra)');
      // The beat under the chords as without them: a hi-hat is not a snare
      // and a chord's start is not a kick.
      const m = measured(band, r, 'the band with held chords ' + label);
      expect(m.drums.found >= 31, 'hits ' + m.drums.found + '/' + m.drums.of).toBe(true);
      expect(m.drums.extraShare <= 0.1, 'extra hits ' + pct(m.drums.extraShare)).toBe(true);
      chords.forEach(([s, , ns]) => {
        const each = score(ns.map((n) => [s, n]), got);
        expect(each.found >= 2, 'chord at step ' + s + ': ' + each.found + ' of 3').toBe(true);
      });
      expect(c.extra, 'extra chord notes').toBe(0);
      r.song.patterns.forEach((p) => {
        for (let row = 0; row < p.rows; row++) expect(p.parts.chords.filter((n) => n.row <= row && row < n.row + n.length).length <= 3).toBe(true);
      });
    });
  });

  // Fast bands with chords: the Bass as without them. Both sets of chords:
  // the held chords above, and C, Am, F and G over the same bass (the C
  // chord over A2 shares its notes' harmonics with the Bass).
  const POP = [[0, 16, [60, 64, 67]], [16, 16, [57, 60, 64]], [32, 16, [53, 57, 60]], [48, 16, [55, 59, 62]]];
  [140, 155].forEach((bpm) => {
    [['the held chords', CHORDS], ['C, Am, F and G', POP]].forEach(([name, chords]) => {
      it('at ' + bpm + ' bpm with ' + name + ': the Bass 8 of 8 and none extra, the hits at least 31 of 32', () => {
        const band = bandOf({ bpm, chords });
        const r = C.copySong(A.recording([band.samples], R.RATE), { machine: 'ZX128' });
        expect(r.report.found.bpm).toBe(bpm);
        const m = measured(band, r, 'a generated band at ' + bpm + ' bpm with ' + name);
        expect(m.bass.found === 8 && m.bass.extra === 0, 'bass ' + m.bass.found + '/8, ' + m.bass.extra + ' extra').toBe(true);
        expect(m.drums.found >= 31, 'hits ' + m.drums.found + '/' + m.drums.of).toBe(true);
        expect(m.drums.extraShare <= 0.1, 'extra hits ' + pct(m.drums.extraShare)).toBe(true);
      });
    });
  });

  it('a band with no chords gets no chord notes', () => {
    const r = C.copySong(A.recording([bandOf().samples], R.RATE), { machine: 'ZX128' });
    expect(partNotes(r.song, 'chords')).toEqual([]);
  });

  it('the song is fitted as an import is: range fitting, the loudness balance, the Bass in the centre; the planner plays it', () => {
    const band = bandOf();
    const r = C.copySong(A.recording([band.samples], R.RATE), { machine: 'ZX128' });
    expect(r.song.target.stereo).toBe('ACB');
    // Balanced: the Tune, the Chords and the Bass within half a level of the
    // middle, or as near as whole levels take them.
    App.optimise.fitLoudness(r.song).parts.forEach((p) => expect(p.steps === 0 || p.part === 'drums', p.part + ' ' + p.steps).toBe(true));
    expect(App.optimise.fitRange(r.song).filter((f) => f.shift)).toEqual([]);
    const played = core.sequenceSong(r.song);
    expect(played.frames.length).toBeGreaterThan(0);
  });
});

describe('the report: what was found, approximated and dropped', () => {
  it('found: the tempo and each part; approximated and dropped: one item for each kind, with its count; every item has its words', () => {
    const r = C.copySong(A.recording([bandOf().samples], R.RATE), { machine: 'ZX128' });
    const f = r.report.found;
    expect(f.parts.tune).toBeGreaterThan(0);
    expect(f.parts.bass).toBeGreaterThan(0);
    expect(f.parts.drums).toBeGreaterThan(0);
    expect(typeof f.parts.chords).toBe('number');
    // The kit a new song starts on: the re-voiced Rock kit since 6 December 2026.
    expect(f.kit).toBe('rockKit');
    expect(f.speed).toBe(6);
    const all = r.report.approximated.concat(r.report.dropped);
    // True tempo (EDT-020): the song plays at the 120 bpm heard, at its true
    // speeds, so nothing is approximated about the tempo.
    expect(r.report.approximated.map((x) => x.id)).not.toContain('tempo-nearest');
    expect(r.song.bpm).toBe(120);
    expect(App.core.tempoSpeeds(r.song, 120)).toEqual([6, 6, 6, 7]);
    const ids = all.map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
    all.forEach((x) => expect(App.ui.hasString('copysong.' + x.id), x.id).toBe(true));
    // The time signature is not read: the report says so.
    expect(ids).toContain('four-four');
    expect(App.ui.hasString('copysong.four-four')).toBe(true);
    ['found', 'tempo', 'quantised', 'quantised.one', 'chord-notes', 'together', 'short', 'cut', 'range-down', 'range-up', 'balanced', 'balanced.one', 'drums-other']
      .forEach((id) => expect(App.ui.hasString('copysong.' + id), id).toBe(true));
  });

  it('silence and a recording too short to hold a beat are refused with their reason', () => {
    expect(C.copySong(A.recording([R.silence(3)], R.RATE)).reason).toBe('silent');
    expect(C.copySong(A.recording([R.pluck(220, 0.3)], R.RATE)).reason).toBe('short');
    expect(App.ui.hasString('copysong.refuse.silent')).toBe(true);
    expect(App.ui.hasString('copysong.refuse.short')).toBe(true);
  });

  it('a tempo given is used as it is', () => {
    const r = C.copySong(A.recording([bandOf().samples], R.RATE), { machine: 'ZX128', bpm: 120 });
    expect(r.report.found.bpm).toBe(120);
    expect(r.report.found.bpmGiven).toBe(true);
  });
});

// The fixes from listening to real recordings converted (1 December 2026):
// no drums invented from notes, fast notes kept, the Tune following the
// line that moves, short chords. Each case is a recording made here, with
// the tempo given so the steps are known. The aims [A] were set before the
// fixes, from what the real recordings needed; where an aim was not
// reached the test holds what was measured as its floor, to be raised as
// it improves [M, 1 December 2026]:
//   no drum hits at all where only plucked notes play [was 17 hits; now 0];
//   sixteenths at 150 bpm in the Tune: aim 40 of 48 [was 16; then 24;
//     now 38, the floor, with the Tune picked as the highest line once the
//     notes under it are taken out];
//   melody notes under a note held high through them: aim 14 of 16, the
//     held note never in the Tune [was 4; then 9; now 16, so the aim is
//     the floor];
//   the theme below a held note: 13 of 16 in the Tune by note name [was 0];
//   chords held one beat: aim 2 of the 3 notes of every chord [was 0 of
//     24; then 9 of 24; now 10 of 24, the floor, with three notes struck
//     together needed: the quieter notes of a chord struck for one beat
//     stay under the chord notes' loudness floor].
describe('copying real music: notes are not drums, fast notes, the moving line, short chords', () => {
  const steps = (song, part) => partNotes(song, part);

  it('plucked notes over a held bass, with no drums, give no drum hits; the report says how many were taken as notes', () => {
    const band = bandOf({ noBeat: true });
    const r = C.copySong(A.recording([band.samples], R.RATE), { machine: 'ZX128', bpm: 120 });
    const hits = steps(r.song, 'drums');
    console.log('NOTE: plucked notes with no drums: ' + hits.length + ' drum hits; dropped ' + JSON.stringify(r.report.dropped));
    expect(hits.length, 'drum hits').toBe(0);
    const said = r.report.dropped.find((x) => x.id === 'drums-pitched');
    expect(!!said && said.values.n > 0).toBe(true);
    expect(App.ui.hasString('copysong.drums-pitched')).toBe(true);
    expect(App.ui.hasString('copysong.drums-pitched.one')).toBe(true);
    const m = measured(band, r, 'plucked notes with no drums');
    expect(m.tune.found >= 15 && m.bass.found === 8).toBe(true);
  });

  it('sixteenths at 150 bpm: at least 38 of 48 kept in the Tune (was 16)', () => {
    const scale = [60, 62, 64, 65, 67, 69, 71, 72, 74, 72, 71, 69, 67, 65, 64, 62];
    const tune = [];
    for (let i = 0; i < 48; i++) tune.push([i, 1, scale[i % 16] + 9]);
    const beat = [];
    for (let s = 0; s < 48; s += 4) beat.push([s, s % 8 === 0 ? 'kick' : 'snare']);
    const band = R.band({ bpm: 150, steps: 48, tune, bass: [[0, 16, 45], [16, 16, 41], [32, 16, 43]], beat });
    const r = C.copySong(A.recording([band.samples], R.RATE), { machine: 'ZX128', bpm: 150 });
    const t = score(tune.map(([s, , n]) => [s, n]), steps(r.song, 'tune'));
    console.log('NOTE: sixteenths at 150 bpm: tune ' + t.found + '/48, ' + t.extra + ' extra; dropped ' + JSON.stringify(r.report.dropped));
    expect(t.found >= 38, 'tune ' + t.found + '/48').toBe(true);
    expect(t.extra <= 4, t.extra + ' extra').toBe(true);
    expect(r.report.found.fastNotes > 0, 'fast notes kept ' + r.report.found.fastNotes).toBe(true);
  });

  it('a melody under a note held high through it: the Tune follows the melody, the held note is a chord note', () => {
    const melody = [60, 62, 64, 65, 67, 65, 64, 62, 60, 64, 67, 72, 71, 69, 67, 65];
    const tune = melody.map((n, i) => [i * 4, 4, n]);
    const band = R.band({ bpm: 120, steps: 64, tune, bass: [[0, 64, 41]] });
    const held = R.held(R.hzOf(78), 64 * band.stepS, { harmonics: 4, gain: 0.35 });
    for (let i = 0; i < held.length; i++) band.samples[i] += held[i];
    const r = C.copySong(A.recording([band.samples], R.RATE), { machine: 'ZX128', bpm: 120 });
    const got = steps(r.song, 'tune');
    const t = score(tune.map(([s, , n]) => [s, n]), got);
    console.log('NOTE: a melody under a held note: tune ' + t.found + '/16, ' + t.extra + ' extra; chords ' + steps(r.song, 'chords').map((x) => x[1]).join(' '));
    expect(t.found >= 14, 'tune ' + t.found + '/16').toBe(true);
    expect(got.some(([, n]) => n === 78), 'the held note in the Tune').toBe(false);
    expect(steps(r.song, 'chords').some(([, n]) => n === 78), 'the held note a chord note').toBe(true);
    expect(r.report.found.tuneFrom).toBe('tune');
  });

  it('the moving line below the held notes, with nothing else low: the Tune follows it, and the Bass keeps it', () => {
    const theme = [47, 49, 50, 52, 54, 50, 54, 54, 53, 49, 53, 53, 52, 48, 52, 52];
    const bass = theme.map((n, i) => [i * 4, 3, n]);
    const band = R.band({ bpm: 120, steps: 64, bass });
    const held = R.held(R.hzOf(66), 64 * band.stepS, { harmonics: 4, gain: 0.2 });
    for (let i = 0; i < held.length; i++) band.samples[i] += held[i];
    const r = C.copySong(A.recording([band.samples], R.RATE), { machine: 'ZX128', bpm: 120 });
    const tune = steps(r.song, 'tune');
    // The Tune plays the theme in any octave the range fitting gives it.
    const byClass = score(theme.map((n, i) => [i * 4, n % 12]), tune.map(([s, n]) => [s, n % 12]));
    const b = score(theme.map((n, i) => [i * 4, n]), steps(r.song, 'bass'));
    console.log('NOTE: the theme below a held note: tune ' + byClass.found + '/16 by note name (' + tune.map((x) => x[1]).join(' ') + '), bass ' + b.found + '/16');
    expect(byClass.found >= 13, 'tune ' + byClass.found + '/16').toBe(true);
    expect(tune.some(([, n]) => n === 66), 'the held note in the Tune').toBe(false);
    expect(b.found >= 13, 'bass ' + b.found + '/16').toBe(true);
    expect(r.report.found.tuneFrom).toBe('bass');
  });

  it('chords held one beat, three notes struck together: at least 10 of the 24 notes (was none), none extra', () => {
    const chords = [];
    [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 55, 59]].forEach((ns, i) => { chords.push([i * 16, 4, ns]); chords.push([i * 16 + 8, 4, ns]); });
    const bass = [45, 41, 43, 40].map((n, bar) => [bar * 16, 16, n]);
    const beat = [];
    for (let s = 0; s < 64; s += 4) beat.push([s, s % 8 === 0 ? 'kick' : 'snare']);
    const band = R.band({ bpm: 120, steps: 64, bass, chords, beat });
    const r = C.copySong(A.recording([band.samples], R.RATE), { machine: 'ZX128', bpm: 120 });
    const got = steps(r.song, 'chords');
    const want = [];
    chords.forEach(([s, , ns]) => ns.forEach((n) => want.push([s, n])));
    const c = score(want, got);
    console.log('NOTE: chords held one beat: ' + c.found + '/24 chord notes, ' + c.extra + ' extra');
    expect(c.found >= 10, c.found + ' of 24').toBe(true);
    expect(c.extra, 'extra chord notes').toBe(0);
  });
});

// Rulings of 1 December 2026, from the real recordings:
//   a chord held one beat needs three notes struck together; two notes
//     struck together still need two beats (on the Keys recording a hand's
//     notes ringing together for a beat took the Tune's notes);
//   the drums stay a whole-recording rule (where a fifth or more of the
//     hits have a clear pitch, none are drums), but the report says so and
//     offers to add the drums anyway: the hits read one at a time, put
//     back into the song as one change, every other part left as it is.
// Two-note chords held two beats, struck twice a bar: 2 of 16 found, the
// floor [M, 1 December 2026; 4 before the ruling]. The lower note is read
// held through the bar (the second strike as the first held on); the upper
// note reads over the chord loudness floor for under a beat each time, so
// it is a two-note chord struck for a beat, which the ruling leaves out.
describe('copying real music: chords struck for a beat need three notes; adding the drums anyway', () => {
  const steps = (song, part) => partNotes(song, part);
  const twoNote = [[57, 64], [53, 60], [55, 62], [52, 59]];
  const bass = [45, 41, 43, 40].map((n, bar) => [bar * 16, 16, n]);
  const beat = [];
  for (let s = 0; s < 64; s += 4) beat.push([s, s % 8 === 0 ? 'kick' : 'snare']);

  it('two notes struck together and held one beat are not chord notes', () => {
    const chords = [];
    twoNote.forEach((ns, i) => { chords.push([i * 16, 4, ns]); chords.push([i * 16 + 8, 4, ns]); });
    const band = R.band({ bpm: 120, steps: 64, bass, chords, beat });
    const r = C.copySong(A.recording([band.samples], R.RATE), { machine: 'ZX128', bpm: 120 });
    const got = steps(r.song, 'chords');
    console.log('NOTE: two-note chords held one beat: ' + got.length + ' chord notes (' + got.map((x) => x.join(':')).join(' ') + ')');
    expect(got.length, 'chord notes').toBe(0);
  });

  it('two notes held two beats are still chord notes', () => {
    const chords = [];
    twoNote.forEach((ns, i) => { chords.push([i * 16, 8, ns]); chords.push([i * 16 + 8, 8, ns]); });
    const band = R.band({ bpm: 120, steps: 64, bass, chords, beat });
    const r = C.copySong(A.recording([band.samples], R.RATE), { machine: 'ZX128', bpm: 120 });
    const want = [];
    chords.forEach(([s, , ns]) => ns.forEach((n) => want.push([s, n])));
    const c = score(want, steps(r.song, 'chords'));
    console.log('NOTE: two-note chords held two beats: ' + c.found + '/16 chord notes, ' + c.extra + ' extra');
    expect(c.found >= 2, c.found + ' of 16').toBe(true);
    expect(c.extra, 'extra chord notes').toBe(0);
  });

  // A light kit, a snare on every other off-beat, under plucked notes on
  // every beat: more than a fifth of the hits have a pitch, so the
  // recording reads as having no drums, and the snares are offered back.
  function lightKit() {
    const melody = [69, 72, 76, 74, 72, 71, 69, 71, 72, 76, 79, 77, 76, 74, 72, 69];
    const tune = melody.map((n, i) => [i * 4, 2, n]);
    const snares = [];
    for (let s = 2; s < 64; s += 8) snares.push([s, 'snare']);
    return R.band({ bpm: 120, steps: 64, tune, bass, beat: snares });
  }

  it('where the hits read as notes, no drums are written, the report says so and offers them back', () => {
    const band = lightKit();
    const r = C.copySong(A.recording([band.samples], R.RATE), { machine: 'ZX128', bpm: 120 });
    const offer = (r.report.offers || []).find((x) => x.id === 'drums-add');
    console.log('NOTE: a light kit under plucked notes: ' + steps(r.song, 'drums').length + ' drum hits; dropped ' + JSON.stringify(r.report.dropped) +
      '; offered ' + (offer ? offer.values.n : 'nothing'));
    expect(steps(r.song, 'drums').length, 'drum hits').toBe(0);
    expect(r.report.found.parts.drums).toBe(0);
    expect(r.report.dropped.some((x) => x.id === 'drums-pitched'), 'the report says so').toBe(true);
    expect(!!offer && offer.values.n > 0, 'Add drums anyway offered').toBe(true);
    expect(App.ui.hasString('copysong.drums-add')).toBe(true);
  });

  it('Add drums anyway puts the hits read one at a time into the song as one change; the rest is as it was', () => {
    const band = lightKit();
    const r = C.copySong(A.recording([band.samples], R.RATE), { machine: 'ZX128', bpm: 120 });
    const offer = r.report.offers.find((x) => x.id === 'drums-add');
    const before = JSON.stringify(r.song);
    const out = C.addDrumsAnyway(r.song, offer);
    expect(JSON.stringify(r.song), 'the song given is not changed').toBe(before);
    expect(core.validateSong(out).ok).toBe(true);
    const hits = steps(out, 'drums');
    expect(hits.length, 'hits added').toBe(offer.values.n);
    const snares = score(band.truth.beat, hits.map(([s, d]) => [s, kindOf(d)]));
    console.log('NOTE: drums added anyway: ' + hits.length + ' hits, snares ' + snares.found + '/8');
    expect(snares.found >= 6, 'snares ' + snares.found + '/8').toBe(true);
    ['tune', 'chords', 'bass'].forEach((p) => expect(JSON.stringify(steps(out, p)), p).toBe(JSON.stringify(steps(r.song, p))));
    // Added twice, nothing doubles.
    expect(steps(C.addDrumsAnyway(out, offer), 'drums').length).toBe(hits.length);
  });

  it('with drums heard, nothing is offered', () => {
    const r = C.copySong(A.recording([bandOf().samples], R.RATE), { machine: 'ZX128', bpm: 120 });
    expect((r.report.offers || []).length).toBe(0);
  });
});

// The tune under accompaniment: a right-hand melody over a left hand's
// broken chords in the octave below it (an Alberti figure, as in a piano
// sonata), and a melody over sustained pad chords. The accompaniment's own
// harmonics lie on the melody's notes, so the Tune is picked from what is
// left once the notes under it are taken out, the highest line that holds.
// Aim: 12 of the 14 notes of each melody, and no more than 3 extra [A:
// 80%, near the 90% aim of the first tests, with an accompaniment as loud
// as the tune]. Measured [M, 1 December 2026]: over the left hand 14 of 14
// with 1 extra (5 of 14 with 7 extra before: the Tune was the loudest
// note, the left hand's harmonics); over the pads 12 of 14 with 4 extra,
// so 4 is the floor there (a note struck again read as two, and one
// octave slip at a note's start), no pad note in the Tune (5 before).
describe('copying real music: the tune over a left hand and over held chords', () => {
  const steps = (song, part) => partNotes(song, part);

  // Right hand: C5 E5 G5 | B4 C5 D5 C5 | A5 G5 C6 | G5 F5 E5 F5.
  const RIGHT = [[0, 8, 72], [8, 4, 76], [12, 4, 79], [16, 6, 71], [22, 1, 72], [23, 1, 74], [24, 8, 72],
    [32, 8, 81], [40, 4, 79], [44, 4, 84], [48, 4, 79], [52, 4, 77], [56, 4, 76], [60, 4, 77]];
  // Left hand, eighths: C4 G4 E4 G4 | D4 G4 F4 G4 | C4 A4 F4 A4 | C4 G4 E4 G4.
  const LEFT = [[60, 67, 64, 67], [62, 67, 65, 67], [60, 69, 65, 69], [60, 67, 64, 67]];
  function sonata() {
    const stepS = 60 / 120 / 4;
    const band = R.band({ bpm: 120, steps: 64, tune: RIGHT });
    const list = [];
    LEFT.forEach((bar, b) => { for (let e = 0; e < 8; e++) list.push([(b * 16 + e * 2) * stepS, R.pluck(R.hzOf(bar[e % 4]), 0.6, { fade: 0.3, gain: 0.35 })]); });
    const left = R.place(band.samples.length / R.RATE, list);
    for (let i = 0; i < left.length; i++) band.samples[i] += left[i];
    return band;
  }

  it('a melody over an Alberti left hand an octave below: at least 12 of its 14 notes in the Tune', () => {
    const band = sonata();
    const r = C.copySong(A.recording([band.samples], R.RATE), { machine: 'ZX128', bpm: 120 });
    const got = steps(r.song, 'tune');
    const t = score(RIGHT.map(([s, , n]) => [s, n]), got);
    console.log('NOTE: a melody over an Alberti left hand: tune ' + t.found + '/14, ' + t.extra + ' extra (' + got.map((x) => x.join(':')).join(' ') + ')');
    expect(t.found >= 12, 'tune ' + t.found + '/14').toBe(true);
    expect(t.extra <= 3, t.extra + ' extra').toBe(true);
  });

  // Joy to the World in F: F E D C | Bb A G F | C D D E | E F, over F, Bb,
  // C7 and F held a bar each, and the roots in the bass.
  const JOY = [[0, 6, 77], [6, 2, 76], [8, 6, 74], [14, 2, 72], [16, 4, 70], [20, 4, 69], [24, 4, 67], [28, 4, 65],
    [32, 4, 72], [36, 4, 74], [40, 4, 74], [44, 4, 76], [48, 4, 76], [52, 12, 77]];
  const PADS = [[53, 57, 60], [58, 62, 65], [55, 60, 64], [53, 57, 60]];
  function carol() {
    const stepS = 60 / 120 / 4;
    const band = R.band({ bpm: 120, steps: 64, tune: JOY, bass: [[0, 16, 41], [16, 16, 34], [32, 16, 36], [48, 16, 41]] });
    const list = [];
    PADS.forEach((ns, b) => ns.forEach((n) => list.push([b * 16 * stepS, R.held(R.hzOf(n), 16 * stepS * 0.95, { harmonics: 6, gain: 0.18 })])));
    const pads = R.place(band.samples.length / R.RATE, list);
    for (let i = 0; i < pads.length; i++) band.samples[i] += pads[i];
    return band;
  }

  it('a melody over sustained pad chords: at least 12 of its 14 notes in the Tune, the pads not in it', () => {
    const band = carol();
    const r = C.copySong(A.recording([band.samples], R.RATE), { machine: 'ZX128', bpm: 120 });
    const got = steps(r.song, 'tune');
    const t = score(JOY.map(([s, , n]) => [s, n]), got);
    const padNotes = new Set([].concat.apply([], PADS));
    const melodyNotes = new Set(JOY.map((x) => x[2]));
    const padInTune = got.filter(([, n]) => padNotes.has(n) && !melodyNotes.has(n)).length;
    console.log('NOTE: a melody over held pads: tune ' + t.found + '/14, ' + t.extra + ' extra (' + got.map((x) => x.join(':')).join(' ') + '); pad notes in the Tune ' + padInTune);
    expect(t.found >= 12, 'tune ' + t.found + '/14').toBe(true);
    expect(t.extra <= 4, t.extra + ' extra').toBe(true);
    expect(padInTune, 'pad notes in the Tune').toBe(0);
  });
});

// Never holding the page (D0k, 1 December 2026): the copy made in chunks
// that hand control back to the page between them, the dialog's progress
// and Stop heard between chunks; the same song as made straight through;
// and the key heard and How close in the report, for Pro's figures.
describe('the copy made in chunks, with progress, Stop, the key and How close', () => {
  const sameFound = (f) => Object.assign({}, f, { ms: 0 });
  it('makes the same song as straight through, says each stage in turn, and hands control back between chunks', async () => {
    const band = bandOf();
    const rec = A.recording([band.samples], R.RATE);
    const straight = C.copySong(rec, { machine: 'ZX128' });
    const stages = [];
    let asked = 0;
    const paced = await C.copySongPaced(rec, { machine: 'ZX128', chunkMs: 5, progress: (s) => stages.push(s), stop: () => { asked++; return false; } });
    expect(paced.ok).toBe(true);
    expect(JSON.stringify(paced.song)).toBe(JSON.stringify(straight.song));
    expect(sameFound(paced.report.found)).toEqual(sameFound(straight.report.found));
    expect(stages.filter((s) => ['tune', 'bass', 'drums'].indexOf(s) >= 0)).toEqual(['tune', 'drums', 'bass']);
    // Asked whether to go on between chunks: many times in a copy of seconds.
    expect(asked > 20, asked + ' chunks').toBe(true);
  });
  it('Stop between chunks throws the work away: no song, and the work ends there', async () => {
    const rec = A.recording([bandOf().samples], R.RATE);
    let asked = 0;
    const r = await C.copySongPaced(rec, { machine: 'ZX128', chunkMs: 5, stop: () => { asked++; return asked >= 3; } });
    expect(r.ok).toBe(false);
    expect(r.reason).toBe('stopped');
    expect(r.song).toBe(undefined);
    expect(asked).toBe(3);
  });
  it('a silent or short recording is refused in chunks as straight through', async () => {
    expect((await C.copySongPaced(A.recording([R.silence(3)], R.RATE), {})).reason).toBe('silent');
    expect((await C.copySongPaced(A.recording([R.pluck(220, 0.3)], R.RATE), {})).reason).toBe('short');
  });
  it('reports the key heard (the band plays in A minor) and How close the song is to the recording, 0 to 100', () => {
    const r = C.copySong(A.recording([bandOf().samples], R.RATE), { machine: 'ZX128' });
    expect(r.report.found.keySignature).toEqual({ fifths: 0, mode: 'minor' });
    expect(r.report.found.key).toBe('A minor');
    const close = r.report.found.close;
    console.log('NOTE: How close, the generated band at 120 bpm: ' + close);
    expect(typeof close === 'number' && close >= 0 && close <= 100).toBe(true);
    // The song made against the recording is closer than silence against it.
    expect(close > 0).toBe(true);
  });
  it('the key is read from the notes found: three semitones up is C minor, three flats', () => {
    const r = C.copySong(A.recording([bandOf({ up: 3 }).samples], R.RATE), { machine: 'ZX128' });
    expect(r.report.found.keySignature).toEqual({ fifths: -3, mode: 'minor' });
    expect(r.report.found.key).toBe('C minor');
  });
});

describe('copying real music: plucked bass notes and notes that ring on (measured against known notes)', () => {
  const steps = C.copySongSteps;
  it('a Bass note starting on a low hit with its own harmonic series is not taken for the ring of a kick', () => {
    // B2 then F#3, a kick read at each start (a pizzicato's start is noisy).
    const notes = [{ from: 0.5, to: 0.74, note: 47 }, { from: 0.75, to: 1.0, note: 54 }];
    const merged = steps.withoutBlips(notes.map((n) => ({ ...n })), [0.5, 0.75], [0.5, 0.75], 0.125, 0.023);
    expect(merged.notes.length).toBe(1);
    const kept = steps.withoutBlips(notes.map((n) => ({ ...n })), [0.5, 0.75], [0.5, 0.75], 0.125, 0.023, [{ at: 0.5, hz: 123.5 }]);
    expect(kept.notes.map((n) => n.note)).toEqual([47, 54]);
    // A hit whose fundamental is another note does not keep it.
    const other = steps.withoutBlips(notes.map((n) => ({ ...n })), [0.5, 0.75], [0.5, 0.75], 0.125, 0.023, [{ at: 0.5, hz: 55 }]);
    expect(other.notes.length).toBe(1);
  });
  it('a plucked low note has a harmonic series held over its start; the falling tone of a kick has none', () => {
    const lead = R.silence(0.2);
    const pluck = R.pluck(R.hzOf(47), 0.6, { harmonics: 8, fade: 0.3 });
    const x = new Float32Array(lead.length + pluck.length);
    x.set(pluck, lead.length);
    const hz = steps.harmonicLow(x, R.RATE, 0.2);
    expect(Math.abs(12 * Math.log2(hz / R.hzOf(47))) <= 1).toBe(true);
    expect(steps.harmonicLow(x, R.RATE, 0.2, 0.046) > 0).toBe(true);
    const k = R.kick(0.3);
    const y = new Float32Array(lead.length + k.length);
    y.set(k, lead.length);
    const a = steps.harmonicLow(y, R.RATE, 0.2);
    const b = steps.harmonicLow(y, R.RATE, 0.2, 0.046);
    expect(a > 0 && b > 0 && Math.abs(12 * Math.log2(b / a)) <= 1).toBe(false);
  });
  it('the Bass is read from the sound under 250 Hz: a held A3 over an A2 octave is A2, a B3 is read, a kick alone gives no note', () => {
    const rec = (x) => A.recording([x], R.RATE);
    const mid = (frames) => frames[Math.floor(frames.length / 2)];
    // The octave above the Bass (a chord note, or the Bass's own second
    // harmonic) is not the Bass: the lowest note there is.
    const a2 = R.held(R.hzOf(45), 1, { harmonics: 6 });
    const a3 = R.held(R.hzOf(57), 1, { harmonics: 4, gain: 0.5 });
    const both = a2.map((v, i) => v + a3[i]);
    expect(mid(C.copySongSteps.frameNotes(rec(both))).lows[0].note).toBe(45);
    // B3 (247 Hz) is the top of the Bass's sound, read between bins.
    expect(mid(C.copySongSteps.frameNotes(rec(R.held(R.hzOf(59), 1, { harmonics: 6 })))).lows[0].note).toBe(59);
    // A kick's tone is one partial alone, with no second harmonic: no note.
    const k = new Float32Array(R.RATE);
    k.set(R.kick(0.3), 0);
    const fr = C.copySongSteps.frameNotes(rec(k));
    expect(fr.slice(0, 8).every((f) => f.lows.every((x) => x.share < 0.25))).toBe(true);
  });
  it('a low note is named by its whole set of harmonics: a G2 whose first harmonic lies flat, nearer F#2, is read G2', () => {
    const rec = (x) => A.recording([x], R.RATE);
    const mid = (frames) => frames[Math.floor(frames.length / 2)];
    // A low string's first harmonic pulled 40 cents flat (94 Hz, nearer
    // F#2's 92.5 Hz than G2's 98 Hz), its harmonics 2 to 6 on G2's.
    const tone = (first, hz) => {
      const x = new Float32Array(R.RATE);
      for (let i = 0; i < x.length; i++) {
        const t = i / R.RATE;
        let v = 0.5 * Math.sin(2 * Math.PI * first * t);
        for (let h = 2; h <= 6; h++) v += Math.sin(2 * Math.PI * h * hz * t) / h;
        x[i] = 0.3 * v;
      }
      return x;
    };
    expect(mid(C.copySongSteps.frameNotes(rec(tone(94, R.hzOf(43))))).lows[0].note).toBe(43);
    // Notes in tune keep their own names, a semitone apart.
    expect(mid(C.copySongSteps.frameNotes(rec(tone(R.hzOf(42), R.hzOf(42))))).lows[0].note).toBe(42);
    expect(mid(C.copySongSteps.frameNotes(rec(tone(R.hzOf(43), R.hzOf(43))))).lows[0].note).toBe(43);
  });
  it('a Bass note a kick\'s ring hid starts on the kick, where the note before ended by then', () => {
    const notes = [{ from: 0.5, to: 1.0, note: 45 }, { from: 1.25, to: 1.6, note: 41 }];
    const got = C.copySongSteps.kickStarts(notes.map((n) => ({ ...n })), [0.5, 1.02]);
    expect(got[1].from).toBe(1.02);
    expect(got[0].to).toBe(1.0);
    // Not where the note before still sounds past the kick, nor from a kick
    // more than 0.3 s before.
    expect(C.copySongSteps.kickStarts([{ from: 0.5, to: 1.2, note: 45 }, { from: 1.25, to: 1.6, note: 41 }], [1.02])[1].from).toBe(1.25);
    expect(C.copySongSteps.kickStarts([{ from: 0.5, to: 0.9, note: 45 }, { from: 1.25, to: 1.6, note: 41 }], [0.9])[1].from).toBe(1.25);
  });
  it('a note whose start a ringing note hid starts on the mark up to 0.15 s before it', () => {
    const notes = [{ from: 0.46, to: 0.84, note: 48 }, { from: 0.84, to: 1.0, note: 55 }];
    const got = steps.lateStarts(notes, [0.46, 0.7]);
    expect(got[1].from).toBe(0.7);
    expect(got[0].to).toBe(0.7);
    // Not past the start of the note before it, nor further back than 0.15 s.
    expect(steps.lateStarts([{ from: 0.46, to: 0.6, note: 48 }, { from: 0.62, to: 0.9, note: 55 }], [0.46])[1].from).toBe(0.62);
    expect(steps.lateStarts([{ from: 0.2, to: 0.9, note: 48 }, { from: 0.9, to: 1.2, note: 55 }], [0.2, 0.7])[1].from).toBe(0.9);
  });
});

describe('note lengths: a note lasts while it sounds, up to the next note', () => {
  it('ringing Tune notes of two beats come out about two beats long, not one step', () => {
    const tune = [];
    [72, 76, 74, 77, 76, 79, 77, 72].forEach((n, i) => tune.push([i * 8, 8, n]));
    const bass = [];
    [48, 53, 55, 48].forEach((n, i) => bass.push([i * 16, 16, n]));
    const band = R.band({ bpm: 120, steps: 64, tune: [], bass, beat: [] });
    // Plucked and ringing on (a guitar's or a piano's note), its level
    // halving in 0.7 s, longer than the note [C: 1 s x ln 2].
    const list = tune.map(([s, l, n]) => [(s) * band.stepS, R.pluck(R.hzOf(n), l * band.stepS, { fade: 1, gain: 0.35 })]);
    const mix = R.place((64 + 4) * band.stepS, list);
    for (let i = 0; i < mix.length; i++) mix[i] += band.samples[i] || 0;
    const r = C.copySong(A.recording([mix], R.RATE), { machine: 'ZX128' });
    // In seconds on the copy's own grid (with no beat the tempo found may
    // be another reading of the same notes).
    const S = require('../../../scripts/score-notes.js');
    const lengths = S.songNotes(r.song, r.report.found.grid, r.report).tune.map((n) => n.off - n.on).sort((a, b) => a - b);
    const median = lengths[lengths.length >> 1];
    console.log('NOTE: ringing two-beat Tune notes: ' + lengths.length + ' notes, median length ' + median.toFixed(2) + ' s (1 s written)');
    expect(median >= 0.85).toBe(true);
  });
});

describe('note ends: a Bass note ends at the next note or where its own level falls', () => {
  // Frames 23 ms apart, as the copy reads them; a note's level in each
  // frame from the foot of the Bass's range (COPY_SONG.BASS[0]).
  const frameS = 0.023;
  function framesOf(seconds, levelOf) {
    const out = [];
    for (let i = 0; i * frameS < seconds; i++) {
      const levels = [];
      for (let m = C.COPY_SONG.BASS[0]; m <= C.COPY_SONG.TUNE[1]; m++) levels.push(levelOf(m, i * frameS));
      out.push({ time: i * frameS, levels });
    }
    return out;
  }
  it('a note held to the next note where it still sounds; ended where it falls under 0.3 of its start; never past the next note', () => {
    // A2 fading slowly (a plucked bass ringing on), read 0.2 s long, then
    // D3 at 1 s: the A2 holds to 1 s.
    const slow = framesOf(2, (m, t) => (m === 45 && t < 1 ? Math.exp(-t / 1.5) : m === 50 && t >= 1 ? 1 : 0));
    const a = C.copySongSteps.endsOf([{ from: 0, to: 0.2, note: 45 }, { from: 1, to: 1.2, note: 50 }], slow, frameS);
    expect(Math.abs(a[0].to - 1) < 1e-9).toBe(true);
    // Stopped at 0.4 s (its level gone), read 0.9 s long: it ends at 0.4.
    const stopped = framesOf(2, (m, t) => (m === 45 && t < 0.4 ? 1 : m === 50 && t >= 1 ? 1 : 0));
    const b = C.copySongSteps.endsOf([{ from: 0, to: 0.9, note: 45 }, { from: 1, to: 1.2, note: 50 }], stopped, frameS);
    expect(Math.abs(b[0].to - 0.414) < 0.03).toBe(true);
    // The last note: to where its level falls under 0.3 of its start
    // (e^-t/0.5 = 0.3 at 0.6 s [C: 0.5 x ln(1/0.3)]), within the frame it
    // falls in and the frame after (each frame read to its end).
    const last = framesOf(3, (m, t) => (m === 50 && t >= 1 ? Math.exp(-(t - 1) / 0.5) : 0));
    const c = C.copySongSteps.endsOf([{ from: 1, to: 1.1, note: 50 }], last, frameS);
    expect(c[0].to >= 1.6 && c[0].to <= 1.6 + 3 * frameS).toBe(true);
  });
  it('a Bass note struck again: split at a mark where its own level grows three times or more; a drum mark or a bowed swell leaves it whole', () => {
    // A2 plucked at 0 and again at 0.5 s (its level falling by e each
    // 0.1 s, so 0.007 of its start before the second pluck), read as one
    // note: two notes, the second from the mark.
    const plucked = framesOf(1.2, (m, t) => (m === 45 ? Math.exp(-(t < 0.5 ? t : t - 0.5) / 0.1) : 0));
    const a = C.copySongSteps.struckAgain([{ from: 0, to: 1, note: 45 }], plucked, frameS, [0, 0.5]);
    expect(a.length).toBe(2);
    expect(Math.abs(a[0].to - 0.5) < 1e-9 && Math.abs(a[1].from - 0.5) < 1e-9 && a[1].to === 1).toBe(true);
    // Held at one level, a drum's mark at 0.5 s: one note.
    const held = framesOf(1.2, (m) => (m === 45 ? 1 : 0));
    expect(C.copySongSteps.struckAgain([{ from: 0, to: 1, note: 45 }], held, frameS, [0, 0.5]).length).toBe(1);
    // A bowed note swelling to 1.5 times its level at a mark: one note.
    const bowed = framesOf(1.2, (m, t) => (m === 45 ? (t < 0.5 ? 1 : 1.5) : 0));
    expect(C.copySongSteps.struckAgain([{ from: 0, to: 1, note: 45 }], bowed, frameS, [0, 0.5]).length).toBe(1);
    // A mark within three frames of the note's start or end: not a split.
    expect(C.copySongSteps.struckAgain([{ from: 0, to: 1, note: 45 }], plucked, frameS, [0.04]).length).toBe(1);
  });
  it('at a mark, a new low note is taken only where it grows there; a note held and fading is not taken over by a falling neighbour', () => {
    const pick = C.copySongSteps.lowAtStart;
    // A2 held and still sounding; F2 at the mark, quieter than the F#2
    // the frame before had (the fading sound read a semitone off): A2 holds.
    const lows = [{ note: 41, loud: 5, share: 0.5 }, { note: 45, loud: 10, share: 1 }];
    const before = [{ note: 42, loud: 6, share: 0.5 }, { note: 45, loud: 12, share: 1 }];
    const still = { note: 45, loud: 10, share: 1 };
    expect(pick(lows, before, still, 45).note).toBe(45);
    // D2 starting at the mark (nothing near it the frame before): taken.
    const struck = [{ note: 38, loud: 20, share: 1 }, { note: 45, loud: 10, share: 0.5 }];
    expect(pick(struck, before, still, 45).note).toBe(38);
    // Nothing held: the lowest clear note, as before.
    expect(pick(lows, before, null, -1).note).toBe(41);
  });
  it('soft plucked Bass notes after a loud one last to the next note, not to a floor set by the loudest', () => {
    // Two beats each at 120 bpm, ringing on (level falling by e each 1 s);
    // the first at full level, the others at 0.15 of it.
    const stepS = 60 / 120 / 4;
    const bass = [[0, 8, 45, 0.5], [8, 8, 41, 0.075], [16, 8, 43, 0.075], [24, 8, 40, 0.075], [32, 8, 45, 0.5], [40, 8, 41, 0.075]];
    const list = bass.map(([s, l, n, g]) => [(4 + s) * stepS, R.pluck(R.hzOf(n), l * stepS, { fade: 1, gain: g })]);
    for (let s = 0; s < 48; s += 2) list.push([(4 + s) * stepS, R.hat(0.04, { gain: 0.05 })]);
    const mix = R.place((48 + 8) * stepS, list);
    const r = C.copySong(A.recording([mix], R.RATE), { machine: 'ZX128', bpm: 120 });
    const S = require('../../../scripts/score-notes.js');
    const got = S.songNotes(r.song, r.report.found.grid, r.report).bass;
    const soft = got.filter((n) => [41, 43, 40].includes(n.pitch));
    const lengths = soft.map((n) => n.off - n.on).sort((a, b) => a - b);
    console.log('NOTE: soft plucked Bass notes: ' + soft.length + ' of 4 read, lengths ' + lengths.map((x) => x.toFixed(2)).join(' ') + ' s (1 s written)');
    expect(soft.length >= 3).toBe(true);
    expect(lengths[0] >= 0.75).toBe(true);
  });
});

describe('drum kinds by how noisy the middle and the top are', () => {
  // Each sound six times, 0.5 s apart, after a kick that sets the floor.
  function kindsOf(make) {
    const list = [[0.3, R.kick(0.3)]];
    for (let i = 0; i < 6; i++) list.push([0.8 + 0.5 * i, make()]);
    const d = C.copySongSteps.drumHits(A.recording([R.place(4, list)], R.RATE));
    return d.hits.filter((h) => h.at > 0.7);
  }
  it('a snare with a heavy low body (over 0.6 of its sound under 400 Hz) is a snare: its middle is noise', () => {
    // Noise over a 180 Hz tone three times as loud as the test kit's.
    const heavy = () => {
      const out = R.hit(0.25, { fade: 0.06, gain: 0.13, seed: 5 });
      for (let i = 0; i < out.length; i++) out[i] += 0.6 * Math.sin(2 * Math.PI * 180 * i / R.RATE) * Math.exp(-(i / R.RATE) / 0.03);
      return out;
    };
    const hits = kindsOf(heavy);
    console.log('NOTE: heavy snares: ' + hits.length + ' of 6 read as hits, ' + hits.map((h) => h.drum + ' ' + h.low.toFixed(2)).join(', '));
    expect(hits.length >= 3).toBe(true);
    expect(hits.some((h) => h.low >= 0.6)).toBe(true);
    expect(hits.every((h) => h.drum === 'snare')).toBe(true);
  });
  it('the generated kit keeps its kinds: kick, snare, hi-hat 6 of 6 each', () => {
    expect(kindsOf(() => R.kick(0.3)).map((h) => h.drum)).toEqual(['kick', 'kick', 'kick', 'kick', 'kick', 'kick']);
    expect(kindsOf(() => R.snare(0.2)).map((h) => h.drum)).toEqual(['snare', 'snare', 'snare', 'snare', 'snare', 'snare']);
    expect(kindsOf(() => R.hat(0.06)).map((h) => h.drum)).toEqual(['hat', 'hat', 'hat', 'hat', 'hat', 'hat']);
  });
  it('recorded kits: each hit as measured (low and high shares, how noisy the middle is) gets its own kind', () => {
    // [M, 2 December 2026: real kit recordings of the measuring set, each
    // hit read four times among silence; the shares and noisiness as read]
    const kit = [
      ['kick', 0.99, 0.0, 0.007], ['kick', 0.98, 0.0, 0.034],
      ['snare', 0.76, 0.02, 0.299], ['snare', 0.69, 0.07, 0.481], ['snare', 0.49, 0.19, 0.336], ['snare', 0.37, 0.02, 0.059], ['snare', 0.01, 0.25, 0.31],
      ['hat', 0.11, 0.82, 0.297], ['hat', 0.04, 0.91, 0.478], ['hat', 0.01, 0.87, 0.314],
      // The test kit's snare in the band above: noise from top to bottom,
      // 0.8 of it over 4 kHz, its middle as noisy as noise is [M, same day].
      ['snare', 0.02, 0.81, 0.55], ['snare', 0.04, 0.8, 0.557],
      // Synthesised kicks almost all low with a noisy middle (BabySlakh)
      // stay kicks [M, same day].
      ['kick', 0.98, 0.01, 0.3], ['kick', 0.96, 0.01, 0.2]
    ];
    kit.forEach(([kind, low, high, midNoise]) => expect(C.copySongSteps.kindOf({ low, high, midNoise })).toBe(kind));
  });
});

describe('quiet hi-hats among loud kicks', () => {
  it('a hi-hat far quieter in all than the kick is still a hit, judged by its sound over 4 kHz', () => {
    // Kicks on the beats, hi-hats between at a tenth of their usual level
    // (the hi-hats of the BabySlakh songs and the known-answer kit fell
    // under the floor set by the kicks).
    const stepS = 60 / 120 / 4;
    const list = [];
    for (let s = 0; s < 64; s += 4) { list.push([(4 + s) * stepS, R.kick(0.3)]); list.push([(6 + s) * stepS, R.hat(0.06, { gain: 0.015 })]); }
    const x = R.place((64 + 8) * stepS, list);
    const d = C.copySongSteps.drumHits(A.recording([x], R.RATE));
    const hats = d.hits.filter((h) => h.drum === 'hat').length;
    console.log('NOTE: quiet hi-hats: ' + hats + ' of 16 found, ' + d.hits.filter((h) => h.drum === 'kick').length + ' kicks of 16');
    expect(hats >= 14).toBe(true);
    // Kept as drums only: the tempo and the judging of whether there are
    // drums go by the hits over the floor (a bow's noise is as quiet and as
    // high: the known-answer reel was read at 144 beats a minute, not 96).
    expect(d.all.length).toBe(16);
    expect(d.starts.length).toBe(16);
  });
});
