// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-025. What is playing at a row: the state the sequencer carries
// there, with the row each setting was last named on, and a note typed at a
// row starting from that state, so its frames are the whole song's at the row.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/frame.js');
load('src/core/state-here.js');
load('src/ui/transport-model.js');
const { core } = App;
const model = App.ui.transportModel;

const empty = (rows) => ({ rows, channels: App.core.songChips.cellsFrom([new Array(rows).fill(null), new Array(rows).fill(null), new Array(rows).fill(null)]) });

// One pattern of 16 rows at speed 3. Channel A: row 0 names sound 1, ornament 1
// and volume 6; row 4 a new note; row 8 a slide; row 12 another note. Channel B:
// row 2 names volume 9. The chip: row 6 sets noise 5 and speed 4; row 10 a buzz.
function song() {
  const s = core.createSong({ rows: 16, speed: 3 });
  s.samples.push({
    name: 'Two', loop: 1,
    frames: [
      { tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 },
      { tone: true, noise: false, env: false, volume: 12, pitch: 0, noiseOffset: 0, volumeSlide: 0 },
      { tone: true, noise: false, env: false, volume: 9, pitch: 0, noiseOffset: 0, volumeSlide: 0 }
    ]
  });
  s.ornaments.push({ name: 'Arp', loop: 0, steps: [0, 4, 7] });
  const p = empty(16);
  p.channels['1A'][0] = { note: 60, sample: 1, ornament: 1, volume: 6 };
  p.channels['1A'][4] = { note: 64 };
  p.channels['1A'][8] = { note: 67, effects: [{ type: 'slide', delay: 1, step: 3 }] };
  p.channels['1A'][12] = { note: 69 };
  p.channels['1B'][2] = { note: 48, sample: 0, volume: 9 };
  p.channels['1B'][11] = { volume: 4 };
  p.channels['1C'][6] = { noise: 5, effects: [{ type: 'speed', frames: 4 }] };
  p.channels['1C'][10] = { note: 40, sample: 0, envelope: { shape: 10, period: 300 } };
  s.patterns = [p];
  s.positions = [0];
  s.loopPosition = 0;
  require('../../helpers/song-held.js').held(global.App.core, s);
  expect(core.validateSong(s).errors).toEqual([]);
  return s;
}
const at = (s, row, position) => core.stateAt(s, position || 0, row);
const chan = (rec, c) => rec.state.chips[Math.floor(c / 3)].channels[c % 3];
const chip = (rec) => rec.state.chips[0];

describe('the state at a row', () => {
  it('carries what an earlier row named, and says where it was named', () => {
    const s = song();
    const r = at(s, 3);
    expect(chan(r, 0).sample).toBe(1);
    expect(chan(r, 0).ornament).toBe(1);
    expect(chan(r, 0).volume).toBe(6);
    const o = r.origins.channels[0];
    expect(core.placeOf(o.sample)).toEqual({ position: 0, row: 0 });
    expect(core.placeOf(o.ornament)).toEqual({ position: 0, row: 0 });
    expect(core.placeOf(o.volume)).toEqual({ position: 0, row: 0 });
    expect(core.placeOf(r.origins.channels[1].volume)).toEqual({ position: 0, row: 2 });
    expect(core.placeOf(at(s, 1).origins.channels[1].volume)).toEqual({ position: 0, row: 0 });   // not named yet: the start
  });

  it('a later row naming a setting moves its row, and keeps the one before as "was"', () => {
    const s = song();
    const r = at(s, 11);
    expect(chan(r, 1).volume).toBe(4);
    expect(core.placeOf(r.origins.channels[1].volume)).toEqual({ position: 0, row: 11 });
    expect(r.origins.channels[1].volumeWas.value).toBe(9);
    expect(core.placeOf(r.origins.channels[1].volumeWas.at)).toEqual({ position: 0, row: 2 });
  });

  it('a note restarts the sound and the ornament and ends a slide, and leaves their names and rows', () => {
    const s = song();
    // Row 7: the slide named on row 8 is not yet; row 9 has it in force.
    const sliding = at(s, 9);
    expect(chan(sliding, 0).slideCounter).toBeGreaterThan(0);
    expect(chan(sliding, 0).slideStep).toBe(3);
    expect(core.placeOf(sliding.origins.channels[0].glide)).toEqual({ position: 0, row: 8 });
    // Row 12: a new note: the slide has ended; sound and ornament start again.
    const after = at(s, 12);
    expect(chan(after, 0).slideAmount).toBe(0);
    expect(chan(after, 0).slideCounter).toBe(0);
    expect(chan(after, 0).lanePos).toEqual([0, 0, 0, 0, 0, 0]);
    expect(chan(after, 0).ornamentPos).toBe(0);
    expect(chan(after, 0).note).toBe(69);
    expect(chan(after, 0).sample).toBe(1);
    expect(chan(after, 0).ornament).toBe(1);
    expect(core.placeOf(after.origins.channels[0].sample)).toEqual({ position: 0, row: 0 });
    expect(core.placeOf(after.origins.channels[0].note)).toEqual({ position: 0, row: 12 });
  });

  it('the sound and ornament are part-way through between notes', () => {
    const s = song();
    const r = at(s, 7);   // row 4's note began 3 rows of 3 frames before (the speed is 4 from row 6)
    expect(chan(r, 0).lanePos[0]).toBeGreaterThan(0);
    expect(chan(r, 0).ornamentPos).toBeGreaterThan(0);
  });

  it('the chip: speed, noise and buzz, each with its row', () => {
    const s = song();
    const early = at(s, 5);
    expect(early.speed).toBe(3);
    expect(core.placeOf(early.origins.chip.speed)).toEqual({ position: 0, row: 0 });
    const r = at(s, 10);
    expect(r.speed).toBe(4);
    expect(chip(r).baseNoise).toBe(5);
    expect(core.placeOf(r.origins.chip.speed)).toEqual({ position: 0, row: 6 });
    expect(core.placeOf(r.origins.chip.noise)).toEqual({ position: 0, row: 6 });
    expect(core.placeOf(r.origins.chip.buzz)).toEqual({ position: 0, row: 10 });
    expect(chip(r).envelopePeriod).toBe(300);
    expect(chan(r, 2).envelopeOn).toBe(true);
    expect(core.placeOf(r.origins.channels[2].buzz)).toEqual({ position: 0, row: 10 });
  });

  it('is read for a row of any position, and nothing for a row the song never reaches', () => {
    const s = song();
    s.patterns.push(empty(4));
    s.positions = [0, 1];
    const later = core.stateAt(s, 1, 2);
    expect(later).not.toBe(null);
    expect(chan(later, 0).volume).toBe(6);   // carried across the pattern
    expect(core.stateAt(s, 1, 9)).toBe(null);
    expect(core.stateAt(s, 5, 0)).toBe(null);
  });

  it('is kept for the song and read again for a changed one', () => {
    const s = song();
    expect(at(s, 3)).toBe(at(s, 3));
    const t = JSON.parse(JSON.stringify(s));
    t.patterns[0].channels['1A'][0].volume = 2;
    expect(chan(at(t, 3), 0).volume).toBe(2);
    expect(chan(at(s, 3), 0).volume).toBe(6);
  });

  it('playing the song with the hook gives the frames it gave without it', () => {
    const s = song();
    const plain = core.sequenceSong(s);
    const watched = core.sequenceSong(s, { watch: () => {} });
    expect(watched.frames.length).toBe(plain.frames.length);
    for (let i = 0; i < plain.frames.length; i++) expect(Array.from(watched.frames[i])).toEqual(Array.from(plain.frames[i]));
  });
});

describe('a note typed at a row sounds with the state in force there', () => {
  // Channel A's tone, volume and mixer bits.
  const mine = (f, c) => [f[c * 2], f[c * 2 + 1], f[8 + c], (f[7] >> c) & 1, (f[7] >> (c + 3)) & 1];

  it('its frames are the whole song\'s at the row (the note already there)', () => {
    const s = song();
    const whole = core.sequenceSong(s);
    const row = whole.rows.find((x) => x.position === 0 && x.row === 4);
    const cell = s.patterns[0].channels['1A'][4];
    const typed = model.noteFrames(s, cell, 0, core.sequenceSong, { position: 0, row: 4 })[0];
    expect(typed.length).toBe(25);
    // Row 4 is 3 frames, row 5 and the rows after it have no note on A: the
    // note sounds on to the next cell on A, at row 8.
    const frames = 4 * 3 - 0;   // rows 4 to 7 hold the note [C: 4 rows x 3 frames]; row 6 makes the speed 4
    for (let i = 0; i < Math.min(frames, 10); i++) {
      expect(mine(typed[i], 0), 'frame ' + i).toEqual(mine(whole.frames[row.frame + i], 0));
    }
    // The state is really in it: volume 6 of the whole song, not the 15 of a lone note.
    expect(typed[0][8]).toBeLessThan(15);
  });

  it('every row of channel A with a note gives the same as the whole song, while the note lasts', () => {
    const s = song();
    const whole = core.sequenceSong(s);
    [4, 8, 12].forEach((r) => {
      const row = whole.rows.find((x) => x.position === 0 && x.row === r);
      const cell = s.patterns[0].channels['1A'][r];
      const typed = model.noteFrames(s, cell, 0, core.sequenceSong, { position: 0, row: r })[0];
      // Up to the next row with a cell on A: 3 frames of this row, plus the quiet rows.
      for (let i = 0; i < 9; i++) {
        expect(mine(typed[i], 0), 'row ' + r + ' frame ' + i).toEqual(mine(whole.frames[row.frame + i], 0));
      }
    });
  });

  it('a note with no state taken from the song is what it was: the lone cell at full volume', () => {
    const s = song();
    const lone = model.noteFrames(s, { note: 64, sample: 0 }, 0, core.sequenceSong)[0];
    expect(lone[0][8]).toBe(15);
  });

  it('a note tried where the song has another takes the state in force and starts as a new note', () => {
    const s = song();
    const typed = model.noteFrames(s, { note: 72 }, 0, core.sequenceSong, { position: 0, row: 3 })[0];
    // The sound, the volume and the ornament named on row 0 are in force on row 3.
    const withState = model.noteFrames(s, { note: 72, sample: 1, ornament: 1, volume: 6 }, 0, core.sequenceSong)[0];
    for (let i = 0; i < 12; i++) expect(mine(typed[i], 0), 'frame ' + i).toEqual(mine(withState[i], 0));
  });

  it('the other channels are silent', () => {
    const s = song();
    const typed = model.noteFrames(s, s.patterns[0].channels['1A'][4], 0, core.sequenceSong, { position: 0, row: 4 })[0];
    for (let i = 0; i < 6; i++) { expect(typed[i][9]).toBe(0); expect(typed[i][10]).toBe(0); }
  });

  it('a place the song never reaches sounds as a lone note', () => {
    const s = song();
    const a = model.noteFrames(s, { note: 64, sample: 0 }, 0, core.sequenceSong, { position: 4, row: 2 })[0];
    const b = model.noteFrames(s, { note: 64, sample: 0 }, 0, core.sequenceSong)[0];
    for (let i = 0; i < 25; i++) expect(Array.from(a[i])).toEqual(Array.from(b[i]));
  });
});

describe('a part note clicked in the Simple roll plays at the speed in force', () => {
  it('the speed at a block is the pace the earlier rows left', () => {
    const s = song();
    s.patterns.push(empty(4));
    s.positions = [0, 1];
    const pace = core.paceAt(s, 1);
    expect(core.paceLength(pace)).toBe(4);   // row 6 of the first block set speed 4
    expect(core.paceLength(core.paceAt(s, 0))).toBe(3);
  });
});
