// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: CNV-006; roadmap M4.28; import-export.md section 10 point 6.
// Copy a whole song reuses its repeats: blocks whose parts come out the
// same are one pattern played again in the order; a repeat that differs
// by 2 notes or fewer in a block [A: import-export.md 10.6, ruled 1
// December 2026] is played as the pattern it repeats, the report says so
// and offers Keep every repeat as heard (one change back). A part is
// counted as a near repeat only where it shares at least 4 notes with the
// one it repeats [A: twice the most that may differ; so a nearly empty
// block is never taken for a repeat of an empty one].
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const R = require('../../helpers/recordings.js');

load('src/analysis/copy-sound.js');
load('src/analysis/separate.js');
load('src/presets/part-sounds.js');
load('src/allocator/planner.js');
load('src/engine/render.js');
load('src/optimise/index.js');
load('src/optimise/range-tuning.js');
load('src/optimise/balance.js');
load('src/ui/strings.js');
load('src/ui/strings-copysong-en.js');
load('src/ui/strings-en.js');
load('src/ui/simple-model.js');
const App = load('src/conversion/copy-song.js');
const A = App.analysis;
const core = App.core;
const C = App.conversion;

const copy = (x) => JSON.parse(JSON.stringify(x));

// A block of four parts: a tune of sixteen notes, a bass of eight, chords
// of three notes a bar, kick and snare on the beats.
function blockOf(o) {
  const x = o || {};
  const tune = [69, 72, 76, 74, 72, 71, 69, 71, 72, 76, 79, 77, 76, 74, 72, 69].map((n, i) => ({ row: i * 4, length: 4, note: n + (x.up || 0) }));
  const bass = [45, 52, 41, 48, 43, 50, 40, 47].map((n, i) => ({ row: i * 8, length: 8, note: n }));
  const chords = [];
  [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 55, 59]].forEach((c, bar) => c.forEach((n) => chords.push({ row: bar * 16, length: 16, note: n })));
  const drums = [];
  for (let r = 0; r < 64; r += 4) drums.push({ row: r, drum: r % 8 === 0 ? 'kick' : 'snare' });
  const channels = [0, 1, 2].map(() => new Array(64).fill(null));
  return { rows: 64, channels: App.core.songChips.cellsFrom(channels), parts: { tune, chords, bass, drums } };
}
function songOf(blocks) {
  const song = core.createSong({ target: { machine: 'ZX128' }, rows: 64, speed: 6, title: 't' });
  song.timeSignature = { beats: 4, unit: 4 };
  song.patterns = blocks.map(copy);
  song.positions = blocks.map((b, i) => i);
  return song;
}
// Every block's parts in order, as heard: [[position, part, row, note or drum]].
function heard(song) {
  const out = [];
  song.positions.forEach((pi, b) => {
    const p = song.patterns[pi];
    ['tune', 'chords', 'bass', 'drums'].forEach((k) => (p.parts[k] || []).forEach((n) => out.push([b, k, n.row, n.length || 0, k === 'drums' ? n.drum : n.note])));
  });
  return out.map((x) => x.join(' ')).sort();
}

describe('repeats are reused: one pattern played again in the order', () => {
  it('blocks that come out the same are one pattern; the song plays as before; nothing near is listed', () => {
    const a = blockOf();
    const b = blockOf({ up: 2 });
    const song = songOf([a, b, a, a, b]);
    const before = copy(song);
    const r = C.reuseRepeats(song);
    expect(JSON.stringify(song), 'the song given is not changed').toBe(JSON.stringify(before));
    expect(core.validateSong(r.song).ok).toBe(true);
    expect(r.song.patterns.length).toBe(2);
    expect(r.song.positions).toEqual([0, 1, 0, 0, 1]);
    expect(heard(r.song)).toEqual(heard(song));
    expect(r.patterns).toBe(2);
    expect(r.blocks).toBe(5);
    expect(r.repeats).toBe(3);
    expect(r.changes).toEqual([]);
  });

  it('a repeat that differs by 2 notes or fewer in a block plays the pattern it repeats, and each change is kept to undo', () => {
    const a = blockOf();
    const noisy = copy(a);
    noisy.parts.tune[3].note = 75; // one note heard wrong
    noisy.parts.drums.push({ row: 2, drum: 'hat' }); // one hit too many
    const song = songOf([a, noisy, a]);
    const r = C.reuseRepeats(song);
    expect(r.song.patterns.length).toBe(1);
    expect(r.song.positions).toEqual([0, 0, 0]);
    expect(r.repeats).toBe(2);
    expect(r.near).toBe(1);
    // The change list holds the second block's parts as heard.
    const parts = r.changes.map((c) => c.part).sort();
    expect(parts).toEqual(['drums', 'tune']);
    r.changes.forEach((c) => expect(c.position).toBe(1));
    expect(r.changes.find((c) => c.part === 'tune').notes).toEqual(noisy.parts.tune);
  });

  it('the version most often heard is the one kept, even where a noisy one comes first', () => {
    const a = blockOf();
    const noisy = copy(a);
    noisy.parts.bass[2].note = 42;
    const r = C.reuseRepeats(songOf([noisy, a, a]));
    expect(r.song.patterns.length).toBe(1);
    expect(r.song.patterns[0].parts.bass).toEqual(a.parts.bass);
    expect(r.changes.length).toBe(1);
    expect(r.changes[0].position).toBe(0);
  });

  it('a block differing by 3 notes is its own pattern; so is a nearly empty block beside an empty one', () => {
    const a = blockOf();
    const three = copy(a);
    three.parts.tune[0].note = 60; three.parts.tune[5].note = 60; three.parts.tune[9].note = 60;
    const r = C.reuseRepeats(songOf([a, three]));
    expect(r.song.patterns.length).toBe(2);
    expect(r.changes).toEqual([]);
    const empty = { rows: 64, channels: a.channels, parts: { tune: [], chords: [], bass: [], drums: [] } };
    const two = copy(empty);
    two.parts.tune.push({ row: 0, length: 4, note: 72 }, { row: 8, length: 4, note: 74 });
    const e = C.reuseRepeats(songOf([empty, two, empty]));
    expect(e.song.patterns.length).toBe(2);
    expect(e.changes).toEqual([]);
  });

  it('per part: a block whose Bass is a near repeat of another block\'s Bass takes that Bass, the other parts as heard', () => {
    const a = blockOf();
    const b = blockOf({ up: 5 });
    b.parts.bass = copy(a.parts.bass);
    b.parts.bass[7].note = 49;
    const r = C.reuseRepeats(songOf([a, b]));
    expect(r.song.patterns.length).toBe(2);
    expect(r.song.patterns[1].parts.bass).toEqual(a.parts.bass);
    expect(r.song.patterns[1].parts.tune).toEqual(b.parts.tune);
    expect(r.changes.map((c) => c.part)).toEqual(['bass']);
  });

  it('a block changes by 2 notes at most in all: the smallest differences are taken first', () => {
    const a = blockOf();
    const b = copy(a);
    b.parts.tune[1].note = 60; // 1 in the Tune
    b.parts.bass[1].note = 30; b.parts.bass[2].note = 31; // 2 in the Bass
    const r = C.reuseRepeats(songOf([a, b, a]));
    expect(r.song.patterns.length).toBe(2);
    expect(r.changes.map((c) => c.part)).toEqual(['tune']);
    expect(r.song.patterns[r.song.positions[1]].parts.bass).toEqual(b.parts.bass);
  });

  it('Keep every repeat as heard puts every change back as one change; exact repeats stay shared', () => {
    const a = blockOf();
    const noisy = copy(a);
    noisy.parts.chords[0].note = 58;
    const song = songOf([a, a, noisy, a]);
    const r = C.reuseRepeats(song);
    expect(r.song.patterns.length).toBe(1);
    const offer = { id: 'repeats-keep', values: { n: r.near }, changes: r.changes };
    const before = JSON.stringify(r.song);
    const back = C.keepEveryRepeat(r.song, offer);
    expect(JSON.stringify(r.song), 'the song given is not changed').toBe(before);
    expect(core.validateSong(back).ok).toBe(true);
    expect(heard(back)).toEqual(heard(song));
    expect(back.patterns.length).toBe(2);
    expect(back.positions).toEqual([0, 0, 1, 0]);
  });

  it('Add drums anyway on a shared pattern adds the hit to that place in the order only', () => {
    const a = blockOf();
    a.parts.drums = [];
    const r = C.reuseRepeats(songOf([a, a, a]));
    expect(r.song.patterns.length).toBe(1);
    const out = C.addDrumsAnyway(r.song, { id: 'drums-add', values: { n: 1 }, hits: [{ block: 1, row: 4, drum: 'snare' }] });
    expect(core.validateSong(out).ok).toBe(true);
    const drumsAt = (s, b) => s.patterns[s.positions[b]].parts.drums.length;
    expect([drumsAt(out, 0), drumsAt(out, 1), drumsAt(out, 2)]).toEqual([0, 1, 0]);
    expect(out.patterns.length).toBe(2);
    // The same hit offered at every place: the blocks are one pattern again.
    const all = C.addDrumsAnyway(r.song, { id: 'drums-add', values: { n: 3 }, hits: [0, 1, 2].map((b) => ({ block: b, row: 4, drum: 'snare' })) });
    expect(all.patterns.length).toBe(1);
    expect(all.positions).toEqual([0, 0, 0]);
  });
});

describe('Copy a whole song reuses the repeats it hears', () => {
  // The band of the copy-song tests played twice: eight bars, two blocks.
  function twice() {
    const tune = [];
    const melody = [69, 72, 76, 74, 72, 71, 69, 71, 72, 76, 79, 77, 76, 74, 72, 69];
    const bass = [];
    const beat = [];
    [0, 64].forEach((at) => {
      melody.forEach((n, i) => tune.push([at + i * 4, i % 4 === 3 ? 4 : 2, n]));
      [45, 41, 43, 40].forEach((n, bar) => { bass.push([at + bar * 16, 8, n]); bass.push([at + bar * 16 + 8, 8, n + 7]); });
      for (let s = 0; s < 64; s += 4) { beat.push([at + s, s % 8 === 0 ? 'kick' : 'snare']); beat.push([at + s + 2, 'hat']); }
    });
    return R.band({ bpm: 120, steps: 128, tune, bass, beat });
  }

  it('a phrase played twice is one pattern played twice; the report says how many patterns and repeats', () => {
    const r = C.copySong(A.recording([twice().samples], R.RATE), { machine: 'ZX128', bpm: 120 });
    expect(r.ok).toBe(true);
    const f = r.report.found;
    console.log('NOTE: a phrase played twice: ' + f.blocks + ' blocks, ' + f.patterns + ' patterns, ' + f.repeats + ' repeats; near ' +
      JSON.stringify(r.report.approximated.filter((x) => x.id === 'repeats-near')));
    expect(core.validateSong(r.song).ok).toBe(true);
    expect(f.blocks).toBe(r.song.positions.length);
    expect(f.patterns).toBe(new Set(r.song.positions).size);
    expect(f.patterns).toBe(r.song.patterns.length);
    expect(f.repeats).toBe(f.blocks - f.patterns);
    expect(r.song.positions[0]).toBe(r.song.positions[1]);
    // Every item has its words; the offer comes with the near repeats only.
    r.report.approximated.forEach((x) => expect(App.ui.hasString('copysong.' + x.id), x.id).toBe(true));
    const near = r.report.approximated.find((x) => x.id === 'repeats-near');
    const offer = (r.report.offers || []).find((x) => x.id === 'repeats-keep');
    expect(!!near).toBe(!!offer);
    ['repeats', 'repeats-near', 'repeats-near.one', 'repeats-keep'].forEach((id) => expect(App.ui.hasString('copysong.' + id), id).toBe(true));
  });

  it('with repeats: false the song keeps every block as heard, one pattern each', () => {
    const r = C.copySong(A.recording([twice().samples], R.RATE), { machine: 'ZX128', bpm: 120, repeats: false });
    expect(r.song.patterns.length).toBe(r.song.positions.length);
    expect(r.report.found.repeats).toBe(0);
  });
});
