// SPDX-License-Identifier: GPL-3.0-or-later
// The reader of an address as typed and the check of a label prefix, for the
// game build's options and the Export dialog.
//
//   parseAddress(text) -> a number, or null: decimal, #8000, $8000, 0x8000
//   isPrefix(text)     -> whether it is a label prefix the design allows
//
// Loaded on first use, with the Share stage and the Export dialog.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var formats = App.formats = App.formats || {};

  function parseAddress(text) {
    var s = String(text === undefined || text === null ? '' : text).trim();
    var m;
    if (/^\d+$/.test(s)) return parseInt(s, 10);
    if ((m = s.match(/^(?:#|\$|0x)([0-9a-f]+)$/i))) return parseInt(m[1], 16);
    return null;
  }
  function isPrefix(text) { return /^[A-Za-z][A-Za-z0-9_]{0,7}$/.test(String(text)); }

  formats.parseAddress = parseAddress;
  formats.isPrefix = isPrefix;
})();
