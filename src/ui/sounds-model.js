// SPDX-License-Identifier: GPL-3.0-or-later
// The Sounds stage's workings (Simple slice 5, board desktop-20;
// docs/design/simple-mode.md 2.2; help text N.1 and N.4): a sound used for
// a part and kept in the song whole (docs/02-architecture.md, "A part's
// sound"), the badges, Shape it's six sliders read from a sound and written
// back into it, Make it a chord, the picture of a sound, Find a sound, what
// is heard on hover, and how long a part plays its Lite version because
// another part has the chip's one buzz.
//
// Pure: no page. Loaded on first use, with the Sounds stage.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  var core = App.core;

  var MELODIC = ['tune', 'chords', 'bass'];

  // The six sliders and the values each position stands for [A: the steps
  // are the design side's to set by ear and eye]:
  //   punch      frames the sound takes to reach full loudness (gentle to hard)
  //   fade       frames a step of the fall to Hold; 0 is none (none, slow, medium, fast)
  //   hold       the level held while the note is held
  //   tail       frames a step of the fade after the note ends; 0 cuts it
  //   brightness a buzz sound's shape, or a high start on a tone sound
  //   wobble     the waver's speed in a second; 0 is none
  var SLIDERS = Object.freeze([
    { id: 'punch', values: [6, 4, 2, 1, 0] },
    { id: 'fade', values: [0, 4, 2, 1] },
    { id: 'hold', values: [0, 4, 8, 11, 13, 15] },
    { id: 'tail', values: [0, 1, 2, 3, 4, 6] },
    { id: 'brightness', values: [0, 1, 2, 3] },
    { id: 'wobble', values: [0, 3, 4, 5, 6, 7, 8] }
  ]);
  var V = {};
  SLIDERS.forEach(function (s) { V[s.id] = s.values; });
  // Brightness on a buzz sound: the buzz's shape, softest first (the
  // triangles, then the saws; help text N.1 "Buzz").
  var BUZZ_BRIGHT = [10, 14, 8, 12];
  // Brightness on a tone sound: a high start, as the design makes a bright
  // pick ("+12 on frame 0", real-instruments.md 3).
  var TONE_BRIGHT = [null, [12, 0], [12, 12, 0], [24, 12, 0]];
  // A wobble on a sound that had none [A: as the design's sounds mostly have it].
  var WOBBLE_CENTS = 15;
  var WOBBLE_FROM = 8;
  // A buzz sound's tone before its buzz, when the sound had none [A].
  var ATTACK_PEAK = 13;
  var CHORDS = { major: [0, 4, 7], minor: [0, 3, 7], octave: [0, 12] };
  // A sound is heard for this many steps [A: two beats at four steps a beat].
  var HEAR_STEPS = 8;

  var copy = function (o) { return JSON.parse(JSON.stringify(o)); };
  var mod12 = function (n) { return ((n % 12) + 12) % 12; };
  function nearest(values, v, from) {
    var best = from || 0;
    for (var i = from || 0; i < values.length; i++) if (Math.abs(values[i] - v) < Math.abs(values[best] - v)) best = i;
    return best;
  }

  // ---- reading a sound
  function levelsOf(volume) {
    return { levels: volume.replace('|', '').split('').map(function (c) { return parseInt(c, 16); }), loop: volume.indexOf('|') };
  }
  // The loudness shape of a tone layer: how it rises, falls and holds.
  function envelopeOf(volume) {
    var v = levelsOf(volume);
    var l = v.levels;
    var peak = Math.max.apply(null, l);
    var attack = l.indexOf(peak);
    var hold = v.loop >= 0 ? l[v.loop] : l[l.length - 1];
    var frames = 0;
    for (var i = attack + 1; i < l.length && l[i] > hold; i++) frames++;
    var steps = peak - hold;
    return { peak: peak, attack: attack, hold: hold, rate: steps > 0 ? (frames + 1) / steps : 0 };
  }
  var toneLayer = function (s) { return s.buzz ? s.lite : s; };

  // The slider positions a sound has as it was made.
  function shapeOf(s) {
    var e = envelopeOf(toneLayer(s).volume);
    var bright;
    if (s.buzz) bright = Math.max(0, BUZZ_BRIGHT.indexOf(s.buzz.shape));
    else if (!s.pitch) bright = 0;
    else if (s.pitch[0] >= 24) bright = 3;
    else bright = s.pitch.length >= 3 ? 2 : 1;
    return {
      punch: nearest(V.punch, s.buzz ? s.buzz.from || 0 : e.attack),
      fade: e.rate === 0 ? 0 : nearest(V.fade, e.rate, 1),
      hold: nearest(V.hold, e.hold),
      tail: nearest(V.tail, s.fade || 0),
      brightness: bright,
      wobble: s.vibrato ? nearest(V.wobble, s.vibrato.hz, 1) : 0
    };
  }

  // ---- writing a sound
  var HEX = '0123456789ABCDEF';
  // A tone layer's loudness from Punch, Fade and Hold: a rise of `attack`
  // frames to the peak, a fall of `rate` frames a step to `hold`, which
  // loops. With no fall the sound rises straight to Hold; with no fall and
  // no Hold it would be silent, so it falls at the middle speed instead.
  function volumeFrom(attack, rate, hold, peak) {
    if (rate === 0 && hold === 0) rate = V.fade[2];
    var top = rate === 0 ? hold : Math.max(peak, hold);
    var out = '';
    for (var i = 0; i < attack; i++) out += HEX.charAt(Math.round(top * (i + 1) / (attack + 1)));
    out += HEX.charAt(top);
    for (var l = top - 1; l > hold; l--) for (var r = 0; r < rate; r++) out += HEX.charAt(l);
    return out + '|' + HEX.charAt(hold);
  }
  function ramp(frames, peak) {
    var out = '';
    for (var i = 0; i < frames; i++) out += HEX.charAt(Math.round(peak * (i + 1) / (frames + 1)));
    return out || 'F';
  }
  var has = function (o, k) { return !!o && Object.prototype.hasOwnProperty.call(o, k); };

  // The sound with Shape it's sliders moved (`shape`: only those moved) and
  // Make it a chord chosen (`chord`: 'off', 'major', 'minor', 'octave', or
  // undefined for the sound's own) at `speed` frames a note.
  function shaped(base, shape, chord, speed) {
    var out = copy(base);
    var sh = shape || {};
    var now = shapeOf(base);
    var both = function (fn) { fn(out); if (out.lite) fn(out.lite); };
    if (has(sh, 'punch') || has(sh, 'fade') || has(sh, 'hold')) {
      var pick = function (id) { return V[id][has(sh, id) ? sh[id] : now[id]]; };
      var attack = pick('punch');
      var layer = toneLayer(out);
      var e = envelopeOf(layer.volume);
      layer.volume = volumeFrom(attack, pick('fade'), pick('hold'), e.peak);
      // On a buzz sound Punch is how long its tone plays before the buzz
      // (not on one whose buzz comes first and stops, as the Buzz pluck bass).
      if (out.buzz && has(sh, 'punch') && out.buzz.until === undefined) {
        var before = levelsOf(base.volume).levels.slice(0, base.buzz.from || 0);
        out.volume = ramp(attack, before.length ? Math.max.apply(null, before) : ATTACK_PEAK);
        out.buzz.from = attack;
      }
    }
    if (has(sh, 'tail')) both(function (s) { s.fade = V.tail[sh.tail]; });
    if (has(sh, 'wobble')) {
      var hz = V.wobble[sh.wobble];
      var was = base.vibrato;
      both(function (s) {
        if (!hz) delete s.vibrato;
        else s.vibrato = { cents: was ? was.cents : WOBBLE_CENTS, hz: hz, from: was ? was.from : WOBBLE_FROM };
      });
    }
    if (has(sh, 'brightness')) {
      if (out.buzz) out.buzz.shape = BUZZ_BRIGHT[sh.brightness];
      else if (TONE_BRIGHT[sh.brightness]) out.pitch = TONE_BRIGHT[sh.brightness].slice();
      else delete out.pitch;
    }
    if (chord !== undefined) {
      both(function (s) {
        if (chord === 'off') delete s.arp;
        else s.arp = { steps: CHORDS[chord].slice(), speed: speed || 1 };
      });
    }
    // A sound played another way above a note (its `ranges`) is shaped the
    // same way there.
    if (base.ranges) {
      out.ranges = base.ranges.map(function (r) { return { from: r.from, sound: shaped(r.sound, shape, chord, speed) }; });
    }
    return out;
  }

  function chordOf(s) {
    if (!s.arp) return 'off';
    var steps = JSON.stringify(s.arp.steps);
    for (var k in CHORDS) if (JSON.stringify(CHORDS[k]) === steps) return k;
    return null;
  }

  // ---- the song
  function own(part) { return App.presets.partSounds[part]; }

  // Gives `part` the library sound `entry`, with Shape it's moved sliders,
  // Make it a chord and its speed (opts: { shape, chord, chordSpeed }).
  // The song keeps its own copy, the part's default included (a song holds
  // what it uses). Changes `song`. -> true if anything changed.
  function useSound(song, part, entry, opts) {
    if (MELODIC.indexOf(part) === -1) throw new Error('a sound is for the Tune, the Chords or the Bass');
    var o = opts || {};
    var shape = o.shape && Object.keys(o.shape).length ? o.shape : null;
    var chord = o.chord !== undefined && o.chord !== chordOf(entry.sound) ? o.chord : undefined;
    var speed = chord !== undefined && o.chordSpeed && o.chordSpeed !== 1 ? o.chordSpeed : undefined;
    // Stored as its written lane form at the song's chip clock (FMT-032).
    var value = { id: entry.id, name: entry.name, sound: core.soundForm.store(shaped(entry.sound, shape, chord, speed), song.target.clock) };
    if (shape) value.shape = copy(shape);
    if (chord !== undefined) value.chord = chord;
    if (speed) value.chordSpeed = speed;
    // Thicken when there is room (Make a sound) stays on the same sound as it is shaped.
    var had = song.partSounds && song.partSounds[part];
    if (had && typeof had === 'object' && had.id === entry.id && had.thicken === true) value.thicken = true;
    var before = JSON.stringify(song.partSounds || {});
    var sounds = {};
    Object.keys(song.partSounds || {}).forEach(function (k) { if (k !== part) sounds[k] = song.partSounds[k]; });
    sounds[part] = value;
    song.partSounds = sounds;
    return JSON.stringify(song.partSounds || {}) !== before;
  }

  // The Drums' kit: one choice (help text N.3, Change kit).
  function useKit(song, id) { ui.drumModel.useKit(song, id); }

  // What the part has now: { id, shape, chord, chordSpeed }.
  function choiceOf(song, part) {
    var chosen = song.partSounds && song.partSounds[part];
    var obj = chosen && typeof chosen === 'object' ? chosen : null;
    var sound = core.partSoundOf(song, part).sound;
    return {
      id: obj ? obj.id : own(part).id,
      shape: obj && obj.shape ? copy(obj.shape) : {},
      chord: obj && obj.chord ? obj.chord : chordOf(sound),
      chordSpeed: obj && obj.chordSpeed ? obj.chordSpeed : (sound.arp ? sound.arp.speed : 1)
    };
  }

  // ---- badges, the picture, Find a sound
  function uses(s) { return { buzz: !!s.buzz, hiss: !!s.noise }; }
  // One badge, as the board shows: "uses buzz", else "uses hiss".
  function badges(s) { var u = uses(s); return u.buzz ? ['buzz'] : u.hiss ? ['hiss'] : []; }

  // Seconds the tail lasts after a held note, to a tenth.
  function tailSeconds(s, rate) {
    if (!s.fade) return 0;
    var v = levelsOf(s.volume);
    var held = v.loop >= 0 ? v.levels[v.loop] : v.levels[v.levels.length - 1];
    return Math.round(held * s.fade / rate * 10) / 10;
  }

  // The picture of a sound (board desktop-20): twelve waves across the box,
  // drawn as the chip makes them (a square for a tone, a saw or a triangle
  // for the buzz), each as loud as the sound is at that moment of its first
  // 16 frames [A]. -> an SVG path.
  var WAVES = 12;
  var FRAMES = 16;
  function wavePath(s, w, h) {
    var v = levelsOf(s.volume);
    var levelAt = function (a) {
      if (a < v.levels.length) return v.levels[a];
      if (v.loop < 0) return v.levels[v.levels.length - 1];
      return v.levels[v.loop + (a - v.loop) % (v.levels.length - v.loop)];
    };
    var r = function (x) { return Math.round(x * 10) / 10; };
    var mid = h / 2;
    var pts = [];
    for (var k = 0; k < WAVES; k++) {
      var a = Math.floor(k * FRAMES / WAVES);
      var b = s.buzz;
      var buzzOn = b && a >= (b.from || 0) && (b.until === undefined || a < b.until);
      var level = buzzOn ? 15 : levelAt(a);
      if (s.gate && a % (s.gate.on + s.gate.off) >= s.gate.on) level = 0;
      var amp = (mid - 1) * level / 15;
      var x0 = k * w / WAVES;
      var cw = w / WAVES;
      var shape = buzzOn ? b.shape : 0;
      if (shape === 8) pts.push([x0, mid - amp], [x0 + cw, mid + amp]);
      else if (shape === 12 || shape === 13) pts.push([x0, mid + amp], [x0 + cw, mid - amp]);
      else if (shape === 10 || shape === 14) pts.push([x0, mid + amp], [x0 + cw / 2, mid - amp], [x0 + cw, mid + amp]);
      else pts.push([x0, mid - amp], [x0 + cw / 2, mid - amp], [x0 + cw / 2, mid + amp], [x0 + cw, mid + amp]);
    }
    return pts.map(function (p, i) { return (i ? 'L' : 'M') + r(p[0]) + ' ' + r(p[1]); }).join(' ');
  }

  // Every sound whose name holds the text, any case.
  function find(library, text) {
    var want = String(text || '').trim().toLowerCase();
    if (!want) return [];
    var out = [];
    library.families.forEach(function (f) {
      if (f.kits) return;
      f.sounds.forEach(function (id) { if (library.sounds[id].name.toLowerCase().indexOf(want) !== -1) out.push(id); });
    });
    return out;
  }

  // ---- what is heard
  // A sound on its part: the key's home note nearest the middle of its
  // range; on the Chords, the key's home chord where Fill for me writes it.
  function previewParts(song, part, entry) {
    var key = song.key || { fifths: 0, mode: 'major' };
    var home = core.homeOf(key);
    var out = {};
    if (part === 'chords') {
      var root = 55 + mod12(home - 7);
      out.chords = [root, root + (key.mode === 'minor' ? 3 : 4), root + 7].map(function (note) { return { row: 0, length: HEAR_STEPS, note: note }; });
      return out;
    }
    var mid = entry.range ? (entry.range[0] + entry.range[1]) / 2 : 60;
    var note = home + 12 * Math.round((mid - home) / 12);
    if (Math.abs(note - 12 - mid) <= Math.abs(note - mid)) note -= 12;
    out[part] = [{ row: 0, length: HEAR_STEPS, note: note }];
    return out;
  }
  // A kit heard: kick, hat, snare, hat.
  function previewKit() {
    return [{ row: 0, drum: 'kick' }, { row: 2, drum: 'hat' }, { row: 4, drum: 'snare' }, { row: 6, drum: 'hat' }];
  }

  // Frames, over the song's blocks, where `part` plays its Lite version.
  function liteFrames(song, part) {
    var total = 0;
    song.patterns.forEach(function (p, i) {
      if (!core.hasPartNotes(p)) return;
      var r = App.allocator.plan(core.blockPlan(song, i, core.songPace(song)));
      r.report.decisions.forEach(function (d) { if (d.what === 'lite' && d.part === part) total += d.frames[1] - d.frames[0] + 1; });
    });
    return total;
  }

  // The string ids of a family's and a group's name (help text BL for the
  // chip library's families and groups; the earlier families keep theirs).
  var CHIP_FAMILIES = ['lead', 'bass', 'pad', 'kick', 'snare', 'hat', 'effect'];
  var GROUP_IDS = { plain: 'plain', arp: 'arpeggio', buzz: 'buzz', toneHiss: 'tone-hiss', hiss: 'hiss' };
  function familyKey(id) { return CHIP_FAMILIES.indexOf(id) !== -1 ? 'library.family.' + id : 'sounds.family.' + id; }
  function groupKey(id) { return GROUP_IDS[id] ? 'library.group.' + GROUP_IDS[id] : 'sounds.group.' + id; }

  ui.soundsModel = {
    familyKey: familyKey,
    groupKey: groupKey,
    SLIDERS: SLIDERS,
    HEAR_STEPS: HEAR_STEPS,
    shapeOf: shapeOf,
    shaped: shaped,
    chordOf: chordOf,
    useSound: useSound,
    useKit: useKit,
    choiceOf: choiceOf,
    uses: uses,
    badges: badges,
    tailSeconds: tailSeconds,
    wavePath: wavePath,
    find: find,
    previewParts: previewParts,
    previewKit: previewKit,
    liteFrames: liteFrames
  };
})();
