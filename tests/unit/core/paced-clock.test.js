// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NFR-011, UIX-023. The one paced clock (core.pacedClock) and the one
// paced runner (core.runPaced): every paced job of the tool is timed and
// handed back by them, each with its own step limit, and no file keeps a
// pacing loop of its own.
'use strict';
const fs = require('fs');
const path = require('path');
const { describe, it, expect, load } = require('../../helpers/harness.js');

const App = load('src/core/index.js');
const core = App.core;
const ROOT = path.join(__dirname, '..', '..', '..');

// A clock whose time moves only when a step says so; soon runs fn as a timer.
function handClock() {
  const c = { t: 0, handBacks: 0 };
  c.now = () => c.t;
  c.soon = (fn) => { c.handBacks++; return { timer: setTimeout(fn, 0) }; };
  return c;
}
// Steps that each take `ms` on the clock, yielding `words[i]` where given.
function* timedSteps(clock, count, ms, words, seen) {
  for (let i = 0; i < count; i++) {
    clock.t += ms;
    if (seen) seen.push(i);
    yield words ? words[i] : undefined;
  }
  return 'made ' + count;
}

describe('core.runPaced', () => {
  it('gives what core.runSteps gives', async () => {
    const clock = handClock();
    const paced = await core.runPaced(timedSteps(clock, 12, 10), { clock, chunkMs: 25 });
    expect(paced).toBe(core.runSteps(timedSteps(handClock(), 12, 10)));
  });

  it('hands back where the next step would reach the end of its own step limit', async () => {
    const clock = handClock();
    await core.runPaced(timedSteps(clock, 12, 10), { clock, chunkMs: 25 });
    // 2 steps a chunk (a third, as long as the second, would end at 30, past
    // 25): 6 chunks, and a seventh that finds the end, each started by a
    // hand-back.
    expect(clock.handBacks).toBe(7);
    const wide = handClock();
    await core.runPaced(timedSteps(wide, 12, 10), { clock: wide, chunkMs: 1000 });
    expect(wide.handBacks).toBe(1);
  });

  it('without a limit of its own, works for PACED_CHUNK_MS a chunk', async () => {
    const clock = handClock();
    await core.runPaced(timedSteps(clock, 20, 10), { clock });
    expect(core.PACED_CHUNK_MS).toBe(50);
    // 4 steps a chunk [C: a fifth would end at 5 x 10 = 50, the chunk's
    // end], 5 chunks and the one that finds the end.
    expect(clock.handBacks).toBe(6);
  });

  it('starts only after handing back: nothing runs in the call itself', () => {
    const clock = handClock();
    const seen = [];
    const p = core.runPaced(timedSteps(clock, 3, 1, null, seen), { clock });
    expect(seen.length).toBe(0);
    return p;
  });

  it('tells each word yielded to progress', async () => {
    const clock = handClock();
    const heard = [];
    await core.runPaced(timedSteps(clock, 3, 30, ['10', undefined, '90']), { clock, chunkMs: 40, progress: (w) => heard.push(w) });
    expect(heard).toEqual(['10', '90']);
  });

  it('stop() between chunks gives core.STOPPED and pulls no more steps', async () => {
    const clock = handClock();
    const seen = [];
    let asked = 0;
    const r = await core.runPaced(timedSteps(clock, 12, 10, null, seen), { clock, chunkMs: 25, stop: () => ++asked > 2 });
    expect(r).toBe(core.STOPPED);
    // Two chunks of 2 steps.
    expect(seen.length).toBe(4);
  });

  // Steps of the lengths given (ms on the clock) -> each chunk's
  // { ms, steps, last, before }: its time from its first step's start to its
  // last step's end, its step count and its last two steps' lengths.
  async function chunksOf(lengths, chunkMs) {
    const clock = handClock();
    const chunks = [];
    function* steps() {
      for (const ms of lengths) {
        const from = clock.t;
        clock.t += ms;
        const c = chunks[clock.handBacks - 1] || (chunks[clock.handBacks - 1] = { from, ms: 0, steps: [] });
        c.steps.push(ms);
        c.ms = clock.t - c.from;
        yield;
      }
      return 'done';
    }
    expect(await core.runPaced(steps(), { clock, chunkMs })).toBe('done');
    return chunks.filter(Boolean).map((c) => ({ ms: c.ms, steps: c.steps.length, last: c.steps[c.steps.length - 1], before: c.steps[c.steps.length - 2] }));
  }

  it('a chunk never passes its limit by a last slow step', async () => {
    // Steps of every length from 1 to 60 ms, 50 ms a chunk: each chunk of
    // more than one step ends by its limit. The old rule (take steps until
    // the time is up) passed it by up to one step: 30 ms steps made chunks
    // of 60 ms.
    for (let ms = 1; ms <= 60; ms++) {
      const chunks = await chunksOf(new Array(12).fill(ms), 50);
      for (const c of chunks) {
        if (c.steps > 1) expect(c.ms).toBeLessThan(50 + 1e-9);
        else expect(c.ms).toBe(ms);
      }
    }
    const thirty = await chunksOf(new Array(6).fill(30), 50);
    expect(thirty.map((c) => c.ms)).toEqual([30, 30, 30, 30, 30, 30]);
    // Slow steps late in a chunk, as the MIDI import's block plans come
    // after its quick parts: a run of 2 ms steps, then 45 ms ones, then
    // 2 ms again. Once one slow step is done, no chunk takes another past
    // its limit; a chunk passes its limit only where its last step is
    // longer than the one before it, the one step no look-ahead can see.
    const lengths = [].concat(new Array(30).fill(2), new Array(8).fill(45), new Array(30).fill(2));
    const mixed = await chunksOf(lengths, 50);
    for (const c of mixed) {
      if (c.ms > 50) {
        expect(c.steps).toBeGreaterThan(1);
        expect(c.last).toBeGreaterThan(c.before);
      }
    }
    expect(mixed.filter((c) => c.ms > 50).length).toBe(1);
    expect(mixed.filter((c) => c.last === 45 && c.steps > 1 && c.before === 45).length).toBe(0);
  });

  it('a step that throws rejects the promise', async () => {
    const clock = handClock();
    function* bad() { yield; throw new Error('broken step'); }
    let got = null;
    await core.runPaced(bad(), { clock }).catch((e) => { got = e.message; });
    expect(got).toBe('broken step');
  });

  it('runs on this window\'s clock where none is given', async () => {
    function* three() { yield; yield; return 3; }
    expect(await core.runPaced(three())).toBe(3);
  });
});

describe('core.pacedClock', () => {
  // A window with a MessageChannel that counts its ports' closing.
  function fakeWindow() {
    const w = { made: 0, closed: 0, timers: 0 };
    w.performance = { now: () => 7 };
    w.setTimeout = (fn) => { w.timers++; return setTimeout(fn, 0); };
    w.clearTimeout = (id) => clearTimeout(id);
    w.MessageChannel = function () {
      const real = new (require('worker_threads').MessageChannel)();
      w.made++;
      const close = real.port1.close.bind(real.port1);
      real.port1.close = () => { w.closed++; close(); };
      return real;
    };
    return w;
  }
  const tick = () => new Promise((go) => setTimeout(go, 5));

  it('now() is the window\'s performance.now', () => {
    expect(core.pacedClock(fakeWindow()).now()).toBe(7);
  });

  it('soon runs its work in order as the next tasks, by one channel closed once none waits', async () => {
    const w = fakeWindow();
    const clock = core.pacedClock(w);
    const order = [];
    clock.soon(() => { order.push('a'); clock.soon(() => order.push('c')); });
    clock.soon(() => order.push('b'));
    expect(order).toEqual([]);
    await tick();
    expect(order).toEqual(['a', 'b', 'c']);
    expect(w.made).toBe(1);
    expect(w.closed).toBe(1);
    expect(w.timers).toBe(0);
  });

  it('cancel drops work asked for soon', async () => {
    const w = fakeWindow();
    const clock = core.pacedClock(w);
    const order = [];
    const id = clock.soon(() => order.push('dropped'));
    clock.soon(() => order.push('kept'));
    clock.cancel(id);
    await tick();
    expect(order).toEqual(['kept']);
  });

  it('with no MessageChannel, soon is a timer; with no requestIdleCallback, idle is too', async () => {
    const w = fakeWindow();
    delete w.MessageChannel;
    const clock = core.pacedClock(w);
    const order = [];
    clock.soon(() => order.push('soon'));
    clock.idle(() => order.push('idle'), 40);
    await tick();
    expect(order).toEqual(['soon', 'idle']);
    expect(w.timers).toBe(2);
  });

  it('idle asks requestIdleCallback, with its latest time where given, and cancel undoes it', () => {
    const w = fakeWindow();
    const asked = [];
    const cancelled = [];
    w.requestIdleCallback = (fn, o) => { asked.push(o || null); return asked.length; };
    w.cancelIdleCallback = (id) => cancelled.push(id);
    const clock = core.pacedClock(w);
    clock.idle(() => {}, 40);
    const id = clock.idle(() => {});
    clock.cancel(id);
    expect(asked).toEqual([{ timeout: 40 }, null]);
    expect(cancelled).toEqual([2]);
  });
});

describe('one paced clock across the tool', () => {
  function sources(dir) {
    const out = [];
    for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
      const rel = dir + '/' + e.name;
      if (e.isDirectory()) out.push(...sources(rel));
      else if (e.name.endsWith('.js')) out.push(rel);
    }
    return out;
  }
  const files = sources('src').concat(sources('shells')).filter((f) => f !== 'src/core/index.js');

  it('no other file makes a MessageChannel or runs steps until a time is up', () => {
    const own = [];
    for (const f of files) {
      const text = fs.readFileSync(path.join(ROOT, f), 'utf8');
      if (/MessageChannel\s*\(/.test(text)) own.push(f + ': a MessageChannel');
      if (/while\s*\(\s*[\w.]*(now|Date\.now)\(\)\s*</.test(text)) own.push(f + ': a loop until a time');
    }
    expect(own).toEqual([]);
  });

  it('the earlier two clocks are gone', () => {
    const all = load('src/ui/slices.js');
    expect(all.ui.sliceClock).toBe(undefined);
    expect(typeof all.ui.createSlices).toBe('function');
    load('src/analysis/dsp.js');
    expect(all.analysis.runPaced).toBe(undefined);
    expect(all.analysis.STOPPED).toBe(undefined);
  });
});

// A long step asks core.pacedDue between its parts and yields where the
// paced run's chunk is used up, so no step runs on past its time on a slow
// computer (UIX-023): the sequencer, the packers, the model's play-through
// and the song bar. The same results as straight through.
describe('core.pacedDue', () => {
  // A clock that moves on 1 ms each time it is read.
  function tickClock() {
    const c = handClock();
    c.now = () => ++c.t;
    return c;
  }
  // Steps that ask pacedDue `count` times and say what it answered.
  function* asking(count, seen) {
    for (let i = 0; i < count; i++) seen.push(core.pacedDue());
    yield;
    return seen;
  }

  it('is false outside a paced run and while steps run straight through', () => {
    expect(core.pacedDue()).toBe(false);
    expect(core.runSteps(asking(3, []))).toEqual([false, false, false]);
  });

  it('is true once the paced chunk is used up, and false again in a straight run inside it', async () => {
    const clock = tickClock();
    const seen = [];
    let inner = null;
    function* steps() {
      for (let i = 0; i < 6; i++) seen.push(core.pacedDue());
      inner = core.runSteps(asking(2, []));
      seen.push(core.pacedDue());
      yield;
    }
    await core.runPaced(steps(), { clock, chunkMs: 3 });
    // Each read moves the clock 1 ms: the chunk starts at 1 and ends at 4,
    // so the reads at 2 and 3 are in time and the one at 4 is not.
    expect(seen.slice(0, 4)).toEqual([false, false, true, true]);
    expect(inner).toEqual([false, false]);
    expect(seen[seen.length - 1]).toBe(true);
    expect(core.pacedDue()).toBe(false);
  });

  it('pacedDueAhead is also true where the part just done, done again, would pass the chunk', async () => {
    expect(core.pacedDueAhead()).toBe(false);
    const c = handClock();
    c.t = 0;
    const seen = [];
    function* steps() {
      // Parts of 3 ms in a chunk of 10 ms: at 3 and 6 another fits; at 9 it would end at 12.
      for (let i = 0; i < 3; i++) { c.t += 3; seen.push([core.pacedDue(), core.pacedDueAhead()]); }
      yield;
    }
    await core.runPaced(steps(), { clock: c, chunkMs: 10 });
    expect(seen).toEqual([[false, false], [false, false], [false, true]]);
    expect(core.runSteps((function* () { yield; return core.pacedDueAhead(); })())).toBe(false);
  });

  it('the sequencer and the packer yield by it and give what the plain calls give', async () => {
    const all = load('src/formats/game.js');
    load('src/formats/pack.js');
    const { pt3 } = require('../../helpers/golden-songs.js');
    const song = pt3('enchanted_woods.pt3');
    let yields = 0;
    const counted = function* (steps) { let r = steps.next(); while (!r.done) { yields++; yield r.value; r = steps.next(); } return r.value; };
    const heard = await all.core.runPaced(counted(all.core.sequenceSongSteps(song)), { clock: tickClock(), chunkMs: 5 });
    expect(yields).toBeGreaterThan(5);
    const plain = all.core.sequenceSong(song);
    expect(heard.frames.length).toBe(plain.frames.length);
    expect(heard.frames.every((f, i) => f.every((b, k) => b === plain.frames[i][k]))).toBe(true);
    expect(heard.loopFrame).toBe(plain.loopFrame);
    const screen = all.presets && all.presets.tapeScreen ? all.presets.tapeScreen() : Uint8Array.from({ length: 6912 }, (_, i) => (i * 7) & 0x3f);
    yields = 0;
    const packed = await all.core.runPaced(counted(all.formats.packBytesSteps(screen)), { clock: tickClock(), chunkMs: 5 });
    expect(yields).toBeGreaterThan(5);
    expect(Array.from(packed)).toEqual(Array.from(all.formats.packBytes(screen)));
  });
});
