// SPDX-License-Identifier: GPL-3.0-or-later
// Whole-note hiss (D0k, 8 December 2026): the notes of a planner result
// whose hiss is cut in and out. For each note of a melodic part whose sound
// uses hiss, the frames its part is heard alone on a channel and its sound
// asks for hiss there (by the age the planner gives the voice) are its
// asked frames; the frames of those it was heard with the noise on are its
// heard frames. A note keeps its hiss whole when it is heard on every asked
// frame or on none. -> [{ part, note, asked, heard }] for every note that
// is neither.
'use strict';

const MELODIC = ['tune', 'bass', 'echo', 'chords'];
const noiseOn = (r, c) => (r[7] & (8 << c)) === 0;

function asks(noise, age) {
  return noise.all === true || (Array.isArray(noise.frames) && noise.frames.indexOf(age) !== -1);
}

function wholeNoteBreaks(input, r) {
  const out = [];
  const length = r.frames.length;
  for (const part of MELODIC) {
    const p = input.parts[part];
    if (!p || !p.sound || !p.sound.noise) continue;
    const list = part === 'chords' ? p.chords : p.notes;
    const order = list.map((n, i) => i).sort((x, y) => list[x].on - list[y].on || x - y);
    order.forEach((i, k) => {
      const n = list[i];
      const end = k + 1 < order.length ? list[order[k + 1]].on : length;
      let asked = 0;
      let heard = 0;
      for (let f = n.on; f < Math.min(end, length); f++) {
        for (let c = 0; c < 3; c++) {
          const v = r.voices[f][c];
          if (r.lanes[f][c] !== part || !v || v.layer || v.age === null) continue;
          if (!asks(p.sound.noise, v.age)) continue;
          asked++;
          if (noiseOn(r.frames[f], c) && r.frames[f][6] === p.sound.noise.period) heard++;
        }
      }
      if (heard > 0 && heard < asked) out.push({ part, note: i, asked, heard });
    });
  }
  return out;
}

module.exports = { wholeNoteBreaks };
