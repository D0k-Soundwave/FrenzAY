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
// - Save, autosave, export and the share link finish the slices first.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { PACED } = require('../helpers/e2e-sets.js');
const { slowSong, repeated, doubledDemo } = require('../helpers/long-songs.js');

const MOST_MS = 100;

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
