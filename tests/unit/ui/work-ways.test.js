// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-026. Three ways in (docs/design/pro-grid.md section 9 point 1; boards desktop-55,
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

  it('shown once: only while nothing is kept, and never over a restore offer', () => {
    expect(ways.shouldAsk(null, false)).toBe(true);
    expect(ways.shouldAsk(undefined, false)).toBe(true);
    expect(ways.shouldAsk(null, true)).toBe(false);
    for (const kept of ['new', 'daw', 'trackers', 'skip']) expect(ways.shouldAsk(kept, false)).toBe(false);
    expect(ways.shouldAsk('junk', false)).toBe(true);
  });

  it('kept under its own quick setting, with no name of the app in it', () => {
    expect(ways.SETTING).toBe('startChoice');
  });
});
