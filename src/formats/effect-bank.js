// SPDX-License-Identifier: GPL-3.0-or-later
// Sound effects in game builds (docs/specs/compact-player-spec.md section
// 16, version 1.6; SND-006, VCH-011, EXP-006): the effect bank and the
// channel lists as the compact player reads them, and the rules by which
// an effect is put over the music, so the app's frames and the player's
// can be compared. Our own design. Pure: no page. Loaded on first use
// (the effects group, and with the Export dialog).
//
//   formats.effectBank(effects) -> { ok, bytes, offsets, sizes: { header,
//     table, frames }, shared } or { ok: false, id, values }
//     effects  song.effects (src/core/effects.js)
//   formats.readEffectBank(bytes) -> [[{ volume, tone, hiss, tonePeriod,
//     hissPeriod }]]: each effect's frames as the player reads them
//   formats.effectLists(room) -> { runs, bits, chosen }: the channel lists
//     of one song, each { bits, bytes, frames, loop }; chosen is the
//     smaller (runs on a tie)
//     room     one song of App.allocator.effectRoom(song).songs
//   formats.effectListsFor(song, played, options) -> { channel, lists }: the
//     lists a song's effects follow, or the one channel (16.4)
//   formats.effectListChannel(lists, frame) -> 0, 1 or 2: the entry the
//     player reads for a frame (a frame past the end takes the loop frame's)
//   formats.mixEffectFrame(regs, item, channel) -> a new frame (14 bytes):
//     the music's frame with one frame of an effect put over its channel
//     (16.5)
//
// Figures [C, from the format]: at most 255 effects (one byte counts
// them) and 255 frames an effect (one byte); a frame item takes 1 byte, 2
// more for a new tone period and 1 for a new hiss period.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var formats = App.formats = App.formats || {};

  var MOST_EFFECTS = 255;
  var MOST_FRAMES = 255;
  var TONE_ON = 0x10;
  var HISS_ON = 0x20;
  var NEW_TONE = 0x40;
  var NEW_HISS = 0x80;
  var RUN_MOST = 16384;
  var END = 0xff;

  // One effect's bytes: its length, then a frame item a frame (16.3). A
  // period is given on the first frame that uses it and whenever it
  // changes; a frame without tone or hiss keeps the last one.
  function effectBytes(e) {
    var out = [e.frames.length];
    var tone = null;
    var hiss = null;
    e.frames.forEach(function (f) {
      var b = f.volume & 0x0f;
      var extra = [];
      if (f.tone !== undefined) {
        b |= TONE_ON;
        if (f.tone !== tone) { b |= NEW_TONE; extra.push(f.tone & 0xff, (f.tone >> 8) & 0x0f); tone = f.tone; }
      }
      if (f.noise !== undefined) {
        b |= HISS_ON;
        if (f.noise !== hiss) { b |= NEW_HISS; extra.push(f.noise & 0x1f); hiss = f.noise; }
      }
      out.push(b);
      for (var i = 0; i < extra.length; i++) out.push(extra[i]);
    });
    return out;
  }

  function indexOf(hay, needle) {
    outer: for (var i = 0; i + needle.length <= hay.length; i++) {
      for (var k = 0; k < needle.length; k++) if (hay[i + k] !== needle[k]) continue outer;
      return i;
    }
    return -1;
  }

  // The bank: the count, an offset a effect from the bank's first byte,
  // then the effects. An effect whose bytes (its length and every frame)
  // are already in the bank, as a whole effect or as the end of a longer
  // one, is not stored again (16.3 point 5).
  function effectBank(effects) {
    var list = effects || [];
    if (!list.length) return { ok: false, id: 'export.effects.none', values: {} };
    if (list.length > MOST_EFFECTS) return { ok: false, id: 'export.effects.too-many', values: { n: list.length, max: MOST_EFFECTS } };
    for (var i = 0; i < list.length; i++) {
      if (list[i].frames.length > MOST_FRAMES) return { ok: false, id: 'export.effects.too-long', values: { n: i + 1, frames: list[i].frames.length, max: MOST_FRAMES } };
    }
    var bytes = list.map(effectBytes);
    var head = 1 + 2 * list.length;
    // The longest first, so a shorter one can be found inside it.
    var order = list.map(function (e, k) { return k; }).sort(function (a, b) { return bytes[b].length - bytes[a].length || a - b; });
    var body = [];
    var at = [];
    var shared = 0;
    order.forEach(function (k) {
      var found = indexOf(body, bytes[k]);
      if (found !== -1) { at[k] = found; shared += bytes[k].length; return; }
      at[k] = body.length;
      for (var j = 0; j < bytes[k].length; j++) body.push(bytes[k][j]);
    });
    var out = new Uint8Array(head + body.length);
    out[0] = list.length;
    at.forEach(function (o, k) { var v = head + o; out[1 + 2 * k] = v & 0xff; out[2 + 2 * k] = v >> 8; });
    out.set(body, head);
    return { ok: true, bytes: out, offsets: at.map(function (o) { return head + o; }), sizes: { header: 1, table: 2 * list.length, frames: body.length }, shared: shared };
  }

  function readEffectBank(b) {
    var out = [];
    for (var n = 0; n < b[0]; n++) {
      var at = b[1 + 2 * n] | (b[2 + 2 * n] << 8);
      var len = b[at++];
      var tone = 0;
      var hiss = 0;
      var frames = [];
      for (var f = 0; f < len; f++) {
        var x = b[at++];
        if (x & NEW_TONE) { tone = b[at] | (b[at + 1] << 8); at += 2; }
        if (x & NEW_HISS) hiss = b[at++];
        frames.push({ volume: x & 0x0f, tone: !!(x & TONE_ON), hiss: !!(x & HISS_ON), tonePeriod: tone, hissPeriod: hiss });
      }
      out.push(frames);
    }
    return out;
  }

  // The runs: two bytes each, the channel in the top two bits and the
  // length less one in the other fourteen, ended by #FF #FF. A run is split
  // at the loop frame, so that the place the player goes back to at the
  // loop starts a run (16.4 point 2).
  function runBytes(room) {
    var out = [];
    var cuts = room.runs.map(function (r) { return r.from; });
    if (room.loopFrame > 0 && cuts.indexOf(room.loopFrame) === -1) cuts.push(room.loopFrame);
    cuts.sort(function (a, b) { return a - b; });
    cuts.forEach(function (from, i) {
      var to = i + 1 < cuts.length ? cuts[i + 1] : room.frames;
      var channel = room.channels[from];
      for (var left = to - from; left > 0; left -= RUN_MOST) {
        var len = Math.min(RUN_MOST, left) - 1;
        out.push((channel << 6) | (len >> 8), len & 0xff);
      }
    });
    out.push(END, END);
    return new Uint8Array(out);
  }
  // Two bits a frame, four frames a byte, the first frame in the lowest bits.
  function bitBytes(room) {
    var out = new Uint8Array(Math.ceil(room.frames / 4));
    for (var f = 0; f < room.frames; f++) out[f >> 2] |= room.channels[f] << ((f & 3) * 2);
    return out;
  }
  function effectLists(room) {
    var runs = { bits: false, bytes: runBytes(room), frames: room.frames, loop: room.loopFrame };
    var bits = { bits: true, bytes: bitBytes(room), frames: room.frames, loop: room.loopFrame };
    return { runs: runs, bits: bits, chosen: bits.bytes.length < runs.bytes.length ? bits : runs };
  }

  function effectListChannel(lists, frame) {
    var f = frame >= lists.frames ? lists.loop : frame;
    var b = lists.bytes;
    if (lists.bits) return (b[f >> 2] >> ((f & 3) * 2)) & 3;
    for (var i = 0; i + 1 < b.length; i += 2) {
      var len = ((b[i] & 0x3f) << 8 | b[i + 1]) + 1;
      if (f < len) return b[i] >> 6;
      f -= len;
    }
    return 2;
  }

  // 16.5: the channel's tone period, its mixer bits, R6 when the effect
  // has hiss this frame, and its volume with the envelope bit off. The
  // envelope's period and shape are the music's.
  function mixEffectFrame(regs, item, channel) {
    var r = Uint8Array.from(regs);
    r[2 * channel] = item.tonePeriod & 0xff;
    r[2 * channel + 1] = (item.tonePeriod >> 8) & 0xff;
    var off = (item.tone ? 0 : 1) | (item.hiss ? 0 : 8);
    r[7] = (r[7] & ~(9 << channel)) | (off << channel);
    if (item.hiss) r[6] = item.hissPeriod;
    r[8 + channel] = item.volume & 0x0f;
    return r;
  }

  // The channel an effect takes, for one song (16.4): the lists of the
  // planner's least harm a frame (App.allocator.effectRoom), only where the
  // planner played the same frames, in the form asked ('runs', 'bits', else
  // the smaller); or every effect on one channel where options.effectChannel
  // asks for it (0, 1 or 2), or where there are no lists (then C).
  // -> { channel, lists } (lists null for one channel). Shared by every
  // form that carries effects (compact, mixed).
  function effectListsFor(song, played, options) {
    var o = options || {};
    var chosen = o.effectChannel;
    if (chosen === 0 || chosen === 1 || chosen === 2) return { channel: chosen, lists: null };
    var lists = null;
    if (App.allocator && App.allocator.effectRoom) {
      var room = App.allocator.effectRoom(song).songs[0];
      if (room && room.frames === played.frames.length && room.loopFrame === played.loopFrame) {
        var both = effectLists(room);
        lists = o.effectForm === 'runs' ? both.runs : o.effectForm === 'bits' ? both.bits : both.chosen;
      }
    }
    return { channel: 2, lists: lists };
  }

  formats.effectListsFor = effectListsFor;
  formats.effectBank = effectBank;
  formats.readEffectBank = readEffectBank;
  formats.effectLists = effectLists;
  formats.effectListChannel = effectListChannel;
  formats.mixEffectFrame = mixEffectFrame;
  formats.EFFECT_BANK = Object.freeze({ MOST_EFFECTS: MOST_EFFECTS, MOST_FRAMES: MOST_FRAMES });
})();
