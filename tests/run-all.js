// SPDX-License-Identifier: GPL-3.0-or-later
// Runs every *.test.js under tests/ (except the browser tests in tests/e2e),
// each as its own Node process, and adds up the results. No installs needed.
//
//   node tests/run-all.js                    run everything
//   node tests/run-all.js licence            run only files whose path contains "licence"
//   node tests/run-all.js --shard 2/4       run the 2nd of 4 parts of the files, shared by the run
//                                            times kept in tests/helpers/test-times.js so the parts
//                                            take about the same time; together they run every file once
//   node tests/run-all.js --write-times     after a whole run, keep each file's run time in
//                                            tests/helpers/test-times.js (for the sharing above)
//   node tests/run-all.js --allow-not-built  as the first, but succeed if the only
//                                            failures are "not built yet"
//
// Tests are written before the code they describe, so until a part of the
// app exists its tests fail with "not built yet". Run plainly, that counts as
// a failure: the work is not finished. With --allow-not-built (used by the
// automatic check on every push) only real failures count: a test of code
// that exists and gives the wrong answer.
// REUSE-IgnoreStart
// (lines below mention licence tags as text, not as this file's licence)
'use strict';

const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { assignParts } = require('./helpers/shard.js');
const KEPT_TIMES = path.join(__dirname, 'helpers', 'test-times.js');

const TESTS = __dirname;
const ROOT = path.resolve(TESTS, '..');
const SKIP_DIRS = new Set(['e2e', 'helpers', 'fixtures', 'node_modules']);

function find(dir, out) {
  for (const name of fs.readdirSync(dir).sort()) {
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) {
      if (!SKIP_DIRS.has(name)) find(p, out);
    } else if (name.endsWith('.test.js')) {
      out.push(p);
    }
  }
  return out;
}

const args = process.argv.slice(2);
const allowNotBuilt = args.includes('--allow-not-built');
const writeTimes = args.includes('--write-times');
const shardAt = args.indexOf('--shard');
const shardArg = shardAt >= 0 ? args[shardAt + 1] : null;
const shard = shardArg ? /^(\d+)\/(\d+)$/.exec(shardArg) : null;
if (shardAt >= 0 && (!shard || +shard[1] < 1 || +shard[1] > +shard[2])) {
  console.error('--shard needs k/n with 1 <= k <= n, for example --shard 2/4');
  process.exit(2);
}
const filters = args.filter((a, i) => !a.startsWith('--') && (shardAt < 0 || i !== shardAt + 1));
let files = find(TESTS, []).filter((f) => {
  const rel = path.relative(ROOT, f).split(path.sep).join('/');
  return filters.length === 0 || filters.some((x) => rel.includes(x));
});
if (shard) {
  const rel = (f) => path.relative(ROOT, f).split(path.sep).join('/');
  const times = fs.existsSync(KEPT_TIMES) ? require(KEPT_TIMES) : {};
  const byRel = new Map(files.map((f) => [rel(f), f]));
  files = assignParts(Array.from(byRel.keys()), times, +shard[2])[+shard[1] - 1].map((r) => byRel.get(r));
}

const total = { passed: 0, failed: 0, skipped: 0, todo: 0, notBuilt: 0 };
// failed: something real is wrong. notBuilt: the only failures are "not built yet".
const fileResult = { passed: [], failed: [], notBuilt: [], skipped: [] };
// Lines a test file prints starting "NOTE: " or "WARNING: ", repeated in the
// summary so they are seen on every run (the start-up size figure, NFR-002).
const notes = [];

const measured = {};
for (const file of files) {
  const rel = path.relative(ROOT, file).split(path.sep).join('/');
  console.log(`\n=== ${rel} ===`);
  const began = Date.now();
  const r = spawnSync(process.execPath, [file], { cwd: ROOT, encoding: 'utf8' });
  measured[rel] = Math.round((Date.now() - began) / 100) / 10;
  const out = r.stdout || '';
  const m = out.match(/^RESULT passed=(\d+) failed=(\d+) skipped=(\d+) todo=(\d+) notbuilt=(\d+)$/m);
  process.stdout.write(out.replace(/^RESULT .*\r?\n/m, ''));
  for (const n of out.matchAll(/^(?:NOTE|WARNING): .*$/gm)) notes.push(n[0].trimEnd());
  if (r.stderr) {
    const lines = r.stderr.trimEnd().split('\n');
    process.stdout.write(lines.slice(0, 12).join('\n') + (lines.length > 12 ? '\n      ...' : '') + '\n');
  }
  if (m) {
    const [passed, failed, skipped, todo, notBuilt] = m.slice(1).map(Number);
    total.passed += passed; total.failed += failed; total.skipped += skipped; total.todo += todo; total.notBuilt += notBuilt;
    if (failed > notBuilt || (r.status !== 0 && failed === 0)) fileResult.failed.push(rel);
    else if (failed > 0) fileResult.notBuilt.push(rel);
    else if (passed === 0) fileResult.skipped.push(rel);
    else fileResult.passed.push(rel);
  } else if (/^FAIL: not built yet: /m.test(out) && !/^FAIL: (?!not built yet: )/m.test(out)) {
    // The file could not start because the app file it tests does not exist yet.
    fileResult.notBuilt.push(rel);
  } else {
    // The file did not get as far as running its tests, for some other reason.
    fileResult.failed.push(rel);
  }
}

const realFailures = total.failed - total.notBuilt;
console.log('\n----------------------------------------');
console.log(`Test files: ${fileResult.failed.length} failed, ${fileResult.notBuilt.length} not built yet, ${fileResult.passed.length} passed, ${fileResult.skipped.length} skipped (${files.length})`);
console.log(`Tests:      ${realFailures} failed, ${total.notBuilt} not built yet, ${total.passed} passed, ${total.skipped} skipped, ${total.todo} todo`);
if (fileResult.failed.length) {
  console.log('\nFailed files:');
  for (const f of fileResult.failed) console.log('  ' + f);
}
if (fileResult.notBuilt.length) {
  console.log('\nNot built yet:');
  for (const f of fileResult.notBuilt) console.log('  ' + f);
}
if (notes.length) {
  console.log('\nNotes and warnings:');
  for (const n of notes) console.log('  ' + n);
}

if (writeTimes) {
  // Merge into the kept table: files run now are updated, others stay, and files
  // that no longer exist are dropped.
  const kept = fs.existsSync(KEPT_TIMES) ? { ...require(KEPT_TIMES) } : {};
  Object.assign(kept, measured);
  const present = new Set(find(TESTS, []).map((f) => path.relative(ROOT, f).split(path.sep).join('/')));
  const lines = Object.keys(kept).filter((k) => present.has(k)).sort().map((k) => `  '${k}': ${kept[k]},`);
  fs.writeFileSync(KEPT_TIMES, [
    '// SPDX-License-Identifier: GPL-3.0-or-later',
    '// Seconds each unit test file takes, kept so the parallel parts of the check share',
    '// the files by time (tests/helpers/shard.js). Written from a CI run\'s log by',
    '// `node scripts/test-times-from-ci.js <log>` (the times that count against the',
    '// parts\' limit), or by `node tests/run-all.js --write-times` after a whole run on',
    '// this PC. An approximate guide: a stale figure only makes the parts a little',
    '// uneven, it never skips a file.',
    "'use strict';",
    'module.exports = {',
    ...lines,
    '};',
    '',
  ].join('\n'));
  console.log(`\nKept the run times of ${Object.keys(measured).length} files in tests/helpers/test-times.js`);
}

const failed = fileResult.failed.length > 0 || (!allowNotBuilt && fileResult.notBuilt.length > 0);
if (allowNotBuilt && !failed && fileResult.notBuilt.length > 0) {
  console.log('\nNo real failures. "Not built yet" is allowed in this run.');
}
process.exit(failed ? 1 : 0);
// REUSE-IgnoreEnd
