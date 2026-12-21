// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EXP-012. PT3 as widely as possible (D0k, 8 December 2026): the note
// table is chosen from all four of PT3's tables in both sets (pt3-spec.md
// section 8) as the one whose largest leftover against the app's pitch is
// smallest; a song still more than 50 cents [A] from the app's pitch on
// some note is written all the same and the export names those notes and
// recommends .xay or .tap; and what made PT3 refuse a song that it can in
// fact play exactly is made to fit:
//   - an envelope start between two lines (a sound that starts as a plain
//     tone and turns to the buzz a frame or more later): the line is split
//     there, by PT3's speed effect, so the start falls on a line;
//   - more than 31 samples where a note's sounds are other samples' tails
//     (the same decay cut at another point): the note plays the longer
//     sample from that line on, by PT3's sample position effect.
// Every file is still read back by our own reader, played by our own
// sequencer and compared frame by frame; nothing is ever approximated.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/formats/pt3-fit.js');
load('src/presets/sound-library.js');
load('src/ui/export-model.js');
const { formats, core } = App;

const centsApart = (a, b) => Math.abs(1200 * Math.log2(a / b));
const TABLES = [['0-old', 0, 3], ['0-new', 0, 6], ['1', 1, 6], ['2-old', 2, 3], ['2-new', 2, 6], ['3-old', 3, 3], ['3-new', 3, 6]];

// The rule (D0k, 8 December 2026), worked out here again: over the seven distinct
// tables (table 1 is the same in both sets) and every shift from -12 to
// +12 that keeps the notes within C-1 to B-8, the smallest largest
// distance in cents between the app's pitch and the table's.
function smallestLargest(notes, period) {
  let best = Infinity;
  for (const [key] of TABLES) {
    const periods = formats.PT3_NOTE_TABLES[key];
    for (let shift = -12; shift <= 12; shift++) {
      if (notes.some((n) => n + shift < 24 || n + shift > 119)) continue;
      const largest = Math.max(...notes.map((n) => centsApart(periods[n + shift - 24], period(n))));
      if (largest < best) best = largest;
    }
  }
  return best;
}

// A file read back and played: every frame the same as `want`, a tone
// period apart by no more than `allowed` cents.
function playsExactly(r, want, allowed) {
  expect(r.ok).toBe(true);
  const back = formats.importPT3(r.bytes);
  expect(back.ok).toBe(true);
  expect(back.report.warnings).toEqual([]);
  const s = back.song;
  expect(s.samples.length).toBeLessThanOrEqual(31);
  expect(s.ornaments.length).toBeLessThanOrEqual(16);
  expect(s.patterns.length).toBeLessThanOrEqual(85);
  expect(s.positions.length).toBeLessThanOrEqual(255);
  for (const p of s.patterns) expect(p.rows).toBeLessThanOrEqual(100);
  const got = core.sequenceSong(s).frames;
  const cmp = formats.comparePT3Frames(want, got, allowed || 0);
  expect(cmp.exact).toBe(want.length);
  return s;
}

// A song of one block whose Tune part plays `notes` (one a row, 6 frames a
// row), in the song's own `periods` from note 24 where given.
function tuneSong(notes, periods) {
  const s = core.createSong({ title: 'Tuning', rows: 64, target: { machine: 'ZX128' } });
  s.speed = 6;
  const parts = { tune: notes.map((note, i) => ({ row: i * 2, length: 2, note })), bass: [], chords: [], drums: [] };
  s.patterns = [{ rows: 64, channels: App.core.songChips.cellsFrom([0, 1, 2].map(() => new Array(64).fill(null))), parts }];
  s.positions = [0];
  const was = App.presets.earlierPartSounds;
  s.partSounds = {};
  ['tune', 'chords', 'bass'].forEach((p) => { s.partSounds[p] = { id: was[p].id, name: was[p].name, sound: JSON.parse(JSON.stringify(was[p].sound)) }; });
  s.partSounds.drums = was.drums.kit;
  if (periods) s.tuning = { kind: 'table', name: 'Test tuning', firstNote: 24, periods: periods.slice() };
  require('../../helpers/song-held.js').held(global.App.core, s);
  expect(core.validateSong(s)).toEqual({ ok: true, errors: [] });
  return s;
}
const MELODY = [48, 50, 52, 53, 55, 57, 59, 60, 62, 64, 65, 67, 69, 71, 72, 74];

describe('the note table: all four tables in both sets, the smallest largest leftover', () => {
  it('for notes in the older set of table 2, that table and set, nothing left over', () => {
    const periods = formats.PT3_NOTE_TABLES['2-old'];
    const r = formats.pt3ChooseTable(MELODY, (n) => periods[n - 24]);
    expect(r.table).toBe(2);
    expect(r.version).toBe(3);
    expect(r.set).toBe('old');
    expect(r.shift).toBe(0);
    expect(r.largestCents).toBe(0);
  });

  it('for the app\'s own tuning on each machine, the smallest largest leftover there is', () => {
    for (const machine of ['ZX128', 'PENTAGON']) {
      const clock = core.CLOCKS[machine];
      const period = (n) => core.periodForFrequency(core.noteToFrequency(n), clock);
      const notes = [];
      for (let n = 36; n <= 96; n++) notes.push(n);
      const r = formats.pt3ChooseTable(notes, period);
      expect(r.largestCents, machine).toBeCloseTo(smallestLargest(notes, period), 9);
      expect([3, 6]).toContain(r.version);
    }
  });

  it('a song in the older set\'s tuning is written as version 3.3, naming that table, every period exact', () => {
    const periods = formats.PT3_NOTE_TABLES['0-old'];
    const song = tuneSong(MELODY, periods);
    const r = formats.exportPT3Any(song);
    expect(r.ok).toBe(true);
    expect(r.bytes[13]).toBe(0x33);       // version 3.3: the older note set
    expect(r.bytes[99]).toBe(0);          // note table 0
    expect(r.tuning.largestCents).toBe(0);
    playsExactly(r, core.sequenceSong(song).frames, 0);
    expect(r.notes.some((n) => n.id === 'tuning-far')).toBe(false);
  });
});

describe('a note still more than 50 cents from the app\'s pitch: written, with a warning that names it', () => {
  // A tuning of the song's own, each other note 60 cents sharp and the rest
  // 60 cents flat of equal temperament: no table and shift brings every
  // note within 50 cents.
  const clock = core.CLOCKS.ZX128;
  const periods = [];
  for (let n = 24; n < 120; n++) periods.push(core.periodForFrequency(core.noteToFrequency(n) * Math.pow(2, (n % 2 ? 60 : -60) / 1200), clock));

  it('PT3 is still written, and plays every frame within the leftover it reports', () => {
    const song = tuneSong(MELODY, periods);
    const r = formats.exportPT3Any(song);
    expect(r.ok).toBe(true);
    expect(r.tuning.largestCents > 50).toBe(true);
    playsExactly(r, core.sequenceSong(song).frames, r.tuning.largestCents);
    const far = r.notes.filter((n) => n.id === 'tuning-far');
    expect(far.length).toBe(1);
    // The notes more than 50 cents out under the chosen table and shift, lowest first.
    const table = formats.pt3NoteTable(r.tuning.table, r.tuning.version).periods;
    const want = MELODY.filter((n) => centsApart(table[n + r.tuning.shift - 24], periods[n - 24]) > 50).sort((a, b) => a - b);
    expect(want.length > 0).toBe(true);
    expect(far[0].values.notes).toEqual(want);
    expect(far[0].values.c).toBe(Math.round(r.tuning.largestCents));
  });

  it('the export dialog says so in amber, naming the notes, with the .xay and .tap recommended, in the design side\'s words, Simple and Pro alike', () => {
    // The words (D0k, 8 December 2026).
    const want = 'Some notes will be out of tune in other PT3 players: C#4, C#5 (up to 62 cents). The PT3 file is still saved. ' +
      'For exact tuning, save as .xay or .tap.';
    for (const view of ['pro', 'simple']) {
      const line = App.ui.exportModel.sentence('pt3', { id: 'tuning-far', values: { c: 62, notes: [61, 73] } }, view);
      expect(line.amber, view).toBe(true);
      expect(line.text, view).toBe(want);
    }
    expect(App.ui.hasString('pt3.export.tuning-far')).toBe(true);
  });

  it('a song within 50 cents everywhere has no such warning', () => {
    const r = formats.exportPT3Any(tuneSong(MELODY));
    expect(r.ok).toBe(true);
    expect(r.tuning.largestCents <= 50).toBe(true);
    expect(r.notes.some((n) => n.id === 'tuning-far')).toBe(false);
  });
});

// ---- register frames made here, for the fitter alone -------------------------
const blank = () => { const r = new Uint8Array(14); r[7] = 0x3f; r[13] = 0xff; return r; };
function setTone(r, c, period, level) {
  r[2 * c] = period & 0xff; r[2 * c + 1] = period >> 8;
  r[7] &= ~(1 << c);
  r[8 + c] = level;
}

describe('an envelope start between two lines: the line is split there', () => {
  // A bass that starts each note as a plain tone and turns to the buzz on
  // its second frame (as the Metal and Italo disco starters' basses do).
  function frames() {
    const out = [];
    const notes = [[478, 30], [426, 27], [379, 24], [358, 22]];
    for (let k = 0; k < 16; k++) {
      const [period, env] = notes[k % 4];
      for (let i = 0; i < 6; i++) {
        const r = blank();
        if (i === 0) setTone(r, 0, period, 13);
        else {
          setTone(r, 0, period, 0x10);
          r[11] = env; r[12] = 0;
          if (i === 1) r[13] = 10;
        }
        out.push(r);
      }
    }
    return out;
  }

  it('without the split it would be refused for the starts between lines', () => {
    const r = formats.fitFramesPT3(frames(), { rowFrames: 6, rowsPerPattern: 16, splits: false, nearest: false });
    expect(r.ok).toBe(false);
    expect(r.reasons.map((x) => x.id)).toEqual(['reason.between-lines']);
  });

  it('with it, the file plays every frame exactly, its lines shorter where the buzz starts', () => {
    const want = frames();
    const r = formats.fitFramesPT3(want, { rowFrames: 6, rowsPerPattern: 16 });
    const s = playsExactly(r, want, r.tuning ? r.tuning.largestCents : 0);
    // More lines than the 16 rows: each row is now a line of 1 frame and one of 5.
    const lines = s.positions.reduce((n, p) => n + s.patterns[p].rows, 0);
    expect(lines).toBe(32);
    expect(r.report.splits).toBe(true);
  });
});

describe('more than 31 samples, where notes play the tails of one long sound: the sample position effect', () => {
  // One note plays a 64-frame decay whole (its volume falling, its noise
  // period stepping); then 34 notes each play 8 frames of the same decay
  // from a later point (line 1, 2, 3 ... 34).
  function frames() {
    const out = [];
    const line = (l) => { const r = blank(); setTone(r, 0, 400, 15 - Math.floor(l / 5)); r[7] &= ~8; r[6] = l % 32; return r; };
    for (let l = 0; l < 64; l++) out.push(line(l));
    for (let j = 1; j <= 34; j++) for (let l = j; l < j + 8; l++) out.push(line(l));
    return out;
  }

  it('without it the song needs 35 samples, and is refused', () => {
    // In samples alone (the scene's features off, ADR-0033), and with no
    // short samples kept together (packing off: since 10 December 2026 they
    // fit that way too, below).
    const off = { volume: false, slide: false, portamento: false, volumeSlide: false, toneAcc: false, offsetAcc: false, noiseBase: false, envelopeSlide: false, onOff: false, oneEffect: false };
    const r = formats.fitFramesPT3(frames(), { rowFrames: 4, rowsPerPattern: 64, tails: false, features: off, nearest: false, packing: false });
    expect(r.ok).toBe(false);
    expect(r.reasons.map((x) => x.id)).toContain('reason.samples');
    // Kept together instead (any short samples, 10 December 2026): exact.
    const packed = formats.fitFramesPT3(frames(), { rowFrames: 4, rowsPerPattern: 64, tails: false, features: off, nearest: false });
    expect(packed.report.packed > 0).toBe(true);
    playsExactly(packed, frames(), packed.tuning ? packed.tuning.largestCents : 0);
    // With them, the noise stepping by one each frame accumulates and the
    // falling volume slides: it fits without the tails, every frame exact.
    const want = frames();
    const rich = formats.fitFramesPT3(want, { rowFrames: 4, rowsPerPattern: 64, tails: false });
    playsExactly(rich, want, rich.tuning ? rich.tuning.largestCents : 0);
  });

  it('with it, the notes share the long sample from their own line on, and every frame plays exactly', () => {
    // In samples alone, as above: with the scene's features the same frames
    // fit without tails, and that fit is kept (the features before size,
    // ADR-0034).
    const off = { volume: false, slide: false, portamento: false, volumeSlide: false, toneAcc: false, offsetAcc: false, noiseBase: false, envelopeSlide: false, onOff: false, oneEffect: false };
    const want = frames();
    const r = formats.fitFramesPT3(want, { rowFrames: 4, rowsPerPattern: 64, features: off });
    const s = playsExactly(r, want, r.tuning ? r.tuning.largestCents : 0);
    expect(s.samples.length).toBeLessThanOrEqual(31);
    let from = 0;
    for (const p of s.patterns) for (const ch of App.core.positionCells(p)) for (const cell of ch) if (cell && (cell.effects || []).some((fx) => fx.type === 'samplePosition')) from++;
    expect(from > 0).toBe(true);
    expect(r.report.tails > 0).toBe(true);
  });
});

describe('the tuning warning counts only notes held 2 frames or more; a one-frame pitch kick does not count (D0k, 8 December 2026)', () => {
  // An arpeggio from C1 to C4, each note 6 frames, in the app's own tuning
  // on the 128K, and on every third note a pitch kick up to D8 for its
  // first `kick` frames. D8 is the one note no table and shift brings
  // within 50 cents of the app's pitch here (about 71 cents in the best,
  // measured 8 December 2026 [M]); the arpeggio's notes are all within.
  const clock = core.CLOCKS.ZX128;
  const appPeriod = (n) => core.periodForFrequency(core.noteToFrequency(n), clock);
  const ARPEGGIO = [24, 28, 31, 36, 40, 43, 48, 52, 55, 60];
  const KICK = 110;
  function frames(kick) {
    const out = [];
    for (let k = 0; k < 20; k++) {
      const note = ARPEGGIO[k % ARPEGGIO.length];
      for (let i = 0; i < 6; i++) {
        const r = blank();
        setTone(r, 0, appPeriod(k % 3 === 0 && i < kick ? KICK : note), 13);
        out.push(r);
      }
    }
    return out;
  }

  it('the kick\'s note is the only one more than 50 cents out over every table, so the test means something', () => {
    const r = formats.pt3ChooseTable(ARPEGGIO.concat([KICK]), appPeriod);
    expect(r.far).toEqual([KICK]);
    expect(r.largestCents > 50).toBe(true);
  });

  it('a kick of one frame: written exactly, the leftover still reported, and no tuning warning', () => {
    const want = frames(1);
    const r = formats.fitFramesPT3(want, { rowFrames: 6, rowsPerPattern: 20 });
    playsExactly(r, want, r.tuning.largestCents);
    expect(r.tuning.largestCents > 50).toBe(true);
    expect(r.notes.some((n) => n.id === 'tuning-far')).toBe(false);
  });

  it('the same note held 2 frames: the warning names it, with its distance', () => {
    const want = frames(2);
    const r = formats.fitFramesPT3(want, { rowFrames: 6, rowsPerPattern: 20 });
    playsExactly(r, want, r.tuning.largestCents);
    const far = r.notes.filter((n) => n.id === 'tuning-far');
    expect(far.length).toBe(1);
    expect(far[0].values.notes).toEqual([KICK]);
    const table = formats.pt3NoteTable(r.tuning.table, r.tuning.version).periods;
    expect(far[0].values.c).toBe(Math.round(centsApart(table[KICK + r.tuning.shift - 24], appPeriod(KICK))));
  });
});

describe('moves: fitted like any other frames, written where PT3 plays them exactly, else refused with the reason (D0k, 8 December 2026)', () => {
  // The Tune part's notes with a vibrato on the note.
  function movedSong(notes) {
    const s = tuneSong(notes);
    s.patterns[0].parts.tune.forEach((n) => { n.move = { note: { frames: 2, depth: 6 } }; });
    expect(core.validateSong(s)).toEqual({ ok: true, errors: [] });
    expect(core.partsUseMoves(s)).toBe(true);
    return s;
  }

  it('a tune with a vibrato on every note is written and plays every frame as the app', () => {
    const song = movedSong(MELODY);
    const r = formats.exportPT3Any(song);
    expect(r.ok).toBe(true);
    playsExactly(r, core.sequenceSong(core.withInstrumentEnvelopes(song)).frames, r.tuning ? r.tuning.largestCents : 0);
  });

  it('never refused for the moves themselves: no song is turned away as "PT3 cannot hold moves"', () => {
    const r = formats.exportPT3Any(movedSong(MELODY));
    expect((r.reasons || []).map((x) => x.id)).not.toContain('limit.moves');
  });
});
