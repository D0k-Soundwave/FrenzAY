// SPDX-License-Identifier: GPL-3.0-or-later
// Loads the app's own script files into Node, the same way the browser runs
// them: as classic scripts in global scope, in the order the app lists them.
// Nothing is compiled or copied. This is the one loader: the development
// tools in this folder and the test harness (tests/helpers/harness.js) both
// use it. Style sheets in a group's list are skipped, and a file is run once.
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const ran = new Set();

// Runs one app file in global scope. Returns false when it was skipped
// (a style sheet, or already run). Throws if the file does not exist.
function runFile(rel) {
  rel = rel.replace(/\\/g, '/');
  if (/\.css$/i.test(rel)) return false;
  const file = path.join(ROOT, rel);
  if (ran.has(file)) return false;
  const src = fs.readFileSync(file, 'utf8');
  if (typeof global.window === 'undefined') global.window = global;
  if (typeof global.self === 'undefined') global.self = global;
  // Indirect eval: the script runs in global scope, like a <script> tag.
  (0, eval)(src + '\n//# sourceURL=' + rel);
  ran.add(file);
  return true;
}

// groups: names from App.files.onDemand to load as well as the start-up
// files, for example ['formats']. The song features' code (the features
// group) is always loaded: a tool may play any song.
function loadApp(groups) {
  runFile('src/identity.js');
  runFile('src/app.js');
  const files = global.App.files;
  for (const rel of files.start) {
    if (rel === 'src/start.js') continue;
    runFile(rel);
  }
  for (const group of ['features'].concat(groups || [])) {
    if (!files.onDemand[group]) throw new Error('no such group of files: ' + group);
    for (const rel of files.onDemand[group]) runFile(rel);
  }
  return global.App;
}

module.exports = { loadApp, runFile, ROOT };
