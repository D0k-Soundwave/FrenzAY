// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-024. Heard as you change it, in a real browser with real sound,
// driven through the app's own controls: while the song plays, a note on the
// roll, a drum hit, a beat, Undo and Redo, the tempo, a part's sound, Copy
// block, Repeats from, a part's Mute, the chip's spread, AY to YM and a note
// typed in the Pro grid are each handed to the player while it plays: no
// Stop, the frames playing are the song's within one frame of the change, and
// the count of frames heard never goes back. The same rules, frame by frame,
// are in tests/unit/ui/heard-while-playing.test.js.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { PACED } = require('../helpers/e2e-sets.js');

// Within one frame, counted by the player's own reports of each frame it
// begins: when the change begins, frame n is sounding; frame n + 1 may
// already be on its way; the frame after that must be the new song's. So the
// first frame of the new frames is at most n + 2. (A limit in milliseconds
// would also count how busy the computer is: in Firefox the same change took
// 8 to 12 ms alone and 20 ms with four test browsers running [M, 3 December
// 2026].)
// Frame n is found on the audio clock: the last frame whose report says it
// began (its audio time) at or before the audio time when the change began.
// The page receives those reports late while it is busy: a frame begun 1 to
// 12 ms before a drum click was received about 20 ms after it, so counting by
// what the page had received made n one frame too early and the same change
// read one frame later than it sounded [M, folder Chrome, 8 runs, 4 December 2026].
// Firefox's page does not move its audio clock while a task runs: read during
// the click it gave the time from before the task began, and readings taken
// just after the task were 11 to 23 ms further on than the page time since
// explains [M, web Firefox, 8 runs, 4 December 2026]. So the audio time when
// the change began is the latest of that reading and each later reading less
// the page time since. A reading is never ahead of the audio clock; Firefox's
// clock moves in steps of 512 samples (10.7 ms at 48 kHz [M, the same runs]),
// so this is at most one such step ahead, about half a frame.
// Every test held to this limit is tagged @paced: with eight test browsers at
// once, Firefox took 51 ms to hand a tempo change over and the new frames
// came 4 frames after it, and the part's sound and Copy block tests failed the
// same way in that run [M, release set, 8 workers, 5 December 2026]. That is
// the load of the run, not the app; the one-worker pass judges them, with the
// limit unchanged. The spread and AY to YM test makes a new player and is not
// held to it.
const MOST_FRAMES_AFTER = 2;

// Watches the player and the store from inside the page.
function install() {
  const App = window.App;
  const H = window.__H = { log: [], heard: [], mark: 0, heardMark: 0, request: null, contexts: [] };
  // The audio contexts the player makes, for the audio clock when a change begins.
  const Context = window.AudioContext;
  window.AudioContext = class extends Context { constructor(...a) { super(...a); H.contexts.push(this); } };
  const audioTime = () => (H.contexts.length ? H.contexts[H.contexts.length - 1].currentTime : null);
  // Audio clock readings for 30 ms after a change, each with its page time.
  const readLater = (e) => {
    const look = () => {
      e.later.push({ t: performance.now(), at: audioTime() });
      if (e.later.length < 8) setTimeout(look, 4);
    };
    setTimeout(look, 0);
  };
  const audioAtChange = (e) => e.later.reduce((most, x) => (x.at === null ? most : Math.max(most, x.at - (x.t - e.t) / 1000)), e.at);
  const real = App.engine.createPlayer;
  App.engine.createPlayer = function (o) {
    const p = real(o);
    const id = H.log.filter((e) => e.type === 'made').length + 1;
    H.log.push({ t: performance.now(), type: 'made', player: id });
    const play = p.play, replace = p.replace, stop = p.stop, close = p.close;
    p.play = function (frames, settings) { H.log.push({ t: performance.now(), type: 'play', player: id, frames, settings: settings || {} }); return play.call(p, frames, settings); };
    p.replace = function (frames, settings) { const e = { t: performance.now(), type: 'replace', player: id, frames, settings: settings || {} }; H.log.push(e); e.gen = replace.call(p, frames, settings); return e.gen; };
    const on = p.on;
    p.on = function (name, fn) {
      if (name !== 'position') return on.call(p, name, fn);
      return on.call(p, name, function (event) { H.log.push({ t: performance.now(), type: 'position', player: id, gen: event.gen, count: event.count, at: event.at }); fn(event); });
    };
    p.stop = function () { H.log.push({ t: performance.now(), type: 'stop', player: id }); return stop.call(p); };
    p.close = function () { H.log.push({ t: performance.now(), type: 'close', player: id }); return close.call(p); };
    return p;
  };
  const store = App.ui.app.store;
  // The change begins when the store is asked to make it: the edit's own
  // work counts towards the frame.
  ['edit', 'undo', 'redo', 'set'].forEach(function (name) {
    const f = store[name];
    store[name] = function () {
      const t = performance.now();
      const at = audioTime();
      const revision = store.revision();
      const listening = store.state.partListening;
      const out = f.apply(store, arguments);
      if (store.revision() !== revision || store.state.partListening !== listening) { const e = { t, at, type: 'changed', later: [] }; H.log.push(e); if (at !== null) readLater(e); }
      return out;
    };
  });
  App.ui.app.transport.onHeard(function (h) { H.heard.push(h ? h.count : null); });
  H.arm = function () { H.mark = H.log.length; H.heardMark = H.heard.length; H.revision = store.revision(); H.listening = JSON.stringify(store.state.partListening); };
  H.check = function () {
    const s = store.state;
    const events = H.log.slice(H.mark);
    const changedAt = events.find((e) => e.type === 'changed');
    const handed = events.filter((e) => e.type === 'replace' || (e.type === 'play' && e.settings.startAt !== undefined));
    // The player's frame count when the change began, and at the first frame of the new frames.
    let framesAfter = null;
    const replaced = handed.find((e) => e.type === 'replace');
    if (changedAt && replaced) {
      const at = changedAt.at === null ? null : audioAtChange(changedAt);
      const before = at === null ? null : H.log.filter((e) => e.type === 'position' && e.player === replaced.player && e.at <= at).pop();
      const first = H.log.find((e) => e.type === 'position' && e.player === replaced.player && e.gen === replaced.gen);
      if (before && first) framesAfter = first.count - before.count;
    }
    const last = H.log.filter((e) => e.type === 'play' || e.type === 'replace').pop();
    const listen = s.partListening;
    const seq = App.core.sequenceSong(s.song, { listen: listen });
    const want = App.ui.transportModel.plan(seq, H.request);
    const chips = last.frames.length && typeof last.frames[0][0] === 'number' ? [last.frames] : last.frames;
    let differ = 0;
    if (!want || chips.length !== want.chips.length || chips[0].length !== want.chips[0].length) differ = -1;
    else chips.forEach((list, c) => list.forEach((f, i) => { if (Array.from(f).join() !== Array.from(want.chips[c][i]).join()) differ += 1; }));
    const counts = H.heard.slice(H.heardMark);
    let back = 0;
    for (let i = 1; i < counts.length; i++) if (counts[i] === null || counts[i - 1] === null || counts[i] <= counts[i - 1]) back += 1;
    return {
      changed: store.revision() !== H.revision || JSON.stringify(listen) !== H.listening,
      playing: s.playing,
      stops: events.filter((e) => e.type === 'stop').length,
      handed: handed.length,
      newPlayer: handed.some((e) => e.type === 'play'),
      handedAfterMs: changedAt && handed.length ? handed[0].t - changedAt.t : null,
      framesAfter,
      differ,
      heard: counts.length,
      back,
    };
  };
}

async function startStarter(page) {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(install);
  await page.locator('.style-card').first().click();
  await page.locator('.start-with-button').click();
  await expect(page.getByRole('group', { name: 'Piano roll' })).toBeVisible();
}

// Play from the top of the song, Loop off: the request the transport makes.
async function play(page) {
  await page.evaluate(() => window.App.ui.app.store.set({ position: 0, row: 0, anchor: null, loop: false }));
  await page.evaluate(() => { window.__H.request = { what: 'song', position: 0, row: 0 }; });
  await page.getByRole('button', { name: 'Play (Space)' }).click();
  await page.waitForFunction(() => window.App.ui.app.store.state.playing && window.App.ui.app.store.state.playRow !== null);
  await page.waitForTimeout(500);
}

// act() makes the change through the screen; then it is checked.
async function changeWhilePlaying(page, act, opts) {
  await page.evaluate(() => window.__H.arm());
  await act();
  await page.waitForTimeout(600);
  const r = await page.evaluate(() => window.__H.check());
  expect(r.changed, 'the action changed the song').toBe(true);
  expect(r.playing, 'still playing').toBe(true);
  expect(r.stops, 'no Stop reached the player').toBe(0);
  expect(r.handed, 'the new frames were handed to the player').toBeGreaterThan(0);
  expect(r.differ, 'the frames playing are the song\'s').toBe(0);
  expect(r.newPlayer, 'a new player only for a change of clock, chip or spread').toBe(!!(opts && opts.newPlayer));
  if (!(opts && opts.newPlayer)) {
    expect(r.framesAfter, 'the new frames sound within one frame of the change (handed over after ' + r.handedAfterMs + ' ms)').not.toBe(null);
    expect(r.framesAfter, 'the new frames sound within one frame of the change (handed over after ' + r.handedAfterMs + ' ms)').toBeLessThanOrEqual(MOST_FRAMES_AFTER);
  }
  expect(r.heard, 'frames were heard after the change').toBeGreaterThan(5);
  expect(r.back, 'the count of frames heard never goes back').toBe(0);
  return r;
}

async function rollClick(page, step) {
  const grid = page.getByRole('group', { name: 'Piano roll' });
  const steps = Number(await grid.getAttribute('data-steps'));
  const box = await grid.boundingBox();
  const y = await page.evaluate(() => {
    // A row inside the part of the roll that is on screen (the grid runs on under its scrolled edges).
    const g = document.querySelector('.roll-grid').getBoundingClientRect();
    const v = document.querySelector('.roll').getBoundingClientRect();
    const top = Math.max(g.top, v.top), bottom = Math.min(g.bottom, v.bottom, window.innerHeight);
    const keys = Array.from(document.querySelectorAll('.roll-key[data-note]')).filter((k) => {
      const r = k.getBoundingClientRect();
      return r.top > top + 20 && r.bottom < bottom - 20 && !/outside|blocked/.test(k.className);
    });
    const r = keys[Math.floor(keys.length / 3)].getBoundingClientRect();
    return r.top + r.height / 2;
  });
  await page.mouse.click(box.x + (step + 0.5) * (box.width / steps), y);
}

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
});
test.afterEach(async ({}, testInfo) => { if (testInfo.errors_) expect(testInfo.errors_).toEqual([]); });

test('a note on the roll, Undo and Redo are heard while playing, at the same place', PACED, async ({ page }) => {
  await startStarter(page);
  await play(page);
  await changeWhilePlaying(page, () => rollClick(page, 41));
  await changeWhilePlaying(page, () => page.getByRole('button', { name: 'Undo (Ctrl+Z)' }).click());
  await changeWhilePlaying(page, () => page.getByRole('button', { name: 'Redo (Ctrl+Y)' }).click());
});

test('a drum hit and a beat from the Beats menu are heard while playing', PACED, async ({ page }) => {
  await startStarter(page);
  await play(page);
  await changeWhilePlaying(page, () => page.getByRole('button', { name: 'Chip kick, step 3', exact: true }).click());
  await changeWhilePlaying(page, async () => {
    await page.locator('.drum-beats').click();
    const choice = page.locator('.beat-choice').nth(4);
    const before = await page.evaluate(() => window.App.ui.app.store.revision());
    await choice.click();
    await page.waitForTimeout(200);
    if (await page.evaluate((r) => window.App.ui.app.store.revision() === r, before)) await choice.click();
  });
});

test('the song\'s tempo is heard while playing', PACED, async ({ page }) => {
  await startStarter(page);
  await play(page);
  await changeWhilePlaying(page, async () => {
    await page.locator('.simple-tempo').click();
    const box = page.getByRole('dialog', { name: 'Tempo' });
    const tap = box.getByRole('button', { name: /^Tap here in time/ });
    for (let i = 0; i < 4; i++) { await tap.click(); await page.waitForTimeout(400); }
    await page.evaluate(() => window.__H.arm());
    await box.getByRole('button', { name: /^Use \d+ bpm/ }).click();
  });
});

test('a part\'s sound is heard while playing; the song goes on', PACED, async ({ page }) => {
  await startStarter(page);
  await page.getByRole('button', { name: 'Sounds', exact: true }).click();
  await page.getByRole('radio', { name: 'Bass', exact: true }).click();
  await play(page);
  await changeWhilePlaying(page, () => page.locator('.sound-card').nth(3).click());
});

test('Copy block and Repeats from are heard while playing', PACED, async ({ page }) => {
  await startStarter(page);
  await page.getByRole('button', { name: 'Song', exact: true }).click();
  await play(page);
  await changeWhilePlaying(page, () => page.getByRole('button', { name: 'Copy block', exact: true }).click());
  await changeWhilePlaying(page, () => page.locator('select.song-repeats').selectOption({ index: 2 }));
});

test('a part\'s Mute keeps the place to the frame', PACED, async ({ page }) => {
  await startStarter(page);
  await play(page);
  await changeWhilePlaying(page, () => page.evaluate(() => window.App.ui.app.store.set({ partListening: { mute: ['drums'], solo: [], giveRoom: false } })));
});

test('the chip\'s spread and AY to YM: a new player at the same place, no Stop', async ({ page }) => {
  await startStarter(page);
  await play(page);
  // No Simple screen has these controls: set as the Pro chip settings set them.
  await changeWhilePlaying(page, () => page.evaluate(() => window.App.ui.app.store.edit((s) => { s.target.stereo = 'ABC'; return true; })), { newPlayer: true });
  await changeWhilePlaying(page, () => page.evaluate(() => window.App.ui.app.store.edit((s) => { s.target.chipType = ['YM']; return true; })), { newPlayer: true });
});

test('a note typed in the Pro grid is heard while the pattern goes round', PACED, async ({ page }) => {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(install);
  await page.getByRole('radio', { name: 'Pro', exact: true }).click();
  const grid = page.getByRole('grid', { name: /pattern/i });
  await expect(grid).toBeVisible();
  await page.evaluate(() => {
    const App = window.App;
    const song = App.core.createSong({ rows: 16, speed: 6 });
    const line = () => ({ tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 });
    song.samples = [{ name: 'Lead', loop: 0, frames: [line()] }]; window.App.core.storeInstruments(song);
    const lists = [0, 1, 2].map(() => new Array(16).fill(null));
    lists[0][0] = { note: 69, sample: 0, volume: 13 };
    song.patterns = [{ rows: 16, channels: window.App.core.songChips.cellsFrom(lists) }];
    song.positions = [0];
    App.ui.app.store.setSong(song);
    App.ui.app.store.set({ loop: true, row: 8, channel: 0, editMode: true, follow: false });
    window.__H.request = { what: 'block', position: 0, fromRow: 0, toRow: 15, loop: true };
  });
  await page.getByRole('button', { name: /^Play/ }).first().click();
  await page.waitForFunction(() => window.App.ui.app.store.state.playing && window.App.ui.app.store.state.playRow !== null);
  await page.waitForTimeout(500);
  await grid.focus();
  await changeWhilePlaying(page, () => page.keyboard.press('q'));
});
