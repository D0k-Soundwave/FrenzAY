// SPDX-License-Identifier: GPL-3.0-or-later
// The margin notes of the example songs (Simple view, simple-mode.md
// section 6; songs.md section 17): a strip beside the stage with two or
// three notes about how the open song is made. A linked word opens the
// stage and the control it names and lights it for two seconds. Loaded
// with the Start screen's files.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  var LIGHT_MS = 2000;   // how long a linked control stays lit (songs.md 17)

  // store: the app's store. host: where the strip goes.
  // -> { update(state, changed), follow(target) }
  function createMargin(doc, store, host) {
    var h = ui.h, t = ui.t, model = ui.marginModel;
    var strip = null;
    var drawn = '';
    var lit = null, litTimer = 0;
    var win = doc.defaultView;

    function showing(state) {
      var n = state.notes;
      return !!n && state.view === 'simple' && !state.start && !state.lesson && state.song && state.song.title === n.title;
    }

    function unlight() {
      if (lit) lit.classList.remove('margin-lit');
      lit = null;
      if (litTimer) { win.clearTimeout(litTimer); litTimer = 0; }
    }
    function light(el) {
      unlight();
      lit = el;
      el.classList.add('margin-lit');
      if (el.scrollIntoView) el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      litTimer = win.setTimeout(unlight, LIGHT_MS);
    }
    function visible(el) { return !!el && !el.hidden && (el.offsetWidth > 0 || el.offsetHeight > 0 || el.getClientRects().length > 0); }
    function findOne(selectors) {
      var root = doc.getElementById('app') || doc.body;
      for (var i = 0; i < selectors.length; i++) {
        var all = root.querySelectorAll(selectors[i]);
        for (var j = 0; j < all.length; j++) if (visible(all[j]) && !strip.contains(all[j])) return all[j];
      }
      return null;
    }

    // The library family that holds a sound, once the Sounds stage's files are in.
    function familyHolding(id) {
      var lib = App.presets && App.presets.library;
      var fams = lib && lib.families ? lib.families : [];
      for (var i = 0; i < fams.length; i++) if (fams[i].sounds.indexOf(id) !== -1) return fams[i].id;
      return null;
    }

    // Opens the stage, presses the control that holds the target if there is
    // one, then lights the first control found (the screen may need a moment
    // to draw the stage).
    function follow(key) {
      var tg = model.target(key);
      if (!tg || !strip) return;
      store.set({ stage: tg.stage });
      var tries = 0, waited = 0, opened = !tg.open;
      // A sound's card on another family than the one shown: that family is pressed first.
      var familyPressed = !tg.sound;
      (function look() {
        if (!familyPressed) {
          var fid = findOne([tg.find[0]]) ? null : familyHolding(tg.sound);
          var fam = fid ? findOne(['.sound-family[data-family="' + fid + '"]']) : null;
          if (fam) fam.click();
          // Pressed, or the card is shown already, or no family holds the sound once the stage is in.
          if (fam || !fid && (findOne([tg.find[0]]) || App.loaded('sounds'))) familyPressed = true;
        }
        if (!opened) {
          var door = findOne([tg.open]);
          if (door) { door.click(); opened = true; }
        }
        // Until the family is pressed only the card itself is taken, not the stand-in after it.
        var el = opened ? findOne(familyPressed || tries >= 11 ? tg.find : [tg.find[0]]) : null;
        if (el) { light(el); return; }
        // A sound's look counts once the Sounds stage's files are in (the first visit loads them),
        // and never past about six seconds in all.
        if (tg.sound && !App.loaded('sounds') && ++waited < 100) { win.setTimeout(look, 60); return; }
        if (++tries < 12) win.setTimeout(look, 60);
      })();
    }

    function noteEl(id) {
      var kids = model.parse(t(id)).map(function (seg) {
        if (!seg.link) return doc.createTextNode(seg.text);
        return h(doc, 'button', { class: 'margin-link', type: 'button', 'data-link': seg.link, text: seg.text, on: { click: function () { follow(seg.link); } } });
      });
      return h(doc, 'p', { class: 'margin-note', 'data-note': id }, kids);
    }

    function close() { if (strip && strip.parentNode) strip.parentNode.removeChild(strip); strip = null; drawn = ''; unlight(); }

    function draw(state) {
      var n = state.notes;
      var sig = n.id + ':' + (n.hidden ? 'h' : 's');
      if (strip && sig === drawn) return;
      close();
      drawn = sig;
      var ids = model.noteIds(n.id);
      if (!ids.length) return;
      if (n.hidden) {
        strip = h(doc, 'aside', { class: 'margin-notes margin-closed', role: 'document', 'aria-label': t('margin.title'), 'data-help': 'simple.margin-notes' }, [
          h(doc, 'button', { class: 'button margin-toggle', type: 'button', text: t('margin.show'),
            on: { click: function () { store.set({ notes: { id: n.id, title: n.title, hidden: false } }); } } })
        ]);
      } else {
        strip = h(doc, 'aside', { class: 'margin-notes', role: 'document', 'aria-label': t('margin.title'), 'data-help': 'simple.margin-notes' }, [
          h(doc, 'div', { class: 'margin-head' }, [
            h(doc, 'h2', { class: 'margin-title', text: t('margin.title') }),
            h(doc, 'button', { class: 'button margin-toggle', type: 'button', text: t('margin.hide'),
              on: { click: function () { store.set({ notes: { id: n.id, title: n.title, hidden: true } }); } } })
          ])
        ].concat(ids.map(noteEl)));
      }
      host.appendChild(strip);
    }

    function update(state) {
      if (!showing(state)) { if (strip) close(); return; }
      draw(state);
    }

    return { update: update, follow: follow };
  }

  ui.createMargin = createMargin;
})();
