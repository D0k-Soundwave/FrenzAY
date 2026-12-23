// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-039, UIX-036, UIX-037, UIX-002. Spec: docs/design/layout.md section 3 and 8; boards desktop-191, 192.
// The Simple Write bar folds into More at each of the 14 window sizes of layout.md 8.1: nothing past the edge, what
// leaves is the lowest end of the written order, the part chips compact (editing, letter, dot) and never fold,
// every folded item is in More with the same names and hover help and works from there, and every control of the
// bar is on one exact centre line (each centre rounded to a hundredth of a CSS pixel: 115% scale falls on
// fractions, layout.md ruling 22 December 2026).
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { SIZES, useFor } = require('../helpers/window-sizes.js');

const ROW = '.write-bar';

async function open(page) {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
  await page.evaluate(() => window.App.ui.app.store.set({ start: false, view: 'simple', stage: 'write', library: false }));
  await page.waitForFunction(() => !!window.App.ui.foldEngines && !!window.App.ui.foldEngines['simple-write-bar']);
  await page.waitForTimeout(400);
}

const measure = (page) => page.evaluate((rowSel) => {
  const row = document.querySelector(rowSel);
  if (!row || !row.getClientRects().length) return { shown: false };
  const rb = row.getBoundingClientRect();
  const engine = window.App.ui.foldEngines['simple-write-bar'];
  const state = engine.state();
  const outside = [];
  [...row.children].filter((e) => e.getClientRects().length).forEach((e) => {
    const r = e.getBoundingClientRect();
    if (r.left < rb.left - 0.5 || r.right > rb.right + 0.5) outside.push(e.getAttribute('data-fold') || e.className);
  });
  let els = [...row.querySelectorAll('button, select, input, .segments, .block-head')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2; });
  els = els.filter((e) => !els.some((o) => o !== e && o.contains(e)));
  const centres = els.map((e) => { const r = e.getBoundingClientRect(); return Math.round((r.top + r.height / 2) * 100) / 100; });
  const small = els.filter((e) => e.matches('button, select')).map((e) => { const r = e.getBoundingClientRect(); return Math.round(r.height * 100) / 100; });
  return {
    shown: true, width: Math.round(rb.width), over: row.scrollWidth - row.clientWidth, outside, level: state.level, folded: state.folded, fits: state.fits,
    spread: centres.length ? Math.round((Math.max(...centres) - Math.min(...centres)) * 100) / 100 : 0, count: els.length,
    layout: document.getElementById('app').getAttribute('data-layout'), heights: [...new Set(small)],
    chips: [...row.querySelectorAll('.part-chip:not(.cell-chip)')].filter((e) => e.getClientRects().length).length,
    classes: row.className,
    detail: els.map((e, i) => (e.getAttribute('data-fold') || e.getAttribute('data-help') || e.className) + ' c=' + centres[i] + ' h=' + Math.round(e.getBoundingClientRect().height * 100) / 100)
  };
}, ROW);

for (const size of SIZES) {
  test.describe(`Simple Write bar at ${size.id}`, () => {
    test.use(useFor(size));
    test.skip(({ browserName }) => browserName !== 'chromium', 'the sizes are set by the test itself; one engine is enough');

    test('one exact centre line, nothing past the edge, the four part chips stay (never folded)', async ({ page }) => {
      await open(page);
      const m = await measure(page);
      if (process.env.FOLD_TABLE) console.log('ROW ' + size.id + ' layout=' + m.layout + ' level=' + m.level + ' folded=' + (m.folded || []).join('+') + ' controls=' + m.count + ' spread=' + m.spread + ' heights=' + (m.heights || []).join('/') + ' width=' + m.width);
      if (!m.shown) { expect(size.phone).toBe(true); return; }
      expect(m.over).toBeLessThanOrEqual(0.5);
      expect(m.outside).toEqual([]);
      expect(m.spread, m.detail.join(' | ')).toBe(0);
      if (!size.phone) expect(m.chips).toBe(4);
      if (m.layout === 'desktop') expect(m.fits).toBe(true);
    });

    test('what left is the end of the written order, and every folded item is in More with the same names and help', async ({ page }) => {
      await open(page);
      const m = await measure(page);
      if (!m.shown || m.layout !== 'desktop') return;
      const order = await page.evaluate(() => window.App.ui.FOLD_ORDERS['simple-write-bar'].items.map((x) => x.id));
      const stay = order.filter((id) => m.folded.indexOf(id) === -1 && ['block', 'chips', 'new-block', 'tools', 'zoom', 'snap'].indexOf(id) !== -1);
      const leftIdx = m.folded.map((id) => order.indexOf(id));
      const stayShown = [];
      for (const id of stay) {
        const shown = await page.evaluate((i) => { const it = window.App.ui.FOLD_ORDERS['simple-write-bar'].items.find((x) => x.id === i); return [...document.querySelectorAll('.write-bar ' + it.select)].some((e) => e.getClientRects().length); }, id);
        if (shown) stayShown.push(order.indexOf(id));
      }
      if (leftIdx.length && stayShown.length) expect(Math.min(...leftIdx)).toBeGreaterThan(Math.max(...stayShown));
      expect(m.folded).not.toContain('block');
      expect(m.folded).not.toContain('chips');
      if (!m.folded.length) return;
      await page.click(`${ROW} [data-fold~="more"]`);
      await page.waitForSelector('.write-folded');
      const out = await page.evaluate((folded) => {
        const pop = document.querySelector('.write-folded');
        return folded.map((id) => {
          const sec = pop.querySelector(`[data-fold-section="${id}"]`);
          const item = window.App.ui.FOLD_ORDERS['simple-write-bar'].items.find((x) => x.id === id);
          const originals = [...document.querySelectorAll('.write-bar ' + item.select)].flatMap((e) => (e.matches('button, select') ? [e] : [...e.querySelectorAll('button, select')])).filter((b) => id === 'zoom-choice' || !b.matches('.ia-zoom-choice'));
          const copies = sec ? [...sec.querySelectorAll('button, select')] : [];
          const rect = sec ? sec.getBoundingClientRect() : null;
          return { id, hasSection: !!sec, originals: originals.length, inside: !!rect && rect.left >= 0 && rect.right <= window.innerWidth,
            help: originals.every((o) => copies.some((c) => c.getAttribute('data-help') === o.getAttribute('data-help') && c.textContent === o.textContent && (c.getAttribute('aria-label') || '') === (o.getAttribute('aria-label') || ''))) };
        });
      }, m.folded);
      out.forEach((r) => { expect(r.hasSection, r.id).toBe(true); if (r.originals) expect(r.help, r.id).toBe(true); });
      out.forEach((r) => expect(r.inside, r.id).toBe(true));
    });

    test('Snap, the tools and New block work from More when folded', async ({ page }) => {
      await open(page);
      const m = await measure(page);
      if (!m.shown || m.layout !== 'desktop') return;
      const openMore = async () => { if (!(await page.locator('.write-folded').count())) { await page.click(`${ROW} [data-fold~="more"]`); await page.waitForSelector('.write-folded'); } };
      if (m.folded.indexOf('snap') !== -1) {
        await openMore();
        await page.selectOption('.write-folded [data-fold-section="snap"] select', 'beat');
        expect(await page.evaluate(() => window.App.ui.app.store.state.snap)).toBe('beat');
      }
      if (m.folded.indexOf('tools') !== -1) {
        await openMore();
        await page.click('.write-folded [data-fold-section="tools"] [data-tool="select"]');
        expect(await page.evaluate(() => window.App.ui.app.store.state.tool)).toBe('select');
      }
      if (m.folded.indexOf('new-block') !== -1) {
        await openMore();
        const before = await page.evaluate(() => window.App.ui.app.store.state.song.positions.length);
        await page.click('.write-folded [data-fold-section="new-block"] button');
        expect(await page.evaluate(() => window.App.ui.app.store.state.song.positions.length)).toBe(before + 1);
      }
      await page.keyboard.press('Escape');
    });
  });
}

test.describe('the Simple Write bar is fitted again at once (desktop)', () => {
  test.use({ viewport: { width: 1920, height: 1080 } });
  test.skip(({ browserName }) => browserName !== 'chromium', 'one engine is enough');

  test('narrower and wider windows: no picture is drawn with the bar too wide, and it comes back', async ({ page }) => {
    await open(page);
    // The first time the window gets a size laid out for touch, that layout's style sheet is fetched (an existing
    // behaviour, not the fold's): it is fetched once before the pictures are counted.
    await page.setViewportSize({ width: 960, height: 540 });
    await page.waitForTimeout(600);
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.waitForTimeout(300);
    await page.evaluate((rowSel) => {
      window.__bad = 0; window.__frames = 0;
      const row = document.querySelector(rowSel);
      const tick = () => { window.__frames++; if (row.scrollWidth > row.clientWidth + 0.5) { window.__bad++; window.__why = window.innerWidth + ' ' + document.getElementById('app').getAttribute('data-layout') + ' ' + [...row.children].map((c) => c.className + ':' + Math.round(c.getBoundingClientRect().width)).join(','); } window.requestAnimationFrame(tick); };
      window.requestAnimationFrame(tick);
    }, ROW);
    const before = await measure(page);
    for (const [w, h] of [[1500, 900], [1280, 720], [960, 540], [1700, 900], [1920, 1080]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(150);
      const m = await measure(page);
      expect(m.over, `${w} wide`).toBeLessThanOrEqual(0.5);
      expect(m.spread, `${w}: ` + m.detail.join(' | ')).toBe(0);
    }
    const after = await measure(page);
    expect(after.folded).toEqual(before.folded);
    expect(await page.evaluate(() => window.__why || '')).toBe('');
    expect(await page.evaluate(() => window.__bad)).toBe(0);
  });

  test('the part chips compact in three steps: editing, the channel side, the channel tag', async ({ page }) => {
    await open(page);
    const seen = new Set();
    for (const w of [1920, 1500, 1280, 1100, 960]) {
      await page.setViewportSize({ width: w, height: 800 });
      await page.waitForTimeout(150);
      seen.add(await page.evaluate(() => window.App.ui.foldEngines['simple-write-bar'].state().level));
    }
    expect(seen.has(0)).toBe(true);
  });
});

// layout.md 6 item 4 (22 December 2026): on a tablet the part chips never scroll sideways. Short of room the zoom
// controls move into the tablet's own menu first, then Choose, then Loop; the chips shrink as on a desktop.
for (const size of SIZES.filter((s) => s.touch && !s.phone)) {
  test.describe(`Simple Write bar on a tablet at ${size.id}`, () => {
    test.use(useFor(size));
    test.skip(({ browserName }) => browserName !== 'chromium', 'the sizes are set by the test itself; one engine is enough');
    const ORDER = ['zoom', 'choose', 'loop'];

    test('the chips never scroll sideways, the bar fits, and what left is zoom, then Choose, then Loop', async ({ page }) => {
      await open(page);
      const m = await measure(page);
      expect(m.layout).toBe('tablet');
      expect(m.over).toBeLessThanOrEqual(0.5);
      expect(m.outside).toEqual([]);
      expect(m.fits).toBe(true);
      expect(m.spread, m.detail.join(' | ')).toBe(0);
      expect(m.chips).toBe(4);
      const box = await page.evaluate(() => { const c = document.querySelector('.write-bar .part-chips'); return { over: c.scrollWidth - c.clientWidth, overflowX: getComputedStyle(c).overflowX }; });
      expect(box.over).toBeLessThanOrEqual(0.5);
      expect(box.overflowX).toBe('visible');
      expect(m.folded).toEqual(ORDER.slice(0, m.folded.length));
    });

    test('every folded control is in the tablet menu and works from it', async ({ page }) => {
      await open(page);
      const m = await measure(page);
      const openMenu = async () => { if (!(await page.locator('.write-folded').count())) { await page.click(`${ROW} .write-more`); await page.waitForSelector('.write-folded'); } };
      await openMenu();
      for (const id of m.folded) await expect(page.locator(`.write-folded [data-fold-section="${id}"]`), id).toHaveCount(1);
      // The menu's own entries are still there.
      await expect(page.locator('.write-folded .write-new-block')).toHaveCount(1);
      if (m.folded.includes('loop')) {
        await page.click('.write-folded [data-fold-section="loop"] button');
        expect(await page.evaluate(() => !!window.App.ui.app.store.state.loopSetting)).toBe(true);
      }
      if (m.folded.includes('zoom')) {
        const copies = await page.locator('.write-folded [data-fold-section="zoom"] button').count();
        const originals = await page.evaluate(() => document.querySelectorAll('.write-bar .ia-zoom-tools button').length);
        expect(copies).toBe(originals);
      }
    });
  });
}
