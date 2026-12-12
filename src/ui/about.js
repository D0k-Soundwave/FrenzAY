// SPDX-License-Identifier: GPL-3.0-or-later
// The About screen (docs/design/about.md, LIC-004): the name and version, the
// promise that the user's music is theirs, the licence with its text and the
// source link, what the app is built with (each with its licence text), and
// the thanks. A dialog over the app in Simple and Pro alike, with the same
// words; Close or Escape closes it. The licence texts are JS strings loaded
// with this group: nothing is fetched, and the one link leaves the app.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  // root: the app's element.
  function showAbout(root) {
    var doc = root.ownerDocument, h = ui.h, t = ui.t, model = ui.aboutModel;
    var f = model.facts();
    var body, view = null;      // view: null for the screen, or { title, parts: [{ heading, text }] }

    function readButton(text, label, run) {
      return h(doc, 'button', { class: 'button about-read', type: 'button', 'aria-label': label, text: text, on: { click: run } });
    }
    function show(next) {
      view = next;
      draw();
      body.scrollTop = 0;
      var b = body.querySelector('.about-back') || body.querySelector('.about-read');
      if (b) b.focus();
    }

    function main() {
      var madeBy = t('about.made-by', { name: '' }).split('');
      var built = model.components().map(function (c) {
        return h(doc, 'li', { class: 'about-component' }, [
          h(doc, 'span', { class: 'about-component-name', text: c.name }),
          h(doc, 'span', { class: 'about-component-licence', text: c.licence }),
          readButton(t('about.licence-text'), t('about.licence-of', { name: c.name }), function () {
            show({ title: c.name, parts: c.texts.map(function (x) { return { heading: c.texts.length > 1 ? x.file : '', text: x.text }; }) });
          })
        ]);
      });
      return [
        h(doc, 'div', { class: 'about-head' }, [
          ui.logo(doc, 44),
          h(doc, 'div', { class: 'about-id' }, [
            h(doc, 'div', { class: 'about-name', text: f.name }),
            h(doc, 'div', { class: 'about-version', text: model.versionLine(f) })
          ])
        ]),
        h(doc, 'p', { class: 'about-tagline', text: t('about.tagline') }),
        h(doc, 'p', { class: 'about-made-by' }, [
          doc.createTextNode(madeBy[0]),
          h(doc, 'a', { class: 'about-web', href: f.studioAddress, target: '_blank', rel: 'noopener noreferrer', text: t('about.made-by.name') }),
          doc.createTextNode(madeBy[1])
        ]),
        h(doc, 'div', { class: 'about-panel about-yours' }, [h(doc, 'p', { text: t('about.yours') })]),
        h(doc, 'div', { class: 'about-licence' }, [
          h(doc, 'p', { text: t('about.licence') }),
          h(doc, 'div', { class: 'about-buttons' }, [
            readButton(t('about.read-licence'), t('about.read-licence'), function () {
              show({ title: t('about.gpl-name'), parts: [{ heading: '', text: model.licenceText() }] });
            }),
            h(doc, 'a', { class: 'button about-source', href: f.sourceAddress, target: '_blank', rel: 'noopener noreferrer', text: t('about.source') })
          ])
        ]),
        h(doc, 'h3', { class: 'about-h', text: t('about.built-with') }),
        h(doc, 'ul', { class: 'about-built' }, built),
        h(doc, 'h3', { class: 'about-h', text: t('about.thanks') }),
        h(doc, 'ul', { class: 'about-thanks' }, model.thanks().map(function (line) { return h(doc, 'li', { text: line }); })),
        h(doc, 'p', { class: 'about-thanks-to', text: t('about.thanks-to') })
      ];
    }

    function licenceView(v) {
      return [
        h(doc, 'button', { class: 'button about-back', type: 'button', text: t('about.back'), on: { click: function () { show(null); } } }),
        h(doc, 'h3', { class: 'about-h', text: v.title })
      ].concat(v.parts.map(function (p) {
        return h(doc, 'div', { class: 'about-text-part' }, [
          p.heading ? h(doc, 'h4', { class: 'about-text-file', text: p.heading }) : null,
          h(doc, 'pre', { class: 'about-text', tabindex: '0', text: p.text })
        ]);
      }));
    }

    function draw() {
      ui.clear(body);
      (view ? licenceView(view) : main()).forEach(function (n) { body.appendChild(n); });
    }

    var handle = ui.openDialog(root, {
      name: t('about.title'), cls: 'about', escape: function (close) { close(); },
      build: function (close) {
        body = h(doc, 'div', { class: 'about-body', tabindex: '-1' });
        draw();
        return [
          body,
          h(doc, 'div', { class: 'dialog-buttons' }, [
            h(doc, 'button', { class: 'button primary about-close', type: 'button', text: t('about.close'), on: { click: close } })
          ])
        ];
      }
    });
    // Focus starts on the title, so Close shows no ring at once; Tab reaches Close as usual.
    var title = root.querySelector('.dialog.about .dialog-title');
    if (title) { title.setAttribute('tabindex', '-1'); title.focus(); }
    return handle;
  }

  ui.showAbout = showAbout;
})();
