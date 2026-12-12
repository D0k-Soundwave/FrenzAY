// SPDX-License-Identifier: GPL-3.0-or-later
// Loads a development tool that may not be installed (the main tests run
// with nothing installed). Gives the tool, or null when it is not installed.
// A tool that is installed but will not load is a fault, and is thrown: a
// test must not skip itself over it.
'use strict';

function optionalTool(name, load = require) {
  try {
    return load(name);
  } catch (e) {
    const missing = e && e.code === 'MODULE_NOT_FOUND' && String(e.message).split('\n')[0].includes(`'${name}'`);
    if (missing) return null;
    throw e;
  }
}

module.exports = { optionalTool };
