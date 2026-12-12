// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NOT-002, UIX-028. In Pro, Follow is one switch shared by every view, Notation and Tab included
// (D0k, 11 December 2026): the Follow buttons in the Notation bar and in Tab's mode row show and change that
// one switch; turned off or on in one, it is off or on in all; pressed while a hand scroll has paused
// following, it resumes it.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { createDocument } = require('../../helpers/mini-dom.js');
const App = load('src/ui/frame.js');
const { createStore } = App.ui;
const { createSong } = App.core;

const make = () => createStore({ song: createSong({ rows: 8, speed: 3 }), view: 'pro' });
const click = (el) => el.dispatchEvent({ type: 'click', bubbles: true });

describe('a Follow button of a view is the shared switch', () => {
  it('shows the shared switch as it is now, and as it changes', () => {
    const doc = createDocument();
    const store = make();
    const b = App.ui.followSwitch(doc, store, { class: 'segment notation-follow' });
    expect(b.getAttribute('aria-pressed')).toBe('true');
    expect(b.classList.contains('notation-follow')).toBe(true);
    store.set({ follow: false });
    expect(b.getAttribute('aria-pressed')).toBe('false');
  });

  it('pressed, it turns the shared switch off and on; two buttons agree', () => {
    const doc = createDocument();
    const store = make();
    const a = App.ui.followSwitch(doc, store, { class: 'notation-follow' });
    const b = App.ui.followSwitch(doc, store, { class: 'tab-follow' });
    click(a);
    expect(store.state.follow).toBe(false);
    expect(b.getAttribute('aria-pressed')).toBe('false');
    click(b);
    expect(store.state.follow).toBe(true);
    expect(a.getAttribute('aria-pressed')).toBe('true');
  });

  it('a hand scroll in one view pauses following for all; the button then resumes it', () => {
    const doc = createDocument();
    const store = make();
    const a = App.ui.followSwitch(doc, store, { class: 'notation-follow' });
    store.set({ playing: true, playPosition: 0, playRow: 1 });
    App.ui.pauseFollow(store);
    expect(store.state).toMatchObject({ follow: false, followPaused: true });
    expect(a.getAttribute('aria-pressed')).toBe('false');
    click(a);
    expect(store.state).toMatchObject({ follow: true, followPaused: false });
    expect(App.ui.following(store.state)).toBe(true);
  });
});
