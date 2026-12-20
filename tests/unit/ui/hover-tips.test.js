// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-016, UIX-018, NFR-011. One hover system for the whole app (D0k, 20 December 2026): an item's
// own hover words are shown by the shared help card after the same wait as every card, never by the
// browser's own tip. The shared element builder turns a title into those words (data-help-tip); code
// that sets them later goes through ui.setTip; screen readers keep the name the title gave. No file
// under src/ sets a title attribute on an element.
'use strict';
const fs = require('fs');
const path = require('path');
const { describe, it, expect, load, REPO_ROOT } = require('../../helpers/harness.js');
const { createDocument } = require('../../helpers/mini-dom.js');
load('src/ui/strings-en.js');
load('src/ui/help/units.js');
load('src/ui/strings-help-en.js');
load('src/ui/help/registry-data.js');
load('src/ui/help/glossary-data.js');
load('src/ui/help/help-model.js');
const App = load('src/ui/dom.js');
const ui = App.ui;
const h = ui.h;

describe('the shared element builder: a title is the item\'s words on the hover card', () => {
  it('never writes a title attribute; the words go to data-help-tip', () => {
    const doc = createDocument();
    const b = h(doc, 'button', { type: 'button', title: 'Set where the loop starts and ends', text: 'Loop' });
    expect(b.getAttribute('title')).toBe(null);
    expect(b.getAttribute('data-help-tip')).toBe('Set where the loop starts and ends');
    expect(ui.tipOf(b)).toBe('Set where the loop starts and ends');
  });
  it('an item with no other name takes the words as its name, as the title gave it', () => {
    const doc = createDocument();
    const icon = h(doc, 'button', { type: 'button', title: 'Choose' }, [h(doc, 'svg', {})]);
    expect(icon.getAttribute('aria-label')).toBe('Choose');
    // One with its own text, label or labelled-by keeps that name.
    expect(h(doc, 'button', { title: 'Words', text: 'Play' }).getAttribute('aria-label')).toBe(null);
    expect(h(doc, 'button', { title: 'Words', 'aria-label': 'Stop' }).getAttribute('aria-label')).toBe('Stop');
    expect(h(doc, 'button', { title: 'Words', 'aria-labelledby': 'x' }).getAttribute('aria-label')).toBe(null);
    expect(h(doc, 'img', { title: 'Words', alt: 'Picture' }).getAttribute('aria-label')).toBe(null);
  });
  it('a title given as false, null, undefined or empty leaves the item without words', () => {
    const doc = createDocument();
    [false, null, undefined, ''].forEach((v) => {
      const b = h(doc, 'button', { title: v });
      expect(b.getAttribute('data-help-tip')).toBe(null);
      expect(b.getAttribute('aria-label')).toBe(null);
    });
  });
});

describe('ui.setTip: words set or changed after the item is made', () => {
  it('changes the words, and the name it gave changes with them; taking the words off takes that name', () => {
    const doc = createDocument();
    const b = h(doc, 'button', { type: 'button' });
    ui.setTip(b, 'Nothing is playing');
    expect(b.getAttribute('data-help-tip')).toBe('Nothing is playing');
    expect(b.getAttribute('aria-label')).toBe('Nothing is playing');
    ui.setTip(b, 'Stop the song');
    expect(b.getAttribute('aria-label')).toBe('Stop the song');
    ui.setTip(b, null);
    expect(b.getAttribute('data-help-tip')).toBe(null);
    expect(b.getAttribute('aria-label')).toBe(null);
    expect(b.getAttribute('title')).toBe(null);
  });
  it('never takes away a name the item had of its own', () => {
    const doc = createDocument();
    const b = h(doc, 'button', { 'aria-label': 'Play' });
    ui.setTip(b, 'Play the song from the start');
    expect(b.getAttribute('aria-label')).toBe('Play');
    ui.setTip(b, null);
    expect(b.getAttribute('aria-label')).toBe('Play');
  });
  it('words added to words keep the first', () => {
    const doc = createDocument();
    const box = h(doc, 'span', { title: 'Kick' });
    ui.setTip(box, ui.tipOf(box) + ' · loud');
    expect(ui.tipOf(box)).toBe('Kick · loud');
  });
});

describe('the hover card for an item\'s own words', () => {
  it('an item with words and no help id: a card of its words alone, whole on one line', () => {
    const c = ui.help.card('', { tip: 'Set on row 00. Click to go there.' });
    expect(c.title).toBe('');
    expect(c.what).toBe('Set on row 00. Click to go there.');
    expect(c.lines).toEqual([]);
    expect(c.terms).toEqual([]);
    expect(ui.help.oneLine(c)).toBe('Set on row 00. Click to go there.');
  });
  it('an item with a help id and words: the card as before, with the words under its title', () => {
    const plain = ui.help.card('transport.play', {});
    const c = ui.help.card('transport.play', { tip: 'Nothing to play yet' });
    expect(c.title).toBe(plain.title);
    expect(c.what).toBe(plain.what);
    expect(c.tip).toBe('Nothing to play yet');
    expect(ui.help.oneLine(c)).toBe(plain.title + ': Nothing to play yet');
  });
  it('words that only repeat the title or the item\'s name are not shown twice', () => {
    const plain = ui.help.card('transport.play', {});
    expect(ui.help.card('transport.play', { tip: plain.title }).tip).toBe('');
    expect(ui.help.card('transport.play', { tip: 'Play', label: 'Play' }).tip).toBe('');
  });
});

describe('no code sets the browser\'s own tip', () => {
  it('no file under src/ sets, takes off or adds to a title attribute on an element', () => {
    const bad = [];
    const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).forEach((d) => {
      const p = path.join(dir, d.name);
      if (d.isDirectory()) return walk(p);
      if (!/\.js$/.test(d.name)) return;
      fs.readFileSync(p, 'utf8').split('\n').forEach((line, i) => {
        if (/setAttribute\(\s*['"]title['"]|setAttributeNS\([^,]*,\s*['"]title['"]/.test(line)) bad.push(path.relative(REPO_ROOT, p) + ':' + (i + 1));
        if (/createElementNS\([^)]*['"]title['"]\)/.test(line)) bad.push(path.relative(REPO_ROOT, p) + ':' + (i + 1));
      });
    });
    walk(path.join(REPO_ROOT, 'src'));
    expect(bad).toEqual([]);
  });
});
