// SPDX-License-Identifier: GPL-3.0-or-later
// The folding of a row of controls (UIX-039; docs/design/layout.md section 3; boards desktop-190 to 193).
// One piece, data-driven, for every row that can run out of width. The row's items and their written priority
// order are data (src/ui/fold-orders.js). When the row is too narrow it first compacts (each level of the row's
// `levels` in turn: a class "fold-<name>" on the row, drawn by fold-row.css), then items leave from the lowest end
// into More, one by one, until the row fits. More lists them in their usual groups with the same names, shortcuts
// and hover help (each one is a copy that acts on the real control, so nothing is cut off and nothing is
// unreachable). It is worked out again on any resize, zoom, Text size or change of the row's or an item's width or of
// the items it holds, before the next picture is drawn (and never for a text rewritten at the same width), and never
// moves the focus off a control that stays.
//
//   App.ui.foldPlan({ order, levels, present, overflows }) -> { level, folded, fits }
//     the choice itself, with no page in it: `order` lists the items first-stays-longest as { id, keep };
//     `present` the ids that are on the row; `levels` how many compactions there are; `overflows({ level,
//     folded })` says whether the row is too wide in that state. First compaction (all levels); then items leave
//     from the last of the order, each tried in turn, never one that is kept.
//   App.ui.foldRow(doc, row, name, options) -> { fit(), sections(), folded(), state(), moreButton }
//     name: a key of App.ui.FOLD_ORDERS (the entry must be built: true), or a function returning one, read at each
//       fit (then options.id names the engine, and options.more may be a function too)
//     options.more: the row's More button (data-fold "more"); it is shown while something is folded and
//       while options.tools() is true, and hidden otherwise (never greyed)
//     options.menu: a class for More's menu; the More button then opens it (the row has no tools of its own)
//     options.tools: function () -> bool, true while the button has a menu of its own (the pattern tools)
//     options.reserve: function () -> px of room kept free for items not built yet (counted in the fit, never drawn)
//     options.onFit: function (state) called after each fit, with { level, folded, fits }
//     options.box: function () -> element whose width the row must fit (default: the row itself). A row drawn inside
//       a larger bar (Simple's play bar on a tablet is part of the top bar) fits that bar's width.
//     options.active: function () -> bool, false while the row is left to its own layout (a touch layout has its
//       own More menu); the row is then shown whole and More hidden
//   App.ui.foldMark(el, id) -> el   marks a control as an item of a row (data-fold)
//     .openMenu(button, { label, cls, extra(close) -> nodes }) opens More: the folded items, then the row's own
//     .sections() -> the folded items' groups as nodes
//   App.ui.foldEngines: the rows folded now, by name (the tests read state() from it)
//   App.ui.refitRows() -> fits every row again (a Text size or zoom change calls it)
//   App.ui.mirrorOf(doc, el, skip) -> { node, sync() } a copy of a control that acts on the real one
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  var ROOM = 0.5;     // px of slack in the width test (box edges fall on half pixels at 115%)

  function foldPlan(o) {
    var order = o.order, levels = o.levels || 0;
    var present = {};
    o.present.forEach(function (id) { present[id] = true; });
    var folded = [];
    if (!o.overflows({ level: 0, folded: [] })) return { level: 0, folded: [], fits: true };
    var level = 1;
    for (; level <= levels; level++) {
      if (!o.overflows({ level: level, folded: folded.slice() })) return { level: level, folded: folded, fits: true };
    }
    level = levels;
    for (var i = order.length - 1; i >= 0; i--) {
      var it = order[i];
      if (it.keep || !present[it.id]) continue;
      folded.push(it.id);
      if (!o.overflows({ level: level, folded: folded.slice() })) return { level: level, folded: folded, fits: true };
    }
    return { level: level, folded: folded, fits: false };
  }

  // ---- a copy of a control for More: acts on the real one, shows its state
  // data-again: Fit's hover help greys "press again" where the view cannot show the whole song (interact.js
  // markAgain); the copy in More carries it, so its hover help is the same as the row's (layout.md 3.1).
  var STATE_ATTRS = ['aria-checked', 'aria-pressed', 'aria-disabled', 'aria-expanded', 'disabled', 'title', 'aria-label', 'data-again'];
  var KEPT_ATTRS = ['class', 'role', 'type', 'data-help', 'data-keys', 'aria-keyshortcuts', 'aria-label', 'title', 'data-mode', 'data-layout', 'data-order', 'data-ia-snap', 'data-ia-zoom', 'data-again'];

  function mirrorOf(doc, el, skip) {
    var pairs = [];
    function copy(src, isRoot) {
      var node;
      if (src.nodeType === 3) return doc.createTextNode(src.nodeValue);
      if (src.nodeType !== 1) return null;
      if (skip && skip(src)) return null;
      // The item itself is hidden (it is folded); what it holds that the app itself hides is left out.
      if (!isRoot && (src.hasAttribute('hidden') || doc.defaultView.getComputedStyle(src).display === 'none')) return null;
      var tag = src.tagName.toLowerCase();
      // A field's copy is made by the app's one element helper, which names every field (a field with no id or
      // name is a browser issue, QAL-001); its name is its own, the original keeps its.
      if (/^(input|select|textarea)$/.test(tag)) {
        var named = {};
        KEPT_ATTRS.forEach(function (a) { if (a !== 'title' && src.hasAttribute(a)) named[a] = src.getAttribute(a); });
        node = ui.h(doc, tag, named);
      } else node = doc.createElement(tag);
      KEPT_ATTRS.forEach(function (a) { if (src.hasAttribute(a)) node.setAttribute(a, src.getAttribute(a)); });
      node.classList.remove('fold-gone', 'fold-idle');
      if (tag === 'select') {
        Array.prototype.forEach.call(src.options, function (opt) {
          var o = doc.createElement('option');
          o.value = opt.value; o.textContent = opt.textContent;
          node.appendChild(o);
        });
        node.addEventListener('change', function () {
          src.value = node.value;
          src.dispatchEvent(new doc.defaultView.Event('change', { bubbles: true }));
          sync();
        });
        pairs.push({ src: src, node: node, value: true });
        return node;
      }
      if (tag === 'input' && src.type === 'checkbox') {
        node.type = 'checkbox';
        node.addEventListener('click', function () { src.click(); sync(); });
        pairs.push({ src: src, node: node, checked: true });
        return node;
      }
      if (tag === 'button') {
        node.addEventListener('click', function () { src.click(); sync(); });
        pairs.push({ src: src, node: node, attrs: true });
      } else if (isRoot && tag !== 'input' && tag !== 'select') {
        // A readout that opens its own box when pressed (Tempo, Key): its copy presses it too, by pointer or by key.
        node.setAttribute('tabindex', '0');
        node.addEventListener('click', function (e) { if (e.target === node || !e.target.closest('button')) { src.click(); sync(); } });
        node.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); src.click(); sync(); } });
      }
      var kids = Array.prototype.slice.call(src.childNodes);
      var textOnly = kids.every(function (k) { return k.nodeType === 3; });
      if (textOnly) {
        node.textContent = src.textContent;
        if (tag !== 'button') pairs.push({ src: src, node: node, text: true });
        else pairs.push({ src: src, node: node, text: true });
        return node;
      }
      kids.forEach(function (k) { var c = copy(k); if (c) node.appendChild(c); });
      return node;
    }
    function sync() {
      pairs.forEach(function (p) {
        if (p.value) { p.node.value = p.src.value; return; }
        if (p.checked) { p.node.checked = p.src.checked; p.node.disabled = p.src.disabled; return; }
        if (p.attrs) {
          STATE_ATTRS.forEach(function (a) {
            if (p.src.hasAttribute(a)) p.node.setAttribute(a, p.src.getAttribute(a)); else p.node.removeAttribute(a);
          });
        }
        if (p.text && p.node.textContent !== p.src.textContent) p.node.textContent = p.src.textContent;
      });
    }
    var node = copy(el, true);
    if (node && node.nodeType === 1) {
      // A copy lives in a menu: no gaps of the row, no flex growth (fold-row.css draws it).
      node.classList.add('fold-copy');
    }
    sync();
    return { node: node, sync: sync };
  }

  var engines = [];
  ui.foldEngines = ui.foldEngines || {};

  function foldRow(doc, row, name, options) {
    var o = options || {};
    // A document with no window (the unit tests' stand-in page) has no widths to fit: the row stays whole.
    if (!doc.defaultView) return { fit: function () {}, sections: function () { return []; }, openMenu: function () {}, folded: function () { return []; }, state: function () { return { level: 0, folded: [], fits: true }; }, moreButton: null };
    var spec, order, more;
    // The row's order and More button come from the layout in force when `name` and `options.more` are functions
    // (the Simple Write bar has one order on a desktop and another on a tablet); they are read at each fit.
    function pick() {
      var key = typeof name === 'function' ? name() : name;
      var sp = ui.FOLD_ORDERS && ui.FOLD_ORDERS[key];
      if (!sp || !sp.built) throw new Error('foldRow: no built row ' + key);
      if (spec && spec !== sp) reset();
      spec = sp; order = sp.items;
      var next = (typeof o.more === 'function' ? o.more() : o.more) || null;
      // A More this row no longer uses (the layout changed) is not left showing.
      if (more && next !== more) more.classList.add('fold-idle');
      more = next;
    }
    var win = doc.defaultView;
    var state = { level: 0, folded: [], fits: true };
    var shown = [];             // the folded items' elements that were on the row when it was fitted
    var fitting = false;
    var open = null;            // { refresh } while More is open

    function resolve(item) {
      return Array.prototype.slice.call(row.querySelectorAll(item.select));
    }
    // Everything the engine set, taken off.
    function reset() {
      Array.prototype.forEach.call(row.querySelectorAll('.fold-gone, .fold-idle'), function (e) { e.classList.remove('fold-gone', 'fold-idle'); });
      spec.levels.forEach(function (l) { row.classList.remove('fold-' + l); });
      row.classList.remove('fold-shrink');
    }
    function apply(s, items) {
      reset();
      for (var l = 0; l < s.level && l < spec.levels.length; l++) row.classList.add('fold-' + spec.levels[l]);
      items.forEach(function (x) {
        if (s.folded.indexOf(x.item.id) !== -1) x.els.forEach(function (e) { e.classList.add('fold-gone'); });
      });
      // A choice that cannot act is not shown at all, in the row or in More (UIX-037).
      order.forEach(function (item) {
        if (item.enabled) resolve(item).forEach(function (e) { if (e.disabled) e.classList.add('fold-idle'); });
      });
      // A row's other More (the one of another layout) is never shown beside the one in use.
      Array.prototype.forEach.call(row.querySelectorAll('[data-fold~="more"]'), function (m) { if (m !== more) m.classList.add('fold-idle'); });
      if (more) {
        var needed = s.folded.length > 0 || (o.tools ? !!o.tools() : true);
        more.classList.toggle('fold-idle', !needed);
      }
    }
    // options.reserve() is room kept for items a later job builds (the entry's `built: false` items with a width).
    // Words cut off inside the row count as not fitting (ruling of 22 December 2026): a text marked data-fold-clip
    // (a help line or a readout that ends with dots when short of room) shown and narrower than its words.
    function clipped() {
      return Array.prototype.some.call(row.querySelectorAll('[data-fold-clip]'), function (e) {
        return e.getClientRects().length > 0 && e.scrollWidth > e.clientWidth + 1;
      });
    }
    function boxOf() { return (o.box && o.box()) || row; }
    function overflows() {
      var b = boxOf();
      if (b.scrollWidth > b.clientWidth + ROOM) return true;
      // Any of the row's controls past the box's inner edge, measured to the fraction of a pixel. scrollWidth is a
      // whole number and leaves out what runs into the box's end padding, so under a zoom (Text size Smaller) a
      // control could end up to a pixel past the window with scrollWidth still equal to clientWidth.
      var br = b.getBoundingClientRect();
      var cs = win.getComputedStyle(b);
      var k = b.offsetWidth ? br.width / b.offsetWidth : 1;
      var inLeft = br.left + (parseFloat(cs.paddingLeft) || 0) * k, inRight = br.right - (parseFloat(cs.paddingRight) || 0) * k;
      var out = Array.prototype.some.call(row.children, function (c) {
        if (!c.getClientRects().length) return false;
        var r = c.getBoundingClientRect();
        return r.width > 0 && (r.right > inRight + ROOM || r.left < inLeft - ROOM);
      });
      if (out) return true;
      if (clipped()) return true;
      if (!o.reserve) return false;
      // The room kept must be free: what the row's spring (.grow) has left over.
      var spare = 0;
      Array.prototype.forEach.call(row.children, function (c) { if (c.classList.contains('grow')) spare += c.getBoundingClientRect().width; });
      return o.reserve() > spare + ROOM;
    }

    // What the row was fitted to: the width of the row and of each of its children when the fit ended. A size the
    // observer reports that is the same as this is the fit's own work (or nothing at all) and asks for no fit.
    var sizes = new Map();
    var watched = new Set();
    function sizeOf(e) { return e.getBoundingClientRect().width; }
    function remember() {
      sizes.clear();
      sizes.set(row, sizeOf(row));
      var b = boxOf();
      if (b !== row) {
        // The larger box and what else it holds (a child drawn as display: contents gives its own children): a name
        // or a control beside the row that grows takes the row's room.
        var others = [b];
        (function walk(el) {
          Array.prototype.forEach.call(el.children, function (c) {
            if (c === row) return;
            if (win.getComputedStyle(c).display === 'contents') walk(c); else others.push(c);
          });
        })(b);
        others.forEach(function (c) {
          sizes.set(c, sizeOf(c));
          if (sizer && !watched.has(c)) { watched.add(c); sizer.observe(c); }
        });
      }
      Array.prototype.forEach.call(row.children, function (c) {
        sizes.set(c, sizeOf(c));
        if (sizer && !watched.has(c)) { watched.add(c); sizer.observe(c); }
      });
    }
    function fit() {
      if (fitting) return;
      // A row that had nothing to fit (no box of its own now) remembers no sizes: the next size it is told of fits it.
      var fitted = false;
      try { fitted = fitNow(); } finally { if (!fitting) { if (fitted) remember(); else sizes.clear(); } }
    }
    function fitNow() {
      pick();
      watchApp();
      var b = boxOf();
      if (!b.getClientRects().length || !b.clientWidth) {
        // A row with no box of its own (hidden, or display: contents) has nothing to fit: what an earlier fit set is
        // taken off, and its More, with nothing in it, is not shown.
        if (more && !(o.tools && o.tools())) more.classList.add('fold-idle');
        if (state.level || state.folded.length) {
          reset();
          shown = [];
          state = { level: 0, folded: [], fits: true };
          if (o.onFit) o.onFit(state);
        }
        return false;
      }
      if (o.active && !o.active()) {
        reset();
        if (more && !(o.tools && o.tools())) more.classList.add('fold-idle');
        shown = [];
        state = { level: 0, folded: [], fits: true };
        if (o.onFit) o.onFit(state);
        return false;
      }
      fitting = true;
      var active = doc.activeElement;
      try {
        reset();
        if (more) more.classList.remove('fold-idle');
        var items = [];
        order.forEach(function (item) {
          var els = resolve(item).filter(function (e) { return e.getClientRects().length > 0 && !(item.enabled && e.disabled); });
          if (els.length) items.push({ item: item, els: els });
        });
        var plan = foldPlan({
          order: order, levels: spec.levels.length, present: items.map(function (x) { return x.item.id; }),
          overflows: function (s) { apply(s, items); return overflows(); }
        });
        apply(plan, items);
        // Everything that can leave has left and the row is still wider than the window: the kept items give way
        // last, the pattern name with an ellipsis.
        row.classList.toggle('fold-shrink', !plan.fits);
        shown = items.filter(function (x) { return plan.folded.indexOf(x.item.id) !== -1; });
        var changed = JSON.stringify([plan.level, plan.folded]) !== JSON.stringify([state.level, state.folded]);
        state = { level: plan.level, folded: plan.folded, fits: plan.fits };
        // The control the user is on stays on it; if it was folded, More takes the focus.
        if (active && active !== doc.body && !active.getClientRects().length && row.contains(active) && more && more.getClientRects().length) more.focus();
        if (changed && open) open.refresh();
        if (o.onFit) o.onFit(state);
      } finally { fitting = false; }
      return true;
    }
    // ---- what More lists: each folded item in its usual group, in the row's order
    // A control inside an item that is another item of the row (Zoom to the choice, in the zoom group) is
    // listed with its own item, not twice.
    function claimedByOther(item) {
      var others = order.filter(function (x) { return x !== item; });
      return function (node) { return others.some(function (x) { return node.matches(x.select); }); };
    }
    function sections() {
      var list = shown.slice().sort(function (a, b) {
        var pa = a.els[0], pb = b.els[0];
        return pa === pb ? 0 : (pa.compareDocumentPosition(pb) & 4) ? -1 : 1;
      });
      var heads = {};
      var out = [];
      list.forEach(function (x) {
        var key = x.item.group || ('item-' + x.item.id);
        var box = heads[key];
        if (!box) {
          box = heads[key] = ui.h(doc, 'div', { class: 'fold-section', 'data-fold-section': x.item.id });
          if (x.item.group) box.appendChild(ui.h(doc, 'div', { class: 'fold-heading', text: ui.t(x.item.group) }));
          out.push(box);
        }
        var skip = claimedByOther(x.item);
        var syncs = [];
        x.els.forEach(function (e) {
          if (e.classList.contains('toolbar-label')) return;
          var m = mirrorOf(doc, e, skip);
          if (!m.node) return;
          syncs.push(m.sync);
          box.appendChild(m.node);
        });
        box.__sync = syncs;
      });
      out.forEach(function (box) {
        box.addEventListener('click', function () { out.forEach(function (b) { (b.__sync || []).forEach(function (s) { s(); }); }); });
      });
      return out;
    }

    // ---- More's menu: what folded in its groups, then what the row adds of its own (options.extra(close) ->
    // nodes). Pressed again it closes. It is drawn again if the row fits again while it is open.
    var menu = null;
    function openMenu(button, mo) {
      if (menu && menu.isOpen()) { menu.close(true); return menu; }
      function build(close) { return sections().concat(mo.extra ? mo.extra(close) : []); }
      var pop = ui.popover(button, {
        role: 'menu', label: mo.label, cls: 'menu-list fold-menu' + (mo.cls ? ' ' + mo.cls : ''), scroll: true, align: 'right',
        onClose: function () { open = null; },
        build: build
      });
      menu = pop;
      open = { refresh: function () {
        if (!pop.isOpen()) return;
        var held = pop.el.contains(doc.activeElement);
        ui.clear(pop.el);
        build(pop.close).forEach(function (n) { pop.el.appendChild(n); });
        // The control pressed was drawn again: the menu itself keeps the focus, so Escape still closes it.
        if (held) pop.el.focus();
        if (!pop.el.children.length) pop.close(true);
      } };
      var first = pop.el.querySelector('button:not([disabled]), select');
      if (first) first.focus();
      return pop;
    }

    var made = {
      fit: fit, sections: sections, openMenu: openMenu, folded: function () { return state.folded.slice(); }, state: function () { return state; },
      moreButton: more,
      watch: function (popover) { open = popover; }
    };

    pick();
    // A row is fitted again only when what it holds can have changed width (optimisation review A1): the row's own
    // width or one of its children's (a window resize, a zoom, a readout or name that grew), the children it holds,
    // a `hidden` or `disabled` that really changed, or the app's marks (display, layout, view, Text size). A readout
    // rewritten at the same width as the music plays asks for nothing. The ResizeObserver is told after the browser's
    // own layout, so watching costs no layout of its own; a Text size or window change also fits every row at once
    // in the same task (ui.refitRows, from the frame).
    var sizer = win.ResizeObserver ? new win.ResizeObserver(function (entries) {
      if (fitting) return;
      var moved = entries.some(function (e) {
        var was = sizes.get(e.target);
        return was === undefined || Math.abs(was - sizeOf(e.target)) > 0.01;
      });
      if (moved) fit();
    }) : null;
    if (sizer) { sizer.observe(row); watched.add(row); }
    // A change of a value that is written again unchanged is not a change.
    function real(list) {
      return list.some(function (m) { return m.type !== 'attributes' || m.oldValue !== m.target.getAttribute(m.attributeName); });
    }
    // The app's own marks (display, layout, view, scale) change what the row holds without touching the row.
    var watchedApp = null;
    function watchApp() {
      var app = row.closest('#app');
      if (!app || app === watchedApp || !win.MutationObserver) return;
      watchedApp = app;
      new win.MutationObserver(function (list) { if (real(list)) fit(); }).observe(app, { attributes: true, attributeOldValue: true, attributeFilter: ['data-display', 'data-pro-layout', 'data-layout', 'data-view', 'data-scale', 'data-stage', 'data-text-size'] });
    }
    if (win.MutationObserver) {
      // The children the row holds (not the text inside them), and an item shown, hidden, switched on or off.
      new win.MutationObserver(function (list) { if (real(list)) fit(); }).observe(row, { childList: true });
      new win.MutationObserver(function (list) { if (real(list)) fit(); }).observe(row, { subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ['hidden', 'disabled'] });
      // Words that may be cut (data-fold-clip) are read once when they change; the row is fitted only if they no
      // longer show whole (a squeezed box keeps its width while its words grow, so its size tells nothing).
      new win.MutationObserver(function (list) {
        if (fitting) return;
        var hit = list.some(function (m) {
          var el = m.target.nodeType === 1 ? m.target : m.target.parentElement;
          return !!(el && el.closest && el.closest('[data-fold-clip]'));
        });
        if (hit && clipped()) fit();
      }).observe(row, { subtree: true, childList: true, characterData: true });
    }
    // options.menu: a class for More's menu; the row's More button then opens it (a row with tools of its own opens its own).
    if (o.menu && more) more.addEventListener('click', function () { made.openMenu(more, { label: ui.t('fold.more'), cls: o.menu }); });
    if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(fit);
    // A font face loads the first time its words are drawn (the readouts' mono face), later than fonts.ready: every
    // word it draws changes width with no size the row is told of first, so the row is fitted again.
    if (doc.fonts && doc.fonts.addEventListener) doc.fonts.addEventListener('loadingdone', function () { fit(); });
    engines.push(made);
    ui.foldEngines[typeof name === 'function' ? o.id : name] = made;
    fit();
    return made;
  }

  function foldMark(el, id) {
    if (!el) return el;
    var kept = el.getAttribute('data-fold');
    el.setAttribute('data-fold', kept ? kept + ' ' + id : id);
    return el;
  }

  // The room a row keeps for its items that are not built yet (fold-orders.js, built: false with a width), in CSS px
  // for a window `windowWidth` wide, with the row's gap before each.
  ui.reservedWidth = function (name, windowWidth) {
    var spec = ui.FOLD_ORDERS && ui.FOLD_ORDERS[name];
    var total = 0;
    ((spec && spec.items) || []).forEach(function (it) {
      if (it.built !== false || !it.width) return;
      var w = typeof it.width === 'number' ? it.width : (it.fourFrom && windowWidth >= it.fourFrom ? it.width.four : it.width.one);
      total += w + 8;
    });
    return total;
  };
  // The More button of a row (one look for every row): the dots, its name and hover help from the registry.
  ui.foldMoreButton = function (doc) {
    return ui.h(doc, 'button', {
      class: 'button fold-more row-fold-more', type: 'button', 'aria-haspopup': 'menu', 'aria-label': ui.t('fold.more'),
      title: ui.t('fold.more'), 'data-help': 'fold.more'
    }, [ui.icon(doc, 'more', 18)]);
  };
  ui.foldMark = foldMark;
  ui.foldPlan = foldPlan;
  ui.foldRow = foldRow;
  ui.mirrorOf = mirrorOf;
  ui.refitRows = function () { engines.forEach(function (e) { e.fit(); }); };
})();
