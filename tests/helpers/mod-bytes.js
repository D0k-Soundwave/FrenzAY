// SPDX-License-Identifier: GPL-3.0-or-later
// A small Amiga module made from the layout of docs/04-file-formats.md (MOD), for tests of the Convert stage:
// three samples (a looped bass wave, a falling hiss and a looped lead wave) played on four channels.
'use strict';

function buildMod(o) {
  const samples = o.samples || [];
  const patterns = o.patterns || [[]];
  const order = o.order || patterns.map((_, i) => i);
  const head = 20 + 31 * 30 + 2 + 128 + 4;
  const dataBytes = samples.reduce((t, s) => t + s.data.length, 0);
  const b = Buffer.alloc(head + patterns.length * 1024 + dataBytes);
  const text = (at, s) => { for (let i = 0; i < s.length; i++) b[at + i] = s.charCodeAt(i); };
  const u16 = (at, v) => { b[at] = v >> 8; b[at + 1] = v & 255; };
  text(0, o.title || 'convert test');
  samples.forEach((s, i) => {
    const at = 20 + i * 30;
    text(at, s.name || '');
    u16(at + 22, s.data.length / 2);
    b[at + 25] = s.volume === undefined ? 64 : s.volume;
    u16(at + 26, (s.loopStart || 0) / 2);
    u16(at + 28, (s.loopLength || 2) / 2);
  });
  const ord = 20 + 31 * 30;
  b[ord] = order.length;
  b[ord + 1] = 127;
  order.forEach((p, i) => { b[ord + 2 + i] = p; });
  text(ord + 130, 'M.K.');
  patterns.forEach((cells, p) => cells.forEach(([row, ch, sample, period]) => {
    const at = head + ((p * 64 + row) * 4 + ch) * 4;
    b[at] = (sample & 0xf0) | (period >> 8);
    b[at + 1] = period & 255;
    b[at + 2] = (sample & 15) << 4;
  }));
  let at = head + patterns.length * 1024;
  samples.forEach((s) => { for (let i = 0; i < s.data.length; i++) b[at + i] = s.data[i] & 255; at += s.data.length; });
  return b;
}
function cycle(n, f) { const d = new Int8Array(n); for (let i = 0; i < n; i++) d[i] = Math.round(100 * f(i / n)); return d; }
const square = (n) => cycle(n, (t) => (t < 0.5 ? 1 : -1));
const saw = (n) => cycle(n, (t) => 2 * t - 1);
function hiss(n) {
  const d = new Int8Array(n);
  let x = 12345;
  for (let i = 0; i < n; i++) { x = (x * 1103515245 + 12345) & 0x7fffffff; d[i] = Math.round(((x >> 16) % 200 - 100) * Math.exp(-4 * i / n)); }
  return d;
}

// Sample 1 'bassline' on channel 1, sample 3 'lead' on channel 2, sample 2 'snare' on channel 4.
function demoMod() {
  const cells = [];
  [428, 339, 285, 339].forEach((period, i) => cells.push([i * 8, 0, 1, period]));
  [214, 170, 143, 170].forEach((period, i) => cells.push([i * 8, 1, 3, period]));
  for (let r = 4; r < 32; r += 8) cells.push([r, 3, 2, 428]);
  return buildMod({
    title: 'sunset groove',
    samples: [
      { name: 'bassline', data: square(32), volume: 64, loopStart: 0, loopLength: 32 },
      { name: 'snare', data: hiss(600), volume: 64, loopStart: 0, loopLength: 2 },
      { name: 'lead', data: saw(32), volume: 64, loopStart: 0, loopLength: 32 }
    ],
    patterns: [cells]
  });
}

module.exports = { buildMod, square, saw, hiss, demoMod };
