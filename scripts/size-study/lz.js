// SPDX-License-Identifier: GPL-3.0-or-later
// A simple LZ-style packer of our own, for the size study only (nothing in
// the app or in any export uses it yet). Byte-aligned, written for a small
// Z80 unpacker (unpack.asm, stream-unpack.asm in this folder).
//
// The packed form is a list of items:
//   #00-#7F  literals: the next (byte + 1) bytes, 1 to 128, are copied
//   #80-#FE  a copy of (byte - #80 + 3) bytes, 3 to 129, from earlier output,
//            followed by its distance back:
//              'whole' mode: one byte 0dddddd (distance 1 to 128), or two
//              bytes 1hhhhhhh llllllll (distance 129 to 32,768)
//              'ring' mode: one byte, distance 1 to 256 (a 256-byte ring)
//   #FF      the end ('whole' mode only; a ring stream ends where its
//            player says)
// The packer chooses the smallest packing exactly (a shortest-path search
// from the end), for the distance limit and mode it is given.
'use strict';

const MIN = 3;
const MAX_COPY = 129;
const MAX_LIT = 128;

// options: { mode: 'whole' | 'ring', window: largest distance, end: true }
function pack(input, options) {
  const o = Object.assign({ mode: 'whole', window: 32768, end: true, chain: 48 }, options || {});
  const data = Uint8Array.from(input);
  const n = data.length;
  const ring = o.mode === 'ring';
  const window = Math.min(o.window, ring ? 256 : 32768);
  const offCost = (d) => (ring || d <= 128 ? 1 : 2);
  // Candidates: earlier places with the same three bytes, newest first.
  const head = new Map();
  const prev = new Int32Array(n).fill(-1);
  const key = (i) => data[i] | (data[i + 1] << 8) | (data[i + 2] << 16);
  const cands = [];
  for (let i = 0; i < n; i++) {
    const list = [];
    if (i + MIN <= n) {
      const k = key(i);
      let j = head.has(k) ? head.get(k) : -1;
      let tries = 0;
      while (j >= 0 && i - j <= window && tries < o.chain) {
        let len = 0;
        while (len < MAX_COPY && i + len < n && data[j + len] === data[i + len]) len++;
        if (len >= MIN) list.push([i - j, len]);
        j = prev[j];
        tries++;
      }
      prev[i] = head.has(k) ? head.get(k) : -1;
      head.set(k, i);
    }
    cands.push(list);
  }
  // cost[i]: the fewest bytes for data[i..]; choice[i]: how.
  const cost = new Float64Array(n + 1);
  const choice = new Array(n + 1);
  cost[n] = 0;
  for (let i = n - 1; i >= 0; i--) {
    let best = Infinity;
    let pick = null;
    for (let L = 1; L <= MAX_LIT && i + L <= n; L++) {
      const c = 1 + L + cost[i + L];
      if (c < best) { best = c; pick = { lit: L }; }
    }
    // For each length, the cheapest distance that reaches it.
    const bestOff = new Array(MAX_COPY + 1).fill(Infinity);
    const bestDist = new Array(MAX_COPY + 1).fill(0);
    for (const [d, len] of cands[i]) {
      const oc = offCost(d);
      for (let L = MIN; L <= len; L++) if (oc < bestOff[L]) { bestOff[L] = oc; bestDist[L] = d; }
    }
    for (let L = MIN; L <= MAX_COPY; L++) {
      if (bestOff[L] === Infinity) continue;
      const c = 1 + bestOff[L] + cost[i + L];
      if (c < best) { best = c; pick = { copy: L, dist: bestDist[L] }; }
    }
    cost[i] = best;
    choice[i] = pick;
  }
  const out = [];
  for (let i = 0; i < n;) {
    const c = choice[i];
    if (c.lit) {
      out.push(c.lit - 1);
      for (let k = 0; k < c.lit; k++) out.push(data[i + k]);
      i += c.lit;
    } else {
      out.push(0x80 + c.copy - MIN);
      const d = c.dist - 1;
      if (ring || c.dist <= 128) out.push(d);
      else out.push(0x80 | (d >> 8), d & 0xff);
      i += c.copy;
    }
  }
  if (o.end && !ring) out.push(0xff);
  return Uint8Array.from(out);
}

// The reference unpacker; also gives what an in-place unpack needs.
// count: for 'ring' mode, how many bytes to give (there is no end item).
function unpack(packed, options) {
  const o = Object.assign({ mode: 'whole' }, options || {});
  const ring = o.mode === 'ring';
  const out = [];
  let i = 0;
  // margin: how far the output may run ahead of the input, so the packed
  // bytes can be loaded at the top of the output area and unpacked in place.
  let ahead = 0;
  while (i < packed.length) {
    const t = packed[i++];
    if (t === 0xff && !ring) break;
    if (t < 0x80) {
      for (let k = 0; k <= t; k++) out.push(packed[i++]);
    } else {
      const len = t - 0x80 + MIN;
      let d = packed[i++];
      if (!ring && d & 0x80) d = ((d & 0x7f) << 8) | packed[i++];
      d += 1;
      for (let k = 0; k < len; k++) out.push(out[out.length - d]);
    }
    ahead = Math.max(ahead, out.length - i);
  }
  return { bytes: Uint8Array.from(out), ahead };
}

// The space needed above the output for an in-place unpack: the packed
// bytes end `margin` bytes after the last output byte.
function inPlaceMargin(packed) {
  const r = unpack(packed);
  return Math.max(0, r.ahead + packed.length - r.bytes.length);
}

module.exports = { pack, unpack, inPlaceMargin };
