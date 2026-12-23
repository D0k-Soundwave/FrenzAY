// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-024, VCH-010, FMT-030, FMT-035, NFR-011.
// Mute and solo on labelled blocks (one-format.md 5.2): a mask over the
// labelled cells by their labels, frame by frame; nothing stored, no room
// given away (the planner's rule: a channel whose every part heard on a frame
// is silenced is turned to volume 0, the tone, noise and buzz kept).
// - A labelled song muted or soloed plays frame for frame as the same song of
//   parts given the same mute or solo, on the 128K and the Pentagon.
// - A hit beside a note (one cell, labelled as the note) mutes apart from the
//   note, both ways: Drums muted silences the drum's frames and keeps the
//   note's; the note's part muted silences the note's frames and keeps the
//   drum's.
// - Nothing is stored: the song is the same after playing; with nothing muted
//   the song plays as before.
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const C = require('../../helpers/cell-cases.js');

const App = C.app();
const core = App.core;
const clone = (x) => JSON.parse(JSON.stringify(x));

// Four parts on three channels: the drums take their turns on the Chords' second channel, so the kick at row 0 shares
// the chord note's head cell and the snare at row 8 one of its rest cells.
const BUSY = {
  tune: [{ row: 0, length: 8, note: 72, sound: 'plain' }, { row: 8, length: 8, note: 74, sound: 'plain' }],
  bass: [{ row: 0, length: 16, note: 36 }],
  chords: [{ row: 0, length: 16, note: 60 }, { row: 0, length: 16, note: 64 }],
  drums: [{ row: 0, drum: 'kick' }, { row: 8, drum: 'snare' }]
};
const FULL = { tune: [{ row: 0, length: 8, note: 72, sound: 'plain' }, { row: 8, length: 6, note: 76, sound: 'plain' }], bass: [{ row: 0, length: 16, note: 36 }], drums: [{ row: 4, drum: 'snare' }, { row: 12, drum: 'kick', level: 3 }] };

function partsSong(machine, blocks, positions) {
  const s = C.blank(machine, 16, 6, blocks.length, positions);
  blocks.forEach((parts, b) => { s.patterns[b].parts = clone(parts); });
  C.held(s);
  const copies = core.withCopies(s);
  if (copies) core.setPartSounds(s, copies);
  return s;
}
function labelled(P) {
  const L = clone(P);
  L.patterns.forEach((p, pi) => { if (core.blockKind(L, pi) === 'parts') core.planCells.place(L, pi); });
  return L;
}
const heard = (song, listen) => C.textOf(core.sequenceSong(clone(song), listen ? { listen } : undefined).frames);
function sameFrames(want, got, label) {
  expect(got.length, label).toBe(want.length);
  const at = want.findIndex((v, i) => v !== got[i]);
  expect(at === -1 ? null : { frame: at, want: want[at], got: got[at] }, label).toBe(null);
}
// The frames where channel c's level differs between two plays.
const levelsDiffer = (a, b, c) => a.map((x, i) => (x.split(',')[8 + c] !== b[i].split(',')[8 + c] ? i : -1)).filter((i) => i >= 0);

for (const m of C.MACHINES) {
  const on = ' (' + C.NAME[m] + ')';
  describe('mute and solo on labelled blocks: a mask by the labels, frame by frame' + on, () => {
    it('the hit beside a note shares the note\'s cell, as the case needs' + on, () => {
      const L = labelled(partsSong(m, [BUSY], [0]));
      const cells = core.songChips.cellsOfChannel(L.patterns[0], 1);
      expect(cells[0].hit !== undefined && typeof cells[0].note === 'number').toBe(true);
      expect(core.labels.labelAt(L.patterns[0], { address: '1B', column: 0, row: 0 }).role).toBe('head');
    });
    for (const [name, listen] of [['Drums muted', { mute: ['drums'] }], ['Chords muted', { mute: ['chords'] }], ['Tune muted', { mute: ['tune'] }],
      ['Bass soloed', { solo: ['bass'] }], ['Drums soloed', { solo: ['drums'] }], ['Tune and Drums muted', { mute: ['tune', 'drums'] }]]) {
      it(name + ': the labelled song plays frame for frame as the song of parts given the same' + on, () => {
        for (const [blocks, positions] of [[[BUSY], [0]], [[FULL, BUSY], [0, 1, 0]]]) {
          const P = partsSong(m, blocks, positions);
          const L = labelled(P);
          sameFrames(heard(P, listen), heard(L, listen), name);
        }
      });
    }
    it('a hit beside a note mutes apart from the note, both ways' + on, () => {
      const L = labelled(partsSong(m, [BUSY], [0]));
      const all = heard(L);
      const noDrums = heard(L, { mute: ['drums'] });
      const noChords = heard(L, { mute: ['chords'] });
      // Drums muted: some frames of channel B silent, the chord note's frames on it kept.
      const drumFrames = levelsDiffer(all, noDrums, 1);
      expect(drumFrames.length).toBeGreaterThan(0);
      drumFrames.forEach((f) => expect(Number(noDrums[f].split(',')[9]) & 0x1f).toBe(0));
      // Chords muted: channel B silent on the other frames, the drum's frames kept as they were.
      const chordFrames = levelsDiffer(all, noChords, 1);
      expect(chordFrames.length).toBeGreaterThan(0);
      chordFrames.forEach((f) => expect(drumFrames.indexOf(f)).toBe(-1));
      drumFrames.forEach((f) => expect(noChords[f]).toBe(all[f]));
      // Every frame of channel B is the drum's or the chord note's.
      const silentB = all.map((x, i) => i).filter((i) => (Number(all[i].split(',')[9]) & 0x1f) === 0);
      expect(drumFrames.length + chordFrames.length + silentB.length).toBe(all.length);
    });
    it('nothing stored: the song is the same after playing muted, and plays as before with nothing muted' + on, () => {
      const L = labelled(partsSong(m, [FULL, BUSY], [0, 1]));
      const before = JSON.stringify(L);
      const plain = C.textOf(core.sequenceSong(clone(L)).frames);
      core.sequenceSong(L, { listen: { mute: ['drums'] } });
      expect(JSON.stringify(L)).toBe(before);
      sameFrames(plain, heard(L, { mute: [], solo: [] }), 'nothing muted');
    });
  });
}

describe('one rule for the planner and the cells (NFR-011)', () => {
  it('core.laneSilenced: a lane is silenced when every part on it is; core.silencedParts the parts not heard', () => {
    const s = core.silencedParts({ mute: ['drums'] });
    expect(core.laneSilenced('drums', s)).toBe(true);
    expect(core.laneSilenced('bass+drums', s)).toBe(false);
    expect(core.laneSilenced('tune', s)).toBe(false);
    expect(core.laneSilenced(null, s)).toBe(false);
    expect(core.silencedParts({ solo: ['bass'] })).toEqual({ tune: true, drums: true, chords: true, echo: true });
    expect(core.silencedParts({ mute: [], solo: [] })).toBe(null);
    expect(core.silencedParts({ columns: { mute: ['0.1'] } })).toBe(null);
  });
});
