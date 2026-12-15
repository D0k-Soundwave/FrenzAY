// SPDX-License-Identifier: GPL-3.0-or-later
// The backing chords in Write (EDT-027's hidden chord row, EDT-028; boards
// desktop-147, 148, 159, 160 and their tablet and phone versions): the slim
// Backing line with "Change the backing", the open row's header (the chords'
// channel, Fill for me, Done), the full chord selector, the chords' channel
// chooser and the report with See what moved and Undo. The workings are in
// backing-model.js; the chord row itself is chord-track.js.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  // doc: the page. store: the app's store.
  // o: { chords: the chord track, root(): the app's root element }
  // -> { line, head, report, update(state), openSelector(bar, half), openRow(), closeRow() }
  function createBacking(doc, store, o) {
    var h = ui.h, t = ui.t, bm = ui.backingModel, cm = ui.chordModel;
    var chords = o.chords;

    function song() { return store.state.song; }
    function pi() { return store.patternIndex(); }
    function pattern() { return store.pattern(); }
    function isPhone() { return store.state.layoutClass === 'phone'; }

    // ---- the Backing line (board desktop-147)
    var lineText = h(doc, 'span', { class: 'backing-text' });
    var changeButton = h(doc, 'button', { class: 'button backing-change', type: 'button', 'data-help': 'backing.change', text: t('backing.change'), on: { click: openRow } });
    var line = h(doc, 'div', { class: 'backing-line', role: 'group', 'aria-label': t('backing.label'), 'data-help': 'backing.line' }, [
      h(doc, 'b', { class: 'backing-label', text: t('backing.label') }), lineText, changeButton
    ]);
    // In the tablet's part-chips row the whole line is one button: a tap anywhere on it changes the backing.
    line.addEventListener('click', function (e) { if (line.classList.contains('backing-in-bar') && !changeButton.contains(e.target)) openRow(); });
    function drawLine() {
      var s = song();
      var names = [];
      (pattern().chords || []).forEach(function (c) { var n = cm.nameOf(c, s.key); if (names.indexOf(n) === -1) names.push(n); });
      var mood = bm.moodText(s);
      lineText.textContent = names.length ? t('backing.line', { chords: names.join(', '), mood: mood }) : t('backing.line-none', { mood: mood });
      lineChords = names.join(', ');
      fitInBar();
    }
    var lineChords = '';

    // In the tablet's part-chips row (D0k, 14 December 2026) the button is never wider than the part of the row in
    // view, so Change is never cut; short of room it drops the chord list first (when not even the chord
    // names fit), then shortens Backing.
    function setInBar(inBar) {
      line.classList.toggle('backing-in-bar', inBar);
      changeButton.textContent = t(inBar ? 'backing.change.short' : 'backing.change');
      if (inBar) changeButton.setAttribute('aria-label', t('backing.change')); else changeButton.removeAttribute('aria-label');
      fitInBar();
    }
    function chordsWidth() {
      var win = doc.defaultView;
      var c = chordsWidth.canvas || (chordsWidth.canvas = doc.createElement('canvas'));
      var g = c.getContext && c.getContext('2d');
      if (!g || !win) return 0;
      var cs = win.getComputedStyle(lineText);
      g.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
      return Math.ceil(g.measureText(lineChords || lineText.textContent).width);
    }
    function fitInBar() {
      var was = line.classList.contains('backing-text-dropped');
      if (!line.classList.contains('backing-in-bar') || !line.isConnected) { if (was) line.classList.remove('backing-text-dropped'); return; }
      if (was) line.classList.remove('backing-text-dropped');
      var room = lineText.clientWidth;
      if (room > 0 && room < chordsWidth()) line.classList.add('backing-text-dropped');
      else if (room === 0 && was) line.classList.add('backing-text-dropped');
    }
    (function () {
      var RO = doc.defaultView && doc.defaultView.ResizeObserver;
      if (typeof RO === 'function') new RO(function () { fitInBar(); }).observe(line);
    })();

    // On a phone the chords are on the Backing chords page (phone-pages.js); the button opens that.
    function openRow() {
      if (isPhone()) { if (ui.phoneNav) ui.phoneNav.open('chords-backing'); return; }
      store.set({ backingOpen: true });
    }
    function closeRow() { store.set({ backingOpen: false }); closeMenu(); }

    // ---- the open row's header (board desktop-148)
    var noteText = h(doc, 'span', { class: 'backing-note' });
    var channelButton = h(doc, 'button', {
      class: 'button backing-channel', type: 'button', 'aria-haspopup': 'true', 'aria-expanded': 'false', 'data-help': 'backing.channel',
      on: { click: function () { toggleMenu(); } }
    });
    var menuHost = h(doc, 'span', { class: 'backing-menu-host' }, [channelButton]);
    var fillButton = h(doc, 'button', { class: 'button backing-fill', type: 'button', 'data-help': 'backing.fill', text: t('backing.fill'), on: { click: function () { chords.fillBacking(); } } });
    var doneButton = h(doc, 'button', { class: 'button primary backing-done', type: 'button', 'data-help': 'backing.done', text: t('backing.done'), on: { click: closeRow } });
    var head = h(doc, 'div', { class: 'backing-head', role: 'group', 'aria-label': t('backing.open-label'), 'data-help': 'backing.open-label' }, [
      h(doc, 'b', { class: 'backing-label', text: t('backing.open-label') }), noteText,
      h(doc, 'span', { class: 'backing-buttons' }, [menuHost, fillButton, doneButton])
    ]);

    // ---- the chords' channel chooser (board desktop-160)
    var menu = null;
    function closeMenu() {
      if (menu && menu.parentNode) menu.parentNode.removeChild(menu);
      menu = null;
      channelButton.setAttribute('aria-expanded', 'false');
    }
    // A chooser listing A, B and C, each saying what would move; `done(report)` after a choice.
    function chooserList(done) {
      var box = h(doc, 'div', { class: 'backing-menu', role: 'group', 'aria-label': t('backing.channel.title') }, [
        h(doc, 'div', { class: 'backing-menu-title', text: t('backing.channel.title') })
      ]);
      bm.channelChoices(song(), pi()).forEach(function (c) {
        var words = c.words;
        box.appendChild(h(doc, 'button', {
          class: 'backing-choice' + (c.here ? ' here' : ''), type: 'button', 'data-channel': c.letter, 'aria-pressed': String(c.here), 'data-help': 'backing.channel',
          on: { click: function () { choose(c.channel); if (done) done(); } }
        }, [
          h(doc, 'span', { class: 'backing-choice-letter', text: c.letter }),
          h(doc, 'span', { class: 'backing-choice-text' }, [
            h(doc, 'b', { text: c.text }),
            h(doc, 'span', { class: 'backing-choice-words', text: ' ' + words })
          ])
        ]));
      });
      box.appendChild(h(doc, 'p', { class: 'backing-menu-foot', text: t('backing.channel.footer') }));
      return box;
    }
    function toggleMenu() {
      if (menu) { closeMenu(); return; }
      menu = chooserList(closeMenu);
      menuHost.appendChild(menu);
      channelButton.setAttribute('aria-expanded', 'true');
      var first = menu.querySelector('.backing-choice.here') || menu.querySelector('.backing-choice');
      if (first) first.focus();
    }
    doc.addEventListener('pointerdown', function (e) { if (menu && !menuHost.contains(e.target)) closeMenu(); });
    head.addEventListener('keydown', function (e) { if (e.key === 'Escape' && menu) { e.stopPropagation(); closeMenu(); channelButton.focus(); } });

    // ---- the report (board desktop-160): what moved, with See what moved and Undo
    var reportText = h(doc, 'span', { class: 'backing-report-text' });
    var seeButton = h(doc, 'button', { class: 'button backing-see', type: 'button', 'data-help': 'backing.report.see', text: t('backing.report.see'), on: { click: seeWhatMoved } });
    var undoButton = h(doc, 'button', { class: 'button primary backing-undo', type: 'button', 'data-help': 'backing.report.undo', text: t('backing.report.undo'), on: { click: undoMove } });
    var report = h(doc, 'div', { class: 'backing-report', role: 'status', hidden: true, 'data-help': 'backing.report.see' }, [
      reportText, h(doc, 'span', { class: 'backing-buttons' }, [seeButton, undoButton])
    ]);
    var shown = null;   // { rev, moved, song }
    function hideReport() { shown = null; report.hidden = true; }
    function choose(channel) {
      var r = null;
      var changed = store.edit(function (s) { r = bm.moveChords(s, pi(), channel); return !!r; }, undefined, 'backing.history.channel');
      if (!changed || !r) return;
      shown = { rev: store.revision(), moved: r.moved, from: r.from, to: r.to };
      reportText.textContent = bm.reportText(song(), r);
      report.hidden = false;
    }
    function undoMove() {
      var ok = shown && shown.rev === store.revision();
      hideReport();
      if (ok) store.undo();
    }
    function seeWhatMoved() {
      var r = shown;
      if (!r) return;
      App.load('backingPick').then(function () { ui.backingPick.seeWhatMoved(doc, pickContext(), r); }, failed);
    }

    // ---- the full chord selector (board desktop-159) and See what moved: in backing-pick.js, loaded on
    // first use with the dialogs (the backingPick group), so Write starts without them.
    var open = null;      // the dialog's handle
    var opening = false;  // asked for, its files still loading
    function failed(e) { opening = false; store.set({ notice: e && e.message ? e.message : String(e) }); }
    function pickContext() {
      return { store: store, chords: chords, root: o.root, chooserList: chooserList, closed: function () { open = null; } };
    }
    function openSelector(bar, half) {
      if (open || opening) return;
      opening = true;
      App.load('backingPick').then(function () {
        opening = false;
        if (!open) open = ui.backingPick.openSelector(doc, pickContext(), bar, half);
      }, failed);
    }

    // ---- what shows, for the view and the size
    function update(state) {
      var simple = state.view === 'simple';
      var phone = state.layoutClass === 'phone';
      // Simple: the row is hidden until the backing is changed. Pro always shows it.
      var rowOpen = !simple || !!state.backingOpen;
      // A phone has the Backing chords page: the line is there, the row is not drawn on the page.
      line.hidden = !(simple && (phone || !rowOpen));
      head.hidden = phone || !rowOpen;
      doneButton.hidden = !simple;
      fillButton.hidden = false;
      noteText.textContent = simple ? t('backing.open-note', { mood: bm.moodText(state.song) }) : '';
      noteText.hidden = !simple;
      if (!line.hidden) drawLine();
      if (!head.hidden) channelButton.textContent = t('backing.channel', { text: bm.where(state.song, ui.channelModel.forBlock(state.song, pi()).part('chords')) });
      if (!rowOpen && menu) closeMenu();
      if (shown && shown.rev !== store.revision()) hideReport();
      return { rowOpen: rowOpen, phone: phone };
    }

    // What the phone's chord pages call (boards phone-249): the channel chosen, and the report with Undo.
    function reportNow() { return shown && shown.rev === store.revision() ? reportText.textContent : ''; }
    return { line: line, head: head, report: report, update: update, setInBar: setInBar, openSelector: openSelector, openRow: openRow, closeRow: closeRow, isOpen: function () { return !!open; },
      chooseChannel: choose, reportNow: reportNow, undoMove: undoMove };
  }

  ui.createBacking = createBacking;
})();
