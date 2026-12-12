// SPDX-License-Identifier: GPL-3.0-or-later
// Browser tests only. Firefox under the test tool fires "cancel" on a file
// input as soon as the tool takes over the file dialog, before the test has
// even been handed the chooser; the file then arrives whenever the test gets
// round to giving it, which under load was 177 to 263 ms later. A person's
// Firefox fires "cancel" only when the dialog is closed with nothing chosen,
// and then no file can follow. So the tool's early "cancel" is held back here
// and the app sees what a person's browser would show it: the file.
// Measured 22 November 2026, Firefox 159 (test build), 80 runs of a probe.
'use strict';

// Runs in the page, not in Node.
/* global window */
function holdBack() {
  window.addEventListener('cancel', (e) => {
    if (e.target && e.target.type === 'file') e.stopImmediatePropagation();
  }, true);
}

// Call before the page is opened; it also covers a page already open.
async function holdToolCancel(page) {
  await page.addInitScript(holdBack);
  if (page.url() !== 'about:blank') await page.evaluate(holdBack);
}

module.exports = { holdToolCancel };
