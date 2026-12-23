// SPDX-License-Identifier: GPL-3.0-or-later
// The edge of a resizable panel (UIX-039; docs/design/layout.md section 4): a thin line that can be dragged with a
// mouse or a finger, moved from the keyboard, double-clicked to go back to the automatic size, and that snaps the
// panel to folded when it is dragged below its smallest size. One piece for every panel (NFR-011); the frame says
// which panel it is and what to do with a size.
//
//   App.ui.panelEdge(doc, win, o) -> element
//   o: { panel: the name of what it sizes ('left', 'right', 'bottom', 'keys', 'drums', 'split'),
//        side: 'left' | 'right' | 'bottom', where the edge lies on it (the panel's own name when left out; a part
//        under its edge, as the bottom dock, is 'bottom'), label, size() -> px now, min() -> px, max() -> px,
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
    var side = o.side || o.panel;
    var vertical = side !== 'bottom';             // the line itself runs up and down
    // A side panel on the left grows as the edge moves right; the right one and the bottom grow as it moves away.
    var sign = side === 'left' ? 1 : -1;
    var el = ui.h(doc, 'div', {
      class: 'panel-edge panel-edge-' + o.panel + (side !== o.panel ? ' panel-edge-on-' + side : ''), role: 'separator', tabindex: '0',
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
      var grow = vertical ? (side === 'left' ? 'ArrowRight' : 'ArrowLeft') : 'ArrowUp';
      var shrink = vertical ? (side === 'left' ? 'ArrowLeft' : 'ArrowRight') : 'ArrowDown';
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

  // ---- the edge of a part that is not one of the frame's three panels (layout.md sections 4 and 6.2): the
  // tablet's keyboard dock, the Simple roll's drum boxes, the Split display's lower pane. Its size is kept with the
  // panel sizes (the app settings, per screen type; never in a song) and shown again whenever the frame measures
  // the window, smaller where the window is too small for it, the kept size untouched (4.6).
  //   App.ui.sizeEdge(doc, win, store, o) -> element (a panelEdge; el.show() puts the kept size on screen again)
  //   o: { name: 'keys' | 'drums' | 'split', label, range() -> { min, max } or null while the part is not shown,
  //        now() -> px shown now, show(px | null) sets the size (null: the automatic one),
  //        changed() optional, after the user set a size, fold() optional: dragged below its smallest, or Enter
//        (without it, it stops at its smallest), automaticWithin optional: the automatic size is shown no larger
//        than range().max, nothing kept }
  //   App.ui.keepSizesIn(sizes)  the frame hands over the kept sizes (createPanelSizes) once
  //   App.ui.showSizeEdges()     the frame asks every such edge to show its size again (after it measured)
  var kept = null;
  var sized = [];
  function sizeEdge(doc, win, store, o) {
    function cls() { return store.state.layoutClass; }
    function keptSize() { var all = kept && cls() ? kept.sizes(cls()) : {}; return all[o.name]; }
    function range() { return o.range() || { min: 0, max: 0 }; }
    function within(px) { var r = range(); return Math.round(Math.max(r.min, Math.min(px, r.max))); }
    function show() {
      var r = o.range();
      if (!r) return;
      var k = keptSize();
      o.show(typeof k === 'number' ? within(k) : null);
      // o.automaticWithin: the automatic size, too, is shown no larger than the range allows (the drum boxes give
      // the roll its 10 rows on a short window, layout.md 2), and nothing is kept.
      if (typeof k !== 'number' && o.automaticWithin) {
        var a = o.range();
        if (a && a.max >= a.min && o.now() > a.max + 0.5) o.show(Math.round(a.max));
      }
      el.refresh();
    }
    function set(px) {
      if (kept && cls()) kept.set(cls(), o.name, px);
      show();
      if (o.changed) o.changed();
    }
    var el = panelEdge(doc, win, {
      panel: o.name, side: 'bottom', label: o.label,
      size: function () { return o.now(); },
      min: function () { return range().min; },
      max: function () { return range().max; },
      live: function (v) { o.show(v === 'folded' ? range().min : v); },
      commit: function (v) {
        if (v === 'folded') { if (o.fold) { o.show(null); o.fold(); } else set(range().min); return; }
        set(v);
      },
      reset: function () { set(null); },
      fold: function () { if (o.fold) o.fold(); },
      scale: function () { var z = el.currentCSSZoom; return typeof z === 'number' && z > 0 ? z : 1; }
    });
    el.show = show;
    sized.push({ el: el, show: show });
    return el;
  }
  function keepSizesIn(sizes) { kept = sizes; }
  function showSizeEdges() {
    sized.forEach(function (s) { s.show(); });
  }

  ui.panelEdge = panelEdge;
  ui.sizeEdge = sizeEdge;
  ui.keepSizesIn = keepSizesIn;
  ui.showSizeEdges = showSizeEdges;
})();
