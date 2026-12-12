// SPDX-License-Identifier: GPL-3.0-or-later
// A test tool, not part of the app. `node tests/helpers/run-e2e-matrix.js
// [--set=NAME] [playwright arguments]` (or `npm run test:e2e:matrix`, and
// `npm run test:e2e:release` for the release set) runs the browser tests in
// two passes: first every test not tagged @paced, then the @paced tests
// (e2e-sets.js, PACED) with one worker, so what they time is not the load of
// the parallel pass. Both passes always run, each with its own output folder
// under test-results; the exit status fails if either does.
// Workers: 4 unless asked; `--workers=8` is allowed when the run is
// unattended (docs/11), never more than 8; the release set's web projects
// run with at most 6. The paced pass is always one.
// --set=NAME (or E2E_SET) names a set of projects for both passes.
'use strict';
const { spawnSync } = require('node:child_process');
const path = require('node:path');

const args = process.argv.slice(2);
const setArg = args.find((a) => a.startsWith('--set='));
const rest = args.filter((a) => !a.startsWith('--workers') && !a.startsWith('--set='));
const asked = args.find((a) => a.startsWith('--workers='));
const workers = Math.min(8, Number(asked ? asked.split('=')[1] : 4) || 4);
const env = { ...process.env, ...(setArg ? { E2E_SET: setArg.split('=')[1] } : {}) };
const bin = path.join(__dirname, '..', '..', 'node_modules', '.bin', process.platform === 'win32' ? 'playwright.cmd' : 'playwright');

function pass(name, passArgs) {
  console.log(`\n== ${name} pass${env.E2E_SET ? ` (set ${env.E2E_SET})` : ''}: playwright test ${passArgs.join(' ')}`);
  const started = Date.now();
  const r = spawnSync(bin, ['test', ...passArgs], { stdio: 'inherit', env, shell: process.platform === 'win32' });
  console.log(`== ${name} pass took ${((Date.now() - started) / 60000).toFixed(1)} minutes`);
  return r.status === null ? 1 : r.status;
}

// Each pass keeps what its failures left in a folder of its own: the
// second pass would otherwise clear the first's.
const own = rest.some((a) => a.startsWith('--output')) ? () => [] : (name) => [`--output=${path.join('test-results', name)}`];
// The release set's web projects run their parallel pass with at most 6 workers, the folder
// projects with the workers asked: eight Firefox browsers at once from a web address made real
// but slow work (a module import, the platform's first reading, the page's own files) outlast
// its waits three runs in a row (D0k's ruling of 6 December 2026; docs/11).
const WEB_WORKERS = 6;
const split = env.E2E_SET === 'release' && workers > WEB_WORKERS && !rest.some((a) => a.startsWith('--project'));
let parallel;
if (split) {
  const folder = pass('parallel (folder)', ['--grep-invert', '@paced', '--project=folder-*', `--workers=${workers}`, ...own('parallel-folder'), ...rest]);
  const web = pass('parallel (web)', ['--grep-invert', '@paced', '--project=web-*', `--workers=${WEB_WORKERS}`, ...own('parallel-web'), ...rest]);
  parallel = folder || web;
} else {
  parallel = pass('parallel', ['--grep-invert', '@paced', `--workers=${workers}`, ...own('parallel'), ...rest]);
}
const serial = pass('paced', ['--grep', '@paced', '--workers=1', ...own('paced'), ...rest]);
console.log(`\n== parallel pass ${parallel ? 'FAILED' : 'passed'}; paced pass ${serial ? 'FAILED' : 'passed'}`);
process.exit(parallel || serial ? 1 : 0);
