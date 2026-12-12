// SPDX-License-Identifier: GPL-3.0-or-later
// The lint rules themselves: "lint passes" must mean something. Each fault
// below is linted with the project's own settings and must be reported as
// an error, in app code and in test code alike.
//
// Needs the lint tool (npm install); without it these are skipped, as on
// the push check's first step, which runs with nothing installed. The push
// check runs this file again once the tool is installed (the last test here
// holds it to that). A tool that is installed but will not load is a
// failure, not a skip.
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const { optionalTool } = require('../../helpers/optional-tool.js');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', '..', '..');
const tool = optionalTool('eslint');
const ESLint = tool && tool.ESLint;
if (tool && typeof ESLint !== 'function') throw new Error('the lint tool is installed but has no ESLint class: these tests need updating for it');

// Everything reported for a piece of code at a path.
async function problemsIn(file, code) {
  const eslint = new ESLint({ cwd: ROOT });
  const results = await eslint.lintText(code, { filePath: path.join(ROOT, file) });
  return results[0].messages;
}

// The rule names reported as errors for a piece of code at a path.
async function errorsIn(file, code) {
  return (await problemsIn(file, code)).filter((m) => m.severity === 2).map((m) => m.ruleId);
}

const APP = 'src/core/lint-sample.js';
const TEST = 'tests/unit/lint-sample.test.js';
const TOOL = 'scripts/lint-sample.js';
const PAGE = 'tests/folder-run/lint-sample.js';
const AUDIO_THREAD = 'tests/folder-run/lint-sample-worklet.js';
const BROWSER_TEST = 'tests/e2e/lint-sample.spec.js';
// Files no setting names: a folder that does not exist yet, and a kind of
// file the app does not use.
const UNNAMED = ['shells/web/lint-sample.js', 'src/core/lint-sample.mjs', 'lint-sample.cjs'];

describe.skipIf(!ESLint)('the lint rules', () => {
  it('every rule the installed lint tool recommends is an error, in every kind of file', async () => {
    const { builtinRules } = require('eslint/use-at-your-own-risk');
    const recommended = [...builtinRules].filter(([, rule]) => rule.meta.docs && rule.meta.docs.recommended).map(([name]) => name).sort();
    expect(recommended.length).toBeGreaterThan(50);
    const eslint = new ESLint({ cwd: ROOT });
    for (const file of [APP, TEST, TOOL, PAGE, AUDIO_THREAD, BROWSER_TEST, ...UNNAMED]) {
      const config = await eslint.calculateConfigForFile(path.join(ROOT, file));
      const notErrors = recommended.filter((name) => !config.rules[name] || config.rules[name][0] !== 2);
      expect({ file, notErrors }).toEqual({ file, notErrors: [] });
    }
  });

  it('a name that is not defined is an error', async () => {
    expect(await errorsIn(APP, "'use strict';\nwindow.App = { a: misspelt };\n")).toEqual(['no-undef']);
    expect(await errorsIn(TEST, "'use strict';\nmodule.exports = misspelt;\n")).toEqual(['no-undef']);
  });

  it('a variable declared twice is an error', async () => {
    expect(await errorsIn(APP, "'use strict';\nvar a = 1;\nwindow.b = a;\nvar a = 2;\nwindow.a = a;\n")).toEqual(['no-redeclare']);
  });

  it('a variable never used is an error, not a warning', async () => {
    expect(await errorsIn(APP, "'use strict';\n(function () { var unused = 1; })();\n")).toEqual(['no-unused-vars']);
  });

  it('a variable never given a value is an error', async () => {
    expect(await errorsIn(TEST, "'use strict';\nlet status;\nmodule.exports = () => status;\n")).toEqual(['no-unassigned-vars']);
  });

  it('the other everyday faults are errors: a repeated key, code that cannot be reached, a comparison with NaN', async () => {
    expect(await errorsIn(APP, "'use strict';\nwindow.a = { k: 1, k: 2 };\n")).toEqual(['no-dupe-keys']);
    expect(await errorsIn(APP, "'use strict';\nwindow.f = function () { return 1; window.a = 2; };\n")).toEqual(['no-unreachable']);
    expect(await errorsIn(APP, "'use strict';\nwindow.f = function (x) { return x === NaN; };\n")).toEqual(['use-isnan']);
  });

  it('a file no setting names is still held to the rules, and may use no names but the language own', async () => {
    for (const file of UNNAMED) {
      const errors = await errorsIn(file, "var a = 1;\nmisspelt(a);\nvar a = 2;\nmisspelt(a === NaN, window, process);\n");
      expect({ file, errors: errors.sort() }).toEqual({ file, errors: ['no-redeclare', 'no-undef', 'no-undef', 'no-undef', 'no-undef', 'use-isnan'] });
    }
  });

  it('a comment that switches a rule off where nothing breaks it is an error', async () => {
    const problems = await problemsIn(APP, "'use strict';\n// eslint-disable-next-line no-control-regex\nwindow.a = /a/;\n");
    expect(problems.map((m) => [m.severity, /^Unused eslint-disable directive/.test(m.message)])).toEqual([[2, true]]);
  });

  it('app code may use window and the text coders, and nothing of Node', async () => {
    expect(await errorsIn(APP, "'use strict';\nwindow.a = new TextEncoder().encode('x');\n")).toEqual([]);
    expect(await errorsIn(APP, "'use strict';\nwindow.a = process.argv;\n")).toEqual(['no-undef']);
    expect(await errorsIn(APP, "'use strict';\nwindow.a = require('fs');\n")).toEqual(['no-undef']);
    // The page's other objects are reached through window, so a test can stand in for them.
    expect(await errorsIn(APP, "'use strict';\nwindow.a = document.title;\n")).toEqual(['no-undef']);
  });

  it('test code may use Node, and nothing of the page', async () => {
    expect(await errorsIn(TEST, "'use strict';\nmodule.exports = [process.argv, __dirname, Buffer.from('x')];\n")).toEqual([]);
    expect(await errorsIn(TEST, "'use strict';\nmodule.exports = document.title;\n")).toEqual(['no-undef']);
  });

  it('test code may use the timers, the clock and the other everyday names of Node', async () => {
    const code = "'use strict';\nconst t = setInterval(() => {}, 1);\nclearInterval(t);\nclearImmediate(setImmediate(() => {}));\n" +
      "queueMicrotask(() => {});\nmodule.exports = [performance.now(), structuredClone({}), new AbortController(), new URLSearchParams('')];\n";
    expect(await errorsIn(TEST, code)).toEqual([]);
    expect(await errorsIn(TOOL, code)).toEqual([]);
  });

  it('a proof page may use the browser, its console and the text coders, and nothing of Node', async () => {
    expect(await errorsIn(PAGE, "'use strict';\nwindow.a = document.title + navigator.userAgent;\n")).toEqual([]);
    expect(await errorsIn(PAGE, "'use strict';\nconsole.log(new TextEncoder().encode('x'), new TextDecoder());\n")).toEqual([]);
    expect(await errorsIn(PAGE, "'use strict';\nwindow.a = new AudioWorkletNode(window.ctx, 'x');\n")).toEqual([]);
    expect(await errorsIn(PAGE, "'use strict';\nwindow.a = process.argv;\n")).toEqual(['no-undef']);
    expect(await errorsIn(PAGE, "'use strict';\nwindow.a = [__dirname, Buffer, setImmediate];\n")).toEqual(['no-undef', 'no-undef', 'no-undef']);
  });

  it('a proof page may not use the names only the audio thread has', async () => {
    expect(await errorsIn(PAGE, "'use strict';\nwindow.a = sampleRate + 1;\n")).toEqual(['no-undef']);
    expect(await errorsIn(PAGE, "'use strict';\nregisterProcessor('x', window.X);\n")).toEqual(['no-undef']);
  });

  it('an audio-thread program may use the audio thread, and nothing of the page or of Node', async () => {
    expect(await errorsIn(AUDIO_THREAD, "class X extends AudioWorkletProcessor { process() { return sampleRate > currentFrame + currentTime; } }\nregisterProcessor('x', X);\n")).toEqual([]);
    expect(await errorsIn(AUDIO_THREAD, "registerProcessor(document.title + window.name, null);\n")).toEqual(['no-undef', 'no-undef']);
    expect(await errorsIn(AUDIO_THREAD, "registerProcessor(process.argv[0], null);\n")).toEqual(['no-undef']);
    expect(await errorsIn(AUDIO_THREAD, "registerProcessor('x', AudioWorkletNode);\n")).toEqual(['no-undef']);
  });

  it('a browser test may use Node and the browser', async () => {
    expect(await errorsIn(BROWSER_TEST, "'use strict';\nmodule.exports = [__dirname, () => document.title, () => window.innerWidth];\n")).toEqual([]);
  });

  it('a browser test may take none of its fixtures, and may not unpack nothing anywhere else', async () => {
    expect(await errorsIn(BROWSER_TEST, "'use strict';\nmodule.exports = async ({}, testInfo) => testInfo;\n")).toEqual([]);
    expect(await errorsIn(BROWSER_TEST, "'use strict';\nconst {} = require('x');\n")).toEqual(['no-empty-pattern']);
    expect(await errorsIn(TOOL, "'use strict';\nmodule.exports = async ({}, testInfo) => testInfo;\n")).toEqual(['no-empty-pattern']);
  });
});

describe('the push check', () => {
  it('runs these tests once the lint tool is installed', () => {
    const steps = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'ci.yml'), 'utf8')
      .split(/\r?\n/).map((line) => (line.match(/^\s*- run:\s*(.+?)\s*$/) || [])[1]).filter(Boolean);
    const install = steps.indexOf('npm ci');
    expect(install).toBeGreaterThan(-1);
    expect(steps.slice(install + 1)).toContain('node tests/run-all.js lint-rules');
  });
});
