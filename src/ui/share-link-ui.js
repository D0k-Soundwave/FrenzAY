// SPDX-License-Identifier: GPL-3.0-or-later
// Share as a link, the screens' side (UIX-032; boards desktop-166 to 168, tablet-138 to 140, phone-272 and
// phone-273): copying a link to the open song, and the "Open a shared link" box that reads a pasted link
// and opens its song as a new one. The packing is App.platform.shareLink (offline, no server).
//
// Loaded on first use, with the Share stage.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  // Puts text on the clipboard: the browser's clipboard where it lets the page, else the old way.
  function toClipboard(doc, text) {
    var nav = doc.defaultView && doc.defaultView.navigator;
    if (nav && nav.clipboard && nav.clipboard.writeText) {
      return nav.clipboard.writeText(text).then(function () { return true; }, function () { return oldWay(doc, text); });
    }
    return Promise.resolve(oldWay(doc, text));
  }
  function oldWay(doc, text) {
    // Made by the app's own helper, which names every field (a field with no id or name is a browser issue).
    var box = ui.h(doc, 'textarea', { class: 'copy-fallback', readonly: true });
    box.value = text;
    box.style.cssText = 'position:fixed;left:-1000px;top:0;opacity:0';
    doc.body.appendChild(box);
    box.select();
    var ok;
    try { ok = !!doc.execCommand('copy'); } catch { ok = false; }
    doc.body.removeChild(box);
    return ok;
  }

  // The link to the song now open, packed: { ok, link } or { ok: false, error }.
  // A song-wide edit still written in slices is finished first.
  function makeLink(song) {
    if (ui.finishPending) ui.finishPending(song);
    return App.platform.shareLink.make(song);
  }

  // Copies the link: -> promise of { ok, link, copied } or { ok: false, error }.
  function copyLink(doc, song) {
    return makeLink(song).then(function (r) {
      if (!r.ok) return r;
      return toClipboard(doc, r.link).then(function (copied) { return { ok: true, link: r.link, copied: !!copied }; });
    });
  }

  // What a song read from a link is, in a line: its length, machine and parts (the box's "Link read").
  function facts(song) {
    var t = ui.t;
    var parts = 0;
    ['tune', 'chords', 'bass', 'drums'].forEach(function (p) {
      if (song.patterns.some(function (pt) { var x = pt.parts && pt.parts[p]; return x && x.length; }) || (p === 'chords' && song.patterns.some(function (pt) { return pt.chords && pt.chords.some(Boolean); }))) parts += 1;
    });
    var machine = ui.hasString('simple.machine.' + song.target.machine) ? t('simple.machine.' + song.target.machine) : t('machine.' + song.target.machine);
    return { name: song.title || t('song'), time: ui.songLength(App.core.playingSeconds(song)), machine: machine, parts: parts };
  }

  // "Open a shared link" (boards desktop-168, tablet-140): paste, read, then open as a new song.
  // options: { open(song): promise, hear(song): promise, stop(), root }
  // Hear it first plays the song read from the link, without opening it; Stop (or leaving the box) ends it.
  function showOpenLink(root, options) {
    var doc = root.ownerDocument;
    var h = ui.h, t = ui.t;
    var hearing = false;
    var hearBtn = null;
    function silence() { if (hearing && options.stop) options.stop(); hearing = false; if (hearBtn) { hearBtn.textContent = t('link.open.hear'); hearBtn.setAttribute('aria-pressed', 'false'); } }
    return ui.openDialog(root, {
      name: t('link.open.title'), cls: 'open-link', closeLabel: t('common.close'),
      escape: function (close) { silence(); close(); },
      build: function (close) {
        var found = null;
        var field = h(doc, 'input', { id: 'open-link-field', class: 'field open-link-field', type: 'text', spellcheck: 'false', autocomplete: 'off', placeholder: t('link.open.placeholder'), 'aria-label': t('link.open.paste-here'),
          'data-help': 'link.open', on: { input: function () { read(); } } });
        var said = h(doc, 'div', { class: 'open-link-said', role: 'status', 'aria-live': 'polite' });
        var go = h(doc, 'button', { class: 'button primary big open-link-go', type: 'button', disabled: true, 'data-help': 'link.open', text: t('link.open.go'),
          on: { click: function () { if (!found) return; var song = found; silence(); close(); options.open(song); } } });
        hearBtn = h(doc, 'button', { class: 'button open-link-hear', type: 'button', disabled: true, 'aria-pressed': 'false', 'data-help': 'link.open', text: t('link.open.hear'),
          on: { click: function () {
            if (!found || !options.hear) return;
            if (hearing) { silence(); return; }
            hearing = true;
            hearBtn.textContent = t('link.open.hear.stop');
            hearBtn.setAttribute('aria-pressed', 'true');
            Promise.resolve(options.hear(found)).then(null, function () { silence(); });
          } } });
        var stamp = 0;
        function read() {
          var mine = ++stamp;
          found = null;
          silence();
          go.disabled = true;
          if (hearBtn) hearBtn.disabled = true;
          ui.clear(said);
          if (!field.value.trim()) return;
          App.platform.shareLink.read(field.value).then(function (r) {
            if (mine !== stamp) return;
            if (!r.ok) { said.className = 'open-link-said bad'; said.textContent = r.none ? t('link.open.none') : r.error; return; }
            found = r.song;
            go.disabled = false;
            hearBtn.disabled = !options.hear;
            var f = facts(r.song);
            said.className = 'open-link-said good';
            said.appendChild(h(doc, 'b', { text: t('link.open.read', { name: f.name }) }));
            said.appendChild(h(doc, 'span', { text: t('link.open.facts', { time: f.time, machine: f.machine, n: f.parts }) }));
          });
        }
        var paste = h(doc, 'button', { class: 'button open-link-paste', type: 'button', 'data-help': 'link.open', text: t('link.open.paste'), on: { click: function () {
          var nav = doc.defaultView.navigator;
          if (!nav.clipboard || !nav.clipboard.readText) { said.className = 'open-link-said bad'; said.textContent = t('link.open.paste-failed'); field.focus(); return; }
          nav.clipboard.readText().then(function (text) { field.value = text; read(); }, function () { said.className = 'open-link-said bad'; said.textContent = t('link.open.paste-failed'); field.focus(); });
        } } });
        return [
          h(doc, 'p', { class: 'dialog-text', text: t('link.open.body') }),
          h(doc, 'label', { class: 'export-label', for: 'open-link-field', text: t('link.open.paste-here') }),
          h(doc, 'div', { class: 'open-link-row' }, [field, paste]),
          said,
          h(doc, 'div', { class: 'dialog-heading', text: t('link.open.next') }),
          h(doc, 'ol', { class: 'open-link-next' }, [1, 2, 3].map(function (n) { return h(doc, 'li', { text: t('link.open.next.' + n) }); })),
          h(doc, 'p', { class: 'dialog-note', text: t('link.open.cut') }),
          h(doc, 'div', { class: 'dialog-buttons end' }, [
            h(doc, 'button', { class: 'button', type: 'button', text: t('link.open.cancel'), on: { click: function () { silence(); close(); } } }), hearBtn, go
          ])
        ];
      }
    });
  }

  ui.shareLinkUi = { copyLink: copyLink, makeLink: makeLink, toClipboard: toClipboard, facts: facts, showOpenLink: showOpenLink };
})();
