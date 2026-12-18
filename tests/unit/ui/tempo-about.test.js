// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-020, UIX-016 (help text BO, 7 December 2026). Where a song's tempo cannot be played exactly on its machine (the
// true-tempo search falls back past 0.25%) the Tempo box says "About {n} bpm" and its hover help gives the tempo
// played; where it can, or where the tempo is made of plain speeds, it says "{n} bpm" as before.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/core/sequencer.js');
load('src/core/subsongs.js');
load('src/ui/index.js');
load('src/ui/strings.js');
load('src/ui/strings-en.js');
load('src/ui/tracker-basics.js');
const core = App.core;
const tracker = App.ui.tracker;

function song(o) {
  const s = core.createSong({ rows: o.rows, speed: 6 });
  s.patterns[0].channels['1A'][0] = { note: 60 };
  if (o.bpm !== undefined) s.bpm = o.bpm;
  if (o.machine) s.target.machine = o.machine;
  return s;
}

describe('the tempo words', () => {
  it('say "{n} bpm" where the tempo plays exactly', () => {
    const s = song({ rows: 16, bpm: 125 });
    expect(tracker.tempoAbout(s, core.songPace(s))).toBe(null);
    expect(tracker.tempoText(s, core.songPace(s), tracker.tempo(s))).toBe('125 bpm');
  });

  it('say "About {n} bpm" where only the closest run of speeds could be taken, with the tempo played for the hover', () => {
    const s = song({ rows: 7, bpm: 130 });
    const about = tracker.tempoAbout(s, core.songPace(s));
    expect(about.n).toBe(130);
    expect(about.exact).toBe(Math.round(core.tempoPlayed(s, 130).bpm * 10) / 10);
    expect(about.exact).not.toBe(130);
    expect(tracker.tempoText(s, core.songPace(s), tracker.tempo(s))).toBe('About 130 bpm');
  });

  it('follow the machine live: a tempo exact on one machine can be about on the other', () => {
    // Find a tempo that is exact on the 128K and about on the Pentagon, or the other way round, over the whole range.
    let found = null;
    for (let bpm = 60; bpm <= 240 && !found; bpm++) {
      const a = song({ rows: 7, bpm });
      const b = song({ rows: 7, bpm, machine: 'PENTAGON' });
      if (core.tempoPlayed(a, bpm).about !== core.tempoPlayed(b, bpm).about) found = bpm;
    }
    expect(found).not.toBe(null);
    const a = song({ rows: 7, bpm: found });
    const b = song({ rows: 7, bpm: found, machine: 'PENTAGON' });
    expect(tracker.tempoText(a, core.songPace(a), found) === tracker.tempoText(b, core.songPace(b), found)).toBe(false);
  });

  it('never say "About" for a tempo made of plain speeds, which plays exactly as written', () => {
    const s = song({ rows: 7 });
    expect(typeof core.songPace(s).bpm).toBe('undefined');
    expect(tracker.tempoAbout(s, core.songPace(s))).toBe(null);
    expect(tracker.tempoAbout(s, null)).toBe(null);
  });

  it('have the words of help text BO', () => {
    expect(App.ui.t('transport.tempo-about', { n: 130 })).toBe('About 130 bpm');
    expect(App.ui.t('transport.tempo-about.help', { n: '{n}', exact: '{exact}' })).toBe('This machine cannot play {n} bpm exactly. It plays at {exact} bpm, the closest it can.');
  });
});
