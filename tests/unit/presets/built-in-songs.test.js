// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-029, FMT-042, EXP-044, EXP-008, EXP-012, OPT-004, SND-009. The
// built-in songs on the one format (src/presets/built-in-songs.js; the
// code-brief's rules for our own songs): every song the app ships is on the
// list once, a new arrangement keeps its live song's tune, style and length
// and says it is new and CC0 1.0, and each song whose batch is done passes
// the automatic checks (tests/helpers/built-in-songs.js checks: cells, saves
// and reopens, plays every frame, Check my song, no harsh hiss, every
// Spectrum export within the limits on the 128K and the Pentagon, PT3 where
// it fits, the smallest size). The checks run in parts, a file each, so no
// file nears the runner's time limit: batches 1 and 2 here, batch 3 in
// built-in-songs-3.test.js, batches 4 and 5 in built-in-songs-4.test.js.
//
// A new arrangement (route 'new') keeps the live song's tune, style, blocks
// and order, its tempo within 5% (an example song), or is its live
// definition with one change in its bars or Chords lines (a starter).
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const B = require('../../helpers/built-in-songs.js');

const App = B.app();
const P = App.presets;
const LIST = P.builtInSongs.list;

describe('the built-in songs list (FMT-029)', () => {
  it('names every song the app ships once: the demo, the examples, the starter tunes and the purpose starters', () => {
    const T = P.starterTunes;
    const want = ['demo'].concat(P.songs.examples.map((d) => d.id))
      .concat(['list', 'awaiting', 'awaiting3', 'awaiting4'].flatMap((k) => (T[k] || []).map((d) => d.id)))
      .concat(P.purposeStarters.list.map((d) => d.id));
    expect(LIST.map((e) => e.id).sort()).toEqual(want.slice().sort());
    expect(new Set(LIST.map((e) => e.id)).size).toBe(LIST.length);
    LIST.forEach((e) => {
      expect(B.liveSong(e) !== undefined && B.liveSong(e) !== null, e.id).toBe(true);
      expect([null, 'remade', 'new'].includes(e.route), e.id).toBe(true);
    });
  });
  it('batches 1 to 5 are done: every built-in song, the demo, the purpose starters, thirteen example songs and ten starter tunes', () => {
    expect(B.done().map((e) => e.id)).toEqual(['demo', 'jingle', 'levelComplete', 'ode-to-joy', 'irish-washerwoman', 'wiegenlied', 'toccata', 'infernal-galop', 'envelope-dance', 'neon-drive', 'cold-city', 'deep-space', 'red-alert', 'press-start', 'level-1', 'boss-fight', 'gameLevel', 'loadingScreen', 'titleTune', 'bossFight', 'reggaeSka', 'metal', 'gameLoop', 'fourChordPop', 'demoTune', 'sciFi', 'drumAndBass', 'italoDisco', 'blues', 'lofiBeats']);
    expect(B.done().length).toBe(LIST.length);
    expect(LIST.length).toBe(30);
    expect(LIST.filter((e) => !e.route).map((e) => e.id)).toEqual([]);
    expect(P.purposeStarters.list.filter((d) => !d.loops).map((d) => d.id)).toEqual(['jingle', 'levelComplete']);
  });
  it('a new arrangement is the same tune in the same style and length, with no problems, and CC0 1.0', () => {
    const news = LIST.filter((e) => e.route === 'new');
    expect(news.map((e) => e.id)).toEqual(['irish-washerwoman', 'wiegenlied', 'infernal-galop', 'deep-space', 'boss-fight', 'bossFight', 'reggaeSka', 'metal', 'demoTune', 'sciFi', 'lofiBeats']);
    LIST.forEach((e) => expect(!!e.song, e.id).toBe(e.route === 'new'));
    news.forEach((e) => {
      const was = B.definition(e);
      expect(e.song.id).toBe(e.id);
      expect(/this arrangement is new and CC0 1\.0$/.test(e.song.source), e.id).toBe(true);
      if (e.kind === 'example') {
        expect(App.ui.startModel.problems(e.song), e.id).toEqual([]);
        expect(e.song.style, e.id).toBe(e.style);
        ['title', 'style', 'key', 'time', 'order', 'loop', 'blocks', 'beat'].forEach((k) => expect(JSON.stringify(e.song[k]), e.id + ' ' + k).toBe(JSON.stringify(was[k])));
        expect(Math.abs(e.song.tempo - was.tempo) / was.tempo <= 0.05, e.id + ' tempo ' + e.song.tempo + ' against ' + was.tempo).toBe(true);
        return;
      }
      // A starter: its live definition with one change, in its blocks' bars
      // or their Chords line; everything else as it was, the same length.
      expect(App.ui.startModel.tuneProblems(e.song), e.id).toEqual([]);
      Object.keys(was).concat(Object.keys(e.song)).filter((k) => k !== 'blocks' && k !== 'source')
        .forEach((k) => expect(JSON.stringify(e.song[k]), e.id + ' ' + k).toBe(JSON.stringify(was[k])));
      expect(e.song.blocks.map((b) => b.name + ' ' + b.bars.length), e.id).toEqual(was.blocks.map((b) => b.name + ' ' + b.bars.length));
      let bars = 0, lines = 0;
      e.song.blocks.forEach((b, i) => {
        b.bars.forEach((t, n) => { if (t !== was.blocks[i].bars[n]) bars++; });
        if (b.chords !== was.blocks[i].chords) lines++;
        Object.keys(b).concat(Object.keys(was.blocks[i])).filter((k) => k !== 'bars' && k !== 'chords')
          .forEach((k) => expect(JSON.stringify(b[k]), e.id + ' ' + b.name + ' ' + k).toBe(JSON.stringify(was.blocks[i][k])));
      });
      expect(bars + lines > 0 && bars <= 2, e.id + ': ' + bars + ' bars and ' + lines + ' Chords lines changed').toBe(true);
    });
  });
});

for (const e of B.done()) if (e.batch <= 2) B.checks(e);
