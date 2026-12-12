// SPDX-License-Identifier: GPL-3.0-or-later
// Simple is the default view for a new user (docs/design/simple-build-plan.md
// slice 3). The browser tests of Pro view's screens start as a user who has
// chosen Pro: the View choice is put in the browser's quick settings before
// the page runs, exactly where the app keeps it (src/platform/storage.js,
// createQuickSettings; src/ui/layout.js, createViewChoice).
/* global window */
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const storage = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'platform', 'storage.js'), 'utf8');
const prefix = storage.match(/KEY_PREFIX = '([^']+)'/)[1];
const settings = storage.match(/SETTINGS: '([^']+)'/)[1];
const KEY = prefix + settings + '/view';
const VALUE = JSON.stringify({ value: { version: 1, view: 'pro' } });

// Call once at the top of a spec file, before its own beforeEach.
function startInPro(test) {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(([key, value]) => {
      try { window.localStorage.setItem(key, value); } catch { /* storage refused: the test says so itself */ }
    }, [KEY, VALUE]);
  });
}

module.exports = { startInPro, KEY };
