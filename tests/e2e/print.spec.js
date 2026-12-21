// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NOT-011; roadmap M4.10. Spec: docs/15-notation-and-tab.md section
// 6.1. Print and PDF in a real browser, from a folder and from a web
// address, at desktop, tablet and phone sizes: Ctrl+P opens the app's own
// print and not the page's; with print media nothing of the app's frame
// shows; the Paper look; the header words; the staves chosen; no line of
// music split across pages (the PDF's pages counted against the lines, in
// Chromium, on the demo song and a long example); a song with no notes
// cannot print. The review pictures go to the review folder (tests/helpers/review-dir.js).
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('../helpers/clean-page.js');
const { reviewDir } = require('../helpers/review-dir.js');
const { startInPro } = require('../helpers/start-in-pro.js');
const { coloured } = require('../helpers/png-grey.js');

startInPro(test);

const REVIEW = reviewDir();

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
});
test.afterEach(async ({}, testInfo) => {
  expect(testInfo.errors_, 'errors on the page').toEqual([]);
});

// The browser's print window is replaced by a counter: the test asks for the
// sheet, not for a dialog.
async function open(page) {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => {
    window.__prints = 0;
    window.print = () => { window.__prints++; };
    window.__keyDefaultPrevented = null;
    document.addEventListener('keydown', (e) => { if (e.ctrlKey && e.code === 'KeyP') window.__keyDefaultPrevented = e.defaultPrevented; });
  });
}

// A song of two 32-row blocks written in cells: a tune on A, a bass on B and
// hits on C, with a title and an author, as notation.spec's.
async function openSong(page, o) {
  await open(page);
  await page.evaluate((opts) => {
    const App = window.App;
    const song = App.core.createSong({ rows: 32, speed: 6 });
    song.title = opts.title === undefined ? 'Print test' : opts.title;
    song.author = opts.author === undefined ? '' : opts.author;
    song.key = { fifths: 0, mode: 'minor' };
    ['Lead square', 'Buzz bass', 'Drum kit'].forEach((name, i) => { song.samples[i + 1] = Object.assign(JSON.parse(JSON.stringify(App.core.instrumentForm.editable(song.samples[0]))), { name }); });
    // The kit has hiss in its lines, as a kit of the library does: Tab does not tab it.
    song.samples[3].frames.forEach((fr) => { fr.noise = true; });
    App.core.storeInstruments(song);
    song.patterns.push(JSON.parse(JSON.stringify(song.patterns[0])));
    song.positions = [0, 1];
    const tune = [69, 72, 76, 74, 72, 71, 69, 67];
    if (!opts.empty) song.patterns.forEach((p) => {
      for (let r = 0; r < 32; r += 4) p.channels['1A'][r] = { note: tune[r / 4], sample: 1 };
      for (let r = 0; r < 32; r += 4) p.channels['1B'][r] = { note: 45 + ((r / 4) % 2 ? 7 : 0), sample: 2 };
      for (let r = 0; r < 32; r += 4) p.channels['1C'][r] = { note: 36 + ((r / 4) % 2 ? 26 : 0), sample: 3 };
    });
    App.ui.app.store.setSong(song);
    App.ui.app.store.set({ position: 0, row: 0, channel: 0, start: false, view: 'pro', displayMode: opts.mode || 'tracker' });
  }, o || {});
}

// The demo song, or the longest of the example songs, as the songs are made.
async function openPreset(page, which) {
  await open(page);
  await page.evaluate((w) => window.App.load('start').then(() => {
    const App = window.App;
    const all = App.presets.songs;
    let key = 'demo';
    if (w === 'long') {
      let best = -1;
      Object.keys(all).forEach((k) => {
        if (k === 'demo' || typeof all[k] !== 'object') return;
        let made;
        try { made = App.ui.startModel.buildSong(all[k]); } catch { return; }
        const song = made.song || made;
        const rows = song.positions.reduce((n, pi) => n + song.patterns[pi].rows, 0);
        if (rows > best) { best = rows; key = k; }
      });
    }
    const made = App.ui.startModel.buildSong(all[key]);
    App.ui.app.store.setSong(made.song || made);
    App.ui.app.store.set({ position: 0, row: 0, channel: 0, start: false, view: 'pro', displayMode: 'tracker' });
  }), which);
}

const press = (page) => page.keyboard.press('Control+p');
const sheet = (page) => page.locator('.print-sheet');
async function printed(page) {
  await press(page);
  await expect.poll(() => page.evaluate(() => window.__prints)).toBeGreaterThan(0);
  await page.emulateMedia({ media: 'print' });
}

test('Ctrl+P opens the app\'s own print: the page\'s default is stopped, and the print window is asked for once', async ({ page }) => {
  await openSong(page);
  await press(page);
  await expect.poll(() => page.evaluate(() => window.__prints)).toBe(1);
  expect(await page.evaluate(() => window.__keyDefaultPrevented)).toBe(true);
  await expect(sheet(page)).toHaveCount(1);
});

test('the notation loads on the first print, not at start-up, and File, Print score is in the File menu', async ({ page }) => {
  await openSong(page);
  expect(await page.evaluate(() => typeof window.VexFlow)).toBe('undefined');
  expect(await page.evaluate(() => !!window.App.ui.print)).toBe(false);
  await press(page);
  await expect.poll(() => page.evaluate(() => window.__prints)).toBe(1);
  expect(await page.evaluate(() => typeof window.VexFlow)).not.toBe('undefined');
});

test('File, Print score... prints, and the menu says Ctrl+P', async ({ page }) => {
  await openSong(page);
  const bar = page.getByRole('navigation', { name: 'Main menu' });
  if (await bar.count()) {
    await bar.getByRole('button', { name: 'File', exact: true }).click();
  } else if (await page.evaluate(() => document.getElementById('app').dataset.layout === 'phone')) {
    // A phone: the Menu button's hub, its File page, the Print score row and its page (boards phone-215, 216 and 290).
    await page.locator('#app .menubar .menu-button').click();
    await page.locator('#app .pp-body .pp-menu-item', { hasText: 'File' }).first().click();
    await page.locator('#app .pp-body .pp-menu-item', { hasText: 'Print score' }).click();
    await page.locator('#app .pp-print-go').click();
    await expect.poll(() => page.evaluate(() => window.__prints)).toBe(1);
    return;
  } else {
    // One Menu button, then its File page.
    await page.locator('#app .menubar .menu-button').click();
    await page.getByRole('menuitem', { name: 'File', exact: true }).click();
  }
  const row = page.getByRole('menuitem', { name: /Print score/ });
  await expect(row).toBeVisible();
  await expect(row).toHaveAttribute('aria-keyshortcuts', 'Control+P');
  await row.click();
  await expect.poll(() => page.evaluate(() => window.__prints)).toBe(1);
});

test('with print media only the sheet shows: no menu, panel, transport or hover card of the app', async ({ page }) => {
  await openSong(page, { mode: 'notation' });
  await page.evaluate(() => window.App.load('notation'));
  await printed(page);
  const shown = await page.evaluate(() => Array.from(document.body.children).filter((e) => e.tagName !== 'SCRIPT' && getComputedStyle(e).display !== 'none').map((e) => e.className));
  expect(shown).toEqual(['print-sheet']);
  const app = await page.evaluate(() => { const r = document.getElementById('app').getBoundingClientRect(); return [r.width, r.height]; });
  expect(app).toEqual([0, 0]);
  await expect(page.locator('.print-title')).toBeVisible();
});

test('the first page header: the title, by the author, and the words for an untitled song', async ({ page }) => {
  await openSong(page, { title: 'Moonlight tune', author: 'Ann Lee' });
  await printed(page);
  await expect(page.locator('.print-title')).toHaveText('Moonlight tune');
  await expect(page.locator('.print-by')).toHaveText('by Ann Lee');
  expect(await page.locator('.print-header .print-system').count()).toBe(1);
  // Untitled, no author.
  await openSong(page, { title: '', author: '' });
  await press(page);
  await expect.poll(() => page.evaluate(() => window.__prints)).toBe(1);
  await expect(page.locator('.print-title')).toHaveText('Untitled song');
  await expect(page.locator('.print-by')).toHaveCount(0);
  // The product name is not printed anywhere.
  const text = await page.locator('.print-sheet').evaluate((e) => e.textContent);
  expect(text).not.toMatch(/Frenz|http|www\./i);
});

test('the Paper look: black on white, no channel colours, selection, playhead or hover cards', async ({ page }) => {
  await openSong(page, { mode: 'notation' });
  await page.evaluate(() => window.App.ui.app.store.set({ colourNotes: true }));
  await page.evaluate(() => window.App.load('notation'));
  await expect(page.locator('.score-host svg')).toBeVisible();
  await press(page);
  await expect.poll(() => page.evaluate(() => window.__prints)).toBe(1);
  await page.emulateMedia({ media: 'print' });
  const look = await page.evaluate(() => {
    const s = document.querySelector('.print-sheet');
    const cs = getComputedStyle(s);
    const colours = new Set();
    // A guessed chord name is the one grey (help text AZ; docs/15 section 6.1); chord-names.spec.js checks it.
    s.querySelectorAll('svg *').forEach((e) => { if (e.closest('.chord-guessed')) return; ['fill', 'stroke'].forEach((a) => { const v = e.getAttribute(a); if (v) colours.add(v); }); });
    return {
      colour: cs.color, background: getComputedStyle(document.body).backgroundColor, colours: Array.from(colours),
      extras: s.querySelectorAll('.score-playhead, .score-ring, .score-snaps, .card, .hover-card, [role="tooltip"]').length
    };
  });
  expect(look.colour).toBe('rgb(0, 0, 0)');
  expect(['rgb(255, 255, 255)', 'rgba(0, 0, 0, 0)']).toContain(look.background);
  look.colours.forEach((c) => expect(['currentColor', 'none', '#000', '#000000', 'black', '#ffffff', 'transparent']).toContain(c));
  expect(look.extras).toBe(0);
});

test('the staves chosen in Notation are the staves printed; from Tracker, every staff with notes', async ({ page }) => {
  const staves = () => page.evaluate(() => Array.from(new Set(Array.from(document.querySelector('.print-sheet').querySelectorAll('[data-staff]'), (e) => e.getAttribute('data-staff')))).sort());
  await openSong(page, { mode: 'tracker' });
  await press(page);
  await expect.poll(() => page.evaluate(() => window.__prints)).toBe(1);
  expect(await staves()).toEqual(['A', 'B', 'C']);
  // Notation with B left out in Staves.
  await openSong(page, { mode: 'notation' });
  await page.evaluate(() => window.App.load('notation'));
  await expect(page.locator('.score-host svg')).toBeVisible();
  await page.evaluate(() => window.App.ui.app.store.set({ hiddenStaves: { B: true } }));
  await expect.poll(() => page.evaluate(() => Array.from(new Set(Array.from(document.querySelectorAll('.score-host [data-staff]'), (e) => e.getAttribute('data-staff')))).sort().join())).toBe('A,C');
  await press(page);
  await expect.poll(() => page.evaluate(() => window.__prints)).toBe(1);
  expect(await staves()).toEqual(['A', 'C']);
});

test('from Tab, the tab staves print with their strings', async ({ page }) => {
  await openSong(page, { mode: 'tab' });
  await page.evaluate(() => window.App.load('notation'));
  await expect(page.locator('.tab-host svg')).toBeVisible();
  await press(page);
  await expect.poll(() => page.evaluate(() => window.__prints)).toBe(1);
  const tab = await page.evaluate(() => document.querySelectorAll('.print-sheet [data-tab]').length);
  expect(tab).toBeGreaterThan(5);
});

test('a song with no notes cannot print: the button is switched off with its reason, Ctrl+P does nothing', async ({ page }) => {
  await openSong(page, { empty: true, mode: 'notation' });
  await page.evaluate(() => window.App.load('notation'));
  const button = page.locator('.notation-print');
  await expect(button).toHaveAttribute('aria-disabled', 'true');
  await expect(button).toHaveAttribute('data-help', 'file.print.off');
  await button.click({ force: true });
  await press(page);
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => window.__prints)).toBe(0);
  await expect(sheet(page)).toHaveCount(0);
});

test('the Print / PDF button of the Notation toolbar prints, and the sheet goes when the print window closes', async ({ page }) => {
  await openSong(page, { mode: 'notation' });
  await page.evaluate(() => window.App.load('notation'));
  const button = page.locator('.notation-print');
  await expect(button).toHaveAttribute('data-help', 'notation.print');
  if (!(await button.isVisible())) test.skip(true, 'the Notation toolbar is not on screen at this size');
  await button.click();
  await expect.poll(() => page.evaluate(() => window.__prints)).toBe(1);
  await expect(sheet(page)).toHaveCount(1);
  await page.evaluate(() => window.dispatchEvent(new window.Event('afterprint')));
  await expect(sheet(page)).toHaveCount(0);
});


test('the music font and the text fonts are loaded before the sheet is drawn, and the PDF carries the music font', async ({ page, browserName }) => {
  await openSong(page, { mode: 'notation' });
  await page.evaluate(() => window.App.load('notation'));
  await press(page);
  await expect.poll(() => page.evaluate(() => window.__prints)).toBe(1);
  await page.emulateMedia({ media: 'print' });
  const got = await page.evaluate(() => ({
    bravura: document.fonts.check('30px Bravura'), inter: document.fonts.check('13px Inter'), mono: document.fonts.check('11px "JetBrains Mono"'),
    family: getComputedStyle(document.querySelector('.print-system svg')).fontFamily
  }));
  expect(got.bravura).toBe(true);
  expect(got.inter).toBe(true);
  expect(got.mono).toBe(true);
  expect(got.family).toContain('Bravura');
  if (browserName !== 'chromium') return;
  const pdf = await page.pdf({ format: 'A4', margin: { top: '15mm', bottom: '15mm', left: '15mm', right: '15mm' } });
  expect(pdf.toString('latin1')).toMatch(/Bravura/);
});

test('Paper look in computed colours: every drawn element is black, white or none, whatever Colour notes by channel says', async ({ page }) => {
  await openSong(page, { mode: 'notation' });
  await page.evaluate(() => window.App.ui.app.store.set({ colourNotes: true }));
  await page.evaluate(() => window.App.load('notation'));
  await expect(page.locator('.score-host svg')).toBeVisible();
  await press(page);
  await expect.poll(() => page.evaluate(() => window.__prints)).toBe(1);
  await page.emulateMedia({ media: 'print' });
  const bad = await page.evaluate(() => {
    const ok = (v) => v === 'none' || v === 'rgb(0, 0, 0)' || v === 'rgb(255, 255, 255)' || v === 'rgba(0, 0, 0, 0)';
    const out = new Set();
    // A guessed chord name is the one grey (help text AZ; docs/15 section 6.1); chord-names.spec.js checks it.
    document.querySelectorAll('.print-sheet svg *').forEach((e) => { if (e.closest('.chord-guessed')) return; const c = getComputedStyle(e); if (!ok(c.fill)) out.add('fill ' + c.fill); if (!ok(c.stroke)) out.add('stroke ' + c.stroke); });
    return Array.from(out);
  });
  expect(bad).toEqual([]);
});

test('names have their own column: each staff name ends well before its staff starts; bar numbers only, at the start of each line', async ({ page }) => {
  await openPreset(page, 'demo');
  await press(page);
  await expect.poll(() => page.evaluate(() => window.__prints), { timeout: 60000 }).toBe(1);
  await page.emulateMedia({ media: 'print' });
  const got = await page.evaluate(() => {
    const lines = Array.from(document.querySelectorAll('.print-sheet .print-system'));
    const src = document.querySelector('.print-sheet svg.print-source');
    const names = Array.from(src.querySelectorAll('.vf-staff-name text')).map((e) => e.getBBox());
    const staves = Array.from(src.querySelectorAll('.vf-stave')).map((e) => e.getBBox());
    const left = Math.min.apply(null, staves.map((b) => b.x));
    const labels = Array.from(src.querySelectorAll('.vf-measure-label text'), (e) => e.textContent);
    return { lines: lines.length, names: names.length, gap: Math.min.apply(null, names.map((b) => left - (b.x + b.width))), nameStart: Math.min.apply(null, names.map((b) => b.x)), labels };
  });
  expect(got.names).toBeGreaterThan(0);
  expect(got.gap, 'room between a name and its staff').toBeGreaterThanOrEqual(7.9);
  expect(got.nameStart, 'a name stays on the page').toBeGreaterThanOrEqual(0);
  got.labels.forEach((l) => expect(l).toMatch(/^[0-9]+$/));
  expect(got.labels.length).toBe(got.lines);
});

test('Tab prints no drum part as guitar tab: it prints on its own staff as notation', async ({ page }) => {
  await openSong(page, { mode: 'tab' });
  await page.evaluate(() => window.App.load('notation'));
  await expect(page.locator('.tab-host svg')).toBeVisible();
  await press(page);
  await expect.poll(() => page.evaluate(() => window.__prints)).toBe(1);
  await page.emulateMedia({ media: 'print' });
  const got = await page.evaluate(() => {
    const s = document.querySelector('.print-sheet svg.print-source');
    const box = (sel) => Array.from(s.querySelectorAll(sel + ' text'), (e) => e.getBBox());
    const left = Math.min.apply(null, Array.from(s.querySelectorAll('.vf-stave'), (e) => e.getBBox().x));
    const names = box('.vf-string-names'), letters = box('.vf-tab-letters'), heads = box('.vf-staff-header');
    const clear = { names: names.length ? Math.min.apply(null, names.map((b) => left - (b.x + b.width))) : null, letters: letters.length ? Math.min.apply(null, letters.map((b) => b.x - left)) : null, heads: heads.length ? Math.min.apply(null, heads.map((b) => b.x - left)) : null };
    const ids = (sel) => Array.from(new Set(Array.from(s.querySelectorAll(sel), (e) => e.getAttribute('data-staff')))).sort();
    return { clear, tab: ids('[data-tab]'), all: ids('[data-staff]'), text: Array.from(s.querySelectorAll('text'), (e) => e.textContent) };
  });
  expect(got.tab).toEqual(['A', 'B']);
  expect(got.clear.names, 'string names stand clear of the staff').toBeGreaterThanOrEqual(2);
  expect(got.clear.letters, 'T, A and B stand inside the staff').toBeGreaterThanOrEqual(2);
  expect(got.clear.heads, "a heading starts at the staff's left edge, clear of the line joining the staves").toBeGreaterThanOrEqual(2);
  expect(got.all).toContain('C');
  expect(got.text.some((x) => /Drum kit/.test(x))).toBe(true);
  expect(got.text.some((x) => /Drum kit.*(Guitar|Bass guitar)/.test(x))).toBe(false);
});

// The PDF of the page as the print window makes it: A4, 15 mm margins. Pages
// are counted against the lines of music, packed whole into pages.
async function lines(page) {
  await page.setViewportSize({ width: 680, height: 1009 });
  await page.emulateMedia({ media: 'print' });
  return page.evaluate(() => {
    const blocks = Array.from(document.querySelectorAll('.print-header, .print-sheet > .print-system'));
    return blocks.map((b) => { const r = b.getBoundingClientRect(); return { top: r.top + window.scrollY, height: r.height }; });
  });
}
function packed(blocks, pageHeight) {
  const pages = [[]];
  let used = 0;
  blocks.forEach((b, i) => {
    if (used + b.height > pageHeight + 0.5 && pages[pages.length - 1].length) { pages.push([]); used = 0; }
    pages[pages.length - 1].push(i);
    used += b.height;
  });
  return pages;
}
const pdfPages = (buf) => (buf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;

for (const which of ['demo', 'long']) {
  test(`the PDF of the ${which === 'demo' ? 'demo song' : 'longest example song'}: no line of music is split, no blank page`, async ({ page, browserName }, testInfo) => {
    test.skip(browserName !== 'chromium', 'page.pdf is Chromium\'s');
    test.skip(testInfo.project.name.includes('tablet') || testInfo.project.name.includes('phone'), 'the PDF is the same at every size');
    test.setTimeout(120000);
    await openPreset(page, which);
    await press(page);
    await expect.poll(() => page.evaluate(() => window.__prints), { timeout: 60000 }).toBe(1);
    const blocks = await lines(page);
    const pageHeight = 1009;   // [C: A4 297 mm - 2 x 15 mm = 267 mm; 267 / 25.4 x 96 = 1009 px]
    blocks.forEach((b) => expect(b.height, 'a line fits a page').toBeLessThan(pageHeight));
    const expected = packed(blocks, pageHeight).length;
    const pdf = await page.pdf({ format: 'A4', margin: { top: '15mm', bottom: '15mm', left: '15mm', right: '15mm' }, printBackground: true });
    const pages = pdfPages(pdf);
    console.log(`NOTE ${which}: ${blocks.length - 1} lines of music, ${expected} pages packed, ${pages} pages in the PDF`);
    expect(pages).toBeGreaterThan(0);
    expect(pages, 'pages in the PDF').toBe(expected);
    if (which === 'long') expect(pages).toBeGreaterThan(1);
  });
}

// The review pictures: each page of the printed song as it is laid out, at
// 100% (A4 at 96 pixels an inch: 794 x 1123), the lines of the other pages
// hidden. Chromium on a desktop only.
async function pictures(page, names) {
  await page.setViewportSize({ width: 794, height: 1123 });
  await page.emulateMedia({ media: 'print' });
  await page.addStyleTag({ content: '@media print { body { padding: 57px !important; margin: 0 !important; } .print-sheet { will-change: transform; } }' });
  const blocks = await page.evaluate(() => Array.from(document.querySelectorAll('.print-header, .print-sheet > .print-system')).map((b) => { const r = b.getBoundingClientRect(); return { top: r.top + window.scrollY, height: r.height }; }));
  const pages = packed(blocks, 1009);
  fs.mkdirSync(REVIEW, { recursive: true });
  for (let k = 0; k < Math.min(names.length, pages.length); k++) {
    await page.evaluate((keep) => {
      Array.from(document.querySelectorAll('.print-header, .print-sheet > .print-system')).forEach((b, i) => { b.style.visibility = keep.includes(i) ? 'visible' : 'hidden'; });
    }, pages[k]);
    const top = Math.max(0, blocks[pages[k][0]].top - 57);
    const file = path.join(REVIEW, names[k]);
    await page.screenshot({ path: file, clip: { x: 0, y: top, width: 794, height: 1123 }, fullPage: true });
    // Black on white, nothing else: no coloured edges, no coloured sign.
    const odd = coloured(fs.readFileSync(file), 0);
    expect(odd.count, names[k] + ': pixels that are not grey').toBe(0);
  }
  return pages.length;
}

test('review pictures: the demo song\'s first two pages, and a guitar tab page', async ({ page, browserName }, testInfo) => {
  test.skip(browserName !== 'chromium' || testInfo.project.name !== 'folder-chromium', 'pictures are taken once, in Chromium from the folder');
  test.setTimeout(120000);
  await openPreset(page, 'demo');
  await press(page);
  await expect.poll(() => page.evaluate(() => window.__prints), { timeout: 60000 }).toBe(1);
  const count = await pictures(page, ['print-demo-page1.png', 'print-demo-page2.png']);
  expect(count).toBeGreaterThan(0);
  // Tab: the song in Tab, a few frets typed in the score.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ media: 'screen' });
  await openSong(page, { mode: 'tab', title: 'Guitar tab', author: 'A. Player' });
  await page.evaluate(() => window.App.load('notation'));
  await expect(page.locator('.tab-host svg')).toBeVisible();
  await press(page);
  await expect.poll(() => page.evaluate(() => window.__prints)).toBe(1);
  await pictures(page, ['print-tab-page1.png']);
});
