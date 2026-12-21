// SPDX-License-Identifier: GPL-3.0-or-later
// The lessons' workings (BGN-015, BGN-021, BGN-022; docs/design/lessons.md
// sections 2 to 7): each lesson's song, its steps from the data
// (presets/lessons.js), how far a step is, progress kept per lesson with
// Carry on and Start again, and the signals the steps wait for. Pure: no
// page. The card and the list are drawn elsewhere.
//
//   lessonsModel.list(view)          -> the lessons' ids in the list's order (section 7)
//   lessonsModel.find(id)            -> the lesson's data, or null
//   lessonsModel.tuneOf(id)          -> the starter tune of a lesson
//   lessonsModel.buildSong(id)       -> a fresh copy of the lesson's song (section 2), its changes made
//   lessonsModel.steps(id)           -> [{ n, check, stage, words, skill }], the lesson's steps
//   lessonsModel.total(id)           -> how many steps the lesson has
//   lessonsModel.begin(song, block)  -> what a step compares against: { block, start }
//   lessonsModel.stepProgress(id, n, began, song, origin, flags) -> { done, have, need }
//   lessonsModel.canDo(id, n, began, song) -> { ok } or { ok: false, what }
//   lessonsModel.words(id, n)        -> { title, body, status } word ids of step n
//   lessonsModel.nameId(id), doneId(id), nextOf(id)
//   lessonsModel.inKey(id, text, song) -> the skill's words with its chord and note names in the song's key
//   lessonsModel.rows(view, record)  -> the list's rows: each lesson with its tick or step
//   lessonsModel.progress: pure changes to the kept record (section 6)
//   lessonsModel.signals: the save and mute signals (sections 3 and 8), proFlags for the Pro lessons
//   lessonsModel.buildProSong()     -> a fresh copy of the Pro lesson song, in cells (section 2 point 3)
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  function data() { return App.presets.lessons; }
  function checks() { return ui.lessonChecks; }
  function copy(v) { return JSON.parse(JSON.stringify(v)); }

  function find(id) {
    var list = data().simple.concat(data().pro || []);
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  function need(id) {
    var l = find(id);
    if (!l) throw new Error('there is no lesson ' + id);
    return l;
  }

  // The list (section 7): Four-chord pop first, then the other Simple
  // lessons. The Pro lessons (data().pro) are v2 (D0k, 11 December 2026): not listed in release 1, in either
  // view; their code, data and song stay, and PRO_LESSONS_LISTED turns the list back on (after the Simple
  // lessons, or first in Pro).
  var PRO_LESSONS_LISTED = false;
  function allIds() { return data().simple.concat(data().pro || []).map(function (l) { return l.id; }); }
  function list(view) {
    var simple = data().simple.map(function (l) { return l.id; });
    if (!PRO_LESSONS_LISTED) return simple;
    var pro = (data().pro || []).map(function (l) { return l.id; });
    return view === 'pro' ? pro.concat(simple) : simple.concat(pro);
  }
  function nextOf(id) {
    var ids = list('simple');
    var i = ids.indexOf(id);
    return i !== -1 && i + 1 < ids.length ? ids[i + 1] : null;
  }

  // ---- the lesson's song
  function tuneOf(id) {
    var lesson = need(id);
    if (lesson.pro) throw new Error('the Pro lesson ' + id + ' has no starter tune');
    var t = App.presets.starterTunes;
    var all = [].concat(t.list || [], t.awaiting || [], t.awaiting3 || [], t.awaiting4 || []);
    for (var i = 0; i < all.length; i++) if (all[i].id === lesson.starter) return all[i];
    throw new Error('there is no starter tune ' + lesson.starter);
  }
  function blockIndex(song, name) {
    for (var i = 0; i < song.patterns.length; i++) if (song.patterns[i].name === name) return i;
    throw new Error('there is no block ' + name);
  }
  // Makes one listed change to the song. -> nothing; throws when it cannot.
  function applyChange(song, c) {
    if (c.change === 'fill') {
      var sets = App.presets.chordSets;
      if (!sets[c.part] || !sets[c.part].some(function (x) { return x.id === c.to; })) throw new Error('there is no ' + c.part + ' fill ' + c.to);
      var fill = song.fill || {};
      song.fill = { bass: fill.bass, chords: fill.chords };
      song.fill[c.part] = c.to;
      return;
    }
    if (c.change === 'sound') {
      var entry = App.presets.library.sounds[c.to];
      if (!entry) throw new Error('there is no sound ' + c.to);
      ui.soundsModel.useSound(song, c.part, entry);
      return;
    }
    if (c.change === 'lastNote') {
      var notes = song.patterns[blockIndex(song, c.block)].parts[c.part] || [];
      if (!notes.length) throw new Error('block ' + c.block + ' has no ' + c.part + ' notes');
      var last = notes[0];
      notes.forEach(function (n) { if (n.row > last.row || (n.row === last.row && n.note > last.note)) last = n; });
      last.note = ui.startModel.parseNote(c.to);
      return;
    }
    if (c.change === 'shift') {
      var all = song.patterns[blockIndex(song, c.block)].parts[c.part] || [];
      if (!all.length) throw new Error('block ' + c.block + ' has no ' + c.part + ' notes');
      all.forEach(function (n) { n.note += c.by; });
      return;
    }
    throw new Error('no such change: ' + c.change);
  }
  // The changes made to the tune before its song is built: a block's
  // seventh chords made plain ('Dm7' -> 'Dm', 'G7' -> 'G', 'Cmaj7' -> 'C'),
  // so the Chords notes the tune writes from the bar's chord follow.
  var BEFORE = ['plainChords'];
  function plainName(name) { return name.replace(/^([A-G][#b]?)(maj7|m7|7)$/, function (m, root, kind) { return root + (kind === 'm7' ? 'm' : ''); }); }
  function changeTune(def, c) {
    var found = false;
    def.blocks.forEach(function (b) {
      if (b.name !== c.block) return;
      found = true;
      b.bars = b.bars.map(function (text) {
        var at = text.indexOf('|');
        if (at === -1) return text;
        var name = text.slice(0, at).trim();
        return plainName(name) + ' ' + text.slice(at);
      });
    });
    if (!found) throw new Error('there is no block ' + c.block);
  }
  // ---- the Pro lesson song (section 2 point 3), written in channel cells
  // from presets/lessons.js proSong.
  function proFrames(levels) {
    return levels.split('').map(function (c) {
      return { tone: true, noise: false, env: false, volume: parseInt(c, 16), pitch: 0, noiseOffset: 0, volumeSlide: 0 };
    });
  }
  // One bar of a channel as cells: [{ row, cell }], rows from the bar's start.
  // -> throws when a token cannot be read or the bar is not `size` steps.
  function proBar(text, size, arpIndex) {
    var out = [], at = 0;
    text.trim().split(/\s+/).forEach(function (tok) {
      var m = /^(-|[A-G][#b]?-?\d)(maj|min)?:(\d+)$/.exec(tok);
      if (!m) throw new Error('cannot read ' + tok);
      if (m[1] === '-') out.push({ row: at, cell: { note: 'off' } });
      else {
        var cell = { note: ui.startModel.parseNote(m[1]) };
        if (m[2]) cell.ornament = arpIndex[m[2]];
        out.push({ row: at, cell: cell });
      }
      at += Number(m[3]);
    });
    if (at !== size) throw new Error('a bar of ' + at + ' steps, not ' + size + ': ' + text);
    return out;
  }
  function buildProSong() {
    var d = data().proSong;
    var song = ui.newSong('pro');
    var t = d.time.split('/');
    song.timeSignature = { beats: Number(t[0]), unit: Number(t[1]) };
    song.rowsPerBeat = d.rowsPerBeat;
    song.key = ui.startModel.parseKey(d.key);
    // The tempo asked for, played true (EDT-020).
    ui.writeTools.setSongTempo(song, d.tempo);
    song.samples = d.instruments.map(function (s) { return { name: s.name, loop: s.loop, frames: proFrames(s.levels) }; });
    var arpIndex = {};
    var ornaments = [song.ornaments[0]];
    Object.keys(d.arpeggios).forEach(function (k) {
      arpIndex[k] = ornaments.length;
      ornaments.push({ name: d.arpeggios[k].name, loop: 0, steps: d.arpeggios[k].steps.slice() });
    });
    song.ornaments = ornaments;
    var size = song.timeSignature.beats * song.rowsPerBeat;
    var index = {};
    song.patterns = d.blocks.map(function (b, bi) {
      index[b.name] = bi;
      var rows = b.bars.length * size;
      var channels = d.channels.map(function () { var l = []; for (var r = 0; r < rows; r++) l.push(null); return l; });
      d.channels.forEach(function (ch, c) {
        var first = true;
        b.bars.forEach(function (bar, i) {
          proBar(bar[c], size, arpIndex).forEach(function (x) {
            var cell = x.cell;
            if (first && typeof cell.note === 'number') { cell.sample = ch.instrument; cell.volume = ch.volume; first = false; }
            channels[c][i * size + x.row] = cell;
          });
        });
      });
      return { rows: rows, name: b.name, channels: App.core.songChips.cellsFrom(channels) };
    });
    song.positions = d.order.map(function (name) { return index[name]; });
    song.loopPosition = d.order.indexOf(d.loop);
    // Every instrument listed in the one sounds list, the cells naming them by id (FMT-033),
    // and held in the stored shape (FMT-032).
    App.core.listInstruments(song);
    App.core.storeInstruments(song);
    return song;
  }

  function buildSong(id) {
    var lesson = need(id);
    if (lesson.pro) return buildProSong();
    var def = copy(tuneOf(id));
    var changes = lesson.changes || [];
    changes.forEach(function (c) { if (BEFORE.indexOf(c.change) !== -1) changeTune(def, c); });
    var song = ui.startModel.buildStarterTune(def);
    changes.forEach(function (c) { if (BEFORE.indexOf(c.change) === -1) applyChange(song, c); });
    return song;
  }

  // ---- the steps
  // The skill's check with what the data leaves to the song: the beat each
  // block was made with, the sounds of a library group.
  function skillCheck(id) {
    var lesson = need(id);
    var spec = copy(lesson.skill);
    if (spec.kind === 'beat') {
      var tune = tuneOf(id);
      spec.starter = {};
      tune.blocks.forEach(function (b, i) { if (b.beat) spec.starter[i] = b.beat; });
    }
    if (spec.kind === 'sound' && spec.group) {
      var fam = App.presets.library.families.filter(function (f) { return f.id === spec.group[0]; })[0];
      var g = fam && fam.groups ? fam.groups.filter(function (x) { return x.id === spec.group[1]; })[0] : null;
      if (!g) throw new Error('there is no sound group ' + spec.group.join(' '));
      spec.ids = g.sounds.slice();
    }
    return spec;
  }
  function steps(id) {
    var lesson = need(id);
    // A Pro lesson's steps are its own, each in the lesson's layout (section 8).
    if (lesson.pro) {
      return lesson.steps.map(function (s, i) {
        return { n: i + 1, check: copy(s.check), stage: null, layout: lesson.layout, words: s.words, skill: false };
      });
    }
    return data().steps.map(function (s, i) {
      if (s === 'skill') return { n: i + 1, check: skillCheck(id), stage: lesson.stage, words: 'lesson.' + id + '.skill', skill: true };
      return { n: i + 1, check: copy(s.check), stage: s.stage, words: s.words, skill: false };
    });
  }
  function total(id) { return steps(id).length; }
  function stepOf(id, n) {
    var s = steps(id)[n - 1];
    if (!s) throw new Error('lesson ' + id + ' has no step ' + n);
    return s;
  }

  // What a step compares against, taken as it begins.
  function begin(song, block) { return { block: block || 0, start: checks().copy(song) }; }
  // flags: { played, stopped, saved }.
  function stepProgress(id, n, began, song, origin, flags) {
    return checks().check(stepOf(id, n).check, { song: song, block: began.block, start: began.start, origin: origin, flags: flags });
  }
  function canDo(id, n, began, song) {
    return checks().possible(stepOf(id, n).check, { song: song, block: began.block, start: began.start });
  }

  // The word ids of step n: { title, body, status }.
  function words(id, n) {
    var s = stepOf(id, n);
    var w = { title: s.words + '.title', body: s.words + '.body', status: s.words + '.status' };
    if (s.n === 4 && need(id).softDrums) w.body = 'lesson.step4.body.soft';
    return w;
  }
  // A Pro lesson's name is in the help text (BT); its done words are a
  // stand-in id until its build is scheduled.
  function nameId(id) {
    if (need(id).pro) return 'lesson.' + id + '.name';
    return id === 'fourChordPop' ? 'lesson.fourChordPop.name' : 'start.style.' + id;
  }
  function doneId(id) { return need(id).pro ? 'placeholder.lesson.' + id + '.done' : 'lesson.' + id + '.done'; }

  // ---- the skill's words in the song's key (help text BS): a phrase the
  // lesson lists as keyed names chords or notes as in C major ('Am, F, C, G',
  // 'to C', '(G in C)'); each name in it is moved to the song's key, spelt
  // with sharps in a key with sharps (or none) and flats in one with flats,
  // as the roll spells them.
  var SHARP = '\u266F', FLAT = '\u266D';
  var SHARPS = ['C', 'C' + SHARP, 'D', 'D' + SHARP, 'E', 'F', 'F' + SHARP, 'G', 'G' + SHARP, 'A', 'A' + SHARP, 'B'];
  var FLATS = ['C', 'D' + FLAT, 'D', 'E' + FLAT, 'E', 'F', 'G' + FLAT, 'G', 'A' + FLAT, 'A', 'B' + FLAT, 'B'];
  var IN_C = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  function inKey(id, text, song) {
    var l = find(id);
    if (!l || !l.keyed || !song) return text;
    var key = song.key || { fifths: 0, mode: 'major' };
    var shift = App.core.homeOf(key);
    var names = key.fifths < 0 ? FLATS : SHARPS;
    l.keyed.forEach(function (phrase) {
      var moved = phrase.replace(/\b([A-G])(m?)\b/g, function (all, root, minor) { return names[(IN_C[root] + shift) % 12] + minor; });
      text = text.split(phrase).join(moved);
    });
    return text;
  }

  // ---- the list (section 7): one row a lesson, in the list's order.
  // -> [{ id, pro, first, state: 'new' | 'done' | 'part-way', done, step, total }]
  function rows(view, record) {
    var first = data().simple[0].id;
    return list(view).map(function (id) {
      var s = progress.shown(record, id);
      return { id: id, pro: !!find(id).pro, first: id === first, state: s.state, done: !!s.done, step: s.step || null, total: s.total || null };
    });
  }

  // ---- progress (sections 5 point 7 and 6), kept between visits
  // The record: { lessons: { id: { done, step, songId } } }: done once the
  // lesson was finished; step, the step reached by a lesson part way (null
  // when none); songId, the lesson's song as it was left. Every change
  // gives a new record.
  var progress = {
    empty: function () { return { lessons: {} }; },
    // A record read back, tidied: anything unknown left out.
    clean: function (rec) {
      var out = { lessons: {} };
      var known = allIds();
      var ls = rec && rec.lessons && typeof rec.lessons === 'object' ? rec.lessons : {};
      Object.keys(ls).forEach(function (id) {
        if (known.indexOf(id) === -1) return;
        var e = ls[id] || {};
        var step = Number(e.step);
        var max = find(id) ? total(id) : 8;
        out.lessons[id] = {
          done: e.done === true,
          step: step >= 1 && step <= max && Math.floor(step) === step ? step : null,
          songId: typeof e.songId === 'string' && e.songId ? e.songId : null
        };
      });
      return out;
    },
    of: function (rec, id) {
      var e = rec && rec.lessons && rec.lessons[id];
      return { done: !!(e && e.done), step: e && e.step ? e.step : null, songId: e && e.songId ? e.songId : null };
    },
    // The step reached, with the lesson's song.
    reach: function (rec, id, step, songId) {
      var out = copy(rec || progress.empty());
      var e = progress.of(rec, id);
      out.lessons[id] = { done: e.done, step: step, songId: songId || e.songId };
      return out;
    },
    // Finished: done, nothing part way.
    finish: function (rec, id) {
      var out = copy(rec || progress.empty());
      out.lessons[id] = { done: true, step: null, songId: null };
      return out;
    },
    // Start again: step 1, a fresh copy of the song (no song kept); a
    // finished lesson stays ticked.
    startAgain: function (rec, id) {
      var out = copy(rec || progress.empty());
      out.lessons[id] = { done: progress.of(rec, id).done, step: 1, songId: null };
      return out;
    },
    // What reopening the lesson offers: Carry on from step n (with the
    // song as it was left) when it was left part way past step 1, else a
    // fresh start.
    reopen: function (rec, id) {
      var e = progress.of(rec, id);
      return e.step && e.step > 1 && e.songId ? { carryOn: true, step: e.step, songId: e.songId } : { carryOn: false, step: 1, songId: null };
    },
    // How the list shows it: 'done', 'part-way' (with its step) or 'new'.
    shown: function (rec, id) {
      var e = progress.of(rec, id);
      if (e.step && e.step > 1) return { state: 'part-way', step: e.step, total: find(id) ? total(id) : 8, done: e.done };
      return { state: e.done ? 'done' : 'new', done: e.done };
    }
  };

  // ---- signals (sections 3 and 8): what a step waits for besides the
  // song, read from the store's state against the values when the step began.
  var signals = {
    // The counters as a step begins.
    base: function (state) {
      return { spectrumSaved: state.spectrumSaved || 0, exportTapSaved: state.exportTapSaved || 0, wavCount: state.wavSaved ? state.wavSaved.count : 0 };
    },
    // A .tap saved from Share (Play on a Spectrum) since the step began.
    spectrumSaved: function (state, base) { return (state.spectrumSaved || 0) > base.spectrumSaved; },
    // A .tap saved from Save as or the Export stage since the step began.
    tapFromExport: function (state, base) { return (state.exportTapSaved || 0) > base.exportTapSaved; },
    // A WAV saved since the step began, with `times` times through the loop
    // (any number when none is asked for).
    wavSaved: function (state, base, times) {
      var w = state.wavSaved;
      return !!w && w.count > base.wavCount && (times === undefined || w.times === times);
    },
    // A track muted: a part, a mixer channel, the noise or the buzz, or the virtual channel.
    muted: function (state) {
      var l = state.listening || {};
      var p = state.partListening || {};
      return (l.mute || []).indexOf(true) !== -1 || !!l.muteNoise || !!l.muteEnvelope ||
        (p.mute || []).some(function (x) { return !!x; }) || state.virtualListening === 'mute';
    },
    // The Pro lessons' flags read from the store (section 8): a .tap saved
    // from Save as or the Export stage, a track muted, and the times through
    // the loop of a WAV saved, since the step began. The card adds
    // playedPositions and layouts, which it sees itself.
    proFlags: function (state, base) {
      var w = state.wavSaved;
      return {
        exportTap: signals.tapFromExport(state, base),
        muted: signals.muted(state),
        wavTimes: w && w.count > base.wavCount ? [w.times] : []
      };
    }
  };

  ui.lessonsModel = {
    list: list, find: find, tuneOf: tuneOf, buildSong: buildSong, buildProSong: buildProSong, applyChange: applyChange,
    steps: steps, total: total, begin: begin, stepProgress: stepProgress, canDo: canDo,
    words: words, nameId: nameId, doneId: doneId, nextOf: nextOf, skillCheck: skillCheck, inKey: inKey, rows: rows,
    progress: progress, signals: signals
  };
})();
