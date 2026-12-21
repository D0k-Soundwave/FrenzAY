// SPDX-License-Identifier: GPL-3.0-or-later
// The backing chords' dialogs (EDT-028; boards desktop-159, 160, tablet-129,
// phone-132): the full chord selector, opened under the chord row, and See
// what moved. Loaded on first use (the backingPick group, dialogs.js first),
// so the Write page starts without the dialogs. backing.js asks for them.
//
//   App.ui.backingPick.openSelector(doc, ctx, bar, half) -> the dialog's handle
//   App.ui.backingPick.seeWhatMoved(doc, ctx, report)
//   ctx: { store, chords: the chord track, root(), chooserList(done), closed() }
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  var SETTLE_MS = 400;   // how long after the selector opens a tap on it is the tail of the press that opened it [A: a double press's second tap]

  function tools(ctx) {
    var store = ctx.store;
    return {
      song: function () { return store.state.song; },
      pi: function () { return store.patternIndex(); },
      pattern: function () { return store.pattern(); }
    };
  }

  function seeWhatMoved(doc, ctx, r) {
    var h = ui.h, t = ui.t, bm = ui.backingModel;
    if (!r) return;
    var s = ctx.store.state.song;
    ui.openDialog(ctx.root(), {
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

  function openSelector(doc, ctx, bar, half) {
    var h = ui.h, t = ui.t, bm = ui.backingModel, cm = ui.chordModel;
    var chords = ctx.chords, chooserList = ctx.chooserList;
    var x = tools(ctx), song = x.song, pi = x.pi, pattern = x.pattern;
    function core() { return App.core; }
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
    var handle = ui.openDialog(ctx.root(), {
      name: t('backing.pick.title'), cls: 'backing-selector', closeLabel: t('backing.pick.close'), closeText: true, closeHelp: 'backing.pick.title',
      escape: function (close) { ctx.closed(); close(); },
      build: function (close) {
        function shut() { ctx.closed(); close(); }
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
    anchor(doc, ctx);
    return handle;
  }
  // The selector opens under the chord row, the row and its chosen chord
  // still in sight (boards desktop-159, tablet-129); a phone, which draws no
  // row on the page, has it over the page under the header (board phone-132).
  function anchor(doc, ctx) {
    var root = ctx.root();
    var box = root.querySelector('.dialog.backing-selector');
    if (!box || !box.parentNode) return;
    var backdrop = box.parentNode;
    var room = 0;      // the height left under its row, for the shared keep-on-screen rule
    backdrop.classList.add('backing-anchored');
    function place() {
      if (!box.isConnected) return;
      var vw = doc.documentElement.clientWidth, vh = doc.documentElement.clientHeight;
      var row = Array.prototype.filter.call(root.querySelectorAll('.chord-row'), function (r) {
        return r.getClientRects().length && !r.closest('.chords-sheet') && !r.closest('.dialog-backdrop');
      })[0];
      var top, left, right;
      if (row) {
        var r = row.getBoundingClientRect();
        top = r.bottom + 4;
        var w = box.offsetWidth;
        left = Math.round(r.left + (r.width - w) / 2);
        box.style.left = left + 'px';
        box.style.right = '';
      } else {
        var head = root.querySelector('.topbar');
        var rail = root.querySelector('.stages');
        top = head && head.getClientRects().length ? head.getBoundingClientRect().bottom : 8;
        var rr = rail && rail.getClientRects().length ? rail.getBoundingClientRect() : null;
        // The stage rail is down the left on a tablet; on a phone held sideways the edge buttons are down the right (board phone-204).
        var railRight = rr && rr.left > vw / 2;
        left = rr && !railRight ? rr.right + 4 : 8;
        right = railRight ? Math.round(vw - rr.left) + 6 : 6;
        box.style.left = left + 'px';
        box.style.right = right + 'px';
      }
      box.style.top = Math.round(top) + 'px';
      room = Math.max(160, vh - Math.round(top) - 6);
      box.style.maxHeight = room + 'px';
    }
    // Placed under its row now and on every resize; the shared rule keeps it on the screen (UIX-003).
    place();
    ui.keepOnScreen(box, place, function () { return room; });
  }

  ui.backingPick = { openSelector: openSelector, seeWhatMoved: seeWhatMoved };
})();
