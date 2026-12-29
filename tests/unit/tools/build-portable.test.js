// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: LIC-002, NFR-004 (roadmap M7.4). The release zip tool
// (scripts/build-portable.js): the zip of release-checklist 5.3 holds the app
// folder and the licence files and nothing else, is the same bytes every time
// it is made, reads back with every file intact, and is named from the
// identity file.
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const zlib = require('node:zlib');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const identity = require('../../helpers/identity.js');
const T = require('../../../scripts/build-portable.js');

const ROOT = path.resolve(__dirname, '..', '..', '..');

// A reader written for the test: central directory first, then each entry.
function readZip(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= 0; i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('no end record');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const out = new Map();
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('bad central entry');
    const method = buf.readUInt16LE(p + 10);
    const crc = buf.readUInt32LE(p + 16);
    const csize = buf.readUInt32LE(p + 20);
    const usize = buf.readUInt32LE(p + 24);
    const nlen = buf.readUInt16LE(p + 28);
    const xlen = buf.readUInt16LE(p + 30);
    const clen = buf.readUInt16LE(p + 32);
    const off = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nlen);
    const lnlen = buf.readUInt16LE(off + 26);
    const lxlen = buf.readUInt16LE(off + 28);
    const start = off + 30 + lnlen + lxlen;
    const raw = buf.subarray(start, start + csize);
    const data = method === 8 ? zlib.inflateRawSync(raw) : raw;
    out.set(name, { data, crc, usize, method });
    p += 46 + nlen + xlen + clen;
  }
  return out;
}

describe('release zip tool', () => {
  const files = T.listFiles(ROOT);
  const zip = T.buildZip(ROOT, files);
  const entries = readZip(zip);

  it('holds the app folder and the licence files from release-checklist 5.3', () => {
    for (const must of ['index.html', 'LICENSE.md', 'THIRD_PARTY_NOTICES.md', 'README.md',
      'LICENSES/GPL-3.0-or-later.txt', 'src/app.js', 'src/identity.js', 'vendor/vexflow/vexflow-bravura.js',
      'shells/web/icon-16.png', 'shells/web/icon-32.png', 'shells/web/icon-48.png', 'shells/web/icon-192.png']) {
      expect(entries.has(must)).toBe(true);
    }
  });

  it('holds nothing from development: tests, docs, scripts, tools, packages, outputs', () => {
    const bad = [...entries.keys()].filter((n) =>
      !/^(index\.html|LICENSE\.md|THIRD_PARTY_NOTICES\.md|README\.md)$/.test(n) &&
      !/^(src|vendor|shells\/web|LICENSES)\//.test(n));
    expect(bad).toEqual([]);
    const junk = [...entries.keys()].filter((n) => /(^|\/)(node_modules|\.git|capture-out|test-results)(\/|$)|\.log$/.test(n));
    expect(junk).toEqual([]);
  });

  it('every file reads back with its own bytes and a matching checksum', () => {
    expect(entries.size).toBe(files.length);
    for (const f of files) {
      const e = entries.get(f);
      const disk = fs.readFileSync(path.join(ROOT, f));
      expect(Buffer.compare(e.data, disk)).toBe(0);
      expect(e.usize).toBe(disk.length);
      expect(e.crc).toBe(T.crc32(disk));
    }
  });

  it('names use forward slashes, no leading slash, no duplicates, in sorted order', () => {
    const names = files;
    expect(names.some((n) => n.includes(String.fromCharCode(92)) || n.startsWith('/'))).toBe(false);
    expect(new Set(names).size).toBe(names.length);
    expect(names.slice().sort()).toEqual(names);
  });

  it('is the same bytes every time (fixed dates, fixed order)', () => {
    expect(Buffer.compare(zip, T.buildZip(ROOT, T.listFiles(ROOT)))).toBe(0);
  });

  it('the checksum routine gives the standard answer', () => {
    expect(T.crc32(Buffer.from('123456789'))).toBe(0xcbf43926);
    expect(T.crc32(Buffer.alloc(0))).toBe(0);
  });

  it('the zip is named from the identity file and the version', () => {
    expect(T.zipName(ROOT)).toBe(identity.packageName + '-' + identity.version + '.zip');
  });

  // The version's one source is package.json's; the release copy's identity file is stamped from it.
  it('the release copy\'s identity file carries package.json\'s version, whatever the working copy says', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    expect(entries.get('src/identity.js').data.toString('utf8')).toContain("version: '" + pkg.version + "'");
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zip-version-'));
    try {
      fs.mkdirSync(path.join(dir, 'src'));
      fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'x', version: '4.5.6' }, null, 2) + '\n');
      fs.writeFileSync(path.join(dir, 'src', 'identity.js'), fs.readFileSync(path.join(ROOT, 'src', 'identity.js'), 'utf8'));
      const z = readZip(T.buildZip(dir, ['src/identity.js']));
      expect(z.get('src/identity.js').data.toString('utf8')).toContain("version: '4.5.6'");
      expect(T.zipName(dir)).toBe(identity.packageName + '-4.5.6.zip');
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  });

  it('a small folder round trips, empty and large files included', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'portable-'));
    try {
      fs.writeFileSync(path.join(dir, 'index.html'), '');
      fs.writeFileSync(path.join(dir, 'big.bin'), Buffer.alloc(300000, 7));
      const z = readZip(T.buildZip(dir, ['big.bin', 'index.html']));
      expect(z.get('index.html').usize).toBe(0);
      expect(z.get('big.bin').data.length).toBe(300000);
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  });

  it('refuses to build when a listed file is missing', () => {
    let msg = '';
    try { T.listFiles(path.join(os.tmpdir(), 'no-such-folder-here')); } catch (e) { msg = e.message; }
    expect(msg.length > 0).toBe(true);
  });
});
