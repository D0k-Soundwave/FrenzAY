// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-024, EDT-020. Block plans kept between calls: the planner works
// from its input alone, so the sequencer may take a block's plan made
// before for the same input. Every shipped song (the demo, the examples,
// the starter tunes, the ten Start songs with their tune and empty, the
// Pro lesson song, the six real PT3 files) plays every frame the same from
// kept plans as from fresh ones, on the 128K and the Pentagon, at its own
// tempo and two others; and a tempo change planned ahead makes no plan
// when it is made.
//
// The benchmark (NOTE lines): the time a whole song's tempo change takes
// to be made into frames (core.sequenceSong), each starter, planned then
// and planned ahead. In Firefox this was the time a tempo change took to
// reach the player while playing: 10 to 22 ms against one 20 ms frame [M,
// 11 December 2026, the browser test of the tempo heard while playing];
// planned ahead, 3 to 7 ms [M, same day, same test].
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { describe, it, expect, load } = require('../../helpers/harness.js');
['src/ui/simple-model.js', 'src/ui/roll-model.js', 'src/ui/write-tools-model.js', 'src/ui/drum-model.js', 'src/ui/chord-model.js',
  'src/presets/part-sounds.js', 'src/presets/sound-library.js', 'src/ui/sounds-model.js', 'src/presets/beats.js', 'src/presets/chord-sets.js',
  'src/presets/styles.js', 'src/presets/songs.js', 'src/ui/start-model.js', 'src/presets/starter-tunes.js',
  'src/presets/lessons.js', 'src/ui/lessons-model.js'].forEach((f) => load(f));
const { loadApp } = require('../../../scripts/app-loader.js');
const App = loadApp(['formats', 'export']);
const core = App.core;
const S = App.ui.startModel;
const T = App.presets.starterTunes;
const W = App.ui.writeTools;
const model = App.ui.exportModel;

const songs = [['demo', S.buildSong(App.presets.songs.demo)]]
  .concat(App.presets.songs.examples.map((d) => [d.id, S.buildSong(d)]))
  .concat(['list', 'awaiting', 'awaiting3', 'awaiting4'].flatMap((k) => (T[k] || []).map((d) => ['starter ' + d.id, S.buildStarterTune(d)])))
  .concat(App.presets.styles.list.map((s) => ['Start ' + s.id, S.buildStarterSong(s.id)]))
  .concat(App.presets.styles.list.map((s) => ['Start empty ' + s.id, S.buildStarterSong(s.id, { empty: true })]))
  .concat([['the Pro lesson song', App.ui.lessonsModel.buildProSong()]]);
const dir = path.join(__dirname, '..', '..', 'golden', 'pt3');
fs.readdirSync(dir).filter((f) => f.endsWith('.pt3')).sort().forEach((f) => songs.push(['pt3 ' + f, App.formats.importPT3(fs.readFileSync(path.join(dir, f))).song]));
const MACHINES = ['ZX128', 'PENTAGON'];

// The planner's calls while fn runs.
function plansMade(fn) {
  const real = App.allocator.plan;
  let n = 0;
  App.allocator.plan = function () { n += 1; return real.apply(this, arguments); };
  try { fn(); } finally { App.allocator.plan = real; }
  return n;
}
// Everything a sequence holds, written out.
function written(q) {
  const frames = (lists) => lists.map((list) => list.map((f) => Array.from(f).join(',')).join(';')).join('|');
  return frames(q.chips) + '#' + frames(q.outro.chips) + '#' +
    JSON.stringify([q.loopFrame, q.rows, q.events, q.lanes, q.voices, q.wants, q.columns, q.loop, q.buzzMovesShared, q.outro.lanes, q.outro.voices]);
}
const copy = (x) => JSON.parse(JSON.stringify(x));
function atTempo(song, dt) {
  const s = copy(song);
  if (dt && typeof s.bpm === 'number') W.setSongTempo(s, s.bpm + dt);
  return s;
}

describe('block plans kept between calls', () => {
  it('the songs: the demo, the examples, the starter tunes, the ten Start songs twice, the Pro lesson song, six PT3 files', () => {
    // 51 [M, 11 December 2026: 1 + 14 + 9 + 10 + 10 + 1 + 6]
    expect(songs.length).toBe(51);
  });
  for (const [id, song] of songs) {
    for (const machine of MACHINES) {
      it(`${id} on the ${machine === 'ZX128' ? '128K' : 'Pentagon'}: every frame the same from kept plans, at three tempos`, () => {
        for (const dt of [0, 7, -11]) {
          const s = atTempo(model.songFor(song, machine), dt);
          core.keptPlanStats(true);
          let fresh, again;
          const first = plansMade(() => { fresh = core.sequenceSong(s, {}); });
          const second = plansMade(() => { again = core.sequenceSong(copy(s), {}); });
          expect(second).toBe(0);
          if (written(again) !== written(fresh)) throw new Error(id + ' at ' + dt + ': frames from kept plans differ');
          // Fresh plans made outside the sequencer give the same blocks.
          if (first > 0) {
            const p = s.positions[s.positions.length - 1];
            const pace = core.songPace(s);
            const a = core.planBlockFull(s, p, pace);
            const b = core.planBlockFull(s, p, pace, null, null, true);
            expect(JSON.stringify([a.frames, a.lanes, a.voices])).toBe(JSON.stringify([b.frames, b.lanes, b.voices]));
          }
        }
      });
    }
  }

  it('an input is kept by what it holds exactly: undefined, NaN, the infinities and -0 apart from null and 0', () => {
    const k = core.planKeyOf;
    const keys = [{ a: 1 }, { a: 1, b: undefined }, { a: 1, b: null }, { a: NaN }, { a: null }, { a: Infinity }, { a: -Infinity }, { a: -0 }, { a: 0 }, { a: [undefined] }, { a: [null] }].map(k);
    expect(new Set(keys).size).toBe(keys.length);
    expect(k({ a: 1, f: function () {} })).toBe(null);
    expect(k({ b: [1, 2], a: 'x' })).toBe(k({ b: [1, 2], a: 'x' }));
  });

  it('a song changed in one block plans that block only', () => {
    const song = S.buildStarterSong('metal');
    core.keptPlanStats(true);
    core.sequenceSong(song, {});
    const s = copy(song);
    const p = s.positions[0];
    s.patterns[p].parts.tune[0].note += 1;
    let fresh, kept;
    expect(plansMade(() => { kept = core.sequenceSong(s, {}); })).toBe(1);
    core.keptPlanStats(true);
    fresh = core.sequenceSong(copy(s), {});
    expect(written(kept)).toBe(written(fresh));
  });

  it('kept plans stay within their frames, the least recently used let go first', () => {
    core.keptPlanStats(true);
    const song = S.buildStarterSong('drumAndBass');
    for (let dt = 1; dt <= 30; dt++) core.sequenceSong(atTempo(song, dt), {});
    const st = core.keptPlanStats();
    // 45,000 frames at most (parts.js KEPT_FRAMES)
    expect(st.frames <= 45000).toBe(true);
    // The last song planned is still kept whole.
    expect(plansMade(() => core.sequenceSong(atTempo(song, 30), {}))).toBe(0);
    core.keptPlanStats(true);
    expect(core.keptPlanStats()).toEqual({ plans: 0, frames: 0 });
  });

  it('benchmark: a tempo change made into frames, planned then and planned ahead, each starter', () => {
    const ms = () => Number(process.hrtime.bigint()) / 1e6;
    const lines = [];
    for (const style of App.presets.styles.list) {
      const song = S.buildStarterSong(style.id);
      if (typeof song.bpm !== 'number') continue;
      core.keptPlanStats(true);
      core.sequenceSong(song, {});
      const then = [];
      const ahead = [];
      for (const dt of [7, -5, 13, -11]) {
        const s = atTempo(song, dt);
        let t = ms();
        core.sequenceSong(s, {});
        then.push(ms() - t);
        // The same change planned ahead: its plans are kept, so making it plans nothing.
        t = ms();
        const made = plansMade(() => core.sequenceSong(copy(s), {}));
        ahead.push(ms() - t);
        expect(made).toBe(0);
      }
      const f = (list) => (list.reduce((a, b) => a + b, 0) / list.length).toFixed(1) + ' ms (most ' + Math.max.apply(null, list).toFixed(1) + ')';
      lines.push(style.id + ': planned then ' + f(then) + ', planned ahead ' + f(ahead));
    }
    console.log('  NOTE: tempo change made into frames [M, this machine, Node]:\n    ' + lines.join('\n    '));
    expect(lines.length > 0).toBe(true);
  });
});
