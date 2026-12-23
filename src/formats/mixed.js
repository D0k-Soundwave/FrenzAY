// SPDX-License-Identifier: GPL-3.0-or-later
// The mixed form (EXP-017): one data form for every Spectrum song, the
// engine's register frames written as four sub-streams (one per tone
// channel and one for the registers the channels share), each storing only
// changes, waiting over frames with no change and replaying its earlier runs
// through calls that may hold calls; a channel's tone stored as a note of the
// song's own table where that is how the value came about, so a call can
// replay a run at another pitch. Written from docs/specs/mixed-player-spec.md
// draft 0.3, sections 2 to 6, 13 and 14, and from nothing else. Not yet used
// by any export: the compact and stream forms stay what every export uses
// until the mixed player has passed the same frame tests (EXP-017).
//
//   mixedItems(frames, options) -> { channels: [tokens A, B, C], shared: tokens }
//     the item every place needs (the change since the chip's state, 4.2,
//     4.3 and 4.5), before any call
//   packMixed(frames, options)  -> packed
//     frames   the sequencer's frames (Uint8Array(14), R13 = 0xFF for "do not write")
//     options  { loopFrame, loops, notes, table12, depth, across }
//              loops: false for a song that ends; notes: the song's own note
//              table ({ first, periods }, fullNoteTable) for the note part,
//              or null for raw tones only; depth: the deepest nesting allowed
//              (1 to 8, default 8); across: false to search each channel's
//              own sub-stream only (calls across channels measured, 16 point 2)
//     packed   { data, loops, notes, table12, depth, head, lowest, highest,
//                streams: [{ start, loop, bytes }], frames, calls, nearCalls,
//                pitchCalls, crossCalls }
//              data: the song data as it follows the player (no layout byte,
//              3.1); table12: the 12-value table (5.3) where the rule gives
//              every entry used, else the table in full
//   playMixed(packed, count, build) -> { frames, writes, times, depth, stack }
//     the app's own player of the data (sections 4 and 6.4), count frames:
//     frames[k] is the chip after Play call k (R0 to R12 as held, R13 as
//     written or NO_WRITE), writes[k] that call's chip writes in order;
//     with build ({ quick }), times[k] is the call's T-states by the exact
//     path-time model of section 14
//   mixedPlayer(packed, options) -> { bytes, labels, origin, work, workSize, defines }
//     the player assembled for the song (EXP-011) by the app's own
//     assembler, at options.origin with its working memory at options.work
//   buildMixed(song, options) -> { ok, target, frames, loopFrame, loops, packed,
//                                  player, bytes, memory, file, slowest, typical,
//                                  notePart, tries, slow }
//     the song played for the target (128K or Pentagon) and written both
//     ways (with the note part and with raw tones only, 5.2), the smaller
//     kept by EXP-008's order (memory while playing, then file), preferring
//     one whose slowest frame is within the game-safe guide (NFR-005)
//
// Readings taken here, so the player and this file agree:
//   - a channel item marks a tone written as raw bytes only where that byte
//     changed (or the loop item's complete information needs it); the note
//     forms write both bytes, so a call whose run writes a note form may
//     stand for a place whose own item writes raw bytes, where the period
//     is the same (4.4 point 7: equal frames), but never for a place whose
//     tone does not change;
//   - the note for a period is the nearest of the table, on a tie (or the
//     same period) the lower note number (5.1 point 1, the one rule for
//     music and effects);
//   - calls search every earlier item of the same kind (a call in B may
//     replay a run stored in A, 4.4 point 6), longest saving first, the
//     latest place on a tie;
//   - in a song that ends, only sub-stream A stores an End (4.5.5).
//
// Pure: no page, no sound output. Loaded on first use, after stream.js.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var formats = App.formats = App.formats || {};

  var MASK = formats.STREAM.MASK;
  var START = formats.STREAM.START;
  var NO_WRITE = App.core.frame.NO_WRITE;
  var MOST_WAIT = 64;            // #00 to #3F
  var MOST_SHORT = 31;           // the short call forms
  var MOST_LONG = 255;           // #FC, #FD
  var MOST_NEAR = 255;           // a near call's distance back
  var DEPTH_CAP = 8;             // 4.4 point 4
  var END = 0xff;

  // ------------------------------------------------------------------ the note table

  // The song's own table, looked up both ways: period of a note, and the
  // nearest note of a period (5.1 point 1).
  function tableOf(notes) {
    var periods = notes.periods;
    var byPeriod = {};
    periods.forEach(function (p, n) { (byPeriod[p] = byPeriod[p] || []).push(n); });
    return {
      count: periods.length,
      period: function (n) { return n >= 0 && n < periods.length ? periods[n] : undefined; },
      notesOf: function (p) { return byPeriod[p] || null; },
      nearest: function (p) {
        var best = -1;
        var dist = 0;
        for (var n = 0; n < periods.length; n++) {
          var d = Math.abs(p - periods[n]);
          if (best < 0 || d < dist) { best = n; dist = d; }
        }
        if (best < 0) return null;
        var r = p - periods[best];
        return r >= -128 && r <= 127 ? { n: best, r: r } : null;
      }
    };
  }

  // The 12-value rule (5.3): from the lowest note L, entry i is
  // (V[i mod 12] + 2^(s-1)) >> s with s = 2 + (i div 12). Gives the 12
  // values that give every entry used exactly, or null where none do.
  function twelveValues(used, lowest) {
    var lo = [];
    var hi = [];
    for (var j = 0; j < 12; j++) { lo.push(0); hi.push(0xffff); }
    for (var k = 0; k < used.length; k++) {
      var i = used[k].note - lowest;
      var s = 2 + Math.floor(i / 12);
      if (s > 15) return null;
      var p = used[k].period;
      var a = p * Math.pow(2, s) - Math.pow(2, s - 1);
      var b = p * Math.pow(2, s) + Math.pow(2, s - 1) - 1;
      j = i % 12;
      lo[j] = Math.max(lo[j], a);
      hi[j] = Math.min(hi[j], b);
      if (lo[j] > hi[j]) return null;
    }
    return lo;
  }
  function twelveEntry(values, i) {
    var s = 2 + Math.floor(i / 12);
    return Math.floor((values[i % 12] + Math.pow(2, s - 1)) / Math.pow(2, s));
  }

  // ------------------------------------------------------------------ items

  // The item every place needs, per sub-stream (4.2, 4.3, 4.5): a channel's
  // { wait, frames } or { mix, vol (-1: none), tone, P, lo, hi }, tone null
  // (unchanged), { raw, lo, hi } (the bytes that changed) or { n, r } (a
  // note and its offset); a shared { wait, frames } or { mask, vals }.
  // `loop` marks the loop item (stored where it is, never replayed).
  function mixedItems(frames, options) {
    var o = options || {};
    var loops = o.loops !== false;
    var loopFrame = loops ? o.loopFrame || 0 : -1;
    var table = o.notes ? tableOf(o.notes) : null;
    var end = frames.length ? frames[frames.length - 1] : null;
    var channels = [];
    for (var c = 0; c < 3; c++) channels.push(channelItems(frames, loopFrame, end, c, table));
    return { channels: channels, shared: sharedItems(frames, loopFrame, end) };
  }

  function mixOf(f, c) { return ((f[7] >> c) & 1) | (((f[7] >> (c + 3)) & 1) << 1); }

  function channelItems(frames, loopFrame, end, c, table) {
    var regs = [2 * c, 2 * c + 1, 8 + c];
    var state = [START[regs[0]], START[regs[1]], START[regs[2]]];
    var mix = 3;
    var out = [];
    var wait = null;
    for (var i = 0; i < frames.length; i++) {
      var f = frames[i];
      var isLoop = i === loopFrame;
      var v = [f[regs[0]] & MASK[regs[0]], f[regs[1]] & MASK[regs[1]], f[regs[2]] & MASK[regs[2]]];
      var m = mixOf(f, c);
      var ch = [];
      for (var k = 0; k < 3; k++) ch.push(v[k] !== state[k] || (isLoop && (end[regs[k]] & MASK[regs[k]]) !== v[k]));
      var mixCh = m !== mix || (isLoop && mixOf(end, c) !== m);
      state = v;
      mix = m;
      if (!ch[0] && !ch[1] && !ch[2] && !mixCh) {
        if (wait && !isLoop && wait.frames < MOST_WAIT) { wait.frames++; continue; }
        wait = { wait: true, frames: 1, loop: isLoop };
        out.push(wait);
        continue;
      }
      wait = null;
      var P = v[0] | (v[1] << 8);
      var tone = null;
      if (ch[0] || ch[1]) {
        tone = table ? table.nearest(P) : null;
        if (!tone) tone = { raw: true, lo: ch[0], hi: ch[1] };
      }
      out.push({ mix: m, vol: ch[2] ? v[2] : -1, tone: tone, P: P, lo: v[0], hi: v[1], loop: isLoop });
    }
    out.forEach(function (t) { t.size = itemSize(t); t.key = channelKey(t); });
    return out;
  }

  function sharedItems(frames, loopFrame, end) {
    var regs = [6, 11, 12];
    var state = [START[6], START[11], START[12]];
    var out = [];
    var wait = null;
    for (var i = 0; i < frames.length; i++) {
      var f = frames[i];
      var isLoop = i === loopFrame;
      var mask = 0;
      var vals = [];
      for (var k = 0; k < 3; k++) {
        var v = f[regs[k]] & MASK[regs[k]];
        if (v !== state[k] || (isLoop && (end[regs[k]] & MASK[regs[k]]) !== v)) { mask |= 1 << k; vals.push(v); }
        state[k] = v;
      }
      // R13 only where the engine's frame says write it, always then (4.3).
      if (f[13] !== NO_WRITE) { mask |= 8; vals.push(f[13] & MASK[13]); }
      if (!mask) {
        if (wait && !isLoop && wait.frames < MOST_WAIT) { wait.frames++; continue; }
        wait = { wait: true, frames: 1, loop: isLoop };
        out.push(wait);
        continue;
      }
      wait = null;
      out.push({ mask: mask, vals: vals, loop: isLoop });
    }
    out.forEach(function (t) { t.size = t.wait ? 1 : 1 + t.vals.length; t.key = t.wait ? 'w' + t.frames : 's' + t.mask + ':' + t.vals.join(','); });
    return out;
  }

  function itemSize(t) {
    if (t.wait) return 1;
    var n = 1 + (t.vol >= 0 ? 1 : 0);
    if (t.tone) n += t.tone.raw ? (t.tone.lo ? 1 : 0) + (t.tone.hi ? 1 : 0) : t.tone.r ? 2 : 1;
    return n;
  }
  // The key a run's first item is looked up by: a note form without its
  // note, since a call at a pitch may move it.
  function channelKey(t) {
    if (t.wait) return 'w' + t.frames;
    var tone = '-';
    if (t.tone) tone = t.tone.raw ? 'R' + (t.tone.lo ? t.lo : '') + ':' + (t.tone.hi ? t.hi : '') : 'N' + t.tone.r;
    return t.mix + '|' + t.vol + '|' + tone;
  }

  // The bytes of one item as stored.
  function channelBytes(t) {
    if (t.wait) return [t.frames - 1];
    var code = 0x40 | (t.mix << 4);
    var b = [];
    if (t.tone) {
      if (t.tone.raw) {
        if (t.tone.lo) { code |= 1; b.push(t.lo); }
        if (t.tone.hi) { code |= 2; b.push(t.hi); }
      } else {
        code |= t.tone.r ? 5 : 4;
        b.push(t.tone.n & 0xff);
        if (t.tone.r) b.push(t.tone.r & 0xff);
      }
    }
    if (t.vol >= 0) { code |= 8; b.push(t.vol); }
    return [code].concat(b);
  }
  function sharedBytes(t) { return t.wait ? [t.frames - 1] : [0x40 | t.mask].concat(t.vals); }

  // ------------------------------------------------------------------ calls

  // Does item s, replayed `pitch` notes up, give exactly what place g needs?
  function sameChannel(s, pitch, g, table) {
    if (s.loop || g.loop) return false;
    if (s.wait || g.wait) return !!s.wait && !!g.wait && s.frames === g.frames;
    if (s.mix !== g.mix || s.vol !== g.vol) return false;
    if (!s.tone || !g.tone) return !s.tone && !g.tone;
    if (s.tone.raw) {
      return !!g.tone.raw && s.tone.lo === g.tone.lo && s.tone.hi === g.tone.hi && (!s.tone.lo || s.lo === g.lo) && (!s.tone.hi || s.hi === g.hi);
    }
    var p = table.period(s.tone.n + pitch);
    return p !== undefined && p + s.tone.r === g.P;
  }
  function sameShared(s, pitch, g) { return !s.loop && !g.loop && s.key === g.key; }

  // The pitch that makes note-form item s land on place g's period, or null.
  function pitchFor(s, at, g, table) {
    if (!s.tone || s.tone.raw || s.wait || !g.tone || g.wait) return undefined;
    var list = table.notesOf(g.P - s.tone.r);
    if (!list) return null;
    var best = null;
    for (var i = 0; i < list.length; i++) {
      var t = list[i] - (s.tone.n + at);
      if (t >= -128 && t <= 127 && (best === null || Math.abs(t) < Math.abs(best) || (Math.abs(t) === Math.abs(best) && t < best))) best = t;
    }
    return best;
  }

  function callSize(count, distance, pitch) {
    if (count > MOST_SHORT) return 4 + (pitch ? 1 : 0);
    return (distance <= MOST_NEAR ? 2 : 3) + (pitch ? 1 : 0);
  }

  // Greedy packing of the sub-streams of one kind (4.4 point 8): at each
  // place, every earlier item of the same kind whose first item fits is
  // tried as the start of a run, extended item by item while every item it
  // replays is equal to what this place needs; the run that saves most
  // bytes is written as a call. Each written item keeps what it plays:
  // exp, a list of [item, pitch].
  function packKind(lists, depth, table, pitched, across) {
    var outs = [];               // every written item of this kind, in memory order
    var byKey = {};
    var same = pitched ? function (s, p, g) { return sameChannel(s, p, g, table); } : sameShared;
    var pos = 0;
    var streams = [];
    lists.forEach(function (toks, k) {
      var first = outs.length;
      for (var i = 0; i < toks.length;) {
        var best = null;
        var list = toks[i].loop ? null : byKey[toks[i].key];
        for (var q = list ? list.length - 1 : -1; q >= 0; q--) {
          var a = list[q];
          if (!across && outs[a].stream !== k) continue;
          var shift = pitched ? null : 0;
          var ti = i;
          var cnt = 0;
          var d = 0;
          var src = 0;
          for (var b = a; b < outs.length && outs[b].stream === outs[a].stream && cnt < MOST_LONG; b++) {
            var ob = outs[b];
            if (ti + ob.exp.length > toks.length) break;
            var sh = shift;
            var ok = true;
            for (var e = 0; e < ob.exp.length; e++) {
              var s = ob.exp[e][0];
              var g = toks[ti + e];
              if (sh === null) {
                var t = pitchFor(s, ob.exp[e][1], g, table);
                if (t === null) { ok = false; break; }
                if (t !== undefined) sh = t;
              }
              if (!same(s, ob.exp[e][1] + (sh || 0), g)) { ok = false; break; }
            }
            if (!ok) break;
            if (Math.max(d, ob.depth) + 1 > depth) break;
            shift = sh;
            d = Math.max(d, ob.depth);
            src += ob.size;
            ti += ob.exp.length;
            cnt++;
            var save = src - callSize(cnt, pos - outs[a].pos, shift || 0);
            if (save > 0 && (!best || save > best.save)) best = { a: a, count: cnt, end: ti, depth: d + 1, save: save, pitch: shift || 0 };
          }
        }
        var item;
        if (best) {
          var exp = [];
          for (var x = best.a; x < best.a + best.count; x++) {
            outs[x].exp.forEach(function (p) { exp.push([p[0], p[1] + best.pitch]); });
          }
          item = { stream: k, call: best.a, count: best.count, pitch: best.pitch, depth: best.depth, exp: exp, pos: pos,
            size: callSize(best.count, pos - outs[best.a].pos, best.pitch), from: i, to: best.end };
          i = best.end;
        } else {
          item = { stream: k, lit: toks[i], depth: 0, exp: [[toks[i], 0]], pos: pos, size: toks[i].size, from: i, to: i + 1 };
          i++;
        }
        var key = toks[item.from].key;
        if (!toks[item.from].loop) (byKey[key] = byKey[key] || []).push(outs.length);
        outs.push(item);
        pos += item.size;
      }
      pos += 1;                  // its End (at most)
      streams.push({ first: first, count: outs.length - first });
    });
    return { outs: outs, streams: streams };
  }

  // ------------------------------------------------------------------ the data

  function packMixed(frames, options) {
    var o = options || {};
    var loops = o.loops !== false;
    var loopFrame = loops ? o.loopFrame || 0 : -1;
    var depth = o.depth || DEPTH_CAP;
    if (depth < 1 || depth > DEPTH_CAP) throw new RangeError('the depth is 1 to ' + DEPTH_CAP);
    var items = mixedItems(frames, { loops: loops, loopFrame: loopFrame, notes: o.notes });
    var table = o.notes ? tableOf(o.notes) : null;
    var ch = packKind(items.channels, depth, table, !!table, o.across !== false);
    var sh = packKind([items.shared], depth, null, false, true);

    // The notes reached, pitches included (5.1 point 5), and the table.
    var reached = {};
    ch.outs.forEach(function (it) {
      it.exp.forEach(function (p) {
        var s = p[0];
        if (s.tone && !s.tone.raw) reached[s.tone.n + p[1]] = true;
      });
    });
    var used = Object.keys(reached).map(Number).sort(function (a, b) { return a - b; });
    var notePart = !!table;
    var lowest = used.length ? used[0] : 0;
    var highest = used.length ? used[used.length - 1] : 0;
    var tableBytes = [];
    var values = null;
    if (notePart) {
      values = o.table12 === false ? null : twelveValues(used.map(function (n) { return { note: n, period: table.period(n) }; }), lowest);
      tableBytes.push(lowest & 0xff);
      if (values) values.forEach(function (v) { tableBytes.push(v & 0xff, v >> 8); });
      else for (var n = lowest; n <= highest; n++) { var p = table.period(n); tableBytes.push(p & 0xff, p >> 8); }
    }
    var head = loops ? 16 : 8;

    // Memory order: header, table, A, B, C, shared; each sub-stream ends
    // with its End, except B, C and shared in a song that ends (4.5.5).
    var at = head + tableBytes.length;
    var groups = [];
    ch.streams.forEach(function (s, k) { groups.push({ pack: ch, first: s.first, count: s.count, end: loops || k === 0, bytesOf: channelBytes }); });
    groups.push({ pack: sh, first: 0, count: sh.outs.length, end: loops, bytesOf: sharedBytes });
    groups.forEach(function (g) {
      g.start = at;
      g.loop = -1;
      for (var i = g.first; i < g.first + g.count; i++) {
        var it = g.pack.outs[i];
        it.at = at;
        if (it.call !== undefined) it.size = callSize(it.count, at - g.pack.outs[it.call].at, it.pitch);
        else if (it.lit.loop) g.loop = at;
        at += it.size;
      }
      if (g.end) at += 1;
    });
    if (at > 0xffff) throw new RangeError('the song data is too big for one block');
    var data = new Uint8Array(at);
    var calls = 0;
    var nearCalls = 0;
    var pitchCalls = 0;
    var crossCalls = 0;
    var deepest = 0;
    groups.forEach(function (g, k) {
      for (var i = g.first; i < g.first + g.count; i++) {
        var it = g.pack.outs[i];
        var b;
        if (it.call !== undefined) {
          var src = g.pack.outs[it.call];
          var dist = it.at - src.at;
          var t = it.pitch & 0xff;
          calls++;
          if (it.pitch) pitchCalls++;
          if (src.stream !== it.stream) crossCalls++;
          deepest = Math.max(deepest, it.depth);
          if (it.count > MOST_SHORT) b = it.pitch ? [0xfd, it.count, t, src.at & 0xff, src.at >> 8] : [0xfc, it.count, src.at & 0xff, src.at >> 8];
          else if (dist <= MOST_NEAR) { nearCalls++; b = it.pitch ? [0xdc + it.count, t, dist] : [0x9e + it.count, dist]; }
          else b = it.pitch ? [0xbd + it.count, t, src.at & 0xff, src.at >> 8] : [0x7f + it.count, src.at & 0xff, src.at >> 8];
        } else b = g.bytesOf(it.lit);
        if (b.length !== it.size) throw new Error('an item\'s size moved');
        data.set(b, it.at);
      }
      if (g.end) data[g.start + sizeOf(g)] = END;
      data[k * (loops ? 4 : 2)] = g.start & 0xff;
      data[k * (loops ? 4 : 2) + 1] = g.start >> 8;
      if (loops) {
        if (g.loop < 0) throw new Error('a sub-stream has no loop item');
        data[k * 4 + 2] = g.loop & 0xff;
        data[k * 4 + 3] = g.loop >> 8;
      }
    });
    data.set(tableBytes, head);
    return {
      data: data, loops: loops, loopFrame: loopFrame, frames: frames.length, notes: notePart, table12: !!values, values: values,
      depth: Math.max(1, deepest), head: head, lowest: lowest, highest: highest, tableBytes: tableBytes.length,
      streams: groups.map(function (g) { return { start: g.start, loop: g.loop, bytes: sizeOf(g) + (g.end ? 1 : 0) }; }),
      calls: calls, nearCalls: nearCalls, pitchCalls: pitchCalls, crossCalls: crossCalls
    };
  }
  function sizeOf(g) {
    var n = 0;
    for (var i = g.first; i < g.first + g.count; i++) n += g.pack.outs[i].size;
    return n;
  }

  // ------------------------------------------------------------------ the app's own player

  // The T-states of each path through the player (section 14), counted
  // from the instructions of src/players/mixed.asm [C: the Z80's own
  // timings, 23 December 2026] and checked equal to the Z80 core on every
  // frame of every test song (tests/players/mixed-player.test.js). Small
  // build. A path changes when the player does: the test fails until this
  // table is made again.
  var SMALL = {
    play: 32, finished: 38, setup: [31, 34, 34, 34], r7Same: 71, r7Written: 130,
    waitOn: 52, read: 78,
    item: 24, toFrame: 17, toEnd: 34,
    call: { far: 118, near: 120, farPitch: 156, nearPitch: 170, long: [176, 137], longPitch: 200 },
    near: 96, far: 80, push: 227, endLoop: 108, endStop: 20 + 387,
    wait: 39, done: 48, back: 214, empty: 43, inCall: 72,
    frame: 49, chan: 42, toneNone: 10, toneSome: 10, toneNotes: 14, raw: [0, 101, 88, 155], toNote: 19,
    note: 110, full: 63, twelve: 138, octave: 66, form4: 39, form5: 103, write: 129,
    volNone: 33, vol: 93, mix: 146,
    shared: 23, bitOff: 16, bitOn: 117
  };

  function playMixed(packed, count, build) {
    var d = packed.data;
    var timed = !!build;
    var K = SMALL;
    var word = function (at) { return d[at] | (d[at + 1] << 8); };
    var regs = new Uint8Array(16);
    for (var r = 0; r < 13; r++) regs[r] = START[r];
    var subs = [];
    for (var k = 0; k < 4; k++) subs.push({ wait: 0, pos: word(k * (packed.loops ? 4 : 2)), stack: [], pitch: 0 });
    var mixw = 0x3f;
    var mix = [0x09, 0x12, 0x24];
    var finished = false;
    var frames = [];
    var writes = [];
    var times = [];
    var deepest = 0;
    var lowest = packed.notes ? d[packed.head] : 0;
    var period = function (n) {
      var i = (n - lowest) & 0xff;
      if (packed.table12) {
        var v = word(packed.head + 1 + 2 * (i % 12));
        return ((v >> (1 + Math.floor(i / 12))) + 1) >> 1;
      }
      return word(packed.head + 1 + 2 * i);
    };
    for (var f = 0; f < count; f++) {
      var w = [];
      var T = 0;
      var out = function (reg, v) { regs[reg] = v; w.push({ reg: reg, value: v }); };
      var silence = function () {
        finished = true;
        mixw = 0x3f;
        mix = [0x09, 0x12, 0x24];
        out(7, 0x3f);
        out(8, 0);
        out(9, 0);
        out(10, 0);
      };
      if (finished) T += K.finished;
      else {
        T += K.play;
        var stopped = false;
        for (k = 0; k < 4 && !stopped; k++) {
          var s = subs[k];
          T += K.setup[k];
          if (s.wait > 0) { s.wait--; T += K.waitOn; continue; }
          T += K.read;
          var pos = s.pos;
          for (;;) {
            var c = d[pos];
            T += K.item;
            if (c < 0x40) {
              // a Wait
              s.wait = c;
              pos++;
              T += K.wait;
              break;
            }
            if (c >= 0x80 && c !== END) {
              var n;
              var t = 0;
              var run;
              var from = pos;
              if (c < 0x9f) { n = c - 0x7f; run = word(pos + 1); pos += 3; T += K.call.far + K.far; } else if (c < 0xbe) {
                n = c - 0x9e; run = from - d[pos + 1]; pos += 2; T += K.call.near + K.near;
              } else if (c < 0xdd) { n = c - 0xbd; t = d[pos + 1]; run = word(pos + 2); pos += 4; T += K.call.farPitch + K.far; } else if (c < 0xfc) {
                n = c - 0xdc; t = d[pos + 1]; run = from - d[pos + 2]; pos += 3; T += K.call.nearPitch + K.near;
              } else if (c === 0xfc) { n = d[pos + 1]; run = word(pos + 2); pos += 4; T += K.call.long[packed.notes ? 0 : 1] + K.far; } else {
                n = d[pos + 1]; t = d[pos + 2]; run = word(pos + 3); pos += 5; T += K.call.longPitch + K.far;
              }
              if (t > 127) t -= 256;
              s.stack.push({ ret: pos, left: n, pitch: s.pitch });
              deepest = Math.max(deepest, s.stack.length);
              s.pitch = (s.pitch + t) & 0xff;
              pos = run;
              T += K.push;
              continue;
            }
            if (c === END) {
              T += K.toEnd;
              if (packed.loops) { pos = word(k * 4 + 2); T += K.endLoop; continue; }
              T += K.endStop;
              silence();
              stopped = true;
              break;
            }
            // a frame item
            pos++;
            T += K.toFrame + K.frame;
            if (k < 3) {
              T += K.chan;
              var form = c & 7;
              if (!form) T += K.toneNone;
              else if (form < 4) {
                T += K.toneSome + (packed.notes ? K.toneNotes : 0) + K.raw[form];
                if (form & 1) out(2 * k, d[pos++]);
                if (form & 2) out(2 * k + 1, d[pos++]);
              } else {
                var note = d[pos++];
                var idx = (note + s.pitch - lowest) & 0xff;
                T += K.toneSome + K.toNote + K.note + (packed.table12 ? K.twelve + K.octave * Math.floor(idx / 12) : K.full);
                var p = period(note + s.pitch);
                if (form === 5) {
                  var ro = d[pos++];
                  p = (p + (ro > 127 ? ro - 256 : ro)) & 0xffff;
                  T += K.form5;
                } else T += K.form4;
                T += K.write;
                out(2 * k, p & 0xff);
                out(2 * k + 1, p >> 8);
              }
              if (c & 8) { T += K.vol; out(8 + k, d[pos++]); } else T += K.volNone;
              mix[k] = [[0, 1, 8, 9], [0, 2, 16, 18], [0, 4, 32, 36]][k][(c >> 4) & 3];
              T += K.mix;
            } else {
              T += K.shared;
              [6, 11, 12, 13].forEach(function (reg, b) {
                if (c & (1 << b)) { out(reg, d[pos++]); T += K.bitOn; } else T += K.bitOff;
              });
            }
            break;
          }
          if (stopped) break;
          // count the item off the calls it ends
          T += K.done;
          while (s.stack.length) {
            var top = s.stack[s.stack.length - 1];
            top.left--;
            if (top.left > 0) break;
            pos = top.ret;
            s.pitch = top.pitch;
            s.stack.pop();
            T += K.back;
          }
          T += s.stack.length ? K.inCall : K.empty;
          s.pos = pos;
        }
        // (The end of a song that ends leaves Play from sub-stream A.)
        if (!stopped) {
          var r7 = mix[0] | mix[1] | mix[2];
          if (r7 === mixw) T += K.r7Same;
          else { mixw = r7; out(7, r7); T += K.r7Written; }
        }
      }
      var fr = new Uint8Array(14);
      for (r = 0; r < 13; r++) fr[r] = regs[r];
      fr[13] = NO_WRITE;
      w.forEach(function (x) { if (x.reg === 13) fr[13] = x.value; });
      frames.push(fr);
      writes.push(w);
      if (timed) times.push(T);
    }
    return { frames: frames, writes: writes, times: timed ? times : null, depth: deepest };
  }

  // ------------------------------------------------------------------ the player

  // The player assembled for the song (EXP-011, 6.6 point 6): only the
  // parts its data uses, for its own deepest nesting.
  function definesOf(packed, o) {
    var d = { ORIGIN: o.origin, WORK: o.work, DEPTH: packed.depth };
    if (packed.loops) d.LOOPS = true;
    if (packed.notes) d.NOTES = true;
    if (packed.table12) d.TABLE12 = true;
    if (o.quick) d.QUICK = true;
    return d;
  }
  function mixedPlayer(packed, options) {
    var o = Object.assign({ origin: 32768 }, options || {});
    if (o.work === undefined) o.work = 0xf000;
    var made = formats.z80asm.assemble(App.players.sources.mixed, { defines: definesOf(packed, o) });
    var L = made.labels;
    var size = L.song - o.origin;
    return { bytes: made.bytes.subarray(0, size), labels: L, origin: o.origin, work: o.work, workSize: L.work_end - o.work, size: size, defines: definesOf(packed, o) };
  }

  // ------------------------------------------------------------------ one song

  function buildMixed(song, options) {
    var o = options || {};
    var machine = o.target || song.target.machine;
    var s = formats.songOnMachine(song, machine);
    var played;
    try {
      played = App.core.sequenceSong(s);
    } catch (e) {
      return { ok: false, id: 'export.spectrum.cannot', error: String(e.message || e) };
    }
    var loops = !played.playsOnce;
    var frameT = App.core.machines.machine(machine).frameT;
    var guide = (o.slow === undefined ? formats.GAME.SLOW : o.slow) * frameT;
    var notes = formats.fullNoteTable(s);
    var count = loops ? played.frames.length + 2 * (played.frames.length - played.loopFrame) : played.frames.length;
    var tries = [];
    [null, notes].forEach(function (table) {
      var forms = table ? [true, false] : [false];
      var packedNotes = null;
      forms.forEach(function (twelve) {
        if (table && !twelve && packedNotes && !packedNotes.table12) return;   // the rule failed: the full table already tried
        var packed = packMixed(played.frames, { loopFrame: played.loopFrame, loops: loops, notes: table, table12: twelve });
        if (table) packedNotes = packed;
        var player = mixedPlayer(packed, { origin: o.origin === undefined ? 32768 : o.origin, work: o.work, quick: !!o.quick });
        var run = playMixed(packed, count, { quick: !!o.quick });
        var times = run.times.slice().sort(function (a, b) { return a - b; });
        tries.push({
          packed: packed, player: player, notePart: !!table, table12: packed.table12,
          memory: player.size + packed.data.length + player.workSize, file: player.size + packed.data.length,
          slowest: times[times.length - 1], typical: times[times.length >> 1], frames: run.frames
        });
      });
    });
    var within = tries.filter(function (x) { return x.slowest <= guide; });
    var pool = within.length ? within : tries;
    pool.sort(function (a, b) { return a.memory - b.memory || a.file - b.file || a.slowest - b.slowest; });
    var best = pool[0];
    var bytes = new Uint8Array(best.player.size + best.packed.data.length);
    bytes.set(best.player.bytes, 0);
    bytes.set(best.packed.data, best.player.size);
    return {
      ok: true, target: machine, frames: played.frames, loopFrame: played.loopFrame, loops: loops, loop: played.loop,
      packed: best.packed, player: best.player, bytes: bytes, memory: best.memory, file: best.file,
      slowest: best.slowest, typical: best.typical, notePart: best.notePart, table12: best.table12,
      slow: best.slowest > guide, guide: guide, frameT: frameT,
      tries: tries.map(function (x) { return { notePart: x.notePart, table12: x.table12, memory: x.memory, file: x.file, slowest: x.slowest, depth: x.packed.depth }; })
    };
  }

  formats.MIXED = Object.freeze({ DEPTH_CAP: DEPTH_CAP, MOST_WAIT: MOST_WAIT, MOST_SHORT: MOST_SHORT, MOST_LONG: MOST_LONG, MOST_NEAR: MOST_NEAR, PATHS: Object.freeze({ small: SMALL }) });
  formats.mixedItems = mixedItems;
  formats.packMixed = packMixed;
  formats.playMixed = playMixed;
  formats.mixedPlayer = mixedPlayer;
  formats.buildMixed = buildMixed;
  formats.mixedInternals = { twelveValues: twelveValues, twelveEntry: twelveEntry, tableOf: tableOf, channelBytes: channelBytes, sharedBytes: sharedBytes };
})();
