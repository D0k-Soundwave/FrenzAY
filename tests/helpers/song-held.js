// SPDX-License-Identifier: GPL-3.0-or-later
// For the tests that build a song by hand (FMT-032): the song held as the app holds it, every
// instrument stored (core.storeInstruments) and every part and palette sound written as its lanes
// at the song's chip clock (core.soundForm.songAtClock). The song check refuses a song
// held otherwise. Changes `song` and gives it back; every frame it plays is the same.
'use strict';

// An instrument the stored shape cannot hold (a lane sound with no volume lane) is left as the
// editors hold it: the song check still takes that shape.
function storeWhereHeld(core, song) {
  const F = core.instrumentForm;
  song.samples = song.samples.map((x) => {
    if (F.isStored(x)) return x;
    const stored = F.toStored(x);
    return F.storedErrors(stored).length ? x : stored;
  });
}

function held(core, song) {
  if (Array.isArray(song.samples)) storeWhereHeld(core, song);
  if (core.soundForm) core.soundForm.songAtClock(song);
  return song;
}

module.exports = { held };

// A part's sound changed as its settings (what the editors write from) and held again at the song's
// chip clock: change(settings) edits a copy in place. Gives the song back.
function changeSound(core, song, part, change) {
  const entry = song.partSounds[part];
  const settings = JSON.parse(JSON.stringify(core.soundForm.settingsOf(entry.sound)));
  change(settings);
  entry.sound = settings;
  return held(core, song);
}

module.exports.changeSound = changeSound;
