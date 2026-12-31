// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-024, ENG-008, NFR-011. A change while playing is made into frames
// from the playing place first (core.sequenceSong's ahead): the song's first
// time through is played only until a number of frames is made and given back
// at once (partial), and the rest is made after it in slices, each carrying
// on from what the one before kept (reuse, no block named). On every guard
// song (tests/helpers/block-fixture.js) held on the 128K and the Pentagon, as
// its blocks of parts and with them written as labelled cells: every partial
// play's frames, rows, events, lanes, voices, wants and columns are a whole
// play's up to where it stopped, frame for frame on every chip; carried on in
// slices to the end, the result equals a whole play of the song, every list
// beside the frames too (the loop, the outro). A play stopped ahead without
// keep is a whole play's start too.
'use strict';
const { describe, it, expect } = require('../helpers/harness.js');
const B = require('../helpers/block-fixture.js');
const W = require('../helpers/foundation-guard-wide.js');
const { held } = require('../helpers/song-held.js');

const A = W.app();
const core = A.core;
const clone = (x) => JSON.parse(JSON.stringify(x));

function labelled(P) {
  const L = clone(P);
  for (let pi = 0; pi < L.patterns.length; pi++) if (core.blockKind(L, pi) === 'parts') core.planCells.place(L, pi);
  return L;
}
const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
// Where a partial play differs from the whole play's start, or null.
function prefixDiffer(part, whole) {
  const n = part.frames.length;
  if (n > whole.frames.length) return 'longer than the whole play';
  if (part.chips.length !== whole.chips.length) return 'chips';
  for (let c = 0; c < part.chips.length; c++) {
    if (part.chips[c].length !== n) return 'chip ' + c + ' length';
    for (let f = 0; f < n; f++) for (let r = 0; r < 14; r++) if (part.chips[c][f][r] !== whole.chips[c][f][r]) return 'chip ' + c + ' frame ' + f + ' register ' + r;
  }
  const rows = whole.rows.filter((x) => x.frame < n);
  if (!same(part.rows, rows)) return 'rows';
  if (!same(part.events, whole.events.filter((e) => e.frame < n))) return 'events';
  for (const k of ['lanes', 'voices', 'wants']) if (!same(part[k], whole[k].slice(0, n))) return k;
  if (!same(part.columns, whole.columns === null ? null : whole.columns.slice(0, n))) return 'columns';
  if (part.loopFrame !== null && part.loopFrame !== whole.loopFrame) return 'loopFrame';
  return null;
}
// Where two whole plays differ, or null (as tests/golden/sequencer-reuse.test.js compares them).
function differ(a, b) {
  const frames = (x, y, what) => {
    if (x.length !== y.length) return what + ': ' + x.length + ' chips against ' + y.length;
    for (let c = 0; c < x.length; c++) {
      if (x[c].length !== y[c].length) return what + ' chip ' + c + ': ' + x[c].length + ' frames against ' + y[c].length;
      for (let f = 0; f < x[c].length; f++) for (let r = 0; r < 14; r++) if (x[c][f][r] !== y[c][f][r]) return what + ' chip ' + c + ' frame ' + f + ' register ' + r;
    }
    return null;
  };
  const why = frames(a.chips, b.chips, 'chips') || frames(a.outro.chips, b.outro.chips, 'outro');
  if (why) return why;
  for (const k of ['loopFrame', 'rows', 'events', 'lanes', 'voices', 'wants', 'columns', 'loop', 'buzzMovesShared', 'playsOnce', 'partial']) {
    if (!same(a[k], b[k])) return k;
  }
  for (const k of ['lanes', 'voices']) if (!same(a.outro[k], b.outro[k])) return 'outro ' + k;
  return null;
}

describe('a play stopped ahead and carried on in slices, on every guard song, 128K and Pentagon', () => {
  it('every partial play is the whole play\'s start, and carried on to the end it equals the whole play', () => {
    let songs = 0;
    let partials = 0;
    const bad = [];
    B.songs().forEach(([id, song0]) => {
      B.MACHINES.forEach((machine) => {
        const P = held(core, A.ui.exportModel.songFor(song0, machine));
        [['parts', P], ['cells', labelled(P)]].forEach(([form, song]) => {
          songs += 1;
          const name = id + ' | ' + machine + ' | ' + form;
          const whole = core.sequenceSong(song);
          const total = whole.frames.length;
          // Stopped at the top, a little in, a third and two thirds in; carried on a tenth of the song a slice.
          [0, 1, Math.floor(total / 3), Math.floor(2 * total / 3)].forEach((at) => {
            let k = core.sequenceSong(song, { keep: true, ahead: { frames: at } });
            let slices = 0;
            while (k.partial) {
              partials += 1;
              const why = prefixDiffer(k, whole);
              if (why) { bad.push(name + ' at ' + at + ' slice ' + slices + ': ' + why); return; }
              if (!k.kept) { bad.push(name + ': nothing kept'); return; }
              k = core.sequenceSong(song, { reuse: { kept: k.kept, blocks: [] }, ahead: { frames: k.frames.length + Math.max(1, Math.floor(total / 10)) } });
              slices += 1;
              if (slices > 100) { bad.push(name + ': never ends'); return; }
            }
            const why = differ(k, whole);
            if (why) bad.push(name + ' at ' + at + ', the end: ' + why);
          });
          const plain = core.sequenceSong(song, { ahead: { frames: Math.floor(total / 2) } });
          if (plain.partial) { partials += 1; const why = prefixDiffer(plain, whole); if (why) bad.push(name + ', without keep: ' + why); }
        });
      });
    });
    expect(bad).toEqual([]);
    expect(songs).toBeGreaterThan(10);
    expect(partials).toBeGreaterThan(songs);
  });
});
