// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-024, EDT-020. A change planned ahead while the song plays (the
// transport's planAhead, as the Tempo box does for the tempo it shows):
// nothing is heard or changed until the change is made; when it is made,
// its frames are handed to the player without planning, and they are the
// song's own frames, as planned fresh. Not playing, nothing is planned.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/ui/frame.js');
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
load('src/presets/starter-tunes.js');
load('src/ui/start-model.js');
const App = load('src/ui/song-model.js');
const { transportModel: model, createStore, createTransport, startModel, writeTools } = App.ui;
const core = App.core;

// A stand-in player that keeps what it is handed.
function rig(song) {
  const log = [];
  const pending = [];
  const win = { setTimeout: (fn) => { pending.push(fn); return pending.length; }, clearTimeout: (id) => { pending[id - 1] = null; } };
  const store = createStore({ song });
  const transport = createTransport(store, win, {
    createPlayer: () => {
      let gen = 0;
      const p = {
        context: { currentTime: 0 },
        on: () => {},
        start: () => Promise.resolve({ started: true }),
        play: (frames, settings) => { log.push({ type: 'play', frames, settings }); return ++gen; },
        replace: (frames, settings) => { log.push({ type: 'replace', frames, settings }); return ++gen; },
        listen: () => {},
        stop: () => { log.push({ type: 'stop' }); },
        close: () => {},
      };
      return p;
    },
  });
  // Runs the timers set so far (planAhead's).
  const run = () => { const list = pending.splice(0); list.forEach((fn) => { if (fn) fn(); }); };
  return { store, transport, log, run };
}
function plansMade(fn) {
  const real = App.allocator.plan;
  let n = 0;
  App.allocator.plan = function () { n += 1; return real.apply(this, arguments); };
  try { fn(); } finally { App.allocator.plan = real; }
  return n;
}
const SONG = { what: 'song', position: 0, row: 0 };
const frames = (list) => list.map((f) => Array.from(f).join(',')).join(';');
const setTempo = (bpm) => (s) => writeTools.setSongTempo(s, bpm);

describe('a change planned ahead while playing', () => {
  it('the whole song\'s tempo: no plan when it is made, the song\'s own frames handed over', async () => {
    const r = rig(startModel.buildStarterSong('gameLoop'));
    expect(await r.transport.play()).toBe(true);
    const bpm = r.store.state.song.bpm + 9;
    const revision = r.store.revision();
    r.transport.planAhead(setTempo(bpm));
    expect(plansMade(() => r.run()) > 0).toBe(true);
    // Planned ahead: the song and the player are as they were.
    expect(r.store.revision()).toBe(revision);
    expect(r.log.filter((e) => e.type === 'replace').length).toBe(0);
    const made = plansMade(() => r.store.edit(setTempo(bpm)));
    expect(made).toBe(0);
    const handed = r.log.filter((e) => e.type === 'replace');
    expect(handed.length).toBe(1);
    expect(r.log.filter((e) => e.type === 'stop').length).toBe(0);
    core.keptPlanStats(true);
    const want = model.plan(core.sequenceSong(r.store.state.song, { listen: r.store.state.partListening }), SONG);
    // Handed over from the playing place first: the start of the song's own
    // frames; the rest, made after it (in idle time, here the timers), needs
    // no plan either and hands over the song's frames whole.
    expect(handed[0].frames.length).toBeLessThanOrEqual(want.chips[0].length);
    expect(frames(handed[0].frames)).toBe(frames(want.chips[0].slice(0, handed[0].frames.length)));
    expect(plansMade(() => r.run())).toBe(0);
    const last = r.log.filter((e) => e.type === 'replace').pop();
    expect(frames(last.frames)).toBe(frames(want.chips[0]));
  });

  it('a later plan ahead replaces one not yet run; not playing, nothing is planned', async () => {
    const r = rig(startModel.buildStarterSong('blues'));
    r.transport.planAhead(setTempo(100));
    expect(plansMade(() => r.run())).toBe(0);
    expect(await r.transport.play()).toBe(true);
    let asked = [];
    r.transport.planAhead((s) => { asked.push(1); return writeTools.setSongTempo(s, 97); });
    r.transport.planAhead((s) => { asked.push(2); return writeTools.setSongTempo(s, 104); });
    r.run();
    expect(asked).toEqual([2]);
    expect(plansMade(() => r.store.edit(setTempo(104)))).toBe(0);
    // A change that changes nothing plans nothing.
    asked = [];
    r.transport.planAhead(() => false);
    expect(plansMade(() => r.run())).toBe(0);
  });
});
