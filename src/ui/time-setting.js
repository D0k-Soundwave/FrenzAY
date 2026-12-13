// SPDX-License-Identifier: GPL-3.0-or-later
// The View menu (UIX-030, boards desktop-155, 156): the "View" label opens a
// small menu with Simple or Pro and "Time is shown as": Seconds first or
// Bars first. One choice for every screen; once made it stays through a change
// between Simple and Pro. Until then the user's own default for the view on
// screen (Settings) decides: seconds first in Simple, bars first in Pro.
//
//   App.ui.openViewMenu(doc, store, anchor) -> { element, close() }
// Loaded at start-up; the styles are in time-bar.css.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  var open = null;

  function openViewMenu(doc, store, anchor) {
    if (open) { open.close(); return null; }
    var h = ui.h, t = ui.t;
    var model = ui.timeModel;
    var root = (anchor.closest && anchor.closest('#app')) || doc.body;
    var element = h(doc, 'div', { class: 'view-pop', role: 'dialog', 'aria-label': t('time.view-title'), 'data-help': 'time.setting' });

    function choice(id, label, example) {
      return h(doc, 'button', {
        class: 'view-pop-choice', type: 'button', role: 'radio', 'data-first': id,
        'aria-checked': String(model.leads(store.state) === id),
        on: { click: function () { store.set({ timeFirst: id }); } }
      }, [h(doc, 'span', { text: label }), h(doc, 'span', { class: 'view-pop-eg', text: example })]);
    }
    function draw() {
      ui.clear(element);
      var state = store.state;
      var seg = function (id, label) {
        return h(doc, 'button', {
          class: 'segment', type: 'button', role: 'radio', 'aria-checked': String(state.view === id), text: label,
          on: { click: function () { store.set({ view: id }); } }
        });
      };
      [
        h(doc, 'h3', { text: t('time.view-title') }),
        h(doc, 'div', { class: 'view-pop-row' }, [
          h(doc, 'span', { text: t('time.view-simple-pro') }),
          h(doc, 'div', { class: 'segments', role: 'radiogroup', 'aria-label': t('top.view.label') }, [seg('simple', t('top.view.simple')), seg('pro', t('top.view.pro'))])
        ]),
        h(doc, 'div', { class: 'view-pop-title', text: t('time.setting.title') }),
        h(doc, 'p', { class: 'view-pop-help', text: t('time.setting.help') }),
        h(doc, 'div', { role: 'radiogroup', 'aria-label': t('time.setting.title') }, [
          choice('seconds', t('time.seconds-first'), t('time.seconds-first.eg')),
          choice('bars', t('time.bars-first'), t('time.bars-first.eg'))
        ]),
        h(doc, 'p', { class: 'view-pop-note', text: t('time.setting.note') })
      ].forEach(function (x) { element.appendChild(x); });
    }
    var unsubscribe = store.subscribe(function (state, changed) {
      if (changed.indexOf('timeFirst') !== -1 || changed.indexOf('timeDefault') !== -1 || changed.indexOf('view') !== -1) draw();
    });
    function away(e) { if (!element.contains(e.target) && !anchor.contains(e.target)) close(); }
    function key(e) { if (e.key === 'Escape') { e.stopPropagation(); close(); anchor.focus(); } }
    function close() {
      if (!open) return;
      open = null;
      if (unsubscribe) unsubscribe();
      doc.removeEventListener('pointerdown', away, true);
      doc.removeEventListener('keydown', key, true);
      anchor.setAttribute('aria-expanded', 'false');
      if (element.parentNode) element.parentNode.removeChild(element);
    }
    draw();
    root.appendChild(element);
    anchor.setAttribute('aria-expanded', 'true');
    doc.addEventListener('pointerdown', away, true);
    doc.addEventListener('keydown', key, true);
    open = { element: element, close: close };
    var first = element.querySelector('[aria-checked="true"]');
    if (first) first.focus();
    return open;
  }

  ui.openViewMenu = openViewMenu;
})();
