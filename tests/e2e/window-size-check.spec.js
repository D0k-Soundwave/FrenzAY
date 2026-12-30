// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-039, UIX-036, UIX-040, UIX-042, UIX-043, QAL-001. Spec: docs/design/layout.md sections 2, 3 and 8; boards
// desktop-190 to desktop-195.
// The whole window-size check (layout.md 8.1 and 8.2). At each of the 14 window sizes, every main screen (Simple
// Write, Sounds, Song, Share; Pro Write in Timeline, Classic and Standard with each display; the Sound, Chords,
// Arrange, Convert, Polish and Export stages) and the Settings window. It fails on any two controls of one row whose
// centres differ at all, any control outside the window and not in a scroll area or a closed More, two text labels
// on top of each other, the work area under its minimum, or any console error, warning or Issues entry (the page
// watcher). Then: a dragged panel size survives a reload and is kept per screen type, and no panel size, fold, Keys
// choice or Text size is in a saved project. There is no list of known failures: every case passes.
// The measured table is printed as SIZE-CHECK lines; review pictures go where reviewDir() says, in size-check/.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('../helpers/clean-page.js');
const { startInPro } = require('../helpers/start-in-pro.js');
const { SIZES, useFor, layoutOf, skipSettingsPages } = require('../helpers/window-sizes.js');
const { measureBars, barFaults, cutOff } = require('../helpers/bar-measure.js');
const { SCREENS, rowFaults, overlaps, workArea } = require('../helpers/screen-check.js');
const { reviewDir } = require('../helpers/review-dir.js');

// The sizes set by the test itself: one project runs them (the desktop Chromium of the folder; Chrome in the release
// set). The day set runs a cut of four sizes (layout.md 8.1; the release set runs all 12).
const DAY_CUT = ['desktop-1280x720', 'zoom150-1920x1080', 'zoom200-1920x1080', 'tablet-1024x768'];
function once() {
  test.skip(!/^folder-(chromium|chrome)$/.test(test.info().project.name), 'the sizes are set by the test itself; one project is enough');
  test.skip(test.info().project.name === 'folder-chromium' && process.env.SIZE_CHECK !== 'all' && DAY_CUT.indexOf(test.info().titlePath[1].replace(/^at /, '')) === -1,
    'the day set runs four of the 12 sizes; the release set (Chrome) runs all');
}

// The work area's minimum (layout.md 2): 12 tracker rows on a desktop, 8 on a tablet (the screen type the app chose);
// the Simple roll 10 note rows (240 px); 640 px wide on a desktop. These minimums are tagged [A] in layout.md, so
// this part of the check stands on them as written. A phone held sideways has its own screen (layout.md 6): its
// figures are measured and printed only. A window under 600 px tall that is not a phone takes the phone's layout
// (D0k, 23 December 2026); its rows are the touch rows, so it is held to the touch-row minimum, 8 tracker rows, and
// the Simple roll's 240 px.
function minimumFaults(size, screen, w, layout) {
  const bad = [];
  if (size.phone) return bad;
  if (screen.id === 'simple-write' && !(w.rollHeight >= 240)) bad.push('the roll is ' + w.rollHeight + ' px high, under 240');
  if (/^pro-write-(classic|standard)-tracker$/.test(screen.id)) {
    const rows = layout === 'desktop' ? 12 : 8;
    if (!(w.trackerRows >= rows)) bad.push('the tracker shows ' + w.trackerRows + ' rows, under ' + rows);
  }
  if (layout === 'desktop' && /write/.test(screen.id) && w.width !== undefined && w.width < 640) bad.push('the work area is ' + w.width + ' px wide, under 640');
  return bad;
}

async function open(page, view) {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
  await page.evaluate((v) => window.App.ui.app.store.set({ start: false, view: v, stage: 'write', library: false }), view);
  // A long song title: the title gives way, never the save state beside it (board desktop-193).
  await page.evaluate(() => window.App.ui.app.store.edit((s) => { s.title = 'In the Hall of the Mountain King, the Long Version'; return true; }));
  await page.waitForTimeout(400);
}
// The save state beside the title, when shown: cut short or past the window's edge -> its words, else null.
function saveStateCut(page) {
  return page.evaluate(() => {
    const k = document.querySelector('#app .keeping');
    if (!k || !k.getClientRects().length) return null;
    const words = k.querySelector('.keeping-text');
    const el = words && words.getClientRects().length ? words : k;
    const cut = el.scrollWidth > el.clientWidth + 1 || k.scrollWidth > k.clientWidth + 1 || k.getBoundingClientRect().right > window.innerWidth + 0.5;
    return cut ? k.textContent.trim() : null;
  });
}
// Shows one screen and waits until it is drawn and every row has refitted.
async function show(page, screen) {
  await page.evaluate((s) => window.App.ui.app.store.set(Object.assign({ start: false, library: false }, s)), screen.state);
  await page.waitForTimeout(350);
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => new Promise((r) => window.requestAnimationFrame(() => window.requestAnimationFrame(r))));
}
function picture(name) {
  const dir = path.join(reviewDir(), 'size-check');
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, name + '.png');
}
// The four screens drawn on boards 190 to 193 (Pro Write at 1920 x 1080 and 1280 x 720, Simple Write, Pro on a
// tablet), saved under the board's number for the comparison.
const BOARD_SHOTS = {
  'desktop-1920x1080 pro-write-standard-tracker': 'desktop-190',
  'desktop-1920x1080 simple-write': 'desktop-191',
  'desktop-1280x720 pro-write-standard-tracker': 'desktop-192',
  'tablet-1024x768 pro-write-standard-tracker': 'desktop-193',
};

for (const size of SIZES) {
  test.describe(`at ${size.id}`, () => {
    test.use(useFor(size));
    for (const view of ['simple', 'pro']) {
      test.describe(view, () => {
        if (view === 'pro') startInPro(test);
        test('every main screen: one centre line in every row, nothing outside the window, no labels on top of each other, the work area at its minimum', async ({ page }) => {
          once();
          test.setTimeout(240000);
          const t0 = Date.now();
          await open(page, view);
          const bad = [];
          for (const screen of SCREENS.filter((s) => s.view === view)) {
            await show(page, screen);
            const tag = screen.id;
            const rows = await rowFaults(page);
            const bars = await measureBars(page);
            const barBad = bars.flatMap((m) => barFaults(m, tag));
            // Every bar's centre spread and the rows' worst, for the table.
            const worst = Math.max(0, ...bars.map((m) => m.raw), ...rows.faults.map((f) => f.raw));
            const cut = await cutOff(page);
            const lap = await overlaps(page);
            const w = await workArea(page);
            const layout = await layoutOf(page);
            const low = minimumFaults(size, screen, w, layout);
            const saveCut = await saveStateCut(page);
            if (saveCut) low.push('the save state "' + saveCut + '" is cut short beside a long title');
            // Under 600 px tall the screen type is the tablet's, by mouse or by touch: nothing is laid out as a phone (UIX-001).
            if (size.height < 600 && layout !== 'tablet') low.push('laid out as ' + layout + ', not as a tablet, under 600 px tall');
            console.log('SIZE-CHECK ' + size.id + ' ' + tag + ' rows=' + (rows.rows + bars.length) + ' worst=' + worst.toFixed(4) + ' outside=' + cut.length + ' overlaps=' + lap.length +
              ' tracker=' + (w.trackerRows === undefined ? '-' : w.trackerRows) + ' roll=' + (w.rollHeight === undefined ? '-' : w.rollHeight) + ' width=' + (w.width === undefined ? '-' : w.width));
            rows.faults.forEach((f) => bad.push(tag + ' row ' + f.row + ' centres ' + f.spread + ' px apart (raw ' + f.raw + '): ' + f.items));
            bad.push(...barBad);
            cut.forEach((c) => bad.push(tag + ' outside the window: ' + c));
            lap.forEach((c) => bad.push(tag + ' labels on top of each other: ' + c));
            low.forEach((c) => bad.push(tag + ' ' + c));
            const shot = BOARD_SHOTS[size.id + ' ' + tag];
            if (shot) await page.screenshot({ path: picture(shot + '-' + size.id + '-' + tag) });
            else if (process.env.REVIEW_PICTURES) await page.screenshot({ path: picture(size.id + '-' + tag) });
          }
          console.log('SIZE-CHECK-TIME ' + size.id + ' ' + view + ' ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s');
          expect(bad).toEqual([]);
        });
      });
    }

    test.describe('the Settings window', () => {
      startInPro(test);
      test('Look, Files and Help: one centre line in every row, nothing outside the window, no labels on top of each other', async ({ page }) => {
        once();
        test.skip(!!size.phone, 'a phone shows Settings as pages of its own (menu-settings-pages-phone.spec.js)');
        await open(page, 'pro');
        await skipSettingsPages(test, page);
        await page.evaluate(() => window.App.ui.app.frame.openSettings ? window.App.ui.app.frame.openSettings() : null);
        const dialog = page.getByRole('dialog', { name: 'Settings' });
        if (!(await dialog.isVisible())) {
          const file = page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name: 'File', exact: true });
          if (await file.isVisible()) await file.click();
          else {
            await page.locator('#app .menubar .menu-button').click();
            await page.getByRole('menu', { name: 'Menu', exact: true }).getByRole('menuitem', { name: 'File', exact: true }).click();
          }
          await page.getByRole('menu', { name: 'File' }).getByRole('menuitem', { name: 'Settings…' }).click();
        }
        await expect(dialog).toBeVisible();
        const bad = [];
        for (const section of ['Look', 'Files', 'Help']) {
          await dialog.locator('.settings-section', { hasText: section }).click();
          await page.evaluate(() => new Promise((r) => window.requestAnimationFrame(() => window.requestAnimationFrame(r))));
          const rows = await rowFaults(page);
          const cut = await cutOff(page);
          const lap = await overlaps(page);
          console.log('SIZE-CHECK ' + size.id + ' settings-' + section.toLowerCase() + ' rows=' + rows.rows + ' worst=' + Math.max(0, ...rows.faults.map((f) => f.raw)).toFixed(4) + ' outside=' + cut.length + ' overlaps=' + lap.length);
          rows.faults.forEach((f) => bad.push(section + ' row ' + f.row + ' centres ' + f.spread + ' px apart: ' + f.items));
          cut.forEach((c) => bad.push(section + ' outside the window: ' + c));
          lap.forEach((c) => bad.push(section + ' labels on top of each other: ' + c));
        }
        expect(bad).toEqual([]);
      });
    });
  });
}

// What the screen keeps is the device's, never the song's (layout.md 5, 8.3; UIX-040).
test.describe('sizes, folds, Keys and Text size are kept on the device only (1920 x 1080, then a tablet)', () => {
  test.use({ viewport: { width: 1920, height: 1080 } });
  startInPro(test);
  test('a dragged size survives a reload and is kept per screen type; a saved project holds no size, fold, Keys choice or Text size', async ({ page }) => {
    test.skip(test.info().project.name !== 'folder-chromium' && test.info().project.name !== 'folder-chrome', 'one engine is enough');
    await open(page, 'pro');
    await page.locator('.panel-edge-left').focus();
    await page.keyboard.press('ArrowRight');
    await page.evaluate(() => window.App.ui.app.store.set({ keys: 'write', textSize: 'larger' }));
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.waitForTimeout(300);
    const kept = await page.evaluate(() => window.App.ui.app.panels.sizes.saved().then(() => window.App.platform.ready()).then((a) => a.getSetting('panelSizes')));
    expect(kept.layouts.desktop.left).toBe(252);
    const folds = await page.evaluate(() => Object.keys(window.App.ui.foldEngines).filter((k) => window.App.ui.foldEngines[k].state().folded.length));
    expect(folds.length).toBeGreaterThan(0);
    const text = await page.evaluate(() => window.App.core.writeProject(window.App.ui.app.store.state.song).text);
    expect(text).not.toMatch(/panelSizes|--w-project|"layouts"|textSize|"larger"|"keys"\s*:|"folded"|foldEngines/);
    await page.reload();
    await page.evaluate(() => window.App.ui.app.ready);
    await page.evaluate(() => window.App.ui.app.store.set({ start: false, view: 'pro', stage: 'write' }));
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.waitForTimeout(400);
    // 252 px and its border, as the drag left it; a tablet keeps a set of its own, untouched.
    expect(await page.evaluate(() => Math.round(document.querySelector('.project').getBoundingClientRect().width / Number(document.getElementById('app').getAttribute('data-scale'))))).toBe(253);
    const after = await page.evaluate(() => window.App.platform.ready().then((a) => a.getSetting('panelSizes')));
    expect(after.layouts.tablet).toBeUndefined();
  });
});
