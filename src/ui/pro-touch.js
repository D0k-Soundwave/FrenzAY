// SPDX-License-Identifier: GPL-3.0-or-later
// Pro Write on a tablet (boards tablet-01 and tablet-02): the cell menu that
// a long press (or a right-click) opens, the way the keyboard dock's keys
// reach the grid (key-dock.js draws the dock) with hold for length, and the
// button that opens the inspector as a drawer. The grid itself, the
// cursor and the editing rules stay in tracker.js; this file only drives
// them the way a finger does.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  // How long a finger rests on a cell before the menu opens: Android's own
  // long-press time [P: ViewConfiguration.DEFAULT_LONG_PRESS_TIMEOUT, 500 ms,
  // developer.android.com, read 27 November 2026].
  var LONG_PRESS = 500;

  function pad2(n) { return (n < 16 ? '0' : '') + n.toString(16).toUpperCase(); }

  // grid: the tracker element from createTracker.
  // hooks: { openInspector(), toggleInspector() }.
  // Returns { channels, inspectorButton, closeMenu, send, hold }; send(key) is a key press at
  // the grid, which the keyboard dock uses (EDT-024); hold: { begin(keyEl, e, at), move(e), end(e, commit) },
  // a key held and dragged down for a longer note.
  function createProTouch(doc, store, grid, hooks) {
    var h = ui.h, t = ui.t, model = ui.tracker;
    var hook = hooks || {};
    var win = doc.defaultView;

    // ---- the cell menu
    var menu = null;
    function closeMenu() { if (menu && menu.isOpen()) menu.close(false); menu = null; }

    function cellAt(el) { return el && el.closest ? el.closest('.tracker-cell') : null; }

    // Puts the cursor on the cell pressed, as a tap does, so the menu acts on it.
    function chooseCell(cellEl) {
      store.set({ anchor: null, row: Number(cellEl.getAttribute('data-row')), channel: Number(cellEl.getAttribute('data-channel')), field: 'note' });
    }

    // The menu opens under the cell; if that runs off the screen, the shared rule moves it back in (UIX-003).
    function keepOnScreen(el) { ui.keepOnScreen(el); }

    function openList(anchor, label, heading, entries) {
      closeMenu();
      var rows = entries.map(function (e) {
        return h(doc, 'button', {
          class: 'menu-item ' + (e.cls || ''), type: 'button', role: 'menuitem', disabled: !e.run
        }, [h(doc, 'span', { class: 'menu-label', text: e.text })]);
      });
      menu = ui.popover(anchor, {
        role: 'menu', label: label, cls: 'menu-list cell-menu',
        build: function (close) {
          rows.forEach(function (row, i) {
            if (entries[i].run) row.addEventListener('click', function () { close(false); entries[i].run(); });
          });
          return heading ? [h(doc, 'div', { class: 'menu-heading', role: 'presentation', text: heading })].concat(rows) : rows;
        }
      });
      keepOnScreen(menu.el);
      var first = menu.el.querySelector('.menu-item:not(:disabled)');
      if (first) first.focus();
    }

    function chooseInstrument(anchor) {
      var song = store.state.song;
      var at = { pattern: store.patternIndex(), channel: store.state.channel, row: store.state.row };
      var edit = store.state.editMode;
      openList(anchor, t('inspector.instrument'), '', song.samples.map(function (sample, i) {
        return {
          cls: 'cell-instrument',
          text: pad2(i + 1) + ' ' + (sample.name || t('unnamed-instrument', { nn: pad2(i + 1) })),
          run: edit ? function () {
            store.edit(function (song) { return ui.gridEdit(song, at.pattern, function (v) { return model.editCell(v, at.channel, at.row, { sample: App.core.instrumentIdAt(song, i) }, song); }); }, ui.gridCellWhat(store.state.song, at));
          } : null
        };
      }));
    }

    // The notes of the chosen block (or the cell under the cursor): each cell with a note, as long as it
    // sounds within the block, with the instrument and volume in force (Make a sound from these, SND-029).
    function notesOfBlock() {
      var s = store.state;
      var song = s.song;
      var pattern = song.patterns[store.patternIndex()];
      if (!pattern) return [];
      var a = s.anchor || { row: s.row, channel: s.channel };
      var r0 = Math.min(a.row, s.row), r1 = Math.max(a.row, s.row);
      var c0 = Math.min(a.channel, s.channel), c1 = Math.max(a.channel, s.channel);
      var out = [];
      for (var ch = c0; ch <= c1; ch++) {
        var cells = App.core.positionCells(pattern)[ch];
        if (!cells) continue;
        // What was in force when the block starts: the instrument and the volume set before it.
        var sample = Math.max(0, App.core.instrumentIdAt(song, 0)), volume = 15;
        for (var r = 0; r < r0; r++) {
          var e = cells[r];
          if (!e) continue;
          if (typeof App.core.cellInstrument(song, e) === 'number') sample = App.core.cellInstrument(song, e);
          if (typeof e.volume === 'number') volume = e.volume;
        }
        for (r = r0; r <= r1 && r < cells.length; r++) {
          var cell = cells[r];
          if (!cell) continue;
          if (typeof App.core.cellInstrument(song, cell) === 'number') sample = App.core.cellInstrument(song, cell);
          if (typeof cell.volume === 'number') volume = cell.volume;
          if (typeof cell.note !== 'number') continue;
          var end = r + 1;
          while (end <= r1 && end < cells.length && !(cells[end] && cells[end].note !== undefined)) end++;
          out.push({ note: cell.note, row: r, length: end - r, level: volume, instrument: sample, channel: ch });
        }
      }
      return out;
    }
    function makeFromBlock() {
      var items = notesOfBlock();
      if (!items.length) return;
      var song = store.state.song;
      var named = App.core.instrumentOf(song, items[0].instrument);
      var letter = ui.channelLetter(song, items[0].channel);
      ui.interact.soundTool('fromNotes', {
        doc: doc, store: store, view: 'pro', partName: (named && named.name) || letter, ch: letter,
        items: items.map(function (n) { return { note: n.note, row: n.row, length: n.length, level: n.level, instrument: n.instrument }; })
      });
    }

    // The cell's own menu (interaction.md 1.5, section 2: a cell): Insert row, Delete row,
    // Interpolate, Transpose, Set sound, Effect, Clear, then Play from this row, the Edit menu's
    // five commands and What is this?
    function openCellMenu(cellEl, at) {
      var row = Number(cellEl.getAttribute('data-row'));
      var channel = Number(cellEl.getAttribute('data-channel'));
      var s = store.state;
      // A cell inside the chosen block keeps the block; another cell is chosen alone.
      var inBlock = false;
      if (s.anchor) {
        inBlock = row >= Math.min(s.anchor.row, s.row) && row <= Math.max(s.anchor.row, s.row) &&
          channel >= Math.min(s.anchor.channel, s.channel) && channel <= Math.max(s.anchor.channel, s.channel);
      }
      if (!inBlock) chooseCell(cellEl);
      var cellNow = doc.getElementById(cellEl.id) || cellEl;
      var letter = ui.channelLetter(store.state.song, channel);
      var heading = t('touch.cell-menu', { row: pad2(row), ch: letter });
      var c = grid.cellCommands ? grid.cellCommands() : {};
      var tr = c.transpose;
      menu = ui.interact.openItemMenu(cellNow, {
        label: heading, at: at || null, edit: { cut: c.cut, copy: c.copy, paste: c.paste, duplicate: c.duplicate, remove: c.remove },
        own: [
          { key: 'edit.insert-row', cls: 'cell-insert-row', run: c.insertRow },
          { key: 'edit.delete-row', cls: 'cell-delete-row', run: c.deleteRow },
          { key: 'edit.interpolate', cls: 'cell-interpolate', run: c.interpolate },
          { heading: 'cell.transpose' },
          { key: 'cell.transpose.up-semitone', run: tr ? function () { tr(1, 'note'); } : null },
          { key: 'cell.transpose.down-semitone', run: tr ? function () { tr(-1, 'note'); } : null },
          { key: 'cell.transpose.up-octave', run: tr ? function () { tr(1, 'octave'); } : null },
          { key: 'cell.transpose.down-octave', run: tr ? function () { tr(-1, 'octave'); } : null },
          { key: 'touch.cell-instrument', cls: 'cell-change-instrument', run: function () { chooseInstrument(cellNow.isConnected ? cellNow : (doc.getElementById(cellEl.id) || cellEl)); } },
          { key: 'touch.cell-effect', cls: 'cell-add-effect', run: function () {
            // The effects are edited in the inspector: go to the effect part and open it.
            store.set({ field: 'effect' });
            if (hook.openInspector) hook.openInspector();
          } },
          { key: 'fromnotes.menu', cls: 'cell-from-notes', run: notesOfBlock().length ? makeFromBlock : null },
          { key: 'cell.clear', cls: 'cell-clear', run: c.clear },
          { key: 'cell.magic-paste', cls: 'cell-magic-paste', run: c.magicPaste }
        ],
        play: ui.interact.playRows({ view: store.state.proLayout === 'classic' ? 'classic' : 'tracker', here: { position: store.state.position, row: row } })
      });
    }
    grid.openCellMenu = openCellMenu;
    // A double click on a cell starts typing in it: edit mode on, the cursor there (section 2).
    grid.addEventListener('dblclick', function (e) {
      var cellEl = cellAt(e.target);
      if (!cellEl) return;
      e.preventDefault();
      store.set({ editMode: true, anchor: null, row: Number(cellEl.getAttribute('data-row')), channel: Number(cellEl.getAttribute('data-channel')) });
      if (grid.focus) grid.focus();
    });

    var press = null;
    function endPress() { if (press && press.timer) win.clearTimeout(press.timer); press = null; }
    grid.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' || e.button > 0) return;
      var cellEl = cellAt(e.target);
      if (!cellEl) return;
      endPress();
      var mine = { x: e.clientX, y: e.clientY, id: e.pointerId, fired: false, timer: 0 };
      mine.timer = win.setTimeout(function () { mine.fired = true; mine.timer = 0; openCellMenu(cellEl); }, LONG_PRESS);
      press = mine;
    });
    grid.addEventListener('pointermove', function (e) {
      if (press && !press.fired && e.pointerId === press.id && Math.hypot(e.clientX - press.x, e.clientY - press.y) > ui.TOUCH_SLOP) endPress();
    });
    grid.addEventListener('pointerup', function () { if (press && !press.fired) endPress(); });
    grid.addEventListener('pointercancel', endPress);
    // The menu replaces the browser's own, for a right-click and for the
    // contextmenu event a long press sends on some browsers.
    grid.addEventListener('contextmenu', function (e) {
      e.preventDefault();
      var cellEl = cellAt(e.target);
      if (!cellEl) return;
      if (press && press.fired) { press = null; return; }
      endPress();
      openCellMenu(cellEl, e.isTrusted && (e.clientX || e.clientY) ? { x: e.clientX, y: e.clientY } : null);
    });

    // ---- the keyboard dock's way in (key-dock.js draws the dock; its keys come here on the Write stage)
    // A key press at the grid, as the keyboard sends it, so that every rule
    // of entering a note (edit mode off only sounds it, the step, the
    // instrument) stays in one place.
    function send(key) {
      if (store.state.field !== 'note') store.set({ field: 'note' });
      var code = /^[a-z]$/.test(key) ? 'Key' + key.toUpperCase() : (/^[0-9]$/.test(key) ? 'Digit' + key : '');
      grid.dispatchEvent(new win.KeyboardEvent('keydown', { key: key, code: code, bubbles: true, cancelable: true }));
    }

    // ---- hold for length: a key held for a moment and dragged down makes
    // the note last as many rows as the finger has crossed; a note-off ends it.
    var holding = null;
    function rowHeight() {
      var r = grid.querySelector('.tracker-row');
      return r ? r.getBoundingClientRect().height : 0;
    }
    function clearSpan() {
      var lit = grid.querySelectorAll('.tracker-row.hold-span');
      for (var i = 0; i < lit.length; i++) lit[i].classList.remove('hold-span');
    }
    function showSpan(row, length) {
      clearSpan();
      for (var r = row; r <= row + length; r++) {
        var el = grid.querySelector('.tracker-row[data-row="' + r + '"]');
        if (el) el.classList.add('hold-span');
      }
    }
    function beginHold(keyEl, e, at) {
      endHold(null, false);
      // Only a note that was entered can be lengthened.
      if (e.pointerType === 'mouse' || !at.edit) return;
      var mine = { id: e.pointerId, x: e.clientX, y: e.clientY, at: at, on: false, length: 0, timer: 0 };
      mine.timer = win.setTimeout(function () {
        mine.timer = 0;
        mine.on = true;
        try { keyEl.setPointerCapture(mine.id); } catch { /* a finger already holds it */ }
      }, LONG_PRESS);
      holding = mine;
    }
    function moveHold(e) {
      var m = holding;
      if (!m || e.pointerId !== m.id) return;
      if (!m.on) {
        if (Math.hypot(e.clientX - m.x, e.clientY - m.y) > ui.TOUCH_SLOP) { win.clearTimeout(m.timer); holding = null; }
        return;
      }
      var pattern = ui.gridPattern(store);
      if (store.patternIndex() !== m.at.pattern) return;
      var limit = model.holdLimit(pattern, m.at.channel, m.at.row);
      m.length = Math.min(limit, model.holdLength(e.clientY - m.y, rowHeight()));
      showSpan(m.at.row, m.length);
    }
    function endHold(e, commit) {
      var m = holding;
      if (!m || (e && e.pointerId !== m.id)) return;
      holding = null;
      if (m.timer) win.clearTimeout(m.timer);
      clearSpan();
      if (!commit || !m.on || m.length < 1 || store.patternIndex() !== m.at.pattern) return;
      var at = m.at;
      store.edit(function (song) { return ui.gridEdit(song, at.pattern, function (v) { return model.holdApply(v, at.channel, at.row, m.length, song); }); }, { patterns: [at.pattern] });
      // The cursor goes on to the row after the note-off.
      store.set({ row: Math.min(store.pattern().rows - 1, at.row + m.length + 1) });
    }

    // ---- one channel at a time on a phone (UIX-013): a tab for each grid
    // column, named by its letter and the sound it mostly plays, and a
    // swipe across the grid for the next or the one before.
    var channels = h(doc, 'div', { class: 'phone-channels', role: 'tablist', 'aria-label': t('touch.channels') });
    function drawChannels(state) {
      ui.clear(channels);
      var song = state.song, pattern = ui.gridPattern(store);
      pattern.channels.forEach(function (list, gc) {
        var most = model.mostUsedSample(pattern, gc, song);
        var sample = most === null ? null : App.core.instrumentOf(song, most);
        var name = sample ? (sample.name || t('unnamed-instrument', { nn: pad2(App.core.instrumentPlace(song, most) + 1) })) : '';
        var place = pattern.columns ? pattern.columns[gc] : { channel: gc, column: 0 };
        var on = state.channel === gc;
        channels.appendChild(h(doc, 'button', {
          class: 'phone-channel', type: 'button', role: 'tab', 'aria-selected': String(on && !onRow(state)), tabindex: on && !onRow(state) ? '0' : '-1', 'data-channel': gc,
          'data-help': 'tracker.channel-head', style: '--part: var(--part-' + ui.PART_OF_CHANNEL[place.channel % 9] + ')',
          on: { click: function () { chooseChannel(gc); } }
        }, [h(doc, 'span', { class: 'phone-channel-letter', text: ui.gridName(song, gc) }), ' ', h(doc, 'span', { class: 'phone-channel-name', text: name })]));
      });
      // The row's own columns (Env, Ns, Ev) as one more tab, while Effects are shown.
      if (!rowShown(state)) return;
      var row = onRow(state);
      channels.appendChild(h(doc, 'button', {
        class: 'phone-channel phone-row', type: 'button', role: 'tab', 'aria-selected': String(row), tabindex: row ? '0' : '-1', 'data-row-tab': 'true',
        'data-help': 'tracker.row.env-period', on: { click: function () { chooseRow(); } }
      }, [h(doc, 'span', { class: 'phone-channel-letter', text: t('touch.row') }), ' ', h(doc, 'span', { class: 'phone-channel-name', text: [t('tracker.head.env-period'), t('tracker.head.noise'), t('tracker.head.event')].join(' ') })]));
    }
    function onRow(state) { return model.WIDE.indexOf(state.field) !== -1; }
    function rowShown(state) { return model.shownWide(state.columns).length > 0; }
    function chooseRow() { if (!onRow(store.state)) store.set({ field: model.shownWide(store.state.columns)[0], anchor: null }); }
    // gc: a grid column, or one past the last for the Row tab.
    function chooseChannel(gc) {
      var count = ui.gridPattern(store).channels.length;
      if (gc === count && rowShown(store.state)) { chooseRow(); return; }
      if (gc < 0 || gc >= count) return;
      if (onRow(store.state)) { store.set({ channel: gc, field: 'note', anchor: null }); return; }
      if (gc === store.state.channel) return;
      store.set({ channel: gc, anchor: null });
    }
    store.subscribe(function (state, changed) {
      if (['song', 'position', 'channel', 'layoutClass', 'field', 'columns'].some(function (k) { return changed.indexOf(k) !== -1; })) drawChannels(state);
    });
    drawChannels(store.state);

    // The swipe: a finger or a pen moved at least SWIPE px sideways and
    // mostly sideways. The grid takes only up-and-down panning on a phone,
    // so a sideways move stays with the page's pointer events.
    var SWIPE = 48;
    var swipe = null;
    grid.addEventListener('pointerdown', function (e) {
      if (store.state.layoutClass !== 'phone' || e.pointerType === 'mouse' || !e.isPrimary) { swipe = null; return; }
      swipe = { id: e.pointerId, x: e.clientX, y: e.clientY };
    });
    grid.addEventListener('pointercancel', function () { swipe = null; });
    grid.addEventListener('pointerup', function (e) {
      var s = swipe;
      swipe = null;
      if (!s || e.pointerId !== s.id) return;
      var dx = e.clientX - s.x, dy = e.clientY - s.y;
      if (Math.abs(dx) < SWIPE || Math.abs(dx) < 2 * Math.abs(dy)) return;
      endPress();
      var count = ui.gridPattern(store).channels.length;
      var here = onRow(store.state) ? count : store.state.channel;
      chooseChannel(here + (dx < 0 ? 1 : -1));
    });

    // ---- the Inspector button, for the drawer
    var inspectorButton = h(doc, 'button', {
      class: 'button inspector-toggle', type: 'button', 'aria-label': t('touch.inspector'), title: t('touch.inspector'),
      'aria-expanded': 'false', 'data-help': 'touch.inspector', on: { click: function () { if (hook.toggleInspector) hook.toggleInspector(); } }
    }, [h(doc, 'span', { text: t('touch.inspector') })]);

    return { channels: channels, inspectorButton: inspectorButton, closeMenu: closeMenu, send: send, hold: { begin: beginHold, move: moveHold, end: endHold } };
  }

  ui.createProTouch = createProTouch;
})();
