// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-028, UIX-015. The tracker following the song shows the rows ahead, as the rolls do: when the playing row
// leaves the page the page turns with the row a quarter of the way down, not row by row at the bottom edge with
// nothing ahead of it to read. Walked row by row at every size by setting the playing row as the transport does.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');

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
      await new Promise((go) => window.requestAnimationFrame(go));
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

// The playing line in the drum boxes and over the chord row, at every size: the store's playing row is what the
// transport sets as each frame is heard, so setting it walks the line as playing would (UIX-015, UIX-028).
async function simple(page, part) {
  await page.evaluate((p) => {
    const s = window.App.ui.app.store;
    const song = window.App.core.createSong({ rows: 48 });
    song.speed = 6; song.rowsPerBeat = 2;
    song.patterns[0].parts = { drums: [{ row: 0, drum: 'kick' }, { row: 4, drum: 'snare' }], tune: [{ row: 0, length: 2, note: 72 }] };
    song.patterns[0].chords = [{ bar: 0, root: 0, quality: 'major' }, { bar: 2, root: 9, quality: 'minor' }];
    s.setSong(song);
    s.set({ view: 'simple', stage: 'write', part: p, tool: 'select', chordBar: 0, chordHalf: 0 });
  }, part);
}

test('the drum boxes mark the step playing, and the mark moves with the song', async ({ page }) => {
  await simple(page, 'drums');
  await expect(page.locator('.drum-box[data-drum="kick"][data-step="5"]')).toBeAttached();
  for (const step of [2, 5, 9]) {
    await page.evaluate((r) => window.App.ui.app.store.set({ playing: true, playPosition: 0, playRow: r }), step);
    await expect(page.locator('.drum-box.playing').first()).toHaveAttribute('data-step', String(step));
  }
  await page.evaluate(() => window.App.ui.app.store.set({ playing: false, playRow: null, playPosition: null }));
  await expect(page.locator('.drum-box.playing')).toHaveCount(0);
});

test('the chord row shows its line at the place playing, and it moves on', async ({ page }) => {
  await simple(page, 'tune');
  const head = page.locator('.chord-playhead');
  const hasRow = await page.locator('.chord-view').first().isVisible().catch(() => false);
  test.skip(!hasRow, 'no chord row at this size (a phone shows none)');
  await page.evaluate(() => window.App.ui.app.store.set({ playing: true, playPosition: 0, playRow: 1 }));
  await expect(head).toBeVisible();
  const a = (await head.boundingBox()).x;
  await page.evaluate(() => window.App.ui.app.store.set({ playRow: 5 }));
  await expect.poll(async () => (await head.boundingBox()).x).toBeGreaterThan(a);
  await page.evaluate(() => window.App.ui.app.store.set({ playing: false, playRow: null, playPosition: null }));
});
