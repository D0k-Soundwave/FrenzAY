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
//     with build ({ prog, steady, songAt }), times[k] is the call's
//     T-states by the exact path-time model of section 14 for the one
//     complete player (EXP-044; game build: Play through its jump; steady:
//     the steady writes of EXP-006; songAt: where the song's description
//     sits, as a near call's low byte may borrow); build.control(k) -> { target, speed } or null, what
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
//     15.10.4); options.steady: the steady writes (EXP-006), a bit of the
//     description, never a change to the player's bytes. The one complete
//     player (EXP-044): events, the music volume and fade always in, the
//     same bytes for every song at one place; gives also description and
//     song (the description, with effects the list, then the song data,
//     then the effect bank: what follows the player or sits apart; a set's
//     song without the bank, effects.bankFrom the offset from the
//     description's end to the one bank the set stores), songAddress and
//     songNumber (the addresses of start + 15 and start + 17), scratch
//     ({ from, size }, 6.3) and stack
//   packEffects(effects, { depth, notes, form6, pitch }) -> { bytes, count, hiss, depths,
//                volItem, effects, calls, notes, form6, form6s, pitch, reach }
//     the effect bank of section 12.2 for song.effects, packed by the same
//     packer, its calls inside the bank to `depth` levels (0 to 2): raw
//     tones, or with notes (the song's table) note forms where exact, and
//     pitch[k] { low, high } effect k of changeable pitch (12.1 point 3);
//     reach: the notes it reaches at every shift; mixedPlayer and playMixed take
//     options.effects { bank, lists (mixedEffectList), channel } for the
//     game build with effects, and playMixed effects.calls(k), the
//     game's Effect numbers, or { n, b } with the shift B, (or 'stop')
//     before Play call k
//   buildMixed(song, options) -> { ok, target, frames, loopFrame, loops, packed,
//                                  player, bytes, memory, file, slowest, typical,
//                                  notePart, tries, slow }
//   buildMixedSteps(song, options): the same as steps (a generator) for a
//     paced runner (App.core.runPaced, UIX-023): the page is handed
//     back after each way is packed and after it is played by the model
//   A way too big for one block (its song data, or its effect bank, past
//     65,535 bytes) is skipped and the others tried; only where every way
//     is too big does it throw the packer's RangeError, its bytes the
//     least any way needed (game-export.md section 5)
//     options.played { song, result }: the frames of the song on the
//     target just played by the caller, used instead of playing it again
//     (EXP-008) when song is that same song object
//     the song played for the target (128K or Pentagon) and written every
//     way 5.2 tries (raw tones; the note part with the 12-value table and
//     with the stored table, each with and without form 6; each packed with
//     calls across channels and with each channel's own sub-stream only),
//     the smallest kept by EXP-008's order (memory while playing, then
//     file), preferring one whose slowest frame is within the game-safe
//     guide (NFR-005; the program build has no limit, so memory first
//     alone). options { target, prog, songAt, songHere, origin, work, slow,
//     contended, events, fade, steady }: slow, the limit as a share of a
//     frame (default the game build's 15%); contended(slowestT, { player,
//     data, work }) -> the T-states contended memory adds where the game
//     build puts a way of those sizes (14 point 4), so each way is judged
//     against the limit by its slowest frame with them (bound; contendedT
//     in the result and each try); events true for the song's own event
//     markers (or a list), never in the program build; fade, a game that
//     moves the music volume: each way's figure is the fade's bound over
//     anything the game may write (14), the player the same either way;
//     songHere, where the song will sit when the place is known only later
//     (the game build times it there); prog, songAt and steady as for
//     mixedPlayer; with effects, instruments [{ id, sample, note, length,
//     ... }] (song instruments recorded as effects, SND-006) and pitch
//     { [effect id]: { low, high } } (effects of changeable pitch), both
//     through src/core/effect-notes.js; effectBank, a set's one bank
//     (packEffects), used for every way; banked (with prog): every way in
//     the banked form (section 9), export.too-long where none fits;
//     export.form-cannot with values.reason (stand-in ids until worded)
//     'banked-apart' for banks with the song apart
//   mixedCannot(reason, nearest) -> that refusal, nearest the form named
//     (default the mixed form)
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
// Pure: no page, no sound output. Loaded on first use, with the exporters.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var formats = App.formats = App.formats || {};

  // The bits each register of a frame holds (registers 0 to 13), and the
  // chip's state at the start of a song (mixed-player-spec.md 3).
  var MASK = [0xff, 0x0f, 0xff, 0x0f, 0xff, 0x0f, 0x1f, 0x3f, 0x1f, 0x1f, 0x1f, 0xff, 0xff, 0x0f];
  var START = [0, 0, 0, 0, 0, 0, 0, 0x3f, 0, 0, 0, 0, 0];
  var NO_WRITE = App.core.frame.NO_WRITE;
  // The song's tone period for each MIDI note from `first`, as the sequencer has them.
  function fullNoteTable(song) {
    var lookup = App.core.songPeriodLookup(song);
    var first = song.tuning && song.tuning.kind === 'table' ? song.tuning.firstNote : App.core.NOTE_MIN;
    var last = song.tuning && song.tuning.kind === 'table' ? first + song.tuning.periods.length - 1 : App.core.NOTE_MAX;
    var periods = [];
    for (var n = first; n <= last; n++) periods.push(lookup(n));
    return { first: first, periods: periods };
  }
  // The slowest frame's guideline, a share of the frame (NFR-005: a
  // guideline, not a limit), for every export of the one player (EXP-044).
  var SLOW = 0.15;
  formats.SLOW_GUIDE = SLOW;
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
  function mixedItems(frames, options) { return App.core.runSteps(mixedItemsSteps(frames, options)); }
  // The same as steps (UIX-023): yields between channels where the paced
  // run's time would be up by the next part (core.pacedDueAhead).
  function* mixedItemsSteps(frames, options) {
    var o = options || {};
    var loops = o.loops !== false;
    var loopFrame = loops ? o.loopFrame || 0 : -1;
    var table = o.notes ? tableOf(o.notes) : null;
    var end = frames.length ? frames[frames.length - 1] : null;
    // A banked song's cut frames (9.4): no Wait runs across one.
    var cutAt = {};
    (o.cuts || []).forEach(function (f) { cutAt[f] = true; });
    var channels = [];
    for (var c = 0; c < 3; c++) {
      if (App.core.pacedDueAhead()) yield;
      channels.push(channelPlaces(frames, loopFrame, end, c, table, false, cutAt));
    }
    if (App.core.pacedDueAhead()) yield;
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
      if (!ch[0] && !ch[1] && !ch[2] && !mixCh) { wait = addWait(out, wait, i, isLoop, cut[i]); continue; }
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
      if (!mask) { wait = addWait(out, wait, i, isLoop, cut[i]); continue; }
      wait = null;
      out.push({ mask: mask, vals: vals, loop: isLoop, frame: i });
    }
    return sharedKeys(out);
  }
  // Each shared place's size and the key a run's first item is looked up by.
  function sharedKeys(out) {
    out.forEach(function (t) { t.size = t.wait ? 1 : 1 + t.vals.length; t.key = t.wait ? 'w' + t.frames : 's' + t.mask + ':' + t.vals.join(','); });
    return out;
  }
  // A frame with nothing to mark (4.2, 4.3): one frame more of the Wait
  // before it, up to the longest Wait, or a Wait of its own on the loop
  // frame (the loop item), at a cut (9.4) or after a marked frame.
  // -> the Wait in force.
  function addWait(out, wait, frame, isLoop, cut) {
    if (wait && !isLoop && !cut && wait.frames < MOST_WAIT) { wait.frames++; return wait; }
    var w = { wait: true, frames: 1, loop: isLoop, frame: frame };
    out.push(w);
    return w;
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
      // A raw build has no table: an earlier song's note form is not for it.
      if ((g.rawOnly || !table) && s.form >= 4) return false;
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
  // prior: the written items of this kind in the earlier songs of a set
  // (section 11 point 4), in memory order, each { stream, chan, exp, depth,
  // size, at, key, loop, far } with `at` counted from this song's data (so
  // below 0); they are searched as this song's own earlier items are and
  // never written again. A run may not hold one whose replay reads a far
  // call (far): its offset counts from its own song's data (6.2), so from
  // this song it would point elsewhere.
  function packKind(lists, depth, kind, across, prior) { return App.core.runSteps(packKindSteps(lists, depth, kind, across, prior)); }
  // The same as steps (UIX-023): yields between places where the paced
  // run's time would be up by the next part (core.pacedDueAhead); the same items as packKind.
  function* packKindSteps(lists, depth, kind, across, prior) {
    var ticks = 0;
    var outs = [];               // every written item of this kind, in memory order
    var byKey = {};
    var pos = 0;
    var streams = [];
    (prior || []).forEach(function (p) {
      var it = { stream: p.stream, chan: p.chan, exp: p.exp, depth: p.depth, size: p.size, pos: p.pos, at: p.at, prior: true, far: p.far, key: p.key };
      if (!p.loop && !p.far) (byKey[p.key] = byKey[p.key] || []).push(outs.length);
      outs.push(it);
    });
    for (var k = 0; k < lists.length; k++) {
      var toks = lists[k];
      var first = outs.length;
      var st = kind.start();
      for (var i = 0; i < toks.length;) {
        if ((++ticks & 31) === 0 && App.core.pacedDueAhead()) yield;
        var g0 = toks[i];
        if (g0.loop) st = kind.start();      // the running base cleared at the loop item
        var best = null;
        var cands = g0.loop ? [] : candidates(byKey, g0);
        for (var q = 0; q < cands.length; q++) {
          var a = cands[q];
          if (!across && (outs[a].prior ? outs[a].chan : outs[a].stream) !== k) continue;
          var shift = kind.pitched ? null : 0;
          var sim = kind.copy(st);
          var ti = i;
          var cnt = 0;
          var d = 0;
          var src = 0;
          for (var b = a; b < outs.length && outs[b].stream === outs[a].stream && cnt < MOST_LONG; b++) {
            var ob = outs[b];
            if (ob.far || ti + ob.exp.length > toks.length) break;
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
        item.key = key;
        if (toks[item.from].loop) item.loop = true;
        else (byKey[key] = byKey[key] || []).push(outs.length);
        outs.push(item);
        pos += item.size;
      }
      pos += 1;                  // its End (at most)
      streams.push({ first: first, count: outs.length - first });
    }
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
    else b.push(src.at & 0xff, (src.at >> 8) & 0xff);   // below 0: an earlier song of a set, 16 bits round (6.2)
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
  function packMixed(frames, options) { return App.core.runSteps(packMixedSteps(frames, options)); }
  // The same as steps (UIX-023), for the build's paced run.
  function* packMixedSteps(frames, options) {
    var o = options || {};
    var loops = o.loops !== false;
    var loopFrame = loops ? o.loopFrame || 0 : -1;
    var depth = o.depth || DEPTH_CAP;
    if (depth < 1 || depth > DEPTH_CAP) throw new RangeError('the depth is 1 to ' + DEPTH_CAP);
    var cuts = o.cuts ? o.cuts.slice() : o.banked ? cutsFor(frames, o) : null;
    if (cuts) cuts.forEach(function (f, i) { if (!(f > (i ? cuts[i - 1] : 0) && f < frames.length)) throw new RangeError('the cut frames must rise inside the song'); });
    if (cuts && cuts.length >= BANK_ORDER.length) throw tooLong();
    var items = yield* mixedItemsSteps(frames, { loops: loops, loopFrame: loopFrame, notes: o.notes, events: o.events, cuts: cuts });
    var table = o.notes ? tableOf(o.notes) : null;
    // options.prior { ch, sh, bytes, at }: the earlier songs of a set
    // (section 11 point 4): their written items of each kind (packKind) and
    // their bytes from `at` (below 0) up to this song's data, for the model.
    var prior = o.prior && !cuts ? o.prior : null;
    var segs = yield* segmentPacksSteps(items, cuts ? [0].concat(cuts, [frames.length]) : null, depth, channelKind(table, !!table && o.form6 !== false), o.across !== false, prior);

    // The notes reached, pitches included (5.1 point 5), and the table.
    var reached = {};
    var volItems = 0;
    var form6s = 0;
    var eventItems = 0;
    segs.forEach(function (pk) {
      pk.sh.outs.forEach(function (it) { if (!it.prior && it.lit && it.lit.mask & 16) eventItems++; });
      pk.ch.outs.forEach(function (it) {
        if (it.prior) return;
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
    var stats = { calls: 0, nearCalls: 0, pitchCalls: 0, crossCalls: 0, songCalls: 0 };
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
      // The size it would take goes with the error, for the refusal's count.
      if (placed.at > 0xffff) throw Object.assign(new RangeError('the song data is too big for one block'), { bytes: placed.at });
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
      // For the later songs of a set (section 11 point 4) and the model:
      // kept off the result's own fields.
      Object.defineProperty(out, 'written', { value: writtenOf(segs[0]) });
      if (prior) Object.defineProperty(out, 'before', { value: { bytes: prior.bytes, at: prior.at } });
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
  function segmentPacks(items, bounds, depth, kindC, across, prior) { return App.core.runSteps(segmentPacksSteps(items, bounds, depth, kindC, across, prior)); }
  function* segmentPacksSteps(items, bounds, depth, kindC, across, prior) {
    if (!bounds) {
      var ch = yield* packKindSteps(items.channels, depth, kindC, across, prior && prior.ch);
      return [{ ch: ch, sh: yield* packKindSteps([items.shared], depth, sharedKind, true, prior && prior.sh) }];
    }
    var out = [];
    for (var s = 0; s + 1 < bounds.length; s++) {
      var chs = items.channels.map(placesIn(bounds[s], bounds[s + 1]));
      var shl = placesIn(bounds[s], bounds[s + 1])(items.shared);
      var chOf = yield* packKindSteps(chs, depth, kindC, across);
      out.push({ ch: chOf, sh: yield* packKindSteps([shl], depth, sharedKind, true), lists: chs, shared: shl });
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
    groups.push({ pack: pk.sh, first: pk.sh.streams[0].first, count: pk.sh.streams[0].count, end: ends[3], bytesOf: sharedBytes });
    return { groups: groups, at: layGroups(groups, at) };
  }
  // Groups of items ({ pack, first, count, end, bytesOf }) laid out one
  // after another from `at`, each followed by its end byte where it has
  // one: each item's place and each call's size, each group's start, loop
  // item and depth. -> the address after the last. Used by the song's
  // blocks and by the effect bank (12.2).
  function layGroups(groups, at) {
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
    return at;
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
          if (src.prior) stats.songCalls++;
          else if (src.stream !== it.stream) stats.crossCalls++;
          if (dist <= MOST_NEAR) stats.nearCalls++;
          b = callBytes(it, src, dist);
        } else b = g.bytesOf(it.lit);
        if (b.length !== it.size) throw new Error('an item\'s size moved');
        data.set(b, it.at);
      }
      if (g.end) data[g.start + sizeOf(g)] = g.end;
    });
  }

  // A song's written items of each kind as a later song of its set
  // searches them (packKind's prior), `at` counted from this song's data:
  // far marks an item whose replay reads a far call (the call itself, or a
  // call whose run holds one).
  function writtenOf(pk) {
    var list = function (pack, chanOf) {
      var far = [];
      return pack.outs.map(function (it) {
        if (it.prior) { far.push(it.far); return null; }
        var f = false;
        if (it.call !== undefined) {
          f = it.at - pack.outs[it.call].at > MOST_NEAR;
          for (var x = it.call; !f && x < it.call + it.count; x++) f = far[x];
        }
        far.push(f);
        return { chan: chanOf(it), exp: it.exp, depth: it.depth, size: it.size, at: it.at, key: it.key, loop: !!it.loop, far: f };
      }).filter(Boolean);
    };
    return { ch: list(pk.ch, function (it) { return it.stream; }), sh: list(pk.sh, function () { return 3; }) };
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
    var whole = null;
    while (from < n) {
      var rest = span(from, n);
      if (whole === null) whole = rest.pl.at;
      if (rest.pl.at <= room) break;
      if (cuts.length + 1 >= BANK_ORDER.length) throw tooLong(whole);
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
  // stream says it ({ n: the bytes it needs at the least, max }): n is the
  // song's data packed as one block, which no cut makes smaller.
  function tooLong(n) {
    var e = new RangeError('the song needs more than five banks');
    e.id = 'export.too-long';
    e.values = { n: n === undefined ? null : n, max: BANK_ORDER.length * BANK_BYTES };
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
          out.push({ mask: 1, vals: [x.noise], loop: false, frame: i });
          return;
        }
        wait = addWait(out, wait, i, false, false);
      });
      shareds.push(sharedKeys(out));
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
    // Each effect's channel sub-stream ending with End, then the shared
    // sub-streams of those that hiss, with none (12.2).
    var groups = [];
    ch.streams.forEach(function (st) { groups.push({ pack: ch, first: st.first, count: st.count, end: END, bytesOf: channelBytes }); });
    sh.streams.forEach(function (st) { groups.push({ pack: sh, first: st.first, count: st.count, end: 0, bytesOf: sharedBytes }); });
    var at = layGroups(groups, head);
    var volItem = ch.outs.some(function (it) { return it.call === undefined && !!it.lit.volItem; });
    if (at > 0xffff) throw Object.assign(new RangeError('the effect bank is too big for one block'), { bytes: at });
    var bytes = new Uint8Array(at);
    bytes[0] = list.length;
    var stats = { calls: 0, nearCalls: 0, pitchCalls: 0, crossCalls: 0 };
    writeGroups(groups, bytes, stats);
    var calls = stats.calls;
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

  // The T-states of each path through the one complete player (EXP-044,
  // section 14), counted from the instructions of src/players/mixed.asm
  // [C: the Z80's own timings, 30 December 2026] and checked equal to the
  // Z80 core on every frame of every test song (tests/players/mixed-player.test.js).
  // A path changes when the player does: the test fails until this table is
  // made again. Each figure runs from the label named to the next one named.
  var PATH = {
    // Play (6.5): its jump (the game's entry), the tests of steady writes,
    // of the fade's put-back and of an Effect asked for, each not taken
    // (30, 27, 27), and of Finished (24 not taken, 29 taken); a test taken
    // adds 7 for the call and then the routine. Then each sub-stream's load
    // and call (A 37, the others 40); without effects the jump past the
    // list's step (29), with them 24 and its call (17); Effect now's test
    // (27, or 34 and efxgo); the calls of the R7 step, the fade and its
    // lowering (17 each); the test of steady writes at the end (25, then the
    // write of all 14 pairs; 31 with steady writes, which wrote them first).
    jump: 10, steadyTest: 30, fadebackTest: 27, requestTest: 27, taken: 7, live: 24, over: 29,
    subA: 37, subOther: 40, noEffects: 29, listCall: 41, effectTest: 27, call: 17, endTest: 25, endSteady: 31,
    flush: 927, fadeback: 105,
    // One sub-stream (6.4): waiting (52), or read to its first item (78).
    waitOn: 52, read: 78,
    // From an item's first byte: a call's control byte (58 short, 66 long),
    // its pitch (40 none, 52 a shift), near (56, 67 where the low byte
    // borrows) or far (110 music, 121 an effect's); the push (214), back to
    // the next item. A Wait (77); a volume item (99 + place + 41 music, 239
    // an effect's); a frame item to its channel's part (125 + place music,
    // 238 the effect's channel) or to the shared part (123, the effect's
    // 149); an End (104 music, 99 the effect's).
    callShort: 58, callLong: 66, flat: 40, pitch: 52, near: 56, nearBorrow: 67, far: 110, farEffect: 121, push: 214,
    wait: 77, vitem: 116, vput: 41, vitemEffect: 239, frame: 142, frameEffect: 238, shared: 123, sharedEffect: 149,
    end: 104, endEffect: 99,
    // place: a channel's slot in the buffer (76), or the copy where the
    // effect holds it (49); placef alone 52.
    place: 76, placeHeld: 49, placef: 52,
    // A channel's frame item: its head (31); raw tones, the low byte (20
    // absent, 43 present) and the high (28, 43); a note form: form 6 (199),
    // forms 4 and 5 to the table (151), the 12 values (151 + 66 an octave)
    // or the table in full (97), the base kept (125), the offset (33 none,
    // 97 form 5), both bytes (36); the volume (33 absent, 60 present); the
    // mixer bits (100 music; the effect's 119 hissing, 135 quiet, 168 quiet
    // with R6 to hand back).
    chan: 31, loAbsent: 20, loPresent: 43, hiAbsent: 28, hiPresent: 43,
    form6: 199, toTable: 151, twelve: 151, octave: 66, stored: 97, gotp: 125, form4: 33, form5: 97, nr: 36,
    volAbsent: 33, volPresent: 60, mix: 100, emixHiss: 119, emixQuiet: 135, emixBack: 168,
    // The shared item: R6 (37 absent, 92 held by the effect, 100 written),
    // R11 (20, 41), R12 (20, 54), R13 (20, 61), the event (20, 62); the
    // effect's shared item (27 without R6, 63 with).
    r6Absent: 37, r6Held: 92, r6: 100, r11Absent: 20, r11: 41, r12Absent: 20, r12: 54, r13Absent: 20, r13: 61,
    evAbsent: 20, ev: 62, efsNone: 27, efs: 63,
    // The item done (48), then the calls: none open (43), one still running
    // (72), each one ended (176).
    done: 48, empty: 43, inCall: 72, back: 176,
    // An End: a looping song's (+183 to the next item), banked (+31 to
    // b_end: Next segment 763 to the next item, a looping End 822, each with
    // interrupts on at the call (1 T more with them off: select keeps the
    // interrupt state as found, 9.7), a song's
    // end 56 more); a song's end (+50 to its stop: silence, the effect's
    // step, the R7 step, 10 back to the end test).
    endLoop: 183, toBanked: 31, nextSeg: 763, loopSeg: 822, bankedFin: 56, toStop: 50, stopPop: 10, stopBack: 10,
    // silence (286 + its three places), fxs (28 with no effect, 22 then
    // efxgo), efxgo (68 + the effect's sub-stream, 95 + both with hiss),
    // ended (17) and the hand-back (31 none; 143 after the song's end, 231,
    // 252 with R6 back; each + 71 for the volume).
    silence: 286, fxsNone: 28, fxsOn: 22, efxgo: 68, efxgoEnded: 40, efxgoHiss: 95, ended: 37, handNone: 31, handFin: 143, hand: 231, handR6: 252, handVol: 71,
    // The R7 step (98; 228 with an effect), the fade (from 42, 44 with a
    // target above 15: at the target 41, jumping 69, counting 102, a step
    // up 140, down 145), the lowering (31 at full volume; else 328 + its
    // three lowerings, + 31 with no channel held, 174 with one), a lowering
    // (54, 62 at 0, 56 the buzz bit, 64 the buzz bit at Volume now 0).
    step7: 98, step7Effect: 228,
    fadePre: 42, fadePreHigh: 44, fadeAt: 41, fadeJump: 69, fadeCount: 102, fadeUp: 140, fadeDown: 145,
    fadeoutFull: 31, fadeout: 328, fadeoutFree: 31, fadeoutHeld: 174, lower: 54, floor: 62, buzz: 56, buzzOff: 64,
    // An Effect asked for (fxreq): to Stop (50, 74 a number past the bank)
    // then 27 and the hand-back; a number on the channel held (115) or
    // another (318 and the hand-back), then 46; the head 142 (150 a
    // changeable pitch), the state 198 (+ 61 with hiss), each state 105.
    reqStop: 50, reqPast: 74, stopEffect: 27, reqSame: 115, reqOther: 318, reqSet: 46, head: 142, headPitch: 150, state: 198, stateHiss: 61, estate: 105,
    // The list's step: runs (84 on, 242 the next run, 382 the loop), two
    // bits a frame (130 the same byte, 147 the next, 280 the loop; each +
    // the bits' read, 90 + 31 a shift).
    runsOn: 84, runsNext: 235, runsLoop: 375, bitsSame: 130, bitsNext: 147, bitsLoop: 273, bits: 90, bitsShift: 31
  };
  // The program build's own frame (10.1), outside Play and the song bar,
  // from the HALT's end to the next HALT: call play 17; ld a,(finished) 13,
  // or a 4, jr nz 7; ld a,#3F 7 (the end keys' half-rows, EXP-015), in
  // a,(#FE) 11, cpl 4, and 1 7, ret 10; the loop's jr 12, call 17, ei 4,
  // halt 4 (the interrupt itself is the machine's); the bar's call 17 more
  // (EXP-015).
  var PROGRAM = { frame: 117, barCall: 17 };
  // The most stack Start, Play, Stop or Effect uses, the return address
  // included [M: test 15].
  var STACK = 10;
  var STACK_EFFECTS = 10;
  // The buffer's pairs in the order they are written (6.5): the register
  // of each, R12's second pair the one R13 takes when the song writes it.
  var PAIRS = [0, 1, 8, 2, 3, 9, 4, 5, 10, 6, 11, 12, 12, 7];

  // Where the song's parts sit in the machine (the near call's low byte
  // depends on it): build.songAt the description's address, else straight
  // after the player at build.origin (default #8000). The song is its
  // description, with effects the list, then the song data; the effect bank
  // after the song data, or where the set stores it once (effects.bankAt,
  // section 11).
  function placesOf(packed, build) {
    var b = build || {};
    var fx = b.effects || null;
    var at = b.songAt !== undefined && b.songAt !== null ? b.songAt
      : assembled({ ORIGIN: b.origin === undefined ? 32768 : b.origin, WORK: 0xf000, PROG: b.prog ? true : undefined }).labels.player_end;
    var desc = fx ? 16 : 5;
    var data = at + desc + (fx ? effectListOf(fx).bytes.length : 0);
    var bank = fx && fx.bankAt !== undefined && fx.bankAt !== null ? fx.bankAt : data + packed.data.length;
    return { song: at, bank: bank, data: data };
  }

  function playMixed(packed, count, build) { return App.core.runSteps(playMixedSteps(packed, count, build)); }
  // The same as steps (UIX-023): yields between frames where the paced
  // run's time would be up by the next part (core.pacedDueAhead).
  function* playMixedSteps(packed, count, build) {
    var d = packed.data;
    // A song of a set calling into earlier songs (section 11 point 4): the
    // 64K the player's 16-bit sums reach, counted from this song's data, the
    // earlier songs' bytes just below it.
    if (packed.before) {
      d = new Uint8Array(0x10000);
      d.set(packed.data, 0);
      d.set(packed.before.bytes, 0x10000 + packed.before.at);
    }
    var P = PATH;
    var timed = !!build;
    var prog = !!(build && build.prog);
    var steady = !!(build && build.steady);
    var bound = !!(build && build.bound);
    var control = build && build.control;
    // Game effects (section 12): fx { bank (packEffects), lists (listOf)
    // or channel, calls(k) -> [n | { n, b } | 'stop'], what the game calls
    // before Play call k (Effect with A = n and B = b, or Stop) }.
    var fx = !prog && build && build.effects ? build.effects : null;
    var bank = fx ? fx.bank.bytes : null;
    var effn = fx ? fx.bank.count : 0;
    var list = fx ? effectListOf(fx) : null;
    var where = timed ? placesOf(packed, build) : { song: 0, bank: 0, data: 0 };
    var word = function (mem, at) { return mem[at] | (mem[at + 1] << 8); };
    // The block's bytes and the working memory the player keeps (6.1, 6.3).
    var volumeNow = 15;
    var target = 15;
    var speed = 0;
    var fadec = 0;
    var ev = 0;
    var evCount = 0;
    var hev = 0;
    var hcnt = 0;
    var finished = 0;
    var hfin = 0;
    var effNow = 0;
    var effCh = 0;
    // The buffer of 14 pairs (OUTB) as Start leaves it; the effect's copy
    // of the channel it holds (EB: tone low, high, volume at 0, 2, 4).
    var outb = new Uint8Array(28);
    PAIRS.forEach(function (r, i) { outb[2 * i] = r; });
    outb[27] = 0x3f;
    var eb = new Uint8Array(5);
    var heldCh = 0xff;
    var r6h = 0;
    var s6 = 0;
    var fd = 0;
    var mvs = [0, 0, 0];
    var mx = [9, 9, 9];
    var emix = 0;
    var eflg = 0;
    var epnd = 0;
    var ereq = 0;
    var ereqb = 0;
    var base = [0, 0, 0, 0, 0];
    var regs = new Uint8Array(16);
    for (var r = 0; r < 13; r++) regs[r] = START[r];
    var frames = [];
    var writes = [];
    var stops = [];
    var times = [];
    var game = [];
    var effects = [];
    var deepest = [0, 0, 0, 0];
    var tableAt = packed.tableAt === undefined ? packed.head : packed.tableAt;
    var lowest = packed.notes ? d[tableAt] : 0;
    var stored = !!packed.notes && !packed.table12;
    // A banked song (section 9): the segment paged in, each read from its
    // first byte at #C000; Next segment and a looping song's End set all
    // four positions (9.5, 9.6). early counts form 6 items read before
    // their sub-stream's first note form since the start, a cut or the loop
    // (5.1 point 6, 9.4): 0 in every song the packer writes.
    var segData = packed.banked ? packed.segments : null;
    var seg = 0;
    var segs = [];
    var noteSeen = [false, false, false];
    var early = 0;
    var at = [];
    var subs = [];
    for (var k = 0; k < 4; k++) subs.push({ wait: 0, pos: word(d, k * (packed.loops ? 4 : 2)), stack: [], pitch: 0 });
    var esubs = [null, null];
    var seat = function (mem, from, stepBy) {
      for (var q = 0; q < 4; q++) subs[q].pos = word(mem, from + q * stepBy);
      noteSeen = [false, false, false];
    };
    // The list of the effect's channel (12.3): its place, shift, frames left, channel now.
    var lpos = 0;
    var lsh = 0;
    var lleft = 0;
    var lch = 0;
    var lbits = function (pos, sh) { lpos = pos; lsh = sh; lch = (list.bytes[pos] >> (2 * sh)) & 3; return P.bits + P.bitsShift * sh; };
    var lrun = function (pos) {
      var b = list.bytes;
      if (b[pos] === 0xff) pos = list.at;
      lpos = pos;
      lch = b[pos] >> 6;
      lleft = (((b[pos] & 0x3f) << 8) | b[pos + 1]) + 1;
    };
    if (list) { if (list.bits) { lleft = list.frames; lbits(0, 0); } else lrun(0); }
    var lstep = function () {
      var n = (lleft - 1) & 0xffff;
      if (n) {
        lleft = n;
        if (!list.bits) return P.runsOn;
        if (lsh + 1 < 4) return P.bitsSame + lbits(lpos, lsh + 1);
        return P.bitsNext + lbits(lpos + 1, 0);
      }
      if (list.bits) { lleft = list.frames - list.at; return P.bitsLoop + lbits(list.at >> 2, list.at & 3); }
      var loops = list.bytes[lpos + 2] === 0xff;
      lrun(lpos + 2);
      return loops ? P.runsLoop : P.runsNext;
    };
    // place: the slot a music write of channel c goes to, the buffer or the
    // effect's copy where the effect holds the channel.
    var slotOf = function (c) { return c === heldCh ? { m: eb, at: 0 } : { m: outb, at: 1 + 6 * c }; };
    var placeT = function (c) { return c === heldCh ? P.placeHeld : P.place; };
    var lowerOf = function (v) {
      if (v & 16) return { value: volumeNow > 0 ? v : 0, T: bound ? P.buzzOff : volumeNow > 0 ? P.buzz : P.buzzOff };
      var x = v + volumeNow - 15;
      return { value: x >= 0 ? x : 0, T: bound ? P.buzzOff : x >= 0 ? P.lower : P.floor };
    };
    var w = null;
    var out = function (reg, v) { regs[reg] = v; w.push({ reg: reg, value: v }); };
    var flush = function () {
      for (var i = 0; i < 14; i++) out(outb[2 * i], outb[2 * i + 1]);
      outb[24] = 12;
      outb[25] = outb[23];
      ev = hev;
      evCount = hcnt;
      finished = hfin;
    };
    var fadeback = function () {
      fd = 0;
      outb[5] = mvs[0];
      outb[11] = mvs[1];
      outb[17] = mvs[2];
      return P.fadeback;
    };
    var silence = function () {
      var t = P.silence;
      hfin = 1;
      for (var c = 2; c >= 0; c--) { t += placeT(c); var sl = slotOf(c); sl.m[sl.at + 4] = 0; }
      mx = [9, 9, 9];
      return t;
    };
    var step7 = function () {
      var m = mx.slice();
      if (effNow) m[effCh] = emix;
      outb[27] = m[0] + 2 * (m[1] + 2 * m[2]);
      return effNow ? P.step7Effect : P.step7;
    };
    var fade = function () {
      var to = target > 15 ? 15 : target;
      var t = target < 16 ? P.fadePre : P.fadePreHigh;
      if (bound) return P.fadePreHigh + P.fadeDown;
      if (to === volumeNow) { fadec = 0; return t + P.fadeAt; }
      if (speed === 0) { volumeNow = to; return t + P.fadeJump; }
      var n = (fadec + 1) & 0xff;
      if (n < speed) { fadec = n; return t + P.fadeCount; }
      fadec = 0;
      if (to > volumeNow) { volumeNow++; return t + P.fadeUp; }
      volumeNow--;
      return t + P.fadeDown;
    };
    var fadeout = function () {
      if (volumeNow === 15 && !bound) return P.fadeoutFull;
      var t = P.fadeout;
      fd = 1;
      for (var c = 0; c < 3; c++) {
        mvs[c] = outb[5 + 6 * c];
        var lw = lowerOf(mvs[c]);
        outb[5 + 6 * c] = lw.value;
        t += lw.T;
      }
      if (heldCh >= 3) return t + P.fadeoutFree;
      outb[5 + 6 * heldCh] = mvs[heldCh];
      return t + P.fadeoutHeld;
    };
    var handback = function () {
      if (heldCh >= 3) return P.handNone;
      var c = heldCh;
      var t;
      heldCh = 0xff;
      if (hfin) t = P.handFin;
      else {
        outb[1 + 6 * c] = eb[0];
        outb[3 + 6 * c] = eb[2];
        if (r6h) { outb[19] = s6; t = P.handR6; } else t = P.hand;
      }
      outb[5 + 6 * c] = eb[4];
      r6h = 0;
      return t + P.handVol;
    };
    var estate = function (pos, pitch) { return { wait: 0, pos: pos, stack: [], pitch: pitch }; };
    var fxreq = function () {
      epnd = 0;
      var n = ereq;
      if (n === 0 || effn < n) { effNow = 0; return (n === 0 ? P.reqStop : P.reqPast) + P.stopEffect + handback(); }
      var e = lch;
      var t;
      if (heldCh === e) t = P.reqSame;
      else {
        t = P.reqOther + handback();
        heldCh = e;
        eb[0] = outb[1 + 6 * e];
        eb[2] = outb[3 + 6 * e];
        eb[4] = outb[5 + 6 * e];
      }
      effNow = n;
      effCh = e;
      t += P.reqSet;
      var h = word(bank, 1 + 2 * (n - 1));
      var changeable = bank[h] & 2;
      t += changeable ? P.headPitch : P.head;
      eflg = bank[h] & 1;
      esubs[0] = estate(word(bank, h + 1), changeable ? ereqb : 0);
      t += P.state + P.estate;
      if (eflg) { esubs[1] = estate(word(bank, h + 3), 0); t += P.stateHiss + P.estate; }
      return t;
    };
    var T = 0;
    // One sub-stream's frame (6.4): k 0 to 2 a channel, 3 shared, 4 the
    // effect's channel, 5 its hiss; gives 'end' where a song that ends read
    // its End (the stop already done), 'ended' where the effect read its own.
    var readSub = function (k, s) {
      var isFx = k >= 4;
      var mem = isFx ? bank : segData ? segData[seg] : d;
      var memAt = isFx ? where.bank : segData ? 0xc000 : where.data;
      if (s.wait > 0) { s.wait--; T += P.waitOn; return null; }
      T += P.read;
      var pos = s.pos;
      for (;;) {
        var c = mem[pos];
        if (c >= CALL) {
          var n = c & 31;
          var t = 0;
          var from = pos;
          pos++;
          if (n) T += P.callShort;
          else { n = mem[pos++]; T += P.callLong; }
          if (c & CALL_PITCH) { t = mem[pos++]; T += P.pitch; } else T += P.flat;
          var run;
          if (c & CALL_NEAR) {
            var dist = mem[pos++];
            run = (from - dist) & 0xffff;
            T += ((memAt + from) & 0xff) < dist ? P.nearBorrow : P.near;
          } else {
            run = word(mem, pos);
            pos += 2;
            T += isFx ? P.farEffect : P.far;
          }
          s.stack.push({ ret: pos, left: n, pitch: s.pitch });
          if (k < 4) deepest[k] = Math.max(deepest[k], s.stack.length);
          s.pitch = (s.pitch + t) & 0xff;
          pos = run;
          T += P.push;
          continue;
        }
        if (c < VOLUME) {
          s.wait = c;
          pos++;
          T += P.wait;
          break;
        }
        if (c < 0x40) {
          // a volume item: this channel's volume, nothing else
          pos++;
          if (isFx) { outb[5 + 6 * effCh] = c & 15; T += P.vitemEffect; } else {
            var vs = slotOf(k);
            T += P.vitem + placeT(k) + P.vput;
            vs.m[vs.at + 4] = c & 15;
          }
          break;
        }
        if (c >= NEXT) {
          if (isFx) {
            // the effect's End (12.4.3): Effect now 0, its channel handed back
            T += P.endEffect + P.ended;
            effNow = 0;
            T += handback();
            return 'ended';
          }
          T += P.end;
          if (segData) {
            T += P.toBanked;
            if (c === NEXT) {
              // Next segment (9.5): the next segment, every position at its starts
              seg++;
              seat(segData[seg], 0, 2);
              mem = segData[seg];
              pos = s.pos;
              T += P.nextSeg;
              continue;
            }
            if (packed.loops) {
              // A's End in a banked song (9.6): the loop segment, every position at its loop offset
              seg = packed.loopSegment;
              seat(d, 2, 4);
              mem = segData[seg];
              pos = s.pos;
              T += P.loopSeg;
              continue;
            }
            T += P.bankedFin;
          } else if (packed.loops) {
            pos = word(d, k * 4 + 2);
            T += P.endLoop;
            if (k < 3) noteSeen[k] = false;
            continue;
          }
          // a song's end: silence, the effect's frame, the R7 step, then the end test
          if (!segData) T += P.toStop;
          T += P.stopPop + P.call + silence() + P.call;
          if (effNow) { T += P.fxsOn; efxgo(); } else T += P.fxsNone;
          T += P.call + step7() + P.stopBack;
          return 'end';
        }
        // a frame item
        pos++;
        if (k === 3) {
          T += P.shared;
          if (c & 1) { s6 = mem[pos++]; if (r6h) T += P.r6Held; else { outb[19] = s6; T += P.r6; } } else T += P.r6Absent;
          if (c & 2) { outb[21] = mem[pos++]; T += P.r11; } else T += P.r11Absent;
          if (c & 4) { outb[23] = outb[25] = mem[pos++]; T += P.r12; } else T += P.r12Absent;
          if (c & 8) { outb[25] = mem[pos++]; outb[24] = 13; T += P.r13; } else T += P.r13Absent;
          if (c & 16) { hev = mem[pos++]; hcnt = (hcnt + 1) & 0xff; T += P.ev; } else T += P.evAbsent;
          break;
        }
        if (k === 5) {
          T += P.sharedEffect;
          if (c & 1) { outb[19] = mem[pos++]; T += P.efs; } else T += P.efsNone;
          break;
        }
        var sl;
        if (isFx) { sl = { m: outb, at: 1 + 6 * effCh }; T += P.frameEffect; } else { sl = slotOf(k); T += P.frame + placeT(k); }
        T += P.chan;
        var form = ((c >> 1) & 3) | ((c >> 3) & 4);
        if (form < 4) {
          if (form & 1) { sl.m[sl.at] = mem[pos++]; T += P.loPresent; } else T += P.loAbsent;
          if (form & 2) { sl.m[sl.at + 2] = mem[pos++]; T += P.hiPresent; } else T += P.hiAbsent;
        } else {
          var p;
          if (k < 3) {
            if (form === 6 && !noteSeen[k]) early++;
            if (form !== 6) noteSeen[k] = true;
          }
          if (form === 6) {
            var off = mem[pos++];
            p = (base[k] + (off > 127 ? off - 256 : off)) & 0xffff;
            T += P.form6;
          } else {
            var i = (mem[pos++] + s.pitch - lowest) & 0xff;
            T += P.toTable;
            if (stored) { p = word(d, tableAt + 1 + 2 * i); T += P.stored; } else {
              var oct = Math.floor(i / 12);
              p = ((word(d, tableAt + 1 + 2 * (i % 12)) >> (1 + oct)) + 1) >> 1;
              T += P.twelve + P.octave * oct;
            }
            base[k] = p;
            T += P.gotp;
            if (form === 5) {
              var ro = mem[pos++];
              p = (p + (ro > 127 ? ro - 256 : ro)) & 0xffff;
              T += P.form5;
            } else T += P.form4;
          }
          sl.m[sl.at] = p & 0xff;
          sl.m[sl.at + 2] = p >> 8;
          T += P.nr;
        }
        if (c & 0x10) { sl.m[sl.at + 4] = mem[pos++]; T += P.volPresent; } else T += P.volAbsent;
        if (!isFx) { mx[k] = c & 9; T += P.mix; } else {
          emix = c & 9;
          if (!(emix & 8)) { r6h = 1; T += P.emixHiss; } else if (r6h) { r6h = 0; outb[19] = s6; T += P.emixBack; } else T += P.emixQuiet;
        }
        break;
      }
      // the item done: count it off the calls it ends
      T += P.done;
      while (s.stack.length) {
        var top = s.stack[s.stack.length - 1];
        top.left = (top.left - 1) & 0xff;
        if (top.left > 0) break;
        pos = top.ret;
        s.pitch = top.pitch;
        s.stack.pop();
        T += P.back;
      }
      T += s.stack.length ? P.inCall : P.empty;
      s.pos = pos;
      return null;
    };
    // Play's step 5 (6.5): the effect's channel, then its hiss.
    var efxgo = function () {
      effects.push(f);
      T += P.efxgo;
      if (readSub(4, esubs[0]) === 'ended') { T += P.efxgoEnded - P.efxgo; return; }
      if (!eflg) return;
      T += P.efxgoHiss - P.efxgo;
      readSub(5, esubs[1]);
    };
    for (var f = 0; f < count; f++) {
      if ((f & 15) === 0 && App.core.pacedDueAhead()) yield;
      w = [];
      T = 0;
      // What the game calls before this Play call: Effect (its number and
      // the shift in B, taken at the next Play) or Stop, whose own writes
      // are kept apart (stops[k]).
      var sw = [];
      (fx && fx.calls ? fx.calls(f) || [] : []).forEach(function (call) {
        if (call === 'stop') {
          var keep = w;
          w = sw;
          if (fd) fadeback();
          silence();
          step7();
          fadeout();
          flush();
          w = keep;
          return;
        }
        if (!effn) return;
        ereq = call !== null && typeof call === 'object' ? call.n : call;
        ereqb = call !== null && typeof call === 'object' ? call.b || 0 : 0;
        epnd = 1;
      });
      // What the game writes before this Play call (Volume target, Fade speed).
      var asked = control ? control(f) : null;
      if (asked) { if (asked.target !== undefined) target = asked.target; if (asked.speed !== undefined) speed = asked.speed; }
      T += prog ? 0 : P.jump;
      T += P.steadyTest;
      if (steady) { T += P.taken + P.flush; flush(); }
      T += P.fadebackTest;
      if (fd) T += P.taken + fadeback();
      T += P.requestTest;
      if (epnd) T += P.taken + fxreq();
      var stopped = false;
      if (!hfin) {
        T += P.live;
        for (k = 0; k < 4 && !stopped; k++) {
          T += k ? P.subOther : P.subA;
          if (readSub(k, subs[k]) === 'end') stopped = true;
        }
        if (!stopped) {
          if (effn) T += P.listCall + lstep(); else T += P.noEffects;
        }
      } else T += P.over;
      if (!stopped) {
        if (hfin || effn) {
          T += P.effectTest;
          if (effNow) { T += P.taken; efxgo(); }
        }
        T += P.call + step7() + P.call + fade() + P.call + fadeout();
      }
      if (steady) T += P.endSteady; else { T += P.endTest + P.flush; flush(); }
      var fr = new Uint8Array(14);
      for (r = 0; r < 13; r++) fr[r] = regs[r];
      fr[13] = NO_WRITE;
      w.forEach(function (x) { if (x.reg === 13) fr[13] = x.value; });
      frames.push(fr);
      writes.push(w);
      stops.push(sw);
      game.push({ event: ev, count: evCount, volumeNow: volumeNow, finished: finished, effectNow: effNow, effectChannel: effCh, list: lch });
      segs.push(seg);
      if (build && build.trace) at.push(subs.map(function (x) { return x.pos; }));
      if (timed) times.push(T);
    }
    return { frames: frames, writes: writes, stops: stops, times: timed ? times : null, depth: Math.max.apply(null, deepest), depths: deepest, game: game, effects: effects,
      segs: segs, early: early, at: build && build.trace ? at : null };
  }

  // ------------------------------------------------------------------ the player

  // The one complete player (EXP-044) is the same bytes for every song at
  // one place: assembled once for each set of switches and kept.
  var builtPlayers = {};
  function assembled(defines) {
    var key = JSON.stringify(defines);
    if (!builtPlayers[key]) builtPlayers[key] = formats.z80asm.assemble(App.players.sources.mixed, { defines: defines });
    return builtPlayers[key];
  }
  // The song's description (EXP-044): what the one complete player reads at
  // the song's address before the song data, 5 bytes, 16 with effects.
  // Byte 0: bit 0 the note table stored in full (not the 12 values), bit 1
  // the effect list two bits a frame, bit 2 banked, bit 3 the song ends,
  // bit 4 steady writes (EXP-006, off by default), bits 5 to 7 the count of
  // segments less one; byte 1 the count of effects; bytes 2 to 4 each
  // sub-stream's deepest nesting as nibbles (A, B, C, shared, the effect's
  // channel and its hiss). With effects: the offset from the description's
  // end to the effect bank (after the song data, or where a set stores it
  // once: effects.bankFrom, section 11), the list's bytes, the list's loop
  // (its byte, its shift and the frames left from it) and the list's
  // frames, each 2 bytes but the shift. One channel for every effect is a
  // list of one run that repeats.
  var ONE_CHANNEL_RUN = 0x3fff;
  function effectListOf(fx) {
    if (fx.lists) return fx.lists;
    return { bits: false, at: 0, frames: 0, bytes: Uint8Array.from([(fx.channel << 6) | (ONE_CHANNEL_RUN >> 8), ONE_CHANNEL_RUN & 0xff, 0xff]) };
  }
  function mixedDescription(packed, o) {
    var dd = packed.depths || [packed.depth, packed.depth, packed.depth, packed.depth];
    var fx = o && o.effects ? o.effects : null;
    var ed = fx ? fx.bank.depths : [0, 0];
    var list = fx ? effectListOf(fx) : null;
    var segs = packed.banked ? packed.segments.length : 1;
    var flags = (packed.notes && !packed.table12 ? 1 : 0) | (list && list.bits ? 2 : 0) | (packed.banked ? 4 : 0) |
      (packed.loops ? 0 : 8) | (o && o.steady ? 16 : 0) | ((segs - 1) << 5);
    var d = [flags, fx ? fx.bank.count : 0, dd[0] | (dd[1] << 4), dd[2] | (dd[3] << 4), (ed[0] || 0) | ((fx && fx.bank.hiss ? ed[1] || 0 : 0) << 4)];
    if (fx) {
      var w = function (v) { d.push(v & 0xff, (v >> 8) & 0xff); };
      w(fx.bankFrom !== undefined && fx.bankFrom !== null ? fx.bankFrom : list.bytes.length + packed.data.length);
      w(list.bytes.length);
      if (list.bits) { w(list.at >> 2); d.push(list.at & 3); w(list.frames - list.at); w(list.frames); } else { w(list.at); d.push(0); w(0); w(0); }
    }
    return Uint8Array.from(d);
  }
  // The working memory the one player uses for a song (6.3): its fixed part,
  // then each sub-stream's state at its own depth, 6 + 4 a level; the two
  // effect sub-streams after the effect's own part where the song has effects
  // (without effects the effect's states are never written).
  function workOf(L, packed, o) {
    var dd = packed.depths || [packed.depth, packed.depth, packed.depth, packed.depth];
    var fx = o && o.effects ? o.effects : null;
    var ed = fx ? fx.bank.depths : [0, 0];
    var depths = fx ? dd.concat([ed[0] || 0, fx.bank.hiss ? ed[1] || 0 : 0]) : dd;   // the effect's two states are written only where the song has effects
    var at = fx ? L.STATES : L.FXW;
    return at + depths.reduce(function (n, x) { return n + 6 + 4 * x; }, 0) - o.work;
  }
  function mixedPlayer(packed, options) {
    var o = Object.assign({ origin: 32768 }, options || {});
    if (o.work === undefined) o.work = 0xf000;
    var defines = { ORIGIN: o.origin, WORK: o.work };
    if (o.prog) defines.PROG = true;
    if (o.prog && o.bar !== undefined && o.bar !== null) defines.BAR = o.bar;
    if (o.songAt !== undefined && o.songAt !== null) defines.SONG_AT = o.songAt;
    var made = assembled(defines);
    var L = made.labels;
    var size = L.player_end - o.origin;
    var description = mixedDescription(packed, o);
    var fx = o.effects || null;
    var shared = fx && fx.bankFrom !== undefined && fx.bankFrom !== null;
    // The song as it follows the player (or sits apart): the description,
    // with effects the list, then the song data (3.1), then the effect bank
    // (a set stores it once, after every song: section 11).
    var song = concat(fx ? concat(description, effectListOf(fx).bytes) : description, packed.data);
    if (fx && !shared) song = concat(song, fx.bank.bytes);
    var effectBytes = fx ? concat(effectListOf(fx).bytes, fx.bank.bytes) : null;
    return { name: 'mixed', bytes: made.bytes.slice(0, size), labels: L, origin: o.origin, work: o.work, workSize: workOf(L, packed, o), size: size, defines: defines,
      description: description, song: song,
      // Where the song's description sits.
      songAt: o.songAt !== undefined && o.songAt !== null ? o.songAt : L.player_end,
      program: o.prog ? L.program : null, start: L.game_start, play: L.game_play, stop: L.game_stop,
      songAddress: L.song_address, songNumber: L.song_number,
      // The scratch bytes lent to the game between Play calls (6.3).
      scratch: { from: L.CUR, size: L.MX0 - L.CUR },
      effect: L.game_effect, effectNow: L.effect_now, effectChannel: L.effect_channel,
      effectBytes: effectBytes,
      stack: STACK };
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
    var b = Object.assign({}, build, { prog: false, bound: false, control: null });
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
    // the hand-back of a channel given up, R6 with it where the bank hisses, against none
    return worst + (fx.bank.hiss ? PATH.handR6 : PATH.hand) + PATH.handVol - PATH.handNone;
  }

  // ------------------------------------------------------------------ one song

  // A song this form cannot hold as asked (import-export.md 3.1): why
  // (reason, a stand-in id until worded) and the nearest form that can.
  function cannot(reason, nearest) {
    return { ok: false, id: 'export.form-cannot', error: 'The mixed form cannot hold this song.', values: { form: 'mixed', nearest: nearest || 'mixed', reason: reason, detail: {} } };
  }

  function buildMixed(song, options) { return App.core.runSteps(buildMixedSteps(song, options)); }
  function* buildMixedSteps(song, options) {
    var o = options || {};
    // Banks are in the program build only, its song after the player (9.1).
    if (o.banked && o.prog && o.songAt !== undefined && o.songAt !== null) return cannot('banked-apart');
    var machine = o.target || song.target.machine;
    var s = formats.songOnMachine(song, machine);
    // The frames the caller has just played of this very song (o.played
    // { song, result }) are used, never played again (EXP-008).
    var played = o.played && o.played.song === s ? o.played.result : null;
    if (!played) {
      try {
        played = yield* App.core.sequenceSongSteps(s);
      } catch (e) {
        return { ok: false, id: 'export.spectrum.cannot', error: String(e.message || e) };
      }
    }
    var loops = !played.playsOnce;
    var frameT = App.core.machines.machine(machine).frameT;
    var guide = (o.slow === undefined ? SLOW : o.slow) * frameT;
    var notes = fullNoteTable(s);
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
    // The least bytes a way too big for one block needed (game-export.md
    // section 5): only where every way is, the song is refused with it.
    var least = null;
    var needed = function (n) { if (least === null || n < least) least = n; };
    if (o.effects && !o.prog) {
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
      // A bank too big for one block is that way failing (null), not the
      // song: the ways with another bank are still tried.
      var banks = {};
      bankOf = function (depth, kind, form6) {
        var key = depth + kind + form6;
        if (!banks[key]) {
          var bank;
          try {
            bank = kind === 'raw' ? packEffects(list, { depth: depth }) : packEffects(list, { depth: depth, notes: notes, form6: form6, pitch: ranges });
          } catch (e) {
            if (!(e instanceof RangeError) || e.bytes === undefined) throw e;
            needed(e.bytes);
            bank = null;
          }
          banks[key] = bank ? { bank: bank, lists: lists, channel: where.channel } : { failed: true };
        }
        return banks[key].failed ? false : banks[key];
      };
      fxs = [2, 1, 0];
      // A set's one bank (section 11), the same for every song: only it.
      if (o.effectBank) {
        var one = { bank: o.effectBank, lists: lists, channel: where.channel };
        bankOf = function () { return one; };
        fxs = [o.effectBank.depth];
      }
    }
    var tries = [];
    // A banked song (section 9, options.banked: the program build only):
    // every way cut into segments; a song too long for the five banks in
    // every way is refused (export.too-long).
    var banked = !!(o.banked && o.prog);
    var refused = null;
    // One way, in steps (UIX-023): packed, then played by the model, the
    // page handed back after each. A way whose bank failed (fx false) is
    // not tried; a way whose song data is too big for one block is
    // skipped, as a banked way too long for the banks is.
    // A song of a set (section 11 point 4, options.prior { ch, sh, bytes,
    // from }: the earlier songs' written items, `at` their addresses, and
    // their bytes from address `from`): each way is packed again calling
    // into them, counted from where this song's data sits (after its
    // description and, with effects, its list), and the smaller kept.
    var priorAt = function (fx) {
      var D = o.songHere + (fx ? 16 + effectListOf(fx).bytes.length : 5);
      var head = loops ? 16 : 8;
      var rel = function (list) {
        return list.map(function (p) { return Object.assign({}, p, { at: p.at - D, pos: p.at - D - head }); });
      };
      var bytes = new Uint8Array(D - o.prior.from);
      bytes.set(o.prior.bytes.subarray(0, Math.min(o.prior.bytes.length, bytes.length)), 0);
      return { ch: rel(o.prior.ch), sh: rel(o.prior.sh), bytes: bytes, at: o.prior.from - D };
    };
    var tryOne = function* (way, fx) {
      var first = yield* tryAt(way, fx, null);
      if (o.prior && fx !== false) yield* tryAt(way, fx, priorAt(fx));
      return first;
    };
    var tryAt = function* (way, fx, prior) {
      if (fx === false) return { table12: false };
      var packed;
      try {
        packed = yield* packMixedSteps(played.frames, { loopFrame: played.loopFrame, loops: loops, notes: way.notes ? notes : null, table12: way.table12, form6: way.form6, across: way.across, prior: prior,
          reach: fx && fx.bank.notes ? fx.bank.reach : null, banked: banked ? o.banked : false,
          events: o.prog ? null : Array.isArray(o.events) ? o.events : o.events ? played.events : null });
      } catch (e) {
        if (!banked && e instanceof RangeError && e.bytes !== undefined) {
          needed(e.bytes);
          return { table12: false };
        }
        if (!banked || e.id !== 'export.too-long') throw e;
        refused = e;
        return { table12: false };
      }
      yield;
      var segBytes = packed.banked ? packed.segments.reduce(function (n, x) { return n + x.length; }, 0) : 0;
      var player = mixedPlayer(packed, { origin: o.origin === undefined ? 32768 : o.origin, work: o.work, prog: !!o.prog, songAt: o.songAt, effects: fx, steady: !!o.steady });
      if (App.core.pacedDueAhead()) yield;
      // With options.fade (a game that moves the music volume) the figure is
      // the bound over every Volume target and Fade speed the game may write
      // (14); with effects, the song's worst frame plus the effect bound (14
      // point 3). Timed where the song sits (the near call's low byte).
      var build = { prog: !!o.prog, bound: !!o.fade, steady: !!o.steady, songAt: o.songHere === undefined || o.songHere === null ? player.songAt : o.songHere };
      var run = yield* playMixedSteps(packed, count, fx ? Object.assign({ effects: { bank: fx.bank, lists: fx.lists, channel: fx.channel } }, build) : build);
      yield;
      var times = run.times.slice().sort(function (a, b) { return a - b; });
      var extra = player.song.length - packed.data.length;   // the description, with effects the bank and the list
      var musicSlowest = times[times.length - 1];
      var slowest = fx ? musicSlowest + effectBound(fx, build, packed) : musicSlowest;
      // Contended memory (14 point 4): the waits the game build counts for
      // this way's own sizes where it goes, part of the figure the way is
      // chosen by.
      var waits = o.contended ? o.contended(slowest, { player: player.size, data: extra + packed.data.length, work: player.workSize }) : 0;
      tries.push({
        packed: packed, player: player, notePart: !!way.notes, table12: packed.table12, form6: packed.form6, across: way.across, acrossSongs: !!prior, effects: fx,
        memory: player.size + extra + packed.data.length + segBytes + player.workSize, file: player.size + extra + packed.data.length + segBytes,
        slowest: slowest, contendedT: waits, bound: slowest + waits, musicSlowest: musicSlowest, typical: times[times.length >> 1], frames: run.frames
      });
      return packed;
    };
    // With an effect of changeable pitch only the ways with the note part
    // (5.2: such a game always has it); with effects of fixed pitch only,
    // each note-part way with the raw bank and with note forms in the bank.
    var BOTH = [true, false];
    for (var fi = 0; fi < fxs.length; fi++) {
      var depth = fxs[fi];
      for (var ai = 0; ai < 2; ai++) {
        var across = BOTH[ai];
        if (!changeable) yield* tryOne({ notes: false, across: across }, bankOf ? bankOf(depth, 'raw', false) : null);
        for (var si = 0; si < 2; si++) {
          var form6 = BOTH[si];
          var kinds = !bankOf ? [null] : changeable ? ['notes'] : ['raw', 'notes'];
          for (var ki = 0; ki < kinds.length; ki++) {
            var fx = kinds[ki] ? bankOf(depth, kinds[ki], form6) : null;
            var twelve = yield* tryOne({ notes: true, table12: true, form6: form6, across: across }, fx);
            if (twelve.table12) yield* tryOne({ notes: true, table12: false, form6: form6, across: across }, fx);   // where the rule failed, the stored table was the one tried
          }
        }
      }
    }
    // Every way too big for one block: refused with the least any way
    // needed (game-export.md section 5), as the packer's error.
    if (!tries.length && !refused) throw Object.assign(new RangeError('the song data is too big for one block'), { bytes: least });
    // The program build (the .tap, music to listen to) has no processor
    // limit (NFR-005): memory first alone.
    if (!tries.length) return { ok: false, id: refused.id, error: refused.message, values: refused.values };
    var within = o.prog ? tries : tries.filter(function (x) { return x.bound <= guide; });
    var pool = within.length ? within : tries;
    pool.sort(function (a, b) { return a.memory - b.memory || a.file - b.file || a.bound - b.bound; });
    var best = pool[0];
    var bytes = concat(best.player.bytes, best.player.song);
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
    END: END, NEXT: NEXT, VOLUME: VOLUME, PATHS: Object.freeze({ complete: Object.freeze(PATH), program: PROGRAM }), PAIRS: PAIRS, STACK: STACK,
    BANK_BYTES: BANK_BYTES, BANK_ORDER: BANK_ORDER,
    STACK_EFFECTS: STACK_EFFECTS, MASK: Object.freeze(MASK.slice()), START: Object.freeze(START.slice()) });
  formats.mixedItems = mixedItems;
  formats.packMixed = packMixed;
  formats.playMixed = playMixed;
  formats.mixedPlayer = mixedPlayer;
  // Where the song follows the one player placed at origin (its end).
  formats.mixedSongAt = function (origin) { return assembled({ ORIGIN: origin, WORK: 0xf000 }).labels.player_end; };
  formats.buildMixed = buildMixed;
  formats.buildMixedSteps = buildMixedSteps;
  formats.mixedCannot = cannot;
  formats.packEffects = packEffects;
  formats.mixedEffectBound = effectBound;
  formats.mixedEffectList = listOf;
  // The list as the song stores it (one channel for every effect: one run).
  formats.mixedEffectListOf = effectListOf;
  // The working memory the deepest song takes (Player only, Any song): the
  // fixed part with effects, the four music sub-streams at the deepest
  // nesting (4.4 point 4) and the effect's two at depth 2, the deepest the
  // exporter packs a bank to (6 + 4 a level each).
  formats.mixedWorkMost = function () {
    var L = assembled({ ORIGIN: 32768, WORK: 0xf000 }).labels;
    return L.STATES - 0xf000 + 4 * (6 + 4 * DEPTH_CAP) + 2 * (6 + 4 * 2);
  };
  formats.fullNoteTable = fullNoteTable;
  formats.mixedInternals = { twelveValues: twelveValues, twelveEntry: twelveEntry, tableOf: tableOf, channelBytes: channelBytes, sharedBytes: sharedBytes, callBytes: callBytes };
})();
