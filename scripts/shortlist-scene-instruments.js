// SPDX-License-Identifier: GPL-3.0-or-later
// The shortlist of scene instruments for the chip sound library: the sounds
// taken from scene songs (scripts/harvest-scene-instruments.js), ranked by
// how popular the artists who use them are, with the broken ones dropped and
// about 30 kept per kind, spread across sound types, on one audition page.
// A dev tool: nothing here is shipped, and its output is never committed.
//
//   node scripts/shortlist-scene-instruments.js artists <tune pages folder> <names.json> <out.json> [<count>] [--exclude <id>,...]
//   node scripts/shortlist-scene-instruments.js build <scene songs folder> <artists.json> <output folder>
//
// artists: ranks the music authors of ZX-Art from the saved pages of its
// tune list (the API's zxMusic export, one JSON page per file). The API
// gives no figure for an author, so an artist's standing is the sum of the
// ratings of all their tunes there (every format). Only artists with at
// least one PT3 or STC tune (the formats the harvest reads) are ranked;
// authors named in --exclude (for example ZX-Art's "Unknown") are left out.
// names.json maps an author id to { title }; an author it lacks is named
// from the address of one of their tunes.
//
// build: the shortlist from the songs of the ranked artists.
//  1. Every instrument the harvest takes is played as one note held 3 s at
//     the note its song plays it at most; broken ones are dropped
//     (brokenOf): silent, a drum that never ends, a loop that clicks.
//  2. The rest are grouped by kind as on the listening page
//     (scripts/listen-scene-instruments.js: How close at 95), taking the
//     sounds from the higher-placed artists' songs first.
//  3. Groups no ranked artist uses are left out. The rest are ordered
//     (rankGroups) by the ranked artists using any of the group's sounds,
//     then the place of the best of them, then the songs using it, the
//     mean rating of those songs and the notes they play with it.
//  4. Each kind takes QUOTA groups, taking the sound types (subtypeOf) in
//     turn so the list is not one type (spread).
//  5. Each shortlisted sound is written as three WAVs, one note held 1 s on
//     a 128K, at three notes in the range its song plays it (threeNotes).
//  Writes, in the output folder: index.html (the audition page: Keep and
//  No, a note box, saved in the browser, exported as scene-picks.tsv),
//  wav/, shortlist.tsv, artists.tsv and summary.txt.
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const QUOTA = { lead: 40, bass: 30, pad: 20, kick: 30, snare: 30, hat: 30, effect: 30 };
const KINDS = ['lead', 'bass', 'pad', 'kick', 'snare', 'hat', 'effect'];
const DRUMS = { kick: true, snare: true, hat: true };
// A level step of this much or more where the sample loops back is heard as
// a click [A: about half the chip's 15 volume steps, not measured].
const LOOP_JUMP = 8;
const CHECK_FRAMES = 150;          // 3 s at 50.02 frames a second, held
const ENDED_FRAMES = 50;           // a drum still heard in its third second never ends [A]
const NOTE_FRAMES = 50;            // each WAV: one note held 1 s
const MIN_NOTE = 21;               // A-0, the lowest note a song holds
const MAX_NOTE = 119;              // B-8, the highest

// ---- the artists
function rankArtists(tunes, options) {
  const exclude = {};
  ((options && options.exclude) || []).forEach((id) => { exclude[id] = true; });
  const by = new Map();
  tunes.forEach((t) => {
    (t.authorIds || []).forEach((id) => {
      if (exclude[id]) return;
      const a = by.get(id) || { id: id, sum: 0, tunes: 0, harvestable: 0, url: t.url || '' };
      a.sum += Number(t.rating) || 0;
      a.tunes += 1;
      if (t.type === 'PT3' || t.type === 'STC') a.harvestable += 1;
      by.set(id, a);
    });
  });
  return Array.from(by.values()).filter((a) => a.harvestable > 0).sort((a, b) => b.sum - a.sum || a.id - b.id);
}

// ---- broken sounds
// A register frame's channel A is heard: tone or noise on, and a volume
// above 0 or the buzz.
function heardA(f) {
  const on = (f[7] & 1) === 0 || (f[7] & 8) === 0;
  return on && ((f[8] & 0x10) !== 0 || (f[8] & 0x0f) > 0);
}
function levelOf(line, buzz) {
  if (!(line.tone || line.noise || line.env)) return 0;
  return line.env && buzz ? 15 : line.volume;
}
// entry: a harvest entry; frames: its register frames, one note held
// CHECK_FRAMES. -> the reason it is broken, or null.
function brokenOf(entry, frames) {
  if (!frames.some(heardA)) return 'silent';
  if (DRUMS[entry.kind] && frames.slice(-ENDED_FRAMES).some(heardA)) return 'drum never ends';
  const lines = entry.sample.frames;
  const loop = entry.sample.loop;
  if (loop < lines.length - 1) {
    const last = lines[lines.length - 1];
    const first = lines[loop];
    const buzz = !!entry.envelope;
    const loopHeard = lines.slice(loop).some((l) => levelOf(l, buzz) > 0);
    if (loopHeard && !last.volumeSlide && !first.volumeSlide && Math.abs(levelOf(last, buzz) - levelOf(first, buzz)) >= LOOP_JUMP) return 'clicks at the loop';
  }
  return null;
}

// ---- the order of the groups
// groups: [[entry, ...], ...] (each entry with sources [{ p, notes }]);
// rank: author id -> place among the ranked artists (1 is first).
const songKey = (s) => s.p.group + '/' + s.p.file;
const authorsOf = (s) => String(s.p.author_ids || '').split('+').filter(Boolean).map(Number);
function placeOf(entry, rank) {
  let best = Infinity;
  entry.sources.forEach((s) => authorsOf(s).forEach((a) => { if (rank[a]) best = Math.min(best, rank[a]); }));
  return best;
}
const notesOf = (entry) => entry.sources.reduce((n, s) => n + (s.notes || 0), 0);
function rankGroups(groups, rank) {
  const out = [];
  groups.forEach((members) => {
    const artists = {};
    const songs = {};
    let notes = 0;
    members.forEach((e) => e.sources.forEach((s) => {
      authorsOf(s).forEach((a) => { if (rank[a]) artists[a] = rank[a]; });
      songs[songKey(s)] = Number(s.p.rating) || 0;
      notes += s.notes || 0;
    }));
    const ids = Object.keys(artists).map(Number).sort((a, b) => artists[a] - artists[b] || a - b);
    if (!ids.length) return;
    const keys = Object.keys(songs);
    const shown = members.slice().sort((a, b) => placeOf(a, rank) - placeOf(b, rank) || notesOf(b) - notesOf(a) || (a.id < b.id ? -1 : 1))[0];
    out.push({
      members: members, shown: shown, kind: shown.kind, subtype: subtypeOf(shown),
      artists: ids, best: artists[ids[0]], songs: keys.length,
      rating: keys.reduce((n, k) => n + songs[k], 0) / keys.length, notes: notes
    });
  });
  return out.sort((a, b) => b.artists.length - a.artists.length || a.best - b.best || b.songs - a.songs ||
    b.rating - a.rating || b.notes - a.notes || (a.shown.id < b.shown.id ? -1 : 1));
}

// ---- the spread across sound types
function subtypeOf(e) {
  if (e.buzz === 'yes') return 'buzz';
  if (e.ornament && e.ornament.steps.some((s) => s !== 0)) return 'arpeggio';
  if (e.hiss && e.tone) return 'tone and hiss';
  if (e.hiss) return 'hiss';
  return 'plain';
}
// ranked: groups best first, each with .subtype. Takes one of each type in
// turn (types in the order their best group comes) until n are taken.
function spread(ranked, n) {
  const order = [];
  const queues = {};
  ranked.forEach((g) => {
    if (!queues[g.subtype]) { queues[g.subtype] = []; order.push(g.subtype); }
    queues[g.subtype].push(g);
  });
  const out = [];
  while (out.length < n && order.some((t) => queues[t].length)) {
    order.forEach((t) => { if (out.length < n && queues[t].length) out.push(queues[t].shift()); });
  }
  return out;
}

// ---- three notes in the range
// The low and high tenths and the middle of the notes played; where a tenth
// meets the middle, the lowest or highest. A side still without a note of
// its own gets an octave beyond the notes so far (below for the low side,
// above for the high), or beyond the other end where that does not fit
// inside the notes a song holds, or else the middle of the widest gap.
function threeNotes(notes) {
  const s = notes.slice().sort((a, b) => a - b);
  const n = s.length;
  const mid = s[Math.floor(n / 2)];
  let lo = s[Math.floor(n * 0.1)];
  let hi = s[Math.ceil(n * 0.9) - 1];
  if (lo === mid) lo = s[0];
  if (hi === mid) hi = s[n - 1];
  const out = [mid];
  if (lo !== mid) out.push(lo);
  if (hi !== mid) out.push(hi);
  const add = (downFirst) => {
    const low = Math.min(...out) - 12;
    const high = Math.max(...out) + 12;
    const fits = [downFirst ? low : high, downFirst ? high : low].filter((x) => x >= MIN_NOTE && x <= MAX_NOTE);
    if (fits.length) { out.push(fits[0]); return; }
    const sorted = out.slice().sort((x, y) => x - y);
    let at = 0;
    for (let i = 1; i < sorted.length; i++) if (sorted[i] - sorted[i - 1] > sorted[at + 1] - sorted[at]) at = i - 1;
    out.push(Math.round((sorted[at] + sorted[at + 1]) / 2));
  };
  if (lo === mid) add(true);
  if (hi === mid) add(false);
  return out.sort((x, y) => x - y);
}

// ---- the picks file (also run on the page, from its source text)
function picksTsv(items, picks) {
  const clean = (t) => String(t === undefined || t === null ? '' : t).replace(/[\t\r\n]+/g, ' ').trim();
  const rows = ['id\tkind\ttype\tpick\tnote\tsong\tartist\tzxart_id\tsample\tornament'];
  items.forEach((it) => {
    const p = picks[it.id];
    if (!p || !(p.pick || clean(p.note))) return;
    rows.push([it.id, it.kind, it.subtype, p.pick || '', clean(p.note), clean(it.song), clean(it.artist), it.zxart, it.sample, it.ornament].join('\t'));
  });
  return rows.join('\n');
}

// ---- the runs
function readTunes(dir) {
  const tunes = new Map();
  fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort().forEach((f) => {
    JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).responseData.zxMusic.forEach((t) => tunes.set(t.id, t));
  });
  return Array.from(tunes.values());
}
function nameFromUrl(url) {
  const m = /\/authors\/[^/]+\/([^/]+)\//.exec(url || '');
  return m ? m[1].replace(/\d+$/, '').replace(/^./, (c) => c.toUpperCase()) : '';
}
function artistsRun(args) {
  const [pagesDir, namesFile, outFile] = args;
  const count = Number(args[3]) > 0 ? Number(args[3]) : 40;
  const at = args.indexOf('--exclude');
  const exclude = at >= 0 ? args[at + 1].split(',').map(Number) : [];
  const names = JSON.parse(fs.readFileSync(namesFile, 'utf8'));
  const ranked = rankArtists(readTunes(pagesDir), { exclude: exclude }).slice(0, count).map((a, i) => ({
    rank: i + 1, id: a.id, name: (names[a.id] && names[a.id].title) || nameFromUrl(a.url) || String(a.id),
    sum: Number(a.sum.toFixed(2)), tunes: a.tunes, harvestable: a.harvestable
  }));
  fs.writeFileSync(outFile, JSON.stringify(ranked, null, 1) + '\n');
  ranked.forEach((a) => console.log(a.rank + '\t' + a.name + '\t' + a.sum + '\t' + a.tunes));
}

const NOTE_NAMES = ['C-', 'C#', 'D-', 'D#', 'E-', 'F-', 'F#', 'G-', 'G#', 'A-', 'A#', 'B-'];
const noteName = (n) => NOTE_NAMES[((n % 12) + 12) % 12] + (Math.floor(n / 12) - 1);
const tidy = (text) => String(text || '').replace(/\s+/g, ' ').trim();

function buildRun(args) {
  const [songsDir, artistsFile, outDir] = args;
  const { loadApp } = require('./app-loader.js');
  const { harvest } = require('./harvest-scene-instruments.js');
  const L = require('./listen-scene-instruments.js');
  const Songs = require('./listen-songs.js');
  const App = loadApp(['formats', 'analysis']);
  const t0 = Date.now();
  const artists = JSON.parse(fs.readFileSync(artistsFile, 'utf8'));
  const rank = {};
  const nameOf = {};
  artists.forEach((a) => { rank[a.id] = a.rank; nameOf[a.id] = a.name; });
  const { entries } = harvest(App, songsDir);

  // 1. broken ones out
  const dropped = {};
  const good = entries.filter((e) => {
    const why = brokenOf(e, Songs.testFrames(App, e, [{ row: 0, note: e.noteMost, rows: null }], CHECK_FRAMES, 1, CHECK_FRAMES));
    if (why) (dropped[why] = dropped[why] || []).push(e.id);
    return !why;
  });

  // 2. groups within each kind, 3. ordered, 4. spread
  const songsOf = (e) => { const s = {}; e.sources.forEach((x) => { s[songKey(x)] = true; }); return Object.keys(s).length; };
  const counts = {};
  const shortlist = [];
  KINDS.forEach((kind) => {
    const items = good.filter((e) => e.kind === kind).sort((a, b) => placeOf(a, rank) - placeOf(b, rank) ||
      songsOf(b) - songsOf(a) || (Number(b.p.rating) || 0) - (Number(a.p.rating) || 0) || (a.id < b.id ? -1 : 1));
    items.forEach((e) => { if (!e.heard) e.heard = App.analysis.heard(L.recordingOf(App, Songs.noteFrames(App, e, Songs.compareNote(e)))); });
    const groups = L.groupSounds(App, items, L.THRESHOLD).map((g) => [g.first].concat(g.members.map((m) => m.item)));
    const ranked = rankGroups(groups, rank);
    const picked = spread(ranked, QUOTA[kind]);
    counts[kind] = { instruments: items.length, groups: groups.length, ranked: ranked.length, shortlisted: picked.length, types: {} };
    picked.forEach((g) => { counts[kind].types[g.subtype] = (counts[kind].types[g.subtype] || 0) + 1; shortlist.push(g); });
  });

  // 5. three WAVs each, and the page
  fs.mkdirSync(path.join(outDir, 'wav'), { recursive: true });
  fs.readdirSync(path.join(outDir, 'wav')).filter((f) => /^i\d{4}-[A-G][-#]-?\d\.wav$/.test(f)).forEach((f) => fs.unlinkSync(path.join(outDir, 'wav', f)));
  const sound = App.core.soundOf(App.core.createSong({ rows: 1 }));
  const items = shortlist.map((g) => {
    const e = g.shown;
    const notes = threeNotes(e.use.notes);
    const wavs = notes.map((n) => {
      const file = e.id + '-' + noteName(n) + '.wav';
      const frames = Songs.testFrames(App, e, [{ row: 0, note: n, rows: null }], NOTE_FRAMES, 1, NOTE_FRAMES);
      const made = App.formats.exportWAV(frames, Object.assign({}, sound, { stereo: 'MONO' }));
      if (!made.ok) throw new Error(e.id + ': ' + made.error);
      fs.writeFileSync(path.join(outDir, 'wav', file), made.bytes);
      return { note: noteName(n), file: 'wav/' + file };
    });
    const own = authorsOf({ p: e.p }).map((a) => nameOf[a] || 'ZX-Art author ' + a).join(', ');
    return {
      id: e.id, kind: g.kind, subtype: g.subtype, song: tidy(e.p.title), artist: own, zxart: e.p.zxart_id, url: e.p.source,
      rating: e.p.rating, format: e.format, sample: e.sampleNumber, ornament: e.ornamentNumber,
      usedBy: g.artists.map((a) => nameOf[a]), songs: g.songs, notes: g.notes, similar: g.members.length - 1, wavs: wavs
    };
  });
  fs.writeFileSync(path.join(outDir, 'index.html'), pageOf(items, artists));
  const cols = ['id', 'kind', 'type', 'song', 'artist', 'zxart_id', 'rating', 'format', 'sample', 'ornament', 'top_artists_using', 'songs_using', 'notes_played', 'similar_merged', 'notes_heard'];
  fs.writeFileSync(path.join(outDir, 'shortlist.tsv'), [cols.join('\t')].concat(items.map((it) => [it.id, it.kind, it.subtype, it.song, it.artist, it.zxart,
    it.rating, it.format, it.sample, it.ornament, it.usedBy.join(', '), it.songs, it.notes, it.similar, it.wavs.map((w) => w.note).join(' ')].join('\t'))).join('\n') + '\n');
  fs.writeFileSync(path.join(outDir, 'artists.tsv'), ['rank\tzxart_author_id\tname\tsum_of_tune_ratings\ttunes'].concat(artists.map((a) => [a.rank, a.id, a.name, a.sum, a.tunes].join('\t'))).join('\n') + '\n');
  const summary = [
    'instruments harvested: ' + entries.length,
    'dropped as broken: ' + Object.keys(dropped).sort().map((k) => k + ' ' + dropped[k].length).join(', '),
    'per kind (instruments, groups, groups a ranked artist uses, shortlisted, by type):'
  ].concat(KINDS.map((k) => '  ' + k + ': ' + counts[k].instruments + ', ' + counts[k].groups + ', ' + counts[k].ranked + ', ' + counts[k].shortlisted +
    ' (' + Object.keys(counts[k].types).map((t) => t + ' ' + counts[k].types[t]).join(', ') + ')'))
    .concat(['shortlisted: ' + items.length + ', wav files: ' + items.length * 3, 'seconds: ' + Math.round((Date.now() - t0) / 1000)]);
  fs.writeFileSync(path.join(outDir, 'summary.txt'), summary.join('\n') + '\n');
  console.log(summary.join('\n'));
}

// ---- the page: one file, the WAVs beside it
function pageOf(items, artists) {
  const data = JSON.stringify({ items: items, artists: artists }).replace(/</g, '\\u003c');
  return PAGE.replace('/*DATA*/', () => 'const DATA = ' + data + ';\n' + picksTsv.toString());
}
const PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Scene sound shortlist</title>
<style>
body { font: 14px/1.4 system-ui, sans-serif; margin: 0; background: #16161a; color: #e8e8ee; }
header { position: sticky; top: 0; background: #202028; padding: 10px 16px; border-bottom: 1px solid #333; z-index: 1; }
header button, nav button { font: inherit; margin-right: 6px; padding: 4px 10px; background: #2c2c36; color: inherit; border: 1px solid #444; border-radius: 4px; cursor: pointer; }
nav button.on { background: #4a4a7a; }
main { padding: 8px 16px 40px; }
.sound { display: grid; grid-template-columns: 70px 1fr auto; gap: 4px 12px; padding: 8px; border-bottom: 1px solid #2a2a32; }
.sound.keep { background: #1d2e22; } .sound.no { background: #2e1d1d; opacity: 0.7; }
.what { color: #aab; font-size: 12px; }
.plays button { min-width: 52px; }
.judge button.on.k { background: #2f6b3c; } .judge button.on.n { background: #7a3030; }
.judge input { width: 220px; font: inherit; background: #111; color: inherit; border: 1px solid #444; padding: 3px; }
button { font: inherit; padding: 3px 8px; background: #2c2c36; color: inherit; border: 1px solid #444; border-radius: 4px; cursor: pointer; }
a { color: #9bf; }
</style>
</head>
<body>
<header>
<nav id="kinds"></nav>
<div style="margin-top:6px"><span id="count"></span> <button id="export">Export scene-picks.tsv</button> <button id="artistsBtn">Artists</button></div>
</header>
<main id="list"></main>
<script>
/*DATA*/
const KEY = 'scene-shortlist-picks';
let picks = {};
try { picks = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { picks = {}; }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(picks)); } catch (e) { /* storage refused: picks stay for this visit */ } count(); };
const kinds = ['lead', 'bass', 'pad', 'kick', 'snare', 'hat', 'effect'];
let kind = 'lead';
let audio = null;
function play(file) { if (audio) audio.pause(); audio = new Audio(file); audio.play(); }
function count() {
  const inKind = DATA.items.filter((i) => i.kind === kind);
  const k = inKind.filter((i) => picks[i.id] && picks[i.id].pick === 'keep').length;
  const n = inKind.filter((i) => picks[i.id] && picks[i.id].pick === 'no').length;
  document.getElementById('count').textContent = kind + ': ' + inKind.length + ' sounds, ' + k + ' kept, ' + n + ' no, ' + (inKind.length - k - n) + ' to judge';
}
function el(tag, props, kids) { const e = document.createElement(tag); Object.assign(e, props || {}); (kids || []).forEach((c) => e.append(c)); return e; }
function nav() {
  const box = document.getElementById('kinds'); box.textContent = '';
  kinds.forEach((k) => box.append(el('button', { textContent: k + ' (' + DATA.items.filter((i) => i.kind === k).length + ')', className: k === kind ? 'on' : '', onclick: () => { kind = k; nav(); list(); } })));
}
function list() {
  const box = document.getElementById('list'); box.textContent = '';
  DATA.items.filter((i) => i.kind === kind).forEach((it, n) => {
    const p = picks[it.id] || {};
    const row = el('div', { className: 'sound' + (p.pick ? ' ' + p.pick : '') });
    const set = (v) => { picks[it.id] = Object.assign({}, picks[it.id], { pick: (picks[it.id] || {}).pick === v ? '' : v }); save(); list(); };
    const note = el('input', { value: p.note || '', placeholder: 'note', oninput: (ev) => { picks[it.id] = Object.assign({}, picks[it.id], { note: ev.target.value }); save(); } });
    row.append(
      el('div', {}, [el('b', { textContent: (n + 1) + '. ' }), el('div', { className: 'what', textContent: it.subtype })]),
      el('div', {}, [
        el('div', { className: 'plays' }, it.wavs.map((w) => el('button', { textContent: w.note, onclick: () => play(w.file) }))),
        el('div', { className: 'what' }, [it.id + ' - ' + it.song + ' by ' + it.artist + ' (' + it.format + ', rated ' + it.rating + ', sample ' + it.sample + (it.ornament ? ', ornament ' + it.ornament : '') + ') - ',
          el('a', { href: it.url, textContent: 'ZX-Art', target: '_blank', rel: 'noopener' }),
          el('br'), 'used by ' + it.usedBy.join(', ') + ' - ' + it.songs + ' song' + (it.songs === 1 ? '' : 's') + ', ' + it.notes + ' notes' + (it.similar ? ', ' + it.similar + ' similar merged' : '')])
      ]),
      el('div', { className: 'judge' }, [
        el('button', { textContent: 'Keep', className: 'k' + (p.pick === 'keep' ? ' on' : ''), onclick: () => set('keep') }),
        el('button', { textContent: 'No', className: 'n' + (p.pick === 'no' ? ' on' : ''), onclick: () => set('no') }),
        ' ', note])
    );
    box.append(row);
  });
  count();
}
document.getElementById('export').onclick = () => {
  const blob = new Blob([picksTsv(DATA.items, picks) + '\\n'], { type: 'text/tab-separated-values' });
  const a = el('a', { href: URL.createObjectURL(blob), download: 'scene-picks.tsv' });
  document.body.append(a); a.click(); a.remove();
};
document.getElementById('artistsBtn').onclick = () => {
  alert(DATA.artists.map((a) => a.rank + '. ' + a.name + ' - ' + a.sum + ' (' + a.tunes + ' tunes)').join('\\n'));
};
nav(); list();
</script>
</body>
</html>
`;

module.exports = { QUOTA, KINDS, LOOP_JUMP, rankArtists, brokenOf, rankGroups, subtypeOf, spread, threeNotes, picksTsv, pageOf };
if (require.main === module) {
  const [cmd, ...rest] = process.argv.slice(2);
  if (cmd === 'artists' && rest.length >= 3) artistsRun(rest);
  else if (cmd === 'build' && rest.length >= 3) buildRun(rest);
  else {
    console.error('usage: node scripts/shortlist-scene-instruments.js artists <tune pages folder> <names.json> <out.json> [<count>] [--exclude <id>,...]\n' +
      '       node scripts/shortlist-scene-instruments.js build <scene songs folder> <artists.json> <output folder>');
    process.exit(2);
  }
}
