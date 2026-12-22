// SPDX-License-Identifier: GPL-3.0-or-later
// Openers for the editing views the rule-by-view browser tables share (interaction-rules, item-menus and
// keys-rules): each opens the view with three items or more, at any size, and waits for it. Every opener
// starts from index.html with the start screen put away.
/* global window */
'use strict';
const { expect } = require('@playwright/test');
const { reach } = require('./toolbar-choice.js');

async function ready(page) {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
  await page.evaluate(() => window.App.ui.app.store.set({ start: false }));
}

// The Pro Chords stage's Arpeggio Builder on an arpeggio of six steps (0 4 7 12 7 4), each step a different note
// from its neighbours.
async function openArpSteps(page) {
  await ready(page);
  await page.evaluate(async () => {
    const App = window.App, s = App.ui.app.store;
    s.set({ view: 'pro' });
    await App.load('pro');
    await App.load('instrument');
    await App.load('chords');
    const song = App.core.createSong({ rows: 16 });
    song.samples = [App.presets.instrumentChips.make('pluck')]; window.App.core.storeInstruments(song);
    song.ornaments.push({ name: 'Run', loop: 0, steps: [0, 4, 7, 12, 7, 4] });
    s.setSong(song);
    s.set({ view: 'pro', stage: 'chords', instrument: 0, arpeggio: 1 });
  });
  await expect(page.locator('[data-ia-view="arp-steps"] [data-ia-item="s5"]').first()).toBeVisible();
}

// The sound effects designer with three effects (Jump, Coin, Shot); the first is open. Each frame's loudness is
// its number (0 to 15 over and over), so a moved frame can be told by its loudness.
async function openSfx(page, view) {
  await ready(page);
  await page.evaluate(async (v) => {
    const App = window.App, s = App.ui.app.store;
    if (v === 'pro') { s.set({ view: 'pro' }); await App.load('pro'); }
    await App.load('effects');
    s.edit((sg) => {
      sg.effects = ['jump', 'coin', 'shot'].map((k, i) => {
        const m = App.core.effects.fromKind(k);
        return { id: 'fx' + (i + 1), name: k[0].toUpperCase() + k.slice(1), frames: m.frames.map((f, n) => Object.assign({}, f, { volume: n % 16 })) };
      });
      return true;
    });
    s.clearHistory();
    s.set({ view: v, stage: v === 'pro' ? 'sound' : 'sounds', sfxScreen: true });
  }, view || 'simple');
  await expect(page.locator('.sfx-stage')).toBeVisible();
}

// Songs in this project with four songs sharing the sounds, from the Simple Song stage.
async function openSongsList(page) {
  await ready(page);
  await page.evaluate(() => {
    const App = window.App, s = App.ui.app.store;
    s.edit((sg) => {
      sg.title = 'One';
      ['Two', 'Three', 'Four'].forEach((title) => App.core.addSubsong(sg, { title, rows: 16 }));
      return true;
    });
    s.clearHistory();
    s.set({ view: 'simple', stage: 'song' });
  });
  // The Songs button folds into the song head's More where the row is short (a phone held sideways).
  await (await reach(page, '.song-songs')).click();
  await expect(page.locator('[data-ia-view="songs-list"] [data-ia-item="s3"]')).toBeVisible();
}

module.exports = { ready, openArpSteps, openSfx, openSongsList };
