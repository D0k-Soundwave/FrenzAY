// SPDX-License-Identifier: GPL-3.0-or-later
// For the tests that build a song by hand (FMT-032): the song held as the app holds it, every
// instrument stored (core.storeInstruments) and every part and palette sound written as its lanes
// at the song's chip clock (core.soundForm.songAtClock), and every column's first note naming its
// sound (FMT-033; core.nameFirstNotes writes the instrument the column would play first, as the
// stored songs name it). The song check refuses a song held otherwise. Changes `song` and gives
// it back; every frame it plays is the same.
'use strict';

function held(core, song) {
  if (Array.isArray(song.samples)) core.storeInstruments(song);
  if (core.soundForm) core.soundForm.songAtClock(song);
  if (Array.isArray(song.samples) && core.unnamedFirstNotes) nameFirst(core, song);
  return song;
}

// Each column's first note, in the order played, names the instrument the column plays from the
// start (the song's first): the notes after it carry it. Only that one note is written, as the
// stored songs and the editors hold it.
function nameFirst(core, song) {
  const done = new Set();
  core.unnamedFirstNotes(song).forEach((u) => {
    const key = u.subsong + '|' + u.column;
    if (done.has(key)) return;
    done.add(key);
    if (core.instrumentPlace(song, u.sample) === -1) return;
    core.setCellInstrument(song, u.cell, u.sample);
  });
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
