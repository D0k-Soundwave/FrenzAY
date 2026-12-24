// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-042, EDT-024, NFR-011, UIX-002. The one keyboard dock (src/ui/key-dock.js, board desktop-215b): Octave
// with the range its keys cover, in the Note names form; two octaves and the top C; the line naming what the Keys
// choice does; Rest and Delete only where a grid takes the keys; Size steps through 112, 136 and 176 px of keys;
// off the grid a key is a note-on through the one input path (interact.js noteOn).
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { createDocument } = require('../../helpers/mini-dom.js');
const App = load('src/ui/frame.js');
const ui = App.ui;

function song() { return App.core.createSong ? App.core.createSong() : { samples: [], patterns: [{ rows: 64, channels: [[], [], []] }], positions: [0] }; }

function make(o) {
  const doc = createDocument();
  const store = ui.createStore({ song: song(), view: 'pro' });
  store.set({ octave: 4, keys: 'write' });
  const dock = ui.createKeyDock(doc, store, o || {});
  make.last = { doc, store, dock, el: dock.element };
  return make.last;
}
const text = (el, sel) => el.querySelector(sel).textContent;

describe('the keyboard dock', () => {
  it('two octaves and the top C, from the C of Octave; the range in the Note names form', () => {
    const { store, dock, el } = make();
    const keys = dock.piano.keys();
    expect(keys.length).toBe(25);
    expect(keys.filter((k) => k.classList.contains('key-white')).length).toBe(15);
    expect(keys[0].getAttribute('data-note')).toBe('60');
    expect(text(el, '.key-dock-range')).toBe('C-4 to C-6');
    expect(text(el, '.touch-octave-value')).toBe('4');
    store.set({ octave: 3 });
    expect(keys[0].getAttribute('data-note')).toBe('48');
    expect(text(el, '.key-dock-range')).toBe('C-3 to C-5');
  });
  it('the line names the Keys choice and what it does; the Sound stage only plays', () => {
    const { store, el } = make();
    expect(text(el, '.key-dock-choice-name')).toBe(ui.t('keys.write'));
    expect(text(el, '.key-dock-does')).toBe(ui.t('keyboard.line.write'));
    expect(el.querySelector('.key-dock-computer').hidden).toBe(false);
    store.set({ keys: 'try' });
    expect(text(el, '.key-dock-choice-name')).toBe(ui.t('keys.try'));
    expect(el.querySelector('.key-dock-does').hidden).toBe(true);
    store.set({ stage: 'sound' });
    expect(text(el, '.key-dock-does')).toBe(ui.t('keyboard.line.sound'));
    expect(el.querySelector('.key-dock-choice').hidden).toBe(true);
  });
  it('Simple recording: the line says Record and the foot says where the notes go', () => {
    const { store, el } = make({ keysNow: () => 'record' });
    store.set({ view: 'simple' });
    expect(text(el, '.key-dock-does')).toBe(ui.t('keyboard.line.record'));
    expect(el.querySelector('.key-dock-foot').hidden).toBe(false);
    expect(text(el, '.key-dock-foot')).toBe(ui.t('keyboard.line.record-part'));
  });
  it('a key goes to the grid when one takes the keys: its computer key, then hold for length', () => {
    const sent = [], held = [];
    const grid = { send: (k) => sent.push(k), hold: { begin: (keyEl, e, at) => held.push(at.row), move() {}, end() {} } };
    const { dock, el } = make({ grid: () => grid });
    const c = dock.piano.keys()[0];
    c.dispatchEvent({ type: 'pointerdown', target: c, button: 0, preventDefault() {} });
    expect(sent).toEqual(['z']);
    expect(held).toEqual([0]);
    el.querySelector('.touch-rest').dispatchEvent({ type: 'click' });
    el.querySelector('.touch-delete').dispatchEvent({ type: 'click' });
    expect(sent).toEqual(['z', 'a', 'Delete']);
    expect(el.getAttribute('data-grid')).toBe('on');
  });
  it('with no grid a key is a note-on through the one input path; Rest and Delete are off', () => {
    const { store, dock, el } = make({ grid: () => null });
    const got = [];
    ui.interact.takeNotes({ screen: 'studio', element: { contains: () => false, isConnected: true, getClientRects: () => [1], addEventListener() {} }, on: (n) => got.push(n) });
    const c = dock.piano.keys()[2];
    c.dispatchEvent({ type: 'pointerdown', target: c, button: 0, preventDefault() {} });
    expect(got).toEqual([Number(c.getAttribute('data-note'))]);
    expect(el.getAttribute('data-grid')).toBe('off');
    expect(el.querySelector('.touch-rest').disabled).toBe(true);
    expect(store.canUndo()).toBe(false);
  });
  it('Size steps through the three heights and names them', () => {
    let keys = 112;
    const { el } = make({ size: { keys: () => keys, set: (px) => { keys = px; } } });
    expect(el.querySelector('.key-dock-size')).toBe(null);
    make.last.dock.placed('dock');
    expect(text(el, '.key-dock-size-name')).toBe(ui.t('keyboard.size.small'));
    const [smaller, larger] = el.querySelectorAll('.key-dock-size-button');
    expect(smaller.disabled).toBe(true);
    larger.dispatchEvent({ type: 'click' });
    expect(keys).toBe(136);
    expect(text(el, '.key-dock-size-name')).toBe(ui.t('keyboard.size.medium'));
    larger.dispatchEvent({ type: 'click' });
    expect(keys).toBe(176);
    expect(larger.disabled).toBe(true);
    expect(ui.keyDockSizes.map((s) => s.keys)).toEqual([112, 136, 176]);
  });
  it('a lit key (the Instrument Studio\'s test note) stays lit when the dock is drawn again', () => {
    const { store, dock } = make();
    dock.light(62);
    store.set({ keys: 'try' });
    const at = (n) => dock.piano.keys().filter((x) => x.getAttribute('data-note') === String(n))[0];
    expect(at(62).classList.contains('lit')).toBe(true);
    dock.light(null);
    expect(at(62).classList.contains('lit')).toBe(false);
  });
  it('Alt+K is in the key list, user-settable like the other Alt keys, and free there', () => {
    load('src/ui/key-bindings.js');
    const kbs = ui.keyBindings;
    expect(kbs.action('keyboard-show').key).toBe('Alt+KeyK');
    expect(kbs.format('Alt+KeyK')).toBe('Alt+K');
    expect(kbs.ACTIONS.filter((x) => x.key === 'Alt+KeyK').length).toBe(1);
    const fs = require('node:fs'), path = require('node:path');
    const words = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'src', 'ui', 'strings-keys-settings-en.js'), 'utf8');
    expect(words).toContain("'keys.action.keyboard-show':");
  });
});
