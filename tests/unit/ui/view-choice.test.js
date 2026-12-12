// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: BGN-001, UIX-010. The View choice (Simple or Pro), remembered
// between visits. Simple is the default for a new user from the piano roll
// on (docs/design/simple-build-plan.md slice 3; simple-mode.md: Simple view
// is the default for every new user).
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/layout.js');
const ui = App.ui;

describe('the View choice is remembered', () => {
  function fakeSettings() {
    const kept = {};
    return { kept, get: (k) => Promise.resolve(kept[k] === undefined ? null : kept[k]), set: (k, v) => { kept[k] = v; return Promise.resolve(true); } };
  }
  function fakeQuick() {
    const kept = {};
    return { kept, get: (k) => (kept[k] === undefined ? null : kept[k]), set: (k, v) => { kept[k] = v; return true; } };
  }

  it('Simple is the default for a new user now the piano roll is built (simple-build-plan.md slice 3)', () => {
    expect(ui.DEFAULT_VIEW).toBe('simple');
    expect(ui.createViewChoice(null, null).current()).toBe('simple');
  });

  it('a choice is kept in both stores and known at once on the next visit', async () => {
    const settings = fakeSettings();
    const quick = fakeQuick();
    const first = ui.createViewChoice(settings, quick);
    expect(await first.choose('simple')).toBe(true);
    expect(ui.createViewChoice(settings, quick).current()).toBe('simple');
    expect(await ui.createViewChoice(settings, fakeQuick()).load()).toBe('simple');
  });

  it('the settings proper win over the quick copy; anything else is ignored', async () => {
    const settings = fakeSettings();
    const quick = fakeQuick();
    await ui.createViewChoice(settings, quick).choose('simple');
    settings.kept[Object.keys(settings.kept)[0]] = { version: 1, view: 'pro' };
    const again = ui.createViewChoice(settings, quick);
    expect(again.current()).toBe('simple');
    expect(await again.load()).toBe('pro');
    quick.kept[Object.keys(quick.kept)[0]] = 'sideways';
    expect(ui.createViewChoice(null, quick).current()).toBe('simple');
    expect(await ui.createViewChoice(null, null).choose('sideways')).toBe(false);
  });

  it('with nothing to keep it in, the choice lasts for this visit and nothing fails', async () => {
    const c = ui.createViewChoice(null, null);
    expect(await c.choose('pro')).toBe(false);
    expect(c.current()).toBe('pro');
    expect(await c.load()).toBe(null);
  });

  it('a choice made before the saved one arrives stands', async () => {
    const kept = { view: { version: 1, view: 'pro' } };
    const slow = { get: (k) => Promise.resolve(kept[k]), set: (k, v) => { kept[k] = v; return Promise.resolve(true); } };
    const c = ui.createViewChoice(slow, null);
    const loading = c.load();
    await c.choose('simple');
    expect(await loading).toBe(null);
    expect(c.current()).toBe('simple');
    expect(kept.view.view).toBe('simple');
  });
});
