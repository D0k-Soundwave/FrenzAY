// SPDX-License-Identifier: GPL-3.0-or-later
// The one door for every piece of text the interface shows (NFR-007,
// BGN-005). Text lives in a table per language (strings-en.js); nothing
// else in the app holds a sentence of its own.
//
// An entry is either one text, or { pro, simple } where the two views word
// it differently. In a text, {app} is the product name from the identity
// file (NFR-009) and any other {word} is filled from the values given.
// A whole number of four or more digits is written with commas
// ("11,787 bytes", help text S.3); a value given as text is left as it is.
//
// Pure: no page.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  var tables = {};
  var language = 'en';
  // The view on screen: a control asks for its id and gets the word for
  // this view unless it names one (simple-build-plan.md slice 1).
  var current = 'pro';

  function setView(view) { current = view === 'simple' ? 'simple' : 'pro'; }
  function view() { return current; }

  // A table may come in parts: wording a feature loaded on first use
  // brings joins the language's table (NFR-008).
  function addStrings(code, table) {
    var into = tables[code] = tables[code] || {};
    Object.keys(table).forEach(function (key) { into[key] = table[key]; });
  }

  function written(value) {
    if (typeof value !== 'number' || !Number.isInteger(value)) return String(value);
    var digits = String(Math.abs(value));
    var out = '';
    while (digits.length > 3) { out = ',' + digits.slice(-3) + out; digits = digits.slice(0, -3); }
    return (value < 0 ? '-' : '') + digits + out;
  }

  function fill(text, values) {
    return text.replace(/\{([A-Za-z]+)\}/g, function (whole, name) {
      if (values && values[name] !== undefined) return written(values[name]);
      if (name === 'app') return App.identity.name;
      return whole;
    });
  }

  // key: a name in the table. values: what to put in the {marks}.
  // view: 'pro' or 'simple' (default: the view on screen, see setView).
  // A key the table lacks comes back as [key], so a gap shows on screen
  // and in tests instead of passing for text.
  function t(key, values, view) {
    var table = tables[language] || {};
    var entry = table[key];
    if (entry === undefined) return '[' + key + ']';
    var which = view === undefined || view === null ? current : view;
    var text = typeof entry === 'string' ? entry : (entry[which === 'simple' ? 'simple' : 'pro'] || entry.pro);
    return fill(text, values);
  }

  function hasString(key) { return (tables[language] || {})[key] !== undefined; }

  // Every id in a language's table (for the tests that check the wording).
  function stringIds(code) { return Object.keys(tables[code || language] || {}); }

  ui.addStrings = addStrings;
  ui.t = t;
  ui.hasString = hasString;
  ui.stringIds = stringIds;
  ui.setView = setView;
  ui.view = view;
})();
