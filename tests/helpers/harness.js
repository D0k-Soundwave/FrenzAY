// SPDX-License-Identifier: GPL-3.0-or-later
// Test harness for the plain-Node runner (tests/run-all.js). No installs needed.
//
// Each *.test.js file is an ordinary Node script: it requires this file,
// declares its tests with describe / it / expect, and the harness runs them
// when the file has finished loading. The exit code is 1 if any test failed
// or the file itself threw (for example because the source file under test
// does not exist yet).
//
// load(path) reads an app source file the way the browser does: as a classic
// script evaluated in global scope, with `window` pointing at the global
// object. It returns the shared `App` object the script attached itself to.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const util = require('node:util');

const REPO_ROOT = path.resolve(__dirname, '..', '..');

// ---------------------------------------------------------------- loader

const { runFile } = require('../../scripts/app-loader.js');

class NotBuiltError extends Error {
  constructor(repoRelPath, what) {
    super(`${what || 'not built yet'}: ${repoRelPath}`);
    this.name = 'NotBuiltError';
  }
}

// For a test that compares against data recorded outside the app (for
// example a register capture from a reference player). If the file is not
// there yet the test cannot run: that is unfinished work, counted with "not
// built yet", not a fault in the app. Returns the path when the file exists.
function needsRecorded(repoRelPath) {
  if (!fs.existsSync(path.join(REPO_ROOT, repoRelPath))) throw new NotBuiltError(repoRelPath, 'not recorded yet');
  return repoRelPath;
}

// A test file that cannot load its source file fails as a whole, with one
// plain line instead of a stack trace.
process.on('uncaughtException', (e) => {
  if (e && e.name === 'NotBuiltError') console.log(`FAIL: ${e.message}`);
  else console.log(`FAIL: ${(e && e.stack) || e}`);
  process.exit(1);
});

function loadOne(repoRelPath) {
  if (!fs.existsSync(path.join(REPO_ROOT, repoRelPath))) throw new NotBuiltError(repoRelPath);
  runFile(repoRelPath);
}

// The files the browser would already have run by the time it runs this one:
// those listed before it in the start-up list (src/app.js, the same list
// index.html uses), and, for a file loaded on first use, the whole start-up
// list and then the files before it in its own group.
function filesBefore(rel) {
  const appFile = 'src/app.js';
  if (rel === 'src/identity.js' || !fs.existsSync(path.join(REPO_ROOT, appFile))) return [];
  // src/app.js reads the version from the identity file, which index.html loads first.
  if (rel === appFile) return ['src/identity.js'];
  loadOne('src/identity.js');
  loadOne(appFile);
  const files = global.App && global.App.files;
  if (!files) return [];
  const start = Array.from(files.start);
  const at = start.indexOf(rel);
  if (at !== -1) return start.slice(0, at);
  const before = start.filter((f) => f !== 'src/start.js');
  for (const group of Object.values(files.onDemand)) {
    const i = group.indexOf(rel);
    if (i !== -1) return before.concat(group.slice(0, i));
  }
  return before;
}

function load(repoRelPath) {
  const rel = repoRelPath.replace(/\\/g, '/');
  // Say "not built yet" for the file asked for before loading anything else.
  if (!fs.existsSync(path.join(REPO_ROOT, rel))) throw new NotBuiltError(rel);
  for (const f of filesBefore(rel)) loadOne(f);
  loadOne(rel);
  withFeatureCode(rel);
  return global.App;
}

// The song features' code (App.files.onDemand.features: sound lanes,
// moves, extra columns, the virtual channel) loads in the app before the
// first plan of a song that uses them (ruled 9 December 2026). A test's
// song may use them, so it is run here once the start-up files it needs
// (to features.js) have run. A test of the app without it runs the files
// itself (tests/unit/core/feature-code.test.js).
function withFeatureCode(rel) {
  const files = global.App && global.App.files;
  if (!files || !files.onDemand || !files.onDemand.features) return;
  const start = Array.from(files.start);
  const at = start.indexOf(rel);
  if (at !== -1 && at < start.indexOf('src/core/features.js')) return;
  for (const f of files.onDemand.features) loadOne(f);
}

// ---------------------------------------------------------------- equality

function isObject(v) { return v !== null && typeof v === 'object'; }

function tag(v) { return Object.prototype.toString.call(v); }

// Recursive equality. Properties holding undefined are treated as absent.
function equals(a, b) {
  if (Object.is(a, b)) return true;
  if (!isObject(a) || !isObject(b)) return false;
  if (tag(a) !== tag(b)) return false;
  if (a instanceof Date) return a.getTime() === b.getTime();
  if (a instanceof RegExp) return String(a) === String(b);
  if (a instanceof Error) return a.message === b.message && a.name === b.name;
  if (Array.isArray(a) || ArrayBuffer.isView(a)) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!equals(a[i], b[i])) return false;
    return true;
  }
  if (a instanceof Map) {
    if (a.size !== b.size) return false;
    for (const [k, v] of a) if (!b.has(k) || !equals(v, b.get(k))) return false;
    return true;
  }
  if (a instanceof Set) {
    if (a.size !== b.size) return false;
    outer: for (const v of a) {
      if (b.has(v)) continue;
      for (const w of b) if (equals(v, w)) continue outer;
      return false;
    }
    return true;
  }
  const ka = Object.keys(a).filter((k) => a[k] !== undefined);
  const kb = Object.keys(b).filter((k) => b[k] !== undefined);
  if (ka.length !== kb.length) return false;
  for (const k of ka) {
    if (!Object.prototype.hasOwnProperty.call(b, k)) return false;
    if (!equals(a[k], b[k])) return false;
  }
  return true;
}

// True if every property of `subset` is matched, recursively, in `actual`.
function matchesObject(actual, subset) {
  if (!isObject(subset)) return equals(actual, subset);
  if (!isObject(actual)) return false;
  if (Array.isArray(subset)) {
    if (!Array.isArray(actual) || actual.length !== subset.length) return false;
    return subset.every((v, i) => matchesObject(actual[i], v));
  }
  if (ArrayBuffer.isView(subset) || subset instanceof Date || subset instanceof RegExp) return equals(actual, subset);
  return Object.keys(subset).every((k) => k in actual && matchesObject(actual[k], subset[k]));
}

// ---------------------------------------------------------------- expect

function show(v) {
  return util.inspect(v, { depth: 4, breakLength: 100, maxArrayLength: 40, maxStringLength: 300 });
}

class ExpectationError extends Error {
  constructor(message) { super(message); this.name = 'ExpectationError'; }
}

function expect(actual, message) {
  const build = (negate) => {
    const check = (pass, describeFailure) => {
      if (pass !== negate) return;
      const prefix = message ? message + ': ' : '';
      throw new ExpectationError(prefix + describeFailure(negate));
    };
    const simple = (name, pass, expected) => check(pass, (neg) =>
      `expected ${show(actual)} ${neg ? 'not ' : ''}${name} ${show(expected)}`);

    return {
      toBe(expected) { simple('to be', Object.is(actual, expected), expected); },
      toEqual(expected) { simple('to equal', equals(actual, expected), expected); },
      toMatchObject(expected) { simple('to match object', matchesObject(actual, expected), expected); },
      toBeCloseTo(expected, digits = 2) {
        const pass = (actual === expected) || Math.abs(expected - actual) < Math.pow(10, -digits) / 2;
        simple(`to be close (${digits} digits) to`, pass, expected);
      },
      toBeGreaterThan(expected) { simple('to be greater than', actual > expected, expected); },
      toBeGreaterThanOrEqual(expected) { simple('to be greater than or equal to', actual >= expected, expected); },
      toBeLessThan(expected) { simple('to be less than', actual < expected, expected); },
      toBeLessThanOrEqual(expected) { simple('to be less than or equal to', actual <= expected, expected); },
      toContain(expected) {
        let pass;
        if (typeof actual === 'string') pass = actual.includes(String(expected));
        else if (actual && typeof actual.has === 'function' && !Array.isArray(actual)) pass = actual.has(expected);
        else pass = Array.from(actual || []).some((v) => Object.is(v, expected));
        simple('to contain', pass, expected);
      },
      toMatch(expected) {
        const pass = typeof expected === 'string' ? String(actual).includes(expected) : expected.test(String(actual));
        simple('to match', pass, expected);
      },
      toThrow(expected) {
        if (typeof actual !== 'function') throw new ExpectationError('toThrow needs a function');
        let thrown = null;
        let didThrow = false;
        try { actual(); } catch (e) { didThrow = true; thrown = e; }
        let pass = didThrow;
        if (didThrow && expected !== undefined) {
          const text = thrown && thrown.message !== undefined ? String(thrown.message) : String(thrown);
          if (typeof expected === 'function') pass = thrown instanceof expected;
          else if (expected instanceof RegExp) pass = expected.test(text);
          else if (typeof expected === 'string') pass = text.includes(expected);
          else if (expected instanceof Error) pass = text === expected.message;
        }
        check(pass, (neg) => {
          const what = expected === undefined ? '' : ' ' + (typeof expected === 'function' ? expected.name : show(expected));
          const got = didThrow ? `it threw ${show(thrown)}` : 'it did not throw';
          return `expected function ${neg ? 'not ' : ''}to throw${what}, but ${got}`;
        });
      },
    };
  };
  const api = build(false);
  api.not = build(true);
  return api;
}

// ---------------------------------------------------------------- describe / it

const root = { name: '', children: [], skip: false };
let current = root;

function addSuite(name, fn, skip) {
  const suite = { name, children: [], skip: skip || current.skip, parent: current };
  current.children.push({ kind: 'suite', suite });
  const before = current;
  current = suite;
  try { fn(); } finally { current = before; }
}

function describe(name, fn) { addSuite(name, fn, false); }
describe.skip = (name, fn) => addSuite(name, fn, true);
describe.skipIf = (condition) => (condition ? describe.skip : describe);

function addTest(name, fn, mode) {
  current.children.push({ kind: 'test', name, fn, mode: current.skip && mode === 'run' ? 'skip' : mode });
}

function it(name, fn) { addTest(name, fn, 'run'); }
it.skip = (name, fn) => addTest(name, fn, 'skip');
it.todo = (name) => addTest(name, null, 'todo');
it.skipIf = (condition) => (condition ? it.skip : it);

// it.each(rows)(title, fn): one test per row. Array rows are spread into the
// arguments. The title takes printf-style marks: %s %i %d %f %j %o and %%.
function formatTitle(title, args) {
  let i = 0;
  return title.replace(/%([sidfjo%])/g, (whole, code) => {
    if (code === '%') return '%';
    if (i >= args.length) return whole;
    const v = args[i++];
    switch (code) {
      case 'i': return String(parseInt(v, 10));
      case 'd': return String(Number(v));
      case 'f': return String(parseFloat(v));
      case 'j': return JSON.stringify(v);
      case 'o': return show(v);
      default: return typeof v === 'string' ? v : show(v);
    }
  });
}

it.each = (rows) => (title, fn) => {
  for (const row of rows) {
    const args = Array.isArray(row) ? row : [row];
    addTest(formatTitle(title, args), () => fn(...args), 'run');
  }
};

// ---------------------------------------------------------------- running

// notBuilt counts the failures (already in `failed`) that are only "the app
// file this test needs does not exist yet".
const counts = { passed: 0, failed: 0, skipped: 0, todo: 0, notBuilt: 0 };

async function runSuite(suite, trail) {
  for (const child of suite.children) {
    if (child.kind === 'suite') {
      await runSuite(child.suite, trail.concat(child.suite.name));
      continue;
    }
    const label = trail.concat(child.name).join(' > ');
    if (child.mode === 'todo') { counts.todo++; console.log(`  todo: ${label}`); continue; }
    if (child.mode === 'skip') { counts.skipped++; console.log(`  skip: ${label}`); continue; }
    try {
      await child.fn();
      counts.passed++;
      console.log(`  ok: ${label}`);
    } catch (e) {
      counts.failed++;
      if (e && e.name === 'NotBuiltError') counts.notBuilt++;
      console.log(`FAIL: ${label}`);
      const plain = e && (e.name === 'ExpectationError' || e.name === 'NotBuiltError');
      const text = plain ? e.message : (e && e.stack) || String(e);
      console.log(String(text).split('\n').map((l) => '      ' + l).join('\n'));
    }
  }
}

let started = false;

async function run() {
  if (started) return;
  started = true;
  await runSuite(root, []);
  // One machine-readable line for run-all.js to add up.
  console.log(`RESULT passed=${counts.passed} failed=${counts.failed} skipped=${counts.skipped} todo=${counts.todo} notbuilt=${counts.notBuilt}`);
  process.exitCode = counts.failed ? 1 : 0;
}

// A song pattern as the grid's own functions take it (src/ui/tracker-model.js,
// given core.gridView in the app): its chip channels as a list by position.
// Every change lands in the pattern: a cell through the very row lists, a
// whole list put at a position at that channel's address.
function gridOf(pattern) {
  const S = global.App.core.songChips;
  const lists = new Proxy(S.positionCells(pattern), {
    set(list, k, v) {
      list[k] = v;
      if (/^[0-9]+$/.test(String(k))) S.setCellsAt(pattern, S.addressOf(Number(k)), v);
      return true;
    }
  });
  return new Proxy(pattern, { get: (p, k) => (k === 'channels' ? lists : p[k]) });
}

// Run once the test file has finished declaring its tests. If the file threw
// while loading, Node exits with an error before this fires.
setImmediate(run);

module.exports = { describe, it, test: it, expect, load, needsRecorded, equals, gridOf, REPO_ROOT };
