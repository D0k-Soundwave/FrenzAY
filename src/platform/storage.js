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
  // The offline copy's caches are named this and the version (sw.js).
  var CACHE_PREFIX = 'app-';

  // Start completely fresh has begun (wipe, below): nothing more is read or written, so a save on the way
  // out (the page going, an autosave's timer) cannot put back what was wiped.
  function stopped() { return platform.wiping === true; }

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
  // Each write is one request, so its transaction is committed at once
  // (commit, where the browser has it): the commit goes to the browser with
  // the write, instead of after a round trip back to the page that a page
  // reloaded or closed at that moment never makes. Without it, a write made
  // as the page went was lost 13 of 20 times [M, 14 December 2026, local
  // Chromium from the folder, under load].
  function settleWrite(transaction, request, resolve, reject) {
    if (typeof transaction.commit === 'function') {
      try { transaction.commit(); } catch { /* it commits by itself when the request ends */ }
    }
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
  // Every copy kept carries the time it was saved (milliseconds since 1970,
  // from the clock given), so that two copies of one setting can be told
  // apart by age (newerCopy). A copy kept before times were kept has none.
  function clockOf(now) { return typeof now === 'function' ? now : function () { return Date.now(); }; }
  function timeIn(at) { return typeof at === 'number' && isFinite(at) && at > 0 ? at : null; }

  function databaseBackend(first, indexedDB, now) {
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
      record: function (store, key) {
        return run(store, 'readonly', function (os, tx, resolve, reject) {
          var r = os.get(key);
          r.onerror = function () { reject(r.error); };
          r.onsuccess = function () { resolve(r.result ? { value: r.result.value, at: timeIn(r.result.at) } : null); };
        });
      },
      set: function (store, key, value) {
        var at = now();
        return run(store, 'readwrite', function (os, tx, resolve, reject) {
          settleWrite(tx, os.put({ key: key, value: value, at: at }), resolve, reject);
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

  // A copy in the older store, as text: { value, at } (at: see clockOf).
  function readLocal(localStorage, name) {
    var raw = localStorage.getItem(name);
    if (raw === null || raw === undefined) return null;
    var kept = JSON.parse(raw);
    return { value: kept.value, at: timeIn(kept.at) };
  }

  function localBackend(localStorage, now) {
    var name = function (store, key) { return KEY_PREFIX + store + '/' + key; };
    return {
      level: 'localstorage',
      record: function (store, key) {
        return new Promise(function (resolve) { resolve(readLocal(localStorage, name(store, key))); });
      },
      set: function (store, key, value) {
        return new Promise(function (resolve, reject) {
          try { localStorage.setItem(name(store, key), JSON.stringify({ value: value, at: now() })); resolve(); }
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

  function memoryBackend(now) {
    var data = {};
    var name = function (store, key) { return store + '/' + key; };
    return {
      level: 'none',
      record: function (store, key) {
        var k = name(store, key);
        return Promise.resolve(Object.prototype.hasOwnProperty.call(data, k) ? { value: data[k].value, at: data[k].at } : null);
      },
      set: function (store, key, value) { data[name(store, key)] = { value: value, at: now() }; return Promise.resolve(); },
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
      .then(function () { return backend.record(STORES.SETTINGS, key); })
      .then(function (r) { return backend.remove(STORES.SETTINGS, key).then(function () { return !!r && r.value === 1; }); });
  }

  // env: { indexedDB, localStorage, now }. Either store may be missing or may
  // throw when touched; now (the clock, for tests) may be left out. Returns a
  // promise of a storage object; it never rejects.
  function createStorage(env) {
    var now = clockOf(env && env.now);
    var pick = function () {
      var idb;
      try { idb = env && env.indexedDB; } catch { idb = null; }
      var local;
      try { local = env && env.localStorage; } catch { local = null; }

      var useLocal = function () {
        return local && localStorageWorks(local) ? localBackend(local, now) : memoryBackend(now);
      };
      if (!idb) return Promise.resolve(useLocal());
      return openDatabase(idb).then(function (db) {
        var backend = databaseBackend(db, idb, now);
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
        get: function (store, key) {
          if (stopped()) return Promise.resolve(null);
          return backend.record(store, key).then(function (r) { return r ? r.value : null; });
        },
        // The value with the time it was saved: { value, at } (at null if
        // it was kept before times were), or null if none is kept.
        record: function (store, key) { return stopped() ? Promise.resolve(null) : backend.record(store, key); },
        set: function (store, key, value) { return stopped() ? Promise.resolve() : backend.set(store, key, value); },
        remove: function (store, key) { return stopped() ? Promise.resolve() : backend.remove(store, key); },
        keys: function (store) { return stopped() ? Promise.resolve([]) : backend.keys(store); }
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
  // get gives the value or null; record the value with its saved time,
  // { value, at }, or null; set gives true if it was kept. None throws.
  // now: the clock, for tests; may be left out.
  function createQuickSettings(localStorage, now) {
    var clock = clockOf(now);
    var name = function (key) { return KEY_PREFIX + STORES.SETTINGS + '/' + key; };
    var record = function (key) {
      try { return readLocal(localStorage, name(key)); } catch { return null; }
    };
    return {
      get: function (key) { var r = record(key); return r ? r.value : null; },
      record: record,
      set: function (key, value) {
        if (stopped()) return false;
        try { localStorage.setItem(name(key), JSON.stringify({ value: value, at: clock() })); return true; }
        catch { return false; }
      }
    };
  }

  // Which copy of a setting kept in both places stands at start: the newer,
  // by the time each was saved. If either has no saved time, or the times
  // are equal, the database copy wins: it is the durable one. A copy that is
  // there wins over one that is not. quick, database: { value, at } or null.
  // -> 'quick', 'database', or null when neither is there.
  function newerCopy(quick, database) {
    if (!quick && !database) return null;
    if (!database) return 'quick';
    if (!quick) return 'database';
    var q = timeIn(quick.at);
    var d = timeIn(database.at);
    return q !== null && d !== null && q > d ? 'quick' : 'database';
  }

  function sameValue(a, b) {
    try { return JSON.stringify(a) === JSON.stringify(b); } catch { return false; }
  }
  function sameRecord(a, b) {
    return a === b || (!!a && !!b && a.at === b.at && sameValue(a.value, b.value));
  }

  // The one place that reads a setting kept in both places and picks the
  // copy that stands (newerCopy). Every setting the app keeps in both the
  // quick copy and the database is read back through get.
  // quick: { record(key), set(key, value) } answering at once (from
  // createQuickSettings), or null. database: a function giving a promise of
  // { record(key), set(key, value) }, both giving promises.
  // -> {
  //   now(key): the quick copy's value at once, for the first picture; or null;
  //   get(key): a promise of the value that stands, or null; never rejects.
  //     The other copy is made to agree, unless the quick copy changed
  //     while the database was read (a choice made meanwhile stands);
  //   set(key, value): a promise of the database copy kept: true or false.
  // }
  function createKeptSettings(quick, database) {
    var quickRecord = function (key) {
      try { return quick ? quick.record(key) : null; } catch { return null; }
    };
    var db = function () { return Promise.resolve().then(database); };
    return {
      now: function (key) { var r = quickRecord(key); return r ? r.value : null; },
      get: function (key) {
        var mine = quickRecord(key);
        return db().then(function (d) {
          return Promise.resolve(d.record(key)).then(function (theirs) {
            var won = newerCopy(mine, theirs);
            if (won === null) return null;
            var value = won === 'quick' ? mine.value : theirs.value;
            var other = won === 'quick' ? theirs : mine;
            if ((!other || !sameValue(other.value, value)) && sameRecord(quickRecord(key), mine)) {
              if (won === 'quick') Promise.resolve().then(function () { return d.set(key, value); }).then(null, function () { /* the quick copy stands */ });
              else if (quick) { try { quick.set(key, value); } catch { /* the database copy stands */ } }
            }
            return value;
          });
        }).then(null, function () { return mine ? mine.value : null; });
      },
      set: function (key, value) {
        return db().then(function (d) { return d.set(key, value); })
          .then(function (kept) { return kept !== false; }, function () { return false; });
      }
    };
  }

  // ---- Start completely fresh (D0k, 15 December 2026): everything the app keeps in this browser wiped, so
  // the next start is a first visit. The database (songs and their copies, settings, My sounds, the files and
  // folders it remembers), the quick storage under the app's own names (a page opened from a folder shares
  // its storage with every other page opened from a folder, so only the app's names go), the offline copy's
  // caches and the service worker that keeps it. From the moment it is asked, nothing more is written.
  // env: { indexedDB, localStorage, sessionStorage, caches, serviceWorker, location, setTimeout }, any of
  // them missing or throwing when touched; waitMs: how long to wait for each (the database waits while
  // another tab holds it open: it is deleted when that tab lets go). Resolves { database, quick, caches,
  // workers }; never rejects.
  function wipe(env, waitMs) {
    platform.wiping = true;
    var e = env || {};
    var get = function (name) { try { return e[name] || null; } catch { return null; } };
    var wait = typeof waitMs === 'number' ? waitMs : 4000;
    var timed = function (promise, fallback) {
      var later = get('setTimeout');
      if (!later) return promise;
      return Promise.race([promise, new Promise(function (resolve) { later(function () { resolve(fallback); }, wait); })]);
    };
    var database = Promise.resolve(false);
    var idb = get('indexedDB');
    if (idb) {
      database = timed(new Promise(function (resolve) {
        var request;
        try { request = idb.deleteDatabase(DB_NAME); } catch { resolve(false); return; }
        request.onsuccess = function () { resolve(true); };
        request.onerror = function () { resolve(false); };
      }), false);
    }
    var quick = 0;
    ['localStorage', 'sessionStorage'].forEach(function (kind) {
      var store = get(kind);
      if (!store) return;
      try {
        var names = [];
        for (var i = 0; i < store.length; i++) {
          var k = store.key(i);
          if (typeof k === 'string' && k.indexOf(KEY_PREFIX) === 0) names.push(k);
        }
        names.forEach(function (k) { store.removeItem(k); quick++; });
      } catch { /* refused: nothing kept there */ }
    });
    var caches = Promise.resolve(0);
    var cs = get('caches');
    if (cs && typeof cs.keys === 'function') {
      caches = timed(Promise.resolve().then(function () { return cs.keys(); }).then(function (names) {
        var ours = names.filter(function (n) { return n.indexOf(CACHE_PREFIX) === 0; });
        return Promise.all(ours.map(function (n) { return cs.delete(n); })).then(function () { return ours.length; });
      }).then(null, function () { return 0; }), 0);
    }
    var workers = Promise.resolve(0);
    var sw = get('serviceWorker');
    var loc = get('location');
    if (sw && typeof sw.getRegistrations === 'function' && loc) {
      var folder = String(loc.href).split('#')[0].split('?')[0].replace(/[^/]*$/, '');
      workers = timed(Promise.resolve().then(function () { return sw.getRegistrations(); }).then(function (list) {
        var ours = list.filter(function (r) { return r && r.scope === folder; });
        return Promise.all(ours.map(function (r) { return r.unregister(); })).then(function () { return ours.length; });
      }).then(null, function () { return 0; }), 0);
    }
    return Promise.all([database, caches, workers]).then(function (got) {
      return { database: got[0], quick: quick, caches: got[1], workers: got[2] };
    }, function () { return { database: false, quick: quick, caches: 0, workers: 0 }; });
  }

  platform.createStorage = createStorage;
  platform.wipe = wipe;
  platform.createQuickSettings = createQuickSettings;
  platform.newerCopy = newerCopy;
  platform.createKeptSettings = createKeptSettings;
  platform.STORAGE_NAMES = Object.freeze({ database: DB_NAME, keyPrefix: KEY_PREFIX, stores: STORES });
})();
