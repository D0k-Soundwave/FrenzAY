// SPDX-License-Identifier: GPL-3.0-or-later
// The second style sounds listening page, for D0k's marks of 8 December
// 2026: each changed sound as it was before and as it is now, side by side,
// with one mark box a row whose meaning is the same on every row
// ("yes = keep" the sound as it is now). The rows:
//   the eight buzz sounds that ended on a strange sound, back to their
//     design, and the Bass guitar (fingered) among them
//   the tuned buzz sounds D0k kept, their release now cut as their
//     design's (every buzz sound, by his ruling)
//   the remade Tubular bell
//   the Vinyl crackle made audible (four hits, one a beat at 125 bpm)
// "Before" is the library as it was at a commit given on the command line
// (the commit before these changes), read with git show and run in place
// of the current one. Every sound: one note held 1 s and its release, on the
// 128K (scripts/measure-library-sounds.js), at the note given; a buzz sound
// where its buzz is heard. The page opens from its folder (no fetch); each
// sound is a WAV beside it. A dev tool: nothing here is shipped, and its
// output is never committed.
//
//   node scripts/make-style-sounds-2-page.js <folder> <commit before>
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const M = require('./measure-library-sounds.js');
const { wav } = require('./make-style-sounds-page.js');

const ROOT = path.join(__dirname, '..');
const LIB = ['src/presets/part-sounds.js', 'src/presets/chip-library.js', 'src/presets/sound-library.js'];
const EIGHT = ['sawBuzzBass', 'softBuzzBass', 'buzzChorus', 'bassFingered', 'bassoon', 'tuba', 'pulseBass', 'postPunkBass'];
const C2 = 36;

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const copy = (x) => JSON.parse(JSON.stringify(x));

// The library's sounds and the Lo-fi kit's crackle, from the given sources.
function libraryOf(App, sources) {
  sources.forEach((src) => (0, eval)(src));
  return { sounds: copy(App.presets.library.sounds), crackle: copy(App.presets.kits.lofiKit.drums.find((d) => d.id === 'crackle')) };
}

// A drum hit four times, one a beat at 125 bpm (24 frames at 50.02 a second).
function hits(App, drum) {
  const kit = { d: { role: drum.role, frames: drum.frames } };
  const frames = App.allocator.plan({ machine: 'ZX128', length: 4 * 24 + 10,
    parts: { drums: { kit: kit, loudness: 15, hits: [0, 24, 48, 72].map((on) => ({ drum: 'd', on: on })) } } }).frames;
  const core = App.core;
  return App.engine.renderOffline(frames, { rate: core.frameRate('ZX128'), sampleRate: M.SAMPLE_RATE,
    clock: core.CLOCKS.ZX128, chipType: 'AY', stereo: 'MONO', machine: 'ZX128' }).left;
}

function tail(m) {
  return m.shape.slice(46, 66).replace(/0+$/, '') || '-';
}

function main() {
  const out = process.argv[2];
  const before = process.argv[3];
  if (!out || !before) { console.error('usage: node scripts/make-style-sounds-2-page.js <folder> <commit before>'); process.exit(1); }
  const { loadApp } = require('./app-loader.js');
  const App = loadApp();
  const old = libraryOf(App, LIB.map((f) => execFileSync('git', ['show', before + ':' + f], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 })));
  const now = libraryOf(App, LIB.map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8')));
  fs.mkdirSync(path.join(out, 'wav'), { recursive: true });
  const rows = [];
  const audio = (name) => '<audio controls preload="none" src="wav/' + esc(name) + '.wav"></audio>';
  const put = (name, samples) => fs.writeFileSync(path.join(out, 'wav', name + '.wav'), wav(samples, M.SAMPLE_RATE));
  const row = (key, cells) => rows.push('<tr data-key="' + esc(key) + '">' + cells.map((c) => '<td>' + c + '</td>').join('') +
    '<td><select><option></option><option>yes</option><option>no</option></select> <input size="24" placeholder="note"></td></tr>');
  const head = (title, text) => {
    rows.push('<tr><th colspan="5"><h2>' + esc(title) + '</h2><p>' + esc(text) + '</p></th></tr>');
    rows.push('<tr><th>Sound</th><th>Before</th><th>Now</th><th>What changed</th><th>Mark</th></tr>');
  };
  // A sound before and now at a note; the summary is the level line around
  // the note's end (frames 46 to 65: the last four held, then the release;
  // 'B' where the buzz is heard).
  const pair = (id, note, what) => {
    const a = M.measure(App, old.sounds[id].sound, note);
    const b = M.measure(App, now.sounds[id].sound, note);
    put(id + '-before', a.samples);
    put(id + '-now', b.samples);
    row(id, [esc(now.sounds[id].name) + '<br><small>' + id + ', note ' + note + '</small>',
      audio(id + '-before') + '<br><small>end ' + esc(tail(a)) + '</small>',
      audio(id + '-now') + '<br><small>end ' + esc(tail(b)) + '</small>', esc(what)]);
  };

  head('1. The eight that ended on a strange sound, back to their design',
    'Before: the tuned version, whose faded release was played on the tone alone after the buzz. Now: the design, the buzz cut at the end. Bass guitar (fingered) is one of the eight.');
  EIGHT.forEach((id) => pair(id, C2, 'back to the design: the buzz to the last frame, then cut'));

  // The buzz sounds whose release changed: those whose sound differs from
  // before, other than the eight and the ones back to their design (a tuned
  // version before, none now), which D0k heard both ways on the first page.
  const kept = Object.keys(now.sounds).filter((id) => now.sounds[id].sound.buzz && old.sounds[id] &&
    EIGHT.indexOf(id) === -1 && !(old.sounds[id].design && !now.sounds[id].design) &&
    JSON.stringify(old.sounds[id].sound) !== JSON.stringify(now.sounds[id].sound));
  head('2. The other buzz sounds whose ending changed',
    'Every buzz sound now ends cut, as its design does, never with a change of sound in the tail. Played at the bottom of its range, where its buzz is heard.');
  kept.forEach((id) => pair(id, now.sounds[id].range[0], 'the buzz cut at the end; before, the release was played on the tone'));

  head('3. Tubular bell, remade', 'Now: a plain tone bell, a bright start, a slow fall, one frame an octave up at the start. Played at C5.');
  pair('tubularBell', 72, 'remade: tone only, bright start, slow fall, octave flicker on the first frame');

  head('4. Vinyl crackle, the Lo-fi kit\'s drum', 'Four hits, one a beat. Before: one frame of hiss at level 3. Now: three frames of hiss falling 8, 7, 6.');
  put('crackle-before', hits(App, old.crackle));
  put('crackle-now', hits(App, now.crackle));
  const lv = (d) => d.frames.map((f) => f.level.toString(16).toUpperCase()).join('');
  row('crackle', ['Vinyl crackle<br><small>lofiKit crackle</small>', audio('crackle-before') + '<br><small>levels ' + lv(old.crackle) + '</small>',
    audio('crackle-now') + '<br><small>levels ' + lv(now.crackle) + '</small>', 'audible: three frames of hiss, falling']);

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Style sounds 2</title>
<style>body{font:14px sans-serif;margin:1em}table{border-collapse:collapse}td,th{border:1px solid #ccc;padding:4px;vertical-align:top;text-align:left}small{color:#555}audio{width:220px}</style>
</head><body>
<h1>Style sounds 2: the endings, the bell, the crackle</h1>
<p><b>Every mark box means the same: yes = keep the sound as it is now (the "Now" column).</b></p>
<p>Every sound: one note held 1 s and its release, on the 128K. Under each player, "end" is the level a frame from the last four held frames into the release (B where the buzz is heard). Marks are kept in this browser. <button id="show">Show marks as text</button></p>
<textarea id="marks" rows="6" cols="100"></textarea>
<table>
${rows.join('\n')}
</table>
<script>
(function () {
  var KEY = 'style-sounds-2-marks';
  var marks = {};
  try { marks = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { marks = {}; }
  var save = function () { try { localStorage.setItem(KEY, JSON.stringify(marks)); } catch (e) { /* kept for this visit */ } };
  Array.prototype.forEach.call(document.querySelectorAll('tr[data-key]'), function (tr) {
    var key = tr.getAttribute('data-key');
    var sel = tr.querySelector('select');
    var note = tr.querySelector('input');
    var m = marks[key] || {};
    sel.value = m.mark || '';
    note.value = m.note || '';
    var put = function () { marks[key] = { mark: sel.value, note: note.value }; save(); };
    sel.onchange = put;
    note.oninput = put;
  });
  document.getElementById('show').onclick = function () {
    document.getElementById('marks').value = Object.keys(marks).filter(function (k) { return marks[k].mark || marks[k].note; })
      .map(function (k) { return k + '\\t' + marks[k].mark + '\\t' + marks[k].note; }).join('\\n');
  };
})();
</script>
</body></html>
`;
  fs.writeFileSync(path.join(out, 'index.html'), html);
  console.log('page written: ' + path.join(out, 'index.html') + ' (' + rows.filter((r) => r.indexOf('data-key') !== -1).length + ' rows; kept buzz sounds: ' + kept.join(', ') + ')');
}

if (require.main === module) main();
