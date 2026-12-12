// SPDX-License-Identifier: GPL-3.0-or-later
// A test tool, not part of the app. The first-start choice "How do you like
// to work?" (UIX-026) shows once, on a browser that has never answered it,
// and every browser test opens a new, empty browser. So that the other
// tests see the app as they always have, a script run in every page the
// tests open puts the answer "Skip" in the quick settings before the app
// runs, exactly where the app keeps it (src/platform/storage.js,
// createQuickSettings; src/ui/work-ways.js), unless an answer is kept
// already. A page opened at an address ending "#first-start" is left alone:
// that is how tests/e2e/start-choice.spec.js meets the question.
/* global window */
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..', '..');
const storage = fs.readFileSync(path.join(root, 'src', 'platform', 'storage.js'), 'utf8');
const ways = fs.readFileSync(path.join(root, 'src', 'ui', 'work-ways.js'), 'utf8');
const KEY = storage.match(/KEY_PREFIX = '([^']+)'/)[1] + storage.match(/SETTINGS: '([^']+)'/)[1] + '/' + ways.match(/SETTING = '([^']+)'/)[1];
const VALUE = JSON.stringify({ value: 'skip' });
const MARK = '#first-start';

function pageScript() {
  return '(' + function (key, value, mark) {
    try {
      if (window.location.hash === mark) return;
      if (window.localStorage.getItem(key) === null) window.localStorage.setItem(key, value);
    } catch { /* storage refused: the app asks, and the test says so itself */ }
  }.toString() + ')(' + [KEY, VALUE, MARK].map((x) => JSON.stringify(x)).join(',') + ');';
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
