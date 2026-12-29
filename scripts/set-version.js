// SPDX-License-Identifier: GPL-3.0-or-later
// The release tool's version stamp (roadmap M7.4). The version's one source is
// package.json's version. The identity file (src/identity.js) carries it,
// because the app runs with no build step and cannot read package.json, and
// the app reads it there as App.version. This rewrites the version and
// changes nothing else in the files:
//
//   node scripts/set-version.js 1.0.0   sets package.json's version, then
//                                       copies it into the lock file and the identity file
//   node scripts/set-version.js         copies package.json's version into them
//
// The release copy (scripts/build-portable.js) stamps its identity file from
// package.json too.
// tests/unit/tools/version.test.js fails when the three disagree.
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const FILES = ['package.json', 'package-lock.json', 'src/identity.js'];
// major.minor.patch, with an optional pre-release part (1.0.0-rc.1), as npm reads versions.
const VERSION_FORM = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(-[0-9A-Za-z-]+(\.[0-9A-Za-z-]+)*)?$/;

// The text of `file` with its version set to `version`.
function stamp(file, text, version) {
  if (!VERSION_FORM.test(version)) throw new Error('the version must be major.minor.patch, for example 1.0.0: ' + JSON.stringify(version));
  if (file === 'src/identity.js') {
    const re = /(\bversion:\s*')[^']*(')/;
    if (!re.test(text)) throw new Error('identity file: cannot find version');
    return text.replace(re, (m, a, b) => a + version + b);
  }
  // The package files: the top-level "version", and in the lock file the
  // root package's too. Only those lines change, so the layout stays as npm wrote it.
  let out = text.replace(/^(\s{2}"version":\s*")[^"]*(")/m, (m, a, b) => a + version + b);
  if (file === 'package-lock.json') {
    out = out.replace(/("packages":\s*\{\s*"":\s*\{[^{}]*?"version":\s*")[^"]*(")/, (m, a, b) => a + version + b);
  }
  return out;
}

// The version package.json's text holds.
function packageVersion(text) { return JSON.parse(text).version; }

// The texts of FILES ({ file: text }) with package.json's version copied into the others.
function fromPackage(texts) {
  const version = packageVersion(texts['package.json']);
  const out = {};
  FILES.forEach((f) => { out[f] = f === 'package.json' ? texts[f] : stamp(f, texts[f], version); });
  return out;
}

if (require.main === module) {
  const given = process.argv[2];
  try {
    const texts = {};
    FILES.forEach((f) => { texts[f] = fs.readFileSync(path.join(ROOT, f), 'utf8'); });
    if (given !== undefined) texts['package.json'] = stamp('package.json', texts['package.json'], given);
    const out = fromPackage(texts);
    FILES.forEach((f) => fs.writeFileSync(path.join(ROOT, f), out[f]));
    console.log('version ' + packageVersion(out['package.json']) + ': ' + FILES.join(', '));
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}

module.exports = { stamp, FILES, VERSION_FORM, fromPackage, packageVersion };
