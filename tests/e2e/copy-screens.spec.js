// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-010, SND-020, SND-021, SND-022, BGN-002, BGN-005, UIX-016, NFR-006.
// Simple view slice 5b, part 2 (boards desktop-28, tablet-20, tablet-21,
// phone-26 to phone-28; help text W.2): Copy a sound's screens. A sound file
// is opened (or the microphone used), the strip shows every note and hit,
// one is chosen and its edges trimmed, Take from the recording changes what
// is marked, both sounds can be heard, How close is shown, and the copy is
// used for the part or kept in My sounds.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { PLATFORM } = require('../helpers/e2e-sets.js');
const { makeWav } = require('../helpers/wav-file.js');

const WAV = makeWav();

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  test.skip(await page.evaluate(() => document.getElementById('app').dataset.layout) !== 'desktop', 'desktop layout only');
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('my-sounds', [])));
  // Keeping in this browser was said yes to (the question is tested in my-sounds.spec.js).
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('my-sounds-store', 'yes')));
  await page.evaluate(() => window.App.ui.app.store.set({ start: false }));
  await page.evaluate(() => {
    const song = window.App.core.createSong({ rows: 32 });
    song.key = { fifths: 0, mode: 'minor' };
    window.App.ui.app.store.setSong(song);
  });
  await page.getByRole('navigation', { name: 'Workspace' }).getByRole('button').filter({ hasText: 'Sounds' }).click();
  await expect(page.locator('section.sounds .sound-card').first()).toBeVisible();
  await page.locator('section.sounds .make-way', { hasText: 'Copy a sound' }).click();
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const stage = (page) => page.locator('section.sounds');
const center = (page) => stage(page).locator('.make-main');
const side = (page) => stage(page).locator('.make-side');
const marks = (page) => center(page).locator('.copy-mark');
const closeNow = (page) => center(page).locator('.copy-close-value').textContent();
const chosen = (page) => page.evaluate(() => { const s = window.App.ui.app.store.state.song; return window.App.core.holdsPartSounds(s) ? window.App.core.partSoundsOf(s) : undefined; });
async function openFile(page, bytes, name) {
  await stage(page).locator('.copy-file').setInputFiles({ name: name || 'guitar-riff.wav', mimeType: 'audio/wav', buffer: bytes || WAV });
}

test('before a recording there are only the two ways in, and nothing to use or keep', async ({ page }) => {
  await expect(stage(page).getByRole('button', { name: 'Open a recording' })).toBeVisible();
  await expect(stage(page).getByRole('button', { name: 'Record', exact: true })).toBeVisible();
  await expect(center(page).locator('.copy-step').first()).toBeHidden();
  await expect(center(page).getByRole('button', { name: 'Use it for the Tune' })).toBeHidden();
  await expect(side(page).getByRole('button', { name: 'Brighter' })).toBeHidden();
  // The analysis is not loaded until a recording is brought in (NFR-008).
  expect(await page.evaluate(() => !!(window.App.analysis && window.App.analysis.findNotes))).toBe(false);
});

test('opening a recording marks every note and hit, chooses the first and shows how close the copy is', PLATFORM, async ({ page }) => {
  await openFile(page);
  await expect(marks(page)).toHaveCount(3);
  await expect(marks(page).locator('.copy-mark-label')).toHaveText(['A3', 'E4', 'hit']);
  await expect(marks(page).nth(0)).toHaveAttribute('aria-pressed', 'true');
  await expect(center(page).locator('.copy-found')).toHaveText('guitar-riff.wav · 1.8 s · 3 notes and hits found');
  await expect(center(page).locator('.copy-play[data-play="recording"] .copy-play-detail')).toContainText('A3');
  await expect(center(page).locator('.copy-play[data-play="ours"]')).toBeVisible();
  const pc = Number((await closeNow(page)).replace('%', ''));
  expect(pc).toBeGreaterThan(0);
  expect(pc).toBeLessThanOrEqual(100);
  await expect(center(page).locator('.copy-close')).toHaveAttribute('aria-valuenow', String(pc));
  await expect(center(page).getByRole('button', { name: 'Use it for the Tune' })).toBeVisible();
  await expect(center(page).getByRole('button', { name: 'Keep in My sounds' })).toBeVisible();
  await expect(side(page).getByRole('button', { name: 'Brighter' })).toBeVisible();
});

test('clicking another note copies it; Use it for the Tune puts a sound the song accepts on the part', async ({ page }) => {
  await openFile(page);
  await marks(page).nth(1).click();
  await expect(marks(page).nth(1)).toHaveAttribute('aria-pressed', 'true');
  await expect(center(page).locator('.copy-play[data-play="recording"] .copy-play-detail')).toContainText('E4');
  await center(page).getByRole('button', { name: 'Use it for the Tune' }).click();
  const tune = (await chosen(page)).tune;
  expect(tune.name).toBeTruthy();
  expect(await page.evaluate(() => window.App.core.validateSong(window.App.ui.app.store.state.song).errors)).toEqual([]);
});

test('a hit is copied too, and Follow this note is not offered for it', async ({ page }) => {
  await openFile(page);
  await marks(page).nth(2).click();
  await expect(center(page).locator('.copy-take[data-take="follow"]')).toBeDisabled();
  await expect(center(page).locator('.copy-play[data-play="ours"] .copy-play-detail')).toBeVisible();
  await marks(page).nth(0).click();
  await expect(center(page).locator('.copy-take[data-take="follow"]')).toBeEnabled();
});

test('dragging an edge or pressing the arrow keys trims the part, and the copy is made again', async ({ page }) => {
  await openFile(page);
  const end = center(page).locator('.copy-handle[data-edge="end"]');
  await expect(end).toBeVisible();
  const before = Number(await end.getAttribute('aria-valuenow'));
  await end.focus();
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowLeft');
  const after = Number(await end.getAttribute('aria-valuenow'));
  expect(after).toBeLessThan(before);
  // A drag moves it too.
  const box = await end.boundingBox();
  const strip = await center(page).locator('.copy-strip').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(strip.x + strip.width * 0.5, box.y + box.height / 2, { steps: 4 });
  await page.mouse.up();
  const dragged = Number(await end.getAttribute('aria-valuenow'));
  expect(dragged).toBeGreaterThan(after);
  await expect(center(page).locator('.copy-play[data-play="ours"]')).toBeVisible();
  // The start edge cannot pass the end.
  const start = center(page).locator('.copy-handle[data-edge="start"]');
  await start.focus();
  for (let i = 0; i < 80; i++) await page.keyboard.press('ArrowRight');
  expect(Number(await start.getAttribute('aria-valuenow'))).toBeLessThan(Number(await end.getAttribute('aria-valuenow')));
});

test('Take from the recording: The drums and The tune re-mark it; Everything brings the notes back', async ({ page }) => {
  await openFile(page);
  await center(page).locator('.copy-take[data-take="drums"]').click();
  await expect(center(page).locator('.copy-take[data-take="drums"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(marks(page).first()).toBeVisible();
  const kinds = await marks(page).evaluateAll((els) => els.map((e) => e.getAttribute('data-kind')));
  expect(kinds).toContain('hit');
  await center(page).locator('.copy-take[data-take="everything"]').click();
  await expect(marks(page)).toHaveCount(3);
  await center(page).locator('.copy-take[data-take="tune"]').click();
  await expect(center(page).locator('.copy-take[data-take="tune"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(marks(page).first()).toBeVisible();
});

test('Follow this note follows the chosen note through the recording', async ({ page }) => {
  await openFile(page);
  await center(page).locator('.copy-take[data-take="follow"]').click();
  await expect(center(page).locator('.copy-take[data-take="follow"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(marks(page).first()).toBeVisible();
});

test('Listen to both plays the recording and then the chip copy, as sound', async ({ page }) => {
  await page.evaluate(() => {
    window.__played = [];
    const make = window.AudioContext.prototype.createBufferSource;
    window.AudioContext.prototype.createBufferSource = function () {
      const s = make.call(this);
      const start = s.start.bind(s);
      s.start = (...a) => { window.__played.push(s.buffer.length / s.buffer.sampleRate); return start(...a); };
      return s;
    };
  });
  await openFile(page);
  await expect(marks(page)).toHaveCount(3);
  await center(page).locator('.copy-play[data-play="recording"]').click();
  await expect.poll(() => page.evaluate(() => window.__played.length)).toBeGreaterThanOrEqual(1);
  await center(page).locator('.copy-play[data-play="ours"]').click();
  await expect.poll(() => page.evaluate(() => window.__played.length)).toBeGreaterThanOrEqual(2);
  const lengths = await page.evaluate(() => window.__played);
  lengths.forEach((s) => expect(s).toBeGreaterThan(0.03));
});

test('Describe it and Shape it change the copy, and Keep in My sounds keeps it', async ({ page }) => {
  await openFile(page);
  await expect(marks(page)).toHaveCount(3);
  await side(page).getByRole('button', { name: 'Brighter' }).click();
  await side(page).getByRole('button', { name: 'Longer' }).click();
  await center(page).getByRole('button', { name: 'Keep in My sounds' }).click();
  const mine = await page.evaluate(() => window.App.platform.ready().then((a) => a.getSetting('my-sounds')));
  expect(mine.length).toBe(1);
  expect(await page.evaluate((s) => window.App.core.soundErrors(s), mine[0].sound)).toEqual([]);
});

test('a file that is not sound, and a recording with no sound, are told in plain words', PLATFORM, async ({ page }) => {
  await openFile(page, Buffer.from([1, 2, 3, 4, 5, 6, 7, 8, 9]), 'notes.txt');
  await expect(center(page).locator('.copy-message')).toContainText("can't be read as sound");
  await expect(center(page).locator('.copy-step').first()).toBeHidden();
  await openFile(page, makeWav([], 1), 'quiet.wav');
  await expect(center(page).locator('.copy-message')).toContainText('No notes or hits');
});

test('the microphone: Record starts it, Stop copies what it heard; a refusal says why', async ({ page }) => {
  await page.evaluate(() => window.App.load('analysis'));
  await page.evaluate(() => {
    window.__refuse = true;
    window.App.platform.recordMicrophone = () => (window.__refuse ? Promise.reject(Object.assign(new Error('no'), { reason: 'refused' })) : window.__fake());
  });
  await stage(page).getByRole('button', { name: 'Record', exact: true }).click();
  await expect(center(page).locator('.copy-message')).toContainText('was not allowed to use the microphone');
  // Now a microphone that heard the test file.
  const samples = await page.evaluate(async (bytes) => {
    const read = await window.App.platform.decodeRecording(new Uint8Array(bytes).buffer);
    return Array.from(read.channels[0]);
  }, Array.from(WAV));
  await page.evaluate((s) => {
    window.__refuse = false;
    window.__fake = () => Promise.resolve({ rate: 44100, level: () => 0.4, stop: () => Promise.resolve({ channels: [new Float32Array(s)], rate: 44100 }) });
  }, samples);
  await stage(page).getByRole('button', { name: 'Record', exact: true }).click();
  await expect(stage(page).getByRole('button', { name: 'Stop', exact: true })).toBeVisible();
  await expect(stage(page).locator('.copy-meter')).toBeVisible();
  await stage(page).getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(marks(page)).toHaveCount(3);
  await expect(center(page).locator('.copy-found')).toContainText('Microphone');
});

test('leaving Copy a sound clears it; coming back starts empty', async ({ page }) => {
  await openFile(page);
  await expect(marks(page)).toHaveCount(3);
  await stage(page).locator('.make-way', { hasText: 'Blend two' }).click();
  await stage(page).locator('.make-way', { hasText: 'Copy a sound' }).click();
  await expect(center(page).locator('.copy-step').first()).toBeHidden();
  await expect(center(page).getByRole('button', { name: 'Use it for the Tune' })).toBeHidden();
});

// Board fixes (desktop-28): what is on the page, where, and how it is drawn.
const css = (page, sel, prop) => page.locator(sel).first().evaluate((el, p) => getComputedStyle(el)[p], prop);

test('the part is the one Sounds shows: no Use for chooser while a sound is made', async ({ page }) => {
  await expect(stage(page).getByRole('radiogroup', { name: 'Use for' })).toBeHidden();
  await stage(page).locator('.make-way', { hasText: 'New from scratch' }).click();
  await expect(stage(page).getByRole('radiogroup', { name: 'Use for' })).toBeHidden();
  await expect(stage(page).getByRole('button', { name: 'Use it for the Tune' })).toBeVisible();
});

test('Open a recording and Record sit in the header bar, at the right of the title, and Record shows its red dot', async ({ page }) => {
  const head = await stage(page).locator('.sounds-head').boundingBox();
  const title = await stage(page).locator('.sounds-title').boundingBox();
  for (const name of ['Open a recording', 'Record']) {
    const b = await stage(page).getByRole('button', { name, exact: true }).boundingBox();
    expect(b.y).toBeGreaterThanOrEqual(head.y);
    expect(b.y + b.height).toBeLessThanOrEqual(head.y + head.height + 1);
    expect(b.x).toBeGreaterThan(title.x + title.width);
  }
  const dot = await stage(page).locator('.copy-record svg').evaluate((el) => getComputedStyle(el).color);
  expect(dot).toBe(await page.evaluate(() => { const e = document.createElement('i'); e.style.color = 'var(--danger)'; document.getElementById('app').appendChild(e); const c = getComputedStyle(e).color; e.remove(); return c; }));
});

test('steps 1 and 2 are not boxed; Take from the recording is one line; the chips have small corners', async ({ page }) => {
  await openFile(page);
  await expect(marks(page)).toHaveCount(3);
  for (const n of [0, 1]) {
    const step = center(page).locator('.copy-step').nth(n);
    expect(await step.evaluate((el) => getComputedStyle(el).borderTopWidth)).toBe('0px');
  }
  const label = await center(page).locator('.copy-take-label').boundingBox();
  const group = await center(page).locator('.copy-take-row').boundingBox();
  const file = await center(page).locator('.copy-found').boundingBox();
  const mid = (b) => b.y + b.height / 2;
  expect(Math.abs(mid(label) - mid(group))).toBeLessThan(6);
  expect(Math.abs(mid(file) - mid(group))).toBeLessThan(6);
  expect(label.x + label.width).toBeLessThanOrEqual(group.x);
  expect(group.x + group.width).toBeLessThanOrEqual(file.x);
  expect(await css(page, '.copy-take', 'borderTopLeftRadius')).not.toBe('999px');
  expect(parseFloat(await css(page, '.describe-word', 'borderTopLeftRadius'))).toBe(6);
  // The chip's card has no coloured frame, at rest or while it plays.
  await center(page).locator('.copy-play[data-play="ours"]').evaluate((el) => el.classList.add('playing'));
  const frame = (sel) => center(page).locator(sel).evaluate((el) => getComputedStyle(el).borderTopColor);
  expect(await frame('.copy-play[data-play="ours"]')).toBe(await frame('.copy-play[data-play="recording"]'));
});

test('Check my song is at the right end of the tab row, apart from Share', async ({ page }) => {
  const check = await page.getByRole('button', { name: 'Check my song' }).boundingBox();
  const share = await page.locator('.simple-tabs .stage-tab', { hasText: 'Share' }).boundingBox();
  expect(check.x).toBeGreaterThan(share.x + share.width + 100);
  expect(check.x + check.width).toBeGreaterThan(page.viewportSize().width - 40);
});

test('Blend two is a panel on a desktop: this sound, another sound, how much of each', async ({ page }) => {
  await openFile(page);
  await expect(marks(page)).toHaveCount(3);
  const panel = side(page).locator('.make-blend-panel');
  await expect(panel).toBeVisible();
  await expect(panel).toContainText('Blend two');
  await expect(panel).toContainText('100 · 0');
  const before = await chosen(page);
  await panel.locator('.make-side-mix').fill('30');
  await expect(panel).toContainText('70 · 30');
  await expect(side(page).locator('.make-blend-link')).toBeHidden();
  expect(await chosen(page)).toEqual(before);
});

test('the status line says how to pick a note until one is picked, then says what the sound needs', async ({ page }) => {
  const status = page.locator('footer.status .status-hint');
  await expect(status).toHaveText('Click a note in the recording to copy it · Describe it and Shape it change the copy');
  await openFile(page);
  await expect(marks(page)).toHaveCount(3);
  await expect(status).toHaveText('Describe it and Shape it change the sound · Use it when you like it');
});

test('Play is the filled green button at rest and the Keys box has its Record choice with a red dot', async ({ page }) => {
  const play = page.locator('.transport [data-help="transport.play"]');
  expect(await play.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(111, 208, 140)');
  const dot = page.locator('.transport .keys-record .keys-dot');
  expect(await dot.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(242, 139, 130)');
});

test('the selected mark keeps its label in view: nothing paints over it', async ({ page }) => {
  await openFile(page);
  await expect(marks(page)).toHaveCount(3);
  for (const i of [0, 1, 2]) {
    await marks(page).nth(i).click();
    const label = marks(page).nth(i).locator('.copy-mark-label');
    await expect(label).toBeVisible();
    const top = await label.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return hit === el;
    });
    expect(top, 'mark ' + i).toBe(true);
    // The tinted part box and the edge handles are drawn after the marks, so
    // the label must be raised above them to be seen.
    const above = await label.evaluate((el) => {
      const z = (e) => { const v = parseInt(getComputedStyle(e).zIndex, 10); return isNaN(v) ? 0 : v; };
      return z(el) > z(document.querySelector('.copy-part')) && z(el) > z(document.querySelector('.copy-handle'));
    });
    expect(above, 'raised ' + i).toBe(true);
  }
});
