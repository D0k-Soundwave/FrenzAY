// SPDX-License-Identifier: GPL-3.0-or-later
// A test tool, not part of the app. The front page (UIX-046) shows on a browser where Remember my choice is not on,
// and every browser test opens a new, empty browser. So that the other tests see the app as they always have (at the
// Start screen, Choices), a script run in every page the tests open puts "Remember my choice" on, with Choices as the card
// picked last, in the quick settings before the app runs, exactly where the app keeps them (src/platform/storage.js,
// createQuickSettings; src/start.js), unless an answer is kept already. A page opened at an address ending "#first-start"
// is left alone: that is how tests/e2e/front-page.spec.js meets the front page.
/* global window */
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..', '..');
const storage = fs.readFileSync(path.join(root, 'src', 'platform', 'storage.js'), 'utf8');
const BASE = storage.match(/KEY_PREFIX = '([^']+)'/)[1] + storage.match(/SETTINGS: '([^']+)'/)[1] + '/';
// The two app settings of the front page (src/start.js): the tick and the card picked last.
const ANSWERS = [[BASE + 'frontRemember', JSON.stringify({ value: true })], [BASE + 'frontLast', JSON.stringify({ value: 'choices' })]];
const KEY = ANSWERS[0][0];
const MARK = '#first-start';

function pageScript() {
  return '(' + function (answers, mark) {
    try {
      if (window.location.hash === mark) return;
      for (const [key, value] of answers) if (window.localStorage.getItem(key) === null) window.localStorage.setItem(key, value);
    } catch { /* storage refused: the front page shows, and the test says so itself */ }
  }.toString() + ')(' + [ANSWERS, MARK].map((x) => JSON.stringify(x)).join(',') + ');';
}

// Every context the runner makes gets the script, as quiet-speakers.js does.
function install(playwrightCore) {
  const core = playwrightCore || require('playwright-core');
  const script = pageScript();
  for (const type of [core.chromium, core.firefox]) {
    if (!type || type.__startChoiceAnswered) continue;
    type.__startChoiceAnswered = true;
    const launch = type.launch;
    type.launch = async function () {
      const browser = await launch.apply(this, arguments);
      const proto = Object.getPrototypeOf(browser);
      if (!proto.__startChoiceAnswered) {
        proto.__startChoiceAnswered = true;
        const make = proto.newContext;
        proto.newContext = async function () {
          const context = await make.apply(this, arguments);
          await context.addInitScript(script);
          return context;
        };
      }
      return browser;
    };
  }
}

module.exports = { install, KEY, MARK };
