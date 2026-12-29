// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NFR-007, BGN-010, BGN-011, EDT-010, EDT-011. The Write tools' words
// (help text O.2 and the board desktop-25) and the working settings they keep
// in the store: the tool in hand, the notes chosen, recording, the metronome
// and Keep my timing.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/strings-write-en.js');
const { t } = App.ui;

describe('help text O.2: the ids have the design side\'s words', () => {
  it('each O.2 id the Write tools use has its wording', () => {
    const words = {
      'play.from-here': 'Play from here', 'play.selection': 'Play selection', 'tempo.tap': 'Tap tempo',
      'edit.transpose.up': 'Move up', 'edit.transpose.down': 'Move down', 'edit.tidy': 'Tidy timing',
      'simple.record.keep-timing': 'Keep my timing', 'edit.transpose.report': '{n} notes out of range'
    };
    for (const id of Object.keys(words)) expect(App.ui.stringIds('en').includes(id), id).toBe(true);
    for (const [id, text] of Object.entries(words)) {
      if (!text.includes('{')) expect(t(id), id).toBe(text);
    }
    expect(t('edit.tidy.amount', { amount: 'Fully' })).toBe('How much · Fully');
    expect(t('edit.tidy.grid', { grid: 'Half beat' })).toBe('Grid · Half beat');
  });

  it('the board\'s own words are in the table', () => {
    expect(t('tools.selected', { n: 4 })).toBe('4 notes selected');
    expect(t('tools.tidy', { n: 4 })).toBe('Tidy 4 notes');
    expect(t('tempo.tap-here')).toBe('Tap here in time');
    // Every tempo plays true (EDT-020): no nearest tempo to name.
    expect(t('tempo.result', { tapped: 127 })).toBe('You tapped 127 bpm.');
    expect(App.ui.hasString('placeholder.tempo.result')).toBe(false);
    expect(t('tempo.use', { bpm: 125 })).toBe('Use 125 bpm');
    expect(t('tools.keep-off')).toBe('Off: notes you record are tidied onto the grid for you.');
  });

  it('the Simple words use no Pro term', () => {
    // Record is in Pro too (UIX-042, BGN-010): an id ending .pro holds Pro's own words (record.ask.pro, help text
    // section of the Record words) and is not a Simple word.
    const ids = App.ui.stringIds('en').filter((id) => /^((tools|tempo|record)|play\.|edit\.tidy|simple\.record)/.test(id) && !/\.pro$/.test(id));
    expect(t('record.ask.pro')).toBe('This channel already has notes here.');
    expect(ids.length).toBeGreaterThan(20);
    for (const id of ids) {
      // A placeholder's own name is not a word the user sees: {channel} is filled with the part's name, as {part} is.
      const text = t(id, { n: 3, part: 'Tune', channel: 'Tune', m: 2, why: 'x', amount: 'x', grid: 'x', bpm: 120, tapped: 120 });
      expect(/\b(hex|channel|pattern|row|tracker|ornament|sample)\b/i.test(text), id + ': ' + text).toBe(false);
    }
  });
});

describe('the store keeps the Write tools\' working settings', () => {
  const App2 = load('src/ui/store.js');
  const core = App2.core;
  function made() {
    const song = core.createSong({ rows: 16 });
    song.patterns[0].parts = { tune: [{ row: 0, length: 2, note: 60 }, { row: 4, length: 2, note: 62 }] };
    return App2.ui.createStore({ song });
  }

  it('starts with the Draw tool, nothing chosen, not recording, metronome off, tidy timing on', () => {
    const s = made();
    expect(s.state.tool).toBe('draw');
    expect(s.state.selection).toEqual([]);
    expect(s.state.recording).toBe(null);
    expect(s.state.metronome).toBe(false);
    expect(s.state.keepTiming).toBe(false);
  });

  it('a chosen note that is taken out of the block is dropped from the selection', () => {
    const s = made();
    s.set({ selection: [{ part: 'tune', index: 0 }, { part: 'tune', index: 1 }] });
    s.edit((song) => { song.patterns[0].parts.tune.splice(1, 1); return true; }, { patterns: [0] });
    expect(s.state.selection).toEqual([{ part: 'tune', index: 0 }]);
  });
});
