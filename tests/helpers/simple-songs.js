// SPDX-License-Identifier: GPL-3.0-or-later
// The Simple test songs: the listening pieces' tune, bass, chords and Rock
// 2's drums, as notes in a block's parts (one row a step, 6 frames a row),
// as Simple view writes them. The same songs as the PT3 fit test's
// (tests/unit/formats/pt3-fit.test.js), for the Spectrum exports.
'use strict';
const pieces = require('../../scripts/make-four-parts-pieces.js');

const M = pieces.material;
const STEP = pieces.STEP;
const rowsOf = (list) => list.filter((n) => n.on < 384).map((n) => ({ row: n.on / STEP, length: (n.off - n.on) / STEP, note: n.midi }));

function block(o) {
  const opts = o || {};
  const parts = { tune: rowsOf(M.tuneNotes()), bass: rowsOf(M.bassNotes()), chords: [], drums: [] };
  for (const c of M.chordNotes()) if (c.on < 384) for (const note of c.chord) parts.chords.push({ row: c.on / STEP, length: (c.off - c.on) / STEP, note });
  const rock2 = { kick: 'X..x..x.X..x....', snare: '....X.......X...', hat: 'xoxoxoxoxoxoxoxo' };
  const level = { X: 3, x: 2, o: 1 };
  for (let bar = 0; bar < 4; bar++) {
    for (const [drum, line] of Object.entries(rock2)) {
      line.split('').forEach((ch, step) => { if (level[ch]) parts.drums.push({ row: bar * 16 + step, drum, level: level[ch] }); });
    }
  }
  if (opts.moves) parts.tune = parts.tune.map((n, i) => ({ ...n, moves: [{ vibrato: true }, { slideIn: true }, { fadeOut: true }, {}][i % 4] }));
  // Moves on the notes (EDT-021): a note move on every third Tune note, the
  // built-in vibrato on the next, and a buzz move on every other Bass note.
  if (opts.ownMoves) {
    parts.tune = parts.tune.map((n, i) => (i % 3 === 0 ? { ...n, move: { note: { frames: 2, steps: [0, 2, 4, 2, 0, -2], loop: 1 } } }
      : i % 3 === 1 ? { ...n, move: { note: { frames: 1, depth: 3 } } } : n));
    parts.bass = parts.bass.map((n, i) => (i % 2 === 0 ? { ...n, move: { buzz: { frames: 3, steps: [0, 1, 2, 3], hold: true } } } : n));
  }
  if (opts.transpose) for (const k of ['tune', 'bass', 'chords']) parts[k] = parts[k].map((n) => ({ ...n, note: n.note + opts.transpose }));
  for (const k of opts.leave || []) delete parts[k];
  if (opts.parts) Object.assign(parts, opts.parts);
  return { rows: 64, channels: Object.fromEntries(['1A', '1B', '1C'].map((a) => [a, new Array(64).fill(null)])), parts };
}

// App: the loaded app (core, and presets.library for chosen sounds).
function simpleSong(App, o) {
  const opts = o || {};
  const core = App.core;
  const s = core.createSong({ title: 'Simple', rows: 64, target: { machine: opts.machine || 'ZX128' } });
  s.speed = STEP;
  s.patterns = (opts.blocks || [{}]).map(block);
  s.positions = opts.positions || s.patterns.map((_, i) => i);
  if (opts.sounds) {
    const lib = App.presets.library.sounds;
    s.partSounds = {};
    for (const [part, id] of Object.entries(opts.sounds)) {
      s.partSounds[part] = part === 'drums' ? id : typeof id === 'string' ? { id, name: lib[id].name, sound: lib[id].sound } : id;
    }
  }
  // Each part with no sound chosen keeps the earlier part default, and the
  // Drums the earlier Rock kit, as a song saved before the re-voice opens
  // with them (a song holds what it uses), so these songs sound as they did.
  const was = App.presets && App.presets.earlierPartSounds;
  if (was) {
    s.partSounds = s.partSounds || {};
    for (const part of ['tune', 'chords', 'bass']) {
      if (!s.partSounds[part]) s.partSounds[part] = { id: was[part].id, name: was[part].name, sound: JSON.parse(JSON.stringify(was[part].sound)) };
    }
    if (!s.partSounds.drums) s.partSounds.drums = was.drums.kit;
  }
  // A chosen sound with its own move (opts.soundMoves: { part: move }).
  for (const [part, move] of Object.entries(opts.soundMoves || {})) {
    s.partSounds[part] = { ...s.partSounds[part], sound: { ...s.partSounds[part].sound, move } };
  }
  require('./song-held.js').held(core, s);
  const check = core.validateSong(s);
  if (!check.ok) throw new Error('not a song: ' + check.errors[0]);
  return s;
}

const SONGS = {
  'four parts': {},
  'four parts, two blocks played twice': { blocks: [{}, { transpose: 2 }], positions: [0, 1, 0, 1] },
  'sounds chosen, with vibrato, slide in and fade out': { blocks: [{ moves: true }], sounds: { tune: 'vibratoLead', bass: 'sawBuzzBass', chords: 'coldPad', drums: 'chip' } },
  'moves on the note and the buzz, and a sound with its own move': {
    blocks: [{ ownMoves: true }],
    sounds: { tune: 'sawLead', bass: 'sawBuzzBass', chords: 'coldPad', drums: 'chip' },
    soundMoves: { chords: { note: { frames: 4, depth: 2 } } }
  },
  'a buzz lead and a buzz bass': { sounds: { tune: 'sawLead', bass: 'roundBuzzBass' } },
  'Tune, Bass and Chords': { blocks: [{ leave: ['drums'] }] },
  'Tune and Drums': { blocks: [{ leave: ['bass', 'chords'] }] },
  'Tune and Bass': { blocks: [{ leave: ['chords', 'drums'] }] },
};

module.exports = { SONGS, simpleSong, block, STEP };
