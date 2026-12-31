// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NFR-007. Help text BG (5 December 2026): every stand-in id has lost its
// prefix and carries the final words; no id under the old prefix is in any string
// table and no caller asks for one. Stand-ins the design names after BG wait
// under the prefix until the help text gives their words: the lessons'
// (lesson., 8 December 2026), as the help pages' (help.) always have.
'use strict';
const fs = require('fs');
const path = require('path');
const { describe, it, expect, load } = require('../../helpers/harness.js');

const ROOT = path.join(__dirname, '..', '..', '..');
const UI = path.join(ROOT, 'src', 'ui');
const PREFIX = 'place' + 'holder.';

let App = null;
for (const f of fs.readdirSync(UI).filter((n) => /^strings.*-en\.js$/.test(n)).sort()) App = load('src/ui/' + f);
const ui = App.ui;

// Section BG of the help text: id -> words, or { simple, pro }. A row the help
// text marks "(removed ...)" goes in bgGone: its string is taken out.
const bgGone = [];
function bgRows() {
  const lines = fs.readFileSync(path.join(ROOT, 'docs', 'design', 'help-text.md'), 'utf8').split(/\r?\n/);
  const rows = {};
  let on = false;
  for (const l of lines) {
    if (/^## BG\./.test(l)) { on = true; continue; }
    if (!on) continue;
    if (/^## /.test(l)) break;
    let m = /^\| `([^`]+)` \| "([^"]*)" \|$/.exec(l);
    if (m) { rows[m[1]] = m[2]; continue; }
    m = /^\| `([^`]+)` \| Simple "([^"]*)"; Pro "([^"]*)" \|$/.exec(l);
    if (m) { rows[m[1]] = { simple: m[2], pro: m[3] }; continue; }
    m = /^\| `([^`]+)` \| \(removed [^)]*\) \|$/.exec(l);
    if (m) bgGone.push(m[1]);
  }
  return rows;
}

// sound-name.octaveBuzzBass: its sound out of the library by D0k's marks, the
// string taken out by his ruling (8 December 2026); the row's removal is the help text's.
// update.reload: the update notice taken out with the offline copy (PLT-007,
// D0k 22 December 2026); its row's removal is the help text's.
// export.item.bars: the savings line taken out with the compact .xay (FMT-042,
// ruled 31 December 2026); its row's removal is the help text's.
// export.form.memory: the form-memory line taken out with the compact and stream players
// (EXP-044, help text CB); its row's removal is the help text's.
const REMOVED = ['arp.name', 'arp.new', 'export.form.memory', 'export.item.bars', 'make.library', 'sound-name.octaveBuzzBass', 'update.reload'];
// The four first-start lists are cut short in the design text (an escaped bar ends the cell).
const CUT = ['start-choice.daw.points', 'start-choice.new.points', 'start-choice.new.points.touch', 'start-choice.trackers.points'];
// BG's note: for these the table's words are Simple's; Pro keeps "Stems" (its own test below).
const SIMPLE_ONLY = ['export.stems', 'export.stems.by'];

describe('help text BG: the final words', () => {
  it('the strings taken out are gone', () => {
    expect(ui.hasString('sound-name.octaveBuzzBass')).toBe(false);
    expect(ui.hasString('update.reload')).toBe(false);
  });

  const rows = bgRows();

  it('reads the whole section', () => {
    expect(Object.keys(rows).length + bgGone.length).toBeGreaterThan(470);
  });

  it('every row the help text marks removed has no string', () => {
    expect(bgGone.length).toBeGreaterThan(0);
    expect(bgGone.filter((id) => ui.hasString(id))).toEqual([]);
  });

  it('no string id is left under the old prefix', () => {
    expect(ui.stringIds('en').filter((id) => id.indexOf(PREFIX) === 0)).toEqual([]);
  });

  it('every id has its words, in the Simple and the Pro form', () => {
    const wrong = [];
    for (const [id, words] of Object.entries(rows)) {
      if (REMOVED.indexOf(id) >= 0 || CUT.indexOf(id) >= 0) continue;
      if (!ui.hasString(id)) { wrong.push(id + ' missing'); continue; }
      const named = (x) => x.replace(/{app}/g, App.identity.name);
      const simple = named(typeof words === 'string' ? words : words.simple);
      const pro = named(typeof words === 'string' ? words : words.pro);
      if (ui.t(id, undefined, 'simple') !== simple) wrong.push(id + ' simple: ' + ui.t(id, undefined, 'simple'));
      if (SIMPLE_ONLY.indexOf(id) === -1 && ui.t(id, undefined, 'pro') !== pro) wrong.push(id + ' pro: ' + ui.t(id, undefined, 'pro'));
    }
    expect(wrong).toEqual([]);
  });

  it('the first-start lists are kept, their first line as the design gives it', () => {
    for (const id of CUT) {
      expect(ui.hasString(id), id).toBe(true);
      const first = /^\| `[^`]+` \| "([^"\\]*)/;
      const line = fs.readFileSync(path.join(ROOT, 'docs', 'design', 'help-text.md'), 'utf8').split(/\r?\n/).find((l) => l.indexOf('| `' + id + '` |') === 0);
      expect(ui.t(id).split('|')[0]).toBe(first.exec(line)[1]);
    }
  });

  it("the stems tile and its choice: Pro keeps Stems, Simple's file is One file per part (BG's note)", () => {
    for (const id of ['export.stems', 'export.stems.by']) {
      expect(ui.t(id, undefined, 'pro'), id).toBe('Stems');
      expect(ui.t(id, undefined, 'simple'), id).toBe(ui.t('share.stems', undefined, 'simple'));
    }
  });

  it('the three unused ids are gone', () => {
    for (const id of REMOVED) expect(ui.hasString(id), id).toBe(false);
  });

  it('the sound check summary has a one-idea form', () => {
    expect(ui.t('check.summary', { fix: 2, better: 1, idea: 3 })).toBe('2 to fix \u00b7 1 better \u00b7 3 ideas');
    expect(ui.t('check.summary.one', { fix: 2, better: 1, idea: 1 })).toBe('2 to fix \u00b7 1 better \u00b7 1 idea');
  });

  it('no source file asks for an id under the old prefix', () => {
    const found = [];
    const walk = (dir) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (/\.js$/.test(e.name)) {
          const src = fs.readFileSync(p, 'utf8');
          const re = new RegExp('[\'"`]' + PREFIX.replace('.', '\\.') + '(?!help\\.|lesson\\.)', 'g');
          if (re.test(src)) found.push(path.relative(ROOT, p));
        }
      }
    };
    walk(path.join(ROOT, 'src'));
    expect(found).toEqual([]);
  });
});
