// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-043, UIX-037, UIX-039, UIX-040, UIX-002. Spec: docs/design/layout.md 1.5, 1.6, 3 and 8; board desktop-195.
// Text size in a real browser, its Settings row and the sizes check. Settings > Look has the sizes, Automatic chosen
// at first and no Apply button; a choice changes the whole app, the Settings window and the screen behind it, in the
// same frame (measured: the scale is read back in the same task as the click, before the browser can draw). Only
// what fits is offered (rulings of 22 December 2026): each screen offers only the sizes at which every bar fits by
// its fold rules; Automatic never draws a size that does not fit; a stored choice that does not fit here is drawn at
// the largest that does, and the stored choice is kept. Then the check: at each of the 14 window sizes of layout.md
// 8.1 and each of the 5 Text sizes, in Pro and in Simple, every bar on the Write screen has nothing past its edge and
// its controls on one centre line (exact at Normal; at the browser's 1/64 px grid under a zoom), and no control lies
// past the window; nothing is cut off at Largest at 1280 x 720, on a tablet or on a phone on its side; Simple's play
// bar never takes a second line (Made for folds into its More first).
/* global requestAnimationFrame */
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { startInPro } = require('../helpers/start-in-pro.js');
const { SIZES, useFor } = require('../helpers/window-sizes.js');
const { measureBars, barFaults, cutOff } = require('../helpers/bar-measure.js');

const SIZE_IDS = ['auto', 'smaller', 'normal', 'larger', 'largest'];
const FACTOR = { smaller: 0.9, normal: 1, larger: 1.15, largest: 1.3 };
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
// What the app says fits here: the sizes offered and the scale drawn now.
const fitNow = (page) => page.evaluate(() => {
  const f = window.App.ui.app.frame.textFit();
  return { offered: window.App.ui.textSizesOffered(f.fitMax), fitMax: f.fitMax, scale: f.scale, stored: window.App.ui.app.store.state.textSize,
    drawn: Number(document.getElementById('app').getAttribute('data-scale')) };
});

test.describe('Settings > Look > Text size (board desktop-195)', () => {
  test.use({ viewport: { width: 1920, height: 1080 } });
  startInPro(test);

  test('the sizes that fit, Automatic chosen at first, the words of the board, and no Apply button', async ({ page }) => {
    await open(page);
    await openLook(page);
    const d = dialog(page);
    const group = d.getByRole('radiogroup', { name: 'Text size' });
    // 1920 x 1080 holds every size (measured below at each of the 14 window sizes).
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

// A stored size that does not fit on this screen: drawn at the largest that does, the stored choice kept, and
// Settings shows only the sizes that fit, the one drawn chosen. A phone on its side.
test.describe('a size that does not fit falls back (a phone on its side)', () => {
  test.use(useFor(SIZES[9]));
  startInPro(test);
  test('Largest stored: drawn smaller, still stored; the Look page offers only what fits, never greyed', async ({ page }) => {
    once();
    await open(page, 'pro');
    await useSize(page, 'largest');
    const f = await fitNow(page);
    console.log('TEXT-SIZE phone fit: ' + JSON.stringify(f));
    expect(f.stored).toBe('largest');
    expect(f.drawn).toBeLessThan(1.3);
    expect(f.drawn).toBe(f.scale);
    expect(f.offered).not.toContain('largest');
    expect(f.offered.slice(0, 3)).toEqual(['auto', 'smaller', 'normal']);
    expect(await cutOff(page)).toEqual([]);
    // Back on a window that holds it, the stored choice is drawn again.
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.waitForTimeout(300);
    expect((await fitNow(page)).drawn).toBe(1.3);
  });
});

// Simple's play bar never takes a second line: Made for folds into the bar's More first (layout.md 3), reachable
// there with its name and hover help.
test.describe('Simple\'s play bar at Larger at 1280 x 720', () => {
  test.use(useFor(SIZES[0]));
  test('Made for folds into the bar\'s More, which lists it with its name; one line', async ({ page }) => {
    once();
    await open(page, 'simple');
    await useSize(page, 'larger');
    const st = await page.evaluate(() => window.App.ui.foldEngines['play-bar'].state());
    expect(st.folded).toEqual(['made-for']);
    expect(st.fits).toBe(true);
    const more = page.locator('#app .transport .play-more');
    await expect(more).toBeVisible();
    await expect(page.locator('#app .transport .simple-made-for')).toBeHidden();
    await more.click();
    const menu = page.getByRole('menu', { name: 'More' });
    await expect(menu).toBeVisible();
    await expect(menu.locator('[data-help="simple.made-for"]')).toContainText('Made for');
    const bars = await measureBars(page);
    expect(bars.filter((m) => m.name === 'play-bar').flatMap((m) => barFaults(m, 'larger'))).toEqual([]);
  });
});

// Nothing is cut off at Largest at 1280 x 720 (Pro, Simple, and with Settings open), on the tablet, or on a phone on
// its side: Largest where it fits, else the largest size that does.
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

// The check: every Text size at every window size, Pro and Simple. A size offered is drawn as chosen; a size not
// offered is drawn smaller, its choice kept; either way every bar fits, on one line, and nothing is past the window.
for (const view of ['pro', 'simple']) {
  for (const size of SIZES) {
    test.describe(`the bars (${view}) at ${size.id}, every Text size`, () => {
      test.use(useFor(size));
      if (view === 'pro') startInPro(test);

      test('only what fits is drawn; nothing past a bar\'s edge or the window; one centre line in every bar', async ({ page }) => {
        once();
        await open(page, view);
        const bad = [];
        let bars = 0;
        const offered = (await fitNow(page)).offered;
        expect(offered.slice(0, 3)).toEqual(['auto', 'smaller', 'normal']);
        for (const id of SIZE_IDS) {
          await useSize(page, id);
          const f = await fitNow(page);
          if (f.stored !== id) bad.push(id + ': the stored choice changed to ' + f.stored);
          if (id !== 'auto') {
            if (offered.indexOf(id) !== -1 && f.drawn !== FACTOR[id]) bad.push(id + ' is offered but drawn at ' + f.drawn);
            if (offered.indexOf(id) === -1 && !(f.drawn < FACTOR[id])) bad.push(id + ' is not offered but drawn at ' + f.drawn);
          } else if (f.drawn > f.fitMax) bad.push('Automatic drawn at ' + f.drawn + ', more than fits (' + f.fitMax + ')');
          for (const m of await measureBars(page)) {
            bars++;
            if (process.env.FOLD_TABLE) console.log('TS ' + view + ' ' + size.id + ' ' + id + ' ' + m.name + ' scale=' + m.scale + ' n=' + m.count + ' spread=' + m.spread + ' raw=' + m.raw + ' over=' + m.over);
            bad.push(...barFaults(m, id));
          }
          const cut = await cutOff(page);
          if (cut.length) bad.push(id + ' past the window: ' + cut.join(', '));
        }
        if (process.env.FOLD_TABLE) console.log('TS-OFFERED ' + view + ' ' + size.id + ' ' + offered.join(','));
        expect(bad).toEqual([]);
        expect(bars).toBeGreaterThan(0);
      });
    });
  }
}
