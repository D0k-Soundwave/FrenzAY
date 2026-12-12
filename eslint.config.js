// SPDX-License-Identifier: GPL-3.0-or-later
// Lint settings. The rules are every rule the installed lint tool itself
// marks as recommended, read from the tool so that the list cannot fall
// behind it, every one an error: a misspelt name, a variable declared twice
// or never used, a repeated key, code that cannot be reached and the like
// all fail the check. So does a comment that switches a rule off where
// nothing breaks it.
// tests/unit/tools/lint-rules.test.js holds these settings to that.
'use strict';

const { builtinRules } = require('eslint/use-at-your-own-risk');

const rules = {};
for (const [name, rule] of builtinRules) {
  if (rule.meta.docs && rule.meta.docs.recommended) rules[name] = 'error';
}

const readonly = (names) => Object.fromEntries(names.map((n) => [n, 'readonly']));

// The app reaches everything of the page through `window`, so that tests can
// stand in for it; only the text coders, which Node has too, are used bare.
const APP = readonly(['window', 'TextEncoder', 'TextDecoder']);
// Node, for the tests and the development tools.
const NODE = readonly(['__dirname', '__filename', 'process', 'console', 'Buffer', 'setTimeout', 'clearTimeout',
  'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'queueMicrotask', 'performance', 'structuredClone',
  'AbortController', 'URL', 'URLSearchParams', 'TextEncoder', 'TextDecoder']);
// A page in a browser: the proof pages, and the functions a browser test
// hands to the page to run there.
const PAGE = readonly(['window', 'document', 'caches', 'navigator', 'location', 'console', 'performance', 'setTimeout', 'clearTimeout',
  'URL', 'Blob', 'Worker', 'TextEncoder', 'TextDecoder', 'AudioWorkletNode', 'getComputedStyle', 'matchMedia',
  'innerWidth', 'innerHeight']);
// The audio thread, for the proof page's own audio-thread program.
const AUDIO_THREAD = readonly(['AudioWorkletProcessor', 'registerProcessor', 'sampleRate', 'currentFrame', 'currentTime']);

const AUDIO_THREAD_FILES = 'tests/folder-run/**/*-worklet.js';

module.exports = [
  { ignores: ['node_modules/**', 'vendor/**', 'tests/vendor/**', 'tools/**', 'test-results/**', 'playwright-report/**', 'capture-out/**', '* outputs/**'] },
  // Every file that is linted, whether or not a setting below names it: the
  // rules, as a classic script, with no names but the language's own. A file
  // in a new place is so held to the rules from the start, and gets its
  // names by being added below.
  {
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    languageOptions: { ecmaVersion: 2022, sourceType: 'script' },
    rules,
  },
  // The app: classic scripts, loaded by index.html in order.
  { files: ['src/**/*.js'], languageOptions: { globals: APP } },
  // Development tools and tests: plain Node scripts. The proof pages' own
  // scripts are not: they run in a browser.
  {
    files: ['tests/**/*.js', 'scripts/**/*.js', '*.js'],
    ignores: ['tests/folder-run/**'],
    languageOptions: { ecmaVersion: 2024, sourceType: 'commonjs', globals: NODE },
  },
  // The service worker: a worker has its own names, and `window` is made to
  // stand for it so that src/app.js, which it reads, runs in it.
  { files: ['sw.js'], languageOptions: { globals: readonly(['self', 'caches', 'importScripts', 'fetch', 'Request', 'Response', 'URL', 'Promise']) } },
  // The proof pages' own scripts: the page, and the program a page starts on
  // the audio thread. Neither has the other's names.
  { files: ['tests/folder-run/**/*.js'], ignores: [AUDIO_THREAD_FILES], languageOptions: { globals: PAGE } },
  { files: [AUDIO_THREAD_FILES], languageOptions: { globals: AUDIO_THREAD } },
  // Browser tests, and the tool that takes the review pictures, are Node
  // scripts that also hold functions run in the page. Both sets of names are
  // allowed through the whole file: the lint tool cannot tell which lines run
  // where.
  { files: ['tests/e2e/**/*.js', 'tests/helpers/loudest.js', 'scripts/make-review-shots.js'], languageOptions: { globals: PAGE } },
  // `async ({}, testInfo) => ...` is the browser test tool's own form for a
  // test that takes none of its fixtures, so an empty pattern is allowed as
  // a parameter there, and nowhere else.
  { files: ['tests/e2e/**/*.js'], rules: { 'no-empty-pattern': ['error', { allowObjectPatternsAsParameters: true }] } },
];
