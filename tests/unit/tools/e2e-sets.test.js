// SPDX-License-Identifier: GPL-3.0-or-later
// The named sets of browser projects: "day" is the day-to-day set for jobs
// (docs/11, "Browser test sets"); "release" is the release check's set, each
// project narrowed to what it is there for; no set name means the whole matrix.
// Also the matrix tool's worker cap and the watch list of timing-fixed tests.
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const fs = require('node:fs');
const path = require('node:path');
const { keepProject, narrow, SETS, PACED, PLATFORM, PACED_PLATFORM } = require('../../helpers/e2e-sets.js');
const { WATCH } = require('../../helpers/e2e-watch.js');
const RESPONSIVE = /(responsive|tablet)\.spec\.js/;

const ALL = [];
for (const o of ['folder', 'web']) {
  for (const n of ['chromium', 'firefox', 'laptop', 'chrome', 'edge', 'brave', 'tablet-landscape',
    'tablet-wide-landscape', 'phone-landscape']) ALL.push(`${o}-${n}`);
}
const { PAGE_CHECK } = require('../../helpers/e2e-sets.js');
const pick = (set) => ALL.filter((n) => keepProject(n, set));

describe('browser test sets', () => {
  it('keeps everything when no set is named', () => {
    expect(pick(undefined).length).toBe(ALL.length);
    expect(pick('').length).toBe(ALL.length);
  });
  it('the day set is folder Chromium and Firefox, web Chromium, and the folder tablet and phone sizes (all sideways)', () => {
    expect(pick('day')).toEqual([
      'folder-chromium', 'folder-firefox', 'web-chromium',
      'folder-tablet-landscape', 'folder-tablet-wide-landscape', 'folder-phone-landscape',
    ].sort((a, b) => ALL.indexOf(a) - ALL.indexOf(b)));
  });
  it('an unknown set name is an error, not the whole matrix', () => {
    expect(() => keepProject('folder-chromium', 'nope')).toThrow();
  });
  it('names its sets', () => {
    expect(Object.keys(SETS)).toEqual(['day', 'release']);
  });
  it('the release set: folder Chrome, Firefox, laptop, Edge and the three folder tablet and phone sizes; web Chrome, Firefox, tablet and phone, all sideways', () => {
    expect(pick('release')).toEqual([
      'folder-firefox', 'folder-laptop', 'folder-chrome', 'folder-edge',
      'folder-tablet-landscape', 'folder-tablet-wide-landscape', 'folder-phone-landscape',
      'web-firefox', 'web-chrome', 'web-tablet-landscape', 'web-phone-landscape',
    ]);
  });
  it('the release set narrows each project to what it is there for', () => {
    expect(narrow('folder-chrome', 'release', RESPONSIVE)).toEqual({});
    expect(narrow('folder-firefox', 'release', RESPONSIVE)).toEqual({});
    expect(narrow('folder-tablet-landscape', 'release', RESPONSIVE)).toEqual({});
    expect(narrow('folder-laptop', 'release', RESPONSIVE).testMatch).toBe(RESPONSIVE);
    expect(narrow('folder-edge', 'release', RESPONSIVE).testMatch.test('smoke.spec.js')).toBe(true);
    expect(narrow('folder-edge', 'release', RESPONSIVE).testMatch.test('saving.spec.js')).toBe(false);
    // The page check (QAL-001) runs in the installed Edge as in the installed Chrome.
    expect(narrow('folder-edge', 'release', RESPONSIVE).testMatch.test('clean-console-responsive.spec.js')).toBe(true);
    expect(narrow('folder-edge', 'release', RESPONSIVE).testMatch.test('clean-console-wide-responsive.spec.js')).toBe(true);
    for (const w of ['web-chrome', 'web-firefox', 'web-tablet-landscape', 'web-phone-landscape']) {
      const n = narrow(w, 'release', RESPONSIVE);
      expect(n.grep.test('a test @platform')).toBe(true);
      expect(n.grep.test('a test @paced')).toBe(false);
    }
    expect(narrow('web-chrome', 'release', RESPONSIVE).testMatch).toBe(undefined);
    // The touch sizes on the web: their responsive files and the two files
    // that prove the platform as such (the worker, storage and files).
    const touch = narrow('web-phone-landscape', 'release', RESPONSIVE).testMatch;
    expect(touch.some((re) => re.test('tablet.spec.js'))).toBe(true);
    expect(touch.some((re) => re.test('web-app.spec.js'))).toBe(true);
    expect(touch.some((re) => re.test('platform-proof.spec.js'))).toBe(true);
    expect(touch.some((re) => re.test('export.spec.js'))).toBe(false);
    // Any other set, or none, narrows nothing.
    expect(narrow('web-chrome', 'day', RESPONSIVE)).toEqual({});
    expect(narrow('folder-laptop', undefined, RESPONSIVE)).toEqual({});
  });
  it('the tags: @paced, @platform, and both', () => {
    expect(PACED.tag).toBe('@paced');
    expect(PLATFORM.tag).toBe('@platform');
    expect(PACED_PLATFORM.tag).toEqual(['@paced', '@platform']);
  });
  it('some browser tests are tagged @platform', () => {
    const dir = path.join(__dirname, '..', '..', 'e2e');
    const tagged = fs.readdirSync(dir).filter((f) => /\bPLATFORM\b/.test(fs.readFileSync(path.join(dir, f), 'utf8')));
    for (const f of ['saving.spec.js', 'web-app.spec.js', 'platform-proof.spec.js', 'export.spec.js', 'import.spec.js', 'settings.spec.js', 'about.spec.js', 'start-choice.spec.js']) {
      expect(tagged).toContain(f);
    }
  });
});

describe('the matrix tool and the watch list', () => {
  const tool = fs.readFileSync(path.join(__dirname, '..', '..', 'helpers', 'run-e2e-matrix.js'), 'utf8');
  it('the parallel pass is 4 workers unless asked, and never more than 8; the paced pass one', () => {
    expect(/Math\.min\(8,/.test(tool)).toBe(true);
    expect(/: 4\) \|\| 4\)/.test(tool)).toBe(true);
    expect(tool.includes("'--workers=1'")).toBe(true);
  });
  it('the release check has its own command', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', '..', 'package.json'), 'utf8'));
    expect(pkg.scripts['test:e2e:release']).toBe('node tests/helpers/run-e2e-matrix.js --set=release');
    expect(pkg.scripts['test:e2e:watch']).toBe('node tests/helpers/e2e-watch.js');
  });
  it('every test on the watch list exists, once, in its file', () => {
    expect(WATCH.length >= 10).toBe(true);
    for (const w of WATCH) {
      const src = fs.readFileSync(path.join(__dirname, '..', '..', 'e2e', w.file), 'utf8');
      const quoted = [w.title, w.title.replace(/'/g, "\\'")];
      expect(quoted.some((q) => src.includes("test('" + q + "'"))).toBe(true);
    }
  });
});

describe('the page check (QAL-001) in the installed Chrome and Edge', () => {
  it('also looks at 1280 x 800 and 1920 x 1080, in the installed Chrome and Edge only', () => {
    expect(PAGE_CHECK.sizes).toEqual([{ width: 1280, height: 800 }, { width: 1920, height: 1080 }]);
    for (const n of ['folder-chrome', 'web-chrome', 'folder-edge', 'web-edge']) expect(PAGE_CHECK.projects.test(n)).toBe(true);
    for (const n of ['folder-chromium', 'folder-firefox', 'folder-brave', 'folder-laptop', 'folder-phone-landscape']) expect(PAGE_CHECK.projects.test(n)).toBe(false);
  });
});

