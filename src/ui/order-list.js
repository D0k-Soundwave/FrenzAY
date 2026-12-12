// SPDX-License-Identifier: GPL-3.0-or-later
// The Pro order list's choosing, moving and clipboard (docs/design/
// interaction.md 1.1 to 1.4): each position is an item. A click chooses it
// (and shows its pattern, as before), Shift+click a run, Ctrl+click adds or
// takes out, a drag on the list's empty space draws a box; a drag of a
// chosen position moves every chosen one together (Ctrl copies, Esc
// cancels, one undo step); Ctrl+C, X, V, Ctrl+Shift+D and Delete; the
// arrows along the list nudge. The workings are the song model's
// (song-model.js, positions); the frame draws the list (frame.js).
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  // list: the order list's element (its children are the positions, drawn by
  // the frame). -> { show(): marks the chosen positions again after a redraw,
  // chosen(): the chosen positions, choose(list), menuView: the view's name }
  // opts (Arrange's boxes, lanes.js): { view: its name, item: the items' selector, posOf(el): the
  // position an item shows (several items may show one position), box: false where the view has
  // no empty space to draw a box on }
  function attach(list, store, doc, opts) {
    var o = opts || {};
    var VIEW = o.view || 'order-list';
    var SEL = o.item || '.order-item';
    var ia = ui.interact;
    var sm = function () { return ui.songModel; };
    var chosen = [];
    var anchor = null;
    var copiedFrom = null;        // { song, serial }: positions copied here, pasted as the same patterns
    var DRAG_PX = 4;              // [P: Windows' drag distance SM_CXDRAG, 4 px]; a finger has the touch allowance

    function items() { return Array.prototype.slice.call(list.querySelectorAll(SEL)); }
    function count() { return store.state.song.positions.length; }
    function indexOf(el) { return o.posOf ? o.posOf(el) : items().indexOf(el); }
    function setChosen(next, keepAnchor) {
      var n = count();
      chosen = next.filter(function (i, k) { return i >= 0 && i < n && next.indexOf(i) === k; }).sort(function (a, b) { return a - b; });
      if (!keepAnchor) anchor = chosen.length ? chosen[chosen.length - 1] : null;
      show();
    }
    function show() {
      var n = count();
      chosen = chosen.filter(function (i) { return i < n; });
      items().forEach(function (el) {
        var i = indexOf(el);
        el.setAttribute('data-ia-item', 'p' + i);
        var on = chosen.indexOf(i) !== -1;
        el.classList.toggle('ia-chosen', on);
        if (on) el.setAttribute('aria-selected', 'true'); else el.removeAttribute('aria-selected');
      });
    }
    // A new song: nothing chosen.
    var songNow = store.state.song;
    store.subscribe(function (state, changed) {
      if (changed.indexOf('song') !== -1 && state.song !== songNow && !editing) { songNow = state.song; chosen = []; anchor = null; }
    });

    var editing = false;
    // One undo step: `change(song)` returns the positions to choose after, or null for no change.
    function edit(change) {
      var after = null;
      editing = true;
      try {
        store.edit(function (song) { after = change(song); return !!after; }, null);
      } finally { editing = false; }
      songNow = store.state.song;
      if (!after) return false;
      setChosen(after === true ? [] : after);
      return true;
    }

    // ---- choosing (1.1)
    var press = null;      // { i, x, y, wasChosen, mods }
    var drag = null;       // { session, to }
    var box = null;        // { x0, y0, add, before }
    var boxEl = ui.h(doc, 'div', { class: 'ia-box', 'aria-hidden': 'true' });

    list.addEventListener('pointerdown', function (e) {
      if (e.button !== 0) return;
      var el = e.target.closest ? e.target.closest(SEL) : null;
      if (el && !list.contains(el)) el = null;
      if (!el) {
        if (e.pointerType === 'touch' || o.box === false) return;
        // A drag on the list's empty space draws a box (Shift adds to the choice).
        box = { x0: e.clientX, y0: e.clientY, add: e.shiftKey, before: chosen.slice() };
        if (list.setPointerCapture) { try { list.setPointerCapture(e.pointerId); } catch { /* not captured */ } }
        e.preventDefault();
        return;
      }
      var i = indexOf(el);
      var wasChosen = chosen.indexOf(i) !== -1;
      var mode = ia.how(e, ia.chooseOn());
      // A plain press on a chosen position keeps the choice until it is let go
      // without moving (a drag moves them all).
      if (!(mode === 'only' && wasChosen)) {
        var order = []; for (var k = 0; k < count(); k++) order.push(k);
        var r = ia.pick(order, chosen, anchor, i, mode);
        chosen = r.chosen.slice().sort(function (a, b) { return a - b; });
        anchor = r.anchor;
        show();
      }
      press = { i: i, x: e.clientX, y: e.clientY, wasChosen: wasChosen, mode: mode, pointer: e.pointerType };
    });

    function placeUnder(e) {
      var el = doc.elementFromPoint ? doc.elementFromPoint(e.clientX, e.clientY) : null;
      var it = el && el.closest ? el.closest(SEL) : null;
      if (!it || !list.contains(it)) return null;
      var b = it.getBoundingClientRect();
      var i = indexOf(it);
      return { el: it, at: e.clientX > b.left + b.width / 2 ? i + 1 : i, after: e.clientX > b.left + b.width / 2 };
    }
    var dropMark = null;
    function markDrop(place) {
      if (dropMark) { dropMark.classList.remove('ia-drop-before', 'ia-drop-after'); dropMark = null; }
      if (!place) return;
      dropMark = place.el;
      dropMark.classList.add(place.after ? 'ia-drop-after' : 'ia-drop-before');
    }
    function endDrag() { markDrop(null); if (drag) drag.session.end(); drag = null; }

    doc.addEventListener('pointermove', function (e) {
      if (box) {
        var x0 = Math.min(box.x0, e.clientX), x1 = Math.max(box.x0, e.clientX);
        var y0 = Math.min(box.y0, e.clientY), y1 = Math.max(box.y0, e.clientY);
        var lb = list.getBoundingClientRect();
        if (!boxEl.parentNode) list.appendChild(boxEl);
        boxEl.style.left = (x0 - lb.left + list.scrollLeft) + 'px';
        boxEl.style.top = (y0 - lb.top + list.scrollTop) + 'px';
        boxEl.style.width = (x1 - x0) + 'px';
        boxEl.style.height = Math.max(4, y1 - y0) + 'px';
        var inside = [];
        items().forEach(function (el) {
          var b = el.getBoundingClientRect();
          if (b.right >= x0 && b.left <= x1 && b.bottom >= y0 && b.top <= y1) inside.push(indexOf(el));
        });
        chosen = ia.boxPick(box.before, inside, box.add).sort(function (a, b) { return a - b; });
        anchor = chosen.length ? chosen[chosen.length - 1] : null;
        show();
        return;
      }
      if (!press) return;
      if (!(e.buttons & 1)) { press = null; return; }
      if (!drag) {
        var far = press.pointer === 'mouse' ? DRAG_PX : (ui.TOUCH_SLOP || 10);
        if (Math.hypot(e.clientX - press.x, e.clientY - press.y) <= far) return;
        if (chosen.indexOf(press.i) === -1) { press = null; return; }   // Ctrl+press took it out: nothing to drag
        drag = { session: ia.beginDrag({ kind: 'move', copies: true, cancel: function () { markDrop(null); drag = null; press = null; } }), to: null };
      }
      drag.session.update(e);
      var place = placeUnder(e);
      if (place) { drag.to = place.at; markDrop(place); }
    });
    doc.addEventListener('pointerup', function () {
      if (box) {
        box = null;
        if (boxEl.parentNode) boxEl.parentNode.removeChild(boxEl);
        return;
      }
      var p = press;
      press = null;
      if (drag) {
        var copying = drag.session.copy();
        var to = drag.to;
        endDrag();
        if (to === null) return;
        var moving = chosen.slice();
        edit(function (song) { return sm().movePositions(song, moving, to, copying); });
        return;
      }
      // Let go where it was pressed: a plain press on a chosen position chooses it alone.
      if (p && p.mode === 'only' && p.wasChosen) setChosen([p.i]);
    });
    doc.addEventListener('pointercancel', function () { press = null; box = null; if (boxEl.parentNode) boxEl.parentNode.removeChild(boxEl); });

    // ---- the clipboard and keys (1.3, 1.4)
    function nameOf(i) {
      var song = store.state.song;
      var b = sm().blocks(song)[sm().blockAt(song, i)];
      return ui.t('song.copy-name', { block: sm().blockName(song, b) });
    }
    function clip() {
      if (!chosen.length) return null;
      var song = store.state.song;
      var data = {
        blocks: chosen.map(function (i) { return { pattern: JSON.parse(JSON.stringify(song.patterns[song.positions[i]])), count: 1, name: nameOf(i) }; }),
        order: chosen.map(function (i) { return song.positions[i]; })
      };
      return { kind: 'blocks', data: data };
    }
    // Where Paste puts things: after the last chosen position, else after the position shown.
    function pastePlace() { return chosen.length ? chosen[chosen.length - 1] + 1 : store.state.position + 1; }
    function paste(c) {
      if (!c || c.kind !== 'blocks' || !c.data || !c.data.blocks || !c.data.blocks.length) return false;
      var at = pastePlace();
      // Copied from this order list in this song: the same patterns, as a tracker's order list
      // lists them; from Song or the Timeline (or another song): copies, as there.
      var same = c.data.order && copiedFrom && copiedFrom.serial === c.serial && copiedFrom.song === store.state.song;
      return edit(function (song) { return same ? sm().insertPositions(song, at, c.data.order) : sm().pastePositions(song, at, c.data.blocks); });
    }

    // The positions from a to b as a span of the song (1.6: Play this, Play the choice).
    function spanOf(a, b) {
      var song = store.state.song;
      var pat = song.patterns[song.positions[b]];
      return { fromPosition: a, fromRow: 0, toPosition: b, toRow: Math.max(0, (pat ? pat.rows : 64) - 1) };
    }
    ia.register(VIEW, {
      // Each box has its menu (a right click, the Menu key or Shift+F10), drawn by the list's owner.
      root: list, axis: 'x', menus: true,
      // The chosen positions, first to last, round and round.
      span: function () { return chosen.length ? spanOf(chosen[0], chosen[chosen.length - 1]) : null; },
      probe: function () {
        var song = store.state.song;
        var els = items();
        var first = els.filter(function (el) { return indexOf(el) === 0; })[0], second = els.filter(function (el) { return indexOf(el) === 1; })[0];
        var step = first && second ? second.getBoundingClientRect().left - first.getBoundingClientRect().left : 40;
        return {
          axis: 'x', unit: 1, step: step, chosen: chosen.map(function (i) { return 'p' + i; }),
          items: song.positions.map(function (p, i) { return { id: 'p' + i, t: i, p: p, len: 1 }; })
        };
      },
      selectAll: function () { var all = []; for (var i = 0; i < count(); i++) all.push(i); setChosen(all); },
      choose: function (ids) { setChosen(ids.map(function (id) { return Number(id.slice(1)); })); },
      clear: function () { if (!chosen.length) return false; setChosen([]); return true; },
      // The layer keeps the copy under the next serial (interact.js put).
      copy: function () {
        var c = clip();
        if (c) copiedFrom = { song: store.state.song, serial: (ia.latest() ? ia.latest().serial : 0) + 1 };
        return c;
      },
      paste: paste,
      remove: function () {
        if (!chosen.length) return false;
        var gone = chosen.slice();
        var did = edit(function (song) { return sm().removePositions(song, gone) ? true : null; });
        if (did && store.state.position >= count()) store.set({ position: count() - 1, row: 0 });
        return did;
      },
      duplicate: function () {
        if (!chosen.length) return false;
        var pats = chosen.map(function (i) { return store.state.song.positions[i]; });
        var at = chosen[chosen.length - 1] + 1;
        return edit(function (song) { return sm().insertPositions(song, at, pats); });
      },
      nudge: function (by) {
        if (!chosen.length) return false;
        var lo = chosen[0], hi = chosen[chosen.length - 1];
        if (by < 0 ? lo === 0 : hi === count() - 1) return false;
        var moving = chosen.slice();
        return edit(function (song) { return sm().movePositions(song, moving, by < 0 ? lo - 1 : hi + 2); });
      }
    });
    return {
      show: show,
      chosen: function () { return chosen.slice(); },
      // A right click on a position not chosen chooses it alone first (the Edit rows act on it).
      chooseForMenu: function (i) { if (chosen.indexOf(i) === -1) setChosen([i]); },
      // A position's Play rows: Play this (that position), Play the choice, Play from here.
      playRows: function (i) { return ia.playRows({ view: VIEW, this: spanOf(i, i), here: { position: i, row: 0 } }); },
      separate: function (i) { return edit(function (song) { return sm().separatePosition(song, i, nameOf(i)) ? [i] : null; }); },
      view: VIEW
    };
  }

  ui.orderList = { attach: attach };
})();
