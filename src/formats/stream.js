// SPDX-License-Identifier: GPL-3.0-or-later
// The stream form (FMT-003, EXP-001, EXP-008): the engine's register frames
// packed for the stream player, and the app's own unpacker. Written from
// docs/specs/stream-player-spec.md version 1.6 and from nothing else.
//
//   packStream(frames, options)  -> packed
//     frames   the sequencer's frames (Uint8Array(14), R13 = 0xFF for "do not write")
//     options  { loopFrame, loops, banked, repeats, segmentLimit, measure, events }
//              loopFrame: the frame to go back to (default 0); loops: false
//              for a song that ends; banked: cut into 16,384-byte segments
//              for the memory banks (section 7); repeats: false to pack
//              without Repeat items; segmentLimit: the most bytes the one
//              unbanked segment may take (default no limit); measure: true
//              to pack past the five banks, only to say how big it is;
//              events: [{ frame, value }], event markers (section 13), each
//              written as an Event item just before the item of its frame.
//     packed   { flags, loopSegment, loopOffset, segments: [Uint8Array],
//                banks: [bank byte per segment], frameCount, repeats, bytes }
//   streamBytes(packed)          -> the short header, the bank bytes and, for
//                                   an unbanked song, its one segment: what
//                                   follows the player in an export (3.1)
//   streamFileHeader(packed)     -> the full 16-byte header, for a stream
//                                   saved as a file of its own
//   unpackStream(packed, count, events) -> count frames, by the rules of
//                                   section 4; each Event item met is added
//                                   to the list `events` (if given) as
//                                   { frame, value }
//
// Readings of the spec taken here, so the player and this file agree:
//   - a replay counts frames, including the frames of a Wait inside it
//     (rule 4), so step 3 of section 4 is carried out on every frame,
//     including one that only counts off a Wait;
//   - the starting state of 3.3 is what frame 0 is packed against;
//   - an event on a frame that changes nothing starts a Wait of its own,
//     which later frames that change nothing may lengthen.
//
// Pure: no page, no sound output. Loaded on first use.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var formats = App.formats = App.formats || {};

  var MASK = [0xff, 0x0f, 0xff, 0x0f, 0xff, 0x0f, 0x1f, 0x3f, 0x1f, 0x1f, 0x1f, 0xff, 0xff, 0x0f];
  var START = [0, 0, 0, 0, 0, 0, 0, 0x3f, 0, 0, 0, 0, 0];
  var NO_WRITE = App.core.frame.NO_WRITE;   // "do not write the shape" (core/frame.js)
  var SEGMENT_BYTES = 16384;
  // Bank 7 is left out (v1.5): 128 BASIC keeps its editor workspace there.
  var BANKS = [0, 1, 3, 4, 6];
  var MOST_WAIT = 64;
  var MOST_REPLAY = 61;          // #C0 to #FC (version 1.6)
  var REPEAT_BYTES = 3;
  // How many earlier places a run is looked for at, from the latest back:
  // enough to find the song's own bars and patterns, little enough that
  // packing stays quick on the longest songs (section 9, point 3).
  var LOOK_BACK = 48;

  var EVENT = 0xfd;
  var NEXT = 0xfe;
  var END = 0xff;

  // ------------------------------------------------------------------ items

  // One item for a frame that changes something, from the chip as it stands
  // (`state`, R0 to R12) and the frame wanted. `also` marks registers that
  // must be written even if unchanged (the loop point, rule 6).
  function frameItem(state, f, also) {
    var low = 0;
    var high = 0;
    var values = [];
    for (var r = 0; r < 13; r++) {
      var v = f[r] & MASK[r];
      if (v !== state[r] || (also && also[r])) {
        if (r < 8) low |= 1 << r; else high |= 1 << (r - 8);
        values.push(v);
      }
    }
    if (f[13] !== NO_WRITE) {
      high |= 1 << 5;
      values.push(f[13] & MASK[13]);
    }
    if (!low && !high) return null;
    return low ? [0x80 | high, low].concat(values) : [0x40 | high].concat(values);
  }

  // Applies one Upper or Full item to `regs` (14 values; R13 is set to the
  // value written or NO_WRITE). Gives the number of bytes it took.
  function applyFrameItem(bytes, at, regs) {
    var c = bytes[at];
    var i = at + 1;
    var low = 0;
    if (c & 0x80) low = bytes[i++];
    regs[13] = NO_WRITE;
    for (var r = 0; r < 8; r++) if (low & (1 << r)) regs[r] = bytes[i++];
    for (r = 8; r < 14; r++) if (c & (1 << (r - 8))) regs[r] = bytes[i++];
    return i - at;
  }

  // Rule 5: true if `items`, played from the chip as it stood after the last
  // of `before`, give exactly the frames `want`.
  function checkRepeat(before, want, items) {
    var regs = new Array(14);
    var last = before.length ? before[before.length - 1] : null;
    for (var r = 0; r < 13; r++) regs[r] = last ? last[r] & MASK[r] : START[r];
    var k = 0;
    for (var n = 0; n < items.length; n++) {
      var it = items[n];
      var frames = 1;
      if (it[0] < 0x40) frames = it[0] + 1;
      if (it[0] < 0x40) regs[13] = NO_WRITE;
      else applyFrameItem(it, 0, regs);
      for (var f = 0; f < frames; f++) {
        var w = want[k++];
        if (!w) return false;
        for (r = 0; r < 13; r++) if (regs[r] !== (w[r] & MASK[r])) return false;
        var shape = f === 0 ? regs[13] : NO_WRITE;
        if (shape !== (w[13] === NO_WRITE ? NO_WRITE : w[13] & MASK[13])) return false;
      }
    }
    return k === want.length;
  }

  // The frames as a list of items: { bytes, frames, first (frame number),
  // loop, event }. eventAt: the event value of each frame that has one.
  function itemsOf(frames, loopFrame, loops, eventAt) {
    var marks = eventAt || {};
    var items = [];
    var state = START.slice();
    var also = null;
    if (loops && frames.length) {
      // Rule 6: at the loop point, mark every register whose value there
      // could differ depending on the way in: from the start (the state
      // before the loop frame) or from the end (the last frame).
      var end = frames[frames.length - 1];
      also = [];
      for (var r = 0; r < 13; r++) also.push((end[r] & MASK[r]) !== (frames[loopFrame][r] & MASK[r]));
    }
    var wait = null;
    for (var i = 0; i < frames.length; i++) {
      var isLoop = loops && i === loopFrame;
      var event = marks[i];
      var item = frameItem(state, frames[i], isLoop ? also : null);
      for (r = 0; r < 13; r++) state[r] = frames[i][r] & MASK[r];
      var pre = event === undefined ? [] : [EVENT, event];
      if (item) {
        wait = null;
        items.push({ bytes: pre.concat(item), frames: 1, first: i, loop: isLoop, event: event !== undefined });
      } else if (wait && !isLoop && event === undefined && wait.frames < MOST_WAIT) {
        wait.frames += 1;
        wait.bytes[wait.countAt] = wait.frames - 1;
      } else {
        wait = { bytes: pre.concat([0]), countAt: pre.length, frames: 1, first: i, loop: isLoop, event: event !== undefined };
        items.push(wait);
      }
    }
    return items;
  }

  // ------------------------------------------------------------------ packing

  function packStream(frames, options) {
    var o = options || {};
    var loops = o.loops !== false;
    var loopFrame = o.loopFrame === undefined ? 0 : o.loopFrame;
    if (!frames || frames.length === 0) throw new RangeError('there are no frames to pack');
    if (loops && !(loopFrame >= 0 && loopFrame < frames.length)) throw new RangeError('the loop frame is outside the song');
    var useRepeats = o.repeats !== false;
    var banked = !!o.banked;
    var limit = banked ? SEGMENT_BYTES : (o.segmentLimit || Infinity);

    var eventAt = {};
    (o.events || []).forEach(function (e) {
      if (!(e.frame >= 0 && e.frame < frames.length && Math.floor(e.frame) === e.frame)) throw new RangeError('an event marker is outside the song');
      if (!(e.value >= 1 && e.value <= 255 && Math.floor(e.value) === e.value)) throw new RangeError('an event marker must be 1 to 255');
      if (eventAt[e.frame] !== undefined) throw new RangeError('two event markers on one frame');
      eventAt[e.frame] = e.value;
    });
    var items = itemsOf(frames, loopFrame, loops, eventAt);
    var keys = items.map(function (it) { return it.bytes.join(','); });

    var segments = [];
    var seg = null;           // { bytes: [], entries: [], index: {} }
    var loopSegment = 0;
    var loopOffset = 0;
    var repeats = 0;

    function newSegment() {
      seg = { bytes: [], entries: [], index: {} };
      segments.push(seg);
    }
    newSegment();

    // Room left in the segment once its closing item (one byte) is allowed for.
    function fits(n) { return seg.bytes.length + n + 1 <= limit; }
    function closeAndOpen() {
      if (!banked) throw new RangeError('the stream does not fit in the memory below #C000');
      seg.bytes.push(NEXT);
      newSegment();
      if (!o.measure && segments.length > BANKS.length) throw new RangeError('the stream needs more than five banks (81,920 bytes)');
    }

    var i = 0;
    while (i < items.length) {
      // The longest earlier run of literal items in this segment that is
      // byte for byte the run starting here.
      var best = null;
      // A replayed run never holds an Event item (section 13).
      if (useRepeats && !items[i].loop && !items[i].event) {
        var places = seg.index[keys[i]] || [];
        for (var p = places.length - 1; p >= 0 && p >= places.length - LOOK_BACK; p--) {
          var e = places[p];
          var k = 0;
          var nframes = 0;
          var nbytes = 0;
          while (i + k < items.length && e + k < seg.entries.length) {
            var entry = seg.entries[e + k];
            if (entry.kind !== 'item' || entry.loop || entry.event || keys[i + k] !== entry.key || items[i + k].loop || items[i + k].event) break;
            if (nframes + items[i + k].frames > MOST_REPLAY) break;
            nframes += items[i + k].frames;
            nbytes += items[i + k].bytes.length;
            k++;
          }
          if (k > 0 && nbytes > REPEAT_BYTES && (!best || nbytes > best.bytes)) {
            best = { entry: e, count: k, frames: nframes, bytes: nbytes };
          }
        }
      }
      if (best) {
        // Rule 5, checked by unpacking: the items replayed from the chip as
        // it stands give the frames wanted.
        var from = items[i].first;
        var want = frames.slice(from, from + best.frames);
        var run = [];
        for (var q = 0; q < best.count; q++) run.push(items[i + q].bytes);
        if (!checkRepeat(from > 0 ? [frames[from - 1]] : [], want, run)) best = null;
      }
      if (best) {
        if (!fits(REPEAT_BYTES)) { closeAndOpen(); continue; }
        var offset = seg.entries[best.entry].offset;
        seg.entries.push({ kind: 'repeat', offset: seg.bytes.length });
        seg.bytes.push(0xbf + best.frames, offset & 0xff, offset >> 8);
        repeats += 1;
        i += best.count;
        continue;
      }
      var it = items[i];
      if (!fits(it.bytes.length)) {
        if (seg.bytes.length === 0) throw new RangeError('an item does not fit in a segment');
        closeAndOpen();
        continue;
      }
      if (it.loop) {
        loopSegment = segments.length - 1;
        loopOffset = seg.bytes.length;
      }
      var at = seg.entries.length;
      seg.entries.push({ kind: 'item', key: keys[i], offset: seg.bytes.length, loop: it.loop, event: it.event });
      (seg.index[keys[i]] = seg.index[keys[i]] || []).push(at);
      for (var b = 0; b < it.bytes.length; b++) seg.bytes.push(it.bytes[b]);
      i += 1;
    }
    if (!fits(0)) closeAndOpen();
    seg.bytes.push(END);

    var out = segments.map(function (s) { return Uint8Array.from(s.bytes); });
    var size = 0;
    out.forEach(function (s) { size += s.length; });
    return {
      flags: loops ? 1 : 0,
      loopSegment: loopSegment,
      loopOffset: loopOffset,
      segments: out,
      banks: banked ? BANKS.slice(0, out.length) : [0xff],
      frameCount: frames.length,
      repeats: repeats,
      bytes: size
    };
  }

  // What follows the player in an export: the 5-byte short header, one bank
  // byte per segment, and the one segment of an unbanked song.
  function streamBytes(packed) {
    var head = [packed.flags, packed.loopSegment, packed.loopOffset & 0xff, packed.loopOffset >> 8, packed.segments.length]
      .concat(packed.banks);
    var unbanked = packed.banks[0] === 0xff;
    var out = new Uint8Array(head.length + (unbanked ? packed.segments[0].length : 0));
    out.set(head, 0);
    if (unbanked) out.set(packed.segments[0], head.length);
    return out;
  }

  function streamFileHeader(packed) {
    var h = new Uint8Array(16);
    h.set([0x41, 0x59, 0x53, 0x31], 0);   // "AYS1"
    h[4] = 1;
    h[5] = packed.flags;
    h[6] = 1;
    h[7] = 50;
    h[8] = packed.frameCount & 0xff;
    h[9] = (packed.frameCount >> 8) & 0xff;
    h[10] = (packed.frameCount >> 16) & 0xff;
    h[11] = packed.loopSegment;
    h[12] = packed.loopOffset & 0xff;
    h[13] = packed.loopOffset >> 8;
    h[14] = packed.segments.length;
    h[15] = 0;
    return h;
  }

  // ------------------------------------------------------------------ unpacking

  // Section 4, one frame at a time, `count` frames.
  function unpackStream(packed, count, events) {
    var chip = START.slice().concat([NO_WRITE]);
    var segIndex = 0;
    var data = packed.segments[0];
    var pos = 0;
    var wait = 0;
    var replay = 0;
    var replayReturn = 0;
    var finished = false;
    var out = [];
    var guard = 0;
    for (var n = 0; n < count; n++) {
      chip[13] = NO_WRITE;
      if (finished) { out.push(Uint8Array.from(chip)); continue; }
      if (wait > 0) {
        wait -= 1;
      } else {
        for (;;) {
          if (++guard > 1e7) throw new Error('the stream never gives a frame');
          var c = data[pos];
          if (c === undefined) throw new RangeError('the stream runs past the end of a segment');
          if (c < 0x40) { wait = c; pos += 1; break; }
          if (c < 0xc0) { pos += applyFrameItem(data, pos, chip); break; }
          if (c === EVENT) {
            if (events) events.push({ frame: n, value: data[pos + 1] });
            pos += 2;
            continue;
          }
          if (c < EVENT) {
            replay = c - 0xbf;
            replayReturn = pos + 3;
            pos = data[pos + 1] | (data[pos + 2] << 8);
            continue;
          }
          if (c === NEXT) {
            segIndex += 1;
            data = packed.segments[segIndex];
            pos = 0;
            continue;
          }
          if (packed.flags & 1) {
            segIndex = packed.loopSegment;
            data = packed.segments[segIndex];
            pos = packed.loopOffset;
            continue;
          }
          finished = true;
          chip[7] = 0x3f;
          chip[8] = 0;
          chip[9] = 0;
          chip[10] = 0;
          break;
        }
        guard = 0;
      }
      if (replay > 0 && !finished) {
        replay -= 1;
        if (replay === 0) pos = replayReturn;
      }
      out.push(Uint8Array.from(chip));
    }
    return out;
  }

  formats.STREAM = Object.freeze({ BANKS: BANKS, SEGMENT_BYTES: SEGMENT_BYTES, START: START, MASK: MASK });
  formats.packStream = packStream;
  formats.streamBytes = streamBytes;
  formats.streamFileHeader = streamFileHeader;
  formats.unpackStream = unpackStream;
  formats.streamInternals = { checkRepeat: checkRepeat, itemsOf: itemsOf };
})();
