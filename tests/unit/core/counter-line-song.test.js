// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: VCH-010, EXP-008, EXP-012. The counter line in a song (10 December
// 2026): a block may keep a fifth line of its own notes, pattern.parts.counter,
// { row, length, note, loudness } (loudness optional), one line, played in
// the Tune's sound by the planner's way counterInGaps (off by default) only
// where a channel is free for a note's whole length. A song holding one is
// written in project layout 10. Proved on a test song: a counter-arpeggio
// answering a lead, every export playing every frame as the app on the 128K
// and the Pentagon, and nothing else in the song changed by it.
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const { loadApp } = require('../../../scripts/app-loader.js');
const App = loadApp(['start', 'formats', 'export']);
const z80 = require('../../helpers/z80-harness.js');
const { appFrames, onTarget, same } = require('../../helpers/golden-songs.js');
const core = App.core;
const F = App.formats;
const MACHINES = ['ZX128', 'PENTAGON'];
const MODEL = { ZX128: '128k', PENTAGON: 'pentagon' };

// Four bars of sixteen steps in A minor. The lead calls in bars 1 and 3 and
// rests in bars 2 and 4; the counter-arpeggio answers in those rests, up and
// down the chord, a step a note, softer than the lead.
function testSong(o) {
  const opts = o || {};
  const s = core.createSong({ rows: 64 });
  s.speed = 6;
  const lead = [[0, 2, 76], [2, 2, 74], [4, 4, 72], [8, 3, 71], [32, 2, 72], [34, 2, 74], [36, 4, 76], [40, 3, 79]];
  const arp = (bar, notes) => notes.map((note, i) => ({ row: bar * 16 + 2 + i, length: 1, note, loudness: 11 }));
  const parts = {
    tune: lead.map(([row, length, note]) => ({ row, length, note })),
    bass: [0, 16, 32, 48].flatMap((r, b) => [0, 8].map((d) => ({ row: r + d, length: 8, note: [45, 41, 43, 45][b] }))),
    chords: [0, 16, 32, 48].flatMap((r, b) => [[57, 60, 64], [53, 57, 60], [55, 59, 62], [57, 60, 64]][b].map((note) => ({ row: r, length: 16, note, loudness: 9 }))),
    drums: [0, 16, 32, 48].flatMap((r) => [{ row: r, drum: 'kick' }, { row: r + 4, drum: 'snare' }, { row: r + 8, drum: 'kick' }, { row: r + 12, drum: 'snare' }]),
  };
  if (opts.counter !== false) parts.counter = arp(1, [69, 72, 76, 81, 76, 72, 69, 72, 76, 81, 84, 81]).concat(arp(3, [69, 72, 76, 72, 69, 64, 69, 72, 76, 81, 76, 72]));
  s.patterns[0].parts = parts;
  if (opts.on !== false) s.planner = { partWays: { tune: { counterInGaps: true } } };
  const check = core.validateSong(s);
  if (!check.ok) throw new Error('test song is not valid: ' + check.errors[0]);
  return s;
}

function atLeast(actual, expected, what) {
  if (actual.length < expected.length) throw new Error(`${what}: ${actual.length} frames, the app ${expected.length}`);
  same(actual.slice(0, expected.length), expected, what);
}
// The first frame Play writes in a .tap run.
function firstPlayed(run, tap) {
  let first = 0;
  while (first < run.frameWrites.length && !run.frameWrites[first].length) first++;
  if (!tap.packed) return first;
  const end = tap.form === 'compact' ? '11:0 12:0 7:63 8:0 9:0 10:0' : '7:63 8:0 9:0 10:0 11:0 12:0';
  // Start's writes may straddle the first frame cut (the unpacking ends
  // at a different moment with the song bar's block, EXP-015): a first
  // frame holding only the end of them is Start's, not the music's.
  const head = run.frameWrites[first] ? run.frameWrites[first].map((x) => x.reg + ':' + x.value).join(' ') : '';
  if (head && head !== end && (' ' + end).endsWith(' ' + head)) {
    first++;
    while (first < run.frameWrites.length && !run.frameWrites[first].length) first++;
    return first;
  }
  let acc = [];
  for (let k = first; k < first + 3 && k < run.frameWrites.length; k++) {
    acc = acc.concat(run.frameWrites[k]);
    const all = acc.map((x) => x.reg + ':' + x.value).join(' ');
    if (!(all + ' ').includes(end + ' ')) continue;
    first = all.endsWith(end) ? k + 1 : k;
    break;
  }
  while (first < run.frameWrites.length && !run.frameWrites[first].length) first++;
  return first;
}

describe('the counter line in the song model', () => {
  it('a block keeps it as notes { row, length, note, loudness }; anything else is refused', () => {
    const s = testSong();
    expect(core.validateSong(s)).toEqual({ ok: true, errors: [] });
    const bad = (n) => { const t = testSong(); t.patterns[0].parts.counter = [n]; return !core.validateSong(t).ok; };
    expect(bad({ row: 0, length: 1, note: 60, moves: { echo: true } })).toBe(true);
    expect(bad({ row: 0, length: 1, note: 60, toneSlide: { delay: 1, step: 1 } })).toBe(true);
    expect(bad({ row: 63, length: 2, note: 60 })).toBe(true);
    expect(bad({ row: 0, length: 1, note: 200 })).toBe(true);
    expect(bad({ row: 0, length: 1, note: 60, loudness: 16 })).toBe(true);
    expect(bad({ row: 0, length: 1, note: 60, loudness: 7 })).toBe(false);
    const two = testSong();
    two.patterns[0].parts.counter = [{ row: 4, length: 1, note: 60 }, { row: 4, length: 2, note: 64 }];
    expect(core.validateSong(two).ok).toBe(false);
  });

  it('the planner is given it in the Tune\'s sound, in frames, each note at its own loudness', () => {
    const s = testSong();
    const input = core.blockPlan(s, 0, 6);
    expect(input.parts.counter.sound).toEqual(input.parts.tune.sound);
    expect(input.parts.counter.notes.slice(0, 2)).toEqual([{ note: 69, on: 18 * 6, off: 19 * 6, loudness: 11 }, { note: 72, on: 19 * 6, off: 20 * 6, loudness: 11 }]);
    expect(input.parts.counter.notes.length).toBe(24);
    expect(core.blockPlan(testSong({ counter: false }), 0, 6).parts.counter).toBe(undefined);
  });

  it('saves and opens unchanged, in layout 10; a song without it is written as before', () => {
    const s = testSong();
    const w = core.writeProject(s);
    expect(JSON.parse(w.text).version).toBe(core.PROJECT_VERSION);
    const back = core.readProject(w.text);
    expect(back.ok).toBe(true);
    expect(back.song.patterns[0].parts.counter).toEqual(s.patterns[0].parts.counter);
    // Without it the song is written as before: layout 5, for its copy of the kit.
    expect(JSON.parse(core.writeProject(testSong({ counter: false })).text).version).toBe(core.PROJECT_VERSION);
  });
});

describe('the test song: a counter-arpeggio answering a lead', () => {
  MACHINES.forEach((machine) => {
    it(`off (the default) on the ${machine}: every frame as the song without the counter line`, () => {
      const off = core.sequenceSong(onTarget(testSong({ on: false }), machine)).frames;
      const none = core.sequenceSong(onTarget(testSong({ counter: false, on: false }), machine)).frames;
      expect(off.length).toBe(none.length);
      same(off, none, `off on the ${machine}`);
    });

    it(`on, on the ${machine}: the answers are heard in the lead's rests, and every channel another part is heard on is as without them`, () => {
      const p = core.sequenceSong(onTarget(testSong(), machine));
      const q = core.sequenceSong(onTarget(testSong({ counter: false }), machine));
      const lanes = p.lanes || [];
      let heard = 0;
      for (let f = 0; f < q.frames.length; f++) {
        for (let c = 0; c < 3; c++) {
          const own = q.lanes ? q.lanes[f][c] : null;
          if (lanes[f] && lanes[f][c] === 'counter') { heard++; expect(own).toBe(null); continue; }
          for (const r of [c * 2, c * 2 + 1, 8 + c]) expect(p.frames[f][r]).toBe(q.frames[f][r]);
        }
        for (const r of [6, 11, 12, 13]) expect(p.frames[f][r]).toBe(q.frames[f][r]);
      }
      expect(heard > 0).toBe(true);
      // Every answer placed whole, on the lead's channel, A [M, 10 December 2026: 24 of 24 on both
      // machines; heard on 168 frames of the song as played on the 128K, 165 on the Pentagon].
      const song = onTarget(testSong(), machine);
      const r = App.allocator.plan(core.blockPlan(song, 0, song.speed));
      expect(r.report.counter).toEqual({ total: 24, placed: 24, leftOut: 0 });
      expect(r.report.decisions.filter((d) => d.part === 'counter').every((d) => d.channel === 0)).toBe(true);
      expect(heard).toBe({ ZX128: 168, PENTAGON: 165 }[machine]);
    });

    it(`.xay and the compact form on the ${machine}`, () => {
      const song = testSong();
      const want = appFrames(song, machine);
      const c = F.buildCompact(onTarget(song, machine), { target: machine });
      expect(c.ok, c.reason).toBe(true);
      atLeast(c.frames, want, `compact form on the ${machine}`);
      const x = F.exportXay(onTarget(song, machine), { target: machine });
      expect(x.ok, x.error).toBe(true);
      const back = F.readXay(x.bytes);
      expect(back.ok).toBe(true);
      atLeast(F.playCompact(back.data, want.length, null, null, back.layout), want, `.xay on the ${machine}`);
    });

    it(`stream form on the ${machine}`, () => {
      const played = core.sequenceSong(onTarget(testSong(), machine));
      const want = appFrames(testSong(), machine);
      const back = F.unpackStream(F.packStream(played.frames, { loopFrame: played.loopFrame }), want.length);
      atLeast(back.frames || back, want, `stream on the ${machine}`);
    });

    it(`.tap in each form on the ${machine}, run on the Z80`, () => {
      const song = testSong();
      const want = appFrames(song, machine);
      ['compact', 'stream'].forEach((form) => {
        const t = F.exportTap(song, { target: machine, name: 'counter', form });
        expect(t.ok, form + ': ' + (t.ok ? '' : t.id + ' ' + JSON.stringify(t.values))).toBe(true);
        const run = z80.runTap(t.bytes, { model: MODEL[machine], frames: want.length + 20 });
        atLeast(run.frames.slice(firstPlayed(run, t)), want, `.tap (${form}) on the ${machine}`);
      });
    });

    it(`the game .asm build in each form on the ${machine}, run on the Z80`, () => {
      const song = testSong();
      const want = appFrames(song, machine);
      ['compact', 'stream'].forEach((form) => {
        const r = F.buildGame(song, { target: machine, address: 32768, form });
        expect(r.ok, form + ': ' + r.id + ' ' + (r.values ? JSON.stringify(r.values) : '')).toBe(true);
        const m = z80.createMachine({ model: MODEL[machine] });
        m.load(r.address, r.bin);
        const run = z80.playFrames(m, { start: r.address, play: r.address + 3, frames: want.length });
        same(run.frames, want, `.asm build (${form}) on the ${machine}`);
      });
    });

    it(`PT3 on the ${machine}: written, and read back plays every frame as the app`, () => {
      const song = onTarget(testSong(), machine);
      const r = F.fitPT3(song, { nearest: false });
      expect(r.ok, JSON.stringify(r.reasons || [])).toBe(true);
      const back = F.importPT3(r.bytes);
      expect(back.ok).toBe(true);
      const once = core.sequenceSong(song).frames;
      const cmp = F.comparePT3Frames(once, core.sequenceSong(back.song).frames, r.tuning ? r.tuning.largestCents : 0);
      expect(cmp.total).toBe(once.length);
      expect(cmp.exact).toBe(cmp.total);
    });
  });
});
