// SPDX-License-Identifier: GPL-3.0-or-later
// The mixed form (EXP-017): one data form for every Spectrum song, the
// engine's register frames written as four sub-streams (one per tone
// channel and one for the registers the channels share), each storing only
// changes, waiting over frames with no change and replaying its earlier runs
// through calls that may hold calls; a channel's tone stored as a note of the
// song's own table where that is how the value came about, so a call can
// replay a run at another pitch. Written from docs/specs/mixed-player-spec.md
// draft 0.4, sections 2 to 6, 9, 12 to 14, and from nothing else. Not yet used
// by any export: the compact and stream forms stay what every export uses
// until the mixed player has passed the same frame tests (EXP-017).
//
//   mixedItems(frames, options) -> { channels: [places A, B, C], shared: places }
//     what every place needs (the change since the chip's state, 4.2, 4.3
//     and 4.5), before any call and before a tone form is chosen
//   packMixed(frames, options)  -> packed
//     frames   the sequencer's frames (Uint8Array(14), R13 = 0xFF for "do not write")
//     options  { loopFrame, loops, notes, table12, form6, depth, across, events, reach }
//              loops: false for a song that ends; notes: the song's own note
//              table ({ first, periods }, fullNoteTable) for the note part,
//              or null for raw tones only; form6: false to leave tone form 6
//              out (5.1 point 6); depth: the deepest nesting allowed (1 to 8,
//              default 8); across: false to search each channel's own
//              sub-stream only (4.4 point 6); events: the event markers
//              [{ frame, value }] of a game build (section 7), each a value
//              in the shared frame item of its frame (bit 4); reach:
//              the notes an effect bank's note forms reach (packEffects),
//              which the table holds as well; banked (true, or the bytes
//              a segment may hold, for tests) or cuts (the cut frames):
//              the banked form of section 9, cut where each segment fills
//              a bank, each segment packed on its own (no call crosses a
//              cut, no Wait runs across one, the running base cleared)
//     packed   { data, loops, notes, table12, form6, volItem, events,
//                eventItems, depths, depth,
//                head, lowest, highest, streams: [{ start, loop, bytes }],
//                frames, calls, nearCalls, pitchCalls, crossCalls, volItems,
//                form6s }
//              data: the song data as it follows the player (no layout byte,
//              3.1); table12: the 12-value table (5.3) where the rule gives
//              every entry used, else the table in full; depths: each
//              sub-stream's own deepest nesting (4.4 point 4); form6 and
//              volItem: the data holds a form 6 or a volume item; tableAt
//              where the note table is. Banked: data is the main part
//              (the header, the bank table, the note table), segments the
//              segments' bytes, each read at #C000 (segment 1 on with its
//              own four starts first), segmentStreams each segment's four
//              sub-streams, banks each one's bank, loopSegment, cuts; more
//              than five segments throws a RangeError, id export.too-long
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
//     Volume now after call k; segs[k] the segment paged in after it (a
//     banked song); early, form 6 items read before their sub-stream's
//     first note form since the start, a cut or the loop (0 for every song
//     the packer writes); with build.trace, at[k] the four positions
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
//   packEffects(effects, { depth, notes, form6, pitch }) -> { bytes, count, hiss, depths,
//                volItem, effects, calls, notes, form6, form6s, pitch, reach }
//     the effect bank of section 12.2 for song.effects, packed by the same
//     packer, its calls inside the bank to `depth` levels (0 to 2): raw
//     tones, or with notes (the song's table) note forms where exact, and
//     pitch[k] { low, high } effect k of changeable pitch (12.1 point 3);
//     reach: the notes it reaches at every shift; mixedPlayer and playMixed take
//     options.effects { bank, lists (mixedEffectList), channel } for the
//     Small game build with effects, and playMixed effects.calls(k), the
//     game's Effect numbers, or { n, b } with the shift B, (or 'stop')
//     before Play call k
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
//     contended, events, fade, songAddr }: slow, the limit as a share of a
//     frame (default the game build's 15%); contended(slowestT, { player,
//     data, work }) -> the T-states contended memory adds where the game
//     build puts a way of those sizes (14 point 4), so each way is judged
//     against the limit by its slowest frame with them (bound; contendedT
//     in the result and each try); events true for the song's own event
//     markers (or a list), never in the program build; fade and songAddr
//     as for mixedPlayer, the fade's figure its bound;
//     quick, the Quick build (13) for every way tried, timed by its own
//     table; the data are the same either way; prog and songAt as for
//     mixedPlayer; with effects, instruments [{ id, sample, note, length,
//     ... }] (song instruments recorded as effects, SND-006) and pitch
//     { [effect id]: { low, high } } (effects of changeable pitch), both
//     through src/core/effect-notes.js; banked (with prog): every way in
//     the banked form (section 9), export.too-long where none fits;
//     export.form-cannot with values.reason (stand-in ids until worded)
//     'banked-quick' or 'banked-apart' for banks in the Quick build or
//     with the song apart, 'quick-effects' for effects in the Quick build
//   mixedCannot(reason, nearest) -> that refusal, nearest the form named
//     (default the mixed form's Small build)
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
  var NEXT = 0x7e;               // Next segment (banked songs, section 9)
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
      nearest: function (p) { return App.core.nearestNote(periods, p); }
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
    // A banked song's cut frames (9.4): no Wait runs across one.
    var cutAt = {};
    (o.cuts || []).forEach(function (f) { cutAt[f] = true; });
    var channels = [];
    for (var c = 0; c < 3; c++) channels.push(channelPlaces(frames, loopFrame, end, c, table, false, cutAt));
    return { channels: channels, shared: sharedPlaces(frames, loopFrame, end, eventsAt(o.events, frames.length), cutAt) };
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

  // fresh: nothing is known of the chip before the first frame (an
  // effect's start, 12.1 point 1), so the first item marks everything.
  // cutAt: the cut frames of a banked song, where a Wait is cut (9.4).
  // Every place keeps the frame it starts on.
  function channelPlaces(frames, loopFrame, end, c, table, fresh, cutAt) {
    var cut = cutAt || {};
    var regs = [2 * c, 2 * c + 1, 8 + c];
    var state = fresh ? [-1, -1, -1] : [START[regs[0]], START[regs[1]], START[regs[2]]];
    var mix = fresh ? -1 : 3;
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
        if (wait && !isLoop && !cut[i] && wait.frames < MOST_WAIT) { wait.frames++; continue; }
        wait = { wait: true, frames: 1, loop: isLoop, frame: i };
        out.push(wait);
        continue;
      }
      wait = null;
      var P = v[0] | (v[1] << 8);
      var tone = ch[0] || ch[1] ? { lo: ch[0], hi: ch[1] } : null;
      var vol = ch[2] ? v[2] : -1;
      var place = { mix: m, mixCh: mixCh, vol: vol, tone: tone, P: P, lo: v[0], hi: v[1], loop: isLoop, frame: i };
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

  function sharedPlaces(frames, loopFrame, end, eventAt, cutAt) {
    var cut = cutAt || {};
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
        if (wait && !isLoop && !cut[i] && wait.frames < MOST_WAIT) { wait.frames++; continue; }
        wait = { wait: true, frames: 1, loop: isLoop, frame: i };
        out.push(wait);
        continue;
      }
      wait = null;
      out.push({ mask: mask, vals: vals, loop: isLoop, frame: i });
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
          // An effect of changeable pitch: a note form by the one rule, never form 6 (12.1 point 3).
          var six = form6 && !g.pitched && !g.rawOnly && off !== null && fits(off);
          if (g.rawOnly) near = null;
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
      if (g.rawOnly && s.form >= 4) return false;
      // A place of an effect of changeable pitch takes its own note and
      // offset only, so every shift moves the note the preview moves (12.1).
      if (g.pitched) {
        if ((s.form !== 4 && s.form !== 5) || s.n + pitch !== g.nn || s.r !== g.rr) return false;
        sim.base = table.period(g.nn);
        return true;
      }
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
      if (g.pitched) {
        var u = g.nn - (s.n + at);
        return s.r === g.rr && fits(u) ? u : null;
      }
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

  // A banked song (section 9): each segment at most one bank, read at
  // #C000; the banks used in order, at most five.
  var BANK_BYTES = 16384;
  var BANK_ORDER = [0, 1, 3, 4, 6];
  var SEG_STARTS = 8;            // a segment's own four start offsets, from segment 1 on (9.2)

  // options.cuts [frames] or options.banked (true, or the bytes a segment
  // may hold, for tests): the banked form of section 9. Each segment's
  // places packed on their own, so no call crosses a cut and the running
  // base starts cleared in each (9.4).
  function packMixed(frames, options) {
    var o = options || {};
    var loops = o.loops !== false;
    var loopFrame = loops ? o.loopFrame || 0 : -1;
    var depth = o.depth || DEPTH_CAP;
    if (depth < 1 || depth > DEPTH_CAP) throw new RangeError('the depth is 1 to ' + DEPTH_CAP);
    var cuts = o.cuts ? o.cuts.slice() : o.banked ? cutsFor(frames, o) : null;
    if (cuts) cuts.forEach(function (f, i) { if (!(f > (i ? cuts[i - 1] : 0) && f < frames.length)) throw new RangeError('the cut frames must rise inside the song'); });
    if (cuts && cuts.length >= BANK_ORDER.length) throw tooLong();
    var items = mixedItems(frames, { loops: loops, loopFrame: loopFrame, notes: o.notes, events: o.events, cuts: cuts });
    var table = o.notes ? tableOf(o.notes) : null;
    var segs = segmentPacks(items, cuts ? [0].concat(cuts, [frames.length]) : null, depth, channelKind(table, !!table && o.form6 !== false), o.across !== false);

    // The notes reached, pitches included (5.1 point 5), and the table.
    var reached = {};
    var volItems = 0;
    var form6s = 0;
    var eventItems = 0;
    segs.forEach(function (pk) {
      pk.sh.outs.forEach(function (it) { if (it.lit && it.lit.mask & 16) eventItems++; });
      pk.ch.outs.forEach(function (it) {
        it.exp.forEach(function (p) {
          var s = p[0];
          if (s.form === 4 || s.form === 5) reached[s.n + p[1]] = true;
        });
        if (it.lit && it.lit.volItem) volItems++;
        if (it.lit && it.lit.form === 6) form6s++;
      });
    });
    // The notes an effect bank reaches at every shift of its range (12.1
    // point 3, 5.1 point 5): the table holds them too.
    if (table) (o.reach || []).forEach(function (n) { reached[n] = true; });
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
    var stats = { calls: 0, nearCalls: 0, pitchCalls: 0, crossCalls: 0 };
    var out = {
      loops: loops, loopFrame: loopFrame, frames: frames.length, notes: notePart, table12: !!values, values: values,
      form6: form6s > 0, volItem: volItems > 0, events: eventItems > 0, eventItems: eventItems,
      head: head, lowest: lowest, highest: highest, tableBytes: tableBytes.length, volItems: volItems, form6s: form6s
    };
    var depths;
    if (!cuts) {
      // Memory order: header, table, A, B, C, shared; each sub-stream ends
      // with its End, except B, C and shared in a song that ends (4.5.5).
      var placed = placeGroups(segs[0], [END, loops ? END : 0, loops ? END : 0, loops ? END : 0], head + tableBytes.length);
      if (placed.at > 0xffff) throw new RangeError('the song data is too big for one block');
      var data = new Uint8Array(placed.at);
      writeGroups(placed.groups, data, stats);
      placed.groups.forEach(function (g, k) {
        data[k * (loops ? 4 : 2)] = g.start & 0xff;
        data[k * (loops ? 4 : 2) + 1] = g.start >> 8;
        if (loops) {
          if (g.loop < 0) throw new Error('a sub-stream has no loop item');
          data[k * 4 + 2] = g.loop & 0xff;
          data[k * 4 + 3] = g.loop >> 8;
        }
      });
      data.set(tableBytes, head);
      depths = placed.groups.map(function (g) { return g.depth; });
      out.data = data;
      out.tableAt = head;
      out.streams = placed.groups.map(function (g) { return { start: g.start, loop: g.loop, bytes: sizeOf(g) + (g.end ? 1 : 0), depth: g.depth }; });
    } else {
      // Main memory: the header (segment 0's starts and the loop offsets,
      // counted from #C000), the bank table (the loop segment, then each
      // segment's bank) and the note table (3, 9.2, 9.6). Each segment: from
      // segment 1 on its own four starts, then A, B, C, shared; A ends with
      // Next segment, or in the last segment with End; B, C and shared store
      // no End (9.5, 9.6).
      var main = new Uint8Array(head + 1 + segs.length + tableBytes.length);
      var loopSeg = loops ? -1 : 0;
      depths = [0, 0, 0, 0];
      out.segments = [];
      out.segmentStreams = [];
      segs.forEach(function (pk, s) {
        var last = s === segs.length - 1;
        var pl = placeGroups(pk, [last ? END : NEXT, 0, 0, 0], s ? SEG_STARTS : 0);
        if (pl.at > (o.banked > 1 ? o.banked : BANK_BYTES)) throw new RangeError('a segment is larger than a bank');
        var seg = new Uint8Array(pl.at);
        writeGroups(pl.groups, seg, stats);
        pl.groups.forEach(function (g, k) {
          var at = s ? seg : main;
          var step = s ? 2 : loops ? 4 : 2;
          at[k * step] = g.start & 0xff;
          at[k * step + 1] = g.start >> 8;
          if (g.loop >= 0) {
            if (loopSeg >= 0 && loopSeg !== s) throw new Error('the loop items are in two segments');
            loopSeg = s;
            main[k * 4 + 2] = g.loop & 0xff;
            main[k * 4 + 3] = g.loop >> 8;
          }
          depths[k] = Math.max(depths[k], g.depth);
        });
        out.segments.push(seg);
        out.segmentStreams.push(pl.groups.map(function (g) { return { start: g.start, loop: g.loop, bytes: sizeOf(g) + (g.end ? 1 : 0), depth: g.depth }; }));
      });
      if (loopSeg < 0) throw new Error('a sub-stream has no loop item');
      main[head] = loopSeg;
      segs.forEach(function (pk, s) { main[head + 1 + s] = BANK_ORDER[s]; });
      main.set(tableBytes, head + 1 + segs.length);
      out.data = main;
      out.tableAt = head + 1 + segs.length;
      out.banked = true;
      out.cuts = cuts;
      out.banks = BANK_ORDER.slice(0, segs.length);
      out.loopSegment = loopSeg;
      out.streams = out.segmentStreams[0];
    }
    out.depths = depths;
    out.depth = Math.max.apply(null, depths);
    return Object.assign(out, stats);
  }

  // Each segment's two packs (channels and shared), from the places of
  // its frames; bounds null: the whole song, one block.
  function segmentPacks(items, bounds, depth, kindC, across) {
    if (!bounds) return [{ ch: packKind(items.channels, depth, kindC, across), sh: packKind([items.shared], depth, sharedKind, true) }];
    var out = [];
    for (var s = 0; s + 1 < bounds.length; s++) {
      var chs = items.channels.map(placesIn(bounds[s], bounds[s + 1]));
      var shl = placesIn(bounds[s], bounds[s + 1])(items.shared);
      out.push({ ch: packKind(chs, depth, kindC, across), sh: packKind([shl], depth, sharedKind, true), lists: chs, shared: shl });
    }
    return out;
  }
  function placesIn(from, to) {
    return function (list) { return list.filter(function (p) { return p.frame >= from && p.frame < to; }); };
  }

  // One block's four sub-streams laid out from `at` in memory order A, B,
  // C, shared: each item's place and each call's size (near where the
  // distance allows), each sub-stream's start, loop item and depth; ends[k]
  // the byte sub-stream k ends with (End or Next segment), 0 for none.
  function placeGroups(pk, ends, at) {
    var groups = [];
    pk.ch.streams.forEach(function (s, k) { groups.push({ pack: pk.ch, first: s.first, count: s.count, end: ends[k], bytesOf: channelBytes }); });
    groups.push({ pack: pk.sh, first: 0, count: pk.sh.outs.length, end: ends[3], bytesOf: sharedBytes });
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
    return { groups: groups, at: at };
  }
  // The laid-out items written into `data`, the calls counted in stats.
  function writeGroups(groups, data, stats) {
    groups.forEach(function (g) {
      for (var i = g.first; i < g.first + g.count; i++) {
        var it = g.pack.outs[i];
        var b;
        if (it.call !== undefined) {
          var src = g.pack.outs[it.call];
          var dist = it.at - src.at;
          stats.calls++;
          if (it.pitch) stats.pitchCalls++;
          if (src.stream !== it.stream) stats.crossCalls++;
          if (dist <= MOST_NEAR) stats.nearCalls++;
          b = callBytes(it, src, dist);
        } else b = g.bytesOf(it.lit);
        if (b.length !== it.size) throw new Error('an item\'s size moved');
        data.set(b, it.at);
      }
      if (g.end) data[g.start + sizeOf(g)] = g.end;
    });
  }

  // The cut frames of a banked song (9.4): each segment as long as one
  // bank holds, cut at the last frame that fits (the fewest cuts). A span
  // is first judged from the rest of the song packed from the segment's
  // start (a call looks only back, so the items before a frame are nearly
  // those of the span ending there), then packed on its own and moved
  // earlier until it fits.
  function cutsFor(frames, o) {
    var room = o.banked > 1 ? o.banked : BANK_BYTES;
    var loops = o.loops !== false;
    var loopFrame = loops ? o.loopFrame || 0 : -1;
    var table = o.notes ? tableOf(o.notes) : null;
    var kindC = channelKind(table, !!table && o.form6 !== false);
    var n = frames.length;
    var span = function (a, b) {
      var items = mixedItems(frames, { loops: loops, loopFrame: loopFrame, notes: o.notes, events: o.events, cuts: [a, b].filter(function (x) { return x > 0 && x < n; }) });
      var pk = segmentPacks(items, [a, b], o.depth || DEPTH_CAP, kindC, o.across !== false)[0];
      return { pk: pk, pl: placeGroups(pk, [b < n ? NEXT : END, 0, 0, 0], a ? SEG_STARTS : 0) };
    };
    var cuts = [];
    var from = 0;
    while (from < n) {
      var rest = span(from, n);
      if (rest.pl.at <= room) break;
      if (cuts.length + 1 >= BANK_ORDER.length) throw tooLong();
      var b = judgeCut(rest, from ? SEG_STARTS + 1 : 1, room);
      for (;;) {
        if (b <= from) throw new RangeError('one frame does not fit in a bank');
        var got = span(from, b).pl.at;
        if (got <= room) break;
        b -= Math.max(1, Math.ceil((got - room) * (b - from) / got));
      }
      cuts.push(b);
      from = b;
    }
    return cuts;
  }
  // The latest frame before which the items of `rest` (laid out from the
  // segment's start) and the fixed bytes fit in `room`.
  function judgeCut(rest, fixed, room) {
    var marks = [];
    rest.pl.groups.forEach(function (g, k) {
      var places = k < 3 ? rest.pk.lists[k] : rest.pk.shared;
      for (var i = g.first; i < g.first + g.count; i++) marks.push([places[g.pack.outs[i].from].frame, g.pack.outs[i].size]);
    });
    marks.sort(function (x, y) { return x[0] - y[0]; });
    var sum = fixed;
    for (var j = 0; j < marks.length;) {
      var f = marks[j][0];
      var add = 0;
      while (j < marks.length && marks[j][0] === f) add += marks[j++][1];
      if (sum + add > room) return f;
      sum += add;
    }
    return marks.length ? marks[marks.length - 1][0] : 0;
  }
  // A song too long for the five banks (9.3): export.too-long, as the
  // stream says it ({ n: the bytes it needs at the least, max }).
  function tooLong() {
    var e = new RangeError('the song needs more than five banks');
    e.id = 'export.too-long';
    e.values = { n: null, max: BANK_ORDER.length * BANK_BYTES };
    return e;
  }
  function sizeOf(g) {
    var n = 0;
    for (var i = g.first; i < g.first + g.count; i++) n += g.pack.outs[i].size;
    return n;
  }

  // ------------------------------------------------------------------ the effect bank

  // Each effect of song.effects as chip values on one channel (12.1 point
  // 1, compact-player-spec.md 16.5): its tone the last tone period given
  // (0 before the first), its volume, the channel's two mixer bits (tone
  // off where the frame has no tone, noise off where it has no hiss) and
  // R6 on a frame where it hisses. -> [{ tone, volume, mix, hiss, noise }].
  function effectFrames(e) {
    var tone = 0;
    return e.frames.map(function (f) {
      if (f.tone !== undefined) tone = f.tone & 0xfff;
      var hiss = f.noise !== undefined;
      return { tone: tone, volume: f.volume & 15, mix: (f.tone === undefined ? 1 : 0) | (hiss ? 0 : 2), hiss: hiss, noise: hiss ? f.noise & 31 : 0 };
    });
  }

  // The effect bank in this form (12.2), packed by the same packer as the
  // music, its calls inside the bank only, to `depth` levels (0 to 2, 3.2
  // of the design; default 2). Without options.notes every tone is raw and
  // every effect of fixed pitch (12.1 point 3). With options.notes (the
  // song's own table, a build with the note part) tones are written as
  // notes where exact (5.1), form 6 only with options.form6 and never in an
  // effect of changeable pitch; options.pitch[k] { low, high }: effect k is
  // of changeable pitch over that range of shifts, every tone of it a note
  // form 4 or 5 by the one rule (nearest note, 5.1 point 1), and a call
  // stands for its places only with that same note and offset. The channel
  // sub-stream starts complete (its first item marks the tone, the volume
  // and the mixer bits; form 6 never before its first note form) and ends
  // with End; where the effect hisses its shared sub-stream marks R6 on
  // each frame that hisses after one that does not, and where the value
  // changes, and stores no End (the channel's End ends the effect on the
  // same frame).
  //   -> { bytes, count, hiss, depths: [channel, shared], volItem, effects:
  //        [{ frames, hiss, length, range }], calls, notes (a note form in
  //        the bank), form6, pitch (an effect of changeable pitch), reach
  //        (every note the bank reaches at every shift, for the table) }
  function packEffects(effects, options) {
    var o = options || {};
    var depth = o.depth === undefined ? 2 : o.depth;
    if (!(depth >= 0 && depth <= DEPTH_CAP)) throw new RangeError('the depth is 0 to ' + DEPTH_CAP);
    var list = effects || [];
    if (!list.length || list.length > 255) throw new RangeError('an effect bank holds 1 to 255 effects');
    var table = o.notes ? tableOf(o.notes) : null;
    var ranges = list.map(function (e, k) { return o.pitch && o.pitch[k] ? o.pitch[k] : null; });
    if (!table && ranges.some(Boolean)) throw new RangeError('an effect of changeable pitch needs the note part');
    var all = list.map(effectFrames);
    var chans = all.map(function (fr, k) {
      var frames = fr.map(function (x) {
        var f = new Uint8Array(14);
        f[0] = x.tone & 0xff;
        f[1] = x.tone >> 8;
        f[7] = (x.mix & 1) | ((x.mix & 2) << 2) | 0x36;
        f[8] = x.volume;
        f[13] = NO_WRITE;
        return f;
      });
      var places = channelPlaces(frames, -1, null, 0, table, true);
      // A tone written where the tone is off (the first item's complete
      // information) stays raw: it is not heard, does not shift and asks
      // nothing of the table. Each sounding tone of an effect of changeable
      // pitch: its note and offset by the one rule.
      if (table) {
        places.forEach(function (g) {
          if (g.wait || !g.tone) return;
          if (g.mix & 1) { g.rawOnly = true; return; }
          if (!ranges[k]) return;
          var nr = table.nearest(g.P);
          if (!fits(nr.r)) throw new RangeError('an effect of changeable pitch has a tone no note of the table reaches');
          g.pitched = true;
          g.nn = nr.n;
          g.rr = nr.r;
        });
      }
      return places;
    });
    var hissing = [];
    var shareds = [];
    all.forEach(function (fr, k) {
      if (!fr.some(function (x) { return x.hiss; })) return;
      hissing[k] = shareds.length;
      var out = [];
      var wait = null;
      fr.forEach(function (x, i) {
        var before = i > 0 ? fr[i - 1] : null;
        if (x.hiss && (!before || !before.hiss || before.noise !== x.noise)) {
          wait = null;
          out.push({ mask: 1, vals: [x.noise], loop: false, size: 2, key: 's1:' + x.noise });
          return;
        }
        if (wait && wait.frames < MOST_WAIT) { wait.frames++; wait.key = 'w' + wait.frames; return; }
        wait = { wait: true, frames: 1, loop: false, size: 1, key: 'w1' };
        out.push(wait);
      });
      out.forEach(function (t) { if (t.wait) t.key = 'w' + t.frames; });
      shareds.push(out);
    });
    var ch = packKind(chans, depth, channelKind(table, !!table && o.form6 === true), true);
    var sh = packKind(shareds, depth, sharedKind, true);
    // The notes reached: each note form of an effect's own items at every
    // shift of its range (0 alone for fixed pitch), inside the table and its
    // periods inside 0 to 4,095 (12.1 point 3; the player has no check).
    var reached = {};
    var anyNote = false;
    var form6s = 0;
    ch.outs.forEach(function (it) {
      var rg = ranges[it.stream] || { low: 0, high: 0 };
      if (it.lit && it.lit.form === 6) form6s++;
      it.exp.forEach(function (x) {
        var w = x[0];
        if (w.form !== 4 && w.form !== 5) return;
        anyNote = true;
        for (var sft = rg.low; sft <= rg.high; sft++) {
          var n = w.n + x[1] + sft;
          var per = table.period(n);
          if (per === undefined || per + w.r < 0 || per + w.r > 0xfff) throw new RangeError('an effect\'s note leaves the table at a shift of its range');
          reached[n] = true;
        }
      });
    });
    var head = 1 + 2 * list.length;
    var headers = [];
    list.forEach(function (e, k) { headers.push(head); head += hissing[k] === undefined ? 3 : 5; });
    var at = head;
    var groups = [];
    ch.streams.forEach(function (st) { groups.push({ pack: ch, first: st.first, count: st.count, end: true, bytesOf: channelBytes }); });
    sh.streams.forEach(function (st) { groups.push({ pack: sh, first: st.first, count: st.count, end: false, bytesOf: sharedBytes }); });
    var calls = 0;
    var volItem = false;
    groups.forEach(function (g) {
      g.start = at;
      g.depth = 0;
      for (var i = g.first; i < g.first + g.count; i++) {
        var it = g.pack.outs[i];
        it.at = at;
        if (it.call !== undefined) it.size = callSize(it.count, at - g.pack.outs[it.call].at, it.pitch);
        else if (it.lit.volItem) volItem = true;
        g.depth = Math.max(g.depth, it.depth);
        at += it.size;
      }
      if (g.end) at += 1;
    });
    if (at > 0xffff) throw new RangeError('the effect bank is too big for one block');
    var bytes = new Uint8Array(at);
    bytes[0] = list.length;
    groups.forEach(function (g) {
      for (var i = g.first; i < g.first + g.count; i++) {
        var it = g.pack.outs[i];
        var b;
        if (it.call !== undefined) {
          var src = g.pack.outs[it.call];
          calls++;
          b = callBytes(it, src, it.at - src.at);
        } else b = g.bytesOf(it.lit);
        if (b.length !== it.size) throw new Error('an item\'s size moved');
        bytes.set(b, it.at);
      }
      if (g.end) bytes[g.start + sizeOf(g)] = END;
    });
    list.forEach(function (e, k) {
      var h = headers[k];
      bytes[1 + 2 * k] = h & 0xff;
      bytes[2 + 2 * k] = h >> 8;
      bytes[h] = (hissing[k] === undefined ? 0 : 1) | (ranges[k] ? 2 : 0);
      var c0 = groups[k].start;
      bytes[h + 1] = c0 & 0xff;
      bytes[h + 2] = c0 >> 8;
      if (hissing[k] !== undefined) {
        var s0 = groups[list.length + hissing[k]].start;
        bytes[h + 3] = s0 & 0xff;
        bytes[h + 4] = s0 >> 8;
      }
    });
    var dch = 0;
    var dsh = 0;
    groups.forEach(function (g, i) { if (i < list.length) dch = Math.max(dch, g.depth); else dsh = Math.max(dsh, g.depth); });
    return {
      bytes: bytes, count: list.length, hiss: shareds.length > 0, depths: [dch, dsh], depth: depth, volItem: volItem, calls: calls,
      notes: anyNote, form6: form6s > 0, form6s: form6s, pitch: ranges.some(Boolean),
      reach: Object.keys(reached).map(Number).sort(function (a, b) { return a - b; }),
      effects: all.map(function (fr, k) { return { frames: fr, hiss: hissing[k] !== undefined, length: fr.length, range: ranges[k] }; })
    };
  }

  // The channel list the player steps (12.2): the runs or two bits a frame
  // of compact-player-spec.md 16.4.2 (formats.effectLists), with where the
  // loop frame's entry is: the byte of its run, or its frame.
  function listOf(lists) {
    if (!lists) return null;
    var loop = lists.loop > 0 && lists.loop < lists.frames ? lists.loop : 0;
    if (lists.bits) return { bits: true, bytes: lists.bytes, frames: lists.frames, loop: loop, at: loop };
    var b = lists.bytes;
    var f = 0;
    for (var i = 0; i + 1 < b.length && b[i] !== 0xff; i += 2) {
      if (f === loop) return { bits: false, bytes: b, frames: lists.frames, loop: loop, at: i };
      f += (((b[i] & 0x3f) << 8) | b[i + 1]) + 1;
    }
    throw new Error('the channel list has no run at its loop frame');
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
  // A banked song (section 9, the program build, Small) [C: from the
  // instructions of src/players/mixed.asm, 24 December 2026]: from A's
  // Next segment (its test for End not taken) to the next item read, the
  // segment paged in and all four positions set (nextseg 534: page 125,
  // seats 346; the call and test 31, the position read again 52); a
  // looping song's End the same way through the loop segment (the test
  // taken 19, loopseg 518, its call 17 and the jump back 64); a song's End
  // that does not loop, its test taken, before the usual end. Only at a
  // cut and at the loop.
  var BANK = { next: 617, endLoop: 618, fin: 19 };
  // The most stack Start, Play or Stop uses in any build, the return
  // address included: Start's own state step (6.2) [M: test 15].
  var STACK = 8;

  // The effect build's paths (section 12, Small) [C: from the instructions
  // of src/players/mixed.asm, 24 December 2026]: put and putHeld the write
  // routine every music write goes through, its call included, writing the
  // chip or the copy only; the music paths changed by it, as differences
  // from SMALL's, each plus its put (raw low, raw high, a note's two bytes,
  // a volume, a volume through the fade, a volume item, R6, one volume of
  // the fade's rewrite); chan the jump past the effect's items in every
  // channel frame item; far and end the music's test of the sub-stream's
  // number; endStop a song's end after that test, plus its three puts
  // (the call of efx counted with efx); play and over
  // Play's test of Finished; then the effect's own paths (efx, its items,
  // its End and the hand-back, the R7 step's swap, the list's step).
  var EFX = {
    put: 157, putHeld: 115,
    rawLo: -38, rawHi: -31, note: -69, vol: -27, volFade: -23, volItem: 0, r6: -65, rewrite: -6,
    chan: 10, farMusic: 32, farEffect: 37, endMusic: 32, endStop: 224, play: 34, over: 29,
    efx: 17, hbNone: 29, hbOn: 62, none: 28, on: 22, shNone: 28, shOn: 49, noHiss: 10, jpStep7: 10,
    item: 70, outOn: 99, outOff: 10, mid: 12, volNone: 20, volOn: 129, emix: 33, done: 10,
    hissOn: 44, quiet: 60, quietBack: 128, shared: 172, volItemFx: 115,
    effEnd: 296, hbHead: 28, hbHeadFin: 33, hbTone: 234, hbHissNo: 29, hbHissYes: 140, hbVol: 124, hbClear: 17, hbRet: 10,
    r7None: 29, r7Swap: 149,
    // With note forms in the bank (EFFNOTES, 12.1): an effect's frame item
    // to the music's look-up (its test of bit 5 taken, L = 6, the jump),
    // the raw item's test not taken, and from the period to both tone
    // bytes written straight to the effect's channel (.nr's test of L
    // taken and .enr); every music note write passes the test of L.
    itemNote: 99, noteSkip: 15, enr: 185, nrTest: 21,
    runsOn: 80, runsNext: 225, runsLoop: 237, bitsSame: 212, bitsNext: 229, bitsLoop: 192, bitsShift: 31
  };
  // The most stack an effect build uses (Play, Stop and Effect), the return
  // address included: Play's reads of the effect through .out (6.6 point 2).
  var STACK_EFFECTS = 10;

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
    // The effect build (section 12): fx { bank (packEffects), lists
    // (listOf) or channel, calls(k) -> [n | 'stop'], what the game calls
    // before Play call k (Effect with A = n, or Stop) }.
    var fx = !prog && build && build.effects ? build.effects : null;
    var bank = fx ? fx.bank.bytes : null;
    var hissBuild = !!(fx && fx.bank.hiss);
    // Note forms in the bank (EFFNOTES), an effect of changeable pitch
    // (EFFPITCH), and form 6 in the build, the music's or the bank's.
    var effNotes = !!(fx && fx.bank.notes);
    var six = !!packed.notes && (packed.form6 || !!(fx && fx.bank.form6));
    var ebase = 0;
    var volItem = packed.volItem || !!(fx && fx.bank.volItem);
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
    var word = function (mem, at) { return mem[at] | (mem[at + 1] << 8); };
    var regs = new Uint8Array(16);
    for (var r = 0; r < 13; r++) regs[r] = START[r];
    var subs = [];
    for (var k = 0; k < 4; k++) subs.push({ wait: 0, pos: word(d, k * (packed.loops ? 4 : 2)), stack: [], pitch: 0 });
    var mixw = 0x3f;
    var mix = [9, 9, 9];
    var base = [0, 0, 0];
    var finished = false;
    var frames = [];
    var writes = [];
    var times = [];
    var deepest = [0, 0, 0, 0];
    // Where the note table is: after the header, and in a banked song after
    // the bank table too (section 3).
    var tableAt = packed.tableAt === undefined ? packed.head : packed.tableAt;
    var lowest = packed.notes ? d[tableAt] : 0;
    var period = function (n) {
      var i = (n - lowest) & 0xff;
      if (packed.table12) {
        var v = word(d, tableAt + 1 + 2 * (i % 12));
        return ((v >> (1 + Math.floor(i / 12))) + 1) >> 1;
      }
      return word(d, tableAt + 1 + 2 * i);
    };
    // A banked song (section 9): the segment paged in, each read from its
    // first byte; Next segment and a looping song's End set all four
    // positions (9.5, 9.6). early counts form 6 items read before their
    // sub-stream's first note form since the start, a cut or the loop
    // (5.1 point 6, 9.4): 0 in every song the packer writes. segs[k] is
    // the segment paged in after Play call k; with build.trace, at[k] each
    // sub-stream's position after it.
    var segData = packed.banked ? packed.segments : null;
    var seg = 0;
    var segs = [];
    var noteSeen = [false, false, false];
    var early = 0;
    var at = [];
    var seat = function (mem, at, step) {
      for (var q = 0; q < 4; q++) subs[q].pos = word(mem, at + q * step);
      noteSeen = [false, false, false];
    };
    var jump = build && build.prog ? 0 : K.jump;
    // The effect's state (12.3, 12.4): the music's copies and held flags
    // (Start makes both 0), Effect now and its channel, the channel to hand
    // back, the effect's mixer bits, whether it hisses, its two sub-streams,
    // and the list's place.
    var copy = new Uint8Array(11);
    var held = new Uint8Array(11);
    var effNow = 0;
    var effCh = 0;
    var hb = 0;
    var emix = 0;
    var eflg = 0;
    var esubs = [null, null];
    var list = fx && fx.lists ? fx.lists : null;
    var lch = 0;
    var lpos = 0;
    var lleft = 0;
    var lsh = 0;
    var effects = [];
    var stops = [];
    var lbits = function (at, sh) { lpos = at; lsh = sh; lch = (list.bytes[at] >> (2 * sh)) & 3; return EFX.bitsShift * sh; };
    var lrun = function (at) {
      var b = list.bytes;
      var end = b[at] === 0xff;
      if (end) at = list.at;
      lpos = at;
      lch = b[at] >> 6;
      lleft = (((b[at] & 0x3f) << 8) | b[at + 1]) + 1;
      return end;
    };
    if (list) { if (list.bits) { lleft = list.frames; lbits(0, 0); } else lrun(0); }
    var lstep = function () {
      if (list.bits) {
        lleft = (lleft - 1) & 0xffff;
        if (!lleft) { lleft = list.frames - list.at; return EFX.bitsLoop + lbits(list.at >> 2, list.at & 3); }
        if (lsh + 1 < 4) return EFX.bitsSame + lbits(lpos, lsh + 1);
        lbits(lpos + 1, 0);
        return EFX.bitsNext;
      }
      lleft = (lleft - 1) & 0xffff;
      if (lleft) return EFX.runsOn;
      return lrun(lpos + 2) ? EFX.runsLoop : EFX.runsNext;
    };
    var setFlags = function (c, v) { held[2 * c] = v; held[2 * c + 1] = v; held[8 + c] = v; };
    var putT = function (reg) { return held[reg] ? EFX.putHeld : EFX.put; };
    for (var f = 0; f < count; f++) {
      var w = [];
      var T = 0;
      var out = function (reg, v) { regs[reg] = v; w.push({ reg: reg, value: v }); };
      // A music write: in an effect build through the write routine, its
      // copy kept and the chip written unless the effect holds it (12.4.2).
      var mout = function (reg, v) {
        if (!fx) { out(reg, v); return 0; }
        var t = putT(reg);
        copy[reg] = v;
        if (!held[reg]) out(reg, v);
        return t;
      };
      // The R7 step (6.4), with the effect's bits in its channel's place.
      var r7step = function () {
        var m = mix.slice();
        var t = 0;
        if (fx) { if (effNow) { m[effCh] = emix; t = EFX.r7Swap; } else t = EFX.r7None; }
        var r7 = m[0] + 2 * (m[1] + 2 * m[2]);
        if (r7 === mixw) t += K.r7Same;
        else { mixw = r7; out(7, r7); t += K.r7Written; }
        return t;
      };
      // What the game calls before this Play call: Effect or Stop (12.3, 6.2).
      // Stop's own writes are kept apart from the Play call's (stops[k]).
      var sw = [];
      (fx && fx.calls ? fx.calls(f) || [] : []).forEach(function (call) {
        // An Effect call is its number, or { n, b }: the number and the
        // shift the game passes in B (12.3).
        var c = call !== null && typeof call === 'object' ? call.n : call;
        var shiftB = call !== null && typeof call === 'object' ? call.b || 0 : 0;
        if (c === 'stop') {
          var keepW = w;
          w = sw;
          finished = true;
          for (var v = 8; v < 11; v++) mout(v, 0);
          mix = [9, 9, 9];
          mixw = 0xff;
          r7step();
          w = keepW;
          return;
        }
        if (effNow) {
          if (!hb) hb = effCh + 1;
          setFlags(effCh, 0);
          effNow = 0;
        }
        if (c >= 1 && c <= fx.bank.count) {
          effNow = c;
          effCh = list ? lch : fx.channel;
          setFlags(effCh, 1);
          if (hb - 1 === effCh) hb = 0;
          var h = word(bank, 1 + 2 * (c - 1));
          eflg = bank[h] & 1;
          esubs[0] = { wait: 0, pos: word(bank, h + 1), stack: [], pitch: bank[h] & 2 ? shiftB & 0xff : 0 };
          esubs[1] = eflg ? { wait: 0, pos: word(bank, h + 3), stack: [], pitch: 0 } : null;
        }
      });
      // What the game writes before this Play call (Volume target, Fade speed).
      var asked = control ? control(f) : null;
      if (asked) { if (asked.target !== undefined) target = asked.target; if (asked.speed !== undefined) speed = asked.speed; }
      // One sub-stream's frame (6.4): k 0 to 2 a channel, 3 shared, 4 the
      // effect's channel, 5 its shared; gives 'end' where a song that ends
      // read its End, 'ended' where the effect read its own.
      var readSub = function (k, s) {
        var mem = k < 4 ? (segData ? segData[seg] : d) : bank;
        var isFx = k >= 4;
        if (s.wait > 0) { s.wait--; T += K.waitOn; return null; }
        T += K.read;
        var pos = s.pos;
        for (;;) {
          var c = mem[pos];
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
          if (volItem && (!quick || (k < 3 && c < NEXT))) T += K.volTest;
          if (c < 0x40) {
            // a volume item: this channel's volume, nothing else
            pos++;
            if (isFx) { out(8 + effCh, c & 15); T += EFX.volItemFx; } else if (fade) {
              var lv = lowered(c & 15);
              mv[k] = c & 15;
              T += K.volItemFade + lv.T + (quick ? K.toFrame : 0) + (fx ? EFX.volItem + mout(8 + k, lv.value) : (out(8 + k, lv.value), 0));
            } else {
              T += K.volItem + (quick ? K.toFrame : 0) + (fx ? EFX.volItem + mout(8 + k, c & 15) : (out(8 + k, c & 15), 0));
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
              else { n = mem[pos++]; T += K.long; }
              T += K.count;
              if (packed.notes) {
                if (c & CALL_PITCH) { t = mem[pos++]; T += K.pitch; } else T += K.flat;
              }
              var run;
              if (c & CALL_NEAR) { run = from - mem[pos++]; T += K.near; } else { run = word(mem, pos); pos += 2; T += K.far + (addr ? K.addrFar : 0) + (fx ? (isFx ? EFX.farEffect : EFX.farMusic) : 0); }
              if (t > 127) t -= 256;
              s.stack.push({ ret: pos, left: n, pitch: s.pitch });
              if (k < 4) deepest[k] = Math.max(deepest[k], s.stack.length);
              s.pitch = (s.pitch + t) & 0xff;
              pos = run;
              T += K.push[nb];
              continue;
            }
            if (c === NEXT && segData && k === 0) {
              // Next segment (9.5): the next segment, every position at its starts
              seg++;
              seat(segData[seg], 0, 2);
              mem = segData[seg];
              pos = s.pos;
              T += BANK.next;
              continue;
            }
            // End
            if (isFx) {
              // the effect's End (12.4.3): Effect now 0, its channel free and handed back
              T += EFX.effEnd;
              effNow = 0;
              setFlags(effCh, 0);
              T += handback(effCh);
              return 'ended';
            }
            if (fx) T += EFX.endMusic;
            if (packed.loops && segData) {
              // A's End in a banked song (9.6): the loop segment, every position at its loop offset
              seg = packed.loopSegment;
              seat(d, 2, 4);
              mem = segData[seg];
              pos = s.pos;
              T += BANK.endLoop;
              continue;
            }
            if (packed.loops) { pos = word(d, k * 4 + 2); T += K.endLoop + (addr ? K.addrEnd : 0); if (k < 3) noteSeen[k] = false; continue; }
            if (segData) T += BANK.fin;
            finished = true;
            if (fx) {
              T += EFX.endStop;
              for (var v = 8; v < 11; v++) T += mout(v, 0);
            } else {
              T += K.endStop;
              out(8, 0);
              out(9, 0);
              out(10, 0);
            }
            mix = [9, 9, 9];
            return 'end';
          }
          // a frame item
          pos++;
          T += K.frame;
          if (isFx && k === 4) {
            // the effect's channel item: straight to its channel, its mixer bits its own
            var eform = ((c >> 1) & 3) | ((c >> 3) & 4);
            if (effNotes && eform >= 4) {
              // a note form: the music's look-up at the effect's pitch now, its own base
              var ep;
              T += EFX.chan + EFX.itemNote + EFX.emix + (six ? K.form6Test : 0);
              if (eform === 6) {
                var eo = mem[pos++];
                ep = (ebase + (eo > 127 ? eo - 256 : eo)) & 0xffff;
                T += K.form6;
              } else {
                var en = mem[pos++];
                var eidx = (en + s.pitch - lowest) & 0xff;
                T += K.note + (packed.table12 ? K.twelve + K.octave * Math.floor(eidx / 12) : K.full) + K.pop + (addr ? (packed.table12 ? K.addrTwelve : K.addrFull) : 0);
                ep = period(en + s.pitch);
                if (six) { ebase = ep; T += K.baseSet; }
                if (eform === 5) {
                  var eo5 = mem[pos++];
                  ep = (ep + (eo5 > 127 ? eo5 - 256 : eo5)) & 0xffff;
                  T += K.form5;
                } else T += K.form4;
              }
              T += EFX.enr;
              out(2 * effCh, ep & 0xff);
              out(2 * effCh + 1, ep >> 8);
            } else {
              T += EFX.chan + EFX.item + EFX.mid + EFX.emix + (effNotes ? EFX.noteSkip : 0);
              if (c & 2) { out(2 * effCh, mem[pos++]); T += EFX.outOn; } else T += EFX.outOff;
              if (c & 4) { out(2 * effCh + 1, mem[pos++]); T += EFX.outOn; } else T += EFX.outOff;
            }
            if (c & 0x10) { out(8 + effCh, mem[pos++]); T += EFX.volOn; } else T += EFX.volNone;
            emix = c & 9;
            if (!hissBuild) T += EFX.done;
            else if (!(emix & 8)) { held[6] = 1; T += EFX.hissOn; } else if (held[6]) { held[6] = 0; out(6, copy[6]); T += EFX.quietBack; } else T += EFX.quiet;
          } else if (isFx) {
            T += EFX.chan + EFX.shared;
            out(6, mem[pos++]);
          } else if (k < 3) {
            T += K.chan + (fx ? EFX.chan : 0);
            if (packed.notes) T += c & 0x20 ? K.noteTest : K.rawTest;
            var form = ((c >> 1) & 3) | ((c >> 3) & 4);
            if (form < 4) {
              T += K.raw[form];
              if (form & 1) T += fx ? EFX.rawLo + mout(2 * k, mem[pos++]) : (out(2 * k, mem[pos++]), 0);
              if (form & 2) T += fx ? EFX.rawHi + mout(2 * k + 1, mem[pos++]) : (out(2 * k + 1, mem[pos++]), 0);
            } else {
              var p;
              if (six) T += K.form6Test;
              if (form === 6 && !noteSeen[k]) early++;
              if (form !== 6) noteSeen[k] = true;
              if (form === 6) {
                var off = mem[pos++];
                p = (base[k] + (off > 127 ? off - 256 : off)) & 0xffff;
                T += K.form6;
              } else {
                var note = mem[pos++];
                var idx = (note + s.pitch - lowest) & 0xff;
                T += K.note + (packed.table12 ? K.twelve + K.octave * Math.floor(idx / 12) : K.full) + K.pop + (addr ? (packed.table12 ? K.addrTwelve : K.addrFull) : 0);
                p = period(note + s.pitch);
                if (six) { base[k] = p; T += K.baseSet; }
                if (form === 5) {
                  var ro = mem[pos++];
                  p = (p + (ro > 127 ? ro - 256 : ro)) & 0xffff;
                  T += K.form5;
                } else T += K.form4;
              }
              T += K.write + (effNotes ? EFX.nrTest : 0);
              if (fx) T += EFX.note + mout(2 * k, p & 0xff) + mout(2 * k + 1, p >> 8);
              else {
                out(2 * k, p & 0xff);
                out(2 * k + 1, p >> 8);
              }
            }
            if (c & 0x10 && fade) {
              var fv = lowered(mem[pos]);
              mv[k] = mem[pos++];
              T += K.volFade + fv.T + (fx ? EFX.volFade + mout(8 + k, fv.value) : (out(8 + k, fv.value), 0));
            } else if (c & 0x10) {
              T += K.vol + (fx ? EFX.vol + mout(8 + k, mem[pos++]) : (out(8 + k, mem[pos++]), 0));
            } else T += K.volNone;
            mix[k] = c & 9;
            T += K.mix;
          } else {
            T += K.shared;
            [6, 11, 12, 13].forEach(function (reg, b) {
              if (!(c & (1 << b))) { T += K.bitOff; return; }
              T += K.bitOn;
              if (reg === 6 && fx) T += EFX.r6 + mout(6, mem[pos++]);
              else out(reg, mem[pos++]);
            });
            // an event (section 7): its value in Event, Event count one up
            if (events && c & 16) { ev = mem[pos++]; evCount = (evCount + 1) & 0xff; T += K.evOn; } else if (events) T += K.evOff;
          }
          break;
        }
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
        return null;
      };
      // The hand-back of channel c (12.4.3): its tone and volume from the
      // copies and, where the effect hissed last, R6; after Stop or a
      // song's end the volume alone.
      var handback = function (c) {
        var t = finished ? EFX.hbHeadFin : EFX.hbHead + EFX.hbTone;
        if (!finished) {
          out(2 * c, copy[2 * c]);
          out(2 * c + 1, copy[2 * c + 1]);
          if (hissBuild) {
            if (held[6]) { out(6, copy[6]); t += EFX.hbHissYes; } else t += EFX.hbHissNo;
          }
        }
        out(8 + c, copy[8 + c]);
        t += EFX.hbVol + EFX.hbRet;
        if (hissBuild) { held[6] = 0; t += EFX.hbClear; }
        return t;
      };
      // Play's step 5 (6.5): a channel to hand back, then the effect.
      var efxStep = function () {
        T += EFX.efx;
        if (hb) { T += EFX.hbOn + handback(hb - 1); hb = 0; } else T += EFX.hbNone;
        if (!effNow) { T += EFX.none; return; }
        T += EFX.on + K.setup[1];
        effects.push(f);
        if (readSub(4, esubs[0]) === 'ended') return;
        if (!hissBuild) { T += EFX.noHiss; return; }
        if (!eflg) { T += EFX.shNone; return; }
        T += EFX.shOn;
        readSub(5, esubs[1]);
      };
      if (finished && fx) {
        T += jump + EFX.over;
        efxStep();
        if (fade) T += FADE.call + step().T;
        T += r7step();
      } else if (finished && fade) T += jump + FADE.finished + step().T;
      else if (finished) T += K.finished - K.jump + jump;
      else {
        T += fx ? EFX.play - K.jump + jump : K.play - K.jump + jump + (fade ? FADE.play : 0);
        var stopped = false;
        for (k = 0; k < 4 && !stopped; k++) {
          T += K.setup[k];
          if (readSub(k, subs[k]) === 'end') stopped = true;
        }
        if (fx && !stopped && list) T += lstep();
        if (fx) efxStep();
        // The fade's step, and where Volume now moved, R8 to R10 again (8.2);
        // not in the Play call that reads a song's End.
        if (fade && !stopped) {
          var st = step();
          T += FADE.call + st.T;
          if (st.moved || bound) {
            T += FADE.rewrite;
            for (var ch3 = 0; ch3 < 3; ch3++) {
              var rv = lowered(mv[ch3]);
              T += rv.T + (fx ? EFX.rewrite + mout(8 + ch3, rv.value) : (out(8 + ch3, rv.value), 0));
            }
          } else T += FADE.kept;
        }
        if (fx && !stopped) T += EFX.jpStep7;
        // The R7 step, after the four sub-streams or the end of a song
        // that ends (6.4, 4.5.5).
        T += r7step();
      }
      var fr = new Uint8Array(14);
      for (r = 0; r < 13; r++) fr[r] = regs[r];
      fr[13] = NO_WRITE;
      w.forEach(function (x) { if (x.reg === 13) fr[13] = x.value; });
      frames.push(fr);
      writes.push(w);
      stops.push(sw);
      game.push({ event: ev, count: evCount, volumeNow: V, effectNow: effNow, effectChannel: effCh, list: lch });
      segs.push(seg);
      if (build && build.trace) at.push(subs.map(function (x) { return x.pos; }));
      if (timed) times.push(T);
    }
    return { frames: frames, writes: writes, stops: stops, times: timed ? times : null, depth: Math.max.apply(null, deepest), depths: deepest, game: game, effects: effects,
      segs: segs, early: early, at: build && build.trace ? at : null };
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
    if (packed.notes && (packed.form6 || (o.effects && o.effects.bank.form6))) d.FORM6 = true;
    if (packed.volItem || (o.effects && o.effects.bank.volItem)) d.VOLITEM = true;
    if (o.prog) d.PROG = true;
    if (o.quick) d.QUICK = true;
    if (o.prog && o.bar !== undefined && o.bar !== null) d.BAR = o.bar;
    if (o.prog && o.songAt !== undefined && o.songAt !== null) d.SONG_AT = o.songAt;
    // A banked song (section 9): its count of segments.
    if (packed.banked) d.BANKS = packed.segments.length;
    // The game build's parts (6.1, 7, 8): each only where it is used
    // (EXP-011, game-extras.md 4); the program build has none (7.5).
    if (!o.prog && packed.events) d.EVENTS = true;
    if (!o.prog && o.fade) d.VOLUME = true;
    if (!o.prog && o.songAddr) d.SONG_ADDR = true;
    // Game effects (section 12): the bank and the song's channel list
    // follow the player; each effect sub-stream's state at the bank's own
    // depth; the list as runs or two bits a frame, or one channel.
    if (!o.prog && o.effects) {
      var fx = o.effects;
      d.EFFECTS = true;
      d.EFFN = fx.bank.count;
      d.BANKLEN = fx.bank.bytes.length;
      d.DEPTHE = fx.bank.depths[0];
      // Note forms in the bank need the song's note part and table (12.1 point 4).
      if (fx.bank.notes && !packed.notes) throw new RangeError('an effect bank with note forms needs the song\'s note part');
      if (fx.bank.notes) d.EFFNOTES = true;
      if (fx.bank.pitch) d.EFFPITCH = true;
      if (fx.bank.hiss) { d.HISS = true; d.DEPTHH = fx.bank.depths[1]; }
      if (fx.lists) {
        d.LISTLEN = fx.lists.bytes.length;
        d.LISTLOOP = fx.lists.at;
        if (fx.lists.bits) { d.LISTBITS = true; d.LISTFRAMES = fx.lists.frames; }
      } else {
        d.LISTLEN = 0;
        d.EFFCH = fx.channel;
      }
    }
    return d;
  }
  function mixedPlayer(packed, options) {
    var o = Object.assign({ origin: 32768 }, options || {});
    if (o.work === undefined) o.work = 0xf000;
    if (o.effects && (o.quick || o.prog)) throw new RangeError('effects are in the Small game build only (this part)');
    // Banks are for the listening .tap (section 9): the program build,
    // Small, its song after the player.
    if (packed.banked && (!o.prog || o.quick || (o.songAt !== undefined && o.songAt !== null))) throw new RangeError('a banked song is in the Small program build only, its song after the player');
    var made = formats.z80asm.assemble(App.players.sources.mixed, { defines: definesOf(packed, o) });
    var L = made.labels;
    var size = L.player_end - o.origin;
    return { name: 'mixed', bytes: made.bytes.subarray(0, size), labels: L, origin: o.origin, work: o.work, workSize: L.work_end - o.work, size: size, defines: definesOf(packed, o),
      program: o.prog ? L.program : null, start: o.prog ? L.start : L.game_start, play: o.prog ? L.play : L.game_play, stop: o.prog ? L.stop : L.game_stop,
      // The song address at start + 15 (6.1), where the build has it.
      songAddress: L.song_address === undefined ? null : L.song_address,
      // The scratch bytes lent to the game between Play calls (6.3): one range.
      scratch: { from: L.SCRATCH, size: L.SCRATCH_END - L.SCRATCH },
      // Game effects (12.2, 12.3): the Effect jump, Effect now and Effect
      // channel; the bank and the list, which follow the player.
      effect: L.game_effect === undefined ? null : L.game_effect, effectNow: L.effect_now === undefined ? null : L.effect_now,
      effectChannel: L.effect_channel === undefined ? null : L.effect_channel,
      effectBytes: o.effects ? concat(o.effects.bank.bytes, o.effects.lists ? o.effects.lists.bytes : new Uint8Array(0)) : null,
      // The most stack Start, Play or Stop uses, the return address
      // included [M: tests/players/mixed-game.test.js, 24 December 2026].
      stack: o.effects ? STACK_EFFECTS : STACK };
  }
  function concat(a, b) {
    var out = new Uint8Array(a.length + b.length);
    out.set(a, 0);
    out.set(b, a.length);
    return out;
  }

  // ------------------------------------------------------------------ the effect bound

  // Each effect's worst frame in the build (14 point 3) [C: the path-time
  // model]: the effect played over music that writes nothing (a song of
  // silent frames, so no write of the music is held and none saved), each
  // Play call's T less the same call with no effect; the largest over its
  // frames, its End and hand-back included. The bound adds to the song's
  // worst frame the largest of these and one hand-back of a channel given
  // up (an effect started while another plays on another channel).
  // With note forms in the bank the quiet song carries the song's own
  // note table (packed), so each look-up costs what it costs in the song;
  // an effect of changeable pitch is played at every shift of its range.
  function effectBound(fx, build, packed) {
    var quiet = [];
    for (var i = 0; i < 8; i++) { var q = new Uint8Array(14); q[7] = 0x3f; q[13] = NO_WRITE; quiet.push(q); }
    var song = packMixed(quiet, { loopFrame: 0, loops: true });
    if (fx.bank.notes) {
      var tb = packed.data.subarray(packed.head, packed.head + packed.tableBytes);
      var data = new Uint8Array(16 + tb.length + 8);
      data.set(tb, 16);
      for (var j = 0; j < 4; j++) {
        var at = 16 + tb.length + 2 * j;
        data[4 * j] = data[4 * j + 2] = at & 0xff;
        data[4 * j + 1] = data[4 * j + 3] = at >> 8;
        data[at] = 7;                  // a Wait of 8 frames, then End
        data[at + 1] = END;
      }
      song = Object.assign({}, song, { data: data, notes: true, table12: packed.table12, form6: packed.form6, tableBytes: tb.length });
    }
    var worst = 0;
    var b = Object.assign({}, build, { prog: false, quick: false, bound: false, control: null });
    for (var e = 1; e <= fx.bank.count; e++) {
      var n = fx.bank.effects[e - 1].length + 2;
      var rg = fx.bank.effects[e - 1].range || { low: 0, high: 0 };
      var none = playMixed(song, n, Object.assign({}, b, { effects: { bank: fx.bank, lists: null, channel: 0, calls: function () { return null; } } })).times;
      for (var sft = rg.low; sft <= rg.high; sft++) {
        var call = [{ n: e, b: sft }];
        var one = playMixed(song, n, Object.assign({}, b, { effects: { bank: fx.bank, lists: null, channel: 0, calls: function (k) { return k === 0 ? call : null; } } })).times;
        for (var k = 0; k < n; k++) worst = Math.max(worst, one[k] - none[k]);
      }
    }
    var hissBack = fx.bank.hiss ? EFX.hbHissYes + EFX.hbClear : 0;
    return worst + EFX.hbOn - EFX.hbNone + EFX.hbHead + EFX.hbTone + EFX.hbVol + EFX.hbRet + hissBack;
  }

  // ------------------------------------------------------------------ one song

  // A song this form cannot hold as asked (import-export.md 3.1): why
  // (reason, a stand-in id until worded) and the nearest form that can.
  function cannot(reason, nearest) {
    return { ok: false, id: 'export.form-cannot', error: 'The mixed form cannot hold this song.', values: { form: 'mixed', nearest: nearest || 'mixed', reason: reason, detail: {} } };
  }

  function buildMixed(song, options) {
    var o = options || {};
    // Banks are in the Small program build only, its song after the player
    // (9.1, 13): the Small build with the song after it is the nearest.
    if (o.banked && o.prog && o.quick) return cannot('banked-quick');
    if (o.banked && o.prog && o.songAt !== undefined && o.songAt !== null) return cannot('banked-apart');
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
    // Game effects (section 12): the song's own effects, the bank packed
    // to depth 2, 1 and 0 (3.2 of the design), the channel list of the
    // planner's least harm a frame (as the compact form's) or one channel.
    // Song instruments as effects (SND-006, 12.1 point 1): options.instruments
    // [{ id, name, sample, note, length, ornament, volume, release,
    // releaseFrames }], each recorded by the engine on the target machine
    // and put after the song's own effects; options.pitch { [effect id]:
    // { low, high } }: those effects of changeable pitch over that range,
    // each checked at every shift (12.1 point 3). An instrument with the
    // buzz, or an effect that fails the check, is refused with its reason.
    var fxs = [null];
    var list = null;
    var ranges = null;
    var changeable = false;
    var bankOf = null;
    if (o.effects && !o.prog) {
      // The Quick build carries no effect reader yet (13): the Small build does.
      if (o.quick) return cannot('quick-effects');
      list = (Array.isArray(s.effects) ? s.effects : []).slice();
      var ins = o.instruments || [];
      if ((ins.length || o.pitch) && !(App.core.effects && App.core.effects.atShift)) throw new Error('src/core/effect-notes.js is not loaded');
      for (var q = 0; q < ins.length; q++) {
        var rec = App.core.effects.fromInstrument(s, ins[q]);
        if (!rec.ok) return { ok: false, id: rec.id, values: Object.assign({ effect: ins[q].id }, rec.values) };
        list.push({ id: ins[q].id, name: ins[q].name || '', frames: rec.frames });
      }
      if (!list.length) return { ok: false, id: 'export.effects.none', values: {} };
      ranges = list.map(function (e) { return o.pitch && o.pitch[e.id] ? o.pitch[e.id] : null; });
      for (var g = 0; g < list.length; g++) {
        if (!ranges[g]) continue;
        var chk = App.core.effects.rangeCheck(list[g], notes.periods, ranges[g]);
        if (!chk.ok) return { ok: false, id: chk.id, values: Object.assign({ effect: list[g].id }, chk.values) };
      }
      changeable = ranges.some(Boolean);
      var where = formats.effectListsFor(Object.assign({}, s, { effects: list }), played, o);
      var lists = listOf(where.lists);
      // The bank for each way: raw tones (every effect of fixed pitch, a
      // build without the note part), or with note forms (a build with it;
      // form 6 in effects of fixed pitch where the way has it).
      var banks = {};
      bankOf = function (depth, kind, form6) {
        var key = depth + kind + form6;
        if (!banks[key]) {
          banks[key] = { bank: kind === 'raw' ? packEffects(list, { depth: depth }) : packEffects(list, { depth: depth, notes: notes, form6: form6, pitch: ranges }),
            lists: lists, channel: where.channel };
        }
        return banks[key];
      };
      fxs = [2, 1, 0];
    }
    var tries = [];
    // A banked song (section 9, options.banked: the program build only):
    // every way cut into segments; a song too long for the five banks in
    // every way is refused (export.too-long).
    var banked = !!(o.banked && o.prog);
    var refused = null;
    var tryOne = function (way, fx) {
      var packed;
      try {
        packed = packMixed(played.frames, { loopFrame: played.loopFrame, loops: loops, notes: way.notes ? notes : null, table12: way.table12, form6: way.form6, across: way.across,
          reach: fx && fx.bank.notes ? fx.bank.reach : null, banked: banked ? o.banked : false,
          events: o.prog ? null : Array.isArray(o.events) ? o.events : o.events ? played.events : null });
      } catch (e) {
        if (!banked || e.id !== 'export.too-long') throw e;
        refused = e;
        return { table12: false };
      }
      var segBytes = packed.banked ? packed.segments.reduce(function (n, x) { return n + x.length; }, 0) : 0;
      var player = mixedPlayer(packed, { origin: o.origin === undefined ? 32768 : o.origin, work: o.work, quick: !!o.quick, prog: !!o.prog, songAt: o.songAt,
        fade: !!o.fade, songAddr: !!o.songAddr, effects: fx });
      // With the fade the figure is the bound over every Volume target and
      // Fade speed the game may write (14); with effects, the song's worst
      // frame plus the effect bound (14 point 3).
      var build = { prog: !!o.prog, quick: !!o.quick, fade: !!o.fade, songAddr: !!o.songAddr, bound: !!o.fade };
      var run = playMixed(packed, count, fx ? Object.assign({ effects: { bank: fx.bank, lists: fx.lists, channel: fx.channel } }, build) : build);
      var times = run.times.slice().sort(function (a, b) { return a - b; });
      var extra = fx ? fx.bank.bytes.length + (fx.lists ? fx.lists.bytes.length : 0) : 0;
      var musicSlowest = times[times.length - 1];
      var slowest = fx ? musicSlowest + effectBound(fx, build, packed) : musicSlowest;
      // Contended memory (14 point 4): the waits the game build counts for
      // this way's own sizes where it goes, part of the figure the way is
      // chosen by.
      var waits = o.contended ? o.contended(slowest, { player: player.size, data: extra + packed.data.length, work: player.workSize }) : 0;
      tries.push({
        packed: packed, player: player, notePart: !!way.notes, table12: packed.table12, form6: packed.form6, across: way.across, effects: fx,
        memory: player.size + extra + packed.data.length + segBytes + player.workSize, file: player.size + extra + packed.data.length + segBytes,
        slowest: slowest, contendedT: waits, bound: slowest + waits, musicSlowest: musicSlowest, typical: times[times.length >> 1], frames: run.frames
      });
      return packed;
    };
    // With an effect of changeable pitch only the ways with the note part
    // (5.2: such a game always has it); with effects of fixed pitch only,
    // each note-part way with the raw bank and with note forms in the bank.
    fxs.forEach(function (depth) {
      [true, false].forEach(function (across) {
        if (!changeable) tryOne({ notes: false, across: across }, bankOf ? bankOf(depth, 'raw', false) : null);
        [true, false].forEach(function (form6) {
          var kinds = !bankOf ? [null] : changeable ? ['notes'] : ['raw', 'notes'];
          kinds.forEach(function (kind) {
            var fx = kind ? bankOf(depth, kind, form6) : null;
            var twelve = tryOne({ notes: true, table12: true, form6: form6, across: across }, fx);
            if (twelve.table12) tryOne({ notes: true, table12: false, form6: form6, across: across }, fx);   // where the rule failed, the stored table was the one tried
          });
        });
      });
    });
    // The program build (the .tap, music to listen to) has no processor
    // limit (NFR-005): memory first alone.
    if (!tries.length) return { ok: false, id: refused.id, error: refused.message, values: refused.values };
    var within = o.prog ? tries : tries.filter(function (x) { return x.bound <= guide; });
    var pool = within.length ? within : tries;
    pool.sort(function (a, b) { return a.memory - b.memory || a.file - b.file || a.bound - b.bound; });
    var best = pool[0];
    var fxBytes = best.player.effectBytes || new Uint8Array(0);
    var bytes = new Uint8Array(best.player.size + fxBytes.length + best.packed.data.length);
    bytes.set(best.player.bytes, 0);
    bytes.set(fxBytes, best.player.size);
    bytes.set(best.packed.data, best.player.size + fxBytes.length);
    return {
      ok: true, target: machine, frames: played.frames, loopFrame: played.loopFrame, loops: loops, loop: played.loop, events: played.events,
      packed: best.packed, player: best.player, bytes: bytes, memory: best.memory, file: best.file,
      slowest: best.slowest, musicSlowest: best.musicSlowest, typical: best.typical, effects: best.effects,
      // Every effect of the bank in order (the song's, then the instruments
      // recorded) and each one's declared range (null: fixed pitch), for
      // the .asm header (12.1 point 3).
      effectList: list, ranges: ranges, notePart: best.notePart, table12: best.table12, form6: best.form6, across: best.across,
      contendedT: best.contendedT, slow: best.bound > guide, guide: guide, frameT: frameT,
      tries: tries.map(function (x) {
        return { notePart: x.notePart, table12: x.table12, form6: x.form6, across: x.across, bankNotes: !!(x.effects && x.effects.bank.notes), memory: x.memory, file: x.file, player: x.player.size, slowest: x.slowest, contendedT: x.contendedT, bound: x.bound, typical: x.typical, depths: x.packed.depths };
      })
    };
  }

  formats.MIXED = Object.freeze({ DEPTH_CAP: DEPTH_CAP, MOST_WAIT: MOST_WAIT, MOST_SHORT: MOST_SHORT, MOST_LONG: MOST_LONG, MOST_NEAR: MOST_NEAR,
    END: END, NEXT: NEXT, VOLUME: VOLUME, PATHS: Object.freeze({ small: SMALL, quick: QUICK, program: PROGRAM, fade: FADE, effects: EFX, banks: BANK }), STACK: STACK,
    BANK_BYTES: BANK_BYTES, BANK_ORDER: BANK_ORDER,
    STACK_EFFECTS: STACK_EFFECTS });
  formats.mixedItems = mixedItems;
  formats.packMixed = packMixed;
  formats.playMixed = playMixed;
  formats.mixedPlayer = mixedPlayer;
  formats.buildMixed = buildMixed;
  formats.mixedCannot = cannot;
  formats.packEffects = packEffects;
  formats.mixedEffectBound = effectBound;
  formats.mixedEffectList = listOf;
  formats.mixedInternals = { twelveValues: twelveValues, twelveEntry: twelveEntry, tableOf: tableOf, channelBytes: channelBytes, sharedBytes: sharedBytes, callBytes: callBytes };
})();
