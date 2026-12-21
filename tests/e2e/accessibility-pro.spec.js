// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NFR-009, UIX-021. Accessibility (WCAG 2.1 AA) in Pro: the words in the side panels (the
// inspector, the project panel, the Sound settings, the Arrange ways, the Chords settings) sit in
// reading regions inside the application root, and the four number boxes of the Sound stage show
// the focus ring when they hold the keyboard.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { startInPro } = require('../helpers/start-in-pro.js');

startInPro(test);

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
  await page.evaluate(async () => {
    await window.App.load('instrument');
    const song = window.App.core.createSong({ rows: 16 });
    song.samples = [window.App.presets.instrumentChips.make('pluck')]; window.App.core.storeInstruments(song);
    song.patterns[0].channels['1A'][0] = { note: 60, sample: 0 };
    window.App.ui.app.store.setSong(song);
    window.App.ui.app.store.set({ start: false, view: 'pro', stage: 'write', instrument: 0, arpeggio: 1 });
  });
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const roleOf = (page, sel) => page.evaluate((s) => {
  const el = document.querySelector(s);
  return el ? { role: el.getAttribute('role'), name: el.getAttribute('aria-label'), inApp: !!el.closest('[role="application"]') } : null;
}, sel);

const PANELS = [
  { stage: 'write', sels: ['aside.inspector > .inspector-full', 'aside.project > .project-full'] },
  { stage: 'sound', sels: ['aside.studio-panel'] },
  { stage: 'arrange', sels: ['aside.lanes-side'] },
  { stage: 'chords', sels: ['aside.arp-side'] }
];

for (const p of PANELS) {
  test('Pro ' + p.stage + ': the side panel words are reading regions with their names, inside the application root', async ({ page }) => {
    if (p.stage !== 'write') await page.locator('.stage-tab[data-stage="' + p.stage + '"]').click();
    for (const sel of p.sels) {
      await expect(page.locator(sel)).toBeAttached();
      const r = await roleOf(page, sel);
      expect(r.role, sel).toBe('document');
      expect(r.name, sel).toBeTruthy();
      expect(r.inApp, sel).toBe(true);
    }
  });
}

test('Pro Sound: each number box shows a focus ring of at least 2 px when it holds the keyboard', async ({ page }) => {
  await page.locator('.stage-tab[data-stage="sound"]').click();
  await expect(page.locator('section.studio')).toBeVisible();
  for (const name of ['length', 'loop', 'speed', 'base-volume']) {
    const input = page.locator('section.studio [data-setting="' + name + '"]');
    await input.focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(input).toBeFocused();
    const ring = await input.evaluate((el) => {
      const seen = [];
      for (let n = el; n && n !== document.body; n = n.parentElement) {
        const c = getComputedStyle(n);
        const width = parseFloat(c.outlineWidth) || 0;
        if (c.outlineStyle !== 'none' && width >= 2) return { width, color: c.outlineColor, on: n.className };
        const m = (c.boxShadow || '').match(/(\d+(?:\.\d+)?)px\s+(\d+(?:\.\d+)?)px\s+(\d+(?:\.\d+)?)px\s+(\d+(?:\.\d+)?)px/);
        if (m && parseFloat(m[4]) >= 2 && parseFloat(m[3]) === 0) return { width: parseFloat(m[4]), color: c.boxShadow, on: n.className };
        if (n.classList.contains('value-box') || n.classList.contains('setting')) break;
        seen.push(n.className);
      }
      return null;
    });
    expect(ring, name).not.toBeNull();
  }
});
