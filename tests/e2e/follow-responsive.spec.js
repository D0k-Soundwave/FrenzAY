// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-028, NOT-002, UIX-015. Every view follows the music, at every size (desktop, tablet, sideways
// phone). Simple always follows while the song plays, whatever the Pro Follow switch says; a hand move in
// Simple pauses following until the next Play and leaves the Pro switch as it was. The Simple roll keeps
// the playing step in sight: turning to the bar playing on a tablet or phone, scrolling a page at a time
// when zoomed in. Editing (a note drawn with one finger) does not pause following.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
  await page.evaluate(() => window.App.ui.app.store.set({ start: false }));
});
test.afterEach(async ({ page }, testInfo) => {
  await page.evaluate(() => { const a = window.App.ui.app; if (a.store.state.playing) a.transport.stop(); });
  expect(testInfo.errors_).toEqual([]);
});

const set = (page, s) => page.evaluate((x) => window.App.ui.app.store.set(x), s);
const state = (page, k) => page.evaluate((key) => window.App.ui.app.store.state[key], k);
const play = (page) => page.evaluate(() => window.App.ui.app.transport.play());
const layoutOf = (page) => page.evaluate(() => document.getElementById('app').dataset.layout);

// The song on screen played three times over: three positions of its first block, so the music moves
// from one position to the next while the test watches.
async function threePositions(page) {
  await page.evaluate(() => {
    const st = window.App.ui.app.store;
    const song = JSON.parse(JSON.stringify(st.state.song));
    song.positions = [song.positions[0], song.positions[0], song.positions[0]];
    st.set({ song: song, position: 0, row: 0 });
  });
}

// Whether the element is shown and lies inside the view's visible box.
function inView(page, sel, viewSel) {
  return page.evaluate(([s, v]) => {
    const el = [...document.querySelectorAll(s)].find((e) => !e.closest('[hidden]') && e.getBoundingClientRect().height > 0);
    const view = [...document.querySelectorAll(v)].find((e) => e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().height > 0);
    if (!el || !view) return false;
    const r = el.getBoundingClientRect(), b = view.getBoundingClientRect();
    return Math.min(r.right, b.right) - Math.max(r.left, b.left) >= 0 && Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top) >= 1;
  }, [sel, viewSel]);
}

test.describe('Simple always follows', () => {
  test('with the Pro switch off, the roll still turns to the block playing and keeps its playhead in sight', async ({ page }) => {
    test.setTimeout(90000);
    await threePositions(page);
    await set(page, { view: 'simple', stage: 'write', part: 'tune', follow: false });
    await play(page);
    for (const p of [1, 2]) {
      await expect.poll(() => state(page, 'playPosition'), { timeout: 40000 }).toBe(p);
      await expect.poll(() => state(page, 'position')).toBe(p);
      await expect.poll(() => inView(page, '.roll-playhead', '.roll')).toBe(true);
    }
    // The Pro switch is as the user left it.
    expect(await state(page, 'follow')).toBe(false);
  });

  test('a hand move pauses following until the next Play, and the Pro switch is unchanged', async ({ page }) => {
    test.setTimeout(90000);
    await threePositions(page);
    await set(page, { view: 'simple', stage: 'write', part: 'tune', follow: true });
    await play(page);
    await expect.poll(() => state(page, 'playRow')).not.toBe(null);
    const box = await page.locator('.roll').boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(0, 200);
    await expect.poll(() => state(page, 'simpleFollowPaused')).toBe(true);
    expect(await state(page, 'follow')).toBe(true);
    // Paused: the block on screen stays while the music moves on.
    await expect.poll(() => state(page, 'playPosition'), { timeout: 40000 }).toBe(1);
    expect(await state(page, 'position')).toBe(0);
    // The next Play resumes it.
    await page.evaluate(() => window.App.ui.app.transport.stop());
    await play(page);
    await expect.poll(() => state(page, 'simpleFollowPaused')).toBe(false);
    expect(await state(page, 'follow')).toBe(true);
  });

  test('Simple has no Follow switch', async ({ page }) => {
    await set(page, { view: 'simple', stage: 'write' });
    await expect(page.locator('[data-help="transport.follow"]:visible')).toHaveCount(0);
  });
});

test.describe('the Simple roll follows the step playing', () => {
  test('tablet and sideways phone: the bar shown is the bar playing', async ({ page }) => {
    test.setTimeout(60000);
    const layout = await layoutOf(page);
    test.skip(layout === 'desktop', 'the roll turns a bar at a time on a tablet or phone only');
    await set(page, { view: 'simple', stage: 'write', part: 'tune', follow: false, position: 0 });
    await play(page);
    // Into the second bar: the roll turns to it.
    await expect.poll(() => page.evaluate(() => {
      const s = window.App.ui.app.store.state;
      const per = window.App.ui.rollModel.stepsPerBar(s.song);
      return s.playRow !== null && Math.floor(s.playRow / per) >= 1;
    }), { timeout: 20000 }).toBe(true);
    await expect.poll(() => inView(page, '.roll-playhead', '.roll')).toBe(true);
    await expect.poll(() => page.locator('.block-bar-of').textContent()).not.toMatch(/^\D*1\D/);
  });

  test('zoomed in, at every size: the playhead stays in sight as it plays', async ({ page }) => {
    test.setTimeout(60000);
    await set(page, { view: 'simple', stage: 'write', part: 'tune', follow: true, position: 0 });
    await page.waitForTimeout(200);
    await page.evaluate(() => { for (let i = 0; i < 8; i++) window.App.ui.interact.zoomBy('simple-roll', 1.25, null); });
    await play(page);
    for (const s of [1, 3, 6]) {
      await page.waitForTimeout(s === 1 ? 1000 : 2000);
      if ((await state(page, 'playRow')) === null) break;
      await expect.poll(() => inView(page, '.roll-playhead', '.roll')).toBe(true);
    }
  });
});

test.describe('Pro: one Follow switch for every view, Notation and Tab included', () => {
  for (const [mode, own] of [['notation', '.notation-follow'], ['tab', '.tab-follow']]) {
    test(mode + ': its Follow button is the shared switch, both ways', async ({ page }) => {
      await set(page, { view: 'pro', stage: 'write', proLayout: 'standard', displayMode: mode, follow: true });
      // Pro on a phone has no toolbar row, its controls are in More (board phone-02): Tab's Follow there is
      // the More menu's Follow. Notation keeps its own button in its view at every size.
      if (mode === 'tab' && (await layoutOf(page)) === 'phone') {
        const more = async () => { await page.locator('.topbar .pro-more').click(); return page.locator('.pro-more-list .more-follow'); };
        await expect(await more()).toHaveAttribute('aria-checked', 'true');
        await page.locator('.pro-more-list .more-follow').click();
        expect(await state(page, 'follow')).toBe(false);
        await set(page, { follow: true });
        await expect(await more()).toHaveAttribute('aria-checked', 'true');
        await page.locator('.topbar .pro-more').click();
        await expect(page.locator('.pro-more-list')).not.toBeVisible();
        await set(page, { follow: false });
        await expect(await more()).toHaveAttribute('aria-checked', 'false');
        return;
      }
      const button = page.locator(own + ':visible').first();
      await expect(button).toHaveAttribute('aria-pressed', 'true');
      await button.click();
      expect(await state(page, 'follow')).toBe(false);
      // Turned on elsewhere (the shared switch), it shows on here.
      await set(page, { follow: true });
      await expect(button).toHaveAttribute('aria-pressed', 'true');
      await set(page, { follow: false });
      await expect(button).toHaveAttribute('aria-pressed', 'false');
    });
  }

  test('Split: a hand scroll in the score pauses the shared switch, and the next Play resumes it', async ({ page }) => {
    test.setTimeout(60000);
    const layout = await layoutOf(page);
    test.skip(layout === 'phone', 'Split is not a view of the phone layout');
    await threePositions(page);
    await set(page, { view: 'pro', stage: 'write', proLayout: 'standard', displayMode: 'split', follow: true });
    await play(page);
    await expect.poll(() => state(page, 'playRow')).not.toBe(null);
    const score = page.locator('.split .score').first();
    const box = await score.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(0, 300);
    await expect.poll(() => state(page, 'follow')).toBe(false);
    await page.evaluate(() => window.App.ui.app.transport.stop());
    await play(page);
    await expect.poll(() => state(page, 'follow')).toBe(true);
  });
});

// A song of `n` positions of its first block, zoomed so the views that show the whole song are wider
// than their box, and played from the start.
async function longSong(page, n) {
  await page.evaluate((count) => {
    const st = window.App.ui.app.store;
    const song = JSON.parse(JSON.stringify(st.state.song));
    const first = song.positions[0];
    song.positions = Array.from({ length: count }, () => first);
    st.set({ song: song, position: 0, row: 0 });
  }, n);
}
// Plays until the position playing is `at`, or the time runs out.
async function untilPosition(page, at, timeout) {
  await expect.poll(() => state(page, 'playPosition'), { timeout: timeout || 60000 }).toBeGreaterThanOrEqual(at);
}

test.describe('views that show the whole song keep the playing place in sight', () => {
  test('Simple Song stage: the blocks row scrolls with the line, a hand move pauses it until the next Play', async ({ page }) => {
    test.setTimeout(120000);
    await longSong(page, 12);
    await set(page, { view: 'simple', stage: 'song' });
    await page.waitForTimeout(300);
    await page.evaluate(() => { for (let i = 0; i < 10; i++) window.App.ui.interact.zoomBy('song-blocks', 1.25, null); });
    // Speed the song up so it crosses the row within the test: the fastest the song allows.
    await page.evaluate(() => { const st = window.App.ui.app.store; const s = JSON.parse(JSON.stringify(st.state.song)); s.speed = 1; st.set({ song: s }); });
    await play(page);
    for (const at of [2, 5]) {
      await untilPosition(page, at);
      await expect.poll(() => inView(page, '.song-playhead', '.song-grid')).toBe(true);
    }
    const box = await page.locator('.song-grid').boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + 20);
    await page.mouse.wheel(0, -2000);
    await expect.poll(() => state(page, 'simpleFollowPaused')).toBe(true);
    await page.waitForTimeout(600);
    const left = await page.evaluate(() => document.querySelector('.song-grid').scrollLeft);
    await page.waitForTimeout(2000);
    expect(await page.evaluate(() => document.querySelector('.song-grid').scrollLeft)).toBe(left);
  });

  test('Pro Arrange: the lanes board scrolls with the line', async ({ page }) => {
    test.setTimeout(120000);
    await longSong(page, 24);
    await set(page, { view: 'pro', stage: 'arrange', follow: true });
    await page.waitForTimeout(300);
    await page.evaluate(() => { for (let i = 0; i < 10; i++) window.App.ui.interact.zoomBy('arrange', 1.25, null); });
    await page.evaluate(() => { const st = window.App.ui.app.store; const s = JSON.parse(JSON.stringify(st.state.song)); s.speed = 1; st.set({ song: s }); });
    await play(page);
    for (const at of [3, 8]) {
      await untilPosition(page, at);
      await expect.poll(() => inView(page, '.lane-playhead', '.lanes-scroll')).toBe(true);
    }
  });

  test('Pro, the position list: the position playing is brought into sight', async ({ page }) => {
    test.setTimeout(120000);
    const layout = await layoutOf(page);
    test.skip(layout !== 'desktop', 'the Project panel is open beside the grid on a desktop only');
    await longSong(page, 200);
    await set(page, { view: 'pro', stage: 'write', proLayout: 'standard', displayMode: 'tracker', follow: true });
    const expand = page.getByRole('button', { name: 'Expand project panel' });
    if (await expand.isVisible()) await expand.click();
    await page.evaluate(() => { const st = window.App.ui.app.store; const s = JSON.parse(JSON.stringify(st.state.song)); s.speed = 1; st.set({ song: s }); });
    // Start far down the list, out of sight, as Play from here would.
    await page.evaluate(() => window.App.ui.interact.playFrom(150, 0));
    await untilPosition(page, 151);
    await expect.poll(() => inView(page, '.order-item.playing', '.project')).toBe(true);
  });
});

test.describe('Pro tracker: editing does not pause following', () => {
  test('the cursor moved while the song plays: following stays on and the playing row stays in sight', async ({ page }) => {
    test.setTimeout(60000);
    await threePositions(page);
    await set(page, { view: 'pro', stage: 'write', proLayout: 'standard', displayMode: 'tracker', follow: true, editMode: false });
    await page.evaluate(() => { const st = window.App.ui.app.store; const s = JSON.parse(JSON.stringify(st.state.song)); s.speed = 2; st.set({ song: s }); });
    await play(page);
    await expect.poll(() => state(page, 'playRow')).not.toBe(null);
    for (let i = 0; i < 4; i++) {
      const rows = await page.evaluate(() => window.App.ui.app.store.state.song.patterns[0].rows);
      const at = await state(page, 'playRow');
      // The cursor sent to the far end of the pattern from the playing row.
      await set(page, { row: at < rows / 2 ? rows - 1 : 0 });
      await page.waitForTimeout(150);
      expect(await state(page, 'follow')).toBe(true);
      await expect.poll(() => inView(page, '.tracker-row.playing', '.tracker')).toBe(true);
    }
  });

  test('into the next pattern: its playing row is in sight at once', async ({ page }) => {
    test.setTimeout(90000);
    await threePositions(page);
    await set(page, { view: 'pro', stage: 'write', proLayout: 'standard', displayMode: 'tracker', follow: true });
    await play(page);
    await expect.poll(() => state(page, 'playPosition'), { timeout: 40000 }).toBe(1);
    expect(await inView(page, '.tracker-row.playing', '.tracker')).toBe(true);
  });
});

// Every way of playing goes through one start (transport.begin), so each follows alike: Play from here,
// Play pattern with the loop on, and the song played through a pattern change.
const WAYS = [
  ['Play from here', async (page) => page.evaluate(() => window.App.ui.interact.playFrom(1, 8))],
  ['Play pattern, looped', async (page) => { await set(page, { loop: true }); await page.evaluate(() => window.App.ui.app.transport.playPattern()); }],
  ['Play the song', async (page) => play(page)],
];
const PRO_VIEWS = [
  ['tracker', { displayMode: 'tracker' }, '.tracker-row.playing', '.tracker'],
  ['Pro roll', { displayMode: 'roll' }, '.proroll-playhead', '.proroll'],
];
for (const [viewName, mode, sel, viewSel] of PRO_VIEWS) {
  for (const [wayName, start] of WAYS) {
    test('Pro ' + viewName + ', ' + wayName + ': with Follow on the playhead stays in sight at every size', async ({ page }) => {
      test.setTimeout(60000);
      await threePositions(page);
      await set(page, Object.assign({ view: 'pro', stage: 'write', proLayout: 'standard', follow: true, position: 0, row: 0 }, mode));
      await page.waitForTimeout(200);
      // Zoomed in, so the block is wider or taller than its view and following has work to do.
      await page.evaluate((name) => { for (let i = 0; i < 6; i++) window.App.ui.interact.zoomBy(name, 1.25, null); }, viewName === 'tracker' ? 'tracker' : 'pro-roll');
      await start(page);
      for (const wait of [1000, 2500, 4000]) {
        await page.waitForTimeout(wait);
        if ((await state(page, 'playRow')) === null) break;
        await expect.poll(() => inView(page, sel, viewSel), { message: viewName + ' ' + wayName }).toBe(true);
      }
    });
  }
}
