// SPDX-License-Identifier: GPL-3.0-or-later
// A test tool for the CI runners, not part of the app, run by hand or by a
// probe job: does a value written just before a reload reach the reloaded
// page? A bare page, no app. Every round is a new browser context (as every
// browser test is): the page writes a value, waits, reloads, and its first
// script reads the value back. Per browser, origin (folder or web address),
// storage (the quick storage or the database) and wait before the reload.
//   node tests/helpers/storage-reload-probe.js [rounds]
/* global window, indexedDB, localStorage */
'use strict';
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium, firefox } = require('@playwright/test');

const PAGE = `<!doctype html><meta charset="utf-8"><title>probe</title><script>
window.firstRead = (function () { try { return localStorage.getItem('probe'); } catch (e) { return 'error'; } })();
window.dbRead = new Promise(function (done) {
  var open = indexedDB.open('probe', 1);
  open.onupgradeneeded = function () { open.result.createObjectStore('s'); };
  open.onerror = function () { done('error'); };
  open.onsuccess = function () {
    var get = open.result.transaction('s').objectStore('s').get('probe');
    get.onsuccess = function () { done(get.result === undefined ? null : get.result); };
    get.onerror = function () { done('error'); };
  };
});
</script>`;

function dbWrite(value) {
  return new Promise((done) => {
    const open = indexedDB.open('probe', 1);
    open.onupgradeneeded = () => { open.result.createObjectStore('s'); };
    open.onsuccess = () => {
      const tx = open.result.transaction('s', 'readwrite');
      tx.objectStore('s').put(value, 'probe');
      tx.oncomplete = () => done(true);
      tx.onerror = () => done(false);
    };
  });
}

(async () => {
  const rounds = Number(process.argv[2] || 20);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'storage-probe-'));
  fs.writeFileSync(path.join(dir, 'p.html'), PAGE);
  const server = http.createServer((req, res) => { res.setHeader('content-type', 'text/html'); res.end(PAGE); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const origins = { folder: pathToFileURL(path.join(dir, 'p.html')).href, web: `http://127.0.0.1:${server.address().port}/p.html` };
  for (const [name, type] of [['chromium', chromium], ['firefox', firefox]]) {
    const browser = await type.launch({ headless: true });
    for (const [origin, url] of Object.entries(origins)) {
      for (const store of ['quick', 'database']) {
        for (const wait of [0, 50, 250, 1000]) {
          let lost = 0;
          for (let i = 0; i < rounds; i++) {
            const context = await browser.newContext();
            const page = await context.newPage();
            await page.goto(url);
            const value = 'v' + i;
            if (store === 'quick') await page.evaluate((v) => localStorage.setItem('probe', v), value);
            else await page.evaluate(dbWrite, value);
            if (wait) await page.waitForTimeout(wait);
            await page.reload();
            const got = store === 'quick' ? await page.evaluate(() => window.firstRead) : await page.evaluate(() => window.dbRead);
            if (got !== value) lost++;
            await context.close();
          }
          console.log(`STORAGE ${name} ${origin} ${store} wait ${wait} ms: lost ${lost} of ${rounds}`);
        }
      }
    }
    await browser.close();
  }
  server.close();
})().catch((e) => { console.error(e); process.exit(1); });
