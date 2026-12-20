// SPDX-License-Identifier: GPL-3.0-or-later
// Choosing and editing notes in a score: Notation and Tab, and their Split
// panes (docs/design/interaction.md 1.1 to 1.5 and section 2). Loaded with
// the notation group, before notation-view.js and tab-view.js.
//
//   App.ui.scoreChoice.attach(o) -> { press(el, event) -> 'only' | other
//     mode, mark(), ids(), set(ids), items(), swallow() -> true if the
//     click after a drag is to be ignored, dragging() }
//   o: { name: the view's id with the shared layer ('notation', 'tab'), or
//     split: the Split element (the pane's choice is then the 'split' view's,
//     shared by both panes), store, root (the scroller), host (the drawing's
//     parent), drawn() and score() (the drawing and the score model),
//     tab: true for Tab (its frets are the items), entryStaff(state),
//     sample(state, staff), settle(song, staff) after an edit, tracker: true
//     where the arrows move the cursor (Tab, as the tracker: section 5),
//     lengthWords: { value: string id }, ownRows(item) -> extra menu rows,
//     main(item): the double click, help: the help id of a note,
//     leaves(rule) -> true where a key is left to the browser }
//
// Our own rules:
// - An item is a note as the song holds it: its staff and the step it starts
//   on (id staff:step); a part's chord is one item, a channel's cell carries
//   its sound, arpeggio, effect and volume with it when it moves.
// - The grid step is the click's snap: the entry length, at most a beat.
// - Moving lifts every chosen note first and then writes each at its new
//   place, earliest first, so a later note wins where two would overlap
//   (a staff holds one note at a time; entry.js's rule).
// - Delete leaves rests (a channel's volume and effects stay, as entry.js).
'use strict';
(function () {
  var App = window.App;
  var ui = App.ui;
  var notation = App.notation;
  var DRAG_PX = 6;   // as the Simple roll's drag threshold [A: past a click's wobble]

  function clone(x) { return JSON.parse(JSON.stringify(x)); }

  // The note starting at a place: { notes: [midi, low to high], cell (a
  // channel's), rows }, or null.
  function noteAt(song, place) {
    var pi = song.positions[place.position];
    var p = pi === undefined ? null : song.patterns[pi];
    var target = notation.staffTarget(place.staff);
    if (!p || !target) return null;
    if (target.part) {
      var list = (p.parts && p.parts[target.part]) || [];
      var here = list.filter(function (n) { return n.row === place.row && typeof n.note === 'number'; });
      if (!here.length) return null;
      var rows = Math.max.apply(null, here.map(function (n) { return n.length; }));
      return { notes: here.map(function (n) { return n.note; }).sort(function (a, b) { return a - b; }), cell: null, rows: rows };
    }
    var col = App.core.positionCells(p)[target.channel];
    var c = col ? col[place.row] : null;
    if (!c || typeof c.note !== 'number') return null;
    var end = place.row + 1;
    while (end < p.rows && !(col[end] && col[end].note !== undefined)) end++;
    return { notes: [c.note], cell: clone(c), rows: end - place.row };
  }

  // Writes a note read by noteAt at a place, `rows` long. -> true if written.
  function put(song, place, n, rows) {
    var top = n.notes[n.notes.length - 1];
    var target = notation.staffTarget(place.staff);
    if (!notation.enterNote(song, place, { note: top, rows: rows, sample: n.cell && typeof App.core.cellInstrument(song, n.cell) === 'number' ? App.core.cellInstrument(song, n.cell) : undefined })) return false;
    var p = song.patterns[song.positions[place.position]];
    if (target.part) {
      var list = p.parts[target.part];
      var made = list.filter(function (x) { return x.row === place.row && x.note === top; })[0];
      n.notes.slice(0, -1).forEach(function (m) { list.push({ row: place.row, length: made ? made.length : rows, note: m }); });
      list.sort(function (a, b) { return a.row - b.row || a.note - b.note; });
    } else if (n.cell) {
      var col = App.core.positionCells(p)[target.channel];
      col[place.row] = Object.assign({}, col[place.row], n.cell, { note: top });
    }
    return true;
  }

  // Takes a note out for a move: a rest, and what its cell carried with it.
  function lift(song, place, n) {
    notation.enterRest(song, place, n.rows);
    if (!n.cell) return;
    var target = notation.staffTarget(place.staff);
    var col = App.core.positionCells(song.patterns[song.positions[place.position]])[target.channel];
    // The note off that ended it has nothing left to end.
    var endCell = col[place.row + n.rows];
    if (endCell && App.core.isNoteEnd(endCell.note)) {
      var keep = Object.assign({}, endCell);
      delete keep.note;
      delete keep.release;
      delete keep.releaseFrames;
      col[place.row + n.rows] = Object.keys(keep).length ? keep : null;
    }
    var c = col[place.row];
    if (!c || typeof c.note === 'number') return;
    var rest = Object.assign({}, c);
    Object.keys(n.cell).forEach(function (k) { if (k !== 'note' && k !== 'sample') delete rest[k]; });
    col[place.row] = Object.keys(rest).length ? rest : null;
  }

  function transpose(song, place, n, by) {
    var target = notation.staffTarget(place.staff);
    if (n.notes.some(function (m) { return m + by < 0 || m + by > 119; })) return false;
    if (!target.part) return notation.alterBefore(song, place, by);
    var p = song.patterns[song.positions[place.position]];
    (p.parts[target.part] || []).forEach(function (x) { if (x.row === place.row) x.note += by; });
    p.parts[target.part].sort(function (a, b) { return a.row - b.row || a.note - b.note; });
    return true;
  }

  // ---- Split: both panes' choices are one view of the shared layer
  var panes = [];
  var lastPane = null;
  function paneNow(doc) {
    var el = doc.activeElement;
    var on = panes.filter(function (p) { return p.shown(); });
    var focused = on.filter(function (p) { return el && p.root.contains(el); })[0];
    if (focused) return focused;
    if (lastPane && on.indexOf(lastPane) !== -1) return lastPane;
    return on[0] || null;
  }
  function splitAdapter(root) {
    var doc = root.ownerDocument;
    var a = { root: root, axis: 'x' };
    ['probe', 'selectAll', 'choose', 'clear', 'copy', 'paste', 'duplicate', 'remove', 'nudge', 'pitch', 'length', 'openMenu', 'span'].forEach(function (k) {
      a[k] = function () {
        var p = paneNow(doc);
        if (!p || !p.adapter[k]) return k === 'probe' ? { axis: 'x', unit: 1, step: 0, chosen: [], items: [] } : undefined;
        return p.adapter[k].apply(null, arguments);
      };
    });
    Object.defineProperty(a, 'tracker', { get: function () { var p = paneNow(doc); return !!(p && p.adapter.tracker); } });
    a.leaves = function (rule) { var p = paneNow(doc); return !!(p && p.adapter.leaves && p.adapter.leaves(rule)); };
    return a;
  }

  function attach(o) {
    var store = o.store;
    var ia = ui.interact;
    var t = ui.t;
    var chosenIds = [];
    var anchor = null;
    var swallowUntil = 0;
    var drag = null;

    function stepOf(d) { return d.measure * o.score().rowsPerBar + d.row; }
    function placeOf(staff, step) {
      var at = step >= 0 ? notation.placeOfRow(store.state.song, step) : null;
      return at ? { position: at.position, row: at.row, staff: staff } : null;
    }
    // The grid step: the click's snap, the entry length at most a beat.
    function unit() {
      var s = store.state;
      var rows = notation.entryRows(s.song, s.entryValue, false) || 4;
      return Math.max(1, Math.min(rows, s.song.rowsPerBeat > 0 ? s.song.rowsPerBeat : 4));
    }
    function items() {
      var drawn = o.drawn(), score = o.score();
      if (!drawn || !score || !score.ok) return [];
      var order = score.staves.map(function (s) { return s.id; });
      var song = store.state.song;
      var out = [], seen = {};
      drawn.notes.forEach(function (d) {
        if (!!d.tab !== !!o.tab || !notation.staffTarget(d.staff) || !d.element) return;
        var step = stepOf(d);
        var id = d.staff + ':' + step;
        if (seen[id]) return;
        var place = placeOf(d.staff, step);
        var n = place ? noteAt(song, place) : null;
        if (!n) return;
        seen[id] = true;
        out.push({ id: id, staff: d.staff, step: step, rows: n.rows, note: n.notes[n.notes.length - 1], n: n, el: d.element, k: order.indexOf(d.staff) });
      });
      out.sort(function (a, b) { return a.step - b.step || a.k - b.k; });
      return out;
    }
    function mark() {
      items().forEach(function (it) {
        it.el.setAttribute('data-ia-item', it.id);
        if (o.help) it.el.setAttribute('data-help', o.help);
        it.el.classList.toggle('ia-chosen', chosenIds.indexOf(it.id) !== -1);
      });
    }
    function set(ids) {
      var have = items().map(function (it) { return it.id; });
      chosenIds = ids.filter(function (id, i) { return have.indexOf(id) !== -1 && ids.indexOf(id) === i; });
      mark();
      // Zoom to the choice is on while something is chosen (1.7).
      if (ia.refreshZoomTools) ia.refreshZoomTools();
    }
    function chosen() { return items().filter(function (it) { return chosenIds.indexOf(it.id) !== -1; }); }
    // One undo step over the song; `work` returns the ids to choose then, or false.
    function edit(work, staves) {
      var after = null;
      var done = store.edit(function (song) {
        after = work(song);
        if (after === false || after === undefined) return false;
        if (o.settle) (staves || []).forEach(function (s) { o.settle(song, s); });
        return true;
      });
      if (done) set(after || []);
      return done;
    }
    function stavesOf(list) { var out = []; list.forEach(function (it) { if (out.indexOf(it.staff) === -1) out.push(it.staff); }); return out; }
    // Writes notes, each { staff, step, n, rows }; the notes written are chosen.
    function write(list, liftFirst) {
      if (!list.length) return false;
      return edit(function (song) {
        (liftFirst || []).forEach(function (it) { var at = placeOf(it.staff, it.step); if (at) lift(song, at, it.n); });
        var made = [];
        list.slice().sort(function (a, b) { return a.step - b.step; }).forEach(function (x) {
          var at = placeOf(x.staff, x.step);
          if (at && put(song, at, x.n, x.rows)) made.push(x.staff + ':' + x.step);
        });
        return made.length ? made : false;
      }, stavesOf(list.concat(liftFirst || [])));
    }
    function moveBy(list, by, copying) {
      if (!list.length || !by) return false;
      if (list.some(function (it) { return it.step + by < 0 || !placeOf(it.staff, it.step + by); })) return false;
      return write(list.map(function (it) { return { staff: it.staff, step: it.step + by, n: it.n, rows: it.rows }; }), copying ? null : list);
    }
    function setRows(list, rowsOf) {
      var changed = list.filter(function (it) { var r = rowsOf(it); return r && r !== it.rows; });
      if (!changed.length) return false;
      return edit(function (song) {
        changed.forEach(function (it) { var at = placeOf(it.staff, it.step); if (at) { lift(song, at, it.n); put(song, at, it.n, rowsOf(it)); } });
        return list.map(function (it) { return it.id; });
      }, stavesOf(changed));
    }
    function shiftPitch(list, by) {
      var ids = list.map(function (it) { return it.id; });
      return edit(function (song) {
        var did = false;
        list.forEach(function (it) { var at = placeOf(it.staff, it.step); if (at && transpose(song, at, it.n, by)) did = true; });
        return did ? ids : false;
      }, stavesOf(list));
    }
    function clipNotes() {
      var list = chosen();
      if (!list.length) return null;
      var from = list[0].step;
      return { kind: 'notes', data: { notes: list.map(function (it) { return { row: it.step - from, length: it.rows, note: it.note }; }) } };
    }

    // ---- choosing by the pointer
    function press(el, event) {
      var mode = ia.how(event, ia.chooseOn());
      var id = el && el.getAttribute ? el.getAttribute('data-ia-item') : null;
      if (!id) return 'only';
      var next = ia.pick(items().map(function (it) { return it.id; }), chosenIds, anchor, id, mode);
      anchor = next.anchor;
      set(next.chosen);
      return mode;
    }

    // ---- moving in time (1.2): a press on a note, then a drag along the staff
    function local(e) { var b = o.host.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; }
    function stepAt(e) {
      var drawn = o.drawn(), score = o.score();
      if (!drawn) return null;
      var pt = local(e);
      var at = o.tab ? drawn.tabPlaceAt(pt.x, pt.y) : drawn.placeAt(pt.x, pt.y);
      if (!at) {
        // Off the staves: the row at that x on the line of the press.
        at = o.tab ? drawn.tabPlaceAt(pt.x, drag ? drag.y : pt.y) : drawn.placeAt(pt.x, drag ? drag.y : pt.y);
      }
      return at ? at.measure * score.rowsPerBar + at.row : null;
    }
    o.host.addEventListener('pointerdown', function (e) {
      // Alt+click a note takes its sound, volume and effect for the notes to come (interaction.md 1.10).
      if (e.button === 0 && e.altKey && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
        var held = e.target && e.target.closest ? e.target.closest('[data-ia-item]') : null;
        var hid = held && o.host.contains(held) ? held.getAttribute('data-ia-item') : null;
        var cut = hid ? hid.lastIndexOf(':') : -1;
        var place = cut > 0 ? placeOf(hid.slice(0, cut), Number(hid.slice(cut + 1))) : null;
        var n = place ? noteAt(store.state.song, place) : null;
        var nInst = n && n.cell ? App.core.cellInstrument(store.state.song, n.cell) : undefined;
        if (nInst !== undefined) {
          e.preventDefault();
          store.set({ instrument: nInst, picked: { sample: nInst, volume: n.cell.volume, effects: n.cell.effects && n.cell.effects.length ? n.cell.effects : null } });
        }
        return;
      }
      if (e.button !== 0 || e.altKey || e.shiftKey) return;
      var el = e.target && e.target.closest ? e.target.closest('[data-ia-item]') : null;
      if (!el || !o.host.contains(el)) return;
      var s0 = stepAt(e);
      if (s0 === null) return;
      drag = { id: el.getAttribute('data-ia-item'), x: e.clientX, y: local(e).y, cy: e.clientY, s0: s0, by: 0, session: null, pid: e.pointerId };
    });
    var win = o.root.ownerDocument.defaultView;
    win.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.pid) return;
      var dx = e.clientX - drag.x, dy = e.clientY - drag.cy;
      if (!drag.session) {
        if (Math.abs(dx) <= DRAG_PX || Math.abs(dx) < Math.abs(dy)) return;
        // A note not chosen is chosen alone first, so the drag moves it.
        if (chosenIds.indexOf(drag.id) === -1) { anchor = drag.id; set([drag.id]); }
        // Esc ends the session; the press stays until the lift, so its click is not taken as a click on the paper.
        drag.session = ia.beginDrag({ kind: 'move', copies: true, cancel: function () {} });
      }
      if (drag.session.ended) return;
      drag.session.update(e);
      var s1 = stepAt(e);
      if (s1 !== null) drag.by = Math.round((s1 - drag.s0) / unit()) * unit();
    });
    function lifted(e) {
      var d = drag;
      if (!d || e.pointerId !== d.pid) return;
      drag = null;
      if (!d.session) return;
      swallowUntil = Date.now() + 400;
      if (d.session.ended) return;
      var copying = d.session.copy();
      d.session.end();
      if (e.type === 'pointercancel') return;
      moveBy(chosen(), d.by, copying);
    }
    win.addEventListener('pointerup', lifted);
    win.addEventListener('pointercancel', lifted);

    // ---- the menu (1.5, section 2): Length, Dot, Tie, an octave up or down, the view's own rows
    function dottedOf(rows, song) {
      var out = null;
      notation.ENTRY_VALUES.forEach(function (v) {
        var plain = notation.entryRows(song, v, false), dot = notation.entryRows(song, v, true);
        if (rows === plain && dot) out = dot;
        else if (rows === dot) out = plain;
      });
      return out;
    }
    // Ties each chosen note on into the next entry length after it (as Tie at the place after it).
    function tieList(list, song, dry) {
      var rows = notation.entryRows(song, store.state.entryValue, store.state.entryDot) || unit();
      var did = false;
      list.forEach(function (it) { var at = placeOf(it.staff, it.step + it.rows); if (at && at.position === placeOf(it.staff, it.step).position && notation.tieOn(song, at, rows)) did = true; });
      return dry ? did : (did ? list.map(function (it) { return it.id; }) : false);
    }
    function openMenu(ctx, at) {
      if (chosenIds.indexOf(ctx.id) === -1) { anchor = ctx.id; set([ctx.id]); }
      var list = chosen();
      if (!list.length) return;
      var song = store.state.song;
      var view = o.split ? 'split' : o.name;
      var own = [{ heading: 'note.length' }];
      notation.ENTRY_VALUES.forEach(function (v) {
        var rows = notation.entryRows(song, v, false);
        if (!rows) return;
        own.push({ key: o.lengthWords[v], cmd: 'length.' + v, run: list.some(function (it) { return it.rows !== rows; }) ? function () { setRows(chosen(), function () { return rows; }); } : null });
      });
      var dotOK = list.some(function (it) { return dottedOf(it.rows, song); });
      own.push({ key: 'notation.dot', cmd: 'dot', run: dotOK ? function () { setRows(chosen(), function (it) { return dottedOf(it.rows, store.state.song); }); } : null });
      own.push({ key: 'notation.tie', cmd: 'tie', run: tieList(list, clone(song), true) ? function () { var l = chosen(); edit(function (s) { return tieList(l, s, false); }, stavesOf(l)); } : null });
      var fits = function (by) { return list.every(function (it) { return it.n.notes.every(function (m) { return m + by >= 0 && m + by <= 119; }); }); };
      own.push({ key: 'cell.transpose.up-octave', cmd: 'octave.up', run: fits(12) ? function () { shiftPitch(chosen(), 12); } : null });
      own.push({ key: 'cell.transpose.down-octave', cmd: 'octave.down', run: fits(-12) ? function () { shiftPitch(chosen(), -12); } : null });
      if (o.ownRows) own = own.concat(o.ownRows(list) || []);
      var first = list[0];
      var from = placeOf(first.staff, first.step);
      ia.openItemMenu(ctx.el, {
        view: view, at: at, own: own,
        // Play the choice (the chosen notes' span, round and round), then Play from here (1.6).
        play: ia.playRows({ view: view }).concat([{ key: 'play.from-here', cmd: 'play.from-here', run: from ? function () { ia.playFrom(from.position, from.row); } : null }])
      });
    }
    function itemAt(target) {
      var el = target && target.closest ? target.closest('[data-ia-item]') : null;
      if (!el || !o.root.contains(el)) return null;
      return { el: el, id: el.getAttribute('data-ia-item') };
    }
    ia.attachMenus(o.root, {
      view: o.split ? 'split' : o.name,
      itemAt: itemAt,
      menu: function (ctx, e) { openMenu(ctx, e && (e.clientX || e.clientY) ? { x: e.clientX, y: e.clientY } : null); return null; },
      main: function (ctx) {
        var it = items().filter(function (x) { return x.id === ctx.id; })[0];
        if (!it || !o.main) return false;
        o.main(it);
        return true;
      },
      current: function () {
        var list = chosen();
        return list.length ? { el: list[0].el, id: list[0].id } : null;
      }
    });

    // ---- the keys and the clipboard (1.1, 1.3, 1.4), with the shared layer
    var adapter = {
      root: o.root, axis: 'x', tracker: !!o.tracker,
      probe: function () {
        var drawn = o.drawn(), list = items(), u = unit();
        var px = 0;
        if (drawn && list.length) {
          var a = drawn.xOfRow(list[0].step), b = drawn.xOfRow(list[0].step + u);
          if (a && b && b.measure === a.measure) px = b.x - a.x;
        }
        return { axis: 'x', unit: u, step: px, chosen: chosenIds.slice(), items: list.map(function (it) { return { id: it.id, t: it.step, p: it.note, len: it.rows }; }) };
      },
      selectAll: function () { var all = items().map(function (it) { return it.id; }); anchor = all[0] || null; set(all); },
      choose: function (ids) { set(ids); },
      clear: function () { if (!chosenIds.length) return false; set([]); return true; },
      copy: clipNotes,
      // At the cursor, on the entry staff.
      paste: function (c) {
        var notes = ia.notesOf(c);
        if (!notes || !notes.length) return false;
        var state = store.state, staff = o.entryStaff(state);
        if (!staff) return false;
        var base = notation.rowOfSong(state.song, state.position, state.row);
        var sample = o.sample(state, staff);
        return write(notes.map(function (n) { return { staff: staff, step: base + n.row, rows: n.length, n: { notes: [n.note], cell: { sample: sample }, rows: n.length } }; }));
      },
      duplicate: function () {
        var list = chosen();
        if (!list.length) return false;
        var span = 0;
        list.forEach(function (it) { span = Math.max(span, it.step + it.rows - list[0].step); });
        return write(list.map(function (it) { return { staff: it.staff, step: it.step + span, n: it.n, rows: it.rows }; }));
      },
      remove: function () {
        var list = chosen();
        if (!list.length) return false;
        if (o.removeOne && list.length === 1 && o.removeOne(list[0])) { set([]); return true; }
        return edit(function (song) {
          var did = false;
          list.forEach(function (it) { var at = placeOf(it.staff, it.step); if (at && notation.enterRest(song, at, it.rows)) did = true; });
          return did ? [] : false;
        }, stavesOf(list));
      },
      nudge: function (by) { var list = chosen(); if (!list.length) return undefined; moveBy(list, by * unit(), false); return true; },
      length: function (by) {
        var list = chosen();
        if (!list.length) return undefined;
        var u = unit();
        setRows(list, function (it) { return Math.max(1, it.rows + by * u); });
        return true;
      },
      pitch: function (by, kind) {
        var list = chosen();
        if (!list.length) return undefined;
        shiftPitch(list, kind === 'octave' ? by * 12 : by);
        return true;
      },
      openMenu: function () {
        var list = chosen();
        if (!list.length) return false;
        openMenu({ el: list[0].el, id: list[0].id }, null);
        return true;
      },
      leaves: o.leaves,
      // The chosen notes' span of the song, first step to the last one sounding, for Play the choice.
      span: function () {
        var list = chosen();
        if (!list.length) return null;
        var lo = Infinity, hi = -Infinity;
        list.forEach(function (it) { lo = Math.min(lo, it.step); hi = Math.max(hi, it.step + Math.max(1, it.rows) - 1); });
        var song = store.state.song, a = notation.placeOfRow(song, lo), b = notation.placeOfRow(song, hi);
        return a && b ? { fromPosition: a.position, fromRow: a.row, toPosition: b.position, toRow: b.row } : null;
      }
    };
    if (o.split) {
      var pane = { root: o.root, adapter: adapter, shown: function () { return !!(o.root.isConnected && o.root.getClientRects().length && !o.root.closest('[hidden]')); } };
      panes.push(pane);
      o.root.addEventListener('pointerdown', function () { lastPane = pane; }, true);
      o.root.addEventListener('focusin', function () { lastPane = pane; });
      if (!ia.view('split') || ia.view('split').root !== o.split) ia.register('split', splitAdapter(o.split));
    } else {
      // The Tab view writes its own text to the system clipboard (its copy event).
      if (o.tab) adapter.ownText = true;
      ia.register(o.name, adapter);
    }

    return {
      press: press, mark: mark, set: set, items: items,
      ids: function () { return chosenIds.slice(); },
      swallow: function () { return Date.now() < swallowUntil; },
      paste: function (c) { return adapter.paste(c); },
      dragging: function () { return !!(drag && drag.session); },
      t: t
    };
  }

  // ---- where the song plays from and zoom (docs/design/interaction.md 1.6, 1.7)
  // The bar numbers over the score are its ruler: a click sets the place (and while the song plays it
  // carries on from there). Zoom draws the score larger or smaller: fewer or more bars to a line.
  //   timeLine(o) -> { scale() -> the scale to draw at, tools: the tool row's zoom buttons (null in a
  //     Split pane, which fits whole lines to its height), mark(): after each drawing }
  //   o: { name, store, scroller, paper, host, drawn(), score(), redraw(): draws again at once, fit }
  var MIN_SCALE = 0.3;   // as a Split pane's least scale [A: the smallest that still reads]
  var MAX_SCALE = 4;     // as the tracker's largest zoom [A]
  function timeLine(o) {
    var doc = o.scroller.ownerDocument, ia = ui.interact, store = o.store;
    var bars = ui.h(doc, 'div', { class: 'score-bars', 'aria-hidden': 'true' });
    o.paper.appendChild(bars);
    bars.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('.score-bar') : null;
      var sc = o.score();
      if (!b || !sc || !sc.ok) return;
      var at = notation.placeOfRow(store.state.song, Number(b.getAttribute('data-measure')) * sc.rowsPerBar);
      if (at) ia.setPlace(at.position, at.row);
    });
    // One place over each bar's number, as wide as the bar.
    function mark() {
      bars.textContent = '';
      var d = o.drawn();
      if (!d || !d.svg) return;
      var labels = d.svg.querySelectorAll('.vf-measure-label');
      if (labels.length !== d.measures.length) return;   // numbers at line starts only: no ruler
      var p = o.paper.getBoundingClientRect();
      // The chord names over the staff share the numbers' height: a place stops short of the
      // first in its bar, so the names keep their own hover card and menu.
      var chordsIn = {};
      Array.prototype.forEach.call(d.svg.querySelectorAll('.vf-chord-symbol'), function (c) {
        var k = c.getAttribute('data-measure');
        (chordsIn[k] = chordsIn[k] || []).push(c.getBoundingClientRect());
      });
      // Every place is measured before any is added: adding one between two readings would make
      // the browser lay the whole score out again for the next (seconds on a long song).
      var marks = doc.createDocumentFragment();
      Array.prototype.forEach.call(labels, function (g, i) {
        var m = d.measures[i], r = g.getBoundingClientRect();
        if (!r.width && !r.height) return;
        var left = r.left - p.left - 4, top = r.top - p.top - 3;
        var w = Math.max(r.width + 8, (m.x1 - m.x0) * d.scale - 8), hgt = r.height + 6;
        (chordsIn[String(m.index)] || []).forEach(function (c) {
          if (!c.width) return;
          var cTop = c.top - p.top, cLeft = c.left - p.left;
          if (cTop > top + hgt || cTop + c.height < top || cLeft < left) return;
          w = Math.max(r.width + 8, Math.min(w, cLeft - left - 2));
        });
        marks.appendChild(ui.h(doc, 'div', {
          class: 'score-bar', 'data-measure': String(m.index), title: ui.t('hint.place'),
          style: 'left: ' + Math.round(left) + 'px; top: ' + Math.round(top) + 'px; width: ' + Math.round(w) + 'px; height: ' + Math.round(hgt) + 'px'
        }));
      });
      bars.appendChild(marks);
    }
    if (o.fit) return { scale: function () { return null; }, tools: null, mark: mark };
    var z = 1;
    var s = o.scroller;
    // The bar under a client point and where in it, as fractions of the bar's width and its line's height.
    function anchor(pt) {
      var d = o.drawn();
      if (!d || !d.measures.length) return null;
      var hr = o.host.getBoundingClientRect();
      var x = pt.x - hr.left, y = pt.y - hr.top, best = null;
      d.measures.forEach(function (m) {
        var top = m.top * d.scale, bottom = m.bottom * d.scale, x0 = m.x0 * d.scale, x1 = m.x1 * d.scale;
        var dy = y < top ? top - y : (y > bottom ? y - bottom : 0), dx = x < x0 ? x0 - x : (x > x1 ? x - x1 : 0);
        var far = dy * 1000 + dx;
        if (!best || far < best.far) best = { far: far, mi: m.index, fx: (x - x0) / Math.max(1, x1 - x0), fy: (y - top) / Math.max(1, bottom - top) };
      });
      return best;
    }
    function restore(k, pt) {
      var d = o.drawn();
      var m = d ? d.measures.filter(function (x) { return x.index === k.mi; })[0] : null;
      if (!m) return;
      var sr = s.getBoundingClientRect(), hr = o.host.getBoundingClientRect();
      var hostTop = hr.top - sr.top + s.scrollTop, hostLeft = hr.left - sr.left + s.scrollLeft;
      var y = hostTop + (m.top + k.fy * (m.bottom - m.top)) * d.scale;
      var x = hostLeft + (m.x0 + k.fx * (m.x1 - m.x0)) * d.scale;
      s.scrollTop = Math.max(0, y - (pt.y - sr.top));
      s.scrollLeft = Math.max(0, x - (pt.x - sr.left));
    }
    ia.attachZoom(o.name, {
      scroller: s, axis: 'y', min: MIN_SCALE, max: MAX_SCALE,
      get: function () { return z; },
      set: function (v) { z = v; o.redraw(); },
      anchor: anchor, restore: restore,
      // The whole score in view, never larger than it opens (the height falls about as the scale's square).
      fitZoom: function () {
        var v = 1;
        for (var i = 0; i < 8; i++) {
          z = v; o.redraw();
          if (s.scrollHeight <= s.clientHeight + 1 || v <= MIN_SCALE) break;
          v = Math.max(MIN_SCALE, v * Math.max(0.5, Math.sqrt(s.clientHeight / s.scrollHeight) * 0.98));
        }
        return z;
      }
    });
    return { scale: function () { return z; }, tools: ia.zoomTools(doc, o.name), mark: mark };
  }

  ui.scoreChoice = { attach: attach, noteAt: noteAt, timeLine: timeLine };
})();
