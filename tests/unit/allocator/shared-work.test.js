// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: VCH-007, VCH-010. The planner's work shared across one block's
// probes (input.share): the Tune's and the Bass's asks, frame by frame, are
// worked out once and reused while the part, the clock, the detune and the
// block length are unchanged. The guard: the planner's result is identical
// with sharing on and off over the demo song and the thirteen example songs
// (songs.md), and the room maps that share their work still equal the
// planner's own answer at every step (four-parts.md 6).
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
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
const core = App.core;
const drums = App.ui.drumModel;
const roll = App.ui.rollModel;
const all = [App.presets.songs.demo].concat(App.presets.songs.examples);
const songs = all.map((def) => App.ui.startModel.buildSong(def));
const copy = (o) => JSON.parse(JSON.stringify(o));
const plain = (o) => JSON.stringify(o);

// The inputs one block's room maps ask the planner about: the block as it
// is, a drum hit added at each step, a Chords note added at each step, and
// a Tune and a Bass note added at every fourth step.
function probes(song, pi) {
  const rows = song.patterns[pi].rows;
  const kit = core.kitOf(song).drums.map((d) => d.id);
  const out = [core.blockPlan(song, pi, song.speed)];
  const added = (part, entry) => {
    const s = copy(song);
    const parts = s.patterns[pi].parts;
    parts[part] = (parts[part] || []).concat([entry]);
    return core.blockPlan(s, pi, s.speed);
  };
  for (let row = 0; row < rows; row++) {
    out.push(added('drums', { row, drum: kit[row % kit.length] }));
    out.push(added('chords', { row, length: Math.min(2, rows - row), note: 60 + (row % 12) }));
    if (row % 4 === 0) {
      out.push(added('tune', { row, length: Math.min(4, rows - row), note: 72 + (row % 7) }));
      out.push(added('bass', { row, length: Math.min(4, rows - row), note: 40 + (row % 5) }));
    }
  }
  return out;
}
const blocks = (song) => song.patterns.map((p, pi) => (core.hasPartNotes(p) ? pi : -1)).filter((pi) => pi >= 0);

describe('the planner\'s work shared across one block\'s probes', () => {
  it('App.allocator.share() makes a fresh share, counting the parts it reused and the parts it worked out', () => {
    const share = App.allocator.share();
    expect(share.reused).toBe(0);
    expect(share.made).toBe(0);
    const song = songs[0];
    const pi = blocks(song)[0];
    const input = core.blockPlan(song, pi, song.speed);
    const parts = ['tune', 'bass'].filter((k) => input.parts[k]).length;
    expect(parts).toBeGreaterThan(0);
    App.allocator.plan(Object.assign(copy(input), { share }));
    expect(share.made).toBe(parts);
    expect(share.reused).toBe(0);
    App.allocator.plan(Object.assign(copy(input), { share }));
    expect(share.made).toBe(parts);
    expect(share.reused).toBe(parts);
  });

  it('a change to a part, the machine, the detune or the length is worked out again, not reused', () => {
    const song = songs[0];
    const pi = blocks(song)[0];
    const input = core.blockPlan(song, pi, song.speed);
    expect(!!input.parts.tune).toBe(true);
    const changes = [
      (x) => { x.parts.tune.notes[0].note += 1; },
      (x) => { x.parts.tune.loudness = 9; },
      (x) => { x.machine = x.machine === 'PENTAGON' ? 'ZX128' : 'PENTAGON'; },
      (x) => { x.detune = 7; },
      (x) => { x.length -= 1; },
    ];
    changes.forEach((change, i) => {
      const share = App.allocator.share();
      App.allocator.plan(Object.assign(copy(input), { share }));
      const made = share.made;
      const x = copy(input);
      change(x);
      const want = plain(App.allocator.plan(copy(x)));
      const got = plain(App.allocator.plan(Object.assign(x, { share })));
      expect(share.made, 'change ' + i).toBeGreaterThan(made);
      expect(got, 'change ' + i).toBe(want);
    });
  });

  it('the result is identical with sharing on and off over every test song, one share per block', () => {
    let plans = 0;
    let reused = 0;
    for (const [si, song] of songs.entries()) {
      for (const pi of blocks(song)) {
        const share = App.allocator.share();
        for (const [k, input] of probes(song, pi).entries()) {
          const want = plain(App.allocator.plan(copy(input)));
          const got = plain(App.allocator.plan(Object.assign(copy(input), { share })));
          if (got !== want) expect(got, `song ${si} block ${pi} probe ${k}`).toBe(want);
          plans++;
        }
        reused += share.reused;
      }
    }
    expect(plans).toBeGreaterThan(1000);
    expect(reused).toBeGreaterThan(plans);
  });

  it('one share kept across the blocks of a song changes nothing either', () => {
    const share = App.allocator.share();
    for (const song of songs.slice(0, 4)) {
      for (const pi of blocks(song)) {
        const input = core.blockPlan(song, pi, song.speed);
        expect(plain(App.allocator.plan(Object.assign(copy(input), { share })))).toBe(plain(App.allocator.plan(copy(input))));
      }
    }
  });
});

describe('the room maps share one block\'s work and still equal the planner\'s answer (four-parts.md 6)', () => {
  // Counts the planner's runs and the shares they carry while fn runs.
  function watched(fn) {
    const real = App.allocator.plan;
    const shares = [];
    let runs = 0;
    App.allocator.plan = (input) => { runs++; if (shares.indexOf(input.share) === -1) shares.push(input.share); return real(input); };
    try { fn(); } finally { App.allocator.plan = real; }
    return { runs, shares };
  }
  const levelOf = (h) => (h.level === undefined ? 2 : h.level);
  function planned(s, p, drum, step) {
    const c = copy(s);
    const kit = core.kitOf(c);
    const parts = c.patterns[p].parts;
    const mine = (parts.drums || []).filter((h) => h.row === step && core.resolveDrum(kit, h.drum) === drum);
    const level = mine.length ? Math.max(...mine.map(levelOf)) : 2;
    parts.drums = (parts.drums || []).filter((h) => mine.indexOf(h) === -1);
    parts.drums.push(level === 2 ? { row: step, drum } : { row: step, drum, level });
    const index = parts.drums.length - 1;
    // At the pace the song plays, as the map asks (a true tempo's steps are not all one speed).
    const r = App.allocator.plan(core.blockPlan(c, p, core.songPace(c)));
    const me = r.report.hits[index];
    const ways = [];
    r.report.decisions.forEach((d) => {
      if (d.hit !== index) return;
      if (d.what === 'turn' && ways.indexOf('turns') === -1) ways.push('turns');
      if (d.what === 'drum-cut' && ways.indexOf('cut') === -1) ways.push('cut');
    });
    if (me.sounding > 0 && me.heard < me.sounding && !ways.length) ways.push('hiss');
    // No heard frame is no room, also a hit another hit on its step keeps from ever sounding (UIX-023).
    const state = me.heard === 0 ? 'none' : (ways.length ? 'trick' : 'room');
    return { state, ways, heard: me.heard, sounding: me.sounding };
  }

  it('the drum room map: one share for all of a block\'s boxes', () => {
    const song = copy(songs[0]);
    const pi = blocks(song)[0];
    const map = drums.roomMap(song, pi);
    const w = watched(() => { for (const d of drums.rowsFor(song, pi)) for (let step = 0; step < song.patterns[pi].rows; step++) map.at(d.id, step); });
    if (w.runs) {
      expect(w.shares.length).toBe(1);
      expect(!!w.shares[0]).toBe(true);
    }
  });

  it('the drum room map equals the planner\'s answer at every step of every test song', () => {
    for (const [si, song] of songs.entries()) {
      for (const pi of blocks(song)) {
        const map = drums.roomMap(song, pi);
        for (const d of drums.rowsFor(song, pi)) {
          for (let step = 0; step < song.patterns[pi].rows; step++) {
            const got = map.at(d.id, step);
            const want = planned(song, pi, d.id, step);
            const same = got.state === want.state && got.heard === want.heard && got.sounding === want.sounding && plain(got.ways) === plain(want.ways);
            if (!same) expect(plain(got), `song ${si} block ${pi} ${d.id} step ${step}`).toBe(plain(want));
          }
        }
      }
    }
  });

  it('the Chords room map shares one block\'s work, and equals the planner\'s answer at every step', () => {
    let checked = 0;
    for (const [si, song] of songs.entries()) {
      for (const pi of blocks(song)) {
        const rows = song.patterns[pi].rows;
        // Every block: the map plans at the song's pace and reads its frames at the same pace.
        checked++;
        const s = copy(song);
        const map = roll.roomMap(s, pi, 'chords', 2);
        const w = watched(() => { for (let row = 0; row < rows; row++) map.at(row, 61); });
        if (w.runs) expect(w.shares.length, `song ${si} block ${pi}`).toBe(1);
        for (let row = 0; row < rows; row++) {
          const c = copy(s);
          const parts = c.patterns[pi].parts;
          const len = Math.min(2, rows - row);
          parts.chords = (parts.chords || []).concat([{ row, length: len, note: 61 }]);
          const r = App.allocator.plan(core.blockPlan(c, pi, core.songPace(c)));
          const starts = core.rowStarts(c, pi, core.songPace(c));
          let heard = 0;
          for (let f = starts[row]; f < starts[row + len]; f++) if (r.lanes[f][1] === 'chords') heard++;
          expect(map.at(row, 61).heard, `song ${si} block ${pi} row ${row}`).toBe(heard);
        }
      }
    }
    expect(checked).toBeGreaterThan(5);
  });
});
