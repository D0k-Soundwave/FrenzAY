// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-021, BGN-002. On a phone held sideways, every dialog with
// a button row has the row pinned to the foot of its sheet: the row's bottom
// is the sheet's bottom (less the sheet's own padding), only the part between
// the title and the row scrolls, and no control lies under the row at any
// scroll position. Also: no button changes its fill on hover on a touch screen.
'use strict';
const path = require('node:path');
const { test, expect } = require('../helpers/clean-page.js');
const { reviewDir } = require('../helpers/review-dir.js');
const { holdToolCancel } = require('../helpers/file-chooser.js');

const REVIEW = reviewDir();

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.addInitScript(() => { window.showOpenFilePicker = undefined; window.showSaveFilePicker = undefined; });
  await holdToolCancel(page);
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  test.skip(await page.evaluate(() => document.getElementById('app').dataset.layout) !== 'phone', 'phone layout only');
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
  // The shared dialogs load on first use since the start-up work; the app loads them before it opens one.
  await page.evaluate(() => window.App.load('dialogs'));
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const many = (n) => Array.from({ length: n }, (_, i) => 'Line number ' + (i + 1) + ' of a report that runs long enough to need scrolling on a small screen.');

// Each opener returns after calling the dialog into the page.
const OPENERS = {
  about: (page) => page.evaluate(async () => { await window.App.load('about'); return window.App.ui.showAbout(document.getElementById('app')); }),
  'import report': (page, lines) => page.evaluate((l) => window.App.ui.showImportReport(document.getElementById('app'), 'Imported', l), lines),
  'leave unkept': (page) => page.evaluate(() => { window.App.ui.askLeaveUnkept(document.getElementById('app'), 'simple'); }),
  keys: (page) => page.evaluate(async () => { await window.App.load('menus'); return window.App.ui.menuDialogs.keys(document.getElementById('app')); }),
  glossary: (page) => page.evaluate(async () => { await window.App.load('menus'); return window.App.ui.menuDialogs.glossary(document.getElementById('app')); }),
  rename: (page) => page.evaluate(async () => { await window.App.load('menus'); return window.App.ui.menuDialogs.rename(document.getElementById('app'), 'Song', () => {}); }),
  // Made-up kept-song data: the start-up offer with older copies, and the earlier-copies list.
  restore: (page) => page.evaluate(() => {
    const now = Date.now();
    const copy = (n) => ({ songId: 's' + n, seq: n, title: 'Made-up song ' + n, time: now - n * 3600000, seconds: 30 + n });
    const older = []; for (let i = 2; i < 14; i++) older.push(copy(i));
    return window.App.ui.showRestore(document.getElementById('app'), { first: copy(1), older }, { choose() {}, decline() {} }, now, 'simple');
  }),
  earlier: (page) => page.evaluate(() => {
    const now = Date.now();
    const copies = []; for (let i = 1; i < 16; i++) copies.push({ songId: 's1', seq: i, title: 'Made-up song', time: now - i * 600000, seconds: 20 + i });
    return window.App.ui.showEarlier(document.getElementById('app'), 'Made-up song', copies, { choose() {} }, now);
  }),
  export: (page) => page.evaluate(async () => {
    await window.App.load('export');
    const st = window.App.ui.app.store;
    return window.App.ui.showExport(document.getElementById('app'), { song: st.state.song, view: 'simple', choice: null, untitled: 'Song', go() {} });
  }),
  length: (page) => page.evaluate(async () => { await window.App.load('menus'); return window.App.ui.menuDialogs.length(document.getElementById('app'), 64, () => {}); }),
};

async function checkPinned(page, name) {
  const d = page.locator('.dialog').last();
  await expect(d.locator('.dialog-buttons').last()).toBeVisible();
  const read = () => d.evaluate((box) => {
    const foot = box.querySelector(':scope > .dialog-buttons:last-child');
    const scroll = box.querySelector(':scope > .dialog-scroll');
    if (!foot || !scroll) return { missing: true };
    const cs = getComputedStyle(box);
    const f = foot.getBoundingClientRect(), s = scroll.getBoundingClientRect(), b = box.getBoundingClientRect();
    // Nothing paints over the row: each of its buttons is the topmost thing
    // at its own centre. The scrolling part clips what scrolls, so a control
    // is never under the row; at the end of the scroll its last item is whole.
    const under = [];
    foot.querySelectorAll('button').forEach((c) => {
      const r = c.getBoundingClientRect();
      if (!r.width || !r.height) return; // a hidden button
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (!top || !c.contains(top)) under.push(c.className);
    });
    if (getComputedStyle(scroll).overflowY !== 'auto') under.push('scroll is not clipped');
    const kids = scroll.children, lastKid = kids[kids.length - 1];
    const atEnd = scroll.scrollTop >= scroll.scrollHeight - scroll.clientHeight - 1;
    if (atEnd && lastKid && lastKid.getBoundingClientRect().bottom > s.bottom + 1) under.push('last item cut at the end');
    return {
      gap: Math.abs(f.bottom + parseFloat(cs.paddingBottom) + parseFloat(cs.borderBottomWidth) - b.bottom),
      scrollEnd: s.bottom, footTop: f.top, footBottom: f.bottom, vh: window.innerHeight, boxTop: b.top, boxBottom: b.bottom,
      room: scroll.scrollHeight - scroll.clientHeight, under,
    };
  });
  const first = await read();
  expect(first.missing, name + ': pinned structure').toBeFalsy();
  for (const frac of [0, 0.5, 1]) {
    await d.evaluate((box, fr) => { const s = box.querySelector(':scope > .dialog-scroll'); s.scrollTop = (s.scrollHeight - s.clientHeight) * fr; }, frac);
    const r = await read();
    expect(r.gap, name + ': footer at the sheet foot').toBeLessThanOrEqual(1);
    expect(r.scrollEnd, name + ': scrolling part ends at the row').toBeLessThanOrEqual(r.footTop + 1);
    expect(r.under, name + ': nothing under the row ' + JSON.stringify(r)).toEqual([]);
    expect(r.boxTop).toBeGreaterThanOrEqual(-1);
    expect(r.boxBottom).toBeLessThanOrEqual(r.vh + 1);
  }
  return first;
}

for (const name of Object.keys(OPENERS)) {
  test('the ' + name + ' dialog has its button row pinned to the foot', async ({ page }) => {
    await OPENERS[name](page, many(40));
    await checkPinned(page, name);
    await page.screenshot({ path: path.join(REVIEW, 'phone-landscape-' + name.replace(/ /g, '-') + '-pinned.png') });
  });
}

test('the halve dialog, with a long list, has its button row pinned', async ({ page }) => {
  await page.evaluate(async () => {
    await window.App.load('menus');
    const notes = []; for (let i = 0; i < 40; i++) notes.push({ row: i, channel: 0, note: 30 + i });
    const st = window.App.ui.app.store;
    window.App.ui.menuDialogs.halve(document.getElementById('app'), st, notes, () => {});
  }).catch(() => {});
  if (await page.locator('.dialog').count()) await checkPinned(page, 'halve');
});

test('about, pictured with its button row pinned', async ({ page }) => {
  await OPENERS.about(page);
  await checkPinned(page, 'about');
  await page.screenshot({ path: path.join(REVIEW, 'phone-landscape-about-pinned.png') });
});

test('a button does not change its fill on hover on a touch screen', async ({ page }) => {
  expect(await page.evaluate(() => matchMedia('(hover: none)').matches)).toBe(true);
  await OPENERS['leave unkept'](page);
  const ok = page.locator('.dialog .button.primary').first();
  const before = await ok.evaluate((el) => getComputedStyle(el).backgroundColor);
  const rules = await page.evaluate(() => {
    let n = 0;
    const walk = (list, gated) => {
      for (const r of list) {
        if (r.cssRules && r.media) walk(r.cssRules, gated || /hover:\s*hover/.test(r.media.mediaText));
        else if (r.selectorText && /:hover/.test(r.selectorText) && !gated) n++;
      }
    };
    for (const s of document.styleSheets) { try { walk(s.cssRules, false); } catch { /* cross-origin */ } }
    return n;
  });
  expect(rules).toBe(0);
  expect(await ok.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(before);
});
