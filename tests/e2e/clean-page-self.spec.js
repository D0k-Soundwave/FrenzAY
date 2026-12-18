// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: QAL-001. The page watcher proves itself: each rule is broken on
// purpose, on a test-only page served from a made-up address (never the app),
// and the watcher must fail it with the kind and the step named. A watcher
// that cannot fail is no gate. These use the plain test on purpose: the
// watcher of the test itself would fail them for the planted faults.
'use strict';
const { chromium } = require('playwright-core');
const { rawTest: test, expect, createWatch, markStep, checkPage } = require('../helpers/clean-page.js');

const HOST = 'http://planted.test';

// A fresh context watched by its own watch, with a test-only site behind
// `site`: a map of path -> { type, body } or a function(route).
async function planted(browser, browserName, site) {
  const context = await browser.newContext();
  const watch = createWatch(browserName);
  watch.watchContext(context);
  await context.route(HOST + '/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    const entry = site[path];
    if (typeof entry === 'function') return entry(route);
    if (!entry) return route.fulfill({ status: 404, contentType: 'text/plain', body: 'not here' });
    return route.fulfill({ status: 200, contentType: entry.type, body: entry.body });
  });
  const page = await context.newPage();
  return { context, watch, page };
}

const html = (body) => ({ type: 'text/html', body: '<!DOCTYPE html><html><head><title>t</title></head><body>' + body + '</body></html>' });
const js = (body) => ({ type: 'text/javascript', body });

async function failsWith(watch, kind, step, textPart) {
  const res = watch.result([]);
  const text = watch.format(res);
  expect(res.left.length, text).toBeGreaterThan(0);
  const hit = res.left.find((f) => f.kind === kind && f.text.includes(textPart) && f.step === step);
  expect(hit, 'a finding of kind ' + kind + ' with ' + textPart + ' in step ' + step + ' in:\n' + text).toBeTruthy();
  expect(hit.step).toBe(step);
  expect(text).toContain('[' + kind + ']');
  expect(text).toContain('step: ' + step);
}

test('a console.warn from an app file fails, with its kind, file and step', async ({ browser, browserName }) => {
  const { context, watch, page } = await planted(browser, browserName, {
    '/page.html': html('<script src="/src/planted-warn.js"></script>'),
    '/src/planted-warn.js': js('console.warn("planted warning");'),
  });
  markStep(page, 'before the warning');
  await page.goto(HOST + '/page.html');
  markStep(page, 'the warning step');
  await page.evaluate(() => console.warn('planted warning, later'));
  await expect.poll(() => watch.found.length).toBeGreaterThan(1);
  await failsWith(watch, 'console warning', 'the warning step', 'planted warning, later');
  const first = watch.found.find((f) => f.text.includes('src/planted-warn.js'));
  expect(first, watch.format(watch.result([]))).toBeTruthy();
  expect(first.kind).toBe('console warning');
  await context.close();
});

test('a console error fails', async ({ browser, browserName }) => {
  const { context, watch, page } = await planted(browser, browserName, { '/page.html': html('x') });
  await page.goto(HOST + '/page.html');
  markStep(page, 'the error step');
  await page.evaluate(() => console.error('planted error'));
  await expect.poll(() => watch.found.length).toBeGreaterThan(0);
  await failsWith(watch, 'console error', 'the error step', 'planted error');
  await context.close();
});

test('an uncaught error fails, with its kind and step', async ({ browser, browserName }) => {
  const { context, watch, page } = await planted(browser, browserName, { '/page.html': html('x') });
  await page.goto(HOST + '/page.html');
  markStep(page, 'the throwing step');
  await page.evaluate(() => { setTimeout(() => { throw new Error('planted uncaught'); }, 0); });
  await expect.poll(() => watch.found.filter((f) => f.kind === 'page error').length).toBeGreaterThan(0);
  await failsWith(watch, 'page error', 'the throwing step', 'planted uncaught');
  await context.close();
});

test('a request for a missing file fails, with its kind and step', async ({ browser, browserName }) => {
  const { context, watch, page } = await planted(browser, browserName, {
    '/page.html': html('<script>window.go = function () { var s = document.createElement("script"); s.src = "/src/not-there.js"; document.head.appendChild(s); };</script>'),
  });
  await page.goto(HOST + '/page.html');
  markStep(page, 'the missing file step');
  await page.evaluate(() => window.go());
  await expect.poll(() => watch.found.filter((f) => f.kind === 'HTTP 404').length).toBeGreaterThan(0);
  await failsWith(watch, 'HTTP 404', 'the missing file step', 'src/not-there.js');
  await context.close();
});

test('a request that fails on the network fails', async ({ browser, browserName }) => {
  const { context, watch, page } = await planted(browser, browserName, {
    '/page.html': html('<script>window.go = function () { var s = document.createElement("script"); s.src = "/src/broken.js"; document.head.appendChild(s); };</script>'),
    '/src/broken.js': (route) => route.abort('connectionrefused'),
  });
  await page.goto(HOST + '/page.html');
  markStep(page, 'the broken request step');
  await page.evaluate(() => window.go());
  await expect.poll(() => watch.found.filter((f) => f.kind === 'failed request').length).toBeGreaterThan(0);
  await failsWith(watch, 'failed request', 'the broken request step', 'src/broken.js');
  await context.close();
});

test('a form field without an id or name fails: the page rule in every browser, the DevTools issue in Chromium', async ({ browser, browserName }) => {
  const { context, watch, page } = await planted(browser, browserName, {
    '/page.html': html('<form><input type="text"></form>'),
  });
  await page.goto(HOST + '/page.html');
  markStep(page, 'the field step');
  await checkPage(watch, page);
  await failsWith(watch, 'page rule', 'the field step', 'form field without id or name');
  // The Issues panel's own entry, as the browser sends it.
  watch.addIssue({ code: 'GenericIssue', details: { genericIssueDetails: { errorType: 'FormEmptyIdAndNameAttributesForInputError' } } }, { step: 'the issue step' });
  await failsWith(watch, 'DevTools issue', 'the issue step', 'FormEmptyIdAndNameAttributesForInputError');
  await context.close();
});

test('an abort that is not the test navigating fails; one the test causes by navigating does not', async ({ browser, browserName }) => {
  let hold = null;
  const { context, watch, page } = await planted(browser, browserName, {
    '/page.html': html('<script>window.go = function () { var s = document.createElement("script"); s.src = "/src/aborted.js"; document.head.appendChild(s); };</script>'),
    '/other.html': html('other'),
    '/src/aborted.js': (route) => route.abort('aborted'),
    '/src/slow.js': (route) => { hold = route; },
    '/slow.html': html('<script src="/src/slow.js"></script>'),
  });
  await page.goto(HOST + '/page.html');
  markStep(page, 'the abort step');
  await page.evaluate(() => window.go());
  await expect.poll(() => watch.found.filter((f) => f.kind === 'failed request').length).toBeGreaterThan(0);
  await failsWith(watch, 'failed request', 'the abort step', 'src/aborted.js');
  await context.close();

  // The test's own navigation, with a request still in flight: not a fault.
  const second = await planted(browser, browserName, {
    '/slow.html': html('<script src="/src/slow.js" async></script>'),
    '/other.html': html('other'),
    '/src/slow.js': (route) => { hold = route; },
  });
  second.page.goto(HOST + '/slow.html').catch(() => {});
  await expect.poll(() => hold).toBeTruthy();
  await second.page.goto(HOST + '/other.html');
  await second.page.waitForTimeout(300);
  expect(second.watch.found.filter((f) => f.kind === 'failed request'), 'the navigation is the test\'s own').toEqual([]);
  await second.context.close();
});

test('an expected message must appear, and one that does not is a failure', async ({ browser, browserName }) => {
  const { context, watch, page } = await planted(browser, browserName, { '/page.html': html('x') });
  await page.goto(HOST + '/page.html');
  await page.evaluate(() => console.warn('a damaged file, as expected'));
  await expect.poll(() => watch.found.length).toBeGreaterThan(0);
  const expected = [{ kind: 'console warning', pattern: /a damaged file/, why: 'the test damages a file' }];
  const ok = watch.result(expected);
  expect(ok.left).toEqual([]);
  expect(ok.missing).toEqual([]);
  const gone = watch.result([...expected, { kind: 'console warning', pattern: /never written/, why: 'a message that rots' }]);
  expect(gone.missing.length).toBe(1);
  expect(watch.format(gone)).toContain('expected message did not appear');
  const maybe = watch.result([...expected, { kind: 'console warning', pattern: /one machine only/, optional: true, why: 'a message one machine writes and another does not' }]);
  expect(maybe.missing).toEqual([]);
  await context.close();
});

test('the allow-list hides only what it names', async ({ browser, browserName }) => {
  const { context, watch, page } = await planted(browser, browserName, { '/page.html': html('x') });
  const quiet = createWatch(browserName, { allowed: [{ browser: '*', kind: 'console warning', pattern: /^allowed one/, why: 'a test entry of a full sentence' }] });
  quiet.watchContext(context);
  await page.goto(HOST + '/page.html');
  await page.evaluate(() => { console.warn('allowed one'); console.warn('not allowed'); });
  await expect.poll(() => quiet.found.length).toBeGreaterThan(0);
  expect(quiet.found.map((f) => f.text)).toEqual([expect.stringContaining('not allowed')]);
  expect(watch.found.length).toBeGreaterThan(1);
  await context.close();
});

// Playwright's own Chromium build does not raise the form-field issue (the
// installed Chrome does), so the real entry is proved where Chrome is installed.
test('in the installed Chrome, a form field without an id or name is a DevTools issue', async ({ browserName }) => {
  test.skip(browserName !== 'chromium', 'Chromium engines only');
  let browser;
  try { browser = await chromium.launch({ channel: 'chrome' }); } catch { test.skip(true, 'Chrome is not installed here'); }
  const context = await browser.newContext();
  const watch = createWatch('chromium');
  watch.watchContext(context);
  await context.route(HOST + '/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<!DOCTYPE html><html><body><form><input type="text"></form></body></html>' }));
  const page = await context.newPage();
  markStep(page, 'the field step');
  await page.goto(HOST + '/page.html');
  await expect.poll(() => watch.found.filter((f) => f.kind === 'DevTools issue').length, { timeout: 10000 }).toBeGreaterThan(0);
  await failsWith(watch, 'DevTools issue', 'the field step', 'FormEmptyIdAndNameAttributesForInputError');
  await browser.close();
});
