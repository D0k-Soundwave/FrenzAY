// SPDX-License-Identifier: GPL-3.0-or-later
// Keys proof page: which of the grid's keys a browser hands to a page
// (docs/design/pro-grid.md, section 3). For a person at a real keyboard,
// and for the browser test, which reads window.proof.
//
// With ?let=1 in the address the page does not stop the browser's own
// action, so the test can see which keys the browser itself turns into
// Copy, Cut or Paste.
'use strict';
(function () {
  // name, then what must match: ctrl, alt, shift, and the key's code.
  var WANTED = [
    ['Ctrl+I', { ctrl: true, code: 'KeyI' }],
    ['Ctrl+A', { ctrl: true, code: 'KeyA' }],
    ['Ctrl+Backspace', { ctrl: true, code: 'Backspace' }],
    ['Ctrl+Delete', { ctrl: true, code: 'Delete' }],
    ['Ctrl+Alt+V', { ctrl: true, alt: true, code: 'KeyV' }],
    ['Ctrl+Insert', { ctrl: true, code: 'Insert' }],
    ['Shift+Insert', { shift: true, code: 'Insert' }],
    ['Shift+Delete', { shift: true, code: 'Delete' }],
    ['Alt+Backspace', { alt: true, code: 'Backspace' }],
    ['Alt+Enter', { alt: true, code: 'Enter' }],
    ['Ctrl+Left', { ctrl: true, code: 'ArrowLeft' }],
    ['Ctrl+Right', { ctrl: true, code: 'ArrowRight' }],
    ['Shift+Page Up', { shift: true, code: 'PageUp' }],
    ['Shift+Page Down', { shift: true, code: 'PageDown' }],
    ['Insert', { code: 'Insert' }],
    ['Backspace', { code: 'Backspace' }],
    ['Escape', { code: 'Escape' }],
    ['Number pad 1, Num Lock on', { code: 'Numpad1', key: '1' }],
    ['Number pad 1, Num Lock off', { code: 'Numpad1', notKey: '1' }],
    ['Main row 1', { code: 'Digit1' }],
    ['Number pad +', { code: 'NumpadAdd' }],
    ['Number pad -', { code: 'NumpadSubtract' }],
    ['Ctrl + number pad +', { ctrl: true, code: 'NumpadAdd' }],
    ['Ctrl + number pad -', { ctrl: true, code: 'NumpadSubtract' }],
    // Saving and opening (docs/design/saving.md 5): the browser's own
    // "open file" and "save page" must not appear.
    ['Ctrl+O', { ctrl: true, code: 'KeyO' }],
    ['Ctrl+S', { ctrl: true, code: 'KeyS' }],
    ['Ctrl+Shift+S', { ctrl: true, shift: true, code: 'KeyS' }],
    // Export again with the same settings (import-export.md 3).
    ['Ctrl+E', { ctrl: true, code: 'KeyE' }],
    // The display modes (docs/15-notation-and-tab.md 1): Alt and a main-row
    // digit, since Chrome and Edge keep Ctrl and a digit for their tabs;
    // Ctrl+\ swaps the Split panes.
    ['Alt+1', { alt: true, code: 'Digit1' }],
    ['Alt+2', { alt: true, code: 'Digit2' }],
    ['Alt+3', { alt: true, code: 'Digit3' }],
    ['Alt+4', { alt: true, code: 'Digit4' }],
    ['Ctrl+Backslash', { ctrl: true, code: 'Backslash' }],
    ['Alt+F', { alt: true, code: 'KeyF' }],
    ['Alt+E', { alt: true, code: 'KeyE' }],
    ['Alt+S', { alt: true, code: 'KeyS' }],
    ['Alt+V', { alt: true, code: 'KeyV' }],
    ['Alt+P', { alt: true, code: 'KeyP' }],
    ['Alt+I', { alt: true, code: 'KeyI' }],
    ['Alt+T', { alt: true, code: 'KeyT' }],
    ['Alt+H', { alt: true, code: 'KeyH' }]
  ];

  var letThrough = /[?&]let=1/.test(window.location.search);
  var proof = window.proof = { keys: [], clipboard: [], got: {}, letThrough: letThrough };
  var pad = document.getElementById('pad');
  var body = document.getElementById('rows');
  var status = document.getElementById('status');
  var rows = {};

  WANTED.forEach(function (item) {
    var tr = document.createElement('tr');
    [item[0], 'no', ''].forEach(function (text) {
      var td = document.createElement('td');
      td.textContent = text;
      tr.appendChild(td);
    });
    body.appendChild(tr);
    rows[item[0]] = tr;
  });

  function matches(want, e) {
    return !!want.ctrl === e.ctrlKey && !!want.alt === e.altKey && !!want.shift === e.shiftKey &&
      want.code === e.code && (want.key === undefined || want.key === e.key) &&
      (want.notKey === undefined || want.notKey !== e.key);
  }

  pad.addEventListener('keydown', function (e) {
    if (e.key === 'Control' || e.key === 'Alt' || e.key === 'Shift' || e.key === 'Meta') return;
    var seen = { key: e.key, code: e.code, location: e.location, ctrl: e.ctrlKey, alt: e.altKey, shift: e.shiftKey };
    if (!letThrough) e.preventDefault();
    seen.stopped = e.defaultPrevented;
    proof.keys.push(seen);
    var text = 'key "' + e.key + '", code ' + e.code + ', place ' + e.location;
    WANTED.forEach(function (item) {
      if (!matches(item[1], e)) return;
      proof.got[item[0]] = seen;
      rows[item[0]].className = 'got';
      rows[item[0]].children[1].textContent = 'yes';
      rows[item[0]].children[2].textContent = text;
    });
    status.textContent = 'Last: ' + text + '. ' + Object.keys(proof.got).length + ' of ' + WANTED.length + ' seen.';
  });

  ['copy', 'cut', 'paste'].forEach(function (name) {
    document.addEventListener(name, function (e) {
      proof.clipboard.push(name);
      e.preventDefault();
    });
  });

  // Nothing else on the page may be left selected by a key the page stopped.
  proof.selected = function () { return String(window.getSelection()); };
  proof.names = WANTED.map(function (item) { return item[0]; });
  document.body.setAttribute('data-ready', 'true');
})();
