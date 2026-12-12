// SPDX-License-Identifier: GPL-3.0-or-later
// The web app side of the page (PLT-003, PLT-006, PLT-007): at a web address
// the page adds its manifest and registers the service worker (sw.js), which
// keeps the app for offline use; when a new version is waiting it says so and
// lets the user choose when to reload; and in the installed app it receives
// the files the desktop opens with it. From a folder none of this is done:
// the app is already offline there, and a folder needs no install.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var platform = App.platform = App.platform || {};

  var MANIFEST = 'shells/web/manifest.webmanifest';
  var WORKER = 'sw.js';
  // How often an open page asks for a new version while it stays open: a
  // visit longer than this is rare, and the browser also asks on every
  // visit, so this only keeps a long session from missing a new version.
  var RECHECK_MS = 60 * 60 * 1000;

  // env: { window }. handlers:
  //   updateReady(apply)  a new version is waiting; apply() reloads into it
  //   opened(file)        the desktop opened a file: { name, bytes, handle }
  //   beforeReload()      optional: a promise kept before the page reloads
  // Resolves { registered: boolean }.
  function start(env, handlers) {
    var win = env.window;
    var nav = win.navigator;
    var h = handlers || {};

    // Files the desktop opens with the installed app arrive in a launch
    // queue, where the browser has one, at a web address or not.
    if (win.launchQueue && typeof win.launchQueue.setConsumer === 'function' && h.opened) {
      win.launchQueue.setConsumer(function (params) {
        var handle = params && params.files && params.files[0];
        if (!handle || typeof handle.getFile !== 'function') return;
        handle.getFile().then(function (file) {
          return file.arrayBuffer().then(function (buffer) {
            h.opened({ name: file.name, bytes: new Uint8Array(buffer), handle: handle });
          });
        }).then(null, function () { /* a file that cannot be read is not opened */ });
      });
    }

    var from = App.runningFrom(win.location && win.location.protocol);
    if (from !== 'site' || !nav || !nav.serviceWorker || typeof nav.serviceWorker.register !== 'function') {
      return Promise.resolve({ registered: false });
    }

    var link = win.document.createElement('link');
    link.rel = 'manifest';
    link.href = MANIFEST;
    win.document.head.appendChild(link);

    return nav.serviceWorker.register(WORKER).then(function (registration) {
      var applied = false;
      function offer(worker) {
        if (!h.updateReady) return;
        h.updateReady(function apply() {
          applied = true;
          var before = h.beforeReload ? h.beforeReload() : null;
          Promise.resolve(before).then(null, function () { /* reload anyway: the work is autosaved */ }).then(function () {
            worker.postMessage({ type: 'skip-waiting' });
          });
        });
      }
      // The first visit has no worker in charge: that is an install, not an update.
      var inCharge = !!nav.serviceWorker.controller;
      if (registration.waiting && inCharge) offer(registration.waiting);
      // A new version being copied is offered once it has installed. This script loads after
      // start-up, so the browser may already be copying one before it listens: that one too.
      function watch(worker) {
        if (!worker) return;
        worker.addEventListener('statechange', function () {
          if (worker.state === 'installed' && nav.serviceWorker.controller) offer(worker);
        });
      }
      if (inCharge) watch(registration.installing);
      registration.addEventListener('updatefound', function () { watch(registration.installing); });
      // The new version took over after the user's Reload: load it.
      nav.serviceWorker.addEventListener('controllerchange', function () {
        if (applied) win.location.reload();
      });
      win.setInterval(function () { registration.update().then(null, function () { /* offline: try later */ }); }, RECHECK_MS);
      return { registered: true };
    }, function () { return { registered: false }; });
  }

  platform.install = { start: start, MANIFEST: MANIFEST, WORKER: WORKER };
})();
