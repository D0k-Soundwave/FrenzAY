// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: VCH-010, VCH-007. Sharing a channel cleanly under the buzz (10
// December 2026): the way `cleanBuzzShare`, on the buzz voice (04a), lets
// the Chords' tone share the Bass's buzz on one channel only where it is
// clean. A tone goes under the buzz only where it is a whole multiple of the
// buzz's pitch (the buzz period 16 x EP a whole number of the tone's
// periods), the tone taking that exact period when it lies within
// core.BUZZ_TUNING_CENTS of its own note; and only where the level the tone
// part asks for is within one volume step of the level the chip plays the
// gated buzz at (13 for a tone 1 to 6 times the buzz's pitch, 12 above, by
// the AY's own output table). Otherwise the buzz plays alone while the Bass
// holds its note, and the tone part has the channel at its own level where
// the Bass holds none (the two take turns). Off by default, so no song
// changes; without the buzz voice it is not applied. The pair sits on the
// Bass's own channel, C, and the Drums have B (04a puts the pair on B and the
// Drums on C): so the Bass and the Drums keep their places in the song's
// spread, and the buzz voice can be used in some blocks only.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/allocator/planner.js');

const { plan } = App.allocator;
const core = App.core;
// The pair's channel: the Bass's own, C (the Drums have B).
const B = 2;
const E1 = 28, B1 = 35, E3 = 52, B3 = 59;
const STEP = 6;

const tone = (f, c) => f[c * 2] | ((f[c * 2 + 1] & 15) << 8);
const toneOn = (f, c) => !(f[7] & (1 << c));
const buzzOn = (f, c) => (f[8 + c] & 16) !== 0;
const ep = (f) => f[11] | (f[12] << 8);

// The Bass's notes (each a list of [midi, on, off]), the Chords' chords.
// Shared chord notes (way 1) is off, as in a drone that keeps the notes the
// Bass doubles.
function input(o) {
  const parts = {
    bass: { sound: { volume: '|F' }, notes: o.bass.map(([note, on, off]) => ({ note, on, off })) },
    chords: { sound: { volume: o.pad || '|C' }, loudness: 15, speed: 1, chords: o.chords.map(([notes, on, off]) => ({ notes, on, off })) },
  };
  if (o.drums) parts.drums = o.drums;
  return { machine: o.machine || 'ZX128', length: o.length || 96, ways: { sharedChordNotes: false, ...(o.ways || { buzzVoice: true, cleanBuzzShare: true }) }, parts };
}
const cents = (a, b) => Math.abs(1200 * Math.log2(a / b));
const periodOf = (machine, midi) => core.periodForFrequency(core.noteToFrequency(midi), core.CLOCKS[machine]);

describe('the way to share a channel cleanly under the buzz', () => {
  it('is a section 4 way, off by default, acting on the Bass, with no listening piece of its own', () => {
    const w = core.PLANNER_WAYS.find((x) => x.id === 'cleanBuzzShare');
    expect(!!w).toBe(true);
    expect(w.on).toBe(false);
    expect(w.parts).toEqual(['bass']);
    expect(w.piece).toBe('');
  });

  it('without the buzz voice it is not applied, and the frames are as without it', () => {
    const o = { bass: [[E1, 0, 96]], chords: [[[E3, B3], 0, 96]] };
    const on = plan(input({ ...o, ways: { cleanBuzzShare: true } }));
    const off = plan(input({ ...o, ways: {} }));
    expect(on.frames).toEqual(off.frames);
    expect(on.report.decisions.filter((d) => d.what === 'not-applied').map((d) => d.way + ' ' + d.why)).toEqual(['cleanBuzzShare needs-buzz-voice']);
    expect(on.report.waysUsed).not.toContain('cleanBuzzShare');
  });

  it('the pair on the channel of the Bass, C, the Drums alone on B; the 04a buzz voice without the way has them the other way round', () => {
    const kit = { kick: { role: 'kick', frames: [{ level: 15, hz: 100, noise: null }, { level: 12, hz: 80, noise: null }] } };
    const o = { bass: [[E1, 0, 96]], chords: [[[E3], 0, 96]], drums: { kit, hits: [{ drum: 'kick', on: 0 }, { drum: 'kick', on: 48 }] } };
    const clean = plan(input(o));
    expect([clean.lanes[0], clean.lanes[1], clean.lanes[2]]).toEqual([[null, 'drums', 'chords+bass'], [null, 'drums', 'chords+bass'], [null, null, 'chords+bass']]);
    const old = plan(input({ ...o, ways: { buzzVoice: true } }));
    expect([old.lanes[0], old.lanes[2]]).toEqual([[null, 'chords+bass', 'drums'], [null, 'chords+bass', null]]);
  });

  it('under another part order it is not applied, as the buzz voice is not', () => {
    const r = plan({ ...input({ bass: [[E1, 0, 96]], chords: [[[E3], 0, 96]] }), order: ['tune', 'bass', 'chords', 'drums'] });
    const na = r.report.decisions.filter((d) => d.what === 'not-applied').map((d) => d.way);
    expect(na).toContain('buzzVoice');
    expect(na).toContain('cleanBuzzShare');
  });
});

describe('a tone under the buzz only as a whole multiple of it', () => {
  // E1's buzz is EP 168 on the 128K (16 x 168 = 2688: E3 at 672, B3 at 448,
  // 4 and 6 to the buzz) and EP 166 on the Pentagon (2656: E3 at 664, but
  // 2656 / 6 is no whole period, so B3 cannot lock there).
  const WHOLE = { ZX128: { [E3]: 48, [B3]: 48 }, PENTAGON: { [E3]: 48, [B3]: 0 } };
  for (const machine of ['ZX128', 'PENTAGON']) {
    it(`on the ${machine}: the root two octaves up and the fifth above it share the buzz of the root where each locks to it`, () => {
      const r = plan(input({ machine, bass: [[E1, 0, 96]], chords: [[[E3, B3], 0, 96]] }));
      const locked = { [E3]: 0, [B3]: 0 };
      r.frames.forEach((f, h) => {
        expect(buzzOn(f, B), 'frame ' + h).toBe(true);
        if (!toneOn(f, B)) return;
        const t = tone(f, B);
        expect((16 * ep(f)) % t, 'frame ' + h + ': tone ' + t + ', buzz ' + ep(f)).toBe(0);
        // The drone's two notes in turn, a frame each (speed 1), E3 first.
        const note = h % 2 ? B3 : E3;
        expect(cents(t, periodOf(machine, note)) <= core.BUZZ_TUNING_CENTS, 'frame ' + h).toBe(true);
        locked[note]++;
        expect(r.lanes[h][B]).toBe('chords+bass');
      });
      // Each note of the drone that locks is heard under the buzz on every frame it plays.
      expect(locked, machine).toEqual(WHOLE[machine]);
      expect(r.report.waysUsed).toContain('cleanBuzzShare');
      expect(r.report.waysUsed).toContain('buzzVoice');
    });
  }

  it('a tone that is not a whole multiple (the root over the bass\'s fifth): the buzz plays alone, and the report says why', () => {
    const r = plan(input({ bass: [[B1, 0, 48]], chords: [[[E3], 0, 48]], length: 48 }));
    r.frames.forEach((f, h) => {
      expect(buzzOn(f, B), 'frame ' + h).toBe(true);
      expect(toneOn(f, B), 'frame ' + h).toBe(false);
      expect(r.lanes[h][B]).toBe('bass');
    });
    const alone = r.report.decisions.filter((d) => d.what === 'buzz-alone');
    expect(alone.map((d) => [d.part, d.why, d.frames[0], d.frames[1]])).toEqual([['chords', 'not-whole', 0, 47]]);
  });

  it('the old buzz voice (the way off) still puts that tone under the buzz, as 04a was marked', () => {
    const r = plan(input({ bass: [[B1, 0, 48]], chords: [[[E3], 0, 48]], length: 48, ways: { buzzVoice: true } }));
    // On B, the Chords' channel, as 04a has it.
    expect(r.frames.every((f) => buzzOn(f, 1) && toneOn(f, 1))).toBe(true);
    expect(r.report.decisions.filter((d) => d.what === 'buzz-alone')).toEqual([]);
  });
});

describe('never at a level the tone part did not ask for', () => {
  it('a quiet tone part (level 8) is never put under the buzz: the buzz alone', () => {
    const r = plan(input({ bass: [[E1, 0, 96]], chords: [[[E3], 0, 96]], pad: '|8' }));
    expect(r.frames.some((f) => toneOn(f, B))).toBe(false);
    expect(r.report.decisions.filter((d) => d.what === 'buzz-alone').map((d) => d.why)).toEqual(['level']);
  });

  it('a full tone part (level 15) is not either: the gated buzz would play it two steps quieter', () => {
    const r = plan(input({ bass: [[E1, 0, 96]], chords: [[[E3], 0, 96]], pad: '|F' }));
    expect(r.frames.some((f) => toneOn(f, B))).toBe(false);
  });

  it('levels 12 to 14 share the buzz (within a step of the 13 it is heard at)', () => {
    for (const pad of ['|C', '|D', '|E']) {
      const r = plan(input({ bass: [[E1, 0, 96]], chords: [[[E3], 0, 96]], pad }));
      expect(r.frames.every((f) => toneOn(f, B) && buzzOn(f, B)), pad).toBe(true);
    }
  });

  it('a tone part whose level moves shares only on its frames near the buzz\'s level, and the buzz is alone on the rest', () => {
    const r = plan(input({ bass: [[E1, 0, 24]], chords: [[[E3], 0, 24]], pad: 'CCC888CCC|C', length: 24 }));
    const shared = r.frames.map((f) => (toneOn(f, B) ? 'T' : '-')).join('');
    expect(shared).toBe('TTT---' + 'T'.repeat(18));
  });
});

describe('the buzz alone and the tone part taking turns', () => {
  it('where the Bass holds no note, the tone part has the channel at its own level, without the buzz', () => {
    // The Bass on the first two steps of each four, the drone all through, at level 8 (never under the buzz).
    const bass = [];
    for (let s = 0; s < 16; s += 4) bass.push([E1, s * STEP, (s + 2) * STEP]);
    const r = plan(input({ bass, chords: [[[E3], 0, 96]], pad: '|8' }));
    r.frames.forEach((f, h) => {
      const bassHeld = Math.floor(h / STEP) % 4 < 2;
      expect(buzzOn(f, B), 'frame ' + h).toBe(bassHeld);
      if (bassHeld) expect(toneOn(f, B), 'frame ' + h).toBe(false);
      else {
        expect(toneOn(f, B), 'frame ' + h).toBe(true);
        expect(f[8 + B], 'frame ' + h).toBe(8);
        expect(r.lanes[h][B]).toBe('chords');
      }
    });
  });

  it('every frame of the channel is the clean pair, the buzz alone, or the tone part alone at its own level', () => {
    const bass = [[E1, 0, 30], [B1, 30, 60], [E1 + 12, 60, 80]];
    const r = plan(input({ bass, chords: [[[E3, B3], 0, 96]], length: 96 }));
    let kinds = { pair: 0, buzz: 0, tone: 0 };
    r.frames.forEach((f, h) => {
      if (buzzOn(f, B) && toneOn(f, B)) { kinds.pair++; expect((16 * ep(f)) % tone(f, B), 'frame ' + h).toBe(0); }
      else if (buzzOn(f, B)) kinds.buzz++;
      else { kinds.tone++; expect(f[8 + B], 'frame ' + h).toBe(12); }
    });
    expect(kinds.pair > 0 && kinds.buzz > 0 && kinds.tone > 0, JSON.stringify(kinds)).toBe(true);
  });
});
