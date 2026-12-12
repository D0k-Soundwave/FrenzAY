// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-025, UIX-021. What is playing here on a tablet and a phone held sideways: a sheet. The phone has no
// toolbar row (board phone-02), so the sheet is also opened from Pro's More menu: open() shows it, Close and
// Escape put it away, and it is shown only on Pro's Write stage away from the desktop.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { createDocument } = require('../../helpers/mini-dom.js');
const App = load('src/ui/frame.js');
load('src/ui/tracker-model.js');
load('src/core/state-here.js');
load('src/ui/strings-here-en.js');
load('src/ui/playing-here-model.js');
load('src/ui/playing-here.js');
const { core, ui } = App;
const doc = createDocument();

function make(layoutClass) {
  const store = ui.createStore({ song: core.createSong({ rows: 16, speed: 6 }), view: 'pro', stage: 'write' });
  store.set({ layoutClass });
  const here = ui.createPlayingHere(doc, store);
  doc.body.appendChild(here.sheet);
  here.update(store.state, null);
  return { store, here };
}

describe('the sheet opened from More', () => {
  it('open() shows the sheet on a phone; the toolbar button says it is open', () => {
    const { here } = make('phone');
    expect(here.sheet.hidden).toBe(true);
    here.open();
    expect(here.sheet.hidden).toBe(false);
    expect(here.button.getAttribute('aria-expanded')).toBe('true');
    expect(here.isOpen()).toBe(true);
  });

  it('shows nothing on another stage, and on a desktop open() leaves the sheet away (the tab is there)', () => {
    const { store, here } = make('desktop');
    here.open();
    expect(here.sheet.hidden).toBe(true);
    store.set({ layoutClass: 'phone', stage: 'sound' });
    here.update(store.state, null);
    expect(here.sheet.hidden).toBe(true);
  });
});
