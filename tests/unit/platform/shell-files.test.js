// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: PLT-003, PLT-020, NFR-004, PLT-016. Nothing installs: the app is one
// folder, and the same files run at a web address. The page's own file list
// names what the page needs; the four tab icons are the 3D drawings, each a
// file of its own; no manifest, service worker or install code is left.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { readFileSync, existsSync, readdirSync, statSync } = require('node:fs');

load('src/identity.js');
const App = load('src/app.js');

describe('what the page needs (NFR-004)', () => {
  const page = readFileSync('index.html', 'utf8');
  const all = [...App.files.shell, ...App.files.start, ...Object.values(App.files.onDemand).flat()];

  it('every file in the lists exists', () => {
    expect(all.filter((f) => !existsSync(f))).toEqual([]);
  });

  it('lists every style sheet the page links', () => {
    const sheets = Array.from(page.matchAll(/<link\b[^>]*\brel="stylesheet"[^>]*\bhref="([^"]+)"/g), (m) => m[1]);
    expect(sheets.length).toBeGreaterThan(0);
    expect(sheets.filter((s) => !App.files.shell.includes(s))).toEqual([]);
  });

  it('lists every font the style sheets name, and the page', () => {
    const fonts = Array.from(readFileSync('src/ui/fonts.css', 'utf8').matchAll(/url\('\.\.\/\.\.\/([^']+)'\)/g), (m) => m[1]);
    expect(fonts.length).toBeGreaterThan(0);
    expect(fonts.filter((f) => !App.files.shell.includes(f))).toEqual([]);
    expect(App.files.shell).toContain('index.html');
  });

  it('lists nothing twice', () => {
    expect(App.files.shell.filter((f, i) => App.files.shell.indexOf(f) !== i)).toEqual([]);
  });
});

describe('the tab icons (UIX-042 icon, PLT-020)', () => {
  const SIZES = [16, 32, 48, 192];
  const page = readFileSync('index.html', 'utf8');

  it('the page links the 16, 32, 48 and 192 pixel PNGs with their sizes, and no other icon', () => {
    const links = Array.from(page.matchAll(/<link\b[^>]*\brel="icon"[^>]*>/g), (m) => m[0]);
    const got = links.map((l) => [/href="([^"]+)"/.exec(l)[1], /sizes="([^"]+)"/.exec(l)[1]]);
    expect(got).toEqual(SIZES.map((n) => ['shells/web/icon-' + n + '.png', n + 'x' + n]));
  });

  it('each file is a PNG of exactly its own size, and the file list names them', () => {
    for (const n of SIZES) {
      const buf = readFileSync('shells/web/icon-' + n + '.png');
      expect(buf.subarray(1, 4).toString('latin1')).toBe('PNG');
      expect([buf.readUInt32BE(16), buf.readUInt32BE(20)]).toEqual([n, n]);
      expect(App.files.shell).toContain('shells/web/icon-' + n + '.png');
    }
  });

  it('the shell folder holds those four files and nothing else', () => {
    expect(readdirSync('shells/web').sort()).toEqual(SIZES.map((n) => 'icon-' + n + '.png').sort());
  });
});

describe('nothing installs (PLT-003, PLT-020)', () => {
  it('no manifest, service worker or install module is left, and the page links no manifest', () => {
    for (const f of ['sw.js', 'src/platform/install.js', 'shells/web/manifest.webmanifest', 'shells/web/icon.svg', 'shells/web/icon-512.png', 'scripts/make-icons.js']) {
      expect(existsSync(f), f).toBe(false);
    }
    expect(/rel="manifest"/.test(readFileSync('index.html', 'utf8'))).toBe(false);
    expect(App.files.onDemand.install).toBe(undefined);
  });

  it('no source file registers a worker, links a manifest or reads a launch queue', () => {
    const bad = [];
    const walk = (dir) => readdirSync(dir).forEach((name) => {
      const p = dir + '/' + name;
      if (statSync(p).isDirectory()) return walk(p);
      if (/\.js$/.test(name) && /serviceWorker\.register|rel\s*=\s*'manifest'|launchQueue/.test(readFileSync(p, 'utf8'))) bad.push(p);
    });
    walk('src');
    expect(bad).toEqual([]);
  });
});
