// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-010, UIX-009, UIX-025, BGN-001, PLT-016. A setting kept in both
// places (the quick storage, read at once, and the database) is read back
// at start by one rule: the newer copy wins, by the time each was saved; if
// either has no saved time, or the times are equal, the database copy wins.
// Each kind of setting kept in both places is checked in the four cases:
// the store's own settings (the theme, the Pro layout and the like), the
// panel choices, the View choice, and the audition tool's picks.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { fakeLocalStorage } = require('../../helpers/fakes.js');

load('src/identity.js');
load('src/app.js');
load('src/platform/index.js');
const { platform } = load('src/platform/storage.js');
const { ui } = load('src/ui/layout.js');

const NAME = (key) => platform.STORAGE_NAMES.keyPrefix + platform.STORAGE_NAMES.stores.SETTINGS + '/' + key;

// The two copies of one setting, each saved with the time given (null: a
// copy kept before times were kept). -> { kept, quick, local, records }
function twoCopies(key, quickValue, quickAt, dbValue, dbAt) {
  const local = fakeLocalStorage();
  let clock = 9000;
  const quick = platform.createQuickSettings(local, () => clock);
  const raw = { value: quickValue };
  if (quickAt !== null) raw.at = quickAt;
  local.setItem(NAME(key), JSON.stringify(raw));
  const records = {};
  records[key] = { value: dbValue, at: dbAt };
  const database = {
    record: (k) => Promise.resolve(records[k] || null),
    set: (k, v) => { records[k] = { value: v, at: clock }; return Promise.resolve(true); },
  };
  const kept = platform.createKeptSettings(quick, () => Promise.resolve(database));
  return { kept, quick, local, records, tick: () => { clock += 1; } };
}
const settle = () => new Promise((r) => setTimeout(r, 0));

const CASES = [
  // [case, quick at, database at, the copy that stands]
  ['the newer quick copy wins', 2000, 1000, 'quick'],
  ['the newer database copy wins', 1000, 2000, 'database'],
  ['a quick copy with no saved time loses to the database', null, 1000, 'database'],
  ['a database copy with no saved time wins', 2000, null, 'database'],
  ['equal times: the database copy wins', 1500, 1500, 'database'],
];

describe('the rule: which copy stands', () => {
  it.each(CASES)('%s', (what, quickAt, dbAt, winner) => {
    expect(platform.newerCopy({ value: 'q', at: quickAt }, { value: 'd', at: dbAt })).toBe(winner);
  });
  it('a copy that is there wins over one that is not', () => {
    expect(platform.newerCopy({ value: 'q', at: null }, null)).toBe('quick');
    expect(platform.newerCopy(null, { value: 'd', at: null })).toBe('database');
    expect(platform.newerCopy(null, null)).toBe(null);
  });
  it('each copy carries the time it was saved', async () => {
    const local = fakeLocalStorage();
    const quick = platform.createQuickSettings(local, () => 1234);
    quick.set('theme', 'retro');
    expect(quick.record('theme')).toEqual({ value: 'retro', at: 1234 });
    const s = await platform.createStorage({ now: () => 5678 });
    await s.set(s.STORES.SETTINGS, 'theme', 'retro');
    expect(await s.record(s.STORES.SETTINGS, 'theme')).toEqual({ value: 'retro', at: 5678 });
    const l = await platform.createStorage({ localStorage: fakeLocalStorage(), now: () => 42 });
    await l.set(l.STORES.SETTINGS, 'theme', 'dark');
    expect(await l.record(l.STORES.SETTINGS, 'theme')).toEqual({ value: 'dark', at: 42 });
  });
});

describe('the store\'s own settings (theme, Pro layout, grid order, follow, display)', () => {
  it.each(CASES)('%s', async (what, quickAt, dbAt, winner) => {
    const c = twoCopies('proLayout', 'classic', quickAt, 'timeline', dbAt);
    expect(c.kept.now('proLayout')).toBe('classic');
    const want = winner === 'quick' ? 'classic' : 'timeline';
    expect(await c.kept.get('proLayout')).toBe(want);
    await settle();
    // The other copy is made to agree.
    expect(c.quick.get('proLayout')).toBe(want);
    expect(c.records.proLayout.value).toBe(want);
  });
  it('a choice made while the database was read stands in the quick copy', async () => {
    const c = twoCopies('theme', 'dark', 1000, 'retro', 2000);
    const reading = c.kept.get('theme');
    c.tick();
    c.quick.set('theme', 'light');
    expect(await reading).toBe('retro');
    expect(c.quick.get('theme')).toBe('light');
  });
});

describe('the panel choices', () => {
  const value = (right) => ({ version: 1, layouts: { desktop: { right } } });
  it.each(CASES)('%s', async (what, quickAt, dbAt, winner) => {
    const c = twoCopies('panels', value('collapsed'), quickAt, value('docked'), dbAt);
    const choices = ui.createPanelChoices(c.kept, c.quick);
    // The first picture has the quick copy.
    expect(choices.overrides()).toEqual({ desktop: { right: 'collapsed' } });
    const want = winner === 'quick' ? 'collapsed' : 'docked';
    expect(await choices.load()).toEqual({ desktop: { right: want } });
    expect(choices.overrides()).toEqual({ desktop: { right: want } });
  });
});

describe('the View choice', () => {
  const value = (view) => ({ version: 1, view });
  it.each(CASES)('%s', async (what, quickAt, dbAt, winner) => {
    const c = twoCopies('view', value('pro'), quickAt, value('simple'), dbAt);
    const view = ui.createViewChoice(c.kept, c.quick);
    expect(view.current()).toBe('pro');
    const want = winner === 'quick' ? 'pro' : 'simple';
    expect(await view.load()).toBe(want);
    expect(view.current()).toBe(want);
  });
});

describe('the audition tool\'s picks', () => {
  // The page keeps { picks, rankings } under its own name, through the same
  // createKeptSettings (scripts/audition-scene-instruments.js).
  const picks = (choice) => ({ picks: { lead1: { choice } }, rankings: {} });
  it.each(CASES)('%s', async (what, quickAt, dbAt, winner) => {
    const c = twoCopies('scene-instruments-audition', picks('keep'), quickAt, picks('drop'), dbAt);
    const want = winner === 'quick' ? picks('keep') : picks('drop');
    expect(await c.kept.get('scene-instruments-audition')).toEqual(want);
  });
});

describe('when one place keeps nothing', () => {
  it('the database alone answers when the quick storage is refused', async () => {
    const records = { theme: { value: 'retro', at: 10 } };
    const kept = platform.createKeptSettings(platform.createQuickSettings(fakeLocalStorage({ blocked: true })), () => Promise.resolve({ record: (k) => Promise.resolve(records[k] || null), set: () => Promise.resolve(true) }));
    expect(kept.now('theme')).toBe(null);
    expect(await kept.get('theme')).toBe('retro');
  });
  it('the quick copy stands when the database fails', async () => {
    const local = fakeLocalStorage();
    const quick = platform.createQuickSettings(local, () => 10);
    quick.set('theme', 'dark');
    const kept = platform.createKeptSettings(quick, () => Promise.reject(new Error('refused')));
    expect(await kept.get('theme')).toBe('dark');
    expect(await kept.set('theme', 'light')).toBe(false);
  });
  it('the quick copy lost by the browser is put back from the database', async () => {
    const c = twoCopies('gridOrder', 'heard', 1000, 'chip', 2000);
    c.local.removeItem(NAME('gridOrder'));
    expect(c.kept.now('gridOrder')).toBe(null);
    expect(await c.kept.get('gridOrder')).toBe('chip');
    await settle();
    expect(c.quick.get('gridOrder')).toBe('chip');
  });
});
