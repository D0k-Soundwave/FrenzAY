// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-011, SND-026, NFR-006, NFR-009. My sounds' workings (docs/design/
// my-sounds.md): the user's library as a list, kept in the browser only if
// the user says so (the stage asks); every sound's category, told from the
// sound and, for a sound taken from a song, from how the song used it; a
// song's sample and the ornament it is played with most as a sound; the
// sounds of a song; sounds the user already has, by the scene harvest's
// test; the sound file; and the example written for each category.
//
// A kept sound: { id: 'mine-N', name, sound, category, byHand, heart,
// from: { how: 'made' | 'copied' | 'imported', file }, added }. `sound` is
// a part's sound (docs/02-architecture.md, "A part's sound").
//
// Pure: no page. Loaded on first use, with the Sounds stage.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  var core = App.core;

  var CATEGORIES = Object.freeze(['lead', 'bass', 'pad', 'chord', 'pluck', 'kick', 'snare', 'hat', 'tom', 'effect', 'kit', 'other']);
  var DRUMS = { kick: true, snare: true, hat: true, tom: true };
  // How a sound is told (my-sounds.md 3.1), the scene harvest's rules on a
  // part's sound: its first second is looked at [A: the harvest's 1 s].
  var LOOK = 50;
  // From this frame on a sound that is never louder than a third of its
  // peak has died away [A: the harvest's frame 25].
  var DIES_AFTER = 25;
  // Notes below C-3 are low (a bass) [A: the harvest's line].
  var LOW = 48;
  // A plain tone played at C-4 or above is a tune's [A].
  var HIGH = 60;
  // A drum of falling tone played at D-4 or above is a tom [A].
  var TOM_FROM = 55;
  // A tone that falls this many semitones in its first 8 frames is a
  // falling drum [A: about the harvest's 40 period units at C-3].
  var FALL = 3;
  var BUZZ_SHAPES = [8, 10, 12, 13, 14];
  var HEX = '0123456789ABCDEF';

  var copy = function (o) { return JSON.parse(JSON.stringify(o)); };
  var median = function (list) { var s = list.slice().sort(function (a, b) { return a - b; }); return s.length ? s[Math.floor(s.length / 2)] : null; };
  var mostOf = function (counts) { return Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a] || a - b; })[0]; };

  // ---- a part's sound, frame by frame
  function levelsOf(volume) {
    var raw = volume.replace('|', '');
    return { levels: raw.split('').map(function (ch) { return parseInt(ch, 16); }), loop: volume.indexOf('|') };
  }
  function framesOf(s) {
    var v = levelsOf(s.volume);
    var at = function (a) {
      if (a < v.levels.length) return v.levels[a];
      if (v.loop < 0) return v.levels[v.levels.length - 1];
      return v.levels[v.loop + (a - v.loop) % (v.levels.length - v.loop)];
    };
    var out = [];
    for (var a = 0; a < LOOK; a++) {
      var b = s.buzz;
      var buzz = !!b && a >= (b.from || 0) && (b.until === undefined || a < b.until);
      var noise = !!s.noise && (s.noise.all === true || s.noise.frames.indexOf(a) !== -1);
      var toneOff = !!s.toneOff && (s.toneOff.all === true || s.toneOff.frames.indexOf(a) !== -1);
      var level = buzz ? 15 : at(a);
      if (!noise && toneOff && !buzz) level = 0;
      var arp = s.arp && (s.arp.frames === undefined || a < s.arp.frames) ? s.arp.steps[Math.floor(a / s.arp.speed) % s.arp.steps.length] : 0;
      var pitch = s.pitch ? s.pitch[Math.min(a, s.pitch.length - 1)] : 0;
      out.push({ level: level, noise: noise, tone: !toneOff || buzz, step: arp + pitch, period: noise ? s.noise.period : null });
    }
    return out;
  }

  // ---- the category (my-sounds.md 3.1)
  // use: how a song used the sound, all optional: { part, notes: [...],
  // lengths: [rows...], speed }. -> a category id, 'other' when unsure.
  function categorise(s, use) {
    var u = use || {};
    if (!s || typeof s.volume !== 'string') return 'other';
    var frames = framesOf(s);
    var levels = frames.map(function (f) { return f.level; });
    var peak = Math.max.apply(null, levels);
    if (peak <= 0) return 'other';
    var tail = Math.max.apply(null, levels.slice(DIES_AFTER));
    var diesAway = tail <= Math.max(1, Math.floor(peak / 3));
    var heard = frames.slice(0, diesAway ? DIES_AFTER : LOOK).filter(function (f) { return f.level > 0; });
    var n = heard.length || 1;
    var hiss = heard.filter(function (f) { return f.noise; }).length / n;
    var tone = heard.filter(function (f) { return f.tone; }).length / n;
    var noisePeriod = median(heard.filter(function (f) { return f.noise; }).map(function (f) { return f.period; }));
    var steps = frames.map(function (f) { return f.step; });
    var early = steps.slice(0, 8);
    var fall = early[0] - Math.min.apply(null, early);
    var span = Math.max.apply(null, steps) - Math.min.apply(null, steps);
    var note = u.notes && u.notes.length ? median(u.notes) : null;
    var low = u.part === 'bass' || (note !== null && note < LOW);
    var arpeggio = !!s.arp && s.arp.steps.some(function (x) { return x !== s.arp.steps[0]; });
    var hissDrum = function () { return noisePeriod !== null && noisePeriod <= 4 || heard.length <= 8 ? 'hat' : 'snare'; };

    if (u.part === 'chords' || (arpeggio && span < 24)) return 'chord';
    if (diesAway) {
      if (hiss >= 0.7 && tone < 0.3) return hissDrum();
      if (fall >= FALL && hiss < 0.3) return note !== null && note >= TOM_FROM ? 'tom' : 'kick';
      if (hiss >= 0.33) return 'snare';
      return low ? 'bass' : 'pluck';
    }
    var rows = u.lengths && u.lengths.length ? median(u.lengths) : null;
    if (rows !== null && rows * (u.speed || 6) <= 12 && hiss >= 0.6) return hissDrum();
    if (hiss >= 0.6) return 'effect';
    if (span >= 12) return 'effect';
    if (low || (s.buzz && note !== null && note <= 52)) return 'bass';
    var peakAt = levels.indexOf(peak);
    if (peakAt > 4 || (rows !== null && rows >= 8)) return 'pad';
    if (u.part === 'tune' || (note !== null && note >= HIGH)) return 'lead';
    return 'other';
  }

  // A built-in library sound: its own range stands for the notes it plays.
  // A sound of the chip library's families is of its family's kind.
  var CHIP_KINDS = { lead: true, bass: true, pad: true, kick: true, snare: true, hat: true, effect: true };
  function builtInCategory(entry) {
    if (CHIP_KINDS[entry.family]) return entry.family;
    var r = entry.range;
    var family = entry.family;
    return categorise(entry.sound, { notes: r ? [Math.round((r[0] + r[1]) / 2)] : [], part: family === 'bass' || /bass/i.test(entry.id) ? 'bass' : undefined });
  }

  // ---- a song's sample and ornament as a part's sound
  // The period of a note on the reference machine's clock (the 128K's;
  // ENG-010), in the app's tuning.
  function periodOf(note) { return core.periodForFrequency(core.noteToFrequency(note), core.machines.listed()[0].chipClock); }
  var hexOf = function (l) { return HEX.charAt(Math.max(0, Math.min(15, l))); };

  // sample: a song's sample (core song model); ornament: its ornament or
  // null; envelope: { shape, period } when the song plays it with the buzz
  // on most notes, else null; note: the note it is played at most;
  // category: the sound's category, when known. A sound that is not a drum
  // gets a Lite version heard wherever its buzz plays (soundingLite); a drum
  // keeps the Lite version its sample gives, so where that is silent it
  // keeps its buzz at any tuning (core.liteCoversBuzz).
  function fromSample(smp, ornament, envelope, note, category) {
    var sample = App.core.instrumentForm.tableLines(smp) || smp;
    var lines = sample.frames;
    var loop = Math.max(0, Math.min(sample.loop || 0, lines.length - 1));
    var slides = lines.some(function (f) { return f.volumeSlide; });
    var accumulates = lines.some(function (f) { return f.pitchAccumulates; });
    var count = slides || accumulates ? LOOK : lines.length;
    var played = [];
    var vol = 0, acc = 0, at = 0;
    for (var i = 0; i < count; i++) {
      var f = lines[at];
      if (slides) vol = Math.max(-15, Math.min(15, vol + (f.volumeSlide || 0)));
      var pitch = (f.pitch || 0) + acc;
      if (f.pitchAccumulates) acc = pitch;
      var heard = f.tone || f.noise || (envelope && f.env);
      played.push({ level: heard ? Math.max(0, Math.min(15, f.volume + vol)) : 0, tone: !!f.tone, noise: !!f.noise, env: !!(envelope && f.env), pitch: pitch, noiseOffset: f.noiseOffset || 0 });
      at += 1;
      if (at >= lines.length) at = loop;
    }
    var loopAt = count === lines.length ? loop : count - 1;
    var s = { volume: played.map(function (p, k) { return (k === loopAt ? '|' : '') + hexOf(p.level); }).join('') };
    // Noise and tone, on all frames or the ones listed (a loop listed over
    // the first second).
    var listed = function (test) {
      var on = played.map(test);
      if (on.every(Boolean)) return { all: true };
      var frames = on.slice(loopAt).some(Boolean) ? framesUpTo(on, LOOK, loopAt) : [];
      if (!frames.length) on.forEach(function (x, k) { if (x) frames.push(k); });
      return frames.length ? { frames: frames } : null;
    };
    var noise = listed(function (p) { return p.noise && p.level > 0; });
    if (noise) {
      var periods = played.filter(function (p) { return p.noise; }).map(function (p) { return p.noiseOffset & 0x1f; });
      s.noise = noise.all ? { period: median(periods), all: true } : { period: median(periods), frames: noise.frames };
    }
    var off = listed(function (p) { return (!p.tone && !p.env) || p.level === 0; });
    // (Frames with neither tone nor noise are silent already, by the volume.)
    if (off && s.noise) s.toneOff = off;
    // Pitch: the sample's own moves (period units at the note played) and the ornament.
    var base = periodOf(note || HIGH);
    var semis = played.map(function (p) { return Math.round(12 * Math.log2(base / Math.max(1, base + p.pitch))); });
    var moves = semis.some(function (x) { return x !== 0; });
    var steps = ornament && ornament.steps && ornament.steps.some(function (x) { return x !== 0; }) ? ornament.steps : null;
    if (steps && !moves && ornament.loop === 0 && steps.length > 1) {
      s.arp = { steps: steps.map(clampStep), speed: 1 };
    } else if (steps || moves) {
      var list = [];
      var oLoop = steps ? Math.max(0, Math.min(ornament.loop || 0, steps.length - 1)) : 0;
      var plain = steps && !moves && oLoop === steps.length - 1;
      var len = plain ? steps.length : LOOK;
      var op = 0;
      for (var k = 0; k < len; k++) {
        var o = steps ? steps[op] : 0;
        list.push(Math.max(-96, Math.min(96, o + semis[Math.min(k, semis.length - 1)])));
        if (steps) { op += 1; if (op >= steps.length) op = oLoop; }
      }
      while (list.length > 1 && list[list.length - 1] === list[list.length - 2]) list.pop();
      if (list.some(function (x) { return x !== 0; })) s.pitch = list;
    }
    // The buzz: the song's shape, where the sound can make it; the tone
    // layer is the Lite version.
    if (envelope && BUZZ_SHAPES.indexOf(envelope.shape) !== -1 && played.some(function (p) { return p.env; })) {
      var lite = copy(s);
      s.buzz = { shape: envelope.shape };
      var first = played.findIndex(function (p) { return p.env; });
      if (first > 0) s.buzz.from = first;
      s.lite = lite;
      if (category && !DRUMS[category] && !core.liteCoversBuzz(s)) s.lite = soundingLite(s);
    }
    return s;
  }
  // The level a Lite version's tone plays at where the sample gives it none
  // under the buzz [A: the hold level of the library's saw buzz basses' Lite
  // version, SAW_LITE in src/presets/sound-library.js].
  var LITE_LEVEL = 12;
  // A buzz sound's Lite version made to sound wherever the buzz plays: each
  // of those frames plays the tone at LITE_LEVEL, steady as the buzz is. A
  // sample's levels under the buzz are not heard (the chip's envelope
  // ignores them), so they often fall to nothing or have the tone off.
  // Frames before the buzz starts are kept as they are.
  function soundingLite(s) {
    var l = copy(s.lite);
    var from = s.buzz.from || 0;
    var v = levelsOf(l.volume);
    var under = function (k) { return k >= from || (v.loop >= 0 && k >= v.loop); };
    l.volume = v.levels.map(function (x, k) { return (k === v.loop ? '|' : '') + hexOf(under(k) ? LITE_LEVEL : x); }).join('');
    if (l.toneOff) {
      var kept = l.toneOff.all ? [] : l.toneOff.frames.filter(function (a) { return a < from; });
      if (l.toneOff.all) for (var a = 0; a < from; a++) kept.push(a);
      if (kept.length) l.toneOff = { frames: kept };
      else delete l.toneOff;
    }
    return l;
  }
  function clampStep(x) { return Math.max(-48, Math.min(48, x)); }
  // The frames listed as on, over the first `look` frames, the loop repeated.
  function framesUpTo(on, look, loopAt) {
    var out = [];
    for (var k = 0; k < look; k++) {
      var idx = k < on.length ? k : loopAt + (k - loopAt) % Math.max(1, on.length - loopAt);
      if (on[idx]) out.push(k);
    }
    return out;
  }

  // ---- the sounds of a song
  // What a song does with each sample, walking it as it plays: each
  // channel's sample, ornament and buzz, as the sequencer keeps them.
  function usage(song) {
    var used = {};
    var state = [];
    var per = song.rowsPerBeat || 4;
    (song.positions || []).forEach(function (pi) {
      var p = song.patterns[pi];
      if (!p) return;
      App.core.positionCells(p).forEach(function (cells, c) {
        var s = state[c] || (state[c] = { sample: Math.max(0, App.core.instrumentIdAt(song, 0)), ornament: 0, env: null });
        for (var r = 0; r < p.rows; r++) {
          var cell = cells[r];
          if (!cell) continue;
          if (cell.envelope === 'off') s.env = null;
          else if (cell.envelope) s.env = cell.envelope;
          if (App.core.cellInstrument(song, cell) !== undefined) s.sample = App.core.cellInstrument(song, cell);
          if (cell.ornament !== undefined) s.ornament = cell.ornament;
          if (typeof cell.note !== 'number') continue;
          var length = 1;
          while (r + length < p.rows && !(cells[r + length] && cells[r + length].note !== undefined)) length++;
          var u = used[s.sample] || (used[s.sample] = { notes: [], lengths: [], beat: 0, ornaments: {}, env: 0, envs: {} });
          u.notes.push(cell.note);
          u.lengths.push(length);
          if (r % per === 0) u.beat += 1;
          u.ornaments[s.ornament] = (u.ornaments[s.ornament] || 0) + 1;
          if (s.env) { u.env += 1; var k = s.env.shape + ':' + (s.env.period || 0); u.envs[k] = (u.envs[k] || 0) + 1; }
        }
      });
    });
    return used;
  }

  // Every sound of a song: the parts' own sounds of a song made in the
  // app, then each sample the song plays with the ornament it plays it
  // with most. Silent ones are left out. -> [{ name, sample, ornament,
  // used, category, sound, range }]; `sample` and `ornament` are numbered
  // from 1 and 0 as a tracker shows them.
  function soundsOfSong(song) {
    var out = [];
    var ps = core.partSoundsOf(song);
    ['tune', 'chords', 'bass'].forEach(function (part) {
      var v = ps[part];
      var vs = v && typeof v === 'object' && v.sound ? core.soundForm.settingsOf(v.sound) : null;
      if (!vs || core.soundErrors(vs).length) return;
      out.push({ name: v.name || '', part: part, used: 0, category: categorise(vs, { part: part }), sound: copy(vs) });
    });
    var use = usage(song);
    Object.keys(use).map(Number).sort(function (a, b) { return a - b; }).forEach(function (si) {
      var sample = App.core.instrumentOf(song, si);
      var own = sample && App.core.instrumentForm.tableLines(sample);
      if (!own || !own.frames || !own.frames.length) return;
      var u = use[si];
      var oi = Number(mostOf(u.ornaments));
      var ornament = oi && song.ornaments ? song.ornaments[oi] : null;
      var envelope = null;
      if (u.env / u.notes.length >= 0.5) {
        var e = mostOf(u.envs).split(':').map(Number);
        envelope = { shape: e[0], period: e[1] };
      }
      var note = Number(mostOf(u.notes.reduce(function (cnt, x) { cnt[x] = (cnt[x] || 0) + 1; return cnt; }, {})));
      var sound = fromSample(sample, ornament, envelope, note);
      if (core.soundErrors(sound).length || !framesOf(sound).some(function (f) { return f.level > 0; })) return;
      var category = categorise(sound, { notes: u.notes, lengths: u.lengths, speed: song.speed });
      sound = fromSample(sample, ornament, envelope, note, category);
      out.push({
        name: sample.name || '', sample: App.core.instrumentPlace(song, si) + 1, ornament: ornament ? oi : 0, used: u.notes.length,
        category: category,
        range: [Math.min.apply(null, u.notes), Math.max.apply(null, u.notes)],
        sound: sound
      });
    });
    return out;
  }

  // ---- sounds I already have: the same lines, or lines that differ only
  // by a constant volume or pitch offset, with the same chord pattern.
  function sameKey(s) {
    var v = levelsOf(s.volume);
    var peak = Math.max.apply(null, v.levels);
    var pitch = s.pitch ? s.pitch.map(function (x) { return x - s.pitch[0]; }) : null;
    var rest = {};
    Object.keys(s).forEach(function (k) { if (k !== 'volume' && k !== 'pitch' && k !== 'lite') rest[k] = s[k]; });
    return JSON.stringify([v.loop, v.levels.map(function (l) { return l - peak; }), pitch, rest]);
  }
  function same(a, b) { return sameKey(a) === sameKey(b); }
  // found: [{ sound }]; mine: the library. -> { kept, left }
  function leaveOutSame(found, mine) {
    var seen = {};
    (mine || []).forEach(function (e) { if (e.sound) seen[sameKey(e.sound)] = true; });
    var kept = [];
    var left = 0;
    found.forEach(function (f) {
      var k = sameKey(f.sound);
      if (seen[k]) { left += 1; return; }
      seen[k] = true;
      kept.push(f);
    });
    return { kept: kept, left: left };
  }

  // ---- the library
  function nextNumber(list) {
    var highest = 0;
    list.forEach(function (e) { var m = /^mine-(\d+)$/.exec(e.id); if (m) highest = Math.max(highest, Number(m[1])); });
    return Math.max(highest, list.length) + 1;
  }
  // items: [{ name, sound, category, from, heart, range }]. at: the time kept.
  function add(list, items, at) {
    var out = list.slice();
    items.forEach(function (it) {
      var e = { id: 'mine-' + nextNumber(out), name: String(it.name || '').trim() || 'mine', sound: copy(it.sound),
        category: CATEGORIES.indexOf(it.category) !== -1 ? it.category : 'other', added: at || 0 };
      if (it.byHand) e.byHand = true;
      if (it.heart) e.heart = true;
      if (it.from) e.from = copy(it.from);
      if (it.range) e.range = it.range.slice();
      out.push(e);
    });
    return out;
  }
  function change(list, id, fn) {
    return list.map(function (e) { if (e.id !== id) return e; var c = copy(e); fn(c); return c; });
  }
  function rename(list, id, name) {
    var n = String(name || '').trim();
    return n ? change(list, id, function (e) { e.name = n; }) : list;
  }
  function heart(list, id, on) { return change(list, id, function (e) { if (on) e.heart = true; else delete e.heart; }); }
  function setCategory(list, id, category) {
    if (CATEGORIES.indexOf(category) === -1) return list;
    return change(list, id, function (e) { e.category = category; e.byHand = true; });
  }
  // Tells again the category of every sound not sorted by hand.
  function retell(list, tell) {
    return list.map(function (e) { if (e.byHand) return e; var c = copy(e); c.category = tell(e); return c; });
  }
  function remove(list, id) { return list.filter(function (e) { return e.id !== id; }); }

  // What was read back from storage: only the entries that are sounds.
  function cleaned(stored) {
    if (!Array.isArray(stored)) return [];
    return stored.filter(function (e) {
      return e && typeof e === 'object' && typeof e.id === 'string' && /^mine-\d+$/.test(e.id) &&
        typeof e.name === 'string' && e.name && core.soundErrors(e.sound).length === 0;
    }).map(function (e) {
      var c = { id: e.id, name: e.name, sound: copy(e.sound), category: CATEGORIES.indexOf(e.category) !== -1 ? e.category : 'other', added: typeof e.added === 'number' ? e.added : 0 };
      if (e.byHand === true) c.byHand = true;
      if (e.heart === true) c.heart = true;
      if (e.from && typeof e.from === 'object' && ['made', 'copied', 'imported'].indexOf(e.from.how) !== -1) {
        c.from = { how: e.from.how };
        if (typeof e.from.file === 'string') c.from.file = e.from.file;
      }
      if (Array.isArray(e.range) && e.range.length === 2) c.range = e.range.slice();
      return c;
    });
  }

  // The groups My sounds shows (my-sounds.md 3). Simple: Favourites first
  // (built-in sounds with a heart too), then by category, newest first in
  // each. Pro: by category, favourites first in each. hearts: the ids of
  // built-in sounds with a heart. -> [{ id, items }], empty groups left out.
  function grouped(list, view, hearts) {
    var lib = App.presets.library;
    var newest = function (a, b) { return (b.added || 0) - (a.added || 0) || (a.id < b.id ? 1 : -1); };
    var builtIns = (hearts || []).filter(function (id) { return lib && lib.sounds[id]; }).map(function (id) {
      var s = lib.sounds[id];
      return { id: id, builtIn: id, name: s.name, sound: s.sound, range: s.range, category: builtInCategory(s), heart: true };
    });
    var groups = [];
    if (view === 'simple') {
      var fav = list.filter(function (e) { return e.heart; }).sort(newest).concat(builtIns);
      if (fav.length) groups.push({ id: 'favourites', items: fav });
      CATEGORIES.forEach(function (c) {
        var items = list.filter(function (e) { return !e.heart && e.category === c; }).sort(newest);
        if (items.length) groups.push({ id: c, items: items });
      });
      return groups;
    }
    CATEGORIES.forEach(function (c) {
      var mine = list.filter(function (e) { return e.category === c; });
      var items = mine.filter(function (e) { return e.heart; }).sort(newest)
        .concat(builtIns.filter(function (e) { return e.category === c; }))
        .concat(mine.filter(function (e) { return !e.heart; }).sort(newest));
      if (items.length) groups.push({ id: c, items: items });
    });
    return groups;
  }

  // Find a sound in My sounds: by name, and in Pro by category too
  // (`words`: the category's shown name, if it differs from its id).
  function search(list, text, view, words) {
    var want = String(text || '').trim().toLowerCase();
    if (!want) return list.slice();
    return list.filter(function (e) {
      if (e.name.toLowerCase().indexOf(want) !== -1) return true;
      if (view !== 'pro') return false;
      var cat = (words && words[e.category]) || e.category;
      return cat.toLowerCase().indexOf(want) !== -1 || e.category.indexOf(want) !== -1;
    });
  }

  // ---- the sound file (SND-011): JSON text, recognised by the mark inside
  var VERSION = 1;
  function identity() { return App.identity || {}; }
  function writeSoundFile(list) {
    var file = {
      mark: identity().soundFileMark, version: VERSION,
      savedWith: identity().name ? identity().name + ' ' + (App.version || '') : '',
      sounds: list.map(function (e) {
        var s = { name: e.name, category: e.category || 'other', sound: copy(e.sound) };
        if (e.heart) s.heart = true;
        return s;
      })
    };
    var text = JSON.stringify(file, null, 1);
    return { text: text, bytes: new TextEncoder().encode(text) };
  }
  function parse(input) {
    var text = typeof input === 'string' ? input : new TextDecoder('utf-8').decode(input instanceof Uint8Array ? input : new Uint8Array(input || []));
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    try { return JSON.parse(text); } catch { return null; }
  }
  function isSoundFile(input) {
    var d = parse(input);
    return !!d && typeof d === 'object' && d.mark === identity().soundFileMark;
  }
  // -> { ok: true, sounds: [{ name, category, heart, sound }] } or { ok: false, error }
  // A sound in a file is no longer than the longest note a song can play: a
  // block's most rows at the slowest speed [C: 256 rows x 255 frames a row
  // = 65,280 frames, src/core/song.js]; its volume line and each list of
  // frames are held to that, so a damaged or hostile file cannot make one
  // the page cannot draw. A longer one is left out and counted. A name is
  // cut to the length a sound file's own name is (soundFileName, 80).
  var FRAMES_MOST = 256 * 255;
  var NAME_MOST = 80;
  function withinBounds(sound) {
    if (!sound || typeof sound !== 'object') return false;
    if (typeof sound.volume === 'string' && sound.volume.length > FRAMES_MOST + 1) return false;
    var lists = [sound.pitch, sound.noise && sound.noise.frames, sound.toneOff && sound.toneOff.frames, sound.arp && sound.arp.steps];
    return lists.every(function (l) { return !Array.isArray(l) || l.length <= FRAMES_MOST; });
  }

  function readSoundFile(input) {
    var d = parse(input);
    if (!d || typeof d !== 'object' || d.mark !== identity().soundFileMark) return { ok: false, error: 'not a sound file' };
    if (typeof d.version !== 'number' || d.version > VERSION) return { ok: false, error: 'a newer sound file' };
    var all = Array.isArray(d.sounds) ? d.sounds : [];
    var sounds = all.filter(function (s) {
      return s && typeof s === 'object' && typeof s.name === 'string' && withinBounds(s.sound) && core.soundErrors(s.sound).length === 0;
    }).map(function (s) {
      var out = { name: s.name.slice(0, NAME_MOST), category: CATEGORIES.indexOf(s.category) !== -1 ? s.category : 'other', sound: copy(s.sound) };
      if (s.heart === true) out.heart = true;
      return out;
    });
    return { ok: true, sounds: sounds, left: all.length - sounds.length };
  }
  function soundFileName(name) {
    var base = String(name || '')
      // eslint-disable-next-line no-control-regex
      .replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').replace(/^[ .]+|[ .]+$/g, '').slice(0, 80);
    return (base || 'sounds') + identity().soundFileExtension;
  }

  // ---- Hear an example (my-sounds.md 3.2)
  // at: { root, minor }: the sound's root note (the key's home note in its
  // own good range) and whether the key is minor.
  // -> { steps, part, parts: { part: [{ row, length, note }] } } or, for a
  //    kit, { steps, drums: [{ row, drum }] }
  function example(category, sound, at) {
    var ex = App.presets.soundExamples[CATEGORIES.indexOf(category) !== -1 ? category : 'other'];
    var a = at || {};
    if (ex.beat) {
      var roles = { K: 'kick', S: 'snare', H: 'hat' };
      var hits = [];
      Object.keys(ex.beat).forEach(function (r) {
        ex.beat[r].split('').forEach(function (ch, row) { if (ch !== '.') hits.push({ row: row, drum: roles[r] }); });
      });
      hits.sort(function (x, y) { return x.row - y.row; });
      return { steps: ex.steps, drums: hits };
    }
    var root = typeof a.root === 'number' ? a.root : HIGH;
    var lower = function (p) { return a.minor && [4, 9, 16, 21].indexOf(((p % 24) + 24) % 24) !== -1 ? p - 1 : p; };
    var notes = [];
    if (ex.hits) ex.hits.forEach(function (row) { notes.push({ row: row, length: 1, note: root }); });
    else {
      ex.notes.forEach(function (x) {
        if (x.chord) (a.minor ? x.minor : x.chord).forEach(function (p) { notes.push({ row: x.row, length: x.length, note: root + p }); });
        else notes.push({ row: x.row, length: x.length, note: root + lower(x.pitch) });
      });
    }
    var parts = {};
    parts[ex.part] = notes;
    return { steps: ex.steps, part: ex.part, parts: parts };
  }
  // The root of a sound: the key's home note nearest the middle of its range.
  function rootOf(key, range) {
    var home = core.homeOf(key || { fifths: 0, mode: 'major' });
    var mid = range ? (range[0] + range[1]) / 2 : HIGH;
    var note = home + 12 * Math.round((mid - home) / 12);
    return Math.max(24, Math.min(96, note));
  }

  // The history of My sounds and the built-in sounds' hearts (UIX-029; owner's ruling of 12 December 2026: every
  // action can be undone). Kept outside the song, so apart from the song's Undo: the list's Undo line and Ctrl+Z
  // while the list has the keyboard take back one change, Ctrl+Y puts it back. api: { list(), setList(list),
  // hearts(), setHearts(ids) }, the plain setters. A list is never changed in place (the changes above return a new
  // one), so a step holds the lists as they were and as they became, not copies.
  // set(list, about) and setHearts(ids, about) make the change as one step; about: { name, kind } for the Undo line.
  function createHistory(api) {
    var done = [], undone = [];
    function now() { return { list: api.list(), hearts: api.hearts ? api.hearts() : [] }; }
    function put(state) {
      api.setList(state.list);
      if (api.setHearts) api.setHearts(state.hearts);
    }
    function step(before, about) {
      var a = about || {};
      done.push({ before: before, after: now(), name: a.name || '', kind: a.kind || 'change' });
      undone = [];
    }
    return {
      set: function (list, about) {
        var before = now();
        if (list === before.list) return false;
        api.setList(list);
        step(before, about);
        return true;
      },
      setHearts: function (ids, about) {
        var before = now();
        if (ids === before.hearts) return false;
        api.setHearts(ids);
        step(before, about);
        return true;
      },
      undo: function () {
        var s = done.pop();
        if (!s) return false;
        undone.push(s);
        put(s.before);
        return true;
      },
      redo: function () {
        var s = undone.pop();
        if (!s) return false;
        done.push(s);
        put(s.after);
        return true;
      },
      canUndo: function () { return done.length > 0; },
      canRedo: function () { return undone.length > 0; },
      last: function () { return done.length ? done[done.length - 1] : null; },
      size: function () { return { undo: done.length, redo: undone.length }; }
    };
  }

  ui.mySoundsModel = {
    createHistory: createHistory,
    CATEGORIES: CATEGORIES,
    DRUMS: DRUMS,
    categorise: categorise,
    builtInCategory: builtInCategory,
    fromSample: fromSample,
    soundsOfSong: soundsOfSong,
    same: same,
    leaveOutSame: leaveOutSame,
    add: add,
    rename: rename,
    heart: heart,
    setCategory: setCategory,
    retell: retell,
    remove: remove,
    cleaned: cleaned,
    grouped: grouped,
    search: search,
    writeSoundFile: writeSoundFile,
    readSoundFile: readSoundFile,
    isSoundFile: isSoundFile,
    soundFileName: soundFileName,
    example: example,
    rootOf: rootOf
  };
})();
