// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EXP-012, FMT-001, VCH-008, VCH-010. PT3 for every song that fits it
// cleanly (roadmap M5.10, ADR-0016): a song PT3 can play exactly gets a
// file whose frames, read back and played, are the same as the app's on
// every frame, measured here on our own; a song it cannot is refused with
// each reason and nothing is written; no file is ever written with a frame
// that differs; a song of cells PT3 can hold is written byte for byte as
// before; and each step of the fitter, broken on purpose, is caught.
// "Exactly" is the round trip of docs/specs/pt3-spec.md section 10 (D0k,
// 25 November 2026): everything equal frame for frame, except that a tone
// period may differ from the app's by no more than the leftover tuning
// error of section 16.1, which the export reports.
'use strict';
const fs = require('node:fs');
const crypto = require('node:crypto');
const { describe, it, expect, load } = require('../../helpers/harness.js');
const pieces = require('../../../scripts/make-four-parts-pieces.js');
const App = load('src/formats/pt3-fit.js');
load('src/presets/sound-library.js');
const { formats, core } = App;
const LIB = App.presets.library.sounds;

// The scene's features switched off (pt3-fit.js FEATURES): the fit in samples alone.
const NO_FEATURES = { volume: false, slide: false, portamento: false, volumeSlide: false, toneAcc: false, offsetAcc: false, noiseBase: false, envelopeSlide: false, onOff: false, oneEffect: false };
const hash = (b) => crypto.createHash('sha256').update(Buffer.from(b)).digest('hex').slice(0, 16);
const clone = (x) => JSON.parse(JSON.stringify(x));

// ---- the judge, written again here from ADR-0016's definition --------------
const tone = (r, c) => (r[2 * c] | (r[2 * c + 1] << 8)) & 0xfff;
const env = (r) => r[11] | (r[12] << 8);
const heard = (r, c) => (r[8 + c] & 0x10) !== 0 || (r[8 + c] & 15) > 0;
const bit = (r, b) => (r[7] & b) === 0;
const shape = (s) => (s === 0xff ? -1 : s < 4 ? 9 : s < 8 ? 15 : s);
const centsApart = (a, b) => Math.abs(1200 * Math.log2(a / b));
// allowed: the cents a tone period may differ by (PT3's own tuning); 0 for exact.
// -> the frames that are the same; same.cents is the largest difference in
// pitch among them.
function sameFrames(want, got, allowed) {
  let same = 0;
  let inStep = true;
  let largest = 0;
  for (let f = 0; f < want.length; f++) {
    const a = want[f];
    const b = got[f];
    if (!b) continue;
    if (shape(a[13]) !== shape(b[13])) inStep = false;
    else if (shape(a[13]) >= 0 || env(a) !== env(b)) inStep = env(a) === env(b);
    let ok = true;
    let usesEnv = false;
    let usesNoise = false;
    let apart = 0;
    for (let c = 0; c < 3 && ok; c++) {
      if (!heard(a, c) && !heard(b, c)) continue;
      const ea = (a[8 + c] & 0x10) !== 0;
      ok = heard(a, c) && heard(b, c) && ea === ((b[8 + c] & 0x10) !== 0) && bit(a, 1 << c) === bit(b, 1 << c) && bit(a, 8 << c) === bit(b, 8 << c) &&
        (ea || (a[8 + c] & 15) === (b[8 + c] & 15));
      if (ok && bit(a, 1 << c) && tone(a, c) !== tone(b, c)) {
        const d = centsApart(tone(a, c), tone(b, c));
        ok = allowed > 0 && d <= allowed + 1e-9;
        if (ok) apart = Math.max(apart, d);
      }
      usesEnv = usesEnv || ea;
      usesNoise = usesNoise || bit(a, 8 << c);
    }
    if (ok && usesNoise && (a[6] & 31) !== (b[6] & 31)) ok = false;
    if (ok && usesEnv && (env(a) !== env(b) || !inStep)) ok = false;
    if (ok) { same++; largest = Math.max(largest, apart); }
  }
  sameFrames.cents = largest;
  return same;
}

// The leftover error, worked out here again: the app's notes the frames
// play (the note nearest each heard tone period), and over the four
// tables in both sets (3.3 the older, 3.6 the newer; table 1 the same in
// both) and every shift from -12 to +12 that keeps them within C-1 to
// B-8, the smallest largest distance in cents (D0k, 8 December 2026,
// replacing pt3-spec.md section 16.1's "nearest on average, in the four
// tables a 3.6 file has"). A table that is the machine's own tuning
// leaves 0, and then every period must be exact.
function leftover(frames, machine) {
  const clock = core.CLOCKS[machine || 'ZX128'];
  const app = (n) => Math.round(clock / (16 * 440 * Math.pow(2, (n - 69) / 12)));
  const used = new Set();
  for (const r of frames) {
    for (let c = 0; c < 3; c++) {
      if (!heard(r, c) || !bit(r, 1 << c)) continue;
      let best = 21;
      for (let n = 21; n <= 119; n++) if (centsApart(app(n), tone(r, c)) < centsApart(app(best), tone(r, c))) best = n;
      used.add(best);
    }
  }
  const notes = [...used];
  if (!notes.length) return 0;
  let best = null;
  for (const key of ['0-new', '1', '2-new', '3-new', '0-old', '2-old', '3-old']) {
    const periods = formats.PT3_NOTE_TABLES[key];
    for (let shift = -12; shift <= 12; shift++) {
      if (notes.some((n) => n + shift < 24 || n + shift > 119)) continue;
      const largest = Math.max(...notes.map((n) => centsApart(periods[n + shift - 24], app(n))));
      if (best === null || largest < best) best = largest;
    }
  }
  return best === null ? 0 : best;
}

// A written file: reads back with no repair, inside every PT3 limit, and
// plays the wanted frames on every frame, apart from PT3's own tuning: a
// tone period differs by no more than section 16.1's leftover error on
// `machine`, and the export reports that difference, as measured here.
function playsExactly(result, want, machine) {
  expect(result.ok).toBe(true);
  expect(result.files).toEqual([result.bytes]);
  const bytes = result.bytes;
  expect(bytes.length).toBeLessThanOrEqual(65535);
  expect(formats.isPT3(bytes)).toBe(true);
  const r = formats.importPT3(bytes);
  expect(r.ok).toBe(true);
  expect(r.report.warnings).toEqual([]);
  const s = r.song;
  expect(s.samples.length).toBeLessThanOrEqual(31);
  expect(s.ornaments.length).toBeLessThanOrEqual(16);
  for (const x of s.samples) expect(core.instrumentForm.linesOf(x).frames.length).toBeLessThanOrEqual(64);
  for (const x of s.ornaments) expect(x.steps.length).toBeLessThanOrEqual(64);
  expect(s.patterns.length).toBeLessThanOrEqual(85);
  expect(s.positions.length).toBeLessThanOrEqual(255);
  for (const p of s.patterns) expect(p.rows).toBeLessThanOrEqual(100);
  expect(core.pt3Compatibility(s).compatible).toBe(true);
  const got = core.sequenceSong(s).frames;
  // A song still in its PT3 file's own table plays every period exactly.
  const allowed = result.tuning ? leftover(want, machine) : 0;
  expect(sameFrames(want, got, allowed)).toBe(want.length);
  const played = sameFrames.cents;
  expect(played <= allowed + 1e-9).toBe(true);
  // A buzz keeps its exact tone: its tone and its envelope are set to each
  // other, and only the tone would move.
  want.forEach((a, f) => {
    for (let c = 0; c < 3; c++) if ((a[8 + c] & 0x10) && bit(a, 1 << c)) expect(tone(got[f], c), `buzz tone, frame ${f}`).toBe(tone(a, c));
  });
  if (!result.tuning) {
    expect(played).toBe(0);
    expect(result.notes[result.notes.length - 1]).toEqual({ id: 'fits', values: {} });
    return;
  }
  expect(result.tuning.largestCents).toBeCloseTo(allowed, 9);
  expect(result.tuning.playedCents).toBeCloseTo(played, 9);
  expect(result.report.cents).toBeCloseTo(played, 9);
  // The report: the tuning first, as the cells path says it; then that it fits.
  const said = result.notes.filter((n) => n.id === 'tuning' || n.id === 'tuning-unmoved');
  if (result.tuning.shift !== 0 || Math.round(played) > 0) {
    expect(said.length).toBe(1);
    expect(result.notes[0]).toBe(said[0]);
    expect(said[0].values.c).toBe(Math.round(played));
    expect(said[0].values.t).toBe(result.tuning.table);
    expect(result.warnings[0]).toContain('Largest difference in pitch: ' + Math.round(played) + ' cent');
  } else expect(said).toEqual([]);
  expect(result.notes[result.notes.length - 1]).toEqual({ id: 'fits', values: {} });
}

// A refused song: nothing written; the reasons between not-fit and not-fit-next.
function refusedFor(result, reasons) {
  expect(result.ok).toBe(false);
  expect(result.bytes).toBe(undefined);
  expect(result.files).toBe(undefined);
  expect(result.reasons).toEqual(reasons);
  expect(result.notes).toEqual([{ id: 'not-fit', values: {} }].concat(reasons, [{ id: 'not-fit-next', values: {} }]));
}

// What the app plays of a song for a PT3 player: the first chip, once.
const appFrames = (song) => core.sequenceSong(song).frames;

// ---- songs written in Simple view ---------------------------------------------
// The listening pieces' tune, bass, chords and Rock 2's drums, as notes in a
// block's parts (one row a step, 6 frames a row), as Simple view writes them.
const M = pieces.material;
const STEP = pieces.STEP;
const rowsOf = (list) => list.filter((n) => n.on < 384).map((n) => ({ row: n.on / STEP, length: (n.off - n.on) / STEP, note: n.midi }));
function block(o) {
  const opts = o || {};
  const parts = { tune: rowsOf(M.tuneNotes()), bass: rowsOf(M.bassNotes()), chords: [], drums: [] };
  for (const c of M.chordNotes()) if (c.on < 384) for (const note of c.chord) parts.chords.push({ row: c.on / STEP, length: (c.off - c.on) / STEP, note });
  const rock2 = { kick: 'X..x..x.X..x....', snare: '....X.......X...', hat: 'xoxoxoxoxoxoxoxo' };
  const level = { X: 3, x: 2, o: 1 };
  for (let bar = 0; bar < 4; bar++) {
    for (const [drum, line] of Object.entries(rock2)) {
      line.split('').forEach((ch, step) => { if (level[ch]) parts.drums.push({ row: bar * 16 + step, drum, level: level[ch] }); });
    }
  }
  if (opts.moves) parts.tune = parts.tune.map((n, i) => ({ ...n, moves: [{ vibrato: true }, { slideIn: true }, { fadeOut: true }, {}][i % 4] }));
  if (opts.transpose) for (const k of ['tune', 'bass', 'chords']) parts[k] = parts[k].map((n) => ({ ...n, note: n.note + opts.transpose }));
  for (const k of opts.leave || []) delete parts[k];
  if (opts.parts) Object.assign(parts, opts.parts);
  return { rows: 64, channels: App.core.songChips.cellsFrom([0, 1, 2].map(() => new Array(64).fill(null))), parts };
}
function simpleSong(o) {
  const opts = o || {};
  const s = core.createSong({ title: 'Simple', rows: 64, target: { machine: opts.machine || 'ZX128' } });
  s.speed = STEP;
  s.patterns = (opts.blocks || [{}]).map(block);
  s.positions = opts.positions || s.patterns.map((_, i) => i);
  if (opts.sounds) {
    s.partSounds = {};
    for (const [part, id] of Object.entries(opts.sounds)) {
      s.partSounds[part] = part === 'drums' ? id : typeof id === 'string' ? { id, name: LIB[id].name, sound: LIB[id].sound } : id;
    }
  }
  // Measured with the earlier part defaults and Rock kit: a part with no
  // sound chosen keeps them, as a song saved before the re-voice does.
  const was = App.presets.earlierPartSounds;
  s.partSounds = s.partSounds || {};
  ['tune', 'chords', 'bass'].forEach((p) => { if (!s.partSounds[p]) s.partSounds[p] = { id: was[p].id, name: was[p].name, sound: JSON.parse(JSON.stringify(was[p].sound)) }; });
  if (!s.partSounds.drums) s.partSounds.drums = was.drums.kit;
  require('../../helpers/song-held.js').held(global.App.core, s);
  expect(core.validateSong(s)).toEqual({ ok: true, errors: [] });
  return s;
}
// Each on the 128K and on the Pentagon, with what it was measured to be on
// 8 December 2026 [M], with lines split where an envelope starts or a
// sound changes inside a row and samples shared as tails (PT3 as widely
// as possible, D0k, 8 December 2026): true if PT3 plays it exactly, else
// the samples it still needs (PT3 holds 31). Before, measured 25 November
// and 1 December 2026 [M]: refused on the 128K for 48, 52 and 34 samples
// (two blocks played twice; sounds chosen; Tune, Bass and Chords), on the
// Pentagon for 58, 50, 35 and 47 (the same and the buzz lead and bass).
// (Before that rule, when every tone period had to be equal, on the 128K:
// four parts 64, played twice 103, chosen sounds 69, buzz lead and bass 66,
// Tune, Bass and Chords 41; on the Pentagon four parts fitted.)
// The chosen sounds' song needed 52 on the 128K until its three sounds were
// tuned to the style palettes' rules (8 December 2026 [M]: 49; on the
// Pentagon still 50), and 52 again when D0k's marks sent the Vibrato lead
// and the Saw buzz bass back to their designs (the same day [M]).
// With channel volume sharing samples between levels (ADR-0033, measured 8
// December 2026 [M]), the two refused on the Pentagon for 33 and 46
// samples fit, every frame exact.
const SONGS = {
  'four parts': [{}, true, true],
  'four parts, two blocks played twice': [{ blocks: [{}, { transpose: 2 }], positions: [0, 1, 0, 1] }, true, true],
  'sounds chosen, with vibrato, slide in and fade out': [{ blocks: [{ moves: true }], sounds: { tune: 'vibratoLead', bass: 'sawBuzzBass', chords: 'coldPad', drums: 'chip' } }, true, true],
  // On the 128K this song was refused for 32 samples until the buzz tuning
  // limit: the Saw lead's notes from C4 up now play its Lite all through,
  // and the song fits [M, 1 December 2026]. The Pentagon's periods differ,
  // and there it is still refused.
  'a buzz lead and a buzz bass (the Lite version where the other has the buzz)': [{ sounds: { tune: 'sawLead', bass: 'roundBuzzBass' } }, true, true],
  'Tune, Bass and Chords': [{ blocks: [{ leave: ['drums'] }] }, true, true],
  'Tune and Drums': [{ blocks: [{ leave: ['bass', 'chords'] }] }, true, true],
  'Tune and Bass': [{ blocks: [{ leave: ['chords', 'drums'] }] }, true, true],
};
const MACHINES = { ZX128: '128K', PENTAGON: 'Pentagon' };
const SIMPLE = {};
for (const [name, [opts, on128, onPentagon]] of Object.entries(SONGS)) {
  SIMPLE[name] = [opts, on128];
  SIMPLE[name + ', on the Pentagon'] = [{ ...opts, machine: 'PENTAGON' }, onPentagon];
}

// The listening pieces PT3 plays exactly, as measured on 25 November 2026
// [M] under the round trip of pt3-spec.md section 10 (27 of 52 before,
// when every tone period had to be equal); the others need more than 31
// samples, except 08b, whose envelope starts again on every frame. The
// fitter may fit more, never fewer.
const PIECES_REFUSED = ['04a', '06c', '08b', '10e', '10f', '13', '20c'];
const PIECES_THAT_FIT = pieces.buildPieces().map((p) => p.id).filter((id) => !PIECES_REFUSED.includes(id));

describe('the listening pieces (batches 01 to 07): PT3 where it plays them exactly, never otherwise', () => {
  const all = pieces.buildPieces();
  for (const p of all) {
    it(`piece ${p.id}: ${PIECES_THAT_FIT.includes(p.id) ? 'fits, and its file plays every frame exactly' : 'is refused with its reasons, or fits exactly'}`, () => {
      const r = formats.fitFramesPT3(p.chips[0], { rowFrames: STEP, rowsPerPattern: 64, title: 'Piece ' + p.id, nearest: false });
      if (PIECES_THAT_FIT.includes(p.id)) expect(r.ok).toBe(true);
      if (r.ok) playsExactly(r, p.chips[0]);
      else {
        refusedFor(r, r.reasons);
        expect(r.reasons.length > 0).toBe(true);
        if (p.id === '08b') expect(r.reasons.map((x) => x.id)).toEqual(['reason.between-lines']);
        else expect(r.reasons).toEqual([{ id: 'reason.samples', values: { n: r.report.samples, max: 31 } }]);
      }
    });
  }
  it('the share that fits, for the figures register', () => {
    const fit = all.filter((p) => formats.fitFramesPT3(p.chips[0], { nearest: false }).ok).length;
    expect(fit).toBeGreaterThanOrEqual(PIECES_THAT_FIT.length);
    expect(PIECES_THAT_FIT.length).toBe(45);
    console.log(`NOTE: PT3, listening pieces that fit exactly on the 128K: ${fit} of ${all.length}`);
  });
});

// The listening pieces are made for the 128K (four-parts-listening.md).
// The same pieces made at the Pentagon's clock and frame rate, for the
// figures register: there note table 2 is the machine's own tuning, so
// nothing is left over and every period must be exact. Measured on 25
// November 2026 [M]: 17 of 52 fit; the chords' wobble repeats less neatly
// at 48.83 frames a second, so more samples are needed than on the 128K.
const PENTAGON_PIECES_THAT_FIT = ['02', '02b', '05', '05b', '10', '10b', '10c', '10d', '11', '11c', '12', '22a', '22b', '22c', '23a', '23b', '23c'];
function piecesOn(machine) {
  const Module = require('node:module');
  const file = require.resolve('../../../scripts/make-four-parts-pieces.js');
  const source = fs.readFileSync(file, 'utf8');
  const from = "const MACHINE = 'ZX128';";
  expect(source.split(from).length - 1).toBe(1);
  const m = new Module(file, module);
  m.filename = file;
  m.paths = Module._nodeModulePaths(require('node:path').dirname(file));
  m._compile(source.replace(from, `const MACHINE = '${machine}';`), file);
  return m.exports.buildPieces();
}
describe('the listening pieces made for the Pentagon: PT3 where it plays them exactly, never otherwise', () => {
  it('every piece fits with every period exact, or is refused; the share that fits', () => {
    const all = piecesOn('PENTAGON');
    const fit = [];
    for (const p of all) {
      const r = formats.fitFramesPT3(p.chips[0], { rowFrames: STEP, rowsPerPattern: 64, machine: 'PENTAGON', nearest: false });
      if (r.ok) {
        playsExactly(r, p.chips[0], 'PENTAGON');
        expect(r.tuning.playedCents).toBe(0);
        fit.push(p.id);
      } else refusedFor(r, r.reasons);
    }
    for (const id of PENTAGON_PIECES_THAT_FIT) expect(fit, id).toContain(id);
    console.log(`NOTE: PT3, listening pieces that fit exactly on the Pentagon: ${fit.length} of ${all.length}`);
  });
});

describe('songs written in Simple view: PT3 where it plays them exactly, never otherwise', () => {
  for (const [name, [opts, want]] of Object.entries(SIMPLE)) {
    it(`${name}: ${want === true ? 'fits, and its file plays every frame exactly' : `refused: it needs ${want} samples`}`, () => {
      const song = simpleSong(opts);
      const r = formats.exportPT3Any(song, { nearest: false });
      expect(r.report.path).toBe('fitted');
      if (want === true) playsExactly(r, appFrames(song), opts.machine);
      else refusedFor(r, [{ id: 'reason.samples', values: { n: want, max: 31 } }]);
    });
  }

  it('a block played three times is one pattern played three times', () => {
    const song = simpleSong({ blocks: [{ leave: ['chords', 'drums'] }], positions: [0, 0, 0] });
    // Each block whole (bars: false):
    const r = formats.exportPT3Any(song, { bars: false });
    playsExactly(r, appFrames(song));
    const back = formats.parsePT3(r.bytes);
    expect(back.positions.length).toBe(3);
    expect(back.patterns.length).toBeLessThanOrEqual(2);   // the first time may differ: nothing sounds before it
    // With bar sharing (EXP-008): plays exactly, never larger.
    const barred = formats.exportPT3Any(song);
    playsExactly(barred, appFrames(song));
    expect(barred.bytes.length).toBeLessThanOrEqual(r.bytes.length);
  });

  it('the export does not change the song', () => {
    const song = simpleSong({ sounds: { bass: 'sawBuzzBass' } });
    const before = clone(song);
    formats.exportPT3Any(song);
    expect(song).toEqual(before);
  });

  it('the share that fits, for the figures register', () => {
    for (const machine of Object.keys(MACHINES)) {
      const names = Object.keys(SIMPLE).filter((n) => (SIMPLE[n][0].machine || 'ZX128') === machine);
      const fit = names.filter((n) => formats.exportPT3Any(simpleSong(SIMPLE[n][0])).ok).length;
      console.log(`NOTE: PT3, Simple test songs that fit exactly on the ${MACHINES[machine]}: ${fit} of ${names.length}`);
      expect(fit).toBe(names.filter((n) => SIMPLE[n][1] === true).length);
    }
  });
});

describe('a song of cells PT3 can hold is written byte for byte as before (the present exporter)', () => {
  // The bytes the exporter wrote before M5.10 [M: 25 November 2026].
  const PINNED = {
    'enchanted_woods.pt3': '43473b54681fbeb4', 'moonlight.pt3': 'e15e851a99de1b4e', 'proper_summer.pt3': '70ead430850eeb8a',
    'summer.pt3': '810d7a0ea513671e', 'timeup.pt3': '097ac9e6f5172c90', 'under_the_sun.pt3': '94bfa595710c5a15',
    tones: '5cdfd0945495f114', 'noise-drums': '00ca5c96ea8cb0b7', 'envelope-bass': '645026ff17f70b72', ornaments: 'fad6ba8ebc8d83bf', effects: 'b235d1d0aec8e99f',
  };
  for (const [name, want] of Object.entries(PINNED)) {
    it(`${name}: the same bytes, by the cells path`, () => {
      const song = name.endsWith('.pt3') ? formats.parsePT3(fs.readFileSync('tests/golden/pt3/' + name)) : require('../../helpers/song-held.js').held(global.App.core, JSON.parse(fs.readFileSync(`tests/golden/fixtures/${name}.song.json`, 'utf8')));
      // Each block whole and every stream written (bars: false): the bytes as before.
      const r = formats.exportPT3Any(song, { bars: false });
      expect(hash(r.bytes)).toBe(want);
      expect(r.files).toEqual([r.bytes]);
      expect(r.report).toEqual({ path: 'cells', fits: true, bars: null });
      // A PT3 song keeps its own note table: every frame plays exactly.
      if (name.endsWith('.pt3')) expect(sameFrames(appFrames(song), core.sequenceSong(formats.parsePT3(r.bytes)).frames, 0)).toBe(appFrames(song).length);
      // With bar sharing (EXP-008, the default): never larger, and every frame as that file.
      const barred = formats.exportPT3Any(song);
      expect(barred.report.path).toBe('cells');
      expect(barred.bytes.length).toBeLessThanOrEqual(r.bytes.length);
      const whole = core.sequenceSong(formats.parsePT3(r.bytes)).frames;
      expect(sameFrames(whole, core.sequenceSong(formats.parsePT3(barred.bytes)).frames, 0)).toBe(whole.length);
    });
  }
});

// ---- each kind of misfit ------------------------------------------------------
// One short pattern played 300 times.
function manyPositions() {
  const s = core.createSong({ rows: 2 });
  s.speed = 3;
  s.patterns[0].channels['1A'][0] = { note: 60, sample: 0 };
  s.positions = new Array(300).fill(0);
  require('../../helpers/song-held.js').held(global.App.core, s);
  return s;
}
// 90 short patterns, each its own note.
function manyPatterns() {
  const s = core.createSong({ rows: 2 });
  s.speed = 3;
  s.patterns = Array.from({ length: 90 }, (_, p) => {
    const pat = { rows: 2, channels: App.core.songChips.cellsFrom([[null, null], [null, null], [null, null]]) };
    pat.channels['1A'][0] = { note: 30 + p, sample: 0 };
    return pat;
  });
  s.positions = s.patterns.map((_, p) => p);
  require('../../helpers/song-held.js').held(global.App.core, s);
  return s;
}
// 33 notes, a line each with a silent line after it, each its own pitch on
// its last frame (all inside one semitone, so no ornament can tell them
// apart, and no note plays what another does): 33 samples.
function manySounds() {
  const frames = [];
  for (let k = 0; k < 33; k++) {
    for (let i = 0; i < 12; i++) {
      const p = i === 5 ? 3000 + k : 3000;
      frames.push([p & 255, p >> 8, 0, 0, 0, 0, 0, 0x3e, i < 6 ? 12 : 0, 0, 0, 0, 0, 0xff]);
    }
  }
  return frames;
}
// A block whose bass buzz starts 3 frames into each note: between lines.
const lateBuzz = () => simpleSong({ blocks: [{ leave: ['tune', 'chords', 'drums'], parts: { bass: [{ row: 0, length: 4, note: 40 }, { row: 8, length: 4, note: 43 }] } }],
  sounds: { bass: { id: 'late', name: 'Late buzz', sound: { volume: 'F', buzz: { shape: 8, from: 3 }, lite: { volume: 'F' } } } } });
// A buzz whose period moves 40 a frame in the middle of a note, with no
// start: more than a sample line's offset can move it.
function sweepingBuzz() {
  return Array.from({ length: 24 }, (_, f) => {
    const e = f < 8 ? 100 : 140;
    return [0, 0, 0, 0, 0, 0, 0, 0x3f, 0x10, 0, 0, e & 255, e >> 8, f === 0 ? 8 : 0xff];
  });
}
// 80 notes of 48 frames on one pitch at level 12, the period wobbling by 0
// to 5 above 3000 on every frame (a fixed pseudo-random run): no two rows
// alike, more lines of their own than 31 samples of 64 hold however they
// are kept together (pt3-packing.test.js) [M, 10 December 2026: 60 needed].
function wobbling() {
  let x = 12345;
  const next = () => { x = (x * 1103515245 + 12345) % 2147483648; return x >> 8; };
  const frames = [];
  for (let k = 0; k < 80; k++) {
    for (let i = 0; i < 48; i++) {
      const p = 3000 + next() % 6;
      frames.push([p & 255, p >> 8, 0, 0, 0, 0, 0, 0x3e, 12, 0, 0, 0, 0, 0xff]);
    }
  }
  return frames;
}
// 20 notes on one pitch, each its own two-step chord pattern: 20 ornaments.
function manyOrnaments() {
  const frames = [];
  const base = 3000;
  for (let k = 0; k < 20; k++) {
    for (let i = 0; i < 6; i++) {
      const p = i % 2 ? Math.round(base / Math.pow(2, (k + 1) / 12)) : base;
      frames.push([p & 255, p >> 8, 0, 0, 0, 0, 0, 0x3e, 12, 0, 0, 0, 0, 0xff]);
    }
    for (let i = 0; i < 6; i++) frames.push([0, 0, 0, 0, 0, 0, 0, 0x3f, 0, 0, 0, 0, 0, 0xff]);
  }
  require('../../helpers/song-held.js').held(global.App.core, frames);
  return frames;
}

describe('a song PT3 cannot play exactly is refused by the exact search, with the reason, and nothing is written (written as the nearest otherwise: pt3-nearest.test.js)', () => {
  // Until any short samples were kept together (10 December 2026) this was
  // manySounds(), refused for { n: 33, max: 31 }: its 33 short samples now
  // fit, kept together (pt3-packing.test.js). Still refused, with packing
  // off, as the limit's own check (below, and the quick checks).
  it('more samples than PT3 holds', () => {
    const r = formats.fitFramesPT3(wobbling(), { rowFrames: 6, nearest: false });
    refusedFor(r, [{ id: 'reason.samples', values: { n: 60, max: 31 } }]);
    expect(r.report.frames).toBe(undefined);           // refused before any file was made
    const short = formats.fitFramesPT3(manySounds(), { rowFrames: 6, nearest: false, packing: false });
    refusedFor(short, [{ id: 'reason.samples', values: { n: 33, max: 31 } }]);
  });

  it('an envelope start between lines, named by the part, where the lines are the rows alone', () => {
    const r = formats.exportPT3Any(lateBuzz(), { splits: false, nearest: false });
    refusedFor(r, [{ id: 'reason.between-lines', values: { n: 2, part: 'bass' } }]);
    expect(r.report.frames).toBe(undefined);
  });

  it('a change a sample cannot hold, found by the check', () => {
    const r = formats.fitFramesPT3(sweepingBuzz(), { rowFrames: 12, nearest: false });
    refusedFor(r, [{ id: 'reason.between-lines', values: { n: 1, part: '' } }]);
    expect(r.report.exact < r.report.frames).toBe(true);
  });

  it('a single line longer than a sample, not a repeating sound, where the lines are the rows alone', () => {
    const frames = Array.from({ length: 200 }, (_, f) => [(3000 + f) & 255, (3000 + f) >> 8, 0, 0, 0, 0, 0, 0x3e, 12, 0, 0, 0, 0, 0xff]);
    // In samples alone (the scene's features off).
    refusedFor(formats.fitFramesPT3(frames, { rowFrames: 200, splits: false, features: NO_FEATURES, nearest: false }), [{ id: 'reason.sample-length', values: { n: 1, max: 64 } }]);
    // The period rises by 1 every frame: PT3's tone slide holds it (ADR-0033), every frame exact.
    const slid = formats.fitFramesPT3(frames, { rowFrames: 200, splits: false });
    playsExactly(slid, frames);
    expect(slid.report.features).toContain('slide');
  });

  it('more positions or more patterns than PT3 holds', () => {
    refusedFor(formats.exportPT3Any(manyPositions()), [{ id: 'reason.length', values: { n: 300, max: 255 } }]);
    refusedFor(formats.exportPT3Any(manyPatterns()), [{ id: 'reason.length', values: { n: 90, max: 85 } }]);
  });

  it('a Showcase way (a faster player rate), and more than one chip', () => {
    const fast = core.createSong({ rows: 4 });
    fast.target.rate = 100;
    fast.patterns[0].channels['1A'][0] = { note: 60, sample: 0 };
    refusedFor(formats.exportPT3Any(fast), [{ id: 'reason.showcase', values: { what: 'rate' } }]);
    const next = core.createSong({ rows: 4, target: { machine: 'NEXT' } });
    refusedFor(formats.exportPT3Any(next), [{ id: 'limit.chips', values: { n: 3 } }]);
  });

  it('writePT3 throws for a refused song; something that is not a song is refused', () => {
    expect(() => formats.writePT3(manyPositions())).toThrow('PT3');
    expect(formats.exportPT3Any(null).ok).toBe(false);
    const bad = core.createSong();
    bad.speed = 0;
    expect(formats.exportPT3Any(bad).ok).toBe(false);
  });
});

describe('what fits exactly without being a plain song of cells', () => {
  it('an envelope start between lines: the line is split there, and every frame plays exactly', () => {
    const song = lateBuzz();
    const r = formats.exportPT3Any(song);
    playsExactly(r, appFrames(song));
    expect(r.report.splits).toBe(true);
  });

  it('a single line longer than a sample: split into lines a sample holds, and every frame plays exactly', () => {
    const frames = Array.from({ length: 200 }, (_, f) => [(3000 + f) & 255, (3000 + f) >> 8, 0, 0, 0, 0, 0, 0x3e, 12, 0, 0, 0, 0, 0xff]);
    // In samples alone (the scene's features off; with them a tone slide holds it, above).
    const r = formats.fitFramesPT3(frames, { rowFrames: 200, features: NO_FEATURES });
    playsExactly(r, frames);
    expect(r.report.splits).toBe(true);
  });

  it('a note PT3 cannot name (below C-1) plays at its own pitch: the sample holds the difference', () => {
    const s = core.createSong({ rows: 4 });
    s.patterns[0].channels['1A'][0] = { note: 21, sample: 0 };
    const r = formats.exportPT3Any(s);
    expect(r.report.path).toBe('fitted');
    playsExactly(r, appFrames(s));
  });

  it('a sound longer than a sample that repeats is a loop', () => {
    const frames = Array.from({ length: 600 }, (_, f) => [100, 0, 0, 0, 0, 0, 0, 0x3e, 8 + (f % 3), 0, 0, 0, 0, 0xff]);
    playsExactly(formats.fitFramesPT3(frames, { rowFrames: 200 }), frames);
    expect(() => formats.fitFramesPT3(frames, { rowFrames: 300 })).toThrow('255');
  });

  it('more than 15 chord patterns: the least used fold into their samples, and every frame stays exact', () => {
    const frames = manyOrnaments();
    const r = formats.fitFramesPT3(frames, { rowFrames: 6 });
    playsExactly(r, frames);
    expect(r.report.ornaments).toBe(15);
    expect(r.report.folded).toBe(5);
  });
});

// ---- exact apart from PT3's own tuning (pt3-spec.md section 10) ---------------
// A tune of one plain sound (no wobble, no slide) on several pitches.
const plainTune = (machine, notes) => simpleSong({
  machine,
  blocks: [{ leave: ['bass', 'chords', 'drums'], parts: { tune: (notes || [60, 62, 64, 65, 67, 69, 71, 72]).map((note, i) => ({ row: 4 * i, length: 3, note })) } }],
  sounds: { tune: { id: 'plain', name: 'Plain', sound: { volume: 'FEDC|C' } } },
});

describe("the round trip of pt3-spec.md section 10: exact apart from PT3's own tuning", () => {
  it('on the 128K from C4 to C5 the older set of table 2 is its own tuning: written as 3.3, every period exact', () => {
    const song = plainTune('ZX128');
    const r = formats.exportPT3Any(song);
    playsExactly(r, appFrames(song), 'ZX128');
    expect(r.tuning).toMatchObject({ table: 2, shift: 0, version: 3, largestCents: 0 });
    expect(r.bytes[13]).toBe(0x33);
    expect(r.notes).toEqual([{ id: 'fits', values: {} }]);
  });

  it('a song whose only difference is the reported tuning is offered and written, with one sample for a sound on several pitches', () => {
    // C6 to C7: there table 1, two semitones up, leaves the least (D0k, 8
    // December 2026: the smallest largest leftover; before, C4 to C5 did the same).
    const song = plainTune('ZX128', [84, 86, 88, 89, 91, 93, 95, 96]);
    const want = appFrames(song);
    const r = formats.exportPT3Any(song);
    playsExactly(r, want, 'ZX128');
    const got = core.sequenceSong(formats.parsePT3(r.bytes)).frames;
    // The periods are the table's, not the app's: some differ, none by more than reported.
    let differ = 0;
    want.forEach((a, f) => { if (heard(a, 0) && tone(a, 0) !== tone(got[f], 0)) differ++; });
    expect(differ > 0).toBe(true);
    expect(r.tuning).toMatchObject({ table: 1, shift: 2 });
    expect(r.report.samples).toBe(1);
    expect(r.notes[0]).toEqual({ id: 'tuning', values: { n: 2, way: 'higher', t: 1, c: Math.round(r.tuning.playedCents) } });
    // Written as PT3 notes: each app note moved by the shift.
    const back = formats.parsePT3(r.bytes);
    const written = back.patterns[0].channels['1A'].filter((c) => c && typeof c.note === 'number').map((c) => c.note);
    expect(written.slice(0, 8)).toEqual([86, 88, 90, 91, 93, 95, 97, 98]);
  });

  it("on the Pentagon the table is the machine's own tuning: nothing is left over, every period is exact, and nothing is said", () => {
    const song = plainTune('PENTAGON');
    const want = appFrames(song);
    const r = formats.exportPT3Any(song);
    playsExactly(r, want, 'PENTAGON');
    expect(r.tuning.largestCents).toBe(0);
    expect(r.tuning.playedCents).toBe(0);
    expect(r.notes.filter((n) => /^tuning/.test(n.id))).toEqual([]);
    expect(sameFrames(want, core.sequenceSong(formats.parsePT3(r.bytes)).frames, 0)).toBe(want.length);
  });

  it('the check allows a tone period to differ by no more than the reported tuning, and nothing else to differ', () => {
    const a = [100, 1, 0, 0, 0, 0, 5, 0x36, 12, 0, 0, 0, 0, 0xff];        // A: tone 356 with noise 5
    const moved = (p) => { const b = a.slice(); b[0] = p & 255; b[1] = p >> 8; return b; };
    const at = (b, allowed) => formats.comparePT3Frames([a], [b], allowed).exact;
    const cents = centsApart(356, 358);
    expect(at(moved(358), cents)).toBe(1);
    expect(formats.comparePT3Frames([a], [moved(358)], cents).cents).toBeCloseTo(cents, 9);
    expect(at(moved(358), cents - 0.01)).toBe(0);
    expect(at(moved(358), 0)).toBe(0);
    expect(at(moved(358))).toBe(0);
    const louder = a.slice(); louder[8] = 13;
    const noise = a.slice(); noise[6] = 6;
    const noTone = a.slice(); noTone[7] = 0x37;
    for (const b of [louder, noise, noTone]) expect(at(b, 50)).toBe(0);
    const buzz = [100, 1, 0, 0, 0, 0, 0, 0x3e, 0x10, 0, 0, 40, 0, 8];
    const buzzEnv = buzz.slice(); buzzEnv[11] = 41;
    expect(formats.comparePT3Frames([buzz], [buzzEnv], 50).exact).toBe(0);
  });

  it('a frame that would leave the reported tuning keeps its exact period; a song with any other difference is still refused', () => {
    // 33 sounds each on its own period inside one semitone: the tuning
    // cannot make them one, so they are still 33 samples (with packing off:
    // kept together since 10 December 2026, they fit in 31).
    refusedFor(formats.fitFramesPT3(manySounds(), { rowFrames: 6, nearest: false, packing: false }), [{ id: 'reason.samples', values: { n: 33, max: 31 } }]);
    // A slide of two semitones: every frame within the reported tuning, or exact.
    const song = simpleSong({ blocks: [{ leave: ['bass', 'chords', 'drums'], parts: { tune: [{ row: 0, length: 8, note: 84 }, { row: 16, length: 8, note: 48 }] } }],
      sounds: { tune: { id: 'slider', name: 'Slider', sound: { volume: 'F', slide: { cents: -200, frames: 6 } } } } });
    playsExactly(formats.exportPT3Any(song), appFrames(song), 'ZX128');
  });
});

// ---- each step broken on purpose is caught -----------------------------------
// Each break changes one line of the fitter (in memory only); the checks
// above, run again in short, must fail for every one.
const SOURCE = fs.readFileSync('src/formats/pt3-fit.js', 'utf8');
const BREAKS = [
  ['line lengths (speed)', "if (speed) cell.effects = (cell.effects || []).concat([{ type: 'speed', frames: row.frames }]);", "if (speed) cell.effects = (cell.effects || []).concat([{ type: 'speed', frames: row.frames + 1 }]);"],
  ['notes', 'cell.note = FIRST_NOTE + n.note;', 'cell.note = FIRST_NOTE + n.note + 1;'],
  ['volume', 'volume: env ? 0 : store.volume[levelOf(r, c)],', 'volume: env ? 0 : store.volume[Math.max(0, levelOf(r, c) - 1)],'],
  ['noise', 'noiseOffset: noise ? signed5((r[6] - (store.noiseBase ? store.noiseBase.per[f] : 0)) & 0x1f) : 0,', 'noiseOffset: 0,'],
  ['ornaments', 'cell.ornament = n.ornament >= 0 ? ornamentNumber[n.ornament] : 0;', 'cell.ornament = 0;'],
  ['samples stored once', "n.sample = store.samples.id(s, s.list.join(',') + '|' + s.loop);", 'n.sample = store.samples.id(s, String(s.list.length));'],
  ['shared only where the frames are the same', 'for (var i = 0; i < longestUse[x] && same; i++) same = played(a, i) === played(b, i);', 'same = true;'],
  ['loops', 'if (i === n) return { list: seq.slice(0, s), loop: lp };', 'if (i === n) return { list: seq.slice(0, s), loop: 0 };'],
  ['envelope starts', 'cell.envelope = { shape: start.shape, period: start.period };', 'cell.envelope = { shape: 10, period: start.period };'],
  ['envelope offsets', 'if (env && !noise) line.envOffset =', 'if (false) line.envOffset ='],
  ['starts between lines', "if (tl.rows[tl.rowAt[f]].frame !== f) { between.push({ frame: f, channel: envChannelAt(frames, f) }); continue; }", 'if (false) continue;'],
  ['31 samples', 'if (samples > SAMPLES) reasons.push', 'if (samples > SAMPLES + 100) reasons.push'],
  ['64 lines', 'var reach = n.play ? to - from : Math.min(longest(n.ids, LINES), longest(n.steps, STEPS));', 'var reach = n.play ? to - from : Math.min(longest(n.ids, 2 * LINES), longest(n.steps, STEPS));'],
  ['15 ornaments', 'if (live.length <= ORNAMENTS) return folded;', 'if (live.length <= ORNAMENTS + 5) return folded;'],
  ['255 positions', 'else if (positions > LIMIT.positions) reasons.push', 'else if (false) reasons.push'],
  ['85 patterns', 'if (patterns > LIMIT.patterns) reasons.push', 'if (false) reasons.push'],
  ['rests', "cell.note = 'off';", 'cell.note = undefined;'],
  ['the note table', 'table: table, version: version, periods: formats.pt3NoteTable(table, version).periods,', 'table: table, version: version, periods: formats.pt3NoteTable((table + 1) % 4, version).periods,'],
  ['the check', 'if (ok) { flags[f] = 1; exact++; sum += added; if (apart > largest) largest = apart; }', '{ flags[f] = 1; exact++; sum += added; if (apart > largest) largest = apart; }'],
  ['the tuning allowance in the check', 'if (d > room) ok = false;', 'if (d > room + 100) ok = false;'],
  ['the tuning allowance in the file', 'return want >= 1 && want <= 0xfff && centsApart(want, p) <= tuning.allowed + 1e-9 ? want : p;', 'return want >= 1 && want <= 0xfff ? want : p;'],
  ['a buzz keeps its exact tone', 'if (tuning.shift === null || env || !(tuning.allowed > 0)) return p;', 'if (tuning.shift === null || !(tuning.allowed > 0)) return p;'],
  ['tails (the sample position effect)', "if (n.sampleFrom) cell.effects = (cell.effects || []).concat([{ type: 'samplePosition', line: n.sampleFrom }]);", 'if (false) cell.effects = [];'],
  ['lines split inside rows', 'starts.concat(target.splits).forEach(function (f) {', '[].forEach(function (f) {'],
  ['the reported tuning', 'var said = tuning.chosen ? formats.pt3TuningReport(tuning.table, tuning.shift, made.cents, tuning.chosen) : { warnings: [], notes: [] };', 'var said = { warnings: [], notes: [] };'],
];
// The quick checks run the fitter on the song's rows alone, its samples as
// they are (ROWS_ONLY): with lines split and tails shared as well (PT3 as
// widely as possible, D0k, 8 December 2026) a finer fit can stand in for a
// broken step, and the step would go unseen. Those two have checks of
// their own below. So has any short samples kept together (10 December
// 2026; pt3-packing.test.js), off here too: with it, the "64 lines" break
// went unseen (was { splits: false, tails: false }).
const ROWS_ONLY = { splits: false, tails: false, packing: false };
const SAMPLES_ALONE = { volume: false, slide: false, portamento: false, volumeSlide: false, toneAcc: false, offsetAcc: false, noiseBase: false, envelopeSlide: false, onOff: false, oneEffect: false };
// A buzz on E2 (the 128K's period 1345, envelope 84) under a plain tune
// from C6 to C7: there the table is table 1 two up, which puts E2 at 1348,
// 3.9 cents away and inside the allowance, so a buzz moved to the table
// would show.
function buzzUnderHighTune() {
  const clock = core.CLOCKS.ZX128;
  const out = [];
  [84, 86, 88, 89, 91, 93, 95, 96].forEach((note) => {
    const p = core.periodForFrequency(core.noteToFrequency(note), clock);
    for (let i = 0; i < 12; i++) out.push([p & 255, p >> 8, 1345 & 255, 1345 >> 8, 0, 0, 0, 0x3c, i < 9 ? 12 : 0, 0x10, 0, 84, 0, i === 0 ? 8 : 0xff]);
  });
  return out;
}
// One note plays a 64-frame decay whole; 34 more play 8 frames of it each
// from a later line: 35 samples, or one and its tails.
function tailFrames() {
  const out = [];
  const line = (l) => [400 & 255, 400 >> 8, 0, 0, 0, 0, l % 32, 0x36, 15 - Math.floor(l / 5), 0, 0, 0, 0, 0xff];
  for (let l = 0; l < 64; l++) out.push(line(l));
  for (let j = 1; j <= 34; j++) for (let l = j; l < j + 8; l++) out.push(line(l));
  return out;
}
function quickChecks() {
  const failures = [];
  const attempt = (name, fn) => { try { fn(); } catch { failures.push(name); } };
  const all = pieces.buildPieces();
  for (const id of ['01', '07', '08c', '11c', '14a', '20a', '24b']) {
    attempt(id, () => { const p = all.find((x) => x.id === id); playsExactly(formats.fitFramesPT3(p.chips[0], { rowFrames: STEP, ...ROWS_ONLY }), p.chips[0]); });
  }
  attempt('Tune and Drums', () => { const s = simpleSong(SIMPLE['Tune and Drums'][0]); playsExactly(formats.exportPT3Any(s, ROWS_ONLY), appFrames(s)); });
  attempt('Pentagon', () => { const s = simpleSong(SIMPLE['four parts, on the Pentagon'][0]); playsExactly(formats.exportPT3Any(s, ROWS_ONLY), appFrames(s), 'PENTAGON'); });
  attempt('long', () => {
    const frames = Array.from({ length: 600 }, (_, f) => [100, 0, 0, 0, 0, 0, 0, 0x3e, 1 + (f % 15), 0, 0, 0, 0, 0xff]);
    playsExactly(formats.fitFramesPT3(frames, { rowFrames: 6, ...ROWS_ONLY }), frames);
  });
  attempt('ornaments', () => playsExactly(formats.fitFramesPT3(manyOrnaments(), { rowFrames: 6, ...ROWS_ONLY }), manyOrnaments()));
  attempt('buzz under a high tune', () => {
    const r = formats.fitFramesPT3(buzzUnderHighTune(), { rowFrames: 6, ...ROWS_ONLY });
    expect(r.tuning.largestCents > 0).toBe(true);
    playsExactly(r, buzzUnderHighTune());
  });
  attempt('tails', () => {
    // In samples alone: with the scene's features these frames fit without
    // tails, and that fit is kept (ADR-0034).
    const r = formats.fitFramesPT3(tailFrames(), { rowFrames: 4, features: SAMPLES_ALONE });
    expect(r.report.tails > 0).toBe(true);
    playsExactly(r, tailFrames());
  });
  // (Packing off since 10 December 2026: kept together, these fit.)
  attempt('samples', () => refusedFor(formats.fitFramesPT3(manySounds(), { rowFrames: 6, nearest: false, packing: false }), [{ id: 'reason.samples', values: { n: 33, max: 31 } }]));
  attempt('between lines', () => {
    const r = formats.exportPT3Any(lateBuzz(), { splits: false, nearest: false });
    refusedFor(r, [{ id: 'reason.between-lines', values: { n: 2, part: 'bass' } }]);
    expect(r.report.frames).toBe(undefined);
    const s = lateBuzz();
    playsExactly(formats.exportPT3Any(s), appFrames(s));
  });
  attempt('sweep', () => refusedFor(formats.fitFramesPT3(sweepingBuzz(), { rowFrames: 12, nearest: false }), [{ id: 'reason.between-lines', values: { n: 1, part: '' } }]));
  attempt('positions', () => refusedFor(formats.exportPT3Any(manyPositions()), [{ id: 'reason.length', values: { n: 300, max: 255 } }]));
  attempt('plain tune', () => { const s = plainTune('ZX128'); playsExactly(formats.exportPT3Any(s, ROWS_ONLY), appFrames(s), 'ZX128'); });
  attempt('plain high tune', () => { const s = plainTune('ZX128', [84, 86, 88, 89, 91, 93, 95, 96]); playsExactly(formats.exportPT3Any(s, ROWS_ONLY), appFrames(s), 'ZX128'); });
  attempt('the judge', () => {
    const a = [100, 1, 0, 0, 0, 0, 0, 0x3e, 12, 0, 0, 0, 0, 0xff];
    const b = a.slice(); b[0] = 110;
    expect(formats.comparePT3Frames([a], [b], 5).exact).toBe(0);
  });
  attempt('patterns', () => refusedFor(formats.exportPT3Any(manyPatterns()), [{ id: 'reason.length', values: { n: 90, max: 85 } }]));
  return failures;
}
describe('each step of the fitter, broken on purpose, is caught', () => {
  it('unbroken, every quick check passes', () => {
    expect(quickChecks()).toEqual([]);
  });
  for (const [name, from, to] of BREAKS) {
    it(`broken: ${name}`, () => {
      expect(SOURCE.split(from).length - 1, 'the line to break is there once').toBe(1);
      (0, eval)(SOURCE.replace(from, to));
      let failures;
      try { failures = quickChecks(); } finally { (0, eval)(SOURCE); }
      expect(failures.length > 0, name + ' was not caught').toBe(true);
    });
  }
});
