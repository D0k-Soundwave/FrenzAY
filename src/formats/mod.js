// SPDX-License-Identifier: GPL-3.0-or-later
// Amiga MOD modules (FMT-011): our own reader, from the published layout
// (docs/04-file-formats.md, "MOD") only. Pure: no page. Loaded on first use
// (the mod group).
//
//   App.formats.detectModType(bytes) -> { type, channels, sampleCount }:
//     the 4-byte tag at 1080 (M.K., M!K!, FLT4, 4CHN, 6CHN, 8CHN); no tag
//     known there is the original 15-sample Soundtracker
//     ('ST15', 4 channels)
//   App.formats.periodToNote(period) -> 'C-1' ... 'B-3' (finetune 0), the
//     nearest entry of the period table
//   App.formats.readMOD(bytes) -> { ok: true, title, type, channels,
//       samples, order, restart, patterns, warnings }
//     samples   [{ name, length (bytes), finetune (-8 to 7), volume (0 to
//               64), loopStart, loopLength (bytes), data (Int8Array) }]
//     order     the patterns in the order they play (song length entries)
//     patterns  [pattern][row 0..63][channel] = { sample (0 none), period
//               (0 none), note ('C-2' or null), effect (0 to 15), param }
//     warnings  [{ id }]: cut-short (the file ends before its samples do)
//   or { ok: false, id: 'mod.refuse.too-short' }, or 'mod.refuse.not-mod'
//     where the layout's own limits do not hold (a volume over 64, a song
//     length outside 1 to 128, a position naming a pattern of 128 or more)
//   App.formats.renderModSample(sample, period, { seconds, rate }) ->
//     Float32Array: the sample played at the period as the Amiga plays it
//     (samples a second: the PAL clock over twice the period, the
//     finetune's eighths of a semitone applied), its loop repeated where it
//     has one (a loop longer than 2 bytes), at its volume (out of 64),
//     -1 to 1, moved to `rate` by straight lines between samples
//     (default 1 s at 44,100 a second)
//
// The period table (finetune 0): C-1 856 down to B-3 113, each semitone the
// one before over the twelfth root of two, rounded; it holds the four
// reference periods of the layout (856, 428, 214, 113) exactly [C].
// Read here as the layout leaves them open (marked for the format notes):
// lengths and loop points are counted in words of two bytes, as the length
// is; the finetune is the low four bits as a signed number; the number of
// patterns is one more than the highest in the 128-entry order table.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var formats = App.formats = App.formats || {};

  var NAMES = ['C-', 'C#', 'D-', 'D#', 'E-', 'F-', 'F#', 'G-', 'G#', 'A-', 'A#', 'B-'];
  var TABLE = [];
  for (var n = 0; n < 36; n++) TABLE.push({ period: Math.round(856 / Math.pow(2, n / 12)), name: NAMES[n % 12] + (1 + Math.floor(n / 12)) });
  var CHANNELS = { 'M.K.': 4, 'M!K!': 4, 'FLT4': 4, '4CHN': 4, '6CHN': 6, '8CHN': 8 };
  var ROWS = 64;
  // The PAL Amiga's clock over two [P: 7,093,789.2 Hz, the published PAL
  // system clock]: a sample plays this many bytes a second at period 1.
  var PAL_HALF = 3546894.6;

  function periodToNote(period) {
    if (!(period > 0)) return null;
    var best = TABLE[0];
    TABLE.forEach(function (e) { if (Math.abs(e.period - period) < Math.abs(best.period - period)) best = e; });
    return best.name;
  }

  var tagAt = function (b, at) { var s = ''; for (var i = 0; i < 4; i++) s += String.fromCharCode(b[at + i] || 0); return s; };
  function detectModType(input) {
    var b = input instanceof Uint8Array ? input : new Uint8Array(input || []);
    var tag = tagAt(b, 1080);
    if (CHANNELS[tag]) return { type: tag, channels: CHANNELS[tag], sampleCount: 31 };
    return { type: 'ST15', channels: 4, sampleCount: 15 };
  }

  function text(b, at, len) {
    var s = '';
    for (var i = 0; i < len; i++) { var c = b[at + i]; if (!c) break; s += c >= 32 && c < 127 ? String.fromCharCode(c) : ' '; }
    return s.replace(/\s+$/, '');
  }
  var u16 = function (b, at) { return (b[at] << 8) | b[at + 1]; };

  // A module checked before it is read, by what the layout allows: each
  // sample's volume 0 to 64, a song length of 1 to 128, and every position
  // played naming a pattern below 128. Random bytes fail it all but never
  // (31 volumes each under 65 of 256: about 1 in 10^18 [C: (65/256)^31]).
  function plausible(b, count, order) {
    for (var s = 0; s < count; s++) if (b[20 + s * 30 + 25] > 64) return false;
    var length = b[order];
    if (length < 1 || length > 128) return false;
    for (var i = 0; i < length; i++) if (b[order + 2 + i] > 127) return false;
    return true;
  }

  function readMOD(input) {
    var b = input instanceof Uint8Array ? input : new Uint8Array(input || []);
    var kind = detectModType(b);
    var count = kind.sampleCount;
    var order = 20 + count * 30;
    var head = order + 2 + 128 + (count === 31 ? 4 : 0);
    if (b.length < head) return { ok: false, id: 'mod.refuse.too-short' };
    if (!plausible(b, count, order)) return { ok: false, id: 'mod.refuse.not-mod' };
    var samples = [];
    for (var s = 0; s < count; s++) {
      var at = 20 + s * 30;
      var fine = b[at + 24] & 15;
      samples.push({
        name: text(b, at, 22), length: 2 * u16(b, at + 22), finetune: fine > 7 ? fine - 16 : fine,
        volume: Math.min(64, b[at + 25]), loopStart: 2 * u16(b, at + 26), loopLength: 2 * u16(b, at + 28)
      });
    }
    var songLength = Math.max(1, Math.min(128, b[order]));
    var table = [];
    var most = 0;
    for (var i = 0; i < 128; i++) { table.push(b[order + 2 + i]); if (table[i] > most) most = table[i]; }
    var channels = kind.channels;
    var patternBytes = ROWS * channels * 4;
    var patterns = [];
    var warnings = [];
    var cut = false;
    for (var p = 0; p <= most; p++) {
      var rows = [];
      for (var r = 0; r < ROWS; r++) {
        var cells = [];
        for (var c = 0; c < channels; c++) {
          var x = head + p * patternBytes + (r * channels + c) * 4;
          if (x + 4 > b.length) { cut = true; cells.push({ sample: 0, period: 0, note: null, effect: 0, param: 0 }); continue; }
          var period = ((b[x] & 15) << 8) | b[x + 1];
          cells.push({ sample: (b[x] & 0xf0) | (b[x + 2] >> 4), period: period, note: periodToNote(period), effect: b[x + 2] & 15, param: b[x + 3] });
        }
        rows.push(cells);
      }
      patterns.push(rows);
    }
    var data = head + (most + 1) * patternBytes;
    samples.forEach(function (smp) {
      var from = Math.min(b.length, data);
      var to = Math.min(b.length, data + smp.length);
      if (to - from < smp.length) cut = true;
      smp.data = new Int8Array(b.buffer.slice(b.byteOffset + from, b.byteOffset + to));
      data += smp.length;
    });
    if (cut) warnings.push({ id: 'cut-short' });
    return {
      ok: true, title: text(b, 0, 20), type: kind.type, channels: channels, samples: samples,
      order: table.slice(0, songLength), restart: b[order + 1], patterns: patterns, warnings: warnings
    };
  }

  function renderModSample(sample, period, options) {
    var o = options || {};
    var rate = o.rate || 44100;
    var out = new Float32Array(Math.round((o.seconds === undefined ? 1 : o.seconds) * rate));
    var d = sample.data || [];
    if (!(period > 0) || !d.length) return out;
    var step = PAL_HALF / period * Math.pow(2, (sample.finetune || 0) / 96) / rate;
    var gain = (sample.volume === undefined ? 64 : sample.volume) / 64 / 128;
    var loops = sample.loopLength > 2 && sample.loopStart < d.length;
    var loopEnd = loops ? Math.min(d.length, sample.loopStart + sample.loopLength) : d.length;
    var at = 0;
    for (var i = 0; i < out.length; i++) {
      if (at >= loopEnd) {
        if (!loops) break;
        at = sample.loopStart + (at - loopEnd) % (loopEnd - sample.loopStart);
      }
      var k = Math.floor(at);
      var next = k + 1 < loopEnd ? d[k + 1] : loops ? d[sample.loopStart] : 0;
      out[i] = gain * (d[k] + (next - d[k]) * (at - k));
      at += step;
    }
    return out;
  }

  formats.renderModSample = renderModSample;
  formats.MOD_PAL_HALF = PAL_HALF;
  formats.detectModType = detectModType;
  formats.periodToNote = periodToNote;
  formats.readMOD = readMOD;
})();
