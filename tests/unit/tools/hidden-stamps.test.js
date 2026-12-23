// SPDX-License-Identifier: GPL-3.0-or-later
// No committed picture, sound, archive or page carries a hidden
// content-credentials stamp or a forbidden word. This is the backstop that
// runs on every push; the local commit guard applies the same rules before a
// file is committed. Every committed media file (by its extension or by its
// first bytes) and every page file (HTML, JS, CSS, SVG, JSON, XML) is read
// and refused for:
//   1. the forbidden words in any case in the raw bytes (also as UTF-16), and
//      the robot emoji;
//   2. any PNG caBX chunk, any JPEG APP11 segment, and any JUMBF box (the
//      four type bytes with a box size in front) anywhere;
//   3. the same after unpacking PNG zTXt, compressed iTXt and iCCP chunks, in
//      every PNG found in a file (an ICO holding a PNG included);
//   4. the same, recursively, inside zip-family files and gzip files;
//   5. the same inside every data: address (base64 or percent-encoded) and
//      every long base64 run, decoded.
// Anything that cannot be read is refused too. The test's own cases are built
// in memory, and the words are built from character codes, so this file does
// not match itself.
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const { spawnSync } = require('node:child_process');
const { readFileSync, existsSync } = require('node:fs');
const zlib = require('node:zlib');

const word = (...codes) => String.fromCharCode(...codes);
const WORDS = [
  word(99, 108, 97, 117, 100, 101),
  word(97, 110, 116, 104, 114, 111, 112, 105, 99),
  word(99, 50, 112, 97),
];
const ROBOT = Buffer.from([0xf0, 0x9f, 0xa4, 0x96]);
const MAX_DEPTH = 8;
const MAX_UNPACKED = 512 * 1024 * 1024;
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const STAMP_CHUNK = word(99, 97, 66, 88);
const BOX_TYPES = [word(106, 117, 109, 98), word(106, 117, 109, 100)];

// ---- the rules ----

function lower(buf) {
  const out = Buffer.allocUnsafe(buf.length);
  for (let i = 0; i < buf.length; i++) {
    const b = buf[i];
    out[i] = b >= 0x41 && b <= 0x5a ? b + 0x20 : b;
  }
  return out;
}

function utf16(w, le) {
  const out = Buffer.alloc(w.length * 2);
  for (let i = 0; i < w.length; i++) out[i * 2 + (le ? 0 : 1)] = w.charCodeAt(i);
  return out;
}

function inflate(data, raw) {
  const opts = { maxOutputLength: MAX_UNPACKED, finishFlush: zlib.constants.Z_SYNC_FLUSH };
  return raw ? zlib.inflateRawSync(data, opts) : zlib.inflateSync(data, opts);
}

function boxAt(buf) {
  for (const type of BOX_TYPES) {
    let at = buf.indexOf(type, 4, 'latin1');
    while (at >= 4) {
      const size = buf.readUInt32BE(at - 4);
      if (size === 0 || size === 1 || (size >= 8 && size <= buf.length - (at - 4))) return { type, at };
      at = buf.indexOf(type, at + 1, 'latin1');
    }
  }
  return null;
}

function scanPng(buf, start, where, depth, hits) {
  let i = start + 8;
  while (i + 8 <= buf.length) {
    const len = buf.readUInt32BE(i);
    const type = buf.toString('latin1', i + 4, i + 8);
    const body = i + 8;
    if (body + len > buf.length) break;
    const data = buf.subarray(body, body + len);
    const here = where + ' > PNG ' + type + ' chunk at byte ' + i;
    if (type.toLowerCase() === STAMP_CHUNK.toLowerCase()) hits.push([here, 'a PNG stamp chunk']);
    let packed = null;
    if (type === 'zTXt' || type === 'iCCP') {
      const nul = data.indexOf(0);
      if (nul >= 0) packed = data.subarray(nul + 2);
    } else if (type === 'iTXt') {
      const nul = data.indexOf(0);
      if (nul >= 0 && data[nul + 1] === 1) {
        const lang = data.indexOf(0, nul + 3);
        const tkw = lang >= 0 ? data.indexOf(0, lang + 1) : -1;
        if (tkw >= 0) packed = data.subarray(tkw + 1);
        else hits.push([here, 'a compressed iTXt chunk that cannot be read']);
      }
    }
    if (packed) {
      let inner = null;
      try { inner = inflate(packed, false); } catch {
        try { inner = inflate(packed, true); } catch { hits.push([here, 'a compressed ' + type + ' chunk that cannot be read']); }
      }
      if (inner) scanBuffer(inner, here + ' (unpacked)', depth + 1, hits);
    }
    if (type === 'IEND') break;
    i = body + len + 4;
  }
}

function scanJpeg(buf, where, hits) {
  let i = 2;
  while (i + 4 <= buf.length) {
    if (buf[i] !== 0xff) break;
    const m = buf[i + 1];
    if (m === 0xff) { i++; continue; }
    if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; }
    if (m === 0xd9 || m === 0xda) break;
    const len = buf.readUInt16BE(i + 2);
    if (m === 0xeb) hits.push([where + ' > JPEG APP11 segment at byte ' + i, 'a JPEG APP11 segment (where stamp boxes live)']);
    i += 2 + len;
  }
}

function findEnd(buf) {
  const stop = Math.max(0, buf.length - 65557);
  for (let e = buf.length - 22; e >= stop; e--) {
    if (buf[e] === 0x50 && buf[e + 1] === 0x4b && buf[e + 2] === 0x05 && buf[e + 3] === 0x06) return e;
  }
  return -1;
}

function scanZip(buf, where, depth, hits, mustBeZip) {
  const e = findEnd(buf);
  if (e < 0) {
    if (mustBeZip) hits.push([where, 'a zip file whose contents cannot be read']);
    return;
  }
  let total = buf.readUInt16LE(e + 10);
  let cdSize = buf.readUInt32LE(e + 12);
  let cdOff = buf.readUInt32LE(e + 16);
  if (total === 0xffff || cdSize === 0xffffffff || cdOff === 0xffffffff) {
    const loc = e - 20;
    if (loc < 0 || buf.readUInt32LE(loc) !== 0x07064b50) { hits.push([where, 'a zip64 file that cannot be read']); return; }
    const z = Number(buf.readBigUInt64LE(loc + 8));
    if (z + 56 > buf.length || buf.readUInt32LE(z) !== 0x06064b50) { hits.push([where, 'a zip64 file that cannot be read']); return; }
    total = Number(buf.readBigUInt64LE(z + 32));
    cdSize = Number(buf.readBigUInt64LE(z + 40));
    cdOff = Number(buf.readBigUInt64LE(z + 48));
  }
  let shift = 0;
  if (cdOff + 4 > buf.length || buf.readUInt32LE(cdOff) !== 0x02014b50) {
    shift = e - cdSize - cdOff;
    if (shift < 0 || cdOff + shift + 4 > buf.length || buf.readUInt32LE(cdOff + shift) !== 0x02014b50) {
      if (mustBeZip) hits.push([where, 'a zip file whose contents cannot be read']);
      return;
    }
  }
  let p = cdOff + shift;
  for (let n = 0; n < total; n++) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== 0x02014b50) { hits.push([where, 'a zip file whose contents cannot be read']); return; }
    const flags = buf.readUInt16LE(p + 8);
    const method = buf.readUInt16LE(p + 10);
    let csize = buf.readUInt32LE(p + 20);
    let usize = buf.readUInt32LE(p + 24);
    const nlen = buf.readUInt16LE(p + 28);
    const xlen = buf.readUInt16LE(p + 30);
    const clen = buf.readUInt16LE(p + 32);
    let loff = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nlen);
    let x = p + 46 + nlen;
    const xend = x + xlen;
    while (x + 4 <= xend) {
      const id = buf.readUInt16LE(x);
      const sz = buf.readUInt16LE(x + 2);
      if (id === 0x0001) {
        let q = x + 4;
        if (usize === 0xffffffff) { usize = Number(buf.readBigUInt64LE(q)); q += 8; }
        if (csize === 0xffffffff) { csize = Number(buf.readBigUInt64LE(q)); q += 8; }
        if (loff === 0xffffffff) loff = Number(buf.readBigUInt64LE(q));
      }
      x += 4 + sz;
    }
    p = xend + clen;
    const here = where + ' > zip entry ' + name;
    const l = loff + shift;
    if (l + 30 > buf.length || buf.readUInt32LE(l) !== 0x04034b50) { hits.push([here, 'a zip entry that cannot be read']); continue; }
    const dataAt = l + 30 + buf.readUInt16LE(l + 26) + buf.readUInt16LE(l + 28);
    if (csize === 0 && usize === 0) continue;
    if (flags & 1) { hits.push([here, 'an encrypted zip entry']); continue; }
    const packed = buf.subarray(dataAt, dataAt + csize);
    let inner = null;
    if (method === 0) inner = packed;
    else if (method === 8) {
      try { inner = inflate(packed, true); } catch { hits.push([here, 'a deflated zip entry that cannot be read']); }
    } else hits.push([here, 'a zip entry packed with method ' + method]);
    if (inner) scanBuffer(inner, here, depth + 1, hits);
  }
}

function percentDecode(s) {
  const out = [];
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c === 0x25 && /^[0-9a-fA-F]{2}$/.test(s.substr(i + 1, 2))) { out.push(parseInt(s.substr(i + 1, 2), 16)); i += 2; } else out.push(c & 0xff);
  }
  return Buffer.from(out);
}

function lineCounter(s) {
  let pos = 0;
  let line = 1;
  return (to) => {
    if (to < pos) { pos = 0; line = 1; }
    for (let i = s.indexOf('\n', pos); i >= 0 && i < to; i = s.indexOf('\n', i + 1)) line++;
    pos = to;
    return line;
  };
}

function scanText(buf, where, depth, hits) {
  const s = buf.toString('latin1');
  // fresh regex objects: this runs again inside what it decodes
  const dataUrl = /data:([^,;"'`\s()<>]*)((?:;[^,;"'`\s()<>]*)*),/gi;
  const lineAt = lineCounter(s);
  let m;
  while ((m = dataUrl.exec(s))) {
    const after = dataUrl.lastIndex;
    const here = where + ' > data: address on line ' + lineAt(m.index);
    if (/;base64/i.test(m[2])) {
      const body = /[A-Za-z0-9+/=_\-\s\\]*/y;
      body.lastIndex = after;
      const clean = body.exec(s)[0].replace(/[^A-Za-z0-9+/=_-]/g, '').replace(/-/g, '+').replace(/_/g, '/');
      scanBuffer(Buffer.from(clean, 'base64'), here + ' (decoded)', depth + 1, hits);
    } else {
      const body = /[^"'`\s()<>]*/y;
      body.lastIndex = after;
      const run = body.exec(s)[0];
      if (run.includes('%')) scanBuffer(percentDecode(run), here + ' (decoded)', depth + 1, hits);
    }
  }
  const runs = /[A-Za-z0-9+/]{64,}={0,2}/g;
  const lineAt2 = lineCounter(s);
  while ((m = runs.exec(s))) {
    scanBuffer(Buffer.from(m[0], 'base64'), where + ' > base64 text on line ' + lineAt2(m.index) + ' (decoded)', depth + 1, hits);
  }
}

function scanBuffer(buf, where, depth, hits) {
  if (depth > MAX_DEPTH) { hits.push([where, 'nested too deep to read']); return; }
  const low = lower(buf);
  WORDS.forEach((w, n) => {
    if (low.indexOf(w, 0, 'latin1') >= 0) hits.push([where, 'forbidden word ' + (n + 1)]);
    else if (low.indexOf(utf16(w, true)) >= 0 || low.indexOf(utf16(w, false)) >= 0) hits.push([where, 'forbidden word ' + (n + 1) + ' (UTF-16)']);
  });
  if (buf.indexOf(ROBOT) >= 0) hits.push([where, 'a robot emoji']);
  const box = boxAt(buf);
  if (box) hits.push([where, 'a stamp box at byte ' + (box.at - 4)]);
  let at = buf.indexOf(PNG_SIG);
  while (at >= 0) {
    scanPng(buf, at, at === 0 ? where : where + ' > PNG at byte ' + at, depth, hits);
    at = buf.indexOf(PNG_SIG, at + 8);
  }
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) scanJpeg(buf, where, hits);
  const zipStart = buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && (buf[2] === 3 || buf[2] === 5) && (buf[3] === 4 || buf[3] === 6);
  scanZip(buf, where, depth, hits, zipStart);
  if (buf.length > 2 && buf[0] === 0x1f && buf[1] === 0x8b) {
    try { scanBuffer(zlib.gunzipSync(buf, { maxOutputLength: MAX_UNPACKED }), where + ' > gzip (unpacked)', depth + 1, hits); } catch { hits.push([where, 'a gzip file that cannot be read']); }
  }
  scanText(buf, where, depth, hits);
}

function scan(buf, name) {
  const hits = [];
  scanBuffer(buf, name || 'sample', 0, hits);
  return hits;
}

// ---- which committed files are read ----

const MEDIA = new Set(['png', 'apng', 'jpg', 'jpeg', 'jfif', 'gif', 'webp', 'ico', 'cur', 'bmp', 'avif', 'heic', 'heif',
  'tif', 'tiff', 'svg', 'svgz', 'mp3', 'wav', 'ogg', 'oga', 'opus', 'flac', 'm4a', 'aac', 'mp4', 'm4v', 'mov', 'webm',
  'mkv', 'pdf', 'zip', 'gz', 'tgz', 'docx', 'xlsx', 'pptx', 'odt', 'ods', 'odp', 'epub', 'jar', 'woff', 'woff2', 'ttf', 'otf']);
const PAGE = new Set(['html', 'htm', 'xhtml', 'js', 'mjs', 'cjs', 'css', 'json', 'webmanifest', 'xml']);

function looksLikeMedia(b) {
  if (b.length < 12) return false;
  const at = (s, o) => b.toString('latin1', o, o + s.length) === s;
  return b.subarray(0, 8).equals(PNG_SIG) || (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) || at('RIFF', 0) ||
    at('GIF8', 0) || at('ID3', 0) || at('ftyp', 4) || at('PK', 0) || (b[0] === 0x1f && b[1] === 0x8b) ||
    (b[0] === 0 && b[1] === 0 && (b[2] === 1 || b[2] === 2) && b[3] === 0) || at('%PDF', 0) || at('OggS', 0) ||
    at('fLaC', 0) || (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0);
}

function listed() {
  const r = spawnSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], { encoding: 'utf8', maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error('git ls-files failed: ' + r.stderr);
  return r.stdout.split('\0').filter(Boolean);
}

// ---- samples built in memory ----

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32BE(n >>> 0); return b; };
const le16 = (n) => { const b = Buffer.alloc(2); b.writeUInt16LE(n); return b; };
const le32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32LE(n >>> 0); return b; };
const ascii = (s) => Buffer.from(s, 'latin1');

function chunk(type, data) {
  const td = Buffer.concat([ascii(type), data]);
  return Buffer.concat([u32(data.length), td, u32(crc32(td))]);
}
function png(extra) {
  const ihdr = Buffer.concat([u32(1), u32(1), Buffer.from([8, 0, 0, 0, 0])]);
  const idat = zlib.deflateSync(Buffer.from([0, 0]));
  return Buffer.concat([PNG_SIG, chunk('IHDR', ihdr), ...(extra || []), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}
// A stamp box naming nobody: a superbox holding its description box.
function box(label) {
  const lab = ascii(label + '\0');
  const jumd = Buffer.concat([u32(8 + 16 + 1 + lab.length), ascii(BOX_TYPES[1]), Buffer.alloc(16, 0x11), Buffer.from([3]), lab]);
  return Buffer.concat([u32(8 + jumd.length), ascii(BOX_TYPES[0]), jumd]);
}
const STAMP_WORD = WORDS[2].toUpperCase();
const WORD1 = WORDS[0];

function riff(form, chunks) {
  const body = Buffer.concat([ascii(form), ...chunks.map(([id, d]) => Buffer.concat([ascii(id), le32(d.length), d, d.length % 2 ? Buffer.alloc(1) : Buffer.alloc(0)]))]);
  return Buffer.concat([ascii('RIFF'), le32(body.length), body]);
}
function wav(extra) {
  const fmt = Buffer.concat([le16(1), le16(1), le32(8000), le32(8000), le16(1), le16(8)]);
  return riff('WAVE', [['fmt ', fmt], ['data', Buffer.alloc(16, 0x80)], ...(extra || [])]);
}
function jpeg(segments) {
  const seg = (m, d) => Buffer.concat([Buffer.from([0xff, m]), Buffer.from([(d.length + 2) >> 8, (d.length + 2) & 0xff]), d]);
  return Buffer.concat([Buffer.from([0xff, 0xd8]), seg(0xe0, ascii('JFIF\0\x01\x01\0\0\x01\0\x01\0\0')), ...segments.map(([m, d]) => seg(m, d)),
    Buffer.from([0xff, 0xda, 0, 2]), Buffer.alloc(8, 0x55), Buffer.from([0xff, 0xd9])]);
}
function ico(inner) {
  const head = Buffer.concat([le16(0), le16(1), le16(1)]);
  const entry = Buffer.concat([Buffer.from([1, 1, 0, 0]), le16(1), le16(32), le32(inner.length), le32(22)]);
  return Buffer.concat([head, entry, inner]);
}
function mp3(frames) {
  const body = Buffer.concat(frames.map(([id, d]) => Buffer.concat([ascii(id), u32(d.length), Buffer.alloc(2), d])));
  const size = Buffer.from([(body.length >> 21) & 0x7f, (body.length >> 14) & 0x7f, (body.length >> 7) & 0x7f, body.length & 0x7f]);
  return Buffer.concat([ascii('ID3'), Buffer.from([4, 0, 0]), size, body, Buffer.from([0xff, 0xfb, 0x90, 0x00]), Buffer.alloc(32)]);
}
function mp4(extra) {
  const atom = (type, d) => Buffer.concat([u32(8 + d.length), ascii(type), d]);
  return Buffer.concat([atom('ftyp', ascii('isom\0\0\0\0isom')), ...(extra || []).map(([t, d]) => atom(t, d)), atom('mdat', Buffer.alloc(16))]);
}
function zip(entries) {
  const locals = [];
  const central = [];
  let off = 0;
  for (const [name, data, deflate] of entries) {
    const packed = deflate ? zlib.deflateRawSync(data) : data;
    const n = ascii(name);
    const common = Buffer.concat([le16(20), le16(0), le16(deflate ? 8 : 0), le16(0), le16(0), le32(crc32(data)), le32(packed.length), le32(data.length), le16(n.length), le16(0)]);
    const local = Buffer.concat([le32(0x04034b50), common, n, packed]);
    central.push(Buffer.concat([le32(0x02014b50), le16(20), common, le16(0), le16(0), le16(0), le32(0), le32(off), n]));
    locals.push(local);
    off += local.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.concat([le32(0x06054b50), le16(0), le16(0), le16(entries.length), le16(entries.length), le32(cd.length), le32(off), le16(0)]);
  return Buffer.concat([...locals, cd, end]);
}
const ztxt = (key, text) => chunk('zTXt', Buffer.concat([ascii(key + '\0\0'), zlib.deflateSync(ascii(text))]));
const itxt = (key, text) => chunk('iTXt', Buffer.concat([ascii(key + '\0\x01\0en\0\0'), zlib.deflateSync(ascii(text))]));
const iccp = (text) => chunk('iCCP', Buffer.concat([ascii('icc\0\0'), zlib.deflateSync(Buffer.concat([Buffer.alloc(40), ascii(text)]))]));
const stampedPng = () => png([chunk(STAMP_CHUNK, box('nobody'))]);
const dataUrl = (mime, buf) => 'data:' + mime + ';base64,' + buf.toString('base64');

describe('hidden content-credentials stamps and forbidden words', () => {
  const refused = (buf) => scan(buf).length > 0;

  it('lets clean files through', () => {
    expect(scan(png())).toEqual([]);
    expect(scan(png([chunk('tEXt', ascii('Title\0icon')), ztxt('Comment', 'drawn by hand'), iccp('sRGB profile')]))).toEqual([]);
    expect(scan(wav())).toEqual([]);
    expect(scan(zip([['a.png', png(), true], ['b.txt', ascii('hello'), false]]))).toEqual([]);
    expect(scan(zlib.gzipSync(ascii('plain text')))).toEqual([]);
    expect(scan(jpeg([]))).toEqual([]);
    expect(scan(ico(png()))).toEqual([]);
    expect(scan(mp3([['TIT2', ascii('\0A tune')]]))).toEqual([]);
    expect(scan(mp4())).toEqual([]);
    expect(scan(ascii('<img src="' + dataUrl('image/png', png()) + '">'))).toEqual([]);
    expect(scan(ascii('a jumbo jumbled dump of text'))).toEqual([]);
  });

  it('refuses the words in the raw bytes in any case, as UTF-16, and the robot emoji', () => {
    for (const w of WORDS) {
      expect(refused(ascii('x ' + w + ' y'))).toBe(true);
      expect(refused(ascii('x ' + w.toUpperCase() + ' y'))).toBe(true);
      expect(refused(utf16(w, true))).toBe(true);
      expect(refused(utf16(w.toUpperCase(), false))).toBe(true);
    }
    expect(refused(Buffer.concat([ascii('a '), ROBOT]))).toBe(true);
    expect(refused(ascii('<svg><desc>' + WORD1 + '</desc></svg>'))).toBe(true);
  });

  it('refuses a PNG stamp chunk that names nobody, and stamp boxes in every carrier', () => {
    expect(refused(stampedPng())).toBe(true);
    expect(refused(jpeg([[0xeb, Buffer.concat([ascii('JP'), Buffer.from([0, 1, 0, 0, 0, 1]), box('nobody')])]]))).toBe(true);
    expect(refused(jpeg([[0xeb, ascii('JPxx')]]))).toBe(true);
    expect(refused(riff('WEBP', [['VP8L', Buffer.alloc(8)], ['XMPx', box('nobody')]]))).toBe(true);
    expect(refused(ico(stampedPng()))).toBe(true);
    expect(refused(mp3([['GEOB', Buffer.concat([ascii('\0application/x\0\0\0'), box('nobody')])]]))).toBe(true);
    expect(refused(wav([['xtra', box('nobody')]]))).toBe(true);
    expect(refused(mp4([['uuid', Buffer.concat([Buffer.alloc(16, 7), box('nobody')])]]))).toBe(true);
    expect(refused(Buffer.concat([ascii('ftypavif'), box('nobody')]))).toBe(true);
  });

  it('refuses the words inside compressed PNG chunks, also in a PNG inside an ICO', () => {
    expect(refused(png([ztxt('Comment', 'made with ' + WORD1)]))).toBe(true);
    expect(refused(png([itxt('Comment', STAMP_WORD + ' manifest')]))).toBe(true);
    expect(refused(png([iccp(WORDS[1])]))).toBe(true);
    expect(refused(ico(png([ztxt('Comment', WORD1)])))).toBe(true);
    const broken = chunk('zTXt', ascii('Comment\0\0not deflate at all'));
    expect(refused(png([broken]))).toBe(true);
  });

  it('refuses a stamp inside a zip, a zip in a zip, an office file and a gzip file', () => {
    expect(refused(zip([['pic.png', stampedPng(), true]]))).toBe(true);
    expect(refused(zip([['pic.png', png([ztxt('c', WORD1)]), false]]))).toBe(true);
    expect(refused(zip([['inner.zip', zip([['pic.png', stampedPng(), true]]), true]]))).toBe(true);
    expect(refused(zip([['word/media/image1.png', stampedPng(), true], ['[Content_Types].xml', ascii('<Types/>'), true]]))).toBe(true);
    expect(refused(zlib.gzipSync(stampedPng()))).toBe(true);
    expect(refused(Buffer.concat([ascii('PK'), Buffer.from([3, 4]), Buffer.alloc(40)]))).toBe(true);
  });

  it('refuses a stamped picture in a base64 or percent-encoded data: address in HTML, JS and CSS', () => {
    const pic = stampedPng();
    expect(refused(ascii('<img src="' + dataUrl('image/png', pic) + '">'))).toBe(true);
    expect(refused(ascii('const icon = \'' + dataUrl('image/png', pic) + '\';'))).toBe(true);
    expect(refused(ascii('.a { background: url(' + dataUrl('image/png', pic) + '); }'))).toBe(true);
    expect(refused(ascii('.a { background: url("' + dataUrl('image/png', png([ztxt('c', WORD1)])) + '"); }'))).toBe(true);
    const pct = Array.from(WORD1, (c) => '%' + c.charCodeAt(0).toString(16)).join('');
    expect(refused(ascii('<img src="data:image/svg+xml,%3Csvg%3E' + pct + '%3C/svg%3E">'))).toBe(true);
    expect(refused(ascii('const bytes = atob("' + pic.toString('base64') + '");'))).toBe(true);
  });

  describe('the committed files', () => {
    const files = listed().filter((f) => existsSync(f));
    const read = [];
    for (const f of files) {
      const ext = (/\.([^./]+)$/.exec(f) || [])[1];
      const e = ext ? ext.toLowerCase() : '';
      const buf = readFileSync(f);
      if (MEDIA.has(e) || PAGE.has(e) || looksLikeMedia(buf)) read.push([f, buf]);
    }

    it('finds the media and page files', () => {
      expect(read.filter(([f]) => f.endsWith('.png')).length).toBeGreaterThan(100);
      expect(read.filter(([f]) => f.endsWith('.html')).length).toBeGreaterThan(100);
      expect(read.some(([f]) => f === 'tests/unit/tools/hidden-stamps.test.js')).toBe(true);
    });

    it('no committed media or page file carries a stamp or a forbidden word', () => {
      const found = [];
      for (const [f, buf] of read) for (const [where, why] of scan(buf, f)) found.push(where + ': ' + why);
      expect(found, found.slice(0, 20).join('\n')).toEqual([]);
    });
  });
});
