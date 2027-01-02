// SPDX-License-Identifier: GPL-3.0-or-later
// Three ways in (UIX-026; docs/design/pro-grid.md section 9 point 1; boards
// desktop-55, tablet-39, tablet-40): the first-start choice "How do you like
// to work?" and the same choice in Settings. It only sets the starting
// layout: New to music tools opens Simple view, I use a DAW the Timeline
// layout, I use trackers the Classic layout, and Skip opens Simple. The song
// and everything in the app stay as they are.
//
// Pure: no page. Loaded on first use, with the choice and with Settings.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  var WAYS = ['new', 'daw', 'trackers'];
  // The way chosen is kept in the quick settings under this name, so the
  // first picture of the next visit knows the question was answered.
  var SETTING = 'startChoice';

  // What a way changes on screen: the view, and for Pro the layout.
  function patchFor(way) {
    if (way === 'new' || way === 'skip') return { view: 'simple' };
    if (way === 'daw') return { view: 'pro', proLayout: 'timeline' };
    if (way === 'trackers') return { view: 'pro', proLayout: 'classic' };
    throw new RangeError('no such way: ' + way);
  }

  // The way the screen is in now (Settings shows it chosen), or null for
  // Pro's Standard layout, which no card names.
  function wayOf(state) {
    if (state.view === 'simple') return 'new';
    if (state.proLayout === 'timeline') return 'daw';
    if (state.proLayout === 'classic') return 'trackers';
    return null;
  }

  // The front page (UIX-046): the order on opening. offered: a restore of earlier work is on screen, which always comes
  // first. remember: the Remember my choice tick; last: the card picked last ('tracker' or 'choices').
  // -> 'restore', 'tracker', 'choices' or 'front' (the front page itself).
  var CARDS = ['tracker', 'choices'];
  function opening(offered, remember, last) {
    if (offered) return 'restore';
    if (remember === true && CARDS.indexOf(last) !== -1) return last;
    return 'front';
  }

  // Puts a way on screen: the view, and in Pro the layout as the Layout
  // switch does (frame.js ui.chooseLayout), so the song, the cursor and
  // playback are kept.
  ui.useWay = function (store, way) {
    var patch = patchFor(way);
    if (patch.view === 'simple') { if (store.state.view !== 'simple') store.set({ view: 'simple' }); return; }
    if (store.state.view !== 'pro') store.set({ view: 'pro' });
    if (ui.chooseLayout) ui.chooseLayout(store, patch.proLayout); else store.set({ proLayout: patch.proLayout });
  };

  ui.workWays = Object.freeze({ WAYS: WAYS, FIRST: WAYS[0], SETTING: SETTING, CARDS: CARDS, patchFor: patchFor, wayOf: wayOf, opening: opening });
})();
