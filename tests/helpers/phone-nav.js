// SPDX-License-Identifier: GPL-3.0-or-later
// A test tool, not part of the app. Moving about the phone held sideways by the eight edge buttons and the list
// pages (boards phone-204 and phone-302), as a finger does: an edge button, then a big button on its page; and
// "Back to the song" to return to the music page.
/* global document, window */
'use strict';

// Where each stage's name is reached: [edge button, big button]. Pro words differ from Simple's.
const WAYS = {
  // The Song stage (block menus, rename, plays) is reached by Made for; Blocks and parts is its own page (board phone-255).
  // Share and Export are pages of the Share edge button now (boards phone-270 and phone-279), not stages.
  simple: { Sounds: ['sounds', 'Choose a sound'], Song: ['song', 'Made for'], Share: ['share', 'Play on a Spectrum'] },
  pro: {
    Sound: ['sounds', 'Choose a sound'], Song: ['song', 'Blocks and parts'], Convert: ['song', 'Convert'], Export: ['share', 'Export...'],
    Polish: ['song', 'Check my song'], Chords: ['movements', 'Show more', 'Arpeggio builder']
  }
};

const isPhone = (page) => page.evaluate(() => document.getElementById('app').dataset.layout === 'phone');
const viewOf = (page) => page.evaluate(() => window.App.ui.app.store.state.view);

// The page the edge button opens.
async function openEdge(page, edge) {
  await page.locator('.edge-button[data-edge="' + edge + '"]').click();
  await page.locator('.pp-header').waitFor({ state: 'visible' });
}

// The stage the name says (as the stage tabs say it on the other sizes): through its edge button on a phone.
async function goStage(page, name) {
  if (!(await isPhone(page))) { await page.locator('.stage-tab', { hasText: name }).first().click(); return; }
  if (name === 'Write') { await backToSong(page); return; }
  await backToSong(page);
  const way = WAYS[(await viewOf(page)) === 'pro' ? 'pro' : 'simple'][name];
  if (!way) throw new Error('no way to ' + name + ' from the edge buttons');
  await openEdge(page, way[0]);
  await page.locator('.pp-list .pp-item', { hasText: way[1] }).first().click();
  // A second page (Pro's Show more lists the tools): its button opens the stage.
  if (way[2]) await page.locator('.pp-body .pp-item', { hasText: way[2] }).first().click();
}

async function backToSong(page) {
  const head = page.locator('.pp-header');
  if (await head.isVisible()) await head.getByRole('button', { name: 'Back to the song' }).click();
}

// The More menu, whose button ends the top bar until the Menu button's pages take its rows over.
async function openMore(page) {
  await page.locator('.topbar .more-button:visible, .topbar .pro-more:visible').first().click();
}

// The Backing chords page, from the Chords page (board phone-245).
async function openChordsSheet(page) {
  await backToSong(page);
  await openEdge(page, 'chords');
  await page.locator('.pp-list .pp-item', { hasText: 'Backing chords' }).click();
}

module.exports = { goStage, backToSong, openEdge, openMore, openChordsSheet, isPhone };
