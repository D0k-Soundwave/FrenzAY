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

  var SETTLE_MS = 400;   // how long after the selector opens a tap on it is the tail of the press that opened it [A: a double press's second tap]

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
    function drawLine() {
      var s = song();
      var names = [];
      (pattern().chords || []).forEach(function (c) { var n = cm.nameOf(c, s.key); if (names.indexOf(n) === -1) names.push(n); });
      var mood = bm.moodText(s);
      lineText.textContent = names.length ? t('backing.line', { chords: names.join(', '), mood: mood }) : t('backing.line-none', { mood: mood });
    }

    // On a phone the chords are in the chords sheet; the button opens that.
    function openRow() {
      if (isPhone()) { if (chords.sheet && chords.sheet.open) chords.sheet.open(); return; }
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
      var s = song();
      ui.openDialog(o.root(), {
        name: t('backing.report.title'), cls: 'backing-moved', closeLabel: t('backing.pick.close'), closeText: true, closeHelp: 'backing.report.see',
        build: function () {
          var lines = [{ part: 'chords', from: r.from, to: r.to }].concat(r.moved);
          return [
            h(doc, 'ul', { class: 'backing-moved-list' }, lines.map(function (m) {
              return h(doc, 'li', { text: t('backing.report.line', { part: ui.hasString('part.' + m.part) ? t('part.' + m.part) : m.part, from: bm.where(s, m.from), to: bm.where(s, m.to) }) });
            })),
            h(doc, 'p', { class: 'dialog-sub', text: t('backing.report.kept') })
          ];
        }
      });
    }

    // ---- the full chord selector (board desktop-159)
    var open = null;   // the dialog's handle
    function openSelector(bar, half) {
      if (open) return;
      var s = song();
      var index = pi();
      var now = cm.chordOf(pattern(), bar, half);
      var picked = now ? { root: now.root, quality: now.quality } : { root: core().homeOf(s.key || { fifths: 0, mode: 'major' }), quality: 'major' };
      var channelList = null;
      var times = bm.slotTimes(s, index, bar, half);
      var body = h(doc, 'div', { class: 'backing-pick' });
      var foot = h(doc, 'div', { class: 'backing-pick-foot' });
      function hearPicked() { chords.hearChord(picked); }
      // The second press of a double press opens this under the finger; its tap is not a choice.
      var openedAt = Date.now();
      function pick(c, silent) {
        if (Date.now() - openedAt < SETTLE_MS) return;
        picked = { root: c.root, quality: c.quality };
        draw();
        if (!silent) hearPicked();
      }
      function chordButton(c, cls, sub, fits) {
        var chosen = cm.same(c, picked);
        return h(doc, 'button', {
          class: 'backing-chord ' + cls + (chosen ? ' chosen' : ''), type: 'button', 'aria-pressed': String(chosen),
          'aria-label': c.name + (sub ? ', ' + sub : ''), 'data-help': 'backing.pick.title',
          on: { click: function () { pick(c); } }
        }, [
          h(doc, 'span', { class: 'backing-chord-name' }, [c.name, fits ? h(doc, 'i', { class: 'backing-fit', title: t('backing.pick.fits'), 'aria-hidden': 'true', text: '•' }) : null]),
          h(doc, 'span', { class: 'backing-chord-words', text: sub }),
          h(doc, 'span', { class: 'backing-chord-play', 'aria-hidden': 'true' }, [ui.icon(doc, 'play', 10)])
        ]);
      }
      function draw() {
        ui.clear(body);
        var sel = bm.selector(song(), picked);
        body.appendChild(h(doc, 'p', { class: 'backing-pick-hint', text: t('backing.pick.hint') }));
        body.appendChild(h(doc, 'div', { class: 'backing-pick-sub' }, [h(doc, 'b', { text: t('backing.pick.mood') }), ' ' + bm.moodText(song())]));
        body.appendChild(h(doc, 'div', { class: 'backing-mood', role: 'group', 'aria-label': t('backing.pick.mood') }, sel.mood.map(function (c) {
          return chordButton(c, 'mood', c.feel ? t('chord.feel.' + c.feel) : '', false);
        })));
        body.appendChild(h(doc, 'div', { class: 'backing-pick-sub' }, [h(doc, 'b', { text: t('backing.pick.every') }), ' ' + t('backing.pick.every-hint')]));
        body.appendChild(h(doc, 'div', { class: 'backing-roots', role: 'group', 'aria-label': t('backing.pick.every') }, sel.roots.map(function (r) {
          return h(doc, 'button', {
            class: 'backing-root' + (r.root === picked.root ? ' chosen' : '') + (r.inKey ? ' in-key' : ''), type: 'button', 'aria-pressed': String(r.root === picked.root),
            'data-root': r.root, 'data-help': 'backing.pick.every',
            on: { click: function () { pick({ root: r.root, quality: picked.quality }); } }
          }, [r.name]);
        })));
        body.appendChild(h(doc, 'div', { class: 'backing-kinds', role: 'group', 'aria-label': t('backing.pick.every') }, sel.kinds.map(function (k) {
          return chordButton({ root: k.root, quality: k.quality, name: k.name }, 'kind', k.words, k.fits);
        })));
        body.appendChild(h(doc, 'p', { class: 'backing-pick-legend' }, [
          h(doc, 'span', { class: 'backing-fit', 'aria-hidden': 'true', text: '•' }), ' ' + t('backing.pick.fits') + '   ',
          h(doc, 'span', { class: 'backing-key-mark', 'aria-hidden': 'true', text: '–' }), ' ' + t('backing.pick.root-in-key')
        ]));
        drawFoot();
      }
      function drawFoot() {
        ui.clear(foot);
        var chan = ui.channelModel.forBlock(song(), pi()).part('chords');
        foot.appendChild(h(doc, 'span', { class: 'backing-pick-notes' }, [
          h(doc, 'b', { text: bm.notesLine(song(), picked) }), '  ' + t('backing.pick.plays-on', { text: bm.where(song(), chan) })
        ]));
        foot.appendChild(h(doc, 'button', {
          class: 'button backing-pick-channel', type: 'button', 'data-help': 'backing.channel', text: t('backing.pick.change-channel'),
          on: { click: function () {
            if (channelList) { channelList.parentNode.removeChild(channelList); channelList = null; return; }
            channelList = chooserList(function () { if (channelList && channelList.parentNode) channelList.parentNode.removeChild(channelList); channelList = null; drawFoot(); });
            foot.parentNode.insertBefore(channelList, foot);
          } }
        }));
      }
      open = ui.openDialog(o.root(), {
        name: t('backing.pick.title'), cls: 'backing-selector', closeLabel: t('backing.pick.close'), closeText: true, closeHelp: 'backing.pick.title',
        escape: function (close) { open = null; close(); },
        build: function (close) {
          function shut() { open = null; close(); }
          draw();
          var sub = h(doc, 'p', { class: 'dialog-sub backing-pick-for', text: t('backing.pick.for', { time: times.text }) });
          var buttons = h(doc, 'div', { class: 'dialog-buttons backing-pick-buttons' }, [
            h(doc, 'button', { class: 'button backing-pick-play', type: 'button', 'data-help': 'backing.pick.play', on: { click: hearPicked } },
              [ui.icon(doc, 'play', 12), h(doc, 'span', { text: t('backing.pick.play') })]),
            h(doc, 'button', { class: 'button', type: 'button', 'data-help': 'backing.pick.cancel', text: t('backing.pick.cancel'), on: { click: shut } }),
            h(doc, 'button', {
              class: 'button primary', type: 'button', 'data-help': 'backing.pick.use', text: t('backing.pick.use'),
              on: { click: function () { chords.useChord(bar, half, picked); shut(); } }
            })
          ]);
          return [sub, body, h(doc, 'div', { class: 'backing-pick-bottom' }, [foot, buttons])];
        }
      });
      anchor();
    }
    // The selector opens under the chord row, the row and its chosen chord
    // still in sight (boards desktop-159, tablet-129); a phone, which draws no
    // row on the page, has it over the page under the header (board phone-132).
    function anchor() {
      var root = o.root();
      var box = root.querySelector('.dialog.backing-selector');
      if (!box || !box.parentNode) return;
      var backdrop = box.parentNode;
      var win = doc.defaultView;
      backdrop.classList.add('backing-anchored');
      function place() {
        if (!box.isConnected) { win.removeEventListener('resize', place); return; }
        var vw = doc.documentElement.clientWidth, vh = doc.documentElement.clientHeight;
        var row = Array.prototype.filter.call(root.querySelectorAll('.chord-row'), function (r) {
          return r.getClientRects().length && !r.closest('.chords-sheet') && !r.closest('.dialog-backdrop');
        })[0];
        var top, left, right;
        if (row) {
          var r = row.getBoundingClientRect();
          top = r.bottom + 4;
          var w = box.offsetWidth;
          left = Math.max(8, Math.min(vw - w - 8, Math.round(r.left + (r.width - w) / 2)));
          box.style.left = left + 'px';
          box.style.right = '';
        } else {
          var head = root.querySelector('.topbar');
          var rail = root.querySelector('.stages');
          top = head && head.getClientRects().length ? head.getBoundingClientRect().bottom : 8;
          left = rail && rail.getClientRects().length ? rail.getBoundingClientRect().right + 4 : 8;
          right = 6;
          box.style.left = left + 'px';
          box.style.right = right + 'px';
        }
        box.style.top = Math.round(top) + 'px';
        box.style.maxHeight = Math.max(160, vh - Math.round(top) - 6) + 'px';
      }
      place();
      win.addEventListener('resize', place);
    }
    function core() { return App.core; }

    // ---- what shows, for the view and the size
    function update(state) {
      var simple = state.view === 'simple';
      var phone = state.layoutClass === 'phone';
      // Simple: the row is hidden until the backing is changed. Pro always shows it.
      var rowOpen = !simple || !!state.backingOpen;
      // A phone keeps its chords sheet: the line is there, the row is not drawn on the page.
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

    return { line: line, head: head, report: report, update: update, openSelector: openSelector, openRow: openRow, closeRow: closeRow, isOpen: function () { return !!open; } };
  }

  ui.createBacking = createBacking;
})();
