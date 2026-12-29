// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NFR-011, NOT-004, EDT-028, EDT-009, BGN-006, BGN-007, SND-007, FMT-010.
// The names guard (the shared chord and key engine, part a; read
// tests/helpers/names-guard.js): every name, shape, spelling and guess the
// copies of the chord and key rules give today, recorded in
// tests/golden/names/names.json, faults included (the score's throw on a
// 9, add9 or m9 chord is recorded as a throw, not fixed). Each later move of
// those copies into one shared engine must leave every line as it is.
// Re-record (a deliberate change to what the app names, in a commit of its
// own with the reason in its message): node tests/helpers/names-guard.js record
'use strict';
const { describe, it, expect } = require('../helpers/harness.js');
const G = require('../helpers/names-guard.js');

const kept = G.read();
if (!kept) throw new Error('no record: run node tests/helpers/names-guard.js record');
const now = G.measure();

// The first lines that differ, as one message.
function firstDifferences(want, got) {
  const out = [];
  const n = Math.max(want.length, got.length);
  for (let i = 0; i < n && out.length < 3; i++) {
    if (want[i] !== got[i]) out.push('line ' + i + ' recorded: ' + String(want[i]).slice(0, 160) + ' | now: ' + String(got[i]).slice(0, 160));
  }
  return out.join('\n');
}

describe('the names guard: what the chord and key copies answer today', () => {
  Object.keys(G.GROUPS).forEach((g) => {
    it('the group "' + g + '" is as recorded, line for line', () => {
      expect(Array.isArray(kept[g]) && kept[g].length > 0, 'group ' + g + ' recorded').toBe(true);
      expect(now[g].length, g + ': the number of lines').toBe(kept[g].length);
      expect(firstDifferences(kept[g], now[g]), g).toBe('');
    });
  });

  it('no group is recorded that the guard no longer measures', () => {
    expect(Object.keys(kept).sort()).toEqual(Object.keys(G.GROUPS).sort());
  });

  it('the score\'s throw on 9, add9 and m9 chords is recorded as a throw: 1,080 of 5,400 root, kind and key cases (3 kinds x 12 roots x 30 keys)', () => {
    let thrown = 0;
    let cases = 0;
    kept.chordNames.filter((l) => l.indexOf('score name ') === 0).forEach((l) => {
      l.slice(l.indexOf(': ') + 2).split(/(?<=\]) |(?<=THROW TypeError) /).forEach((a) => { cases++; if (a.indexOf('THROW') === 0) thrown++; });
    });
    expect(cases).toBe(5400);
    expect(thrown).toBe(1080);
  });

  it('every root, kind and key is covered: 30 keys x 12 roots x 15 kinds in each chord name rule', () => {
    ['pads nameOf ', 'selector name ', 'selector notes ', 'selector fits ', 'score name ', 'tab chordName ', 'write panel chordName '].forEach((rule) => {
      const rows = kept.chordNames.filter((l) => l.indexOf(rule) === 0 && / root \d+: /.test(l) && !/no key/.test(l));
      expect(rows.length, rule + 'rows (30 keys x 12 roots)').toBe(360);
    });
  });

  it('every key the song can hold is covered by the key names, lists and scales (15 signatures x 2 modes)', () => {
    expect(kept.keys.filter((l) => l.indexOf('simple keyName ') === 0).length).toBe(35);
    expect(kept.keys.filter((l) => l.indexOf('core scaleOf ') === 0).length).toBe(35);
    expect(kept.noteNames.filter((l) => l.indexOf('spellPitch key ') === 0).length).toBe(30);
  });
});
