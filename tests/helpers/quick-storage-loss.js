// SPDX-License-Identifier: GPL-3.0-or-later
// Test set-up only. Chromium from the folder sometimes starts a reloaded
// page without a value its page before wrote to the quick storage
// (localStorage): measured on the CI runner, 13 and 14 December 2026. That
// loss is made certain here, so a test can show the app keeps its work
// through the database's copy, whatever the quick storage does.
//
// loseQuickWrites(page, { keys, beforeReloadOnly })
//   keys: a RegExp; a quick-storage write whose key matches it is dropped.
//   beforeReloadOnly: true to drop only the writes of a page that was not
//   itself started by a reload, as when the browser loses the last write
//   of the page that went; false to drop every one.
'use strict';
/* global Storage, window */

async function loseQuickWrites(page, { keys, beforeReloadOnly = false }) {
  await page.addInitScript(({ source, beforeOnly }) => {
    const match = new RegExp(source);
    const nav = performance.getEntriesByType('navigation')[0];
    const reloaded = !!nav && nav.type === 'reload';
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (this === window.localStorage && match.test(String(key)) && !(beforeOnly && reloaded)) return;
      return write.call(this, key, value);
    };
  }, { source: keys.source, beforeOnly: beforeReloadOnly });
}

module.exports = { loseQuickWrites };
