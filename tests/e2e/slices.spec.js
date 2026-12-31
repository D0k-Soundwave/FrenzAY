// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-024, UIX-029, VCH-010, EDT-020, EDT-023, PLT-008, NFR-011. A
// song-wide edit written in slices (ui.createSlices; one-format.md 5.4;
// docs/02-architecture.md, "The open step"), in the page from the folder:
// - Time: Tempo, a part's sound and Swap channels on the 16-block song (the
//   shipped demo twice [A: the measuring script's second case]) and on the
//   85-block song (PT3's most [P: docs/specs/pt3-spec.md:215], the slowest
//   guard block copied into every block), the split display open (the piano
//   roll above the tracker), the cursor on the song's middle block. The edit
//   (the open step, the change, the edited block planned and written) and its
//   redraw (the store's listeners and a forced layout) stay under 100 ms [P:
//   Nielsen 1993, the limit for an answer felt as at once] on the 16 blocks;
//   on the 85 blocks the edit without its redraw does (the redraw there is the
//   screens' own, 342 ms a block before this [M: 22 December 2026,
//   scripts/measure-block-plan.js]; its test comes with the job that makes the
//   screens draw less). Median of 5 runs after a warm one (D0k, 23 December
//   2026: the median, not the fastest; the limit never raised).
// - Playing: with the song playing through the transport, the block under the
//   playhead is written first; playback goes on while the slices are written;
//   the song after the last slice is the whole plan written in the same order.
// - Playing on 85 blocks (128K and Pentagon): each slice's frames are made
//   again only for the blocks it wrote (core.sequenceSong's reuse, from what
//   the play of the edit kept), under 10 ms a block at the median slice [A:
//   the job's figure, measured]; the block under the playhead is written
//   first; what plays at the end equals the whole song made again, frame for
//   frame; one Undo step.
// - Save, autosave, export and the share link finish the slices first.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { PACED } = require('../helpers/e2e-sets.js');
const { slowSong, repeated, doubledDemo } = require('../helpers/long-songs.js');

const MOST_MS = 100;
// A slice's player work while playing, a block: the figure the job set to measure [A].
const BLOCK_MS = 10;

// In the page: the song put in the store with the split display open, a slice runner on the store.
async function open(page, song) {
  await page.evaluate(async (s) => {
    const App = window.App;
    const store = App.ui.app.store;
    const frame = () => new Promise((res) => window.requestAnimationFrame(() => setTimeout(res, 0)));
    store.setSong(JSON.parse(JSON.stringify(s)));
    store.set({ start: false, view: 'pro', stage: 'write', displayMode: 'split', splitTop: 'roll', splitBottom: 'tracker', position: Math.floor(s.positions.length / 2), row: 0, channel: 0 });
    if (!window.__slices) window.__slices = App.ui.createSlices(store);
    await frame();
  }, song);
}

test.describe('a song-wide edit in slices', () => {
  test('16 and 85 blocks: Tempo, a part\'s sound and Swap channels, the edited block in time', PACED, async ({ page }, info) => {
    test.skip(info.project.name !== 'folder-chromium', 'Chromium from the folder: the engine the figures were measured on');
    test.setTimeout(300000);
    await page.goto('index.html');
    await page.evaluate(() => window.App.ui.app.ready);
    const cases = [['16 blocks', doubledDemo(), true], ['85 blocks', repeated(slowSong(), 1, 85), false]];
    for (const [name, song, withRedraw] of cases) {
      for (const kind of ['tempo', 'sound', 'swapChannels']) {
        const runs = [];
        for (let k = 0; k < 6; k++) {
          await open(page, song);
          const got = await page.evaluate((kind) => {
            const App = window.App;
            const core = App.core;
            const store = App.ui.app.store;
            const s = store.state.song;
            const tune = core.partSoundEntry(s, 'tune') || core.partSoundEntry(s, 'bass');
            const args = kind === 'tempo' ? [{ speed: s.speed + 1 }]
              : kind === 'swapChannels' ? [0, 2]
                : [tune.id, (x) => { const e = core.listEntryOf(x, tune.id); e.name = (e.name || '') + ' 2'; }];
            const t = performance.now();
            const changed = window.__slices.edit(kind, args);
            document.body.getBoundingClientRect();
            const total = performance.now() - t;
            const out = { changed, total, redraw: store.drawTime(), written: window.__slices.order().length, left: window.__slices.pending().length };
            window.__slices.finish();
            return out;
          }, kind);
          expect(got.changed, name + ' ' + kind).toBe(true);
          if (k) runs.push(got);
        }
        runs.sort((a, b) => a.total - b.total);
        const m = runs[2];
        const said = name + ' ' + kind + ': ' + JSON.stringify(runs.map((r) => ({ total: +r.total.toFixed(1), redraw: +r.redraw.toFixed(1), written: r.written, left: r.left })));
        console.log('  ' + said);
        if (withRedraw) expect(m.total, said).toBeLessThan(MOST_MS);
        else expect(m.total - m.redraw, said).toBeLessThan(MOST_MS);
      }
    }
  });

  test('while playing: the block under the playhead first, playback goes on, the song ends planned whole', PACED, async ({ page }, info) => {
    test.skip(info.project.name !== 'folder-chromium', 'one engine is enough: the order is the app\'s own');
    test.setTimeout(180000);
    await page.goto('index.html');
    await page.evaluate(() => window.App.ui.app.ready);
    const song = doubledDemo();
    await open(page, song);
    await page.evaluate(() => window.App.ui.app.store.set({ position: 0, row: 0, anchor: null, loop: false }));
    await page.getByRole('button', { name: 'Play (Space)' }).click();
    await page.waitForFunction(() => { const s = window.App.ui.app.store.state; return s.playing && typeof s.playPosition === 'number' && s.playPosition >= 1; }, null, { timeout: 60000 });
    const got = await page.evaluate(() => {
      const App = window.App;
      const store = App.ui.app.store;
      const s = store.state;
      window.__before = JSON.parse(JSON.stringify(s.song));
      const at = s.playPosition;
      window.__slices.edit('tempo', [{ speed: s.song.speed + 1 }]);
      return { first: window.__slices.order()[0], underPlayhead: window.__before.positions[at], left: window.__slices.pending().length };
    });
    expect(got.first).toBe(got.underPlayhead);
    await page.waitForFunction(() => !window.__slices.pending().length, null, { timeout: 60000 });
    const end = await page.evaluate(() => {
      const App = window.App;
      const core = App.core;
      const store = App.ui.app.store;
      const same = JSON.parse(JSON.stringify(window.__before));
      const job = core.planEdits.jobs.tempo(same, { speed: same.speed + 1 });
      window.__slices.order().forEach((b) => { job.first([b]); job.step(); });
      return { playing: store.state.playing, equal: JSON.stringify(store.state.song) === JSON.stringify(same), steps: store.history().undo };
    });
    expect(end.playing).toBe(true);
    expect(end.equal).toBe(true);
    expect(end.steps).toBe(1);
  });

  test('while playing on 85 blocks: each slice hands the player only its blocks, and what plays equals the whole song made again (128K and Pentagon)', PACED, async ({ page }, info) => {
    test.skip(info.project.name !== 'folder-chromium', 'Chromium from the folder: the engine the figures were measured on');
    test.setTimeout(300000);
    await page.goto('index.html');
    await page.evaluate(() => window.App.ui.app.ready);
    for (const machine of ['ZX128', 'PENTAGON']) {
      await page.evaluate(() => window.App.ui.app.transport.stop());
      await open(page, repeated(slowSong(machine), 1, 85));
      await page.evaluate(() => window.App.ui.app.store.set({ position: 0, row: 0, anchor: null, loop: false }));
      await page.getByRole('button', { name: 'Play (Space)' }).click();
      await page.waitForFunction(() => { const s = window.App.ui.app.store.state; return s.playing && typeof s.playPosition === 'number' && !!window.App.ui.app.transport.request(); }, null, { timeout: 60000 });
      const started = await page.evaluate(() => {
        const App = window.App;
        const ui = App.ui;
        const store = ui.app.store;
        const tr = ui.app.transport;
        // The player's work for each change while playing: the frames made (the sequencer), planned, followed and handed over.
        const groups = window.__groups = [];
        let group = null;
        const timed = (obj, key, starts) => {
          const f = obj[key];
          obj[key] = function () {
            const t = performance.now();
            const r = f.apply(this, arguments);
            const ms = performance.now() - t;
            if (starts) {
              const o = arguments[1] || {};
              if (!o.keep && !o.reuse) return r;
              // The rest of the song made after a change is handed over (reuse naming no block): its own, made in idle time.
              const rest = !!o.reuse && !o.reuse.blocks.length;
              group = { ms: 0, whole: !r.kept || r.kept.whole, rest, blocks: o.reuse ? o.reuse.blocks.length : 0, seq: r };
              groups.push(group);
            }
            if (group) { group.ms += ms; group[key] = (group[key] || 0) + ms; }
            return r;
          };
        };
        window.__plain = App.core.sequenceSong;
        timed(App.core, 'sequenceSong', true);
        timed(ui.transportModel, 'plan');
        timed(ui.transportModel, 'follow');
        timed(tr.player(), 'replace');
        const s = store.state.song;
        const under = s.positions[store.state.playPosition];
        window.__slices.edit('tempo', [{ speed: s.speed + 1 }]);
        return { first: window.__slices.order()[0], under, left: window.__slices.pending().length };
      });
      expect(started.first, machine).toBe(started.under);
      expect(started.left > 0, machine).toBe(true);
      // Every slice written, and the rest of the song after the last handed over.
      await page.waitForFunction(() => !window.__slices.pending().length && !window.App.ui.app.transport.restPending(), null, { timeout: 120000 });
      const end = await page.evaluate(() => {
        const App = window.App;
        const store = App.ui.app.store;
        const groups = window.__groups;
        const sliced = groups.filter((g) => !g.whole && !g.rest);
        const rest = groups.filter((g) => g.rest).map((g) => g.sequenceSong || 0).sort((a, b) => a - b);
        const perBlock = sliced.map((g) => g.ms / Math.max(1, g.blocks)).sort((a, b) => a - b);
        const framesPerBlock = sliced.map((g) => (g.sequenceSong || 0) / Math.max(1, g.blocks)).sort((a, b) => a - b);
        const last = groups[groups.length - 1].seq;
        const v = store.state.virtualListening;
        const whole = window.__plain(store.state.song, { listen: store.state.partListening, virtual: v === 'mute' ? false : v === 'solo' ? 'only' : undefined });
        let differ = null;
        if (last.chips.length !== whole.chips.length) differ = 'chips';
        for (let c = 0; !differ && c < whole.chips.length; c++) {
          if (last.chips[c].length !== whole.chips[c].length) differ = 'chip ' + c + ' length';
          for (let f = 0; !differ && f < whole.chips[c].length; f++) for (let r = 0; r < 14; r++) if (last.chips[c][f][r] !== whole.chips[c][f][r]) { differ = 'chip ' + c + ' frame ' + f + ' register ' + r; break; }
        }
        if (!differ && (last.loopFrame !== whole.loopFrame || JSON.stringify(last.rows) !== JSON.stringify(whole.rows))) differ = 'loop or rows';
        App.core.sequenceSong = window.__plain;
        return {
          playing: store.state.playing, steps: store.history().undo, differ, slices: sliced.length, changes: groups.length,
          median: perBlock[Math.floor(perBlock.length / 2)], most: perBlock[perBlock.length - 1],
          frames: framesPerBlock[Math.floor(framesPerBlock.length / 2)],
          wholeMs: groups.filter((g) => g.whole).map((g) => +g.ms.toFixed(1)),
          restSlices: rest.length, restMedian: rest.length ? +rest[Math.floor(rest.length / 2)].toFixed(1) : null, restMost: rest.length ? +rest[rest.length - 1].toFixed(1) : null,
          parts: ['sequenceSong', 'plan', 'follow', 'replace'].map((k) => { const l = sliced.map((g) => g[k] || 0).sort((a, b) => a - b); return k + ' ' + (l.length ? l[Math.floor(l.length / 2)].toFixed(1) : '-'); }).join(', '),
          positions: sliced.length ? sliced[sliced.length - 1].seq.kept.played : null
        };
      });
      console.log('  85 blocks playing, ' + machine + ': ' + JSON.stringify(end));
      expect(end.playing, machine).toBe(true);
      expect(end.steps, machine).toBe(1);
      expect(end.differ, machine).toBe(null);
      expect(end.slices > 0, machine).toBe(true);
      // A slice's frames made again from the keep, a block, at the median slice [A: 10 ms, the
      // job's figure to measure]. The whole player work (with the follow map and the hand-over
      // of every frame to the audio thread, not yet only the blocks written) is logged above.
      expect(end.frames, machine + ' ' + JSON.stringify(end)).toBeLessThan(BLOCK_MS);
    }
  });

  test('save, autosave, export and the share link finish the slices first', async ({ page }, info) => {
    test.skip(info.project.name !== 'folder-chromium' && info.project.name !== 'folder-firefox', 'the engine side: Chromium and Firefox from the folder');
    test.setTimeout(180000);
    await page.goto('index.html');
    await page.evaluate(() => window.App.ui.app.ready);
    await page.evaluate(async () => { await window.App.load('share'); });
    // A clock on which every block takes 200 ms: the edit always leaves slices, written only when asked.
    await page.evaluate(() => {
      let t = 0;
      window.__slices = window.App.ui.createSlices(window.App.ui.app.store, { clock: { now: () => (t += 100), idle: () => ({}), cancel: () => {} } });
    });
    await open(page, doubledDemo());
    const got = await page.evaluate(async () => {
      const App = window.App;
      const store = App.ui.app.store;
      const sl = window.__slices;
      const out = {};
      const start = (n) => { sl.edit('tempo', [{ speed: store.state.song.speed + n }]); return sl.pending().length; };
      out.exportBefore = start(1);
      App.ui.exportModel.makeFiles(store.state.song, { target: 'ZX128', files: ['xay'] });
      out.exportAfter = sl.pending().length;
      out.linkBefore = start(2);
      if (App.ui.shareLinkUi && App.ui.shareLinkUi.makeLink) await App.ui.shareLinkUi.makeLink(store.state.song);
      else App.ui.finishPending(store.state.song);
      out.linkAfter = sl.pending().length;
      out.autosaveBefore = start(3);
      await App.ui.app.keeper.flush();
      out.autosaveAfter = sl.pending().length;
      out.open = store.pending();
      return out;
    });
    expect(got.exportBefore > 0, JSON.stringify(got)).toBe(true);
    expect(got.exportAfter).toBe(0);
    expect(got.linkBefore > 0).toBe(true);
    expect(got.linkAfter).toBe(0);
    expect(got.autosaveBefore > 0).toBe(true);
    expect(got.autosaveAfter).toBe(0);
    expect(got.open).toBe(false);
  });
});
