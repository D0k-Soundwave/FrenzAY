// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-023, BGN-005, BGN-002. Simple view's states (the full check's
// lane A, A9, A10, A12 and the Shape it keys): a control shown as available
// responds at once and shows its state in the same frame; Stop is disabled
// when it would do nothing; Hear a sample and Hear the file show that they
// sound and a second press stops them; Start's Play says it is playing; a
// Shape it slider moved by a key is heard.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const store = (page, key) => page.evaluate((k) => JSON.parse(JSON.stringify(window.App.ui.app.store.state[k])), key);
const transport = (page) => page.getByRole('toolbar', { name: 'Transport' });

// A song with a few notes in it, on the Write stage.
async function onWrite(page) {
  await page.evaluate(() => window.App.ui.app.store.set({ start: false }));
  await page.evaluate(() => {
    const song = window.App.core.createSong({ rows: 32, title: 'States' });
    song.patterns[0].parts = { tune: [{ row: 0, length: 4, note: 69 }, { row: 8, length: 4, note: 72 }] };
    window.App.ui.app.store.setSong(song);
  });
}

test('Stop is shown disabled with nothing playing and the cursor at the start, enabled while music plays', async ({ page }) => {
  await onWrite(page);
  const stop = transport(page).getByRole('button', { name: 'Stop' });
  await expect(stop).toBeDisabled();
  await expect(stop).toHaveAttribute('data-help-tip', /nothing is playing/i);
  await transport(page).getByRole('button', { name: /^Play/ }).click();
  await expect(stop).toBeEnabled();
  await stop.click();
  await expect(stop).toBeDisabled();
  expect((await store(page, 'playing'))).toBe(false);
});

test('Play shows as pressed in the very task of the press, before the sound has started', async ({ page }) => {
  await onWrite(page);
  const seen = await page.evaluate(() => {
    const play = document.querySelector('.transport button[aria-label^="Play"]');
    play.click();
    // Read in the same task: no frame, no promise has run yet.
    return { pressed: document.querySelector('.transport button[aria-pressed="true"].playing-on') !== null, stop: document.querySelector('.transport [data-help="transport.stop"]').disabled };
  });
  expect(seen).toEqual({ pressed: true, stop: false });
  await page.waitForFunction(() => window.App.ui.app.store.state.playPosition !== null);
  await transport(page).getByRole('button', { name: 'Stop' }).click();
});

test('Start: a style card shows that its tune sounds, and a second touch stops it; the big Play says it is playing', async ({ page }) => {
  await expect(page.locator('section.start-stage')).toBeVisible();
  // The card is the one button (ten starters, D0k, 11 December 2026): it says what a touch does now; aria-pressed is
  // whether the card is the chosen one. Was a small arrow on the card with its own pressed state.
  const card = page.locator('.style-card').first();
  await expect(card).toHaveAttribute('aria-label', /^Hear a sample of /);
  await card.click();
  await expect(card).toHaveAttribute('aria-label', /^Stop the sample of /);
  expect(await store(page, 'sampling')).not.toBe(null);
  await card.click();
  await expect(card).toHaveAttribute('aria-label', /^Hear a sample of /);
  expect(await store(page, 'sampling')).toBe(null);
  // Left alone it ends by itself (its first block, once through).
  await card.click();
  await expect(card).toHaveAttribute('aria-label', /^Stop the sample of /);
  await expect(card).toHaveAttribute('aria-label', /^Hear a sample of /, { timeout: 40000 });
  // The big Play: its words change while it plays, and back.
  const play = page.locator('.start-play');
  const words = await play.getAttribute('aria-label');
  await play.click();
  await expect(play).not.toHaveAttribute('aria-label', words);
  await expect(page.locator('.start-demo-title')).toHaveText(await play.getAttribute('aria-label'));
  await play.click();
  await expect(play).toHaveAttribute('aria-label', words);
  await expect(page.locator('.start-demo-title')).toHaveText(words);
});

test('Share: Hear the file shows that it plays at once, and a second press stops it', async ({ page }) => {
  await onWrite(page);
  await page.getByRole('navigation', { name: 'Workspace' }).getByRole('button').filter({ hasText: 'Share' }).click();
  await page.waitForFunction(() => window.App.loaded('share'));
  const hear = page.getByRole('button', { name: 'Hear the file' });
  await expect(hear).toHaveAttribute('aria-pressed', 'false');
  const pressed = await page.evaluate(() => {
    const b = document.querySelector('.share-hear');
    b.click();
    return b.getAttribute('aria-pressed');
  });
  expect(pressed).toBe('true');
  await page.waitForFunction(() => window.App.ui.app.store.state.playPosition !== null);
  await hear.click();
  await expect(hear).toHaveAttribute('aria-pressed', 'false');
  expect(await store(page, 'playing')).toBe(false);
});

test('a Shape it slider moved by a key is heard, and so is a key at the end of its range', async ({ page }) => {
  await onWrite(page);
  await page.getByRole('navigation', { name: 'Workspace' }).getByRole('button').filter({ hasText: 'Sounds' }).click();
  await expect(page.locator('section.sounds .sound-card').first()).toBeVisible();
  await page.locator('section.sounds .sound-card').first().click();
  await page.waitForFunction(() => window.App.ui.app.transport.player());
  await page.evaluate(() => {
    const p = window.App.ui.app.transport.player();
    window.__heard = 0;
    const orig = p.play.bind(p);
    p.play = (frames, s) => {
      const list = frames[0] && frames[0].length === 14 ? frames : frames[0];
      if (list.some((f) => (f[8] & 15) || (f[9] & 15) || (f[10] & 15))) window.__heard += 1;
      return orig(frames, s);
    };
  });
  const shape = page.locator('.sound-panel .shape');
  for (const name of ['Punch', 'Fade', 'Hold', 'Tail', 'Brightness', 'Wobble']) {
    const slider = shape.getByRole('slider', { name });
    await slider.focus();
    for (const key of ['End', 'End', 'Home', 'Home', 'ArrowRight']) {
      await page.evaluate(() => { window.__heard = 0; });
      await page.keyboard.press(key);
      await page.waitForFunction(() => window.__heard > 0, null, { timeout: 4000 }).catch(() => {});
      expect(await page.evaluate(() => window.__heard), name + ' ' + key).toBeGreaterThan(0);
    }
  }
});
