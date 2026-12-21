// SPDX-License-Identifier: GPL-3.0-or-later
// The scene's features checked in a song (SND-028; scene-features spec 2,
// pt3-spec sections 3, 6 and 7), loaded on first use with the features
// group (ruled 9 December 2026); song.js and the planner call these only
// for a note or a sound that holds one. On App.core:
//   sceneNoteErrors(n) -> [{ field, why }]: job 3's fields and one effect a note
//   toneSlideErrors(t) -> the problems with a tone slide in period steps
//   portamentoErrors(t) -> the problems with a portamento in period steps
//   sceneSoundErrors(s, bad) -> calls bad(field, why) for each problem with
//     a sound's volumeSlide, toneOffsets and noiseBuzzOffsets
//   beforeFromOrder(song, patternIndex, speed, input, glides, blockPlanAlone)
//     -> a block plan's gliding parts given the note before from the order
//   keptSlidesAsSounds(song) -> the song with each note keeping the slide on
//     a copy of its sound carrying the amount, every frame the same; or null
'use strict';
(function () {
  var App = window.App = window.App || {};
  var core = App.core = App.core || {};
  var isInt = core.small.isInt;
  var isObject = core.small.isObject;
  var NOTE_EFFECTS = core.NOTE_EFFECTS;
  var EFFECT_RANGES = core.EFFECT_RANGES;

  // The problems with job 3's fields of a part's note n (a chord's note
  // where `chord`), and the one effect a note: [{ field, why }].
  function sceneNoteErrors(n) {
    var out = [];
    var bad = function (field, why) { out.push({ field: field, why: why }); };
    var fields = function (t, keys) { return Object.keys(t).filter(function (k) { return keys.indexOf(k) === -1; }); };
    if (n.baseNoise !== undefined && !isInt(n.baseNoise, 0, 31)) bad('baseNoise', 'must be a noise period, 0 to 31');
    if (n.buzzSlide !== undefined) {
      var b = n.buzzSlide;
      if (!isObject(b)) bad('buzzSlide', 'must be { delay, step }');
      else {
        fields(b, ['delay', 'step']).forEach(function (k) { bad('buzzSlide', 'has an unknown field ' + k); });
        if (!isInt(b.delay, 1, 255)) bad('buzzSlide', 'delay must be 1 to 255 frames');
        if (!isInt(b.step, -32768, 32767) || b.step === 0) bad('buzzSlide', 'step must be -32768 to 32767 periods, not 0');
      }
    }
    if (n.onOff !== undefined) {
      var o = n.onOff;
      if (!isObject(o)) bad('onOff', 'must be { on, off }');
      else {
        fields(o, ['on', 'off']).forEach(function (k) { bad('onOff', 'has an unknown field ' + k); });
        if (!isInt(o.on, 1, 255) || !isInt(o.off, 1, 255)) bad('onOff', 'on and off must be 1 to 255 frames');
      }
    }
    if (n.soundFrom !== undefined && !isInt(n.soundFrom, 1, 255)) bad('soundFrom', 'must be a frame of the sound, 1 to 255');
    if (n.patternFrom !== undefined && !isInt(n.patternFrom, 1, 255)) bad('patternFrom', 'must be a frame of the chord pattern, 1 to 255');
    var held = NOTE_EFFECTS.filter(function (k) { return n[k] !== undefined; });
    if (held.length > 1) bad(held[1], 'may not be held with ' + held[0] + ': one effect a note');
    return out;
  }
  core.sceneNoteErrors = sceneNoteErrors;
  // The tone slide in period steps (SND-028; scene-features spec 2, pt3-spec
  // 6 and 7): every `delay` frames (1 to 255) `step` whole periods (the
  // slide effect's range, EFFECT_RANGES.slide) are added to a running
  // amount, which is added to the tone period; it starts with each note
  // and never stops by itself. -> the problems, as "field what" sentences.
  function toneSlideErrors(t) {
    if (!isObject(t)) return ['must be { delay, step }'];
    var out = [];
    Object.keys(t).forEach(function (k) { if (k !== 'delay' && k !== 'step') out.push('has an unknown field ' + k); });
    if (!isInt(t.delay, 1, EFFECT_RANGES.slide.delay[1])) out.push('delay must be 1 to ' + EFFECT_RANGES.slide.delay[1] + ' frames');
    if (!isInt(t.step, EFFECT_RANGES.slide.step[0], EFFECT_RANGES.slide.step[1])) out.push('step must be ' + EFFECT_RANGES.slide.step[0] + ' to ' + EFFECT_RANGES.slide.step[1] + ' periods');
    return out;
  }
  core.toneSlideErrors = toneSlideErrors;
  // The portamento in period steps (SND-028; scene-features spec 2,
  // pt3-spec 6 and 7): from the note before towards this one, `step` whole
  // periods (a size, 1 to 32767: the direction is worked out) every `delay`
  // frames (1 to 255), stopping on the note. -> the problems.
  function portamentoErrors(t) {
    if (!isObject(t)) return ['must be { delay, step }'];
    var out = [];
    Object.keys(t).forEach(function (k) { if (k !== 'delay' && k !== 'step') out.push('has an unknown field ' + k); });
    if (!isInt(t.delay, 1, EFFECT_RANGES.portamento.delay[1])) out.push('delay must be 1 to ' + EFFECT_RANGES.portamento.delay[1] + ' frames');
    if (!isInt(t.step, 1, 32767)) out.push('step must be 1 to 32767 periods');
    return out;
  }
  core.portamentoErrors = portamentoErrors;

  // The block before this one in the song's order: the block played
  // before its first place in the order after the first, else, where it is
  // the song's first block and the loop starts with it, the block the loop
  // ends in; null where there is none (it is only ever the song's first
  // block).
  function blockBefore(song, patternIndex) {
    var order = song.positions || [];
    for (var p = 1; p < order.length; p++) if (order[p] === patternIndex) return order[p - 1];
    if (order[0] !== patternIndex || !core.loopOf) return null;
    var L = core.loopOf(song);
    return L.start.position === 0 && L.start.row === 0 ? order[L.end.position] : null;
  }
  // core.blockPlan's `before` for each of the `glides` parts (parts.js):
  // the part's last note in the block before, from the planner's `ends` of
  // that block planned alone (blockPlanAlone), so the report does not list
  // a glide the song plays as lost.
  function beforeFromOrder(song, patternIndex, speed, input, glides, blockPlanAlone) {
    var prev = blockBefore(song, patternIndex);
    if (prev === null || prev === undefined || !song.patterns[prev] || !core.hasPartNotes(song.patterns[prev])) return;
    var ends = App.allocator.partEnds(blockPlanAlone(song, prev, speed));
    glides.forEach(function (role) { if (ends[role]) input.parts[role].before = ends[role]; });
  }
  core.beforeFromOrder = beforeFromOrder;

  function sceneSoundErrors(s, bad) {
    // A volume slide and accumulating pitch, one mark a frame of the volume
    // line (SND-028; scene-features spec 2, pt3-spec 3 and 7):
    // `volumeSlide` -1, 0 or 1 a frame (a running offset a level down or up
    // on that frame); `toneOffsets` { by, accumulates } a frame (`by` whole
    // periods added to the tone with the running total; `accumulates`: the
    // sum becomes the new total).
    var frames = typeof s.volume === 'string' ? s.volume.replace('|', '').length : -1;
    if (s.volumeSlide !== undefined) {
      if (!Array.isArray(s.volumeSlide) || s.volumeSlide.length !== frames) bad('volumeSlide', 'must have one mark for each frame of the volume');
      else if (!s.volumeSlide.every(function (v) { return v === -1 || v === 0 || v === 1; })) bad('volumeSlide', 'must be -1, 0 or 1 a frame');
    }
    if (s.toneOffsets !== undefined) {
      if (!Array.isArray(s.toneOffsets) || s.toneOffsets.length !== frames) bad('toneOffsets', 'must have one offset for each frame of the volume');
      else {
        s.toneOffsets.forEach(function (t, i) {
          var at = 'toneOffsets[' + i + ']';
          if (!isObject(t) || !isInt(t.by, -32768, 32767)) { bad(at, 'must have by, -32768 to 32767 periods'); return; }
          Object.keys(t).forEach(function (k) { if (k !== 'by' && k !== 'accumulates') bad(at, 'has an unknown field ' + k); });
          if (t.accumulates !== undefined && typeof t.accumulates !== 'boolean') bad(at + '.accumulates', 'must be true or false');
        });
      }
    }
    // The noise or buzz offset a frame (SND-028; pt3-spec 3 and 7 step 5):
    // `noiseBuzzOffsets` { by, accumulates } a frame of the volume line,
    // `by` -16 to 15 (PT3's five bits): on a frame whose noise is on it
    // moves the noise period, on any other the buzz period, each with its
    // own running total (`accumulates`: the sum becomes the new total).
    if (s.noiseBuzzOffsets !== undefined) {
      if (!Array.isArray(s.noiseBuzzOffsets) || s.noiseBuzzOffsets.length !== frames) bad('noiseBuzzOffsets', 'must have one offset for each frame of the volume');
      else {
        s.noiseBuzzOffsets.forEach(function (t, i) {
          var at = 'noiseBuzzOffsets[' + i + ']';
          if (!isObject(t) || !isInt(t.by, -16, 15)) { bad(at, 'must have by, -16 to 15 periods'); return; }
          Object.keys(t).forEach(function (k) { if (k !== 'by' && k !== 'accumulates') bad(at, 'has an unknown field ' + k); });
          if (t.accumulates !== undefined && typeof t.accumulates !== 'boolean') bad(at + '.accumulates', 'must be true or false');
        });
      }
    }
  }
  core.sceneSoundErrors = sceneSoundErrors;

  // Keep the slide (scene-features spec 0.2) held without the field: the
  // song with each note that keeps the slide started afresh on a copy of
  // its sound whose every line's pitch carries the amount it kept, so a
  // player that clears the slide on every note (the compact player, PT3)
  // plays it. The amounts come from the sequencer; a block played with
  // different amounts gets its own copy of the block (the first keeps its
  // number). Given only where every frame plays the same as the song, else
  // null; a song without the field is given back as it is. The song is not
  // changed.
  function keptSlidesAsSounds(song) {
    if (!core.hasKeptSlides(song)) return song;
    var records = [];
    var want;
    try { want = core.sequenceSong(song, { keptSlides: records }); } catch { return null; }
    var kept = {};
    for (var i = 0; i < records.length; i++) {
      var r = records[i];
      var key = r.position + ':' + r.channel + ':' + r.row;
      if (kept[key] && (kept[key].amount !== r.amount || kept[key].sample !== r.sample)) return null;
      kept[key] = r;
    }
    var out = JSON.parse(JSON.stringify(song));
    var copies = {};
    function copyOf(base, amount) {
      var k = base + ':' + amount;
      if (copies[k] !== undefined) return copies[k];
      var smp = core.instrumentOf(out, base);
      var lines = smp && !core.isLaneSound(smp) ? core.instrumentForm.tableLines(smp) : null;
      if (!lines || !Array.isArray(lines.frames)) return null;
      if (lines.frames.some(function (f) { return f.pitchAccumulates; })) return null;
      var moved = JSON.parse(JSON.stringify(lines.frames));
      moved.forEach(function (f) { f.pitch = (f.pitch || 0) + amount; });
      var c = core.instrumentForm.withLines(JSON.parse(JSON.stringify(smp)), moved, lines.loop);
      // The copy goes at the list's end with the next id (FMT-033).
      copies[k] = core.instrumentNextId(out);
      if (c.id !== undefined) c.id = copies[k];
      out.samples.push(c);
      return copies[k];
    }
    var channels = core.songChips.channelCount(out);
    var state = [];
    for (var c = 0; c < channels; c++) state.push({ amount: 0, base: null, shown: null });
    var versions = {};
    var patterns = out.patterns.slice();
    var positions = [];
    for (var p = 0; p < song.positions.length; p++) {
      var pi = song.positions[p];
      var pattern = JSON.parse(JSON.stringify(song.patterns[pi]));
      if (!(core.hasPartNotes && core.hasPartNotes(pattern))) {
        for (c = 0; c < channels; c++) {
          var list = core.songChips.cellsOfChannel(pattern, c);
          var st = state[c];
          for (var row = 0; row < list.length; row++) {
            var cell = list[row];
            if (!cell) continue;
            var named = core.cellInstrument(song, cell);
            if (named !== undefined) st.base = named;
            if (cell.keepSlide === true) {
              var rec = kept[p + ':' + c + ':' + row];
              if (!rec) return null;
              st.amount = rec.amount;
              st.base = rec.sample;
              delete cell.keepSlide;
            } else if (cell.note !== undefined) st.amount = 0;
            if (st.base === null) continue;
            var desired = st.amount ? copyOf(st.base, st.amount) : st.base;
            if (desired === null) return null;
            // The exports' form: by `sample`, a cell naming its instrument by id named so in its place (FMT-033).
            if (desired !== st.shown) {
              if (core.namesInstrumentById(song, cell)) {
                var keyed = core.cellBySample(song, cell);
                Object.keys(cell).forEach(function (k) { delete cell[k]; });
                Object.assign(cell, keyed);
              }
              cell.sample = desired;
              st.shown = desired;
            }
          }
        }
      }
      var text = JSON.stringify(pattern);
      var v = versions[pi] = versions[pi] || {};
      if (v[text] === undefined) {
        if (!Object.keys(v).length) { patterns[pi] = pattern; v[text] = pi; } else { v[text] = patterns.length; patterns.push(pattern); }
      }
      positions.push(v[text]);
    }
    // A block never played keeps nothing it could not play.
    patterns.forEach(function (pat, n) {
      if (versions[n] || !pat || !pat.channels) return;
      core.songChips.forEachCells(pat, function (l) { l.forEach(function (x) { if (x) delete x.keepSlide; }); });
    });
    out.patterns = patterns;
    out.positions = positions;
    var got;
    try { got = core.sequenceSong(out); } catch { return null; }
    if (got.loopFrame !== want.loopFrame || got.frames.length !== want.frames.length || got.loop.settles !== want.loop.settles) return null;
    for (i = 0; i < want.frames.length; i++) {
      var a = want.frames[i], b = got.frames[i];
      for (var j = 0; j < a.length; j++) if (a[j] !== b[j]) return null;
    }
    if (want.chips && got.chips) {
      for (c = 1; c < want.chips.length; c++) {
        if (JSON.stringify(Array.from(want.chips[c] || [], function (f) { return Array.from(f); })) !==
            JSON.stringify(Array.from(got.chips[c] || [], function (f) { return Array.from(f); }))) return null;
      }
    }
    return out;
  }
  core.keptSlidesAsSounds = keptSlidesAsSounds;
  (core.featureFiles = core.featureFiles || {}).scene = true;
})();
