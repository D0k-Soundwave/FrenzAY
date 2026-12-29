// SPDX-License-Identifier: GPL-3.0-or-later
// The release zip tool (release checklist 5.3, roadmap M7.4). Makes a copy of
// the app folder as one zip: index.html, src/, vendor/, shells/web/,
// LICENSE.md, LICENSES/, THIRD_PARTY_NOTICES.md and README.md. Nothing is
// compiled; the files go in as they are. Unpacked into a new folder, the zip
// opens by double-clicking index.html. The identity file goes in with
// package.json's version, the version's one source (set-version.js).
//
//   npm run build:portable            writes release/<package>-<version>.zip
//
// The zip is the same bytes every time (fixed dates, sorted names), so two
// builds of one commit can be compared. The name comes from the identity file.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { stamp, packageVersion } = require('./set-version.js');

const FILES = ['index.html', 'LICENSE.md', 'THIRD_PARTY_NOTICES.md', 'README.md'];
const FOLDERS = ['src', 'vendor', 'shells/web', 'LICENSES'];
// Never in the zip, wherever they turn up under a listed folder.
const SKIP = new Set(['node_modules', '.git', 'capture-out', 'test-results', 'playwright-report']);
const SKIP_EXT = /\.log$/;

// The standard CRC-32 (zip, PNG).
const TABLE = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = TABLE[(c ^ buf[i]) & 255] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

function walk(root, rel, out) {
  for (const name of fs.readdirSync(path.join(root, rel))) {
    if (SKIP.has(name) || SKIP_EXT.test(name)) continue;
    const r = rel + '/' + name;
    if (fs.statSync(path.join(root, r)).isDirectory()) walk(root, r, out);
    else out.push(r);
  }
}

// The files to pack, as names with forward slashes, sorted. Throws when a
// piece of the list is missing, so a broken folder never makes a quiet zip.
function listFiles(root) {
  const out = [];
  for (const f of FILES) {
    if (!fs.existsSync(path.join(root, f))) throw new Error('missing file for the zip: ' + f);
    out.push(f);
  }
  for (const d of FOLDERS) {
    if (!fs.existsSync(path.join(root, d))) throw new Error('missing folder for the zip: ' + d);
    walk(root, d, out);
  }
  return out.sort();
}

// A zip of `names` read from `root`. Deflated, dates fixed at 1 January 1980.
function buildZip(root, names) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const name of names) {
    let data = fs.readFileSync(path.join(root, name));
    if (name === 'src/identity.js') data = Buffer.from(stamp(name, data.toString('utf8'), versionOf(root)), 'utf8');
    const packed = zlib.deflateRawSync(data, { level: 9 });
    const useDeflate = packed.length < data.length;
    const body = useDeflate ? packed : data;
    const method = useDeflate ? 8 : 0;
    const nameBuf = Buffer.from(name, 'utf8');
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // names are UTF-8
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(0, 10); // time 00:00:00
    local.writeUInt16LE(0x0021, 12); // date 1980-01-01
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0x0021, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(body.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, nameBuf, body);
    centrals.push(central, nameBuf);
    offset += 30 + nameBuf.length + body.length;
  }
  const dir = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(names.length, 8);
  end.writeUInt16LE(names.length, 10);
  end.writeUInt32LE(dir.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, dir, end]);
}

// package.json's version, the one source.
function versionOf(root) { return packageVersion(fs.readFileSync(path.join(root, 'package.json'), 'utf8')); }

// <package name>-<version>.zip: the name from the identity file, the version from package.json.
function zipName(root) {
  const src = fs.readFileSync(path.join(root, 'src', 'identity.js'), 'utf8');
  const sandbox = {};
  new Function('window', src)(sandbox);
  const id = sandbox.App.identity;
  return id.packageName + '-' + versionOf(root) + '.zip';
}

function main() {
  const root = path.resolve(__dirname, '..');
  const names = listFiles(root);
  const zip = buildZip(root, names);
  const outDir = path.join(root, 'release');
  fs.mkdirSync(outDir, { recursive: true });
  const file = path.join(outDir, zipName(root));
  fs.writeFileSync(file, zip);
  console.log(names.length + ' files, ' + zip.length + ' bytes: ' + path.relative(root, file));
}

module.exports = { listFiles, buildZip, zipName, crc32 };
if (require.main === module) main();
