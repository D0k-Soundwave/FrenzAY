// SPDX-License-Identifier: GPL-3.0-or-later
// Notes played over other notes in every export (FMT-037, EDT-022, EXP-008,
// EXP-012; compact-player-spec.md 23.2 to 23.9, ADR-0023): a song with a
// note in a spare column goes through the planned-song fitter, which writes
// what each channel plays (the over notes, the hand-backs and the line
// coming back from where it has got to) as ordinary notes; the player is
// not changed and knows nothing of columns. The tests of 23.9, each named
// by its point:
//   1. library sounds as the line, an over note from frames of its attack,
//      sustain and release, for 1, 2, 7, 64 and 300 frames;
//   2. silent frames, line notes falling due while hidden, the line silent
//      or mid-release at the hand-back, an over note's release tail;
//   3. four stacked, two in one spare column, a tie;
//   4. lanes, keep totals, slides, glides, on-and-off, each column's own
//      move, the hidden line's buzz;
//   5. block boundaries, a block at two places, the loop for three passes;
//   6. a game build: an effect over an over note and its hand-back;
//   7. a song the fitter refuses goes to the stream form, exactly;
//   8. a song with no spare-column note is byte for byte as before;
//   9. the compact data size of the test songs, and how many hand-backs got
//      a sound of their own, measured (printed as NOTE lines).
// For each, on the 128K and the Pentagon: the fitter's song of cells plays
// every register of every frame as the song; the compact form by the
// player's rules plays the app's frames (the song once and the loop twice
// more); the .tap with the compact form, run in the test-only Z80 core,
// plays them too. PT3 (23.8): exactly, or not offered with its reasons.
// REQ: FMT-037, EDT-022, EXP-008, EXP-011, EXP-012, ENG-010, ENG-011.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const { appFrames } = require('../helpers/golden-songs.js');
const { same, playsTap, playsGame } = require('../helpers/player-runs.js');
const { run: runEffects, sameFrames: sameEffectFrames } = require('../helpers/effect-runs.js');
const OVER = require('../helpers/over-songs.js');
const { C4, E4, G4, B4, C5 } = OVER.NOTES;

const App = load('src/formats/game.js');
load('src/formats/compact-fit.js');
load('src/presets/sound-library.js');
load('src/core/effect-design.js');
load('src/allocator/effect-room.js');
load('src/formats/effect-bank.js');
load('src/formats/pt3.js');
load('src/formats/pt3-fit.js');
const F = App.formats;
const core = App.core;
const MACHINES = ['ZX128', 'PENTAGON'];
const lib = App.presets.library.sounds;
const clone = (x) => JSON.parse(JSON.stringify(x));

// ---- the songs -----------------------------------------------------------------

// A song of the over notes' spec on a machine.
const specSong = (o, machine) => core.onMachine(OVER.build(core, o), machine);

// 23.9 point 1: a library sound as the line (a note at the start of each
// stretch, released later), a library lead over it in a spare column from a
// frame of the line's attack, its sustain or its release, for each length
// in turn, each stretch a block of its own (a note naming a sound ends at
// its block's end, docs/02-architecture.md, "A cell naming a song sound");
// speed 2, each start and end on its own frame by `delay`; the song looping
// to its start.
const LENGTHS = [1, 2, 7, 64, 300];
const PHASES = ['attack', 'sustain', 'release'];
const LINES = ['stringSection', 'electricPiano', 'cleanGuitar', 'sawBuzzBass'];
const OVERS = { stringSection: 'squareLead', electricPiano: 'vibratoLead', cleanGuitar: 'squareLead', sawBuzzBass: 'vibratoLead' };
const attackOf = (id) => { const v = lib[id].sound.volume || ''; const bar = v.indexOf('|'); return Math.max(1, bar === -1 ? Math.min(v.length, 4) : bar); };
function librarySong(lineId, phase, machine) {
  const overId = OVERS[lineId];
  const a = attackOf(lineId);
  const song = core.createSong({ rows: 16, speed: 2, target: { machine } });
  const blank = clone(song.patterns[0]);
  song.patterns = [];
  song.palette = { name: '', sounds: [lineId, overId].map((id) => ({ id, name: lib[id].name, kind: 'tone', sound: clone(lib[id].sound) })) };
  core.addColumn(song, 0);
  const ends = [];        // each over note's written end, as a frame of the song
  let t = 0;
  for (const len of LENGTHS) {
    const s = phase === 'attack' ? 1 : phase === 'sustain' ? a + 3 : a + 6;
    const release = phase === 'release' ? a + 4 : s + len + 6;
    const rows = Math.ceil((Math.max(release, s + len) + 40) / 2);
    const p = clone(blank);
    p.rows = rows;
    Object.keys(p.channels).forEach((k) => { p.channels[k] = new Array(rows).fill(null); });
    song.patterns.push(p);
    // a cell on frame f of the block: its row, and the frame into the row by `delay`
    const put = (list, f, cell) => { list[Math.floor(f / 2)] = Object.assign(clone(cell), f % 2 ? { delay: 1 } : {}); };
    put(p.channels['1A'], 0, { note: C4, sound: { id: lineId } });
    put(p.channels['1A'], release, { note: 'release' });
    const col = core.ensureColumnList(song, p, 0, 1);
    put(col, s, { note: E4 + (len % 5), sound: { id: overId } });
    put(col, s + len, { note: 'off' });
    ends.push(t + s + len);
    t += 2 * rows;
  }
  song.positions = song.patterns.map((_, i) => i);

  require('../helpers/song-held.js').held(core, song);
  const out = core.soundForm.songAtClock(song);
  const check = core.validateSong(out);
  if (!check.ok) throw new Error('test song is not valid: ' + check.errors[0]);
  return { song: out, ends };
}

// Points 2 to 5: the sequencer's cases (tests/unit/core/over-notes.test.js), as specs.
const VIB = { note: E4, sample: 'LEAD', effects: [{ type: 'vibrato', frames: 2, depth: 40 }] };
const CASES = {
  // point 2
  'a silent frame inside an over note': { at: [{ line: { 0: { note: C4, sample: 'HOLD' } }, cols: [{ 2: { note: E4, sample: 'GATE' }, 10: { note: 'off' } }] }] },
  'one line note falling due while hidden': { at: [{ line: { 0: { note: C4, sample: 'HOLD' }, 6: { note: G4 } }, cols: [{ 2: { note: E4, sample: 'LEAD' }, 12: { note: 'off' } }] }] },
  'several line notes falling due while hidden': { rows: 48, at: [{ line: { 0: { note: C4, sample: 'HOLD' }, 12: { note: E4 }, 24: { note: G4 }, 36: { note: E4 } }, cols: [{ 10: { note: B4, sample: 'LEAD' }, 28: { note: 'off' } }] }] },
  'the line\'s last note ending before the hand-back (silent at it)': { at: [{ line: { 0: { note: C4, sample: 'HOLD' }, 5: { note: 'off' } }, cols: [{ 2: { note: E4, sample: 'LEAD' }, 8: { note: 'off' } }] }] },
  'the line mid-release at the hand-back, stepped': { at: [{ line: { 0: { note: C4, sample: 'HOLD' }, 4: { note: 'release', release: 2 } }, cols: [{ 2: { note: E4, sample: 'LEAD' }, 9: { note: 'off' } }] }] },
  'the line mid-release at the hand-back, exact': { at: [{ line: { 0: { note: C4, sample: 'HOLD' }, 4: { note: 'release', releaseFrames: 20 } }, cols: [{ 2: { note: E4, sample: 'LEAD' }, 9: { note: 'off' } }] }] },
  'an over note with a release tail': { at: [{ line: { 0: { note: C4, sample: 'HOLD' } }, cols: [{ 2: { note: E4, sample: 'LEAD' }, 6: { note: 'release', release: 4 } }] }] },
  'an over note\'s release tail over a buzz line': { at: [{ line: { 0: { note: C4, sample: 'BUZZ', envelope: { shape: 8, period: 100 } } }, cols: [{ 2: { note: E4, sample: 'LEAD' }, 6: { note: 'release', release: 4 } }] }] },
  'the over note outlasting the line\'s pluck': { at: [{ line: { 0: { note: C4, sample: 'PLUCK' } }, cols: [{ 2: { note: E4, sample: 'LEAD' }, 10: { note: 'off' } }] }] },
  'an over note with a buzz, its hand-back': { at: [{ line: { 0: { note: C4, sample: 'HOLD' } }, cols: [{ 2: { note: E4, sample: 'BUZZ', envelope: { shape: 8, period: 100 } }, 6: { note: 'off' } }] }] },
  'an over note with hiss, its hand-back': { at: [{ line: { 0: { note: C4, sample: 'HOLD' } }, cols: [{ 2: { note: E4, sample: 'NOISY' }, 6: { note: 'off' } }] }] },
  'the over note ending on a line note\'s row': { at: [{ line: { 0: { note: C4, sample: 'HOLD' }, 8: { note: G4 } }, cols: [{ 4: { note: E4, sample: 'LEAD' }, 8: { note: 'off' } }] }] },
  // point 3
  'four stacked over notes': { rows: 40, at: [{ line: { 0: { note: C4, sample: 'HOLD' } },
    cols: [{ 2: { note: E4, sample: 'LEAD' }, 26: { note: 'off' } }, { 4: { note: G4, sample: 'LEAD' }, 20: { note: 'off' } },
      { 6: { note: B4, sample: 'LEAD' }, 14: { note: 'off' } }, { 8: { note: C5, sample: 'LEAD' }, 10: { note: 'off' } }] }] },
  'two in one spare column with a gap': { rows: 24, at: [{ line: { 0: { note: C4, sample: 'HOLD' } }, cols: [{ 2: { note: E4, sample: 'LEAD' }, 6: { note: 'off' }, 12: { note: G4 }, 16: { note: 'off' } }] }] },
  'two in one spare column without a gap': { at: [{ line: { 0: { note: C4, sample: 'HOLD' } }, cols: [{ 2: { note: E4, sample: 'LEAD' }, 6: { note: G4 }, 10: { note: 'off' } }] }] },
  'a tie on the same frame': { at: [{ line: { 0: { note: C4, sample: 'HOLD' } }, cols: [{ 4: { note: E4, sample: 'LEAD' }, 12: { note: 'off' } }, { 4: { note: G4, sample: 'LEAD' }, 9: { note: 'off' } }] }] },
  // point 4
  'lanes looping at different lengths with keep totals': { at: [{ line: { 0: { note: C4, sample: 'LANES' } }, cols: [{ 3: { note: E4, sample: 'LEAD' }, 11: { note: 'off' } }] }] },
  'a slide part-way under the over note': { at: [{ line: { 0: { note: C4, sample: 'HOLD', effects: [{ type: 'slide', delay: 1, step: 3 }] } }, cols: [{ 3: { note: E4, sample: 'LEAD' }, 11: { note: 'off' } }] }] },
  'a glide part-way under the over note': { at: [{ line: { 0: { note: C4, sample: 'HOLD' }, 4: { note: G4, effects: [{ type: 'portamento', delay: 1, step: 20 }] } }, cols: [{ 3: { note: E4, sample: 'LEAD' }, 11: { note: 'off' } }] }] },
  'on-and-off part-way under the over note': { at: [{ line: { 0: { note: C4, sample: 'HOLD', effects: [{ type: 'onOff', on: 2, off: 1 }] } }, cols: [{ 3: { note: E4, sample: 'LEAD' }, 10: { note: 'off' } }] }] },
  'an over note\'s vibrato not carried onto the line': { at: [{ line: { 0: { note: C4, sample: 'HOLD' } }, cols: [{ 2: { note: E4, sample: 'LEAD', effects: [{ type: 'vibrato', frames: 1, depth: 60 }] }, 8: { note: 'off' } }] }] },
  'the line\'s own vibrato running on while hidden': { at: [{ line: { 0: { note: C4, sample: 'HOLD', effects: [{ type: 'vibrato', frames: 1, depth: 30 }] } }, cols: [{ 3: { note: E4, sample: 'LEAD' }, 9: { note: 'off' } }] }] },
  'buzz set by the hidden line while a plain over note sounds': { at: [{ line: { 0: { note: C4, sample: 'BUZZ', envelope: { shape: 8, period: 100 } }, 6: { note: G4, envelope: { shape: 10, period: 230 } } },
    cols: [{ 3: { note: E4, sample: 'LEAD' }, 10: { note: 'off' } }] }] },
  'buzz set by the hidden line while a buzzed over note sounds': { at: [{ line: { 0: { note: C4, sample: 'HOLD', envelope: { shape: 8, period: 100 } }, 6: { note: G4, envelope: { shape: 10, period: 230 } } },
    cols: [{ 3: { note: E4, sample: 'BUZZ', envelope: { shape: 12, period: 150 } }, 12: { note: 'off' } }] }] },
  // point 5
  'an over note across a block boundary': { rows: 8, at: [{ line: { 0: { note: C4, sample: 'HOLD' } }, cols: [{ 5: { note: E4, sample: 'LEAD' } }] }, { cols: [{ 3: { note: 'off' } }] }] },
  'a block at two places': { rows: 8, positions: [0, 1, 0], loop: 0, at: [{ line: { 0: { note: C4, sample: 'HOLD' } }, cols: [{ 2: { note: E4, sample: 'LEAD' }, 5: { note: 'off' } }] }, { line: { 0: { note: G4 } } }] },
  'the loop with an over note across it, moves reset': { rows: 8, loop: 1, at: [{ line: { 0: { note: C4, sample: 'HOLD' } }, cols: [{ 2: VIB }] }, {}] },
  'the loop with a vibrato line and an over note ending after the loop point': { rows: 8, loop: 1, at: [{ line: { 0: { note: C4, sample: 'HOLD', effects: [{ type: 'vibrato', frames: 1, depth: 30 }] } }, cols: [{ 6: { note: E4, sample: 'LEAD' } }] }, { cols: [{ 2: { note: 'off' } }] }] },
  'a delayed cell': { speed: 3, rows: 8, at: [{ line: { 0: { note: C4, sample: 'HOLD' } }, cols: [{ 1: { note: E4, sample: 'LEAD', delay: 1 }, 3: { note: 'off', delay: 2 } }] }] },
  'a speed change while hidden': { speed: 2, rows: 16, at: [{ line: { 0: { note: C4, sample: 'HOLD' }, 6: { note: G4 } }, b: { 4: { effects: [{ type: 'speed', frames: 3 }] } }, cols: [{ 2: { note: E4, sample: 'LEAD' }, 8: { note: 'off' } }] }] }
};

// ---- the checks ----------------------------------------------------------------

// The fitter's song of cells, the compact form by the player's rules and the
// .tap's compact form in the Z80 core, each against the app's frames.
function exportsExactly(song, machine) {
  expect(F.compactNeedsFit(song)).toBe(true);
  const fit = F.fitCompactSong(song);
  if (!fit.ok) throw new Error('the fitter refused: ' + fit.reason);
  expect(F.compactNeedsFit(fit.song)).toBe(false);
  const a = core.sequenceSong(song);
  const b = core.sequenceSong(fit.song);
  expect(b.frames.length).toBe(a.frames.length);
  same(b.frames, a.frames, 'song of cells');
  expect(b.loopFrame).toBe(a.loopFrame);
  // and round the loop: the song and two more passes (a loop that does not
  // settle is written twice, as section 11 says, so the song of cells' own
  // loop may settle where the song's is carried)
  same(appFrames(fit.song), appFrames(song), 'song of cells round the loop');
  const built = F.buildCompact(song, { target: machine });
  expect(built.ok).toBe(true);
  expect(built.report.fitted.fitted).toBe(true);
  same(built.frames, appFrames(song), 'compact form');
  expect(playsTap(song, machine, 'compact').form).toBe('compact');
  return { fit, built, played: a };
}

// One frame as heard: each channel that sounds in either, with its level (or
// the buzz), tone and hiss switches, tone period where the tone is on, the
// hiss period where hiss is on, the buzz period and shape where it is used.
function heardSame(b, a, what) {
  const sounds = (r, c) => (r[8 + c] & 0x1f) !== 0;
  let buzz = false;
  let hiss = false;
  for (let c = 0; c < 3; c++) {
    if (!sounds(a, c) && !sounds(b, c)) continue;
    const env = (a[8 + c] & 0x10) !== 0;
    expect([sounds(b, c), b[8 + c] & 0x10, (b[7] >> c) & 1, (b[7] >> (c + 3)) & 1, env ? 0 : b[8 + c] & 15], `${what} channel ${c}`)
      .toEqual([sounds(a, c), a[8 + c] & 0x10, (a[7] >> c) & 1, (a[7] >> (c + 3)) & 1, env ? 0 : a[8 + c] & 15]);
    if (!((a[7] >> c) & 1)) expect(b[2 * c] | ((b[2 * c + 1] & 15) << 8), `${what} tone ${c}`).toBe(a[2 * c] | ((a[2 * c + 1] & 15) << 8));
    if (!((a[7] >> (c + 3)) & 1)) hiss = true;
    if (env) buzz = true;
  }
  if (hiss) expect(b[6] & 31, `${what} hiss period`).toBe(a[6] & 31);
  if (buzz) expect([b[11], b[12], b[13]], `${what} buzz`).toEqual([a[11], a[12], a[13]]);
}

// The hand-backs of a song: each frame where a spare column's note's
// written length ends (an off or a release in its column) while that column
// was heard on the frame before. -> [{ frame, column }].
function handBacksOf(song, played) {
  const out = [];
  const starts = {};
  played.rows.forEach((r) => { starts[r.position + ':' + r.row] = r.frame; });
  const frameOf = (pos, row, cell) => starts[pos + ':' + row] + (cell.delay || 0);
  song.positions.forEach((pi, pos) => {
    const pat = song.patterns[pi];
    const cols = (pat.extra && pat.extra['1A']) || [];
    cols.forEach((list, j) => (list || []).forEach((cell, row) => {
      if (!cell || !(cell.note === 'off' || cell.note === 'release')) return;
      const e = frameOf(pos, row, cell);
      if (!(e > 0) || !played.columns[e - 1] || played.columns[e - 1][0].win !== j + 1) return;
      out.push({ frame: e, column: j + 1 });
    }));
  });
  return out;
}
// The notes of a song of cells on channel A, as { frame, sample }.
function notesOf(cells) {
  const played = core.sequenceSong(cells);
  const out = [];
  let sample = 0;
  played.rows.forEach((r) => {
    const cell = core.positionCells(cells.patterns[r.pattern])[0][r.row];
    if (!cell) return;
    if (cell.sample !== undefined) sample = cell.sample;
    if (typeof cell.note === 'number') out.push({ frame: r.frame + (cell.delay || 0), sample });
  });
  return out;
}
// How many hand-backs got a sound of their own in the song of cells: the
// note heard on channel A on the first frame after the 3-frame blend, whose
// sound no note starting outside every hand-back's 4 frames uses.
function ownSounds(fitSong, backs) {
  const notes = notesOf(fitSong);
  const inBack = (f) => backs.some((b) => f >= b.frame && f <= b.frame + 3);
  const shared = new Set(notes.filter((n) => !inBack(n.frame)).map((n) => n.sample));
  let own = 0;
  for (const b of backs) {
    const at = notes.filter((n) => n.frame <= b.frame + 3).pop();
    if (at && inBack(at.frame) && !shared.has(at.sample)) own++;
  }
  return own;
}
const MEASURED = [];
function measure(name, machine, song, r) {
  const backs = handBacksOf(song, r.played);
  MEASURED.push({ name, machine, data: r.built.data.length, sounds: r.fit.report.sounds, backs: backs.length, own: ownSounds(r.fit.song, backs) });
}

// ---- the tests -----------------------------------------------------------------

// Every Spectrum export plays the one complete player (EXP-044).
load('src/formats/mixed.js');

describe('23.9 point 1: library sounds as the line, an over note from its attack, sustain and release, for 1, 2, 7, 64 and 300 frames', () => {
  for (const machine of MACHINES) {
    for (const lineId of LINES) {
      for (const phase of PHASES) {
        it(`${lineId} under ${OVERS[lineId]}, from its ${phase}, on the ${machine}`, () => {
          const { song, ends } = librarySong(lineId, phase, machine);
          const r = exportsExactly(song, machine);
          expect(ends.length).toBe(LENGTHS.length);
          measure(`${lineId} from its ${phase}`, machine, song, r);
        });
      }
    }
  }
});

describe('23.9 points 2 to 5: the one rule\'s cases', () => {
  for (const machine of MACHINES) {
    for (const [name, spec] of Object.entries(CASES)) {
      it(`${name}, on the ${machine}`, () => {
        const song = specSong(spec, machine);
        const r = exportsExactly(song, machine);
        measure(name, machine, song, r);
      });
    }
  }

  it('the loop for three passes: the export\'s frames are the app\'s for the song and two more passes of the loop', () => {
    for (const machine of MACHINES) {
      const song = specSong(CASES['the loop with an over note across it, moves reset'], machine);
      const want = appFrames(song);
      const p = core.sequenceSong(song);
      expect(want.length).toBe(p.loop.settles ? p.frames.length + 2 * (p.frames.length - p.loopFrame) : p.frames.length);
      expect(F.buildCompact(song, { target: machine }).frames.length >= want.length).toBe(true);
      playsGame(song, machine);
    }
  });
});

describe('23.9 point 6: a game build, an effect over an over note, over a hand-back and ending on a hand-back frame', () => {
  // Effects of 4 and 2 frames: tone and level, then tone and hiss.
  const EFFECTS = [
    { id: 'blip', name: 'blip', frames: [0, 1, 2, 3].map((k) => ({ volume: 14 - k, tone: 300 + 20 * k })) },
    { id: 'tick', name: 'tick', frames: [{ volume: 13, tone: 900, noise: 4 }, { volume: 9, noise: 6 }] }
  ];
  for (const machine of MACHINES) {
    it(`effects on channel A over the over note, its hand-back and the line after, on the ${machine}`, () => {
      // the over note from frame 2 to its end on frame 12; the hand-back on frames 12 to 14
      const song = specSong(CASES['one line note falling due while hidden'], machine);
      song.effects = clone(EFFECTS);
      // The compact reference's effects over its over notes (16, 23.9; EXP-044):
      // named here, as effects.test.js does.
      const r = F.buildGame(song, { target: machine, address: 32768, effectChannel: 0, form: 'compact' });
      expect(r.ok).toBe(true);
      expect(r.effects.lists).toBe(null);
      const bankLength = F.effectBank(EFFECTS).bytes.length;
      // over the over note (3 to 6); over the hand-back's start (11 to 14);
      // ending on the hand-back's middle frame (12 to 13); and over the line after (20 to 23)
      for (const calls of [{ 3: [1] }, { 11: [1] }, { 12: [2] }, { 20: [1] }, { 3: [1], 11: [2], 12: [1] }]) {
        const res = runEffects(r, song, calls, { bankLength, channel: 0 });
        sameEffectFrames(res, `${machine}, effects at ${Object.keys(calls).join(', ')}`);
      }
      // with no effect started the music is the app's on every frame
      sameEffectFrames(runEffects(r, song, {}, { bankLength, channel: 0 }), `${machine}, no effect`);
    });
  }
});

// The export no longer picks a form (EXP-044): the line that it went to the
// stream form is retired; the song now plays on the complete player.
describe('23.9 point 7: a song with over notes the fitter refuses, and plays exactly', () => {
  for (const machine of MACHINES) {
    it(`256 positions (the compact form holds 255), on the ${machine}`, () => {
      const spec = { rows: 2, positions: new Array(256).fill(0), at: [{ line: { 0: { note: C4, sample: 'HOLD' } }, cols: [{ 1: { note: E4, sample: 'LEAD' } }] }] };
      const song = specSong(spec, machine);
      expect(F.compactNeedsFit(song)).toBe(true);
      const fit = F.fitCompactSong(song);
      expect(fit.ok).toBe(false);
      expect(fit.reasonId).toBe('positions');
      const sp = F.buildSpectrum(song, { target: machine });
      expect(sp.ok).toBe(true);
      expect(sp.form).toBe('mixed');
      expect(playsTap(song, machine).form).toBe('mixed');
      // and PT3 (23.8) is not offered, the ready check naming its limit
      const p = F.exportPT3(song);
      expect([p.ok, p.offered]).toEqual([false, false]);
      expect(p.reasons).toEqual([{ id: 'reason.length', values: { n: 512, max: 255 } }]);
    });
  }
});

describe('23.9 point 8: a song with no spare-column note is byte for byte as without spare columns', () => {
  for (const machine of MACHINES) {
    it(`the compact data, the .tap, the .xay, the game binary and the PT3 file, on the ${machine}`, () => {
      // the over note's spec with its spare columns kept and emptied, against the line alone
      const spec = CASES['several line notes falling due while hidden'];
      const empty = Object.assign({}, spec, { columns: 4, at: spec.at.map((p) => ({ line: p.line, b: p.b, cols: [{}, {}, {}, {}] })) });
      const a = specSong(empty, machine);
      const b = specSong(OVER.lineAlone(spec), machine);
      expect(core.hasColumnNotes(a)).toBe(false);
      expect(F.compactNeedsFit(a)).toBe(F.compactNeedsFit(b));
      const bytes = (s) => [
        F.buildCompact(s, { target: machine }).data,
        F.exportTap(s, { target: machine, name: 'x' }).bytes,
        F.exportXay(s, { target: machine }).bytes,
        F.buildGame(s, { target: machine, address: 32768 }).bin,
        F.exportPT3(s).bytes
      ].map((x) => Buffer.from(x).toString('hex'));
      expect(bytes(a)).toEqual(bytes(b));
    });
  }
});

describe('23.8: PT3 only where the result is exact, otherwise not offered with its reasons', () => {
  for (const machine of MACHINES) {
    const names = ['one line note falling due while hidden', 'four stacked over notes', 'the line mid-release at the hand-back, exact', 'lanes looping at different lengths with keep totals', 'electricPiano from its attack'];
    for (const name of names) {
      it(`${name}, on the ${machine}`, () => {
        const song = CASES[name] ? specSong(CASES[name], machine) : librarySong('electricPiano', 'attack', machine).song;
        const r = F.exportPT3(song);
        console.log(`NOTE: PT3, ${name} on the ${machine}: ${r.ok ? 'written, ' + r.bytes.length + ' bytes' : 'not offered: ' + JSON.stringify(r.reasons)}`);
        if (!r.ok) {
          expect(r.offered).toBe(false);
          expect(r.reasons.length > 0).toBe(true);
          expect(r.bytes).toBe(undefined);
          return;
        }
        expect(r.offered).toBe(true);
        const back = F.importPT3(r.bytes);
        expect(back.ok).toBe(true);
        // every frame as heard the app's (PT3's own rule of exact: a silent
        // channel's switches and tone are not heard), every period exact
        const want = core.sequenceSong(song).frames;
        const got = core.sequenceSong(back.song).frames;
        if (r.tuning) expect(r.tuning.playedCents).toBe(0);
        expect(got.length).toBe(want.length);
        want.forEach((a, f) => heardSame(got[f], a, `PT3 file frame ${f}`));
      });
    }
  }
});

// The measurements of 23.9 point 9, printed after the songs above have run.
describe('23.9 point 9: the measured data size of the test songs (for 23.6)', () => {
  it('every test song measured', () => {
    expect(MEASURED.length).toBe(MACHINES.length * (LINES.length * PHASES.length + Object.keys(CASES).length));
    for (const m of MACHINES) {
      const on = MEASURED.filter((x) => x.machine === m);
      const sum = (k) => on.reduce((t, x) => t + x[k], 0);
      for (const x of on) console.log(`NOTE: over notes, ${x.name} on the ${m}: ${x.data} bytes of compact data, ${x.sounds} sounds, ${x.backs} hand-backs, ${x.own} with a sound of their own`);
      console.log(`NOTE: over notes on the ${m}, all ${on.length} test songs: ${sum('data')} bytes of compact data, ${sum('backs')} hand-backs, ${sum('own')} with a sound of their own`);
    }
  });
});

module.exports = { librarySong, CASES };
