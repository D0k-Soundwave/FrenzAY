// SPDX-License-Identifier: GPL-3.0-or-later
// A test tool, not part of the app: reads an 8-bit PNG as Playwright writes
// it and counts the pixels that are not grey (red, green and blue unequal by
// more than a tolerance). Print is black on white, so a picture of it must
// have none: coloured edges on text are screen sub-pixel smoothing, which a
// printed page does not have.
'use strict';
const zlib = require('node:zlib');

function decode(buf) {
  let pos = 8;
  let width = 0, height = 0, depth = 0, type = 0;
  const parts = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const name = buf.toString('latin1', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (name === 'IHDR') { width = data.readUInt32BE(0); height = data.readUInt32BE(4); depth = data[8]; type = data[9]; }
    else if (name === 'IDAT') parts.push(data);
    pos += 12 + len;
  }
  if (depth !== 8 || (type !== 2 && type !== 6)) throw new Error('only 8-bit RGB or RGBA pictures');
  const bpp = type === 2 ? 3 : 4;
  const raw = zlib.inflateSync(Buffer.concat(parts));
  const stride = width * bpp;
  const out = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)];
    const src = y * (stride + 1) + 1;
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? out[y * stride + i - bpp] : 0;
      const b = y > 0 ? out[(y - 1) * stride + i] : 0;
      const c = i >= bpp && y > 0 ? out[(y - 1) * stride + i - bpp] : 0;
      let v = raw[src + i];
      if (f === 1) v += a;
      else if (f === 2) v += b;
      else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const p = a + b - c; const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      out[y * stride + i] = v & 255;
    }
  }
  return { width, height, bpp, data: out };
}

// The number of pixels whose channels differ by more than `tolerance`.
function coloured(buf, tolerance) {
  const img = decode(buf);
  let n = 0;
  for (let i = 0; i < img.data.length; i += img.bpp) {
    const r = img.data[i], g = img.data[i + 1], b = img.data[i + 2];
    if (Math.max(r, g, b) - Math.min(r, g, b) > (tolerance || 0)) n++;
  }
  return { count: n, width: img.width, height: img.height };
}

module.exports = { decode, coloured };
