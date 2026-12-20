// SPDX-License-Identifier: GPL-3.0-or-later
// Make a sound, without the recording (Simple slice 5b, part 1; board
// desktop-28; help text W.2): a plain tone to start from, the Describe it
// buttons, Blend two, Keep in My sounds, and Thicken when there is room as
// the song keeps it. Every sound made here is the same table the library's
// sounds are (docs/02-architecture.md, "A part's sound"), so it plays the
// same in the app, in every file saved and on the Spectrum.
//
// Pure: no page. Loaded on first use, with the Sounds stage, after
// sounds-model.js.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  var core = App.core;
  var sm = ui.soundsModel;

  var copy = function (o) { return JSON.parse(JSON.stringify(o)); };
  var HEX = '0123456789ABCDEF';

  // New from scratch: a plain tone at full loudness with a short tail, so
  // that a note ends softly. [A: the design says "a plain tone"; the tail is
  // the one thing added.]
  var SCRATCH = Object.freeze({ volume: 'F|F', fade: 2 });
  function scratch() { return copy(SCRATCH); }

  // The starts offered under New from scratch: the plain tone and the
  // buzz bass and drum sounds [A: values to be tuned by ear].
  var STARTS = Object.freeze(['plain', 'buzzBass', 'kick', 'snare', 'hat', 'tom', 'clap']);
  var START_SOUNDS = Object.freeze({
    plain: SCRATCH,
    buzzBass: Object.freeze({ volume: 'F', buzz: { shape: 8 }, lite: { volume: 'FEDDCC|C', fade: 2 } }),
    kick: Object.freeze({ volume: 'FDB97531', hz: 110, pitch: [24, 14, 7, 3, 0], noise: { period: 8, frames: [0, 1] } }),
    snare: Object.freeze({ volume: 'FDB8642', hz: 220, noise: { period: 3, all: true } }),
    hat: Object.freeze({ volume: 'C84', hz: 4000, noise: { period: 1, all: true } }),
    tom: Object.freeze({ volume: 'FDB9753', hz: 140, pitch: [12, 7, 3, 0], noise: { period: 6, frames: [0] } }),
    clap: Object.freeze({ volume: 'FAFA8F64', hz: 1500, noise: { period: 2, all: true } })
  });
  function start(id) {
    if (STARTS.indexOf(id) === -1) throw new Error('there is no such start: ' + id);
    return copy(START_SOUNDS[id]);
  }

  // The words of Describe it, in the board's order.
  var WORDS = Object.freeze(['brighter', 'softer', 'shorter', 'longer', 'breath', 'buzz', 'wobblier']);

  // ---- Describe it: each press is one step
  function sliderIndex(id) { for (var i = 0; i < sm.SLIDERS.length; i++) if (sm.SLIDERS[i].id === id) return i; return -1; }
  // The sound with one of Shape it's sliders moved `by` places, or null at
  // the end of the slider.
  function slide(sound, id, by) {
    var top = sm.SLIDERS[sliderIndex(id)].values.length - 1;
    var now = sm.shapeOf(sound)[id];
    var to = Math.max(0, Math.min(top, now + by));
    if (to === now) return null;
    var shape = {};
    shape[id] = to;
    var out = sm.shaped(sound, shape);
    return JSON.stringify(out) === JSON.stringify(sound) ? null : out;
  }
  // Frames of hiss added to a sound by each press of More breath: the
  // start of the note, then more of it, then every frame [A].
  var BREATH_STEP = 4;
  var BREATH_MAX = 16;
  function breath(sound) {
    var out = copy(sound);
    var both = function (s) {
      if (!s.noise) { s.noise = { period: 3, frames: [0, 1, 2, 3] }; return; }
      if (s.noise.all === true) return;
      var f = s.noise.frames.length >= BREATH_MAX ? null : s.noise.frames.length + BREATH_STEP;
      if (f === null) { delete s.noise.frames; s.noise.all = true; return; }
      s.noise.frames = [];
      for (var i = 0; i < f; i++) s.noise.frames.push(i);
    };
    both(out);
    if (out.lite) both(out.lite);
    return JSON.stringify(out) === JSON.stringify(sound) ? null : out;
  }
  // The first press makes a buzz come in after a short tone; each next one
  // brings it in sooner, then makes it brighter [A: the frame, the shape].
  var BUZZ_FROM = 6;
  var BUZZ_SOONER = 2;
  function buzz(sound) {
    var out = copy(sound);
    if (!out.buzz) {
      var lite = copy(sound);
      delete lite.buzz;
      delete lite.lite;
      out.lite = lite;
      out.volume = 'F';
      out.buzz = { shape: 14, from: BUZZ_FROM };
      return out;
    }
    var from = out.buzz.from || 0;
    if (from > 0) { out.buzz.from = Math.max(0, from - BUZZ_SOONER); return out; }
    if (out.buzz.until !== undefined) { delete out.buzz.until; return out; }
    return slide(sound, 'brightness', 1);
  }

  // The sound after one press of a word, or null when there is no step
  // left. The sound given is not changed.
  function describe(sound, word) {
    var tries = {
      brighter: function () { return slide(sound, 'brightness', 1); },
      softer: function () { return slide(sound, 'hold', -1) || slide(sound, 'punch', -1); },
      shorter: function () { return slide(sound, 'tail', -1) || slide(sound, 'fade', 1); },
      longer: function () { return slide(sound, 'tail', 1) || slide(sound, 'fade', -1); },
      breath: function () { return breath(sound); },
      buzz: function () { return buzz(sound); },
      wobblier: function () { return slide(sound, 'wobble', 1); }
    };
    if (!tries[word]) throw new Error('there is no such word: ' + word);
    return tries[word]();
  }

  // ---- Blend two: the loudness and the pitch mixed frame by frame
  var FRAMES = 24;   // the table a blend is written as [A: longer than any library sound's table]
  function levelsOf(volume) {
    var plain = volume.replace('|', '').split('').map(function (c) { return parseInt(c, 16); });
    return { levels: plain, loop: volume.indexOf('|') };
  }
  function volumeAt(volume, n) {
    var v = levelsOf(volume);
    var out = [];
    for (var a = 0; a < n; a++) {
      if (a < v.levels.length) out.push(v.levels[a]);
      else if (v.loop < 0) out.push(v.levels[v.levels.length - 1]);
      else out.push(v.levels[v.loop + (a - v.loop) % (v.levels.length - v.loop)]);
    }
    return out;
  }
  function volumeText(levels) {
    var l = levels.slice();
    while (l.length > 1 && l[l.length - 1] === l[l.length - 2]) l.pop();
    var text = l.map(function (n) { return HEX.charAt(n); });
    var last = text[text.length - 1];
    if (text.length > 1) text.pop();
    return text.join('') + '|' + last;
  }
  function mixVolume(av, bv, w) {
    var a = volumeAt(av, FRAMES), b = volumeAt(bv, FRAMES);
    return volumeText(a.map(function (x, i) { return Math.round(x * (1 - w) + b[i] * w); }));
  }
  function pitchAt(p, n) {
    var out = [];
    for (var i = 0; i < n; i++) out.push(p ? p[Math.min(i, p.length - 1)] : 0);
    return out;
  }
  function mixPitch(ap, bp, w) {
    if (!ap && !bp) return null;
    var a = pitchAt(ap, FRAMES), b = pitchAt(bp, FRAMES);
    var l = a.map(function (x, i) { return Math.round(x * (1 - w) + b[i] * w); });
    while (l.length > 1 && l[l.length - 1] === l[l.length - 2]) l.pop();
    return l.length === 1 && l[0] === 0 ? null : l;
  }

  // Percent: how much of the second sound. 0 gives the first as it is and
  // 100 the second. The sound with the larger share gives everything that
  // cannot be mixed (the buzz, the hiss, the chord pattern); the loudness,
  // the pitch, the tail and the waver are mixed. -> a new sound.
  function blend(a, b, percent) {
    if (percent <= 0) return copy(a);
    if (percent >= 100) return copy(b);
    var w = percent / 100;
    var win = percent >= 50 ? b : a;
    var out = copy(win);
    out.volume = mixVolume(a.volume, b.volume, w);
    var pitch = mixPitch(a.pitch, b.pitch, w);
    if (pitch) out.pitch = pitch; else delete out.pitch;
    var fade = Math.round((a.fade || 0) * (1 - w) + (b.fade || 0) * w);
    if (fade) out.fade = fade; else delete out.fade;
    if (a.vibrato && b.vibrato && out.vibrato) {
      out.vibrato.cents = Math.round(a.vibrato.cents * (1 - w) + b.vibrato.cents * w);
      out.vibrato.hz = Math.round((a.vibrato.hz * (1 - w) + b.vibrato.hz * w) * 10) / 10;
    }
    if (out.lite) {
      var la = a.lite || a, lb = b.lite || b;
      out.lite.volume = mixVolume(la.volume, lb.volume, w);
      var lf = Math.round((la.fade || 0) * (1 - w) + (lb.fade || 0) * w);
      if (lf) out.lite.fade = lf; else delete out.lite.fade;
    }
    return out;
  }
  // The two numbers the slider shows: the first sound's share, then the
  // second's.
  function blendWords(percent) { return [100 - percent, percent]; }

  // ---- My sounds: a list kept in the browser, shown as one more family
  // name: (n) -> the sound's name, from the wording.
  function keep(list, sound, name) {
    var highest = 0;
    list.forEach(function (e) {
      var m = /^mine-(\d+)$/.exec(e.id);
      if (m) highest = Math.max(highest, Number(m[1]));
    });
    var n = Math.max(highest, list.length) + 1;
    return list.concat([{ id: 'mine-' + n, name: name(n), sound: copy(sound) }]);
  }
  // What was read back from storage: only the entries that are sounds.
  function cleaned(stored) {
    if (!Array.isArray(stored)) return [];
    return stored.filter(function (e) {
      return e && typeof e === 'object' && typeof e.id === 'string' && /^mine-\d+$/.test(e.id) &&
        typeof e.name === 'string' && e.name && core.soundErrors(e.sound).length === 0;
    }).map(function (e) { return { id: e.id, name: e.name, sound: copy(e.sound) }; });
  }

  // The entry a made sound is used as: the library's own shape of entry,
  // with an id that no library sound has.
  function entry(sound, name, id) { return { id: id || 'made', name: name, sound: copy(sound) }; }

  // ---- Thicken when there is room, as the song keeps it: a mark on the
  // part's chosen sound (SND-019). The planner reads it where the room map
  // shows a free voice.
  function thickenOf(song, part) {
    var v = core.partSoundsOf(song)[part];
    return !!(v && typeof v === 'object' && v.thicken === true);
  }
  function setThicken(song, part, on) {
    // The part's sound in the sounds list (or kept by a song built by hand).
    var v = core.partSoundEntry(song, part) || (song.partSounds && song.partSounds[part]);
    if (!v || typeof v !== 'object') return false;
    if (thickenOf(song, part) === !!on) return false;
    if (on) v.thicken = true; else delete v.thicken;
    return true;
  }

  ui.makeModel = {
    scratch: scratch,
    STARTS: STARTS,
    start: start,
    WORDS: WORDS,
    describe: describe,
    blend: blend,
    blendWords: blendWords,
    keep: keep,
    cleaned: cleaned,
    entry: entry,
    thickenOf: thickenOf,
    setThicken: setThicken
  };
})();
