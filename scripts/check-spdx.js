// SPDX-License-Identifier: GPL-3.0-or-later
// Fails if any source file lacks an SPDX header, or if a file under src/players/ is not 0BSD.
// Preset data in src/presets/ (not its index.js, which is code) may be CC0-1.0:
// it becomes part of users' songs (docs/09-licensing.md).
// REUSE-IgnoreStart
// (lines below mention licence tags as text, not as this file's licence)
'use strict';
const { readdirSync, readFileSync, statSync } = require('node:fs');
const { join, extname } = require('node:path');

const ROOTS = ['src', 'scripts', 'tests', 'shells'];
const EXTS = new Set(['.js', '.mjs', '.css', '.html', '.asm']);
const errors = [];

function walk(dir) {
  let entries;
  try { entries = readdirSync(dir); } catch { return; }
  for (const name of entries) {
    if (name === 'node_modules' || name === 'vendor' || name === 'bin' || name === 'fixtures') continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (EXTS.has(extname(p))) check(p);
  }
}

function check(file) {
  const head = readFileSync(file, 'utf8').split('\n').slice(0, 5).join('\n');
  const m = head.match(/SPDX-License-Identifier:\s*([^\s*]+)/);
  if (!m) return errors.push(`${file}: missing SPDX-License-Identifier`);
  const id = m[1];
  const isPlayer = file.replace(/\\/g, '/').startsWith('src/players/');
  if (isPlayer && id !== '0BSD') errors.push(`${file}: players must be 0BSD (found ${id})`);
  const rel = file.replace(/\\/g, '/');
  const isPresetData = rel.startsWith('src/presets/') && !rel.endsWith('/index.js');
  if (isPresetData && id === 'CC0-1.0') return;
  // The ported ZXTune decoders keep ZXTune's licence (THIRD_PARTY_NOTICES.md),
  // and only they may carry it.
  const isPort = rel.startsWith('src/formats/zxtune/');
  if (isPort && id !== 'LGPL-3.0-only') return errors.push(`${file}: the ported decoders must be LGPL-3.0-only (found ${id})`);
  if (isPort) return;
  if (!isPlayer && !['GPL-3.0-or-later', '0BSD', 'CC-BY-4.0', 'MIT'].includes(id)) {
    errors.push(`${file}: unexpected licence ${id}`);
  }
}

ROOTS.forEach(walk);
// The config files at the top level are source files too.
for (const name of readdirSync('.')) {
  if (EXTS.has(extname(name)) && statSync(name).isFile()) check(name);
}
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log('SPDX check passed');
// REUSE-IgnoreEnd
