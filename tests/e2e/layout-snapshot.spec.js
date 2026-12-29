// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-001, UIX-021, UIX-039. The layout snapshot for tablets and computers, taken before the phone layout is
// removed: at each size below, in Simple and in Pro, on the main screens, the box of every control that is shown
// (its name, left, top, width, height, to a tenth of a pixel). Each later part of the phone removal must leave every
// box exactly as recorded; a part that moves one fails here.
// Record again (only when a layout change is meant): LAYOUT_SNAPSHOT=record npx playwright test layout-snapshot
// --project=folder-chromium. The boxes depend on how the system draws the app's own fonts, so the record is kept for
// the system it was taken on and the test runs there only (its platform is in the record).
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('../helpers/clean-page.js');
const { startInPro } = require('../helpers/start-in-pro.js');

const RECORD = path.join(__dirname, '..', 'fixtures', 'layout-snapshot.json');
const recording = process.env.LAYOUT_SNAPSHOT === 'record';

// Computers by mouse, tablets by touch (their screen is the window, as a tablet's is), and the floor sizes: the
// smallest computer windows the tablet layout fits (UIX-001, measured in docs/design/layout.md section 1).
const SIZES = [
  { id: 'computer-1440x900', width: 1440, height: 900 },
  { id: 'computer-1280x800', width: 1280, height: 800 },
  { id: 'tablet-1024x768', width: 1024, height: 768, touch: true },
  { id: 'tablet-1024x600', width: 1024, height: 600, touch: true },
];
const SCREENS = [
  ...['write', 'sounds', 'song', 'share'].map((stage) => ({ id: 'simple-' + stage, view: 'simple', state: { stage } })),
  { id: 'pro-write-timeline', view: 'pro', state: { stage: 'write', proLayout: 'timeline' } },
  { id: 'pro-write-standard-tracker', view: 'pro', state: { stage: 'write', proLayout: 'standard', displayMode: 'tracker' } },
  { id: 'pro-write-classic-roll', view: 'pro', state: { stage: 'write', proLayout: 'classic', displayMode: 'roll' } },
  ...['sound', 'chords', 'arrange', 'export'].map((stage) => ({ id: 'pro-' + stage, view: 'pro', state: { stage } })),
];
const CONTROL = 'button, select, input:not([type="hidden"]), textarea, a[href], .segments, .readout, [role="slider"], [role="tab"]';

// Every control that is shown: a name from its help id, label or words, numbered where two share one, and its box.
const boxes = (page) => page.evaluate((control) => {
  const seen = {};
  const out = [];
  document.querySelectorAll('#app ' + control.split(', ').join(', #app ')).forEach((e) => {
    if (!e.getClientRects().length || e.closest('[hidden]')) return;
    const cs = getComputedStyle(e);
    if (cs.visibility === 'hidden' || cs.display === 'none') return;
    const r = e.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return;
    const base = e.tagName.toLowerCase() + ':' + (e.getAttribute('data-help') || e.getAttribute('aria-label') ||
      (e.textContent || '').trim().slice(0, 24) || String(e.className).split(' ')[0]);
    seen[base] = (seen[base] || 0) + 1;
    const f = (v) => Math.round(v * 10) / 10;
    out.push(base + '#' + seen[base] + ' ' + [f(r.left), f(r.top), f(r.width), f(r.height)].join(','));
  });
  return out;
}, CONTROL);

async function open(page, view) {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
  await page.evaluate((v) => window.App.ui.app.store.set({ start: false, view: v, stage: 'write', library: false }), view);
  await page.waitForTimeout(400);
}
async function show(page, screen) {
  await page.evaluate((s) => window.App.ui.app.store.set(Object.assign({ start: false, library: false }, s)), screen.state);
  await page.waitForTimeout(350);
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => new Promise((r) => window.requestAnimationFrame(() => window.requestAnimationFrame(r))));
}

const kept = fs.existsSync(RECORD) ? JSON.parse(fs.readFileSync(RECORD, 'utf8')) : { platform: process.platform, sizes: {} };
const taken = {};
test.describe.configure({ mode: 'serial' });

for (const size of SIZES) {
  test.describe(`at ${size.id}`, () => {
    test.use({
      viewport: { width: size.width, height: size.height }, screen: { width: size.width, height: size.height },
      deviceScaleFactor: 1, hasTouch: !!size.touch, isMobile: !!size.touch,
    });
    for (const view of ['simple', 'pro']) {
      test.describe(view, () => {
        if (view === 'pro') startInPro(test);
        test('every control of the main screens has the box recorded', async ({ page }) => {
          test.skip(test.info().project.name !== 'folder-chromium', 'the boxes are recorded in one engine');
          test.skip(!recording && kept.platform !== process.platform, 'recorded on ' + kept.platform + ': the boxes depend on the system\'s font drawing');
          test.setTimeout(120000);
          await open(page, view);
          const now = {};
          for (const screen of SCREENS.filter((s) => s.view === view)) {
            await show(page, screen);
            now[screen.id] = { layout: await page.evaluate(() => document.getElementById('app').getAttribute('data-layout')), controls: await boxes(page) };
          }
          if (recording) {
            taken[size.id + ' ' + view] = now;
            return;
          }
          const before = kept.sizes[size.id + ' ' + view];
          expect(before, 'no record for ' + size.id + ' ' + view + ': record it').toBeTruthy();
          for (const id of Object.keys(now)) {
            expect(now[id].layout, size.id + ' ' + id + ' layout').toBe(before[id].layout);
            expect(now[id].controls, size.id + ' ' + id + ' control boxes').toEqual(before[id].controls);
          }
        });
      });
    }
  });
}

test.afterAll(() => {
  if (!recording || !Object.keys(taken).length) return;
  const out = { platform: process.platform, sizes: Object.assign({}, kept.platform === process.platform ? kept.sizes : {}, taken) };
  const sorted = {};
  Object.keys(out.sizes).sort().forEach((k) => { sorted[k] = out.sizes[k]; });
  out.sizes = sorted;
  fs.writeFileSync(RECORD, JSON.stringify(out, null, 1) + '\n');
});
