// SPDX-License-Identifier: GPL-3.0-or-later
// A test tool, not part of the app. The allow-list of the shared page watcher
// (tests/helpers/clean-page.js; QAL-001). Only messages the BROWSER itself
// makes and the app cannot change belong here. One entry each:
//   browser  'chromium' (Chromium, Chrome, Edge, Brave), 'firefox' or '*'
//   kind     optional: the kind of finding ('console warning', 'page error', ...)
//   pattern  what the message text must match (a regular expression)
//   why      the reason, in a sentence
// A unit test (tests/unit/tools/clean-page-allowed.test.js) fails an entry
// with no reason, and an entry whose pattern matches the URL of a file of
// the app: a message the app causes is fixed in the app, never listed here.
'use strict';

const ALLOWED = Object.freeze([
  {
    browser: 'firefox',
    kind: 'console warning',
    pattern: /scroll-linked positioning effect/,
    why: 'Firefox advice, not an error: the roll\'s ruler and loop strip follow its scrolling by design (roll.js); written once per page',
  },
  {
    browser: 'firefox',
    pattern: /Script terminated by timeout at:[\s\S]*@blob:/,
    why: 'Firefox stops the sound worklet\'s script for one block when the machine is too busy to keep time (seen only with 8 browsers running at once); the sound tests own sound timing',
  },
  {
    browser: 'firefox',
    kind: 'console error',
    pattern: /^\[JavaScript Error: "uncaught exception: undefined"\] @ blob:/,
    why: 'what Firefox writes just after it stops the sound worklet\'s script for running too long on a busy machine (the entry above); the throw is in the worklet\'s blob, not in a file of the app',
  },
  {
    browser: 'firefox',
    kind: 'console warning',
    pattern: /The execution of microtasks on this page was reordered to avoid unsafe execution/,
    why: 'Firefox writes it for every use of its own CompressionStream or DecompressionStream, on a blank page with no app code too [M: 18 December 2026, Firefox through Playwright on a data: page]; the share link uses the browser\'s own streams',
  },
]);

module.exports = { ALLOWED };
