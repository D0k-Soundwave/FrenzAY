// SPDX-License-Identifier: GPL-3.0-or-later
// The "How songs work" guide (BGN-021), under Help: a dialog with the seven pages at
// its left and the chosen page at its right. Each example has Play (it sounds through
// the player's own trial play, as a song link's Hear it first) and Open in the editor
// (the song opens through the lesson's own open path). The dialog is the shared dialog
// frame (ui.openDialog); the words are guide.* in the string table.
// Loaded on first use (NFR-008), after the start files that make the example songs.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  // options: { page: a topic (the first if not given), hear(song) -> promise, stop(), open(song) -> promise of the
  // song opened (null if it stayed with the open one), store (for a notice) }.
  function open(root, options) {
    var o = options || {};
    var doc = root.ownerDocument, h = ui.h, t = ui.t, model = ui.guideModel;
    var topics = model.pages().map(function (p) { return p.topic; });
    var topic = topics.indexOf(o.page) !== -1 ? o.page : topics[0];
    var playing = null;      // { id, button } of the example sounding
    var closeDialog = null;
    var nav, article, dialog;

    function notice(text) { if (o.store) o.store.set({ notice: text }); }
    function halt() {
      if (!playing) return;
      var was = playing;
      playing = null;
      if (o.stop) o.stop();
      label(was.button, false);
    }
    function label(button, on) {
      button.textContent = t(on ? 'guide.stop' : 'guide.play');
      button.setAttribute('aria-pressed', String(on));
    }
    function leave(close) { halt(); close(); }

    function lineOf(text) {
      var kids = model.runs(text).map(function (r) { return r.bold ? h(doc, 'strong', { text: r.text }) : doc.createTextNode(r.text); });
      return kids;
    }

    function exampleBox(id) {
      var e = model.example(id);
      var play = h(doc, 'button', { class: 'button guide-play', type: 'button', 'aria-pressed': 'false', text: t('guide.play') });
      play.addEventListener('click', function () {
        if (playing && playing.id === id) { halt(); return; }
        halt();
        var song;
        try { song = model.build(id); } catch (err) { notice(t('guide.failed', { reason: err.message })); return; }
        playing = { id: id, button: play };
        label(play, true);
        var heard = o.hear ? o.hear(song) : Promise.resolve();
        Promise.resolve(heard).then(null, function (err) {
          if (playing && playing.id === id) { playing = null; label(play, false); }
          notice(t('guide.failed', { reason: err && err.message ? err.message : String(err) }));
        });
      });
      var edit = h(doc, 'button', { class: 'button guide-open', type: 'button', text: t('guide.open') });
      edit.addEventListener('click', function () {
        halt();
        var song;
        try { song = model.build(id); } catch (err) { notice(t('guide.failed', { reason: err.message })); return; }
        App.core.loadFeatureCode(song).then(function () { return o.open ? o.open(song) : null; }).then(function (r) {
          if (r === null) return;
          if (closeDialog) closeDialog();
          notice(t('guide.opened', { title: song.title }));
        }, function (err) { notice(t('guide.failed', { reason: err && err.message ? err.message : String(err) })); });
      });
      return h(doc, 'div', { class: 'guide-example', role: 'group', 'aria-label': t('guide.example') + ': ' + model.nameOf(e), 'data-example': id }, [
        h(doc, 'p', { class: 'guide-caption', text: t(e.caption) }),
        h(doc, 'div', { class: 'guide-buttons' }, [play, edit])
      ]);
    }

    function drawPage() {
      halt();
      ui.clear(article);
      var page = model.page(topic);
      article.appendChild(h(doc, 'h3', { class: 'guide-title', text: model.titleOf(topic) }));
      page.blocks.forEach(function (b) {
        if (b.p) article.appendChild(h(doc, 'p', { class: 'guide-text' }, lineOf(model.wordsOf(topic, b.p))));
        if (b.l) article.appendChild(h(doc, 'ul', { class: 'guide-list' }, b.l.map(function (id) { return h(doc, 'li', {}, lineOf(model.wordsOf(topic, id))); })));
        if (b.ex) article.appendChild(h(doc, 'div', { class: 'guide-examples' }, b.ex.map(exampleBox)));
      });
      article.scrollTop = 0;
      Array.prototype.forEach.call(nav.querySelectorAll('button'), function (b) {
        if (b.getAttribute('data-topic') === topic) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
      });
    }

    dialog = ui.openDialog(root, {
      name: t('guide.name'), cls: 'menu-dialog guide-dialog', escape: leave,
      build: function (close) {
        closeDialog = function () { halt(); close(); };
        nav = h(doc, 'nav', { class: 'guide-nav', 'aria-label': t('guide.pages') }, topics.map(function (id) {
          return h(doc, 'button', { class: 'guide-page-button', type: 'button', 'data-topic': id, text: model.titleOf(id),
            on: { click: function () { topic = id; drawPage(); } } });
        }));
        article = h(doc, 'article', { class: 'guide-page menu-scroll', tabindex: '0', role: 'region', 'aria-label': t('guide.name') });
        var foot = h(doc, 'div', { class: 'dialog-buttons' }, [
          h(doc, 'button', { class: 'button primary', type: 'button', text: t('common.close'), on: { click: function () { leave(close); } } })
        ]);
        return [h(doc, 'div', { class: 'guide-body' }, [nav, article]), foot];
      }
    });
    drawPage();
    return dialog;
  }

  ui.guide = { open: open };
})();
