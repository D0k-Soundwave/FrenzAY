// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-029, SND-034, BGN-008. The beats library on the built-in songs
// list (src/presets/built-in-songs.js, beats): every beat of the drum
// grid's Beats menu and of the Beats tab is on the list once, with the
// style it belongs to, and its song is the beat alone in its block, as the
// menu or the tab puts it there. Each beat whose route is chosen is held to
// the automatic checks (tests/helpers/built-in-songs.js checks).
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const B = require('../../helpers/built-in-songs.js');

const App = B.app();
const P = App.presets;
const BEATS = P.builtInSongs.beats;

describe('the beats library on the built-in songs list (FMT-029)', () => {
  it('names every beat of the Beats menu and the Beats tab once, each with a style starter', () => {
    const want = [].concat(
      P.beats.groups.flatMap((g) => g.beats.map((b) => 'beats.' + b.id)),
      P.beatLibrary.groups.flatMap((g) => g.beats.map((b) => 'beatLibrary.' + b.id)));
    expect(BEATS.map((e) => e.id)).toEqual(want);
    expect(new Set(want).size).toBe(want.length);
    const styles = P.styles.list.concat(P.styles.songsOnly).map((s) => s.id);
    BEATS.forEach((e) => {
      expect([null, 'remade', 'new'].includes(e.route), e.id).toBe(true);
      expect(styles.includes(e.style), e.id + ' ' + e.style).toBe(true);
      expect(/this song of it is new and CC0 1\.0$/.test(e.song.source), e.id).toBe(true);
      expect(App.ui.startModel.problems(e.song), e.id).toEqual([]);
    });
  });
  it('a beat\'s song is only the beat\'s hits, over every step of its block', () => {
    BEATS.forEach((e) => {
      const song = B.liveSong(e);
      song.patterns.forEach((p) => {
        expect(Object.keys(p.parts), e.id).toEqual(['drums']);
        expect(p.parts.drums.length > 0, e.id).toBe(true);
        expect(p.rows, e.id).toBe(2 * e.beat.steps);
      });
    });
  });
});

for (const e of B.done('beats')) B.checks(e);
