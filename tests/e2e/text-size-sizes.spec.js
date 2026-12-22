// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-043, UIX-039, UIX-036, UIX-040, UIX-002. Spec: docs/design/layout.md 1.5, 1.6, 3 and 8; board desktop-195.
// Text size in a real browser, its Settings row and the sizes check. Settings > Look has all five sizes on every
// screen, Automatic chosen at first and no Apply button; a choice changes the whole app, the Settings window and the
// screen behind it, in the same frame (measured: the scale is read back in the same task as the click, before the
// browser can draw). Every size is drawn as chosen (ruling of 22 December 2026): nothing is dropped because it does
// not fit; the bars fold further, by their written orders, into More, so every control stays reachable. Then the
// check: at each of the 14 window sizes of layout.md 8.1 and each of the 5 Text sizes, in Pro and in Simple, every
// bar on the Write screen has nothing past its edge and its controls on one centre line (exact at Normal; at the
// browser's 1/64 px grid under a zoom), no control lies past the window and no text is cut off; nothing is cut off at
// Largest at 1280 x 720, on a tablet or on a phone on its side.
/* global requestAnimationFrame */
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { startInPro } = require('../helpers/start-in-pro.js');
const { SIZES, useFor } = require('../helpers/window-sizes.js');
const { measureBars, barFaults, cutOff, clippedText, BAR_AREAS } = require('../helpers/bar-measure.js');

const SIZE_IDS = ['auto', 'smaller', 'normal', 'larger', 'largest'];
// Screens that cannot show a size even with everything folded (ruling of 22 December 2026: the size is not dropped;
// the case is listed for the design side). Each names what is cut and why nothing more can fold [M: this check,
// 22 December 2026]. The list only shrinks.
const CANNOT_FIT = {
  // Empty: the phone held sideways in Pro at Larger and Largest now takes a second line in its top bar, the display
  // chips under the play controls (ruling of 22 December 2026), so nothing passes the window.
};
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
  // Where the menu bar has folded its menus into the Menu button (a narrow window or a large Text size), File is in
  // the Menu panel.
  if (await fileMenu(page).isVisible()) await fileMenu(page).click();
  else {
    await page.locator('#app .menubar .menu-button').click();
    await page.getByRole('menu', { name: 'Menu', exact: true }).getByRole('menuitem', { name: 'File', exact: true }).click();
  }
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
// The scale drawn now and the choice stored.
const drawnNow = (page) => page.evaluate(() => ({
  stored: window.App.ui.app.store.state.textSize, drawn: Number(document.getElementById('app').getAttribute('data-scale')),
  auto: window.App.ui.appScale('auto', window.innerWidth, window.innerHeight),
}));

test.describe('Settings > Look > Text size (board desktop-195)', () => {
  test.use({ viewport: { width: 1920, height: 1080 } });
  startInPro(test);

  test('all five sizes, Automatic chosen at first, the words of the board, and no Apply button', async ({ page }) => {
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

// Every size on every screen (ruling of 22 December 2026): Largest on a phone on its side is drawn at Largest, the
// Look page offers all five with Largest chosen, and nothing is cut off; back on a large window it is still Largest.
test.describe('every size is drawn as chosen (a phone on its side)', () => {
  test.use(useFor(SIZES[9]));
  startInPro(test);
  test('Largest stored: drawn at Largest, still stored; the Look page offers all five; nothing cut off', async ({ page }) => {
    once();
    await open(page, 'pro');
    await useSize(page, 'largest');
    const f = await drawnNow(page);
    expect(f.stored).toBe('largest');
    expect(f.drawn).toBe(1.3);
    // Nothing passes the window: the top bar takes a second line, the display chips under the play controls.
    expect(await cutOff(page)).toEqual([]);
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.waitForTimeout(300);
    expect((await drawnNow(page)).drawn).toBe(1.3);
  });
});

// Simple's play bar never takes a second line (layout.md 3): at Normal the word "Keys" hides first, as before; at a
// larger size Made for and then the rest leave into the bar's More, reachable there with their names and hover help.
test.describe('Simple\'s play bar at 1280 x 720', () => {
  test.use(useFor(SIZES[0]));
  test('at Normal the word "Keys" hides before anything leaves', async ({ page }) => {
    once();
    await open(page, 'simple');
    await useSize(page, 'normal');
    const st = await page.evaluate(() => window.App.ui.foldEngines['play-bar'].state());
    expect(st.fits).toBe(true);
    if (st.folded.length) expect(st.level).toBe(2);
    if (st.level === 0) expect(st.folded).toEqual([]);
  });
  test('at Largest Made for folds into the bar\'s More first, which lists it with its name; one line', async ({ page }) => {
    once();
    await open(page, 'simple');
    await useSize(page, 'largest');
    const st = await page.evaluate(() => window.App.ui.foldEngines['play-bar'].state());
    expect(st.folded[0]).toBe('made-for');
    expect(st.level).toBe(2);
    expect(st.fits).toBe(true);
    const more = page.locator('#app .transport .play-more');
    await expect(more).toBeVisible();
    await expect(page.locator('#app .transport .simple-made-for')).toBeHidden();
    await more.click();
    const menu = page.getByRole('menu', { name: 'More' });
    await expect(menu).toBeVisible();
    await expect(menu.locator('[data-help="simple.made-for"]')).toContainText('Made for');
    const bars = await measureBars(page);
    expect(bars.filter((m) => m.name === 'play-bar').flatMap((m) => barFaults(m, 'largest'))).toEqual([]);
  });
});

// Nothing is cut off at Largest at 1280 x 720 (Pro, Simple, and with Settings open), on the tablet, or on a phone on
// its side: drawn at Largest, the bars folded into their More.
for (const size of [SIZES[0], SIZES[9], SIZES[10], SIZES[11]]) {
  test.describe(`Largest at ${size.id}`, () => {
    test.use(useFor(size));
    startInPro(test);
    for (const view of ['pro', 'simple']) {
      test(`${view}: nothing cut off`, async ({ page }) => {
        once();
        await open(page, view);
        await useSize(page, 'largest');
        const cut = await cutOff(page);
        // A listed case (CANNOT_FIT) keeps only its named control out of the check.
        const listed = CANNOT_FIT[view + ' ' + size.id + ' largest'] ? cut.filter((c) => /^keys\.box /.test(c)) : [];
        listed.forEach((c) => console.log('TS-CANNOT-FIT ' + view + ' ' + size.id + ' largest ' + c));
        expect(cut.filter((c) => listed.indexOf(c) === -1)).toEqual([]);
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

// The Settings window at every window size and every Text size (layout.md 8.1; UIX-043): Look, Files and Help. Nothing
// past the window, no control past the pane's own right edge (the pane scrolls up and down only: a row's control
// goes under its name where there is no room beside it), and no words cut off. A phone shows Settings as pages.
for (const size of SIZES.filter((x) => !x.phone)) {
  test.describe(`the Settings window at ${size.id}`, () => {
    test.use(useFor(size));
    startInPro(test);
    test('every Text size, on Look, Files and Help: nothing cut off, nothing sideways', async ({ page }) => {
      once();
      await open(page, 'pro');
      const faults = [];
      for (const id of SIZE_IDS) {
        await useSize(page, id);
        if (!(await dialog(page).isVisible())) await openLook(page);
        for (const section of ['Look', 'Files', 'Help']) {
          await dialog(page).locator('.settings-section', { hasText: section }).click();
          await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
          (await cutOff(page)).forEach((c) => faults.push(id + ' ' + section + ' past the window: ' + c));
          const wide = await page.evaluate(() => {
            const pane = document.querySelector('#app .settings-pane');
            const right = pane.getBoundingClientRect().right;
            return [...pane.querySelectorAll('button, input, label, .segments')].filter((e) => e.getClientRects().length && e.getBoundingClientRect().right > right + 0.5)
              .map((e) => e.getAttribute('data-help') || e.getAttribute('aria-label') || e.textContent.trim().slice(0, 30));
          });
          wide.forEach((c) => faults.push(id + ' ' + section + ' past the pane: ' + c));
          (await clippedText(page, '#app .dialog.settings')).forEach((c) => faults.push(id + ' ' + section + ' cut words: ' + c));
        }
      }
      expect(faults).toEqual([]);
    });
  });
}

// The check: every Text size at every window size, Pro and Simple. Every size is drawn as chosen (Automatic at its
// own scale); every bar fits by folding, on one line; nothing is past the window and no text is cut off.
for (const view of ['pro', 'simple']) {
  for (const size of SIZES) {
    test.describe(`the bars (${view}) at ${size.id}, every Text size`, () => {
      test.use(useFor(size));
      if (view === 'pro') startInPro(test);

      test('drawn as chosen; nothing past a bar\'s edge or the window; no text cut off; one centre line in every bar', async ({ page }) => {
        once();
        await open(page, view);
        const bad = [];
        let bars = 0;
        for (const id of SIZE_IDS) {
          await useSize(page, id);
          const f = await drawnNow(page);
          if (f.stored !== id) bad.push(id + ': the stored choice changed to ' + f.stored);
          const want = id === 'auto' ? f.auto : FACTOR[id];
          if (f.drawn !== want) bad.push(id + ' is drawn at ' + f.drawn + ', not ' + want);
          // At Larger and Largest, a bar whose fold engine has folded all it may and still cannot fit on one line (the
          // Simple Write bar's part chips never fold) takes a second line, nothing cut off: listed for the report
          // (ruling of 22 December 2026: such a size is not dropped), its centre line not asked for.
          const full = await page.evaluate(() => Object.keys(window.App.ui.foldEngines).filter((k) => !window.App.ui.foldEngines[k].state().fits));
          const layout = await page.evaluate(() => document.getElementById('app').getAttribute('data-layout'));
          for (const m of await measureBars(page)) {
            bars++;
            if (process.env.FOLD_TABLE) console.log('TS ' + view + ' ' + size.id + ' ' + id + ' ' + m.name + ' scale=' + m.scale + ' n=' + m.count + ' spread=' + m.spread + ' raw=' + m.raw + ' over=' + m.over);
            const faults = barFaults(m, id);
            // On a tablet Simple's menu bar and play bar are one top bar: it is listed with the play bar.
            const engine = m.name === 'menu-bar' && view === 'simple' && layout === 'tablet' ? 'play-bar' : m.name;
            if (full.indexOf(engine) !== -1 && (id === 'larger' || id === 'largest')) {
              console.log('TS-LISTED ' + view + ' ' + size.id + ' ' + id + ' ' + m.name + ': two lines, nothing cut off');
              bad.push(...faults.filter((f) => f.indexOf(' centres ') === -1));
            } else bad.push(...faults);
          }
          if (process.env.FOLD_TABLE) {
            const folds = await page.evaluate(() => Object.entries(window.App.ui.foldEngines).map(([k, e]) => k + ':' + e.state().level + '/' + e.state().folded.join('+') + (e.state().fits ? '' : '/NOFIT')).join(' '));
            console.log('TSF ' + view + ' ' + size.id + ' ' + id + ' ' + folds);
          }
          const cut = await cutOff(page);
          if (cut.length) bad.push(id + ' past the window: ' + cut.join(', '));
          const clip = await clippedText(page, BAR_AREAS);
          if (clip.length) bad.push(id + ' text cut off: ' + clip.join(', '));
          if (process.env.FOLD_TABLE) {
            const elsewhere = (await clippedText(page)).filter((c) => clip.indexOf(c) === -1);
            if (elsewhere.length) console.log('TS-CLIP-ELSEWHERE ' + view + ' ' + size.id + ' ' + id + ' ' + elsewhere.join(', '));
          }
        }
        // A listed case keeps only the faults of its own Text size out of the check, and is printed.
        const listed = bad.filter((b) => CANNOT_FIT[view + ' ' + size.id + ' ' + b.split(' ')[0]]);
        listed.forEach((b) => console.log('TS-CANNOT-FIT ' + view + ' ' + size.id + ' ' + b));
        expect(bad.filter((b) => listed.indexOf(b) === -1)).toEqual([]);
        expect(bars).toBeGreaterThan(0);
      });
    });
  }
}
