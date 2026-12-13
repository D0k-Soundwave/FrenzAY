// SPDX-License-Identifier: GPL-3.0-or-later
// What the About screen shows (docs/design/about.md section 2), without any
// drawing: the name, version and links from the identity file, the
// components and thanks from the notices data (made from the notices file),
// and the licence text. Nothing is fetched.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  function facts() {
    var id = App.identity || {};
    return {
      name: id.name || '', version: App.version || id.version || '', date: id.releaseDate || '',
      webAddress: id.webAddress || '', authorAddress: id.authorAddress || '', sourceAddress: id.sourceAddress || ''
    };
  }

  // "Version 1.0.0 · 30 November 2026"; with no release date, the version alone.
  function versionLine(f) {
    return f.date ? ui.t('about.version', { version: f.version, date: f.date }) : ui.t('about.version.undated', { version: f.version });
  }

  // One row for each component the app ships: { name, author, licence, texts: [{ file, text }] }.
  function components() {
    return ((ui.notices && ui.notices.components) || []).map(function (c) {
      return { name: c.name, author: c.author, licence: c.licence, texts: c.texts };
    });
  }

  function thanks() { return ((ui.notices && ui.notices.thanks) || []).slice(); }

  function licenceText() { return ui.gplText || ''; }

  ui.aboutModel = { facts: facts, versionLine: versionLine, components: components, thanks: thanks, licenceText: licenceText };
})();
