// SPDX-License-Identifier: GPL-3.0-or-later
// The scene sound shortlist tool (scripts/shortlist-scene-instruments.js): a
// dev tool only, nothing of it is shipped. Proves the artist ranking (sum of
// the ratings of all their tunes, only artists with a song the harvest can
// read, an excluded author left out), the checks that drop broken sounds,
// the order of the sound groups (popular artists first), the spread across
// sound types inside a kind, the three notes each sound is played at, and
// the picks file the page exports.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');

const App = load('src/formats/stc.js');
const S = require('../../../scripts/shortlist-scene-instruments.js');

const tune = (id, authors, rating, type) => ({ id: id, authorIds: authors, rating: String(rating), type: type || 'PT3' });

describe('scene shortlist: the artist ranking', () => {
  const tunes = [
    tune(1, [10], 4.0), tune(2, [10], 4.0), tune(3, [20], 4.5), tune(4, [20, 30], 4.4),
    tune(5, [30], 4.9, 'AY'), tune(6, [40], 4.0, 'AY'), tune(7, [40], 4.0, 'ASC'), tune(8, [99], 4.0), tune(9, [99], 4.0), tune(10, [99], 4.0)
  ];
  const ranked = S.rankArtists(tunes, { exclude: [99] });

  it('sums the ratings of all of an artist\'s tunes, highest first', () => {
    expect(ranked.map((a) => a.id)).toEqual([30, 20, 10]);
    expect(ranked[0].sum).toBeCloseTo(9.3, 6);
    expect(ranked[0].tunes).toBe(2);
    expect(ranked[0].harvestable).toBe(1);
  });

  it('leaves out artists with no PT3 or STC song, and the excluded author', () => {
    expect(ranked.some((a) => a.id === 40)).toBe(false);
    expect(ranked.some((a) => a.id === 99)).toBe(false);
  });

  it('breaks a tie by the lower author id', () => {
    const tie = S.rankArtists([tune(1, [7], 4), tune(2, [5], 4)], {});
    expect(tie.map((a) => a.id)).toEqual([5, 7]);
  });
});

// A sample line as the importers give it.
const line = (volume, o) => Object.assign({ tone: true, noise: false, env: false, volume: volume, pitch: 0, noiseOffset: 0, envOffset: 0, volumeSlide: 0, pitchAccumulates: false, offsetAccumulates: false }, o || {});
// A register frame with channel A at `volume`, tone on (or off).
const frame = (volume, tone) => { const f = new Array(14).fill(0); f[7] = tone === false ? 0x3f : 0x3e; f[8] = volume; f[13] = 0xff; return f; };
const held = (volumes) => volumes.map((v) => frame(v));

describe('scene shortlist: broken sounds', () => {
  const entry = (kind, lines, loop) => ({ kind: kind, sample: { frames: lines, loop: loop }, envelope: null });

  it('drops a sound that never makes a sound on its channel', () => {
    const e = entry('lead', [line(12)], 0);
    expect(S.brokenOf(e, held(new Array(150).fill(0)))).toBe('silent');
    expect(S.brokenOf(e, new Array(150).fill(0).map(() => frame(12, false)))).toBe('silent');
  });

  it('drops a drum whose loop keeps it sounding', () => {
    const e = entry('snare', [line(15), line(8)], 1);
    expect(S.brokenOf(e, held([15].concat(new Array(149).fill(8))))).toBe('drum never ends');
    const ends = entry('snare', [line(15), line(8), line(0)], 2);
    expect(S.brokenOf(ends, held([15, 8].concat(new Array(148).fill(0))))).toBe(null);
  });

  it('lets a lead or a pad hold on', () => {
    const e = entry('lead', [line(15), line(12)], 1);
    expect(S.brokenOf(e, held([15].concat(new Array(149).fill(12))))).toBe(null);
  });

  it('drops a sound whose loop jumps the level by LOOP_JUMP or more', () => {
    const e = entry('lead', [line(15), line(14), line(13), line(15 - S.LOOP_JUMP)], 0);
    expect(S.brokenOf(e, held(new Array(150).fill(12)))).toBe('clicks at the loop');
    const soft = entry('lead', [line(15), line(14), line(13), line(16 - S.LOOP_JUMP)], 0);
    expect(S.brokenOf(soft, held(new Array(150).fill(12)))).toBe(null);
  });

  it('does not count a jump into a silent loop, or a loop line with a volume slide', () => {
    const toSilence = entry('lead', [line(15), line(15), line(0)], 2);
    expect(S.brokenOf(toSilence, held([15, 15].concat(new Array(148).fill(0))))).toBe(null);
    const slide = entry('lead', [line(15), line(14), line(4, { volumeSlide: 1 })], 0);
    expect(S.brokenOf(slide, held(new Array(150).fill(12)))).toBe(null);
  });
});

const source = (song, authors, rating, notes) => ({ p: { group: 'g', file: song, author_ids: authors, rating: String(rating) }, notes: notes });
const sound = (id, kind, sources, o) => Object.assign({ id: id, kind: kind, sources: sources, buzz: 'no', tone: true, hiss: false, ornament: null, use: { notes: [60] } }, o || {});

describe('scene shortlist: the order of the groups', () => {
  const rank = { 1: 1, 2: 2, 3: 3 };   // author id -> place in the top artists

  it('puts a sound used by more top artists first, then the higher-placed artist, then songs, rating, notes', () => {
    const groups = [
      [sound('a', 'lead', [source('s1', '3', 4.9, 900)])],
      [sound('b', 'lead', [source('s2', '1', 4.0, 10)])],
      [sound('c', 'lead', [source('s3', '2', 4.0, 10), source('s4', '3', 4.0, 10)])],
      [sound('d', 'lead', [source('s5', '1', 4.0, 10), source('s6', '1', 4.0, 10)])],
      [sound('e', 'lead', [source('s7', '1', 4.5, 10)])]
    ];
    const ranked = S.rankGroups(groups, rank);
    expect(ranked.map((g) => g.shown.id)).toEqual(['c', 'd', 'e', 'b', 'a']);
    expect(ranked[0].artists).toEqual([2, 3]);
    expect(ranked[1].songs).toBe(2);
  });

  it('counts every song of the group, but only top artists, and drops a group no top artist uses', () => {
    const groups = [
      [sound('x', 'bass', [source('s1', '77', 4.9, 50)]), sound('y', 'bass', [source('s2', '2+77', 4.1, 5)])],
      [sound('z', 'bass', [source('s3', '77', 4.9, 50)])]
    ];
    const ranked = S.rankGroups(groups, rank);
    expect(ranked.length).toBe(1);
    expect(ranked[0].artists).toEqual([2]);
    expect(ranked[0].songs).toBe(2);
  });

  it('shows the group member from the highest-placed artist\'s song', () => {
    const groups = [[sound('m1', 'pad', [source('s1', '3', 4.9, 500)]), sound('m2', 'pad', [source('s2', '1', 4.0, 5)])]];
    expect(S.rankGroups(groups, rank)[0].shown.id).toBe('m2');
  });
});

describe('scene shortlist: the spread across sound types', () => {
  it('names the sound type from the buzz, the ornament and the hiss', () => {
    expect(S.subtypeOf(sound('a', 'bass', [], { buzz: 'yes' }))).toBe('buzz');
    expect(S.subtypeOf(sound('a', 'lead', [], { ornament: { loop: 0, steps: [0, 4, 7] } }))).toBe('arpeggio');
    expect(S.subtypeOf(sound('a', 'lead', [], { ornament: { loop: 0, steps: [0, 0] } }))).toBe('plain');
    expect(S.subtypeOf(sound('a', 'snare', [], { hiss: true }))).toBe('tone and hiss');
    expect(S.subtypeOf(sound('a', 'hat', [], { hiss: true, tone: false }))).toBe('hiss');
  });

  it('takes the types in turn, best first, until the kind\'s number is reached', () => {
    const g = (id, subtype) => ({ shown: { id: id }, subtype: subtype });
    const ranked = [g('p1', 'plain'), g('p2', 'plain'), g('p3', 'plain'), g('a1', 'arpeggio'), g('b1', 'buzz'), g('a2', 'arpeggio')];
    expect(S.spread(ranked, 5).map((x) => x.shown.id)).toEqual(['p1', 'a1', 'b1', 'p2', 'a2']);
    expect(S.spread(ranked, 10).length).toBe(6);
  });

  it('asks for about 30 of each kind, 40 leads and 20 pads', () => {
    expect(S.QUOTA).toEqual({ lead: 40, bass: 30, pad: 20, kick: 30, snare: 30, hat: 30, effect: 30 });
  });
});

describe('scene shortlist: three notes in the range', () => {
  it('takes the low, middle and high of the notes played, leaving out the outer tenth', () => {
    const notes = [30, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 80];
    expect(S.threeNotes(notes)).toEqual([41, 49, 56]);
  });

  it('falls back to the lowest and highest when the tenths meet the middle', () => {
    expect(S.threeNotes([48, 48, 48, 48, 48, 48, 48, 48, 48, 48, 60, 36])).toEqual([36, 48, 60]);
  });

  it('plays an octave each side of a sound played at one note only, inside the notes a song can hold (21 to 119)', () => {
    expect(S.threeNotes([38, 38, 38])).toEqual([26, 38, 50]);
    expect(S.threeNotes([21])).toEqual([21, 33, 45]);
    expect(S.threeNotes([119])).toEqual([95, 107, 119]);
  });

  it('keeps the notes it heard where an octave does not fit, taking the middle of the gap', () => {
    expect(S.threeNotes([24, 119, 119, 119, 119, 119, 119, 119, 119, 119])).toEqual([24, 72, 119]);
    expect(S.threeNotes([110, 110, 110, 116, 116, 116, 116])).toEqual([98, 110, 116]);
  });
});

describe('scene shortlist: the picks file', () => {
  it('writes one row per judged sound, with the note kept to one line and no tabs', () => {
    const items = [{ id: 'i0001', kind: 'lead', subtype: 'plain', song: 'Song', artist: 'Someone', zxart: '1', sample: 2, ornament: 0 },
      { id: 'i0002', kind: 'bass', subtype: 'buzz', song: 'Other', artist: 'B', zxart: '2', sample: 3, ornament: 1 },
      { id: 'i0003', kind: 'hat', subtype: 'hiss', song: 'Third', artist: 'C', zxart: '3', sample: 1, ornament: 0 }];
    const picks = { i0001: { pick: 'keep', note: 'warm\tand\nround' }, i0003: { pick: 'no', note: '' } };
    const tsv = S.picksTsv(items, picks).split('\n');
    expect(tsv[0]).toBe('id\tkind\ttype\tpick\tnote\tsong\tartist\tzxart_id\tsample\tornament');
    expect(tsv[1]).toBe('i0001\tlead\tplain\tkeep\twarm and round\tSong\tSomeone\t1\t2\t0');
    expect(tsv[2]).toBe('i0003\that\thiss\tno\t\tThird\tC\t3\t1\t0');
    expect(tsv.length).toBe(3);
  });
});

void App;
