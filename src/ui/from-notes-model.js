// SPDX-License-Identifier: GPL-3.0-or-later
// Make a sound from these (SND-029; boards desktop-73, desktop-74, tablet-52,
// tablet-53, phone-50, phone-51; help text BW.1 and BW.2): the workings. The
// chosen notes, one after another, become one new sound that plays round and
// round: the level of each frame (the part's or the instrument's own movement
// under each note, at the note's loudness), the pitch of each frame in
// semitones from the first note, and any hiss the notes' sound gives.
//
// The sound joins the song as an instrument (a tracker sample, `song.samples`),
// the one thing every view of the app plays and saves:
//   Follows the note   the pitch steps go in an arpeggio (`song.ornaments`) of
//                      the same length, so the sound plays this little tune
//                      from whatever note is written;
//   Same on every note the pitch goes in the sample's own period offsets, so
//                      the tune keeps its periods whatever the note.
// Both loop from their first frame (sample loop 0, ornament loop 0).
//
// Pure: no page. Loaded on first use, with the Write stage.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  var core = App.core;

  // A sound of this many frames at most: the longest drum of any kit is 32
  // frames and a kit's own limit is 256 (core.kitErrors) [P: song.js, 256
  // frames a drum; the same figure bounds a sound made from notes].
  var MOST_FRAMES = 256;
  var MODES = ['same', 'follows'];

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  var isNum = function (v) { return typeof v === 'number' && isFinite(v); };

  // ---- what a note's own sound does under it (the level a frame plays)
  // The part's sound or an instrument, read the way the planner and the
  // sequencer play them: a loop repeats, with none the last frame holds; after
  // the note the level falls a step every `fade` frames (a sound), or stops
  // (an instrument).
  function envelopeOfSound(sound) {
    var s = sound && sound.buzz && sound.lite ? sound.lite : sound;
    if (!s || typeof s.volume !== 'string') return null;
    var levels = s.volume.replace('|', '').split('').map(function (c) { return parseInt(c, 16); });
    if (!levels.length) return null;
    var noise = s.noise || null;
    return { kind: 'sound', levels: levels, loop: s.volume.indexOf('|'), fade: s.fade || 0, noise: noise };
  }
  function envelopeOfSample(smp) {
    var sample = smp && App.core.instrumentForm.tableLines(smp);
    if (!sample || !Array.isArray(sample.frames) || !sample.frames.length) return null;
    return { kind: 'sample', frames: sample.frames, loop: sample.loop || 0 };
  }
  function envelopeOfPart(song, part) {
    var p = core.partSoundOf(song, part);
    return envelopeOfSound(p && p.sound);
  }
  function envelopeOfInstrument(song, index) { return envelopeOfSample(App.core.instrumentOf(song, index)); }

  function frameIndex(count, loop, age) {
    if (age < count) return age;
    if (loop < 0) return count - 1;
    return loop + (age - loop) % (count - loop);
  }
  // -> { level: 0 to 15, noise: a period or null } at age `age` of a note held `held` frames.
  function envelopeAt(env, age, held) {
    if (!env) return { level: age < held ? 15 : 0, noise: null };
    if (env.kind === 'sample') {
      if (age >= held) return { level: 0, noise: null };
      var f = env.frames[frameIndex(env.frames.length, env.loop, age)];
      return { level: f.volume, noise: f.noise ? clamp(f.noiseOffset || 0, 0, 31) : null };
    }
    var at = function (a) { return env.levels[frameIndex(env.levels.length, env.loop, a)]; };
    var noiseAt = function (a) {
      if (!env.noise) return null;
      return env.noise.all || (env.noise.frames || []).indexOf(a) !== -1 ? env.noise.period : null;
    };
    if (age < held) return { level: at(age), noise: noiseAt(age) };
    if (!env.fade) return { level: 0, noise: null };
    return { level: Math.max(0, at(held - 1) - (Math.floor((age - held) / env.fade) + 1)), noise: null };
  }

  // ---- the lines of the chosen notes
  // notes: [{ note, row, length, level (0 to 15, 15 if left out), envelope (see above) }];
  // o.framesPerRow: frames in a row (the song's speed).
  // -> { ok: true, frames, loud: [0..15 a frame], pitch: [semitones from the first note a frame],
  //      noise: [period or null a frame], first, last, fromRow, toRow }
  //  | { ok: false, error: 'none' | 'long' }
  function lines(notes, o) {
    var list = (notes || []).filter(function (n) { return n && isNum(n.note) && isNum(n.row) && isNum(n.length) && n.length > 0; });
    if (!list.length) return { ok: false, error: 'none' };
    var fpr = o && o.framesPerRow > 0 ? o.framesPerRow : 6;
    list = list.slice().sort(function (a, b) { return a.row - b.row || a.note - b.note; });
    var from = list[0].row;
    var to = list.reduce(function (m, n) { return Math.max(m, n.row + n.length); }, 0);
    var frames = Math.round((to - from) * fpr);
    if (frames > MOST_FRAMES) return { ok: false, error: 'long', frames: frames };
    var loud = [], pitch = [], noise = [];
    var first = list[0].note;
    var held = first;
    for (var k = 0; k < frames; k++) {
      // The note that started last and still sounds on this frame.
      var at = null;
      for (var i = 0; i < list.length; i++) {
        var n = list[i];
        var start = Math.round((n.row - from) * fpr);
        var end = Math.round((n.row + n.length - from) * fpr);
        if (k >= start && k < end) at = { n: n, age: k - start, held: end - start };
      }
      if (!at) { loud.push(0); pitch.push(held - first); noise.push(null); continue; }
      var e = envelopeAt(at.n.envelope || null, at.age, at.held);
      var scale = at.n.level === undefined || at.n.level === null ? 15 : at.n.level;
      loud.push(Math.round(clamp(scale, 0, 15) * e.level / 15));
      held = at.n.note;
      pitch.push(held - first);
      noise.push(e.noise);
    }
    return { ok: true, frames: frames, loud: loud, pitch: pitch, noise: noise, first: first, last: held, fromRow: from, toRow: to };
  }

  // ---- the new sound
  function hex(n) { return n.toString(16).toUpperCase(); }
  function periodOf(note, clock) { return core.periodForFrequency(core.noteToFrequency(note), clock); }

  // o: { mode: 'same' | 'follows', name, clock } -> { ok, ... } as lines, with:
  //   sample    the instrument ({ name, loop, frames }),
  //   ornament  the arpeggio ({ name, loop, steps }) for Follows the note, else null,
  //   mode, name.
  function build(notes, o) {
    var opts = o || {};
    var l = lines(notes, opts);
    if (!l.ok) return l;
    var mode = MODES.indexOf(opts.mode) === -1 ? 'follows' : opts.mode;
    var clock = opts.clock || core.machines.listed()[0].chipClock;
    var base = periodOf(l.first, clock);
    var frames = [];
    for (var k = 0; k < l.frames; k++) {
      var hissed = l.noise[k] !== null;
      frames.push({
        tone: true, noise: hissed, env: false, volume: l.loud[k],
        // Same on every note: the periods as they are, from the first note's; Follows: the arpeggio moves the pitch.
        pitch: mode === 'same' ? periodOf(l.first + l.pitch[k], clock) - base : 0,
        noiseOffset: hissed ? clamp(l.noise[k], 0, 15) : 0, volumeSlide: 0
      });
    }
    var name = typeof opts.name === 'string' ? opts.name : '';
    var out = {
      ok: true, mode: mode, name: name, frames: l.frames, loud: l.loud, pitch: l.pitch, noise: l.noise,
      first: l.first, last: l.last, fromRow: l.fromRow, toRow: l.toRow,
      sample: { name: name, loop: 0, frames: frames },
      ornament: mode === 'follows' ? { name: name, loop: 0, steps: l.pitch.map(function (p) { return clamp(p, -96, 96); }) } : null
    };
    // Follows with no pitch movement needs no arpeggio.
    if (out.ornament && out.ornament.steps.every(function (s) { return s === 0; })) out.ornament = null;
    return out;
  }

  // The sound's own volume line as the sound table writes it, for the picture.
  function volumeText(built) { return built.loud.map(hex).join(''); }

  // Joins the sound to the song (a change to make inside one store.edit):
  // -> { ok: true, sample: the instrument's id, ornament: index or 0 } | { ok: false, error: 'full-samples' | 'full-ornaments' }.
  // The instrument goes at the list's end under the lowest free id (FMT-033).
  function addTo(song, built) {
    if (!built || !built.ok) return { ok: false, error: 'none' };
    var lim = core.SONG_LIMITS;
    if (song.samples.length >= lim.samples) return { ok: false, error: 'full-samples' };
    if (built.ornament && song.ornaments.length >= lim.ornaments) return { ok: false, error: 'full-ornaments' };
    var id = core.instrumentAdd(song, built.sample);
    var orn = 0;
    if (built.ornament) {
      song.ornaments.push(JSON.parse(JSON.stringify(built.ornament)));
      orn = song.ornaments.length - 1;
    }
    return { ok: true, sample: id, ornament: orn };
  }

  // Whether the song has room for the sound: '' or the error addTo would give.
  function room(song, built) {
    var lim = core.SONG_LIMITS;
    if (song.samples.length >= lim.samples) return 'full-samples';
    if (built && built.ornament && song.ornaments.length >= lim.ornaments) return 'full-ornaments';
    return '';
  }

  // The frames it is heard as: the instrument played on its first note, held
  // `times` times round (Hear). A copy of the song is used; the song is not changed.
  function heard(song, built, o) {
    var times = o && o.times > 0 ? o.times : 3;
    var trial = {};
    Object.keys(song).forEach(function (k) { trial[k] = song[k]; });
    var plus = core.instrumentsPlus(song, [JSON.parse(JSON.stringify(built.sample))]);
    trial.samples = plus.samples;
    trial.ornaments = song.ornaments.slice();
    var cell = { note: built.first, sample: plus.first, volume: 15 };
    if (built.ornament) { trial.ornaments.push(built.ornament); cell.ornament = trial.ornaments.length - 1; }
    var total = built.frames * times;
    var speed = 6;
    var rows = Math.ceil(total / speed);
    var channels = [];
    var count = (song.target.chips || 1) * 3;
    for (var c = 0; c < count; c++) {
      var list = [];
      for (var r = 0; r < rows; r++) list.push(null);
      channels.push(list);
    }
    channels[0][0] = cell;
    trial.patterns = [{ rows: rows, channels: core.songChips.cellsFrom(channels) }];
    trial.positions = [0];
    if (!core.playsOnce(trial)) trial.loopPosition = 0;   // a copy of a song with no loop point keeps none
    trial.speed = speed;
    delete trial.loopRow; delete trial.loopEnd; delete trial.sections; delete trial.chordTrack;
    return core.sequenceSong(trial).chips.map(function (f) { return f.slice(0, total); });
  }

  // The name a new sound starts with: "Tune run" (BW.1 fromnotes.name-value).
  function startName(partName) { return ui.t('fromnotes.name-value', { part: partName }); }

  ui.fromNotesModel = {
    MOST_FRAMES: MOST_FRAMES,
    MODES: MODES,
    envelopeOfSound: envelopeOfSound,
    envelopeOfSample: envelopeOfSample,
    envelopeOfPart: envelopeOfPart,
    envelopeOfInstrument: envelopeOfInstrument,
    envelopeAt: envelopeAt,
    lines: lines,
    build: build,
    volumeText: volumeText,
    addTo: addTo,
    room: room,
    heard: heard,
    startName: startName
  };
})();
