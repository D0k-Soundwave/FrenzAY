// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-034. The ready-made beats of the sound palette: the library (every style, every line well
// formed, names plain and unique), the versions that suit a tempo (half-time when very fast, busier
// when very slow, fills as written), the hits a beat makes, finding a beat by name, style or feel.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/presets/beat-library.js');
const App = load('src/ui/beat-model.js');
const m = App.ui.beatModel;
const lib = App.presets.beatLibrary;

describe('the beat library', () => {
  it('holds the widest set: 100 or more beats in the styles the palette names', () => {
    expect(m.count() >= 100).toBe(true);
    const names = lib.groups.map((g) => g.name);
    ['Rock', 'Pop and dance', 'Funk and soul', 'Hip-hop', 'Breakbeat and jungle', 'Electronic', 'Latin', 'Jazz and swing',
      'Reggae and dub', 'Metal', 'Chiptune and demoscene', 'Fills and endings'].forEach((n) => expect(names.indexOf(n) !== -1).toBe(true));
  });
  it('has the beats the boards name', () => {
    ['Rock 1', 'Rock 2', 'Half-time rock', 'Driving eighths', 'Punk gallop', 'Four on the floor', 'Breakbeat 1', 'Boom bap'].forEach((n) => {
      expect(m.all().some((e) => e.beat.name === n)).toBe(true);
    });
    expect(lib.groups[0].name).toBe('Rock');
    expect(lib.groups[0].beats.length).toBe(14);
  });
  it('writes every line the length of its beat, from the letters of a beat line, for a role the kit can play', () => {
    m.all().forEach(({ beat }) => {
      const n = beat.steps * beat.bars;
      expect([12, 16].indexOf(beat.steps) !== -1).toBe(true);
      expect(Object.keys(beat.lines).length > 0).toBe(true);
      Object.keys(beat.lines).forEach((role) => {
        expect(!!lib.ROLES[role]).toBe(true);
        expect(beat.lines[role].length).toBe(n);
        expect(/^[Xxo.]+$/.test(beat.lines[role])).toBe(true);
      });
      expect(Object.keys(beat.lines).some((r) => /[Xxo]/.test(beat.lines[r]))).toBe(true);
    });
  });
  it('gives every beat a plain, unique name and id', () => {
    const ids = {}, names = {};
    m.all().forEach(({ beat }) => {
      expect(/^[a-z0-9-]+$/.test(beat.id)).toBe(true);
      expect(/^[A-Z][A-Za-z0-9 ,'-]*$/.test(beat.name)).toBe(true);
      expect(ids[beat.id]).toBe(undefined);
      expect(names[beat.name]).toBe(undefined);
      ids[beat.id] = true; names[beat.name] = true;
    });
  });
  it('writes the beats of the Beats menu too, with the same hits', () => {
    // The two sets share a form; the same name is the same rhythm.
    load('src/presets/beats.js');
    const dm = load('src/ui/drum-model.js').ui.drumModel;
    App.presets.beats.groups.forEach((g) => g.beats.forEach((old) => {
      const same = m.all().filter((e) => e.beat.name === old.name)[0];
      if (!same) return;
      const strip = (hs) => hs.map((h) => h.row + ':' + h.drum + ':' + (h.level || 2)).sort().join(',');
      expect(strip(m.hits(same.beat, 16))).toBe(strip(dm.beatHits(old, 16)));
    }));
  });
});

describe('the version that suits a tempo', () => {
  const rock = () => m.find('rock-2');
  it('plays as written in the middle of the range', () => {
    expect(m.versionFor(rock(), 125)).toBe('written');
    expect(m.versionFor(rock(), m.FAST_BPM - 1)).toBe('written');
    expect(m.versionFor(rock(), m.SLOW_BPM + 1)).toBe('written');
  });
  it('plays half-time when very fast and busier when very slow', () => {
    expect(m.versionFor(rock(), m.FAST_BPM)).toBe('half');
    expect(m.versionFor(rock(), 200)).toBe('half');
    expect(m.versionFor(rock(), m.SLOW_BPM)).toBe('busy');
    expect(m.versionFor(rock(), 60)).toBe('busy');
  });
  it('never changes a fill or an ending', () => {
    expect(m.versionFor(m.find('snare-roll'), 220)).toBe('written');
    expect(m.versionFor(m.find('full-stop'), 40)).toBe('written');
  });
  it('makes half-time twice as long, the snare on the third beat and the song tempo untouched', () => {
    const b = m.find('rock-1');
    const half = m.halfTime(b);
    expect(half.bars).toBe(b.bars * 2);
    expect(half.lines.S.length).toBe(32);
    expect(half.lines.S.charAt(8)).toBe('X');
    expect(half.lines.S.charAt(24)).toBe('X');
    expect(half.lines.K.charAt(0)).toBe('X');
    expect(m.hits(half, 32).length < 2 * m.hits(b, 32).length).toBe(true);
    expect(b.bars).toBe(1);
  });
  it('makes busier fill the hats softly and ghost the snare, keeping every written hit', () => {
    const b = m.find('rock-1');
    const busy = m.busier(b);
    expect(busy.lines.H).toBe('xoxoxoxoxoxoxoxo');
    expect(busy.lines.S.charAt(3)).toBe('o');
    expect(busy.lines.S.charAt(4)).toBe('X');
    expect(m.hits(busy, 16).length > m.hits(b, 16).length).toBe(true);
    const written = m.hits(b, 16).map((h) => h.row + h.drum);
    const now = m.hits(busy, 16).map((h) => h.row + h.drum);
    written.forEach((w) => expect(now.indexOf(w) !== -1).toBe(true));
  });
  it('makes every beat that is not a fill different in each version, so the option is always heard', () => {
    m.all().forEach(({ beat }) => {
      if (beat.fixed) return;
      const n = beat.steps * beat.bars;
      const key = (b, rows) => m.hits(b, rows).map((h) => h.row + h.drum + (h.level || 2)).sort().join();
      expect(key(m.busier(beat), n) !== key(beat, n)).toBe(true);
      expect(m.halfTime(beat).bars).toBe(beat.bars * 2);
      expect(key(m.halfTime(beat), 2 * n) !== key(beat, 2 * n)).toBe(true);
    });
  });
  it('gives a beat with no hats or ride soft hats on the off steps when busier', () => {
    const busy = m.busier(m.find('reggaeton'));
    expect(busy.lines.H).toBe('.o.o.o.o.o.o.o.o');
  });
  it('chooses by the option: off plays as written at any tempo', () => {
    expect(m.choose(rock(), 200, false).version).toBe('written');
    expect(m.choose(rock(), 200, false).beat).toBe(rock());
    expect(m.choose(rock(), 200, true).version).toBe('half');
    expect(m.choose(rock(), 60, true).version).toBe('busy');
    expect(m.choose(rock(), 125, true).beat).toBe(rock());
  });
});

describe('the hits of a beat', () => {
  it('fills the block, repeating a beat that is shorter and playing a two-bar beat through', () => {
    const b = m.find('rock-1');
    const hs = m.hits(b, 32);
    expect(hs.filter((h) => h.row >= 16 && h.drum === 'snare').map((h) => h.row)).toEqual([20, 28]);
    expect(hs.filter((h) => h.drum === 'snare' && h.level === 3).length).toBe(4);
    const two = m.find('drum-and-bass-2');
    expect(m.hits(two, 32).filter((h) => h.row >= 16 && h.drum === 'kick').map((h) => h.row)).toEqual([16, 18, 26]);
  });
  it('names the rim click as the drum of its role', () => {
    expect(m.hits(m.find('bossa-nova'), 16).some((h) => h.drum === 'rim')).toBe(true);
  });
});

describe('knowing which beat a block holds', () => {
  it('knows a beat as written and each of its versions, and nothing else', () => {
    const b = m.find('four-on-the-floor');
    expect(m.identify(m.hits(b, 16), 16).beat.id).toBe(b.id);
    expect(m.identify(m.hits(b, 16), 16).version).toBe('written');
    expect(m.identify(m.hits(m.halfTime(b), 32), 32).version).toBe('half');
    expect(m.identify(m.hits(m.busier(b), 16), 16).version).toBe('busy');
    const edited = m.hits(b, 16).concat([{ row: 1, drum: 'clap' }]);
    expect(m.identify(edited, 16)).toBe(null);
    expect(m.identify([], 16)).toBe(null);
  });
});

describe('finding a beat', () => {
  it('finds by name, style or feel, every word having to match', () => {
    expect(m.search('boom').map((e) => e.beat.name)).toEqual(['Boom bap']);
    expect(m.search('jazz').length).toBe(lib.groups.filter((g) => g.id === 'jazz')[0].beats.length);
    expect(m.search('FUNK soul').length > 0).toBe(true);
    expect(m.search('fast').length > 3).toBe(true);
    expect(m.search('zzzz').length).toBe(0);
    expect(m.search('').length).toBe(m.count());
  });
  it('draws a beat as its steps, the loudest hit in each', () => {
    const p = m.picture(m.find('rock-1'));
    expect(p.length).toBe(16);
    expect(p[0]).toBe(3);
    expect(p[1]).toBe(0);
    expect(m.picture(m.find('swing')).length).toBe(12);
  });
});
