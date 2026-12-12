// SPDX-License-Identifier: GPL-3.0-or-later
// Folder-run proof for files and storage (roadmap M0.3; PLT-005, PLT-008,
// PLT-016, PLT-018). It drives the app's real platform code in a real
// browser, opened from a folder or from a web address, and shows what
// happened. The browser test reads window.proof.
'use strict';
(function () {
  var SONG_ID = 'proof-song';
  var proof = window.proof = { ready: false, events: [] };

  function show() {
    document.getElementById('out').textContent = JSON.stringify(proof, null, 2);
  }

  function note(name, value) {
    proof[name] = value;
    proof.events.push(name);
    show();
  }

  function testBytes() {
    var bytes = new Uint8Array(256);
    for (var i = 0; i < 256; i++) bytes[i] = i;
    return bytes;
  }

  function refresh(adapter) {
    return adapter.pendingRestore().then(function (offer) {
      proof.offer = offer;
      if (offer.length === 0) { proof.restored = null; return null; }
      return adapter.loadAutosave(offer[0].songId).then(function (record) {
        proof.restored = record ? record.text : null;
      });
    }).then(function () { return adapter.getSetting('proof-setting'); })
      .then(function (v) { proof.setting = v; show(); });
  }

  function start() {
    window.App.platform.ready().then(function (adapter) {
      proof.info = adapter.appInfo();

      document.getElementById('open').addEventListener('click', function () {
        adapter.openFile({ accept: ['.bin', '.txt'], description: 'Test files' }).then(function (file) {
          note('opened', file ? { name: file.name, bytes: Array.prototype.slice.call(file.bytes), hasHandle: !!file.handle } : null);
        }, function (e) { note('openError', String(e && e.message || e)); });
      });

      document.getElementById('save').addEventListener('click', function () {
        // The browser test asks for a download so that it can read the file
        // back; pressed by hand, the browser's own save dialog is used where
        // it exists.
        var force = /[?&]save=download\b/.test(window.location.search);
        adapter.saveFile('proof.bin', testBytes(), { accept: ['.bin'], forceDownload: force }).then(function (r) {
          note('saved', { ok: r.ok, how: r.how || null, cancelled: !!r.cancelled, error: r.error || null });
        });
      });

      document.getElementById('autosave').addEventListener('click', function () {
        var text = JSON.stringify({ title: 'Proof song', made: proof.events.length });
        adapter.autosave(SONG_ID, 'Proof song', text)
          .then(function (r) { proof.autosaveText = text; note('autosaved', r); })
          .then(function () { return adapter.setSetting('proof-setting', 'kept'); })
          .then(function () { return refresh(adapter); })
          .then(function () { note('afterAutosave', true); });
      });

      document.getElementById('forget').addEventListener('click', function () {
        adapter.discardAutosaves(SONG_ID)
          .then(function () { return refresh(adapter); })
          .then(function () { note('forgotten', true); });
      });

      return refresh(adapter);
    }).then(function () {
      proof.ready = true;
      show();
      document.body.setAttribute('data-ready', 'true');
    }, function (e) {
      proof.fatal = String(e && e.message || e);
      show();
      document.body.setAttribute('data-ready', 'failed');
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
