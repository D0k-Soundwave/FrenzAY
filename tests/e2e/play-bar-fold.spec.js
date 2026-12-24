// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-039, UIX-036, UIX-002. Spec: docs/design/layout.md section 3 (the play bar) and 8; boards desktop-190 to 194.
// The play bar at each of the 14 window sizes of layout.md 8.1, in Pro and in Simple: nothing past the edge, what
// gave way is the written order (the level meter, Octave and Step into one box, the chip's short name, the channels
// meter, the word "Keys", the Speed's rate), Play, Stop, Position and Tempo stay, and every control of the bar is on
// one exact centre line (each centre rounded to a hundredth of a CSS pixel).
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { SIZES, useFor } = require('../helpers/window-sizes.js');

const ROW = '#app .transport';
const LEVELS = ['meter', 'octave-step', 'chip-name', 'channels', 'keys-word', 'speed-hz', 'close'];

async function open(page, view) {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
  await page.evaluate((v) => window.App.ui.app.store.set({ start: false, view: v, stage: 'write', library: false }), view);
  await page.waitForFunction(() => !!window.App.ui.foldEngines && !!window.App.ui.foldEngines['play-bar']);
  await page.waitForTimeout(400);
}

const measure = (page) => page.evaluate((rowSel) => {
  const row = document.querySelector(rowSel);
  if (!row) return { shown: false };
  // On a tablet or a phone Simple's play controls share the top bar's own line (the row is display: contents).
  const contents = !row.getClientRects().length && getComputedStyle(row).display === 'contents';
  if (!row.getClientRects().length && !contents) return { shown: false };
  const rb = (contents ? row.closest('.menubar') || row.parentElement : row).getBoundingClientRect();
  const state = window.App.ui.foldEngines['play-bar'].state();
  const kids = [...row.children].filter((e) => e.getClientRects().length && !e.matches('.grow, .gap') && e.getBoundingClientRect().width > 2);
  const outside = kids.filter((e) => { const r = e.getBoundingClientRect(); return r.left < rb.left - 0.5 || r.right > rb.right + 0.5; }).map((e) => e.getAttribute('data-help') || e.className);
  const centres = kids.map((e) => { const r = e.getBoundingClientRect(); return Math.round((r.top + r.height / 2) * 100) / 100; });
  const gone = (sel) => [...row.querySelectorAll(sel)].every((e) => !e.getClientRects().length);
  const shown = (sel) => [...row.querySelectorAll(sel)].some((e) => e.getClientRects().length);
  return {
    shown: true, over: contents ? 0 : row.scrollWidth - row.clientWidth, outside, level: state.level, fits: state.fits, classes: [...row.classList].filter((c) => c.indexOf('fold-') === 0),
    spread: centres.length ? Math.round((Math.max(...centres) - Math.min(...centres)) * 100) / 100 : 0, count: kids.length,
    contents, layout: document.getElementById('app').getAttribute('data-layout'), width: Math.round(rb.width), rowH: Math.round(rb.height),
    detail: kids.map((e, i) => (e.getAttribute('data-help') || e.className) + ' c=' + centres[i]),
    stays: { stop: shown('[data-help="transport.stop"]'), play: shown('[data-help="transport.play"]'), position: shown('.readout.position, .simple-where'), tempo: shown('.readout.tempo, .simple-tempo') },
    meter: shown('.level'), compact: shown('.readout.compact'), octave: shown('.readout.octave'), chipLong: shown('.chip-long'), channels: shown('.channels'), rate: shown('.speed-rate'),
    _gone: gone('.nothing')
  };
}, ROW);

for (const view of ['pro', 'simple']) {
  for (const size of SIZES) {
    test.describe(`play bar (${view}) at ${size.id}`, () => {
      test.use(useFor(size));
      test.skip(({ browserName }) => browserName !== 'chromium', 'the sizes are set by the test itself; one engine is enough');

      test('nothing past the edge, one exact centre line, Play, Stop, Position and Tempo stay, what gave way is the written order', async ({ page }) => {
        await open(page, view);
        const m = await measure(page);
        if (process.env.FOLD_TABLE) console.log('PB ' + view + ' ' + size.id + ' layout=' + m.layout + ' level=' + m.level + ' fits=' + m.fits + ' w=' + m.width + ' h=' + m.rowH + ' spread=' + m.spread + ' n=' + m.count + ' over=' + m.over);
        if (!m.shown) { expect(size.phone, 'only a phone may hide the bar').toBe(true); return; }
        expect(m.over, m.detail.join(' | ')).toBeLessThanOrEqual(0.5);
        expect(m.outside).toEqual([]);
        expect(m.spread, m.detail.join(' | ')).toBe(0);
        if (view === 'pro' && m.layout !== 'phone') {
          expect(m.fits).toBe(true);
          // The classes on the row are the first `level` entries of the written order, in order.
          expect(m.classes).toEqual(LEVELS.slice(0, m.level).map((l) => 'fold-' + l));
          expect(m.stays.stop && m.stays.play && m.stays.position && m.stays.tempo).toBe(true);
          expect(m.meter).toBe(m.level < 1);
          expect(m.octave).toBe(m.level < 2);
          expect(m.compact).toBe(m.level >= 2);
          expect(m.chipLong).toBe(m.level < 3);
          expect(m.channels).toBe(m.level < 4);
          expect(m.rate).toBe(m.level < 6);
        }
      });
    });
  }
}

test.describe('the pieces of the written order', () => {
  test.use({ viewport: { width: 1280, height: 720 } });
  test.skip(({ browserName }) => browserName !== 'chromium', 'one engine is enough');

  test('the chip box keeps its short name, the Speed readout keeps its rate in its hover help, Octave and Step share one box', async ({ page }) => {
    await open(page, 'pro');
    // A width where every level has applied and no item has left into More yet: with Record in Pro's Keys box
    // (BGN-010) the box is wider, and at 1000 px Speed, Octave and Step have left into More by the written order.
    await page.setViewportSize({ width: 1150, height: 720 });
    await page.waitForTimeout(300);
    const m = await page.evaluate(() => ({
      folded: window.App.ui.foldEngines['play-bar'].state().folded,
      level: window.App.ui.foldEngines['play-bar'].state().level,
      // The chip box may also have left into the bar's More by now (every Text size on every screen, ruling of 22
      // December 2026): its long part is hidden by the level either way, and its short name is the machine.
      chip: document.querySelector('.chip-button .chip-machine').textContent.trim(),
      long: getComputedStyle(document.querySelector('.chip-button .chip-long')).display,
      rowLevel: document.querySelector('#app .transport').classList.contains('fold-chip-name'),
      speed: document.querySelector('.transport .readout.speed .readout-value').innerText.trim(),
      spec: document.querySelector('.transport .readout.speed').getAttribute('data-help-spec'),
      box: document.querySelector('.transport .readout.compact .readout-value').textContent.trim(),
      state: [window.App.ui.app.store.state.octave, window.App.ui.app.store.state.step]
    }));
    expect(m.level).toBeGreaterThanOrEqual(6);
    expect(m.folded).not.toContain('speed');
    expect(m.chip).toBe('128K');
    expect(m.rowLevel).toBe(true);
    expect(m.long).toBe('none');
    expect(m.speed).toMatch(/^\d+$/);
    expect(m.spec).toMatch(/^speed:\d+$/);
    expect(m.box).toBe(m.state.join(' \u00b7 '));
    await page.hover('.transport .readout.speed');
    // The rate in Hz is in the hover card (data-help-values {hz}): "The song plays {hz} frames a second."
    const hz = await page.evaluate(() => JSON.parse(document.querySelector('.transport .readout.speed').getAttribute('data-help-values')).hz);
    expect(hz).toMatch(/^\d+(\.\d+)?$/);
    await expect(page.getByRole('tooltip')).toContainText('The song plays ' + hz + ' frames a second.');
  });

  test('the song title shortens with an ellipsis and shows in full on hover', async ({ page }) => {
    await open(page, 'pro');
    const long = 'A very long song name that cannot fit the bar however wide it is made, with more words to make sure';
    await page.evaluate((t) => window.App.ui.app.store.edit((s) => { s.title = t; return true; }), long);
    await page.setViewportSize({ width: 1024, height: 700 });
    await page.waitForTimeout(300);
    const m = await page.evaluate(() => { const e = document.querySelector('.song-title'); const c = getComputedStyle(e); return { over: e.scrollWidth > e.clientWidth, ellipsis: c.textOverflow, hidden: c.overflowX, title: e.getAttribute('data-help-tip'), text: e.textContent }; });
    expect(m.ellipsis).toBe('ellipsis');
    expect(m.hidden).toBe('hidden');
    expect(m.over).toBe(true);
    expect(m.title).toBe(long);
    expect(m.text).toBe(long);
    await page.hover('.song-title');
    await expect(page.getByRole('tooltip')).toContainText(long);
  });

  // Simple's Play at sits in its play bar right of Metronome (board desktop-202); Pro's in the menu row beside the
  // search (board desktop-215b), so Pro's play bar holds no room for it.
  test('Simple\'s bar holds room for Play at: one button below 1600 px, the four choices from 1600; Pro\'s holds none', async ({ page }) => {
    await open(page, 'pro');
    const at = async (w, bar) => { await page.setViewportSize({ width: w, height: 800 }); await page.waitForTimeout(200); return page.evaluate((b) => window.App.ui.reservedWidth(b, window.innerWidth), bar); };
    expect(await at(1500, 'play-bar-simple')).toBe(104);
    expect(await at(1700, 'play-bar-simple')).toBe(236);
    expect(await at(1500, 'play-bar')).toBe(0);
    expect(await at(1700, 'play-bar')).toBe(0);
  });
});
