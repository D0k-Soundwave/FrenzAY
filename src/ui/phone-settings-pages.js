// SPDX-License-Identifier: GPL-3.0-or-later
// The phone's Settings pages (UIX-021; boards phone-281 to phone-285): Look and time, Background parts and game size,
// Files, Sound with Keyboard and Saving, and About. The settings are the Settings dialog's own (settings.js draws them
// into the page; every change is kept at once as there), so nothing here keeps a setting of its own. The list page that
// opens them (board phone-280) is the Settings edge button's list.
//
// Each page: ui.phoneBodies[name](ctx) -> { up, title(), sub(), enter(), draw(host) }
//   ctx: { doc, store, redraw(), commands(), isOpen(name) }
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  var bodies = ui.phoneBodies = ui.phoneBodies || {};

  var kept = null;        // the options the Settings dialog is made from, read once for the pages
  var recording = null;

  function settingsBody(name, titleId, subId) {
    return function (ctx) {
      var doc = ctx.doc, h = ui.h, t = ui.t;
      function load() {
        var c = ctx.commands();
        if (!c || !c.settingsOptions) return;
        c.settingsOptions().then(function (o) {
          if (!o) return;
          // A change is kept in the options too, so the next drawing of the page starts from it.
          var keep = o.change;
          o.change = function (next) { o.value = next; keep(next); };
          kept = o;
          if (ctx.isOpen(name)) ctx.redraw();
        });
      }
      return {
        up: 'edge',
        title: function () { return t(titleId); },
        sub: function () { return t(subId); },
        enter: function () { kept = null; load(); },
        draw: function (host) {
          if (!kept || !ui.showSettings) { host.appendChild(h(doc, 'p', { class: 'pp-note', text: t('phone.find.loading') })); return; }
          if (recording) recording.stop();
          var opts = {};
          Object.keys(kept).forEach(function (k) { opts[k] = kept[k]; });
          opts.into = host;
          opts.parts = ui.phoneMenuModel.settingsParts(name);
          recording = ui.showSettings(ctx.root(), opts);
          host.classList.add('pp-settings');
          host.appendChild(h(doc, 'p', { class: 'pp-note', text: t('settings.kept') }));
        }
      };
    };
  }
  bodies['set-look'] = settingsBody('set-look', 'phone.set.look.title', 'phone.set.sub');
  bodies['set-background'] = settingsBody('set-background', 'phone.set.background.title', 'phone.set.sub');
  bodies['set-files'] = settingsBody('set-files', 'phone.set.files.title', 'phone.set.sub');
  bodies['set-sound'] = settingsBody('set-sound', 'phone.set.sound.title', 'phone.set.sub');

  // ---- About (board phone-285): what the About screen holds, as a page; the licence texts open in place
  bodies['set-about'] = function (ctx) {
    var doc = ctx.doc, h = ui.h, t = ui.t;
    var view = null;   // null, or { title, parts }
    var built = false;
    return {
      up: 'edge',
      title: function () { return ui.hasString('about.title') ? t('about.title') : t('phone.item.settings.about'); },
      sub: function () { return ui.aboutModel ? ui.aboutModel.versionLine(ui.aboutModel.facts()) : ''; },
      enter: function () { view = null; built = false; App.load('about').then(function () { ctx.redraw(); }); },
      draw: function (host) {
        var model = ui.aboutModel;
        if (!model) { host.appendChild(h(doc, 'p', { class: 'pp-note', text: t('phone.find.loading') })); return; }
        var f = model.facts();
        function go(next) { view = next; ctx.redraw(); }
        if (view) {
          host.appendChild(h(doc, 'button', { class: 'pp-big about-back', type: 'button', text: t('about.back'), on: { click: function () { go(null); } } }));
          host.appendChild(h(doc, 'h2', { class: 'pp-label', text: view.title }));
          view.parts.forEach(function (p) {
            if (p.heading) host.appendChild(h(doc, 'h3', { class: 'pp-label', text: p.heading }));
            host.appendChild(h(doc, 'pre', { class: 'about-text', tabindex: '0', text: p.text }));
          });
          return;
        }
        if (built) {
          host.appendChild(h(doc, 'button', { class: 'pp-big about-back', type: 'button', text: t('about.back'), on: { click: function () { built = false; ctx.redraw(); } } }));
          host.appendChild(h(doc, 'h2', { class: 'pp-label', text: t('about.built-with') }));
          model.components().forEach(function (c) {
            host.appendChild(h(doc, 'div', { class: 'pp-card-box about-component' }, [
              h(doc, 'b', { text: c.name }), h(doc, 'span', { class: 'pp-note', text: c.licence }),
              h(doc, 'button', { class: 'pp-big', type: 'button', 'aria-label': t('about.licence-of', { name: c.name }), text: t('about.licence-text'),
                on: { click: function () { go({ title: c.name, parts: c.texts.map(function (x) { return { heading: c.texts.length > 1 ? x.file : '', text: x.text }; }) }); } } })
            ]));
          });
          host.appendChild(h(doc, 'h2', { class: 'pp-label', text: t('about.thanks') }));
          model.thanks().forEach(function (line) { host.appendChild(h(doc, 'p', { class: 'pp-note', text: line })); });
          host.appendChild(h(doc, 'p', { class: 'pp-note', text: t('about.thanks-to') }));
          return;
        }
        var madeBy = t('about.made-by', { name: '' }).split('');
        host.appendChild(h(doc, 'div', { class: 'pp-two' }, [
          h(doc, 'section', { class: 'pp-card-box' }, [
            h(doc, 'b', { class: 'about-name', text: f.name }),
            h(doc, 'p', { class: 'pp-note', text: t('about.tagline') }),
            h(doc, 'p', { class: 'pp-note' }, [doc.createTextNode(madeBy[0]), h(doc, 'a', { class: 'about-web', href: f.authorAddress, target: '_blank', rel: 'noopener noreferrer', text: t('about.made-by.name') }), doc.createTextNode(madeBy[1])]),
            h(doc, 'div', { class: 'about-panel about-yours' }, [h(doc, 'p', { text: t('about.yours') })])
          ]),
          h(doc, 'section', { class: 'pp-card-box' }, [
            h(doc, 'p', { class: 'pp-note', text: t('about.licence') }),
            h(doc, 'button', { class: 'pp-big about-read', type: 'button', text: t('about.read-licence'), on: { click: function () { go({ title: t('about.gpl-name'), parts: [{ heading: '', text: model.licenceText() }] }); } } }),
            h(doc, 'a', { class: 'pp-big about-source', href: f.sourceAddress, target: '_blank', rel: 'noopener noreferrer', text: t('about.source') }),
            h(doc, 'button', { class: 'pp-big about-built-with', type: 'button', text: t('phone.about.built'), on: { click: function () { built = true; ctx.redraw(); } } })
          ])
        ]));
      }
    };
  };
})();
