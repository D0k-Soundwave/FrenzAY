// SPDX-License-Identifier: GPL-3.0-or-later
// Show more (docs/design/simple-mode.md rule 3, help id simple.show-more):
// every Simple panel ends with it, and it shows the next layer of that
// panel's controls where they are, without switching to Pro. One control,
// used by every panel that needs it.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  var made = 0;     // for ids that two controls on one page never share

  // doc: the page. more: the element holding the extra controls; it is
  // hidden until the control opens it. While open the control reads
  // "Show less" (simple.show-less). options: { open } to start open.
  // -> { element: the control, open(yes), isOpen() }
  function createShowMore(doc, more, options) {
    var o = options || {};
    made += 1;
    if (!more.id) more.id = 'show-more-' + made;
    // Hidden while closed whatever its own layout (frame.css).
    more.classList.add('show-more-layer');
    var chevron = ui.h(doc, 'span', { class: 'show-more-chevron' });
    var button = ui.h(doc, 'button', {
      class: 'show-more', type: 'button', 'aria-controls': more.id, 'data-help': 'simple.show-more'
    }, [ui.h(doc, 'span', { class: 'show-more-label' }), chevron]);
    var label = button.firstChild;
    var shown = false;

    function open(yes) {
      shown = !!yes;
      more.hidden = !shown;
      button.setAttribute('aria-expanded', String(shown));
      // "Show less" while open, chevron up (simple-build-plan.md section 5).
      label.textContent = ui.t(shown ? 'simple.show-less' : 'simple.show-more');
      ui.clear(chevron).appendChild(ui.icon(doc, shown ? 'up' : 'down', 12));
    }
    button.addEventListener('click', function () { open(!shown); });
    open(!!o.open);
    return { element: button, open: open, isOpen: function () { return shown; } };
  }

  ui.createShowMore = createShowMore;
})();
