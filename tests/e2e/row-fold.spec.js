// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-039, UIX-036, UIX-037, UIX-002. Spec: docs/design/layout.md section 3 and 8.
// The further rows of the written orders (src/ui/fold-orders.js) fold into More at each of the 14 window sizes: the
// Simple Song heading, Arrange's head, the Notation bar, the Tab bar and the Sound stage's "Start from" chips. At
// every size nothing is past the row's edge, every folded item is in More with the same name and hover help, and a
// choice pressed there acts on the real one. The rows that need no folding (the export tiles, the Share link
// buttons, the menu bar) are measured the same way: nothing past the edge at any of the 14 sizes.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { startInPro } = require('../helpers/start-in-pro.js');
const { SIZES, useFor } = require('../helpers/window-sizes.js');

const FOLDED = [
  { name: 'simple-song-head', row: '.song-head', patch: { view: 'simple' }, simple: 'song' },
  { name: 'pro-arrange-head', row: '.lanes-head', patch: { view: 'pro', stage: 'arrange' } },
  { name: 'pro-notation-bar', row: '.notation-bar:not(.tab-bar)', patch: { view: 'pro', stage: 'write', displayMode: 'notation' } },
  { name: 'pro-tab-bar', row: '.notation-bar.tab-bar', patch: { view: 'pro', stage: 'write', displayMode: 'tab' } },
  { name: 'pro-sound-chips', row: '.studio-chips', patch: { view: 'pro', stage: 'sound' } },
];
const PLAIN = [
  { name: 'export-tiles', row: '.export-files', patch: { view: 'pro', stage: 'export' } },
  { name: 'share-link-actions', row: '.share-link-actions', patch: { view: 'simple' }, simple: 'share' },
  { name: 'menu-bar', row: '.menubar', patch: { view: 'pro', stage: 'write' } },
  { name: 'menu-bar-simple', row: '.menubar', patch: { view: 'simple' } },
];

async function open(page, r) {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
  await page.evaluate((p) => window.App.ui.app.store.set(Object.assign({ start: false, library: false }, p)), r.patch);
  if (r.simple) await page.evaluate((n) => { const a = window.App.ui.app; a.store.set(window.App.ui.simpleModel.stagePress(a.store.state, n)); }, r.simple);
  await page.waitForTimeout(700);
}

// What the row holds now, from the page's own boxes.
const measure = (page, r) => page.evaluate(([sel, name]) => {
  const rows = [...document.querySelectorAll(sel)].filter((e) => e.getClientRects().length);
  if (!rows.length) return { shown: false };
  const engine = window.App.ui.foldEngines[name];
  const state = engine ? engine.state() : { level: 0, folded: [], fits: true };
  const out = rows.map((row) => {
    const rb = row.getBoundingClientRect();
    const outside = [];
    [...row.children].filter((e) => e.getClientRects().length).forEach((e) => {
      const r = e.getBoundingClientRect();
      if (r.left < rb.left - 0.5 || r.right > rb.right + 0.5) outside.push(e.getAttribute('data-fold') || e.className);
    });
    // The controls on the row share one centre line (each centre to a hundredth of a CSS pixel: a 115% scale falls on fractions).
    let els = [...row.querySelectorAll('button, select, input[type=text], .segments')].filter((e) => { const q = e.getBoundingClientRect(); return q.width > 2 && q.height > 2 && !e.closest('.fold-gone'); });
    els = els.filter((e) => !els.some((o) => o !== e && o.contains(e)));
    const centres = els.map((e) => { const q = e.getBoundingClientRect(); return Math.round((q.top + q.height / 2) * 100) / 100; });
    return { detail: els.map((e, i) => (e.getAttribute('data-fold') || e.getAttribute('data-help') || e.className) + ' c=' + centres[i]).join(' | '), over: row.scrollWidth - row.clientWidth, outside, spread: centres.length ? Math.round((Math.max(...centres) - Math.min(...centres)) * 100) / 100 : 0, wrapped: row.getBoundingClientRect().height > 0 && getComputedStyle(row).flexWrap === 'wrap' };
  });
  return { shown: true, rows: out, folded: state.folded, fits: state.fits, level: state.level };
}, [r.row, r.name]);

for (const size of SIZES) {
  for (const r of FOLDED.concat(PLAIN)) {
    const folds = FOLDED.indexOf(r) !== -1;
    test.describe(`${r.name} at ${size.id}`, () => {
      test.use(useFor(size));
      test.skip(({ browserName }) => browserName !== 'chromium', 'the sizes are set by the test itself; one engine is enough');
      if (r.patch.view === 'pro') startInPro(test);

      test('nothing past the edge', async ({ page }) => {
        await open(page, r);
        const m = await measure(page, r);
        if (!m.shown) return;           // a row the layout does not show at this size (a phone has its own screens)
        m.rows.forEach((x) => { expect(x.over).toBeLessThanOrEqual(0.5); expect(x.outside).toEqual([]); });
        if (folds) m.rows.forEach((x) => expect(x.spread, x.detail).toBeLessThanOrEqual(0.01));
        if (folds) expect(m.fits).toBe(true);
      });

      if (!folds) return;
      test('every folded item is in More with the same names and hover help, and a choice there acts on the real one', async ({ page }) => {
        await open(page, r);
        const m = await measure(page, r);
        if (!m.shown || !m.folded.length) return;
        await page.locator(`${r.row} [data-fold~="more"]:visible`).first().click();
        await page.waitForSelector('.fold-menu');
        const res = await page.evaluate(([name, sel]) => {
          const menu = document.querySelector('.fold-menu');
          const row = [...document.querySelectorAll(sel)].find((e) => e.getClientRects().length);
          const order = window.App.ui.FOLD_ORDERS[name].items;
          const state = window.App.ui.foldEngines[name].state();
          const missing = [];
          state.folded.forEach((id) => {
            const item = order.find((x) => x.id === id);
            row.querySelectorAll(item.select).forEach((el) => {
              const keys = [el, ...el.querySelectorAll('button, input, select, label')];
              keys.forEach((k) => {
                if (k.disabled || k.classList.contains('ia-zoom-choice')) return;   // a choice that cannot act is not listed (UIX-037)
                const help = k.getAttribute('data-help');
                const text = k.children.length ? '' : (k.textContent || '').trim();
                if (!help && !text) return;
                const found = [...menu.querySelectorAll('*')].some((c) => (help && c.getAttribute('data-help') === help) || (!help && text && (c.textContent || '').trim() === text));
                if (!found) missing.push(id + ':' + (help || text));
              });
            });
          });
          return { missing, count: menu.querySelectorAll('.fold-section > *').length, folded: state.folded };
        }, [r.name, r.row]);
        expect(res.missing).toEqual([]);
        expect(res.count).toBeGreaterThan(0);
        // A button pressed in More presses the real one (its own handler runs).
        const acted = await page.evaluate(async ([name, sel]) => {
          const menu = document.querySelector('.fold-menu');
          const row = [...document.querySelectorAll(sel)].find((e) => e.getClientRects().length);
          const order = window.App.ui.FOLD_ORDERS[name].items;
          const state = window.App.ui.foldEngines[name].state();
          for (const id of state.folded) {
            const item = order.find((x) => x.id === id);
            for (const el of row.querySelectorAll(item.select)) {
              if (el.tagName !== 'BUTTON' || !el.getAttribute('data-help')) continue;
              const copy = [...menu.querySelectorAll('button')].find((c) => c.getAttribute('data-help') === el.getAttribute('data-help'));
              if (!copy) continue;
              let hit = 0;
              el.addEventListener('click', () => { hit++; });
              copy.click();
              return { id, hit };
            }
          }
          return null;
        }, [r.name, r.row]);
        if (acted) expect(acted.hit).toBe(1);
      });
    });
  }
}
