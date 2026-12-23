// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-026. "Between projects": cells pasted into another project bring their sounds; a sound already
// there that is identical is used, not added again; a block written for another chip clock is retuned
// through the chip switch's rule; the text of a copied block carries the sounds to another window.
'use strict';
const heldSong = (s) => require('../../helpers/song-held.js').held(global.App.core, s);
const { describe, it, expect, load, gridOf } = require('../../helpers/harness.js');
const App = load('src/ui/frame.js');
load('src/ui/tracker.js');
load('src/conversion/chip-switch.js');
const { named, ref } = require('../../helpers/instrument-ids.js');
const { createStore, tracker, pasteAtCursor } = App.ui;
const { createSong, validateSong } = App.core;

// The first instrument as the editors hold it (a new song holds it stored, FMT-032), made brighter.
const bright = (s) => { const x = JSON.parse(JSON.stringify(App.core.instrumentForm.editable(s))); x.name = 'Bright'; x.frames[0].volume = 11; return x; };

function source(clock) {
  const s = createSong({ rows: 8, target: clock ? { clock, chips: 1 } : undefined });
  s.samples.push(bright(s.samples[0]));
  s.patterns[0].channels['1A'][0] = { note: 60, sample: 1 };
  s.patterns[0].channels['1A'][1] = { note: 62, sample: 0 };
  require('../../helpers/song-held.js').held(global.App.core, s);
  expect(validateSong(heldSong(s)).errors).toEqual([]);
  return s;
}
const blockOf = (s) => tracker.copyBlock(gridOf(s.patterns[0]), { row: 0, channel: 0 }, { row: 1, channel: 0 });

describe('carryBlock', () => {
  it('adds the sound a cell uses to a project that lacks it, and renumbers the cell', () => {
    const from = source();
    const block = blockOf(from);
    const origin = tracker.soundsOfBlock(from, block);
    expect(Object.keys(origin.samples).sort()).toEqual(['0', '1']);
    const dest = createSong({ rows: 8 });
    const r = tracker.carryBlock(dest, block, origin);
    expect(r.added).toBe(1);
    expect(r.reused).toBe(1);
    expect(dest.samples.length).toBe(2);
    expect(r.block.channels[0][0].sample).toBe(1);
    expect(r.block.channels[0][1].sample).toBe(0);
    expect(validateSong(heldSong(dest)).errors).toEqual([]);
  });

  it('uses an identical sound already there, whatever it is called and wherever it stands', () => {
    const from = source();
    const block = blockOf(from);
    const dest = createSong({ rows: 8 });
    dest.samples.unshift(bright(dest.samples[0]));
    dest.samples[0].name = 'Mine';
    const r = tracker.carryBlock(dest, block, tracker.soundsOfBlock(from, block));
    expect(r.added).toBe(0);
    expect(dest.samples.length).toBe(2);
    expect(r.block.channels[0][0].sample).toBe(0);
    expect(r.block.channels[0][1].sample).toBe(1);
  });

  // The room is the song's own (FMT-040: 255 instruments; core.SONG_LIMITS), not PT3's 31.
  it('leaves a sound out, and says so, where the project has no room for it', () => {
    const from = source();
    const block = blockOf(from);
    const dest = createSong({ rows: 8 });
    while (dest.samples.length < App.core.SONG_LIMITS.samples) { const x = JSON.parse(JSON.stringify(App.core.instrumentForm.editable(dest.samples[0]))); x.frames[0].volume = 1 + dest.samples.length % 14; x.frames[0].pitch = dest.samples.length; dest.samples.push(x); }
    const r = tracker.carryBlock(dest, block, tracker.soundsOfBlock(from, block));
    expect(r.left).toBe(1);
    expect(r.block.channels[0][0].sample).toBe(undefined);
    expect(dest.samples.length).toBe(App.core.SONG_LIMITS.samples);
  });

  it('retunes a block written for another clock, so each note keeps its pitch', () => {
    const from = source(1750000);
    const lines = App.core.instrumentForm.editable(from.samples[1]);
    lines.frames[0].pitch = 40;
    from.samples[1] = App.core.instrumentForm.withLines(from.samples[1], lines.frames, lines.loop);
    from.patterns[0].channels['1A'][0].envelope = { shape: 8, period: 1000 };
    const block = blockOf(from);
    const origin = tracker.soundsOfBlock(from, block);
    const dest = createSong({ rows: 8, target: { clock: 1773400, chips: 1 } });
    const r = tracker.carryBlock(dest, block, origin);
    expect(r.retuned).toBe(true);
    const was = block.channels[0][0].envelope.period;
    const now = r.block.channels[0][0].envelope.period;
    expect(now).toBe(Math.round(was * 1773400 / 1750000));
    expect(dest.samples.some((x) => App.core.instrumentForm.editable(x).frames[0].pitch !== 40 && x.name === 'Bright')).toBe(true);
    // The block as given is untouched.
    expect(block.channels[0][0].envelope.period).toBe(was);
  });

  it('does nothing to the sounds of a block written for the same clock beyond renumbering', () => {
    const from = source();
    const block = blockOf(from);
    const dest = createSong({ rows: 8 });
    const r = tracker.carryBlock(dest, block, tracker.soundsOfBlock(from, block));
    expect(r.retuned).toBe(false);
    expect(r.block.channels[0][0].envelope).toBe(undefined);
  });
});

describe('the text of a copied block', () => {
  it('carries the sounds and where it came from to another window, and reads them back', () => {
    const from = source();
    const block = blockOf(from);
    const origin = tracker.soundsOfBlock(from, block);
    const text = tracker.blockToText(block, { token: 'a:1', origin });
    const back = tracker.blockFromText(text);
    expect(back.from.token).toBe('a:1');
    expect(back.from.origin.clock).toBe(from.target.clock);
    expect(Object.keys(back.from.origin.samples).sort()).toEqual(['0', '1']);
    expect(back.channels).toEqual(block.channels);
  });
  it('drops sounds that are not the right shape and still reads the rows', () => {
    const block = { rows: 1, channels: [[{ note: 60 }]] };
    const text = tracker.blockToText(block, { token: 'a:1', origin: { clock: 1773400, samples: { x: {} }, ornaments: {} } });
    const back = tracker.blockFromText(text);
    expect(back.from).toBe(undefined);
    expect(back.rows).toBe(1);
  });
  it('is the same text as before where nothing travels with it', () => {
    const block = { rows: 1, channels: [[{ note: 60 }]] };
    expect(tracker.blockFromText(tracker.blockToText(block))).toEqual(block);
  });
});

describe('pasting from another project through the store', () => {
  it('is one undo step and brings the sound; pasting into the same project does not', () => {
    const from = source();
    const block = blockOf(from);
    const origin = tracker.soundsOfBlock(from, block);
    const dest = createSong({ rows: 8 });
    const store = createStore({ song: dest });
    store.set({ editMode: true, row: 2, channel: 0, anchor: null });
    pasteAtCursor(store, block, { from: { token: 'elsewhere:1', origin } });
    expect(store.state.song.samples.length).toBe(2);
    expect(ref(store.pattern().channels['1A'][2])).toEqual(named(App, store.state.song, 1));
    expect(store.history().undo).toBe(1);
    store.undo();
    expect(store.state.song.samples.length).toBe(1);
    // The same project: the numbers stand as copied.
    pasteAtCursor(store, block, { from: { token: store.projectToken(), origin } });
    expect(store.state.song.samples.length).toBe(1);
    expect(ref(store.pattern().channels['1A'][2])).toEqual(named(App, store.state.song, 0));   // the one it could not name: the first instrument, as the first note of its column
  });
});

describe('drum hits and tracker cells', () => {
  load('src/presets/part-sounds.js');
  load('src/ui/drum-model.js');
  const kitOf = (song) => App.core.kitOf(song);

  it('hits pasted into the tracker become notes on samples that play the kit\'s drums, and a second paste reuses the samples', () => {
    const song = createSong({ rows: 16 });
    const kit = kitOf(song);
    const hits = [{ drum: 'kick', step: 0, level: 3 }, { drum: 'snare', step: 4, level: 2 }, { drum: 'kick', step: 8, level: 1 }];
    const first = tracker.hitsBlock(song, hits, kit);
    expect(first.added).toBe(2);
    expect(first.block.rows).toBe(9);
    const cells = first.block.channels[0];
    expect(cells[0].sample).toBe(cells[8].sample);
    expect(cells[0].sample).not.toBe(cells[4].sample);
    expect(cells[0].volume).toBe(15);
    expect(cells[8].volume).toBe(10);
    expect(validateSong(heldSong(song)).errors).toEqual([]);
    const again = tracker.hitsBlock(song, hits, kit);
    expect(again.added).toBe(0);
  });

  it('and cells that play drums are hits again, level and place kept', () => {
    const song = createSong({ rows: 16 });
    const kit = kitOf(song);
    const hits = [{ drum: 'kick', step: 0, level: 3 }, { drum: 'snare', step: 4, level: 2 }, { drum: 'kick', step: 8, level: 1 }];
    const block = tracker.hitsBlock(song, hits, kit).block;
    const samples = {};
    song.samples.forEach((x, i) => { samples[i] = x; });
    const back = App.ui.drumModel.hitsOfCells(kit, block, samples);
    expect(back.map((h) => [h.drum, h.step, h.level])).toEqual(hits.map((h) => [App.core.resolveDrum(kit, h.drum), h.step, h.level]));
  });

  it('ignores cells that play no drum', () => {
    const song = createSong({ rows: 8 });
    const kit = kitOf(song);
    const block = { rows: 2, channels: [[{ note: 60, sample: 0 }, null]] };
    expect(App.ui.drumModel.hitsOfCells(kit, block, { 0: song.samples[0] })).toEqual([]);
  });
});
