// SPDX-License-Identifier: GPL-3.0-or-later
// A test tool, not part of the app. The shared page watcher (QAL-001; the
// gate set out in docs/design/foundation.md section 4). Every browser spec
// takes its `test` and `expect` from here instead of from @playwright/test
// (an architecture test fails a spec that does not). While a test runs, every
// page of every browser context it opens is watched for:
//   - console errors and warnings,
//   - uncaught page errors,
//   - failed requests (an abort while the test itself navigates is dropped;
//     any other abort of an app file counts),
//   - HTTP responses of 400 and above,
//   - in Chromium-based browsers (Chromium, Chrome, Edge, Brave), every
//     entry the DevTools Issues panel would list (the Audits domain).
// At the end of the test it fails with the list, each finding with its kind
// and the step it came in. A step is named with markStep(page, name); until
// then it is the page's last navigation.
//
// What may be seen and not fail:
//   - the allow-list, tests/helpers/clean-page-allowed.js: only messages the
//     browser itself makes and the app cannot change, a reason on each line;
//   - a test that provokes a message on purpose (a damaged file's warning, a
//     refused import) names it on itself:
//         test.use({ expect: [{ kind: 'console warning', pattern: /.../, why: '...' }] });
//     and the test fails if the message does not appear, so the expectation
//     cannot rot. `browser` (optional) limits it to one engine; `optional: true`
//     is for a message one machine's browser writes and another's does not.
/* global document */
'use strict';
const base = require('@playwright/test');
const { ALLOWED } = require('./clean-page-allowed.js');

// E2E_CPU_SLOWDOWN=N: the CPU slowdown the pages of a test run at (below).
const SLOWDOWN = Number(process.env.E2E_CPU_SLOWDOWN) || 0;
// The longest a paced step may take (UIX-023): 100 ms [P: Nielsen, response-time
// limits: about 0.1 s is the limit for a response to feel instant], and 120 ms
// where the page runs 4x slower or more (E2E_CPU_SLOWDOWN, Chromium only), so a
// step at the edge does not flip there. Normal speed stays at 100.
function stepLimitMs(browserName) { return SLOWDOWN >= 4 && browserName === 'chromium' ? 120 : 100; }

// Asset types of the app: an abort of one of these that is not a navigation
// is a fault. Other aborts (a download the test does not take) are not.
const APP_FILE = /\.(js|mjs|css|png|svg|ico|woff2?|json|html|wasm)(\?|#|$)/i;

let active = null; // the running test's watch; one test runs at a time in a worker
const pageState = new WeakMap();

function short(url) {
  return String(url).replace(/^.*?\/(src|vendor|shells|tests)\//, '$1/').replace(/^.*?\/\/[^/]+\//, '/');
}

function allowedBy(list, browserName, kind, text) {
  return list.find((e) => (e.browser === '*' || e.browser === browserName) && (!e.kind || e.kind === kind) && matches(e.pattern, text));
}

function matches(pattern, text) {
  return pattern instanceof RegExp ? pattern.test(text) : String(text).includes(String(pattern));
}

// A watch is the record of one test (or one self-test): create it, attach
// contexts to it, then ask for its report.
function createWatch(browserName, options) {
  const opts = options || {};
  const found = [];
  const started = Date.now();
  const watch = {
    found,
    extra: [],
    add(kind, text, state) {
      if (allowedBy(opts.allowed || ALLOWED, browserName, kind, text)) return;
      const st = state || {};
      found.push({ kind, text, step: st.step || st.auto || 'test body', at: (Date.now() - started) / 1000, url: st.url || '' });
    },
    // One entry of the DevTools Issues panel (the Audits domain).
    addIssue(issue, state) {
      const d = issue.details || {};
      const sub = d.genericIssueDetails ? d.genericIssueDetails.errorType : d.deprecationIssueDetails ? d.deprecationIssueDetails.type : '';
      const node = d.genericIssueDetails && d.genericIssueDetails.violatingNodeAttribute ? ' ' + d.genericIssueDetails.violatingNodeAttribute : '';
      watch.add('DevTools issue', issue.code + (sub ? ' ' + sub : '') + node, state);
    },
    watchContext(context) {
      const seen = new WeakSet();
      const attach = (page) => { if (!seen.has(page)) { seen.add(page); watchPage(watch, context, page, browserName); } };
      context.on('page', attach);
      for (const p of context.pages()) attach(p);
      const close = context.close.bind(context);
      context.close = async (...a) => {
        for (const p of context.pages()) { const st = pageState.get(p); if (st) st.closing = true; }
        return close(...a);
      };
    },
    // The findings left once the test's own expectations are taken off, and
    // the expectations that never appeared.
    result(expectList) {
      const expects = (expectList || []).filter((e) => !e.browser || e.browser === browserName);
      const hit = new Set();
      const left = found.filter((f) => {
        const e = expects.find((x) => (!x.kind || x.kind === f.kind) && matches(x.pattern, f.text));
        if (e) { hit.add(e); return false; }
        return true;
      });
      const missing = expects.filter((e) => !hit.has(e) && !e.optional);
      return { left, missing };
    },
    format(res) {
      const lines = [];
      for (const f of res.left) lines.push(`  [${f.kind}] ${f.text}\n      step: ${f.step}, at ${f.at.toFixed(1)} s${f.url ? ', page ' + short(f.url) : ''}`);
      for (const e of res.missing) lines.push(`  [expected message did not appear] ${e.kind || 'any kind'} ${e.pattern}: ${e.why || '(no reason given)'}`);
      return `Page check (QAL-001): ${res.left.length} unexpected, ${res.missing.length} expected and missing\n` + lines.join('\n');
    },
  };
  return watch;
}

function watchPage(watch, context, page, browserName) {
  const st = { step: '', auto: 'loading', nav: 0, closing: false, url: '', inflight: 0, lastActivity: Date.now(), navEnd: 0 };
  pageState.set(page, st);
  const addIt = (kind, text) => watch.add(kind, text, { ...st, url: safeUrl(page) });

  // Navigation by the test itself is not a fault.
  for (const name of ['goto', 'reload', 'goBack', 'goForward', 'setContent', 'close']) {
    const orig = page[name] && page[name].bind(page);
    if (!orig) continue;
    page[name] = async (...a) => {
      st.nav += 1;
      if (name === 'goto') st.auto = 'after goto ' + short(a[0]);
      else if (name === 'reload') st.auto = 'after reload';
      if (name === 'close') st.closing = true;
      try { return await orig(...a); } finally { st.nav -= 1; st.navEnd = Date.now(); }
    };
  }

  page.on('console', (m) => {
    if (m.type() !== 'error' && m.type() !== 'warning') return;
    // Firefox's words for a script or a font the test's own navigation cut
    // short (its own abort status, NS_BINDING_ABORTED = 2152398850): the same
    // as the abort of a request in the other browsers, and dropped the same
    // way, with two seconds' grace for a message that comes just after the
    // navigation call returns.
    const ownNavigation = st.nav > 0 || st.closing || Date.now() - st.navEnd < 2000;
    if (ownNavigation && (/Loading failed for the <script>/.test(m.text()) || /downloadable font: download failed[\s\S]*status=2152398850/.test(m.text()) ||
      // The sound worklet's script torn down by the page going away: Firefox writes a throw of nothing.
      /^\[JavaScript Error: "uncaught exception: undefined"\]$/.test(m.text()))) return;
    const loc = m.location();
    addIt('console ' + m.type(), m.text().slice(0, 300) + (loc && loc.url ? ' @ ' + short(loc.url) : ''));
  });
  page.on('pageerror', (e) => addIt('page error', e.message + ' @ ' + (String(e.stack).match(/(?:src|vendor|shells)\/[^\s)]+/g) || ['?']).slice(0, 2).join(' < ')));
  const busy = () => { st.inflight += 1; st.lastActivity = Date.now(); };
  const free = () => { st.inflight = Math.max(0, st.inflight - 1); st.lastActivity = Date.now(); };
  page.on('request', busy);
  page.on('requestfinished', free);
  page.on('requestfailed', free);
  page.on('requestfailed', (r) => {
    const why = (r.failure() && r.failure().errorText) || '';
    if (/ERR_ABORTED|NS_BINDING_ABORTED/.test(why)) {
      if (st.nav > 0 || st.closing) return;
      if (!APP_FILE.test(r.url())) return;
    }
    addIt('failed request', short(r.url()) + ' ' + why);
  });
  page.on('response', (r) => { if (r.status() >= 400) addIt('HTTP ' + r.status(), short(r.url())); });

  if (browserName === 'chromium') {
    context.newCDPSession(page).then(async (cdp) => {
      cdp.on('Audits.issueAdded', ({ issue }) => watch.addIssue(issue, { ...st, url: safeUrl(page) }));
      await cdp.send('Audits.enable');
    }).catch(() => { /* the page closed before the session opened */ });
  }
}

function safeUrl(page) {
  try { return page.url(); } catch { return ''; }
}

// In the page: form fields without an id or name, ids used twice, and labels
// tied to no field (the rules Firefox is held to; Chromium also reports the
// first through the Issues panel). Runs in the page: no outside names.
function domIssues() {
  const out = [];
  const show = (el) => el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : '') +
    (el.getAttribute('data-help') ? '[data-help=' + el.getAttribute('data-help') + ']' : '');
  for (const el of document.querySelectorAll('input, select, textarea')) {
    if (!el.id && !el.name) out.push('form field without id or name: ' + show(el));
  }
  const ids = {};
  for (const el of document.querySelectorAll('[id]')) ids[el.id] = (ids[el.id] || 0) + 1;
  for (const id of Object.keys(ids)) if (ids[id] > 1) out.push('id used ' + ids[id] + ' times: ' + id);
  for (const label of document.querySelectorAll('label')) {
    const f = label.getAttribute('for');
    if (f) { if (!document.getElementById(f)) out.push('label for a missing id: ' + f); continue; }
    if (!label.querySelector('input, select, textarea, button, meter, output, progress')) out.push('label tied to no field: ' + show(label) + ' "' + (label.textContent || '').trim().slice(0, 30) + '"');
  }
  return out;
}

// Checks the page's form rules now and adds what it finds to the watch.
async function checkPage(watch, page) {
  const st = pageState.get(page) || {};
  for (const x of await page.evaluate(domIssues)) watch.add('page rule', x, { ...st, url: safeUrl(page) });
}

// A test that provokes a message names it on itself, inside the test (the
// same as test.use({ expect: [...] }) for one test of a file that holds
// others). The test fails if the message does not appear.
function expectMessage(entry) {
  if (!active) throw new Error('expectMessage: no test is running');
  active.extra.push(entry);
}

// Messages the app itself makes today and that wait for a ruling are named
// here once, so each test that meets one says so with one word.
// None today: the MIDI ask is gone (EDT-007, the setting "Use a MIDI keyboard" is off at first).
const KNOWN = Object.freeze({});

// Waits until the page has no request in flight for `quiet` ms (the app's
// loader is idle: a lazy load is never cut short by the next step).
async function idle(page, quiet) {
  const st = pageState.get(page);
  const need = quiet || 300;
  if (!st) { await page.waitForTimeout(need); return; }
  const limit = Date.now() + 20000;
  while (Date.now() < limit) {
    if (st.inflight === 0 && Date.now() - st.lastActivity >= need) return;
    await page.waitForTimeout(50);
  }
  throw new Error('the page did not go quiet: ' + st.inflight + ' request(s) still in flight after 20 s');
}

// Names the step a page is in, so a finding says where it came.
function markStep(page, name) {
  const st = pageState.get(page);
  if (st) st.step = String(name);
}

// Every browser the runner or a spec launches gives its contexts to the
// running test's watch (the same way quiet-speakers.js and
// start-choice-answered.js reach every context).
function install() {
  const core = require('playwright-core');
  for (const type of [core.chromium, core.firefox]) {
    if (!type || type.__cleanPage) continue;
    type.__cleanPage = true;
    const launch = type.launch;
    type.launch = async function (...a) {
      const browser = await launch.apply(this, a);
      const newContext = browser.newContext.bind(browser);
      browser.newContext = async (...b) => {
        const ctx = await newContext(...b);
        if (active) active.watchContext(ctx);
        return ctx;
      };
      return browser;
    };
  }
}
install();

const test = base.test.extend({
  expect: [[], { option: true }],
  // It takes `context` so that it is set up after the test's context and torn
  // down before it: the check is made while the pages are still open, and a
  // page closed by the runner's own clean-up (which cancels what is still
  // loading) is never part of it.
  cleanPage: [async ({ browserName, context, expect: expected }, use, testInfo) => {
    const watch = createWatch(browserName);
    active = watch;
    watch.watchContext(context);
    // E2E_CPU_SLOWDOWN=N (Chromium only) runs every page of the test with its
    // CPU N times slower, to try a spec as a slow CI runner would run it. Off
    // unless set; CI does not set it.
    if (SLOWDOWN > 1 && browserName === 'chromium') {
      const slow = (p) => context.newCDPSession(p).then((s) => s.send('Emulation.setCPUThrottlingRate', { rate: SLOWDOWN })).catch(() => {});
      context.on('page', slow);
      for (const p of context.pages()) slow(p);
    }
    try { await use(watch); } finally { active = null; }
    if (testInfo.status === 'skipped') return;
    const res = watch.result([...(expected || []), ...watch.extra]);
    if (!res.left.length && !res.missing.length) return;
    const text = watch.format(res);
    await testInfo.attach('page-check.txt', { body: text, contentType: 'text/plain' });
    // A test that failed already says why; its list is attached.
    if (testInfo.status === 'passed' || testInfo.status === undefined) throw new Error(text);
  }, { auto: true }],
});

module.exports = { ...base, test, expect: base.expect, markStep, createWatch, checkPage, idle, expectMessage, KNOWN, rawTest: base.test, matches, stepLimitMs };
