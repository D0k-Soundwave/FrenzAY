// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-011, SND-026, NFR-006, NFR-009. My sounds (docs/design/my-sounds.md):
// the library kept in the browser, its categories told from the sound and
// how a song used it, a song's sample and ornament as a sound, duplicates
// left out by the same test as the scene harvest, the sound file, and an
// example written for each category.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/my-sounds-model.js');
const core = App.core;
const model = App.ui.mySoundsModel;
const lib = App.presets.library;

const line = (o) => Object.assign({ tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 }, o);
const orn = (steps, loop) => ({ name: '', loop: loop || 0, steps: steps });

// A song with these samples and ornaments, each sample played on the notes given.
function songWith(samples, plays, ornaments) {
  const song = core.createSong({ rows: 64 });
  song.samples = samples;
  song.ornaments = [orn([0])].concat(ornaments || []);
  let row = 0;
  plays.forEach((p) => {
    p.notes.forEach((n) => {
      const cell = { note: n, sample: p.sample };
      if (p.ornament !== undefined) cell.ornament = p.ornament;
      App.core.positionCells(song.patterns[0])[p.channel || 0][row] = cell;
      row += p.step || 4;
    });
  });
  return song;
}

describe('the categories', () => {
  it('are the eleven of the design, then Other', () => {
    expect(model.CATEGORIES).toEqual(['lead', 'bass', 'pad', 'chord', 'pluck', 'kick', 'snare', 'hat', 'tom', 'effect', 'kit', 'other']);
  });
  it('tell a plain held tone played high as a lead, and low as a bass', () => {
    const s = { volume: 'F|C' };
    expect(model.categorise(s, { notes: [72, 74, 76] })).toBe('lead');
    expect(model.categorise(s, { notes: [36, 38, 43] })).toBe('bass');
    expect(model.categorise(s, { part: 'tune' })).toBe('lead');
    expect(model.categorise(s, { part: 'bass' })).toBe('bass');
  });
  it('tell a sound with an arpeggio, or played in the Chords, as a chord', () => {
    expect(model.categorise({ volume: 'F|C', arp: { steps: [0, 4, 7], speed: 1 } }, { notes: [60] })).toBe('chord');
    expect(model.categorise({ volume: 'F|C' }, { part: 'chords' })).toBe('chord');
  });
  it('tell a slow-starting held sound as a pad, and a short tone that falls away as a pluck', () => {
    expect(model.categorise({ volume: '2468ACE|F' }, { notes: [60] })).toBe('pad');
    expect(model.categorise({ volume: 'FDB97531|0' }, { notes: [64, 67] })).toBe('pluck');
  });
  it('tell the drums from their noise and their falling tone', () => {
    expect(model.categorise({ volume: 'C61|0', noise: { period: 1, all: true }, toneOff: { all: true } }, { notes: [60] })).toBe('hat');
    expect(model.categorise({ volume: 'FEDB97531|0', noise: { period: 7, all: true }, toneOff: { all: true } }, { notes: [60] })).toBe('snare');
    expect(model.categorise({ volume: 'FFDB852|0', pitch: [0, -3, -6, -9, -12] }, { notes: [48] })).toBe('kick');
    expect(model.categorise({ volume: 'FFDB852|0', pitch: [0, -3, -6, -9, -12] }, { notes: [62] })).toBe('tom');
  });
  it('tell a lasting hiss, or a pitch that wanders an octave, as an effect', () => {
    expect(model.categorise({ volume: 'F|F', noise: { period: 9, all: true } }, { notes: [60] })).toBe('effect');
    expect(model.categorise({ volume: 'F|F', pitch: [0, 3, 6, 9, 12, 15, 18] }, { notes: [60] })).toBe('effect');
  });
  it('say Other when it cannot be told', () => {
    expect(model.categorise({ volume: 'F|C' })).toBe('other');
    expect(model.categorise({ volume: 'F|C' }, { notes: [55] })).toBe('other');
  });
  it('give every built-in library sound a category', () => {
    Object.keys(lib.sounds).forEach((id) => {
      expect(model.CATEGORIES.indexOf(model.builtInCategory(lib.sounds[id])), id).not.toBe(-1);
    });
  });
});

describe('a song sample and its ornament as a sound', () => {
  it('keeps the volume lines and the loop', () => {
    const s = model.fromSample({ name: '', loop: 2, frames: [line({ volume: 15 }), line({ volume: 12 }), line({ volume: 9 }), line({ volume: 8 })] }, null, null, 60);
    expect(core.soundErrors(s)).toEqual([]);
    expect(s.volume).toBe('FC|98');
  });
  it('a line with neither tone nor noise is silent', () => {
    const s = model.fromSample({ name: '', loop: 1, frames: [line({ volume: 15 }), line({ tone: false, volume: 15 })] }, null, null, 60);
    expect(s.volume).toBe('F|0');
  });
  it('noise lines become noise, and a sample with no tone has its tone off', () => {
    const hat = { name: '', loop: 3, frames: [line({ tone: false, noise: true, volume: 12, noiseOffset: 1 }), line({ tone: false, noise: true, volume: 6, noiseOffset: 1 }), line({ tone: false, noise: true, volume: 1, noiseOffset: 1 }), line({ tone: false, volume: 0 })] };
    const s = model.fromSample(hat, null, null, 60);
    expect(core.soundErrors(s)).toEqual([]);
    expect(s.noise).toEqual({ period: 1, frames: [0, 1, 2] });
    expect(s.toneOff).toEqual({ all: true });
  });
  it('a looping ornament becomes the chord pattern; one that ends holds its last step', () => {
    const smp = { name: '', loop: 0, frames: [line()] };
    expect(model.fromSample(smp, orn([0, 4, 7], 0), null, 60).arp).toEqual({ steps: [0, 4, 7], speed: 1 });
    expect(model.fromSample(smp, orn([12, 0], 1), null, 60).pitch).toEqual([12, 0]);
    expect(model.fromSample(smp, orn([0]), null, 60).pitch).toBe(undefined);
  });
  it('a pitch that falls in the sample becomes semitone steps at the note played', () => {
    const kick = { name: '', loop: 4, frames: [line({ volume: 15 }), line({ volume: 13, pitch: 60 }), line({ volume: 10, pitch: 120 }), line({ volume: 6, pitch: 200 }), line({ volume: 0, tone: false })] };
    const s = model.fromSample(kick, null, null, 48);
    expect(core.soundErrors(s)).toEqual([]);
    expect(s.pitch[0]).toBe(0);
    expect(s.pitch[3] < -3).toBe(true);
  });
  it('a sample played with the buzz becomes a buzz sound with its Lite version', () => {
    const smp = { name: '', loop: 0, frames: [line({ env: true })] };
    const s = model.fromSample(smp, null, { shape: 8, period: 100 }, 48);
    expect(core.soundErrors(s)).toEqual([]);
    expect(s.buzz.shape).toBe(8);
    expect(s.lite.buzz).toBe(undefined);
  });
});

describe('the sounds of a song', () => {
  const lead = { name: '', loop: 0, frames: [line({ volume: 15 }), line({ volume: 13 })] };
  const hat = { name: '', loop: 2, frames: [line({ tone: false, noise: true, volume: 12, noiseOffset: 1 }), line({ tone: false, noise: true, volume: 5, noiseOffset: 1 }), line({ tone: false, volume: 0 })] };
  const silent = { name: '', loop: 0, frames: [line({ volume: 0 })] };
  it('takes each sample played, with the ornament it is played with most, and how often', () => {
    const song = songWith([lead, hat, silent, lead], [
      { sample: 0, notes: [72, 74, 76], ornament: 1 },
      { sample: 0, notes: [72], ornament: 0 },
      { sample: 1, notes: [60, 60, 60, 60], channel: 2 },
      { sample: 2, notes: [60] }
    ], [orn([0, 12], 1)]);
    const found = model.soundsOfSong(song);
    expect(found.map((f) => [f.sample, f.ornament, f.used])).toEqual([[1, 1, 4], [2, 0, 4]]);
    expect(found[0].sound.pitch).toEqual([0, 12]);
    expect(found[1].category).toBe('hat');
    found.forEach((f) => expect(core.soundErrors(f.sound)).toEqual([]));
  });
  it('takes the parts\' own sounds of a song made in the app', () => {
    const song = core.createSong({ rows: 32 });
    song.partSounds = { tune: { id: 'x', name: 'Bright', sound: { volume: 'F|C' } } };
    const found = model.soundsOfSong(song);
    expect(found.length).toBe(1);
    expect(found[0].name).toBe('Bright');
    expect(found[0].category).toBe('lead');
  });
});

describe('sounds I already have', () => {
  it('the same lines, or lines a constant volume or pitch apart, with the same ornament, are the same sound', () => {
    const a = { volume: 'FDB|9', arp: { steps: [0, 4, 7], speed: 1 } };
    expect(model.same(a, JSON.parse(JSON.stringify(a)))).toBe(true);
    expect(model.same(a, { volume: 'DB9|7', arp: { steps: [0, 4, 7], speed: 1 } })).toBe(true);
    expect(model.same(a, { volume: 'FDB|9', arp: { steps: [0, 3, 7], speed: 1 } })).toBe(false);
    expect(model.same(a, { volume: 'FEB|9', arp: { steps: [0, 4, 7], speed: 1 } })).toBe(false);
    expect(model.same({ volume: 'F|F', pitch: [2, 1] }, { volume: 'F|F', pitch: [5, 4] })).toBe(true);
  });
  it('leaves out what is in the library and what came twice', () => {
    const mine = [{ id: 'mine-1', name: 'A', sound: { volume: 'F|C' } }];
    const found = [{ sound: { volume: 'F|C' } }, { sound: { volume: 'F|8' } }, { sound: { volume: 'F|8' } }];
    const r = model.leaveOutSame(found, mine);
    expect(r.kept.length).toBe(1);
    expect(r.left).toBe(2);
  });
});

describe('the library', () => {
  it('keeps sounds with a new id each, their category, where they came from and when', () => {
    let list = [];
    list = model.add(list, [{ name: 'One', sound: { volume: 'F|C' }, category: 'lead', from: { how: 'made' } }], 100);
    list = model.add(list, [{ name: 'Two', sound: { volume: 'F|8' }, category: 'other', from: { how: 'imported', file: 'a.pt3' } }], 200);
    expect(list.map((e) => e.id)).toEqual(['mine-1', 'mine-2']);
    expect(list[1].from).toEqual({ how: 'imported', file: 'a.pt3' });
    expect(list[1].added).toBe(200);
  });
  it('a category set by hand is the user\'s and is never changed by the app', () => {
    let list = model.add([], [{ name: 'One', sound: { volume: 'F|C' }, category: 'other' }], 1);
    list = model.setCategory(list, 'mine-1', 'bass');
    expect(list[0].category).toBe('bass');
    expect(list[0].byHand).toBe(true);
    list = model.retell(list, () => 'lead');
    expect(list[0].category).toBe('bass');
  });
  it('rename, heart and remove, and what comes back from storage is cleaned', () => {
    let list = model.add([], [{ name: 'One', sound: { volume: 'F|C' } }, { name: 'Two', sound: { volume: 'F|8' } }], 1);
    list = model.rename(list, 'mine-1', '  New name ');
    list = model.heart(list, 'mine-2', true);
    expect(list[0].name).toBe('New name');
    expect(list[1].heart).toBe(true);
    expect(model.remove(list, 'mine-1').map((e) => e.id)).toEqual(['mine-2']);
    const back = model.cleaned(list.concat([{ id: 'x', name: 'bad' }, { id: 'mine-9', name: 'Bad', sound: { volume: 'Z' } }]));
    expect(back.map((e) => e.id)).toEqual(['mine-1', 'mine-2']);
    expect(back[0].category).toBe('other');
  });
  it('Simple groups favourites first, then by category, newest first in each; Pro by category, favourites first', () => {
    const list = [
      { id: 'mine-1', name: 'A', category: 'lead', added: 1, sound: {} },
      { id: 'mine-2', name: 'B', category: 'bass', added: 2, sound: {}, heart: true },
      { id: 'mine-3', name: 'C', category: 'lead', added: 3, sound: {} },
      { id: 'mine-4', name: 'D', category: 'lead', added: 4, sound: {}, heart: true }
    ];
    const simple = model.grouped(list, 'simple', []);
    expect(simple.map((g) => [g.id, g.items.map((e) => e.id)])).toEqual([['favourites', ['mine-4', 'mine-2']], ['lead', ['mine-3', 'mine-1']]]);
    const pro = model.grouped(list, 'pro', []);
    expect(pro.map((g) => [g.id, g.items.map((e) => e.id)])).toEqual([['lead', ['mine-4', 'mine-3', 'mine-1']], ['bass', ['mine-2']]]);
  });
  it('a built-in sound with a heart is listed under Favourites too, without a copy', () => {
    const id = Object.keys(lib.sounds)[0];
    const g = model.grouped([], 'simple', [id]);
    expect(g[0].id).toBe('favourites');
    expect(g[0].items[0].builtIn).toBe(id);
  });
  it('finds by name in Simple, and by name and category in Pro', () => {
    const list = [{ id: 'mine-1', name: 'Glass lead', category: 'lead', sound: {} }, { id: 'mine-2', name: 'Rubber', category: 'bass', sound: {} }];
    expect(model.search(list, 'glass', 'simple').map((e) => e.id)).toEqual(['mine-1']);
    expect(model.search(list, 'bass', 'simple').map((e) => e.id)).toEqual([]);
    expect(model.search(list, 'bass', 'pro').map((e) => e.id)).toEqual(['mine-2']);
  });
});

describe('the sound file', () => {
  it('holds sounds with their names, categories and hearts, with the mark and extension from the identity file', () => {
    expect(typeof App.identity.soundFileExtension).toBe('string');
    expect(App.identity.soundFileExtension.charAt(0)).toBe('.');
    const list = model.add([], [{ name: 'One', sound: { volume: 'F|C' }, category: 'lead' }], 1);
    const file = model.writeSoundFile(model.heart(list, 'mine-1', true));
    const data = JSON.parse(file.text);
    expect(data.mark).toBe(App.identity.soundFileMark);
    expect(data.mark.toLowerCase().indexOf(App.identity.packageName)).toBe(-1);
    const back = model.readSoundFile(file.bytes);
    expect(back.ok).toBe(true);
    expect(back.sounds).toEqual([{ name: 'One', category: 'lead', heart: true, sound: { volume: 'F|C' } }]);
    expect(model.isSoundFile(file.text)).toBe(true);
    expect(model.isSoundFile('{"mark":"ay-song-project"}')).toBe(false);
  });
  // A buzz that ends low (buzz.endLow, D0k, 9 December 2026) is part of the
  // sound: saved and read back, it is still there, so the sound ends on the
  // chip's level 0 as before.
  it('a buzz that ends low is saved and read back with its mark', () => {
    const ringing = lib.sounds.bassBuzz6.sound;
    expect(ringing.buzz.endLow).toBe(true);
    const mine = { volume: 'F|F', buzz: { shape: 10, endLow: true }, lite: { volume: 'F|F', fade: 2 } };
    const list = model.add([], [{ name: 'Low end', sound: mine, category: 'bass' }, { name: 'Ringing', sound: ringing, category: 'bass' }], 1);
    const back = model.readSoundFile(model.writeSoundFile(list).bytes);
    expect(back.ok).toBe(true);
    expect(back.sounds.map((x) => x.sound)).toEqual([mine, ringing]);
    expect(back.sounds.map((x) => x.sound.buzz.endLow)).toEqual([true, true]);
  });
  it('a file name made safe, with the extension', () => {
    expect(model.soundFileName('Glass: lead')).toBe('Glass lead' + App.identity.soundFileExtension);
  });
  it('a damaged sound is not read', () => {
    const text = JSON.stringify({ mark: App.identity.soundFileMark, version: 1, sounds: [{ name: 'x', sound: { volume: 'Z' } }] });
    expect(model.readSoundFile(text).sounds).toEqual([]);
  });
});

describe('the examples', () => {
  it('every category has one, one or two bars long, our own', () => {
    model.CATEGORIES.forEach((c) => {
      const ex = App.presets.soundExamples[c];
      expect(!!ex, c).toBe(true);
      expect(ex.steps === 16 || ex.steps === 32, c).toBe(true);
    });
  });
  it('a melodic example is notes on a part around the sound\'s own range; a drum is a beat with it in its place', () => {
    const lead = model.example('lead', { volume: 'F|C' }, { root: 60, minor: false });
    expect(Object.keys(lead.parts)).toEqual(['tune']);
    expect(lead.parts.tune.length > 3).toBe(true);
    const pad = model.example('pad', { volume: '2468|F' }, { root: 60, minor: true });
    expect(pad.parts.chords.filter((n) => n.row === 0).map((n) => n.note)).toEqual([60, 63, 67]);
    const kick = model.example('kick', { volume: 'F|0' }, { root: 48 });
    expect(kick.parts.tune.map((n) => n.row)).toEqual([0, 8]);
    const kit = model.example('kit', null, {});
    expect(kit.drums.length > 0).toBe(true);
  });
});

describe('a PT3 file read by the app\'s own importer', () => {
  it('gives sounds that play, each with a category', () => {
    load('src/formats/pt3.js');
    const bytes = require('node:fs').readFileSync('tests/fixtures/pt3/two-effects-probe.pt3');
    const read = App.formats.importPT3(new Uint8Array(bytes));
    expect(read.ok).toBe(true);
    const found = model.soundsOfSong(read.song);
    expect(found.length > 0).toBe(true);
    found.forEach((f) => {
      expect(core.soundErrors(f.sound)).toEqual([]);
      expect(model.CATEGORIES.indexOf(f.category) !== -1).toBe(true);
      expect(f.used > 0).toBe(true);
    });
  });
});

describe('the history of My sounds and the hearts (UIX-029): every change one step, undone and redone', () => {
  const keeper = () => {
    const box = { list: [{ id: 'mine-1', name: 'A' }], hearts: [] };
    const api = { list: () => box.list, setList: (l) => { box.list = l; }, hearts: () => box.hearts, setHearts: (h) => { box.hearts = h; } };
    return { box, h: model.createHistory(api) };
  };
  it('a change to the list is one step; Undo puts the list back, Redo puts the change back', () => {
    const { box, h } = keeper();
    const was = box.list;
    expect(h.canUndo()).toBe(false);
    h.set(was.concat([{ id: 'mine-2', name: 'B' }]), { name: 'B' });
    expect(box.list.length).toBe(2);
    expect(h.canUndo()).toBe(true);
    expect(h.last().name).toBe('B');
    expect(h.undo()).toBe(true);
    expect(box.list).toEqual(was);
    expect(h.canRedo()).toBe(true);
    expect(h.redo()).toBe(true);
    expect(box.list.map((e) => e.id)).toEqual(['mine-1', 'mine-2']);
    expect(h.redo()).toBe(false);
  });
  it('the hearts are steps of the same history', () => {
    const { box, h } = keeper();
    h.setHearts(['lib-1'], { name: 'Lib' });
    h.set([], { name: 'A', kind: 'remove' });
    expect(h.last().kind).toBe('remove');
    h.undo();
    expect(box.list.length).toBe(1);
    expect(box.hearts).toEqual(['lib-1']);
    h.undo();
    expect(box.hearts).toEqual([]);
    expect(h.canUndo()).toBe(false);
  });
  it('a new change after an undo drops what could be put back; no change is no step', () => {
    const { box, h } = keeper();
    h.set([], {});
    h.undo();
    h.set(box.list, {});
    expect(h.canRedo()).toBe(true);
    h.set(box.list.concat([{ id: 'mine-9' }]), {});
    expect(h.canRedo()).toBe(false);
    expect(h.size()).toEqual({ undo: 1, redo: 0 });
  });
});
