// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: QAL-001. Every form field the app makes has an id or a name (the browser lists a field with
// neither as an issue). Fields are made with the shared helper ui.h, which names them (dom.js);
// a field made with doc.createElement must be named by hand in the same file.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { describe, it, expect } = require('../../helpers/harness.js');

const ROOT = path.join(__dirname, '..', '..', '..');
function files(dir, out) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) files(p, out);
    else if (e.name.endsWith('.js')) out.push(p);
  }
  return out;
}

describe('form fields are named', () => {
  it('a field made with createElement is named in the same file', () => {
    const bad = [];
    for (const f of files(path.join(ROOT, 'src'), [])) {
      const text = fs.readFileSync(f, 'utf8');
      if (!/createElement\(\s*['"](input|select|textarea)['"]/.test(text)) continue;
      if (!/setAttribute\(\s*'name'|\.name\s*=/.test(text)) bad.push(path.relative(ROOT, f).replace(/\\/g, '/'));
    }
    expect(bad).toEqual([]);
  });
});
