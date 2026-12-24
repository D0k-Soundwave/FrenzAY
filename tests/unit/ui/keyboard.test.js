// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-042, EDT-024, NFR-011, UIX-002. The one on-screen keyboard
// (src/ui/keyboard.js, board desktop-215b): one builder for every place that
// shows piano keys; each key shows its note in the Note names setting's form
// and the computer key that plays it (tracker-basics.js keyToNote's rows);
// lit and pressed keys keep both labels. A second builder in src/ui fails here.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { createDocument } = require('../../helpers/mini-dom.js');
const App = load('src/ui/keyboard.js');
const ui = App.ui;
const kb = ui.keyboard;

const ROOT = path.join(__dirname, '..', '..', '..');
const UI = path.join(ROOT, 'src', 'ui');
const read = (f) => fs.readFileSync(path.join(UI, f), 'utf8');

describe('the keys and their places', () => {
  it('two octaves and the top C: 15 white keys, 10 black; a black key over the seam of its two white keys', () => {
    const shape = kb.layout(25);
    const whites = shape.filter((k) => !k.black), blacks = shape.filter((k) => k.black);
    expect(whites.length).toBe(15);
    expect(blacks.length).toBe(10);
    const w = 100 / 15;
    whites.forEach((k, i) => { expect(k.left).toBeCloseTo(i * w, 9); expect(k.width).toBeCloseTo(w, 9); });
    for (const b of blacks) {
      expect(b.left + b.width / 2).toBeCloseTo((b.at + 1) * w, 9);
      expect(whites[b.at].k).toBe(b.k - 1);
    }
    expect(kb.layout(12).filter((k) => !k.black).length).toBe(7);
    expect(kb.layout(24).filter((k) => !k.black).length).toBe(14);
  });
  it('the computer key on each key is the one that plays it (keyToNote), Z to M and Q to I', () => {
    const letters = [];
    for (let k = 0; k < 25; k++) letters.push(ui.tracker.keyLetter(k));
    expect(letters.join('')).toBe('zsxdcvgbhnjm' + 'q2w3er5t6y7ui');
    for (const octave of [2, 4, 6]) {
      letters.forEach((l, k) => expect(ui.tracker.keyToNote(l, octave, false)).toBe((octave + 1) * 12 + k));
    }
    expect(ui.tracker.keyLetter(25)).toBe('');
  });
  it('the note follows the Note names setting: C-4 in the tracker form, C4 in the music form', () => {
    ui.tracker.setDisplay({ noteNames: 'tracker' });
    expect(kb.labelOf(60)).toEqual({ full: 'C-4', name: 'C-', octave: '4', short: 'C' });
    expect(kb.labelOf(61)).toEqual({ full: 'C#4', name: 'C#', octave: '4', short: 'C#' });
    ui.tracker.setDisplay({ noteNames: 'music' });
    expect(kb.labelOf(60)).toEqual({ full: 'C4', name: 'C', octave: '4', short: 'C' });
    ui.tracker.setDisplay({ noteNames: 'tracker' });
  });
});

describe('a keyboard drawn', () => {
  const doc = createDocument();
  it('each key: its note (name and octave, the octave droppable), its key cap, its note number and a spoken name', () => {
    const got = [];
    const k = kb.create(doc, { label: 'Keys', on: { pointerdown: (e, key) => got.push([key.note, key.letter]) } });
    k.draw(60);
    const keys = k.keys();
    expect(keys.length).toBe(25);
    const c = keys[0];
    expect(c.getAttribute('data-note')).toBe('60');
    expect(c.getAttribute('data-key')).toBe('z');
    expect(c.getAttribute('aria-label')).toBe('C-4');
    expect(c.querySelector('.key-name').textContent).toBe('C');
    expect(c.querySelector('.key-octave').textContent).toBe('-4');
    expect(c.querySelector('.key-cap').textContent).toBe('Z');
    const top = keys.filter((x) => x.getAttribute('data-note') === '84')[0];
    expect(top.querySelector('.key-cap').textContent).toBe('I');
    c.dispatchEvent({ type: 'pointerdown', target: c, button: 0, preventDefault() {} });
    expect(got).toEqual([[60, 'z']]);
    // Octave moves the keys: the same key, an octave up.
    k.draw(72);
    expect(c.getAttribute('data-note')).toBe('72');
    expect(c.querySelector('.key-octave').textContent).toBe('-5');
  });
  it('lit, root and step marks; a lit key keeps both labels', () => {
    const k = kb.create(doc, {});
    k.draw(48, (n) => (n === 48 ? { root: true } : n === 52 ? { step: true } : n === 55 ? { lit: true } : null));
    const at = (n) => k.keys().filter((x) => x.getAttribute('data-note') === String(n))[0];
    expect(at(48).classList.contains('key-root')).toBe(true);
    expect(at(52).classList.contains('key-step')).toBe(true);
    expect(at(55).classList.contains('lit')).toBe(true);
    expect(at(55).querySelector('.key-name').textContent).toBe('G');
    expect(at(55).querySelector('.key-cap').textContent).toBe('B');
    k.light(50);
    expect(at(55).classList.contains('lit')).toBe(false);
    expect(at(50).classList.contains('lit')).toBe(true);
  });
  it('without computer keys (the phone pad) a key has no key cap', () => {
    const k = kb.create(doc, { count: 12, letters: false });
    k.draw(60);
    expect(k.keys().length).toBe(12);
    expect(k.keys()[0].querySelector('.key-cap')).toBe(null);
    expect(k.keys()[0].getAttribute('data-key')).toBe(null);
  });
});

describe('one keyboard in the app', () => {
  // A key element of a piano made anywhere else: a class of its own for piano keys, or white and black keys chosen in place.
  const BUILDER = /'(white|black)' : '(white|black)'|['" ](key-white|key-black|piano-key|arp-key|mine-key|pad-key)\b|1: 1, 3: 1, 6: 1, 8: 1, 10: 1/;
  it('no file in src/ui but keyboard.js builds piano keys', () => {
    const found = fs.readdirSync(UI).filter((f) => /\.js$/.test(f) && f !== 'keyboard.js' && BUILDER.test(read(f)));
    expect(found).toEqual([]);
  });
  it('every place that shows piano keys draws them with it', () => {
    for (const f of ['key-dock.js', 'chords-stage.js', 'my-sounds.js', 'notation-view.js']) {
      expect(read(f).indexOf('ui.keyboard.create('), f).toBeGreaterThan(-1);
    }
  });
  // One dock (board desktop-215b): the desktop's Keyboard tab, the tablet's and phone's keys under the grid and the
  // Instrument Studio's keys are the one dock of key-dock.js; neither the touch pieces nor the Studio make keys or a
  // Show button of their own.
  it('one keyboard dock: the touch pieces and the Instrument Studio make no keys and no dock of their own', () => {
    for (const f of ['pro-touch.js', 'instrument-studio.js', 'timeline.js']) {
      const src = read(f);
      expect(src.indexOf('ui.keyboard.create('), f).toBe(-1);
      expect(/touch-dock|touch-keys-show|studio-touch-keys|studio-keys-show|timeline-keys/.test(src), f).toBe(false);
    }
    expect(read('frame.js')).toContain('ui.createKeyDock(');
  });
  it('the dock loads at start-up, after the keyboard it draws with', () => {
    const start = App.files.start;
    expect(start.indexOf('src/ui/key-dock.js')).toBeGreaterThan(start.indexOf('src/ui/keyboard.js'));
    expect(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')).toContain('src/ui/key-dock.js');
  });
  it('it loads at start-up, after the computer keys it prints (tracker-basics.js)', () => {
    const start = App.files.start;
    expect(start.indexOf('src/ui/keyboard.js')).toBeGreaterThan(start.indexOf('src/ui/tracker-basics.js'));
    expect(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')).toContain('src/ui/keyboard.js');
  });
  it('the narrow-key rules: white keys drop the octave under 16 px and the key cap under 20 px; black keys the octave under 22 px and the note under 13 px', () => {
    const css = fs.readFileSync(path.join(UI, 'frame.css'), 'utf8');
    expect(css).toMatch(/@container key \(width < 20px\) \{ #app \.keyboard \.key-cap \{ display: none; \} \}/);
    expect(css).toMatch(/@container key \(width < 16px\) \{ #app \.keyboard \.key-white \.key-octave \{ display: none; \} \}/);
    expect(css).toMatch(/@container key \(width < 22px\) \{ #app \.keyboard \.key-black \.key-octave \{ display: none; \} \}/);
    expect(css).toMatch(/@container key \(width < 13px\) \{ #app \.keyboard \.key-black \.key-note \{ display: none; \} \}/);
  });
});
