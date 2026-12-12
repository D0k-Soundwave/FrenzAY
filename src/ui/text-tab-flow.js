// SPDX-License-Identifier: GPL-3.0-or-later
// Text tab brought into the open song (NOT-016): the question "How many
// columns make one beat?" with the guess filled in, the notes written from
// the cursor on the entry staff's channel as one undo step (blocks added
// at the end as the notes need them), and the report. File, Import of a
// .txt goes this way; the same question and report as a paste into the
// Tab (desktop-35). Loaded with the notation group.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  var notation = App.notation;
  var h = ui.h;

  var COLUMNS_MAX = 16;   // [A: a 64th note as one column at 4 rows a beat], as the Tab's paste
  var LETTERS = ['A', 'B', 'C', 'D'];

  // Asks how many columns make one beat. Resolves the number, or null when
  // the dialog is closed without bringing the tab in.
  function askColumns(root, read) {
    var t = ui.t;
    var doc = root.ownerDocument;
    return new Promise(function (resolve) {
      var answered = false;
      var answer = function (v) { if (!answered) { answered = true; resolve(v); } };
      ui.openDialog(root, {
        name: t('tab.text.title'), cls: 'menu-dialog tab-text-dialog',
        escape: function (close) { close(); answer(null); },
        build: function (close) {
          var input = h(doc, 'input', {
            class: 'field mono tab-text-columns', type: 'number', id: 'tab-text-file-columns', min: '1', max: String(COLUMNS_MAX), step: '1',
            value: String(read.guess), 'data-help': 'tab.text.columns'
          });
          function go() {
            var v = Number(input.value);
            if (!(v >= 1 && v <= COLUMNS_MAX && Math.floor(v) === v)) { input.setAttribute('aria-invalid', 'true'); return; }
            close();
            answer(v);
          }
          function cancel() { close(); answer(null); }
          input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); go(); } });
          doc.defaultView.setTimeout(function () { input.focus(); input.select(); }, 0);
          return [
            h(doc, 'div', { class: 'menu-ask-row' }, [h(doc, 'label', { class: 'menu-ask-label', for: 'tab-text-file-columns', text: t('tab.text.columns') }), input]),
            h(doc, 'p', { class: 'card-text', text: t('tab.text.guess', { n: read.guess }) }),
            h(doc, 'div', { class: 'dialog-buttons' }, [
              h(doc, 'button', { class: 'button primary', type: 'button', text: t('tab.text.bring'), on: { click: go } }),
              h(doc, 'button', { class: 'button', type: 'button', text: t('tempo.cancel'), on: { click: cancel } })
            ])
          ];
        }
      });
    });
  }

  // Where the tab goes: the entry staff when it is a channel's, else the
  // channel of the cursor; at the cursor.
  function placeFor(state) {
    var staff = state.entryStaff && notation.staffChannel(state.entryStaff) !== null ? state.entryStaff : LETTERS[state.channel] || 'A';
    return { position: state.position, row: state.row, staff: staff };
  }

  // Writes the tab into the open song as one undo step.
  // -> { notes, left, chordsLeft, blocksAdded } (notes 0 when nothing went in)
  // options: { place(state) -> { position, row, staff }, sample(state, staff) -> the instrument a note takes }.
  function bringIn(store, read, columns, options) {
    var o = options || {};
    var state = store.state;
    var at = o.place ? o.place(state) : placeFor(state);
    var step = notation.rowOfSong(state.song, at.position, at.row);
    var got = { notes: 0, left: 0, chordsLeft: 0, blocksAdded: 0 };
    var ch = notation.staffChannel(at.staff);
    store.edit(function (song) {
      got = notation.placeTextTab(song, at.staff, step, read, columns, o.sample ? o.sample(state, at.staff) : state.instrument);
      if (got.notes > 0 && ch !== null && notation.settleSlides) notation.settleSlides(song, ch);
      return got.notes > 0;
    }, null);
    return got;
  }

  // The report's lines; a count of 1 takes the word's .one form (help text W.17).
  function reportLines(read, got, view) {
    var t = function (id, values) { return ui.t(values && values.n === 1 && ui.hasString(id + '.one') ? id + '.one' : id, values, view); };
    var lines = [t('tab.text.read', { n: got.notes, strings: read.strings.length, tuning: t('tab.tuning.' + read.tuning) })];
    if (got.blocksAdded) lines.push(t('tab.text.blocks-added', { n: got.blocksAdded }));
    if (got.left) lines.push(t('tab.text.left', { n: got.left }));
    if (got.chordsLeft) lines.push(t('tab.text.chords-left', { n: got.chordsLeft }));
    if (got.moved) lines.push(t(ui.hasString('tab.text.moved') ? 'tab.text.moved' : 'tabtext.moved', { n: got.moved }));
    if (read.techniques) lines.push(t('tab.text.techniques', { n: read.techniques }));
    read.skipped.forEach(function (s) { lines.push(t('tab.text.skipped', { line: s.line, text: s.text.trim() })); });
    return lines;
  }

  ui.textTab = Object.freeze({ COLUMNS_MAX: COLUMNS_MAX, askColumns: askColumns, placeFor: placeFor, bringIn: bringIn, reportLines: reportLines });
})();
