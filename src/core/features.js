// SPDX-License-Identifier: GPL-3.0-or-later
// The song features whose code loads on first use (ruled 9 December 2026):
// sound lanes (SND-027), moves (EDT-021), extra columns (EDT-022) and the
// virtual channel (UIX-025), and the scene's features (SND-028: a part's
// note's tone slide, portamento, base noise, buzz slide, on/off, sound and
// pattern start; a part's sound's tone slide, volume slide, tone and
// noise or buzz offsets). Their code is the group
// App.files.onDemand.features, loaded before the first plan of a song that
// uses them: on open (core.readProjectReady) and on first use (App.load
// loads it with every group whose screens or writers make or read them,
// App.files.withFeatures). Here stays only
// what every song needs at start-up: whether a song uses them, the answers
// a song without them gives, and each channel's side.
//
//   core.usesFeatureCode(song) -> true when the song needs the group
//   core.planUsesFeatureCode(input) -> the same for a planner input
//   core.featureCodeLoaded() -> true once every file of the group has run
//   core.needFeatureCode(uses, what) -> throws, naming the group, where
//     `uses` is true and the code has not loaded: playing, planning or
//     checking such a song never falls back to wrong frames
//   core.loadFeatureCode(song) -> a promise kept once the song can be
//     played (at once for a song that does not use them)
'use strict';
(function () {
  var App = window.App = window.App || {};
  var core = App.core = App.core || {};
  var isObject = core.small.isObject;
  var FILES = ['lanes', 'moves', 'columns', 'virtual', 'scene', 'scenePlan'];

  // ---- sound lanes (the rest in sound-lanes.js)
  // An instrument made of lanes: held as stored (FMT-032), its label names
  // the lane editor; held as the editors hold it, it has lanes.
  function isLaneSound(sound) {
    if (!sound) return false;
    if (isObject(sound.labels) && sound.labels.editor !== undefined) return sound.labels.editor === 'lanes';
    return sound.lanes !== undefined;
  }
  // Whether any step of the instrument sounds the buzz: its switches lane,
  // in either shape (the form's switches name it buzz, as a lane sound's).
  function soundUsesBuzz(sound) {
    if (!sound) return false;
    if (sound.lanes !== undefined) {
      var sw = sound.lanes.switches;
      return !!sw && sw.steps.some(function (s) { return !!s.buzz; });
    }
    return (sound.frames || []).some(function (f) { return f.env; });
  }
  // Whether any step of the instrument sounds the noise: its switches lane,
  // in either shape, as soundUsesBuzz reads the buzz.
  function soundUsesNoise(sound) {
    if (!sound) return false;
    if (sound.lanes !== undefined) {
      var sw = sound.lanes.switches;
      return !!sw && sw.steps.some(function (s) { return !!s.noise; });
    }
    return (sound.frames || []).some(function (f) { return f.noise; });
  }
  function lanePositions() { return [0, 0, 0, 0, 0, 0]; }

  // ---- moves (the rest in moves.js): the four effects and their targets,
  // and a channel's move state stepped on (moves.js starts one).
  var MOVE_EFFECTS = Object.freeze({ vibrato: 'note', buzzVibrato: 'buzz', move: 'note', buzzMove: 'buzz' });
  function moveStep(state) { return state ? state.steps[state.pos] : 0; }
  function moveOn(state) {
    if (!state) return;
    state.count += 1;
    if (state.count < state.frames) return;
    state.count = 0;
    if (state.pos < state.steps.length - 1) state.pos += 1;
    else if (state.loop >= 0) state.pos = state.loop;
  }
  function usesMoves(song) {
    var moving = function (c) { return !!c && Array.isArray(c.effects) && c.effects.some(function (e) { return !!e && MOVE_EFFECTS[e.type] !== undefined; }); };
    return (song.patterns || []).some(function (p) {
      if (!p) return false;
      // A part note's own cells (UIX-026) carry effects as a cell does.
      var parts = isObject(p.parts) ? p.parts : {};
      if (Object.keys(parts).some(function (k) { return Array.isArray(parts[k]) && parts[k].some(function (n) { return isObject(n) && Array.isArray(n.cells) && n.cells.some(moving); }); })) return true;
      return core.songChips.someCells(p, function (list) { return Array.isArray(list) && list.some(moving); });
    });
  }
  // A move kept on a part's sound (its Lite version and ranges included) or
  // on a part's note or chord.
  // The settings of a sound a song stores (its labels where it is the
  // written lane form, FMT-032); null where it cannot be read (the song
  // check says why).
  function settingsOf(x) {
    if (!App.core.soundForm) return x;
    try { return App.core.soundForm.settingsOf(x); } catch { return null; }
  }
  function soundHasMove(s) {
    if (!isObject(s)) return false;
    if (s.move !== undefined || soundHasMove(s.lite)) return true;
    return Array.isArray(s.ranges) && s.ranges.some(function (r) { return isObject(r) && soundHasMove(r.sound); });
  }
  function partsUseMoves(song) {
    var sounds = core.partSoundsOf(song);
    if (Object.keys(sounds).some(function (k) { return isObject(sounds[k]) && soundHasMove(settingsOf(sounds[k].sound)); })) return true;
    return (song.patterns || []).some(function (p) {
      var parts = p && p.parts;
      if (!isObject(parts)) return false;
      return Object.keys(parts).some(function (k) {
        return Array.isArray(parts[k]) && parts[k].some(function (n) { return isObject(n) && n.move !== undefined; });
      });
    });
  }

  // ---- extra columns (the rest in columns.js)
  // song.extraColumns names each channel by its address (FMT-030); ci is
  // the channel's position, turned into its address by the accessors.
  function extraCount(song, ci) {
    var S = core.songChips;
    if (!song || !S.isMap(song.extraColumns) || !(ci >= 0)) return 0;
    return song.extraColumns[S.addressOf(ci)] | 0;
  }
  function hasExtraColumns(song) {
    var m = song && song.extraColumns;
    return !!(core.songChips.isMap(m) && Object.keys(m).some(function (a) { return m[a] > 0; }));
  }

  // ---- the virtual channel (the rest in virtual.js)
  function patternHasVirtualNotes(pattern) {
    var list = pattern ? core.songChips.cellsAt(pattern, core.songChips.VIRTUAL) : null;
    return !!list && list.some(function (c) { return c !== null && c !== undefined; });
  }
  function hasVirtualNotes(song) {
    if (!song || !Array.isArray(song.patterns)) return false;
    return (song.positions || []).some(function (pi) { return patternHasVirtualNotes(song.patterns[pi]); });
  }

  // ---- each channel's side from the song's spread, and the order the
  // channels are heard in (the grid's As heard order)
  var SIDES = {
    ACB: ['left', 'right', 'centre'],
    ABC: ['left', 'centre', 'right'],
    MONO: ['centre', 'centre', 'centre']
  };
  var PLACE = { left: 0, centre: 1, right: 2 };
  function stereoName(song) { return (song && song.target && song.target.stereo) || core.DEFAULT_STEREO || 'ACB'; }
  // Each channel's side, chip by chip: 'left', 'centre' or 'right'.
  function channelSides(song) {
    var one = SIDES[stereoName(song)] || SIDES.ACB;
    var chips = song && song.target ? song.target.chips : 1;
    var out = [];
    for (var i = 0; i < chips; i++) out = out.concat(one);
    return out;
  }
  // The chip's channels left to right as the speakers play them (chip
  // order where two share a place, as in mono), chip by chip.
  function heardOrder(song) {
    var sides = channelSides(song);
    var out = [];
    for (var base = 0; base < sides.length; base += 3) {
      var three = [base, base + 1, base + 2].filter(function (c) { return c < sides.length; });
      three.sort(function (a, b) { return (PLACE[sides[a]] - PLACE[sides[b]]) || (a - b); });
      out = out.concat(three);
    }
    return out;
  }

  // ---- the scene's features (the rest in scene.js and scene-plan.js)
  var SCENE_NOTE = ['toneSlide', 'portamento', 'buzzSlide', 'onOff', 'soundFrom', 'patternFrom', 'baseNoise'];
  var sceneNote = function (n) { return isObject(n) && SCENE_NOTE.some(function (k) { return n[k] !== undefined; }); };
  function sceneSound(s) {
    if (!isObject(s)) return false;
    if (s.toneSlide !== undefined || s.volumeSlide !== undefined || s.toneOffsets !== undefined || s.noiseBuzzOffsets !== undefined || sceneSound(s.lite)) return true;
    return Array.isArray(s.ranges) && s.ranges.some(function (r) { return isObject(r) && sceneSound(r.sound); });
  }
  function usesScene(song) {
    var sounds = core.partSoundsOf(song);
    if (Object.keys(sounds).some(function (k) { return k !== 'drums' && isObject(sounds[k]) && sceneSound(settingsOf(sounds[k].sound)); })) return true;
    return (song.patterns || []).some(function (p) {
      var parts = p && p.parts;
      return isObject(parts) && Object.keys(parts).some(function (k) { return k !== 'drums' && Array.isArray(parts[k]) && parts[k].some(sceneNote); });
    });
  }

  // A palette sound (EDT-027) carrying a move or a scene feature: a note may play in it.
  function paletteUsesFeatures(song) {
    var all = isObject(song.palette) && Array.isArray(song.palette.sounds) ? song.palette.sounds : [];
    return all.some(function (e) { return isObject(e) && e.kind === 'tone' && (soundHasMove(settingsOf(e.sound)) || sceneSound(settingsOf(e.sound))); });
  }

  // ---- whether the group is needed, and loading it
  function usesFeatureCode(song) {
    if (!isObject(song)) return false;
    if (Array.isArray(song.moves) && song.moves.length) return true;
    if (Array.isArray(song.samples) && song.samples.some(function (s) { return isObject(s) && isLaneSound(s); })) return true;
    if (hasExtraColumns(song) || hasVirtualNotes(song)) return true;
    return usesMoves(song) || partsUseMoves(song) || usesScene(song) || paletteUsesFeatures(song);
  }
  // A planner input: a part's sound or its notes (or chords) carrying a
  // move or a scene feature, or a glide or slide from the block before.
  function planUsesFeatureCode(input) {
    var parts = isObject(input) && isObject(input.parts) ? input.parts : {};
    return Object.keys(parts).some(function (k) {
      var p = parts[k];
      if (!isObject(p)) return false;
      var scene = k !== 'drums';
      if (soundHasMove(p.sound) || (scene && sceneSound(p.sound))) return true;
      if (scene && isObject(p.before) && (p.before.porta || p.before.toneSlide)) return true;
      var list = Array.isArray(p.notes) ? p.notes : Array.isArray(p.chords) ? p.chords : [];
      return list.some(function (n) { return isObject(n) && (n.move !== undefined || (scene && sceneNote(n)) || (isObject(n.sound) && (soundHasMove(n.sound) || sceneSound(n.sound)))); });
    });
  }
  function featureCodeLoaded() {
    var loaded = core.featureFiles || {};
    return FILES.every(function (f) { return loaded[f] === true; });
  }
  function needFeatureCode(uses, what) {
    if (uses && !featureCodeLoaded()) {
      throw new Error((what || 'the song') + ' uses sound lanes, moves, extra columns, the virtual channel or the scene features, whose code (the features group) has not loaded yet');
    }
  }
  function loadFeatureCode(song) {
    if (featureCodeLoaded() || (song !== undefined && !usesFeatureCode(song))) return Promise.resolve();
    if (!App.load) return Promise.reject(new Error('the features group cannot be loaded here'));
    return App.load('features');
  }

  core.isLaneSound = isLaneSound;
  core.soundUsesBuzz = soundUsesBuzz;
  core.soundUsesNoise = soundUsesNoise;
  core.lanePositions = lanePositions;
  core.MOVE_EFFECTS = MOVE_EFFECTS;
  core.moveStep = moveStep;
  core.moveOn = moveOn;
  core.usesMoves = usesMoves;
  core.partsUseMoves = partsUseMoves;
  core.extraCount = extraCount;
  core.hasExtraColumns = hasExtraColumns;
  core.patternHasVirtualNotes = patternHasVirtualNotes;
  core.hasVirtualNotes = hasVirtualNotes;
  core.channelSides = channelSides;
  core.heardOrder = heardOrder;
  core.usesFeatureCode = usesFeatureCode;
  core.planUsesFeatureCode = planUsesFeatureCode;
  core.featureCodeLoaded = featureCodeLoaded;
  core.needFeatureCode = needFeatureCode;
  core.loadFeatureCode = loadFeatureCode;
})();
