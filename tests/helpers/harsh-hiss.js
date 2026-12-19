// SPDX-License-Identifier: GPL-3.0-or-later
// No harsh hiss in our own songs (D0k, 8 December 2026; style-palettes.md
// 1): no shipped song uses a drum or a sound whose hiss swells up, and no
// melodic sound with hiss. Loud is good (D0k, 8 December 2026, 21:18):
// there is no cap on how loud or how long a hiss may be while it falls,
// and no sound is made quieter to meet the rule. Each sound and drum is
// played alone by the app's planner on the machine named, and read from its
// register frames on the channel it was given, frame by frame: its level
// and whether the hiss is heard.
//
// The rule, as measured here:
//   rises    a frame with hiss heard louder than the frame before it, that
//            frame also with hiss heard (the hiss swells up)
//   hiss N   a melodic sound (or its Lite, or a sound it plays in part of
//            its range) with hiss heard on N frames
// (Before the ruling a hiss at level C or above on more than 6 frames, or
// 11 for a gated snare cut dead, also broke it: that cap was withdrawn.)
'use strict';

const HOLD = 50;        // a melodic note held 1 s at 50.02 frames a second, as the library is measured
const TAIL = 50;        // and heard 1 s more, so its release is heard too
const NOTE = 60;        // C4
const MACHINES = ['ZX128', 'PENTAGON'];
const MELODIC = ['tune', 'chords', 'bass', 'echo'];
// Frames are read as scripts/measure-library-sounds.js reads them: what a
// channel plays on a frame (its level, 15 where the buzz is heard, and
// whether the hiss is heard), on the channel heard on most frames.
const M = require('../../scripts/measure-library-sounds.js');
const read = M.read;
function rowsOf(frames) {
  const c = M.channelOf(frames);
  return frames.map((r) => read(r, c));
}

// A melodic sound alone: one note held HOLD frames, heard TAIL more.
function soundRows(App, machine, sound, note) {
  const frames = App.allocator.plan({ machine: machine, length: HOLD + TAIL,
    parts: { tune: { sound: sound, loudness: 15, notes: [{ note: note || NOTE, on: 0, off: HOLD }] } } }).frames;
  return rowsOf(frames);
}

// A drum alone: one hit as written (loudness 15), heard to its end.
function drumRows(App, machine, drum) {
  const kit = { d: { role: drum.role, frames: drum.frames } };
  const frames = App.allocator.plan({ machine: machine, length: drum.frames.length + 4,
    parts: { drums: { kit: kit, loudness: 15, hits: [{ drum: 'd', on: 0 }] } } }).frames;
  return rowsOf(frames);
}

// What breaks the rule in a run of rows: [] where nothing does.
function harsh(rows) {
  for (let f = 1; f < rows.length; f++) {
    if (rows[f].hiss && rows[f - 1].hiss && rows[f].level > rows[f - 1].level) return ['rises'];
  }
  return [];
}

// Every sound a melodic sound can play: itself, its Lite, and the sound it
// plays in each part of its range.
function variants(sound) {
  const out = [sound];
  if (sound.lite) out.push(sound.lite);
  (sound.ranges || []).forEach((r) => out.push(r.sound));
  return out;
}

// What breaks the rule for a melodic sound on a machine: hiss heard at all.
function melodicFaults(App, machine, sound) {
  let n = 0;
  variants(sound).forEach((v) => { n += soundRows(App, machine, v).filter((x) => x.hiss).length; });
  return n ? ['hiss ' + n] : [];
}

// What breaks the rule for a drum on a machine.
function drumFaults(App, machine, drum) { return harsh(drumRows(App, machine, drum)); }

// What breaks the rule for a library sound used as a drum (its own pitch,
// as tests/helpers/library-loudness.js plays it), on a machine.
function soundDrumFaults(App, machine, sound, note) { return harsh(soundRows(App, machine, sound, note)); }

// The parts and drums a built song uses: { melodic: { part: sound },
// drums: { id: drum } } (each drum its kit's, as a hit naming it plays:
// core.resolveDrum), counting only what its blocks play.
function usage(App, song) {
  const core = App.core;
  const melodic = {};
  const drums = {};
  const ps = song.partSounds || {};
  const kit = core.kitOf(song);
  (song.patterns || []).forEach((p) => {
    const parts = p.parts || {};
    MELODIC.forEach((k) => {
      const list = k === 'chords' ? (p.chords || parts.chords) : parts[k];
      // The settings the song's stored sound was made with (its labels, FMT-032).
      if (list && list.length && ps[k]) melodic[k] = core.soundForm.settingsOf(ps[k].sound);
    });
    (parts.drums || []).forEach((h) => {
      const id = core.resolveDrum(kit, h.drum);
      drums[id] = kit.drums.find((d) => d.id === id);
    });
  });
  // An echo plays the sound of the part it echoes, already counted.
  return { melodic: melodic, drums: drums, kit: ps.drums ? ps.drums.id : null };
}

module.exports = { read, rowsOf, soundRows, drumRows, harsh, variants, melodicFaults, drumFaults, soundDrumFaults, usage,
  HOLD, TAIL, NOTE, MACHINES, MELODIC };
