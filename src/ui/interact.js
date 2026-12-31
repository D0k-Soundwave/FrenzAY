// SPDX-License-Identifier: GPL-3.0-or-later
// The interaction standard's shared layer (docs/design/interaction.md 1.1 to
// 1.4): one way to choose, drag, cut, copy, paste and nudge in every view.
// A view registers itself here with what it holds; this layer reads the
// keys, keeps the clipboard every view shares, runs the drags' common part
// (copy with Ctrl, free with Alt, Esc to cancel, the pointer's shape) and
// says what a click does to the choice. The view still draws itself and
// makes its own undo step for each change.
//
// The pure part (how, pick, boxPick, keyRule, the clipboard's text and the
// conversions between notes and tracker cells, interpolate) has no page; the
// rest touches the page only through the document a view hands it.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  // ---- choosing (1.1)

  // What a press does to the choice: 'toggle' with Ctrl (or the touch
  // Choose switch on), 'range' with Shift, else 'only'.
  function how(e, chooseOn) {
    if (e && (e.ctrlKey || e.metaKey)) return 'toggle';
    if (e && e.shiftKey) return 'range';
    return chooseOn ? 'toggle' : 'only';
  }

  // The choice after a press on `id`. order: every item's id in the view's
  // order along the time axis; chosen: the ids chosen now; anchor: the id
  // the last plain or Ctrl press chose (where a Shift range starts).
  // -> { chosen, anchor }
  function pick(order, chosen, anchor, id, mode) {
    var now = (chosen || []).slice();
    if (mode === 'toggle') {
      var at = now.indexOf(id);
      if (at === -1) now.push(id); else now.splice(at, 1);
      return { chosen: now, anchor: at === -1 ? id : (now.length ? now[now.length - 1] : null) };
    }
    if (mode === 'range' && anchor !== null && anchor !== undefined && order.indexOf(anchor) !== -1) {
      var a = order.indexOf(anchor), b = order.indexOf(id);
      if (b === -1) return { chosen: [id], anchor: id };
      var lo = Math.min(a, b), hi = Math.max(a, b);
      return { chosen: order.slice(lo, hi + 1), anchor: anchor };
    }
    return { chosen: [id], anchor: id };
  }

  // The choice after a box: what it touched, or with add (Shift) that
  // added to what was chosen.
  function boxPick(chosen, inside, add) {
    if (!add) return inside.slice();
    var out = (chosen || []).slice();
    inside.forEach(function (id) { if (out.indexOf(id) === -1) out.push(id); });
    return out;
  }

  // ---- keys (1.3, 1.4)

  // The rule a key asks for, or null. o: { axis: 'x' (time runs sideways)
  // or 'y' (downwards), tracker: true where the arrows move the cursor
  // (section 5) }. -> { rule, by, unit }
  function keyRule(e, o) {
    var opt = o || {};
    var key = e.key, code = e.code || '';
    var ctrl = e.ctrlKey || e.metaKey, shift = e.shiftKey, alt = e.altKey;
    var letter = /^Key([A-Z])$/.exec(code);
    var l = letter ? letter[1] : (key && key.length === 1 ? key.toUpperCase() : '');
    if (ctrl && !alt) {
      if (!shift && l === 'X') return { rule: 'cut' };
      if (!shift && l === 'C') return { rule: 'copy' };
      if (!shift && l === 'V') return { rule: 'paste' };
      if (shift && l === 'D') return { rule: 'duplicate' };
      if (!shift && l === 'A') return { rule: 'selectAll' };
    }
    if (alt) return null;
    if (!ctrl && (key === 'Delete' || key === 'Backspace') && !shift) return { rule: 'remove' };
    if (key === 'Escape' && !ctrl && !shift) return { rule: 'clear' };
    var arrow = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 }[key];
    if (!arrow) return null;
    var vertical = key === 'ArrowUp' || key === 'ArrowDown';
    var along = (opt.axis === 'y') === vertical;
    if (opt.tracker) {
      // The tracker's arrows move the cursor; Ctrl+Up/Down a semitone, with
      // Shift an octave (1.4, "Tracker and Classic also").
      if (ctrl && vertical) return { rule: 'pitch', by: -arrow, unit: shift ? 'octave' : 'note' };
      return null;
    }
    if (ctrl) return null;
    if (along) return shift ? { rule: 'length', by: arrow } : { rule: 'nudge', by: arrow };
    // Across the time axis: up is higher (the rolls); in a view whose time
    // runs downwards, right is higher.
    var up = vertical ? -arrow : arrow;
    return { rule: 'pitch', by: up, unit: shift ? 'octave' : 'note' };
  }

  // Keys typed into a field, a menu or a dialog are theirs.
  function typing(el) {
    if (!el || !el.tagName) return false;
    var tag = el.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return !(el.classList && el.classList.contains('tracker-catcher'));
    if (el.isContentEditable) return true;
    return !!(el.closest && el.closest('[role="dialog"], [role="menu"], [role="listbox"], .menu-popup'));
  }

  // ---- interpolate (1.4, Ctrl+I)

  // n values from a to b evenly spaced, whole numbers, ends as given.
  function interpolate(a, b, n) {
    var out = [];
    if (n <= 0) return out;
    if (n === 1) return [a];
    for (var i = 0; i < n; i++) out.push(Math.round(a + (b - a) * i / (n - 1)));
    out[0] = a; out[n - 1] = b;
    return out;
  }

  // ---- the clipboard every view shares (1.3)

  // Kinds: 'notes' ({ notes: [{ row, length, note }] }, rows from the first
  // note), 'cells' (a tracker block, tracker-model.js copyBlock, with its
  // notes as well so a roll can take it), 'blocks' ({ patterns: [index],
  // song: the song's id when copied }). The text mark is neutral (NFR-009).
  var MARK = 'app-clip';
  var clip = null;
  var serial = 0;
  // left: the window has lost the focus since the clip held here was made, so another window or program may have
  // put something newer on the system clipboard. While it has not, the clip held here is the newest copy, and a
  // paste uses it at once rather than waiting for the browser to read the system clipboard.
  var left = true;
  function put(kind, data, from) {
    serial += 1;
    clip = { kind: kind, data: data, from: from || '', serial: serial };
    left = false;
    return clip;
  }
  function heldIsNewest() { return !!clip && !left; }
  function latest() { return clip; }

  // ---- the system clipboard and other windows (EDT-026, interaction.md 1.3)
  // A copy in any view is also written to the system clipboard as text, so another window of the app can paste
  // it; a paste reads the text back where the browser allows, and keeps to the clipboard held here where it does
  // not (Chrome asks once before a page may read; Firefox shows a small Paste button).
  var lastText = null;      // the text this window last wrote, so it knows its own copy
  function systemClip() { var w = installed && installed.defaultView; return w && w.navigator && w.navigator.clipboard ? w.navigator.clipboard : null; }
  function writeSystem(c) {
    if (!c) return;
    lastText = toText(c.kind, c.data);
    try { var sc = systemClip(); if (sc && sc.writeText) sc.writeText(lastText).catch(function () {}); } catch { /* kept here regardless */ }
  }
  // The clip a paste uses, given the system clipboard's text: this window's own copy as it stands, or what another
  // window put there, or (text that is not ours) the clipboard held here.
  function clipFromText(text) {
    if (!text || text === lastText) return clip;
    var p = fromText(text);
    if (!p) return clip;
    lastText = text;
    return put(p.kind, p.data, 'system');
  }
  function clear() { clip = null; }
  function toText(kind, data) { return JSON.stringify({ kind: MARK, version: 1, holds: kind, data: data }); }
  function fromText(text) {
    try {
      var o = JSON.parse(text);
      if (!o || o.kind !== MARK || o.version !== 1 || typeof o.holds !== 'string') return null;
      return { kind: o.holds, data: o.data };
    } catch { return null; }
  }

  // The notes of a tracker block, one channel after another: a note lasts
  // until the next note or off in its channel, or the block's end.
  function notesOfBlock(block) {
    var out = [];
    (block.channels || []).forEach(function (list, c) {
      var open = null;
      for (var r = 0; r <= list.length; r++) {
        var cell = r < list.length ? list[r] : { note: 'off' };
        if (!cell || cell.note === undefined) continue;
        if (open) { open.length = r - open.row; out.push(open); open = null; }
        if (typeof cell.note === 'number') open = { row: r, length: 1, note: cell.note, channel: c };
      }
    });
    out.sort(function (a, b) { return a.row - b.row || a.channel - b.channel || a.note - b.note; });
    return out;
  }

  // A one-channel tracker block from notes: each note where it starts, an
  // off where it ends unless the next note starts there. Notes that start
  // together keep the first (a channel holds one note at a time).
  function blockOfNotes(notes, rows) {
    var span = rows || 0;
    notes.forEach(function (n) { span = Math.max(span, n.row + n.length); });
    var list = [];
    for (var i = 0; i < span; i++) list.push(null);
    var sorted = notes.slice().sort(function (a, b) { return a.row - b.row || b.note - a.note; });
    sorted.forEach(function (n) {
      if (list[n.row] && typeof list[n.row].note === 'number') return;
      list[n.row] = { note: n.note };
      var end = n.row + n.length;
      if (end < span && !list[end]) list[end] = { note: 'off' };
    });
    return { rows: span, channels: [list] };
  }

  // Notes from whatever the clipboard holds, or null.
  function notesOf(c) {
    if (!c) return null;
    if (c.kind === 'notes') return c.data.notes;
    if (c.kind === 'cells') return c.data.notes || notesOfBlock(c.data.block || c.data);
    return null;
  }

  // ---- the views

  var views = {};
  var order = [];
  var last = null;          // the view last pressed in
  var installed = null;     // the document the keys are read on
  var session = null;       // the drag going on, if any
  var storeRef = null;

  function shown(el) { return !!(el && el.isConnected && (el.offsetParent !== null || el.getClientRects().length)); }

  // name: the view's id (the rule-by-view table's row). a: {
  //   root: element, axis: 'x' or 'y', tracker: bool,
  //   probe(): { items: [{ id, t, p, len }], chosen: [id], step: px a grid step is },
  //   selectAll(), clear() -> false if nothing was chosen,
  //   copy() -> { kind, data } or null, paste(clip) -> bool, remove() -> bool,
  //   duplicate() -> bool, nudge(by), pitch(by, unit), length(by),
  //   can(rule) -> false where its menu row is shown unavailable for the choice now,
  //   choose(ids): the items chosen are these (a box by finger, below),
  //   leaves(rule) -> true where the key is left to the browser this time
  // }  Any rule a view leaves out is not handled there.
  function register(name, a) {
    if (!views[name]) order.push(name);
    a.name = name;
    views[name] = a;
    if (a.root && a.root.setAttribute) a.root.setAttribute('data-ia-view', name);
    if (a.root && a.root.ownerDocument) install(a.root.ownerDocument);
    return a;
  }
  function view(name) { return views[name] || null; }
  function names() { return order.slice(); }

  // What a view answers to from this layer (the keys sheet's shared rows, 1.13): the rules it
  // registered, 'menu' where its items have menus (attachMenus) and 'zoom' where it zooms (1.7).
  var CAPS = ['selectAll', 'copy', 'cut', 'paste', 'duplicate', 'remove', 'clear', 'nudge', 'length', 'pitch', 'menu', 'zoom'];
  function caps(name) {
    var v = views[name];
    var doc = installed;
    var menus = !!(v && (v.openMenu || v.menus)) || !!(doc && doc.querySelector('[data-ia-menus="' + name + '"]'));
    return CAPS.filter(function (c) {
      if (c === 'menu') return menus;
      if (c === 'zoom') return !!zooms[name];
      if (!v) return false;
      if (c === 'cut') return !!(v.copy && v.remove);
      return typeof v[c] === 'function';
    });
  }
  // The views on screen, the one the keys go to first.
  function onScreen(doc) {
    var d = doc || installed;
    if (!d) return [];
    var first = active(d);
    var out = first ? [first] : [];
    order.forEach(function (n) { if (n !== first && views[n].root && shown(views[n].root)) out.push(n); });
    return out;
  }

  // The view the keys go to: the one holding the keyboard, else the one
  // last pressed in while it is still on screen.
  function active(doc) {
    var el = doc.activeElement;
    var found = null;
    order.forEach(function (n) {
      var v = views[n];
      if (!found && v.root && el && v.root.contains(el) && shown(v.root)) found = n;
    });
    if (found) return found;
    // The keyboard is on a button or on nothing: the view last pressed in
    // (a click on a tool button keeps the choice of the view beside it).
    return last && views[last] && shown(views[last].root) ? last : null;
  }

  function onPress(e) {
    var hit = null;
    order.forEach(function (n) { var v = views[n]; if (!hit && v.root && v.root.contains(e.target)) hit = n; });
    if (hit) last = hit;
  }

  function onKey(e) {
    if (e.defaultPrevented) return;
    if (e.key === 'Escape' && session) return;   // the drag's own listener has it
    if (typing(e.target)) return;
    var doc = e.target && e.target.ownerDocument || installed;
    var name = active(doc);
    if (!name) return;
    var v = views[name];
    // The Menu key or Shift+F10: the menu of the chosen item (1.5).
    if ((e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) && v.openMenu) {
      if (v.openMenu() !== false) { e.preventDefault(); e.stopPropagation(); }
      return;
    }
    // The keyboard is in the view but not on an item that opens its own menu: the menu of the first
    // chosen item, as its right click opens it (1.14: every menu opens from the keyboard).
    if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) {
      var p = v.probe ? v.probe() : null;
      var id = p && p.chosen && p.chosen.length ? p.chosen[0] : null;
      var el = id !== null && v.root ? v.root.querySelector('[data-ia-item="' + String(id).replace(/["\\]/g, '\\$&') + '"]') : null;
      if (el && (v.menus || el.closest('[data-ia-menus]'))) {
        e.preventDefault(); e.stopPropagation();
        el.dispatchEvent(new (doc.defaultView.MouseEvent)('contextmenu', { bubbles: true, cancelable: true }));
      }
      return;
    }
    // Ctrl+0: Fit (1.7), in a view with a zoom.
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && (e.key === '0' || e.code === 'Digit0' || e.code === 'Numpad0') && zooms[name]) {
      e.preventDefault(); e.stopPropagation();
      fit(name); refreshZoomTools();
      return;
    }
    var r = keyRule(e, v);
    if (!r) return;
    // Paste arrives as the browser's own paste event, which carries the system clipboard (onPaste below), unless
    // the clip held here is the newest copy: then it pastes now.
    if (r.rule === 'paste' && v.paste && !(v.leaves && v.leaves('paste')) && !heldIsNewest()) return;
    var did = run(v, r);
    if (did === undefined || did === null) return;
    if (did !== false || r.rule !== 'clear') { e.preventDefault(); e.stopPropagation(); }
  }

  function onPaste(e) {
    if (e.defaultPrevented || typing(e.target)) return;
    var doc = e.target && e.target.ownerDocument || installed;
    var name = active(doc);
    var v = name ? views[name] : null;
    if (!v || !v.paste || (v.leaves && v.leaves('paste'))) return;
    e.preventDefault();
    v.paste(clipFromText(e.clipboardData ? e.clipboardData.getData('text/plain') : ''));
  }

  // Runs one rule on a view. Returns what the view's handler returned, or
  // undefined when the view has none for it (the key is left alone).
  function run(v, r) {
    // A view may leave a key to the browser (Tab's text tab: Copy with no note chosen, Paste of text).
    if (v.leaves && v.leaves(r.rule)) return undefined;
    switch (r.rule) {
      case 'copy': {
        if (!v.copy) return undefined;
        var c = v.copy();
        if (c) { put(c.kind, c.data, v.name); if (!v.ownText) writeSystem(clip); }
        return true;
      }
      case 'cut': {
        if (!v.copy || !v.remove) return undefined;
        var x = v.copy();
        if (x) { put(x.kind, x.data, v.name); if (!v.ownText) writeSystem(clip); v.remove('cut'); }
        return true;
      }
      case 'paste': return v.paste ? (v.paste(clip), true) : undefined;
      case 'duplicate': return v.duplicate ? (v.duplicate(), true) : undefined;
      case 'remove': return v.remove ? v.remove() : undefined;
      case 'selectAll': return v.selectAll ? (v.selectAll(), true) : undefined;
      case 'clear': return v.clear ? v.clear() : undefined;
      case 'nudge': return v.nudge ? (v.nudge(r.by), true) : undefined;
      case 'pitch': return v.pitch ? v.pitch(r.by, r.unit) : undefined;
      case 'length': return v.length ? (v.length(r.by), true) : undefined;
      default: return undefined;
    }
  }

  // A rule run by name, for menus and buttons: true if the view did it.
  function command(rule, name) {
    var doc = installed;
    var n = name || (doc ? active(doc) : null);
    var v = n ? views[n] : null;
    if (!v) return false;
    var r = run(v, { rule: rule });
    return r !== undefined && r !== false;
  }

  // A rule asked from a menu (Edit, an item's own): Paste reads the system clipboard first where the browser
  // allows, so a copy from another window pastes too; every other rule is command().
  function menuCommand(rule, name) {
    var doc = installed;
    var n = name || (doc ? active(doc) : null);
    var v = n ? views[n] : null;
    var sc = rule === 'paste' ? systemClip() : null;
    if (!v || !v.paste || !sc || !sc.readText || (v.leaves && v.leaves('paste')) || heldIsNewest()) return command(rule, name);
    var pasted = false;
    var local = function () { if (!pasted) { pasted = true; v.paste(clip); } };
    try {
      sc.readText().then(function (text) { if (!pasted) { pasted = true; v.paste(clipFromText(text)); } }, local);
    } catch { local(); }
    return true;
  }

  // ---- drags (1.2)

  function setPointer(kind) {
    if (!installed) return;
    var root = installed.documentElement;
    if (kind) root.setAttribute('data-ia-pointer', kind); else root.removeAttribute('data-ia-pointer');
  }

  // Starts the common part of a drag. o: { kind: 'move' or 'resize',
  // copies: true where Ctrl copies, cancel(): puts everything back }.
  // -> { copy(), free(), update(e), blocked(on), end() }: update with each
  // pointer event keeps Ctrl and Alt as they are held; end when let go.
  function beginDrag(o) {
    if (session) session.end();
    var s = {
      kind: o.kind || 'move', copying: false, freeing: false, isBlocked: false, ended: false,
      copy: function () { return s.copying; },
      free: function () { return s.freeing; },
      update: function (e) {
        if (!e) return;
        s.copying = !!o.copies && !!(e.ctrlKey || e.metaKey);
        s.freeing = !!e.altKey;
        show();
      },
      blocked: function (on) { s.isBlocked = !!on; show(); },
      end: function () {
        if (s.ended) return;
        s.ended = true;
        if (session === s) session = null;
        setPointer(null);
      },
      cancel: function () {
        if (s.ended) return;
        s.end();
        if (o.cancel) o.cancel();
      }
    };
    function show() { setPointer(s.isBlocked ? 'blocked' : (s.kind === 'resize' ? 'resize' : (s.copying ? 'copy' : 'move'))); }
    session = s;
    show();
    return s;
  }
  function dragging() { return !!session && !session.ended; }

  // ---- long press then drag: a box by finger (section 3; 1.1 "Touch")

  // A finger held still for the long press, then moved past the touch allowance, draws a box: the
  // item's menu the long press opened closes, the surface is told its press is over (a
  // pointercancel, so it moves nothing), and every item the box touches is chosen (with the
  // Choose switch on, added). Every view that registers a choose(ids) has it; its items are the
  // elements marked data-ia-item.
  var LONG_MS = 500;   // [P: Android's ViewConfiguration.DEFAULT_LONG_PRESS_TIMEOUT, as help-open.js]
  var hold = null;     // { view, id, x, y, target, armed, timer, box, before }
  function itemsIn(root, x0, y0, x1, y1) {
    var out = [];
    Array.prototype.forEach.call(root.querySelectorAll('[data-ia-item]'), function (el) {
      var b = el.getBoundingClientRect();
      if (!b.width || b.right < x0 || b.left > x1 || b.bottom < y0 || b.top > y1) return;
      var id = el.getAttribute('data-ia-item');
      if (out.indexOf(id) === -1) out.push(id);
    });
    return out;
  }
  function endHold() {
    if (!hold) return;
    var win = hold.doc.defaultView;
    if (win) win.clearTimeout(hold.timer);
    if (hold.box && hold.box.parentNode) hold.box.parentNode.removeChild(hold.box);
    hold = null;
  }
  function installTouchBox(doc) {
    var win = doc.defaultView;
    if (!win) return;
    win.addEventListener('pointerdown', function (e) {
      endHold();
      if (e.pointerType !== 'touch') return;
      var name = null;
      order.forEach(function (n) { var v = views[n]; if (!name && v.choose && v.root && v.root.contains(e.target)) name = n; });
      if (!name) return;
      var h0 = hold = { doc: doc, view: views[name], id: e.pointerId, x: e.clientX, y: e.clientY, target: e.target, armed: false, box: null };
      h0.timer = win.setTimeout(function () { if (hold === h0) h0.armed = true; }, LONG_MS);
    }, true);
    win.addEventListener('pointermove', function (e) {
      var hd = hold;
      if (!hd || e.pointerId !== hd.id || hd.cancelling) return;
      var far = Math.hypot(e.clientX - hd.x, e.clientY - hd.y) > (ui.TOUCH_SLOP || 10);
      if (!hd.armed) { if (far) endHold(); return; }
      if (!hd.box) {
        if (!far) return;
        closeMenu();
        if (session && !session.ended) session.cancel();
        var p = hd.view.probe ? hd.view.probe() : null;
        hd.before = p && p.chosen ? p.chosen.slice() : [];
        hd.add = chooseOn();
        hd.cancelling = true;
        var at = hd.target && hd.target.isConnected ? hd.target : hd.view.root;
        try { at.dispatchEvent(new win.PointerEvent('pointercancel', { bubbles: true, pointerId: hd.id, pointerType: 'touch', isPrimary: true })); } catch { /* an old browser: the surface keeps its press */ }
        hd.cancelling = false;
        hd.box = ui.h(doc, 'div', { class: 'ia-box', 'aria-hidden': 'true', style: 'position: fixed' });
        doc.body.appendChild(hd.box);
      }
      e.stopImmediatePropagation();
      var x0 = Math.min(hd.x, e.clientX), x1 = Math.max(hd.x, e.clientX), y0 = Math.min(hd.y, e.clientY), y1 = Math.max(hd.y, e.clientY);
      ui.placeBox(hd.box, { left: 0, top: 0 }, x0, y0, x1, y1);
      hd.view.choose(boxPick(hd.before, itemsIn(hd.view.root, x0, y0, x1, y1), hd.add));
    }, true);
    function lift(e) {
      if (!hold || e.pointerId !== hold.id || hold.cancelling) return;
      if (hold.box) { e.stopImmediatePropagation(); last = hold.view.name; }
      endHold();
    }
    win.addEventListener('pointerup', lift, true);
    win.addEventListener('pointercancel', lift, true);
    // Held long enough, the finger draws: the page does not scroll under it.
    win.addEventListener('touchmove', function (e) { if (hold && hold.armed && e.cancelable) e.preventDefault(); }, { passive: false, capture: true });
    installPinch(doc);
  }

  // ---- two fingers on a zoomable view (1.7, section 3)
  // They move the view, and a pinch zooms along the time axis about their middle. It starts when
  // the second finger goes down, read on the window before the view hears that press, by where the
  // fingers are: a view that draws under a finger at once (the sound lanes' pencil) puts new drawing
  // there, and a touch's events then go to the drawing it replaced, which has left the page and
  // never passes them to the window. So the pinch also listens on each finger's own element. The
  // second finger cancels whatever the first one began (its press is sent pointercancel), and its
  // own press goes no further: a pencil stroke writes nothing. A view with its own pinch (ownPinch)
  // keeps it.
  var fingers = {};   // touch pointer id -> { target, clientX, clientY }
  var two = null;     // the pinch going on: { name, o, m, z, held }
  function zoomUnder(t) {
    var best = null;
    Object.keys(zooms).forEach(function (name) {
      var o = zooms[name], el = o.scroller;
      if (!el || !el.isConnected || el.getAttribute('data-ia-zoomable') !== name) return;
      var r = el.getBoundingClientRect();
      for (var i = 0; i < 2; i++) if (t[i].clientX < r.left || t[i].clientX > r.right || t[i].clientY < r.top || t[i].clientY > r.bottom) return;
      if (!best || best.o.scroller.contains(el)) best = { name: name, o: o };
    });
    return best;
  }
  function installPinch(doc) {
    var win = doc.defaultView;
    var mid = function (t) { return { x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2, d: Math.max(8, Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY)) }; };
    var move = function (e) {
      if (!two || e.touches.length !== 2 || e.iaTwo) return;
      e.iaTwo = true;
      if (zooms[two.name] !== two.o) { stop(); return; }
      if (e.cancelable) e.preventDefault();
      e.stopPropagation();
      var el = two.o.scroller, m = mid(e.touches);
      var f = (two.z * m.d / two.m.d) / two.o.get();
      if (Math.abs(f - 1) > 0.01) zoomBy(two.name, f, two.o.axis === 'y' ? m.y : m.x, { x: m.x, y: m.y });
      el.scrollLeft -= m.x - two.m.x;
      el.scrollTop -= m.y - two.m.y;
      two.m = { x: m.x, y: m.y, d: two.m.d };
      handMoved();
    };
    var lift = function (e) { if (two && e.touches.length < 2) stop(); };
    var own = [{ type: 'touchmove', fn: move, o: { passive: false } }, { type: 'touchend', fn: lift }, { type: 'touchcancel', fn: lift }];
    function stop() {
      if (!two) return;
      two.held.forEach(function (el) { own.forEach(function (l) { el.removeEventListener(l.type, l.fn, l.o); }); });
      two = null;
    }
    win.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'touch') return;
      var first = Object.keys(fingers);
      fingers[e.pointerId] = { target: e.target, clientX: e.clientX, clientY: e.clientY };
      if (first.length !== 1 || two) return;
      var pair = [fingers[first[0]], fingers[e.pointerId]];
      var at = zoomUnder(pair);
      if (!at || at.o.ownPinch) return;
      e.stopPropagation();
      endHold();
      if (session && !session.ended) session.cancel();
      var held = [];
      pair.forEach(function (p) {
        var t = p.target;
        if (t && held.indexOf(t) < 0) { held.push(t); own.forEach(function (l) { t.addEventListener(l.type, l.fn, l.o); }); }
      });
      two = { name: at.name, o: at.o, m: mid(pair), z: at.o.get(), held: held };
      var was = pair[0].target;
      try { (was && was.isConnected ? was : at.o.scroller).dispatchEvent(new win.PointerEvent('pointercancel', { bubbles: true, pointerId: +first[0], pointerType: 'touch' })); } catch { /* an old browser: the view keeps its press */ }
    }, true);
    var gone = function (e) { if (e.pointerType === 'touch' && e.isTrusted) delete fingers[e.pointerId]; };
    win.addEventListener('pointerup', gone, true);
    win.addEventListener('pointercancel', gone, true);
    win.addEventListener('touchmove', move, { passive: false, capture: true });
    win.addEventListener('touchend', lift, true);
    win.addEventListener('touchcancel', lift, true);
  }

  // ---- installing on a page

  function install(doc) {
    if (installed === doc) return;
    installed = doc;
    installTouchBox(doc);
    installHint(doc);
    doc.addEventListener('pointerdown', onPress, true);
    doc.addEventListener('keydown', onKey);
    doc.addEventListener('paste', onPaste);
    if (doc.defaultView) doc.defaultView.addEventListener('blur', function () { left = true; });
    installNumbers(doc);
    // Zoom to the choice is shown off while nothing is chosen: looked at again after each press and key.
    var later = function () { var w = doc.defaultView; if (w) w.setTimeout(refreshZoomTools, 0); };
    doc.addEventListener('pointerup', later, true);
    doc.addEventListener('keyup', later, true);
    // Esc while dragging cancels the drag, before anything else hears it
    // (section 5: a drag takes Esc before Stop).
    var win = doc.defaultView;
    (win || doc).addEventListener('keydown', function (e) {
      if (session && !session.ended) {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); session.cancel(); return; }
        if (e.key === 'Control' || e.key === 'Alt' || e.key === 'Meta') session.update(e);
      }
    }, true);
    (win || doc).addEventListener('keyup', function (e) {
      if (session && !session.ended && (e.key === 'Control' || e.key === 'Alt' || e.key === 'Meta')) session.update(e);
    }, true);
  }

  // ---- numbers and sliders (1.8): every number box and slider in the app, from one place. The
  // wheel (while it has focus) one step, Shift ten; Page Up and Down ten (the arrows are the
  // browser's own one step); a drag up or down on a number box; a double click types a value (a
  // slider gets a box over it: Enter takes it, Esc leaves it); right click "Back to normal" or
  // Ctrl+click gives its starting value: data-normal where the view sets it, else the value it was
  // made with (its value attribute).
  var NUMBER_DRAG_PX = 4;   // px of drag a step [A: "a step every few pixels"]
  var numbersOn = null;
  function numberBox(el) {
    return !!(el && el.tagName === 'INPUT' && (el.type === 'number' || el.type === 'range') && !el.disabled && !el.readOnly &&
      el.closest && el.closest('#app') && !el.classList.contains('ia-number-type'));
  }
  function stepOf(el) { var x = Number(el.step); return x > 0 ? x : 1; }
  function normalOf(el) {
    var n = el.getAttribute('data-normal');
    if (n !== null && n !== '') return Number(n);
    return el.defaultValue !== '' && !isNaN(Number(el.defaultValue)) ? Number(el.defaultValue) : null;
  }
  // Sets a box's value within its limits and on its steps, as the user's own change.
  function setNumber(el, v, commit) {
    var lo = el.min !== '' ? Number(el.min) : -Infinity, hi = el.max !== '' ? Number(el.max) : Infinity;
    var st = stepOf(el), base = isFinite(lo) ? lo : 0;
    var x = Math.max(lo, Math.min(hi, base + Math.round((v - base) / st) * st));
    x = Number(x.toFixed(6));
    var changed = String(x) !== el.value;
    if (changed) {
      el.value = String(x);
      el.dispatchEvent(new el.ownerDocument.defaultView.Event('input', { bubbles: true }));
    }
    if (commit !== false && (changed || commit === 'always')) el.dispatchEvent(new el.ownerDocument.defaultView.Event('change', { bubbles: true }));
    return changed;
  }
  function backToNormal(el) { var n = normalOf(el); if (n !== null) setNumber(el, n); }
  // A slider's value before the press that began a double click: the double click does not move it.
  var beforePress = null;
  function typeInto(el) {
    var doc = el.ownerDocument, r = el.getBoundingClientRect();
    var box = ui.h(doc, 'input', {
      class: 'ia-number-type', type: 'number', min: el.min, max: el.max, step: el.step || '1', 'aria-label': el.getAttribute('aria-label') || '',
      style: 'position:fixed;z-index:1000;left:' + Math.round(r.left) + 'px;top:' + Math.round(r.top + r.height / 2 - 16) + 'px;width:' + Math.max(64, Math.round(Math.min(r.width, 96))) + 'px;height:32px'
    });
    box.value = el.value;
    var done = false;
    function end(take) {
      if (done) return;
      done = true;
      if (take && box.value !== '' && !isNaN(Number(box.value))) setNumber(el, Number(box.value), 'always');
      if (box.parentNode) box.parentNode.removeChild(box);
      try { el.focus(); } catch { /* gone */ }
    }
    box.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); end(true); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(false); }
    });
    box.addEventListener('blur', function () { end(false); });
    (el.closest('#app') || doc.body).appendChild(box);
    box.focus();
    box.select();
  }
  function installNumbers(doc) {
    if (numbersOn === doc) return;
    numbersOn = doc;
    var target = function (e) { var el = e.target; return numberBox(el) ? el : null; };
    doc.addEventListener('wheel', function (e) {
      var el = target(e);
      if (!el || doc.activeElement !== el || e.ctrlKey || e.metaKey) return;
      var d = e.deltaY || e.deltaX;
      if (!d) return;
      e.preventDefault();
      setNumber(el, Number(el.value) + (d < 0 ? 1 : -1) * (e.shiftKey ? 10 : 1) * stepOf(el));
    }, { passive: false, capture: true });
    doc.addEventListener('keydown', function (e) {
      var el = target(e);
      if (!el || (e.key !== 'PageUp' && e.key !== 'PageDown') || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      e.stopPropagation();
      setNumber(el, Number(el.value) + (e.key === 'PageUp' ? 10 : -10) * stepOf(el));
    }, true);
    var drag = null;
    doc.addEventListener('pointerdown', function (e) {
      var el = target(e);
      if (!el || e.button !== 0) return;
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault(); e.stopPropagation();
        backToNormal(el);
        return;
      }
      if (el.type === 'range') {
        var now = e.timeStamp || 0;
        if (!beforePress || beforePress.el !== el || now - beforePress.at > 600) beforePress = { el: el, value: el.value, at: now };
        else beforePress.at = now;
      }
      if (el.type === 'number' && e.pointerType === 'mouse') drag = { el: el, y: e.clientY, v0: Number(el.value) || 0, moved: false, id: e.pointerId };
    }, true);
    doc.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var dy = drag.y - e.clientY;
      if (!drag.moved && Math.abs(dy) < 4) return;
      if (!drag.moved) { drag.moved = true; try { drag.el.setPointerCapture(e.pointerId); } catch { /* a synthetic press */ } }
      e.preventDefault();
      setNumber(drag.el, drag.v0 + Math.round(dy / NUMBER_DRAG_PX) * stepOf(drag.el), false);
    }, true);
    var endDrag = function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var d = drag;
      drag = null;
      if (d.moved) d.el.dispatchEvent(new doc.defaultView.Event('change', { bubbles: true }));
    };
    doc.addEventListener('pointerup', endDrag, true);
    doc.addEventListener('pointercancel', endDrag, true);
    doc.addEventListener('dblclick', function (e) {
      var el = target(e);
      if (!el) return;
      if (el.type === 'number') { el.select(); return; }
      // A slider: back to where it was before the double click's presses, then a box to type in.
      if (beforePress && beforePress.el === el && beforePress.value !== el.value) setNumber(el, Number(beforePress.value), 'always');
      beforePress = null;
      e.preventDefault();
      typeInto(el);
    }, true);
    doc.addEventListener('contextmenu', function (e) {
      var el = target(e);
      if (!el) return;
      e.preventDefault();
      e.stopPropagation();
      openItemMenu(el, {
        edit: false, label: ui.t('value.reset'), at: { x: e.clientX, y: e.clientY },
        own: [{ key: 'value.reset', run: normalOf(el) !== null ? function () { backToNormal(el); } : null }]
      });
    }, true);
  }

  // ---- hearing what you do (1.9): an item placed or changed is heard at once, unless the
  // Settings switch is off. Playing the keys yourself is not this: it always sounds.
  function hearing() { return !storeRef || storeRef.state.hearAsYouGo !== false; }

  // ---- a MIDI keyboard (EDT-007): the one place the app asks the browser for MIDI. The setting
  // "Use a MIDI keyboard" (store `useMidi`) is off at first, and while it is off nothing here touches
  // navigator.requestMIDIAccess, so no screen asks for permission by opening (QAL-001). The browser is
  // asked once for a page; the keys, Record and the small keyboard of My sounds share the answer.
  var midiAccess = typeof WeakMap === 'function' ? new WeakMap() : null;
  function midiOn(store) { return !!store && !!store.state && store.state.useMidi === true; }
  function midiAsked(win) {
    var nav = win && win.navigator;
    if (!nav || typeof nav.requestMIDIAccess !== 'function' || !midiAccess) return null;
    var kept = midiAccess.get(win);
    if (!kept) {
      kept = Promise.resolve(nav.requestMIDIAccess());
      midiAccess.set(win, kept);
      // A refusal is not kept: the setting turned on again asks again.
      kept.then(null, function () { midiAccess.delete(win); });
    }
    return kept;
  }
  // Turning the setting on asks once, at once, so the browser's question comes from the user's own choice.
  function askMidi(store, win) {
    var p = midiOn(store) ? midiAsked(win) : null;
    if (p) p.then(null, function () { /* no MIDI keyboard to use */ });
  }
  // Listens to every connected MIDI input and gives `onMessage(data)` each message. Returns the function
  // that lets go; it does nothing at all while the setting is off.
  function startMidi(store, win, onMessage) {
    var live = { stopped: false, inputs: [] };
    function stop() {
      live.stopped = true;
      live.inputs.forEach(function (input) { input.onmidimessage = null; });
      live.inputs = [];
    }
    var asked = midiOn(store) ? midiAsked(win) : null;
    if (!asked) return stop;
    asked.then(function (access) {
      if (live.stopped) return;
      access.inputs.forEach(function (input) {
        live.inputs.push(input);
        input.onmidimessage = function (e) { onMessage(e.data || []); };
      });
    }, function () { /* no MIDI keyboard to use */ });
    return stop;
  }

  // ---- one input path for notes (UIX-042, EDT-007, NFR-011)
  // The computer keys, the on-screen keys and a MIDI keyboard all ask here what a note does. A screen is named by
  // its kind: 'tracker', 'roll', 'notation' and the like have a cursor to write at and follow the Keys choice;
  // 'studio', 'sounds' and 'mysounds' have nowhere to write and only play the key, whatever the choice; 'chords'
  // plays or captures its keys as it always has. Only the screen with the focus takes a key.
  var PLAY_ONLY = ['studio', 'sounds', 'mysounds', 'chords'];
  // -> 'record' (Simple's recording takes the note), 'write' (written at the cursor, then on by Step), 'sound'
  // (only heard) or 'none' (a recording still counting in takes no note).
  function noteDoes(state, screen) {
    if (PLAY_ONLY.indexOf(screen) !== -1) return 'sound';
    if (state.recording === 'on') return 'record';
    if (state.recording !== null && state.recording !== undefined) return 'none';
    return state.keys === 'write' ? 'write' : 'sound';
  }
  // The note a key press plays at this octave, or null, by the one key-to-note map (tracker-basics.js keyToNote).
  // o.shift false: Shift does not take it an octave up; o.plain false: the key as it comes, not read by its place
  // (the Chords stage and Instrument Studio read it so).
  function noteOfKey(e, octave, o) {
    var tr = ui.tracker;
    if (!tr || !tr.keyToNote || !e) return null;
    var k = (!o || o.plain !== false) && tr.plainKey ? tr.plainKey(e.key, e.code) : String(e.key);
    return k.length === 1 ? tr.keyToNote(k, octave, (!o || o.shift !== false) && !!e.shiftKey) : null;
  }
  // The screens that take a note that comes with no focus of its own (a MIDI keyboard), and Simple's recorder.
  // taker: { screen, element, on(note, does), claims() } claims: true while it takes every note (My sounds'
  // small keyboard while open). -> the function that lets go.
  var noteTakers = [];
  var lastTaker = null;
  var recordTaker = null;
  function takeNotes(taker) {
    noteTakers.push(taker);
    if (taker.element && taker.element.addEventListener) taker.element.addEventListener('focusin', function () { lastTaker = taker; });
    return function () {
      var at = noteTakers.indexOf(taker);
      if (at !== -1) noteTakers.splice(at, 1);
      if (lastTaker === taker) lastTaker = null;
    };
  }
  // recorder: { on(note), off(note) }
  function takeRecording(recorder) { recordTaker = recorder; }
  function onPage(el) { return !!(el && el.isConnected && el.getClientRects && el.getClientRects().length); }
  // Which screen takes it: one that claims every note, else the one holding the keyboard focus, else the one that
  // held it last while it is still shown, else the first one shown.
  function noteTaker(doc) {
    var shown = noteTakers.filter(function (x) { return onPage(x.element); });
    var claim = shown.filter(function (x) { return x.claims && x.claims(); })[0];
    if (claim) return claim;
    var at = doc && doc.activeElement;
    var focused = shown.filter(function (x) { return at && x.element.contains(at); })[0];
    if (focused) return focused;
    if (lastTaker && shown.indexOf(lastTaker) !== -1) return lastTaker;
    return shown[0] || null;
  }
  // The kind of screen a note goes to now (noteTaker's), or null where no screen takes notes.
  function noteScreen(doc) {
    var taker = noteTaker(doc);
    return taker ? taker.screen : null;
  }
  // A note-on with no focus of its own. -> what it did (noteDoes's answer).
  function noteOn(store, note, doc) {
    var taker = noteTaker(doc);
    var does = noteDoes(store.state, taker ? taker.screen : null);
    if (does === 'record') { if (recordTaker) recordTaker.on(note); return does; }
    if (does === 'none' || !taker) return 'none';
    taker.on(note, does);
    return does;
  }
  // A note-off: only a recording keeps how long a note was held.
  function noteOff(store, note) { if (recordTaker && recordTaker.off) recordTaker.off(note); }
  // The one MIDI listener of the app, while "Use a MIDI keyboard" is on (nothing is asked while it is off):
  // every note-on and note-off goes through the one path.
  function listenMidi(store, win) {
    var stop = null;
    function keep() {
      if (midiOn(store) && !stop) {
        stop = startMidi(store, win, function (d) {
          var kind = d[0] & 0xf0;
          if (kind === 0x90 && d[2] > 0) noteOn(store, d[1], win.document);
          else if (kind === 0x80 || kind === 0x90) noteOff(store, d[1]);
        });
      } else if (!midiOn(store) && stop) {
        stop();
        stop = null;
      }
    }
    keep();
    store.subscribe(function (state, changed) { if (!changed || changed.indexOf('useMidi') !== -1) keep(); });
  }

  // ---- the grid (1.12): Snap, shared by every view (the store's `snap`): Step, Beat, Bar, Off.
  // Off moves by the finest place the view has (a step), as Alt held does.
  var SNAPS = ['step', 'beat', 'bar', 'off'];
  function snapSize(song, snap) {
    if (snap === 'beat') return song.rowsPerBeat || 4;
    if (snap === 'bar') return App.core.small.stepsPerBar(song);
    return 1;
  }
  // The Snap choice for a view's tool row, one labelled choice box (narrow enough for a full tool
  // row); o: { cls }.
  function snapTools(doc, store, o) {
    useStore(store);
    var h = ui.h, t = ui.t;
    var box = h(doc, 'select', { class: 'ia-snap-choice', 'aria-label': t('snap.label'), 'data-help': 'simple.snap',
      on: { change: function () { store.set({ snap: box.value }); } } },
    SNAPS.map(function (k) { return h(doc, 'option', { value: k, text: t('snap.' + k) }); }));
    var group = h(doc, 'label', { class: 'ia-snap' + (o && o.cls ? ' ' + o.cls : ''), 'data-ia-snap': '' }, [
      h(doc, 'span', { class: 'snap-label', text: t('snap.label') }), box
    ]);
    function mark(state) { box.value = SNAPS.indexOf(state.snap) === -1 ? 'step' : state.snap; }
    mark(store.state);
    store.subscribe(function (state, changed) { if (changed.indexOf('snap') !== -1) mark(state); });
    return group;
  }

  // The store, for the Choose switch (touch: every tap adds).
  function useStore(store) {
    if (storeRef === store) return;
    storeRef = store;
    // A row played changes no choice: the zoom buttons are not looked at again on every row (NFR-011). Follow moving
    // the place (position) can show another block, so that is looked at.
    if (store.subscribe) store.subscribe(function (state, changed) {
      if (!zoomButtonSets.length) return;
      if (ui.playTick && ui.playTick(changed) && changed.indexOf('position') === -1) return;
      refreshSoon();
    });
  }
  function chooseOn() { return !!(storeRef && storeRef.state.chooseAdds); }

  // The Choose switch for a view's tool row (section 3; help text BM
  // tool.choose). Shown on touch screens only.
  function chooseSwitch(doc, store) {
    useStore(store);
    var b = ui.h(doc, 'button', {
      class: 'button ia-choose', type: 'button', 'aria-pressed': String(!!store.state.chooseAdds), 'data-help': 'tool.choose', text: ui.t('tool.choose'),
      on: { click: function () { store.set({ chooseAdds: !store.state.chooseAdds }); } }
    });
    store.subscribe(function (state, changed) { if (changed.indexOf('chooseAdds') !== -1) b.setAttribute('aria-pressed', String(!!state.chooseAdds)); });
    return b;
  }

  // ---- the item's own menu (1.5, section 2)

  // The play controls, for the menus' Play rows (the frame hands them over).
  var transportRef = null;
  function useTransport(tr) { transportRef = tr; }
  // Plays the song from a place: the cursor goes there first (Shift+Space's command).
  function playFrom(position, row) {
    if (storeRef && (position !== undefined || row !== undefined)) {
      var patch = {};
      if (position !== undefined && position !== null) patch.position = position;
      if (row !== undefined && row !== null) patch.row = row;
      storeRef.set(patch);
    }
    if (transportRef && transportRef.playFromCursor) transportRef.playFromCursor();
  }

  // ---- where the song plays from (1.6)

  // A click on the ruler, or on a row number in the tracker: the place goes there; if the song is
  // playing it carries on from there.
  function setPlace(position, row) {
    if (!storeRef) return;
    var s = storeRef.state;
    var patch = { anchor: null };
    if (position !== undefined && position !== null) patch.position = position;
    if (row !== undefined && row !== null) patch.row = row;
    storeRef.set(patch);
    if (s.playing && transportRef && transportRef.playFromCursor) transportRef.playFromCursor();
  }
  // Plays only a span, round and round until Stop ("Play this", "Play the choice").
  // span: { fromPosition, fromRow, toPosition, toRow }.
  function playSpan(span) {
    if (!span || !transportRef || !transportRef.playRange) return false;
    transportRef.playRange(span);
    return true;
  }
  // The span of a view's chosen items, or null when nothing is chosen.
  function choiceSpan(name) {
    var v = views[name];
    return v && v.span ? v.span() : null;
  }
  // The Play rows of an item's menu (section 2's order: the item's own, then Play): Play this
  // (o.this: its span), Play the choice (when the view has a choice that can play), Play from here
  // (o.here: { position, row }).
  function playRows(o) {
    var out = [];
    if (o.this) out.push({ key: 'play.this', help: 'play.this', run: function () { playSpan(o.this); } });
    if (o.view && views[o.view] && views[o.view].span) {
      var span = choiceSpan(o.view);
      out.push({ key: 'play.choice', run: span ? function () { playSpan(span); } : null });
    }
    if (o.here) out.push({ key: 'play.from-here', run: function () { playFrom(o.here.position, o.here.row); } });
    return out;
  }

  // ---- zoom and moving the view (1.7)

  // A view with a time axis hands over its zoom: o: {
  //   scroller: the element that scrolls, axis: 'x' (time runs sideways) or 'y',
  //   get() -> its zoom, set(z): draws at that zoom at once, min, max (zooms; 1 is as it opens),
  //   lead() -> px at the start of the scroller that do not scale (the piano keys), default 0,
  //   across(f): taller or shorter rows, where the view has rows of pitch,
  //   whole(): the whole song in view, where the view shows one block (Fit pressed again),
  //   fitZoom() -> the zoom that shows the whole block, where the view knows it,
  //   ownPinch: true where the view runs its own pinch (the Simple roll),
  //   anchor(pt) -> what is under a client point, restore(it, pt): scrolls it back under the point,
  //     where the view's lines wrap and a zoom moves things across them (a score) }
  var zooms = {};
  var STEP = 1.25;   // one zoom step: a quarter more or less [A: the steps of a zoom button pair]
  function zoomOf(name) { return zooms[name] || null; }
  function clamp(z, o) { return Math.max(o.min || 0.25, Math.min(o.max || 8, z)); }
  function along(o) {
    var s = o.scroller;
    return o.axis === 'y' ? { pos: s.scrollTop, size: s.scrollHeight, client: s.clientHeight, start: s.getBoundingClientRect().top }
      : { pos: s.scrollLeft, size: s.scrollWidth, client: s.clientWidth, start: s.getBoundingClientRect().left };
  }
  function scrollTo(o, px) { if (o.axis === 'y') o.scroller.scrollTop = Math.max(0, px); else o.scroller.scrollLeft = Math.max(0, px); }
  function handMoved() { if (storeRef && ui.pauseFollow) ui.pauseFollow(storeRef); }
  // Zooms a view by f, keeping the place at client coordinate `at` along its time axis still
  // (null: the middle of the view).
  // pt: the pointer's client point, where the view keeps its own place (o.anchor, o.restore).
  function zoomBy(name, f, at, pt) {
    var o = zooms[name];
    if (!o) return false;
    var before = along(o), lead = o.lead ? o.lead() : 0;
    var off = (at === null || at === undefined ? before.start + before.client / 2 : at) - before.start;
    var content = before.pos + off - lead;
    var z0 = o.get(), z1 = clamp(z0 * f, o);
    if (Math.abs(z1 - z0) < 1e-6) return false;
    // A view whose lines wrap (a score) keeps the place under the pointer by its own reckoning.
    var r = o.anchor ? o.scroller.getBoundingClientRect() : null;
    var p = r ? (pt || { x: o.axis === 'y' ? r.left + r.width / 2 : before.start + off, y: o.axis === 'y' ? before.start + off : r.top + r.height / 2 }) : null;
    var keep = p ? o.anchor(p) : null;
    o.set(z1);
    o.fitted = null;
    if (keep && o.restore) { o.restore(keep, p); handMoved(); return true; }
    var after = along(o);
    var ratio = (after.size - lead) / Math.max(1, before.size - lead);
    scrollTo(o, content * ratio + lead - off);
    handMoved();
    return true;
  }
  // Fits the whole of what the view shows (a block); pressed again, the whole song where the view
  // has a way to show it.
  function fit(name) {
    var o = zooms[name];
    if (!o) return false;
    if (o.fitted === 'block' && o.whole) { o.whole(); o.fitted = 'song'; return true; }
    var lead = o.lead ? o.lead() : 0;
    if (o.fitZoom) o.set(clamp(o.fitZoom(), o));
    for (var i = 0; i < 3 && !o.fitZoom; i++) {
      var a = along(o);
      var z = clamp(o.get() * (a.client - lead) / Math.max(1, a.size - lead), o);
      if (Math.abs(z - o.get()) < 1e-3) break;
      o.set(z);
    }
    scrollTo(o, 0);
    o.fitted = 'block';
    handMoved();
    return true;
  }
  // The chosen items' reach along the time axis, in px from the start of the scrolled content.
  function chosenReach(name, o) {
    var v = views[name];
    var p = v && v.probe ? v.probe() : null;
    if (!p || !p.chosen || !p.chosen.length) return null;
    var a = along(o), lo = Infinity, hi = -Infinity;
    Array.prototype.forEach.call(v.root.querySelectorAll('[data-ia-item]'), function (el) {
      if (p.chosen.indexOf(el.getAttribute('data-ia-item')) === -1) return;
      var b = el.getBoundingClientRect();
      if (!b.width && !b.height) return;
      var s = o.axis === 'y' ? b.top : b.left, e = o.axis === 'y' ? b.bottom : b.right;
      lo = Math.min(lo, s - a.start + a.pos); hi = Math.max(hi, e - a.start + a.pos);
    });
    return lo < hi ? { from: lo, to: hi } : null;
  }
  function canFitChoice(name) { var o = zooms[name]; return !!(o && chosenReach(name, o)); }
  // The view with a zoom that the View menu's Fit and Zoom to the choice act on: the one the keys
  // go to (holding the keyboard, else last pressed in), else the first view with a zoom on screen.
  function viewInUse(doc) {
    var d = doc || installed;
    if (!d) return null;
    var n = active(d);
    if (n && zooms[n] && views[n] && shown(views[n].root)) return n;
    var found = null;
    order.forEach(function (m) { if (!found && zooms[m] && views[m] && views[m].root && shown(views[m].root)) found = m; });
    return found;
  }
  // Fits the chosen items in the view.
  function fitChoice(name) {
    var o = zooms[name];
    if (!o) return false;
    var lead = o.lead ? o.lead() : 0;
    for (var i = 0; i < 3; i++) {
      var r = chosenReach(name, o);
      if (!r) return false;
      var a = along(o);
      var z = clamp(o.get() * (a.client - lead) * 0.9 / Math.max(1, r.to - r.from), o);
      if (Math.abs(z - o.get()) < 1e-3) break;
      o.set(z);
    }
    var done = chosenReach(name, o);
    if (done) {
      var room = along(o).client - lead;
      scrollTo(o, done.from - lead - Math.max(0, (room - (done.to - done.from)) / 2));
    }
    o.fitted = null;
    handMoved();
    return true;
  }

  // The tool row's zoom buttons (1.7: "Zoom has a button pair and a Fit button in every view's
  // tool row"): Zoom out, Zoom in, Fit, Zoom to the choice. Zoom to the choice is shown off while
  // nothing is chosen.
  var zoomButtonSets = [];
  function zoomTools(doc, name, o) {
    var h = ui.h, opt = o || {};
    // Each button's key for its card (1.13): Fit is Ctrl+0; the pair is Ctrl and the wheel.
    var KEYS = { 'view.fit': 'menu.key.view.fit', 'view.zoom-in': 'hint.zoom', 'view.zoom-out': 'hint.zoom' };
    function btn(cls, key, help, run, label) {
      var keys = keyTextOf(KEYS[key]);
      return h(doc, 'button', {
        class: 'button ia-zoom ' + cls, type: 'button', 'data-help': help, 'aria-label': ui.t(key), title: ui.t(key),
        'data-keys': keys, 'aria-keyshortcuts': key === 'view.fit' && keys ? ariaKeys(keys) : null,
        on: { click: function () { run(); refreshZoomTools(); } }
      }, [h(doc, 'span', { text: label === undefined ? ui.t(key) : label })]);
    }
    var choice = btn('ia-zoom-choice', 'view.zoom-choice', 'view.zoom-choice', function () { fitChoice(name); });
    var group = h(doc, 'div', { class: 'ia-zoom-tools' + (opt.cls ? ' ' + opt.cls : ''), role: 'group', 'aria-label': ui.t('view.zoom-in'), 'data-ia-zoom': name }, [
      btn('ia-zoom-out', 'view.zoom-out', 'view.zoom-out', function () { zoomBy(name, 1 / STEP, null); }, '−'),
      btn('ia-zoom-in', 'view.zoom-in', 'view.zoom-in', function () { zoomBy(name, STEP, null); }, '+'),
      btn('ia-fit', 'view.fit', 'view.fit', function () { fit(name); }),
      choice
    ]);
    zoomButtonSets.push({ name: name, el: group, choice: choice, fit: group.querySelector('.ia-fit') });
    choice.disabled = !canFitChoice(name);
    markAgain(group.querySelector('.ia-fit'), name);
    return group;
  }
  // Fit pressed again shows the whole song only where the view has a way to (o.whole): elsewhere its
  // hover help greys that sentence (7 December 2026: no control that does nothing).
  function markAgain(btn, name) {
    if (!btn) return;
    var o = zooms[name];
    btn.setAttribute('data-again', o && o.whole ? 'song' : 'none');
  }
  function refreshZoomTools() {
    zoomButtonSets.forEach(function (z) {
      markAgain(z.fit, z.name);
      // A row short of room folds the zoom group into its More (layout.md 3; fold-row.js): the group is then not on
      // the screen, but its view is, and Zoom to the choice must still come on with a choice, to be listed in More.
      var view = views[z.name];
      if (!shown(z.el) && !(view && shown(view.root))) return;
      // A view part way through redrawing after a change says nothing yet: looked at again next time.
      try { z.choice.disabled = !canFitChoice(z.name); } catch { /* next time */ }
    });
  }
  // After the views have drawn the change (they redraw from the same store change).
  var soon = false;
  function refreshSoon() {
    if (soon || !installed || !installed.defaultView) return;
    soon = true;
    installed.defaultView.setTimeout(function () { soon = false; refreshZoomTools(); }, 0);
  }

  // Ctrl+wheel zooms along the time axis at the pointer, Ctrl+Shift+wheel across, Shift+wheel
  // scrolls the other axis, a middle-button drag moves the view, two fingers move it and a pinch
  // zooms (1.7, section 3).
  function attachZoom(name, o) {
    var prev = zooms[name];
    // The same scroller handed over again (a view drawn again): its listeners keep the one handle, brought up to date.
    if (prev && prev.scroller === o.scroller) { Object.keys(o).forEach(function (k) { prev[k] = o[k]; }); return prev; }
    zooms[name] = o;
    var el = o.scroller;
    var doc = el.ownerDocument;
    el.setAttribute('data-ia-zoomable', name);
    // One scroller may serve two names (the grid's Standard and Classic layouts): only the name it
    // carries now acts.
    function mine() { return zooms[name] === o && el.getAttribute('data-ia-zoomable') === name; }
    el.addEventListener('wheel', function (e) {
      if (!mine()) return;
      var d = e.deltaY || e.deltaX;
      if (!d) return;
      if ((e.ctrlKey || e.metaKey) && e.shiftKey) {
        e.preventDefault();
        if (o.across) { o.across(d < 0 ? STEP : 1 / STEP); handMoved(); }
        return;
      }
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        zoomBy(name, d < 0 ? STEP : 1 / STEP, o.axis === 'y' ? e.clientY : e.clientX, { x: e.clientX, y: e.clientY });
        return;
      }
      if (e.shiftKey) {
        // The other axis from the wheel's own: sideways where the wheel scrolls up and down.
        e.preventDefault();
        if (o.wheel === 'x') el.scrollTop += d; else el.scrollLeft += d;
        handMoved();
        return;
      }
      if (o.wheel === 'x' && Math.abs(e.deltaY) > Math.abs(e.deltaX) && el.scrollWidth > el.clientWidth) {
        e.preventDefault();
        el.scrollLeft += e.deltaY;
        handMoved();
      }
    }, { passive: false });
    // The middle button drags the view (and the browser's autoscroll never starts).
    var pan = null;
    el.addEventListener('mousedown', function (e) { if (e.button === 1) e.preventDefault(); });
    el.addEventListener('pointerdown', function (e) {
      if (e.button !== 1 || e.pointerType !== 'mouse' || !mine()) return;
      e.preventDefault();
      e.stopPropagation();
      pan = { id: e.pointerId, x: e.clientX, y: e.clientY, left: el.scrollLeft, top: el.scrollTop };
      try { el.setPointerCapture(e.pointerId); } catch { /* a synthetic press */ }
      setPointer('pan');
    }, true);
    el.addEventListener('pointermove', function (e) {
      if (!pan || e.pointerId !== pan.id) return;
      e.stopPropagation();
      el.scrollLeft = pan.left - (e.clientX - pan.x);
      el.scrollTop = pan.top - (e.clientY - pan.y);
      handMoved();
    }, true);
    function endPan(e) { if (pan && e.pointerId === pan.id) { pan = null; setPointer(null); e.stopPropagation(); } }
    el.addEventListener('pointerup', endPan, true);
    el.addEventListener('pointercancel', endPan, true);
    el.addEventListener('auxclick', function (e) { if (e.button === 1) e.preventDefault(); });
    // Two fingers move the view and a pinch zooms it: the page's one pinch (installPinch).
    if (doc) install(doc);
    return o;
  }

  // The Edit menu's five commands, in the menu's order, with their words.
  // A key as the aria-keyshortcuts attribute says it: the shared menu part's one rule.
  function ariaKeys(text) { return ui.menuPart.ariaKeys(text); }
  // The Edit rows every item menu shares, with their words and keys: the shared menu part's, which
  // the command table (menu-model.js) takes for the same commands.
  function editRows() { return ui.menuPart.ITEM_ROWS; }
  // The key of an item menu's own row, where its command has one (1.13: every menu item shows its key).
  var OWN_KEYS = {
    'edit.insert-row': 'menu.key.pattern.insert-row', 'edit.delete-row': 'menu.key.pattern.delete-row',
    'edit.interpolate': 'menu.key.edit.interpolate', 'edit.select-all': 'menu.key.edit.select-all'
  };
  // The key text of a row, or null: its own, else its command's (1.13).
  function keyTextOf(id) { return id && ui.hasString && ui.hasString(id) ? ui.t(id) : null; }
  function canRun(v, rule) {
    if (!v) return false;
    // Another window's copy may be on the system clipboard, so Paste is on wherever the browser lets a page read it.
    if (rule === 'paste') { var sc = systemClip(); return !!v.paste && (!!clip || !!(sc && sc.readText)); }
    var has = rule === 'cut' ? (v.copy && v.remove) : (rule === 'remove' ? v.remove : v[rule]);
    if (!has) return false;
    // A view may say a rule cannot run on its choice now (the last instrument's Remove).
    if (v.can && v.can(rule) === false) return false;
    var p = v.probe ? v.probe() : null;
    return !p || !p.chosen || p.chosen.length > 0;
  }

  // The view the Edit menu acts on: the one holding the keyboard, else the one last pressed in while it
  // is still on screen, else the first view on screen that can copy or choose (menus.md, Edit).
  // prefer: a view to take before the scan, where the page has one it favours (the Pro grid).
  function editView(doc, prefer) {
    var d = doc || installed;
    if (!d) return null;
    var n = active(d);
    if (n) return n;
    if (prefer && views[prefer] && views[prefer].root && shown(views[prefer].root)) return prefer;
    var list = onScreen(d);
    for (var i = 0; i < list.length; i++) { var v = views[list[i]]; if (v && (v.copy || v.selectAll || v.paste)) return list[i]; }
    return null;
  }
  // What an Edit menu row does on a view, or null where the view cannot do it now. rule: cut, copy,
  // paste, duplicate, remove (the Clear row) or selectAll.
  function editRun(rule, name) {
    var n = name || editView();
    var v = n ? views[n] : null;
    if (!v) return null;
    if (rule === 'selectAll') return typeof v.selectAll === 'function' ? function () { command(rule, n); } : null;
    return canRun(v, rule) ? function () { menuCommand(rule, n); } : null;
  }

  // The notes chosen in a view higher or lower: by steps of unit 'note' or 'octave'. -> a function, or null
  // where the view cannot do it now (the Edit menu's "On the chosen notes" rows, other views than the grid).
  function editPitch(by, unit, name) {
    var n = name || editView();
    var v = n ? views[n] : null;
    if (!v || !canRun(v, 'pitch')) return null;
    return function () { v.pitch(by, unit); };
  }

  var openNow = null;
  function closeMenu() { if (openNow && openNow.isOpen()) openNow.close(false); openNow = null; }
  function menuOpen() { return !!(openNow && openNow.isOpen()); }

  // Opens an item's menu, built in section 2's order: the item's own
  // actions, then Play, then Cut, Copy, Paste, Duplicate, Delete (the Edit
  // menu's commands, run through command()), then "What is this?".
  // anchor: the item's element. o: {
  //   view: the view's name with this layer (its Edit rows), or edit: false,
  //   label: the menu's name, at: { x, y } where it was pressed,
  //   own: rows, play: rows (a row: { key, run (null: shown off), help, cls }
  //        or { heading: key } for the name over a set of choices),
  //   editWords: { rule: key } where the view's words for an Edit command differ (Simple's),
  //   help: the element whose card "What is this?" opens (default: anchor),
  //   words: 'simple' or 'pro' (default: the view on screen) }
  function openItemMenu(anchor, o) {
    if (!ui.popover || !anchor) return null;
    closeMenu();
    var doc = anchor.ownerDocument;
    var h = ui.h;
    var v = o.view ? views[o.view] : null;
    var words = o.words;
    var helpEl = o.help || (anchor.closest ? anchor.closest('[data-help]') : null) || anchor;
    var helpKey = helpEl && helpEl.getAttribute ? helpEl.getAttribute('data-help') : null;
    var part = ui.menuPart;
    // One row, drawn by the shared menu part. checked (true or false): one of a set of choices, the
    // one in force ticked (a slot kept for the tick).
    function row(r, group, close) {
      if (r.heading) return part.heading(doc, ui.t(r.heading, null, words), { 'data-ia-row': group });
      var run = r.run;
      var keyText = keyTextOf(r.keys || OWN_KEYS[r.key]);
      var radio = r.checked !== undefined;
      return part.row(doc, {
        kind: radio ? 'choice' : 'item', tick: radio ? 'tick' : null, on: !!r.checked, key: keyText,
        text: r.text || ui.t(r.key, r.values || null, words), help: r.help || helpKey || null, cls: ((radio ? 'menu-choice ' : '') + (r.cls || '')).trim(),
        attrs: { 'data-ia-row': group, 'data-ia-cmd': r.cmd || r.key, 'data-keys': keyText || undefined },
        run: run ? function () { close(false); run(); } : null
      });
    }
    var line = function () { return part.line(doc); };
    openNow = part.popup(anchor, {
      label: o.label || ui.t('menu.what', null, words), cls: 'menu-list ia-menu' + (o.columns === 2 ? ' ia-menu-two' : ''), at: o.at || null,
      build: function (close) {
        var out = [];
        var groups = [];
        if (o.own && o.own.length) groups.push(o.own.map(function (r) { return row(r, 'own', close); }));
        if (o.play && o.play.length) groups.push(o.play.map(function (r) { return row(r, 'play', close); }));
        if (o.edit !== false && (v || o.edit)) {
          var given = o.edit && typeof o.edit === 'object' ? o.edit : null;
          groups.push(editRows().map(function (e) {
            var run = null;
            if (given) run = given[e.rule] || null;
            else if (canRun(v, e.rule)) run = function () { menuCommand(e.rule, o.view); };
            return row({ key: (o.editWords && o.editWords[e.rule]) || e.word, keys: e.key, cmd: e.rule, run: run }, 'edit', close);
          }));
        }
        groups.push([row({ key: 'menu.what', cmd: 'what', run: helpEl && ui.showHelp ? function () { ui.showHelp(helpEl); } : null }, 'what', close)]);
        // columns: 2 (a phone): the item's own rows in one column, the rest in the other.
        if (o.columns === 2 && groups.length > 1) {
          var rest = [];
          groups.slice(1).forEach(function (g, i) { if (i) rest.push(line()); rest = rest.concat(g); });
          return [h(doc, 'div', { class: 'menu-col' }, groups[0]), h(doc, 'div', { class: 'menu-col' }, rest)];
        }
        groups.forEach(function (g, i) { if (i) out.push(line()); out = out.concat(g); });
        return out;
      },
      onClose: o.onClose
    });
    var first = openNow.el.querySelector('.menu-item:not(:disabled)');
    if (first) first.focus();
    return openNow;
  }

  // Opens one of the small boxes the item menus lead to (Make a sound from these, Save this sound as a
  // WAV: the soundTools group, loaded on first use). o: what the box needs (doc, store, view, ...).
  function soundTool(which, o) {
    // The song features load first, as for the groups that make or play songs (App.files.withFeatures).
    return App.load('features').then(function () { return App.load('soundTools'); }).then(function () {
      var open = ui.soundTools && ui.soundTools[which];
      if (open) open(Object.assign({ host: ui.soundToolsHost }, o));
    }, function (e) { if (o && o.store) o.store.set({ notice: e && e.message ? e.message : String(e) }); });
  }

  // ---- the pointer hint (1.13): the status line says what a click, a drag and a right click will
  // do to the thing under the mouse (help text BM hint.*). The frame hands over the line.
  var hintLine = null;
  function useHintLine(fn) { hintLine = fn; }
  // The hint ids for the element under the mouse, or null where it is no view's.
  function hintFor(el, x, y) {
    if (!el || !el.closest) return null;
    if (session && !session.ended) return ['hint.free', 'hint.cancel'];
    var name = null;
    order.forEach(function (n) { var v = views[n]; if (!name && v.root && v.root.contains(el)) name = n; });
    var place = el.closest('[data-help-tip]');
    if (place && ui.hasString && ui.hasString('hint.place') && place.getAttribute('data-help-tip') === ui.t('hint.place')) {
      return name && zooms[name] ? ['hint.place', 'hint.zoom'] : ['hint.place'];
    }
    if (!name) return null;
    var v = views[name], c = caps(name);
    var out = [];
    var item = el.closest('[data-ia-item]');
    // An item under a layer that takes the pointer (the score's notes): what is under the pointer.
    if (!item && x !== undefined && el.ownerDocument.elementsFromPoint) {
      el.ownerDocument.elementsFromPoint(x, y).some(function (u) { item = u.closest ? u.closest('[data-ia-item]') : null; return !!item; });
    }
    // A view that names its own hint for an item (the sound effects list) says that instead.
    if (item && v.root.contains(item) && v.itemHint) return v.itemHint.slice();
    if (item && v.root.contains(item)) {
      if (c.indexOf('nudge') !== -1) out.push('hint.move');
      if (c.indexOf('nudge') !== -1 && c.indexOf('paste') !== -1) out.push('hint.copy');
      if (c.indexOf('length') !== -1 && v.axis === 'x') out.push('hint.resize');
    } else {
      if (v.drawsOnClick) out.push('hint.add');
      if (v.choose) out.push('hint.box');
      if (zooms[name]) out.push('hint.zoom');
    }
    if (c.indexOf('menu') !== -1) out.push('hint.menu');
    return out.length ? out : null;
  }
  function installHint(doc) {
    var shownNow = '';
    function say(ids) {
      var text = ids ? ids.filter(function (id) { return ui.hasString(id); }).map(function (id) { return ui.t(id); }).join(' · ') : '';
      if (text === shownNow) return;
      shownNow = text;
      if (hintLine) hintLine(text);
    }
    // Read once a frame at most, where the mouse is.
    var due = null;
    function look(e) {
      if (e.pointerType !== 'mouse') return;
      var w = doc.defaultView;
      var at = { el: e.target, x: e.clientX, y: e.clientY };
      if (due) { due.at = at; return; }
      due = { at: at };
      w.requestAnimationFrame(function () { var d = due; due = null; say(hintFor(d.at.el, d.at.x, d.at.y)); });
    }
    doc.addEventListener('pointermove', look, true);
    doc.addEventListener('pointerover', look, true);
    doc.addEventListener('pointerup', look, true);
    doc.addEventListener('pointerleave', function () { say(null); });
  }

  // The double click's time and distance, Windows' defaults [P: Microsoft's documented defaults,
  // GetDoubleClickTime 500 ms and SM_CXDOUBLECLK 4 px]; a finger has the touch allowance instead.
  var DOUBLE_MS = 500, DOUBLE_PX = 4;

  // Gives a surface its item menus and double click (1.5): a right click,
  // the Menu key or Shift+F10 open the item's menu; a touch long press does
  // too (help-open.js sends the right click for any surface marked
  // data-ia-menus); a double click runs the item's main action. The
  // browser's own menu never shows over the surface (a text box keeps it).
  // o: { view, itemAt(target, event) -> ctx or null (ctx.el: the item's
  //   element), menu(ctx, event) -> openItemMenu's options, main(ctx, event):
  //   the double click, current() -> the ctx the Menu key opens }
  function attachMenus(root, o) {
    root.setAttribute('data-ia-menus', o.view || '');
    function open(ctx, e) {
      var m = o.menu(ctx, e);
      if (!m) return;
      if (e && e.type === 'contextmenu' && (e.clientX || e.clientY)) m.at = m.at || { x: e.clientX, y: e.clientY };
      openItemMenu(ctx.el || root, m);
    }
    root.addEventListener('contextmenu', function (e) {
      var tg = e.target;
      if (tg && tg.tagName && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA' || tg.isContentEditable)) return;
      e.preventDefault();
      // A press that became a long press, or a right click during a press: the drag it began ends
      // here (the surface's lift then does nothing: help-open.js counts the press).
      if (session && !session.ended) session.end();
      // A touch long press arrives as a right click at the finger: what is there now.
      var at = (!e.isTrusted && e.clientX && root.ownerDocument.elementFromPoint) ? root.ownerDocument.elementFromPoint(e.clientX, e.clientY) : null;
      var ctx = o.itemAt(at && root.contains(at) ? at : tg, e);
      if (ctx) open(ctx, e);
    });
    if (o.main) {
      // The second press of this pair was already judged by the press below (whatever the item
      // answered): the browser's own double click of the same two presses is not judged again.
      // Held until the next press, not for a time: on a busy page the double click can come
      // late, and a time left over from an earlier pair must not stand for this one.
      var judged = false;
      root.addEventListener('dblclick', function (e) {
        if (e.defaultPrevented || judged) { judged = false; return; }
        var ctx = o.itemAt(e.target, e);
        if (ctx) { e.preventDefault(); o.main(ctx, e); }
      });
      // A surface that redraws its items under the pointer between the presses (the browser then
      // sends no double click): the second press near the first, soon enough, is the double click.
      if (o.pressDouble) {
        var lastPress = null;
        root.addEventListener('pointerdown', function (e) {
          judged = false;
          if (e.button !== 0 || e.ctrlKey || e.shiftKey || e.altKey || e.metaKey) { lastPress = null; return; }
          var now = Date.now();
          var near = e.pointerType === 'mouse' ? DOUBLE_PX : (ui.TOUCH_SLOP || 10);
          var was = lastPress;
          lastPress = { t: now, x: e.clientX, y: e.clientY };
          if (!was || now - was.t > DOUBLE_MS || Math.hypot(e.clientX - was.x, e.clientY - was.y) > near) return;
          lastPress = null;
          var ctx = o.itemAt(e.target, e);
          if (!ctx) return;
          judged = true;
          if (o.main(ctx, e)) { e.preventDefault(); e.stopImmediatePropagation(); }
        }, true);
        // A press that became a drag, or a press anywhere else in between, is no first click.
        root.addEventListener('pointermove', function (e) {
          if (lastPress && e.buttons && Math.hypot(e.clientX - lastPress.x, e.clientY - lastPress.y) > (e.pointerType === 'mouse' ? DOUBLE_PX : (ui.TOUCH_SLOP || 10))) lastPress = null;
        }, true);
        root.ownerDocument.addEventListener('pointerdown', function (e) { if (!root.contains(e.target)) lastPress = null; }, true);
      }
    }
    root.addEventListener('keydown', function (e) {
      if (!(e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey))) return;
      if (typing(e.target) && !(e.target.classList && e.target.classList.contains('tracker-catcher'))) return;
      var ctx = o.current ? o.current() : o.itemAt(e.target, e);
      if (!ctx) return;
      e.preventDefault();
      e.stopPropagation();
      open(ctx, null);
    });
  }

  ui.interact = {
    how: how, pick: pick, boxPick: boxPick, keyRule: keyRule, typing: typing, interpolate: interpolate,
    put: put, latest: latest, clearClipboard: clear, toText: toText, fromText: fromText,
    notesOfBlock: notesOfBlock, blockOfNotes: blockOfNotes, notesOf: notesOf,
    register: register, menuCommand: menuCommand, clipFromText: clipFromText, editView: editView, editRun: editRun, editPitch: editPitch, view: view, names: names, command: command, caps: caps, CAPS: CAPS, onScreen: onScreen, ariaKeys: ariaKeys,
    useHintLine: useHintLine, hintFor: hintFor,
    beginDrag: beginDrag, dragging: dragging, install: install, useStore: useStore, chooseOn: chooseOn, chooseSwitch: chooseSwitch,
    useTransport: useTransport, playFrom: playFrom,
    setNumber: setNumber, normalOf: normalOf, hearing: hearing, startMidi: startMidi, askMidi: askMidi, listenMidi: listenMidi,
    noteDoes: noteDoes, noteScreen: noteScreen, noteOfKey: noteOfKey, takeNotes: takeNotes, takeRecording: takeRecording, noteOn: noteOn, noteOff: noteOff, snapSize: snapSize, snapTools: snapTools, SNAPS: SNAPS,
    setPlace: setPlace, playSpan: playSpan, choiceSpan: choiceSpan, playRows: playRows,
    attachZoom: attachZoom, viewInUse: viewInUse, canFitChoice: canFitChoice, zoomTools: zoomTools, zoomBy: zoomBy, fit: fit, fitChoice: fitChoice, zoomOf: zoomOf, refreshZoomTools: refreshZoomTools, soundTool: soundTool, openItemMenu: openItemMenu, attachMenus: attachMenus, closeMenu: closeMenu, menuOpen: menuOpen,
    // The rule-by-view probe the browser tests read (tests/e2e/interaction-rules-responsive.spec.js).
    probe: function (name) { var v = views[name]; return v && v.probe ? v.probe() : null; }
  };
})();
