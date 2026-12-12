// SPDX-License-Identifier: GPL-3.0-or-later
// A test tool, not part of the app. A Playwright reporter that counts the
// tests waiting for an unbuilt roadmap item (see waiting.js) and prints them
// by item at the end of the run, so a green run says how much is still to build.
'use strict';
const { MARK } = require('./waiting.js');

class WaitingReporter {
  constructor() { this.byItem = new Map(); this.total = 0; }
  onTestEnd(test, result) {
    if (result.status !== 'skipped') return;
    const note = test.annotations.find((a) => a.type === 'skip' && a.description && a.description.startsWith(MARK));
    if (!note) return;
    const rest = note.description.slice(MARK.length);
    const item = rest.split(':')[0];
    const entry = this.byItem.get(item) || { what: rest.slice(item.length + 2), titles: new Set(), runs: 0 };
    entry.titles.add(test.title);
    entry.runs += 1;
    this.byItem.set(item, entry);
    this.total += 1;
  }
  onEnd() {
    if (!this.total) { console.log('Waiting for an unbuilt roadmap item: 0 runs.'); return; }
    const tests = [...this.byItem.values()].reduce((n, e) => n + e.titles.size, 0);
    console.log('Waiting for an unbuilt roadmap item: ' + tests + ' tests, ' + this.total + ' runs.');
    for (const [item, e] of [...this.byItem].sort()) console.log('  ' + item + ' (' + e.runs + ' runs, ' + e.titles.size + ' tests): ' + e.what);
  }
  printsToStdio() { return false; }
}

module.exports = WaitingReporter;
