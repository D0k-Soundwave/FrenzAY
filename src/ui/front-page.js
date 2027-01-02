// SPDX-License-Identifier: GPL-3.0-or-later
// The front page (UIX-046; docs/design/front-page.md; board desktop-221): the page the app opens on unless Remember my
// choice is on. The title with the app's icon, two large cards side by side (Straight to the tracker, Choices), and the
// Remember my choice tick under them. Nothing else. Tab order: tracker, Choices, tick; Enter on a card picks it.
// Loaded on first use, once.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  // root: the app's element. options: { remember (the tick now), pick(card) with 'tracker' or 'choices',
  // rememberChange(on), dismiss (true where Escape may close it: opened from File > Start page) }.
  function showFrontPage(root, options) {
    var doc = root.ownerDocument;
    var h = ui.h, t = ui.t;
    var picked = false;
    function card(id, main, close) {
      var el = h(doc, 'button', {
        class: 'front-card ' + (main ? 'front-card-main primary' : 'front-card-choices'), type: 'button', 'data-card': id,
        on: { click: function () { if (picked) return; picked = true; close(); options.pick(id); } }
      }, [
        h(doc, 'span', { class: 'front-card-title', text: t('front.' + (id === 'tracker' ? 'tracker' : 'choices')) }),
        h(doc, 'span', { class: 'front-card-sub', text: t('front.' + (id === 'tracker' ? 'tracker' : 'choices') + '.sub') })
      ]);
      ui.setTip(el, t('front.' + (id === 'tracker' ? 'tracker' : 'choices') + '.hover'));
      return el;
    }
    var shown = ui.openDialog(root, {
      name: t('front.title'), cls: 'front-page',
      escape: options.dismiss ? function (close) { close(); } : null,
      build: function (close) {
        var box = h(doc, 'input', {
          type: 'checkbox', id: 'front-remember', class: 'settings-check front-remember-box',
          on: { change: function () { options.rememberChange(box.checked); } }
        });
        box.checked = options.remember === true;
        var label = h(doc, 'label', { class: 'front-remember', for: 'front-remember' }, [box, h(doc, 'span', { text: t('front.remember') })]);
        ui.setTip(label, t('front.remember.hover'));
        return [
          h(doc, 'div', { class: 'front-cards' }, [card('tracker', true, close), card('choices', false, close)]),
          h(doc, 'div', { class: 'front-foot' }, [label])
        ];
      }
    });
    // The app's icon beside the title, as on the Start screen.
    var head = root.querySelector('.dialog.front-page .dialog-head');
    if (head) head.insertBefore(ui.logo(doc, 32), head.firstChild);
    return shown;
  }

  ui.showFrontPage = showFrontPage;
})();
