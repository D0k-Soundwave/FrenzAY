// SPDX-License-Identifier: GPL-3.0-or-later
// The whole-song planner (VCH-001..003, VCH-007, VCH-010; roadmap M4.23).
// It fits four parts (Tune, Chords, Bass, Drums), and an optional fifth, the
// Echo, onto one chip's three channels by the ways, order and rules of
// docs/design/planner-rules.md sections 1 to 4, and lists every decision it
// makes. The method is ADR-0014: the four parts are laid down for the whole
// song first, by fixed rules; then each Echo note is given the placement
// that loses least of it, against the room the whole song leaves.
//
// Pure: no page, no sound output. Loaded on first use (the allocator group).
//
//   App.allocator.plan(input) -> { frames, lanes, voices, report, ends, extras, sources }
//   App.allocator.share()       -> work kept between plans of one block (input.share)
//   App.allocator.waysFor(song) -> { id: true or false } for every way
//   App.allocator.WAYS          -> the ways, in order (App.core.PLANNER_WAYS)
//
// The part order (four-parts.md 4): the first three parts own a channel
// each; the fourth takes turns on the third's channel and gives way to it.
// The default order, Tune, Bass, Drums, Chords, is section 1's layout.
// Each way is switched per part (input.partWays) over the song's own
// switch. Mute and solo per part (input.listen) act through the plan: the
// others play as they would with the part, unless its room is given away.
//
// The input, the output and the report are set out in docs/02-architecture.md
// ("src/allocator/planner.js").
'use strict';
(function () {
  var App = window.App = window.App || {};
  var allocator = App.allocator = App.allocator || {};
  var core = App.core;

  // The channel each part owns (section 1): A the Tune, B the Chords (the
  // Drums take turns with it), C the Bass.
  var A = 0;
  var B = 1;
  var C = 2;

  // Frames a drum always keeps on the Chords channel before the chord takes
  // the channel back [M: D0k's marks on pieces 12, 02b and 10c, section 2].
  var ATTACK = 2;
  // A channel whose part is below this loudness is a faded tail, free for the
  // Echo [M: the threshold of piece 11, section 2].
  var TAIL = 5;
  // Frames an Echo note may start late to find room [M: pieces 05b and 15, section 2].
  var LATE = 6;
  // How far 08c's sweep takes the buzz period, when switched on [M: piece 08c, 12%].
  var SWEEP = 0.12;
  // The buzz shape: a saw (pieces 04a and 08).
  var SAW = 8;

  // Who has the one noise generator when two want different periods
  // (section 2): the Snare, then a hi-hat, then a Kick's click, then a
  // sound's own pick (the Bass) or breath (the Tune, the Echo). A tie goes
  // to the channel first in A, B, C order, as in the listening pieces.
  var NOISE_RANK = { snare: 5, hat: 4, cymbal: 4, kick: 3, tom: 3, bass: 2, tune: 1, echo: 1, chords: 0 };
  // Which of two drums hit on the same frame keeps the channel: the Snare or
  // the Kick, not a hi-hat (the listening pieces' rule).
  var TURN_RANK = { snare: 2, kick: 1, tom: 1, hat: 0, cymbal: 0 };
  // Drums with no tone of their own: the ones hiss on top (10) moves onto
  // the Bass, and the ones drums on the Bass (10b) leave on the Chords.
  var HISS_ROLES = { hat: true, cymbal: true };
  // Who keeps the one buzz when two parts want it (section 2, 24 November 2026).
  // (The Echo's rank is never used since 10 December 2026: a buzz sound's
  // Echo plays its Lite version, echoAsk below.)
  var BUZZ_RANK = { bass: 4, chords: 3, tune: 2, echo: 1 };
  // Under another part order, the earlier part keeps the one buzz and the
  // one noise generator (four-parts.md 4, ruled 1 December 2026); the two
  // ranks above stay the default order's, so it plays as before. A part's
  // claim is ORDER_STEP for each place it stands before the last; within
  // the Drums, NOISE_RANK still puts the Snare before a hi-hat. The Echo is
  // never in the order: it claims only the noise no part of the four wants
  // (and never the buzz, above).
  var ORDER_STEP = 10;

  // A note's own movement (Simple's Selected note panel, help text D.2).
  // Vibrato: a wider wobble than a sound's own, from early in the note
  // (30 cents, 5.5 Hz, from frame 4: set by ear, batch 07).
  var MOVE_VIBRATO = { cents: 30, hz: 5.5, from: 4 };
  // Slide in: the note starts this far below its pitch and rises to it over
  // these frames (200 cents over 6 frames: set by ear, batch 07).
  var SLIDE_CENTS = 200;
  var SLIDE_FRAMES = 6;
  // Thicken when there is room (SND-019): how far above the part its second
  // layer plays, where the sound gives no figure of its own [A: the smaller
  // of the design's two, presets/synthwave-darkwave.md: Neon pad +6 cents,
  // Chorus pad +10; to be set by ear].
  var THICKEN_CENTS = 6;
  // ... and how many volume steps quieter than the part it plays [A: one
  // step, songs.md 18; to be set by ear]. A part at level 1 gets no layer.
  var THICKEN_QUIETER = 1;

  function fail(what) { throw new RangeError('plan: ' + what); }
  var isInt = App.core.small.isInt;
  var has = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
  // The machines a plan can be made for: the rows of the machine table
  // with a chip clock (ENG-016).
  var plannable = function () { return core.machines.all().filter(function (r) { return r.chipClock > 0; }).map(function (r) { return r.id; }).join(', '); };

  // ---- the switches -----------------------------------------------------------

  function waysOf(given) {
    var out = {};
    core.PLANNER_WAYS.forEach(function (w) { out[w.id] = w.on; });
    if (given === undefined || given === null) return out;
    if (typeof given !== 'object' || Array.isArray(given)) fail('ways must be an object');
    Object.keys(given).forEach(function (id) {
      if (!has(out, id)) fail('there is no way ' + id);
      if (typeof given[id] !== 'boolean') fail('way ' + id + ' must be true or false');
      out[id] = given[id];
    });
    return out;
  }

  // A song's switches: those it changes (song.planner.ways), the defaults for the rest.
  function waysFor(song) {
    return waysOf(song && song.planner ? song.planner.ways : undefined);
  }

  // The parts a way's switch may be kept for, and mute and solo may name.
  var WAY_PARTS = ['tune', 'bass', 'drums', 'chords', 'echo'];
  // Each part's switches for the ways that act on it: its own where it has
  // one (input.partWays), else the song's (`ways`, already merged).
  function partWaysOf(ways, given) {
    var err = given === undefined || given === null ? null : core.plannerPartWaysError(given);
    if (err) fail('partWays' + err.at + ' ' + err.why);
    var out = {};
    WAY_PARTS.forEach(function (part) {
      var own = given && given[part] ? given[part] : {};
      out[part] = {};
      core.PLANNER_WAYS.forEach(function (w) {
        if (w.parts.indexOf(part) !== -1) out[part][w.id] = has(own, w.id) ? own[w.id] : ways[w.id];
      });
    });
    return out;
  }

  var sameOrder = function (x, y) { return x.length === y.length && x.every(function (p, i) { return p === y[i]; }); };

  // The claims on the one buzz and the one noise under a part order other
  // than the default: { buzz(ask), noise(ask) }, the higher keeping it.
  function orderClaims(order) {
    var at = function (part) {
      var i = order.indexOf(part);
      return i < 0 ? 0 : (order.length - i) * ORDER_STEP;
    };
    // The part an ask claims the noise for: a drum hit's (hiss on top
    // included), else its own.
    var noisePart = function (a) { return a.hit !== undefined ? 'drums' : a.role; };
    return {
      buzz: function (a) { return at(a.role); },
      noise: function (a) {
        var p = noisePart(a);
        return at(p) + (p === 'drums' ? a.pri : 0);
      }
    };
  }

  // The part order: given, or the default (core.PART_ORDER).
  function orderOf(given) {
    if (given === undefined || given === null) return core.PART_ORDER.slice();
    var err = core.plannerOrderError(given);
    if (err) fail('order ' + err);
    return given.slice();
  }

  // Mute and solo per part: { mute, solo, giveRoom } -> { silenced: { part:
  // true }, giveRoom } or null. With a solo, every part not soloed is
  // silenced; a muted part is silenced as well.
  function listenOf(l) {
    if (l === undefined || l === null) return null;
    if (typeof l !== 'object' || Array.isArray(l)) fail('listen must be an object');
    var names = function (k) {
      var v = l[k] === undefined ? [] : l[k];
      if (!Array.isArray(v) || !v.every(function (p) { return WAY_PARTS.indexOf(p) !== -1; })) fail('listen.' + k + ' must list parts');
      return v;
    };
    var mute = names('mute');
    var solo = names('solo');
    if (l.giveRoom !== undefined && typeof l.giveRoom !== 'boolean') fail('listen.giveRoom must be true or false');
    var silenced = {};
    WAY_PARTS.forEach(function (p) { if ((solo.length && solo.indexOf(p) === -1) || mute.indexOf(p) !== -1) silenced[p] = true; });
    if (!Object.keys(silenced).length) return null;
    return { silenced: silenced, giveRoom: l.giveRoom === true };
  }

  // ---- sounds -----------------------------------------------------------------

  // A sound as docs/design/presets/real-instruments.md writes it: volume
  // levels in hex with '|' before the part that loops, a fade (frames a
  // step after the note ends; 0 stops at once), an optional vibrato and an
  // optional noise on some frames of each note.
  function sound(s, what) {
    if (!s || typeof s !== 'object' || typeof s.volume !== 'string') fail(what + ' needs a sound with a volume');
    var digits = s.volume.replace('|', '');
    if (!/^[0-9A-Fa-f]+$/.test(digits)) fail(what + ': the volume must be hex digits, with at most one |');
    if (s.fade !== undefined && !isInt(s.fade, 0, 255)) fail(what + ': the fade must be 0 or more frames');
    // From Simple slice 5 a sound may also have pitch steps on its first
    // frames, a slide in, a glide from the last note, a chord pattern,
    // gating, a fixed pitch, the tone off (hiss alone), and the buzz with its tone-only Lite version
    // (docs/02-architecture.md, "A part's sound"). core.soundErrors checks it.
    var errors = core.soundErrors(s);
    if (errors.length) fail(what + ': ' + errors[0]);
    return compiled(s);
  }
  // A move of its own on a note or a sound (core.ownMoveErrors): checked.
  function moveOf(m, what) {
    var errors = core.ownMoveErrors(m);
    if (errors.length) fail(what + ': the move' + errors[0].at + ' ' + errors[0].why);
    return m;
  }
  function compiled(s) {
    var b = s.buzz;
    return {
      move: s.move || null,
      levels: s.volume.replace('|', '').split('').map(function (c) { return parseInt(c, 16); }),
      loop: s.volume.indexOf('|'),
      fade: s.fade || 0,
      vibrato: s.vibrato || null,
      noise: s.noise || null,
      toneOff: s.toneOff || null,
      levelOnly: s.levelOnly || null,
      pitch: s.pitch || null,
      slide: s.slide || null,
      toneSlide: s.toneSlide || null,
      // A volume slide and accumulating pitch a frame (SND-028), with their
      // running totals by age, worked out as far as asked (runningAt).
      volumeSlide: s.volumeSlide || null,
      toneOffsets: s.toneOffsets || null,
      noiseBuzzOffsets: s.noiseBuzzOffsets || null,
      running: null,
      glide: s.glide || 0,
      arp: s.arp || null,
      gate: s.gate || null,
      hz: s.hz || 0,
      buzz: b ? {
        shape: b.shape, tone: !!b.tone, ratio: b.ratio || 1, detune: b.detune || 0, toneDetune: b.toneDetune || 0,
        from: b.from || 0, until: b.until === undefined ? null : b.until, seconds: b.seconds || 0, sweep: b.sweep || 0,
        drift: b.drift || null, restartEvery: !!b.restartEvery, atNote: !!b.atNote, endLow: !!b.endLow,
        gate: b.gate || 0, gateSweep: b.gateSweep === undefined ? core.GATE_SWEEP_HZ : b.gateSweep,
        // One-shot-buzz spec 2.5, 4.3, 5.2 and 6.2: the "struck again"
        // switch (absent: on for a code 13 sound, as it always played),
        // the free ratio, the restarts and the tone off under the buzz.
        strikeAgain: b.strikeAgain === undefined ? b.shape === 13 : b.strikeAgain,
        free: !!b.free, restarts: b.restarts || null, toneOff: b.toneOff || null
      } : null,
      lite: s.lite ? compiled(s.lite) : null,
      // The Lite version stands in for a buzz out of tune only where it is
      // heard on every frame the buzz plays (core.liteCoversBuzz).
      liteCovers: core.liteCoversBuzz(s),
      ranges: s.ranges ? s.ranges.map(function (r) { return { from: r.from, sound: compiled(r.sound) }; }) : null
    };
  }
  // The way of a sound a note plays: the last range whose note is reached,
  // else the sound itself.
  function wayOf(s, note) {
    if (!s.ranges) return s;
    var w = s;
    s.ranges.forEach(function (r) { if (note >= r.from) w = r.sound; });
    return w;
  }

  // The level of a sound at a frame of its note: age from note-on, held for
  // `held` frames (1 or more). A loop repeats; with none, the last level
  // holds. After the note ends the level falls one step every `fade`
  // frames, starting at once; with no fade it stops.
  // `from` (SND-028, a note's soundFrom): the frame of the volume line the
  // note starts on; the running totals still start at the note.
  function levelAt(s, age, held, from) {
    var k = from || 0;
    var at = function (a) {
      var level = s.levels[frameOf(s, a + k)];
      // The volume slide (SND-028): the frame's level plus the running
      // offset, held to 0 to 15, before the channel volume scales it.
      if (s.volumeSlide) level = Math.max(0, Math.min(15, level + runningAt(s, a, k).volume));
      return level;
    };
    if (age < held) return at(age);
    if (!s.fade) return 0;
    return Math.max(0, at(held - 1) - (Math.floor((age - held) / s.fade) + 1));
  }
  // The frame of a sound's volume line played at age a: a loop repeats;
  // with none, the last frame holds.
  function frameOf(s, a) {
    if (a < s.levels.length) return a;
    if (s.loop < 0) return s.levels.length - 1;
    return s.loop + (a - s.loop) % (s.levels.length - s.loop);
  }
  // The running totals at age a of a note (SND-028): allocator.scenePlan.
  function runningAt(s, a, from) { return allocator.scenePlan.runningAt(s, a, from, frameOf, noiseOf); }
  // A note's on/off (SND-028; pt3-spec 6 and 7): the frames it sounds
  // from its start, `on` then silent `off` in turn. -> the number of
  // frames it has sounded before age a (its sound moves on only then).
  function soundedBefore(o, a) {
    var cycle = o.on + o.off;
    return Math.floor(a / cycle) * o.on + Math.min(a % cycle, o.on);
  }
  var silentAt = function (o, a) { return !!o && a % (o.on + o.off) >= o.on; };
  // A part's loudness (0 to 15) times a sound's level, as the sequencer does.
  var scaled = function (loud, level) { return Math.round(loud * level / 15); };

  // ---- the input --------------------------------------------------------------

  function notesOf(list, what, length) {
    if (!Array.isArray(list)) fail(what + ' must be a list');
    var out = list.map(function (n, i) {
      if (!n || !isInt(n.on, 0, 1e9) || !isInt(n.off, 1, 1e9) || n.off <= n.on) fail(what + '[' + i + '] must have whole frames on < off');
      if (n.loudness !== undefined && !isInt(n.loudness, 0, 15)) fail(what + '[' + i + '].loudness must be 0 to 15');
      if (n.moves !== undefined && (!n.moves || typeof n.moves !== 'object')) fail(what + '[' + i + '].moves must be an object');
      if (n.move !== undefined) moveOf(n.move, what + '[' + i + ']');
      if (n.toneSlide !== undefined) {
        var te = core.toneSlideErrors(n.toneSlide);
        if (te.length) fail(what + '[' + i + '].toneSlide ' + te[0]);
      }
      if (n.portamento !== undefined) {
        var pe = core.portamentoErrors(n.portamento);
        if (pe.length) fail(what + '[' + i + '].portamento ' + pe[0]);
        if (n.toneSlide !== undefined) fail(what + '[' + i + '].portamento may not be held with a tone slide: one effect a note');
        if (n.notes !== undefined) fail(what + '[' + i + '].portamento is for one note: a chord has no one note to glide to');
      }
      // Job 3's fields (SND-028), and one effect a note.
      var se = core.NOTE_EFFECTS.some(function (k) { return n[k] !== undefined; }) || n.baseNoise !== undefined ? core.sceneNoteErrors(n) : [];
      if (se.length) fail(what + '[' + i + '].' + se[0].field + ' ' + se[0].why);
      return { index: i, on: n.on, off: n.off, note: n.note, notes: n.notes, loudness: n.loudness, moves: n.moves || null, move: n.move || null,
        toneSlide: n.toneSlide || null, portamento: n.portamento || null,
        baseNoise: n.baseNoise === undefined ? null : n.baseNoise, buzzSlide: n.buzzSlide || null, onOff: n.onOff || null,
        soundFrom: n.soundFrom || 0, patternFrom: n.patternFrom || 0,
        // A note holding cells (UIX-026): its frames as the cells play them.
        played: n.played === undefined ? null : playedOf(n.played, Math.max(0, length - n.on), what + '[' + i + ']'),
        // A note's own sound (EDT-027): played in place of its part's sound.
        sound: n.sound === undefined || n.sound === null ? null : sound(n.sound, what + '[' + i + '].sound') };
    });
    out.sort(function (x, y) { return x.on - y.on; });
    return { list: out, at: currentAt(out, length) };
  }

  // A note's frames as cells play them (core.cellColumn): one entry a frame
  // from its first, at most to the block's end (a note playing its own sound
  // under its cells plays that sound's fade after its length, until the
  // part's next note):
  // [tone period, volume register, mixer bits, noise, buzz period, shape
  // written, shape in force].
  function playedOf(x, most, what) {
    if (!Array.isArray(x) || x.length > most || !x.every(function (e) {
      return Array.isArray(e) && e.length === 7 && isInt(e[0], 0, 4095) && isInt(e[1], 0, 31) && isInt(e[2], 0, 3) &&
        isInt(e[3], 0, 31) && isInt(e[4], 0, 65535) && isInt(e[5], 0, 255) && isInt(e[6], 0, 255);
    })) fail(what + '.played must be its frames as cells play them');
    return x;
  }
  // The ask of a note holding cells at frame f (UIX-026): the registers the
  // cells give, played as they are; silent (null) where its volume is 0 and
  // no buzz sounds. Its tone period is written even with the tone off, and
  // its volume register as the cells give it.
  function cellAsk(n, f) {
    var x = n.played[f - n.on];
    if (!x || (x[1] & 0x1f) === 0) return null;
    var ask = { tone: x[2] & 1 ? null : x[0], period: x[0], noise: x[2] & 2 ? null : x[3], level: x[1] & 15, vol: x[1], env: null };
    if (x[1] & 0x10) ask.env = { period: x[4], shape: x[6], restart: x[5] !== 0xFF, writes: x[5] };
    if (ask.tone === null && ask.noise === null && !ask.env) ask.levelOnly = true;
    return ask;
  }

  // For each frame, which entry of a list sorted by start is the newest
  // started (-1: none yet). Later entries with the same start win.
  function currentAt(list, length) {
    var at = new Int32Array(length);
    var j = -1;
    for (var f = 0; f < length; f++) {
      while (j + 1 < list.length && list[j + 1].on <= f) j++;
      at[f] = j;
    }
    return at;
  }

  function melodicPart(p, role, length) {
    if (!p) return null;
    var n = notesOf(p.notes, role + '.notes', length);
    n.list.forEach(function (x) { if (!isInt(x.note, 0, 127)) fail(role + '.notes[' + x.index + '].note must be a MIDI note'); });
    return { role: role, sound: sound(p.sound, role), loudness: loudnessOf(p, role), thicken: thickenOf(p, role), notes: n.list, at: n.at, before: beforeOf(p.before, role) };
  }
  // The part's last note in the blocks before (SND-028, ruled 9 December 2026:
  // the song plays on), for a glide on the block's first note: { note, on
  // (its first frame counted from this block's start, 0 or less),
  // toneSlide (the slide it plays, or null), porta (its own glide as
  // portaState gives it, or null) }; the plan's `ends` gives it for the
  // next block. -> the same, or null
  function beforeOf(b, role) {
    if (b === undefined || b === null) return null;
    if (typeof b !== 'object' || !isInt(b.note, 0, 127) || !isInt(b.on, -1e9, 0)) fail(role + '.before must have a note and its first frame, 0 or before');
    if (b.toneSlide && core.toneSlideErrors(b.toneSlide).length) fail(role + '.before.toneSlide ' + core.toneSlideErrors(b.toneSlide)[0]);
    var x = b.porta;
    if (x && !(isInt(x.origin, 0, 127) && isInt(x.target, 0, 127) && isInt(x.amount0, -1e6, 1e6) && isInt(x.step, -32767, 32767) && isInt(x.delay, 1, 255) && isInt(x.arrive, 1, 1e9))) fail(role + '.before.porta must be a glide as the plan ends it');
    return { note: b.note, on: b.on, toneSlide: b.toneSlide || null, porta: x || null };
  }

  // Thicken (SND-019): true (the default cents), { cents: 1 to 50 }, or off.
  function thickenOf(p, role) {
    var t = p.thicken;
    if (t === undefined || t === false) return null;
    if (t === true) return { cents: THICKEN_CENTS };
    if (t && typeof t === 'object' && !Array.isArray(t) && isInt(t.cents, 1, 50)) return { cents: t.cents };
    return fail(role + '.thicken must be true, false or { cents: 1 to 50 }');
  }

  function loudnessOf(p, role) {
    var l = p.loudness === undefined ? 15 : p.loudness;
    if (!isInt(l, 0, 15)) fail(role + '.loudness must be 0 to 15');
    return l;
  }

  function chordPart(p, length) {
    if (!p) return null;
    var n = notesOf(p.chords, 'chords.chords', length);
    n.list.forEach(function (x) {
      if (!Array.isArray(x.notes) || !x.notes.length || !x.notes.every(function (m) { return isInt(m, 0, 127); })) {
        fail('chords.chords[' + x.index + '].notes must be MIDI notes');
      }
    });
    var s = sound(p.sound, 'chords');
    // The chord pattern's speed: given, or the sound's own (a sound choice,
    // planner-rules.md 2), or a note a frame.
    var speed = p.speed === undefined ? (s.arp ? s.arp.speed : 1) : p.speed;
    if (!isInt(speed, 1, 255)) fail('chords.speed must be 1 or more frames a note');
    // A chord of four notes struck again (a pulse) carries its note cycle on
    // from where the strike before left it, so every note is heard in turn
    // even where a strike is too short for all four (D0k's ruling of
    // 7 December 2026); a run is the strikes of the same four notes one after
    // another. Any other chord starts from its first note at every strike, as
    // before. `cycle` is the number of the chord's notes its strike starts on.
    var carry = 0;
    n.list.forEach(function (x, i) {
      var prev = i > 0 ? n.list[i - 1] : null;
      x.cycle = x.notes.length === 4 && prev && prev.notes.join(' ') === x.notes.join(' ') ? carry : 0;
      var next = n.list[i + 1];
      var end = next ? Math.min(x.off, next.on) : x.off;
      carry = x.cycle + Math.ceil(Math.max(0, end - x.on) / speed);
    });
    return { role: 'chords', sound: s, loudness: loudnessOf(p, 'chords'), thicken: thickenOf(p, 'chords'), speed: speed, chords: n.list, at: n.at };
  }

  function drumPart(p, ctx) {
    if (!p) return null;
    if (!p.kit || typeof p.kit !== 'object') fail('drums.kit must name each drum');
    var kit = {};
    Object.keys(p.kit).forEach(function (name) {
      var d = p.kit[name];
      if (!d || !Array.isArray(d.frames) || !d.frames.length) fail('drums.kit.' + name + ' needs frames');
      kit[name] = {
        role: typeof d.role === 'string' ? d.role : name,
        frames: d.frames.map(function (x, age) {
          if (!x || !isInt(x.level, 0, 15)) fail('drums.kit.' + name + '.frames[' + age + '].level must be 0 to 15');
          return {
            level: x.level,
            tone: x.hz === null || x.hz === undefined ? null : core.periodForFrequency(x.hz, ctx.clock),
            noise: x.noise === null || x.noise === undefined ? null : x.noise
          };
        })
      };
    });
    if (!Array.isArray(p.hits)) fail('drums.hits must be a list');
    var hits = p.hits.map(function (h, i) {
      if (!h || !has(kit, h.drum)) fail('drums.hits[' + i + '] names no drum of the kit');
      if (!isInt(h.on, 0, 1e9)) fail('drums.hits[' + i + '].on must be a whole frame');
      // A hit's own loudness (the drum grid's levels), 0 to 15; none is 15.
      if (h.loudness !== undefined && !isInt(h.loudness, 0, 15)) fail('drums.hits[' + i + '].loudness must be 0 to 15');
      // A quick hit of a roll names the written hit it belongs to.
      if (h.rollOf !== undefined && !isInt(h.rollOf, 0, p.hits.length - 1)) fail('drums.hits[' + i + '].rollOf must name a hit');
      var x = { index: i, on: h.on, drum: h.drum, role: kit[h.drum].role, loudness: h.loudness === undefined ? 15 : h.loudness };
      if (h.rollOf !== undefined) x.rollOf = h.rollOf;
      // A hit holding cells (D0k, 16 December 2026): its frames as cells play them.
      if (h.played !== undefined && h.played !== null) x.played = playedOf(h.played, Math.max(0, ctx.length - h.on), 'drums.hits[' + i + ']');
      return x;
    });
    hits.sort(function (x, y) { return x.on - y.on || turnRank(x.role) - turnRank(y.role); });
    return { kit: kit, hits: hits, loudness: loudnessOf(p, 'drums') };
  }
  var turnRank = function (role) { return has(TURN_RANK, role) ? TURN_RANK[role] : 1; };
  var noiseRank = function (role) { return has(NOISE_RANK, role) ? NOISE_RANK[role] : 3; };

  // ---- asks: what one channel is asked to do in one frame ----------------------
  //   tone   period, or null for tone off
  //   noise  period, or null for none
  //   level  0 to 15
  //   env    null, or { period, shape, restart } (the buzz; level is then ignored)
  //   pri    the claim on the noise generator
  //   part   who is heard: 'tune', 'chords', 'bass', 'drums', 'echo', or two joined by '+'
  //   key    a melodic part's note, 'part:index' (the index in the input), for whole-note hiss

  function periodOf(ctx, midi, cents) {
    return core.periodForFrequency(core.noteToFrequency(midi + ((cents || 0) + ctx.detune) / 100), ctx.clock);
  }
  function vibratoCents(ctx, s, age) {
    if (!s.vibrato || age < s.vibrato.from) return 0;
    return s.vibrato.cents * Math.sin(2 * Math.PI * s.vibrato.hz * (age - s.vibrato.from) / ctx.rate);
  }
  // A note's pitch offset in cents at an age: its own vibrato if it has one,
  // else its sound's; and a slide in from below.
  function noteCents(ctx, s, n, age) {
    var m = n.moves;
    var cents = vibratoCents(ctx, m && m.vibrato ? { vibrato: MOVE_VIBRATO } : s, age);
    if (m && m.slideIn && age < SLIDE_FRAMES) cents -= SLIDE_CENTS * (SLIDE_FRAMES - age) / SLIDE_FRAMES;
    return cents;
  }
  // A note's level at an age: its own loudness if it has one, else its
  // part's, times the sound's level; with Fade out it falls in step with
  // the time left until the note ends, to silence at its end.
  // The sound is the part's own unless `s` is given; it is gated off on the
  // gate's silent frames.
  // `levels` (optional): the song's own volume table (input.levels), read
  // in place of the plain rule, as the sequencer reads it for an
  // instrument (core.channelLevel).
  function noteLevel(p, n, age, held, s, from, levels) {
    var snd = s || p.sound;
    var loud = n.loudness === undefined || n.loudness === null ? p.loudness : n.loudness;
    var level = levels ? levels[loud][levelAt(snd, age, held, from)] : scaled(loud, levelAt(snd, age, held, from));
    if (snd.gate && age % (snd.gate.on + snd.gate.off) >= snd.gate.on) level = 0;
    if (n.moves && n.moves.fadeOut) level = age < held ? Math.round(level * (held - age) / held) : 0;
    return level;
  }
  function noiseOf(s, age) {
    if (!s.noise) return null;
    return s.noise.all || s.noise.frames.indexOf(age) !== -1 ? s.noise.period : null;
  }

  // Pitch moves of a sound at an age: the chord pattern's step (for the
  // first `frames` only, if it says), the pitch steps (the last one held),
  // a slide in, and a glide from the note before.
  function arpStep(s, a) {
    var x = s.arp;
    if (!x || (x.frames !== undefined && a >= x.frames)) return 0;
    return x.steps[Math.floor(a / x.speed) % x.steps.length];
  }
  var pitchStep = function (s, a) { return s.pitch ? s.pitch[Math.min(a, s.pitch.length - 1)] : 0; };
  var slideCents = function (s, a) { return s.slide && a < s.slide.frames ? s.slide.cents * (s.slide.frames - a) / s.slide.frames : 0; };
  var glideCents = function (s, a, note, prev) {
    return s.glide && prev !== null && prev !== undefined && a < s.glide ? (prev - note) * 100 * (s.glide - a) / s.glide : 0;
  };

  // What a sound asks of a channel at `a` frames into note `n` (held for
  // `held` frames), playing pitch `note`: the tone, the noise, the level and
  // the buzz. With a buzz the ask also carries its Lite version (`lite`),
  // played instead when another part has the chip's one buzz. A chord part
  // (opts.chord) plays its chord's notes, not the sound's chord pattern.
  // -> an ask without pri, part and the rest, or null when silent.
  function soundAsk(ctx, p, s0, n, note, a, held, opts) {
    var s = wayOf(s0, note);
    var b = s.buzz;
    // A note whose buzz the whole-number period would put more than
    // core.BUZZ_TUNING_CENTS out of tune, or whose formant gate would sweep
    // too fast, plays the Lite version, the whole note; a sound whose Lite
    // version falls silent where the buzz plays (a drum taken from a song)
    // keeps its buzz instead, whatever its tuning.
    if (b && s.lite && s.liteCovers && !ctx.anyTuning && (buzzCentsOut(ctx, s, note) !== null || gateOf(ctx, s, note) === null)) {
      var stood = soundAsk(ctx, p, s.lite, n, note, a, held, opts);
      if (stood) stood.outOfTune = true;
      return stood;
    }
    // The frame of the sound's own line this age plays (SND-028: a note's
    // soundFrom starts it later, held to its last frame as PT3 holds it).
    var k0 = opts && opts.from ? Math.min(opts.from, s.levels.length - 1) : 0;
    var L = a + k0;
    var buzzOn = !!b && a < held && L >= b.from && (b.until === null || L < b.until);
    var level = buzzOn ? 15 : noteLevel(p, n, a, held, s, k0, ctx.levels);
    if (level <= 0) {
      // A sounding channel adds its buzz offset even at level 0 (pt3-spec 7
      // step 5; ruled 9 December 2026): given only to quietBuzzBy, so no
      // channel is taken by a note not heard.
      var q = quietAsks && s.noiseBuzzOffsets ? runningAt(s, a, k0) : null;
      return q && q.buzz ? { quiet: true, buzzBy: q.buzz } : null;
    }
    // A note gliding by its portamento (SND-028; opts.porta: the note the
    // channel still plays and the amount slid) is heard from that note; its
    // buzz keeps the written note, and its sound's glide in cents is not
    // played (one glide at a time).
    var porta = opts && opts.porta ? opts.porta : null;
    var semis = note + (opts && opts.chord ? 0 : arpStep(s, a + (opts && opts.pattern ? opts.pattern : 0))) + pitchStep(s, L);
    var cents = noteCents(ctx, s, n, a) + slideCents(s, a) + (n && n.portamento ? 0 : glideCents(s, a, note, opts && opts.prev));
    var tone = s.hz ? core.periodForFrequency(s.hz, ctx.clock) : periodOf(ctx, semis, cents);
    var heard = porta && porta.note !== note && !s.hz ? periodOf(ctx, semis - note + porta.note, cents) : tone;
    // Moves (EDT-021): the note's own on a target, else its sound's,
    // counted from the note's written first frame (a note started again
    // when it takes turns does not start its move again, as in the player);
    // added to the tone period (and the buzz period below) after everything
    // else, as the sequencer adds them.
    var mv = ownMoves(n, s, s0, p);
    var since = opts && opts.since !== undefined ? opts.since : a;
    if (mv.note) {
      tone = Math.max(1, Math.min(4095, tone + core.ownMoveStep(mv.note, since)));
      heard = Math.max(1, Math.min(4095, heard + core.ownMoveStep(mv.note, since)));
    }
    var off = framesOn(s.toneOff, L);
    var ask = { tone: off ? null : heard, noise: noiseOf(s, L), level: level, env: null };
    // Level only (one-shot-buzz spec 3.3): no tone and no hiss asked, the
    // level held; hiss listed for the frame wins (the frame is hiss alone),
    // and a buzz playing wins (below).
    if (!buzzOn && framesOn(s.levelOnly, L)) {
      ask.tone = null;
      if (ask.noise === null) ask.levelOnly = true;
    }
    // The noise offset with its running total (SND-028), within PT3's five bits.
    var run = s.noiseBuzzOffsets ? runningAt(s, a, k0) : null;
    if (run && ask.noise !== null) ask.noise = (ask.noise + run.noise) & 0x1f;
    // The buzz offset with its running total moves the chip's one buzz
    // period, whichever part's sound carries it (registers; pt3-spec 7
    // steps 3 and 5; ruled 9 December 2026).
    if (run && run.buzz) ask.buzzBy = run.buzz;
    // The scene's features this way of the sound plays (SND-028), for the
    // report where its Lite version stands in without them.
    var feats = [];
    if (s.toneSlide && !(n && (n.toneSlide || n.portamento || n.onOff))) feats.push('toneSlide');
    if (s.volumeSlide) feats.push('volumeSlide');
    if (s.toneOffsets) feats.push('toneOffsets');
    if (s.noiseBuzzOffsets) feats.push('noiseBuzzOffsets');
    if (feats.length) ask.features = feats;
    if (buzzOn) {
      var base = b.atNote ? periodOf(ctx, note, vibratoCents(ctx, s, a)) : tone;
      // In tune with the note for every shape: a triangle's period is half
      // a saw's (core.buzzPeriodForNote).
      // The shape in force (one-shot-buzz spec 5.3): the sound's, or the
      // last restart's that names one. A one-shot shape's period comes from
      // the seconds; a repeating shape after a one-shot follows the note.
      var sh = shapeInForce(b, L);
      var period = b.seconds && (core.isOneShotShape(sh) || !core.isOneShotShape(b.shape)) ? Math.round(ctx.clock * b.seconds / 256) : core.buzzPeriodForNote(base, sh, b.ratio);
      period += b.detune;
      if (b.drift) period += Math.floor(a / b.drift.every) % 2 ? -b.drift.by : b.drift.by;
      if (b.sweep) { var half = held / 2; period = Math.round(period * (1 + b.sweep * (a < half ? a / half : (held - a) / half))); }
      if (mv.buzz) period += core.ownMoveStep(mv.buzz, since);
      var again = !!b.restarts && b.restarts.some(function (x) { return x.at === L; });
      ask.env = { period: Math.max(1, Math.min(65535, period)), shape: sh, restart: L === b.from || (a === 0 && L > b.from) || b.restartEvery || again };
      // A one-shot whose switch is off is never struck twice (2.5).
      if (core.isOneShotShape(sh) && !b.strikeAgain) ask.env.once = true;
      // The buzz's last frame of the note, for a sound whose buzz ends at
      // the low point of its wave (endLow; lowEnd below).
      if (b.endLow && a === held - 1) ask.env.last = true;
      ask.tone = b.tone && !framesOn(b.toneOff, L) ? Math.max(1, heard + b.toneDetune) : null;
      // The formant gate: the tone n times the buzz's pitch, n as the
      // written note gives it, so the tone follows the buzz's vibrato.
      if (b.gate) {
        var g = gateOf(ctx, s, note);
        var steps = core.isTriangleShape(b.shape) ? 32 : 16;
        if (g) ask.tone = Math.max(1, Math.min(4095, Math.round(steps * ask.env.period / g.n)));
      }
      ask.lite = s.lite ? soundAsk(ctx, p, s.lite, n, note, a, held, opts) : null;
    }
    // The tone slide in period steps (SND-028; pt3-spec 6 and 7 step 2): the
    // note's own, else its sound's; `step` added every `delay` frames from
    // the note's first frame (or the frame it starts again), on the tone
    // alone (the buzz keeps the note's period, as PT3's envelope period
    // does), kept to 12 bits as the sequencer keeps it.
    // A note with a portamento plays its glide's amount instead (PT3 writes
    // effect 2 on its line in place of effect 1), and after starting again
    // no slide at all (opts.plain).
    // On/off cancels a tone slide (pt3-spec 6).
    var ts = n && (n.portamento || n.onOff) ? null : (n && n.toneSlide) || s.toneSlide;
    if (ts && ask.tone !== null) ask.tone = (ask.tone + ts.step * Math.floor(a / ts.delay)) & 0xfff;
    if (porta && ask.tone !== null) ask.tone = (ask.tone + porta.amount) & 0xfff;
    // The accumulating pitch (SND-028): the frame's tone offset with the
    // running total, on the tone alone.
    if (s.toneOffsets && ask.tone !== null) ask.tone = (ask.tone + runningAt(s, a, k0).tone) & 0xfff;
    return ask;
  }
  // Whether a frames field ({ all } or { frames }) is on at frame L.
  function framesOn(x, L) { return !!x && (x.all === true || x.frames.indexOf(L) !== -1); }
  // The buzz shape in force at frame L of the sound (one-shot-buzz spec 5.3).
  function shapeInForce(b, L) {
    var sh = b.shape;
    if (b.restarts) b.restarts.forEach(function (x) { if (x.at <= L && x.shape !== undefined) sh = x.shape; });
    return sh;
  }
  // The moves a note plays on each target: its own where it has one, else
  // the sound's (the way's, the sound's own, or the part's for a Lite
  // version standing in). -> { note, buzz }, each a move or null.
  function ownMoves(n, s, s0, p) {
    var own = n && n.move ? n.move : {};
    var snd = s.move || s0.move || (p && p.sound && p.sound.move) || {};
    return { note: own.note || snd.note || null, buzz: own.buzz || snd.buzz || null };
  }
  // The buzz tuning limit (chip-techniques.md R2): a buzz that follows the
  // note, more than the limit from the note it is asked for once its
  // envelope period is a whole number, is out of tune. Judged on the note
  // as written with the song's detune (not the sound's own pitch moves or
  // its deliberate detune). A buzz set in seconds (a swell) and a sound of
  // a fixed pitch have no note to follow.
  // The limit is core.BUZZ_TUNING_CENTS.
  // -> the cents out when over the limit, else null
  function buzzCentsOut(ctx, s, note) {
    var b = s.buzz;
    if (!b || b.seconds || b.free || s.hz) return null;
    var cents = core.buzzCentsOut(core.noteToFrequency(note + ctx.detune / 100), ctx.clock, b.shape, b.ratio);
    return Math.abs(cents) > core.BUZZ_TUNING_CENTS ? cents : null;
  }
  // The formant gate of a note (core.gateTone) from its written note's
  // buzz period: { n, period, sweep }, null where no n sweeps slowly enough,
  // or true for a sound with no gate.
  function gateOf(ctx, s, note) {
    var b = s.buzz;
    if (!b || !b.gate || b.seconds || s.hz) return true;
    var ep = core.buzzPeriodForNote(periodOf(ctx, note, 0), b.shape, b.ratio) + b.detune;
    return core.gateTone(Math.max(1, ep), b.shape, b.gate, ctx.clock, b.gateSweep);
  }
  // How fast the gate of a note would sweep at its nearest n, for the report.
  function gateSweepOf(ctx, s, note) {
    var b = s.buzz;
    var ep = Math.max(1, core.buzzPeriodForNote(periodOf(ctx, note, 0), b.shape, b.ratio) + b.detune);
    var g = core.gateTone(ep, b.shape, b.gate, ctx.clock, Infinity);
    return Math.round(g.sweep * 100) / 100;
  }
  // Every note that plays its Lite version for the tuning limit, listed:
  // { part, what: 'out-of-tune', note, frames, cents } (for a chord, the
  // chord, with `notes`, its notes out of tune, and the cents of the first).
  function outOfTuneNotes(ctx) {
    // A note in tune whose gate sweeps too fast is listed with `sweep`
    // (Hz at its nearest n) and cents 0.
    var off = function (p, m, n) {
      var w = wayOf(n.sound || p.sound, m);
      return !!w.buzz && !!w.lite && w.liteCovers && (buzzCentsOut(ctx, w, m) !== null || gateOf(ctx, w, m) === null);
    };
    var listed = function (p, list, notesOf) {
      if (!p) return;
      list.forEach(function (n) {
        var out = notesOf(n).filter(function (m) { return off(p, m, n); });
        if (!out.length) return;
        var w = wayOf(n.sound || p.sound, out[0]);
        var cents = buzzCentsOut(ctx, w, out[0]);
        var d = { part: p.role || 'chords', what: 'out-of-tune', note: n.index, frames: [n.on, n.off - 1], cents: cents === null ? 0 : Math.round(cents) };
        if (cents === null) d.sweep = gateSweepOf(ctx, w, out[0]);
        if (p === ctx.chords) d.notes = out;
        ctx.decisions.push(d);
      });
    };
    [ctx.tune, ctx.bass, ctx.echo].forEach(function (p) { if (p) listed(p, p.notes, function (n) { return [n.note]; }); });
    if (ctx.chords) listed(ctx.chords, ctx.chords.chords, function (c) { return c.notes; });
  }

  // An ask from soundAsk with the fields every ask has.
  function dressed(x, extra) {
    if (!x) return null;
    for (var k in extra) x[k] = extra[k];
    if (x.lite) dressed(x.lite, extra);
    return x;
  }

  // A melodic part at frame f. A note sounds until the next note starts, its
  // fade included. `age` plays the note from a later point (taking turns:
  // the note starts again); a note restarted after it has ended stays silent.
  function melodicAsk(ctx, p, f, age) {
    if (!p) return null;
    var i = p.at[f];
    if (i < 0) return null;
    var n = p.notes[i];
    var a = age === undefined ? f - n.on : age;
    var start = f - a;
    if (start >= n.off) return null;
    // A note holding cells plays its cells' frames (UIX-026), where it is.
    if (n.played) {
      return dressed(cellAsk(n, f), { pri: NOISE_RANK[p.role], part: p.role, role: p.role, held: f < n.off, note: n.note, age: f - n.on, key: p.role + ':' + n.index });
    }
    var prev = i > 0 ? p.notes[i - 1].note : null;
    // The portamento (SND-028) plays from the note's written start only: a
    // note started again after taking turns plays its own note.
    var porta = n.portamento && a === f - n.on ? portaAt(ctx, p, i, a) : null;
    // On/off (SND-028): silent on its off frames; the sound moves on only
    // on the frames it sounds.
    if (silentAt(n.onOff, a)) return null;
    var held = n.off - start;
    if (n.onOff) { held = soundedBefore(n.onOff, held); a = soundedBefore(n.onOff, a); }
    return dressed(soundAsk(ctx, ownPart(p, n), n.sound || p.sound, n, n.note, a, held, { prev: prev, since: f - n.on, porta: porta, from: n.soundFrom, pattern: n.patternFrom }), {
      pri: NOISE_RANK[p.role], part: p.role, role: p.role, held: f < n.off, note: n.note, age: a, key: p.role + ':' + n.index
    });
  }
  // The buzz offset of a part whose note sounds at level 0 on frame f (SND-028;
  // ruled 9 December 2026), or 0: its natural ask asked again with quiet asks on.
  var quietAsks = false;
  function quietBuzzBy(ctx, role, f) {
    quietAsks = true;
    try {
      var x = role === 'chords' ? chordAsk(ctx, f) : melodicAsk(ctx, ctx[role], f);
    } finally { quietAsks = false; }
    return x && x.quiet ? x.buzzBy : 0;
  }
  // Whether a sound, its ways or its Lite version anywhere carry buzz or noise offsets.
  function carriesOffsets(o, depth) {
    if (!o || typeof o !== 'object' || depth > 8) return false;
    if (o.noiseBuzzOffsets) return true;
    return Object.keys(o).some(function (k) { return k !== 'running' && o[k] && typeof o[k] === 'object' && carriesOffsets(o[k], depth + 1); });
  }
  // The part as a note with a sound of its own is played (EDT-027): its sound, for the Lite version's
  // move and the rest, is the note's.
  function ownPart(p, n) {
    if (!n.sound) return p;
    var q = {};
    Object.keys(p).forEach(function (k) { q[k] = p[k]; });
    q.sound = n.sound;
    return q;
  }
  var heldAt = function (p, f) { return !!p && p.at[f] >= 0 && f < p.notes[p.at[f]].off; };

  // Note i's portamento (SND-028): allocator.scenePlan.
  function portaState(ctx, p, i) { return allocator.scenePlan.portaState(ctx, p, i, noteBefore, periodOf); }
  // Note i of part p as a note to glide from: { note, on, toneSlide (the
  // slide it plays: its own, else its sound's way's; none with a
  // portamento), porta (its glide, or null) }.
  function noteBefore(ctx, p, i) {
    var n = p.notes[i];
    return {
      note: n.note, on: n.on,
      toneSlide: n.portamento || n.onOff ? null : n.toneSlide || wayOf(n.sound || p.sound, n.note).toneSlide || null,
      porta: n.portamento ? portaState(ctx, p, i) : null
    };
  }
  // The plan's `ends`: each Tune and Bass part's last note as the next
  // block takes it (`before`), counted from that block's start.
  function endsOf(ctx) {
    var out = {};
    [ctx.tune, ctx.bass].forEach(function (p) {
      if (!p || !p.notes.length) return;
      var last = noteBefore(ctx, p, p.notes.length - 1);
      last.on -= ctx.length;
      out[p.role] = last;
    });
    return out;
  }
  // The note and amount slid at age a of note i's glide: allocator.scenePlan.
  function portaAt(ctx, p, i, a) { return allocator.scenePlan.portaAt(ctx, p, i, a, noteBefore, periodOf); }
  // Base noise and the buzz slide, song-wide (SND-028): allocator.scenePlan,
  // only where a note has one.
  function songWideOf(ctx) {
    var any = [ctx.tune, ctx.chords, ctx.bass].some(function (p) {
      return !!p && (p.role === 'chords' ? p.chords : p.notes).some(function (n) { return (n.baseNoise !== null && n.baseNoise !== undefined) || !!n.buzzSlide; });
    });
    return any ? allocator.scenePlan.songWideOf(ctx) : null;
  }
  // One frame's registers with base noise and the buzz slide: allocator.scenePlan.
  function songWideFrame(w, made, h, slide, ended) { return allocator.scenePlan.songWideFrame(w, made, h, slide, ended); }
  // Each Tune, Bass or Echo note whose portamento has no note before it in
  // the block, named (allocator.scenePlan; without it no note glides).
  function lostGlides(ctx) { if (allocator.scenePlan) allocator.scenePlan.lostGlides(ctx); }

  // The chord part at frame f: the chord's notes in turn, `speed` frames a
  // note (a chord pattern). `age` restarts the chord from a later point;
  // `patternAge` moves the pattern on separately (swapping every frame, 07).
  // ctx.chordNotes(i, f) is the chord's notes after the ways of section 2
  // have left some out.
  function chordAsk(ctx, f, age, patternAge) {
    var p = ctx.chords;
    if (!p) return null;
    var i = p.at[f];
    if (i < 0) return null;
    var n = p.chords[i];
    var a = age === undefined ? f - n.on : age;
    var start = f - a;
    if (start >= n.off) return null;
    // A chord holding cells plays its cells' frames (UIX-026), all its notes.
    if (n.played) {
      return dressed(cellAsk(n, f), { pri: NOISE_RANK.chords, part: 'chords', role: 'chords', held: f < n.off, note: n.notes[0], age: f - n.on, key: 'chords:' + n.index });
    }
    var list = ctx.chordNotes(i, f);
    if (!list.length) return null;
    if (silentAt(n.onOff, a)) return null;
    var held = n.off - start;
    var pa = patternAge === undefined ? a : patternAge;
    if (n.onOff) { held = soundedBefore(n.onOff, held); a = soundedBefore(n.onOff, a); pa = soundedBefore(n.onOff, pa); }
    // A chord's patternFrom (SND-028) starts its notes in turn that many frames on.
    var pick = list[(n.cycle + Math.floor((pa + n.patternFrom) / p.speed)) % list.length];
    return dressed(soundAsk(ctx, ownPart(p, n), n.sound || p.sound, n, pick, a, held, { chord: true, since: f - n.on, from: n.soundFrom }), {
      pri: NOISE_RANK.chords, part: 'chords', role: 'chords', held: f < n.off, note: pick, age: a, key: 'chords:' + n.index
    });
  }

  // One group of drums on one channel: the newest hit sounds, its whole
  // sound (taking turns may cut it). Returns frame -> ask or null.
  function drumGroup(ctx, keep) {
    var d = ctx.drums;
    var hits = d ? d.hits.filter(function (h) { return keep(h.role); }) : [];
    var at = currentAt(hits, ctx.length);
    var fn = function (f) {
      var i = at[f];
      if (i < 0) return null;
      var h = hits[i];
      var age = f - h.on;
      // A hit holding cells plays its cells' frames on the channel it lands on.
      if (h.played) return dressed(cellAsk(h, f), { pri: noiseRank(h.role), part: 'drums', hit: h.index, drum: h.drum, age: age, on: h.on, of: h.played.length });
      var frames = d.kit[h.drum].frames;
      if (age >= frames.length) return null;
      var x = frames[age];
      var level = scaled(h.loudness, scaled(d.loudness, x.level));
      if (level <= 0) return null;
      return { tone: x.tone, noise: x.noise, level: level, env: null, pri: noiseRank(h.role), part: 'drums', hit: h.index, drum: h.drum, age: age, on: h.on, of: frames.length };
    };
    fn.count = hits.length;
    return fn;
  }

  // The scene's features of the note an ask plays that a restart after
  // taking turns changes (allocator.scenePlan, loaded with the features
  // group; without it no note has them).
  function restartFeatures(ctx, a) {
    return allocator.scenePlan ? allocator.scenePlan.restartFeatures(ctx, a, wayOf) : { again: [], lost: [] };
  }

  // ---- taking turns ---------------------------------------------------------
  // The drums (or, under another part order, the part before the owner,
  // opts.by) take the owner's channel while they sound. With attackOnly a
  // drum keeps only its first ATTACK frames while the owner holds a note,
  // and its whole sound where nothing needs the room. After the drums the
  // owner plays its note again from its attack (02, 10c), or carries on as
  // if it had not stopped (10e, when switched on). Every turn and every cut
  // drum is listed.
  function takeTurns(ctx, owner, drums, opts) {
    var out = new Array(ctx.length);
    var back = -1;
    var wasDrum = false;
    var cutHit = -1;
    var run = null;
    var close = function (f, a) {
      if (run && run.interrupted) {
        var d = { part: owner.role, what: 'turn', hit: run.hit, frames: [run.first, run.last] };
        // Another part order: a melodic part takes the channel, not a drum.
        if (opts.by) { delete d.hit; d.by = opts.by; }
        d[opts.carryOn ? 'carry' : 'restart'] = a ? f : null;
        // The scene's features (SND-028) a restart changes: a tone slide
        // starting again from 0 (`again`), a portamento not played from the
        // restart on (`lost`). Absent where there are none.
        if (a && !opts.carryOn) {
          var changed = restartFeatures(ctx, a);
          if (changed.again.length) d.again = changed.again;
          if (changed.lost.length) d.lost = changed.lost;
        }
        ctx.decisions.push(d);
        if (opts.carryOn) ctx.used.chordCarriesOn = true;
      }
      run = null;
    };
    for (var f = 0; f < ctx.length; f++) {
      var d = drums ? drums(f) : null;
      if (d && d.hit === cutHit) d = null;
      if (d && opts.attackOnly && d.age >= ATTACK && owner.held(f)) {
        cutHit = d.hit;
        ctx.decisions.push({ part: 'drums', what: 'drum-cut', way: 'drumsAttackOnly', hit: d.hit, drum: d.drum, kept: d.age, of: d.of, at: d.on });
        ctx.used.drumsAttackOnly = true;
        d = null;
      }
      if (d) {
        out[f] = d;
        if (!run) run = { hit: d.hit, first: f, last: f, interrupted: false };
        run.last = f;
        if (owner.natural(f)) run.interrupted = true;
        wasDrum = true;
        continue;
      }
      if (wasDrum) { wasDrum = false; back = f; }
      var a;
      if (opts.carryOn) a = owner.natural(f);
      else {
        var on = owner.startOf(f);
        a = on === null ? null : owner.restart(f, f - Math.max(on, back));
      }
      if (run) close(f, a);
      out[f] = a;
    }
    if (run) close(ctx.length, null);
    return out;
  }

  // ---- the plan ---------------------------------------------------------------

  function planAsLaid(input) {
    // A part's move needs the moves code, loaded on first use (ruled 9 December 2026).
    if (!core.featureCodeLoaded()) core.needFeatureCode(core.planUsesFeatureCode(input), 'the plan');
    if (!input || typeof input !== 'object') fail('needs an input');
    if (!(core.machines.chipClock(input.machine) > 0)) fail('machine must be one of ' + plannable());
    if (!isInt(input.length, 1, 1e7)) fail('length must be a whole number of frames, 1 or more');
    var parts = input.parts || {};
    var ways = waysOf(input.ways);
    var partWays = partWaysOf(ways, input.partWays);
    var order = orderOf(input.order);
    var order0 = order.slice();
    var listen = listenOf(input.listen);
    // The default layout (section 1) holds while the order is the default's
    // shape and no part with a channel of its own gives its room away.
    var standard = order[2] === 'drums' && order[3] === 'chords';
    if (listen && listen.giveRoom) {
      var kept = {};
      Object.keys(parts).forEach(function (k) { if (!listen.silenced[k]) kept[k] = parts[k]; });
      parts = kept;
      if (listen.silenced.tune || listen.silenced.bass) standard = false;
      order = order.filter(function (p) { return !listen.silenced[p]; });
    }
    // The song's own chip clock where it has one (CNV-001), else the machine's.
    if (input.clock !== undefined && !isInt(input.clock, 1, 100000000)) fail('clock must be a whole number of Hz');
    // A volume table of the song's own (song.volumeTable's levels: 16 rows
    // of 16, a note's loudness by its sound's level), for the notes' levels.
    var tableRow = function (row) { return Array.isArray(row) && row.length === 16 && row.every(function (v) { return isInt(v, 0, 15); }); };
    if (input.levels !== undefined && !(Array.isArray(input.levels) && input.levels.length === 16 && input.levels.every(tableRow))) fail('levels must be a volume table: 16 rows of 16 levels 0 to 15');
    var ctx = {
      levels: input.levels || null,
      clock: input.clock === undefined ? core.machines.chipClock(input.machine) : input.clock,
      rate: core.frameRate(input.machine),
      // The song's detune in cents (OPT-001), on every note's pitch.
      detune: typeof input.detune === 'number' && isFinite(input.detune) ? input.detune : 0,
      // anyTuning: the buzz plays whatever its tuning, for judging a sound's
      // shape (Draw a wave); a song never sets it.
      anyTuning: input.anyTuning === true,
      length: input.length,
      ways: ways,
      pw: partWays,
      order: order,
      standard: standard,
      // The claims on the one buzz and the one noise: null for the default
      // order (BUZZ_RANK and each ask's pri), else by the order.
      claims: sameOrder(order0, core.PART_ORDER) ? null : orderClaims(order0),
      // Parts heard silent (mute and solo), where their room is not given away.
      silenced: listen && !listen.giveRoom ? listen.silenced : null,
      decisions: [],
      used: {}
    };
    ctx.tune = melodicPart(parts.tune, 'tune', ctx.length);
    ctx.bass = melodicPart(parts.bass, 'bass', ctx.length);
    ctx.echo = melodicPart(parts.echo, 'echo', ctx.length);
    // The counter line (10 December 2026): a fifth line, the Echo's way.
    ctx.counter = melodicPart(parts.counter, 'counter', ctx.length);
    ctx.chords = chordPart(parts.chords, ctx.length);
    ctx.drums = drumPart(parts.drums, ctx);
    if (!ctx.anyTuning) outOfTuneNotes(ctx);
    lostGlides(ctx);
    var songWide = songWideOf(ctx);
    // The parts whose sounds carry buzz offsets, added at level 0 too (ruled 9 December 2026).
    var quietParts = ['tune', 'bass', 'chords'].filter(function (role) { return !!ctx[role] && (carriesOffsets(ctx[role].sound, 0) || (role === 'chords' ? ctx[role].chords : ctx[role].notes).some(function (n) { return !!n.sound && carriesOffsets(n.sound, 0); })); });

    var len = ctx.length;
    // The Tune and the Bass as they are written: what is playing, frame by
    // frame; reused from input.share when one block's probes ask again.
    var tuneAsks = partAsks(ctx, input, parts, 'tune');
    var bassAsks = partAsks(ctx, input, parts, 'bass');
    var playingClass = function (x) { return x && x.held ? x.note % 12 : -1; };

    // Section 2, ways 1 and 2: the chord notes left out.
    chordNotesPlan(ctx, tuneAsks, bassAsks, playingClass);

    // Section 1 and section 4: who is on each channel.
    var layout = layoutOf(ctx);
    // Whether a melodic part on channel c holds a note at g (`except` aside).
    var chordHeld = function (g) { var q = ctx.chords; return !!q && q.at[g] >= 0 && g < q.chords[q.at[g]].off; };
    layout.heldOn = function (c, g, except) {
      return (except !== 'tune' && layout.ch.tune === c && heldAt(ctx.tune, g)) ||
        (except !== 'bass' && layout.ch.bass === c && heldAt(ctx.bass, g)) ||
        (except !== 'chords' && layout.ch.chords === c && chordHeld(g));
    };
    var chans = [tuneAsks.slice(), null, null];
    var chordOwner = {
      role: 'chords',
      natural: function (g) { return chordAsk(ctx, g); },
      restart: function (g, age) { return chordAsk(ctx, g, age); },
      startOf: function (g) { var i = ctx.chords ? ctx.chords.at[g] : -1; return i < 0 ? null : ctx.chords.chords[i].on; },
      held: function (g) { return !!ctx.chords && ctx.chords.at[g] >= 0 && g < ctx.chords.chords[ctx.chords.at[g]].off; }
    };
    var bassOwner = {
      role: 'bass',
      natural: function (g) { return bassAsks[g]; },
      restart: function (g, age) { return melodicAsk(ctx, ctx.bass, g, age); },
      startOf: function (g) { var i = ctx.bass ? ctx.bass.at[g] : -1; return i < 0 ? null : ctx.bass.notes[i].on; },
      held: function (g) { return heldAt(ctx.bass, g); }
    };
    var onB = layout.custom ? null : drumGroup(ctx, layout.onB);
    var onC = layout.custom ? null : drumGroup(ctx, layout.onC);
    if (layout.custom) {
      chans = customChannels(ctx, layout, tuneAsks, bassAsks, chordOwner, bassOwner);
    } else if (layout.cleanShare) {
      chans[C] = buzzVoice(ctx, true);
      chans[B] = fill(len, function (g) { return onB(g); });
    } else if (layout.buzzVoice) {
      chans[B] = buzzVoice(ctx, false);
      chans[C] = fill(len, function (g) { return onC(g); });
    } else {
      chans[B] = takeTurns(ctx, chordOwner, onB.count ? onB : null, { attackOnly: ctx.pw.drums.drumsAttackOnly, carryOn: ctx.pw.chords.chordCarriesOn });
      if (layout.drumsOnBass) {
        chans[C] = takeTurns(ctx, bassOwner, onC.count ? onC : null, { attackOnly: false, carryOn: false });
      } else if (layout.hissOnBass) {
        chans[C] = fill(len, function (g) { return hissOnTop(bassAsks[g], onC(g)); });
      } else {
        chans[C] = bassAsks.slice();
      }
      if (!layout.custom && onC.count && (layout.drumsOnBass || layout.hissOnBass)) {
        for (var g = 0; g < len; g++) {
          var x = chans[C][g];
          if (x && x.part.split('+').indexOf('drums') !== -1) { ctx.used[layout.drumsOnBass ? 'drumsOnBass' : 'hissOnBass'] = true; break; }
        }
      }
    }

    // Section 2, ways 4 to 7, and section 3: the Echo, against the room the
    // whole song leaves.
    var echo = placeEcho(ctx, chans, tuneAsks, bassAsks, playingClass, layout);
    // The counter line: only channels still free for a note's whole length.
    var counter = placeCounter(ctx, chans, layout);
    // Thicken when there is room (SND-019): only what is still free after that.
    var thicken = thickenParts(ctx, chans, layout);

    // The registers, frame by frame, with the one noise generator. Hiss is
    // decided once per note (D0k, 8 December 2026): a note of a melodic part
    // that loses the noise on any frame plays without hiss for its whole
    // length, so the frames are made again with every such note hissless
    // until no more notes lose it (each pass only takes claims away, so it
    // ends). Each such note keeps who took the hiss (`to`) and how many
    // frames of hiss it would still have had (`cut`, in the pass that found
    // it): 0 where the other part took all of it anyway.
    var noHiss = {};
    var pass = playFrames(null);
    while (pass.hissLost.length) {
      var more = false;
      pass.hissLost.forEach(function (l) {
        if (noHiss[l.key]) return;
        noHiss[l.key] = { to: l.to, cut: pass.hissHeard[l.key] || 0 };
        more = true;
      });
      if (!more) break;
      pass = playFrames(noHiss);
    }
    var frames = pass.frames;
    var lanes = pass.lanes;
    var voices = pass.voices;
    var hitsHeard = pass.hitsHeard;
    wholeNoteHiss(ctx, noHiss);

    // The buzz offsets of the parts sounding at level 0 on frame h, each on
    // its own channel where nothing else is heard there (one a channel).
    function quietBy(asks, h) {
      var by = 0;
      var seen = {};
      quietParts.forEach(function (role) {
        var c = layout.ch ? layout.ch[role] : undefined;
        if (c === undefined || asks[c] || seen[c]) return;
        var q = quietBuzzBy(ctx, role, h);
        if (q) { by += q; seen[c] = true; }
      });
      return by;
    }
    function playFrames(hissless) {
      var frames = new Array(len);
      var lanes = new Array(len);
      var voices = new Array(len);
      var sources = new Array(len);
      var lost = [];
      var lite = [];
      var hissLost = [];
      var hissHeard = {};
      var lastEnv = null;
      // Each drum hit, by its place in the input: the frames it asked to
      // sound, the frames it was heard, and the starts of the hits that took
      // the one hiss from it (the clash fixes read these, clash-fixes.md 1).
      var hitsHeard = [];
      if (ctx.drums) {
        ctx.drums.hits.forEach(function (x) {
          hitsHeard[x.index] = { on: x.on, drum: x.drum, sounding: 0, heard: 0, rivals: [] };
          if (x.rollOf !== undefined) hitsHeard[x.index].rollOf = x.rollOf;
        });
      }
      var buzzSlide = null;
      var slidesEnded = [];
      // Each channel's note that lost the buzz with its "struck again"
      // switch off (one-shot-buzz spec 2.5): it plays its Lite version to
      // its end.
      var gone = [null, null, null];
      for (var h = 0; h < len; h++) {
        var asks = [chans[A][h], chans[B][h], chans[C][h]];
        if (hissless) asks = asks.map(function (x) { return withoutHiss(x, hissless); });
        var once = null;
        asks = asks.map(function (x, c) {
          if (!x || !x.env || !x.env.once || gone[c] === null || gone[c] !== x.key) return x;
          (once = once || []).push({ channel: c, part: x.role });
          return x.lite || null;
        });
        var made = registers(asks, frames[h - 1], lastEnv, ctx.claims, quietParts.length ? quietBy(asks, h) : 0);
        made.lite.forEach(function (l) { var x = asks[l.channel]; if (x && x.env && x.env.once && x.key !== undefined) gone[l.channel] = x.key; });
        if (once) once.forEach(function (l) { made.lite.push({ channel: l.channel, part: l.part, to: made.env ? made.env.role : null }); });
        if (songWide) buzzSlide = songWideFrame(songWide, made, h, buzzSlide, slidesEnded);
        if (made.env && made.env.last) lowEnd(ctx, frames, made.r, h);
        asks.forEach(function (x, c) {
          var o = x && x.hit !== undefined ? hitsHeard[x.hit] : null;
          if (!o) return;
          if (!ctx.drumAsked) o.sounding++;
          if (made.lanes[c] && made.lanes[c].split('+').indexOf('drums') !== -1) o.heard++;
        });
        // Under another part order a hit counts every frame it asked to
        // sound, placed or not, so one left out shows as not heard.
        if (ctx.drumAsked) {
          var asked = ctx.drumAsked(h);
          if (asked && hitsHeard[asked.hit]) hitsHeard[asked.hit].sounding++;
        }
        if (ctx.silenced) silence(ctx, made);
        made.lost.forEach(function (l) {
          var o = l.hit !== undefined ? hitsHeard[l.hit] : null;
          var by = l.toHit !== undefined ? hitsHeard[l.toHit] : null;
          if (o && by && o.rivals.indexOf(by.on) === -1) o.rivals.push(by.on);
        });
        frames[h] = made.r;
        lanes[h] = made.lanes;
        voices[h] = made.voices;
        sources[h] = made.sources;
        lastEnv = made.env;
        made.lost.forEach(function (l) { lost.push({ frame: h, channel: l.channel, part: l.part, to: l.to }); });
        made.lite.forEach(function (l) {
          var x = { frame: h, channel: l.channel, part: l.part, to: l.to };
          if (l.lost) x.lost = l.lost;
          lite.push(x);
        });
        made.hissLost.forEach(function (l) { hissLost.push(l); });
        made.hissHeard.forEach(function (key) { hissHeard[key] = (hissHeard[key] || 0) + 1; });
      }
      return { frames: frames, lanes: lanes, voices: voices, sources: sources, hitsHeard: hitsHeard, lost: lost, lite: lite, hissLost: hissLost, hissHeard: hissHeard, slidesEnded: slidesEnded };
    }
    lostNoise(ctx, pass.lost);
    pass.slidesEnded.forEach(function (d) { ctx.decisions.push(d); });
    runsOf(pass.lite, 'lite').forEach(function (r) { ctx.decisions.push(r); });

    var report = {
      ways: ways,
      partWays: partWays,
      waysUsed: core.PLANNER_WAYS.map(function (w) { return w.id; }).filter(function (id) { return ctx.used[id] === true; }),
      decisions: ctx.decisions,
      echo: echo,
      thicken: thicken,
      suggestions: suggestions(ctx, lanes, tuneAsks, bassAsks, layout),
      hits: hitsHeard
    };
    if (counter) report.counter = counter;
    // extras: none (core/frame.js); the planner makes no writes inside a frame.
    return { frames: frames, lanes: lanes, voices: voices, report: report, ends: endsOf(ctx), extras: core.frame.NONE, sources: pass.sources };
  }

  function fill(len, fn) { var out = new Array(len); for (var f = 0; f < len; f++) out[f] = fn(f); return out; }

  // ---- work shared between plans ---------------------------------------------
  // A room map asks the planner about one block hundreds of times, each
  // time with one note or hit added (four-parts.md 3). The Tune's and the
  // Bass's asks, frame by frame, depend only on that part, the clock, the
  // frame rate, the detune and the block length, so a share made by
  // share() and passed as input.share keeps them for the next plan. The
  // asks kept are frozen: the planner reads them and never changes them
  // (strict mode would throw if it did), so a plan with a share gives
  // exactly the result of a plan without one.
  var SHARED_PARTS = 4;   // [A: the Tune and the Bass, and one changed copy of each]
  function share() {
    return { reused: 0, made: 0, kept: new Map() };
  }
  // JSON with the numbers JSON cannot hold written out, so no two inputs
  // that differ share one mark.
  function markOf(x) {
    return JSON.stringify(x, function (k, v) { return typeof v === 'number' && !isFinite(v) ? 'n:' + String(v) : v; });
  }
  function frozen(x) {
    if (!x || typeof x !== 'object' || Object.isFrozen(x)) return x;
    Object.keys(x).forEach(function (k) { frozen(x[k]); });
    return Object.freeze(x);
  }
  function partAsks(ctx, input, parts, role) {
    var p = ctx[role];
    var made = function () { return fill(ctx.length, function (f) { return melodicAsk(ctx, p, f); }); };
    var s = input.share;
    if (!p || !s || !(s.kept instanceof Map)) return made();
    var mark = markOf([role, ctx.clock, ctx.rate, ctx.detune, ctx.anyTuning, ctx.length, parts[role]]);
    var asks = s.kept.get(mark);
    if (asks) {
      s.kept.delete(mark);
      s.kept.set(mark, asks);
      s.reused++;
      return asks;
    }
    asks = made();
    asks.forEach(frozen);
    if (s.kept.size >= SHARED_PARTS) s.kept.delete(s.kept.keys().next().value);
    s.kept.set(mark, asks);
    s.made++;
    return asks;
  }

  // Which drums go where, and which of section 4's ways can apply (section 1
  // and section 4). The buzz voice moves the Bass into the Chords channel's
  // buzz and gives the Drums the Bass channel (04a); then the two ways that
  // put drums on the Bass have no Bass channel to use.
  function layoutOf(ctx) {
    if (!ctx.standard) return customLayout(ctx);
    var pw = ctx.pw;
    var w = {
      buzzVoice: pw.bass.buzzVoice, cleanBuzzShare: pw.bass.cleanBuzzShare, buzzRestart: pw.bass.buzzRestart, buzzSweep: pw.bass.buzzSweep, buzzBeating: pw.bass.buzzBeating, acid: pw.bass.acid,
      drumsOnBass: pw.drums.drumsOnBass, hissOnBass: pw.drums.hissOnBass
    };
    var out = { buzzVoice: w.buzzVoice, cleanShare: w.buzzVoice && w.cleanBuzzShare, drumsOnBass: false, hissOnBass: false };
    var na = function (part, way, why) { ctx.decisions.push({ part: part, what: 'not-applied', way: way, why: why }); };
    if (w.buzzVoice) {
      if (w.drumsOnBass) na('drums', 'drumsOnBass', 'bass-in-buzz-voice');
      if (w.hissOnBass) na('drums', 'hissOnBass', 'bass-in-buzz-voice');
    } else {
      out.drumsOnBass = w.drumsOnBass;
      out.hissOnBass = w.hissOnBass && !w.drumsOnBass;
      if (w.hissOnBass && w.drumsOnBass) na('drums', 'hissOnBass', 'drums-on-bass');
      ['buzzRestart', 'buzzSweep', 'buzzBeating', 'acid', 'cleanBuzzShare'].forEach(function (id) { if (w[id]) na('bass', id, 'needs-buzz-voice'); });
    }
    // 08d and 09 need the Bass's own tone on its channel; the buzz voice
    // gives that channel's tone to the Chords.
    if (w.buzzVoice) ['buzzBeating', 'acid'].forEach(function (id) { if (w[id]) na('bass', id, 'needs-bass-tone'); });
    var hiss = function (role) { return has(HISS_ROLES, role); };
    // The clean share keeps the pair on the Bass's own channel, C, and gives
    // the Drums B, so the Bass and the Drums keep their places in the song's
    // spread and the buzz voice can be used in some blocks only.
    if (out.cleanShare) { out.onB = function () { return true; }; out.onC = function () { return false; }; }
    else if (out.buzzVoice) { out.onB = function () { return false; }; out.onC = function () { return true; }; }
    else if (out.drumsOnBass) { out.onB = hiss; out.onC = function (role) { return !hiss(role); }; }
    else if (out.hissOnBass) { out.onB = function (role) { return !hiss(role); }; out.onC = hiss; }
    else { out.onB = function () { return true; }; out.onC = function () { return false; }; }
    out.bassChannel = out.buzzVoice && !out.cleanShare ? B : C;
    out.ch = { tune: A, chords: out.buzzVoice ? out.bassChannel : B, bass: out.bassChannel, drums: out.buzzVoice && !out.cleanShare ? C : B };
    return out;
  }

  // Another part order (four-parts.md 4). The first two parts own a channel
  // each; the third owns one and the fourth takes turns on it (with three
  // parts or fewer, each owns one). A unit with the Tune keeps A, one with
  // the Bass keeps C (the centre in ACB), the rest B, then the next free.
  // The ways of section 4 that move parts between channels need the
  // default layout; switched on, they are listed as not applied.
  function customLayout(ctx) {
    var o = ctx.order;
    var units = o.length > 3 ? [[o[0]], [o[1]], [o[2], o[3]]] : o.map(function (p) { return [p]; });
    var holds = function (u, p) { return u.indexOf(p) !== -1; };
    var rank = function (u) { return holds(u, 'tune') ? 0 : holds(u, 'bass') ? 1 : 2; };
    var pref = function (u) { return holds(u, 'tune') ? [A, B, C] : holds(u, 'bass') ? [C, B, A] : [B, A, C]; };
    var taken = [false, false, false];
    var ch = {};
    var list = units.map(function (u, i) { return { parts: u, i: i }; });
    list.slice().sort(function (x, y) { return rank(x.parts) - rank(y.parts) || x.i - y.i; }).forEach(function (u) {
      var c = pref(u.parts).filter(function (k) { return !taken[k]; })[0];
      taken[c] = true;
      u.ch = c;
      u.parts.forEach(function (p) { ch[p] = c; });
    });
    var pw = ctx.pw;
    [['bass', 'buzzVoice'], ['bass', 'cleanBuzzShare'], ['bass', 'buzzRestart'], ['bass', 'buzzSweep'], ['bass', 'buzzBeating'], ['bass', 'acid'], ['drums', 'hissOnBass'], ['drums', 'drumsOnBass']].forEach(function (x) {
      if (pw[x[0]][x[1]]) ctx.decisions.push({ part: x[0], what: 'not-applied', way: x[1], why: 'part-order' });
    });
    return { custom: true, units: list, ch: ch, bassChannel: ch.bass, buzzVoice: false, drumsOnBass: false, hissOnBass: false };
  }

  // A part's ask that holds its channel against the part after it in the
  // order: a note held, a buzz, or a tail still at TAIL or louder.
  var sounding = function (x) { return !!x && (x.held || !!x.env || x.level >= TAIL); };

  // The channels under another part order: a part on its own plays as
  // written (the drums with their whole sounds); of two on one channel the
  // first in the order keeps it. Drums first: they take turns with the
  // melodic part as in section 1 (its own switches). A melodic part first:
  // the drums play only where it is not sounding, and a melodic part after
  // it starts its note again once the channel is free.
  function customChannels(ctx, layout, tuneAsks, bassAsks, chordOwner, bassOwner) {
    var len = ctx.length;
    var chans = [null, null, null];
    var asksOf = {
      tune: function (f) { return tuneAsks[f]; },
      bass: function (f) { return bassAsks[f]; },
      chords: function (f) { return chordAsk(ctx, f); }
    };
    var owners = {
      tune: {
        role: 'tune',
        natural: asksOf.tune,
        restart: function (g, age) { return melodicAsk(ctx, ctx.tune, g, age); },
        startOf: function (g) { var i = ctx.tune ? ctx.tune.at[g] : -1; return i < 0 ? null : ctx.tune.notes[i].on; },
        held: function (g) { return heldAt(ctx.tune, g); }
      },
      bass: bassOwner,
      chords: chordOwner
    };
    var drums = drumGroup(ctx, function () { return true; });
    ctx.drumAsked = drums;
    layout.units.forEach(function (u) {
      var c = u.ch;
      if (u.parts.length === 1) {
        chans[c] = fill(len, u.parts[0] === 'drums' ? drums : asksOf[u.parts[0]]);
        return;
      }
      var host = u.parts[0];
      var guest = u.parts[1];
      if (host === 'drums') {
        chans[c] = takeTurns(ctx, owners[guest], drums.count ? drums : null, { attackOnly: ctx.pw.drums.drumsAttackOnly, carryOn: ctx.pw[guest].chordCarriesOn });
      } else if (guest === 'drums') {
        chans[c] = drumsAround(ctx, host, asksOf[host], drums);
      } else {
        var by = function (f) { var x = asksOf[host](f); return sounding(x) ? x : null; };
        chans[c] = takeTurns(ctx, owners[guest], by, { attackOnly: false, carryOn: ctx.pw[guest].chordCarriesOn, by: host });
      }
    });
    for (var c = 0; c < 3; c++) if (!chans[c]) chans[c] = fill(len, function () { return null; });
    return chans;
  }

  // The drums after a melodic part on its channel: a hit plays only where the
  // part is not sounding; a hit the part's note meets is cut there, and one
  // whose first frame finds it sounding is not heard at all (kept 0). Each
  // is listed as a drum-cut for the part order.
  function drumsAround(ctx, host, hostAsk, drums) {
    var out = new Array(ctx.length);
    var lost = -1;
    for (var f = 0; f < ctx.length; f++) {
      var x = hostAsk(f);
      var d = drums(f);
      if (d && d.hit === lost) d = null;
      if (sounding(x)) {
        if (d) {
          ctx.decisions.push({ part: 'drums', what: 'drum-cut', why: 'part-order', by: host, hit: d.hit, drum: d.drum, kept: d.age, of: d.of, at: d.on });
          lost = d.hit;
        }
        out[f] = x;
        continue;
      }
      out[f] = d || x;
    }
    return out;
  }

  // Mute and solo (input.listen) without giving the room away: a channel
  // whose every part heard is silenced is turned to volume 0. The tone, the
  // noise and the buzz stay as planned, so the others sound as they would
  // with it. A channel carrying two parts (a section 4 way) where one is
  // silenced stays heard.
  function silence(ctx, made) {
    made.lanes.forEach(function (l, c) {
      if (!l || !l.split('+').every(function (p) { return ctx.silenced[p]; })) return;
      made.r[8 + c] = 0;
      made.lanes[c] = null;
      made.voices[c] = null;
      made.sources[c] = null;
    });
  }

  // Hiss on top (10): a toneless drum mixed into the Bass's channel while
  // the Bass's tone plays on; the one volume is the louder of the two.
  // `under` is the Bass alone, played instead in a frame where the hiss
  // cannot have the noise generator.
  function hissOnTop(a, h) {
    if (!h) return a;
    if (!a) return h;
    var out = {};
    Object.keys(a).forEach(function (k) { out[k] = a[k]; });
    out.noise = h.noise;
    out.pri = h.pri;
    out.level = Math.max(a.level, h.level);
    // A note holding cells (cellAsk): its volume register at that level, its buzz bit kept.
    if (a.vol !== undefined) out.vol = (a.vol & 0x10) | out.level;
    out.part = a.part + '+' + h.part;
    out.noisePart = h.part;
    out.hit = h.hit;
    out.under = a;
    return out;
  }

  // The buzz voice (04a, when switched on): the Bass as a buzz (a saw in tune
  // with its note, cut at the note's end) under the Chords channel's tone.
  // 08b writes the shape every frame; 08c sweeps the period 12% up and back.
  // `clean` (the way cleanBuzzShare): the tone goes under the buzz only where
  // cleanShare allows it; otherwise the buzz plays alone while the Bass holds
  // its note (the Chords give way to it, the Bass being before them in the
  // order) and the Chords have the channel at their own level where it holds
  // none. Each Bass note's frames of the buzz alone are listed, by why.
  function buzzVoice(ctx, clean) {
    var p = ctx.bass;
    var w = ctx.pw.bass;
    var alone = {};
    var out = fill(ctx.length, function (f) {
      var a = chordAsk(ctx, f);
      var i = p ? p.at[f] : -1;
      if (i < 0 || f >= p.notes[i].off) return a;
      var n = p.notes[i];
      var period = core.envelopePeriodForNote(periodOf(ctx, n.note));
      if (w.buzzSweep) {
        var length = n.off - n.on;
        var half = length / 2;
        var t = f - n.on;
        period = Math.round(period * (1 + SWEEP * (t < half ? t / half : (length - t) / half)));
        ctx.used.buzzSweep = true;
      }
      if (w.buzzRestart) ctx.used.buzzRestart = true;
      ctx.used.buzzVoice = true;
      var under = a && a.tone !== null ? a.tone : null;
      if (clean && under !== null) {
        var share = cleanShare(ctx, under, a.level, period, a.note);
        if (share.tone === null) {
          var key = i + ':' + share.why;
          var run = alone[key] = alone[key] || { note: i, why: share.why, first: f, last: f, count: 0 };
          run.last = f;
          run.count++;
          a = null;
        } else under = share.tone;
        ctx.used.cleanBuzzShare = true;
      }
      return {
        tone: a ? under : null, noise: null, level: 15, env: { period: period, shape: SAW, restart: f === n.on || w.buzzRestart },
        pri: NOISE_RANK.bass, part: (a ? a.part + '+' : '') + 'bass', role: 'bass', note: n.note,
        // Where it came from (the plan's sources): the chord under the buzz, if heard, and the Bass's note.
        src: (a && a.key !== undefined ? a.key + '+' : '') + 'bass:' + n.index
      };
    });
    Object.keys(alone).map(function (k) { return alone[k]; }).sort(function (x, y) { return x.first - y.first; }).forEach(function (r) {
      ctx.decisions.push({ part: 'chords', what: 'buzz-alone', way: 'cleanBuzzShare', why: r.why, bass: p.notes[r.note].index, frames: [r.first, r.last], count: r.count });
    });
    return out;
  }

  // Whether a tone may sound under a saw buzz of envelope period `period`
  // (the way cleanBuzzShare; D0k, 10 December 2026): only as a whole
  // multiple of the buzz's pitch, and only near the level its part asks for.
  // The saw repeats every 16 x period tone-clock steps; a tone of period
  // 16 x period / n (n whole, 1 or more) fits it n times exactly, so the two
  // never drift against each other. The tone takes that exact period where
  // it is a whole number and lies within core.BUZZ_TUNING_CENTS of the
  // note's own (the limit a buzz note is held to), the nearest n tried.
  // The gated buzz is heard as loud as a plain tone at level 13 (n 1 to 6)
  // or 12 (n 7 and up) [C: the AC loudness of a saw gated half on, half
  // off by the tone, against a plain tone at each level, both by the AY's
  // output table, ayumi.js AY_DAC_TABLE: gated 0.317 / 0.324 / 0.310 /
  // 0.300 / 0.290 / 0.286 for n 1 to 6, 0.282 for 7, falling after; level
  // 12 a tone 0.246, 13 0.318, 14 0.403]; the tone part's asked level must
  // be within one volume step of it (one step being the finest change of
  // level the part itself could ask for).
  // -> { tone } with the period to play, or { tone: null, why: 'not-whole' | 'level' }.
  var SHARE_HEARD = [0, 13, 13, 13, 13, 13, 13];
  function cleanShare(ctx, tone, level, period, note) {
    var span = 16 * period;
    var near = Math.max(1, Math.round(span / tone));
    var found = null;
    [near, near - 1, near + 1].forEach(function (n) {
      if (found || n < 1 || span % n) return;
      var t = span / n;
      if (t > 4095) return;
      var own = note === null || note === undefined ? tone : periodOf(ctx, note);
      if (Math.abs(1200 * Math.log(t / own) / Math.LN2) <= core.BUZZ_TUNING_CENTS) found = { n: n, t: t };
    });
    if (!found) return { tone: null, why: 'not-whole' };
    var heard = found.n < SHARE_HEARD.length ? SHARE_HEARD[found.n] : 12;
    if (Math.abs(level - heard) > 1) return { tone: null, why: 'level' };
    return { tone: found.t };
  }

  // Ways 1 and 2 on the chords: which of a chord's notes it plays at a frame.
  // Shared chord notes (13): a note the Tune or the Bass is holding, in any
  // octave, is left out. Doubled notes (2): a note a chord has twice, in any
  // octave, is played once. Each is listed.
  function chordNotesPlan(ctx, tuneAsks, bassAsks, playingClass) {
    var p = ctx.chords;
    var w = ctx.pw.chords;
    var own = [];
    if (p) {
      p.chords.forEach(function (c, i) {
        var seen = [];
        own[i] = [];
        c.notes.forEach(function (m) {
          if (w.doubledNotes && seen.indexOf(m % 12) !== -1) {
            ctx.decisions.push({ part: 'chords', what: 'merged', way: 'doubledNotes', chord: c.index, note: m, with: 'chords' });
            ctx.used.doubledNotes = true;
            return;
          }
          seen.push(m % 12);
          own[i].push(m);
        });
      });
      if (w.sharedChordNotes) {
        p.chords.forEach(function (c, i) {
          own[i].forEach(function (m) {
            var run = null;
            var end = Math.min(c.off, ctx.length);
            for (var f = c.on; f <= end; f++) {
              var withPart = null;
              if (f < end && p.at[f] === i) {
                if (playingClass(tuneAsks[f]) === m % 12) withPart = 'tune';
                else if (playingClass(bassAsks[f]) === m % 12) withPart = 'bass';
              }
              if (run && run.with !== withPart) {
                ctx.decisions.push({ part: 'chords', what: 'shared', way: 'sharedChordNotes', chord: c.index, note: m, with: run.with, frames: [run.from, f - 1] });
                ctx.used.sharedChordNotes = true;
                run = null;
              }
              if (withPart && !run) run = { with: withPart, from: f };
            }
          });
        });
      }
    }
    ctx.chordNotes = function (i, f) {
      var list = own[i];
      if (!w.sharedChordNotes) return list;
      var t = playingClass(tuneAsks[f]);
      var b = playingClass(bassAsks[f]);
      return list.filter(function (m) { return m % 12 !== t && m % 12 !== b; });
    };
  }

  // ---- the Echo ---------------------------------------------------------------
  // The Echo only ever uses room that is left over (section 1). Each note
  // tries the ways in order (section 2): a faded tail (the Tune's channel,
  // then the Chords'), a gap (any channel where its part is silent), the
  // Tune's own rests; then, when switched on, swapping every frame with the
  // Chords (07); and last a hop mid-note. A note may start up to LATE frames
  // late; it keeps its written end and sounds on until the next Echo note
  // starts or its channel is needed again. A note heard for less than half
  // its written length is left out (rule 3.2). Echo notes never overlap one
  // another, so each note's best placement is the best for the whole song
  // (ADR-0014).
  function placeEcho(ctx, chans, tuneAsks, bassAsks, playingClass, layout) {
    var p = ctx.echo;
    var w = ctx.pw.echo;
    var len = ctx.length;
    var summary = { total: 0, placed: 0, leftOut: 0, merged: 0 };
    if (!p) return summary;
    summary.total = p.notes.length;
    // The Tune's and the Chords' channels (A and B in the default layout).
    var tuneCh = layout.ch.tune;
    var chordsCh = layout.ch.chords;
    var heldOn = layout.heldOn;
    var free = {
      // A part faded below TAIL, or silent. The Tune's channel only after its
      // note has ended: the Tune never gives way while it holds a note.
      echoInTails: function (c, f) {
        var o = chans[c][f];
        if (c === tuneCh) return !heldOn(c, f) && (!o || (o.part === 'tune' && o.level < TAIL));
        if (c === chordsCh) return !heldOn(c, f, 'chords') && (!o || (o.part === 'chords' && !o.env && o.level < TAIL));
        return false;
      },
      // A part silent: nothing on the channel, and the Tune or the Bass not holding a note there.
      echoInGaps: function (c, f) { return !chans[c][f] && !heldOn(c, f, 'chords'); },
      // The Tune's own rests: its note has ended, however loud its fade (15).
      echoInTuneRests: function (c, f) { var o = chans[c][f]; return c === tuneCh && !heldOn(c, f) && (!o || o.part === 'tune'); }
    };
    var tails = [tuneCh, chordsCh].filter(function (c, i, a) { return c !== undefined && a.indexOf(c) === i; });
    var channelsOf = { echoInTails: tails, echoInGaps: [A, B, C], echoInTuneRests: tuneCh === undefined ? [] : [tuneCh] };
    var order = ['echoInTails', 'echoInGaps', 'echoInTuneRests'].filter(function (id) { return w[id]; });
    var any = function (c, f) { return order.some(function (id) { return free[id](c, f); }); };
    var runFrom = function (c, s, ok, end) { var f = s; while (f < end && ok(c, f)) f++; return f; };
    var taken = [];     // { note, start, ranges: [[c, from, to]] } or swapped notes
    var swapped = new Uint8Array(len);

    p.notes.forEach(function (n, k) {
      var on = n.on;
      var off = Math.min(n.off, len);
      var end = k + 1 < p.notes.length ? Math.min(p.notes[k + 1].on, len) : len;
      var written = n.off - n.on;
      var base = { part: 'echo', note: n.index };
      if (on >= len) { leave(base, 'no-room', 0); return; }
      // Way 2: an Echo note the Tune (or the Bass) holds for its whole length is played once, by that part.
      if (w.doubledNotes) {
        var by = ['tune', 'bass'].filter(function (name) {
          var asks = name === 'tune' ? tuneAsks : bassAsks;
          for (var f = on; f < off; f++) if (playingClass(asks[f]) !== n.note % 12) return false;
          return true;
        })[0];
        if (by) {
          ctx.decisions.push({ part: 'echo', what: 'merged', way: 'doubledNotes', note: n.index, with: by });
          ctx.used.doubledNotes = true;
          summary.merged++;
          return;
        }
      }
      // Ways 4 to 6: the first placement, in order of way and channel, that
      // keeps the whole note (on time, to its written end); failing that, the
      // one that keeps most of it, the earliest in that order on a tie.
      var best = null;
      search:
      for (var i = 0; i < order.length; i++) {
        var ok = free[order[i]];
        var cs = channelsOf[order[i]];
        for (var j = 0; j < cs.length; j++) {
          for (var s = on; s <= on + LATE && s < off; s++) {
            if (!ok(cs[j], s)) continue;
            var stop = runFrom(cs[j], s, ok, end);
            var cand = { way: order[i], channel: cs[j], start: s, stop: stop, heard: Math.min(stop, off) - s };
            if (s === on && stop >= off) { best = cand; break search; }
            if (!best || cand.heard > best.heard) best = cand;
          }
        }
      }
      if (best && best.heard * 2 >= written) {
        take(n, best.start, [[best.channel, best.start, best.stop]]);
        report(n, best.way, best.channel, best.start, Math.min(best.stop, off), best.heard, null);
        return;
      }
      // Swapping every frame with the Chords (07), when switched on.
      if (w.swapEveryFrame && ctx.chords) {
        for (var f = on; f < end; f++) {
          var o = chans[B][f];
          if (f % 2 === 1 && (!o || (o.part === 'chords' && !o.env)) && melodicAsk(ctx, p, f, f - on)) swapped[f] = 1;
        }
        taken.push({ note: n, start: on, ranges: [], swap: [on, end] });
        ctx.decisions.push({ part: 'echo', what: 'swapped', way: 'swapEveryFrame', note: n.index, channel: B, start: on, late: 0, cut: 0, heard: off - on });
        ctx.used.swapEveryFrame = true;
        summary.placed++;
        return;
      }
      // Way 7, the last resort: start on one channel and hop once to another
      // where the first is needed again.
      if (w.hopMidNote) {
        var hop = null;
        hops:
        for (var c1 = 0; c1 < 3; c1++) {
          for (var s1 = on; s1 <= on + LATE && s1 < off; s1++) {
            if (!any(c1, s1)) continue;
            var g = runFrom(c1, s1, any, end);
            if (g >= off) continue;     // no hop needed: the ways above have this
            for (var c2 = 0; c2 < 3; c2++) {
              if (c2 === c1 || g >= end || !any(c2, g)) continue;
              var h = runFrom(c2, g, any, end);
              var hc = { c1: c1, c2: c2, start: s1, at: g, stop: h, heard: Math.min(h, off) - s1 };
              if (s1 === on && h >= off) { hop = hc; break hops; }
              if (!hop || hc.heard > hop.heard) hop = hc;
            }
          }
        }
        if (hop && hop.heard > (best ? best.heard : 0)) best = { hop: hop, heard: hop.heard };
        if (hop && hop.heard * 2 >= written) {
          take(n, hop.start, [[hop.c1, hop.start, hop.at], [hop.c2, hop.at, hop.stop]]);
          report(n, 'hopMidNote', hop.c1, hop.start, Math.min(hop.stop, off), hop.heard, { at: hop.at, channel: hop.c2 });
          return;
        }
      }
      if (!order.length && !w.hopMidNote && !w.swapEveryFrame) leave(base, 'no-way-on', 0);
      else if (!best) leave(base, 'no-room', 0);
      else leave(base, 'too-short', best.heard);
    });

    function take(n, start, ranges) { taken.push({ note: n, start: start, ranges: ranges }); }
    // stop: where the note's written part stopped being heard.
    function report(n, way, channel, start, stop, heard, hop) {
      var late = start - n.on;
      var d = { part: 'echo', what: hop ? 'hopped' : late ? 'moved' : 'placed', way: way, note: n.index, channel: channel, start: start, late: late, cut: Math.max(0, n.off - stop), heard: heard };
      if (hop) d.hop = hop;
      ctx.decisions.push(d);
      ctx.used[way] = true;
      summary.placed++;
    }
    function leave(base, why, heard) {
      ctx.decisions.push({ part: 'echo', what: 'left-out', note: base.note, why: why, heard: heard });
      summary.leftOut++;
    }

    // The Echo's frames go into the channels. Where its own sound has faded
    // to nothing, the channel's part plays.
    taken.forEach(function (t) {
      t.ranges.forEach(function (r) {
        for (var f = r[1]; f < r[2]; f++) {
          var e = echoAsk(ctx, p, f, f - t.start);
          if (e) chans[r[0]][f] = e;
        }
      });
      if (t.swap) for (var f = t.swap[0]; f < t.swap[1]; f++) if (swapped[f]) chans[B][f] = echoAsk(ctx, p, f, f - t.start);
    });
    // Swapping: the chord pattern moves on only on the Chords' own frames.
    if (swapped.some(function (x) { return x; })) {
      var before = new Int32Array(len + 1);
      for (var f = 0; f < len; f++) before[f + 1] = before[f] + swapped[f];
      for (var g = 0; g < len; g++) {
        var o = chans[B][g];
        if (swapped[g] || !o || o.part !== 'chords') continue;
        chans[B][g] = chordAsk(ctx, g, o.age, o.age - (before[g] - before[g - o.age]));
      }
    }
    return summary;
  }
  // The Echo's note at frame f (10 December 2026): a buzz sound plays its
  // Lite version on every frame, never the buzz, so the one buzz stays the
  // parts' own even where none of them asks for it (as the counter line and
  // Thicken's layer do); any other sound as it is.
  function echoAsk(ctx, p, f, age) {
    var m = melodicAsk(ctx, p, f, age);
    return m && m.env ? m.lite || null : m;
  }

  // ---- The counter line (10 December 2026) -----------------------------------
  // A fifth line of its own notes (a counter-arpeggio answering the lead),
  // made the Echo's way rather than as a fifth part in the part order: a
  // soft part that takes only the room the four parts and the Echo leave.
  // Its rule for room: a note is placed only on a channel free for its whole
  // written length (nothing playing there and no part holding a note), on
  // time and whole, or not at all (`no-room`); the channel the note before
  // had first, then A, B, C. Past its written end it sounds on only while
  // that channel stays free, until the next counter note starts. Tone only:
  // a sound with hiss plays without it and a buzz sound plays its Lite
  // version, so the one noise and the one buzz stay the others' and no
  // other part is made quieter or clashes. The way `counterInGaps` (on the
  // Tune) is off by default: off, every note is left out (`no-way-on`).
  // -> the report's { total, placed, leftOut }, or null without the part
  function placeCounter(ctx, chans, layout) {
    var p = ctx.counter;
    if (!p) return null;
    var len = ctx.length;
    var on = !!(ctx.pw.tune && ctx.pw.tune.counterInGaps);
    var summary = { total: p.notes.length, placed: 0, leftOut: 0 };
    var free = function (c, f) { return !chans[c][f] && !layout.heldOn(c, f); };
    var last = -1;
    p.notes.forEach(function (n, k) {
      var off = Math.min(n.off, len);
      var why = !on ? 'no-way-on' : n.on >= len ? 'no-room' : null;
      var channel = -1;
      if (!why) {
        var tries = last >= 0 ? [last] : [];
        [A, B, C].forEach(function (c) { if (c !== last) tries.push(c); });
        for (var i = 0; i < tries.length && channel < 0; i++) {
          var whole = true;
          for (var f = n.on; f < off && whole; f++) whole = n.played ? (!counterAsk(ctx, p, f, f - n.on) || free(tries[i], f)) : free(tries[i], f) && !!counterAsk(ctx, p, f, f - n.on);
          if (whole) channel = tries[i];
        }
        if (channel < 0) why = 'no-room';
      }
      if (why) {
        ctx.decisions.push({ part: 'counter', what: 'left-out', note: n.index, why: why });
        summary.leftOut++;
        return;
      }
      var end = k + 1 < p.notes.length ? Math.min(p.notes[k + 1].on, len) : len;
      var stop = off;
      while (stop < end && free(channel, stop)) stop++;
      for (var g = n.on; g < stop; g++) {
        var x = counterAsk(ctx, p, g, g - n.on);
        if (x) chans[channel][g] = x;
      }
      ctx.decisions.push({ part: 'counter', what: 'placed', way: 'counterInGaps', note: n.index, channel: channel, start: n.on, heard: off - n.on });
      ctx.used.counterInGaps = true;
      summary.placed++;
      last = channel;
    });
    return summary;
  }
  // The counter line's note at frame f: its sound's tone and level alone (a
  // buzz sound's Lite version), or null where it has no tone or is silent.
  // A note holding cells (or typed by the person) plays as written, never
  // dropped (UIX-026, ruling of 16 December 2026): only the notes the app
  // writes itself keep the tone-only rule.
  function counterAsk(ctx, p, f, age) {
    var m = melodicAsk(ctx, p, f, age);
    var i = p.at[f];
    if (m && i >= 0 && p.notes[i].played) return dressed(m, { pri: -1, role: 'counter', part: 'counter' });
    var x = m && m.env ? m.lite : m;
    if (!x || x.tone === null || x.tone === undefined || !(x.level > 0)) return null;
    return { tone: x.tone, noise: null, level: x.level, env: null, pri: -1, part: 'counter', role: 'counter', held: m.held, note: m.note, age: m.age, key: m.key };
  }

  // ---- Thicken when there is room (SND-019) ---------------------------------
  // A part whose sound is marked gets a second layer: its own sound, tone
  // only (the one noise generator and the one buzz stay where they are; a
  // buzz sound's layer is its Lite version), a few cents higher (at least
  // one period), one volume step quieter. It goes only on a channel where nothing
  // plays at all and no part holds a note, after every part and the Echo
  // have their places, so it never costs a note. Each note's layer starts
  // where the part is first heard on its own channel and stops where that
  // channel is needed again or the next note starts; of the free channels
  // the one that keeps most of it, the first in A, B, C order on a tie. A
  // layer heard for less than half its note is left out (as the Echo's rule
  // 3.2). The Tune's layer is placed first, then the Chords', then the Bass's.
  function thickenParts(ctx, chans, layout) {
    var len = ctx.length;
    var out = {};
    var free = function (c, f) { return !chans[c][f] && !layout.heldOn(c, f); };
    [['tune', layout.ch.tune], ['chords', layout.ch.chords], ['bass', layout.ch.bass]].forEach(function (pair) {
      var role = pair[0];
      var own = pair[1];
      var p = ctx[role];
      if (!p || !p.thicken || own === undefined) return;
      var cents = p.thicken.cents;
      var list = role === 'chords' ? p.chords : p.notes;
      var tally = out[role] = { notes: list.length, thickened: 0, frames: 0 };
      var mainAt = function (f) { var m = chans[own][f]; return m && m.part === role ? m : null; };
      var layerAt = function (f) {
        var m = mainAt(f);
        var x = m && m.env ? m.lite : m;
        if (!x || x.tone === null || x.level - THICKEN_QUIETER <= 0) return null;
        var tone = Math.round(x.tone / Math.pow(2, cents / 1200));
        if (tone >= x.tone) tone = x.tone - 1;
        return { tone: Math.max(1, tone), noise: null, level: x.level - THICKEN_QUIETER, env: null, pri: -1, part: role, role: role, layer: true, held: m.held, note: m.note, age: m.age, layerOf: m.key };
      };
      list.forEach(function (n, k) {
        var end = Math.min(k + 1 < list.length ? list[k + 1].on : len, len);
        var s = n.on;
        while (s < end && !mainAt(s)) s++;
        if (s >= end) { ctx.decisions.push({ part: role, what: 'not-thickened', note: n.index, why: 'not-heard', heard: 0 }); return; }
        var best = null;
        for (var c = 0; c < 3; c++) {
          if (c === own || !free(c, s)) continue;
          var heard = 0;
          var last = -1;
          for (var f = s; f < end && free(c, f); f++) if (layerAt(f)) { heard++; last = f; }
          if (heard && (!best || heard > best.heard)) best = { channel: c, start: s, last: last, heard: heard };
        }
        var written = n.off - n.on;
        if (!best || best.heard * 2 < written) {
          ctx.decisions.push({ part: role, what: 'not-thickened', note: n.index, why: best ? 'too-short' : 'no-room', heard: best ? best.heard : 0 });
          return;
        }
        for (var g = best.start; g <= best.last; g++) { var x = layerAt(g); if (x) chans[best.channel][g] = x; }
        ctx.decisions.push({ part: role, what: 'thickened', note: n.index, channel: best.channel, frames: [best.start, best.last], cents: cents });
        tally.thickened++;
        tally.frames += best.heard;
      });
    });
    return out;
  }

  // ---- registers --------------------------------------------------------------
  // asks: [A, B, C] for one frame (each an ask or null). last: the frame
  // before, for what is not changing. The one noise generator goes to the
  // ask with the highest claim; any other ask for a different period loses
  // its noise this frame. Hiss on top that loses it is not heard: the
  // channel plays its own part as it is. A channel with neither tone, noise
  // nor buzz would hold its volume as a flat level, a click, so it is silent.
  function registers(asks, last, lastEnv, claims, quietBy) {
    var r = new Array(14);
    for (var i = 0; i < 14; i++) r[i] = 0;
    if (last) for (var k = 0; k < 6; k++) r[k] = last[k];
    // The one buzz (section 2): the Bass first, then the Chords, then the
    // Tune, then the Echo; under another part order, the earlier part
    // (claims). A part that loses it plays its sound's Lite version this
    // frame.
    var holder = -1;
    var top = -1;
    asks.forEach(function (a, c) {
      var rank = !a || !a.env ? -1 : claims ? claims.buzz(a) : has(BUZZ_RANK, a.role) ? BUZZ_RANK[a.role] : 0;
      if (rank > top) { top = rank; holder = c; }
    });
    var holderAsk = holder >= 0 ? asks[holder] : null;
    var lite = [];
    asks = asks.map(function (a, c) {
      if (!a || !a.env || c === holder) return a;
      var entry = { channel: c, part: a.role, to: holderAsk.role };
      // The scene's features the Lite version does not play (SND-028).
      // (Compared where the Lite version sounds; silent, it plays nothing.)
      var lost = !a.lite ? [] : (a.features || []).filter(function (x) { return !a.lite.features || a.lite.features.indexOf(x) === -1; });
      if (lost.length) entry.lost = lost;
      lite.push(entry);
      return a.lite || null;
    });
    var noise = null;
    var best = -2;
    var winner = null;
    asks.forEach(function (a) {
      if (!a || a.noise === null) return;
      var claim = claims ? claims.noise(a) : a.pri;
      if (claim > best) { best = claim; noise = a.noise; winner = a; }
    });
    var lost = [];
    asks.forEach(function (a, c) {
      if (a && a.noise !== null && a.noise !== noise) lost.push({ channel: c, part: a.noisePart || a.part, to: winner.noisePart || winner.part, hit: a.hit, toHit: winner.hit });
    });
    // A melodic note's own hiss lost this frame: its ask's, or under hiss on
    // top the Bass's own, which the drum's hiss stands in for or which
    // plays without the noise (whole-note hiss).
    var hissLost = [];
    var hissHeard = [];
    asks.forEach(function (a) {
      var own = !a ? null : a.hit === undefined ? a : a.under || null;
      if (!own || !own.key || own.noise === null) return;
      if (own.noise !== noise) hissLost.push({ key: own.key, to: winner.noisePart || winner.part });
      else hissHeard.push(own.key);
    });
    asks = asks.map(function (a) { return a && a.under && a.noise !== noise ? a.under : a; });
    // Every heard sound's buzz offset (SND-028), added to the one buzz period.
    // A channel sounding at level 0 adds its own as well (quietBy, ruled 9 December 2026).
    var buzzBy = quietBy || 0;
    asks.forEach(function (a) { if (a && a.buzzBy) buzzBy += a.buzzBy; });
    var mixer = 0;
    var env = null;
    var lanes = [null, null, null];
    var voices = [null, null, null];
    var sources = [null, null, null];
    asks.forEach(function (a, c) {
      var tone = a ? a.tone : null;
      var hasNoise = !!a && a.noise !== null && a.noise === noise;
      if (a && tone === null && !hasNoise && !a.env && !a.levelOnly) a = null;
      // A note holding cells writes its tone period with its tone off, and
      // its volume register as its cells give it (cellAsk).
      var written = a && a.period !== undefined ? a.period : tone;
      if (written !== null) { r[2 * c] = written & 0xFF; r[2 * c + 1] = written >> 8; }
      if (tone === null) mixer |= 1 << c;
      if (!hasNoise) mixer |= 8 << c;
      if (a && a.env) { r[8 + c] = a.vol !== undefined ? a.vol : 0x10; env = a.env; } else r[8 + c] = a ? (a.vol !== undefined ? a.vol : a.level) : 0;
      lanes[c] = a ? a.part : null;
      // The note heard: frames since it started (a note restarted when it
      // takes turns starts again), its pitch, and whether it is Thicken's
      // second layer.
      voices[c] = a ? { age: a.age === undefined ? null : a.age, note: a.note === undefined ? null : a.note, layer: !!a.layer } : null;
      sources[c] = a ? sourceOf(a) : null;
    });
    r[6] = noise === null ? (last ? last[6] : 0) : noise;
    r[7] = mixer;
    var kept = null;
    if (env) {
      kept = { role: holderAsk ? holderAsk.role : null, shape: env.shape };
      if (env.last) kept.last = true;
      // A buzz that changes hands, or comes back after a frame without it, starts again.
      var again = !lastEnv || lastEnv.role !== kept.role || lastEnv.shape !== kept.shape;
      // A note holding cells restarts its buzz only where its cells write the
      // shape, as on the chip, or where it takes the buzz from another part.
      if (env.writes !== undefined) again = !!lastEnv && lastEnv.role !== kept.role;
      var period = buzzBy ? (env.period + buzzBy) & 0xffff : env.period;
      // A note holding cells writes the shape as its cells write it.
      var shape = env.writes !== undefined && env.writes !== 0xFF ? env.writes : core.buzzWrittenShape(env.shape);
      r[11] = period & 0xFF; r[12] = period >> 8; r[13] = env.restart || again ? shape : 0xFF;
    } else {
      r[11] = last ? last[11] : 0; r[12] = last ? last[12] : 0; r[13] = 0xFF;
    }
    return { r: r, lanes: lanes, voices: voices, sources: sources, lost: lost, lite: lite, hissLost: hissLost, hissHeard: hissHeard, env: kept };
  }
  // Where the sound an ask plays came from (the plan's sources; every
  // display edits every song, docs/design/every-view.md 1.2): the input's
  // key of the written thing heard, 'tune:3' (the fourth note of the
  // input's Tune), 'chords:2', 'bass:0', 'echo:4', 'counter:1', 'drums:7'
  // (the eighth hit of the input, a roll's quick hit included),
  // 'thicken:tune:3' (Thicken's layer of that note); two joined by '+'
  // where one channel carries two (hiss on top, the buzz voice). Read only
  // for the sources: nothing heard depends on it.
  function sourceOf(a) {
    if (a.src !== undefined) return a.src;
    if (a.layerOf !== undefined) return 'thicken:' + a.layerOf;
    var hit = a.hit !== undefined ? 'drums:' + a.hit : null;
    if (a.key !== undefined) return hit ? a.key + '+' + hit : a.key;
    return hit;
  }

  // ---- a buzz that ends at the low point of its wave (buzz.endLow) ---------
  // A buzz cut at a note's end stops wherever its wave is: a triangle (its
  // tone off) cut near the top of its wave drops from full to silence at
  // once, a click the held note never makes (measured 9 December
  // 2026). For a sound marked endLow the note's last buzz frame plays at
  // the buzz period that brings the wave to its lowest step just as the
  // frame ends, so the cut that follows is silent; no frame is added and
  // no level is lowered. The chip's envelope steps once every `period`
  // ticks of the clock over 8, 32 steps a ramp (the engine's count; the
  // chip's 16 levels are its pairs), from the frame its shape was written.
  var ENV_DOWN = 0, ENV_UP = 1, ENV_BOTTOM = 2, ENV_TOP = 3;
  var ENV_HALVES = [
    [ENV_DOWN, ENV_BOTTOM], [ENV_DOWN, ENV_BOTTOM], [ENV_DOWN, ENV_BOTTOM], [ENV_DOWN, ENV_BOTTOM],
    [ENV_UP, ENV_BOTTOM], [ENV_UP, ENV_BOTTOM], [ENV_UP, ENV_BOTTOM], [ENV_UP, ENV_BOTTOM],
    [ENV_DOWN, ENV_DOWN], [ENV_DOWN, ENV_BOTTOM], [ENV_DOWN, ENV_UP], [ENV_DOWN, ENV_TOP],
    [ENV_UP, ENV_UP], [ENV_UP, ENV_TOP], [ENV_UP, ENV_DOWN], [ENV_UP, ENV_BOTTOM]
  ];
  // The envelope as its shape is written: { shape, half, step (0 to 31), count }.
  function envWritten(shape) {
    var x = { shape: shape & 15, half: 0, step: 0, count: 0 };
    envHalf(x);
    return x;
  }
  function envHalf(x) {
    var act = ENV_HALVES[x.shape][x.half];
    x.step = act === ENV_DOWN || act === ENV_TOP ? 31 : 0;
  }
  // The envelope after `ticks` ticks at `period`.
  function envRun(x, period, ticks) {
    var first = x.count + 1 >= period ? 1 : period - x.count;
    var k = ticks >= first ? 1 + Math.floor((ticks - first) / period) : 0;
    x.count = k ? ticks - first - (k - 1) * period : x.count + ticks;
    // A repeating shape repeats every 64 steps; any other holds within 64.
    var shape = x.shape;
    k = shape === 8 || shape === 10 || shape === 12 || shape === 14 ? k % 64 : Math.min(k, 64);
    // The k steps a ramp at a time (the same as one step at a time): a ramp
    // runs to its end, then the next half starts; a held half holds.
    while (k > 0) {
      var act = ENV_HALVES[shape][x.half];
      var room;
      if (act === ENV_UP) room = 31 - x.step;
      else if (act === ENV_DOWN) room = x.step;
      else break;
      if (k <= room) { x.step += act === ENV_UP ? k : -k; break; }
      k -= room + 1;
      x.half ^= 1;
      envHalf(x);
    }
    return x;
  }
  var envCopy = function (x) { return { shape: x.shape, half: x.half, step: x.step, count: x.count }; };
  // The ticks of frame h of a block, as whole ticks of the running clock.
  var frameTicks = function (ctx, h) { var t = ctx.clock / 8 / ctx.rate; return Math.round((h + 1) * t) - Math.round(h * t); };
  // How far a frame's buzz period may move from the one asked: a PT3
  // sample line moves the envelope period by -16 to 15 from its start
  // (pt3-spec 3), so every export holds the ending exactly.
  var LOW_END_MOVES = [-16, 15];
  // How many of the note's last frames may move [M: 9 December 2026, the 19
  // marked sounds at every third note of their ranges held 40 to 47 frames
  // on the 128K: with 3, 1,286 of 1,352 ends make no step over 1.2 times
  // the held wave's (before, none moving: 527 over); the rest are the lowest
  // notes, where a move of 16 changes the period least, a chord pattern
  // moving the buzz every frame, and a tone tail's own start].
  var LOW_END_FRAMES = 3;
  // Note ends kept between plans (lowEnd): at most this many, then all let go [A: the first starter's whole song
  // has tens of buzz ends; a song of thousands of notes plans in pieces of this].
  var LOW_END_KEPT = 4096;
  var lowEndKept = new Map();
  var lowEndSearched = 0;
  // The chip's level (0 to 15) a step of the envelope plays at.
  var envLevel = function (step) { return step >> 1; };
  // Frame h's registers r, the note's last buzz frame. Its buzz period, and
  // where that is not enough the one or two frames' before it, move within
  // LOW_END_MOVES so the wave ends the frame on the chip's level 0, else as
  // low as it can: the fewest frames moved, then the smallest moves.
  // Only frames of this block after the shape was written, with the buzz
  // heard and no noise on the channel, move (a PT3 line with noise cannot
  // move the envelope); nothing moves where the shape was written before
  // the block.
  function lowEnd(ctx, frames, r, h) {
    var frameAt = function (f) { return f === h ? r : frames[f]; };
    var from = h;
    while (from >= 0 && frameAt(from)[13] === 0xff) from--;
    if (from < 0) return;
    var channel = [0, 1, 2].filter(function (c) { return (r[8 + c] & 0x10) !== 0; });
    var movable = function (f) {
      var x = frameAt(f);
      return f > from && channel.every(function (c) { return (x[8 + c] & 0x10) !== 0 && (x[7] & (8 << c)) !== 0; }) && (x[11] | (x[12] << 8)) === (r[11] | (r[12] << 8));
    };
    var periodAt = function (f) { var x = frameAt(f); return x[11] | (x[12] << 8); };
    var most = 0;
    while (most < LOW_END_FRAMES && movable(h - most)) most++;
    var start = envWritten(frameAt(from)[13]);
    var asked = r[11] | (r[12] << 8);
    // The moves tried, smallest first: 0, -1, 1, -2, 2, ... within LOW_END_MOVES.
    var moves = [];
    for (var d = 0; d <= Math.max(-LOW_END_MOVES[0], LOW_END_MOVES[1]); d++) {
      [-d, d].forEach(function (v) { if (v >= LOW_END_MOVES[0] && v <= LOW_END_MOVES[1] && moves.indexOf(v) === -1 && asked + v >= 1 && asked + v <= 65535) moves.push(v); });
    }
    // Best: the lowest level, then the smallest largest move (a bend of the
    // buzz's pitch for a frame or three), then the fewest frames moved.
    // The ending depends only on the envelope as the shape was written, each frame's period and length from
    // there to the note's end, the period asked and how many frames may move: kept by those, so a song planned
    // again after a change (UIX-024) does not search its unchanged notes again.
    var key = [start.shape, start.half, start.step, start.count, asked, most].join(',');
    for (var k = from; k <= h; k++) key += ';' + periodAt(k) + ':' + frameTicks(ctx, k);
    var kept = lowEndKept.get(key);
    if (!kept) {
      kept = lowEndSearch(ctx, frameAt, periodAt, from, h, most, start, asked, moves);
      if (lowEndKept.size >= LOW_END_KEPT) lowEndKept.clear();
      lowEndKept.set(key, kept);
    }
    kept.forEach(function (p, i) {
      var x = frameAt(h + 1 - kept.length + i);
      x[11] = p & 0xff; x[12] = p >> 8;
    });
  }
  // The search itself: the periods of the last frames moved, the first of them first ([] where none moves).
  function lowEndSearch(ctx, frameAt, periodAt, from, h, most, start, asked, moves) {
    lowEndSearched += 1;
    var moved = [];
    var scratch = { shape: 0, half: 0, step: 0, count: 0 };
    var best = { level: 99, most: 0, moved: [] };
    var better = function (level, big, n) {
      return level < best.level || (level === best.level && (big < best.most || (big === best.most && n < best.moved.length)));
    };
    for (var m = 0; m <= most; m++) {
      // The envelope at the start of the first frame that may move (at
      // the end of the note where none moves).
      var x = envCopy(start);
      for (var f = from; f <= h - m; f++) envRun(x, periodAt(f), frameTicks(ctx, f));
      if (m === 0) {
        if (better(envLevel(x.step), 0, 0)) best = { level: envLevel(x.step), most: 0, moved: [] };
        continue;
      }
      search(x, h + 1 - m, 0, 0);
    }
    // The same order and the same choice as trying every list of moves, with nothing made per try: the moves
    // so far are in `moved` (depth of them), and the last frame's envelope is run on one scratch copy.
    function search(x, f, depth, big) {
      var ticks = frameTicks(ctx, f);
      for (var i = 0; i < moves.length; i++) {
        var d = moves[i];
        var b = Math.max(big, Math.abs(d));
        // No smaller largest move is left for a level 0 already found.
        if (best.level === 0 && b > best.most) break;
        moved[depth] = asked + d;
        if (f < h) { search(envRun(envCopy(x), asked + d, ticks), f + 1, depth + 1, b); continue; }
        scratch.shape = x.shape; scratch.half = x.half; scratch.step = x.step; scratch.count = x.count;
        var level = envLevel(envRun(scratch, asked + d, ticks).step);
        if (better(level, b, depth + 1)) best = { level: level, most: b, moved: moved.slice(0, depth + 1) };
      }
    }
    return best.moved;
  }

  // Whole-note hiss (D0k, 8 December 2026): an ask of a note decided
  // hissless (hissless[key] set) without its noise, its Lite version too;
  // under hiss on top, the Bass's own ask beneath.
  function withoutHiss(a, hissless) {
    if (!a) return a;
    var x = a;
    var copy = function () { if (x === a) { x = {}; Object.keys(a).forEach(function (k) { x[k] = a[k]; }); } };
    if (a.key && a.hit === undefined && has(hissless, a.key)) {
      copy();
      x.noise = null;
      if (a.lite) x.lite = withoutHiss(a.lite, hissless);
    }
    if (a.under && a.under.key && has(hissless, a.under.key)) {
      copy();
      x.under = withoutHiss(a.under, hissless);
    }
    return x;
  }

  // Each note that plays without its hiss, named: { part, what: 'no-hiss',
  // note (its index in the input), frames (its first and last), to (the
  // part that held the noise), cut (the frames of hiss it would still have
  // had: 0 where the other part took all of it anyway) }, in the order
  // they start.
  function wholeNoteHiss(ctx, hissless) {
    var out = [];
    Object.keys(hissless).forEach(function (key) {
      var at = key.indexOf(':');
      var part = key.slice(0, at);
      var index = Number(key.slice(at + 1));
      var p = ctx[part];
      var list = !p ? [] : part === 'chords' ? p.chords : p.notes;
      var n = list.filter(function (x) { return x.index === index; })[0];
      if (n) out.push({ part: part, what: 'no-hiss', note: index, frames: [n.on, n.off - 1], to: hissless[key].to, cut: hissless[key].cut });
    });
    out.sort(function (x, y) { return x.frames[0] - y.frames[0] || x.note - y.note; });
    out.forEach(function (d) { ctx.decisions.push(d); });
  }

  // Frames listed one by one, as runs: { part, what, channel, frames, to }.
  function runsOf(list, what) {
    var open = {};
    var runs = [];
    list.forEach(function (l) {
      var key = l.channel + ':' + l.part + ':' + l.to;
      var r = open[key];
      var more = function (run) {
        // A feature its Lite version does not play (SND-028), on any frame of the run.
        (l.lost || []).forEach(function (x) { run.lost = run.lost || []; if (run.lost.indexOf(x) === -1) run.lost.push(x); });
      };
      if (r && r.frames[1] === l.frame - 1) { r.frames[1] = l.frame; more(r); return; }
      r = { part: l.part, what: what, channel: l.channel, frames: [l.frame, l.frame], to: l.to };
      more(r);
      open[key] = r;
      runs.push(r);
    });
    return runs;
  }

  // Every frame a part lost the noise generator, as runs of frames.
  function lostNoise(ctx, lost) {
    var open = {};
    var runs = [];
    lost.forEach(function (l) {
      var key = l.channel + ':' + l.part + ':' + l.to;
      var r = open[key];
      if (r && r.frames[1] === l.frame - 1) { r.frames[1] = l.frame; return; }
      r = { part: l.part, what: 'lost-noise', channel: l.channel, frames: [l.frame, l.frame], to: l.to };
      open[key] = r;
      runs.push(r);
    });
    runs.forEach(function (r) { ctx.decisions.push(r); });
  }

  // Rule 3.1: a Tune or Bass note is never dropped. Should a way switched on
  // in Pro view take one away entirely, the planner names it as a place for
  // a suggestion (four-parts.md section 3) instead of dropping it silently.
  function suggestions(ctx, lanes, tuneAsks, bassAsks, layout) {
    var out = [];
    [['tune', layout.ch.tune, tuneAsks], ['bass', layout.ch.bass, bassAsks]].forEach(function (x) {
      var p = ctx[x[0]];
      if (!p || x[1] === undefined) return;
      p.notes.forEach(function (n) {
        var sounds = false;
        var heard = false;
        for (var f = n.on; f < Math.min(n.off, ctx.length); f++) {
          if (x[2][f] && p.at[f] >= 0 && p.notes[p.at[f]] === n) sounds = true;
          if (lanes[f][x[1]] && lanes[f][x[1]].split('+').indexOf(x[0]) !== -1) { heard = true; break; }
        }
        if (sounds && !heard) out.push({ part: x[0], note: n.index, why: 'not-heard' });
      });
    });
    return out;
  }

  // Which channel each of the planner's channels is played on (EDT-028,
  // 13 December 2026): input.channels, [a, b, c], is a way of putting A, B and
  // C in order (a whole turn of the three: [0, 1, 2] is as planned). The
  // planner lays the parts out as above, then every register that belongs to a
  // channel (its tone, its volume and its mixer bits) and every lane, voice
  // and decision moves to the channel it is given, so the music is the same
  // notes on a different side of the stereo picture. Without it, nothing here
  // runs and a song is planned as before.
  function placeOnChannels(r, to) {
    var back = [0, 0, 0];
    to.forEach(function (p, c) { back[p] = c; });
    var at = function (list) { return [list[back[0]], list[back[1]], list[back[2]]]; };
    r.frames = r.frames.map(function (f) {
      var o = f.slice();
      for (var p = 0; p < 3; p++) {
        var c = back[p];
        o[2 * p] = f[2 * c];
        o[2 * p + 1] = f[2 * c + 1];
        o[8 + p] = f[8 + c];
      }
      var mix = f[7];
      var m = mix & 0xC0;
      for (var q = 0; q < 3; q++) {
        var w = back[q];
        m |= ((mix >> w) & 1) << q;
        m |= ((mix >> (3 + w)) & 1) << (3 + q);
      }
      o[7] = m;
      return o;
    });
    r.lanes = r.lanes.map(at);
    if (r.voices) r.voices = r.voices.map(function (v) { return v ? at(v) : v; });
    if (r.sources) r.sources = r.sources.map(at);
    var mapped = function (c) { return typeof c === 'number' && to[c] !== undefined ? to[c] : c; };
    r.report.decisions = r.report.decisions.map(function (d) {
      if (d.channel === undefined && !d.hop) return d;
      var o = {};
      Object.keys(d).forEach(function (k) { o[k] = d[k]; });
      if (o.channel !== undefined) o.channel = mapped(o.channel);
      if (o.hop) o.hop = { at: o.hop.at, channel: mapped(o.hop.channel) };
      return o;
    });
    return r;
  }

  function plan(input) {
    var r = planAsLaid(input);
    var to = input && input.channels;
    if (to === undefined) return r;
    if (!Array.isArray(to) || to.length !== 3 || [0, 1, 2].some(function (c) { return to.indexOf(c) === -1; })) fail('channels must be A, B and C in some order, as 0, 1 and 2');
    if (to[0] === 0 && to[1] === 1 && to[2] === 2) return r;
    return placeOnChannels(r, to);
  }

  allocator.plan = plan;
  // A plan's `ends` alone, without planning the frames (SND-028, job 4):
  // the Tune's and the Bass's last notes as plan(input).ends gives them,
  // for a block-by-block plan to work out the next block's `before`.
  allocator.partEnds = function (input) {
    if (!input || typeof input !== 'object') fail('needs an input');
    if (!(core.machines.chipClock(input.machine) > 0)) fail('machine must be one of ' + plannable());
    if (!isInt(input.length, 1, 1e7)) fail('length must be a whole number of frames, 1 or more');
    var parts = input.parts || {};
    var ctx = {
      clock: input.clock === undefined ? core.machines.chipClock(input.machine) : input.clock,
      detune: typeof input.detune === 'number' && isFinite(input.detune) ? input.detune : 0,
      length: input.length
    };
    ctx.tune = melodicPart(parts.tune, 'tune', ctx.length);
    ctx.bass = melodicPart(parts.bass, 'bass', ctx.length);
    return endsOf(ctx);
  };
  allocator.share = share;
  // For the tests: how many note ends were searched (not found kept); reset (true) also lets the kept ones go.
  allocator.lowEndStats = function (reset) {
    if (reset) { lowEndSearched = 0; lowEndKept.clear(); }
    return { searched: lowEndSearched, kept: lowEndKept.size };
  };
  allocator.waysFor = waysFor;
  allocator.WAYS = core.PLANNER_WAYS;
})();
