// SPDX-License-Identifier: GPL-3.0-or-later
// The version (roadmap M7.4). Its one source is package.json's version; the
// identity file carries it, stamped from there by the release tool
// (scripts/set-version.js) and in the release copy (build-portable.js), and
// App.version reads it from the identity file. Every place that names the
// version must agree.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { readFileSync, readdirSync, statSync } = require('node:fs');
const path = require('node:path');
const { stamp, FILES, VERSION_FORM, fromPackage } = require('../../../scripts/set-version.js');

const App = load('src/identity.js');
load('src/app.js');
const version = App.identity.version;
const read = (f) => readFileSync(f, 'utf8');

describe('the version', () => {
  it('is set in package.json, as major.minor.patch, and the identity file carries it', () => {
    const pkg = JSON.parse(read('package.json'));
    expect(VERSION_FORM.test(pkg.version), pkg.version).toBe(true);
    expect(version).toBe(pkg.version);
  });
  it('App.version reads it from there', () => {
    expect(App.version).toBe(version);
    expect(read('src/app.js')).toContain('App.version = App.identity.version');
  });
  it('every place that names it agrees: package.json and package-lock.json', () => {
    const pkg = JSON.parse(read('package.json'));
    const lock = JSON.parse(read('package-lock.json'));
    expect(pkg.version).toBe(version);
    expect(lock.version).toBe(version);
    expect(lock.packages[''].version).toBe(version);
  });
  it('no other app file names a version of its own', () => {
    const bad = [];
    const walk = (dir) => readdirSync(dir).forEach((name) => {
      const p = path.join(dir, name);
      if (statSync(p).isDirectory()) return walk(p);
      if (!/\.js$/.test(name)) return;
      const rel = p.split(path.sep).join('/');
      if (rel === 'src/identity.js') return;
      if (/App\.version\s*=(?!=)/.test(read(p)) && rel !== 'src/app.js') bad.push(rel);
      if (/\bversion:\s*'\d+\.\d+\.\d+'/.test(read(p))) bad.push(rel);
    });
    walk('src');
    expect(bad).toEqual([]);
  });
});

describe('the release tool stamps every place at once', () => {
  it('names the two package files, the source first, then the identity file', () => {
    expect(FILES).toEqual(['package.json', 'package-lock.json', 'src/identity.js']);
  });
  it('with no version given, copies package.json\'s version into the identity file and the lock file', () => {
    const texts = { 'package.json': stamp('package.json', read('package.json'), '7.8.9') };
    FILES.slice(1).forEach((f) => { texts[f] = read(f); });
    const out = fromPackage(texts);
    expect(out['src/identity.js']).toContain("version: '7.8.9'");
    expect(JSON.parse(out['package-lock.json']).version).toBe('7.8.9');
    expect(out['package.json']).toBe(texts['package.json']);
  });
  it('rewrites only the version, and the result agrees everywhere', () => {
    const out = {};
    FILES.forEach((f) => { out[f] = stamp(f, read(f), '1.2.3'); });
    expect(out['src/identity.js']).toContain("version: '1.2.3'");
    expect(out['src/identity.js'].replace("version: '1.2.3'", "version: '" + version + "'")).toBe(read('src/identity.js'));
    expect(JSON.parse(out['package.json']).version).toBe('1.2.3');
    const lock = JSON.parse(out['package-lock.json']);
    expect(lock.version).toBe('1.2.3');
    expect(lock.packages[''].version).toBe('1.2.3');
    // Nothing else in the package files moves.
    const pkg = JSON.parse(read('package.json'));
    expect(Object.assign(JSON.parse(out['package.json']), { version: pkg.version })).toEqual(pkg);
    const oldLock = JSON.parse(read('package-lock.json'));
    lock.version = oldLock.version;
    lock.packages[''].version = oldLock.packages[''].version;
    expect(lock).toEqual(oldLock);
  });
  it('refuses a version that is not major.minor.patch', () => {
    for (const bad of ['1.2', 'v1.2.3', '1.2.3.4', '', '01.2.3', '1.2.x']) {
      expect(() => stamp('package.json', read('package.json'), bad), bad).toThrow();
    }
    expect(() => stamp('package.json', read('package.json'), '1.0.0-rc.1')).not.toThrow();
  });
});
