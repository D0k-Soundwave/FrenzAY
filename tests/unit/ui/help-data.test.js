// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-016, UIX-020. Spec: docs/17-hover-help.md sections 5 and 6.
// The help entries and the glossary are the design's own words, mirrored by
// scripts/make-help-data.js: the files in the app must be the ones it makes
// now, and every entry must be whole.
'use strict';
const fs = require('node:fs');
const { describe, it, expect } = require('../../helpers/harness.js');
const make = require('../../../scripts/make-help-data.js');

const built = make.build(fs.readFileSync(make.SOURCE, 'utf8'));

describe('help data is current', () => {
  it('registry-data.js is what the help text makes now', () => {
    expect(fs.readFileSync(make.OUT_REGISTRY, 'utf8')).toBe(built.registry);
  });
  it('glossary-data.js is what the help text makes now', () => {
    expect(fs.readFileSync(make.OUT_GLOSSARY, 'utf8')).toBe(built.glossary);
  });
});

describe('help entries', () => {
  const ids = Object.keys(built.data.entries);
  it('there are entries for the whole interface', () => {
    expect(ids.length > 400).toBe(true); // a floor, not a target: 491 on 27 Nov 2026 (counted by the generator)
  });
  it('each has a title and a sentence of what it does', () => {
    const bad = ids.filter((id) => !built.data.entries[id].title || !built.data.entries[id].what);
    expect(bad).toEqual([]);
  });
  it('a words row with its hover help gives the card its title and the newer hover help (help text BJ)', () => {
    const rows = make.parse(['| Id | Label | Key | Hover help |', '|---|---|---|---|',
      '| `x.open` | Open… | Ctrl+O | The old words. |', '',
      '| Id | Words |', '|---|---|',
      '| `x.open` | "Open…"; hover help "The new words." |',
      '| `x.tile` | "Tile"; second line "Keeps it." |',
      '| `x.stage` | Stage name stays "X"; its hover help "Its new help." |',
      '| `x.many` | Simple "One."; Pro "Two."; title "Three." |', ''].join('\n'));
    expect(rows.entries['x.open']).toEqual({ title: 'Open…', what: 'The new words.', units: '', terms: [] });
    expect(built.data.entries['file.open'].title).toBe('Open…');
    expect(built.data.entries['file.open'].what).toBe('Open a song: a project, a tracker or MIDI file, a score or a recording.');
    expect(built.data.entries['stage.export'].what).toBe('Save the song as files: the same choices as File, Save as.');
    expect(built.data.entries['stage.export'].title.indexOf('hover help')).toBe(-1);
  });
  it("an item with no words of its own takes its own label as the card's title", () => {
    const rows = make.parse(['| Id | Wording | Hover help |', '|---|---|---|',
      '| `x.y` | (no label: the chosen thing clicked again) | Does a thing. |', ''].join('\n'));
    expect(rows.entries['x.y'].title).toBe('{label}');
    expect(built.data.entries['studio.env.off'].title).toBe('{label}');
  });
  it('a stand-in table with its help column gives each new id its card, titled by its words', () => {
    const rows = make.parse(['| Stand-in | Id | Simple | Help (hover card) |', '|---|---|---|---|',
      '| `placeholder.x.one` | `x.one` | One | The first one. |',
      '| `placeholder.x.two` | `x.two` | Two | |'].join('\n'));
    expect(rows.entries['x.one']).toEqual({ title: 'One', what: 'The first one.', units: '', terms: [] });
    expect(rows.entries['x.two']).toBe(undefined);
    expect(rows.entries['placeholder.x.one']).toBe(undefined);
  });

  it("a card's title takes an item's final words from a words table, as the string table has them", () => {
    const rows = make.parse(['| Id | Wording | Hover help |', '|---|---|---|',
      '| `x.z` | Old words. | Does a thing. |', '',
      '| Id | Words |', '|---|---|',
      '| `x.z` | "New words." |', ''].join('\n'));
    expect(rows.entries['x.z']).toEqual({ title: 'New words.', what: 'Does a thing.', units: '', terms: [] });
    expect(built.data.entries['buzz.out-of-tune-lite'].title).toBe('Notes this high play without the buzz, so they stay in tune.');
  });

  it('the product name is only ever the {app} mark', () => {
    const name = ['Frenz', 'AY'].join('');
    const text = fs.readFileSync(make.OUT_REGISTRY, 'utf8') + fs.readFileSync(make.OUT_GLOSSARY, 'utf8');
    expect(text.indexOf(name)).toBe(-1);
  });
});

describe('the glossary', () => {
  const required = ['frame', 'arpeggio', 'ms', 'second', 'Hz', 'bpm', 'beat', 'bar', 'row', 'pattern', 'position', 'speed', 'tempo',
    'channel', 'virtual channel', 'note', 'octave', 'semitone', 'interval', 'cents', 'chord', 'root', 'major', 'minor', '7th', 'sus',
    'power chord', 'instrument', 'envelope', 'hardware envelope', 'buzzer', 'noise', 'tone', 'mixer', 'volume', 'period', 'clock',
    'MHz', 'AY', 'YM', 'PT3', 'tracker', 'piano roll', 'notation', 'tab', 'export', '.tap', 'KB', 'byte', 'T-state', 'player', 'loop',
    'ornament', 'sample', 'register'];
  const names = built.data.glossary.map((g) => g.term.toLowerCase());
  it('holds the launch minimum of docs/17 section 5', () => {
    const missing = required.filter((r) => names.indexOf(r.toLowerCase()) === -1 && !built.data.glossary.some((g) => g.aka.some((a) => a.toLowerCase() === r.toLowerCase())));
    expect(missing).toEqual([]);
  });
  it('gives each term a plain sentence and keeps every term once', () => {
    expect(built.data.glossary.filter((g) => !g.plain)).toEqual([]);
    expect(names.length).toBe(new Set(names).size);
  });
  it('carries no dagger marks', () => {
    expect(built.data.glossary.filter((g) => g.term.indexOf('†') !== -1)).toEqual([]);
  });
});
