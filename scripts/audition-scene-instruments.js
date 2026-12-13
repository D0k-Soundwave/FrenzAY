// SPDX-License-Identifier: GPL-3.0-or-later
// The instrument audition page for the instruments taken from scene songs
// (scripts/harvest-scene-instruments.js): one sound at a time, by category,
// heard in its own part from its own song, in the test songs, over its range
// and on any note, then judged and ranked. A dev tool: nothing here is
// shipped, and its output is never committed.
//
//   node scripts/audition-scene-instruments.js [<scene songs folder>] [<output folder>]
//
// Writes, in the output folder (capture-out/scene-instruments/audition by
// default; the songs folder defaults to capture-out/scene-songs):
//   index.html, data.js   the page; opens from the folder, no server
//   summary.txt           counts per category, the word table's use, timings
//
// 1. The sounds are grouped as on the listening page
//    (scripts/listen-scene-instruments.js: How close at 95, drums at C-4),
//    within the harvest's type. A category shows each group's first sound;
//    the rest are its "+N similar", each heard the same ways.
// 2. Order in a category: the songs using the group's sounds (any of them),
//    then the ZX-Art rating of the first sound's song [A: a proxy for
//    quality], then the harvest's order.
// 3. Each sound's own part: the 8 bars of its song where its sample starts
//    the most notes on one channel (scripts/audition-parts.js, partWindow).
//    The page carries the songs' own bytes and plays the part from them
//    through the app's own importers, sequencer and engine, loaded by
//    relative path from the repo's src/ as index.html loads them.
// 4. The working name is made from the traits by the word table in
//    scripts/audition-parts.js (WORDS); the name is editable on the page.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const url = require('node:url');
const { loadApp, ROOT } = require('./app-loader.js');
const { harvest } = require('./harvest-scene-instruments.js');
const L = require('./listen-scene-instruments.js');
const Songs = require('./listen-songs.js');
const P = require('./audition-parts.js');

const CATEGORIES = Songs.TYPES.concat(['unsorted']);
// The app's own start-up files the page loads, in the app's order: the song
// model, the presets, the planner and the engine; then the importers.
const PAGE_FILES = /^src\/(identity\.js|app\.js|platform\/(index|storage)\.js|(core|presets|allocator|engine)\/)/;

const tidy = (text) => String(text || '').replace(/\s+/g, ' ').trim();
const rating = (p) => Number(p.rating) || 0;

// The sounds for the page, in category order. -> { sounds, songs, counts }
function build(App, songsDir, timing) {
  const t0 = Date.now();
  const { entries, songs } = harvest(App, songsDir);
  timing.harvest = Date.now() - t0;
  entries.forEach((e) => { e.author = tidy(e.author); e.sources.forEach((src) => { src.author = tidy(src.author); }); });
  const songSet = (list) => {
    const set = {};
    list.forEach((s) => { set[s.p.group + '/' + s.p.file] = true; });
    return set;
  };
  entries.forEach((e) => { e.songs = Object.keys(songSet(e.sources)).length; });

  let t = Date.now();
  entries.forEach((e) => { e.heard = App.analysis.heard(L.recordingOf(App, Songs.noteFrames(App, e, Songs.compareNote(e)))); });
  timing.read = Date.now() - t;

  t = Date.now();
  const sounds = [];
  const counts = {};
  const used = {};
  Songs.TYPES.forEach((type) => {
    const items = entries.filter((e) => e.kind === type)
      .sort((a, b) => b.songs - a.songs || rating(b.p) - rating(a.p) || (a.id < b.id ? -1 : 1));
    const groups = L.groupSounds(App, items, L.THRESHOLD).map((g, i) => {
      const all = [g.first].concat(g.members.map((m) => m.item));
      const set = {};
      all.forEach((e) => Object.assign(set, songSet(e.sources)));
      return { g: g, i: i, songs: Object.keys(set).length };
    });
    groups.sort((a, b) => b.songs - a.songs || rating(b.g.first.p) - rating(a.g.first.p) || a.i - b.i);
    counts[type] = { instruments: items.length, groups: groups.length };
    groups.forEach((x) => {
      const first = soundOf(App, x.g.first, songs);
      first.groupSongs = x.songs;
      first.similar = x.g.members.map((m) => ({ id: m.item.id, score: m.score }));
      sounds.push(first);
      used[x.g.first.songKey] = true;
      x.g.members.forEach((m) => {
        const s = soundOf(App, m.item, songs);
        s.of = first.id;
        s.score = m.score;
        sounds.push(s);
        used[m.item.songKey] = true;
      });
    });
  });
  timing.parts = Date.now() - t;
  const songData = {};
  Object.keys(used).forEach((key) => {
    const s = songs[key];
    songData[key] = { title: s.p.title, author: tidy(s.song.author), format: path.extname(s.p.file).slice(1).toUpperCase(), bytes: s.bytes.toString('base64') };
  });
  return { sounds: sounds, songs: songData, counts: counts, entries: entries.length };
}

const provenanceOf = (e) => e.p.title + (e.author ? ' by ' + e.author : '') + ', sample ' + e.sampleNumber +
  (e.ornamentNumber ? ' with ornament ' + e.ornamentNumber : '') + ' (' + e.format + ', zxart author ' + e.p.author_ids +
  ', ' + e.p.source + '); basis: scene instrument, shared chip vocabulary';
const sourceOf = (s) => ({ title: s.p.title, author: s.author, file: s.p.file, sample: s.sampleNumber, url: s.p.source, rating: s.p.rating });

function soundOf(App, e, songs) {
  const song = songs[e.songKey].song;
  const window = P.partWindow(song, e.sampleNumber - 1);
  const traits = P.traitsOf(e);
  const notes = e.use.notes;
  const tally = {};
  notes.forEach((n) => { tally[n] = (tally[n] || 0) + 1; });
  const most = Object.keys(tally).map(Number).sort((a, b) => tally[b] - tally[a] || a - b).slice(0, 3);
  return {
    id: e.id, type: e.kind, why: e.why, name: P.nameOf(traits, e.kind), traits: traits,
    play: { song: e.songKey, sample: e.sampleNumber - 1, ornament: e.ornament ? e.ornamentIndex : 0, envelope: e.envelope, buzzRatio: e.buzzRatio, noteMost: e.noteMost },
    window: window, range: { low: Math.min.apply(null, notes), high: Math.max.apply(null, notes), most: most },
    title: e.p.title, author: e.author, rating: e.p.rating, sampleNumber: e.sampleNumber, songs: e.songs,
    provenance: provenanceOf(e), sources: e.sources.map(sourceOf)
  };
}

// ---- the page: plain HTML, CSS and JS, opened from the folder.
function page(App, outDir) {
  const rel = path.relative(outDir, ROOT);
  const up = path.isAbsolute(rel) ? url.pathToFileURL(ROOT).href : rel.split(path.sep).join('/');
  const files = App.files.start.filter((f) => PAGE_FILES.test(f)).concat(App.files.onDemand.formats, ['scripts/listen-songs.js', 'scripts/audition-parts.js']);
  const tags = files.map((f) => '<script src="' + (up ? up + '/' : '') + f + '"></script>').concat(['<script src="data.js"></script>']);
  return PAGE.replace('@@SCRIPTS@@', tags.join('\n'));
}

function write(App, songsDir, outDir) {
  const t0 = Date.now();
  const timing = {};
  const made = build(App, songsDir, timing);
  fs.mkdirSync(outDir, { recursive: true });
  const sound = App.core.soundOf(App.core.createSong());
  fs.writeFileSync(path.join(outDir, 'data.js'), '// The sounds for index.html, made by scripts/audition-scene-instruments.js.\n' +
    'window.AUDITION = ' + JSON.stringify({ categories: CATEGORIES, stereo: sound.stereo, sounds: made.sounds, songs: made.songs }) + ';\n');
  fs.writeFileSync(path.join(outDir, 'index.html'), page(App, outDir));
  const firsts = made.sounds.filter((s) => !s.of);
  const lines = ['instruments: ' + made.entries + '; shown first in a category: ' + firsts.length + '; songs carried: ' + Object.keys(made.songs).length];
  Songs.TYPES.forEach((type) => lines.push('  ' + type + ': ' + made.counts[type].groups + ' groups of ' + made.counts[type].instruments));
  const wholeSong = firsts.filter((s) => s.window.bars <= P.PART_BARS).length;
  lines.push('own part: ' + (firsts.length - wholeSong) + ' from 8 bars of a longer song, ' + wholeSong + ' the whole song (8 bars or shorter)');
  const names = {};
  firsts.forEach((s) => { names[s.name] = (names[s.name] || 0) + 1; });
  lines.push('working names: ' + Object.keys(names).length + ' different among ' + firsts.length + '; most used: ' +
    Object.keys(names).sort((a, b) => names[b] - names[a]).slice(0, 8).map((n) => n + ' (' + names[n] + ')').join('; '));
  lines.push('seconds: harvest ' + (timing.harvest / 1000).toFixed(1) + ', read ' + (timing.read / 1000).toFixed(1) +
    ', group and parts ' + (timing.parts / 1000).toFixed(1) + ', all ' + ((Date.now() - t0) / 1000).toFixed(1));
  lines.push('data.js bytes: ' + fs.statSync(path.join(outDir, 'data.js')).size);
  fs.writeFileSync(path.join(outDir, 'summary.txt'), lines.join('\n') + '\n');
  return lines;
}

function main() {
  const songsDir = process.argv[2] || path.join(ROOT, 'capture-out', 'scene-songs');
  const outDir = process.argv[3] || path.join(ROOT, 'capture-out', 'scene-instruments', 'audition');
  if (!fs.existsSync(path.join(songsDir, 'provenance.tsv'))) {
    console.error('usage: node scripts/audition-scene-instruments.js [<scene songs folder>] [<output folder>]');
    process.exit(2);
  }
  const App = loadApp(['formats', 'analysis']);
  console.log(write(App, songsDir, outDir).join('\n'));
}

const PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Scene instruments: audition</title>
<style>
  body { font: 15px/1.4 system-ui, sans-serif; margin: 0; background: #16181d; color: #e6e6e6; display: grid; grid-template-columns: 230px 1fr; min-height: 100vh; }
  nav { background: #20232a; padding: 14px 12px; }
  nav h1 { font-size: 16px; margin: 0 0 10px; }
  nav button { display: block; width: 100%; text-align: left; margin: 0 0 6px; }
  nav button small { display: block; color: #b8bcc6; font-size: 12px; }
  button { font: inherit; background: #2c3038; color: #e6e6e6; border: 1px solid #3a3f49; border-radius: 6px; padding: 6px 10px; cursor: pointer; margin: 0 4px 4px 0; }
  button.on { background: #3d6fd8; border-color: #3d6fd8; }
  button.keep.on { background: #2e7d4f; border-color: #2e7d4f; }
  button.drop.on { background: #a33c3c; border-color: #a33c3c; }
  button.unsure.on { background: #9a7a22; border-color: #9a7a22; }
  main { padding: 18px 26px; max-width: 1000px; }
  .card { border: 1px solid #2f333c; border-radius: 10px; padding: 16px 18px; background: #1c1f25; }
  .name { font: 600 24px/1.3 system-ui, sans-serif; background: transparent; color: #fff; border: 1px solid transparent; border-radius: 6px; width: 100%; padding: 2px 4px; }
  .name:hover, .name:focus { border-color: #3a3f49; }
  .small { color: #a4a9b4; font-size: 13px; }
  .row { margin: 10px 0; }
  .status { color: #9fd0a8; min-height: 1.4em; font-size: 15px; margin: 8px 0; }
  .keyboard { position: relative; height: 110px; margin: 8px 0 4px; user-select: none; }
  .key { position: absolute; top: 0; box-sizing: border-box; border: 1px solid #555; border-radius: 0 0 4px 4px; cursor: pointer; }
  .key.white { background: #e8e8e8; height: 110px; z-index: 1; }
  .key.black { background: #222; height: 68px; z-index: 2; }
  .key .lab { position: absolute; bottom: 3px; width: 100%; text-align: center; font-size: 10px; color: #555; }
  .key.black .lab { color: #aaa; }
  .key.low, .key.high { box-shadow: inset 0 -6px 0 #d8a23a; }
  .key.most { box-shadow: inset 0 -6px 0 #3d6fd8; }
  .key.good { border-top: 4px solid #2e7d4f; }
  .key.lit { background: #9fd0a8 !important; }
  .similar li { margin: 3px 0; }
  .ranking li { margin: 2px 0; }
  .keys { color: #8d93a0; font-size: 12px; margin-top: 14px; }
  a { color: #8fb3ff; }
  select { font: inherit; background: #2c3038; color: #e6e6e6; border: 1px solid #3a3f49; border-radius: 6px; padding: 4px; }
  .pair { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
  .pair .card.on { border-color: #3d6fd8; }
</style>
</head>
<body>
<nav>
  <h1>Scene instruments: audition</h1>
  <div id="cats"></div>
  <button id="save">Save my picks</button>
</nav>
<main id="main"></main>
@@SCRIPTS@@
<script>
(function () {
  'use strict';
  var data = window.AUDITION;
  var App = window.App;
  var S = window.ListenSongs;
  var P = window.AuditionParts;
  var live = !!(App && App.core && App.engine && App.engine.FrameMixer && App.formats && App.formats.importPT3 && S && P);
  var CAT_NAMES = { bass: 'Bass', lead: 'Lead', pad: 'Pad', kick: 'Kick', snare: 'Snare', hat: 'Hat', effect: 'Effect', unsorted: 'Unsorted' };
  var WAY_NAMES = [['own', 'Its own part, solo'], ['own-song', 'Its own part, in the song'], ['test', 'Test part, solo'], ['test-backing', 'Test part with backing'], ['sweep', 'Range sweep']];
  var CHOICES = { keep: 'Keep', drop: 'Drop', unsure: 'Not sure' };
  // The picks are kept in two places, as the app keeps its settings: the
  // quick storage, read at once, and the browser's database, which a
  // browser may keep when it loses the other. The copy that stands is
  // picked by the app's one rule (App.platform.createKeptSettings).
  var KEY = 'scene-instruments-audition';
  var local = null;
  try { local = window.localStorage; } catch (e) { local = null; }
  var quick = {
    record: function (key) {
      var raw = local.getItem(key);
      if (raw === null) return null;
      var v = JSON.parse(raw) || {};
      return { value: { picks: v.picks || {}, rankings: v.rankings || {} }, at: typeof v.at === 'number' ? v.at : null };
    },
    set: function (key, value) {
      try { local.setItem(key, JSON.stringify({ picks: value.picks, rankings: value.rankings, at: Date.now() })); return true; } catch (e) { return false; }
    }
  };
  var platform = App && App.platform;
  var database = null;   // opened once, on first use
  var kept = platform && platform.createKeptSettings ? platform.createKeptSettings(local ? quick : null, function () {
    if (!database) {
      var idb = null;
      try { idb = window.indexedDB; } catch (e) { idb = null; }
      database = platform.createStorage({ indexedDB: idb, localStorage: local }).then(function (st) {
        return { record: function (key) { return st.record(st.STORES.SETTINGS, key); }, set: function (key, value) { return st.set(st.STORES.SETTINGS, key, value); } };
      });
    }
    return database;
  }) : null;
  var saved = null;
  try { saved = kept ? kept.now(KEY) : (local ? quick.record(KEY) || {} : {}).value; } catch (e) { saved = null; }
  saved = saved || {};
  var picks = saved.picks || {};
  var rankings = saved.rankings || {};
  var changedHere = false;
  var store = function () {
    changedHere = true;
    var value = { picks: picks, rankings: rankings };
    if (local) quick.set(KEY, value);
    if (kept) kept.set(KEY, value);
  };
  var byId = {};
  data.sounds.forEach(function (s) { byId[s.id] = s; });
  var state = { cat: data.categories[0], at: 0, similar: null, way: null, lastWay: 'own', lastNote: null, noteKeys: false, hold: false, base: 48, compare: null, status: '', lit: null };

  var typeOf = function (s) { return (picks[s.id] && picks[s.id].type) || s.type; };
  var pickOf = function (s) { return picks[s.id] || {}; };
  var inCat = function (cat) { return data.sounds.filter(function (s) { return !s.of && typeOf(s) === cat; }); };
  var current = function () {
    if (state.similar) return byId[state.similar];
    return inCat(state.cat)[state.at] || null;
  };
  var el = function (tag, attrs, text) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { if (k === 'class') e.className = attrs[k]; else e.setAttribute(k, attrs[k]); });
    if (text !== undefined) e.textContent = text;
    return e;
  };
  var button = function (text, onclick, cls, title) {
    var b = el('button', cls ? { class: cls } : {}, text);
    if (title) b.title = title;
    b.onclick = onclick;
    return b;
  };

  // ---- songs: each scene song read once from its own bytes and played once
  // through the app's own sequencer.
  var songCache = {};
  function songOf(key) {
    if (songCache[key]) return songCache[key];
    var d = data.songs[key];
    var bin = atob(d.bytes);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    var read = d.format === 'STC' ? App.formats.importSTC(bytes) : App.formats.importPT3(bytes);
    if (!read.ok) throw new Error(key + ': ' + read.error);
    songCache[key] = { song: read.song, played: App.core.sequenceSong(read.song) };
    return songCache[key];
  }
  // The sound as the test songs play it: its sample, its most used
  // ornament, its buzz.
  function playOf(s) {
    var song = songOf(s.play.song).song;
    return { sample: song.samples[s.play.sample], ornament: s.play.ornament ? song.ornaments[s.play.ornament] : null,
      envelope: s.play.envelope, buzzRatio: s.play.buzzRatio, noteMost: s.play.noteMost };
  }
  var phraseType = function (s) { var t = typeOf(s); return t === 'unsorted' ? 'lead' : t; };
  var fixedCache = {};
  var HELD = { rows: 64, speed: 24 };      // a held note: 1536 frames (about 31 s), then its second half again
  // -> { frames, loopFrom, info } for a way of hearing it.
  function framesFor(s, way, note) {
    var t = phraseType(s);
    if (way === 'own' || way === 'own-song') {
      var sg = songOf(s.play.song);
      return { frames: P.partFrames(sg.song, sg.played, s.window, way === 'own'), loopFrom: 0, info: { way: way, window: s.window, title: s.title } };
    }
    var play = playOf(s);
    if (way === 'test') return { frames: S.testFrames(App, play, S.testNotes(play, t), S.ROWS, S.SPEED, S.ROWS * S.SPEED), loopFrom: 0, info: { way: way, type: t } };
    if (way === 'test-backing') return { frames: S.songFrames(App, play, t, fixedCache), loopFrom: 0, info: { way: way, type: t } };
    if (way === 'sweep') return { frames: P.sweepFrames(App, play, typeOf(s)), loopFrom: -1, info: { way: way, note: P.sweepNotes(typeOf(s))[0] } };
    var length = HELD.rows * HELD.speed;
    return { frames: S.testFrames(App, play, [{ row: 0, note: note, rows: null }], HELD.rows, HELD.speed, length), loopFrom: length / 2, info: { way: 'note', note: note, hold: state.hold } };
  }

  // ---- sound: the engine's FrameMixer, queued on the audio clock in short
  // buffers as the app's own player does when it has no audio thread
  // (src/engine/player.js): buffers of 0.02 s, topped up every 10 ms,
  // 0.13 s ahead.
  var CHUNK_SECONDS = 0.02;
  var PUMP_MS = 10;
  var LOOKAHEAD = 0.13;
  var audio = { ctx: null, out: null, mixer: null, nextTime: 0, queued: [], now: null, frames: null };
  var rate = live ? App.core.frameRate(S.MACHINE) : 0;
  function startAudio() {
    if (!audio.ctx) {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      audio.ctx = new Ctx({ latencyHint: 'interactive' });
      audio.out = audio.ctx.createGain();
      audio.out.connect(audio.ctx.destination);
      audio.mixer = new App.engine.FrameMixer(App.engine.mixerOptions({
        clock: App.core.CLOCKS[S.MACHINE], sampleRate: audio.ctx.sampleRate, chipType: 'AY', stereo: data.stereo
      }, 1));
      pump();
    }
    if (audio.ctx.state !== 'running') audio.ctx.resume();
  }
  function dropQueued() {
    audio.queued.forEach(function (src) { try { src.stop(); } catch (e) { /* already finished */ } });
    audio.queued = [];
    audio.nextTime = 0;
  }
  function pump() {
    var ctx = audio.ctx;
    var now = ctx.currentTime;
    var chunk = Math.max(1, Math.round(ctx.sampleRate * CHUNK_SECONDS));
    if (audio.nextTime < now) audio.nextTime = now + CHUNK_SECONDS;
    while (audio.nextTime < now + LOOKAHEAD) {
      var buffer = ctx.createBuffer(2, chunk, ctx.sampleRate);
      S.fill(audio.mixer, buffer.getChannelData(0), buffer.getChannelData(1), chunk, function () {}, 0);
      var src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(audio.out);
      src.start(audio.nextTime);
      audio.queued.push(src);
      (function (x) { x.onended = function () { var i = audio.queued.indexOf(x); if (i !== -1) audio.queued.splice(i, 1); }; })(src);
      audio.nextTime += chunk / ctx.sampleRate;
    }
    if (audio.mixer.ended) { audio.mixer.ended = false; audio.now = null; state.way = null; state.lit = null; renderPlaying(); }
    if (audio.now && audio.now.info.way === 'sweep') {
      var n = P.sweepNoteAt(audio.now.typeAt, audio.mixer.frameIndex);
      if (n !== audio.now.info.note) { audio.now.info.note = n; state.lit = n; follow(n); renderPlaying(); }
    }
    setTimeout(pump, PUMP_MS);
  }
  function playWay(s, way, note, prefix) {
    if (!s || !live) return;
    startAudio();
    dropQueued();
    var made = framesFor(s, way, note);
    audio.mixer.play([made.frames], rate, made.loopFrom);
    audio.frames = made.frames;
    audio.now = { id: s.id, info: made.info, typeAt: typeOf(s), prefix: prefix || '' };
    state.way = way === 'note' ? null : way;
    if (way !== 'note') state.lastWay = way;
    state.lit = way === 'note' ? note : (way === 'sweep' ? made.info.note : null);
    if (way === 'note') state.lastNote = note;
    if (state.lit !== null) follow(state.lit);
    renderPlaying();
  }
  function stop() {
    if (live && audio.mixer) { dropQueued(); audio.mixer.stop(); }
    audio.now = null;
    state.way = null;
    state.lit = null;
    renderPlaying();
  }
  // Keeps the lit note on the keyboard.
  function follow(n) {
    if (n < state.base || n > state.base + 24) { state.base = Math.max(12, Math.min(96, n - (n % 12))); renderKeyboard(); }
  }

  // ---- picks
  function setPick(s, field, value) {
    picks[s.id] = picks[s.id] || {};
    picks[s.id][field] = value;
    store();
  }
  function goodRange(s) {
    var p = pickOf(s);
    return { from: p.from !== undefined ? p.from : s.range.low, to: p.to !== undefined ? p.to : s.range.high };
  }
  function moveTo(at) {
    var list = inCat(state.cat);
    state.similar = null;
    state.at = Math.max(0, Math.min(list.length - 1, at));
    var s = current();
    if (s) state.base = baseFor(s);
    render();
    if (s) playWay(s, 'own'); else stop();
  }
  function baseFor(s) { return Math.max(12, Math.min(84, s.range.low - (s.range.low % 12))); }
  function choose(s, choice) {
    setPick(s, 'choice', choice);
    if (choice === 'unsure') { render(); return; }
    if (state.similar) { render(); return; }
    var list = inCat(state.cat);
    var at = list.indexOf(s);
    if (at + 1 < list.length) moveTo(at + 1); else { render(); stop(); }
  }
  function setType(s, type) {
    setPick(s, 'type', type);
    if (!state.similar) { state.cat = type; state.at = inCat(type).indexOf(s); }
    render();
  }
  function setGood(s, end, note) {
    if (note === null || note === undefined) return;
    var g = goodRange(s);
    // The other end moves with it where it would cross.
    if (end === 'from') { setPick(s, 'from', note); if (g.to < note) setPick(s, 'to', note); } else { setPick(s, 'to', note); if (g.from > note) setPick(s, 'from', note); }
    renderKeyboard();
    renderCard();
  }

  // ---- notes
  var held = null;
  function noteOn(n) {
    var s = current();
    if (!s) return;
    held = n;
    playWay(s, 'note', n);
  }
  // With Hold note on, a note rings until it is pressed again.
  function noteOff(n) {
    if (held !== n || state.hold) return;
    held = null;
    stop();
  }

  // ---- Compare
  function keptIn(cat) {
    return data.sounds.filter(function (s) { return typeOf(s) === cat && pickOf(s).choice === 'keep'; }).map(function (s) { return s.id; });
  }
  function rankingFor(cat) {
    var ids = keptIn(cat);
    var st = rankings[cat];
    if (st) {
      var known = {};
      var keep = function (id) { return ids.indexOf(id) !== -1; };
      st.queue = st.queue.map(function (r) { return r.filter(keep); }).filter(function (r) { return r.length; });
      if (st.merge) { st.merge.left = st.merge.left.filter(keep); st.merge.right = st.merge.right.filter(keep); st.merge.out = st.merge.out.filter(keep); }
      st.queue.forEach(function (r) { r.forEach(function (id) { known[id] = true; }); });
      if (st.merge) st.merge.left.concat(st.merge.right, st.merge.out).forEach(function (id) { known[id] = true; });
      Object.keys(st.same).forEach(function (id) { known[id] = true; });
      ids.forEach(function (id) { if (!known[id]) st.queue.push([id]); });
    }
    var r = P.createRanking(ids, st);
    rankings[cat] = r.state();
    store();
    return r;
  }
  function openCompare() {
    stop();
    state.compare = { cat: state.cat, what: 'test', note: state.cat === 'bass' ? 36 : 60, side: null };
    render();
  }
  function hear(side) {
    var c = state.compare;
    var r = rankingFor(c.cat);
    var pair = r.pair();
    if (!pair) return;
    c.side = side;
    var s = byId[pair[side]];
    playWay(s, c.what === 'test' ? 'test' : 'note', c.note, side.toUpperCase() + ': ' + (pickOf(s).name || s.name) + ' - ');
    renderCompare();
  }
  function comparePick(which) {
    var c = state.compare;
    var r = rankingFor(c.cat);
    if (!r.pair()) return;
    r.pick(which);
    rankings[c.cat] = r.state();
    store();
    renderCompare();
    if (r.pair()) hear('a'); else stop();
  }

  // ---- drawing
  function renderCats() {
    var box = document.getElementById('cats');
    box.textContent = '';
    data.categories.forEach(function (cat) {
      var list = inCat(cat);
      var left = list.filter(function (s) { return !pickOf(s).choice; }).length;
      var kept = keptIn(cat).length;
      var b = button('', function () { state.cat = cat; state.compare = null; moveTo(0); }, cat === state.cat ? 'on' : '');
      b.setAttribute('data-cat', cat);
      b.appendChild(document.createTextNode(CAT_NAMES[cat]));
      b.appendChild(el('small', {}, left + ' left to hear - ' + kept + ' kept'));
      box.appendChild(b);
    });
  }
  function render() {
    renderCats();
    if (state.compare) renderCompare(); else renderCard();
  }
  function renderCard() {
    var main = document.getElementById('main');
    main.textContent = '';
    if (!live) main.appendChild(el('p', { class: 'status' }, 'The engine did not load from the folder: nothing can play. Open this page from its folder inside the repo.'));
    var s = current();
    var list = inCat(state.cat);
    if (!s) { main.appendChild(el('p', {}, 'Nothing in ' + CAT_NAMES[state.cat] + '.')); return; }
    var p = pickOf(s);
    var card = el('div', { class: 'card', id: 'card' });
    var where = state.similar ? 'Similar to ' + (pickOf(byId[s.of]).name || byId[s.of].name) + ' (' + s.score + '% close)' : CAT_NAMES[state.cat] + ' ' + (state.at + 1) + ' of ' + list.length;
    card.appendChild(el('div', { class: 'small' }, where));
    var name = el('input', { class: 'name', id: 'name', 'aria-label': 'Name' });
    name.value = p.name || s.name;
    name.onchange = function () { setPick(s, 'name', name.value); };
    name.onkeydown = function (ev) { ev.stopPropagation(); if (ev.key === 'Enter' || ev.key === 'Escape') name.blur(); };
    card.appendChild(name);
    var tr = el('div', { class: 'row' });
    tr.appendChild(document.createTextNode('Type: '));
    var sel = el('select', { id: 'type', 'aria-label': 'Type' });
    data.categories.forEach(function (c) { var o = el('option', { value: c }, CAT_NAMES[c]); if (c === typeOf(s)) o.selected = true; sel.appendChild(o); });
    sel.onchange = function () { setType(s, sel.value); sel.blur(); };
    tr.appendChild(sel);
    tr.appendChild(el('span', { class: 'small' }, '  guess: ' + CAT_NAMES[s.type] + ', from: ' + s.why));
    card.appendChild(tr);
    var t = s.traits;
    var pitch = { steady: 'steady pitch', falls: 'pitch falls', rises: 'pitch rises', wobbles: 'pitch wobbles' }[t.pitch];
    card.appendChild(el('div', { class: 'row' }, 'Traits: ' + t.colour.join(' / ') + '; ' + t.length + (t.slowStart ? ', slow start' : '') + '; ' + (t.ending === 'loops' ? 'loops' : 'dies away') + '; ' + pitch + '; ' + (t.arpeggio ? 'arpeggio: ' + t.arpeggio : 'no arpeggio')));
    card.appendChild(el('div', { class: 'small' }, 'From: ' + s.title + (s.author ? ' by ' + s.author : '') + ', ZX-Art rating ' + s.rating + ', sample ' + s.sampleNumber + '; used in ' + s.songs + (s.songs === 1 ? ' song' : ' songs') + (s.groupSongs && s.groupSongs !== s.songs ? ' (' + s.groupSongs + ' with its similar sounds)' : '')));
    var ways = el('div', { class: 'row', id: 'ways' });
    WAY_NAMES.forEach(function (w, i) {
      var b = button((i + 1) + ' ' + w[1], function () { playWay(s, w[0]); }, state.way === w[0] ? 'on' : '');
      b.setAttribute('data-way', w[0]);
      ways.appendChild(b);
    });
    ways.appendChild(button('Stop (Space)', stop));
    card.appendChild(ways);
    card.appendChild(el('div', { class: 'status', id: 'status' }, ''));
    var kb = el('div', { class: 'row' });
    kb.appendChild(button('Octave down (-)', function () { state.base = Math.max(12, state.base - 12); renderKeyboard(); }));
    kb.appendChild(el('span', { id: 'octave' }, P.keyboardLabel(state.base)));
    kb.appendChild(document.createTextNode(' '));
    kb.appendChild(button('Octave up (=)', function () { state.base = Math.min(96, state.base + 12); renderKeyboard(); }));
    kb.appendChild(button('Hold note (H)', toggleHold, state.hold ? 'on' : '', 'Keeps a note until it is pressed again'));
    kb.appendChild(button('Keys play notes (P)', toggleNoteKeys, state.noteKeys ? 'on' : '', 'Z S X D C V G B H N J M and Q 2 W 3 E R 5 T 6 Y 7 U play notes; Escape or P to stop'));
    card.appendChild(kb);
    card.appendChild(el('div', { class: 'keyboard', id: 'keyboard' }));
    card.appendChild(el('div', { class: 'small' }, 'Marked: its lowest and highest notes in its song (orange) and its most played (blue); green tops: good from / to.'));
    var judge = el('div', { class: 'row' });
    Object.keys(CHOICES).forEach(function (c) {
      var b = button(CHOICES[c] + ' (' + c.charAt(0).toUpperCase() + ')', function () { choose(s, c); }, c + (p.choice === c ? ' on' : ''));
      b.setAttribute('data-choice', c);
      judge.appendChild(b);
    });
    var g = goodRange(s);
    judge.appendChild(button('Good from: ' + P.noteName(g.from) + ' ([)', function () { setGood(s, 'from', state.lastNote); }, '', 'Sets it from the last note played'));
    judge.appendChild(button('Good to: ' + P.noteName(g.to) + ' (])', function () { setGood(s, 'to', state.lastNote); }, '', 'Sets it from the last note played'));
    card.appendChild(judge);
    var stars = el('div', { class: 'row', id: 'stars' });
    stars.appendChild(document.createTextNode('Stars: '));
    for (var i = 1; i <= 5; i++) {
      (function (n) {
        var b = button(n + ' (F' + n + ')', function () { setPick(s, 'stars', p.stars === n ? 0 : n); renderCard(); }, p.stars >= n ? 'on' : '');
        b.setAttribute('data-stars', String(n));
        stars.appendChild(b);
      })(i);
    }
    card.appendChild(stars);
    var nav = el('div', { class: 'row' });
    if (state.similar) nav.appendChild(button('Back to its group', function () { state.similar = null; render(); }));
    else {
      nav.appendChild(button('Back (Up)', function () { moveTo(state.at - 1); }));
      nav.appendChild(button('Next (Down)', function () { moveTo(state.at + 1); }));
    }
    nav.appendChild(button('Compare kept ' + CAT_NAMES[state.cat] + ' (C)', openCompare));
    card.appendChild(nav);
    var first = s.of ? byId[s.of] : s;
    if (first.similar.length) {
      var det = el('details', { class: 'similar' });
      if (state.similar) det.open = true;
      det.appendChild(el('summary', {}, '+' + first.similar.length + ' similar'));
      var ul = el('ul');
      first.similar.forEach(function (m) {
        var x = byId[m.id];
        var li = el('li');
        li.appendChild(button((pickOf(x).name || x.name) + ', ' + m.score + '% close', function () { state.similar = x.id; state.base = baseFor(x); render(); playWay(x, 'own'); }, state.similar === x.id ? 'on' : ''));
        li.appendChild(document.createTextNode(' ' + x.title + ', sample ' + x.sampleNumber + (pickOf(x).choice ? ' - ' + CHOICES[pickOf(x).choice] : '')));
        ul.appendChild(li);
      });
      det.appendChild(ul);
      card.appendChild(det);
    }
    var src = el('details');
    src.appendChild(el('summary', {}, 'Provenance and sources (' + s.sources.length + ')'));
    src.appendChild(el('div', { class: 'small' }, s.provenance));
    var sl = el('ul');
    s.sources.forEach(function (x) {
      var li = el('li', {}, x.title + (x.author ? ' by ' + x.author : '') + ', sample ' + x.sample + ' (' + x.file + ') ');
      li.appendChild(el('a', { href: x.url, target: '_blank', rel: 'noopener' }, x.url));
      sl.appendChild(li);
    });
    src.appendChild(sl);
    card.appendChild(src);
    main.appendChild(card);
    main.appendChild(el('div', { class: 'keys' }, 'Keys: 1 to 5 the ways of hearing; Space stop or play again; Down and Up next and back; K keep, D drop, U not sure; F1 to F5 stars; [ and ] good from and to; - and = octave; H hold note; P the computer keys play notes (then D, U, 2, 3 and 5 are notes; Escape to stop); C compare.'));
    renderKeyboard();
    renderPlaying();
  }
  var WHITE = [0, 2, 4, 5, 7, 9, 11];
  function renderKeyboard() {
    var box = document.getElementById('keyboard');
    if (!box) return;
    box.textContent = '';
    var s = current();
    var g = s ? goodRange(s) : null;
    var whiteW = 30;
    var whites = 0;
    for (var n = state.base; n <= state.base + 24; n++) {
      var white = WHITE.indexOf(n % 12) !== -1;
      var k = el('div', { class: 'key ' + (white ? 'white' : 'black'), 'data-note': String(n), title: P.noteName(n) });
      if (white) { k.style.left = (whites * whiteW) + 'px'; k.style.width = whiteW + 'px'; whites += 1; } else { k.style.left = (whites * whiteW - 9) + 'px'; k.style.width = '18px'; }
      if (s) {
        if (n === s.range.low) k.classList.add('low');
        if (n === s.range.high) k.classList.add('high');
        if (s.range.most.indexOf(n) !== -1) k.classList.add('most');
        if (n === g.from || n === g.to) k.classList.add('good');
      }
      if (n % 12 === 0 || n === state.base) k.appendChild(el('span', { class: 'lab' }, P.noteName(n)));
      (function (note) {
        k.onpointerdown = function (ev) {
          ev.preventDefault();
          if (ev.shiftKey && s) { var gr = goodRange(s); setGood(s, Math.abs(note - gr.from) <= Math.abs(note - gr.to) ? 'from' : 'to', note); return; }
          if (state.hold && held === note) { held = null; stop(); return; }
          noteOn(note);
        };
        k.onpointerup = function () { noteOff(note); };
        k.onpointerleave = function () { noteOff(note); };
      })(n);
      box.appendChild(k);
    }
    box.style.width = (whites * whiteW) + 'px';
    var oct = document.getElementById('octave');
    if (oct) oct.textContent = P.keyboardLabel(state.base);
    renderLit();
  }
  function renderLit() {
    Array.prototype.forEach.call(document.querySelectorAll('.key'), function (k) { k.classList.toggle('lit', Number(k.getAttribute('data-note')) === state.lit); });
  }
  function renderPlaying() {
    state.status = audio.now ? audio.now.prefix + P.statusLine(audio.now.info) : '';
    var st = document.getElementById('status');
    if (st) st.textContent = state.status || 'Nothing playing.';
    Array.prototype.forEach.call(document.querySelectorAll('[data-way]'), function (b) { b.classList.toggle('on', b.getAttribute('data-way') === state.way); });
    renderLit();
  }
  function renderCompare() {
    var c = state.compare;
    var main = document.getElementById('main');
    main.textContent = '';
    var r = rankingFor(c.cat);
    var pair = r.pair();
    main.appendChild(el('h2', {}, 'Compare kept ' + CAT_NAMES[c.cat] + ' (' + keptIn(c.cat).length + ')'));
    var what = el('div', { class: 'row' });
    what.appendChild(button('Both play the test part, solo', function () { c.what = 'test'; renderCompare(); }, c.what === 'test' ? 'on' : ''));
    what.appendChild(button('Both play one note held', function () { c.what = 'note'; renderCompare(); }, c.what === 'note' ? 'on' : ''));
    var ns = el('select', { 'aria-label': 'Note' });
    for (var n = 24; n <= 96; n++) { var o = el('option', { value: String(n) }, P.noteName(n)); if (n === c.note) o.selected = true; ns.appendChild(o); }
    ns.onchange = function () { c.note = Number(ns.value); ns.blur(); };
    what.appendChild(ns);
    what.appendChild(el('span', { class: 'small' }, '  (N switches)'));
    main.appendChild(what);
    if (pair) {
      var two = el('div', { class: 'pair' });
      ['a', 'b'].forEach(function (side) {
        var s = byId[pair[side]];
        var card = el('div', { class: 'card' + (c.side === side ? ' on' : '') });
        card.appendChild(el('div', { class: 'small' }, side.toUpperCase()));
        card.appendChild(el('div', { class: 'name' }, pickOf(s).name || s.name));
        card.appendChild(el('div', { class: 'small' }, s.title + ', sample ' + s.sampleNumber));
        card.appendChild(button('Hear ' + side.toUpperCase() + (side === 'a' ? ' (Left)' : ' (Right)'), function () { hear(side); }));
        two.appendChild(card);
      });
      main.appendChild(two);
      var pk = el('div', { class: 'row' });
      pk.appendChild(button('A is better (A)', function () { comparePick('a'); }));
      pk.appendChild(button('B is better (B)', function () { comparePick('b'); }));
      pk.appendChild(button('Same (S)', function () { comparePick('same'); }));
      main.appendChild(pk);
    } else {
      main.appendChild(el('p', {}, keptIn(c.cat).length < 2 ? 'Keep two or more to compare them.' : 'Ranked.'));
    }
    main.appendChild(el('div', { class: 'status', id: 'status' }, ''));
    main.appendChild(el('div', { class: 'small' }, 'Picks so far: ' + r.picks() + (r.done() ? ' (done)' : ' (stop at any time: the ranking so far is kept)')));
    var ol = el('ol', { class: 'ranking' });
    r.order().forEach(function (id) { ol.appendChild(el('li', {}, pickOf(byId[id]).name || byId[id].name)); });
    main.appendChild(ol);
    var same = r.same();
    if (Object.keys(same).length) {
      main.appendChild(el('div', { class: 'small' }, 'Near copies: ' + Object.keys(same).map(function (id) { return (pickOf(byId[id]).name || byId[id].name) + ' = ' + (pickOf(byId[same[id]]).name || byId[same[id]].name); }).join('; ')));
    }
    main.appendChild(button('Back to the sounds (Escape)', closeCompare));
    renderPlaying();
  }
  function closeCompare() { stop(); state.compare = null; render(); }
  function toggleHold() { state.hold = !state.hold; if (!state.hold && audio.now && audio.now.info.way === 'note') { held = null; stop(); } renderCard(); }
  function toggleNoteKeys() { state.noteKeys = !state.noteKeys; renderCard(); }

  // ---- keys
  var down = {};
  document.addEventListener('click', function (ev) { if (ev.target.tagName === 'BUTTON') ev.target.blur(); });
  document.addEventListener('keydown', function (ev) {
    if (ev.ctrlKey || ev.altKey || ev.metaKey) return;
    if (ev.target && (ev.target.tagName === 'INPUT' || ev.target.tagName === 'SELECT')) return;
    var c = P.commandOf(ev, { noteKeys: state.noteKeys, base: state.base, compare: !!state.compare });
    if (!c) { if (ev.repeat && (ev.key === ' ' || /^F[1-5]$/.test(ev.key))) ev.preventDefault(); return; }
    ev.preventDefault();
    var s = current();
    if (state.compare) {
      if (c.pick) comparePick(c.pick);
      else if (c.hear) hear(c.hear);
      else if (c.cmd === 'compare-what') { state.compare.what = state.compare.what === 'test' ? 'note' : 'test'; renderCompare(); }
      else if (c.cmd === 'toggle') { if (audio.now) stop(); else hear(state.compare.side || 'a'); }
      else if (c.cmd === 'compare-off') closeCompare();
      return;
    }
    if (c.note !== undefined) {
      down[ev.code] = c.note;
      if (state.hold && held === c.note) { held = null; stop(); } else noteOn(c.note);
      return;
    }
    if (c.way) playWay(s, c.way);
    else if (c.choice && s) choose(s, c.choice);
    else if (c.stars && s) { setPick(s, 'stars', c.stars); renderCard(); }
    else if (c.cmd === 'toggle') { if (audio.now) stop(); else playWay(s, state.lastWay); }
    else if (c.cmd === 'next' && !state.similar) moveTo(state.at + 1);
    else if (c.cmd === 'back' && !state.similar) moveTo(state.at - 1);
    else if (c.cmd === 'good-from' && s) setGood(s, 'from', state.lastNote);
    else if (c.cmd === 'good-to' && s) setGood(s, 'to', state.lastNote);
    else if (c.cmd === 'octave-down') { state.base = Math.max(12, state.base - 12); renderKeyboard(); }
    else if (c.cmd === 'octave-up') { state.base = Math.min(96, state.base + 12); renderKeyboard(); }
    else if (c.cmd === 'hold') toggleHold();
    else if (c.cmd === 'note-keys') toggleNoteKeys();
    else if (c.cmd === 'note-keys-off') { state.noteKeys = false; renderCard(); }
    else if (c.cmd === 'compare') openCompare();
  });
  document.addEventListener('keyup', function (ev) {
    if (down[ev.code] === undefined) return;
    var n = down[ev.code];
    delete down[ev.code];
    noteOff(n);
  });

  // ---- Save my picks
  document.getElementById('save').onclick = function () {
    var head = ['group id', 'of group', 'type', 'name', 'choice', 'stars', 'good from', 'good to', 'traits', 'provenance', 'similar sources', 'rank', 'same as'];
    var rows = [head.join('\\t')];
    var ranks = {};
    var sameAs = {};
    data.categories.forEach(function (cat) {
      if (!rankings[cat]) return;
      var r = rankingFor(cat);
      r.order().forEach(function (id, i) { ranks[id] = i + 1; });
      var sm = r.same();
      Object.keys(sm).forEach(function (id) { sameAs[id] = sm[id]; });
    });
    data.sounds.forEach(function (s) {
      var p = picks[s.id];
      if (!p || !p.choice) return;
      var g = goodRange(s);
      var t = s.traits;
      var traits = [t.colour.join('/'), t.length, t.ending, 'pitch ' + t.pitch, t.arpeggio ? 'arpeggio ' + t.arpeggio : ''].filter(Boolean).join(', ');
      var similar = (s.of ? [] : s.similar.map(function (m) { return byId[m.id].provenance; })).join(' | ');
      rows.push([s.id, s.of || '', typeOf(s), p.name || s.name, p.choice, p.stars || '', P.noteName(g.from), P.noteName(g.to), traits, s.provenance, similar, ranks[s.id] || '', sameAs[s.id] || ''].join('\\t'));
    });
    var blob = new Blob([rows.join('\\n') + '\\n'], { type: 'text/tab-separated-values' });
    var a = el('a', { href: URL.createObjectURL(blob), download: 'picks.tsv' });
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  };

  // For checking the page: what plays and where.
  window.auditionState = function () {
    var s = current();
    var c = state.compare;
    var pair = c ? rankingFor(c.cat).pair() : null;
    return {
      live: live, cat: state.cat, at: state.at, id: s ? s.id : null, way: state.way, playing: audio.now ? audio.now.id : null,
      status: state.status, lit: state.lit, base: state.base, noteKeys: state.noteKeys, hold: state.hold, lastNote: state.lastNote,
      pick: s ? pickOf(s) : null, good: s ? goodRange(s) : null, channel: s ? s.window.channel : null,
      frames: audio.frames ? audio.frames.length : 0, frameIndex: audio.mixer ? audio.mixer.frameIndex : null,
      compare: c ? { cat: c.cat, what: c.what, pair: pair, picks: rankingFor(c.cat).picks(), order: rankingFor(c.cat).order(), same: rankingFor(c.cat).same() } : null
    };
  };
  window.auditionFrames = function () { return audio.frames ? audio.frames.map(function (f) { return Array.prototype.slice.call(f); }) : null; };
  if (current()) state.base = baseFor(current());
  render();
  // The copy that stands, a moment later: put in place unless picks were
  // made meanwhile.
  if (kept) {
    kept.get(KEY).then(function (value) {
      if (!value || changedHere) return;
      picks = value.picks || {};
      rankings = value.rankings || {};
      render();
    });
  }
})();
</script>
</body>
</html>
`;

module.exports = { CATEGORIES, build, write, page, soundOf };
if (require.main === module) main();
