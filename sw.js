// SPDX-License-Identifier: GPL-3.0-or-later
// The service worker (PLT-003, PLT-007, NFR-004). It exists only at a web
// address: the page registers it on http and https and never from a folder,
// where the app is already offline. It keeps every file the app can load in
// one cache, so the app starts and runs with no network after the first
// visit, and it holds a new version back until the user chooses to reload,
// so work is never interrupted.
//
// The files are the lists in src/app.js (the start-up files and every
// on-demand group) with the shell below; a test fails if a file the page
// loads is missing here. A new version is a new App.version, set in the
// identity file (that file changes, so the browser fetches the new worker);
// the old cache goes when the new worker takes over.
'use strict';
self.window = self;
importScripts('src/identity.js');
importScripts('src/app.js');

var SHELL = self.App.files.shell;
var LIST = (function () {
  var all = ['./'].concat(SHELL, self.App.files.start);
  Object.keys(self.App.files.onDemand).forEach(function (group) { all = all.concat(self.App.files.onDemand[group]); });
  return all.filter(function (f, i) { return all.indexOf(f) === i; });
})();
var CACHE = 'app-' + self.App.version;

self.addEventListener('install', function (event) {
  // Fetched past the browser's own cache, so a new version never keeps an old file.
  event.waitUntil(caches.open(CACHE).then(function (cache) {
    return cache.addAll(LIST.map(function (f) { return new Request(f, { cache: 'reload' }); }));
  }));
});

self.addEventListener('activate', function (event) {
  event.waitUntil(caches.keys().then(function (names) {
    return Promise.all(names.filter(function (n) { return n !== CACHE; }).map(function (n) { return caches.delete(n); }));
  }).then(function () { return self.clients.claim(); }));
});

// The page asks for the new version to take over when the user says Reload.
self.addEventListener('message', function (event) {
  if (event.data && event.data.type === 'skip-waiting') self.skipWaiting();
});

self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET') return;
  var url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Only this version's own copy answers: while a new version waits, its
  // copy is never read by the old version's page, so a page never mixes the
  // files of two versions.
  event.respondWith(caches.open(CACHE).then(function (cache) {
    return cache.match(request, { ignoreSearch: true }).then(function (hit) {
      if (hit) return hit;
      return fetch(request).catch(function () {
        // A page opened offline by its folder address.
        if (request.mode === 'navigate') return cache.match('index.html');
        return Response.error();
      });
    });
  }));
});
