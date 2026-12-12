// SPDX-License-Identifier: GPL-3.0-or-later
// The style sounds' listening page: each style design the style palettes
// tuned, as designed and as tuned; each sound made for the palettes' gaps;
// and the library's pruning groups (docs/research/style-palettes.md 5), the
// sounds of each side by side with the one to keep marked. Each row has a
// mark box; the marks are kept in the browser and shown as text to copy.
// The page opens from its folder (no fetch); each sound is a WAV beside it.
// A dev tool: nothing here is shipped, and its output is never committed.
//
//   node scripts/make-style-sounds-page.js <folder>
//
// The groups (groupsOf), every sound measured by scripts/measure-library-
// sounds.js (a note held 1 s on the 128K; a bass at C2, see below):
//   Chords pads   the chip library's eight arpeggio pads as the Chords part
//                 plays them (the chord's own notes, a major chord here; only
//                 each pad's speed and level shape its own), in three groups
//                 (style-palettes.md 5: keep three)
//   kicks, snares, hats   each family in EIGHT groups (style-palettes.md 5:
//                 "about 8 of each family"); the distance of the last join is
//                 that family's cut
//   breathy       the breathy and noisy melodic sounds section 5 lists, one
//                 group; the two furthest apart are kept (section 5: keep two)
//   pairs         each set of section 5's "same job twice", in groups within
//                 DISTANCE: the mean of the three drum families' cuts, the
//                 distance at which a family falls to the number of sounds
//                 the research says a beginner can tell apart
// A group's keeper: the one the style palettes name (section 3; where they
// name more than one, each is kept and the group is a question for the
// listener), else one a starter tune or example song uses, else the
// cleanest (the smallest level jump held or at the end, then the louder).
// A bass is measured at C2, not C4: at C4 a buzz bass plays its Lite (the
// buzz is out of tune there), so C4 would compare Lites, not the basses.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const M = require('./measure-library-sounds.js');

const KITS = { kick: 8, snare: 8, hat: 8 };
const PADS = ['padArp1', 'padArp2', 'padArp3', 'padArp4', 'padArp5', 'padArp6', 'padArp7', 'padArp8'];
const BREATHY = ['leadToneHiss1', 'leadToneHiss2', 'leadToneHiss3', 'leadToneHiss4', 'leadToneHiss6', 'leadToneHiss8', 'leadToneHiss10',
  'bassToneHiss1', 'bassToneHiss2', 'bassToneHiss3', 'bassToneHiss4', 'bassToneHiss5', 'bassToneHiss7', 'leadArp1', 'leadArp9', 'leadArp10'];
// style-palettes.md 5, "the same job twice", the chip library's sounds by
// their ids (Saw lead leadBuzz10, Round bass bassBuzz4, Saw bass bassBuzz8).
const PAIRS = [['sawLead', 'leadBuzz10'], ['roundBuzzBass', 'bassBuzz4'], ['sawBuzzBass', 'bassBuzz8'], ['octaveBass', 'octaveBuzzBass'],
  ['drone', 'spaceDrone'], ['churchOrgan', 'cathedralOrgan'], ['violin', 'fiddle'], ['tinWhistle', 'recorder', 'panPipes'],
  ['celesta', 'musicBox', 'toyPiano', 'glockenspiel'], ['bassFingered', 'bassPicked', 'uprightBass'], ['piano', 'honkyTonk'],
  ['nylonGuitar', 'steelGuitar']];
const C2 = 36;

function isBass(App, id) {
  const e = App.presets.library.sounds[id];
  return e.family === 'bass' || M.roleOf(id) === 'bass' || (e.range && e.range[1] <= 55);
}
function noteFor(App, id) { return isBass(App, id) ? C2 : M.noteOf(App.presets.library.sounds[id]); }

// The library ids the starter tunes and the example songs use.
function usedBySongs(App) {
  const root = path.join(__dirname, '..', 'src', 'presets');
  const text = ['starter-tunes.js', 'styles.js'].map((f) => fs.readFileSync(path.join(root, f), 'utf8')).join('\n');
  const ids = new Set();
  (text.match(/'[A-Za-z][A-Za-z0-9]*'/g) || []).forEach((q) => { const id = q.slice(1, -1); if (App.presets.library.sounds[id]) ids.add(id); });
  return ids;
}

// -> the ids kept: every one the style palettes name (more than one is a
// question for the listener), else one a song uses, else the cleanest.
function keeperOf(ids, measures, used) {
  const named = ids.filter((id) => M.roleOf(id));
  if (named.length) return named;
  const songs = ids.filter((id) => used.has(id));
  if (songs.length) return [songs[0]];
  return [ids.slice().sort((a, b) => {
    const ca = Math.max(measures[a].jump, measures[a].end);
    const cb = Math.max(measures[b].jump, measures[b].end);
    return ca - cb || measures[b].loudness - measures[a].loudness;
  })[0]];
}

// The pruning groups: { distance, cuts, sections: [{ id, groups: [{ ids, keep: [ids] }] }], measures }
function groupsOf(App) {
  const lib = App.presets.library;
  const used = usedBySongs(App);
  const measures = {};
  const m = (id, sound) => {
    if (!measures[id]) { measures[id] = M.measure(App, sound || lib.sounds[id].sound, noteFor(App, id)); delete measures[id].samples; }
    return measures[id];
  };
  const sections = [];
  const cuts = {};
  // The Chords pads, as the Chords part plays them.
  const padIds = PADS.filter((id) => lib.sounds[id]);
  padIds.forEach((id) => {
    const s = JSON.parse(JSON.stringify(lib.sounds[id].sound));
    if (s.arp) s.arp = { steps: [0, 4, 7], speed: s.arp.speed || 1 };
    m(id, s);
  });
  const pads = M.cluster(padIds.map((id) => measures[id]), M.distance, { k: 3 });
  sections.push({ id: 'pads', groups: pads.groups.map((g) => { const ids = g.map((i) => padIds[i]); return { ids: ids, keep: keeperOf(ids, measures, used) }; }) });
  // The drums.
  Object.keys(KITS).forEach((fam) => {
    const ids = Object.keys(lib.sounds).filter((id) => lib.sounds[id].family === fam);
    ids.forEach((id) => m(id));
    const c = M.cluster(ids.map((id) => measures[id]), M.distance, { k: KITS[fam] });
    cuts[fam] = c.cut;
    sections.push({ id: fam, groups: c.groups.map((g) => { const gi = g.map((i) => ids[i]); return { ids: gi, keep: keeperOf(gi, measures, used) }; }) });
  });
  const distance = (cuts.kick + cuts.snare + cuts.hat) / 3;
  // The breathy and noisy melodic sounds: one group, the two furthest apart kept.
  const br = BREATHY.filter((id) => lib.sounds[id]);
  br.forEach((id) => m(id));
  let pair = [br[0], br[1]];
  let far = -1;
  br.forEach((a, i) => br.slice(i + 1).forEach((b) => { const d = M.distance(measures[a], measures[b]); if (d > far) { far = d; pair = [a, b]; } }));
  sections.push({ id: 'breathy', groups: [{ ids: br, keep: pair }] });
  // The same job twice.
  const pairGroups = [];
  PAIRS.forEach((set) => {
    const ids = set.filter((id) => lib.sounds[id]);
    ids.forEach((id) => m(id));
    const c = M.cluster(ids.map((id) => measures[id]), M.distance, { k: 1, most: distance });
    c.groups.forEach((g) => { const gi = g.map((i) => ids[i]); pairGroups.push({ ids: gi, keep: keeperOf(gi, measures, used), set: ids }); });
  });
  sections.push({ id: 'pairs', groups: pairGroups });
  return { distance: distance, cuts: cuts, sections: sections, measures: measures };
}

// ---- the page
function wav(samples, rate) {
  const n = samples.length;
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  let peak = 0;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(samples[i]));
  // Every WAV at one gain, so levels compare across the page: the chip's
  // loudest sounds just under full scale.
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(samples[i] * 0.9 * 32767))), 44 + i * 2);
  return b;
}
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function summary(m) {
  return 'levels ' + m.shape.replace(/0+$/, '').slice(0, 40) + ' | tone ' + m.tone + ', hiss ' + m.hiss + ', buzz ' + m.buzz +
    ' frames | brightness ' + m.brightness + ' Hz | loudest ' + (isFinite(m.loudness) ? m.loudness.toFixed(1) : '-') + ' dBFS | largest jump ' + Math.max(m.jump, m.end);
}

function main() {
  const out = process.argv[2];
  if (!out) { console.error('usage: node scripts/make-style-sounds-page.js <folder>'); process.exit(1); }
  const { loadApp } = require('./app-loader.js');
  const App = loadApp();
  const run = (rel) => (0, eval)(fs.readFileSync(path.join(__dirname, '..', rel), 'utf8'));
  ['src/presets/part-sounds.js', 'src/presets/chip-library.js', 'src/presets/sound-library.js'].forEach((f) => { if (!App.files.start.includes(f)) run(f); });
  const lib = App.presets.library;
  fs.mkdirSync(path.join(out, 'wav'), { recursive: true });
  const rows = [];
  const write = (name, sound, note) => {
    const m = M.measure(App, sound, note);
    fs.writeFileSync(path.join(out, 'wav', name + '.wav'), wav(m.samples, M.SAMPLE_RATE));
    return m;
  };
  const audio = (name) => '<audio controls preload="none" src="wav/' + esc(name) + '.wav"></audio>';
  const row = (key, cells) => rows.push('<tr data-key="' + esc(key) + '">' + cells.map((c) => '<td>' + c + '</td>').join('') +
    '<td><select><option></option><option>yes</option><option>no</option></select> <input size="24" placeholder="note"></td></tr>');
  const near = (M.measure(App, { volume: '|F' }, 72).loudness - M.measure(App, { volume: '|E' }, 72).loudness) / 2;
  // 1. The tuned designs.
  rows.push('<tr><th colspan="5"><h2>1. Style designs, as designed and as tuned</h2><p>Mark: yes = the tuned one is better or as good.</p></th></tr>');
  rows.push('<tr><th>Sound</th><th>As designed</th><th>As tuned</th><th>What changed</th><th>Mark</th></tr>');
  Object.keys(lib.sounds).filter((id) => lib.sounds[id].design).forEach((id) => {
    const e = lib.sounds[id];
    const role = M.roleOf(id);
    const note = M.roleNote(e, role);
    const before = write(id + '-designed', e.design, note);
    const after = write(id + '-tuned', e.sound, note);
    const was = M.faults(App, { sound: e.design, range: e.range }, role, near);
    row('tuned ' + id, [esc(e.name) + '<br><small>' + id + ', ' + role + ', note ' + note + '</small>',
      audio(id + '-designed') + '<br><small>' + esc(summary(before)) + '</small>',
      audio(id + '-tuned') + '<br><small>' + esc(summary(after)) + '</small>',
      esc(was.join('; ') || 'level only')]);
  });
  // 2. The new sounds.
  rows.push('<tr><th colspan="5"><h2>2. New sounds (style-palettes.md 4)</h2><p>Mark: yes = keep it.</p></th></tr>');
  ['palmChug', 'clavinet', 'organBubble', 'tunedTimpani', 'trillTone', 'cutGrace'].forEach((id) => {
    const e = lib.sounds[id];
    const role = M.roleOf(id);
    const note = M.roleNote(e, role);
    const m = write(id, e.sound, note);
    row('new ' + id, [esc(e.name) + '<br><small>' + id + ', ' + role + ', note ' + note + '</small>', audio(id), '<small>' + esc(summary(m)) + '</small>', '', '']);
  });
  // 3. The pruning groups.
  const g = groupsOf(App);
  rows.push('<tr><th colspan="5"><h2>3. Pruning groups (style-palettes.md 5)</h2><p>Each group does one job; the keeper is marked KEEP. ' +
    'Mark each other sound: yes = it goes, no = keep it too. Distance for the same-job sets ' + g.distance.toFixed(3) +
    ' (the mean of the drum families\' cuts at eight groups: kick ' + g.cuts.kick.toFixed(3) + ', snare ' + g.cuts.snare.toFixed(3) +
    ', hat ' + g.cuts.hat.toFixed(3) + ').</p></th></tr>');
  g.sections.forEach((sec) => {
    rows.push('<tr><th colspan="5"><h3>' + esc(sec.id) + '</h3></th></tr>');
    sec.groups.forEach((grp, gi) => {
      grp.ids.forEach((id) => {
        const e = lib.sounds[id];
        const m = g.measures[id];
        const name = 'group-' + id;
        const mm = M.measure(App, e.sound, noteFor(App, id));
        fs.writeFileSync(path.join(out, 'wav', name + '.wav'), wav(mm.samples, M.SAMPLE_RATE));
        const keep = grp.keep.indexOf(id) !== -1;
        row('group ' + sec.id + ' ' + (gi + 1) + ' ' + id, [(keep ? '<b>KEEP</b> ' : '') + esc(e.name) + '<br><small>' + id + ', ' + e.family + ', group ' + (gi + 1) + '</small>',
          audio(name), '<small>' + esc(summary(m)) + '</small>', '', '']);
      });
    });
  });
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Style sounds</title>
<style>body{font:14px sans-serif;margin:1em}table{border-collapse:collapse}td,th{border:1px solid #ccc;padding:4px;vertical-align:top;text-align:left}small{color:#555}audio{width:220px}</style>
</head><body>
<h1>Style sounds: tuned designs, new sounds, pruning groups</h1>
<p>Every sound: one note held 1 s and its release, on the 128K. Marks are kept in this browser. <button id="show">Show marks as text</button></p>
<textarea id="marks" rows="6" cols="100"></textarea>
<table>
${rows.join('\n')}
</table>
<script>
(function () {
  var KEY = 'style-sounds-marks';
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
  const report = { distance: g.distance, cuts: g.cuts, sections: g.sections };
  fs.writeFileSync(path.join(out, 'groups.json'), JSON.stringify(report, null, 1));
  console.log('page written: ' + path.join(out, 'index.html'));
}

module.exports = { groupsOf, wav, PADS, BREATHY, PAIRS, KITS };

if (require.main === module) main();
