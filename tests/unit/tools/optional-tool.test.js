// SPDX-License-Identifier: GPL-3.0-or-later
// A test that needs a development tool may skip when the tool is not
// installed, and only then: a tool that is there but will not load is a
// fault, and must stop the test file instead of quietly skipping it.
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const { optionalTool } = require('../../helpers/optional-tool.js');

function notFound(name) {
  const e = new Error(`Cannot find module '${name}'\nRequire stack:\n- somewhere`);
  e.code = 'MODULE_NOT_FOUND';
  return e;
}

describe('a development tool that may be missing', () => {
  it('is handed back when it loads', () => {
    const tool = { run: true };
    expect(optionalTool('some-tool', () => tool)).toBe(tool);
  });

  it('is null when it is not installed', () => {
    expect(optionalTool('some-tool', (name) => { throw notFound(name); })).toBe(null);
  });

  it('is an error when it is installed but a part of it is missing', () => {
    expect(() => optionalTool('some-tool', () => { throw notFound('a-part-of-it'); })).toThrow('a-part-of-it');
  });

  it('is an error when it is installed but fails to load', () => {
    expect(() => optionalTool('some-tool', () => { throw new Error('needs a newer Node'); })).toThrow('needs a newer Node');
  });

  it('is not taken for another tool whose name only starts the same', () => {
    expect(() => optionalTool('some', () => { throw notFound('some-tool'); })).toThrow('some-tool');
  });
});
