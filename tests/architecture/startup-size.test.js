// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NFR-002, NFR-008. The start-up size: the scripts, style sheets and
// fonts loaded before the first screen can be used, as they are on disk
// (not compressed).
//
// A guideline, not a limit (D0k, 21 November 2026; figures raised 1
// December 2026): plan for 2,000,000 bytes or less; 4,000,000 is the
// guideline ceiling. This test never fails on size. It prints the figure
// with both numbers on every run, warns above 2,000,000 and warns more
// strongly above 4,000,000. The test runner repeats
// each warning in its summary at the end of the run.
//
// What is counted is found from index.html itself, the way a browser finds
// it: every script it names, every style sheet it links, and every file
// those style sheets name (the fonts). All fonts are counted, though a
// browser fetches a font only when text on the page needs it, so the
// figure is the most the page can load, not the least.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const { readFileSync, statSync, existsSync } = require('node:fs');
const path = require('node:path');
const { PLAN, CEILING, FIRST_OPEN_GROUPS, judge } = require('../helpers/startup-size.js');

const page = readFileSync('index.html', 'utf8');
const scripts = Array.from(page.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g), (m) => m[1]);
const sheets = Array.from(page.matchAll(/<link\b[^>]*>/g), (m) => m[0])
  .filter((tag) => /\brel="stylesheet"/.test(tag))
  .map((tag) => /\bhref="([^"]+)"/.exec(tag)[1]);

// Files a style sheet names with url(...), and style sheets it brings in
// with @import, followed all the way down. Paths are relative to the sheet.
function namedBy(sheet, seen) {
  const found = [];
  const text = readFileSync(sheet, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const from = path.posix.dirname(sheet);
  const resolve = (ref) => path.posix.normalize(path.posix.join(from, ref.split(/[?#]/)[0]));
  const imports = /@import\s+(?:url\()?\s*['"]?([^'")\s;]+)[^;]*;/g;
  for (const m of text.matchAll(imports)) {
    const inner = resolve(m[1]);
    if (!seen.has(inner)) { seen.add(inner); found.push({ file: inner, kind: 'sheet' }, ...namedBy(inner, seen)); }
  }
  for (const m of text.replace(imports, '').matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)) {
    if (/^data:/.test(m[1])) continue;
    const file = resolve(m[1]);
    if (!seen.has(file)) { seen.add(file); found.push({ file, kind: /\.(woff2?|ttf|otf)$/i.test(file) ? 'font' : 'other' }); }
  }
  return found;
}

const seen = new Set();
const named = sheets.flatMap((sheet) => namedBy(sheet, seen));
const size = (files) => files.reduce((sum, f) => sum + statSync(f).size, 0);
const inner = (kind) => named.filter((n) => n.kind === kind).map((n) => n.file);
const parts = {
  scripts: size(scripts),
  sheets: size(sheets) + size(inner('sheet')),
  fonts: size(inner('font')),
  other: size(inner('other')),
};
// The groups the first open loads before it is ready (the write, start and
// fixes groups), counted once each, leaving out any file the page already
// loads. Counted by their lists, so the figure is what first open asks for.
const App = load('src/app.js');
const firstOpenFiles = Array.from(new Set(FIRST_OPEN_GROUPS.flatMap((g) => App.files.onDemand[g] || [])))
  .filter((f) => !scripts.includes(f) && !sheets.includes(f));
parts.firstOpen = size(firstOpenFiles);
const total = parts.scripts + parts.sheets + parts.fonts + parts.other;
const firstOpenTotal = total + parts.firstOpen;
const commas = (n) => n.toLocaleString('en-GB');

describe('start-up size (NFR-002)', () => {
  it('finds what the page loads: scripts, style sheets and fonts, all present', () => {
    expect(scripts.length).toBeGreaterThan(0);
    expect(sheets.length).toBeGreaterThan(0);
    expect(inner('font').length).toBeGreaterThan(0);
    const all = [...scripts, ...sheets, ...named.map((n) => n.file)];
    expect(all.filter((f) => !existsSync(f))).toEqual([]);
  });

  it('everything the page loads is in its own folder: nothing from a web address', () => {
    const all = [...scripts, ...sheets, ...named.map((n) => n.file)];
    expect(all.filter((f) => /^[a-z]+:|^\/\//i.test(f))).toEqual([]);
    // No script or style written into the page itself, which would not be counted.
    expect(/<script\b(?![^>]*\bsrc=)[^>]*>/.test(page)).toBe(false);
    expect(/<style\b/.test(page)).toBe(false);
  });

  it('the two numbers are the guideline: plan for 2,000,000, ceiling 4,000,000', () => {
    expect(PLAN).toBe(2000000);
    expect(CEILING).toBe(4000000);
  });

  it('every figure gives the figure and both numbers, and none is a failure', () => {
    for (const n of [0, 568705, PLAN, PLAN + 1, CEILING, CEILING + 1, 10 * CEILING]) {
      const j = judge(n);
      expect(j.line).toContain(commas(n) + ' bytes');
      expect(j.line).toContain(commas(PLAN));
      expect(j.line).toContain(commas(CEILING));
      expect(['within', 'over-plan', 'over-ceiling']).toContain(j.level);
    }
  });

  it('no warning up to 2,000,000; a warning above it; a stronger one above 4,000,000', () => {
    expect(judge(PLAN).level).toBe('within');
    expect(judge(PLAN).warning).toBe(null);
    expect(judge(PLAN + 1).level).toBe('over-plan');
    expect(judge(PLAN + 1).warning).toMatch(/^WARNING: /);
    expect(judge(CEILING).level).toBe('over-plan');
    expect(judge(CEILING + 1).level).toBe('over-ceiling');
    expect(judge(CEILING + 1).warning).toMatch(/^WARNING: /);
    // The stronger warning says it is above the ceiling, and is longer than the first.
    expect(judge(CEILING + 1).warning).toMatch(/ceiling/i);
    expect(judge(CEILING + 1).warning.length).toBeGreaterThan(judge(PLAN + 1).warning.length);
  });

  it('the groups first open loads are named, exist, and are counted on top of the page', () => {
    expect(FIRST_OPEN_GROUPS).toEqual(['write', 'start', 'fixes']);
    for (const g of FIRST_OPEN_GROUPS) expect(Array.isArray(App.files.onDemand[g]), g).toBe(true);
    expect(firstOpenFiles.length).toBeGreaterThan(0);
    expect(firstOpenFiles.filter((f) => !existsSync(f))).toEqual([]);
    expect(new Set(firstOpenFiles).size).toBe(firstOpenFiles.length);
    expect(parts.firstOpen).toBeGreaterThan(0);
    expect(firstOpenTotal).toBe(total + parts.firstOpen);
  });

  it('prints the figure (never fails on size)', () => {
    const j = judge(firstOpenTotal);
    expect(j.line).toMatch(/^start-up size: /);
    console.log(
      `NOTE: ${j.line}: scripts ${commas(parts.scripts)} in ${scripts.length} files, ` +
      `style sheets ${commas(parts.sheets)}, fonts ${commas(parts.fonts)} in ${inner('font').length} files` +
      (parts.other ? `, other files ${commas(parts.other)}` : '') +
      `, first-open groups ${commas(parts.firstOpen)} in ${firstOpenFiles.length} files`);
    if (j.warning) console.log(j.warning);
    expect(firstOpenTotal).toBeGreaterThan(0);
  });
});
