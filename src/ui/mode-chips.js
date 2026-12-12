// SPDX-License-Identifier: GPL-3.0-or-later
// The display-mode chips of a phone's Write stage (NOT-001, UIX-021;
// docs/15-notation-and-tab.md section 1; boards phone-31 to phone-34): round
// chips under the part row when the phone is upright and in the top bar when
// it is on its side. Pro offers Tracker, Piano roll, Notation and Tab;
// Simple offers Piano roll, Notation and Tab; neither offers Split. In Simple
// the chosen Notation or Tab fills the place of the piano roll.
//
//   App.ui.PHONE_CHIP_MIN: the least height and width of a chip, in px
//   App.ui.phoneModes(view) -> the modes the chips offer, in order
//   App.ui.phoneModeShown(view, mode) -> the chip a stored mode stands for
//   App.ui.createModeChips(doc, store, { topbar, before, proHost (a function), writeEl,
//     onNote }) -> { element, update(state, changed) }
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  var PRO = ['tracker', 'roll', 'notation', 'tab'];
  var SIMPLE = ['roll', 'notation', 'tab'];
  ui.PHONE_CHIP_MIN = 44;

  function phoneModes(view) { return (view === 'simple' ? SIMPLE : PRO).slice(); }

  function phoneModeShown(view, mode) {
    var list = view === 'simple' ? SIMPLE : PRO;
    if (list.indexOf(mode) !== -1) return mode;
    return view === 'simple' ? 'roll' : 'tracker';
  }

  function createModeChips(doc, store, options) {
    var o = options || {};
    var h = ui.h, t = ui.t;
    var element = h(doc, 'div', { class: 'mode-chips', role: 'radiogroup', 'aria-label': t('write.mode.label'), hidden: true });
    var builtFor = null;
    var buttons = [];

    function build(view) {
      builtFor = view;
      ui.clear(element);
      buttons = phoneModes(view).map(function (mode) {
        var b = h(doc, 'button', {
          class: 'mode-chip', type: 'button', role: 'radio', 'aria-checked': 'false', 'data-help': 'write.mode.' + mode, 'data-mode': mode,
          text: t('write.mode.' + mode), on: { click: function () { store.set({ displayMode: mode }); } }
        });
        element.appendChild(b);
        return { mode: mode, button: b };
      });
    }

    // ---- Simple: the score shown in the place of the piano roll
    var scoreHost = null;
    var scoreViews = {};
    var loading = false;
    function simpleScore(state, shown, changed) {
      var w = o.writeEl ? o.writeEl() : null;
      if (!w) return;
      var main = w.querySelector('.write-main');
      if (!main) return;
      if (!scoreHost) {
        scoreHost = h(doc, 'div', { class: 'simple-score', hidden: true });
        main.appendChild(scoreHost);
      }
      var score = shown === 'roll' ? '' : shown;
      w.setAttribute('data-score', score);
      scoreHost.hidden = !score;
      if (!score) return;
      if (!ui.createNotationView || !ui.createTabView || !ui.tracker || !ui.tracker.noteName) {
        if (!loading && App.load) {
          loading = true;
          // The score views use the Pro grid's note names; both load on first use.
          App.load('pro').then(function () { return App.load('notation'); })
            .then(function () { loading = false; update(store.state, null); }, function () { loading = false; });
        }
        return;
      }
      if (!scoreViews[score]) {
        var linked = function () { return true; };
        scoreViews[score] = score === 'tab'
          ? ui.createTabView(doc, store, { linked: linked, fit: false, onNote: o.onNote, follow: function () { return true; } })
          : ui.createNotationView(doc, store, { linked: linked, fit: false, onNote: o.onNote });
        scoreHost.appendChild(scoreViews[score].element);
      }
      Object.keys(scoreViews).forEach(function (k) { scoreViews[k].element.hidden = k !== score; });
      scoreViews[score].update(state, changed);
    }

    function place() {
      // The chips sit in the top bar (a phone is always held sideways, UIX-021).
      if (o.topbar && element.parentNode !== o.topbar) o.topbar.insertBefore(element, o.before || null);
    }

    function update(state, changed) {
      var simple = state.view === 'simple';
      var onWrite = simple ? ui.simpleModel.stageFor(state.stage) === 'write' : state.stage === 'write';
      var on = state.layoutClass === 'phone' && onWrite && !state.start;
      var w = o.writeEl ? o.writeEl() : null;
      if (!on) {
        element.hidden = true;
        if (w) w.setAttribute('data-score', '');
        if (scoreHost) scoreHost.hidden = true;
        return;
      }
      if (builtFor !== state.view) build(state.view);
      place();
      // Split has no chip on a phone: a Split left over from a larger screen
      // shows as the Tracker.
      if (!simple && state.displayMode === 'split') { store.set({ displayMode: 'tracker' }); return; }
      element.hidden = false;
      var shown = phoneModeShown(state.view, state.displayMode);
      buttons.forEach(function (b) { b.button.setAttribute('aria-checked', String(b.mode === shown)); });
      if (simple) simpleScore(state, shown, changed);
      else if (w) w.setAttribute('data-score', '');
    }

    return { element: element, update: update };
  }

  ui.phoneModes = phoneModes;
  ui.phoneModeShown = phoneModeShown;
  ui.createModeChips = createModeChips;
})();
