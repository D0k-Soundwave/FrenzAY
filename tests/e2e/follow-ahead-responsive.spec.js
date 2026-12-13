// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-028, UIX-015. The tracker following the song shows the rows ahead, as the rolls do: when the playing row
// leaves the page the page turns with the row a quarter of the way down, not row by row at the bottom edge with
// nothing ahead of it to read. Walked row by row at every size by setting the playing row as the transport does.
'use strict';
const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page }) => {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
  await page.evaluate(() => window.App.ui.app.store.set({ start: false }));
});

test('the tracker shows rows ahead of the playing row each time its page turns', async ({ page }) => {
  await page.evaluate(async () => {
    const App = window.App, s = App.ui.app.store;
    s.setSong(App.core.createSong({ rows: 128, speed: 6 }));
    await App.load('pro');
    s.set({ view: 'pro', stage: 'write', proLayout: 'standard', displayMode: 'tracker', follow: true, position: 0, row: 0 });
  });
  await expect(page.locator('.tracker-row').first()).toBeVisible();
  const turns = await page.evaluate(async () => {
    const s = window.App.ui.app.store;
    const find = () => [...document.querySelectorAll('.tracker')].find((e) => e.getBoundingClientRect().height > 0);
    // The box that scrolls the rows: the grid or the nearest ancestor that scrolls.
    const box = (() => { for (let n = find(); n; n = n.parentElement) { if (n.scrollHeight > n.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(n).overflowY)) return n; } return null; })();
    if (!box) return { error: 'no scrolling box' };
    const out = [];
    let was = box.scrollTop;
    s.set({ playing: true, playPosition: 0, playRow: 0 });
    for (let r = 0; r < 128; r++) {
      s.set({ playRow: r });
      await new Promise((go) => requestAnimationFrame(go));
      const row = document.querySelector('.tracker-row.playing');
      if (!row) { out.push({ r, missing: true }); continue; }
      const b = box.getBoundingClientRect(), x = row.getBoundingClientRect();
      if (box.scrollTop !== was && r > 0) out.push({ r, ahead: (b.bottom - x.bottom) / x.height, inside: x.top >= b.top - 1 && x.bottom <= b.bottom + 1 });
      was = box.scrollTop;
    }
    s.set({ playing: false, playRow: null, playPosition: null });
    return { turns: out };
  });
  expect(turns.error).toBeUndefined();
  expect(turns.turns.length).toBeGreaterThan(0);
  turns.turns.forEach((t) => {
    expect(t.missing, 'row ' + t.r).toBeUndefined();
    expect(t.inside, 'row ' + t.r + ' in sight').toBe(true);
    // Three rows ahead, or what is left of the pattern.
    expect(t.ahead, 'row ' + t.r + ': rows ahead in sight').toBeGreaterThanOrEqual(Math.min(3, 127 - t.r));
  });
});
