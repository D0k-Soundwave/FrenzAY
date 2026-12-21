// SPDX-License-Identifier: GPL-3.0-or-later
// Takes the instruments out of a folder of scene songs, for a shortlist by
// ear (the presets from the scene keep a provenance line each). A dev tool:
// nothing here is shipped, and its output is never committed.
//
//   node scripts/harvest-scene-instruments.js <scene songs folder> [<output folder>]
//
// The songs folder holds one folder per group and provenance.tsv (group,
// zxart_id, rating, author_ids, format, title, file, source). PT3 and STC
// songs are read with the app's own importers; other formats are listed as
// not read. Each sample a song plays becomes one instrument, with the
// ornament it is played with most. Exact and near duplicates (the same
// lines, or lines that differ only by a constant volume or pitch offset,
// with the same ornament) are kept once. Writes, in the output folder
// (capture-out/scene-instruments by default):
//   catalogue.tsv   one row per instrument (columns below)
//   unread.tsv      the files no reader takes yet
//   summary.txt     counts per kind and of duplicates removed
//   wav/<id>-C4.wav one note held 1 s at C-4, the 128K and our engine;
//   wav/<id>-C2.wav also at C-2 for the bass and drum kinds.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
//
// Also a module for the listening page (scripts/listen-scene-instruments.js):
// harvest(App, songsDir) gives the instruments, each with its sample,
// ornament, buzz and sources, and writes nothing.
const { loadApp, ROOT } = require('./app-loader.js');

const C4 = 60;
const C2 = 36;
const FRAMES_HELD = 50;            // 1 s at the 128K's 50.02 frames a second, to the frame
const DRUMS = { kick: true, snare: true, hat: true };

// ---- provenance
function readProvenance(songsDir) {
  const provenance = [];
  const lines = fs.readFileSync(path.join(songsDir, 'provenance.tsv'), 'utf8').split(/\r?\n/).filter(Boolean);
  const head = lines[0].split('\t');
  lines.slice(1).forEach((l) => {
    const cells = l.split('\t');
    const row = {};
    head.forEach((h, i) => { row[h] = cells[i] || ''; });
    provenance.push(row);
  });
  return { head, provenance };
}

// ---- what a song does with each sample: walk the song as it plays
// (positions in order), keeping each channel's sample, ornament and
// envelope as the sequencer does.
function usage(song) {
  const used = {};
  const state = [0, 1, 2].map(() => ({ sample: 0, ornament: 0, env: null }));
  const per = song.rowsPerBeat || 4;
  song.positions.forEach((pi) => {
    const p = song.patterns[pi];
    global.App.core.positionCells(p).forEach((cells, c) => {
      const s = state[c];
      for (let r = 0; r < p.rows; r++) {
        const cell = cells[r];
        if (!cell) continue;
        if (cell.envelope === 'off') s.env = null;
        else if (cell.envelope) s.env = cell.envelope;
        // An imported song names each instrument by its id in the one sounds list (FMT-033).
        const named = global.App.core.cellInstrument(song, cell);
        if (named !== undefined) s.sample = named;
        if (cell.ornament !== undefined) s.ornament = cell.ornament;
        if (typeof cell.note !== 'number') continue;
        let length = 1;
        while (r + length < p.rows && !(cells[r + length] && cells[r + length].note !== undefined)) length++;
        const u = used[s.sample] || (used[s.sample] = { notes: [], channels: [0, 0, 0], beat: 0, lengths: [], ornaments: {}, env: 0, envs: {}, envNotes: [] });
        u.notes.push(cell.note);
        u.channels[c] += 1;
        if (r % per === 0) u.beat += 1;
        u.lengths.push(length);
        u.ornaments[s.ornament] = (u.ornaments[s.ornament] || 0) + 1;
        if (s.env) {
          u.env += 1;
          const k = s.env.shape + ':' + s.env.period;
          u.envs[k] = (u.envs[k] || 0) + 1;
          u.envNotes.push([cell.note, s.env.period]);
        }
      }
    });
  });
  return used;
}

const median = (list) => { const s = list.slice().sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const most = (counts) => Object.keys(counts).sort((a, b) => counts[b] - counts[a] || a - b)[0];

// The first second of a sample and ornament as a note plays them: per
// frame, audible or not, tone, noise, buzz, volume and the pitch offset
// (period units, with accumulation) and ornament step.
function playFrames(sample, ornament, buzz) {
  const out = [];
  let sp = 0;
  let op = 0;
  let acc = 0;
  for (let f = 0; f < FRAMES_HELD; f++) {
    const line = sample.frames[sp];
    const toneSum = line.pitch + acc;
    if (line.pitchAccumulates) acc = toneSum;
    const env = buzz && line.env;
    out.push({
      audible: (line.volume > 0 || env) && (line.tone || line.noise || env),
      tone: line.tone, noise: line.noise, env: env, volume: line.volume,
      pitch: toneSum, step: ornament.steps[op], noisePeriod: (line.noiseOffset || 0) & 0x1f
    });
    sp += 1; if (sp >= sample.frames.length) sp = sample.loop;
    op += 1; if (op >= ornament.steps.length) op = ornament.loop;
  }
  return out;
}

// A rough kind from the sample's shape over its first second, and its use
// in the song. A frame's level is its volume (15 with the buzz). The sound
// "dies away" when, from frame 25 on, it is never louder than a third of
// its peak (at least 1); the shares of hiss and tone are counted over the
// frames heard before then. The noise pitch is the median noise period.
//  1. Dies away: mostly hiss (70 % or more, tone under 30 %) -> hat when its
//     noise period is 4 or less or it is heard for 8 frames or fewer, else
//     snare; tone whose pitch falls fast (the period grows by 40 or more in
//     the first 8 frames, or the ornament drops 7 semitones or more) with
//     under 30 % hiss -> kick; a third or more hiss -> snare; tone alone ->
//     bass when its median note is below C-3, else lead.
//  2. Lasts, but the song always cuts it within 12 frames (the median note
//     length in rows times the speed) and it is mostly hiss -> hat or snare
//     as above.
//  3. Lasts and is mostly hiss (60 % or more) -> effect.
//  4. Its pitch wanders an octave or more from where it starts (sample
//     pitch against the median note's period), or the ornament spans two
//     octaves -> effect.
//  5. Median note below C-3, or the buzz on most notes and median note E-3
//     or lower -> bass.
//  6. Loudest after frame 4 (a slow start), or notes held 8 rows or more ->
//     pad; else lead.
function periodOf(note) { return 1773400 / (16 * 440 * Math.pow(2, (note - 69) / 12)); }
function kindOf(frames, sample, use, speed) {
  const level = (f) => (!f.audible ? 0 : (f.env ? 15 : f.volume));
  const peak = Math.max(...frames.map(level));
  const tail = Math.max(...frames.slice(25).map(level));
  const diesAway = peak > 0 && tail <= Math.max(1, Math.floor(peak / 3));
  const heard = frames.slice(0, diesAway ? 25 : frames.length).filter((f) => level(f) > 0);
  const n = heard.length || 1;
  const hiss = heard.filter((f) => f.noise).length / n;
  const tone = heard.filter((f) => f.tone).length / n;
  const noisePeriod = median(heard.filter((f) => f.noise).map((f) => f.noisePeriod));
  const early = frames.slice(0, 8);
  const periodRise = Math.max(...early.map((f) => f.pitch)) - early[0].pitch;
  const stepDrop = early[0].step - Math.min(...early.map((f) => f.step));
  const note = median(use.notes);
  const base = periodOf(note);
  const cents = Math.max(...frames.map((f) => Math.abs(1200 * Math.log2(Math.max(1, base + f.pitch) / Math.max(1, base + frames[0].pitch)))));
  const steps = frames.map((f) => f.step);
  const stepSpan = Math.max(...steps) - Math.min(...steps);
  const buzzShare = use.env / use.notes.length;
  const hissDrum = () => (noisePeriod <= 4 || heard.length <= 8 ? 'hat' : 'snare');
  if (diesAway) {
    if (hiss >= 0.7 && tone < 0.3) return [hissDrum(), 'dies away, hiss'];
    if ((periodRise >= 40 || stepDrop >= 7) && hiss < 0.3) return ['kick', 'dies away, tone falling'];
    if (hiss >= 0.33) return ['snare', 'dies away, tone and hiss'];
    return note < 48 ? ['bass', 'dies away, tone, low'] : ['lead', 'dies away, tone'];
  }
  if (median(use.lengths) * speed <= 12 && hiss >= 0.6) return [hissDrum(), 'hiss cut short by the song'];
  if (hiss >= 0.6) return ['effect', 'lasting hiss'];
  if (cents >= 1200 || stepSpan >= 24) return ['effect', cents >= 1200 ? 'pitch wanders' : 'ornament wide'];
  if (note < 48 || (buzzShare >= 0.5 && note <= 52)) return ['bass', note < 48 ? 'low notes' : 'buzz, low notes'];
  const loudest = Math.max(...frames.map((f) => f.volume));
  const peakAt = frames.findIndex((f) => f.volume === loudest);
  if (peakAt > 4 || median(use.lengths) >= 8) return ['pad', peakAt > 4 ? 'slow start' : 'long notes'];
  return ['lead', 'lasting tone'];
}

// Keys for duplicates: exact (lines, loop and ornament) and near (volumes
// counted from the loudest line, pitches from the first line's).
function lineKey(f, vol, pitch) {
  return [f.tone ? 1 : 0, f.noise ? 1 : 0, f.env ? 1 : 0, f.volume - vol, f.pitch - pitch, f.noiseOffset || 0,
    f.envOffset || 0, f.volumeSlide || 0, f.pitchAccumulates ? 1 : 0, f.offsetAccumulates ? 1 : 0].join(',');
}
function keys(sample, ornament) {
  const orn = ornament ? ornament.loop + ':' + ornament.steps.join(',') : '-';
  const loud = Math.max(...sample.frames.map((f) => f.volume));
  return {
    exact: sample.loop + '|' + sample.frames.map((f) => lineKey(f, 0, 0)).join(';') + '|' + orn,
    near: sample.loop + '|' + sample.frames.map((f) => lineKey(f, loud, sample.frames[0].pitch)).join(';') + '|' + orn
  };
}

// One note held 1 s on channel A of a 128K, in the app's own tuning.
function wavOf(App, entry, note) {
  const { createSong, sequenceSong, soundOf } = App.core;
  const { exportWAV } = App.formats;
  const song = createSong({ rows: FRAMES_HELD, speed: 1 });
  song.samples = [entry.sample];
  song.ornaments = [{ name: '', loop: 0, steps: [0] }];
  const cell = { note: note, sample: 0 };
  if (entry.ornament) { song.ornaments.push(entry.ornament); cell.ornament = 1; }
  if (entry.envelope) cell.envelope = entry.envelope;
  song.patterns[0].channels['1A'][0] = cell;
  const played = sequenceSong(song);
  const made = exportWAV(played.frames.slice(0, FRAMES_HELD), Object.assign({}, soundOf(song), { stereo: 'MONO' }));
  if (!made.ok) throw new Error(entry.id + ': ' + made.error);
  return made.bytes;
}

// ---- read every song
function harvest(App, songsDir) {
  const { importPT3, importSTC } = App.formats;
  const { head, provenance } = readProvenance(songsDir);
  const entries = [];
  const unread = [];
  const counts = { songs: 0, failed: [], samplesTaken: 0, exact: 0, near: 0, unusedSamples: 0, silent: 0 };
  const seen = {};
  // Each song read, by its group and file, with its bytes (for the
  // audition page, which plays each sound's own part from its song).
  const songs = {};
  provenance.forEach((p) => {
    const file = path.join(songsDir, p.group, p.file);
    const ext = path.extname(p.file).toLowerCase();
    if (!fs.existsSync(file)) { counts.failed.push(p.file + ': missing'); return; }
    if (ext !== '.pt3' && ext !== '.stc') { unread.push(p); return; }
    const read = ext === '.pt3' ? importPT3(fs.readFileSync(file)) : importSTC(fs.readFileSync(file));
    if (!read.ok) { counts.failed.push(p.file + ': ' + read.error); return; }
    counts.songs += 1;
    const song = read.song;
    songs[p.group + '/' + p.file] = { song: song, bytes: fs.readFileSync(file), p: p };
    const use = usage(song);
    const sourcePeriod = App.core.songPeriodLookup(song);
    counts.unusedSamples += song.samples.length - Object.keys(use).length;
    Object.keys(use).map(Number).sort((a, b) => a - b).forEach((si) => {
      const u = use[si];
      // As the editors hold it (an imported instrument is held stored, FMT-032).
      const sample = song.samples[si] && App.core.instrumentForm.editable(song.samples[si]);
      if (!sample) return;
      counts.samplesTaken += 1;
      const oi = Number(most(u.ornaments));
      const ornament = oi ? song.ornaments[oi] : null;
      const buzz = u.env > 0;
      const k = keys(sample, ornament);
      const source = { p: p, sampleNumber: si + 1, author: song.author || '', notes: u.notes.length };
      if (seen[k.exact]) { counts.exact += 1; seen[k.exact].also += 1; seen[k.exact].sources.push(source); return; }
      if (seen[k.near]) { counts.near += 1; seen[k.near].also += 1; seen[k.near].sources.push(source); return; }
      const frames = playFrames(sample, ornament || { loop: 0, steps: [0] }, buzz && u.env / u.notes.length >= 0.5);
      const heard = frames.filter((f) => f.audible);
      // A sample that makes no sound (a song's way of cutting a note) is no instrument.
      if (!heard.length) { counts.silent += 1; return; }
      const entry = {
        id: 'i' + String(entries.length + 1).padStart(4, '0'),
        p: p, format: ext.slice(1).toUpperCase(),
        sampleNumber: si + 1,
        ornamentNumber: ornament ? (read.report.ornamentNumbers ? read.report.ornamentNumbers[oi] : oi) : 0,
        sample: sample, ornament: ornament, ornamentIndex: oi, songKey: p.group + '/' + p.file,
        envelope: buzz && u.env / u.notes.length >= 0.5 ? (() => { const [shape, period] = most(u.envs).split(':').map(Number); return { shape, period }; })() : null,
        tone: heard.some((f) => f.tone), hiss: heard.some((f) => f.noise),
        buzz: u.env === 0 ? 'no' : (u.env / u.notes.length >= 0.5 ? 'yes' : 'some'),
        use: u, also: 0, sources: [source], author: song.author || '',
        // The note it is played at most, and its buzz period against the
        // note's tone period (the median over its buzz notes), so the buzz
        // can follow the note it is played at elsewhere.
        noteMost: Number(most(u.notes.reduce((c, n) => { c[n] = (c[n] || 0) + 1; return c; }, {}))),
        buzzRatio: u.envNotes.length ? median(u.envNotes.map(([n, per]) => per / sourcePeriod(n))) : null
      };
      [entry.kind, entry.why] = kindOf(frames, sample, u, song.speed);
      seen[k.exact] = entry;
      seen[k.near] = entry;
      entries.push(entry);
    });
  });
  return { entries, unread, counts, head, songs };
}

// ---- write
function main() {
  const App = loadApp(['formats']);
  const songsDir = process.argv[2] || path.join(ROOT, 'capture-out', 'scene-songs');
  const outDir = process.argv[3] || path.join(ROOT, 'capture-out', 'scene-instruments');
  if (!fs.existsSync(songsDir)) {
    console.error('usage: node scripts/harvest-scene-instruments.js <scene songs folder> [<output folder>]');
    process.exit(2);
  }
  const { entries, unread, counts, head } = harvest(App, songsDir);
  fs.mkdirSync(path.join(outDir, 'wav'), { recursive: true });
  // A run starts the WAV folder afresh: only this tool's own files are taken away.
  fs.readdirSync(path.join(outDir, 'wav')).filter((f) => /^i\d{4}-C[24]\.wav$/.test(f)).forEach((f) => fs.unlinkSync(path.join(outDir, 'wav', f)));
  const noteName = (n) => ['C-', 'C#', 'D-', 'D#', 'E-', 'F-', 'F#', 'G-', 'G#', 'A-', 'A#', 'B-'][n % 12] + (Math.floor(n / 12) - 1);
  const cols = ['id', 'kind', 'kind_from', 'group', 'zxart_id', 'author_ids', 'title', 'file', 'format', 'sample', 'ornament',
    'length', 'loop', 'tone', 'hiss', 'buzz', 'notes_played', 'channels_abc', 'note_low', 'note_median', 'note_high',
    'on_beat_rows', 'median_rows', 'duplicates_merged', 'wav'];
  const rows = [cols.join('\t')];
  const kinds = {};
  entries.forEach((e) => {
    const wavs = [e.id + '-C4.wav'];
    fs.writeFileSync(path.join(outDir, 'wav', wavs[0]), wavOf(App, e, C4));
    if (e.kind === 'bass' || DRUMS[e.kind]) {
      wavs.push(e.id + '-C2.wav');
      fs.writeFileSync(path.join(outDir, 'wav', wavs[1]), wavOf(App, e, C2));
    }
    kinds[e.kind] = (kinds[e.kind] || 0) + 1;
    const u = e.use;
    rows.push([e.id, e.kind, e.why, e.p.group, e.p.zxart_id, e.p.author_ids, e.p.title, e.p.file, e.format, e.sampleNumber, e.ornamentNumber,
      e.sample.frames.length, e.sample.loop, e.tone ? 'yes' : 'no', e.hiss ? 'yes' : 'no', e.buzz, u.notes.length, u.channels.join('/'),
      noteName(Math.min(...u.notes)), noteName(median(u.notes)), noteName(Math.max(...u.notes)),
      (u.beat / u.notes.length).toFixed(2), median(u.lengths), e.also, wavs.join(' ')].join('\t'));
  });
  fs.writeFileSync(path.join(outDir, 'catalogue.tsv'), rows.join('\n') + '\n');
  fs.writeFileSync(path.join(outDir, 'unread.tsv'), [head.join('\t')].concat(unread.map((p) => head.map((h) => p[h]).join('\t'))).join('\n') + '\n');
  const byFormat = {};
  unread.forEach((p) => { const f = path.extname(p.file).slice(1).toUpperCase(); byFormat[f] = (byFormat[f] || 0) + 1; });
  const summary = [
    'songs read: ' + counts.songs + ' (' + counts.failed.length + ' failed' + (counts.failed.length ? ': ' + counts.failed.join('; ') : '') + ')',
    'samples played and taken: ' + counts.samplesTaken + ' (samples never played, left out: ' + counts.unusedSamples + ')',
    'duplicates removed: ' + (counts.exact + counts.near) + ' (exact ' + counts.exact + ', near ' + counts.near + ')',
    'silent samples left out: ' + counts.silent,
    'instruments kept: ' + entries.length,
    'per kind: ' + Object.keys(kinds).sort().map((k) => k + ' ' + kinds[k]).join(', '),
    'wav files: ' + fs.readdirSync(path.join(outDir, 'wav')).length,
    'not read (no reader yet): ' + unread.length + ' (' + Object.keys(byFormat).sort().map((f) => f + ' ' + byFormat[f]).join(', ') + ')'
  ];
  fs.writeFileSync(path.join(outDir, 'summary.txt'), summary.join('\n') + '\n');
  console.log(summary.join('\n'));
}

module.exports = { harvest, median, most };
if (require.main === module) main();
