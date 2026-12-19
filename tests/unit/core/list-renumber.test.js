// SPDX-License-Identifier: GPL-3.0-or-later
// Renumbering in the instruments, arpeggios and moves lists (release 1,
// D0k 11 December 2026; docs/design/interaction.md 1.2 to 1.4 and section
// 2's project panel row): Paste and Duplicate put copies in at a place in
// the list (core.insertItems), and every move, nudge and paste leaves every
// frame the song plays exactly as it was, on the 128K and the Pentagon, for
// shipped songs (the Pro lesson song, written in cells; the demo song and two
// example songs, written in parts), an imported PT3 file and a song with
// extra columns, the virtual channel and moves. A delete is one undo step
// that puts every frame back.
// REQ: EDT-021, EDT-022, EDT-020, ENG-010, ENG-011, UIX-024.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
['src/ui/simple-model.js', 'src/ui/roll-model.js', 'src/ui/write-tools-model.js', 'src/ui/drum-model.js', 'src/ui/chord-model.js',
  'src/presets/part-sounds.js', 'src/presets/sound-library.js', 'src/ui/sounds-model.js', 'src/presets/beats.js', 'src/presets/chord-sets.js',
  'src/presets/styles.js', 'src/presets/songs.js', 'src/ui/start-model.js', 'src/presets/starter-tunes.js', 'src/presets/lessons.js',
  'src/ui/lessons-model.js', 'src/ui/export-model.js', 'src/ui/frame.js'].forEach((f) => load(f));
const App = load('src/core/list-items.js');
const { songWith } = require('../../helpers/compact-songs.js');
const { pt3, appFrames } = require('../../helpers/golden-songs.js');
const core = App.core;

const MACHINES = ['ZX128', 'PENTAGON'];
const copy = (v) => JSON.parse(JSON.stringify(v));
const valid = (song) => { const c = core.validateSong(song); if (!c.ok) throw new Error(c.errors[0]); return true; };
function sameFrames(a, b, what) {
  if (a.length !== b.length) throw new Error(what + ': ' + a.length + ' frames, before ' + b.length);
  for (let i = 0; i < b.length; i++) for (let r = 0; r < 14; r++) if (a[i][r] !== b[i][r]) throw new Error(`${what}: frame ${i} reg ${r}`);
}
const line = (volume) => ({ tone: true, noise: false, env: false, volume, pitch: 0, noiseOffset: 0, volumeSlide: 0 });
const inst = (name, volume) => ({ name, loop: 0, frames: [line(volume)] });
const arp = (name, steps) => ({ name, loop: 0, steps });
const mv = (name, steps) => ({ name, steps, loop: 0 });
const fx = (type, n) => ({ type, frames: 1, move: n });

// Four instruments, three arpeggios, two moves; extra columns, the virtual
// channel; the second note of A names no instrument.
function song4() {
  const s = songWith(core, {}, {
    rows: 16, speed: 2,
    samples: [inst('b', 12), inst('c', 9), inst('d', 6)],
    ornaments: [arp('x', [0, 4, 7]), arp('y', [0, 3, 7]), arp('z', [0, 12])],
  });
  s.moves = [mv('m1', [0, 5, -5]), mv('m2', [0, 30])];
  const put = { A: { 0: { note: 60, sample: 1, ornament: 2 }, 4: { note: 62 }, 8: { note: 64, sample: 3, ornament: 1, effects: [fx('move', 2)] }, 12: { note: 'off' } },
    B: { 0: { note: 48, sample: 2, effects: [fx('buzzMove', 1)] }, 6: { volume: 10 }, 8: { note: 50, sample: 0, ornament: 3 } } };
  for (const [ch, rows] of Object.entries(put)) for (const [r, cell] of Object.entries(rows)) s.patterns[0].channels['1' + ch][Number(r)] = cell;
  s.samples[0].name = 'a';
  s.extraColumns = { '1A': 1, '1B': 0, '1C': 0 };
  s.patterns[0].extra = { '1A': [new Array(16).fill(null)], '1B': [], '1C': [] };
  s.patterns[0].extra['1A'][0][2] = { note: 72, sample: 3, ornament: 3, effects: [fx('move', 1)] };
  s.patterns[0].channels.v1 = new Array(16).fill(null);
  s.patterns[0].channels.v1[3] = { note: 67, sample: 2, ornament: 1 };
  valid(s);
  return s;
}

// A shipped Simple song holds one instrument and no arpeggio or move, as
// built; it plays from its parts. Its lists are given copies so there is
// something to move (the parts must not change with them).
function withLists(song) {
  const s = copy(song);
  core.insertItems(s, 'instruments', s.samples.length, [inst('p', 13), inst('q', 7)]);
  core.insertItems(s, 'arpeggios', s.ornaments.length, [arp('x', [0, 4, 7]), arp('y', [0, 3, 7])]);
  core.insertItems(s, 'moves', 0, [mv('m1', [0, 5, -5]), mv('m2', [0, 30])]);
  return s;
}

const S = App.ui.startModel;
const SONGS = [
  ['the Pro lesson song (shipped, in cells)', () => App.ui.lessonsModel.buildProSong()],
  ['the demo song (shipped, in parts)', () => withLists(S.buildSong(App.presets.songs.demo))],
  ['Ode to Joy (shipped example, in parts)', () => withLists(S.buildSong(App.presets.songs.examples.find((d) => d.id === 'ode-to-joy')))],
  ['The Irish Washerwoman (shipped example, in parts)', () => withLists(S.buildSong(App.presets.songs.examples.find((d) => d.id === 'irish-washerwoman')))],
  ['moonlight.pt3 (imported)', () => pt3('moonlight.pt3')],
  ['a song with extra columns, the virtual channel and moves', song4],
];

// Every move, nudge and paste the lists offer, for a list of `count` items
// starting at `first`: each run on a fresh copy of the song.
function operations(kind, count, first) {
  const last = count - 1;
  const ops = [];
  if (count - first >= 2) {
    ops.push([`move the last ${kind} item to the top`, (s) => core.moveItems(s, kind, [last], first)]);
    ops.push([`move the top ${kind} item to the end`, (s) => core.moveItems(s, kind, [first], last)]);
    ops.push([`nudge the second ${kind} item up`, (s) => core.nudgeItems(s, kind, [first + 1], -1)]);
    ops.push([`nudge the top ${kind} item down`, (s) => core.nudgeItems(s, kind, [first], 1)]);
  }
  if (count - first >= 3) ops.push([`move two ${kind} items with a gap between`, (s) => core.moveItems(s, kind, [first, last], first + 1)]);
  if (count - first >= 1) {
    const it = (s) => copy(s[core.LIST_KINDS[kind].field][first]);
    ops.push([`paste a ${kind} copy at the top`, (s) => core.insertItems(s, kind, first, [it(s)])]);
    ops.push([`duplicate the top ${kind} item (a copy straight after it)`, (s) => core.insertItems(s, kind, first + 1, [it(s)])]);
    ops.push([`paste two ${kind} copies at the end`, (s) => core.insertItems(s, kind, count, [it(s), it(s)])]);
  }
  return ops;
}

describe('Paste and Duplicate put copies in at a place; the items after are renumbered (core.insertItems)', () => {
  it('instruments: copies land at the place under the lowest free id, no cell changes (FMT-033), the map says where each went', () => {
    const s = song4();
    const before = core.sequenceSong(s).frames;
    const r = core.insertItems(s, 'instruments', 1, [inst('new', 3)]);
    expect(r.changed).toBe(true);
    expect(r.at).toBe(1);
    expect(r.count).toBe(1);
    expect(r.map).toEqual([0, 2, 3, 4]);
    expect(s.samples.map((x) => x.name)).toEqual(['a', 'new', 'b', 'c', 'd']);
    expect(s.samples.map((x) => x.id)).toEqual([0, 4, 1, 2, 3]);
    expect(s.patterns[0].channels['1A'][0].sample).toBe(1);
    expect(s.patterns[0].channels['1B'][8].sample).toBe(0);
    expect(s.patterns[0].extra['1A'][0][2].sample).toBe(3);
    expect(s.patterns[0].channels.v1[3].sample).toBe(2);
    expect(valid(s)).toBe(true);
    sameFrames(core.sequenceSong(s).frames, before, 'pasted instrument');
  });

  it('at the top of the instruments, the notes that named none keep the first instrument', () => {
    const s = song4();
    const before = core.sequenceSong(s).frames;
    const r = core.insertItems(s, 'instruments', 0, [inst('new', 3)]);
    expect(r.map).toEqual([1, 2, 3, 4]);
    expect(r.unsure).toBe(0);
    sameFrames(core.sequenceSong(s).frames, before, 'pasted at the top');
  });

  it('arpeggios: the place is kept after the empty arpeggio 0; moves: the move effects follow; an empty Moves list is made', () => {
    const s = song4();
    const before = core.sequenceSong(s).frames;
    expect(core.insertItems(s, 'arpeggios', 0, [arp('w', [0, 7])]).at).toBe(1);
    expect(s.ornaments.map((o) => o.name)).toEqual([s.ornaments[0].name, 'w', 'x', 'y', 'z']);
    expect(s.patterns[0].channels['1A'][0].ornament).toBe(3);
    core.insertItems(s, 'moves', 1, [mv('n', [0, 1])]);
    expect(s.moves.map((m) => m.name)).toEqual(['m1', 'n', 'm2']);
    expect(s.patterns[0].channels['1A'][8].effects[0].move).toBe(3);
    expect(s.patterns[0].channels['1B'][0].effects[0].move).toBe(1);
    expect(valid(s)).toBe(true);
    sameFrames(core.sequenceSong(s).frames, before, 'pasted arpeggio and move');
    const e = songWith(core, {}, { rows: 4 });
    delete e.moves;
    expect(core.insertItems(e, 'moves', 0, [mv('first', [0, 2])]).changed).toBe(true);
    expect(e.moves.length).toBe(1);
  });

  it('the copies are copies; nothing to put in changes nothing; a place past the end is the end', () => {
    const s = song4();
    const one = inst('k', 5);
    core.insertItems(s, 'instruments', 99, [one]);
    expect(s.samples[4].name).toBe('k');
    one.name = 'changed';
    expect(s.samples[4].name).toBe('k');
    expect(core.insertItems(s, 'instruments', 1, []).changed).toBe(false);
  });

  it('mapIndices: where each chosen item went (the screen keeps its choice and open item)', () => {
    expect(core.mapIndices([1, 2, 3, 0], [0, 3])).toEqual([0, 1]);
    expect(core.mapIndices([0, -1, 1, 2], [1, 2])).toEqual([1]);
  });
});

describe('every move, nudge and paste plays every frame as before, on the 128K and the Pentagon', () => {
  for (const [name, make] of SONGS) {
    const base = make();
    valid(base);
    const want = {};
    for (const m of MACHINES) want[m] = appFrames(base, m);
    for (const kind of ['instruments', 'arpeggios', 'moves']) {
      const k = core.LIST_KINDS[kind];
      const count = (base[k.field] || []).length;
      const ops = operations(kind, count, k.first);
      if (!ops.length) continue;
      it(`${name}: ${kind} (${ops.length} changes)`, () => {
        for (const [what, op] of ops) {
          const s = copy(base);
          const r = op(s);
          expect(r.changed).toBe(true);
          expect(r.unsure).toBe(0);
          valid(s);
          for (const m of MACHINES) sameFrames(appFrames(s, m), want[m], `${name}, ${what}, ${m}`);
        }
      });
    }
  }
});

describe('a delete is one undo step that puts every frame back', () => {
  for (const [name, make] of [SONGS[0], SONGS[4], SONGS[5]]) {
    it(`${name}: deleting a used instrument, arpeggio and move changes the song; each undo puts it back exactly`, () => {
      const base = make();
      const store = App.ui.createStore({ song: copy(base) });
      const want = {};
      for (const m of MACHINES) want[m] = appFrames(base, m);
      const used = (kind) => {
        const uses = core.itemUses(store.state.song, kind);
        const k = core.LIST_KINDS[kind];
        for (let i = k.first; i < uses.length; i++) if (uses[i] > 0) return i;
        return -1;
      };
      let steps = 0;
      for (const kind of ['instruments', 'arpeggios', 'moves']) {
        const i = used(kind);
        if (i < 0 || (kind === 'instruments' && store.state.song.samples.length < 2)) continue;
        expect(store.edit((sg) => core.deleteItems(sg, kind, [i]).changed)).toBe(true);
        steps += 1;
      }
      expect(steps).toBeGreaterThan(0);
      let differs = false;
      for (const m of MACHINES) { try { sameFrames(appFrames(store.state.song, m), want[m], 'deleted'); } catch { differs = true; } }
      expect(differs).toBe(true);
      for (let n = 0; n < steps; n++) store.undo();
      expect(store.state.song).toEqual(base);
      for (const m of MACHINES) sameFrames(appFrames(store.state.song, m), want[m], `${name} undone, ${m}`);
    });
  }
});
