// SPDX-License-Identifier: GPL-3.0-or-later
// Writes the LHA test archives into tests/fixtures/lha/. They are made by
// the app's packer and the test helper's headers, the same way every time; run this only if the list in
// tests/helpers/lha-cases.js changes, and then check the new files with an
// independent program before keeping them (see the README in that folder).
//
//   node scripts/make-lha-fixtures.js
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { makeLha } = require('../tests/helpers/lha-pack.js');
const { data, FIXTURES } = require('../tests/helpers/lha-cases.js');

const OUT = path.join(__dirname, '..', 'tests', 'fixtures', 'lha');
const all = data();
for (const [file, f] of Object.entries(FIXTURES)) {
  const bytes = makeLha(f.name, all[f.data], f.options);
  fs.writeFileSync(path.join(OUT, file), bytes);
  console.log(`${file}: ${all[f.data].length} bytes packed into ${bytes.length}`);
}
