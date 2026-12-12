// SPDX-License-Identifier: GPL-3.0-or-later
// Proof page: can a page choose a folder and write several files into it,
// from a folder (file://) and from a web address? What the test tool can
// measure without a person is in window.proof; the button is for a person,
// since no test tool can work the browser's own folder dialog.
'use strict';
(function () {
  var proof = window.proof = {
    secure: window.isSecureContext,
    picker: typeof window.showDirectoryPicker === 'function',
    // The browser's private folder: a folder handle with the same write
    // calls as a chosen folder, with no dialog.
    privateFolder: null,
    // Asking for a folder with no click: refused (so a click is needed), or not.
    withoutClick: null,
    byHand: null
  };

  function writeTwo(dir) {
    var names = ['proof-1.txt', 'proof-2.txt'];
    return names.reduce(function (chain, name, i) {
      return chain.then(function () {
        return dir.getFileHandle(name, { create: true }).then(function (h) {
          return h.createWritable().then(function (w) {
            return w.write(new Blob(['file ' + (i + 1)])).then(function () { return w.close(); });
          });
        });
      });
    }, Promise.resolve()).then(function () { return names; });
  }

  function tryPrivateFolder() {
    if (!navigator.storage || typeof navigator.storage.getDirectory !== 'function') return Promise.resolve({ ok: false, error: 'no private folder' });
    return navigator.storage.getDirectory().then(function (dir) {
      return writeTwo(dir).then(function () {
        return dir.getFileHandle('proof-2.txt').then(function (h) { return h.getFile(); }).then(function (f) { return f.text(); });
      }).then(function (text) {
        var hasWritable = true;
        return { ok: text === 'file 2', hasWritable: hasWritable };
      });
    }).then(null, function (e) { return { ok: false, error: e.name + ': ' + e.message }; });
  }

  function tryWithoutClick() {
    if (!proof.picker) return Promise.resolve('no folder dialog');
    var settled = false;
    var p = window.showDirectoryPicker().then(function () { settled = true; return 'opened'; }, function (e) { settled = true; return e.name; });
    // A dialog that did open never settles here; say so after a moment.
    return Promise.race([p, new Promise(function (r) { setTimeout(function () { if (!settled) r('dialog opened'); }, 500); })]);
  }

  document.getElementById('choose').addEventListener('click', function () {
    var out = document.getElementById('result');
    if (!proof.picker) { out.textContent = 'This browser has no folder dialog for pages (showDirectoryPicker).'; proof.byHand = 'no dialog'; return; }
    window.showDirectoryPicker({ mode: 'readwrite' }).then(writeTwo).then(function (names) {
      proof.byHand = 'wrote ' + names.join(', ');
      out.textContent = 'Wrote ' + names.join(' and ') + ' into the folder chosen.';
    }, function (e) {
      proof.byHand = e.name;
      out.textContent = 'Not written: ' + e.name + ': ' + e.message;
    });
  });

  tryPrivateFolder().then(function (r) {
    proof.privateFolder = r;
    return tryWithoutClick();
  }).then(function (r) {
    proof.withoutClick = r;
    document.getElementById('result').textContent = JSON.stringify(proof, null, 2);
    document.body.setAttribute('data-ready', 'true');
  });
})();
