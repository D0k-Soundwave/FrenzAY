// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-023, NFR-005, NFR-011, FMT-010, FMT-011, NOT-010, EXP-012. The
// imports (MIDI, MOD, MusicXML) and the PT3 fit are paced by the one clock
// (core.runPaced) in steps short enough for the clock to end each by time:
// no single step takes 100 ms or more (the limit export-paced.spec.js
// holds the builds to), so the page answers within a tenth of a second
// while they work, and the result is the same as the straight run's.
// Each test prints its slowest step and its longest chunk (the steps taken
// between two hand-backs, first step's start to last step's end), which
// are the measures of the architecture's paced-clock entry (run with
// E2E_CPU_SLOWDOWN=4 for the slowed figures).
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { test, expect, stepLimitMs } = require('../helpers/clean-page.js');
const { PACED } = require('../helpers/e2e-sets.js');

// The step limit is the shared one (stepLimitMs), as export-paced.spec.js's.

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') testInfo.errors_.push(m.type() + ': ' + m.text()); });
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  // Times every step (one next() of the work handed to the clock) and every
  // chunk (the steps between two of the clock's hand-backs) of every paced
  // run from here on, and hashes a result as the Node tests do.
  await page.evaluate(() => {
    const A = window.App.core;
    const original = A.runPaced;
    window.__steps = [];
    window.__chunks = [];
    A.runPaced = function (steps, options) {
      const o = Object.assign({}, options);
      const clock = o.clock || A.pacedClock();
      let from = null;
      let end = 0;
      const closeChunk = () => { if (from !== null) window.__chunks.push(end - from); from = null; };
      o.clock = Object.assign({}, clock, { soon(fn) { closeChunk(); return clock.soon(fn); } });
      const timed = {
        next(back) {
          const t0 = performance.now();
          if (from === null) from = t0;
          const r = steps.next(back);
          end = performance.now();
          const ms = end - t0;
          window.__steps.push(ms);
          if (ms >= Math.max(...window.__steps)) window.__worstAt = '#' + window.__steps.length + ' ' + String(r.value);
          if (r.done) closeChunk();
          return r;
        },
        [Symbol.iterator]() { return this; }
      };
      return original.call(this, timed, o);
    };
    window.__hash = async (v) => {
      const text = JSON.stringify(v, (k, x) => (x instanceof Uint8Array ? Array.from(x) : x));
      const d = new Uint8Array(await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
      return Array.from(d.slice(0, 8), (b) => b.toString(16).padStart(2, '0')).join('');
    };
  });
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const bytesOf = (file) => Array.from(fs.readFileSync(path.join(__dirname, '..', file)));

// Runs one import paced and straight through in the page -> the slowest
// step, the step count and whether both results are the same.
async function importIn(page, kind, bytes) {
  return page.evaluate(async ({ kind, bytes }) => {
    await window.App.load(kind);
    const b = new Uint8Array(bytes);
    const F = window.App.formats;
    window.__steps = [];
    window.__chunks = [];
    const paced = await F.importPaced(kind, b, { title: 'x' }, {});
    const steps = window.__steps.slice();
    const chunks = window.__chunks.slice();
    const plain = kind === 'midi' ? F.importMIDI(b, { title: 'x' }) : kind === 'mod' ? F.importMOD(b, { title: 'x' }) : F.importMusicXML(b, { title: 'x' });
    const hash = await window.__hash(paced);
    return { ok: paced.ok, n: steps.length, slowest: Math.max(...steps), at: window.__worstAt, chunks, same: hash === await window.__hash(plain), hash };
  }, { kind, bytes });
}
function report(name, got) {
  const c = got.chunks.slice().sort((a, b) => a - b);
  const chunk = c.length ? 'median chunk ' + c[c.length >> 1].toFixed(1) + ', longest ' + c[c.length - 1].toFixed(1) + ' ms of ' + c.length : 'no chunks';
  console.log(name, 'slowest step', got.slowest.toFixed(1), 'ms of', got.n, 'steps;', chunk, got.hash, got.at);
}

// A module of 12 samples of 3,000 bytes across four channels (as
// import-paced.spec.js's): a couple of seconds of work.
function heavyMod() {
  const SAMPLES = 12;
  const LEN = 3000;
  const head = 20 + 31 * 30 + 2 + 128 + 4;
  const b = Buffer.alloc(head + 1024 + SAMPLES * LEN);
  b.write('paced tune', 0, 'latin1');
  for (let i = 0; i < SAMPLES; i++) {
    const at = 20 + i * 30;
    b.write('smp' + i, at, 'latin1');
    b.writeUInt16BE(LEN / 2, at + 22);
    b[at + 25] = 64;
    b.writeUInt16BE(0, at + 26);
    b.writeUInt16BE(1, at + 28);
  }
  const ord = 20 + 31 * 30;
  b[ord] = 1;
  b[ord + 1] = 127;
  b.write('M.K.', ord + 130, 'latin1');
  for (let i = 0; i < 16; i++) {
    for (let ch = 0; ch < 4; ch++) {
      const at = head + (i * 4 + ch) * 16;
      const smp = ((i * 4 + ch) % SAMPLES) + 1;
      const period = [428, 339, 285][i % 3];
      b[at] = (smp & 0xf0) | (period >> 8);
      b[at + 1] = period & 255;
      b[at + 2] = (smp & 15) << 4;
    }
  }
  let at = head + 1024;
  for (let s = 0; s < SAMPLES; s++) for (let i = 0; i < LEN; i++) b[at++] = Math.round(100 * Math.sin(i * (0.05 + s * 0.01))) & 255;
  return Array.from(b);
}

// A score of `count` quarter notes on one staff, in measures of four.
function longScore(count) {
  const names = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
  let measures = '';
  for (let m = 0; m < count / 4; m++) {
    let notes = '';
    for (let i = 0; i < 4; i++) notes += '<note><pitch><step>' + names[(m * 4 + i) % 7] + '</step><octave>4</octave></pitch><duration>1</duration></note>';
    measures += '<measure number="' + (m + 1) + '">' + (m ? '' : '<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>') + notes + '</measure>';
  }
  return Array.from(Buffer.from('<?xml version="1.0"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Flute</part-name></score-part></part-list><part id="P1">' + measures + '</part></score-partwise>'));
}

test('a long MIDI import is made in steps under 100 ms, the same song as straight through', PACED, async ({ page, browserName }) => {
  test.setTimeout(180000);
  const got = await importIn(page, 'midi', bytesOf('fixtures/midi/paced-long.mid'));
  report('midi paced-long', got);
  expect(got.ok).toBe(true);
  expect(got.same).toBe(true);
  expect(got.n).toBeGreaterThan(5);
  expect(got.slowest).toBeLessThan(stepLimitMs(browserName));
});

test('a MOD import is made in steps under 100 ms, the same song as straight through', PACED, async ({ page, browserName }) => {
  test.setTimeout(180000);
  const got = await importIn(page, 'mod', heavyMod());
  report('mod heavy', got);
  expect(got.ok).toBe(true);
  expect(got.same).toBe(true);
  expect(got.n).toBeGreaterThan(5);
  expect(got.slowest).toBeLessThan(stepLimitMs(browserName));
});

for (const [name, file] of [['voice-piano-drums', 'golden/musicxml/voice-piano-drums.musicxml'], ['simple-song', 'golden/musicxml/simple-song.musicxml'], ['long score', null]]) {
  test(`a MusicXML import (${name}) is made in steps under 100 ms, the same song as straight through`, PACED, async ({ page, browserName }) => {
    test.setTimeout(180000);
    const got = await importIn(page, 'musicxml', file ? bytesOf(file) : longScore(960));
    report('musicxml ' + name, got);
    expect(got.ok).toBe(true);
    expect(got.same).toBe(true);
    expect(got.slowest).toBeLessThan(stepLimitMs(browserName));
  });
}

// The PT3 fit of the longest PT3 test song (enchanted_woods, the slowest
// fit) and a shorter one, on both machines.
for (const file of ['enchanted_woods', 'summer']) {
  test(`the PT3 fit of ${file} is made in steps under 100 ms on both machines, the same file as straight through`, PACED, async ({ page, browserName }) => {
    test.setTimeout(180000);
    const bytes = bytesOf('golden/pt3/' + file + '.pt3');
    const got = await page.evaluate(async (bytes) => {
      await window.App.load('export');
      const F = window.App.formats;
      const m = window.App.ui.exportModel;
      const song = F.importPT3(new Uint8Array(bytes)).song;
      const out = [];
      for (const target of ['ZX128', 'PENTAGON']) {
        window.__steps = [];
        window.__chunks = [];
        const paced = await m.pt3Prepare(song, target);
        const steps = window.__steps.slice();
        const chunks = window.__chunks.slice();
        const plain = F.exportPT3(window.App.core.loopCut(m.songFor(song, target)));
        const hash = await window.__hash(paced);
        out.push({ target, ok: paced.ok, n: steps.length, slowest: Math.max(...steps), at: window.__worstAt, chunks, same: hash === await window.__hash(plain), hash });
      }
      return out;
    }, bytes);
    for (const g of got) {
      report('pt3 fit ' + file + ' ' + g.target, g);
      expect(g.ok).toBe(true);
      expect(g.same).toBe(true);
      expect(g.slowest).toBeLessThan(stepLimitMs(browserName));
    }
  });
}

// The Export dialog's one play of the whole song before its paced run
// (for the render threads) is paced by the same clock: neither the call
// itself nor any step of the work takes 100 ms, and the files are the
// plain build's.
test('the Export dialog plays the song in steps under 100 ms before its paced run, the same files as the plain build', PACED, async ({ page, browserName }) => {
  test.setTimeout(180000);
  const bytes = bytesOf('golden/pt3/enchanted_woods.pt3');
  const got = await page.evaluate(async (bytes) => {
    await window.App.load('export');
    const m = window.App.ui.exportModel;
    const song = window.App.formats.importPT3(new Uint8Array(bytes)).song;
    const choice = m.cleanChoice({ target: song.target.machine, files: ['tap', 'asm'] });
    window.__steps = [];
    window.__chunks = [];
    const t0 = performance.now();
    const running = m.makeFilesAsync(song, choice, { untitled: 'x' });
    const call = performance.now() - t0;
    const paced = await running;
    const steps = window.__steps.slice();
    const chunks = window.__chunks.slice();
    const plain = m.makeFiles(song, choice, { untitled: 'x' });
    return { call, n: steps.length, slowest: Math.max(...steps), at: window.__worstAt, chunks, errors: paced.errors, hash: await window.__hash(paced.files), same: await window.__hash(paced.files) === await window.__hash(plain.files) };
  }, bytes);
  console.log('export call', got.call.toFixed(1), 'ms');
  report('export files enchanted_woods', got);
  expect(got.errors).toEqual([]);
  expect(got.same).toBe(true);
  expect(got.call).toBeLessThan(stepLimitMs(browserName));
  expect(got.slowest).toBeLessThan(stepLimitMs(browserName));
});
