// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-033, EDT-025, UIX-009. The screens show and type an instrument by
// its place in the list, never by its stored id (J4s part 3c). A song whose
// list carries ids in another order shows each cell's instrument by its
// place in the tracker, the readout and the palette, and typing a place
// writes the right id. In every song of today ids equal places, so nothing
// seen changes.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/frame.js');
load('src/ui/tracker-model.js');
load('src/core/state-here.js');
load('src/ui/strings-here-en.js');
load('src/ui/playing-here-model.js');
load('src/ui/pro-palette.js');
const { core, ui } = App;
const tracker = ui.tracker;

const line = (volume) => ({ tone: true, noise: false, env: false, volume, pitch: 0, noiseOffset: 0, volumeSlide: 0 });
const inst = (name, id) => Object.assign({ name, loop: 0, frames: [line(15)] }, id === undefined ? {} : { id });
const empty = (rows) => ({ rows, channels: core.songChips.cellsFrom([new Array(rows).fill(null), new Array(rows).fill(null), new Array(rows).fill(null)]) });

// Place 0 is "Plain" with id 1, place 1 is "Lead" with id 0: the ids are in
// another order than the places.
function moved() {
  const s = core.createSong({ rows: 16, speed: 6 });
  s.samples = [inst('Plain', 1), inst('Lead', 0)];
  const p = empty(16);
  p.channels['1A'][0] = { note: 60, sample: 1, volume: 15 };
  p.channels['1B'][0] = { note: 64, sample: 0, volume: 15 };
  s.patterns = [p];
  s.positions = [0];
  s.loopPosition = 0;
  require('../../helpers/song-held.js').held(global.App.core, s);
  expect(core.validateSong(s).errors).toEqual([]);
  return s;
}

describe('the grid shows an instrument by its place', () => {
  it('a cell naming id 0 shows 02 where the list holds that instrument second', () => {
    const s = moved();
    expect(tracker.cellText({ note: 60, sample: 0 }, s).instrument).toBe('02');
    expect(tracker.cellText({ note: 60, sample: 1 }, s).instrument).toBe('01');
  });
  it('a song without ids, and a call without a song, show id + 1 as before', () => {
    const plain = core.createSong({ rows: 16, speed: 6 });
    plain.samples.push(inst('Two'));
    expect(tracker.cellText({ sample: 1 }, plain).instrument).toBe('02');
    expect(tracker.cellText({ sample: 1 }).instrument).toBe('02');
  });
  it('a drawn cell shows the place too, and a tag stays as it is', () => {
    const s = moved();
    expect(tracker.drawnText({ role: 'note', note: 60, sample: 0 }, '', s).instrument).toBe('02');
    expect(tracker.drawnText({ role: 'note', note: 60, sample: 0, tag: 'T1' }, '', s).instrument).toBe('T1');
  });
});

describe('typing a place writes the id', () => {
  it('typing 2 names the instrument second in the list, whose id is 0', () => {
    const s = moved();
    expect(tracker.keyToPatch('instrument', '2', { cell: null, song: s, samples: 2 })).toEqual({ sample: 0 });
    expect(tracker.keyToPatch('instrument', '1', { cell: null, song: s, samples: 2 })).toEqual({ sample: 1 });
  });
  it('the typed digit moves up from the shown place, not the stored id', () => {
    const s = moved();
    // The cell shows 02; typing 1 gives 0x21, out of range, so 1 alone: place 0, id 1.
    expect(tracker.keyToPatch('instrument', '1', { cell: { sample: 0 }, song: s, samples: 2 })).toEqual({ sample: 1 });
  });
  it('without a song it is the number typed less one, as before', () => {
    expect(tracker.keyToPatch('instrument', '2', { cell: null, samples: 2 })).toEqual({ sample: 1 });
  });
});

describe('the readout and the palette', () => {
  it('the readout numbers the sound by its place and names it by its id', () => {
    const s = moved();
    const r = ui.playingHereModel.read(s, { position: 0, row: 0, channel: 1 });
    const sound = r.channels[1].lines.filter((l) => l.kind === 'sound')[0];
    expect(sound.value.slice(0, 7)).toBe('02 Lead');
    expect(r.channels[1].name).toContain('Lead');
    expect(r.channels[0].name).toContain('Plain');
  });
  it('the palette lists the instruments in the list order, each naming its id', () => {
    const s = moved();
    const list = ui.proPalette.instrumentEntries(s);
    expect(list.map((e) => e.name)).toEqual(['01 Plain', '02 Lead']);
    expect(list.map((e) => e.sample)).toEqual([1, 0]);
  });
  it('a cell on an instrument of the palette finds its entry by the id', () => {
    const s = moved();
    s.palette = { sounds: [{ id: 'p1', kind: 'instrument', sample: 0, name: 'Lead' }] };
    expect(ui.proPalette.entryFor(s, 0) && ui.proPalette.entryFor(s, 0).sample).toBe(0);
    expect(ui.proPalette.entryFor(s, 1)).toBe(null);
  });
});

describe('the store keeps the chosen instrument by its id', () => {
  it('an id the list holds stays, whatever its place', () => {
    const s = moved();
    const store = ui.createStore({ song: s, layout: ui.layoutFor({ width: 1440, height: 900 }) });
    store.set({ instrument: 0 });
    expect(store.state.instrument).toBe(0);
    store.set({ instrument: 9 });
    expect(store.state.instrument).toBe(1);
  });
});
