// SPDX-License-Identifier: GPL-3.0-or-later
// A listening page for the instruments taken from scene songs
// (scripts/harvest-scene-instruments.js), so each can be judged by ear
// before it may become a preset. A dev tool: nothing here is shipped, and
// its output is never committed.
//
//   node scripts/listen-scene-instruments.js [<scene songs folder>] [<output folder>]
//
// Writes, in the output folder (capture-out/scene-instruments/listen by
// default; the songs folder defaults to capture-out/scene-songs):
//   index.html, data.js   the page; opens from the folder, no server
//   wav/<id>-song.wav     the sound in its type's short song, for when the
//   wav/<id>-note.wav     page cannot load the engine; and as one note held 1 s
//   groups.txt            groups per type at each threshold, and timings
//
// 1. One of each sound. Every instrument is played as one note held 1 s
//    (FRAMES_HELD) through the app's sequencer and engine as on the 128K,
//    at one note for its type (compareNote: the bass at C-2, everything
//    else at C-4, drums too, so one drum at two pitches is one group; each
//    still plays in its song at its own note), and read once as Copy a
//    sound reads a recording (App.analysis.heard). Two sounds are compared
//    with Copy a sound's How close score, which weighs the loudness shape
//    over time and the pitch over time (0.4 each) and the tone colour
//    (0.2). Within a type, the sounds are taken most used first (in the
//    most songs, then the higher-rated song, then the harvest's order);
//    each joins the closest group whose first sound scores THRESHOLD or
//    more against it, or starts a group. A group's first sound is the one
//    shown; the rest are its "+N similar". Grouping is within the
//    harvest's type.
// 2. Types: the harvest's seven kinds, as tabs; a sound can be moved.
// 3. A song for each type, 4 bars at 125 a minute in C minor, with the
//    sound under test on channel A and the app's own fixed parts on B and
//    C: scripts/listen-songs.js, which the page loads too.
// 4. The page plays live through the app's own engine, loaded by relative
//    path from the repo's src/ as index.html loads it, so any sound can be
//    heard in any type's song: changing a sound's type, or going on to the
//    next sound, switches the song at the start of the next bar without
//    stopping. The WAVs are kept for when the engine cannot load.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const url = require('node:url');
const { loadApp, ROOT } = require('./app-loader.js');
const { harvest } = require('./harvest-scene-instruments.js');

const Songs = require('./listen-songs.js');
const { TYPES, FRAMES_HELD, SPEED, ROWS, MACHINE, compareNote, playNote, noteFrames, songFrames } = Songs;

const THRESHOLDS = [90, 95, 98];
// Two sounds are one group at this score or more [A: D0k's starting point,
// 30 November 2026, kept by his ruling the same day; the counts at 90 and
// 98 are reported beside it].
const THRESHOLD = 95;
const SAMPLE_RATE = 44100;         // as Copy a sound reads a recording
// The app's own start-up files the page loads, in the app's order: the
// song model, the presets, the planner and the engine.
const PAGE_FILES = /^src\/(identity\.js|app\.js|(core|presets|allocator|engine)\/)/;

// The register frames as a recording, one channel, as on the 128K.
function recordingOf(App, frames) {
  const core = App.core;
  const r = App.engine.renderOffline(frames, { clock: core.CLOCKS[MACHINE], rate: core.frameRate(MACHINE), sampleRate: SAMPLE_RATE, chipType: 'AY', stereo: 'MONO' });
  return App.analysis.recording([r.left, r.right], SAMPLE_RATE);
}

// ---- one of each sound
// The most How close can give two sounds read by heard(), from their
// loudness shapes alone: the loudness term is the share of loudness the
// two have in common over time (weight 0.4), the pitch and colour terms
// at most 0.6, over the same shifts of up to 2 steps. A pair whose bound
// is under the threshold is not scored in full.
function boundOf(a, b) {
  if (a.silent || b.silent) return 0;
  const SHIFT = 2;
  const n = Math.max(a.loud.length, b.loud.length);
  let best = 0;
  for (let d = -SHIFT; d <= SHIFT; d++) {
    let diff = 0;
    let most = 0;
    for (let t = -SHIFT; t < n + SHIFT; t++) {
      const la = t >= 0 && t < a.loud.length ? a.loud[t] : 0;
      const u = t + d;
      const lb = u >= 0 && u < b.loud.length ? b.loud[u] : 0;
      if (!(la > 0) && !(lb > 0)) continue;
      diff += Math.abs(la - lb);
      most += Math.max(la, lb);
    }
    if (most > 0) best = Math.max(best, 1 - 0.4 * diff / most);
  }
  return Math.round(best * 100);
}

// items: [{ heard, ... }] in the order to take them (most used first).
// -> [{ first, members: [{ item, score }] }]: each item joins the group
// whose first item it is closest to, at `threshold` or more, or starts one.
function groupSounds(App, items, threshold) {
  const groups = [];
  items.forEach((item) => {
    let best = null;
    let bestScore = -1;
    groups.forEach((g) => {
      if (boundOf(g.first.heard, item.heard) < threshold) return;
      const score = App.analysis.closenessHeard(g.first.heard, item.heard);
      if (score >= threshold && score > bestScore) { best = g; bestScore = score; }
    });
    if (best) best.members.push({ item: item, score: bestScore });
    else groups.push({ first: item, members: [] });
  });
  return groups;
}

// ---- the run
function main() {
  const songsDir = process.argv[2] || path.join(ROOT, 'capture-out', 'scene-songs');
  const outDir = process.argv[3] || path.join(ROOT, 'capture-out', 'scene-instruments', 'listen');
  if (!fs.existsSync(path.join(songsDir, 'provenance.tsv'))) {
    console.error('usage: node scripts/listen-scene-instruments.js [<scene songs folder>] [<output folder>]');
    process.exit(2);
  }
  const t0 = Date.now();
  const App = loadApp(['formats', 'analysis']);
  const timing = {};
  const { entries } = harvest(App, songsDir);
  timing.harvest = Date.now() - t0;

  const rating = (p) => Number(p.rating) || 0;
  // A PT3 header pads its author with spaces: shown with single spaces.
  const tidy = (text) => String(text || '').replace(/\s+/g, ' ').trim();
  entries.forEach((e) => { e.author = tidy(e.author); e.sources.forEach((src) => { src.author = tidy(src.author); }); });
  entries.forEach((e) => {
    const songs = {};
    e.sources.forEach((s) => { songs[s.p.group + '/' + s.p.file] = true; });
    e.songs = Object.keys(songs).length;
  });

  let t = Date.now();
  entries.forEach((e) => { e.heard = App.analysis.heard(recordingOf(App, noteFrames(App, e, compareNote(e)))); });
  timing.read = Date.now() - t;

  t = Date.now();
  const byType = {};
  const counts = {};
  TYPES.forEach((type) => {
    const items = entries.filter((e) => e.kind === type)
      .sort((a, b) => b.songs - a.songs || rating(b.p) - rating(a.p) || (a.id < b.id ? -1 : 1));
    counts[type] = { entries: items.length };
    THRESHOLDS.forEach((th) => {
      const groups = groupSounds(App, items, th);
      counts[type][th] = groups.length;
      if (th === THRESHOLD) byType[type] = groups;
    });
  });
  timing.group = Date.now() - t;

  // ---- write
  t = Date.now();
  const wavDir = path.join(outDir, 'wav');
  fs.mkdirSync(wavDir, { recursive: true });
  fs.readdirSync(wavDir).filter((f) => /^i\d{4}-(song|note)\.wav$/.test(f)).forEach((f) => fs.unlinkSync(path.join(wavDir, f)));
  const sound = App.core.soundOf(App.core.createSong());
  const wav = (frames, stereo) => {
    const made = App.formats.exportWAV(frames, Object.assign({}, sound, stereo ? {} : { stereo: 'MONO' }));
    if (!made.ok) throw new Error(made.error);
    return made.bytes;
  };
  const noteName = (n) => ['C-', 'C#', 'D-', 'D#', 'E-', 'F-', 'F#', 'G-', 'G#', 'A-', 'A#', 'B-'][n % 12] + (Math.floor(n / 12) - 1);
  const sourceOf = (s) => ({
    title: s.p.title, author: s.author, authorIds: s.p.author_ids, file: s.p.file, group: s.p.group,
    sample: s.sampleNumber, url: s.p.source, rating: s.p.rating
  });
  const provenanceOf = (e) => e.p.title + (e.author ? ' by ' + e.author : '') + ', sample ' + e.sampleNumber +
    (e.ornamentNumber ? ' with ornament ' + e.ornamentNumber : '') + ' (' + e.format + ', zxart author ' + e.p.author_ids +
    ', ' + e.p.source + '); basis: scene instrument, shared chip vocabulary';
  const list = [];
  TYPES.forEach((type) => {
    byType[type].forEach((g) => {
      const e = g.first;
      fs.writeFileSync(path.join(wavDir, e.id + '-song.wav'), wav(songFrames(App, e, type), true));
      fs.writeFileSync(path.join(wavDir, e.id + '-note.wav'), wav(noteFrames(App, e, playNote(e, type)), false));
      list.push({
        id: e.id, type: type, name: e.p.title + (e.author ? ' (' + e.author + ')' : '') + ', sample ' + e.sampleNumber,
        provenance: provenanceOf(e), why: e.why, buzz: e.buzz, note: noteName(playNote(e, type)), songs: e.songs,
        play: { sample: e.sample, ornament: e.ornament, envelope: e.envelope, buzzRatio: e.buzzRatio, noteMost: e.noteMost },
        sources: e.sources.map(sourceOf),
        similar: g.members.map((m) => ({
          id: m.item.id, score: m.score, name: m.item.p.title + (m.item.author ? ' (' + m.item.author + ')' : '') + ', sample ' + m.item.sampleNumber,
          provenance: provenanceOf(m.item), wav: m.item.id + '-C4.wav', sources: m.item.sources.map(sourceOf)
        }))
      });
    });
  });
  timing.write = Date.now() - t;

  fs.writeFileSync(path.join(outDir, 'data.js'), '// The sounds for index.html, made by scripts/listen-scene-instruments.js.\n' +
    'window.LISTEN = ' + JSON.stringify({ types: TYPES, threshold: THRESHOLD, stereo: sound.stereo, sounds: list }) + ';\n');
  fs.writeFileSync(path.join(outDir, 'index.html'), page(App, outDir));
  const lines = ['instruments: ' + entries.length, 'threshold used: ' + THRESHOLD, 'groups per type at ' + THRESHOLDS.join(', ') + ':'];
  TYPES.forEach((type) => lines.push('  ' + type + ' (' + counts[type].entries + ' instruments): ' + THRESHOLDS.map((th) => counts[type][th]).join(', ')));
  lines.push('  all: ' + THRESHOLDS.map((th) => TYPES.reduce((s, type) => s + counts[type][th], 0)).join(', '));
  lines.push('seconds: harvest ' + (timing.harvest / 1000).toFixed(1) + ', read ' + (timing.read / 1000).toFixed(1) +
    ', group ' + (timing.group / 1000).toFixed(1) + ', song and note WAVs ' + (timing.write / 1000).toFixed(1) +
    ', all ' + ((Date.now() - t0) / 1000).toFixed(1));
  lines.push('wav files: ' + fs.readdirSync(wavDir).length);
  fs.writeFileSync(path.join(outDir, 'groups.txt'), lines.join('\n') + '\n');
  console.log(lines.join('\n'));
}

// ---- the page: plain HTML, CSS and JS, opened from the folder. It loads
// the app's own song model, presets, planner and engine, and the songs
// file, by relative path from the repo (as index.html loads them), then the
// list of sounds.
function page(App, outDir) {
  const rel = path.relative(outDir, ROOT);
  const up = path.isAbsolute(rel) ? url.pathToFileURL(ROOT).href : rel.split(path.sep).join('/');
  const files = App.files.start.filter((f) => PAGE_FILES.test(f)).concat(['scripts/listen-songs.js']);
  const tags = files.map((f) => '<script src="' + (up ? up + '/' : '') + f + '"></script>').concat(['<script src="data.js"></script>']);
  return PAGE.replace('@@SCRIPTS@@', tags.join('\n'));
}

const PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Scene instruments: listening</title>
<style>
  body { font: 15px/1.4 system-ui, sans-serif; margin: 0; background: #16181d; color: #e6e6e6; }
  header { padding: 12px 18px; background: #20232a; position: sticky; top: 0; z-index: 1; }
  h1 { font-size: 18px; margin: 0 0 8px; }
  header button { background: #2c3038; color: #e6e6e6; border: 1px solid #3a3f49; border-radius: 6px; padding: 6px 10px; margin: 0 4px 4px 0; cursor: pointer; font: inherit; }
  .tabs button.on, .filter button.on { background: #3d6fd8; border-color: #3d6fd8; }
  .counts { color: #b8bcc6; font-size: 13px; margin: 4px 0; }
  .now { color: #9fd0a8; font-size: 13px; margin: 4px 0; min-height: 1.4em; }
  .keys { color: #8d93a0; font-size: 12px; }
  main { padding: 12px 18px; }
  .sound { border: 1px solid #2f333c; border-radius: 8px; padding: 10px 12px; margin-bottom: 8px; background: #1c1f25; }
  .sound.sel { border-color: #3d6fd8; box-shadow: 0 0 0 1px #3d6fd8; }
  .sound.playing { background: #1d2a22; }
  .sound .name { font-weight: 600; }
  .sound .prov { color: #a4a9b4; font-size: 12px; margin: 2px 0 6px; }
  .sound button { font: inherit; font-size: 13px; padding: 4px 9px; border-radius: 5px; border: 1px solid #3a3f49; background: #2c3038; color: #e6e6e6; cursor: pointer; margin: 0 4px 4px 0; }
  .sound button.keep.on { background: #2e7d4f; border-color: #2e7d4f; }
  .sound button.drop.on { background: #a33c3c; border-color: #a33c3c; }
  .sound button.unsure.on { background: #9a7a22; border-color: #9a7a22; }
  .sound .move button { font-size: 12px; padding: 2px 7px; }
  .sound .move button.on { background: #3d6fd8; border-color: #3d6fd8; }
  .sound details { font-size: 12px; color: #b8bcc6; }
  .sound details li { margin: 2px 0; }
  a { color: #8fb3ff; }
  .right { float: right; }
</style>
</head>
<body>
<header>
  <span class="right"><button id="stop">Stop</button><button id="save">Save my picks</button></span>
  <h1>Scene instruments: listening</h1>
  <div class="tabs" id="tabs"></div>
  <div class="counts" id="counts"></div>
  <div class="filter" id="filter"></div>
  <div class="now" id="now"></div>
  <div class="keys">Space: play in song, or stop. N: play note. K: keep. D: drop. U: not sure. Up and Down: move. Left and Right: change the sound's type. While a song plays, each change is heard from the next bar.</div>
</header>
<main id="list"></main>
<audio id="player"></audio>
@@SCRIPTS@@
<script>
(function () {
  'use strict';
  var data = window.LISTEN;
  var App = window.App;
  var S = window.ListenSongs;
  // Live through the app's engine when its files loaded; the WAVs if not.
  var live = !!(App && App.core && App.presets && App.allocator && App.allocator.plan && App.engine && App.engine.FrameMixer && S);
  var KEY = 'scene-instruments-listen-picks';
  var picks = {};
  try { picks = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { picks = {}; }
  var store = function () { try { localStorage.setItem(KEY, JSON.stringify(picks)); } catch (e) { /* kept for this visit */ } };
  var CHOICES = { keep: 'Keep', drop: 'Drop', unsure: 'Not sure' };
  var FILTERS = [['new', 'Not yet heard'], ['keep', 'Keep'], ['unsure', 'Not sure'], ['all', 'All']];
  var TYPE_NAMES = { bass: 'Bass', lead: 'Lead', pad: 'Pad', kick: 'Kick', snare: 'Snare', hat: 'Hat', effect: 'Effect' };
  var state = { type: data.types[0], filter: 'new', sel: null };
  var byId = {};
  data.sounds.forEach(function (s) { byId[s.id] = s; });

  var typeOf = function (s) { return (picks[s.id] && picks[s.id].type) || s.type; };
  var choiceOf = function (s) { return picks[s.id] && picks[s.id].choice; };
  var inType = function (type) { return data.sounds.filter(function (s) { return typeOf(s) === type; }); };
  var shown = function () {
    return inType(state.type).filter(function (s) {
      var c = choiceOf(s);
      if (state.filter === 'new') return !c;
      if (state.filter === 'all') return true;
      return c === state.filter;
    });
  };
  var el = function (tag, attrs, text) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { if (k === 'class') e.className = attrs[k]; else e.setAttribute(k, attrs[k]); });
    if (text !== undefined) e.textContent = text;
    return e;
  };

  // ---- sound: the engine's FrameMixer, queued on the audio clock in short
  // buffers as the app's own player does when it has no audio thread, with
  // its figures (src/engine/player.js): buffers of 0.02 s, topped up every
  // 10 ms, 0.13 s ahead. A change is copied into the loop before the first
  // frame of the next bar not yet queued (scripts/listen-songs.js).
  var CHUNK_SECONDS = 0.02;
  var PUMP_MS = 10;
  var LOOKAHEAD = 0.13;
  var audio = { ctx: null, out: null, mixer: null, loop: null, nextTime: 0, queued: [], now: null, next: null };
  var fixedCache = {};
  var rate = live ? App.core.frameRate(S.MACHINE) : 0;
  var player = document.getElementById('player');

  function startAudio() {
    if (!audio.ctx) {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      audio.ctx = new Ctx({ latencyHint: 'interactive' });
      audio.out = audio.ctx.createGain();
      audio.out.connect(audio.ctx.destination);
      audio.mixer = new App.engine.FrameMixer(App.engine.mixerOptions({
        clock: App.core.CLOCKS[S.MACHINE], sampleRate: audio.ctx.sampleRate, chipType: 'AY', stereo: data.stereo
      }, 1));
      audio.loop = S.createLoop(S.BAR_FRAMES);
      pump();
    }
    if (audio.ctx.state !== 'running') audio.ctx.resume();
  }
  function dropQueued() {
    audio.queued.forEach(function (src) { try { src.stop(); } catch (e) { /* already finished */ } });
    audio.queued = [];
    audio.nextTime = 0;
  }
  function track(src) {
    audio.queued.push(src);
    src.onended = function () { var i = audio.queued.indexOf(src); if (i !== -1) audio.queued.splice(i, 1); };
  }
  function pump() {
    var ctx = audio.ctx;
    var now = ctx.currentTime;
    var chunk = Math.max(1, Math.round(ctx.sampleRate * CHUNK_SECONDS));
    if (audio.nextTime < now) audio.nextTime = now + CHUNK_SECONDS;
    while (audio.nextTime < now + LOOKAHEAD) {
      var buffer = ctx.createBuffer(2, chunk, ctx.sampleRate);
      S.fill(audio.mixer, buffer.getChannelData(0), buffer.getChannelData(1), chunk, audio.loop.beforeFrame, 0);
      var src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(audio.out);
      src.start(audio.nextTime);
      track(src);
      if (audio.mixer.ended) { audio.mixer.ended = false; audio.now = null; showNow(); }
      audio.nextTime += chunk / ctx.sampleRate;
    }
    setTimeout(pump, PUMP_MS);
  }

  // Plays the sound in a type's song: from the next bar if a song is
  // playing, at once if not.
  function playSong(s, type) {
    if (!s) return;
    if (!live) { playWav(s, 'song'); return; }
    startAudio();
    var frames = S.songFrames(App, s.play, type, fixedCache);
    if (playing()) {
      audio.next = { id: s.id, type: type };
      audio.loop.set(frames, function () { audio.now = { id: s.id, type: type, what: 'song' }; audio.next = null; showNow(); });
    } else {
      dropQueued();
      audio.loop.start(frames);
      audio.mixer.play([audio.loop.frames], rate, 0);
      audio.now = { id: s.id, type: type, what: 'song' };
      audio.next = null;
    }
    showNow();
  }
  function playNote(s) {
    if (!s) return;
    if (!live) { playWav(s, 'note'); return; }
    startAudio();
    dropQueued();
    audio.loop.start([]);
    var type = typeOf(s);
    audio.mixer.play([S.noteFrames(App, s.play, S.playNote(s.play, type))], rate, -1);
    audio.now = { id: s.id, type: type, what: 'note' };
    audio.next = null;
    showNow();
  }
  function stop() {
    if (live && audio.mixer) { dropQueued(); audio.loop.start([]); audio.mixer.stop(); }
    if (!live) player.pause();
    audio.now = null;
    audio.next = null;
    showNow();
  }
  function playing() { return !!(audio.now && audio.now.what === 'song'); }

  // ---- the recordings, when the engine did not load
  function playWav(s, what) {
    player.src = 'wav/' + s.id + '-' + what + '.wav';
    player.currentTime = 0;
    var p = player.play();
    if (p && p.catch) p.catch(function () {});
    audio.now = { id: s.id, type: s.type, what: what };
    showNow();
  }
  player.onended = function () { audio.now = null; showNow(); };

  function showNow() {
    var line = live ? '' : 'The engine did not load: playing the recordings, each in its own type\\'s song only. ';
    var n = audio.now && byId[audio.now.id];
    if (n) line += 'Playing: ' + n.name + (audio.now.what === 'song' ? ' in the ' + TYPE_NAMES[audio.now.type] + ' song' : ', one note');
    var x = audio.next && byId[audio.next.id];
    if (x) line += '. Next bar: ' + x.name + ' in the ' + TYPE_NAMES[audio.next.type] + ' song';
    document.getElementById('now').textContent = line;
    Array.prototype.forEach.call(document.querySelectorAll('.sound'), function (c) {
      c.classList.toggle('playing', !!(audio.now && c.id === 'sound-' + audio.now.id));
    });
  }

  function setPick(s, field, value) {
    picks[s.id] = picks[s.id] || {};
    picks[s.id][field] = value;
    if (!picks[s.id].type) picks[s.id].type = s.type;
    store();
  }
  // A choice never stops the song: the next sound takes over at the next bar.
  function choose(s, choice) {
    var list = shown();
    var at = list.indexOf(s);
    setPick(s, 'choice', choice);
    var next = list[at + 1] || null;
    state.sel = next ? next.id : null;
    render();
    if (next) playSong(next, typeOf(next));
  }
  // Moves the sound to another type; the page follows it there, and its new
  // type's song takes over at the next bar, with the sound in its role.
  function move(s, type) {
    setPick(s, 'type', type);
    state.type = type;
    state.sel = s.id;
    render();
    playSong(s, type);
  }
  // Selecting another sound while a song plays: it takes over at the next bar.
  function select(s) {
    state.sel = s.id;
    renderMarks();
    if (playing() && !(audio.now.id === s.id && !audio.next)) playSong(s, typeOf(s));
  }
  function renderTabs() {
    var tabs = document.getElementById('tabs');
    tabs.textContent = '';
    data.types.forEach(function (type) {
      var b = el('button', { class: type === state.type ? 'on' : '' }, TYPE_NAMES[type] + ' (' + inType(type).length + ')');
      // Browses only: whatever plays goes on playing.
      b.onclick = function () { state.type = type; state.sel = null; render(); };
      tabs.appendChild(b);
    });
    var all = inType(state.type);
    var n = { keep: 0, drop: 0, unsure: 0, left: 0 };
    all.forEach(function (s) { var c = choiceOf(s); if (c) n[c] += 1; else n.left += 1; });
    document.getElementById('counts').textContent = TYPE_NAMES[state.type] + ': ' + n.keep + ' kept, ' + n.drop + ' dropped, ' + n.unsure + ' not sure, ' + n.left + ' left';
    var filter = document.getElementById('filter');
    filter.textContent = '';
    FILTERS.forEach(function (f) {
      var b = el('button', { class: f[0] === state.filter ? 'on' : '' }, f[1]);
      b.onclick = function () { state.filter = f[0]; state.sel = null; render(); };
      filter.appendChild(b);
    });
  }
  function sourceLine(src) {
    var li = el('li');
    li.appendChild(document.createTextNode(src.title + (src.author ? ' by ' + src.author : '') + ', sample ' + src.sample + ' (' + src.file + ') '));
    li.appendChild(el('a', { href: src.url, target: '_blank', rel: 'noopener' }, src.url));
    return li;
  }
  function renderList() {
    var list = shown();
    if (!state.sel || !list.some(function (s) { return s.id === state.sel; })) state.sel = list.length ? list[0].id : null;
    var box = document.getElementById('list');
    box.textContent = '';
    if (!list.length) { box.appendChild(el('p', {}, 'Nothing here.')); return; }
    list.forEach(function (s) {
      var card = el('div', { class: 'sound' + (s.id === state.sel ? ' sel' : ''), id: 'sound-' + s.id });
      card.onclick = function (ev) { if (ev.target === card || ev.target.className === 'name') select(s); };
      card.appendChild(el('div', { class: 'name' }, s.name + (s.similar.length ? '   +' + s.similar.length + ' similar' : '')));
      card.appendChild(el('div', { class: 'prov' }, s.provenance + '. Used in ' + s.songs + (s.songs === 1 ? ' song' : ' songs') + '; played alone at ' + s.note + ' as ' + TYPE_NAMES[s.type] + '; buzz: ' + s.buzz + '; type read from: ' + s.why + '.'));
      var row = el('div');
      var b = el('button', {}, 'Play in song');
      b.onclick = function () { state.sel = s.id; renderMarks(); playSong(s, typeOf(s)); };
      row.appendChild(b);
      b = el('button', {}, 'Play note');
      b.onclick = function () { state.sel = s.id; renderMarks(); playNote(s); };
      row.appendChild(b);
      Object.keys(CHOICES).forEach(function (c) {
        var cb = el('button', { class: c + (choiceOf(s) === c ? ' on' : '') }, CHOICES[c]);
        cb.onclick = function () { choose(s, c); };
        row.appendChild(cb);
      });
      card.appendChild(row);
      var mv = el('div', { class: 'move' });
      mv.appendChild(document.createTextNode('Type: '));
      data.types.forEach(function (type) {
        var tb = el('button', { class: type === typeOf(s) ? 'on' : '' }, TYPE_NAMES[type]);
        tb.onclick = function () { move(s, type); };
        mv.appendChild(tb);
      });
      card.appendChild(mv);
      var det = el('details');
      det.appendChild(el('summary', {}, 'Sources (' + (s.sources.length + s.similar.reduce(function (n, m) { return n + m.sources.length; }, 0)) + ')'));
      var ul = el('ul');
      s.sources.forEach(function (src) { ul.appendChild(sourceLine(src)); });
      det.appendChild(ul);
      if (s.similar.length) {
        det.appendChild(el('div', {}, 'Similar (' + s.similar.length + '), each openable as a note at C-4:'));
        var sl = el('ul');
        s.similar.forEach(function (m) {
          var li = el('li');
          li.appendChild(document.createTextNode(m.name + ', ' + m.score + '% close: '));
          li.appendChild(el('a', { href: '../wav/' + m.wav, target: '_blank' }, m.wav));
          var inner = el('ul');
          m.sources.forEach(function (src) { inner.appendChild(sourceLine(src)); });
          li.appendChild(inner);
          sl.appendChild(li);
        });
        det.appendChild(sl);
      }
      card.appendChild(det);
      box.appendChild(card);
    });
  }
  function renderMarks() {
    Array.prototype.forEach.call(document.querySelectorAll('.sound'), function (c) { c.classList.toggle('sel', c.id === 'sound-' + state.sel); });
    var sel = document.getElementById('sound-' + state.sel);
    if (sel && sel.scrollIntoView) sel.scrollIntoView({ block: 'nearest' });
    showNow();
  }
  function render() { renderTabs(); renderList(); renderMarks(); }
  var selected = function () { return byId[state.sel]; };
  // A clicked button lets go of the focus, so Space never presses it again.
  document.addEventListener('click', function (ev) { if (ev.target.tagName === 'BUTTON') ev.target.blur(); });
  document.addEventListener('keydown', function (ev) {
    if (ev.ctrlKey || ev.altKey || ev.metaKey) return;
    var s = selected();
    var list = shown();
    var at = list.indexOf(s);
    var k = ev.key;
    if (k === ' ') { ev.preventDefault(); if (audio.now) stop(); else if (s) playSong(s, typeOf(s)); } else if (k === 'n' || k === 'N') playNote(s);
    else if (s && (k === 'k' || k === 'K')) choose(s, 'keep');
    else if (s && (k === 'd' || k === 'D')) choose(s, 'drop');
    else if (s && (k === 'u' || k === 'U')) choose(s, 'unsure');
    else if (k === 'ArrowDown' || k === 'ArrowUp') {
      ev.preventDefault();
      var to = list[Math.max(0, Math.min(list.length - 1, at + (k === 'ArrowDown' ? 1 : -1)))];
      if (to) select(to);
    } else if (s && (k === 'ArrowLeft' || k === 'ArrowRight')) {
      ev.preventDefault();
      var i = data.types.indexOf(typeOf(s)) + (k === 'ArrowRight' ? 1 : -1);
      move(s, data.types[(i + data.types.length) % data.types.length]);
    }
  });
  document.getElementById('stop').onclick = stop;
  document.getElementById('save').onclick = function () {
    var rows = [['group', 'type', 'choice', 'provenance', 'similar sources'].join('\\t')];
    data.sounds.forEach(function (s) {
      var p = picks[s.id];
      if (!p || !p.choice) return;
      var similar = s.similar.map(function (m) { return m.provenance; }).join(' | ');
      rows.push([s.id, typeOf(s), p.choice, s.provenance, similar].join('\\t'));
    });
    var blob = new Blob([rows.join('\\n') + '\\n'], { type: 'text/tab-separated-values' });
    var a = el('a', { href: URL.createObjectURL(blob), download: 'picks.tsv' });
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  };
  // For checking the page: what plays, and the loop's place.
  window.listenState = function () {
    return { live: live, now: audio.now, next: audio.next, frame: audio.mixer ? audio.mixer.frameIndex : null, started: audio.mixer ? audio.mixer.framesStarted : null };
  };
  render();
})();
</script>
</body>
</html>
`;

module.exports = {
  TYPES, THRESHOLD, THRESHOLDS, SPEED, ROWS, FRAMES_HELD, MACHINE,
  compareNote, playNote, noteFrames, songFrames, recordingOf, boundOf, groupSounds, page,
  SONG: Songs.SONG, CHORDS: Songs.CHORDS, BASSLINE: Songs.BASSLINE, MELODY: Songs.MELODY, PAD: Songs.PAD, BEAT: Songs.BEAT,
  EFFECT: Songs.EFFECT, testNotes: Songs.testNotes, testFrames: Songs.testFrames, plannedParts: Songs.plannedParts, joinFrame: Songs.joinFrame
};
if (require.main === module) main();
