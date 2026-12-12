// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: PLT-019, NFR-006, LIC-002. The fonts that come with the app: every
// file is the one recorded, has its licence beside it, and is named in the
// notices; the style sheet loads them from the app's folder and nowhere else.
'use strict';
const { describe, it, expect } = require('../helpers/harness.js');
const { readFileSync, readdirSync, existsSync, statSync } = require('node:fs');
const { createHash } = require('node:crypto');

const DIR = 'vendor/fonts';
const readme = readFileSync(DIR + '/README.md', 'utf8');
const recorded = Array.from(readme.matchAll(/\| `([a-z-]+\/[a-z0-9-]+\.woff2)` \| ([0-9,]+) \| `([0-9a-f]{64})` \|/g),
  (m) => ({ file: m[1], bytes: Number(m[2].replace(/,/g, '')), sha: m[3] }));
const folders = readdirSync(DIR).filter((n) => statSync(DIR + '/' + n).isDirectory());
const onDisk = folders.flatMap((f) => readdirSync(DIR + '/' + f).filter((n) => n.endsWith('.woff2')).map((n) => f + '/' + n));

describe('the fonts that come with the app', () => {
  it('every font file is recorded, and is byte for byte the file recorded', () => {
    expect(recorded.map((r) => r.file).sort()).toEqual(onDisk.slice().sort());
    expect(recorded.length).toBe(8);
    for (const r of recorded) {
      const bytes = readFileSync(DIR + '/' + r.file);
      expect(bytes.length, r.file).toBe(r.bytes);
      expect(createHash('sha256').update(bytes).digest('hex'), r.file).toBe(r.sha);
      expect(bytes.subarray(0, 4).toString('latin1'), r.file).toBe('wOF2');
    }
  });

  it('the total the documents give is the total on disk', () => {
    const total = recorded.reduce((sum, r) => sum + r.bytes, 0);
    expect(total).toBe(165896);
    expect(readme).toContain('Total: 165,896 bytes in eight files');
    expect(readFileSync('docs/02-architecture.md', 'utf8')).toContain('eight files, 165,896 bytes');
  });

  it('each font has the SIL Open Font License beside it, with no reserved name', () => {
    expect(folders.sort()).toEqual(['inter', 'jetbrains-mono', 'space-grotesk']);
    for (const f of folders) {
      const text = readFileSync(`${DIR}/${f}/OFL.txt`, 'utf8');
      expect(text, f).toContain('SIL OPEN FONT LICENSE Version 1.1');
      expect(text.split('\n')[0], f).toMatch(/^Copyright .* Project Authors \(https:\/\/github\.com\//);
      expect(/with Reserved Font Name/i.test(text), f).toBe(false);
    }
  });

  it('each is named in the notices with its licence', () => {
    const notices = readFileSync('THIRD_PARTY_NOTICES.md', 'utf8');
    for (const name of ['Inter font', 'JetBrains Mono font', 'Space Grotesk font']) {
      const row = notices.split('\n').find((l) => l.startsWith('| ' + name));
      expect(row, name).toContain('SIL OFL 1.1');
      expect(row, name).toContain('In use');
    }
  });

  it('the style sheet loads exactly these files, from the app folder only', () => {
    const css = readFileSync('src/ui/fonts.css', 'utf8');
    const urls = Array.from(css.matchAll(/url\('([^']+)'\)/g), (m) => m[1]);
    expect(urls.map((u) => u.replace('../../vendor/fonts/', '')).sort()).toEqual(onDisk.slice().sort());
    for (const u of urls) {
      expect(u.startsWith('../../vendor/fonts/'), u).toBe(true);
      expect(existsSync('src/ui/' + u), u).toBe(true);
    }
    expect(/https?:|\/\//.test(css.replace(/\/\*[\s\S]*?\*\//g, ''))).toBe(false);
    expect(readFileSync('index.html', 'utf8')).toContain('<link rel="stylesheet" href="src/ui/fonts.css">');
  });
});
