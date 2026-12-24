// SPDX-License-Identifier: GPL-3.0-or-later
// The hover card (UIX-016, docs/17-hover-help.md section 2): a small box
// beside the item it explains, never over it, flipped to stay on screen;
// on a touch screen a sheet at the foot of the page. The words come from
// help-model.js; this only draws them and places the box.
//
// card = createHelpCard(doc, root) gives { show(el, words, mode), hide(),
// isOpen(), element, target() }. mode: 'full', 'short' (one line, for a
// focused item) or 'sheet' (touch). words is a function giving the card's
// content, so a value that changes while the card is open is redrawn.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  var help = ui.help = ui.help || {};
  var h = ui.h;

  var GAP = 8;          // space between the item and the card, px
  var EDGE = 8;         // space kept from the window's edge, px
  var ID = 'help-card';

  function createHelpCard(doc, root) {
    var win = doc.defaultView;
    var el = h(doc, 'div', { id: ID, class: 'help-card', role: 'tooltip', hidden: true });
    root.appendChild(el);
    var target = null;
    var words = null;
    var mode = 'full';
    var observer = null;

    function line(cls, text) { return h(doc, 'p', { class: cls, text: text }); }
    // The key of the item the card is for: its data-keys, as a menu row or a tool button gives it.
    function keyOf(t) {
      if (!t || !t.getAttribute) return null;
      var own = t.getAttribute('data-keys');
      if (own) return own;
      var inner = t.querySelector ? t.querySelector('.menu-key') : null;
      return inner ? inner.textContent : null;
    }

    function draw() {
      var c = words();
      ui.clear(el);
      el.classList.toggle('short', mode === 'short');
      el.classList.toggle('sheet', mode === 'sheet');
      if (mode === 'short') {
        el.appendChild(h(doc, 'p', { class: 'help-short', text: help.oneLine(c) }));
        return;
      }
      if (c.title) el.appendChild(h(doc, 'h4', { class: 'help-title', text: c.title }));
      if (c.tip) el.appendChild(line('help-tip', c.tip));
      // A Fit button whose second press does nothing (its view shows no more than the song, or has no
      // way to show the whole song) shows that sentence greyed (data-again="none"; interaction standard 1.7).
      var again = target && target.getAttribute ? target.getAttribute('data-again') : null;
      var parts = again === 'none' && c.what ? c.what.split(/(?<=\.)\s+/) : null;
      if (parts && parts.length > 2) {
        el.appendChild(h(doc, 'p', { class: 'help-what' }, parts.map(function (txt, i) {
          return h(doc, 'span', i === 1 ? { class: 'help-off', text: ' ' + txt } : { text: (i ? ' ' : '') + txt });
        })));
      } else if (c.what) el.appendChild(line('help-what', c.what));
      // Its key (interaction.md 1.13: every hover-help card shows its key), unless the words say it.
      var keys = keyOf(target);
      if (keys && String(c.what || '').indexOf(keys) === -1) el.appendChild(h(doc, 'p', { class: 'help-key' }, [h(doc, 'kbd', { text: keys })]));
      (c.rows || []).forEach(function (r) {
        el.appendChild(h(doc, 'p', { class: 'help-row' }, [h(doc, 'strong', { text: r.name }), h(doc, 'span', { text: ': ' + r.text })]));
      });
      c.lines.forEach(function (text) { el.appendChild(line('help-units', text)); });
      if (c.note) el.appendChild(line('help-note', c.note));
      if (c.terms.length) {
        el.appendChild(h(doc, 'h5', { class: 'help-words', text: ui.t('help.words') }));
        el.appendChild(h(doc, 'dl', { class: 'help-terms' }, c.terms.map(function (x) {
          return h(doc, 'div', { class: 'help-term' }, [h(doc, 'dt', { text: x.term }), h(doc, 'dd', { text: x.plain })]);
        })));
      }
      if (mode === 'sheet') {
        el.appendChild(h(doc, 'button', { class: 'button help-close', type: 'button', text: ui.t('common.close'), on: { click: function () { hide(); } } }));
      }
    }

    // Beside the item, never over it: below, else above, else to a side.
    function place() {
      if (mode === 'sheet' || !target) { el.style.left = ''; el.style.top = ''; return; }
      var r = target.getBoundingClientRect();
      var w = el.offsetWidth;
      var hgt = el.offsetHeight;
      var vw = win.innerWidth;
      var vh = win.innerHeight;
      var left = Math.min(Math.max(EDGE, r.left), Math.max(EDGE, vw - w - EDGE));
      var top;
      // A row of an open menu: beside the whole menu, to its right or, at the edge, its left, so the
      // card never covers the menu's other rows.
      var menu = target.closest ? target.closest('.popover') : null;
      if (menu) {
        var m = menu.getBoundingClientRect();
        left = m.right + GAP + w <= vw - EDGE ? m.right + GAP : Math.max(EDGE, m.left - GAP - w);
        top = Math.min(Math.max(EDGE, r.top), Math.max(EDGE, vh - hgt - EDGE));
        el.style.left = Math.round(left) + 'px';
        el.style.top = Math.round(top) + 'px';
        return;
      }
      if (r.bottom + GAP + hgt <= vh - EDGE) top = r.bottom + GAP;
      else if (r.top - GAP - hgt >= EDGE) top = r.top - GAP - hgt;
      else {
        // Neither fits: put it beside the item, as high as it will go.
        top = Math.min(Math.max(EDGE, r.top), Math.max(EDGE, vh - hgt - EDGE));
        left = r.right + GAP + w <= vw - EDGE ? r.right + GAP : Math.max(EDGE, r.left - GAP - w);
      }
      el.style.left = Math.round(left) + 'px';
      el.style.top = Math.round(top) + 'px';
    }

    // A turn or resize: the card goes where its item now is, or goes if the
    // item has left the screen (the keep-on-screen rule, UIX-003).
    win.addEventListener('resize', function () {
      if (el.hidden) return;
      if (!target || !target.isConnected) { hide(); return; }
      var r = target.getBoundingClientRect();
      if (mode !== 'sheet' && (r.right < 0 || r.bottom < 0 || r.left > win.innerWidth || r.top > win.innerHeight)) { hide(); return; }
      place();
    });

    function watch() {
      if (observer) observer.disconnect();
      if (!win.MutationObserver || !target) { observer = null; return; }
      // Values change while the card is open (a slider dragged, a speed
      // typed): redraw the words. The card itself is not watched.
      observer = new win.MutationObserver(function () { if (!el.hidden && words) { draw(); place(); } });
      observer.observe(target, { attributes: true, childList: true, subtree: true, characterData: true });
    }

    function hide() {
      if (observer) { observer.disconnect(); observer = null; }
      if (target && target.getAttribute('aria-describedby') === ID) {
        var before = target.getAttribute('data-help-had-described');
        if (before) target.setAttribute('aria-describedby', before); else target.removeAttribute('aria-describedby');
        target.removeAttribute('data-help-had-described');
      }
      el.hidden = true;
      target = null;
      words = null;
    }

    function show(item, content, how) {
      if (target && target !== item) hide();
      target = item;
      words = content;
      mode = how || 'full';
      if (item.getAttribute('aria-describedby') !== ID) {
        item.setAttribute('data-help-had-described', item.getAttribute('aria-describedby') || '');
        item.setAttribute('aria-describedby', ID);
      }
      el.hidden = false;
      draw();
      place();
      watch();
    }

    return {
      element: el,
      show: show,
      hide: hide,
      isOpen: function () { return !el.hidden; },
      target: function () { return target; }
    };
  }

  help.createHelpCard = createHelpCard;
})();
