// SPDX-License-Identifier: GPL-3.0-or-later
// Opening and saving files (PLT-005, PLT-016). The same calls work wherever
// the app was opened from:
//   open  the browser's file picker where it exists (it also lets a later
//         save write back to the same file); otherwise an ordinary file
//         input, which every browser has.
//   save  back into the opened file; else the browser's save dialog; else a
//         download. A download is a real save, not a lesser one.
//
// Nothing here throws for an ordinary outcome. A cancelled dialog resolves
// with null (open) or { ok: false, cancelled: true } (save).
'use strict';
(function () {
  var App = window.App = window.App || {};
  var platform = App.platform = App.platform || {};

  // How long a cancelled file dialog waits for a late "change" before it is
  // taken as cancelled: about three times the longest gap measured. The
  // gaps [M]: 19 to 35 ms (13 November 2026, five runs), which set this to
  // 100 ms; then, on the first picker of a page with four test browsers at
  // once, 117 to 1063 ms (5 December 2026, Firefox, folder and web copies,
  // 11 of 20 pages in one run), so 100 ms dropped the file. A cancel shows
  // nothing, so the wait is not seen; only a late-reported file depends on it.
  var CANCEL_SETTLE_MS = 3000;

  function extensionsOf(accept) {
    return (accept || []).map(function (e) { return e.charAt(0) === '.' ? e : '.' + e; });
  }

  function pickerTypes(accept, description) {
    var exts = extensionsOf(accept);
    if (exts.length === 0) return undefined;
    return [{ description: description || 'Files', accept: { 'application/octet-stream': exts } }];
  }

  // A picker's id must be letters, digits, - or _ and at most 32 long; the
  // browser then opens that kind of picker in the folder last used with it.
  function pickerId(kind, fallback) {
    var id = String(kind || fallback).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32);
    return id || fallback;
  }

  function isCancel(e) { return !!e && e.name === 'AbortError'; }

  function readBlob(blob) {
    if (typeof blob.arrayBuffer === 'function') {
      return blob.arrayBuffer().then(function (b) { return new Uint8Array(b); });
    }
    return new Promise(function (resolve, reject) {
      var reader = new window.FileReader();
      reader.onload = function () { resolve(new Uint8Array(reader.result)); };
      reader.onerror = function () { reject(reader.error); };
      reader.readAsArrayBuffer(blob);
    });
  }

  // env: { window, document }. Tests pass fakes.
  function createFiles(env) {
    var win = env.window;
    var doc = env.document;

    // The last file or folder handle each kind of picker gave, so the next
    // picker of that kind opens beside it even where the browser keeps no
    // folder of its own. Kept across visits in the browser's database
    // through keepHandles (the folder rule of 5 December 2026): only the handle, never a path or a list
    // of files, and never a question asked just to remember a folder.
    var lastHandle = {};
    var kept = null;
    // Something kept that is not a handle (a browser that cannot store one
    // gives back a plain object) is never used.
    function isHandle(x) {
      return !!x && typeof x === 'object' && typeof x.name === 'string' &&
        (typeof x.getFile === 'function' || typeof x.getFileHandle === 'function' || typeof x.queryPermission === 'function');
    }
    function remember(kind, handle) {
      lastHandle[kind] = handle;
      if (kept) Promise.resolve().then(function () { return kept.set(kind, handle); }).then(null, function () { /* kept for this visit only */ });
    }
    function forget(kind) {
      delete lastHandle[kind];
      if (kept) Promise.resolve().then(function () { return kept.remove(kind); }).then(null, function () { /* nothing to forget */ });
    }
    var KINDS = ['open', 'import', 'project', 'export', 'backup', 'folder'];
    // keeper: { get(kind), set(kind, handle), remove(kind) }, each a promise.
    // Reads the kept handles; resolves when they are in place. Where the
    // browser has no pickers nothing is kept (Firefox: the file input and
    // downloads choose their own folders).
    function keepHandles(keeper) {
      if (typeof win.showOpenFilePicker !== 'function' && typeof win.showSaveFilePicker !== 'function') return Promise.resolve();
      kept = keeper;
      return Promise.all(KINDS.map(function (kind) {
        return Promise.resolve().then(function () { return keeper.get(kind); }).then(function (h) {
          if (isHandle(h) && !lastHandle[kind]) lastHandle[kind] = h;
        }, function () { /* none kept */ });
      })).then(function () { return undefined; });
    }
    // A picker that refused the folder it was asked to open in (the folder
    // is gone, or the handle is dead): the handle is dropped and the picker
    // asked again with no folder, so the browser chooses.
    function deadStart(e) { return !!e && !isCancel(e) && (e.name === 'NotFoundError' || e.name === 'TypeError' || e.name === 'NotAllowedError' || e.name === 'InvalidStateError'); }

    function openWithInput(accept) {
      return new Promise(function (resolve, reject) {
        var input = doc.createElement('input');
        input.type = 'file';
        input.accept = extensionsOf(accept).join(',');
        input.style.display = 'none';
        input.setAttribute('data-file-input', 'open');
        input.setAttribute('name', 'open-file');   // every field has a name (a clean browser console)
        var settled = false;
        var cancelTimer = null;
        var done = function (value) {
          if (settled) return;
          settled = true;
          if (input.parentNode) input.parentNode.removeChild(input);
          resolve(value);
        };
        input.addEventListener('change', function () {
          if (cancelTimer !== null) { win.clearTimeout(cancelTimer); cancelTimer = null; }
          var file = input.files && input.files[0];
          if (!file) { done(null); return; }
          readBlob(file).then(function (bytes) {
            done({ name: file.name, bytes: bytes, handle: null });
          }, function (e) {
            if (input.parentNode) input.parentNode.removeChild(input);
            reject(e);
          });
        });
        // A "cancel" is not final at once: Firefox under the browser test tool
        // was measured firing "cancel" and then "change" with the chosen file
        // 19 to 35 ms later (13 November 2026, five runs). So a cancel only
        // counts if no file follows within CANCEL_SETTLE_MS.
        input.addEventListener('cancel', function () {
          if (cancelTimer !== null) return;
          cancelTimer = win.setTimeout(function () { cancelTimer = null; done(null); }, CANCEL_SETTLE_MS);
        });
        doc.body.appendChild(input);
        input.click();
      });
    }

    // options: { accept: ['.ext', ...], description, kind, startIn }
    //   kind     which sort of file this is ('project', 'import', 'export'):
    //            each kind has its own picker id, so its folder is remembered
    //   startIn  a handle whose folder the dialog opens in
    // Resolves { name, bytes: Uint8Array, handle } or null if cancelled.
    function openFile(options) {
      var accept = (options && options.accept) || [];
      if (typeof win.showOpenFilePicker !== 'function') return openWithInput(accept);
      var kind = pickerId(options && options.kind, 'import');
      var opts = { multiple: false, id: kind };
      var fromKept = !(options && options.startIn) && !!lastHandle[kind];
      var start = (options && options.startIn) || lastHandle[kind];
      if (start) opts.startIn = start;
      var types = pickerTypes(accept, options && options.description);
      if (types) opts.types = types;
      var ask = function () {
        return Promise.resolve().then(function () { return win.showOpenFilePicker(opts); }).then(null, function (e) {
          if (!fromKept || !deadStart(e)) throw e;
          forget(kind);
          delete opts.startIn;
          return win.showOpenFilePicker(opts);
        });
      };
      return ask().then(function (handles) {
        var handle = handles[0];
        remember(kind, handle);
        return handle.getFile().then(function (file) {
          return readBlob(file).then(function (bytes) {
            return { name: file.name, bytes: bytes, handle: handle };
          });
        });
      }, function (e) {
        if (isCancel(e)) return null;
        // The picker exists but the browser would not show it here: use the
        // route that always works.
        return openWithInput(accept);
      });
    }

    function writeToHandle(handle, bytes) {
      return handle.createWritable().then(function (writable) {
        return writable.write(bytes).then(function () { return writable.close(); });
      });
    }

    function download(name, bytes) {
      var blob = new win.Blob([bytes], { type: 'application/octet-stream' });
      var url = win.URL.createObjectURL(blob);
      var a = doc.createElement('a');
      a.href = url;
      a.download = name;
      a.style.display = 'none';
      doc.body.appendChild(a);
      a.click();
      doc.body.removeChild(a);
      // Give the browser time to start the download before the address goes.
      win.setTimeout(function () { win.URL.revokeObjectURL(url); }, 10000);
      return { ok: true, how: 'download', name: name, handle: null };
    }

    // options: { handle, accept, description, forceDownload, kind, startIn }
    //   kind and startIn as for openFile (default kind 'export')
    // Resolves { ok: true, how: 'handle'|'picker'|'download', name, handle }
    // or { ok: false, cancelled: true } or { ok: false, error }.
    function saveFile(name, bytes, options) {
      var o = options || {};
      var fail = function (e) { return { ok: false, error: (e && e.message) || String(e) }; };

      var viaPickerOrDownload = function () {
        if (o.forceDownload || typeof win.showSaveFilePicker !== 'function') {
          try { return Promise.resolve(download(name, bytes)); } catch (e) { return Promise.resolve(fail(e)); }
        }
        var kind = pickerId(o.kind, 'export');
        var opts = { suggestedName: name, id: kind };
        var fromKept = !o.startIn && !o.handle && !!lastHandle[kind];
        var start = o.startIn || o.handle || lastHandle[kind];
        if (start) opts.startIn = start;
        var types = pickerTypes(o.accept, o.description);
        if (types) opts.types = types;
        return Promise.resolve().then(function () { return win.showSaveFilePicker(opts); }).then(null, function (e) {
          if (!fromKept || !deadStart(e)) throw e;
          forget(kind);
          delete opts.startIn;
          return win.showSaveFilePicker(opts);
        }).then(function (handle) {
          remember(kind, handle);
          // The file is chosen: a failed write now is a failed save, said
          // plainly, never turned into a download the user did not ask for.
          return writeToHandle(handle, bytes).then(function () {
            return { ok: true, how: 'picker', name: handle.name || name, handle: handle };
          }, fail);
        }, function (e) {
          if (isCancel(e)) return { ok: false, cancelled: true };
          // The dialog itself was refused: a download still saves.
          try { return download(name, bytes); } catch (e2) { return fail(e2); }
        });
      };

      if (o.handle && !o.forceDownload) {
        return writeToHandle(o.handle, bytes).then(function () {
          return { ok: true, how: 'handle', name: o.handle.name || name, handle: o.handle };
        }).catch(function (e) {
          if (isCancel(e)) return { ok: false, cancelled: true };
          // Permission to the old file was lost (it resets when the browser
          // restarts): ask where to save instead.
          return viaPickerOrDownload();
        });
      }
      return viaPickerOrDownload();
    }

    // Writes into a file the user chose earlier, and nothing else: no
    // dialog and no download if it fails, so it can run with no click
    // (a backup file rewritten at each autosave, saving.md 9).
    // Resolves { ok: true } or { ok: false, error }. Never rejects.
    function writeFile(handle, bytes) {
      return Promise.resolve().then(function () { return writeToHandle(handle, bytes); })
        .then(function () { return { ok: true }; }, function (e) { return { ok: false, error: (e && e.message) || String(e) }; });
    }

    // Several files into one folder (import-export.md 3): the folder is
    // asked for once, where the browser has a folder dialog, and each file
    // is then written into it by name.
    // Resolves { ok: true, handle, name }, { ok: false, cancelled: true }
    // or { ok: false, error }. Never rejects.
    function chooseFolder() {
      if (typeof win.showDirectoryPicker !== 'function') return Promise.resolve({ ok: false, error: 'This browser has no folder dialog.' });
      var opts = { mode: 'readwrite', id: 'folder' };
      var fromKept = !!lastHandle.folder;
      if (fromKept) opts.startIn = lastHandle.folder;
      return Promise.resolve().then(function () { return win.showDirectoryPicker(opts); }).then(null, function (e) {
        if (!fromKept || !deadStart(e)) throw e;
        forget('folder');
        delete opts.startIn;
        return win.showDirectoryPicker(opts);
      }).then(function (handle) {
        remember('folder', handle);
        return { ok: true, handle: handle, name: handle.name };
      }, function (e) {
        if (isCancel(e)) return { ok: false, cancelled: true };
        return { ok: false, error: (e && e.message) || String(e) };
      });
    }
    // Resolves { ok: true, handle } or { ok: false, error }. Never rejects.
    function saveInFolder(folder, name, bytes) {
      var written = null;
      return Promise.resolve().then(function () {
        return folder.getFileHandle(name, { create: true });
      }).then(function (handle) { written = handle; return writeToHandle(handle, bytes); })
        .then(function () { return { ok: true, handle: written }; }, function (e) { return { ok: false, error: (e && e.message) || String(e) }; });
    }

    return {
      openFile: openFile,
      keepHandles: keepHandles,
      chooseFolder: chooseFolder,
      saveInFolder: saveInFolder,
      // Whether the browser has a folder dialog for pages.
      canChooseFolder: typeof win.showDirectoryPicker === 'function',
      saveFile: saveFile,
      writeFile: writeFile,
      // Whether saving can write straight back to the file that was opened.
      canSaveInPlace: typeof win.showOpenFilePicker === 'function' && typeof win.showSaveFilePicker === 'function',
      // Whether a file chosen in the save dialog can be written again later
      // with no dialog (a backup file, saving.md 9).
      canWriteAsYouGo: typeof win.showSaveFilePicker === 'function'
    };
  }

  platform.createFiles = createFiles;
})();
