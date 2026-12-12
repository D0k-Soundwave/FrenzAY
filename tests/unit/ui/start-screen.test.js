// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: BGN-013, BGN-014, UIX-003. The Start screen for ten starters drawn on a stand-in page (no layout; the browser
// specs check sizes): all ten cards at once with no More styles button; a card touched plays its tune first and
// is then chosen; the bar under the cards (Stop, the style's two lines, Start empty, Start with); Empty has one button
// only (Start empty); Stop and a second touch stop the tune. Boards desktop-78 and 79, tablet-57 and 58, phone-55 and 56.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { createDocument } = require('../../helpers/mini-dom.js');
load('src/ui/dom.js');
load('src/ui/icons.js');
load('src/ui/strings-en.js');
load('src/ui/strings-start-en.js');
load('src/presets/styles.js');
load('src/presets/songs.js');
const App = load('src/ui/start.js');
const ui = App.ui;
const doc = createDocument();

function make() {
  const log = [];
  const store = { state: { playing: false, sampling: null, song: { title: 'x' } } };
  const o = {
    playDemo() {}, lessons() {}, open() {}, bringIn() {}, startTab() {}, openExample() {}, recent: () => Promise.resolve([]), openRecent() {},
    // As the page does: the tune plays unless it is the sounding one (then it stops); Empty plays nothing.
    sample(id) {
      log.push('sample:' + id);
      if (id === 'empty') { store.state.sampling = null; return; }
      store.state.sampling = store.state.sampling === id ? null : id;
    },
    startStyle(id) { log.push('with:' + id); },
    startEmpty(id) { log.push('empty:' + id); }
  };
  const stage = ui.createStartStage(doc, store, o);
  doc.body.appendChild(stage.element);
  const el = stage.element;
  const click = (n) => n.dispatchEvent({ type: 'click', bubbles: true, target: n, button: 0 });
  const card = (id) => el.querySelector('.style-card[data-style="' + id + '"]');
  const bar = () => el.querySelector('.start-with');
  const buttons = () => bar().querySelectorAll('button').map((b) => b.textContent || b.getAttribute('aria-label'));
  const changed = () => stage.update(store.state, null);
  return { store, stage, el, log, click, card, bar, buttons, changed };
}
const NAMES = ['Game loop', 'Demo tune', 'Sci-fi', 'Drum and bass', 'Italo disco', 'Blues', 'Reggae and ska', 'Metal', 'Lo-fi beats', 'Empty'];

describe('the ten starters on Start', () => {
  it('shows all ten cards at once, in the boards\' order, and no More styles button', () => {
    const { el } = make();
    expect(el.querySelectorAll('.style-card').map((c) => c.querySelector('.style-name').textContent)).toEqual(NAMES);
    expect(el.querySelectorAll('.style-more').length).toBe(0);
    expect(el.querySelectorAll('.style-sample').length).toBe(10);
  });

  it('nothing chosen: a Start with button waiting and what it loads', () => {
    const { bar, el } = make();
    const b = bar().querySelector('.start-with-button');
    expect(b.disabled || b.hasAttribute('disabled')).toBe(true);
    expect(b.textContent).toBe('Start with ...');
    expect(el.querySelector('.start-loads')).not.toBe(null);
    expect(el.querySelectorAll('.start-stop').length).toBe(0);
  });

  it('a card touched plays its tune first, then is chosen: Stop, its name and two lines, Start empty, Start with', () => {
    const { click, card, log, buttons, el, store, changed } = make();
    click(card('blues'));
    expect(log).toEqual(['sample:blues']);
    expect(card('blues').getAttribute('aria-pressed')).toBe('true');
    expect(card('blues').classList.contains('selected')).toBe(true);
    changed();
    expect(buttons()).toEqual(['Stop the sample of Blues', 'Start empty', 'Start with Blues']);
    expect(el.querySelector('.start-chosen-name').textContent).toBe('Blues');
    expect(el.querySelector('.start-chosen-lines').textContent).toBe('Band set · 12-bar form, shuffle');
    expect(card('blues').getAttribute('aria-label')).toBe('Stop the sample of Blues');
    expect(store.state.sampling).toBe('blues');
  });

  it('the card in the bar and the card itself stop the tune; the bar then offers it again', () => {
    const { click, card, log, buttons, el, store, changed } = make();
    click(card('metal')); changed();
    click(el.querySelector('.start-stop')); changed();
    expect(log).toEqual(['sample:metal', 'sample:metal']);
    expect(store.state.sampling).toBe(null);
    expect(buttons()[0]).toBe('Hear a sample of Metal');
    expect(card('metal').getAttribute('aria-label')).toBe('Hear a sample of Metal');
    // Touched again: it plays again.
    click(card('metal')); changed();
    expect(store.state.sampling).toBe('metal');
    // A second touch while it sounds stops it, and the card stays chosen.
    click(card('metal')); changed();
    expect(store.state.sampling).toBe(null);
    expect(card('metal').getAttribute('aria-pressed')).toBe('true');
  });

  it('choosing another card moves the choice and the bar', () => {
    const { click, card, buttons, el, changed, store } = make();
    click(card('blues')); changed();
    click(card('sciFi')); changed();
    expect(card('blues').getAttribute('aria-pressed')).toBe('false');
    expect(card('sciFi').getAttribute('aria-pressed')).toBe('true');
    expect(store.state.sampling).toBe('sciFi');
    expect(el.querySelector('.start-chosen-name').textContent).toBe('Sci-fi');
    expect(buttons()).toEqual(['Stop the sample of Sci-fi', 'Start empty', 'Start with Sci-fi']);
  });

  it('Start empty and Start with ask for their own song', () => {
    const { click, card, el, log } = make();
    click(card('reggaeSka'));
    click(el.querySelector('.start-empty-button'));
    click(el.querySelector('.start-with-button'));
    expect(log.slice(1)).toEqual(['empty:reggaeSka', 'with:reggaeSka']);
  });

  it('Empty has one button only: Start empty (no Stop, no Start with), and it plays nothing', () => {
    const { click, card, buttons, el, log, store, changed } = make();
    click(card('blues')); changed();
    click(card('empty')); changed();
    expect(buttons()).toEqual(['Start empty']);
    expect(el.querySelectorAll('.start-with-button').length).toBe(0);
    expect(el.querySelectorAll('.start-stop').length).toBe(0);
    expect(el.querySelector('.start-chosen-name').textContent).toBe('Empty');
    expect(el.querySelector('.start-chosen-lines').textContent).toBe('Nothing written yet · Start from silence');
    // It stopped the other tune and started none.
    expect(store.state.sampling).toBe(null);
    click(el.querySelector('.start-empty-button'));
    expect(log[log.length - 1]).toBe('empty:empty');
    expect(card('empty').getAttribute('aria-label')).toBe('Empty');
  });

  it('every card is one button, 44 px or more by its style sheets, with a mark that is not a button of its own', () => {
    const { el } = make();
    el.querySelectorAll('.style-card').forEach((c) => {
      expect(c.tagName).toBe('BUTTON');
      expect(c.querySelectorAll('button').length).toBe(0);
      expect(c.querySelectorAll('[role="button"]').length).toBe(0);
    });
  });

  it('the four other ways in are there: Carry on, Bring music in, Learn by example, Write in guitar tab', () => {
    const { el } = make();
    expect(el.querySelectorAll('.start-card h3').map((h) => h.textContent)).toEqual(['Carry on', 'Bring music in', 'Learn by example', 'Write in guitar tab']);
  });
});
