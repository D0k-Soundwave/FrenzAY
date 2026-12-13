// SPDX-License-Identifier: GPL-3.0-or-later
// A test tool for the CI runners, not part of the app, run by hand or by a
// probe job: what a reloaded page finds of the page before it. The steps of
// "a note typed and the page reloaded at once" (tests/e2e/saving.spec.js),
// in folder-chromium and folder-firefox launched as the browser tests do.
// At each reload the new page records, before the app runs: the song locks
// held (the page before holds its open song: src/platform/web.js,
// createTabs), how long until the page before's lock is let go, the
// hand-over in the quick storage, and the app's own answers when it asks
// (navigator.locks.request with ifAvailable). Then whether "Restore your
// work" came.
//   node tests/helpers/reload-probe.js [rounds] [together] [fresh]
// "fresh" opens every round in a new context, as every browser test is.
/* global window, navigator, document */
'use strict';
const path = require('node:path');
const { pathToFileURL } = require('node:url');
process.env.E2E_SET = process.env.E2E_SET || 'day';
const config = require('../../playwright.config.js');
const { chromium, firefox } = require('@playwright/test');
const { KEY: PRO_KEY } = require('./start-in-pro.js');

const INDEX = pathToFileURL(path.join(__dirname, '..', '..', 'index.html')).href;

function atStart(proKey) {
  try { window.localStorage.setItem(proKey, JSON.stringify({ value: { version: 1, view: 'pro' } })); } catch { /* refused */ }
  const t0 = performance.now();
  const probe = window.__probe = { asked: [], leaving: null, heldAtStart: null, oldFreedMs: null };
  try {
    const t = window.localStorage.getItem('ay-song-tool/leaving');
    probe.leaving = t ? JSON.parse(t).songId : null;
  } catch { /* refused */ }
  const locks = navigator.locks;
  const request = locks.request.bind(locks);
  probe.ready = locks.query().then((q) => {
    probe.heldAtStart = q.held.map((h) => h.name).filter((n) => n.indexOf('song:') === 0);
    const old = probe.heldAtStart[0];
    if (old) request(old, () => { probe.oldFreedMs = Math.round(performance.now() - t0); });
  });
  locks.request = function (name, opts, cb) {
    if (opts && opts.ifAvailable && typeof cb === 'function') {
      const at = Math.round(performance.now() - t0);
      return request(name, opts, (lock) => { probe.asked.push({ name, at, held: !lock }); return cb(lock); });
    }
    return request.apply(null, arguments);
  };
}

async function oneBrowser(projectName, rounds, fresh) {
  const project = config.projects.find((p) => p.name === projectName);
  const type = (project.use.browserName || project.use.defaultBrowserType) === 'firefox' ? firefox : chromium;
  const browser = await type.launch({ ...project.use.launchOptions, headless: true });
  const out = [];
  try {
    let context = null;
    let page = null;
    const freshPage = async () => {
      if (context) await context.close();
      context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      await context.addInitScript(atStart, PRO_KEY);
      page = await context.newPage();
      await page.goto(INDEX);
      await page.evaluate(() => window.App.ui.app.ready);
    };
    await freshPage();
    for (let round = 0; round < rounds; round++) {
      // "fresh": every round in a new context, as every browser test is.
      if (fresh && round > 0) await freshPage();
      await page.evaluate(() => { const s = window.App.ui.app.store; if (s.state.view !== 'pro') s.set({ view: 'pro' }); s.set({ row: 0, channel: 0, field: 'note' }); });
      await page.getByRole('grid', { name: /pattern/i }).focus();
      await page.keyboard.press(['z', 'x', 'c'][round % 3]);
      // Just before the reload: the note in the song, what the keeper knows,
      // and the hand-over in the quick storage.
      const before = await page.evaluate(() => {
        const app = window.App.ui.app;
        const k = app.keeper ? app.keeper.info() : null;
        let leaving = null;
        try { const t = window.localStorage.getItem('ay-song-tool/leaving'); leaving = t ? JSON.parse(t).songId : null; } catch { /* refused */ }
        return { note: app.store.state.song.patterns[0].channels[0][0], focus: document.activeElement && (document.activeElement.getAttribute('role') || document.activeElement.tagName), keeper: k && { songId: k.songId, waiting: k.waiting, writing: k.writing, unsaved: k.unsaved }, leaving };
      });
      await page.reload();
      await page.evaluate(() => window.App.ui.app.ready);
      const offer = page.getByRole('dialog', { name: 'Restore your work' });
      let offered = true;
      try { await offer.waitFor({ state: 'visible', timeout: 5000 }); } catch { offered = false; }
      const p = await page.evaluate(async () => { await window.__probe.ready; await new Promise((r) => setTimeout(r, 50)); const q = window.__probe; return { leaving: q.leaving, heldAtStart: q.heldAtStart, oldFreedMs: q.oldFreedMs, asked: q.asked, notice: window.App.ui.app.store.state.notice }; });
      out.push({ round, offered, before, ...p });
      if (offered) {
        await offer.getByRole('button', { name: /^Restore / }).first().click();
        await offer.waitFor({ state: 'hidden' });
      } else if (!fresh) {
        // Start the next round from a clean page.
        await page.goto(INDEX);
        await page.evaluate(() => window.App.ui.app.ready);
      }
    }
  } finally {
    await browser.close();
  }
  const missed = out.filter((r) => !r.offered);
  const held = out.filter((r) => r.heldAtStart && r.heldAtStart.length);
  const askedHeld = out.filter((r) => r.asked.some((a) => a.held && r.heldAtStart.indexOf(a.name) !== -1));
  const freed = held.map((r) => r.oldFreedMs).filter((x) => x !== null).sort((a, b) => a - b);
  return { project: projectName, rounds, first: out[0], offerMissed: missed.length, oldLockHeldAtStart: held.length, appFoundOldLockHeld: askedHeld.length, oldLockFreedMs: freed, missed };
}

(async () => {
  const rounds = Number(process.argv[2] || 30);
  const together = process.argv.slice(3).includes('together');
  const fresh = process.argv.slice(3).includes('fresh');
  const list = together ? ['folder-chromium', 'folder-firefox', 'folder-chromium', 'folder-firefox'] : ['folder-chromium', 'folder-firefox'];
  const results = together ? await Promise.all(list.map((p) => oneBrowser(p, rounds, fresh))) : [];
  if (!together) for (const p of list) results.push(await oneBrowser(p, rounds, fresh));
  for (const r of results) console.log('RELOAD ' + (together ? 'together ' : 'alone ') + (fresh ? 'fresh ' : '') + JSON.stringify(r));
})().catch((e) => { console.error(e); process.exit(1); });
