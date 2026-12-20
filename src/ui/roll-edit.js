// SPDX-License-Identifier: GPL-3.0-or-later
// Note editing shared by the Pro piano roll and the Timeline roll (interaction.md
// 1.1 to 1.14 and section 2, "Pro piano roll, Timeline roll"): a click on empty
// space adds a note in the roll's column (a drag draws its length); click,
// Shift, Ctrl and Shift+drag choose; a drag moves (Ctrl copies, Alt frees the
// snap, Esc cancels); the right end changes length; the shared layer's keys cut,
// copy, paste, duplicate, delete, nudge and transpose; each note has its menu;
// a double click on a note takes it out. The notes are the block's cells
// (core.channelParts.columnNotes): a note lasts until the next note or off in its
// column; a moved note carries its sound, volume and effects; each change is one
// undo step. Each roll draws its own notes and says where things are on it; this
// helper does the rest.
//
//   App.ui.rollEdit(doc, store, a) -> editor. a: {
//     view: the shared layer's name ('pro-roll', 'timeline-roll'), or null,
//     menuView: the item menus' view name,
//     root: the view's element (the keys go to it), focus: the element given
//       the keyboard on a press, field: the element pressed on, grid: the
//       element the notes are drawn in (ghosts and the box go there),
//     columns(pattern) -> the columns the roll shows (channel numbers, 'virtual'),
//     target() -> the column a click adds to,
//     at(event) -> { row, exact, note } under the pointer, or null off the rows,
//     px() -> { step, note }: a row's width and a semitone's height in pixels,
//     place(el, row, note, length): sets a note element's place and size,
//     ghost(col, row, note, length) -> a new element showing a note to be added,
//     ghostClass, endClass: the class names of a ghost and a note's right end,
//     redraw(): draws the roll again from the store,
//     linked() -> false where the cursor does not follow the roll,
//     cursor(x): puts the cursor on a note { col, n } (else on its row and column),
//     hear(cell, col): sounds a note (the roll's onNote),
//     refuse(add) -> true where a note may not be added there (the roll says why),
//     swipes() -> true where a drag on empty space turns the page, swipe(dx),
//     zoomTo(): the roll's zoom attachment is its own
//   }
//   editor: { read(song, pattern, key) -> { cols, all }, drawn(x, el, width),
//     bars(), chosen(), setChosen(ids), idOf(col, row), noteOf(id),
//     rulerMenus(ruler, stepSelector) }
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  var DRAG_PX = 4;    // a mouse press moved this far is a drag [A]
  var EDGE_PX = 6;    // the right end of a note that changes its length, at most [A: as the Simple roll's handle]

  var CP = function () { return App.core.channelParts; };
  function colKey(col) { return col === 'virtual' ? 'v' : String(col); }
  function idOf(col, row) { return colKey(col) + ':' + row; }
  function rank(c) { return c === 'virtual' ? 99 : c; }
  // The block's index where it is a block of parts (every-view.md 2.2), else -1.
  function partsBlock(song, pattern) {
    var at = song.patterns.indexOf(pattern);
    return at >= 0 && App.core.blockKind && App.core.partColumns && App.core.blockKind(song, at) === 'parts' ? at : -1;
  }
  var MAIN = function (col) { return typeof col === 'number' && col >= 0 && col < 3; };
  // A main channel of a block of parts, as notes: its heard pieces with a
  // pitch (core.partColumns.heard; a drum has none), each from its step to
  // the first step at or after its end; a chord's head drawn as every note
  // of the chord at its own pitch. Each carries `piece` (its role, its part
  // and written key) and where it was (`orig`), so an edit is written back
  // to the part note it came from (core.partColumns.write); only heads (and
  // the counter line's notes) are edited, the rest are drawn.
  function heardNotes(song, at, col) {
    var parts = song.patterns[at].parts || {};
    var out = [];
    App.core.partColumns.heard(song, at).pieces.forEach(function (p) {
      if (p.channel !== col || p.note === null || p.note === undefined) return;
      var notes = [p.note];
      var chord = p.role === 'head' && p.source && p.source.part === 'chords' && Array.isArray(p.source.indexes);
      if (chord) {
        notes = [];
        p.source.indexes.forEach(function (i) { var n = (parts.chords || [])[i]; if (n && notes.indexOf(n.note) === -1) notes.push(n.note); });
        notes.sort(function (a, b) { return a - b; });
      }
      var length = Math.max(1, p.rowEnd - p.row);
      var part = p.source ? p.source.part : null;
      notes.forEach(function (note, k) {
        var n = { row: p.row, length: length, note: note, id: colKey(col) + ':' + p.row + ':' + p.key + ':' + note,
          piece: { role: p.role, part: part, key: p.key, chord: chord, lowest: k === 0 }, edits: p.role === 'head' || p.role === 'counter' };
        n.orig = { row: n.row, length: n.length, note: n.note };
        out.push(n);
      });
    });
    // Cells typed in the main channels of a block of parts are stored but never heard (every-view.md 4.9):
    // drawn as outlines, so nothing stored is hidden; they are not edited here.
    CP().columnNotes(song, song.patterns[at], col).forEach(function (c) {
      var n = { row: c.row, length: c.length, note: c.note, id: colKey(col) + ':' + c.row, piece: { role: 'unheard', part: null, key: null, chord: false }, edits: false };
      n.orig = { row: n.row, length: n.length, note: n.note };
      out.push(n);
    });
    return out;
  }
  // Every column's notes: { cols: { col: [note] }, all: [{ id, col, n }] in time order }.
  function readNotes(song, pattern, order) {
    var cols = {}, all = [];
    var at = partsBlock(song, pattern);
    order.forEach(function (col) {
      cols[col] = at >= 0 && MAIN(col) ? heardNotes(song, at, col) : CP().columnNotes(song, pattern, col);
      cols[col].forEach(function (n) { all.push({ id: n.id || idOf(col, n.row), col: col, n: n }); });
    });
    all.sort(function (x, y) { return x.n.row - y.n.row || rank(x.col) - rank(y.col); });
    return { cols: cols, all: all };
  }
  // Two notes may not start on one row of a column.
  function clashFree(list) {
    var seen = {};
    for (var i = 0; i < list.length; i++) { if (seen[list[i].row]) return false; seen[list[i].row] = true; }
    return true;
  }
  // The grid column of a channel's first column, or of the virtual channel (after every column).
  function gridIndex(song, col) {
    var cols = App.core.gridColumns(song);
    if (col === 'virtual') return cols.length;
    for (var i = 0; i < cols.length; i++) if (cols[i].channel === col && cols[i].column === 0) return i;
    return col;
  }

  function rollEdit(doc, store, a) {
    var h = ui.h, t = ui.t;
    var ia = ui.interact;
    var grid = a.grid, field = a.field;
    var linked = a.linked || function () { return true; };
    var shown = { cols: {}, all: [] };
    var bars = [];
    var chosen = [];        // the ids chosen (interaction.md 1.1)
    var anchor = null;      // where a Shift range starts
    var lastLength = null;  // the length a click adds (1.11: the last length used)
    var placeKey = null;

    function song() { return store.state.song; }
    // The instrument a note's own cell names (by sample or by id, FMT-033), or undefined.
    function ownInstrument(n) { return n && n.own ? App.core.cellInstrument(song(), n.own) : undefined; }
    function pi() { return store.patternIndex(); }
    function rowsOf() { return store.pattern().rows; }

    function read(sg, pattern, key) {
      shown = readNotes(sg, pattern, a.columns(pattern));
      if (key !== placeKey) { chosen = []; anchor = null; placeKey = key; }
      chosen = chosen.filter(function (id) { return !!noteOf(id); });
      bars = [];
      return shown;
    }
    // A note drawn: its element, its right end and its chosen mark.
    function drawn(x, el, w) {
      el.setAttribute('data-ia-item', x.id);
      // The right end: a drag there changes the length (1.2). On a short note it is a quarter of the
      // note, so the rest of it still moves.
      if (w >= 8) el.appendChild(h(doc, 'span', { class: a.endClass, 'aria-hidden': 'true', style: 'width:' + Math.max(3, Math.min(EDGE_PX, Math.floor(w / 4))) + 'px' }));
      if (chosen.indexOf(x.id) !== -1) el.classList.add('chosen');
      bars.push({ x: x, element: el });
    }

    // ---- choosing (interaction.md 1.1)
    function orderIds() { return shown.all.map(function (x) { return x.id; }); }
    function noteOf(id) { for (var i = 0; i < shown.all.length; i++) if (shown.all[i].id === id) return shown.all[i]; return null; }
    function elOf(id) { return grid.querySelector('[data-ia-item="' + id + '"]'); }
    function setChosen(ids) {
      chosen = ids.filter(function (id, i) { return ids.indexOf(id) === i && noteOf(id); });
      bars.forEach(function (b) { b.element.classList.toggle('chosen', chosen.indexOf(b.x.id) !== -1); });
      if (ia.refreshZoomTools) ia.refreshZoomTools();
    }
    function chosenNotes() { return chosen.map(noteOf).filter(Boolean); }
    // The cursor goes to a note (the shared cursor: the tracker and the score follow it).
    function cursorTo(x) {
      if (!linked()) return;
      if (a.cursor) { a.cursor(x); return; }
      store.set({ row: x.n.row, channel: gridIndex(song(), x.col) });
    }
    // Every click that can sound does (1.9): a note with its own sound.
    function hear(col, n) {
      if (!a.hear || !ia.hearing() || store.state.playing) return;
      var cell = Object.assign({}, n.own || {}, { note: n.note });
      delete cell.effects;
      a.hear(cell, col, { position: store.state.position, row: n.row });
    }

    // ---- writing: one undo step for each change. change(cols) changes the columns' notes (the song's
    // own copy) and returns the ids to choose after, or false to change nothing.
    function editNotes(change) {
      if (partsBlock(song(), store.pattern()) >= 0) return editParts(change);
      var index = pi();
      var after = null;
      var done = store.edit(function (s) {
        var p = s.patterns[index];
        var cols = readNotes(s, p, a.columns(p)).cols;
        if (!cols.virtual) cols.virtual = [];
        var ids = change(cols, p);
        if (ids === false) return false;
        var rows = p.rows;
        var keys = Object.keys(cols);
        // Checked before anything is written: every note in the block, no two on one row of a column.
        var ok = keys.every(function (k) {
          return clashFree(cols[k]) && cols[k].every(function (n) { return n.row >= 0 && n.row < rows && n.length >= 1 && n.note >= App.core.NOTE_MIN && n.note <= App.core.NOTE_MAX; });
        });
        if (!ok) return false;
        keys.forEach(function (k) {
          cols[k].forEach(function (n) { n.length = Math.min(n.length, rows - n.row); });
          CP().writeColumn(s, p, k === 'virtual' ? 'virtual' : Number(k), cols[k]);
        });
        after = ids;
        return true;
      }, { patterns: [index] });
      if (!done) return false;
      a.redraw();
      setChosen(after || []);
      return true;
    }
    // The same change on a block of parts (every-view.md 3.3, 5): the main
    // channels' notes as read (heardNotes) are changed as in a block of
    // cells, and each change is written back to the part note it names, in
    // one undo step: a note taken out, moved (a chord once, by its lowest
    // note), lengthened, or added (into the channel's home part). The extra
    // columns and the virtual channel are cells, written as cells. Where a
    // note lands on another channel, or is not heard, the status line says
    // so and an outline stays where it was drawn.
    function editParts(change) {
      var index = pi();
      var after = null;
      var said = [];
      var done = store.edit(function (s) {
        var p = s.patterns[index];
        var cols = readNotes(s, p, a.columns(p)).cols;
        if (!cols.virtual) cols.virtual = [];
        var before = {};
        Object.keys(cols).forEach(function (k) { before[k] = cols[k].slice(); });
        var ids = change(cols, p);
        if (ids === false) return false;
        var rows = p.rows;
        var outs = [], moves = [], adds = [];
        var cellCols = Object.keys(cols).filter(function (k) { return !MAIN(k === 'virtual' ? k : Number(k)); });
        if (!cellCols.every(function (k) { return clashFree(cols[k]); })) return false;
        Object.keys(cols).forEach(function (k) {
          var ch = Number(k);
          if (!MAIN(ch)) return;
          var seen = {};
          before[k].forEach(function (n) {
            if (cols[k].indexOf(n) !== -1 || !n.edits) return;
            outs.push({ kind: 'delete', channel: ch, row: n.orig.row, note: n.piece.chord ? n.orig.note : undefined });
          });
          cols[k].forEach(function (n) {
            if (before[k].indexOf(n) === -1) {
              if (n.row >= 0 && n.row < rows) adds.push({ kind: 'add', channel: ch, row: n.row, length: Math.max(1, Math.min(n.length, rows - n.row)), note: n.note });
              return;
            }
            if (!n.edits || seen[n.piece.key]) return;
            var moved = n.row !== n.orig.row || n.note !== n.orig.note;
            var longer = n.length !== n.orig.length;
            if (!moved && !longer) return;
            seen[n.piece.key] = true;
            if (moved) moves.push({ kind: 'move', channel: ch, row: n.orig.row, to: { channel: ch, row: Math.max(0, Math.min(rows - 1, n.row)), note: n.note }, length: longer ? n.length : null });
            else moves.push({ kind: 'length', channel: ch, row: n.row, length: Math.max(1, Math.min(n.length, rows - n.row)) });
          });
        });
        var wrote = false;
        outs.concat(moves, adds).forEach(function (op) {
          var r = App.core.partColumns.write(s, index, op, { lastPart: store.state.lastPart });
          wrote = true;
          if (op.kind === 'move' && op.length) App.core.partColumns.write(s, index, { kind: 'length', channel: r.landed && r.landed.channel !== null ? r.landed.channel : op.to.channel, row: op.to.row, length: op.length });
          if (r.notice) said.push({ op: op, r: r });
          else if (r.landed && r.landed.channel !== op.channel && op.kind !== 'delete') said.push({ op: op, r: r, landed: true });
        });
        cellCols.forEach(function (k) {
          var same = JSON.stringify(before[k]) === JSON.stringify(cols[k]);
          if (same) return;
          cols[k].forEach(function (n) { n.length = Math.min(n.length, rows - n.row); });
          CP().writeColumn(s, p, k === 'virtual' ? 'virtual' : Number(k), cols[k]);
          wrote = true;
        });
        if (!wrote) return false;
        after = ids;
        return true;
      }, { patterns: [index] });
      if (!done) return false;
      a.redraw();
      setChosen(after || []);
      landedSay(said);
      return true;
    }
    // Where an edit landed elsewhere (every-view.md 5): the status line (a
    // stand-in until help text words it) and an outline where it was drawn.
    function landedSay(said) {
      if (!said.length) return;
      var x = said[said.length - 1];
      var id = x.landed ? 'landed' : x.r.notice;
      var heardOn = x.r.landed && x.r.landed.channel !== null && x.r.landed.channel !== undefined ? ui.channelModel.letter(x.r.landed.channel) : '';
      store.set({ notice: ui.t(ui.hasString('every-view.' + id) ? 'every-view.' + id : 'every-view.landed', { channel: heardOn, part: x.r.landed ? x.r.landed.part : '' }) });
      said.forEach(function (y) {
        var op = y.op;
        if (op.kind !== 'add' && op.kind !== 'move') return;
        var row = op.kind === 'add' ? op.row : op.to.row;
        var note = op.kind === 'add' ? op.note : op.to.note;
        var g = a.ghost(op.channel, row, note, op.length || 1);
        g.classList.add('roll-landed-ghost');
        if (heardOn) g.setAttribute('data-lands', heardOn);
        g.setAttribute('aria-hidden', 'true');
        grid.appendChild(g);
      });
    }
    function find(cols, x) {
      var list = cols[x.col] || [];
      for (var i = 0; i < list.length; i++) if (x.n.id !== undefined ? list[i].id === x.n.id : list[i].row === x.n.row) return list[i];
      return null;
    }
    // Moves (or copies) the chosen notes by rows and semitones, and changes their lengths.
    function shiftChosen(dRow, dNote, dLen, copy) {
      var list = chosenNotes();
      if (!list.length) return false;
      if (!dRow && !dNote && !dLen && !copy) return true;
      var done = editNotes(function (cols) {
        var ids = [];
        list.forEach(function (x) {
          var n = find(cols, x);
          if (!n) return;
          var target = copy ? { row: n.row, length: n.length, note: n.note, own: n.own } : n;
          target.row += dRow;
          target.note += dNote;
          target.length += dLen;
          if (copy) cols[x.col].push(target);
          ids.push(idOf(x.col, target.row));
        });
        return ids;
      });
      if (done && (dNote || ((dLen || copy) && list.length === 1))) {
        var first = noteOf(chosen[0]);
        if (first) hear(first.col, first.n);
      }
      if (done && dLen && list.length === 1) { var nn = noteOf(chosen[0]); if (nn) lastLength = nn.n.length; }
      return done;
    }
    function snapUnit() { return ia.snapSize(song(), store.state.snap); }
    // Adds notes ({ col, row, length, note, own }) as one step and chooses them. A note on the row of
    // another in its column, or past the block's end, is left out (a column holds one note at a time).
    function addNotes(list) {
      var rows = rowsOf();
      var keep = list.filter(function (x) { return x.row >= 0 && x.row < rows && x.length >= 1; });
      if (!keep.length) return false;
      var added = [];
      var done = editNotes(function (cols) {
        var ids = [];
        keep.forEach(function (x) {
          var col = cols[x.col] = cols[x.col] || [];
          if (col.some(function (n) { return n.row === x.row; })) return;
          var n = { row: x.row, length: Math.min(x.length, rows - x.row), note: x.note };
          if (x.own) n.own = x.own;
          else { n.pick = true; n.sample = store.state.instrument; }
          col.push(n);
          ids.push(idOf(x.col, x.row));
          added.push(x);
        });
        return ids.length ? ids : false;
      });
      if (done && added[0]) hear(added[0].col, Object.assign({ own: added[0].own || { sample: store.state.instrument } }, added[0]));
      return done;
    }
    function removeChosen() {
      var list = chosenNotes();
      if (!list.length) return false;
      return editNotes(function (cols) {
        list.forEach(function (x) {
          var n = find(cols, x);
          if (n) cols[x.col].splice(cols[x.col].indexOf(n), 1);
        });
        return [];
      });
    }
    function copyChosen() {
      var list = chosenNotes();
      if (!list.length) return null;
      var first = Math.min.apply(null, list.map(function (x) { return x.n.row; }));
      return { kind: 'notes', data: { notes: list.map(function (x) {
        return { row: x.n.row - first, length: x.n.length, note: x.n.note, column: x.col, own: x.n.own };
      }) } };
    }
    // Pasted notes go into the column the user has chosen (the roll's own), not the column they were
    // copied from (EDT-026, 'Where a paste lands').
    function pasteAt(notes, row) {
      var col = a.target();
      return addNotes(notes.map(function (n) {
        return { col: col, row: row + n.row, length: n.length, note: n.note, own: n.own };
      }));
    }

    // ---- the pointer: add, choose, move, copy, change length, box (1.1, 1.2, 1.11)
    var press = null;   // { kind: 'note' | 'add' | 'box', ... }
    var drag = null;    // the shared layer's drag session
    var ghosts = [];
    var boxEl = h(doc, 'div', { class: 'ia-box roll-edit-box', 'aria-hidden': 'true' });
    var justAdded = null;
    function clearGhosts() {
      ghosts.forEach(function (g) { if (g.parentNode) g.parentNode.removeChild(g); });
      ghosts = [];
      bars.forEach(function (b) { b.element.classList.remove('dragging'); });
      if (boxEl.parentNode) boxEl.parentNode.removeChild(boxEl);
    }
    function endPress() {
      clearGhosts();
      if (drag) drag.end();
      drag = null;
      press = null;
    }
    function startDrag(e, kind) {
      drag = ia.beginDrag({ kind: kind, copies: kind === 'move', cancel: function () { drag = null; press = null; clearGhosts(); } });
      drag.update(e);
    }
    // The change a drag asks for so far: rows along, semitones across, snapped unless Alt is held.
    function dragChange(e) {
      var px = a.px();
      var unit = drag && drag.free() ? 1 : snapUnit();
      var dx = (e.clientX - press.x) / px.step;
      return { rows: Math.round(dx / unit) * unit, notes: -Math.round((e.clientY - press.y) / px.note) };
    }
    // Would the chosen notes fit there? (inside the block, not on another note's row in their column)
    function fits(dRow, dNote, dLen, copy) {
      var rows = rowsOf();
      var list = chosenNotes();
      var byCol = {};
      Object.keys(shown.cols).forEach(function (k) { byCol[k] = shown.cols[k].map(function (n) { return n.row; }); });
      if (!copy) list.forEach(function (x) { var l = byCol[x.col]; l.splice(l.indexOf(x.n.row), 1); });
      var ok = true;
      list.forEach(function (x) {
        var r = x.n.row + dRow, len = x.n.length + dLen, nt = x.n.note + dNote;
        if (r < 0 || r >= rows || len < 1 || nt < App.core.NOTE_MIN || nt > App.core.NOTE_MAX) ok = false;
        var l = byCol[x.col] = byCol[x.col] || [];
        if (l.indexOf(r) !== -1) ok = false;
        l.push(r);
      });
      return ok;
    }
    function showDrag(e) {
      var c = dragChange(e);
      var copy = press.kind === 'note' && drag.copy();
      var resize = press.edge;
      var dRow = resize ? 0 : c.rows, dNote = resize ? 0 : c.notes, dLen = resize ? c.rows : 0;
      press.change = { dRow: dRow, dNote: dNote, dLen: dLen, copy: copy };
      drag.blocked(!fits(dRow, dNote, dLen, copy));
      clearGhosts();
      chosenNotes().forEach(function (x) {
        var el = elOf(x.id);
        if (!el) return;
        if (!copy) el.classList.add('dragging');
        var g = el.cloneNode(true);
        g.classList.add(a.ghostClass);
        g.classList.remove('selected');
        g.removeAttribute('data-ia-item');
        a.place(g, x.n.row + dRow, x.n.note + dNote, x.n.length + dLen);
        grid.appendChild(g);
        ghosts.push(g);
      });
    }
    function showAdd(e) {
      var add = press.add;
      var rows = rowsOf();
      var unit = e.altKey ? 1 : snapUnit();
      var pt = a.at(e, true);
      if (!pt) return;
      var len = Math.max(1, Math.ceil((pt.exact - add.row) / unit) * unit);
      add.length = Math.min(len, rows - add.row);
      clearGhosts();
      var g = a.ghost(add.col, add.row, add.note, add.length);
      g.classList.add(a.ghostClass);
      grid.appendChild(g);
      ghosts.push(g);
    }
    function showBox(e) {
      var b = grid.getBoundingClientRect();
      var x0 = Math.min(press.x, e.clientX), x1 = Math.max(press.x, e.clientX), y0 = Math.min(press.y, e.clientY), y1 = Math.max(press.y, e.clientY);
      if (!boxEl.parentNode) grid.appendChild(boxEl);
      boxEl.style.left = (x0 - b.left) + 'px'; boxEl.style.top = (y0 - b.top) + 'px';
      boxEl.style.width = (x1 - x0) + 'px'; boxEl.style.height = (y1 - y0) + 'px';
      var inside = [];
      bars.forEach(function (bar) {
        var r = bar.element.getBoundingClientRect();
        if (r.right >= x0 && r.left <= x1 && r.bottom >= y0 && r.top <= y1) inside.push(bar.x.id);
      });
      setChosen(ia.boxPick(press.before, inside, press.addTo));
    }

    field.addEventListener('pointerdown', function (e) {
      // A second finger is a pinch or a two-finger move (the shared layer's).
      if (e.isPrimary === false) { if (press) endPress(); return; }
      if (e.button !== 0 || press) return;
      var itemEl = e.target && e.target.closest ? e.target.closest('[data-ia-item]') : null;
      if (itemEl && !grid.contains(itemEl)) itemEl = null;
      var pt = a.at(e);
      if (!itemEl && !pt) return;
      var focus = a.focus || a.root;
      if (doc.activeElement !== focus && !(itemEl && doc.activeElement === itemEl)) focus.focus({ preventScroll: true });
      if (itemEl) {
        var id = itemEl.getAttribute('data-ia-item');
        var x = noteOf(id);
        if (!x) return;
        var mode = ia.how(e, ia.chooseOn());
        if (mode === 'range') {
          var r = ia.pick(orderIds(), chosen, anchor, id, 'range');
          anchor = r.anchor;
          setChosen(r.chosen);
          return;
        }
        var was = chosen.indexOf(id) !== -1;
        if (!was) {
          if (mode === 'toggle') setChosen(chosen.concat([id])); else setChosen([id]);
          anchor = id;
        }
        press = { kind: 'note', id: id, x: e.clientX, y: e.clientY, was: was, mode: mode, pointer: e.pointerId, type: e.pointerType,
          edge: !!(e.target.closest && e.target.closest('.' + a.endClass)) };
        // Alt+click takes the note's sound for the next notes (1.10).
        if (e.altKey && typeof ownInstrument(x.n) === 'number') store.set({ instrument: ownInstrument(x.n) });
        if (!was || mode === 'only') hear(x.col, x.n);
        cursorTo(x);
      } else if (e.shiftKey) {
        press = { kind: 'box', x: e.clientX, y: e.clientY, before: chosen.slice(), addTo: !!(e.ctrlKey || e.metaKey), pointer: e.pointerId, type: e.pointerType };
      } else {
        var unit = snapUnit();
        var row = e.altKey ? pt.row : Math.floor(pt.row / unit) * unit;
        var len = lastLength || unit;
        press = { kind: 'add', x: e.clientX, y: e.clientY, pointer: e.pointerId, type: e.pointerType, swipe: !!(a.swipes && a.swipes()),
          add: { col: a.target(), row: row, note: pt.note, length: Math.min(len, rowsOf() - row) } };
      }
      try { field.setPointerCapture(e.pointerId); } catch { /* an old browser */ }
      e.preventDefault();
    });
    field.addEventListener('pointermove', function (e) {
      if (!press || e.pointerId !== press.pointer) return;
      var far = Math.hypot(e.clientX - press.x, e.clientY - press.y) > (press.type === 'mouse' ? DRAG_PX : (ui.TOUCH_SLOP || 10));
      if (!press.started) {
        if (!far) return;
        press.started = true;
        if (press.kind === 'note') startDrag(e, press.edge ? 'resize' : 'move');
      }
      if (press.kind === 'note') { if (drag) { drag.update(e); showDrag(e); } }
      else if (press.kind === 'add') { if (!press.swipe) showAdd(e); }
      else showBox(e);
    });
    function lift(e) {
      if (!press || e.pointerId !== press.pointer) return;
      var p = press;
      if (e.type === 'pointercancel') { endPress(); return; }
      if (p.kind === 'note' && p.started && drag && p.change) {
        var c = p.change;
        var ok = !drag.isBlocked;
        endPress();
        if (ok) shiftChosen(c.dRow, c.dNote, c.dLen, c.copy);
        return;
      }
      endPress();
      if (p.kind === 'note' && !p.started) {
        // A plain click on a note of a choice chooses it alone; Ctrl takes a chosen note out (1.1).
        if (p.was && p.mode === 'toggle') { var r = ia.pick(orderIds(), chosen, anchor, p.id, 'toggle'); anchor = r.anchor; setChosen(r.chosen); }
        else if (p.was && p.mode === 'only' && chosen.length > 1) setChosen([p.id]);
      } else if (p.kind === 'add') {
        // Where a drag on empty space turns the page (a tablet's one bar), a sideways drag does that.
        if (p.swipe && p.started) {
          var dx = e.clientX - p.x;
          if (Math.abs(dx) > (ui.TOUCH_SLOP || 10) && a.swipe) a.swipe(dx);
          return;
        }
        var add = p.add;
        if (a.refuse && a.refuse(add)) return;
        if (addNotes([add])) {
          if (p.started) lastLength = add.length;
          justAdded = { id: idOf(add.col, add.row), at: Date.now() };
          cursorTo({ col: add.col, n: { row: add.row } });
        }
      }
    }
    field.addEventListener('pointerup', lift);
    field.addEventListener('pointercancel', lift);
    field.addEventListener('lostpointercapture', function (e) { if (press && e.pointerId === press.pointer && press.started) lift({ type: 'pointercancel', pointerId: e.pointerId }); });

    // ---- the item menus and the double click (1.5, section 2: as the Simple roll, plus Effect and Sound
    // and ornament)
    function itemAt(target, e) {
      var el = target && target.closest ? target.closest('[data-ia-item]') : null;
      if (el && grid.contains(el)) return { el: el, id: el.getAttribute('data-ia-item') };
      if (!e || !e.clientX) return null;
      var pt = a.at(e);
      if (!pt) return null;
      return { el: grid, empty: true, row: Math.floor(pt.row / snapUnit()) * snapUnit() };
    }
    // Make a sound from these (SND-029): the chosen notes, one after another, as one looping instrument.
    function makeFromChosen() {
      var list = chosenNotes().filter(function (y) { return y.col !== 'virtual'; });
      if (!list.length) return;
      var sg = song();
      var sampleOf = function (y) { return typeof ownInstrument(y.n) === 'number' ? ownInstrument(y.n) : (store.state.instrument || 0); };
      var first = list[0];
      var named = App.core.instrumentOf(sg, sampleOf(first));
      var letter = typeof first.col === 'number' ? String.fromCharCode(65 + first.col) : '';
      ia.soundTool('fromNotes', {
        doc: doc, store: store, view: 'pro', partName: (named && named.name) || letter, ch: letter,
        items: list.map(function (y) {
          return { note: y.n.note, row: y.n.row, length: y.n.length, level: y.n.own && typeof y.n.own.volume === 'number' ? y.n.own.volume : 15, instrument: sampleOf(y) };
        })
      });
    }
    function openNoteMenu(c, at) {
      var view = a.menuView;
      if (c.empty) {
        var notes = ia.notesOf(ia.latest());
        ia.openItemMenu(grid, {
          view: view, edit: false, at: at, help: grid,
          own: [
            { key: 'menu.item.edit.paste', cmd: 'paste-here', run: notes && notes.length ? function () { pasteAt(notes, c.row); } : null },
            { key: 'edit.select-all', run: shown.all.length ? function () { setChosen(orderIds()); } : null }
          ],
          play: ia.playRows({ view: view, here: { position: store.state.position, row: c.row } })
        });
        return;
      }
      var x = noteOf(c.id);
      if (!x) return;
      if (chosen.indexOf(c.id) === -1) { setChosen([c.id]); anchor = c.id; }
      cursorTo(x);
      var one = chosen.length === 1;
      var el = elOf(c.id) || c.el;
      var inspect = function (fieldName) {
        return function () {
          store.set({ row: x.n.row, channel: gridIndex(song(), x.col), field: fieldName });
          store.set({ panels: { right: 'docked' } });
        };
      };
      ia.openItemMenu(el, {
        view: view, at: at,
        own: [
          { key: 'note.length.shorter', run: one && x.n.length > 1 ? function () { shiftChosen(0, 0, -1, false); } : null },
          { key: 'note.length.longer', run: one && x.n.row + x.n.length < rowsOf() ? function () { shiftChosen(0, 0, 1, false); } : null },
          { key: 'pick.sound', run: typeof ownInstrument(x.n) === 'number' ? function () { store.set({ instrument: ownInstrument(x.n) }); } : null },
          { key: 'proroll.effect', cls: 'proroll-effect', run: one && x.col !== 'virtual' ? inspect('effect') : null },
          { key: 'proroll.sound', cls: 'proroll-sound', run: one && x.col !== 'virtual' ? inspect('instrument') : null },
          { key: 'fromnotes.menu', run: chosenNotes().some(function (y) { return y.col !== 'virtual'; }) ? makeFromChosen : null }
        ],
        play: ia.playRows({ view: view, here: { position: store.state.position, row: x.n.row } })
      });
    }
    ia.attachMenus(grid, {
      view: a.menuView, pressDouble: true,
      itemAt: itemAt,
      menu: function (c, e) { openNoteMenu(c, e && e.clientX ? { x: e.clientX, y: e.clientY } : null); return null; },
      // A double click on a note takes it out; on an empty step it adds a note, as a click.
      main: function (c) {
        if (c.empty) return false;
        if (justAdded && justAdded.id === c.id && Date.now() - justAdded.at < 800) { justAdded = null; return false; }
        if (press) endPress();
        setChosen([c.id]);
        removeChosen();
        return true;
      },
      current: function () { var x = chosenNotes()[0]; return x ? { el: elOf(x.id), id: x.id } : null; }
    });
    // The ruler's menu (as the Simple roll's): loop ends and Play from here.
    function rulerMenus(ruler, stepSelector) {
      ia.attachMenus(ruler, {
        view: '',
        itemAt: function (target) { var el = target && target.closest ? target.closest(stepSelector) : null; return el ? { el: el, step: Number(el.getAttribute('data-row')) } : null; },
        menu: function (c) {
          var position = store.state.position;
          var lp = ui.loopPlaces;
          return {
            label: t('loop.menu'), edit: false, help: ruler,
            own: lp ? [
              { key: 'loop.start-row', run: function () { lp.apply(store, function (sg) { return lp.startAt(sg, position, c.step); }); } },
              { key: 'loop.end-row', run: function () { lp.apply(store, function (sg) { return lp.endAfter(sg, position, c.step); }); } }
            ] : [],
            play: ia.playRows({ here: { position: position, row: c.step } })
          };
        }
      });
    }

    // ---- the shared layer: keys, the clipboard, the probe (interaction.md 1.1 to 1.4)
    if (a.view) {
      ia.register(a.view, {
        root: a.root, axis: 'x', drawsOnClick: true,
        span: function () {
          var list = chosenNotes();
          if (!list.length) return null;
          var lo = Math.min.apply(null, list.map(function (x) { return x.n.row; }));
          var hi = Math.max.apply(null, list.map(function (x) { return x.n.row + x.n.length - 1; }));
          return { fromPosition: store.state.position, fromRow: lo, toPosition: store.state.position, toRow: Math.min(hi, rowsOf() - 1) };
        },
        probe: function () {
          return {
            axis: 'x', unit: snapUnit(), step: a.px().step,
            items: shown.all.map(function (x) { return { id: x.id, t: x.n.row, p: x.n.note, len: x.n.length }; }),
            chosen: chosen.slice()
          };
        },
        selectAll: function () { var all = orderIds(); anchor = all[0] || null; setChosen(all); },
        choose: function (ids) { setChosen(ids); },
        clear: function () { if (!chosen.length) return false; setChosen([]); return true; },
        copy: copyChosen,
        // At the cursor (1.3); where the cursor is on a chosen note (it went there when the note was
        // chosen), straight after the chosen notes, as the Simple roll.
        paste: function (c) {
          var notes = ia.notesOf(c);
          if (!notes || !notes.length) return false;
          var list = chosenNotes();
          var row = store.state.row || 0;
          var onChoice = list.some(function (x) { return x.n.row === row && gridIndex(song(), x.col) === store.state.channel; });
          if (onChoice) row = Math.max.apply(null, list.map(function (x) { return x.n.row + x.n.length; }));
          return pasteAt(notes, row);
        },
        remove: function () { return removeChosen(); },
        duplicate: function () {
          var list = chosenNotes();
          if (!list.length) return false;
          var first = Math.min.apply(null, list.map(function (x) { return x.n.row; }));
          var end = Math.max.apply(null, list.map(function (x) { return x.n.row + x.n.length; }));
          return addNotes(list.map(function (x) { return { col: x.col, row: x.n.row + end - first, length: x.n.length, note: x.n.note, own: x.n.own }; }));
        },
        nudge: function (by) { return shiftChosen(by * snapUnit(), 0, 0, false); },
        length: function (by) { return shiftChosen(0, 0, by * snapUnit(), false); },
        pitch: function (by, unit) { if (!chosen.length) return false; shiftChosen(0, by * (unit === 'octave' ? 12 : 1), 0, false); return true; },
        openMenu: function () {
          var x = chosenNotes()[0];
          if (!x) return false;
          openNoteMenu({ el: elOf(x.id), id: x.id }, null);
          return true;
        }
      });
    }

    return {
      read: read, drawn: drawn,
      bars: function () { return bars; },
      chosen: function () { return chosenNotes(); },
      setChosen: setChosen, idOf: idOf, noteOf: noteOf,
      gridIndex: function (col) { return gridIndex(song(), col); },
      rulerMenus: rulerMenus
    };
  }

  ui.rollEdit = rollEdit;
  ui.rollEdit.idOf = idOf;
})();
