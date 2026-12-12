// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: VCH-007, VCH-010. The tool that writes the four-parts listening pieces
// (docs/design/four-parts-listening.md) by hand as register frames. D0k
// judges each way by ear from these files, so each piece must do what its
// line in section 3 says. Tests scripts/make-four-parts-pieces.js.
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const { buildPieces, SKIPPED, FRAMES, STEP, BAR, LATE, nextBatch, parseArgs, fileOf, fillChordNames, fillBassRoots } = require('../../../scripts/make-four-parts-pieces.js');

const pieces = buildPieces();
const byId = Object.fromEntries(pieces.map((p) => [p.id, p]));
const ENV = 0x10;
const toneOn = (r, c) => (r[7] & (1 << c)) === 0;
const noiseOn = (r, c) => (r[7] & (8 << c)) === 0;
const period = (r, c) => r[2 * c] | (r[2 * c + 1] << 8);

describe('the four-parts listening pieces', () => {
  it('every piece of section 3 is made or is listed as not made, with a reason', () => {
    const wanted = ['00', '01', '01b', '02', '02b', '03', '04a', '04b', '05', '05b', '06a', '06b', '06c', '07', '08a', '08b', '08c', '08d', '09',
      '10', '10b', '10c', '10d', '10e', '10f', '11', '11b', '11c', '12', '13', '14a', '14b', '14c', '14d', '15', '16a', '16b',
      '20a', '20b', '20c', '20d', '21a', '21b', '21c', '22a', '22b', '22c', '23a', '23b', '23c', '24a', '24b'];
    const made = pieces.map((p) => p.id);
    const skipped = SKIPPED.map((s) => s.id);
    for (const id of wanted) expect(made.includes(id) !== skipped.includes(id)).toBe(true);
    expect(SKIPPED).toEqual([]);
    expect(made.length + skipped.length).toBe(wanted.length);
  });

  it('each piece is the tune twice: 768 frames of 14 registers, on one chip except piece 00', () => {
    expect(FRAMES).toBe(768);
    for (const p of pieces) {
      expect(p.chips.length).toBe(p.id === '00' ? 2 : 1);
      for (const frames of p.chips) {
        expect(frames.length).toBe(FRAMES);
        for (const r of frames) {
          expect(r.length).toBe(14);
          for (const v of r) expect(v >= 0 && v <= 255).toBe(true);
        }
      }
    }
  });

  it('01 uses no buzz; 00 adds the drums on a second chip', () => {
    for (const r of byId['01'].chips[0]) {
      for (let c = 0; c < 3; c++) expect(r[8 + c] & ENV).toBe(0);
      expect(r[13]).toBe(0xFF);
    }
    const drums = byId['00'].chips[1];
    expect(drums.some((r) => noiseOn(r, 2) && r[10] > 0)).toBe(true);
    expect(drums.every((r) => r[8] === 0 && r[9] === 0)).toBe(true);
  });

  it('02: a drum takes the Chords channel while it sounds; 12 keeps only its first 2 frames', () => {
    // The hi-hat on step 2 of bar 1: noise only on B for 3 frames in 02, 2 in 12.
    const at = 2 * STEP;
    const hat = (frames, f) => noiseOn(frames[f], 1) && !toneOn(frames[f], 1);
    expect([0, 1, 2].map((k) => hat(byId['02'].chips[0], at + k))).toEqual([true, true, true]);
    expect([0, 1, 2].map((k) => hat(byId['12'].chips[0], at + k))).toEqual([true, true, false]);
    // After the hit the chord plays its tone again.
    expect(toneOn(byId['02'].chips[0][at + 3], 1)).toBe(true);
  });

  it('04a and 08: the bass is a buzz (shape 8) in tune with its note, cut at its end', () => {
    const a = byId['04a'].chips[0];
    // Bar 1, step 0: A2, buzz in B with the chord pattern's tone over it.
    expect(a[0][9]).toBe(ENV);
    expect(toneOn(a[0], 1)).toBe(true);
    expect(a[0][13]).toBe(8);
    expect(a[0][11] | (a[0][12] << 8)).toBe(63);      // A2: tone period 1008 / 16
    expect(a[1][13]).toBe(0xFF);                       // not restarted mid-note
    // Step 3: the A2 note (3 steps) has ended; B plays the chords on its own.
    expect(a[3 * STEP][9] & ENV).toBe(0);
    const b = byId['08a'].chips[0];
    expect(b[0][10]).toBe(ENV);
    expect(toneOn(b[0], 2)).toBe(false);
    expect(b[3 * STEP][10]).toBe(0);
  });

  it('08b writes the shape every frame of a buzz note; 08a only at its start', () => {
    const notes = (frames) => frames.slice(0, 3 * STEP).map((r) => r[13] === 8);
    expect(notes(byId['08a'].chips[0]).filter(Boolean).length).toBe(1);
    expect(notes(byId['08b'].chips[0]).every(Boolean)).toBe(true);
  });

  it('08c sweeps the envelope period 12% up and back; 08d has the tone one period sharp', () => {
    const c = byId['08c'].chips[0].slice(0, 3 * STEP).map((r) => r[11] | (r[12] << 8));
    expect(Math.max(...c)).toBe(71);                   // A2: 63 x 1.12 = 70.6
    expect(c[0]).toBe(63);
    expect(c[c.length - 1]).toBeLessThan(66);
    const d = byId['08d'].chips[0][0];
    expect(toneOn(d, 2)).toBe(true);
    expect(period(d, 2)).toBe(1007);
  });

  it('09: the acid tone falls 3 semitones a frame from S above A2, the buzz restarting at each step', () => {
    const f = byId['09'].chips[0];
    const semis = (r) => 12 * Math.log2(1008 / period(r, 2));
    expect(Math.round(semis(f[0]))).toBe(32);
    expect(Math.round(semis(f[1]))).toBe(29);
    expect(Math.round(semis(f[BAR * 3]))).toBe(48);
    for (let s = 0; s < 16; s++) expect(f[s * STEP][13]).toBe(8);
  });

  it('05 fits the Echo only into the gaps between the stabs, and lists every note it moves or cuts', () => {
    const p = byId['05'];
    const frames = p.chips[0];
    // Stabs: steps 0-1, 6-7 and 10-11 have the chord pattern, never the Echo.
    expect(p.notes[0]).toMatch(/^\d+ of 36 Echo notes placed/);
    expect(p.notes.slice(1).every((n) => /^Echo .* in B, (moved|cut) /.test(n) || n.includes('left out'))).toBe(true);
    // Never on a stab: steps 0-1, 6-7 and 10-11 of every bar hold the chord pattern.
    const stabSteps = [0, 1, 6, 7, 10, 11];
    for (let f = 0; f < FRAMES; f++) {
      if (stabSteps.includes(Math.floor((f % BAR) / STEP))) expect(frames[f][9]).toBeGreaterThan(0);
    }
    // Step 3 of bar 1 is a gap: the Echo of A4 sounds there.
    expect(Math.abs(period(frames[3 * STEP], 1) - 252)).toBeLessThan(4);
  });

  it('14: the Bass on C as tone plus buzz, the buzz at the note, an octave down and two octaves down', () => {
    for (const [id, ep] of [['14a', 63], ['14b', 126], ['14c', 252]]) {
      const frames = byId[id].chips[0];
      expect(frames[0][10]).toBe(ENV);
      expect(toneOn(frames[0], 2)).toBe(true);
      expect(period(frames[0], 2)).toBe(1008);           // A2's tone
      expect(frames[0][11] | (frames[0][12] << 8)).toBe(ep);
      expect(frames[0][13]).toBe(8);
      expect(frames[3 * STEP][10]).toBe(0);              // cut at the end of the note
      for (const r of frames) expect(r[8] & ENV).toBe(0);
    }
  });

  it('an Echo note may start up to one step late to find room, and the listing names it', () => {
    expect(LATE).toBe(6);
    for (const id of ['05', '11', '11b', '11c', '15']) {
      const p = byId[id];
      expect(p.notes[0]).toMatch(/^\d+ of 36 Echo notes placed \(.*; \d+ moved later\)\.$/);
      const moved = p.notes.filter((n) => /moved \d+ frames later/.test(n));
      expect(Number(/; (\d+) moved later/.exec(p.notes[0])[1])).toBe(moved.length);
      for (const n of moved) expect(Number(/moved (\d+) frames/.exec(n)[1]) <= 6).toBe(true);
    }
    // 05: the Echo of C5 (bar 1, step 7) falls on a stab; it now starts on step 8.
    expect(byId['05'].notes.some((n) => n.startsWith('Echo C5 (pass 1, bar 1, step 7) in B, moved 6 frames later'))).toBe(true);
    // 15: the Echo of G4 (bar 4, step 11) reaches the Tune's rest at step 12.
    expect(byId['15'].notes.some((n) => n.startsWith('Echo G4 (pass 1, bar 4, step 11) in A, moved 6 frames later'))).toBe(true);
  });

  it('11b counts a tail as free only below loudness 2, so it places fewer Echo notes than 11', () => {
    const placed = (id) => Number(/^(\d+) of/.exec(byId[id].notes[0])[1]);
    expect(placed('11b')).toBeLessThan(placed('11'));
  });

  it('11c plays the Chords as a pluck fading to silence (FDB97531 then 0), so tails below 2 hold Echo notes', () => {
    const p = byId['11c'];
    const frames = p.chips[0];
    // Bar 1: the chord starts at frame 0 at 10 [C: 15 x 10 / 15], is at 1 by
    // frame 7 and silent from frame 8 (no Echo note sounds until step 3).
    expect([0, 1, 2, 3, 4, 5, 6, 7, 8].map((f) => frames[f][9])).toEqual([10, 9, 7, 6, 5, 3, 2, 1, 0]);
    const placed = (id) => Number(/^(\d+) of/.exec(byId[id].notes[0])[1]);
    expect(placed('11c')).toBeGreaterThan(placed('11b'));
    expect(p.notes[0]).toMatch(/^\d+ of 36 Echo notes placed \(.*; \d+ moved later\)\.$/);
  });

  it('14d sets the tone from the buzz period, so the two lock exactly an octave apart', () => {
    const frames = byId['14d'].chips[0];
    let buzz = 0;
    for (const r of frames) {
      if (r[10] !== ENV) continue;
      buzz++;
      expect(period(r, 2)).toBe(8 * (r[11] | (r[12] << 8)));   // tone period x 2 = envelope period x 16
    }
    expect(buzz).toBeGreaterThan(0);
    expect(period(frames[0], 2)).toBe(1008);                  // A2: envelope 126, tone 1008
    expect(frames[0][11]).toBe(126);
    expect(frames[0][13]).toBe(8);
  });

  it('each render goes into the next numbered batch folder', () => {
    expect(nextBatch([], '2026-11-23')).toBe('batch-01-2026-11-23');
    expect(nextBatch(['batch-01-2026-11-23', 'notes.txt'], '2026-11-24')).toBe('batch-02-2026-11-24');
    expect(nextBatch(['batch-09-2026-11-23', 'batch-02-2026-11-23'], '2026-11-30')).toBe('batch-10-2026-11-30');
    expect(parseArgs(['--only', '05,08c'])).toEqual({ only: ['05', '08c'], copy: [] });
    expect(() => parseArgs(['--all'])).toThrow();
  });

  it('10: a hi-hat that loses the noise generator to the Snare leaves the Bass as it is', () => {
    // Bar 1, step 4 (frame 24): the Snare on B takes the noise; the hat on C
    // must not raise the Bass to the hat's loudness without its hiss.
    const ten = byId['10'].chips[0];
    const one = byId['01'].chips[0];
    expect(noiseOn(ten[24], 1)).toBe(true);
    expect(ten[24][10]).toBe(one[24][10]);
    for (let f = 0; f < FRAMES; f++) {
      if (!noiseOn(ten[f], 2)) {
        expect(ten[f][10]).toBe(one[f][10]);
        expect(period(ten[f], 2)).toBe(period(one[f], 2));
      }
    }
  });

  it('13 never plays a chord note the Tune or the Bass is holding', () => {
    // Bar 1 step 0: the Tune holds A4 and the Bass A2, so the Am chord plays C and E only.
    const frames = byId['13'].chips[0];
    const heard = new Set(frames.slice(0, 6).map((r) => period(r, 1)));
    expect(heard.size).toBe(2);
    expect(heard.has(504)).toBe(false);                // A3
    expect([...heard].sort()).toEqual([336, 424]);    // E4 and C4
  });

  it('16 moves each chord to another channel at step 8 without starting it again', () => {
    for (const [id, to] of [['16a', 2], ['16b', 1]]) {
      const frames = byId[id].chips[0];
      const before = frames[8 * STEP - 1];
      const after = frames[8 * STEP];
      expect(before[8]).toBe(after[8 + to]);       // the same loudness, carried on
      expect(toneOn(after, to)).toBe(true);
    }
  });

  // ---- Batch 04 (four-parts-listening.md section 8) ----
  it('01b: only the Bass changes, to FEEDDCCB holding at B; the Tune and the Chords are as in 01', () => {
    const b = byId['01b'].chips[0];
    const one = byId['01'].chips[0];
    // A2 on step 0, held 18 frames, loudness 14: 14 x level / 15, rounded.
    expect(b.slice(0, 18).map((r) => r[10])).toEqual([14, 13, 13, 12, 12, 11, 11, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10]);
    expect(one[17][10]).toBe(7);                       // 01 held at 7 [C: 14 x 7 / 15 = 6.5]
    expect(noiseOn(b[0], 2)).toBe(true);               // the pick, frame 0 only
    expect(noiseOn(b[1], 2)).toBe(false);
    for (let f = 0; f < FRAMES; f++) {
      for (const i of [0, 1, 2, 3, 8, 9]) expect(b[f][i]).toBe(one[f][i]);
      expect(period(b[f], 2)).toBe(period(one[f], 2));
    }
  });

  it('05b: the Flute breathes on frame 0 only; everything else is as in 05', () => {
    const b = byId['05b'];
    const five = byId['05'];
    expect(b.notes).toEqual(five.notes);               // the Echo placed exactly as in 05
    // The Tune's C5 on step 4 (frame 24), where nothing else wants the noise
    // (on frame 0 the Bass's pick has it in both).
    const at = 4 * STEP;
    expect(noiseOn(five.chips[0][at], 0) && noiseOn(five.chips[0][at + 1], 0)).toBe(true);
    expect(noiseOn(b.chips[0][at], 0)).toBe(true);
    expect(noiseOn(b.chips[0][at + 1], 0)).toBe(false);
    let fewer = 0;
    for (let f = 0; f < FRAMES; f++) {
      for (const i of [0, 1, 2, 3, 4, 5, 8, 9, 10]) expect(b.chips[0][f][i]).toBe(five.chips[0][f][i]);
      for (const c of [0, 1]) {
        if (noiseOn(b.chips[0][f], c)) expect(noiseOn(five.chips[0][f], c)).toBe(true);
        else if (noiseOn(five.chips[0][f], c)) fewer++;
      }
    }
    expect(fewer).toBeGreaterThan(0);
  });

  it('02b: only the Kick and the Snare take turns with the Chords; no hi-hats', () => {
    const b = byId['02b'].chips[0];
    const two = byId['02'].chips[0];
    // Step 2 of bar 1: a hi-hat in 02, the chord in 02b.
    expect(noiseOn(two[2 * STEP], 1) && !toneOn(two[2 * STEP], 1)).toBe(true);
    expect(toneOn(b[2 * STEP], 1)).toBe(true);
    // No frame on B is noise alone with no tone except the Snare's tail.
    for (let f = 0; f < FRAMES; f++) {
      const step = Math.floor((f % BAR) / STEP);
      if (noiseOn(b[f], 1) && !toneOn(b[f], 1)) expect([4, 5, 12, 13].includes(step)).toBe(true);
    }
    // The Kick on step 0 and the Snare on step 4 are as in 02.
    for (const f of [0, 4 * STEP]) expect(b[f]).toEqual(two[f]);
  });

  it('10b: hi-hats of 2 frames take turns with the Chords on B; the Kick and the Snare take turns with the Bass on C', () => {
    const b = byId['10b'].chips[0];
    // Step 2: a hi-hat on B for 2 frames, then the chord again.
    const at = 2 * STEP;
    const hat = (f) => noiseOn(b[f], 1) && !toneOn(b[f], 1);
    expect([0, 1, 2].map((k) => hat(at + k))).toEqual([true, true, false]);
    expect(toneOn(b[at + 2], 1)).toBe(true);
    // Step 0: the Kick on C (about 180 Hz) for its 7 frames, then the Bass's A2 from its start.
    expect(Math.abs(period(b[0], 2) - 616)).toBeLessThan(4);
    expect(b.slice(0, 7).map((r) => r[10])).toEqual([15, 15, 13, 11, 8, 5, 2]);
    expect(period(b[7], 2)).toBe(1008);
    expect(b[7][10]).toBe(14);
    expect(noiseOn(b[7], 2)).toBe(true);               // the pick again as the note restarts
    // Step 4: the Snare on C takes the noise; the hi-hat on B is silent, not a level with nothing on.
    expect(noiseOn(b[24], 2)).toBe(true);
    expect(b[24][9]).toBe(0);
    // Every frame: B never carries a drum but the hi-hat; C never carries the hi-hat.
    for (let f = 0; f < FRAMES; f++) {
      if (!toneOn(b[f], 1)) expect(b[f][9] === 0 || noiseOn(b[f], 1)).toBe(true);
    }
  });

  it('10c: piece 12 with the new Flute and the new Bass guitar; the Chords channel is 12\'s, frame for frame', () => {
    const c = byId['10c'].chips[0];
    const twelve = byId['12'].chips[0];
    const flute = byId['05b'].chips[0];        // the new Flute on A
    const bass = byId['01b'].chips[0];          // the new Bass guitar on C
    for (let f = 0; f < FRAMES; f++) {
      // B: every drum taking turns with the Chords, kept to 2 frames, as in 12.
      expect(period(c[f], 1)).toBe(period(twelve[f], 1));
      // A and C: the new sounds, pitch and loudness as in 05b and 01b.
      expect([period(c[f], 0), c[f][8]]).toEqual([period(flute[f], 0), flute[f][8]]);
      expect([period(c[f], 2), c[f][10]]).toEqual([period(bass[f], 2), bass[f][10]]);
    }
    // Every drum takes turns: step 2 is a hi-hat on B for 2 frames, then the chord.
    const hat = (f) => noiseOn(c[f], 1) && !toneOn(c[f], 1);
    expect([0, 1, 2].map((k) => hat(2 * STEP + k))).toEqual([true, true, false]);
    // Step 4: the Snare takes the noise before the hi-hat (one channel, so the Snare plays).
    expect(noiseOn(c[4 * STEP], 1)).toBe(true);
  });

  it('10d: the Echo looks in faded tails (A, then B, below 5), then gaps (C silent); with 10c\'s parts it finds none, and says why', () => {
    const d = byId['10d'];
    expect(d.notes[0]).toBe('0 of 36 Echo notes placed (0 in A, 0 in B, 0 in C; 0 moved later).');
    expect(d.notes[1]).toMatch(/plays exactly as 10c/);
    expect(d.notes[2]).toMatch(/never below loudness 5/);
    expect(d.chips).toEqual(byId['10c'].chips);
    // The measurement behind it: the Chords channel never falls below 5 in 10c.
    const c = byId['10c'].chips[0];
    expect(Math.min(...c.map((r) => r[9]))).toBe(5);
    expect(c.every((r) => r[10] > 0)).toBe(true);    // the Bass is never silent
  });

  it('10e: as 10c, but the Chords carry on after each drum, as plain Chords (01) would have sounded', () => {
    const e = byId['10e'].chips[0];
    const c = byId['10c'].chips[0];
    const plain = byId['01'].chips[0];          // the Chords alone, never interrupted
    let carried = 0;
    for (let f = 0; f < FRAMES; f++) {
      // A and C are 10c's, frame for frame.
      expect([period(e[f], 0), e[f][8], period(e[f], 2), e[f][10]]).toEqual([period(c[f], 0), c[f][8], period(c[f], 2), c[f][10]]);
      // A drum comes every 2 steps and keeps its first 2 frames: past them the
      // Chords are the uninterrupted chords.
      if (f % (2 * STEP) >= 2) {
        expect([period(e[f], 1), e[f][9]]).toEqual([period(plain[f], 1), plain[f][9]]);
        if (period(e[f], 1) !== period(c[f], 1) || e[f][9] !== c[f][9]) carried++;
      }
    }
    expect(carried).toBeGreaterThan(0);          // 10c restarted them, so the two differ
  });

  it('10f: 10e with the Echo placed as in 10d; every Echo note is accounted for', () => {
    const f10 = byId['10f'];
    expect(f10.notes[0]).toMatch(/^36 of 36 Echo notes placed \(0 in A, 36 in B, 0 in C/);
    const e = byId['10e'].chips[0];
    const x = f10.chips[0];
    for (let f = 0; f < FRAMES; f++) {
      expect([period(x[f], 0), x[f][8], period(x[f], 2), x[f][10]]).toEqual([period(e[f], 0), e[f][8], period(e[f], 2), e[f][10]]);
      // The Echo goes only where the Chords were below loudness 5.
      // (A drum with no tone leaves the old tone period in the register, unheard.)
      if (x[f][9] !== e[f][9] || (toneOn(e[f], 1) && period(x[f], 1) !== period(e[f], 1))) expect(e[f][9] < 5).toBe(true);
    }
    expect(f10.notes.filter((n) => /^Echo /.test(n)).length).toBe(36);
  });

  // ---- Batch 07 (four-parts-listening.md section 11): settings by ear.
  const cents = (nominal, got) => 1200 * Math.log2(nominal / got);
  // The Tune's A4 of bar 2 (steps 0 to 5): its tone periods frame by frame.
  const tuneA4 = (id) => Array.from({ length: 6 * STEP }, (_, k) => period(byId[id].chips[0][BAR + k], 0));
  const swing = (id, from, to) => {
    const nominal = tuneA4('20b')[0];
    const c = tuneA4(id).slice(from, to).map((x) => cents(nominal, x));
    return Math.max(...c.map(Math.abs));
  };

  it('batch 07 is 15 pieces, each on one chip, named for what it changes', () => {
    const ids = ['20a', '20b', '20c', '20d', '21a', '21b', '21c', '22a', '22b', '22c', '23a', '23b', '23c', '24a', '24b'];
    expect(ids.every((id) => byId[id] && byId[id].chips.length === 1 && byId[id].name.length > 0)).toBe(true);
    expect(byId['20b'].name).toBe('vibrato-medium');
    expect(byId['24b'].name).toBe('buzz-bass-wobble');
  });

  it('20: vibrato grows from narrow to wide, and starts at frame 4 (late: frame 14)', () => {
    const w = swing('20a', 5, 36); const m = swing('20b', 5, 36); const x = swing('20c', 5, 36);
    expect(w < m && m < x).toBe(true);
    expect(Math.abs(w - 12) < 3 && Math.abs(m - 25) < 5 && Math.abs(x - 40) < 8).toBe(true);
    expect(swing('20b', 0, 5)).toBeLessThan(1);
    expect(swing('20d', 0, 15)).toBeLessThan(1);
    expect(swing('20d', 15, 36)).toBeGreaterThan(10);
  });

  it('21: a slide in starts below the note and reaches it, over 6 frames, 3 frames, or from 200 cents', () => {
    const nominal = tuneA4('20b')[0];
    const at = (id, k) => cents(nominal, period(byId[id].chips[0][BAR + k], 0));
    expect(Math.abs(at('21a', 0) - (-100)) < 4).toBe(true);
    expect(Math.abs(at('21a', 3) + 50) < 4).toBe(true);   // periods are whole numbers
    expect(Math.abs(at('21a', 6)) < 3).toBe(true);
    expect(Math.abs(at('21b', 0) - (-100)) < 4).toBe(true);
    expect(Math.abs(at('21b', 3)) < 1).toBe(true);
    expect(Math.abs(at('21c', 0) - (-200)) < 4).toBe(true);
    expect(Math.abs(at('21c', 3) + 100) < 4).toBe(true);
  });

  it('22: Rock 2 hits at the three strengths; the Tune and the Bass are 12\'s', () => {
    const a = byId['22a'].chips[0]; const b = byId['22b'].chips[0]; const c = byId['22c'].chips[0]; const base = byId['12'].chips[0];
    // Step 1: a soft hi-hat (12 at frame 0), scaled by 10, 8, 12.
    expect([a[STEP][9], b[STEP][9], c[STEP][9]]).toEqual([8, 6, 10]);
    // Step 2: a normal hi-hat, scaled by 13, 12, 14.
    expect([a[2 * STEP][9], b[2 * STEP][9], c[2 * STEP][9]]).toEqual([10, 10, 11]);
    // Step 0: the strong Kick is the Kick as written, in all three.
    expect([a[0][9], b[0][9], c[0][9]]).toEqual([15, 15, 15]);
    for (let f = 0; f < FRAMES; f++) {
      for (const x of [a, b, c]) expect([period(x[f], 0), x[f][8], period(x[f], 2), x[f][10]]).toEqual([period(base[f], 0), base[f][8], period(base[f], 2), base[f][10]]);
    }
    expect(a.some((r, f) => r[9] !== b[f][9])).toBe(true);
  });

  it('23: Fill for me writes bass roots F2 to E3 and chord roots G3 to F#4; 23b and 23c move one octave', () => {
    expect(fillBassRoots(0)).toEqual([45, 41, 48, 43]);
    expect(fillBassRoots(-12)).toEqual([33, 29, 36, 31]);
    expect(fillChordNames(0)).toEqual([[57, 60, 64], [65, 69, 72], [60, 64, 67], [55, 59, 62]]);
    expect(fillChordNames(12).map((c) => c[0])).toEqual([69, 77, 72, 67]);
    const c10 = byId['10c'].chips[0]; const a = byId['23a'].chips[0]; const lo = byId['23b'].chips[0]; const hi = byId['23c'].chips[0];
    // 23a's Bass is 10c's (the roots coincide); its Chords differ in bars 2 and 3 only.
    for (let f = 0; f < FRAMES; f++) expect([period(a[f], 2), a[f][10]]).toEqual([period(c10[f], 2), c10[f][10]]);
    const bars = [0, 1, 2, 3].map((k) => { let diff = 0; for (let f = k * BAR; f < (k + 1) * BAR; f++) if (period(a[f], 1) !== period(c10[f], 1)) diff++; return diff; });
    expect(bars[0]).toBe(0); expect(bars[3]).toBe(0); expect(bars[1] > 0).toBe(true); expect(bars[2] > 0).toBe(true);
    // 23b: the Bass an octave down (twice the period); Chords as 23a.
    expect(Math.abs(period(lo[0], 2) / period(a[0], 2) - 2) < 0.01).toBe(true);
    for (let f = 0; f < FRAMES; f++) expect(period(lo[f], 1)).toBe(period(a[f], 1));
    // 23c: the chord an octave up (half the period); Tune and Bass as 23a.
    expect(Math.abs(period(hi[2], 1) / period(a[2], 1) - 0.5) < 0.01).toBe(true);
    for (let f = 0; f < FRAMES; f++) expect([period(hi[f], 2), hi[f][10]]).toEqual([period(a[f], 2), a[f][10]]);
  });

  it('24: the Bass is a Saw buzz bass; the Wobble moves the buzz period about 30 cents either way', () => {
    const plain = byId['24a'].chips[0]; const wob = byId['24b'].chips[0];
    expect(plain[0][10] & ENV).toBe(ENV);
    expect(toneOn(plain[0], 2)).toBe(false);
    expect(plain[0][13]).toBe(8);
    const env = (r) => r[11] | (r[12] << 8);
    const first = env(plain[0]);
    for (let f = 1; f < 18; f++) expect(env(plain[f])).toBe(first);
    const moved = []; for (let f = 0; f < 36; f++) moved.push(1200 * Math.log2(first / env(wob[f])));
    const peak = Math.max(...moved.map(Math.abs));
    expect(peak > 15 && peak < 36).toBe(true);
    expect(moved[0]).toBe(0);
  });

  it('batch 07 file names, and --copy for the pieces to judge against', () => {
    expect(fileOf(byId['20b'], 'AY')).toBe('lp-20b-vibrato-medium-ay.wav');
    expect(parseArgs(['--only', '20a', '--copy', '01b,10c,12']).copy).toEqual(['01b', '10c', '12']);
    expect(parseArgs([]).copy).toEqual([]);
  });

  it('a channel with no tone that loses the noise generator is silent', () => {
    for (const p of pieces) {
      for (const frames of p.chips) {
        for (const r of frames) for (let c = 0; c < 3; c++) {
          if (!toneOn(r, c) && !noiseOn(r, c) && !(r[8 + c] & ENV)) expect(r[8 + c]).toBe(0);
        }
      }
    }
  });
});
