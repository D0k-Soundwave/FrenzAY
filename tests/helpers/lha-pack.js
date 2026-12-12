// SPDX-License-Identifier: GPL-3.0-or-later
// Test helper: makes LHA archives in forms the app itself does not write, so
// that its reader can be tested: header levels 1 and 2, a stored folder name,
// and compressed data in unusual blocks. The compressing is done by the
// app's own packer (src/formats/lha.js); only the headers are made here.
//
// Because the packer shares an author with the reader, the two agreeing
// proves nothing alone: the archives are also unpacked by an independent
// program (see tests/fixtures/lha/README.md).
'use strict';
const { load } = require('./harness.js');

const { packLh5, crc16 } = load('src/formats/lha.js').formats;

// Makes an archive of one member.
// options: { method: '-lh5-' (default) or '-lh0-', level: 0 (default), 1 or 2,
//            folder: a folder name to store with the file (levels 1 and 2),
//            plus the options of packLh5 }
function makeLha(filename, data, options = {}) {
  const method = options.method || '-lh5-';
  const level = options.level || 0;
  const packed = method === '-lh0-' ? Uint8Array.from(data) : packLh5(data, options);
  const crc = crc16(data);
  const name = Array.from(filename, (c) => c.charCodeAt(0));
  const le16 = (v) => [v & 0xff, (v >> 8) & 0xff];
  const le32 = (v) => [v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff];
  const extra = (type, body, next) => [type, ...body, ...le16(next)];
  let header;
  if (level === 0) {
    const body = [...Array.from(method, (c) => c.charCodeAt(0)), ...le32(packed.length), ...le32(data.length),
      0, 0, 0x21, 0, 0x20, 0, name.length, ...name, ...le16(crc)];
    header = [body.length, body.reduce((a, b) => a + b, 0) & 0xff, ...body];
  } else if (level === 1) {
    // The name is in the base header; a folder, if any, in an extra header.
    const folder = options.folder ? Array.from(options.folder + '\xff', (c) => c.charCodeAt(0)) : null;
    const extras = folder ? extra(0x02, folder, 0) : [];
    const body = [...Array.from(method, (c) => c.charCodeAt(0)), ...le32(packed.length + extras.length), ...le32(data.length),
      0, 0, 0x21, 0, 0x20, 1, name.length, ...name, ...le16(crc), 0x4d, ...le16(extras.length)];
    header = [body.length, body.reduce((a, b) => a + b, 0) & 0xff, ...body, ...extras];
  } else {
    // Level 2: the name is in an extra header; the size comes first.
    const folder = options.folder ? Array.from(options.folder + '\xff', (c) => c.charCodeAt(0)) : null;
    const nameExtra = extra(0x01, name, folder ? folder.length + 3 : 0);
    const folderExtra = folder ? extra(0x02, folder, 0) : [];
    const rest = [...Array.from(method, (c) => c.charCodeAt(0)), ...le32(packed.length), ...le32(data.length),
      0, 0, 0, 0, 0x20, 2, ...le16(crc), 0x4d, ...le16(nameExtra.length), ...nameExtra, ...folderExtra];
    header = [...le16(rest.length + 2), ...rest];
  }
  return Uint8Array.from([...header, ...packed, 0]);
}

module.exports = { packLh5, makeLha, crc16 };
