// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-042, FMT-016, PLT-016. A .xay the app wrote opens again through the same route as a project file
// (a file dropped on the window is brought in as File, Open brings it in: one reader), and shows the same
// song as the project file does (foundation.md 2.3). Every shipped example and the demo song, written for
// each machine in the page, dropped, and compared to the song the project file gives, field by field.
/* global DataTransfer, DragEvent, File */
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { holdToolCancel } = require('../helpers/file-chooser.js');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.addInitScript(() => { window.showOpenFilePicker = undefined; window.showSaveFilePicker = undefined; });
  await holdToolCancel(page);
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

test('every shipped song, saved as .xay for each machine and dropped, is the same song as the project file gives', async ({ page }) => {
  test.setTimeout(240000);
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  const result = await page.evaluate(async () => {
    const App = window.App;
    await App.load('start');
    await App.load('figures');
    const store = App.ui.app.store;
    const songs = [['demo', App.presets.songs.demo]].concat(App.presets.songs.examples.map((s) => [s.id, s]));
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const bad = [];
    let n = 0;
    for (const [id, def] of songs) {
      for (const machine of ['ZX128', 'PENTAGON']) {
        const song = App.ui.startModel.buildSong(def);
        const want = JSON.stringify(App.core.readProject(App.core.writeProject(song).bytes).song);
        const x = App.formats.writeXay(song, { target: machine });
        if (!x.ok) { bad.push(id + ' ' + machine + ': ' + x.error); continue; }
        store.set({ notice: '' });
        const dt = new DataTransfer();
        dt.items.add(new File([x.bytes], 'song.xay'));
        const fire = (type) => document.body.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt }));
        fire('dragenter'); fire('dragover'); fire('drop');
        let got = null;
        for (let i = 0; i < 100; i++) {
          await wait(50);
          got = JSON.stringify(App.core.readProject(App.core.writeProject(store.state.song).bytes).song);
          if (got === want) break;
        }
        n++;
        if (got !== want) bad.push(id + ' ' + machine);
      }
    }
    return { n, bad };
  });
  expect(result.bad).toEqual([]);
  expect(result.n).toBeGreaterThan(10);
});
