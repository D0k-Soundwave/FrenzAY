// SPDX-License-Identifier: GPL-3.0-or-later
// Keeps each unit test file's run time as GitHub's runners took it, so the
// parallel parts of the check (tests/helpers/shard.js) are shared by the times
// that count against the parts' limit. A dev tool: nothing here is shipped.
//
//   gh run view <run id> --log > run.log
//   node scripts/test-times-from-ci.js run.log [another-run.log ...]
//
// Each file's time is the gap between its "=== file ===" line and the next
// marker of the same part, read from the log's time stamps; given several
// runs' logs, the mean of those that hold it (runners differ in speed, so
// one run's figures make the parts uneven). Files no log holds keep their
// kept time; files that no longer exist are dropped.
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const KEPT_TIMES = path.join(ROOT, 'tests', 'helpers', 'test-times.js');
const logs = process.argv.slice(2);
if (logs.length === 0) {
  console.error('usage: node scripts/test-times-from-ci.js <log of gh run view --log> [another log ...]');
  process.exit(1);
}

// Each file's seconds in each log that holds it.
const seen = {};
for (const log of logs) {
  const byPart = new Map();
  for (const line of fs.readFileSync(log, 'utf8').split('\n')) {
    const m = /^(test \(part \d+ of \d+\))\t[^\t]*\t(\S+) (.*)$/.exec(line.replace(/\r$/, ''));
    if (!m) continue;
    if (!byPart.has(m[1])) byPart.set(m[1], []);
    byPart.get(m[1]).push({ t: Date.parse(m[2]), text: m[3] });
  }
  for (const lines of byPart.values()) {
    let file = null;
    let began = 0;
    for (const { t, text } of lines) {
      const start = /^=== (tests\/\S+) ===/.exec(text);
      if ((start || /^-{20,}/.test(text)) && file) {
        (seen[file] = seen[file] || []).push((t - began) / 1000);
        file = null;
      }
      if (start) { file = start[1]; began = t; }
    }
  }
}
const measured = {};
for (const [file, list] of Object.entries(seen)) {
  measured[file] = Math.round((list.reduce((a, b) => a + b, 0) / list.length) * 10) / 10;
}
if (Object.keys(measured).length === 0) {
  console.error('No unit test file found in that log.');
  process.exit(1);
}

function find(dir, out) {
  for (const name of fs.readdirSync(dir).sort()) {
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) {
      if (!['e2e', 'helpers', 'fixtures', 'node_modules'].includes(name)) find(p, out);
    } else if (name.endsWith('.test.js')) out.push(path.relative(ROOT, p).split(path.sep).join('/'));
  }
  return out;
}
const present = new Set(find(path.join(ROOT, 'tests'), []));
const kept = fs.existsSync(KEPT_TIMES) ? { ...require(KEPT_TIMES) } : {};
Object.assign(kept, measured);
// REUSE-IgnoreStart
// (the lines below write a licence tag as text, not as this file's licence)
const rows = Object.keys(kept).filter((k) => present.has(k)).sort().map((k) => `  '${k}': ${kept[k]},`);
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
  ...rows,
  '};',
  '',
].join('\n'));
// REUSE-IgnoreEnd
const missing = [...present].filter((f) => !(f in measured));
console.log(`Kept the CI times of ${Object.keys(measured).length} files in tests/helpers/test-times.js` +
  (missing.length ? `; ${missing.length} not in the log kept as they were: ${missing.join(', ')}` : ''));
