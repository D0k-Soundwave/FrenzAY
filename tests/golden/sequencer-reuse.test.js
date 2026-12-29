// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-024, UIX-029, ENG-008, EDT-020, FMT-038, NFR-011. The song played
// again from what an earlier play kept (core.sequenceSong's keep and reuse;
// one-format.md 5.4: while playing, a slice of a song-wide edit hands the
// player only the blocks it wrote). On every guard song
// (tests/helpers/block-fixture.js) held on the 128K and the Pentagon, its
// blocks of parts written as labelled cells, a song-wide edit (Tempo, one
// frame a step slower; a part's sound, renamed; Swap channels, the first and
// the third: the three edits tests/e2e/slices.spec.js times) is written one
// block at a time, as the slices write it; after each block the song is
// played again from the last play's keep, naming that block, and the result
// equals a whole play of the song as it stands, frame for frame on every chip
// (the rows, the loop, the events, the lanes, the voices, the wants, the
// columns and the outro too). A change beside the blocks (the edit's own
// tempo) or to the order plays the song whole again. A whole play that keeps
// (the first, before any block is named) equals a plain play too: each time
// through the loop takes the rest of the song from the time before once its
// state is the same (docs/02-architecture.md, "A slice played again").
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
// Where two plays differ, or null: every frame of every chip byte for byte, and every list beside.
function differ(a, b) {
  const frames = (x, y, what) => {
    if (x.length !== y.length) return what + ': ' + x.length + ' frames against ' + y.length;
    for (let c = 0; c < x.length; c++) {
      if (x[c].length !== y[c].length) return what + ' chip ' + c + ': ' + x[c].length + ' frames against ' + y[c].length;
      for (let f = 0; f < x[c].length; f++) {
        for (let r = 0; r < 14; r++) if (x[c][f][r] !== y[c][f][r]) return what + ' chip ' + c + ' frame ' + f + ' register ' + r;
      }
    }
    return null;
  };
  const why = frames(a.chips, b.chips, 'chips') || frames(a.outro.chips, b.outro.chips, 'outro');
  if (why) return why;
  for (const k of ['loopFrame', 'rows', 'events', 'lanes', 'voices', 'wants', 'columns', 'loop', 'buzzMovesShared', 'playsOnce']) {
    if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) return k;
  }
  for (const k of ['lanes', 'voices']) if (JSON.stringify(a.outro[k]) !== JSON.stringify(b.outro[k])) return 'outro ' + k;
  return null;
}
// The slices spec's sound edit: the Tune's sound (or the Bass's) renamed.
function soundArgs(s) {
  const tune = core.partSoundEntry(s, 'tune') || core.partSoundEntry(s, 'bass');
  return tune ? [tune.id, (x) => { const e = core.listEntryOf(x, tune.id); e.name = (e.name || '') + ' 2'; }] : null;
}
const EDITS = [
  ['tempo', (s) => [{ speed: s.speed + 1 }]],
  ['sound', soundArgs],
  ['swapChannels', () => [0, 2]]
];

describe('the song played again from what an earlier play kept, on every guard song, 128K and Pentagon, after each slices spec edit', () => {
  it('after each block a song-wide edit writes, a play naming that block equals the whole play frame for frame', () => {
    let songs = 0;
    let steps = 0;
    let played = 0;
    let taken = 0;
    let unchanged = 0;
    B.songs().forEach(([id, song0]) => {
      B.MACHINES.forEach((machine) => {
        const L = labelled(held(core, A.ui.exportModel.songFor(song0, machine)));
        if (!L.patterns.some((p, pi) => core.planEdits.isLabelled(L, pi))) return;
        songs += 1;
        EDITS.forEach(([kind, args]) => {
          const name = id + ' | ' + machine + ' | ' + kind;
          const song = clone(L);
          let last = core.sequenceSong(song, { keep: true });
          expect(!!last.kept, name + ': kept').toBe(true);
          expect(differ(last, core.sequenceSong(song)), name + ': the whole play that keeps').toBe(null);
          const given = args(L);
          if (!given) return;
          const job = core.planEdits.jobs[kind].apply(null, [song].concat(given));
          if (!job.result.changed) return;
          // The edit's own change (the tempo, the channels' settings): beside the blocks, so played whole.
          let again = core.sequenceSong(song, { reuse: { kept: last.kept, blocks: [] } });
          expect(differ(again, core.sequenceSong(song)), name + ': after the change').toBe(null);
          last = again;
          const mid = song.positions[Math.floor(song.positions.length / 2)];
          job.first([mid]);
          while (job.pending().length) {
            const pi = job.pending()[0];
            const order = JSON.stringify(song.positions);
            const count = song.patterns.length;
            job.step();
            // A copy taken out or the order changed: the song is played whole (no block named).
            const same = order === JSON.stringify(song.positions) && count === song.patterns.length;
            const before = last.kept;
            again = core.sequenceSong(song, same ? { reuse: { kept: before, blocks: [pi] } } : { keep: true });
            steps += 1;
            const why = differ(again, core.sequenceSong(song));
            expect(why, name + ': block ' + pi).toBe(null);
            if (why) return;
            if (same) {
              expect(again.kept.whole, name + ': block ' + pi + ' played from the keep').toBe(false);
              played += again.kept.played; taken += again.kept.taken; unchanged += again.kept.again;
            }
            last = again;
          }
        });
      });
    });
    console.log('  reuse: ' + songs + ' songs, ' + steps + ' blocks written; positions played ' + played + ' (' + unchanged + ' of them holding a block not written, the state they start with changed), taken as they were ' + taken);
    expect(songs > 100).toBe(true);
    // An unchanged block is played again only where the state it starts with changed: most are taken as they were.
    expect(taken > 0).toBe(true);
    expect(unchanged < taken).toBe(true);
  });
});
