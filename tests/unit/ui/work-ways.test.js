// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-026, UIX-046. Three ways in (docs/design/pro-grid.md section 9 point 1; boards desktop-55,
// tablet-39, tablet-40): the first-start choice only sets the starting layout. New to music tools
// opens Simple view, I use a DAW the Timeline layout, I use trackers the Classic layout; Skip opens
// Simple. It shows once; Settings has the same choice later.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');

const App = load('src/ui/work-ways.js');
const ways = App.ui.workWays;

describe('the three ways in', () => {
  it('three cards in the board\'s order, the first chosen to begin with', () => {
    expect(ways.WAYS).toEqual(['new', 'daw', 'trackers']);
    expect(ways.FIRST).toBe('new');
  });

  it('each way sets only the view and the Pro layout', () => {
    expect(ways.patchFor('new')).toEqual({ view: 'simple' });
    expect(ways.patchFor('daw')).toEqual({ view: 'pro', proLayout: 'timeline' });
    expect(ways.patchFor('trackers')).toEqual({ view: 'pro', proLayout: 'classic' });
    expect(ways.patchFor('skip')).toEqual({ view: 'simple' });
    expect(() => ways.patchFor('other')).toThrow();
  });

  it('the way the screen is in now, for Settings: Simple, Timeline, Classic, or none for Standard', () => {
    expect(ways.wayOf({ view: 'simple', proLayout: 'classic' })).toBe('new');
    expect(ways.wayOf({ view: 'pro', proLayout: 'timeline' })).toBe('daw');
    expect(ways.wayOf({ view: 'pro', proLayout: 'classic' })).toBe('trackers');
    expect(ways.wayOf({ view: 'pro', proLayout: 'standard' })).toBe(null);
  });

  it('the order on opening (UIX-046): the restore offer first, then Remember my choice, then the front page', () => {
    // Unsaved work: the restore offer, whatever the tick says.
    expect(ways.opening(true, true, 'tracker')).toBe('restore');
    expect(ways.opening(true, false, null)).toBe('restore');
    // The tick on: straight to the card picked last.
    expect(ways.opening(false, true, 'tracker')).toBe('tracker');
    expect(ways.opening(false, true, 'choices')).toBe('choices');
    // Otherwise the front page: tick off, or on with nothing picked yet, or a junk value kept.
    expect(ways.opening(false, false, 'tracker')).toBe('front');
    expect(ways.opening(false, true, null)).toBe('front');
    expect(ways.opening(false, true, 'junk')).toBe('front');
    expect(ways.opening(false, 'yes', 'tracker')).toBe('front');
    expect(ways.opening(false, undefined, undefined)).toBe('front');
  });

  it('two cards on the front page, Straight to the tracker first', () => {
    expect(ways.CARDS).toEqual(['tracker', 'choices']);
  });

  it('kept under its own quick setting, with no name of the app in it', () => {
    expect(ways.SETTING).toBe('startChoice');
  });
});

describe('Remember my choice, the app setting (UIX-046, UIX-040)', () => {
  const read = (f) => require('fs').readFileSync(require('path').join(__dirname, '..', '..', '..', f), 'utf8');

  it('off to begin with, nothing picked', () => {
    const store = read('src/ui/store.js');
    expect(store).toMatch(/frontRemember: false,/);
    expect(store).toMatch(/frontLast: null,/);
  });

  it('kept on this device like the other app settings, and only the two cards are valid', () => {
    const start = read('src/start.js');
    expect(start).toContain("['frontRemember', function (v) { return typeof v === 'boolean'; }]");
    expect(start).toContain("['frontLast', function (v) { return App.ui.workWays.CARDS.indexOf(v) !== -1; }]");
  });

  it('the front page words are in the string table, and the old Straight to {app} and Always start in the tool are gone', () => {
    const App2 = load('src/ui/strings-en.js');
    for (const id of ['front.title', 'front.tracker', 'front.tracker.sub', 'front.choices', 'front.choices.sub', 'front.remember', 'settings.front.remember']) {
      expect(App2.ui.hasString(id), id).toBe(true);
    }
    const all = ['src/ui/strings-en.js', 'src/ui/settings.js', 'src/start.js', 'src/ui/front-page.js'].map(read).join('\n');
    expect(all).not.toMatch(/Straight to \{app\}|Always start in the tool/);
  });
});
