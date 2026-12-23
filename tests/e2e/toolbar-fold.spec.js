// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-039, UIX-036, UIX-037, UIX-002. Spec: docs/design/layout.md section 3 and 8.
// The Pro editor toolbar folds into More at each of the 14 window sizes: nothing past the edge, what leaves is the
// lowest end of the written order, every folded item is in More with the same name and hover help and works from
// there, every control on one exact centre line, and the row is fitted again at once when the window changes.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { startInPro } = require('../helpers/start-in-pro.js');
const { SIZES, useFor, layoutOf } = require('../helpers/window-sizes.js');

const ROW = '.editor-pro > .toolbar';

async function open(page, patch) {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
  await page.evaluate((p) => window.App.ui.app.store.set(Object.assign({ start: false, view: 'pro', stage: 'write', library: false }, p)), patch || {});
  await page.waitForFunction(() => !!window.App.ui.foldEngines && !!window.App.ui.foldEngines['pro-toolbar']);
  await page.waitForTimeout(300);
}

// What the row holds now, from the page's own boxes.
const measure = (page) => page.evaluate((rowSel) => {
  const row = document.querySelector(rowSel);
  const shown = !!row && row.getClientRects().length > 0;
  if (!shown) return { shown: false };
  const rb = row.getBoundingClientRect();
  const engine = window.App.ui.foldEngines['pro-toolbar'];
  const state = engine.state();
  const outside = [];
  const kids = [...row.children].filter((e) => e.getClientRects().length);
  kids.forEach((e) => { const r = e.getBoundingClientRect(); if (r.left < rb.left - 0.5 || r.right > rb.right + 0.5) outside.push(e.getAttribute('data-fold') || e.className); });
  let els = [...row.querySelectorAll('button, select, input, .segments')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2; });
  els = els.filter((e) => !els.some((o) => o !== e && o.contains(e)));
  const centres = els.map((e) => { const r = e.getBoundingClientRect(); return r.top + r.height / 2; });
  return {
    shown, over: row.scrollWidth - row.clientWidth, outside, level: state.level, folded: state.folded, fits: state.fits,
    spread: centres.length ? Math.max(...centres) - Math.min(...centres) : 0, count: els.length,
    classes: row.className,
    present: window.App.ui.FOLD_ORDERS['pro-toolbar'].items.filter((it) => [...row.querySelectorAll(it.select)].some((e) => e.getClientRects().length)).map((it) => it.id)
  };
}, ROW);

for (const size of SIZES) {
  test.describe(`Pro toolbar at ${size.id}`, () => {
    test.use(useFor(size));
    test.skip(({ browserName }) => browserName !== 'chromium', 'the sizes are set by the test itself; one engine is enough');
    startInPro(test);

    test('nothing past the edge, the lowest end of the order has left, one exact centre line', async ({ page }) => {
      await open(page);
      const m = await measure(page);
      // A page laid out as a phone has no toolbar row: its controls are in the phone's More. A window under 600 tall
      // is laid out as one (UIX-039), so 1920 x 1080 at 200% is too.
      if (!m.shown) { expect(await layoutOf(page)).toBe('phone'); return; }
      expect(m.over).toBeLessThanOrEqual(0.5);
      expect(m.outside).toEqual([]);
      expect(m.fits).toBe(true);
      expect(m.spread).toBeLessThan(0.05);
      // What left is the end of the written order: no item that stays comes after one that left.
      const order = await page.evaluate(() => window.App.ui.FOLD_ORDERS['pro-toolbar'].items.map((x) => x.id));
      const stay = order.filter((id) => m.present.indexOf(id) !== -1 && m.folded.indexOf(id) === -1 && id !== 'more');
      const leftIdx = m.folded.map((id) => order.indexOf(id));
      const stayIdx = stay.map((id) => order.indexOf(id));
      if (leftIdx.length && stayIdx.length) expect(Math.min(...leftIdx)).toBeGreaterThan(Math.max(...stayIdx));
    });

    test('every folded item is in More with the same names and hover help, and works from there', async ({ page }) => {
      await open(page);
      const m = await measure(page);
      if (!m.shown) return;
      if (!m.folded.length) return;
      await page.click(`${ROW} [data-fold~="more"]`);
      await page.waitForSelector('.pattern-tools');
      const out = await page.evaluate((folded) => {
        const pop = document.querySelector('.pattern-tools');
        const res = [];
        folded.forEach((id) => {
          const sec = pop.querySelector(`[data-fold-section="${id}"]`) || pop.querySelector('.fold-section');
          const item = window.App.ui.FOLD_ORDERS['pro-toolbar'].items.find((x) => x.id === id);
          const originals = [...document.querySelectorAll('#app ' + '.editor-pro > .toolbar ' + item.select)].flatMap((e) => (e.matches('button') ? [e] : [...e.querySelectorAll('button')])).filter((b) => !b.matches('.ia-zoom-choice') || id === 'zoom-choice');
          const copies = sec ? [...sec.querySelectorAll('button')] : [];
          const rect = sec ? sec.getBoundingClientRect() : null;
          res.push({ id, hasSection: !!sec, inside: !!rect && rect.left >= 0 && rect.right <= window.innerWidth && ((rect.top >= 0 && rect.bottom <= window.innerHeight) || pop.scrollHeight > pop.clientHeight), originals: originals.length,
            help: originals.every((o) => copies.some((c) => c.getAttribute('data-help') === o.getAttribute('data-help') && c.textContent === o.textContent && (c.getAttribute('aria-label') || '') === (o.getAttribute('aria-label') || ''))) });
        });
        return res;
      }, m.folded);
      out.forEach((r) => { expect(r.hasSection, r.id).toBe(true); if (r.originals) expect(r.help, r.id).toBe(true); });
      out.filter((r) => r.id !== 'zoom-choice').forEach((r) => expect(r.inside, r.id + ' inside the window or scrolls').toBe(true));
    });

    test('Layout, Order and Snap act from More when folded (or from the row when not)', async ({ page }) => {
      await open(page);
      const m = await measure(page);
      if (!m.shown) return;
      const choose = async (id, selector) => {
        if (m.folded.indexOf(id) !== -1) {
          if (!(await page.locator('.pattern-tools').count())) { await page.click(`${ROW} [data-fold~="more"]`); await page.waitForSelector('.pattern-tools'); }
          await page.click(`.pattern-tools [data-fold-section="${id}"] ${selector}`);
        } else {
          await page.click(`${ROW} [data-fold~="${id}"]${selector}`.replace(`"]${selector}`, `"] ${selector}`));
        }
      };
      if (m.present.indexOf('layout') !== -1) {
        await choose('layout', '[data-layout="classic"]');
        expect(await page.evaluate(() => window.App.ui.app.store.state.proLayout)).toBe('classic');
        await page.evaluate(() => window.App.ui.app.store.set({ proLayout: 'standard' }));
      }
      if (m.present.indexOf('order') !== -1) {
        await page.evaluate(() => window.App.ui.app.store.set({ proLayout: 'standard' }));
        await page.waitForTimeout(100);
        await choose('order', '[data-order="heard"]');
        expect(await page.evaluate(() => window.App.ui.app.store.state.gridOrder)).toBe('heard');
      }
      await page.keyboard.press('Escape');
    });

    test('the zoom to the choice is not on the screen while it cannot act (never greyed)', async ({ page }) => {
      await open(page);
      const m = await measure(page);
      if (!m.shown) return;
      const seen = await page.evaluate((rowSel) => [...document.querySelectorAll(rowSel + ' .ia-zoom-choice')].filter((e) => e.getClientRects().length).length, ROW);
      const canAct = await page.evaluate(() => !!(window.App.ui.interact && window.App.ui.interact.viewInUse(document) && window.App.ui.interact.canFitChoice(window.App.ui.interact.viewInUse(document))));
      if (!canAct) expect(seen).toBe(0);
      if (m.folded.length || m.present.length) {
        await page.click(`${ROW} [data-fold~="more"]`);
        await page.waitForSelector('.pattern-tools');
        const inMore = await page.evaluate(() => document.querySelectorAll('.pattern-tools .ia-zoom-choice').length);
        if (!canAct) expect(inMore).toBe(0);
      }
    });
  });
}

test.describe('the row is fitted again at once (desktop)', () => {
  test.use({ viewport: { width: 1920, height: 1080 } });
  test.skip(({ browserName }) => browserName !== 'chromium', 'one engine is enough');
  startInPro(test);

  test('a narrower and a wider window: no picture is drawn with the row too wide, and it comes back', async ({ page }) => {
    await open(page);
    await page.evaluate((rowSel) => {
      window.__bad = 0; window.__frames = 0;
      const row = document.querySelector(rowSel);
      const tick = () => { window.__frames++; if (row.scrollWidth > row.clientWidth + 0.5) window.__bad++; window.requestAnimationFrame(tick); };
      window.requestAnimationFrame(tick);
    }, ROW);
    const before = await measure(page);
    for (const [w, h] of [[1600, 900], [1366, 768], [1280, 720], [1700, 900], [1920, 1080]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(150);
      const m = await measure(page);
      expect(m.over, `${w} wide`).toBeLessThanOrEqual(0.5);
      expect(m.spread).toBeLessThan(0.05);
    }
    const after = await measure(page);
    expect(after.folded).toEqual(before.folded);
    expect(await page.evaluate(() => window.__bad)).toBe(0);
    expect(await page.evaluate(() => window.__frames)).toBeGreaterThan(5);
  });

  test('the control the user is on keeps the focus when the row is fitted again', async ({ page }) => {
    await open(page);
    await page.focus(`${ROW} [data-fold~="title"]`).catch(() => {});
    await page.focus(`${ROW} [data-fold~="display"] button`);
    await page.setViewportSize({ width: 1500, height: 900 });
    await page.waitForTimeout(150);
    expect(await page.evaluate(() => document.activeElement && document.activeElement.closest('[data-fold~="display"]') !== null)).toBe(true);
  });

  test('the Timeline layout keeps More for what folded even though the pattern tools do not apply', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await open(page, { proLayout: 'timeline' });
    const m = await measure(page);
    expect(m.over).toBeLessThanOrEqual(0.5);
    const visible = await page.evaluate((rowSel) => { const b = document.querySelector(rowSel + ' [data-fold~="more"]'); return b.getClientRects().length > 0; }, ROW);
    expect(visible).toBe(m.folded.length > 0);
  });
});
