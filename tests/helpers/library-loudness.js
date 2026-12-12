// SPDX-License-Identifier: GPL-3.0-or-later
// How loud a library sound is heard, measured as the scene shortlist page
// measured its sounds: one note held 50 frames (1 s at 50.02 frames a
// second) and heard for 150, rendered in mono at full part loudness, and the
// loudest 0.4 s stretch of it (its RMS level, in dBFS) taken as its level.
// A melodic sound is measured at the middle of its family's usual range, a
// drum or an effect at the note its song played it (the middle of its range).
'use strict';

const HOLD = 50;          // [P: the shortlist page's held note, 50 frames]
const LENGTH = 150;       // [P: the shortlist page's hold measure, the note and 100 frames after]
const WINDOW_S = 0.4;     // [P: the shortlist page's loudest stretch, 0.4 s, after EBU R128's momentary loudness]
const HOP_S = 0.1;        // [P: the shortlist page, a stretch every 0.1 s]
const SAMPLE_RATE = 44100;
const MACHINE = 'ZX128';
// [P: the families' usual ranges, src/presets/chip-library.js: lead C3-C7, bass C1-C4, pad C2-C6; their middle notes C5, C2 (rounded down to a C), C4]
const FAMILY_NOTE = { lead: 72, bass: 36, pad: 60 };

function make(App) {
  const core = App.core;
  const noteOf = (entry) => FAMILY_NOTE[entry.family] !== undefined ? FAMILY_NOTE[entry.family] : entry.range[0] + 12;
  function frames(sound, note) {
    return App.allocator.plan({ machine: MACHINE, length: LENGTH,
      parts: { tune: { sound: sound, loudness: 15, notes: [{ note: note, on: 0, off: HOLD }] } } }).frames;
  }
  // The loudest 0.4 s, in dBFS.
  function loudness(sound, note) {
    const out = App.engine.renderOffline(frames(sound, note).map((f) => Array.prototype.slice.call(f)),
      { rate: 50.02, sampleRate: SAMPLE_RATE, clock: core.CLOCKS[MACHINE], chipType: 'AY', stereo: 'MONO', machine: MACHINE });
    const x = out.left, n = x.length;
    const win = Math.round(WINDOW_S * SAMPLE_RATE), hop = Math.round(HOP_S * SAMPLE_RATE);
    const sq = new Float64Array(n + 1);
    for (let i = 0; i < n; i++) sq[i + 1] = sq[i] + x[i] * x[i];
    let best = n <= win ? sq[n] / Math.max(1, n) : 0;
    for (let s = 0; s + win <= n; s += hop) best = Math.max(best, (sq[s + win] - sq[s]) / win);
    return best > 0 ? 10 * Math.log10(best) : -Infinity;
  }
  // The steps a sound's level can move: down while it is still heard, up to 15.
  function room(sound) {
    const digits = [sound.volume].concat(sound.lite ? [sound.lite.volume] : []).join('').replace(/\|/g, '');
    let most = 0;
    for (const c of digits) most = Math.max(most, parseInt(c, 16));
    return { down: Math.min(0, -(most - 1)), up: 15 - most };
  }
  const shifted = (sound, step) => App.presets.shiftLevel(sound, step);
  return { loudness: loudness, room: room, shifted: shifted, noteOf: noteOf };
}

module.exports = { make, HOLD, LENGTH, WINDOW_S, FAMILY_NOTE };
