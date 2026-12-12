// SPDX-License-Identifier: GPL-3.0-or-later
// Standard MIDI files (FMT-010, roadmap M4.27): our own reader of types 0
// and 1, from the published file layout (docs/04-file-formats.md, "MIDI").
// Pure: no page. Loaded on first use (the midi group).
//
//   App.formats.isMIDI(bytes)  -> true for a file starting with an MThd chunk
//   App.formats.readMIDI(bytes) -> { ok: true, type, tracks, ppq, notes,
//       tempos, meters, programs, names, end, warnings }
//     notes     [{ tick, length, note, velocity, channel (0 to 15), track }],
//               by tick, then track, channel and note; ticks counted from
//               the start of the song, ppq to a beat
//     tempos    [{ tick, usPerBeat }]; meters [{ tick, beats, unit }];
//     programs  [{ tick, channel, program }]; names: each track's name ('' none)
//     end       the last tick of any track
//     warnings  [{ id, values }]: unended { n } (notes still sounding at
//               their track's end, ended there), cut-short (a track ends
//               before its chunk says)
//   or { ok: false, id }: midi.refuse.not-midi, .type2 (tracks that are
//   separate songs), .smpte (time counted in frames a second, not beats),
//   .no-tracks
'use strict';
(function () {
  var App = window.App = window.App || {};
  var formats = App.formats = App.formats || {};

  function isMIDI(b) {
    return !!b && b.length >= 14 && b[0] === 0x4d && b[1] === 0x54 && b[2] === 0x68 && b[3] === 0x64;
  }

  var id4 = function (b, at) { return String.fromCharCode(b[at], b[at + 1], b[at + 2], b[at + 3]); };
  var u32 = function (b, at) { return ((b[at] << 24) >>> 0) + (b[at + 1] << 16) + (b[at + 2] << 8) + b[at + 3]; };
  var u16 = function (b, at) { return (b[at] << 8) | b[at + 1]; };

  // One track's events from `from` to `to`: notes, tempos, meters, programs
  // and its name into `out`. -> { end (its last tick), cut, unended }
  function readTrack(b, from, to, index, out) {
    var at = from;
    var tick = 0;
    var status = 0;
    var cut = false;
    // channel * 128 + note -> { list: [{ tick, velocity }] earliest first,
    // next: the first not yet ended } (a read place, not shift(): a file
    // may strike one key a million times)
    var open = {};
    var name = '';
    var vlq = function () {
      var n = 0;
      for (var i = 0; i < 4; i++) {
        if (at >= to) { cut = true; return null; }
        var c = b[at++];
        n = n * 128 + (c & 0x7f);
        if (!(c & 0x80)) return n;
      }
      return n;
    };
    var need = function (n) { if (at + n > to) { cut = true; return false; } return true; };
    var finish = function (key, endTick) {
      var held = open[key];
      if (!held || held.next >= held.list.length) return;
      var on = held.list[held.next++];
      if (held.next === held.list.length) { held.list = []; held.next = 0; }
      out.notes.push({ tick: on.tick, length: endTick - on.tick, note: key % 128, velocity: on.velocity, channel: Math.floor(key / 128), track: index });
    };
    var ended = false;
    while (at < to && !ended) {
      var delta = vlq();
      if (delta === null) break;
      tick += delta;
      if (!need(1)) break;
      var s = b[at];
      if (s & 0x80) { at++; } else if (status) { s = status; } else { cut = true; break; }
      if (s === 0xff) {
        if (!need(1)) break;
        var type = b[at++];
        var len = vlq();
        if (len === null || !need(len)) break;
        if (type === 0x2f) ended = true;
        else if (type === 0x51 && len === 3) out.tempos.push({ tick: tick, usPerBeat: (b[at] << 16) | (b[at + 1] << 8) | b[at + 2] });
        else if (type === 0x58 && len >= 2) out.meters.push({ tick: tick, beats: b[at], unit: Math.pow(2, b[at + 1]) });
        else if (type === 0x03 && !name) { for (var k = 0; k < len; k++) name += String.fromCharCode(b[at + k]); }
        at += len;
        status = 0;
        continue;
      }
      if (s === 0xf0 || s === 0xf7) {
        var sl = vlq();
        if (sl === null || !need(sl)) break;
        at += sl;
        status = 0;
        continue;
      }
      if (s > 0xf0) { status = 0; continue; }   // a system message with no data (not in files; passed over)
      status = s;
      var kind = s & 0xf0;
      var ch = s & 0x0f;
      var size = kind === 0xc0 || kind === 0xd0 ? 1 : 2;
      if (!need(size)) break;
      var d1 = b[at] & 0x7f;
      var d2 = size === 2 ? b[at + 1] & 0x7f : 0;
      at += size;
      if (kind === 0x90 && d2 > 0) {
        var key = ch * 128 + d1;
        (open[key] = open[key] || { list: [], next: 0 }).list.push({ tick: tick, velocity: d2 });
      } else if (kind === 0x80 || kind === 0x90) {
        finish(ch * 128 + d1, tick);
      } else if (kind === 0xc0) {
        out.programs.push({ tick: tick, channel: ch, program: d1 });
      }
    }
    if (at < to && !ended) cut = true;
    var unended = 0;
    Object.keys(open).forEach(function (key) {
      while (open[key].next < open[key].list.length) { unended++; finish(Number(key), tick); }
    });
    out.names.push(name);
    return { end: tick, cut: cut, unended: unended };
  }

  function readMIDI(input) {
    var b = input instanceof Uint8Array ? input : new Uint8Array(input || []);
    if (!isMIDI(b)) return { ok: false, id: 'midi.refuse.not-midi' };
    var headLen = u32(b, 4);
    if (headLen < 6 || 8 + headLen > b.length) return { ok: false, id: 'midi.refuse.not-midi' };
    var type = u16(b, 8);
    var count = u16(b, 10);
    var division = u16(b, 12);
    if (type === 2) return { ok: false, id: 'midi.refuse.type2' };
    if (type > 2) return { ok: false, id: 'midi.refuse.not-midi' };
    if (division & 0x8000) return { ok: false, id: 'midi.refuse.smpte' };
    if (count === 0 || division === 0) return { ok: false, id: 'midi.refuse.no-tracks' };
    var out = { notes: [], tempos: [], meters: [], programs: [], names: [] };
    var at = 8 + headLen;
    var index = 0;
    var end = 0;
    var unended = 0;
    var cut = false;
    while (at + 8 <= b.length && index < count) {
      var id = id4(b, at);
      var len = u32(b, at + 4);
      var from = at + 8;
      var to = from + len;
      if (to > b.length) { to = b.length; cut = true; }
      if (id === 'MTrk') {
        var t = readTrack(b, from, to, index, out);
        if (t.end > end) end = t.end;
        unended += t.unended;
        if (t.cut) cut = true;
        index++;
      }
      at = to;
    }
    if (index === 0) return { ok: false, id: 'midi.refuse.no-tracks' };
    if (index < count) cut = true;
    out.notes.sort(function (x, y) { return x.tick - y.tick || x.track - y.track || x.channel - y.channel || x.note - y.note; });
    var byTick = function (x, y) { return x.tick - y.tick; };
    out.tempos.sort(byTick);
    out.meters.sort(byTick);
    out.programs.sort(byTick);
    var warnings = [];
    if (unended) warnings.push({ id: 'unended', values: { n: unended } });
    if (cut) warnings.push({ id: 'cut-short', values: {} });
    return { ok: true, type: type, tracks: index, ppq: division, notes: out.notes, tempos: out.tempos, meters: out.meters,
      programs: out.programs, names: out.names, end: end, warnings: warnings };
  }

  formats.isMIDI = isMIDI;
  formats.readMIDI = readMIDI;
})();
