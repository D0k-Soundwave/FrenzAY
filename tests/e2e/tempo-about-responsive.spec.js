// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-020, UIX-016 (help text BO, 7 December 2026). Where a song's tempo cannot be played exactly on its machine the
// Tempo boxes, Simple and Pro, say "About {n} bpm" and the hover help names the tempo played; both follow the song
// live (its tempo, its machine); a tempo that plays exactly says "{n} bpm" and keeps its own help.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { pressInBar } = require('../helpers/fold-reach.js');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
  await page.reload();
  await page.evaluate(() => window.App.ui.app.ready);
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

// Blocks of 7 rows allow runs of 1 or 7 speeds only: 130 bpm cannot be played within 0.25% there, and 125 cannot
// on the Pentagon but can on the 128K (found by search in tests/unit/ui/tempo-about.test.js's way).
const setSong = (page, o) => page.evaluate((x) => {
  const st = window.App.ui.app.store;
  const s = window.App.core.createSong({ rows: x.rows, speed: 6 });
  if (x.bpm) s.bpm = x.bpm;
  if (x.machine) s.target.machine = x.machine;
  st.setSong(s);
  st.set({ start: false, view: x.view, stage: 'write', position: 0, row: 0 });
}, o);
const readout = (page, view) => page.locator(view === 'pro' ? '#app .readout.tempo' : '#app .readout.simple-tempo').first();

for (const view of ['simple', 'pro']) {
  test(view + ': the tempo reads "About 130 bpm" where it cannot play exactly, with the help for it', async ({ page }) => {
    await setSong(page, { rows: 7, bpm: 130, view });
    const box = readout(page, view);
    await expect(box.locator('.readout-value')).toHaveText('About 130 bpm');
    await expect(box).toHaveAttribute('data-help', 'transport.tempo-about');
    const values = JSON.parse(await box.getAttribute('data-help-values'));
    expect(values.n).toBe('130');
    expect(Number(values.exact)).toBeGreaterThan(130.2);
    expect(Number(values.exact)).toBeLessThan(132.5);
    const mouse = await page.evaluate(() => window.matchMedia('(hover: hover)').matches);
    if (mouse) {
      // The card's words are checked here, at the shortest hover wait Settings allows (1 s); the wait itself is help.spec.js's.
      await page.evaluate(() => window.App.ui.app.store.set({ hoverWait: 1 }));
      await box.hover();
      const card = page.getByRole('tooltip');
      await expect(card).toBeVisible({ timeout: 2000 });
      await expect(card).toContainText('About 130 bpm');
      await expect(card).toContainText('This machine cannot play 130 bpm exactly. It plays at ' + values.exact + ' bpm, the closest it can.');
    }
  });

  test(view + ': an exact tempo reads "{n} bpm" with its own help, and the words follow the song live', async ({ page }) => {
    await setSong(page, { rows: 7, bpm: 125, view });
    const box = readout(page, view);
    await expect(box.locator('.readout-value')).toHaveText('125 bpm');
    await expect(box).toHaveAttribute('data-help', view === 'pro' ? 'transport.tempo' : 'simple.tempo');
    expect(await box.getAttribute('data-help-values')).toBe(null);
    // Live: the song's tempo changes under the box, and so do its words and its help.
    const tempo = (bpm) => page.evaluate((v) => { const st = window.App.ui.app.store; const s = JSON.parse(JSON.stringify(st.state.song)); s.bpm = v; st.setSong(s); }, bpm);
    await tempo(130);
    await expect(box.locator('.readout-value')).toHaveText('About 130 bpm');
    await expect(box).toHaveAttribute('data-help', 'transport.tempo-about');
    await tempo(125);
    await expect(box.locator('.readout-value')).toHaveText('125 bpm');
    await expect(box).toHaveAttribute('data-help', view === 'pro' ? 'transport.tempo' : 'simple.tempo');
    // Its machine too: a tempo that is exact on the 128K and about on the Pentagon, or the other way, changes its words
    // when the machine does.
    const bpm = await page.evaluate(() => {
      const core = window.App.core;
      const make = (m, v) => { const s = core.createSong({ rows: 7, speed: 6 }); s.bpm = v; s.target.machine = m; return s; };
      for (let v = 60; v <= 240; v++) if (core.tempoPlayed(make('ZX128', v), v).about !== core.tempoPlayed(make('PENTAGON', v), v).about) return v;
      return 0;
    });
    expect(bpm).toBeGreaterThan(0);
    const onMachine = (machine) => page.evaluate(([m, v]) => {
      const st = window.App.ui.app.store; const s = JSON.parse(JSON.stringify(st.state.song)); s.bpm = v; s.target.machine = m; st.setSong(s);
      return window.App.core.tempoPlayed(st.state.song, v).about;
    }, [machine, bpm]);
    for (const machine of ['ZX128', 'PENTAGON', 'ZX128']) {
      const about = await onMachine(machine);
      await expect(box.locator('.readout-value')).toHaveText(about ? 'About ' + bpm + ' bpm' : bpm + ' bpm');
    }
  });
}

test('the Tempo box in Simple shows the same words', async ({ page }) => {
  test.skip(await page.evaluate(() => document.getElementById('app').dataset.layout === 'phone'), 'on a phone the Tempo box opens from More');
  await setSong(page, { rows: 7, bpm: 130, view: 'simple' });
  await pressInBar(page, '.simple-tempo');
  await expect(page.locator('#app .tempo-value')).toHaveText('About 130 bpm');
});
