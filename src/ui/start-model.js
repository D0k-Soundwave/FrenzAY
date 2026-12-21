// SPDX-License-Identifier: GPL-3.0-or-later
// The Start screen's workings (Simple slice 8, docs/design/simple-mode.md
// sections 5 and 6): turning a style starter, the demo song or an example
// song into a song, and checking that every bar adds up and that every
// sound, kit, beat and chord set a song names exists. The data is in
// presets/styles.js and presets/songs.js; the sounds, beats and chord sets
// in the rest of presets/.
//
// Pure: no page.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  var mod12 = function (n) { return ((n % 12) + 12) % 12; };

  // ---- keys and chords
  var PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  // Home note (pitch class) to its place on the circle of fifths, for a major key.
  var FIFTHS = { 0: 0, 7: 1, 2: 2, 9: 3, 4: 4, 11: 5, 6: 6, 1: -5, 8: -4, 3: -3, 10: -2, 5: -1 };

  // 'Bb' -> 10, 'F#' -> 6; null for anything else.
  function pitchClass(name) {
    var m = /^([A-G])([#b]?)$/.exec(name);
    if (!m) return null;
    return mod12(PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0));
  }

  // 'Bm' -> { fifths: 2, mode: 'minor' }, 'D' -> { fifths: 2, mode: 'major' }.
  function parseKey(text) {
    var minor = /m$/.test(text);
    var pc = pitchClass(minor ? text.slice(0, -1) : text);
    if (pc === null) throw new Error('not a key: ' + text);
    var major = minor ? mod12(pc + 3) : pc;
    // A minor key has its relative major's key signature.
    return { fifths: FIFTHS[major], mode: minor ? 'minor' : 'major' };
  }

  // 'Am' -> { root: 9, quality: 'minor' }; the seventh chords 'G7',
  // 'Cmaj7' and 'Am7' -> seventh, majorSeventh and minorSeventh.
  var CHORD_ENDS = [['maj7', 'majorSeventh'], ['m7', 'minorSeventh'], ['7', 'seventh'], ['m', 'minor']];
  function parseChord(text) {
    var quality = 'major', name = text;
    for (var i = 0; i < CHORD_ENDS.length; i++) {
      var end = CHORD_ENDS[i][0];
      if (text.length > end.length && text.slice(-end.length) === end) { quality = CHORD_ENDS[i][1]; name = text.slice(0, -end.length); break; }
    }
    var pc = pitchClass(name);
    if (pc === null) throw new Error('not a chord: ' + text);
    return { root: pc, quality: quality };
  }

  // 'C#4' -> 61 (middle C = C4); null for anything else.
  function parseNote(text) {
    var m = /^([A-G])([#b]?)(-?\d)$/.exec(text);
    if (!m) return null;
    return 12 * (Number(m[3]) + 1) + PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  }

  // ---- time
  // '4/4' -> { beats: 4, unit: 4 }; steps a bar is beats x rowsPerBeat.
  function parseTime(text, rowsPerBeat) {
    var p = text.split('/');
    var beats = Number(p[0]);
    return { beats: beats, unit: Number(p[1]), rowsPerBeat: rowsPerBeat, steps: beats * rowsPerBeat };
  }

  // Steps a beat for a song: 2 in 6/8 (twelve steps a bar), else 4; a style
  // may set it (steps: 3 for the swing feel).
  function stepsPerBeat(time, style) { return style && style.steps ? style.steps : time === '6/8' ? 2 : 4; }

  // ---- bars
  // One bar's text -> { chord, tokens: [{ note, steps } | { rest, steps }],
  // span, drums, bass, ref } ('@A.2' is a reference to a bar of another block).
  function parseBar(text) {
    var out = { chord: null, tokens: [], span: false, drums: null, bass: null, ref: null };
    var halves = text.split(';');
    var head = halves[0].trim();
    halves.slice(1).forEach(function (h) {
      var kv = h.trim().split('=');
      if (kv[0] === 'drums') out.drums = kv[1];
      else if (kv[0] === 'bass') out.bass = kv[1];
      else throw new Error('not a bar setting: ' + h);
    });
    var ref = /^@(.+)\.(\d+)$/.exec(head);
    if (ref) { out.ref = { block: ref[1], bar: Number(ref[2]) - 1 }; return out; }
    var parts = head.split('|');
    out.chord = parseChord(parts[0].trim());
    var rest = (parts[1] || '').trim();
    if (rest === '=') { out.span = true; return out; }
    if (rest) {
      rest.split(/\s+/).forEach(function (t) {
        var kv = t.split(':');
        var steps = Number(kv[1]);
        if (kv[0] === '-') out.tokens.push({ rest: true, steps: steps });
        else {
          var note = parseNote(kv[0]);
          if (note === null || !(steps > 0)) throw new Error('not a note: ' + t);
          out.tokens.push({ note: note, steps: steps, name: kv[0] });
        }
      });
    }
    return out;
  }

  // The blocks of a song with their bars resolved ('@' references followed,
  // like and tuneOff applied): [{ block, bars: [{ chord, tokens, span,
  // drums, bass }] }].
  function resolve(def) {
    var byName = {};
    def.blocks.forEach(function (b) { byName[b.name] = b; });
    var cache = {};
    function barsOf(name, seen) {
      if (cache[name]) return cache[name];
      if (seen.indexOf(name) !== -1) throw new Error('blocks refer to each other: ' + name);
      var b = byName[name];
      if (!b) throw new Error('there is no block ' + name);
      var bars = b.bars.map(function (text) {
        var bar = parseBar(text);
        if (bar.ref) {
          var from = barsOf(bar.ref.block, seen.concat([name]))[bar.ref.bar];
          if (!from) throw new Error('there is no bar ' + text);
          return { chord: from.chord, tokens: from.tokens.slice(), span: from.span, drums: bar.drums || from.drums, bass: bar.bass || from.bass };
        }
        return bar;
      });
      if (b.tuneOff) bars = bars.map(function (x) { return { chord: x.chord, tokens: [], span: false, drums: x.drums, bass: x.bass }; });
      cache[name] = bars;
      return bars;
    }
    return def.blocks.map(function (b) { return { block: b, bars: barsOf(b.name, []) }; });
  }

  // The order of a song as [{ name, speed }]: an entry is a block's name, or
  // { block, speed } to start it at that many frames a step.
  function orderOf(def) {
    return def.order.map(function (e) { return typeof e === 'string' ? { name: e, speed: null } : { name: e.block, speed: e.speed }; });
  }

  // The shape of a song as steps: { steps: a bar, time, rowsPerBeat }.
  function shape(def) {
    var style = styleOf(def.style);
    var rpb = stepsPerBeat(def.time, style);
    var t = parseTime(def.time, rpb);
    return t;
  }

  // A starter, or a style only the example songs name.
  function styleOf(id) {
    var list = App.presets.styles.list.concat(App.presets.styles.songsOnly || []);
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  function soundOf(id) { return App.presets.library.sounds[id] || null; }

  function findBeat(id) {
    var beats = App.presets.beats;
    for (var g = 0; g < beats.groups.length; g++) {
      for (var b = 0; b < beats.groups[g].beats.length; b++) if (beats.groups[g].beats[b].id === id) return beats.groups[g].beats[b];
    }
    return null;
  }

  function setOf(id) {
    var sets = App.presets.chordSets.sets;
    for (var i = 0; i < sets.length; i++) if (sets[i].id === id) return sets[i];
    return null;
  }

  // ---- checking
  // What is wrong with a song's data, as sentences; none if all is well:
  // every bar's steps add up, and every sound, kit, beat, chord set and
  // Fill for me line it names exists.
  function problems(def) {
    var out = [];
    var style = styleOf(def.style);
    if (!style) { out.push(def.id + ': there is no style ' + def.style); return out; }
    var t = shape(def);
    var sounds = {};
    ['tune', 'chords', 'bass'].forEach(function (p) { sounds[p] = (def.sounds && def.sounds[p]) || style.sounds[p]; });
    Object.keys(sounds).forEach(function (p) { if (!soundOf(sounds[p])) out.push(def.id + ': there is no sound ' + sounds[p]); });
    (def.thicken || []).forEach(function (p) { if (!sounds[p]) out.push(def.id + ': Thicken is for the Tune, the Chords or the Bass, not ' + p); });
    var kit = def.kit || style.kit;
    if (!App.presets.kits[kit]) out.push(def.id + ': there is no kit ' + kit);
    var beats = [def.beat];
    var bars;
    try { bars = resolve(def); } catch (e) { out.push(def.id + ': ' + e.message); return out; }
    bars.forEach(function (r) {
      var total = 0;
      r.bars.forEach(function (bar, i) {
        var sum = bar.tokens.reduce(function (a, x) { return a + x.steps; }, 0);
        total += sum;
        var long = bar.tokens.some(function (x) { return x.steps > t.steps; });
        if (!bar.span && sum !== 0 && sum !== t.steps && !long) out.push(def.id + ': ' + r.block.name + ' bar ' + (i + 1) + ' has ' + sum + ' steps, not ' + t.steps);
        beats.push(bar.drums);
        if (bar.bass) {
          var kv = bar.bass.split(':');
          if (parseNote(kv[0]) === null) out.push(def.id + ': ' + r.block.name + ' bar ' + (i + 1) + ' has a bass note ' + bar.bass + ' that is not one');
        }
      });
      if (r.bars.some(function (b) { return b.tokens.length; }) && total !== r.bars.length * t.steps) {
        out.push(def.id + ': ' + r.block.name + ' has ' + total + ' steps, not ' + r.bars.length * t.steps);
      }
      beats.push(r.block.beat);
      if (r.block.bass && r.block.bass !== 'held' && !bassLine(r.block.bass)) out.push(def.id + ': there is no bass line ' + r.block.bass);
    });
    beats.forEach(function (id) { if (id && !findBeat(id)) out.push(def.id + ': there is no beat ' + id); });
    var fill = def.fill || {};
    if (fill.bass && !bassLine(fill.bass)) out.push(def.id + ': there is no bass line ' + fill.bass);
    if (fill.chords && !chordPart(fill.chords)) out.push(def.id + ': there is no chord part ' + fill.chords);
    orderOf(def).forEach(function (e) {
      if (!def.blocks.some(function (b) { return b.name === e.name; })) out.push(def.id + ': the order names a block that is not there: ' + e.name);
      if (e.speed !== null && !(e.speed >= 1 && e.speed <= 255)) out.push(def.id + ': ' + e.name + ' has a speed that is not 1 to 255');
    });
    if (orderOf(def).every(function (e) { return e.name !== def.loop; })) out.push(def.id + ': it repeats from ' + def.loop + ', which is not in the order');
    return out;
  }

  function bassLine(id) { return App.presets.chordSets.bass.filter(function (b) { return b.id === id; })[0] || null; }
  function chordPart(id) { return App.presets.chordSets.chords.filter(function (b) { return b.id === id; })[0] || null; }

  // What is wrong with a style starter's data, as sentences.
  function styleProblems(style) {
    var out = [];
    ['tune', 'chords', 'bass'].forEach(function (p) { if (!soundOf(style.sounds[p])) out.push(style.id + ': there is no sound ' + style.sounds[p]); });
    if (!App.presets.kits[style.kit]) out.push(style.id + ': there is no kit ' + style.kit);
    if (style.beat && !findBeat(style.beat)) out.push(style.id + ': there is no beat ' + style.beat);
    try { parseKey(style.key); } catch (e) { out.push(style.id + ': ' + e.message); }
    if (!style.nothing) {
      var f = App.presets.chordSets.starters[style.id];
      if (!f) out.push(style.id + ': Fill for me has no lines for it');
      else {
        if (!setOf(f.set)) out.push(style.id + ': there is no chord set ' + f.set);
        if (!bassLine(f.bass)) out.push(style.id + ': there is no bass line ' + f.bass);
        if (!chordPart(f.chords)) out.push(style.id + ': there is no chord part ' + f.chords);
      }
    }
    return out;
  }

  // ---- building
  function fresh(base, rows) {
    return { rows: rows, channels: App.core.songChips.cellsFrom(App.core.positionCells(base).map(function () { var l = []; for (var r = 0; r < rows; r++) l.push(null); return l; })) };
  }

  // A new song with the sounds, kit, timing, key and Fill for me lines of a
  // style, ready for blocks. def: { style, key, time, tempo, sounds, kit,
  // fill, title }.
  function newSong(def, style) {
    var song = ui.newSong('simple');
    var t = shape({ time: def.time || style.time, style: style.id });
    song.timeSignature = { beats: t.beats, unit: t.unit };
    song.rowsPerBeat = t.rowsPerBeat;
    song.key = parseKey(def.key || style.key);
    song.scaleLock = def.scaleLock !== false;
    // The tempo asked for, played true (EDT-020).
    ui.writeTools.setSongTempo(song, def.tempo || style.tempo);
    if (def.title) song.title = def.title;
    ['tune', 'chords', 'bass'].forEach(function (p) {
      var id = (def.sounds && def.sounds[p]) || style.sounds[p];
      ui.soundsModel.useSound(song, p, soundOf(id));
      // Thicken when there is room (SND-019), marked on the part's sound.
      if ((def.thicken || []).indexOf(p) !== -1) {
        var v = App.core.partSoundEntry(song, p);
        if (!v) { var own = App.core.partSoundOf(song, p); App.core.setPartSound(song, p, { id: own.id, name: own.name, sound: App.core.soundForm.store(own.sound, song.target.clock) }); v = App.core.partSoundEntry(song, p); }
        v.thicken = true;
      }
    });
    // The counter line's own sound (the sounds list's counter sound), where the tune
    // names one from the library; else it plays the Tune's.
    var counterSound = def.sounds && def.sounds.counter ? soundOf(def.sounds.counter) : null;
    if (counterSound) App.core.setPartSound(song, 'counter', { id: counterSound.id, name: counterSound.name, sound: App.core.soundForm.store(counterSound.sound, song.target.clock) });
    ui.soundsModel.useKit(song, def.kit || style.kit);
    var fill = def.fill || {};
    if (fill.bass || fill.chords) song.fill = { bass: fill.bass, chords: fill.chords };
    return { song: song, steps: t.steps };
  }

  function hitsOf(beatId, rows) { return ui.drumModel.beatHits(findBeat(beatId), rows); }

  // A song from its data (presets/songs.js). The bars are filled by Fill for
  // me from the chord track, as the Write stage would.
  function buildSong(def) {
    var style = styleOf(def.style);
    var made = newSong(def, style);
    var song = made.song, steps = made.steps;
    var sets = App.presets.chordSets;
    var resolved = resolve(def);
    var base = song.patterns[0];
    song.patterns = resolved.map(function (r) {
      var rows = r.bars.length * steps;
      var p = fresh(base, rows);
      p.name = r.block.name;
      p.parts = {};
      p.chords = r.bars.map(function (bar, i) { return { bar: i, root: bar.chord.root, quality: bar.chord.quality }; });
      // The Tune: the notes of every bar, one after another.
      var tune = [];
      var at = 0;
      r.bars.forEach(function (bar, i) {
        at = i * steps;
        bar.tokens.forEach(function (tok) {
          if (!tok.rest) tune.push({ row: at, length: Math.min(tok.steps, rows - at), note: tok.note });
          at += tok.steps;
        });
      });
      if (tune.length) p.parts.tune = tune;
      return p;
    });
    resolved.forEach(function (r, pi) {
      var p = song.patterns[pi];
      var off = r.block.off || [];
      var line = r.block.bass && r.block.bass !== 'held' ? r.block.bass : (def.fill || {}).bass;
      song.fill = { bass: line, chords: (def.fill || {}).chords };
      ui.chordModel.fill(song, pi, sets, {});
      if (off.indexOf('chords') !== -1) delete p.parts.chords;
      var held = r.block.bass === 'held';
      if (held) p.parts.bass = r.bars.map(function (bar, i) { return { row: i * steps, length: steps, note: ui.chordModel.bassRoot(bar.chord) }; });
      r.bars.forEach(function (bar, i) {
        if (!bar.bass) return;
        var kv = bar.bass.split(':');
        p.parts.bass = (p.parts.bass || []).filter(function (n) { return n.row < i * steps || n.row >= (i + 1) * steps; });
        p.parts.bass.push({ row: i * steps, length: Number(kv[1]), note: parseNote(kv[0]) });
        p.parts.bass.sort(function (a, b) { return a.row - b.row; });
      });
      // The Drums: the beat over the block, with any bar's own beat in its place.
      var beat = r.block.beat || def.beat;
      var hits = beat && off.indexOf('drums') === -1 ? hitsOf(beat, p.rows) : [];
      r.bars.forEach(function (bar, i) {
        if (!bar.drums) return;
        hits = hits.filter(function (h) { return h.row < i * steps || h.row >= (i + 1) * steps; });
        hitsOf(bar.drums, steps).forEach(function (h) { h.row += i * steps; hits.push(h); });
      });
      hits.sort(function (a, b) { return a.row - b.row; });
      if (hits.length) p.parts.drums = hits;
      ['tune', 'chords', 'bass'].forEach(function (k) { if (p.parts[k] && !p.parts[k].length) delete p.parts[k]; });
    });
    song.fill = { bass: def.fill.bass, chords: def.fill.chords };
    // The order, and where the song repeats from.
    var index = {};
    resolved.forEach(function (r, i) { index[r.block.name] = i; });
    var order = orderOf(def);
    song.positions = order.map(function (e, i) {
      var at = index[e.name];
      if (e.speed === null) return at;
      // The first entry's speed is the song's own; any other is a tempo
      // change on the block's first step, so the block is a copy of its own.
      if (i === 0) { song.speed = e.speed; delete song.bpm; return at; }
      var copy = JSON.parse(JSON.stringify(song.patterns[at]));
      song.patterns.push(copy);
      ui.writeTools.setTempo(song, song.patterns.length - 1, 0, e.speed);
      return song.patterns.length - 1;
    });
    song.loopPosition = order.map(function (e) { return e.name; }).indexOf(def.loop);
    // Stored loudness: the level a Rebalance pass settled on for a part's
    // notes (songs.md 4, 10, 11), so Check my song finds no quiet part.
    Object.keys(def.loudness || {}).forEach(function (part) {
      song.patterns.forEach(function (p) {
        ((p.parts || {})[part] || []).forEach(function (n) { if (def.loudness[part] < 15) n.loudness = def.loudness[part]; });
      });
    });
    if (def.source) song.meta.notes = def.source;
    return song;
  }

  // A new song from a style starter: four empty named blocks of four bars,
  // each with the style's chords, its beat and Fill for me's bass and
  // chords; the Tune is left for the user. Empty has nothing written.
  function buildStarter(id) {
    var style = styleOf(id);
    if (!style || App.presets.styles.list.indexOf(style) === -1) throw new Error('there is no style ' + id);
    var fillLines = App.presets.chordSets.starters[id];
    var made = newSong({ fill: fillLines }, style);
    var song = made.song, steps = made.steps;
    var names = style.blocks || App.presets.styles.blocks;
    var base = song.patterns[0];
    var set = fillLines ? setOf(fillLines.set) : null;
    var list = set ? ui.chordModel.chordsOf(set, song.key) : [];
    song.patterns = names.map(function (name, k) {
      var p = fresh(base, 4 * steps);
      p.name = name;
      if (list.length) {
        p.chords = [];
        for (var b = 0; b < 4; b++) {
          var c = list[(list.length > 4 ? k * 4 + b : b) % list.length];
          p.chords.push({ bar: b, root: c.root, quality: c.quality });
        }
      }
      return p;
    });
    song.positions = names.map(function (n, i) { return i; });
    song.loopPosition = 0;
    if (!style.nothing) {
      song.patterns.forEach(function (p, pi) {
        p.parts = {};
        if (p.chords && p.chords.length) ui.chordModel.fill(song, pi, App.presets.chordSets, {});
        if (style.beat && p.chords) {
          var hits = hitsOf(style.beat, p.rows);
          if (hits.length) p.parts.drums = hits;
        }
        if (!Object.keys(p.parts).length) delete p.parts;
      });
    }
    return song;
  }

  // ---- starter tunes (presets/starter-tunes.js)
  //
  // A starter tune carries its own sounds, kit, key, tempo and time (it does
  // not lean on a style starter: a tune may be for a style that has no
  // starter yet), and writes every part's notes itself, as Fill for me
  // cannot write an offbeat chord, a gallop or a walking line. A bar:
  // 'Chord | tune ; chords=... ; bass=... ; drums=beat'. A token is
  // 'E4:2' (a note for 2 steps), '-:2' (a rest), 'E2+B2+E3:1' (notes
  // together, a chord on the Chords), 'c:4' (the bar's chord as Fill for me
  // voices it); a note marked 'E4:2/' slides in from below (its Slide in
  // movement, a short bend); a note marked 'E4:2!drop' takes the fields of
  // the tune's own mark 'drop' (def.marks: { name: note fields }, the
  // scene's features of SND-028, as a tracker's effect on the note), and
  // def.every { part: mark } gives one to every note of a part that has
  // none of its own; 'X*4' repeats a token and '(X Y)*4' a run of them. '@A.2'
  // is bar 2 of block A, all its parts. A block's beat, and a bar's drums,
  // name a beat of the Beats menu (role letters) or one of the tune's own
  // (def.beats, its lines keyed by the kit's drum ids); 'drums=-' is a bar
  // with no drums.
  function expandTokens(text) {
    var t = String(text || '').trim();
    var group = /\(([^()]*)\)\*(\d+)/;
    for (var m = group.exec(t); m; m = group.exec(t)) t = t.slice(0, m.index) + new Array(Number(m[2]) + 1).join(m[1] + ' ') + t.slice(m.index + m[0].length);
    var out = [];
    t.split(/\s+/).forEach(function (tok) {
      if (!tok) return;
      var r = /^(.*)\*(\d+)$/.exec(tok);
      if (r) for (var i = 0; i < Number(r[2]); i++) out.push(r[1]);
      else out.push(tok);
    });
    return out;
  }

  // Tokens -> [{ notes: [midi], steps, slideIn, mark } | { rest: true, steps }].
  function parseTokens(text, chord) {
    return expandTokens(text).map(function (whole) {
      var marked = /^(.*)!([A-Za-z][A-Za-z0-9]*)$/.exec(whole);
      var tok = marked ? marked[1] : whole;
      if (marked && (/^-:/.test(tok) || /^c:/.test(tok))) throw new Error('only a note takes a mark: ' + whole);
      var slide = /\/$/.test(tok);
      var kv = (slide ? tok.slice(0, -1) : tok).split(':');
      var steps = Number(kv[1]);
      if (kv.length !== 2 || !(steps > 0) || Math.floor(steps) !== steps) throw new Error('not a note: ' + tok);
      if (slide && (kv[0] === '-' || kv[0] === 'c' || kv[0].indexOf('+') !== -1)) throw new Error('only a single note slides in: ' + tok);
      if (kv[0] === '-') return { rest: true, steps: steps };
      if (kv[0] === 'c') {
        if (!chord) throw new Error('no chord for ' + tok);
        return { notes: ui.chordModel.notesOf(chord), steps: steps };
      }
      var notes = kv[0].split('+').map(function (n) {
        var v = parseNote(n);
        if (v === null) throw new Error('not a note: ' + tok);
        return v;
      });
      var out = { notes: notes, steps: steps };
      if (slide) out.slideIn = true;
      if (marked) out.mark = marked[2];
      return out;
    });
  }

  var TUNE_PARTS = ['tune', 'chords', 'bass'];

  // A bar's counter line (pattern.parts.counter, 10 December 2026):
  // single notes and rests, a note at an optional loudness, 'E5:1@11'
  // (0 to 15). -> [{ notes: [midi], steps, loudness } | { rest, steps }].
  function parseCounter(text) {
    return expandTokens(text).map(function (tok) {
      var m = /^([^:@]+):(\d+)(?:@(\d+))?$/.exec(tok);
      if (!m || m[1] === 'c' || m[1].indexOf('+') !== -1) throw new Error('only a single note plays on the counter line: ' + tok);
      var steps = Number(m[2]);
      if (!(steps > 0)) throw new Error('not a note: ' + tok);
      if (m[1] === '-') { if (m[3] !== undefined) throw new Error('a rest has no loudness: ' + tok); return { rest: true, steps: steps }; }
      var note = parseNote(m[1]);
      if (note === null) throw new Error('not a note: ' + tok);
      var out = { notes: [note], steps: steps };
      if (m[3] !== undefined) {
        var loud = Number(m[3]);
        if (loud > 15) throw new Error('a loudness is 0 to 15: ' + tok);
        out.loudness = loud;
      }
      return out;
    });
  }

  // One bar of a starter tune -> { chord, tune, chords, bass, drums, ref }.
  function parseTuneBar(text) {
    var halves = text.split(';');
    var head = halves[0].trim();
    var out = { chord: null, tune: [], chords: null, bass: null, drums: null, counter: null, ref: null };
    var ref = /^@(.+)\.(\d+)$/.exec(head);
    if (ref) out.ref = { block: ref[1], bar: Number(ref[2]) - 1 };
    else {
      var parts = head.split('|');
      out.chord = parseChord(parts[0].trim());
      out.tune = parseTokens(parts[1] || '', out.chord);
    }
    halves.slice(1).forEach(function (h) {
      var at = h.indexOf('=');
      var k = h.slice(0, at).trim();
      var v = h.slice(at + 1).trim();
      if (at < 0) throw new Error('not a bar setting: ' + h);
      if (k === 'chords' || k === 'bass') out[k] = v;
      else if (k === 'drums') out.drums = v;
      else if (k === 'counter') out.counter = v;
      else throw new Error('not a bar setting: ' + h);
    });
    return out;
  }

  // The blocks of a starter tune with their bars resolved.
  function resolveTune(def) {
    var byName = {};
    def.blocks.forEach(function (b) { byName[b.name] = b; });
    var cache = {};
    function barsOf(name, seen) {
      if (cache[name]) return cache[name];
      if (seen.indexOf(name) !== -1) throw new Error('blocks refer to each other: ' + name);
      var b = byName[name];
      if (!b) throw new Error('there is no block ' + name);
      var bars = [];
      b.bars.forEach(function (text) {
        bars.push(resolveBar(text));
      });
      // A bar may name an earlier bar of its own block.
      function resolveBar(text) {
        var bar = parseTuneBar(text);
        if (bar.ref) {
          var from = (bar.ref.block === name ? bars : barsOf(bar.ref.block, seen.concat([name])))[bar.ref.bar];
          if (!from) throw new Error('there is no bar ' + text);
          return { chord: from.chord, tune: from.tune, chords: typeof bar.chords === 'string' ? parseTokens(bar.chords, from.chord) : from.chords,
            bass: typeof bar.bass === 'string' ? parseTokens(bar.bass, from.chord) : from.bass, drums: bar.drums || from.drums,
            counter: typeof bar.counter === 'string' ? parseCounter(bar.counter) : from.counter };
        }
        // A block's chords line is every bar's that does not give its own.
        var chords = bar.chords !== null ? bar.chords : (b.chords || '');
        return { chord: bar.chord, tune: bar.tune, chords: parseTokens(chords, bar.chord), bass: parseTokens(bar.bass || '', bar.chord), drums: bar.drums,
          counter: parseCounter(bar.counter || '') };
      }
      cache[name] = bars;
      return bars;
    }
    return def.blocks.map(function (b) { return { block: b, bars: barsOf(b.name, []) }; });
  }

  // A beat for a starter tune: its own (lines keyed by drum ids) or the
  // Beats menu's (lines keyed by role letters). -> { own, beat } or null.
  function tuneBeat(def, id) {
    if (def.beats && def.beats[id]) return { own: true, beat: def.beats[id] };
    var b = findBeat(id);
    return b ? { own: false, beat: b } : null;
  }
  function tuneHits(def, id, rows) {
    var found = tuneBeat(def, id);
    if (!found) throw new Error('there is no beat ' + id);
    if (!found.own) return hitsOf(id, rows);
    var LEVELS = { X: 3, x: 2, o: 1 };
    var b = found.beat;
    var length = (b.steps || 16) * (b.bars || 1);
    var out = [];
    for (var row = 0; row < rows; row++) {
      Object.keys(b.lines).forEach(function (drum) {
        var lv = LEVELS[b.lines[drum].charAt(row % length)];
        if (!lv) return;
        var hit = { row: row, drum: drum };
        if (lv !== 2) hit.level = lv;
        out.push(hit);
      });
    }
    return out;
  }

  // The stand-in style a starter tune's song is made from.
  function tuneStyle(def) {
    return { id: def.id, sounds: def.sounds, kit: def.kit, key: def.key, tempo: def.tempo, time: def.time || '4/4', steps: def.steps || 4 };
  }

  // What is wrong with a starter tune's data, as sentences.
  function tuneProblems(def) {
    var out = [];
    var style = tuneStyle(def);
    TUNE_PARTS.forEach(function (p) { if (!def.sounds || !soundOf(def.sounds[p])) out.push(def.id + ': there is no sound ' + (def.sounds || {})[p]); });
    (def.tone || []).forEach(function (p) {
      var e = def.sounds && soundOf(def.sounds[p]);
      if (e && !e.sound.lite) out.push(def.id + ': ' + p + ' ' + def.sounds[p] + ' has no tone version');
    });
    if (def.sounds && def.sounds.counter !== undefined && !soundOf(def.sounds.counter)) out.push(def.id + ': there is no sound ' + def.sounds.counter);
    var kit = App.presets.kits[def.kit];
    if (!kit) out.push(def.id + ': there is no kit ' + def.kit);
    try { parseKey(def.key); } catch (e) { out.push(def.id + ': ' + e.message); }
    var t = parseTime(style.time, style.steps);
    var resolved;
    try { resolved = resolveTune(def); } catch (e) { out.push(def.id + ': ' + e.message); return out; }
    var marks = def.marks || {};
    Object.keys(def.every || {}).forEach(function (p) { if (!marks[def.every[p]]) out.push(def.id + ': there is no mark ' + def.every[p]); });
    resolved.forEach(function (r) {
      r.bars.forEach(function (bar) {
        TUNE_PARTS.forEach(function (p) { (bar[p] || []).forEach(function (t) { if (t.mark && !marks[t.mark]) out.push(def.id + ': there is no mark ' + t.mark); }); });
      });
    });
    var beats = [];
    resolved.forEach(function (r) {
      if (r.block.beat) beats.push(r.block.beat);
      r.bars.forEach(function (bar, i) {
        TUNE_PARTS.concat(['counter']).forEach(function (p) {
          var sum = bar[p].reduce(function (a, x) { return a + x.steps; }, 0);
          if (bar[p].length && sum !== t.steps) out.push(def.id + ': ' + r.block.name + ' bar ' + (i + 1) + ' ' + p + ' has ' + sum + ' steps, not ' + t.steps);
        });
        if (bar.drums && bar.drums !== '-') beats.push(bar.drums);
      });
    });
    beats.forEach(function (id) {
      var found = tuneBeat(def, id);
      if (!found) { out.push(def.id + ': there is no beat ' + id); return; }
      var drums = kit ? kit.drums.concat((def.own && def.own.drums) || []) : [];
      if (found.own && kit) Object.keys(found.beat.lines).forEach(function (d) { if (!drums.some(function (x) { return x.id === d; })) out.push(def.id + ': the kit has no drum ' + d); });
    });
    (def.order || []).forEach(function (name) { if (!def.blocks.some(function (b) { return b.name === name; })) out.push(def.id + ': the order names a block that is not there: ' + name); });
    if ((def.order || []).indexOf(def.loop) === -1) out.push(def.id + ': it repeats from ' + def.loop + ', which is not in the order');
    // A list of marks on notes (useMarks); the name-keyed object is the other kind.
    (Array.isArray(def.marks) ? def.marks : []).forEach(function (m, i) {
      if (TUNE_PARTS.indexOf(m.part) === -1) out.push(def.id + ': mark ' + (i + 1) + ' is for the Tune, the Chords or the Bass, not ' + m.part);
      (m.blocks || []).forEach(function (name) { if (!def.blocks.some(function (b) { return b.name === name; })) out.push(def.id + ': mark ' + (i + 1) + ' names a block that is not there: ' + name); });
      if (!m.blocks || !m.blocks.length || !m.set) out.push(def.id + ': mark ' + (i + 1) + ' needs blocks and the fields to set');
    });
    return out;
  }

  // A song from a starter tune: its blocks with every part's notes, its
  // order and where it repeats from. The Bass and Chords notes are Fill for
  // me's (each as written, so the tune sounds as written): a chord changed
  // in a bar rewrites that bar's in the tune's fill ways (def.fill, the
  // song's), a changed fill way every bar Fill for me wrote; a note changed
  // by hand becomes the user's own (BGN-007; ruling of 8 December 2026).
  function buildStarterTune(def) {
    var made = newSong(def, tuneStyle(def));
    var song = made.song, steps = made.steps;
    var resolved = resolveTune(def);
    var base = song.patterns[0];
    song.patterns = resolved.map(function (r) {
      var rows = r.bars.length * steps;
      var p = fresh(base, rows);
      p.name = r.block.name;
      // The block's own planner switches (pattern.planner), where the tune gives them.
      if (r.block.planner) p.planner = JSON.parse(JSON.stringify(r.block.planner));
      p.parts = {};
      p.chords = r.bars.map(function (bar, i) { return { bar: i, root: bar.chord.root, quality: bar.chord.quality }; });
      TUNE_PARTS.forEach(function (part) {
        var list = [];
        r.bars.forEach(function (bar, i) {
          var at = i * steps;
          bar[part].forEach(function (tok) {
            if (!tok.rest) {
              tok.notes.forEach(function (n) {
                var note = { row: at, length: tok.steps, note: n };
                if (part !== 'tune') note.fill = true;
                if (tok.slideIn) note.moves = { slideIn: true };
                var mark = tok.mark || (def.every && def.every[part]);
                if (mark) Object.assign(note, JSON.parse(JSON.stringify(def.marks[mark])));
                list.push(note);
              });
            }
            at += tok.steps;
          });
        });
        if (list.length) p.parts[part] = list;
      });
      // The counter line (10 December 2026), each note at its loudness where the bar gives one.
      var counter = [];
      r.bars.forEach(function (bar, i) {
        var at = i * steps;
        bar.counter.forEach(function (tok) {
          if (!tok.rest) {
            var note = { row: at, length: tok.steps, note: tok.notes[0] };
            if (tok.loudness !== undefined) note.loudness = tok.loudness;
            counter.push(note);
          }
          at += tok.steps;
        });
      });
      if (counter.length) p.parts.counter = counter;
      var hits = r.block.beat ? tuneHits(def, r.block.beat, rows) : [];
      r.bars.forEach(function (bar, i) {
        if (!bar.drums) return;
        hits = hits.filter(function (h) { return h.row < i * steps || h.row >= (i + 1) * steps; });
        if (bar.drums !== '-') tuneHits(def, bar.drums, steps).forEach(function (h) { h.row += i * steps; hits.push(h); });
      });
      hits.sort(function (a, b) { return a.row - b.row; });
      if (hits.length) p.parts.drums = hits;
      return p;
    });
    var index = {};
    resolved.forEach(function (r, i) { index[r.block.name] = i; });
    song.positions = def.order.map(function (name) { return index[name]; });
    song.loopPosition = def.order.indexOf(def.loop);
    // The tune's own planner settings, for example a way switched off for
    // one part (song.planner, four-parts.md 4).
    if (def.planner) song.planner = JSON.parse(JSON.stringify(def.planner));
    // A part named in def.tone plays its sound's tone version (its Lite),
    // as the song's own copy, its id and name kept: a design with the buzz
    // on a part where another part has the buzz (one buzz a song).
    (def.tone || []).forEach(function (part) {
      var e = soundOf(def.sounds[part]);
      App.core.setPartSound(song, part, { id: e.id || def.sounds[part], name: e.name, sound: App.core.soundForm.store(e.sound.lite, song.target.clock) });
    });
    // The tune's own stereo spread (ENG-004), where it is not the default.
    if (def.stereo) song.target.stereo = def.stereo;
    // The tune's Echo settings (song.echo: steps late, levels down).
    if (def.echo) song.echo = JSON.parse(JSON.stringify(def.echo));
    useOwn(song, def.own);
    useMarks(song, def.marks, steps);
    return song;
  }

  // A tune's marks on its notes (def.marks): each { blocks, part, bars,
  // steps, minLength, slid, set } gives the fields of `set` (a note's own
  // fields: moves, portamento, buzzSlide and the rest; `moves` joins the
  // note's own) to every note of `part` in the named blocks, where it
  // starts in one of `bars` (1 from the block's start) on one of `steps`
  // (0 from the bar's start), lasts at least `minLength` steps, and slides
  // in or not as `slid` says; each left out matches any. In the order given.
  function marksMatch(m, n, steps) {
    var bar = Math.floor(n.row / steps);
    if (m.bars && m.bars.indexOf(bar + 1) === -1) return false;
    if (m.steps && m.steps.indexOf(n.row - bar * steps) === -1) return false;
    if (m.minLength && n.length < m.minLength) return false;
    if (m.slid !== undefined && !!(n.moves && n.moves.slideIn) !== m.slid) return false;
    return true;
  }
  function useMarks(song, marks, steps) {
    (Array.isArray(marks) ? marks : []).forEach(function (m) {
      song.patterns.forEach(function (p) {
        if (m.blocks.indexOf(p.name) === -1) return;
        ((p.parts || {})[m.part] || []).forEach(function (n) {
          if (!marksMatch(m, n, steps)) return;
          var set = JSON.parse(JSON.stringify(m.set));
          Object.keys(set).forEach(function (k) {
            if (k === 'moves') { n.moves = n.moves || {}; Object.keys(set.moves).forEach(function (x) { n.moves[x] = set.moves[x]; }); } else n[k] = set[k];
          });
        });
      });
    });
  }

  // A tune's own sounds and drums (def.own), kept in the song as a shaped
  // sound is: own.sounds { part: { name, sound } } reshapes the part's
  // library sound (its id kept, as Shape it keeps it); own.drums
  // [{ id, name, role, sound }] replaces the kit's drum of that id in the
  // song's copy of its kit, or adds it. A song holds what it uses.
  function useOwn(song, own) {
    if (!own) return;
    Object.keys(own.sounds || {}).forEach(function (part) {
      var was = App.core.partSoundOf(song, part);
      App.core.setPartSound(song, part, { id: was.id, name: own.sounds[part].name, sound: App.core.soundForm.store(own.sounds[part].sound, song.target.clock) });
    });
    if (own.drums) {
      // The song's kit (its drums in the song's sounds list, FMT-033), written back whole.
      var kit = JSON.parse(JSON.stringify(App.core.partSoundsOf(song).drums));
      var drums = kit.kit.drums;
      own.drums.forEach(function (d) {
        // Stored as the kit's drums are, at the song's chip clock.
        var mine = App.core.soundForm.kitDrum(d.id, d.name, d.role, App.core.soundForm.drumView(d).frames, song.target.clock);
        var at = drums.map(function (x) { return x.id; }).indexOf(d.id);
        if (at === -1) drums.push(mine);
        else drums[at] = mine;
      });
      App.core.setPartSound(song, 'drums', kit);
    }
  }

  // Write in guitar tab (NOT-015, docs/design/tab-song-building.md 5): a
  // new song with a guitar tab part (the Tune, Clean guitar), a bass tab
  // part (the Bass, Bass guitar (fingered)) and a drum kit, at a tempo of
  // 120, in four empty blocks, ready to open in Tab. The Chords part has
  // no tab. Our own: the rock kit and the key of E minor, the Rock band
  // starter's [A: a guitar's home key].
  var TAB_SONG = { id: 'tab', sounds: { tune: 'cleanGuitar', chords: 'powerChord', bass: 'bassFingered' }, kit: 'rock', key: 'Em', tempo: 120, time: '4/4', steps: 4 };
  function buildTabSong() {
    var made = newSong({}, TAB_SONG);
    var song = made.song;
    var base = song.patterns[0];
    song.patterns = App.presets.styles.blocks.map(function (name) {
      var p = fresh(base, 4 * made.steps);
      p.name = name;
      return p;
    });
    song.positions = song.patterns.map(function (p, i) { return i; });
    song.loopPosition = 0;
    song.tab = { tune: { instrument: 'guitar' }, bass: { instrument: 'bass' }, chords: { instrument: 'none' } };
    return song;
  }

  // The notes of a song that lie outside the range of the sound of their
  // part: [{ part, block, note, sound }]. For the report on the data.
  function outOfRange(def) {
    var style = styleOf(def.style);
    var out = [];
    var id = (def.sounds && def.sounds.tune) || style.sounds.tune;
    var entry = soundOf(id);
    if (!entry || !entry.range) return out;
    resolve(def).forEach(function (r) {
      r.bars.forEach(function (bar) {
        bar.tokens.forEach(function (t) {
          if (!t.rest && (t.note < entry.range[0] || t.note > entry.range[1])) out.push({ block: r.block.name, note: t.name, sound: entry.name });
        });
      });
    });
    return out;
  }

  // ---- the ten starters on the Start screen (boards desktop-78 and 79, tablet-57 and 58, phone-55 and 56)
  //
  // Each style card but Empty has its own tune (presets/starter-tunes.js, the tune whose id is the style's id).
  // Start with a style opens the song with its tune; Start empty opens the same sounds, beat, chords, bass and
  // tempo with no tune written (the Tune and the counter line cleared). Empty is the style starter, nothing written.
  function starterTuneOf(id) {
    var t = App.presets.starterTunes;
    if (!t) return null;
    var all = [].concat(t.list || [], t.awaiting || [], t.awaiting3 || [], t.awaiting4 || []);
    for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
    return null;
  }

  // opts.empty: no tune written. Throws for a style that is not one of the starters.
  function buildStarterSong(id, opts) {
    var style = styleOf(id);
    if (!style || App.presets.styles.list.indexOf(style) === -1) throw new Error('there is no style ' + id);
    var def = starterTuneOf(id);
    if (!def) return buildStarter(id);
    var song = buildStarterTune(def);
    if (opts && opts.empty) {
      song.patterns.forEach(function (p) {
        if (!p.parts) return;
        delete p.parts.tune;
        delete p.parts.counter;
      });
    }
    return song;
  }

  // ---- starters by purpose (UIX-033; boards desktop-169, tablet-141, phone-286; presets/purpose-starters.js)
  //
  // A purpose starter is a tune of its own that also sets the song's length, whether it loops (a tune that plays once
  // has no loop point, core.playsOnce), a fitting tempo and the profile: 'game' is the game-safe export, 'alone' the showcase one.
  function purposeOf(id) {
    var p = App.presets.purposeStarters;
    var list = (p && p.list) || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  function buildPurposeSong(id) {
    var def = purposeOf(id);
    if (!def) throw new Error('there is no starter ' + id);
    var song = buildStarterTune(def);
    // A starter that plays once (def.loops false: its card's tag) has no loop point (EXP-014).
    App.core.setPlaysOnce(song, !def.loops);
    song.meta.profile = def.profile === 'game' ? 'game-safe' : 'showcase';
    return song;
  }

  // What a card plays when it is chosen: the first block of the starter with its tune, once through.
  // -> { parts: { part: [notes] }, rows, song } or null when there is nothing to hear (Empty).
  function sampleOf(id) {
    if (purposeOf(id)) {
      var made = buildPurposeSong(id);
      return { parts: made.patterns[0].parts || {}, rows: made.patterns[0].rows, song: made };
    }
    if (!starterTuneOf(id)) return null;
    var song = buildStarterSong(id);
    var p = song.patterns[0];
    return { parts: p.parts || {}, rows: p.rows, song: song };
  }

  ui.startModel = {
    parseKey: parseKey, parseChord: parseChord, parseNote: parseNote, parseBar: parseBar,
    resolve: resolve, problems: problems, styleProblems: styleProblems,
    buildSong: buildSong, buildStarter: buildStarter, buildTabSong: buildTabSong, outOfRange: outOfRange,
    expandTokens: expandTokens, parseTuneBar: parseTuneBar, resolveTune: resolveTune, tuneProblems: tuneProblems, buildStarterTune: buildStarterTune, starterTuneOf: starterTuneOf, buildStarterSong: buildStarterSong, sampleOf: sampleOf, purposeOf: purposeOf, buildPurposeSong: buildPurposeSong,
    styleOf: styleOf, findBeat: findBeat
  };
})();
