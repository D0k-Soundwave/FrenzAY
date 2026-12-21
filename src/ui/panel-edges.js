// SPDX-License-Identifier: GPL-3.0-or-later
// The edge of a resizable panel (UIX-039; docs/design/layout.md section 4): a thin line that can be dragged with a
// mouse or a finger, moved from the keyboard, double-clicked to go back to the automatic size, and that snaps the
// panel to folded when it is dragged below its smallest size. One piece for every panel (NFR-011); the frame says
// which panel it is and what to do with a size.
//
//   App.ui.panelEdge(doc, win, o) -> element
//   o: { panel: 'left' | 'right' | 'bottom', label, size() -> px now, min() -> px, max() -> px,
//        live(px | 'folded')  while dragging, commit(px | 'folded') when let go or after a key,
//        reset() the automatic size, fold() Enter folds or unfolds,
//        scale() the interface scale, for pointer distances (1 if left out) }
// The styles are in frame.css (.panel-edge).
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  var KEY_STEP = 16;     // layout.md 4.3 [A]
  // Below its smallest size minus this, a dragged panel is folded (layout.md 4.5): the same slack as clampPanelSize.
  var SNAP = 24;

  function panelEdge(doc, win, o) {
    var vertical = o.panel !== 'bottom';          // the line itself runs up and down
    // A side panel on the left grows as the edge moves right; the right one and the bottom grow as it moves away.
    var sign = o.panel === 'left' ? 1 : -1;
    var el = ui.h(doc, 'div', {
      class: 'panel-edge panel-edge-' + o.panel, role: 'separator', tabindex: '0',
      'aria-orientation': vertical ? 'vertical' : 'horizontal', 'aria-label': o.label, 'data-help': 'panel.resize'
    });

    function aria() {
      var now = o.size();
      el.setAttribute('aria-valuenow', String(Math.round(now)));
      el.setAttribute('aria-valuemin', String(Math.round(o.min())));
      el.setAttribute('aria-valuemax', String(Math.round(o.max())));
    }
    function clamp(px) {
      if (px < o.min() - SNAP) return 'folded';
      return Math.round(Math.max(o.min(), Math.min(px, o.max())));
    }

    var drag = null;
    el.addEventListener('pointerdown', function (e) {
      if (e.button !== undefined && e.button !== 0) return;
      e.preventDefault();
      var session = ui.interact && ui.interact.beginDrag ? ui.interact.beginDrag({ kind: 'resize', cancel: function () { if (drag) { o.live(drag.from); drag = null; } } }) : null;
      drag = { x: e.clientX, y: e.clientY, from: o.size(), last: null, session: session };
      if (el.setPointerCapture) { try { el.setPointerCapture(e.pointerId); } catch { /* the pointer was already gone */ } }
      el.classList.add('dragging');
    });
    el.addEventListener('pointermove', function (e) {
      if (!drag) return;
      var delta = (vertical ? e.clientX - drag.x : e.clientY - drag.y) / (o.scale ? o.scale() : 1);
      drag.last = clamp(drag.from + sign * delta);
      o.live(drag.last);
      if (drag.session) drag.session.update(e);
    });
    function finish(e, keep) {
      if (!drag) return;
      var d = drag;
      drag = null;
      el.classList.remove('dragging');
      if (d.session) d.session.end();
      if (el.releasePointerCapture) { try { el.releasePointerCapture(e.pointerId); } catch { /* not held */ } }
      if (keep && d.last !== null) o.commit(d.last); else o.live(d.from);
      aria();
    }
    el.addEventListener('pointerup', function (e) { finish(e, true); });
    el.addEventListener('pointercancel', function (e) { finish(e, false); });
    el.addEventListener('dblclick', function (e) { e.preventDefault(); o.reset(); aria(); });
    el.addEventListener('focus', aria);
    el.addEventListener('keydown', function (e) {
      var grow = vertical ? (o.panel === 'left' ? 'ArrowRight' : 'ArrowLeft') : 'ArrowUp';
      var shrink = vertical ? (o.panel === 'left' ? 'ArrowLeft' : 'ArrowRight') : 'ArrowDown';
      var to;
      if (e.key === grow) to = clamp(o.size() + KEY_STEP);
      else if (e.key === shrink) to = clamp(o.size() - KEY_STEP);
      else if (e.key === 'Home') to = Math.round(o.min());
      else if (e.key === 'End') to = Math.round(o.max());
      else if (e.key === 'Enter') { e.preventDefault(); o.fold(); aria(); return; }
      else return;
      e.preventDefault();
      o.commit(to);
      aria();
    });
    el.refresh = aria;
    return el;
  }

  ui.panelEdge = panelEdge;
})();
