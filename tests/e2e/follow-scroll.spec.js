// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-015, UIX-026. Follow and the views that scroll with the song (docs/design/pro-grid.md
// section 9; help text BI). With Follow on, while a song longer than the view plays, each view
// keeps its playhead in view (after 1, 5 and 20 seconds); with Follow off nothing scrolls by
// itself. Scrolling a view by hand while playing pauses following until Follow is pressed again
// or playback starts again. The Timeline: its tracks scroll with the song; its roll shows the
// block playing on the chosen track, with the amber playhead at the same bar as the tracks';
// the roll opens on the block's notes, marks notes above or below the rows in view with a count,
// and says so when the block has no notes on that track. Played with a long imported PT3.
'use strict';
const fs = require('fs');
const path = require('path');
const { test, expect } = require('../helpers/clean-page.js');
const { reviewDir } = require('../helpers/review-dir.js');
const { startInPro } = require('../helpers/start-in-pro.js');
const { holdToolCancel } = require('../helpers/file-chooser.js');

startInPro(test);
// 40 positions of 64 rows: about four minutes, far longer than any view.
const LONG = path.join(__dirname, '..', 'golden', 'pt3', 'enchanted_woods.pt3');
const REVIEW = reviewDir();

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.addInitScript(() => { window.showOpenFilePicker = undefined; window.showSaveFilePicker = undefined; });
  await holdToolCancel(page);
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
});
test.afterEach(async ({ page }, testInfo) => {
  await page.evaluate(() => { const a = window.App.ui.app; if (a.store.state.playing) a.transport.stop(); });
  expect(testInfo.errors_).toEqual([]);
});

// D0k's route: File, Open (Import before it was folded into Open), a long .pt3; then Pro Write.
async function importLong(page) {
  // The browser's own file picker cannot be driven by a test: the ordinary file chooser is used.
  await page.evaluate(() => { window.showOpenFilePicker = undefined; });
  const waiting = page.waitForEvent('filechooser');
  await page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('menu', { name: 'File' }).getByRole('menuitem', { name: 'Open…' }).click();
  const chooser = await waiting;
  await chooser.setFiles({ name: 'enchanted_woods.pt3', mimeType: 'application/octet-stream', buffer: fs.readFileSync(LONG) });
  await expect.poll(() => page.evaluate(() => window.App.ui.app.store.state.song.positions.length), { timeout: 30000 }).toBe(40);
}
const set = (page, s) => page.evaluate((x) => window.App.ui.app.store.set(x), s);
const state = (page, k) => page.evaluate((key) => window.App.ui.app.store.state[key], k);
const play = (page) => page.evaluate(() => window.App.ui.app.transport.play());
const followButton = (page) => page.locator('.toolbar [data-help="transport.follow"]:visible, .transport [data-help="transport.follow"]:visible').first();

// Whether the element is shown and lies inside the view's visible box.
function inView(page, sel, viewSel) {
  return page.evaluate(([s, v]) => {
    const el = [...document.querySelectorAll(s)].find((e) => !e.closest('[hidden]') && e.getBoundingClientRect().width > 0);
    const view = [...document.querySelectorAll(v)].find((e) => e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().height > 0);
    if (!el || !view) return false;
    const r = el.getBoundingClientRect(), b = view.getBoundingClientRect();
    return Math.min(r.right, b.right) - Math.max(r.left, b.left) >= 1 && Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top) >= 1;
  }, [sel, viewSel]);
}
// Song time heard so far, in seconds, from the row playing.
function songSeconds(page) {
  return page.evaluate(() => {
    const s = window.App.ui.app.store.state;
    if (s.playRow === null) return 0;
    const m = window.App.ui.timelineModel || null;
    let rows = s.playRow;
    for (let p = 0; p < s.playPosition; p++) rows += s.song.patterns[s.song.positions[p]].rows;
    return rows * s.song.speed / (window.App.core.rateOf ? window.App.core.rateOf(s.song) : 50) + (m ? 0 : 0);
  });
}
async function untilSongTime(page, seconds) {
  await expect.poll(() => songSeconds(page), { timeout: (seconds + 10) * 1000, intervals: [250] }).toBeGreaterThanOrEqual(seconds);
}

test.describe('the Timeline with a long imported song', () => {
  test.beforeEach(async ({ page }) => {
    await importLong(page);
    await set(page, { view: 'pro', stage: 'write', proLayout: 'timeline', position: 0, row: 0, channel: 0 });
    await expect(page.locator('.timeline')).toBeVisible();
  });

  test('Follow on: the tracks scroll with the song, the roll shows the block playing, and the two playheads are at the same bar after 1, 5 and 20 seconds', async ({ page }, testInfo) => {
    test.setTimeout(90000);
    await set(page, { follow: true });
    await play(page);
    for (const at of [1, 5, 20]) {
      await untilSongTime(page, at);
      expect(await inView(page, '.timeline-playhead', '.timeline-scroll'), 'tracks playhead in view at ' + at + ' s').toBe(true);
      expect(await inView(page, '.timeline-roll-playhead', '.timeline-roll-grid'), 'roll playhead in view at ' + at + ' s').toBe(true);
      const same = await page.evaluate(() => {
        const s = window.App.ui.app.store.state;
        const m = window.App.ui.timelineModel;
        const tracks = Number(document.querySelector('.timeline-playhead').getAttribute('data-song-row'));
        const roll = Number(document.querySelector('.timeline-roll-playhead').getAttribute('data-song-row'));
        const block = window.App.ui.songModel.blocks(s.song)[window.App.ui.songModel.blockAt(s.song, s.playPosition)];
        const name = window.App.ui.songModel.blockName(s.song, block);
        return { bars: [Math.floor(tracks / m.perBar(s.song)), Math.floor(roll / m.perBar(s.song))], title: document.querySelector('.timeline-roll-title').textContent, name, at: s.position, playing: s.playPosition };
      });
      expect(same.bars[0], 'same bar at ' + at + ' s').toBe(same.bars[1]);
      expect(same.at).toBe(same.playing);
      expect(same.title.startsWith(same.name + ' ')).toBe(true);
    }
    expect(await page.evaluate(() => document.querySelector('.timeline-scroll').scrollLeft)).toBeGreaterThan(0);
    if (testInfo.project.name === 'folder-chromium') {
      await page.screenshot({ path: path.join(REVIEW, 'timeline-follow-playing.png') });
    }
  });

  test('Follow off: nothing scrolls by itself and the roll stays on the chosen block', async ({ page }) => {
    test.setTimeout(60000);
    await set(page, { follow: false });
    const title = await page.locator('.timeline-roll-title').textContent();
    await play(page);
    await untilSongTime(page, 12);
    expect(await page.evaluate(() => document.querySelector('.timeline-scroll').scrollLeft)).toBe(0);
    expect(await state(page, 'position')).toBe(0);
    await expect(page.locator('.timeline-roll-title')).toHaveText(title);
  });

  test('scrolling the tracks by hand while playing pauses following until Follow is pressed, or play starts again', async ({ page }) => {
    test.setTimeout(90000);
    await set(page, { follow: true });
    await play(page);
    await untilSongTime(page, 2);
    const box = await page.locator('.timeline-scroll').boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(600, 0);
    await expect.poll(() => state(page, 'follow')).toBe(false);
    await expect(followButton(page)).toHaveAttribute('aria-pressed', 'false');
    await page.waitForTimeout(600); // Firefox scrolls a wheel turn smoothly: let it end
    const left = await page.evaluate(() => document.querySelector('.timeline-scroll').scrollLeft);
    const pos = await state(page, 'position');
    await page.waitForTimeout(2500);
    expect(await page.evaluate(() => document.querySelector('.timeline-scroll').scrollLeft)).toBe(left);
    expect(await state(page, 'position')).toBe(pos);
    // Follow pressed again: following again.
    await followButton(page).click();
    await expect(followButton(page)).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => inView(page, '.timeline-playhead', '.timeline-scroll')).toBe(true);
    // Paused by hand, then play starts again: following again.
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(-600, 0);
    await expect.poll(() => state(page, 'follow')).toBe(false);
    await page.evaluate(() => window.App.ui.app.transport.stop());
    await play(page);
    await expect.poll(() => state(page, 'follow')).toBe(true);
    // Follow turned off by its button is not turned on by play.
    await followButton(page).click();
    await page.evaluate(() => window.App.ui.app.transport.stop());
    await play(page);
    await page.waitForTimeout(300);
    expect(await state(page, 'follow')).toBe(false);
  });

  test('the roll opens on the block\'s notes: every note is in view or counted at the edge it is past', async ({ page }) => {
    test.setTimeout(60000);
    const clips = await page.locator('.timeline-clip').count();
    expect(clips).toBeGreaterThan(10);
    for (let i = 0; i < clips; i += 3) {
      const clip = page.locator('.timeline-clip').nth(i);
      await clip.scrollIntoViewIfNeeded();
      await clip.click({ position: { x: 6, y: 6 } });
      const r = await page.evaluate(() => {
        const body = document.querySelector('.timeline-roll-body').getBoundingClientRect();
        const notes = [...document.querySelectorAll('.timeline-roll-note')];
        const shown = notes.filter((e) => { const b = e.getBoundingClientRect(); return b.bottom > body.top + 1 && b.top < body.bottom - 1; }).length;
        const count = (sel) => { const e = document.querySelector(sel); return e && !e.hidden ? Number(e.getAttribute('data-count')) : 0; };
        const empty = document.querySelector('.timeline-roll-empty');
        return { all: notes.length, shown, above: count('.timeline-roll-more.above'), below: count('.timeline-roll-more.below'), empty: !!empty && !empty.hidden };
      });
      if (r.all === 0) { expect(r.empty, 'clip ' + i + ': an empty block says so').toBe(true); continue; }
      expect(r.empty).toBe(false);
      expect(r.shown, 'clip ' + i + ': notes in view').toBeGreaterThan(0);
      expect(r.shown + r.above + r.below, 'clip ' + i + ': every note in view or counted').toBe(r.all);
    }
  });

  test('notes past the rows in view are marked with a count; the mark scrolls to them', async ({ page }) => {
    // A block with a low run and a high run five octaves apart: they cannot both fit.
    await page.evaluate(() => {
      window.App.ui.app.store.edit((sg) => {
        const p = sg.patterns[sg.positions[0]];
        p.channels['1A'] = p.channels['1A'].map(() => null);
        for (let r = 0; r < 8; r++) p.channels['1A'][r * 2] = { note: 24 + r, sample: 0, volume: 15 };
        for (let r = 0; r < 4; r++) p.channels['1A'][32 + r * 2] = { note: 96 + r, sample: 0, volume: 15 };
        return true;
      }, null);
    });
    await set(page, { position: 1 });
    await set(page, { position: 0, channel: 0 });
    const above = page.locator('.timeline-roll-more.above');
    await expect(above).toBeVisible();
    await expect(above).toHaveText('4 higher');
    await expect(above).toHaveAttribute('data-help-tip', '4 notes above the rows shown: scroll up');
    await expect(page.locator('.timeline-roll-more.below')).toBeHidden();
    await above.click();
    await expect(page.locator('.timeline-roll-more.below')).toHaveText('8 lower');
    await expect(above).toBeHidden();
  });

  test('a block with no notes on the track says so in one line', async ({ page }) => {
    await page.evaluate(() => {
      window.App.ui.app.store.edit((sg) => { const p = sg.patterns[sg.positions[0]]; p.channels['1A'] = p.channels['1A'].map(() => null); return true; }, null);
    });
    await set(page, { position: 1 });
    await set(page, { position: 0, channel: 0 });
    const line = page.locator('.timeline-roll-empty');
    await expect(line).toBeVisible();
    await expect(line).toHaveText(/^No notes in this block on A\b.*\.$/);
    await expect(page.locator('.timeline-roll-note')).toHaveCount(0);
    await expect(page.locator('.timeline-roll-more:visible')).toHaveCount(0);
  });

  test('the tracks\' playhead is amber, and the roll names a block as the tracks do', async ({ page }) => {
    await play(page);
    const colours = await page.evaluate(() => {
      const probe = document.createElement('span');
      probe.style.color = 'var(--accent)';
      document.getElementById('app').appendChild(probe);
      const accent = getComputedStyle(probe).color;
      probe.remove();
      return { accent, tracks: getComputedStyle(document.querySelector('.timeline-playhead')).backgroundColor, roll: getComputedStyle(document.querySelector('.timeline-roll-playhead')).backgroundColor };
    });
    expect(colours.tracks).toBe(colours.accent);
    expect(colours.roll).toBe(colours.accent);
    await page.evaluate(() => window.App.ui.app.transport.stop());
    for (const i of [0, 3, 7]) {
      const clip = page.locator('.timeline-lane[data-track="A"] .timeline-clip').nth(i);
      const name = (await clip.locator('.timeline-clip-name').textContent()).replace(/ x\d+$/, '').replace(/ \S+ \d+ times$/, '');
      await clip.scrollIntoViewIfNeeded();
      await clip.click({ position: { x: 6, y: 6 } });
      expect((await page.locator('.timeline-roll-title').textContent()).startsWith(name + ' ')).toBe(true);
    }
  });

  // An imported song's blocks are named in the order first heard; Pro shows
  // the pattern number beside the name.
  test('the imported song\'s blocks are numbered in the order they are first played, the pattern number beside', async ({ page }) => {
    const seen = await page.evaluate(() => {
      const s = window.App.ui.app.store.state.song;
      const firsts = [];
      s.positions.forEach((p) => { if (firsts.indexOf(p) === -1) firsts.push(p); });
      return { firsts, first: s.positions[0] };
    });
    // Some pattern is first heard out of its number's order, so the two numberings differ.
    expect(seen.firsts.some((p, i) => p !== i), JSON.stringify(seen.firsts)).toBe(true);
    const clips = page.locator('.timeline-lane[data-track="A"] .timeline-clip .timeline-clip-name');
    await expect(clips.first()).toHaveText(/^Block 1( |$)/);
    const hex = (n) => n.toString(16).toUpperCase().padStart(2, '0');
    await expect(page.locator('.timeline-roll-title')).toHaveText(new RegExp('^Block 1 \\u00b7 Pattern ' + hex(seen.first) + ' \\u00b7 '));
    // Each pattern's name is its place among the first plays.
    const names = await page.evaluate(() => {
      const sm = window.App.ui.songModel, s = window.App.ui.app.store.state.song;
      return sm.blocks(s).map((b) => [b.pattern, sm.blockName(s, b)]);
    });
    for (const [p, name] of names) expect(name).toBe('Block ' + (seen.firsts.indexOf(p) + 1));
  });
});

// Follow is on when the app first starts; the user's choice is remembered.
test('Follow is on at first start, and the choice is remembered when the app opens again', async ({ page }) => {
  await set(page, { view: 'pro', stage: 'write', proLayout: 'standard', displayMode: 'tracker' });
  expect(await state(page, 'follow')).toBe(true);
  await expect(followButton(page)).toHaveAttribute('aria-pressed', 'true');
  await followButton(page).click();
  expect(await state(page, 'follow')).toBe(false);
  await page.waitForTimeout(300);   // the settings are written a moment later
  await page.reload();
  await page.evaluate(() => window.App.ui.app.ready);
  expect(await state(page, 'follow')).toBe(false);
  await set(page, { view: 'pro', stage: 'write', proLayout: 'standard', displayMode: 'tracker' });
  await expect(followButton(page)).toHaveAttribute('aria-pressed', 'false');
  await followButton(page).click();
  await page.waitForTimeout(300);
  await page.reload();
  await page.evaluate(() => window.App.ui.app.ready);
  expect(await state(page, 'follow')).toBe(true);
});

// The other views with a Follow: the playhead stays in view as the song plays on.
const VIEWS = [
  ['Tracker', { proLayout: 'standard', displayMode: 'tracker' }, '.tracker-row.playing', '.tracker', null],
  ['Classic', { proLayout: 'classic', displayMode: 'tracker' }, '.tracker-row.playing', '.tracker', null],
  ['Piano roll', { proLayout: 'standard', displayMode: 'roll' }, '.proroll-playhead', '.proroll', null],
  ['Notation', { proLayout: 'standard', displayMode: 'notation' }, '.score-playhead', '.score:not(.tab-score)', '.notation-follow'],
  ['Tab', { proLayout: 'standard', displayMode: 'tab' }, '.score-playhead', '.tab-score', '.tab-follow'],
];
for (const [name, layout, sel, viewSel, ownFollow] of VIEWS) {
  test(name + ': with Follow on the playhead stays in view after 1, 5 and 20 seconds; a hand scroll pauses following', async ({ page }) => {
    test.setTimeout(90000);
    await importLong(page);
    await set(page, Object.assign({ view: 'pro', stage: 'write', position: 0, row: 0, channel: 0, follow: true }, layout));
    await page.waitForTimeout(300);
    await play(page);
    for (const at of [1, 5, 20]) {
      await untilSongTime(page, at);
      await expect.poll(() => inView(page, sel, viewSel), { message: name + ' playhead in view at ' + at + ' s', timeout: 2000 }).toBe(true);
    }
    // A hand scroll pauses following: the view stays where the user put it.
    const scroller = await page.evaluate((v) => {
      const list = [...document.querySelectorAll(v)].filter((e) => e.getBoundingClientRect().width > 0);
      const el = list.map((e) => [e, ...e.querySelectorAll('*')]).flat().find((e) => e.scrollHeight > e.clientHeight + 4 || e.scrollWidth > e.clientWidth + 4);
      if (!el) return null;
      el.setAttribute('data-probe-scroll', '1');
      return true;
    }, viewSel);
    // A view whose block fits needs no scrolling, and has none to pause.
    if (!scroller) return;
    const target = page.locator('[data-probe-scroll]');
    const b = await target.boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.wheel(0, -400);
    if (ownFollow) await expect(page.locator(ownFollow + ':visible').first()).toHaveAttribute('aria-pressed', 'false');
    else await expect.poll(() => state(page, 'follow')).toBe(false);
    await page.waitForTimeout(600); // Firefox scrolls a wheel turn smoothly: let it end
    const place = await target.evaluate((e) => e.scrollTop + ',' + e.scrollLeft);
    await page.waitForTimeout(3000);
    expect(await target.evaluate((e) => e.scrollTop + ',' + e.scrollLeft), name + ' does not scroll by itself while paused').toBe(place);
  });
}
