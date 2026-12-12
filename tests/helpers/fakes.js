// SPDX-License-Identifier: GPL-3.0-or-later
// Small stand-ins for browser objects, for tests of the platform layer.
'use strict';

// A localStorage. Options: { quotaChars } makes setItem throw when the total
// stored text would pass that size; { blocked: true } makes every call throw.
function fakeLocalStorage(options) {
  const o = options || {};
  const map = new Map();
  const guard = () => { if (o.blocked) { const e = new Error('blocked'); e.name = 'SecurityError'; throw e; } };
  return {
    get length() { guard(); return map.size; },
    key(i) { guard(); return Array.from(map.keys())[i] ?? null; },
    getItem(k) { guard(); return map.has(k) ? map.get(k) : null; },
    setItem(k, v) {
      guard();
      if (o.quotaChars !== undefined) {
        let total = String(v).length;
        for (const [key, val] of map) if (key !== k) total += val.length;
        if (total > o.quotaChars) { const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e; }
      }
      map.set(k, String(v));
    },
    removeItem(k) { guard(); map.delete(k); },
    _map: map,
  };
}

// A document and window just big enough for src/platform/files.js.
// `script` decides what the user "does" with each dialog.
function fakeBrowser(script) {
  const s = script || {};
  const log = [];
  const body = {
    children: [],
    appendChild(el) { el.parentNode = body; body.children.push(el); },
    removeChild(el) { el.parentNode = null; body.children = body.children.filter((c) => c !== el); },
  };
  const document = {
    body,
    createElement(tag) {
      const listeners = {};
      const el = {
        tag, style: {}, attrs: {}, parentNode: null, files: null,
        setAttribute(k, v) { el.attrs[k] = v; },
        addEventListener(name, fn) { listeners[name] = fn; },
        click() {
          log.push({ click: tag, download: el.download, accept: el.accept });
          if (tag === 'input') {
            // The user picks a file, or cancels the dialog.
            // s.cancelFirst copies a browser seen firing "cancel" and then
            // "change" with the file a little later (s.cancelGap ms, 30 if not given).
            setTimeout(() => {
              if (s.inputFile && s.cancelFirst) {
                listeners.cancel();
                setTimeout(() => { el.files = [s.inputFile]; listeners.change(); }, s.cancelGap || 30);
              } else if (s.inputFile) { el.files = [s.inputFile]; listeners.change(); }
              else listeners.cancel();
            }, 0);
          }
          if (tag === 'a') s.downloaded = { name: el.download, href: el.href };
        },
      };
      return el;
    },
  };
  const window = {
    location: { protocol: s.protocol || 'file:' },
    Blob: class { constructor(parts) { this.parts = parts; } },
    URL: { createObjectURL: (blob) => { s.blob = blob; return 'blob:fake'; }, revokeObjectURL: () => {} },
    // Long timers (tidying up after a download, 10 s) must not hold a test open.
    setTimeout: (fn, ms) => { const t = setTimeout(fn, ms); if (ms >= 10000) t.unref(); return t; },
    clearTimeout: (t) => clearTimeout(t),
  };
  if (s.openPicker) window.showOpenFilePicker = s.openPicker;
  if (s.savePicker) window.showSaveFilePicker = s.savePicker;
  if (s.folderPicker) window.showDirectoryPicker = s.folderPicker;
  return { window, document, log, script: s };
}

// A file as the browser hands it over.
function fakeFile(name, bytes) {
  return { name, arrayBuffer: async () => Uint8Array.from(bytes).buffer };
}

// A file handle from the browser's file pickers. `written` collects saves.
function fakeHandle(name, bytes, options) {
  const o = options || {};
  const handle = {
    name,
    written: [],
    async getFile() { return fakeFile(name, bytes || []); },
    async createWritable() {
      if (o.refuseWrite) { const e = new Error('permission lost'); e.name = 'NotAllowedError'; throw e; }
      let data = null;
      return { async write(b) { data = b; }, async close() { handle.written.push(data); } };
    },
  };
  return handle;
}

// A folder chosen in the browser's folder dialog. `files` collects what
// is written, by name. options: { refuseWrite } makes every write fail.
function fakeFolder(name, options) {
  const o = options || {};
  const folder = {
    name,
    files: {},
    async getFileHandle(file, opts) {
      if (!opts || !opts.create) throw Object.assign(new Error('no such file'), { name: 'NotFoundError' });
      return {
        name: file,
        async createWritable() {
          if (o.refuseWrite) { const e = new Error('permission lost'); e.name = 'NotAllowedError'; throw e; }
          let data = null;
          return { async write(b) { data = b; }, async close() { folder.files[file] = data; } };
        },
      };
    },
  };
  return folder;
}

const abort = () => { const e = new Error('cancelled'); e.name = 'AbortError'; return e; };

// The browser's locks (navigator.locks), shared by the tabs of one
// browser: pass the same one to each tab. Only what the app uses.
function fakeLocks() {
  const held = new Set();
  return {
    held,
    request(name, options, work) {
      if (held.has(name)) {
        if (options.ifAvailable) return Promise.resolve().then(() => work(null));
        return new Promise(() => {});
      }
      held.add(name);
      return Promise.resolve().then(() => work({ name }))
        .then((v) => { held.delete(name); return v; }, (e) => { held.delete(name); throw e; });
    },
  };
}

module.exports = { fakeLocalStorage, fakeBrowser, fakeFile, fakeHandle, fakeFolder, abort, fakeLocks };
