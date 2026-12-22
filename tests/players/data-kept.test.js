// SPDX-License-Identifier: GPL-3.0-or-later
// The export search builds each form of a song's data once. The data does
// not depend on where the player or its working memory go, nor on the
// player's own switches (registers in a loop, state in its code), so a
// build is kept by the song, its target and the items asked for, and is
// shared by every try that needs it and by later searches of the same song
// at other addresses. Kept builds are read only: a search never changes one.
// REQ: EXP-008, EXP-013.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const { readFileSync } = require('node:fs');

const App = load('src/formats/game.js');
const F = App.formats;
const pt3 = (file) => F.importPT3(readFileSync('tests/golden/pt3/' + file)).song;

// Builds of the song's data while fn runs, as the JSON of the options given. The search asks for
// each build in steps (buildCompactSteps, which buildCompact runs straight through); the frames
// handed on with the options (played) are no part of what is asked for.
function buildsDuring(fn) {
  const real = F.buildCompactSteps;
  const calls = [];
  F.buildCompactSteps = function (song, options) {
    calls.push(JSON.stringify(Object.assign({}, options, { played: undefined })));
    return real.apply(this, arguments);
  };
  try {
    return { result: fn(), calls };
  } finally {
    F.buildCompactSteps = real;
  }
}
const sizes = (r) => ({ ok: r.ok, size: r.size, memory: r.memory, items: r.items, data: Array.from(r.built.data), player: Array.from(r.player.bytes) });

describe('each form of the song data is built once', () => {
  it('one search builds no form of the data twice', () => {
    F.forgetCompactData();
    const { result, calls } = buildsDuring(() => F.bestCompact(pt3('moonlight.pt3'), { target: 'ZX128', game: true }));
    expect(result.ok).toBe(true);
    expect(calls.length).toBeGreaterThan(1);
    expect(new Set(calls).size).toBe(calls.length);
    // The register-loop and state-in-code tries reuse the data of the try
    // they change: fewer builds than tries.
    expect(calls.length).toBeLessThan(result.search.tried);
  });

  it('a search at another address builds nothing and gives what a fresh search gives', () => {
    const song = pt3('summer.pt3');
    F.forgetCompactData();
    F.bestCompact(song, { target: 'ZX128', game: true, work: 0x9000 });
    const again = buildsDuring(() => F.bestCompact(song, { target: 'ZX128', game: true, work: 0xa000 }));
    expect(again.calls.length).toBe(0);
    F.forgetCompactData();
    const fresh = F.bestCompact(JSON.parse(JSON.stringify(song)), { target: 'ZX128', game: true, work: 0xa000 });
    expect(sizes(again.result)).toEqual(sizes(fresh));
  });

  it('a changed song is built again', () => {
    const song = pt3('timeup.pt3');
    F.forgetCompactData();
    F.bestCompact(song, { target: 'ZX128' });
    const changed = JSON.parse(JSON.stringify(song));
    changed.speed = (changed.speed || 3) + 1;
    const again = buildsDuring(() => F.bestCompact(changed, { target: 'ZX128' }));
    expect(again.calls.length).toBeGreaterThan(0);
  });

  it('a search never changes a kept build', () => {
    const song = pt3('enchanted_woods.pt3');
    F.forgetCompactData();
    const first = F.bestCompact(song, { target: 'ZX128', game: true, work: 0x9000 });
    const before = JSON.stringify({ data: Array.from(first.built.data), report: first.built.report });
    F.bestCompact(song, { target: 'ZX128', game: true, work: 0xb000, selfState: false });
    F.bestCompact(song, { target: 'ZX128', origin: 0x8000 });
    expect(JSON.stringify({ data: Array.from(first.built.data), report: first.built.report })).toBe(before);
  });
});
