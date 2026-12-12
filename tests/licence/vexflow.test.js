// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: PLT-019, NFR-006, NFR-008, LIC-002; roadmap M4.9. The notation
// drawing's third-party file: the one recorded, byte for byte; a classic
// script, never a module; its music font built in, so it draws from a
// folder with no network; its licences beside it and in the notices; loaded
// only with the notation group, never at start-up.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const { readFileSync, readdirSync } = require('node:fs');
const { createHash } = require('node:crypto');

const DIR = 'vendor/vexflow';
const readme = readFileSync(DIR + '/README.md', 'utf8');
const recorded = Array.from(readme.matchAll(/\| `([a-z-]+\.js)` \| ([0-9,]+) \| `([0-9a-f]{64})` \|/g),
  (m) => ({ file: m[1], bytes: Number(m[2].replace(/,/g, '')), sha: m[3] }));

describe('the notation drawing library (VexFlow)', () => {
  it('one script, recorded, and byte for byte the file recorded', () => {
    const scripts = readdirSync(DIR).filter((n) => n.endsWith('.js'));
    expect(scripts).toEqual(['vexflow-bravura.js']);
    expect(recorded.map((r) => r.file)).toEqual(scripts);
    for (const r of recorded) {
      const bytes = readFileSync(DIR + '/' + r.file);
      expect(bytes.length, r.file).toBe(r.bytes);
      expect(createHash('sha256').update(bytes).digest('hex'), r.file).toBe(r.sha);
    }
  });

  it('is the 5.11.0 classic-script build, setting window.VexFlow, not a module', () => {
    const text = readFileSync(DIR + '/vexflow-bravura.js', 'utf8');
    expect(text.slice(0, 200)).toContain('VexFlow 5.11.0');
    expect(text.slice(0, 600)).toContain('t.VexFlow=e()');
    expect(/^\s*(import|export)\s/m.test(text)).toBe(false);
    expect(readme).toContain('VexFlow 5.11.0');
  });

  it('carries the Bravura music font inside, as data, so nothing is fetched', () => {
    const text = readFileSync(DIR + '/vexflow-bravura.js', 'utf8');
    expect(text).toContain('.load("Bravura","data:font/woff2;charset=utf-8;base64,');
    // The fetching call is never made by the app.
    const ours = ['src/notation', 'src/ui'].flatMap((d) => readdirSync(d).filter((n) => n.endsWith('.js'))
      .map((n) => readFileSync(d + '/' + n, 'utf8'))).join('\n');
    expect(ours.includes('loadFonts')).toBe(false);
  });

  it('has its licences beside it, the fonts\' and the bundled helper\'s too, and is in the notices', () => {
    expect(readFileSync(DIR + '/LICENSE.txt', 'utf8')).toContain('The MIT License');
    expect(readFileSync(DIR + '/OFL-Bravura.txt', 'utf8')).toContain('SIL Open Font License, Version 1.1');
    expect(readFileSync(DIR + '/OFL-Academico.txt', 'utf8')).toContain('SIL Open Font License, Version 1.1');
    expect(readFileSync(DIR + '/ISC-structured-clone.md', 'utf8')).toContain('ISC License');
    const notices = readFileSync('THIRD_PARTY_NOTICES.md', 'utf8');
    expect(notices).toContain('`vendor/vexflow/`');
    expect(notices).toMatch(/\| VexFlow \|[^\n]*5\.11\.0[^\n]*\| In use \|/);
    expect(notices).toMatch(/\| Bravura and Academico fonts[^\n]*\| In use \|/);
  });

  it('loads only with the notation group, never at start-up', () => {
    const App = load('src/app.js');
    const file = 'vendor/vexflow/vexflow-bravura.js';
    expect(App.files.start.includes(file)).toBe(false);
    expect(App.files.shell.includes(file)).toBe(false);
    const groups = Object.keys(App.files.onDemand).filter((g) => App.files.onDemand[g].includes(file));
    expect(groups).toEqual(['notation']);
  });
});
