// SPDX-License-Identifier: GPL-3.0-or-later
// Turns the recordings of the probe songs (scripts/pt3-probes.js) into the
// tables a PT3 player uses, as text: seven note tables and two volume
// tables, and three more that show at which version the tables change. Each recording is a register stream saved by a reference player
// from the probe's PT3 file.
//
//   node scripts/read-pt3-probes.js [folder] [--save]
//
// folder   where the recordings are, as <name>.ref.psg (default capture-out)
// --save   also write the text to <folder>/measured-tables.txt
//
// For each probe it prints the table and anything about the recording that
// does not look like a probe (too short, a note that is not steady). Then
// it compares: each older table with its newer one (if a player ignores the
// version in the header they will be the same), table 1 with the app's own,
// and the newer volume table with the rule the specification gives.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { PROBES, NOTES, VOLUME_STEPS, CHANNEL_VOLUMES, readNoteProbe, readVolumeProbe } = require('./pt3-probes.js');

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const noteName = (n) => NAMES[n % 12] + '-' + (Math.floor(n / 12) + 1);
const show = (v, width) => (v === null ? '?' : String(v)).padStart(width);

function noteTableText(periods) {
  const lines = ['Decimal, one octave a line, C to B; octave 1 first:'];
  for (let o = 0; o < 8; o++) lines.push(periods.slice(o * 12, o * 12 + 12).map((v) => (v === null ? '?' : v)).join(' '));
  lines.push('Hex:');
  for (let o = 0; o < 8; o++) lines.push(periods.slice(o * 12, o * 12 + 12).map((v) => (v === null ? '?' : v.toString(16).toUpperCase())).join(' '));
  return lines;
}

function volumeTableText(table) {
  const lines = ['Rows: channel volume 1 to 15. Columns: line volume 0 to 15. (Channel volume 0 cannot be written in a PT3 file.)'];
  lines.push('   | ' + Array.from({ length: VOLUME_STEPS }, (_, v) => show(v, 2)).join(' '));
  for (let cv = 1; cv <= CHANNEL_VOLUMES; cv++) lines.push(show(cv, 2) + ' | ' + table[cv].map((v) => show(v, 2)).join(' '));
  return lines;
}

// a, b: lists of the same length (null = not read). label: (index) -> text.
function compare(title, a, b, label) {
  if (!a || !b) return `${title}: cannot be compared (a recording is missing)`;
  const differ = [];
  let unread = 0;
  for (let i = 0; i < a.length; i++) {
    if (a[i] === null || b[i] === null) unread += 1;
    else if (a[i] !== b[i]) differ.push(`${label(i)} ${a[i]} against ${b[i]}`);
  }
  const note = unread ? ` (${unread} not read)` : '';
  if (differ.length === 0) return `${title}: all ${a.length - unread} the same${note}`;
  return `${title}: ${differ.length} of ${a.length} differ${note}: ${differ.join('; ')}`;
}

const flatVolume = (table) => (table ? table.slice(1).flat() : null);
const volumeLabel = (i) => `channel ${1 + Math.floor(i / VOLUME_STEPS)} line ${i % VOLUME_STEPS}`;
const noteLabel = (i) => `entry ${i} (${noteName(i)})`;

// recordings: { probe name: register frames }. known: { table1: [96] }.
// -> the whole report as text
function tablesReport(recordings, known) {
  const out = ['# PT3 tables measured from probe recordings', ''];
  const notes = {};
  const volumes = {};
  for (const p of PROBES) {
    out.push(`## ${p.name}`);
    const frames = recordings[p.name];
    if (!frames) { out.push('No recording.', ''); continue; }
    out.push(p.kind === 'notes'
      ? `Note table ${p.table}, header version 3.${p.version}. ${frames.length} frames.`
      : `Volume table, header version 3.${p.version}. ${frames.length} frames.`);
    const read = p.kind === 'notes' ? readNoteProbe(frames) : readVolumeProbe(frames);
    if (p.kind === 'notes') { notes[p.name] = read.periods; out.push(...noteTableText(read.periods)); }
    else { volumes[p.name] = read.table; out.push(...volumeTableText(read.table)); }
    out.push(read.problems.length ? `PROBLEMS (${read.problems.length}):` : 'Reading: no problems.');
    for (const t of read.problems) out.push('  ' + t);
    out.push('');
  }

  out.push('## Comparisons');
  for (const t of [0, 2, 3]) {
    out.push(compare(`notes-t${t}-old against notes-t${t}-new`, notes[`notes-t${t}-old`], notes[`notes-t${t}-new`], noteLabel));
  }
  out.push(compare('notes-t1 against the app\'s table 1', notes['notes-t1'], known && known.table1, noteLabel));
  const rule = [];
  for (let cv = 1; cv <= CHANNEL_VOLUMES; cv++) for (let lv = 0; lv < VOLUME_STEPS; lv++) rule.push(Math.round(cv * lv / 15));
  out.push(compare('volume-new against the rule (channel x line / 15, to the nearest)', flatVolume(volumes['volume-new']), rule, volumeLabel));
  out.push(compare('volume-old against volume-new', flatVolume(volumes['volume-old']), flatVolume(volumes['volume-new']), volumeLabel));
  // Where the tables change: a probe at the version in question equals one neighbour or the other.
  out.push(compare('notes-t1-old against notes-t1', notes['notes-t1-old'], notes['notes-t1'], noteLabel));
  out.push(compare('notes-t0-v34 against notes-t0-old', notes['notes-t0-v34'], notes['notes-t0-old'], noteLabel));
  out.push(compare('notes-t0-v34 against notes-t0-new', notes['notes-t0-v34'], notes['notes-t0-new'], noteLabel));
  out.push(compare('volume-v35 against volume-old', flatVolume(volumes['volume-v35']), flatVolume(volumes['volume-old']), volumeLabel));
  out.push(compare('volume-v35 against volume-new', flatVolume(volumes['volume-v35']), flatVolume(volumes['volume-new']), volumeLabel));
  out.push('');
  return out.join('\n');
}

function main(argv) {
  const { loadApp, ROOT } = require('./app-loader.js');
  const folder = path.resolve(argv.find((a) => !a.startsWith('--')) || path.join(ROOT, 'capture-out'));
  const { formats } = loadApp(['formats']);
  const recordings = {};
  for (const p of PROBES) {
    const file = path.join(folder, p.name + '.ref.psg');
    if (!fs.existsSync(file)) continue;
    const r = formats.importPSG(fs.readFileSync(file));
    if (!r.ok) { console.error(`${file}: ${r.error}`); continue; }
    recordings[p.name] = r.frames;
  }
  const base = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'golden', 'fixtures', 'tones.song.json'), 'utf8'));
  const text = tablesReport(recordings, { table1: base.tuning.periods });
  console.log(text);
  if (argv.includes('--save')) {
    fs.writeFileSync(path.join(folder, 'measured-tables.txt'), text);
    console.log(`Saved to ${path.join(folder, 'measured-tables.txt')}`);
  }
  const found = Object.keys(recordings).length;
  console.log(`${found} of ${PROBES.length} recordings found in ${folder}`);
  process.exit(found === PROBES.length ? 0 : 1);
}

module.exports = { tablesReport, NOTES };

if (require.main === module) main(process.argv.slice(2));
