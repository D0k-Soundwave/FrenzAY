// SPDX-License-Identifier: GPL-3.0-or-later
// The page a shared link opens (UIX-032; boards desktop-167, tablet-139, phone-274): the song plays in the
// browser, with Open in the app (a copy to change), Save to open in my own copy (a project file) and Copy
// the link. The song was read from the link's own text on this computer; nothing was sent anywhere. The page
// has no song of the user's own to go back to, so it has no Back button.
//
// Loaded on first use, when the address carries a song after the #.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  var COLOURS = { tune: 'var(--part-tune, #4a9eff)', chords: 'var(--part-chords, #7fd4bd)', bass: 'var(--part-bass, #f5a742)', drums: 'var(--part-drums, #c58af9)' };

  // options: { link: the address as opened, save(): saves the song as a project file, close(): leaves the page }
  function showSharedPage(root, store, options) {
    var doc = root.ownerDocument;
    var h = ui.h, t = ui.t, core = App.core;
    var song = store.state.song;
    var facts = ui.shareLinkUi.facts(song);
    var total = core.playingSeconds(song);

    var time = h(doc, 'b', { class: 'shared-time-now', text: core.formatTime(0, 1) });
    var status = h(doc, 'span', { class: 'shared-playing', text: '' });
    var play = h(doc, 'button', { class: 'shared-play', type: 'button', 'data-help': 'transport.play', on: { click: function () {
      var stop = root.querySelector('.transport [data-help="transport.stop"]');
      var go = root.querySelector('.transport [data-help="transport.play"]');
      if (store.state.playing && stop) stop.click(); else if (go) go.click();
    } } });
    var lanes = h(doc, 'div', { class: 'shared-lanes', 'aria-hidden': 'true' }, ['tune', 'chords', 'bass', 'drums'].filter(function (p) {
      return song.patterns.some(function (pt) { var x = pt.parts && pt.parts[p]; return x && x.length; }) || (p === 'chords' && song.patterns.some(function (pt) { return pt.chords && pt.chords.some(Boolean); }));
    }).map(function (p) {
      var dots = [];
      for (var i = 0; i < 20; i++) dots.push(h(doc, 'span', { class: 'shared-dot', style: 'background:' + COLOURS[p] }));
      return h(doc, 'div', { class: 'shared-lane' }, [h(doc, 'span', { class: 'shared-lane-name', style: 'color:' + COLOURS[p], text: t('part.' + p) }), h(doc, 'span', { class: 'shared-dots' }, dots)]);
    }));
    var said = h(doc, 'p', { class: 'shared-said', role: 'status', 'aria-live': 'polite' });
    function big(cls, text, sub, run, icon, primary) {
      return h(doc, 'div', { class: 'shared-action' }, [
        h(doc, 'button', { class: 'button big ' + cls + (primary ? ' primary' : ''), type: 'button', on: { click: run } }, [ui.icon(doc, icon, 16), h(doc, 'span', { class: 'label', text: text })]),
        h(doc, 'span', { class: 'shared-action-sub', text: sub })
      ]);
    }
    var page = h(doc, 'section', { class: 'shared-page', 'aria-label': t('link.shared.from') }, [
      h(doc, 'header', { class: 'shared-head' }, [
        h(doc, 'span', { class: 'shared-brand' }, [ui.icon(doc, 'wave', 20), h(doc, 'b', { text: App.identity.name })]),
        h(doc, 'span', { class: 'grow' }),
        h(doc, 'span', { class: 'shared-from', text: t('link.shared.from') }),
        h(doc, 'span', { class: 'shared-badge', text: t('link.shared.badge') })
      ]),
      h(doc, 'div', { class: 'shared-main' }, [
        h(doc, 'h1', { class: 'shared-title' }, [h(doc, 'span', { text: facts.name }), h(doc, 'small', { text: t('link.shared.facts', { machine: facts.machine, time: facts.time, n: facts.parts }) })]),
        h(doc, 'div', { class: 'shared-body' }, [
          h(doc, 'div', { class: 'shared-player' }, [
            h(doc, 'div', { class: 'shared-play-row' }, [play, h(doc, 'span', { class: 'shared-time' }, [time, h(doc, 'span', { class: 'shared-time-of', text: ' ' + t('phone.time.of', { total: core.formatTime(total, 1) }) }), status])]),
            lanes
          ]),
          h(doc, 'div', { class: 'shared-actions' }, [
            big('shared-edit', t('link.shared.edit', {}), t('link.shared.edit.sub'), function () { options.close(); }, 'wave', true),
            big('shared-save', t('link.shared.save'), t('link.shared.save.sub'), function () { options.save(); }, 'download', false),
            big('shared-copy', t('link.shared.copy'), t('link.shared.copy.sub'), function () {
              ui.shareLinkUi.toClipboard(doc, options.link).then(function (ok) { said.textContent = ok ? t('share.link.copied') : t('share.link.select'); });
            }, 'link', false)
          ])
        ]),
        h(doc, 'p', { class: 'shared-private' }, [ui.icon(doc, 'tick', 14), h(doc, 'span', { text: t('link.shared.private') })]),
        said
      ])
    ]);
    root.appendChild(page);

    function draw(state) {
      var playing = state.playRow !== null && state.playPosition !== null;
      play.replaceChildren(ui.icon(doc, state.playing ? 'stop' : 'play', 28));
      play.setAttribute('aria-label', t(state.playing ? 'phone.stop' : 'phone.play'));
      status.textContent = state.playing ? t('link.shared.playing') : '';
      if (playing) {
        var w = core.songTimes(state.song);
        if (w.blocks[state.playPosition]) time.textContent = core.formatTime(core.timeOfRow(w, state.playPosition, state.playRow || 0), 1);
      } else if (!state.playing) time.textContent = core.formatTime(0, 1);
    }
    var off = store.subscribe(function (state) { draw(state); });
    draw(store.state);
    return { close: function () { off(); if (page.parentNode) page.parentNode.removeChild(page); }, element: page };
  }

  ui.showSharedPage = showSharedPage;
})();
