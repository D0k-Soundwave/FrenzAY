// SPDX-License-Identifier: GPL-3.0-or-later
// Browser storage for settings and recovery copies. Adapted from PixULA's
// storage.js (same author, same licence).
//
// Three levels, tried in order, so that something always works wherever the
// app was opened from (PLT-008, PLT-016):
//   'indexeddb'     the browser's database: the normal case
//   'localstorage'  the older, smaller store, if the database is refused
//   'none'          the browser will keep nothing. Values live in memory for
//                   this tab only, and the app is told so, so that it can
//                   keep recovery copies in a file the user chooses instead.
//
// Names here are neutral on purpose (NFR-009): they are the on-disk identity
// of a user's stored work. A browser has no rename for a database, so these
// must never change, whatever the product is called.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var platform = App.platform = App.platform || {};

  var DB_NAME = 'ay-song-tool';
  var DB_VERSION = 1;
  var KEY_PREFIX = 'ay-song-tool/';
  var STORES = Object.freeze({ SETTINGS: 'settings', RECOVERY: 'recovery' });

  function openDatabase(indexedDB) {
    return new Promise(function (resolve, reject) {
      var request;
      try { request = indexedDB.open(DB_NAME, DB_VERSION); } catch (e) { reject(e); return; }
      request.onerror = function () { reject(request.error || new Error('database refused')); };
      request.onblocked = function () { reject(new Error('database blocked')); };
      request.onsuccess = function () { resolve(request.result); };
      request.onupgradeneeded = function () {
        var db = request.result;
        Object.keys(STORES).forEach(function (k) {
          if (!db.objectStoreNames.contains(STORES[k])) db.createObjectStore(STORES[k], { keyPath: 'key' });
        });
      };
    });
  }

  // Opens the database again: at this version, or as it is when another
  // tab has upgraded it, so long as the stores this app uses are there.
  function reopenDatabase(indexedDB) {
    return openDatabase(indexedDB).then(null, function (e) {
      if (!e || e.name !== 'VersionError') throw e;
      return new Promise(function (resolve, reject) {
        var request = indexedDB.open(DB_NAME);
        request.onerror = function () { reject(request.error || new Error('database refused')); };
        request.onsuccess = function () {
          var d = request.result;
          var all = Object.keys(STORES).every(function (k) { return d.objectStoreNames.contains(STORES[k]); });
          if (all) resolve(d); else { d.close(); reject(new Error('database changed')); }
        };
      });
    });
  }

  // A write is done when its transaction commits, not when its request
  // succeeds: a full disk shows up as the transaction aborting afterwards.
  function settleWrite(transaction, request, resolve, reject) {
    request.onerror = function () { reject(request.error); };
    transaction.oncomplete = function () { resolve(); };
    transaction.onabort = function () {
      reject(transaction.error || request.error || new Error('storage write aborted'));
    };
  }

  // first: the open database. indexedDB: to open it again.
  // Another tab may need the database: a newer version of the app opening
  // it at a higher version, or the browser closing it when its data is
  // cleared. This tab then lets it go at once, so the other is never
  // blocked, and opens it again the next time it is used (finding 20 of
  // the 16 November code review; saving.md 11).
  function databaseBackend(first, indexedDB) {
    var db = null;
    var opening = null;
    function use(d) {
      db = d;
      d.onversionchange = function () { d.close(); if (db === d) db = null; };
      d.onclose = function () { if (db === d) db = null; };
      return d;
    }
    use(first);
    function current() {
      if (db) return Promise.resolve(db);
      if (!opening) {
        opening = reopenDatabase(indexedDB).then(function (d) { opening = null; return use(d); }, function (e) { opening = null; throw e; });
      }
      return opening;
    }
    var attempt = function (d, store, mode, work) {
      return new Promise(function (resolve, reject) {
        try {
          var tx = d.transaction([store], mode);
          work(tx.objectStore(store), tx, resolve, reject);
        } catch (e) { reject(e); }
      });
    };
    var run = function (store, mode, work) {
      return current().then(function (d) {
        return attempt(d, store, mode, work).then(null, function (e) {
          // Closed under us between two uses: open it again, once.
          if (!e || e.name !== 'InvalidStateError') throw e;
          if (db === d) db = null;
          return current().then(function (again) { return attempt(again, store, mode, work); });
        });
      });
    };
    return {
      level: 'indexeddb',
      get: function (store, key) {
        return run(store, 'readonly', function (os, tx, resolve, reject) {
          var r = os.get(key);
          r.onerror = function () { reject(r.error); };
          r.onsuccess = function () { resolve(r.result ? r.result.value : null); };
        });
      },
      set: function (store, key, value) {
        return run(store, 'readwrite', function (os, tx, resolve, reject) {
          settleWrite(tx, os.put({ key: key, value: value }), resolve, reject);
        });
      },
      remove: function (store, key) {
        return run(store, 'readwrite', function (os, tx, resolve, reject) {
          settleWrite(tx, os.delete(key), resolve, reject);
        });
      },
      keys: function (store) {
        return run(store, 'readonly', function (os, tx, resolve, reject) {
          var r = os.getAllKeys();
          r.onerror = function () { reject(r.error); };
          r.onsuccess = function () { resolve(r.result || []); };
        });
      }
    };
  }

  function localBackend(localStorage) {
    var name = function (store, key) { return KEY_PREFIX + store + '/' + key; };
    return {
      level: 'localstorage',
      get: function (store, key) {
        return new Promise(function (resolve) {
          var raw = localStorage.getItem(name(store, key));
          resolve(raw === null || raw === undefined ? null : JSON.parse(raw).value);
        });
      },
      set: function (store, key, value) {
        return new Promise(function (resolve, reject) {
          try { localStorage.setItem(name(store, key), JSON.stringify({ value: value })); resolve(); }
          catch (e) { reject(e); }
        });
      },
      remove: function (store, key) {
        return new Promise(function (resolve) { localStorage.removeItem(name(store, key)); resolve(); });
      },
      keys: function (store) {
        return new Promise(function (resolve) {
          var prefix = KEY_PREFIX + store + '/';
          var out = [];
          for (var i = 0; i < localStorage.length; i++) {
            var k = localStorage.key(i);
            if (k && k.indexOf(prefix) === 0) out.push(k.slice(prefix.length));
          }
          resolve(out);
        });
      }
    };
  }

  function memoryBackend() {
    var data = {};
    var name = function (store, key) { return store + '/' + key; };
    return {
      level: 'none',
      get: function (store, key) {
        var k = name(store, key);
        return Promise.resolve(Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null);
      },
      set: function (store, key, value) { data[name(store, key)] = value; return Promise.resolve(); },
      remove: function (store, key) { delete data[name(store, key)]; return Promise.resolve(); },
      keys: function (store) {
        var prefix = store + '/';
        return Promise.resolve(Object.keys(data)
          .filter(function (k) { return k.indexOf(prefix) === 0; })
          .map(function (k) { return k.slice(prefix.length); }));
      }
    };
  }

  // Blocked site data makes every localStorage access throw, so ask once.
  function localStorageWorks(localStorage) {
    try {
      var probe = KEY_PREFIX + 'probe';
      localStorage.setItem(probe, '1');
      var ok = localStorage.getItem(probe) === '1';
      localStorage.removeItem(probe);
      return ok;
    } catch {
      return false;
    }
  }

  // The database can open and still refuse to keep anything (some private
  // windows). Only a write that commits and reads back proves it.
  function databaseWorks(backend) {
    var key = '__probe__';
    return backend.set(STORES.SETTINGS, key, 1)
      .then(function () { return backend.get(STORES.SETTINGS, key); })
      .then(function (v) { return backend.remove(STORES.SETTINGS, key).then(function () { return v === 1; }); });
  }

  // env: { indexedDB, localStorage }. Either may be missing or may throw when
  // touched. Returns a promise of a storage object; it never rejects.
  function createStorage(env) {
    var pick = function () {
      var idb;
      try { idb = env && env.indexedDB; } catch { idb = null; }
      var local;
      try { local = env && env.localStorage; } catch { local = null; }

      var useLocal = function () {
        return local && localStorageWorks(local) ? localBackend(local) : memoryBackend();
      };
      if (!idb) return Promise.resolve(useLocal());
      return openDatabase(idb).then(function (db) {
        var backend = databaseBackend(db, idb);
        return databaseWorks(backend).then(function (ok) { return ok ? backend : useLocal(); });
      }).catch(useLocal);
    };

    return pick().then(function (backend) {
      return {
        STORES: STORES,
        // 'indexeddb', 'localstorage' or 'none'
        level: backend.level,
        // False when nothing will outlive this tab.
        persistent: backend.level !== 'none',
        get: backend.get,
        set: backend.set,
        remove: backend.remove,
        keys: backend.keys
      };
    });
  }

  // A small setting that must be known at once, before the first picture
  // of the screen (which panels are open, the theme): the database answers
  // a moment too late for that. It is read and written straight to the
  // older store, under the same name and in the same form the
  // 'localstorage' level uses for a setting, so the two never disagree
  // there. It is a second copy, not the record: whoever uses it also saves
  // through the settings proper. localStorage: may be missing or may throw.
  // get gives the value or null; set gives true if it was kept. Neither throws.
  function createQuickSettings(localStorage) {
    var name = function (key) { return KEY_PREFIX + STORES.SETTINGS + '/' + key; };
    return {
      get: function (key) {
        try {
          var raw = localStorage.getItem(name(key));
          return raw === null || raw === undefined ? null : JSON.parse(raw).value;
        } catch {
          return null;
        }
      },
      set: function (key, value) {
        try { localStorage.setItem(name(key), JSON.stringify({ value: value })); return true; }
        catch { return false; }
      }
    };
  }

  platform.createStorage = createStorage;
  platform.createQuickSettings = createQuickSettings;
  platform.STORAGE_NAMES = Object.freeze({ database: DB_NAME, keyPrefix: KEY_PREFIX, stores: STORES });
})();
