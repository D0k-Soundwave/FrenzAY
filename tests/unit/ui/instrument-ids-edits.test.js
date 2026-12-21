// SPDX-License-Identifier: GPL-3.0-or-later
// The edits that add or carry an instrument, in a list whose ids are not
// its places (FMT-033): cells pasted from another project bring their
// sounds under the lowest free ids and name them by id; drum hits pasted
// as cells do the same; a paste keeps a cell naming an instrument the list
// has by its id; From notes adds its instrument under the lowest free id;
// a sound's WAV plays an instrument that holds an id; a block of cells
// copied to part notes names the first instrument by its id; the studio's
// change to a sound keeps its slot's id.
// REQ: FMT-033, EDT-026, SND-029.
'use strict';
const heldSong = (s) => require('../../helpers/song-held.js').held(global.App.core, s);
const { describe, it, expect, load, gridOf } = require('../../helpers/harness.js');
const G = require('../../helpers/plan-guard.js');
const App = G.app();
['src/ui/frame.js', 'src/ui/tracker.js', 'src/conversion/chip-switch.js', 'src/ui/from-notes-model.js', 'src/ui/strings-sound-tools-en.js',
  'src/ui/sound-wav-model.js', 'src/core/list-items.js'].forEach((f) => load(f));
const core = App.core;
const tracker = App.ui.tracker;
const copy = (v) => JSON.parse(JSON.stringify(v));
const errorsOf = (s) => core.validateSong(heldSong(s), { firstNotes: false }).errors;
const line = (volume, o) => Object.assign({ tone: true, noise: false, env: false, volume, pitch: 0, noiseOffset: 0, volumeSlide: 0 }, o || {});
const inst = (name, volume) => ({ name, loop: 0, frames: [line(volume)] });
const ids = (s) => s.samples.map((x, i) => core.instrumentIdAt(s, i));

// A song whose list holds ids in another order, with a gap: d (3), a (0), c (2).
function idSong() {
  const s = core.createSong({ rows: 8 });
  s.samples = [inst('a', 15), inst('b', 12), inst('c', 9), inst('d', 6)];
  core.moveItems(s, 'instruments', [3], 0);
  core.deleteItems(s, 'instruments', [2]);
  expect(ids(s)).toEqual([3, 0, 2]);
  expect(errorsOf(s)).toEqual([]);
  require('../../helpers/song-held.js').held(global.App.core, s);
  return s;
}

describe('cells pasted from another project bring their sounds by id', () => {
  it('soundsOfBlock keeps each sound by the id its cells name, the copy without the id', () => {
    const s = idSong();
    s.patterns[0].channels['1A'][0] = { note: 60, sample: 3 };
    s.patterns[0].channels['1A'][1] = { note: 62, sample: 2 };
    const block = tracker.copyBlock(gridOf(s.patterns[0]), { row: 0, channel: 0 }, { row: 1, channel: 0 });
    const origin = tracker.soundsOfBlock(s, block);
    expect(Object.keys(origin.samples).sort()).toEqual(['2', '3']);
    expect(origin.samples[3].name).toBe('d');
    expect(origin.samples[2].name).toBe('c');
    expect(origin.samples[3].id).toBe(undefined);
  });

  it('carryBlock: an identical sound is used by its id, a new one goes under the lowest free id; the song stays valid', () => {
    const from = core.createSong({ rows: 8 });
    from.samples = [inst('c', 9), inst('new', 4)];
    from.patterns[0].channels['1A'][0] = { note: 60, sample: 0 };
    from.patterns[0].channels['1A'][1] = { note: 62, sample: 1 };
    const block = tracker.copyBlock(gridOf(from.patterns[0]), { row: 0, channel: 0 }, { row: 1, channel: 0 });
    const origin = tracker.soundsOfBlock(from, block);
    const dest = idSong();
    const r = tracker.carryBlock(dest, block, origin);
    expect(r.reused).toBe(1);
    expect(r.added).toBe(1);
    expect(ids(dest)).toEqual([3, 0, 2, 1]);
    expect(dest.samples[3].name).toBe('new');
    expect(r.block.channels[0][0].sample).toBe(2);
    expect(r.block.channels[0][1].sample).toBe(1);
    expect(errorsOf(dest)).toEqual([]);
  });

  it('pasteBlock with the song: a cell naming an id the list has keeps it; one it lacks loses it', () => {
    const s = idSong();
    const block = { rows: 2, channels: [[{ note: 60, sample: 3 }, { note: 62, sample: 1 }]] };
    const r = tracker.pasteBlock(gridOf(s.patterns[0]), block, { row: 0, channel: 0 }, { samples: s.samples.length, ornaments: s.ornaments.length, song: s });
    expect(r.noInstrument).toBe(1);
    expect(s.patterns[0].channels['1A'][0]).toEqual({ note: 60, sample: 3 });
    expect(s.patterns[0].channels['1A'][1]).toEqual({ note: 62 });
  });

  it('hitsBlock: a drum\'s instrument is added under the lowest free id and its hits name that id', () => {
    const s = idSong();
    const kit = core.kitOf(s);
    const drum = kit.drums[0];
    const made = tracker.hitsBlock(s, [{ drum: drum.id, step: 0, level: 3 }, { drum: drum.id, step: 2, level: 1 }], kit);
    expect(made.added).toBe(1);
    expect(ids(s)).toEqual([3, 0, 2, 1]);
    expect(made.block.channels[0][0].sample).toBe(1);
    expect(made.block.channels[0][2].sample).toBe(1);
    expect(errorsOf(s)).toEqual([]);
    // Again: the same instrument is found, by its id.
    const again = tracker.hitsBlock(s, [{ drum: drum.id, step: 0, level: 2 }], kit);
    expect(again.added).toBe(0);
    expect(again.block.channels[0][0].sample).toBe(1);
  });
});

describe('From notes, a sound\'s WAV and a block copied to part notes', () => {
  const model = App.ui.fromNotesModel;
  const flat = model.envelopeOfSample(inst('flat', 12));
  const note = (n, row, length) => ({ note: n, row, length, envelope: flat });

  it('From notes adds its instrument under the lowest free id and says that id', () => {
    const s = idSong();
    const b = model.build([note(60, 0, 4), note(64, 4, 4)], { framesPerRow: 3, mode: 'same', name: 'Run' });
    const r = model.addTo(s, b);
    expect(r.ok).toBe(true);
    expect(r.sample).toBe(1);
    expect(core.instrumentOf(s, 1).name).toBe('Run');
    expect(errorsOf(s)).toEqual([]);
    const heard = model.heard(idSong(), b, { times: 1 });
    expect(heard.length > 0).toBe(true);
  });

  it('a sound\'s WAV plays an instrument that holds an id as one that holds none', () => {
    const wav = App.ui.soundWavModel;
    const s = idSong();
    const own = s.samples[1];
    expect(own.id).toBe(0);
    const plain = copy(own);
    delete plain.id;
    const a = wav.framesOf({ kind: 'sample', sample: own }, 60, { length: 0.2 });
    const b = wav.framesOf({ kind: 'sample', sample: plain }, 60, { length: 0.2 });
    expect(a.length > 0).toBe(true);
    expect(a.map((f) => Array.from(f).join(','))).toEqual(b.map((f) => Array.from(f).join(',')));
    expect(a.some((f) => (f[8] & 15) > 0 || (f[9] & 15) > 0)).toBe(true);
  });

  it('a column that names no instrument, copied to part notes, names the first instrument by its id', () => {
    const s = idSong();
    s.speed = 3;
    s.patterns[0].channels['1C'][0] = { note: 36 };
    s.patterns[0].channels['1C'][4] = { note: 'off' };
    expect(errorsOf(s)).toEqual([]);
    const clip = core.partCells.copy(s, 0, { rows: [0, 3], channels: [2, 2] });
    expect(clip.notes.length).toBe(1);
    expect(clip.notes[0].note.cells[0]).toEqual({ at: 0, sample: 3 });
  });
});
