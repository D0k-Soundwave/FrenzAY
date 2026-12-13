// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NFR-002, NFR-008, UIX-001. The Pro grid loads when Pro is first
// opened, not at start-up: Simple is the default and never needs it.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { readFileSync } = require('node:fs');
const App = load('src/ui/frame.js');

describe('the Pro grid is not a start-up file', () => {
  const grid = ['src/ui/tracker-model.js', 'src/ui/tracker.js', 'src/ui/pro-touch.js'];
  it('the start-up list and the page hold none of its three files', () => {
    const html = readFileSync('index.html', 'utf8');
    for (const f of grid) {
      expect(App.files.start.includes(f), f).toBe(false);
      expect(html.includes(f), f).toBe(false);
    }
  });
  // The display modes (M4.8) come with the grid: their wording, the Pro piano roll, the switch's area and its styles.
  // The roll's style sheet comes with them (the start-up review, 3 December 2026), before the modes' own sheet.
  // What is playing here (EDT-025) loads first in the group: the state reader, its words, model, panel and sheet.
  const here = ['src/core/state-here.js', 'src/ui/strings-here-en.js', 'src/ui/playing-here-model.js', 'src/ui/playing-here.js', 'src/ui/playing-here.css'];
  const modes = ['src/ui/strings-notation-en.js', 'src/ui/roll-edit.js', 'src/ui/pro-roll.js', 'src/ui/display-modes.js', 'src/ui/roll.css', 'src/ui/display-modes.css'];
  // The order list's choice and moves (interaction.md 1.1 to 1.4) come with the grid too, with the
  // Song stage's position changes they use, before the style sheets; then the project lists' moving,
  // deleting and nudging in the song model (src/core/list-items.js, docs/02-architecture.md).
  const order = ['src/ui/strings-song-en.js', 'src/ui/song-model.js', 'src/ui/order-list.js', 'src/core/list-items.js'];
  // The sound palette (SND-034) loads between the tracker's rules and the grid: its words, model, card, sheet and the tracker's part.
  const palette = ['src/ui/strings-sound-palette-en.js', 'src/ui/sound-palette-model.js', 'src/ui/sound-palette.js', 'src/ui/sound-palette.css', 'src/ui/pro-palette.js'];
  it('a group loads them, the rules first, then the grid, then the touch pieces, then the display modes', () => {
    expect(Array.from(App.files.onDemand.pro)).toEqual(here.concat(grid.slice(0, 1), palette, grid.slice(1), modes.slice(0, 4), order, modes.slice(4)));
    for (const f of modes.concat(order)) expect(App.files.start.includes(f), f).toBe(false);
  });
  it('what the first screen needs stays: hex, keys, tempo and frame rate', () => {
    const t = App.ui.tracker;
    expect(t.full).toBe(false);
    expect(t.hex(255, 4)).toBe('00FF');
    expect(t.keyToNote('z', 4, false)).toBe(60);
    expect(t.plainKey('A', 'KeyA')).toBe('a');
    expect(typeof t.tempo).toBe('function');
    expect(typeof t.rateText).toBe('function');
  });
  it('loading the rules adds the rest to the same object and sets full', () => {
    const before = App.ui.tracker;
    load('src/ui/tracker-model.js');
    expect(App.ui.tracker).toBe(before);
    expect(App.ui.tracker.full).toBe(true);
    expect(typeof App.ui.tracker.cellText).toBe('function');
    expect(App.ui.tracker.hex(10, 2)).toBe('0A');
  });
});
