// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-029, BGN-015, BGN-022, FMT-042, EXP-044, EXP-008, EXP-012, OPT-004, SND-009.
// The lessons on the one format (src/presets/built-in-songs.js, lessons):
// every Simple lesson and the Pro lesson song are on the list once; each
// lesson's steps still match its song, made from its starter as the built-in
// songs list has it (the new arrangement where the starter has one): every
// change of the lesson applies, the skill is not already done on the fresh
// song, and every bar the starter's new arrangement did not change has the
// live lesson song's tune notes and chord (the notes and chords the lesson's
// words point at);
// and each lesson's song passes the automatic checks
// (tests/helpers/built-in-songs.js checks).
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const B = require('../../helpers/built-in-songs.js');

const App = B.app();
const P = App.presets;
const L = App.ui.lessonsModel;
const C = App.ui.lessonChecks;
const LESSONS = P.builtInSongs.lessons;
const starterOf = (e) => P.builtInSongs.list.find((s) => s.from === 'starterTunes.' + L.find(B.definition(e).id).starter);

describe('the lessons on the built-in songs list (FMT-029)', () => {
  it('names every Simple lesson once, in the lessons\' order, and the Pro lesson song the two Pro lessons share', () => {
    expect(LESSONS.map((e) => e.id)).toEqual(P.lessons.simple.map((l) => l.id).concat(['proSong']));
    expect(P.lessons.pro.map((l) => l.id)).toEqual(['classic', 'timeline']);
    LESSONS.forEach((e) => {
      expect(e.kind).toBe('lesson');
      expect(e.route, e.id).toBe('remade');
      expect(!!B.definition(e), e.id).toBe(true);
    });
    expect(B.done('lessons').length).toBe(LESSONS.length);
  });
  it('the Pro lesson song is written in channel cells already, and builds as both Pro lessons build it', () => {
    const e = LESSONS.find((x) => x.id === 'proSong');
    const song = B.madeFrom(e);
    song.patterns.forEach((p, pi) => expect(App.core.blockKind(song, pi), 'block ' + pi).not.toBe('parts'));
    expect(JSON.stringify(L.buildSong('timeline'))).toBe(JSON.stringify(song));
  });
});

describe('each Simple lesson\'s steps still match its song, made from the built-in starter', () => {
  LESSONS.filter((e) => e.id !== 'proSong').forEach((e) => {
    const id = B.definition(e).id;
    it(id + ': every change applies; the skill is not already done on the fresh song', () => {
      const song = B.madeFrom(e);
      const r = C.check(L.skillCheck(id), { song: song, block: 0, start: C.copy(song), origin: C.copy(song), flags: {} });
      expect(r.done).toBe(false);
    });
    it(id + ': every bar its starter\'s new arrangement did not change has the live lesson song\'s tune and chord', () => {
      const s = starterOf(e);
      const song = B.madeFrom(e), live = B.liveSong(e);
      expect(song.positions).toEqual(live.positions);
      expect(song.patterns.length).toBe(live.patterns.length);
      if (s.route !== 'new') { expect(JSON.stringify(song)).toBe(JSON.stringify(live)); return; }
      const was = B.definition(s), now = s.song;
      let same = 0, changed = 0;
      now.blocks.forEach((b, i) => {
        const steps = live.patterns[i].rows / b.bars.length;
        const inBar = (p, n) => JSON.stringify(((p.parts || {}).tune || []).filter((x) => x.row >= n * steps && x.row < (n + 1) * steps));
        b.bars.forEach((text, n) => {
          if (text !== was.blocks[i].bars[n]) { changed++; return; }
          same++;
          expect(inBar(song.patterns[i], n), id + ' ' + b.name + ' bar ' + (n + 1) + ' tune').toBe(inBar(live.patterns[i], n));
          expect(JSON.stringify(song.patterns[i].chords[n]), id + ' ' + b.name + ' bar ' + (n + 1) + ' chord').toBe(JSON.stringify(live.patterns[i].chords[n]));
        });
      });
      expect(changed > 0 && changed <= 2 && same > changed, id + ': ' + changed + ' bars changed, ' + same + ' kept').toBe(true);
    });
  });
});

for (const e of B.done('lessons')) B.checks(e);
