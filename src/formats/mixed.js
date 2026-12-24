// SPDX-License-Identifier: GPL-3.0-or-later
// The mixed form (EXP-017): one data form for every Spectrum song, the
// engine's register frames written as four sub-streams (one per tone
// channel and one for the registers the channels share), each storing only
// changes, waiting over frames with no change and replaying its earlier runs
// through calls that may hold calls; a channel's tone stored as a note of the
// song's own table where that is how the value came about, so a call can
// replay a run at another pitch. Written from docs/specs/mixed-player-spec.md
// draft 0.4, sections 2 to 6, 13 and 14, and from nothing else. Not yet used
// by any export: the compact and stream forms stay what every export uses
// until the mixed player has passed the same frame tests (EXP-017).
//
//   mixedItems(frames, options) -> { channels: [places A, B, C], shared: places }
//     what every place needs (the change since the chip's state, 4.2, 4.3
//     and 4.5), before any call and before a tone form is chosen
//   packMixed(frames, options)  -> packed
//     frames   the sequencer's frames (Uint8Array(14), R13 = 0xFF for "do not write")
//     options  { loopFrame, loops, notes, table12, form6, depth, across, events }
//              loops: false for a song that ends; notes: the song's own note
//              table ({ first, periods }, fullNoteTable) for the note part,
//              or null for raw tones only; form6: false to leave tone form 6
//              out (5.1 point 6); depth: the deepest nesting allowed (1 to 8,
//              default 8); across: false to search each channel's own
//              sub-stream only (4.4 point 6); events: the event markers
//              [{ frame, value }] of a game build (section 7), each a value
//              in the shared frame item of its frame (bit 4)
//     packed   { data, loops, notes, table12, form6, volItem, events,
//                eventItems, depths, depth,
//                head, lowest, highest, streams: [{ start, loop, bytes }],
//                frames, calls, nearCalls, pitchCalls, crossCalls, volItems,
//                form6s }
//              data: the song data as it follows the player (no layout byte,
//              3.1); table12: the 12-value table (5.3) where the rule gives
//              every entry used, else the table in full; depths: each
//              sub-stream's own deepest nesting (4.4 point 4); form6 and
//              volItem: the data holds a form 6 or a volume item
//   playMixed(packed, count, build) -> { frames, writes, times, depth, stack, game }
//     the app's own player of the data (sections 4 and 6.4), count frames:
//     frames[k] is the chip after Play call k (R0 to R12 as held, R13 as
//     written or NO_WRITE), writes[k] that call's chip writes in order;
//     with build ({ prog, quick }), times[k] is the call's T-states by the
//     exact path-time model of section 14 for the Small or the Quick build
//     (game build: Play through its jump); build.fade, build.songAddr:
//     the game build with the music volume and fade, or with the song
//     address (6.1, 8); build.control(k) -> { target, speed } or null, what
//     the game writes to Volume target and Fade speed before call k;
//     build.bound: each call's T as the fade's bound over anything the
//     game may write (14). game[k] is the block's Event, Event count and
//     Volume now after call k
//   mixedPlayer(packed, options) -> { bytes, labels, origin, work, workSize, defines }
//     the player assembled for the song (EXP-011) by the app's own
//     assembler, at options.origin with its working memory at options.work;
//     options.prog: the program build (10.1), without the game block (6.1),
//     its program at the origin; with it, options.bar: the song bar's
//     address the program calls once a frame (EXP-015), and options.songAt:
//     the song's address apart from the player (compact-player-spec.md
//     15.10.4); options.quick: the Quick build (13), one reader for each
//     sub-stream; in the game build, options.fade (the music volume and
//     fade) and options.songAddr (the song address at start + 15), and the
//     event code wherever packed holds an event; gives also songAddress
//     (the address of start + 15, or null), scratch ({ from, size }, 6.3)
//     and stack
//   buildMixed(song, options) -> { ok, target, frames, loopFrame, loops, packed,
//                                  player, bytes, memory, file, slowest, typical,
//                                  notePart, tries, slow }
//     the song played for the target (128K or Pentagon) and written every
//     way 5.2 tries (raw tones; the note part with the 12-value table and
//     with the stored table, each with and without form 6; each packed with
//     calls across channels and with each channel's own sub-stream only),
//     the smallest kept by EXP-008's order (memory while playing, then
//     file), preferring one whose slowest frame is within the game-safe
//     guide (NFR-005; the program build has no limit, so memory first
//     alone). options { target, quick, prog, songAt, origin, work, slow,
//     events, fade, songAddr }: events true for the song's own event
//     markers (or a list), never in the program build; fade and songAddr
//     as for mixedPlayer, the fade's figure its bound;
//     quick, the Quick build (13) for every way tried, timed by its own
//     table; the data are the same either way; prog and songAt as for
//     mixedPlayer
//
// Readings taken here, so the player and this file agree:
//   - a channel item marks a tone written as raw bytes only where that byte
//     changed (or the loop item's complete information needs it); a note
//     form and form 6 write both bytes, so a call whose run writes one may
//     stand for a place whose own item writes raw bytes, where the period
//     is the same (4.4 point 7: equal frames), but never for a place whose
//     tone does not change;
//   - the note for a period is the nearest of the table, on a tie (or the
//     same period) the lower note number (5.1 point 1, the one rule for
//     music and effects);
//   - calls search every earlier item of the same kind (a call in B may
//     replay a run stored in A, 4.4 point 6), longest saving first, the
//     latest place on a tie;
//   - the running base of form 6 is carried through every item and call
//     as the player carries it, cleared at the song's start and at the loop
//     item (4.4 point 7, 4.5 point 2);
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
  var MOST_WAIT = 48;            // #00 to #2F
  var MOST_SHORT = 31;           // a call's count in its control byte
  var MOST_LONG = 255;           // the long form's count byte
  var MOST_NEAR = 255;           // a near call's distance back
  var DEPTH_CAP = 8;             // 4.4 point 4
  var VOLUME = 0x30;             // #30 to #3F, the volume item
  var NEXT = 0x7e;               // Next segment (banked songs, not built)
  var END = 0x7f;
  var CALL = 0x80;
  var CALL_PITCH = 0x20;
  var CALL_NEAR = 0x40;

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
        return best < 0 ? null : { n: best, r: p - periods[best] };
      }
    };
  }
  function fits(r) { return r >= -128 && r <= 127; }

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

  // ------------------------------------------------------------------ places

  // What every place needs, per sub-stream (4.2, 4.3, 4.5): a channel's
  // { wait, frames } or { mix, mixCh, vol (-1: none), tone, P, lo, hi },
  // tone null (unchanged) or { lo, hi } (which bytes changed); volItem where
  // the place takes the volume item (the volume alone changes, no buzz bit,
  // not the loop item, 4.2); a shared { wait, frames } or { mask, vals }.
  // `loop` marks the loop item (stored where it is, never replayed). `key`
  // is what a run's first item is looked up by.
  function mixedItems(frames, options) {
    var o = options || {};
    var loops = o.loops !== false;
    var loopFrame = loops ? o.loopFrame || 0 : -1;
    var table = o.notes ? tableOf(o.notes) : null;
    var end = frames.length ? frames[frames.length - 1] : null;
    var channels = [];
    for (var c = 0; c < 3; c++) channels.push(channelPlaces(frames, loopFrame, end, c, table));
    return { channels: channels, shared: sharedPlaces(frames, loopFrame, end, eventsAt(o.events, frames.length)) };
  }

  // Event markers (section 7, EXP-009): { frame: value }, each frame at most
  // once, values 1 to 255, on any frame of the song.
  function eventsAt(events, count) {
    var at = {};
    (events || []).forEach(function (e) {
      if (!(e.frame >= 0 && e.frame < count && Math.floor(e.frame) === e.frame)) throw new RangeError('an event marker is outside the song');
      if (!(e.value >= 1 && e.value <= 255 && Math.floor(e.value) === e.value)) throw new RangeError('an event marker must be 1 to 255');
      if (at[e.frame] !== undefined) throw new RangeError('two event markers on one frame');
      at[e.frame] = e.value;
    });
    return at;
  }

  // A channel's two R7 bits as a number: bit 0 tone off, bit 1 noise off.
  function mixOf(f, c) { return ((f[7] >> c) & 1) | (((f[7] >> (c + 3)) & 1) << 1); }

  function channelPlaces(frames, loopFrame, end, c, table) {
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
      var tone = ch[0] || ch[1] ? { lo: ch[0], hi: ch[1] } : null;
      var vol = ch[2] ? v[2] : -1;
      var place = { mix: m, mixCh: mixCh, vol: vol, tone: tone, P: P, lo: v[0], hi: v[1], loop: isLoop };
      place.volItem = !isLoop && !tone && !mixCh && vol >= 0 && vol < 16;
      out.push(place);
    }
    out.forEach(function (t) {
      if (t.wait) { t.key = 'w' + t.frames; return; }
      var tone = '-';
      if (t.tone) {
        var near = table ? table.nearest(t.P) : null;
        tone = near && fits(near.r) ? 'N' + near.r : 'R' + (t.tone.lo ? t.lo : '') + ':' + (t.tone.hi ? t.hi : '');
      }
      t.key = t.volItem ? 'v' + t.vol : t.mix + '|' + t.vol + '|' + tone;
      if (t.volItem) t.alt = t.mix + '|' + t.vol + '|-';
    });
    return out;
  }

  function sharedPlaces(frames, loopFrame, end, eventAt) {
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
      // An event's value after the registers' (4.3 bit 4): part of the item,
      // so a call replays it only where the place has the same value (7.4).
      if (eventAt[i] !== undefined) { mask |= 16; vals.push(eventAt[i]); }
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

  // ------------------------------------------------------------------ the two kinds of sub-stream

  // A channel sub-stream (A, B or C). Its written items: { wait, frames },
  // { volItem, vol } or { mix, vol, form, n, r, off, lo, hi } with form 0
  // (no tone), 1 to 3 (the raw bytes), 4 (a note n), 5 (a note n and its
  // offset r) or 6 (the offset off from the running base). The state each
  // sub-stream carries is the running base (5.1 point 6): the period the
  // last note form took from the table, at the pitch then in force.
  function channelKind(table, form6) {
    function literal(g, st) {
      var w;
      if (g.wait) w = { wait: true, frames: g.frames, size: 1 };
      else if (g.volItem) w = { volItem: true, vol: g.vol, size: 1 };
      else {
        w = { mix: g.mix, vol: g.vol, form: 0, lo: g.lo, hi: g.hi };
        if (g.tone) {
          var near = table ? table.nearest(g.P) : null;
          var off = st.base === undefined ? null : g.P - st.base;
          var six = form6 && off !== null && fits(off);
          // The packer's starting choice (5.1 point 1).
          if (six && near && table.period(near.n) === st.base) { w.form = 6; w.off = off; }
          else if (near && near.r === 0) { w.form = 4; w.n = near.n; w.r = 0; }
          else if (six) { w.form = 6; w.off = off; }
          else if (near && fits(near.r)) { w.form = 5; w.n = near.n; w.r = near.r; }
          else w.form = (g.tone.lo ? 1 : 0) | (g.tone.hi ? 2 : 0);
          if (w.form === 4 || w.form === 5) st.base = table.period(w.n);
        }
        w.size = 1 + (w.vol >= 0 ? 1 : 0) + [0, 1, 1, 2, 1, 2, 1][w.form];
      }
      w.loop = g.loop;
      return w;
    }
    // Does written item s, replayed `pitch` notes up from the state sim,
    // give exactly what place g needs? Carries sim's base through.
    function same(s, pitch, g, sim) {
      if (s.loop || g.loop) return false;
      if (s.wait || g.wait) return !!s.wait && !!g.wait && s.frames === g.frames;
      if (s.volItem) return !g.tone && !g.mixCh && g.vol === s.vol;
      if (s.mix !== g.mix || s.vol !== g.vol) return false;
      if (!s.form || !g.tone) return !s.form && !g.tone;
      if (s.form < 4) {
        return (s.form & 1 ? 1 : 0) === (g.tone.lo ? 1 : 0) && (s.form & 2 ? 1 : 0) === (g.tone.hi ? 1 : 0) &&
          (!(s.form & 1) || s.lo === g.lo) && (!(s.form & 2) || s.hi === g.hi);
      }
      if (s.form === 6) return sim.base !== undefined && sim.base + s.off === g.P;
      var p = table.period(s.n + pitch);
      if (p === undefined || p + s.r !== g.P) return false;
      sim.base = p;
      return true;
    }
    // The pitch that makes note-form item s, replayed at `at`, land on
    // place g's period: a number, null (none), or undefined (s is not a
    // note form, so it fixes no pitch).
    function pitchFor(s, at, g) {
      if (s.wait || s.volItem || (s.form !== 4 && s.form !== 5) || g.wait || !g.tone) return undefined;
      var list = table.notesOf(g.P - s.r);
      if (!list) return null;
      var best = null;
      for (var i = 0; i < list.length; i++) {
        var t = list[i] - (s.n + at);
        if (fits(t) && (best === null || Math.abs(t) < Math.abs(best) || (Math.abs(t) === Math.abs(best) && t < best))) best = t;
      }
      return best;
    }
    return {
      pitched: !!table, literal: literal, same: same, pitchFor: pitchFor,
      start: function () { return { base: undefined }; },
      copy: function (st) { return { base: st.base }; }
    };
  }

  // The shared sub-stream: an item is what it writes, and nothing carries.
  var sharedKind = {
    pitched: false,
    literal: function (g) { return g; },
    same: function (s, pitch, g) { return !s.loop && !g.loop && s.key === g.key; },
    pitchFor: function () { return undefined; },
    start: function () { return {}; },
    copy: function (st) { return st; }
  };

  // ------------------------------------------------------------------ calls

  // Bytes of a call (4.1): the control byte, the count byte in the long
  // form, the notes byte at a pitch, then the distance or the offset.
  function callSize(count, distance, pitch) {
    return 1 + (count > MOST_SHORT ? 1 : 0) + (pitch ? 1 : 0) + (distance <= MOST_NEAR ? 1 : 2);
  }

  // Greedy packing of the sub-streams of one kind (4.4 point 8): at each
  // place, every earlier item of the same kind whose first item fits is
  // tried as the start of a run, extended item by item while every item it
  // replays gives what this place needs; the run that saves most bytes is
  // written as a call. Each written item keeps what it plays: exp, a list
  // of [written item, pitch].
  function packKind(lists, depth, kind, across) {
    var outs = [];               // every written item of this kind, in memory order
    var byKey = {};
    var pos = 0;
    var streams = [];
    lists.forEach(function (toks, k) {
      var first = outs.length;
      var st = kind.start();
      for (var i = 0; i < toks.length;) {
        var g0 = toks[i];
        if (g0.loop) st = kind.start();      // the running base cleared at the loop item
        var best = null;
        var cands = g0.loop ? [] : candidates(byKey, g0);
        for (var q = 0; q < cands.length; q++) {
          var a = cands[q];
          if (!across && outs[a].stream !== k) continue;
          var shift = kind.pitched ? null : 0;
          var sim = kind.copy(st);
          var ti = i;
          var cnt = 0;
          var d = 0;
          var src = 0;
          for (var b = a; b < outs.length && outs[b].stream === outs[a].stream && cnt < MOST_LONG; b++) {
            var ob = outs[b];
            if (ti + ob.exp.length > toks.length) break;
            var sh = shift;
            var s2 = kind.copy(sim);
            var ok = true;
            for (var e = 0; e < ob.exp.length; e++) {
              var s = ob.exp[e][0];
              var g = toks[ti + e];
              if (sh === null) {
                var t = kind.pitchFor(s, ob.exp[e][1], g);
                if (t === null) { ok = false; break; }
                if (t !== undefined) sh = t;
              }
              if (!kind.same(s, ob.exp[e][1] + (sh || 0), g, s2)) { ok = false; break; }
            }
            if (!ok) break;
            if (Math.max(d, ob.depth) + 1 > depth) break;
            shift = sh;
            sim = s2;
            d = Math.max(d, ob.depth);
            src += ob.size;
            ti += ob.exp.length;
            cnt++;
            var save = src - callSize(cnt, pos - outs[a].pos, shift || 0);
            if (save > 0 && (!best || save > best.save)) best = { a: a, count: cnt, end: ti, depth: d + 1, save: save, pitch: shift || 0, sim: sim };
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
          st = best.sim;
          i = best.end;
        } else {
          var lit = kind.literal(toks[i], st);
          item = { stream: k, lit: lit, depth: 0, exp: [[lit, 0]], pos: pos, size: lit.size, from: i, to: i + 1 };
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
  // The written items a run may start from for place g, latest first: those
  // first written for a place like g, and for a volume-item place also those
  // of a frame item with the same mixer bits and volume (4.4 point 7).
  function candidates(byKey, g) {
    var list = byKey[g.key] || [];
    if (g.alt && byKey[g.alt]) {
      var seen = {};
      list = list.concat(byKey[g.alt]).filter(function (n) { if (seen[n]) return false; seen[n] = true; return true; });
      list.sort(function (x, y) { return x - y; });
    }
    return list.slice().reverse();
  }

  // ------------------------------------------------------------------ the bytes

  // One channel item as stored (4.1, 4.2).
  function channelBytes(t) {
    if (t.wait) return [t.frames - 1];
    if (t.volItem) return [VOLUME + t.vol];
    var code = 0x40 | (t.mix & 1) | ((t.mix & 2) << 2) | ((t.form & 3) << 1) | ((t.form & 4) << 3);
    var b = [];
    if (t.form === 1 || t.form === 3) b.push(t.lo);
    if (t.form === 2 || t.form === 3) b.push(t.hi);
    if (t.form === 4 || t.form === 5) b.push(t.n & 0xff);
    if (t.form === 5) b.push(t.r & 0xff);
    if (t.form === 6) b.push(t.off & 0xff);
    if (t.vol >= 0) { code |= 0x10; b.push(t.vol); }
    return [code].concat(b);
  }
  function sharedBytes(t) { return t.wait ? [t.frames - 1] : [0x40 | t.mask].concat(t.vals); }
  function callBytes(it, src, dist) {
    var long = it.count > MOST_SHORT;
    var b = [CALL | (long ? 0 : it.count) | (it.pitch ? CALL_PITCH : 0) | (dist <= MOST_NEAR ? CALL_NEAR : 0)];
    if (long) b.push(it.count);
    if (it.pitch) b.push(it.pitch & 0xff);
    if (dist <= MOST_NEAR) b.push(dist);
    else b.push(src.at & 0xff, src.at >> 8);
    return b;
  }

  // ------------------------------------------------------------------ the data

  function packMixed(frames, options) {
    var o = options || {};
    var loops = o.loops !== false;
    var loopFrame = loops ? o.loopFrame || 0 : -1;
    var depth = o.depth || DEPTH_CAP;
    if (depth < 1 || depth > DEPTH_CAP) throw new RangeError('the depth is 1 to ' + DEPTH_CAP);
    var items = mixedItems(frames, { loops: loops, loopFrame: loopFrame, notes: o.notes, events: o.events });
    var table = o.notes ? tableOf(o.notes) : null;
    var ch = packKind(items.channels, depth, channelKind(table, !!table && o.form6 !== false), o.across !== false);
    var sh = packKind([items.shared], depth, sharedKind, true);

    // The notes reached, pitches included (5.1 point 5), and the table.
    var reached = {};
    var volItems = 0;
    var form6s = 0;
    var eventItems = 0;
    sh.outs.forEach(function (it) { if (it.lit && it.lit.mask & 16) eventItems++; });
    ch.outs.forEach(function (it) {
      it.exp.forEach(function (p) {
        var s = p[0];
        if (s.form === 4 || s.form === 5) reached[s.n + p[1]] = true;
      });
      if (it.lit && it.lit.volItem) volItems++;
      if (it.lit && it.lit.form === 6) form6s++;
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
      g.depth = 0;
      for (var i = g.first; i < g.first + g.count; i++) {
        var it = g.pack.outs[i];
        it.at = at;
        if (it.call !== undefined) it.size = callSize(it.count, at - g.pack.outs[it.call].at, it.pitch);
        else if (it.lit.loop) g.loop = at;
        g.depth = Math.max(g.depth, it.depth);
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
    groups.forEach(function (g, k) {
      for (var i = g.first; i < g.first + g.count; i++) {
        var it = g.pack.outs[i];
        var b;
        if (it.call !== undefined) {
          var src = g.pack.outs[it.call];
          var dist = it.at - src.at;
          calls++;
          if (it.pitch) pitchCalls++;
          if (src.stream !== it.stream) crossCalls++;
          if (dist <= MOST_NEAR) nearCalls++;
          b = callBytes(it, src, dist);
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
    var depths = groups.map(function (g) { return g.depth; });
    return {
      data: data, loops: loops, loopFrame: loopFrame, frames: frames.length, notes: notePart, table12: !!values, values: values,
      form6: form6s > 0, volItem: volItems > 0, events: eventItems > 0, eventItems: eventItems, depths: depths, depth: Math.max.apply(null, depths),
      head: head, lowest: lowest, highest: highest, tableBytes: tableBytes.length,
      streams: groups.map(function (g) { return { start: g.start, loop: g.loop, bytes: sizeOf(g) + (g.end ? 1 : 0), depth: g.depth }; }),
      calls: calls, nearCalls: nearCalls, pitchCalls: pitchCalls, crossCalls: crossCalls, volItems: volItems, form6s: form6s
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
  // build. Pairs are [raw tones, the note part]. A path changes when the
  // player does: the test fails until this table is made again.
  var SMALL = {
    play: 32, finished: 38, jump: 10, setup: [31, 34, 34, 34], r7Same: 75, r7Written: 134,
    waitOn: 52, read: 78,
    item: 24, volTest: 17, toFrame: 17, toEnd: 17,
    call: 37, short: 12, long: 20, count: 13, flat: 27, pitch: 39, near: 111, far: 100, push: [190, 227],
    endLoop: 108, endStop: 338,
    wait: 39, volItem: 88, done: 48, back: [166, 214], empty: [39, 43], inCall: [62, 72],
    frame: 49, chan: 35, rawTest: 15, noteTest: 20, form6Test: 18, raw: [38, 105, 92, 159],
    note: 99, full: 63, twelve: 138, octave: 66, pop: 10, baseSet: 75, form4: 33, form5: 97, write: 139, form6: 139,
    volNone: 33, vol: 93, mix: 75,
    shared: 23, bitOff: 16, bitOn: 117,
    // The game build's parts (6.1, 7, 8) [C: 24 December 2026]: an event
    // bit not set and set; the song address read where the song is (a far
    // call, a loop's End, the table's entries); a volume through the fade.
    evOff: 16, evOn: 58, addrFar: 10, addrEnd: 28, addrFull: 10, addrTwelve: 6, volFade: 184, volItemFade: 191
  };
  // The Quick build (13): one reader for each sub-stream, its state at fixed
  // addresses; counted the same way [C: 24 December 2026]. setup is the
  // reader's own first three instructions; the volume item's test sits in a
  // channel's frame item (a call, an End and the shared sub-stream pass it
  // by); note and form6 hold the push of the control byte and, for a note,
  // the form 5 test.
  var QUICK = {
    play: 32, finished: 38, jump: 10, setup: [21, 21, 21, 21], r7Same: 75, r7Written: 134,
    waitOn: 28, read: 32,
    item: 24, volTest: 17, toFrame: 17, toEnd: 17,
    call: 25, short: 12, long: 20, count: 13, flat: 27, pitch: 39, near: 71, far: 92, push: [115, 158],
    endLoop: 51, endStop: 328,
    wait: 29, volItem: 75, done: 36, back: [96, 134], empty: [23, 23], inCall: [41, 47],
    frame: 20, chan: 0, rawTest: 18, noteTest: 18, form6Test: 18, raw: [40, 93, 93, 146],
    note: 87, full: 67, twelve: 130, octave: 66, pop: 0, baseSet: 16, form4: 12, form5: 47, write: 120, form6: 77,
    volNone: 20, vol: 73, mix: 24,
    shared: 0, bitOff: 20, bitOn: 73,
    evOff: 20, evOn: 62, addrFar: 6, addrEnd: 47, addrFull: 10, addrTwelve: 6, volFade: 107, volItemFade: 105
  };
  // The music volume and fade (section 8), the same code in both builds
  // [C: 24 December 2026]: Play's test of Finished as a jump (+5), and once
  // Finished the fade's step alone (27 + the step); after the sub-streams
  // the call of the step (17), then the rewrite of R8 to R10 where Volume
  // now moved (333 + its three lowerings) or the call not taken (10). The
  // step: 49 to the test (51 with a target above 15), then 34 at the
  // target, 69 jumping to it, 99 counting, 133 a step up, 145 a step down.
  // A volume lowered: 54, 62 where it reaches 0, 56 with the buzz bit, 64
  // with the buzz bit at Volume now 0. The bound for the exporter's
  // figure (14): every lowering at 64, every frame a step down from a
  // target above 15 and the rewrite.
  var FADE = { play: 5, finished: 27, call: 17, rewrite: 333, kept: 10, pre: 49, preHigh: 51, at: 34, jump: 69, count: 99, up: 133, down: 145,
    lower: 54, floor: 62, buzz: 56, buzzOff: 64 };
  // The program build's own frame (10.1), outside Play and the song bar,
  // from the HALT's end to the next HALT: call play 17; ld a,(finished) 13,
  // or a 4, jr nz 7; xor a 4, in a,(#FE) 11, cpl 4, and #1F 7, ret 10; the
  // loop's jr 12, call 17, ei 4, halt 4 (the interrupt itself is the
  // machine's); the bar's call 17 more (EXP-015).
  var PROGRAM = { frame: 114, barCall: 17 };
  // The most stack Start, Play or Stop uses in any build, the return
  // address included: Start's own state step (6.2) [M: test 15].
  var STACK = 8;

  function playMixed(packed, count, build) {
    var d = packed.data;
    var timed = !!build;
    var quick = !!(build && build.quick);
    var prog = !!(build && build.prog);
    // The game build's parts: the event code where the data holds an event
    // item, the fade where asked, the song address where asked (6.1, 7, 8).
    var events = !prog && !!packed.events;
    var fade = !prog && !!(build && build.fade);
    var addr = !prog && !!(build && build.songAddr);
    var bound = !!(build && build.bound);
    var control = build && build.control;
    var ev = 0;
    var evCount = 0;
    var V = 15;
    var target = 15;
    var speed = 0;
    var fadec = 0;
    var mv = [0, 0, 0];
    var game = [];
    var lowered = function (v) {
      var x;
      var t;
      if (v & 16) { x = V > 0 ? v : 0; t = V > 0 ? FADE.buzz : FADE.buzzOff; } else { x = Math.max(0, v + V - 15); t = v + V - 15 >= 0 ? FADE.lower : FADE.floor; }
      return { value: x, T: bound ? FADE.buzzOff : t };
    };
    var step = function () {
      var to = target > 15 ? 15 : target;
      var t = target < 16 ? FADE.pre : FADE.preHigh;
      var moved = true;
      if (to === V) { fadec = 0; moved = false; t += FADE.at; } else if (speed === 0) { V = to; t += FADE.jump; } else {
        var n = (fadec + 1) & 0xff;
        if (n < speed) { fadec = n; moved = false; t += FADE.count; } else {
          fadec = 0;
          if (to > V) { V++; t += FADE.up; } else { V--; t += FADE.down; }
        }
      }
      return { moved: moved, T: bound ? FADE.preHigh + FADE.down : t };
    };
    var K = quick ? QUICK : SMALL;
    var nb = packed.notes ? 1 : 0;
    var word = function (at) { return d[at] | (d[at + 1] << 8); };
    var regs = new Uint8Array(16);
    for (var r = 0; r < 13; r++) regs[r] = START[r];
    var subs = [];
    for (var k = 0; k < 4; k++) subs.push({ wait: 0, pos: word(k * (packed.loops ? 4 : 2)), stack: [], pitch: 0 });
    var mixw = 0x3f;
    var mix = [9, 9, 9];
    var base = [0, 0, 0];
    var finished = false;
    var frames = [];
    var writes = [];
    var times = [];
    var deepest = [0, 0, 0, 0];
    var lowest = packed.notes ? d[packed.head] : 0;
    var period = function (n) {
      var i = (n - lowest) & 0xff;
      if (packed.table12) {
        var v = word(packed.head + 1 + 2 * (i % 12));
        return ((v >> (1 + Math.floor(i / 12))) + 1) >> 1;
      }
      return word(packed.head + 1 + 2 * i);
    };
    var jump = build && build.prog ? 0 : K.jump;
    for (var f = 0; f < count; f++) {
      var w = [];
      var T = 0;
      var out = function (reg, v) { regs[reg] = v; w.push({ reg: reg, value: v }); };
      // What the game writes before this Play call (Volume target, Fade speed).
      var asked = control ? control(f) : null;
      if (asked) { if (asked.target !== undefined) target = asked.target; if (asked.speed !== undefined) speed = asked.speed; }
      if (finished && fade) T += jump + FADE.finished + step().T;
      else if (finished) T += K.finished - K.jump + jump;
      else {
        T += K.play - K.jump + jump + (fade ? FADE.play : 0);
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
            if (c < VOLUME) {
              // a Wait
              s.wait = c;
              pos++;
              T += K.wait;
              break;
            }
            // Small tests for the volume item before every other item; Quick
            // in a channel's frame item only.
            if (packed.volItem && (!quick || (k < 3 && c < NEXT))) T += K.volTest;
            if (c < 0x40) {
              // a volume item: this channel's volume, nothing else
              pos++;
              if (fade) {
                var lv = lowered(c & 15);
                mv[k] = c & 15;
                out(8 + k, lv.value);
                T += K.volItemFade + lv.T + (quick ? K.toFrame : 0);
              } else {
                out(8 + k, c & 15);
                T += K.volItem + (quick ? K.toFrame : 0);
              }
              break;
            }
            T += K.toFrame;
            if (c >= NEXT) {
              T += K.toEnd;
              if (c >= CALL) {
                var n = c & 31;
                var t = 0;
                var from = pos;
                pos++;
                T += K.call;
                if (n) T += K.short;
                else { n = d[pos++]; T += K.long; }
                T += K.count;
                if (packed.notes) {
                  if (c & CALL_PITCH) { t = d[pos++]; T += K.pitch; } else T += K.flat;
                }
                var run;
                if (c & CALL_NEAR) { run = from - d[pos++]; T += K.near; } else { run = word(pos); pos += 2; T += K.far + (addr ? K.addrFar : 0); }
                if (t > 127) t -= 256;
                s.stack.push({ ret: pos, left: n, pitch: s.pitch });
                deepest[k] = Math.max(deepest[k], s.stack.length);
                s.pitch = (s.pitch + t) & 0xff;
                pos = run;
                T += K.push[nb];
                continue;
              }
              // End (Next segment is not in this build)
              if (packed.loops) { pos = word(k * 4 + 2); T += K.endLoop + (addr ? K.addrEnd : 0); continue; }
              T += K.endStop;
              finished = true;
              out(8, 0);
              out(9, 0);
              out(10, 0);
              mix = [9, 9, 9];
              stopped = true;
              break;
            }
            // a frame item
            pos++;
            T += K.frame;
            if (k < 3) {
              T += K.chan;
              if (packed.notes) T += c & 0x20 ? K.noteTest : K.rawTest;
              var form = ((c >> 1) & 3) | ((c >> 3) & 4);
              if (form < 4) {
                T += K.raw[form];
                if (form & 1) out(2 * k, d[pos++]);
                if (form & 2) out(2 * k + 1, d[pos++]);
              } else {
                var p;
                if (packed.form6) T += K.form6Test;
                if (form === 6) {
                  var off = d[pos++];
                  p = (base[k] + (off > 127 ? off - 256 : off)) & 0xffff;
                  T += K.form6;
                } else {
                  var note = d[pos++];
                  var idx = (note + s.pitch - lowest) & 0xff;
                  T += K.note + (packed.table12 ? K.twelve + K.octave * Math.floor(idx / 12) : K.full) + K.pop + (addr ? (packed.table12 ? K.addrTwelve : K.addrFull) : 0);
                  p = period(note + s.pitch);
                  if (packed.form6) { base[k] = p; T += K.baseSet; }
                  if (form === 5) {
                    var ro = d[pos++];
                    p = (p + (ro > 127 ? ro - 256 : ro)) & 0xffff;
                    T += K.form5;
                  } else T += K.form4;
                }
                T += K.write;
                out(2 * k, p & 0xff);
                out(2 * k + 1, p >> 8);
              }
              if (c & 0x10 && fade) {
                var fv = lowered(d[pos]);
                mv[k] = d[pos++];
                out(8 + k, fv.value);
                T += K.volFade + fv.T;
              } else if (c & 0x10) { T += K.vol; out(8 + k, d[pos++]); } else T += K.volNone;
              mix[k] = c & 9;
              T += K.mix;
            } else {
              T += K.shared;
              [6, 11, 12, 13].forEach(function (reg, b) {
                if (c & (1 << b)) { out(reg, d[pos++]); T += K.bitOn; } else T += K.bitOff;
              });
              // an event (section 7): its value in Event, Event count one up
              if (events && c & 16) { ev = d[pos++]; evCount = (evCount + 1) & 0xff; T += K.evOn; } else if (events) T += K.evOff;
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
            T += K.back[nb];
          }
          T += s.stack.length ? K.inCall[nb] : K.empty[nb];
          s.pos = pos;
        }
        // The fade's step, and where Volume now moved, R8 to R10 again (8.2);
        // not in the Play call that reads a song's End.
        if (fade && !stopped) {
          var st = step();
          T += FADE.call + st.T;
          if (st.moved || bound) {
            T += FADE.rewrite;
            for (var ch3 = 0; ch3 < 3; ch3++) { var rv = lowered(mv[ch3]); out(8 + ch3, rv.value); T += rv.T; }
          } else T += FADE.kept;
        }
        // The R7 step, after the four sub-streams or the end of a song
        // that ends (6.4, 4.5.5).
        var r7 = mix[0] + 2 * (mix[1] + 2 * mix[2]);
        if (r7 === mixw) T += K.r7Same;
        else { mixw = r7; out(7, r7); T += K.r7Written; }
      }
      var fr = new Uint8Array(14);
      for (r = 0; r < 13; r++) fr[r] = regs[r];
      fr[13] = NO_WRITE;
      w.forEach(function (x) { if (x.reg === 13) fr[13] = x.value; });
      frames.push(fr);
      writes.push(w);
      game.push({ event: ev, count: evCount, volumeNow: V });
      if (timed) times.push(T);
    }
    return { frames: frames, writes: writes, times: timed ? times : null, depth: Math.max.apply(null, deepest), depths: deepest, game: game };
  }

  // ------------------------------------------------------------------ the player

  // The player assembled for the song (EXP-011, 6.6 point 6): only the
  // parts its data uses, each sub-stream at its own deepest nesting.
  function definesOf(packed, o) {
    var dd = packed.depths || [packed.depth, packed.depth, packed.depth, packed.depth];
    var d = { ORIGIN: o.origin, WORK: o.work, DEPTHA: dd[0], DEPTHB: dd[1], DEPTHC: dd[2], DEPTHS: dd[3] };
    if (packed.loops) d.LOOPS = true;
    if (packed.notes) d.NOTES = true;
    if (packed.table12) d.TABLE12 = true;
    if (packed.notes && packed.form6) d.FORM6 = true;
    if (packed.volItem) d.VOLITEM = true;
    if (o.prog) d.PROG = true;
    if (o.quick) d.QUICK = true;
    if (o.prog && o.bar !== undefined && o.bar !== null) d.BAR = o.bar;
    if (o.prog && o.songAt !== undefined && o.songAt !== null) d.SONG_AT = o.songAt;
    // The game build's parts (6.1, 7, 8): each only where it is used
    // (EXP-011, game-extras.md 4); the program build has none (7.5).
    if (!o.prog && packed.events) d.EVENTS = true;
    if (!o.prog && o.fade) d.VOLUME = true;
    if (!o.prog && o.songAddr) d.SONG_ADDR = true;
    return d;
  }
  function mixedPlayer(packed, options) {
    var o = Object.assign({ origin: 32768 }, options || {});
    if (o.work === undefined) o.work = 0xf000;
    var made = formats.z80asm.assemble(App.players.sources.mixed, { defines: definesOf(packed, o) });
    var L = made.labels;
    var size = L.player_end - o.origin;
    return { name: 'mixed', bytes: made.bytes.subarray(0, size), labels: L, origin: o.origin, work: o.work, workSize: L.work_end - o.work, size: size, defines: definesOf(packed, o),
      program: o.prog ? L.program : null, start: o.prog ? L.start : L.game_start, play: o.prog ? L.play : L.game_play, stop: o.prog ? L.stop : L.game_stop,
      // The song address at start + 15 (6.1), where the build has it.
      songAddress: L.song_address === undefined ? null : L.song_address,
      // The scratch bytes lent to the game between Play calls (6.3): one range.
      scratch: { from: L.SCRATCH, size: L.SCRATCH_END - L.SCRATCH },
      // The most stack Start, Play or Stop uses, the return address
      // included [M: tests/players/mixed-game.test.js, 24 December 2026].
      stack: STACK };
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
    var tryOne = function (way) {
      var packed = packMixed(played.frames, { loopFrame: played.loopFrame, loops: loops, notes: way.notes ? notes : null, table12: way.table12, form6: way.form6, across: way.across,
        events: o.prog ? null : Array.isArray(o.events) ? o.events : o.events ? played.events : null });
      var player = mixedPlayer(packed, { origin: o.origin === undefined ? 32768 : o.origin, work: o.work, quick: !!o.quick, prog: !!o.prog, songAt: o.songAt,
        fade: !!o.fade, songAddr: !!o.songAddr });
      // With the fade the figure is the bound over every Volume target and
      // Fade speed the game may write (14).
      var run = playMixed(packed, count, { prog: !!o.prog, quick: !!o.quick, fade: !!o.fade, songAddr: !!o.songAddr, bound: !!o.fade });
      var times = run.times.slice().sort(function (a, b) { return a - b; });
      tries.push({
        packed: packed, player: player, notePart: !!way.notes, table12: packed.table12, form6: packed.form6, across: way.across,
        memory: player.size + packed.data.length + player.workSize, file: player.size + packed.data.length,
        slowest: times[times.length - 1], typical: times[times.length >> 1], frames: run.frames
      });
      return packed;
    };
    [true, false].forEach(function (across) {
      tryOne({ notes: false, across: across });
      [true, false].forEach(function (form6) {
        var twelve = tryOne({ notes: true, table12: true, form6: form6, across: across });
        if (twelve.table12) tryOne({ notes: true, table12: false, form6: form6, across: across });   // where the rule failed, the stored table was the one tried
      });
    });
    // The program build (the .tap, music to listen to) has no processor
    // limit (NFR-005): memory first alone.
    var within = o.prog ? tries : tries.filter(function (x) { return x.slowest <= guide; });
    var pool = within.length ? within : tries;
    pool.sort(function (a, b) { return a.memory - b.memory || a.file - b.file || a.slowest - b.slowest; });
    var best = pool[0];
    var bytes = new Uint8Array(best.player.size + best.packed.data.length);
    bytes.set(best.player.bytes, 0);
    bytes.set(best.packed.data, best.player.size);
    return {
      ok: true, target: machine, frames: played.frames, loopFrame: played.loopFrame, loops: loops, loop: played.loop, events: played.events,
      packed: best.packed, player: best.player, bytes: bytes, memory: best.memory, file: best.file,
      slowest: best.slowest, typical: best.typical, notePart: best.notePart, table12: best.table12, form6: best.form6, across: best.across,
      slow: best.slowest > guide, guide: guide, frameT: frameT,
      tries: tries.map(function (x) {
        return { notePart: x.notePart, table12: x.table12, form6: x.form6, across: x.across, memory: x.memory, file: x.file, player: x.player.size, slowest: x.slowest, typical: x.typical, depths: x.packed.depths };
      })
    };
  }

  formats.MIXED = Object.freeze({ DEPTH_CAP: DEPTH_CAP, MOST_WAIT: MOST_WAIT, MOST_SHORT: MOST_SHORT, MOST_LONG: MOST_LONG, MOST_NEAR: MOST_NEAR,
    END: END, NEXT: NEXT, VOLUME: VOLUME, PATHS: Object.freeze({ small: SMALL, quick: QUICK, program: PROGRAM, fade: FADE }), STACK: STACK });
  formats.mixedItems = mixedItems;
  formats.packMixed = packMixed;
  formats.playMixed = playMixed;
  formats.mixedPlayer = mixedPlayer;
  formats.buildMixed = buildMixed;
  formats.mixedInternals = { twelveValues: twelveValues, twelveEntry: twelveEntry, tableOf: tableOf, channelBytes: channelBytes, sharedBytes: sharedBytes, callBytes: callBytes };
})();
