// SPDX-License-Identifier: GPL-3.0-or-later
// The Pro lane view, the Arrange stage (board desktop-06-arrange; docs/design/four-parts.md 3 and 4;
// planner-rules.md): the song's positions in a row for each part, in the song's part order, each box
// showing how much of the part the whole-song planner plays on a channel; under them "Free space for" the
// fourth part; at the right the fourth part's share placed, the planner's ways to make room for the part
// chosen (click a part's name), each a switch kept in the song for that part (song.planner.partWays, one
// undo step each), and the part order, "When space runs out, keep": in Pro view dragged (or moved with
// its arrow buttons), one undo step a move (song.planner.order). Mute and solo under each part's name act
// through the planner while playing and in the WAV (state.partListening); "Give its room to others" lets
// the others take a muted part's room. Loaded on first use (NFR-008); the workings are in lane-model.js.
//
// Also the board's toolbar (Add section, Duplicate), the sections row, the playhead, a small activity graph
// in every box, "Show dropped notes" and the right-click menu. Not built, because the song has no such
// thing: Snap to position and drag (patterns are not placed by hand), Transpose, Move to channel and Let D
// borrow this space.
//
//   App.ui.createLanes(doc, store) -> { element, update(state, changed), stale() }
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  var COLOUR = { tune: 'var(--part-1)', chords: 'var(--part-4)', bass: 'var(--part-2)', drums: 'var(--part-3)' };

  function hex2(n) { return (n < 16 ? '0' : '') + n.toString(16).toUpperCase(); }

  function createLanes(doc, store) {
    var h = ui.h, t = ui.t, model = ui.laneModel;
    var stale = true;

    var showDropped = false;
    var title = h(doc, 'strong', { class: 'lanes-title' });
    var addSection = h(doc, 'button', { class: 'button', type: 'button', 'data-help': 'arrange.add-section', text: t('lane.add-section'), on: { click: addSectionHere } });
    var duplicate = h(doc, 'button', { class: 'button', type: 'button', 'data-help': 'arrange.duplicate', text: t('lane.duplicate'), on: { click: function () { duplicateAt(store.state.position); } } });
    var giveRoom = h(doc, 'input', { type: 'checkbox', class: 'lane-give-room-box' });
    giveRoom.addEventListener('change', function () {
      if (giveRoom.checked !== store.state.partListening.giveRoom) store.set({ partListening: model.toggleListen(store.state.partListening, 'giveRoom') });
    });
    var giveRoomLabel = h(doc, 'label', { class: 'lane-give-room', 'data-help': 'lane.give-room' }, [giveRoom, h(doc, 'span', { text: t('lane.give-room') })]);
    // The Choose switch (touch only, interaction.md section 3): every tap adds a box's position.
    var chooseSw = ui.interact.chooseSwitch(doc, store);
    // The head folds what it has no room for into More, the last item first (UIX-039; src/ui/fold-orders.js 'pro-arrange-head').
    var fold = ui.foldMark;
    var foldMore = ui.foldMoreButton(doc);
    var head = h(doc, 'div', { class: 'lanes-head' }, [fold(title, 'title'), h(doc, 'span', { class: 'lanes-tools' }, [
      fold(addSection, 'add-section'), fold(duplicate, 'duplicate'), fold(giveRoomLabel, 'give-room'), fold(chooseSw, 'choose'),
      fold(ui.interact.zoomTools(doc, 'arrange'), 'zoom'), fold(foldMore, 'more')
    ])]);
    ui.foldRow(doc, head, 'pro-arrange-head', { more: foldMore, tools: function () { return false; }, menu: 'write-folded' });
    var playhead = h(doc, 'span', { class: 'lane-playhead', 'aria-hidden': 'true', hidden: true });
    var board = h(doc, 'div', { class: 'lanes-board', role: 'table', 'aria-label': t('lane.title') });
    var scroll = h(doc, 'div', { class: 'lanes-scroll' }, [board]);
    // Choosing boxes (interaction.md 1.1 to 1.4): a box stands for its position, so choosing one chooses
    // its column; the rules are the order list's on the song's positions (order-list.js): a click still
    // goes to the position and chooses it alone, Shift, Ctrl and the Choose switch change the choice, a
    // drag of a chosen box moves the positions (Ctrl copies), the clipboard holds blocks, the arrows nudge.
    var posIa = ui.orderList ? ui.orderList.attach(board, store, doc, {
      view: 'arrange', item: '.lane-cell[data-position]', box: false,
      posOf: function (el) { return Number(el.getAttribute('data-position')); }
    }) : null;
    var side = h(doc, 'aside', { class: 'lanes-side', role: 'document', 'aria-label': t('lane.ways') });
    var element = h(doc, 'section', { class: 'lanes', 'aria-label': t('lane.title'), 'data-help': 'stage.arrange' }, [
      h(doc, 'div', { class: 'lanes-main' }, [head, scroll]), side
    ]);

    function partName(p) { return t('part.' + p); }

    function cell(e, part) {
      var info = e.part[part];
      var pct = Math.round(info.heard * 100);
      var state = !info.notes ? 'empty' : (info.written && info.heard === 0 ? 'none' : (info.heard < 1 ? 'trick' : 'full'));
      var label = state === 'empty' ? '' : t('lane.cell', { n: hex2(e.pattern) });
      var tip = state === 'empty' ? '' : (state === 'none'
        ? t('lane.cell.none', { pos: hex2(e.position), n: hex2(e.pattern), part: partName(part) })
        : t('lane.cell.title', { pos: hex2(e.position), n: hex2(e.pattern), part: partName(part), heard: pct }));
      var el = h(doc, 'button', {
        class: 'lane-cell ' + state, type: 'button', 'data-part': part, 'data-position': e.position, 'data-state': state, 'data-ia-item': 'p' + e.position,
        title: tip, 'aria-label': tip || t('lane.cell', { n: hex2(e.pattern) }), role: 'cell', 'data-help': 'arrange.block',
        on: { click: function () { store.set({ position: e.position, row: 0 }); } }
      }, [h(doc, 'span', { class: 'lane-cell-label', text: label })]);
      if (state !== 'empty') {
        el.appendChild(h(doc, 'span', { class: 'lane-activity', 'aria-hidden': 'true' }, info.activity.map(function (v) {
          var bar = h(doc, 'i');
          bar.style.height = Math.round(v * 100) + '%';
          return bar;
        })));
      }
      if (showDropped && e.dropped && (part === 'chords' || part === 'drums')) el.setAttribute('data-dropped', 'true');
      el.addEventListener('contextmenu', function (ev) { ev.preventDefault(); openMenu(el, e, part, ev.isTrusted && (ev.clientX || ev.clientY) ? { x: ev.clientX, y: ev.clientY } : null); });
      el.addEventListener('dblclick', function (ev) { ev.preventDefault(); openNotes(e, part); });
      el.addEventListener('keydown', function (ev) {
        if (ev.key === 'ContextMenu' || (ev.key === 'F10' && ev.shiftKey)) { ev.preventDefault(); ev.stopPropagation(); openMenu(el, e, part, null); }
      });
      el.style.setProperty('--heard', String(info.heard));
      el.style.setProperty('--part', COLOUR[part]);
      return el;
    }

    // The part whose ways the side lists: the one chosen, else the first in the order.
    function chosenPart() {
      return model.PARTS.indexOf(store.state.part) !== -1 ? store.state.part : model.orderOf(store.state.song)[0];
    }

    // Mute and solo for a part, under its name: a setting of the screen, heard at once.
    function listenButton(kind, part) {
      var l = store.state.partListening;
      var pressed = l[kind].indexOf(part) !== -1;
      var label = t('lane.' + kind + '.title', { part: partName(part) });
      return h(doc, 'button', {
        class: 'lane-listen lane-' + kind, type: 'button', 'aria-pressed': String(pressed), 'aria-label': label, title: label,
        'data-help': 'lane.' + kind, 'data-part': part,
        text: t('lane.' + kind),
        on: { click: function () { store.set({ partListening: model.toggleListen(store.state.partListening, kind, part) }); } }
      });
    }

    function laneRow(part, list, fourth, letter) {
      var cells = h(doc, 'div', { class: 'lane-cells', role: 'row' });
      list.forEach(function (e) {
        if (!e.parts) cells.appendChild(h(doc, 'span', { class: 'lane-cell cell-block', role: 'cell', title: t('lane.cell-block') }));
        else cells.appendChild(cell(e, part));
      });
      var chosen = chosenPart() === part;
      var pick = h(doc, 'button', {
        class: 'lane-pick', type: 'button', 'aria-pressed': String(chosen),
        'data-help': 'lane.name', 'data-help-values': JSON.stringify({ part: partName(part) }),
        text: t(fourth ? 'lane.row.virtual' : 'lane.row', { letter: letter, part: partName(part) }),
        on: { click: function () { store.set({ part: part }); } }
      });
      var heard = model.heard(store.state.partListening, part);
      return h(doc, 'div', { class: 'lane' + (fourth ? ' fourth' : '') + (heard ? '' : ' silenced'), 'data-part': part }, [
        h(doc, 'span', { class: 'lane-name', role: 'rowheader' }, [pick, h(doc, 'span', { class: 'lane-listens' }, [listenButton('mute', part), listenButton('solo', part)])]),
        cells
      ]);
    }

    function draw() {
      cellPlaces = null;
      var s = store.state.song;
      var list = model.positions(s);
      var totals = model.totals(s);
      title.textContent = list.length === 1 ? t('lane.song.one') : t('lane.song', { n: list.length });
      ui.clear(board);
      var secs = h(doc, 'div', { class: 'lane-sections', role: 'row', 'data-help': 'arrange.sections' });
      model.sectionRow(s).forEach(function (r) {
        var n = r.to - r.from + 1;
        var el = h(doc, 'span', { class: 'lane-section' + (r.name === null ? '' : ' named'), role: 'cell', 'data-help': r.name === null ? 'arrange.sections' : 'arrange.section', text: r.name === null ? '' : r.name });
        el.style.width = 'calc(' + n + ' * var(--cell-w, 46px) + ' + (n - 1) * 2 + 'px)';
        secs.appendChild(el);
      });
      board.appendChild(h(doc, 'div', { class: 'lane' }, [h(doc, 'span', { class: 'lane-name', text: t('lane.sections') }), secs]));
      var ruler = h(doc, 'div', { class: 'lane-ruler', role: 'row' });
      list.forEach(function (e) {
        // A click on the ruler sets the place the song plays from (interaction.md 1.6).
        ruler.appendChild(h(doc, 'span', {
          class: 'lane-pos' + (e.position === store.state.position ? ' current' : ''), role: 'columnheader', text: hex2(e.position),
          'data-position': String(e.position), title: t('hint.place'),
          on: { click: function () { ui.interact.setPlace(e.position, 0); } }
        }));
      });
      board.appendChild(h(doc, 'div', { class: 'lane' }, [h(doc, 'span', { class: 'lane-name', text: t('lane.positions') }), ruler]));
      var order = model.orderOf(s);
      var letters = model.lettersOf(s);
      order.forEach(function (part, i) { board.appendChild(laneRow(part, list, i === 3, letters[part])); });
      // Free space for the fourth part: where a voice stands unused.
      var free = h(doc, 'div', { class: 'lane-cells lane-free', role: 'row' });
      list.forEach(function (e) {
        var el = h(doc, 'span', { class: 'lane-cell free' + (e.parts ? '' : ' cell-block'), role: 'cell' });
        if (e.parts) {
          el.style.setProperty('--free', String(e.free));
          ui.setTip(el, t('lane.cell.free', { pos: hex2(e.position), free: Math.round(e.free * 100) }));
        }
        free.appendChild(el);
      });
      board.appendChild(h(doc, 'div', { class: 'lane lane-free-row', 'data-help': 'arrange.free-space' }, [
        h(doc, 'span', { class: 'lane-name', text: t('lane.free-for', { part: partName(order[3]) }) }), free
      ]));
      board.appendChild(playhead);
      drawSide(s, totals);
      fit();
      addSection.disabled = !canAddSection(s);
      giveRoom.checked = store.state.partListening.giveRoom;
      if (posIa) posIa.show();
      stale = false;
    }

    function wayRow(w, part) {
      var id = 'lane.way.' + w.id;
      var box = h(doc, 'input', { type: 'checkbox', class: 'lane-way-box', 'data-way': w.id, 'data-part': part });
      box.checked = w.on;
      box.addEventListener('change', function () {
        var on = box.checked;
        store.edit(function (s) { return ui.laneModel.setPartWay(s, part, w.id, on); });
      });
      return h(doc, 'label', { class: 'lane-way' + (w.group === 'kept-off' ? ' kept-off' : ''), 'data-help': id }, [box, h(doc, 'span', { text: t(id) })]);
    }

    function drawSide(s, totals) {
      ui.clear(side);
      var pct = Math.round(totals.placed * 100);
      var meter = h(doc, 'div', { class: 'lane-meter', role: 'meter', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(pct), 'aria-label': t('lane.placed', { p: pct }) },
        [h(doc, 'span', { class: 'lane-meter-fill' })]);
      meter.firstChild.style.width = pct + '%';
      var card = [
        h(doc, 'div', { class: 'lane-card-title', text: t('lane.channel', { part: partName(totals.part) }) }),
        h(doc, 'div', { class: 'lane-placed', text: t('lane.placed', { p: pct }) }),
        meter,
        h(doc, 'p', { class: 'lane-note', text: totals.part === 'chords' ? t('lane.notes', { n: totals.notes }) : t('lane.notes.part', { n: totals.notes, part: partName(totals.part) }) })
      ];
      if (totals.dropped) {
        card.push(h(doc, 'p', { class: 'lane-note warn', text: t('lane.dropped', { n: totals.dropped, all: totals.all }) }));
        card.push(h(doc, 'button', {
          class: 'button lane-show-dropped', type: 'button', 'aria-pressed': String(showDropped), 'data-help': 'vc.show-dropped', text: t('lane.show-dropped'),
          on: {
            click: function () {
              showDropped = !showDropped;
              if (showDropped && totals.droppedAt.length) store.set({ position: totals.droppedAt[0], row: 0 });
              draw();
            }
          }
        }));
      } else showDropped = false;
      side.appendChild(h(doc, 'div', { class: 'lane-card fourth-card', 'data-help': 'room.fits' }, card));
      // The ways that act on the part chosen, as switched for it.
      var part = chosenPart();
      var all = model.partWays(s, part);
      var row = function (w) { return wayRow(w, part); };
      var free = all.filter(function (w) { return w.group === 'free'; });
      var off = all.filter(function (w) { return w.group === 'kept-off'; });
      var waysCard = [h(doc, 'div', { class: 'lane-card-title', text: t('lane.ways-for', { part: partName(part) }) })];
      if (!all.length) waysCard.push(h(doc, 'p', { class: 'lane-note', text: t('lane.ways-none', { part: partName(part) }) }));
      side.appendChild(h(doc, 'div', { class: 'lane-card lane-ways', 'data-part': part }, waysCard.concat(free.map(row))));
      if (off.length) {
        side.appendChild(h(doc, 'div', { class: 'lane-card' }, [
          h(doc, 'div', { class: 'lane-card-title', text: t('lane.kept-off') }),
          h(doc, 'p', { class: 'lane-note', text: t('lane.kept-off-note') })
        ].concat(off.map(row))));
      }
      side.appendChild(keepCard(s));
    }

    // "When space runs out, keep": the part order. Pro view drags it (or moves a part with its arrow
    // buttons), one undo step a move; Simple view keeps the order as it is.
    function keepCard(s) {
      var order = model.orderOf(s);
      var pro = store.state.view === 'pro';
      var dragged = null;
      var move = function (part, to) { store.edit(function (song) { return model.movePart(song, part, to); }); };
      var items = order.map(function (p, i) {
        var li = h(doc, 'li', { class: 'lane-order-item', 'data-part': p }, [h(doc, 'span', { class: 'lane-order-name', text: t('lane.order-item', { n: i + 1, part: partName(p) }) })]);
        if (!pro) return li;
        li.setAttribute('draggable', 'true');
        li.addEventListener('dragstart', function (ev) { dragged = p; if (ev.dataTransfer) { ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/plain', p); } });
        li.addEventListener('dragover', function (ev) { if (dragged !== null) { ev.preventDefault(); if (ev.dataTransfer) ev.dataTransfer.dropEffect = 'move'; } });
        li.addEventListener('drop', function (ev) { ev.preventDefault(); var from = dragged; dragged = null; if (from && from !== p) move(from, i); });
        li.addEventListener('dragend', function () { dragged = null; });
        var arrow = function (dir, label) {
          var to = i + dir;
          return h(doc, 'button', {
            class: 'lane-order-move', type: 'button', 'data-move': dir < 0 ? 'up' : 'down', disabled: to < 0 || to >= order.length,
            'aria-label': t(label, { part: partName(p) }), title: t(label, { part: partName(p) }),
            on: { click: function () { move(p, to); } }
          }, [ui.icon(doc, dir < 0 ? 'up' : 'down', 14)]);
        };
        li.appendChild(h(doc, 'span', { class: 'lane-order-moves' }, [arrow(-1, 'lane.order-up'), arrow(1, 'lane.order-down')]));
        return li;
      });
      return h(doc, 'div', { class: 'lane-card', 'data-help': 'vc.priority' }, [
        h(doc, 'div', { class: 'lane-card-title', text: t('lane.keep') }),
        h(doc, 'ol', { class: 'lane-order' + (pro ? ' movable' : '') }, items),
        h(doc, 'p', { class: 'lane-note', text: pro ? t('lane.order-note.pro') : t('lane.order-note') })
      ]);
    }

    function canAddSection(s) {
      var p = store.state.position;
      return !(s.sections || []).some(function (sec) { return p >= sec.from && p <= sec.to; });
    }
    function addSectionHere() {
      store.edit(function (s) {
        var n = (s.sections || []).length + 1;
        return model.addSection(s, store.state.position, t('lane.add-section.name', { n: n }));
      });
    }
    // A copy of the block that plays at `position`, straight after it, with a pattern of its own.
    function duplicateAt(position) {
      var sm = ui.songModel;
      if (!sm) return;
      var at = sm.blockAt(store.state.song, position);
      var made = -1;
      store.edit(function (s) { made = sm.copy(s, at, ''); return made >= 0; });
      if (made >= 0) {
        var b = sm.blocks(store.state.song)[made];
        if (b) store.set({ position: b.start, row: 0 });
      }
    }
    // The right-click menu of a box. Not offered, because the song has no such action: Transpose, Move to
    // channel, Let D borrow this space.
    // A box's own menu (interaction.md 1.5, section 2: Arrange, a box): Open in editor and Make unique
    // copy, then Play from here, the Edit menu's Duplicate and Delete (Cut, Copy and Paste of boxes wait
    // for choosing boxes), What is this?
    function openMenu(anchor, e, part, at) {
      var s = store.state.song;
      var sm = ui.songModel;
      var shared = s.positions.filter(function (p) { return p === s.positions[e.position]; }).length > 1;
      var blocks = sm ? sm.blocks(s).length : 0;
      // A box not chosen is chosen alone first: the Edit rows act on the chosen positions.
      if (posIa) posIa.chooseForMenu(e.position);
      ui.interact.openItemMenu(anchor, {
        label: t('lane.menu', { pos: hex2(e.position) }), at: at || null, view: posIa ? posIa.view : null,
        own: [
          { key: 'lane.menu.open', help: 'arrange.menu.open', run: function () { openNotes(e, part); } },
          { key: 'lane.menu.unique', help: 'arrange.menu.unique', run: shared ? function () { store.edit(function (song) { return model.makeUnique(song, e.position); }); } : null }
        ],
        play: posIa ? posIa.playRows(e.position) : [{ key: 'play.from-here', run: function () { ui.interact.playFrom(e.position, 0); } }],
        edit: posIa ? undefined : {
          duplicate: sm ? function () { duplicateAt(e.position); } : null,
          remove: blocks > 1 ? function () { store.edit(function (song) { return sm.remove(song, sm.blockAt(song, e.position)); }); } : null
        },
        editWords: { duplicate: 'lane.menu.duplicate', remove: 'lane.menu.delete' }
      });
    }
    // Open in editor, and a double click on a box (section 2: opens its notes).
    function openNotes(e, part) { store.set({ stage: 'write', part: part, position: e.position, row: 0, note: null, start: false }); }

    // The position cells grow to fill the lane: from 40 px to the board's 46 px, times the zoom (1.7).
    var zoom = 1;
    function avail() { return scroll.clientWidth - 190 - 12; }
    function fitted() {
      var n = Math.max(1, store.state.song.positions.length);
      var w = avail() > 0 ? Math.floor((avail() - (n - 1) * 2) / n) : 46;
      return Math.max(40, Math.min(46, w));
    }
    function fit() {
      cellPlaces = null;
      var w = fitted() * zoom;
      board.style.setProperty('--cell-w', w.toFixed(2) + 'px');
      movePlayhead(store.state);
    }

    // The line over the positions: at the position and row being played, or at the cursor when stopped.
    // The positions' places are measured once for each drawing and zoom, not each frame; while the
    // song plays the board keeps the line in sight (UIX-028).
    var cellPlaces = null;
    var follow = ui.follower(scroll, true, doc.defaultView);
    function movePlayhead(state) {
      var playing = state.playing && state.playPosition !== null && state.playPosition !== undefined;
      var pos = playing ? state.playPosition : state.position, row = playing ? (state.playRow || 0) : (state.row || 0);
      if (!cellPlaces) cellPlaces = Array.prototype.map.call(board.querySelectorAll('.lane-ruler .lane-pos'), function (c) { return { left: c.offsetLeft, width: c.offsetWidth }; });
      var on = cellPlaces.length > 0 && pos >= 0 && pos < cellPlaces.length;
      playhead.hidden = !on;
      if (!on) return;
      var rows = (state.song.patterns[state.song.positions[pos]] || { rows: 1 }).rows || 1;
      var cell = cellPlaces[pos];
      var x = cell.left + cell.width * Math.min(1, row / rows);
      playhead.style.left = x + 'px';
      if (playing && ui.following(state)) follow.keep(x, x + 2);
    }
    // A hand move while the song plays pauses following (UIX-028); a drag is an edit and does not.
    ui.onHandScroll(scroll, function () { ui.pauseFollow(store); }, { touch: function () { return !ui.interact.dragging(); } });

    function update(state, changed) {
      var all = !changed;
      var has = function (k) { return all || changed.indexOf(k) !== -1; };
      if (stale || has('song') || has('position') || has('partListening') || has('part') || has('view')) { draw(); return; }
      if (has('playing') || has('playPosition') || has('playRow') || has('row')) movePlayhead(state);
    }

    if (doc.defaultView) doc.defaultView.addEventListener('resize', function () { if (!stale && scroll.clientWidth) fit(); });
    // Zoom (1.7): wider or narrower boxes along the song; the wheel runs along the song; Fit shows it whole.
    ui.interact.attachZoom('arrange', {
      scroller: scroll, axis: 'x', wheel: 'x', min: 0.25, max: 8,
      get: function () { return zoom; },
      set: function (z) { zoom = z; fit(); },
      lead: function () {
        var c = board.querySelector('.lane-ruler .lane-pos');
        return c ? c.getBoundingClientRect().left - scroll.getBoundingClientRect().left + scroll.scrollLeft : 0;
      },
      fitZoom: function () {
        var n = Math.max(1, store.state.song.positions.length);
        return Math.min(1, Math.max(1, avail() - (n - 1) * 2) / (n * fitted()));
      }
    });

    return { element: element, update: update, stale: function () { stale = true; } };
  }

  ui.createLanes = createLanes;
})();
