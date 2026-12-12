// SPDX-License-Identifier: GPL-3.0-or-later
// The sound effects designer's workings without a page (SND-006, VCH-011,
// roadmap M4.25; boards desktop-71/72, tablet-50/51, phone-48/49; menus.md
// tools.sfx; interaction.md sections 1, 2 and 6): the project's effects as a
// list (song.effects, shared by every song), the lines under each, the
// settings read from an effect and put back, drawing a lane, and the room
// each song gives an effect. Pure: no page. Each change is one call, so the
// screen makes it one undo step (store.edit). The sound itself is the
// engine's (core.effects: fromShape, randomise, mutate, registers).
//
//   ui.sfxModel.MOST                        -> effects a project holds (255: the game's bank counts them in one byte)
//   .count(song), .entries(song, rate)      -> [{ index, id, name, frames, seconds, what }]
//   .what(effect)                           -> 'note', 'hiss' or 'both'
//   .metaSimple(e), .metaPro(e)             -> the line under an effect's name
//   .seconds(frames, rate), .secondsText(s) -> a length, "0.32"
//   .noteName(n), .noteOfPeriod(p, clock), .periodOfNote(n, clock)
//   .shapeOf(effect, clock)                 -> the designer's settings (as made, else read back from the frames)
//   .lanes(effect, clock)                   -> { loud: [0-15], note: [MIDI or null], period: [tone or null], hiss: [0-31 or null] }
//   .add(song, o), .duplicate, .remove, .rename, .nudge
//   .setKind(song, i, kind), .randomise(song, i, seed), .mutate(song, i, seed)
//   .setShape(song, i, key, value), .paint(song, i, lane, from, to, value)
//   .framesOf(song, i, from, to), .cutFrames, .insertFrames(song, i, at, frames), .duplicateFrames -> a run of frames
//   .valueText(shape, key)                  -> the words under a setting's slider (Simple)
//   .room(project, open, rate)              -> what the planner gives each song; .roomLine(r), .roomShort(r)
//
// Figures [A unless marked]: the lanes' pitch axis is MIDI 24 to 108, the
// designer's own range (core.effects.SHAPE.pitch).
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  var core = App.core;

  var MOST = 255;   // [C: the effect bank counts its effects in one byte, formats/effect-bank.js MOST_EFFECTS]
  var NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  var LANE_NOTES = [24, 108];

  function effectsOf(song) { return song.effects || []; }
  function count(song) { return effectsOf(song).length; }
  function clockOf(song) { return song && song.target && song.target.clock ? song.target.clock : 1773400; }
  function rateOf(song) { return core.rateOf ? core.rateOf(song) : 50.02; }
  var copy = function (v) { return JSON.parse(JSON.stringify(v)); };
  var clamp = function (v, lo, hi) { return Math.max(lo, Math.min(hi, v)); };

  // ---- notes and periods (MIDI 69 is A at 440 Hz; a tone period is clock / (16 x pitch))
  function noteName(n) { n = Math.round(n); return NAMES[((n % 12) + 12) % 12] + (Math.floor(n / 12) - 1); }
  function noteOfPeriod(p, clock) { return 69 + 12 * Math.log(clock / (16 * p) / 440) / Math.LN2; }
  function periodOfNote(n, clock) { return clamp(Math.round(clock / (16 * 440 * Math.pow(2, (n - 69) / 12))), 1, 4095); }

  // ---- lengths
  function seconds(frames, rate) { return frames / rate; }
  function secondsText(s) { return String(Number(s.toFixed(2))); }

  function what(effect) {
    var tone = false, hiss = false;
    effect.frames.forEach(function (f) { if (f.tone !== undefined) tone = true; if (f.noise !== undefined) hiss = true; });
    return tone && hiss ? 'both' : hiss ? 'hiss' : 'note';
  }

  function entries(song, rate) {
    var r = rate || rateOf(song);
    return effectsOf(song).map(function (e, i) {
      return { index: i, id: e.id, name: e.name, frames: e.frames.length, seconds: seconds(e.frames.length, r), what: what(e) };
    });
  }

  function metaSimple(e) {
    var w = { note: 'sfx.what.note', hiss: 'sfx.what.hiss', both: 'sfx.what.both' }[e.what];
    return ui.t('sfx.meta', { len: ui.t('sfx.seconds', { s: secondsText(e.seconds) }), what: ui.t(w, null, 'simple') }, 'simple');
  }
  function metaPro(e) {
    var w = { note: 'sfx.what-pro.note', hiss: 'sfx.what-pro.hiss', both: 'sfx.what-pro.both' }[e.what];
    return ui.t('sfx.meta', { frames: e.frames, len: ui.t('sfx.seconds', { s: secondsText(e.seconds) }), what: ui.t(w, null, 'pro') }, 'pro');
  }

  // ---- the settings read from an effect
  // An effect made by the designer keeps its settings. One drawn or imported is read back from its frames:
  // its length, first and last volume, the first and last note, the hiss at each end.
  function shapeOf(effect, clock) {
    if (effect.shape) return copy(effect.shape);
    var f = effect.frames, a = f[0], z = f[f.length - 1];
    var tones = f.filter(function (x) { return x.tone !== undefined; });
    var hisses = f.filter(function (x) { return x.noise !== undefined; });
    var S = core.effects.SHAPE;
    var first = tones.length ? noteOfPeriod(tones[0].tone, clock) : 60;
    var last = tones.length ? noteOfPeriod(tones[tones.length - 1].tone, clock) : first;
    return {
      frames: clamp(f.length, S.frames[0], S.frames[1]), pitch: clamp(Math.round(first), S.pitch[0], S.pitch[1]),
      slide: clamp(Math.round(last - first), S.slide[0], S.slide[1]), wobble: 0, wobbleFrames: 4,
      tone: tones.length > 0 || !hisses.length, hiss: hisses.length > 0,
      noise: hisses.length ? hisses[0].noise : 0, noiseEnd: hisses.length ? hisses[hisses.length - 1].noise : 0, attack: 0,
      volume: clamp(a.volume, S.volume[0], S.volume[1]), end: clamp(z.volume, S.end[0], S.end[1])
    };
  }

  // The three lanes as the screen draws them, a value a frame.
  function lanes(effect, clock) {
    var out = { loud: [], note: [], period: [], hiss: [] };
    effect.frames.forEach(function (f) {
      out.loud.push(f.volume);
      out.period.push(f.tone === undefined ? null : f.tone);
      out.note.push(f.tone === undefined ? null : noteOfPeriod(f.tone, clock));
      out.hiss.push(f.noise === undefined ? null : f.noise);
    });
    return out;
  }

  // ---- changes
  function nextId(song) {
    var used = {};
    effectsOf(song).forEach(function (e) { used[e.id] = true; });
    var n = effectsOf(song).length + 1;
    while (used['fx' + n]) n += 1;
    return 'fx' + n;
  }
  function nameFor(song, base) {
    var used = {};
    effectsOf(song).forEach(function (e) { used[e.name] = true; });
    if (!used[base]) return base;
    var n = 2;
    while (used[base + ' ' + n]) n += 1;
    return base + ' ' + n;
  }
  function fresh(song, made, name) {
    return { id: nextId(song), name: nameFor(song, name), frames: made.frames, shape: made.shape };
  }

  // A new effect at the end of the list: of a kind, or (no kind) a new one from a seed, as Randomise makes it.
  function add(song, o) {
    var opt = o || {};
    if (count(song) >= MOST) return { changed: false, full: true };
    var clock = clockOf(song);
    var made = opt.kind ? core.effects.fromKind(opt.kind, { clock: clock }) : core.effects.randomise(opt.seed === undefined ? 1 : opt.seed, { clock: clock });
    var name = opt.name || (opt.kind ? ui.t('sfx.kind.' + opt.kind, null, 'simple') : ui.t('sfx.new-name', { n: count(song) + 1 }, 'simple'));
    song.effects = effectsOf(song);
    song.effects.push(fresh(song, made, name));
    return { changed: true, index: song.effects.length - 1 };
  }
  function duplicate(song, i) {
    if (!effectsOf(song)[i]) return { changed: false };
    if (count(song) >= MOST) return { changed: false, full: true };
    var e = copy(song.effects[i]);
    e.id = nextId(song);
    e.name = nameFor(song, song.effects[i].name);
    song.effects.splice(i + 1, 0, e);
    return { changed: true, index: i + 1 };
  }
  function remove(song, i) {
    if (!effectsOf(song)[i]) return { changed: false };
    song.effects.splice(i, 1);
    return { changed: true, index: Math.min(i, song.effects.length - 1) };
  }
  function rename(song, i, text) {
    var e = effectsOf(song)[i];
    var name = String(text === undefined || text === null ? '' : text).replace(/\s+/g, ' ').trim().slice(0, 64);
    if (!e || !name || name === e.name) return { changed: false };
    e.name = name;
    return { changed: true, index: i };
  }
  function nudge(song, i, by) {
    var list = effectsOf(song);
    var j = i + by;
    if (!list[i] || j < 0 || j >= list.length) return { changed: false };
    var x = list[i]; list[i] = list[j]; list[j] = x;
    return { changed: true, index: j };
  }

  function replace(song, i, made) {
    var e = effectsOf(song)[i];
    if (!e) return { changed: false };
    e.frames = made.frames;
    if (made.shape) e.shape = made.shape; else delete e.shape;
    return { changed: true, index: i };
  }
  function setKind(song, i, kind) { return replace(song, i, core.effects.fromKind(kind, { clock: clockOf(song) })); }
  function randomise(song, i, seed) { return replace(song, i, core.effects.randomise(seed, { clock: clockOf(song) })); }
  function mutate(song, i, seed) {
    var e = effectsOf(song)[i];
    if (!e) return { changed: false };
    var withShape = { id: e.id, name: e.name, shape: e.shape || shapeOf(e, clockOf(song)), frames: e.frames };
    // An effect read back from frames is changed from its settings, so the result is one the sliders show.
    var m = core.effects.mutate(e.shape ? e : withShape, seed, { clock: clockOf(song) });
    return replace(song, i, m);
  }

  // One setting of the designer; the frames are made again from the settings.
  function setShape(song, i, key, value) {
    var e = effectsOf(song)[i];
    var S = core.effects.SHAPE;
    if (!e) return { changed: false };
    var s = shapeOf(e, clockOf(song));
    if (key === 'tone' || key === 'hiss') {
      var on = !!value;
      if (!on && !s[key === 'tone' ? 'hiss' : 'tone']) return { changed: false, both: true };
      if (s[key] === on) return { changed: false };
      s[key] = on;
    } else if (key === 'noiseBoth') {
      var nv = clamp(Math.round(value), 0, 31);
      if (s.noise === nv && e.shape) return { changed: false };
      var d = nv - s.noise;
      s.noise = nv; s.noiseEnd = clamp(s.noiseEnd + d, 0, 31);
    } else {
      if (!S[key] || typeof value !== 'number' || isNaN(value)) return { changed: false };
      var range = key === 'attack' ? [0, s.frames] : S[key];
      var v = clamp(Math.round(value), range[0], range[1]);
      if (s[key] === v && e.shape) return { changed: false };
      s[key] = v;
      if (key === 'frames') s.attack = Math.min(s.attack, s.frames);
    }
    return replace(song, i, { shape: s, frames: core.effects.fromShape(s, { clock: clockOf(song) }) });
  }

  // Drawing: puts value on frames from..to (inclusive, either order) of a lane: 'loud' 0 to 15, 'note' MIDI, 'tone' a
  // tone period, 'hiss' 0 to 31. The settings no longer describe the frames, so they are let go (the sliders read the
  // frames back when next used). Value may be a function of the frame (a straight line).
  function paintFrames(frames, clock, lane, from, to, value) {
    var a = Math.max(0, Math.min(from, to)), z = Math.min(frames.length - 1, Math.max(from, to));
    var changed = false;
    for (var n = a; n <= z; n++) {
      var v = typeof value === 'function' ? value(n) : value;
      var f = frames[n];
      if (lane === 'loud') { v = clamp(Math.round(v), 0, 15); if (f.volume !== v) { f.volume = v; changed = true; } }
      else if (lane === 'note' || lane === 'tone') {
        var p = lane === 'note' ? periodOfNote(clamp(v, LANE_NOTES[0], LANE_NOTES[1]), clock) : clamp(Math.round(v), 1, 4095);
        if (f.tone !== p) { f.tone = p; changed = true; }
      } else if (lane === 'hiss') {
        v = clamp(Math.round(v), 0, 31);
        if (f.noise !== v) { f.noise = v; changed = true; }
      }
    }
    return changed;
  }
  function paint(song, i, lane, from, to, value) {
    var e = effectsOf(song)[i];
    if (!e) return { changed: false };
    var changed = paintFrames(e.frames, clockOf(song), lane, from, to, value);
    if (changed) delete e.shape;
    return { changed: changed, index: i };
  }
  // Puts a drawn list of frames in (the screen draws on a copy while the pointer is down, then commits it).
  function setFrames(song, i, frames) {
    var e = effectsOf(song)[i];
    if (!e || JSON.stringify(e.frames) === JSON.stringify(frames)) return { changed: false };
    return replace(song, i, { frames: copy(frames) });
  }

  // ---- a run of frames (interaction.md 1.3, EDT-026): copied, cut, pasted and duplicated as whole frames (every
  // lane of them), so a run copied from one effect pastes into any other. Each change is one call (one undo step).
  function runOf(e, from, to) {
    var a = Math.max(0, Math.min(from, to)), z = Math.min(e.frames.length - 1, Math.max(from, to));
    return { a: a, z: z };
  }
  function framesOf(song, i, from, to) {
    var e = effectsOf(song)[i];
    if (!e) return [];
    var r = runOf(e, from, to);
    return r.z < r.a ? [] : copy(e.frames.slice(r.a, r.z + 1));
  }
  // An effect keeps one frame at the least (core.effects.errors): a run of every frame is not taken out.
  function cutFrames(song, i, from, to) {
    var e = effectsOf(song)[i];
    if (!e) return { changed: false };
    var r = runOf(e, from, to);
    if (r.z < r.a) return { changed: false };
    if (r.z - r.a + 1 >= e.frames.length) return { changed: false, last: true };
    e.frames.splice(r.a, r.z - r.a + 1);
    delete e.shape;
    return { changed: true, index: i, at: Math.min(r.a, e.frames.length - 1) };
  }
  function insertFrames(song, i, at, frames) {
    var e = effectsOf(song)[i];
    if (!e || !frames || !frames.length) return { changed: false };
    if (e.frames.length + frames.length > core.effects.LIMITS.frames) return { changed: false, full: true };
    var where = Math.max(0, Math.min(e.frames.length, at));
    Array.prototype.splice.apply(e.frames, [where, 0].concat(copy(frames)));
    delete e.shape;
    return { changed: true, index: i, from: where, to: where + frames.length - 1 };
  }
  function duplicateFrames(song, i, from, to) {
    var e = effectsOf(song)[i];
    if (!e) return { changed: false };
    var r = runOf(e, from, to);
    return insertFrames(song, i, r.z + 1, e.frames.slice(r.a, r.z + 1));
  }

  // ---- Copy lane and Paste lane (interaction.md section 2, the sound editors' row): a whole lane of the effect
  // shown, a value a frame. The loudness is copied as the sound editors' loudness ('volume', 0 to 15 a frame, the one
  // lane every editor counts the same), so an effect takes the Draw view's and the Lanes view's loudness too. The
  // pitch (a tone period) and the hiss go only between effects; a frame without tone or hiss is copied as null.
  var LANE_OF = { loud: 'volume', note: 'sfx-tone', hiss: 'sfx-hiss' };
  function laneClip(song, i, lane) {
    var e = effectsOf(song)[i];
    var name = LANE_OF[lane];
    if (!e || !name) return null;
    var values = e.frames.map(function (f) {
      if (lane === 'loud') return f.volume;
      var v = lane === 'note' ? f.tone : f.noise;
      return v === undefined ? null : v;
    });
    return { lane: name, from: 'sfx', values: values };
  }
  // The copied lane in place of the same lane, frame by frame: a shorter effect keeps what fits, a longer one the
  // rest of its own. -> { changed, index }
  function pasteLane(song, i, lane, data) {
    var e = effectsOf(song)[i];
    var name = LANE_OF[lane];
    if (!e || !name || !data || data.lane !== name || !Array.isArray(data.values)) return { changed: false };
    if (lane === 'loud' ? ['sfx', 'draw', 'lanes'].indexOf(data.from) === -1 : data.from !== 'sfx') return { changed: false };
    var before = JSON.stringify(e.frames);
    var n = Math.min(e.frames.length, data.values.length);
    for (var k = 0; k < n; k++) {
      var f = e.frames[k], v = data.values[k];
      if (lane === 'loud') { if (typeof v === 'number') f.volume = clamp(Math.round(v), 0, 15); continue; }
      var key = lane === 'note' ? 'tone' : 'noise';
      if (v === null || v === undefined) delete f[key];
      else if (typeof v === 'number') f[key] = lane === 'note' ? clamp(Math.round(v), 1, 4095) : clamp(Math.round(v), 0, 31);
    }
    if (JSON.stringify(e.frames) === before) return { changed: false };
    delete e.shape;
    return { changed: true, index: i };
  }

  // ---- the words under a slider (Simple)
  function hissWord(n) { return n <= 12 ? 'smooth' : n <= 22 ? 'medium' : 'rough'; }
  function valueText(s, key) {
    var t = ui.t;
    switch (key) {
      case 'length': return t('sfx.seconds', { s: secondsText(s.frames / 50.02) }, 'simple');
      case 'start': return noteName(s.pitch);
      case 'slide':
        if (!s.slide) return t('sfx.shape.off', null, 'simple');
        return t(s.slide < 0 ? (s.slide === -1 ? 'sfx.shape.slide-down.one' : 'sfx.shape.slide-down') : (s.slide === 1 ? 'sfx.shape.slide-up.one' : 'sfx.shape.slide-up'), { n: Math.abs(s.slide) }, 'simple');
      case 'wobble': return s.wobble ? String(s.wobble) : t('sfx.shape.off', null, 'simple');
      case 'rise': return t('sfx.seconds', { s: secondsText(s.attack / 50.02) }, 'simple');
      case 'hiss': {
        if (!s.hiss) return t('sfx.shape.off', null, 'simple');
        var a = hissWord(s.noise), b = hissWord(s.noiseEnd);
        if (a === b) return t('sfx.shape.hiss-val.' + a, null, 'simple');
        return t('sfx.shape.hiss-val', { a: t('sfx.shape.hiss-word.' + a, null, 'simple'), b: t('sfx.shape.hiss-word.' + b, null, 'simple') }, 'simple');
      }
      case 'loud': return s.volume === s.end ? t('sfx.shape.loud-steady', { a: s.volume }, 'simple') : t('sfx.shape.loud-val', { a: s.volume, b: s.end }, 'simple');
      default: return '';
    }
  }

  // ---- room: what the planner gives each song (the effect takes a channel; a part goes quiet)
  var PART_OF = { tune: 'tune', melody: 'tune', lead: 'tune', chords: 'chords', chord: 'chords', bass: 'bass', drums: 'drums', drum: 'drums' };
  function partOf(lane) {
    if (!lane || lane === 'quiet') return 'free';
    var best = null;
    String(lane).split('+').forEach(function (p) { var k = PART_OF[p] || null; if (k && !best) best = k; });
    return best || 'tune';
  }

  function barsOf(whole) {
    var ts = whole.timeSignature || { beats: 4 };
    var perBar = (whole.rowsPerBeat || 4) * (ts.beats || 4);
    var rows = 0;
    whole.positions.forEach(function (p) { rows += whole.patterns[typeof p === 'number' ? p : p.pattern].rows; });
    return Math.max(1, Math.round(rows / perBar));
  }

  // -> { songs: [{ name, bars: [{ channel: 0-2, part }], share: [A, B, C] percent, changes, bytes }], bytes: { runs, packed } }
  // Needs the effects group (the planner's room). open: the song open (songs-model.js).
  function room(project, open) {
    var sm = ui.songsModel;
    var whole = sm.canonical(project, open);
    var plan = App.allocator.effectRoom(whole);
    var songs = [];
    for (var c = 0; c < core.subsongCount(whole); c++) {
      var s = core.subsongOf(whole, c);
      var seq = core.sequenceSong(s);
      var r = plan.songs[c];
      var nb = barsOf(s), bars = [];
      for (var b = 0; b < nb; b++) {
        var a = Math.floor(b * r.frames / nb), z = Math.floor((b + 1) * r.frames / nb);
        var n = [0, 0, 0], parts = {};
        for (var f = a; f < z; f++) {
          var ch = r.channels[f]; n[ch] += 1;
          var p = partOf((seq.lanes[f] || [])[ch]);
          parts[p] = (parts[p] || 0) + 1;
        }
        var top = n.indexOf(Math.max(n[0], n[1], n[2]));
        var keys = Object.keys(parts).sort(function (x, y) { return parts[y] - parts[x]; });
        bars.push({ channel: top, part: keys.length ? keys[0] : 'free' });
      }
      var share = [0, 0, 0];
      r.channels.forEach(function (ch) { share[ch] += 1; });
      var total = Math.max(1, r.frames);
      songs.push({
        name: sm.name(project, open, c), bars: bars,
        share: share.map(function (x) { return Math.round(x * 100 / total); }),
        changes: Math.max(0, r.runs.length - 1)
      });
    }
    return { songs: songs, bytes: plan.bytes };
  }

  // The Simple line beside a song's strip: "The Chords make room, every bar" and "free, n bars" after it.
  function partTally(r) {
    var tally = {}, free = 0;
    r.bars.forEach(function (b) { if (b.part === 'free') free += 1; else tally[b.part] = (tally[b.part] || 0) + 1; });
    var keys = Object.keys(tally).sort(function (x, y) { return tally[y] - tally[x]; });
    return { part: keys.length ? keys[0] : null, n: keys.length ? tally[keys[0]] : 0, free: free, all: r.bars.length };
  }
  function partName(p) { return ui.t('part.' + p, null, 'simple'); }
  function barsText(n) { return ui.t(n === 1 ? 'sfx.room.bar' : 'sfx.room.bars', { n: n }, 'simple'); }
  function roomLine(r) {
    var x = partTally(r), line;
    if (!x.part) return ui.t('sfx.room.free', { bars: barsText(x.free) }, 'simple');
    var singular = x.part === 'tune' || x.part === 'bass';
    if (x.n === x.all) line = ui.t(singular ? 'sfx.room.part-all.one' : 'sfx.room.part-all', { part: partName(x.part) }, 'simple');
    else line = ui.t(singular ? 'sfx.room.part-bars.one' : 'sfx.room.part-bars', { part: partName(x.part), bars: barsText(x.n) }, 'simple');
    if (x.free && x.n !== x.all) line += ' · ' + ui.t('sfx.room.free', { bars: barsText(x.free) }, 'simple');
    return line;
  }
  function roomShort(r) {
    var x = partTally(r);
    if (!x.part) return ui.t('sfx.room.free', { n: x.free }, 'simple');
    return x.n === x.all ? ui.t('sfx.room.short-all', { part: partName(x.part) }, 'simple') : ui.t('sfx.room.short', { part: partName(x.part), n: x.n, all: x.all }, 'simple');
  }
  function roomPro(r) {
    var order = [0, 1, 2].sort(function (x, y) { return r.share[y] - r.share[x] || x - y; });
    var text = order.filter(function (c) { return r.share[c] > 0; }).map(function (c) { return 'ABC'[c] + ' ' + r.share[c] + '%'; }).join(' · ');
    return text + ' · ' + ui.t(r.changes === 1 ? 'sfx.room.changes.one' : 'sfx.room.changes', { n: r.changes }, 'pro');
  }

  ui.sfxModel = {
    MOST: MOST, count: count, entries: entries, what: what, metaSimple: metaSimple, metaPro: metaPro, seconds: seconds, secondsText: secondsText,
    noteName: noteName, noteOfPeriod: noteOfPeriod, periodOfNote: periodOfNote, shapeOf: shapeOf, lanes: lanes, clockOf: clockOf, rateOf: rateOf,
    add: add, duplicate: duplicate, remove: remove, rename: rename, nudge: nudge, setKind: setKind, randomise: randomise, mutate: mutate,
    setShape: setShape, paint: paint, paintFrames: paintFrames, setFrames: setFrames,
    framesOf: framesOf, laneClip: laneClip, pasteLane: pasteLane, cutFrames: cutFrames, insertFrames: insertFrames, duplicateFrames: duplicateFrames, valueText: valueText, room: room, roomLine: roomLine, roomShort: roomShort, roomPro: roomPro, partTally: partTally,
    LANE_NOTES: LANE_NOTES
  };
})();
