// SPDX-License-Identifier: GPL-3.0-or-later
// Stems (FMT-027): a WAV of each part, or of each chip channel, made from
// the song's own register frames by the same WAV writer, and so the same
// engine, as the whole WAV and live playback.
//
// By channel: the song with every other channel at level 0, so the stems
// add up to the whole mix. By part: frame by frame, the channels the
// planner gave that part (core.sequenceSong's lanes). Where two parts share
// a channel in a frame, each keeps its own side of it: the Drums the noise,
// the part under it the tone; the buzz belongs to the part it was made for
// (the last named before the Drums), and a tone under a buzz goes with the
// buzz, since the buzz is that channel's volume. The Echo is the Tune's, and
// a Thicken layer its own part's. A song with blocks of cells that sound has
// no parts to split, so it is refused by part.
//
// exportStemsInThreads writes each stem in a render thread of its own, side
// by side, the same files as exportStems makes.
//
// Loaded on first use with the other exporters.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var formats = App.formats = App.formats || {};

  var ENV = 0x10;
  var PARTS = ['tune', 'chords', 'bass', 'drums'];
  var CHANNELS = ['a', 'b', 'c'];

  function sounds(r, c) {
    var level = r[8 + c];
    if (level & ENV) return true;
    return (level & 0x0f) > 0 && ((r[7] & (1 << c)) === 0 || (r[7] & (8 << c)) === 0);
  }
  function silence(r, c) { r[8 + c] = 0; }
  function quiet(frames) {
    return frames.map(function (r) { var x = Uint8Array.from(r); x[8] = 0; x[9] = 0; x[10] = 0; return x; });
  }
  function who(lane) {
    var out = [];
    String(lane).split('+').forEach(function (p) {
      var name = p === 'echo' ? 'tune' : p;
      if (name && out.indexOf(name) === -1) out.push(name);
    });
    return out;
  }

  // One frame's channel as part `part` hears it: changes r.
  function keepPart(r, c, lane, part) {
    if (!lane) { silence(r, c); return; }
    var p = who(lane);
    if (p.indexOf(part) === -1) { silence(r, c); return; }
    if (p.length === 1) return;
    var noiseOwner = p.indexOf('drums') !== -1 ? 'drums' : null;
    var under = p.filter(function (x) { return x !== 'drums'; });
    var envOwner = under.length ? under[under.length - 1] : null;
    var toneOwner = p[0];
    if (r[8 + c] & ENV) {
      if (part !== envOwner && part !== noiseOwner) { silence(r, c); return; }
      if (part === noiseOwner && part !== envOwner) { r[7] |= 1 << c; return; }
      if (noiseOwner && noiseOwner !== part) r[7] |= 8 << c;
      return;
    }
    var tone = toneOwner === part;
    var noise = noiseOwner === part;
    if (!tone) r[7] |= 1 << c;
    if (!noise) r[7] |= 8 << c;
    if (!tone && !noise) silence(r, c);
  }

  // The register frames of each stem. heard: core.sequenceSong's answer.
  // by: 'part' or 'channel'. -> { ok: true, stems: [{ id, chips }] } or
  // { ok: false, id }: 'stems.no-parts' (by part, a block of cells sounds),
  // 'stems.nothing' (no part is heard).
  function stemFrames(heard, by) {
    var chips = heard.chips;
    var stems = [];
    if (by === 'channel') {
      chips.forEach(function (frames, i) {
        CHANNELS.forEach(function (name, c) {
          stems.push({
            id: chips.length > 1 ? 'chip' + (i + 1) + '-' + name : name,
            chips: chips.map(function (other, j) {
              if (j !== i) return quiet(other);
              return other.map(function (r) { var x = Uint8Array.from(r); for (var k = 0; k < 3; k++) if (k !== c) silence(x, k); return x; });
            })
          });
        });
      });
      return { ok: true, stems: stems };
    }
    var lanes = heard.lanes || [];
    // The parts are planned on one chip (core.songChips.PARTS_CHIP); the
    // other chips are silent in a stem.
    var S = App.core.songChips;
    var lead = S.PARTS_CHIP;
    var first = S.framesOf(heard, lead);
    for (var f = 0; f < first.length; f++) {
      if (lanes[f]) continue;
      for (var i = 0; i < chips.length; i++) for (var c = 0; c < S.CHANNELS; c++) if (sounds(chips[i][f], c)) return { ok: false, id: 'stems.no-parts' };
    }
    PARTS.forEach(function (part) {
      var heardAny = false;
      var own = first.map(function (r, g) {
        var x = Uint8Array.from(r);
        for (var c = 0; c < S.CHANNELS; c++) {
          keepPart(x, c, lanes[g] && lanes[g][c], part);
          if (sounds(x, c)) heardAny = true;
        }
        return x;
      });
      if (heardAny) stems.push({ id: part, chips: chips.map(function (other, j) { return j === lead ? own : quiet(other); }) });
    });
    if (!stems.length) return { ok: false, id: 'stems.nothing' };
    return { ok: true, stems: stems };
  }

  // Can a set of stems hold this? (core/frame.js) It writes every chip and no
  // writes inside a frame.
  var HOLDS = Object.freeze({ chips: Infinity, extras: false });
  function holds(heard) { return App.core.frame.canHold(HOLDS, heard); }

  // Every stem as a WAV. options: exportWAVChips's, with by ('part' or
  // 'channel'). -> { ok: true, stems: [{ id, bytes, clipped }] } or
  // { ok: false, id } or { ok: false, error } (the WAV writer's).
  function exportStems(heard, options) {
    var held = holds(heard);
    if (!held.ok) return held;
    var o = options || {};
    var split = stemFrames(heard, o.by === 'channel' ? 'channel' : 'part');
    if (!split.ok) return split;
    var out = [];
    for (var i = 0; i < split.stems.length; i++) {
      var s = split.stems[i];
      var r = formats.exportWAVChips(s.chips, o);
      if (!r.ok) return r;
      out.push({ id: s.id, bytes: r.bytes, clipped: r.clipped || 0 });
    }
    return { ok: true, stems: out };
  }

  // The same with each stem written in a render thread of its own, side by
  // side (src/engine/threads.js); in the page where no thread will start.
  // -> a Promise of exportStems's answer. run: { window (for tests) }
  function exportStemsInThreads(heard, options, run) {
    var o = options || {};
    var split = stemFrames(heard, o.by === 'channel' ? 'channel' : 'part');
    if (!split.ok) return Promise.resolve(split);
    var plans = [];
    for (var i = 0; i < split.stems.length; i++) {
      var p = formats.wavPlan(split.stems[i].chips, o);
      if (!p.ok) return Promise.resolve(p);
      plans.push(p.plan);
    }
    return formats.writeWAVPlansInThreads(plans, run).then(function (written) {
      return {
        ok: true,
        stems: written.map(function (r, k) { return { id: split.stems[k].id, bytes: r.bytes, clipped: r.clipped || 0 }; })
      };
    }, function (e) { return { ok: false, error: 'The sound cannot be made: ' + ((e && e.message) || String(e)) + '.' }; });
  }

  formats.STEM_PARTS = PARTS;
  formats.exportStemsInThreads = exportStemsInThreads;
  formats.stemFrames = stemFrames;
  formats.holds = formats.holds || {};
  formats.holds.stems = holds;
  formats.exportStems = exportStems;
})();
