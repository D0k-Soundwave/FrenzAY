// SPDX-License-Identifier: GPL-3.0-or-later
// Making page elements in one line. Text always goes in as text, never as
// markup, so nothing a user typed or a file held can become part of the page.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  // attrs: { class, text, on: { click: fn }, anything else: an attribute }.
  //        An attribute given as false, null or undefined is left off.
  // children: elements or texts; empty ones are skipped.
  //        A title is never the browser's own tip: it becomes the item's words
  //        on the shared hover card (setTip, below).
  function h(doc, tag, attrs, children) {
    var el = doc.createElement(tag);
    var a = attrs || {};
    var tip = null;
    Object.keys(a).forEach(function (name) {
      var value = a[name];
      if (value === false || value === null || value === undefined) return;
      if (name === 'class') el.className = value;
      else if (name === 'text') el.textContent = value;
      else if (name === 'title') tip = value;
      else if (name === 'on') Object.keys(value).forEach(function (type) { el.addEventListener(type, value[type]); });
      else el.setAttribute(name, value === true ? '' : String(value));
    });
    (children || []).forEach(function (child) {
      if (child === null || child === undefined || child === false) return;
      el.appendChild(typeof child === 'string' ? doc.createTextNode(child) : child);
    });
    if (tip !== null) setTip(el, tip);
    if (FIELDS.test(tag) && !el.getAttribute('id') && !el.getAttribute('name')) el.setAttribute('name', fieldName(doc, el, a));
    return el;
  }

  // One hover system for the whole app (D0k, 20 December 2026; UIX-016): an item's own hover words
  // live in data-help-tip, and the shared help card shows them after the same wait as every other
  // card (help-open.js). The browser's own tip (a title attribute) is never used. Screen readers keep
  // the name the title gave: an item with no other name (no aria-label, aria-labelledby, alt or text)
  // takes the words as its aria-label, marked so that a later change or removal of the words takes
  // that name with it. text: the words; null, undefined, false or '' takes them off.
  var TIP = 'data-help-tip';
  var TIP_NAME = 'data-help-tip-name';
  function setTip(el, text) {
    var named = el.hasAttribute(TIP_NAME);
    if (text === null || text === undefined || text === false || text === '') {
      el.removeAttribute(TIP);
      if (named) { el.removeAttribute('aria-label'); el.removeAttribute(TIP_NAME); }
      return el;
    }
    var words = String(text);
    if (el.getAttribute(TIP) !== words) el.setAttribute(TIP, words);
    if (named) { if (el.getAttribute('aria-label') !== words) el.setAttribute('aria-label', words); }
    else if (!el.hasAttribute('aria-label') && !el.hasAttribute('aria-labelledby') && !el.hasAttribute('alt') && !String(el.textContent || '').trim()) {
      el.setAttribute('aria-label', words);
      el.setAttribute(TIP_NAME, '');
    }
    return el;
  }
  // An item's own hover words, or '' when it has none.
  function tipOf(el) { return (el && el.getAttribute && el.getAttribute(TIP)) || ''; }

  // Every form field has a name (a clean browser console, D0k, 13 December
  // 2026: the browser lists a field with neither an id nor a name as an
  // issue). The name says what the field is, from its help id, else its first
  // class, else its type: 'simple-snap', 'number-box'. A second field of the
  // same kind on the page at once gets '-2', the next '-3', so no two fields
  // share a name; a number is free again once its field has left the page.
  // Fields made in the same run of code count as on the page, since they are
  // put there together. Nothing reads these names: no field is in a form.
  var FIELDS = /^(input|select|textarea)$/i;
  var made = typeof WeakMap === 'function' ? new WeakMap() : null;   // doc -> { run, waiting, kinds: { base: [{ el, run }] } }
  function fieldName(doc, el, a) {
    var base = String(a['data-help'] || (a['class'] || '').split(/\s+/)[0] || a.type || tag(el))
      .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'field';
    if (!made) return base;
    var mine = made.get(doc);
    if (!mine) { mine = { run: 0, waiting: false, kinds: {} }; made.set(doc, mine); }
    if (!mine.waiting) {
      mine.waiting = true;
      Promise.resolve().then(function () { mine.run += 1; mine.waiting = false; });
    }
    var list = (mine.kinds[base] || []).filter(function (x) { return x.run === mine.run || x.el.isConnected; });
    var taken = {};
    list.forEach(function (x) { taken[x.n] = true; });
    var n = 1;
    while (taken[n]) n += 1;
    list.push({ el: el, run: mine.run, n: n });
    mine.kinds[base] = list;
    return n === 1 ? base : base + '-' + n;
  }
  function tag(el) { return String(el.tagName || 'field').toLowerCase(); }

  // What identifies a control after its container is drawn again: its tag, its data-* values and
  // its label, else its place among the same kind.
  function signature(control, container) {
    var data = {};
    Array.prototype.forEach.call(control.attributes, function (a) { if (a.name.indexOf('data-') === 0 && a.name !== 'data-help') data[a.name] = a.value; });
    var same = Array.prototype.slice.call(container.querySelectorAll(control.tagName.toLowerCase()));
    return { tag: control.tagName.toLowerCase(), data: data, label: control.getAttribute('aria-label'), at: same.indexOf(control), text: control.textContent };
  }
  function findAgain(container, sig) {
    var all = Array.prototype.slice.call(container.querySelectorAll(sig.tag));
    var keys = Object.keys(sig.data);
    var hits = all.filter(function (el) {
      return keys.every(function (k) { return el.getAttribute(k) === sig.data[k]; }) && (keys.length || !sig.label || el.getAttribute('aria-label') === sig.label);
    });
    if (hits.length === 1) return hits[0];
    if (hits.length > 1) return hits.filter(function (el) { return el.textContent === sig.text; })[0] || hits[0];
    return all[sig.at] && !keys.length && !sig.label ? all[sig.at] : null;
  }

  // Takes everything out of an element. If the control that had the keyboard is inside, it is
  // found again once the element is drawn again (and the keyboard goes back to it), so a redraw
  // never drops focus to the page. Code that moves focus itself, straight after, is not undone.
  function clear(el) {
    var back = keepFocus(el);
    while (el.firstChild) el.removeChild(el.firstChild);
    back();
    return el;
  }
  // The control inside el that has the keyboard, noted before el is drawn
  // again; the function returned gives it back, once el is drawn, if it left
  // the page (clear, fillSame).
  function keepFocus(el) {
    var doc = el.ownerDocument;
    var ae = doc && doc.activeElement;
    var keep = ae && ae !== doc.body && ae !== el && el.contains(ae) ? signature(ae, el) : null;
    return function () {
      if (!keep || el.contains(ae) || typeof Promise !== 'function') return;
      Promise.resolve().then(function () {
        var now = doc.activeElement;
        if (now && now !== doc.body) return;
        if (!el.isConnected) return;
        var again = findAgain(el, keep);
        if (again && again.focus) again.focus();
      });
    };
  }

  // Draws a list again in place. An item whose key (the attribute `key`) is already in the list keeps
  // its element, which takes the new element's attributes and contents: it never leaves the page, so
  // the keyboard stays on it and nothing pointing at it loses it (clear() and a new list would drop
  // the keyboard to the page until the next turn). Items no longer there go; new ones go in at their
  // place. els: the list's new elements in order, made with h(); one without the key always goes in
  // new. A kept element keeps its own listeners, so the caller's listeners must depend on the key only.
  function fillKeyed(el, els, key) {
    var old = {};
    Array.prototype.slice.call(el.childNodes).forEach(function (c) {
      var k = c.nodeType === 1 ? c.getAttribute(key) : null;
      if (k !== null && !Object.prototype.hasOwnProperty.call(old, k)) old[k] = c; else el.removeChild(c);
    });
    var want = els.map(function (n) {
      var k = n.getAttribute(key);
      var o = k !== null && Object.prototype.hasOwnProperty.call(old, k) ? old[k] : null;
      if (!o || o.tagName !== n.tagName) return n;
      delete old[k];
      takeOver(o, n);
      return o;
    });
    Object.keys(old).forEach(function (k) { el.removeChild(old[k]); });
    var kids = el.childNodes;
    want.forEach(function (n, i) { if (kids[i] !== n) el.insertBefore(n, kids[i] || null); });
    return el;
  }
  // Draws an element's children again in place, keeping each old child that
  // is the same as its new one (isEqualNode: the same tag, attributes and
  // contents, at the same place): it never leaves the page, so the browser
  // lays out again only what changed, and the keyboard stays where it was
  // (as clear() keeps it). els: the new children in order; fresh
  // (optional): how many of the first always go in new (a head whose
  // buttons the caller keeps). Returns the children now there, in order
  // (the old element where kept). A kept element keeps its own listeners,
  // so the caller's listeners must depend on the place only.
  function fillSame(el, els, fresh) {
    var back = keepFocus(el);
    var old = Array.prototype.slice.call(el.childNodes);
    var out = els.map(function (n, i) { var o = old[i]; return i >= (fresh || 0) && o && o.nodeType === 1 && o.isEqualNode(n) ? o : n; });
    old.forEach(function (o, i) { if (out[i] !== o) el.removeChild(o); });
    var kids = el.childNodes;
    out.forEach(function (n, i) { if (kids[i] !== n) el.insertBefore(n, kids[i] || null); });
    back();
    return out;
  }
  // The element kept takes the new one's class, attributes and contents.
  function takeOver(o, n) {
    if (o.className !== n.className) o.className = n.className;
    Array.prototype.slice.call(o.attributes).forEach(function (a) { if (a.name !== 'class' && n.getAttribute(a.name) === null) o.removeAttribute(a.name); });
    Array.prototype.slice.call(n.attributes).forEach(function (a) { if (a.name !== 'class' && o.getAttribute(a.name) !== a.value) o.setAttribute(a.name, a.value); });
    while (o.firstChild) o.removeChild(o.firstChild);
    while (n.firstChild) o.appendChild(n.firstChild);
  }

  // Scrolling by hand: a wheel turn, a finger moving, or a press on the
  // element's own scroll bar. Scrolls the app makes itself are not these,
  // so a view that follows the song can tell the two apart (UIX-015).
  // o.touch(event): which finger moves count, for a view where a finger
  // also draws (every one when not given).
  function onHandScroll(el, fn, o) {
    var touch = o && o.touch;
    el.addEventListener('wheel', function (e) { if (!e.ctrlKey) fn(e); }, { passive: true });
    el.addEventListener('touchmove', function (e) { if (!touch || touch(e)) fn(e); }, { passive: true });
    el.addEventListener('pointerdown', function (e) {
      if (e.target !== el) return;
      var box = el.getBoundingClientRect();
      var x = e.clientX - box.left - el.clientLeft, y = e.clientY - box.top - el.clientTop;
      if (x >= el.clientWidth || y >= el.clientHeight) fn(e);
    });
  }
  // Whether the views follow the song now (UIX-028, NOT-002): in Pro, the
  // one shared Follow switch; in Simple, always, unless a hand scroll there
  // paused it (the next Play resumes it).
  function following(s) {
    if (s.view === 'simple') return !s.simpleFollowPaused;
    return !!s.follow;
  }
  // Following the song pauses when the user scrolls a following view by
  // hand while it plays; Follow pressed again, or the next Play, resumes it.
  // In Simple the pause is Simple's own: the Pro switch stays as it was.
  function pauseFollow(store) {
    var s = store.state;
    if (s.playRow === null || s.playRow === undefined) return;
    if (s.view === 'simple') { if (!s.simpleFollowPaused) store.set({ simpleFollowPaused: true }); return; }
    if (s.follow) store.set({ follow: false, followPaused: true });
  }
  // A view's own Follow button (Notation's bar, Tab's mode row) is the one
  // shared Follow switch (NOT-002): it shows store.state.follow and turns
  // it off and on; pressed while a hand scroll paused following, it resumes.
  function followSwitch(doc, store, attrs, children) {
    var a = {};
    Object.keys(attrs || {}).forEach(function (k) { a[k] = attrs[k]; });
    a.type = 'button';
    a['aria-pressed'] = String(!!store.state.follow);
    a.on = { click: function () { store.set({ follow: !store.state.follow, followPaused: false }); } };
    var el = h(doc, 'button', a, children);
    store.subscribe(function (state, changed) {
      if (!changed || changed.indexOf('follow') !== -1) el.setAttribute('aria-pressed', String(!!state.follow));
    });
    return el;
  }
  // Scrolls the box the least that brings [from, to) (px along the axis)
  // into view, with the start a quarter of the box in, so a moving
  // playhead jumps a page at a time rather than every frame.
  function keepInView(box, from, to, sideways) {
    var at = scrollToKeep(sideways ? box.scrollLeft : box.scrollTop, sideways ? box.clientWidth : box.clientHeight, from, to);
    if (at === null) return;
    if (sideways) box.scrollLeft = at; else box.scrollTop = at;
  }
  // The same rule without a box: where a view showing [start, start + size)
  // scrolls to so [from, to) is in sight, or null when it is already.
  function scrollToKeep(start, size, from, to) {
    if (!(size > 0)) return null;
    if (from >= start && to <= start + size) return null;
    return Math.max(0, Math.round(from - size / 4));
  }

  // A view that keeps a moving place in sight (UIX-028) without reading
  // layout each frame: the scroll comes from the box's scroll events and
  // its size from a resize observer (read when asked where there is none).
  // keep(from, to): scrolls by keepInView's rule; true when it scrolled.
  // show(from, to, at): the scores' rule (below).
  function follower(box, sideways, win) {
    var RO = win && win.ResizeObserver;
    var start = 0, size = 0, known = false;
    function measure() { start = sideways ? box.scrollLeft : box.scrollTop; size = sideways ? box.clientWidth : box.clientHeight; }
    box.addEventListener('scroll', function () { start = sideways ? box.scrollLeft : box.scrollTop; }, { passive: true });
    if (RO) new RO(function () { measure(); known = true; }).observe(box);
    return {
      keep: function (from, to) {
        if (!known) measure();
        var at = scrollToKeep(start, size, from, to);
        if (at === null) return false;
        if (sideways) box.scrollLeft = at; else box.scrollTop = at;
        start = at;
        return true;
      },
      // The scores' page rule: when [from, to) is not wholly in sight,
      // scrolls so `at` is the start; true when it scrolled. A line taller
      // than the box is never wholly in sight: once at its start, it stays
      // there without writing the scroll again on every row (each write made
      // the browser lay the page out again).
      show: function (from, to, at) {
        if (!known) measure();
        if (from >= start && to <= start + size) return false;
        at = Math.max(0, at);
        if (at === start) return false;
        if (sideways) box.scrollLeft = at; else box.scrollTop = at;
        start = at;
        return true;
      }
    };
  }

  // Whether a store change is only a play tick: where the song is playing,
  // and the place Follow moves to (position). A score view then moves only
  // its playhead and leaves its drawing, its width and its marks as they are:
  // measuring them on every row played held a slow machine's page for longer
  // than a row lasts (NFR-011).
  var PLAY_TICK = ['playRow', 'playPosition', 'position'];
  function playTick(changed) {
    return !!(changed && changed.length) && changed.every(function (k) { return PLAY_TICK.indexOf(k) !== -1; });
  }
  // Whether el sits in a part of the page put out of sight with the hidden
  // attribute: read from the page's own marks, so it costs no style or layout.
  function hiddenTree(el) {
    return !!(el && el.closest && el.closest('[hidden]'));
  }
  // The nearest box above el that scrolls up and down, or null.
  function scrollParent(el) {
    var win = el.ownerDocument && el.ownerDocument.defaultView;
    for (var n = el.parentNode; n && n.nodeType === 1; n = n.parentNode) {
      var y = win && win.getComputedStyle ? win.getComputedStyle(n).overflowY : '';
      if ((y === 'auto' || y === 'scroll') && n.scrollHeight > n.clientHeight) return n;
    }
    return null;
  }
  // Brings an item of a list into sight in the box that scrolls it, by
  // keepInView's rule. For a mark that moves seldom (a position at a time):
  // it measures the page. known: the box, when the caller keeps it (finding
  // it reads the style of every box above el).
  function keepItemInView(el, known) {
    if (hiddenTree(el)) return false;
    var box = known || scrollParent(el);
    if (!box) return false;
    var b = box.getBoundingClientRect(), r = el.getBoundingClientRect();
    var from = r.top - b.top - (box.clientTop || 0) + box.scrollTop;
    var before = box.scrollTop;
    keepInView(box, from, from + r.height, false);
    return box.scrollTop !== before;
  }

  ui.h = h;
  ui.setTip = setTip;
  ui.tipOf = tipOf;
  ui.clear = clear;
  ui.fillKeyed = fillKeyed;
  ui.fillSame = fillSame;
  ui.onHandScroll = onHandScroll;
  ui.pauseFollow = pauseFollow;
  ui.following = following;
  ui.followSwitch = followSwitch;
  ui.keepInView = keepInView;
  ui.scrollToKeep = scrollToKeep;
  ui.follower = follower;
  ui.scrollParent = scrollParent;
  ui.hiddenTree = hiddenTree;
  ui.playTick = playTick;
  ui.keepItemInView = keepItemInView;
})();
