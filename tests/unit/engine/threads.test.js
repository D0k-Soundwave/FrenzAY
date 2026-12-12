// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: ENG-001, ENG-007, PLT-014, NFR-008. Render threads: background
// threads made from the engine's own text, as the audio thread is (a Blob
// address, then a data address), so they start from a folder with no file
// to load. Each runs one piece of work on the chip code alone, with nothing
// from the page; what it gives is what the page would have made itself.
// Where no thread will start, the caller is told (null) and does the work in
// the page, as before.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { fakeWindow, threadAlone } = require('../../helpers/fake-threads.js');
const App = load('src/engine/threads.js');
const engine = App.engine;

// A piece of work as text: render a chip's frames, as renderOfflineChips does.
const RENDER = '(function () { return function (made, job) {' +
  ' var m = new made.FrameMixer(job.mixer); m.play(job.chips, job.rate, -1);' +
  ' var l = new Float32Array(job.samples), r = new Float32Array(job.samples);' +
  ' m.render(l, r, job.samples, 0); return { left: l, right: r, n: job.n }; }; })()';
// The same work written as steps (a generator), as the paced work is.
const STEPS = '(function () { return function* (made, job) { var s = 0;' +
  ' for (var i = 0; i < job.count; i++) { s += i; yield; } return { sum: s, n: job.n }; }; })()';
const THROWS = '(function () { return function (made, job) { if (job.bad) throw new Error("bad job " + job.n); return job.n; }; })()';

const RATE = 50.0212;
function framesOf(note, count) {
  const out = [];
  for (let i = 0; i < count; i++) out.push([note + i, 1, 0, 0, 0, 0, 0, 0x3e, 15, 0, 0, 0, 0, 0xff]);
  return out;
}
function renderJob(n) {
  const options = { clock: 1773400, sampleRate: 44100, rate: RATE, stereo: 'ACB' };
  const chips = [framesOf(40 + n * 7, 25)];
  return { mixer: engine.mixerOptions(options, 1), chips, rate: RATE, samples: Math.round(25 * 44100 / RATE), n };
}
function inPage(job) {
  const r = engine.renderOfflineChips(job.chips, { clock: 1773400, sampleRate: 44100, rate: RATE, stereo: 'ACB' });
  return { left: r.left, right: r.right, n: job.n };
}

describe('the thread text', () => {
  it('runs alone: the chip code and the work with nothing from the page, and says when it is ready', async () => {
    const text = engine.threadText(RENDER);
    expect(text.indexOf('App.') === -1 && text.indexOf('window') === -1).toBe(true);
    const job = threadAlone(text);
    const one = renderJob(1);
    const got = await job(one);
    const want = inPage(one);
    expect(got.left).toEqual(want.left);
    expect(got.right).toEqual(want.right);
    expect(got.n).toBe(1);
  });

  it('runs work written as steps straight through, and reports a job that throws', async () => {
    const job = threadAlone(engine.threadText(STEPS));
    expect(await job({ count: 5, n: 2 })).toEqual({ sum: 10, n: 2 });
    const bad = threadAlone(engine.threadText(THROWS));
    let err = null;
    await bad({ bad: true, n: 4 }).catch((e) => { err = e; });
    expect(err && err.message).toBe('bad job 4');
  });
});

describe('running work in threads', () => {
  it('gives every result in the order of the jobs, the same as the page makes, sample for sample', async () => {
    const f = fakeWindow({ cpus: 4 });
    const jobs = [0, 1, 2, 3, 4, 5, 6].map(renderJob);
    const got = await engine.runInThreads(RENDER, jobs, { window: f.window });
    expect(got.length).toBe(7);
    got.forEach((r, i) => {
      const want = inPage(jobs[i]);
      expect(r.n).toBe(i);
      expect(r.left).toEqual(want.left);
      expect(r.right).toEqual(want.right);
    });
  });

  it('uses one thread fewer than the processor has (one kept for the page and the sound), never more than the jobs, at least one', async () => {
    const jobs = [0, 1, 2, 3, 4, 5].map((n) => ({ count: 3, n }));
    let f = fakeWindow({ cpus: 4 });
    await engine.runInThreads(STEPS, jobs, { window: f.window });
    expect(f.started.length).toBe(3);
    expect(engine.threadInfo()).toEqual({ method: 'blob', threads: 3, jobs: 6 });
    f = fakeWindow({ cpus: 16 });
    await engine.runInThreads(STEPS, jobs.slice(0, 2), { window: f.window });
    expect(f.started.length).toBe(2);
    f = fakeWindow({ cpus: 1 });
    await engine.runInThreads(STEPS, jobs, { window: f.window });
    expect(f.started.length).toBe(1);
    f = fakeWindow({ cpus: 0 });
    await engine.runInThreads(STEPS, jobs, { window: f.window });
    expect(f.started.length >= 1).toBe(true);
    expect(await engine.runInThreads(STEPS, [], { window: f.window })).toEqual([]);
  });

  it('every thread is ended when the work is done', async () => {
    const f = fakeWindow({ cpus: 4 });
    await engine.runInThreads(STEPS, [0, 1, 2].map((n) => ({ count: 2, n })), { window: f.window });
    expect(f.started.every((s) => s.terminated)).toBe(true);
  });

  it('starts from a data address where the browser refuses a Blob address, as the audio thread does', async () => {
    let f = fakeWindow({ cpus: 3, refuse: ['blob'] });
    expect(await engine.runInThreads(STEPS, [{ count: 4, n: 0 }, { count: 2, n: 1 }], { window: f.window })).toEqual([{ sum: 6, n: 0 }, { sum: 1, n: 1 }]);
    expect(f.started.every((s) => s.how === 'data')).toBe(true);
    expect(engine.threadInfo().method).toBe('data');
    f = fakeWindow({ cpus: 3, fail: 'blob' });
    expect(await engine.runInThreads(STEPS, [{ count: 4, n: 0 }], { window: f.window })).toEqual([{ sum: 6, n: 0 }]);
    expect(engine.threadInfo().method).toBe('data');
  });

  it('gives null where no thread will start, so the caller does the work in the page', async () => {
    expect(await engine.runInThreads(STEPS, [{ count: 1, n: 0 }], { window: fakeWindow({ refuse: ['blob', 'data'] }).window })).toBe(null);
    expect(await engine.runInThreads(STEPS, [{ count: 1, n: 0 }], { window: fakeWindow({ worker: false }).window })).toBe(null);
    const f = fakeWindow({ refuse: ['data'], fail: 'blob' });
    expect(await engine.runInThreads(STEPS, [{ count: 1, n: 0 }], { window: f.window })).toBe(null);
  });

  it('a job that throws stops the work with its message, and the threads are ended', async () => {
    const f = fakeWindow({ cpus: 3 });
    let err = null;
    await engine.runInThreads(THROWS, [{ n: 0 }, { n: 1, bad: true }, { n: 2 }], { window: f.window }).catch((e) => { err = e; });
    expect(err && err.message).toBe('bad job 1');
    expect(f.started.every((s) => s.terminated)).toBe(true);
  });

  it('stop() ends the threads and the work gives STOPPED', async () => {
    const f = fakeWindow({ cpus: 3 });
    let ask = 0;
    const r = await engine.runInThreads(STEPS, [0, 1, 2, 3].map((n) => ({ count: 1e7, n })), { window: f.window, stop: () => ++ask > 1 });
    expect(r).toBe(engine.STOPPED_IN_THREADS);
    expect(f.started.every((s) => s.terminated)).toBe(true);
  });
});
