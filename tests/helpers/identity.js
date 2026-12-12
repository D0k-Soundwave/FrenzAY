// SPDX-License-Identifier: GPL-3.0-or-later
// Reads the identity file for tests and tools, so none of them holds the name.
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const src = fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'identity.js'), 'utf8');
const sandbox = {};
new Function('window', src)(sandbox);

module.exports = sandbox.App.identity;
