// SPDX-License-Identifier: GPL-3.0-or-later
// Measuring tool (never loaded by index.html): what it costs to plan and
// write one labelled block, for every block of every foundation-guard song,
// on the 128K and the Pentagon, and for a made-up song of 85 blocks.
//
//   node scripts/measure-block-plan.js [--chromium] [--reps=5] [--out=file.json] [--made]
//
// --chromium --profile [--blocks=42] [--interval=200]: one store.edit of each
// named block of the 85-block song under the page's sampling profiler
// (profileEdit below); prints each function's share of the time.
//
// --edits: only the guard songs' per-block write and edit, each with the
// fix pass (the fixes group is loaded: App.allocator.blockFixes is what an
// edit's writing runs), no made-up songs and no redraw; prints, for the write
// and for the edit, the median, 90th percentile and worst per block, the worst
// block and song named, and every block over --limit=100 ms [P: Nielsen 1993,
// the limit for an answer felt as at once]. Exit code 0 always: the test
// tests/unit/core/plan-edits-fix-time.test.js and the browser test
// tests/e2e/plan-edits-fix-time.spec.js read the figures.
//
// --made: the made-up songs alone (the slowest guard block found first, its
// songs not timed), with no redraw: what a single-block edit's contexts and
// write cost as the song grows to the order's 255 positions.
//
// Node (default): times, in this process, per block of parts (each first
// written as labelled cells, as tests/helpers/plan-cells-check.js does):
//   write  the re-plan and rewrite an edit makes after it has decided
//          (core.planCells.place with the block's written intent at every
//          position that plays it: the tail of core.planEdits' run)
//   edit   a whole core.planEdits.transpose of the block's every cell by one
//          semitone (decide, plan, write; the heaviest one-call edit), where
//          the block holds a note to move
// --chromium: the same two, in the page opened from the folder, and, as
// well, the redraw: core.planEdits' written block put in the song through
// the store's one door (store.edit) with the split display open (the piano
// roll above the tracker), timed two ways:
//   sync     from the call to the end of store.edit and a forced layout of
//            the page (what the subscribers draw, and the browser's
//            layout), no paint
//   toFrame  from the call to the first macrotask after the next animation
//            frame (adds the browser's wait for the frame, up to one frame
//            [P: 16.7 ms at 60 Hz] and its paint): an upper bound
// Each block's figure is the median of `reps` runs after one warming run
// (a copy of the song is made before the clock starts).
//
// In the page the redraw figures (sync, toFrame) hold the plan and write too;
// syncDraw and frameDraw take each block's own write time off them.
//
// Cases: every block of parts of every guard song (`guard`), and two
// made-up songs built from the slowest block (copies of that block as 85
// blocks, PT3's limit [P: docs/specs/pt3-spec.md:215], `pt3`; and twice the
// song with the most blocks, `double`, the app having no block limit of its
// own, so the size is an assumption [A], `double`; and 255 copies, the most
// positions an order holds [P: src/ui/song-model.js:21], `order`). The whole-song figure is
// the sum of a pass over every block, as a song-wide edit makes.
//
// Prints a JSON text: per case the median, 90th percentile and worst of the
// per-block figures and of the per-song sums.
/* global window, document, requestAnimationFrame */
'use strict';
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');

const ROOT = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const flag = (n) => args.some((a) => a === '--' + n);
const val = (n, d) => { const a = args.find((x) => x.startsWith('--' + n + '=')); return a ? a.slice(n.length + 3) : d; };
const REPS = Number(val('reps', '5'));
const SONGS_PER_CALL = 1;

// ---- runs in Node and in the page: plain code, no requires -----------------
// Gives the rows for one song: [{ pattern, write, edit, positions }] in ms.
function timeSong(song, reps) {
  const App = window.App;
  const core = App.core;
  const now = () => performance.now();
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const median = (a) => { const b = a.slice().sort((x, y) => x - y); return b[Math.floor(b.length / 2)]; };
  const rows = [];
  for (let pi = 0; pi < song.patterns.length; pi++) {
    if (!core.planEdits.isLabelled(song, pi)) continue;
    const given = core.planCells.intent(song, pi);
    const channels = Object.keys(song.patterns[pi].channels || {}).length;
    const sel = { rows: [0, song.patterns[pi].rows - 1], channels: [0, Math.max(0, channels - 1)] };
    const doWrite = (s) => {
      const ctxs = core.planCells.contextsOf(s, [pi].concat(core.planCells.copiesOf(s, pi)));
      if (ctxs.length) {
        core.planCells.place(s, pi, { contexts: ctxs, write: (s2, at, ctx) => core.planCells.writtenAt(s2, at, ctx, given) });
      } else {
        s.patterns[pi] = core.planCells.writtenAt(s, pi, { pace: core.songPace(s), before: null }, given);
      }
    };
    const doEdit = (s) => core.planEdits.transpose(s, pi, sel, 1);
    const run = (f) => {
      const copies = [];
      for (let k = 0; k <= reps; k++) copies.push(clone(song));
      const out = [];
      let last;
      for (let k = 0; k <= reps; k++) {
        const t = now();
        last = f(copies[k]);
        const d = now() - t;
        if (k > 0) out.push(d);
      }
      return { ms: median(out), last };
    };
    const w = run(doWrite);
    let e = null;
    try {
      const r = run(doEdit);
      if (r.last && r.last.changed && r.last.changed.length) e = r.ms;
    } catch { e = null; }
    rows.push({ pattern: pi, write: w.ms, edit: e, positions: core.planCells.contextsOf(song, [pi]).length });
  }
  return rows;
}

// The redraw, in the page only: the written block put through store.edit.
async function timeRedraw(song, reps, only) {
  const App = window.App;
  const core = App.core;
  const store = App.ui.app.store;
  const median = (a) => { const b = a.slice().sort((x, y) => x - y); return b[Math.floor(b.length / 2)]; };
  const frame = () => new Promise((res) => requestAnimationFrame(() => setTimeout(res, 0)));
  store.setSong(JSON.parse(JSON.stringify(song)));
  store.set({ start: false, view: 'pro', stage: 'write', displayMode: 'split', splitTop: 'roll', splitBottom: 'tracker' });
  await frame();
  const rows = [];
  for (let pi = 0; pi < song.patterns.length; pi++) {
    if (!core.planEdits.isLabelled(song, pi) || (only && only.indexOf(pi) === -1)) continue;
    const at = (store.state.song.positions || []).indexOf(pi);
    if (at === -1) { rows.push({ pattern: pi, shown: false }); continue; }
    store.set({ position: at, row: 0, channel: 0 });
    await frame();
    const sync = [];
    const toFrame = [];
    for (let k = 0; k <= reps; k++) {
      const t = performance.now();
      // The change an edit makes: this block planned and written again.
      store.edit((s) => {
        const given = core.planCells.intent(s, pi);
        const ctxs = core.planCells.contextsOf(s, [pi].concat(core.planCells.copiesOf(s, pi)));
        if (ctxs.length) core.planCells.place(s, pi, { contexts: ctxs, write: (s2, a, ctx) => core.planCells.writtenAt(s2, a, ctx, given) });
        // Every guard block that is the same text after: touch a field so the store sees a change.
        s.patterns[pi] = Object.assign({}, s.patterns[pi]);
        return true;
      }, { patterns: [pi] }, 'history.step.pattern');
      document.body.getBoundingClientRect();
      document.getElementById('app') && document.getElementById('app').offsetHeight;
      const t2 = performance.now();
      await frame();
      const t3 = performance.now();
      if (k > 0) { sync.push(t2 - t); toFrame.push(t3 - t); }
      store.undo();
      await frame();
    }
    rows.push({ pattern: pi, shown: true, sync: median(sync), toFrame: median(toFrame) });
  }
  return rows;
}

// --profile: one store.edit of block `pi` (the edit timeRedraw times) with the
// split display open, under the page's own sampling profiler (the Chromium
// DevTools protocol), up to the first macrotask after the next frame. Gives
// each function's self time and total time (a function counted once per
// sample however deep it recurses) as a share of the profile's sampled time.
async function profileEdit(page, song, pi, interval) {
  await page.evaluate(async ([s, p]) => {
    const store = window.App.ui.app.store;
    const frame = () => new Promise((res) => requestAnimationFrame(() => setTimeout(res, 0)));
    store.setSong(JSON.parse(JSON.stringify(s)));
    store.set({ start: false, view: 'pro', stage: 'write', displayMode: 'split', splitTop: 'roll', splitBottom: 'tracker' });
    await frame();
    store.set({ position: store.state.song.positions.indexOf(p), row: 0, channel: 0 });
    await frame();
  }, [song, pi]);
  const editOnce = () => page.evaluate(async (p) => {
    const App = window.App;
    const core = App.core;
    const store = App.ui.app.store;
    const frame = () => new Promise((res) => requestAnimationFrame(() => setTimeout(res, 0)));
    const t = performance.now();
    store.edit((s) => {
      const given = core.planCells.intent(s, p);
      const ctxs = core.planCells.contextsOf(s, [p].concat(core.planCells.copiesOf(s, p)));
      if (ctxs.length) core.planCells.place(s, p, { contexts: ctxs, write: (s2, a, ctx) => core.planCells.writtenAt(s2, a, ctx, given) });
      s.patterns[p] = Object.assign({}, s.patterns[p]);
      return true;
    }, { patterns: [p] }, 'history.step.pattern');
    document.body.getBoundingClientRect();
    const sync = performance.now() - t;
    await frame();
    const toFrame = performance.now() - t;
    store.undo();
    await frame();
    return { sync, toFrame };
  }, pi);
  await editOnce();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval });
  await cdp.send('Profiler.start');
  const times = await editOnce();
  const { profile } = await cdp.send('Profiler.stop');
  await cdp.detach();
  const byId = new Map(profile.nodes.map((n) => [n.id, n]));
  const parent = new Map();
  profile.nodes.forEach((n) => (n.children || []).forEach((c) => parent.set(c, n.id)));
  const keyOf = (n) => {
    const f = n.callFrame;
    const file = (f.url || '').replace(/^.*\/(src|vendor)\//, '$1/');
    return (f.functionName || '(anonymous)') + ' ' + (file ? file + ':' + (f.lineNumber + 1) : '');
  };
  const self = new Map();
  const total = new Map();
  let all = 0;
  profile.samples.forEach((id, i) => {
    const d = (profile.timeDeltas[i + 1] !== undefined ? profile.timeDeltas[i + 1] : 0) / 1000;
    all += d;
    const leaf = byId.get(id);
    self.set(keyOf(leaf), (self.get(keyOf(leaf)) || 0) + d);
    const seen = new Set();
    for (let n = leaf; n; n = byId.get(parent.get(n.id))) seen.add(keyOf(n));
    seen.forEach((k) => total.set(k, (total.get(k) || 0) + d));
  });
  const top = (m, share) => [...m.entries()].filter(([, ms]) => ms / all >= share).sort((a, b) => b[1] - a[1])
    .map(([fn, ms]) => ({ fn, ms: +ms.toFixed(1), share: +(100 * ms / all).toFixed(1) }));
  return { block: pi, intervalUs: interval, sampledMs: +all.toFixed(1), syncMs: +times.sync.toFixed(1), toFrameMs: +times.toFrame.toFixed(1),
    totalOver10: top(total, 0.10), selfOver2: top(self, 0.02) };
}

// A song of `n` blocks, each a copy of block `pi` of `song`, played in order.
function repeatBlock(song, pi, n) {
  const s = JSON.parse(JSON.stringify(song));
  const one = s.patterns[pi];
  s.patterns = [];
  s.positions = [];
  for (let k = 0; k < n; k++) { s.patterns.push(JSON.parse(JSON.stringify(one))); s.positions.push(k); }
  return s;
}

// ---- Node side ------------------------------------------------------------
function prepare() {
  const B = require(path.join(ROOT, 'tests', 'helpers', 'block-fixture.js'));
  const W = require(path.join(ROOT, 'tests', 'helpers', 'foundation-guard-wide.js'));
  const { held } = require(path.join(ROOT, 'tests', 'helpers', 'song-held.js'));
  const A = W.app();
  require(path.join(ROOT, 'scripts', 'app-loader.js')).loadApp(['fixes']);
  const core = A.core;
  const out = [];
  B.songs().forEach(([id, song0]) => {
    B.MACHINES.forEach((machine) => {
      const song = held(core, A.ui.exportModel.songFor(song0, machine));
      const copy = JSON.parse(JSON.stringify(song));
      let n = 0;
      for (let pi = 0; pi < copy.patterns.length; pi++) {
        if (core.blockKind(copy, pi) !== 'parts') continue;
        const ctxs = core.planCells.contextsOf(copy, [pi]);
        const ctx = ctxs.length ? ctxs[0] : { pace: core.songPace(copy), before: null };
        copy.patterns[pi] = core.planCells.writtenAt(copy, pi, ctx);
        n++;
      }
      if (n) out.push({ id: id + ' | ' + machine, song: copy });
    });
  });
  return { A, out };
}

const q = (a, f) => { const b = a.slice().sort((x, y) => x - y); return b.length ? b[Math.min(b.length - 1, Math.floor(f * b.length))] : null; };
const stat = (a) => ({ n: a.length, median: q(a, 0.5), p90: q(a, 0.9), worst: a.length ? Math.max.apply(null, a) : null });
const sumOf = (rows, f) => rows.reduce((t, r) => t + (r[f] || 0), 0);

function summarise(label, bySong, fields) {
  const o = { case: label, songs: bySong.length, blocks: bySong.reduce((t, s) => t + s.rows.length, 0) };
  fields.forEach((f) => {
    o[f + 'PerBlock'] = stat([].concat.apply([], bySong.map((s) => s.rows.filter((r) => typeof r[f] === 'number').map((r) => r[f]))));
    o[f + 'PerSong'] = stat(bySong.map((s) => sumOf(s.rows, f)));
  });
  return o;
}

async function main() {
  const save = () => { const f = val('out', ''); if (f) fs.writeFileSync(f, JSON.stringify(result, null, 1)); };
  const { out } = prepare();
  var result = { node: process.version, reps: REPS, machineNote: 'each song on 128K and Pentagon' };
  const mode = flag('chromium') ? 'chromium' : 'node';
  let run;
  let browser;
  let page;
  if (mode === 'node') {
    global.window = global.window || global;
    run = async (song) => timeSong(song, REPS);
    result.engine = 'node ' + process.version;
  } else {
    const { chromium } = require(path.join(ROOT, 'node_modules', '@playwright', 'test'));
    browser = await chromium.launch();
    page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(pathToFileURL(ROOT).href + '/index.html');
    await page.evaluate(() => window.App.ui.app.ready);
    await page.waitForTimeout(800);
    for (let k = 0; k < 2; k++) { await page.keyboard.press('Escape'); await page.waitForTimeout(150); }
    await page.evaluate(async () => {
      for (const g of ['instrument', 'features', 'songs', 'start', 'fixes']) { try { await window.App.load(g); } catch { /* a group may not exist */ } }
      window.App.ui.app.store.set({ start: false });
    });
    await page.evaluate(`window.__t = { timeSong: ${timeSong.toString()}, timeRedraw: ${timeRedraw.toString()}, repeatBlock: ${repeatBlock.toString()} }`);
    run = (song) => page.evaluate(([s, r]) => window.__t.timeSong(s, r), [song, REPS]);
    result.engine = 'chromium ' + browser.version();
    result.errors = errors;
  }

  // The guard songs (with --made, only the song that held the slowest block, lesson metal on the 128K).
  const guard = [];
  const list = flag('made') || flag('profile') ? out.filter((e) => e.id === 'lesson metal | ZX128') : out;
  for (let i = 0; i < list.length; i += SONGS_PER_CALL) {
    const e = list[i];
    const rows = await run(e.song);
    guard.push({ id: e.id, rows });
  }
  result.cases = [summarise('guard', guard, ['write', 'edit'])];
  result.perSong = guard.map((s) => ({ id: s.id, blocks: s.rows.length, writeMs: +sumOf(s.rows, 'write').toFixed(2) }));
  let slow = null;
  guard.forEach((s, i) => s.rows.forEach((r) => { if (!slow || r.write > slow.write) slow = { song: i, pattern: r.pattern, write: r.write, id: s.id }; }));
  result.slowest = slow;
  if (flag('edits')) {
    // The write and the edit of every block: worst, named, and each one over the limit.
    const limit = Number(val('limit', '100'));
    result.limitMs = limit;
    result.fixPass = !!(window.App.allocator && window.App.allocator.blockFixes);
    for (const f of ['write', 'edit']) {
      const all = [];
      guard.forEach((s) => s.rows.forEach((r) => { if (typeof r[f] === 'number') all.push({ id: s.id, pattern: r.pattern, ms: r[f] }); }));
      const ms = all.map((a) => a.ms);
      const worst = all.reduce((m, a) => (!m || a.ms > m.ms ? a : m), null);
      result[f] = Object.assign(stat(ms), { worstAt: worst, over: all.filter((a) => a.ms >= limit) });
    }
    if (browser) await browser.close();
    save();
    console.log(JSON.stringify(result, null, 1));
    return;
  }

  // Made-up songs from the slowest block, and twice the song with most blocks.
  const base = list[slow.song].song;
  if (flag('profile')) {
    if (mode !== 'chromium') throw new Error('--profile runs in the page: add --chromium');
    const song85 = repeatBlock(base, slow.pattern, 85);
    result.profile = [];
    for (const pi of String(val('blocks', '42')).split(',').map(Number)) result.profile.push(await profileEdit(page, song85, pi, Number(val('interval', '200'))));
    await browser.close();
    save();
    console.log(JSON.stringify(result, null, 1));
    return;
  }
  const most = out.reduce((m, e) => (e.song.patterns.length > m.song.patterns.length ? e : m), out[0]);
  const made = [['pt3 (85 blocks of the slowest)', repeatBlock(base, slow.pattern, 85)], ['order (255 blocks of the slowest)', repeatBlock(base, slow.pattern, 255)]];
  const doubled = JSON.parse(JSON.stringify(most.song));
  const n0 = doubled.patterns.length;
  const more = JSON.parse(JSON.stringify(most.song.patterns));
  doubled.patterns = doubled.patterns.concat(more);
  doubled.positions = (most.song.positions || []).concat((most.song.positions || []).map((p) => p + n0));
  made.push(['double (' + most.id + ' x 2: ' + doubled.patterns.length + ' blocks) [A]', doubled]);
  for (const m of made) {
    const [label, song] = m;
    const rows = await run(song);
    m[2] = stat(rows.map((r) => r.write)).median;
    const o = summarise(label, [{ id: label, rows }], ['write', 'edit']);
    o.wholeSongWriteMs = +sumOf(rows, 'write').toFixed(2);
    result.cases.push(o);
  }

  if (mode === 'chromium' && !flag('made')) {
    // The redraw: every block of every guard song, then the 85-block song.
    const redraw = [];
    for (const e of out) {
      const rows = await page.evaluate(([s, r]) => window.__t.timeRedraw(s, r), [e.song, Math.min(REPS, 3)]);
      // The page's edit holds the plan and write as well: the redraw alone is what is left of it.
      const own = new Map(guard[redraw.length].rows.map((g) => [g.pattern, g.write]));
      redraw.push({ id: e.id, rows: rows.filter((r) => r.shown).map((r) => Object.assign(r, { write: own.get(r.pattern), syncDraw: r.sync - own.get(r.pattern), frameDraw: r.toFrame - own.get(r.pattern) })) });
    }
    result.cases.push(summarise('guard redraw', redraw, ['sync', 'toFrame', 'syncDraw', 'frameDraw']));
    result.redrawPerBlock = redraw.map((r) => ({ id: r.id, rows: r.rows }));
    save();
    // The 85 blocks are copies of one block: the redraw is timed on five of them.
    const rows85 = await page.evaluate(([s, r, o]) => window.__t.timeRedraw(s, r, o), [made[0][1], 3, [0, 21, 42, 63, 84]]);
    const w85 = made[0][2];
    const r85 = rows85.filter((r) => r.shown).map((r) => Object.assign(r, { syncDraw: r.sync - w85, frameDraw: r.toFrame - w85 }));
    result.cases.push(summarise('pt3 redraw', [{ id: 'pt3', rows: r85 }], ['sync', 'toFrame', 'syncDraw', 'frameDraw']));
  }
  if (browser) await browser.close();
  save();
  console.log(JSON.stringify(result, null, 1));
}

main().catch((e) => { console.error(e); process.exit(1); });
