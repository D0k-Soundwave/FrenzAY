// SPDX-License-Identifier: GPL-3.0-or-later
// The small window under a control (used by the menu bar) and the save panel
// opened from the top-bar indicator (docs/design/saving.md 4). Both are small and standard; there is no
// board for them, so they are checked from review pictures. All wording is
// from the text table (help text section R).
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  // The one keep-on-screen rule (UIX-003): a menu, box, card or sheet opens
  // fully on the screen. It is moved back in at the edges (8 px of air), and
  // one taller than the screen scrolls inside. place, when given, puts the
  // element where its anchor now is; it runs again with the rule each time
  // the screen turns or is resized, until the element leaves the page.
  // limit, when given, answers the tallest the element may be (a box that opens under something and scrolls inside
  // the room below it); without it the whole screen less its air.
  var AIR = 8;
  // The scale a node is drawn at (layout.md 1.6: a large window grows the app by CSS zoom). Boxes and pointer
  // places are in the window's pixels; a length written into a style inside the app is grown again by the scale,
  // so it is divided by it first. 1 where the browser does not say.
  function zoomOf(node) {
    var z = node && node.currentCSSZoom;
    return typeof z === 'number' && z > 0 ? z : 1;
  }
  // The one way a drag box (marquee) is written in the app's own pixels: its corners are window places (pointer
  // positions), at is the window place of the box's host, and each length is divided by the scale the box is drawn
  // at. o.scrollLeft and o.scrollTop (the host's scroll, already in the app's pixels) are added; o.minHeight is the
  // least height. Call it with the box already on the page.
  function placeBox(el, at, x0, y0, x1, y1, o) {
    var z = zoomOf(el), x = o || {};
    el.style.left = ((x0 - at.left) / z + (x.scrollLeft || 0)) + 'px';
    el.style.top = ((y0 - at.top) / z + (x.scrollTop || 0)) + 'px';
    el.style.width = ((x1 - x0) / z) + 'px';
    el.style.height = Math.max(x.minHeight || 0, (y1 - y0) / z) + 'px';
  }
  function keepOnScreen(el, place, limit) {
    var win = el.ownerDocument.defaultView;
    function fit() {
      if (!el.isConnected) return;
      var cs = win.getComputedStyle(el);
      if (cs.display === 'none') return;
      el.style.maxHeight = '';
      var b = el.getBoundingClientRect();
      if (!b.width && !b.height) return;
      var z = zoomOf(el);
      var room = limit ? limit() : win.innerHeight - 2 * AIR;
      // Taller than the screen less its air: it scrolls inside, or the air would push its foot off the screen.
      if (b.height > room) {
        // max-height holds the content alone where the box's padding and border lie outside it.
        var edges = cs.boxSizing === 'border-box' ? 0
          : ['paddingTop', 'paddingBottom', 'borderTopWidth', 'borderBottomWidth'].reduce(function (n, k) { return n + (parseFloat(cs[k]) || 0); }, 0);
        el.style.maxHeight = (room / z - edges) + 'px';
        el.style.overflowY = 'auto';
        b = el.getBoundingClientRect();
      }
      // Only what is off the screen is moved: a sheet that sits flush with an edge stays there.
      if (b.left >= -0.5 && b.top >= -0.5 && b.right <= win.innerWidth + 0.5 && b.bottom <= win.innerHeight + 0.5) return;
      var left = Math.max(AIR, Math.min(b.left, win.innerWidth - AIR - b.width));
      var top = Math.max(AIR, Math.min(b.top, win.innerHeight - AIR - b.height));
      if (Math.abs(left - b.left) < 0.5 && Math.abs(top - b.top) < 0.5) return;
      var dx = left - b.left, dy = top - b.top;
      if (cs.position === 'fixed') {
        el.style.left = Math.round((b.left + dx) / z) + 'px'; el.style.top = Math.round((b.top + dy) / z) + 'px';
        el.style.right = 'auto'; el.style.bottom = 'auto';
      } else {
        // Absolute: the offsets are from the parent that positions it (its border and scroll in its own pixels).
        var op = el.offsetParent || el.parentNode;
        var o = op.getBoundingClientRect();
        el.style.left = Math.round((b.left + dx - o.left) / z - (op.clientLeft || 0) + (op.scrollLeft || 0)) + 'px';
        el.style.top = Math.round((b.top + dy - o.top) / z - (op.clientTop || 0) + (op.scrollTop || 0)) + 'px';
        el.style.right = 'auto'; el.style.bottom = 'auto';
      }
    }
    function again() {
      if (!el.isConnected) { win.removeEventListener('resize', again); win.removeEventListener('orientationchange', again); return; }
      if (place) place();
      fit();
    }
    win.addEventListener('resize', again);
    win.addEventListener('orientationchange', again);
    fit();
    return fit;
  }

  // A small window that opens under a control and closes on Escape, on a
  // click outside it, or when one of its commands is chosen.
  // options: { role, label, align: 'left'|'right', cls, fill, scroll, build(close) -> [elements] }
  // fill: a sheet that takes the whole screen height itself (the phone Menu sheet).
  function popover(anchor, options) {
    var doc = anchor.ownerDocument;
    var win = doc.defaultView;
    var root = anchor.closest('#app') || doc.body;
    var el = null;
    function close(giveBack) {
      if (!el) return;
      if (el.parentNode) el.parentNode.removeChild(el);
      el = null;
      doc.removeEventListener('mousedown', outside, true);
      anchor.setAttribute('aria-expanded', 'false');
      if (options.onClose) options.onClose();
      if (giveBack) {
        // An anchor not on screen (the phone's Menu button, which is in More there) gives the focus to More.
        var more = anchor.getClientRects().length ? null : root.querySelector('.more-button');
        (more && more.getClientRects().length ? more : anchor).focus();
      }
    }
    function outside(event) {
      if (el && !el.contains(event.target) && !anchor.contains(event.target)) close(false);
    }
    el = ui.h(doc, 'div', { class: 'popover ' + (options.cls || ''), role: options.role, 'aria-label': options.label, tabindex: '-1' }, options.build(close));
    function place() {
      // A control folded into its row's More opens from More's own place (layout.md 3: it works from More).
      var shownAt = anchor.getClientRects().length ? anchor : root.querySelector('.fold-more[aria-expanded="true"]') || anchor;
      var box = shownAt.getBoundingClientRect();
      // Window pixels to the app's own: the box is fixed inside the app, which a large window grows (layout.md 1.6).
      var z = zoomOf(root);
      el.style.top = ''; el.style.bottom = ''; el.style.left = ''; el.style.right = '';
      // at: { x, y } opens it at a point (a right click on a wide surface: where it was pressed).
      if (options.at) { el.style.top = Math.round(options.at.y / z + 2) + 'px'; el.style.left = Math.round(options.at.x / z + 2) + 'px'; return; }
      // above: true opens it over the anchor, for a button at the foot of the screen.
      if (options.above) el.style.bottom = Math.round((win.innerHeight - box.top) / z + 4) + 'px';
      else el.style.top = Math.round(box.bottom / z + 4) + 'px';
      if (options.align === 'right') el.style.right = Math.round((win.innerWidth - box.right) / z) + 'px';
      else el.style.left = Math.round(box.left / z) + 'px';
    }
    place();
    el.addEventListener('keydown', function (event) {
      // Keys pressed here stay here: the frame's own keys do not act behind it.
      event.stopPropagation();
      if (event.key === 'Escape') { event.preventDefault(); close(true); }
    });
    root.appendChild(el);
    // scroll: true keeps a tall menu inside the room under its anchor and scrolls it there, so it never lies over the
    // button that opened it (the toolbar's More, whose list can be long on a small screen).
    var room = options.scroll && !options.above ? function () { return Math.max(120, win.innerHeight - anchor.getBoundingClientRect().bottom - 8); } : null;
    if (!options.fill) keepOnScreen(el, place, room);
    doc.addEventListener('mousedown', outside, true);
    anchor.setAttribute('aria-expanded', 'true');
    el.focus();
    return { el: el, close: close, isOpen: function () { return !!el; } };
  }

  // The save panel (saving.md 4): opened from the indicator, in either view.
  // keeping: the indicator. commands: as for the File menu, with file()
  // giving the song's file ({ name, handle } or null).
  function attachSavePanel(keeping, store, commands) {
    var doc = keeping.ownerDocument;
    var h = ui.h, t = ui.t;
    var open = null;
    keeping.setAttribute('aria-haspopup', 'dialog');
    keeping.setAttribute('aria-expanded', 'false');
    keeping.addEventListener('click', function () {
      if (open && open.isOpen()) { open.close(false); return; }
      var state = store.state.keeping;
      // Saved without a project file: the click opens Save as with the
      // Project file ticked (import-export.md 12.2 point 3, help text BJ).
      if (state === 'partial' && commands.saveAsProject) { commands.saveAsProject(); return; }
      var view = store.state.view;
      var file = commands.file();
      // While a copy is being written the song is being kept: say that.
      var sentence = state === 'saving' ? 'kept' : state;
      open = popover(keeping, {
        role: 'dialog', label: t('save.state.' + state), align: 'right', cls: 'save-panel',
        build: function (close) {
          var act = function (fn) { return fn ? function () { close(false); fn(); } : null; };
          var button = function (key, run, primary) {
            return h(doc, 'button', {
              class: 'button' + (primary ? ' primary' : ''), type: 'button', 'data-help': key, disabled: !run, text: t(key),
              on: run ? { click: run } : undefined
            });
          };
          // Saved: nothing has changed, so Save is shown switched off.
          var buttons = [
            button(file && file.handle ? 'save.panel.save' : 'save.panel.save-file', state === 'saved' ? null : act(commands.save), true),
            button('file.open', act(commands.open)),
            button('save.panel.earlier', act(commands.earlier))
          ];
          if (state === 'not-kept') buttons.push(button('save.panel.backup', act(commands.backup)));
          return [
            h(doc, 'p', { class: 'save-panel-text', text: t('save.state.' + sentence + '.panel', { file: file ? file.name : '' }, view) }),
            h(doc, 'div', { class: 'save-panel-buttons' }, buttons)
          ];
        }
      });
      var first = open.el.querySelector('button:not(:disabled)');
      if (first) first.focus();
    });
  }

  // The types a save wrote without a project file, in words for
  // saved.partial: "WAV and PT3" (board SaveAsNoProjectAfter).
  var TYPE_WORDS = { wav: 'WAV', stems: 'WAV', musicxml: 'MusicXML' };
  function typesInWords(types) {
    var said = [];
    (types || []).forEach(function (id) {
      var w = TYPE_WORDS[id] || String(id).toUpperCase();
      if (said.indexOf(w) === -1) said.push(w);
    });
    if (said.length < 2) return said.join('');
    return said.slice(0, -1).join(', ') + ui.t('saved.partial.and') + said[said.length - 1];
  }
  // The indicator's words for a state: saved.partial names the types.
  function keepingWords(state, types, view) {
    if (state === 'partial') return ui.t('saved.partial', { types: typesInWords(types) }, view);
    return ui.t('save.state.' + state);
  }

  ui.keepingWords = keepingWords;
  ui.popover = popover;
  ui.keepOnScreen = keepOnScreen;
  ui.zoomOf = zoomOf;
  ui.placeBox = placeBox;
  ui.attachSavePanel = attachSavePanel;
})();
