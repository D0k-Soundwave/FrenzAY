// SPDX-License-Identifier: GPL-3.0-or-later
// A test tool, not part of the app. `node tests/helpers/run-e2e-set.js day
// [playwright arguments]` runs Playwright for a named set of projects (the
// same on every shell; no environment syntax to differ). Workers default to
// 4 and are never more.
'use strict';
const { spawnSync } = require('node:child_process');
const path = require('node:path');

const [set, ...rest] = process.argv.slice(2);
const args = ['playwright', 'test', ...rest];
if (!rest.some((a) => a.startsWith('--workers'))) args.push('--workers=4');
const bin = path.join(__dirname, '..', '..', 'node_modules', '.bin', process.platform === 'win32' ? 'playwright.cmd' : 'playwright');
const r = spawnSync(bin, args.slice(1), { stdio: 'inherit', env: { ...process.env, E2E_SET: set }, shell: process.platform === 'win32' });
process.exit(r.status === null ? 1 : r.status);
