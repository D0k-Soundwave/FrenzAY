// SPDX-License-Identifier: CC0-1.0
// The built-in songs on the one format (FMT-029): every song the app ships
// (the demo, the example songs, the starter tunes and the purpose starters)
// remade with the new engine, in batches, beside the live songs. Nothing in
// the app reads this list yet: the app switches to it at the switch-over.
//
// An entry: { id, kind ('demo', 'example', 'starter tune', 'purpose
// starter'), style (its style starter's id), from (where its definition
// lives, in the existing preset shape: 'songs.demo', 'songs.examples.<id>',
// 'starterTunes.<id>', 'purposeStarters.<id>'), batch, route }. route is
// 'remade' (the definition as it stands, written by the planner as
// labelled tracker cells, every sound in the one sound form) or 'new' (a
// new song in the same style and length, written here in the same shape);
// null until its batch is done. A remade song keeps its definition's
// licence (CC0 1.0, as every song the app ships: docs/09-licensing.md); a
// new arrangement written here is CC0 1.0 too.
//
// Each done song passes the automatic checks (tests/unit/presets/
// built-in-songs.test.js): it saves and reopens identically, plays every
// frame without faults, Check my song finds nothing, no harsh hiss, every
// Spectrum export on the one player within the limits on the 128K and the
// Pentagon, PT3 where it fits, and no bigger than the live song's.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var presets = App.presets = App.presets || {};

  function entry(id, kind, style, from, batch, route) {
    return { id: id, kind: kind, style: style, from: from, batch: batch, route: route || null };
  }

  presets.builtInSongs = {
    list: [
      // Batch 1: the demo and the two starters that play once.
      entry('demo', 'demo', 'demoTune', 'songs.demo', 1, 'remade'),
      entry('jingle', 'purpose starter', 'gameLoop', 'purposeStarters.jingle', 1, 'remade'),
      entry('levelComplete', 'purpose starter', 'gameLoop', 'purposeStarters.levelComplete', 1, 'remade'),
      // Batch 2.
      entry('ode-to-joy', 'example', 'littleOrchestra', 'songs.examples.ode-to-joy', 2),
      entry('irish-washerwoman', 'example', 'folkTune', 'songs.examples.irish-washerwoman', 2),
      entry('wiegenlied', 'example', 'lullaby', 'songs.examples.wiegenlied', 2),
      entry('toccata', 'example', 'rockBand', 'songs.examples.toccata', 2),
      entry('infernal-galop', 'example', 'gameLoop', 'songs.examples.infernal-galop', 2),
      entry('envelope-dance', 'example', 'demoTune', 'songs.examples.envelope-dance', 2),
      entry('neon-drive', 'example', 'synthwave', 'songs.examples.neon-drive', 2),
      entry('cold-city', 'example', 'darkwave', 'songs.examples.cold-city', 2),
      // Batch 3.
      entry('deep-space', 'example', 'sciFi', 'songs.examples.deep-space', 3),
      entry('red-alert', 'example', 'sciFi', 'songs.examples.red-alert', 3),
      entry('press-start', 'example', 'gameLoop', 'songs.examples.press-start', 3),
      entry('level-1', 'example', 'gameLoop', 'songs.examples.level-1', 3),
      entry('boss-fight', 'example', 'gameLoop', 'songs.examples.boss-fight', 3),
      entry('gameLevel', 'purpose starter', 'gameLoop', 'purposeStarters.gameLevel', 3),
      entry('loadingScreen', 'purpose starter', 'gameLoop', 'purposeStarters.loadingScreen', 3),
      entry('titleTune', 'purpose starter', 'gameLoop', 'purposeStarters.titleTune', 3),
      // Batch 4.
      entry('bossFight', 'purpose starter', 'gameLoop', 'purposeStarters.bossFight', 4),
      entry('reggaeSka', 'starter tune', 'reggaeSka', 'starterTunes.reggaeSka', 4),
      entry('metal', 'starter tune', 'metal', 'starterTunes.metal', 4),
      entry('gameLoop', 'starter tune', 'gameLoop', 'starterTunes.gameLoop', 4),
      entry('fourChordPop', 'starter tune', 'fourChordPop', 'starterTunes.fourChordPop', 4),
      entry('demoTune', 'starter tune', 'demoTune', 'starterTunes.demoTune', 4),
      entry('sciFi', 'starter tune', 'sciFi', 'starterTunes.sciFi', 4),
      entry('drumAndBass', 'starter tune', 'drumAndBass', 'starterTunes.drumAndBass', 4),
      // Batch 5.
      entry('italoDisco', 'starter tune', 'italoDisco', 'starterTunes.italoDisco', 5),
      entry('blues', 'starter tune', 'blues', 'starterTunes.blues', 5),
      entry('lofiBeats', 'starter tune', 'lofiBeats', 'starterTunes.lofiBeats', 5)
    ]
  };
})();
