// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: LIC-002. Runs the same SPDX check as `npm run lint`.
'use strict';
const { describe, it, expect } = require('../helpers/harness.js');
const { spawnSync } = require('node:child_process');

describe('SPDX headers', () => {
  it('every source file has an allowed SPDX header; players are 0BSD', () => {
    const r = spawnSync(process.execPath, ['scripts/check-spdx.js'], { encoding: 'utf8' });
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
  });
});
