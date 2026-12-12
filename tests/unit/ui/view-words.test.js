// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NFR-007, BGN-005, BGN-001. One string table with Simple and Pro
// variants: a control asks for its id and gets the word for the view on
// screen (docs/design/simple-build-plan.md slice 1).
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/strings.js');
load('src/ui/strings-en.js');
const ui = App.ui;
const t = ui.t;

describe('the string table follows the view on screen', () => {
  it('without a view given, an entry with two wordings gives the one for the current view', () => {
    expect(ui.view()).toBe('pro');
    expect(t('save.saved', { file: 'a.x' })).toBe('Saved to a.x.');
    ui.setView('simple');
    try {
      expect(ui.view()).toBe('simple');
      expect(t('save.saved', { file: 'a.x' })).toBe('Saved.');
      // A view given still wins, and one wording serves both.
      expect(t('save.saved', { file: 'a.x' }, 'pro')).toBe('Saved to a.x.');
      expect(t('top.view')).toBe('View');
    } finally { ui.setView('pro'); }
    expect(t('save.saved', { file: 'a.x' })).toBe('Saved to a.x.');
  });

  it('only "simple" and "pro" are views', () => {
    ui.setView('nonsense');
    expect(ui.view()).toBe('pro');
  });

  it('the controls both views share say their own words in each (simple-mode.md 3, help text C and N)', () => {
    const both = (key, values) => [t(key, values, 'pro'), t(key, values, 'simple')];
    expect(both('transport.loop')).toEqual(['Loop pattern', 'Repeat this block']);
    expect(both('top.search.field')).toEqual(['Search commands…', 'Find anything']);
    expect(both('transport.tempo')).toEqual(['Tempo', 'Tempo']);
  });

  it('the Simple frame’s words come from help text N and T', () => {
    expect(t('simple.stage.write')).toBe('Write');
    expect(t('simple.stage.sounds')).toBe('Sounds');
    expect(t('simple.stage.song')).toBe('Song');
    expect(t('simple.stage.share')).toBe('Share');
    expect(t('simple.stage.soon')).toBe('This stage is not built yet.');
    expect(t('simple.show-more')).toBe('Show more');
    expect(t('simple.show-less')).toBe('Show less');
    expect(t('simple.help')).toBe('Help');
    expect(t('simple.where')).toBe('Where');
    expect(t('simple.tempo')).toBe('Tempo');
    expect(t('simple.key')).toBe('Key');
    expect(t('simple.metronome')).toBe('Metronome');
    expect(t('simple.made-for')).toBe('Made for');
    expect(t('simple.key.happy')).toBe('Happy');
    expect(t('simple.key.sad')).toBe('Sad');
    // The six stand-ins, kept as written under their final ids (help text T).
    expect(t('simple.block-default', { n: 2 })).toBe('Block 2');
    expect(t('simple.key.major', { note: 'C' })).toBe('C major');
    expect(t('simple.key.minor', { note: 'A' })).toBe('A minor');
    expect(t('simple.machine.ZX128')).toBe('Spectrum 128K');
    expect(t('simple.machine.PENTAGON')).toBe('Pentagon');
    expect(t('simple.status-help')).toBe('Hover anything for help');
  });
});
