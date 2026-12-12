// SPDX-License-Identifier: GPL-3.0-or-later
// The sound effect kinds' listening page: each of the six starting kinds of
// the designer (src/core/effect-kinds.js) rendered to WAV on the 128K by the
// app's own export (played alone on channel B, three times with a pause so
// each is heard clearly), and a page to mark each one: "yes: keep this kind"
// or "no: say what is wrong in the note". The marks are kept in the browser
// and can be copied out. The page opens from its folder (data.js is a
// classic script, no fetch). A dev tool: nothing here is shipped.
//
//   node scripts/make-sfx-kinds-page.js <folder>
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { loadApp } = require('./app-loader.js');

const out = process.argv[2];
if (!out) { console.error('usage: node scripts/make-sfx-kinds-page.js <folder>'); process.exit(1); }
const App = loadApp(['effects', 'formats']);
const E = App.core.effects;
const rate = App.core.frameRate('ZX128');
const NAMES = { jump: 'Jump', coin: 'Coin', shot: 'Shot', explosion: 'Explosion', powerup: 'Power-up', hit: 'Hit' };
const WORDS = {
  jump: 'A short note that slides up.', coin: 'Two quick bright notes, the second higher.', shot: 'A note with hiss that drops fast and fades.',
  explosion: 'A long, rough hiss that rumbles away.', powerup: 'Notes that climb quickly, for picking up something good.', hit: 'A short thump with a little hiss.'
};
fs.mkdirSync(path.join(out, 'wav'), { recursive: true });
const items = [];
for (const k of E.KIND_ORDER) {
  const made = E.fromKind(k);
  const one = E.registers({ frames: made.frames }, 1);
  const frames = [];
  for (let n = 0; n < 3; n++) { one.forEach((r) => frames.push(r)); for (let p = 0; p < 25; p++) frames.push(new Uint8Array(14)); }
  const r = App.formats.exportWAV(frames, { rate, machine: 'ZX128' });
  if (!r.ok) throw new Error(k + ': ' + r.error);
  fs.writeFileSync(path.join(out, 'wav', k + '.wav'), Buffer.from(r.bytes));
  const s = made.shape;
  items.push({
    id: k, name: NAMES[k], words: WORDS[k], file: 'wav/' + k + '.wav', frames: made.frames.length,
    seconds: Number((made.frames.length / rate).toFixed(2)),
    settings: 'start note ' + s.pitch + ', slide ' + s.slide + ', ' + (s.tone ? 'note' : 'no note') + ', ' + (s.hiss ? 'hiss ' + s.noise + ' to ' + s.noiseEnd : 'no hiss') + ', volume ' + s.volume + ' to ' + s.end
  });
}
fs.writeFileSync(path.join(out, 'data.js'), 'window.KINDS = ' + JSON.stringify(items, null, 1) + ';\n');
const page = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Sound effect kinds: listening</title>
<style>
body { font: 15px system-ui, sans-serif; background: #15171c; color: #e6e8ee; margin: 0; padding: 20px; max-width: 880px; }
h1 { font-size: 20px; } .how { background: #20242c; border-radius: 8px; padding: 12px 16px; margin: 12px 0 20px; line-height: 1.5; }
.kind { background: #1c1f26; border: 1px solid #2c313b; border-radius: 8px; padding: 12px 16px; margin: 10px 0; }
.kind h2 { margin: 0 0 4px; font-size: 17px; } .small { color: #9aa1b0; font-size: 13px; }
label { margin-right: 18px; } textarea { width: 100%; box-sizing: border-box; margin-top: 8px; background: #12141a; color: inherit; border: 1px solid #2c313b; border-radius: 6px; padding: 6px; }
button { background: #2a2f3a; color: inherit; border: 1px solid #3a404d; border-radius: 6px; padding: 6px 12px; }
</style></head><body>
<h1>Sound effect kinds: listening</h1>
<div class="how"><b>How to mark.</b> Each kind below is the version in the app now, played three times on the ZX Spectrum 128K (channel B).
Choose <b>yes: keep this kind</b> if it sounds like its name, or <b>no: say what is wrong in the note</b> and write what to change. Marks are kept in this browser.</div>
<div id="list"></div>
<p><button id="copy">Copy the marks as text</button> <span id="done" class="small"></span></p>
<script src="data.js"></script>
<script>
(function () {
  var KEY = 'sfx-kinds-marks';
  var marks = {};
  try { marks = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { marks = {}; }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(marks)); } catch (e) { /* kept for this visit only */ } }
  var list = document.getElementById('list');
  window.KINDS.forEach(function (k) {
    var m = marks[k.id] || { mark: '', note: '' };
    marks[k.id] = m;
    var d = document.createElement('div'); d.className = 'kind';
    d.innerHTML = '<h2></h2><div class="small"></div><audio controls loop preload="none"></audio><div class="small"></div>' +
      '<div><label><input type="radio" value="yes"> yes: keep this kind</label><label><input type="radio" value="no"> no: say what is wrong in the note</label></div><textarea rows="2" placeholder="Note"></textarea>';
    d.querySelector('h2').textContent = k.name;
    d.querySelectorAll('.small')[0].textContent = k.words + ' (' + k.frames + ' frames, ' + k.seconds + ' s)';
    d.querySelectorAll('.small')[1].textContent = k.settings;
    d.querySelector('audio').src = k.file;
    d.querySelectorAll('input').forEach(function (r) {
      r.name = 'mark-' + k.id; r.checked = m.mark === r.value;
      r.addEventListener('change', function () { m.mark = r.value; save(); });
    });
    var t = d.querySelector('textarea'); t.value = m.note;
    t.addEventListener('input', function () { m.note = t.value; save(); });
    list.appendChild(d);
  });
  document.getElementById('copy').addEventListener('click', function () {
    var text = window.KINDS.map(function (k) { var m = marks[k.id]; return k.name + '\t' + (m.mark || '-') + '\t' + m.note.split('\n').join(' '); }).join('\n');
    var done = document.getElementById('done');
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { done.textContent = 'Copied.'; }, function () { done.textContent = text; });
    else done.textContent = text;
  });
})();
</script></body></html>
`;
fs.writeFileSync(path.join(out, 'index.html'), page);
console.log('wrote ' + items.length + ' kinds to ' + out);
