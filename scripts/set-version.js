// SPDX-License-Identifier: GPL-3.0-or-later
// The release tool's version stamp (roadmap M7.4). The version is set in one
// place, the identity file (src/identity.js), and the app reads it there as
// App.version. The development package files carry a copy because npm wants
// one. This rewrites all three at once, and changes nothing else in them:
//
//   node scripts/set-version.js 1.0.0
//
// tests/unit/tools/version.test.js fails when the three disagree.
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const FILES = ['src/identity.js', 'package.json', 'package-lock.json'];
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

if (require.main === module) {
  const version = process.argv[2];
  try {
    const out = FILES.map((f) => [f, stamp(f, fs.readFileSync(path.join(ROOT, f), 'utf8'), version)]);
    out.forEach(([f, text]) => fs.writeFileSync(path.join(ROOT, f), text));
    console.log('version ' + version + ': ' + FILES.join(', '));
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}

module.exports = { stamp, FILES, VERSION_FORM };
