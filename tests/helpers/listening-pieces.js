// SPDX-License-Identifier: GPL-3.0-or-later
// The 24 pieces (was 35 before the ten-styles ruling, 11 December 2026) heard when the starters and songs change their sounds: the
// style starters but Empty, then the demo, the lesson's song and the
// example songs, each as the app builds it. A starter has no Tune of its
// own, so it is given a stand-in phrase to make its Tune sound heard: in
// each bar, the chord's root an octave above middle C for half a bar, then
// its fifth.
'use strict';

function pieces(App) {
  const out = [];
  App.presets.styles.list.filter((s) => !s.nothing).forEach((s) => out.push({ kind: 'starter', id: s.id }));
  out.push({ kind: 'song', id: 'demo', def: App.presets.songs.demo });
  out.push({ kind: 'song', id: 'lesson', def: App.presets.songs.lesson });
  App.presets.songs.examples.forEach((d) => out.push({ kind: 'song', id: d.id, def: d }));
  return out;
}

function starterSong(App, id) {
  const song = App.ui.startModel.buildStarter(id);
  song.patterns.forEach((p) => {
    if (!p.chords || !p.chords.length) return;
    const steps = p.rows / 4;
    const half = Math.floor(steps / 2);
    const tune = [];
    p.chords.forEach((c) => {
      const root = 72 + (((c.root % 12) + 12) % 12);
      tune.push({ row: c.bar * steps, length: half, note: root });
      tune.push({ row: c.bar * steps + half, length: steps - half, note: root + 7 });
    });
    p.parts = p.parts || {};
    p.parts.tune = tune;
  });
  return song;
}

const songOf = (App, piece) => piece.kind === 'starter' ? starterSong(App, piece.id) : App.ui.startModel.buildSong(piece.def);

// How much room the planner gives the piece, every block planned on its
// own: the drum hits heard at all, the frames the Tune, Chords and Bass give
// up to the drums (turns), and the drums cut short.
function roomOf(App, song) {
  let hits = 0, turnFrames = 0, cuts = 0;
  song.patterns.forEach((pat, pi) => {
    const r = App.allocator.plan(App.core.blockPlan(song, pi, App.core.songPace(song)));
    (r.report.hits || []).forEach((h) => { if (h.heard > 0) hits++; });
    (r.report.decisions || []).forEach((d) => {
      if (d.what === 'turn') turnFrames += d.frames[1] - d.frames[0] + 1;
      if (d.what === 'drum-cut') cuts++;
    });
  });
  return { hits: hits, turnFrames: turnFrames, cuts: cuts };
}

module.exports = { pieces, starterSong, songOf, roomOf };
