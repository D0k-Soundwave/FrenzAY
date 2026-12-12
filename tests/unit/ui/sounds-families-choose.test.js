// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-026, SND-017. My sounds on a phone held sideways (approved board of 12 December 2026, from phone-37):
// the touch Choose switch sits at the right end of the row of sound families, shown while My sounds is the family
// shown in Simple, and it is the same switch as everywhere (one setting, chooseAdds). The style sheets show it on
// a phone only and hide My sounds' heading switch there; on a desktop and a tablet nothing changes.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { createDocument } = require('../../helpers/mini-dom.js');
const App = load('src/ui/sounds.js');
const doc = createDocument();
const click = (el) => el.dispatchEvent({ type: 'click', bubbles: true, target: el, button: 0 });

function make(view) {
  const store = App.ui.createStore({ song: App.core.createSong({ rows: 32 }), view: view || 'simple', stage: 'sounds' });
  const s = App.ui.createSoundsStage(doc, store, {});
  doc.body.appendChild(s.element);
  s.update(store.state, null);
  return { store, el: s.element };
}
const sw = (el) => el.querySelector('.sound-families .families-choose');
const family = (el, id) => el.querySelector('.sound-family[data-family="' + id + '"]');

describe('the Choose switch at the end of the families row', () => {
  it('is the shared Choose switch, the families nav\'s last child', () => {
    const { el } = make();
    const b = sw(el);
    expect(!!b).toBe(true);
    expect(b.classList.contains('ia-choose')).toBe(true);
    expect(b.textContent).toBe('Choose');
    const nav = el.querySelector('.sound-families');
    expect(nav.children[nav.children.length - 1]).toBe(b);
  });
  it('is shown only while My sounds is the family shown', () => {
    const { el } = make();
    const other = el.querySelectorAll('.sound-family').filter((b) => b.getAttribute('data-family') !== 'mine')[0];
    click(other);
    expect(sw(el).hidden).toBe(true);
    click(family(el, 'mine'));
    expect(sw(el).hidden).toBe(false);
  });
  it('turns the one Choose setting on and off', () => {
    const { el, store } = make();
    click(family(el, 'mine'));
    expect(!!store.state.chooseAdds).toBe(false);
    click(sw(el));
    expect(store.state.chooseAdds).toBe(true);
    expect(sw(el).getAttribute('aria-pressed')).toBe('true');
    click(sw(el));
    expect(store.state.chooseAdds).toBe(false);
  });
});
