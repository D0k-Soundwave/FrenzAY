// SPDX-License-Identifier: GPL-3.0-or-later
// The platform adapter: the one object the rest of the app uses for files,
// autosave and recovery (docs/02-architecture.md, "src/platform"). It is
// built from an environment so that tests can swap in fakes; the app builds
// it from the real window.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var platform = App.platform = App.platform || {};

  // The mark inside a recovery-copy file. Neutral on purpose (NFR-009).
  var RECOVERY_MARK = 'ay-song-tool-recovery';

  function encodeText(text) { return new TextEncoder().encode(text); }
  function decodeText(bytes) { return new TextDecoder('utf-8').decode(bytes); }

  // env: { window, document, indexedDB, localStorage, now }
  // Resolves the adapter. Never rejects: with nothing available it still
  // returns an adapter whose storage level is 'none'.
  // One tab per song (docs/design/saving.md 11), through the browser's
  // locks: a tab holds a lock named after the song while the song is open
  // there, and the browser lets it go when the tab closes. Measured
  // 21 November 2026 [M]: a lock held in one tab is seen from another, from
  // a folder and from a web address, in Chrome 157, Chromium 158, Brave 158
  // and Firefox 159. Where a browser has no locks, every song counts as
  // free. Lock names are neutral (NFR-009).
  function createTabs(navigator) {
    var locks = navigator && navigator.locks && typeof navigator.locks.request === 'function' ? navigator.locks : null;
    var letGo = {};      // songId -> function that lets the lock go
    var name = function (songId) { return 'song:' + songId; };
    return {
      // Resolves true once this tab holds the song, false if another does.
      hold: function (songId) {
        if (!locks || letGo[songId]) return Promise.resolve(true);
        return new Promise(function (resolve) {
          locks.request(name(songId), { ifAvailable: true }, function (lock) {
            if (!lock) { resolve(false); return null; }
            return new Promise(function (release) { letGo[songId] = release; resolve(true); });
          }).then(null, function () { resolve(true); });
        });
      },
      drop: function (songId) {
        var release = letGo[songId];
        delete letGo[songId];
        if (release) release();
      },
      // Resolves true if another tab has the song open.
      elsewhere: function (songId) {
        if (!locks || letGo[songId]) return Promise.resolve(false);
        return Promise.resolve(locks.request(name(songId), { ifAvailable: true }, function (lock) { return !lock; }))
          .then(null, function () { return false; });
      }
    };
  }

  // The waiting change, handed over as the page goes (saving.md 2). A page
  // that is going may be stopped before a database write ends: measured
  // 4 December 2026, a note typed then reload at once came back 4 of 8
  // times in Chromium and 3 of 4 in Firefox [M]. The page's quick storage
  // is written at once, in that same moment; the next start moves the song
  // into its kept copies (settleLeaving). One song at a time: the newest
  // hand-over replaces the one before.
  // The database keeps a second copy, written as the song changes
  // (keepLeavingCopy): Chromium, from the folder, sometimes starts the
  // reloaded page without a value its page before had written to the quick
  // storage [M, 13 December 2026, CI runner, a bare page in a new browser
  // context: 2 of 80 lost, one with 1 s between the write and the reload;
  // the database 0 of 80; a web address 0 of 80; Firefox 0 of 160].
  // record: { songId, title, time, text }. Returns true when written.
  var LEAVING = 'leaving';
  function leavingKey() { return platform.STORAGE_NAMES.keyPrefix + LEAVING; }
  function keepLeaving(localStorage, record) {
    try {
      // nothing is handed over once Start completely fresh has begun (storage.js, wipe)
      if (!localStorage || platform.wiping === true) return false;
      localStorage.setItem(leavingKey(), JSON.stringify(record));
      return true;
    } catch {
      return false;
    }
  }
  // Takes out the hand-over of one song, once a copy of it is written or it
  // is saved; another song's hand-over (another tab's) is left alone.
  function forgetLeaving(localStorage, songId) {
    try {
      var text = localStorage ? localStorage.getItem(leavingKey()) : null;
      if (text === null || text === undefined) return false;
      var record = JSON.parse(text);
      if (!record || record.songId !== songId) return false;
      localStorage.removeItem(leavingKey());
      return true;
    } catch {
      return false;
    }
  }

  // Moves a hand-over into the kept copies, unless a newer copy is already
  // kept. Resolves whether it was written; never rejects. The hand-over is
  // taken out first, so that where the quick storage is the only storage
  // its room is free for the copy; if the copy cannot be written, it is put
  // back for the next start, unless a newer hand-over has come meanwhile.
  // Never lost on a refused write.
  function validLeaving(record) {
    return !!record && typeof record.songId === 'string' && typeof record.text === 'string' && typeof record.time === 'number';
  }
  // One hand-over into the kept copies, unless a newer copy is kept.
  // Resolves { kept, ok }: ok false when the copy could not be written.
  function keepHandedOver(recovery, record) {
    return recovery.load(record.songId).then(function (newest) {
      if (newest && newest.time >= record.time) return { kept: false, ok: true };
      return recovery.autosave(record.songId, record.title, record.text, record.time).then(function (r) {
        return { kept: !!(r && r.ok), ok: !!(r && r.ok) };
      });
    }).then(null, function () { return { kept: false, ok: false }; });
  }
  // storage: the app's storage (createStorage), whose copy of the hand-over
  // (keepLeavingCopy) is moved the same way; null where there is none.
  function settleLeaving(localStorage, recovery, storage) {
    var record = null;
    var text = null;
    try {
      text = localStorage ? localStorage.getItem(leavingKey()) : null;
      if (text !== null && text !== undefined) {
        localStorage.removeItem(leavingKey());
        record = JSON.parse(text);
      }
    } catch {
      record = null;
    }
    if (!validLeaving(record)) record = null;
    var putBack = function () {
      try {
        if (localStorage.getItem(leavingKey()) === null) localStorage.setItem(leavingKey(), text);
      } catch { /* the browser refuses: nothing more can be done */ }
      return false;
    };
    var quick = !record ? Promise.resolve(false) : keepHandedOver(recovery, record).then(function (r) {
      return r.ok ? r.kept : putBack();
    });
    // The database's copy, for when the quick storage lost its own (see
    // keepLeavingCopy). Taken out only once its song is kept.
    var kept = !storage ? Promise.resolve(null) : storage.get(storage.STORES.SETTINGS, LEAVING).then(null, function () { return null; });
    return Promise.all([quick, kept]).then(function (got) {
      var copy = got[1];
      if (!copy) return got[0];
      if (!validLeaving(copy)) return storage.remove(storage.STORES.SETTINGS, LEAVING).then(function () { return got[0]; }, function () { return got[0]; });
      return keepHandedOver(recovery, copy).then(function (r) {
        if (!r.ok) return got[0];
        return storage.remove(storage.STORES.SETTINGS, LEAVING).then(null, function () { /* taken out at the next start */ })
          .then(function () { return got[0] || r.kept; });
      });
    });
  }

  function createAdapter(env) {
    var files = platform.createFiles({ window: env.window, document: env.document });
    var tabs = createTabs(env.navigator);
    return platform.createStorage({ indexedDB: env.indexedDB, localStorage: env.localStorage, now: env.now })
      .then(function (storage) {
        var recovery = platform.createRecovery(storage, { now: env.now, keep: env.keep });
        var recentFiles = platform.createRecentFiles(storage, { now: env.now });
        // The last folder of each kind of picker, kept across visits
        // (the folder rule of 5 December 2026): only in the browser's database, which can hold a file
        // handle; the page's quick storage cannot, so nothing is kept there.
        var handles = storage.level !== 'indexeddb' ? Promise.resolve() : files.keepHandles({
          get: function (kind) { return storage.get(storage.STORES.SETTINGS, 'lastFolder.' + kind); },
          set: function (kind, handle) { return storage.set(storage.STORES.SETTINGS, 'lastFolder.' + kind, handle); },
          remove: function (kind) { return storage.remove(storage.STORES.SETTINGS, 'lastFolder.' + kind); }
        }).then(null, function () { /* none kept: the pickers open where the browser chooses */ });
        // A song handed over as the page went is kept before anything asks.
        return Promise.all([settleLeaving(env.localStorage, recovery, storage), handles]).then(function () { return adapterOf(storage, recovery, recentFiles); });
      });

    function adapterOf(storage, recovery, recentFiles) {
        // A file saved goes on Open recent (import-export.md 12.1 point 4);
        // the save stands whatever the list does.
        var listSaved = function (name, handle, bytes) {
          return recentFiles.remember({ name: name, handle: handle || null, bytes: bytes }).then(null, function () { return false; });
        };
        return {
          // --- files
          openFile: files.openFile,
          saveFile: function (name, bytes, options) {
            return files.saveFile(name, bytes, options).then(function (result) {
              return result.ok ? listSaved(result.name || name, result.handle, bytes).then(function () { return result; }) : result;
            }).then(function (result) {
              if (!result.ok || !options || !options.songId) return result;
              // A song saved into a file by its handle, or through the save
              // dialog, has nothing left to offer back: its copies go.
              // A download is different: the browser never says whether the
              // user kept it, cancelled it or had it blocked. So the copies
              // stay, and only the offer at the next start ends
              // (docs/design/saving.md 6).
              var mark = result.how === 'download' ? recovery.markDownloaded : recovery.markSaved;
              return mark(options.songId).then(function () { return result; });
            });
          },

          // Writes into a file chosen earlier (its handle), with no dialog
          // or download if that fails: { ok } or { ok: false, error }.
          writeFile: files.writeFile,

          // Several files into one folder chosen once (import-export.md 3).
          chooseFolder: files.chooseFolder,
          saveInFolder: function (folder, name, bytes) {
            return files.saveInFolder(folder, name, bytes).then(function (result) {
              return result.ok ? listSaved(name, result.handle, bytes).then(function () { return result; }) : result;
            });
          },

          // --- Open recent (import-export.md 12.1 point 4)
          // Every file opened or saved, newest first: [{ id, name, time }].
          listRecentFiles: recentFiles.list,
          // A file opened: { name, handle, bytes }. Resolves true if listed.
          rememberFile: function (file) { return recentFiles.remember(file).then(null, function () { return false; }); },
          // Reads a listed file as it is now: { ok: true, file: { name,
          // bytes, handle } } or { ok: false, gone: true, name } (it has
          // left the list).
          readRecentFile: recentFiles.read,

          // --- one tab per song (saving.md 11)
          holdSong: tabs.hold,
          dropSong: tabs.drop,
          songOpenElsewhere: tabs.elsewhere,

          // --- the hand-over's copy in the database (keepLeaving): written
          // as the song changes, so that it is there even when the quick
          // storage loses its own. Resolve true when written; never reject.
          keepLeavingCopy: function (record) {
            if (!validLeaving(record)) return Promise.resolve(false);
            return storage.set(storage.STORES.SETTINGS, LEAVING, record).then(function () { return true; }, function () { return false; });
          },
          // Takes out that song's copy only, as forgetLeaving does.
          forgetLeavingCopy: function (songId) {
            return storage.get(storage.STORES.SETTINGS, LEAVING).then(function (record) {
              if (!record || record.songId !== songId) return false;
              return storage.remove(storage.STORES.SETTINGS, LEAVING).then(function () { return true; });
            }).then(null, function () { return false; });
          },

          // --- autosave and recovery
          autosave: recovery.autosave,
          loadAutosave: recovery.load,
          listAutosaves: recovery.list,
          pendingRestore: recovery.pending,
          // Every song kept on this computer, newest first ("Carry on").
          listRecent: recovery.recent,
          // The user chose not to restore: not offered again until changed.
          declineRestore: recovery.decline,
          discardAutosaves: recovery.discard,

          // --- recovery copies in a file (PLT-016)
          // When the browser will keep nothing (appInfo().storagePersistent
          // is false), the newest autosave can be written to a file the user
          // chooses. Pass the handle from the first save back in and later
          // copies go to the same file without asking again.
          saveRecoveryCopy: function (songId, options) {
            return recovery.load(songId).then(function (record) {
              if (!record) return { ok: false, error: 'nothing to save' };
              var text = JSON.stringify({
                mark: RECOVERY_MARK, version: 1,
                songId: record.songId, title: record.title, time: record.time, text: record.text
              });
              var name = (options && options.name) || 'recovery-copy.json';
              return files.saveFile(name, encodeText(text), {
                handle: options && options.handle, accept: ['.json'], description: 'Recovery copy', kind: 'backup'
              });
            });
          },
          // Reads a recovery-copy file back. Resolves { songId, title, time,
          // text } or null if the bytes are not a recovery copy.
          readRecoveryCopy: function (bytes) {
            try {
              var data = JSON.parse(decodeText(bytes));
              if (!data || data.mark !== RECOVERY_MARK || typeof data.text !== 'string') return null;
              return { songId: String(data.songId), title: String(data.title || ''), time: Number(data.time) || 0, text: data.text };
            } catch {
              return null;
            }
          },

          // --- settings
          getSetting: function (key) { return storage.get(storage.STORES.SETTINGS, key); },
          // The setting with the time it was saved, { value, at }, or null
          // (for createKeptSettings).
          getSettingRecord: function (key) { return storage.record(storage.STORES.SETTINGS, key); },
          setSetting: function (key, value) {
            return storage.set(storage.STORES.SETTINGS, key, value)
              .then(function () { return true; }, function () { return false; });
          },

          // --- what this browser gives us
          appInfo: function () {
            return {
              shell: 'web',
              from: App.runningFrom(env.window.location && env.window.location.protocol),
              version: App.version,
              // 'indexeddb', 'localstorage' or 'none'
              storage: storage.level,
              // False means the browser keeps nothing: the app must offer to
              // keep recovery copies in a file instead (PLT-016).
              storagePersistent: storage.persistent,
              saveInPlace: files.canSaveInPlace,
              writeAsYouGo: files.canWriteAsYouGo,
              // A folder dialog, for several files at once.
              folders: files.canChooseFolder,
              autosavesKept: recovery.keep
            };
          }
        };
    }
  }

  platform.createAdapter = createAdapter;
  platform.keepLeaving = keepLeaving;
  platform.forgetLeaving = forgetLeaving;

  // Settings that can be read at once (see createQuickSettings), from the
  // real browser. Never throws, whatever the browser refuses.
  platform.quick = function () {
    var local;
    try { local = window.localStorage; } catch { local = null; }
    return platform.createQuickSettings(local);
  };

  // The settings kept in both places, read back through the one rule that
  // picks between the copies (createKeptSettings), from the real browser.
  platform.keptSettings = function () {
    return platform.createKeptSettings(platform.quick(), function () {
      return platform.ready().then(function (adapter) {
        return { record: adapter.getSettingRecord, set: adapter.setSetting };
      });
    });
  };

  // The app's own adapter, made once on first use from the real browser.
  var ready = null;
  platform.ready = function () {
    if (!ready) {
      var idb;
      var local;
      try { idb = window.indexedDB; } catch { idb = null; }
      try { local = window.localStorage; } catch { local = null; }
      ready = createAdapter({ window: window, document: window.document, indexedDB: idb, localStorage: local, navigator: window.navigator });
    }
    return ready;
  };
})();
