// SPDX-License-Identifier: GPL-3.0-or-later
// Open recent (docs/design/import-export.md 12.1 point 4): every file
// opened or saved, of any type, newest first, so it can be opened again by
// the same route as File, Open.
//
// A file is kept by its handle where the browser gave one (the file
// pickers, a folder); the handle lets the app read the file as it is now.
// A file with no handle (an ordinary file input, a download) is kept by its
// bytes, while they are small; a larger one with no handle cannot be
// opened again, so it is not listed.
//
// Only the browser's database can hold a handle or bytes; where the app
// has only the page's quick storage, or nothing, the list lasts this visit.
//
// This file is pure logic over a storage object (see storage.js), so it runs
// in the test runner with an in-memory store.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var platform = App.platform = App.platform || {};

  var KEY = 'recentFiles';
  // How many files the list keeps [A]: a menu of ten rows fits under the
  // File menu at 1366 x 768 without scrolling, and ten more than covers the
  // three "Carry on" shows. A guess; nothing else depends on it.
  var MAX_FILES = 10;
  // The largest file kept by its bytes [A]: 1 MiB. A song file is played
  // from a Spectrum's memory, which is 128 KiB at most on the machines of
  // release 1 [P: ZX Spectrum 128K], so it is smaller; a recording is
  // usually larger. Ten at most is 10 MiB [C: 10 x 1 MiB] in the browser's
  // database. A guess; a larger file with no handle is only left off the list.
  var MAX_BYTES = 1024 * 1024;

  // options: { now }
  function createRecentFiles(storage, options) {
    var o = options || {};
    var now = o.now || function () { return Date.now(); };
    var lasting = !!storage && storage.level === 'indexeddb';
    var memory = [];
    // Set when the database refused the list (full, or something in it it
    // cannot hold): from then on the list lasts this visit, as it was.
    var refused = false;
    var seq = 0;

    function load() {
      if (!lasting || refused) return Promise.resolve(memory.slice());
      return Promise.resolve().then(function () { return storage.get(storage.STORES.SETTINGS, KEY); })
        .then(function (list) { return Array.isArray(list) ? list : []; }, function () { return []; });
    }
    function store(list) {
      memory = list.slice();
      if (!lasting || refused) return Promise.resolve();
      return Promise.resolve().then(function () { return storage.set(storage.STORES.SETTINGS, KEY, list); }).then(null, function () { refused = true; });
    }

    // Whether two entries are the same file: the same handle, else (for
    // files kept by their bytes) the same name.
    function same(a, b) {
      if (a.handle && b.handle) {
        if (typeof a.handle.isSameEntry !== 'function') return Promise.resolve(a.handle === b.handle);
        return Promise.resolve().then(function () { return a.handle.isSameEntry(b.handle); }).then(function (x) { return !!x; }, function () { return false; });
      }
      return Promise.resolve(!a.handle && !b.handle && a.name === b.name);
    }

    // file: { name, handle, bytes }. Resolves true if it is listed.
    function remember(file) {
      if (!file || !file.name) return Promise.resolve(false);
      var handle = file.handle || null;
      var bytes = null;
      if (!handle && file.bytes && file.bytes.length <= MAX_BYTES) bytes = new Uint8Array(file.bytes);
      if (!handle && !bytes) return Promise.resolve(false);
      seq += 1;
      var entry = { id: 'f' + now() + '-' + seq, name: String(file.name), time: now(), handle: handle, bytes: bytes };
      return load().then(function (list) {
        return Promise.all(list.map(function (e) { return same(e, entry); })).then(function (dup) {
          var kept = list.filter(function (e, i) { return !dup[i]; });
          kept.unshift(entry);
          return store(kept.slice(0, MAX_FILES));
        });
      }).then(function () { return true; });
    }

    // Newest first: [{ id, name, time }].
    function list() {
      return load().then(function (l) {
        return l.map(function (e) { return { id: e.id, name: e.name, time: e.time }; });
      });
    }

    function forget(id) {
      return load().then(function (l) { return store(l.filter(function (e) { return e.id !== id; })); });
    }

    // Reads a listed file as it is now. Resolves
    //   { ok: true, file: { name, bytes, handle } };
    //   { ok: false, cancelled: true } when the user did not let the browser
    //     read it this time (it stays listed);
    //   { ok: false, gone: true, name, error } when it cannot be read (no
    //     longer there): it leaves the list; error is the browser's words.
    function read(id) {
      return load().then(function (l) {
        var e = l.filter(function (x) { return x.id === id; })[0];
        if (!e) return { ok: false, gone: true, name: '', error: '' };
        var gone = function (err) {
          return forget(id).then(function () { return { ok: false, gone: true, name: e.name, error: (err && err.message) || String(err || '') }; });
        };
        if (!e.handle) return e.bytes ? { ok: true, file: { name: e.name, bytes: new Uint8Array(e.bytes), handle: null } } : gone();
        var h = e.handle;
        return Promise.resolve().then(function () {
          if (typeof h.queryPermission !== 'function') return 'granted';
          return h.queryPermission({ mode: 'read' });
        }).then(function (p) {
          if (p === 'granted' || typeof h.requestPermission !== 'function') return p;
          return h.requestPermission({ mode: 'read' });
        }).then(function (p) {
          if (p !== 'granted') return { ok: false, cancelled: true };
          return Promise.resolve().then(function () { return h.getFile(); }).then(function (f) {
            return f.arrayBuffer().then(function (buf) { return { ok: true, file: { name: f.name || e.name, bytes: new Uint8Array(buf), handle: h } }; });
          }).then(null, gone);
        }, function () { return { ok: false, cancelled: true }; });
      });
    }

    return { remember: remember, list: list, read: read, forget: forget, lasting: lasting };
  }

  platform.createRecentFiles = createRecentFiles;
  platform.RECENT_FILES_MAX = MAX_FILES;
  platform.RECENT_FILE_BYTES_MAX = MAX_BYTES;
})();
