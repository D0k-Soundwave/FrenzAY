// SPDX-License-Identifier: GPL-3.0-or-later
// A test tool, not part of the app. Named sets of browser test projects.
// E2E_SET=day (or `npm run test:e2e:day`) runs the day-to-day set for jobs;
// E2E_SET=release (or `npm run test:e2e:release`) the release check's set;
// no set runs the whole matrix. See docs/11, "Browser test sets".
'use strict';

const SETS = {
  day: [
    'folder-chromium', 'folder-firefox', 'web-chromium',
    'folder-tablet-landscape', 'folder-tablet-wide-landscape', 'folder-phone-landscape',
  ],
  // The release check (docs/11, "Browser test sets"; release checklist 3.4).
  // Chromium and Brave are left out: the same engine as Chrome. Edge is in
  // the matrix only where it is installed, and here only with the smoke test.
  release: [
    'folder-chrome', 'folder-firefox', 'folder-laptop', 'folder-edge',
    'folder-tablet-landscape', 'folder-tablet-wide-landscape', 'folder-phone-landscape',
    'web-chrome', 'web-firefox', 'web-tablet-landscape', 'web-phone-landscape',
  ],
};

// Tests that measure time on the machine (a click answered, frames drawn or
// heard in time, a light that goes out after a while) carry this tag. The
// whole matrix runs them in their own pass with one worker, after the
// parallel pass (tests/helpers/run-e2e-matrix.js): what they measure is the
// app on a machine that is not also running other browsers. Their limits
// are the same in both passes.
const PACED = Object.freeze({ tag: '@paced' });
// Tests of what differs between a folder and a web address: anything that
// opens or saves a file, reads or writes storage (settings, autosave,
// recovery, the first-start answer), the service worker and offline start,
// installing, and the identity and About links. The release set runs only
// these from a web address.
const PLATFORM = Object.freeze({ tag: '@platform' });
const PACED_PLATFORM = Object.freeze({ tag: ['@paced', '@platform'] });

function keepProject(name, set) {
  if (!set) return true;
  if (!SETS[set]) throw new Error(`Unknown browser test set "${set}"; known: ${Object.keys(SETS).join(', ')}`);
  return SETS[set].includes(name);
}

// What a set keeps of a project's tests: `testMatch` and `grep` for the
// project, or nothing to change. Only the release set narrows: the laptop
// size runs the responsive files, Edge the smoke test and the page check, and every web project
// the @platform tests (the touch sizes from their responsive files and the
// two files that prove the platform itself).
function narrow(name, set, responsive) {
  if (set !== 'release') return {};
  if (name === 'folder-laptop') return { testMatch: responsive };
  if (name === 'folder-edge') return { testMatch: /(smoke|clean-console-responsive|clean-console-wide-responsive)\.spec\.js/ };
  if (name.startsWith('web-')) {
    const touch = /-(tablet|phone)-/.test(name);
    return {
      grep: /@platform/,
      ...(touch ? { testMatch: [responsive, /(web-app|platform-proof)\.spec\.js/] } : {}),
    };
  }
  return {};
}

// The page check (QAL-001; clean-console-responsive.spec.js) looks again at these two desktop sizes in the
// installed Chrome and the installed Edge, the browsers whose Issues panel is the one people see.
const PAGE_CHECK = Object.freeze({
  sizes: Object.freeze([Object.freeze({ width: 1280, height: 800 }), Object.freeze({ width: 1920, height: 1080 })]),
  projects: /^(folder|web)-(chrome|edge)$/,
});

module.exports = { PAGE_CHECK, SETS, PACED, PLATFORM, PACED_PLATFORM, keepProject, narrow };
