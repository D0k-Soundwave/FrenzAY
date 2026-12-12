// SPDX-License-Identifier: GPL-3.0-or-later
// A test tool, not part of the app. The port the browser tests' web server
// uses, worked out from the folder of the working copy, so two copies tested
// at the same time never share a server. TEST_PORT in the environment
// overrides it. folderMark names the folder; the server answers
// /__folder/<mark> only for its own folder, which the tests check before
// using a server already running on the port.
'use strict';
const path = require('node:path');

const FIRST = 4200;
const COUNT = 800;

// One folder however it is written: resolved, without a last slash, and in
// one case (Windows names a folder the same in either case; elsewhere two
// folders differing only in case would share a port, which TEST_PORT mends).
function clean(root) {
  return path.resolve(root).split(path.sep).join('/').replace(/\/+$/, '').toLowerCase();
}

// FNV-1a over the folder's name: small, fixed and the same on every run.
function hash(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

function folderMark(root) {
  return hash(clean(root)).toString(16).padStart(8, '0');
}

function portFor(root, env) {
  const set = (env || process.env).TEST_PORT;
  if (set !== undefined && set !== '') {
    const n = Number(set);
    if (!Number.isInteger(n) || n < 1024 || n > 65535) throw new Error('TEST_PORT must be a port from 1024 to 65535, not ' + set);
    return n;
  }
  return FIRST + (hash(clean(root)) % COUNT);
}

module.exports = { portFor, folderMark, FIRST, COUNT };
