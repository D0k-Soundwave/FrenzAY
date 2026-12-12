// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-023, BGN-005. Play selection after a note was clicked: the note's
// own sound is heard first, then the chosen steps. A frame of the note's
// sound reported after the selection has begun belongs to the note, never
// to the selection, so the screen is told only frames the selection holds
// (the Metal starter, was Rock band until it was taken out in the ten-styles ruling, 11 December 2026; the third Bass note, Play selection).
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/ui/frame.js');
load('src/ui/simple-model.js');
load('src/ui/roll-model.js');
load('src/ui/write-tools-model.js');
load('src/ui/drum-model.js');
load('src/ui/chord-model.js');
load('src/presets/part-sounds.js');
load('src/presets/sound-library.js');
load('src/ui/sounds-model.js');
load('src/presets/beats.js');
load('src/presets/chord-sets.js');
load('src/presets/styles.js');
load('src/presets/songs.js');
const App = load('src/ui/start-model.js');
const { createStore, createTransport, startModel } = App.ui;

// A player that keeps what it was given and lets the test say which frame of which list began.
function fakePlayer(o, made) {
  const handlers = { position: [], ended: [], state: [] };
  let gen = 0;
  const p = {
    options: o, lists: [], context: { currentTime: 0 },
    on: (name, fn) => { handlers[name].push(fn); },
    start: () => Promise.resolve({ started: true }),
    play: (frames) => { gen += 1; p.lists[gen] = typeof frames[0][0] === 'number' ? [frames] : frames; return gen; },
    replace: (frames) => { gen += 1; p.lists[gen] = typeof frames[0][0] === 'number' ? [frames] : frames; return gen; },
    listen: () => {}, stop: () => {}, close: () => {},
    begun: (g, frame) => handlers.position.forEach((fn) => fn({ frame, at: 0, gen: g, count: frame + 1 })),
  };
  made.push(p);
  return p;
}
const settle = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };

describe('Play selection after a note was clicked', () => {
  it('a frame of the note\'s own sound that arrives after the selection began is not read from the selection\'s frames', async () => {
    const song = startModel.buildStarter('metal');
    const store = createStore({ song });
    const made = [];
    const win = { setTimeout: (fn) => { fn(); return 1; }, clearTimeout: () => {} };
    const transport = createTransport(store, win, { createPlayer: (o) => fakePlayer(o, made) });
    const heard = [];
    transport.onHeard((h) => heard.push(h));
    const pi = store.patternIndex();
    const bass = song.patterns[pi].parts.bass.slice().sort((a, b) => a.row - b.row);
    const note = bass[2];
    // The click on the note: its sound.
    expect(await transport.soundPart('bass', note)).toBe(true);
    const p = made[0];
    const noteGen = p.lists.length - 1;
    const noteFrames = p.lists[noteGen][0].length;
    // Play selection: the note's steps.
    expect(await transport.playSpan(note.row, note.row + note.length - 1, false)).toBe(true);
    await settle();
    const spanGen = p.lists.length - 1;
    const spanFrames = p.lists[spanGen][0].length;
    expect(spanGen).toBe(noteGen + 1);
    // Frames of the note (reported late) begin after the selection's list was given.
    expect(() => p.begun(noteGen, noteFrames - 1)).not.toThrow();
    expect(() => p.begun(noteGen, spanFrames + 3)).not.toThrow();
    // Every frame told to the screen is a frame of the selection, all chips there.
    p.begun(spanGen, 0);
    expect(heard.length).toBeGreaterThan(0);
    heard.forEach((h) => {
      expect(h.chips.length).toBe(p.lists[spanGen].length);
      h.chips.forEach((regs) => expect(Array.isArray(regs) || ArrayBuffer.isView(regs)).toBe(true));
    });
    expect(store.state.playing).toBe(true);
  });
});
