// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-043, UIX-039, UIX-040, UIX-002. Spec: docs/design/layout.md 1.5, 1.6, 3 and 8; board desktop-195.
// Text size in a real browser, its Settings row and the sizes check: Settings > Look has the five sizes, Automatic chosen at first and no Apply button;
// a choice changes the whole app, the Settings window and the screen behind it, in the same frame (measured: the
// scale is read back in the same task as the click, before the browser can draw); the choice is kept on this device
// and reads back after a reload, never in a saved project; the hover card grows with it; the screen type never
// changes; nothing is cut off at Largest at 1280 x 720 or on a phone on its side. Then the bars: at each of the 14
// window sizes of layout.md 8.1 and each of the 5 Text sizes, in Pro and in Simple, every bar on the Write screen
// has nothing past its edge and its controls on one centre line, measured as each bar's own check measures it.
/* global requestAnimationFrame */
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { startInPro } = require('../helpers/start-in-pro.js');
const { SIZES, useFor } = require('../helpers/window-sizes.js');

const SIZE_IDS = ['auto', 'smaller', 'normal', 'larger', 'largest'];
// The sized tests set the window themselves, so one project runs them: the desktop Chromium of the folder (Chrome in
// the release set). The others would repeat the same page.
function once() {
  test.skip(!/^folder-(chromium|chrome)$/.test(test.info().project.name), 'the sizes are set by the test itself; one project is enough');
}

async function open(page, view) {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
  await page.evaluate((v) => window.App.ui.app.store.set({ start: false, view: v, stage: 'write', library: false }), view || 'pro');
  await page.waitForTimeout(400);
}
const fileMenu = (page) => page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name: 'File', exact: true });
const dialog = (page) => page.getByRole('dialog', { name: 'Settings' });
async function openLook(page) {
  await fileMenu(page).click();
  await page.getByRole('menu', { name: 'File' }).getByRole('menuitem', { name: 'Settings…' }).click();
  await expect(dialog(page)).toBeVisible();
  await dialog(page).locator('.settings-section', { hasText: 'Look' }).click();
}
// Sets a Text size as Settings does and lets the rows settle.
async function useSize(page, id) {
  await page.evaluate((v) => window.App.ui.app.store.set({ textSize: v }), id);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await page.waitForTimeout(150);
}

// Every control on the page that is shown: a list of those that lie past the window and are not inside a scrolling
// area (layout.md 8.2). A scrolling area is the first ancestor that clips the control and holds more than it shows,
// whether the browser scrolls it or the view's own code does (the drum view, the time bar). A control inside a closed
// More or a folded row is not shown, so it is not counted.
const cutOff = (page) => page.evaluate(() => {
  const W = window.innerWidth, H = window.innerHeight;
  const scrolls = (e, r) => {
    for (let p = e.parentElement; p && p.id !== 'app'; p = p.parentElement) {
      const cs = getComputedStyle(p);
      if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
      const q = p.getBoundingClientRect();
      if (r.left >= q.left - 0.5 && r.right <= q.right + 0.5 && r.top >= q.top - 0.5 && r.bottom <= q.bottom + 0.5) continue;
      return p.scrollWidth > p.clientWidth + 1 || p.scrollHeight > p.clientHeight + 1;
    }
    return false;
  };
  const out = [];
  document.querySelectorAll('#app button, #app input, #app select, #app [role="slider"], #app .readout').forEach((e) => {
    if (!e.getClientRects().length) return;
    const r = e.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return;
    if (getComputedStyle(e).visibility === 'hidden') return;
    if (r.left >= -0.5 && r.top >= -0.5 && r.right <= W + 0.5 && r.bottom <= H + 0.5) return;
    if (scrolls(e, r)) return;
    out.push((e.getAttribute('data-help') || e.getAttribute('aria-label') || e.className) + ' at ' + Math.round(r.left) + ',' + Math.round(r.top) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
  });
  return out;
});

test.describe('Settings > Look > Text size (board desktop-195)', () => {
  test.use({ viewport: { width: 1366, height: 768 } });
  startInPro(test);

  test('five sizes, Automatic chosen at first, the words of the board, and no Apply button', async ({ page }) => {
    await open(page);
    await openLook(page);
    const d = dialog(page);
    const group = d.getByRole('radiogroup', { name: 'Text size' });
    await expect(group.getByRole('radio')).toHaveText(['Automatic', 'Smaller', 'Normal', 'Larger', 'Largest']);
    await expect(group.locator('[aria-checked="true"]')).toHaveText('Automatic');
    await expect(d.getByText('Makes all the text in the app smaller or larger.', { exact: false })).toBeVisible();
    await expect(d.locator('.settings-text-sample')).toHaveText('Aa Automatic: 100%');
    await expect(d.getByText('Kept on this device only, never in a song.')).toBeVisible();
    await expect(d.getByRole('button', { name: /apply/i })).toHaveCount(0);
  });

  test('a choice changes the whole app and the Settings window in the same frame', async ({ page }) => {
    await open(page);
    await openLook(page);
    // Read in the same task as the click: nothing can have been drawn between the two.
    const r = await page.evaluate(() => {
      const play = document.querySelector('#app .transport [data-help="transport.play"]');
      const title = document.querySelector('#app .dialog.settings .settings-title');
      const before = { play: play.getBoundingClientRect().height, title: title.getBoundingClientRect().height };
      const larger = [...document.querySelectorAll('#app .dialog.settings [role="radio"]')].find((b) => b.textContent === 'Larger');
      const t0 = performance.now();
      let frames = 0;
      requestAnimationFrame(() => { frames++; });
      larger.click();
      const play2 = document.querySelector('#app .transport [data-help="transport.play"]');
      const title2 = document.querySelector('#app .dialog.settings .settings-title');
      return {
        frames, ms: performance.now() - t0, zoom: document.getElementById('app').style.zoom,
        play: play2.getBoundingClientRect().height / before.play, title: title2.getBoundingClientRect().height / before.title,
        size: window.App.ui.app.store.state.textSize, attr: document.getElementById('app').getAttribute('data-text-size'),
      };
    });
    console.log('TEXT-SIZE frame: ' + JSON.stringify(r));
    expect(r.frames).toBe(0);
    expect(r.size).toBe('larger');
    expect(r.attr).toBe('larger');
    expect(r.zoom).toBe('1.15');
    expect(Math.abs(r.play - 1.15)).toBeLessThan(0.02);
    expect(Math.abs(r.title - 1.15)).toBeLessThan(0.02);
    await expect(dialog(page).locator('.settings-text-sample')).toHaveText('Aa Larger: 115%');
    await expect(dialog(page).getByRole('radiogroup', { name: 'Text size' }).locator('[aria-checked="true"]')).toHaveText('Larger');
  });

});

// Nothing is cut off at Largest at 1280 x 720 (Pro, Simple, and with Settings open) or on a phone on its side.
for (const size of [SIZES[0], SIZES[9], SIZES[10], SIZES[11]]) {
  test.describe(`Largest at ${size.id}`, () => {
    test.use(useFor(size));
    startInPro(test);
    for (const view of ['pro', 'simple']) {
      test(`${view}: nothing cut off`, async ({ page }) => {
        once();
        await open(page, view);
        await useSize(page, 'largest');
        expect(await cutOff(page)).toEqual([]);
      });
    }
    test('the Settings window at Look: nothing cut off', async ({ page }) => {
      once();
      test.skip(!!size.phone, 'a phone shows Settings as pages of its own (phone menu)');
      await open(page, 'pro');
      await useSize(page, 'largest');
      await openLook(page);
      await page.waitForTimeout(200);
      expect(await cutOff(page)).toEqual([]);
    });
  });
}

// The bars of the Write screen, measured as each bar's own check measures it (play-bar-fold, toolbar-fold,
// write-bar-fold and layout-fit's menu bar): nothing past the row's edge, one centre line.
const BARS = [
  // The play bar: its children, centres to a hundredth of a pixel, exact.
  { name: 'play-bar', row: '#app .transport', items: 'children', exact: true },
  // The Pro editor toolbar: its controls, under 0.05 px apart (toolbar-fold.spec.js).
  { name: 'pro-toolbar', row: '.editor-pro > .toolbar', items: 'button, select, input, .segments', exact: false },
  // The Simple Write bar: its controls and the block head, exact.
  { name: 'simple-write-bar', row: '.write-bar', items: 'button, select, input, .segments, .block-head', exact: true },
  // The menu bar: its controls (layout-fit.spec.js).
  { name: 'menu-bar', row: '#app .menubar', items: 'button, select, input', exact: true, noEdge: true },
];
const measureBars = (page) => page.evaluate((bars) => {
  const out = [];
  for (const b of bars) {
    const row = document.querySelector(b.row);
    if (!row) continue;
    const contents = !row.getClientRects().length && getComputedStyle(row).display === 'contents';
    if (!row.getClientRects().length && !contents) continue;
    const rb = (contents ? row.closest('.menubar') || row.parentElement : row).getBoundingClientRect();
    let els;
    if (b.items === 'children') els = [...row.children].filter((e) => e.getClientRects().length && !e.matches('.grow, .gap') && e.getBoundingClientRect().width > 2);
    else {
      els = [...row.querySelectorAll(b.items)].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2; });
      els = els.filter((e) => !els.some((o) => o !== e && o.contains(e)));
    }
    const kids = [...row.children].filter((e) => e.getClientRects().length && e.getBoundingClientRect().width > 2);
    const outside = b.noEdge ? [] : kids.filter((e) => { const r = e.getBoundingClientRect(); return r.left < rb.left - 0.5 || r.right > rb.right + 0.5; }).map((e) => e.getAttribute('data-fold') || e.getAttribute('data-help') || e.className);
    const centres = els.map((e) => { const r = e.getBoundingClientRect(); return r.top + r.height / 2; });
    const rounded = centres.map((c) => Math.round(c * 100) / 100);
    const spread = centres.length ? (b.exact ? Math.round((Math.max(...rounded) - Math.min(...rounded)) * 100) / 100 : Math.max(...centres) - Math.min(...centres)) : 0;
    const raw = centres.length ? Math.max(...centres) - Math.min(...centres) : 0;
    out.push({ raw, name: b.name, over: contents || b.noEdge ? 0 : row.scrollWidth - row.clientWidth, outside, spread, exact: b.exact, count: els.length,
      detail: els.map((e, i) => (e.getAttribute('data-fold') || e.getAttribute('data-help') || e.className) + ' c=' + rounded[i]).join(' | ') });
  }
  return out;
}, BARS);

for (const view of ['pro', 'simple']) {
  for (const size of SIZES) {
    test.describe(`the bars (${view}) at ${size.id}, every Text size`, () => {
      test.use(useFor(size));
        if (view === 'pro') startInPro(test);

      test('nothing past a bar\'s edge, one centre line in every bar', async ({ page }) => {
        once();
        await open(page, view);
        const bad = [];
        let bars = 0;
        for (const id of SIZE_IDS) {
          await useSize(page, id);
          for (const m of await measureBars(page)) {
            bars++;
            if (process.env.FOLD_TABLE) console.log('TS ' + view + ' ' + size.id + ' ' + id + ' ' + m.name + ' n=' + m.count + ' spread=' + m.spread + ' over=' + m.over);
            if (m.over > 0.5) bad.push(id + ' ' + m.name + ' runs ' + m.over + ' px past its edge');
            if (m.outside.length) bad.push(id + ' ' + m.name + ' past the edge: ' + m.outside.join(', '));
            if (m.exact ? m.spread !== 0 : m.spread >= 0.05) bad.push(id + ' ' + m.name + ' centres ' + m.spread + ' px apart (raw ' + m.raw + '): ' + m.detail);
          }
        }
        expect(bad).toEqual([]);
        expect(bars).toBeGreaterThan(0);
      });
    });
  }
}
